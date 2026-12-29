/**
 * 骑乘：在人身下画出那只灵兽，把人摆到鞍上。entities.ts 每帧先 place() 再 seat()；动画按远近降频时只有 step() 少跑几次。
 * 上马时灵兽从身后的光里跃出、人顺势翻上去；下马时人落地，灵兽往前跑半步散回光里(gone)。
 */
import * as THREE from 'three';
import type { AnimState, BeastModel, RidePose } from '../../contract';
import type { AnimName } from '../../../shared/protocol';
import { getSpecies } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { rideOf, type RideDef } from '../../../shared/ride';
import { createBeast } from '../models/beast';
import { acquire, release } from '../models/beast/build';
import { createArm, type GearModel } from '../models/gear';
import { newEnv } from '../models/gear/anim';
import { mountScale, seatOf, type Seat } from '../models/saddle';

type Beast = BeastModel & { T: { box: THREE.Box3; height: number; bones: { name: string; p: number[] }[] }; bones: Map<string, THREE.Bone>; an: { ride: boolean } };
const UPT = 0.36, DOWN = 0.24, GONE = 0.5, sm = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, damp = (a: number, b: number, r: number, dt: number) => a + (b - a) * (1 - Math.exp(-r * dt));
const m4 = new THREE.Matrix4(), v0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), s0 = new THREE.Vector3(), ID = new THREE.Quaternion();

export class Mount {
  readonly m: Beast; readonly def: RideDef; readonly pose: RidePose; private readonly st: Seat; private readonly bone: THREE.Bone; /** 鞍点相对 bone 的位置(模型尺寸) */ private readonly at: THREE.Vector3;
  /** 鞍点与倾斜，相对坐骑根节点 */ readonly off = new THREE.Vector3(); readonly tilt = new THREE.Quaternion(); private readonly s: AnimState = { anim: 'idle', speed: 0, t: 0 }; private readonly raw = new THREE.Vector3(); private first = true;
  t = 0; private rot = NaN; private turn = 0; private pitch = 0; private lagY = 0; private lagV = 0; /** 剑冢灵载人的飞剑 */ private sword: GearModel | null = null; /** 有的模子脚掌做在地面以下，放大后陷得明显：整只垫高这么多 */ private readonly sole: number; private readonly env = newEnv();
  constructor(readonly sp: string, readonly shiny = false, readonly lod: 0 | 1 = 0) {
    const d = getSpecies(sp); this.def = rideOf(sp); const T = acquire(sp, lod), B = T.box, k = mountScale(sp, { h: T.height, l: B.max.z - B.min.z, w: B.max.x - B.min.x }); release(T);
    this.sole = this.def.hover ? 0 : Math.max(0, -B.min.y * k); this.m = createBeast(sp, { shiny, lod, scale: k }) as Beast; this.m.an.ride = true; this.m.root.rotation.order = 'YXZ'; const S = this.st = seatOf(sp, this.m.T.height), bi = this.m.T.bones.find(b => b.name === S.bone) ?? this.m.T.bones[0]; this.bone = this.m.bones.get(bi.name)!; this.at = new THREE.Vector3(S.x - bi.p[0], S.y - S.sink / k - bi.p[1], S.z - bi.p[2]);
    this.pose = { seat: S.kind, w: S.w * k, bob: 0, lean: 0, go: 0 };
    if (sp === 'swordspirit') { const a = this.sword = createArm('greatsword', 7, sp, shiny); const g = new THREE.Group(); g.add(a.root); for (const p of a.pieces) p.inst.root.position.set(0, 0, 0); g.rotation.x = Math.PI / 2; g.position.set(0, S.y * k - 0.03, S.z * k - 0.95); g.scale.setScalar(1.25); a.root.rotation.y = Math.PI / 2; this.m.root.add(g); this.env.ground = -9; }
    this.m.flash?.(ELEMENT_INFO[d?.element ?? 'light'].soft, 0.45);
  }
  /** 头顶高度：给名牌、镜头让位与剔除用 */ get height() { return Math.max(this.m.height, this.off.y + (this.st.kind === 'stand' ? 1.6 : 1.05)); }
  get radius() { return Math.min(1.5, this.m.radius); }
  /** 摆灵兽。lift：前后地势差换成的俯仰(弧度)，只有踩地的步态要 */
  place(x: number, y: number, z: number, rot: number, dt: number, lift = 0) {
    const r = this.m.root, d = Number.isNaN(this.rot) ? 0 : Math.atan2(Math.sin(rot - this.rot), Math.cos(rot - this.rot)); this.rot = rot; this.turn = damp(this.turn, dt > 0 ? clamp(d / dt, -5, 5) : 0, 7, dt); this.pitch = damp(this.pitch, this.def.hover ? 0 : clamp(lift, -0.42, 0.42), 8, dt); this.t += dt;
    const k = Math.min(1, this.t / UPT), e = 1 - (1 - k) ** 3, back = (1 - e) * 1.5; r.position.set(x - Math.sin(rot) * back, y + this.sole + Math.sin(Math.PI * k) * 0.35 * (1 - k) - (1 - e) * 0.35, z - Math.cos(rot) * back); r.rotation.set(-this.pitch, rot, 0); r.scale.setScalar(0.35 + 0.65 * e);
  }
  step(dt: number, src: AnimState) {
    const s = this.s, h = this.def.hover > 0, a = src.anim; s.t += dt; s.speed = src.speed; s.anim = (h ? a === 'jump' || a === 'fall' || a === 'glide' ? 'glide' : src.speed > 0.4 || this.def.gait !== 'swim' ? 'fly' : 'swim' : a === 'jump' || a === 'fall' || a === 'glide' ? a === 'glide' ? 'fall' : a : src.speed > 0.4 ? 'run' : 'idle') as AnimName; s.airborne = src.airborne; s.hurt = src.hurt; s.look = 0; this.m.update(dt, s); if (this.sword) { this.env.dt = dt; this.env.t = s.t; this.sword.update(dt, s, this.env); }
    // 鞍点：骨骼此刻的位置；倾斜只跟一半，免得人被甩来甩去
    const r = this.m.root; r.updateWorldMatrix(true, false); this.bone.updateWorldMatrix(true, false); m4.copy(r.matrixWorld).invert().multiply(this.bone.matrixWorld); m4.decompose(v0, q0, s0); this.raw.copy(this.at).multiply(s0).applyQuaternion(q0).add(v0); q1.copy(ID).slerp(q0, this.st.kind === 'stand' || this.st.kind === 'perch' ? 0.3 : 0.55);
    const f = this.first; this.first = false; if (f) { this.off.copy(this.raw); this.tilt.copy(q1); this.lagY = this.raw.y; } else { this.off.x = damp(this.off.x, this.raw.x, 24, dt); this.off.z = damp(this.off.z, this.raw.z, 24, dt); this.off.y = this.raw.y; this.tilt.slerp(q1, 1 - Math.exp(-14 * dt)); }
    const D = Math.min(dt, 0.05); this.lagV += ((this.raw.y - this.lagY) * 170 - this.lagV * 17) * D; this.lagY += this.lagV * D; const p = this.pose; p.bob = clamp((this.raw.y - this.lagY) * 0.7, -0.05, 0.12); p.lean = damp(p.lean, clamp(this.turn * Math.min(1, src.speed / 6) * 0.075, -0.3, 0.3), 6, dt); p.go = damp(p.go, clamp((src.speed - 3) / 7, 0, 1), 4, dt);
  }
  /** 把人摆到鞍上；gx,gy,gz 是人站在地上时的位置，上马那一下从那里翻上去 */
  seat(o: THREE.Object3D, gx: number, gy: number, gz: number) {
    const r = this.m.root, k = sm(this.t / UPT), sc = r.scale.x || 1; v0.copy(this.off).multiplyScalar(sc).applyQuaternion(r.quaternion).add(r.position); if (k < 1) { v0.x = gx + (v0.x - gx) * k; v0.z = gz + (v0.z - gz) * k; v0.y = gy + (v0.y - gy) * k + Math.sin(Math.PI * k) * 0.45; } o.position.copy(v0); o.quaternion.copy(r.quaternion).multiply(q0.copy(ID).slerp(this.tilt, k));
  }
  show(on: boolean) { if (this.m.root.visible !== on) this.m.root.visible = on; }
  dispose() { this.sword?.dispose(); this.m.dispose(); }
}

/** 下来以后：人从鞍上落回地面 */
export class Dismount { t = 0; constructor(readonly dx: number, readonly dy: number, readonly dz: number) {}
  /** 返回 false 表示已经站稳 */ apply(o: THREE.Object3D, dt: number) { this.t += dt; const k = this.t / DOWN; if (k >= 1) return false; const e = 1 - sm(k); o.position.x += this.dx * e; o.position.z += this.dz * e; o.position.y += this.dy * (1 - k * k); return true; } }

/** 散回光里的坐骑 */
export class Stray { t = 0; private readonly s: AnimState; constructor(readonly mt: Mount, private readonly v: number) { this.s = { anim: 'idle', speed: v, t: 0, airborne: false }; }
  update(dt: number) { this.t += dt; const k = this.t / GONE, r = this.mt.m.root, a = this.mt.m.root.rotation.y, go = Math.max(2.2, this.v) * (1 - k * 0.5) * dt; if (k >= 1) { this.mt.dispose(); return false; } r.position.x += Math.sin(a) * go; r.position.z += Math.cos(a) * go; r.position.y += dt * 0.9 * k; r.scale.setScalar(1 - k * k * 0.25); this.mt.step(dt, this.s); this.mt.m.fade?.(Math.max(0, 1 - k * 1.15)); return true; } }
