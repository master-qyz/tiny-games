/** 人体骨架（绑定姿势：直立、双臂自然下垂、面朝 +z；角色左侧 = +x）。身体网格与护甲网格共用 */
import * as THREE from 'three';
import type { BoneDef, V3 } from '../gear/mesh';

type Row = [name: string, parent: string | null, x: number, y: number, z: number];
const both = (n: string, p: string, x: number, y: number, z: number, side = true): Row[] => [[n + 'L', p + (side ? 'L' : ''), x, y, z], [n + 'R', p + (side ? 'R' : ''), -x, y, z]];
export const SHOULDER: V3 = [0.156, 1.258, -0.008], UPPER = 0.225, FORE = 0.215, HIP: V3 = [0.082, 0.83, 0], THIGH = 0.375, SHIN = 0.375;
/** 裙摆 8 片：角度(0=正前，逆时针到左侧) */
export const SKIRT = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8), SKIRT_Y = [0.93, 0.64, 0.36];
export const CAPE_X = [-0.13, 0, 0.13], CAPE_Y = [1.29, 0.98, 0.67];
const ROWS: Row[] = [
  ['root', null, 0, 0, 0], ['hips', 'root', 0, 0.86, 0], ['spine', 'hips', 0, 0.97, 0], ['chest', 'spine', 0, 1.1, 0], ['neck', 'chest', 0, 1.335, -0.012], ['head', 'neck', 0, 1.39, -0.005],
  ...both('arm', 'chest', ...SHOULDER, false), ...both('fore', 'arm', 0.156, 1.033, -0.008), ...both('hand', 'fore', 0.156, 0.818, -0.008), ...both('fing', 'hand', 0.156, 0.752, -0.002), ...both('sleeve', 'fore', 0.156, 0.9, -0.03),
  ...both('leg', 'hips', ...HIP, false), ...both('shin', 'leg', 0.082, 0.455, 0), ...both('foot', 'shin', 0.082, 0.08, -0.01),
  ...SKIRT.flatMap((a, i): Row[] => { const x = Math.sin(a), z = Math.cos(a); return [['sk' + i, 'hips', x * 0.115, SKIRT_Y[0], z * 0.095], ['skb' + i, 'sk' + i, x * 0.19, SKIRT_Y[1], z * 0.17]]; }),
  ...CAPE_X.flatMap((x, i): Row[] => [['ca' + i, 'chest', x, CAPE_Y[0], -0.1], ['cb' + i, 'ca' + i, x * 1.35, CAPE_Y[1], -0.15], ['cc' + i, 'cb' + i, x * 1.6, CAPE_Y[2], -0.19]]),
  ['ha0', 'head', 0, 1.62, -0.17], ['ha1', 'ha0', 0, 1.47, -0.22], ['ha2', 'ha1', 0, 1.3, -0.24], ['hlL', 'head', 0.145, 1.52, 0.05], ['hlR', 'head', -0.145, 1.52, 0.05], ['rbL', 'head', 0.05, 1.68, -0.16], ['rbR', 'head', -0.05, 1.68, -0.16],
  ['sash0', 'hips', 0.09, 0.93, 0.1], ['sash1', 'sash0', 0.1, 0.74, 0.13],
];
const order = new Map(ROWS.map((r, i) => [r[0], i]));
export const HUMAN_BONES: BoneDef[] = ROWS.map(r => ({ name: r[0], parent: r[1] === null ? -1 : order.get(r[1])!, m: new THREE.Matrix4().makeTranslation(r[2], r[3], r[4]) }));
/** 头部放大(幼态五头身) */
export const HEAD = 1.2;
export class Skel {
  bones: THREE.Bone[]; map = new Map<string, THREE.Bone>(); skeleton: THREE.Skeleton; root: THREE.Bone;
  constructor() {
    this.bones = HUMAN_BONES.map(b => { const n = new THREE.Bone(); n.name = b.name; n.position.setFromMatrixPosition(b.m); if (b.parent >= 0) n.position.sub(p0.setFromMatrixPosition(HUMAN_BONES[b.parent].m)); this.map.set(b.name, n); return n; });
    HUMAN_BONES.forEach((b, i) => { if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]); }); this.root = this.bones[0]; this.b('head').scale.setScalar(HEAD); this.b('head').position.y -= 0.03; this.skeleton = new THREE.Skeleton(this.bones, HUMAN_BONES.map(b => b.m.clone().invert()));
  }
  b(n: string) { const b = this.map.get(n); if (!b) throw new Error('bone ' + n); return b; }
}
const p0 = new THREE.Vector3();
