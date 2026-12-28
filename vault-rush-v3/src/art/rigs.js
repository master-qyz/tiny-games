// 几件老物件拼成的大家伙：草台班子的演出车。特殊地点门口、拼装演出用的都是这一个，别处不许另做。
// makeRig('band') → { root, parts: { pot, parrot, cannon }, nodes, open(k), draw(k), anim(t, on), dispose() }
//   root   原点在脚底正中，车头朝 +X，舞台那一面朝 +Z（观众）
//   parts  三件老物件，已经摆在装好的位置；拼装演出让它们从别处飞到 RIGS.band.parts 写的位置，飞完就是成品，不换模型
// 几何是缓存的共享件，谁也不许 dispose。车身是初稿：GPT 定稿只换 TRUCK 里那几个函数，挂点和会动的节点照 RIGS 不变
import * as THREE from 'three';
import { box, cachedGeo, capsule, cyl, deform, extrude, rrect, sphere, starPts, torus, tube } from './kit.js';
import { toyMat } from './materials.js';
import { relicGeo } from './relics.js';
import { geoOf, into } from './gpt/index.js';

const PI = Math.PI, H = PI / 2, CREAM = '#f3e4c0', TEAL = '#1f7a74', RED = '#b3201c', GOLD = '#ffc23d', WOOD = '#a8713e', DWOOD = '#5a3222', INK = '#2a1d1a', ODD = '#e0752c', STEEL = '#93a4a9';

/** 尺寸（米）和挂点。size [宽, 高, 深]（侧板立着时）；parts [x, y, z, rx, ry]；nodes 是会动的节点的铰链位置；sign 横幅正中和大小 */
export const RIGS = {
  band: {
    size: [4.4, 3, 2.2], ids: ['pot', 'parrot', 'cannon'],
    parts: { pot: [-1.1, 1.75, .7, PI, 0], parrot: [.1, 1.05, .9, 0, 0], cannon: [1.55, 1.98, 0, 0, 0] }, // 铜锅倒扣当鼓；炮口朝观众
    nodes: { side: [0, 1, 1], curtL: [-2.02, 2.62, .8], curtR: [.82, 2.62, .8], wheelF: [1.4, .36, 0], wheelR: [-1.35, .36, 0] },
    sign: { at: [-.6, 2.84, 1.02], size: [2.2, .3] },
  },
};

/** 一对轮子：两边大小不一样，是从两辆车上拆的 */
const wheels = (k, r) => { for (const s of [1, -1]) k.at({ z: s * .93, y: s > 0 ? 0 : -.02 }, () => { const q = s > 0 ? r : r - .02; k.add(torus(q - .1, .1, 6, 16), INK, 'rubber'); k.add(cyl(q - .1, q - .1, .1, 14, 0), s > 0 ? CREAM : TEAL, 'paint', { rx: H }); k.add(cyl(.09, .09, .15, 8, 0), STEEL, 'chrome', { rx: H }); }); k.add(cyl(.045, .045, 1.8, 8, 0), INK, 'satin', { rx: H }); };
const TRUCK = {
  /** 车身：车头、车厢（舞台里头）、顶棚灯泡、麦克风架、绑绳子的保险杠 */
  body(k) {
    k.add(box(4.1, .16, 1.7, .03), INK, 'satin', { x: -.05, y: .5 }); k.add(box(3.1, .1, 2.1, .02), WOOD, 'polished', { x: -.6, y: .95 }); for (let i = 0; i < 9; i++) k.add(box(.015, .012, 2.05, 0), DWOOD, 'matte', { x: -2 + i * .35, y: 1.004, ao: 0 }); // 舞台地板
    for (const s of [1, -1]) k.add(box(3.1, .36, .07, .02), TEAL, 'paint', { x: -.6, y: .74, z: s * 1.03 }); k.add(box(3.1, 1.75, .08, .02), '#c99b62', 'polished', { x: -.6, y: 1.85, z: -1.05 }); for (const x of [-2.12, .92]) k.add(box(.08, 1.75, 2.1, .02), CREAM, 'paint', { x, y: 1.85 }); // 三面墙
    k.add(deform(box(3.3, .14, 2.2, .05), (v) => { v.y += .1 * (1 - (v.z / 1.1) ** 2); }), TEAL, 'paint', { x: -.6, y: 2.76 }); for (let i = 0; i < 9; i++) k.add(sphere(.05, 6, 5), i & 1 ? '#fff3c8' : GOLD, 'lit', { x: -1.96 + i * .34, y: 2.6, z: 1.06, ao: 0 }); // 顶棚和一排灯泡
    k.add(box(2.3, .38, .05, .02), RED, 'cloth', { x: -.6, y: 2.84, z: 1.09 }); for (let i = 0; i < 5; i++) k.add(extrude(starPts(.12, .053), .02, .004), GOLD, 'lit', { x: -1.4 + i * .4, y: 2.84, z: 1.118, ao: 0 }); // 横幅
    k.add(deform(box(1.24, 1.42, 1.96, .16), (v) => { if (v.y > .1 && v.x > 0) v.x -= (v.y - .1) * .42; }), CREAM, 'paint', { x: 1.54, y: 1.2 }); k.add(box(1.3, .4, 2.02, .08), TEAL, 'paint', { x: 1.54, y: .68 }); // 车头
    k.add(box(.03, .52, 1.6, .01), '#5d8c93', 'glassy', { x: 1.95, y: 1.52, rz: .4 }); for (const s of [1, -1]) { k.add(box(.62, .5, .03, .01), '#5d8c93', 'glassy', { x: 1.42, y: 1.52, z: s * .985 }); k.add(box(.74, .52, .04, .02), s > 0 ? ODD : CREAM, 'paint', { x: 1.42, y: 1.02, z: s * .99 }); k.add(cyl(.02, .02, .16, 6, 0), STEEL, 'chrome', { x: 1.68, y: 1.12, z: s * 1.03, rz: H }); // 一扇门是别的车的
      k.add(sphere(.13, 10, 7), '#fff3c8', 'lit', { x: 2.14, y: .86, z: s * .68, ao: 0 }); k.add(torus(.135, .025, 4, 14), STEEL, 'chrome', { x: 2.15, y: .86, z: s * .68, ry: H, ao: 0 }); k.add(extrude(rrect(.74, .3, .1), .2, .02), TEAL, 'paint', { x: 1.4, y: .64, z: s * .98 }); }
    k.add(box(.1, .12, 1.9, .03), STEEL, 'chrome', { x: 2.15, y: .42, rx: .035 }); for (const z of [-.5, .62]) for (let i = 0; i < 3; i++) k.add(torus(.1, .018, 4, 8), '#d8c08a', 'cloth', { x: 2.12, y: .45, z: z + i * .04 }); // 保险杠拿绳子绑着
    k.at({ x: .42, y: 1, z: .82 }, () => { k.add(cyl(.13, .15, .04, 14, .01), INK, 'satin', { y: .02 }); k.add(cyl(.014, .014, 1.05, 6, 0), STEEL, 'chrome', { y: .55 }); k.add(capsule(.05, .06, 2, 8), STEEL, 'chrome', { y: 1.13, rx: .5 }); }); // 旧麦克风
    k.at({ x: -1.1, y: 1, z: .7 }, () => { for (let i = 0; i < 3; i++) k.add(cyl(.018, .022, .3, 6, 0), DWOOD, 'polished', { x: Math.cos(i * 2.094) * .26, y: .14, z: Math.sin(i * 2.094) * .26 }); k.add(torus(.3, .02, 4, 16), DWOOD, 'polished', { y: .27, rx: H }); }); // 鼓架
    k.add(tube([[-2.05, 2.7, 1.1], [-1.3, 2.52, 1.16], [-.6, 2.48, 1.18], [.1, 2.52, 1.16], [.85, 2.7, 1.1]], .012, 14, 4), INK, 'matte', { ao: 0 });
  },
  /** 侧板：下沿是铰链，立着是墙，放平是伸出去的台口，两条短腿 */
  side(k) { k.add(box(2.9, 1.1, .07, .015), CREAM, 'paint', { x: -.6, y: .56 }); for (let i = 0; i < 6; i++) k.add(box(.44, 1.02, .012, 0), i & 1 ? '#c98d4e' : WOOD, 'polished', { x: -1.8 + i * .48, y: .56, z: -.04, ao: 0 }); },
  /** 台口的两条腿，装在侧板外沿：板立着时贴着板，放平了往下撑到地 */
  leg(k) { for (const x of [-1.85, .65]) k.add(box(.07, .06, .92, .01), DWOOD, 'polished', { x, z: .46, ao: 0 }); },
  /** 半幅幕布，挂在上沿，往 +X 拉开；对面那幅转半圈 */
  curt(k) { k.add(deform(new THREE.BoxGeometry(1.42, 1.58, .05, 16, 1, 1), (v) => { v.z += Math.sin(v.x * 24) * .045; }), RED, 'velvet', { x: .71, y: -.8 }); k.add(box(1.42, .06, .07, 0), GOLD, 'satin', { x: .71, y: -1.57, ao: 0 }); },
  wheelF: (k) => wheels(k, .36), wheelR: (k) => wheels(k, .36),
};
/** 车身一块的几何（缓存、共享）。part：body side leg curt wheelF wheelR */
export const rigGeo = (kind, part) => cachedGeo(`rig_${kind}_${part}`, (k) => { k.ao = .16; TRUCK[part](k); });

/** 从 GPT 的一块里挑一部分三角形另存一份（共享的原件不动）：pick(x, y, z) 看三角形中心，at 是新原点。缓存、共享 */
const CUT = new Map();
function cut(key, node, [ox, oy, oz], pick = () => true) {
  if (CUT.has(key)) return CUT.get(key); const g = geoOf('rig_band', node), A = g.attributes, I = g.index.array, at = new Map(), idx = [], P = A.position, mid = (f, t) => (f(I[t]) + f(I[t + 1]) + f(I[t + 2])) / 3; for (let t = 0; t < I.length; t += 3) if (pick(mid((v) => P.getX(v), t), mid((v) => P.getY(v), t), mid((v) => P.getZ(v), t))) for (let j = 0; j < 3; j++) { const v = I[t + j]; if (!at.has(v)) at.set(v, at.size); idx.push(at.get(v)); }
  const o = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color', 'pbr']) { const b = A[n].array, a = new Float32Array(at.size * 3); for (const [v, i] of at) for (let j = 0; j < 3; j++) a[i * 3 + j] = b[v * 3 + j]; o.setAttribute(n, new THREE.BufferAttribute(a, 3)); } o.setIndex(idx); o.translate(-ox, -oy, -oz); o.computeBoundingSphere(); o.userData.shared = true; CUT.set(key, o); return o;
}
/** GPT 的演出车：台子一直平着；侧板是另做的（立着是墙，放下来垂在台口当围裙，背面红布金星）；幕布左右各切一半；轮子的几何挪回轴心 */
function gptRig(mesh, nodes) {
  mesh('body', cachedGeo('rig_band_gpt', (k) => { into(k, 'rig_band'); into(k, 'rig_band', { node: 'side', y: 1, z: 1 }); k.add(box(2.3, .23, .02, .005), RED, 'cloth', { x: -.5, y: 2.55, z: .637 }); for (let i = 0; i < 5; i++) k.add(extrude(starPts(.1, .044), .02, .004), GOLD, 'lit', { x: -1.36 + i * .43, y: 2.55, z: .65, ao: 0 }); }));
  const put = (n, geo, at) => { nodes[n] = mesh(n, geo); nodes[n].position.set(...at); };
  put('side', cachedGeo('rig_band_gpt_side', (k) => { k.add(box(3, .9, .06, .015), CREAM, 'paint', { y: .45 }); for (const y of [.05, .85]) k.add(box(3.02, .1, .075, .01), TEAL, 'paint', { y, ao: 0 }); for (const x of [-1.46, 0, 1.46]) k.add(box(.1, .8, .075, .01), TEAL, 'paint', { x, y: .45, ao: 0 }); k.add(box(2.96, .84, .012, 0), RED, 'velvet', { y: .45, z: -.04, ao: 0 }); for (let i = 0; i < 6; i++) k.add(extrude(starPts(.13, .057), .02, .004), GOLD, 'satin', { x: -1.2 + i * .48, y: .45, z: -.05, ry: PI, ao: 0 }); }), [-.56, .97, 1.15]);
  put('curtL', cut('curtL', 'curtain', [-2.01, 0, 1.07], (x) => x < -.56), [-2.01, 2.7, .47]); put('curtR', cut('curtR', 'curtain', [.89, 0, 1.07], (x) => x >= -.56), [.89, 2.7, .47]); put('wheelF', cut('wheelF', 'wheelF', [.045, 0, 0]), [1.445, .36, 0]); put('wheelR', cut('wheelR', 'wheelR', [.135, 0, 0]), [-1.215, .36, 0]);
}
export function makeRig(kind = 'band') {
  const G = !!geoOf('rig_band'), R0 = RIGS[kind] || RIGS.band, R = G ? { ...R0, parts: { ...R0.parts, cannon: [1.4, 2.25, -.2, 0, 0] } } : R0, root = new THREE.Group(), nodes = {}, parts = {}; root.name = 'rig_' + kind;
  const mesh = (name, geo) => { const m = new THREE.Mesh(geo, toyMat); m.name = name; m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  if (G) gptRig(mesh, nodes); else { mesh('body', rigGeo('band', 'body')); for (const n in R.nodes) { nodes[n] = mesh(n, rigGeo('band', n.startsWith('curt') ? 'curt' : n)); nodes[n].position.set(...R.nodes[n]); } nodes.curtR.rotation.y = PI; nodes.leg = mesh('leg', rigGeo('band', 'leg')); nodes.side.add(nodes.leg); nodes.leg.position.set(0, 1.04, .05); }
  for (const id of R.ids) { const m = (parts[id] = mesh(id, relicGeo(id))), [x, y, z, rx, ry] = R.parts[id]; m.position.set(x, y, z); m.rotation.set(rx, ry, 0); }
  const base = Object.fromEntries(R.ids.map((id) => [id, R.parts[id]])), rig = {
    root, parts, nodes, spec: R,
    /** 侧板：0 立着是墙，1 放平是台口。关着时锅和鹦鹉往里让一点，不然顶穿板子 */
    open(k) { if (G) nodes.side.rotation.x = Math.min(k, 1.02) * PI; else { nodes.side.rotation.x = k * H; nodes.leg.rotation.x = (1 - k) * H; } for (const id of ['pot', 'parrot']) parts[id].position.z = base[id][2] - (1 - k) * .22; },
    /** 幕布：0 合着，1 拉到两边 */
    draw(k) { nodes.curtL.scale.x = nodes.curtR.scale.x = G ? 1.47 - k * .97 : 1 - k * .84; },
    /** 开演：t 秒数，on 在演。车跟着鼓点颠，铜锅被敲得跳，鹦鹉鞠躬，礼花筒一顿一顿，幕布轻轻晃 */
    anim(t, on = true) {
      const k = on ? 1 : 0, beat = Math.abs(Math.sin(t * PI * 1.5)); root.position.y = rig.y + k * beat * .022; parts.pot.position.y = base.pot[1] + k * Math.max(0, beat - .6) * .16; parts.pot.rotation.z = k * Math.sin(t * PI * 3) * .05;
      parts.parrot.rotation.x = k * Math.max(0, Math.sin(t * 2.1)) * .42; parts.parrot.rotation.y = k * Math.sin(t * 1.3) * .5; parts.cannon.position.z = base.cannon[2] - k * Math.max(0, Math.sin(t * PI * .75) - .9) * 1.1; nodes.curtL.rotation.x = nodes.curtR.rotation.x = k * Math.sin(t * 2.4) * .03;
    },
    /** 开着走：转轮子。m 走了几米 */
    roll(m) { nodes.wheelF.rotation.z = nodes.wheelR.rotation.z = -m / .36; },
    y: 0, dispose() { root.removeFromParent(); root.clear(); },
  }; rig.open(1); rig.draw(1); return rig;
}
