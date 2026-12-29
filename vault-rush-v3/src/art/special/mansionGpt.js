// 豪宅的定稿模型（GPT 照图建的）怎么摆到初稿的位置上：床、套娃柜、里头的五件、五样家具。
// mansion.js 每拼一件先问这里一声：放好了返回 true，没有那个模型文件返回 false，接着画初稿。尺寸、挂点、转轴都和初稿对齐，用的人不用管是哪一版。
import * as THREE from 'three';
import { geoOf, into } from '../gpt/index.js';
import { lathe, sphere } from '../kit.js';
import { fine, moved, only, tint } from '../retint.js';
import { split } from '../soften.js';

const PI = Math.PI, BEDS = 'mansion_bed', NEST = 'mansion_nest', LOOTS = 'mansion_treasures';
/** 暗一档的同色 */
const dim = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

// ---------------------------------------------------------------- 家具：[模型, 哪一块, 在原点的什么地方, 要不要磨圆]。方柜子磨了会鼓成枕头，把门把手和火盖住，只有木桶要磨
// 图上的木头偏大红大橙，搬进来和护墙板、地板不是一家：换成这栋楼的红木、橡木，金也用全场那一种
const AU = '#ffc23a', MAH = '#7d2a1c', OAK = '#98592f', HOUSE = [['#ae2c12', MAH, 'polished'], ['#ad300c', MAH, 'polished'], ['#dd8c2f', OAK, 'wood'], ['#efac13', AU, 'gold'], ['#dfa01e', AU, 'gold']];
const FURN = { wardrobe: [['mansion_wall', 'wardrobe']], fireplace: [['mansion_wall', 'fireplace'], ['mansion_wall', 'embers', [0, 0.22, 0.07]]], dining: [['mansion_dining', 'body']], winerack: [['mansion_cellar', 'rack']], barrel: [['mansion_cellar', 'barrel', , true]] };
export function furn(k, id) { const L = FURN[id]; if (!L || !geoOf(L[0][0], L[0][1])) return false; for (const [m, n, [x, y, z] = [0, 0, 0], round] of L) { const g = geoOf(m, n); into(k, null, { geo: tint(round ? fine(g) : g, HOUSE), x, y, z }); } return true; }

// ---------------------------------------------------------------- 大床
// 图上那只小凳算在外框里，所以床自己偏在 −X 那边 12 厘米；床也窄了一圈。挪回正中、拉宽到 2.4，和地图上占的那块地一样
const WIDE = { x: 0.134, sx: 1.12 };
const SHEET = [['#be1614', '#8a2318', 'polished'], ['#9b1807', '#6d1c14', 'polished'], ['#c82019', '#8a2318', 'polished'], ['#f1a111', AU, 'gold'], ['#e99510', '#ffb92e', 'gold'], ['#f6ac18', AU, 'gold'], ['#f8d6a8', '#fff4e0', 'fabric'], ['#405b35', '#17503a', 'velvet'], ['#f23425', '#b3202c', 'velvet']];
/** 床头贴寻物启事的那块白板 [x, y, z] */
export const BOARD = [0, 1.47, -0.93];
export const hasBed = () => !!geoOf(BEDS);
/** 一壳一壳认出来：框是 [x0, x1, y0, y1] */
const which = (b) => { const w = b[1] - b[0], h = b[3]; return h > 1.8 && h < 1.95 ? 'post' : h > 1.95 ? 'ingot' : w > 1.8 && h > 1.6 ? 'head' : b[2] > 1.3 ? 'board' : h > 1.25 ? 'pillow' : w > 1.9 && h > 1 ? 'throw' : w > 1.7 && h > 0.9 ? 'sheet' : 'rest'; };
/**
 * 图上的褥子、枕头比初稿高一截，照原样他的头和肚子会陷进去：压回初稿的高度。搭在床尾的红毯跟着被子一起起伏，归 quilt。
 * low：豪宅里床头朝着镜头，板子压到 1.1 米、顶上那只大元宝不要，不然挡住他的脸。街上那张是全的
 */
export function bed(k, low) {
  const raw = geoOf(BEDS); if (!raw) return false; const m = split(raw, which), put = (n, round, fn) => { let g = tint(m.get(n), SHEET); if (fn) g = moved(g, fn); into(k, null, { geo: round ? fine(g, 0.004) : g, ...WIDE }); };
  for (const up of [true, false]) into(k, null, { geo: fine(only(tint(m.get('post'), SHEET), (_c, _s, p) => p[1] > 1.585 === up), 0.004, up ? 180 : 50), ...WIDE }); // 柱顶的金球整只磨圆，柱身的棱留着
  put('rest'); put('sheet', false, (p) => { p.y = 0.35 + (p.y - 0.35) * 0.64; }); put('pillow', true, (p) => { p.y -= 0.28; }); put('head', false, (p) => { p.z = Math.max(p.z, -1.32); if (p.y < 0.5) p.y = 0.12; else if (low && p.y > 0.6) p.y = 0.6 + (p.y - 0.6) * 0.42; });
  if (!low) { put('ingot', true); put('board'); } return true;
}
/** 被子和床尾的红毯：原点在 BED.quilt。压扁，中间拱起来盖得住肚子 */
export function quilt(k) {
  const g = geoOf(BEDS, 'quilt'); if (!g) return false; const puff = (y0, z0) => (p) => { p.y -= y0; p.z -= z0; const u = (p.x + 0.12) / 1.02, v = (p.z + 0.4) / 1.02; p.y = p.y * 0.62 + (p.y > 0 ? 0.31 * Math.min(1, p.y / 0.3) * Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v) : 0); };
  into(k, null, { geo: fine(moved(tint(g, SHEET), puff(0, 0)), 0.002), ...WIDE }); into(k, null, { geo: moved(tint(split(geoOf(BEDS), which).get('throw'), SHEET), puff(0.7, 0.3)), ...WIDE }); return true;
}

// ---------------------------------------------------------------- 套娃柜
/** 锁盘的正中（图上的零件原点偏在盘子上半边，要挪到盘心才转得圆） */
export const DIAL = { at: [0, 0.665, 0.66], off: 0.135 };
export const hasNest = () => !!geoOf(NEST, 'dial');
const PAINT = '#11542c', TRIM = ['#f4b616', '#fbc832'], STEEL = [['#c9bdb0', '#d9e0e2', 'chrome'], ['#796f65', '#8d959a', 'metal']];
/** 半壳：漆色一层一种，最里头那层纯金配象牙白的花边。模型的原点就在转轴上。里面刷同一种漆的暗色，后颈那里图上缺一块，垫一层里子 */
export function shell(k, side, col, gold) {
  const g = geoOf(NEST, side > 0 ? 'shellR' : 'shellL'); if (!g) return false; const dark = dim(col, gold ? 0.5 : 0.62);
  into(k, null, { geo: tint(fine(g), [...(gold ? TRIM.map((c) => [c, '#fff0c4', 'gold']) : []), [PAINT, col, gold ? 'gold' : 'paint'], ['#796f65', dark, 'satin'], STEEL[0]]) });
  k.add(lathe([[0.02, 1.62], [0.3, 1.52], [0.4, 1.26], [0.38, 1.06]], 6, 0, { arc: PI }), dark, 'satin', { x: -side * 0.45, z: 0.3, ry: side > 0 ? 0 : PI }); return true;
}
export const dial = (k) => { const g = geoOf(NEST, 'dial'); if (!g) return false; into(k, null, { geo: tint(fine(g, 0.003), STEEL), y: DIAL.off }); k.add(sphere(0.042, 8, 6), '#a3202c', 'gloss', { y: 0.235, z: 0.035, ao: 0 }); return true; }; // 一只握把点上红漆：转没转、转了多少全看它

/** 套娃里的第 n 件。头两件图上没画，一直用初稿 */
export const nest = (k, n) => { const g = geoOf(LOOTS, 'nest' + n); return !!g && into(k, null, { geo: fine(g, 0.002) }); };
