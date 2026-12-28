// 小跑车（精派）：敞篷双座，亮红漆，长车头短屁股。带着它就不开面包车，返回的字段和 art/van.js 的 createVan 一模一样，场景不用分情况。
// 车头 +Z，后备箱在 −Z，原点在地面中心。装货口比面包车低三成。改装只有三样看得出来：引擎、氮气、装甲各三档，车厢等级换成行李架上一层层的箱子。
// 几何全在 roadsterGeo() 里（初稿，尺寸和活动件按 v3/gpt/jobs.json 的 roadster；GPT 定稿时只换这一个函数）。绕圈引用的缘故，不许 import van.js。
import * as THREE from 'three';
import { Kit, box, capsule, cyl, extrude, lathe, ring, rrect, soft, sphere, taper, torus, tube } from './kit.js';
import { cashMat, fitText, glassMat, goldMat, textTex, toyMat } from './materials.js';
import { FONT, fontsFor } from '../core/fonts.js';
import { clamp, damp, makeRng, smooth } from '../core/util.js';
import { cashGeo, goldGeo } from './loot.js';
import { createCharacter } from './characters.js';
import { CH, LightKit, nitroFlame } from './carlights.js';
import { VAN_IDS, stageOf } from '../data/stages.js';
import { Sprites } from './fx.js';

const HPI = Math.PI / 2, RED = '#e23a24', DARK = '#a8201a', CREAM = '#fbeccb', CHR = '#f2f3ee', TAN = '#9a5a30', WOOD = '#b57a45', INK = '#2a1d1a', GOLD = '#ffc23a';
/** 整车尺寸：轮距、轴距、轮子半径、前后脸、后备箱地板、行李架 */
export const RD = { wx: 0.78, zf: 1.35, zb: -1.3, R: 0.33, ww: 0.22, front: 2.15, rear: -2.15, floor: 0.6, trunkZ: -1.35, hinge: [0, 0.95, -1.02], steer: [0.38, 0.92, 0.2], seat: [0.38, 0.55, -0.25], rack: 1.02, head: [0.62, 0.62, 2.12], exh: [0.45, 0.3, -2.14] };
/** 行李架上第 n 层摆什么：[宽, 高, 深, x, 颜色] */
const CASES = [[0.62, 0.2, 0.5, -0.32, '#8a4f2a'], [0.5, 0.22, 0.42, 0.34, '#3f7d78'], [0.7, 0.18, 0.46, -0.1, '#c9963e'], [0.46, 0.2, 0.4, 0.2, '#7c3f58'], [0.36, 0.16, 0.32, -0.05, '#e7c98a']];

/** 几何：body 车身 · trunk 后备箱盖（转轴在 RD.hinge）· bumper 前杠 · tail 尾灯 · wheel 一只轮子（朝 +X）· steer 方向盘 · glass 风挡 · mods 按 { engine, nitro, armor, cargo } 分开的改装件 · roof 行李架顶多高 */
export function roadsterGeo({ engine = 0, nitro = 0, armor = 0, cargo = 0 } = {}) {
  const k = new Kit({ ao: 0.14 }), W = 0.86; // 半宽
  k.add(taper(1.72, 0.34, 4.0, 1.66, 3.9, 0.12), RED, 'paint', { y: 0.5 }); // 底盘裙边
  k.add(taper(1.5, 0.28, 1.95, 1.3, 1.75, 0.12), RED, 'paint', { y: 0.78, z: 1.02 }); k.add(box(0.05, 0.02, 1.7, 0), CHR, 'chrome', { y: 0.925, z: 1.0 }); // 长车头、中间一道铬条
  k.add(taper(1.6, 0.3, 0.32, 1.5, 0.26, 0.1), RED, 'paint', { y: 0.78, z: -0.98 }); // 座舱后沿
  k.both((q, s) => {
    q.add(capsule(0.23, 0.72, 4, 12), RED, 'paint', { x: 0.72 * s, y: 0.62, z: RD.zf, rx: HPI, sx: 0.9 }); q.add(capsule(0.24, 0.62, 4, 12), RED, 'paint', { x: 0.72 * s, y: 0.62, z: RD.zb, rx: HPI, sx: 0.9 }); // 前后翼子板
    q.add(box(0.07, 0.26, 1.2, 0.03), RED, 'paint', { x: W * s, y: 0.76, z: -0.18 }); q.add(box(0.1, 0.035, 1.18, 0.015), TAN, 'leather', { x: W * s, y: 0.905, z: -0.18 }); q.add(box(0.03, 0.03, 0.16, 0.01), CHR, 'chrome', { x: 0.905 * s, y: 0.82, z: -0.42 }); // 矮车门、皮扶手、把手
    q.add(box(0.03, 0.05, 1.5, 0.012), CHR, 'chrome', { x: 0.875 * s, y: 0.4, z: -0.1 });
    q.add(soft(0.56, 0.16, 0.56, 0.06), TAN, 'leather', { x: 0.38 * s, y: 0.56, z: -0.25 }); q.add(soft(0.56, 0.5, 0.15, 0.06), TAN, 'leather', { x: 0.38 * s, y: 0.82, z: -0.6, rx: -0.2 }); for (const x of [-0.13, 0, 0.13]) q.add(box(0.02, 0.36, 0.02, 0), '#6f3d1e', 'leather', { x: 0.38 * s + x, y: 0.82, z: -0.515, rx: -0.2 }); // 皮座椅
    q.add(lathe([[0.15, -0.06], [0.17, 0], [0.16, 0.05], [0.13, 0.06]], 16, 0, { smooth: true }), CHR, 'chrome', { x: 0.62 * s, y: 0.7, z: 2.0, rx: HPI }); q.add(sphere(0.135, 14, 8), '#fff3d0', 'warm', { x: 0.62 * s, y: 0.7, z: 2.02, sz: 0.5 }); q.add(cyl(0.05, 0.05, 0.02, 12), INK, 'gloss', { x: 0.6 * s, y: 0.7, z: 2.09, rx: HPI }); // 睁大的圆灯
    q.add(cyl(0.05, 0.05, 0.14, 12), CHR, 'chrome', { x: RD.exh[0] * s, y: RD.exh[1], z: -2.08, rx: HPI }); q.add(cyl(0.036, 0.036, 0.02, 10), INK, 'matte', { x: RD.exh[0] * s, y: RD.exh[1], z: -2.155, rx: HPI });
  });
  k.add(box(1.5, 0.05, 1.3, 0.01), '#4a3026', 'fabric', { y: 0.44, z: -0.25 }); k.add(box(1.46, 0.16, 0.12, 0.04), WOOD, 'wood', { y: 0.86, z: 0.32, rx: -0.15 }); k.both((q, s) => q.add(cyl(0.05, 0.05, 0.02, 14), CREAM, 'satin', { x: 0.16 * s, y: 0.87, z: 0.25, rx: HPI - 0.15 })); // 地毯、木头仪表台、两只表
  k.add(extrude(rrect(1.1, 0.1, 0.05), 0.05, 0.015), INK, 'matte', { y: 0.55, z: 2.0 }); for (let i = -3; i <= 3; i++) k.add(box(0.03, 0.12, 0.03, 0.008), CHR, 'chrome', { x: i * 0.14, y: 0.56, z: 2.03 }); // 前脸格栅
  k.both((q, s) => q.add(box(0.05, 0.3, 0.92, 0.02), RED, 'paint', { x: 0.75 * s, y: 0.76, z: -1.62 })); k.add(box(1.5, 0.04, 1.0, 0.01), '#5a3b28', 'fabric', { y: 0.585, z: -1.56 }); k.add(box(1.52, 0.2, 0.06, 0.02), RED, 'paint', { y: 0.6, z: -2.07 }); k.add(tube([[-0.86, 0.42, -2.0], [-0.55, 0.4, -2.16], [0.55, 0.4, -2.16], [0.86, 0.42, -2.0]], 0.05, 16, 8), CHR, 'chrome'); // 后备箱里头、后杠
  k.both((q, s) => q.add(tube([[0.66 * s, 0.94, 0.48], [0.62 * s, 1.24, 0.28]], 0.02, 3, 6), CHR, 'chrome')); k.add(tube([[-0.62, 1.24, 0.28], [0, 1.27, 0.32], [0.62, 1.24, 0.28]], 0.02, 8, 6), CHR, 'chrome'); k.add(box(0.2, 0.07, 0.03, 0.015), CHR, 'chrome', { y: 1.17, z: 0.24 }); // 风挡框、后视镜
  k.add(box(0.46, 0.05, 0.012, 0), CREAM, 'fabric', { x: 0.866, y: 0.6, z: -1.35, ry: HPI, rz: 0.12 }); // 擦痕上贴的胶布

  const glass = new Kit({ ao: 0 }); glass.add(box(1.24, 0.3, 0.015, 0), '#cfe6e2', 'glassy', { y: 1.1, z: 0.385, rx: -0.58 });
  const trunk = new Kit({ ao: 0.1 }); trunk.add(taper(1.46, 0.07, 1.02, 1.36, 0.94, 0.03), RED, 'paint', { z: -0.53, y: 0.0 }); trunk.add(box(0.3, 0.03, 0.04, 0.01), CHR, 'chrome', { y: 0.045, z: -1.0 }); // 盖子，往上掀
  const bumper = new Kit({ ao: 0.1 }); bumper.add(tube([[-0.86, 0.5, 1.92], [-0.6, 0.4, 2.12], [0, 0.35, 2.18], [0.6, 0.4, 2.12], [0.86, 0.5, 1.92]], 0.055, 18, 8), CHR, 'chrome'); // 弯成笑嘴的保险杠
  const tail = new Kit({ ao: 0 }); tail.both((q, s) => { q.add(cyl(0.07, 0.07, 0.03, 14), '#ff1404', [0.25, 0, 1], { x: 0.62 * s, y: 0.66, z: -2.11, rx: HPI }); }); tail.add(box(0.36, 0.03, 0.02, 0), '#ff1404', [0.25, 0, 1], { y: 0.66, z: -2.11 });
  const wheel = new Kit({ ao: 0 }); { const R = RD.R, h = RD.ww / 2; wheel.add(lathe([[0.2, -h], [R - 0.03, -h], [R, -h + 0.04], [R, h - 0.04], [R - 0.03, h], [0.2, h]], 20, 0.004, { smooth: true }), '#262022', 'rubber', { rz: HPI }); wheel.add(ring(R - 0.05, R - 0.085, 0.01, 20, 0), CREAM, 'satin', { x: h, rz: HPI }); wheel.add(cyl(0.21, 0.21, 0.05, 18), CHR, 'chrome', { x: h - 0.03, rz: HPI }); for (let i = 0; i < 8; i++) wheel.add(box(0.03, 0.17, 0.022, 0), CHR, 'chrome', { x: h, y: Math.cos((i * Math.PI) / 4) * 0.1, z: Math.sin((i * Math.PI) / 4) * 0.1, rx: (i * Math.PI) / 4 }); wheel.add(cyl(0.05, 0.05, 0.05, 10), RED, 'gloss', { x: h + 0.01, rz: HPI }); }
  const steer = new Kit({ ao: 0 }); steer.add(torus(0.16, 0.018, 6, 20), WOOD, 'wood'); steer.add(cyl(0.035, 0.035, 0.03, 10), CHR, 'chrome', { rx: HPI }); for (let i = 0; i < 3; i++) steer.add(box(0.018, 0.15, 0.012, 0), CHR, 'chrome', { x: Math.sin((i * Math.PI * 2) / 3) * 0.08, y: Math.cos((i * Math.PI * 2) / 3) * 0.08, rz: (-i * Math.PI * 2) / 3 });

  // —— 改装件
  const mods = Object.fromEntries(['engine', 'nitro', 'armor', 'cargo', 'tires'].map((id) => [id, new Kit({ ao: 0.12 })])), E = mods.engine, N = mods.nitro, A = mods.armor, C = mods.cargo;
  if (engine >= 1) { E.add(taper(0.44, 0.13, 0.62, 0.36, 0.5, 0.04), DARK, 'paint', { y: 0.97, z: 1.1 }); E.add(box(0.34, 0.07, 0.02, 0), INK, 'matte', { y: 0.97, z: 1.41 }); } // 一档：进气鼓包
  if (engine >= 2) E.both((q, s) => { for (let i = 0; i < 3; i++) q.add(tube([[0.7 * s, 0.86, 1.5 - i * 0.22], [0.93 * s, 0.8, 1.42 - i * 0.22], [0.96 * s, 0.46, 1.2 - i * 0.2]], 0.032, 8, 7), CHR, 'chrome'); q.add(cyl(0.05, 0.05, 1.5, 12), CHR, 'chrome', { x: 0.97 * s, y: 0.42, z: 0.1, rx: HPI }); }); // 二档：车头两侧三根排气
  if (engine >= 3) { E.add(box(0.36, 0.16, 0.5, 0.04), CHR, 'chrome', { y: 1.06, z: 1.02 }); E.add(cyl(0.09, 0.09, 0.1, 14), GOLD, 'brass', { y: 1.08, z: 1.32, rx: HPI }); for (const z of [0.88, 1.12]) E.add(lathe([[0.05, 0], [0.09, 0.12], [0.075, 0.12]], 12, 0), GOLD, 'brass', { y: 1.14, z }); } // 三档：机械增压器
  if (nitro >= 1) N.both((q, s) => { if (s > 0 || nitro >= 2) { q.add(capsule(0.085, 0.44, 4, 12), '#2f7fd0', 'gloss', { x: 0.34 * s, y: 1.02, z: -0.88, rz: HPI }); q.add(cyl(0.03, 0.03, 0.07, 8), GOLD, 'brass', { x: 0.62 * s, y: 1.02, z: -0.88, rz: HPI }); } }); // 座位后面横着的蓝罐子
  if (nitro >= 3) N.both((q, s) => { q.add(taper(0.24, 0.18, 0.6, 0.18, 0.44, 0.05), '#2f7fd0', 'paint', { x: 0.98 * s, y: 0.62, z: -1.72 }); q.add(cyl(0.08, 0.1, 0.12, 14), CHR, 'chrome', { x: 0.98 * s, y: 0.62, z: -2.06, rx: HPI }); }); // 三档：两侧推进舱
  if (armor >= 1) { A.add(tube([[-0.5, 0.36, 2.2], [-0.5, 0.78, 2.26], [0.5, 0.78, 2.26], [0.5, 0.36, 2.2]], 0.035, 18, 8), '#6b7478', 'metal'); } // 一档：防撞架
  if (armor >= 2) A.both((q, s) => { q.add(box(0.05, 0.3, 1.36, 0.02), '#6b7478', 'metal', { x: 0.93 * s, y: 0.6, z: -0.05 }); for (const z of [-0.6, -0.05, 0.5]) q.add(sphere(0.026, 8, 5), CHR, 'metal', { x: 0.96 * s, y: 0.7, z }); });
  if (armor >= 3) A.add(tube([[-0.64, 0.9, -0.82], [-0.6, 1.36, -0.8], [0.6, 1.36, -0.8], [0.64, 0.9, -0.82]], 0.045, 20, 8), '#6b7478', 'metal'); // 三档：防滚架
  const lines = 3; C.both((q, s) => { q.add(tube([[0.62 * s, 0.98, -1.1], [0.62 * s, RD.rack, -1.16], [0.62 * s, RD.rack, -1.96], [0.62 * s, 0.98, -2.02]], 0.016, 14, 6), CHR, 'chrome'); }); for (let i = 0; i < lines; i++) C.add(cyl(0.013, 0.013, 1.24, 6), CHR, 'chrome', { y: RD.rack, z: -1.24 - i * 0.32, rz: HPI });
  let y = RD.rack + 0.015; for (let i = 0; i < Math.min(cargo, CASES.length); i++) { const [w, h, d, x, c] = CASES[i], low = i > 0 && i < 2 ? RD.rack + 0.015 : y; C.add(box(w, h, d, 0.035), c, 'leather', { x, y: low + h / 2, z: -1.56 }); C.add(box(w + 0.012, 0.02, d + 0.012, 0), CREAM, 'fabric', { x, y: low + h * 0.62, z: -1.56 }); C.both((q, s) => q.add(box(0.035, h + 0.012, d + 0.014, 0), INK, 'leather', { x: x + s * w * 0.3, y: low + h / 2, z: -1.56 })); if (i !== 0) y = Math.max(y, low + h); }
  const geo = (q) => (q.idx.length ? q.geometry() : null);
  return { body: k.geometry(), glass: glass.geometry(), trunk: trunk.geometry(), bumper: bumper.geometry(), tail: tail.geometry(), wheel: wheel.geometry(), steer: steer.geometry(), mods: Object.fromEntries(Object.entries(mods).map(([id, q]) => [id, geo(q)])), roof: cargo ? y : RD.rack + 0.015 };
}
/** 掉漆、焦痕：受伤越重露得越多 */
const hurtGeo = () => { const k = new Kit({ ao: 0 }), r = makeRng(9); for (let i = 0; i < 24; i++) { const s = i & 1 ? 1 : -1, z = r.range(-1.7, 1.8), a = r.range(0.05, 0.13); k.add(box(0.012, a, a * r.range(1.2, 2.2), 0), i % 3 ? '#8f8578' : '#2f2320', 'matte', { x: s * 0.868, y: r.range(0.42, 0.62), z, rx: r.range(-0.5, 0.5) }); } return k.geometry(); };

const TAIL = { m: null }, tailMats = () => (TAIL.m ||= [0.9, 2.1].map((g) => { const m = toyMat.clone(); m.glow.value = g; m.userData.shared = true; return m; }));
const LABEL = [0.8, 0.25], drawTag = (text) => (g, w, h) => { g.fillStyle = '#fbeccb'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 30); g.fill(); g.strokeStyle = '#a5280e'; g.lineWidth = 7; g.beginPath(); g.roundRect(11, 11, w - 22, h - 22, 22); g.stroke(); fitText(g, text, w / 2, h / 2 + 3, w - 60, 84, { font: FONT.display, color: '#a5280e' }); };

export function buildRoadster({ level = 0, split = false } = {}) {
  const root = new THREE.Group(), rig = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(); root.add(rig); rig.add(body); body.add(shell); root.name = 'roadster';
  const mesh = (g, m = toyMat, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; }, cargo = new THREE.Object3D(), cargoSize = { x: 1.36, y: 0.62, z: 0.92 }; cargo.position.set(0, RD.floor, -1.56); body.add(cargo);
  const van = { root, body, cargo, cargoSize, length: RD.front - RD.rear, rear: RD.rear, tall: 0, hoop: { y: 1.05, r: 1.12 }, parts: {}, decals: [], levels: {}, plan: { Z0: RD.rear, R: RD.R, rank: 0, top: 1.3, lift: 0, ext: 0 } };
  // 轮子：前两只会拐。面包车有六只，这里补两只不露面的，数目对得上
  const wheels = (van.wheels = Array.from({ length: 6 }, (_, i) => { const w = mesh(new THREE.BufferGeometry()); w.rotation.order = 'YXZ'; w.visible = i < 4; w.position.set(i & 1 ? -RD.wx : RD.wx, RD.R, i < 2 ? RD.zf : RD.zb); if (i & 1) w.scale.x = -1; if (i < 4) rig.add(w); return w; }));
  const lid = new THREE.Group(); lid.position.set(...RD.hinge); body.add(lid); let doorT = 0; van.doors = { open(t) { doorT = clamp(t, 0, 1.05); lid.rotation.x = doorT * 1.75; }, get value() { return doorT; } };
  const smoke = new Sprites(14); smoke.mesh.visible = false; rig.add(smoke.mesh); const puffs = Array.from({ length: 12 }, (_, i) => ({ t: i / 12, k: 0.7 + ((i * 7) % 5) * 0.12 }));
  // 示意货堆：没放实物的时候露在后备箱里
  const pileC = new THREE.InstancedMesh(cashGeo, cashMat, 40), pileG = new THREE.InstancedMesh(goldGeo, goldMat, 12), pile = new THREE.Group(); pile.add(pileC, pileG); pile.visible = false; pile.position.copy(cargo.position); body.add(pile); for (const p of [pileC, pileG]) { p.castShadow = false; p.receiveShadow = true; p.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.2); }
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), r = makeRng(5); for (let i = 0; i < 40; i++) { const l = Math.floor(i / 12), c = i % 3, z = Math.floor((i % 12) / 3); p.set(-0.42 + c * 0.41 + r.range(-0.02, 0.02), l * 0.124, -0.32 + z * 0.21); pileC.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(0, r.range(-0.13, 0.13), 0)), one)); } for (let i = 0; i < 12; i++) { p.set(-0.3 + (i % 3) * 0.3, 0.38 + Math.floor(i / 6) * 0.133, -0.2 + Math.floor((i % 6) / 3) * 0.26); pileG.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(0, r.range(-0.08, 0.08), 0)), one)); } }
  let load = 0, last = '', olds = [], lights = null, flame = null, bumper, tail, dmg, dmgN = 0, wheelMesh = null, geo = null, bossed = false; const lamp = { head: 1, beam: null, shadow: 1, ground: 0 };
  van.setLoad = (ratio, { pile: want } = {}) => { load = clamp(ratio, 0, 1.2); const show = load > 0.01 && (want ?? cargo.children.length === 0); pile.visible = show; if (show) { pileC.count = Math.round(40 * Math.min(1, load)); pileG.count = Math.round(12 * smooth(clamp(load * 1.3 - 0.2, 0, 1))); } return van; };
  van.setLevel = (lv = 0, o = {}) => {
    const L = { cargo: 0, engine: 0, armor: 0, tires: 0, nitro: 0 }; if (Object.keys(o).length) for (const id of VAN_IDS) L[id] = o[id] || 0; else if (lv) Object.assign(L, { armor: lv, engine: lv, nitro: Math.max(0, lv - 1), tires: Math.floor(lv / 2), cargo: lv });
    const st = { engine: Math.min(3, Math.ceil(stageOf('engine', L.engine) / 2)), nitro: Math.min(3, Math.ceil(stageOf('nitro', L.nitro) / 2)), armor: Math.min(3, Math.ceil(stageOf('armor', L.armor) / 2)), cargo: Math.min(5, stageOf('cargo', L.cargo)) }, key = Object.values(st).join(); if (key === last) return van; last = key; van.levels = L;
    for (const m of olds) { m.removeFromParent(); m.geometry.dispose(); if (m === lights || m === flame) m.material.dispose(); } olds = []; geo = roadsterGeo(st); van.plan.top = geo.roof; const put = (g, to = shell, m = toyMat, cast = true) => { if (!g) return null; const q = mesh(g, m, cast); to.add(q); olds.push(q); return q; };
    put(geo.body); const glass = put(geo.glass, shell, glassMat, false); glass.renderOrder = 1; bumper = put(geo.bumper); tail = put(geo.tail, shell, tailMats()[0], false); put(geo.trunk, lid); dmg = put(hurtGeo(), shell, toyMat, false); dmgN = dmg.geometry.index.count; dmg.visible = false; wheelMesh = put(geo.steer); wheelMesh.position.set(...RD.steer); wheelMesh.rotation.x = -0.5;
    for (const id of VAN_IDS) { van.parts[id]?.removeFromParent(); if (split) shell.add((van.parts[id] = new THREE.Group())); put(geo.mods[id], split ? van.parts[id] : shell); } // 车库里一件件飞上去，别处直接长在车身上
    wheels[0].geometry.dispose(); for (const w of wheels) w.geometry = geo.wheel; // 六只共用一份
    const J = [1, -1].map((s) => (st.nitro >= 3 ? [0.98 * s, 0.62, -2.12, 1.1] : [RD.exh[0] * s, RD.exh[1], RD.exh[2], 0.8])), q = new LightKit(), F = [0, 0, 1], B = [0, 0, -1];
    q.shadow(1.7, 4.0, { a: 0.62, soft: 0.5 }); for (const z of [RD.zf, RD.zb]) q.shadow(1.9, 0.5, { z, a: 0.5, soft: 0.2 });
    for (const s of [1, -1]) { const [hx, , hz] = RD.head; q.pool(0.45 * s, RD.rear - 0.9, 1.5, 1.8, '#ff2410', 0.34, 'brake'); q.halo(hx * s, 0.7, hz, 0.75, '#ffdf9e', 0.7, 'head', F).beam(hx * s, 0.7, hz + 0.02, [0.02 * s, -0.04, 1], 10, 0.14, 2.0, '#ffd995', 0.3); q.halo(0.62 * s, 0.66, -2.16, 0.36, '#ff3018', 0.34, 'head', B).halo(0.62 * s, 0.66, -2.16, 0.75, '#ff1c08', 0.75, 'brake', B); }
    for (const [x, y, z, k] of J) q.halo(x, y, z - 0.1, 0.95 + k * 0.25, '#4fb4ff', 0.7, 'boost', null, 0.3); q.pool(0, RD.rear - 1.7, 1.8, 2.8, '#3f9dff', 0.7, 'boost');
    lights = q.build(body); lights.userData.first = 3 * 6; rig.add(lights); olds.push(lights); flame = nitroFlame(J); body.add(flame); olds.push(flame); van.setLoad(load); strapOn(); tagOn(); return van;
  };
  // —— 绑行李架、副驾驶、车门上的字
  let roofed = null, belt = null, mate = null, tag = null, tagMat = null, said = ''; const bed = new THREE.Group(); bed.visible = false; body.add(bed);
  function strapOn() {
    belt?.removeFromParent(); belt?.geometry.dispose(); belt = null; bed.visible = !!roofed; if (!roofed) return; roofed.removeFromParent(); roofed.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(roofed), k = new Kit({ ao: 0 }), w = Math.min(0.72, Math.max(Math.abs(b.min.x), b.max.x) + 0.04), h = b.max.y + 0.015, zc = (b.min.z + b.max.z) / 2, l = Math.max(0.24, b.max.z - b.min.z);
    for (const t of [-0.22, 0.22]) k.add(tube([[-w, -0.03, zc + l * t], [-w * 0.9, h * 0.9, zc + l * t], [0, h, zc + l * t], [w * 0.9, h * 0.9, zc + l * t], [w, -0.03, zc + l * t]], 0.018, 18, 5), '#ff7a1c', 'fabric'); belt = mesh(k.geometry(), toyMat, false); bed.position.set(0, geo.roof, -1.5); bed.add(roofed, belt); // 两道橙色绑带
  }
  van.roofLoad = (m) => { roofed?.removeFromParent(); roofed = m || null; strapOn(); return van; };
  const sit = (kind, s) => { const c = createCharacter({ kind }); c.root.position.set(RD.seat[0] * s, RD.seat[1], RD.seat[2]); c.animate(0.1, { sit: true }); body.add(c.root); return c; };
  const leave = (c) => { c.root.removeFromParent(); c.root.traverse((o) => o.skeleton?.dispose()); };
  van.seat = (kind) => { if (mate) { leave(mate); mate = null; } if (kind) mate = sit(kind, -1); return van; };
  const boss = sit('player', 1); boss.root.visible = false; // 敞篷车没人开着跑太怪：车一动，驾驶座上就是自己
  function tagOn() { if (tag) { tag.removeFromParent(); tag.geometry.dispose(); tag = null; } if (!said) return; const a = new THREE.PlaneGeometry(...LABEL), P = [], N = [], U = [], I = []; for (const s of [1, -1]) { const b = P.length / 3; for (let i = 0; i < 4; i++) { P.push(s * 0.9, 0.7 + a.attributes.position.getY(i), -0.2 - s * a.attributes.position.getX(i)); N.push(s, 0, 0); U.push(a.attributes.uv.getX(i), a.attributes.uv.getY(i)); } I.push(b, b + 2, b + 1, b + 2, b + 3, b + 1); } a.dispose(); const g = new THREE.BufferGeometry(); for (const [n, v, c] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, c)); g.setIndex(I); tag = mesh(g, tagMat, false); shell.add(tag); }
  van.setLabel = (text) => {
    if (said === (text ||= '')) return van; said = text; tagMat?.map.dispose(); tagMat?.dispose(); tagMat = null;
    if (text) { const t = textTex(512, 160, drawTag(text)); tagMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); fontsFor(text).then((ok) => { if (ok && said === text) t.redraw(); }); } tagOn(); return van;
  };
  van.setShift = (z) => { rig.position.z = z + (5 - van.length) / 2; return van; }; // 叫的人按 (length - 5) / 2 算，这车前后本来就对称，补回来还在正中
  van.setRoof = () => van; // 敞篷，没有顶
  van.setLights = (o) => { Object.assign(lamp, o); return van; };
  van.setLevel(level);
  // —— 动画：弹簧悬挂比面包车硬，车身低
  const a = { t: 0, sp: 0, pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, yv: 0, boost: 0, steer: 0, brake: 0 };
  van.animate = (dt, { speed = 0, steer = 0, boost = false, brake = false, damage = 0 } = {}) => {
    dt = Math.min(dt, 0.1); a.t += dt; const acc = clamp((speed - a.sp) / Math.max(dt, 1e-3), -30, 30); a.sp = speed; a.steer = damp(a.steer, clamp(steer, -1, 1), 12, dt);
    for (let i = 0; i < 4; i++) { wheels[i].rotation.x += (speed * dt) / RD.R; if (i < 2) wheels[i].rotation.y = a.steer * 0.46; } wheelMesh.rotation.z = -a.steer * 1.4;
    if (!bossed && speed > 0.6) { bossed = true; boss.root.visible = true; } if (bossed) boss.animate(dt, { sit: true, look: -a.steer * 0.4 }); mate?.animate(dt, { sit: true, look: Math.sin(a.t * 0.7) * 0.35 });
    const run = clamp(Math.abs(speed) / 20, 0, 1), tp = clamp(-acc * 0.0035, -0.055, 0.06) - (boost ? 0.025 : 0), tr = a.steer * clamp(speed / 22, -1, 1) * 0.05, ty = -0.05 * load;
    a.pv += ((tp - a.pitch) * 170 - a.pv * 14) * dt; a.pitch += a.pv * dt; a.rv += ((tr - a.roll) * 160 - a.rv * 13) * dt; a.roll += a.rv * dt; a.yv += ((ty - a.y) * 190 - a.yv * 13 + (Math.random() - 0.5) * 20 * run) * dt; a.y += a.yv * dt; // 粒子一样的路面抖动，不进玩法
    body.position.y = a.y + (van.hop || 0) + (Math.abs(speed) < 0.1 && !boost ? Math.sin(a.t * 38) * 0.0018 : 0); body.rotation.x = a.pitch; body.rotation.z = a.roll + (damage > 0.5 ? (damage - 0.5) * 0.04 : 0);
    const stop = brake || (speed < 0.2 && acc < -1); a.brake = damp(a.brake, stop ? 1 : 0, stop ? 30 : 9, dt); tail.material = tailMats()[a.brake > 0.5 ? 1 : 0]; a.boost = damp(a.boost, boost ? 1 : 0, boost ? 22 : 9, dt); flame.visible = a.boost > 0.03; flame.userData.u.uK.value = a.boost; flame.userData.u.uT.value = a.t % 60;
    const c = lights.userData.ch, bad = damage > 0.7 && Math.sin(a.t * 31) * Math.sin(a.t * 7.3) > 0.35 ? 0.25 : 1; c[CH.on] = 1; lights.userData.head = lamp.head * bad; lights.userData.beam = lamp.beam === null ? undefined : lamp.beam * bad; c[CH.brake] = a.brake; c[CH.red] = 0; c[CH.boost] = a.boost * (0.86 + 0.14 * Math.sin(a.t * 61) * Math.sin(a.t * 37)); lights.userData.u.uGround.value = lamp.ground; lights.geometry.setDrawRange(lamp.shadow ? 0 : lights.userData.first, Infinity);
    dmg.visible = damage > 0.04; if (dmg.visible) dmg.geometry.setDrawRange(0, Math.floor((dmgN / 3) * Math.min(1, damage * 1.1)) * 3); const bd = clamp((damage - 0.35) / 0.5, 0, 1); bumper.rotation.z = -bd * 0.16; bumper.position.set(0, -bd * 0.05, bd * 0.03);
    const sm = clamp((damage - 0.4) / 0.6, 0, 1); smoke.begin(); if (sm > 0) for (const [i, p] of puffs.entries()) { p.t = (p.t + dt * (0.55 + sm * 0.4)) % 1; const u = p.t, g = damage > 0.75 ? 0.13 : 0.42; smoke.puff((i & 1 ? 1 : -1) * (0.3 + u * 0.7) + Math.sin(p.k * 40 + u * 2) * 0.12, 0.95 + u * 2.1, 1.6 - u * clamp(speed * 0.16, 0, 3.4), (0.26 + u * 0.8) * p.k, g, g * 0.92, g * 0.86, (0.3 + 0.16 * sm) * Math.min(1, sm * 3) * Math.min(1, u * 8), u, p.k * 9); } smoke.end(); smoke.mesh.visible = sm > 0;
  };
  van.animate(0.001, {}); return van;
}
