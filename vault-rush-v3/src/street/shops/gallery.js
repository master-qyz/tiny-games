// 地下画廊：往下五级台阶。一级门口亮一幅画框；二级临街橱窗挂满高仿画，每三次回街换一幅；三级蜡像站门口、每次回街换一身，屋顶立起它的大画像，门前铺红毯。
import { CELL, THREE, LY, PI, box, cyl, extrude, sphere, quad, torus, deform, H, INK, STEEL, CREAM, TEAL, GOLD, WOOD, text, win, lights, shutter, nameBoard, tank, flat, derelict, worksite, goose, aged, castBox, L } from '../kit.js';
import { PART_AT, relicPart, newWax } from '../../art/relicsB.js';
import { waxShadow } from '../../art/neighbours.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { SHOP_AT } from '../../data/town.js';

const W = 4.8, HT = 6.4, H1 = 3.4, D = 5.6, AT = SHOP_AT.gallery, NO = { cast: false, ao: 0 }, SX = -1.25; // SX 下台阶的门洞中心
/** 画在画框里的高仿画。八幅轮着换 */
const ART = [
  (g, w, h) => { fill(g, '#ffd36b', w, h); disc(g, '#e8583a', w * 0.5, h * 0.4, 0.2); g.fillStyle = '#1f7a74'; g.fillRect(0, h * 0.62, w, h); g.fillStyle = '#ffd36b'; for (let k = 0; k < 5; k++) g.fillRect(0, h * (0.68 + k * 0.07), w, 0.012); },
  (g, w, h) => { fill(g, '#8fd0c4', w, h); g.fillStyle = '#ffb23c'; g.beginPath(); g.moveTo(w * 0.2, h * 0.3); g.lineTo(w * 0.32, h * 0.12); g.lineTo(w * 0.44, h * 0.26); g.lineTo(w * 0.58, h * 0.26); g.lineTo(w * 0.7, h * 0.12); g.lineTo(w * 0.82, h * 0.3); g.lineTo(w * 0.86, h); g.lineTo(w * 0.16, h); g.fill(); disc(g, '#2a1d1a', w * 0.38, h * 0.42, 0.03); disc(g, '#2a1d1a', w * 0.64, h * 0.42, 0.03); g.fillStyle = '#c8321c'; g.fillRect(w * 0.18, h * 0.62, w * 0.66, 0.06); },
  (g, w, h) => { fill(g, '#f7b7a0', w, h); for (let k = 0; k < 6; k++) disc(g, ['#7a3a5a', '#ffd34a', '#2f8a80'][k % 3], w * (0.22 + (k % 3) * 0.28), h * (0.26 + (k >> 1) * 0.24), 0.08 + (k % 2) * 0.04); },
  (g, w, h) => { fill(g, '#24345a', w, h); disc(g, '#ffe9a8', w * 0.7, h * 0.24, 0.1); g.strokeStyle = '#8fb4e0'; g.lineWidth = 0.02; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(w * 0.3, h * 0.42, 0.05 + k * 0.05, 0.4 + k * 0.3, 5.4 + k * 0.3); g.stroke(); } g.fillStyle = '#122038'; g.beginPath(); g.moveTo(w * 0.1, h); g.lineTo(w * 0.24, h * 0.36); g.lineTo(w * 0.36, h); g.fill(); },
  (g, w, h) => { fill(g, '#e9dcc0', w, h); g.strokeStyle = '#2a1d1a'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(w * 0.2, h * 0.8); g.quadraticCurveTo(w * 0.3, h * 0.2, w * 0.55, h * 0.5); g.quadraticCurveTo(w * 0.7, h * 0.7, w * 0.84, h * 0.22); g.stroke(); disc(g, '#c8321c', w * 0.78, h * 0.82, 0.05); },
  (g, w, h) => { fill(g, '#c8321c', w, h); g.fillStyle = '#fff3d8'; g.fillRect(w * 0.34, h * 0.34, w * 0.32, h * 0.56); g.fillStyle = '#e8583a'; g.fillRect(w * 0.34, h * 0.46, w * 0.32, h * 0.26); g.fillStyle = '#ffd34a'; g.fillRect(w * 0.3, h * 0.28, w * 0.4, h * 0.07); },
  (g, w, h) => { fill(g, '#5fa8c0', w, h); g.fillStyle = '#fff3d8'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(w * (0.2 + k * 0.2), h * (0.7 - (k % 2) * 0.1), 0.1, 0.05, 0, 0, 7); g.fill(); } g.fillStyle = '#2f5f7a'; g.fillRect(0, h * 0.78, w, h); g.fillStyle = '#ffc23d'; g.beginPath(); g.moveTo(w * 0.4, h * 0.76); g.lineTo(w * 0.56, h * 0.26); g.lineTo(w * 0.62, h * 0.76); g.fill(); },
  (g, w, h) => { const C = ['#ffd34a', '#c8321c', '#2f6fa0', '#fff3d8', '#1f7a74', '#e8583a']; let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { g.fillStyle = C[(n++ * 5) % 6]; g.fillRect((w * i) / 3, (h * j) / 4, w / 3 - 0.01, h / 4 - 0.01); } },
];
const fill = (g, c, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); }, disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
/** 橱窗第 i 格挂哪幅：每回三次街换一格 */
export const hung = (visit, i) => (i + (Math.floor(visit / 3) + 5 - i >= 0 ? Math.floor((Math.floor(visit / 3) + 5 - i) / 6) * 6 : 0)) % ART.length;
/** 三级：屋顶立着蜡像的大画像，金框，自己亮；door 是门的局部 x，y0 屋顶多高 */
const FACE = (g, w, h) => {
  fill(g, '#1f6f6b', w, h); g.fillStyle = '#2c8a84'; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(w / 2, h * .55); g.arc(w / 2, h * .55, 2, k * .785, k * .785 + .39); g.fill(); } g.fillStyle = '#2b2430'; g.beginPath(); g.ellipse(w / 2, h * 1.02, w * .4, h * .26, 0, 0, 7); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(w * .4, h * .78); g.lineTo(w * .6, h * .78); g.lineTo(w * .5, h); g.fill();
  disc(g, '#f6c79c', w / 2, h * .55, w * .27); g.fillStyle = '#231c26'; g.fillRect(w * .16, h * .345, w * .68, h * .035); g.fillRect(w * .28, h * .1, w * .44, h * .26); g.fillStyle = '#e0321f'; g.fillRect(w * .28, h * .29, w * .44, h * .05); for (const q of [1, -1]) { disc(g, '#fffdf6', w * (.5 + q * .11), h * .5, w * .07); disc(g, INK, w * (.5 + q * .11), h * .5, w * .03); disc(g, '#f0705c', w * (.5 + q * .19), h * .6, w * .045); g.fillStyle = '#e0321f'; g.beginPath(); g.moveTo(w / 2, h * .81); g.lineTo(w * (.5 + q * .15), h * .77); g.lineTo(w * (.5 + q * .15), h * .86); g.fill(); g.strokeStyle = INK; g.lineWidth = w * .035; g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2, h * .605); g.quadraticCurveTo(w * (.5 + q * .1), h * .65, w * (.5 + q * .19), h * .57); g.stroke(); }
};
function premiere(c, door, y0, z) {
  c.at({ x: 1.72, y: y0, z, ry: .1 }, () => { for (const s of [1, -1]) c.add(box(.09, .9, .09, 0), INK, 'satin', { x: s * .5, y: .2, z: -.12, cast: false }); c.add(box(1.52, 1.86, .16, .04), GOLD, 'gold', { y: 1.42, cast: true }); c.add(box(1.3, 1.64, .02, 0), INK, 'satin', { y: 1.42, z: .085, ...NO }); c.face('waxface', 1.24, 1.58, FACE, { y: 1.42, z: .1 }, 1.0, 1.4); for (const s of [1, -1]) { c.add(sphere(.13, 9, 6), GOLD, 'gold', { x: s * .74, y: 2.33, ...NO }); goose(c, s * .4, 2.42, -.1); } });
  c.add(box(1.25, .03, 1.5, 0), '#b8201c', 'velvet', { x: door, y: .02, z: 1.2, d: 0, cast: false }); for (const s of [1, -1]) c.add(box(.06, .034, 1.5, 0), GOLD, 'satin', { x: door + s * .55, y: .022, z: 1.2, ...NO }); // 红毯
}
/** 换个人穿：把蜡像那几块的颜色按规则改掉再倒进来。rule(r, g, b, y) 给新颜色和原色最亮的通道，不给就照旧 */
function wear(k, geo, y0, rule = () => null) {
  const { position: P, normal: N, color: C, pbr: S } = geo.attributes, n = k.pos.length / 3, v = new THREE.Vector3(), m = new THREE.Matrix3().getNormalMatrix(k.M), q = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const r = C.getX(i), g = C.getY(i), b = C.getZ(i), hit = rule(r, g, b, P.getY(i) + y0); v.fromBufferAttribute(P, i); v.y += y0; v.applyMatrix4(k.M); k.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(m).normalize(); k.nor.push(v.x, v.y, v.z); if (hit) { const f = Math.min(1.1, Math.max(.6, Math.max(r, g, b) / hit[1])); q.set(hit[0]); k.col.push(q.r * f, q.g * f, q.b * f); } else k.col.push(r, g, b); k.pbr.push(S.getX(i), S.getY(i), S.getZ(i)); }
  for (const i of geo.index.array) k.idx.push(i + n);
}
const SKIN = '#ee952a', WHITE = '#fffaf0';
/** 帽子、配饰照定稿那颗大头量的：头中心 y 1.13、宽 .54，头顶 1.42；胸口 y .5–.86、z .13；腿 x ±.08。圆顶帽：只留上半个球 */
const dome = (r, sy) => deform(sphere(r, 14, 9), (v) => { v.y = v.y < 0 ? v.y * .08 : v.y * sy; }), O = { ao: 0 };
/** 六身：[上身, 腿, 衬衫前襟（null 照旧）, 头上戴的、身上多的]。0 礼服 1 泳衣 2 厨师 3 保安 4 舞狮 5 睡衣 */
const SUITS = [
  [null, null, null, (k, hat) => hat()],
  [SKIN, SKIN, SKIN, (k) => { for (let i = 0; i < 8; i++) k.add(torus(.33, .08, 7, 4, PI / 4), i & 1 ? WHITE : '#ff5a2a', 'gloss', { y: .56, rx: H, rz: i * PI / 4, ...O }); for (const s of [1, -1]) k.add(cyl(.105, .125, .2, 10, .02), '#2f8fd0', 'cloth', { x: s * .078, y: .42, z: -.01, sz: 1.08 }); k.add(dome(.292, .86), '#ffc23a', 'gloss', { y: 1.215, z: -.01 }); k.add(torus(.288, .018, 5, 18), '#e8472a', 'gloss', { y: 1.225, z: -.01, rx: H, ...O }); }], // 救生圈、泳裤、泳帽
  [WHITE, '#d9d2c4', null, (k) => { k.add(cyl(.215, .235, .18, 14, .01), WHITE, 'cloth', { y: 1.42 }); for (let i = 0; i < 5; i++) k.add(sphere(.145, 9, 6), WHITE, 'cloth', { x: Math.sin(i * 1.257) * .15, z: Math.cos(i * 1.257) * .15, y: 1.56 }); k.add(sphere(.16, 9, 6), WHITE, 'cloth', { y: 1.64 }); k.add(cyl(.14, .12, .02, 14, 0), STEEL, 'chrome', { x: .27, y: .5, z: .12, rx: H, ...O }); k.add(box(.03, .2, .02, 0), INK, 'satin', { x: .27, y: .32, z: .12, ...O }); }], // 高帽、手里一只平底锅
  ['#2f5f9a', '#26364f', '#7fb0e0', (k) => { k.add(cyl(.25, .31, .13, 16, .02), '#2f5f9a', 'satin', { y: 1.455 }); k.add(cyl(.262, .262, .07, 16, 0), INK, 'satin', { y: 1.365 }); k.add(box(.36, .025, .17, .01), INK, 'gloss', { y: 1.33, z: .28, rx: .22, ...O }); k.add(sphere(.055, 8, 6), GOLD, 'gold', { y: 1.45, z: .285, sz: .5, ...O }); k.add(sphere(.045, 8, 6), GOLD, 'gold', { x: .1, y: .74, z: .1, sz: .5, ...O }); k.add(cyl(.02, .02, .3, 8, 0), INK, 'gloss', { x: -.2, y: .4, z: .1, rx: .2, ...O }); }], // 大盖帽、胸章、警棍
  ['#e8472a', '#ffc23a', '#ffc23a', (k) => { for (const s of [1, -1]) { for (const y of [.24, .38]) k.add(sphere(.115, 9, 6), y > .3 ? '#e8472a' : WHITE, 'fur', { x: s * .085, y, z: -.01, sy: .6 }); k.add(sphere(.085, 8, 6), WHITE, 'fur', { x: s * .23, y: 1.48, z: -.02 }); k.add(sphere(.065, 8, 6), WHITE, 'gloss', { x: s * .11, y: 1.42, z: .2, ...O }); k.add(sphere(.035, 7, 5), INK, 'gloss', { x: s * .11, y: 1.43, z: .255, ...O }); } k.add(dome(.3, 1.02), '#e8472a', 'fur', { y: 1.23, z: -.01 }); k.add(sphere(.08, 8, 6), GOLD, 'gloss', { y: 1.56, z: .06, ...O }); for (let i = 0; i < 9; i++) k.add(sphere(.075, 7, 5), WHITE, 'fur', { x: Math.sin(i * .698) * .29, y: 1.25, z: Math.cos(i * .698) * .27 - .01, ...O }); }], // 狮头帽、两圈毛裤脚
  ['#8fc0e0', '#8fc0e0', '#b8daf0', (k) => { k.add(deform(cyl(.285, .05, .44, 14, 0), (v) => { const q = Math.max(0, v.y + .22); v.x += q * q * 1.1; }), '#8fc0e0', 'cloth', { y: 1.45, z: -.01 }); for (let i = 0; i < 11; i++) k.add(sphere(.055, 6, 4), WHITE, 'fur', { x: Math.sin(i * .571) * .275, y: 1.25, z: Math.cos(i * .571) * .275 - .01, ...O }); k.add(sphere(.08, 8, 6), WHITE, 'fur', { x: .22, y: 1.67, z: -.01 }); }], // 睡帽
];
/** 穿第 n 身的蜡像：身子、头还是那一只，衣服换颜色，帽子换一顶。原点在脚底 */
export function waxGeo(k, n) {
  const [top, leg, shirt, more] = SUITS[n], G = !!geoOf('wax'), hatAt = PART_AT.wax.hat[1];
  wear(k, relicPart('wax', 'body'), 0, (r, g, b, y) => { const m = Math.max(r, g, b); if (m < .12) return y < .2 && m <= .055 ? null : m > .055 || y < .4 ? leg && [leg, m > .055 ? .078 : .038] : top && [top, .038]; return shirt && m > .6 && (G ? g > r * .55 && b > r * .12 : g > r * .85 && b > r * .7) ? [shirt, .95] : null; });
  wear(k, relicPart('wax', 'head'), PART_AT.wax.head[1]); more(k, () => wear(k, relicPart('wax', 'hat'), hatAt));
}
/** GPT 做的店体：金画框门脸、台阶扶手、六只空画框、调色盘、蜡像的圆台都在模型里；这里补会变的：窗里的灯、橱窗里的画、招牌字、天窗、门洞里的光 */
const GX = [0.21, 0.92, 1.625], GY = [2.24, 1.26], STANDS = [-1.55, 1.17, 0.09];
function gpt(c, lv, wreck, visit) {
  const on = lv > 0, body = () => into(c, 'shop_gallery', { cast: false }); on ? body() : aged(c, body); for (let i = 1; i <= lv; i++) into(c, 'shop_gallery', { node: 'lv' + i, cast: false });
  castBox(c, -2.45, 2.45, 3.05, 5.7, -5.5, 0.05); castBox(c, -2.45, 2.45, 0, 3.05, -5.5, -0.6); castBox(c, -0.3, 2.45, 0, 3.05, -0.6, 0.1); castBox(c, -2.45, -2.0, 0, 3.6, -0.6, 0.3); castBox(c, -2.45, 2.45, 0, 0.43, -0.6, 0.27);
  if (on) {
    c.add(quad(1.86, 2.22), lv > 2 ? '#1f6f6b' : '#f0c988', [0.8, 0, lv > 2 ? 0.3 : lv > 1 ? 0.62 : 0.5], { x: -1.3, y: 1.74, z: -0.57, ao: 0 }); c.add(quad(1.86, 0.55), '#fff0cf', [0.8, 0, lv > 2 ? 0.4 : 0.6], { x: -1.3, y: 2.83, z: -0.29, rx: H, ao: 0 }); c.add(quad(2.1, 1.96), '#fff1d6', [0.7, 0, lv > 1 ? 0.5 : 0.2], { x: GX[1], y: 1.75, z: 0.012, ao: 0 });
    if (lv > 1) for (let i = 0; i < 6; i++) { const n = hung(visit, i); c.face('art' + n, 0.5, 0.74, ART[n], { x: GX[i % 3], y: GY[i > 2 ? 1 : 0], z: 0.06 }, 0.5, 1.3); }
    else { c.add(box(1.0, 1.36, 0.06, 0.02), GOLD, 'gold', { x: GX[1], y: 1.75, z: 0.04, ...NO }); c.face('art0', 0.5, 0.74, ART[0], { x: GX[1], y: 1.75, z: 0.08, s: 1.66 }, 0.5, 1.3); goose(c, GX[1], 2.72, 0.05); }
    c.at({ y: 5.5, z: -3.6 }, () => skylight(c, lv)); if (lv > 1) { c.add(cyl(0.035, 0.05, 1.9, 6, 0), WOOD, 'satin', { x: 0.25, y: 6.5, z: -0.62, rz: -0.8, ...NO }); c.add(sphere(0.12, 8, 6), '#e8432a', 'satin', { x: 0.98, y: 7.2, z: -0.62, ...NO }); } if (lv > 2) premiere(c, -1.35, 5.4, -0.55);
  } else { shutter(c, -1.3, 1.85, 2.15, -0.08, { y: 0.66, col: '#8f8a84', mark: true }); shutter(c, 0.95, 2.05, 2.15, 0.03, { y: 0.66, col: '#8a8680', note: AT.note, open: 0.13 }); c.at({ z: 0.24 }, () => derelict(c, W, 7)); tank(c, 1.1, 5.45, -2.6, 0.9, '#75604e'); }
  for (const [i, x] of [-1.43, 0.02, 1.45].entries()) { const lit = on && lights(c) === 'lit', n = c.r.int(0, 7); c.cell(lit ? CELL.lit(n) : CELL.dark(n), 0.84, 0.88, lit ? '#ffc878' : on ? '#9fbfbd' : '#7f8a8a', lit ? [0.5, 0, 0.62] : 'glassy', { x, y: 4.44, z: 0.02 }); if (!on && i === 1) for (const [d, a] of [[0.2, 0.12], [-0.16, -0.18]]) c.add(box(1.2, 0.17, 0.04, 0), '#8f7355', 'satin', { x, y: 4.44 + d, z: 0.09, rz: a, d: LY.wood, cast: false }); }
  nameBoard(c, 'gallery', 3.1, 0.6, '#1f6f6b', '#fff0cc', { x: 0, y: 3.29, z: 0.2, rz: 0.03 }, { frame: on ? GOLD : INK, size: 0.76, sp: 0.16 }); if (wreck) worksite(c, W, 5.6, { half: on });
}
/** 屋顶天窗：二级起里头亮着 */
function skylight(c, lv) { c.add(box(2.6, 0.35, 1.7, 0.02), CREAM, 'satin', { y: 0.17 }); for (const s of [1, -1]) c.at({ rx: s * 0.62, y: 0.66, z: s * 0.4 }, () => { c.add(box(2.5, 0.05, 1.05, 0), lv > 1 ? '#ffd48a' : '#8fc4cc', lv > 1 ? [0.4, 0, 0.6] : 'glassy', {}); for (let i = 0; i < 6; i++) c.add(box(0.05, 0.07, 1.07, 0), INK, 'satin', { x: -1.25 + i * 0.5, ...NO }); }); }
export default {
  id: 'gallery', hung, ART,
  /** 同一级里还会变的样子：第几次回街，画和蜡像的衣服跟着换。town.js 拿它判断要不要重搭 */
  look: (lv, visit = 0) => (lv > 2 ? `${Math.floor(visit / 3)}/${visit % 6}` : lv > 1 ? `${Math.floor(visit / 3)}` : ''),
  build(c, lv, { wreck, visit = 0 } = {}) {
    if (geoOf('shop_gallery')) return gpt(c, lv, wreck, visit);
    const on = lv > 0, wall = on ? '#f2e8d6' : '#9d958e', trim = on ? '#b84a34' : '#6f625c'; c.k.skin[wall] = LY.concrete; c.k.skin[trim] = LY.brick;
    if (!on) c.add(box(W, HT, D, 0.05), wall, 'matte', { y: HT / 2, z: -D / 2 });
    else { // 一楼挖出一个下台阶的洞：左边是洞，右边是橱窗
      c.add(box(W, HT - H1, D, 0.04), wall, 'matte', { y: H1 + (HT - H1) / 2, z: -D / 2 }); c.add(box(W, H1, D - 2.2, 0), wall, 'matte', { y: H1 / 2, z: -2.2 - (D - 2.2) / 2 }); c.add(box(0.24, H1, 2.2, 0), wall, 'matte', { x: -W / 2 + 0.12, y: H1 / 2, z: -1.1 }); c.add(box(2.7, H1, 2.2, 0), trim, 'matte', { x: W / 2 - 1.35, y: H1 / 2, z: -1.1 });
      const x0 = -W / 2 + 0.24, x1 = -0.3, w = x1 - x0, cx = (x0 + x1) / 2; for (let i = 0; i < 5; i++) c.add(box(w, 1.2, 0.36, 0), i & 1 ? '#c9a06a' : '#d8b47e', 'satin', { x: cx, y: -0.64 - i * 0.19, z: -0.2 - i * 0.36, d: LY.stucco, cast: false }); c.add(quad(w, 1.2), '#d8b47e', [0.7, 0, 0.2], { x: cx, y: -1.0, z: -1.7, rx: -H, ao: 0 });
      c.add(quad(w, H1 + 1.1), '#f0c988', [0.8, 0, 0.5], { x: cx, y: H1 / 2 - 0.55, z: -2.18, ao: 0 }); c.add(quad(2.2, H1 + 1.1), '#e6b678', [0.8, 0, 0.36], { x: x0 + 0.005, y: H1 / 2 - 0.55, z: -1.1, ry: H, ao: 0 }); c.add(quad(2.2, H1 + 1.1), '#e6b678', [0.8, 0, 0.36], { x: x1 - 0.005, y: H1 / 2 - 0.55, z: -1.1, ry: -H, ao: 0 }); c.add(quad(w, 2.2), '#fff0cf', [0.8, 0, 0.5], { x: cx, y: H1 - 0.01, z: -1.1, rx: H, ao: 0 });
      c.add(box(0.82, 1.06, 0.08, 0.02), GOLD, 'gold', { x: cx, y: 1.35, z: -2.12, ...NO }); c.face('art_door', 0.66, 0.9, ART[1], { x: cx, y: 1.35, z: -2.07 }, 0.7); for (const s of [1, -1]) { c.add(cyl(0.025, 0.025, 1.9, 6, 0), GOLD, 'gold', { x: cx + s * (w / 2 - 0.08), y: 0.55, z: -0.75, rx: -1.08, ...NO }); c.add(cyl(0.03, 0.03, 0.95, 6, 0), GOLD, 'gold', { x: cx + s * (w / 2 - 0.08), y: 0.48, z: 0.05, ...NO }); } // 扶手
      const gx = W / 2 - 1.35, FR = lv > 1 ? 'gold' : 'satin'; // 橱窗：一级只亮一幅，二级六幅
      c.add(box(2.4, 2.3, 0.16, 0.03), lv > 1 ? GOLD : '#c79a4e', FR, { x: gx, y: 1.75, z: 0.03, cast: false }); c.add(quad(2.16, 2.06), '#fff1d6', [0.7, 0, lv > 1 ? 0.55 : 0.2], { x: gx, y: 1.75, z: 0.115, ao: 0 });
      if (lv > 1) for (let i = 0; i < 6; i++) { const n = hung(visit, i), x = gx - 0.7 + (i % 3) * 0.7, y = 2.24 - Math.floor(i / 3) * 0.98; c.add(box(0.6, 0.84, 0.05, 0.01), i % 2 ? GOLD : '#3a2a28', i % 2 ? 'gold' : 'satin', { x, y, z: 0.13, ...NO }); c.face('art' + n, 0.5, 0.74, ART[n], { x, y, z: 0.16 }, 0.45, 1.3); }
      else { c.add(box(1.0, 1.36, 0.06, 0.02), GOLD, 'gold', { x: gx, y: 1.75, z: 0.13, ...NO }); c.face('art0', 0.5, 0.74, ART[0], { x: gx, y: 1.75, z: 0.165, s: 1.66 }, 0.5, 1.3); goose(c, gx, 2.75, 0.05); }
    }
    if (!on) { shutter(c, 0, 3.6, 2.7, 0.03, { col: '#8f8a84', mark: true, note: AT.note, open: 0.13 }); derelict(c, W, 7); }
    const fr = on ? GOLD : '#7d7056', su = on ? 'gold' : 'satin'; for (const [x, y, w, h] of [[0, H1 - 0.02, W - 0.1, 0.3], [-W / 2 + 0.17, H1 / 2, 0.26, H1], [W / 2 - 0.17, H1 / 2, 0.26, H1]]) c.add(box(w, h, 0.28, 0.06), fr, su, { x, y, z: 0.12 }); for (const s of [1, -1]) c.add(sphere(0.22, 11, 8), fr, su, { x: s * (W / 2 - 0.2), y: H1 + 0.02, z: 0.24, sz: 0.6, cast: false }); // 整个门脸像只画框
    nameBoard(c, 'gallery', 3.1, 0.66, '#1f6f6b', '#fff0cc', { y: H1 + 0.58, z: 0.1, rz: 0.03 }, { frame: on ? GOLD : INK, size: 0.72, sp: 0.16 });
    for (const x of [-1.45, 0, 1.45]) win(c, x, 5.35, 0.95, 1.0, { kind: on ? lights(c) : x ? 'dark' : 'board', frame: on ? '#3a3440' : '#6a645e', sill: false }); c.add(box(W + 0.16, 0.22, 0.3, 0.02), on ? TEAL : '#6d746d', 'satin', { y: HT - 0.05, z: 0.02 }); flat(c, W, HT, wall, 0.4);
    if (on) c.at({ y: HT + 0.03, z: -3.6 }, () => skylight(c, lv)); else tank(c, 1.1, HT, -2.6, 0.9, '#75604e'); // 天窗
    if (lv > 1) c.at({ x: 0, y: HT + 0.25, z: -1 }, () => { c.add(cyl(0.05, 0.05, 1.7, 8, 0), INK, 'satin', { y: 0.7 }); c.add(extrude([[-0.75, 0.1], [-0.35, -0.42], [0.35, -0.5], [0.8, 0], [0.62, 0.5], [0, 0.62], [-0.55, 0.5]], 0.14, 0.05, { crease: 1.4 }), '#c98a4a', 'polished', { y: 1.55, cast: true }); [['#e8432a', -0.42, 0.18], ['#ffc23d', -0.12, 0.38], ['#2f9a90', 0.26, 0.34], ['#f6f0e0', 0.46, 0.02], ['#7a3a8a', 0.2, -0.26]].forEach(([q, x, y]) => c.add(sphere(0.15, 10, 7), q, 'gloss', { x, y: 1.55 + y, z: 0.08, sz: 0.5, ...NO })); c.add(cyl(0.035, 0.05, 1.9, 6, 0), WOOD, 'satin', { x: 0.2, y: 1.7, z: 0.2, rz: -0.8 }); c.add(sphere(0.12, 8, 6), '#e8432a', 'satin', { x: 0.93, y: 2.4, z: 0.2, ...NO }); }); // 屋顶调色盘
    if (lv > 2) premiere(c, AT.foot[0], HT + 0.1, -0.5); if (wreck) worksite(c, W, HT, { half: on });
  },
  glow: (lv) => { if (!lv) return []; const G = !!geoOf('shop_gallery'); return [{ x: SX, y: G ? (lv > 2 ? 2.85 : 1.7) : 1.3, z: G ? 0.3 : -0.6, color: '#ffc878', r: G && lv > 2 ? 0.8 : 1.7, pool: 2 }, { x: G ? GX[1] : 1.05, y: 1.75, z: G ? -0.45 : 0.4, color: '#fff0c8', r: lv > 1 ? 1.7 : 1.0 }, ...(lv > 2 ? [{ x: 1.72, y: (G ? 5.4 : HT) + 1.5, z: 0, color: '#a8f0e0', r: 1.6 }] : [])]; },
  /** 蜡像是单独一件：拼“假富豪”那会儿要借走。一身衣服一份几何 */
  movers: (lv, { visit = 0 } = {}) => (lv > 2 ? [{ relic: 'wax', key: 'wax' + (visit % 6), make: (k) => waxGeo(k, visit % 6), at: geoOf('shop_gallery') ? STANDS : [AT.foot[0], 0, AT.foot[2]], ry: 0.15, s: geoOf('shop_gallery') ? 0.95 : 1, cast: true, shade: newWax('wax') && waxShadow }] : []),
};
