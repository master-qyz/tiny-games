// 天空校色用的公共算式：把 final.ts 的整条显示链在 CPU 上复刻一遍，既能正算（线性辐亮度 → 屏幕色），也能反解（屏幕目标色 → 线性辐亮度）。
// 曲线常数直接从 GLSL_TONE 里抠，后期改了参数这里自动跟上；链条的次序变了才需要改这里。
import { GLSL_TONE } from '../src/render/post/final';
import type { SkyLook } from '../src/core/types';
export type V3 = [number, number, number];
// 从源码里抠常数；哪条正则抠不到就说明公式的写法变了，stale 置真，用上一次的常数顶着
const T = GLSL_TONE, miss: string[] = [], grab = (name: string, re: RegExp, d: number[]) => { const m = re.exec(T); if (!m) { miss.push(name); return d; } return m.slice(1).map(Number); };
const [A, D, B, C] = grab('曲线', /pow\(vec4\(c, pk\), vec4\(([\d.]+)\)\); z = z \/ \(pow\(z, vec4\(([\d.]+)\)\) \* ([\d.]+) \+ ([\d.]+)\)/, [1.2, 0.975, 1.052968, 0.645126]) as [number, number, number, number], [PK] = grab('两路混合', /mix\(z\.rgb, z\.a \* q, ([\d.]+)\)/, [0.55]) as [number], [WH] = grab('走白', /pk \/ \(pk \+ ([\d.]+)\)/, [9]) as [number], [D0, D1, D2, DK] = grab('去饱和', /vec3\(dot\(c, vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)\)\), ([\d.]+)\)/, [0.3, 0.45, 0.25, 0.04]) as [number, number, number, number], [HW, HK, H0, H1] = grab('亮部留色', /mix\(o, z\.a \* mix\(hue, vec3\(1\.0\), ([\d.]+)\), ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), pk\)\)/, [0.28, 0.6, 2, 12]) as [number, number, number, number], DW: V3 = [D0, D1, D2];
/** 空串为同步；否则列出对不上的几处 */
export const stale = miss.join('、');
if (stale) console.warn('final.ts 的曲线写法变了，dev/sky.tone.ts 要跟着改：' + stale);
const curve = (x: number) => { const z = Math.pow(Math.max(x, 0), A); return z / (Math.pow(z, D) * B + C); };
export const enc = (v: number) => (v < 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export const dec = (v: number) => (v < 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
export const hex = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V3;
export const toHex = (c: V3) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export interface Chain { exp: number; grade?: SkyLook['grade']; day: number; /** 白天额外的彩度与反差，抄自 final.sync */ sat: number; con: number }
/** 线性辐亮度 → 0..255 屏幕色（不含暗角与泛光） */
export function show(c0: V3, g: Chain): V3 {
  const t = g.grade?.temp ?? 0, ti = g.grade?.tint ?? 0; let G: V3 = [1 + t * 1.1 + ti * 0.4, 1 - ti * 0.8, 1 - t * 1.4 + ti * 0.4]; const gl = G[0] * 0.2126 + G[1] * 0.7152 + G[2] * 0.0722; G = G.map((v) => v / gl) as V3;
  const L = g.grade?.lift ?? [0, 0, 0]; let c = c0.map((v, i) => Math.max(v, 0) * G[i]! * g.exp + L[i]!) as V3; const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, s = (g.grade?.sat ?? 1) * (1 + g.sat * g.day), k2 = (g.grade?.contrast ?? 1) * (1 + g.con * g.day);
  c = c.map((v) => 0.2 * Math.pow(Math.max(0, l + (v - l) * s) * 5, k2)) as V3;
  const pk = Math.max(...c, 1e-4), w = pk / (pk + WH), hs = Math.max(0, Math.min(1, (pk - H0) / (H1 - H0))), hk = HK * hs * hs * (3 - 2 * hs), q = c.map((v) => { const x = v / pk; return x + (1 - x) * w; }) as V3, d = c[0] * DW[0] + c[1] * DW[1] + c[2] * DW[2], zp = curve(pk);
  return c.map((v, i) => { const o = curve(v + (d - v) * DK) * (1 - PK) + zp * q[i]! * PK, h = v / pk; return enc(Math.max(0, Math.min(1, o + (zp * (h + (1 - h) * HW) - o) * hk))) * 255; }) as V3;
}
/** 反解：达不到的颜色（过饱和）落在最近处 */
export function unshow(t: V3, g: Chain): V3 {
  let c = t.map((v) => dec(v / 255) / g.exp) as V3;
  const err = (x: V3) => { const s = show(x, g); return (s[0] - t[0]) ** 2 + (s[1] - t[1]) ** 2 + (s[2] - t[2]) ** 2; };
  let e = err(c), st = 0.5; for (let n = 0; n < 900 && st > 1e-4; n++) { let ok = false; for (let i = 0; i < 3; i++) for (const s of [1, -1]) { const x = [...c] as V3; x[i] = Math.max(1e-5, x[i]! * Math.exp(s * st)); const f = err(x); if (f < e - 1e-9) { e = f; c = x; ok = true; } } if (!ok) st *= 0.6; }
  return c;
}
const lab = (c: V3): V3 => { const r = c.map((v) => dec(v / 255)) as V3, X = (0.4124 * r[0] + 0.3576 * r[1] + 0.1805 * r[2]) / 0.95047, Y = 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2], Z = (0.0193 * r[0] + 0.1192 * r[1] + 0.9505 * r[2]) / 1.08883, f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116); return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
/** CIEDE2000 */
export function dE(a: V3, b: V3): number {
  const [L1, a1, b1] = lab(a), [L2, a2, b2] = lab(b), R = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7))), p1 = (1 + G) * a1, p2 = (1 + G) * a2, c1 = Math.hypot(p1, b1), c2 = Math.hypot(p2, b2), h = (x: number, y: number) => { const v = Math.atan2(y, x) / R; return v < 0 ? v + 360 : v; }, h1 = c1 ? h(p1, b1) : 0, h2 = c2 ? h(p2, b2) : 0;
  let dh = h2 - h1; if (c1 * c2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; let hm = h1 + h2; if (c1 * c2 !== 0) { if (Math.abs(h1 - h2) > 180) hm += hm < 360 ? 360 : -360; hm /= 2; }
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * R), Lm = (L1 + L2) / 2, cm = (c1 + c2) / 2, T = 1 - 0.17 * Math.cos((hm - 30) * R) + 0.24 * Math.cos(2 * hm * R) + 0.32 * Math.cos((3 * hm + 6) * R) - 0.2 * Math.cos((4 * hm - 63) * R), Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), Sc = 1 + 0.045 * cm, Sh = 1 + 0.015 * cm * T, Rt = -Math.sin(2 * 30 * Math.exp(-(((hm - 275) / 25) ** 2)) * R) * 2 * Math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7));
  return Math.sqrt(((L2 - L1) / Sl) ** 2 + ((c2 - c1) / Sc) ** 2 + (dH / Sh) ** 2 + Rt * ((c2 - c1) / Sc) * (dH / Sh));
}
