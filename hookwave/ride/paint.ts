// 盖在画面上的一层二维画：铺在海面上的大箭头与跑道、落点圈、绕着鱼的光弧、松了的鱼线、速度线。
// 点都从三维投过来，近大远小；凡是铺在海面上的，画完把鱼、船、人的轮廓擦掉，看起来就在他们身后，不挡。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, TAU } from '../src/core/math';
import type { RideState } from './api';

export interface PaintIn { s: RideState; cam: THREE.PerspectiveCamera; sea(x: number, z: number): number; tip: THREE.Vector3; mouth: THREE.Vector3; body: THREE.Vector3; draw: number; rdt: number; steady: boolean; /** 人头，有它才擦得准 */ head?: THREE.Vector3 }
/** 画与字共用的几样：手里是什么家伙、大键按着没有；鱼和人在屏幕上的位置（喊话躲开它们）；ripe 0..1 光圈合到几成，go 为真时松手就是甩 */
export const ink = { kind: 'key' as 'key' | 'touch' | 'pad', mouse: false, hold: false, /** 还要不要在鱼旁边画按键 */ teach: true, on: false, x: 0, y: 0, r: 0, px: 0, py: 0, ripe: 0, go: false, /** 刘海占掉的上沿 */ st: 0 };
const V = new THREE.Vector3(), N = 26, NAVY = '#04203a', GOLD = '#ffd23f', AQUA = '#35f0ff', RED = '#ff4d5e', PINK = '#ff3d8b', WHITE = '#ffffff', DEEP: Record<string, string> = { [GOLD]: '#b35c00', [AQUA]: '#077a9c', [WHITE]: '#5f86a8', [PINK]: '#8d0f4c' };
export const FACE = '"HW Shout",system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
/** 冲过头再弹回来 */
const back = (t: number) => { const q = clamp(t) - 1; return 1 + 2.4 * q * q * q + 1.4 * q * q; };
/** 稳定的乱数 0..1 */
const hash = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
interface Knot { p: THREE.Vector3; o: THREE.Vector3; /** 慢半拍跟着的影子，与线之间的那一片就是飘带 */ l: THREE.Vector3 }
interface Lay { f: number; o: number; s: number }

export class Paint {
  private g: CanvasRenderingContext2D; private w = 1; private h = 1; private u = 1; private safe = [0, 0, 0, 0]; private t = 0;
  /** 上一次 pr 的结果：屏幕位置与每米多少像素 */ private x = 0; private y = 0; private m = 0; private E: number[] = []; /** 镜头朝向在海面上的投影：箭头的左右就是画面的左右，看着才正 */ private fw: [number, number] = [0, -1]; private kx = 1; private ky = 1;
  /** 待画的多边形，镜头坐标 */ private P = new Float32Array(3 * 180); private n = 0;
  private hx = new Float32Array(40); private hy = new Float32Array(40); private hi: number[] = [];
  private rope: Knot[] = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), o: new THREE.Vector3(), l: new THREE.Vector3() })); private roped = false; private ropeT = 0; private free = 0; private ping = 9; private pingAt = new THREE.Vector3();
  /** 镜头压低时箭头朝人掀起来一点，不然只剩一条缝 */ private tc = 1; private ts = 0; private arrow = 0; private act = ''; private lays: [Lay, Lay] = [{ f: 2, o: 1.5, s: 1 }, { f: 2, o: 1.5, s: 1 }]; private land = 0; private burst = 9;
  private r = 60; private q = 1; private lag = 1; private ringK = 0; private flash = 0; private pop = 9; private cue = 0; private side = 0; private shut = false; /** 这一招里已经亮过、收了：不再摆「等它到顶」的虚圈 */ private spent = ''; private cueY = 0;
  private lines = Array.from({ length: 40 }, (_, i) => ({ a: i * 2.399, k: (i * 0.37) % 1, v: 0.7 + ((i * 7) % 10) / 14 }));
  constructor(private cv: HTMLCanvasElement) { this.g = cv.getContext('2d')!; }
  resize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; this.u = clamp(Math.min(w, h) / 450, 0.8, 1.7); const d = Math.min(dpr, 2); this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.g.setTransform(d, 0, 0, d, 0, 0); this.g.lineJoin = this.g.lineCap = 'round';
    const c = getComputedStyle(document.documentElement); this.safe = ['--st', '--sr', '--sb', '--sl'].map((k) => parseFloat(c.getPropertyValue(k)) || 0); ink.st = this.safe[0]!;
  }
  /** 重开一局 */
  reset() { this.roped = false; this.free = 0; this.ping = this.pop = this.burst = 9; this.arrow = this.land = this.ringK = this.cue = 0; this.lag = 1; this.act = ''; }

  // ───── 投影与多边形 ─────
  private eye(c: THREE.PerspectiveCamera) { this.E = c.matrixWorldInverse.elements; const m = c.projectionMatrix.elements; this.kx = m[0]! * this.w * 0.5; this.ky = m[5]! * this.h * 0.5; const e = c.matrixWorld.elements, l = Math.hypot(e[8]!, e[10]!) || 1; this.fw[0] = -e[8]! / l; this.fw[1] = -e[10]! / l; }
  /** 世界 → 屏幕，结果在 x、y、m；在镜头后面返回 false */
  private pr(x: number, y: number, z: number): boolean { const e = this.E, d = -(e[2]! * x + e[6]! * y + e[10]! * z + e[14]!); if (d < 0.15) { this.m = -1; return false; } this.x = this.w / 2 + ((e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) * this.kx) / d; this.y = this.h / 2 - ((e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) * this.ky) / d; this.m = this.ky / d; return true; }
  private v(x: number, y: number, z: number) { const e = this.E, P = this.P, n = this.n++ * 3; P[n] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!; P[n + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!; P[n + 2] = -(e[2]! * x + e[6]! * y + e[10]! * z + e[14]!); }
  /** 把攒下的点围成一片，贴着镜头的那一截裁掉，不会翻到背面去。more 接着上一片画（挖洞） */
  private path(more = false) {
    const g = this.g, P = this.P, n = this.n, near = 0.4, cx = this.w / 2, cy = this.h / 2; this.n = 0; if (!more) g.beginPath(); let on = false; const to = (x: number, y: number, d: number) => { const sx = cx + (x * this.kx) / d, sy = cy - (y * this.ky) / d; if (on) g.lineTo(sx, sy); else { g.moveTo(sx, sy); on = true; } };
    for (let k = 0; k < n; k++) { const a = k * 3, b = ((k + 1) % n) * 3, da = P[a + 2]!, db = P[b + 2]!; if (da > near) to(P[a]!, P[a + 1]!, da); if (da > near !== db > near) { const q = (near - da) / (db - da); to(lerp(P[a]!, P[b]!, q), lerp(P[a + 1]!, P[b + 1]!, q), near); } } if (on) g.closePath();
  }
  private fill(col: string, a = 1) { const g = this.g; g.globalAlpha = a; g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
  /** 线：底下压一层深色，任何海面上都看得清 */
  private stroke(col: string, w: number, a = 1) { const g = this.g; g.globalAlpha = a * 0.4; g.strokeStyle = NAVY; g.lineWidth = w + 3; g.stroke(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.globalAlpha = 1; }
  /** 海面上有宽度的一圈，宽度也按透视走 */
  private band(i: PaintIn, x: number, z: number, r: number, wide: number, col: string, a: number, y: number) { const n = 44; for (let k = 0; k < n; k++) { const q = (k / n) * TAU; this.v(x + Math.cos(q) * (r + wide), y, z + Math.sin(q) * (r + wide)); } this.path(); if (wide < r) { for (let k = n; k > 0; k--) { const q = (k / n) * TAU; this.v(x + Math.cos(q) * r, y, z + Math.sin(q) * r); } this.path(true); } void i; this.fill(col, a); }

  frame(i: PaintIn) {
    const g = this.g, { s, rdt } = i, f = s.fish, b = s.boat; this.t += rdt; g.clearRect(0, 0, this.w, this.h); this.eye(i.cam); this.pop += rdt; this.ping += rdt; this.burst += rdt; this.pr(b.x, i.sea(b.x, b.z) + 1.6, b.z); ink.px = this.x; ink.py = this.y; ink.on = !!f && this.pr(i.body.x, i.body.y, i.body.z); if (ink.on) { ink.x = this.x; ink.y = this.y; ink.r = clamp(i.draw * 0.5 * this.m, 30 * this.u, this.h * 0.3); } ink.ripe = 0; ink.go = false;
    const pull = !!f && (s.phase === 'fight' || s.phase === 'dizzy' || s.phase === 'hook');
    // 海面上的
    this.shades(i); if (s.phase === 'cruise' && s.cast.k > 0) this.aim(i); if (s.phase === 'air') this.landing(i); else this.land = 0; if (pull) this.arrows(i); else this.arrow = 0;
    // 绕着鱼的光弧，然后把鱼、船、人的轮廓从这一层里擦掉
    if (pull) this.halo(i); else { this.ringK = 0; this.lag = 1; this.r = 90 * this.u; this.cue = 0; }
    g.globalCompositeOperation = 'destination-out'; if (f && s.phase !== 'caught') this.cutFish(i); this.cutBoat(i); g.globalCompositeOperation = 'source-over';
    // 最上面的
    if (pull) this.cues(i); if (s.phase === 'cast' || (s.phase === 'cruise' && s.cast.k > 0)) this.fly(i); this.ribbon(i); if (!i.steady) this.speed(clamp((b.speed - 13) / 10) * 0.7 + b.surge * 0.5);
  }

  // ───── 找鱼与甩饵 ─────
  private shades(i: PaintIn) {
    const { s } = i; if (s.phase !== 'cruise' && s.phase !== 'cast') return;
    s.shades.forEach((q, n) => { const on = s.cast.lock === n, big = q.id === 'whaleshark', y = i.sea(q.x, q.z), col = on || big ? GOLD : WHITE, r = q.r * (1 + 0.05 * Math.sin(this.t * 5)) * (on ? 0.9 : 1); this.band(i, q.x, q.z, r, on ? 0.26 : 0.12, col, q.k * (on ? 0.95 : 0.6), y + 0.12);
      if (on) for (let k = 0; k < 4; k++) { const a = this.t * 1.6 + (k * TAU) / 4, d = r + 1.1 + 0.3 * Math.sin(this.t * 9); this.chev(i, q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, -Math.cos(a), -Math.sin(a), 0, y, 0.55, GOLD, 1); }
      if (this.pr(q.x, y + (big ? 4.4 : 2.7) + 0.2 * Math.sin(this.t * 4 + n), q.z)) { const z = clamp(this.m * 0.42, 9, 26) * (on ? 1.25 : 1); this.pin(this.x, this.y, z, col, q.k); } });
  }
  /** 头朝下的水滴，尖指着鱼 */
  private pin(x: number, y: number, r: number, col: string, a: number) { const g = this.g; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - r * 0.95, y - r * 0.95, x - r * 0.72, y - r * 1.45); g.arc(x, y - r * 1.5, r * 0.74, Math.PI, 0); g.quadraticCurveTo(x + r * 0.95, y - r * 0.95, x, y); g.closePath(); g.moveTo(x + r * 0.3, y - r * 1.5); g.arc(x, y - r * 1.5, r * 0.3, 0, TAU, true); g.globalAlpha = a * 0.45; g.strokeStyle = NAVY; g.lineWidth = 3; g.stroke(); this.fill(col, a); }
  private aim(i: PaintIn) { const c = i.s.cast, y = i.sea(c.x, c.z) + 0.12, on = c.lock >= 0; if (!on) { this.band(i, c.x, c.z, 1.05 + 0.12 * Math.sin(this.t * 8), 0.24, WHITE, 0.95, y); this.band(i, c.x, c.z, 0, 0.26, WHITE, 0.95, y); } }
  /** 瞄准时一串点，饵飞着时是真的线 */
  private fly(i: PaintIn) {
    const { s, tip } = i, c = s.cast, g = this.g, gx = c.x, gz = c.z, gy = i.sea(gx, gz), D = Math.hypot(gx - tip.x, gz - tip.z), top = 1.2 + D * 0.12, on = c.lock >= 0;
    if (s.phase === 'cruise') { for (let k = 1; k < 13; k++) { const u = (k - 1 + ((this.t * 2.4) % 1)) / 12; if (this.pr(lerp(tip.x, gx, u), lerp(tip.y, gy, u) + top * 4 * u * (1 - u), lerp(tip.z, gz, u))) { g.beginPath(); g.arc(this.x, this.y, clamp(this.m * 0.075, 2, 7) * (0.7 + 0.5 * Math.sin(u * Math.PI)), 0, TAU); this.stroke(on ? GOLD : WHITE, 0.5, Math.min(1, u * 5)); this.fill(on ? GOLD : WHITE, Math.min(1, u * 5)); } } if (on && ink.teach && this.pr(gx, gy, gz)) { this.key(this.x + 58 * this.u, this.y - 8, 22 * this.u, false, GOLD, 1); this.say('松！', this.x + 58 * this.u, this.y - 38 * this.u, 26 * this.u, GOLD, 1); } return; }
    const u = c.fly; if (!this.pr(lerp(tip.x, gx, u), lerp(tip.y, gy, u) + top * 4 * u * (1 - u), lerp(tip.z, gz, u))) return; const x = this.x, y = this.y, r = clamp(this.m * 0.13, 3, 11); if (this.pr(tip.x, tip.y, tip.z)) { g.beginPath(); g.moveTo(this.x, this.y); g.quadraticCurveTo(lerp(this.x, x, 0.45), Math.min(this.y, y) - 26 * this.u * (1 - u), x, y); this.stroke('#eef9ff', 1.3, 0.9); }
    g.beginPath(); g.arc(x, y, r, 0, TAU); this.stroke(WHITE, 2); this.fill(WHITE); g.beginPath(); g.arc(x, y, r, this.t * 14, this.t * 14 + Math.PI); g.closePath(); this.fill(RED);
  }

  // ───── 海面上的箭头 ─────
  /** 一枚躺在海面上的厚箭头：(x,z) 沿 (dx,dz) 走 u 米。lit 0..1 亮了几成，小于 0 是还没压对时的实心金 */
  private chev(i: PaintIn, x: number, z: number, dx: number, dz: number, u: number, y: number, size: number, col: string, a: number, lit = -1) {
    const g = this.g, c = this.tc, t = this.ts, put = (k0: number, k1: number, W: number, up: number) => { const e = (q: number, w: number) => this.v(x + dx * (u + q * size) - dz * w * size * c, y + up + (1.15 * Math.abs(t) - w * t) * size, z + dz * (u + q * size) + dx * w * size * c); e(k0, -W); e(k1, -W); e(k1 + 0.82, 0); e(k1, W); e(k0, W); e(k0 + 0.82, 0); this.path(); };
    if (!this.pr(x + dx * u, y, z + dz * u) || a <= 0.01) return; const px = this.m * size; put(-0.42, 0.42, 1.15, 0); g.globalAlpha = a * 0.55; g.strokeStyle = NAVY; g.lineWidth = clamp(px * 0.16, 2.5, 12); g.stroke(); this.fill(DEEP[col] ?? NAVY, a * (lit < 0 ? 1 : 0.7 + 0.3 * lit));
    // 描一圈同色的边，尖角就圆了
    put(-0.42, 0.42, 1.15, 0.17 * size); const w = clamp(px * 0.07, 1, 5), al = a * (lit < 0 ? 1 : 0.6 + 0.4 * lit); g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.stroke(); this.fill(col, al);
    if (lit !== 0) { put(0.1, 0.3, 0.98, 0.18 * size); this.fill(WHITE, a * (lit < 0 ? 0.45 : 0.85 * lit)); }
  }
  /** 往画面左或右铺 n 枚：挑一处看得全的水面，太靠边就挪到船头前面，再不行就缩小 */
  private lay(i: PaintIn, d: number, n: number, gap: number): Lay {
    // 触屏的大键与摇杆底下不铺
    const b = i.s.boat, [fx, fz] = this.fw, rx = -fz * d, rz = fx * d, y = i.sea(b.x, b.z), L = this.lays[d < 0 ? 0 : 1], span = (n - 1) * gap + 1.5, mx = 10 + this.safe[d < 0 ? 3 : 1]!, ok = (f: number, o: number) => this.pr(b.x + fx * f + rx * o, y, b.z + fz * f + rz * o) && this.x > mx && this.x < this.w - mx && this.y > 0 && !(ink.kind === 'touch' && this.y > this.h - 170 && (this.x > this.w - 168 || this.x < 180)); let bf = 4.4, bo = -0.4, bs = 0.45;
    for (let f = 1.2; f < 5; f += 0.8) { if (!this.pr(b.x + fx * (f - 1.2) + rx * 2, y, b.z + fz * (f - 1.2) + rz * 2) || this.y > this.h - 6) continue; let o = 1.7 + span; const min = f < 3 ? 1.55 : this.h > this.w ? 0.5 : -0.2; while (o > min && !ok(f, o)) o -= 0.35; const have = o - min, k = clamp(have / span, 0.45, 1); if (k > bs + 0.02) { bs = k; bf = f; bo = Math.max(min, Math.min(1.7, o - span * k)); } if (bs >= 1) break; }
    const k = this.arrow < 0.06 ? 1 : 1 - Math.exp(-8 * i.rdt); L.f = lerp(L.f, bf, k); L.o = lerp(L.o, bo, k); L.s = lerp(L.s, bs, k); return L;
  }
  private strip(i: PaintIn, d: number, n: number, col: string, a: number, lit: number, out = 0) {
    const gap = 1.62, L = this.lay(i, d, n, gap), b = i.s.boat, [fx, fz] = this.fw, rx = -fz * d, rz = fx * d, x = b.x + fx * L.f, z = b.z + fz * L.f, y = i.sea(b.x, b.z) + 0.14, C = i.cam.matrixWorld.elements, el = Math.atan2(C[13]! - y, Math.hypot(C[12]! - x, C[14]! - z)), th = 1.05 * (1 - smooth(0.12, 0.62, el)); this.tc = Math.cos(th); this.ts = Math.sin(th) * d;
    for (let k = 0; k < n; k++) { const born = back(a * 1.9 - k * 0.25); if (born <= 0.02) continue; const w = Math.pow(Math.max(0, Math.sin((this.t * 1.5 - k * 0.24) * Math.PI)), 4); this.chev(i, x, z, rx, rz, L.o + Math.max(0, b.lean * d) * 0.45 + (0.45 + k * gap + out * (1 + k * 0.5)) * L.s + (lit < 0 ? w * 0.16 : 0), y, L.s * born * (1 + 0.07 * w), col, clamp(a * 2) * (lit < 0 ? 0.78 + 0.22 * w : 1), lit < 0 ? -1 : clamp(lit * n - k)); } this.tc = 1; this.ts = 0;
  }
  private arrows(i: PaintIn) {
    const { s } = i, f = s.fish!, b = s.boat, live = (f.phase === 'tell' || f.phase === 'go') && f.act !== 'swim' && s.phase === 'fight', won = f.phase === 'win' && f.act === 'cut'; if (live && f.act !== this.act) { this.act = f.act; this.arrow = 0; } if (won && this.burst > 5) this.burst = 0; else if (!won && f.phase !== 'win') this.burst = 9;
    this.arrow = damp(this.arrow, live ? 1 : 0, live ? 11 : 9, i.rdt); if (!live && this.arrow < 0.03) { this.act = ''; return; } const a = this.arrow, out = this.burst < 5 ? this.burst * 7 : 0;
    if (this.act === 'cut') { const d = -f.side || 1, ok = b.lean * d > 0.35, n = this.h > this.w ? 3 : 4; if (won) this.strip(i, d, n, AQUA, a, 1, out); else this.strip(i, d, n, ok || f.k > 0.05 ? AQUA : GOLD, a, ok || f.k > 0.05 ? Math.max(0.04, f.k) : -1); }
    else if (this.act === 'charge') for (const d of [-1, 1]) { const on = b.lean * d > 0.35, off = b.lean * d < -0.35; this.strip(i, d, this.h > this.w ? 2 : 3, on ? AQUA : GOLD, a * (off ? 0.4 : 1), on ? 1 : -1); }
    else if (this.act === 'run') this.lane(i, a);
  }
  /** 狂奔：它身后拖出来的那道尾流就是跑道。钻进去就亮，越借越亮 */
  private lane(i: PaintIn, a: number) {
    const { s } = i, f = s.fish!, b = s.boat, w = s.wake, yaw = w ? f.yaw : s.ref, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, R = w?.r ?? 1.5, inn = !w || Math.abs(w.off) < R, k = f.k, y = i.sea(b.x, b.z) + 0.12, L = i.draw * 0.55, D = Math.hypot(f.x - b.x, f.z - b.z) + 3.5, col = inn ? AQUA : GOLD, wide = (u: number) => lerp(0.5, 1, Math.min(1, u * 2)) * R, at = (u: number, o: number, up = 0) => { const d = L + (D - L) * u; this.v(f.x - fx * d + rx * o, y + up, f.z - fz * d + rz * o); };
    // 一格格往前窜的光
    const n = 9; for (let q = 0; q < n; q++) { const u0 = q / n, u1 = (q + 0.72) / n, on = Math.pow(0.5 + 0.5 * Math.sin((this.t * (1.5 + 2.5 * k) + q / n) * TAU), 2); at(u0, -wide(u0) * 0.86); at(u0, wide(u0) * 0.86); at(u1, wide(u1) * 0.86); at(u1, -wide(u1) * 0.86); this.path(); this.fill(inn ? (k > 0.6 ? WHITE : AQUA) : GOLD, a * (inn ? 0.12 + 0.3 * k + 0.24 * on * (0.4 + k) : 0.14 + 0.16 * on)); }
    for (const d of [-1, 1]) { const m = 12, e = 0.13 + 0.1 * k; for (let q = 0; q <= m; q++) at(q / m, d * wide(q / m)); for (let q = m; q >= 0; q--) at(q / m, d * (wide(q / m) + e)); this.path(); this.g.globalAlpha = a * 0.4; this.g.strokeStyle = NAVY; this.g.lineWidth = 2.5; this.g.stroke(); this.fill(col, a * (0.7 + 0.3 * k)); }
    if (inn) for (let q = 0; q < 4; q++) { const sz = Math.min(0.62 * R / 1.5, 1.15), d = L + 0.9 + q * Math.max(1.75, sz * 2.8); if (d > D - 2.4) break; this.chev(i, f.x - fx * d, f.z - fz * d, fx, fz, 0, y, sz, AQUA, a, clamp(k * 4 - (3 - q))); } else if (w) this.strip(i, Math.sign(w.off) || 1, Math.abs(w.off) > R + 2 ? 3 : 2, GOLD, a, -1);
  }

  // ───── 天上的鱼往哪儿落 ─────
  private landing(i: PaintIn) {
    const { s } = i, a = s.air!, f = s.fish!, b = s.boat, k = clamp(a.t / a.dur), sy = i.sea(f.x, f.z) + 0.08, hi = clamp(f.y / Math.max(1, a.h)), S = i.draw * (0.5 - 0.2 * hi), c = Math.cos(f.yaw), n = Math.sin(f.yaw);
    // 影子：越落越实
    for (let q = 0; q < 26; q++) { const t = (q / 26) * TAU, u = Math.cos(t) * S, v = Math.sin(t) * S * 0.36; this.v(f.x - n * u + c * v, sy, f.z - c * u - n * v); } this.path(); this.fill(NAVY, (0.5 - 0.28 * hi) * smooth(0, 0.1, k)); if (a.over) return;
    this.land = damp(this.land, 1, 6, i.rdt); const x = a.lx, z = a.lz, y = i.sea(x, z) + 0.12, r = a.r, dx = x - b.x, dz = z - b.z, inn = Math.abs(a.off) < r * 0.92, col = inn ? AQUA : WHITE, L = this.land, beat = 0.5 + 0.5 * Math.sin(this.t * 7), st = a.steal && !a.steal.go ? a.steal : null, danger = st ? st.k : 0;
    // 水下有东西等着：一圈牙，跟着圈一起合拢
    if (danger > 0.05) { const R = r * lerp(2.5, 1.12, smooth(0.15, 0.72, k)), m = 16, up = y + 0.02; for (let q = 0; q < m; q++) { const t0 = (q / m) * TAU + this.t * 0.25, t1 = t0 + TAU / m, tm = (t0 + t1) / 2, q0 = R + 0.55; this.v(x + Math.cos(t0) * q0, up, z + Math.sin(t0) * q0); this.v(x + Math.cos(tm) * (R - r * 0.34), up, z + Math.sin(tm) * (R - r * 0.34)); this.v(x + Math.cos(t1) * q0, up, z + Math.sin(t1) * q0); this.path(); this.fill(PINK, danger * (inn ? 0.55 : 0.95)); } this.band(i, x, z, R + 0.5, 0.22, PINK, danger * (inn ? 0.55 : 0.95), up); }
    // 站对了：满满一盘亮；没站对：空心白圈
    if (inn) this.band(i, x, z, 0, r, AQUA, L * (0.24 + 0.12 * beat), y); this.band(i, x, z, r + 0.04, r * 0.16, NAVY, L * 0.4, y); this.band(i, x, z, r, Math.max(r * (inn ? 0.14 : 0.1), this.pr(x, y, z) ? 6 / this.m : 0), col, L * 0.95, y + 0.03); const R = r * (1 + 2.8 * Math.pow(1 - k, 0.85)); this.band(i, x, z, R, Math.max(0.12 + 0.05 * r * k, this.pr(x, y, z) ? 7 / this.m : 0), col, L * (0.35 + 0.65 * k), y + 0.03);
    // 圈边上立起来的一道光幕：镜头贴得低时，躺着的圈只剩一条线，全靠它
    if (this.pr(x, y, z)) { const g = this.g, hy = 0.8 + 1.5 * k, gr = g.createLinearGradient(0, this.y - hy * this.m, 0, this.y + 0.3 * this.m), c = inn ? '53,240,255' : '255,255,255', a0 = Math.atan2(this.fw[1], this.fw[0]) - Math.PI / 2, m = 16; gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(1, `rgba(${c},${inn ? 0.5 : 0.28})`); g.fillStyle = gr; g.globalAlpha = L; for (const h0 of [0, Math.PI]) { for (let q = 0; q <= m; q++) { const t = a0 + h0 + (q / m) * Math.PI; this.v(x + Math.cos(t) * r, y, z + Math.sin(t) * r); } for (let q = m; q >= 0; q--) { const t = a0 + h0 + (q / m) * Math.PI; this.v(x + Math.cos(t) * r, y + hy, z + Math.sin(t) * r); } this.path(); g.fill(); } g.globalAlpha = 1; }
    if (this.pr(x, y + 0.9 + 0.25 * beat, z)) this.pin(this.x, this.y, clamp(this.m * 0.5, 13, 34), inn ? AQUA : danger > 0.3 ? PINK : GOLD, L);
    // 船头到圈里一条亮道：对准了，别动
    if (inn) {
      const d = Math.hypot(dx, dz), ux = dx / (d || 1), uz = dz / (d || 1), from = 3.1, to = d - r; if (to > from + 0.6) for (const q of [-1, 1]) { const o = 0.62 * q, w = 0.13 * q; this.v(b.x + ux * from - uz * o, y, b.z + uz * from + ux * o); this.v(b.x + ux * to - uz * o, y, b.z + uz * to + ux * o); this.v(b.x + ux * to - uz * (o + w), y, b.z + uz * to + ux * (o + w)); this.v(b.x + ux * from - uz * (o + w), y, b.z + uz * from + ux * (o + w)); this.path(); this.fill(AQUA, L * 0.8); }
    } else if (k > 0.1) this.strip(i, Math.sign(a.off) || 1, clamp(Math.ceil((Math.abs(a.off) - r) / 1.3), 1, 3), GOLD, L, -1, 0.5);
    // 它接下来要飞的那段弧，一串越来越小的点
    const left = a.dur - a.t, g0 = (8 * a.h) / (a.dur * a.dur); for (let q = 1; q < 8; q++) { const u = q / 8, tt = left * u, fy = Math.max(0, f.y + f.vy * tt - 0.5 * g0 * tt * tt); if (this.pr(lerp(f.x, x, u), lerp(sy, y, u) + fy, lerp(f.z, z, u))) { this.g.beginPath(); this.g.arc(this.x, this.y, clamp(this.m * 0.055, 1.5, 5) * (1 - u * 0.4), 0, TAU); this.fill(col, 0.75 * L * smooth(0, 0.25, u)); } }
    this.edge(i, x, y, z, inn ? AQUA : GOLD);
  }
  /** 落点不在画里：贴着边上给一枚大箭头 */
  private edge(i: PaintIn, x: number, y: number, z: number, col: string) {
    const ok = this.pr(x, y, z), m = 14, [st, sr, sb, sl] = this.safe as [number, number, number, number]; if (ok && this.x > m && this.x < this.w - m && this.y > m && this.y < this.h - m) return; const e = this.E, vx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, d = -(e[2]! * x + e[6]! * y + e[10]! * z + e[14]!), cx = this.w / 2, cy = this.h / 2, tx = ok ? this.x - cx : Math.sign(vx) * this.w, ty = ok ? this.y - cy : d < 0 ? this.h * 0.35 : 0, hx = cx - 40 * this.u - (tx > 0 ? sr : sl), hy = cy - 46 * this.u - (ty > 0 ? sb : st), q = Math.min(hx / Math.max(1, Math.abs(tx)), hy / Math.max(1, Math.abs(ty))), a = Math.atan2(ty, tx), g = this.g, R = 21 * this.u * (1 + 0.1 * Math.sin(this.t * 9)); void i;
    g.save(); g.translate(cx + tx * q, cy + ty * q); g.rotate(a); for (const o of [-0.95, 0]) { g.beginPath(); g.moveTo(R * (o - 0.5), -R); g.lineTo(R * (o + 0.15), -R); g.lineTo(R * (o + 0.95), 0); g.lineTo(R * (o + 0.15), R); g.lineTo(R * (o - 0.5), R); g.lineTo(R * (o + 0.3), 0); g.closePath(); g.globalAlpha = 0.6; g.strokeStyle = NAVY; g.lineWidth = 5; g.stroke(); this.fill(col, o ? 0.6 : 1); } g.restore();
  }

  // ───── 擦掉轮廓 ─────
  private cutFish(i: PaintIn) { const f = i.s.fish!, L = i.draw * 0.42, cp = Math.cos(f.pitch), dx = -Math.sin(f.yaw) * cp, dy = Math.sin(f.pitch), dz = -Math.cos(f.yaw) * cp, B = i.body, g = this.g; if (f.y < -1.4 || !this.pr(B.x, B.y, B.z)) return; const w = i.draw * 0.3 * this.m; g.beginPath(); if (this.pr(B.x + dx * L, B.y + dy * L, B.z + dz * L)) g.moveTo(this.x, this.y); if (this.pr(B.x - dx * L, B.y - dy * L, B.z - dz * L)) g.lineTo(this.x, this.y); g.globalAlpha = 0.6; g.lineWidth = w * 1.25; g.stroke(); g.globalAlpha = 1; g.lineWidth = w; g.stroke(); }
  private cutBoat(i: PaintIn) {
    const { s, tip, mouth } = i, b = s.boat, y = i.sea(b.x, b.z) + b.hop, ya = b.yaw + b.spin, fx = -Math.sin(ya), fz = -Math.cos(ya), rx = -fz, rz = fx, g = this.g; let n = 0; const put = (f: number, r: number, up: number) => { if (this.pr(b.x + fx * f + rx * r, y + up, b.z + fz * f + rz * r)) { this.hx[n] = clamp(this.x, -3e3, 6e3); this.hy[n++] = clamp(this.y, -3e3, 6e3); } };
    for (const up of [0.02, 0.62]) { put(2.75, 0, up * 1.5); for (const d of [-1, 1]) { put(1.6, 0.55 * d, up * 1.2); put(0, 0.8 * d, up); put(-1.6, 0.74 * d, up); put(-2.4, 0.6 * d, up * 1.3); } } put(-0.7, 0.3, 1.1); put(-0.7, -0.3, 1.1); if (n > 2) { this.hull(n); g.globalAlpha = 1; g.lineWidth = 5; g.stroke(); g.fill(); }
    // 人：从脚到头顶一根粗胶囊。压得越狠整个人越往船外躺平（没给人头的位置时照这个估）
    const hang = b.lean * (s.phase === 'fight' ? 1 : s.phase === 'air' ? 0.8 : s.phase === 'caught' ? 0.35 : 0.65), out = hang * 2.05, foot = hang * 0.55, hx = i.head ? i.head.x : b.x + fx * 0.8 + rx * out, hy = i.head ? i.head.y : y + 2.1 - 1.05 * Math.abs(hang), hz = i.head ? i.head.z : b.z + fz * 0.8 + rz * out; if (this.pr(b.x + fx * 0.8 + rx * foot, y + 0.75, b.z + fz * 0.8 + rz * foot)) { g.beginPath(); g.moveTo(this.x, this.y); if (this.pr(hx, hy, hz)) { g.lineTo(this.x, this.y); ink.px = this.x; ink.py = this.y; g.lineWidth = this.m * (i.head ? 0.8 : 0.8 + 0.35 * Math.abs(b.lean)); g.stroke(); } }
    if (s.line.mode === 'tight' && this.pr(tip.x, tip.y, tip.z)) { g.beginPath(); g.moveTo(this.x, this.y); if (this.pr(mouth.x, mouth.y, mouth.z)) { g.lineTo(this.x, this.y); g.lineWidth = 7; g.stroke(); } }
  }
  /** 一把点的外轮廓 */
  private hull(n: number) {
    const X = this.hx, Y = this.hy, I = this.hi, g = this.g; I.length = 0; for (let k = 0; k < n; k++) I.push(k); I.sort((a, b) => X[a]! - X[b]! || Y[a]! - Y[b]!); const H: number[] = [], c = (o: number, a: number, b: number) => (X[a]! - X[o]!) * (Y[b]! - Y[o]!) - (Y[a]! - Y[o]!) * (X[b]! - X[o]!), run = (k: number, lo: number) => { while (H.length >= lo + 2 && c(H[H.length - 2]!, H[H.length - 1]!, k) <= 0) H.pop(); H.push(k); };
    for (const k of I) run(k, 0); const lo = H.length - 1; for (let k = I.length - 2; k >= 0; k--) run(I[k]!, lo); g.beginPath(); H.forEach((k, q) => (q ? g.lineTo(X[k]!, Y[k]!) : g.moveTo(X[k]!, Y[k]!))); g.closePath();
  }

  // ───── 绕着鱼的光弧 ─────
  /** 一片彗星似的弧：从 a0 走到 a1，尾巴细、头上厚，靠近镜头的一侧更厚。q 是压扁多少 */
  private blade(x: number, y: number, r: number, q: number, a0: number, a1: number, w: number, tail = 0.12) { const g = this.g, n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 7)), W = (k: number) => { const u = k / n, a = lerp(a0, a1, u); return w * (tail + (1 - tail) * Math.pow(u, 1.25)) * Math.min(1, (n - k) * 0.7 + 0.12) * (0.8 + 0.3 * Math.sin(a)); }; g.beginPath(); for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n), R = r + W(k) * 0.5; g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R * q); } for (let k = n; k >= 0; k--) { const a = lerp(a0, a1, k / n), R = r - W(k) * 0.5; g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R * q); } g.closePath(); }
  private oval(x: number, y: number, r: number, q: number) { this.g.beginPath(); this.g.ellipse(x, y, r, r * q, 0, 0, TAU); }
  /** 光圈合到几成：闪光一涨一落，涨到顶就是合上那一刻；没劲了以后就是蓄了几成 */
  private halo(i: PaintIn) {
    const { s, body: B, rdt } = i, f = s.fish!, g = this.g, U = this.u, dz = s.phase === 'dizzy'; if (!this.pr(B.x, B.y, B.z)) return; let x = this.x, y = this.y; const m = this.m, cp = Math.cos(f.pitch), L = i.draw / 2, c = i.cam.matrixWorld.elements, el = Math.abs(c[13]! - B.y) / Math.max(1, Math.hypot(c[12]! - B.x, c[13]! - B.y, c[14]! - B.z)); this.q = damp(this.q, f.y > 0.7 ? 1 : clamp(el * 1.7, 0.55, 0.95), 7, rdt);
    let r = i.draw * 0.24 * m; for (const d of [-L, L]) if (this.pr(B.x - Math.sin(f.yaw) * cp * d, B.y + Math.sin(f.pitch) * d, B.z - Math.cos(f.yaw) * cp * d)) r = Math.max(r, Math.hypot(this.x - x, (this.y - y) / this.q)); r = clamp(r * 1.16 + 9 * U, 34 * U, Math.min(this.h * 0.44, this.w * 0.42)); this.r = damp(this.r, r, 7, rdt); this.ringK = damp(this.ringK, 1, 5, rdt); this.lag = Math.max(f.stamina, this.lag - rdt * 0.3);
    const heat = s.line.heat, hot = smooth(0.42, 0.85, heat), n = Math.floor(this.t * 28), jit = hot * hot * 5 * U; x += (hash(n) - 0.5) * jit; y += (hash(n + 7) - 0.5) * jit; const R = this.r * (1.6 - 0.6 * back(this.ringK)), q = this.q, top = -Math.PI * 0.62, W = clamp(this.r * 0.15, 7.5 * U, 16 * U); ink.x = x; ink.y = y; ink.r = R;
    // 沉在水里时淡下去，让位给拔河的提示
    const deep = f.act === 'dive' && f.phase === 'go' ? 0.35 : 1, A = Math.min(1, this.ringK * 1.6) * deep;
    if (!dz) {
      this.oval(x, y, R, q); g.globalAlpha = 0.3 * A; g.strokeStyle = NAVY; g.lineWidth = 4; g.stroke(); g.globalAlpha = 0.45 * A; g.strokeStyle = WHITE; g.lineWidth = 1.2; g.stroke(); const end = top + TAU * 0.985 * clamp(f.stamina), low = f.stamina < 0.3;
      if (this.lag > f.stamina + 0.004) { this.blade(x, y, R, q, end - 0.05, top + TAU * 0.985 * clamp(this.lag), W * 0.8, 0.8); this.fill(WHITE, 0.9 * A); }
      if (f.stamina > 0.005) { this.blade(x, y, R, q, top, end, W + 3.5); this.fill(NAVY, 0.42 * A); const gr = g.createLinearGradient(x - R, y - R * q, x + R, y + R * q); gr.addColorStop(0, low ? '#ff7a3d' : '#7f8cff'); gr.addColorStop(0.5, low ? GOLD : AQUA); gr.addColorStop(1, low ? '#fff0a8' : '#b6fff4'); this.blade(x, y, R, q, top, end, W); g.globalAlpha = A; g.fillStyle = gr; g.fill(); g.globalAlpha = 1; this.star(x + Math.cos(end) * R, y + Math.sin(end) * R * q, W * (0.95 + 0.2 * Math.sin(this.t * 9)), WHITE, A); }
    } else for (let k = 0; k < 3; k++) { const a = this.t * (1.5 + 5 * s.charge) + (k * TAU) / 3; this.blade(x, y, R, q, a, a + 1.55, W + 3.5); this.fill(NAVY, 0.4); this.blade(x, y, R, q, a, a + 1.55, W); this.fill(GOLD); }
    // 线热：朝着竿的那一侧噼啪冒红电，越热越长
    if (hot > 0.01 && this.pr(i.tip.x, i.tip.y, i.tip.z)) { const a = Math.atan2((this.y - y) / q, this.x - x), half = 0.4 + hot * 1.9, k1 = Math.ceil(half * 13); for (const e of [0, 1]) { g.beginPath(); for (let k = 0; k <= k1; k++) { const t = lerp(a - half, a + half, k / k1), o = R + W * 0.9 + (hash(n * (1 + e) + k * 3) - 0.35) * (6 + 15 * hot) * Math.sin((k / k1) * Math.PI) * U; g.lineTo(x + Math.cos(t) * o, y + Math.sin(t) * o * q); } g.globalAlpha = 0.45 * hot; g.strokeStyle = NAVY; g.lineWidth = (e ? 2 : 5) * U + 3; g.stroke(); g.globalAlpha = hot; g.strokeStyle = e ? (heat > 0.8 && n & 1 ? WHITE : '#ffb03f') : RED; g.lineWidth = (e ? 1.6 : 4.5) * U; g.stroke(); g.globalAlpha = 1; }
      if (s.line.mode === 'tight') { const x0 = this.x, y0 = this.y; if (this.pr(i.mouth.x, i.mouth.y, i.mouth.z)) for (let k = 0; k < 7; k++) { const h0 = hash(Math.floor(this.t * 16) + k * 5.3), u = (k + h0) / 7, px = lerp(x0, this.x, u), py = lerp(y0, this.y, u), an = h0 * TAU * 3, l = (4 + 9 * hash(k + n)) * hot * U; g.beginPath(); g.moveTo(px - Math.cos(an) * l, py - Math.sin(an) * l); g.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); g.globalAlpha = hot; g.strokeStyle = k & 1 ? RED : '#ffb03f'; g.lineWidth = 2.2 * U; g.stroke(); g.globalAlpha = 1; } } }
    // 往鱼身上收的那一圈
    const far = clamp((Math.min(this.w, this.h) * 0.45) / R, 1.35, 2.3), wait = f.act === 'leap' && this.spent !== 'leap' && f.flash <= 0 && (f.phase === 'tell' || (f.phase === 'go' && f.vy > 0)), up = f.flash >= this.flash - 1e-4, ripe = dz ? s.charge : f.flash > 0 ? (up ? f.flash : 1) : 0, on = dz || f.flash > 0; const full = dz ? s.charge >= 1 : f.flash > 0.88; if (full && !this.shut) this.pop = 0; this.shut = full || (this.shut && on && !dz); if (this.flash > 0 && f.flash <= 0) this.spent = f.act; else if (f.act !== this.spent) this.spent = ''; this.flash = dz ? 0 : f.flash; ink.ripe = on ? ripe : 0; ink.go = s.want.whip;
    if (wait) { this.oval(x, y, R * far, 1); g.setLineDash([3, 11]); g.lineDashOffset = -this.t * 30; this.stroke(GOLD, 3, 0.8); g.setLineDash([]); }
    else if (on) { const shut = ripe > 0.94, rr = R * lerp(far, 1, dz ? ripe : smooth(0, 1, ripe)), fade = dz ? 1 : up ? 1 : clamp(f.flash * 1.6), col = shut ? WHITE : GOLD; if (!dz || s.charge > 0.02) { this.oval(x, y, rr, lerp(1, q, ripe)); g.globalAlpha = 0.45 * fade; g.strokeStyle = NAVY; g.lineWidth = lerp(5, 17, ripe) * U; g.stroke(); g.globalAlpha = fade; g.strokeStyle = col; g.lineWidth = lerp(3, 12, ripe) * U * (shut && n & 1 ? 1.3 : 1); g.stroke(); g.globalAlpha = 1; }
      if (!shut) for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * TAU) / 4, o = rr + 13 * U, z = 7 * U; g.beginPath(); g.moveTo(x + Math.cos(a) * (o - z), y + Math.sin(a) * (o - z)); g.lineTo(x + Math.cos(a + 0.12) * (o + z), y + Math.sin(a + 0.12) * (o + z)); g.lineTo(x + Math.cos(a - 0.12) * (o + z), y + Math.sin(a - 0.12) * (o + z)); g.closePath(); this.fill(GOLD, fade * ripe); } }
    // 合上那一下，往外炸一圈
    if (this.pop < 0.35) { const k = this.pop / 0.35, z = 1 - k; for (let e = 0; e < 12; e++) { const a = (e * TAU) / 12 + 0.13, r0 = R * (1.12 + k * 0.7), r1 = r0 + (18 + 22 * (e & 1)) * U * z; g.beginPath(); g.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.lineTo(x + Math.cos(a + 0.05) * r0, y + Math.sin(a + 0.05) * r0); g.lineTo(x + Math.cos(a - 0.05) * r0, y + Math.sin(a - 0.05) * r0); g.closePath(); this.fill(e & 1 ? WHITE : GOLD, z); } }
  }
  /** 鱼旁边的提示：键帽加一个字，头几回才有；往下扎时头顶一摞往上拔的箭头 */
  private cues(i: PaintIn) {
    const { s } = i, f = s.fish!, U = this.u, dz = s.phase === 'dizzy'; if ((f.daze > 0 || dz) && ink.on) for (let k = 0; k < 3; k++) { const a = this.t * 5 + (k * TAU) / 3; this.star(ink.x + Math.cos(a) * ink.r * 0.55, ink.y - ink.r * this.q * 0.72 + Math.sin(a) * ink.r * 0.14, (6.5 + 1.5 * Math.sin(a)) * U, GOLD); }
    const full = dz && s.charge >= 1, go = !dz && f.flash > 0.02 && s.phase === 'fight', dive = s.phase === 'fight' && f.act === 'dive' && (f.phase === 'tell' || f.phase === 'go'); this.cue = damp(this.cue, dz || go || dive ? 1 : 0, 14, i.rdt); if (this.cue < 0.05) return;
    if (dive) { if (!this.pr(f.x, i.sea(f.x, f.z), f.z)) return; let x = this.x; if (Math.abs(x - ink.px) < 74 * U) x = ink.px + (x < ink.px || ink.px > this.w - 150 * U ? -78 : 78) * U; x = clamp(x, 50 * U, this.w - 50 * U); const pull = ink.hold, sh = pull ? (hash(Math.floor(this.t * 24)) - 0.5) * 4 * U : 0, n = 4, g0 = 21 * U, y0 = Math.max(this.y - 20 * U, n * g0 + 60 * U), g = this.g; for (let k = 0; k < n; k++) { const lit = clamp(f.k * n - k), w = Math.pow(Math.max(0, Math.sin((this.t * 1.6 - k * 0.22) * Math.PI)), 3), W = (25 + 3 * k) * U, H = 14 * U, T = 11 * U, y = y0 - k * g0 - (pull ? f.k * 10 * U + w * 3 : w * 6 * U); g.beginPath(); g.moveTo(x + sh - W, y + H); g.lineTo(x + sh, y); g.lineTo(x + sh + W, y + H); g.lineTo(x + sh + W, y + H - T); g.lineTo(x + sh, y - T); g.lineTo(x + sh - W, y + H - T); g.closePath(); g.globalAlpha = 0.5 * this.cue; g.strokeStyle = NAVY; g.lineWidth = 5; g.stroke(); this.fill(lit > 0 ? AQUA : GOLD, this.cue * (lit > 0 ? 0.55 + 0.45 * lit : pull ? 0.5 : 0.7 + 0.3 * w)); if (lit >= 1) { g.lineWidth = 1.5; g.strokeStyle = WHITE; g.stroke(); } }
      if (!pull) { const out = x < ink.px ? -1 : 1, kx = x + (x + out * 110 * U > this.w || x + out * 110 * U < 0 ? -out : out) * 66 * U; this.key(kx, y0 - 12 * U, 22 * U, Math.sin(this.t * 8) > 0, GOLD, this.cue); this.say('按住', kx, y0 - 48 * U, 25 * U, GOLD, this.cue); } return; }
    if (!ink.teach || !ink.on) return; const off = ink.r * 1.3 + 46 * U; { const room = (d: number) => (d < 0 ? ink.x : this.w - ink.x) - off - 44 * U - (Math.sign(ink.px - ink.x) === d && Math.abs(ink.px - ink.x) < off + 90 * U ? 160 * U : 0); const keep = this.cue < 0.4 ? 0 : this.side * 70 * U; this.side = room(1) + keep > room(-1) ? 1 : -1; }
    const x = clamp(ink.x + this.side * off, 44 * U, this.w - 44 * U), let1 = full || (go && s.want.whip);
    // 正好落在人身上就抬到头顶上去，头顶没地方就挪到脚下
    let y = clamp(ink.y, 76 * U, this.h - 40 * U); if (Math.abs(x - ink.px) < 66 * U && y > ink.py - 62 * U && y < ink.py + 130 * U) y = ink.py > 146 * U ? ink.py - 66 * U : ink.py + 150 * U; this.cueY = this.cue < 0.4 ? y : damp(this.cueY, y, 16, i.rdt); y = clamp(this.cueY, 76 * U, this.h - 40 * U);
    if (dz && !full) { this.key(x, y, 23 * U, ink.hold || Math.sin(this.t * 9) > 0, GOLD, this.cue); this.say('按住', x, y - 38 * U, 26 * U, GOLD, this.cue); } else if (let1) { this.key(x, y - 5 * U, 24 * U, false, WHITE, 1); this.say('松！', x, y - 42 * U, (32 + 4 * Math.sin(this.t * 26)) * U, WHITE, 1); }
  }
  /** 手里那个大键：键盘是空格键帽，鼠标、手柄、触屏各有各的样子。down 是按下去的样子 */
  private key(x: number, y: number, r: number, down: boolean, col: string, a: number) {
    const g = this.g, k = ink.kind, d = down ? r * 0.2 : 0; g.lineWidth = 3; g.strokeStyle = NAVY; const box = (w: number, h: number, q: number, yy: number) => { g.beginPath(); g.roundRect(x - w, yy - h, w * 2, h * 2, q); };
    if (k === 'key' && !ink.mouse) { box(r * 1.5, r * 0.66, r * 0.3, y + r * 0.26); g.globalAlpha = a; g.stroke(); this.fill(DEEP[col] ?? NAVY, a); box(r * 1.5, r * 0.62, r * 0.3, y - r * 0.06 + d); this.fill(col, a); g.beginPath(); g.moveTo(x - r * 0.6, y - r * 0.12 + d); g.lineTo(x - r * 0.6, y + r * 0.14 + d); g.lineTo(x + r * 0.6, y + r * 0.14 + d); g.lineTo(x + r * 0.6, y - r * 0.12 + d); g.globalAlpha = a; g.lineWidth = r * 0.14; g.stroke(); g.globalAlpha = 1; return; }
    if (k === 'key') { box(r * 0.72, r, r * 0.7, y); g.globalAlpha = a; g.stroke(); this.fill(WHITE, a); g.beginPath(); g.moveTo(x, y - r); g.arc(x - r * 0.02, y - r * 0.3, r * 0.7, -Math.PI / 2, Math.PI, true); g.lineTo(x, y - r * 0.3); g.closePath(); this.fill(down ? AQUA : col === WHITE ? GOLD : col, a); g.globalAlpha = a; g.lineWidth = 2; g.beginPath(); g.moveTo(x - r * 0.72, y - r * 0.28); g.lineTo(x + r * 0.72, y - r * 0.28); g.moveTo(x, y - r); g.lineTo(x, y - r * 0.28); g.stroke(); g.globalAlpha = 1; return; }
    g.beginPath(); g.arc(x, y + r * 0.2, r, 0, TAU); g.globalAlpha = a; g.stroke(); this.fill(DEEP[col] ?? NAVY, a); g.beginPath(); g.arc(x, y - r * 0.08 + d, r * 0.96, 0, TAU); this.fill(col, a); if (k === 'pad') { g.globalAlpha = a; g.fillStyle = NAVY; g.font = `900 ${r * 1.1}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A', x, y + d); } else { g.beginPath(); g.arc(x, y - r * 0.08 + d, r * (down ? 0.42 : 0.6), 0, TAU); g.globalAlpha = a; g.lineWidth = r * 0.14; g.stroke(); } g.globalAlpha = 1;
  }
  private say(t: string, x: number, y: number, size: number, col: string, a: number) { const g = this.g; g.font = `900 ${size}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = a; g.strokeStyle = NAVY; g.lineWidth = size * 0.26; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); g.globalAlpha = 1; }
  private star(x: number, y: number, r: number, col: string, a = 1) { const g = this.g; g.beginPath(); for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4, q = k & 1 ? r * 0.34 : r; g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.closePath(); g.globalAlpha = 0.4 * a; g.lineWidth = 3; g.strokeStyle = NAVY; g.stroke(); this.fill(col, a); }

  // ───── 松着的线 ─────
  /** 一条有重量的飘带：甩出去时一道波沿着线传，脱钩后钩子弹开、线打着卷回竿尖。到手里之后一根都没有 */
  private ribbon(i: PaintIn) {
    const { s, tip, mouth } = i, m = s.line.mode, R = this.rope, a = s.air, air = s.phase === 'air'; if (!air || (m !== 'loose' && m !== 'reel' && !this.free)) { this.roped = false; this.free = 0; if (this.ping < 0.4) this.pong(); return; } const w = Math.min(i.rdt, 0.05), dt = w * (0.3 + 0.7 * s.slow);
    if (!this.roped) { this.roped = true; this.ropeT = 0; this.free = 0; const dx = mouth.x - tip.x, dz = mouth.z - tip.z, l = Math.hypot(dx, dz) || 1; R.forEach((q, n) => { const u = n / (N - 1), e = Math.sin(u * Math.PI); q.p.lerpVectors(tip, mouth, u); q.p.y += e * 0.4; q.l.copy(q.p); q.o.copy(q.p); const k = Math.sin(u * Math.PI * 3) * 0.13; q.o.y -= k + e * 0.05; q.o.x -= (-dz / l) * k * 0.8; q.o.z -= (dx / l) * k * 0.8; }); } this.ropeT += dt;
    // 快落到手里了还连着：先脱钩，接住的那一刻人和鱼之间干干净净
    // 按真实时间走：慢动作里也是「嗖」的一下
    const go = !!a?.steal?.go, near = !!a && !a.over && !go && a.dur - a.t < 0.34 && Math.abs(a.off) < a.r * 1.3; if (!this.free && (m === 'reel' || near)) { this.free = 1e-3; this.ping = 0; this.pingAt.copy(R[N - 1]!.p); const e = R[N - 1]!; V.subVectors(tip, e.p).normalize(); e.o.copy(e.p).addScaledVector(V, -0.12); e.o.y -= 0.1; } if (this.free) this.free = Math.min(1, this.free + w / 0.42);
    const free = this.free > 0, k = this.free, taut = go ? smooth(0.66, 0.84, a!.t / a!.dur) : 0, L = free ? Math.max(0.03, Math.pow(1 - k, 1.25)) * Math.max(1, tip.distanceTo(this.pingAt)) * 0.9 : tip.distanceTo(mouth) * lerp(1.18, 1, taut) + lerp(1.2, 0, taut), seg = L / (N - 1), floor = i.sea(s.boat.x, s.boat.z) + 0.06;
    for (const q of R) { const vx = q.p.x - q.o.x, vy = q.p.y - q.o.y, vz = q.p.z - q.o.z; q.o.copy(q.p); q.p.x += vx * 0.982; q.p.y += vy * 0.982 - (free ? 2.4 : 4.4) * dt * dt; q.p.z += vz * 0.982; if (q.p.y < floor) q.p.y = floor; }
    // 线有点硬挺，不会折出尖角
    for (let it = 0; it < 12; it++) { R[0]!.p.copy(tip); if (!free) R[N - 1]!.p.copy(mouth); for (let n = 0; n < N - 1; n++) { const a0 = R[n]!.p, b0 = R[n + 1]!.p; V.subVectors(b0, a0); const d = V.length() || 1e-6, e = (d - seg) / d; if (e < 0 && !free && !taut) continue; V.multiplyScalar(e * 0.5); if (n > 0) a0.add(V); if (n < N - 2 || free) b0.sub(V); } for (let n = 1; n < N - 1; n++) { V.addVectors(R[n - 1]!.p, R[n + 1]!.p).multiplyScalar(0.5).sub(R[n]!.p); R[n]!.p.addScaledVector(V, 0.22); } }
    // 收完了，这一趟再不画线
    if (this.free >= 1) { if (this.ping < 0.4) this.pong(); return; }
    // 沿着线传的波；脱钩后换成打卷
    const c = i.cam.matrixWorld.elements, amp = free ? 0.2 * (1 - k) : 0.42 * Math.exp(-this.ropeT * 1.1) * (1 - taut), X = this.hx, Y = this.hy, g = this.g, W: number[] = this.hi; W.length = 0; for (let n = 0; n < N; n++) { const u = n / (N - 1), q = R[n]!, e = Math.min(1, u * 5) * (free ? 0.5 + 0.5 * u : Math.min(1, (1 - u) * 5)), ph = free ? u * 24 - k * 30 : u * 15 - this.ropeT * 13, sx = Math.cos(ph) * amp * e * (free ? 1 : 0.35), sy = Math.sin(ph) * amp * e, x = q.p.x + c[0]! * sx + c[4]! * sy, y = q.p.y + c[1]! * sx + c[5]! * sy, z = q.p.z + c[2]! * sx + c[6]! * sy; q.l.lerp(V.set(x, y, z), 1 - Math.exp(-(free ? 30 : 14) * w)); W.push(this.pr(x, y, z) ? clamp(this.m * 0.017, 1, 3.4) : 0); X[n] = this.x; Y[n] = this.y; }
    const al = free ? 1 - k * k * 0.8 : 1, silk = free ? 0.1 : 0.17 * Math.exp(-this.ropeT * 0.4); if (W.every((q) => q > 0) && silk > 0.02) { g.beginPath(); for (let n = 0; n < N; n++) g.lineTo(X[n]!, Y[n]!); let ok = true; for (let n = N - 1; n >= 0; n--) { const l = R[n]!.l; if (!this.pr(l.x, l.y, l.z)) { ok = false; break; } g.lineTo(this.x, this.y); } if (ok) this.fill('#dff6ff', silk); }
    for (const under of [1, 0]) for (let n = 0; n < N - 1; n++) { if (!W[n] || !W[n + 1]) continue; g.beginPath(); const mx = n ? (X[n - 1]! + X[n]!) / 2 : X[0]!, my = n ? (Y[n - 1]! + Y[n]!) / 2 : Y[0]!; g.moveTo(mx, my); g.quadraticCurveTo(X[n]!, Y[n]!, (X[n]! + X[n + 1]!) / 2, (Y[n]! + Y[n + 1]!) / 2); if (n === N - 2) g.lineTo(X[N - 1]!, Y[N - 1]!); g.globalAlpha = al * (under ? 0.3 : 0.95); g.strokeStyle = under ? NAVY : go ? '#ffd9e6' : '#fbfeff'; g.lineWidth = W[n]! * (go ? 1.35 : 1) + (under ? 2 : 0); g.stroke(); } g.globalAlpha = 1;
    if (free && W[N - 1]) this.barb(X[N - 1]!, Y[N - 1]!, clamp(W[N - 1]! * 4.2, 5, 12) * (1 - 0.5 * k), this.t * 26, al); if (this.ping < 0.4) this.pong();
  }
  /** 钩子 */
  private barb(x: number, y: number, r: number, a: number, al: number) { const g = this.g; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r * 0.4); g.arc(-r * 0.55, r * 0.4, r * 0.55, 0, Math.PI); g.lineTo(-r * 0.8, r * 0.05); g.globalAlpha = al * 0.5; g.strokeStyle = NAVY; g.lineWidth = r * 0.34 + 3; g.stroke(); g.globalAlpha = al; g.strokeStyle = GOLD; g.lineWidth = r * 0.34; g.stroke(); g.restore(); g.globalAlpha = 1; }
  /** 脱钩那一下「叮」：一圈小光芒 */
  private pong() { const p = this.pingAt, k = this.ping / 0.4, g = this.g, U = this.u; if (!this.pr(p.x, p.y, p.z)) return; const x = this.x, y = this.y; for (let e = 0; e < 8; e++) { const a = (e * TAU) / 8 + 0.3, r0 = (10 + 30 * k) * U, r1 = r0 + 13 * U * (1 - k); g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); this.stroke(e & 1 ? GOLD : WHITE, 2.6 * U, 1 - k); } this.star(x, y, 15 * U * (1 - k), WHITE, 1 - k); }
  /** 边上的速度线：细长的楔子 */
  private speed(k: number) { if (k < 0.06) return; const g = this.g, cx = this.w / 2, cy = this.h * 0.45, R = Math.hypot(this.w, this.h) * 0.5; g.fillStyle = WHITE; for (const l of this.lines) { const u = (l.k + this.t * l.v * 1.9) % 1, r0 = R * lerp(0.76, 1.08, u), r1 = r0 + R * 0.2 * k, c = Math.cos(l.a), s = Math.sin(l.a), w = 1.6 * this.u; g.globalAlpha = 0.4 * clamp(k) * Math.sin(u * Math.PI); g.beginPath(); g.moveTo(cx + c * r0, cy + s * r0); g.lineTo(cx + c * r1 - s * w, cy + s * r1 + c * w); g.lineTo(cx + c * r1 + s * w, cy + s * r1 - c * w); g.fill(); } g.globalAlpha = 1; }
}
