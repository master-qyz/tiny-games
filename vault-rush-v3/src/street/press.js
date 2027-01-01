// 头版的照片：回街时当场拍一张，只留在内存里。五种直接拍老街，其余的在街的正上方六十米临时搭一小台：
// 现成的街坊、货、车摆个定格，用同一台相机、同一批材质拍完就拆。布景是初稿，尺寸和站位都照真人真货。
//   for (const _ of darkroom(E, ed)) … 一步搭一样；最后一步 return () => canvas。那个函数要在当帧画主画面之前叫（拍的时候画布会借用一下）
//   E = { engine, scene, town, light, folk }：街的场景本身、演出的 x 都合用
import * as THREE from 'three';
import { heap } from '../hub/pile.js';
import { box, cachedMesh, cyl, torus } from '../art/kit.js';
import { atm } from '../art/furniture.js';
import { clock } from '../art/furniture3.js';
import { catPart } from '../art/goldcat.js';
import { cashGeo, cashMat, goldGeo, goldMat, lootMesh } from '../art/loot.js';
import { toyMat } from '../art/materials.js';
import { crate, pedestal, vaultDoor } from '../art/props.js';
import { relicGeo } from '../art/relics.js';
import { cone, createPolice } from '../art/vehicles.js';
import { makeRng } from '../core/util.js';
import { ECO } from '../data/tune/eco.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { PLAZA, SHOPS } from '../data/street.js';
import { FIXED, SHOTS } from '../data/town.js';
import { HEAD } from '../data/headlines.js';
import { solve } from './cam.js';
import { Folk } from './people/folk.js';
import { SHOT } from './ui/paper.js';

const PI = Math.PI, H = PI / 2, UP = 60, [W, HH] = SHOT, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(1, 1, 1), E3 = new THREE.Euler();
/** 小布景共用的灯和调子：明亮、暖一点，跟街上第几档没关系 */
const TONE = { exposure: 1, contrast: 1.08, saturation: 1.04, warmth: .02, shadowAmt: .06, lightAmt: .05, vignette: .22 }, SUN = ['#ffe9c8', 3.3, [5, 9, 8]], SKY = ['#cfe0f0', '#9a8470', 1.35];

// ---------------------------------------------------------------- 布景板
const tiles = (k, a, b, n = 10, m = 7) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.add(box(1, .1, 1, 0), (i + j) & 1 ? a : b, 'satin', { x: i - (n - 1) / 2, y: -.05, z: j - 3, ao: 0, cast: false }); };
/** 银行大厅的一面墙：护墙板、柱子、方格地 */
const hall = (col = '#3f8078') => cachedMesh('np_hall' + col, (k) => { tiles(k, '#e9dcc0', '#b9694a'); k.add(box(11, 5, .3, 0), col, 'matte', { y: 2.5, z: -2.6 }); k.add(box(11, 1, .12, .02), '#7a4a30', 'polished', { y: .5, z: -2.42 }); k.add(box(11, .1, .2, .02), '#e8b860', 'brass', { y: 1.03, z: -2.4 }); for (const x of [-4.2, -1.6, 1.6, 4.2]) k.add(box(.36, 5, .2, .03), '#f0e2c4', 'satin', { x, y: 2.5, z: -2.38 }); });
/** 照相馆那种幕布，前头一块木地板 */
const drape = (col) => cachedMesh('np_drape' + col, (k) => { for (let i = 0; i < 9; i++) k.add(box(9, .09, .78, .01), i & 1 ? '#a8683c' : '#955a34', 'wood', { y: -.045, z: 3 - i * .8, ao: 0 }); for (let i = 0; i < 26; i++) k.add(cyl(.27, .22, 5, 9, 0), col, 'velvet', { x: -5 + i * .4, y: 2.4, z: -2 - (i & 1) * .16, ao: .4 }); k.add(cyl(.05, .05, 10.6, 8, 0), '#e8b860', 'brass', { y: 3.6, z: -1.6, rz: H }); });
/** 身高尺：一条一条的线，照相都站这儿 */
const ruler = () => cachedMesh('np_ruler', (k) => { tiles(k, '#8f9aa0', '#8a959b'); k.add(box(11, 5, .3, 0), '#dfe6e2', 'matte', { y: 2.5, z: -1.5 }); for (let i = 1; i < 12; i++) k.add(box(i & 1 ? 2.6 : 9, i & 1 ? .02 : .045, .02, 0), '#4a5a66', 'matte', { x: i & 1 ? -3 : 0, y: i * .3, z: -1.34, ao: 0 }); k.add(box(11, .5, .1, .02), '#4a5a66', 'satin', { y: .25, z: -1.34 }); });
/** 猫头身子的剪影：墙上的洞就是这个形状 */
const CAT = [[-.42, 0], [-.4, .62], [-.62, .56], [-.66, .76], [-.4, .92], [-.5, 1.1], [-.5, 1.5], [-.44, 1.92], [-.2, 1.66], [.2, 1.66], [.44, 1.92], [.5, 1.5], [.5, 1.1], [.4, .92], [.72, 1.06], [.8, .88], [.4, .62], [.42, 0]];
const holed = () => cachedMesh('np_hole', (k) => {
  tiles(k, '#e9dcc0', '#b9694a'); k.add(box(13, 6, .1, 0), '#ffd98a', [.6, 0, .55], { y: 2.8, z: -3.6, ao: 0 }); const s = new THREE.Shape([[-6, 0], [-.5, 0], ...CAT.map(([x, y]) => [x * 1.16, y * 1.1]), [.5, 0], [6, 0], [6, 5], [-6, 5]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: .34, bevelEnabled: false, curveSegments: 1 }); g.deleteAttribute('uv'); const n = g.index ? g : (() => { const q = g.clone(); q.setIndex(Array.from({ length: q.attributes.position.count }, (_, i) => i)); return q; })();
  k.add(n, '#c96a4a', 'matte', { z: -2.7 }); const r = makeRng(5); for (let i = 0; i < 26; i++) { const a = r.range(0, PI), d = r.range(.5, 1.9), z = r.range(.09, .3); k.add(box(z * 1.5, z, z, .01), r.pick(['#c96a4a', '#a8523a', '#e6cdb0']), 'matte', { x: Math.cos(a) * d, y: z / 2, z: -2 + Math.sin(a) * d * .8, ry: r.range(0, 3) }); } for (let i = 0; i < 26; i++) k.add(box(.46, .03, .02, 0), '#e6b090', 'matte', { x: -5 + (i * 2.37) % 10, y: 2.4 + (i * .61) % 1.7, z: -2.35, ao: 0 });
});
/** 墙上那只大钟，指针停在 h 点 */
const bigClock = (h) => cachedMesh('np_clock' + h, (k) => { k.add(cyl(.95, .95, .14, 36, .03), '#6a3020', 'polished', { rx: H }); k.add(cyl(.84, .84, .16, 36, 0), '#fff8e4', 'satin', { rx: H, ao: 0 }); for (let i = 0; i < 12; i++) k.add(box(.05, i % 3 ? .1 : .18, .02, 0), '#2b2026', 'satin', { x: Math.sin(i * PI / 6) * .7, y: Math.cos(i * PI / 6) * .7, z: .09, rz: -i * PI / 6, ao: 0 }); for (const [a, l, w] of [[h * PI / 6, .42, .07], [0, .64, .045]]) k.add(box(w, l, .02, 0), '#b3261a', 'gloss', { x: Math.sin(a) * l / 2, y: Math.cos(a) * l / 2, z: .1, rz: -a, ao: 0 }); k.add(torus(.95, .05, 8, 40), '#e8b860', 'brass', { z: .06 }); });
const chair = () => cachedMesh('np_chair', (k) => { k.add(box(.62, .07, .56, .02), '#8a5232', 'wood', { y: .44 }); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(box(.06, .42, .06, .01), '#6d3f20', 'wood', { x: x * .26, y: .21, z: z * .23 }); k.add(box(.62, .62, .06, .02), '#8a5232', 'wood', { y: .8, z: -.27 }); });
const mop = () => cachedMesh('np_mop', (k) => { k.add(cyl(.025, .025, 1.5, 7, 0), '#c89a5c', 'wood', { y: .95 }); for (let i = 0; i < 11; i++) k.add(cyl(.05, .035, .4, 6, 0), i & 1 ? '#f4ecd8' : '#dcd0b8', 'cloth', { x: Math.sin(i) * .1, y: .14, z: Math.cos(i * 1.7) * .1, rz: Math.sin(i) * .4, rx: -Math.cos(i * 1.7) * .4 }); k.add(cyl(.34, .28, .4, 16, .03), '#4a8a9a', 'paint', { x: .62, y: .2 }); k.add(torus(.34, .02, 6, 20), '#e8e0cc', 'metal', { x: .62, y: .4, rx: H }); });

// ---------------------------------------------------------------- 搭一台
/** 一台布景：所有东西挂在 root 上，拍完 close() 全拆 */
class Set {
  constructor() { this.root = new THREE.Group(); this.root.position.y = UP; this.cast = []; this.junk = []; this.eye = [0, 1.55, 5.6]; this.at = [0, 1.1, 0]; this.fov = 33; this.high = true; }
  put(o, x = 0, y = 0, z = 0, ry = 0, s = 1) { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); this.root.add(o); return o; }
  /** 站一个人：动作走到第 t 秒停住 */
  who(id, act, x, z, yaw = 0, { t = 1, y = 0, hold = null, look = 0, s = 1, ...st } = {}) { const p = Folk.make(id, { hold }); for (let i = 0; i < t * 12; i++) p.animate(1 / 12, { act, look, ...st }); p.mesh.frustumCulled = false; this.cast.push(p); this.put(p.root, x, y, z, yaw, s); return p; }
  /** 一堆一样的东西，一次画完。list = [[x, y, z, ry, rx, rz]] */
  many(geo, mat, list) { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); list.forEach(([x, y, z, ry = 0, rx = 0, rz = 0], i) => m.setMatrixAt(i, M4.compose(P3.set(x, y, z), Q.setFromEuler(E3.set(rx, ry, rz)), S3))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.junk.push(m); this.root.add(m); return m; }
  view(eye, at, fov = this.fov) { this.eye = eye; this.at = at; this.fov = fov; }
  close() { for (const p of this.cast) p.dispose(); for (const m of this.junk) m.dispose(); this.root.removeFromParent(); this.back?.(); }
}
const tower = (B, n, x, z, tilt = .012) => B.many(goldGeo, goldMat, Array.from({ length: n }, (_, i) => [x + Math.sin(i * .9) * .018 + i * i * tilt * .12, .86 + i * .118, z, (i & 1) * H + Math.sin(i * 2.3) * .12]));
const GUARD = 'guard2', bill = (B, list) => B.many(cashGeo, cashMat, list), few = ['diamond', 'watch', 'jewel', 'ledger'];

/** 每种照片怎么摆。B 一台空布景，v 标题里的料，ed 那期报纸，E 街 */
const STAGE = {
  *relic(B, v, ed) { B.put(drape('#a8322a')); const g = relicGeo(ed.id.slice(2)), m = new THREE.Mesh(g, toyMat); g.computeBoundingBox(); const b = g.boundingBox, s = Math.min(1.5, 1.5 / (b.max.y - b.min.y), 2 / (b.max.x - b.min.x)); m.castShadow = true; B.put(pedestal(), .5, 0, -.3); B.put(m, .5, .02 - b.min.y * s, .05, -.3, s); yield; B.who('player', 'proud', -1.15, .3, .25); yield; B.who('n:kid:56', 'cheer', 2.1, .1, -.5, { t: .7 }); B.view([.2, 1.25, 5.2], [.2, .95, 0]); },
  *piece(B, v, ed) { B.put(drape('#1f5f5a')); const id = Object.keys(BIGJOBS)[+ed.id.slice(3) - 1] || 'coin', p = catPart(id), z = new THREE.Box3().setFromObject(p.root), d = z.getSize(new THREE.Vector3()), s = Math.min(1.6, 1.7 / d.y, 2.3 / d.x); B.put(p.root, .35, .12 - z.min.y * s, 0, -.2, s); B.junk.push({ dispose: () => p.dispose?.() }); yield; B.who('player', 'proud', -1.45, .5, .35); yield; B.who('bear', 'clap', 2.15, -.1, -.45, { t: .5 }); B.view([.2, 1.3, 5.6], [.2, 1, 0]); },
  *busted(B, v, ed) { B.put(ruler()); const n = ed.no % 3; B.who('player', ['wave', 'proud', 'shrug'][n], -.35, .1, .05, { t: .8 }); yield; B.who(GUARD, ['think', 'salute', 'shrug'][n], 1.25, -.2, -.3, { look: -.5 }); B.view([.25, 1.15, 4.7], [.35, 1.02, 0]); },
  *air(B) { B.put(hall()); B.who('player', 'throw', -1.95, .3, 1.2, { t: .55 }); yield; B.who(GUARD, 'look', 1.1, -1, -.5, { look: -.6 }); yield; B.who(GUARD, 'ears', 2.35, -.5, -.8); [[-1.35, 1.75, .3], [-.3, 2.3, .1], [.8, 2.42, 0], [1.9, 2.1, .1]].forEach(([x, y, z], i) => { const m = lootMesh('coin', { seed: i }); B.put(m, x, y, z, i, 1.5); m.rotation.z = i * .7 - .8; }); bill(B, Array.from({ length: 9 }, (_, i) => [-1.5 + i * .52, 1.5 + Math.sin(i * 1.9) * .35 + i * .05, .5 + Math.cos(i * 2.7) * .4, i, i * 1.3, i * .8])); B.view([0, 1.45, 5.7], [.1, 1.35, 0]); },
  *tower(B, v, ed) { B.put(hall('#8a4a3a')); const n = Math.min(17, Math.max(9, ed.v?.n || 12)); B.who('player', 'crate', -.3, .2, .5); tower(B, n, -.06, .72); yield; B.who(GUARD, 'look', 1.9, -.9, -.9, { look: -.3 }); B.many(goldGeo, goldMat, [[.85, .02, .3, .4], [1.15, .02, -.05, 1.2], [-1.35, .02, .1, .2]]); B.view([.35, 1.5, 5.3], [.35, 1.42, 0], 35); },
  *boom(B) { B.put(holed()); B.who('player', 'proud', -1.75, .1, .4); yield; B.who(GUARD, 'think', 1.7, -.7, -.9, { look: -.4 }); B.view([.1, 1.3, 5.4], [0, 1.15, -.6], 35); },
  *bow(B) { B.put(hall('#8f3a34')); B.who('player', 'bow', -.2, .7, .15, { t: .9 }); yield; B.who(GUARD, 'sleep', -1.75, -.6, .3); yield; B.who(GUARD, 'sleep', 1.95, -.7, -.9); B.view([.1, 1.5, 5.3], [0, .85, 0]); },
  *hush(B) { B.put(hall('#4a5a86')); B.put(chair(), 1.15, 0, -.7, -.35); B.who(GUARD, 'nap', 1.15, -.7, -.35, { t: 3.6 }); yield; B.who('player', 'tiptoe', -1.05, .55, -1.15, { speed: .8, t: .7 }); const m = lootMesh('coin'); B.put(m, -.66, .75, .28, .4, 1.5); B.view([0, 1.3, 5.2], [.05, .98, 0]); },
  *few(B, v, ed) { B.put(drape('#5a2a52')); B.put(pedestal(), .75, 0, .1); const m = lootMesh(few[ed.no % few.length], { seed: ed.no }), b = new THREE.Box3().setFromObject(m), s = .62 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, .1); B.put(m, .75, 1.02 - b.min.y * s, .1, -.35, s); yield; B.who('player', 'think', -.75, .4, .75, { look: .2 }); B.view([.1, 1.35, 4.9], [.1, 1.05, 0]); },
  *heavy(B) { B.put(hall('#6a5a3a')); const m = lootMesh('statue'), b = new THREE.Box3().setFromObject(m), s = 2.2 / (b.max.y - b.min.y); B.put(m, .95, -b.min.y * s, 0, -.5, s); yield; B.who('player', 'shove', -.62, .35, H); yield; B.who('bear', 'shove', -.95, -.75, H - .15); B.view([.2, 1.35, 5.8], [.15, 1.1, 0]); },
  *crew(B) { B.put(hall('#c07a2a')); B.who('player', 'point', -2, .45, 1.1); yield; for (const [i, [id, x]] of [['rabbit', -.75], ['bear', .7], ['raccoon', 2.1]].entries()) { B.who(id, 'crate', x, -.2 + (i & 1) * .25, -H + .6, { speed: .6, t: .5 + i * .3 }); const c = crate(i); B.put(c, x - .3, .55, .16 + (i & 1) * .25, -.6, .62); yield; } B.view([.05, 1.35, 6.1], [0, 1, 0]); },
  *cash(B, v) { B.put(hall('#2f6a4a')); const n = Math.min(260, 70 + Math.round(Math.log10(Math.max(1e4, (v.m || 0) / ECO.FACE * ECO.notes[0] / (v.notes || ECO.notes[0]))) * 30)); bill(B, heap(9, 9, 9, .37, .122, .21, .014, 3).slice(0, n).map((s) => [s.x - .5, s.y, s.z, s.ry])); yield; B.who('player', 'cheer', -.5, .75, .1, { t: .7, y: .1 }); B.put(mop(), 1.75, 0, .2, -.2); B.view([.35, 1.4, 5.1], [.35, 1.02, 0]); },
  *clock(B, v, ed) { B.put(hall('#3a6a86')); B.put(bigClock((ed.no * 5) % 12 || 3), 0, 2.45, -2.3); B.put(clock({}), 2.5, 0, -1.9, -.2, 1.2); yield; B.who('player', 'wave', -1.3, .4, .2, { t: .8 }); const m = lootMesh('coin'); B.put(m, -2, 0, .5, .3, 1.7); yield; B.who(GUARD, 'look', 1.35, -.4, -.7, { look: -.5 }); B.view([0, 1.4, 5.6], [0, 1.3, -.5], 35); },
  /** 真马路：借街上那辆车开一下，后面跟两辆警车。街坊先躲开 */
  *road(B, v, ed, E) { B.high = false; const a = createPolice({ kind: 'car' }), b = createPolice({ kind: 'suv' }); B.junk.push(a, b); yield; for (const [c, x, z, y] of [[a, 13.2, 12.1, .08], [b, 16.6, 14.3, -.12]]) { c.setLights({ beam: 0, shadow: 0 }); c.animate(.3, { siren: 1, speed: 12, steer: .4 }); B.put(c.root, x, 0, z, -H + y); } for (const [x, z] of [[6.2, 15.6], [10.6, 10.6]]) B.put(cone(), x, 0, z); B.van = { x: 8.1, z: 13.6, yaw: -H + .16, roll: .07 }; B.view([1.5, 1.7, 17], [9.6, 1.1, 12.8], 34); },
  /** 车在马路上开走，后门敞着，整个人横着飞过去；两个保安跟在后头跑 */
  *dive(B) { B.high = false; const x = 5.4, z = 13.4; B.who('player', 'dive', x + 4.9, z + .1, -H, { t: .34, y: .5 }); yield; B.who(GUARD, 'shove', x + 6.9, z + .5, -H, { t: .4 }); yield; B.who(GUARD, 'cheer', x + 8, z - .5, -H, { t: .5 }); B.van = { x, z, yaw: -H, open: 1.05 }; B.view([x + 6.3, 1.8, z + 7.4], [x + 4.4, 1.2, z], 40); },
};
/** 直接拍街的几种：从哪儿拍 */
const LENS = { street: { yaw: .62, pitch: .27, fov: 34, look: [.6, 2, -2.6], w: 17, h: 9.5 }, cat: SHOTS.plinth, noodle: SHOTS.noodle, van: { yaw: .3, pitch: .16, fov: 32, look: [-4.5, 1.5, 7.2], w: 7.4, h: 4.6 } };
const spotOf = (E, id) => { const p = PLAZA[id] && E.town.spot(id); return p ? { yaw: .4, pitch: .22, fov: 30, look: [p.x, 1.4, p.z], w: 7, h: 4.6 } : SHOPS[id] ? SHOTS[id] : LENS.street; };

/** 搭好一期报纸的照片，一步一样。最后 return 一个函数：叫它就拍，返回 canvas；叫过就拆了 */
export function* darkroom(E, ed) {
  const { engine, scene, town, light, folk } = E, kind = HEAD[ed.id]?.shot || 'van', make = STAGE[kind], cam = new THREE.PerspectiveCamera(33, W / HH, .3, 420); let B = null;
  let ready = false; try { // 搭到一半不拍了（被跳过）：叫 .return()，搭好的那些照样拆干净
    if (make) { B = new Set(); yield* make(B, ed.v || {}, ed, E); const [ex, ey, ez] = B.eye, [ax, ay, az] = B.at, y = B.high ? UP : 0; if (!B.high) B.root.position.y = 0; cam.fov = B.fov; cam.position.set(ex, ey + y, ez); cam.lookAt(ax, ay + y, az); }
    else { const p = solve(kind === 'site' ? spotOf(E, ed.v?.s) : LENS[kind] || LENS.van, W, HH), c = Math.cos(p.pitch) * p.d; cam.fov = p.fov; cam.position.set(p.x + Math.sin(p.yaw) * c, p.y + Math.sin(p.pitch) * p.d, p.z + Math.cos(p.yaw) * c); cam.lookAt(p.x, p.y, p.z); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (B) { // 新材质先在后台编好（要照着真画的那块缓冲编，不然编出来的用不上），拍的那一帧才不卡；最多等四十帧
      yield; const R = engine.renderer, rt = R.getRenderTarget(); let ok = false; const done = () => { ok = true; }; scene.add(B.root); B.root.updateMatrixWorld(true);
      try { R.setRenderTarget(engine.post.rt); R.compileAsync(B.root, cam, scene).then(done, done); } finally { R.setRenderTarget(rt); B.root.removeFromParent(); } for (let i = 0; !ok && i < 40; i++) yield;
    }
    ready = true;
  } finally { if (!ready) B?.close(); }
  return () => {
    const sun = light.sun.light, hemi = light.hemi, van = town.van, look = engine.look, fog = scene.fog, rf = scene.userData.reflect, was = { sun: sun.color.clone(), k: sun.intensity, p: sun.position.clone(), t: sun.target.position.clone(), a: hemi.color.clone(), b: hemi.groundColor.clone(), h: hemi.intensity, near: fog.near, far: fog.far, vp: van.root.position.clone(), vr: van.root.rotation.clone(), roll: van.roll, door: van.doors.value, folk: folk.group.visible, bloom: engine.bloom };
    const undo = () => { sun.color.copy(was.sun); sun.intensity = was.k; sun.position.copy(was.p); sun.target.position.copy(was.t); sun.target.updateMatrixWorld(); hemi.color.copy(was.a); hemi.groundColor.copy(was.b); hemi.intensity = was.h; fog.near = was.near; fog.far = was.far; van.root.position.copy(was.vp); van.root.rotation.copy(was.vr); van.roll = was.roll; van.doors.open(was.door); van.animate(0); folk.group.visible = was.folk; engine.look = look; engine.bloom = was.bloom; scene.userData.reflect = rf; sun.shadow.needsUpdate = true; B?.close(); B = null; };
    try {
      scene.userData.reflect = null; engine.look = { ...look, ...(B?.high ? TONE : { vignette: .1 }), dof: { ...look.dof, max: 0 } }; if (B) scene.add(B.root);
      if (B?.high) { fog.near = 300; fog.far = 420; sun.color.set(SUN[0]); sun.intensity = SUN[1]; sun.target.position.set(0, UP, 0); sun.position.set(SUN[2][0], SUN[2][1] + UP, SUN[2][2]); sun.target.updateMatrixWorld(); hemi.color.set(SKY[0]); hemi.groundColor.set(SKY[1]); hemi.intensity = SKY[2]; }
      if (B && !B.high) folk.group.visible = false; if (B?.van?.x) { van.root.position.set(B.van.x, 0, B.van.z); van.root.rotation.set(0, B.van.yaw, 0); van.roll = B.van.roll || 0; van.animate?.(.2, { speed: 14, steer: -.4 }); } if (B?.van?.open) van.doors.open(B.van.open);
      sun.shadow.needsUpdate = true; return engine.shot(scene, cam, W, HH);
    } finally { undo(); }
  };
}
/** 不赶时间的一口气拍完（翻旧报纸、测试用）。同样要在画主画面之前叫 */
export function shootNow(E, ed) { const it = darkroom(E, ed); let r = it.next(); while (!r.done) r = it.next(); return r.value(); }
