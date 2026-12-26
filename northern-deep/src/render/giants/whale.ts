// 巨鲸捏形：玄英与鲲共用。u 从吻端 0 到尾柄 1，局部坐标头朝 -z、背朝 +y，长度单位随 L。
import * as THREE from 'three';
import { clamp, smooth } from '../../core/math';
import { Mold, fbm, mix, v3, type Dab, type V3 } from './kit';

export interface WhaleShape { L: number; /** 半宽、背高、腹深（米） */ W: number; T: number; B: number; /** 背上隆起 */ hump?: number; /** 粗糙度（米） */ bump?: number; seed?: number }
/** 某处截面的半宽、背高、腹深 */
export function section(s: WhaleShape, u: number): [number, number, number] {
  const nose = Math.pow(1 - Math.pow(1 - clamp(u / 0.3), 2.3), 0.62), q = clamp((u - 0.44) / 0.56), tail = 1 - 0.945 * Math.pow(q, 1.35) * (2 - Math.pow(q, 1.2)), k = Math.min(nose, 1) * Math.max(tail, 0.03);
  return [s.W * k * (0.94 + 0.06 * Math.cos(u * 9)), s.T * Math.pow(k, 0.92) * (1 + (s.hump ?? 0) * Math.exp(-Math.pow((u - 0.42) / 0.12, 2)) - 0.1 * Math.exp(-Math.pow((u - 0.1) / 0.06, 2))), s.B * Math.pow(k, 0.85) * (1 + 0.16 * Math.exp(-Math.pow((u - 0.24) / 0.13, 2)))];
}
/** 身体表面一点。a 为环向角：0 在右舷，π/2 在背 */
export function skinAt(s: WhaleShape, u: number, a: number, o: THREE.Vector3, out = 0) {
  const [w, t, b] = section(s, u), c = Math.cos(a), n = Math.sin(a), h = n > 0 ? t : b, x = Math.sign(c) * Math.pow(Math.abs(c), 0.86) * w, y = Math.sign(n) * Math.pow(Math.abs(n), n > 0 ? 0.95 : 0.8) * h, l = Math.hypot(x, y) || 1; return o.set(x + (x / l) * out, y + (y / l) * out, (u - 0.5) * s.L);
}
/** 嘴缝的环向角：从吻端往后弯下去 */
const mouth = (u: number) => -0.1 - 0.55 * smooth(0.04, 0.24, u) + 0.5 * smooth(0.2, 0.27, u);
export function whaleBody(m: Mold, s: WhaleShape, nu: number, nv: number, dab: (p: THREE.Vector3, u: number, a: number) => Dab) {
  const g = s.bump ?? s.L * 0.004, k = 26 / s.L, sd = s.seed ?? 3, cut = (u: number, a: number) => { const d = Math.abs(a) > Math.PI / 2 ? Math.PI - Math.abs(a) : Math.abs(a), e = (a < 0 ? -d : d) - mouth(u); return u < 0.27 ? Math.exp(-(e * e) / 0.0022) * smooth(0.27, 0.23, u) : 0; };
  m.grid(nu, nv, (t, v, o) => { const u = Math.pow(t, 1.12), a = -Math.PI + v * Math.PI * 2; skinAt(s, u, a, o); const n = fbm(o.x * k, o.y * k, o.z * k, 4, sd) - 0.5, r = n * g * 3 * smooth(0, 0.05, u) - cut(u, a) * s.W * 0.07; skinAt(s, u, a, o, r); }, (p, t, v) => { const u = Math.pow(t, 1.12), a = -Math.PI + v * Math.PI * 2, d = dab(p, u, a), c = 1 - 0.75 * cut(u, a); return { ...d, c: [d.c[0]! * c, d.c[1]! * c, d.c[2]! * c] }; }, { wrap: true });
}
/** 薄片（尾叶、胸鳍）：s 从根到梢 0..1，c 前缘到后缘 0..1。返回中面点，厚度另给 */
export interface Blade { at: (s: number, c: number, o: THREE.Vector3) => void; /** 根部厚度 */ th: number; nu: number; nv: number }
export function blade(m: Mold, b: Blade, dab: (p: THREE.Vector3, s: number, c: number) => Dab, flip = false) {
  const p = v3(), q = v3(), r = v3(), n = v3(); m.grid(b.nu, b.nv, (s, v, o) => { const top = v < 0.5, c = top ? v * 2 : 2 - v * 2; b.at(s, c, p); b.at(Math.min(1, s + 0.01), c, q); b.at(s, Math.min(1, c + 0.01), r); if (c > 0.985) { b.at(s, c - 0.01, r); r.sub(p).negate(); } else r.sub(p); if (s > 0.985) { b.at(s - 0.01, c, q); q.sub(p).negate(); } else q.sub(p); n.crossVectors(r, q); const l = n.length(); if (l > 1e-9) n.divideScalar(l); else n.set(0, 1, 0); const t = b.th * 0.5 * Math.pow(1 - s, 0.8) * Math.pow(Math.max(0, 4 * c * (1 - c)), 0.5) * (c < 0.4 ? 1.15 : 1) + b.th * 0.02; o.copy(p).addScaledVector(n, (top ? 1 : -1) * t * (flip ? -1 : 1)); }, (o, s, v) => dab(o, s, v < 0.5 ? v * 2 : 2 - v * 2), { wrap: true, flip });
}
/** 月牙尾叶。side ±1，z0 尾柄末端 */
export const fluke = (L: number, side: number, z0: number, nu: number, nv: number): Blade => ({ th: L * 0.012, nu, nv, at: (s, c, o) => { const sp = L * 0.16, ch = L * 0.105 * Math.pow(1 - s, 0.62) * (1 + 0.25 * Math.sin(s * 3)) + L * 0.002; o.set(side * (L * 0.006 + sp * s), L * 0.012 * Math.sin(s * 2.2), z0 - L * 0.028 + L * 0.075 * Math.pow(s, 1.5) + ch * (c - 0.12)); } });
/** 胸鳍：从肩下斜伸出去。hang 下垂角 */
export const pectoral = (L: number, side: number, root: V3, len: number, chord: number, hang: number, nu: number, nv: number): Blade => ({ th: L * 0.014, nu, nv, at: (s, c, o) => { const h = hang - 0.35 * s, x = len * s * Math.cos(h), y = -len * Math.sin(h) * s, ch = chord * (0.75 + 0.5 * Math.sin(Math.pow(s, 0.8) * 2.7)) * Math.pow(1 - s, 0.35) + L * 0.002; o.set(root[0] * side + side * x, root[1] + y, root[2] + len * 0.42 * Math.pow(s, 1.35) + ch * (c - 0.35)); } });
export { mix };
