// 帆与旗：全船的布并进一份动态几何，CPU 逐帧算（不足两千点），阴影、系在帆角上的绳子才能严丝合缝。
import * as THREE from 'three';
import type { RGB } from '../../core/types';
import { clamp, damp, smooth, wrapPi } from '../../core/math';
import { K, Mesher, paint, type Paint } from './mesh';
import { COL, WD } from './parts';

/** up 升帆 0..1；ang 帆桁摆角（>0 偏右舷）；belly 鼓向与程度 -1..1；flut 抖动；wa 风去向相对船尾的角；wk 风力 0..1 */
export interface SailState { up: number; ang: number; belly: number; flut: number; wa: number; wk: number; t: number }
export interface SailDef { nu: number; nv: number; at(u: number, v: number, s: SailState, o: THREE.Vector3): THREE.Vector3; p: Paint; size: [number, number]; col?: (u: number, v: number) => RGB; tint?: (u: number, v: number) => number; spars: { n: number; seg?: number; r: (t: number, s: SailState) => number; p: Paint; at(t: number, s: SailState, o: THREE.Vector3): THREE.Vector3 }[]; flag?: boolean }
const PI = Math.PI, sin = Math.sin, cos = Math.cos;

export function junkSail(o: { x?: number; z: number; base: number; W: number; H: number; nb: number; ahead?: number; rake?: number; col: RGB; peak?: number; patch?: number }): SailDef {
  const { W, H, nb } = o, ahead = o.ahead ?? 0.22, S = nb * 0.11, pk = o.peak ?? 0.55;
  const at = (u: number, v: number, s: SailState, q: THREE.Vector3) => {
    const e = s.up, up = Math.max(0, v - (1 - e)), hh = v * S + up * (H - S), ext = clamp((v - (1 - e)) * nb + (e > 0.99 ? 1 : 0)), w = W * (1 - 0.2 * v * v - 0.1 * (1 - v) * (1 - v)), tl = 0.03 + pk * Math.pow(v, 1.9) * (0.15 + 0.85 * e), a = -ahead * W * (1 - 0.25 * v) + w * u * cos(tl);
    const y = o.base + hh + w * u * sin(tl), sp = Math.abs(sin(PI * v * nb)), su = sin(PI * Math.pow(clamp(u), 0.75));
    const b = (s.belly * W * (0.07 * su * (0.45 + 0.55 * sin(PI * Math.min(1, v * 1.1))) + 0.036 * sp * su) + s.flut * 0.045 * W * sin(u * 8 + v * 6 - s.t * 8.5) * u * (0.3 + sp)) * ext + (1 - ext) * sp * 0.13 * (sin(v * nb * PI) > 0 ? 1 : -1) * (0.7 + 0.3 * sin(u * 23 + v * 31));
    const g = s.ang * (1 + 0.2 * v * ext), zz = o.z + (o.rake ?? 0) * (y - o.base); return q.set((o.x ?? 0) + a * sin(g) + b * cos(g) + 0.16 * Math.sign(s.ang || 1) * cos(g), y, zz + a * cos(g) - b * sin(g));
  };
  return { nu: 12, nv: nb * 3, at, size: [W, H], p: paint(K.CLOTH, o.col, 0.92, 0, 0.75), col: (u, v) => { const i = Math.min(nb - 1, Math.floor(v * nb * 0.999)), k = 0.86 + 0.28 * (Math.abs(sin(i * 12.9 + 4)) % 1), pt = o.patch && Math.abs(sin(i * 7.7 + Math.floor(u * 3.99) * 3.1)) > 0.93 ? 0.72 : 1; return [o.col[0] * k * pt, o.col[1] * k * pt * 0.99, o.col[2] * k * (pt < 1 ? 1.5 : 1)]; }, tint: (u, v) => 1 - 0.34 * Math.pow(1 - Math.abs(sin(PI * v * nb)), 6) - 0.15 * Math.pow(Math.abs(u * 2 - 1), 8),
    spars: Array.from({ length: nb + 1 }, (_, i) => ({ n: 6, seg: 5, p: WD(i % nb ? COL.bamboo : COL.dark, 0.6), r: (t: number) => (i % nb ? 0.036 : 0.07) * (W / 6) ** 0.5 * (1.1 - 0.3 * t), at: (t: number, s: SailState, q: THREE.Vector3) => at(-0.03 + t * 1.06, i / nb, s, q) })) };
}
export function gaffSail(o: { z: number; base: number; luff: number; boom: number; gaff: number; peak: number; rake: number; col: RGB; mark?: (u: number, v: number) => RGB | null }): SailDef {
  const at = (u: number, v: number, s: SailState, q: THREE.Vector3) => {
    const e = s.up, th = o.base + 0.34 + (o.luff - 0.34) * e, pk = o.peak * (0.03 + 0.97 * e), gx = u * o.gaff * cos(pk), gy = th + u * o.gaff * sin(pk), bx = u * o.boom, by = o.base + 0.05 * u; let a = bx + (gx - bx) * v, y = by + (gy - by) * v; const rz = o.rake * (y - o.base); a += sin(PI * v) * 0.22 * u * u * e;
    const b = s.belly * o.boom * 0.125 * sin(PI * Math.pow(clamp(u), 0.72)) * Math.pow(sin(PI * clamp(v, 0.02, 0.98)), 0.75) * e + s.flut * 0.2 * sin(u * 7 + v * 6 - s.t * 9) * u * sin(PI * v) * e + (1 - e) * 0.13 * sin(v * 15.7) * (0.75 + 0.25 * sin(u * 19)); y -= (1 - e) * 0.1 * sin(PI * v) * Math.abs(sin(u * 9.4));
    const g = s.ang * (1 + 0.28 * v * e); return q.set(a * sin(g) + b * cos(g), y, o.z + rz + a * cos(g) - b * sin(g));
  };
  const wd = WD(COL.teak, 0.42, 0.25);
  return { nu: 14, nv: 14, at, size: [o.boom, o.luff], p: paint(K.CLOTH, o.col, 0.9, 0, 0.8), col: (u, v) => { const m = o.mark?.(u, v); if (m) return m; const k = 0.93 + 0.09 * (Math.abs(sin(Math.floor(v * 9) * 5.1)) % 1); return [o.col[0] * k, o.col[1] * k, o.col[2] * k]; }, tint: (u, v) => 1 - 0.12 * Math.pow(Math.abs(u * 2 - 1), 10) - 0.16 * Math.pow(Math.abs(((v * 9) % 1) * 2 - 1), 24),
    spars: [{ n: 8, seg: 7, p: wd, r: (t) => 0.07 - 0.02 * Math.abs(t - 0.4), at: (t, s, q) => { at(-0.02 + t * 1.05, 0, s, q); q.y -= 0.07; return q; } }, { n: 6, seg: 7, p: wd, r: (t) => 0.062 - 0.02 * t, at: (t, s, q) => { at(-0.02 + t * 1.06, 1, s, q); q.y += 0.06; return q; } }] };
}
export function jib(o: { tack: [number, number, number]; head: [number, number, number]; foot: number; clewY: number; col: RGB }): SailDef {
  const L = Math.hypot(o.head[1] - o.tack[1], o.head[2] - o.tack[2]);
  const at = (u: number, v: number, s: SailState, q: THREE.Vector3) => {
    const e = s.up, x0 = o.tack[0] + (o.head[0] - o.tack[0]) * v, y0 = o.tack[1] + (o.head[1] - o.tack[1]) * v, z0 = o.tack[2] + (o.head[2] - o.tack[2]) * v, k = u * Math.pow(1 - v, 0.94) * Math.max(0.012, e), g = s.ang * 0.72, a = k * o.foot, b = s.belly * o.foot * 0.13 * sin(PI * Math.pow(clamp(u), 0.7)) * Math.pow(1 - v, 0.6) * (0.35 + 0.65 * smooth(0, 0.35, v)) * e + s.flut * 0.12 * u * (1 - v) * sin(u * 6 + v * 8 - s.t * 10) * e;
    return q.set(x0 + a * sin(g) + b * cos(g), y0 + (o.clewY - o.tack[1]) * k, z0 + a * cos(g) - b * sin(g));
  };
  return { nu: 10, nv: 16, at, size: [o.foot, L], p: paint(K.CLOTH, o.col, 0.9, 0, 0.8), tint: (u, v) => 1 - 0.16 * Math.pow(Math.abs(((v * 8 + u) % 1) * 2 - 1), 24), spars: [{ n: 10, seg: 6, p: paint(K.CLOTH, o.col, 0.92), r: (t, s) => 0.014 + 0.075 * (1 - s.up) * Math.sqrt(1 - t * 0.9) * smooth(0, 0.04, t), at: (t, s, q) => at(0, t, s, q) }] };
}
/** 不系舟的帆：挂在弧光里的一片薄翼，收起时缩成一道边 */
export function leafSail(o: { arc: (t: number, q: THREE.Vector3) => THREE.Vector3; w: number; col: RGB }): SailDef {
  const at = (u: number, v: number, s: SailState, q: THREE.Vector3) => {
    const t = 0.1 + v * 0.88; o.arc(t, q); const w = o.w * Math.pow(sin(PI * Math.pow(v, 0.72)), 0.85) * u * (0.03 + 0.97 * s.up), b = s.belly * w * 0.42 * sin(PI * 0.55 * u) + s.flut * 0.1 * u * u * s.up * sin(v * 9 - s.t * 4) + 0.03 * s.up * sin(v * 5 + s.t * 1.3) * u, g = s.ang * 0.5 * u;
    q.y -= w * 0.74 * cos(g); q.z -= w * 0.62 * cos(g); q.x += b + w * sin(g); return q;
  };
  return { nu: 10, nv: 22, at, size: [o.w, 5], p: paint(K.CLOTH, o.col, 0.55, 0, 1), tint: (u, v) => 1 - 0.3 * Math.pow(Math.abs(((v * 11 + u * 1.6) % 1) * 2 - 1), 12), spars: [] };
}
export function pennant(o: { at: [number, number, number]; len: number; h: number; tail?: number; col: RGB; mast?: boolean }): SailDef {
  return { flag: true, nu: 12, nv: 2, size: [o.len, o.h], p: paint(K.CLOTH, o.col, 0.9, 0, 0.7), spars: [], at: (u, v, s, q) => { const w = 0.35 + 0.65 * s.wk, dr = (1 - s.wk) * (1 - s.wk) * 1.1, a = u * o.len, g = s.wa, f = sin(u * 7.5 - s.t * (5 + 6 * w)) * 0.13 * o.len * u * (0.35 + 0.65 * u) * w, wd = o.tail ? 1 - u * o.tail * (1 - 0 * v) : 1; const c = cos(dr), d = sin(dr); return q.set(o.at[0] + a * c * sin(g) + f * cos(g), o.at[1] + (v - 0.5) * o.h * wd - a * d + sin(u * 5 - s.t * 4) * 0.03 * u, o.at[2] + a * c * cos(g) - f * sin(g)); } };
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3();
/** 一条船的全部帆旗 */
export class SailSet {
  geo: THREE.BufferGeometry; s: SailState = { up: 1, ang: 0.35, belly: 0.6, flut: 0, wa: 0.3, wk: 0.4, t: 0 };
  private items: { d: SailDef; b: number; sp: { b: number; n: number; seg: number; k: number }[] }[] = []; private side = 1;
  constructor(public defs: SailDef[], private det = 1) {
    const m = new Mesher(5);
    for (const d of defs) {
      const it = { d, b: 0, sp: [] as { b: number; n: number; seg: number; k: number }[] }, nu = this.n(d.nu), nv = this.n(d.nv);
      m.use(d.p); it.b = m.grid(nu, nv, (u, v) => { d.at(u, v, this.s, _p); return [_p.x + 1e-4 * u, _p.y + 1e-4 * v, _p.z]; }, { uv: (u, v) => [u * d.size[0], v * d.size[1]], col: d.col, tint: d.tint });
      d.spars.forEach((sp, k) => { const seg = sp.seg ?? 6; m.use(sp.p); it.sp.push({ k, n: sp.n, seg, b: m.grid(sp.n, seg, (u, v) => { sp.at(u, this.s, _p); const r = 0.05; return [_p.x + r * cos(v * 6.2832), _p.y + r * sin(v * 6.2832), _p.z + u * 1e-3]; }, { wrapV: true, uv: (u, v) => [u * d.size[0], v * 0.3] }) }); });
      this.items.push(it);
    }
    this.geo = m.build(); const nv = m.p.length / 3; this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); for (const k of ['position', 'normal']) (this.geo.getAttribute(k) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.write(); this.geo.computeBoundingSphere(); this.geo.boundingSphere!.radius *= 1.6;
  }
  private n(x: number) { return Math.max(2, Math.round(x * this.det)); }
  point(i: number, u: number, v: number, o: THREE.Vector3) { return this.defs[i]!.at(u, v, this.s, o); }
  /** wx、wz：船体坐标系里的视风（吹去的方向，m/s） */
  update(t: number, dt: number, sail: number, wx: number, wz: number) {
    const s = this.s, w = Math.hypot(wx, wz), off = Math.atan2(Math.abs(wx), wz); if (Math.abs(wx) > 0.12 * w + 0.2) this.side = wx > 0 ? 1 : -1; // 换舷有迟滞，不在正顺风时乱跳
    const mag = 0.1 + 1.12 * Math.pow(off / PI, 1.35); s.t = t; s.up = damp(s.up, sail, 1.6, dt); if (Math.abs(s.up - sail) < 0.004) s.up = sail;
    s.ang = damp(s.ang, this.side * mag, 1.5, dt); const luff = 1 - smooth(0.25, 0.7, off); s.belly = damp(s.belly, this.side * clamp(0.22 + w / 9, 0, 1.15) * (1 - luff * 0.75), 1.8, dt); s.flut = damp(s.flut, clamp(luff + 0.12 + w * 0.012), 2, dt);
    s.wa += wrapPi(Math.atan2(wx, wz) - s.wa) * (1 - Math.exp(-3 * dt)); s.wk = damp(s.wk, clamp(w / 9), 2, dt); this.write();
  }
  private write() {
    const P = this.geo.getAttribute('position') as THREE.BufferAttribute, N = this.geo.getAttribute('normal') as THREE.BufferAttribute, p = P.array as Float32Array, n = N.array as Float32Array, s = this.s;
    for (const { d, b, sp } of this.items) {
      const nu = this.n(d.nu), nv = this.n(d.nv), w = nv + 1;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { d.at(i / nu, j / nv, s, _p); _p.toArray(p, (b + i * w + j) * 3); }
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u0 = (b + Math.max(0, i - 1) * w + j) * 3, u1 = (b + Math.min(nu, i + 1) * w + j) * 3, v0 = (b + i * w + Math.max(0, j - 1)) * 3, v1 = (b + i * w + Math.min(nv, j + 1)) * 3;
        const ax = p[u1]! - p[u0]!, ay = p[u1 + 1]! - p[u0 + 1]!, az = p[u1 + 2]! - p[u0 + 2]!, bx = p[v1]! - p[v0]!, by = p[v1 + 1]! - p[v0 + 1]!, bz = p[v1 + 2]! - p[v0 + 2]!;
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z) || 1, k = (b + i * w + j) * 3; n[k] = x / l; n[k + 1] = y / l; n[k + 2] = z / l;
      }
      for (const q of sp) { const def = d.spars[q.k]!;
        for (let i = 0; i <= q.n; i++) {
          const t = i / q.n; def.at(Math.max(0, t - 0.02), s, _p); def.at(Math.min(1, t + 0.02), s, _t).sub(_p).normalize(); def.at(t, s, _p); _n.set(0, 1, 0).addScaledVector(_t, -_t.y); if (_n.lengthSq() < 0.02) _n.set(0, 0, 1).addScaledVector(_t, -_t.z); _n.normalize(); _b.crossVectors(_t, _n); const r = def.r(t, s) * (i === 0 || i === q.n ? 0.72 : 1);
          for (let j = 0; j <= q.seg; j++) { const a = (j / q.seg) * 6.283185, ca = cos(a), sa = sin(a), k = (q.b + i * (q.seg + 1) + j) * 3; _q.copy(_b).multiplyScalar(ca).addScaledVector(_n, sa); n[k] = _q.x; n[k + 1] = _q.y; n[k + 2] = _q.z; p[k] = _p.x + _q.x * r; p[k + 1] = _p.y + _q.y * r; p[k + 2] = _p.z + _q.z * r; }
        } }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
}
