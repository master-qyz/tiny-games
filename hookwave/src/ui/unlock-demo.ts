// 解锁独占屏左边那块 3 秒循环的小演示：几个彩色圆盘照着「这件东西怎么用」动一遍，不用一个字。
// 自己的解锁想要演示时：ui.unlock({ big: true, …, demo: discs([['flow', 'var(--s-flow)'], …], (i, t) => [x, y, 缩放, 不透明]) })，坐标是盒子的百分比，t 为 0~3 秒。
import { clamp } from '../core/math';
import { h, sty } from './dom';
import { icon } from './icons';
import { SCHOOL } from './theme';
type Place = (i: number, t: number) => [x: number, y: number, s: number, a: number];
const LOOP = 3, ease = (x: number) => { const v = clamp(x); return v * v * (3 - 2 * v); }, pop = (x: number) => { const v = clamp(x); return v === 0 ? 0 : 1 + 1.9 * (v - 1) ** 3 + 0.9 * (v - 1) ** 2; };
export const discs = (list: [icon: string, col: string][], place: Place, ring?: (t: number) => number) => (box: HTMLElement) => {
  const el = list.map(([ic, c]) => h('div.ud-d', { style: { '--c': c } }, icon(ic))), arc = ring && h('div.ud-r'); if (arc) box.append(arc); box.append(...el); let t = 0;
  const draw = () => { el.forEach((e, i) => { const [x, y, s, a] = place(i, t); sty(e, 'left', `${x.toFixed(2)}%`); sty(e, 'top', `${y.toFixed(2)}%`); sty(e, 'transform', `translate(-50%, -50%) scale(${s.toFixed(3)})`); sty(e, 'opacity', a.toFixed(2)); }); if (arc) sty(arc, '--p', ring!(t).toFixed(3)); };
  draw(); return (dt: number) => { t = box.closest('.is-calm') ? 2.2 : (t + dt) % LOOP; draw(); };
};
const S = Object.entries(SCHOOL).map(([k, v]): [string, string] => [k, v.col]);
/** 键是 data/unlocks.ts 的 id */
export const DEMOS: Record<string, ReturnType<typeof discs>> = {
  // 八派一个个亮出来
  schools: discs(S, (i, t) => [14 + (i % 4) * 24, i < 4 ? 32 : 68, 0.62 * pop((t - 0.12 * i) / 0.25), t > 2.8 ? 0 : 1]),
  // 伙伴跟在鱼钩后面游
  companion1: discs([['hook', 'var(--foam)'], ['fish', 'var(--s-crew)'], ['fish', 'var(--s-flow)'], ['fish', 'var(--s-drift)']], (i, t) => { const u = t / LOOP - i * 0.13, a = u * Math.PI * 2; return [50 + 34 * Math.cos(a), 50 + 26 * Math.sin(a * 2), i ? 0.86 - i * 0.08 : 0.5, 1]; }),
  heart1: discs([['star', 'var(--sun)']], (_i, t) => [50, 50 - 50 * (1 - ease(t / 0.5)), 1.5 + 0.12 * Math.max(0, 1 - Math.abs(t - 0.6) * 6), ease(t / 0.3) * (1 - ease((t - 2.7) / 0.3))]),
  heart2: discs([['star', 'var(--sun)'], ['star', 'var(--volt)']], (i, t) => [i ? 68 : 32, i ? 50 - 50 * (1 - ease((t - 0.6) / 0.5)) : 50, 1.15, i ? ease((t - 0.6) / 0.3) * (1 - ease((t - 2.7) / 0.3)) : 1]),
  // 一圈能量攒满，一下放出来
  ult: discs([['volt', 'var(--volt)']], (_i, t) => [50, 50, 1.3 + 0.7 * Math.max(0, 1 - Math.abs(t - 2.1) * 4), 1], (t) => (t < 2 ? ease(t / 2) : 1 - ease((t - 2.1) / 0.3))),
  // 两派撞到一起，冒出第三样
  bond: discs([['flow', 'var(--s-flow)'], ['heavy', 'var(--s-heavy)'], ['remix', 'var(--volt)']], (i, t) => { const m = ease((t - 0.3) / 0.7), done = pop((t - 1) / 0.3); return i < 2 ? [50 + (i ? 1 : -1) * 30 * (1 - m), 50, 1.1 * (1 - 0.9 * ease((t - 1) / 0.15)), t > 1.15 ? 0 : 1] : [50, 50, 1.6 * done, t > 2.7 ? 1 - (t - 2.7) / 0.3 : 1]; }),
};
