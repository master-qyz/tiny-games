// 手去够东西、脚踩在地上。animate 摆完姿势以后再叫，只动两根骨头，下一帧姿势自己盖回去。
import * as THREE from 'three';
import { B } from './characterKit.js';
import { clamp } from '../core/util.js';

const UP = .2, DOWN = .255, p = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Quaternion(), SIDE = { L: ['armL', 'foreL', 'handL'], R: ['armR', 'foreR', 'handR'] };
/** 手心（手骨往下五厘多）够到世界坐标 (x,y,z)。太远就伸直了指着它，太近就把胳膊肘折起来。k 够过去几成。返回还差几米 */
export function reach(ch, side, x, y, z, k = 1) {
  const b = ch.mesh.skeleton.bones, [a, f, h] = SIDE[side], arm = b[B[a]], fore = b[B[f]], chest = arm.parent; chest.updateWorldMatrix(true, false); p.set(x, y, z); chest.worldToLocal(p); d.copy(p).sub(arm.position);
  const far = d.length(), l = clamp(far, .12, UP + DOWN - .004), c = clamp((l * l - UP * UP - DOWN * DOWN) / (2 * UP * DOWN), -1, 1), e = Math.acos(c);
  u.set(0, -UP - DOWN * c, DOWN * Math.sin(e)).normalize(); q.setFromUnitVectors(u, d.normalize()); arm.quaternion.slerp(q, k); fore.rotation.set(fore.rotation.x + (-e - fore.rotation.x) * k, 0, 0); b[B[h]].rotation.set(0, 0, 0); return Math.max(0, far - l);
}
/** 不管蹲多低、往前栽多少，最低的那只鞋底正好落在 y 上 */
export function plant(ch, y = 0) {
  const b = ch.mesh.skeleton.bones, r = ch.root; let low = 9; r.updateWorldMatrix(true, false); for (const f of [B.footL, B.footR]) { b[f].updateWorldMatrix(true, false); for (const z of [-.08, .15]) low = Math.min(low, p.set(0, -.08, z).applyMatrix4(b[f].matrixWorld).y); } r.position.y += y - low; return y - low;
}
/** 背后鼓出去多少（背包越大越厚）。站着的样子量一次，别每帧量 */
export function backOf(ch, y0 = .78, y1 = 1.45) { const g = ch.mesh.geometry.attributes.position, n = g.count; let z = 0; for (let i = 0; i < n; i++) { const y = g.getY(i); if (y > y0 && y < y1) z = Math.min(z, g.getZ(i)); } return -z; }
