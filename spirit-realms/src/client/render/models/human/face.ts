/** 表情贴图：4×2 格（睁眼/闭眼/发力/吃痛/笑/惊讶/半眯/念咒），按配色缓存 */
import * as THREE from 'three';
import { hsl, mix } from '../gear/mesh';
import { TAU } from '../../../../shared/math';

export const FACE = { open: 0, closed: 1, effort: 2, hurt: 3, happy: 4, wow: 5, half: 6, chant: 7 } as const; export type Face = keyof typeof FACE;
export const faceOffset = (f: Face, v: THREE.Vector2) => v.set((FACE[f] % 4) * 0.25, FACE[f] >> 2 ? 0.5 : 0);
const C = 192, cache = new Map<string, { t: THREE.CanvasTexture; n: number }>();
export interface FaceSpec { iris: string; brow: string; skin: string; fem: boolean; bot?: boolean; old?: boolean; scar?: boolean }
export function faceTexture(s: FaceSpec): { tex: THREE.CanvasTexture; free(): void } {
  const key = JSON.stringify(s); let e = cache.get(key);
  if (!e) {
    const cv = document.createElement('canvas'); cv.width = C * 4; cv.height = C * 2; const g = cv.getContext('2d')!; g.lineCap = g.lineJoin = 'round'; for (const f of Object.keys(FACE) as Face[]) { g.save(); g.translate((FACE[f] % 4) * C, (FACE[f] >> 2) * C); g.beginPath(); g.rect(1, 1, C - 2, C - 2); g.clip(); g.scale(C, C); draw(g, s, f); g.restore(); }
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; e = { t, n: 0 }; cache.set(key, e);
  }
  e.n++; let done = false; return { tex: e.t, free() { if (done) return; done = true; if (--e!.n <= 0) { e!.t.dispose(); cache.delete(key); } } };
}
function draw(g: CanvasRenderingContext2D, s: FaceSpec, f: Face) {
  const ink = mix(s.brow, '#1a1016', 0.72), X = [0.31, 0.69], Y = 0.55, el = (x: number, y: number, a: number, b: number, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); };
  if (s.bot) { for (const x of X) { g.fillStyle = '#22303a'; el(x, Y, 0.1, 0.1); g.fill(); g.strokeStyle = g.fillStyle = '#7dfff0'; g.lineWidth = 0.03; if (f === 'closed' || f === 'hurt') { g.beginPath(); g.moveTo(x - 0.05, Y); g.lineTo(x + 0.05, Y); g.stroke(); } else if (f === 'happy') { g.beginPath(); g.arc(x, Y + 0.03, 0.05, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } else { el(x, Y, 0.052, f === 'half' ? 0.026 : 0.058); g.fill(); g.fillStyle = '#fff'; el(x - 0.018, Y - 0.02, 0.014, 0.014); g.fill(); } } g.strokeStyle = '#6f6757'; g.lineWidth = 0.012; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0.5 + i * 0.03, 0.8); g.lineTo(0.5 + i * 0.03, 0.85); g.stroke(); } return; }
  // 腮红
  for (const x of X) { const q = g.createRadialGradient(x + (x < 0.5 ? -0.055 : 0.055), 0.73, 0, x + (x < 0.5 ? -0.055 : 0.055), 0.73, 0.085); q.addColorStop(0, s.fem ? 'rgba(255,110,110,.42)' : 'rgba(240,110,90,.26)'); q.addColorStop(1, 'rgba(255,110,110,0)'); g.fillStyle = q; g.fillRect(x - 0.16, 0.6, 0.32, 0.26); }
  X.forEach((x, i) => {
    const o = i ? 1 : -1, line = (w: number, ...p: [number, number][]) => { g.lineWidth = w; g.beginPath(); g.moveTo(x + p[0][0] * o, p[0][1]); if (p.length === 3) g.quadraticCurveTo(x + p[1][0] * o, p[1][1], x + p[2][0] * o, p[2][1]); else for (const k of p.slice(1)) g.lineTo(x + k[0] * o, k[1]); g.stroke(); };
    g.strokeStyle = mix(s.brow, '#2a1a1a', 0.35); const bw = s.fem ? 0.017 : 0.027, up = f === 'wow' ? -0.035 : f === 'happy' ? -0.02 : 0; // 眉
    if (f === 'effort') line(bw, [-0.1, 0.4], [-0.02, 0.325], [0.1, 0.31]); else if (f === 'hurt') line(bw, [-0.09, 0.325], [0, 0.34], [0.1, 0.385]); else line(bw, [-0.09, 0.345 + up], [0.0, 0.29 + up], [0.11, 0.335 + up]);
    if (s.old) { g.strokeStyle = 'rgba(120,70,60,.35)'; line(0.007, [-0.07, 0.68], [0, 0.705], [0.07, 0.68]); }
    g.strokeStyle = ink; const lash = () => { if (s.fem) { line(0.015, [0.1, 0.545], [0.145, 0.51]); line(0.012, [0.105, 0.57], [0.15, 0.555]); } };
    if (f === 'closed') { line(0.025, [-0.1, 0.565], [0, 0.64], [0.112, 0.56]); lash(); return; }
    if (f === 'happy') { line(0.027, [-0.1, 0.6], [0, 0.46], [0.108, 0.6]); lash(); return; }
    if (f === 'hurt') { line(0.027, [0.1, 0.47], [-0.1, 0.55], [0.1, 0.63]); g.beginPath(); return; }
    const half = f === 'half' || f === 'chant', h = f === 'wow' ? 0.155 : half ? 0.08 : f === 'effort' ? 0.118 : 0.15, w = f === 'wow' ? 0.104 : 0.1, cy = Y + (half ? 0.035 : f === 'effort' ? 0.015 : 0);
    g.save(); g.beginPath(); g.moveTo(x - w * 1.08 * o * 1, cy - h * 0.25); g.bezierCurveTo(x - w * o, cy - h * 1.15, x + w * 0.9 * o, cy - h * 1.2, x + w * 1.16 * o, cy - h * 0.35); g.bezierCurveTo(x + w * 1.05 * o, cy + h * 0.8, x + w * 0.4 * o, cy + h, x, cy + h); g.bezierCurveTo(x - w * 0.6 * o, cy + h, x - w * 1.0 * o, cy + h * 0.6, x - w * 1.08 * o, cy - h * 0.25); g.closePath(); g.fillStyle = '#fffdf8'; g.fill(); g.clip();
    const ir = f === 'wow' ? 0.062 : 0.08, ih = f === 'wow' ? 0.1 : 0.138, q = g.createLinearGradient(0, Y - ih, 0, Y + ih); q.addColorStop(0, mix(s.iris, '#140c1c', 0.72)); q.addColorStop(0.5, s.iris); q.addColorStop(1, hsl(s.iris, 0.03, 0.1, 0.24)); g.fillStyle = q; el(x + 0.004 * o, Y + 0.006, ir, ih); g.fill(); g.strokeStyle = mix(s.iris, '#140c1c', 0.8); g.lineWidth = 0.009; g.stroke();
    g.fillStyle = mix(s.iris, '#0c0612', 0.88); el(x + 0.004 * o, Y, ir * 0.46, ih * 0.5); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; el(x + 0.004 * o, Y + ih * 0.62, ir * 0.55, ih * 0.22); g.fill(); g.fillStyle = 'rgba(30,14,30,.26)'; g.fillRect(x - 0.12, cy - h * 1.3, 0.24, h * 0.55);
    g.fillStyle = '#fff'; el(x - 0.026, Y - 0.054, 0.027, 0.036); g.fill(); el(x + 0.033, Y + 0.052, 0.014, 0.018); g.fill(); g.restore();
    g.strokeStyle = ink; g.lineWidth = s.fem ? 0.027 : 0.023; g.beginPath(); g.moveTo(x - w * 1.1 * o, cy - h * 0.2); g.bezierCurveTo(x - w * o, cy - h * 1.16, x + w * 0.9 * o, cy - h * 1.22, x + w * 1.2 * o, cy - h * 0.28); g.stroke(); if (s.fem) { g.lineWidth = 0.014; g.beginPath(); g.moveTo(x + w * 1.08 * o, cy - h * 0.5); g.lineTo(x + w * 1.62 * o, cy - h * 0.72); g.moveTo(x + w * 1.2 * o, cy - h * 0.26); g.lineTo(x + w * 1.6 * o, cy - h * 0.34); g.stroke(); }
    g.strokeStyle = mix(s.skin, '#5a2a30', 0.6); g.lineWidth = 0.007; g.beginPath(); g.moveTo(x + w * 0.75 * o, cy + h * 0.78); g.quadraticCurveTo(x + w * 0.2 * o, cy + h * 1.08, x - w * 0.4 * o, cy + h * 0.94); g.stroke();
  });
  // 嘴
  const lip = mix(s.skin, '#a8323c', 0.66), my = 0.85; g.strokeStyle = lip; g.lineWidth = 0.013; g.beginPath();
  if (f === 'effort' || f === 'chant' || f === 'wow') { g.fillStyle = '#7a1f2c'; el(0.5, my, f === 'effort' ? 0.045 : 0.026, f === 'effort' ? 0.03 : 0.032); g.fill(); g.fillStyle = '#ff8a8a'; el(0.5, my + 0.017, 0.02, 0.011); g.fill(); if (f === 'effort') { g.fillStyle = '#fff'; g.fillRect(0.465, my - 0.024, 0.07, 0.012); } }
  else if (f === 'happy') { g.fillStyle = '#8a2634'; g.moveTo(0.44, my - 0.015); g.quadraticCurveTo(0.5, my + 0.075, 0.56, my - 0.015); g.closePath(); g.fill(); g.fillStyle = '#ff8f8f'; el(0.5, my + 0.022, 0.024, 0.011); g.fill(); }
  else if (f === 'hurt') { g.moveTo(0.45, my + 0.01); g.quadraticCurveTo(0.475, my - 0.02, 0.5, my + 0.005); g.quadraticCurveTo(0.525, my + 0.025, 0.55, my - 0.005); g.stroke(); }
  else { g.moveTo(0.462, my - 0.004); g.quadraticCurveTo(0.5, my + 0.026, 0.538, my - 0.004); g.stroke(); }
  if (s.scar) { g.strokeStyle = 'rgba(150,60,55,.75)'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(0.72, 0.36); g.lineTo(0.78, 0.68); g.stroke(); g.lineWidth = 0.008; for (const y of [0.44, 0.52, 0.6]) { g.beginPath(); g.moveTo(0.72 + (y - 0.36) * 0.19, y + 0.012); g.lineTo(0.765 + (y - 0.36) * 0.19, y - 0.012); g.stroke(); } }
}
