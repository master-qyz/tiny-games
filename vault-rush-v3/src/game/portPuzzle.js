// 吞金港六只箱子的谜题：出题、求解、判断答案唯一。纯规则，不碰画面；货和线索的字在 data/special.js。
// 箱号 1–6：上排靠街 1 2 3，下排靠海 4 5 6；左列 1 4、中列 2 5、右列 3 6。摆法 at[箱号 − 1] = 货 id。
// 保证：六箱全敲过（知道轻重）+ 线索全看懂，一定只剩一种摆法，纯推理，没有运气。
import { CARGO, LISTS } from '../data/special.js';

const TRIES = 400, col = (b) => b % 3, row = (b) => (b / 3) | 0; // b = 箱号 − 1
const near = (a, b) => (row(a) === row(b) && Math.abs(col(a) - col(b)) === 1) || (col(a) === col(b) && row(a) !== row(b));
/** 说一样货的线索、说两样货的线索：各自真不真 */
const ONE = { street: (a) => row(a) === 0, sea: (a) => row(a) === 1, left: (a) => col(a) === 0, mid: (a) => col(a) === 1, right: (a) => col(a) === 2, notmid: (a) => col(a) !== 1, odd: (a) => a % 2 === 0, even: (a) => a % 2 === 1 };
const TWO = { near, apart: (a, b) => !near(a, b), sameRow: (a, b) => row(a) === row(b), sameCol: (a, b) => col(a) === col(b), leftOf: (a, b) => col(a) < col(b) };
const K1 = Object.keys(ONE), K2 = Object.keys(TWO), SIDE = ['left', 'mid', 'right'];
const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]))), P = perms([0, 1, 2, 3, 4, 5]); // 720 种

/** 3 沉 | 2 中 | 1 轻 */
export const weight = (id) => CARGO[id]?.w ?? 1;
/** 这条线索对这种摆法是不是真话 */
export const holds = (c, at) => (c.y ? TWO[c.k](at.indexOf(c.x), at.indexOf(c.y)) : ONE[c.k](at.indexOf(c.x)));
/** 还剩几种可能的摆法。known = { 箱号 1–6: 重量 1|2|3 }，敲过哪箱写哪箱 */
export function solve(list, clues = [], known = {}) {
  const k = Object.entries(known).map(([no, w]) => [no - 1, w]), out = [];
  for (const p of P) { if (!k.every(([b, w]) => weight(list[p[b]]) === w)) continue; const at = p.map((i) => list[i]); if (clues.every((c) => holds(c, at))) out.push(at); }
  return out;
}
/** 六箱都敲过以后只剩几种：只在同样重的货里换位置，比全枚举快两百倍，出题时用它 */
function left(list, at, clues) {
  const g = [3, 2, 1].map((w) => at.map((id, b) => [id, b]).filter(([id]) => weight(id) === w)).filter((x) => x.length); let n = 0; const cur = at.slice();
  const go = (i) => { if (i === g.length) { if (clues.every((c) => holds(c, cur))) n++; return; } for (const p of perms(g[i].map((x) => x[0]))) { g[i].forEach(([, b], k) => { cur[b] = p[k]; }); go(i + 1); } };
  go(0); return n;
}
/** 随口说一条真话，不和已有的重样 */
function tell(list, at, had, rng) {
  for (;;) {
    const x = rng.pick(list), c = rng() < .45 ? { k: rng.pick(K2), x, y: rng.pick(list.filter((q) => q !== x)) } : { k: rng.pick(K1), x };
    if (holds(c, at) && !had.some((q) => q.x === c.x && q.k === c.k && q.y === c.y)) return c;
  }
}
/**
 * 出一晚的题。list 六样货的 id；clueN 几条线索；first = 第一次来：头一条直接说金条在哪一列，看懂它一条就够用
 * → { list, at: 箱 1–6 各装什么, clues: [{ k, x, y? }] }。抽 400 次还不唯一就换下一套舱单，所以返回的 list 不一定是传进来的那套
 */
export function make(list, clueN, rng, { first = false } = {}) {
  for (let s = 0, k = LISTS.findIndex((l) => l.join() === list.join()); s <= LISTS.length; s++) {
    const l = s ? LISTS[(k + s + LISTS.length) % LISTS.length] : list;
    for (let i = 0; i < TRIES; i++) {
      const at = rng.shuffle(l), clues = first ? [{ k: SIDE[col(at.indexOf('gold'))], x: 'gold' }] : []; while (clues.length < clueN) clues.push(tell(l, at, clues, rng));
      if (left(l, at, clues) === 1) return { list: l.slice(), at, clues };
    }
  }
  throw new Error('舱单出不了题：线索太少'); // 八套都抽不到，只会是有人把表改坏了；port.test 每套跑两千晚
}
/** 再多打听一条（黑客给的）：真话，而且和手里的不重样 */
export const extraClue = (list, at, clues, rng) => tell(list, at, clues, rng);
