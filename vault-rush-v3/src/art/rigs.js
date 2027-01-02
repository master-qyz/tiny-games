// 几件老物件拼成的大家伙：草台班子的演出车、坐轮椅来赴宴的假富豪。特殊地点门口、拼装演出用的都是这一个，别处不许另做。
// makeRig('band') → { root, parts: { pot, parrot, cannon }, nodes, open(k), draw(k), anim(t, on), dispose() }
//   root   原点在脚底正中，车头朝 +X，舞台那一面朝 +Z（观众）
//   parts  三件老物件，已经摆在装好的位置；拼装演出让它们从别处飞到 RIGS.band.parts 写的位置，飞完就是成品，不换模型
// makeRig('rich') → { root, parts: { chair, fish, wax }, nodes, seated(k), spin(a), roll(m), anim(t, on), dispose() }：原点在椅子底正中，脸朝 +Z，见文件末尾
// makeRig('float') / makeRig('boat')：庙会的花车、旱龙船，在 rigsFest.js，那里写着多出来的几个动作（蓝布、灯管、花边、划桨）
// 几何是缓存的共享件，谁也不许 dispose。车身是初稿：GPT 定稿只换 TRUCK 里那几个函数，挂点和会动的节点照 RIGS 不变
import * as THREE from 'three';
import { box, cachedGeo, capsule, cyl, deform, extrude, lathe, rrect, soft, sphere, starPts, torus, tube } from './kit.js';
import { toyMat } from './materials.js';
import { relicGeo } from './relics.js';
import { PART_AT, newWax, relicPart } from './relicsB.js';
import { geoOf, into } from './gpt/index.js';
import { FEST, festRig } from './rigsFest.js'; // 庙会的花车、旱龙船单开一个文件

const PI = Math.PI, H = PI / 2, CREAM = '#f3e4c0', TEAL = '#1f7a74', RED = '#b3201c', GOLD = '#ffc23d', WOOD = '#a8713e', DWOOD = '#5a3222', INK = '#2a1d1a', ODD = '#e0752c', STEEL = '#93a4a9';

/** 尺寸（米）和挂点。size [宽, 高, 深]（侧板立着时）；parts [x, y, z, rx, ry]；nodes 是会动的节点的铰链位置；sign 横幅正中和大小 */
export const RIGS = {
  band: {
    size: [4.4, 3, 2.2], ids: ['pot', 'parrot', 'cannon'],
    parts: { pot: [-1.1, 1.75, .7, PI, 0], parrot: [.1, 1.05, .9, 0, 0], cannon: [1.55, 1.98, 0, 0, 0] }, // 铜锅倒扣当鼓；炮口朝观众
    nodes: { side: [0, 1, 1], curtL: [-2.02, 2.62, .8], curtR: [.82, 2.62, .8], wheelF: [1.4, .36, 0], wheelR: [-1.35, .36, 0] },
    sign: { at: [-.6, 2.84, 1.02], size: [2.2, .3] },
  },
  rich: { // 椅子底板高 .12；鱼缸搁在膝盖上、比店里那只小一圈；bubble 吐泡从哪冒出来（椅面的局部坐标）
    size: [1.06, 2.05, 1.3], ids: ['chair', 'fish', 'wax'],
    parts: { chair: [0, .12, -.05, 0, 0], fish: [0, .37, .33, 0, 0], wax: [0, .235, 0, 0, 0] }, fishS: .78, nodes: { wheels: [[.46, .1, .43], [-.46, .1, .43], [.46, .1, -.43], [-.46, .1, -.43]], bubble: [.02, .96, .33], push: [0, .95, -.62] },
  },
  ...FEST,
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
  put('side', cachedGeo('rig_band_gpt_side', (k) => { k.add(box(3, .885, .06, .015), CREAM, 'paint', { y: .45 }); for (const y of [.05, .85]) k.add(box(3.02, .1, .075, .01), TEAL, 'paint', { y, ao: 0 }); for (const x of [-1.46, 0, 1.46]) k.add(box(.1, .8, .075, .01), TEAL, 'paint', { x, y: .45, ao: 0 }); k.add(box(2.96, .84, .012, 0), RED, 'velvet', { y: .45, z: -.04, ao: 0 }); for (let i = 0; i < 6; i++) k.add(extrude(starPts(.13, .057), .02, .004), GOLD, 'satin', { x: -1.2 + i * .48, y: .45, z: -.05, ry: PI, ao: 0 }); }), [-.56, .97, 1.15]);
  put('curtL', cut('curtL', 'curtain', [-2.01, 0, 1.07], (x) => x < -.56), [-2.01, 2.7, .47]); put('curtR', cut('curtR', 'curtain', [.89, 0, 1.07], (x) => x >= -.56), [.89, 2.7, .47]); put('wheelF', cut('wheelF', 'wheelF', [.045, 0, 0]), [1.445, .36, 0]); put('wheelR', cut('wheelR', 'wheelR', [.135, 0, 0]), [-1.215, .36, 0]);
}
export function makeRig(kind = 'band') {
  if (kind === 'rich') return richRig(); if (FEST[kind]) return festRig(kind);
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

// ---------------------------------------------------------------- 假富豪：理发转椅装上轮子，蜡像坐着，怀里一缸金鱼，膝上格子毯
const PLAID = '#2f6b52', TIE = '#e0321f', COAT = '#2b2430', WAX = '#f6c79c';
/** 毯子的形状：u -1..1 左右，v 0..1 从腰到脚；out 往外鼓多少（格纹条贴在外面用） */
const drape = (u, v, out = 0) => {
  const s = Math.abs(u) * .7, f = v * 1.0, dx = Math.max(0, s - .31), dz = Math.max(0, f - .4), low = dx + dz * .92, k = low * 1.5; let x = Math.min(s, .31) + dx * .22 + out * (dx > 0 ? 1 : .2), z = .03 + Math.min(f, .4) + dz * .34 + Math.sin(u * 13) * .022 * k + out * (dz > 0 ? 1 : .2); x += Math.sin(v * 15) * .018 * k * (dx > 0 ? 1 : 0);
  return [Math.sign(u) * x, .385 - Math.hypot(dx, dz * .92) - low * .06 - Math.abs(u) * .02 + (dx + dz > .01 ? 0 : out), z];
};
const RICH = {
  /** 底板和推把：圆角木板，后面一根弯管，手握的地方缠红布 */
  board(k) {
    k.add(extrude(rrect(.92, 1.16, .16), .055, .012), WOOD, 'polished', { y: .092, rx: H }); for (const x of [-.24, 0, .24]) k.add(box(.012, .008, 1.1, 0), DWOOD, 'matte', { x, y: .1215, ao: 0 }); for (const z of [-.43, .43]) k.add(box(.98, .05, .1, .012), STEEL, 'metal', { y: .1, z, ao: 0 }); // 两根轮轴
    k.add(tube([[-.3, .12, -.5], [-.31, .5, -.55], [-.3, .9, -.62], [-.22, .96, -.63], [.22, .96, -.63], [.3, .9, -.62], [.31, .5, -.55], [.3, .12, -.5]], .024, 26, 7), STEEL, 'chrome'); k.add(cyl(.04, .04, .3, 9, .01), RED, 'cloth', { y: .958, z: -.63, rz: H, ao: 0 }); for (const s of [1, -1]) k.add(cyl(.047, .047, .03, 9, 0), '#8f1812', 'cloth', { x: s * .1, y: .958, z: -.63, rz: H, ao: 0 });
  },
  wheel(k) { k.add(torus(.062, .038, 6, 14), INK, 'rubber', { ry: H }); k.add(cyl(.05, .05, .05, 10, 0), CREAM, 'paint', { rz: H, ao: 0 }); k.add(box(.056, .018, .08, 0), ODD, 'paint', { ao: 0 }); },
  /** 格子毯：一整张盖在膝盖上往前往两边垂，奶白和红的格纹，前沿一排流苏，角上别一枚大得离谱的假金胸章 */
  blanket(k) {
    k.add(deform(new THREE.BoxGeometry(2, 1, 1, 14, 1, 10), (v) => { const [x, y, z] = drape(v.x, v.z + .5); v.set(x, y + v.y * .02, z); }), PLAID, 'knit', { ao: .25 });
    const strip = (u0, u1, v0, v1, nu, nv, col, o) => k.add(deform(new THREE.PlaneGeometry(1, 1, nu, nv), (v) => { const [x, y, z] = drape(u0 + (u1 - u0) * (v.x + .5), v0 + (v1 - v0) * (.5 - v.y), o); v.set(x, y, z); }), col, 'knit', { ao: 0 });
    for (const u of [-.78, -.4, 0, .4, .78]) strip(u - .045, u + .045, 0, 1, 1, 10, CREAM, .014); for (const v of [.2, .5, .8]) strip(-1, 1, v - .032, v + .032, 14, 1, CREAM, .015); for (const u of [-.6, .2]) strip(u - .02, u + .02, 0, 1, 1, 10, '#d8402a', .017);
    for (let i = 0; i < 13; i++) { const [x, y, z] = drape(-.96 + i * .16, 1); k.add(box(.035, .075, .018, 0), CREAM, 'knit', { x, y: y - .035, z, ao: 0 }); }
    k.at({ x: .25, y: .13, z: .605, rx: -.2, ry: .3 }, () => { for (const s of [1, -1]) k.add(box(.075, .13, .012, 0), s > 0 ? TIE : CREAM, 'cloth', { x: s * .035, y: .1, rz: -s * .2, ao: 0 }); k.add(cyl(.105, .105, .024, 20, .006), GOLD, 'gold', { rx: H, ao: 0 }); k.add(extrude(starPts(.072, .032), .016, .003), '#fff0b0', 'gold', { z: .016, ao: 0 }); });
  },
  /** 坐着的身子：礼服、白衬衫、红领结，两条胳膊圈着鱼缸，腿垂到脚踏上。原点在椅面 */
  sit(k) {
    const o = { ao: 0 }, SKIN = geoOf('wax') ? '#ee952a' : WAX; // 手和定稿那张脸一个蜡色
    k.at({ rx: -.07 }, () => {
      k.add(lathe([[0, 0], [.19, .0], [.215, .1], [.195, .24], [.205, .44], [.21, .56], [.15, .66], [.07, .69], [0, .69]], 16, 0, { smooth: true }), COAT, 'velvet', { sz: .82, ao: .3 }); k.add(extrude([[-.095, .29], [.095, .29], [.1, .1], [0, -.1], [-.1, .1]], .02, .006), '#fffaf0', 'satin', { y: .35, z: .15, rx: -.06, ao: 0 });
      k.both((q, s) => { q.add(deform(box(.09, .075, .035, 0), (v) => { v.y *= .55 + Math.abs(v.x + .045) * 9; }), TIE, 'satin', { x: s * .055, y: .635, z: .165, ry: s > 0 ? 0 : PI, ao: 0 }); }); k.add(sphere(.022, 7, 5), '#b01c10', 'satin', { y: .635, z: .18, ...o });
    });
    k.both((q, s) => {
      q.add(tube([[s * .2, .58, -.04], [s * .315, .4, .03], [s * .36, .25, .2], [s * .3, .23, .42]], .06, 9, 8), COAT, 'velvet', { ao: .2 }); q.add(sphere(.062, 8, 6), COAT, 'velvet', { x: s * .2, y: .585, z: -.04, ...o }); q.add(cyl(.066, .066, .04, 9, 0), '#fffaf0', 'satin', { x: s * .296, y: .23, z: .435, rx: H, ry: 0, ao: 0 }); q.add(sphere(.062, 9, 7), SKIN, 'gloss', { x: s * .27, y: .23, z: .49, sz: 1.15, ...o });
      q.add(tube([[s * .09, .07, .02], [s * .1, .08, .28], [s * .1, .03, .36], [s * .1, -.16, .37], [s * .1, -.36, .36]], .07, 9, 8), '#3a3140', 'velvet', { ao: .3 }); q.add(deform(soft(.12, .085, .22, .035, 2), (v) => { if (v.z > 0) v.y *= .85; }), INK, 'gloss', { x: s * .1, y: -.385, z: .42, ...o });
    });
  },
  bubble(k) { k.add(sphere(.06, 10, 7), '#d8f4ff', [.08, 0, .25]); k.add(sphere(.016, 6, 4), '#ffffff', 'lit', { x: -.022, y: .026, z: .048, ao: 0 }); },
};
/** 把几块缓存好的几何合成一块（头 + 礼帽、鱼缸的几件），省绘制。原件不动 */
const JOIN = new Map();
function join(key, list) {
  if (JOIN.has(key)) return JOIN.get(key); const o = new THREE.BufferGeometry(), idx = []; let n = 0; for (const [g] of list) { for (const i of g.index.array) idx.push(i + n); n += g.attributes.position.count; }
  for (const a of ['position', 'normal', 'color', 'pbr']) { const A = new Float32Array(n * 3); let j = 0; for (const [g, x = 0, y = 0, z = 0] of list) { const q = g.attributes[a]; for (let i = 0; i < q.count; i++) { A[j++] = q.getX(i) + (a === 'position' ? x : 0); A[j++] = q.getY(i) + (a === 'position' ? y : 0); A[j++] = q.getZ(i) + (a === 'position' ? z : 0); } } o.setAttribute(a, new THREE.BufferAttribute(A, 3)); }
  o.setIndex(idx); o.computeBoundingSphere(); o.userData.shared = true; JOIN.set(key, o); return o;
}
/** GPT 把底板、轮子、毯子做成了一整块，拼装时要一样一样装，按表面拆开：布和胸章是毯子，橡胶是轮子（分四只），剩下的是底板。原件不动。
 *  who(糙度, x, z) 说哪几个三角形归它，[dx, dy, dz] 顺手挪一下 */
function carve(key, id, who, [dx, dy, dz] = [0, 0, 0]) {
  if (JOIN.has(key)) return JOIN.get(key); const g = geoOf(id), P = g.attributes.position, Q = g.attributes.pbr, I = g.index.array, map = new Map(), idx = [], o = new THREE.BufferGeometry();
  for (let t = 0; t < I.length; t += 3) { const a = I[t]; if (who(Q.getX(a), P.getX(a), P.getZ(a))) for (let j = 0; j < 3; j++) { const v = I[t + j]; if (!map.has(v)) map.set(v, map.size); idx.push(map.get(v)); } }
  for (const [n, q] of Object.entries(g.attributes)) { const w = q.itemSize, A = new Float32Array(map.size * w); for (const [v, k] of map) for (let j = 0; j < w; j++) A[k * w + j] = q.getComponent(v, j) + (n === 'position' ? [dx, dy, dz][j] : 0); o.setAttribute(n, new THREE.BufferAttribute(A, w)); }
  o.setIndex(idx); o.computeBoundingSphere(); o.userData.shared = true; JOIN.set(key, o); return o;
}
const CLOTH = (q, x, z) => q > .95 || q < .3 || (q > .9 && z > 0), TYRE = (q) => q > .8 && q < .85;
/** 定稿的四只轮子在哪；底板比初稿厚 .1，椅子跟着垫高；毯子抬到膝盖上、往前挪一点 */
const WHEEL_G = [[.3, .09, .3], [-.29, .09, .3], [.3, .09, -.45], [-.3, .09, -.45]], LIFT = .1, LAP = [0, .2, .1];
const FULL = 1.4; // 一个泡从缸口冒出来到破，几秒
function richRig() {
  const R = RIGS.rich, G = !!geoOf('rig_rich'), root = new THREE.Group(), nodes = { wheels: [] }, parts = {}; root.name = 'rig_rich';
  const mesh = (name, geo, up = root) => { const m = new THREE.Mesh(geo, toyMat); m.name = name; m.castShadow = m.receiveShadow = true; up.add(m); return m; }, own = (n) => cachedGeo('rig_rich_' + n, (k) => { k.ao = .16; RICH[n](k); }), [hx, hy, hz] = PART_AT.wax.head, [, ty] = PART_AT.wax.hat;
  nodes.board = mesh('board', G ? carve('rich_board', 'rig_rich', (q, x, z) => !CLOTH(q, x, z) && !TYRE(q)) : own('board')); (G ? WHEEL_G : R.nodes.wheels).forEach((at, i) => { const w = mesh('wheel', G ? carve('rich_wheel' + i, 'rig_rich', (q, x, z) => TYRE(q) && x * at[0] > 0 && z * at[2] > 0, at.map((v) => -v)) : own('wheel')); w.position.set(...at); nodes.wheels.push(w); });
  const chair = (parts.chair = new THREE.Group()); chair.name = 'chair'; const [cx, cy, cz] = R.parts.chair; chair.position.set(cx, cy + (G ? LIFT : 0), cz); root.add(chair); mesh('base', relicPart('chair', 'body'), chair); const sw = (nodes.swivel = new THREE.Group()); sw.position.set(...PART_AT.chair.seat); chair.add(sw); mesh('seat', relicPart('chair', 'seat'), sw);
  const wax = (parts.wax = new THREE.Group()); wax.name = 'wax'; wax.position.set(...R.parts.wax.slice(0, 3)); sw.add(wax); mesh('body', own('sit'), wax); nodes.head = mesh('head', join('rich_head', [[relicPart('wax', 'head')], [relicPart('wax', 'hat'), 0, ty - hy, 0]]), wax); const big = geoOf('wax') ? .85 : 1; const now = newWax('wax'); nodes.head.scale.setScalar(now ? 1 : big); nodes.head.position.set(hx, now ? .75 : big < 1 ? .98 : .71, hz - .04); /* 新头的原点在下巴上头一点，不在脸中间 */ // 下巴搁在领结上。定稿的头比初稿大一圈，原点在脸中间
  nodes.blanket = mesh('blanket', G ? carve('rich_blanket', 'rig_rich', CLOTH, chair.position.toArray().map((v, i) => LAP[i] - v - PART_AT.chair.seat[i])) : own('blanket'), sw); const fish = (parts.fish = mesh('fish', join('rich_bowl', ['body', 'water', 'fish2', 'fish3'].map((n) => [relicPart('fish', n), ...(PART_AT.fish[n] || [])])), sw)); fish.position.set(...R.parts.fish.slice(0, 3)); fish.scale.setScalar(R.fishS);
  nodes.fish1 = mesh('fish1', relicPart('fish', 'fish1'), fish); nodes.fish1.position.set(...PART_AT.fish.fish1); nodes.bubble = mesh('bubble', own('bubble'), sw); nodes.bubble.visible = false; let was = null, on0 = false, t0 = 0, n = -1;
  const rig = {
    root, parts, nodes, y: 0, spec: { ...R, parts: { ...R.parts, chair: chair.position.toArray() } }, /** 金鱼吐了一个泡的那一下叫（出声用） */ onBubble: null,
    /** 蜡像、鱼缸、毯子在不在椅子上：拼装时一样一样放上去 */
    seated({ wax: w = true, fish: f = true, blanket: b = true } = {}) { wax.visible = w; fish.visible = f; nodes.blanket.visible = b; return rig; },
    /** 椅面转到几弧度，人和鱼缸跟着转；底座不动 */
    spin(a) { sw.rotation.y = a; }, open() {}, draw() {},
    /** 推着走了几米 */
    roll(m) { for (const w of nodes.wheels) w.rotation.x = m / (G ? .09 : .1); },
    /** 每帧。t 秒数；on 停住了（正被人打量）：一动不动，只有椅子自己慢慢偏一点，金鱼不合时宜地吐个泡。没停住：轮子转、身子颠 */
    anim(t, on = true) {
      const p = root.position; if (was) { rig.m = (rig.m || 0) + Math.min(.5, Math.hypot(p.x - was[0], p.z - was[1])); rig.roll(rig.m); } was = [p.x, p.z]; if (on !== on0) { on0 = on; t0 = t; n = -1; }
      const u = t - t0; p.y = rig.y + (on ? 0 : Math.abs(Math.sin(t * 11)) * .012); sw.rotation.y = on ? Math.sin(Math.min(u, 9) * .55) * .16 : sw.rotation.y * .9; nodes.head.rotation.set(on ? 0 : Math.sin(t * 11) * .035, 0, on ? 0 : Math.sin(t * 7) * .03); nodes.fish1.rotation.y = -t * .8;
      const b = nodes.bubble, k = on ? u - .05 : -1, i = Math.floor(k / 2.6), q = (k - i * 2.6) / FULL; b.visible = k >= 0 && q < 1 && fish.visible; if (b.visible) { const [x, y, z] = R.nodes.bubble; b.position.set(x + Math.sin(q * 9) * .03, y + q * .62, z); b.scale.setScalar(q < .92 ? .35 + q * 1.1 : 1.5); if (i !== n) { n = i; rig.onBubble?.(); } }
    },
    dispose() { root.removeFromParent(); root.clear(); },
  }; rig.seated(); return rig;
}
