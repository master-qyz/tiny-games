// 烤串车：红车身、条纹棚、炭火槽上一排串；晚上最香的一处。正面 +Z（客人站的那边），师傅站在 −Z。
import { CREAM, GOLD, H, INK, L, PI, RED, STEEL, awning, box, cyl, lathe, sphere, text, torus } from '../kit.js';
import { geoOf, into } from '../../art/gpt/index.js';

const W = 2.5, D = 1.15, NO = { ao: 0, cast: false }, AT = [.12, -.1];
/** 师傅站哪、客人站哪（局部坐标 [x, z, 朝向]） */
export const STAND = { cook: [-.3, -1.0, 0], eat: [[-.9, 1.15, PI], [.85, 1.2, PI - .4]] };
/** 车上那块牌子 */
const SIGN = (g, w, h) => { g.fillStyle = '#fff3d8'; g.fillRect(0, 0, w, h); g.strokeStyle = RED; g.lineWidth = .04; g.strokeRect(.04, .04, w - .08, h - .08); text(g, L('老街烤串', 'STREET SKEWERS'), w / 2, h / 2 + .01, w - .22, h * .67, RED, { stroke: RED, sw: .01 }); };
/** 烤串车（初稿）：宽 2.5（棚 3.0）深 1.15 高 3.0，原点在车底正中地面 */
export function grillGeo(c) {
  if (into(c, 'decor_grill')) { into(c, 'decor_grill', { node: 'skewers', x: -.2, y: 1.12, z: .1, cast: false }); c.add(box(2.04, .6, .05, .012), RED, 'satin', { x: -.125, y: 2.31, z: .955, cast: false }); c.face('grill', 1.96, .52, SIGN, { x: -.125, y: 2.31, z: .983 }, .35, 1.6); return; } // GPT 的：车、棚、炭火、肉串、灯都有。牌子挂在棚檐外面：车身上那块金板正好被两位客人挡住
  c.add(box(W, .62, D, .03), RED, 'satin', { y: .66 }); c.add(box(W + .16, .07, D + .18, .015), CREAM, 'satin', { y: 1.0 }); for (let i = 0; i < 4; i++) c.add(box(W / 4 - .12, .42, .03, 0), CREAM, 'satin', { x: -W / 2 + (W * (i + .5)) / 4, y: .66, z: D / 2 + .01, ...NO });
  for (const s of [1, -1]) { c.at({ x: s * (W / 2 - .38), y: .32, z: D / 2 + .06 }, () => { c.add(torus(.28, .04, 6, 20), INK, 'satin', NO); for (let i = 0; i < 5; i++) c.add(box(.025, .52, .025, 0), GOLD, 'satin', { rz: (i * PI) / 5, ...NO }); c.add(cyl(.06, .06, .08, 8, 0), GOLD, 'satin', { rx: H, ...NO }); }); c.add(box(.1, .36, .1, 0), INK, 'satin', { x: s * (W / 2 - .2), y: .18, z: -D / 2 + .15, cast: false }); }
  for (const a of [1, -1]) for (const b of [1, -1]) c.add(cyl(.035, .035, 1.6, 6, 0), CREAM, 'satin', { x: a * (W / 2 - .05), y: 1.8, z: b * (D / 2 - .02), ao: 0, cast: true });
  for (const s of [1, -1]) c.at({ y: 2.92, ry: s > 0 ? 0 : PI }, () => awning(c, 0, 0, 0, W + .5, D / 2 + .42, RED, CREAM, { drop: .42, n: 8 })); c.add(cyl(.04, .04, W + .55, 6, 0), GOLD, 'satin', { y: 2.93, rz: H, ...NO });
  c.add(box(1.78, .5, .05, .01), RED, 'satin', { y: 2.2, z: D / 2 + .015, cast: false }); c.face('grill', 1.7, .42, SIGN, { y: 2.2, z: D / 2 + .05 }, .8);
  c.add(box(1.5, .2, .5, .02), '#3a3336', 'satin', { x: -.3, y: 1.13, z: .1, cast: false }); c.add(box(1.4, .02, .4, 0), '#ff6a2a', [.7, 0, 1.7], { x: -.3, y: 1.235, z: .1, ...NO }); // 炭火
  for (let i = 0; i < 9; i++) { const x = -.92 + i * .155; c.add(box(.02, .02, .62, 0), '#d9b27a', 'satin', { x, y: 1.27, z: .16, ...NO }); for (let j = 0; j < 3; j++) c.add(box(.075, .06, .09, .012), (i + j) % 3 ? '#a8482a' : '#5f9a4c', 'satin', { x, y: 1.285, z: j * .11, ...NO }); }
  c.add(lathe([[0, 0], [.15, 0], [.18, .2], [.16, .2], [0, .05]], 10, 0), '#e8e0cc', 'gloss', { x: .85, y: 1.04, z: .2, ...NO }); c.add(cyl(.05, .04, .2, 8, 0), '#c8301c', 'gloss', { x: .62, y: 1.13, z: .32, ...NO }); c.add(cyl(.13, .13, .42, 10, .02), STEEL, 'metal', { x: 1.0, y: 1.25, z: -.28, cast: false }); for (const s of [-1, 1]) c.add(sphere(.075, 8, 6), '#ffe0a0', [.6, 0, 2.6], { x: s * .95, y: 2.4, z: .1, ...NO });
}
export default {
  id: 'grill', h: 3, ry: AT, build: (c) => grillGeo(c),
  movers: () => (geoOf('decor_grill', 'fan') ? [{ key: 'grillfan', at: [.75, 1.32, -.58], make: (k) => into(k, 'decor_grill', { node: 'fan', x: .2, y: -.07, z: .48 }), tick: (m, t) => { m.rotation.z = Math.sin(t * 7) * .28 * (.55 + .45 * Math.sin(t * .9)); } }] : []), // 扇子一下一下扇
  glow: () => [{ x: 0, y: 2.2, z: .7, color: '#ffb060', r: 1.7, pool: 2.4 }, { x: -.3, y: 1.3, z: .1, color: '#ff6a2a', r: .8 }, { x: -.5, y: 1.35, z: .1, steam: .8 }, { x: .1, y: 1.35, z: .1, steam: .7 }],
};
