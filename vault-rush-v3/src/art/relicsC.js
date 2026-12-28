// 最后六件老物件的初稿模型：点唱机、老发动机、钢琴、不倒翁、龙头、大白鹅。尺寸、节点、原点照 GPT 的任务表（gpt/jobs.json），定稿放进 art/gpt/ 就自动换上。
//   relicPartC(id, 块)  一块的几何：jukebox 'body' 'disc' · engine 'body' 'flywheel' · piano 'body' 'keyA..C' · tumbler 'body' · dragon 'body' 'jaw' 'whiskerL/R' 'tail' · goose 'body' 'neck' 'wingL/R' 'legL/R'
//                       会动的块绕自己的原点转，摆在 PART_AT_C 写的地方。dragon 'tail' 是一节尾巴，长 TAIL_LEN，口朝前（+Z），几节接成一条
//   MAKE_C[id](k)       整件画进一个 Kit，给 art/relics.js 的 relicGeo 用
//   SHAPE_C             尺寸、绑车顶的摆法、手抱在哪，写法同 RELIC_SHAPE
// 单位米，原点在底面正中，脸朝 +Z；几何是缓存的共享件，谁也不许 dispose、不许改顶点
import { box, taper, soft, cyl, ring, sphere, lathe, extrude, tube, horn, torus, capsule, deform, withDetail, cachedGeo } from './kit.js';
import { geoOf } from './gpt/index.js';

const PI = Math.PI, H = PI / 2, NOE = { ao: 0 }, INK = '#2a1d1a', CREAM = '#fff3d8', GOLD = '#ffc23a', RED = '#d3301c', WOOD = '#8a4a2c', DWOOD = '#5a3222', TEAL = '#1f8f88', PINK = '#f2788c', IVORY = '#fdf0d2', GREEN = '#1f5a45';
const AU = [.25, 1, 0], CU = [.3, 1, 0];

export const SHAPE_C = {
  jukebox: { size: [1, 1.6, .7],    roof: [0, .36, -.2, H, PI],  grip: null },          // 平躺着绑，灯朝天
  engine:  { size: [1.2, .9, .8],   roof: [0, 0, 0, 0, H],      grip: null },
  piano:   { size: [1.6, 1.4, .8],  roof: [0, 0, 0, 0, PI],     grip: null },
  tumbler: { size: [.9, 1.2, .9],   roof: [0, 0, 0, 0, PI],     grip: null },
  dragon:  { size: [1.2, 1.1, 2],   roof: [0, 0, .1, 0, 0],     grip: [.42, .3] },     // 脸朝车头
  goose:   { size: [.6, 1.1, .9],   roof: [0, 0, 0, 0, PI],     grip: [.24, .42] },    // 脸朝后，瞪着追车的
};
/** 会动的块摆在哪。和任务表里的 pivot 一一对上 */
export const PART_AT_C = {
  jukebox: { disc: [0, 1.05, .2] },
  engine:  { flywheel: [.5, .42, 0] },
  piano:   { keyA: [-.45, .74, .12], keyB: [.1, .74, .12], keyC: [.5, .74, .12] },
  tumbler: {},
  dragon:  { jaw: [0, .42, -.1], whiskerL: [.3, .5, .8], whiskerR: [-.3, .5, .8] },
  goose:   { neck: [0, .48, .18], wingL: [.2, .52, 0], wingR: [-.2, .52, 0], legL: [.1, .26, -.04], legR: [-.1, .26, -.04] },
};
/** 龙尾巴一节多长 */
export const TAIL_LEN = .42;

// ---------------------------------------------------------------- 点唱机：圆顶木柜子，三圈彩灯管，正中一张黑胶
function jukeBody(k) {
  const arch = (w, h, r) => [[-w, 0], [w, 0], ...Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * PI; return [Math.cos(a) * r, h + Math.sin(a) * r]; })];
  k.add(extrude(arch(.44, 1.12, .44), .56, .03), WOOD, 'polished', { y: .06, z: -.04 }); k.add(soft(.98, .14, .68, .03), DWOOD, 'polished', { y: .12 }); for (const s of [1, -1]) for (const z of [.24, -.24]) k.add(cyl(.05, .07, .06, 10, 0), DWOOD, 'polished', { x: s * .4, y: .03, z, ao: 0 });
  const pipe = (r, c, z) => k.add(tube([[-r, .24, z], [-r, .7, z], [-r, 1.1, z], ...Array.from({ length: 7 }, (_, i) => { const a = PI - ((i + 1) / 8) * PI; return [Math.cos(a) * r, 1.12 + Math.sin(a) * r, z]; }), [r, 1.1, z], [r, .7, z], [r, .24, z]], .034, 26, 7), c, 'lit', NOE);
  pipe(.435, '#ffc83a', .27); pipe(.365, '#6fd0d8', .275); pipe(.3, '#ff7a86', .27); // 三圈灯管
  k.add(extrude(arch(.262, 1.08, .262), .02, 0), '#16302c', 'gloss', { y: 0, z: .245, ao: 0 });
  k.add(soft(.56, .1, .16, .02), WOOD, 'polished', { y: .8, z: .3, rx: .35, ao: 0 }); for (let i = 0; i < 7; i++) k.add(box(.058, .03, .1, .006), IVORY, 'satin', { x: -.21 + i * .07, y: .862, z: .325, rx: .35, ao: 0 }); // 一排琴键样的按钮
  k.add(sphere(.075, 12, 6), GOLD, AU, { y: .3, z: .27, sz: .5, ao: 0 }); for (let i = 0; i < 7; i++) { const a = (i / 6) * PI; k.add(taper(.05, .27, .02, .016, .02, 0), GOLD, AU, { x: Math.cos(a) * .2, y: .3 + Math.sin(a) * .2, z: .27, rz: a - H, ao: 0 }); } // 喇叭布上一个太阳
  for (const y of [.36, 1.02]) for (const s of [1, -1]) k.add(soft(.1, .09, .1, .02), GOLD, AU, { x: s * .43, y, z: .29, ao: 0 }); for (const x of [-.07, 0, .07]) k.add(soft(.06, .2, .16, .02), GOLD, AU, { x, y: 1.52, z: .24, rz: -x * 1.6, ao: 0 }); // 金箍、顶上三道金爪
}
function jukeDisc(k) { k.add(cyl(.16, .16, .016, 20, 0), '#1b1618', 'gloss', { z: .075, rx: H, ao: 0 }); k.add(cyl(.055, .055, .02, 12, 0), RED, 'satin', { z: .08, rx: H, ao: 0 }); k.add(box(.09, .012, .008, 0), CREAM, 'satin', { x: .1, z: .086, ao: 0 }); k.add(sphere(.012, 6, 5), GOLD, AU, { z: .09, ao: 0 }); }

// ---------------------------------------------------------------- 老发动机：绿漆机身，四只圆缸盖，两根铜管，右边一只红辐条大飞轮
function engineBody(k) {
  for (const s of [1, -1]) k.add(soft(1.02, .1, .13, .02), WOOD, 'polished', { x: -.06, y: .1, z: s * .27 }); for (const x of [-.44, .3]) k.add(soft(.13, .1, .74, .02), DWOOD, 'polished', { x, y: .05, ao: .1 }); // 木托架
  k.add(soft(.86, .4, .52, .07, 3), GREEN, 'paint', { x: -.06, y: .36 }); k.add(soft(.8, .06, .46, .02), '#9a8a6a', 'metal', { x: -.06, y: .565, ao: 0 });
  for (let i = 0; i < 4; i++) { k.add(cyl(.098, .098, .05, 14, 0), '#8c7a5a', 'metal', { x: -.36 + i * .2, y: .6, ao: 0 }); k.add(lathe([[0, 0], [.092, 0], [.098, .03], [.092, .09], [.06, .125], [0, .135]], 14, 0, { smooth: true }), '#6f9a2c', 'paint', { x: -.36 + i * .2, y: .62, ao: 0 }); } // 四只缸盖
  k.add(cyl(.05, .05, .3, 12, 0), '#6a5440', 'metal', { x: -.45, y: .72, z: -.1, ao: 0 }); k.add(ring(.07, .044, .045, 12, 0), '#8c7a5a', 'metal', { x: -.45, y: .875, z: -.1, ao: 0 }); // 排气管，口是敞着的
  k.add(cyl(.13, .13, .05, 20, 0), CREAM, 'satin', { x: -.06, y: .38, z: .265, rx: H, ao: 0 }); k.add(torus(.133, .02, 6, 20), GOLD, AU, { x: -.06, y: .38, z: .285, ao: 0 }); k.add(box(.018, .1, .012, 0), INK, 'satin', { x: -.035, y: .4, z: .296, rz: -.7, ao: 0 }); k.add(sphere(.02, 7, 5), INK, 'gloss', { x: -.06, y: .38, z: .295, ao: 0 }); // 表
  for (const s of [1, -1]) { const x = -.06 + s * .28; k.add(tube([[x, .47, .24], [x, .47, .34], [x + s * .02, .42, .37], [x + s * .06, .3, .37], [x + s * .1, .24, .34], [x + s * .1, .22, .24]], .046, 12, 8), '#e07a3c', CU, NOE); k.add(torus(.052, .016, 5, 12), GOLD, AU, { x, y: .47, z: .27, ao: 0 }); } // 两根粗铜管
  for (const [x, y, z, w] of [[-.46, .52, .24, .1], [.32, .22, .255, .08], [.33, .53, .2, .07]]) k.add(sphere(w * .6, 7, 5), '#b8c0b4', 'metal', { x, y, z, sz: .25, sy: .6, ao: 0 }); // 磨秃了漆的地方
  k.add(cyl(.03, .03, .16, 8, 0), '#6a5440', 'metal', { x: .42, y: .42, rz: H, ao: 0 }); k.add(deform(sphere(.035, 8, 7), (v) => { if (v.y > 0) { v.x *= 1 - v.y * 22; v.z *= 1 - v.y * 22; v.y *= 1.7; } }), '#1c1512', 'gloss', { x: -.2, y: .075, z: .35, ao: 0 }); // 一滴油
}
function engineWheel(k) { k.add(ring(.37, .3, .11, 22, 0), '#8f8576', 'metal', { rz: H, ao: 0 }); k.add(ring(.378, .35, .05, 22, 0), '#c0b49c', 'metal', { rz: H, ao: 0 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.add(taper(.05, .27, .075, .04, .055, 0), RED, 'paint', { y: Math.cos(a) * .17, z: Math.sin(a) * .17, rx: a, ao: 0 }); } k.add(cyl(.07, .06, .14, 12, 0), GOLD, AU, { rz: H, ao: 0 }); }

// ---------------------------------------------------------------- 钢琴：黑漆立式，黄铜烛台，三个琴键自己会动；角上磕掉一块漆
function pianoBody(k) {
  const BK = '#241820', EDGE = '#a8642e'; k.add(soft(1.5, 1.24, .4, .03), BK, 'paint', { y: .72, z: -.18 }); k.add(soft(1.58, .1, .52, .04, 2), BK, 'paint', { y: 1.35, z: -.13 });
  k.add(box(1.2, .34, .02, .01), '#33232c', 'gloss', { y: 1.08, z: .03, ao: 0 }); for (const y of [.9, 1.26]) k.add(box(1.24, .014, .012, 0), EDGE, AU, { y, z: .035, ao: 0 }); for (const s of [1, -1]) k.add(box(.014, .36, .012, 0), EDGE, AU, { x: s * .62, y: 1.08, z: .035, ao: 0 });
  k.add(soft(1.5, .09, .42, .03), BK, 'paint', { y: .66, z: .18 }); for (const s of [1, -1]) k.add(soft(.12, .22, .42, .04, 2), BK, 'paint', { x: s * .7, y: .77, z: .17, ao: .1 }); // 键盘台
  for (let i = 0; i < 17; i++) { const x = -.6 + i * .075, own = [-.45, .1, .5].some((q) => Math.abs(q - x) < .05); if (!own) k.add(box(.068, .035, .24, .005), IVORY, 'satin', { x, y: .727, z: .25, ao: 0 }); if (i % 7 !== 2 && i % 7 !== 6 && i < 16) k.add(box(.034, .035, .14, 0), INK, 'gloss', { x: x + .0375, y: .755, z: .2, ao: 0 }); }
  for (const s of [1, -1]) { k.add(lathe([[0, 0], [.05, 0], [.062, .08], [.045, .16], [.075, .32], [.06, .46], [.075, .5], [0, .5]], 12, 0, { smooth: true }), BK, 'paint', { x: s * .66, y: .1, z: .3, ao: .1 }); for (const z of [.3, -.28]) k.add(sphere(.05, 9, 7), GOLD, AU, { x: s * .66, y: .05, z, ao: 0 }); // 腿、小轮子
    k.add(tube([[s * .42, 1.04, .04], [s * .42, 1.0, .1], [s * .42, 1.05, .13]], .012, 6, 5), GOLD, AU, NOE); k.add(lathe([[0, 0], [.03, 0], [.05, .02], [.03, .03], [.042, .09], [.03, .09], [0, .03]], 10, 0), GOLD, AU, { x: s * .42, y: 1.05, z: .13, ao: 0 }); k.add(capsule(.026, .03, 2, 7), GOLD, AU, { x: s * .09, y: .12, z: .08, rx: H - .2, sx: 1.2, ao: 0 }); } // 烛台、踏板
  k.add(sphere(.05, 8, 6), '#d08a4a', 'wood', { x: .77, y: 1.36, z: .1, sz: .9, ao: 0 }); k.add(torus(.1, .006, 4, 18), '#5a3a34', 'satin', { x: .3, y: 1.402, z: -.12, rx: H, ao: 0 }); // 磕掉漆的角、一圈杯子印
}
const pianoKey = (k) => k.add(box(.068, .04, .26, .005), IVORY, 'satin', { z: .12, ao: 0 });

// ---------------------------------------------------------------- 不倒翁：大半个圆球底，白胡子寿星，肚子上一块空白圆牌
function tumblerBody(k) {
  const out = [[0, 0], [.16, .02], [.3, .085], [.4, .2], [.445, .36], [.43, .52], [.375, .66], [.33, .72]]; k.add(lathe(out, 24, 0, { smooth: true }), '#c81f1a', 'paint', { ao: .15 });
  k.add(deform(sphere(.335, 18, 13), (v) => { v.y = v.y * 1.02; v.z *= .97; }), '#f2a878', 'vinyl', { y: .855, ao: .1 }); // 头
  k.add(torus(.35, .03, 6, 24), GOLD, AU, { y: .7, rx: H, ao: 0 });
  for (const s of [1, -1]) { k.add(tube([[s * .24, .955, .22], [s * .16, 1.0, .285], [s * .07, .965, .315]], .028, 8, 6), '#fbf4e6', 'fur', NOE); k.add(tube([[s * .17, .885, .285], [s * .125, .91, .31], [s * .08, .885, .322]], .012, 7, 5), '#5a2a1c', 'gloss', NOE); // 白眉、笑眼
    k.add(sphere(.055, 9, 7), '#ff7f74', 'vinyl', { x: s * .2, y: .82, z: .245, sz: .5, ry: s * .6, ao: 0 }); k.add(sphere(.055, 8, 6), '#f2a878', 'vinyl', { x: s * .335, y: .87, z: .02, sx: .6, ao: 0 }); k.add(horn([[s * .01, .8, .33], [s * .1, .775, .33], [s * .2, .74, .28], [s * .25, .765, .24]], .036, .012, 9, 6), '#fbf4e6', 'fur', NOE);
    k.add(deform(sphere(.12, 11, 9), (v) => { v.y *= 1.5; v.z *= 1.1; }), '#c81f1a', 'paint', { x: s * .38, y: .58, z: .12, rz: s * .25, ao: .1 }); k.add(torus(.075, .022, 5, 12), GOLD, AU, { x: s * .4, y: .455, z: .2, rx: H + .4, ao: 0 }); } // 腮红、耳朵、八字胡、两只袖子
  k.add(sphere(.04, 9, 7), '#f59078', 'vinyl', { y: .855, z: .33, ao: 0 }); k.add(deform(sphere(.17, 14, 10), (v) => { v.z *= .5; if (v.y < 0) { v.y *= 1.25; v.x *= 1 + v.y * 1.4; } }), '#fbf4e6', 'fur', { y: .7, z: .28, ao: 0 }); k.add(sphere(.036, 9, 6), '#a81f1a', 'gloss', { y: .765, z: .345, sz: .5, ao: 0 }); // 鼻子、胡子、嘴
  k.at({ y: .41, z: .432, rx: -.02 }, () => { k.add(cyl(.17, .17, .02, 22, 0), CREAM, 'satin', { rx: H, ao: 0 }); k.add(torus(.172, .02, 6, 22), GOLD, AU, NOE); }); // 空白的牌子
  for (const s of [1, -1]) k.add(torus(.045, .012, 5, 10, PI * 1.5), GOLD, AU, { x: s * .27, y: .4, z: .36, ry: s * .65, ao: 0 });
}

// ---------------------------------------------------------------- 龙头：纸扎的，大鼓眼、金鹿角、一排方牙，两根须是弹簧
function dragonBody(k) {
  k.add(deform(sphere(1, 18, 13), (v) => { const f = Math.max(0, v.z); v.x *= .43 - f * .04; v.y = v.y * .33 + (v.y > 0 ? f * -.03 : 0); v.z *= .46; if (v.y < -.12) v.y = -.12 + (v.y + .12) * .45; }), RED, 'paint', { y: .67, z: -.1, ao: .25 }); // 脑袋
  k.add(deform(soft(.66, .27, .62, .13, 4), (v) => { v.x *= 1 + v.z * .28; }), RED, 'paint', { y: .6, z: .4, ao: .12 }); // 上嘴
  k.add(tube([[-.34, .5, .05], [-.37, .47, .4], [-.3, .47, .68], [0, .47, .745], [.3, .47, .68], [.37, .47, .4], [.34, .5, .05]], .034, 22, 7), GOLD, AU, NOE); for (let i = 0; i < 7; i++) { const a = (i - 3) / 3; k.add(soft(.085, .1, .05, .014), IVORY, 'gloss', { x: a * .27, y: .43, z: .7 - a * a * .055, ry: a * .35, ao: 0 }); } // 金嘴边、方牙
  k.add(box(.56, .02, .5, .01), '#7a1420', 'satin', { y: .452, z: .38, ao: 0 });
  for (const s of [1, -1]) {
    k.add(sphere(.115, 12, 9), '#e8482c', 'paint', { x: s * .13, y: .7, z: .63, sy: .85, ao: 0 }); k.add(torus(.062, .024, 6, 14), GOLD, AU, { x: s * .135, y: .735, z: .715, rx: -.55, ao: 0 }); k.add(sphere(.045, 8, 6), '#4a1014', 'matte', { x: s * .135, y: .73, z: .71, ao: 0 }); // 朝天鼻孔
    k.add(sphere(.155, 14, 11), '#fffaf0', 'gloss', { x: s * .2, y: .87, z: .2, ao: 0 }); k.add(sphere(.062, 11, 8), INK, 'gloss', { x: s * .19, y: .875, z: .325, sz: .55, ao: 0 }); k.add(sphere(.02, 6, 5), '#ffffff', 'lit', { x: s * .17, y: .905, z: .355, ao: 0 }); k.add(torus(.15, .026, 6, 16, PI * 1.05), GOLD, AU, { x: s * .2, y: .885, z: .215, rz: -.08, ao: 0 }); // 鼓眼、金眼眶
    for (let i = 0; i < 3; i++) k.add(cyl(.004, .014, .1, 5, 0), INK, 'satin', { x: s * (.27 + i * .045), y: 1.0 - i * .04, z: .27, rz: s * (-.5 - i * .35), rx: .5, ao: 0 }); // 长睫毛
    k.add(horn([[s * .13, .93, -.1], [s * .17, 1.02, -.16], [s * .25, 1.09, -.2]], .05, .032, 7, 8), GOLD, AU, NOE); k.add(horn([[s * .165, 1.0, -.145], [s * .12, 1.08, -.1]], .036, .026, 4, 7), GOLD, AU, NOE); k.add(sphere(.034, 8, 6), GOLD, AU, { x: s * .25, y: 1.075, z: -.2, ao: 0 }); k.add(sphere(.03, 8, 6), GOLD, AU, { x: s * .12, y: 1.075, z: -.1, ao: 0 }); // 鹿角
    k.add(deform(sphere(.12, 10, 8), (v) => { v.z *= .4; v.y *= 1.35; }), RED, 'paint', { x: s * .42, y: .86, z: -.12, rz: s * -.8, ao: 0 }); k.add(deform(sphere(.075, 8, 6), (v) => { v.z *= .4; v.y *= 1.35; }), s > 0 ? '#ffd8a0' : PINK, 'cloth', { x: s * .425, y: .86, z: -.075, rz: s * -.8, ao: 0 }); // 耳朵，左边补过一块布
    for (const [y, z, l, c, a] of [[.86, -.42, .46, GOLD, .5], [.64, -.48, .5, TEAL, .08], [.44, -.42, .42, GOLD, -.4]]) k.add(deform(capsule(.085, l, 3, 8), (v) => { const t = (v.y + l / 2 + .085) / (l + .17); v.x *= .55; v.z = v.z * (1.15 - t * .7) + Math.sin(t * PI) * .05; }), c, 'cloth', { x: s * (.34 + (l - .4) * .3), y: y + a * .16, z: z - .02, rx: -H + a, rz: 0, ry: s * -.35, ao: 0 }); // 三瓣火苗鬃
  }
  k.add(sphere(.05, 9, 7), GOLD, AU, { y: .96, z: .2, sz: .6, ao: 0 }); for (let i = 0; i < 3; i++) k.add(taper(.09, .11, .05, .03, .02, .01), GOLD, 'satin', { y: .99 - i * .035, z: -.1 - i * .17, rx: -.4, ao: 0 }); // 额珠、脊上几片鳍
  k.add(ring(.31, .27, .12, 18, .01), GOLD, AU, { y: .5, z: -.6, rx: H, ao: 0 }); k.add(cyl(.3, .27, .32, 16, 0), '#b8261a', 'cloth', { y: .52, z: -.44, rx: H, ao: .1 }); // 后头的圆口
  k.add(cyl(.028, .028, .42, 8, 0), WOOD, 'wood', { y: .22, z: -.2, ao: 0 }); k.add(sphere(.045, 8, 6), GOLD, AU, { y: .04, z: -.2, ao: 0 }); // 举着的木把
}
/** 下巴。原点在嘴角的轴上，往前伸 */
function dragonJaw(k) {
  k.add(deform(soft(.56, .16, .72, .075, 3), (v) => { v.y -= Math.max(0, .2 - v.z) * .02; v.x *= 1 - Math.max(0, v.z) * .22; }), RED, 'paint', { y: -.2, z: .42, ao: .15 }); k.add(tube([[-.28, -.06, .06], [-.27, -.12, .4], [-.2, -.125, .72], [0, -.125, .79], [.2, -.125, .72], [.27, -.12, .4], [.28, -.06, .06]], .03, 18, 7), GOLD, AU, NOE);
  for (const s of [1, -1]) { k.add(box(.05, .2, .16, .02), RED, 'paint', { x: s * .27, y: -.08, z: .06, ao: 0 }); k.add(sphere(.05, 8, 6), GOLD, AU, { x: s * .31, z: .0, sx: .6, ao: 0 }); }
  k.add(deform(soft(.28, .05, .62, .024, 3), (v) => { v.y += Math.sin((v.z + .31) * 3.2) * .05 - Math.max(0, v.z - .12) * .35; }), PINK, 'gloss', { y: -.1, z: .5, ao: 0 }); // 伸出来的舌头
}
/** 一根弹簧须，头上一只小黄球 */
const whisker = (s) => (k) => { const p = [[-s * .12, .01, -.03]]; for (let i = 0; i <= 20; i++) { const t = i / 20, a = t * PI * 6; p.push([s * (.02 + t * .2) + Math.cos(a) * .032, Math.sin(a) * .032 - t * t * .1, .02 + t * .07]); } k.add(tube(p, .01, 26, 3), '#8c5a34', 'metal', NOE); k.add(sphere(.05, 10, 8), GOLD, AU, { x: s * .235, y: -.11, z: .1, ao: 0 }); };
/** 一节龙尾巴：红布筒，中间一道竹箍，背上一片鳍 */
function dragonTail(k) { const L = TAIL_LEN; k.add(deform(cyl(.225, .225, L, 12, 0), (v) => { v.z *= 1.04; }), '#d8301e', 'cloth', { z: -L / 2, rx: H, ao: .1 }); for (const z of [-.03, -L + .03]) k.add(torus(.23, .024, 5, 12), GOLD, 'satin', { z, ao: 0 }); k.add(taper(.05, .17, .2, .03, .06, .01), TEAL, 'cloth', { y: .29, z: -L / 2, rx: -.3, ao: 0 }); for (const s of [1, -1]) k.add(sphere(.06, 7, 5), GOLD, 'satin', { x: s * .215, z: -L / 2, sx: .3, ao: 0 }); }

// ---------------------------------------------------------------- 大白鹅：一脸不高兴，系着蓝领巾
function gooseBody(k) { k.add(deform(sphere(1, 16, 12), (v) => { const b = Math.max(0, -v.z); v.x *= .235 - b * .06; v.y = v.y * (.21 - b * .06) + b * b * .12; v.z *= .36; }), '#fffaf0', 'fur', { y: .47, z: .0, ao: .2 }); k.add(deform(sphere(.09, 9, 7), (v) => { v.z *= 1.4; v.y *= .7; }), '#fffaf0', 'fur', { y: .6, z: -.35, rx: .5, ao: 0 }); }
/** 脖子和头。原点在脖子根 */
function gooseNeck(k) {
  k.add(horn([[0, -.06, -.02], [0, .1, .01], [0, .26, .0], [0, .42, .01]], .13, .085, 9, 12), '#fffaf0', 'fur', NOE); k.add(deform(sphere(.125, 14, 11), (v) => { v.z *= 1.12; }), '#fffaf0', 'fur', { y: .48, z: .03, ao: 0 });
  k.add(torus(.135, .042, 7, 16), '#4a5a9a', 'cloth', { y: .08, z: .0, rx: H - .15, ao: 0 }); k.add(sphere(.032, 8, 6), GOLD, AU, { y: .06, z: .17, ao: 0 }); for (const s of [1, -1]) k.add(deform(sphere(.055, 8, 6), (v) => { v.z *= .5; }), '#4a5a9a', 'cloth', { x: s * .05, y: .12, z: -.17, rz: s * .6, ao: 0 }); // 领巾
  k.add(deform(sphere(.075, 12, 9), (v) => { v.y *= .55; v.z *= 1.5; v.x *= .95; }), '#ff9a1f', 'gloss', { y: .45, z: .17, rx: .12, ao: 0 }); k.add(tube([[-.066, .445, .13], [-.04, .438, .24], [0, .436, .275], [.04, .438, .24], [.066, .445, .13]], .006, 10, 4), '#a84f10', 'satin', NOE);
  for (const s of [1, -1]) { k.add(sphere(.026, 9, 7), INK, 'gloss', { x: s * .072, y: .51, z: .115, sz: .6, ao: 0 }); k.add(sphere(.008, 5, 4), '#ffffff', 'lit', { x: s * .068, y: .52, z: .133, ao: 0 }); k.add(capsule(.013, .07, 2, 6), '#c9b28a', 'fur', { x: s * .066, y: .55, z: .125, rz: H + s * .55, ao: 0 }); } // 倒八字眉
}
const gooseWing = (s) => (k) => k.add(deform(sphere(1, 11, 9), (v) => { const b = Math.max(0, -v.z); v.x *= .05; v.y = v.y * (.13 - b * .04) - .1 + b * .05; v.z = v.z * .26 - .04; }), (x, y, z) => (z < -.2 ? '#e8dcc4' : '#fffaf0'), 'fur', { x: s * .045, rz: s * .12, ao: 0 });
const gooseLeg = (k) => { k.add(cyl(.024, .03, .22, 8, 0), '#ff9a1f', 'satin', { y: -.11, ao: 0 }); k.add(deform(soft(.17, .035, .22, .014), (v) => { v.x *= .75 + v.z * 2; }), '#ff9a1f', 'satin', { y: -.242, z: .07, ao: 0 }); };

const DRAW = {
  jukebox: { body: jukeBody, disc: jukeDisc }, engine: { body: engineBody, flywheel: engineWheel }, piano: { body: pianoBody, keyA: pianoKey, keyB: pianoKey, keyC: pianoKey }, tumbler: { body: tumblerBody },
  dragon: { body: dragonBody, jaw: dragonJaw, whiskerL: whisker(1), whiskerR: whisker(-1), tail: dragonTail }, goose: { body: gooseBody, neck: gooseNeck, wingL: gooseWing(1), wingR: gooseWing(-1), legL: gooseLeg, legR: gooseLeg },
};
const LEAN = { e: .0045, lite: 1 }, BIG = { e: .011, lite: 1 }, draw = (id, n, k) => withDetail(id === 'dragon' ? BIG : LEAN, () => DRAW[id][n](k)); // 初稿也别太密：看得出圆就行。龙头有两米长，再放宽一点
/** 一块的几何：有定稿用定稿，没有用初稿（龙尾巴一直是这里画的） */
export const relicPartC = (id, node = 'body') => geoOf(id, node) || cachedGeo(`relic_${id}.${node}`, (k) => draw(id, node, k));
/** 整件画进一个 Kit。龙头不带尾巴：尾巴要会弯，由用的地方自己一节一节接 */
export const MAKE_C = Object.fromEntries(Object.keys(DRAW).map((id) => [id, (k) => { for (const n of Object.keys(DRAW[id])) { if (n === 'tail') continue; const [x, y, z] = PART_AT_C[id][n] || [0, 0, 0]; k.at({ x, y, z }, () => draw(id, n, k)); } }]));
