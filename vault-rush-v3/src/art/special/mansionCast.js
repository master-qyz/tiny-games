// 豪宅能摘下来的几样东西。旧稿只在没有街坊配件时用。
import { geoOf, into } from '../gpt/index.js';
import { fine, moved, tint } from '../retint.js';

const BOSS = 'folk_chairman', DUO = 'folk_butler_foreman', AU = '#ffc23a', SNOW = '#fdfaf2';
const SKIN = '#f4a98a', PJ = '#1f6b4c', HX = .037, BALL = .205;
const BOSSY = [['#f99379', SKIN, 'vinyl'], ['#fa7964', '#ee7a66', 'vinyl'], ['#ffdaac', SNOW, 'fur'], ['#d92626', '#c8303c', 'knit'], ['#34553e', PJ, 'satin'], ['#eda224', AU, 'gold'], ['#496849', '#6a2a86', 'satin'], ['#542a18', '#2a1d1a', 'satin'], ['#f99379', '#f09c80', 'vinyl', 0.985]];
/** 眼罩：图上是推在脑门上的样子，这里先转回“绕球心转 0”，原点挪到球心；推上去 −0.52、拉下来 +0.04，都由 mansionFolk 转 */
export function mask(k) { const g = geoOf(BOSS, 'mask'); if (!g) return false; return into(k, null, { geo: fine(moved(tint(g, BOSSY), (p) => { p.x += HX; p.y += 1.55 - 1.07 - BALL; p.z += 0.24; const s = Math.sin(0.52), c = Math.cos(0.52), y = p.y; p.y = y * c - p.z * s; p.z = y * s + p.z * c; }), 0.003) }); }
/** 兔子拖鞋，原点在脚底。图上一只有四十厘米宽，缩到脚那么大。右脚那只飞出去也是它 */
export function slipper(k, side) { const g = geoOf(BOSS, side > 0 ? 'slipperL' : 'slipperR'); return !!g && into(k, null, { geo: fine(tint(g, BOSSY), 0.004), x: (0.018 - 0.09 * 0.68) * side, z: 0.165, s: 0.68 }); }

// ---------------------------------------------------------------- 老管家
const PALE = '#ecc09a';
const OLD = [['#e98745', PALE, 'vinyl'], ['#ffe1b6', SNOW, 'fur'], ['#67361f', '#8a5a40', 'satin'], ['#402332', '#23202b', 'cloth'], ['#59302e', '#2f2a3a', 'cloth'], ['#75413a', '#3a3346', 'cloth'], ['#eea318', AU, 'gold'], ['#ffcb54', '#ffd070', 'glow'], ['#eea468', '#eab48c', 'vinyl', 0.96]];
/** 三头烛台：原点在握着的那一截 */
export const candle = (k) => { const g = geoOf(DUO, 'hand1'); return !!g && into(k, null, { geo: fine(tint(g, OLD), 0.002), x: -0.155, y: 0.13, z: -0.395 }); };
