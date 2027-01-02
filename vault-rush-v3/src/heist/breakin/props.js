// 破门演出的道具：牌子、横幅、长脚的快递箱和盆栽、柜台上会被错按的六样东西、咖啡杯、打瞌睡的保安。
// 每一趟只造这趟用得着的，进场时一次造好（第一帧在黑幕里先露一面），演完 dispose() 整套拆掉：几何、那张贴图、材质都放掉，场景里一件不剩。
// 每件一个网格（牌子另加一张字），材质用全场共用的玩具材质，不添新着色器；不进合批（solo），这样才放得掉。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, soft, torus, lathe, extrude, rrect } from '../../art/kit.js';
import { createCharacter } from '../../art/characters.js';
import { fitText } from '../../art/materials.js';
import { L } from '../../i18n.js';

const PI = Math.PI, BRASS = '#d9a441', INK = '#2f2420', CREAM = '#fff3d8';
/** 一张 1024×512 的图：每格 [x, y, 宽, 高, 画什么] */
const CELLS = {
  pull: [0, 0, 256, 256, (g, w, h) => { g.fillStyle = '#1f7a4a'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 30); g.fill(); g.lineWidth = 10; g.strokeStyle = CREAM; g.stroke(); fitText(g, L('拉', 'PULL'), w / 2, h / 2 + 8, w * .78, 190, { color: CREAM }); }],
  banner: [0, 262, 1024, 200, (g, w, h) => { g.fillStyle = '#d8281c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc23d'; g.fillRect(0, 8, w, 9); g.fillRect(0, h - 17, w, 9); fitText(g, L('快搬公司，上门取件', 'QUICK MOVERS WE PICK UP'), w / 2, h / 2 + 6, w * .92, 118, { color: '#fff6e0', spacing: 6 }); }],
  fragile: [262, 0, 256, 128, (g, w, h) => { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); g.lineWidth = 8; g.strokeStyle = '#d8281c'; g.strokeRect(8, 8, w - 16, h - 16); fitText(g, L('易碎 易怒', 'FRAGILE EGO'), w / 2, h / 2 + 4, w * .82, 70, { color: '#d8281c' }); }],
};
const face = (g, id, w, h) => { const [x, y, cw, ch] = CELLS[id], p = new THREE.PlaneGeometry(w, h), u = p.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (x + 2 + u.getX(i) * (cw - 4)) / 1024, 1 - (y + 2 + (1 - u.getY(i)) * (ch - 4)) / 512); return p; };

/** 一双小短腿：箱子和盆栽底下露出来的鞋 */
const shoes = (k, y = 0) => k.both((q, s) => { q.add(cyl(.065, .06, .16, 10, .01), '#3a4a78', 'satin', { x: s * .14, y: y + .16 }); q.add(soft(.16, .11, .27, .05), '#d8391f', 'gloss', { x: s * .14, y: y + .055, z: .05 }); });
/** 一蓬大叶子 */
const leaves = (k, y, n = 11, r = .42) => { for (let i = 0; i < n; i++) { const a = i * 2.4, up = .35 + (i / n) * .75; k.add(extrude([[0, 0], [.1, .16], [.12, .34], [.05, .56], [0, .66], [-.05, .56], [-.12, .34], [-.1, .16]], .02, .006), i % 3 ? '#3f8a44' : '#5fae50', 'satin', { x: Math.sin(a) * r * .2, z: Math.cos(a) * r * .2, y, rx: (1.15 - up) * 1.0, ry: a, s: r / .42, order: 'YXZ' }); } };
const pot = (k, y = 0, s = 1) => { k.add(lathe([[0, 0], [.2 * s, 0], [.27 * s, .36 * s], [.31 * s, .36 * s], [.31 * s, .45 * s], [.25 * s, .45 * s], [.24 * s, .4 * s], [0, .4 * s]], 22, .012), '#c8623a', 'satin', { y }); };

/** 柜台上的东西：原点在台面，正面朝 +Z（朝柜员） */
const DESK = {
  punch: (k) => { k.add(soft(.36, .4, .22, .05), '#5a7a8c', 'gloss', { y: .2 }); k.add(cyl(.12, .12, .03, 26, .008), CREAM, 'satin', { y: .27, z: .115, rx: PI / 2 }); k.add(box(.012, .085, .012, .002), INK, 'satin', { y: .3, z: .135 }); k.add(box(.06, .012, .012, .002), INK, 'satin', { x: .026, y: .27, z: .135 }); k.add(box(.2, .03, .05, .006), INK, 'satin', { y: .1, z: .1 }); k.add(soft(.2, .05, .14, .02), '#ffc23d', 'gloss', { y: .42 }); }, // 打卡机
  card: (k) => { k.add(box(.15, .24, .01, .002), CREAM, 'matte', {}); for (let i = 0; i < 4; i++) k.add(box(.11, .014, .013, 0), '#d8391f', 'matte', { y: .07 - i * .045 }); },
  coffee: (k) => { k.add(soft(.36, .5, .3, .05), '#c8372a', 'gloss', { y: .27 }); k.add(box(.27, .19, .09, .01), INK, 'satin', { y: .17, z: .13 }); k.add(cyl(.028, .02, .07, 10, .004), '#cfd6d8', 'chrome', { y: .25, z: .14 }); k.add(cyl(.05, .04, .09, 14, .006), CREAM, 'gloss', { y: .115, z: .14 }); k.add(cyl(.06, .06, .05, 18, .012), '#f0301a', 'gloss', { y: .54 }); k.add(torus(.06, .014, 8, 18), BRASS, 'brass', { y: .52, rx: PI / 2 }); }, // 咖啡机：顶上也有个红钮
  bell: (k) => { k.add(cyl(.19, .2, .04, 24, .01), INK, 'satin', { y: .02 }); k.add(sphere(.17, 22, 12), '#ffc23d', 'gold', { y: .05, sy: .8 }); k.add(cyl(.03, .03, .08, 12, .008), '#f0301a', 'gloss', { y: .21 }); }, // 服务铃
  radio: (k) => { k.add(soft(.46, .28, .16, .05), '#3f8a7a', 'gloss', { y: .15 }); k.add(cyl(.09, .09, .02, 22, .006), CREAM, 'satin', { x: -.11, y: .16, z: .085, rx: PI / 2 }); for (let i = 0; i < 4; i++) k.add(box(.15, .012, .012, .002), INK, 'satin', { x: .12, y: .22 - i * .035, z: .083 }); k.add(cyl(.035, .035, .05, 14, .01), '#f0301a', 'gloss', { y: .31 }); k.add(cyl(.007, .007, .42, 6, 0), '#cfd6d8', 'chrome', { x: .19, y: .46, rz: -.4 }); }, // 收音机
  staple: (k) => { k.add(soft(.13, .06, .42, .02), INK, 'satin', { y: .03 }); k.add(soft(.12, .09, .4, .03), '#f0301a', 'gloss', { y: .16, rx: .16 }); k.add(box(.08, .12, .05, .01), '#cfd6d8', 'chrome', { y: .09, z: .16 }); }, // 订书机
  popper: (k) => { k.add(cyl(.17, .06, .34, 18, .01), '#7a4ac8', 'gloss', { y: .2 }); for (let i = 0; i < 3; i++) k.add(cyl(.172 - i * .034, .165 - i * .034, .035, 18, .004), '#ffc23d', 'gloss', { y: .33 - i * .09 }); k.add(sphere(.05, 12, 8), '#f0301a', 'gloss', { y: .41 }); }, // 礼花筒
};
/** 三对错按的东西：[先按的, 后按的]，按哪家银行轮 */
export const WRONG = [['punch', 'coffee'], ['bell', 'radio'], ['staple', 'popper']];

const MAKE = {
  bar: (k) => { k.add(cyl(.03, .03, .7, 12, .01), BRASS, 'brass', {}); for (const y of [.28, -.28]) k.add(soft(.06, .1, .14, .02), BRASS, 'brass', { y, z: -.06 }); }, // 连根拔下来的门把手
  cup: (k) => { k.add(lathe([[0, 0], [.055, 0], [.075, .15], [.062, .15], [.048, .02], [0, .02]], 16, .004), CREAM, 'gloss', { y: -.07 }); k.add(torus(.04, .011, 6, 14, PI), CREAM, 'gloss', { x: .07, rz: -PI / 2 }); },
  board: (k) => { k.add(box(.34, .44, .02, .006), '#8a5a34', 'satin', {}); k.add(box(.3, .37, .012, 0), CREAM, 'matte', { y: -.02, z: .012 }); k.add(box(.12, .05, .04, .008), '#cfd6d8', 'chrome', { y: .21, z: .01 }); for (let i = 0; i < 6; i++) k.add(box(i % 2 ? .22 : .16, .014, .004, 0), '#857a70', 'matte', { y: .11 - i * .05, z: .02 }); }, // 填单子的夹板
  shrub: (k) => { pot(k, 0, 1.05); leaves(k, .42, 12, .5); }, // 躲在后头的那盆
  walker: (k) => { shoes(k); pot(k, .24, 1.3); leaves(k, .76, 14, .66); }, // 长脚的盆栽
  tuft: (k) => { leaves(k, 0, 9, .36); }, // 顶在头上的那蓬
  parcel: (k) => { shoes(k); k.add(box(1.02, .86, .9, .02), '#c99a62', 'matte', { y: .69 }); k.add(box(.16, .87, .91, .01), '#e8cfa0', 'gloss', { y: .69 }); k.add(box(1.03, .87, .14, .01), '#e8cfa0', 'gloss', { y: .69 }); },
  lid: (k) => { k.add(box(1.08, .07, .96, .015), '#b98850', 'matte', {}); k.add(box(.16, .075, .97, .01), '#e8cfa0', 'gloss', {}); k.both((q, s) => { q.add(extrude(rrect(.36, .2, .09), .05, .015), '#d8391f', 'gloss', { x: s * .2, y: .13, rz: s * .35 }); }); k.add(sphere(.08, 12, 8), '#d8391f', 'gloss', { y: .1 }); },
  rod: (k) => { k.add(cyl(.035, .035, 4.1, 10, .01), BRASS, 'brass', { rz: PI / 2 }); k.both((q, s) => q.add(sphere(.075, 12, 9), BRASS, 'brass', { x: s * 2.07 })); },
  stand: (k, y) => { k.add(cyl(.17, .2, .05, 20, .012), '#5a4038', 'satin', { y: .025 }); k.add(cyl(.03, .035, y - .07, 10, 0), BRASS, 'brass', { y: y / 2 }); k.add(cyl(.25, .22, .05, 24, .012), '#5a4038', 'satin', { y: y - .026 }); }, // 旁边没有台面时垫在底下的小圆几
  snot: (k) => { k.add(sphere(.1, 18, 12), '#cdeef6', 'gloss', { z: .09 }); k.add(sphere(.022, 8, 6), '#ffffff', 'gloss', { x: -.04, y: .05, z: .16 }); }, // 打瞌睡那位的鼻涕泡：原点在鼻孔
  crack: (k) => { // 一脚踹穿的玻璃：靴子周围一圈尖茬，往外爬几道裂纹。两面都看得见，原点在洞中间
    for (let i = 0; i < 11; i++) { const a = i * .571 + (i % 2) * .09, l = .1 + (i * 7 % 5) * .022; k.add(extrude([[-.045, 0], [.045, 0], [(i % 3 - 1) * .02, -l]], .022, .003), '#eefcff', 'gloss', { x: Math.sin(a) * .235, y: Math.cos(a) * .235, rz: -a, ao: 0 }); k.add(extrude([[-.05, 0], [.05, 0], [0, .075]], .026, .003), '#9fdbe2', 'gloss', { x: Math.sin(a + .28) * .215, y: Math.cos(a + .28) * .215, rz: -a - .28, ao: 0 }); }
    for (let i = 0; i < 9; i++) { let a = i * .698 + .2, x = Math.sin(a) * .24, y = Math.cos(a) * .24; for (let j = 0; j < 2 + (i % 2); j++) { if (Math.cos(a) < -.3) break; const l = .1 + (i * 5 % 4) * .018, b = a + (j % 2 ? -.34 : .22); k.add(box(.015 - j * .003, l, .014, 0), '#ffffff', 'gloss', { x: x + Math.sin(b) * l / 2, y: y + Math.cos(b) * l / 2, rz: -b, ao: 0 }); x += Math.sin(b) * l; y += Math.cos(b) * l; } }
  },
  tag: (k) => { k.add(box(.74, .74, .03, .01), '#fff3d8', 'gloss', {}); },
};

/** 玩家在系统里关了动画 */
export const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** 演出开头藏着的人和车，黑幕里也先露一面：影子用的着色器要等它们第一次投影才编，不先画一次，车一露头就顿一下 */
export const peek = (S, ...roots) => { for (const r of roots) { S.warm.push(r); r.traverse((o) => { if (o !== r && o.isMesh && o.visible && o.castShadow) S.warm.push(o); }); } };

export class Props {
  constructor(S) { this.S = S; this.root = new THREE.Group(); this.root.name = 'bk-props'; S.scene.add(this.root); this.geo = []; this.men = []; this.mat = this.tex = null; }
  _own(m) { m.userData.solo = true; this.geo.push(m.geometry); return m; }
  /** 造一件，先藏着。放在哪、怎么动由桥段说 */
  make(id, to = this.root, arg = 0) { const k = new Kit({ ao: .16 }); (MAKE[id] || DESK[id])(k, arg); const m = this._own(k.mesh()); m.name = 'bk:' + id; m.visible = false; to.add(m); this.S.warm.push(m); return m; }
  /** 贴图上的一格字，w × h 米。两面都看得见的再叫一次转个身 */
  text(id, w, h, to) {
    if (!this.mat) { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); for (const [x, y, cw, ch, draw] of Object.values(CELLS)) { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); draw(g, cw, ch); g.restore(); } this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: .65, transparent: true, alphaTest: .02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); }
    const m = this._own(new THREE.Mesh(face(null, id, w, h), this.mat)); m.receiveShadow = true; to.add(m); this.S.warm.push(m); return m;
  }
  /** 门扇那一类由 door.js 造好的组，拿来一起管着拆 */
  take(g, to = this.root) { g.traverse((o) => { if (o.isMesh) { this._own(o); this.S.warm.push(o); } }); to.add(g); return g; }
  /** 临时演员：只在演出里出现的人 */
  man(o) { const ch = createCharacter(o); this.root.add(ch.root); this.men.push(ch); return ch; }
  dispose() {
    if (!this.root) return; const mine = new Set(); this.root.removeFromParent(); for (const m of this.S.warm) if (m.userData?.solo && this.geo.includes(m.geometry)) { m.removeFromParent(); mine.add(m); } this.S.warm = this.S.warm.filter((m) => !mine.has(m));
    for (const g of this.geo) g.dispose(); for (const c of this.men) c.mesh.geometry.dispose(); this.mat?.dispose(); this.tex?.dispose(); this.root = this.mat = this.tex = null; this.geo = []; this.men = [];
  }
}
/** 封路的卷闸横在大门口，低机位时正好拦在人脸前、把高帽子切成两截：演的时候收起来，交还操作再摆上 */
export const bars = (S, on) => { for (const o of S.scene.children) if (o.name === 'shutter') o.visible = on; };
