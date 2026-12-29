// 街口和广场边上几样不归哪家店的东西，拼成一块：木头路牌（两块箭头板，缺的老物件是空洞）、布告栏、街口牌坊、陈伯梅姨的长椅、第五章起路边那堆盖蓝布的；
// 结局以后还有灯会：布告栏上那张添置清单换成十盏灯，亮了哪盏，那家屋顶上就挂出哪盏。
// 坐标用世界坐标（块放在原点）；状态变了就整块重拼，几千个面，换起来不卡。
import * as THREE from 'three';
import { benchToday } from '../data/cast.js';
import { LAMP_IDS, LAMP_TEN } from '../data/lamps.js';
import { SPECIALS } from '../data/special.js';
import { SETS } from '../data/street.js';
import { FIXED, GATE } from '../data/town.js';
import { geoOf, into } from '../art/gpt/index.js';
import { Chunk, Grp } from './chunk.js';
import { DAILY, between, dailyGeo } from './daily.js';
import { drawLamp } from './lampart.js';
import { hungLamp, lampGlow } from './lampgeo.js';
import { frontOf } from './ui/paper.js';
import { moved, once } from '../art/retint.js';
import { aged, CREAM, DWOOD, EN, GOLD, H, INK, L, LY, PI, RED, STONE, TEAL, WOOD, WOOD2, bench, box, castBox, cyl, extrude, lantern, lathe, lines, shrouded, sphere, text, torus } from './kit.js';

const NO = { ao: 0, cast: false }, arc = (x, y, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** 老物件的剪影，框在 1×1 里，正中是原点。路牌上的空洞、今晚卡上的小图都用它 */
export const SHAPES = {
  pot:    [...arc(0, .1, .4, PI, PI * 2, 12), [.5, .1], [.5, .24], [-.5, .24], [-.5, .1]],
  parrot: [[-.04, .46], [.14, .44], [.24, .3], [.34, .2], [.22, .18], [.2, -.04], [.1, -.2], [.06, -.5], [-.1, -.46], [-.14, -.2], [-.26, .02], [-.24, .28], [-.16, .42]],
  cannon: [[-.5, -.02], [-.38, .1], [.3, .36], [.36, .46], [.5, .2], [.42, .18], [.02, -.04], ...arc(-.1, -.26, .2, .9, -PI - .3, 12), [-.44, -.16]],
  chair:  [[-.36, .5], [-.2, .5], [-.12, .06], [.34, .06], [.36, -.1], [.08, -.12], [.08, -.36], [.26, -.4], [.26, -.5], [-.26, -.5], [-.26, -.4], [-.08, -.36], [-.08, -.12], [-.3, -.12]],
  fish:   [[-.26, .4], [.26, .4], [.26, .3], ...arc(0, -.06, .42, 1.02, -4.16, 16), [-.26, .3]],
  wax:    [...arc(0, .32, .16, -1, PI + 1, 10), [-.24, .08], [-.26, -.24], [-.15, -.24], [-.15, -.5], [.15, -.5], [.15, -.24], [.26, -.24], [.24, .08]],
};
/** 两块箭头板：set 哪一套、第几章起挂出来、箭头朝哪边 */
export const BOARDS = [
  { set: 'band', name: L('吞金乐宫', 'THE GULP'), ch: 1, dir: 1, y: 2.05, col: '#c99058', ink: '#8a2414', ink2: '#6a1408', ty: -.1, iy: -.035, rz: .05, chip: ['#e0803a', '#d8361f', '#ffc23d'] },
  { set: 'rich', name: L('吞金府', 'GULP MANOR'), ch: 3, dir: -1, y: 1.32, col: '#b98a5e', ink: '#1d4f4a', ink2: '#fff3d0', ty: -.185, iy: -.15, rz: -.035, edge: '#4a1d10', chip: ['#2f9a90', '#ff9a4a', '#e8a0a8'] },
];
const BW = 2.3, BH = .62, HOLE = [.2, .53, .86]; // 板宽、板高、三个洞从箭头那头往里数
/** 带洞的板：轮廓里把还没到家的剪影挖掉 */
function plank(holes) {
  const w = BW / 2, h = BH / 2, S = new THREE.Shape([[-w, -h], [w - .3, -h], [w, 0], [w - .3, h], [-w, h], [-w + .1, 0]].map(([x, y]) => new THREE.Vector2(x, y))); for (const [id, x] of holes) S.holes.push(new THREE.Path(SHAPES[id].map(([a, b]) => new THREE.Vector2(x + a * .31, b * .38))));
  const g = new THREE.ExtrudeGeometry(S, { depth: .07, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -.035); return g;
}
/** 木头路牌（初稿）。原点在柱脚。st.home：到家的老物件；st.ch 第几章；st.card：手里有哪处特殊地点的卡，柱子上就钉一张小纸条 */
export function signGeo(c, st) {
  const gpt = into(c, 'signpost'); if (!gpt) { c.add(cyl(.09, .075, 2.75, 8, .02), WOOD, 'satin', { y: 1.37, d: LY.wood }); c.add(lathe([[.13, 2.72], [.1, 2.82], [0, 2.94]], 8, 0), RED, 'satin'); c.add(lathe([[.3, 0], [.26, .16], [.12, .2]], 10, 0), STONE, 'matte', { d: LY.stucco }); }
  for (const B of BOARDS) {
    const items = SETS[B.set].items, have = items.filter((r) => st.home[r]); if (st.ch < B.ch && !have.length) continue; const X = (i) => BW / 2 - .3 - HOLE[i] + .06, full = have.length === 3;
    if (gpt) c.at({ y: B.y, z: .12, rz: B.dir * .035 }, () => into(c, 'signpost', { node: B.dir > 0 ? 'board1' : 'board2' }));
    c.at({ y: B.y, z: .12, rz: B.dir * .035, x: B.dir * .28 }, () => {
      const f = B.dir; if (gpt) items.forEach((r, i) => { const k = st.home[r] ? 1.16 : 1; c.add(extrude(SHAPES[r].map(([a, b]) => [a * .31 * k, b * .38 * k]), .01, 0), '#3a2018', 'matte', { x: f * X(i), y: B.iy, z: .044, d: 0, ...NO }); }); // 模型的板子挖不了洞，用一片深色的影子当洞；到家了的彩色小件叠在影子上，影子大一圈当描边
      else c.at({ sx: f }, () => { c.add(plank(items.map((r, i) => [r, X(i), i]).filter(([r]) => !st.home[r])), B.col, 'satin', { d: LY.wood, ao: 0 }); }); // 往左指的那块左右翻过来
      items.forEach((r, i) => { if (st.home[r]) c.add(extrude(SHAPES[r].map(([a, b]) => [a * .29, b * .36]), .05, .008), B.chip[i], 'gloss', { x: f * X(i), y: gpt ? B.iy : 0, z: .04, ao: 0, cast: false }); });
      c.face('sg' + B.set, gpt ? 1.04 : .92, .5, (g, w, h) => { const ink = gpt ? B.ink2 : B.ink; if (!gpt) { g.fillStyle = B.col; g.fillRect(0, 0, w, h); } text(g, B.name, w / 2, h / 2 + .01, w - .06, EN ? .3 : .34, ink, { stroke: gpt && B.edge || ink, sw: gpt ? B.edge ? .035 : EN ? .012 : .004 : .01 }); }, { x: f * (gpt ? -.91 : -.61), y: gpt ? B.ty : 0, rz: gpt ? B.rz : 0, z: gpt ? .05 : .038 }, full ? .35 : 0, 1.6);
      if (!gpt) for (const s of [1, -1]) c.add(sphere(.02, 6, 4), INK, 'metal', { x: s * .06 - f * .02, y: s * .2, z: .045, ...NO });
      if (full) for (let i = 0; i < 18; i++) { const u = i / 18, p = u < .42 ? [-1.1 + u * 5, .34] : u < .58 ? [1 + .22 * (1 - Math.abs(u - .5) / .08), (.5 - u) * 4.2] : [1 - (u - .58) * 5, -.34]; c.add(sphere(.04, 6, 4), i & 1 ? '#ffe2a0' : '#ffc860', [.6, 0, 2.4], { x: f * p[0], y: p[1] + (gpt ? (B.ty + B.iy) / 2 + f * p[0] * B.rz : 0), z: .05, ...NO }); }
    });
  }
  if (st.card) c.at({ x: .05, y: .72, z: .15, rz: -.07 }, () => { c.face('sgcard', .86, .44, (g, w, h) => { g.fillStyle = '#fff3d0'; g.fillRect(0, 0, w, h); g.strokeStyle = GOLD; g.lineWidth = .02; g.strokeRect(.025, .025, w - .05, h - .05); text(g, L('今晚能去', 'OPEN TONIGHT'), w / 2, h * .32, w - .1, EN ? .13 : .17, '#c02c16', { stroke: '#c02c16', sw: .005 }); text(g, SPECIALS[st.card].name, w / 2, h * .71, w - .1, .13, INK); }, {}, .12, 2.2); c.add(sphere(.03, 7, 5), RED, 'gloss', { y: .18, z: .02, ...NO }); });
}
/** 没人给头版的时候印的那张：老街的旧报纸 */
export const oldPaper = (g, w, h) => {
  g.fillStyle = '#f1e6cc'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f2430'; text(g, L('老街日报', 'STREET NEWS'), w / 2, h * .1, w * .9, h * .12, '#2f2430', { stroke: '#2f2430', sw: .004 }); g.fillRect(w * .05, h * .18, w * .9, h * .008); lines(g, L(['金猫昨夜', '不见了'], ['GOLDEN CAT', 'GONE']), w / 2, h * .3, w * .88, h * .1, '#a8301c', 1.1); g.fillStyle = '#c9b999'; g.fillRect(w * .08, h * .43, w * .84, h * .28); g.fillStyle = '#8f7f68'; g.beginPath(); g.moveTo(w * .2, h * .7); g.lineTo(w * .3, h * .56); g.lineTo(w * .7, h * .56); g.lineTo(w * .8, h * .7); g.fill();
  g.fillStyle = 'rgba(47,36,48,.45)'; for (let i = 0; i < 7; i++) g.fillRect(w * .08, h * (.76 + i * .03), w * (i === 6 ? .5 : .84), h * .009);
};
/** 布告栏右边那张纸：平时是添置清单，结局以后是灯会——十盏灯，亮了的上色，没亮的只有一圈铅笔印 */
const todoPaper = (g, w, h) => { g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,120,150,.35)'; g.lineWidth = .006; for (let y = .3; y < h; y += .125) { g.beginPath(); g.moveTo(.05, y); g.lineTo(w - .05, y); g.stroke(); } text(g, L('添置清单', 'WISH LIST'), w / 2, .15, w - .1, .15, '#a8301c', { stroke: '#a8301c', sw: .004 }); L(['路灯花坛', '棋桌', '烤串车', '灯笼', '大树'], ['Lamps', 'Chess', 'Skewers', 'Lanterns', 'A big tree']).forEach((s, i) => text(g, s, .13, .345 + i * .125, w - .2, .09, '#3a4a5a', { align: 'left' })); };
const festPaper = (lit) => (g, w, h) => {
  g.fillStyle = '#fff0cf'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8361f'; g.fillRect(0, 0, w, .19); text(g, L('灯会', 'Lantern Festival'), w / 2, .1, w - .08, EN ? .1 : .15, '#ffe9b0', { stroke: '#ffe9b0', sw: .003 }); g.strokeStyle = '#d8361f'; g.lineWidth = .012; g.strokeRect(.012, .012, w - .024, h - .024);
  LAMP_TEN.forEach((id, i) => { const row = i < 3 ? 0 : i < 7 ? 1 : 2, k = [i, i - 3, i - 7][row], n = [3, 4, 3][row]; drawLamp(g, id, w / 2 + (k - (n - 1) / 2) * .172, .325 + row * .225, .15, lit.includes(id)); });
  const n = LAMP_TEN.filter((id) => lit.includes(id)).length; text(g, n === LAMP_TEN.length ? L('全亮了', 'ALL LIT') : L(`亮了 ${n} 盏`, `${n} OF ${LAMP_TEN.length} LIT`), w / 2, h - .08, w - .1, EN ? .075 : .095, '#8a2414');
};
/** 战书那张小红纸贴在布告栏的哪儿：[往右, 多高]。灯会那张纸底下写着亮了几盏，别压住 */
const slipAt = (st) => (st.lamps ? [0, 1.0] : [.28, .98]);
/** 布告栏（初稿）。原点在两根柱脚中间，正面 +Z。左边头版（图集的 'front' 那一格），右边添置清单（结局以后换成灯会），上头一块小锤子；st.war 一张小纸条 */
export function boardGeo(c, st) {
  const gpt = into(c, 'noticeboard'); if (!gpt) {
  for (const s of [1, -1]) c.add(cyl(.07, .06, 2.5, 7, .02), WOOD, 'satin', { x: s * .98, y: 1.25, d: LY.wood }); c.add(box(2.0, 1.36, .08, .02), '#b88a55', 'cloth', { y: 1.5 }); for (const y of [.8, 2.2]) c.add(box(2.12, .09, .13, .015), DWOOD, 'satin', { y, d: LY.wood });
  for (const s of [1, -1]) c.add(box(2.5, .06, .42, .01), s > 0 ? RED : '#c23a20', 'satin', { y: 2.5, z: s * .17, rx: s * .5, cast: s > 0 }); c.add(cyl(.05, .05, 2.5, 6, 0), GOLD, 'satin', { y: 2.6, rz: H, ...NO });
  }
  c.face('front', .86, 1.075, st.paper || oldPaper, { x: -.47, y: 1.5, z: .047, rz: .02 }, 0, 2.6); const pin = (x, y, k = RED) => c.add(sphere(.028, 7, 5), k, 'gloss', { x, y, z: .06, ...NO }); pin(-.47, 2.0);
  st.lamps ? c.face('fest' + st.lit.join('.'), .74, 1.0, festPaper(st.lit), { x: .5, y: 1.52, z: .047, rz: -.02 }, .12, 2.6) : c.face('todo', .74, 1.0, todoPaper, { x: .5, y: 1.52, z: .047, rz: -.03 }, 0, 2); pin(.5, 1.98, TEAL);
  if (!gpt) c.at({ x: .5, y: 2.86, z: .08, rz: .05 }, () => { c.add(box(.5, .4, .05, .02), WOOD2, 'satin', { d: LY.wood }); c.add(box(.05, .26, .03, 0), CREAM, 'satin', { y: -.03, z: .035, rz: .6, ...NO }); c.add(box(.2, .1, .05, .01), '#6a6a72', 'metal', { x: -.075, y: .075, z: .04, rz: .6, ...NO }); });
  if (st.war) { const [x, y] = slipAt(st); c.face('war', .34, .24, (g, w, h) => { g.fillStyle = '#d8361f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd98a'; g.lineWidth = .008; g.strokeRect(.014, .014, w - .028, h - .028); text(g, L('战书', 'DARE'), w / 2, h / 2, w - .06, .14, '#fff3d8'); }, { x, y, z: .06, rz: -.1 }, 0, 2.4); pin(x + .01, y + .09, GOLD); }
}
/** 横匾上的字 */
const ARCH = (old) => (g, w, h) => { g.fillStyle = old ? '#7c6b58' : '#8f2c1c'; g.fillRect(0, 0, w, h); text(g, L('老街', 'OLD STREET'), w / 2, h / 2 + .01, w - .3, h * .84, old ? '#c9b893' : '#ffd98a', { stroke: old ? '#c9b893' : '#ffd98a', sw: .014, sp: L(.7, .06) }); };
/** 定稿的柱子粗了快一倍，挡住半条街：横梁以下收到占地表（data/town.js 的 arch1、arch2）那么粗、站回那儿 */
const slim = (v) => { if (v.y > 4.6 || Math.abs(v.x) < 2.2) return; const s = Math.sign(v.x); v.x = s * (2.6 + (Math.abs(v.x) - 2.82) * .68); v.z *= .68; };
/** 柱脚那一截漆原来往下褪成石头色，只有上下两圈点，褪出来是一圈锯齿：整根刷成红的，靠近石墩的一圈暗一点 */
export const painted = (g) => { const P = g.attributes.position, C = g.attributes.color, S = g.attributes.pbr; for (let i = 0; i < P.count; i++) if (S.getX(i) < .3 && P.getY(i) < 1) C.setXYZ(i, .42, .033, .007); return g; };
/** 街口牌坊（初稿）。原点在两根柱子正中的地面，正面 +Z；净宽 4.2，横梁底 4.5 米。st.tier：第 1 档横匾歪着，第 3 档起扶正亮灯 */
export function archGeo(c, st) {
  if (geoOf('archway')) { // GPT 的：柱子、瓦顶、横匾、灯座都有；第 1 档整个做旧、横匾歪着，字和灯这里补
    const old = st.tier < 2, fine = st.tier > 2, tilt = { y: old ? 5.1 : 5.22, z: .14, rz: old ? -.13 : 0, x: old ? .1 : 0 }, put = () => { c.at({ sx: .925 }, () => into(c, null, { geo: once('archway', geoOf('archway'), (g) => painted(moved(g, slim))), cast: false })); c.at(tilt, () => into(c, 'archway', { node: 'plaque', sy: 1.3 })); }; old ? aged(c, put) : put(); for (const s of [1, -1]) castBox(c, s * 2.4 - .24, s * 2.4 + .24, 0, 4.7, -.24, .24); castBox(c, -3, 3, 4.7, 5.9, -.4, .4);
    c.at(tilt, () => c.face(old ? 'arch0' : 'arch1', 3.26, .42, ARCH(old), { y: .012, z: .336 }, fine ? .5 : 0, 1.6));
    if (!old) for (const s of [1, -1]) lantern(c, s * 1.836, 4.29, 0, .85, { e: fine ? 1.15 : .6 }); [-1.985, -1.19, -.4, .4, 1.19, 1.985].forEach((x, i) => { const on = fine || (!old && i % 3 !== 1); if (old ? i % 5 === 0 || i === 3 : i % 5) c.add(sphere(.075, 9, 6), on ? '#ffe2a0' : '#8d8577', on ? [.6, 0, fine ? 2.2 : 1.2] : 'gloss', { x: x * .925, y: 4.63, ...NO }); }); return; // 灯泡：第 1 档只剩三只还是灭的，第 2 档起两头的灯座改挂红灯笼，当中修好两只，第 3 档全亮
  }
  const old = st.tier < 2, fine = st.tier > 2, P = old ? '#8a6a58' : '#b8432c', T = old ? '#6c7a74' : '#2f7d73', x = 2.4;
  for (const s of [1, -1]) { c.add(cyl(.19, .17, 4.9, 12, .02), P, 'satin', { x: s * x, y: 2.55, cast: true }); c.add(lathe([[.3, 0], [.3, .12], [.24, .3], [.2, .36]], 12, 0), STONE, 'matte', { x: s * x, d: LY.stucco }); for (const y of [4.35, .55]) c.add(torus(.19, .03, 5, 14), GOLD, 'satin', { x: s * x, y, rx: H, k: old ? .6 : 1, ...NO }); }
  c.add(box(6.0, .26, .3, .03), P, 'satin', { y: 4.66, cast: true }); c.add(box(5.5, .2, .24, .03), P, 'satin', { y: 5.72 });
  for (const s of [1, -1]) c.add(box(6.6, .07, .62, .02), T, 'satin', { y: 6.0, z: s * .26, rx: s * .52, cast: true }); c.add(cyl(.07, .07, 6.7, 7, 0), old ? '#8a7a5a' : GOLD, 'satin', { y: 6.17, rz: H, ...NO }); for (const s of [1, -1]) c.add(lathe([[0, 0], [.13, .03], [.1, .2], [0, .3]], 7, 0), old ? '#8a7a5a' : GOLD, 'satin', { x: s * 3.3, y: 6.15, ...NO });
  c.at({ y: 5.22, z: .14, rz: old ? -.13 : 0, x: old ? .12 : 0 }, () => { c.add(box(3.7, .78, .1, .03), old ? '#6a5a4c' : '#5a2418', 'satin', { cast: true }); c.face(old ? 'arch0' : 'arch1', 3.54, .64, ARCH(old), { z: .056 }, fine ? .5 : 0, 1.3); c.add(box(3.7, .66, .02, 0), '#4a2a20', 'satin', { z: -.06, ...NO }); });
  if (!old) for (const s of [1, -1]) lantern(c, s * 1.95, 4.0, .02, 1.05, { e: fine ? 1.15 : .6 });
  if (fine) for (let i = 0; i < 15; i++) c.add(sphere(.05, 6, 4), i & 1 ? '#ffe2a0' : '#ffc860', [.6, 0, 2.2], { x: -1.95 + i * (3.9 / 14), y: 4.76, z: .17, ...NO });
}
/** 路边盖着蓝布的那一堆（初稿）：st.pile 到了几件（0–6），越多鼓得越高；凑齐过的露出两只轮子 */
export function pileGeo(c, st) {
  const k = st.pile / 6; shrouded(c, 0, -.05, .2, [1.0 + k * .16, .55 + k * .75, .74]); if (k > .3) shrouded(c, .12, .14, -.3, [.62, .4 + k * .5, .5]); if (st.built) for (const s of [1, -1]) { c.add(torus(.2, .05, 6, 16), INK, 'rubber', { x: s * .3, y: .24, z: .47, cast: false }); c.add(cyl(.06, .06, .05, 8, 0), GOLD, 'satin', { x: s * .3, y: .24, z: .48, rx: H, ...NO }); }
  c.at({ x: -.42, z: .5, ry: -.2 }, () => { c.add(box(.05, .62, .05, 0), WOOD, 'satin', { y: .31, z: -.03, cast: false }); c.face('pile', .74, .36, (g, w, h) => { g.fillStyle = '#fff3d8'; g.fillRect(0, 0, w, h); lines(g, L(['街坊在准备', '庙会的车'], ['We are building', 'something', 'for the fair']), w / 2, h / 2 + .005, w - .05, EN ? .1 : .14, '#5a2a1a', 1.12); }, { y: .72 }, 0, 2); });
}

/** 今晚陈伯、梅姨坐没坐在长椅上（和 data/cast.js 排班一个算法） */
const sitting = (p) => benchToday({ grocer: p.shops?.grocer?.lv || 0, gallery: p.shops?.gallery?.lv || 0, tier: p.tier, visit: p.visit | 0, both: p.both });
/** 从总装的计划里挑出这一块要看的，拼成一串，变了才重拼 */
export const cornerState = (p) => { const got = [...SETS.float.items, ...SETS.boat.items].filter((r) => p.home[r]).length; return { ch: p.ch, home: Object.fromEntries(BOARDS.flatMap((b) => SETS[b.set].items).map((r) => [r, !!p.home[r]])), tier: p.tier < 2 ? 1 : p.tier < 3 ? 2 : 3, war: !!p.war, lamps: !!p.lamps, lit: p.lamps ? LAMP_IDS.filter((id) => p.lit?.includes(id)) : [], pile: p.ch >= 5 ? got : -1, built: ['float', 'boat'].some((s) => SETS[s].items.every((r) => p.home[r])), paper: p.paper || frontOf(p.news), day: (p.visit | 0) % (DAILY.length * 6), seats: { tier: p.tier | 0, ...sitting(p) }, ...(SPECIALS[p.card] && { card: p.card }) }; };
/** 红纸条点得到的那一块：布告栏自己那只盒子厚，纸条的往外伸到它前面一点，正对着看才轮得到它 */
const slipBox = (st) => { const [x, z, ry] = FIXED.board.at, [a, y] = slipAt(st), px = x + Math.cos(ry) * a, pz = z - Math.sin(ry) * a; return new THREE.Box3(new THREE.Vector3(px - .1, y - .2, pz - .2), new THREE.Vector3(x + .7, y + .3, pz + .4)); };
/** 街口这一块。picks：点得到的几样 [{ type, id, box }] */
export function cornerChunk(atlas, st) {
  const c = new Grp(atlas, { lv: 3, seed: 9, ao: .2 }), put = (id, fn) => { const [x, z, ry] = FIXED[id]?.at || GATE; c.at({ x, z, ry }, () => fn(c, st)); }; put('sign', signGeo); put('board', boardGeo); put('gate', archGeo); if (st.pile >= 0) put('pile', pileGeo); put('bench', (k) => bench(k, 0, 0, 0, st.tier > 1 ? '#a8683c' : '#7d6c5c', st.tier < 2, FIXED.bench.box[0] - .1)); put('bench', (k) => between(k, st.seats)); dailyGeo(c, st.day); for (const id of st.lit) hungLamp(c, id);
  const [gx, gz] = GATE, own = !!geoOf('archway'), glow = [...(st.tier > 1 ? [1, -1].map((s) => ({ x: gx + s * (own ? 1.836 : 1.95), y: own ? 4.29 : 4, z: gz + .1, color: '#ff8a4a', r: 1.1, k: st.tier > 2 ? 1 : .5 })) : []), ...(st.tier > 2 ? [{ x: gx, y: 5.2, z: gz + .4, color: '#ffc060', r: 2.2, k: .6, pool: 2.6 }] : [])], full = BOARDS.filter((b) => SETS[b.set].items.every((r) => st.home[r]));
  const ch = new Chunk('corner', c, { kind: 'corner', glow: [...glow, ...lampGlow(st.lit), ...full.map((b) => ({ x: FIXED.sign.at[0], y: b.y, z: FIXED.sign.at[1] + .3, color: '#ffd080', r: 1.3, k: .3 }))] }); if (full.length) ch.always = .8; ch.key = JSON.stringify({ ...st, paper: 0 });
  const box3 = (id, w, h, d) => { const [x, z] = FIXED[id].at; return new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h, z + d / 2)); }; ch.picks = [{ type: 'sign', id: 'sign', box: box3('sign', 2.2, 3, 1.2) }, { type: 'board', id: 'board', box: box3('board', 1.3, 2.9, 2.2) }, ...(st.war ? [{ type: 'war', id: 'war', box: slipBox(st) }] : []), ...(st.pile >= 0 ? [{ type: 'pile', id: 'pile', box: box3('pile', 1.4, 1.5, 1.4) }] : [])]; return ch;
}
