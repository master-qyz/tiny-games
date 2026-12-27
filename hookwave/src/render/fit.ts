// 取景：把一条鱼的身子装进画面，并和钓手错开。纯几何，不碰相机，搏鱼镜头（fightview.ts）拿来修机位。
import * as THREE from 'three';
/** 鱼的身子在世界里的六个点：嘴尖、尾鳍上下、背、腹、尾梢 */
export type Hull = readonly THREE.Vector3[];
export const newHull = (): THREE.Vector3[] => Array.from({ length: 6 }, () => new THREE.Vector3());
/** L 体长，hh 半身高；鱼头朝本地 −Z */
export function hullOf(m: THREE.Matrix4, L: number, hh: number, out: THREE.Vector3[]): Hull {
  out[0]!.set(0, 0, -L * 0.5); out[1]!.set(0, hh, L * 0.5); out[2]!.set(0, -hh, L * 0.5); out[3]!.set(0, hh * 1.25, 0); out[4]!.set(0, -hh * 1.1, 0); out[5]!.set(0, 0, L * 0.56); for (const p of out) p.applyMatrix4(m); return out;
}
/** 视线正切坐标里的外框（x 右 y 上，与视角无关），z 是平均纵深 */
export interface Box { x0: number; x1: number; y0: number; y1: number; z: number }
export const newBox = (): Box => ({ x0: 0, x1: 0, y0: 0, y1: 0, z: 1 });
const D = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), Q = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const basis = (pos: THREE.Vector3, look: THREE.Vector3) => { D.subVectors(look, pos).normalize(); R.crossVectors(D, UP).normalize(); U.crossVectors(R, D); };
export function boxOf(pos: THREE.Vector3, look: THREE.Vector3, pts: Hull, o: Box): Box {
  basis(pos, look); o.x0 = o.y0 = 1e9; o.x1 = o.y1 = -1e9; o.z = 0;
  for (const p of pts) { Q.subVectors(p, pos); const z = Math.max(0.35, Q.dot(D)), x = Q.dot(R) / z, y = Q.dot(U) / z; o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); o.z += z / pts.length; } return o;
}
/** 四边各留这么多，剩下的给鱼 */
export const ROOM = 0.84;
const B = newBox(), half = (fov: number) => Math.tan((fov * Math.PI) / 360) * ROOM;
/** 装不下就沿「鱼心 → 机位」退，最远退到 max 米。只退不进 */
export function backOff(pos: THREE.Vector3, at: THREE.Vector3, pts: Hull, fov: number, aspect: number, max: number) {
  const ty = half(fov), tx = ty * aspect; for (let i = 0; i < 3; i++) { boxOf(pos, at, pts, B); const e = Math.max(B.x1 / tx, -B.x0 / tx, B.y1 / ty, -B.y0 / ty); if (e <= 1.002) return; const d = pos.distanceTo(at), n = Math.min(max, d * Math.min(e, 3)); if (n <= d) return; pos.sub(at).multiplyScalar(n / d).add(at); }
}
/** 人挡在鱼前面时机位横着让开，返回沿画面右方挪几米。side 1 鱼在人右边，-1 在左边 */
export function sidestep(pos: THREE.Vector3, at: THREE.Vector3, pts: Hull, head: THREE.Vector3, side: number, max: number): number {
  boxOf(pos, at, pts, B); Q.subVectors(head, pos); const z = Q.dot(D); if (z < 0.4 || z > B.z * 0.92) return 0; const x = Q.dot(R) / z, y = Q.dot(U) / z, r = 0.6 / z; if (B.y0 > y + 0.35 / z || B.y1 < y - 1.9 / z) return 0;
  const over = side > 0 ? x + r - B.x0 : B.x1 - (x - r); return over <= 0 ? 0 : side * Math.min(max, over / (1 / z - 1 / B.z));
}
/** 最后一道：看点按超出的量挪，视角按装不下的量张（至多 fmax）。k 0..1。返回新视角 */
export function keepIn(pos: THREE.Vector3, look: THREE.Vector3, pts: Hull, fov: number, aspect: number, k: number, fmax: number): number {
  boxOf(pos, look, pts, B); const w = (B.x1 - B.x0) / 2, h = (B.y1 - B.y0) / 2, need = Math.min(fmax, (Math.atan(Math.max(w / aspect, h) / ROOM) * 360) / Math.PI), f = fov + Math.max(0, need - fov) * k, ty = half(f), tx = ty * aspect;
  const over = (a: number, b: number, t: number) => (b - a >= 2 * t ? (a + b) / 2 : b > t ? b - t : a < -t ? a + t : 0), sx = over(B.x0, B.x1, tx) * k, sy = over(B.y0, B.y1, ty) * k; if (sx || sy) { const l = pos.distanceTo(look); look.copy(pos).addScaledVector(D, l).addScaledVector(R, sx * l).addScaledVector(U, sy * l); } return f;
}
