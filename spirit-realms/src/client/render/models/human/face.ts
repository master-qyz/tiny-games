/** 表情贴图：4×2 格（睁眼/闭眼/发力/吃痛/笑/惊讶/半眯/念咒），按配色缓存。坐标单位 = 脸宽 0.16 米，与 head.ts 的 FX/FY 对应 */
import * as THREE from 'three';
import { hsl, mix } from '../gear/mesh';
import { TAU } from '../../../../shared/math';
import { EYE_H, EYE_X, FX, FY0, FY1 } from './head';

export const FACE = { open: 0, closed: 1, effort: 2, hurt: 3, happy: 4, wow: 5, half: 6, chant: 7 } as const; export type Face = keyof typeof FACE;
export const faceOffset = (f: Face, v: THREE.Vector2) => v.set((FACE[f] % 4) * 0.25, FACE[f] >> 2 ? 0.5 : 0);
const CW = 320, HK = (FY1 - FY0) / (2 * FX), CHP = Math.round(CW * HK), cache = new Map<string, { t: THREE.CanvasTexture; n: number }>();
export interface FaceSpec { iris: string; brow: string; skin: string; fem: boolean; bot?: boolean; old?: boolean; scar?: boolean }
export function faceTexture(s: FaceSpec): { tex: THREE.CanvasTexture; free(): void } {
  const key = JSON.stringify(s); let e = cache.get(key);
  if (!e) {
    const cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CHP * 2; const g = cv.getContext('2d')!; g.lineCap = g.lineJoin = 'round'; for (const f of Object.keys(FACE) as Face[]) { g.save(); g.translate((FACE[f] % 4) * CW, (FACE[f] >> 2) * CHP); g.beginPath(); g.rect(2, 2, CW - 4, CHP - 4); g.clip(); g.scale(CW, CW); draw(g, s, f); g.restore(); }
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; e = { t, n: 0 }; cache.set(key, e);
  }
  e.n++; let done = false; return { tex: e.t, free() { if (done) return; done = true; if (--e!.n <= 0) { e!.t.dispose(); cache.delete(key); } } };
}
type P2 = [number, number];
const EX = EYE_X / (2 * FX), EY = (FY1 - EYE_H) / (2 * FX), yh = (h: number) => (FY1 - h) / (2 * FX), rgba = (c: string, a: number) => c + Math.round(a * 255).toString(16).padStart(2, '0');
function draw(g: CanvasRenderingContext2D, s: FaceSpec, f: Face) {
  const el = (x: number, y: number, a: number, b: number, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); }, soft = (x: number, y: number, a: number, b: number, c: string, k: number) => { g.save(); g.translate(x, y); g.scale(1, b / a); const q = g.createRadialGradient(0, 0, 0, 0, 0, a); q.addColorStop(0, rgba(c, k)); q.addColorStop(0.45, rgba(c, k * 0.55)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.fillRect(-a, -a, a * 2, a * 2); g.restore(); };
  if (s.bot) { for (const o of [-1, 1]) { const x = 0.5 + o * EX, Y = EY; g.fillStyle = '#22303a'; el(x, Y, 0.13, 0.13); g.fill(); g.strokeStyle = g.fillStyle = '#7dfff0'; g.lineWidth = 0.036; if (f === 'closed' || f === 'hurt') { g.beginPath(); g.moveTo(x - 0.06, Y); g.lineTo(x + 0.06, Y); g.stroke(); } else if (f === 'happy') { g.beginPath(); g.arc(x, Y + 0.035, 0.062, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } else { el(x, Y, 0.066, f === 'half' ? 0.032 : 0.074); g.fill(); g.fillStyle = '#fff'; el(x - 0.022, Y - 0.026, 0.018, 0.018); g.fill(); } } g.strokeStyle = '#6f6757'; g.lineWidth = 0.014; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0.5 + i * 0.036, 0.72); g.lineTo(0.5 + i * 0.036, 0.78); g.stroke(); } return; }
  const fem = s.fem, ink = mix(s.brow, '#1c1018', 0.62), inkS = mix(ink, s.skin, 0.35), dark = mix(s.skin, '#8c3038', 0.5), warm = mix(s.skin, '#e0483c', 0.62);
  // 腮红、眼窝淡影、鼻
  for (const o of [-1, 1]) { soft(0.5 + o * 0.315, yh(0.066), 0.15, 0.075, mix(s.skin, '#ff5a52', 0.62), fem ? 0.5 : 0.32); soft(0.5 + o * EX * 0.96, EY - 0.135, 0.2, 0.07, warm, 0.16); }
  soft(0.5, yh(0.0645), 0.05, 0.02, dark, 0.55); soft(0.485, yh(0.075), 0.022, 0.026, '#ffffff', 0.34); g.strokeStyle = rgba(dark, 0.55); g.lineWidth = 0.009; g.beginPath(); g.moveTo(0.488, yh(0.0665)); g.quadraticCurveTo(0.502, yh(0.0645), 0.515, yh(0.0668)); g.stroke();
  for (const o of [-1, 1]) {
    g.save(); { const c = 0.5 + o * EX, k = fem ? 1.13 : 1.09; g.translate(c, EY); g.scale(k, k); g.translate(-c, -EY); }
    const cx = 0.5 + o * EX, pt = (p: P2): P2 => [cx + p[0] * o, EY + p[1]], bez = (a: P2, b: P2, c: P2, d: P2, first = true) => { const A = pt(a), B = pt(b), C = pt(c), D = pt(d); if (first) g.moveTo(...A); g.bezierCurveTo(B[0], B[1], C[0], C[1], D[0], D[1]); }, taper = (a: P2, b: P2, c: P2, w0: number, w1: number, w2: number, col: string) => { const n = 16, L: P2[] = [], R: P2[] = []; for (let i = 0; i <= n; i++) { const t = i / n, q = 1 - t, x = q * q * a[0] + 2 * q * t * b[0] + t * t * c[0], y = q * q * a[1] + 2 * q * t * b[1] + t * t * c[1], dx = 2 * q * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), dy = 2 * q * (b[1] - a[1]) + 2 * t * (c[1] - b[1]), l = Math.hypot(dx, dy) || 1, w = (t < 0.5 ? w0 + (w1 - w0) * t * 2 : w1 + (w2 - w1) * (t * 2 - 1)) / 2; L.push([x - dy / l * w, y + dx / l * w]); R.push([x + dy / l * w, y - dx / l * w]); } g.fillStyle = col; g.beginPath(); L.concat(R.reverse()).forEach((p, i) => { const k = pt(p); if (i) g.lineTo(...k); else g.moveTo(...k); }); g.closePath(); g.fill(); };
    // 眉
    const bc = mix(s.brow, '#3a2226', s.old ? 0.1 : 0.3), by = yh(fem ? 0.139 : 0.1355) - EY, bw = fem ? 0.025 : 0.034, up = f === 'wow' ? -0.035 : f === 'happy' ? -0.018 : 0;
    if (f === 'effort') taper([-0.13, by + 0.05], [0, by - 0.005], [0.15, by - 0.028], bw * 0.8, bw * 1.1, 0.006, bc); else if (f === 'hurt') taper([-0.12, by - 0.012], [0.02, by - 0.012], [0.15, by + 0.045], bw * 0.8, bw, 0.006, bc); else taper([-0.125, by + (fem ? 0.012 : 0.02) + up], [0.03, by - (fem ? 0.042 : 0.032) + up], [0.165, by + (fem ? 0.022 : 0.016) + up], bw * 0.75, bw * 1.08, 0.005, bc);
    if (s.old) { g.strokeStyle = rgba(dark, 0.4); g.lineWidth = 0.007; g.beginPath(); bez([-0.1, 0.15], [-0.03, 0.18], [0.04, 0.178], [0.1, 0.145]); g.stroke(); }
    const spikes = (y: number) => { if (!fem) { taper([0.13, y], [0.165, y + 0.004], [0.19, y - 0.014], 0.018, 0.012, 0.002, ink); return; } taper([0.12, y - 0.012], [0.168, y - 0.026], [0.2, y - 0.066], 0.026, 0.016, 0.002, ink); taper([0.125, y + 0.012], [0.165, y + 0.012], [0.204, y - 0.014], 0.022, 0.014, 0.002, ink); taper([0.1, y - 0.045], [0.135, y - 0.066], [0.158, y - 0.1], 0.02, 0.012, 0.002, ink); };
    if (f === 'closed') { taper([-0.14, 0.03], [0.0, 0.115], [0.145, 0.012], 0.012, 0.03, 0.022, ink); spikes(0.02); if (fem) { taper([0.05, 0.062], [0.066, 0.09], [0.088, 0.104], 0.014, 0.01, 0.002, ink); } g.strokeStyle = rgba(dark, 0.35); g.lineWidth = 0.007; g.beginPath(); bez([-0.1, -0.03], [-0.03, -0.055], [0.05, -0.055], [0.12, -0.035]); g.stroke(); g.restore(); continue; }
    if (f === 'happy') { taper([-0.14, 0.055], [0.0, -0.105], [0.145, 0.055], 0.014, 0.036, 0.018, ink); spikes(0.04); g.restore(); continue; }
    if (f === 'hurt') { taper([0.13, -0.05], [0.0, -0.015], [-0.12, 0.015], 0.03, 0.026, 0.01, ink); taper([0.12, 0.075], [0.0, 0.05], [-0.12, 0.015], 0.02, 0.022, 0.01, ink); g.restore(); continue; }
    const half = f === 'half' || f === 'chant', wow = f === 'wow', T = (fem ? -0.136 : -0.116) * (half ? 0.42 : f === 'effort' ? 0.8 : wow ? 1.12 : 1), Bt = (fem ? 0.112 : 0.1) * (wow ? 1.1 : f === 'effort' ? 0.85 : 1), oy = half ? 0.0 : fem ? -0.026 : -0.03, iy = fem ? 0.03 : 0.028;
    // 眼白轮廓
    const I: P2 = [-0.142, iy], O: P2 = [0.142, oy], u1: P2 = [-0.115, T * 1.02], u2: P2 = [0.09, T * 1.4], l1: P2 = [0.132, Bt * 0.86], l2: P2 = [-0.055, Bt * 1.42], lid = () => { g.beginPath(); bez(I, u1, u2, O); bez(O, l1, l2, I, false); g.closePath(); };
    g.save(); lid(); g.fillStyle = '#fdf9f6'; g.fill(); g.clip();
    const ir = wow ? 0.072 : fem ? 0.099 : 0.089, ih = wow ? 0.096 : fem ? 0.126 : 0.112, ix = cx - o * 0.004, Y = EY + (fem ? -0.012 : -0.01), q = g.createLinearGradient(0, Y - ih, 0, Y + ih), deep = mix(s.iris, '#160a22', 0.74), lite = hsl(s.iris, 0.02, 0.16, 0.24);
    q.addColorStop(0, deep); q.addColorStop(0.3, mix(s.iris, '#160a22', 0.42)); q.addColorStop(0.62, hsl(s.iris, 0, 0.1, 0.03)); q.addColorStop(1, lite); g.fillStyle = q; el(ix, Y, ir, ih); g.fill();
    g.save(); el(ix, Y, ir, ih); g.clip(); soft(ix, Y + ih * 0.66, ir * 0.95, ih * 0.52, hsl(s.iris, 0.04, 0.2, 0.36), 0.95); g.strokeStyle = rgba(mix(s.iris, '#ffffff', 0.55), 0.3); g.lineWidth = 0.004; for (let i = 0; i < 15; i++) { const a = 0.18 + i / 14 * (Math.PI - 0.36); g.beginPath(); g.moveTo(ix + Math.cos(a) * ir * 0.5, Y + Math.sin(a) * ih * 0.5); g.lineTo(ix + Math.cos(a) * ir * 0.92, Y + Math.sin(a) * ih * 0.92); g.stroke(); } g.restore();
    g.strokeStyle = mix(s.iris, '#1a0c20', 0.8); g.lineWidth = 0.011; el(ix, Y, ir - 0.003, ih - 0.003); g.stroke(); g.fillStyle = mix(s.iris, '#0e0616', 0.9); el(ix, Y - 0.004, ir * 0.42, ih * 0.44); g.fill();
    { const k = g.createLinearGradient(0, EY + T, 0, EY + T * 0.1); k.addColorStop(0, 'rgba(52,26,58,.72)'); k.addColorStop(0.5, 'rgba(70,40,80,.3)'); k.addColorStop(1, 'rgba(70,40,80,0)'); g.fillStyle = k; g.fillRect(cx - 0.2, EY + T * 1.4, 0.4, -T * 1.5); }
    g.fillStyle = '#ffffff'; el(ix - 0.034, Y - ih * 0.36, 0.0285, 0.034, -0.35); g.fill(); el(ix + 0.036, Y + ih * 0.42, 0.0135, 0.016); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; el(ix - 0.05, Y + ih * 0.14, 0.008, 0.01); g.fill(); g.restore();
    // 上睫毛：内细外粗，眼尾上挑
    { const th = fem ? 0.04 : 0.033; g.fillStyle = ink; g.beginPath(); bez([-0.152, iy + 0.012], [-0.122, T * 1.0 - th * 0.35], [0.09, T * 1.4 - th * 1.5], [fem ? 0.182 : 0.17, oy - (fem ? 0.034 : 0.01)]); bez([fem ? 0.182 : 0.17, oy - (fem ? 0.034 : 0.01)], [0.15, oy + 0.004], [0.142, oy + 0.02], [0.13, oy + 0.022], false); bez([0.13, oy + 0.022], [0.078, T * 1.28], [-0.108, T * 0.94 + 0.004], [-0.134, iy + 0.006], false); g.closePath(); g.fill(); }
    spikes(oy + 0.004); if (fem) { taper([0.132, 0.018], [0.15, 0.04], [0.158, 0.054], 0.012, 0.008, 0.002, inkS); }
    // 双眼皮、下睑
    g.strokeStyle = rgba(dark, half ? 0.35 : 0.5); g.lineWidth = 0.0065; g.beginPath(); bez([-0.12, T * 0.86 - 0.012], [-0.05, T * 1.33 - 0.034], [0.07, T * 1.38 - 0.036], [0.15, oy - 0.062]); g.stroke();
    g.strokeStyle = rgba(mix(ink, warm, 0.45), 0.8); g.lineWidth = 0.0085; g.beginPath(); bez(O, l1, l2, I); g.save(); g.clip(new Path2D(`M${cx + o * 0.03} -1H${cx + o * 0.4}V2H${cx + o * 0.03}Z`)); g.stroke(); g.restore(); g.strokeStyle = rgba(dark, 0.4); g.lineWidth = 0.0055; g.beginPath(); bez(O, l1, l2, I); g.stroke(); g.restore();
  }
  // 嘴
  const my = yh(0.0415), lip = mix(s.skin, '#b02c3c', fem ? 0.6 : 0.46), line = mix(s.skin, '#6a1c28', 0.72);
  if (f === 'effort' || f === 'chant' || f === 'wow') { const a = f === 'effort' ? 0.062 : f === 'wow' ? 0.036 : 0.034, b = f === 'effort' ? 0.036 : f === 'wow' ? 0.042 : 0.03; g.fillStyle = '#6e1a28'; el(0.5, my, a, b); g.fill(); g.save(); g.clip(); g.fillStyle = '#ff8c8c'; el(0.5, my + b * 0.75, a * 0.7, b * 0.55); g.fill(); g.fillStyle = '#ffffff'; if (f === 'effort') g.fillRect(0.4, my - b, 0.2, b * 0.55); g.restore(); g.strokeStyle = line; g.lineWidth = 0.009; el(0.5, my, a, b); g.stroke(); }
  else if (f === 'happy') { g.fillStyle = '#7a1e2c'; g.beginPath(); g.moveTo(0.428, my - 0.014); g.quadraticCurveTo(0.5, my - 0.004, 0.572, my - 0.014); g.quadraticCurveTo(0.558, my + 0.062, 0.5, my + 0.064); g.quadraticCurveTo(0.442, my + 0.062, 0.428, my - 0.014); g.closePath(); g.fill(); g.save(); g.clip(); g.fillStyle = '#ff9090'; el(0.5, my + 0.056, 0.042, 0.026); g.fill(); g.fillStyle = '#fff'; g.fillRect(0.4, my - 0.02, 0.2, 0.024); g.restore(); g.strokeStyle = line; g.lineWidth = 0.01; g.beginPath(); g.moveTo(0.42, my - 0.02); g.quadraticCurveTo(0.5, my - 0.002, 0.58, my - 0.02); g.stroke(); }
  else if (f === 'hurt') { g.strokeStyle = line; g.lineWidth = 0.013; g.beginPath(); g.moveTo(0.44, my + 0.008); g.quadraticCurveTo(0.47, my - 0.02, 0.5, my + 0.004); g.quadraticCurveTo(0.53, my + 0.024, 0.56, my - 0.006); g.stroke(); }
  else { soft(0.5, my + 0.024, fem ? 0.06 : 0.055, fem ? 0.024 : 0.018, lip, fem ? 0.85 : 0.5); if (fem) { g.fillStyle = rgba(lip, 0.75); g.beginPath(); g.moveTo(0.436, my - 0.002); g.quadraticCurveTo(0.475, my - 0.022, 0.5, my - 0.011); g.quadraticCurveTo(0.525, my - 0.022, 0.564, my - 0.002); g.quadraticCurveTo(0.5, my + 0.014, 0.436, my - 0.002); g.fill(); soft(0.492, my + 0.02, 0.02, 0.008, '#ffffff', 0.6); }
    const e = fem ? 0.068 : 0.07; g.strokeStyle = line; g.lineWidth = 0.0105; g.beginPath(); g.moveTo(0.5 - e, my - 0.008); g.quadraticCurveTo(0.5 - e * 0.45, my + 0.009, 0.5, my + 0.003); g.quadraticCurveTo(0.5 + e * 0.45, my + 0.009, 0.5 + e, my - 0.008); g.stroke(); g.fillStyle = line; for (const o of [-1, 1]) { el(0.5 + o * e, my - 0.0085, 0.0065, 0.0055); g.fill(); } }
  soft(0.5, yh(0.027), 0.045, 0.014, dark, 0.22);
  if (s.scar) { g.strokeStyle = 'rgba(150,60,55,.75)'; g.lineWidth = 0.016; g.beginPath(); g.moveTo(0.74, EY - 0.24); g.lineTo(0.84, EY + 0.2); g.stroke(); g.lineWidth = 0.009; for (const y of [-0.16, -0.02, 0.12]) { const x = 0.757 + (y + 0.16) * 0.227; g.beginPath(); g.moveTo(x - 0.028, EY + y + 0.012); g.lineTo(x + 0.028, EY + y - 0.012); g.stroke(); } }
}
