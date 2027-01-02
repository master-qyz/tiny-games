// 各家的船，全用模型。你脚下那条新船是现成的，不在这儿。
import * as THREE from 'three';
import { glb, type Glb } from '../who/glb';
import { group, hide, lidMesh, type Item } from './bits';
import { sag } from './food';

/** 船舱的封口，从船头到船尾一站一站：z、半宽、多高。都比船舷缩进去一点、低一指，从外头看不见 */
type Rim = readonly (readonly [z: number, half: number, y: number])[];
function cork(r: Rim): THREE.BufferGeometry { const P: number[] = [], I: number[] = []; r.forEach(([z, b, y], i) => { P.push(-b, y, z, b, y, z); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); q.setIndex(I); return q; }
const boat = (g: Glb, len: number, beam: number, rim?: Rim): Item => { const lid = rim && lidMesh(cork(rim)); return { o: lid ? group(g.root, lid) : group(g.root), lid, len, beam }; };

/** 老爸的旧木船：三道座板，船头一小块平板，尾上一台灰马达带舵柄 */
export const oldboat = (): Item => boat(glb('oldboat'), 4.2, 1.6, [[-1.95, 0.08, 0.46], [-1.5, 0.36, 0.44], [-1.1, 0.53, 0.42], [-0.7, 0.65, 0.4], [-0.3, 0.71, 0.39], [0.3, 0.74, 0.39], [0.9, 0.72, 0.39], [1.5, 0.67, 0.39], [1.98, 0.6, 0.4]]);

/** 收鱼船。模型敞着的是左舷，戏里买卖都在右舷，所以整条掉个头：柱子和秤在 +z 那头，架子在 -z 那头，都冲着右舷。秤盘是另一样东西，这儿的收掉；秤盘往下坠，秤杆跟着弯 */
export function fishboat(): Item { const g = glb('fishboat'), it = boat(g, 6.5, 2.3); let arm: THREE.Object3D | null = null, rest = 0; g.root.rotation.y = Math.PI; void g.ready.then(() => { hide(g, 'Pan'); arm = g.node('Beam'); rest = arm?.rotation.x ?? 0; }); it.set = () => { if (arm) arm.rotation.x = rest + sag.k * 0.24; }; return it; }

/** 学生坐的大船，也是将来要买的那条 */
export function bigboat(): Item { const g = glb('bigboat'), it = boat(g, 8.2, 2.4, [[-3.9, 0.28, 1.08], [-3.5, 0.6, 0.95], [-3.1, 0.8, 0.84], [-2.7, 0.94, 0.77], [-2.1, 1.05, 0.7], [-1.1, 1.12, 0.68], [0.9, 1.13, 0.68], [2.1, 1.1, 0.68], [3.35, 1.02, 0.68]]); let flag: THREE.Object3D | null = null, rest = 0; void g.ready.then(() => { flag = g.node('Flag'); rest = flag?.rotation.y ?? 0; }); it.set = (_, f) => { if (flag) flag.rotation.y = rest + Math.sin(f.t * 2.1) * 0.22 + Math.sin(f.t * 5.3) * 0.07; }; return it; }

/** 妮可的快船：屁股后头那台大红马达，跟架子上卖的是同一种 */
export const speedboat = (): Item => boat(glb('speedboat'), 4.8, 1.9, [[-2.3, 0.14, 0.68], [-1.9, 0.47, 0.58], [-1.5, 0.67, 0.52], [-1.1, 0.8, 0.48], [-0.5, 0.88, 0.44], [0.7, 0.89, 0.43], [1.6, 0.85, 0.43]]);

/** 老爸的筏子 */
export const raft = (): Item => boat(glb('raft'), 2.4, 2.4);

/** 阿潮的渡船：十三米，船头一只缆桩，当中布篷底下十二个座，驾驶室在船尾。甲板高出水面 0.7，浪漫不上来，不用封口 */
export const canoe = (): Item => boat(glb('ferry'), 13, 5);
