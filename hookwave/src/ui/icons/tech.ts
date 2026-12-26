// 十六个手法图标（48 网格）与它们的框。空心箭头 = 鱼要做的；实心（volt）= 你要做的；框形 = 用哪个控件。
// 每个图标一个函数，p 为 0.6 秒循环的相位，null 为静止帧。朝右画，need.x<0 时整张镜像。
import type { Tech } from '../../core/types';
import type { FishAnim } from '../../sim/fight/api';
import { Pen, TAU, arcD, n2, poly } from './pen';
export type Act = 'lean' | 'reel' | 'give' | 'strike' | 'off' | 'ring';
export interface TechState {
  /** move.need，屏幕系，y>0 抬竿 */ x?: number; y?: number; /** 秒；缺省为静止帧 */ t?: number | null; /** 第几步，见 TECH_STEPS */ step?: number;
  /** tell：来势段，空心盘只画鱼；do：解法段 */ phase?: 'tell' | 'do'; spin?: 1 | -1;
  /** tune：你的张力减目标 -1..1；breath：鼓起 0..1；steer：舵 -1..1 */ v?: number; prog?: number; /** 第几个点、共几个（rhythm pluck arc）；track 为真身是第几条 */ i?: number; n?: number;
  /** 正做对 */ ok?: boolean; /** doubt：盘里装的假手法 */ fake?: Tech;
  /** 收缩环：1 远、0 贴上框 */ close?: number; /** 只要图不要框（内嵌、图鉴小图） */ bare?: boolean;
}
export type TechNode = SVGSVGElement & { set(s: Partial<TechState>): void; readonly act: Act };
/** 每个手法的步骤：控件（+ 号后面是同时要按的） */
export const TECH_STEPS: Record<Tech, [Act, Act?][]> = {
  oppose: [['lean']], give: [['give'], ['strike', 'lean']], bow: [['lean'], ['strike']], hoist: [['lean', 'reel']], pluck: [['strike']], pump: [['lean'], ['lean', 'reel']], unwind: [['ring']], still: [['off']],
  rhythm: [['strike']], tune: [['reel'], ['give']], track: [['lean']], chase: [['reel'], ['lean']], breath: [['give'], ['reel']], arc: [['lean']], steer: [['lean']], doubt: [['off']],
};
export const techAct = (t: Tech, step = 0): Act => TECH_STEPS[t][Math.min(step, TECH_STEPS[t].length - 1)]![0];
const FISH = 'var(--ti-fish, #F5FBFF)', YOU = 'var(--ti-you, #D4FF3A)', NOW = 'var(--ti-now, #FFC933)', OFF = 'var(--ti-off, #FF4D5E)', INK = 'var(--ti-ink, #071427)', DIM = 'var(--ti-dim, #9DB4CC)';
/** 冲过来的脸：压着的眉、一嘴牙。中心 (0,0)，半宽约 17 */
const MAW = 'M-11 3Q0 -2 11 3Q10.500 12.500 0 12.500Q-10.500 12.500 -11 3Z', TEETH = 'M-8 1.600L-5.500 6L-3 .7L0 5.200L3 .7L5.500 6L8 1.600Q0 -1.200 -8 1.600Z';
const scowl = (g: Pen) => { g.path(MAW, { f: INK, u: 0 }).path(TEETH, { f: FISH, u: 0 }).dot(-8, -3.800, 2.500, { f: INK, u: 0 }).dot(8, -3.800, 2.500, { f: INK, u: 0 }); g.path('M-13 -9.500L-4 -6.200M13 -9.500L4 -6.200', { s: INK, w: 2.800, u: 0 }); };
const osc = (p: number) => Math.sin(p * TAU), up = (p: number) => 0.5 - 0.5 * Math.cos(p * TAU);

// ───── 部件 ─────
const BODY = 'M-12 0C-8.500 -7.600 3 -7.600 8 -1.800L15 -7.400Q12.200 0 15 7.400L8 1.800C3 7.600 -8.500 7.600 -12 0Z';
/** 鱼头朝左为 0 度；rot 顺时针 */
function fish(g: Pen, x: number, y: number, rot = 0, k = 1, o: { a?: number; hollow?: boolean; dash?: boolean; flip?: boolean } = {}) {
  g.push(`translate(${n2(x)} ${n2(y)})rotate(${n2(rot)})scale(${n2(k)} ${n2(o.flip ? -k : k)})`); if (o.hollow) g.path(BODY, { s: FISH, w: 2.6 / k, dash: o.dash ? `${n2(3.4 / k)} ${n2(4.4 / k)}` : undefined, a: o.a }); else g.path(BODY, { f: FISH, a: o.a }).dot(-6, -1.4, 1.7, { f: INK, u: 0 }); g.pop();
}
/** 三角箭头，尖在 (x,y)，朝 deg（0 右、90 下） */
const tri = (x: number, y: number, deg: number, len = 11, half = 9.5, r: number | number[] = [1.6, 2, 2]) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), q = (u: number, v: number): [number, number] => [x + u * c - v * s, y + u * s + v * c]; return poly([q(0, 0), q(-len, half), q(-len, -half)], r); };
/** 鱼的动作：空心箭头 */
const omen = (g: Pen, x: number, y: number, deg: number, k = 1) => g.path(tri(x, y, deg, 9.5 * k, 7.5 * k, 1), { s: FISH, w: 2.8, f: 'none' });
/** 带杆的粗箭头，尖在 (x,y) */
const shaft = (x: number, y: number, deg: number, len: number, w = 7, head = 11, half = 10) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), q = (u: number, v: number): [number, number] => [x + u * c - v * s, y + u * s + v * c]; return poly([q(0, 0), q(-head, half), q(-head, w / 2), q(-len, w / 2), q(-len, -w / 2), q(-head, -w / 2), q(-head, -half)], [1.6, 2, 0.5, 2, 2, 0.5, 2]); };
const wave = (g: Pen, y: number, x0 = 1, x1 = 47, ph = 0) => { let d = ''; for (let x = x0; x <= x1 + 0.01; x += 2) d += `${d ? 'L' : 'M'}${n2(x)} ${n2(y + 1.7 * Math.sin(x * 0.55 + ph * TAU))}`; g.path(d, { s: DIM, w: 3 }); };
/** 顿：八角爆星 */
export const burst = (x: number, y: number, r: number, rot = 0, n = 8, k = 0.5) => poly(Array.from({ length: n * 2 }, (_, i) => { const a = rot + (i * Math.PI) / n, q = i % 2 ? r * k : r; return [x + q * Math.cos(a - Math.PI / 2), y + q * Math.sin(a - Math.PI / 2)] as [number, number]; }), 0.6);
const bolt = (x: number, y: number, k: number, rot: number) => { const c = Math.cos(rot), s = Math.sin(rot); return poly(([[1.5, -9], [-5, 1.4], [-0.6, 1.4], [-2, 9], [5, -2.2], [0.7, -2.2]] as [number, number][]).map(([a, b]) => [x + (a * c - b * s) * k, y + (a * s + b * c) * k]), 0.5); };

// ───── 十六式 ─────
type Draw = (g: Pen, p: number, s: TechState & { k: number; still: boolean }) => void;
const ART: Record<Tech, Draw> = {
  // 拔河：鱼往左挣，竿往右压
  oppose(g, p) { const f = 1.6 * osc(p), r = 2.4 * up(p); g.path(`M${n2(27 + r)} 31.500L${n2(12 - f)} 17`, { s: FISH, w: 2.2 }); fish(g, 21.500 - f, 12); omen(g, -0.5 - f, 12, 180, 0.9); g.path(`M8 47C9 36 17 32.500 ${n2(28 + r)} 32.500`, { s: YOU, w: 6.5 }); g.path(tri(49 + r, 32.500, 0, 16, 11.500), { f: YOU }); },
  give(g, p, s) {
    if (s.k) { // 冲势尽了：顿住，把头扭过来
      fish(g, 20, 19, 38, 0.95); g.path(burst(8.500, 9, 8.500, p * 0.6), { f: NOW }); g.path('M9 45C22 47 34 42 38 33', { s: YOU, w: 6.5 }); g.path(tri(42.500 + 1.5 * up(p), 20.500 - 2 * up(p), -68, 14, 10), { f: YOU }); return;
    }
g.dot(9.500, 38.500, 9.500, { s: YOU, w: 5 }); g.push(`rotate(${n2(-p * 360)} 9.500 38.500)`); g.path('M9.500 38.500L9.500 30.500M9.500 38.500L16.400 42.500M9.500 38.500L2.600 42.500', { s: YOU, w: 3 }); g.pop();
    // 三道人字纹不连线，连了就像鱼骨
    for (let i = 0; i < 3; i++) { const q = (i + p) * 7.4, x = 24.5 + q, y = 23.5 - q; g.path(`M${n2(x - 9.5)} ${n2(y)}H${n2(x)}V${n2(y + 9.5)}`, { s: YOU, w: 4.4, u: 1.2, a: s.still ? 1 : i === 0 ? p : i === 2 ? 1 - p : 1 }); } fish(g, 48, 0, 135, 0.8);
  },
  bow(g, p, s) {
    if (s.k) { const d = 2 * up(p); wave(g, 31, 0, 48, p); fish(g, 24, 17 + d, -90, 1.02); g.path(burst(24, 35, 10, p * 0.7), { f: NOW }); g.path('M9 26L5 19M13 21L11 15M39 26L43 19M35 21L37 15', { s: FISH, w: 3.200 }); return; }
    // 跃在空中的弓身鱼
    g.push(`translate(24 ${n2(11 - 1.6 * osc(p))})`); g.path('M-19 10C-15 -6 2 -11.500 11 -1L20 -5.500Q16.500 3 18.500 10.500L9.500 5.500C2 -1.500 -8 2 -19 10Z', { f: FISH }).dot(-11.500, 1.800, 1.600, { f: INK, u: 0 }); g.pop();
    wave(g, 26, 0, 48, p); const d = 2.4 * up(p); g.path(`M3 45C7 33 21 28.500 25.500 ${n2(37 + d)}`, { s: YOU, w: 6 }); g.path(tri(27, 50.500 + d, 86, 14.500, 11), { f: YOU });
  },
  hoist(g, p) { const d = 1.6 * osc(p), u = 2.6 * up(p); wave(g, 6, -1, 23, p); fish(g, 11.500, 24 + d, -90, 1); omen(g, 11.500, 48.500 + d, 90, 0.95); g.path(`M30 ${n2(16 - u)}L14 ${n2(35 + d)}`, { s: FISH, w: 2.2 }); g.path(shaft(34.500, -1.5 - u, -90, 48 - u, 7.5, 16, 12), { f: YOU }); },
  // 石缝里只露一截尾巴，拨片拨弦
  pluck(g, p, s) { const b = s.still ? 0 : osc(p * 2) * (1 - p) * 3; g.path(`M-1 6Q${n2(13 + b)} ${n2(16 - b)} 32 34`, { s: FISH, w: 3 }); g.push('translate(35 23)rotate(90)'); g.path('M1 3.600L16 7V-7L1 -3.600L-14 -11.500L-5.500 0L-14 11.500Z', { f: FISH }); g.pop(); g.path('M21 27V38Q21 47 30 47H40Q49 47 49 38V27', { s: DIM, w: 5.5 }); g.push(`translate(${n2(12.500 + b * 0.5)} ${n2(16.500 - b * 0.5)})rotate(43)`); g.path(poly([[0, 11.500], [-9.500, -6.500], [9.500, -6.500]], [3, 5, 5]), { f: YOU }); g.pop(); g.path('M1 22Q3 28 9 30M-6 27Q-3 36 5 38', { s: YOU, w: 3 }); },
  pump(g, p, s) {
    g.path('M1 47H47', { s: DIM, w: 4 }); const l = s.still ? 0 : (s.k ? 1 - p : p) * 2; g.push(`translate(24 ${n2(40.500 - l * 0.6)})`); g.path('M-22 0C-15 -5.500 4 -5.500 12 -1L21 -4.500Q18.500 0 21 3.500L12 1.600C4 3.500 -15 3.500 -22 0Z', { f: FISH }).dot(-13, -1.300, 1.500, { f: INK, u: 0 }); g.pop();
    const u = s.k ? 0 : 2 * up(p), d = s.k ? 2 * up(p) : 0; g.path(poly([[24, -3 - u], [39, 12.500 - u], [28.500, 12.500 - u], [28.500, 15], [19.500, 15], [19.500, 12.500 - u], [9, 12.500 - u]], [1.6, 2, 0.5, 1, 1, 0.5, 2]), { f: YOU, a: s.k ? 0.3 : 1 }); g.path(poly([[24, 34 + d], [39, 21 + d], [28.500, 21 + d], [28.500, 18.500], [19.500, 18.500], [19.500, 21 + d], [9, 21 + d]], [1.6, 2, 0.5, 1, 1, 0.5, 2]), { f: YOU, a: s.k ? 1 : 0.3 });
  },
  // 中间的结随进度变松，外圈照着转
  unwind(g, p, s) { const q = 1 + (s.prog ?? 0) * 0.35, cx = 24, cy = 24; g.push(`translate(${cx} ${cy})scale(${n2(q)})translate(${-cx} ${-cy})`); g.path('M15 31C9 22 22 12 28 19C33 26 21 33 18 25C15 16 31 12 33 22C34 29 28 33 33 35', { s: FISH, w: 3.200 }); g.pop(); g.push(`rotate(${n2(p * 360)} ${cx} ${cy})`); g.path(arcD(cx, cy, 21.500, -2.2, 2.3), { s: YOU, w: 5.500 }); const e = 2.55, x = cx + 21.500 * Math.cos(e), y = cy + 21.500 * Math.sin(e); g.path(tri(x + 6.5 * Math.cos(e + 1.75), y + 6.5 * Math.sin(e + 1.75), ((e + 1.72) * 180) / Math.PI, 13, 9), { f: YOU }); g.pop(); g.dot(cx + 21.500 * Math.cos(-2.2 + p * TAU), cy + 21.500 * Math.sin(-2.2 + p * TAU), 6, { f: YOU }); },
  still(g, p, s) { g.path('M16.500 11.500V36.500M31.500 11.500V36.500', { s: FISH, w: 9 }); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, r = 29 + (s.still ? 0 : 2.500 * osc(p + i * 0.25)); g.path(bolt(24 + r * Math.cos(a), 24 + r * Math.sin(a) * 0.98, 0.92, a + Math.PI / 2 + 0.5), { f: OFF, a: s.still ? 1 : 0.55 + 0.45 * osc(p * 2 + i * 0.5) }); } },
  // 俯看鼓面，四个点排队落进圆心；张嘴的小鱼在唱
  rhythm(g, p, s) { const hit = s.still ? 0 : Math.max(0, 1 - p * 3); g.dot(32, 29, 15 + hit * 1.5, { s: YOU, w: 5 }); g.dot(32, 29, 6.5 + hit * 2, { f: hit > 0.1 ? NOW : YOU }); for (let i = 0; i < 3; i++) { const x = 9 - i * 8.500 + p * 8.500; g.dot(x, 29, 3.700, { f: FISH, a: x < -9 ? 0.4 : 1 }); } g.push('translate(12 9)scale(-1 1)'); g.path('M-10 -5.500L-2 -0.500L-10 5C-4 8.500 4 6.500 7 1.700L13.500 6Q11 0 13.500 -6L7 -1.700C4 -7 -5 -8.500 -10 -5.500Z', { f: FISH }).dot(-3, -3.300, 1.500, { f: INK, u: 0 }); g.pop(); g.path('M27.500 6Q29.500 9 27.500 12.500', { s: FISH, w: 2.600 }); },
  // 弦上：缺口是目标，珠子是你
  tune(g, p, s) { const ok = s.ok, v = ok ? 0 : (s.v ?? (s.k ? 0.62 : -0.62)), X = 27, bx = X + v * 30, a = s.still ? 1 : osc(p); let d = ''; for (let x = -3; x <= X - 11; x += 1.5) d += `${d ? 'L' : 'M'}${n2(x)} ${n2(24 + 6.5 * a * Math.sin(((x + 3) / (X - 8)) * Math.PI * 3) * Math.sin(((x + 3) / (X - 8)) * Math.PI))}`; g.path(d, { s: DIM, w: 3 }); g.path(`M${X + 11} 24H51`, { s: DIM, w: 3 }); g.path(poly([[X, 10], [X + 14, 24], [X, 38], [X - 14, 24]], 1.5), { s: ok ? YOU : FISH, w: 4 }); g.dot(bx, 24, 7, { f: YOU }); if (!ok && Math.abs(v) > 0.2) { const q = v < 0 ? 1 : -1, x = bx + q * 0, y = 41.500; g.path(`M${n2(x - q * 4 + q * 2 * up(p))} ${y - 5}l${q * 6} 5l${-q * 6} 5`, { s: YOU, w: 4 }); } },
  // 扇形光从竿尖打在真身上，其余两条是虚的
  track(g, p, s) {
    const real = s.i ?? 2, P: [number, number, number][] = [[3, 21, -14], [21, 2.5, -4], [44, 11, 8]], [rx, ry] = P[Math.min(2, real)]!, a = Math.atan2(ry - 47, rx - 24), r = Math.hypot(rx - 24, ry - 47) + 4;
    g.path(`M24 47L${n2(24 + r * Math.cos(a - 0.3))} ${n2(47 + r * Math.sin(a - 0.3))}A${n2(r)} ${n2(r)} 0 0 1 ${n2(24 + r * Math.cos(a + 0.3))} ${n2(47 + r * Math.sin(a + 0.3))}Z`, { f: YOU, a: 0.42, u: 0 }); g.path(`M24 47L${n2(24 + 21 * Math.cos(a))} ${n2(47 + 21 * Math.sin(a))}`, { s: YOU, w: 6.5 });
    P.forEach(([x, y, q], i) => { if (i === real) { const j = s.still ? 0 : osc(p * 2) * 1.2; fish(g, x + j, y, q, 0.8); g.path(arcD(x, y, 14, a - 0.75, a + 0.75), { s: FISH, w: 2.600 }); } else fish(g, x, y, q, 0.72, { hollow: true, a: s.still ? 0.7 : 0.5 + 0.3 * osc(p + i * 0.3) }); });
  },
  // 正脸大鱼头冲着船来
  chase(g, p, s) {
    const z = s.still ? 1 : 0.94 + 0.12 * p; if (!s.k) g.path('M24 -7V-1M10 -5L13 1M38 -5L35 1M-1 4L4 8M49 4L44 8', { s: FISH, w: 3 });
    g.push(`translate(${s.k ? 15 : 24} 18)scale(${n2(z * (s.k ? 0.92 : 1))})`); g.path('M0 -13C12 -13 17 -5 17 2C17 11 9 14 0 14C-9 14 -17 11 -17 2C-17 -5 -12 -13 0 -13ZM-15 -4L-23 -9L-20 3ZM15 -4L23 -9L20 3Z', { f: FISH }); scowl(g); g.pop();
    if (s.k) { g.path(shaft(51 + 2 * up(p), 40, 0, 34, 8, 15, 12), { f: YOU }); return; } const d = 1.5 * up(p); g.path(`M24 ${n2(35 + d)}C30 39 31 44 30 51H18C17 44 18 39 24 ${n2(35 + d)}Z`, { f: YOU }); g.path(`M5 ${n2(39 + d)}l5 6l5 -6M33 ${n2(39 + d)}l5 6l5 -6`, { s: YOU, w: 4.500 });
  },
  // 鼓：放；瘪：收。鼓起来肚皮是空的，像吹满的球，剪影也跟「追」的实心脸分得开
  breath(g, p, s) {
    const v = s.v ?? (s.still ? (s.k ? 0 : 1) : s.k ? 0.25 - 0.25 * up(p) : 0.85 + 0.15 * up(p)), rx = 17 - (1 - v) * -3, ry = 5.500 + 12 * v, cx = 21, belly = Math.max(0, Math.min(1, (v - 0.3) / 0.5)); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26, q = 6.500 * v; if (Math.cos(a) > 0.92 || v < 0.3) continue; g.path(`M${n2(cx + rx * Math.cos(a))} ${n2(24 + ry * Math.sin(a))}L${n2(cx + (rx + q) * Math.cos(a))} ${n2(24 + (ry + q) * Math.sin(a))}`, { s: FISH, w: 3 }); }
    g.path(`M${n2(cx + rx - 2)} 24L${n2(cx + rx + 11)} ${n2(17.500 - v)}Q${n2(cx + rx + 8)} 24 ${n2(cx + rx + 11)} ${n2(30.500 + v)}Z`, { f: FISH }); g.path(`M${n2(cx - rx)} 24A${n2(rx)} ${n2(ry)} 0 0 1 ${n2(cx + rx)} 24A${n2(rx)} ${n2(ry)} 0 0 1 ${n2(cx - rx)} 24Z${belly > 0 ? `M${n2(cx - rx + 3.200)} ${n2(24 - ry * 0.12)}A${n2(rx - 3.2)} ${n2(ry * 0.9 * belly)} 0 0 0 ${n2(cx + rx - 3.200)} ${n2(24 - ry * 0.12)}Q${n2(cx)} ${n2(24 - ry * 0.24)} ${n2(cx - rx + 3.200)} ${n2(24 - ry * 0.12)}Z` : ''}`, { f: FISH }); g.dot(cx - 8.500, 24 - ry * 0.46, 2.800, { f: INK, u: 0 }); if (!belly) g.path(`M${n2(cx - rx + 1)} ${n2(24 + ry * 0.12)}h4`, { s: INK, w: 2, u: 0 });
    const m = 2 * up(p); if (s.k) { const y = ry + 6.500 - m; g.path(`M16 ${n2(16 - y)}l8 8l8 -8M16 ${n2(32 + y)}l8 -8l8 8`, { s: YOU, w: 5 }); } else g.path(`M13 ${n2(-1 - m)}L21 ${n2(-7 - m)}L29 ${n2(-1 - m)}M13 ${n2(49 + m)}L21 ${n2(55 + m)}L29 ${n2(49 + m)}`, { s: YOU, w: 4.500 });
  },
  // 绕过礁石的 S 线，下一个点放大
  arc(g, p, s) {
    const P: [number, number][] = [[4, 44], [14, 17], [27, 4], [40, 16], [45, 39]], i = s.i ?? 3, c = 'M4 44C6 32 8 24 14 17C18 11 21 5 27 4C34 3 38 9 40 16C42 24 42 32 45 39'; g.path(poly([[25, 20], [35, 40], [15, 40]], 2.500), { f: DIM }); g.path(c, { s: FISH, w: 3, dash: '1 6.5' });
    if (i > 0) { const done = ['', 'M4 44C6 32 8 24 14 17', 'M4 44C6 32 8 24 14 17C18 11 21 5 27 4', 'M4 44C6 32 8 24 14 17C18 11 21 5 27 4C34 3 38 9 40 16', c][Math.min(4, i)]!; g.path(done, { s: YOU, w: 5 }); } P.forEach(([x, y], k) => { if (k === i) { g.dot(x, y, 7, { f: YOU }); g.dot(x, y, 11 + (s.still ? 0 : (1 - p) * 8), { s: NOW, w: 2.600, a: s.still ? 1 : 0.4 + 0.6 * p }); } else g.dot(x, y, k < i ? 4 : 4.200, k < i ? { f: YOU } : { f: FISH }); });
  },
  // 俯视：船居中，前方楔形航道，两侧礁石
  steer(g, p, s) {
    const v = s.v ?? 0.45, w = s.still ? 0 : osc(p) * 0.06; g.path('M2 -6L10 20M46 -6L38 20', { s: s.ok ? YOU : FISH, w: 3.200, dash: '6 5', off: s.still ? 0 : p * 11 }); g.path(poly([[-8, 42], [1, 24], [11, 42]], 2) + poly([[37, 42], [47, 24], [56, 42]], 2), { f: DIM });
    g.push(`rotate(${n2((v + w) * 46)} 24 38)`); g.path('M24 24C31 31 32 40 30 51Q24 53.500 18 51C16 40 17 31 24 24Z', { f: YOU }); g.path('M20.500 41H27.500', { s: INK, w: 2.600, u: 0 }); g.path(shaft(24, -3, -90, 21, 6.500, 12, 9.500), { f: YOU }); g.pop();
  },
  doubt() { /* 由 render 撕开画 */ },
};

// ───── 框 ─────
const SH = { lean: (a: number, r: number) => { const q = (k: number, m: number): [number, number] => [m * Math.cos(a + (k * Math.PI) / 2), m * Math.sin(a + (k * Math.PI) / 2)]; return poly([q(0, r * 1.16), q(1, r), q(2, r), q(3, r)], [3, 13, 13, 13]); }, pill: (r: number) => { const w = r * 0.8, h = r * 1.04; return `M${-w} ${n2(-(h - w))}A${w} ${w} 0 0 1 ${w} ${n2(-(h - w))}V${n2(h - w)}A${w} ${w} 0 0 1 ${-w} ${n2(h - w)}Z`; }, circ: (r: number) => `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0Z`, oct: (r: number) => poly(Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + (i * Math.PI) / 4; return [r * 1.06 * Math.cos(a), r * 1.06 * Math.sin(a)] as [number, number]; }), 3) };
const frameD = (act: Act, ang: number, r: number) => (act === 'lean' ? SH.lean(ang, r * 1.1) : act === 'reel' || act === 'give' ? SH.pill(r) : act === 'off' ? SH.oct(r) : SH.circ(r * 0.96));
/** 倾的方向：横向手法跟 need，压抬跟手法本身 */
const angOf = (t: Tech, s: TechState, step: number): number => { if (t === 'bow') return Math.PI / 2; if (t === 'hoist') return -Math.PI / 2; if (t === 'pump') return step ? Math.PI / 2 : -Math.PI / 2; const x = s.x ?? 1, y = s.y ?? 0; if (t === 'steer' && s.x === undefined) { const v = s.v ?? 0.45; return Math.abs(v) < 0.15 ? -Math.PI / 2 : v > 0 ? 0 : Math.PI; } return Math.atan2(-y, x || (y ? 0 : 1)); };
function frame(g: Pen, act: Act, ang: number, s: TechState, tell: boolean, fake: boolean, t: number | null, also?: Act) {
  const R = 42, d = frameD(act, ang, R); if (tell) { g.path(d, { f: INK, a: 0.34, u: 0 }); g.path(d, { s: FISH, w: 3, u: 2.5, dash: '10 7', off: t === null ? 0 : -t * 14 }); return; }
  g.path(d, { f: INK, a: 0.9, u: 0 }); const col = fake ? FISH : act === 'strike' ? NOW : act === 'off' ? OFF : FISH; g.path(d, { s: col, w: 4.5, u: 2.2, ...(fake ? { dash: '9 7' } : {}) }); if (fake) return;
  if (act === 'lean') { const c = Math.cos(ang), n = Math.sin(ang), q = (u: number, v: number) => `${n2(u * c - v * n)} ${n2(u * n + v * c)}`; g.path(`M${q(33, -18)}L${q(51.5, 0)}L${q(33, 18)}`, { s: YOU, w: 7, u: 2.2 }); }
  if (act === 'reel' || act === 'give') { const w = R * 0.8, h = R * 1.04 - w, k = act === 'reel' ? 1 : -1; g.path(`M${-w} ${2 * k}V${n2(h * k)}A${w} ${w} 0 0 ${k > 0 ? 0 : 1} ${w} ${n2(h * k)}V${2 * k}`, { s: YOU, w: 8, u: 2.2 }); }
  if (also && act !== 'strike') { g.push(act === 'lean' && Math.abs(Math.cos(ang)) < 0.3 ? 'translate(35 27)' : 'translate(0 40)'); g.path('M-7.500 -5.500A7.500 7.500 0 0 1 7.500 -5.500V5.500A7.500 7.500 0 0 1 -7.500 5.500Z', { f: INK, s: FISH, w: 2.600, u: 2 }); const k = also === 'reel' ? 1 : -1; g.path(`M-4.500 ${1.5 * k}H4.500V${5 * k}A4.500 4.500 0 0 ${k > 0 ? 1 : 0} -4.500 ${5 * k}Z`, { f: YOU, u: 0 }); g.pop(); }
}
/** 画一帧。sil 时只要黑剪影（重叠率测试与小图） */
export function drawTech(g: Pen, tech: Tech, s: TechState, sil = false): Act {
  const steps = TECH_STEPS[tech], k = Math.min(s.step ?? 0, steps.length - 1), still = s.t === undefined || s.t === null, p = still ? 0 : (s.t! / 0.6) % 1, tell = s.phase === 'tell';
  if (tech === 'doubt') return doubt(g, s, sil, still, p);
  const [act, also] = steps[k]!, flip = (tech === 'unwind' ? (s.spin ?? 1) : tech === 'track' && s.i !== undefined ? 1 : (s.x ?? 1)) < 0 && tech !== 'steer', ang = angOf(tech, s, k); if (!s.bare && !sil) { frame(g, act, ang, s, tell, false, still ? null : s.t!, also); if (s.close !== undefined && s.close > 0.01) { g.push(`scale(${n2(1 + s.close * 0.9)})`); g.path(frameD(act, ang, 46), { s: NOW, w: 3.500, u: 1.8, a: 1 - s.close * 0.5 }); g.pop(); } }
  g.under = sil || !tell ? 0 : 2.6; art(g, tech, { ...s, k, still }, p, flip, tell); return act;
}
/** 图在框里占多大：四角有东西的收一点，免得压到菱形的边 */
const Z: Partial<Record<Tech, number>> = { still: 1.08, breath: 1.02, arc: 1.02, hoist: 1.04, chase: 1.04, steer: 1.0, track: 1.1, pump: 1.02 };
function art(g: Pen, tech: Tech, s: TechState & { k: number; still: boolean }, p: number, flip: boolean, tell: boolean, clip = '') {
  const z = Z[tech] ?? 1.12; g.push(`${flip ? 'scale(-1 1)' : ''}scale(${z})translate(-24 -24)`); if (tell) { g.pop(); omenArt(g, OMEN_OF[tech], s.x ?? 1, 0, s.still, p, s.spin ?? 1); } else { ART[tech](g, p, s); g.pop(); } void clip;
}
/** 照常画出那个假手法，但横着撕成两半错开；真正的来势在盘外由 HUD 另画 */
function doubt(g: Pen, s: TechState, sil: boolean, still: boolean, p: number): Act {
  const f = s.fake && s.fake !== 'doubt' ? s.fake : 'oppose', act = techAct(f, s.step ?? 0), j = still ? 0 : 1.2 * osc(p * 3), id = 'q' + (doubt.n = (doubt.n + 1) % 1e6); void act;
  const tear: [number, number][] = [[-64, 4], [-34, -3], [-22, 4], [-8, -4], [4, 4], [17, -4], [30, 3], [64, -3]], zig = tear.map(([x, y]) => `L${x} ${y}`).join(''), top = `M-64 -64${zig}L64 -64Z`, sh = 8 + 2 * j, zig2 = tear.map(([x, y]) => `L${n2(x - (Math.abs(x) === 64 ? 0 : sh))} ${y}`).join(''), bot = `M-64 64${zig2}L64 64Z`;
  for (const [d, dx, dy] of [[top, -4 - j, -4.500], [bot, 4 + j, 5]] as const) {
    const h = new Pen(); h.push(''); const an = angOf(f, s, 0); if (!s.bare && !sil) { frame(h, 'off', an, s, false, true, null); } h.path('', {}); h.out.pop(); ART[f](withT(h, 'scale(1.12)translate(-24 -24)'), 0, { ...s, k: 0, still: true }); const cid = id + (dy > 0 ? 'b' : 't');
    g.el('clipPath', { id: cid, __html: `<path d="${d}"/>` }); g.el('g', { transform: `translate(${n2(dx)} ${dy})`, 'clip-path': `url(#${cid})`, __html: h.html() });
    if (!sil) { g.push(`translate(${n2(dx)} ${dy})`); g.path((dy < 0 ? zig : zig2).replace('L', 'M').replace(/M-64 4L/, 'M').replace(/L64 -3$/, ''), { s: OFF, w: 3, u: 0 }); g.pop(); }
  } return 'off';
}
doubt.n = 0;
const withT = (g: Pen, t: string) => { g.push(t); return g; };

// ───── 来势：鱼要做什么（空心） ─────
const OMEN_OF: Record<Tech, FishAnim> = { oppose: 'turn', give: 'dash', bow: 'leap', hoist: 'dive', pluck: 'cling', pump: 'cling', unwind: 'roll', still: 'glow', rhythm: 'sing', tune: 'sing', track: 'vanish', chase: 'charge', breath: 'breathe', arc: 'swim', steer: 'dash', doubt: 'shake' };
/** 在 (0,0) 为心的盘里画来势。nx 为玩家该倾的方向，鱼往反方向去 */
function omenArt(g: Pen, a: FishAnim, x: number, y: number, still: boolean, p: number, spin = 1) {
  const o = still ? 0 : osc(p), u = still ? 0 : up(p), m = x < 0 ? 1 : -1; const big = (deg: number, fx = 0, fy = 0) => g.path(shaft(fx, fy, deg, 30, 12, 16, 15), { s: FISH, w: 3 }); void y;
  switch (a) {
    case 'turn': fish(g, m * (-4 + u * 3), -13, 0, 1, { flip: false }); g.out.pop(); g.out.pop(); g.out.length = Math.max(0, g.out.length); fishDir(g, m * (-2 + u * 3), -12, m); big(m > 0 ? 0 : 180, m * (22 + u * 3), 12); break;
    case 'dash': fishDir(g, m * -10, 13, m, -30); big(m > 0 ? -50 : -130, m * (22 + u * 2), -22 - u * 2); break;
    case 'leap': case 'rise': g.push(`translate(-9 ${n2(4 - u * 3)})`); fish(g, 0, 0, 90, 1.05); g.pop(); big(-90, 15, -20 - u * 3); break;
    case 'dive': g.push(`translate(-9 ${n2(-4 + u * 3)})`); fish(g, 0, 0, -90, 1.05); g.pop(); big(90, 15, 20 + u * 3); break;
    case 'shake': fish(g, 0, 2, 90 + o * 16, 1.15); g.path('M-22 -14Q-16 -20 -9 -20M22 -14Q16 -20 9 -20M-24 0Q-20 -6 -16 -8M24 0Q20 -6 16 -8', { s: FISH, w: 3 }); break;
    case 'charge': case 'slam': g.push(`scale(${n2(0.95 + 0.12 * (still ? 0.5 : p))})`); g.path('M0 -15C13 -15 19 -6 19 2C19 12 10 16 0 16C-10 16 -19 12 -19 2C-19 -6 -13 -15 0 -15Z', { f: FISH }); scowl(g); g.pop(); g.path('M0 -27V-21M-17 -23L-13 -18M17 -23L13 -18M-27 -8L-23 -6M27 -8L23 -6', { s: FISH, w: 3 }); break;
    case 'cling': case 'coil': g.path('M-19 -10V9Q-19 20 -8 20H8Q19 20 19 9V-10', { s: DIM, w: 5 }); g.push(`translate(0 ${n2(1 + o)})rotate(90)`); g.path('M0 3.600L15 7V-7L0 -3.600L-15 -11.500L-6.500 0L-15 11.500Z', { f: FISH }); g.pop(); break;
    case 'roll': case 'spin': g.push(`rotate(${n2(spin * p * 360)})`); g.path(arcD(0, 0, 23, 0.4, 4.6), { s: FISH, w: 3.200 }); omen(g, 9 * (spin > 0 ? 1 : 1), -23, 0, 1); g.pop(); fish(g, 0, 0, spin * (20 + p * 360), 0.8); break;
    case 'glow': case 'open': fish(g, 1, 0, 0, 0.95); for (let i = 0; i < 8; i++) { const b = (i / 8) * TAU + 0.4, r = 18 + (still ? 0 : 3 * osc(p + i * 0.25)); g.path(`M${n2(r * Math.cos(b))} ${n2(r * Math.sin(b))}L${n2((r + 7) * Math.cos(b))} ${n2((r + 7) * Math.sin(b))}`, { s: FISH, w: 3.400 }); } break;
    case 'sing': g.push('translate(-6 2)scale(-1.250 1.250)'); g.path('M-10 -5.500L-2 -0.500L-10 5C-4 8.500 4 6.500 7 1.700L13.500 6Q11 0 13.500 -6L7 -1.700C4 -7 -5 -8.500 -10 -5.500Z', { f: FISH }).dot(-3, -3.300, 1.500, { f: INK, u: 0 }); g.pop(); for (let i = 0; i < 3; i++) g.path(arcD(4, 2, 9 + i * 6 + (still ? 0 : p * 6), -0.7, 0.7), { s: FISH, w: 3, a: still ? 1 : i === 2 ? 1 - p : i === 0 ? p : 1 }); break;
    case 'vanish': for (const [i, q] of [-1, 0, 1].entries()) fish(g, q * 14, q * q * 9 - 5, q * 12, 0.8, { hollow: true, a: still ? 1 : 0.55 + 0.45 * osc(p + i / 3) }); break;
    case 'breathe': case 'puff': { const r = 14 + (still ? 0 : 4 * o); g.dot(-3, 0, r, { f: FISH }).path(`M${n2(r - 5)} 0L${n2(r + 8)} -7Q${n2(r + 5)} 0 ${n2(r + 8)} 7Z`, { f: FISH }).dot(-10, -4, 2.200, { f: INK, u: 0 }); g.dot(-3, 0, r + 8, { s: FISH, w: 2.800, dash: '5 6' }); break; }
    case 'limp': g.push(`rotate(180)`); fish(g, 0, -2, o * 4, 1.2); g.pop(); g.path('M-18 -16Q-12 -20 -6 -16T6 -16T18 -16', { s: DIM, w: 3 }); break;
    default: fish(g, o * 2, 0, 0, 1.2, {}); g.path('M-24 17Q-16 11 -8 17T8 17T24 17', { s: FISH, w: 3 });
  }
}
/** 朝左（m<0）或朝右游的鱼 */
function fishDir(g: Pen, x: number, y: number, m: number, tilt = 0) { g.push(`translate(${n2(x)} ${n2(y)})scale(${m > 0 ? -1 : 1} 1)rotate(${n2(-tilt)})`); g.path(BODY, { f: FISH }).dot(-6, -1.4, 1.7, { f: INK, u: 0 }); g.pop(); }
export function drawOmen(g: Pen, a: FishAnim, s: { x?: number; y?: number; t?: number | null; spin?: 1 | -1; bare?: boolean; close?: number }) {
  const still = s.t === undefined || s.t === null, p = still ? 0 : (s.t! / 0.6) % 1; if (!s.bare) { const d = SH.circ(40); g.path(d, { f: INK, a: 0.34, u: 0 }); g.path(d, { s: FISH, w: 3, u: 2.5, dash: '10 7.95', off: still ? 0 : -s.t! * 14 }); if (s.close !== undefined && s.close > 0.01) { g.push(`scale(${n2(1 + s.close * 0.9)})`); g.path(SH.circ(44), { s: FISH, w: 3, u: 1.8, a: 1 - s.close * 0.5 }); g.pop(); } } g.under = 2.6; omenArt(g, a, s.x ?? 1, s.y ?? 0, still, p, s.spin ?? 1);
}

// ───── 给界面用的节点 ─────
const HEAD = (vb: string, cls: string) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg') as SVGSVGElement; e.setAttribute('viewBox', vb); e.setAttribute('class', cls); e.setAttribute('aria-hidden', 'true'); e.style.overflow = 'visible'; return e; };
/** 盘直径约 84，外留箭尖与收缩环的余地：viewBox 116×116，心在 (0,0) */
export function techIcon(tech: Tech, s: TechState = {}): TechNode {
  const e = HEAD(s.bare ? '-30 -30 60 60' : '-58 -58 116 116', 'tech') as SVGSVGElement & { act: Act; set(s: Partial<TechState>): void }, g = new Pen(), st: TechState = { ...s };
  e.set = (q) => { Object.assign(st, q); e.act = drawTech(g, tech, st); g.commit(e); }; e.act = 'lean'; e.set({}); return e as TechNode;
}
export type OmenNode = SVGSVGElement & { set(s: { x?: number; y?: number; t?: number | null; close?: number; spin?: 1 | -1 }): void };
export function omenIcon(anim: FishAnim, s: { x?: number; y?: number; t?: number | null; close?: number; spin?: 1 | -1; bare?: boolean } = {}): OmenNode {
  const e = HEAD(s.bare ? '-30 -30 60 60' : '-58 -58 116 116', 'tech omen') as OmenNode, g = new Pen(), st = { ...s }; e.set = (q) => { Object.assign(st, q); drawOmen(g, anim, st); g.commit(e); }; e.set({}); return e;
}
/** 字符串版：导出图、Node 里的重叠率脚本用。sil 只留黑剪影，画布比 bare 宽四分之一、免得边上的零件被裁掉：量 32px 的图标时按 40px 栅格化，比例才对 */
export function techSvg(tech: Tech, s: TechState = {}, sil = false): string { const g = new Pen(); if (sil) g.ink = '#000'; drawTech(g, tech, { ...s, bare: sil || s.bare }, sil); const b = sil || s.bare; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sil ? '-37.5 -37.5 75 75' : b ? '-30 -30 60 60' : '-58 -58 116 116'}">${g.html()}</svg>`; }
