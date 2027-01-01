// 点位体检：六家银行每晚有几处能动手拿的地方、什么价、离车多远、挤不挤；再让三种人各搬一遍，看“会挑”比“见啥拿啥”多赚几成。
// 用法：node tools/sim/spots.mjs                 点位表（三档各 40 副牌）+ 三种人的收入表（各 24 副）
//       node tools/sim/spots.mjs --hands=8 --only=corner,savings   少跑几副、只看几家
//       node tools/sim/spots.mjs --list=corner:7   把一副牌的每一处列出来
//       node tools/sim/spots.mjs --only=mansion,mint,port   三处特殊地点（赌场另有 casino.mjs）。它们没有档位，按能去的头一章和最后一章各算一遍；豪宅的钞票垛是替套娃柜占位置的，码头的六只集装箱不算在内
import { ECO } from '../../src/data/tune.js';
import { LOOT } from '../../src/data/loot.js';
import { GEAR } from '../../src/data/gear.js';
import { TIER_RULES } from '../../src/data/chapters.js';
import { banks, placeOf } from '../../src/data/places.js';
import { fairGear, notesOf } from '../../src/game/eco.js';
import { nightOf } from '../../src/game/special.js';
import { engine, units, haul, asSim } from './haul.mjs';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const V = 4.8, FAR = 1e9, IN_BAG = new Set(['cash', 'small', 'jewel', 'nook']), BULK = new Set(['pallet', 'atm', 'statue']);
/** 哪一档的牌：第一档没有锁、没有坏牌；二档起有锁和坏牌，珠宝行还有假画 */
const planOf = (place, tier) => (tier < 2 ? { locks: 0, badOk: '' } : { locks: 2, badOk: 'EWM', on: TIER_RULES[place].slice(0, tier - 1) });

const odd = (place) => placeOf(place).kind === 'special', six = (place) => Math.min(6, placeOf(place).chapter), CH = { mansion: [3, 6], mint: [6], port: [6] }; // 特殊地点：第几章去得了
/** 特殊地点没有档位和牌：今晚肥瘦、镇店货摆哪由种子定，架子上的件数跟着车位走 */
const tonight = (place, seed, ch) => ({ seed, plan: nightOf(place, { special: { done: { [place]: 1 } } }, seed), slots: GEAR.cargo.eff.vanSlots[fairGear(ch).cargo] });
/** 一副牌铺开：每处 { kind, type, n, v 一件多少钱, x, z, room, d 离车尾几米, acc 站在哪拿 } */
export async function board(place, seed, tier = 1, plan = {}, ch = six(place)) {
  const { Grid, planLevel, FURN, MAPS, build, compose } = await engine(), map = MAPS[place], hand = build(place, odd(place) ? tonight(place, seed, ch) : { seed, tier, plan: { ...planOf(place, tier), ...plan } }), G = new Grid(compose(map, hand)), P = planLevel(G, FURN);
  for (const s of G.solids) if (s.tag === 'gate') s.on = false;
  const van = { x: G.van.x, z: G.van.rear + 1.4 }, U = (await units(place, 1, { G, map, P }))[0], from = G.distField(van.x, van.z, .42);
  const at = (f, x, z) => { const n = G.node(f.nav, x, z); return n < 0 || f[n] >= FAR || Math.hypot(G.nodeX(f.nav, n) - x, G.nodeZ(f.nav, n) - z) > .8 ? Infinity : f[n] / 10; };
  const spots = U.map((u) => { let best = null; for (const [x, z] of u.stand) { const d = at(from, x, z); if (!best || d < best.d) best = { x, z, d }; } return { ...u, acc: best, d: Number.isFinite(best?.d) ? best.d : u.d }; });
  return { G, map, hand, van, spots, at };
}

// —— 1. 数点位
const tile = (G, s) => `${Math.floor(G.CX(s.x) / 4)},${Math.floor(G.CZ(s.z) / 3)}`;
function measure(B) {
  const { spots, G, map, hand } = B, near = spots.map((a) => Math.min(...spots.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))), val = (s) => s.v * s.n, rows = map.rows, top = rows.findIndex((r) => /[#%]/.test(r)), mx = G.W / 2 - .5, mz = (top + G.H - 1) / 2, corner = new Set(spots.map((s) => `${G.CX(s.x) < mx ? 'W' : 'E'}${G.CZ(s.z) < mz ? 'N' : 'S'}`));
  return { n: spots.length, small: spots.filter((s) => val(s) < 700 * ECO.FACE).length, mid: spots.filter((s) => val(s) >= 700 * ECO.FACE && val(s) < 3000 * ECO.FACE).length, big: spots.filter((s) => val(s) >= 3000 * ECO.FACE).length, kinds: new Set(spots.map((s) => s.name)).size, areas: new Set(spots.map((s) => tile(G, s))).size, corners: corner.size, gap: Math.min(...near), gapAvg: near.reduce((a, b) => a + b, 0) / near.length, dMin: Math.min(...spots.map((s) => s.d ?? 99)), dMax: Math.max(...spots.map((s) => s.d ?? 0)), total: spots.reduce((a, s) => a + val(s), 0), pieces: spots.reduce((a, s) => a + (s.type === 'nook' ? s.items.reduce((b, i) => b + i[1], 0) : s.n), 0), nooks: hand.nooks?.length || 0 };
}

// —— 2. 三种人
const eff = (id, key, lv) => GEAR[id].eff[key][lv], REAL = [1, 1, 1, 1.05, .85, .95], SKILL = .62, OVER = 22;
const slotOf = (t) => (t === 'small' ? .5 : LOOT[t].slots), piecesOf = (s, n) => (s.type === 'nook' ? s.items.flatMap(([t, k]) => Array(k).fill([LOOT[t].value, LOOT[t].slots])) : Array.from({ length: n }, () => [s.v, slotOf(s.type)]));
/** 一处一处真的走过去拿。lam = null 见啥拿啥（near）；lam = 数：出门前先想好这一趟，挑每秒最值的几处串成一条路，每格车位当它值 lam 块（装满了自然不碰占地方的） */
function walk(place, B, g, lam) {
  const p = placeOf(place), cap = eff('cargo', 'vanSlots', g.cargo), pack = eff('backpack', 'bagCap', g.backpack), arms = eff('exo', 'stackMax', g.exo), sp = eff('shoes', 'moveSpeed', g.shoes) * 1.12, ls = eff('exo', 'loadSlow', g.exo), grab = eff('gloves', 'grabRate', g.gloves) * 1.35, stack = eff('gloves', 'stackRate', g.gloves), lock = Math.max(1, 1.6 - (eff('gloves', 'lockZone', g.gloves) - 1) * 1.09);
  const S = B.spots.filter((s) => s.type !== 'trophy' && s.acc && Number.isFinite(s.acc.d)).map((s) => ({ ...s, left: s.n })), D = (B.mat ||= S.map((s) => { const f = B.G.distField(s.acc.x, s.acc.z, .42); return S.map((q) => Math.min(80, B.at(f, q.acc.x, q.acc.z))); }));
  let time = (p.time + eff('jammer', 'timeBonus', g.jammer) + OVER) * SKILL * REAL[p.rank], van = [], pieces = 0; const seen = new Set();
  const leg = (i, j) => (i < 0 ? S[j].d : j < 0 ? S[i].d : D[i][j]), slow = (kg) => 1 + kg * .0105 * ls, unit = (s) => (s.type === 'nook' ? s.bag : s.type === 'small' ? .5 : LOOT[s.type].bag || 0), inBag = (s) => IN_BAG.has(s.type);
  const most = (s, room) => (inBag(s) ? Math.min(s.left, Math.floor(room / unit(s) + 1e-6)) : s.type === 'gold' ? Math.min(s.left, arms) : Math.min(1, s.left));
  const sec = (s, n) => ({ cash: n / grab + .5, gold: n / stack + .5, coin: .8, small: n * (3 * lock + 1.6), jewel: 4.6 * n, painting: 3, statue: 9, pallet: 3 + s.d / 2.6 - s.d / sp, atm: 3 + s.d / 2.6 - s.d / sp, nook: s.sec + .3 })[s.type];
  const worth = (s, n) => piecesOf(s, n).reduce((a, [v, z]) => a + Math.max(0, v - lam * z), 0), kilo = (s, n) => (inBag(s) ? .6 * n : LOOT[s.type].heft * n);
  /** 一趟的账：依次去 list 里的几处，再回车 */
  const tour = (list) => { let t = 1.2, v = 0, room = pack, kg = 0, at = -1; const take = []; for (const i of list) { const s = S[i], n = most(s, room); if (!n) return null; t += (leg(at, i) / sp) * slow(kg) + sec(s, n); v += lam == null ? 1 : worth(s, n); if (inBag(s)) room -= unit(s) * n; kg += kilo(s, n); take.push([i, n]); at = i; } t += Math.max(.2, (leg(at, -1) / sp) * slow(kg) - (S[at].type === 'coin' ? 7 / sp : 0)); return { t, v, r: v / t, take, list }; };
  const plan = () => { // 每处当头一站试一遍，再一处处往里插，越插越划算才插；占手的只能排最后
    const one = S.map((s, i) => (s.left > 0 ? tour([i]) : null)).filter((q) => q && q.v > 0 && q.t <= time).sort((a, b) => b.r - a.r).slice(0, 14); let best = null;
    for (let q of one) { for (;;) { let up = null; for (let i = 0; i < S.length; i++) { if (S[i].left <= 0 || q.list.includes(i)) continue; const hands = !inBag(S[i]), last = q.list.at(-1), full = !inBag(S[last]); if (hands && full) continue; for (let k = hands ? q.list.length : 0; k <= q.list.length - (full ? 1 : 0); k++) { const w = tour([...q.list.slice(0, k), i, ...q.list.slice(k)]); if (w && w.t <= time && w.r > (up || q).r * 1.001) up = w; } } if (!up) break; q = up; } if (!best || q.r > best.r) best = q; }
    return best;
  };
  /** 见啥拿啥：离自己最近的那一处，不管值不值；一碰上装不下（游戏里跳“背包满了”）或者手里抱上了东西，就回车 */
  const near = () => {
    const list = []; let room = pack, at = -1, got = null;
    for (;;) {
      let b = -1; S.forEach((s, i) => { if (s.left > 0 && !list.includes(i) && (b < 0 || leg(at, i) < leg(at, b))) b = i; }); if (b < 0) break; const s = S[b], n = most(s, room); if (!n) break;
      const w = tour([...list, b]); if (!w || w.t > time) break; got = w; list.push(b); at = b; if (!inBag(s) || n < s.left) break; room -= unit(s) * n;
    }
    return got;
  };
  for (let k = 0; k < 60; k++) {
    const q = lam == null ? near() : plan(); if (!q) break; time -= q.t; for (const [i, n] of q.take) { S[i].left -= n; seen.add(i); const got = piecesOf(S[i], n); pieces += got.length; van.push(...got); }
    van.sort((a, b) => b[0] / b[1] - a[0] / a[1]); let r = cap; van = van.filter(([, z]) => (z <= r + 1e-9 ? ((r -= z), true) : false)); // 车满了：便宜的换下来
  }
  return { value: van.reduce((a, x) => a + x[0], 0), spots: seen.size, pieces };
}
const avg = (l, f) => l.reduce((a, x) => a + f(x), 0) / l.length;
/** 三种人在一家各搬 hands 副，返回平均底价和处数、件数 */
export const crowd = (place, hands, ch = six(place)) => asSim(place, () => three(place, hands, ch));
async function three(place, hands, ch) {
  const g = fairGear(ch), Bs = []; for (let k = 0; k < hands; k++) Bs.push(await board(place, k * 7919 + 1, 1, {}, ch)); const T = LOOT.trophy.value * placeOf(place).trophyMul * .75, sum = (R) => ({ v: avg(R, (r) => r.value) + T, spots: avg(R, (r) => r.spots), pieces: avg(R, (r) => r.pieces) });
  const wild = sum(Bs.map((B) => walk(place, B, g, null))), H = Bs.map((B) => haul(place, B.spots, g)), mid = avg(H, (h) => h.value); let wise = null;
  for (const lam of [0, 500, 1000, 1500, 2200].map(v => v * ECO.FACE)) { const r = sum(Bs.map((B) => walk(place, B, g, lam))); if (!wise || r.v > wise.v) wise = { ...r, lam }; }
  return { wild, mid: { v: mid, spots: avg(H, (h) => h.spots), pieces: avg(H, (h) => h.pieces) }, wise, k: notesOf(ch) / LOOT.cash.value };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const only = arg('only', '').split(',').filter(Boolean), list = (only.length ? only.map(placeOf) : banks()).filter((p) => p.kind !== 'special' || CH[p.id]), hands = +arg('hands', 40), H2 = +arg('crowd', Math.min(24, hands)), f1 = (n) => n.toFixed(1), one = arg('list');
  if (one) { const [id, seed] = one.split(':'), B = await board(id, +seed || 1); for (const s of B.spots.sort((a, b) => a.d - b.d)) console.log(`${String(s.name).padEnd(6)} ${s.room || '大厅'}  离车 ${f1(s.d ?? -1)} 米  ${s.type === 'nook' ? s.items.map((i) => i.join('×')).join(' ') : s.type + '×' + s.n}  底价 ${Math.round(s.v * s.n)}  @${f1(B.G.CX(s.x))},${f1(B.G.CZ(s.z))}`); process.exit(0); }
  console.log(`| 银行 | 档 | 点位 | 小/中/大 | 其中零碎 | 种类 | 总件数 | 全场底价 | 离车近–远 | 最近两处 | 平均间距 | 占几块 | 四角 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const p of list) for (const tier of CH[p.id] || [1, 2, 3]) {
    const M = []; for (let k = 0; k < hands; k++) M.push(measure(await board(p.id, k * 7919 + 1, tier, {}, CH[p.id] ? tier : undefined))); const r = (f) => `${Math.min(...M.map(f))}–${Math.max(...M.map(f))}`;
    console.log(`| ${p.name} | ${CH[p.id] ? `第 ${tier} 章` : tier} | ${f1(avg(M, (m) => m.n))}（${r((m) => m.n)}） | ${f1(avg(M, (m) => m.small))}/${f1(avg(M, (m) => m.mid))}/${f1(avg(M, (m) => m.big))} | ${f1(avg(M, (m) => m.nooks))} | ${f1(avg(M, (m) => m.kinds))} | ${Math.round(avg(M, (m) => m.pieces))} | ${Math.round(avg(M, (m) => m.total))} | ${f1(avg(M, (m) => m.dMin))}–${f1(avg(M, (m) => m.dMax))} | ${f1(Math.min(...M.map((m) => m.gap)))} | ${f1(avg(M, (m) => m.gapAvg))} | ${f1(avg(M, (m) => m.areas))} | ${f1(avg(M, (m) => m.corners))} |`);
  }
  if (H2) { console.log(`\n| 银行（${H2} 副） | 见啥拿啥 | 普通人 | 会挑的 | 会挑比乱拿 | 一单几处（乱/普/挑） | 搬几件（乱/普/挑） |\n|---|---|---|---|---|---|---|`);
    for (const p of list) for (const ch of CH[p.id] || [undefined]) { const c = await crowd(p.id, H2, ch), $ = (r) => `${Math.round(r.v * c.k)}（底价 ${Math.round(r.v)}）`; console.log(`| ${p.name}${ch ? ` 第 ${ch} 章` : ''} | ${$(c.wild)} | ${$(c.mid)} | ${$(c.wise)} | +${Math.round((c.wise.v / c.wild.v - 1) * 100)}% | ${[c.wild, c.mid, c.wise].map((r) => f1(r.spots)).join(' / ')} | ${[c.wild, c.mid, c.wise].map((r) => Math.round(r.pieces)).join(' / ')} |`); } }
}
