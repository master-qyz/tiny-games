// 董事长和老管家的定稿（folk_chairman；folk_butler_foreman 里管家那半，工头归印钞厂）怎么穿到 mansionFolk.js 那副骨头上。
// 胳膊、腿、手还是初稿那套（要弯），换上去的是头、上衣、眼罩、拖鞋、烛台。没有模型文件的都返回 false，mansionFolk.js 接着画初稿。
import { B, wTorso } from '../characterKit.js';
import { capsule } from '../kit.js';
import { geoOf, into } from '../gpt/index.js';
import { split } from '../soften.js';
import { fine, moved, ready, tint } from '../retint.js';

const BOSS = 'folk_chairman', DUO = 'folk_butler_foreman', AU = '#ffc23a', SNOW = '#fdfaf2';
export const hasBoss = () => ready(BOSS, 'head'), hasButler = () => ready(DUO, 'head1');
const clip = (t) => Math.max(0, Math.min(1, t));

// ---------------------------------------------------------------- 董事长
/** 皮肤：图上偏橘红，夜里的暖灯一照像喝醉了，压回一个粉；手和脚丫也用它 */
export const SKIN = '#f4a98a', PJ = '#1f6b4c';
const BOSSY = [['#f99379', SKIN, 'vinyl'], ['#fa7964', '#ee7a66', 'vinyl'], ['#ffdaac', SNOW, 'fur'], ['#d92626', '#c8303c', 'knit'], ['#34553e', PJ, 'satin'], ['#eda224', AU, 'gold'], ['#496849', '#6a2a86', 'satin'], ['#542a18', '#2a1d1a', 'satin'], ['#f99379', '#f09c80', 'vinyl', 0.985]], COAT = [['#496849', '#17503a', 'satin'], ...BOSSY];
/** 头：[挪 x, y, z]，图上绒球把整个人挤偏了，挪回正中；眼罩绕着 HEAD.ball（脸这颗球的球心，相对头骨）转；嘴在哪；躺平了鼻尖有多高（鼻涕泡从那儿冒） */
export const HEAD = { ball: [0, 0.205, 0], mouth: [0, 0.078, 0.315], nose: 1.27 };
const HX = 0.037;
export function boss(k) {
  const g = geoOf(BOSS, 'head'), e = geoOf(BOSS, 'eyes'), t = geoOf(BOSS, 'torso'); if (!g || !e || !t) return false;
  // 帽尖和绒球归会晃的那根骨头，越往外越跟着晃
  const cap = (x, y) => { const w = clip((x - 0.26) / 0.14) * (y > 1.14 ? 1 : 0.9); return [[B.ear, w], [B.head, 1 - w]]; }, H = split(tint(g, BOSSY), (b) => (b[3] > 0.6 || b[2] < -0.09 ? 'cap' : 'face')), E = split(tint(e, BOSSY), (b) => (b[3] > 0 ? 'brow' : 'eye'));
  into(k, null, { geo: fine(H.get('face'), 0.004), x: HX, y: 1.07, bone: B.head }); into(k, null, { geo: fine(H.get('cap'), 0.006), x: HX, y: 1.07, bone: cap });
  into(k, null, { geo: fine(E.get('brow'), 0.003), x: HX, y: 1.37, z: 0.2, bone: B.head }); into(k, null, { geo: E.get('eye'), x: HX, y: 1.37, z: 0.2, bone: B.eyes });
  // 上衣：袖窿那两圈不要（胳膊是另外的），收窄到胳膊挂得住；肚子照样顶在前头
  const T = split(tint(t, COAT), (b) => (b[0] > 0.2 || b[1] < -0.25 ? null : b[3] - b[2] > 0.4 ? 'body' : 'bits')), o = { x: 0.012, y: 0.845, z: 0, sx: 0.8, sz: 0.92, sy: 1.02, bone: wTorso }; into(k, null, { geo: fine(T.get('body'), 0.006), ...o }); into(k, null, { geo: T.get('bits'), ...o, z: 0.012 }); return true;
}
/** 眼罩：图上是推在脑门上的样子，这里先转回“绕球心转 0”，原点挪到球心；推上去 −0.52、拉下来 +0.04，都由 mansionFolk 转 */
export function mask(k) { const g = geoOf(BOSS, 'mask'); if (!g) return false; return into(k, null, { geo: fine(moved(tint(g, BOSSY), (p) => { p.x += HX; p.y += 1.55 - 1.07 - HEAD.ball[1]; p.z += 0.24; const s = Math.sin(0.52), c = Math.cos(0.52), y = p.y; p.y = y * c - p.z * s; p.z = y * s + p.z * c; }), 0.003) }); }
/** 兔子拖鞋，原点在脚底。图上一只有四十厘米宽，缩到脚那么大。右脚那只飞出去也是它 */
export function slipper(k, side) { const g = geoOf(BOSS, side > 0 ? 'slipperL' : 'slipperR'); return !!g && into(k, null, { geo: fine(tint(g, BOSSY), 0.004), x: (0.018 - 0.09 * 0.68) * side, z: 0.165, s: 0.68 }); }

// ---------------------------------------------------------------- 老管家
export const PALE = '#ecc09a';
const OLD = [['#e98745', PALE, 'vinyl'], ['#ffe1b6', SNOW, 'fur'], ['#67361f', '#8a5a40', 'satin'], ['#402332', '#23202b', 'cloth'], ['#59302e', '#2f2a3a', 'cloth'], ['#75413a', '#3a3346', 'cloth'], ['#eea318', AU, 'gold'], ['#ffcb54', '#ffd070', 'glow'], ['#eea468', '#eab48c', 'vinyl', 0.96]];
export function butler(k) {
  const g = geoOf(DUO, 'head1'); if (!g) return false; const H = split(tint(g, OLD), (b) => (b[2] > 0.3 && b[3] < 0.4 && b[1] - b[0] < 0.17 ? 'eye' : 'rest')), o = { x: 0.03, y: 1.16, s: 0.84 };
  into(k, null, { geo: fine(H.get('rest'), 0.004), ...o, bone: B.head }); into(k, null, { geo: H.get('eye'), ...o, bone: B.eyes }); return true;
}
/** 三头烛台：原点在握着的那一截 */
export const candle = (k) => { const g = geoOf(DUO, 'hand1'); return !!g && into(k, null, { geo: fine(tint(g, OLD), 0.002), x: -0.155, y: 0.13, z: -0.395 }); };
export const neck = (k, col, r = 0.08) => k.add(capsule(r, 0.1, 3, 10), col, 'vinyl', { y: 1.07, bone: B.chest, ao: 0 });
