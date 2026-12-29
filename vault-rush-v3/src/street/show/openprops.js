// 开场（opening.js）要用的几样东西：大印章和盖出来的章、会议桌和外卖单、吊灯、拖把、头套、背光的大圆盘。
// 标题页闲着时一次建好，演完整套拆掉；字画在街上的图集里，材质用街上那几种的克隆，不多编着色器。
//   openProps(town, root) → { 名字: Object3D, mark(i) 第 i 个章, sync() 图集送上显卡, dispose() }
import * as THREE from 'three';
import { Chunk, Grp, matsOf } from '../chunk.js';
import { CREAM, DWOOD, GOLD, H, INK, L, PI, RED, STEEL, WOOD, WOOD2, box, cyl, deform, lathe, lines, quad, sphere, text, tube } from '../kit.js';

/** 章有多大（米）：店门、路牌、同事的肚皮、猫脑门 */
const MARKS = [[2.5, 1.36, -.12], [1.5, .82, .1], [.62, .36, -.1], [.36, .215, -.1]];
/** “已收购”：红底白字一块，边上磕掉几处 */
function seal(g, w, h) {
  const r = h * .16; g.fillStyle = '#d8241a'; g.beginPath(); g.roundRect(.01, .01, w - .02, h - .02, r); g.fill(); g.strokeStyle = '#fff3dc'; g.lineWidth = h * .055; g.beginPath(); g.roundRect(h * .1, h * .1, w - h * .2, h - h * .2, r * .7); g.stroke(); text(g, L('已收购', 'BOUGHT'), w / 2, h * .53, w - h * .34, h * L(.6, .5), '#fff3dc', { sp: L(.04, 0) });
  g.globalCompositeOperation = 'destination-out'; for (const [x, y, a] of [[.02, .3, .05], [.97, .72, .06], [.44, .01, .05], [.7, .99, .045], [.2, .98, .03]]) { g.beginPath(); g.arc(x * w, y * h, a * h, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over';
}
/** 作战图，其实是外卖单：红笔圈了一圈又画了箭头 */
function menu(g, w, h) {
  g.fillStyle = '#f7ecca'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,90,50,.35)'; g.lineWidth = .008; for (const x of [.33, .66]) { g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  g.fillStyle = '#c93a22'; g.fillRect(0, 0, w, h * .24); text(g, L('面馆 外卖单', 'TAKEOUT MENU'), w / 2, h * .125, w * .86, h * .17, '#fff3d6', { sp: .03 });
  const row = L([['牛肉面', '三碗'], ['加蛋', '三个'], ['不要葱', '']], [['Beef noodles', 'x3'], ['Extra egg', 'x3'], ['NO ONIONS', '']]); row.forEach(([a, b], i) => { const y = h * (.38 + i * .215); g.textAlign = 'left'; text(g, a, w * .3, y, w * .44, h * .16, '#3a2418'); if (b) text(g, b, w * .78, y, w * .26, h * .14, '#3a2418'); });
  g.strokeStyle = '#d8241a'; g.lineCap = 'round'; g.lineWidth = .026; g.beginPath(); g.ellipse(w * .29, h * .81, w * .25, h * .125, -.04, .3, 6.9); g.stroke(); g.beginPath(); g.moveTo(w * .92, h * .5); g.quadraticCurveTo(w * .86, h * .86, w * .6, h * .82); g.moveTo(w * .66, h * .74); g.lineTo(w * .59, h * .82); g.lineTo(w * .67, h * .89); g.stroke();
}
const MAKE = {
  /** 原点在握着它的两只手中间，章面朝 +Z */
  stamp: (c) => { c.add(box(.98, .56, .17, .03), WOOD2, 'satin', { z: .62 }); c.add(box(.9, .5, .07, .02), RED, 'satin', { z: .73 }); c.add(cyl(.085, .11, .6, 12, .01), DWOOD, 'satin', { z: .27, rx: H }); c.add(sphere(.17, 14, 10), GOLD, 'gloss', { z: -.08 }); c.add(cyl(.17, .17, .05, 14, .01), GOLD, 'gloss', { z: .52, rx: H }); },
  /** 桌面：原点在桌面底下正中 */
  top: (c) => { c.add(cyl(.86, .86, .07, 24, .02), WOOD2, 'satin', { y: .035 }); c.add(cyl(.76, .76, .012, 24, 0), '#c98f58', 'satin', { y: .074 }); },
  /** 一条桌腿：原点在顶上，往下长 */
  leg: (c) => c.add(cyl(.045, .034, .72, 8, 0), DWOOD, 'satin', { y: -.36 }),
  menu: (c) => { c.add(box(1.16, .012, .8, 0), '#e6d8b0', 'matte', {}); c.face('op:menu', 1.14, .78, menu, { rx: -H, y: .012 }, 0, 4); },
  /** 吊灯：原点在灯泡 */
  lamp: (c) => { c.add(lathe([[.05, .26], [.09, .24], [.34, .02], [.33, 0], [.07, .2], [.02, .22]], 20, .004), '#2f6a5c', 'gloss'); c.add(sphere(.085, 12, 9), '#fff0c0', [.6, 0, 3.2], { y: .05 }); c.add(cyl(.012, .012, 4, 5, 0), INK, 'satin', { y: 2.2 }); },
  /** 第三位成员：一根插在水桶里的拖把，戴着眼罩、打着领结。原点在桶底 */
  mop: (c) => {
    c.add(lathe([[0, 0], [.19, 0], [.25, .36], [.27, .38], [.25, .39], [.23, .37], [.17, .04], [0, .04]], 18, .004), STEEL, 'metal'); c.add(cyl(.026, .026, 1.2, 8, 0), WOOD, 'satin', { y: .72 }); c.add(sphere(.27, 16, 12), CREAM, 'cloth', { y: 1.42, sy: .82 });
    for (let i = 0; i < 26; i++) { const a = (i / 26) * PI * 2, r = .2 + (i % 3) * .035, d = .38 + (i * 7 % 5) * .035, k = Math.cos(a) > .35 ? .42 : 1; c.add(tube([[Math.sin(a) * .06, 1.63, Math.cos(a) * .06], [Math.sin(a) * r * 1.15, 1.55, Math.cos(a) * r * 1.15], [Math.sin(a) * r * 1.35, 1.52 - d * .55 * k, Math.cos(a) * r * 1.3], [Math.sin(a) * r * 1.4, 1.52 - d * k, Math.cos(a) * r * 1.3]], .034, 7, 6), i & 1 ? '#efe4cc' : '#fff8e8', 'cloth'); }
    c.add(deform(box(.5, .15, .03, .01), (v) => { v.z += .27 - v.x * v.x * 1.5; }), INK, 'satin', { y: 1.42, z: .03 }); for (const s of [-1, 1]) { c.add(sphere(.062, 12, 9), '#ffffff', 'gloss', { x: s * .115, y: 1.425, z: .275, sz: .5 }); c.add(sphere(.03, 10, 7), INK, 'gloss', { x: s * .105, y: 1.42, z: .306, sz: .5 }); }
    for (const s of [-1, 1]) c.add(box(.13, .11, .05, .02), RED, 'satin', { x: s * .075, y: 1.12, z: .05, rz: s * .25 }); c.add(sphere(.035, 8, 6), '#b8301c', 'satin', { y: 1.12, z: .08 });
  },
  /** 头套：黑布袋，掏两个眼洞，后脑勺打个结。原点在脖子 */
  hood: (c) => { c.add(deform(sphere(.46, 20, 16), (v) => { v.y = v.y * 1.06 + .4; if (v.y < .02) v.y = .02; const a = Math.atan2(v.x, v.z), k = 1 + .035 * Math.sin(a * 9) * (v.y < .3 ? 1.6 : .5); v.x *= k; v.z *= k; }), '#241c26', 'cloth'); for (const s of [-1, 1]) c.add(sphere(.1, 14, 10), '#fff8ea', 'gloss', { x: s * .16, y: .46, z: .4, sy: 1.2, sz: .35, ry: s * .3 }); c.add(sphere(.075, 9, 7), '#241c26', 'cloth', { y: .92 }); },
  /** 背光：亮得发白的一轮，原点在圆心，朝 +Z */
  disc: (c) => { c.add(cyl(2.7, 2.7, .02, 48, 0), '#ffd27a', [.6, 0, 2.1], { rx: H, ao: 0, cast: false }); c.add(cyl(2.35, 2.35, .02, 48, 0), '#fff0c8', [.6, 0, 2.7], { rx: H, z: .02, ao: 0, cast: false }); },
};
MARKS.forEach(([w, h, rz], i) => { MAKE['mark' + i] = (c) => c.face('op:seal', w, h, seal, { rz, rough: .5 }, .12, 1.6); });
void lines; void quad;

export function openProps(town, root) {
  const all = [], mats = matsOf('opening'), P = { root: new THREE.Group() }; mats.lamp(1); P.root.name = 'opening'; root.add(P.root);
  for (const id in MAKE) { const g = new Grp(town.atlas, { lv: 3, ao: .12 }); MAKE[id](g); const c = new Chunk('op:' + id, g, { mats, kind: 'prop' }); for (const m of c.meshes) m.castShadow = id !== 'disc' && m.material === mats.city; c.group.visible = false; all.push(c); P.root.add(c.group); P[id] = c.group; }
  const twin = (id, name) => { const o = P[id].clone(); P.root.add(o); P[name] = o; }; for (const i of [1, 2, 3]) twin('leg', 'leg' + i); for (const i of [1, 2]) twin('hood', 'hood' + i); P.leg0 = P.leg; P.hood0 = P.hood;
  P.mark = (i) => P['mark' + i]; P.sync = () => town.atlas.flush(); P.dispose = () => { for (const c of all.splice(0)) c.dispose(); P.root.removeFromParent(); P.root.clear(); };
  return P;
}
