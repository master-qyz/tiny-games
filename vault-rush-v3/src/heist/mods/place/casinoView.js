// 赌场看得见的东西：八只铁皮老虎（初稿模型）、头顶的灯、肚子上的牌子、墙头霓虹和门厅那片夜晚的颜色、招财金虎。
// 规则和状态全在 casino.js，这里每帧只看每只虎的 st / t / show / spin() 摆样子。
//   换模型：只换 tigerParts()（零件）、RIG（零件挂在哪）、goldTiger()（镇店货）三样，下面的 CasinoView 不用动。
//   零件用 toyMat 的普通网格，由 ToyBatch 收进全场那一次绘制；灯、光晕、牌子、霓虹、光斑另外各画一次。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { NIGHT_COLOR, SAY } from '../../../data/special.js';
import { TIGER } from '../../../data/tune.js';
import { Kit, box, cyl, lathe, sphere, capsule, horn, extrude, rrect, starPts, torus, cachedGeo } from '../../../art/kit.js';
import { toyMat, textTex, fitText, canvasTex } from '../../../art/materials.js';
import { FONT } from '../../../core/fonts.js';
import { clamp, damp, wrapAngle } from '../../../core/util.js';
import { CALM, say, tenths } from './kit.js';

const PI = Math.PI, H = PI / 2, OR = '#ff7d12', BLK = '#231a20', CRM = '#fff0d2', MOUTH = '#6a1018', PINK = '#ff7f8c', AU = '#ffc02e', AU2 = '#ffd66a', RED = '#a3141c';
/**
 * 一只虎的骨架，米；原点在底座正中的地面上，脸朝 +Z，左右是 X。
 * head jaw cheek tongue 是活动零件的转轴；jaw、cheek 写在 head 里的坐标，tongue 写在 jaw 里的坐标
 */
export const RIG = {
  size: [1.92, 2.5, 1.6], // 宽 高 深（宽算上灯拱）
  head: [0, 1.04, 0.04], pitch: -0.3, // 抬着头，俯视的镜头才看得见嘴
  jaw: [0, 0.2, -0.26], open: 0.62, // 下巴往下转最多几弧度
  cheek: [0.42, 0.22, 0.32], tongue: [0, 0.03, 0.72], mouth: [0, TIGER.mouthH, 0.62],
  arch: { at: [0, 1.4, -0.16], r: 0.96, tilt: -0.3, from: PI + 0.12, to: -0.12, out: 0.12 }, // 十盏灯排在这道拱上，从虎的右手边数到左手边（屏幕上从左到右）
  board: { at: [0, 0.5, 0.68], tilt: -0.42, w: 0.86, h: 0.42 }, button: [0.62, 0.72, 0.62],
};
/** 第 i 盏灯在哪（虎自己的坐标） */
export function lampAt(i, out = new THREE.Vector3()) { const A = RIG.arch, a = A.from + ((A.to - A.from) * (i + 0.5)) / 10, y = Math.sin(a) * A.r, c = Math.cos(A.tilt), s = Math.sin(A.tilt); return out.set(Math.cos(a) * A.r, A.at[1] + y * c - A.out * s, A.at[2] + y * s + A.out * c); }

/** 贴在椭球面上的一小片：u 左右、v 上下（弧度），w h 米 */
const onEgg = (k, [a, b, c], [x, y, z], u, v, w, h, col, { rz = 0, off = 0.004, d = 0.02, surf = 'paint' } = {}) => k.add(box(w, h, d, 0.006), col, surf, { x: x + Math.sin(u) * Math.cos(v) * (a + off), y: y + Math.sin(v) * (b + off), z: z + Math.cos(u) * Math.cos(v) * (c + off), order: 'YXZ', ry: u, rx: -v, rz, ao: 0 });
const kitGeo = (key, build, ao = 0.14) => cachedGeo('tg_' + key, () => { const k = new Kit({ ao }); build(k); return k.geometry(); });
/**
 * 铁皮老虎的零件（初稿）。返回 { 名字: BufferGeometry }，都带 color、pbr，配 toyMat：
 *   stand 底座、灯拱、灯座、牌子框（不动）　body 身子四肢尾巴（只会压扁一点）　head 上半个头（转）　jaw 下巴（绕后面的轴张开）
 *   cheek 一边的腮帮子（放大缩小）　tongue 舌头（竖着伸缩）　eyes 睁着的眼 / shut 眯成缝的眼（二选一）　star 金灯后面那颗星（挪到金灯那儿）
 */
export function tigerParts() {
  const E = [0.62, 0.5, 0.53], C = [0, 0.36, 0.06], cut = 0.6 * PI, lip = Math.cos(cut) * E[1], brim = Math.sin(cut), egg = { sx: E[0], sy: E[1], sz: E[2] }, J = RIG.jaw, BD = [0.53, 0.52, 0.46], B0 = [0, 0.62, 0];
  return {
    stand: kitGeo('stand', (k) => {
      k.add(lathe([[0, 0], [0.8, 0], [0.8, 0.05], [0.74, 0.12], [0, 0.12]], 20, 0), RED, 'paint'); k.add(torus(0.785, 0.024, 3, 20), AU, 'gold', { y: 0.05, rx: H });
      const A = RIG.arch, arc = (r) => Array.from({ length: 13 }, (_, i) => { const a = A.from + ((A.to - A.from) * i) / 12; return [Math.cos(a) * r, Math.sin(a) * r]; }), band = (r0, r1, d) => extrude([...arc(r1), ...arc(r0).reverse()], d, 0, { crease: 0.6 });
      k.at({ x: A.at[0], y: A.at[1], z: A.at[2], rx: A.tilt }, () => { k.add(band(A.r - 0.15, A.r + 0.15, 0.07), '#b3121a', 'paint'); k.add(band(A.r + 0.14, A.r + 0.18, 0.11), AU, 'gold'); k.add(band(A.r - 0.18, A.r - 0.14, 0.11), AU, 'gold'); for (let i = 0; i < 10; i++) { const a = A.from + ((A.to - A.from) * (i + 0.5)) / 10; k.add(cyl(0.13, 0.12, 0.05, 8, 0), AU2, 'gold', { x: Math.cos(a) * A.r, y: Math.sin(a) * A.r, z: 0.05, rx: H }); } });
      const W = RIG.board; k.at({ x: W.at[0], y: W.at[1], z: W.at[2], rx: W.tilt }, () => k.add(extrude(rrect(W.w + 0.1, W.h + 0.1, 0.07, 2), 0.07, 0.015), AU, 'gold', { z: -0.045 }));
    }),
    body: kitGeo('body', (k) => {
      k.add(sphere(1, 16, 11), OR, 'paint', { y: B0[1], sx: BD[0], sy: BD[1], sz: BD[2] }); k.add(sphere(0.4, 12, 7), CRM, 'paint', { y: 0.6, z: 0.17, sz: 0.8, ao: 0 });
      for (const q of [1, -1]) {
        for (const [v, w] of [[0.5, 0.3], [0.12, 0.36], [-0.26, 0.32]]) onEgg(k, BD, B0, q * 1.55, v, w, 0.075, BLK, { rz: q * 0.12 });
        k.add(sphere(0.27, 10, 7), OR, 'paint', { x: q * 0.43, y: 0.36, z: 0.1, sz: 1.2 }); k.add(sphere(0.17, 9, 6), CRM, 'paint', { x: q * 0.45, y: 0.22, z: 0.46, sy: 0.66, sz: 1.15 });
        k.add(horn([[q * 0.44, 0.95, 0.12], [q * 0.62, 0.84, 0.32], [q * 0.54, 0.72, 0.58]], 0.145, 0.115, 4, 7), OR, 'paint'); k.add(sphere(0.13, 9, 6), CRM, 'paint', { x: q * 0.52, y: 0.7, z: 0.63, sy: 0.85 });
      }
      k.add(horn([[-0.12, 0.3, -0.38], [-0.44, 0.26, -0.56], [-0.72, 0.42, -0.46], [-0.78, 0.76, -0.4]], 0.085, 0.075, 8, 6), OR, 'paint'); k.add(sphere(0.1, 8, 5), BLK, 'paint', { x: -0.78, y: 0.8, z: -0.4 });
      k.add(torus(0.4, 0.045, 4, 16), '#d8180e', 'gloss', { y: 1.0, z: 0.03, rx: H - 0.12 }); k.add(sphere(0.085, 8, 5), AU, 'gold', { y: 0.93, z: 0.46 });
    }),
    head: kitGeo('head', (k) => {
      const S = (geo, col, surf = 'paint', o = {}) => k.add(geo, col, surf, { x: C[0], y: C[1], z: C[2], ...egg, ...o });
      S(new THREE.SphereGeometry(1, 20, 9, 0, PI * 2, 0, cut), OR); k.add(new THREE.CircleGeometry(brim, 24), MOUTH, 'matte', { x: C[0], y: C[1] + lip, z: C[2], rx: H, sx: E[0], sy: E[2], ao: 0 }); // 上颚朝下
      S(new THREE.SphereGeometry(1.014, 14, 2, H - 1.25, 2.5, H - 0.6, 0.48), BLK, 'paint', { ao: 0 }); // 眼罩
      for (const [v, w] of [[1.12, 0.28], [0.93, 0.21], [0.76, 0.25]]) onEgg(k, E, C, 0, v, w, 0.05, BLK); onEgg(k, E, C, 0, 0.94, 0.05, 0.2, BLK, { off: 0.006 }); // 王
      for (const q of [1, -1]) {
        for (const [u, v, w] of [[1.7, 0.42, 0.3], [1.62, 0.12, 0.27], [1.55, -0.14, 0.22]]) onEgg(k, E, C, q * u, v, w, 0.07, BLK, { rz: q * 0.1 });
        k.add(cyl(0.18, 0.18, 0.1, 12, 0.02), OR, 'paint', { x: q * 0.43, y: C[1] + 0.44, z: 0.06, rx: H }); k.add(cyl(0.11, 0.11, 0.02, 12, 0), CRM, 'paint', { x: q * 0.43, y: C[1] + 0.44, z: 0.12, rx: H, ao: 0 });
        k.add(sphere(0.17, 10, 6), CRM, 'paint', { x: q * 0.135, y: C[1] - 0.07, z: C[2] + 0.44, sy: 0.72, sz: 0.8 }); k.add(cyl(0.055, 0.006, 0.17, 7, 0), '#fffdf2', 'gloss', { x: q * 0.25, y: C[1] + lip - 0.07, z: C[2] + 0.42, rx: PI, ao: 0 }); // 腮、上牙
        for (const [v, r] of [[0.02, 0.12], [-0.06, 0], [-0.14, -0.12]]) k.add(box(0.3, 0.014, 0.014, 0), '#fff8e6', 'satin', { x: q * 0.44, y: C[1] + v, z: C[2] + 0.46, ry: q * 0.35, rz: q * r, ao: 0 });
      }
      k.add(sphere(0.09, 9, 5), '#e8354a', 'gloss', { y: C[1] + 0.05, z: C[2] + 0.57, sx: 1.3, sy: 0.8, sz: 0.7, ao: 0 });
    }),
    jaw: kitGeo('jaw', (k) => k.at({ x: -J[0], y: -J[1], z: -J[2] }, () => {
      k.add(new THREE.SphereGeometry(1, 20, 4, 0, PI * 2, cut, PI - cut), OR, 'paint', { y: C[1] - 0.004, z: C[2], ...egg }); k.add(new THREE.CircleGeometry(brim * 0.99, 24), '#8a1822', 'matte', { y: C[1] + lip - 0.006, z: C[2], rx: -H, sx: E[0], sy: E[2], ao: 0 });
      k.add(sphere(0.24, 10, 5), CRM, 'paint', { y: C[1] - 0.25, z: C[2] + 0.27, sx: 1.25, sy: 0.6, ao: 0 }); for (const q of [1, -1]) k.add(cyl(0.045, 0.006, 0.12, 7, 0), '#fffdf2', 'gloss', { x: q * 0.3, y: C[1] + lip + 0.05, z: C[2] + 0.36, ao: 0 });
    })),
    cheek: kitGeo('cheek', (k) => { k.add(sphere(0.3, 14, 9), OR, 'paint'); k.add(sphere(0.2, 10, 6), '#ff6632', 'paint', { z: 0.125, sz: 0.92, ao: 0 }); }),
    tongue: kitGeo('tongue', (k) => { k.add(box(0.27, 0.05, 0.2, 0.02), PINK, 'gloss', { z: -0.08, ao: 0 }); k.add(capsule(0.13, 0.2, 3, 8), PINK, 'gloss', { y: -0.13, sz: 0.32, ao: 0 }); }),
    eyes: kitGeo('eyes', (k) => { for (const q of [1, -1]) { onEye(k, q, sphere(0.125, 10, 6), '#fffbe8', 0.02, 0.4); onEye(k, q, sphere(0.068, 8, 5), '#1c1216', 0.06, 0.35); onEye(k, q, sphere(0.024, 6, 4), '#ffffff', 0.088, 0.5, -0.03, 0.035); } }),
    shut: kitGeo('shut', (k) => { for (const q of [1, -1]) onEye(k, q, torus(0.1, 0.022, 5, 10, PI), CRM, 0.03, 1); }),
    star: kitGeo('star', (k) => k.add(extrude(starPts(0.24, 0.155, 8), 0.05, 0.012), '#ffb400', 'gold', { z: -0.03, ao: 0 })),
  };
  function onEye(k, q, g, col, off, sz, dx = 0, dy = 0) { const u = q * 0.42, v = 0.34; k.add(g, col, 'gloss', { x: Math.sin(u) * Math.cos(v) * (E[0] + off) + dx, y: C[1] + Math.sin(v) * (E[1] + off) + dy, z: C[2] + Math.cos(u) * Math.cos(v) * (E[2] + off), order: 'YXZ', ry: u, rx: -v, sz, ao: 0 }); }
}
/** 招财金虎（初稿）：坐着举一只爪的小金虎，高 0.86 米，原点在底部正中，脸朝 +Z。抱得动，所以比老虎小一圈 */
export function goldTiger() {
  const m = new THREE.Mesh(kitGeo('trophy', (k) => {
    const G = '#ffc02c', D = '#7a3a08', L0 = '#ffe08a'; k.add(cyl(0.3, 0.28, 0.07, 20, 0.015), '#8e1a20', 'paint', { y: 0.035 }); k.add(torus(0.29, 0.016, 4, 20), G, 'gold', { y: 0.06, rx: H });
    k.add(sphere(0.23, 18, 12), G, 'gold', { y: 0.28, sz: 0.88 }); k.add(sphere(0.16, 14, 9), L0, 'gold', { y: 0.27, z: 0.09, sz: 0.8 }); k.add(sphere(0.24, 20, 14), G, 'gold', { y: 0.6, sx: 1.08, sy: 0.9, sz: 0.92 });
    for (const q of [1, -1]) { k.add(sphere(0.12, 12, 8), G, 'gold', { x: q * 0.17, y: 0.13, z: 0.08, sz: 1.2 }); k.add(cyl(0.075, 0.075, 0.05, 12, 0.015), G, 'gold', { x: q * 0.17, y: 0.79, z: 0.02, rx: H }); k.add(sphere(0.05, 10, 7), '#fff6dc', 'gloss', { x: q * 0.095, y: 0.64, z: 0.2, sz: 0.4, ao: 0 }); k.add(sphere(0.026, 8, 6), '#1c1216', 'gloss', { x: q * 0.09, y: 0.64, z: 0.222, sz: 0.4, ao: 0 }); k.add(sphere(0.06, 10, 7), L0, 'gold', { x: q * 0.05, y: 0.54, z: 0.2, sy: 0.75 }); }
    k.add(horn([[0.17, 0.36, 0.06], [0.3, 0.48, 0.12], [0.27, 0.66, 0.14]], 0.06, 0.055, 6, 8), G, 'gold'); k.add(sphere(0.07, 10, 7), G, 'gold', { x: 0.27, y: 0.7, z: 0.15 }); // 举着的爪子
    k.add(sphere(0.03, 8, 6), '#c0202c', 'gloss', { y: 0.585, z: 0.24, sx: 1.3 }); for (const [y, w] of [[0.77, 0.12], [0.735, 0.09], [0.7, 0.1]]) k.add(box(w, 0.016, 0.02, 0), D, 'satin', { y, z: 0.225 - (y - 0.7) * 0.75, rx: -0.6, ao: 0 });
    k.add(torus(0.17, 0.02, 5, 18), '#d8180e', 'gloss', { y: 0.42, z: 0.02, rx: H - 0.1 }); k.add(sphere(0.045, 10, 7), L0, 'gold', { y: 0.39, z: 0.2 });
  }), toyMat); m.castShadow = m.receiveShadow = true; m.name = 'goldTiger'; return m;
}

// ---------------------------------------------------------------- 牌子
const FEED = L('喂我', 'FEED ME'), SPAT = L('中啦', 'YUM!'), GULP = L('没啦', 'GONE'), CHEW = L('嚼嚼', 'CHOMP'), ZZZ = L('睡了', 'ZZZ');
const odds = (n) => say(SAY.casino.odds, tenths(n)), PLATE = { feed: 0, 8: 1, 6: 2, 4: 3, 2: 4, chew: 5, hold: 6, win: 7, sleep: 8, gone: 9 }, COLS = 4, ROWS = 3;
export const WORDS = [FEED, SPAT, GULP, CHEW, ZZZ, say(SAY.casino.hold), say(SAY.casino.again), ...[8, 6, 4, 2].map(odds)];
const plateTex = () => textTex(1024, 384, (g) => {
  const W = 256, HH = 128, cell = (id, bg, draw) => { const i = PLATE[id]; g.save(); g.translate((i % COLS) * W, Math.floor(i / COLS) * HH); g.beginPath(); g.rect(0, 0, W, HH); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, W, HH); draw(); g.restore(); };
  const big = (id, text, bg, color, stroke) => cell(id, bg, () => fitText(g, text, W / 2, HH / 2 + 6, W * 0.86, HH * 0.8, { color, stroke, sw: 10, font: FONT.display }));
  big('feed', FEED, '#fff0cc', '#d8260f', '#fff9ea'); for (const n of [8, 6, 4, 2]) big(n, odds(n), '#2a1220', n > 6 ? '#ffe07a' : n > 4 ? '#ffc23d' : n > 2 ? '#ff9a4a' : '#ff6a4a', '#5a1420');
  big('chew', CHEW, '#2a1220', '#ffd64a', '#7a1a0f'); big('win', SPAT, '#b8160e', '#ffe07a', '#5a0408'); big('sleep', ZZZ, '#8f8f9a', '#3a3444', '#a8a8b4'); big('gone', GULP, '#3a3444', '#cfc8d8', '#231a20');
  cell('hold', '#0f6a58', () => { g.fillStyle = '#b8160e'; g.fillRect(0, HH / 2, W, HH / 2); g.fillStyle = '#ffd87a'; g.fillRect(0, HH / 2 - 2, W, 4); const o = { color: '#fff6de', stroke: '#1a0c10', sw: 6, font: FONT.display }; fitText(g, say(SAY.casino.hold), W / 2, HH * 0.27, W * 0.9, HH * 0.4, o); fitText(g, say(SAY.casino.again), W / 2, HH * 0.78, W * 0.9, HH * 0.4, o); });
});

const _m = new THREE.Matrix4(), _o = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const C = { on: new THREE.Color('#ffdf94').multiplyScalar(1.45), run: new THREE.Color('#ffe9b8').multiplyScalar(1.5), low: new THREE.Color('#7a4a24'), off: new THREE.Color('#1c161c'), gold: new THREE.Color('#ffae00').multiplyScalar(1.75), hit: new THREE.Color('#ffffff').multiplyScalar(2.4), dud: new THREE.Color('#7d8cff').multiplyScalar(1.1), red: new THREE.Color('#ff2a14'), dark: new THREE.Color('#5a2424') };
const PITCH = -(52 * PI) / 180; // 镜头俯角固定，光晕片朝着它就行，不用每帧转

export class CasinoView {
  /** list：casino.js 的八只虎；night：gen | nor | tight */
  constructor(S, list, night) {
    this.S = S; this.list = list; this.night = night; this.t = 0; this.color = new THREE.Color(NIGHT_COLOR[night]); const P = tigerParts(), low = S.engine.tier === 0; this.own = [];
    this.rigs = list.map((tg) => this._rig(tg, P, low)); this._lamps(low); this._plates(); this._neon(); this._spot(); this.dimK = 1;
  }
  _rig(tg, P, low) {
    const root = new THREE.Group(), put = (g, parent, at = [0, 0, 0], cast = false) => { const m = new THREE.Mesh(g, toyMat); m.position.set(...at); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
    root.position.set(tg.x, 0, tg.z); root.rotation.y = tg.a; root.name = 'tiger' + tg.i; const head = new THREE.Group(), jaw = new THREE.Group(); head.position.set(...RIG.head); jaw.position.set(...RIG.jaw); head.rotation.order = 'YXZ'; head.add(jaw); root.add(head);
    const r = { root, head, jaw, body: put(P.body, root, [0, 0, 0], true), eyes: put(P.eyes, head), shut: put(P.shut, head), star: put(P.star, root), tongue: null, cheeks: [], v: { jaw: 0.2, cheek: 0, yaw: 0, pitch: 0, roll: 0, sq: 0, tongue: 0 }, plate: '' };
    put(P.stand, root, [0, 0, 0], true); put(P.head, head, [0, 0, 0], true); put(P.jaw, jaw); if (!low) r.tongue = put(P.tongue, jaw, RIG.tongue); for (const q of [1, -1]) r.cheeks.push(put(P.cheek, head, [q * RIG.cheek[0], RIG.cheek[1], RIG.cheek[2]]));
    r.shut.visible = false; r.star.rotation.x = RIG.arch.tilt; lampAt(tg.o.gold, r.star.position); this.S.scene.add(root); root.updateMatrixWorld(true); this._pose(tg, r, 0); return r;
  }
  /** 八十盏灯 + 八颗红钮共用一只实例网格；光晕另一只（低画质不要） */
  _lamps(low) {
    const S = this.S, n = this.list.length, cap = n * 11, col = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const M = (this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 12, 8), new THREE.MeshBasicMaterial(), cap)); M.instanceColor = col(); M.frustumCulled = false; M.name = 'tigerLamps'; this.own.push(M);
    if (!low) { const t = canvasTex(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#555'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); }); this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), cap); this.glow.instanceColor = col(); this.glow.frustumCulled = false; this.glow.renderOrder = 4; this.own.push(this.glow); S.rf.hide.push(this.glow); }
    this.list.forEach((tg, i) => { for (let k = 0; k < 11; k++) { const b = k === 10; if (b) _p.set(...RIG.button); else lampAt(k, _p); _p.applyMatrix4(this.rigs[i].root.matrixWorld); const s = b ? 0.95 : k === tg.o.gold ? 1.18 : 1; M.setMatrixAt(i * 11 + k, _m.compose(_p, _q.identity(), _s.setScalar(s))); if (this.glow) { _p.y += 0.06; _p.z += 0.08; this.glow.setMatrixAt(i * 11 + k, _m.compose(_p, _q.setFromEuler(_e.set(PITCH, 0, 0)), _s.setScalar(b ? 0.5 : 0.72))); } } });
    S.scene.add(...this.own);
  }
  _set(i, k, c, glow) { const a = (i * 11 + k) * 3; c.toArray(this.lamps.instanceColor.array, a); if (this.glow) _c.copy(c).multiplyScalar(glow).toArray(this.glow.instanceColor.array, a); }
  /** 八块牌子一只网格，换字只改贴图坐标 */
  _plates() {
    const n = this.list.length, B = RIG.board, g = new THREE.BufferGeometry(), pos = [], nor = [], idx = []; _e.set(B.tilt, 0, 0); _o.compose(_p.set(B.at[0], B.at[1], B.at[2]), _q.setFromEuler(_e), _s.setScalar(1));
    this.rigs.forEach((r, i) => { _m.multiplyMatrices(r.root.matrixWorld, _o); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { _p.set((x * B.w) / 2, (y * B.h) / 2, 0.004).applyMatrix4(_m); pos.push(_p.x, _p.y, _p.z); _p.set(0, 0, 1).transformDirection(_m); nor.push(_p.x, _p.y, _p.z); } const k = i * 4; idx.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', (this.uv = new THREE.Float32BufferAttribute(new Float32Array(n * 8), 2))); g.setIndex(idx);
    const map = plateTex(), m = (this.plates = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.4, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35 }))); m.name = 'tigerPlates'; this.S.scene.add(m); this.own.push(m);
  }
  _plate(i, id) { const r = this.rigs[i]; if (r.plate === id) return; r.plate = id; const c = PLATE[id], x = (c % COLS) / COLS, y = 1 - (Math.floor(c / COLS) + 1) / ROWS, e = 0.004, u0 = x + e, u1 = x + 1 / COLS - e, v0 = y + e, v1 = y + 1 / ROWS - e; this.uv.array.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8); this.uv.needsUpdate = true; }
  /** 大厅墙头一圈霓虹管，隔一根换一组：小气夜只亮一组 */
  _neon() {
    const G = this.S.grid, A = [new Kit({ ao: 0 }), new Kit({ ao: 0 })], hall = (x, z) => G.at(x, z) === '.'; let n = 0;
    for (const w of G.walls) for (let k = w.a; k <= w.b; k++) { const h = w.dir === 'h'; if (![1, -1].some((s) => (h ? hall(k, w.j + s) : hall(w.j + s, k)))) continue; A[n++ % 2].add(capsule(0.05, 1.3, 2, 6), '#ffffff', 'satin', { x: h ? G.X(k) : (w.x0 + w.x1) / 2, y: w.h + 0.09, z: h ? (w.z0 + w.z1) / 2 : G.Z(k), ...(h ? { rz: H } : { rx: H }) }); }
    this.tubes = A.filter((k) => k.tris).map((k, i) => { const m = new THREE.Mesh(k.geometry(), new THREE.MeshBasicMaterial({ color: this.color })); m.name = 'neon' + i; m.frustumCulled = false; this.S.scene.add(m); this.own.push(m); return m; });
  }
  /** 门厅地上那一大片夜晚的颜色 */
  _spot() {
    const G = this.S.grid, f = G.front, t = canvasTex(128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, w * 0.05, w / 2, w / 2, w / 2); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); q.addColorStop(0, '#bbb'); q.addColorStop(0.6, '#555'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    const m = (this.spot = new THREE.Mesh(new THREE.PlaneGeometry(10, 9).rotateX(-H), new THREE.MeshBasicMaterial({ map: t, color: this.color, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }))); m.position.set(f.x, 0.045, f.z + 4.4); m.renderOrder = 1; m.name = 'nightSpot'; this.S.scene.add(m); this.own.push(m); this.S.rf.hide.push(m);
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    this.t += dt; const S = this.S, t = this.t; this.list.forEach((tg, i) => { const r = this.rigs[i]; this._pose(tg, r, dt); this._light(tg, i, r); this._plate(i, this._word(tg)); });
    this.lamps.instanceColor.needsUpdate = true; if (this.glow) this.glow.instanceColor.needsUpdate = true;
    this.dimK = damp(this.dimK, this.list.every((q) => q.st === 'sleep') ? 0.35 : 1, 1.2, dt); const slow = this.night === 'gen' && !CALM ? 0.72 + 0.28 * Math.sin(t * 1.5) : 1; // 整体明暗每秒不到一次
    this.tubes.forEach((m, i) => m.material.color.copy(this.color).multiplyScalar((this.night === 'tight' && i ? 0.12 : 1.9 * slow) * this.dimK)); this.spot.material.opacity = 0.34 * this.dimK * (0.85 + 0.15 * slow);
  }
  _word(tg) { switch (tg.st) { case 'chew': return 'chew'; case 'hold': return 'hold'; case 'spit': return 'win'; case 'burp': return 'gone'; case 'sleep': return 'sleep'; default: return tg.known && tg.o.n ? tg.o.n : 'feed'; } }
  /** 身子、头、嘴、腮帮子各该什么样 → 平滑过去 */
  _pose(tg, r, dt) {
    const t = this.t + tg.i * 1.7, P = this.S.player.pos, v = r.v; let jaw = 0.2 + 0.1 * Math.sin(t * 1.3), cheek = 0, yaw = 0.22 * Math.sin(t * 0.7), pitch = 0, roll = 0, sq = 0.012 * Math.sin(t * 2), tongue = 0, shut = tg.shutT > 0, fast = 9; const u = tg.t;
    const look = () => clamp(wrapAngle(Math.atan2(P.x - tg.x, P.z - tg.z) - tg.a), -0.7, 0.7);
    switch (tg.st) {
      case 'open': yaw = look(); jaw = 0.78 + 0.12 * Math.sin(t * 4.5); tongue = 1; pitch = 0.05 * Math.sin(t * 2.2); break;
      case 'bite': yaw = look() * 0.5; jaw = tg.biteT < 0.14 ? 1 : tg.biteT < 0.32 ? 0 : 0.7; sq = tg.biteT < 0.32 ? 0.05 : 0; fast = 26; break;
      case 'chew': { const k = Math.sin((u * PI) / 0.27); jaw = Math.abs(k) * 0.26; cheek = 0.62 + 0.16 * k; roll = 0.07 * Math.sin((u * PI) / 0.54); yaw = 0.06 * k; sq = 0.03 * k; fast = 22; break; }
      case 'hold': { const w = CALM ? 0.02 : 0.03 + 0.05 * (u / TIGER.hold); jaw = 0; cheek = 1.12 + w * Math.sin(u * 31); yaw = look() * 0.8; pitch = -0.08; roll = w * 0.6 * Math.sin(u * 27); fast = 24; break; } // 越憋越抖，不写数字
      case 'spit': if (u < 0.12) { cheek = 1.3; pitch = -0.25; jaw = 0; } else { jaw = 1.1 - 0.5 * clamp((u - 0.8) / 0.3, 0, 1); cheek = 0.35 * (1 - u); pitch = 0.16 + 0.04 * Math.sin(u * 40); sq = 0.04; } shut = true; fast = 30; break;
      case 'burp': if (u < 0.45) { sq = 0.09 * Math.sin((u / 0.45) * PI); pitch = -0.1; jaw = 0; } else if (u < 0.8) { jaw = 0.55; pitch = -0.16; cheek = 0.4 * (1 - (u - 0.45) / 0.35); } else jaw = 0.1; shut = u > 0.4; fast = 24; break;
      case 'sleep': jaw = 0.04 + 0.04 * Math.sin(t * 1.1); pitch = 0.42; yaw = 0; sq = 0.03 * Math.sin(t * 1.1); shut = true; fast = 3; break;
      default:
    }
    if (tg.noT > 0) { yaw += Math.sin(tg.noT * 26) * 0.45; fast = 30; } const k = dt ? 1 - Math.exp(-fast * dt) : 1, go = (n, to) => (v[n] += (to - v[n]) * k); go('jaw', jaw); go('cheek', cheek); go('yaw', yaw); go('pitch', pitch); go('roll', roll); go('sq', sq); go('tongue', tongue);
    r.head.rotation.set(RIG.pitch + v.pitch, v.yaw, v.roll); r.head.position.y = RIG.head[1] * (1 - v.sq); r.jaw.rotation.x = v.jaw * RIG.open; r.body.scale.set(1 + v.sq * 0.6, 1 - v.sq, 1 + v.sq * 0.6);
    for (const c of r.cheeks) { c.visible = v.cheek > 0.06; c.scale.setScalar(Math.max(0.01, v.cheek)); } if (r.tongue) { r.tongue.visible = v.tongue > 0.05 && v.jaw > 0.25; r.tongue.scale.set(1, 0.35 + 0.65 * v.tongue, 1); }
    r.eyes.visible = !shut; r.shut.visible = shut; r.star.visible = tg.st !== 'far' && !!tg.show[tg.o.gold];
  }
  /** 灯：远处跑马看不出几盏；走近停稳；嚼的时候一格一格跳，停在哪盏就是哪盏 */
  _light(tg, i, r) {
    const t = this.t, st = tg.st, at = tg.spin(), g = tg.o.gold;
    for (let k = 0; k < 10; k++) {
      let c = C.off, glow = 0;
      if (st === 'far') { const on = CALM ? k % 2 === 0 : (k + Math.floor(t * 6) + i) % 3 === 0; c = on ? C.run : C.low; glow = on ? 0.4 : 0.05; } else if (st !== 'sleep' && tg.show[k]) { c = k === g ? C.gold : C.on; glow = k === g ? 0.55 : 0.36; if (st === 'chew' && at >= 0) { c = _c2.copy(c).multiplyScalar(0.55); glow *= 0.6; } }
      if (k === at) { const was = tg.was[k], blink = CALM || !tg.stopped || Math.sin((tg.t + (st === 'chew' ? 0 : 0.2)) * 15) > -0.3; if (blink) { c = was ? C.hit : C.dud; glow = was ? 0.8 : 0.25; } }
      this._set(i, k, c, glow);
    }
    const hot = st === 'hold' ? (CALM || Math.sin(tg.t * 14) > 0 ? 2.2 : 0.7) : st === 'sleep' ? 0 : 1; this._set(i, 10, hot ? _c2.copy(C.red).multiplyScalar(hot) : C.dark, hot > 1 ? 0.4 : 0); r.hot = hot;
  }
  dispose() { for (const m of this.own) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose?.(); } this.own = []; }
}
const _c2 = new THREE.Color();
