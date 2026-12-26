// 钓手的动作：每个姿态只写一组目标参数（重心、躯干、脚位、竿位、手的去处），逐参数阻尼过渡，再由两骨 IK 收尾。
// 所有计算在「脚下坐标系」里做：原点在钓位甲板，-z 为面向。骨骼是平铺的，矩阵直接写，不走层级。
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../../core/math';
import { U } from '../shared';
import type { AnglerPose, BoatPose, LineState } from '../api';
import { B, CAPE_LEN, NBONE, NCAPE, REST, anglerMesh, capeAng } from './anglergeo';
import { ROD, type RodView } from './rod';
import { K, Mesher, paint, xf } from './mesh';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), PI = Math.PI;
/** hx.. 骨盆位移与转角；sp sy sr 躯干俯仰、扭转、侧倾；kp ky kr 头（相对脚下坐标系）；f* 脚；g* 后手握点；rp ry 竿俯仰与偏航；rs ls 两手在竿上的位置；lw rw 手离竿去别处的程度；l* r* 去处；cr 右手摇轮；kn 膝外展；st 竿入架 */
const P0 = { hx: 0, hy: 0, hz: 0, hyaw: 0, hp: 0, hr: 0, sp: 0, sy: 0, sr: 0, kp: 0, ky: 0, kr: 0, fLx: -0.13, fLz: 0, fLy: 0, fLa: 0.12, fRx: 0.13, fRz: 0, fRy: 0, fRa: -0.12, gx: 0.2, gy: 1, gz: -0.3, rp: 0.5, ry: 0, rs: 0.34, ls: 0.86, lw: 0, rw: 0, lx: -0.28, ly: 0.95, lz: 0, rx: 0.28, rY: 0.95, rz: 0, cr: 0, kn: 0, st: 0 };
type Pose = typeof P0; type Key = keyof Pose; const KEYS = Object.keys(P0) as Key[];
export type HelmKind = 'oars' | 'scull' | 'tiller' | 'none';
const ease = (t: number) => t * t * (3 - 2 * t);
const FIGHT: Partial<Pose> = { fLx: -0.2, fLz: -0.27, fLa: 0.2, fRx: 0.2, fRz: 0.24, fRa: -0.75 };
/** 抛竿关键帧：起势 → 引竿过肩 → 甩出 → 送竿 → 落定 */
const CAST: [number, Partial<Pose>][] = [
  [0, { ...FIGHT, gx: 0.2, gy: 1.05, gz: -0.26, rp: 0.55, rs: 0.42, ls: 0.06 }],
  [0.4, { ...FIGHT, fLz: -0.34, hz: 0.11, hyaw: -0.42, hy: -0.05, sp: 0.2, sy: -0.5, sr: -0.1, kp: 0.12, gx: 0.27, gy: 1.42, gz: 0.03, rp: 2.52, ry: -0.18, rs: 0.42, ls: 0.06 }],
  [0.47, { ...FIGHT, fLz: -0.38, hz: 0.07, hyaw: -0.32, hy: -0.06, sp: 0.16, sy: -0.34, kp: 0.1, gx: 0.25, gy: 1.47, gz: -0.03, rp: 2.3, ry: -0.12, rs: 0.42, ls: 0.06 }],
  [0.57, { ...FIGHT, fLz: -0.42, hz: -0.1, hy: -0.06, hyaw: 0.05, sp: -0.12, sy: 0.12, gx: 0.12, gy: 1.46, gz: -0.36, rp: 0.98, rs: 0.42, ls: 0.06 }],
  [0.68, { ...FIGHT, fLz: -0.42, fRy: 0.03, hz: -0.17, hy: -0.08, hyaw: 0.18, sp: -0.3, sy: 0.25, kp: -0.02, gx: 0.1, gy: 1.24, gz: -0.46, rp: 0.2, rs: 0.42, ls: 0.06 }],
  [1, { ...FIGHT, fLz: -0.2, fRz: 0.12, gx: 0.16, gy: 1.02, gz: -0.3, rp: 0.46, rs: 0.36, ls: 0.8 }],
];

const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _q = Q(), _q2 = Q(), _m = new THREE.Matrix4(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');
export interface AnglerCtx { t: number; dt: number; boat: BoatPose; a: AnglerPose; l: LineState; helm: HelmKind; /** 舵、桨、橹的握点（世界坐标），无则空 */ gripL: THREE.Vector3 | null; gripR: THREE.Vector3 | null; stand: THREE.Vector3; helmAt: THREE.Vector3; rackP: THREE.Vector3; rackD: THREE.Vector3; ship: THREE.Object3D; seaDir: THREE.Vector3 }

export class Angler {
  root = new THREE.Group(); mesh: THREE.SkinnedMesh; tea: THREE.Mesh; private bones: THREE.Bone[] = []; private p: Pose = { ...P0 }; private tg: Pose = { ...P0 };
  private pos = new THREE.Vector3(1e9, 0, 0); private face = 0; private walk = 0; private yawV = 0; private cape = Array.from({ length: NCAPE + 4 }, () => ({ p: V(), v: V(), on: false })); private chestQ = Q(); private chestP = V(); private pelQ = Q(); private pelP = V(); private headQ = Q(); private headP = V();
  private lean = [0, 0]; private bend = 0; private bendV = 0; private wob = V(); private wobV = V(); private tipPrev = V(); private lineDir = new THREE.Vector3(0, -1, 0); private mode = ''; private since = 0; private jig = 0;
  tris = 0;
  constructor(mat: THREE.Material, /** 蒙皮与普通网格要各用各的材质，共用会让 three 每帧重取程序 */ skin: THREE.Material, parent: THREE.Object3D, det: number) {
    const m = anglerMesh(det); this.tris = m.tris; const g = m.build(); for (let i = 0; i < NBONE; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.makeTranslation(...REST[i]!); this.bones.push(b); this.root.add(b); }
    this.mesh = new THREE.SkinnedMesh(g, skin); this.mesh.bind(new THREE.Skeleton(this.bones, REST.map((r) => new THREE.Matrix4().makeTranslation(-r[0], -r[1], -r[2]))), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.root.add(this.mesh); this.root.matrixAutoUpdate = false; parent.add(this.root);
    // 茶具：杯随手，壶在脚边，只在坐着时出现
    const c = new Mesher('tea'); c.use(paint(K.PLAIN, [0.46, 0.45, 0.4], 0.2)); c.lathe([[0, -0.028], [0.02, -0.028], [0.022, -0.022], [0.034, 0.0], [0.038, 0.026], [0.035, 0.026], [0.03, 0.004], [0, -0.008]], 12); c.use(paint(K.PLAIN, [0.13, 0.05, 0.01], 0.05)); c.with(xf(0, 0.013, 0), () => c.lathe([[0.034, 0], [0, 0.0006]], 10)); this.tea = new THREE.Mesh(c.build(), mat); this.tea.castShadow = true; this.tea.matrixAutoUpdate = false; this.root.add(this.tea);
  }
  private target(x: AnglerCtx) {
    const T = this.tg, { a, t, boat } = x, k = clamp(a.k ?? 0), lx = this.lean[0]!, ly = this.lean[1]!, s = clamp(a.strain ?? 0), bd = clamp(this.bend, 0, 1.2); Object.assign(T, P0);
    const br = Math.sin(t * 1.55) * 0.5 + 0.5; let rate = 7;
    if (a.mode === 'fight') {
      const pull = clamp(bd * 0.75 + s * 0.4), low = Math.max(0, -ly), up = Math.max(0, ly), gv = a.give ? 1 : 0, rl = clamp(Math.abs(a.reel ?? 0)); // 弓步后坐：拉力越大重心越低越靠后
      Object.assign(T, FIGHT, { hx: 0.1 * lx - 0.02, hz: 0.03 + 0.17 * pull * (1 - 0.55 * low) - gv * 0.05, hy: -0.045 - 0.1 * pull - 0.2 * low, hyaw: -0.18 - 0.38 * lx, hr: -0.1 * lx, hp: 0.04 * pull, sp: 0.04 + 0.3 * pull + 0.12 * up - 0.36 * low - gv * 0.12, sy: -0.3 * lx, sr: -0.3 * lx, gx: 0.13 + 0.13 * lx, gy: 0.99 + 0.17 * up - 0.12 * low + 0.03 * pull, gz: -0.25 - 0.05 * low - gv * 0.07 + 0.03 * pull, rp: 0.72 + 0.62 * up - 0.84 * low - gv * 0.16, ry: -lx * 1.12, rs: 0.34, ls: 0.84, cr: rl > 0.04 ? 1 : 0, rw: gv * (1 - Math.min(1, rl * 8)), rx: 0.36 + 0.1 * lx, rY: 1.18, rz: -0.34, fLx: -0.2 - 0.06 * Math.max(0, -lx), fRx: 0.2 + 0.08 * Math.max(0, lx), fRz: 0.24 + 0.07 * pull });
      rate = 9;
    } else if (a.mode === 'cast') {
      let i = 0; while (i < CAST.length - 2 && k > CAST[i + 1]![0]) i++; const [k0, A] = CAST[i]!, [k1, C] = CAST[i + 1]!, u = ease(clamp((k - k0) / (k1 - k0))); for (const q of KEYS) T[q] = lerp(A[q] ?? P0[q], C[q] ?? P0[q], u); rate = 26;
    } else if (a.mode === 'wait') {
      const hold = smooth(0.2, 0.7, Math.sin(t * 0.23) * 0.5 + 0.5); Object.assign(T, { fLx: -0.15, fLz: -0.15, fRx: 0.16, fRz: 0.1, fRa: -0.4, hz: 0.01, hy: -0.03, hx: 0.025 * Math.sin(t * 0.4), hr: 0.03, sp: -0.05, sy: 0.04, gx: 0.17 + 0.05 * lx, gy: 1.0 + 0.06 * ly, gz: -0.28, rp: 0.4 + 0.35 * ly + 0.015 * br, ry: -lx * 0.7 + 0.03, rs: 0.34, ls: 0.82, lw: 1 - hold, lx: -0.25, ly: 0.98, lz: -0.02 }); rate = 5;
    } else if (a.mode === 'land') {
      const p = ease(clamp(k / 0.42)), q = ease(clamp((k - 0.42) / 0.34)); Object.assign(T, FIGHT, { fLz: -0.22, fRz: 0.14, hz: lerp(0.12, 0.03, q), hy: lerp(-0.1 - 0.12 * Math.sin(p * PI), -0.02, q), sp: lerp(-0.1 * p + 0.12, 0.08, q), sy: lerp(-0.1, 0.05, q), hyaw: -0.1, gx: 0.29, gy: lerp(1.02, 1.2, p), gz: lerp(-0.24, -0.1, p), rp: lerp(0.8, 1.42, p), ry: -0.22 * p, rs: 0.42, lw: p, lx: lerp(-0.1, -0.16, q), ly: lerp(lerp(1.05, 0.82, p), 1.52, q), lz: lerp(-0.62, -0.42, q), kp: lerp(-0.42 * p, 0.1, q), ky: lerp(0, 0.24, q) }); rate = 10;
    } else if (a.mode === 'cheer') {
      const h = Math.abs(Math.sin(this.since * 4.4)), dn = Math.exp(-this.since * 0.35), hp = h * dn; Object.assign(T, { hy: -0.05 + 0.13 * hp, fLy: 0.1 * Math.max(0, hp - 0.25), fRy: 0.1 * Math.max(0, hp - 0.25), fLx: -0.17, fRx: 0.17, sp: 0.14, sr: 0.05 * Math.sin(this.since * 4.4), kp: 0.24, kr: 0.08 * Math.sin(this.since * 4.4), gx: 0.33, gy: 1.68 + 0.08 * h, gz: -0.08, rp: 1.28, ry: -0.5, rs: 0.42, lw: 1, lx: -0.34, ly: 1.72 + 0.12 * h, lz: -0.1 }); rate = 11;
    } else if (a.mode === 'sit') {
      const c = (t * 0.115) % 1, sip = smooth(0.42, 0.55, c) * (1 - smooth(0.72, 0.84, c)); Object.assign(T, { st: 1, kn: 1, hy: -0.77, hz: 0.06, hp: 0.05, sp: -0.12 + 0.2 * sip, sy: 0.05, kp: 0.1 * sip - 0.02, ky: 0.22 * Math.sin(t * 0.19) * (1 - sip), fLx: 0.13, fLz: -0.27, fLa: 1.25, fRx: -0.14, fRz: -0.36, fRa: -1.25, rw: 1, rx: lerp(0.1, 0.035, sip), rY: lerp(0.5, 0.728, sip), rz: lerp(-0.36, -0.185, sip), lw: 1, lx: -0.3, ly: 0.42, lz: -0.28 }); rate = 5;
    } else if (a.mode === 'steer' && x.helm !== 'none') {
      const v = clamp(Math.abs(boat.throttle)), brace = clamp(boat.speed / 14); Object.assign(T, { st: 1, fLx: -0.2, fRx: 0.2, fLz: -0.1, fRz: 0.12, hy: -0.03 - 0.03 * brace, hr: boat.steer * 0.07, sp: -0.03 - 0.08 * brace, ky: -boat.steer * 0.35 + 0.12 * Math.sin(t * 0.31), kp: 0.03 }); rate = 9;
      const to = (g: THREE.Vector3 | null, o: THREE.Vector3) => { if (!g) return false; this.root.worldToLocal(o.copy(g)); return true; };
      if (to(x.gripR, _a)) { T.rw = 1; T.rx = _a.x; T.rY = _a.y; T.rz = _a.z; } else { T.rw = 1; T.rx = 0.27; T.rY = 0.98; T.rz = 0.03; } if (to(x.gripL, _b)) { T.lw = 1; T.lx = _b.x; T.ly = _b.y; T.lz = _b.z; } else { T.lw = 1; const h = smooth(0.88, 0.97, Math.sin(t * 0.37)); T.lx = lerp(-0.27, -0.27, h); T.ly = lerp(0.98, 1.59, h); T.lz = lerp(0.04, -0.17, h); }
      if (x.helm === 'oars') { const mz = (_a.z + _b.z) / 2; Object.assign(T, { hz: (mz + 0.5) * 0.4, sp: -0.12 + (mz + 0.5) * 1.05, hy: -0.06 - 0.03 * v, fLz: -0.24, fRz: 0.2 }); rate = 22; } else if (x.helm === 'scull') { Object.assign(T, { hx: (_a.x + _b.x) * 0.16, sr: -(_a.x + _b.x) * 0.22, sy: clamp(-Math.atan2(_a.x, -_a.z) * 0.6, -1, 1), hyaw: clamp(-Math.atan2(_a.x, -_a.z) * 0.4, -0.8, 0.8) }); rate = 20; }
    } else { // 待机：竿如手杖拄地，看海，隔一阵扶一下斗笠
      const c = (t * 0.082 + 0.55) % 1, hat = smooth(0.06, 0.13, c) * (1 - smooth(0.24, 0.31, c)), sh = Math.sin(t * 0.21); Object.assign(T, { fLx: -0.13, fLz: -0.05, fRx: 0.15, fRz: 0.05, fRa: -0.45, hx: 0.03 * sh, hr: 0.035 * sh, hy: -0.012, sr: -0.03 * sh, sp: 0.02 + 0.012 * br, sy: 0.04, ky: 0.42 * Math.sin(t * 0.17) + 0.14 * Math.sin(t * 0.41), kp: 0.04 + 0.05 * Math.sin(t * 0.13), gx: 0.31, gy: 1.09, gz: -0.17, rp: 1.46, ry: -0.5, rs: 1.06, lw: 1, lx: lerp(-0.265, -0.255, hat), ly: lerp(0.8, 1.6, hat), lz: lerp(0.02, -0.18, hat) }); T.kp -= hat * 0.08; rate = 5;
    }
    T.sp += (br - 0.5) * 0.02; return rate;
  }
  /** 返回后：骨骼矩阵、竿曲线都已就绪（世界坐标） */
  update(x: AnglerCtx, rod: RodView, tipF: THREE.Vector3) {
    const { a, dt, t, boat, ship } = x, p = this.p; if (a.mode !== this.mode) { this.mode = a.mode; this.since = 0; } this.since += dt;
    // 站位：钓位与舵位相距三米以内就走过去，再远直接换位（镜头那时在远处或已切走）
    const goal = a.mode === 'steer' ? x.helmAt : x.stand; _a.copy(goal).sub(this.pos); const dist = _a.length(); let stepY = 0; if (dist > 3) { this.pos.copy(goal); this.reset(); } else if (dist > 0.004) { this.pos.addScaledVector(_a, Math.min(1, (2.7 * dt) / dist)); this.walk += dt * 9; stepY = clamp(dist * 4); }
    const rel = a.mode === 'steer' || a.face === undefined ? 0 : wrapPi(a.face - boat.yaw), f0 = this.face; this.face = dampAngle(this.face, stepY > 0.2 ? Math.atan2(-_a.x, -_a.z) * 0.6 + rel * 0.4 : rel, 6, dt); this.yawV = damp(this.yawV, wrapPi(this.face - f0) / Math.max(dt, 1e-3), 8, dt);
    _q.setFromEuler(_eu.set(-boat.pitch * 0.62, 0, -boat.roll * 0.62)); _q2.setFromAxisAngle(_y.set(0, 1, 0), this.face); this.root.matrix.compose(this.pos, _q.multiply(_q2), _x.set(1, 1, 1)); this.root.matrixWorld.multiplyMatrices(ship.matrixWorld, this.root.matrix);
    const tl = a.lean ?? [0, 0]; for (const i of [0, 1]) this.lean[i] = damp(this.lean[i]!, clamp(tl[i as 0 | 1], -1, 1), 9, dt); // 弯度走弹簧：猛顿时会过冲再回弹
    const tb = clamp(a.bend ?? 0, 0, 1.3); this.bendV += ((tb - this.bend) * 260 - this.bendV * 17) * dt; this.bend = Math.max(0, this.bend + this.bendV * dt);
    const T = this.tg, rate = this.target(x), kk = 1 - Math.exp(-rate * dt), first = this.since <= dt * 1.01 && !this.cape[0]!.on; for (const q of KEYS) p[q] += (T[q] - p[q]) * (first ? 1 : kk);
    const st = clamp(a.strain ?? 0), tr = st * st * (0.4 + 0.6 * clamp(this.bend)), tn = (n: number) => Math.sin(t * (57 + n * 7) + n * 3) * 0.6 + Math.sin(t * (83 + n * 5) + n) * 0.4; if (a.mode === 'fight') this.jig = damp(this.jig, tr, 6, dt); else this.jig = damp(this.jig, 0, 8, dt); const J = this.jig;
    const up = this.walk * 1; if (stepY > 0) { p.fLy = Math.max(p.fLy, stepY * 0.09 * Math.max(0, Math.sin(up))); p.fRy = Math.max(p.fRy, stepY * 0.09 * Math.max(0, -Math.sin(up))); }
    // 骨盆与躯干
    this.pelP.set(p.hx, 0.92 + p.hy, p.hz); this.pelQ.setFromEuler(_eu.set(p.hp, p.hyaw + this.yawV * 0.02, p.hr)); const set = (i: number, o: THREE.Vector3, q: THREE.Quaternion) => { this.bones[i]!.matrix.compose(o, q, _x.set(1, 1, 1)); this.bones[i]!.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.bones[i]!.matrix); }; set(B.pelvis, this.pelP, this.pelQ);
    const sq = _q.setFromEuler(_eu.set(p.sp * 0.45, p.sy * 0.45, p.sr * 0.45)); _q2.copy(this.pelQ).multiply(sq); _a.set(0, 0.11, 0).applyQuaternion(this.pelQ).add(this.pelP); set(B.spine, _a, _q2); _b.set(0, 0.12, 0).applyQuaternion(_q2).add(_a); this.chestQ.copy(_q2).multiply(_q.setFromEuler(_eu.set(p.sp * 0.55 + J * tn(1) * 0.006, p.sy * 0.55, p.sr * 0.55 + J * tn(2) * 0.006))); this.chestP.copy(_b); set(B.chest, this.chestP, this.chestQ);
    // 头：搏鱼、等口时盯着线的去向
    _c.set(0, 0.3, 0.005).applyQuaternion(this.chestQ).add(this.chestP); let hy = p.ky, hp = p.kp; if (x.l.on && (a.mode === 'fight' || a.mode === 'wait')) { this.root.worldToLocal(_d.copy(x.l.end)).sub(_c); hy += clamp(Math.atan2(-_d.x, -_d.z), -0.9, 0.9) * 0.75; hp += clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -0.5, 0.35) * 0.55; }
    _eu.setFromQuaternion(this.chestQ); this.headQ.slerp(_q.setFromEuler(_eu.set(hp * 0.8 + _eu.x * 0.3, hy * 0.75 + _eu.y * 0.45, p.kr + _eu.z * 0.45)), first ? 1 : 1 - Math.exp(-10 * dt)); this.headP.copy(_c); set(B.head, _c, this.headQ);
    // 竿
    const rp = p.rp + J * tn(0) * 0.009, ry = p.ry + J * tn(3) * 0.006, D = this.vD.set(-Math.sin(ry) * Math.cos(rp), Math.sin(rp), -Math.cos(ry) * Math.cos(rp)), R = this.vR.set(Math.cos(ry), 0, -Math.sin(ry)), base = this.vB.set(p.gx, p.gy, p.gz).addScaledVector(D, -p.rs); base.applyMatrix4(this.root.matrixWorld); D.transformDirection(this.root.matrixWorld); R.transformDirection(this.root.matrixWorld);
    if (p.st > 0.002) { const s = ease(clamp(p.st)); _a.copy(x.rackP).applyMatrix4(ship.matrixWorld); _b.copy(x.rackD).normalize().transformDirection(ship.matrixWorld); _c.crossVectors(_b, _z.set(0, 1, 0)).normalize(); base.lerp(_a, s); base.y += Math.sin(s * PI) * 0.25; D.lerp(_b, s).normalize(); R.lerp(_c, s).addScaledVector(D, -R.dot(D)).normalize(); }
    this.flex(x, rod, base, D, R, tipF); rod.spin += dt * (a.mode === 'fight' || a.mode === 'land' ? (a.reel ?? 0) * 13 - (a.give ? 26 : 0) : 0);
    // 臂
    const iw = _m.copy(this.root.matrixWorld).invert(), Dl = this.dl.copy(D).transformDirection(iw), hold = 1 - clamp(p.st * 1.6);
    for (const s of [-1, 1] as const) {
      const left = s < 0, sh = this.sh.set(s * 0.175, 0.22, 0).applyQuaternion(this.chestQ).add(this.chestP), off = left ? Math.max(p.lw, 1 - hold) : Math.max(p.rw, 1 - hold), g = this.gp, fr = this.fr.set(left ? p.lx : p.rx, left ? p.ly : p.rY, left ? p.lz : p.rz), ax = this.ax.copy(Dl);
      rod.at(left ? p.ls : p.rs, 0, 0, g).applyMatrix4(iw); if (!left && p.cr > 0.01) { rod.crank(_a).applyMatrix4(iw); g.lerp(_a, ease(clamp(p.cr))); ax.lerp(_b.copy(R).transformDirection(iw).negate(), clamp(p.cr)).normalize(); }
      g.lerp(fr, ease(clamp(off))); const el = this.el.set(s * 0.09, -0.24, 0.12).applyQuaternion(this.chestQ).add(sh); _y.copy(el).sub(g); const fa = _a.copy(_y).normalize(); if (off > 0.001) { _b.set(0, 0, -1).addScaledVector(fa, fa.z); if (a.mode === 'sit' && !left) _b.set(-0.5, 0.86, 0); if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0); ax.lerp(_b.normalize(), ease(clamp(off))).normalize(); }
      _y.addScaledVector(ax, -_y.dot(ax)); if (_y.lengthSq() < 1e-5) _y.set(0, 1, 0); _y.normalize(); _y.lerp(fa, 0.35).addScaledVector(ax, -_y.dot(ax)).normalize(); const wr = this.wr.copy(g).addScaledVector(_y, 0.086); _z.copy(ax).negate(); _x.crossVectors(_y, _z); _q2.setFromRotationMatrix(this.hm.makeBasis(_x, _y, _z)); const hq = this.hq.copy(_q2);
      _b.set(s * 0.62, -0.72, 0.62); if (a.mode === 'cheer' || g.y > sh.y) _b.set(s * 1, -0.35, 0.3); if (a.mode === 'cast') _b.set(s * 0.9, -0.5, 0.35); this.limb(sh, wr, 0.28, 0.25, _b.applyQuaternion(this.chestQ), left ? B.uaL : B.uaR, 1, set); set(left ? B.haL : B.haR, wr, hq);
      if (!left) { this.tea.visible = a.mode === 'sit' && off > 0.8; if (this.tea.visible) { this.tea.matrix.makeTranslation(g.x, g.y + 0.01, g.z); this.tea.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.tea.matrix); } }
    }
    // 腿
    for (const s of [-1, 1] as const) { const L = s < 0, fa = L ? p.fLa : p.fRa, fy = (L ? p.fLy : p.fRy) + 0.07 + p.kn * 0.01, hip = this.sh.set(s * 0.095, -0.04, 0).applyQuaternion(this.pelQ).add(this.pelP), an = this.wr.set(L ? p.fLx : p.fRx, fy, L ? p.fLz : p.fRz), pole = _b.set(-Math.sin(fa) * 0.8 + s * (0.12 + p.kn * 1.7), p.kn * 0.35, -Math.cos(fa) * (1 - p.kn * 0.55)); this.limb(hip, an, 0.412, 0.402, pole, L ? B.thL : B.thR, -1, set); set(L ? B.ftL : B.ftR, an, _q.setFromEuler(_eu.set(L || p.fRy < 0.02 ? 0 : -0.35, fa, p.kn * s * -0.75))); }
    this.cloth(x, set);
  }
  private vD = V(); private vR = V(); private vB = V(); private dl = V(); private sh = V(); private gp = V(); private fr = V(); private ax = V(); private el = V(); private wr = V(); private hq = Q(); private hm = new THREE.Matrix4(); private mid = V(); private dir = V(); private pl = V(); private qa = Q();
  /** 两骨 IK。sgn=1 时极向为骨的 +z（肘朝后），-1 时为 -z（膝朝前）；够不着时把目标拉回 */
  private limb(A: THREE.Vector3, T: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, bone: number, sgn: number, set: (i: number, o: THREE.Vector3, q: THREE.Quaternion) => void) {
    const d = this.dir.copy(T).sub(A); let L = d.length(); d.divideScalar(L || 1); const mx = l1 + l2 - 0.004; if (L > mx) { L = mx; T.copy(A).addScaledVector(d, L); } L = Math.max(L, Math.abs(l1 - l2) + 0.03); const c = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)), pl = this.pl.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), m = this.mid.copy(A).addScaledVector(d, c).addScaledVector(pl, h);
    for (let i = 0; i < 2; i++) { const o = i ? m : A, e = i ? T : m; _y.copy(o).sub(e).normalize(); _z.copy(pl).multiplyScalar(sgn).addScaledVector(_y, -pl.dot(_y) * sgn).normalize(); _x.crossVectors(_y, _z); set(bone + i, o, this.qa.setFromRotationMatrix(this.hm.makeBasis(_x, _y, _z))); }
  }
  /** 竿的受力：弦拉力 + 抛竿惯性 + 自重与余振 */
  private flex(x: AnglerCtx, rod: RodView, base: THREE.Vector3, D: THREE.Vector3, R: THREE.Vector3, out: THREE.Vector3) {
    const { a, l, dt } = x, k = clamp(a.k ?? 0), f = this.lineDir; rod.tip(out); let F = 0.1; const w = this.pl.set(0, -0.055, 0);
    if (a.mode === 'cast') { const g = smooth(0.4, 0.5, k) * (1 - smooth(0.54, 0.6, k)); F = g * 11; f.copy(this.dl.set(0, 1, 0).crossVectors(R, D)).multiplyScalar(k > 0.38 ? 1 : 0.3).addScaledVector(D, -0.55).normalize(); if (g < 0.01) F = 0; w.addScaledVector(this.dl.crossVectors(R, D), -0.5 * Math.exp(-Math.max(0, k - 0.58) * 26) * smooth(0.55, 0.6, k) * Math.cos((k - 0.58) * 60)); }
    else if (l.on && p01(x) > 0) { this.dl.copy(l.end).sub(out); if (this.dl.lengthSq() > 1e-4) f.lerp(this.dl.normalize(), 1 - Math.exp(-20 * dt)).normalize(); F = 0.12 + Math.pow(clamp(this.bend, 0, 1.3), 1.45) * 15; } else f.lerp(this.dl.set(0, -1, 0), 1 - Math.exp(-6 * dt)).normalize();
    if (this.p.st > 0.5) F = 0.08; // 竿尖余振：把上一帧的竿尖加速度喂给弹簧
    this.wobV.addScaledVector(this.wob, -420 * dt).multiplyScalar(Math.exp(-5.5 * dt)); this.dl.copy(out).sub(this.tipPrev); if (this.dl.lengthSq() < 4) this.wobV.addScaledVector(this.dl, -0.9); this.tipPrev.copy(out); this.wob.addScaledVector(this.wobV, dt); this.wob.clampLength(0, 0.22); if (this.jig > 0.01) w.addScaledVector(R, Math.sin(x.t * 71) * 0.012 * this.jig); w.add(this.wob);
    rod.solve(base, D, R, f, F, w); rod.tip(out);
  }
  private reset() { for (const c of this.cape) c.on = false; this.wob.set(0, 0, 0); this.wobV.set(0, 0, 0); }
  /** 蓑衣、带头、发辫：一端固定的软杆，世界坐标里积分，风与船的加速都会带动它们 */
  private cloth(x: AnglerCtx, set: (i: number, o: THREE.Vector3, q: THREE.Quaternion) => void) {
    const dt = Math.min(x.dt, 1 / 30), n = NCAPE + 4, W = U.uWind.value, gust = 0.7 + 0.3 * Math.sin(x.t * 1.3) + 0.25 * Math.sin(x.t * 3.7), rw = this.root.matrixWorld, iw = _m.copy(rw).invert(), yaw = _q2.setFromAxisAngle(_y.set(0, 1, 0), this.p.hyaw * 0.6);
    for (let i = 0; i < n; i++) {
      const c = this.cape[i]!, cp = i < NCAPE, b = cp ? B.cape + i : [B.sashA, B.sashB, B.hair, B.cord][i - NCAPE]!, par = cp ? this.chestQ : i < NCAPE + 2 ? this.pelQ : this.headQ, pp = cp ? this.chestP : i < NCAPE + 2 ? this.pelP : this.headP, rj = cp ? B.chest : i < NCAPE + 2 ? B.pelvis : B.head, r = REST[b]!, r0 = REST[rj]!, L = cp ? CAPE_LEN : i < NCAPE + 2 ? 0.38 : 0.17;
      const o = this.sh.set(r[0] - r0[0], r[1] - r0[1], r[2] - r0[2]).applyQuaternion(par).add(pp), an = capeAng(i), rd = this.fr.set(cp ? Math.sin(an) * 0.19 : 0, -1, cp ? Math.cos(an) * 0.13 : i < NCAPE + 2 ? -0.04 : i === NCAPE + 2 ? 0.05 : -0.1).normalize(); _b.copy(rd).applyQuaternion(par).multiplyScalar(cp ? 0.45 : 0.25); _a.copy(rd).applyQuaternion(cp ? yaw : _q.identity()).multiplyScalar(cp ? 0.55 : 0.75).add(_b).normalize();
      const tw = this.gp.copy(o).addScaledVector(_a, L); if (cp) { const k = this.p.kn; if (k > 0.01) { tw.y = Math.max(tw.y, 0.1); tw.x += Math.sin(an) * 0.16 * k; tw.z += Math.cos(an) * 0.14 * k; } } tw.applyMatrix4(rw); if (!c.on) { c.p.copy(tw); c.v.set(0, 0, 0); c.on = true; }
      const ks = cp ? 95 : 34, kd = cp ? 7.5 : 3.2, wd = cp ? 0.5 : 1.5; for (let h = 0; h < 2; h++) { const q = dt / 2; c.v.x += ((tw.x - c.p.x) * ks + (W.x * wd * gust * (0.7 + 0.3 * Math.sin(x.t * 5 + i)) - c.v.x * kd)) * q; c.v.y += ((tw.y - c.p.y) * ks - c.v.y * kd) * q; c.v.z += ((tw.z - c.p.z) * ks + (W.y * wd * gust * (0.7 + 0.3 * Math.sin(x.t * 5.6 + i * 1.3)) - c.v.z * kd)) * q; c.p.addScaledVector(c.v, q); }
      const e = this.wr.copy(c.p).applyMatrix4(iw); if (cp) { const dx = e.x - this.pelP.x, dz = e.z - this.pelP.z, q = Math.hypot(dx / 0.3, dz / 0.225); if (q < 1) { e.x = this.pelP.x + dx / Math.max(q, 0.05); e.z = this.pelP.z + dz / Math.max(q, 0.05); } } // 不穿进身体
      _c.copy(e).sub(o); if (_c.lengthSq() < 1e-6) _c.copy(_a); _c.normalize(); c.p.copy(o).addScaledVector(_c, L).applyMatrix4(rw); _b.copy(rd).applyQuaternion(par); _q.setFromUnitVectors(_b, _c); this.qa.copy(_q).multiply(par); set(b, o, this.qa);
    }
  }
  /** 头顶世界坐标，给界面与镜头用 */
  head(o: THREE.Vector3) { return o.set(0, 0.16, 0).applyQuaternion(this.headQ).add(this.headP).applyMatrix4(this.root.matrixWorld); }
  /** 左手掌心世界坐标：起鱼时弦与鱼从这里垂下去 */
  palm(o: THREE.Vector3) { return o.set(0, -0.09, 0).applyMatrix4(this.bones[B.haL]!.matrixWorld); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); this.tea.geometry.dispose(); }
}
const p01 = (x: AnglerCtx) => (x.a.mode === 'steer' || x.a.mode === 'sit' || x.a.mode === 'idle' ? 0 : 1);
