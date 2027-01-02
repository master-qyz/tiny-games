// 手去够东西、脚踩在地上。animate 摆完姿势以后再叫，只动两根骨头，下一帧姿势自己盖回去。
import * as THREE from 'three';
import { B } from './characterKit.js';
import { clamp } from '../core/util.js';

const PALM = .055, Q0 = new THREE.Quaternion(), E = new THREE.Euler(), t = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Quaternion(), SIDE = { L: ['armL', 'foreL', 'handL'], R: ['armR', 'foreR', 'handR'] };
/** 手心（新人的手骨就在拳心，旧骨架在腕上）够到世界坐标 (x,y,z)。太远就伸直了指着它，太近就把胳膊肘折起来。k 够过去几成。返回还差几米 */
export function reach(ch, side, x, y, z, k = 1) {
  const palm = ch.skin && ch.kind !== 'player' && ch.kind !== 'runner' ? 0 : PALM, b = ch.mesh.skeleton.bones, [a, f, h] = SIDE[side], arm = b[B[a]], fore = b[B[f]], hand = b[B[h]], chest = arm.parent, UP = Math.abs(fore.position.y), DOWN = Math.abs(hand.position.y) + palm, full = UP + DOWN - .004; /* 各人胳膊长短不同 */
  chest.updateWorldMatrix(true, false); p.set(x, y, z); chest.worldToLocal(p); t.copy(p).sub(arm.position); d.copy(t); Q0.copy(arm.quaternion); const x0 = fore.rotation.x, far = d.length(); let e = 0; hand.rotation.set(0, 0, 0);
  for (let n = 0; n < 3; n++) { // 胳膊肘、手腕不在一条直线上，够一次会差两三厘米：看差多少再补
    const l = clamp(d.length(), .12, full), c = clamp((l * l - UP * UP - DOWN * DOWN) / (2 * UP * DOWN), -1, 1); e = Math.acos(c); u.set(0, -UP - DOWN * c, DOWN * Math.sin(e)).normalize(); q.setFromUnitVectors(u, v.copy(d).normalize()); if (far > full) break;
    v.set(0, -palm, 0).add(hand.position).applyEuler(E.set(-e, 0, 0)).add(fore.position).applyQuaternion(q); d.add(t).sub(v);
  }
  arm.quaternion.copy(Q0).slerp(q, k); fore.rotation.set(x0 + (-e - x0) * k, 0, 0); return Math.max(0, far - full);
}
/** 不管蹲多低、往前栽多少，最低的那只鞋底正好落在 y 上 */
export function plant(ch, y = 0) {
  const b = ch.mesh.skeleton.bones, r = ch.root; let low = 9; r.updateWorldMatrix(true, false); for (const f of [B.footL, B.footR]) { b[f].updateWorldMatrix(true, false); for (const z of [-.08, .15]) low = Math.min(low, p.set(0, -.08, z).applyMatrix4(b[f].matrixWorld).y); } r.position.y += y - low; return y - low;
}
/** 背后鼓出去多少（背包越大越厚）。站着的样子量一次，别每帧量 */
export function backOf(ch, y0 = .78, y1 = 1.45) { const g = ch.mesh.geometry.attributes.position, n = g.count; let z = 0; for (let i = 0; i < n; i++) { const y = g.getY(i); if (y > y0 && y < y1) z = Math.min(z, g.getZ(i)); } return -z; }
