// 路灯花坛：三盏双头路灯、两个花坛。五样东西分散在街上，所以整块放在世界原点，用世界坐标摆。
import { SPOTS } from '../../data/town.js';
import { GOLD, H, LY, castBox, cyl, lathe, planter, sphere, tube } from '../kit.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { once, only } from '../../art/retint.js';

const HOT = [.6, 0, 2.4], C = '#1f5a56', NO = { ao: 0, cast: false };
/** 一盏双头路灯（初稿）：高 3.65 米，原点在脚下，两只灯头朝 ±X */
export function lampGeo(c) {
  const g = geoOf('decor_lamp'); if (g && into(c, null, { geo: once('lamp', g, (q) => only(q, (_c, s) => Math.abs(s[0] - .36) > .005)), cast: false })) { // 灯杆上那块锈斑远看像个洞，不要
    castBox(c, -.06, .06, 0, 3.5, -.06, .06); for (const s of [1, -1]) castBox(c, s * .52 - .16, s * .52 + .16, 2.78, 3.15, -.16, .16); return; }
  c.add(lathe([[.2, 0], [.2, .1], [.15, .16], [.13, .4], [.08, .46]], 10, 0), C, 'satin', { d: LY.none ?? 0 }); c.add(cyl(.06, .045, 3.1, 8, 0), C, 'satin', { y: 1.95, cast: true }); c.add(cyl(.085, .085, .1, 8, .02), GOLD, 'satin', { y: .5, ...NO }); c.add(sphere(.07, 8, 6), GOLD, 'satin', { y: 3.58, ...NO });
  for (const s of [1, -1]) { c.add(tube([[0, 3.05, 0], [s * .2, 3.3, 0], [s * .46, 3.32, 0], [s * .52, 3.2, 0]], .03, 7, 5), C, 'satin', NO); c.add(cyl(.1, .05, .08, 9, 0), C, 'satin', { x: s * .52, y: 3.17, ...NO }); c.add(sphere(.17, 12, 9), '#ffd48a', HOT, { x: s * .52, y: 3.0, ao: 0, cast: true }); }
}
/** 朝向：灯头顺着哪边伸。马路边和店门口顺着街，猫座边上那三盏各自背对猫座 */
const RY = [[0, .1, -.1], [.4, .2, H], [.75, -.75, 0]];
export default {
  id: 'lamp', world: true, h: 3.7, // skip：演出时先不摆第几盏（挡着车回家的路）
  build(c, at, { skip = -1 } = {}) { const S = SPOTS.lamp[at]; S.slice(0, 3).forEach(([x, z], i) => i !== skip && c.at({ x, z, ry: RY[at][i] }, () => lampGeo(c))); S.slice(3).forEach(([x, z, r], i) => planter(c, x, z, Math.min(1.7, r * 2.5), at ? (at > 1 ? [.8, -.6][i] : 0) : 0)); },
  glow: (at) => SPOTS.lamp[at].slice(0, 3).flatMap(([x, z], i) => [1, -1].map((s) => { const a = RY[at][i]; return { x: x + s * .52 * Math.cos(a), y: 3, z: z - s * .52 * Math.sin(a), color: '#ffd08a', r: .95, pool: s > 0 ? 2.8 : 0 }; })),
};
