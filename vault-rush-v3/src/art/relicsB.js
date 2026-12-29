// 第二套老物件（假富豪那一套）的初稿模型：理发转椅、金鱼缸、蜡像。尺寸、节点、原点照 GPT 的任务表（gpt/jobs.json），定稿放进 art/gpt/ 就自动换上。
//   relicPart(id, 块)  一块的几何：chair 'body' 'seat' · fish 'body' 'water' 'fish1..3' · wax 'body' 'head' 'hat'。会动的块绕自己的原点转，摆在 PART_AT 写的地方
//   MAKE_B[id](k)      整件画进一个 Kit，给 art/relics.js 的 relicGeo 用
//   SHAPE_B            尺寸、绑车顶的摆法、手抱在哪，写法同 RELIC_SHAPE
// 单位米，原点在底面正中，脸朝 +Z；几何是缓存的共享件，谁也不许 dispose、不许改顶点
import { box, taper, soft, cyl, sphere, lathe, extrude, tube, torus, capsule, deform, cachedGeo } from './kit.js';
import { makeRng } from '../core/util.js';
import { neighbour, stillHead, waxSuit } from './neighbours.js';
import { geoOf } from './gpt/index.js';

const PI = Math.PI, H = PI / 2, NOE = { ao: 0 }, INK = '#2a1d1a', CREAM = '#fff3d8', GOLD = '#ffc23a', LEATHER = '#b32a20', CHINA = '#f7efe2', CHROME = '#c9d2d6', WAX = '#f6c79c', COAT = '#2b2430', WATER = '#58b7e0';
const AU = [.25, 1, 0], CR = [.14, 1, 0], WET = [.08, 0, 0];

export const SHAPE_B = {
  chair: { size: [.8, 1.3, 1],    roof: [0, 0, 0, 0, 0],            grip: null },
  fish:  { size: [.8, .75, .8],   roof: [0, 0, 0, 0, 0],            grip: [.36, .34] },
  wax:   { size: [.6, 1.75, .5],  roof: [0, .27, -.2, H, PI],       grip: [.26, .85] },  // 平躺着绑，脸朝天，头朝车头
};
/** 会动的块摆在哪。和任务表里的 pivot 一一对上 */
export const PART_AT = {
  chair: { seat: [0, .4, -.05] },
  fish:  { water: [0, .56, 0], fish1: [0, .32, 0], fish2: [0, .42, 0], fish3: [0, .24, 0] },
  wax:   { head: [0, 1.18, 0], hat: [0, 1.45, 0] },
};

// ---------------------------------------------------------------- 理发转椅：白瓷座像倒扣的大碗，红皮靠背带扣子，铜脚踏
function chairBase(k) {
  k.add(lathe([[0, 0], [.32, 0], [.335, .03], [.3, .075], [.2, .13], [.115, .2], [.1, .25], [0, .25]], 20, 0, { smooth: true }), CHINA, 'gloss', { z: -.05 });
  k.add(torus(.325, .014, 5, 24), GOLD, AU, { y: .035, z: -.05, rx: H, ao: 0 }); k.add(cyl(.065, .065, .22, 12, 0), CHROME, CR, { y: .33, z: -.05, ao: 0 }); k.add(cyl(.095, .085, .04, 12, 0), CHROME, CR, { y: .26, z: -.05, ao: 0 });
  k.add(tube([[.1, .3, -.05], [.2, .32, -.02], [.27, .37, .02]], .014, 6, 5), CHROME, CR, NOE); k.add(sphere(.03, 8, 6), LEATHER, 'gloss', { x: .28, y: .378, z: .025, ao: 0 }); // 升降杆
}
/** 椅面、靠背、扶手、脚踏一起转。原点是立柱顶上 */
function chairSeat(k) {
  k.add(cyl(.17, .13, .05, 14, .01), CHROME, CR, { y: .025, ao: 0 }); k.add(soft(.6, .05, .56, .02), CHINA, 'gloss', { y: .07 }); k.add(soft(.56, .15, .54, .06, 2), LEATHER, 'leather', { y: .16, z: .02 });
  k.at({ y: .22, z: -.24, rx: -.16 }, () => {
    k.add(soft(.6, .6, .06, .03), CHINA, 'gloss', { y: .28, z: -.06 }); k.add(soft(.54, .56, .15, .065, 2), LEATHER, 'leather', { y: .3, z: .02 });
    for (const [x, y] of [[-.14, .2], [.14, .2], [-.14, .42], [.14, .42], [0, .31]]) k.add(sphere(.02, 7, 5), '#7c150f', 'gloss', { x, y, z: .098, sz: .5, ao: 0 }); // 扣子
    k.both((q, s) => q.add(cyl(.012, .012, .16, 6, 0), CHROME, CR, { x: s * .08, y: .56, z: -.02, ao: 0 })); k.add(cyl(.075, .075, .34, 14, .025), LEATHER, 'leather', { y: .625, z: .01, rz: H, ao: 0 }); k.both((q, s) => q.add(cyl(.055, .055, .02, 12, 0), GOLD, AU, { x: s * .175, y: .625, z: .01, rz: H, ao: 0 })); // 圆枕
  });
  k.both((q, s) => {
    q.add(soft(.1, .07, .46, .032, 2), CHINA, 'gloss', { x: s * .345, y: .38, z: .03, ao: 0 }); q.add(soft(.075, .035, .36, .016), LEATHER, 'leather', { x: s * .345, y: .425, z: .03, ao: 0 });
    q.add(tube([[s * .3, .1, .16], [s * .345, .2, .2], [s * .345, .35, .18]], .022, 7, 6), CHROME, CR, NOE); q.add(cyl(.018, .018, .28, 6, 0), CHROME, CR, { x: s * .345, y: .24, z: -.14, ao: 0 });
    q.add(tube([[s * .2, .08, .24], [s * .2, .02, .38], [s * .2, -.2, .43]], .018, 7, 5), GOLD, AU, NOE);
  });
  k.add(taper(.5, .03, .2, .5, .2, .012), GOLD, AU, { y: -.21, z: .45, rx: -.16, ao: 0 }); for (let i = 0; i < 3; i++) k.add(box(.42, .012, .022, 0), '#8a5a1c', 'satin', { y: -.186 + (i - 1) * .009, z: .45 + (i - 1) * .055, rx: -.16, ao: 0 }); // 脚踏板三道防滑条
}

// ---------------------------------------------------------------- 金鱼缸：水是一整个不透明的蓝球，三条胖金鱼贴着表面游
function bowlBody(k) {
  const R = .365, y0 = .37; k.add(lathe([[.1, .05], [.2, .075], [.29, .15], [.345, .25], [R, y0], [.345, .47], [.3, .555], [.25, .6]], 22, 0, { smooth: true }), (x, y) => (y < .17 ? '#3f9cc9' : WATER), WET, { ao: .22 });
  k.add(lathe([[.245, .59], [.3, .6], [.315, .63], [.33, .7], [.305, .74], [.275, .72], [.255, .65]], 22, 0, { smooth: true }), '#dff4fb', WET, NOE); // 厚玻璃圈口
  k.add(deform(capsule(.032, .15, 3, 7), (v) => { v.z *= .3; const a = v.y * 3.1; v.x += (1 - Math.cos(a)) * .05; }), '#ffffff', 'lit', { x: -.24, y: .47, z: .235, rx: -.42, ry: -.75, rz: -.35, ao: 0 }); k.add(sphere(.022, 7, 5), '#ffffff', 'lit', { x: -.3, y: .36, z: .215, sz: .5, ry: -.9, ao: 0 }); // 肩上一道高光
  const r = makeRng(11), C = ['#ff8a4a', '#ffd04a', '#5fc99a', '#fff3d8', '#e8607a']; for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2 + r() * .2, y = .13 + r() * .05, q = .278 + (y - .13) * .9; k.add(sphere(.036 + r() * .012, 6, 4), C[i % 5], 'gloss', { x: Math.sin(a) * q, y, z: Math.cos(a) * q, sy: .8, ao: 0 }); } // 底下一圈彩石子
  k.add(lathe([[.17, .03], [.27, .03], [.285, .06], [.26, .1], [.18, .1]], 18, .008, { closed: true }), '#9a5f36', 'polished', NOE); for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + .5; k.add(taper(.09, .05, .09, .075, .075, .015), '#7a4526', 'polished', { x: Math.sin(a) * .235, y: .025, z: Math.cos(a) * .235, ry: a, ao: 0 }); }
}
const bowlWater = (k) => { k.add(cyl(.262, .262, .012, 20, 0), '#8fd8f2', WET, { y: .066, ao: 0 }); k.add(torus(.17, .008, 4, 18), '#c4eefb', WET, { y: .073, rx: H, ao: 0 }); };
/** 一条金鱼，头朝 +X（绕着缸顺时针游），离缸心 q 米 */
function goldfish(k, q, s) {
  k.at({ z: q, s }, () => {
    k.add(deform(sphere(.1, 11, 8), (v) => { const t = v.x / .1; v.y *= .92 - Math.max(0, -t) * .3; v.x *= 1.15; v.z *= .62; }), (x, y) => (y < -.035 ? '#ffb45a' : '#ff6a1f'), 'gloss', NOE);
    k.add(taper(.11, .13, .022, .04, .014, .006), '#ff8f3a', 'satin', { x: -.155, y: .035, rz: 1.05, ao: 0 }); k.add(taper(.11, .13, .022, .04, .014, .006), '#ff8f3a', 'satin', { x: -.155, y: -.035, rz: 2.1, ao: 0 }); // 大尾巴
    k.add(taper(.1, .07, .02, .05, .012, .006), '#ff8f3a', 'satin', { x: -.01, y: .11, rz: .25, ao: 0 }); k.add(taper(.05, .07, .018, .03, .012, .005), '#ffa552', 'satin', { x: .0, y: -.03, z: .07, rx: .9, rz: .5, ao: 0 });
    k.add(sphere(.034, 9, 7), CREAM, 'gloss', { x: .068, y: .03, z: .048, sz: .6, ao: 0 }); k.add(sphere(.017, 7, 5), INK, 'gloss', { x: .075, y: .028, z: .066, sz: .6, ao: 0 }); k.add(torus(.014, .006, 4, 8), '#d2480f', 'satin', { x: .116, y: -.012, z: .02, ry: H, ao: 0 });
  });
}

// ---------------------------------------------------------------- 蜡像：站得笔直的绅士，笑得很用力
function waxBody(k) {
  k.add(cyl(.25, .235, .06, 18, .012), GOLD, AU, { y: .03, ao: 0 }); const o = { ao: 0 };
  k.both((q, s) => { q.add(deform(soft(.12, .08, .21, .035, 2), (v) => { if (v.z > 0) v.y *= .85; }), INK, 'gloss', { x: s * .075, y: .1, z: .045, ao: 0 }); q.add(cyl(.074, .08, .42, 10, 0), '#3a3140', 'velvet', { x: s * .078, y: .32, ao: .4 }); });
  k.add(lathe([[0, .46], [.175, .46], [.2, .56], [.185, .7], [.2, .9], [.21, 1.02], [.15, 1.12], [.07, 1.15], [0, 1.15]], 16, 0, { smooth: true }), COAT, 'velvet', { sz: .82, ao: .3 }); // 礼服
  k.add(extrude([[-.095, .29], [.095, .29], [.1, .12], [0, -.12], [-.1, .12]], .02, .006), '#fffaf0', 'satin', { y: .81, z: .15, rx: -.06, ao: 0 }); for (let i = 0; i < 2; i++) k.add(sphere(.014, 6, 5), GOLD, AU, { y: .87 + i * .09, z: .176, ao: 0 });
  k.both((q, s) => { q.add(taper(.09, .1, .035, .03, .03, .01), '#e0321f', 'satin', { x: s * .05, y: 1.095, z: .165, rz: s * H, ao: 0 }); q.add(taper(.13, .36, .03, .05, .02, .01), COAT, 'velvet', { x: s * .08, y: .42, z: -.165, rx: .1, rz: PI, ao: .3 }); }); k.add(sphere(.022, 7, 5), '#b01c10', 'satin', { y: 1.095, z: .18, ...o }); // 领结、燕尾
  k.both((q, s) => { q.add(capsule(.062, .36, 3, 9), COAT, 'velvet', { x: s * .238, y: .82, rz: s * .07, ao: .3 }); q.add(cyl(.05, .05, .035, 9, 0), '#fffaf0', 'satin', { x: s * .252, y: .575, ao: 0 }); q.add(sphere(.058, 9, 7), WAX, 'gloss', { x: s * .254, y: .52, sy: 1.15, sz: .85, ao: 0 }); }); // 两手贴着裤缝
}
/** 头。原点在脖子 */
function waxHead(k) {
  const o = { ao: 0 }; k.add(deform(sphere(.215, 16, 12), (v) => { v.y *= .92; v.x *= 1.03; }), WAX, 'gloss', { y: .18, ao: .12 });
  k.both((q, s) => {
    q.add(sphere(.045, 8, 6), WAX, 'gloss', { x: s * .222, y: .165, sx: .5, ...o }); q.add(sphere(.052, 10, 8), '#fffdf6', 'gloss', { x: s * .08, y: .205, z: .176, sz: .5, ...o }); q.add(sphere(.021, 8, 6), INK, 'gloss', { x: s * .08, y: .205, z: .199, sz: .5, ...o });
    q.add(tube([[s * .04, .27, .19], [s * .085, .29, .183], [s * .13, .275, .163]], .009, 5, 5), INK, 'satin', o); q.add(sphere(.042, 8, 6), '#f0705c', 'gloss', { x: s * .132, y: .125, z: .15, sz: .35, ry: s * .7, ...o });
    q.add(tube([[s * .006, .125, .222], [s * .06, .112, .218], [s * .115, .128, .195], [s * .135, .165, .18], [s * .115, .178, .19]], .015, 9, 5), INK, 'satin', o); // 翘胡子
    q.add(taper(.03, .13, .08, .02, .06, .01), '#3a2418', 'satin', { x: s * .208, y: .235, z: .01, ...o });
  });
  k.add(sphere(.03, 8, 6), '#f0b184', 'gloss', { y: .16, z: .216, ...o }); k.add(tube([[-.075, .082, .2], [-.035, .055, .209], [.035, .055, .209], [.075, .082, .2]], .011, 7, 5), '#8a2318', 'satin', o); k.add(tube([[.2, .1, .08], [.206, .04, .085], [.2, .0, .088]], .014, 5, 5), WAX, 'gloss', o); k.add(sphere(.019, 7, 5), WAX, 'gloss', { x: .199, y: -.008, z: .088, sy: 1.3, ...o }); // 鼻子、僵笑、耳朵边淌下来的一滴蜡
}
/** 礼帽。原点在帽檐 */
function waxHat(k) { k.add(lathe([[0, -.012], [.285, .012], [.285, .03], [.19, .012], [0, .012]], 20, 0, { smooth: true }), '#231c26', 'satin', NOE); k.add(lathe([[.186, .01], [.176, .15], [.196, .285], [.18, .3], [0, .296]], 18, 0, { smooth: true }), '#231c26', 'satin', NOE); k.add(cyl(.19, .185, .05, 18, 0), '#e0321f', 'satin', { y: .045, ao: 0 }); }

const DRAW = {
  chair: { body: chairBase, seat: chairSeat },
  fish:  { body: bowlBody, water: bowlWater, fish1: (k) => goldfish(k, .32, 1), fish2: (k) => k.at({ ry: 2.3 }, () => goldfish(k, .315, .9)), fish3: (k) => k.at({ ry: 4.3 }, () => goldfish(k, .3, .85)) },
  wax:   { body: waxBody, head: waxHead, hat: waxHat },
};
/** 一块的几何：有定稿用定稿，没有用初稿 */
export const newWax = (id) => id === 'wax' && neighbour('butler') && neighbour('uncle');
export const relicPart = (id, node = 'body') => newWax(id) && node !== 'hat' ? cachedGeo('cast_wax_' + node, (k) => { if (node === 'body') waxSuit(k); else stillHead(k, 'uncle', 'wax', null, WAX); }) : geoOf(id, node) || cachedGeo(`relic_${id}.${node}`, (k) => DRAW[id][node](k));
/** 整件画进一个 Kit */
export const MAKE_B = Object.fromEntries(Object.keys(DRAW).map((id) => [id, (k) => { for (const [n, fn] of Object.entries(DRAW[id])) { const [x, y, z] = PART_AT[id][n] || [0, 0, 0]; k.at({ x, y, z }, () => fn(k)); } }]));
