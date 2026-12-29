// 糖葫芦车：蓝绿小车、奶白荷叶边棚，草把子上插满糖葫芦慢慢转，旁边一口糖锅冒甜气。
// 大爷站在车把那头 (-.78, .5)，小孩站在车前 (-.1, 1.08) 仰头看（data/cast.js），所以车身偏在右后方。
import { geoOf, into } from '../../art/gpt/index.js';
import { plump } from '../../art/retint.js';
import { CREAM, GOLD, H, INK, L, LY, PI, RED, TEAL, WOOD, WOOD2, awning, box, cyl, lathe, sphere, text, torus } from '../kit.js';

const NO = { ao: 0, cast: false }, X = .36, Z = -.3, W = 1.4, D = .8;
/** 草把子的转轴：插在柜面右边 */
export const POLE = [.72, .98, -.24];
/** 定稿的车比占地圆深一截，收小一点往后挪，大爷才有地方站；草把子没长在自己的转轴上，PIN 是它离轴多远，转之前先对正 */
const G = { x: .3, z: -.4, s: .88 }, PIN = [-.04, .17], g3 = (x, y, z) => [G.x + x * G.s, y * G.s, G.z + z * G.s], GPT = () => !!geoOf('decor_candy');
/** 山楂：定稿每颗只有八到十二面，近看是方块，高画质磨圆 */
const haw = (c, s) => s[0] > .28 && s[0] < .32 && c[0] > .2 && c[1] < c[0] * .02, laid = (k, node, o) => { const g = geoOf('decor_candy', node); if (!g) return false; for (const q of plump(g, haw, .003)) into(k, null, { geo: q, ...o }); return true; };
const SIGN = (g, w, h) => { g.fillStyle = '#fff3d8'; g.fillRect(0, 0, w, h); g.strokeStyle = RED; g.lineWidth = .03; g.strokeRect(.035, .035, w - .07, h - .07); text(g, L('冰糖葫芦', 'CANDIED FRUIT'), w / 2, h / 2 + .01, w - .16, L('冰糖葫芦', 'CANDIED FRUIT').length > 6 ? .15 : .2, '#c8301c', { stroke: '#c8301c', sw: .008 }); };

/** 车身（初稿）：宽 2.1 深 1.15 高 2.45，原点在占地圆的圆心 */
export function candyGeo(c) {
  if (laid(c, 'body', G)) { const [x, y, z] = g3(-.04, .68, .58); c.add(box(1.13, .38, .03, .01), RED, 'satin', { x, y, z: z + .01, ...NO }); c.face('candy', 1.05, .3, SIGN, { x, y, z: z + .032 }, .7, 1.6); return; }
  c.add(box(W, .56, D, .07), TEAL, 'satin', { x: X, y: .66, z: Z, d: LY.wood, cast: true }); c.add(box(W + .14, .07, D + .14, .02), CREAM, 'satin', { x: X, y: .97, z: Z, cast: false }); c.face('candy', 1.05, .3, SIGN, { x: X, y: .67, z: Z + D / 2 + .012 }, .7, 1.6);
  for (const s of [1, -1]) c.at({ x: X + .12, y: .33, z: Z + s * (D / 2 + .07) }, () => { c.add(torus(.29, .04, 4, 12), WOOD, 'satin', { ...NO, cast: s > 0 }); for (let i = 0; i < 3; i++) c.add(box(.035, .54, .03, 0), WOOD2, 'satin', { rz: (i * PI) / 3 + .3, ...NO }); c.add(cyl(.06, .06, .08, 7, 0), GOLD, 'satin', { rx: H, ...NO }); });
  for (const s of [1, -1]) { c.add(box(.75, .055, .055, .01), WOOD, 'satin', { x: -.62, y: .84, z: Z + s * .3, rz: -.06, cast: false }); c.add(box(.06, .4, .06, 0), WOOD, 'satin', { x: -.24, y: .2, z: Z + s * .3, cast: false }); } c.add(cyl(.035, .035, .72, 6, 0), RED, 'satin', { x: -.98, y: .87, z: Z, rx: H, cast: true }); // 车把
  for (const a of [1, -1]) for (const b of [1, -1]) c.add(cyl(.026, .026, 1.36, 5, 0), CREAM, 'satin', { x: X + a * (W / 2 - .05), y: 1.66, z: Z + b * (D / 2 - .05), ...NO });
  for (const s of [1, -1]) c.at({ x: X, y: 2.45, z: Z, ry: s > 0 ? 0 : PI }, () => awning(c, 0, 0, 0, W + .22, D / 2 + .16, CREAM, s > 0 ? '#ffe2a8' : CREAM, { drop: .3, n: 5 })); c.add(cyl(.03, .03, W + .3, 5, 0), RED, 'satin', { x: X, y: 2.46, z: Z, rz: H, ...NO });
  c.at({ x: .02, y: 1.0, z: -.2 }, () => { c.add(lathe([[0, 0], [.17, 0], [.23, .13], [.2, .13], [.19, .09], [0, .09]], 12, 0), '#c8703a', 'satin', NO); c.add(cyl(.19, .19, .01, 12, 0), '#ffab2e', [.18, 0, .5], { y: .105, ...NO }); c.add(cyl(.014, .014, .34, 4, 0), WOOD2, 'satin', { x: .1, y: .2, rz: -.7, ...NO }); }); // 糖锅
  c.at({ x: .16, y: 1.01, z: -.56 }, () => { c.add(cyl(.2, .17, .04, 10, 0), CREAM, 'gloss', { y: .02, ...NO }); for (let i = 0; i < 6; i++) c.add(sphere(.06, 5, 3), i % 3 ? '#d8281c' : '#ea4a2a', 'gloss', { x: i < 5 ? Math.sin(i * 1.257) * .09 : 0, y: i < 5 ? .08 : .15, z: i < 5 ? Math.cos(i * 1.257) * .09 : 0, ...NO }); }); // 一盘山楂
  for (const s of [1, -1]) c.add(sphere(.065, 7, 5), '#ffe0a0', [.6, 0, 2.5], { x: X + s * .5, y: 2.1, z: Z + .3, ...NO });
}
/** 草把子（初稿）：九串糖葫芦，每串四颗，原点在柜面上的插口，绕 Y 转 */
export function poleGeo(k) {
  if (laid(k, 'pole', { x: -PIN[0] * G.s, z: -PIN[1] * G.s, s: G.s })) return;
  k.add(cyl(.028, .028, .5, 5, 0), WOOD, 'satin', { y: .2 }); k.add(lathe([[0, .24], [.15, .26], [.17, .4], [.14, .5], [.17, .62], [.14, .86], [0, .92]], 8, 0), '#e8b950', 'cloth'); for (const y of [.36, .7]) k.add(cyl(.168, .168, .035, 8, 0), RED, 'cloth', { y, ao: 0 });
  for (let i = 0; i < 9; i++) k.at({ y: .36 + (i % 3) * .2, ry: i * 2.4 }, () => k.at({ z: .13, rx: -.62 + (i % 2) * .16, ry: 0 }, () => { k.add(box(.014, .014, .52, 0), '#f0d8a0', 'satin', { z: .22, ao: 0 }); for (let j = 0; j < 4; j++) k.add(sphere(.06 - j * .003, 5, 3), j & 1 ? '#e02a1a' : '#f03c24', 'gloss', { z: .12 + j * .1, ao: 0 }); }));
}
export default {
  id: 'candy', h: 2.6, build: (c) => candyGeo(c),
  movers: () => [{ key: 'candypole', at: GPT() ? g3(.65 + PIN[0], .95, PIN[1]) : POLE, make: poleGeo, cast: false, tick: (m, t) => { m.rotation.y = t * .35; m.rotation.z = Math.sin(t * 1.1) * .012; } }],
  glow: () => { const [a, b, d] = GPT() ? g3(-.52, 1.85, .4) : [X, 2.0, Z + .3], [x, y, z] = GPT() ? g3(-.56, 1.42, .21) : [.02, 1.15, -.2]; return [{ x: a, y: b, z: d, color: '#ffc070', r: 1.4, pool: 2.1 }, { x, y, z, steam: .55 }]; },
};
