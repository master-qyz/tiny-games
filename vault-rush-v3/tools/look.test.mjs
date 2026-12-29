// 看得清：图标都登记过、教学里画的键认得出、撬锁转盘和教学卡不被指示牌压住、铃响收起讲解卡、大门平时没有立柱、进场头两个镜头没有卷闸挡着、飘字不盖倒计时。
// 后半在一个浏览器里挨个试（手机竖屏 → 桌面；没有浏览器的机器设 NOBROWSER=1 跳过）。node --test tools/look.test.mjs
import t from 'node:test'; import a from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { openGame } from './bot-heist.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url)), walk = (d) => readdirSync(d).flatMap((f) => (statSync(d + f).isDirectory() ? walk(d + f + '/') : f.endsWith('.js') ? [d + f] : []));
t('写死在代码里的图标名全都登记过：没登记的会画成五角星', async () => {
  const have = new Set(); for (const f of readdirSync(SRC + 'ui/icons')) { const m = await import(SRC + 'ui/icons/' + f); for (const k of [...Object.keys(m.ICONS || {}), ...Object.keys(m.ALIAS || {})]) have.add(k); }
  const bad = []; for (const f of walk(SRC)) for (const m of readFileSync(f, 'utf8').matchAll(/\bicon\('(\w+)'\s*[,)]|\b(?:icon|ic):\s*'(\w+)'(?!\s*\+)|\{(?:action|throw|tool):(\w+)\+?\}/g)) { const k = m[1] || m[2] || m[3]; if (!have.has(k)) bad.push(`${f.slice(SRC.length)} ${k}`); }
  const glyph = readFileSync(SRC + 'core/input.js', 'utf8').match(/const GLYPH = \{([^}]+)\}/)[1]; for (const m of glyph.matchAll(/: '(\w+)'/g)) if (!have.has(m[1])) bad.push('input.js GLYPH ' + m[1]);
  a.deepEqual(bad, []);
});

/** 触屏：手里抱着金条时，写着“放下键”的提示画的是向下的箭头；{throw:arm} 固定画那一个；教学第 5、6 步画的不是眼下的按钮 */
async function icons() {
  const V = __vr, { key, keyed } = await import('/src/core/keys.js'), { icon } = await import('/src/ui/icons.js'), nap = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }, pic = (e) => e.querySelector('svg').innerHTML, is = (e, n) => pic(e) === icon(n).querySelector('svg').innerHTML;
  await V.debug.start({ place: 'corner', seed: 5, first: true }); const S = V.cur; nap(4); const T = S.tut, go = (i) => { T.i = i - 2; T._next(); return document.querySelector('.hh-tut .kc'); };
  S.player.pos.x = S.van.at.x; S.player.pos.z = S.van.at.rear + 5; /* 离开卸货圈，不然当场就卸了 */ S.player.held = { kind: 'stack', bars: [{ h: S.items.make('gold'), it: S.take.make('gold', { kind: 'test', how: 'hand', x: 0, z: 0 }), j: 0, pop: 0 }], air: [], pend: 0, top: null, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0, live: true }; nap(8);
  const live = key('throw'); S.player.held.kind = 'sack'; /* 第 5 步扛着袋子才讲怎么扔 */ const five = go(5); S.player.held.kind = 'stack'; const six = go(6); nap(2); return { down: is(live, 'down'), star: is(live, 'star'), fixed: is(keyed('{throw:arm}')[0], 'arm'), five: is(five, 'arm'), six: is(six, 'tab_van') };
}
/** 讲解卡：平时弹、铃一响就收、响了以后不再弹 */
async function card() {
  const V = __vr, nap = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }; await V.debug.start({ place: 'savings', seed: 7 }); const S = V.cur, E = S.hud.e, T = S.tut, near = () => { T.on = false; T.seen.m_fragile = 0; T.cool = 0; S.interact.cur = { kind: 'art' }; T.update(1 / 30); return !E.card.hidden; }; // near：走到一件要抱着走的货跟前
  nap(3); const on = near(); S.ring('time'); nap(2); return { on, off: E.card.hidden, again: near(), alarm: S.alarm };
}
/** 指示牌（连底下的距离）和转盘、教学卡叠了多少：每个保管箱前都站一遍 */
async function lock() {
  const V = __vr, out = [], nap = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }, cover = (e, r) => { let m = 0; for (const x of document.querySelectorAll('.hh-edge')) { if (x.hidden || getComputedStyle(x).display === 'none') continue; for (const y of [x.querySelector('.hpt'), x.querySelector('b')]) { const q = y?.getBoundingClientRect(); if (!q?.width) continue; const w = Math.min(q.right, r.right) - Math.max(q.left, r.left), h = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top); if (w > 0 && h > 0) m = Math.max(m, (w * h) / (q.width * q.height)); } } return +m.toFixed(2); };
  for (const place of ['savings', 'central', 'museum']) {
    await V.debug.start({ place, seed: 7 }); const S = V.cur, P = S.player; nap(3); S.guards.list.length = 0; const seen = new Set();
    for (const b of S.crack.boxes) { const f = { x: b.x + Math.sin(b.yaw) * 1.1, z: b.z + Math.cos(b.yaw) * 1.1 }, k = `${Math.round(f.x / 2)},${Math.round(f.z / 2)}`; if (b.done || seen.has(k)) continue; seen.add(k); P.pos.x = f.x; P.pos.z = f.z; S.cam.home(); P.bag.length = 0; P.stow(S.take.make('jewel', { kind: 'test', how: 'hand', x: 0, z: 0 })); S.crack.start(b); P.inv = 9; nap(16); if (S.hud.e.lock.hidden) continue; const m = cover(S.hud.e.lock, S.hud.e.lock.querySelector('.fcx').getBoundingClientRect()); if (m > 0.12) out.push([place, k, m]); P.busy?.cancel?.(); P.busy = null; nap(1); }
    out.push([place, seen.size > 0]);
  }
  return out;
}
/** 大门的卷闸：没落下时门洞里（离地 1.6 米以内、离两边 1 米以上）什么都没有；落到底以后中柱在 */
async function gate() {
  const V = __vr, out = []; for (const place of ['savings', 'central', 'museum', 'reserve']) {
    await V.debug.start({ place, seed: 7 }); const S = V.cur, st = S.mods.list.map((m) => m.stage).find((x) => x?.gate), g = st?.gate.front; if (!g) { out.push([place, null]); continue; } const post = (box) => { const p = box.geometry.attributes.position; let n = 0; for (let i = 0; i < p.count; i++) { const y = p.getY(i) * box.scale.y + box.position.y; if (Math.abs(p.getX(i)) < 0.3 && y < 1.6 && y > -0.1) n++; } return n; };
    const box = g.root.getObjectByName('shutter-box'), idle = post(box) + (g.slats.visible ? 1 : 0); g.slam(); for (let i = 0; i < 40; i++) g.update(1 / 30, i / 30); out.push([place, idle, g.slats.visible && post(g.slats) > 0]);
  }
  return out;
}
/** 进场：头两个镜头卷闸都收着，切回俯视就摆上；半路跳过也摆上 */
async function intro() {
  const V = __vr, out = [], { BreakIn } = await import('/src/heist/breakin.js');
  for (const skip of [false, true]) { await V.debug.start({ place: 'central', seed: 7 }); const S = V.cur, G = S.scene.children.filter((o) => o.name === 'shutter'), B = Object.create(BreakIn.prototype); Object.assign(B, { S, t: 0, T: { back: 4 }, over: false }); const vis = () => G.length && G.every((o) => o.visible); const v0 = vis(); B.veil(); const v1 = G.some((o) => o.visible); if (skip) { B._bars(true); B.over = true; } else { B.t = 4.1; B._bars(true); } B.veil(); out.push([v0, v1, vis()]); }
  return out;
}
/** 飘字：车尾贴着画面顶上时，“+$”落在倒计时下面；离了银行恢复原样 */
async function money() {
  const V = __vr; await V.debug.start({ place: 'corner', seed: 5 }); const S = V.cur; for (let i = 0; i < 12; i++) V.step(1 / 30); const c = S.hud.e.clock.getBoundingClientRect(); S.ui.fx.replaceChildren(); S.ui.float(c.left + c.width / 2, c.top + 20, '+$877', 'gold', 1.25); const y = parseFloat(S.ui.fx.lastChild.style.top); const under = y - 1.9 * 27 * 1.25 >= c.bottom - 8; S.ui.float(100, 500, 'x'); return [under, parseFloat(S.ui.fx.lastChild.style.top)];
}
t('触屏手机：键的图标、讲解卡、转盘、大门、进场、飘字', { skip: process.env.NOBROWSER ? '没有浏览器' : false, timeout: 400000 }, async () => {
  const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender', w: 390, h: 844, touch: true }), p = g.page, R = {}; try {
    for (const f of [icons, card, lock, gate, intro, money]) R[f.name] = await p.evaluate(f); R.font = await p.evaluate(() => { const e = document.createElement('div'); e.className = 'ck-cue'; document.body.append(e); const f = getComputedStyle(e).fontFamily; e.remove(); return f; });
    await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(200); R.wide = await p.evaluate(lock);
  } finally { await g.close(); }
  a.deepEqual(R.icons, { down: true, star: false, fixed: true, five: true, six: true }); a.deepEqual(R.card, { on: true, off: true, again: false, alarm: true }); const ok = [['savings', true], ['central', true], ['museum', true]]; a.deepEqual(R.lock, ok, '手机：指示牌压住转盘'); a.deepEqual(R.wide, ok, '桌面：指示牌压住转盘');
  a.deepEqual(R.gate.filter((x) => x[1] !== null && x[1] !== 0), [], '大门中间平时不许立着东西'); a.ok(R.gate.some((x) => x[1] === 0 && x[2]), JSON.stringify(R.gate)); a.deepEqual(R.intro, [[true, false, true], [true, false, true]]); a.deepEqual(R.money, [true, 500]); a.ok(!/ZCOOL/.test(R.font), R.font); a.deepEqual(g.errors, []);
});
