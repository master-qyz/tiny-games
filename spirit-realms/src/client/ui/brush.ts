/** 毛笔：程序化书写「灵幻万界」题字与笔触纹理。不依赖任何字体。 */
import { Rng } from '../../shared/math';
type P3 = [x: number, y: number, w: number];
/** 每字 100×100 格；每笔为中锋控制点 [x, y, 笔宽]，首尾重复点=顿笔转折 */
const GLYPHS: P3[][][] = [
  [ // 灵
    [[25, 15, 5], [30, 14, 8.5], [52, 11, 6.5], [70, 8, 10], [73, 10, 10.5], [72, 20, 8], [69, 36, 6]],
    [[31, 26, 5], [36, 25.5, 7], [52, 23.5, 5], [66, 22, 4]],
    [[19, 42, 7], [25, 41, 9.5], [50, 37, 6.5], [74, 34, 9], [79, 35, 6]],
    [[27, 51, 3], [31, 57, 8.5], [34, 64, 7]],
    [[78, 47, 9], [72, 54, 7], [64, 61, 2.5]],
    [[50, 41, 7.5], [51, 50, 9], [47, 64, 8.5], [36, 80, 6.5], [17, 95, 1.5]],
    [[49, 62, 3], [57, 73, 7], [70, 84, 11.5], [82, 91, 13], [95, 93, 2]],
  ],
  [ // 幻
    [[37, 5, 8.5], [32, 14, 8], [21, 28, 7], [20, 31, 8.5], [30, 29, 6], [40, 26, 4]],
    [[47, 20, 8], [38, 36, 7.5], [19, 58, 7], [15, 63, 9.5], [28, 61, 6.5], [45, 56, 4]],
    [[39, 45, 3], [47, 55, 8], [54, 67, 9.5]],
    [[54, 25, 6], [60, 24, 8.5], [76, 20, 6.5], [88, 18, 11], [91, 21, 11], [89, 44, 8.5], [85, 70, 9], [79, 91, 11], [74, 92, 7], [64, 83, 1.5]],
  ],
  [ // 万
    [[7, 27, 6], [14, 26, 10], [44, 21, 7], [78, 16, 9.5], [92, 18, 7]],
    [[42, 47, 5], [48, 46, 7.5], [66, 42, 6.5], [75, 41, 11], [77, 44, 10.5], [73, 66, 8.5], [66, 88, 11], [61, 91, 7], [50, 82, 1.5]],
    [[45, 23, 8], [45, 36, 8.5], [40, 56, 8.5], [28, 77, 6.5], [8, 96, 1.5]],
  ],
  [ // 界
    [[26, 11, 6], [28, 15, 9], [30, 30, 7], [32, 47, 6.5]],
    [[29, 12, 5], [50, 9, 6], [71, 6, 10], [75, 8, 10.5], [73, 24, 7.5], [70, 42, 6.5]],
    [[33, 27, 5], [50, 25, 5], [69, 23, 4]],
    [[50, 9, 5], [51, 24, 6.5], [51, 41, 5]],
    [[33, 45, 5], [50, 42, 5.5], [70, 40, 5]],
    [[51, 41, 6], [44, 54, 8], [30, 66, 6.5], [6, 78, 1.5]],
    [[50, 46, 3], [62, 57, 7.5], [78, 68, 12], [86, 72, 11.5], [97, 73, 2]],
    [[37, 65, 5], [37, 73, 7.5], [32, 85, 6], [20, 97, 1.5]],
    [[62, 63, 5], [64, 69, 8.5], [64, 84, 8], [65, 99, 5]],
  ],
];
interface Pt { x: number; y: number; w: number; a: number }
/** Catmull-Rom 采样 */
function sample(s: P3[], k: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[Math.max(0, i - 1)], b = s[i], c = s[i + 1], d = s[Math.min(s.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * k / 1.1));
    for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3); out.push({ x: f(0), y: f(1), w: b[2] + (c[2] - b[2]) * t, a: 0 }); }
  }
  const e = s[s.length - 1]; out.push({ x: e[0], y: e[1], w: e[2], a: 0 });
  for (let i = 0; i < out.length; i++) { const p = out[Math.max(0, i - 2)], q = out[Math.min(out.length - 1, i + 2)]; out[i].a = Math.atan2(q.y - p.y, q.x - p.x); }
  return out;
}
interface Bristle { o: number; phase: number; dry: number }
/** 转折处不擦飞白 */
const p2turn = (p: Pt[], i: number) => Math.abs(Math.sin((p[Math.min(p.length - 1, i + 5)].a - p[Math.max(0, i - 5)].a) / 2)) > 0.22;
/** 一笔：斜锋椭圆笔头扫过成形，再沿行笔方向擦出飞白 */
function stroke(ctx: CanvasRenderingContext2D, pts: Pt[], from: number, to: number, k: number, r: Rng, br: Bristle[], fat: number) {
  const tilt = -0.62; ctx.globalCompositeOperation = 'source-over';
  for (let i = from; i < to; i++) { const p = pts[i], w = p.w * fat * k * 0.5 * (0.95 + r.next() * 0.1); ctx.beginPath(); ctx.ellipse(p.x * k, p.y * k, Math.max(0.3, w), Math.max(0.25, w * 0.72), tilt, 0, 6.2832); ctx.fill(); }
  ctx.globalCompositeOperation = 'destination-out'; const n = pts.length;
  for (let i = Math.max(1, from); i < to; i++) {
    const u = i / n; if (u < 0.4 || p2turn(pts, i)) continue; const p = pts[i], q = pts[i - 1], nx = -Math.sin(p.a), ny = Math.cos(p.a), h = p.w * fat * k * 0.5;
    for (const b of br) { const on = Math.sin(u * 7 + b.phase) * 0.5 + 0.5; if (on * b.dry < 0.72 - u * 0.3) continue; ctx.globalAlpha = 0.5; ctx.lineWidth = Math.max(0.4, h * 0.06); ctx.beginPath(); ctx.moveTo(q.x * k + nx * b.o * h, q.y * k + ny * b.o * h); ctx.lineTo(p.x * k + nx * b.o * h, p.y * k + ny * b.o * h); ctx.stroke(); }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
/** 在 canvas 上题写「灵幻万界」。vertical=竖排。animate 时按笔顺写出，返回取消函数 */
export function writeLogo(cv: HTMLCanvasElement, o: { size: number; vertical?: boolean; color?: string; animate?: boolean; gap?: number; done?: () => void }): () => void {
  const dpr = Math.min(2, devicePixelRatio || 1), S = o.size, pad = S * 0.08, gap = S * (o.gap ?? 0.04), step = S + gap, W = o.vertical ? S + pad * 2 : step * 4 - gap + pad * 2, H = o.vertical ? step * 4 - gap + pad * 2 : S + pad * 2;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const ctx = cv.getContext('2d')!, k = S / 100, r = new Rng(77), fat = 1.52; ctx.lineCap = 'round';
  // 每字在独立图层书写，飞白只擦自己这一笔
  const lay = document.createElement('canvas'); lay.width = cv.width; lay.height = cv.height; const lx = lay.getContext('2d')!; lx.lineCap = 'round'; const base = document.createElement('canvas'); base.width = cv.width; base.height = cv.height; const bx = base.getContext('2d')!;
  const jobs = GLYPHS.flatMap((g, gi) => g.map(s => ({ gi, pts: sample(s, k), br: Array.from({ length: 10 }, (): Bristle => ({ o: r.range(-0.92, 0.92), phase: r.range(0, 6.28), dry: r.range(0.3, 1) })) })));
  const place = (c: CanvasRenderingContext2D, gi: number) => { const d = [0, 0.025, -0.02, 0.015][gi] * S; c.setTransform(dpr, 0, 0, dpr, dpr * (pad + (o.vertical ? d : gi * step)), dpr * (pad + (o.vertical ? gi * step : d))); };
  const color = o.color ?? '#f6eed9'; let ji = 0, at = 0, raf = 0;
  const show = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(base, 0, 0); ctx.drawImage(lay, 0, 0); };
  const run = (n: number) => { while (n > 0 && ji < jobs.length) { const j = jobs[ji], to = Math.min(j.pts.length, at + n); lx.fillStyle = color; place(lx, j.gi); stroke(lx, j.pts, at, to, k, r, j.br, fat); n -= to - at; at = to; if (at >= j.pts.length) { bx.setTransform(1, 0, 0, 1, 0, 0); bx.drawImage(lay, 0, 0); lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, lay.width, lay.height); ji++; at = 0; n -= 3; } } show(); };
  if (!o.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) { run(1e9); o.done?.(); return () => {}; }
  // 按真实时间推进：帧率再低也在约两秒内写完，不会长时间停在半个题字上
  const total = jobs.reduce((n, j) => n + j.pts.length + 3, 0); let last = performance.now(), first = true;
  const loop = (t: number) => { const dt = first ? 0.02 : Math.min(0.5, (t - last) / 1000); first = false; last = t; run(Math.max(1, Math.round(total * dt / 1.9))); if (ji < jobs.length) raf = requestAnimationFrame(loop); else o.done?.(); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
}
/** 横向笔触（黑色 alpha 图），用作 CSS mask */
export function brushBand(w = 900, h = 150, seed = 5): string {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!, r = new Rng(seed); x.lineCap = 'round';
  for (let i = 0; i < 170; i++) {
    const v = r.next() * 2 - 1, y = h / 2 + v * h * 0.42, edge = 1 - Math.abs(v) ** 3, x0 = w * (0.03 + r.next() * 0.05 + (1 - edge) * 0.12), x1 = w * (0.86 + r.next() * 0.12 - (1 - edge) * 0.22); x.globalAlpha = 0.25 + r.next() * 0.5; x.lineWidth = h * (0.015 + r.next() * 0.05); x.beginPath();
    const w0 = r.range(-3, 3), n = 16; for (let j = 0; j <= n; j++) { const u = j / n; x.lineTo(x0 + (x1 - x0) * u, y + Math.sin(u * 3.1 + 0.2) * -h * 0.03 + w0 * Math.sin(u * 5 + i)); } x.stroke();
  }
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 60; i++) { const y = r.next() * h, x0 = w * (0.45 + r.next() * 0.5); x.globalAlpha = 0.3 + r.next() * 0.5; x.lineWidth = 0.6 + r.next() * 2.2; x.beginPath(); x.moveTo(x0, y); x.lineTo(Math.min(w, x0 + w * (0.08 + r.next() * 0.3)), y + r.range(-2, 2)); x.stroke(); }
  return c.toDataURL();
}
let ready = false;
/** 安装笔触遮罩到 CSS 变量 --brush */
export function installBrush() { if (ready) return; ready = true; document.documentElement.style.setProperty('--brush', `url(${brushBand()})`); }
