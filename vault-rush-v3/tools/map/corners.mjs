// 贴边走：沿每一面墙、家具和停着的大件，从两头试拐角、从两侧试窄缝。只查确有出口的路线，顶死墙不算。
// node tools/map/corners.mjs [每家副数] [--list]。用真玩家的起步、碰撞、侧身和回正，省掉声音、动画和掉货。
import { registerHooks } from 'node:module';
import { BANKS, SPECIALS, MAPS, world, deal } from './audit.mjs';
import { BODY, BUMP } from '../../src/data/tune.js';
globalThis.addEventListener ||= () => {}; globalThis.Node ||= class {}; globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' };
const css = registerHooks({ load: (u, c, next) => u.includes('.css') ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(u, c) });
const { Player } = await import('../../src/heist/player.js'), { Bump } = await import('../../src/heist/bump.js'); css.deregister();
const nop = () => {}, dt = 1 / 60, min = BUMP.ease.min, R = .4;
function sweep({ G, plan }, id, seed) {
  const move = {}, S = { grid: G, level: { plan }, phase: 'play', input: { move }, mult: { get: () => 1 }, fx: { emit: nop } };
  const P = Object.assign(Object.create(Player.prototype), { S, r: R, st: BODY, bagHeft: 0, no: new Set(), slow: 1, _anim: nop, _steps: nop, pos: {} });
  const B = P.bump = Object.assign(Object.create(Bump.prototype), { S, P, tick: nop, charge: nop, knock: nop, sound: nop, hot: {}, ropes: { of: nop } }); B._fit();
  let n = 0, bad = 0, worst = 0; const seen = new Set();
  function tryAt(x, z, dx, dz) {
    if (!G.free(x, z, R)) return;
    const key = [x.toFixed(3), z.toFixed(3), dx, dz].join(','); if (seen.has(key)) return; seen.add(key);
    // 在拐角帮助的范围内，侧挪后确实能沿原方向继续走一米。窄缝按侧身的宽度验。
    const free = (a, b, r) => G.free(x + dx * a - dz * b, z + dz * a + dx * b, r);
    let pass = false; for (const r of [R, min]) for (let j = 0; j <= 30 && !pass; j++) for (const b of [j * .02, -j * .02]) {
      if (free(.55, b, r) && free(0, b, r) && free(.25, b, r) && free(.8, b, r) && free(1.12, b, r) && free(1.4, b, r)) { pass = true; break; }
    }
    if (!pass) return;
    n++; move.x = dx; move.y = -dz; const p = P.pos; p.x = x; p.z = z; P.speed = P.vx = P.vz = P.yaw = P.ax = P.az = B.slim = B.holdT = B.holdK = B.easing = B.since = 0;
    let slow = 0, hi = 0;
    for (let i = 0; i < 55; i++) {
      const a = p.x, b = p.z; P.update(dt);
      slow = Math.hypot(p.x - a, p.z - b) < .35 * dt ? slow + 1 : 0; hi = Math.max(hi, slow);
      if ((p.x - x) * dx + (p.z - z) * dz > 1.04) break;
    }
    worst = Math.max(worst, hi); if (hi >= 24) { bad++; if (process.argv.includes('--list')) console.log(id, seed, key, B.last?.id || B.last?.tag, hi); }
  }
  for (const s of [...G.solids, ...G.circles]) if (s.on) for (const dx of [-1, 0, 1]) for (const dz of dx ? [0] : [-1, 1]) {
    const lo = dx ? s.z0 ?? s.z - s.r : s.x0 ?? s.x - s.r, hi = dx ? s.z1 ?? s.z + s.r : s.x1 ?? s.x + s.r;
    const a = dx > 0 ? s.x0 ?? s.x - s.r : dx < 0 ? s.x1 ?? s.x + s.r : dz > 0 ? s.z0 ?? s.z - s.r : s.z1 ?? s.z + s.r;
    for (const t of [-.19, 0, .2, .34]) for (const b of [lo - t, hi + t]) tryAt(dx ? a - dx * .65 : b, dz ? a - dz * .65 : b, dx, dz);
    // 从这条边往相邻障碍物走：正好贴墙、略偏一点、刚好要侧身。
    for (const t of [.4, .43, .51]) for (const sign of [-1, 1]) {
      const b = sign > 0 ? lo - .55 : hi + .55;
      tryAt(dx ? a - dx * t : b, dz ? a - dz * t : b, dz ? sign : 0, dx ? sign : 0);
    }
  }
  return { n, bad, worst };
}
for (const id of [...BANKS, ...SPECIALS]) {
  const map = MAPS[id], bank = BANKS.includes(id), nights = bank ? deal.nightsOf(id) : ['plain']; let n = 0, bad = 0, worst = 0;
  for (let i = 0; i < (bank ? Number(process.argv[2]) || 6 : map.spots.length); i++) {
    const seed = i * 7919 + 5, hand = deal.build(id, { map, seed, tier: i % 3 + 1, night: nights[i % nights.length], slots: 20, plan: bank ? {} : { spot: map.spots[i] } });
    const q = sweep(world(map, hand, { open: true, locks: [] }), id, seed); n += q.n; bad += q.bad; worst = Math.max(worst, q.worst);
  }
  console.log(id, '可通过', n, '卡住', bad, '最长帧数', worst); if (bad) process.exitCode = 1;
}
