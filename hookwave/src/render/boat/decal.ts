// 尾板彩绘：画布上画一只鹢鸟（传说能镇水怪），再贴到船尾曲面上。
import * as THREE from 'three';
import { patchMaterial } from '../shared';
import type { ShipModel } from './ships';

function paintYi(c: CanvasRenderingContext2D, W: number, H: number) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#7d2a1c'); g.addColorStop(0.62, '#8f3b22'); g.addColorStop(1, '#4a1a14'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const cloud = (x: number, y: number, s: number) => { c.strokeStyle = '#d9b36a'; c.lineWidth = s * 0.12; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + i * s * 0.8, y - (i === 1 ? s * 0.35 : 0), s * 0.5, Math.PI * 0.8, Math.PI * 2.4); c.stroke(); } };
  for (const [x, y, s] of [[90, 90, 46], [W - 230, 80, 50], [70, 300, 34], [W - 150, 290, 34]] as const) cloud(x, y, s);
  for (let r = 0; r < 4; r++) for (let i = -1; i < 14; i++) { const x = i * 84 + (r % 2) * 42, y = H - 118 + r * 40; for (const [k, col] of [[42, '#e8dfc6'], [35, '#1f5a5e'], [24, '#e8dfc6'], [18, '#123c44']] as const) { c.fillStyle = col; c.beginPath(); c.arc(x, y, k, Math.PI, 0); c.fill(); } }
  c.save(); c.translate(W / 2, H * 0.47); c.scale(1.12, 1.12);
  const fe = (n: number, a0: number, a1: number, L: number, w: number, cols: string[], ox: number, oy: number) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / (n - 1); c.save(); c.translate(ox, oy); c.rotate(a); c.fillStyle = cols[i % cols.length]!; c.beginPath(); c.moveTo(0, -w * 0.3); c.quadraticCurveTo(L * 0.6, -w, L * (1 - 0.1 * Math.abs(i / n - 0.4)), 0); c.quadraticCurveTo(L * 0.6, w, 0, w * 0.3); c.fill(); c.strokeStyle = '#1b1512'; c.lineWidth = 2.5; c.stroke(); c.beginPath(); c.moveTo(L * 0.2, 0); c.lineTo(L * 0.92, 0); c.stroke(); c.restore(); } };
  fe(7, Math.PI * 0.36, Math.PI * 0.64, 175, 20, ['#e9e1cc', '#c23a22'], 0, 50); // 尾
  for (const s of [-1, 1]) { c.save(); c.scale(s, 1); fe(8, -0.95, 0.42, 300, 25, ['#efe8d6', '#efe8d6', '#d7cbb0'], 40, 0); fe(6, -0.8, 0.35, 190, 21, ['#2c7a78', '#1f5a5e'], 40, 0); fe(5, -0.6, 0.3, 110, 18, ['#d9b36a'], 38, 0); c.restore(); }
  c.fillStyle = '#efe8d6'; c.strokeStyle = '#1b1512'; c.lineWidth = 5; c.beginPath(); c.moveTo(-62, -10); c.bezierCurveTo(-70, 70, -34, 118, 0, 122); c.bezierCurveTo(34, 118, 70, 70, 62, -10); c.bezierCurveTo(46, -60, 26, -80, 22, -128); c.bezierCurveTo(20, -176, -20, -176, -22, -128); c.bezierCurveTo(-26, -80, -46, -60, -62, -10); c.fill(); c.stroke();
  c.strokeStyle = '#8a7c63'; c.lineWidth = 2.5; for (let r = 0; r < 5; r++) for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(i * 21 + (r % 2 ? 10 : 0), 4 + r * 20, 11, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  c.fillStyle = '#c23a22'; c.beginPath(); c.moveTo(-9, -142); c.quadraticCurveTo(0, -80, 9, -142); c.fill(); c.fillStyle = '#d9a640'; c.beginPath(); c.moveTo(-10, -146); c.lineTo(0, -108); c.lineTo(10, -146); c.closePath(); c.fill(); c.stroke();
  for (const s of [-1, 1]) { c.fillStyle = '#1b1512'; c.beginPath(); c.arc(s * 12, -151, 7, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 13, -153, 2.4, 0, 7); c.fill(); } fe(5, -Math.PI * 0.72, -Math.PI * 0.28, 62, 9, ['#c23a22', '#d9b36a'], 0, -160); c.restore();
  c.globalCompositeOperation = 'destination-out'; let q = 9; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 520; i++) { c.globalAlpha = 0.25 + rn() * 0.6; c.beginPath(); c.ellipse(rn() * W, rn() * H, 1 + rn() * 9, 0.6 + rn() * 2.2, rn() * 0.3, 0, 7); c.fill(); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; // 风化剥落
}
/** 贴合尾板的彩绘网格 */
export function sternDecal(s: ShipModel): THREE.Mesh | null {
  if (!s.stern) return null; const W = 1024, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H; paintYi(cv.getContext('2d')!, W, H);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const { s0, s1 } = s.stern, nu = 12, nv = 8, p: number[] = [], uv: number[] = [], ix: number[] = [], y0 = s.hull.P(1, s0)[1], y1 = s.hull.P(1, s1)[1];
  for (let j = 0; j <= nv; j++) { const q = s.hull.P(1, s0 + ((s1 - s0) * j) / nv); for (let i = 0; i <= nu; i++) { const u = i / nu, x = q[0] * 0.95; p.push(x * (u * 2 - 1), q[1], q[2] + 0.018); uv.push(0.5 + (u - 0.5) * (x / (s.hull.h.beam(1) * 0.95)), (q[1] - y0) / (y1 - y0)); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = patchMaterial(new THREE.MeshStandardMaterial({ map: tx, color: 0xb0a89c, roughness: 0.62, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}
