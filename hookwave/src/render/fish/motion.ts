// 动作：每帧在 CPU 上积分 22 个脊柱节点（弧长不变），着色器只管跟着弯。所有动作都写成「目标通道」，再各自阻尼趋近，于是动作之间天然有过渡和余势。
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import type { FishAnim } from '../../sim/fight/api';
import type { FishPose } from '../api';
import { NODES, type FishUniforms } from './skin';
import type { Spec } from './spec';
/** 通道：尾拍幅、频，C 弯、S 弯、头甩，俯仰弯、扭转，刚体俯仰 / 偏航 / 横滚，张嘴、鳃、鼓、收鳍，胸鳍抬、后收、扑幅，辉光、隐去、伸缩，前后 / 上下位移，触须摆幅，颤 */
const CH = ['amp', 'freq', 'bend', 'sb', 'head', 'arch', 'twist', 'pitch', 'yaw', 'roll', 'jaw', 'gill', 'puff', 'fold', 'pec', 'sweep', 'flap', 'glow', 'fade', 'len', 'dz', 'dy', 'tent', 'shiver'] as const;
type Ch = Record<(typeof CH)[number], number>;
const zero = (): Ch => ({ amp: 1, freq: 1, bend: 0, sb: 0, head: 0, arch: 0, twist: 0, pitch: 0, yaw: 0, roll: 0, jaw: 0, gill: 0, puff: 0, fold: 0, pec: 0, sweep: 0, flap: 0.12, glow: 0, fade: 1, len: 1, dz: 0, dy: 0, tent: 1, shiver: 0 });
const pulse = (x: number) => { x -= Math.floor(x); return x < 0.18 ? Math.sin((x / 0.18) * Math.PI * 0.5) : Math.pow(1 - (x - 0.18) / 0.82, 1.6); };
/** 动作 → 目标通道。t 为动作开始后的秒数；各动作先有预备再发力。k 为趋近速率 */
function act(a: FishAnim, t: number, sg: number, c: Ch, long: boolean, m: string): number {
  const w = (f: number) => Math.sin(t * TAU * f); let k = 12;
  switch (a) {
    case 'dash': if (t < 0.34) { const e = smooth(0, 0.28, t); c.bend = 1.75 * sg * e; c.amp = 0.15; c.pec = 0.35; c.sweep = -0.45; c.dz = 0.05 * e; c.gill = 0.6; k = 15; } else { const e = Math.exp(-(t - 0.34) * 0.7); c.amp = 1.45 + 0.55 * e; c.freq = 2 + 1.5 * e; c.bend = -0.5 * sg * e * e; c.sweep = 0.75; c.pec = -0.3; c.fold = 0.95; c.len = 1.03 + 0.04 * e; c.dz = -0.07 * e; c.jaw = 0.12; c.flap = 0.02; k = 22; } break;
    case 'turn': { const e = smooth(0, 0.4, t); c.bend = sg * (1.35 * e + 0.2 * w(0.9)); c.roll = sg * 0.62 * e; c.amp = 0.8; c.freq = 1.35; c.pec = 0.45; c.sweep = -0.35; c.head = sg * 0.35 * e; break; }
    case 'dive': if (t < 0.3) { c.arch = -0.55; c.pitch = 0.22; c.amp = 0.4; c.pec = 0.5; } else { c.pitch = -0.95; c.arch = 0.5 * Math.exp(-(t - 0.3) * 1.6); c.amp = 1.5; c.freq = 1.8; c.fold = 0.7; c.sweep = 0.5; k = 9; } break;
    case 'rise': if (t < 0.25) { c.pitch = -0.2; c.arch = 0.4; } else { c.pitch = 0.75; c.arch = -0.35 * Math.exp(-(t - 0.25) * 1.5); c.amp = 1.3; c.freq = 1.6; c.pec = 0.3; k = 9; } break;
    case 'leap': if (t < 0.42) { const e = smooth(0, 0.36, t); c.sb = 0.75 * sg * e; c.arch = -0.5 * e; c.amp = 0.35; c.freq = 0.7; c.fold = 0.5; c.pitch = 0.18 * e; } else { const x = t - 0.42; c.sb = 0; c.bend = sg * 1.25 * Math.sin(x * 11) * (0.55 + 0.45 * Math.exp(-x)); c.arch = 0.75 * smooth(0, 0.35, x); c.twist = sg * 0.9 * Math.sin(x * 5.5); c.roll = sg * 0.55 * Math.sin(x * 5.5 - 0.6); c.amp = 0.6; c.freq = 2.2; c.jaw = 0.55; c.gill = 0.9; c.fold = -0.25; c.pec = 0.7; c.flap = 0.35; k = 20; } break;
    case 'shake': { const e = smooth(0, 0.25, t), f = long ? 2.4 : 3.6; c.head = 0.95 * e * w(f); c.bend = -0.55 * e * Math.sin(t * TAU * f - 0.9); c.twist = 0.35 * e * w(f); c.jaw = 0.75 * e; c.gill = 1; c.fold = -0.25; c.amp = 0.45; c.pec = 0.35; c.dy = 0.02 * w(f * 2); k = 34; break; }
    case 'roll': { const e = smooth(0.12, 0.5, t); c.roll = sg * (t < 0.2 ? -0.5 : (t - 0.2) * TAU * 0.85); c.twist = sg * (t < 0.2 ? 0.3 : -1.15 * e); c.sb = 0.35 * e; c.amp = 1.1; c.freq = 1.5; c.fold = 0.55; c.sweep = 0.5; c.jaw = 0.25; k = 16; break; }
    case 'coil': { const e = smooth(0, 0.75, t); c.bend = sg * (long ? 5.4 : 2.1) * e; c.arch = long ? 0.5 * e : 0; c.amp = 0.25; c.freq = 0.6; c.fold = -0.3; c.shiver = 0.35 * e; c.jaw = 0.15; k = 7; break; }
    case 'charge': if (t < 0.45) { const e = smooth(0, 0.4, t); c.sb = 0.55 * sg * e; c.dz = 0.09 * e; c.fold = -0.35; c.pec = 0.5; c.gill = 0.9; c.amp = 0.3; c.head = 0.12 * w(3); } else { c.dz = -0.07; c.jaw = 0.62 + 0.3 * w(1.4); c.amp = 1.6; c.freq = 2.2; c.fold = 0.35; c.pitch = 0.06; c.len = 1.04; c.sweep = 0.45; k = 20; } break;
    case 'puff': { const e = smooth(0.08, 0.5, t), over = 1 + 0.18 * Math.exp(-Math.max(0, t - 0.4) * 5) * Math.sin(t * 22); c.puff = e * (0.62 * over + 0.05 * w(1.1)); c.jaw = t < 0.35 ? 0.7 : 0.18; c.gill = 0.8 * e; c.amp = 0.35; c.freq = 1.2; c.fold = -0.5; c.pec = 0.4; c.flap = 0.5; c.len = 1 - 0.05 * e; k = 16; break; }
    case 'cling': { const e = smooth(0, 0.4, t); c.amp = 0.16; c.freq = 0.7; c.gill = 0.95 * e; c.fold = -0.35; c.pec = -0.35; c.sweep = -0.4; c.dy = -0.03 * e; c.arch = 0.22 * e; c.bend = 0.3 * sg * e; c.shiver = 0.25; c.puff = 0.08 * e; k = 8; break; }
    case 'glow': c.glow = smooth(0, 0.5, t) * (0.7 + 0.3 * w(2.4)); c.amp = 0.5; c.shiver = 0.45; c.fold = -0.3; c.arch = -0.18; c.len = 1.02; c.gill = 0.5; k = 10; break;
    case 'open': { const e = smooth(0.1, 0.55, t); c.jaw = 1.05 * e; c.gill = 1.1 * e; c.pitch = 0.12 * e; c.arch = -0.2 * e; c.amp = 0.4; c.freq = 0.7; c.pec = 0.35; c.sweep = -0.4; c.fold = -0.3; k = 9; break; }
    case 'vanish': { const e = smooth(0.05, 0.35, t); c.fade = lerp(1, 0.1 + 0.08 * w(5), e); c.len = 1 + 0.14 * e; c.amp = 1.5; c.freq = 2.4; c.fold = 0.9; c.sweep = 0.7; k = 14; break; }
    case 'sing': { const p = Math.max(0, w(0.8)); c.jaw = 0.18 + 0.5 * p; c.gill = 0.4 + 0.5 * p; c.puff = 0.05 + 0.07 * p; c.pitch = 0.16; c.arch = -0.28 - 0.12 * w(0.8); c.amp = 0.45; c.freq = 0.6; c.glow = 0.3 + 0.4 * p; c.fold = -0.35 * p; c.pec = 0.35 * w(0.4); c.shiver = 0.15 * p; k = 7; break; }
    case 'breathe': { const p = 0.5 - 0.5 * Math.cos(t * TAU * 0.5); c.gill = 1.1 * p; c.puff = 0.12 * p; c.jaw = 0.5 * (1 - p) * smooth(0, 0.2, t); c.amp = 0.4; c.freq = 0.55; c.pec = 0.3 * p; c.len = 1 - 0.02 * p; c.fold = -0.25 * p; k = 9; break; }
    case 'spin': { const e = smooth(0, 0.5, t); c.bend = sg * (long ? 2.8 : 1.7) * e; c.roll = sg * 0.85 * e; c.amp = 1.05; c.freq = 1.7; c.sweep = 0.3; c.fold = 0.3; k = 8; break; }
    case 'slam': { const T = 1.5, x = t % T; if (x < 0.55) { const e = smooth(0, 0.45, x); c.arch = m === 'whale' ? 1.1 * -e : -0.5 * e; c.bend = m === 'whale' ? 0 : 1.5 * sg * e; c.pitch = -0.22 * e; c.roll = 0.3 * sg * e; c.amp = 0.1; k = 10; } else { const e = Math.exp(-(x - 0.55) * 3.2); c.arch = m === 'whale' ? 1.25 * e : 0.5 * e; c.bend = m === 'whale' ? 0 : -1.9 * sg * e; c.pitch = 0.18 * e; c.roll = -0.45 * sg * e; c.amp = 0.6; k = 30; } c.jaw = 0.2; c.gill = 0.6; break; }
    case 'limp': c.amp = 0.25; c.freq = 0.3; k = 4; break;
  }
  return k;
}
const HORSE = [[0, -0.42], [0.12, -0.4], [0.19, 0.12], [0.27, 1.02], [0.38, 1.5], [0.5, 1.72], [0.6, 1.62], [0.72, 1.8], [0.8, 3.0], [0.9, 5.4], [1, 9.2]];
const horse = (s: number) => { let i = 0; while (i < HORSE.length - 2 && s > HORSE[i + 1][0]) i++; const a = HORSE[i], b = HORSE[i + 1], t = clamp((s - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], t * t * (3 - 2 * t) * 0.5 + t * 0.5); };
export class Motion {
  cur = zero(); private tgt = zero(); ph = 0; phR = 0; phT = 0; phL = 0; private phB = 0; t = 0; private name: FishAnim = 'swim'; private own = 0; private rollA = 0; private twitch = 0; private next = 1.5; private rng: Rng;
  private base: Float32Array; private yaw = new Float32Array(NODES); private pit = new Float32Array(NODES); private long: boolean; private turn = 0; private speed = 0; private limp = 0;
  readonly m: string;
  constructor(readonly S: Spec, readonly u: FishUniforms, readonly inner: THREE.Object3D, readonly mouthAt: { s: number; p: [number, number, number] }) {
    this.m = S.swim.mode; this.rng = new Rng(S.seed); this.ph = this.rng.range(0, 6); this.phR = this.rng.range(0, 6); this.long = ['angui', 'ribbon'].includes(this.m) && S.h < 0.14;
    this.base = Float32Array.from({ length: NODES }, (_, i) => (S.plan === 'horse' ? horse(i / (NODES - 1)) : S.plan === 'jelly' ? 1.18 : 0));
  }
  update(dt: number, p: FishPose): void {
    const S = this.S, m = this.m, u = this.u, c = this.tgt, q = this.cur, L = S.len; dt = Math.min(dt, 0.1); this.t += dt;
    const a = p.anim ?? 'swim'; if (a !== this.name) { this.name = a; this.own = 0; } else this.own += dt;
    const t = p.animT ?? this.own, sg = Math.abs(p.turn) > 0.05 ? Math.sign(p.turn) : (S.seed & 1) * 2 - 1; // 横向动作的方向跟着转向走
    Object.assign(c, ZERO); const k = act(a, t, sg, c, this.long, m), K = 1 - Math.exp(-k * dt);
    if (S.look.glow && a !== 'swim' && a !== 'limp' && a !== 'turn' && a !== 'vanish') c.glow = Math.max(c.glow, 0.45 * smooth(0, 0.35, t) * (0.35 + 0.65 * Math.exp(-Math.max(0, t - 1) * 0.9))); // 出招时发光纹跟着亮起来再缓缓落下：缓起缓落，不闪
    this.turn += (p.turn - this.turn) * (1 - Math.exp(-6 * dt)); this.speed += (p.speed - this.speed) * (1 - Math.exp(-5 * dt)); this.limp += ((p.limp ?? 0) - this.limp) * (1 - Math.exp(-3.2 * dt));
    if (a !== 'turn' && a !== 'spin' && a !== 'coil') c.bend += clamp(this.turn, -1.5, 1.5) * (this.long ? 1.1 : 0.85);
    const lp = this.limp; if (lp > 0.01) { // 翻白：脊背松下来，隔一会儿抽一下
      this.next -= dt; if (this.next < 0) { this.twitch = 1; this.next = this.rng.range(1.4, 3.4); } this.twitch *= Math.exp(-3.4 * dt); const w = this.twitch;
      c.amp = lerp(c.amp, 0.22 + w * 1.5, lp); c.freq = lerp(c.freq, 0.35 + w * 1.7, lp); c.jaw = lerp(c.jaw, 0.42 + 0.1 * Math.sin(this.t * 1.3), lp); c.fold = lerp(c.fold, 0.6, lp); c.arch = lerp(c.arch, -0.35, lp); c.gill = lerp(c.gill, 0.35, lp); c.pec = lerp(c.pec, 0.7, lp); c.head += 0.12 * w * lp; c.tent = lerp(c.tent, 0.5, lp); c.dy += lp * 0.02 * Math.sin(this.t * 1.1); c.bend = lerp(c.bend, 0.3 * sg, lp);
    }
    const rollT = c.roll; c.roll = 0; for (const n of CH) q[n] += (c[n] - q[n]) * K; this.rollA += a === 'roll' ? (rollT - this.rollA) * K : (Math.atan2(Math.sin(rollT - this.rollA), Math.cos(rollT - this.rollA))) * (1 - Math.exp(-Math.min(k, 9) * dt));
    const hurt = p.hurt ?? 0, sh = Math.sin(this.t * 71) * (q.shiver * 0.06 + hurt * 0.16);
    // 频率随体长变慢（大鱼慢摆才显大），随速度变快
    const cruise = 1.4 * Math.sqrt(L), r = clamp(this.speed / cruise, 0, 2.4), f = S.swim.freq * clamp(1.75 * Math.pow(L, -0.42), 0.13, 5) * (0.42 + 0.62 * r) * q.freq, A = S.swim.amp * (0.5 + 0.5 * Math.min(1.35, r)) * q.amp;
    this.ph += f * TAU * dt; this.phR += dt * TAU * clamp(1.15 * Math.pow(L, -0.3), 0.25, 2.4) * (0.7 + 0.3 * r) * (m === 'horse' ? 3 : 1); this.phT += dt * TAU * clamp(0.42 * Math.pow(L, -0.25), 0.12, 0.8) * (0.8 + 0.5 * r); this.phL += dt * TAU * clamp(1.1 * Math.pow(L, -0.4), 0.18, 2) * (0.2 + 1.2 * Math.min(1, r)) * q.freq; this.phB += dt * clamp(0.55 * Math.pow(L, -0.35), 0.1, 1) * (0.55 + 0.6 * r) * q.freq;
    const vert = m === 'whale' || m === 'flat', kk = S.swim.k * TAU, a0 = S.swim.a0, a1 = S.swim.a1, len = q.len;
    for (let i = 0; i < NODES; i++) {
      const s = i / (NODES - 1); let sl = 0; // 横移曲线的斜率 → 该处转角
      if (m === 'ostra' || m === 'thunni') { const e = m === 'ostra' ? smooth(S.end - 0.16, S.end + 0.02, s) : smooth(0.35, 0.95, s); sl = (a1 * (m === 'ostra' ? 9 : 5.4) * e * Math.sin(kk * s - this.ph) + a0 * 4 * Math.sin(-this.ph - 0.6)) * A; }
      else { const am = a0 + a1 * s * s, d = 2 * a1 * s, x = kk * s - this.ph; sl = (d * Math.sin(x) + am * kk * Math.cos(x)) * A; }
      let y = vert ? 0 : Math.atan(sl), pi = this.base[i] + (vert ? -Math.atan(sl) : 0);
      const hd = Math.max(0, 1 - s / Math.max(0.16, S.gill * 1.3)); y += q.bend * (0.5 - s) + q.sb * Math.sin(TAU * s) + (q.head + sh) * hd * hd - sh * 0.6 * s; pi += -q.arch * (0.5 - s) + (S.plan === 'horse' ? 0.1 * Math.sin(this.phT * 0.7 + s * 3) * (0.3 + s) + (a === 'coil' ? 2.2 * smooth(0.55, 1, s) * smooth(0, 0.7, t) : 0) : 0);
      this.yaw[i] = y; this.pit[i] = pi;
    }
    const sa = u.uSpA.value, sb = u.uSpB.value, ds = len / (NODES - 1); let x = 0, y = 0, z = 0, mx = 0, my = 0, mz = 0;
    for (let i = 0; i < NODES; i++) {
      if (i) { const ya = (this.yaw[i] + this.yaw[i - 1]) / 2, pa = (this.pit[i] + this.pit[i - 1]) / 2, cp = Math.cos(pa); x += Math.sin(ya) * cp * ds; y -= Math.sin(pa) * ds; z += Math.cos(ya) * cp * ds; }
      const s = i / (NODES - 1); sa[i].set(x, y, z, q.twist * (s - 0.4) + (S.plan === 'flat' ? Math.PI / 2 : 0)); sb[i].set(this.yaw[i], this.pit[i], 1 / Math.sqrt(len), 1 / Math.sqrt(len)); const w = S.plan === 'horse' ? 1 : 1.2 - s; mx += x * w; my += y * w; mz += z * w;
    }
    let W = 0; for (let i = 0; i < NODES; i++) W += S.plan === 'horse' ? 1 : 1.2 - i / (NODES - 1); const zc = S.plan === 'horse' || S.plan === 'jelly' ? 0 : -0.5 + this.zMean();
    for (const v of sa) { v.x -= mx / W; v.y -= my / W; v.z += zc - mz / W; }
    if (m === 'jet') { const j = pulse(this.phB * 1.6); for (let i = 0; i < NODES; i++) { const s = i / (NODES - 1), e = 1 - 0.16 * j * Math.exp(-((s - 0.28) ** 2) / 0.03); sb[i].z *= e; sb[i].w *= e; } }
    const wing = m === 'raji' || m === 'paddle' ? 1 : 0, fl = wing ? Math.sin(this.ph * 0.8) : 0;
    if (m === 'raji') u.uWi.value.set((0.1 + 0.075 * r) * S.swim.amp * Math.min(1.5, q.amp), 5.2, this.ph * 0.8, S.w / 2);
    u.uPh.value.set(this.phR, this.phT, this.phL, m === 'bell' ? 0.3 * pulse(this.phB) + 0.02 * q.puff : 0);
    const brake = clamp(this.turn, -1, 1) * 0.4, wag = 0.22 * Math.sin(this.phR * 0.55) * (1 - Math.min(1, r * 0.6)); // 慢游时胸鳍轻划，转弯时内侧鳍张开当舵
    u.uPec.value.set(q.pec + wag + Math.max(0, brake) + (m === 'paddle' ? fl * 0.62 : 0), q.pec + wag + Math.max(0, -brake) + (m === 'paddle' ? fl * 0.62 : 0), q.sweep + 0.25 * Math.min(1, r * 0.5) + (m === 'paddle' ? 0.35 * Math.cos(this.ph * 0.8) : 0), q.flap);
    const br = 0.5 + 0.5 * Math.sin(this.t * TAU * clamp(0.75 * Math.pow(L, -0.3), 0.12, 1.4)); // 平时鳃和嘴也在呼吸
    u.uMo.value.set(S.mouth.open * clamp(q.jaw + 0.05 * br + (p.jaw ?? 0) + (S.P.gape ?? (S.plan === 'angler' ? 0.2 : 0)), 0, 1.35), S.h * 0.085 * clamp(q.gill + 0.16 * br, 0, 1.3), q.puff + 0.012 * br, clamp(q.fold, -0.45, 1)); u.uHi.value.z = 1 + 0.5 * Math.min(1, r); u.uHi.value.w = q.tent * (m === 'crab' ? Math.min(1, 0.15 + r) : 1);
    u.uFb.value.w = hurt; u.uFade.value = q.fade;
    const o = this.inner; o.rotation.set(q.pitch, q.yaw, (p.roll ?? 0) + this.rollA + lp * Math.PI * 0.94 + sh * 0.5, 'YXZ'); o.position.set(sh * 0.1 * L, q.dy * L, q.dz * L); o.scale.setScalar(L);
  }
  private zMean() { let s = 0, w = 0; for (let i = 0; i < NODES; i++) { const x = i / (NODES - 1); s += x * (1.2 - x); w += 1.2 - x; } return s / w; }
  /** 静止时某点（s 处截面偏移 off）的 inner 局部坐标 */
  point(s: number, off: [number, number, number], out: THREE.Vector3): THREE.Vector3 {
    const x = clamp(s) * (NODES - 1), i = Math.min(NODES - 2, Math.floor(x)), f = x - i, A = this.u.uSpA.value, B = this.u.uSpB.value; E.set(lerp(B[i].y, B[i + 1].y, f), lerp(B[i].x, B[i + 1].x, f), lerp(A[i].w, A[i + 1].w, f), 'YXZ');
    return out.set(off[0], off[1], off[2] - (clamp(s) - 0.5)).applyEuler(E).add(V.set(lerp(A[i].x, A[i + 1].x, f), lerp(A[i].y, A[i + 1].y, f), lerp(A[i].z, A[i + 1].z, f)));
  }
}
const ZERO = zero(), E = new THREE.Euler(), V = new THREE.Vector3();
