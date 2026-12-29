// node tools/sim/replay.mjs  同一页连打，再把每次出门前的存档交给新进程（模拟页面和模块都是新的），逐帧核对。
// 默认只定卡和按键，不用 debug.start，也不拦收工。开场从头演，能动以后另算一分钟。
// --chase 赌场优先抱镇店货，追逐撤离后只比港口。--bots 单跑 port-guess 和先跑 casino-trophy 再跑港口逐帧对照。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { launch } from './page.mjs';
import { install } from '../bot-chase.mjs';
import { context, stories } from '../bot-special.mjs';
import { loadBots } from '../drive.mjs';
import { late } from '../pages/zero.js';
import { fresh } from '../../src/game/fresh.js';
import { fairGear } from '../../src/game/eco.js';
import { blank } from '../../src/game/night.js';
import { placeOf } from '../../src/data/places.js';

const bots = process.argv.includes('--bots'), chase = process.argv.includes('--chase');
const route = [['casino', 5], ['port', 5], ['savings', 11], ['mansion', 23], ['mint', 11], ['corner', 5], ['casino', 5]], hz = 30, frames = 60 * hz;
if (chase) route.length = 2;
const g = await launch({ params: (bots ? 'debug&' : '') + 'fresh&q=low&noloop&norender', w: bots ? 1280 : 960, h: bots ? 800 : 600 }), V = globalThis.__vr;
const wait = async (ok) => { for (let i = 0; i < 3000 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(ok(), '转场超时 ' + V.name); };

function drive(S, names, seed) {
  if (chase && names.includes('bank') && S.run.place.id === 'casino') {
    // 借追逐司机算按键，马上交还收工函数，扑上车后照常走撤离。
    install(); const c = __chaseStart({ input: 'key', skill: 'good', take: 45 }); c.close();
    return () => { V.input.bot = c.think(); V.step(1 / hz); };
  }
  const body = new __bots.Body(S, { skill: 'good', seed, leave: 10, bank: { skip: S.run.place.id === 'casino' ? [] : ['trophy'] } });
  const drivers = names.map((id) => ({ ...__bots.drivers.get(id), mem: {} })); return () => { V.input.bot = body.step(1 / hz, drivers); V.step(1 / hz); };
}

// 从进场后开始数 S.rng()，不额外抽数。保留原精度，位置差一点也能找着。
function trace(S) {
  const P = S.player, r = S.run, I = V.input, rnd = S.rng; let calls = 0, last;
  S.rng = Object.assign(() => { calls++; return last = rnd(); }, rnd);
  return (rolls) => JSON.stringify({
    phase: S.phase, t: S.t, time: S.time, alarm: S.alarm, scale: V.timeScale, mult: S.mult.v, rng: [calls, last],
    input: [I.device, I.aimBy, I.move.x, I.move.y, I.run, ...['action', 'throw', 'tool'].map((k) => [I.b[k].down, I.b[k].pressed, I.b[k].released])],
    pos: [P.pos.x, P.pos.z, P.yaw], speed: [P.vx, P.vz, P.speed, P.speedMult(), P.stamina, P.running], bag: [P.bagSlots, P.held?.kind, P.hearts],
    crew: S.crew.list.map((w) => [w.id, w.state, w.x, w.z, w.vx, w.vz, w.bag.length, w.hold.length]), guards: S.guards.list.map((a) => [a.state, a.x, a.z, a.stun]),
    cargo: [r.cargo.length, S.van.value, r.seized, S.items.loose.length], camera: S.camera.position.toArray(),
    bot: bots ? [__body.job?.id, rolls, __body.n] : null, flashes: S.haz.flashes,
  });
}

async function play(card, stop) {
  await V.startRun(card); const S = V.cur, r = S.run, step = drive(S, ['chase', 'bank'], card.seed), rows = [], snap = trace(S), record = () => rows.push(snap());
  rows.push(JSON.stringify({ kit: r.kit, plan: r.plan, hand: r.hand, stats: r.stats, sp: r.sp, mods: r.mods })); record();
  for (let i = 0; S.phase === 'intro' && i < 30 * hz; i++) { step(); record(); } assert.equal(S.phase, 'play');
  const intro = rows.length - 2;
  for (let i = 0; i < frames; i++) { step(); record(); }
  if (!stop) {
    for (let i = 0; i < 200 * hz && S.phase !== 'done'; i++) step();
    if (chase) { console.log('赌场追逐', r.chase.how, r.chase.cut, r.chase.secs, '抓住', r.grabs); assert.ok(r.chase.took && !r.busted, '没抱着镇店货跑掉'); }
    assert.equal(S.phase, 'done'); await wait(() => !V.switching); assert.equal(V.name, 'escape', card.place + ' 没上路');
    const E = V.cur, road = drive(E, ['road'], card.seed); for (let i = 0; i < 200 * hz && !E.finished; i++) road();
    assert.ok(E.finished); await wait(() => (V.name === 'street' && !V.switching) || document.querySelector('.cj [data-focus=home]'));
    document.querySelector('.cj [data-focus=home]')?.click(); await wait(() => V.name === 'street' && !V.switching);
    const out = await __street.home({ max: 150 }); assert.deepEqual(out.bad, []); assert.equal(out.mode, 'free'); assert.ok(r.settled && !V.state.d.out);
    console.log(card.place, r.how, r.escaped, '结算回街', V.state.d.stat.runs, out.total);
  }
  assert.deepEqual(g.errors, []); return { rows, intro };
}

function compare(save, card, a) {
  const p = spawnSync(process.execPath, [process.argv[1], '--one'], { input: JSON.stringify({ save, card }), encoding: 'utf8', maxBuffer: 32 << 20 });
  assert.equal(p.status, 0, p.stderr); const b = JSON.parse(p.stdout);
  compareRows(card.place + ' ' + card.seed + ' 进场 ' + a.intro + ' 操作 ' + frames, a.rows, b.rows, -1);
}

function compareRows(label, left, right, offset) {
  const diff = left.filter((x, i) => x !== right[i]).length, at = left.findIndex((x, i) => x !== right[i]);
  console.log(label, '差异', diff + Math.max(0, right.length - left.length));
  if (at < 0 && left.length === right.length) return;
  const i = at < 0 ? left.length : at, x = JSON.parse(left[i] || '{}'), y = JSON.parse(right[i] || '{}'); console.log('首处差异', i + offset, Object.keys(x).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => [k, x[k], y[k]])); process.exitCode = 1;
}

async function special() {
  await loadBots(g.page, ['casino', 'mansion', 'mint', 'port']);
  const [trophy, port] = await stories(['casino-trophy', 'port-guess']), step = V.step, proto = __bots.Body.prototype, rnd = proto.rnd;
  const run = async (s) => {
    const c = context(g, {}), log = {}, counts = new WeakMap(); let last, snap, rng;
    // 司机在 V.step 之前选活，自己的随机数从第一回选活就要数。
    proto.rnd = function () { counts.set(this, (counts.get(this) || 0) + 1); return rnd.call(this); };
    V.step = function (dt) {
      const S = this.cur; if (S.run !== last) { last = S.run; rng = S.rng; snap = trace(S); }
      step.call(this, dt); (log[last.seed] ||= []).push(snap(counts.get(__body) || 0));
    };
    try { await s.run(c); } finally { V.step = step; proto.rnd = rnd; if (last && V.cur.run === last) V.cur.rng = rng; }
    if (c.bad) { console.log(c.notes); process.exitCode = 1; } return log;
  };
  const a = await run(port), c = context(g, {}); await trophy.run(c); assert.ok(!c.bad, c.notes.join(' ')); const b = await run(port);
  assert.ok(Object.keys(a).length); assert.deepEqual(Object.keys(a), Object.keys(b));
  for (const k of Object.keys(a)) compareRows('港口 ' + k + ' 帧数 ' + a[k].length + '/' + b[k].length, a[k], b[k], 1);
  assert.deepEqual(g.errors, []);
}

async function main() {
  if (bots) return special();
  await loadBots(g.page, ['bank', 'chase', 'road', 'street']); V.ui.instant = true;
  // 模拟页面没有排版，照小票的按钮点。
  __street.press = async (sel) => { const e = typeof sel === 'string' ? document.querySelector(sel) : sel; assert.ok(e?.checkVisibility() && !e.disabled, String(sel)); e.click(); await __street.run(.1); return true; };
  if (process.argv[2] === '--one') {
    const { save, card } = JSON.parse(readFileSync(0, 'utf8')); assert.ok(V.state.load(save)); process.stdout.write(JSON.stringify(await play(card, true)));
  } else {
    const d = late(fresh(7)); d.gear = fairGear(7); d.kit.sets[0].crew = ['bear']; V.state._swap(d); await V.go('street', { mode: 'free' });
    for (let i = 0; i < route.length; i++) {
      const [place, seed] = route[i], card = blank({ place, seed, kind: placeOf(place).kind }), save = structuredClone(V.state.d);
      const a = await play(card, i === route.length - 1); if (i) compare(save, card, a);
    }
  }
}
try { await main(); } finally { await g.close(); }
