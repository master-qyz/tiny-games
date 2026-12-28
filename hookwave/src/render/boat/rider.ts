// 钓手的动作：每个姿态只写一组目标参数（重心、躯干、脚位、竿位、手的去处），逐参数阻尼过渡，再由两骨 IK 收尾。
// 所有计算在「脚下坐标系」里做：原点在钓位甲板，-z 为面向。骨骼是平铺的，矩阵直接写，不走层级。动作的节拍全部取自 uBeat，人永远踩在拍子上。
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../../core/math';
import { U } from '../shared';
import type { AnglerPose, AnglerRig, BoatPose, LineState } from '../api';
import { B, HAND, NBONE, NHEM, REST, SOFT, dudeMesh, type Look } from './dude';
import { ROD, type RodView } from './axe';
import { K, Mesher, paint, xf } from './geo';
import { C, MT, PL } from './kit';
import { cell } from './art';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), PI = Math.PI;
/** hx.. 骨盆位移与转角；sp sy sr 躯干俯仰（正为后仰）、扭转、侧倾；kp ky kr 头；f* 脚；tp 左脚尖抬起；g* 后手握点；rp ry ro 竿俯仰、偏航、绕轴翻；rs ls 两手在竿上的位置，sm 右手横过琴弦的偏移；lw rw 手离竿去别处的程度；l* r* 去处；cr 右手摇轮；kn 膝外展 ku 膝抬起；st 竿入架 */
const P0 = { hx: 0, hy: 0, hz: 0, hyaw: 0, hp: 0, hr: 0, sp: 0, sy: 0, sr: 0, kp: 0, ky: 0, kr: 0, fLx: -0.15, fLz: 0, fLy: 0, fLa: 0.16, fRx: 0.15, fRz: 0, fRy: 0, fRa: -0.16, tp: 0, gx: 0.2, gy: 1, gz: -0.32, rp: 0.5, ry: 0.2, ro: 0, rs: ROD.rear as number, ls: ROD.front as number, sm: 0, lw: 0, rw: 0, lx: -0.28, ly: 0.95, lz: 0, rx: 0.28, rY: 0.95, rz: 0, cr: 0, kn: 0, ku: 0, st: 0 };
type Pose = typeof P0; type Key = keyof Pose; const KEYS = Object.keys(P0) as Key[];
export type HelmKind = 'tiller' | 'wheel' | 'none';
const ease = (t: number) => t * t * (3 - 2 * t);
const FIGHT: Partial<Pose> = { fLx: -0.24, fLz: -0.32, fLa: 0.25, fRx: 0.25, fRz: 0.28, fRa: -0.85 };
/** 抛竿关键帧：起势 → 左手指向落点、竿引过肩 → 踏步 → 甩出 → 送竿、后脚蹬起 → 落定。单手抡，另一只手做配重 */
const CAST: [number, Partial<Pose>][] = [
  [0, { ...FIGHT, gx: 0.24, gy: 1.08, gz: -0.28, rp: 0.7, ry: 0, lw: 1, lx: -0.34, ly: 1.12, lz: -0.2 }],
  [0.4, { ...FIGHT, fLz: -0.24, fLy: 0.16, fRz: 0.24, hz: 0.17, hyaw: -0.62, hy: -0.09, sp: 0.3, sy: -0.62, sr: -0.14, kp: 0.12, ky: 0.7, gx: 0.36, gy: 1.52, gz: 0.12, rp: 2.6, ry: -0.2, lw: 1, lx: -0.12, ly: 1.52, lz: -0.6 }],
  [0.47, { ...FIGHT, fLz: -0.52, fLy: 0.03, fRz: 0.26, hz: 0.04, hyaw: -0.4, hy: -0.1, sp: 0.24, sy: -0.44, kp: 0.1, ky: 0.45, gx: 0.34, gy: 1.6, gz: 0.0, rp: 2.34, ry: -0.12, lw: 1, lx: -0.2, ly: 1.46, lz: -0.52 }],
  [0.57, { ...FIGHT, fLz: -0.56, fRz: 0.28, hz: -0.16, hy: -0.1, hyaw: 0.12, sp: -0.16, sy: 0.24, gx: 0.2, gy: 1.6, gz: -0.42, rp: 1.02, ry: 0, lw: 1, lx: -0.42, ly: 1.16, lz: -0.12 }],
  [0.68, { ...FIGHT, fLz: -0.58, fRy: 0.26, fRz: 0.5, hz: -0.27, hy: -0.12, hyaw: 0.46, sp: -0.42, sy: 0.42, kp: 0.12, ky: -0.3, gx: 0.06, gy: 1.2, gz: -0.6, rp: 0.14, ry: 0.05, lw: 1, lx: -0.5, ly: 1.22, lz: 0.3 }],
  [1, { ...FIGHT, fLz: -0.28, fRz: 0.16, gx: 0.18, gy: 1.02, gz: -0.32, rp: 0.5, lw: 0, lx: -0.3, ly: 1.2, lz: -0.2 }],
];

const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _q = Q(), _q2 = Q(), _m = new THREE.Matrix4(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');
export interface RiderCtx { t: number; dt: number; boat: BoatPose; a: AnglerPose; l: LineState; helm: HelmKind; /** 盘或舵柄的握点（世界坐标），无则空 */ gripL: THREE.Vector3 | null; gripR: THREE.Vector3 | null; stand: THREE.Vector3; helmAt: THREE.Vector3; rackP: THREE.Vector3; rackD: THREE.Vector3; ship: THREE.Object3D }

/** 汽水罐：待着没事的时候喝 */
function sodaMesh() { const m = new Mesher('soda'), c = cell('lemon'); m.use(PL(C.volt, 0.2, 1)); m.lathe([[0.026, -0.058], [0.032, -0.05], [0.032, 0.046], [0.026, 0.057]], 14); m.use(PL(C.coral, 0.2, 1)); m.lathe([[0.0324, -0.035], [0.0326, -0.03], [0.0326, -0.02], [0.0324, -0.015]], 14); m.use(MT(C.chrome, 0.2)); m.lathe([[0.026, 0.056], [0.0275, 0.06], [0.024, 0.0605], [0.022, 0.056], [0, 0.0555]], 14); m.lathe([[0, -0.055], [0.022, -0.056], [0.026, -0.058]], 14); m.use(paint(K.DECAL, C.volt, 0.2)); m.with(xf(0, 0.012, -0.0335, 0, PI), () => m.grid(1, 1, (u, v) => [(u * 2 - 1) * 0.022, (v * 2 - 1) * 0.022, 0], { uv: (u, v) => [c[0] + (c[2] - c[0]) * u, c[1] + (c[3] - c[1]) * v] })); m.use(PL(C.pink, 0.4)); m.tube([[0.006, 0.05, 0], [0.01, 0.1, 0.006], [0.02, 0.118, 0.012]], 0.0035, 5); return m; }

export class Rider {
  root = new THREE.Group(); mesh: THREE.SkinnedMesh; soda: THREE.Mesh; private bones: THREE.Bone[] = []; private p: Pose = { ...P0 }; private tg: Pose = { ...P0 };
  private pos = new THREE.Vector3(1e9, 0, 0); private face = 0; private walk = 0; private yawV = 0; private soft = SOFT.map(() => ({ p: V(), v: V(), on: false })); private chestQ = Q(); private chestP = V(); private pelQ = Q(); private pelP = V(); private headQ = Q(); private headP = V();
  private lean = [0, 0]; private bend = 0; private bendV = 0; private wob = V(); private wobV = V(); private tipPrev = V(); private lineDir = new THREE.Vector3(0, -1, 0); private mode = ''; private since = 0; private jig = 0; private heave = 0; private kick = 0; private beatN = 0; private was = 0;
  tris = 0; private det: number;
  constructor(mat: THREE.Material, /** 蒙皮与普通网格要各用各的材质，共用会让 three 每帧重取程序 */ skin: THREE.Material, parent: THREE.Object3D, det: number, look: Look = {}) {
    this.det = det; for (let i = 0; i < NBONE; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.makeTranslation(...REST[i]); this.bones.push(b); this.root.add(b); }
    const m = dudeMesh(det, look); this.tris = m.tris; this.mesh = new THREE.SkinnedMesh(m.build(), skin); this.mesh.bind(new THREE.Skeleton(this.bones, REST.map((r) => new THREE.Matrix4().makeTranslation(-r[0], -r[1], -r[2]))), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.cast = 'near'; this.root.add(this.mesh); this.root.matrixAutoUpdate = false; parent.add(this.root);
    this.soda = new THREE.Mesh(sodaMesh().build(), mat); this.soda.castShadow = true; this.soda.matrixAutoUpdate = false; this.soda.visible = false; this.soda.updateMatrixWorld = () => {}; this.root.add(this.soda);
  }
  setLook(l: Look) { const g = dudeMesh(this.det, l); this.tris = g.tris; this.mesh.geometry.dispose(); this.mesh.geometry = g.build(); }
  private target(x: RiderCtx) {
    const T = this.tg, { a, t, boat } = x, k = clamp(a.k ?? 0), lx = this.lean[0], ly = this.lean[1], s = clamp(a.strain ?? 0), bd = clamp(this.bend, 0, 1.2), bt = this.kick; Object.assign(T, P0);
    const br = Math.sin(t * 1.55) * 0.5 + 0.5; let rate = 7;
    if (a.mode === 'fight') {
      const pull = clamp(bd * 0.75 + s * 0.4), low = Math.max(0, -ly), up = Math.max(0, ly), gv = a.give ? 1 : 0, rl = clamp(Math.abs(a.reel ?? 0)), hv = this.heave; // 弓步后坐：拉力越大重心越低越靠后，前脚跟扎进甲板；放线时整个人被往前扯
      Object.assign(T, FIGHT, { hx: 0.12 * lx - 0.02, hz: 0.02 + 0.24 * pull * (1 - 0.5 * low) - gv * 0.12 + hv * 0.06, hy: -0.06 - 0.15 * pull - 0.2 * low - gv * 0.03, hyaw: -0.42 - 0.34 * lx, hr: -0.12 * lx, hp: 0.06 * pull, sp: 0.02 + 0.46 * pull + 0.16 * up - 0.4 * low - gv * 0.3 + hv * 0.12, sy: -0.12 - 0.3 * lx, sr: -0.34 * lx, kr: -0.12 * lx, kp: -0.1 * pull,
        gx: 0.15 + 0.13 * lx, gy: 1.02 + 0.2 * up - 0.14 * low + 0.05 * pull, gz: -0.31 - 0.05 * low - gv * 0.1 + 0.07 * pull, rp: 0.74 + 0.62 * up - 0.84 * low - gv * 0.22 + hv * 0.1, ry: 0.16 - lx * 1.12, ls: ROD.front - 0.31 * smooth(0.25, 0.8, lx), cr: rl > 0.04 ? 1 : 0, rw: 0, fLx: -0.24 - 0.08 * Math.max(0, -lx), fRx: 0.25 + 0.1 * Math.max(0, lx), fLz: -0.32 - 0.1 * pull, fRz: 0.26 + 0.1 * pull, tp: 0.38 * smooth(0.35, 0.9, pull) });
      if (gv) { T.lw = 0; T.rw = 0.85; T.rx = 0.42 + 0.06 * Math.sin(t * 9); T.rY = 1.42; T.rz = -0.12 + 0.06 * Math.cos(t * 9); } // 放线：右手甩开，任它跑
      rate = 9;
    } else if (a.mode === 'cast') {
      let i = 0; while (i < CAST.length - 2 && k > CAST[i + 1][0]) i++; const [k0, A] = CAST[i], [k1, D] = CAST[i + 1], u = ease(clamp((k - k0) / (k1 - k0))); for (const q of KEYS) T[q] = lerp(A[q] ?? P0[q], D[q] ?? P0[q], u); rate = 26;
    } else if (a.mode === 'wait') { // 等口：一手按着耳罩听水下的拍子，脚尖点着地
      const ear = smooth(0.25, 0.6, Math.sin(t * 0.23 + 1.2) * 0.5 + 0.5); Object.assign(T, { fLx: -0.18, fLz: -0.2, fRx: 0.19, fRz: 0.12, fRa: -0.55, hz: 0.02, hy: -0.035 - 0.014 * bt, hyaw: -0.3, hx: 0.03 * Math.sin(t * 0.4), hr: 0.05, sp: 0.02, sy: -0.02, sr: -0.04, tp: 0.3 * (1 - bt), gx: 0.18 + 0.05 * lx, gy: 1.02 + 0.06 * ly, gz: -0.33, rp: 0.42 + 0.35 * ly + 0.015 * br, ry: 0.14 - lx * 0.7, lw: ear, lx: -0.215, ly: 1.585, lz: -0.05, kr: 0.2 * ear, kp: -0.04 - 0.07 * bt, ky: 0.12 }); rate = 7;
    } else if (a.mode === 'land') {
      const p = ease(clamp(k / 0.42)), q = ease(clamp((k - 0.42) / 0.34)); Object.assign(T, FIGHT, { fLz: -0.26, fRz: 0.18, hz: lerp(0.18, 0.02, q), hy: lerp(-0.12 - 0.16 * Math.sin(p * PI), -0.02, q), sp: lerp(0.22 - 0.36 * p, 0.12, q), sy: lerp(-0.1, 0.06, q), hyaw: -0.12, gx: 0.34, gy: lerp(1.02, 1.22, p), gz: lerp(-0.28, -0.12, p), rp: lerp(0.8, 1.42, p), ry: -0.26 * p, lw: p, lx: lerp(-0.1, -0.18, q), ly: lerp(lerp(1.05, 0.82, p), 1.58, q), lz: lerp(-0.6, -0.44, q), kp: lerp(-0.42 * p, 0.12, q), ky: lerp(0, 0.24, q) }); rate = 10;
    } else if (a.mode === 'cheer') { // 庆祝：先蹲后跳，劈叉收腿，落地扎马步，竿指天、左手比个摇滚
      const s0 = this.since, j = clamp((s0 - 0.16) / 0.62), air = 4 * j * (1 - j), sq = smooth(0, 0.14, s0) * (1 - smooth(0.14, 0.24, s0)) + smooth(0.74, 0.8, s0) * (1 - smooth(0.84, 1.05, s0)), on = smooth(0.9, 1.15, s0), b = bt * on;
      Object.assign(T, { hy: -0.05 + 0.42 * air - 0.24 * sq - 0.07 * on - 0.05 * b, fLy: 0.4 * air, fRy: 0.44 * air, fLx: -0.17 - 0.12 * air - 0.1 * on, fRx: 0.17 + 0.12 * air + 0.1 * on, fLz: -0.05 - 0.14 * air, fRz: 0.02 + 0.2 * air, fLa: 0.5, fRa: -0.5, sp: 0.18 + 0.1 * air, sr: 0.1 * on * Math.sin(this.beatN * PI), hx: 0.04 * on * Math.cos(this.beatN * PI), kp: 0.2 - 0.26 * b, kr: 0.1 * on * Math.cos(this.beatN * PI), gx: 0.37, gy: 1.72 + 0.06 * b, gz: -0.06, rp: 1.24 + 0.12 * b, ry: -0.6, lw: 1, lx: -0.4, ly: 1.7 + 0.16 * Math.max(air, b), lz: -0.12 }); rate = s0 < 1.1 ? 22 : 13;
    } else if (a.mode === 'sit') { // 坐甲板上，屈着腿，一手撑在身后，一手汽水
      const c = (t * 0.115) % 1, sip = smooth(0.42, 0.55, c) * (1 - smooth(0.72, 0.84, c)); Object.assign(T, { st: 1, ku: 1, hy: -0.76, hz: 0.12, hp: 0.2, sp: 0.1 + 0.16 * sip, sy: 0.06, kp: 0.12 * sip - 0.05 * bt, ky: 0.26 * Math.sin(t * 0.19) * (1 - sip), fLx: -0.16, fLz: -0.46, fLa: 0.15, fRx: 0.13, fRz: -0.3, fRa: -0.12, tp: 0.35 * (1 - bt), rw: 1, rx: lerp(0.3, 0.05, sip), rY: lerp(0.62, 0.8, sip), rz: lerp(-0.18, -0.12, sip), lw: 1, lx: -0.3, ly: 0.075, lz: 0.42 }); rate = 5;
    } else if (a.mode === 'steer' && x.helm === 'none') { // 踩浪站姿：侧身、双臂张开、压着弯走
      const v = clamp(boat.speed / 14), st = boat.steer, w = Math.sin(t * 1.1) * 0.03; Object.assign(T, { st: 1, hyaw: -1.15, hy: -0.13 - 0.16 * v - 0.05 * Math.abs(st), hx: 0.1 * st, hz: -0.02, hp: 0, sp: -0.1 - 0.16 * v, sy: 0.1, sr: 0.08 + 0.1 * v, hr: 0, fLx: -0.02, fLz: -0.36, fLa: -0.75, fRx: 0.03, fRz: 0.36, fRa: -1.5, ky: 0.72, kp: 0.06, kr: 0.12 * st, lw: 1, lx: -0.14 - 0.12 * st, ly: 1.1 - 0.1 * v + 0.16 * st + w, lz: -0.62, rw: 1, rx: 0.02 - 0.1 * st, rY: 1.22 - 0.06 * v - 0.16 * st - w, rz: 0.6 }); rate = 7;
    } else if (a.mode === 'steer') {
      const brace = clamp(boat.speed / 14), nod = bt * 0.05; Object.assign(T, { st: 1, fLx: -0.21, fRx: 0.21, fLz: -0.1, fRz: 0.14, hy: -0.04 - 0.05 * brace, hr: boat.steer * 0.08, sp: 0.04 - 0.1 * brace, sr: boat.steer * 0.1, ky: -boat.steer * 0.35 + 0.12 * Math.sin(t * 0.31), kp: 0.03 - nod }); rate = 9;
      const to = (g: THREE.Vector3 | null, o: THREE.Vector3) => { if (!g) return false; this.root.worldToLocal(o.copy(g)); return true; };
      T.rw = 1; if (to(x.gripR, _a)) { T.rx = _a.x; T.rY = _a.y; T.rz = _a.z; } else { T.rx = 0.27; T.rY = 0.98; T.rz = 0.03; }
      T.lw = 1; if (to(x.gripL, _b)) { T.lx = _b.x; T.ly = _b.y; T.lz = _b.z; } else { const h = smooth(0.88, 0.97, Math.sin(t * 0.37)); T.lx = lerp(-0.2, -0.215, h); T.ly = lerp(0.62, 1.2, h); T.lz = lerp(-0.34, -0.05, h); }
      if (x.helm === 'tiller') Object.assign(T, { hy: -0.47, hz: 0.06, ku: 0.75, fLx: -0.17, fLz: -0.5, fRx: 0.16, fRz: -0.42, hyaw: -0.12, sp: 0.02 - 0.12 * brace, sy: -0.14, hp: 0.05 }); // 小艇：坐在尾凳上，手往后搭着舵柄
    } else { // 待机：把竿当琴抱着，右手扫弦、左手按品，跟着曲子点头
      const w = 0.5 + 0.5 * Math.cos(this.beatN * PI), sw = Math.sin(t * 0.21); Object.assign(T, { fLx: -0.17, fLz: -0.06, fRx: 0.19, fRz: 0.08, fRa: -0.5, hx: 0.025 * sw + 0.02 * (w - 0.5), hr: 0.05 * sw, hy: -0.03 - 0.022 * bt, hyaw: -0.16, sr: -0.05 * sw, sp: 0.06, sy: 0.08, tp: 0.32 * (1 - bt), ky: 0.34 * Math.sin(t * 0.17) + 0.12, kp: -0.06 - 0.14 * bt, kr: 0.07 * (w - 0.5) * 2, gx: 0.1, gy: 0.98, gz: -0.36, rp: 0.38, ry: 1.12, ro: 1.35, rs: 0.13, ls: 0.62 + 0.1 * smooth(-0.3, 0.3, Math.sin(this.beatN * 0.785)), sm: lerp(-0.055, 0.06, w) }); rate = 9;
    }
    T.sp += (br - 0.5) * 0.02; return rate;
  }
  /** 返回后：骨骼矩阵、竿曲线都已就绪（世界坐标） */
  update(x: RiderCtx, rod: RodView, tipF: THREE.Vector3) {
    const { a, dt, t, boat, ship } = x, p = this.p, rg = a.rig; if (a.mode !== this.mode) { this.mode = a.mode; this.since = 0; } this.since += dt;
    { const k = U.uBeat.value.x; if (k > 0.6 && this.was < 0.45) this.beatN++; if (k > 0.6 || k < 0.45) this.was = k; this.kick = damp(this.kick, clamp(k), 22, dt); }
    // 站位：钓位与舵位相距三米以内就走过去，再远直接换位（镜头那时在远处或已切走）
    const goal = a.mode === 'steer' ? x.helmAt : x.stand; _a.copy(goal).sub(this.pos); const dist = _a.length(); let stepY = 0; if (dist > 3) { this.pos.copy(goal); this.reset(); } else if (dist > 0.004) { this.pos.addScaledVector(_a, Math.min(1, (2.7 * dt) / dist)); this.walk += dt * 9; stepY = clamp(dist * 4); }
    const rel = a.mode === 'steer' || a.face === undefined ? 0 : wrapPi(a.face - boat.yaw), f0 = this.face; this.face = dampAngle(this.face, stepY > 0.2 ? Math.atan2(-_a.x, -_a.z) * 0.6 + rel * 0.4 : rel, rg ? 13 : 6, dt); this.yawV = damp(this.yawV, wrapPi(this.face - f0) / Math.max(dt, 1e-3), 8, dt);
    const lv = rg ? 1 - rg.tilt : 0.62; _q.setFromEuler(_eu.set(-boat.pitch * lv, 0, -boat.roll * lv)); _q2.setFromAxisAngle(_y.set(0, 1, 0), this.face); this.root.matrix.compose(this.pos, _q.multiply(_q2), _x.set(1, 1, 1)); this.root.matrixWorld.multiplyMatrices(ship.matrixWorld, this.root.matrix);
    const tl = a.lean ?? [0, 0]; for (const i of [0, 1]) this.lean[i] = damp(this.lean[i], clamp(tl[i as 0 | 1], -1, 1), 9, dt); // 弯度走弹簧：猛顿时会过冲再回弹；弯得快就是在扬竿，人跟着往后一挺
    const tb = clamp(a.bend ?? 0, 0, 1.3); this.bendV += ((tb - this.bend) * 260 - this.bendV * 17) * dt; this.bend = Math.max(0, this.bend + this.bendV * dt); this.heave = damp(this.heave, clamp(this.bendV * 0.22, -0.4, 1), 12, dt);
    const T = this.tg, rate = this.target(x), kk = 1 - Math.exp(-rate * dt), first = this.since <= dt * 1.01 && !this.soft[0].on; for (const q of KEYS) p[q] += (T[q] - p[q]) * (first ? 1 : kk);
    const st = clamp(a.strain ?? 0), tr = st * st * (0.4 + 0.6 * clamp(this.bend)), tn = (n: number) => Math.sin(t * (57 + n * 7) + n * 3) * 0.6 + Math.sin(t * (83 + n * 5) + n) * 0.4; this.jig = damp(this.jig, a.mode === 'fight' ? tr : 0, 7, dt); const J = this.jig, up = this.walk;
    if (stepY > 0) { p.fLy = Math.max(p.fLy, stepY * 0.12 * Math.max(0, Math.sin(up))); p.fRy = Math.max(p.fRy, stepY * 0.12 * Math.max(0, -Math.sin(up))); }
    if (rg) this.rigged(rg, ship);
    // 骨盆与躯干
    this.pelP.set(p.hx, 0.92 + p.hy, p.hz); this.pelQ.setFromEuler(_eu.set(p.hp, p.hyaw + this.yawV * 0.02, p.hr)); const set = (i: number, o: THREE.Vector3, q: THREE.Quaternion) => { this.bones[i].matrix.compose(o, q, _x.set(1, 1, 1)); this.bones[i].matrixWorld.multiplyMatrices(this.root.matrixWorld, this.bones[i].matrix); }; set(B.pelvis, this.pelP, this.pelQ);
    const sq = _q.setFromEuler(_eu.set(p.sp * 0.45, p.sy * 0.45, p.sr * 0.45)); _q2.copy(this.pelQ).multiply(sq); _a.set(0, 0.11, 0).applyQuaternion(this.pelQ).add(this.pelP); set(B.spine, _a, _q2); _b.set(0, 0.12, 0).applyQuaternion(_q2).add(_a);
    this.chestQ.copy(_q2).multiply(_q.setFromEuler(_eu.set(p.sp * 0.55 + J * tn(1) * 0.008, p.sy * 0.55, p.sr * 0.55 + J * tn(2) * 0.008))); this.chestP.copy(_b); set(B.chest, this.chestP, this.chestQ);
    // 头：搏鱼、等口时盯着线的去向
    _c.set(0, 0.29, 0.005).applyQuaternion(this.chestQ).add(this.chestP); let hy = p.ky, hp = p.kp; if (rg && rg.lookK > 0) { this.root.worldToLocal(_d.copy(rg.look)).sub(_c); hy += clamp(Math.atan2(-_d.x, -_d.z), -1.3, 1.3) * rg.lookK; hp += clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -0.6, 1.25) * rg.lookK; } else if (x.l.on && (a.mode === 'fight' || a.mode === 'wait')) { this.root.worldToLocal(_d.copy(x.l.end)).sub(_c); hy += clamp(Math.atan2(-_d.x, -_d.z), -0.9, 0.9) * 0.75 + 0.2; hp += clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -0.5, 0.35) * 0.55; }
    _eu.setFromQuaternion(this.chestQ); this.headQ.slerp(_q.setFromEuler(_eu.set(hp * 0.8 + _eu.x * 0.3, hy * 0.75 + _eu.y * 0.45, p.kr + _eu.z * 0.45)), first ? 1 : 1 - Math.exp(-14 * dt)); this.headP.copy(_c); set(B.head, _c, this.headQ);
    // 竿
    const rp = p.rp + J * tn(0) * 0.009, ry = p.ry + J * tn(3) * 0.006, D = this.vD.set(-Math.sin(ry) * Math.cos(rp), Math.sin(rp), -Math.cos(ry) * Math.cos(rp)), R = this.vR.set(Math.cos(ry), 0, -Math.sin(ry)); if (Math.abs(p.ro) > 1e-3) R.applyAxisAngle(D, p.ro); if (rg) this.reach(D); const base = this.vB.set(p.gx, p.gy, p.gz).addScaledVector(D, -p.rs); base.applyMatrix4(this.root.matrixWorld); D.transformDirection(this.root.matrixWorld); R.transformDirection(this.root.matrixWorld);
    if (p.st > 0.002) { const s = ease(clamp(p.st)); _a.copy(x.rackP).applyMatrix4(ship.matrixWorld); _b.copy(x.rackD).normalize().transformDirection(ship.matrixWorld); _c.crossVectors(_b, _z.set(0, 1, 0)); if (_c.lengthSq() < 1e-4) _c.set(1, 0, 0); _c.normalize(); base.lerp(_a, s); base.y += Math.sin(s * PI) * 0.25; D.lerp(_b, s).normalize(); R.lerp(_c, s).addScaledVector(D, -R.dot(D)).normalize(); }
    this.flex(x, rod, base, D, R, tipF); rod.spin += dt * (a.mode === 'fight' || a.mode === 'land' ? (a.reel ?? 0) * 13 - (a.give ? 26 : 0) : 0);
    // 臂
    const iw = _m.copy(this.root.matrixWorld).invert(), Dl = this.dl.copy(D).transformDirection(iw), hold = 1 - clamp(p.st * 1.6);
    for (const s of [-1, 1] as const) {
      const left = s < 0, sh = this.sh.set(s * 0.185, 0.21, 0).applyQuaternion(this.chestQ).add(this.chestP), off = left ? Math.max(p.lw, 1 - hold) : Math.max(p.rw, 1 - hold), g = this.gp, fr = this.fr.set(left ? p.lx : p.rx, left ? p.ly : p.rY, left ? p.lz : p.rz), ax = this.ax.copy(Dl); if (rg) fr.add(sh).lerp(_a.copy(left ? rg.handL : rg.handR).applyMatrix4(this.toRoot), left ? rg.grabL : rg.grabR);
      rod.at(left ? p.ls : p.rs, left ? 0 : p.sm, left ? 0 : Math.abs(p.ro) > 0.5 ? 0.05 : 0, g).applyMatrix4(iw); if (!left && p.cr > 0.01) { rod.crank(_a).applyMatrix4(iw); g.lerp(_a, ease(clamp(p.cr))); ax.lerp(_b.copy(R).transformDirection(iw).negate(), clamp(p.cr)).normalize(); }
      g.lerp(fr, ease(clamp(off))); const el = this.el.set(s * 0.1, -0.24, 0.12).applyQuaternion(this.chestQ).add(sh); _y.copy(el).sub(g); const fa = _a.copy(_y).normalize(); if (off > 0.001) { _b.set(0, 0, -1).addScaledVector(fa, fa.z); if (a.mode === 'sit' && !left) _b.set(-0.3, 0.95, 0); if (a.mode === 'cheer' && left) _b.set(0, 0.2, -1); if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0); ax.lerp(_b.normalize(), ease(clamp(off))).normalize(); }
      _y.addScaledVector(ax, -_y.dot(ax)); if (_y.lengthSq() < 1e-5) _y.set(0, 1, 0); _y.normalize(); _y.lerp(fa, 0.35).addScaledVector(ax, -_y.dot(ax)).normalize(); const wr = this.wr.copy(g).addScaledVector(_y, HAND * 0.94); _z.copy(ax).negate(); _x.crossVectors(_y, _z); _q2.setFromRotationMatrix(this.hm.makeBasis(_x, _y, _z)); const hq = this.hq.copy(_q2);
      _b.set(s * 0.66, -0.72, 0.62); if (g.y > sh.y - 0.02 && (rg || a.mode !== 'fight')) _b.set(s * 1, -0.35, 0.3); if (a.mode === 'cast') _b.set(s * 0.95, -0.4, 0.35); if (a.mode === 'sit') _b.set(s * 0.9, 0, 0.6); this.limb(sh, wr, 0.28, 0.25, _b.applyQuaternion(this.chestQ), left ? B.uaL : B.uaR, 1, set); set(left ? B.haL : B.haR, wr, hq);
      if (!left) { this.soda.visible = a.mode === 'sit' && off > 0.8; if (this.soda.visible) { const tilt = smooth(0.7, 0.8, p.rY); _a.set(g.x, g.y, g.z); this.soda.matrix.makeRotationX(tilt * 0.95).setPosition(_a); this.soda.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.soda.matrix); } }
    }
    // 腿
    for (const s of [-1, 1] as const) { const L = s < 0, fa = L ? p.fLa : p.fRa, ly = L ? p.fLy : p.fRy, tp = L ? p.tp : 0, hip = this.sh.set(s * 0.1, -0.04, 0).applyQuaternion(this.pelQ).add(this.pelP), an = this.wr.set(L ? p.fLx : p.fRx, ly + 0.07 + p.kn * 0.01, L ? p.fLz : p.fRz), pole = _b.set(-Math.sin(fa) * 0.8 + s * (0.14 + p.kn * 1.7), p.kn * 0.35 + p.ku * 1.6, -Math.cos(fa) * (1 - p.kn * 0.55)); this.limb(hip, an, 0.412, 0.398, pole, L ? B.thL : B.thR, -1, set); if (rg) this.foot(rg, L ? B.ftL : B.ftR, hip, an, fa, tp, set); else set(L ? B.ftL : B.ftR, an, _q.setFromEuler(_eu.set(tp * 0.9 - (ly > 0.02 ? Math.min(1.1, ly * 3.6) * (L ? 0.5 : 1) : 0), fa, p.kn * s * -0.75))); }
    this.cloth(x, set);
  }
  private vD = V(); private vR = V(); private vB = V(); private dl = V(); private sh = V(); private gp = V(); private fr = V(); private ax = V(); private el = V(); private wr = V(); private hq = Q(); private hm = new THREE.Matrix4(); private mid = V(); private dir = V(); private pl = V(); private qa = Q();
  /** 船身坐标 → 脚下坐标 */ private toRoot = new THREE.Matrix4(); /** 甲板在脚下坐标系里的朝上方向 */ private up = V();
  /** 照外面给的点摆：直接写进姿态参数，哪天撤掉就从这里接着阻尼 */
  private rigged(g: AnglerRig, ship: THREE.Object3D) {
    const p = this.p, m = this.toRoot.copy(this.root.matrixWorld).invert().multiply(ship.matrixWorld); for (const k in g.p) if (k in p) p[k as Key] = g.p[k];
    _a.copy(g.hip).applyMatrix4(m); p.hx = _a.x; p.hy = _a.y - 0.92; p.hz = _a.z; _a.copy(g.footL).applyMatrix4(m); p.fLx = _a.x; p.fLy = _a.y; p.fLz = _a.z; _a.copy(g.footR).applyMatrix4(m); p.fRx = _a.x; p.fRy = _a.y; p.fRz = _a.z; this.up.set(0, 1, 0).transformDirection(m);
  }
  /** 握点从两肩正中量起；胳膊够不着就把竿往身上带，前手顺着竿滑下来，手永远不离竿 */
  private reach(D: THREE.Vector3) {
    const p = this.p, g = this.gp.set(0, 0.21, 0).applyQuaternion(this.chestQ).add(this.chestP), sh = (s: number) => this.sh.set(s * 0.185, 0.21, 0).applyQuaternion(this.chestQ).add(this.chestP); g.x += p.gx; g.y += p.gy; g.z += p.gz; const R = 0.545;
    if (p.rw < 0.5) { _a.copy(g).sub(sh(1)); const l = _a.length(); if (l > R) g.copy(this.sh).addScaledVector(_a, R / l); } p.gx = g.x; p.gy = g.y; p.gz = g.z; if (p.lw < 0.5) { const L = sh(-1); for (let i = 0; i < 9 && p.ls > p.rs + 0.12; i++) { if (_a.copy(g).addScaledVector(D, p.ls - p.rs).distanceTo(L) <= R) break; p.ls -= 0.04; } }
  }
  private foot(g: AnglerRig, i: number, hip: THREE.Vector3, an: THREE.Vector3, fa: number, tp: number, set: (i: number, o: THREE.Vector3, q: THREE.Quaternion) => void) {
    _a.copy(hip).sub(an).normalize(); _b.copy(this.up).lerp(_a, g.sole).normalize(); _q.setFromUnitVectors(_c.set(0, 1, 0), _b); _q2.setFromEuler(_eu.set(tp * 0.9, fa, 0)); set(i, an, _q.multiply(_q2));
  }
  /** 两骨 IK。sgn=1 时极向为骨的 +z（肘朝后），-1 时为 -z（膝朝前）；够不着时把目标拉回 */
  private limb(A: THREE.Vector3, T: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, bone: number, sgn: number, set: (i: number, o: THREE.Vector3, q: THREE.Quaternion) => void) {
    const d = this.dir.copy(T).sub(A); let L = d.length(); d.divideScalar(L || 1); const mx = l1 + l2 - 0.004; if (L > mx) { L = mx; T.copy(A).addScaledVector(d, L); } L = Math.max(L, Math.abs(l1 - l2) + 0.03); const c = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)), pl = this.pl.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), m = this.mid.copy(A).addScaledVector(d, c).addScaledVector(pl, h);
    for (let i = 0; i < 2; i++) { const o = i ? m : A, e = i ? T : m; _y.copy(o).sub(e).normalize(); _z.copy(pl).multiplyScalar(sgn).addScaledVector(_y, -pl.dot(_y) * sgn).normalize(); _x.crossVectors(_y, _z); set(bone + i, o, this.qa.setFromRotationMatrix(this.hm.makeBasis(_x, _y, _z))); }
  }
  /** 竿的受力：弦拉力 + 抛竿惯性 + 自重与余振 */
  private flex(x: RiderCtx, rod: RodView, base: THREE.Vector3, D: THREE.Vector3, R: THREE.Vector3, out: THREE.Vector3) {
    const { a, l, dt } = x, k = clamp(a.k ?? 0), f = this.lineDir; rod.tip(out); let F = 0.1; const w = this.pl.set(0, -0.055, 0);
    if (a.mode === 'cast') { const g = smooth(0.4, 0.5, k) * (1 - smooth(0.54, 0.6, k)); F = g * 13; f.copy(this.dl.set(0, 1, 0).crossVectors(R, D)).multiplyScalar(k > 0.38 ? 1 : 0.3).addScaledVector(D, -0.55).normalize(); if (g < 0.01) F = 0; w.addScaledVector(this.dl.crossVectors(R, D), -0.5 * Math.exp(-Math.max(0, k - 0.58) * 26) * smooth(0.55, 0.6, k) * Math.cos((k - 0.58) * 60)); }
    else if (l.on && a.mode !== 'steer' && a.mode !== 'sit' && a.mode !== 'idle') { this.dl.copy(l.end).sub(out); if (this.dl.lengthSq() > 1e-4) f.lerp(this.dl.normalize(), 1 - Math.exp(-20 * dt)).normalize(); F = 0.12 + Math.pow(clamp(this.bend, 0, 1.3), 1.45) * 16; } else f.lerp(this.dl.set(0, -1, 0), 1 - Math.exp(-6 * dt)).normalize();
    if (a.rig && !l.on && Math.abs(a.rig.whip) > 0.01) { F = Math.abs(a.rig.whip) * 13; f.copy(this.dl.crossVectors(R, D)).multiplyScalar(Math.sign(a.rig.whip)).addScaledVector(D, -0.5).normalize(); }
    if (this.p.st > 0.5) F = 0.08; // 竿尖余振：把上一帧的竿尖加速度喂给弹簧
    this.wobV.addScaledVector(this.wob, -420 * dt).multiplyScalar(Math.exp(-5.5 * dt)); this.dl.copy(out).sub(this.tipPrev); if (this.dl.lengthSq() < 4) this.wobV.addScaledVector(this.dl, -0.9); this.tipPrev.copy(out); this.wob.addScaledVector(this.wobV, dt); this.wob.clampLength(0, 0.22); if (this.jig > 0.01) w.addScaledVector(R, Math.sin(x.t * 71) * 0.014 * this.jig); w.add(this.wob);
    rod.solve(base, D, R, f, F, w); rod.tip(out);
  }
  private reset() { for (const c of this.soft) c.on = false; this.wob.set(0, 0, 0); this.wobV.set(0, 0, 0); }
  /** 衣摆、辫子、抽绳：一端固定的软杆，世界坐标里积分，风与船的加速都会带动它们 */
  private cloth(x: RiderCtx, set: (i: number, o: THREE.Vector3, q: THREE.Quaternion) => void) {
    const dt = Math.min(x.dt, 1 / 30), W = U.uWind.value, gust = 0.7 + 0.3 * Math.sin(x.t * 1.3) + 0.25 * Math.sin(x.t * 3.7), rw = this.root.matrixWorld, iw = _m.copy(rw).invert(), yaw = _q2.setFromAxisAngle(_y.set(0, 1, 0), this.p.hyaw * 0.8), fold = Math.max(this.p.kn, this.p.ku);
    for (let i = 0; i < SOFT.length; i++) {
      const c = this.soft[i], S = SOFT[i], hem = i < NHEM, ch = S.par === 'chest', par = ch ? this.chestQ : this.headQ, pp = ch ? this.chestP : this.headP, r = REST[S.b], r0 = REST[ch ? B.chest : B.head], stiff = hem ? 0.72 : 0.3;
      const o = this.sh.set(r[0] - r0[0], r[1] - r0[1], r[2] - r0[2]).applyQuaternion(par).add(pp), rd = this.fr.set(...S.dir).normalize(); _b.copy(rd).applyQuaternion(par).multiplyScalar(stiff); _a.copy(rd).applyQuaternion(ch ? yaw : _q.identity()).multiplyScalar(1 - stiff).add(_b).normalize();
      const tw = this.gp.copy(o).addScaledVector(_a, S.len); if (hem && fold > 0.01) { tw.y = Math.max(tw.y, this.pelP.y + 0.02); tw.x += S.dir[0] * 0.8 * fold; tw.z += S.dir[2] * 0.8 * fold; } tw.applyMatrix4(rw); if (!c.on) { c.p.copy(tw); c.v.set(0, 0, 0); c.on = true; }
      for (let h = 0; h < 2; h++) { const q = dt / 2; c.v.x += ((tw.x - c.p.x) * S.ks + (W.x * S.wd * gust * (0.7 + 0.3 * Math.sin(x.t * 5 + i)) - c.v.x * S.kd)) * q; c.v.y += ((tw.y - c.p.y) * S.ks - c.v.y * S.kd) * q; c.v.z += ((tw.z - c.p.z) * S.ks + (W.y * S.wd * gust * (0.7 + 0.3 * Math.sin(x.t * 5.6 + i * 1.3)) - c.v.z * S.kd)) * q; c.p.addScaledVector(c.v, q); }
      const e = this.wr.copy(c.p).applyMatrix4(iw); if (hem) { const dx = e.x - this.pelP.x, dz = e.z - this.pelP.z, q = Math.hypot(dx / 0.235, dz / 0.2); if (q < 1) { e.x = this.pelP.x + dx / Math.max(q, 0.05); e.z = this.pelP.z + dz / Math.max(q, 0.05); } } // 不穿进身体
      _c.copy(e).sub(o); if (_c.lengthSq() < 1e-6) _c.copy(_a); _c.normalize(); c.p.copy(o).addScaledVector(_c, S.len).applyMatrix4(rw); _b.copy(rd).applyQuaternion(par); _q.setFromUnitVectors(_b, _c); this.qa.copy(_q).multiply(par); set(S.b, o, this.qa);
    }
  }
  /** 竿收在架上的程度 0..1 */
  get stow() { return this.p.st; }
  /** 头顶世界坐标，给界面与镜头用 */
  head(o: THREE.Vector3) { return o.set(0, 0.16, 0).applyQuaternion(this.headQ).add(this.headP).applyMatrix4(this.root.matrixWorld); }
  /** 左手掌心世界坐标：起鱼时弦与鱼从这里垂下去 */
  palm(o: THREE.Vector3) { return o.set(0, -0.11, 0).applyMatrix4(this.bones[B.haL].matrixWorld); }
  /** 胸口世界坐标，跟随轮廓光照着它 */
  chest(o: THREE.Vector3) { return o.copy(this.chestP).applyMatrix4(this.root.matrixWorld); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); this.soda.geometry.dispose(); this.root.removeFromParent(); }
}
