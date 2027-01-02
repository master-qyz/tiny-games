// 这一趟演哪套桥段、几秒到哪儿。纯算，不碰画面，单测直接用（tools/breakin.test.mjs）。数都在 data/tune/heist.js 的 BREAK
import { BREAK } from '../../data/tune/heist.js';

/** 头一次来：这家银行自己的那一套；再来：按这一单的种子挑，和上回演的一样就顺着往后挪一个 */
export function actOf({ skin = 0, seed = 0, first = true, last = null }) {
  if (first) return BREAK.first[skin] || BREAK.first[0];
  const P = BREAK.pool, h = Math.imul((seed ^ (seed >>> 15)) >>> 0, 0x2c1b3c6d) >>> 0, i = ((h ^ (h >>> 12)) >>> 0) % P.length; return P[i] === last ? P[(i + 1 + (h >>> 20) % (P.length - 1)) % P.length] : P[i];
}
/** 整张时间表：{ …桥段自己的点, bang, cut, tries, slap, back, end } */
export function timeline(id, mode) {
  const A = BREAK.acts[id], B = mode === 'full' && A.full ? BREAK.full : BREAK.short, a = (mode === 'full' && A.full) || A.short, cut = a.bang + a.cut, slap = cut + B.slap; return { ...a, cut, tries: B.tries.map((t) => cut + t), slap, back: slap + B.back, end: slap + B.back + B.end };
}
/** 慢动作：门开那一下几乎停住；全套里大家举手的时候再慢一次。q 从 bang 起几秒 */
export const slowmo = (q, full) => (q >= .02 && q <= .2 ? .3 : full && q > .42 && q < .74 ? .45 : 1);
/** 真的要坐着看几秒（慢动作算进去） */
export function lasts(id, mode) { const T = timeline(id, mode), full = mode === 'full'; let s = 0; for (let t = 0; t < T.end; t += .002) s += .002 / slowmo(t - T.bang, full); return s; }
/** 镜头在 a 看向 b（横向半张角的正切是 w）：p 是不是挡着主角了。凑到跟前的算；挡在画面正中的，远一点也算；不画了的要等镜头退远才回来，不然半路冒出个后脑勺 */
export function blocks(a, b, p, w, was) {
  const x = p.x - a.x, z = p.z - a.z, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, fx = (b.x - a.x) / l, fz = (b.z - a.z) / l, d = x * fx + z * fz, r = Math.hypot(x, z);
  return r < (was ? 2.7 : d > 0 && Math.abs(z * fx - x * fz) < d * w * .62 ? 2.6 : 1.5);
}
