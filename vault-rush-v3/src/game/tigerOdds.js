// 铁皮老虎的纯规则：灯、停在哪盏、吐多少。不碰画面，画面只管演算好的结果。
// 十盏灯等机会，停在亮灯就中，所以“几盏灯 = 几成”是真的，没有暗扣，也不看你前面赢没赢。每只老虎一条自己的随机流：先喂哪只不影响别的。
import { NIGHTS } from '../data/special.js';
import { TIGER } from '../data/tune/special.js';
import { makeRng } from './deal.js';

const LAMPS = 10, BESIDE = 1; // BESIDE：离门最近、左群里侧那只
const litOf = (t) => t.lamps.flatMap((on, i) => (on && i !== t.gold ? [i] : [])); // 亮着的普通灯
/**
 * 今晚八只老虎各什么样。kind 哪种夜晚 gen|nor|tight；seed 定死，重进不变；first = 第一次来赌场
 * → [{ i, lamps:[0|1 ×10], gold 第几盏是金灯, n 亮着几盏, fed 喂过几顿, asleep, rnd, gift }]
 */
export function setup(kind, seed, first = false) {
  const r = makeRng(seed ^ 0x7169e5), n = r.shuffle(NIGHTS[kind] || NIGHTS.nor), gift = { left: first ? 1 : 0 }; // gift 八只共用：第一次来的第一顿一定中，只这一次，为了让人看见它吐
  if (first) { const top = n.indexOf(Math.max(...n)); [n[BESIDE], n[top]] = [n[top], n[BESIDE]]; }
  return n.map((on, i) => { const rnd = makeRng((seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0), order = rnd.shuffle([...Array(LAMPS).keys()]).slice(0, on), lamps = Array(LAMPS).fill(0); for (const k of order) lamps[k] = 1; return { i, lamps, gold: order[0], n: on, fed: 0, asleep: false, rnd, gift }; });
}
/** 嚼一顿。again = 再嚼一次。→ { stop 停在哪盏 0–9, hit, gold, mult 吐几倍 0|2|6, out 熄掉的两盏 }。会改 t */
export function chew(t, again = false) {
  if (t.asleep) return { stop: 0, hit: false, gold: false, mult: 0, out: [] };
  const sure = !again && t.gift.left > 0, k = t.rnd(), lit = litOf(t); let stop = Math.floor(k * LAMPS); if (sure && lit.length) { t.gift.left = 0; stop = lit[Math.floor(k * lit.length)]; }
  const hit = !!t.lamps[stop], gold = hit && stop === t.gold, out = [];
  for (let i = 0; i < TIGER.dim && t.n; i++) { const l = litOf(t), x = l.length ? t.rnd.pick(l) : t.gold; t.lamps[x] = 0; t.n--; out.push(x); } // 先熄普通灯，金灯永远最后灭：每顿停在金灯总是一成
  if (!again) t.fed++; t.asleep = !t.n; return { stop, hit, gold, mult: !hit ? 0 : gold || again ? TIGER.big : TIGER.win, out };
}
/** 肚子上那句“几成”：现在亮几盏 */
export const chance = (t) => t.n / LAMPS;
/** 吐多少金虎币。bites 几口，v 喂进去的一共值多少（底价），mult 几倍 → { n 几枚, total, each 每枚值多少, odd 前几枚各多 1 }，n 枚加起来正好是 total */
export function spit(bites, v, mult) { const n = Math.round(TIGER.perMouth * bites * mult / 2), total = Math.round(v * mult); return n ? { n, total, each: Math.floor(total / n), odd: total % n } : { n: 0, total: 0, each: 0, odd: 0 }; }
/** 第 i 枚（从 0 起）值多少 */
export const coinOf = (s, i) => s.each + (i < s.odd ? 1 : 0);
