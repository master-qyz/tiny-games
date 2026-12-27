// 镜头导演。每种场合一个机位函数，切换时从旧画面平滑推过去；震动按「惊吓值」平方走，减弱动态时关掉。
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../core/math';
import type { HarborView } from '../render/api';
import { Deck } from './deck';
import type { Stage } from './stage';

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
const shot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50 });
export class Director {
  private cur = shot(); private from = shot(); private want = shot(); private k = 1; private T = 1; private cut = true; private tr = 0; private name = '';
  /** 玩家环视：偏航、俯仰、远近 */
  orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 0 }; shake = true; calm = false;
  private y = 0; private yaw = 0; private back = 0; private tight = 0;
  constructor(private st: Stage) {}
  /** 切机位：sec=0 为硬切 */
  to(name: string, sec = 1.1) { if (name === this.name) return; this.name = name; this.copy(this.from, this.cur); this.k = sec <= 0 ? 1 : 0; this.T = sec; if (sec <= 0) this.cut = true; this.fresh = true; }
  private fresh = true; get mode() { return this.name; }
  snap() { this.cut = true; this.k = 1; }
  /** 别人动过相机之后，从它现在的位置接着走 */
  grab() { const c = this.st.engine.camera; this.cur.pos.copy(c.position); c.getWorldDirection(B); this.cur.look.copy(c.position).addScaledVector(B, 14); this.cur.fov = c.fov; this.name = ''; }
  kick(v: number) { if (this.shake) this.tr = Math.min(1, this.tr + v); }
  private copy(a: Shot, b: Shot) { a.pos.copy(b.pos); a.look.copy(b.look); a.fov = b.fov; }
  look(dx: number, dy: number, wheel: number, dt: number, moving: boolean) {
    const o = this.orbit; if (dx || dy) { o.yaw = wrapPi(o.yaw - dx * 0.005); o.pitch = clamp(o.pitch + dy * 0.004, -0.35, 0.9); o.idle = 0; } else o.idle += dt; if (wheel) o.zoom = clamp(o.zoom * (1 + wheel * 0.09), 0.62, 2.4);
    if (moving && o.idle > 2.2) { o.yaw = dampAngle(o.yaw, 0, 1.1, dt); o.pitch = damp(o.pitch, 0, 1.1, dt); }
  }

  // ───── 机位 ─────
  /** 船尾第三人称：高度跟船的低频起伏，不跟每个碎浪 */
  sail(dt: number) {
    const p = this.st.pose, L = this.st.ship.len, o = this.orbit, w = this.want, sp = clamp(Math.abs(p.speed) / 16), first = this.fresh || this.cut; this.fresh = false;
    this.y = first ? p.y : damp(this.y, p.y, 2.2, dt); this.yaw = first ? p.yaw : dampAngle(this.yaw, p.yaw, 3.2, dt); this.back = first ? 1 : damp(this.back, 1 + 0.18 * sp, 1.2, dt);
    const back = (L * 0.95 + 5.5) * this.back * o.zoom, hi = (L * 0.26 + 2.1) * (0.55 + 0.45 * o.zoom), a = this.yaw + o.yaw, el = o.pitch, fx = -Math.sin(a), fz = -Math.cos(a), c = Math.cos(el);
    w.pos.set(p.x - fx * back * c, this.y + hi + back * Math.sin(el), p.z - fz * back * c); const ahead = L * 1.2 * (1 - 0.8 * smooth(0.3, 1.6, Math.abs(o.yaw))); w.look.set(p.x + fx * ahead, this.y + hi * 0.55 - back * Math.sin(el) * 0.12, p.z + fz * ahead); w.fov = 50 + 7 * sp;
    if (this.st.splitOn) this.water(p.x - fx * back * 0.7, p.z - fz * back * 0.7, p.x + fx * 14, p.z + fz * 14, -0.3);
  }
  /** 分水镜：镜头贴着水面，上半海面下半水底 */
  private water(x: number, z: number, lx: number, lz: number, dy: number) { const w = this.want, h = this.st.seaAt(x, z); w.pos.set(x, h + 0.02, z); w.look.set(lx, h + dy, lz); w.fov = 62; }
  private stand(out: THREE.Vector3) { const p = this.st.pose, s = this.st.ship.stand, c = Math.cos(p.yaw), n = Math.sin(p.yaw); return out.set(p.x + s[0] * c + s[2] * n, this.y + s[1], p.z - s[0] * n + s[2] * c); }
  /** 抛竿：越肩看向落点 */
  aim(yaw: number, dist: number, dt: number, power: number) {
    const w = this.want, first = this.fresh || this.cut; this.fresh = false; this.y = first ? this.st.pose.y : damp(this.y, this.st.pose.y, 2.2, dt); this.yaw = first ? yaw : dampAngle(this.yaw, yaw, 7, dt); this.tight = first ? 0 : damp(this.tight, power, 3, dt);
    const s = this.stand(A), a = this.yaw + this.orbit.yaw * 0.6, fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a), L = this.st.ship.len, back = (3.3 + L * 0.12) * (1 - 0.12 * this.tight), up = 2.35 + L * 0.05;
    w.pos.set(s.x - fx * back + rx * 1.05, s.y + up, s.z - fz * back + rz * 1.05); const d = lerp(9, Math.max(9, dist), 0.65); w.look.set(s.x + fx * d, s.y * 0.4 + 0.2, s.z + fz * d); w.fov = 52 - 5 * this.tight;
    if (this.st.splitOn) this.water(s.x + fx * 2.4 + rx * 1.6, s.z + fz * 2.4 + rz * 1.6, s.x + fx * (d + 6), s.z + fz * (d + 6), -1.1);
  }
  /** 港口全景，极慢地飘 */
  harbor(h: HarborView, t: number, focus?: { x: number; y: number; z: number; yaw: number } | null) {
    const w = this.want; this.fresh = false; if (focus) { const fx = -Math.sin(focus.yaw), fz = -Math.cos(focus.yaw), rx = Math.cos(focus.yaw), rz = -Math.sin(focus.yaw); w.pos.set(focus.x + fx * 2.7 + rx * 0.9, focus.y + 1.62, focus.z + fz * 2.7 + rz * 0.9); w.look.set(focus.x - rx * 0.35, focus.y + 1.28, focus.z - rz * 0.35); w.fov = 42; return; }
    const k = this.calm ? 0 : 1; w.pos.set(h.cam.pos[0] + Math.sin(t * 0.07) * 1.6 * k, h.cam.pos[1] + Math.sin(t * 0.11) * 0.35 * k, h.cam.pos[2] + Math.cos(t * 0.06) * 1.2 * k); w.look.set(...h.cam.look); A.copy(w.pos).sub(w.look); w.pos.addScaledVector(A, 0.07); w.look.y -= A.length() * 0.065; if (h.id.startsWith('home')) { const s = A.length() * 0.15; w.look.x -= (A.z / A.length()) * s; w.look.z += (A.x / A.length()) * s; } /* 归岛的去处排成两列，左半边都是界面：镜头往左偏，舞台才从底下露出来 */ w.fov = 48; /* 底下五分之一是界面的弦：往后让一步、略低头，码头前那片水才露得出来 */
  }
  /** 正脸半身像：人站在画面左边三分之一，右边留给面板 */
  portrait() { const w = this.want, h = this.st.boat.head(A), y = this.st.pose.yaw + 0.42, fx = -Math.sin(y), fz = -Math.cos(y), rx = -fz, rz = fx; this.fresh = false; w.pos.set(h.x + fx * 2.5, h.y + 0.12, h.z + fz * 2.5); w.look.set(h.x - rx * 0.62, h.y - 0.2, h.z - rz * 0.62); w.fov = 38; }
  /** 任意摆拍 */
  put(pos: THREE.Vector3, look: THREE.Vector3, fov = 50) { this.fresh = false; this.want.pos.copy(pos); this.want.look.copy(look); this.want.fov = fov; }

  /** 每帧收尾：混合、避地、震动、写入相机 */
  apply(dt: number, t: number, free = false) {
    const c = this.cur, w = this.want; if (this.k < 1) this.k = Math.min(1, this.k + dt / this.T); if (this.k >= 1 || this.cut) this.copy(c, w); else { const e = this.k * this.k * (3 - 2 * this.k); c.pos.lerpVectors(this.from.pos, w.pos, e); c.look.lerpVectors(this.from.look, w.look, e); c.fov = lerp(this.from.fov, w.fov, e); }
    const cam = this.st.engine.camera, P = cam.position; if (this.cut && (P.distanceToSquared(c.pos) > 1 || cam.getWorldDirection(B).dot(D.copy(c.look).sub(c.pos).normalize()) < 0.97)) this.st.engine.cut(); this.cut = false; P.copy(c.pos); // 演出里每帧都在「硬切」，画面真跳了才清时间历史
    if (!free && !this.st.splitOn) { const g = this.st.land ? this.st.land.heightAt(P.x, P.z) + 1.1 : -99, h = this.st.seaAt(P.x, P.z) + (this.st.region.id === 'skysea' ? 3 : 0.75); /* 云面蓬松，贴太近会扎进去 */ if (P.y < g) P.y = g; if (P.y < h) P.y = h; }
    this.tr = Math.max(0, this.tr - dt * 1.5); const q = this.tr * this.tr; cam.up.set(0, 1, 0); cam.lookAt(c.look); if (!free && !this.st.splitOn && this.name !== 'harbor' && !this.name.startsWith('talk')) this.guard(dt, c.pos.distanceTo(c.look) * 0.5); if (this.name === 'cast' && !this.st.splitOn) this.overDeck(dt, c.pos.distanceTo(c.look));
    if (q > 1e-4) { const n = (a: number) => Math.sin(t * 31 + a * 7.1) * 0.6 + Math.sin(t * 47 + a * 3.3) * 0.4; cam.rotateX(n(1) * q * 0.03); cam.rotateY(n(2) * q * 0.03); cam.rotateZ(n(3) * q * 0.035); P.y += n(4) * q * 0.25; }
    if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
  }
  private near = 0; private up = 0; private turn = 0; private side = 0; readonly deck = new Deck();
  /** 自己的船顶挡住了人：先绕着人让开，让不开的再抬高，仍看着原来那一点 */
  overDeck(dt: number, dist: number, now = false) {
    const st = this.st, cam = st.engine.camera, P = cam.position, boat = st.boat; if (!boat.hullOn) { this.up = this.turn = this.side = 0; return; } this.deck.fit(boat.object, st.shipKey, st.ship.len, st.ship.beam); boat.object.updateWorldMatrix(true, false);
    this.side = this.deck.swing(boat.object.worldToLocal(A.copy(P)), boat.object.worldToLocal(boat.head(B)), this.side); this.turn = now ? this.side : damp(this.turn, this.side, 2.6, dt);
    if (Math.abs(this.turn) > 0.004) { boat.head(B); A.copy(P).sub(B).applyAxisAngle(UP, this.turn); P.copy(B).add(A); cam.quaternion.premultiply(Q1.setFromAxisAngle(UP, this.turn * 0.72)); } // 朝向少转一点，鱼才不会被甩出画面
    const want = this.deck.lift(boat.object.worldToLocal(A.copy(P)), boat.object.worldToLocal(boat.head(B))); this.up = now ? want : damp(this.up, want, want > this.up ? 7 : 1.8, dt); if (this.up < 0.02) return;
    cam.getWorldDirection(D); A.copy(P).addScaledVector(D, Math.max(4, dist)); M1.lookAt(P, A, UP); Q1.setFromRotationMatrix(M1).invert(); P.y += this.up; M1.lookAt(P, A, UP); Q2.setFromRotationMatrix(M1); cam.quaternion.premultiply(Q1).premultiply(Q2);
  }
  /** 岛、礁、港里的楼挡在镜头和主角之间，就沿视线往前推，推到挡不着为止；退回去要慢，免得擦着岸走时一伸一缩。free 是最多能推多远（米） */
  guard(dt: number, free: number, now = false) {
    const st = this.st, cam = st.engine.camera, P = cam.position, land = st.land; if (!land) return; cam.getWorldDirection(D); const sea = st.seaAt(P.x, P.z);
    if (P.y < sea - 0.15) { const g = land.heightAt(P.x, P.z) + 0.5; if (P.y < g) P.y = Math.min(g, sea - 0.2); this.near = 0; return; } // 分水镜与水下镜头只管别扎进海床
    const lim = clamp(free, 0, 60), n = 10, low = st.region.id === 'aurora' ? 3 : 40; let want = 0; // 浮冰也登记成圆柱，可它只有一两米高
    for (let i = 0; i < n; i++) { const d = (i / n) * lim, x = P.x + D.x * d, z = P.z + D.z * d, y = P.y + D.y * d; if (land.heightAt(x, z) + 0.9 > y || (y < low && land.colliders(x, z, 0.7).length > 0)) want = ((i + 1) / n) * lim; }
    this.near = now ? want : want > this.near ? damp(this.near, want, 12, dt) : damp(this.near, want, 1.6, dt); if (this.near > 0.02) P.addScaledVector(D, Math.min(this.near, lim)); const g = land.heightAt(P.x, P.z) + 1; if (P.y < g) P.y = g;
  }
  /** 阴影关注点：镜头与主角之间偏前 */
  shadow(near: boolean) { const c = this.st.engine.camera, p = this.st.pose; c.getWorldDirection(B); if (near) this.st.engine.setShadowFocus(c.position.x + B.x * 60, 4, c.position.z + B.z * 60, 70); else this.st.engine.setShadowFocus(lerp(c.position.x, p.x, 0.7) + B.x * 20, 2, lerp(c.position.z, p.z, 0.7) + B.z * 20, 34 + this.st.ship.len); }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M1 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
