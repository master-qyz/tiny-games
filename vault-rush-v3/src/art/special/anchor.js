// 金锚滑滑梯：吞金港第一次得手送的，摆在广场。船长室那只纯金船锚，被小孩刷了半边红漆，斜靠着当滑梯；锚环上还挂着船上的汽笛。
//   GPT 定稿 port_anchor：body（滑道、梯子、绳子、底板）、anchor（锚）、horn（汽笛，单独一块好让它抖）。没装上时用这里的初稿，尺寸一样。
//   坐标：米，原点脚底正中，滑道朝 +Z，梯子在背后，汽笛朝 +X。
import * as THREE from 'three';
import { box, cachedGeo, cyl, lathe, torus, tube } from '../kit.js';
import { into } from '../gpt/index.js';
import { toyMat } from '../materials.js';

const PI = Math.PI, H = PI / 2, AU = '#f7b016', RED = '#e0301c', WOOD = '#bb5e1b', NO = { ao: 0 };
/** 几处要用到的点：顶上坐人的地方、滑到底、梯子脚、汽笛的轴 */
export const SLIDE = { top: [0, 1.6, -0.7], foot: [0, 0.1, 1.25], ladder: [0, 0, -1.25], horn: [0.9, 1.1, -0.6] };
/** 从顶上往下滑到第 k 成（0–1）人在哪：先平着蹭两下，再出溜下去 */
export const slideAt = (k) => { const [, y0, z0] = SLIDE.top, [, y1, z1] = SLIDE.foot, e = k * k * (1.6 - 0.6 * k); return [0, y0 + (y1 - y0) * (e * 0.8 + 0.2 * Math.sin(e * H)), z0 + (z1 - z0) * e]; };

const D = {
  body(k) {
    k.add(box(1.5, 0.1, 2.4, 0.03), WOOD, 'wood', { y: 0.05 }); const path = (x, up) => tube([0, 0.25, 0.5, 0.75, 1].map((q) => { const [, y, z] = slideAt(q); return [x, y + up, z]; }), 0.05, 12, 6);
    for (const s of [1, -1]) k.add(path(s * 0.34, 0.12), RED, 'paint', NO); for (let i = 0; i < 9; i++) { const [, y, z] = slideAt(i / 8), [, y2, z2] = slideAt(Math.min(1, i / 8 + 0.12)); k.add(box(0.66, 0.05, 0.36, 0.01), RED, 'paint', { y: y + 0.02, z, rx: Math.atan2(y - y2, Math.max(0.01, z2 - z)), ...NO }); }
    for (const s of [1, -1]) k.add(cyl(0.045, 0.045, 1.75, 7, 0), WOOD, 'wood', { x: s * 0.28, y: 0.9, z: -1.0, rx: 0.3 }); for (let i = 0; i < 5; i++) k.add(cyl(0.035, 0.035, 0.56, 7, 0), WOOD, 'wood', { y: 0.3 + i * 0.3, z: -1.17 + i * 0.09, rz: H, ...NO });
  },
  anchor(k) { k.at({ y: 0, z: -0.3, rx: -0.28 }, () => { k.add(torus(0.26, 0.08, 8, 18), AU, 'gold', { y: 2.15 }); k.add(cyl(0.12, 0.14, 1.7, 12, 0.02), AU, 'gold', { y: 1.15 }); k.add(cyl(0.09, 0.09, 1.3, 10, 0.02), AU, 'gold', { y: 1.72, rz: H }); k.add(torus(0.8, 0.15, 8, 20, PI), AU, 'gold', { y: 0.95, rz: PI }); for (const s of [1, -1]) k.add(cyl(0.28, 0.01, 0.46, 8, 0), RED, 'paint', { x: s * 0.82, y: 1.1 }); }); },
  horn(k) { k.add(lathe([[0.05, -0.3], [0.07, 0], [0.1, 0.2], [0.24, 0.42], [0.21, 0.42], [0, 0.2]], 14, 0), '#ed9719', 'brass', { rz: -H }); k.add(cyl(0.1, 0.1, 0.14, 12, 0.02), RED, 'paint', { x: -0.3, rz: H }); },
};
const NODE = { body: 'body', anchor: 'anchor', horn: 'horn' };
/** 倒一块进 Kit 或街上的合批。anchor 在自己的位置上，horn 以汽笛的轴为原点 */
export function anchorPart(k, part) { if (into(k, 'port_anchor', { node: NODE[part], ...(part === 'anchor' && { z: -0.3 }) })) return; D[part](k); }
export const anchorPartGeo = (part) => cachedGeo('deco_anchor_' + part, (k) => anchorPart(k, part));
/** 汽笛响的时候抖多大：t = 响了几秒 */
export const toot = (t) => (t < 0 || t > 1.5 ? 0 : Math.min(1, t * 9) * Math.min(1, (1.5 - t) * 2.6));

/** 一整件：root 摆哪都行，slide 是滑道顶上那个点（小孩坐这儿起步），horn() 响一声，tick(dt) 每帧叫 */
export function anchorProp() {
  const root = new THREE.Group(), put = (part, at = [0, 0, 0]) => { const m = new THREE.Mesh(anchorPartGeo(part), toyMat); m.castShadow = m.receiveShadow = true; m.name = part; m.position.set(...at); root.add(m); return m; }; put('body'); put('anchor'); const horn = put('horn', SLIDE.horn), slide = new THREE.Object3D(); slide.position.set(...SLIDE.top); slide.name = 'slide'; root.add(slide); root.name = 'anchorProp'; let t = 9;
  return { root, slide, horn() { t = 0; }, tick(dt) { t += dt; const k = toot(t); horn.scale.setScalar(1 + k * 0.12 + k * 0.05 * Math.sin(t * 70)); horn.rotation.z = Math.sin(t * 58) * 0.05 * k; } };
}
