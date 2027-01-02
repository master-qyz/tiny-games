// 手里的东西（初稿，等 GPT 定稿）：烘进这个人的几何里，不多一次绘制。每样写在“手心原点”里——按那个动作的基准姿势站好，手心是 (0,0,0)，
// +X 他的左手边、+Y 上、+Z 前面，米（人是 1.68 米那么高时的米）。摆好以后自动换算、绑到手骨上，动起来跟着手走
import * as THREE from 'three';
import { surfaces } from '../../art/characterSurface.js';
import { box, soft, cyl, sphere, torus, tube, taper, deform, ring, extrude, lathe, starPts } from '../../art/kit.js';
import { abacus, bookPile } from '../../art/furnKit.js';
import { B } from '../../art/characterKit.js';
import { ACTS, N, pose } from './acts.js';
import { FLOOR, NB, PALM, follow, solve } from './bones.js';
import { neighbour } from '../../art/neighbours.js';
import { FAN_GRIP, HANDS as HAND } from '../../data/tune/neighbours.js';
import { ownProp } from './sewn.js';

const PI = Math.PI, H = PI / 2, W = '#fff6e2', K = '#2a1d1a', RED = '#dc3a26', GOLD = '#ffc23d', WOOD = '#a8713e', S3 = Math.sin;
const stick = (q, len, r, c, o, s = 'wood') => q.add(cyl(r, r, len, 7, 0), c, s, o);
/** [绑哪：R 右手 / L 左手 / M 两手中间 / F 地上, 搭哪个动作的姿势（不写 = 第一个用它的动作）, (q) => 往里加零件, 另一只手里的, 披在身上的（跟着胸口走，写在脚下为原点的坐标里）] */
// 王婶手里的长柄汤勺。柄穿过手心，勺口朝前。
const ladle = (q) => {
  stick(q, .54, .015, WOOD, { y: .14 });
  q.add(lathe([[.001, -.06], [.064, -.04], [.096, 0], [.096, .015], [.082, .015], [.058, -.026], [.001, -.045]], 12, 0), WOOD, 'wood', { y: .44, rx: H });
};
const books = (q) => { bookPile(q, 1, { ry: H }, ['#245646']); abacus(q, 1, { y: .036 }); };
const HOLD = {
  ladle: ['L', 'idle', ladle], ledger: ['L', 'count', books], abacus: ['L', 'count', (q) => abacus(q, 1, {})],
  broom: ['R', null, (q) => { q.at({ rx: -.2, rz: .16 }, () => { stick(q, 1.25, .016, WOOD, { y: HAND.broom.handle }); q.add(taper(.3, .24, .06, .1, .05, .01), '#d8a850', 'cloth', { y: HAND.broom.straw }); q.add(box(.12, .05, .07, .01), RED, 'cloth', { y: HAND.broom.tie }); }); }],
  plank: ['R', null, (q) => { q.add(box(.2, .06, 2.2, .01), '#c89058', 'wood', { x: -.1, y: .07, z: 0 }); q.add(box(.16, .05, 2, .01), '#b07a44', 'wood', { x: -.08, y: .125, z: .06 }); }],
  papers: ['L', null, (q) => { for (let i = 0; i < 4; i++) q.add(cyl(.04, .04, .34, 8, 0), W, 'matte', { x: .05 + (i % 2) * .07, y: .06 + (i >> 1) * .07, z: .04, rx: H, rz: .1 * i }); }],
  bowl: ['L', 'eat', (q) => { q.add(cyl(.062, .125, .1, 14, .01), W, 'gloss', { y: .06 }); q.add(cyl(.112, .112, .012, 14, 0), '#e8a040', 'gloss', { y: .108 }); q.add(torus(.122, .009, 5, 16), RED, 'gloss', { y: .108, rx: H }); }, (q) => { for (const x of [-.012, .012]) stick(q, .3, .007, '#8a4a2a', { x, y: -.03, z: .1, rx: 1.15 }); }],
  newspaper: ['M', null, (q) => { for (const s of [1, -1]) q.at({ x: .17 * s, ry: -.24 * s, y: .1 }, () => { q.add(box(.34, .46, .012, 0), '#f3ead6', 'matte', {}); for (const z of [1, -1]) { q.add(box(.28, .05, .002, 0), '#3a3230', 'matte', { y: .17, z: .008 * z, ao: 0 }); q.add(box(.14, .14, .002, 0), '#8a7f78', 'matte', { x: -.06 * s, y: .05, z: .008 * z, ao: 0 }); } }); }],
  cup: ['R', 'tea', (q) => { q.add(cyl(.04, .05, .09, 12, .006), '#e8f0e4', 'gloss', { y: .04, z: .03 }); q.add(cyl(.043, .043, .006, 12, 0), '#a86a34', 'gloss', { y: .084, z: .03 }); }],
  cloth: ['L', null, (q) => { q.add(deform(box(.26, .02, .22, 0), (v) => { v.y -= v.x * v.x * 1.6 + v.z * v.z; }), RED, 'fabric', { y: .03, x: -.05 }); }, (q) => stick(q, .07, .005, '#f0f0f4', { rz: .6 }, 'metal')],
  cardboard: ['L', null, (q) => { q.add(box(.3, .22, .02, .003), '#c8965a', 'matte', { x: -.08, y: .04, z: .06, rx: -.4 }); q.add(taper(.1, .12, .02, .01, .02, 0), '#c8965a', 'matte', { x: -.14, y: .19, z: .01, rx: -.4 }); }, (q) => { q.add(box(.02, .13, .006, 0), '#d8dce0', 'metal', { y: .06, rz: .16 }); q.add(box(.02, .13, .006, 0), '#d8dce0', 'metal', { y: .06, rz: -.16 }); }],
  duster: ['R', null, (q) => { stick(q, .32, .01, WOOD, { y: .06 }); for (let i = 0; i < 5; i++) q.add(sphere(.06, 7, 5), ['#ff9a5a', '#ffc27a'][i & 1], 'fur', { x: S3(i * 1.3) * .04, y: .24 + i * .035, z: Math.cos(i * 1.3) * .04 }); }],
  tape: ['R', null, (q) => { q.add(cyl(.045, .045, .03, 12, .004), RED, 'gloss', { rx: H }); q.add(box(.03, .95, .004, 0), '#ffe066', 'satin', { x: .03, y: -.47 }); }],
  fan: ['R', null, (q) => { q.add(cyl(.15, .15, .012, 16, 0), '#d8a850', 'knit', { y: .2, rx: H, sy: 1 }); stick(q, .16, .012, WOOD, { y: .03 }); }],
  scale: ['L', null, (q) => { stick(q, .42, .008, '#c8a04a', { x: -.1, y: .02, rz: H }, 'metal'); for (const x of [.08, -.29]) { q.add(tube([[x, .02, 0], [x, -.12, 0]], .003, 1, 3), '#c8a04a', 'metal', {}); q.add(cyl(.05, .07, .02, 12, 0), '#e8b850', 'gold', { x, y: -.13 }); } }, (q) => q.add(box(.05, .012, .02, 0), '#5a8a4a', 'cloth', { y: -.02 })],
  chopsticks: ['R', null, (q) => { for (const x of [-.014, .014]) stick(q, .62, .009, '#c98a4a', { x, y: -.08, z: .2, rx: 1.0 }); }, (q) => { q.add(cyl(.01, .01, .3, 6, 0), '#7a7a82', 'metal', { z: .12, rx: H }); q.add(cyl(.1, .13, .07, 14, .006), '#4a4a52', 'metal', { z: .32 }); }],
  tray: ['M', 'serve', (q) => { q.add(box(.5, .02, .34, .008), '#8a3a24', 'polished', { y: .03, z: .04 }); for (const x of [-.13, .13]) { q.add(cyl(.05, .1, .08, 12, .008), W, 'gloss', { x, y: .085, z: .04 }); q.add(cyl(.09, .09, .01, 12, 0), '#e8a040', 'gloss', { x, y: .122, z: .04 }); } }],
  // 左手握琴杆，右手的弓从琴筒上方穿过，杆长按两手高差算。
  erhu: ['L', 'erhu', (q) => {
    const { body: r, tip, rod, string } = HAND.erhu, y = vR.y - vL.y - r;
    stick(q, tip - y, rod, WOOD, { y: (y + tip) / 2 });
    for (const f of [1, 2]) {
      stick(q, r, rod, K, { y: tip - rod * f * 2, rz: H });
      stick(q, tip - y, string / 2, W, { x: f * string, y: (y + tip) / 2, z: rod });
    }
    q.add(cyl(r, r, r * 2, 6, 0), WOOD, 'wood', { y, rx: H }); q.add(new THREE.CircleGeometry(r, 6), HAND.erhu.hide, 'matte', { y, z: r + string });
  }, (q) => {
    const { extra, rod, string } = HAND.erhu, len = vL.x - vR.x + extra;
    stick(q, len, rod / 2, WOOD, { x: len / 2, rz: H }); stick(q, len, string, W, { x: len / 2, y: rod, rz: H });
  }],
  foldfan: ['R', null, (q) => { for (let i = 0; i < 7; i++) q.at({ rz: (i - 3) * .28 }, () => q.add(taper(.03, .26, .006, .09, .006, 0), i & 1 ? '#f4e8c8' : '#e8d4a0', 'matte', { y: .15, z: i * .003 })); }],
  sheet: ['M', null, (q) => { q.add(deform(box(.62, .66, .012, 0), (v) => { v.z += S3(v.x * 9) * .03 * (.4 - v.y); }), '#fdfdf6', 'fabric', { y: -.32, z: .05 }); for (let i = 0; i < 4; i++) q.add(box(.05, .64, .014, 0), '#5aa8c8', 'fabric', { x: -.24 + i * .16, y: -.32, z: .052 }); }],
  drum: ['F', null, (q) => { q.add(cyl(.3, .3, .46, 20, .03), RED, 'paint', { y: .52, z: .5 }); for (const y of [.31, .73]) q.add(cyl(.315, .315, .05, 20, .01), GOLD, 'gold', { y, z: .5 }); q.add(cyl(.28, .28, .02, 20, 0), '#fff0d0', 'leather', { y: .755, z: .5 }); for (const s of [-1, 1]) q.add(box(.05, .32, .4, .01), WOOD, 'wood', { x: .2 * s, y: .16, z: .5 }); }],
  brush: ['R', null, (q) => { stick(q, .24, .009, WOOD, { y: .05, rx: .5 }); q.add(cyl(.012, .02, .05, 6, 0), '#3a8ac8', 'fur', { y: .16, z: .062, rx: .5 }); }, (q) => { q.add(cyl(.15, .15, .015, 14, 0), '#c89058', 'wood', { x: .08, y: .03, z: .03, rx: -.5 }); ['#ef4a2a', '#ffc23d', '#3a8ac8', '#5aae5a'].forEach((c, i) => q.add(sphere(.024, 6, 4), c, 'gloss', { x: .02 + i * .045, y: .045 + S3(i * 1.2) * .02, z: .01, sy: .5 })); }],
  loupe: ['R', null, (q) => { stick(q, .12, .012, K, { y: .03 }); q.add(torus(.07, .011, 6, 18), GOLD, 'gold', { y: .16 }); q.add(cyl(.064, .064, .008, 14, 0), '#bfeaf2', 'glassy', { y: .16, rx: H }); }],
  greens: ['L', null, (q) => { q.add(cyl(.05, .03, .1, 9, 0), '#f0f4d8', 'satin', { y: -.02 }); for (let i = 0; i < 6; i++) q.add(deform(box(.09, .2, .012, 0), (v) => { v.z += v.y * v.y * 1.2; }), i & 1 ? '#4aa850' : '#6ac060', 'satin', { x: S3(i * 1.05) * .05, y: .1, z: Math.cos(i * 1.05) * .05, ry: i * 1.05, rx: .2 }); }],
  flag: ['R', null, (q) => { stick(q, .62, .008, '#e8e2d4', { y: .22 }, 'satin'); q.add(taper(.015, .2, .006, .015, .006, 0), '#2a8a80', 'fabric', { y: .42 }); q.add(deform(box(.26, .17, .008, 0), (v) => { v.z += S3(v.x * 16) * .02; }), '#2a8a80', 'fabric', { x: -.14, y: .43 }); q.add(sphere(.035, 7, 5), GOLD, 'satin', { x: -.14, y: .43, z: .01, sz: .3 }); }],
  can: ['R', null, (q) => { q.add(cyl(.09, .09, .18, 14, .01), '#4aa070', 'paint', { y: -.1, z: .06 }); q.add(torus(.08, .011, 5, 14, PI), '#4aa070', 'paint', { y: -.02, z: .06 }); q.add(cyl(.014, .022, .26, 8, 0), '#4aa070', 'paint', { y: -.08, z: .22, rx: 1.0 }); q.add(cyl(.045, .02, .04, 9, 0), '#3a8a5c', 'paint', { y: 0, z: .335, rx: 1.0 }); }],
  skewers: ['R', null, (q) => { for (let i = 0; i < 4; i++) { stick(q, .34, .005, '#d8b070', { x: -.045 + i * .03, z: .12, rx: H }); for (let j = 0; j < 3; j++) q.add(box(.026, .03, .05, .006), ['#a8482a', '#c86a34'][j & 1], 'gloss', { x: -.045 + i * .03, z: .14 + j * .058 }); } }],
  skewer: ['R', null, (q) => { stick(q, .32, .006, '#d8b070', { y: .1, rx: -.2 }); for (let j = 0; j < 3; j++) q.add(box(.045, .05, .045, .01), ['#a8482a', '#c86a34'][j & 1], 'gloss', { y: .13 + j * .06, z: -.02 - j * .012 }); }],
  candied: ['L', null, (q) => { /* 草把子举过草帽檐（帽檐半径半米，矮了糖葫芦就戳进脸里），朝脸那面不插 */ stick(q, 1.2, .018, WOOD, { y: .2 }); q.add(cyl(.1, .1, .3, 12, .03), '#e8c878', 'knit', { y: .83 }); for (let i = 0; i < 9; i++) q.at({ y: .74 + (i % 3) * .09, ry: i * .5 - .9 }, () => { for (let j = 0; j < 3; j++) q.add(sphere(.028, 7, 5), '#e02a1e', 'gloss', { z: .15 + j * .05, y: .03 + j * .025 }); }); }],
  toy: ['L', null, (q) => { q.add(soft(.13, .1, .16, .03, 2), '#ff9a3c', 'paint', { x: -.05, y: .06, z: .04 }); q.add(sphere(.06, 9, 7), '#ff9a3c', 'paint', { x: -.05, y: .13, z: .1 }); q.add(torus(.025, .008, 5, 10), '#d8dce0', 'metal', { x: -.13, y: .07, z: .04, ry: H }); }],
  pigeonflag: ['R', null, (q) => { stick(q, 1.5, .014, WOOD, { y: .7 }); q.add(deform(box(.5, .34, .01, 0), (v) => { v.z += S3(v.x * 10) * .05; }), RED, 'fabric', { x: -.27, y: 1.24 }); }],
  ladder: ['F', null, (q) => { q.at({ z: .24, rx: -.12 }, () => { for (const s of [-1, 1]) q.add(box(.05, 2.5, .05, .008), WOOD, 'wood', { x: .24 * s, y: 1.22 }); for (let i = 0; i < 6; i++) q.add(box(.46, .04, .05, .008), '#8a5a30', 'wood', { y: .34 + i * .38 }); }); q.at({ z: .95, rx: .26 }, () => { for (const s of [-1, 1]) q.add(box(.045, 2.5, .045, .008), '#8a5a30', 'wood', { x: .24 * s, y: 1.22 }); }); }],
  fans: ['R', null, (q) => fanLeaf(q), (q) => fanLeaf(q)],
  camera: ['M', null, (q) => { q.add(box(.2, .13, .09, .018), '#2a2628', 'satin', { y: .04 }); q.add(cyl(.05, .055, .08, 14, .006), '#1a1618', 'satin', { y: .035, z: .08, rx: H }); q.add(cyl(.038, .038, .01, 12, 0), '#5fb8d8', 'glassy', { y: .035, z: .122, rx: H }); q.add(box(.06, .035, .05, .008), '#c8ccd0', 'metal', { x: .05, y: .12 }); }],
  rag: ['R', null, (q) => q.add(deform(soft(.17, .05, .13, .02, 2), (v) => { v.y += S3(v.x * 30) * .012; }), '#ffe08a', 'fabric', { z: .04, rx: -.9 })],
  icecup: ['R', null, (q) => { q.add(cyl(.04, .055, .15, 12, .006), '#c8a078', 'glassy', { y: .05, z: .03 }); q.add(cyl(.058, .058, .015, 12, 0), W, 'satin', { y: .13, z: .03 }); stick(q, .2, .008, '#2a9a5a', { y: .2, z: .04, rx: .2 }, 'satin'); }],
  picks: ['R', null, (q) => stick(q, .2, .006, '#d8dce0', { z: .1, rx: H }, 'metal'), (q) => stick(q, .16, .006, '#d8dce0', { z: .09, rx: H }, 'metal')],
  laundry: ['M', null, (q) => { q.add(taper(.36, .36, .03, .44, .03, .01), '#ef6a4a', 'fabric', { y: -.18 }); q.both((p, s) => p.add(taper(.12, .2, .03, .14, .03, .01), '#ef6a4a', 'fabric', { x: .26 * s, y: -.1, rz: .7 * s })); }],
  rope: ['M', null, (q) => { q.add(tube([[0, 0, -.06], [0, .02, .1], [.05, .5, .5], [.1, 1.1, .8]], .016, 10, 5), '#e8d8b0', 'fabric', {}); q.add(sphere(.035, 7, 5), '#e8d8b0', 'fabric', { z: -.07 }); }],
  phone: ['L', null, (q) => { q.add(box(.07, .13, .014, .005), K, 'gloss', { y: .06, rx: -.5 }); q.add(box(.06, .11, .002, 0), '#bfe8f4', 'lit', { y: .062, z: -.009, rx: -.5, ao: 0 }); }],
  basket: ['L', null, (q) => { q.add(cyl(.13, .17, .16, 14, .01), '#c8904a', 'knit', { x: .02, y: -.22 }); q.add(torus(.15, .012, 5, 16, PI), '#a8713e', 'wood', { x: .02, y: -.15 }); for (let i = 0; i < 4; i++) q.add(cyl(.02, .035, .22, 6, 0), i & 1 ? '#4aa850' : '#f4f4e0', 'satin', { x: -.05 + i * .045, y: -.08, z: .02, rz: .3 - i * .2 }); }],
  crate: ['M', null, (q) => { q.add(box(.42, .2, .28, .008), '#5a9ac0', 'satin', { y: .06, z: .08 }); for (let i = 0; i < 6; i++) { const x = -.13 + (i % 3) * .13, z = .02 + (i > 2 ? .12 : 0); q.add(cyl(.04, .04, .16, 9, 0), '#fbfdff', 'gloss', { x, y: .2, z }); q.add(cyl(.02, .024, .05, 8, 0), RED, 'satin', { x, y: .3, z }); } }],
  balloon: ['R', null, (q) => { q.add(tube([[0, 0, 0], [.03, .4, .02], [0, .85, 0]], .004, 6, 3), W, 'satin', {}); q.add(deform(sphere(.2, 14, 11), (v) => { v.y *= 1.18; if (v.y < 0) v.x *= 1 + v.y * 1.2, v.z *= 1 + v.y * 1.2; }), '#ef4a2a', 'gloss', { y: 1.08 }); }],
  carton: ['M', 'hold', (q) => { q.add(box(.42, .26, .3, .006), '#d0a068', 'matte', { y: .1, z: .08 }); q.add(box(.424, .03, .304, 0), '#e8d0a0', 'satin', { y: .1, z: .08 }); q.add(cyl(.05, .06, .09, 9, 0), '#c8603a', 'satin', { x: .08, y: .27, z: .06 }); q.add(sphere(.055, 8, 7), '#4a9a5a', 'fur', { x: .08, y: .36, z: .06, sy: 1.4 }); q.add(cyl(.012, .012, .2, 6, 0), RED, 'satin', { x: -.1, y: .3, z: .1, rz: .3 }); }], // 来投奔的人抱着的那只纸箱
  gloves: ['M', 'give', (q) => { for (const s of [-1, 1]) q.at({ x: .1 * s, y: .06, z: .06, rz: -.15 * s }, () => { q.add(soft(.15, .19, .08, .035, 2), '#e8962e', 'leather', { y: .04 }); q.add(cyl(.06, .075, .07, 12, .01), '#a85a20', 'leather', { y: -.09 }); q.add(soft(.05, .1, .06, .02, 2), '#e8962e', 'leather', { x: -.09 * s, y: .02, rz: .5 * s }); }); q.add(box(.24, .15, .02, .006), '#1f6f6b', 'satin', { y: -.03, z: .13, rx: -.3 }); }], // 大手套和一块记分牌
  gong: ['L', 'gong', (q) => { q.add(cyl(.17, .17, .025, 18, .008), '#e8a83a', 'gold', { y: -.12, z: .04, rx: H }); q.add(ring(.185, .165, .04, 18, .005), '#b8782a', 'metal', { y: -.12, z: .04, rx: H }); }, (q) => { stick(q, .24, .01, WOOD, { y: .08 }); q.add(sphere(.04, 8, 6), RED, 'fabric', { y: .21 }); }],
  lollipop: ['R', 'eatstand', (q) => { stick(q, .2, .006, W, { y: .06 }, 'satin'); q.add(extrude(starPts(.06, .045, 8), .02, .005), '#ff7aa8', 'gloss', { y: .19 }); }],
};
/** 被抓那晚街坊借的毯子：从肩膀裹到座面，盖住背包，前面敞开露出两只手 */
const OPEN = .6, drape = (v) => { // 圆筒 → 毯子：越往下褶越深，背后上半截鼓出去给背包让地方
  const a = Math.atan2(v.x, v.z), back = Math.max(0, -Math.cos(a)), up = Math.min(1, Math.max(0, (v.y - .82) / .22)), f = 1 + S3(a * 8) * .045 * (1 - up); v.x *= f; v.z = v.z * f * .92 - .13 - back * up * .13; v.y += back * up * .17 - (1 - up) * (1 - back) * .03;
};
function wrap(q) {
  const turn = (pts, c, s) => q.add(deform(lathe(pts, 34, .006, { closed: true, arc: PI * 2 - OPEN * 2 }).rotateY(OPEN), drape), c, s, {}), P = [[.44, .46], [.435, .64], [.43, .84], [.425, .97], [.37, 1.07], [.22, 1.13]];
  turn([...P, [.205, 1.105], [.355, 1.045], [.4, .955], [.405, .83], [.41, .64], [.415, .47]], '#2f7f8c', 'fabric'); for (const [y, h, c] of [[.5, .045, W], [.58, .02, '#ffc23d'], [.7, .045, W]]) turn([[.425, y], [.444, y], [.443, y + h], [.424, y + h]], c, 'fabric');
  for (const s of [-1, 1]) q.add(tube(P.map(([r, y]) => { const v = new THREE.Vector3(S3(OPEN) * r * s, y, Math.cos(OPEN) * r); drape(v); return v.toArray(); }), .019, 9, 6), W, 'fabric', {});
}
HOLD.quilt = ['L', 'blanket', HOLD.bowl[2], HOLD.bowl[3], wrap];
function fanLeaf(q) { for (let i = 0; i < 7; i++) q.at({ rz: (i - 3) * .3 }, () => { q.add(taper(.028, .24, .006, .09, .006, 0), i & 1 ? '#ff5a8a' : '#ffc23d', 'satin', { y: .14, z: i * .003 }); }); }

// 新街坊手里那份也算在整个人的预算里。借原来的动作、手心和左右手分工，细条用开口圆管，花纹直接贴面。
const tubeWall = (r, h, n = 6) => new THREE.CylinderGeometry(r, r, h, n, 1, true);
const leaf = (q) => { for (let i = 0; i < 7; i++) for (const s of [-1, 1]) q.add(new THREE.PlaneGeometry(.082, .22), i & 1 ? '#ff5a8a' : GOLD, 'satin', { x: S3((3 - i) * .3) * .16, y: Math.cos((i - 3) * .3) * .16, z: i * .003, ry: s < 0 ? PI : 0, rz: (i - 3) * .3 }); };
const bowl = (q) => { q.add(cyl(.062, .125, .1, 7, 0), W, 'gloss', { y: .06 }); q.add(new THREE.CircleGeometry(.112, 7), '#e8a040', 'gloss', { y: .112, rx: -H }); };
const light = {
  bowl: [bowl, HOLD.bowl[3]], fans: [leaf, leaf],
  newspaper: [(q) => { for (const s of [1, -1]) q.at({ x: .17 * s, ry: -.24 * s, y: .1 }, () => { q.add(box(.34, .46, .012, 0), '#f3ead6', 'matte'); for (const z of [1, -1]) for (const [x, y, w, h] of [[0, .17, .28, .05], [-.06 * s, .05, .14, .14]]) q.add(new THREE.PlaneGeometry(w, h), '#574239', 'matte', { x, y, z: .008 * z, ry: z > 0 ? 0 : PI }); }); }],
  duster: [(q) => { stick(q, .32, .01, WOOD, { y: .06 }); for (let i = 0; i < 3; i++) q.add(sphere(.066, 5, 3), i & 1 ? GOLD : '#ff9a5a', 'fur', { y: .24 + i * .08, sy: 1.35 }); }],
  drum: [(q) => { q.add(cyl(.3, .3, .46, 8, 0), RED, 'paint', { y: .52, z: .5 }); for (const y of [.31, .73]) q.add(tubeWall(.315, .05, 8), GOLD, 'gold', { y, z: .5 }); q.add(new THREE.CircleGeometry(.3, 8), W, 'leather', { y: .755, z: .5, rx: -H }); for (const s of [-1, 1]) q.add(box(.05, .32, .4, 0), WOOD, 'wood', { x: .2 * s, y: .16, z: .5 }); }],
  brush: [HOLD.brush[2], (q) => { q.add(cyl(.15, .15, .015, 8, 0), WOOD, 'wood', { x: .08, y: .03, z: .03, rx: -.5 }); [RED, GOLD, '#3a8ac8', '#5aae5a'].forEach((c, i) => q.add(new THREE.CircleGeometry(.021, 4), c, 'gloss', { x: .02 + i * .045, y: .045, z: .03, rx: -H - .5 })); }],
  tray: [(q) => { const width = Math.max(.5, vL.distanceTo(vR)); q.add(box(width, .02, .34, 0), '#8a3a24', 'polished', { y: .03, z: .04 }); for (const x of [-.13, .13]) q.at({ x, y: .03, z: .04 }, () => bowl(q)); }],
  basket: [(q) => { q.add(cyl(.13, .17, .16, 8, 0), '#c8904a', 'knit', { x: .02, y: -.22 }); q.add(torus(.15, .012, 3, 6, PI), WOOD, 'wood', { x: .02, y: -.15 }); for (let i = 0; i < 3; i++) q.add(tubeWall(.03, .18, 4), i & 1 ? W : '#4aa850', 'satin', { x: -.04 + i * .055, y: -.08, rz: .3 - i * .3 }); }],
  gloves: [(q) => { for (const s of [-1, 1]) q.at({ x: .1 * s, y: .06, z: .06, rz: -.15 * s }, () => { q.add(box(.15, .19, .08, 0), '#e8962e', 'leather', { y: .04 }); q.add(box(.12, .07, .08, 0), '#a85a20', 'leather', { y: -.09 }); q.add(box(.05, .1, .06, 0), '#e8962e', 'leather', { x: -.09 * s, y: .02, rz: .5 * s }); }); q.add(box(.24, .15, .02, 0), '#1f6f6b', 'satin', { y: -.03, z: .13, rx: -.3 }); }],
  gong: [(q) => q.add(cyl(.18, .18, .028, 12, 0), GOLD, 'gold', { y: -.12, z: .04, rx: H }), HOLD.gong[3]],
  ladder: [(q) => { q.at({ z: .24, rx: -.12 }, () => { for (const s of [-1, 1]) q.add(box(.05, 2.5, .05, 0), WOOD, 'wood', { x: .24 * s, y: 1.22 }); for (let i = 0; i < 4; i++) q.add(box(.46, .04, .05, 0), WOOD, 'wood', { y: .4 + i * .5 }); }); for (const s of [-1, 1]) q.add(box(.045, 2.5, .045, 0), WOOD, 'wood', { x: .24 * s, y: 1.22, z: .95, rx: .26 }); }],
  crate: [(q) => { q.add(box(.42, .2, .28, 0), '#5a9ac0', 'satin', { y: .06, z: .08 }); for (const x of [-.13, 0, .13]) { q.add(box(.1, .16, .1, 0), W, 'gloss', { x, y: .2, z: .08 }); q.add(box(.06, .05, .06, 0), RED, 'satin', { x, y: .3, z: .08 }); } }],
  candied: [(q) => { stick(q, 1.2, .018, WOOD, { y: .2 }); q.add(cyl(.1, .1, .3, 6, 0), '#e8c878', 'knit', { y: .83 }); for (const ry of [-.8, .2, 1.2, 2.2]) q.at({ ry }, () => q.add(box(.06, .06, .18, 0), RED, 'gloss', { y: .91, z: .15, rx: -.4 })); }],
  skewers: [(q) => { for (const x of [-.035, .035]) { q.add(tubeWall(.005, .34, 4), WOOD, 'wood', { x, z: .12, rx: H }); for (let i = 0; i < 3; i++) q.add(box(.04, .034, .05, 0), i & 1 ? RED : '#a8482a', 'gloss', { x, z: .1 + i * .067 }); } }],
  quilt: [bowl, (q) => { for (const x of [-.012, .012]) q.add(tubeWall(.007, .3, 4), WOOD, 'wood', { x, y: -.03, z: .1, rx: 1.15 }); }, (q) => q.add(deform(new THREE.LatheGeometry([[.44, .46], [.43, .94], [.22, 1.13]].map(([r, y]) => new THREE.Vector2(r, y)), 10, OPEN, PI * 2 - OPEN * 2), drape), '#2f7f8c', 'fabric')],
};

const T = new Float32Array(N), M = new Float32Array(NB * 16), G = { ph: 0, t: 0, sp: 0, blink: 1, talk: 0 }, AT = { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, vL = new THREE.Vector3(), vR = new THREE.Vector3(), inv = new THREE.Matrix4(), tr = new THREE.Matrix4();
// 道具的简版和近景共用选料，扇骨、旗杆和纸面分开看。
function heldFinish(name, s) {
  if (s === 'wood' || s === 'metal' || s === 'gold') return s;
  if (name === 'flag' || name === 'pigeonflag') return s === 'satin' ? 'wood' : surfaces.linen;
  if (name === 'fans') return surfaces.silk;
  if (name === 'fan' || name === 'foldfan' || name === 'carton' || name === 'cardboard' || name === 'newspaper') return surfaces.paper;
  return s;
}
/** 把 name 这样东西加进 k：spec 是拿的人（胖的人手伸得远一点），look 是谁（有的人有自己的定稿家伙） */
export function hold(k, name, spec, look = '', near = false) {
  const slim = !(near && look === 'player' && name === 'quilt') && (!!spec.frame || neighbour(look.split(':')[1] || look)), /* 毯子要裹住背包、露出褶子，近处用细的那条 */ own = !slim && ownProp(look, name), h0 = HOLD[name], h = spec.frame && look === 'clerk' && name === 'greens' ? ['L', 'count', books, h0[2]] : spec.frame && look === 'wang' && name === 'chopsticks' ? ['R', 'cook', HOLD.bowl[3], ladle] : slim && light[name] ? [h0[0], h0[1], ...light[name]] : own && h0 ? [h0[0], h0[1], own, name === 'fans' ? own : h0[3]] : h0; if (!h) throw new Error('没有这样东西：' + name); const act = h[1] || Object.keys(ACTS).find((a) => ACTS[a].hold === name); pose(act, 0, T, spec.frame); T[8 + 3] = 0; // 不带歪头
  const one = { scale: 1, bulk: spec.bulk, frame: spec.frame, head: 1, tail: spec.tail && h[0] !== 'F' }; solve(T, G, AT, one, M, 0); follow(M, 0, B.handL, ...PALM.L(spec), vL); follow(M, 0, B.handR, ...PALM.R(spec), vR);
  const on = (bone, v, fn) => { inv.fromArray(M, bone * 16).invert(); if (v) inv.multiply(tr.makeTranslation(v.x, v.y, v.z)); // 舞扇以自然垂手时的手心为准，扇骨往外放。左右手再怎么摆，扇柄始终握在掌中。
    if (v && spec.frame) {
      const hand = spec.frame.hand, right = bone === B.handR;
      // 杯子夹在指间，盘和账本搭在手掌上，碗底给棕熊厚手套留出地方。筷子柄要从掌心穿过。
      let up = 0, z = 0;
      if (name === 'bowl' && !right) { up = hand; z = hand; }
      if (name === 'tray') up = hand;
      if (name === 'newspaper') { up = HAND.paper.lower; z = HAND.paper.front; }
      if (name === 'sheet') z = -HAND.cloth.front;
      if (name === 'brush' && right) z = HAND.brush;
      if (name === 'crate') { up = HAND.crate.lift; z = HAND.crate.front; }
      if (fn === books || name === 'abacus') { up = hand; z = hand; }
      if (fn === HOLD.bowl[3]) { up = .03; z = -.1; }
      if (name === 'rag' || name === 'icecup') z = hand;
      // 勺头偏向手外侧，让开脸。柄仍然经过拳心，开锁用的小钩也是从手心伸出去的。
      if (fn === ladle) inv.multiply(tr.makeRotationZ(-Math.atan2(hand, spec.frame.low)));
      inv.multiply(tr.makeTranslation(0, up, z));
    }
    if (slim && !spec.frame && name === 'fans') {
      const left = bone === B.handL, s = left ? 1 : -1, [x, y, z] = (left ? PALM.L : PALM.R)(spec), g = FAN_GRIP;
      inv.makeRotationX(g.pitch).multiply(tr.makeRotationZ(-s * g.tilt)).setPosition(x + s * g.out, y + g.up, z + g.front);
    }
    const add = k.add; k.add = (g, c, s, o = {}) => add.call(k, g, c, heldFinish(name, s), { ao: .3, ...o, bone }); try { k.at(inv.clone(), fn); } finally { delete k.add; } };
  if (spec.frame && name === 'scale') {
    // 粗手套抓住秤的提环，横杆和两个盘子都要低于指尖。
    const d = HAND.scale;
    on(B.handL, vL, (q) => {
      stick(q, d.grip * 2, d.handle, GOLD, { y: -d.grip });
      stick(q, d.arm, d.handle, WOOD, { y: -2 * d.grip, rz: H });
      for (const x of [-d.side, d.side]) {
        stick(q, d.drop, d.handle / 2, GOLD, { x, y: -2 * d.grip - d.drop / 2 });
        q.add(cyl(d.radius, d.radius / 2, d.radius / 2, 8, 0), GOLD, 'gold', { x, y: -2 * d.grip - d.drop });
      }
    });
    on(B.handR, vR, h[3]); return;
  }
  if (spec.frame && name === 'drum') for (const side of [-1, 1]) {
    const d = HAND.drum;
    on(side > 0 ? B.handL : B.handR, side > 0 ? vL : vR, (q) => q.at({ rx: -d.angle, rz: -side * d.inward }, () => {
      stick(q, d.length, d.radius, WOOD, { y: -d.length / 4 });
      q.add(sphere(d.tip, 6, 4), RED, 'paint', { y: -d.length * 3 / 4 });
    }));
  }
  if (h[0] === 'F') on(FLOOR, null, h[2]); else if (h[0] === 'M') on(B.handR, vL.clone().add(vR).multiplyScalar(.5), h[2]); else { const r = h[0] === 'R'; on(r ? B.handR : B.handL, r ? vR : vL, h[2]); if (h[3]) on(r ? B.handL : B.handR, r ? vL : vR, h[3]); } if (h[4]) on(B.chest, null, h[4]);
}
export const HOLDS = Object.keys(HOLD);
