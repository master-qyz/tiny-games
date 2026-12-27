// 搏鱼版面：所有尺寸、左右手下，控件互不相叠、不出安全区、够大；弦、提示盘与字幕各有自己的地方。
import { describe, expect, it } from 'vitest';
import { layout, type Layout } from '../src/ui/touch';
import { ghostAt, ghostKeys, type GhostPath } from '../src/ui/touch-art';
import type { View } from '../src/ui/theme';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const SIZES: [name: string, w: number, h: number, safe: [number, number, number, number]][] = [
  ['844×390', 844, 390, [0, 0, 0, 0]], ['刘海屏 844×390', 844, 390, [0, 47, 21, 47]], ['667×375', 667, 375, [0, 0, 0, 0]], ['932×430', 932, 430, [0, 59, 21, 59]], ['960×540', 960, 540, [0, 0, 0, 0]], ['1180×820', 1180, 820, [0, 0, 20, 0]], ['1366×1024', 1366, 1024, [0, 0, 20, 0]],
];
const view = (w: number, h: number, s: [number, number, number, number]): View => { const short = h < 480; return { w, h, dpr: 1, k: short ? clamp(w / 780, 0.88, 1.1) : clamp(Math.min(w / 1280, h / 720), 1, 1.7), short, bp: short ? 'phone' : 'pad', safe: { t: s[0], r: s[1], b: s[2], l: s[3] } }; };
const discs = (L: Layout): [string, number, number, number][] => [['摇杆', L.stick.x, L.stick.y, L.stick.r], ['顿', L.strike.x, L.strike.y, L.strike.r], ...L.skills.map((d, i) => [`技能${i + 1}`, d.x, d.y, d.r] as [string, number, number, number]), ['留饵', L.bait.x, L.bait.y, L.bait.r]];

describe.each(SIZES)('触屏 %s', (_, w, h, safe) => {
  it.each([false, true])('控件不相叠、够大、在屏内（左手 %s）', (lefty) => {
    const v = view(w, h, safe), L = layout(v, true, lefty), D = discs(L);
    for (const [n, x, y, r] of D) { expect(r * 2, n).toBeGreaterThanOrEqual(47.5); expect(x - r, n + ' 左').toBeGreaterThanOrEqual(v.safe.l - 1); expect(x + r, n + ' 右').toBeLessThanOrEqual(w - v.safe.r + 1); expect(y - r, n + ' 上').toBeGreaterThanOrEqual(0); expect(y + r, n + ' 下').toBeLessThanOrEqual(h - v.safe.b + 1); }
    for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { const a = D[i]!, b = D[j]!, gap = Math.hypot(a[1] - b[1], a[2] - b[2]) - a[3] - b[3]; expect(gap, `${a[0]} 与 ${b[0]}`).toBeGreaterThanOrEqual(5); }
    // 轮柄是竖胶囊：量到它中轴线段的距离
    const W = L.wheel, half = W.h / 2 - W.w / 2; for (const [n, x, y, r] of D) { const dy = Math.max(0, Math.abs(y - W.y) - half); expect(Math.hypot(x - W.x, dy) - W.w / 2 - r, `${n} 与轮柄`).toBeGreaterThanOrEqual(5); }
  });
  it.each([false, true])('提示盘、字幕与弦的地方是空的（左手 %s）', (lefty) => {
    const v = view(w, h, safe), L = layout(v, true, lefty), S = L.safe; expect(S.r - S.l).toBeGreaterThan(120); expect(S.b).toBeGreaterThan(S.t); expect(L.str.x1 - L.str.x0).toBeGreaterThan(200); expect(L.cap.x1 - L.cap.x0).toBeGreaterThan(w < 700 ? 150 : 200);
    // 盘心落在 safe 的任何一角，盘身都不碰到技能键与轮柄
    for (const x of [S.l, S.r]) for (const y of [S.t, S.b]) for (const [n, dx, dy, r] of discs(L)) { if (n === '留饵') continue; expect(Math.hypot(x - dx, y - dy) - r - 44 * L.k, `盘在 ${x | 0},${y | 0} 压到${n}`).toBeGreaterThan(-6); }
    // 左下角（左手时右下角）是摇杆的地方：Line 数值不许伸进去
    const sx = lefty ? w - v.safe.r - 178 * L.k : v.safe.l + 178 * L.k; if (lefty) expect(L.str.tx + 118 * L.k).toBeLessThanOrEqual(sx + 1); else expect(L.str.tx).toBeGreaterThanOrEqual(sx);
  });
});
describe('键鼠', () => {
  it.each([[960, 540], [1180, 820], [1440, 900], [1920, 1080]])('%d×%d 技能弧不碰弦的刻度', (w, h) => { const L = layout(view(w, h, [0, 0, 0, 0]), false, false); for (const d of L.skills) { expect(d.x + d.r).toBeLessThan(w); expect(d.x - d.r).toBeGreaterThan(L.str.x1); } expect(L.str.x0).toBeGreaterThan(0); });
});
describe('幽灵拇指', () => {
  it.each(['tap', 'hold', 'left', 'right', 'up', 'down', 'cw', 'ccw', 'swap'] as GhostPath[])('%s 不跳帧，头尾淡入淡出', (p) => {
    const k = ghostKeys(p), end = k[k.length - 1]![0]; let last = ghostAt(k, 0); expect(last.a).toBe(0); expect(ghostAt(k, end).a).toBe(0); for (let t = 1 / 60; t < end; t += 1 / 60) { const q = ghostAt(k, t); expect(Math.hypot(q.x - last.x, q.y - last.y)).toBeLessThan(0.24); last = q; }
  });
});
