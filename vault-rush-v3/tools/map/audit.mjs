// 地图体检（第三版）：六家银行按真发出来的牌逐副查，四处特殊地点按镇店货能摆的每个位置查。也是同目录另外四个脚本的共用件。
// 用法：node tools/map/audit.mjs [地点,…] [--n=每家几副，默认 60]。有问题时退出码 1。
// 碰撞、摆放、寻路用的就是游戏里那一份（heist/grid.js plan.js furn.js），房间边界用 heist/rooms/areas.js，牌用 game/deal.js：这里走得通，玩家就走得通。
// 查的事：不重叠不压墙、装卸区和正门让开、锁着的进不去没锁的够得着、重货搬得出、过道够宽、不空旷、机关和人站得住、镜头看得见、断路四条规矩、老物件推得出去。
import { pathToFileURL } from 'node:url';
import { countRoutes } from '../layout.mjs';

// ---------- 引擎 ----------
const src = (f) => import(new URL('../../src/' + f, import.meta.url)); await src('i18n.js'); // 先于下面的假货：它看见 window 会以为自己在网页里
/** furn.js 会带进建模代码，模块加载时要摸一下 document：给个什么都接得住的假货 */
const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P() });
for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
const warn = console.warn; console.warn = () => {};
const [{ Grid }, { planLevel, SPOT }, furn, { Areas, rectOf, spanOf, windowsOf }, { fillMap }, banks, special, zero, deal, { SAFE_DROPS, UNIT }, { CHASE }, { ECO }] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'heist/rooms/areas.js', 'data/maps/index.js', 'data/maps/banks.js', 'data/maps/special.js', 'data/maps/zero.js', 'game/deal.js', 'data/rooms.js', 'data/tune/chase.js', 'data/tune/eco.js'].map(src));
console.warn = warn;
export { Grid, planLevel, Areas, rectOf, spanOf, deal, SAFE_DROPS };
/** 这一批新地图，缺省字段按总表的办法补好。总表还指着旧图的时候也查得了 */
export const MAPS = Object.fromEntries(Object.entries({ ...banks.MAPS, ...special.MAPS, ...zero.MAPS }).map(([id, m]) => [id, fillMap(id, m)]));
export const BANKS = Object.keys(banks.MAPS), SPECIALS = Object.keys(special.MAPS);
/** 新家具、新货的占地。furn.js / plan.js 并进去以后以那边为准，这里只补还没有的 */
export const FURN = { emptyshelf: { w: 1.8, d: 0.6, h: 1.9 }, ...special.NEW_FURN, ...furn.FURN };
for (const [k, v] of Object.entries({ atm: [0.95, 0.7, 0, 0], nap: [0.9, 0.9, 0.8, 0], relic: [0.9, 0.9, 0, 0] })) SPOT[k] ||= v;
/** 推着走的重货：半径（米）。停着的时候按圆柱挡路 */
export const HEAVY = { pallet: 0.82, atm: 0.82, statue: 0.78 };
/** 断路的规矩照 tune/chase.js：离人 far、至少多绕 longer、最多 ratio 倍、闸真的挡住路 bite；carry 抱着镇店货多宽，push 推着大件多宽，man 空手 */
export const T = { far: CHASE.far, longer: CHASE.longer, ratio: CHASE.ratio, bite: CHASE.bite, carry: CHASE.carry, push: 0.82, man: 0.42 };

// ---------- 几何 ----------
/** 点到盒子的距离，在盒内为负 */
export const boxDist = (s, x, z) => { const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1); return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz); };
/** 两个盒子叠进去多少（两个方向里小的那个），不挨着为负 */
export const overlap = (p, q) => Math.min(Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0));
/** 一条折线多长。null = 走不通 */
export const plen = (p) => { if (!p) return Infinity; let n = 0; for (let i = 1; i < p.length; i++) n += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return n; };
const AROUND = [[0, 1], [0, -1], [1, 0], [-1, 0]], OPEN = new Set(['case', 'cart', 'trophy', 'tower', 'till', 'coins', 'sack', 'nap', 'relic']);
/** 从哪几面拿得到 */
const sides = (l) => [[Math.sin(l.yaw), Math.cos(l.yaw)], ...(OPEN.has(l.kind) ? AROUND : [])];
/** 人站在离货心多远的地方拿 */
const depth = (l) => (['till', 'box', 'cash'].includes(l.kind) ? 0.8 : l.kind === 'trophy' ? 1.2 : 1.05);
/** 拿着它走要多宽 */
const wide = (l) => (l.kind === 'art' ? 0.6 : l.kind === 'trophy' ? T.carry : T.man);
/** 平时不在那儿的东西：落下的卷闸、锁、关着的窗 */
const LOOSE = new Set(['cutbar', 'lock', 'window']);

// ---------- 建一晚的关 ----------
/** 背后有墙就贴上去的新家具（back:1）：plan.js 还不认得它们时在这里先贴好，再标 free 不让它贴第二次 */
function snapBack(map) {
  const G = new Grid(map);
  return { ...map, props: map.props.map((p) => {
    const f = special.NEW_FURN[p[0]], [id, cx, cz, q = 0, o = {}] = p; if (!f?.back || o.free) return p;
    const a = (q * Math.PI) / 2, bx = -Math.round(Math.sin(a)), bz = -Math.round(Math.cos(a)), x = G.X(cx), z = G.Z(cz); let gap = null;
    for (const s of G.solids) { if (s.tag !== 'wall') continue; const u = bx ? z : x; if (u < (bx ? s.z0 : s.x0) - 0.1 || u > (bx ? s.z1 : s.x1) + 0.1) continue; const g = (bx ? (bx > 0 ? s.x0 - x : x - s.x1) : bz > 0 ? s.z0 - z : z - s.z1) - f.d / 2; if (Math.abs(g) <= 0.95 && (gap === null || g < gap)) gap = g; }
    return gap === null ? p : [id, cx + (bx * (gap - 0.02)) / 2, cz + (bz * (gap - 0.02)) / 2, q, { ...o, free: true }];
  }) };
}
/**
 * 把一张图加一副牌建成碰撞。hand 可以是 null（只有墙和家具）。o.open：侧窗先开着。
 * bars 每个断点、每扇窗各一道闸（断点先收着、窗先关着），locks 每间房的门锁；开关都走 set()，它顺手让寻路网重算
 */
export function world(raw, hand = null, { open = false, locks = hand?.locks || [] } = {}) {
  const bare = hand ? deal.compose(raw, hand) : { ...raw, props: [...raw.props, ...raw.rooms.flatMap((r) => r.rest || [])], loot: raw.loot || [] }, map = snapBack(bare), G = new Grid(map), plan = planLevel(G, FURN);
  for (const l of plan.loot) if (HEAVY[l.kind]) G.circles.push({ x: l.x, z: l.z, r: HEAVY[l.kind], h: 2, on: true, tag: l.kind, it: l });
  const bar = (o, on, tag, id) => { const s = spanOf(G, o), h = o.dir !== 'v'; return G.solidBox(s.x0 - (h ? 0 : 0.3), s.z0 - (h ? 0.3 : 0), s.x1 + (h ? 0 : 0.3), s.z1 + (h ? 0.3 : 0), { tag, id, h: 2.4, on }); };
  const w = {
    raw, map, hand, G, plan, areas: new Areas(G, map, hand), bars: {}, locks: {}, dock: { x: G.van.x, z: G.van.rear + 1.4 }, cache: new Map(),
    /** 开关几道闸。list 里是实体或名字 */
    set(list, on) { for (const s of [].concat(list)) (typeof s === 'string' ? w.bars[s] : s).on = on; w.touch(); },
    touch() { G.invalidate(); w.cache.clear(); },
    /** 从装车点出发的距离场，同一个宽度只算一次 */
    field(r) { let f = w.cache.get(r); if (!f) w.cache.set(r, (f = G.distField(w.dock.x, w.dock.z, r))); return f; },
    path: (a, b, r = T.man) => G.path(a.x, a.z, b.x, b.z, r), p: ([cx, cz]) => ({ x: G.X(cx), z: G.Z(cz) }),
    cell: (x, z) => `(${((x - G.ox) / 2 - 0.5).toFixed(1)},${((z - G.oz) / 2 - 0.5).toFixed(1)})`, at: (l) => l.kind + w.cell(l.x, l.z),
    room: (i) => hand?.items[i]?.room ?? null, // plan.loot 和 hand.items 顺序一样：先公共区，再一间间
  };
  for (const c of raw.cuts) w.bars[c.id] = bar(c, false, 'cutbar', c.id);
  for (const c of windowsOf(raw)) w.bars[c.id] = bar(c, !open, 'window', c.id);
  for (const r of raw.rooms) w.locks[r.id] = (r.doors || []).map((d) => bar({ at: d.at, n: d.n, dir: d.side === 'N' || d.side === 'S' ? 'h' : 'v' }, locks.includes(r.id), 'lock', r.id));
  w.touch(); return w;
}
/** 走到这件货跟前最近多少米；够不着是 Infinity */
function reach(w, l, r, dep) {
  const { G } = w, f = w.field(r); let d = Infinity;
  for (const [a, c] of sides(l)) { const x = l.x + a * dep, z = l.z + c * dep, n = G.node(f.nav, x, z); if (n < 0 || f[n] >= 1e9 || Math.hypot(G.nodeX(f.nav, n) - x, G.nodeZ(f.nav, n) - z) > 0.75) continue; d = Math.min(d, f[n] / 10); }
  return d;
}
const inside = (G, x, z) => '.:;'.includes(G.floorAt(x, z));
/** 这里站不站得下半径 r 的人 */
const free = (w, c, r) => { const { x, z } = Array.isArray(c) ? w.p(c) : c, { G } = w; return inside(G, x, z) && G.solids.every((s) => !s.on || s.tag === 'gate' || (LOOSE.has(s.tag) && s.tag !== 'window') || boxDist(s, x, z) >= r) && G.circles.every((q) => Math.hypot(q.x - x, q.z - z) >= q.r + r - 0.1); };

// ---------- 摆放 ----------
/** 互相重叠、压进墙里、堵门、堵装卸区 */
function placing(w, say) {
  const { G, plan, cell, at } = w, S = G.solids.filter((s) => !LOOSE.has(s.tag) && s.tag !== 'van' && s.tag !== 'door'), name = (s) => (s.id || s.tag) + cell((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const p = S[i], q = S[j]; if (p.tag === 'wall' && q.tag === 'wall') continue; if (overlap(p, q) > 0.06 && !(p.id === 'counter' && q.id === 'counter')) say(`重叠 ${name(p)} × ${name(q)}`); }
  for (const c of G.circles) for (const s of S) if (boxDist(s, c.x, c.z) < c.r - 0.02) say(`${at(c.it)} 压着 ${s.id || s.tag}`);
  for (const l of plan.loot) if (l.kind === 'coins' || l.kind === 'relic') for (const s of S) if (boxDist(s, l.x, l.z) < 0.4) say(`${at(l)} 离 ${s.id || s.tag} 太近`);
  for (const s of S) if (s.tag === 'prop') { if (s.x1 > G.van.x - 2 && s.x0 < G.van.x + 2 && s.z0 < G.van.rear + 3.1) say(`装卸区里有 ${s.id}`); if (s.x1 > G.front.x0 && s.x0 < G.front.x1 && Math.abs((s.z0 + s.z1) / 2 - G.front.z) < 1.5) say(`正门口有 ${s.id}`); }
  plan.loot.forEach((l, i) => { const id = w.areas.at(l.x, l.z)?.id ?? null; if (id !== w.room(i)) say(`${at(l)} 发在 ${w.room(i)}，几何上却在 ${id}`); });
}
// ---------- 走得到 ----------
/** 锁着的进不去，没锁的够得着；钻开任意一间，里面全够得着，老物件推得出去 */
function reachable(w, say) {
  const { plan, hand, at } = w, small = plan.loot.map((l, i) => ({ l, room: w.room(i) })).filter((v) => !HEAVY[v.l.kind]);
  for (const { l, room } of small) { const v = reach(w, l, wide(l), depth(l)), shut = hand.locks.includes(room); if (!shut && !isFinite(v)) say(`${at(l)} 够不着（没锁）`); if (shut && isFinite(v)) say(`${room} 锁着却进得去`); }
  const relic = small.find((v) => v.l.kind === 'relic'); if (relic && relic.room !== hand.relicRoom) say(`老物件不在 ${hand.relicRoom}`);
  for (const id of hand.locks.length ? hand.locks : [null]) {
    if (id) w.set(w.locks[id], false);
    for (const { l, room } of small) if (id && room === id && !isFinite(reach(w, l, wide(l), depth(l)))) say(`钻开 ${id} 后 ${at(l)} 够不着`);
    if (relic && (!id || relic.room === id) && !isFinite(reach(w, relic.l, T.push, 0))) say(`老物件 ${at(relic.l)} 推不出去`);
    if (id) w.set(w.locks[id], true);
  }
  w.set(Object.values(w.locks).flat(), false);
}
/** 重货逐个往外搬：每一轮至少要有一件出得来 */
function heavies(w, say) {
  const { G } = w; let left = G.circles.slice();
  while (left.length) {
    const ok = left.filter((c) => { c.moving = true; w.touch(); const f = w.field(HEAVY[c.tag]), n = G.node(f.nav, c.x, c.z); c.moving = false; return n >= 0 && f[n] < 1e9 && Math.hypot(G.nodeX(f.nav, n) - c.x, G.nodeZ(f.nav, n) - c.z) < 0.8; });
    if (!ok.length) { for (const c of left) say(`${w.at(c.it)} 搬不出去`); break; } for (const c of ok) c.on = false; left = left.filter((c) => !ok.includes(c));
  }
  for (const c of G.circles) c.on = true; w.touch();
}
/** 到每件货走最宽的那条路，路上最窄有多宽。返回最窄的那个数 */
function lanes(w, say) {
  const { G, plan, dock } = w, n0 = G.nav(0.3), N = n0.NW * n0.NH, cl = new Float32Array(N), best = new Float32Array(N), S = G.solids.filter((s) => s.on && s.tag !== 'gate' && s.tag !== 'window'); let min = 9;
  for (let k = 0; k < N; k++) if (n0.free[k]) { let v = 9; const x = G.nodeX(n0, k), z = G.nodeZ(n0, k); for (const s of S) v = Math.min(v, boxDist(s, x, z)); cl[k] = v; }
  const s = G.node(n0, dock.x, dock.z), q = [s]; best[s] = 9; for (const c of q) for (const m of [c - 1, c + 1, c - n0.NW, c + n0.NW]) { if (m < 0 || m >= N) continue; const v = Math.min(best[c], cl[m]); if (v > best[m] + 1e-3) { best[m] = v; q.push(m); } }
  for (const l of plan.loot) {
    if (HEAVY[l.kind]) continue; let v = 0;
    for (let k = 0; k < N; k++) if (best[k] * 2 > v && Math.hypot(G.nodeX(n0, k) - l.x, G.nodeZ(n0, k) - l.z) < 2.1 && sides(l).some(([a, c]) => G.los(G.nodeX(n0, k), G.nodeZ(n0, k), l.x + a * 1.05, l.z + c * 1.05, 0.1))) v = best[k] * 2;
    min = Math.min(min, v); if (v < 1.45) say(`通道太窄：去 ${w.at(l)} 只有 ${v.toFixed(1)}m`);
  }
  return min;
}
/** 室内离什么都最远的那一点有多空。返回这个数 */
function emptiest(w, say, most) {
  const { G, plan } = w, S = G.solids.filter((s) => s.tag !== 'cutbar' && s.tag !== 'lock'), low = plan.loot.filter((l) => ['coins', 'relic', 'sack'].includes(l.kind)); let v = 0, at = '';
  for (let x = G.ox + 0.5; x < -G.ox; x += 0.5) for (let z = G.oz + 0.5; z < -G.oz; z += 0.5) {
    if (!inside(G, x, z) || (x > G.front.x0 && x < G.front.x1 && z < G.front.z + 2.5)) continue; let d = 9; // 正门口 2.5m 要留给破门和装车
    for (const s of S) if ((d = Math.min(d, boxDist(s, x, z))) <= v) break; if (d <= v) continue;
    for (const c of G.circles) d = Math.min(d, Math.hypot(c.x - x, c.z - z) - c.r); for (const l of low) d = Math.min(d, Math.hypot(l.x - x, l.z - z) - 0.7); if (d > v) { v = d; at = w.cell(x, z); }
  }
  if (v > most) say(`太空 ${at} 周围 ${v.toFixed(1)}m 什么都没有`); return v;
}
// ---------- 机关、人、镜头 ----------
/** 巡逻、人、摄像头、激光、钥匙都在该在的地方。这些不跟着牌变，但货会压到它们头上 */
function fixtures(w, say) {
  const { map, raw, G } = w;
  map.patrol.forEach((q, k) => q.forEach((c, i) => { if (!free(w, c, 0.42)) say(`巡逻 ${k} 路点 ${c} 被占`); else if (!w.path(w.p(c), w.p(q[(i+1) % q.length]), 0.42)) say(`巡逻 ${k} 从 ${c} 走不到下一站`); }));
  for (const p of map.people) for (const [k, c] of [['站', p.at], ['躲', p.hide]]) if (!free(w, c, 0.3)) say(`${p.role} ${k} ${c} 被占`);
  for (const p of map.people) if (p.out && !'.:;,'.includes(G.floorAt(w.p(p.out).x, w.p(p.out).z))) say(`${p.role} 跑出去的位置 ${p.out} 不在地上`);
  map.cams.forEach((c, k) => { const { x, z } = w.p(c); if (!inside(G, x, z) || !G.wallNear(Math.round(c[0]), Math.round(c[1]))) say(`摄像头 ${k} 背后没有墙`); });
  for (const l of [...map.lasers, ...raw.rooms.map((r) => r.trap).filter(Boolean)]) for (const [p, q] of [[l.a, l.b], [l.b, l.a]]) { const a = w.p(p), b = w.p(q), t = 0.9 / Math.hypot(b.x - a.x, b.z - a.z); if (!inside(G, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) say(`激光端点 ${p} 不在室内`); }
  if (map.alarm ? !inside(G, w.p(map.alarm).x, w.p(map.alarm).z) : !Object.values(special.MAPS).some((m) => m.rows === raw.rows || m === map)) say('没有报警钮'); // 特殊地点可以不写（印钞厂没人按报警钮）
  for (const r of raw.rooms) if (r.key) { const { x, z } = w.p(r.key); if (!G.solids.some((s) => s.tag === 'wall' && boxDist(s, x, z) < 0.3)) say(`${r.id} 钥匙没贴墙`); }
}
/** 空房里挂着钥匙：钥匙前面站得下人 */
function keys(w, say) { for (const r of w.hand.rooms) if (r.key) { const q = w.raw.rooms.find((m) => m.id === r.id).key, { x, z } = w.p(q), a = (q[2] * Math.PI) / 2; if (!free(w, { x: x + Math.sin(a) * 0.75, z: z + Math.cos(a) * 0.75 }, 0.42)) say(`${r.id} 钥匙前面站不下人`); } }
const TALL = { till: 1.1, cash: 0.8, box: 1, gold: 0.5, trophy: 1, case: 1 };
/** 镜头从南边斜看：货不能背对镜头，也不能被南边的高东西挡住 */
function camera(w, say) {
  for (const l of w.plan.loot) {
    if (HEAVY[l.kind]) continue; const y = TALL[l.kind] || 0.4, x = l.x + Math.sin(l.yaw) * 0.3, z = l.z + Math.cos(l.yaw) * 0.3;
    if (Math.cos(l.yaw) < -0.5 && ['cash', 'box', 'gold', 'art', 'safe'].includes(l.kind)) say(`${w.at(l)} 背对镜头`);
    for (const q of w.G.solids) if (q.h < 9 && q.tag !== 'gate' && !LOOSE.has(q.tag) && x > q.x0 - 0.1 && x < q.x1 + 0.1 && q.z0 > z + 0.1 && (q.h - y) * 0.78 > q.z1 - z) say(`${w.at(l)} 被南边的 ${q.id || q.tag} 挡住`);
  }
}
/** 站在任何空地上，寻路都不会把人认到隔断另一头，也没有站得住却走不出去的角落（推得走的重货不算挡路） */
function corners(w, say) {
  const { G } = w, f = G.distField(w.dock.x, w.dock.z, T.man, null, true), t = { x: 0, z: 0 }; let far = 0, at = '', isle = 0, ip = '';
  for (let x = G.ox + 0.3; x < -G.ox; x += 0.3) for (let z = G.oz + 0.3; z < -G.oz; z += 0.3) {
    if (!'.:;,'.includes(G.floorAt(x, z)) || G.at(G.CX(x), G.CZ(z)) === 'E' || G.at(G.CX(x), G.CZ(z)) === 'w') continue; t.x = x; t.z = z; if (G.resolve(t, 0.4, { circles: false }) > 0) continue;
    const k = G.node(f.nav, x, z), nx = G.nodeX(f.nav, k), nz = G.nodeZ(f.nav, k), d = Math.hypot(nx - x, nz - z); if (d > Math.max(0.35, far) && !G.los(x, z, nx, nz, 0.05)) { far = d; at = w.cell(x, z); } if (f[k] >= 1e9) { isle++; ip = w.cell(x, z); }
  }
  if (at) say(`寻路会认错边：${at} 偏 ${far.toFixed(1)}m`); if (isle > 3) say(`有 ${isle} 个站得住却走不出去的点，如 ${ip}`);
}
// ---------- 断路 ----------
/** 拿镇店货时能站在哪几面，离车近的排前面 [{ x, z, len }]。off 人站在货心外多远 */
export function stands(w, t, r = T.carry, off = 1.15) {
  const n = w.G.nav(r), out = [];
  for (const [a, c] of AROUND) { const x = t.x + a * off, z = t.z + c * off, m = w.G.node(n, x, z); if (m < 0 || Math.hypot(w.G.nodeX(n, m) - x, w.G.nodeZ(n, m) - z) > 0.5) continue; const len = plen(w.path({ x, z }, w.dock, r)); if (isFinite(len)) out.push({ x, z, len }); }
  return out.sort((p, q) => p.len - q.len);
}
/**
 * 站在 s 这儿，断 cut 这一处断不断得。返回几种守法各自的结果 [{ cut, post 守门的站哪, only 只弹开哪扇窗, ok, why, len, base }]。
 * 银行：断出楼的口 → 开侧窗、守侧窗；断楼里的口 → 侧窗也开、守正门，那样不行再守侧窗。
 * 特殊地点：cut.open 写了断了以后弹开哪几扇，cut.guard 写了守门的站哪；几扇窗里只开得了一扇的时候也要走得通。
 * 这种口不要求闸自己挡住路（bite 只带出去给人看）：印钞厂的钞版室铁门，旁边还有一条路，多绕全靠守正门的人
 */
export function judge(w, cut, s, r = T.carry) {
  const { raw, bars, dock } = w, wins = windowsOf(raw).map((c) => c.id), go = (shut) => { for (const k in bars) bars[k].on = shut.includes(k); w.touch(); const l = plen(w.path(s, dock, r)); for (const k in bars) bars[k].on = false; w.touch(); return l; };
  const base = go(wins), bite = go([cut.id, ...wins]) - base, gap = boxDist(bars[cut.id], s.x, s.z), door = cut.guard === 'front' && !cut.exit ? ['front'] : [];
  const ways = !cut.open ? (cut.exit ? [['window', []]] : [['front', ['front']], ['window', ['window']]]).map(([post, shut]) => ({ post, shut }))
    : [{ post: cut.guard, shut: door.length || cut.open.length < 2 ? door : [cut.guard] }, ...(cut.open.length > 1 ? cut.open.map((only) => ({ post: cut.guard, only, shut: [...door, ...wins.filter((k) => k !== only)] })) : [])];
  return ways.map(({ post, only, shut }) => {
    const len = go([cut.id, ...shut]), why = gap < T.far ? `离人 ${gap.toFixed(1)}m` : !isFinite(len) ? '死路' : !cut.open && bite < T.bite ? '没挡住' : len - base < T.longer ? `只多绕 ${(len - base).toFixed(1)}m` : len > base * T.ratio ? `绕了 ${(len / base).toFixed(1)} 倍` : '';
    return { cut: cut.id, post, only: only || '', ok: !why, why, len, base, bite };
  });
}
/** 镇店货离车够远、今晚至少有一处能断、推着老物件也总有一种断法留得出路。返回合格的断法 */
function cutting(w, say) {
  const { raw, plan, hand, dock } = w, t = plan.loot.find((l) => l.kind === 'trophy'), id = hand.trophyRoom, wins = windowsOf(raw).map((c) => c.id); if (!raw.cuts.length || !t) return [];
  const [s] = stands(w, t); if (!s) { say(`${id} 展台走不到`); return []; } if (s.len < 20) say(`${id} 离车只有 ${s.len.toFixed(1)}m`);
  const ok = raw.cuts.flatMap((c) => judge(w, c, s)).filter((j) => j.ok); if (!ok.length) say(`${id} 今晚没有一处能断`);
  const L = plan.loot.find((l) => l.kind === 'relic'); if (L && ok.length && ![...new Set(ok.map((j) => j.cut))].some((c) => { w.set(c, true); const p = w.path(L, dock, T.push); w.set(c, false); return p; })) say(`推着大件从 ${hand.relicRoom} 出发，怎么断都没路`);
  w.set(wins, true); return ok;
}
// ---------- 停车位 ----------
/** 突发“运钞车”停的位置：不压东西、离面包车有空当、车尾后面站得下人，推着大件照样进得了正门和侧窗。返回问题 */
export function truckSpot(id) {
  const raw = MAPS[id], w = world(raw, deal.build(id, { map: raw, seed: 9 }), { open: true }), { G, dock } = w, bad = [], { x, z } = w.p(raw.truck), box = { x0: x - 1.15, x1: x + 1.15, z0: z - 2.6, z1: z + 2.6 };
  const doors = [{ x: G.front.x, z: G.front.z + 1.5 }, ...windowsOf(raw).map((c) => spanOf(G, c))], go = () => doors.map((s) => plen(w.path(s, dock, T.push))), before = go();
  for (const s of G.solids) if (s.on && overlap(s, box) > 0) bad.push(`运钞车压着 ${s.id || s.tag}`);
  const side = Math.abs(x - G.van.x) - 1.15 - 1.06, tail = G.front.z - 0.35 - box.z1; if (side < 1) bad.push(`离面包车只有 ${side.toFixed(1)}m`); if (tail < 2) bad.push(`车尾后面只有 ${tail.toFixed(1)}m`);
  G.solidBox(box.x0, box.z0, box.x1, box.z1, { tag: 'truck', h: 2.6 }); w.touch(); go().forEach((l, i) => { if (!isFinite(l) || l > before[i] + 4) bad.push(`停了运钞车以后${i ? '侧窗' : '正门'}到车尾 ${before[i].toFixed(1)} → ${l.toFixed(1)}m`); });
  return { bad, side, tail };
}
/** 侧窗、裂缝、门这类口子两边 deep 米内有没有实物挡着（墙不算）。返回压着的东西 */
export function clearBoth(w, o, deep, slim = 0.1) {
  const s = spanOf(w.G, o), h = (o.dir || 'h') === 'h', box = { x0: s.x0 + (h ? slim : -deep), x1: s.x1 - (h ? slim : -deep), z0: s.z0 - (h ? deep : -slim), z1: s.z1 + (h ? deep : -slim) };
  return [...w.G.solids.filter((q) => q.on && q.tag !== 'wall' && !LOOSE.has(q.tag) && overlap(q, box) > 0.02).map((q) => q.id || q.tag), ...w.G.circles.filter((c) => boxDist(box, c.x, c.z) < c.r).map((c) => c.tag)];
}

// ---------- 整张图 ----------
/** 收问题：同一句话只记一次，记下第一回是哪个种子 */
const book = () => { const m = new Map(); return { m, say: (seed) => (s) => { const v = m.get(s); if (v) v[0]++; else m.set(s, [1, seed]); }, list: () => [...m].sort((p, q) => q[1][0] - p[1][0]).map(([s, [n, seed]]) => `${s}  ×${n}（种子 ${seed}）`) }; };
/** 第 i 副按哪种夜晚发：信用社不锁门，头两副是固定的第一单、镇店货指定在 B 房的第二单；珠宝行隔两副来一晚假画 */
const planOf = (id, i) => (id === 'corner' ? [{ fixed: 'first' }, { jackAt: 'B' }][i] || {} : { locks: 2, on: id === 'jewel' && i % 3 === 2 ? ['fakeart'] : [] });
/** 一家银行发 n 副牌逐副查。货单轮着来，镇店货房接着上一晚。返回 { id, bad, lane 最窄, empty 最空, cuts 每间房各断点合格几次, ways 新路多长, ms } */
export function auditBank(id, n = 60, draw = null) {
  const raw = MAPS[id], B = book(), nights = deal.nightsOf(id), cuts = {}, ways = [], t0 = performance.now(); let lane = 9, empty = 0, last = null;
  for (let i = 0; i < n; i++) {
    const seed = i * 104729 + BANKS.indexOf(id) + 1, say = B.say(seed), map = draw ? draw(seed) : raw, hand = deal.build(id, { map, seed, night: nights[i % nights.length], last, relic: 'x', tier: 2, plan: planOf(id, i) }), w = world(map, hand); last = hand.trophyRoom;
    placing(w, say); reachable(w, say); heavies(w, say); lane = Math.min(lane, lanes(w, say)); empty = Math.max(empty, emptiest(w, say, 3.4)); keys(w, say); camera(w, say);
    for (const c of windowsOf(raw)) { const hit = clearBoth(w, c, 1.6); if (hit.length) say(`侧窗两边 1.6m 有 ${hit}`); }
    if (draw || i < 12) fixtures(w, say); corners(w, say);
    if (raw.cuts.length) { const c = (cuts[hand.trophyRoom] ||= { n: 0 }); c.n++; const ok = cutting(w, say); ways.push(...ok.map((j) => j.len)); for (const k of new Set(ok.map((j) => j.cut))) c[k] = (c[k] || 0) + 1; }
  }
  const say = B.say(0), w = world(raw, deal.build(id, { map: raw, seed: 1, tier: 2 })); for (const [k, [cx, cz, want, r = 0.42]] of Object.entries(raw.claims?.routes || {})) { const g = countRoutes(w.G, { x: w.G.front.x, z: w.G.front.z + 0.5 }, w.p([cx, cz]), r); if (g.length < want) say(`去${k}只有 ${g.length} 条路，想要 ${want} 条`); }
  return { id, n, bad: B.list(), lane, empty, cuts, ways: ways.sort((p, q) => p - q), ms: performance.now() - t0 };
}
const value = (l, map) => (l.kind === 'trophy' ? 12000 * ECO.FACE * (map.jack || 1) : l.kind === 'box' ? 6 * 1856 * ECO.FACE : (UNIT[l.kind] || 0) * (['cash', 'till', 'cart', 'gold', 'coins'].includes(l.kind) ? l.n : 1));
/** 货分几处：离得不到 3.5m 的算一处。太集中就没得选 */
function spread(w, say, F) {
  const rest = w.plan.loot.map((l) => ({ l, v: value(l, w.raw) })).sort((p, q) => q.v - p.v), total = rest.reduce((a, s) => a + s.v, 0), G = [], near = (p, q, d) => Math.hypot(p.x - q.x, p.z - q.z) < d;
  while (rest.length) { const s = rest.shift(), g = [s]; for (let i = rest.length - 1; i >= 0; i--) if (near(rest[i].l, s.l, 3.5)) g.push(rest.splice(i, 1)[0]); G.push({ at: s.l, v: g.reduce((a, q) => a + q.v, 0) }); }
  G.sort((p, q) => q.v - p.v); if (G.length < 6) say(`只有 ${G.length} 处货`); if (G[0].v / total > (F.jackpot || 0.3) + 0.005) say(`${w.at(G[0].at)} 一带占了全场 ${((G[0].v / total) * 100).toFixed(0)}%`);
  for (const k of ['cash', 'box', 'gold']) if (!(F.pairs || []).includes(k)) { const L = w.plan.loot.filter((l) => l.kind === k); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (near(L[i], L[j], 2.3)) say(`${w.at(L[i])} 和 ${w.at(L[j])} 挨在一起`); }
  return total;
}
/** 一处特殊地点：镇店货能摆的每个位置各查一遍。豪宅的镇店货是套娃保险柜（loot 里拿一垛钞票占着位置），推着走，按推车的宽度算 */
export function auditSpecial(id) {
  const raw = MAPS[id], F = raw.claims || {}, B = book(), out = { id, spots: [], routes: {}, lane: 9, empty: 0 }, r = raw.doll ? T.push : T.carry, t0 = performance.now();
  raw.spots.forEach((spot, i) => {
    const say = B.say(i), hand = deal.build(id, { map: raw, seed: i + 1, slots: 20, plan: { spot } }), w = world(raw, hand), s = w.p(spot), k = w.plan.loot.findIndex((l) => (l.kind === 'trophy' || raw.doll) && Math.hypot(l.x - s.x, l.z - s.z) < 0.05), t = w.plan.loot[k];
    if (!t) return say('镇店货没摆在今晚的位置'); if (w.room(k) !== raw.rooms.find((q) => q.deep)?.id) say('镇店货不在最深的那间');
    placing(w, say); reachable(w, say); heavies(w, say); out.lane = Math.min(out.lane, lanes(w, say)); out.empty = Math.max(out.empty, emptiest(w, say, F.empty || 2.8)); fixtures(w, say); camera(w, say); corners(w, say); out.total = spread(w, say, F);
    for (const c of windowsOf(raw)) if (clearBoth(w, c, 1).length) say(`${c.id} 两边 1m 有 ${clearBoth(w, c, 1)}`);
    for (const c of w.G.circles) if (c.it === t) c.on = false; w.touch();
    const at = stands(w, t, r, raw.doll ? 0.95 : 1.15), js = at.map((a) => raw.cuts.map((c) => judge(w, c, a, r))); if (!at.length) return say('镇店货走不到'); if (at[0].len < 20) say(`镇店货离车只有 ${at[0].len.toFixed(1)}m`);
    js.forEach((v) => { if (!v.some((q) => q.every((j) => j.ok))) say('站在某一面拿，没有一处能断'); }); // 每处都要有一面能断；每一面都要有一处能断
    raw.cuts.forEach((c, k) => { if (!js.some((v) => v[k].every((j) => j.ok))) say(`${c.id} 站哪一面都断不得：${js[0][k].map((j) => j.only + j.why)}`); }); out.spots.push({ spot, len: at[0].len, js: raw.cuts.flatMap((c, k) => js.find((v) => v[k].every((j) => j.ok))?.[k] || []) }); w.set(windowsOf(raw).map((c) => c.id), true);
    if (!i) for (const [k, [cx, cz, want, q = 0.42]] of Object.entries(F.routes || {})) { const g = countRoutes(w.G, { x: w.G.front.x, z: w.G.front.z + 0.5 }, w.p([cx, cz]), q); out.routes[k] = g.map((v) => v.len); if (g.length < want) say(`去${k}只有 ${g.length} 条路，想要 ${want} 条`); }
  });
  return { ...out, bad: B.list(), ms: performance.now() - t0 };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = process.argv.slice(2), n = +(arg.find((a) => a.startsWith('--n='))?.slice(4) || 60), only = arg.find((a) => !a.startsWith('--'))?.split(',') || [...BANKS, ...SPECIALS]; let bad = 0;
  for (const id of only) {
    const special = SPECIALS.includes(id), r = special ? auditSpecial(id) : auditBank(id, n), t = special ? { bad: [] } : truckSpot(id), all = [...r.bad, ...t.bad]; bad += all.length;
    console.log(`\n${id}  最窄 ${r.lane.toFixed(2)}m  最空 ${r.empty.toFixed(1)}m  ${Math.round(r.ms)}ms`);
    if (special) { for (const k in r.routes) console.log(`  去${k}：${r.routes[k].length} 条路，${r.routes[k].map((v) => v + 'm').join(' / ')}`); for (const s of r.spots) console.log(`  镇店货 ${s.spot} 到车 ${s.len.toFixed(1)}m：${s.js.map((j) => `${j.cut}${j.only && '/' + j.only} ${j.len.toFixed(0)}m${j.bite < T.bite ? '（闸自己只挡 ' + j.bite.toFixed(1) + 'm）' : ''}`).join('，')}`); }
    else console.log(`  ${n} 副；${Object.entries(r.cuts).map(([k, o]) => `${k} 房 ${o.n} 晚：${Object.entries(o).filter((e) => e[0] !== 'n').map((e) => e.join(' ')).join(' ')}`).join('；') || '不断路'}  新路 ${r.ways[0]?.toFixed(0) ?? '-'}～${r.ways.at(-1)?.toFixed(0) ?? '-'}m  运钞车离面包车 ${t.side.toFixed(1)}m 车尾后 ${t.tail.toFixed(1)}m`);
    for (const m of all) console.log('  ✗ ' + m);
  }
  console.log(bad ? `\n${bad} 处问题` : '\n全部通过'); process.exit(bad ? 1 : 0);
}
