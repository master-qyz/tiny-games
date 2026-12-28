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
import { ECO } from '../../src/data/tune.js';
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
const sides = (l) => [[Math.sin(l.yaw), Math.cos(l.yaw)], ...(['case', 'cart', 'trophy', 'tower', 'till', 'coins', 'sack', 'pallet', 'atm', 'statue'].includes(l.kind) ? [[0, 1], [0, -1], [1, 0], [-1, 0]] : [])];
const BIG = { pallet: .82, atm: .82, statue: .78 };                                 // 推的、拖的占多宽
let eng = null; const engine = async () => { if (eng) return eng; stubDom(); const [g, p, f, m, d] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'data/maps/index.js', 'game/deal.js'].map((n) => import(new URL('../../src/' + n, import.meta.url)))); return (eng = { ...g, ...p, ...f, ...m, ...d }); };
/** 一家的货：[[{ type, n, v, d 离车尾几米 }…] …]，一副牌一份；没有发牌的图只有一份 */
export async function units(place, hands = 24) {
  const { Grid, planLevel, FURN, MAPS, build, compose } = await engine(), map = MAPS[place], dealt = map.rooms.some((r) => r.spots), out = [];
  for (let k = 0; k < (dealt ? hands : 1); k++) {
    const G = new Grid(dealt ? compose(map, build(place, { seed: k * 7919 + 1 })) : map), { loot } = planLevel(G, FURN), van = { x: G.van.x, z: G.van.rear + 1.4 };
    for (const s of G.solids) if (s.tag === 'gate') s.on = false;                    // 闸门总归要钻开
    const at = (f, x, z, near) => { const n = G.node(f.nav, x, z); return n < 0 || f[n] >= 1e9 || Math.hypot(G.nodeX(f.nav, n) - x, G.nodeZ(f.nav, n) - z) > near ? Infinity : f[n] / 10; };
    const F = {}, dist = (l) => { const r = BIG[l.kind] || (l.kind === 'art' ? .6 : .42), f = (F[r] ||= G.distField(van.x, van.z, r)); if (BIG[l.kind]) return at(f, l.x, l.z, .8); const dep = ['till', 'box', 'cash'].includes(l.kind) ? .8 : 1.05; return Math.min(...sides(l).map(([a, c]) => at(f, l.x + a * dep, l.z + c * dep, .6))); };
    out.push(loot.filter((l) => UNIT[l.kind] && !l.o?.fake).map((l) => { const [type, n = l.n || 1, v = LOOT[type].value] = UNIT[l.kind], d = dist(l); return { type, n: type === 'jewel' ? Math.round((map.unit?.case || v) / v) : n, v, d: Number.isFinite(d) ? d : null }; })); // 展柜：unit.case 是整只的价，几包珠宝倒推回来
  }
  if (place === 'jewel' && !dealt) for (const u of out) { for (const q of u) { if (q.type === 'jewel') q.n *= 2; if (q.type === 'cash') q.n = Math.round(q.n * 1.6); } u.push({ type: 'coin', n: 4, v: LOOT.coin.value, d: 15 }); } // 珠宝行的旧图货不够，新图照这个量加（展柜两包、钞票多六成、四袋硬币）。旧图还在用的时候先按新图的量算，价钱才不会跳
  return out;
}

// —— 2. 搬：每趟挑每秒最值的，时间用完为止
const SLOT = (t) => (t === 'small' ? .5 : LOOT[t].slots), lockT = (zone) => Math.max(1, 1.6 - (zone - 1) * 1.09);     // 撬一只箱子的快慢，跟着手套给的亮区宽度
const eff = (id, key, lv) => GEAR[id].eff[key][lv];
const REAL = [1, 1, 1, 1.05, .85, .95];                                             // 每家的实战系数（按 rank）：贪心模型不会绕路、躲机关、认错门，照旧机器人的搬空率校到这里
const SKILL = .62, OVER = 22, TROPHY = .75;                                         // 普通人有效时间占几成；铃响后还装几秒；几成的夜晚拿得到镇店货
/** list = 一副牌的货；g = 装备级数 { backpack:2, … }。返回 { value 底价, slots 收获几格, cap 车位, ratio } */
export function haul(place, list, g) {
  const p = placeOf(place), cap = eff('cargo', 'vanSlots', g.cargo), pack = eff('backpack', 'bagCap', g.backpack), arms = eff('exo', 'stackMax', g.exo), v = eff('shoes', 'moveSpeed', g.shoes) * 1.12, ls = eff('exo', 'loadSlow', g.exo), grab = eff('gloves', 'grabRate', g.gloves), stack = eff('gloves', 'stackRate', g.gloves), lock = lockT(eff('gloves', 'lockZone', g.gloves));
  const slow = (kg) => 1 / (1 + kg * .0105 * ls), todo = list.filter((u) => u.type !== 'trophy').map((u) => ({ ...u, left: u.n })), got = [];
  const trip = (u) => { // 这一趟拿几件、花几秒
    const d = u.d ?? 18 + p.rank * 2, bag = (n, sec) => [n, 2 * d / v + n * sec + 1.5];
    switch (u.type) {
      case 'cash': { const n = Math.min(u.left, pack * 8); return [n, d / v + d / (v * slow(n * .6)) + n / (grab * 1.35) + 1.8]; }
      case 'gold': { const n = Math.min(u.left, arms); return [n, d / v + d / (v * slow(n * 10) * .92) + n / stack + 1.8 + n * .15]; }
      case 'coin': return [1, d / v + Math.max(1, d - 7) / (v * .7) + 2.4];
      case 'small': { const n = Math.min(u.left, pack * 2); return [n, 2 * d / v * 1.05 + n * (3 * lock + 1.6) + 1.5]; }
      case 'jewel': return bag(Math.min(u.left, pack), 4.6);
      case 'painting': return [1, d / v + d / (v * .72) + 5];
      case 'statue': return [1, d / v * 2 + 9];                                     // 挂钩以后绞盘自己拖，人可以去干别的
      default: return [1, d / v + d / 2.6 + 3];                                     // 推的
    }
  };
  let time = (p.time + eff('jammer', 'timeBonus', g.jammer) + OVER) * SKILL * REAL[p.rank];
  for (let k = 0; k < 200; k++) {
    let best = null; for (const u of todo) { if (u.left <= 0) continue; const [n, t] = trip(u); if (t <= time && (!best || (n * u.v) / t > best.r)) best = { u, n, t, r: (n * u.v) / t }; }
    if (!best) break; best.u.left -= best.n; time -= best.t; for (let i = 0; i < best.n; i++) got.push([best.u.v, SLOT(best.u.type)]);
  }
  // 装车：先放镇店货，再按每格价钱从高到低
  const T = TROPHY, jack = LOOT.trophy, all = got.reduce((a, x) => a + x[1], 0) + jack.slots * T;
  let room = cap - jack.slots * T, value = jack.value * p.trophyMul * T; got.sort((a, b) => b[0] / b[1] - a[0] / a[1]); for (const [w, s] of got) if (s <= room + 1e-9) { room -= s; value += w; }
  return { value, slots: all, cap, ratio: all / cap };
}

// —— 3. 换成 ECO.base
const GAIN = 1.12, ROAD = .93;                                                      // 铃响后加价带来的平均抬升；路上掉的
/** 一家六章的底价收入：那一章中段的装备 */
export async function baseRow(place, hands) { const U = await units(place, hands); return [1, 2, 3, 4, 5, 6].map((ch) => Math.round((U.reduce((a, u) => a + haul(place, u, fairGear(ch)).value, 0) / U.length) * GAIN * ROAD / 100) * 100); }

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const hands = +(process.argv.find((a) => a.startsWith('--hands='))?.slice(8) || 24), file = new URL('../../src/data/tune/eco.js', import.meta.url); let src = readFileSync(file, 'utf8'), bad = 0;
  for (const p of banks()) {
    const U = await units(p.id, hands), row = await baseRow(p.id, hands), old = ECO.base[p.id], slots = U.reduce((a, u) => a + u.reduce((s, q) => s + q.n * SLOT(q.type), 0), 0) / U.length, far = U.flat().filter((q) => q.d == null).length;
    const fill = [0, .5, 1].map((f) => { const g = fairGear(p.chapter, f), R = U.map((u) => haul(p.id, u, g)); return { r: R.reduce((a, h) => a + h.ratio, 0) / R.length, cap: R[0].cap }; }), off = Math.max(...row.map((v, i) => Math.abs(v / old[i] - 1)));
    console.log(`${p.id.padEnd(8)} 全场 ${slots.toFixed(0)} 格${far ? `（${far} 处走不到，按平均路程算）` : ''}  章初/中/末 装满率 ${fill.map((f) => `${f.r.toFixed(2)}(${f.cap})`).join(' ')}  base ${row.join(' ')}  ${off > .005 ? `和表上差 ${(off * 100).toFixed(1)}%` : '和表上一致'}`); if (off > .15) bad++;
    src = src.replace(new RegExp(`(\\n    ${p.id}:\\s*)\\[[^\\]]*\\]`), `$1[${row.join(', ')}]`);
  }
  if (process.argv.includes('--write')) { writeFileSync(file, src); console.log('已写回 src/data/tune/eco.js。倍率跟着变，价格不变；再跑一次 node --test tools/eco.test.mjs'); }
  else if (bad) { console.log(`${bad} 家差了 15% 以上：地图或货量改过，跑一次 --write`); process.exitCode = 1; }
}
