// 盖在画面上的一层二维画：贴着海面的大箭头与落点圈、绕着鱼的体力光圈、松了的鱼线、速度线。点都从三维投过来，近大远小。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { RideState } from './api';

export interface PaintIn { s: RideState; cam: THREE.PerspectiveCamera; sea(x: number, z: number): number; tip: THREE.Vector3; mouth: THREE.Vector3; body: THREE.Vector3; draw: number; rdt: number; steady: boolean }
const V = new THREE.Vector3(), N = 26, GOLD = '#ffd23f', AQUA = '#35f0ff', RED = '#ff4d5e', WHITE = '#ffffff';
type P2 = [number, number, number];
export class Paint {
  private g: CanvasRenderingContext2D; private w = 1; private h = 1; private rope = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), o: new THREE.Vector3() })); private roped = false; private t = 0; private ring = 0; private arrow = 0; private lines = Array.from({ length: 46 }, (_, i) => ({ a: i * 2.399, k: (i * 0.37) % 1, v: 0.7 + ((i * 7) % 10) / 14 }));
  constructor(private cv: HTMLCanvasElement) { this.g = cv.getContext('2d')!; }
  resize(w: number, h: number, dpr: number) { this.w = w; this.h = h; const d = Math.min(dpr, 2); this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.g.setTransform(d, 0, 0, d, 0, 0); this.g.lineJoin = this.g.lineCap = 'round'; }
  /** 世界 → 屏幕；第三个数是每米多少像素，≤0 为在镜头后面 */
  at(c: THREE.PerspectiveCamera, x: number, y: number, z: number): P2 { V.set(x, y, z).applyMatrix4(c.matrixWorldInverse); const d = -V.z; if (d < 0.15) return [0, 0, -1]; const m = c.projectionMatrix.elements, f = this.h * 0.5 * m[5]!; return [this.w / 2 + ((V.x * m[0]!) / d) * this.w * 0.5, this.h / 2 - (V.y / d) * f, f / d]; }

  frame(i: PaintIn) {
    const g = this.g, { s, rdt } = i; this.t += rdt; g.clearRect(0, 0, this.w, this.h); const f = s.fish;
    if (!i.steady) this.speed(clamp((s.boat.speed - 12) / 10) * 0.7 + s.boat.surge * 0.5);
    this.shades(i); if (s.cast.k > 0 || s.phase === 'cast') this.aim(i); if (s.air) this.landing(i); if (f && (s.phase === 'fight' || s.phase === 'hook')) this.arrows(i); else this.arrow = 0;
    this.ribbon(i); if (f && (s.phase === 'fight' || s.phase === 'dizzy' || s.phase === 'hook')) this.stamina(i); else this.ring = 0;
  }
  /** 海面上的圆：一段段投下来 */
  private loop(i: PaintIn, x: number, z: number, r: number, a0 = 0, a1 = Math.PI * 2, up = 0.08) { const g = this.g; g.beginPath(); let on = false, px = 0; const n = 40; for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n), wx = x + Math.cos(a) * r, wz = z + Math.sin(a) * r, p = this.at(i.cam, wx, i.sea(wx, wz) + up, wz); if (p[2] <= 0) { on = false; continue; } if (on) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); on = true; px = p[2]; } return px; }
  /** 线：白边压深色，任何海面上都看得清 */
  private stroke(col: string, w: number, a = 1) { const g = this.g; g.globalAlpha = a * 0.45; g.strokeStyle = '#04203a'; g.lineWidth = w + 3; g.stroke(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.globalAlpha = 1; }

  private shades(i: PaintIn) { const { s } = i; if (s.phase !== 'cruise' && s.phase !== 'cast') return; s.shades.forEach((q, n) => { const on = s.cast.lock === n, r = q.r * (1 + 0.06 * Math.sin(this.t * 5)); const col = q.id === 'whaleshark' ? GOLD : on ? GOLD : WHITE; this.loop(i, q.x, q.z, r); this.stroke(on ? GOLD : col, on ? 5 : 2.5, q.k * (on ? 1 : 0.75)); const p = this.at(i.cam, q.x, i.sea(q.x, q.z) + (q.id === 'whaleshark' ? 4.2 : 2.6), q.z); if (p[2] > 0) this.pin(p[0], p[1] + Math.sin(this.t * 4 + n) * 4, on ? 15 : 11, on ? GOLD : col, q.k); }); }
  private pin(x: number, y: number, r: number, col: string, a: number) { const g = this.g; g.beginPath(); g.moveTo(x - r, y - r * 0.9); g.lineTo(x, y); g.lineTo(x + r, y - r * 0.9); this.stroke(col, r * 0.42, a); }
  private aim(i: PaintIn) { const { s, cam } = i, c = s.cast, b = s.boat, g = this.g; if (s.phase === 'cruise') { g.beginPath(); let on = false; for (let k = 0; k <= 24; k++) { const u = k / 24, x = lerp(b.x, c.x, u), z = lerp(b.z, c.z, u), p = this.at(cam, x, i.sea(x, z) + 1.4 * (1 - u) + 4 * 2.6 * u * (1 - u), z); if (p[2] <= 0) { on = false; continue; } if (on && k % 2) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); on = true; } this.stroke(c.lock >= 0 ? GOLD : WHITE, 4); this.loop(i, c.x, c.z, 1.1 + 0.15 * Math.sin(this.t * 8)); this.stroke(c.lock >= 0 ? GOLD : WHITE, 4); return; }
    const u = c.fly, x = lerp(b.x, c.x, u), z = lerp(b.z, c.z, u), p = this.at(cam, x, i.sea(x, z) + 1.6 * (1 - u) + 4 * 2.6 * u * (1 - u), z); if (p[2] > 0) { g.fillStyle = RED; g.beginPath(); g.arc(p[0], p[1], clamp(p[2] * 0.16, 3, 12), 0, 7); g.fill(); g.strokeStyle = WHITE; g.lineWidth = 2; g.stroke(); const q = this.at(cam, i.tip.x, i.tip.y, i.tip.z); if (q[2] > 0) { g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo((q[0] + p[0]) / 2, Math.min(q[1], p[1]) - 26, p[0], p[1]); this.stroke(WHITE, 1.6, 0.85); } } }
  /** 落点：外圈收拢到能接住的半径，收拢时就是落下那一刻 */
  private landing(i: PaintIn) { const { s } = i, a = s.air!, k = a.t / a.dur; if (s.phase !== 'air' || a.over) return; const near = Math.abs(a.off) < a.r, col = near ? GOLD : WHITE, q = this.loop(i, a.lx, a.lz, a.r); this.stroke(col, clamp(q * 0.09, 3, 9)); this.loop(i, a.lx, a.lz, a.r * (1 + 3.4 * (1 - k))); this.stroke(col, 3, smooth(0.1, 0.4, k)); this.loop(i, a.lx, a.lz, a.r * 0.4); this.stroke(col, 2.5, 0.7);
    if (!near && k > 0.15) { const b = s.boat, d = Math.sign(a.off), r = s.ref; this.chev(i, b.x, b.z, Math.cos(r) * d, -Math.sin(r) * d, 2.6, GOLD, 1); }
    const p = this.at(i.cam, i.body.x, i.body.y, i.body.z), l = this.at(i.cam, a.lx, i.sea(a.lx, a.lz), a.lz); if (p[2] > 0 && l[2] > 0) { const g = this.g; g.setLineDash([4, 10]); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(l[0], l[1]); g.globalAlpha = 0.5; g.strokeStyle = WHITE; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; g.setLineDash([]); } }
  /** 海面上一溜三个大箭头，从 (x,z) 朝 (dx,dz)。整块按透视投下来，像画在水上 */
  private chev(i: PaintIn, x: number, z: number, dx: number, dz: number, from: number, col: string, a: number, size = 1) {
    const g = this.g, sx = -dz, sz = dx, shape: [number, number][] = [[-0.1, 1.25], [0.75, 1.25], [1.7, 0], [0.75, -1.25], [-0.1, -1.25], [0.85, 0]];
    for (let n = 0; n < 3; n++) { const d = from + n * 1.75 * size, gl = Math.max(0, Math.sin((this.t * 2.4 - n * 0.3) * Math.PI)), y = i.sea(x + dx * d, z + dz * d) + 0.12; let ok = true; g.beginPath(); for (const [u, w] of shape) { const p = this.at(i.cam, x + dx * (d + u * size) + sx * w * size, y, z + dz * (d + u * size) + sz * w * size); if (p[2] <= 0) { ok = false; break; } g.lineTo(p[0], p[1]); } if (!ok) continue; g.closePath(); g.globalAlpha = a * 0.5; g.strokeStyle = '#04203a'; g.lineWidth = 5; g.stroke(); g.globalAlpha = a * (0.5 + 0.5 * gl); g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
  }
  private arrows(i: PaintIn) {
    const { s } = i, f = s.fish!, b = s.boat, r = s.ref, rx = Math.cos(r), rz = -Math.sin(r), live = f.phase === 'tell' || f.phase === 'go'; this.arrow = damp(this.arrow, live && f.act !== 'swim' ? 1 : 0, 14, i.rdt); if (this.arrow < 0.03) return; const a = this.arrow;
    if (f.act === 'cut') { const d = -f.side, ok = b.lean * d > 0.4; this.chev(i, b.x, b.z, rx * d, rz * d, 1.9, ok ? AQUA : GOLD, a, 1.15); }
    else if (f.act === 'charge') for (const d of [-1, 1]) this.chev(i, b.x, b.z, rx * d, rz * d, 1.9, GOLD, a, 1.1);
    else if (f.act === 'run') { for (const d of [-1, 1]) { const g = this.g; g.beginPath(); let on = false; for (let k = 0; k <= 12; k++) { const u = k / 12, x = lerp(b.x, f.x, u) + rx * d * 1.7, z = lerp(b.z, f.z, u) + rz * d * 1.7, p = this.at(i.cam, x, i.sea(x, z) + 0.1, z); if (p[2] <= 0) { on = false; continue; } if (on) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); on = true; } this.stroke(AQUA, 5, a * (0.4 + 0.6 * f.k)); } this.chev(i, b.x, b.z, -Math.sin(r), -Math.cos(r), 2.6, AQUA, a * 0.9, 0.9); }
    else if (f.act === 'dive') { const p = this.at(i.cam, f.x, i.sea(f.x, f.z), f.z); if (p[2] > 0) for (let n = 0; n < 3; n++) { const y = p[1] - 26 - n * 20 - ((this.t * 40) % 20), w = 20; this.g.beginPath(); this.g.moveTo(p[0] - w, y + 13); this.g.lineTo(p[0], y); this.g.lineTo(p[0] + w, y + 13); this.stroke(GOLD, 7, a * (1 - n * 0.22)); } }
  }
  /** 体力：绕着鱼的一圈光。线热用外圈的红，闪光时整圈炸亮 */
  private stamina(i: PaintIn) {
    const { s } = i, f = s.fish!, g = this.g, p = this.at(i.cam, i.body.x, i.body.y, i.body.z); if (p[2] <= 0) return; this.ring = damp(this.ring, 1, 6, i.rdt); const r = clamp(p[2] * i.draw * 0.62, 40, this.h * 0.24) * (1.5 - 0.5 * this.ring), a0 = -Math.PI / 2, x = p[0], y = p[1], fl = f.flash;
    if (s.phase === 'dizzy') { const c = s.charge; g.beginPath(); g.arc(x, y, r, 0, 7); this.stroke('rgba(255,255,255,.35)', 6); g.beginPath(); g.arc(x, y, r, a0, a0 + Math.PI * 2 * Math.max(0.001, c)); this.stroke(c >= 1 ? WHITE : GOLD, c >= 1 ? 13 : 9); for (let n = 0; n < 3; n++) { const a = this.t * 4 + (n * Math.PI * 2) / 3; this.star(x + Math.cos(a) * r * 0.55, y - r * 0.55 + Math.sin(a) * r * 0.16, 9, GOLD); } if (c >= 1) { g.globalAlpha = 0.5 + 0.5 * Math.sin(this.t * 18); g.beginPath(); g.arc(x, y, r * 1.18, 0, 7); g.strokeStyle = WHITE; g.lineWidth = 4; g.stroke(); g.globalAlpha = 1; } return; }
    g.beginPath(); g.arc(x, y, r, 0, 7); g.globalAlpha = 0.28; g.strokeStyle = '#04203a'; g.lineWidth = 7; g.stroke(); g.globalAlpha = 1; g.beginPath(); g.arc(x, y, r, a0, a0 + Math.PI * 2 * f.stamina); this.stroke(f.stamina < 0.3 ? GOLD : AQUA, 5);
    if (f.act !== 'swim' && f.phase === 'go' && f.k > 0) { g.beginPath(); g.arc(x, y, r + 10, a0, a0 + Math.PI * 2 * f.k); this.stroke(GOLD, 5); }
    if (fl > 0) { const k = 1 + (1 - fl) * 0.35; g.globalAlpha = fl; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.strokeStyle = WHITE; g.lineWidth = 10; g.stroke(); g.globalAlpha = 1; for (let n = 0; n < 4; n++) { const a = this.t * 3 + (n * Math.PI) / 2; this.star(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, 12 * fl + 4, WHITE); } }
    if (f.daze > 0) for (let n = 0; n < 3; n++) { const a = this.t * 5 + (n * Math.PI * 2) / 3; this.star(x + Math.cos(a) * r * 0.5, y - r * 0.6 + Math.sin(a) * r * 0.14, 8, GOLD); }
  }
  private star(x: number, y: number, r: number, col: string) { const g = this.g; g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, q = k & 1 ? r * 0.36 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = '#04203a'; g.globalAlpha = 0.4; g.lineWidth = 3; g.strokeStyle = '#04203a'; g.stroke(); g.globalAlpha = 1; g.fillStyle = col; g.fill(); }
  /** 松着的线：一条有重量的飘带，鱼在天上时在空中画弧，脱钩后自己卷回竿尖 */
  private ribbon(i: PaintIn) {
    const { s, tip, mouth } = i, m = s.line.mode; if (m !== 'loose' && m !== 'reel') { this.roped = false; return; } const R = this.rope, dt = Math.min(i.rdt, 0.05) * (0.35 + 0.65 * s.slow);
    if (!this.roped) { this.roped = true; R.forEach((q, n) => { const u = n / (N - 1); q.p.lerpVectors(tip, mouth, u); q.p.y += Math.sin(u * Math.PI) * 0.5; q.o.copy(q.p); q.o.y -= Math.sin(u * Math.PI * 3) * 0.16; }); }
    const free = m === 'reel', len = (tip.distanceTo(free ? R[N - 1]!.p : mouth) * (free ? 0.6 : 1.12) + (free ? 0 : 1.2)) * (free ? Math.max(0.02, 1 - s.line.k) : 1), seg = len / (N - 1);
    for (const q of R) { const vx = q.p.x - q.o.x, vy = q.p.y - q.o.y, vz = q.p.z - q.o.z, k = 0.985; q.o.copy(q.p); q.p.x += vx * k; q.p.y += vy * k - 5 * dt * dt; q.p.z += vz * k; }
    for (let it = 0; it < 14; it++) { R[0]!.p.copy(tip); if (!free) R[N - 1]!.p.copy(mouth); for (let n = 0; n < N - 1; n++) { const a = R[n]!.p, b = R[n + 1]!.p; V.subVectors(b, a); const d = V.length() || 1e-6, e = (d - seg) / d; if (e < 0 && !free) continue; V.multiplyScalar(e * 0.5); if (n > 0) a.add(V); if (n < N - 2 || free) b.sub(V); } }
    const g = this.g, pts = R.map((q) => this.at(i.cam, q.p.x, q.p.y, q.p.z)); for (const [col, w, al] of [['#04203a', 3.2, 0.35], ['#dff8ff', 1.1, 1]] as const) for (let n = 0; n < N - 1; n++) { const a = pts[n]!, b = pts[n + 1]!; if (a[2] <= 0 || b[2] <= 0) continue; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.globalAlpha = al * (free ? 1 - s.line.k * 0.6 : 1); g.strokeStyle = col; g.lineWidth = clamp(a[2] * 0.022, 0.8, 3.4) + w; g.stroke(); } g.globalAlpha = 1;
    const e = pts[N - 1]!; if (free && e[2] > 0) this.star(e[0], e[1], 7, GOLD);
  }
  /** 边上的速度线 */
  private speed(k: number) { if (k < 0.05) return; const g = this.g, cx = this.w / 2, cy = this.h * 0.45, R = Math.hypot(this.w, this.h) * 0.5; g.strokeStyle = WHITE; for (const l of this.lines) { const u = (l.k + this.t * l.v * 1.8) % 1, r0 = R * lerp(0.78, 1.1, u), L = R * 0.13 * k; g.globalAlpha = 0.34 * clamp(k) * Math.sin(u * Math.PI); g.lineWidth = 2; g.beginPath(); const c = Math.cos(l.a), s = Math.sin(l.a); g.moveTo(cx + c * r0, cy + s * r0); g.lineTo(cx + c * (r0 + L), cy + s * (r0 + L)); g.stroke(); } g.globalAlpha = 1; }
}
