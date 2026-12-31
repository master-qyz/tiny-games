// 收获模型：普通玩家空着口袋，一单能搬走多少底价的货。按真实货架位置和路程一趟趟贪心，车位装不下就踢便宜的。
// 用法：node tools/sim/haul.mjs            六家的装满率、货量、ECO.base 应该是多少
//       node tools/sim/haul.mjs --write    把算出来的六行写回 src/data/tune/eco.js（地图、货量、装备数值、镇店货折价改了就跑一次）
//       --hands=24  有发牌的图取几副牌的平均
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LOOT, BOX_DROPS } from '../../src/data/loot.js';
import { SAFE_DROPS } from '../../src/data/rooms.js';
import { GEAR } from '../../src/data/gear.js';
import { banks, placeOf } from '../../src/data/places.js';
import { ECO, OVER as ROOF } from '../../src/data/tune.js';
import { fairGear } from '../../src/game/eco.js';

/** furn.js 会带进建模代码，模块加载时要摸一下 document：给个什么都接得住的假货 */
function stubDom() {
  const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P(), has: () => true });
  for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
}

// —— 1. 数货：每样离车尾多远。UNIT[容器] = [货, 几件, 单价]
const avg = (list) => list.reduce((a, [t, w]) => a + LOOT[t].value * w, 0) / list.reduce((a, d) => a + d[1], 0);
const BOX = avg(BOX_DROPS), SAFE = avg(SAFE_DROPS);
const UNIT = {
  cash: ['cash'], till: ['cash'], cart: ['cash'], gold: ['gold'], tower: ['gold', 10], coins: ['coin'], sack: ['coin', 1], box: ['small', 6, BOX], safe: ['small', 1, SAFE],
  case: ['jewel'], art: ['painting', 1], pallet: ['pallet', 1], atm: ['atm', 1], statue: ['statue', 1], trophy: ['trophy', 1],
};
export const sides = (l) => [[Math.sin(l.yaw), Math.cos(l.yaw)], ...(['case', 'cart', 'trophy', 'tower', 'till', 'coins', 'sack', 'pallet', 'atm', 'statue'].includes(l.kind) ? [[0, 1], [0, -1], [1, 0], [-1, 0]] : [])];
const reachOf = (l) => (['till', 'box', 'cash'].includes(l.kind) ? .8 : 1.05), WHAT = { cash: '钞票架', till: '收银盘', cart: '钞票车', gold: '金条架', tower: '金条塔', coins: '钱袋堆', sack: '钱袋', box: '保管箱', safe: '保险柜', case: '珠宝柜', art: '名画', pallet: '钞票垛', atm: '提款机', statue: '巨像', trophy: '镇店货' };
const BIG = { pallet: .82, atm: .82, statue: .78 };                                 // 推的、拖的占多宽
let eng = null; export const engine = async () => { if (eng) return eng; stubDom(); const [g, p, f, m, d] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'data/maps/index.js', 'game/deal.js'].map((n) => import(new URL('../../src/' + n, import.meta.url)))); return (eng = { ...g, ...p, ...f, ...m, ...d }); };
const worthOf = (items) => items.reduce((a, [t, n]) => a + LOOT[t].value * n, 0);
/** 站在哪儿够得着一处零碎：正面，或者四周 */
export const nookSides = (q) => [[q.x + Math.sin(q.yaw) * q.reach, q.z + Math.cos(q.yaw) * q.reach], ...(q.round ? [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, c]) => [q.x + a * q.reach, q.z + c * q.reach]) : [])];
/** 哪间房。和 rooms/areas.js 一样按格子框算 */
const roomsOf = (G, map) => { const R = map.rooms.filter((q) => q.r).map((q) => ({ id: q.id, x0: G.X(q.r[0]) - 1, z0: G.Z(q.r[1]) - 1, x1: G.X(q.r[2]) + 1, z1: G.Z(q.r[3]) + 1 })); return { at: (x, z) => R.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)?.id ?? null }; };
/** 一家的货：[[{ type, n, v, d 离车尾几米, x, z, room, name, stand 站在哪几个地方拿 }…] …]，一副牌一份；没有零碎的赌场只有一份。ready = { G, P } 已经摆好的一副 */
export async function units(place, hands = 24, ready = null) {
  const { Grid, planLevel, FURN, MAPS, build, compose } = await engine(), map = MAPS[place], dealt = map.rooms.some((r) => r.spots), odd = !dealt && !!map.nooks, out = []; // odd：特殊地点，货照地图写的件数，每晚只有零碎在变
  for (let k = 0; k < (dealt || odd ? hands : 1); k++) {
    const G = ready?.G || new Grid(dealt || odd ? compose(map, { ...build(place, { seed: k * 7919 + 1 }), ...(odd && { items: [] }) }) : map), { loot, nooks } = ready?.P || planLevel(G, FURN), S = roomsOf(G, G.map), van = { x: G.van.x, z: G.van.rear + 1.4 };
    for (const s of G.solids) if (s.tag === 'gate') s.on = false;                    // 闸门总归要钻开
    const at = (f, x, z, near) => { const n = G.node(f.nav, x, z); return n < 0 || f[n] >= 1e9 || Math.hypot(G.nodeX(f.nav, n) - x, G.nodeZ(f.nav, n) - z) > near ? Infinity : f[n] / 10; };
    const F = {}, dist = (l) => { const r = BIG[l.kind] || (l.kind === 'art' ? .6 : .42), f = (F[r] ||= G.distField(van.x, van.z, r)); if (BIG[l.kind]) return at(f, l.x, l.z, .8); const dep = reachOf(l); return Math.min(...sides(l).map(([a, c]) => at(f, l.x + a * dep, l.z + c * dep, .6))); };
    const list = loot.filter((l) => UNIT[l.kind] && !l.o?.fake).map((l) => { const [type, n = l.n || 1, v = LOOT[type].value] = UNIT[l.kind], d = dist(l); return { type, n: type === 'jewel' ? Math.round((map.unit?.case * ECO.FACE || v) / v) : n, v, d: Number.isFinite(d) ? d : null, x: l.x, z: l.z, room: S.at(l.x, l.z), name: WHAT[l.kind], stand: sides(l).map(([a, c]) => [l.x + a * reachOf(l), l.z + c * reachOf(l)]) }; }); // 展柜：unit.case 是整只的价，几包珠宝倒推回来
    for (const q of nooks || []) { const f = (F[.42] ||= G.distField(van.x, van.z, .42)), d = Math.min(...nookSides(q).map(([x, z]) => at(f, x, z, .6))), one = { d: Number.isFinite(d) ? d : null, x: q.x, z: q.z, room: S.at(q.x, q.z), nook: q.kind, name: q.name, stand: nookSides(q) }; if (q.hand) list.push({ ...one, type: q.items[0][0], n: q.items[0][1], v: LOOT[q.items[0][0]].value }); else list.push({ ...one, type: 'nook', n: 1, v: worthOf(q.items), items: q.items, sec: q.sec, bag: q.items.reduce((a, [t, n]) => a + LOOT[t].bag * n, 0) }); } // hand：里面的东西进不了背包（钱袋、金条），照普通的钱袋金条搬
    out.push(list);
  }
  if (place === 'jewel' && !dealt) for (const u of out) { for (const q of u) { if (q.type === 'jewel') q.n *= 2; if (q.type === 'cash') q.n = Math.round(q.n * 1.6); } u.push({ type: 'coin', n: 4, v: LOOT.coin.value, d: 15 }); } // 珠宝行的旧图货不够，新图照这个量加（展柜两包、钞票多六成、四袋金币）。旧图还在用的时候先按新图的量算，价钱才不会跳
  return out;
}

// —— 2. 搬：每趟挑每秒最值的，时间用完为止
const SLOT = (t) => (t === 'small' ? .5 : LOOT[t].slots), lockT = (zone) => Math.max(1, 1.6 - (zone - 1) * 1.09);     // 撬一只箱子的快慢，跟着手套给的亮区宽度
const eff = (id, key, lv) => GEAR[id].eff[key][lv];
const REAL = [1, 1, 1, 1.05, .85, .95];                                             // 每家的实战系数（按 rank）：贪心模型不会绕路、躲机关、认错门，照旧机器人的搬空率校到这里
const SKILL = .62, OVER = 22, TROPHY = .75, DETOUR = 1;                                       // 普通人有效时间占几成；铃响后还装几秒；几成的夜晚拿得到镇店货；为一处零碎最多绕几米
/** 两处之间大概走几米：同一间直着走，隔着墙得从门绕（最多绕回车那儿） */
const pair = (a, b) => { const e = Math.hypot(a.x - b.x, a.z - b.z) * 1.2; return a.room === b.room ? e : Math.min(e + 5, (a.d ?? 20) + (b.d ?? 20)); };
/** list = 一副牌的货；g = 装备级数 { backpack:2, … }。返回 { value 底价, slots 收获几格, cap 车位, ratio, spots 摸了几处, pieces 搬了几件 } */
export function haul(place, list, g, over = false) {
  const p = placeOf(place), cap = eff('cargo', 'vanSlots', g.cargo), pack = eff('backpack', 'bagCap', g.backpack), arms = eff('exo', 'stackMax', g.exo), v = eff('shoes', 'moveSpeed', g.shoes) * 1.12, ls = eff('exo', 'loadSlow', g.exo), grab = eff('gloves', 'grabRate', g.gloves), stack = eff('gloves', 'stackRate', g.gloves), lock = lockT(eff('gloves', 'lockZone', g.gloves));
  const slow = (kg) => 1 / (1 + kg * .0105 * ls), todo = list.filter((u) => u.type !== 'trophy').map((u) => ({ ...u, left: u.n })), got = [];
  const trip = (u) => { // 这一趟拿几件、花几秒
    const d = u.d ?? 18 + p.rank * 2, bag = (n, sec) => [n, 2 * d / v + n * sec + 1.5];
    switch (u.type) {
      case 'cash': { const n = Math.min(u.left, pack * 8); return [n, d / v + d / (v * slow(n * .6)) + n / (grab * 1.35) + 1.8]; }
      case 'gold': { const n = Math.min(u.left, arms); return [n, d / v + d / (v * slow(n * 10) * .92) + n / stack + 1.8 + n * .15]; }
      case 'coin': return [1, d / v + Math.max(1, d - 7) / (v * .7) + 2.4];
      case 'small': { const n = Math.min(u.left, pack * 2); return [n, 2 * d / v * 1.05 + n * (3 * lock + 1.6) + 1.5]; }
      case 'nook': return bag(1, u.sec);
      case 'jewel': return bag(Math.min(u.left, pack), 4.6);
      case 'painting': return [1, d / v + d / (v * .72) + 5];
      case 'statue': return [1, d / v * 2 + 9];                                     // 挂钩以后绞盘自己拖，人可以去干别的
      default: return [1, d / v + d / 2.6 + 3];                                     // 推的
    }
  };
  const big = Math.max(pack, 1), bagOf = (u, n) => (u.type === 'nook' ? u.bag : (u.type === 'small' ? .5 : LOOT[u.type].bag || 0) * n), nooks = todo.filter((u) => u.type === 'nook');
  /** 顺路摸零碎：背包还有空、绕的路不到 DETOUR 米就捎上，先捎最顺脚的。普通人不会一处处算值不值，只会绕过一眼就看出太便宜的 */
  const along = (u, n, t, left) => {
    let v = n * u.v, room = big - bagOf(u, n); const add = [];
    for (const q of nooks.filter((k) => k !== u && k.left > 0 && k.bag <= room).map((k) => ({ k, m: Math.max(0, Math.min((k.d ?? 20) + pair(k, u) - (u.d ?? 20), 2 * pair(k, u))) })).filter((q) => q.m <= DETOUR).sort((a, b) => a.m - b.m)) { const s = q.m / v0 + q.k.sec + .4; if (q.k.bag <= room && t + s <= left && q.k.v / s > (v / t) * .5) { add.push(q.k); room -= q.k.bag; t += s; v += q.k.v; } }
    return { t, v, add };
  }, v0 = v, seen = new Set(); let pieces = 0;
  const load = (u, n) => { seen.add(u); if (u.type === 'nook') for (const [t, k] of u.items) { pieces += k; for (let i = 0; i < k; i++) got.push([LOOT[t].value, SLOT(t)]); } else { pieces += n; for (let i = 0; i < n; i++) got.push([u.v, SLOT(u.type)]); } };
  let time = (p.time + eff('jammer', 'timeBonus', g.jammer) + OVER) * SKILL * REAL[p.rank];
  for (let k = 0; k < 200; k++) {
    let best = null; for (const u of todo) { if (u.left <= 0) continue; const [n, t0] = trip(u); if (t0 > time) continue; const w = along(u, n, t0, time); if (!best || w.v / w.t > best.r) best = { u, n, t: w.t, r: w.v / w.t, add: w.add }; }
    if (!best) break; best.u.left -= best.n; time -= best.t; load(best.u, best.n); for (const k of best.add) { k.left = 0; load(k, 1); }
  }
  // 装车：先放镇店货，再按每格价钱从高到低
  const T = TROPHY, jack = LOOT.trophy, all = got.reduce((a, x) => a + x[1], 0) + jack.slots * T;
  let room = cap - jack.slots * T, value = jack.value * p.trophyMul * T; got.sort((a, b) => b[0] / b[1] - a[0] / a[1]); for (const [w, s] of got) if (s <= room + 1e-9) { room -= s; value += w; }
  const result = { value, slots: all, cap, ratio: all / cap, spots: seen.size, pieces };
  if (over) {
    // 同一手货多一层空间。差额按安稳驾驶保住的份额算，收入表里车厢原本就扣过 ROAD。
    let left = cap * (1+ROOF.slots) - jack.slots*T, full = jack.value * p.trophyMul*T;
    for (const [w,s] of got) if (s<=left) { left -= s; full += w; }
    result.more = value + (full-value)*ROOF.keep/ROAD;
  }
  return result;
}

/** 特殊地点的地形不像银行绕，实战系数取 1；豪宅看天色，平均走快三成，又没有镇店货，那三格按钞票算。f 跑的时候换上这套数，跑完还回去；银行原样跑 */
export async function asSim(place, f) { const p = placeOf(place), was = { ...p }; if (p.kind === 'special') { p.rank = 0; if (place === 'mansion') { p.time = Math.round(p.time / 1.3); p.trophyMul = .37; } } try { return await f(); } finally { Object.assign(p, was); } }

// —— 3. 换成 ECO.base
const GAIN = 1.12, ROAD = .93;                                                      // 铃响后加价带来的平均抬升；路上掉的
/** 一家六章的底价收入：那一章中段的装备 */
export async function baseRow(place, hands) { const U = await units(place, hands); return [1, 2, 3, 4, 5, 6].map((ch) => Math.round((U.reduce((a, u) => a + haul(place, u, fairGear(ch)).value, 0) / U.length) * GAIN * ROAD / 100) * 100); }

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const hands = +(process.argv.find((a) => a.startsWith('--hands='))?.slice(8) || 24), file = new URL('../../src/data/tune/eco.js', import.meta.url); let src = readFileSync(file, 'utf8'), bad = 0;
  for (const p of banks()) {
    const U = await units(p.id, hands), row = await baseRow(p.id, hands), old = ECO.base[p.id], slots = U.reduce((a, u) => a + u.reduce((s, q) => s + (q.type === 'nook' ? q.items.reduce((b, [t, n]) => b + n * SLOT(t), 0) : q.n * SLOT(q.type)), 0), 0) / U.length, far = U.flat().filter((q) => q.d == null).length;
    const fill = [0, .5, 1].map((f) => { const g = fairGear(p.chapter, f), R = U.map((u) => haul(p.id, u, g)); return { r: R.reduce((a, h) => a + h.ratio, 0) / R.length, cap: R[0].cap }; }), off = Math.max(...row.map((v, i) => Math.abs(v / old[i] - 1)));
    console.log(`${p.id.padEnd(8)} 全场 ${slots.toFixed(0)} 格${far ? `（${far} 处走不到，按平均路程算）` : ''}  章初/中/末 装满率 ${fill.map((f) => `${f.r.toFixed(2)}(${f.cap})`).join(' ')}  base ${row.join(' ')}  ${off > .005 ? `和表上差 ${(off * 100).toFixed(1)}%` : '和表上一致'}`); if (off > .15) bad++;
    src = src.replace(new RegExp(`(\\n    ${p.id}:\\s*)\\[[^\\]]*\\]`), `$1[${row.join(', ')}]`);
  }
  if (process.argv.includes('--write')) { writeFileSync(file, src); console.log('已写回 src/data/tune/eco.js。倍率跟着变，价格不变；再跑一次 node --test tools/eco.test.mjs'); }
  else if (bad) { console.log(`${bad} 家差了 15% 以上：地图或货量改过，跑一次 --write`); process.exitCode = 1; }
}
