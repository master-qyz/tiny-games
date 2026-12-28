// 钞砖和花票：印钞厂吐出来的货。八捆新钱压成一块，扎两道纸带；花票是卡过纸以后印坏的，皱巴巴、灰绿色、油墨印歪了。
// 只画形状，不碰材质和实例池：地上的由 heist/mods/place/belt.js 建池，车厢里和背包里掉出来的走 art/loot.js 的 lootMesh。原点在底面正中，长边左右向。
import { box, cyl, deform, quad } from './kit.js';

export const BRICK = { w: 0.46, h: 0.18, d: 0.3 };
const GREEN = '#8ed79a', DEEP = '#4fa869', PAPER = '#e9f7dc', BAND = '#fff1cf', AU = '#ffc23a', INK = '#2f7d4c', H = -Math.PI / 2;

/** 一块钞砖：侧面看得出一沓沓的纸边，上面印着花纹，两道纸带一颗金封签 */
export function brick(k) {
  const { w, h, d } = BRICK; k.add(box(w, h, d, 0.014), GREEN, 'satin', { y: h / 2 }); for (let i = 1; i < 4; i++) k.add(box(w + 0.006, 0.01, d + 0.006, 0), DEEP, 'matte', { y: (h * i) / 4, ao: 0 });
  k.add(quad(w - 0.05, d - 0.05), PAPER, 'satin', { y: h + 0.002, rx: H, ao: 0 }); k.add(quad(w - 0.09, d - 0.09), DEEP, 'satin', { y: h + 0.004, rx: H, ao: 0 }); k.add(quad(w - 0.11, d - 0.11), GREEN, 'satin', { y: h + 0.006, rx: H, ao: 0 });
  for (const s of [1, -1]) k.add(box(0.05, h + 0.014, d + 0.014, 0), BAND, 'satin', { x: s * 0.12, y: h / 2, ao: 0.6 }); k.add(cyl(0.055, 0.055, 0.02, 10, 0), AU, 'gold', { y: h + 0.008, ao: 0 }); k.add(box(0.05, 0.01, 0.014, 0), INK, 'matte', { y: h + 0.021, ao: 0 });
}
/** 一块花票：边角翘着，带子断了一根，上头一滩印歪的紫墨 */
export function junk(k) {
  const { w, h, d } = BRICK, bump = (p) => { const a = Math.sin(p.x * 31 + p.z * 17) * 0.016, b = Math.cos(p.z * 37 - p.x * 23) * 0.014; p.y += (p.y > 0 ? 1 : 0.2) * (a + b) + Math.abs(p.x) * 0.07 * (p.y > 0 ? 1 : 0); p.x += b * 0.7; p.z += a * 0.7; };
  k.add(deform(box(w, h * 0.86, d, 0.02), bump), '#a3ad97', 'matte', { y: h * 0.45, ry: 0.05 }); k.add(deform(box(w * 1.02, 0.016, d * 1.04, 0), bump), '#77836f', 'matte', { y: h * 0.36, ry: -0.06, ao: 0 }); k.add(deform(box(w * 0.98, 0.016, d * 1.03, 0), bump), '#77836f', 'matte', { y: h * 0.62, ry: 0.09, ao: 0 });
  k.add(box(0.05, h + 0.03, d + 0.02, 0), '#e6dcc0', 'matte', { x: -0.11, y: h * 0.5, rz: 0.07, ry: 0.08 }); k.add(box(0.05, 0.012, 0.2, 0), '#e6dcc0', 'matte', { x: 0.17, y: h * 0.98, z: 0.12, ry: 0.7, rx: 0.3, ao: 0 });
  k.add(cyl(0.07, 0.07, 0.012, 9, 0), '#8d6bb8', 'gloss', { x: 0.06, y: h * 0.98, z: -0.02, sx: 1.35, rz: 0.06, ao: 0 }); k.add(cyl(0.028, 0.028, 0.012, 7, 0), '#8d6bb8', 'gloss', { x: 0.17, y: h * 1.04, z: -0.09, ao: 0 });
}
