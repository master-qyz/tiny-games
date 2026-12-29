// 手很笨的玩家扔钱袋：六家银行各若干个随机站位，量投进率。改抛的手感前后各跑一遍，数写进交接。
//   node tools/bot-toss.mjs [--n=20] [--place=corner,savings] [--who=key,hold,mouse,cop,copmouse] [--v]
// key   键盘党：只会八方向走，朝向差 ±40 度，瞥准了点一下（按住 0.12 秒，差 ±0.1 秒）
// hold  老习惯：按住蓄力，心里估着“这么远该蓄多久”，松手差 ±0.25 秒
// mouse 鼠标党：光标落点离车厢口 ±1 米，点一下
// cop / copmouse  同上两种手，对着保安扔（保安有的在巡逻、有的正追过来）；coplook 会看一眼靶圈，套错了人就再按一下方向
// mix   旁边站着保安，但要的是扔进车：看一眼靶圈，套错了再按一下方向
import { openGame } from './bot-heist.mjs';
import { cli, isMain } from './drive.mjs';

export const PLACES = ['corner', 'jewel', 'museum', 'savings', 'central', 'reserve'];

/** 在页面里跑，必须自包含 */
export async function clumsy({ place, n, who, seed = 7, gear = null }) {
  const V = globalThis.__vr, I = V.input, K = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }, DT = 1 / 60, wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  let s = (seed * 7919 + place.length * 104729 + who.length * 31) >>> 0; const R = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), E = (k) => (R() * 2 - 1) * k;
  while (V.switching) await wait(10); await V.debug.start({ place, tier: 1, ch: 7, seed: 5, first: false, ...(gear && { gear }) }); const S = V.cur, P = S.player, A = S.van.at;
  const tick = (sec, o = {}, each) => { const m = Math.max(1, Math.round(sec / DT)); for (let i = 0; i < m; i++) { I.bot = { ...K, ...o }; V.step(DT); if (each?.() === true) return i * DT; } return sec; };
  tick(20, {}, () => S.phase === 'play'); S.time = S.run.time = 9999; S.van.cap = 1e4; S.crew.list.length = 0; const calm = () => { S.guards.queue.length = 0; if (S.guards.plan) S.guards.plan.max = 0; for (const g of S.guards.list) if (!g.keep) { g.state = 'gone'; g.x = g.z = 99; g.ch.root.visible = false; if (g.fan) g.fan.mesh.visible = false; } }; calm();
  const f = S.crew.field(), { NW, NH } = f.nav, cells = [], G = S.grid, W = S.van.van.hoop; for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) if (f[j * NW + i] < 1e8) { const x = G.ox + i * 0.5, z = G.oz + j * 0.5, d = Math.hypot(x - A.x, z - A.rear); if (z > A.rear + 0.7 && d > 1.8 && d < 8.4 && !S.van.inZone(x, z)) cells.push([x, z, d]); }
  let got = 0, hit = null; S.bus.on('hoop', () => { got = 1; }); S.bus.on('guard:down', (e) => { hit = e.g; }); let skip = 0; const shots = [], V3 = P.pos.clone().constructor, q = {};
  const dir8 = (a) => { const k = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); return { x: Math.sin(k), y: -Math.cos(k) }; }; // 屏幕上：右是 +x，上是 −z
  const put = (x, z, yaw) => { P.pos.set(x, 0, z); P.vx = P.vz = P.speed = 0; P.yaw = P.aimYaw = yaw; P.inv = 0; P.hearts = 9; P.held = null; P.charge = 0; };
  const sack = () => { const it = S.take.lock(S.take.make('coin', { kind: 'test', how: 'hand', x: P.pos.x, z: P.pos.z })); P.held = { kind: 'sack', h: [{ h: S.items.make('coin'), it }], charge: 0, lift: 0 }; };
  const mouse = (x, y, z, b) => { S.engine.project(new V3(x, y, z), S.camera, q); const c = S.engine.renderer.domElement, r = c.getBoundingClientRect(), o = { pointerType: 'mouse', bubbles: true, clientX: r.left + (q.x / S.engine.w) * r.width, clientY: r.top + (q.y / S.engine.h) * r.height, buttons: b }; c.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: o.clientX + 40 })); c.dispatchEvent(new PointerEvent('pointermove', o)); return o; };
  const cop = who.startsWith('cop'), rat = who === 'mouse' || who === 'copmouse', mix = who === 'mix', look = mix || who === 'coplook';
  for (let k = 0; k < n; k++) {
    for (const l of S.items.loose.slice()) if (l.type === 'coin') S.items.remove(l); const at = cells[(R() * cells.length) | 0]; let [x, z] = at, g = null; put(x, z, E(Math.PI)); got = 0; hit = null; const c0 = S.run.cargo.length; let tx = A.x, ty = W.y, tz = A.rear;
    if (cop || mix) { // 保安站在 2 到 6.5 米外看得见的地方
      const far = cells.filter((c) => { const d = Math.hypot(c[0] - x, c[1] - z); return d > 2 && d < 6.5 && G.los(x, z, c[0], c[1], 0.3); }); if (!far.length) { k--; continue; } const c = far[(R() * far.length) | 0]; g = S.guards.spawn('guard', c[0], c[1], { state: k & 1 ? 'chase' : 'patrol' }); g.keep = 1; if (cop) { tx = c[0]; ty = 0.9; tz = c[1]; }
    }
    sack(); tick(0.1); if (rat) { I.bot = null; I.use('kbm'); } const aim = Math.atan2(tx - P.pos.x, tz - P.pos.z), d = Math.hypot(tx - P.pos.x, tz - P.pos.z), st = S.run.stats.throwRange; let says = '';
    if (rat) { // 光标带着误差停过去，等人转过来，点一下
      const a = R() * 6.283, e = R() ** 0.5; const mx = tx + Math.sin(a) * e, mz = tz + Math.cos(a) * e; const step = (sec, b) => { for (let i = 0; i < sec * 60; i++) { if (i % 6 === 0) mouse(mx + (g ? g.x - tx : 0), cop ? 0 : 0.05, mz + (g ? g.z - tz : 0), b); I.bot = null; V.step(DT); if (g && P.inv < 0.1) P.inv = 0.1; } }; step(0.35, 0); step(0.1, 2); mouse(mx, 0.05, mz, 0); V.step(DT);
    } else { let m = dir8(aim + E((40 / 180) * Math.PI)); tick(0.12 + R() * 0.12, { move: m }); for (let i = 0; look && i < 2 && S.carry.toss.aim?.goal.kind !== (cop ? 'cop' : 'van'); i++) { m = dir8(Math.atan2((g && cop ? g.x : tx) - P.pos.x, (g && cop ? g.z : tz) - P.pos.z) + E((40 / 180) * Math.PI)); tick(0.12 + R() * 0.12, { move: m }); } const ideal = who === 'hold' ? Math.max(0.05, ((d / st - 0.22) / 0.78) * 0.75) + E(0.25) : 0.12 + E(0.1); tick(Math.max(0.034, ideal), { throw: true, move: R() < 0.5 ? m : K.move }, () => { const T = S.carry.toss, q = T.aim?.goal; says = T.v.lock ? 'lock ' + (q?.kind || '') : q?.why || ''; }); I.bot = { ...K }; V.step(DT); }
    const l = S.items.loose.at(-1); if (S.run.cargo.length > c0 && !got) { P.held = null; if (g) { g.keep = 0; calm(); } if (++skip < 200) k--; continue; } /* 走着走着踩进装车区，自动卸了：不算扔 */ const inAir = !P.held; tick(2.6, {}, () => { if (g) P.inv = 0.1; return cop ? !!hit : !!got; }); shots.push({ x: +x.toFixed(2), z: +z.toFixed(2), d: +d.toFixed(1), ok: cop ? !!hit : !!got, says, inAir, other: cop ? !!got : !!hit, ...(l && g && { l: [l.x.toFixed(1), l.y.toFixed(1), l.z.toFixed(1), l.wall ? '撞墙' : ''].join(), g: [g.x.toFixed(1), g.z.toFixed(1), g.state].join() }) }); if (g) { g.keep = 0; calm(); }
    P.held = null; tick(0.15);
  }
  I.bot = null; return { place, who, n: shots.length, ok: shots.filter((q) => q.ok).length, cells: cells.length, shots };
}

if (isMain(import.meta.url)) {
  const o = cli(), who = (o.who || 'key,hold,mouse,cop,coplook,copmouse,mix').split(','), places = (o.place || PLACES.join()).split(','), g = await openGame({ params: 'debug&fresh&q=low&noloop&norender' }), sum = {};
  try {
    for (const place of places) { const row = []; for (const w of who) { const r = await g.page.evaluate(clumsy, { place, n: +(o.n || 20), who: w, seed: +(o.seed || 7) }); (sum[w] ||= [0, 0]); sum[w][0] += r.ok; sum[w][1] += r.n; row.push(`${w} ${r.ok}/${r.n}`); if (o.v) for (const s of r.shots) if (!s.ok) console.log('   没中', place, w, JSON.stringify(s)); } console.log(place.padEnd(9), row.join('  ')); }
  } finally { await g.close(); }
  console.log('合计', Object.entries(sum).map(([w, [a, b]]) => `${w} ${a}/${b} = ${((a / b) * 100).toFixed(1)}%`).join('  ')); if (g.errors.length) { console.log('页面报错', g.errors.slice(0, 5)); process.exitCode = 1; }
}
