// 人多派（一条心）和车神用的几样：工头哨子、头带、哨声那一圈白波；路上从车窗探出来的半截伙计，和他们往外扔的拖鞋、面碗、枕头。
// 哨子有定稿（gpt/tool_wear 的 whistle，摆法在 kitGpt.js）；头带、枕头、拖鞋、面碗也有（crew_soft、crew_meal），没有文件时照旧画初稿。
import * as THREE from 'three';
import { box, cyl, lathe, soft, sphere, taper, torus, tube, cachedMesh, cachedGeo } from './kit.js';
import { toyMat } from './materials.js';
import { skinned, suitFace } from './characterCast.js';
import { tuneOf } from './castSkin.js';
import { toyTier } from './toyShader.js';
import { createCharacter } from './characters.js';
import { gpt } from './kitGpt.js';
import { geoOf, into } from './gpt/index.js';
import { fine, moved, tint } from './retint.js';

const PI = Math.PI, INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23a', GREEN = '#2e9d68', DARK = '#1f6f4a';
const part = (key, build, o) => cachedMesh('kc_' + key, build, o);
/** 放一块定稿：换掉图上偏黄偏暗的颜色、磨圆。没有模型返回 false */
const put = (k, id, node, L, tol = 0.003, fit = null) => { const g = geoOf(id, node); return !!g && into(k, null, { geo: fine(tint(fit ? moved(g, fit) : g, L), tol) }); };

/** 工头哨子 0.12×0.1×0.12，原点哨子正中，哨嘴朝 +Z，带一截挂绳。挂 chest */
export const whistleProp = () => part('whistle', (k) => {
  if (gpt(k, 'whistle')) return;
  k.add(cyl(0.05, 0.05, 0.05, 16, 0.008), GOLD, 'brass', { rz: PI / 2 }); k.add(taper(0.046, 0.04, 0.07, 0.044, 0.06, 0.006), GOLD, 'brass', { y: 0.026, z: 0.055 }); k.add(box(0.03, 0.012, 0.02, 0), INK, 'satin', { y: 0.05, z: 0.028, ao: 0 });
  k.add(torus(0.02, 0.006, 5, 10), GOLD, 'brass', { y: 0.03, z: -0.056, ry: PI / 2 }); k.both((q, s) => q.add(tube([[0.01 * s, 0.04, -0.056], [0.08 * s, 0.13, -0.07], [0.13 * s, 0.26, -0.12]], 0.009, 7, 5), RED, 'fabric'));
}, { cast: false });
/** 绿头带 0.66×0.13×0.66：一圈宽布条，左边白点，脑后打个结、两条飘带。原点在带子正中，挂 head；谁的头多大、戴多高看 BAND */
export const headBand = () => part('band', (k) => {
  if (put(k, 'crew_soft', 'band', [['#4b7c30', GREEN, 'fabric'], ['#f4cc96', CREAM, 'fabric']], Infinity, (v) => { v.y = v.y > -0.08 ? v.y * 0.7 + 0.018 : v.y + 0.042; })) return; // 只重算法线：带子一鼓就把白点吞了。定稿的带子宽，原样戴上会压住眼睛：收窄三成、往上提一点
  k.add(lathe([[0.3, -0.064], [0.321, -0.06], [0.33, 0], [0.321, 0.06], [0.3, 0.064]], 26, 0), GREEN, 'fabric', { ao: 0 }); k.add(sphere(0.048, 8, 6), DARK, 'fabric', { z: -0.335 });
  k.both((q, s) => q.add(taper(0.07, 0.2, 0.016, 0.045, 0.014, 0.004), GREEN, 'fabric', { x: 0.06 * s, y: -0.08, z: -0.365, rx: 0.35, rz: 0.4 * s })); for (let i = -2; i <= 2; i++) k.add(cyl(0.02, 0.02, 0.012, 8, 0), CREAM, 'fabric', { x: Math.sin(i * 0.4) * 0.327, z: Math.cos(i * 0.4) * 0.327, rx: PI / 2, ry: i * 0.4, ao: 0 });
}, { cast: false });
/** 头带戴在头骨上面多高、三个方向放大多少：正好盖住各人自己那条红的；小浣熊的压在礼帽檐底下 */
export const BAND = { rabbit: [0.415, 1, 1, 1], bear: [0.415, 1, 1.05, 0.93], raccoon: [0.41, 0.99, 0.72, 1], hacker: [0.41, 1.02, 1, 1.05] };

/** 哨声：贴地的三道白圈，单位半径 1，放大就是传多远。一次绘制，不投影子；透明度由插件写 material.opacity */
export function waveRing() {
  const pos = [], idx = [], N = 56; for (const [a, b] of [[0.955, 1], [0.84, 0.865], [0.735, 0.75]]) { const v = pos.length / 3; for (let i = 0; i <= N; i++) { const t = (i / N) * PI * 2, c = Math.cos(t), s = Math.sin(t); pos.push(c * a, 0, s * a, c * b, 0, s * b); if (i < N) { const p = v + i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = false; m.userData.solo = true; m.name = 'whistlewave'; return m;
}

// ---------------------------------------------------------------- 路上
const glasses = new WeakMap(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), CUT = 0.6;
/** 半截身子：现成的人物摆好姿势，把蒙皮算死，腰以下的面不要，剩一张硬网格。原点在腰，面朝 +Z；一个 4～6 千面，透明镜片另画 */
function bake(kind, pose) {
  const c = createCharacter({ kind, seed: 2 }); for (let i = 0; i < 24; i++) c.animate(0.08, { pose }); c.root.updateMatrixWorld(true); const m = c.mesh, G = m.geometry, P = G.attributes.position, N = G.attributes.normal, inv = c.root.matrixWorld.clone().invert().multiply(m.matrixWorld);
  const from = G.drawRange.start, n = Math.min(G.index.count - from, G.drawRange.count), map = new Map(), pos = [], nor = [], col = [], pbr = [], idx = [], uv = [], U = G.attributes.uv, C = G.attributes.color, Q = G.attributes.pbr;
  const at = (i, out, off = 0) => { out.fromBufferAttribute(P, i); if (off) out.addScaledVector(_n, off); return m.applyBoneTransform(i, out).applyMatrix4(inv); };
  const put = (i) => { let j = map.get(i); if (j !== undefined) return j; j = map.size; map.set(i, j); if (U) uv.push(U.getX(i), U.getY(i)); _n.fromBufferAttribute(N, i); at(i, _v); at(i, _w, 0.01); _w.sub(_v).normalize(); pos.push(_v.x, _v.y - CUT, _v.z); nor.push(_w.x, _w.y, _w.z); col.push(C.getX(i), C.getY(i), C.getZ(i)); pbr.push(Q.getX(i), Q.getY(i), Q.getZ(i)); return j; };
  for (let t = from; t < from + n; t += 3) { const a = G.index.getX(t), b = G.index.getX(t + 1), d = G.index.getX(t + 2); if (Math.max(at(a, _v).y, at(b, _v).y, at(d, _v).y) > CUT) idx.push(put(a), put(b), put(d)); }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['pbr', pbr]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); if (U) { g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.userData.mat = m.material; }
  g.setIndex(idx); g.computeBoundingSphere();
  // 只在摆好姿势时取一次镜片的变换，和上身一样把原点降到腰间。
  if (c.lens) { const lens = c.lens.clone(); c.lens.matrixWorld.decompose(lens.position, lens.quaternion, lens.scale); lens.position.y -= CUT; glasses.set(g, lens); }
  m.skeleton.dispose(); return g;
}
const POSE = { throw: { L: [0.75, 0.55, 1.5, 0], R: [2.75, 0.35, 0.55, 0], lean: 0.05 }, drive: { L: [2.2, 0.75, 1.5, 0], R: [1.0, 0.1, 0.8, 0], lean: 0 } };
/** 从车窗探出来的半截伙计。kind 照 createCharacter；how：throw 举着手要扔 · drive 车神，胳膊肘搭在窗沿上比划 */
export function bust(kind, how = 'throw') {
  const arm = how === 'throw' && skinned(kind) && tuneOf(kind).toss;
  const geo = cachedGeo(`kc_bust_${kind}_${how}_${toyTier.lod}_${+!!suitFace(kind)}_${+skinned(kind)}`, () => bake(kind, arm ? { ...POSE[how], L: arm } : POSE[how])), m = new THREE.Mesh(geo, geo.userData.mat || toyMat);
  const lens = glasses.get(geo); if (lens) m.add(lens.clone());
  m.castShadow = false; m.receiveShadow = true; m.name = 'bust'; return m;
}

/** 人字拖 0.16×0.1×0.38 */
export const slipper = () => part('slipper', (k) => { if (put(k, 'crew_meal', 'slipper', [['#ee606d', '#ff8fa3', 'rubber'], ['#fcd79c', CREAM, 'fabric']])) return; k.add(soft(0.16, 0.045, 0.38, 0.022), '#ff8fa3', 'rubber', { y: 0.022 }); k.add(box(0.13, 0.01, 0.33, 0), CREAM, 'fabric', { y: 0.048, ao: 0 }); k.both((q, s) => q.add(tube([[0, 0.05, 0.13], [0.05 * s, 0.1, 0.06], [0.075 * s, 0.04, -0.04]], 0.016, 7, 6), RED, 'rubber')); }, { cast: false });
/** 一碗面 0.36×0.26×0.36：青花碗、面条耷拉在碗边、一双筷子 */
export const noodles = () => part('noodles', (k) => {
  if (put(k, 'crew_meal', 'noodles', [['#f4cea2', '#f4efe2', 'gloss'], ['#3548b7', '#2f5fa8', 'gloss']], 0.004)) return;
  k.add(lathe([[0, 0], [0.08, 0], [0.09, 0.02], [0.18, 0.15], [0.165, 0.15], [0.07, 0.03], [0, 0.03]], 18, 0.004), '#f4efe2', 'gloss'); k.add(torus(0.17, 0.012, 5, 20), '#2f5fa8', 'gloss', { y: 0.145, rx: PI / 2 }); k.add(sphere(0.15, 12, 6), '#ffd27a', 'satin', { y: 0.13, sy: 0.4 });
  for (let i = 0; i < 4; i++) { const a = i * 1.7; k.add(tube([[Math.cos(a) * 0.1, 0.18, Math.sin(a) * 0.1], [Math.cos(a) * 0.19, 0.17, Math.sin(a) * 0.19], [Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2]], 0.014, 7, 5), '#ffd27a', 'satin'); } k.both((q, s) => q.add(cyl(0.008, 0.012, 0.34, 6, 0), '#a8562e', 'wood', { x: 0.03 * s, y: 0.24, z: 0.05, rx: 0.5, rz: 0.25 * s }));
}, { cast: false });
/** 花枕头 0.5×0.18×0.36，四个角扎着 */
export const pillow = () => part('pillow', (k) => { if (put(k, 'crew_soft', 'pillow', [['#649abb', '#8fc7e8', 'fabric'], ['#f4d09f', CREAM, 'fabric']])) return; k.add(soft(0.46, 0.17, 0.32, 0.08), '#8fc7e8', 'fabric', { y: 0.09 }); for (const x of [-0.12, 0.02, 0.15]) k.add(box(0.045, 0.176, 0.326, 0), CREAM, 'fabric', { x, y: 0.09, ao: 0 }); for (const x of [-0.24, 0.24]) for (const z of [-0.165, 0.165]) k.add(sphere(0.028, 6, 5), '#5a9cc4', 'fabric', { x, y: 0.09, z }); }, { cast: false });
