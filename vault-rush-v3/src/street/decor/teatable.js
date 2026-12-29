// 露天茶桌：三张竹编圆桌，每桌一只胖茶壶、三只茶碗、一盘堆尖的瓜子，配三把竹椅。三桌人喝茶吹牛（data/cast.js 的 gossip），笑到一半一拍桌，茶壶茶碗跟着跳。
// 三桌各在各的圆里（data/town.js 的 SPOTS.teatable），整块的原点是第一桌的桌心。
import { SEATS } from '../../data/cast.js';
import { SPOTS } from '../../data/town.js';
import { geoOf } from '../../art/gpt/index.js';
import { split } from '../../art/soften.js';
import { BAMBOO, H, LY, PI, RED, box, castBox, cyl, lathe, sphere, tinted, torus, tube } from '../kit.js';

const NO = { ao: 0, cast: false }, ID = 'decor_teatable', DARK = '#a8783a';
/** 桌面多高 */
export const TOP = .72;
/** 每桌三把椅子：和坐着的人同一处、同一个朝向（人占第几张凳见 SEATS.teatable） */
const CHAIRS = SEATS.teatable.a.slice(0, 3), REACH = SEATS.teatable.r;
/** 三张桌子离原点多远 */
const tables = (at) => { const P = SPOTS.teatable[at] || SPOTS.teatable[0]; return P.map(([x, z]) => [x - P[0][0], z - P[0][1]]); };

/** 定稿的三只茶碗在桌上哪儿 */
const CUPS = [[-.29, .055], [.3, .055], [0, -.285]];
/** 倒进定稿的一块，颜色换回街上的竹子和白瓷：定稿是橙黄色塑料感，茶壶上还糊着一片橙一片蓝 */
const TONE = [[(r, g, b, q) => q < .4 && Math.abs(b / r - 7.1) > .1, '#f7efe0', .9], [(r, g, b, q) => q > .6 && g < r * .37, '#a8783a', .8], [(r, g, b, q) => q > .6, BAMBOO, .95]];
const dyed = (c, node, o) => tinted(c.k ? c : { k: c, add: (...a) => c.add(...a), M: c.M }, ID, { node, ...o }, ...TONE);

/** 竹编圆桌（初稿）：直径 1.05，桌面 .72，原点在桌脚正中 */
export function tableGeo(c) {
  if (dyed(c, 'table', { cast: false })) return;
  c.add(cyl(.52, .5, .05, 14, 0), BAMBOO, 'satin', { y: TOP - .026, d: LY.wood, cast: false }); c.add(torus(.5, .018, 3, 14), DARK, 'satin', { y: TOP, rx: H, ...NO }); c.add(cyl(.3, .3, .006, 12, 0), '#c79a4e', 'satin', { y: TOP + .002, ...NO }); // 竹篾的边和心
  for (let i = 0; i < 4; i++) { const a = i * H + .4; c.add(cyl(.032, .036, TOP - .06, 4, 0), BAMBOO, 'satin', { x: Math.sin(a) * .32, y: (TOP - .06) / 2, z: Math.cos(a) * .32, rx: Math.cos(a) * -.16, rz: Math.sin(a) * .16, cast: false }); }
}
/** 竹椅（初稿）：宽 .5 深 .5 高 .88，坐面 .44，脸朝 +Z */
export function chairGeo(c) {
  if (dyed(c, 'chair', { cast: false, z: -.07, sx: .86, sz: .84 })) return; // 定稿的椅子比桌子还壮，收小一圈、往后让一点，扶手才不插进桌沿
  c.add(cyl(.225, .2, .045, 9, 0), BAMBOO, 'satin', { y: .418, d: LY.wood, cast: false });
  for (const a of [.7, 2.44, 3.84, 5.58]) c.add(cyl(.02, .024, .42, 3, 0), BAMBOO, 'satin', { x: Math.sin(a) * .18, y: .21, z: Math.cos(a) * .18, ...NO });
  c.add(tube([[-.21, .42, -.08], [-.23, .72, -.18], [0, .88, -.26], [.23, .72, -.18], [.21, .42, -.08]], .024, 6, 3), BAMBOO, 'satin', { cast: false }); for (const x of [-.09, .09]) c.add(cyl(.013, .013, .4, 3, 0), DARK, 'satin', { x, y: .62, z: -.2, rx: -.24, ...NO }); // 弯靠背
}
/** 桌上那一套（初稿）：原点在桌面正中。茶壶、三只碗、一盘瓜子 */
export function teaGeo(k) {
  const g = geoOf(ID, 'tea'); if (g) { // 定稿的茶碗和瓜子碟只有六条边，近看是方的：壶和蓝花留着，碗碟照原来的位置大小车一只圆的
    dyed(k, 'tea', { y: .035, geo: split(g, (b) => (b[3] - b[2] < .125 && b[1] - b[0] > .2 && b[2] < 0 ? null : 1)).get(1) }); const W = '#f7efe0', y = .035;
    for (const [x, z] of CUPS) k.add(lathe([[.04, -.055], [.105, .058], [.088, .058], [0, -.02]], 9, 0, { smooth: true }), W, 'gloss', { x, y, z, ao: 0 });
    k.add(lathe([[.1, -.05], [.16, .012], [.13, .004]], 10, 0, { smooth: true }), W, 'gloss', { y, z: .295, ao: 0 }); k.add(lathe([[.135, .004], [.075, .05], [0, .068]], 9, 0, { smooth: true }), '#a8622c', 'satin', { y, z: .295, ao: 0 }); return;
  }
  k.add(lathe([[0, 0], [.09, 0], [.135, .08], [.12, .16], [.06, .2], [0, .205]], 8, 0, { smooth: true }), '#f4ecdb', 'gloss', { x: -.1, z: -.06 }); k.add(sphere(.022, 5, 3), RED, 'gloss', { x: -.1, y: .22, z: -.06, ao: 0 }); // 胖茶壶
  k.add(tube([[-.21, .06, -.06], [-.28, .11, -.06], [-.31, .19, -.06]], .02, 3, 3), '#f4ecdb', 'gloss', { ao: 0 }); k.add(torus(.055, .014, 3, 6), '#f4ecdb', 'gloss', { x: .045, y: .11, z: -.06, ao: 0 }); k.add(cyl(.032, .032, .006, 6, 0), '#3f74b4', 'gloss', { x: -.1, y: .1, z: .075, rx: H - .15, ao: 0 }); // 壶嘴、把、一朵蓝花
  for (const a of CHAIRS) k.add(lathe([[.026, 0], [.05, .045], [.042, .045], [0, .02]], 5, 0), '#e4efe8', 'gloss', { x: Math.sin(a) * .36, z: Math.cos(a) * .36, ao: 0 });
  k.add(cyl(.12, .09, .025, 7, 0), '#c8452c', 'gloss', { x: .17, y: .012, z: .16, ao: 0 }); k.add(cyl(.004, .095, .07, 6, 0), '#4a3a34', 'matte', { x: .17, y: .058, z: .16, ao: 0 }); // 堆尖的瓜子
}
/** 每桌隔几秒有人一拍桌，茶壶茶碗跳两下；三桌错开 */
const SLAP = 5.2, slap = (t, i) => { const u = (t + i * 1.9) % SLAP; return u < .26 ? Math.sin(u / .26 * PI) * .07 : u < .4 ? Math.sin((u - .26) / .14 * PI) * .022 : 0; };

export default {
  id: 'teatable', h: 1.5,
  build(c, at) {
    for (const [x, z] of tables(at)) c.at({ x, z }, () => {
      tableGeo(c); castBox(c, -.44, .44, TOP - .06, TOP, -.44, .44); castBox(c, -.12, .12, .02, TOP - .06, -.12, .12);
      for (const a of CHAIRS) c.at({ x: Math.sin(a) * REACH, z: Math.cos(a) * REACH, ry: a + PI }, () => { chairGeo(c); castBox(c, -.2, .2, .36, .44, -.2, .2); castBox(c, -.2, .2, .44, .84, -.26, -.2); });
    });
  },
  movers: (at) => { const pts = tables(at); return [{ key: 'teaset' + at, at: [0, TOP, 0], n: 3, make: teaGeo, tick: (o, t, i) => { const [x, z] = pts[i], y = slap(t, i); o.position.set(x, TOP + .012 + y, z); o.rotation.set(y * 1.6, i * 2.1, -y * 2.2); } }]; },
  glow: (at) => tables(at).map(([x, z], i) => ({ x: x - .1, y: TOP + .3, z: z - .06, steam: .32 + i * .05 })),
};
