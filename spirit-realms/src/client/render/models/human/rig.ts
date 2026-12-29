/** 人体骨架（绑定姿势：直立、双臂自然下垂、面朝 +z；角色左侧 = +x）。身体网格直接绑定，护甲经 suit 贴合 */
import * as THREE from 'three';
import type { BoneDef, V3 } from '../gear/mesh';
import { SUIT_BONES } from './old';

type Row = [name: string, parent: string | null, x: number, y: number, z: number];
const both = (n: string, p: string, x: number, y: number, z: number, side = true): Row[] => [[n + 'L', p + (side ? 'L' : ''), x, y, z], [n + 'R', p + (side ? 'R' : ''), -x, y, z]];
export const SHOULDER: V3 = [0.163, 1.287, -0.014], UPPER = 0.243, FORE = 0.226, HIP: V3 = [0.077, 0.872, 0], THIGH = 0.398, SHIN = 0.394;
/** 握点(相对手骨，左侧 x 取反) */
export const GRIP: V3 = [0.02, -0.078, 0.006];
/** 躯干骨高度 */
export const HIPS_Y = 0.9, SPINE_Y = 1.03, CHEST_Y = 1.135, NECK_Y = 1.366, HEAD_Y = 1.448;
/** 裙摆 8 片：角度(0=正前，逆时针到左侧) */
export const SKIRT = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8), SKIRT_Y = [0.985, 0.68, 0.38];
export const CAPE_X = [-0.13, 0, 0.13], CAPE_Y = [1.335, 1.02, 0.7];
export const OLD = { SHOULDER, UPPER, FORE, HIP, THIGH, SHIN, HIPS_Y, SPINE_Y, CHEST_Y, NECK_Y, HEAD_Y, SKIRT_Y, CAPE_X, GRIP, /** 头部整体缩放 */ HEAD_K: 1, /** 肩领整体抬高(米) */ LIFT: 0, /** 只抬脖子周围一圈领口(米) */ NAPE: 0, /** 头顶高 */ TALL: 1.72 };
export type Dims = typeof OLD;
export const V2: Dims = {
  SHOULDER: [.116, 1.303, -.014], UPPER: .225, FORE: .209, HIP: [.077, .89, 0], THIGH: .4, SHIN: .41,
  HIPS_Y: .915, SPINE_Y: 1.04, CHEST_Y: 1.145, NECK_Y: 1.366, HEAD_Y: 1.448, SKIRT_Y: [1, .7, .38], CAPE_X: [-.11, 0, .11], GRIP: [.026, -.049, .004], HEAD_K: 1, LIFT: 0, NAPE: 0, TALL: 1.72,
};
/** 网格按 V2 导出，上场时再按设计图逐点校准：头收小、下巴落到图上的高度，少年的肩领抬高；手臂垂下来时肩峰比 A 姿外移，肩线才不会塌窄。
 *  数值由 dev/avatar-fit 的叠图量出，改动后用它复查。 */
export const FIG: Record<'f' | 'm', Dims> = {
  f: { ...V2, SHOULDER: [.128, 1.303, -.014], HEAD_Y: 1.425, HEAD_K: .9, NAPE: .016, TALL: 1.67 },
  m: { ...V2, SHOULDER: [.136, 1.325, -.014], NECK_Y: 1.388, HEAD_Y: 1.4615, HEAD_K: .88, LIFT: .022, NAPE: .011, TALL: 1.7 },
};
function rows(d: Dims): Row[] {
  const { SHOULDER, UPPER, FORE, HIP, THIGH, HIPS_Y, SPINE_Y, CHEST_Y, NECK_Y, HEAD_Y, SKIRT_Y, CAPE_X } = d, v2 = d !== OLD, cy = CAPE_Y.map(y => y + d.LIFT), hd = v2 ? HEAD_Y - V2.HEAD_Y : 0;
  const [SX, SY, SZ] = SHOULDER, EY = SY - UPPER, WY = EY - FORE, KY = HIP[1] - THIGH;
  return [
    ['root', null, 0, 0, 0], ['hips', 'root', 0, HIPS_Y, 0], ['spine', 'hips', 0, SPINE_Y, 0], ['chest', 'spine', 0, CHEST_Y, 0], ['neck', 'chest', 0, NECK_Y, -0.02], ['head', 'neck', 0, HEAD_Y, -0.012],
    ...both('arm', 'chest', ...SHOULDER, false), ...both('fore', 'arm', SX, EY, SZ), ...both('hand', 'fore', SX, WY, SZ), ...both('fing', 'hand', SX, WY - (v2 ? .07 : .074), SZ + 0.004), ...both('sleeve', 'fore', SX, EY - (v2 ? .095 : .1), SZ - 0.03),
    ...both('leg', 'hips', ...HIP, false), ...both('shin', 'leg', HIP[0], KY, 0), ...both('foot', 'shin', HIP[0], 0.08, -0.01),
    ...SKIRT.flatMap((a, i): Row[] => { const x = Math.sin(a), z = Math.cos(a); return [['sk' + i, 'hips', x * (v2 ? .112 : .115), SKIRT_Y[0], z * (v2 ? .092 : .095)], ['skb' + i, 'sk' + i, x * 0.19, SKIRT_Y[1], z * 0.17]]; }),
    ...CAPE_X.flatMap((x, i): Row[] => [['ca' + i, 'chest', x, cy[0], v2 ? -.095 : -0.11], ['cb' + i, 'ca' + i, x * 1.35, cy[1], v2 ? -.145 : -0.16], ['cc' + i, 'cb' + i, x * 1.6, cy[2], v2 ? -.185 : -0.2]]),
    ['ha0', 'head', 0, 1.625 + hd, v2 ? -.13 : -0.15], ['ha1', 'ha0', 0, 1.47 + hd, v2 ? -.17 : -0.2], ['ha2', 'ha1', 0, 1.29 + hd, v2 ? -.185 : -0.21], ...both('hl', 'head', v2 ? .115 : .1, 1.54 + hd, v2 ? .03 : .045, false), ...both('rb', 'head', v2 ? .09 : .03, 1.655 + hd, v2 ? -.07 : -.12, false),
    ['sash0', 'hips', 0.07, v2 ? 1.03 : 1.02, 0.1], ['sash1', 'sash0', 0.08, v2 ? .83 : .82, 0.13],
  ];
}
const ROWS = rows(OLD), order = new Map(ROWS.map((r, i) => [r[0], i])), p0 = new THREE.Vector3();
const defs = (rs: Row[]): BoneDef[] => rs.map(r => ({ name: r[0], parent: r[1] === null ? -1 : order.get(r[1])!, m: new THREE.Matrix4().makeTranslation(r[2], r[3], r[4]) }));
const exact = (d: Dims) => defs(rows(d).map(([n, p, x, y, z]) => [n, p, +x.toFixed(6), +y.toFixed(6), +z.toFixed(6)]));
export const HUMAN_BONES = defs(ROWS), V2_BONES = exact(V2);
const FIG_BONES = { f: exact(FIG.f), m: exact(FIG.m) };
export const boneAt = (n: string, bones = HUMAN_BONES): V3 => { const e = bones[order.get(n)!].m.elements; return [e[12], e[13], e[14]]; };

/** 旧身材 -> 新身材：每根骨头的贴合缩放与平移（骨骼局部坐标）。肢体按长度比拉伸，躯干按肩宽/腰围，头按新头围收小 */
const FIT: [RegExp, V3, V3?][] = [
  [/^head$/, [0.715, 0.78, 0.73], [0, 0, -0.008]], [/^(ha|hl|rb)/, [0.8, 0.95, 0.8]], [/^neck$/, [0.92, 1, 0.92]], [/^chest$/, [1.04, 0.9, 1.06]], [/^spine$/, [1.03, 0.97, 1.04]], [/^hips$/, [1.1, 1.18, 1.1], [0, 0.01, 0]],
  [/^arm/, [1.04, UPPER / 0.225, 1.04]], [/^fore/, [0.98, FORE / 0.215, 0.98]], [/^(hand|fing)/, [0.95, 1, 0.95]], [/^leg/, [1.04, THIGH / 0.375, 1.04]], [/^shin/, [1, SHIN / 0.375, 1]], [/^sk\d/, [1.06, 1.05, 1.06]], [/^skb\d/, [1.05, 1.08, 1.05]], [/^c[abc]\d/, [1, 1.02, 1]],
];
// 以旧甲内径对齐 v2 身体截面。胸腰中心在骨轴前方，头盔中心则靠后。
const FIT2: typeof FIT = [
  [/^head$/, [.79, .868, .855], [0, -.004, -.015]], [/^(ha|hl|rb)/, [.78, .92, .84]], [/^neck$/, [.96, .9, 1]],
  [/^chest$/, [.88, .94, .97], [0, 0, .017]], [/^spine$/, [.93, 1.02, .96], [0, 0, .026]], [/^hips$/, [1.19, 1.13, 1.04], [0, 0, .016]],
  [/^arm/, [.92, V2.UPPER / .225, .95]], [/^fore/, [.88, V2.FORE / .215, .9]], [/^(hand|fing)/, [.89, .94, .91]],
  [/^leg/, [1.05, V2.THIGH / .375, 1.14], [0, 0, .01]], [/^shin/, [.95, V2.SHIN / .375, 1.06]], [/^sk\d/, [1.1, 1.04, 1.08]], [/^skb\d/, [1.05, 1.08, 1.05]], [/^c[abc]\d/, [.92, 1.02, .98]],
];
const fit = (list: typeof FIT) => SUIT_BONES.map(b => { const f = list.find(x => x[0].test(b.name)); return new THREE.Matrix4().makeScale(...(f?.[1] ?? [1, 1, 1] as V3)).setPosition(...(f?.[2] ?? [0, 0, 0] as V3)); });
export const SUIT_FIT = fit(FIT);
const suitInv = (a: THREE.Matrix4[]) => SUIT_BONES.map((b, i) => a[i].clone().multiply(b.m.clone().invert()));
/** 校准后肩更宽、少年肩领更高：甲的胸背跟着放宽抬高，领口才不会露出一截脖子 */
const suitOf = (chest: typeof FIT[number]) => { const a = fit([chest, ...FIT2]); return { fit: a, inv: suitInv(a) }; };
const SUITS = {
  old: { fit: SUIT_FIT, inv: suitInv(SUIT_FIT) }, v2: suitOf(FIT2[3]),
  f: suitOf([/^chest$/, [.95, 1, .98], [0, .002, .017]]), m: suitOf([/^chest$/, [1, 1.13, 1.01], [0, .003, .017]]),
};

export class Skel {
  bones: THREE.Bone[]; map = new Map<string, THREE.Bone>(); /** 身体绑定 */ skeleton: THREE.Skeleton; /** 护甲绑定：同一批骨头 */ suit: THREE.Skeleton; /** 建模头比旧头大一圈：护甲的头部件随之放大(头骨局部坐标) */ big: THREE.Matrix4 | null = null; root: THREE.Bone;
  readonly dims: Dims;
  readonly fit: THREE.Matrix4[];
  readonly defs: BoneDef[];
  constructor(/** v2=导出时的原始比例；f/m=按设计图校准后的少女、少年 */ version: 'old' | 'v2' | 'f' | 'm' = 'old') {
    const v2 = version !== 'old', fig = version === 'f' || version === 'm' ? version : null, defs = this.defs = fig ? FIG_BONES[fig] : v2 ? V2_BONES : HUMAN_BONES;
    this.dims = fig ? FIG[fig] : v2 ? V2 : OLD; this.fit = SUITS[version].fit;
    this.bones = defs.map(b => { const n = new THREE.Bone(); n.name = b.name; n.position.setFromMatrixPosition(b.m); if (b.parent >= 0) n.position.sub(p0.setFromMatrixPosition(defs[b.parent].m)); this.map.set(b.name, n); return n; });
    defs.forEach((b, i) => { if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]); }); this.root = this.bones[0]; this.b('head').scale.setScalar(this.dims.HEAD_K); this.skeleton = new THREE.Skeleton(this.bones, defs.map(b => b.m.clone().invert())); this.suit = new THREE.Skeleton(this.bones, SUITS[version].inv.map(m => m.clone()));
  }
  b(n: string) { const b = this.map.get(n); if (!b) throw new Error('bone ' + n); return b; }
}
