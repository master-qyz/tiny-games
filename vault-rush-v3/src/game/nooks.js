// 今晚哪几处藏了零碎。纯函数：同一张图、同一副牌、同一个种子，永远发出同一批。用自己的一支随机数，不动房间牌的次序。
// 规矩：候选 = 家具带的 + 地图里写的；大厅按四角、房间按间轮着挑，保证哪边都有；离今晚的货和别的零碎都隔开；离车越远越值钱；空房最多一处。
import { HOST, ALIAS, kindOf } from '../data/nooks.js';
import { NOOK } from '../data/tune/rooms.js';

const TURN = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // 朝向 0–3 的正前方
/** 家具上的一点落在哪格。r 朝向；x z 是家具自己的米 */
export const onHost = (cx, cz, r, x, z) => { const [s, c] = TURN[r & 3]; return [cx + (x * c + z * s) / 2, cz + (z * c - x * s) / 2]; };
const parse = (t) => t.split('+').map((q) => { const [, type, n] = q.match(/^([a-z]+)(\d*)$/); return [type, +n || 1]; });
const inside = (map, cx, cz) => map.rooms.find(({ r }) => cx > r[0] - 1 && cx < r[2] + 1 && cz > r[1] - 1 && cz < r[3] + 1)?.id ?? null;
const far = (a, b) => Math.hypot(a.cx - b.cx, a.cz - b.cz);

/** 全部候选。props 是拼好今晚的牌以后那张图的家具表；on = 家具在表里第几件 */
export function nookPool(map, props) {
  const out = []; props.forEach(([id, cx, cz, r = 0, o = {}], on) => { const h = HOST[id]; if (!h || o.k || o.nook === 0 || (h.ask && !o.nook)) return; const [x, z] = onHost(cx, cz, r, map.mirrored ? -h.x : h.x, h.z); for (const kind of h.k) out.push({ kind, cx: x, cz: z, r, on, up: o.up || 0 }); });
  for (const [kind, cx, cz, r = 0, o = {}] of map.nooks || []) out.push({ kind, cx, cz, r, on: null, up: o.up || 0 });
  for (const q of out) q.room = inside(map, q.cx, q.cz); return out;
}
/**
 * 发零碎。map 原图，full = compose 以后的图（家具、货都在），hand 今晚的牌，r 随机数；calm = 第一单：不放一拿就响的、要按住的，也不放地上的散金条和钱袋（教学的箭头会先指过去）
 * 返回 [{ kind, as 有别名的地点, on, cx, cz, r, room, lv, items:[[种类, 几件]…] }]
 */
export function dealNooks(place, map, full, hand, r, { calm = false } = {}) {
  const q = NOOK.deal[place]; if (!q) return []; const V = map.rows.flatMap((s, z) => (s.includes('V') ? [[s.indexOf('V'), z]] : []))[0], card = Object.fromEntries(hand.rooms.map((x) => [x.id, x.card]));
  const K = (n) => kindOf(n.kind, place), at = ([, cx, cz]) => ({ cx, cz }), goods = full.loot.map(at), put = hand.rooms.flatMap((x) => x.props.map(at)), keep = [[map.alarm, NOOK.alarm], [map.cat?.at, NOOK.cat]].filter((k) => k[0]).map(([a, d]) => ({ cx: a[0], cz: a[1], d }));
  // 越远越值钱：全场最远那处算 1。够不上这一带身价的种类不来（二级的小费罐不会出现在三级的地方）
  const all = nookPool(map, full.props), way = (n) => Math.hypot(n.cx - V[0], n.cz - V[1]), most = Math.max(1, ...all.map(way)), worth = (n) => q.step.filter((s) => way(n) / most > s).length + 1 + n.up;
  const pool = r.shuffle(all).filter((n) => worth(n) <= K(n).lv[1] && !(calm && (K(n).loud || K(n).hand || K(n).act === 'hold')) && goods.every((g) => far(g, n) >= NOOK.gap) && (n.on != null || put.every((g) => far(g, n) >= NOOK.gap)) && keep.every((g) => far(g, n) >= g.d));
  const half = [(map.rows[4].length - 1) / 2, (map.rows.findIndex((s) => /[#%]/.test(s)) + map.rows.length) / 2], zone = (n) => n.room ?? ((map.mirrored ? n.cx > half[0] : n.cx < half[0]) ? 'w' : 'e') + (n.cz < half[1] ? 'n' : 's'), zones = r.shuffle([...new Set(pool.map(zone))]);
  const want = q.n[0] + Math.floor(r() * (q.n[1] - q.n[0] + 1)), got = [], used = {}, by = {}, ok = (n) => got.every((g) => far(g, n) >= (g.kind === n.kind ? NOOK.same : NOOK.gap + (g.on != null && n.on != null ? NOOK.wall : 0))) && (by[zone(n)] || 0) < (card[n.room] === 'E' ? 1 : n.room ? NOOK.room : 99);
  const n0 = (n) => +(n.kind === 'spill' && !n.room);
  for (let t = 0; t < 12 && got.length < want; t++) for (const z of zones) {
    if (got.length >= want) break; const c = pool.filter((n) => zone(n) === z && (used[n.kind] || 0) < NOOK.most && ok(n)).sort((a, b) => (t || n0(a) === n0(b) ? 0 : n0(b) - n0(a)) || (used[a.kind] || 0) - (used[b.kind] || 0))[0]; // 大厅头一样先撒钱（进门就看得见），往后没摆过的种类先来
    if (c) { got.push(c); used[c.kind] = (used[c.kind] || 0) + 1; by[z] = (by[z] || 0) + 1; }
  }
  // 再掷一次上下浮动；每种小件自己有上下限
  return got.map((n) => { const k = K(n), dice = r(), lv = Math.min(k.lv[1], Math.max(k.lv[0], worth(n) + (dice < NOOK.luck[0] ? -1 : dice > 1 - NOOK.luck[1] ? 1 : 0))); return { kind: n.kind, ...(ALIAS[place]?.[n.kind] && { as: place }), on: n.on, cx: +n.cx.toFixed(3), cz: +n.cz.toFixed(3), r: n.r, room: n.room, lv, items: parse(r.pick(k.give[lv].split(' '))) }; });
}
