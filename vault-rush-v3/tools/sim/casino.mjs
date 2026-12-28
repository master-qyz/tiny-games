// 赌场整晚小模型：八只铁皮老虎喂不喂、喂哪只、再不再嚼，和“一次都不喂”比。灯和吐币用游戏里的真规则（game/tigerOdds.js），路程用真地图。
// 看两件事：会挑的（只喂八盏灯的）该比不赌多赚，乱喂的该倒亏。2026-12 每种 400 晚：会挑的 105–120，见赌就押 80–97，随手喂 99–107。
// 比设计稿 4.8 节那张表（会挑的 118–128、见赌就押 88–113）低。查到的原因：旧脚本把一整塔金条算一口，照“一口两根”改对以后旧脚本自己也降到 107–124（第 2、4、6 章）；
// 前两章还差几个点，没查出是哪来的（试过把一群老虎之间的路程当成零，几乎不变），所以拿它比打法之间的高低可以，别拿它定绝对数。
// 早到的那几秒（TIGER.sec）在这个模型里只值 2–4 个点；灯数和倍数是方案写死的，别动。
// 用法：node tools/sim/casino.mjs [每种几晚，300 晚一章约 15 秒] [--ch=2,3,4,5,6] [--night=nor|gen|tight]
import { pathToFileURL } from 'node:url';
import { MAPS as PLACES4, NEW_FURN } from '../../src/data/maps/special.js';
import { GEAR } from '../../src/data/gear.js';
import { LOOT, BOX_DROPS } from '../../src/data/loot.js';
import { SAFE_DROPS } from '../../src/data/rooms.js';
import { SPECIALS, stock } from '../../src/data/special.js';
import { TIGER } from '../../src/data/tune/special.js';
import { fairGear } from '../../src/game/eco.js';
import { makeRng } from '../../src/game/deal.js';
import { chew, setup, spit } from '../../src/game/tigerOdds.js';
import { units } from './haul.mjs';

const avg = (D) => D.reduce((a, [t, w]) => a + LOOT[t].value * w, 0) / D.reduce((a, x) => a + x[1], 0);
// 每种货：一件值多少、占几个车位、占背包几格（不写 = 抱手里）、多重
const KIND = { cash: { v: LOOT.cash.value, s: 1 / 8, bag: 1, kg: 1 }, gold: { v: LOOT.gold.value, s: 1 / 2, kg: 10 }, coin: { v: LOOT.coin.value, s: 1, kg: 12 }, box: { v: avg(BOX_DROPS), s: 1 / 2, bag: 1, kg: 1 }, safe: { v: avg(SAFE_DROPS), s: 1 / 2, bag: 1, kg: 1 }, jewel: { v: LOOT.jewel.value, s: 1, bag: 2, kg: 2 }, art: { v: LOOT.painting.value, s: 4, kg: 8 }, trophy: { v: LOOT.trophy.value * SPECIALS.casino.trophyMul, s: 4, kg: 10 }, token: { v: 0, s: 1 / 8, bag: 1, kg: 1 } };
const FROM = { cash: 'cash', till: 'cash', cart: 'cash', gold: 'gold', coins: 'coin', sack: 'coin', box: 'box', safe: 'safe', case: 'jewel', art: 'art', trophy: 'trophy' }, COUNT = { box: 6 }, FOOD = ['cash', 'gold', 'coin'];

/** 真地图上量一遍：{ spots:[{ k 货架, u 货, n }], M 两两步行几米 }；点的次序 = 车尾、八只老虎、各处货 */
export async function measure() {
  await units('corner', 1); const [{ Grid }, { planLevel }, { FURN }, { fillMap }] = await Promise.all(['heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'data/maps/index.js'].map((f) => import(new URL('../../src/' + f, import.meta.url)))); for (const k in NEW_FURN) FURN[k] ??= NEW_FURN[k]; // 先叫一次 units：它会垫好建模代码要的假 document
  const map = fillMap('casino', PLACES4.casino), G = new Grid(map), { loot } = planLevel(G, FURN), out = (o) => ({ x: o.x + Math.sin(o.yaw || 0), z: o.z + Math.cos(o.yaw || 0) }), tig = map.tigers.map(({ at: [cx, cz], a: face = 0 }) => ({ x: G.X(cx) + Math.sin(face) * 1.6, z: G.Z(cz) + Math.cos(face) * 1.6 }));
  for (const s of G.solids) if (s.tag === 'gate') s.on = false; const spots = loot.filter((l) => FROM[l.kind]).map((l) => ({ k: l.kind, u: FROM[l.kind], n: COUNT[l.kind] || l.n || 1, ...out(l) })), P = [{ x: G.van.x, z: G.van.rear + 1.4 }, ...tig, ...spots];
  const walk = (a, b) => { const p = G.path(a.x, a.z, b.x, b.z, .42); if (!p) return 60; let s = 0; for (let k = 1; k < p.length; k++) s += Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z); return s; }; return { tigers: tig.length, spots, M: P.map((a) => P.map((b) => (a === b ? 0 : walk(a, b)))) };
}

const STACK = 1.39, EFF = .92, DODGE = .0062, OVERTIME = 1.2; // 手熟以后快几成；走位损耗；每个保安每秒扑到人的机会；铃响后路上多绕
/** 一个人的本事 */
export const body = (ch) => { const g = fairGear(ch), e = (id, k) => GEAR[id].eff[k][g[id]]; return { cap: e('cargo', 'vanSlots'), v: e('shoes', 'moveSpeed') * 1.12, bag: e('backpack', 'bagCap') * 8, arms: e('exo', 'stackMax'), slow: e('exo', 'loadSlow'), grab: e('gloves', 'grabRate') * STACK, stack: e('gloves', 'stackRate') * STACK, quiet: e('jammer', 'timeBonus') }; };
const work = (B, u, n) => (u === 'cash' ? .4 + n / (B.grab * (1 + Math.min(1.8, .015 * n))) : u === 'token' ? .8 + n / 16 : u === 'box' || u === 'safe' ? 5.6 * n : u === 'jewel' ? 5.8 * n : u === 'gold' ? .3 + n / (B.stack * (1 + Math.min(.9, .035 * n))) : .9);
const GROUPS = [[0, 1, 2, 3], [4, 5, 6, 7]]; // 左右两群。币落在各自那只旁边，一趟把一群的顺路都扫了
/** 从 at 起就近一堆一堆地扫，最多 room 枚 → { n, v, m 走几米, at 停在哪, got:[[堆, 几枚]] } */
const sweep = (g, at, room, M) => { const left = g.piles.filter((p) => p.n), o = { n: 0, v: 0, m: 0, at, got: [] }; while (left.length && room > 0) { left.sort((a, b) => M[o.at][a.at] - M[o.at][b.at]); const p = left.shift(), n = Math.min(p.n, room); o.m += M[o.at][p.at]; o.at = p.at; o.n += n; o.v += n * p.v; room -= n; o.got.push([p, n]); } return o; };
/**
 * 一晚 → { v 车上的底价, meals 喂几顿, hits 中几顿, again 再嚼几次 }。W = measure()，B = body(章)，kind 哪种夜
 * pol 打法 = { feed 一趟最多喂几只（0 = 不赌）, min 至少亮几盏才喂, again 剩几盏以上再嚼（0 = 不再嚼）, stand 站着等它嚼完, det 肯绕几米, stay 铃响后还装几秒 }
 */
export function night(W, B, kind, pol, seed) {
  const r = makeRng(seed), tig = setup(kind, seed ^ 0x55aa, false), n0 = W.spots.length, S = [...W.spots.map((s) => ({ u: s.u, n: stock(s.k, s.n, B.cap), v: KIND[s.u].v, at: 1 + W.tigers + W.spots.indexOf(s) })), ...GROUPS.map((g) => ({ u: 'token', piles: g.map((i) => ({ at: 1 + i, n: 0, v: 0 })), get n() { return this.piles.reduce((a, p) => a + p.n, 0); }, get at() { return this.piles.find((p) => p.n)?.at ?? this.piles[0].at; } }))], M = W.M, log = { meals: 0, hits: 0, again: 0 };
  let t = 0, bell = SPECIALS.casino.time + B.quiet, van = [], caught = 0, more = 0; const speed = (kg, hand) => (B.v * (hand ? 1.02 : 1.14)) / (1 + kg * .0105 * B.slow), pace = () => (t > bell ? OVERTIME + (t - bell) / 130 : 1), load = () => van.reduce((a, x) => a + x.s, 0), end = () => bell + pol.stay;
  /** 过 dt 秒；铃响以后可能被扑，手里的货掉四成；第三次就被抓 */
  const pass = (dt, hand) => { t += dt; if (t < bell) return false; const g = Math.min(9, 2 + more + [0, 2, 5, 8, 10][Math.min(4, Math.floor((t - bell) / 12))]); if (r() >= 1 - Math.exp(-DODGE * g * dt)) return false; t += 3; for (let i = hand.length; i--;) if (r() < .4) hand.splice(i, 1); return ++caught > 2; };
  const done = (bust) => ({ v: van.reduce((a, x) => a + x.v, 0) * (bust ? .2 : 1), ...log });
  for (let trips = 0; trips < 60; trips++) {
    // 挑一趟：背包里最多两处、手里一处，每秒最值的；车满了算换掉最不值的
    const free = B.cap - load(), worst = van.length ? van.at(-1).v / van.at(-1).s : 1e9, left = end() + 6 - t, bags = [-1], hands = [-1]; let best = null; S.forEach((s, i) => { if (s.n >= 1) (KIND[s.u].bag ? bags : hands).push(i); });
    for (const h of hands) for (const b of bags) for (const c of bags) {
      if ((h < 0 && b < 0) || (c >= 0 && (b < 0 || c === b || M[S[b].at][S[c].at] > 14))) continue; let room = B.bag, sec = 0, kg = 0, v = 0, sl = 0, at = 0; const take = [];
      for (const i of [b, c, h]) { if (i < 0) continue; const s = S[i], K = KIND[s.u];
        if (s.piles) { const w = sweep(s, at, room, M); if (!w.n) continue; sec += w.m / (at ? speed(kg, false) : B.v * 1.3) + work(B, 'token', w.n); room -= w.n; kg += w.n; v += w.v; sl += w.n * K.s; at = w.at; take.push([i, w.n, w.got]); continue; }
        const n = K.bag ? Math.min(s.n, Math.floor(room / K.bag), s.u === 'box' ? 3 : 999) : s.u === 'gold' ? Math.min(s.n, B.arms) : 1; if (n < 1) continue; sec += M[at][s.at] / (at ? speed(kg, false) : B.v * 1.3) + work(B, s.u, n); if (K.bag) room -= n * K.bag; kg += n * K.kg; v += n * s.v; sl += n * K.s; at = s.at; take.push([i, n]); }
      if (!take.length) continue; const all = (sec + M[at][0] / speed(kg, h >= 0) + .8 + sl * .35) * pace() / EFF, over = sl - free, net = over > 0 ? v - Math.min(v, over * Math.min(v / sl, worst)) : v; if (all < left && net > 0 && (!best || net / all > best.r)) best = { r: net / all, sec, take, at, kg, h };
    }
    if (!best) break; let at = best.at; const hand = []; const stow = (u, n, v) => { const K = KIND[u], unit = Math.max(1, Math.round(1 / K.s)); for (let k = n; k > 0; k -= unit) { const m = Math.min(k, unit); hand.push({ v: m * v, s: m * K.s, bag: (K.bag || 0) * m, food: FOOD.includes(u) && m * K.s > .4 }); } };
    for (const [i, n, got] of best.take) { const s = S[i]; if (got) for (const [p, k] of got) { p.n -= k; stow('token', k, p.v); } else { s.n -= n; stow(s.u, n, s.v); } }
    if (pass(best.sec * pace() / EFF, hand)) return done(true);
    // 顺路喂：离得近的里面挑灯最多的（见赌就押的不挑），一顿最多三口；rich = 喂值钱的（币占的车位只看几口，不看喂的是什么）
    for (let k = 0; k < pol.feed && end() - t > 10; k++) {
      const food = hand.filter((x) => x.food).sort((a, b) => (pol.rich ? b.v - a.v : a.v - b.v)).slice(0, TIGER.max), to = tig.filter((x) => !x.asleep && x.n >= pol.min && M[at][1 + x.i] + M[1 + x.i][0] - M[at][0] <= pol.det).sort((a, b) => (pol.naive ? 0 : b.n - a.n) || M[at][1 + a.i] - M[at][1 + b.i])[0]; if (!food.length || !to) break;
      let sec = M[at][1 + to.i] / speed(best.kg, true) + food.length * TIGER.bite + (pol.stand || pol.again ? TIGER.chew : 0); at = 1 + to.i; const v = food.reduce((a, x) => a + x.v, 0); for (const x of food) hand.splice(hand.indexOf(x), 1);
      let q = chew(to); log.meals++; const ring = (x) => { if (!x.hit) return; log.hits++; if (t > bell) more = Math.min(TIGER.extra, more + 1); else bell -= x.gold ? TIGER.secGold : TIGER.sec; }; ring(q); if (q.mult === TIGER.win && pol.again && to.n >= pol.again) { q = chew(to, true); log.again++; sec += TIGER.chew; ring(q); }
      const s = spit(food.length, v, q.mult), pile = S[n0 + (to.i >> 2)].piles[to.i % 4]; if (s.n) { pile.v = (pile.v * pile.n + s.total) / (pile.n + s.n); pile.n += s.n; }
      if (pol.stand || pol.again) { const n = Math.min(pile.n, B.bag - hand.reduce((a, x) => a + x.bag, 0)); if (n > 0) { sec += .4 + n / 16; pile.n -= n; stow('token', n, pile.v); } } // 站着等的，吐出来当场捡
      if (pass(sec * pace() / EFF, hand)) return done(true);
    }
    const kg = hand.reduce((a, x) => a + x.s * 9, 0); if (pass(M[at][0] / speed(kg, best.h >= 0) * pace() / EFF + .8 + hand.reduce((a, x) => a + x.s, 0) * .35, hand)) return done(true);
    van.push(...hand); van.sort((a, b) => b.v / b.s - a.v / a.s); while (load() > B.cap + 1e-6) van.pop(); if (t > end()) break;
  } return done(false);
}
export const POLICY = {
  从不赌: { feed: 0, min: 0, again: 0, det: 0 }, 见赌就押: { feed: 9, min: 2, again: 0, det: 99, stand: true, naive: true }, 见赌就押每次再嚼: { feed: 9, min: 2, again: 2, det: 99, stand: true, naive: true }, 随手喂几顿: { feed: 1, min: 4, again: 0, det: 12, naive: true },
  只喂八盏走开: { min: 8, again: 0, smart: true }, 只喂八盏再嚼一次: { min: 8, again: 6, smart: true }, 八盏六盏都喂: { min: 6, again: 0, smart: true },
};
/** 一种打法玩 n 晚 → 从小到大的收入，外加顿数。铃响后装多久、会挑的人一趟喂几只、肯绕多远、喂贵的还是便宜的，先各试一小批，取最好的 */
export function many(W, B, kind, pol, n) {
  const go = (p, k, from = 17) => Array.from({ length: k }, (_, i) => night(W, B, kind, p, i * 7919 + from)), mean = (R) => R.reduce((a, x) => a + x.v, 0) / R.length, tries = []; for (const stay of [0, 12, 24, 36]) for (const x of pol.smart ? [1, 2, 3].flatMap((feed) => [6, 12].flatMap((det) => [false, true].flatMap((rich) => [false, true].map((stand) => ({ feed, det, rich, stand }))))) : [{}]) tries.push({ ...pol, ...x, stay });
  const best = tries.map((p) => [p, mean(go(p, 50, 5))]).sort((a, b) => b[1] - a[1])[0][0], R = go(best, n); return { best, mean: mean(R), v: R.map((x) => x.v).sort((a, b) => a - b), meals: R.reduce((a, x) => a + x.meals, 0) / n };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] || d, N = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 300), kind = arg('night', 'nor'), W = await measure(); console.log(`老虎 ${W.tigers} 只，货 ${W.spots.length} 处；夜晚 ${kind}；每种 ${N} 晚；从不赌的平均 = 100`);
  for (const ch of arg('ch', '2,3,4,5,6').split(',').map(Number)) { const B = body(ch), base = many(W, B, kind, POLICY.从不赌, N), q = (x) => String(Math.round(x / base.mean * 100)).padStart(4); console.log(`第 ${ch} 章，车位 ${B.cap}，从不赌 ${Math.round(base.mean)}`); for (const k in POLICY) { const s = k === '从不赌' ? base : many(W, B, kind, POLICY[k], N); console.log(`  ${k.padEnd(9, '　')} 均${q(s.mean)}  差${q(s.v[N * .1 | 0])}  好${q(s.v[N * .9 | 0])}  ${s.meals.toFixed(1)} 顿`); } }
}
