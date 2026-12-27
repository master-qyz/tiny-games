/** 人体骨架（绑定姿势：直立、双臂自然下垂、面朝 +z；角色左侧 = +x）。总高约 1.72、约 5.7 头身；身体网格直接绑定，护甲经 suit 贴合 */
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
const [SX, SY, SZ] = SHOULDER, EY = SY - UPPER, WY = EY - FORE, KY = HIP[1] - THIGH;
const ROWS: Row[] = [
  ['root', null, 0, 0, 0], ['hips', 'root', 0, HIPS_Y, 0], ['spine', 'hips', 0, SPINE_Y, 0], ['chest', 'spine', 0, CHEST_Y, 0], ['neck', 'chest', 0, NECK_Y, -0.02], ['head', 'neck', 0, HEAD_Y, -0.012],
  ...both('arm', 'chest', ...SHOULDER, false), ...both('fore', 'arm', SX, EY, SZ), ...both('hand', 'fore', SX, WY, SZ), ...both('fing', 'hand', SX, WY - 0.074, SZ + 0.004), ...both('sleeve', 'fore', SX, EY - 0.1, SZ - 0.03),
  ...both('leg', 'hips', ...HIP, false), ...both('shin', 'leg', HIP[0], KY, 0), ...both('foot', 'shin', HIP[0], 0.08, -0.01),
  ...SKIRT.flatMap((a, i): Row[] => { const x = Math.sin(a), z = Math.cos(a); return [['sk' + i, 'hips', x * 0.115, SKIRT_Y[0], z * 0.095], ['skb' + i, 'sk' + i, x * 0.19, SKIRT_Y[1], z * 0.17]]; }),
  ...CAPE_X.flatMap((x, i): Row[] => [['ca' + i, 'chest', x, CAPE_Y[0], -0.11], ['cb' + i, 'ca' + i, x * 1.35, CAPE_Y[1], -0.16], ['cc' + i, 'cb' + i, x * 1.6, CAPE_Y[2], -0.2]]),
  ['ha0', 'head', 0, 1.625, -0.15], ['ha1', 'ha0', 0, 1.47, -0.2], ['ha2', 'ha1', 0, 1.29, -0.21], ['hlL', 'head', 0.1, 1.54, 0.045], ['hlR', 'head', -0.1, 1.54, 0.045], ['rbL', 'head', 0.03, 1.655, -0.12], ['rbR', 'head', -0.03, 1.655, -0.12],
  ['sash0', 'hips', 0.07, 1.02, 0.1], ['sash1', 'sash0', 0.08, 0.82, 0.13],
];
const order = new Map(ROWS.map((r, i) => [r[0], i])), p0 = new THREE.Vector3();
export const HUMAN_BONES: BoneDef[] = ROWS.map(r => ({ name: r[0], parent: r[1] === null ? -1 : order.get(r[1])!, m: new THREE.Matrix4().makeTranslation(r[2], r[3], r[4]) }));
export const boneAt = (n: string): V3 => { const r = ROWS[order.get(n)!]; return [r[2], r[3], r[4]]; };

/** 旧身材 -> 新身材：每根骨头的贴合缩放与平移（骨骼局部坐标）。肢体按长度比拉伸，躯干按肩宽/腰围，头按新头围收小 */
const FIT: [RegExp, V3, V3?][] = [
  [/^head$/, [0.715, 0.78, 0.73], [0, 0, -0.008]], [/^(ha|hl|rb)/, [0.8, 0.95, 0.8]], [/^neck$/, [0.92, 1, 0.92]], [/^chest$/, [1.04, 0.9, 1.06]], [/^spine$/, [1.03, 0.97, 1.04]], [/^hips$/, [1.1, 1.18, 1.1], [0, 0.01, 0]],
  [/^arm/, [1.04, UPPER / 0.225, 1.04]], [/^fore/, [0.98, FORE / 0.215, 0.98]], [/^(hand|fing)/, [0.95, 1, 0.95]], [/^leg/, [1.04, THIGH / 0.375, 1.04]], [/^shin/, [1, SHIN / 0.375, 1]], [/^sk\d/, [1.06, 1.05, 1.06]], [/^skb\d/, [1.05, 1.08, 1.05]], [/^c[abc]\d/, [1, 1.02, 1]],
];
/** 护甲附加骨(肩甲座、兽首)挂到人骨下时用同一套贴合 */
export const SUIT_FIT = SUIT_BONES.map(b => { const f = FIT.find(x => x[0].test(b.name)); return new THREE.Matrix4().makeScale(...(f?.[1] ?? [1, 1, 1] as V3)).setPosition(...(f?.[2] ?? [0, 0, 0] as V3)); });
const SUIT_INV = SUIT_BONES.map((b, i) => SUIT_FIT[i].clone().multiply(b.m.clone().invert()));

export class Skel {
  bones: THREE.Bone[]; map = new Map<string, THREE.Bone>(); /** 身体绑定 */ skeleton: THREE.Skeleton; /** 护甲绑定：同一批骨头 */ suit: THREE.Skeleton; /** 建模头比旧头大一圈：护甲的头部件随之放大(头骨局部坐标) */ big: THREE.Matrix4 | null = null; root: THREE.Bone;
  constructor() {
    this.bones = HUMAN_BONES.map(b => { const n = new THREE.Bone(); n.name = b.name; n.position.setFromMatrixPosition(b.m); if (b.parent >= 0) n.position.sub(p0.setFromMatrixPosition(HUMAN_BONES[b.parent].m)); this.map.set(b.name, n); return n; });
    HUMAN_BONES.forEach((b, i) => { if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]); }); this.root = this.bones[0]; this.skeleton = new THREE.Skeleton(this.bones, HUMAN_BONES.map(b => b.m.clone().invert())); this.suit = new THREE.Skeleton(this.bones, SUIT_INV.map(m => m.clone()));
  }
  b(n: string) { const b = this.map.get(n); if (!b) throw new Error('bone ' + n); return b; }
}
