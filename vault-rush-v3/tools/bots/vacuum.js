// 吸尘器的剧本：和 tools/bots/kit.js 一个写法（先把人摆到该站的地方，再照人那样按键，最后对数），由 tools/kit/vacuum.mjs 逐段跑。
import { Hand } from './kit.js';

const V = () => globalThis.__vr, hyp = Math.hypot, r2 = (v) => Math.round(v * 100) / 100, sum = (l, f) => l.reduce((a, o) => a + f(o), 0);
const vac = (T) => T.plug('kit/vacuum'), bundles = (S) => sum(S.player.bag.filter((i) => i.type === 'cash'), (i) => i.n), bricks = (S) => S.player.bag.filter((i) => i.m.vac);
const all = (S) => { for (const r of S.areas?.rooms || []) S.api.rooms?.open(r.id); };
const racks = (S) => S.level.shelves.filter((s) => s.type === 'cash' && s.kind === 'cash' && s.n > 3);
/** 沿着一架钞票跑一趟的路：架子前 d 米，平着跑过去，前后各多跑 lead 米。跑道上不许有东西 */
function lane(S, sh, d = 0.75, lead = 2) {
  const G = S.grid, nx = Math.sin(sh.yaw), nz = Math.cos(sh.yaw), ux = nz, uz = -nx, ox = sh.x + nx * d, oz = sh.z + nz * d;
  for (const s of [1, -1]) for (const l of [lead, lead * 0.7, lead * 0.45]) { const a = { x: ox - ux * s * (l + 0.8), z: oz - uz * s * (l + 0.8) }, b = { x: ox + ux * s * (l + 0.8), z: oz + uz * s * (l + 0.8) }; if (G.los(a.x, a.z, b.x, b.z, 0.42) && !G.circles.some((c) => c.on && hyp(c.x - ox, c.z - oz) < l + 0.6)) return { a, b, ux: ux * s, uz: uz * s, l: 2 * (l + 0.8) }; }
  return null;
}
/** 从 a 跑到 b，一步不停。返回最慢的一刻（起步那半秒不算） */
function dash(T, L) {
  const S = T.S, P = S.player; P.stamina = P.st.stamina; T.at(L.a.x, L.a.z, Math.atan2(L.ux, L.uz)); const v = S.run.stats.moveSpeed * (S.run.stats.sprint || 1); P.vx = L.ux * v; P.vz = L.uz * v; let slow = 99, n = 0;
  T.sec(3, { move: { x: L.ux, y: -L.uz }, run: true }, () => { if (++n > 2) slow = Math.min(slow, P.speed); return (P.pos.x - L.a.x) * L.ux + (P.pos.z - L.a.z) * L.uz > L.l - 0.2; }); return slow;
}
/** 跑过 n 处架子，每处之间把背包倒干净（只对数，不装车） */
function rush(T, want = 3) {
  const S = T.S, P = S.player; all(S); T.sec(1.5); P.bag.length = 0; P._weigh(); /* 站着等开门那会儿也吸了几捆，不算 */ const m = vac(T), spot0 = m.n.places, list = racks(S).map((sh) => [sh, lane(S, sh)]).filter(([, l]) => l).slice(0, want), t0 = S.time, clock0 = S.t, left = () => sum(S.level.shelves.filter((s) => s.type === 'cash'), (s) => s.n); let slow = 99, taken = 0, got = 0, brick = 0, odd = 0;
  for (const [sh, l] of list) { const n0 = left(); slow = Math.min(slow, dash(T, l)); T.sec(0.05); taken += n0 - left(); void sh; /* 跑道旁边别的架子也会顺手吸几捆，一起算 */ got += bundles(S); brick += bricks(S).length; odd += P.bag.filter((i) => i.n === 1).length; P.bag.length = 0; P._weigh(); }
  T.at(S.van.at.x, S.van.at.rear + 9, 0); return { places: list.length, spots: m.n.places - spot0, slow: r2(slow), taken, got, brick, odd, lost: r2(t0 - S.time - (S.t - clock0)) };
}

/** 开场，然后站到四周都吸不着的地方（看头一回的提示用，不然一站下就压出砖了） */
function aside(T) {
  const S = T.S, P = S.player.pos, a = S.van.at, keep = S.level.shelves.map((q) => q.n); for (const q of S.level.shelves) q.n = 0; T.begin(); const m = vac(T); S.level.shelves.forEach((q, i) => { q.n = keep[i]; });
  for (let i = 0; i < 90 && (m._shelf(2.8) || S.grid.resolve({ x: P.x, z: P.z }, 0.5) > 0); i++) P.set(a.x + ((i % 9) - 4) * 0.7, 0, a.rear + 2 + Math.floor(i / 9) * 0.8); return m;
}

export const scripts = {
  'vac-run': { opt: { place: 'savings', kit: 'vacuum', seed: 10 }, go(T, S) {
    T.begin(); const r = rush(T), k = S.run.stats.noise; return { ...r, float: T.said.filter((t) => /真空砖|Bricks/.test(t)).slice(0, 3), ok: [['三处架子', r.places === 3], ['不停步，一直快过 4 米一秒', r.slow >= 4], ['吸进来的一捆不少', r.taken > 0 && r.got === r.taken], ['两捆压一块', r.brick === Math.floor((r.taken - r.odd) / 2) && r.odd <= 3], ['每处早到一秒', Math.abs(r.lost - r.spots * k) < 0.12], ['有压砖的声', T.sfx.brick >= r.brick - 3], ['报了数', T.said.some((t) => /真空砖 ×5|Bricks ×5/.test(t))]] };
  } },
  'vac-horn': { opt: { place: 'savings', kit: 'vacuum,horn', seed: 10 }, go(T, S) {
    T.begin(); const r = rush(T); return { ...r, saved: r2(T.plug('kit/horn').saved), ok: [['三处架子', r.places === 3], ['照样吸', r.brick > 0 && r.got === r.taken], ['带着喇叭一秒不丢', Math.abs(r.lost) < 0.12], ['喇叭喊了', !!T.sfx.megaphone]] };
  } },
  'vac-full': { opt: { place: 'savings', kit: 'vacuum' }, go(T, S) {
    T.begin(); all(S); T.sec(1.5); const P = S.player, l = racks(S).sort((a, b) => b.n - a.n), unit = S.take.unit('cash'); let left = 0;
    for (const sh of l) { T.at(sh.x + Math.sin(sh.yaw) * 0.5, sh.z + Math.cos(sh.yaw) * 0.5, sh.yaw + Math.PI); T.sec(4, {}, () => !P.room('cash') || !sh.n); left = sh.n; if (!P.room('cash')) break; }
    T.sec(1); const n = bricks(S).length, slots = r2(P.bagSlots), b = bundles(S), stay = l.some((s) => s.n > 0), hum = T.sfx.bagfull, v0 = P.bagValue(), used0 = S.van.used, c0 = S.run.count.cash || 0; T.at(S.van.at.x, S.van.at.rear + 1.2, Math.PI); T.sec(8, {}, () => !P.bag.length); T.sec(1);
    const mine = T.mine(), pool = S.van.stack.pools.vac; return { cap: P.bagCap, slots, n, b, left, van: r2(S.van.used - used0), value: S.van.value, unit, look: pool && pool.hi - pool.free.length, ok: [['背包吸满', P.bagCap - slots < 0.13 && slots <= P.bagCap + 0.001], ['满了就停', stay && hum === 1], ['一格八块砖', Math.abs((n + (b - n * 2)) / 8 - slots) < 0.01], ['值两倍的钱', Math.abs(v0 - b * unit) < b], ['一块砖占八分之一格车位', Math.abs(S.van.used - used0 - (n + b - n * 2) / 8) < 0.01], ['按一件算、数两捆', mine.length === n + b - n * 2 && S.run.count.cash - c0 === b], ['车厢里码的是砖', !!pool && pool.hi - pool.free.length === n]] };
  } },
  'vac-hands': { opt: { place: 'savings', kit: 'vacuum' }, go(T, S) {
    T.begin(); all(S); T.sec(1.5); const P = S.player, sh = racks(S).sort((a, b) => b.n - a.n)[0], stand = () => T.at(sh.x + Math.sin(sh.yaw) * 0.5, sh.z + Math.cos(sh.yaw) * 0.5, sh.yaw + Math.PI); stand(); T.sec(0.15); const t0 = P.bag.length; P.bag.length = 0; P._weigh(); T.at(S.van.at.x, S.van.at.rear + 9, 0); T.sack(1); const n1 = sh.n; stand(); T.sec(1); const tip = S.interact.cur?.sub || '', held = n1 - sh.n;
    S.carry.release(); T.sec(0.3); const again = n1 - sh.n; const seen = S.run.moves.scoop; T.sec(0.5, { action: true }); const plain = P.bag.filter((i) => i.type === 'cash' && i.n === 1).length, hand = S.run.moves.scoop - seen; T.at(0, 0, 0); return { t0, held, again, tip, plain, hand, ok: [['空手吸了', t0 > 0], ['扛着钱袋不吸', held === 0], ['写着手要空出来', /手空着|Free your/.test(tip)], ['放下就接着吸', again > 0], ['按住照样能手扫', plain > 0], ['连扫只数手扫的', hand > 0 && hand <= plain + 1]] };
  } },
  'vac-floor': { opt: { place: 'savings', kit: 'vacuum' }, go(T, S) {
    T.begin(); for (const s of S.level.shelves) if (s.type === 'cash') s.n = 0; /* 只看地上的，架子先当空的 */ const P = S.player, a = S.van.at, m = vac(T), p0 = m.n.places, x = a.x, z = a.rear + 9, t0 = S.time, c0 = S.t; T.at(x, z + 8, 0); let v = 0; for (let i = 0; i < 9; i++) { const { it, h } = T.make('cash'); it.k = i % 3 ? 1 : 1.4; v += S.take.worth(it); S.items.drop(it, x + (i % 3) * 0.3 - 0.3, 0.1, z + Math.floor(i / 3) * 0.3, 0, 0, 0, { h, hold: 0, spin: 0 }); }
    T.sec(0.6); T.at(x, z + 2.4, Math.PI); T.sec(3, { move: { x: 0, y: 0.6 } }, () => !T.loose('cash').length || P.pos.z < z - 1); T.sec(0.4); const n = bricks(S).length, b = bundles(S), v1 = P.bagValue(), lost = r2(t0 - S.time - (S.t - c0)), places = m.n.places - p0; S.carry._dump(); T.sec(0.4); const l = T.loose('cash'), look = l.filter((q) => q.h.vac).length; T.sec(4.5); const back = bricks(S).length;
    return { n, b, v: Math.round(v), v1, lost, look, back, ok: [['九捆压成四块、剩一捆', n === 4 && b === 9], ['一分钱不少', Math.abs(v - v1) <= 4], ['地上的不扣秒', Math.abs(lost) < 0.1 && places === 0], ['倒在地上也是砖的样子', look === 4], ['砖捡回来还是砖', back === 4]] };
  } },
  'vac-wall': { opt: { place: 'central', kit: 'vacuum' }, go(T, S) { // 锁着的房里那几架：站在墙外、门外任何一处都吸不到；门开了就吸得到
    T.begin(); const P = S.player, G = S.grid, A = S.areas, m = vac(T), hid = S.level.shelves.filter((s) => s.type === 'cash' && s.n > 0 && A?.under(s.x, s.z)), bad = []; let tried = 0; const each = (f) => { for (const sh of hid) for (let a = 0; a < 48; a++) for (const r of [0.6, 0.8, 1, 1.3, 1.6, 2, 2.4]) { const x = sh.x + Math.cos((a / 48) * 6.283) * r, z = sh.z + Math.sin((a / 48) * 6.283) * r; if (G.resolve({ x, z }, 0.4) > 0 || A.under(x, z)) continue; f(sh, x, z); } };
    each((sh, x, z) => { tried++; P.pos.set(x, 0, z); const got = m._shelf(1.6); if (got && A.under(got.x, got.z)) bad.push([r2(x), r2(z)]); }); all(S); T.sec(1.5); let reach = 0; for (const sh of hid) { P.pos.set(sh.x + Math.sin(sh.yaw) * 0.6, 0, sh.z + Math.cos(sh.yaw) * 0.6); if (m._shelf(1.6)) reach++; } T.at(S.van.at.x, S.van.at.rear + 9, 0);
    return { hid: hid.length, tried, leak: bad.slice(0, 5), reach, ok: [['有锁在房里的架子', hid.length > 0], ['试过站在墙外', tried > 10], ['隔着墙、盖着的房吸不到', !bad.length], ['门开了就吸得到', reach === hid.length]] };
  } },
  'vac-tiger': { opt: { place: 'casino', night: 'nor', kit: 'vacuum' }, go(T, S) {
    T.begin(); const P = S.player, C = S.api.tiger, m = T.S.mods.list.find((q) => q.id === 'place/casino'); if (!C || !m) return { skip: '赌场的插件没装上' }; const tg = m.list.find((q) => q.open) || m.list[0]; for (let i = 0; i < 4; i++) { const it = S.take.lay('cash', { kind: 'vacuum', how: 'vacuum', x: 0, z: 0, n: 2 }); it.m.vac = true; S.take.lock(it, 'me'); P.stow(it); }
    const v = P.bagValue(); T.at(tg.mx, tg.mz + 0.2, 0); const o = m.offer(); let max = 0; for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) { const p = { x: tg.mx + x, z: tg.mz + z }; if (S.grid.resolve(p, 0.4) > 0) continue; T.at(p.x, p.z, Math.atan2(tg.mx - p.x, tg.mz - p.z)); T.sec(1.2, { action: true }, () => { max = Math.max(max, tg.meal.n); return !P.bag.length; }); if (max) break; }
    return { kind: o.kind, n: tg.meal.n, max, left: P.bag.length, v, mv: Math.round(tg.meal.v || 0), ok: [['四块砖正好一口', max === 1 && P.bag.length === 0], ['按八捆的钱算', !tg.meal.v || Math.abs(tg.meal.v - v) < 8]] };
  } },
  'vac-lesson': { opt: { place: 'savings', kit: 'vacuum' }, go(T, S) {
    const D = S.state.d.seen, m = aside(T); T.sec(2); const G = S.tut.goal, el = S.hud.e.tut, shown = m.teach.on && S.tut.mk.visible && G?.ic === 'vacuum', line = el.hidden ? '' : el.textContent; T.sec(4); const stay = !el.hidden && S.tut.mk.visible; all(S); T.sec(1.5); const sh = racks(S)[0]; T.at(sh.x + Math.sin(sh.yaw) * 0.5, sh.z + Math.cos(sh.yaw) * 0.5, sh.yaw + Math.PI); T.sec(0.7); const stamp = el.classList.contains('done'); T.sec(1.2); const off = !m.teach.on && el.hidden && !S.tut.on && !S.tut.goal;
    return { line, seen: D['kit.vac'], ok: [['头一回：箭头指着钞票架', shown], ['有一句话', /吸尘器|Vacuum/.test(line)], ['一直指着，没被别的话顶掉', stay], ['压出第一块砖就盖对勾、收走', stamp && off && !!D['kit.vac']], ['第一单的教程没被它算成学过', !D.heist || D.heist !== S.run.no]] };
  } },
};

/** 跑一段。返回 { id, pass, bad:[…], …数 } */
export async function play(id, over = {}) {
  const s = scripts[id]; if (id === 'vac-lesson') delete V().state.d.seen['kit.vac']; else V().state.d.seen['kit.vac'] ||= 1; await V().debug.start({ ch: 6, seed: 7, plan: { cells: 5 }, ...s.opt, ...over });
  const T = new Hand(); let r; try { r = s.go(T, T.S); } catch (e) { r = { ok: [['没抛错', false]], err: String(e.stack).split('\n').slice(0, 5).join(' | ') }; } T.undo(); V().input.bot = null; const bad = (r.ok || []).filter(([, v]) => !v).map(([n]) => n); return { id, pass: !!r.skip || !bad.length, bad, ...r, ok: r.ok?.length };
}
/** 给截图用（tools/story/card.mjs 的 card-look）：沿一架钞票跑，跑到正吸着、或者跑完就停；把背上的倒在脚边 */
function look(T, till) {
  const S = T.S, P = S.player, m = vac(T); all(S); if (!T.run) { T.sec(1.5); const q = racks(S).map((sh) => lane(S, sh)).find(Boolean); T.run = q; T.at(q.a.x, q.a.z, Math.atan2(q.ux, q.uz)); T.sec(0.4); }
  const q = T.run, done = () => (P.pos.x - q.a.x) * q.ux + (P.pos.z - q.a.z) * q.uz > q.l - 0.2; T.sec(4, { move: { x: q.ux, y: -q.uz }, run: true }, () => (till === 'suck' ? bricks(S).length >= 2 && m.on > 0 : done())); return { on: r2(m.on), bricks: bricks(S).length };
}
const spill = (T) => { T.S.carry._dump(); T.sec(0.5); return T.loose('cash').filter((l) => l.h.vac).length; };
/** 凑近了拍：镜头搬到人旁边，只管接下来这一张 */
const close = (T, dx = 2.2, y = 3, dz = 3.4) => { const S = T.S, p = S.player.pos, c = S.camera; c.position.set(p.x + dx, y, p.z + dz); c.lookAt(p.x + dx * 0.12, 0.7, p.z - 0.2); c.updateMatrixWorld(true); };
globalThis.__vacBot = { scripts, play, look, spill, aside, close, hand: () => new Hand() };
