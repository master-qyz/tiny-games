/**
 * 人物动画：步态/腾空/泳姿等下半身基底 + 出招上半身叠加 + 双臂双腿解析 IK + 衣摆发带弹簧。
 * 全部在"模型空间"(root 朝向之内)解算后写入骨骼局部旋转；每帧零分配。
 */
import * as THREE from 'three';
import type { UltStyle } from '../../../../shared/data/ult-styles';
import type { WeaponType } from '../../../../shared/types';
import type { AnimName } from '../../../../shared/protocol';
import type { AnimState, RidePose } from '../../../contract';
import type { WingMeta } from '../gear/wing';
import type { V3 } from '../gear/mesh';
import { OLD, SKIRT, boneAt, type Dims, type Skel } from './rig';
import { HOLD, gripPoint, overhead, clipOf, hitTime, mirror, type AP, type Clip, type Hold, type HoldPose, type ToolKind } from './pose';
import type { Face } from './face';
import { Gait, soleY, soleZ } from './gait';
import { RISE } from '../../../../shared/constants';
import { ENDS, PIN, WET, holdOf, riseAt, riseWind, riseYaw, type Seg } from './rise';

const V = THREE.Vector3, Q = THREE.Quaternion, PI = Math.PI, TAU = PI * 2, clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a: number, b: number, t: number) => a + (b - a) * t, sm = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); }, wrap = (a: number) => { a %= TAU; return a > PI ? a - TAU : a < -PI ? a + TAU : a; };
/** 手部目标：握点/手掌朝向/肘向 */
class Arm { p = new V(); q = new Q(); o = new V(); copy(a: Arm) { this.p.copy(a.p); this.q.copy(a.q); this.o.copy(a.o); return this; } mix(a: Arm, t: number) { this.p.lerp(a.p, t); this.q.slerp(a.q, t); this.o.lerp(a.o, t); return this; } }
const qA = new Q().setFromAxisAngle(new V(1, 0, 0), -PI / 2), bx = new V(), by = new V(), bz = new V(), bm = new THREE.Matrix4();
const handQ = (d: THREE.Vector3, e: THREE.Vector3, out: THREE.Quaternion) => { by.copy(d).normalize(); bz.copy(e).addScaledVector(by, -e.dot(by)).normalize(); bx.crossVectors(by, bz); return out.setFromRotationMatrix(bm.makeBasis(bx, by, bz)).multiply(qA); };
const compile = (d: Dims, a: AP, left: boolean): Arm => { const r = new Arm(), m = left ? mirror(a) : a; r.p.set(...gripPoint(d, m[0], left)); handQ(new V(...m[1]), new V(...m[2]), r.q); r.o.set(...(m[3] ?? (left ? [0.45, -0.6, -0.75] : [-0.45, -0.6, -0.75]) as V3)).normalize(); return r; };
const caches = new Map<Dims, Map<AP, [Arm, Arm]>>();
/** 身体通道 */
const OX = 0, OY = 1, OZ = 2, RP = 3, RY = 4, RR = 5, HX = 6, HY = 7, HZ = 8, HRX = 9, HRY = 10, HRZ = 11, SX = 12, SY = 13, SZ = 14, NX = 15, NY = 16, NZ = 17, FL = 18, FR = 23, RA = 28, N = 29;
const AIR: Record<'jump' | 'jumpB' | 'fall' | 'swimL' | 'swimU' | 'tuck' | 'dead' | 'sleep' | 'eat' | 'work' | 'kneelR' | 'kneelL' | 'fly' | 'hang' | 'board' | 'boardB' | 'trail', AP> = {
  jump: [[-0.29, 1.2, 0.3], [0.2, 0.9, -0.3], [0.1, 0.35, 0.93], [-0.35, -1, -0.2]], jumpB: [[-0.44, 0.98, -0.18], [-0.3, -0.35, 0.9], [-0.5, -0.75, -0.4], [-0.3, -0.2, -1]], fall: [[-0.5, 1.4, 0.02], [-0.1, 0.15, 0.98], [-0.9, 0.35, 0.1], [-0.2, -0.6, -0.8]], swimL: [[-0.16, 1.62, 0.18], [0.5, 0.1, 0.3], [0, 1, 0.1], [-0.8, -0.2, -0.2]], swimU: [[-0.42, 1.12, 0.2], [0.2, 0.1, 1], [-0.7, -0.6, 0.1], [-0.3, -0.8, -0.5]],
  tuck: [[-0.12, 0.9, 0.3], [0.9, 0.2, 0.3], [0, -0.7, 0.7]], dead: [[-0.42, 0.98, -0.02], [-0.3, -0.3, 0.8], [-0.4, -0.9, 0]], sleep: [[-0.05, 1.02, 0.17], [0.7, 0.4, 0.5], [0.7, -0.6, 0]], eat: [[-0.045, 1.42, 0.27], [0.55, 0.8, 0.1], [0.3, 0.1, -0.9], [-0.7, -1, 0.3]], work: [[-0.1, 0.86, 0.42], [0.3, 0.2, 0.9], [0.1, -0.9, 0.4]],
  kneelR: [[-0.2, 0.68, 0.34], [0.3, 0.1, 0.95], [0, -1, 0.1]], kneelL: [[-0.02, 1.02, 0.17], [0.8, 0.3, 0.4], [0.6, -0.7, 0]], fly: [[-0.44, 1.12, -0.1], [-0.3, -0.3, 0.8], [-0.6, -0.7, -0.3], [-0.2, -0.3, -1]], hang: [[-0.36, 1.02, 0.1], [-0.2, 0.1, 0.95], [-0.5, -0.8, 0]], board: [[-0.42, 1.2, 0.14], [-0.2, 0.2, 0.9], [-0.8, -0.4, 0], [0, -1, -0.4]], boardB: [[-0.44, 1.14, -0.06], [-0.2, 0.2, 0.9], [-0.8, -0.4, 0], [0, -1, -0.4]], trail: [[-0.41, 1.0, -0.02], [-0.12, -0.97, -0.2], [-0.95, 0, 0.1], [-0.3, -0.2, -1]],
};
const PALM: AP = [[-.56, 1.16, .32], [-.55, 0, -.83], [-.83, .07, .55], [-.62, -.88, -.62]];
const SIT: AP = [[-.135, .865, .265], [.6, .1, .6], [0, -1, .2], [-.4, -.3, -.9]];
/** 骑乘的手：扶颈、盘坐按膝、侧坐撑鞍与搭膝、站着前后张开、坐肩上扶头 */
const RIDE: Record<'rein' | 'knee' | 'prop' | 'lap' | 'front' | 'rear' | 'head', AP> = {
  rein: [[-.115, .9, .37], [.4, .1, .9], [0, -1, .2], [-.6, -.35, -.55]], knee: [[-.27, .8, .25], [.3, 0, .9], [0, -1, .1], [-.75, -.4, -.3]], prop: [[-.25, .8, -.1], [-.2, 0, .9], [0, -1, 0], [-.7, -.2, -.7]], lap: [[-.05, .84, .26], [.8, .1, .4], [0, -1, .2], [-.5, -.4, -.7]],
  front: [[-.27, 1.06, .36], [.1, .3, .9], [-.2, -.95, .1], [-.5, -.75, -.2]], rear: [[-.44, 1.08, -.05], [-.3, .1, .9], [-.7, -.6, 0], [-.2, -1, -.4]], head: [[-.4, 1.16, .08], [.1, .1, .95], [-.3, -.9, 0], [-.4, -.8, -.4]],
};
/** 左脚正从右脚旁边迈过的相位：起步、落地都从这里接 */ const STEP = 0.66, LEGS = [FL, FR], FEET = [[FL, 1, 0], [FR, -1, 0.5]] as const, damp = (a: number, b: number, r: number, dt: number) => a + (b - a) * (1 - Math.exp(-r * dt));
const STAND = [0.092, 0.08, 0.015, 0, 0.2, -0.092, 0.08, -0.025, 0, -0.24], READY = [0.12, 0.08, 0.13, 0, 0.12, -0.13, 0.08, -0.13, 0, -0.5];

export type HoldKey = keyof typeof HOLD;
export interface AnimIn { kind: WeaponType | null; tip: number; two: V3 | null; /** 手持物(工具/道具)优先于兵器显示 */ hold: HoldKey | null; tool: ToolKind | null; swing: number; twoT: V3 | null; wing: WingMeta | null; wingKind: string | null; npc: boolean; /** 身上显着灵甲几成 0..1：站着走着时上臂往外张开些，让开裙甲 */ wide?: number; /** 身高倍率：步子按真实身长迈 */ tall?: number }
const TOOL_ANIM: Record<ToolKind, string> = { axe: 'slash', pick: 'smash', hoe: 'smash', sickle: 'slash', can: 'cast' };
/** 输出给装备/表情 */
export interface AnimOut { cast: number; pulse: number; draw: number; open: number; spread: number; flap: number; face: Face; board: number; relicFwd: number; /** 此刻手里是工具而非兵器 */ toolOn: boolean; stow: boolean; /** 兵器在右、左手掌中绕长轴转过的角 */ roll: [number, number] }

// 弹簧骨链：[骨骼名, 父骨索引(内部), 静止方向, 刚度, 阻尼, 静止占比, 惯性]
interface Sp { b: THREE.Bone; par: () => THREE.Quaternion; rest: THREE.Vector3; d: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; k: number; c: number; a: number; drag: number; kind: 0 | 1 | 2 | 3; i: number; ph: number }

// 每手一对目标，握点仍由身材和持械手镜像，最后交给原来的双臂 IK。
const BURST: Record<UltStyle, [AP, AP, AP, AP]> = {
  brace: [[[-.39, 1.8, .26], [-.8, .3, .54], [0, -1, 0]], [[-.43, .89, .36], [-.7, -.32, .7], [0, -1, 0]],
    [[-.39, 1.8, .26], [-1, 0, 0], [0, -1, 0]], [[-.43, .89, .36], [-1, 0, 0], [0, -1, 0]]],
  bloom: [[[-.23, 1.12, .32], [-.9, -.4, 0], [0, -1, 0]], [[-.48, 1.13, -.21], [-.7, .22, -.68], [0, -1, 0]],
    [[-.09, .94, .42], [-1, 0, 0], [0, 1, 0]], [[-.34, 1.85, .35], [-1, 0, 0], [0, 1, 0]]],
  pack: [[[-.47, 1.52, -.17], [-.3, .81, .5], [0, -.4, .9]], [[-.16, 1.37, .68], [0, .055, 1], [0, -1, 0]],
    [[-.18, 1.36, .39], [1, 0, 0], [0, -1, 0]], [[-.51, 1.18, -.32], [-1, 0, 0], [0, -1, 0]]],
  field: [[[-.75, 1.46, .04], [-.8, .6, 0], [0, 0, 1]], [[-.16, 1.03, .34], [-.71, .71, 0], [0, 0, 1]],
    [[-.75, 1.46, .04], [-1, 0, 0], [0, 0, 1]], [[-.12, 1.21, .35], [0, 1, 0], [0, 0, 1]]],
  beat: [[[-.42, 1.8, .14], [-.7, .62, .36], [0, -1, 0]], [[-.55, .99, .24], [-.87, -.4, .23], [0, -1, 0]],
    [[-.52, 1.12, .32], [1, 0, 0], [0, -1, 0]], [[-.46, 1.49, -.2], [1, 0, 0], [0, -1, 0]]],
  shadow: [[[-.44, 1.27, .25], [-.64, .24, .75], [0, -1, 0]], [[.26, 1.14, .13], [.57, .13, -.81], [0, -1, 0]],
    [[-.33, 1.36, .33], [1, 0, 0], [0, -1, 0]], [[-.55, 1.25, -.28], [1, 0, 0], [0, -1, 0]]],
  nine: [[[-.055, 1.96, .16], [0, .76, .65], [0, -.65, .76]], [[-.055, 1.02, .64], [0, -.16, 1], [0, -1, -.16]],
    [[-.044, 1.87, .11], [0, .76, .65], [0, -.65, .76]], [[-.052, 1.04, .53], [0, -.16, 1], [0, -1, -.16]]],
  mark: [[[-.52, 1.2, -.23], [-.6, .08, -.85], [0, -1, 0]], [[-.54, .98, -.08], [-.7, -.32, -.62], [0, -1, 0]],
    [[-.26, 1.98, .12], [1, 0, 0], [0, 1, .1]], [[-.24, .98, .57], [1, 0, 0], [0, -.23, 1]]],
  recall: [[[-.52, 1.43, .38], [-.48, .33, .83], [-.4, -.86, 0]], [[.19, 1.11, .23], [.43, .04, -.9], [0, -1, 0]],
    [[-.35, 1.05, -.2], [1, 0, 0], [0, -.95, 0]], [[-.37, 1.12, .17], [0, 0, -1], [.8, .3, .1]]],
};

export class Animator {
  palmSide = 1;
  palmAnchor?: 'handL' | 'handR';
  ult?: { style: UltStyle; t: number; n: number };
  private ultBody(dt: number, up: number) {
    const a = this.ult; if (!a) return;
    if (!up || (a.t += dt) >= .84) { this.ult = undefined; return; }
    const { t, style } = a, nine = style === 'nine', recall = style === 'recall';
    if (!nine && !recall && style !== 'mark') {
      const C = this.C, stomp = style === 'beat', ink = style === 'shadow', lift = style === 'bloom';
      const cut = sm((t - (stomp || ink ? .105 : .15)) / (lift ? .33 : stomp || ink ? .105 : .19));
      const w = sm(t / .108) * (1 - sm((t - .49) / .35));
      const twist = ink ? 1.39 : style === 'pack' ? .86 : lift ? -.42 : .13;
      const yaw = w * twist * (cut * 1.42 - .52) * (HOLD[this.hk].left ? -1 : 1);
      C[HRY] += .44 * yaw; C[SY] += .56 * yaw; C[NY] -= .59 * yaw;
      C[HY] -= w * (lift ? .12 - .18 * cut : (stomp ? .26 : .15) * cut);
      C[SX] += w * (lift ? -.23 * cut : -.13 + .51 * cut); C[NX] -= .21 * w * cut;
      C[FL] += w * .17; C[FR] -= w * .18; C[FL + 2] += w * .28; C[FR + 2] -= w * .23;
      if (stomp) { C[FL + 1] += .45 * w * (1 - cut); C[FR + 3] += .28 * w; }
      return { w, cut, arms: BURST[style] };
    }
    const cut = nine ? sm((t - .20) / .15) : recall ? sm((t - .32) / .26) : sm(t / .13);
    const w = sm(t / .125) * (1 - sm((t - .58) / .26)), C = this.C, mirror = HOLD[this.hk].left ? -1 : 1;
    const leap = nine ? sm((t - .035) / .16) * (1 - sm((t - .235) / .15)) : 0;
    C[OY] += leap * .96; C[HY] -= w * (nine ? .28 * cut + .12 * (1 - leap) : .14 * cut);
    const yaw = mirror * w * (recall ? -.63 + 1.87 * cut : nine ? -.18 + .41 * cut : .5 - 1.13 * cut);
    C[HRY] += .35 * yaw; C[SY] += .65 * yaw; C[NY] -= .74 * yaw;
    C[SX] += w * (nine ? -.14 + .89 * cut : -.07 + .39 * cut); C[NX] -= .26 * w * cut;
    C[FL] += w * .19; C[FR] -= w * .2; C[FL + 2] += w * .26; C[FR + 2] -= w * .26;
    C[FL + 1] += leap * .38; C[FR + 3] += leap * .85;
    return { w, cut, arms: BURST[style] };
  }
  readonly out: AnimOut = { cast: -1, pulse: 0, draw: 0, open: 1, spread: 0, flap: 0.1, face: 'open', board: 0, relicFwd: 0, toolOn: false, stow: false, roll: [0, 0] };
  /** 步态参数与量：左脚前摆为正的摆动相 S，倒走权重 bk，胯随行进方向的拧转 tw，起步急停的惯性 acc，跑姿权重 rw */ private readonly gait: Gait; private S = 0; private bk = 0; private back = false; private tw = 0; private slow = 0; private acc = 0; private mw = 0; private rn = false; private rw = 0; /** 肩上有没有扛东西 */ private ld = 0; private sw = [0, 0]; /** 叠加前的基底姿态 */ private B = new Float32Array(N);
  /** 世界速度 / 局部速度 */ vel = new V(); loc = new V(); combat = 0; /** 转身角速度 */ get turn() { return this.yawRate; }
  private T = new Float32Array(N); readonly C = new Float32Array(N); private F = new Float32Array(N); private xf = 0; private xr = 6; private st = ''; private stT = 0; private ph = Math.random(); private first = true;
  /** 踩实了几步 */ falls = 0;
  private last = new V(); private lastYaw = 0; private yawRate = 0; private lean = 0; private rd = 0; private mv = 0; private land = 0; private landV = 0; private airV = 0; private t = Math.random() * 20; private blink = 2; private blinkT = -1; private spd = 0; private psi = 0; private lk = 0; private gest = 0;
  private hs = [new Arm(), new Arm()]; /** 换持握姿势：起点、进度、目标 */ private a0 = [new Arm(), new Arm()]; private hp = [1, 1]; private tg: (AP | null)[] = [null, null]; /** 前臂扭转 */ private fw = [0, 0]; private sk = 0; private gw = 1; private fr = [1, 1]; private act: { c: Clip & { flip?: boolean }; t: number; dur: number; T0: number; hand: 0 | 1; k0: NonNullable<AnimState['cast']>; w: number; left: boolean; tool: boolean } | null = null; private ax = 0; private axr = 16; private fz = [new Arm(), new Arm()]; private fin = [new Arm(), new Arm()]; private ov = new Float32Array(9); private ovF = new Float32Array(9);
  W = { root: new Q(), hips: new Q(), chest: new Q(), head: new Q(), foreL: new Q(), foreR: new Q() }; P = { root: new V(), hips: new V(), chest: new V(), head: new V() }; private th = [new V(), new V()]; private shn = [new V(), new V()]; private springs: Sp[] = []; /** 当前裙片下节关节的外伸与高度 */ private skJ = [0, 0]; private bn: Record<string, THREE.Bone> = {};
  /** 兵器在模型空间的姿态(主手) */ private wq = new Q(); private K: WeaponType | null = null; private hk: HoldKey = 'none'; private two: V3 | null = null;
  private readonly d: Dims;
  private readonly chest: THREE.Vector3;
  private readonly skirtLength: number;
  private readonly cache: Map<AP, [Arm, Arm]>;
  private arm(a: AP, h: 0 | 1) {
    let c = this.cache.get(a);
    if (!c) this.cache.set(a, c = [compile(this.d, a, false), compile(this.d, a, true)]);
    return c[h];
  }
  constructor(sk: Skel) {
    this.d = sk.dims; this.gait = new Gait(this.d);
    const { CAPE_X, SKIRT_Y, CHEST_Y } = this.d;
    this.chest = new V(0, CHEST_Y, 0);
    this.skirtLength = Math.hypot(.075, SKIRT_Y[0] - SKIRT_Y[1]);
    this.cache = caches.get(this.d) ?? new Map(); caches.set(this.d, this.cache);
    for (const n of ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'fingL', 'fingR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR']) this.bn[n] = sk.b(n);
    const W = this.W, off = (a: string, b: string): V3 => { const p = boneAt(a, sk.defs), q = boneAt(b, sk.defs); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; }, add = (n: string, par: () => THREE.Quaternion, rest: V3, k: number, c: number, a: number, drag: number, kind: Sp['kind'] = 0, i = 0) => { const s: Sp = { b: sk.b(n), par, rest: new V(...rest).normalize(), d: new V(...rest).normalize(), v: new V(), q: new Q(), k, c, a, drag, kind, i, ph: this.springs.length * 1.7 }; this.springs.push(s); return s; };
    SKIRT.forEach((a, i) => { const x = Math.sin(a), z = Math.cos(a), s = add('sk' + i, () => W.hips, off('sk' + i, 'skb' + i), 120, 13, 0.5, 0.04, 1, i); add('skb' + i, () => s.q, [x * 0.06, -0.28, z * 0.06], 80, 10, 0.4, 0.085, 2, i); });
    CAPE_X.forEach((x, i) => { const s0 = add('ca' + i, () => W.chest, off('ca' + i, 'cb' + i), 90, 11, 0.5, 0.05, 3, i), s1 = add('cb' + i, () => s0.q, off('cb' + i, 'cc' + i), 60, 9, 0.25, 0.075, 3, i); add('cc' + i, () => s1.q, [x * 0.2, -0.3, -0.04], 45, 7, 0.2, 0.095, 3, i); });
    const h0 = add('ha0', () => W.head, off('ha0', 'ha1'), 110, 10, 0.5, 0.055, 3, 9), h1 = add('ha1', () => h0.q, off('ha1', 'ha2'), 75, 8, 0.25, 0.09, 3, 9); add('ha2', () => h1.q, [0, -0.2, -0.01], 55, 7, 0.2, 0.125, 3, 9);
    for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R'; add('hl' + n, () => W.head, [0, -1, 0], 130, 11, 0.45, 0.022, 0, 0); add('rb' + n, () => W.head, [s * 0.25, -1, -0.3], 60, 6, 0.15, 0.075); add('sleeve' + n, () => s > 0 ? W.foreL : W.foreR, [0, -0.1, -0.12], 90, 9, 0.12, 0.03); }
    const a0 = add('sash0', () => W.hips, [0.01, -0.19, 0.03], 80, 9, 0.35, 0.05, 1, 0); add('sash1', () => a0.q, [0.01, -0.19, 0.01], 60, 7, 0.2, 0.07);
  }
  /** 变身那套动作：盖在底子上几成、本帧的全身通道、手臂所在的一段、盖完之后的姿态(中途打断时从这里收回去) */ private rw1 = 0; private rT = new Float32Array(N); private rS: Seg | null = null; private rC = new Float32Array(N); private riseOn = false; private riseT = 0; /** 亮相完收脚：抬一下再落，不搓地 */ private step = 0; /** 踩着地几成 */ private rg = 1;
  /** 进度 0..1 内的当前动作时间信息 */
  get acting() { return !!this.act; }

  update(dt: number, s: AnimState, I: AnimIn, root: THREE.Object3D) {
    dt = Math.min(dt, 0.25); this.dt = dt; const o = this.out; this.t += dt; this.motion(dt, s, root); const mode = this.mode(s, I); this.stT += dt;
    let cut = false; if (mode !== this.st) { if (!this.first) { cut = true; this.xf = 1; this.xr = mode === 'dodge' ? 14 : mode === 'dead' || mode === 'sleep' || mode === 'downed' ? 4 : mode === 'jump' ? 9 : this.st === 'dodge' ? 7 : 5.5; } if ((this.st === 'fall' || this.st === 'jump' || this.st === 'glide') && (mode === 'ground')) { this.ph = STEP; this.landV = -Math.min(2.6, 0.7 + Math.abs(this.airV) * 0.13); } this.st = mode; this.stT = 0; }
    if (this.riseOn && !s.rise) { this.riseOn = false; if (this.rw1 > 0.02) { cut = true; this.xf = 1; this.xr = s.speed > 0.5 || s.cast ? 10 : 4.5; this.step = s.speed > 0.5 || s.cast ? 0 : 1; this.B.set(this.rC); for (const h of [0, 1]) this.fz[h].copy(this.fin[h]); this.ax = 1; this.axr = 8; } this.rw1 = 0; }
    this.action(dt, s, I); const TL = !!I.hold && !(this.act && !this.act.tool); o.toolOn = TL; this.K = TL ? null : I.kind; this.hk = TL ? I.hold! : I.kind ?? 'none'; this.two = TL ? I.twoT : I.two ?? (s.cast?.follow === 'lift' || s.cast?.follow === 'chop' ? [0, -.086, 0] : null); const T = this.T; T.fill(0); T.set(STAND, FL); const ready = this.combat > 0 && !I.npc ? 1 : 0; this.combat = Math.max(0, this.combat - dt); this.rd = this.first ? ready : lerp(this.rd, ready, Math.min(1, dt * 6));
    let fa: AP | null = null, fb: AP | null = null, force = false; const sp = this.spd; o.spread = 0; o.flap = 0.1; let brd = 0;
    // ── 基底姿态 ──
    const H = HOLD[this.hk], armed = this.hk !== 'none', air = mode === 'jump' || mode === 'fall' || mode === 'glide', bStyle = I.wing?.style === 'board' && (air || (mode === 'ground' && (I.wing.mounted || sp > 5.9)));
    if (bStyle) { brd = 1; this.board(T, I.wing!, sp, dt); if (!I.wing!.wheel) { fa = AIR.boardB; fb = AIR.board; } }
    else switch (mode) {
      case 'ground': this.ground(T, dt, I.tall ?? 1); o.spread = 0.2 + this.mv * clamp((sp - 5.5) / 2.5) * 0.32; o.flap = 0.08 + o.spread * 0.3; break;
      case 'jump': case 'fall': {
        const f = mode === 'fall' ? sm(this.stT * 3.5) : sm(this.stT * 7), w = Math.sin(this.t * 9), j = mode === 'jump'; fa = j ? AIR.jump : AIR.fall; fb = j ? AIR.jumpB : fa; o.spread = j ? 0.75 : 0.95; o.flap = j ? 1 - sm(this.stT * 2) * 0.5 : 0.35;
        this.feet(T, 0.1, j ? 0.36 * f + 0.08 : 0.22, j ? 0.16 : 0.1 + w * 0.05, 0.5, -0.1, j ? 0.1 : 0.12, j ? -0.24 * f : -0.16 - w * 0.05, 0.9); T[HY] = 0.03; T[SX] = j ? 0.12 : 0.02 + w * 0.015; T[HRX] = j ? 0.05 : -0.05; T[RP] = clamp(this.loc.z * 0.018, -0.12, 0.2); break; }
      case 'glide': fa = fb = this.glide(T, I); force = !armed; break;
      case 'sit': {
        const { HIP, THIGH, SHIN } = this.d;
        T[HY] = .08 + SHIN - HIP[1]; T[HZ] = -.12; T[SX] = .08;
        this.feet(T, .13, .08, THIGH - .08, 0, -.14, .08, THIGH - .16, 0);
        fa = fb = SIT; force = true; break;
      }
      case 'ride': [fa, fb] = this.ride(T, s.ride!); force = true; break;
      case 'swim': fa = fb = this.swim(T); force = true; break;
      case 'dodge': { const k = clamp(this.stT / 0.36), h = Math.sin(PI * clamp(k * 1.05)); T[RP] = sm(k * 0.92 + 0.02) * TAU; T[RA] = this.psi; T[OY] = -0.42 * h; T[SX] = 0.85 * h; T[NX] = 0.5 * h; this.feet(T, 0.09, 0.08 + 0.46 * h, 0.2 * h, 0.3 * h, -0.09, 0.08 + 0.42 * h, 0.12 * h, 0.4 * h); fa = fb = AIR.tuck; force = true; break; }
      case 'dead': { const k = sm(this.stT / 0.24), f = clamp((this.stT - 0.14) / 0.5), g = f * f * (f < 1 ? 1 : 1), b = f >= 1 ? Math.max(0, Math.sin((this.stT - 0.64) * 22)) * Math.exp(-(this.stT - 0.64) * 9) * 0.05 : 0; T[RP] = -1.5 * g + b; T[RR] = 0.12 * g; T[OY] = -0.8 * g + b * 0.5; T[HY] = -0.16 * k * (1 - g); T[SX] = lerp(0.35 * k, -0.04, g); T[NX] = lerp(0.3 * k, 0.06, g); T[NY] = 0.5 * g; this.feet(T, 0.15, 0.08, lerp(0.05, 0.0, g), 0.35 * g, -0.15, lerp(0.08, 0.24, g), lerp(-0.05, 0.0, g), 0.7 * g); T[FL + 4] = 0.4 * g; T[FR + 4] = -0.7 * g; fa = fb = AIR.dead; force = true; break; }
      case 'downed': { const b = Math.sin(this.t * 2.6); this.feet(T, 0.09, 0.1, -0.33, 1.3, -0.1, 0.1, -0.3, 1.3); T[HY] = -0.47; T[HZ] = -0.03; T[SX] = 0.62 + b * 0.035; T[SZ] = 0.1; T[HRX] = 0.12; T[NX] = 0.1 + b * 0.03; T[NY] = 0.12 * Math.sin(this.t * 0.7); fa = AIR.kneelR; fb = AIR.kneelL; force = true; break; }
      case 'sleep': { const f = sm(this.stT / 0.5), b = Math.sin(this.t * 1.25); T[RP] = -1.5 * f; T[OY] = -0.79 * f; T[SX] = b * 0.02; T[NX] = 0.08; T[NY] = 0.35 * f; this.feet(T, 0.1, 0.09, 0.0, 0.3, -0.09, lerp(0.08, 0.42, f), 0.0, 1.3 * f); fa = fb = AIR.sleep; force = true; break; }
      case 'eat': this.ground(T, dt, I.tall ?? 1); { const c = Math.sin(this.t * 7); T[NX] += 0.08 + c * 0.03; fa = AIR.eat; } break;
      case 'work': { const c = Math.sin(this.t * 5.2); T[HY] = -0.24; T[HZ] = -0.08; T[SX] = 0.5 + c * 0.03; T[HRX] = 0.2; T[NX] = 0.06; T[SY] = c * 0.07; this.feet(T, 0.13, 0.08, 0.15, 0, -0.12, 0.1, -0.2, 0.55); fa = fb = AIR.work; force = true; break; }
    }
    // 落地缓冲
    this.landV += (-this.land * 260 - this.landV * 21) * Math.min(dt, 0.03); this.land += this.landV * Math.min(dt, 0.03); if (mode === 'ground') { const l = clamp(this.land, -0.24, 0.05); T[HY] += l; T[SX] -= l * 1.3; }
    { const F = this.F, B = this.B; if (cut) { for (let i = 0; i < N; i++) F[i] = B[i] - T[i]; F[RP] = wrap(F[RP]); } if (this.xf > 0) { this.xf = Math.max(0, this.xf - dt * this.xr); const k = sm(this.xf); for (let i = 0; i < N; i++) B[i] = T[i] + F[i] * k; if (this.step) { const h = 4 * k * (1 - k) * .05; B[FL + 1] += h; B[FR + 1] += h; } } else { B.set(T); this.step = 0; } this.C.set(B); }   // 换状态时把当下与新姿态的差值平滑收掉，新动作自己照常走
    const C = this.C, ov = this.ov, mvw = brd ? 1 : Math.min(this.mv, clamp(sp / 1.2)), low = (mode === 'ground' ? 1 : mode === 'jump' || mode === 'fall' || mode === 'glide' ? 0.35 : 0) * (1 - mvw), up = mode === 'dead' || mode === 'dodge' || mode === 'downed' || mode === 'sleep' ? 0 : 1;
    // ── 出招叠加 ──
    if (up && (this.act || this.ax > 0)) {
      const leanK = mode === 'ground' ? lerp(1, 0.65, mvw) : 0.6, wl = ov[8] * low; C[HY] += ov[0] * low; C[HZ] += ov[1] * low; C[HRY] += ov[2] * 0.36 * lerp(1, 0.4, mvw); C[SY] += ov[2] * lerp(0.64, 0.75, mvw); C[SX] += ov[3] * leanK; C[SZ] += ov[4]; C[RY] += ov[7];
      const f = (k: number, z: number, side: number) => { const Z = side * 0.02 + z; C[k + 2] = lerp(C[k + 2], Z, wl); C[k + 1] = lerp(C[k + 1], 0.08 + (z < -0.12 ? 0.05 : 0), wl); C[k + 3] = lerp(C[k + 3], z < -0.12 ? 0.45 : 0, wl); C[k] = lerp(C[k], side * (0.1 + ov[6]), wl); C[k + 4] = lerp(C[k + 4], side * (z < 0 ? 0.55 : 0.12), wl); }; f(FL, ov[5], 1); f(FR, this.ovR, -1);
      C[NX] -= ov[3] * 0.62 * leanK; C[NY] -= ov[2] * 0.88; C[NZ] -= ov[4] * 0.5;
    }
    const hurt = clamp(s.hurt ?? 0); if (hurt > 0 && up) { const h = hurt * hurt; C[SX] -= 0.3 * h; C[NX] += 0.34 * h; C[SY] += 0.22 * h; C[HZ] -= 0.05 * h; C[HY] -= 0.03 * h; }
    // 注视
    const lt = clamp(s.look ?? 0, -1.25, 1.25), live = up && mode !== 'work' && mode !== 'eat' ? 1 : 0; this.lk = this.first ? lt : lerp(this.lk, lt, Math.min(1, dt * 6)); const wander = !s.look && I.npc && mode === 'ground' ? Math.sin(this.t * 0.37) * Math.sin(this.t * 0.61 + 1) * 0.55 : 0; C[NY] += (this.lk * 0.72 + wander) * live; C[SY] += this.lk * 0.16 * live; const aimP = clamp((s.pitch ?? 0.3) - 0.3, -0.6, 0.55); C[NX] += aimP * 0.35 * live;
    this.rise(s, up, dt); if (I.npc && Math.abs(lt) > 0.01 && mode === 'ground') { this.gest += dt; C[NX] += Math.max(0, Math.sin(this.gest * 1.9)) ** 6 * 0.16; }
    if (mode === 'ground' && !brd && this.rw1 < 1 && (this.d !== OLD || this.mv > 0)) this.plant(C, (1 - sm(this.xf)) * (1 - this.rw1));
    const ult = this.ultBody(dt, up);
    this.torso(C); this.legs(C);
    // ── 双臂 ──
    const M: HoldPose = this.pickHold(H, mode, sp), first = this.first; this.gw = first ? +(mode === 'ground') : damp(this.gw, mode === 'ground' ? 1 : 0, 9, dt); this.sk = first ? +(mode === 'swim') : damp(this.sk, mode === 'swim' ? 1 : 0, 9, dt); this.rw = damp(this.rw, M === H.run && mode !== 'glide' && !brd ? 1 : 0, first ? 1e3 : 9, dt); const pr: 0 | 1 = H.left ? 1 : 0; let two = false; this.wd = damp(this.wd, brd ? 0 : (I.wide ?? 0) * (mode === 'ground' ? 1 - .5 * this.rw : mode === 'jump' || mode === 'fall' ? .7 : 0), 7, first ? 1e3 : dt);
    this.palmSide = pr ? -1 : 1;
    this.palmAnchor = s.palm && !H.dual && M.l !== 'two' && !I.hold && !this.act && !force && mode !== 'dead'
      ? pr ? 'handR' : 'handL' : undefined;
    for (const h of [pr, (1 - pr) as 0 | 1]) {
      const raw = mode === 'glide' && C[RP] > 0.5 && armed && !brd && this.K !== 'cannon' && this.K !== 'lute' && (h === pr || H.dual) ? (this.K === 'gun' || this.K === 'fist' ? AIR.fly : AIR.trail) : h === pr ? M.r : M.l === 'mir' ? M.r : M.l === 'two' ? (two = true, null) : M.l && (H.left ? M.l : mirrorOnce(M.l)), fly = h === 0 ? fa : fb, A = this.hs[h], tgt: AP | null = fly && (force || !raw || (raw && h !== pr && !H.dual)) ? fly : raw, rate = mode === 'dodge' ? 14 : 5.6;   // 换姿势走缓入缓出，起手不突跳
      if (tgt !== this.tg[h]) { this.a0[h].copy(A); this.hp[h] = first || this.fr[h] > 0.99 ? 1 : 0; this.tg[h] = tgt; } if (tgt) { this.hp[h] = Math.min(1, this.hp[h] + dt * rate); A.copy(this.a0[h]).mix(this.arm(tgt, h), sm(this.hp[h])); } { const w = tgt && tgt === raw && (h === pr || H.dual) ? (raw === M.r ? M.roll ?? 0 : this.K === 'scythe' ? PI / 2 : 0) * (h ? -1 : 1) * (1 - (this.act?.w ?? 0)) : 0; o.roll[h] = first ? w : damp(o.roll[h], w, this.act ? 30 : 11, dt); } const want = tgt ? 0 : 1; this.fr[h] = first ? want : clamp(this.fr[h] + (want ? dt : -dt) * rate); const free = sm(this.fr[h]);
      const X = this.fin[h]; if (free > 0) { this.swing(h, X); if (free < 1) X.mix(A, 1 - free); } else X.copy(A); X.p.y += Math.sin(this.t * 1.7) * 0.005;
      // 持械的手也绕肩摆，幅度按兵器轻重；跑姿的兵刃朝向以地面为准，不跟着上身前倾翘起来
      const hw = 1 - free; this.sw[h] = first ? M.sw ?? 0.25 : damp(this.sw[h], M.sw ?? 0.25, 8, dt); if (hw * this.gw > 0.01 && !brd) { const { SHOULDER } = this.d, a = (h ? -1 : 1) * this.S * this.mv * this.gw * hw * this.sw[h] * lerp(0.36, 0.6, clamp((sp - 1.8) / 3.2)); qX.setFromAxisAngle(XA, -a); v0.set(SHOULDER[0] * (h ? 1 : -1), SHOULDER[1], SHOULDER[2]); X.p.sub(v0).applyQuaternion(qX).add(v0); X.q.premultiply(qX.setFromAxisAngle(XA, -a * 0.6)); }
      // 灵甲显着时整条手臂绕肩往外张 9.5 度(跑起来减半)，护臂、剑柄才不蹭裙甲；双手兵器只挪手、不斜杆
      if (this.wd > .002) { const { SHOULDER } = this.d; qX.setFromAxisAngle(ZA, (h ? 1 : -1) * this.wd * .166); v0.set(SHOULDER[0] * (h ? 1 : -1), SHOULDER[1], SHOULDER[2]); X.p.sub(v0).applyQuaternion(qX).add(v0); X.o.applyQuaternion(qX); if (!this.two || free > .5) X.q.premultiply(qX); }
      if (this.sk > 0.01) this.stroke(h, X, this.sk); if (mode === 'work') { const c = Math.sin(this.t * 5.2 + h * PI); X.p.y += c * 0.05; X.p.z += c * 0.03; } if (mode === 'eat' && h === 0) X.p.y += Math.sin(this.t * 7) * 0.015; if (mode === 'fall') { const c = Math.sin(this.t * 13 + h * 1.4); X.p.y += c * 0.05; X.p.z += Math.cos(this.t * 11 + h) * 0.05; }
      if (this.palmAnchor && h !== pr) X.copy(this.arm(PALM, h));
      X.p.sub(this.chest).applyQuaternion(this.W.chest).add(this.P.chest); X.q.premultiply(qF.copy(this.W.chest).slerp(this.W.root, this.rw * hw * 0.85)); X.o.applyQuaternion(this.W.chest);
    }
    // 双手握持：副手跟随主手兵刃
    const grab = (h: 0 | 1, k: number) => { const t = this.two; if (!t) return; const m = this.fin[1 - h]; this.wq.copy(m.q).multiply(qB); tA.p.set(...t).applyQuaternion(this.wq).add(m.p); tA.q.copy(m.q); if (this.K === 'lute') { bx.set(0, 0, -1).applyQuaternion(this.wq); handQ(by2.set(h ? -1 : 1, 0.35, 0).applyQuaternion(this.W.chest), bx, tA.q); tA.p.x += Math.sin(this.t * (this.act ? 17 : 3.1)) * (this.act ? 0.05 : 0.02); } else if (this.K === 'cannon') handQ(by2.set(0.2, 0.9, 0.3), bz2.set(-1, 0, 0.2), tA.q); tA.o.set(h ? 0.6 : -0.6, -0.8, -0.2); this.fin[h].mix(tA, k); }, sec = (1 - pr) as 0 | 1; if (two && up && (this.d === OLD || !force)) grab(sec, clamp(1 - this.fr[sec] + 1) * (this.twoK = first ? 1 : Math.min(1, this.twoK + dt * 5))); else this.twoK = 0;
    // 出招双臂（面朝方向坐标）
    const A = this.act; if (A && up) {
      const u = this.uOf(A), W = A.w, pit = A.c.pitch ? aimP : 0; qP.setFromAxisAngle(XA, pit); qF.copy(this.W.root); const hA = A.hand, hB = (1 - hA) as 0 | 1; this.keyArm(A.c, u, hA, tA); this.place(tA, qF, pit); let kick = 0;
      if (this.K === 'gun' && A.c.pitch && !A.c.free) { const n = A.dur > 0.6 ? 6 : 3, g = A.dur > 0.6 ? 0.06 : 0.08; for (let i = 0; i < n; i++) { const e = A.t - 0.02 - i * g; if (e > 0) kick = Math.max(kick, Math.exp(-e * 26)); } bx.set(0, 0.03, -0.055).multiplyScalar(kick).applyQuaternion(qF); tA.p.add(bx); tA.q.premultiply(qX.setFromAxisAngle(bx.set(1, 0, 0).applyQuaternion(qF), -kick * 0.22)); }
      if (this.K === 'cannon' && A.c.pitch && !A.c.free) { const e = A.t - A.T0; kick = e > 0 ? Math.exp(-e * 6) * Math.min(1, e * 40) : 0; bx.set(0, 0.07, -0.16).multiplyScalar(kick).applyQuaternion(qF); tA.p.add(bx); tA.q.premultiply(qX.setFromAxisAngle(bx.set(1, 0, 0).applyQuaternion(qF), -kick * 0.3)); }
      if (A.c.loop) { const c = this.t * 3.2; tA.p.x += Math.cos(c) * 0.03 * (hA ? 1 : -1); tA.p.y += Math.sin(c) * 0.04; } this.fin[hA].mix(tA, W);
      const off = A.c.off; if (off === 'two' && this.two && this.K !== 'bow') grab(hB, W); else if (off === 'two' && this.K === 'bow') this.bowHand(hB, W); else if (off === 'mir') { this.keyArm(A.c, u, hB, tA); this.place(tA, qF, pit); this.fin[hB].mix(tA, W); } else if (off && off !== 'two') { tA.copy(this.arm(off, hB)); if (A.c.loop) { tA.p.y += Math.sin(this.t * 3.2 + 1.6) * 0.03; } this.place(tA, qF, pit * 0.4); this.fin[hB].mix(tA, W * 0.92); }
    }
    if (this.ax > 0) { this.ax = Math.max(0, this.ax - dt * this.axr); const k = sm(this.ax); for (const h of [0, 1]) { this.fin[h].mix(this.fz[h], k); } }
    if (this.d !== OLD && this.two && !force && up && this.K !== 'lute' && this.K !== 'bow') {
      if (A?.c.off === 'two' && (A.w >= 1 || two && A.hand === pr)) this.reach(A.hand);
      else if (two && (!A || !A.w)) this.reach(pr);
    }
    if (this.rw1 > 0) this.riseArms(pr, armed, !!H.dual);
    if (ult) for (const h of [0, 1] as const) {
      const i = h === pr ? 0 : 2;
      tA.copy(this.arm(ult.arms[i], h)).mix(this.arm(ult.arms[i + 1], h), ult.cut);
      this.place(tA, this.W.root, 0); this.fin[h].mix(tA, ult.w);
    }
    for (const h of [0, 1] as const) this.solveArm(h, C, this.palmAnchor && h !== pr ? .1 : ult && this.ult?.style === 'field' ? .35 + .65 * ult.cut : this.rw1 > .5 && h !== pr && !H.dual && this.K !== 'fist' ? .1 : (h === pr && armed && this.fr[h] < 0.6) || (two && this.K !== 'lute') || (this.act && this.act.c.off === 'two') || (H.dual && this.fr[h] < 0.6) || this.K === 'fist' ? 1 : 0.35);
    this.sway(dt, brd); this.look(s, mode, dt); o.board = brd; o.stow = mode === 'sit' || mode === 'ride' || mode === 'swim' || mode === 'sleep' || mode === 'eat' || mode === 'work' || mode === 'downed'; o.open = this.rw1 > 0 && this.K === 'umbrella' ? 0 : this.act?.c.open ?? (this.act && this.K === 'umbrella' ? 0 : M.open ?? (this.K === 'umbrella' ? 0 : 0.75)); if (I.wingKind === 'jet' && mode === 'glide') o.flap = 0.75; this.first = false;
  }
  /** 变身那套动作盖上来：进场很快接住，站着的做到收势才让回，还悬在半空或水里的到下砸就让回，砸不着地 */
  private rise(s: AnimState, up: number, dt: number) {
    const R = s.rise; this.rw1 = 0; if (!R || !up) return; const C = this.C, T = this.rT, on = +(this.st === 'ground'), g = this.rg = this.riseOn ? damp(this.rg, on, 40, dt) : on; this.riseOn = true; this.riseT = R.t; if (!this.act) this.combat = Math.max(this.combat, 3);
    const w = sm((R.t - R.at) / 0.07) * lerp(1 - sm((R.t - RISE.drop + 0.04) / 0.16), 1, g); this.rS = riseAt(R.t, T); const flip = HOLD[this.hk].left ? -1 : 1;
    if (flip < 0) { for (const i of [OX, RY, RR, HX, HRY, HRZ, SY, SZ, NY, NZ]) T[i] = -T[i]; for (let i = 0; i < 5; i++) { const q = i === 0 || i === 4 ? -1 : 1, l = T[FL + i]; T[FL + i] = T[FR + i] * q; T[FR + i] = l * q; } } T[RY] = wrap(T[RY]); if (this.st === 'swim') { T[OY] *= WET; if (R.t < RISE.leap) T[HY] *= 0.3; }   // 水里少蹲些，别没过头顶
    this.rw1 = w; if (w <= 0) return; const y = w < 1 ? wrap(T[RY] - C[RY]) : 0, hop = w < 1 && R.t > RISE.free ? 4 * w * (1 - w) * 0.05 * g : 0, ry = C[RY]; for (let i = 0; i < RA; i++) C[i] = lerp(C[i], T[i], w); C[RY] = w < 1 ? ry + y * w : T[RY]; C[RA] *= 1 - w; C[FL + 1] += hop; this.rC.set(C);
  }
  /** 双臂：照姿势表摆(面朝方向坐标)，撑地的手钉在地上；兵器尖尾离地太近就抬平 */
  private riseArms(pr: 0 | 1, armed: boolean, dual: boolean) {
    const S = this.rS!, w = this.rw1, y0 = this.P.root.y - 0.95; qF.copy(this.W.root);
    for (const h of [0, 1] as const) {
      const g = (q: Seg['a']) => this.arm(holdOf(q, h === pr, this.K), h), a = g(S.a), b = g(S.b), z = g(S.z), c = g(S.c), d = S.b.t - S.a.t; tA.copy(a).mix(b, S.u);
      if (!S.a.v || !S.b.v) { // 手走弧线：没写速度的姿势按前后两个的走向带过去
        const u = S.u, r = 1 - u, m = (p: V3n, A0: V3n, B0: V3n, dt0: number) => p.subVectors(B0, A0).multiplyScalar(d / Math.max(dt0, 1e-3)); if (S.a.v) v1.subVectors(b.p, a.p); else m(v1, z.p, b.p, S.b.t - S.z.t); if (S.b.v) v2.subVectors(b.p, a.p); else m(v2, a.p, c.p, S.c.t - S.a.t);
        tA.p.copy(a.p).multiplyScalar((1 + 2 * u) * r * r).addScaledVector(b.p, u * u * (3 - 2 * u)).addScaledVector(v1, u * r * r).addScaledVector(v2, -u * u * r);
      }
      const px = tA.p.x, pz = tA.p.z, pin = h === pr ? 0 : this.rT[PIN]; this.place(tA, qF, 0); if (pin > 0) { v0.set(px, 0.045 - 0.95, pz).applyQuaternion(qF).add(this.P.root); v0.y = Math.max(v0.y, 0.045); tA.p.lerp(v0, pin); }
      const X = this.fin[h]; X.mix(tA, w); const e = armed && (h === pr || dual) && this.K ? ENDS[this.K] : undefined; if (!e) continue; const aim = (d: THREE.Vector3, to: THREE.Vector3) => X.q.premultiply(qX.setFromUnitVectors(d, to.normalize()));
      // 长家伙的尾巴绕开身子：尾段哪里挨近脊背、后脑就把那里往外推，兵器跟着偏过去
      if (e[1] > .6) for (let n = 0; n < 4; n++) {
        const d = v4.set(0, 1, 0).applyQuaternion(this.wq.copy(X.q).multiply(qB)); let bad = 0; for (const u of TAILS) {
          v0.copy(X.p).addScaledVector(d, -u * e[1]); let near = 9; for (let k = 0; k < 2; k++) { const a = k ? this.P.chest : this.P.hips, b = k ? this.P.head : this.P.chest; v1.subVectors(b, a); if (k) v1.multiplyScalar(1.6); const l = v1.lengthSq(), t = clamp(v2.subVectors(v0, a).dot(v1) / l); v2.copy(a).addScaledVector(v1, t); const q = v2.distanceTo(v0); if (q < near) { near = q; v3.subVectors(v0, v2); } }
          const r = this.K === 'lute' ? .3 : .24; if (r - near > bad) { bad = r - near; if (near < .02) v3.set(h ? 1 : -1, 0, 0).applyQuaternion(this.W.chest); v5.copy(v0).addScaledVector(v3.normalize(), bad * 1.1); }
        } if (bad < .01) break; aim(d, v1.subVectors(X.p, v5));
      }
      if (y0 > 0.4) continue; const flat = (d: THREE.Vector3, up: number, down: number) => { const lo = (0.05 - X.p.y) / up, hi = down ? (X.p.y - 0.05) / down : 1, y = clamp(d.y, Math.min(lo, 0.9), Math.max(hi, -0.9)); if (Math.abs(y - d.y) < 1e-3) return; const l = Math.hypot(d.x, d.z) || 1e-4, r = Math.sqrt(1 - y * y) / l; aim(d, v1.set(d.x * r, y, d.z * r)); };
      flat(v0.set(0, 1, 0).applyQuaternion(this.wq.copy(X.q).multiply(qB)), e[0], e[1]); const m = this.K === 'gun' ? .5 : this.K === 'cannon' ? .85 : 0; if (m) flat(v0.set(0, 0, 1).applyQuaternion(this.wq.copy(X.q).multiply(qB)), m, 0);
    }
  }
  /** 手臂外张几成 */ private wd = 0; private twoK = 0; private dt = 0; private ovR = 0;

  // ───────── 状态 ─────────
  private motion(dt: number, s: AnimState, root: THREE.Object3D) {
    root.updateWorldMatrix(true, false); const m = root.matrixWorld.elements, x = m[12], y = m[13], z = m[14], yaw = Math.atan2(m[8], m[10]); v0.set(x, y, z);
    if (this.first || this.last.distanceToSquared(v0) > 16) { this.last.copy(v0); this.lastYaw = yaw; } const k = Math.min(1, dt * 28); v1.subVectors(v0, this.last).divideScalar(Math.max(dt, 1e-3)); this.last.copy(v0); if (v1.lengthSq() > 900) v1.setLength(30); const go = Math.hypot(v1.x, v1.z) > s.speed * 0.5; this.vel.lerp(v1, k);
    this.yawRate = lerp(this.yawRate, clamp(wrap(yaw - this.lastYaw) / Math.max(dt, 1e-3), -9, 9), Math.min(1, dt * 8)); this.lastYaw = yaw; const c = Math.cos(yaw), n = Math.sin(yaw); this.loc.set(this.vel.x * c - this.vel.z * n, this.vel.y, this.vel.x * n + this.vel.z * c);
    if (Math.hypot(this.loc.x, this.loc.z) < s.speed * 0.25) { const x = go ? v1.x : n * s.speed, z = go ? v1.z : c * s.speed; this.vel.set(x, this.vel.y, z); this.loc.x = x * c - z * n; this.loc.z = x * n + z * c; }   // 人在走而平滑值过零是正在掉头，取真实方向；原地没动(陈列、顶着墙)才当作朝前
    { const e = s.speed - this.spd, k = 5 + 9 * clamp(Math.abs(e) / 1.5 - 0.3); this.spd = this.first ? s.speed : this.spd + e * Math.min(1, dt * k); } // 小抖动(网络插值)滤得重，真的起步急停跟得快
    if (s.speed > 0.4) { const p = Math.atan2(this.loc.x, this.loc.z); this.psi = this.psi + wrap(p - this.psi) * Math.min(1, dt * 12); this.psi = wrap(this.psi); } else this.psi *= Math.exp(-dt * 6);
    this.lean = lerp(this.lean, clamp(this.yawRate * this.spd * 0.012, -0.32, 0.32), Math.min(1, dt * 7)); if (this.loc.y < -1 || this.loc.y > 1) this.airV = this.loc.y; this.mw = this.first ? +(this.spd > 0.3) : damp(this.mw, s.speed > 0.3 ? 1.02 : -0.02, s.speed > 0.3 ? 13 : 9, dt); this.mv = sm(this.mw); { const d = this.first ? 0 : 1; this.slow = d ? damp(this.slow, this.spd, 5, dt) : this.spd; this.acc = damp(this.acc, clamp((this.spd - this.slow) / 4, -1, 1), 14, dt); }
    { const f = Math.abs(this.psi); this.back = this.back ? f > 1.45 : f > 1.95; this.bk = this.first ? +this.back : clamp(this.bk + (this.back ? dt : -dt) * 7); }
  }
  private mode(s: AnimState, I: AnimIn): string { const a: AnimName = s.anim; void I;
    // 再冲、脱身时保留位移和无敌，只把翻滚换成低身滑步。
    if (a === 'dodge' && !s.downed && !s.ride && (s.cast?.follow === 'dash' || s.cast?.follow === 'retreat')) return 'ground';
    if (s.ride && a !== 'dead' && !s.downed) return 'ride'; if (s.sitting) return 'sit'; if (s.downed) return 'downed'; switch (a) { case 'jump': case 'fall': case 'glide': case 'swim': case 'dodge': case 'dead': case 'sleep': return a; case 'fly': return 'glide'; case 'eat': return 'eat'; case 'work': return s.speed > 0.6 ? 'ground' : 'work'; default: return s.airborne ? 'fall' : 'ground'; } }
  private feet(T: Float32Array, lx: number, ly: number, lz: number, lp: number, rx: number, ry: number, rz: number, rp: number) { T[FL] = lx; T[FL + 1] = ly; T[FL + 2] = lz; T[FL + 3] = lp; T[FL + 4] = 0.12; T[FR] = rx; T[FR + 1] = ry; T[FR + 2] = rz; T[FR + 3] = rp; T[FR + 4] = -0.12; }
  private ground(T: Float32Array, dt: number, tall: number) {
    const v = this.spd / tall, m = this.mv, r = this.rd * (1 - m), t = this.t, G = this.gait;
    if (r > 0.001) for (let i = 0; i < 10; i++) T[FL + i] = lerp(STAND[i], READY[i], r); const flip = HOLD[this.hk].left ? -1 : 1; T[HY] = -0.05 * r + Math.sin(t * 1.7) * 0.003; T[HX] = Math.sin(t * 0.55) * 0.012 * (1 - r) * (1 - m); T[HRZ] = -Math.sin(t * 0.55) * 0.02 * (1 - m); T[SX] = 0.02 * Math.sin(t * 1.7) + 0.07 * r - 0.01; T[HRY] = -0.3 * r * flip; T[NY] = 0.26 * r * flip; T[SZ] = Math.sin(t * 0.55) * 0.02 * (1 - m); T[NX] = -0.03 * r + Math.sin(t * 1.7 + 0.8) * 0.012;
    { const l = +((HOLD[this.hk].run.sw ?? 1) <= 0.1); this.ld = this.first ? l : damp(this.ld, l, 6, dt); }   // 肩上扛着重家伙时收着肩转，不然家伙会往脑袋上蹭
    if (m < 0.001) { this.ph = STEP; this.tw = 0; return; }   // 每次都从左脚迈出第一步
    G.set(v); const half = this.ph >= .5; this.ph = (this.ph + dt / G.per) % 1; const ph = this.ph; if (half !== ph >= .5 && m > .3) this.falls++;   // 相位 0 左脚着地、0.5 右脚着地，倒走也一样
    const run = clamp((v - 2) / 3), fast = clamp((v - 5) / 3.2), bk = sm(this.bk), ps = this.psi, sn = Math.sin(ps), cs = Math.cos(ps), wave = (p: number) => (p - G.cross) * TAU;
    // 倒走是把正走的一步倒着放；两种走法按权重混合，转身时脚不会跳
    const fwd = wave(ph), rev = wave(G.b - ph), S = this.S = lerp(Math.sin(fwd), Math.sin(rev), bk), K = lerp(Math.cos(fwd), Math.cos(rev), bk), c = lerp(Math.cos((ph - G.low) * TAU * 2), Math.cos((G.b - ph - G.low) * TAU * 2), bk), dir = 1 - 2 * bk, ln = G.lean * lerp(1, 0.35, bk), aside = Math.abs(sn);
    this.tw = damp(this.tw, wrap(this.back ? ps + PI : ps), 10, dt); const tw = this.tw, bank = this.lean, arc = clamp(this.yawRate / (2 * Math.max(this.spd, 1.5)), -0.3, 0.3);
    for (const [k, side, off] of FEET) {
      let z = 0, y = 0, a = 0; if (bk < 1) { G.foot(ph + off); z = G.z * (1 - bk); y = G.y * (1 - bk); a = G.a * (1 - bk); } if (bk > 0) { G.foot(G.b - ph - off); z -= G.z * bk; y += G.y * bk; a += G.a * bk; }
      const e = soleZ(a), l = z - e * dir, u = l * l * arc, w = side * 0.06 + tw * 0.7 + 2 * l * arc;   // 着地点沿行进方向后移(转弯时走弧线)，提跟翻掌沿脚尖方向，侧走、转弯也不搓地
      const x = lerp(0.066, 0.05, run) * side * (1 - aside * 0.3) + sn * l + cs * u + Math.sin(w) * e - bank * 0.3, dz = cs * l - sn * u + Math.cos(w) * e - T[k + 2], hop = 4 * m * (1 - m) * Math.min(1, Math.hypot(x - T[k], dz) * 3) * 0.05;   // 起步、收步时脚抬着挪过去，不贴地蹭
      T[k] = lerp(T[k], x, m); T[k + 1] = lerp(T[k + 1], y, m) + hop; T[k + 2] += dz * m; T[k + 3] = lerp(T[k + 3], a, m); T[k + 4] = lerp(T[k + 4], w, m);
    }
    const roll = lerp(0.045, 0.06, run), turn = lerp(0.1, 0.17, run) + fast * 0.03, twist = (lerp(0.18, 0.42, run) + fast * 0.04) * (1 - 0.6 * this.ld), A = this.acc;
    T[HY] += m * (G.hip - c * G.bob) - Math.abs(A) * 0.03; T[HX] = lerp(T[HX], -K * lerp(0.018, 0.006, run) + bank * 0.25, m); T[HZ] = A * 0.03; T[HRZ] = lerp(T[HRZ], -K * roll - bank * 0.6, m); T[HRY] = lerp(T[HRY], -S * turn * dir + tw * 0.6, m); T[HRX] = m * ln * 0.3 * dir + A * 0.06;
    T[SX] = lerp(T[SX], ln * 0.7 * dir + c * 0.02 * run, m) + A * 0.12; T[SY] = m * (S * twist * dir - tw * 0.5); T[SZ] = lerp(T[SZ], K * roll * 0.95 - bank * 0.25, m); T[NX] = lerp(T[NX], -ln * 0.8 * dir - c * 0.02 * run, m) - A * 0.13; T[NY] = lerp(T[NY], -T[HRY] - T[SY], m); T[NZ] = bank * 0.55 * m;
  }
  /** 鞋底不入地；胯太高、脚够不着地时把胯放低一点(软取小，免得膝盖一顿)。w=权重 */
  private plant(C: Float32Array, w: number) {
    const { HIP, HIPS_Y, THIGH, SHIN } = this.d, L = THIGH + SHIN, reach = L - lerp(0.003, 0.008, this.mv), st = (1 - this.mv) * w, hy = C[HY]; let h = hy;
    q1.setFromEuler(eu.set(C[HRX], C[HRY], C[HRZ], 'YXZ'));
    for (const k of LEGS) {
      const a = C[k + 3]; C[k + 1] = Math.max(C[k + 1], soleY(a)); C[k + 2] += soleZ(a) * st;
      v0.set(k === FL ? HIP[0] : -HIP[0], HIP[1] - HIPS_Y, 0).applyQuaternion(q1);
      const x = C[k] - C[HX] - v0.x, z = C[k + 2] - C[HZ] - v0.z, top = C[k + 1] + Math.sqrt(Math.max(.1, reach * reach - x * x - z * z)) - HIPS_Y - v0.y, e = 0.012 * this.mv, u = e > 0 ? clamp(0.5 + 0.5 * (h - top) / e) : +(h > top); h = lerp(h, top, u) - e * u * (1 - u);
    }
    C[HY] = lerp(hy, h, w);
  }
  private glide(T: Float32Array, I: AnimIn): AP {
    const w = I.wing, st = w?.style ?? 'none', p = w?.pitch ?? (st === 'back' ? 1.02 : st === 'hips' ? 0.75 : st === 'none' ? 0.85 : 0.14), t = this.t, s = Math.sin(t * 1.6), k = p > 0.5 ? 1 : 0, o = this.out; o.spread = 1; o.flap = 0.28 + 0.22 * Math.max(0, Math.sin(t * 0.8)); T[RP] = p + s * 0.03; T[RR] = -this.lean * 1.6 + Math.sin(t * 0.9) * 0.05; T[OY] = lerp(0.02, -0.2, k) + s * 0.03;
    if (k) { const f = Math.sin(t * 3.1) * 0.03; this.feet(T, 0.075, 0.1 + f, -0.09, 1.1, -0.075, 0.17 - f, -0.14, 1.15); T[SX] = -0.16; T[NX] = -0.62 * p; T[HRX] = 0.05; return AIR.fly; }
    this.feet(T, 0.09, 0.14 + s * 0.02, 0.1, 0.45, -0.1, 0.24 - s * 0.02, -0.14, 0.8); T[SX] = 0.05; T[HY] = -0.02; T[NX] = -0.08; if (st === 'feet') { this.feet(T, 0.1, 0.08, 0.14, 0, -0.1, 0.13, -0.2, 0.35); T[HY] = -0.1; T[SX] = 0.16; T[HRY] = -0.35; T[NY] = 0.3; return AIR.board; } return AIR.hang;
  }
  private board(T: Float32Array, w: WingMeta, sp: number, dt: number) {
    const [sx, sz] = w.stand ?? [0.05, 0.22], t = this.t, s = Math.sin(t * 2.1), o = this.out; o.spread = 1; o.flap = 0.4; T[OY] = (w.lift ?? 0.08) + s * 0.012; T[RP] = clamp(this.loc.z * 0.012, -0.05, 0.14); T[RR] = -this.lean * 1.5;
    if (w.wheel) { this.ground(T, dt, 1); T[OY] = 0.05; T[RP] = 0; return; } void sp;
    const side = sz > 0.15 ? 1 : 0; this.feet(T, sx, 0.08, sz, 0, -sx, 0.08, -sz, 0); T[FL + 4] = side ? -0.95 : 0.1; T[FR + 4] = side ? -1.25 : -0.1; T[HY] = -0.12 + s * 0.01; T[HRY] = side ? -0.95 : -0.2; T[SY] = side ? 0.25 : 0; T[SX] = 0.16; T[NY] = side ? 0.62 : 0.18; T[HRZ] = 0; T[SZ] = side ? 0.05 : 0;
  }
  /** 骑乘：根节点就是鞍面那一点(髋在其上约一掌)，脚的位置固定在坐骑身上，身子起伏时膝自己屈伸 */
  private ride(T: Float32Array, R: RidePose): [AP, AP] {
    const { HIP, SHIN, THIGH } = this.d, t = this.t, br = Math.sin(t * 1.7) * .012, g = R.go, sit = .1 - HIP[1]; T[RR] = -R.lean; T[HY] = sit - R.bob; T[SX] = .05 + g * .2 + br + R.bob * .9; T[HRX] = g * .1; T[NX] = -g * .2 - R.bob * .6; T[NZ] = R.lean * .6;
    switch (R.seat) {
      case 'lotus': this.feet(T, -.1, .1, .23, .1, .1, .13, .3, .1); T[FL + 4] = 1.42; T[FR + 4] = -1.42; T[HZ] = -.06; T[SX] -= .03; return [RIDE.knee, RIDE.knee];
      case 'perch': this.feet(T, .1, .16 - SHIN, THIGH - .02, -.1 + br, -.1, .13 - SHIN, THIGH - .07, .05 - br); return [RIDE.head, RIDE.lap];
      case 'side': { const x = Math.min(.36, R.w + .14); this.feet(T, x + .04, .14 - SHIN, -.06, .25, x, .1 - SHIN, .13, .3); T[FL + 4] = T[FR + 4] = 1.45; T[HRY] = 1.25; T[HRX] = 0; T[SY] = -.55; T[NY] = -.6; return [RIDE.rein, RIDE.prop]; }
      case 'stand': { const q = R.w < .06 ? .45 : 1; this.feet(T, .06, .08, .2 * q, 0, -.08, .08, -.17 * q, 0); } T[FL + 4] = -.45; T[FR + 4] = -1; T[HY] = -.09 - g * .05 - R.bob; T[HRY] = -.55; T[SY] = .3; T[NY] = .25; T[SX] += .04; T[SZ] = Math.sin(t * 1.3) * .02; return [RIDE.rear, RIDE.front];
      default: { const w = R.w, k = sm((w - .22) / .26), y = lerp(.1 - (THIGH + SHIN) * .66, -.3, k); this.feet(T, Math.min(.5, w + .07), y, lerp(.02, .3, k), .12, -Math.min(.5, w + .07), y, lerp(.02, .3, k), .12); T[FL + 4] = lerp(.55, .8, k); T[FR + 4] = -T[FL + 4]; T[HZ] = -.03; return [RIDE.rein, RIDE.rein]; }
    }
  }
  private swim(T: Float32Array): AP {
    const m = this.mv, t = this.t, c = (this.ph = (this.ph + 0) % 1, t * lerp(1.1, 1.5 + this.spd * 0.12, m) * PI), k = Math.sin(t * 9), l = Math.sin(t * 3.4);
    T[RP] = lerp(0.1, 1.22, m); T[OY] = lerp(-0.02, 0.05, m) + Math.sin(t * 1.9) * 0.02; T[RR] = -this.lean; T[SX] = lerp(0.05, -0.16, m); T[NX] = lerp(-0.08, -0.72, m) + Math.sin(c) * 0.05 * m; T[HRY] = Math.sin(t * 4.5) * 0.05 * m;
    this.feet(T, 0.09, lerp(0.2 + l * 0.08, 0.12, m), lerp(0.08 + Math.cos(t * 3.4) * 0.1, -0.06 + k * 0.13, m), lerp(0.5, 1.15, m), -0.09, lerp(0.2 - l * 0.08, 0.12, m), lerp(0.02 - Math.cos(t * 3.4) * 0.1, -0.06 - k * 0.13, m), lerp(0.5, 1.15, m)); return m > 0.5 ? AIR.swimL : AIR.swimU;
  }
  /** 蛙泳划臂 / 踩水拨手 */
  private stroke(h: 0 | 1, X: Arm, w: number) { const q = (h ? 1 : -1) * w, m = this.mv, t = this.t; if (m > 0.5) { const p = (t * (0.75 + this.spd * 0.05)) % 1, a = p < 0.45 ? sm(p / 0.45) : 1 - sm((p - 0.45) / 0.3), z = p < 0.45 ? 0 : p < 0.75 ? Math.sin((p - 0.45) / 0.3 * PI) : 0; X.p.x += q * a * 0.32; X.p.y -= a * 0.42 * w; X.p.z += (z * 0.12 + a * 0.06) * w; } else { X.p.x += q * Math.sin(t * 3.2) * 0.07; X.p.z += Math.cos(t * 3.2) * 0.08 * w; } }
  /** 跑起来一律换跑姿(留一段滞回，摇杆推到一半不来回换)；备战姿势只用于站和走 */
  private pickHold(H: Hold, mode: string, sp: number): HoldPose { this.rn = sp > (this.rn ? 2.9 : 3.5); return mode === 'ground' ? this.rn ? H.run : this.rd > 0.5 ? H.ready : H.idle : mode === 'glide' || mode === 'fall' || mode === 'jump' ? H.run : H.idle; }
  /** 自然摆臂：以肩为轴，肘随步速从微弯收到约九十度；左右臂反相，并与同侧腿反相 */
  private swing(h: 0 | 1, X: Arm) {
    const { FORE, SHOULDER, UPPER, GRIP } = this.d, q = h ? 1 : -1, g = this.gw * this.mv, run = clamp((this.spd - 1.8) / 3.2), fast = clamp((this.spd - 5) / 3.2), s = -q * this.S, r = this.rd * (1 - g), reach = FORE - GRIP[1];
    const f = lerp(-0.05 + r * 0.1, lerp(-0.04, -0.34, run) + s * (lerp(0.36, 0.66, run) + fast * 0.16), g), bend = lerp(0.32 + r * 0.4, lerp(0.36, 1.46, run) + s * lerp(0.1, 0.28, run), g), b = f + bend, u = (1 + s) / 2;
    X.p.set(q * (SHOULDER[0] + 0.082 - 0.085 * run * g * u * u), SHOULDER[1] - UPPER * Math.cos(f) - reach * Math.cos(b), SHOULDER[2] + UPPER * Math.sin(f) + reach * Math.sin(b)); X.q.setFromEuler(eu.set(-b, 0, q * 0.13)); X.o.set(q * 0.45, -0.2, -1);
  }
  // ───────── 出招 ─────────
  private uOf(A: NonNullable<Animator['act']>) { const h = A.c.hit; if (A.c.loop) return clamp(A.t / A.dur); const pause = A.k0.follow ? .075 : 0;
    return A.t < A.T0 ? (A.t / A.T0) * h : h + clamp((A.t - A.T0 - pause) / Math.max(0.12, A.dur - A.T0 - pause)) * (1 - h); }
  private action(dt: number, s: AnimState, I: AnimIn) {
    const c = s.cast, o = this.out; let A = this.act; if (A) A.t += dt;
    if (c && (!A || A.k0 !== c)) {
      const tool = !!I.tool && c.combo === undefined && c.anim === TOOL_ANIM[I.tool] && Math.abs(c.dur - Math.max(0.28, I.swing)) < 0.03, basic = c.combo !== undefined || tool, clip: Clip & { flip?: boolean } = c.follow === 'lift' || c.follow === 'chop' ? overhead(I.tip, c.follow === 'lift')
        : c.follow === 'dash' ? clipOf('dash', I.kind, 0, false, I.tip, null)
        : clipOf(c.anim, I.kind, tool ? this.chop++ : c.combo ?? 0, basic, I.tip, tool ? I.tool : null), left = (HOLD[tool ? I.hold! : I.kind ?? 'none'].left ? 1 : 0) !== (clip.free ? 1 : 0) !== !!clip.flip; for (const h of [0, 1]) this.fz[h].copy(this.fin[h]); this.ovF.set(this.ov); this.ovF[7] = wrap(this.ovF[7]); this.ovRF = this.ovR; this.ax = this.first ? 0 : 1; const T0 = c.follow === 'chop' ? .21 : c.follow === 'sweep' ? .105 : hitTime(I.kind, basic, c.dur, tool); this.axr = 1 / clamp(T0 * 0.7, 0.05, 0.12);
      A = this.act = { c: clip, t: c.t, dur: c.dur, T0, hand: left ? 1 : 0, k0: c, w: 1, left, tool }; if (!I.npc && !tool) this.combat = 5; this.pulsed = false;
    }
    const tail = 0.16; if (A) { const dead = A.t > A.dur + tail; if (dead || (!c && A.t < A.dur * 0.6 && A.t > 0.1)) { if (!dead) { for (const h of [0, 1]) this.fz[h].copy(this.fin[h]); this.ovF.set(this.ov); this.ovRF = this.ovR; this.ax = 1; this.axr = 7; } this.act = A = null; } }
    const ov = this.ov; ov.fill(0); this.ovR = 0; o.cast = -1; o.draw = 0; o.pulse = Math.max(0, o.pulse - dt * 3); o.relicFwd = Math.max(0, o.relicFwd - dt * 2.2);
    if (A) {
      const u = this.uOf(A), f0 = A.c.loop ? A.dur - 0.12 : Math.max(A.T0 + 0.1, A.dur * 0.68); A.w = A.t < f0 ? 1 : 1 - sm((A.t - f0) / (A.dur + tail - f0)); const K = A.c.keys; let i = 0; while (i < K.length - 2 && u > K[i + 1].u) i++; const a = K[i], b = K[i + 1], e = this.ease(A.c, i, u), g = A.left ? -1 : 1, B0 = a.b ?? Z5, B1 = b.b ?? Z5, F0 = a.f ?? Z3, F1 = b.f ?? Z3;
      const mix = (x: number, y: number) => lerp(x, y, e); ov[0] = mix(B0[0], B1[0]) * A.w; ov[1] = mix(B0[1], B1[1]) * A.w; ov[2] = mix(B0[2], B1[2]) * g * A.w; ov[3] = mix(B0[3], B1[3]) * A.w; ov[4] = mix(B0[4], B1[4]) * g * A.w; const fl = mix(F0[0], F1[0]), fr = mix(F0[1], F1[1]); ov[5] = g > 0 ? fl : fr; this.ovR = g > 0 ? fr : fl; ov[6] = mix(F0[2], F1[2]); ov[7] = wrap(mix(a.yaw ?? 0, b.yaw ?? 0) * g); ov[8] = A.w;
      o.cast = A.t < A.T0 ? (A.t / A.T0) * 0.4 : 0.4 + clamp((A.t - A.T0) / Math.max(0.1, A.dur - A.T0)) * 0.6; if (A.t >= A.T0 * 0.6 && !this.pulsed) { this.pulsed = true; } if (A.t < A.T0 + 0.06) o.pulse = Math.max(o.pulse, clamp(A.t / A.T0)); if (A.c.loop) o.pulse = 0.7;
      if (I.kind === 'bow' && !A.tool && A.c.pitch) { const r = A.dur > 0.6 && A.dur < 0.86 && A.T0 < 0.1 ? 0.05 : A.T0; o.draw = A.t < r ? sm(A.t / Math.max(0.03, r * 0.75)) : A.t < A.dur * 0.5 ? 0 : clamp((A.t - A.dur * 0.5) / (A.dur * 0.5)) * 0.9 * A.w; }
      if (A.c.free) o.relicFwd = Math.max(o.relicFwd, A.w);
    }
    if (this.ax > 0) { const k = sm(this.ax); for (let i = 0; i < 9; i++) ov[i] = lerp(ov[i], this.ovF[i], k); this.ovR = lerp(this.ovR, this.ovRF, k); }
    this.relax = !A;
  }
  private pulsed = false; private chop = 0; private ovRF = 0; relax = true;
  private ease(c: Clip, i: number, u: number) { const a = c.keys[i], b = c.keys[i + 1], t = clamp((u - a.u) / (b.u - a.u)); return a.yaw !== undefined ? sm(t) : b.u <= c.hit + 0.001 ? Math.pow(t, 1.5) : 1 - (1 - t) * (1 - t); }
  private keyArm(c: Clip, u: number, h: 0 | 1, out: Arm) { const K = c.keys; let i = 0; while (i < K.length - 2 && u > K[i + 1].u) i++; out.copy(this.arm(K[i].r, h)); out.mix(this.arm(K[i + 1].r, h), this.ease(c, i, u)); }
  /** 面朝坐标 -> 模型空间：以胸口高度为轴随瞄准俯仰 */
  private place(a: Arm, q: THREE.Quaternion, pit: number) { a.p.sub(this.chest); if (pit) { a.p.y -= 0.14; a.p.applyQuaternion(qP); a.p.y += 0.14; a.q.premultiply(qP); } a.p.applyQuaternion(q).add(this.P.chest); a.q.premultiply(q); a.o.applyQuaternion(q); }
  private bowHand(h: 0 | 1, W: number) { const m = this.fin[1 - h], d = this.out.draw, A = this.act!, rel = A.t < A.dur * 0.5 && d === 0 ? sm(1 - (A.t - 0.05) / (A.dur * 0.5)) : 0; this.wq.copy(m.q).multiply(qB); tA.p.set(0, 0, -0.14 - d * 0.4 - rel * 0.5).applyQuaternion(this.wq).add(m.p); bx.set(0, 1, 0).applyQuaternion(this.wq); bz2.set(0, 0, 1).applyQuaternion(this.wq); handQ(bx, bz2, tA.q); tA.o.copy(bz2).multiplyScalar(-1).addScaledVector(bx, 0.15); this.fin[h].mix(tA, W); }

  // ───────── 解算 ─────────
  private torso(C: Float32Array) {
    const { HIPS_Y, SPINE_Y, CHEST_Y } = this.d;
    const { W, P } = this; qX.setFromAxisAngle(YA, C[RA]); W.root.copy(qX).multiply(q1.setFromAxisAngle(XA, C[RP])).multiply(qX.conjugate()).multiply(q1.setFromAxisAngle(YA, C[RY])).multiply(q1.setFromAxisAngle(ZA, C[RR]));
    P.root.set(0, -0.95, 0).applyQuaternion(W.root); P.root.x += C[OX]; P.root.y += 0.95 + C[OY]; P.root.z += C[OZ]; this.bn.root.position.copy(P.root); this.bn.root.quaternion.copy(W.root);
    const hb = this.bn.hips; hb.position.set(C[HX], HIPS_Y + C[HY], C[HZ]); eu.set(C[HRX], C[HRY], C[HRZ], 'YXZ'); hb.quaternion.setFromEuler(eu); P.hips.copy(hb.position).applyQuaternion(W.root).add(P.root); W.hips.copy(W.root).multiply(hb.quaternion);
    eu.set(C[SX] * 0.45, C[SY] * 0.4, C[SZ] * 0.5, 'YXZ'); this.bn.spine.quaternion.setFromEuler(eu); v0.set(0, SPINE_Y - HIPS_Y, 0).applyQuaternion(W.hips).add(P.hips); q1.copy(W.hips).multiply(this.bn.spine.quaternion); eu.set(C[SX] * 0.55, C[SY] * 0.6, C[SZ] * 0.5, 'YXZ'); this.bn.chest.quaternion.setFromEuler(eu); P.chest.set(0, CHEST_Y - SPINE_Y, 0).applyQuaternion(q1).add(v0); W.chest.copy(q1).multiply(this.bn.chest.quaternion);
    eu.set(C[NX] * 0.4, C[NY] * 0.4, C[NZ] * 0.4, 'YXZ'); this.bn.neck.quaternion.setFromEuler(eu); q1.copy(W.chest).multiply(this.bn.neck.quaternion); eu.set(C[NX] * 0.6, C[NY] * 0.6, C[NZ] * 0.6, 'YXZ'); this.bn.head.quaternion.setFromEuler(eu); W.head.copy(q1).multiply(this.bn.head.quaternion);
  }
  /** 两段 IK：S→T，返回上/下段模型空间旋转。kn=+1 膝(弯向 pole)，-1 肘 */
  private ik(S: THREE.Vector3, T: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, kn: number, qu: THREE.Quaternion, ql: THREE.Quaternion, mid: THREE.Vector3) {
    v0.subVectors(T, S); let d = v0.length(); const mx = l1 + l2 - 0.002, mn = Math.abs(l1 - l2) + 0.05; if (d < 1e-5) { v0.set(0, -1, 0); d = 1e-5; } v0.divideScalar(d); if (d > mx) { d = mx; T.copy(S).addScaledVector(v0, d); } else if (d < mn) { d = mn; T.copy(S).addScaledVector(v0, d); }
    v1.copy(pole).addScaledVector(v0, -pole.dot(v0)); if (v1.lengthSq() < 1e-5) v1.set(0, 0, kn).addScaledVector(v0, -kn * v0.z); v1.normalize(); const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c); mid.copy(S).addScaledVector(v0, l1 * c).addScaledVector(v1, l1 * s); bx.crossVectors(v0, v1).multiplyScalar(-kn).normalize();
    by.subVectors(S, mid).normalize(); bz.crossVectors(bx, by); qu.setFromRotationMatrix(bm.makeBasis(bx, by, bz)); by.subVectors(mid, T).normalize(); bz.crossVectors(bx, by); ql.setFromRotationMatrix(bm.makeBasis(bx, by, bz));
  }
  private legs(C: Float32Array) {
    const { HIP, HIPS_Y, THIGH, SHIN } = this.d;
    const { W, P } = this; for (const h of [0, 1] as const) {
      const k = h ? FL : FR, q = h ? 1 : -1, n = h ? 'L' : 'R'; v2.set(HIP[0] * q, HIP[1] - HIPS_Y, 0).applyQuaternion(W.hips).add(P.hips); v3.set(C[k], C[k + 1], C[k + 2]).applyQuaternion(W.root).add(P.root); const yaw = C[k + 4]; v4.set(Math.sin(yaw * 0.7 + C[HRY] * 0.5) * 1 + q * 0.06, 0.1, Math.cos(yaw * 0.7 + C[HRY] * 0.5)).applyQuaternion(W.root); this.ik(v2, v3, THIGH, this.d !== OLD ? Math.hypot(SHIN, .01) : SHIN, v4, 1, q2, q3, v5);
      // 踝在胫骨轴后 1cm，抵消绑定偏角才能让实际鞋底落在 IK 目标上。
      if (this.d !== OLD) q3.multiply(q1.setFromAxisAngle(XA, -Math.atan2(.01, SHIN)));
      this.th[h].subVectors(v5, v2).normalize(); this.shn[h].subVectors(v3, v5).normalize(); this.bn['leg' + n].quaternion.copy(q1.copy(W.hips).invert().multiply(q2)); this.bn['shin' + n].quaternion.copy(q1.copy(q2).invert().multiply(q3)); q4.copy(W.root).multiply(q1.setFromAxisAngle(YA, yaw)).multiply(qX.setFromAxisAngle(XA, C[k + 3])); this.bn['foot' + n].quaternion.copy(q1.copy(q3).invert().multiply(q4));
    }
  }
  // 把两腕当作刚体平移到双臂可达球的交集，避免单独截短副手后握空。
  private reach(pr: 0 | 1) {
    const { SHOULDER, CHEST_Y, GRIP, UPPER, FORE } = this.d, main = this.fin[pr], off = this.fin[1 - pr];
    off.p.set(...this.two!).applyQuaternion(this.wq.copy(main.q).multiply(qB)).add(main.p);
    const offset = (hand: Arm, sign: number, out: THREE.Vector3) => {
      out.set(SHOULDER[0] * sign, SHOULDER[1] - CHEST_Y, SHOULDER[2]).applyQuaternion(this.W.chest).add(this.P.chest);
      out.add(v0.set(-sign * GRIP[0], GRIP[1], GRIP[2]).applyQuaternion(hand.q)).sub(hand.p);
    };
    offset(main, pr ? 1 : -1, v2); offset(off, pr ? -1 : 1, v3);
    const radius = UPPER + FORE - .003;
    v4.setScalar(0);
    for (let i = 0; i < 4; i++) {
      const center = v4.distanceToSquared(v2) > v4.distanceToSquared(v3) ? v2 : v3;
      if (v4.distanceToSquared(center) <= radius * radius) break;
      v4.sub(center).setLength(radius).add(center);
    }
    main.p.add(v4); off.p.add(v4);
  }
  private solveArm(h: 0 | 1, _C: Float32Array, curl: number) {
    const { SHOULDER, CHEST_Y, GRIP, UPPER, FORE } = this.d;
    const X = this.fin[h], q = h ? 1 : -1, n = h ? 'L' : 'R', { W, P } = this; v2.set(SHOULDER[0] * q, SHOULDER[1] - CHEST_Y, SHOULDER[2]).applyQuaternion(W.chest).add(P.chest); v3.set(GRIP[0] * -q, GRIP[1], GRIP[2]).applyQuaternion(X.q); v3.subVectors(X.p, v3); this.ik(v2, v3, UPPER, FORE, X.o, -1, q2, q3, v5);
    // 前臂分担手腕扭转
    q4.copy(q3).invert().multiply(X.q); const tw = wrap(2 * Math.atan2(q4.y, q4.w)) * 0.5, df = wrap(tw - this.fw[h]), lim = this.first ? 9 : this.dt * 14; this.fw[h] = wrap(this.fw[h] + clamp(df, -lim, lim)); q3.multiply(q1.setFromAxisAngle(YA, this.fw[h]));   // 扭过半圈时分担量会换边，限速转过去免得袖口一帧翻面
    const top = this.first || this.act || this.rw1 > 0 ? 9 : this.dt * 26; this.bn['arm' + n].quaternion.rotateTowards(q1.copy(W.chest).invert().multiply(q2), top); this.bn['fore' + n].quaternion.rotateTowards(q1.copy(q2).invert().multiply(q3), top); this.bn['hand' + n].quaternion.rotateTowards(q1.copy(q3).invert().multiply(X.q), top); (h ? W.foreL : W.foreR).copy(q3);
    const f = this.bn['fing' + n]; f.rotation.z = lerp(f.rotation.z, -q * curl * (this.d === OLD ? 1.75 : 2.15), 0.3);
  }
  private sway(dt: number, brd: number) {
    const { HIP, THIGH, SHIN, HIPS_Y, SKIRT_Y } = this.d;
    const lie = this.st === 'dead' || this.st === 'sleep' ? sm((-this.C[RP] - 0.7) / 0.6) : 0;
    const n = dt > 0.034 ? Math.min(4, Math.ceil(dt / 0.03)) : 1, h = Math.min(0.034, dt / n), L = this.loc, W = this.W, rs = this.rw1 > 0 ? this.riseT : -1, wy = rs < 0 ? 0 : riseWind(rs) * this.rw1, sw = rs < 0 ? 0 : (riseYaw(rs + .01) - riseYaw(rs - .01)) / .02 * this.rw1, yr = this.yawRate, t = this.t, gust = 0.03 + 0.015 * Math.sin(t * 0.7), spd = Math.hypot(L.x, L.z), first = this.first; void brd; qH.copy(W.hips).invert(); lT[0].copy(this.th[0]).applyQuaternion(qH); lT[1].copy(this.th[1]).applyQuaternion(qH); lS[0].copy(this.shn[0]).applyQuaternion(qH); lS[1].copy(this.shn[1]).applyQuaternion(qH);
    for (const s of this.springs) {
      const Pq = s.par(); vR.copy(s.rest).applyQuaternion(Pq); const dr = s.drag, w = Math.sin(t * (2 + spd * 0.9) + s.ph) * (0.018 + spd * 0.005) * (dr * 14);   // 目标：静止形 + 重力 - 惯性 + 微风
      vT.copy(vR).multiplyScalar(s.a); vT.y -= (1 - s.a) * (1 - lie * 0.85); vT.x += -L.x * dr + w * 0.6 + gust * 0.4; vT.z += -L.z * dr + w - gust * 0.2; vT.y += clamp((wy - L.y) * dr * 0.9, -0.3, 1.5); const px = s.b.name.charCodeAt(0) === 99 || s.i === 9 ? -0.16 : 0; vT.x += -yr * px * dr * 6;
      if (s.kind === 1 || s.kind === 2) vT.x += -yr * Math.cos(SKIRT[s.i] ?? 0) * 0.012, vT.z += yr * Math.sin(SKIRT[s.i] ?? 0) * 0.012; if (sw && s.kind) { v0.set(0, 0, 0).copy(vR); v0.y = 0; vT.addScaledVector(v0.normalize(), Math.min(1.1, Math.abs(sw) * 0.045)); } vT.normalize();
      if (first) { s.d.copy(vT); s.v.set(0, 0, 0); } else for (let j = 0; j < n; j++) { s.v.addScaledVector(v0.subVectors(vT, s.d), s.k * h * (1 + this.rw1 * 1.6)).multiplyScalar(Math.max(0, 1 - s.c * h)); s.d.addScaledVector(s.v, h).normalize(); }
      if (lie > 0 && s.d.y < -0.12) { s.d.y = lerp(s.d.y, -0.12, lie); s.d.normalize(); }
      vD.copy(s.d);
      if (s.kind === 1 || s.kind === 2) { // 裙片：不穿腿
        const a = SKIRT[s.i], sn = Math.sin(a), cs = Math.cos(a), up1 = s.kind === 1, J = this.skJ; let S = up1 ? 0.215 : 0.14, up = 0; vD.applyQuaternion(qH);
        for (const g of [0, 1] as const) { // 以髋为原点求膝、踝在本片方位上的外伸量，换成裙片须有的斜率
          const t = lT[g], l = lS[g], kx = (g ? 1 : -1) * HIP[0] + t.x * THIGH, ky = HIP[1] - HIPS_Y + t.y * THIGH, kz = t.z * THIGH, ko = kx * sn + kz * cs, kw = clamp((0.4 - Math.abs(kx * cs - kz * sn)) / 0.25), y0 = up1 ? SKIRT_Y[0] - HIPS_Y : J[1], r0 = up1 ? 0.1 : J[0]; up = Math.max(up, t.x * sn + t.z * cs);
          if (up1 || ky < y0 - 0.04) S = Math.max(S, (ko * 1.38 + 0.1 - r0) * kw / Math.max(0.1, y0 - ky)); if (up1) continue;
          const fx = kx + l.x * SHIN, fy = ky + l.y * SHIN, fz = kz + l.z * SHIN; S = Math.max(S, (fx * sn + fz * cs + 0.095 + 0.05 * Math.max(0, cs) - r0) * clamp((0.4 - Math.abs(fx * cs - fz * sn)) / 0.25) / Math.max(0.16, y0 - fy));
        }
        if (!up1 && up > 0.35 && S < 0.18) S = -0.35; const out = vD.x * sn + vD.z * cs, f = Math.min(S, 2.2) * Math.max(0, -vD.y) - out; if (f > 0) { vD.x += sn * f; vD.z += cs * f; } if (vD.y > 0.55) vD.y = 0.55; vD.normalize(); if (up1) { J[0] = 0.1 + (vD.x * sn + vD.z * cs) * this.skirtLength; J[1] = SKIRT_Y[0] - HIPS_Y + vD.y * this.skirtLength; } vD.applyQuaternion(W.hips); s.d.lerp(vD, 0.5).normalize();
      } else if (s.kind === 3) { // 披风/长发：不穿背
        const R = s.i === 9 ? W.head : W.chest; q1.copy(W.chest).invert(); vD.applyQuaternion(q1); const lim = s.i === 9 ? -0.12 : -0.13; if (vD.z > lim) { vD.z = lim; vD.normalize(); } vD.applyQuaternion(W.chest); s.d.lerp(vD, 0.5).normalize(); void R;
      }
      if (lie > 0 && vD.y < -0.12) { vD.y = lerp(vD.y, -0.12, lie); vD.normalize(); }
      q1.setFromUnitVectors(vR, vD); s.q.copy(q1).multiply(Pq); s.b.quaternion.copy(q4.copy(Pq).invert()).multiply(s.q);
    }
  }
  private look(s: AnimState, mode: string, dt: number) {
    const o = this.out, A = this.act; if (this.blinkT >= 0) { this.blinkT += dt; if (this.blinkT > 0.13) { this.blinkT = -1; this.blink = 1.5 + Math.random() * 3.6; } } else if ((this.blink -= dt) < 0) this.blinkT = 0;
    let f: Face = 'open'; if (mode === 'dead' || mode === 'sleep') f = 'closed'; else if ((s.hurt ?? 0) > 0.25 || mode === 'downed') f = mode === 'downed' && Math.sin(this.t * 0.8) > 0 ? 'half' : 'hurt'; else if (this.rw1 > 0.3) f = s.rise!.t < RISE.open || s.rise!.t > RISE.drop && s.rise!.t < 1 ? 'effort' : 'open'; else if (A && A.w > 0.4 && A.c.face) f = A.c.face; else if (mode === 'fall' && this.stT > 0.5) f = 'wow'; else if (mode === 'eat') f = Math.sin(this.t * 7) > 0 ? 'happy' : 'closed'; else if (this.blinkT >= 0) f = 'closed'; else if (mode === 'glide' && Math.sin(this.t * 0.5) > 0.3) f = 'happy'; else if (Math.abs(s.look ?? 0) > 0.01 && Math.sin(this.t * 0.6) > 0.2) f = 'happy'; o.face = f;
  }
}
type V3n = THREE.Vector3;
const TAILS = [.4, .6, .8, 1];
const mirs = new Map<AP, AP>(), mirrorOnce = (a: AP) => { let m = mirs.get(a); if (!m) mirs.set(a, (m = mirror(a))); return m; };
const Z5 = [0, 0, 0, 0, 0] as const, Z3 = [0, 0, 0] as const, XA = new V(1, 0, 0), YA = new V(0, 1, 0), ZA = new V(0, 0, 1), qB = qA.clone().invert();
const v0 = new V(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), by2 = new V(), bz2 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), q4 = new Q(), qX = new Q(), qP = new Q(), qF = new Q(), qH = new Q(), eu = new THREE.Euler(), tA = new Arm(), vR = new V(), vT = new V(), vD = new V(), lT = [new V(), new V()], lS = [new V(), new V()];
