// 弦：横贯全屏的一根活线，本身就是 Line 血条，形状就是张力。底子是一条真在解波动方程的弦：顿一下，波从手边跑到鱼那头，鱼挣扎时再传回来；
// 五区各有自己的样子叠在上面，不看颜色也分得开：Slack 塌下来懒懒地晃 · Easy 细而平 · Sweet 变粗、长出对称的刻齿（跟着曲子起落）· Red 锯齿、抖 · Snap 白色断续。
// Line 越少弦越细，六成以下起毛，三成以下断股。弦下一道细轨是张力刻度，珠子是此刻的张力。
import type { Note, Zone } from '../sim/fight/api';
import { clamp, damp, lerp, smooth } from '../core/math';
import { ACTS, C, F, ZONE, fit, inkText } from './theme';
import type { Layout } from './touch';

export interface StringIn {
  tension: number; lo: number; hi: number; zone: Zone; hp: number; hpMax: number; vib: number; hook: number; out: number; reel: number;
  heat: number; ice: number; shock: number; target?: number; tol?: number; hold?: number;
  /** 应对保护期：珠子外加一圈 */ safe?: boolean; /** 四频段能量，刻齿跟着它起落 */ bands?: readonly number[];
}
export type StringMode = 'fight' | 'power' | 'idle';
const N = 97, TMAX = 1.28, INK = 'rgba(7,20,39,', ZS: Zone[] = ['slack', 'loose', 'sweet', 'red', 'over'];
interface Hair { u: number; a: number; l: number; c: number; d: number } interface Spark { x: number; y: number; vx: number; vy: number; t: number; d: number; c: string }
export class StringView {
  readonly canvas = document.createElement('canvas'); private g!: CanvasRenderingContext2D; private w = 0; private h = 0; private k = 1; private y0 = 0; top = 0; private L!: Layout;
  /** 弦下面放不下区名（手机），改写在珠子上方 */ private low = false; mode: StringMode = 'fight'; power = 0; calm = false; shapes = false;
  private y = new Float32Array(N); private v = new Float32Array(N); private T = 0; private hpS = 1; private env = 0; private t = 0; private phase = 0; private snapT = -1; private flash = 0; private flashC = '#fff'; private W = new Float32Array([0, 1, 0, 0, 0]); private lab = 0; private labZ: Zone = 'loose'; private B = [0, 0, 0, 0]; private jit = 0; private jt = 0;
  private hairs: Hair[] = []; private sparks: Spark[] = []; private notes: { n: Note; t: number }[] = []; private pops: { x: number; t: number; c: string; s: string }[] = [];
  constructor() { let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 80; i++) this.hairs.push({ u: r(), a: (r() - 0.5) * 1.4 + (r() < 0.5 ? 0 : Math.PI), l: 8 + r() * r() * 22, c: (r() - 0.5) * 12, d: r() }); this.canvas.className = 'hstr'; }
  place(L: Layout, w: number, H: number, dpr: number) { this.L = L; this.k = L.k; this.w = w; this.top = Math.floor(L.str.y - 74 * L.k); this.h = H - this.top; this.y0 = L.str.y - this.top; this.low = this.h - this.y0 < 57 * L.k; this.g = fit(this.canvas, w, this.h, dpr); this.canvas.style.top = `${this.top}px`; /* 改尺寸会清空画布；暂停时没有下一帧来补，当场重画 */ if (this.last) this.draw(this.last, 0); }
  reset() { this.last = undefined; this.snapT = -1; this.hpS = 1; this.sparks.length = this.notes.length = this.pops.length = 0; this.y.fill(0); this.v.fill(0); this.T = 0.2; this.lab = 0; }
  /** 刻度位置：张力 → 屏幕 x */
  x(T: number) { const s = this.L.str; return lerp(s.x0, s.x1, clamp(T, 0, TMAX) / TMAX); }
  /** 拨一下：把弦拉开 amp 像素再放手，波自己往两头跑。u 为整根弦上的位置 0..1（按屏宽） */
  pluck(u: number, amp: number) { if (this.calm) amp *= 0.35; const c = u * (N - 1), wd = 7; for (let i = 1; i < N - 1; i++) { const d = Math.abs(i - c); if (d < wd) this.y[i] = clamp(this.y[i]! + amp * (0.5 + 0.5 * Math.cos((d / wd) * Math.PI)), -19, 19); } }
  strike(power = 1, hit = true) { this.pluck(this.L.str.x0 / this.w + 0.02, -16 * power); this.flashOf(hit ? C.sun : C.foam, hit ? 0.6 : 0.2); }
  hurt(x: number) { this.pluck(0.3 + Math.random() * 0.4, 9 + x * 0.35); this.flashOf(C.coral, 0.9); for (let i = 0; i < Math.min(16, 4 + x * 0.6); i++) this.spark(this.w * (0.25 + Math.random() * 0.5), C.foam, 1); }
  heal() { this.flashOf(C.aqua, 0.6); }
  snap() { this.snapT = 0; for (let i = 0; i < 26; i++) this.spark(this.w * 0.55, i % 3 ? C.foam : C.coral, 1.8); }
  flashOf(c: string, a: number) { this.flash = Math.max(this.flash, a); this.flashC = c; }
  note(n: Note) { this.notes.push({ n, t: 0 }); if (this.notes.length > 6) this.notes.shift(); this.pluck(this.noteX(n) / this.w, n === 3 ? -10 : -6); }
  pop(s: string, c: string, T?: number) { this.pops.push({ x: this.x(T ?? this.T), t: 0, c, s }); }
  noteX(n: number) { const s = this.L.str; return lerp(s.x0, s.x1, 0.27 + n * 0.14); }
  /** 珠子此刻的屏幕坐标 */ get bead() { const x = this.x(this.T); return { x, y: this.top + this.at(x) }; }
  get broken() { return this.snapT >= 0; }
  private spark(x: number, c: string, p = 1) { if (this.sparks.length < 80 && !this.calm) this.sparks.push({ x, y: this.at(x), vx: (Math.random() - 0.5) * 220 * p * this.k, vy: (-60 - Math.random() * 170) * p * this.k, t: 0, d: 0.3 + Math.random() * 0.35, c }); }
  // ───── 形状：波动方程的解 + 五区载波 ─────
  /** 弦在屏幕 x 处的画布内高度（不含刻齿） */
  at(x: number) { const f = clamp((x + 30) / (this.w + 60)) * (N - 1), i = Math.min(N - 2, Math.floor(f)); return this.y0 + this.carrier(x) + lerp(this.y[i]!, this.y[i + 1]!, f - i) * this.k; }
  private carrier(x: number) {
    const k = this.k, u = clamp(x / this.w), t = this.t; if (this.mode === 'power') { const d = u < 0.5 ? u * 2 : (1 - u) * 2; return d * this.power * 40 * k; } if (this.mode === 'idle') return Math.sin(x / (46 * k) + t * 1.6) * 1.6 * k;
    const W = this.W, q = x / k; let y = 0; if (W[0]! > 0.01) y += W[0]! * (Math.sin(u * Math.PI) * 13 + Math.sin(q * 0.0135 + t * 1.5) * 8 + Math.sin(q * 0.031 - t * 0.9) * 2.4); if (W[1]! > 0.01) y += W[1]! * Math.sin(q * 0.04 - t * 4.6) * 2.4; if (W[2]! > 0.01) y += W[2]! * Math.sin(q * 0.05 - t * 7) * 0.9;
    const r = W[3]! + W[4]! * 1.35; if (r > 0.01) { const p = q / 15 + (this.calm ? 0 : this.jit), s = Math.abs((p - Math.floor(p)) * 2 - 1) * 2 - 1; y += r * s * (6 + 1.6 * Math.sin(q * 0.021 + this.jit * 9)); } return y * k;
  }
  private sim(dt: number, i: StringIn) {
    const y = this.y, v = this.v, T = this.T, r = lerp(0.14, 0.92, smooth(0, 1, T)), n = Math.min(14, Math.max(1, Math.round(dt * 300))), kd = Math.exp((-3.4 - T * 2.4) * dt / n), sub = 1 / 60;
    for (let s = 0; s < n; s++) {
      this.phase += (0.5 + T * 0.9) * 0.62; const drive = this.calm ? 0 : i.vib * (1 - T * 0.35) * 5.2 * (Math.sin(this.phase) + 0.6 * Math.sin(this.phase * 1.73 + 1)); y[N - 2] = y[N - 2]! * 0.6 + drive * 0.4;
      for (let j = 1; j < N - 1; j++) v[j] = (v[j]! + r * (y[j - 1]! - 2 * y[j]! + y[j + 1]!) * 60) * kd; for (let j = 1; j < N - 1; j++) y[j] = clamp(y[j]! + v[j]! * sub, -19, 19);
    }
  }
  /** 沿弦走一段，记成当前路径。锯齿段要踩准折点，步长随载波变；gaps 为断续的缺口 */
  private trace(a: number, b: number, off = 0, gap = 0) {
    const g = this.g, k = this.k, saw = this.W[3]! + this.W[4]! > 0.4 && this.mode === 'fight', st = (saw ? 3.75 : 9) * k; g.beginPath(); let pen = false; const n = Math.max(2, Math.ceil((b - a) / st)); for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; if (gap && ((x / k + this.jit * 40) % 74 + 74) % 74 < gap) { pen = false; continue; } const y = this.at(x) + off; if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; }
  }

  private last?: StringIn;
  draw(i: StringIn, dt: number) {
    const { g, w, h, k } = this; if (!g) return; this.last = i; this.t += dt; this.T = damp(this.T, i.tension, 20, dt); if ((this.jt -= dt) <= 0) { this.jt = 0.045; this.jit = Math.random(); } if (this.snapT < 0) this.sim(dt, i); g.clearRect(0, 0, w, h);
    const hp = clamp(i.hp / Math.max(1, i.hpMax)); this.hpS = damp(this.hpS, hp, 10, dt); this.flash = Math.max(0, this.flash - dt * 3.4); this.env = damp(this.env, i.vib, 10, dt); const zi = ZS.indexOf(i.zone); for (let j = 0; j < 5; j++) this.W[j] = damp(this.W[j]!, j === zi ? 1 : 0, 16, dt); for (let j = 0; j < 4; j++) { const e = clamp(i.bands?.[j] ?? 0.25 + 0.2 * Math.sin(this.t * (3 + j) + j)); this.B[j] = damp(this.B[j]!, e, e > this.B[j]! ? 30 : 9, dt); }
    const fight = this.mode === 'fight', over = fight && i.zone === 'over', red = fight && i.zone === 'red', sweet = fight ? this.W[2]! : 0, col = !fight ? C.foam : over ? '#ffffff' : i.zone === 'loose' ? C.foam : ZONE[i.zone].col, th = (fight ? lerp(2.4, 4.6, this.hpS) + sweet * 2.4 + (this.shapes && red ? 1.2 : 0) : 3.4) * k;
    if (this.snapT >= 0) { this.snapT += dt; this.drawSnap(4 * k); this.drawSparks(dt); return; } if (fight) this.rail(i, dt, col);
    // 墨底 → 刻齿 → 弦身
    const gap = over ? 15 : 0; this.trace(-20, w + 20); g.lineWidth = th + 7; g.strokeStyle = INK + '.85)'; g.stroke();
    if (sweet > 0.03) this.teeth(sweet, th, w); if (this.env > 0.08 && !this.calm && !red && !over) { g.strokeStyle = col; g.lineWidth = th * 0.45; g.globalAlpha = 0.3 * Math.min(1, this.env * 2); const a = this.env * 9 * k; for (const s of [-1, 1]) { this.trace(-20, w + 20, a * s * (0.6 + 0.4 * Math.sin(this.t * 40))); g.stroke(); } g.globalAlpha = 1; }
    if (this.flash > 0.02) { this.trace(-20, w + 20); g.strokeStyle = this.flashC; for (const [q, a] of [[20, 0.14], [11, 0.26]] as const) { g.lineWidth = th + q * k * this.flash; g.globalAlpha = a * Math.min(1, this.flash * 1.6); g.stroke(); } g.globalAlpha = 1; }
    this.trace(-20, w + 20, 0, gap); g.lineCap = gap ? 'butt' : 'round'; g.lineJoin = red || over ? 'miter' : 'round'; g.lineWidth = th; g.strokeStyle = over && !this.calm && Math.floor(this.t * 14) % 2 ? C.coral : col; g.stroke(); g.lineCap = g.lineJoin = 'round';
    // 三股绞成的线：斜纹随出线量平移，收放时看得见线在走
    if (!red && !over && th > 3.4 * k) { const gp = 9 * k, sl = th * 0.55, o = (((i.out * 26 * k) % gp) + gp) % gp; g.beginPath(); for (let x = -o; x < w; x += gp) { const y = this.at(x); g.moveTo(x - sl, y + th * 0.42); g.lineTo(x + sl, y - th * 0.42); } g.lineWidth = 1.3 * k; g.strokeStyle = INK + '.42)'; g.stroke(); }
    if (fight && this.hpS < 0.6) this.fray(th, col); if (i.heat > 0.02 || i.ice > 0.02 || i.shock > 0.02) this.weather(i, th); if (fight) { if (i.target !== undefined) this.notch(i, th); this.ball(i, col); } else if (this.mode === 'power') { const x = w / 2, y = this.at(x); g.beginPath(); g.arc(x, y, 8 * k, 0, 7); g.lineWidth = 7; g.strokeStyle = INK + '.85)'; g.stroke(); g.fillStyle = this.power > 0.96 ? C.sun : C.foam; g.fill(); }
    this.drawNotes(dt); if ((red || over) && !this.calm && Math.random() < dt * (over ? 60 : 16)) this.spark(this.x(this.T) + (Math.random() - 0.5) * 60 * k, Math.random() < 0.5 ? C.foam : C.coral, over ? 1.2 : 0.7); this.drawSparks(dt);
  }
  /** Sweet 的刻齿：上下对称，像一段正在播的波形，离珠子越近越高 */
  private teeth(a: number, th: number, w: number) {
    const { g, k, B, t } = this, bx = this.x(this.T), st = 11 * k, still = this.calm; g.beginPath(); for (let x = (w % st) / 2, j = 0; x < w; x += st, j++) { const d = (x - bx) / (210 * k), e = Math.exp(-d * d), b = B[j % 4]!, s = still ? 0.6 : 0.5 + 0.5 * Math.sin(j * 1.71 + t * (2.2 + (j % 3) * 0.7)), l = th / 2 + (2 + (2 + 24 * e) * (0.3 + 0.7 * b * s + 0.25 * s)) * k * a * Math.min(1, e * 9), y = this.at(x); if (e < 0.03) continue; g.moveTo(x, y - l); g.lineTo(x, y + l); }
    g.lineCap = 'butt'; g.lineWidth = 4.2 * k + 3; g.strokeStyle = INK + '.5)'; g.stroke(); g.lineWidth = 4.2 * k; g.strokeStyle = C.aqua; g.globalAlpha = 0.35 + 0.65 * a; g.stroke(); g.globalAlpha = 1; g.lineCap = 'round';
    g.save(); g.globalAlpha = 0.2 * a; this.trace(bx - 190 * k, bx + 190 * k); g.strokeStyle = C.aqua; g.lineWidth = 26 * k; g.stroke(); g.lineWidth = 15 * k; g.stroke(); g.restore();
  }
  /** 弦下的张力刻度。每段一种线型：点 · 细线 · 粗实 · 锯齿 · 斜纹 */
  private rail(i: StringIn, dt: number, col: string) {
    const { g, k } = this, y = this.y0 + 27 * k, b = [0, 0.15, i.lo, i.hi, 1, TMAX], cur = ZS.indexOf(i.zone); g.lineCap = 'butt';
    const x0 = this.x(0), x1 = this.x(TMAX); g.beginPath(); g.roundRect(x0 - 5 * k, y - 6 * k, x1 - x0 + 10 * k, 12 * k, 6 * k); g.fillStyle = INK + '.82)'; g.fill();
    for (let j = 0; j < 5; j++) {
      const a = this.x(b[j]!) + 2 * k, e = this.x(b[j + 1]!) - 2 * k, on = j === cur; if (e <= a) continue; g.globalAlpha = on ? 1 : j === 2 ? 0.8 : 0.5; g.strokeStyle = j === 4 ? '#ffffff' : ZONE[ZS[j]!].col; g.beginPath();
      if (j === 0) { g.setLineDash([2.500 * k, 5 * k]); g.lineWidth = 3 * k; g.moveTo(a, y); g.lineTo(e, y); } else if (j === 1) { g.lineWidth = 2.2 * k; g.moveTo(a, y); g.lineTo(e, y); } else if (j === 2) { g.lineWidth = 7 * k; g.moveTo(a, y); g.lineTo(e, y); }
      else if (j === 3) { g.lineWidth = 2.6 * k; const s = 5 * k; for (let x = a, q = 0; x <= e; x += s, q++) { const z = y + (q % 2 ? -2.7 : 2.7) * k; if (q) g.lineTo(x, z); else g.moveTo(x, z); } } else { g.lineWidth = 3 * k; for (let x = a + 2 * k; x < e - 3 * k; x += 7 * k) { g.moveTo(x, y + 3.6 * k); g.lineTo(x + 4 * k, y - 3.6 * k); } }
      g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }
    g.lineCap = 'round'; const x = this.x(this.T); g.beginPath(); g.moveTo(x, y - 3 * k); g.lineTo(x + 7 * k, y + 9 * k); g.lineTo(x - 7 * k, y + 9 * k); g.closePath(); g.lineWidth = 6; g.strokeStyle = INK + '.9)'; g.stroke(); g.fillStyle = col; g.fill();
    // 区名：刚换区时报一声，待在危险的区里就一直挂着
    if (i.zone !== this.labZ) { this.labZ = i.zone; this.lab = 1.3; } else this.lab = Math.max(i.zone === 'red' || i.zone === 'over' || i.zone === 'slack' ? 0.5 : 0, this.lab - dt); const la = this.low && i.hook > 10 ? 0 : clamp(this.lab * 2.5); /* 手机上那块地方要让给脱钩的警示 */ if (la > 0.02) { const s = ZONE[i.zone].name.toUpperCase(); g.globalAlpha = la; g.font = `900 ${Math.round(20 * k)}px ${F.title}`; g.textBaseline = 'top'; g.textAlign = 'center'; const hw = g.measureText(s).width / 2; /* 手机上区名在珠子上方，撞上 Line 数值那一块就挪到它右边 */ const a = this.L.str.tx - 8 * k, e = a + 136 * k; let lx = clamp(x, x0 + hw, x1 - hw); if (this.low && lx + hw > a && lx - hw < e) lx = e + hw; inkText(g, s, lx, this.low ? this.y0 - 42 * k : y + 12 * k, col, 3.2, 1); g.globalAlpha = 1; }
  }
  /** 定：弦上的菱形缺口，和盘里那个是同一个。珠子对进去就锁住 */
  private notch(i: StringIn, th: number) {
    const { g, k } = this, x = this.x(i.target!), tol = Math.max(9 * k, this.x(i.target! + (i.tol ?? 0.08)) - x), y = this.at(x), ok = Math.abs(i.tension - i.target!) <= (i.tol ?? 0.08), r = (ok ? 25 : 27 + 2 * Math.sin(this.t * 8)) * k, dia = (z: number) => { g.beginPath(); g.moveTo(x, y - z); g.lineTo(x + z, y); g.lineTo(x, y + z); g.lineTo(x - z, y); g.closePath(); }; void th;
    g.beginPath(); g.moveTo(x - tol, this.y0 + 20 * k); g.lineTo(x - tol, this.y0 + 34 * k); g.moveTo(x + tol, this.y0 + 20 * k); g.lineTo(x + tol, this.y0 + 34 * k); g.lineWidth = 7; g.strokeStyle = INK + '.9)'; g.stroke(); g.lineWidth = 3 * k; g.strokeStyle = C.foam; g.stroke();
    dia(r); g.fillStyle = INK + '.88)'; g.fill(); g.lineWidth = 9; g.strokeStyle = INK + '.88)'; g.stroke(); g.lineWidth = 4 * k; g.strokeStyle = ok ? C.volt : C.foam; g.stroke(); if (i.hold) { g.setLineDash([r * 5.657 * clamp(i.hold), 9999]); g.lineWidth = 7 * k; g.strokeStyle = C.volt; g.stroke(); g.setLineDash([]); }
  }
  private ball(i: StringIn, col: string) {
    const { g, k } = this, x = this.x(this.T), y = this.at(x), r = 9.5 * k; if (i.safe) { g.beginPath(); g.arc(x, y, 16 * k, 0, 7); g.lineWidth = 7; g.strokeStyle = INK + '.7)'; g.stroke(); g.lineWidth = 2.6 * k; g.strokeStyle = C.volt; g.stroke(); }
    g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = 8; g.strokeStyle = INK + '.92)'; g.stroke(); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(x, y, r * 0.42, 0, 7); g.fillStyle = C.ink; g.fill();
  }
  /** 起毛与断股：先是细毛，三成以下成股地翘起来 */
  private fray(th: number, col: string) {
    const { g, k, w } = this, n = (0.6 - this.hpS) / 0.6; g.beginPath(); for (const e of this.hairs) { if (e.d > n * 1.15) continue; const x = e.u * w, y = this.at(x), l = e.l * k * (0.5 + n), dx = Math.cos(e.a) * l, dy = Math.sin(e.a) * l; g.moveTo(x, y); g.quadraticCurveTo(x + dx * 0.5 + e.c * 0.4, y + dy * 0.5 - e.c * 0.3, x + dx, y + dy); }
    g.lineWidth = 1.5 * k + 3; g.strokeStyle = INK + '.6)'; g.stroke(); g.lineWidth = 1.5 * k; g.strokeStyle = col; g.stroke(); if (this.hpS > 0.32) return;
    g.beginPath(); for (let j = 0; j < 7; j++) { const e = this.hairs[j * 5]!, x = ((j + 0.5 + (e.u - 0.5) * 0.7) / 7) * w, y = this.at(x), s = j % 2 ? 1 : -1, wv = Math.sin(this.t * 6 + j * 2) * 3 * k; g.moveTo(x, y); g.bezierCurveTo(x + s * 12 * k, y - 4 * k, x + s * 26 * k, y - 20 * k + wv, x + s * 18 * k, y - 27 * k + wv); g.moveTo(x + s * 5 * k, y); g.bezierCurveTo(x - s * 7 * k, y + 5 * k, x - s * 20 * k, y + 15 * k - wv, x - s * 28 * k, y + 9 * k - wv); }
    g.lineWidth = th * 0.6 + 6; g.strokeStyle = INK + '.75)'; g.stroke(); g.lineWidth = th * 0.6; g.strokeStyle = col; g.stroke();
  }
  private weather(i: StringIn, th: number) {
    const { g, w, k } = this; if (i.heat > 0.02) { this.trace(w * (1 - i.heat * 0.75), w + 20); g.lineWidth = th + 7 * k; g.strokeStyle = '#ff7a2f'; g.globalAlpha = 0.4 + 0.16 * Math.sin(this.t * 13); g.stroke(); g.lineWidth = th * 0.7; g.strokeStyle = '#ffe1b0'; g.globalAlpha = 0.95; g.stroke(); g.globalAlpha = 1; }
    if (i.ice > 0.02) { g.beginPath(); for (let x = 12, j = 0; x < w * clamp(i.ice * 1.2); x += 19 * k, j++) { const y = this.at(x), s = (6 + ((j * 7) % 5)) * k; g.moveTo(x, y - s); g.lineTo(x, y + s); g.moveTo(x - s * 0.8, y - s * 0.5); g.lineTo(x + s * 0.8, y + s * 0.5); g.moveTo(x + s * 0.8, y - s * 0.5); g.lineTo(x - s * 0.8, y + s * 0.5); } g.lineWidth = 2 * k + 3; g.strokeStyle = INK + '.6)'; g.stroke(); g.lineWidth = 2 * k; g.strokeStyle = '#d6f6ff'; g.stroke(); }
    if (i.shock > 0.02) { g.beginPath(); for (let x = 0, j = 0; x <= w; x += 24 * k, j++) g.lineTo(x, this.at(x) + (this.calm ? (j % 2 ? 0.4 : -0.4) : Math.random() - 0.5) * 24 * k * i.shock); g.lineWidth = 2 * k; g.strokeStyle = '#c9b8ff'; g.stroke(); }
  }
  private drawNotes(dt: number) {
    const { g, k } = this; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const n of this.notes) { n.t += dt * 2; const x = this.noteX(n.n), a = 1 - n.t; if (a <= 0) continue; const y = this.at(x); g.globalAlpha = a; g.beginPath(); g.arc(x, y, (5 + n.t * 24) * k, 0, 7); g.lineWidth = 3 * k * a + 0.5; g.strokeStyle = ACTS[n.n]!.col; g.stroke(); g.globalAlpha = 1; } this.notes = this.notes.filter((n) => n.t < 1);
    for (const p of this.pops) { p.t += dt * 1.3; const a = 1 - p.t; if (a <= 0) continue; g.globalAlpha = Math.min(1, a * 2); g.font = `900 ${Math.round(23 * k)}px ${F.title}`; inkText(g, p.s, p.x, this.y0 - (30 + p.t * 18) * k, p.c, 3.5, 1); g.globalAlpha = 1; } this.pops = this.pops.filter((p) => p.t < 1);
  }
  private drawSparks(dt: number) { const { g, k } = this; for (const s of this.sparks) { s.t += dt; const a = 1 - s.t / s.d; if (a <= 0) continue; s.vy += 620 * k * dt; s.x += s.vx * dt; s.y += s.vy * dt; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.022, s.y - s.vy * 0.022); g.lineWidth = 2.2 * k * a + 0.4; g.strokeStyle = s.c; g.globalAlpha = a; g.stroke(); } g.globalAlpha = 1; this.sparks = this.sparks.filter((s) => s.t < s.d); }
  /** 弦断：两截各自抽回去，一边打卷一边落 */
  private drawSnap(th: number) {
    const { g, w, k } = this, t = this.snapT, a = clamp(1.5 - t * 0.9), cut = w * 0.55; if (a <= 0) return;
    for (const s of [-1, 1]) { const n = 60, len = s < 0 ? cut : w - cut, base = s < 0 ? 0 : w, sh = Math.exp(-t * 1.3) * 0.72 + 0.1; g.beginPath(); for (let j = 0; j <= n; j++) { const f = j / n, x = base - s * f * len * sh, amp = (26 + 40 * t) * f * f * Math.exp(-t * 1.6), y = this.y0 + Math.sin(f * 11 - t * 26) * amp * k + f * f * t * t * 210 * k; if (j) g.lineTo(x, y); else g.moveTo(x, y); } g.globalAlpha = a; g.lineWidth = th + 7; g.strokeStyle = INK + '.85)'; g.stroke(); g.lineWidth = th; g.strokeStyle = C.foam; g.stroke(); g.globalAlpha = 1; }
  }
}
