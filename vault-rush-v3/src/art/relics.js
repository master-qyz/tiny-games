// 老物件的模型：银行里搬的、车顶上绑的、街上摆的是同一份几何，别处不许另做一个。
// relicGeo(id) → 几何体，配 toyMat（或 toyInst）；原点在底面正中，脸朝 +Z。几何是缓存的共享件，谁也不许 dispose、不许改顶点（要变形先 clone）
import * as THREE from 'three';
import { Kit, box, taper, soft, cyl, ring, sphere, lathe, extrude, starPts, tube, horn, torus, capsule, deform, hexa, cachedGeo } from './kit.js';
import { makeRng } from '../core/util.js';
import { into, whole } from './gpt/index.js';
import { soften } from './soften.js';
import { MAKE_B, SHAPE_B, newWax, relicPart, PART_AT } from './relicsB.js'; // 第二套：转椅、金鱼缸、蜡像
import { MAKE_C, SHAPE_C } from './relicsC.js'; // 后六件：点唱机、发动机、钢琴、不倒翁、龙头、大白鹅

const PI = Math.PI, H = PI / 2, NOE = { ao: 0 }, INK = '#2a1d1a', CREAM = '#fff3d8', GOLD = '#ffc23a', RED = '#d3301c', WOOD = '#8a5232', DWOOD = '#5a3222';

/**
 * 尺寸与车顶摆法。size [宽, 高, 深] 米；roof [x, y, z, rx, ry] 绑在车顶时先这样摆，再交给 van.roofLoad（底面仍在 y = 0）
 * grip 抱着它时手离它中心多远（宽、高），推的没有
 */
export const RELIC_SHAPE = {
  pot:    { size: [.9, .7, .9],    roof: [0, .70, 0, PI, 0],   grip: [.4, .34] },   // 倒扣着绑，锅底朝天
  parrot: { size: [.42, .9, .4],  roof: [0, 0, 0, 0, 0],      grip: [.17, .3] },
  cannon: { size: [.78, 1.05, 2.66], roof: [0, 0, .1, 0, 0],     grip: null },        // 炮口朝车头
  ...SHAPE_B, ...SHAPE_C,
};

/** 一件一件的小平面，法线介于平直和圆滑之间：k = 1 全平。手工敲出来的铜皮、木桶都靠它 */
function facets(g, k = .7) {
  const s = g.toNonIndexed(), P = s.attributes.position, N = s.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); n.crossVectors(b, c).normalize();
    for (let j = 0; j < 3; j++) { m.fromBufferAttribute(N, i + j).lerp(n, k).normalize(); N.setXYZ(i + j, m.x, m.y, m.z); }
  }
  g.dispose(); return s;
}
const mix = (a, b) => { const A = new THREE.Color(a), B = new THREE.Color(b), q = new THREE.Color(); return (t) => q.copy(A).lerp(B, Math.min(1, Math.max(0, t))); };

/** 大铜锅：王婶三十年的锅。锤纹铜皮、铜钉补丁、一只耳朵磕歪了，锅底一圈黑 */
function pot(k) {
  const out = [[0, 0], [.17, .004], [.27, .035], [.35, .11], [.393, .22], [.408, .34], [.4, .46], [.39, .555]], soot = mix('#2b1c18', '#c86a34'), r = makeRng(7), N = 20;
  const g = lathe(out, N, 0, { smooth: true }), P = g.attributes.position, seen = new Map(); // 每个敲点深浅不一；接缝处的顶点要一起挪，不然裂开
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), q = Math.hypot(x, z); if (q < .1) continue; const key = `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`; let d = seen.get(key); if (d === undefined) seen.set(key, (d = 1 + (r() - .5) * .06)); P.setX(i, x * d); P.setZ(i, z * d); }
  k.add(facets(g, .8), (x, y) => soot((y - .01) / .13), [.3, 1, 0], NOE);
  k.add(lathe([[0, .05], [.15, .055], [.235, .09], [.3, .16], [.345, .26], [.36, .38], [.372, .555]].reverse(), 22, 0, { smooth: true }), (x, y) => soot(.35 + y * 1.1), [.42, 1, 0], NOE); // 里子
  k.add(torus(.392, .022, 7, 26), '#e09048', [.26, 1, 0], { y: .562, rx: H, ao: 0 }); k.add(torus(.413, .012, 5, 26), '#8f4a22', 'metal', { y: .43, rx: H, ao: 0 }); // 卷边、一道箍
  for (const [a, tilt, drop] of [[H, 0, 0], [-H, -.5, -.035]]) k.at({ ry: a }, () => { // 两只耳朵，左边那只歪着往下耷拉
    k.at({ y: .55 + drop, z: .385, rz: tilt }, () => { k.add(tube([[-.1, -.04, .01], [-.1, .05, .02], [-.06, .115, .024], [.06, .115, .024], [.1, .05, .02], [.1, -.04, .01]], .021, 14, 7), '#e8a04e', [.24, 1, 0], NOE); });
    for (const s of [1, -1]) { k.add(box(.075, .085, .02, .008), '#a65828', 'metal', { x: s * .1, y: .5 + drop * .4, z: .398, rz: tilt * .5, ao: 0 }); k.add(sphere(.014, 7, 5), '#ffd08a', [.2, 1, 0], { x: s * .1, y: .5 + drop * .4, z: .413, sz: .6, ao: 0 }); } });
  k.at({ ry: .32 }, () => k.at({ y: .3, z: .4, rx: -.03 }, () => { k.add(taper(.19, .15, .018, .17, .012, .006), '#e8964a', [.3, 1, 0], { rz: .16, ao: 0 }); for (const [x, y] of [[-.075, -.06], [.075, -.036], [-.082, .038], [.068, .062]]) k.add(sphere(.012, 6, 5), '#ffd8a0', [.2, 1, 0], { x, y, z: .012, sz: .6, ao: 0 }); })); // 补丁
}
/** 鹦鹉：红身绿翅蓝尾，歪着头站在铜架上，脚上没链子（它自己不想走） */
function parrot(k) {
  const BR = [.28, 1, 0], brass = '#e0a03c', R = '#e2361f', G = '#2f9a56', B = '#2a6fc0', Y = '#ffc83a';
  k.add(lathe([[0, 0], [.17, 0], [.175, .018], [.13, .036], [.05, .05], [.026, .075], [.02, .1]], 18, .004, { smooth: true }), brass, BR); k.add(cyl(.015, .013, .32, 8, 0), brass, BR, { y: .25, ao: 0 }); k.add(sphere(.028, 9, 7), brass, BR, { y: .27, ao: 0 });
  k.add(cyl(.015, .015, .36, 8, 0), WOOD, 'wood', { y: .42, rz: H, ao: 0 }); for (const s of [1, -1]) { k.add(sphere(.024, 8, 6), brass, BR, { x: s * .185, y: .42, ao: 0 }); k.add(lathe([[0, 0], [.03, 0], [.042, .032], [.034, .032], [0, .01]], 10, 0), brass, BR, { x: s * .165, y: .435, z: .0, ao: 0 }); } // 栖木两头各一只食碟
  k.add(cyl(.028, .028, .004, 8, 0), '#e8d09a', 'matte', { x: .165, y: .458, ao: 0 });
  k.at({ y: .42, rx: .1 }, () => {
    k.add(deform(sphere(1, 12, 9), (v) => { const t = (v.y + 1) / 2, w = .058 + .05 * Math.sin(Math.min(1, t * 1.12) * PI) ** .8; v.x *= w; v.z = v.z * (w + .008) + (1 - t) * -.045; v.y = .01 + t * .24; }), (x, y, z) => (z > .02 && y > .48 && y < .56 ? '#ff5a30' : R), 'velvet', { ao: .5 }); // 身子
    k.both((q, s) => {
      q.add(deform(sphere(1, 9, 9), (v) => { const t = (v.y + 1) / 2; v.x *= .028 * (.5 + t * .7); v.z = v.z * (.066 * (.35 + t * .75)) - (1 - t) * .075; v.y = t * .235 - .05; }), (x, y) => (y > .57 ? G : y > .52 ? Y : B), 'satin', { x: s * .098, y: .045, z: -.012, rz: s * -.1, ry: s * .12, ao: .3 }); // 收着的翅膀：绿、黄、蓝三段
      for (let i = 0; i < 3; i++) q.add(capsule(.0095, .032, 2, 5), '#8a8078', 'satin', { x: s * .046 + (i - 1) * .021, y: .008, z: .026, rx: .5, ao: 0 });
      q.add(cyl(.018, .02, .045, 7, 0), '#8a8078', 'satin', { x: s * .046, y: .03, z: .005, ao: 0 });
    });
    for (const [x, c, l, a] of [[0, R, .33, .3], [.026, B, .29, .27], [-.026, B, .29, .27], [.046, G, .22, .24], [-.046, G, .22, .24]]) k.add(taper(.034, l, .012, .05, .012, .005), c, 'satin', { x, y: .035 - l * .45, z: -.085 - l * .12, rx: a, ao: 0 }); // 长尾巴垂到架子后头
    k.at({ y: .31, z: .012, rz: -.2, rx: -.1 }, () => { // 歪着头
      k.add(deform(sphere(.092, 14, 10), (v) => { v.y *= .95; v.z *= .98; }), R, 'velvet', { ao: .2 });
      k.both((q, s) => { q.add(sphere(.05, 11, 8), CREAM, 'satin', { x: s * .05, y: .004, z: .046, sx: .5, sz: .8, ry: s * .6, ao: 0 }); q.add(sphere(.0255, 10, 8), INK, 'gloss', { x: s * .067, y: .014, z: .066, sx: .7, ry: s * .5, ao: 0 }); q.add(sphere(.009, 6, 5), '#ffffff', 'lit', { x: s * .073, y: .024, z: .08, ao: 0 }); });
      k.add(deform(sphere(.05, 11, 9), (v) => { const f = Math.max(0, v.z / .05); v.x *= .74 - f * .2; v.y = v.y * .9 - f * f * .055; v.z *= 1.18; }), '#f2c05a', 'gloss', { y: .0, z: .082, ao: 0 }); k.add(sphere(.022, 8, 6), '#4a3a34', 'satin', { y: -.05, z: .075, sy: .7, ao: 0 }); // 弯嘴
      for (const [x, l, a, c] of [[0, .1, -.42, Y], [.018, .082, -.62, '#ff8a2a'], [-.018, .082, -.62, '#ff8a2a'], [0, .066, -.95, R]]) k.add(taper(.026, l, .014, .008, .008, .004), c, 'satin', { x, y: .1, z: -.012 + a * .02, rx: a, rz: -x * 9, ao: 0 }); // 冠羽
    });
  });
}
/** 大礼花筒：红漆木炮、金箍、两只大轮子，炮口塞满彩纸。炮管上三只红圈是给“磕了几下”留的灯 */
function cannon(k) {
  const au = [.25, 1, 0], tip = -.15; // 炮口往上抬
  k.at({ y: .55, z: .12, rx: tip }, () => {
    const body = [[0, -.92], [.1, -.93], [.17, -.88], [.23, -.78], [.255, -.6], [.25, -.2], [.232, .3], [.225, .72], [.25, .9], [.315, 1.05], [.33, 1.09], [.3, 1.11], [.262, 1.06]];
    k.add(lathe(body, 16, 0, { smooth: true }), (x, y, z) => (z > .98 ? '#f0502c' : RED), 'paint', { rx: H, ao: .25 }); k.add(cyl(.27, .27, .02, 18, 0), '#3a1712', 'matte', { z: 1.02, rx: H, ao: 0 });
    for (const [z, r, t] of [[-.74, .243, .022], [-.42, .259, .018], [.12, .246, .018], [.62, .233, .018], [1.09, .326, .02]]) k.add(torus(r, t, 5, 18), GOLD, au, { z, ao: 0 });
    k.add(sphere(.07, 11, 8), GOLD, au, { z: -.99, ao: 0 }); k.add(cyl(.055, .035, .06, 10, 0), GOLD, au, { z: -.945, rx: -H, ao: 0 });
    for (const s of [1, -1]) { k.at({ x: s * .243, z: -.15, ry: s * H }, () => { k.add(extrude(starPts(.12, .052), .03, 0), GOLD, au, { z: .004, ao: 0 }); }); for (let i = 0; i < 6; i++) k.add(box(.02, .05, .5, 0), '#b02412', 'paint', { x: Math.cos((i / 6) * PI * 2) * .238, y: Math.sin((i / 6) * PI * 2) * .238, z: .36, rz: (i / 6) * PI * 2 + H, ao: 0 }); }
    for (let i = 0; i < 3; i++) k.at({ y: .245, z: -.28 + i * .15, rx: -H }, () => { k.add(ring(.05, .034, .03, 10, 0), GOLD, au, { rx: H, ao: 0 }); k.add(cyl(.035, .035, .02, 10, 0), '#7a1a10', 'gloss', { rx: H, ao: 0 }); }); // 三只圈
    k.add(tube([[0, .24, -.68], [.02, .33, -.72], [-.03, .38, -.8], [.04, .42, -.86]], .012, 9, 5), '#f0dcb0', 'cloth', NOE); k.add(sphere(.02, 6, 5), '#ffb040', 'warm', { x: .04, y: .425, z: -.865, ao: 0 }); // 引信
    const r = makeRng(5), C = ['#ff5a36', '#ffc83a', '#2fb0a0', '#fff3d8', '#ff8ab0', '#4f8fe0']; // 塞到冒尖的彩纸
    for (let i = 0; i < 20; i++) { const a = i * 2.4, q = Math.sqrt(i / 20) * .25; k.add(i % 4 ? taper(.1, .07, .012, .07, .012, 0) : tube([[0, 0, 0], [.03, .05, .02], [-.02, .1, .0], [.03, .15, .03]], .012, 4, 3), C[i % 6], 'cloth', { x: Math.cos(a) * q, y: Math.sin(a) * q, z: 1.08 + (1 - q * 3.4) * .1 + r() * .04, rx: r() * 2 - 1 + (i % 4 ? 0 : H), ry: r() * 2 - 1, rz: r() * 6, ao: 0 }); }
  });
  for (const s of [1, -1]) { // 轮子 + 架子
    k.at({ x: s * .325, y: .4, z: .16, rz: H }, () => { k.add(ring(.4, .335, .075, 20, 0), WOOD, 'polished', NOE); k.add(ring(.408, .385, .05, 20, 0), GOLD, au, NOE); for (let i = 0; i < 6; i++) k.add(box(.045, .05, .62, 0), i & 1 ? DWOOD : WOOD, 'polished', { ry: (i * PI) / 6 * 1, ao: 0 }); k.add(cyl(.085, .07, .11, 12, .015), GOLD, au, { y: s * -.01, rx: s > 0 ? PI : 0, ao: 0 }); });
    k.add(hexa([[-.035, .46, -.5], [.035, .46, -.5], [-.035, .62, -.42], [.035, .62, -.42], [-.035, .42, .34], [.035, .42, .34], [-.035, .66, .26], [.035, .66, .26]], .012), WOOD, 'polished', { x: s * .245, ao: .3 }); k.add(hexa([[-.035, .03, -1.26], [.035, .03, -1.26], [-.035, .13, -1.3], [.035, .13, -1.3], [-.035, .46, -.44], [.035, .46, -.44], [-.035, .62, -.46], [.035, .62, -.46]], .012), WOOD, 'polished', { x: s * .2, ao: .3 });
  }
  k.add(cyl(.032, .032, .6, 8, 0), INK, 'satin', { y: .4, z: .16, rz: H, ao: 0 }); k.add(box(.46, .08, .1, .015), DWOOD, 'polished', { y: .07, z: -1.24, ao: 0 }); k.add(box(.42, .07, .09, .012), DWOOD, 'polished', { y: .37, z: -.66, ao: 0 }); k.add(torus(.06, .014, 5, 12), GOLD, au, { y: .1, z: -1.31, ao: 0 });
}
const MAKE = { pot, parrot, cannon, ...MAKE_B, ...MAKE_C };
/** 一件老物件的几何（缓存、共享）。还没做的 id 给铜锅顶着，不让游戏停下来 */
export const relicGeo = (id) => newWax(id) ? cachedGeo('cast_wax', (k) => {
  for (const n of ['body', 'head', 'hat']) into(k, null, { geo: relicPart(id, n), y: PART_AT.wax[n]?.[1] || 0 });
}) : soften(whole(id), { tol: .005, crease: 50 }) || cachedGeo('relic_' + (MAKE[id] ? id : 'pot'), (k) => (MAKE[id] || pot)(k));
export const RELIC_MADE = Object.keys(MAKE);
