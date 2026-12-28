// 探图用的门和锁（初稿：尺寸、原点、会动的节点都定了，样子等正式模型来换，只换这里的几何，用的地方不用动）。
//   doorLeaf  包铁木门 1.9×1.12×0.16   原点在合页那条竖边的地脚，门板往 +X 长，厚度居中；转 rotation.y 开门
//   grille    铁闸，宽度随门洞          原点底部中心，沿 X 平移缩进墙里
//   padlock   大挂锁 0.52×0.74×0.34     原点在锁身中心，正面 +Z；userData.bow 是锁梁，y 往上抬 0.14 就是开了
//   spareKey  挂在墙上的备用钥匙        原点在墙面，正面 +Z；userData.key 是钥匙本身，能单独晃
//   dial      钻机的进度圈              userData.set(k) 亮到第几格
// 全是玩具材质，进场收进合批，不多花绘制次数，所以必须在插件的 build() 里造好。
import * as THREE from 'three';
import { box, cyl, sphere, torus, tube } from './kit.js';
import { piece, PI, INK, CREAM, RED, GOLD, STEEL, STEEL2, BRASS } from './furnKit.js';

const WOOD = '#8a4e2c', WOOD2 = '#a4632f', IRON = '#4f686e', IRON2 = '#38484d';

/** 包铁木门：五块竖板、上下两道铁箍、门把。w 门宽 */
export function doorLeafGeo(k, w = 1.9) {
  const H = 1.12, n = 5, p = (w - 0.12) / n; for (let i = 0; i < n; i++) k.add(box(p - 0.014, H - 0.1, 0.11, 0.016), i % 2 ? WOOD2 : WOOD, 'wood', { x: 0.06 + p * (i + 0.5), y: H / 2 });
  for (const x of [0.035, w - 0.035]) k.add(box(0.07, H, 0.15, 0.02), IRON, 'paint', { x, y: H / 2 }); for (const y of [0.05, H - 0.035]) k.add(box(w, y > 0.5 ? 0.07 : 0.1, 0.16, 0.02), IRON, 'paint', { x: w / 2, y });
  for (const y of [0.3, 0.82]) for (const s of [1, -1]) { k.add(box(w * 0.78, 0.1, 0.03, 0.008), IRON2, 'metal', { x: w * 0.42, y, z: 0.066 * s }); for (let i = 0; i < 4; i++) k.add(sphere(0.026, 6, 4), STEEL2, 'metal', { x: 0.14 + i * w * 0.2, y, z: 0.082 * s, sz: 0.6, ao: 0 }); }
  for (const s of [1, -1]) { k.add(torus(0.075, 0.018, 6, 14), BRASS, 'brass', { x: w - 0.24, y: 0.56, z: 0.1 * s }); k.add(cyl(0.05, 0.05, 0.03, 12, 0.006), BRASS, 'brass', { x: w - 0.24, y: 0.62, z: 0.07 * s, rx: PI / 2 }); }
}
export const doorLeaf = (w = 1.9) => piece('room_leaf' + w, (k) => doorLeafGeo(k, w));

/** 铁闸的一扇：竖条、两道横梁、顶上一排铜头，一头带一块黄黑条的铁靴 */
export function grilleGeo(k, w = 2) {
  const H = 1.12, n = Math.max(3, Math.round(w / 0.26)); for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n; k.add(cyl(0.034, 0.034, H - 0.12, 8, 0.004), STEEL, 'metal', { x, y: H / 2 }); k.add(sphere(0.052, 7, 5), BRASS, 'brass', { x, y: H - 0.01 }); }
  for (const y of [0.09, 0.56, 0.98]) k.add(box(w, 0.08, 0.1, 0.016), '#6f858b', 'metal', { y }); for (const s of [1, -1]) k.add(box(0.09, H, 0.14, 0.02), IRON, 'paint', { x: (w / 2 - 0.045) * s, y: H / 2 });
  for (let i = 0; i < Math.round(w / 0.22); i++) k.add(box(0.11, 0.075, 0.108, 0), i % 2 ? INK : GOLD, 'satin', { x: -w / 2 + 0.11 + i * 0.22, y: 0.09, ao: 0 });
}
export const grille = (w = 2) => piece('room_grille' + w.toFixed(2), (k) => grilleGeo(k, w));

/** 大挂锁：锁身两面都有锁眼，从哪边看都认得出 */
export function padlockGeo(k) {
  k.add(box(0.52, 0.42, 0.34, 0.07), GOLD, 'paint'); k.add(box(0.54, 0.09, 0.36, 0.03), BRASS, 'brass', { y: -0.13 }); k.add(box(0.54, 0.05, 0.36, 0.02), BRASS, 'brass', { y: 0.16 });
  for (const s of [1, -1]) { k.add(cyl(0.1, 0.1, 0.03, 16, 0.01), IRON2, 'metal', { y: 0.03, z: 0.175 * s, rx: PI / 2 }); k.add(cyl(0.034, 0.034, 0.02, 10, 0), INK, 'matte', { y: 0.05, z: 0.192 * s, rx: PI / 2, ao: 0 }); k.add(box(0.03, 0.09, 0.02, 0), INK, 'matte', { y: 0.01, z: 0.192 * s, ao: 0 }); for (const x of [-0.19, 0.19]) k.add(sphere(0.025, 6, 4), CREAM, 'gloss', { x, y: 0.09, z: 0.17 * s, sz: 0.6, ao: 0 }); }
}
export function bowGeo(k) { k.add(tube([[-0.15, -0.02, 0], [-0.15, 0.16, 0], [-0.1, 0.28, 0], [0, 0.33, 0], [0.1, 0.28, 0], [0.15, 0.16, 0], [0.15, -0.02, 0]], 0.048, 14, 8), STEEL2, 'chrome'); }
export function padlock() { const g = piece('room_lock', padlockGeo), bow = piece('room_bow', bowGeo); bow.position.y = 0.2; g.add(bow); g.userData.bow = bow; return g; }

/** 备用钥匙：小木牌、钩子，上面挂一把大铜钥匙和一块红签 */
export function keyboardGeo(k) { k.add(box(0.4, 0.5, 0.04, 0.02), WOOD, 'polished', { z: 0.02 }); k.add(box(0.44, 0.06, 0.055, 0.015), BRASS, 'brass', { y: 0.25, z: 0.025 }); k.add(cyl(0.02, 0.02, 0.1, 7, 0), BRASS, 'brass', { y: 0.14, z: 0.08, rx: PI / 2 }); }
export function keyGeo(k) { // 原点在钥匙圈中心，钥匙往下垂
  k.add(torus(0.1, 0.032, 8, 18), GOLD, 'gold'); k.add(cyl(0.032, 0.032, 0.34, 10, 0.004), GOLD, 'gold', { y: -0.27 }); k.add(cyl(0.05, 0.05, 0.035, 10, 0.006), GOLD, 'gold', { y: -0.13 }); for (const [y, w] of [[-0.42, 0.13], [-0.34, 0.1]]) k.add(box(w, 0.05, 0.045, 0.008), GOLD, 'gold', { x: w / 2, y });
  k.add(box(0.11, 0.15, 0.016, 0.004), RED, 'satin', { x: -0.11, y: -0.16, z: 0.02, rz: 0.35 }); k.add(box(0.06, 0.02, 0.02, 0), CREAM, 'matte', { x: -0.115, y: -0.17, z: 0.024, rz: 0.35, ao: 0 });
}
export function spareKey() { const g = piece('room_keyboard', keyboardGeo), key = piece('room_key', keyGeo); key.position.set(0, 0.12, 0.13); g.add(key); g.userData.key = key; return g; }

/** 进度圈：十二格小灯，面朝镜头斜着摆，钻到几成亮几格 */
export function dialGeo(k) { k.add(box(0.13, 0.055, 0.03, 0.008), '#ffb03a', 'hot'); }
export function dialBackGeo(k) { k.add(torus(0.47, 0.035, 6, 28), INK, 'satin'); }
export function dial(n = 12, r = 0.47) {
  const g = new THREE.Group(), list = []; g.add(piece('room_dialback', dialBackGeo));
  for (let i = 0; i < n; i++) { const a = PI / 2 - (i / n) * PI * 2, q = piece('room_dial', dialGeo); q.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.03); q.rotation.z = a - PI / 2; q.visible = false; g.add(q); list.push(q); }
  g.rotation.x = -0.85; g.userData.set = (t) => { for (let i = 0; i < n; i++) list[i].visible = i < Math.ceil(t * n - 1e-6); }; return g;
}
