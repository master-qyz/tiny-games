// 镜头：海上照跟船那套（cam.ts）；别的照分镜机给的定在一处：世界里、船边、某样东西边上。换镜头平着推过去，不硬切。
// 竖着拿的时候画面窄，定住的镜头往后站，横着看得见的宽度尽量不少。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { SeaInput } from './api';
import { SeaCam } from './cam';
import type { Game } from './story/game';
import type { Shot } from './story/types';

const V = THREE.Vector3;
interface Pose { p: THREE.Vector3; q: THREE.Quaternion; fov: number }
const pose = (): Pose => ({ p: new V(), q: new THREE.Quaternion(), fov: 50 });
export class Shots {
  readonly sea = new SeaCam(); private n = -1; private t = 9; private cur: Shot = { mode: 'sea' }; private from = pose(); private now = pose(); private to = pose(); private org = new V(); private org0 = new V(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private m = new THREE.Matrix4(); private up = new V(0, 1, 0); private at = new V(); private clock = 0; private knock = 0;
  /** where 问某样东西此刻在哪；ground 这儿的水面或地面多高 */
  constructor(readonly st: Stage, readonly g: Game, readonly where: (on: string) => THREE.Matrix4, readonly ground: (x: number, z: number) => number) { this.sea.floor = (x, z) => ground(x, z) + 1.7; }
  /** 正在海上那个跟船的镜头里（界面、声音用） */ get afloat() { return this.cur.mode === 'sea'; }
  /** 立刻到位，不从老地方推过来 */ snap() { this.sea.snap(); this.n = -1; this.t = 9; }
  kick(v: number) { if (this.cur.mode === 'sea' && this.t > 0.95) this.sea.kick(v); else if (!this.sea.steady) this.knock = Math.min(1, this.knock + v); }
  /** 定住的镜头跟着谁走：只跟它平着挪，不跟着它转、不跟着它颠 */
  private anchor(c: Shot, o: THREE.Vector3) { if (c.mode === 'sea') return o.set(this.g.boat.x, 0, this.g.boat.z); if (c.on === 'world') return o.set(0, 0, 0); if (c.on === 'me') return o.set(this.g.boat.x, 0, this.g.boat.z); return o.setFromMatrixPosition(this.where(c.on)).setY(0); }
  private fixed(c: Extract<Shot, { mode: 'fix' }>, o: Pose, asp: number) {
    this.anchor(c, this.org); this.at.set(c.at[0], c.at[1], c.at[2]).add(this.org); o.p.set(c.pos[0], c.pos[1], c.pos[2]).add(this.org); const k = c.tall && asp < 1.1 ? c.tall : asp < 1.3 ? (1.3 / asp) ** 0.62 : 1; if (k !== 1) o.p.sub(this.at).multiplyScalar(k).add(this.at); // 往后站
    o.p.y = Math.max(o.p.y, this.ground(o.p.x, o.p.z) + 0.5); this.m.lookAt(o.p, this.at, this.up); o.q.setFromRotationMatrix(this.m); o.fov = c.fov + (asp < 1.3 ? (c.tall === 1 ? 32 : 9) * clamp((1.3 - asp) / 0.7) : 0);
  }
  apply(cam: THREE.PerspectiveCamera, rdt: number, inp: SeaInput, tilt: number) {
    const S = this.g.show, s = this.g.sea.s; this.clock += rdt; if (S.shotN !== this.n) { const first = this.n < 0; this.n = S.shotN; if (S.cam.mode === 'sea' && this.cur.mode !== 'sea') this.sea.snap(); this.from.p.copy(this.now.p); this.from.q.copy(this.now.q); this.from.fov = this.now.fov; this.anchor(this.cur, this.org0); this.from.p.sub(this.org0); this.was = this.cur; this.cur = S.cam; this.t = S.ease > 0 && !first ? 0 : 9; if (this.t > 1) { this.st.engine.cut(); if (S.cam.mode === 'sea') this.sea.snap(); } }
    if (this.cur.mode === 'sea') { this.sea.tilt = tilt; this.sea.apply(cam, s, rdt, inp); this.to.p.copy(cam.position); this.to.q.copy(cam.quaternion); this.to.fov = cam.fov; } else this.fixed(this.cur, this.to, cam.aspect);
    if (this.t < 1) { this.t = Math.min(1, this.t + rdt / Math.max(0.05, S.ease)); const k = smooth(0, 1, this.t); this.anchor(this.was, this.org0); this.now.p.copy(this.from.p).add(this.org0).lerp(this.to.p, k); this.now.q.copy(this.from.q).slerp(this.to.q, k); this.now.fov = lerp(this.from.fov, this.to.fov, k); this.now.p.y = Math.max(this.now.p.y, this.ground(this.now.p.x, this.now.p.z) + 0.5); } else { this.now.p.copy(this.to.p); this.now.q.copy(this.to.q); this.now.fov = this.to.fov; }
    cam.position.copy(this.now.p); cam.quaternion.copy(this.now.q); this.knock = Math.max(0, this.knock - rdt * 2.4);
    { const h = this.sea.steady ? 0 : S.shake * S.shake * 0.5 + this.knock * this.knock * 0.3, t = this.clock; if (h > 1e-4) { cam.position.x += h * Math.sin(t * 37) * 0.7; cam.position.y += h * Math.sin(t * 47 + 1); this.e.setFromQuaternion(cam.quaternion); this.e.z += h * 0.03 * Math.sin(t * 29); cam.quaternion.setFromEuler(this.e); } }
    if (Math.abs(cam.fov - this.now.fov) > 0.01) { cam.fov = this.now.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  private was: Shot = { mode: 'sea' };
}
