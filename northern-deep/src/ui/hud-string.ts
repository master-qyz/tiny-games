// 弦：界面的中心。一条真的在解波动方程的线 —— 顿它会有波从手边跑到鱼那头，鱼挣扎时波从另一头传回来。
// 弦本身就是血条（两端起毛、断丝，完好的一段往中间缩），弦下是测潮尺（松柔正满崩），弦上的珠子是此刻的张力。
import type { Note, Zone } from '../sim/fight/api';
import { clamp, damp, lerp, smooth } from '../core/math';
import { BRUSH, C, KAI, NOTES, NOTE_COL, ZONE, fit, inkText } from './theme';
import { iconPath } from './icons';
import type { Layout } from './touch';

export interface StringIn {
  tension: number; lo: number; hi: number; zone: Zone; hp: number; hpMax: number; vib: number; hook: number; out: number; reel: number;
  heat: number; ice: number; shock: number; target?: number; tol?: number; hold?: number; hint?: { ch: string; name: string; p: number } | null; charge?: number;
  /** 应对保护期：珠子外加一圈护光 */ safe?: boolean;
}
export type StringMode = 'fight' | 'power' | 'idle';
const N = 97, TMAX = 1.28, HALF = 'rgba(9,16,19,';
interface Hair { u: number; a: number; l: number; c: number } interface Spark { x: number; y: number; vx: number; vy: number; t: number; d: number; c: string }
export class StringView {
  readonly canvas = document.createElement('canvas'); private g!: CanvasRenderingContext2D; private w = 0; private h = 0; private k = 1; private y0 = 0; top = 0; private L!: Layout;
  mode: StringMode = 'fight'; power = 0; calm = false; shapes = false;
  private y = new Float32Array(N); private v = new Float32Array(N); private T = 0; private hpS = 1; private lag = 1; private lagT = 0; private env = 0; private t = 0; private phase = 0; private trail: number[] = []; private snapT = -1; private flash = 0; private flashC = '#fff'; private labels = new Float32Array(5); private hookS = 0;
  private hairs: Hair[] = []; private sparks: Spark[] = []; private notes: { n: Note; t: number }[] = []; private pops: { x: number; t: number; c: string; s: string }[] = [];
  constructor() { let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 90; i++) this.hairs.push({ u: r(), a: (r() - 0.5) * 1.5 + (r() < 0.5 ? 0 : Math.PI), l: 7 + r() * r() * 22, c: (r() - 0.5) * 11 }); this.canvas.className = 'str'; }
  place(L: Layout, w: number, H: number, dpr: number) { this.L = L; this.k = L.k; this.w = w; this.top = Math.floor(L.str.y - 104 * L.k); this.h = Math.min(H - this.top, 166 * L.k); this.y0 = L.str.y - this.top; this.g = fit(this.canvas, w, this.h, dpr); this.canvas.style.top = `${this.top}px`; }
  reset() { this.snapT = -1; this.lag = this.hpS = 1; this.sparks.length = this.notes.length = this.pops.length = 0; this.y.fill(0); this.v.fill(0); this.T = 0.2; }
  /** 刻度位置：张力 → 屏幕 x */
  x(T: number) { const s = this.L.str; return lerp(s.x0, s.x1, clamp(T, 0, TMAX) / TMAX); }
  /** 拨一下：把弦拉开 amp 像素再放手，波自己往两头跑。u 为整根弦上的位置 0..1（按屏宽） */
  pluck(u: number, amp: number) { const c = u * (N - 1), wd = 7; for (let i = 1; i < N - 1; i++) { const d = Math.abs(i - c); if (d < wd) this.y[i] = clamp(this.y[i]! + amp * (0.5 + 0.5 * Math.cos((d / wd) * Math.PI)), -17, 17); } }
  strike(power = 1, hit = true) { this.pluck(this.L.str.x0 / this.w + 0.02, -15 * power); this.flashOf(hit ? C.gold : C.paper, hit ? 0.6 : 0.25); }
  hurt(x: number) { this.lagT = 0.5; this.pluck(0.3 + Math.random() * 0.4, 9 + x * 0.35); this.flashOf(C.hot, 0.9); for (let i = 0; i < Math.min(16, 4 + x * 0.6); i++) this.spark(this.w * (0.25 + Math.random() * 0.5), C.paper, 1); }
  heal() { this.flashOf(C.wave, 0.6); }
  snap() { this.snapT = 0; for (let i = 0; i < 26; i++) this.spark(this.w * 0.55, i % 3 ? C.paper : C.hot, 1.8); }
  flashOf(c: string, a: number) { this.flash = Math.max(this.flash, a); this.flashC = c; }
  note(n: Note) { this.notes.push({ n, t: 0 }); if (this.notes.length > 6) this.notes.shift(); this.pluck(this.noteX(n) / this.w, n === 3 ? -10 : -6); }
  /** 弦韧的增减，写在数字右边 */
  hpPop(v: number) { this.hpD = { s: `${v > 0 ? '+' : ''}${Math.round(v)}`, c: v > 0 ? C.wave : C.hot, t: 0 }; } private hpD: { s: string; c: string; t: number } | null = null;
  pop(s: string, c: string, T?: number) { this.pops.push({ x: this.x(T ?? this.T), t: 0, c, s }); }
  noteX(n: number) { const s = this.L.str; return lerp(s.x0, s.x1, 0.27 + n * 0.14); }
  private spark(x: number, c: string, p = 1) { if (this.sparks.length < 80 && !this.calm) this.sparks.push({ x, y: this.at(x), vx: (Math.random() - 0.5) * 220 * p * this.k, vy: (-60 - Math.random() * 170) * p * this.k, t: 0, d: 0.3 + Math.random() * 0.35, c }); }
  /** 弦在屏幕 x 处的画布内高度 */
  at(x: number) { const f = clamp((x + 30) / (this.w + 60)) * (N - 1), i = Math.min(N - 2, Math.floor(f)); return this.y0 + this.sag(x) + lerp(this.y[i]!, this.y[i + 1]!, f - i) * this.k; }
  private sag(x: number) { const u = clamp(x / this.w); if (this.mode === 'power') { const c = 0.5, d = u < c ? u / c : (1 - u) / (1 - c); return d * this.power * 40 * this.k; } return Math.sin(u * Math.PI) * 9 * this.k * (1 - smooth(0.02, 0.34, this.T)); }
  private sim(dt: number, i: StringIn) {
    const y = this.y, v = this.v, T = this.T, r = lerp(0.14, 0.92, smooth(0, 1, T)), n = Math.min(14, Math.max(1, Math.round(dt * 300))), kd = Math.exp((-3.4 - T * 2.4) * dt / n), sub = 1 / 60;
    for (let s = 0; s < n; s++) {
      this.phase += (0.5 + T * 0.9) * 0.62; const drive = this.calm ? 0 : i.vib * (1 - T * 0.35) * 5.2 * (Math.sin(this.phase) + 0.6 * Math.sin(this.phase * 1.73 + 1)); y[N - 2] = y[N - 2]! * 0.6 + drive * 0.4;
      for (let j = 1; j < N - 1; j++) v[j] = (v[j]! + r * (y[j - 1]! - 2 * y[j]! + y[j + 1]!) * 60) * kd; for (let j = 1; j < N - 1; j++) y[j] = clamp(y[j]! + v[j]! * sub, -17, 17);
    }
  }
  private trace(a: number, b: number, k = 1, off = 0, up = 0) { // 过相邻点的中点走二次曲线：节点再疏也看不出折
    const g = this.g, st = (this.w + 60) / (N - 1); g.beginPath(); let ox = 0, oy = 0, first = true; for (let i = 0; i < N; i++) { const x = -30 + i * st; if (x < a - st || x > b + st) continue; const px = clamp(x, a, b), py = px === x ? this.y0 + this.sag(x) + this.y[i]! * this.k * k + up + off * Math.sin((x / this.w) * Math.PI) : this.at(px) + up; if (first) { g.moveTo(px, py); first = false; } else g.quadraticCurveTo(ox, oy, (ox + px) / 2, (oy + py) / 2); ox = px; oy = py; } if (!first) g.lineTo(ox, oy);
  }
  draw(i: StringIn, dt: number) {
    const { g, w, h, k, L } = this; if (!g) return; this.t += dt; this.T = damp(this.T, i.tension, 20, dt); const T = this.T; if (this.snapT < 0) this.sim(dt, i); g.clearRect(0, 0, w, h);
    const hp = clamp(i.hp / Math.max(1, i.hpMax)); this.hpS = damp(this.hpS, hp, 14, dt); if ((this.lagT -= dt) <= 0) this.lag = damp(this.lag, hp, 5, dt); this.lag = Math.max(this.lag, this.hpS); this.flash = Math.max(0, this.flash - dt * 3.2); this.env = damp(this.env, i.vib, 10, dt); this.hookS = damp(this.hookS, i.hook, 10, dt);
    const z = ZONE[i.zone], fight = this.mode === 'fight', hot = fight && (i.zone === 'red' || i.zone === 'over'), over = fight && i.zone === 'over', col = fight ? z.col : C.paper, cx = (L.str.x0 + L.str.x1) / 2, half = (L.str.x1 - L.str.x0) / 2 + 26 * k, th = (fight ? lerp(5.2, 3.1, smooth(0.05, 1.05, T)) : 3.6) * k;
    if (this.snapT >= 0) { this.snapT += dt; this.drawSnap(th); this.drawSparks(dt); return; }
    if (fight) this.ruler(i, dt);
    // 弦身：墨影、光、虚影、残弦、完好段
    this.trace(-30, w + 30); g.lineWidth = th + 5 * k; g.strokeStyle = HALF + '.42)'; g.stroke();
    const glow = i.zone === 'sweet' ? 0.42 : i.zone === 'red' ? 0.6 : over ? 0.95 : 0.1; if (fight || this.flash > 0) { g.strokeStyle = this.flash > 0.05 ? this.flashC : over ? C.hot : col; const wide = (over ? 26 : 18) * k + this.flash * 12 * k; if (this.hpS < 0.995) this.trace(cx - half * this.hpS, cx + half * this.hpS); for (const q of [1, 0.78, 0.56, 0.36, 0.18]) { g.lineWidth = th + wide * q; g.globalAlpha = (glow + this.flash * 0.55) * (0.32 - q * 0.17); g.stroke(); } g.globalAlpha = 1; }
    if (this.env > 0.06 && !this.calm) { g.strokeStyle = col; g.lineWidth = th * 0.5; const a = this.env * 9 * k * (1 - T * 0.4); for (const s of [-1, -0.5, 0.5, 1]) { this.trace(0, w, 1, a * s); g.globalAlpha = 0.24 * Math.min(1, this.env * 2); g.stroke(); } g.globalAlpha = 1; }
    const a0 = cx - half * this.hpS, a1 = cx + half * this.hpS, worn = fight && this.hpS < 0.995;
    if (worn) { this.trace(-30, w + 30); g.lineWidth = Math.max(1.1, th * 0.36); g.strokeStyle = col; g.globalAlpha = 0.72; g.stroke(); g.globalAlpha = 1; if (this.lag > this.hpS + 0.004) { g.strokeStyle = C.hot; g.lineWidth = th * 0.9; for (const s of [-1, 1]) { const p = cx + s * half * this.hpS, q = cx + s * half * this.lag; this.trace(Math.min(p, q), Math.max(p, q)); g.stroke(); } } }
    const A = worn ? a0 : -30, B = worn ? a1 : w + 30; this.trace(A, B); g.lineWidth = th; g.strokeStyle = col; g.stroke();
    // 捻纹：三股绞成的线，斜纹随出线量平移，收放时能看见线在走；上缘一道亮边
    { const gap = 6.4 * k, sl = th * 0.62, o = (((i.out * 26 * k) % gap) + gap) % gap; g.beginPath(); for (let x = Math.ceil(A / gap) * gap - o; x < B; x += gap) { if (x < A + 2 || x < -4 || x > w + 4) continue; const y = this.at(x); g.moveTo(x - sl, y + th * 0.4); g.lineTo(x + sl, y - th * 0.4); } g.lineWidth = Math.max(1, 1.25 * k); g.strokeStyle = hot ? 'rgba(110,20,6,.62)' : HALF + '.5)'; g.stroke(); this.trace(A, B, 1, 0, -th * 0.27); g.lineWidth = Math.max(0.8, th * 0.2); g.strokeStyle = 'rgba(255,255,255,.62)'; g.stroke(); }
    if (worn) this.fray(cx, half, A, B, th, col); if (i.heat > 0.02 || i.ice > 0.02 || i.shock > 0.02) this.weather(i, th);
    if (fight) this.bead(i, col, over); else if (this.mode === 'power') { const x = w / 2, y = this.at(x); g.beginPath(); g.arc(x, y, 8 * k, 0, 7); g.fillStyle = this.power > 0.96 ? C.gold : C.paper; g.fill(); g.lineWidth = 2.6 * k; g.strokeStyle = HALF + '.8)'; g.stroke(); }
    this.drawNotes(dt); if (hot && !this.calm && Math.random() < dt * (over ? 60 : 14 * clamp((T - i.hi) * 6))) this.spark(this.x(T) + (Math.random() - 0.5) * 60 * k, Math.random() < 0.5 ? C.gold : '#ffd9b0', over ? 1.2 : 0.7); this.drawSparks(dt);
  }
  /** 弦下的测潮尺 */
  private ruler(i: StringIn, dt: number) {
    const { g, k, L } = this, y = this.y0 + 19 * k, b = [0, 0.15, i.lo, i.hi, 1, TMAX], Z: Zone[] = ['slack', 'loose', 'sweet', 'red', 'over'], cur = Z.indexOf(i.zone), small = L.str.x1 - L.str.x0 < 360 * k; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'butt';
    for (let j = 0; j < 5; j++) {
      const x0 = this.x(b[j]!) + 1.2 * k, x1 = this.x(b[j + 1]!) - 1.2 * k, id = Z[j]!, on = j === cur, c = id === 'over' ? C.hot : ZONE[id].col; this.labels[j] = damp(this.labels[j]!, on ? 1 : 0, 16, dt); const a = this.labels[j]!, ht = (id === 'sweet' ? 5 : 3.4) * k + a * 2.6 * k;
      g.fillStyle = HALF + '.55)'; g.fillRect(x0 - 1.4 * k, y - ht / 2 - 1.6 * k, x1 - x0 + 2.8 * k, ht + 3.2 * k); g.fillStyle = c; g.globalAlpha = 0.5 + 0.5 * a; g.fillRect(x0, y - ht / 2, x1 - x0, ht); g.globalAlpha = 1;
      // 满、崩的斜纹：不靠颜色也分得出（色弱形状开启时加粗）
      if (j >= 3) { g.save(); g.beginPath(); g.rect(x0, y - ht / 2, x1 - x0, ht); g.clip(); g.strokeStyle = HALF + (this.shapes ? '.85)' : '.5)'); g.lineWidth = (j === 4 ? 2.2 : 1.3) * k; g.beginPath(); for (let x = x0 - 8; x < x1 + 8; x += (j === 4 ? 5 : 8) * k) { g.moveTo(x, y + 8 * k); g.lineTo(x + 9 * k, y - 8 * k); } g.stroke(); g.restore(); }
      if (!small || j !== 0 || on) { g.font = `${Math.round((13 + a * 5) * Math.max(1, k * 0.96))}px ${KAI}`; inkText(g, ZONE[id].ch, (x0 + x1) / 2, y + 17 * k + a * 1.5 * k, on ? c : 'rgba(241,241,234,.82)', 3.4 * k, on ? 0.8 : 0.6); }
    }
    g.strokeStyle = 'rgba(241,241,234,.55)'; g.lineWidth = 1; g.beginPath(); for (let q = 0; q <= 12; q++) { const x = this.x(q / 10); g.moveTo(x, y + 5.5 * k); g.lineTo(x, y + (q % 5 ? 7.500 : 9.500) * k); } g.stroke(); g.lineCap = 'round';
    if (i.target !== undefined) {
      const tol = i.tol ?? 0.08, x = this.x(i.target), xa = this.x(i.target - tol), xb = this.x(i.target + tol), ok = Math.abs(i.tension - i.target) <= tol; g.fillStyle = HALF + '.7)'; g.fillRect(xa - 2 * k, y - 6 * k, xb - xa + 4 * k, 12 * k); g.fillStyle = C.gold; g.globalAlpha = ok ? 1 : 0.72; g.fillRect(xa, y - 4 * k, xb - xa, 8 * k); g.globalAlpha = 1;
      const ys = this.at(x), r = (17 + (ok ? 0 : 3 * Math.sin(this.t * 9))) * k; g.beginPath(); g.arc(x, ys, r, 0, 7); g.lineWidth = 6.500 * k; g.strokeStyle = HALF + '.6)'; g.stroke(); g.lineWidth = 2.400 * k; g.strokeStyle = C.gold; g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1; if (i.hold) { g.beginPath(); g.arc(x, ys, r, -Math.PI / 2, -Math.PI / 2 + clamp(i.hold) * Math.PI * 2); g.lineWidth = 5 * k; g.strokeStyle = C.gold; g.stroke(); }
    }
    // 左上：弦韧；右上：钩与下一招
    const low = this.hpS < 0.34, py = this.y0 - 27 * k, xl = L.str.tx - 6 * k; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `${Math.round(13 * Math.max(1, k * 0.96))}px ${KAI}`; inkText(g, '弦韧', xl, py, C.paper, 3.200 * k); const lw = g.measureText('弦韧').width; g.font = `${Math.round(24 * k)}px ${KAI}`; const ht = String(Math.max(0, Math.ceil(i.hp))); inkText(g, ht, xl + lw + 7 * k, py, low ? (Math.sin(this.t * 10) > -0.3 ? C.hot : C.paper) : C.paper, 4 * k, 0.75);
    const D = this.hpD; if (D) { D.t += dt * 1.1; if (D.t >= 1) this.hpD = null; else { const x = xl + lw + 15 * k + g.measureText(ht).width, z = 1 + 0.5 * Math.max(0, 1 - D.t * 7); g.globalAlpha = Math.min(1, (1 - D.t) * 3); g.font = `${Math.round(19 * k * z)}px ${KAI}`; inkText(g, D.s, x, py, D.c, 4 * k, 0.8); g.globalAlpha = 1; } }
    this.hookAndHint(i, py);
  }
  private hookAndHint(i: StringIn, py: number) {
    const { g, k, L } = this, hx = L.str.hx - 15 * k, hy = py - 7 * k, s = this.hookS / 100, r = 16 * k, bad = s > 0.55; g.save(); g.translate(hx, hy); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = HALF + '.5)'; g.fill(); g.lineWidth = 3 * k; g.strokeStyle = 'rgba(241,241,234,.24)'; g.stroke(); if (s > 0.005) { g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + s * Math.PI * 2); g.strokeStyle = bad ? C.hot : C.gold; g.stroke(); }
    g.rotate(-s * 0.9 + (bad && !this.calm ? Math.sin(this.t * 34) * 0.07 : 0)); g.scale(k * 0.86, k * 0.86); g.translate(-11, -11.500); g.lineWidth = 2; g.strokeStyle = bad ? C.hot : C.paper; g.stroke(iconPath('hook')); g.restore();
    g.textAlign = 'right'; g.font = `${Math.round(13 * Math.max(1, k * 0.96))}px ${KAI}`; let x = hx - r - 8 * k; if (s > 0.12) { const t = bad ? '快脱钩了' : '脱钩'; inkText(g, t, x, py - 2 * k, bad ? C.hot : C.gold, 3.400 * k); x -= g.measureText(t).width + 12 * k; }
    const q = i.hint; if (q && q.p > 0.05 && !(s > 0.12 && L.str.x1 - L.str.x0 < 420 * k)) { const a = 0.55 + 0.45 * clamp(q.p * 1.4), cr = 13.500 * k; g.globalAlpha = a; g.beginPath(); g.arc(x - cr, hy, cr, 0, 7); g.fillStyle = C.paper; g.fill(); g.beginPath(); g.arc(x - cr, hy, cr + 2.500 * k, -Math.PI / 2, -Math.PI / 2 + q.p * Math.PI * 2); g.lineWidth = 2.200 * k; g.strokeStyle = C.paper; g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${Math.round(20 * k)}px ${BRUSH}`; g.fillStyle = C.ink; g.fillText(q.ch, x - cr, hy + 1 * k); g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.font = `${Math.round(13 * Math.max(1, k * 0.96))}px ${KAI}`; inkText(g, `要出${q.name}`, x - cr * 2 - 8 * k, py - 2 * k, C.paper, 3.200 * k); g.globalAlpha = 1; }
  }
  private bead(i: StringIn, col: string, over: boolean) {
    const { g, k } = this, x = this.x(this.T) + (over && !this.calm ? (Math.random() - 0.5) * 4 * k : 0), y = this.at(x), ry = this.y0 + 19 * k; this.trail.push(x); if (this.trail.length > 9) this.trail.shift(); const o = this.trail[0]!;
    if (Math.abs(o - x) > 3) { g.beginPath(); g.moveTo(o, ry); g.lineTo(x, ry); g.lineWidth = 7 * k; g.strokeStyle = col; g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1; }
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, ry + 4 * k); g.lineWidth = 5 * k; g.strokeStyle = HALF + '.7)'; g.stroke(); g.lineWidth = 2.200 * k; g.strokeStyle = C.paper; g.stroke(); g.beginPath(); g.moveTo(x, ry - 3.500 * k); g.lineTo(x + 5.500 * k, ry + 6.500 * k); g.lineTo(x - 5.500 * k, ry + 6.500 * k); g.closePath(); g.fillStyle = C.paper; g.lineWidth = 2.400 * k; g.strokeStyle = HALF + '.8)'; g.stroke(); g.fill();
    if (i.safe) { g.beginPath(); g.arc(x, y, 13 * k, 0, 7); g.lineWidth = 2 * k; g.strokeStyle = C.wave; g.globalAlpha = 0.85; g.stroke(); g.globalAlpha = 1; } g.beginPath(); g.arc(x, y, 7.600 * k, 0, 7); g.lineWidth = 3.400 * k; g.strokeStyle = HALF + '.85)'; g.stroke(); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(x - 2.200 * k, y - 2.400 * k, 2.200 * k, 0, 7); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
  }
  /** 起毛与断丝：离两端越近毛越密，完好段的断口处各翘一绺 */
  private fray(cx: number, half: number, A: number, B: number, th: number, col: string) {
    const { g, k } = this; g.beginPath(); for (const e of this.hairs) { const x = cx + (e.u * 2 - 1) * half, d = Math.abs(e.u * 2 - 1); if (d < this.hpS - 0.05) continue; const y = this.at(x), l = e.l * k * (0.5 + 0.6 * clamp((d - this.hpS + 0.05) * 6)), dx = Math.cos(e.a) * l, dy = Math.sin(e.a) * l * 0.8; g.moveTo(x, y); g.quadraticCurveTo(x + dx * 0.5 + e.c * 0.4, y + dy * 0.5 - e.c * 0.3, x + dx, y + dy); }
    g.lineWidth = 2.800; g.strokeStyle = HALF + '.4)'; g.stroke(); g.lineWidth = 1.100; g.strokeStyle = col; g.stroke();
    for (const [x, s] of [[A, -1], [B, 1]] as const) { const y = this.at(x), wv = Math.sin(this.t * 7 + s) * 2 * k; g.beginPath(); for (const q of [-1, 0.300, 1]) { g.moveTo(x - s * 4 * k, y); g.bezierCurveTo(x + s * 5 * k, y + q * 2 * k, x + s * 11 * k, y + q * 9 * k + wv, x + s * (13 + 5 * q) * k, y + q * 15 * k + wv); } g.lineWidth = th * 0.7 + 2; g.strokeStyle = HALF + '.4)'; g.stroke(); g.lineWidth = th * 0.34; g.strokeStyle = col; g.stroke(); }
  }
  private weather(i: StringIn, th: number) {
    const { g, w, k } = this; if (i.heat > 0.02) { this.trace(w * (1 - i.heat * 0.75), w + 30); g.lineWidth = th + 6 * k; g.strokeStyle = '#ff7a2e'; g.globalAlpha = 0.32 + 0.16 * Math.sin(this.t * 13); g.stroke(); g.lineWidth = th * 0.7; g.strokeStyle = '#ffd28a'; g.globalAlpha = 0.9; g.stroke(); g.globalAlpha = 1; }
    if (i.ice > 0.02) { g.beginPath(); for (let x = 12, j = 0; x < w * clamp(i.ice * 1.200); x += 17 * k, j++) { const y = this.at(x), s = (5 + ((j * 7) % 5)) * k; g.moveTo(x, y - s); g.lineTo(x, y + s); g.moveTo(x - s * 0.7, y - s * 0.6); g.lineTo(x + s * 0.7, y + s * 0.6); } g.lineWidth = 1.500 * k; g.strokeStyle = '#d9f4ff'; g.stroke(); }
    if (i.shock > 0.02 && !this.calm) { g.beginPath(); for (let x = 0; x <= w; x += 24 * k) g.lineTo(x, this.at(x) + (Math.random() - 0.5) * 22 * k * i.shock); g.lineWidth = 1.800 * k; g.strokeStyle = '#d9c9ff'; g.stroke(); }
  }
  private drawNotes(dt: number) {
    const { g, k } = this; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const n of this.notes) { n.t += dt * 1.700; const x = this.noteX(n.n), a = 1 - n.t; if (a <= 0) continue; const y = this.at(x); g.globalAlpha = a; g.beginPath(); g.arc(x, y, (4 + n.t * 26) * k, 0, 7); g.lineWidth = 2 * k * a + 0.5; g.strokeStyle = NOTE_COL[n.n]!; g.stroke(); g.font = `${Math.round(23 * k)}px ${BRUSH}`; inkText(g, NOTES[n.n]!, x, y - (18 + n.t * 24) * k, NOTE_COL[n.n]!, 3.500 * k); g.globalAlpha = 1; } this.notes = this.notes.filter((n) => n.t < 1);
    for (const p of this.pops) { p.t += dt * 1.400; const a = 1 - p.t; if (a <= 0) continue; g.globalAlpha = Math.min(1, a * 2); g.font = `${Math.round(17 * k)}px ${KAI}`; inkText(g, p.s, p.x, this.y0 - (24 + p.t * 22) * k, p.c, 4 * k); g.globalAlpha = 1; } this.pops = this.pops.filter((p) => p.t < 1);
  }
  private drawSparks(dt: number) { const { g, k } = this; g.lineCap = 'round'; for (const s of this.sparks) { s.t += dt; const a = 1 - s.t / s.d; if (a <= 0) continue; s.vy += 620 * k * dt; s.x += s.vx * dt; s.y += s.vy * dt; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.022, s.y - s.vy * 0.022); g.lineWidth = 2 * k * a + 0.4; g.strokeStyle = s.c; g.globalAlpha = a; g.stroke(); } g.globalAlpha = 1; this.sparks = this.sparks.filter((s) => s.t < s.d); }
  /** 弦断：两截各自抽回去，一边打卷一边落 */
  private drawSnap(th: number) {
    const { g, w, k } = this, t = this.snapT, a = clamp(1.500 - t * 0.9), cut = w * 0.55; if (a <= 0) return;
    for (const s of [-1, 1]) { const n = 46, len = s < 0 ? cut : w - cut, base = s < 0 ? 0 : w, sh = Math.exp(-t * 1.300) * 0.72 + 0.1; g.beginPath(); for (let j = 0; j <= n; j++) { const f = j / n, x = base - s * f * len * sh, amp = (26 + 40 * t) * f * f * Math.exp(-t * 1.600), y = this.y0 + Math.sin(f * 11 - t * 26) * amp * k + f * f * t * t * 210 * k; if (j) g.lineTo(x, y); else g.moveTo(x, y); } g.globalAlpha = a; g.lineWidth = th + 4 * k; g.strokeStyle = HALF + '.45)'; g.stroke(); g.lineWidth = th * 0.8; g.strokeStyle = C.paper; g.stroke(); g.globalAlpha = 1; }
  }
  get broken() { return this.snapT >= 0; }
}
