// 摆放方案：把地图里的货物、家具算成确切的坐标、朝向和碰撞盒。纯逻辑，不碰模型。
// level.js 照着它建模，tools/map/audit.mjs 照着它体检（两边走的是同一段代码，体检过的就是玩家走的）。

import { HOST, DEEP, kindOf } from '../data/nooks.js';
import { TRUCK, NOOK } from '../data/tune/rooms.js';

/** 货物容器：[左右宽, 进深, 高, 靠墙时要不要自动贴墙] */
export const SPOT = {
  cash: [1.8, 0.6, 1.9, 1], gold: [1.8, 0.9, 1, 1], box: [1.86, 0.55, 2.1, 1], safe: [0.9, 0.7, 1, 1], cart: [1.2, 0.7, 0.95, 0], case: [1.06, 1.06, 1.45, 0], art: [1, 0.5, 1.2, 1], trophy: [1, 1, 0.8, 0], coins: [1.4, 1.4, 0, 1], tower: [1, 1, 0.8, 0],
  atm: [0.95, 0.7, 0, 0], nap: [0.9, 0.9, 0.8, 0], relic: [0.9, 0.9, 0, 0], // 提款机推得走，和钞票垛一样按圆柱挡路；值班椅是实心的；老物件自己管碰撞
};
/** 不在 furn.js 里的老装饰：[宽, 进深, 高] */
export const DECO = { plant: [0.5, 0.5, 1], crate: [0.9, 0.9, 1], lamp: [0.36, 0.36, 0.4], barrier: [1.6, 0.3, 1] };
/** 背靠墙放的家具：背后不到 0.9m 有墙就自动贴上去 */
const BACKED = new Set(['atm', 'vending', 'cabinet', 'bookcase', 'cooler', 'archive', 'copier', 'generator', 'sofa', 'bench']);
export const TILL_H = 1.05;
const HANG_H = 1.85, LEAF = 3.7;

/** 押运车停的地方（地图写了 truck 才有）：中心、宽、长。院角的杂物让开它，地上画着车位 */
export const bayOf = (G, map) => map.truck && { x: G.X(map.truck[0]), z: G.Z(map.truck[1]), w: TRUCK.w + 0.5, l: TRUCK.l + 0.3 };
/** 背后最近的墙面（panels 为真时展墙也算）：返回 { gap 背面到墙面的距离, h, panel } */
function behind(G, x, z, yaw, d, panels) {
  const bx = -Math.round(Math.sin(yaw)), bz = -Math.round(Math.cos(yaw)); let best = null;
  for (const s of G.solids) {
    if (s.tag !== 'wall' && !(panels && s.id === 'panel')) continue;
    const u = bx ? z : x, u0 = bx ? s.z0 : s.x0, u1 = bx ? s.z1 : s.x1; if (u < u0 - 0.1 || u > u1 + 0.1) continue;
    const gap = (bx ? (bx > 0 ? s.x0 - x : x - s.x1) : bz > 0 ? s.z0 - z : z - s.z1) - d / 2;
    if (gap < -0.95 || gap > 0.95 || (best && gap >= best.gap)) continue;
    best = { gap, h: s.h, panel: s.id === 'panel' };
  }
  return best && { ...best, bx, bz };
}
const solid = (G, x, z, yaw, w, d, h, o) => { const s = Math.abs(Math.sin(yaw)) > 0.5, a = (s ? d : w) / 2, b = (s ? w : d) / 2; return G.solidBox(x - a, z - b, x + a, z + b, { tag: 'prop', h, ...o }); };

/**
 * 外墙的墙中线：墙只画半截高，飞高的钱袋、倒塌的金条会翻出去再也捡不回来，items.js 拿这些线把它们挡回屋里。
 * 每条 { k: 0 挡 x / 1 挡 z, c: 线的位置, s: 屋里在线的哪一侧, a, b: 沿墙的范围 }
 */
export function rimOf(G) {
  const out = [], half = 1.001;
  for (let cz = 0; cz < G.H; cz++) for (let cx = 0; cx < G.W; cx++) {
    if (!'#%E'.includes(G.at(cx, cz))) continue; const x = G.X(cx), z = G.Z(cz);
    for (const s of [-1, 1]) { if (G.at(cx - s, cz) === ' ') out.push({ k: 0, c: x, s, a: z - half, b: z + half }); if (G.at(cx, cz - s) === ' ') out.push({ k: 1, c: z, s, a: x - half, b: x + half }); }
  }
  return out;
}

/**
 * 算出一张地图的全部摆放，并把碰撞盒加进 grid。FURN 由调用方传入（furn.js 会带进建模代码，这里不想依赖）。
 * 返回 { loot:[{kind,x,z,yaw,n,o,…}], props:[{id,x,z,yaw,o,mod,solid}], nooks:[{kind,on,x,y,z,yaw,items,sec,reach,…}] }；taken：今晚没有镇店货，原位换一件别的
 */
export function planLevel(G, FURN, { taken = false } = {}) {
  const map = G.map, fill = map.fill, loot = [], props = [], host = [], snap = (x, z, yaw, d, panels, by = 0.02) => { const b = behind(G, x, z, yaw, d, panels); return b ? { x: x + b.bx * (b.gap - by), z: z + b.bz * (b.gap - by), b } : { x, z, b: null }; };
  // 打开的圆门靠在门洞左侧的墙上，占着一块地方
  for (const g of runs(G, 'O')) { const right = map.rightHinge, x = right ? g.at(-1).x + 1 : g[0].x - 1, z = g[0].z; G.solidBox(x + (right ? .3 : -LEAF), z + 0.5, x + (right ? LEAF : -.3), z + 1.15, { tag: 'prop', id: 'leaf', h: 2.4 }); }
  // 家具先落位：展墙要给名画当墙
  for (const [no, [id, cx, cz, r = 0, o = {}]] of (map.props || []).entries()) {
    const f = FURN[id]; if (!f && !DECO[id]) { console.warn(`家具 ${id} 没有登记，跳过`); continue; } const [w0, d, h] = f ? [f.w, f.d, f.h] : DECO[id], w = w0 * (o.k || 1), yaw = (r * Math.PI) / 2; let p = { x: G.X(cx), z: G.Z(cz) };
    if ((BACKED.has(id) || f?.back) && !o.free) p = snap(p.x, p.z, yaw, d);
    const q = { id, x: p.x, z: p.z, yaw, w, d, h, o, mod: !!(f?.mod || o.mod), solid: null }; props.push(q); host[no] = q; // mod：这里只放碰撞盒，模型由那一处的插件自己建
    if (f?.gate) for (const s of [-1, 1]) { const e = (w - f.gate * (o.k || 1)) / 2, k = s * (w - e) / 2; solid(G, p.x + Math.cos(yaw) * k, p.z - Math.sin(yaw) * k, yaw, e, d, h, { id }); }
    else q.solid = solid(G, p.x, p.z, yaw, w, d, h, { id });
  }
  const list = map.loot.slice();
  const T = list.findIndex((l) => l[0] === 'trophy'); if (T >= 0 && taken && map.swap) list[T] = [map.swap, ...list[T].slice(1)]; // 原位换一件高价货
  for (const [kind, cx, cz, r = 0, o = {}] of list) {
    const yaw = (r * Math.PI) / 2, S = SPOT[kind], n = o.n ?? fill[kind] ?? 1; let x = G.X(cx), z = G.Z(cz), it = { kind, x, z, yaw, n, o };
    if (kind === 'art') {
      const q = snap(x, z, yaw, 0.08, true); it.hang = !!q.b && q.b.h >= HANG_H; it.lift = it.hang && q.b.h > 2.4 ? 0.25 : 0;
      if (it.hang) { it.x = q.x; it.z = q.z; } else { const e = snap(x, z, yaw, S[1], false, 0.12); it.x = e.x; it.z = e.z; solid(G, it.x, it.z, yaw, S[0], S[1], S[2], { id: kind }); }
    } else if (S) {
      if (S[3] && !o.free) { const q = snap(x, z, yaw, S[1], false, kind === 'coins' ? 0.12 : 0.02); it.x = q.x; it.z = q.z; }
      if (S[2]) it.solid = solid(G, it.x, it.z, yaw, S[0], S[1], S[2], { id: kind });
    }
    loot.push(it);
  }
  // 墙根摆了东西的格子不再挂画、放灭火器（decor.js 只认空地字符）
  const mark = (x, z, a) => { const cx = G.CX(x), cz = G.CZ(z); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = G.at(cx + i, cz + j); if (!'.:;'.includes(c) || c === ' ') continue; if (Math.abs(G.X(cx + i) - x) < 0.72 + a[0] && Math.abs(G.Z(cz + j) - z) < 0.72 + a[1]) { const s = G.rows[cz + j]; G.rows[cz + j] = s.slice(0, cx + i) + 'u' + s.slice(cx + i + 1); } } };
  for (const p of props) if (p.h > 0.6) mark(p.x, p.z, half(p.yaw, p.w, p.d)); for (const l of loot) { const S = SPOT[l.kind]; if (S && l.kind !== 'case') mark(l.x, l.z, half(l.yaw, S[0], S[1])); }
  const nooks = nookPlan(G, map.nooks, host, mark);
  G.marks.B = loot.filter((l) => l.kind === 'coins'); // 灯光在钱袋堆上方打一圈光
  return { loot, props, nooks };
}
/** 零碎落位：家具带的跟着家具走（家具会自动贴墙），单独摆的照地图写的；挡路的几种加碰撞盒 */
function nookPlan(G, list, host, mark) {
  return (list || []).filter((q) => q.items).map((q) => {
    const K = kindOf(q.kind, q.as), p = q.on == null ? null : host[q.on], h = p && HOST[p.id], yaw = p ? p.yaw : (q.r * Math.PI) / 2, s = Math.sin(yaw), c = Math.cos(yaw), it = { ...q, on: p?.id ?? null, yaw, name: K.name, back: !!K.back, round: !!K.round, hand: !!K.hand, solid: null, sec: (K.act === 'hold' ? NOOK.sec[q.kind] ?? NOOK.sec.hold : NOOK.sec.tap) + q.items.reduce((a, [t, n]) => a + n * (t === 'cash' ? NOOK.each : NOOK.dear), 0) };
    if (p) p.o = { ...p.o, nook: 1 }; // 只让今晚实际放了零碎的家具腾出台面，不改地图原件
    const dx = h && (G.map.mirrored ? -h.x : h.x); it.x = p ? p.x + dx * c + h.z * s : G.X(q.cx); it.z = p ? p.z - dx * s + h.z * c : G.Z(q.cz); it.y = h ? h.y : 0; it.reach = p ? Math.max(NOOK.reach.free, p.d / 2 - (K.back ? h.z : 0) + .45) : NOOK.reach.free + (K.foot ? .2 : 0);
    const b = !p && DEEP[q.kind] && behind(G, it.x, it.z, yaw, DEEP[q.kind] * 2); if (b) { it.x += b.bx * (b.gap - .01); it.z += b.bz * (b.gap - .01); }
    if (!p && K.foot) { it.solid = solid(G, it.x, it.z, yaw, ...K.foot, { id: 'nook' }); mark(it.x, it.z, [.3, .3]); } else if (!p && q.kind === 'frame') mark(it.x, it.z, [.4, .3]); return it;
  });
}
const half = (yaw, w, d) => (Math.abs(Math.sin(yaw)) > 0.5 ? [d / 2, w / 2] : [w / 2, d / 2]);
/** 同类门格按横向连续分组 */
export function runs(G, c) {
  const left = (G.marks[c] || []).slice(), res = [];
  while (left.length) { const a = left.shift(), g = [a]; let i; while ((i = left.findIndex((b) => b.cz === a.cz && b.cx === g[g.length - 1].cx + 1)) >= 0) g.push(left.splice(i, 1)[0]); res.push(g); }
  return res;
}
/** 一张地图上各类货物的件数（镇店货除外），收益估算和体检都用它 */
export function stockOf(map) {
  const s = { cash: 0, gold: 0, coin: 0, box: 0, jewel: 0, painting: 0, pallet: 0, statue: 0 }, f = map.fill, T = { cash: 'cash', till: 'cash', cart: 'cash', gold: 'gold', coins: 'coin', sack: 'coin', case: 'jewel', art: 'painting', pallet: 'pallet', statue: 'statue' };
  for (const [k, , , , o = {}] of map.loot) { if (k === 'trophy') continue; if (k === 'box') s.box += 6; else if (k === 'safe') s.box++; else if (T[k]) s[o.gold ? 'gold' : T[k]] += ['case', 'art', 'pallet', 'statue', 'sack'].includes(k) ? 1 : o.n ?? f[k]; }
  return s;
}
