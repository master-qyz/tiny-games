// 镜头：人、竿、鱼永远同框，拉扯时不切镜、不贴水。先摆一个基本位置，再按「要紧的点」的外框反推朝向与视角。
import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../src/core/math';
import type { RideState } from './api';

export interface CamWorld { sea(x: number, z: number): number; ground(x: number, z: number): number }
export interface Subject { /** 必须留在画里的点（世界坐标） */ pts: THREE.Vector3[]; n: number; /** 人头 */ head: THREE.Vector3; /** 船心，y 为水面 */ boat: THREE.Vector3; /** 打头的几个是鱼：哪怕镜头还没转过来，也先保住它们 */ must: number }
const V = new THREE.Vector3(), D = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), QS = new THREE.Quaternion(), E = new THREE.Euler();

export class RideCam {
  /** 稳镜头：不震、不倾、转得更慢 */ steady = false;
  private yaw = 0; private y = 0; private back = 7; private side = -1.6; private up = 3.3; private orb = 0; private fov = 55; private tilt = 0; private q = new THREE.Quaternion(); private pos = new THREE.Vector3(); private trauma = 0; private first = true; private t = 0;
  kick(v: number) { if (!this.steady) this.trauma = Math.min(1, this.trauma + v); }
  snap() { this.first = true; }
  /** rdt 为真实时间：慢动作里镜头照常走 */
  apply(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, rdt: number) {
    const dt = this.first ? 1e3 : rdt, first = this.first, portrait = c.aspect < 0.8; this.first = false; this.t += rdt; this.trauma = Math.max(0, this.trauma - rdt * 1.7);
    const a = s.air, over = !!a?.over, flying = s.phase === 'air' || (s.phase === 'caught' && over), hero = s.phase === 'caught' && !over, cruise = s.phase === 'cruise' || s.phase === 'cast' || s.phase === 'lost', giant = s.fish?.id === 'whaleshark';
    this.yaw = first ? s.ref : dampAngle(this.yaw, s.ref, this.steady ? 2.6 : 4.5, dt); this.y = damp(this.y, sub.boat.y, 3, dt);
    // 想要的位置：离船多远、偏多少、多高、绕到哪一面
    const want = cruise ? [6.4, 0, 3.5] : hero ? [5.6, 0, 1.7] : flying ? (over ? [8.2, -3.2, 2.0] : [6.4, -2.4, 1.9]) : giant ? [5.2, -2.9, 3.7] : [3.9, -2.5, 3.1], k = hero ? 5 : flying ? 4 : 2.6;
    this.back = damp(this.back, want[0]! * (portrait ? 1.35 : 1), k, dt); this.side = damp(this.side, want[1]!, 2, dt); this.up = damp(this.up, want[2]!, k, dt); this.orb = damp(this.orb, hero ? 2.45 : 0, hero ? 6 : 4, dt);
    const yaw = this.yaw + this.orb, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), b = sub.boat; P.set(b.x - fx * this.back + rx * this.side, 0, b.z - fz * this.back + rz * this.side);
    const floor = flying || hero ? 1.25 : 2.6; P.y = Math.max(this.y + this.up, w.sea(P.x, P.z) + floor, w.ground(P.x, P.z) + 2.2); this.pos.copy(P);
    // 朝向与视角：把外框摆到画面正中
    const wide = hero ? 46 : cruise ? 58 : over && flying ? 84 : flying ? 76 : 68, tight = hero ? 38 : cruise ? 52 : 36; let yy = yaw, pp = -0.2, fov = clamp(this.fov, tight, wide);
    if (hero) { D.copy(sub.head).add(V.set(0, 0.35, 0)).sub(P); yy = Math.atan2(-D.x, -D.z); pp = Math.atan2(D.y, Math.hypot(D.x, D.z)); fov = portrait ? 58 : 42; }
    else if (cruise && sub.n < 2) { D.set(b.x + fx * 13, this.y + 0.9, b.z + fz * 13).sub(P); yy = Math.atan2(-D.x, -D.z); pp = Math.atan2(D.y, Math.hypot(D.x, D.z)); fov = 55 + 6 * s.boat.surge; }
    else {
      D.copy(b).setY(this.y + 1).sub(P); yy = Math.atan2(-D.x, -D.z);
      for (let it = 0; it < 4; it++) {
        const th = Math.tan((fov * Math.PI) / 360), cp = Math.cos(pp), sp = Math.sin(pp); D.set(-Math.sin(yy) * cp, sp, -Math.cos(yy) * cp); R.set(Math.cos(yy), 0, -Math.sin(yy)); U.crossVectors(R, D); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        for (let i = 0; i < sub.n; i++) { V.copy(sub.pts[i]!).sub(P); const z = Math.max(1.2, V.dot(D)), x = clamp(V.dot(R) / (z * th * c.aspect), -4, 4), y = clamp(V.dot(U) / (z * th), -4, 4); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + (flying ? 0.02 : 0.1); yy -= Math.atan(mx * th * c.aspect) * 0.9; pp = clamp(pp + Math.atan(my * th) * 0.9, -0.75, 0.75);
        const span = Math.max((x1 - x0) / 1.56, (y1 - y0) / 1.5); fov = clamp((Math.atan(th * span) * 360) / Math.PI, tight, wide);
      }
    }
    const bank = this.steady ? 0 : -s.boat.lean * 0.055 * (hero ? 0 : 1); this.tilt = damp(this.tilt, bank, 4, dt); QS.setFromEuler(E.set(pp, yy, this.tilt, 'YXZ'));
    if (first) this.q.copy(QS); else this.q.slerp(QS, 1 - Math.exp(-(flying ? 7 : hero ? 8 : 6) * rdt)); this.fov = damp(this.fov, fov, flying ? 6 : 4, dt);
    c.position.copy(this.pos); c.fov = this.fov * (portrait ? 1.22 : 1); if (sub.must && !hero) this.guard(c, sub);
    c.quaternion.copy(this.q); const tr = this.trauma * this.trauma; if (tr > 1e-4) { const t = this.t * 31; c.quaternion.multiply(Q.setFromEuler(E.set(Math.sin(t) * 0.02 * tr, Math.sin(t * 1.3 + 1) * 0.02 * tr, Math.sin(t * 0.8 + 2) * 0.03 * tr))); c.position.y += Math.sin(t * 1.1) * 0.12 * tr; }
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  /** 平滑之后鱼还是要出画：当帧就把镜头拨过去，拨到刚好留在边上 */
  private guard(c: THREE.PerspectiveCamera, sub: Subject) {
    for (let it = 0; it < 3; it++) {
      const th = Math.tan((c.fov * Math.PI) / 360); D.set(0, 0, -1).applyQuaternion(this.q); R.set(1, 0, 0).applyQuaternion(this.q); U.set(0, 1, 0).applyQuaternion(this.q); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (let i = 0; i < sub.must; i++) { V.copy(sub.pts[i]!).sub(this.pos); const z = V.dot(D), k = z > 0.6 ? z : 0.6, x = z > 0.6 ? V.dot(R) / (k * th * c.aspect) : Math.sign(V.dot(R)) * 3, y = V.dot(U) / (k * th); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const m = 0.9, dx = x1 > m ? Math.min(x1 - m, Math.max(0, x0 + m)) : x0 < -m ? Math.max(x0 + m, Math.min(0, x1 - m)) : 0, dy = y1 > m ? Math.min(y1 - m, Math.max(0, y0 + m)) : y0 < -m ? Math.max(y0 + m, Math.min(0, y1 - m)) : 0; if (Math.abs(dx) + Math.abs(dy) < 1e-3) return;
      Q.setFromAxisAngle(UP, -Math.atan(clamp(dx, -2, 2) * th * c.aspect)); this.q.premultiply(Q); Q.setFromAxisAngle(R, Math.atan(clamp(dy, -2, 2) * th)); this.q.premultiply(Q);
    }
  }
}
