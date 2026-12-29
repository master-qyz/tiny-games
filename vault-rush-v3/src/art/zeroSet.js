// 第七章的布景和家伙：泡沫池、大红踏板、金砖、六锁门、钥匙板、排队栏杆、玻璃挡板、八米宽的猫头大门；吊闸、配重块、压板、双开关、椅子、底板车、平板拖车、竹吊臂。
// 约定：单位米，原点在地面正中（门和栏杆贴着那条线），正面朝 +Z。每个函数返回 { root, … }，会动的那几样各有一个 set / open / press（0–1），挂点是 Object3D（跟着模型走）。
// 大件都有 GPT 定稿的位子：model('zero_…') 取得到就用定稿，取不到用这里的初稿；节点名、挂点名两边一样，换了不用改别处。
// 全用 toyMat，进场自动合批，摆多少件都是一次绘制；要自己发光的才单独一份材质（记得 dispose）。
import * as THREE from 'three';
import { Kit, arcPts, box, cachedGeo, cachedMesh, cyl, deform, extrude, hexa, lathe, ring, rrect, sphere, taper, torus, tube, quad } from './kit.js';
import { fitText, textTex, toyMat } from './materials.js';
import { geoOf, into, model, whole } from './gpt/index.js';
import { makeRng } from '../core/util.js';
import { PROP_FIT } from '../data/tune/models.js';
import { L } from '../i18n.js';

const PI = Math.PI, H = PI / 2, STEEL = '#3a3634', STEEL2 = '#6e6a66', DARK = '#241d1b', GOLD = '#e0a23a', BRASS = '#d9973a', RED = '#d2362a', CREAM = '#fbf1dc', FOAM = '#fffaf0', HOLLOW = '#d3e6ee', YELLOW = '#ffc23d', BAMBOO = '#d8b25a', WOOD = '#b97a45', WOOD2 = '#8f5a34';
/** 六把钥匙、六只锁各一个颜色，次序和锁孔一致 */
export const KEY_COLORS = ['#e8503a', '#ffb02a', '#ff7fa8', '#3aa888', '#5a8ad8', '#e0a23a'];
/** 尺寸：碰撞、挂点、别人摆位都照它 */
export const ZERO = { pool: [7, 8, 0.35], deck: 0.4, plate: 0.95, door: [4, 2.6], board: [2.2, 2.2], block: 0.85, bigcat: [8, 3.4], dolly: 1.15, bed: [2.4, 5.2, 0.55] };
const D = ZERO;

const group = (name) => { const g = new THREE.Group(); g.name = name; return g; };
const mesh = (key, fn, at = null) => { const m = cachedMesh('zero:' + key, fn); if (at) m.position.set(...at); return m; };
const spot = (up, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); up.add(o); return o; };
/** 有定稿就用定稿：投影开好 */
const gpt = (id) => { const m = model(id); if (m) m.root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return m; };
/** 定稿里会转的零件，轴不一定正好在它自己的中心上：把轴挪过去（at 是在它盒子里的位置，0–1），返回真正该转的那一层 */
const axle = (node, at = [0.5, 0.5, 0.5]) => { const b = new THREE.Box3(); node.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox); } }); const c = new THREE.Vector3(...at).multiply(b.getSize(new THREE.Vector3())).add(b.min), g = group(node.name + ':axle'); g.position.copy(node.position).add(c); node.parent.add(g); g.add(node); node.position.copy(c).negate(); return g; };
/** 不动的小件：整件是一块网格（装不出来就是 null，用初稿） */
const still = (g) => { if (!g) return null; const m = new THREE.Mesh(g, toyMat); m.castShadow = m.receiveShadow = true; return m; };
/** 压板和踏板的定稿：r 米大，只压得动上面那块 */
const pad = (id, r) => { const m = gpt(id); if (!m) return null; const top = m.nodes.top; m.root.scale.set(r / D.plate, 1, r / D.plate); const press = (u) => { top.position.y = 0.08 - u * 0.1; }; press(0); return { root: m.root, press, r, top }; };
const lerp = (a, b, t) => a + (b - a) * t;
/** 一圈黄黑斜条：沿 x 摆在前面那一面 */
const hazard = (k, w, h, z, y, n) => { for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n, a = w / n / 2, s = h * 0.42; k.add(hexa([[x - a, y - h / 2, z], [x, y - h / 2, z], [x - a + s, y + h / 2, z], [x + s, y + h / 2, z], [x - a, y - h / 2, z + 0.012], [x, y - h / 2, z + 0.012], [x - a + s, y + h / 2, z + 0.012], [x + s, y + h / 2, z + 0.012]], 0), DARK, 'rubber', { ao: 0 }); } };

// ---------------------------------------------------------------- 字
/** 一块写着字的牌：w×h 米，正面朝 +Z，中心在原点 */
export function words(text, w, h, { color = CREAM, ink = DARK, frame = BRASS } = {}) {
  const g = group('zero:words'); g.add(mesh(`board${w}x${h}${color}`, (k) => { k.add(box(w, h, 0.05, 0.016), frame, 'satin', {}); k.add(box(w - 0.05, h - 0.05, 0.06, 0.012), color, 'satin', { z: 0.002 }); }));
  const lines = String(text).split('\n'), W = 512, T = Math.round((W * h) / w), t = textTex(W, T, (c, a, b) => lines.forEach((s, i) => fitText(c, s, a / 2, (b * (i + 0.5)) / lines.length + b * 0.03, a * 0.9, (b / lines.length) * 0.72, { color: ink }))), m = new THREE.Mesh(quad(w - 0.06, h - 0.06), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.z = 0.034; g.add(m); return g;
}
/** 金猫、纸箱猫脖子上那块“非卖品”木牌 */
export const notForSale = () => words(L('非卖品', 'NOT FOR SALE'), 0.72, 0.3, { color: '#c8302a', ink: '#fff3d6', frame: WOOD2 });

// ---------------------------------------------------------------- 一关：泡沫池、踏板、金砖
/** 高低不平的一整片泡沫。坑里发蓝 */
const foamGeo = () => { const R = makeRng(71), W = D.pool[0] - 0.3, Z = D.pool[1] - 0.3, B = Array.from({ length: 34 }, () => [(R() - 0.5) * W, (R() - 0.5) * Z, 0.45 + R() * 0.75, 0.1 + R() * 0.2]); const up = (x, z) => { let y = 0; for (const [a, b, r, h] of B) { const q = ((x - a) ** 2 + (z - b) ** 2) / (r * r); if (q < 1) y = Math.max(y, h * (1 - q) ** 0.6); } return y * Math.min(1, (W / 2 - Math.abs(x)) * 3 + 0.25, (Z / 2 - Math.abs(z)) * 3 + 0.25); };
  return (k) => { const g = new THREE.PlaneGeometry(W, Z, 21, 24); g.rotateX(-H); k.add(deform(g, (v) => { v.y = up(v.x, v.z); }), (x, y) => (y < 0.06 ? HOLLOW : FOAM), 'satin', { ao: 0 }); }; };
export function foamPoolDraft() {
  const root = group('zero:pool'), [w, d, h] = D.pool; root.add(mesh('pool', (k) => {
    for (const [x, z, a, b] of [[0, -d / 2, w + 0.2, 0.2], [0, d / 2, w + 0.2, 0.2], [-w / 2, 0, 0.2, d - 0.2], [w / 2, 0, 0.2, d - 0.2]]) k.add(box(a, h, b, 0.06), YELLOW, 'paint', { x, y: h / 2, z });
    for (const s of [0, 1, 2, 3]) { const along = s % 2 ? d : w, off = (s % 2 ? w : d) / 2 + 0.1; k.at({ ry: s * H }, () => hazard(k, along - 0.3, h * 0.7, off, h * 0.5, 10)); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.at({ x: x * (w / 2 - 0.02), z: z * (d / 2 - 0.02), ry: Math.atan2(-x, -z) }, () => { k.add(cyl(0.1, 0.08, 0.34, 10), RED, 'paint', { y: h + 0.16 }); k.add(cyl(0.05, 0.11, 0.2, 10), RED, 'paint', { y: h + 0.32, z: 0.08, rx: 1.15 }); });
  })); const foam = mesh('foam', foamGeo(), [0, 0.3, 0]); root.add(foam);
  const duck = mesh('duck', (k) => { k.add(sphere(0.17, 10, 7), YELLOW, 'rubber', { sy: 0.8, sz: 1.2, y: 0.1 }); k.add(sphere(0.11, 9, 7), YELLOW, 'rubber', { y: 0.28, z: 0.1 }); k.add(taper(0.09, 0.03, 0.09, 0.07, 0.06, 0.01), '#ff8a2a', 'rubber', { y: 0.27, z: 0.22 }); for (const s of [-1, 1]) k.add(sphere(0.018, 5, 4), DARK, 'gloss', { x: s * 0.05, y: 0.32, z: 0.19 }); }, [1.2, 0.4, 2.1]); root.add(duck);
  return { root, foam, duck, nozzles: [spot(root, -w / 2 + 0.2, 0.6, -d / 2 + 0.2), spot(root, w / 2 - 0.2, 0.6, -d / 2 + 0.2), spot(root, -w / 2 + 0.2, 0.6, d / 2 - 0.2), spot(root, w / 2 - 0.2, 0.6, d / 2 - 0.2)] };
}
/** 泡沫池。foam 起伏、duck 漂着，都由 bob(t) 管；nozzles 四只喷头 */
export function foamPool() {
  const m = gpt('zero_pool'), [w, d] = D.pool, o = m ? { root: m.root, foam: m.nodes.foam, duck: null, nozzles: Object.values(m.sockets) } : foamPoolDraft(), y0 = o.foam.position.y; if (m?.nodes.bridge) m.nodes.bridge.visible = false; // 定稿里那段折桥朝向不对，桥用 foamBridge
  if (m && geoOf('zero_bridge')) { // 泡沫池的鸭子连着池沿，恰好在新桥正中。只挪副本上的鸭子，泡沫最高处也留在桥板下。
    const { body } = m.nodes, { duck, foam } = PROP_FIT.pool; body.geometry = cachedGeo('zero:sideDuck', () => deform(body.geometry.clone(), (v) => { if (Math.abs(v.x) < w / 4 && Math.abs(v.z) < d / 4) { v.z += duck.z; v.y += duck.y; } }, false)); o.foam.scale.y = foam;
  }
  o.w = w; o.d = d; o.bob = (t) => { o.foam.position.y = y0 + Math.sin(t * 1.3) * 0.02; if (o.duck) { o.duck.position.set(1.2 + Math.sin(t * 0.31) * 0.7, 0.42 + Math.sin(t * 1.9) * 0.03, 2.1 + Math.cos(t * 0.23) * 0.8); o.duck.rotation.set(Math.sin(t * 1.6) * 0.1, t * 0.2, Math.sin(t * 2.1) * 0.12); } }; return o;
}
/** 折叠桥：从踏板那头一节一节伸过来，跨过 len 米。原点在踏板那一头，朝 −X 伸。set(0–1) */
export function foamBridge(len = D.pool[0], n = 5) {
  const root = group('zero:bridge'), one = len / n, span = geoOf('zero_bridge'), parts = Array.from({ length: n }, (_, i) => { const m = span ? still(span) : mesh('span' + one.toFixed(2), (k) => { k.add(box(one + 0.12, 0.08, 1.9, 0.02), '#c9803e', 'wood', {}); for (let j = 0; j < 4; j++) k.add(box(0.06, 0.03, 1.84, 0.008), WOOD2, 'wood', { x: -one / 2 + ((j + 0.5) * one) / 4, y: 0.045 }); for (const s of [-1, 1]) { k.add(box(one + 0.12, 0.13, 0.09, 0.02), RED, 'paint', { z: s * 0.95, y: 0.03 }); k.add(cyl(0.035, 0.035, 0.34, 7), STEEL2, 'metal', { x: one * 0.36, y: -0.2, z: s * 0.8 }); } }); if (span) m.scale.x = (one + 0.12) / 1.58; root.add(m); return m; });
  /* 没伸出来的时候一摞叠在踏板边上；伸的时候最远那节领头，一节一节留下来 */
  const set = (u) => parts.forEach((m, i) => { const out = Math.min(i + 0.5, 0.5 + u * (n - 1)); m.position.set(-out * one, D.deck - (n - 1 - i) * 0.004, 0); m.visible = i === 0 || u > 0.002; }); set(0); return { root, set, len, w: 1.9 };
}
/** 大红踏板：踩下去、砸下去都算。press(0–1) */
export function footPlate(r = D.plate) {
  const m = pad('zero_foot', r); if (m) return m;
  const root = group('zero:plate'), top = group('top'); root.add(mesh('plateBase', (k) => { k.add(cyl(r + 0.22, r + 0.16, 0.1, 28, 0.03), STEEL, 'metal', { y: 0.05 }); k.add(ring(r + 0.17, r + 0.05, 0.05, 28), YELLOW, 'paint', { y: 0.11 }); }), top); top.add(mesh('plateTop', (k) => { k.add(cyl(r, r - 0.03, 0.16, 28, 0.04), RED, 'paint', { y: 0.08 }); k.add(ring(r * 0.72, r * 0.6, 0.03, 26), '#ff8a6a', 'paint', { y: 0.165 }); k.add(extrude(rrect(0.16, 0.5, 0.05), 0.02, 0), CREAM, 'paint', { rx: -H, y: 0.17, z: -0.05 }); k.add(extrude([[-0.26, 0.05], [0.26, 0.05], [0, -0.3]], 0.02, 0), CREAM, 'paint', { rx: -H, y: 0.171, z: 0.1, ry: 0 }); }));
  const press = (u) => { top.position.y = 0.08 - u * 0.1; }; press(0); return { root, press, r, top };
}
const brickGeo = (k, o = {}, mark = true) => { k.add(taper(0.52, 0.2, 0.27, 0.42, 0.19, 0.03), GOLD, 'gold', o); if (mark) k.at(o, () => k.add(box(0.2, 0.012, 0.09, 0), '#b8781e', 'gold', { y: 0.1 })); };
/** 一块拿得动、扔得出的大金砖 */
export const goldBrick = () => { const m = still(geoOf('zero_brick')); if (!m) return mesh('brick', (k) => brickGeo(k)); m.userData.grip = PROP_FIT.grip; return m; };
/** 金砖堆：随便拿，拿不完 */
export const brickPile = () => still(whole('zero_bricks')) || mesh('bricks', (k) => { const R = makeRng(9); k.add(box(1.5, 0.12, 0.95, 0.02), WOOD, 'wood', { y: 0.06 }); for (let y = 0; y < 4; y++) for (let i = 0; i < 4 - (y > 1 ? y - 1 : 0); i++) for (let j = 0; j < (y > 2 ? 2 : 3); j++) if (y > 1 || j !== 1 || i === 0 || i === 3) /* 埋在里头的几块看不见，不摆 */ brickGeo(k, { x: (y % 2 ? j - 1 : i - 1.5 + (y > 1 ? 0.5 * (y - 1) : 0)) * (y % 2 ? 0.46 : 0.34) + (R() - 0.5) * 0.03, y: 0.22 + y * 0.2, z: (y % 2 ? i - 1.5 + 0.5 * Math.max(0, y - 1) : j - 1) * (y % 2 ? 0.22 : 0.29), ry: (y % 2 ? 0 : H) + (R() - 0.5) * 0.12, s: 0.82 }, y === 3); });
/** 身上挂的一身泡泡 */
export const suds = () => mesh('suds', (k) => { const R = makeRng(4); for (let i = 0; i < 26; i++) { const a = R() * 6.28, y = R() * 0.75, r = 0.26 - Math.abs(y - 0.35) * 0.1; k.add(sphere(0.05 + R() * 0.07, 7, 5), i % 4 ? FOAM : HOLLOW, 'gloss', { x: Math.cos(a) * r, y: y - 0.3, z: Math.sin(a) * r, ao: 0 }); } });

// ---------------------------------------------------------------- 二关：六锁门、钥匙板
const circle = (r, n = 14) => arcPts(0, 0, r, 0, PI * 2 * (1 - 1 / n), n - 1), heart = (s) => Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * PI * 2; return [Math.sin(t) ** 3 * s, (Math.cos(t) * 0.8125 - Math.cos(2 * t) * 0.3125 - Math.cos(3 * t) * 0.125 - Math.cos(4 * t) * 0.0625 + 0.1) * s]; }), moon = (r) => [...arcPts(0, 0, r, 0.7, PI * 2 - 0.7, 12), ...arcPts(r * 0.52, 0, r * 0.68, PI * 2 - 1.15, 1.15, 8)];
/** 六只锁各是什么形状：圆、方、心、猫爪、月亮、大圆环。钥匙柄和它一样，别挂错 */
const SHAPE = [(k, s, c, o) => k.add(extrude(circle(s), 0.06, 0.015), c, 'paint', o), (k, s, c, o) => k.add(extrude(rrect(s * 1.8, s * 1.8, s * 0.3, 2), 0.06, 0.015), c, 'paint', o), (k, s, c, o) => k.add(extrude(heart(s * 1.15), 0.06, 0.015), c, 'paint', o),
  (k, s, c, o) => k.at(o, () => { k.add(cyl(s * 0.62, s * 0.62, 0.06, 12), c, 'paint', { rx: H, y: -s * 0.3, sx: 1.1 }); for (let i = 0; i < 4; i++) { const a = 0.62 + i * 0.62; k.add(cyl(s * 0.27, s * 0.27, 0.06, 8), c, 'paint', { rx: H, x: Math.cos(a) * s * 0.88, y: Math.sin(a) * s * 0.88 - s * 0.1 }); } }), (k, s, c, o) => k.add(extrude(moon(s * 1.1), 0.06, 0.012), c, 'paint', o), (k, s, c, o) => k.add(ring(s * 1.2, s * 0.72, 0.07, 18), c, 'gold', { ...o, rx: H })];
const HOLES = [[-1.55, 1.65], [-0.95, 0.85], [-0.45, 1.65], [0.45, 0.85], [0.95, 1.65], [1.55, 0.85]];
export function sixLockDraft() {
  const root = group('zero:sixlock'), [w, h] = D.door, L1 = group('doorL'), R1 = group('doorR'); root.add(mesh('lockframe', (k) => { k.both((q, s) => { q.add(box(0.26, h + 0.1, 0.62, 0.05), GOLD, 'gold', { x: s * (w / 2 + 0.05), y: h / 2 }); q.add(box(0.42, 0.42, 0.7, 0.07), GOLD, 'gold', { x: s * (w / 2 + 0.02), y: h - 0.02 }); q.add(extrude([[-0.2, 0], [0.2, 0], [0.05 * s, 0.34]], 0.2, 0.03), GOLD, 'gold', { x: s * 0.42, y: h + 0.02 }); }); k.add(box(w + 0.3, 0.26, 0.6, 0.05), GOLD, 'gold', { y: h - 0.02 }); }), L1, R1); L1.position.set(-w / 2, 1.2, 0); R1.position.set(w / 2, 1.2, 0);
  const leaf = (s) => (k) => { const x = (s * w) / 4; k.add(box(w / 2 - 0.05, h - 0.18, 0.24, 0.05), STEEL, 'metal', { x, y: 0.02 }); for (const y of [0.42, -0.38]) k.add(box(w / 2 - 0.34, 0.66, 0.28, 0.06), '#4a4542', 'metal', { x, y }); k.add(box(w / 2 - 0.14, 0.2, 0.27, 0.02), '#a8a29a', 'brushed', { x, y: -1.02 }); for (let i = 0; i < 5; i++) k.add(sphere(0.035, 6, 4), BRASS, 'brass', { x: x + (i - 2) * 0.36, y: 1.02, z: 0.13 }); HOLES.forEach(([hx, hy], i) => { if (Math.sign(hx) === -s) { k.add(cyl(0.27, 0.25, 0.07, 18, 0.02), BRASS, 'brass', { x: hx + (s * w) / 2, y: hy - 1.2, z: 0.17, rx: H }); SHAPE[i](k, 0.15, KEY_COLORS[i], { x: hx + (s * w) / 2, y: hy - 1.2, z: 0.21 }); k.add(cyl(0.035, 0.035, 0.03, 8), DARK, 'matte', { x: hx + (s * w) / 2, y: hy - 1.18, z: 0.25, rx: H }); k.add(taper(0.05, 0.1, 0.03, 0.03, 0.03, 0), DARK, 'matte', { x: hx + (s * w) / 2, y: hy - 1.25, z: 0.25 }); } }); };
  L1.add(mesh('lockL', leaf(1))); R1.add(mesh('lockR', leaf(-1))); return { root, L: L1, R: R1, holes: HOLES.map(([x, y]) => (x < 0 ? spot(L1, x + w / 2, y - 1.2, 0.28) : spot(R1, x - w / 2, y - 1.2, 0.28))) };
}
/** 六把锁的双扇门。holes 六个锁孔（跟着门扇转）；open(0–1) 往 −Z 开 */
export function sixLock() { const m = gpt('zero_sixlock'), o = m ? { root: m.root, L: m.nodes.doorL, R: m.nodes.doorR, holes: [1, 2, 3, 4, 5, 6].map((i) => m.sockets['hole' + i]) } : sixLockDraft(); if (m) o.holes = o.holes.map((q, i) => { const up = i < 3 ? o.L : o.R, p = q.position.clone(); if (q.parent !== up) p.sub(up.position); return spot(up, p.x, p.y, p.z); }); o.open = (u) => { o.L.rotation.y = u * 1.5; o.R.rotation.y = -u * 1.5; }; return o; }
/** 一尺长的大钥匙，横着拿：柄在 −X 那头，牙在 +X */
export const bigKey = (i = 0) => mesh('key' + i, (k) => { const c = KEY_COLORS[i]; if (into(k, 'zero_keys', { node: 'key', x: -0.36, y: 0.04, rx: PI, rz: H, s: 1.25 })) return void SHAPE[i](k, 0.13, c, { x: -0.13 }); SHAPE[i](k, 0.13, c, { x: -0.24 }); k.add(torus(0.17, 0.022, 6, 16), BRASS, 'brass', { x: -0.24 }); k.add(cyl(0.034, 0.034, 0.44, 9), BRASS, 'brass', { x: 0.08, rz: H }); k.add(cyl(0.05, 0.05, 0.05, 9), BRASS, 'brass', { x: -0.06, rz: H }); for (const [x, h] of [[0.17, 0.12], [0.26, 0.16]]) k.add(taper(0.06, h, 0.05, 0.03, 0.04, 0.008), BRASS, 'brass', { x, y: -h / 2 - 0.02, rx: PI }); });
/** 钥匙板：pegs 六只钩（世界里就是钥匙挂的地方） */
export function keyBoard() {
  const P = [[-0.7, 1.62], [0, 1.62], [0.7, 1.62], [-0.7, 0.9], [0, 0.9], [0.7, 0.9]], m = gpt('zero_keys'); if (m) { if (m.nodes.key) m.nodes.key.visible = false; return { root: m.root, pegs: P.map((_, i) => m.sockets['peg' + (i + 1)]) }; }
  const root = group('zero:keyboard'); root.add(mesh('keyboard', (k) => { k.add(box(2.1, 1.7, 0.08, 0.02), '#e0a95e', 'wood', { y: 1.24, z: -0.06 }); for (const y of [0.4, 2.08]) k.add(box(2.2, 0.12, 0.13, 0.03), WOOD2, 'wood', { y, z: -0.05 }); k.both((q, s) => { q.add(box(0.12, 1.8, 0.13, 0.03), WOOD2, 'wood', { x: s * 1.04, y: 1.24, z: -0.05 }); q.add(box(0.12, 0.5, 0.3, 0.03), WOOD2, 'wood', { x: s * 0.8, y: 0.2, z: -0.03 }); }); k.add(box(2.34, 0.07, 0.34, 0.02), RED, 'paint', { y: 2.17, z: -0.02, rx: 0.2 }); P.forEach(([x, y], i) => { SHAPE[i](k, 0.2, KEY_COLORS[i], { x, y: y - 0.02, z: -0.03 }); k.add(tube([[x, y + 0.05, -0.02], [x, y + 0.03, 0.1], [x, y + 0.1, 0.15]], 0.02, 7, 5), BRASS, 'brass'); }); }));
  return { root, pegs: P.map(([x, y]) => spot(root, x, y, 0.12)) };
}

// ---------------------------------------------------------------- 三关：排队栏杆、玻璃挡板
/** 一段绒绳栏杆：沿 x 从 −len/2 到 len/2 */
export function queueRail(len) {
  const n = Math.max(1, Math.round(len / 2.2)), s = len / n; if (geoOf('zero_rail', 'post')) return mesh('railG' + len.toFixed(2), (k) => { for (let i = 0; i <= n; i++) { const x = -len / 2 + i * s; into(k, 'zero_rail', { node: 'post', x: x + PROP_FIT.post.dx, sx: PROP_FIT.post.sx }); if (i < n) into(k, 'zero_rail', { x: x + s / 2, sx: s / 2.2 }); } }); // 定稿：柱子一根根摆（图上的底座扁一点、偏一点，摆正），绳子按跨度拉
  return mesh('rail' + len.toFixed(2), (k) => { for (let i = 0; i <= n; i++) { const x = -len / 2 + i * s; k.add(cyl(0.19, 0.16, 0.05, 14), BRASS, 'brass', { x, y: 0.025 }); k.add(cyl(0.035, 0.035, 0.92, 8), BRASS, 'brass', { x, y: 0.5 }); k.add(sphere(0.07, 8, 6), BRASS, 'brass', { x, y: 1 }); if (i < n) for (const [y, dip] of [[0.88, 0.17], [0.56, 0.13]]) k.add(tube([[x, y, 0], [x + s * 0.25, y - dip * 0.75, 0], [x + s * 0.5, y - dip, 0], [x + s * 0.75, y - dip * 0.75, 0], [x + s, y, 0]], 0.04, 8, 5), RED, 'velvet', { ao: 0 }); } });
}
/** 夹在栏杆中间的一块玻璃挡板，w 米宽。crack(0–1) 裂纹；shatter() 碎了只剩底座 */
export function glassPane(w = 1.8) {
  const root = group('zero:pane'), glass = new THREE.Mesh(cachedGeo('zero:glass' + w, () => box(w - 0.12, 1.05, 0.05, 0.012)), new THREE.MeshStandardMaterial({ color: '#bfe6ee', transparent: true, opacity: 0.38, roughness: 0.08, metalness: 0.1, depthWrite: false })); glass.position.y = 0.62; glass.userData.solo = true;
  root.add(mesh('paneframe' + w, (k) => { k.add(box(w, 0.12, 0.26, 0.03), BRASS, 'brass', { y: 0.06 }); k.both((q, s) => q.add(box(0.08, 1.2, 0.12, 0.025), BRASS, 'brass', { x: s * (w / 2 - 0.02), y: 0.6 })); }), glass); const cat = mesh('panemark', (k) => { k.add(extrude(circle(0.2), 0.012, 0), CREAM, 'paint', { ao: 0 }); for (const s of [-1, 1]) k.add(extrude([[-0.08, 0], [0.08, 0], [0.02 * s, 0.16]], 0.012, 0), CREAM, 'paint', { x: s * 0.12, y: 0.13, ao: 0 }); }, [0, 0.68, 0.035]); root.add(cat);
  return { root, glass, shatter() { glass.visible = cat.visible = false; }, dispose() { glass.material.dispose(); } };
}
/** 立在拐角的牌子：请耐心等候 */
const WAIT = PROP_FIT.sign;
export function waitSign() { const m = gpt('zero_wait'), g = group('zero:wait'), w = words(L('请耐心等候', 'PLEASE WAIT\nYOUR TURN'), m ? WAIT.w : 1.3, m ? WAIT.h : 0.6); if (m) { const t = w.children[1]; t.position.set(0, 0, WAIT.lift); m.sockets.text.add(t); return m.root; } /* 定稿只要字，不要板 */ w.position.y = 1.35; g.add(w, mesh('signleg', (k) => { k.add(cyl(0.24, 0.2, 0.06, 14), BRASS, 'brass', { y: 0.03 }); k.add(cyl(0.035, 0.035, 1.05, 8), BRASS, 'brass', { y: 0.55 }); })); return g; }

/** 半人高的礼花筒，筒口朝 +Z 斜上 */
export const popper = () => mesh('popper', (k) => { k.at({ y: 0.42, rx: 0.95 }, () => { k.add(cyl(0.2, 0.16, 0.95, 16, 0.02), RED, 'paint', { y: 0.1 }); for (const y of [-0.28, 0.1, 0.5]) k.add(ring(0.225, 0.17, 0.06, 16), GOLD, 'gold', { y }); k.add(cyl(0.15, 0.15, 0.02, 14), '#ffb84a', 'matte', { y: 0.58 }); }); k.both((q, s) => q.add(cyl(0.22, 0.22, 0.07, 14), WOOD2, 'wood', { x: s * 0.24, y: 0.22, rz: H })); k.add(tube([[0, 0.3, -0.3], [0.1, 0.44, -0.45], [0.02, 0.5, -0.6]], 0.016, 6, 4), CREAM, 'fabric'); });

// ---------------------------------------------------------------- 四关：毯子、躺椅
const DYE = ['#e8604a', '#3a9a8a', '#ffb84a', '#7a6ab8'];
/** 定稿的毯子是一个形，条子单独一块：条子那块自己拷一份，留着原来的明暗，换成要的那种颜色 */
const dyed = (k, i) => { const s = geoOf('zero_blanket', 'stripe'); if (!s) return false; const g = s.clone(), a = g.attributes.color, c = new THREE.Color(DYE[i]), lum = (v) => a.getX(v) + a.getY(v) + a.getZ(v); let top = 0; for (let v = 0; v < a.count; v++) top = Math.max(top, lum(v)); for (let v = 0; v < a.count; v++) { const f = lum(v) / top; a.setXYZ(v, c.r * f, c.g * f, c.b * f); } into(k, 'zero_blanket'); return into(k, 'zero_blanket', { geo: g, y: 0.12 }); };
/** 盖在坐着的人身上的毯子：原点在脚底，罩住胸口往下。i 第几种颜色 */
export const napBlanket = (i = 0) => mesh('quilt' + (i % 4), (k) => { if (dyed(k, i % 4)) return; const c = DYE[i % 4]; k.add(deform(new THREE.SphereGeometry(0.56, 14, 8, 0, PI * 2, 0, H), (v) => { const a = Math.atan2(v.x, v.z); v.y = v.y * 1.75 + 0.12; const f = 1 + Math.sin(a * 7) * 0.05 * (1.2 - v.y); v.x *= f * 0.95; v.z = v.z * f * 1.05 + 0.12; }), (x, y) => (Math.floor(y * 7) % 2 ? c : CREAM), 'fabric', { ao: 0.2 }); });
/** 折叠椅：双开关那一关拿来顶住开关；值班室里也坐它 */
export const foldChair = () => still(whole('zero_chair')) || mesh('chair', (k) => { k.add(box(0.52, 0.06, 0.48, 0.02), RED, 'vinyl', { y: 0.46 }); k.add(box(0.52, 0.34, 0.06, 0.02), RED, 'vinyl', { y: 0.86, z: -0.25, rx: -0.12 }); k.both((q, s) => { q.add(tube([[s * 0.27, 0, 0.26], [s * 0.27, 0.46, -0.02], [s * 0.27, 1, -0.28]], 0.022, 8, 6), STEEL2, 'chrome'); q.add(tube([[s * 0.23, 0, -0.28], [s * 0.23, 0.46, 0.2]], 0.022, 4, 6), STEEL2, 'chrome'); }); });

// ---------------------------------------------------------------- 一幕尽头：八米宽的猫头大门
/** 六样真货在门脸上各是哪一块：[x, y, 多大]。按住动作一块块亮 */
const BIGAT = { coin: [-2.6, 0.62, 0.36], bell: [0, 0.5, 0.34], eye: [1.55, 2.02, 0.5], plaque: [2.6, 0.62, 0.36], whisker: [2.75, 1.4, 0.34], paw: [-2.75, 1.4, 0.34] };
/** 猫头大门：贴墙放，正面朝 +Z。light(i, k) 第几样亮几成；open(0–1) 下巴往下掉、上半张脸往上掀；eyes(k) */
export function bigCatDoor() {
  const m = gpt('zero_bigcat'); if (m) { // 定稿：六样真货各是一块单独的零件，各带一份会亮的材质；两只眼睛同一份
    const { up, low } = m.nodes, lamps = ['coin', 'bell', 'plaque', 'whisker', 'paw', 'eyeL'].map((id) => { const q = m.nodes[id]; q.material = toyMat.clone(); q.material.userData = {}; q.material.glow.value = 0; q.userData.solo = true; q.name = 'zero:lamp:' + id; return q; }); m.nodes.eyeR.material = lamps[5].material; m.nodes.eyeR.userData.solo = true;
    return { root: m.root, lamps, light: (i, k) => { lamps[i].material.glow.value = k; }, open: (u) => { up.position.y = u * 1.5; low.position.y = -u; low.visible = u < 0.98; }, tip: m.sockets.tip, dispose() { for (const q of lamps) q.material.dispose(); } };
  }
  const [w, h] = D.bigcat, root = group('zero:bigcat'), up = group('up'), low = group('low'), lamps = []; root.add(mesh('catback', (k) => { k.add(box(w, h - 0.3, 0.12, 0.02), DARK, 'matte', { y: (h - 0.3) / 2, z: 0.06 }); k.both((q, s) => q.add(box(0.4, h - 0.1, 0.7, 0.08), GOLD, 'gold', { x: s * (w / 2 - 0.15), y: (h - 0.1) / 2, z: 0.35 })); k.add(box(w, 0.1, 0.9, 0.02), GOLD, 'gold', { y: 0.05, z: 0.45 }); }), up, low);
  const face = [[-3.6, 1.1], [3.6, 1.1], [3.62, 2.3], [3.35, 2.9], [3.05, 3.9], [1.75, 3.12], [-1.75, 3.12], [-3.05, 3.9], [-3.35, 2.9], [-3.62, 2.3]], jaw = [[-3.6, 0.1], [3.6, 0.1], [3.6, 1.04], [1.5, 1.04], [0, 0.9], [-1.5, 1.04], [-3.6, 1.04]];
  up.add(mesh('catup', (k) => { k.add(extrude(face, 0.5, 0.1), (x, y) => (y > 3.3 ? '#f0c46c' : BRASS), 'gold', { z: 0.4 }); k.both((q, s) => { q.add(extrude([[2.35 * s, 3.1], [3.02 * s, 3.12], [2.92 * s, 3.62]].sort((a, b) => a[0] - b[0]), 0.06, 0.01), '#7c4413', 'satin', { z: 0.66 }); q.add(sphere(0.62, 16, 10), '#f7dca0', 'gold', { x: s * 0.62, y: 1.28, z: 0.62, sz: 0.55, sy: 0.72 }); for (const y of [1.05, 1.4, 1.75]) q.add(cyl(0.045, 0.02, 1.35, 7), DARK, 'satin', { x: s * 2.45, y, z: 0.72, rz: s * -(H + (y - 1.4) * 0.35) }); q.add(torus(0.52, 0.07, 6, 22), '#7c4413', 'satin', { x: s * 1.55, y: 2.02, z: 0.66 }); }); k.add(extrude([[-0.26, 0.2], [0.26, 0.2], [0, -0.12]], 0.2, 0.05), '#c8372a', 'gloss', { y: 1.62, z: 0.86 }); for (const x of [-0.5, 0, 0.5]) k.add(box(0.16, 0.6, 0.05, 0.02), '#8a4a12', 'satin', { x, y: 2.72, z: 0.65 }); }));
  low.add(mesh('catlow', (k) => { k.add(extrude(jaw, 0.5, 0.08), BRASS, 'gold', { z: 0.4 }); for (let i = 0; i < 8; i++) k.add(extrude([[-0.16, 0], [0.16, 0], [0, 0.22]], 0.12, 0.02), CREAM, 'gloss', { x: -1.75 + i * 0.5, y: 0.94, z: 0.5 }); }));
  const add = (id, i) => { const [x, y, r] = BIGAT[id], m = new THREE.Mesh(cachedGeo('zero:lamp' + id, (k) => { k.add(cyl(r, r, 0.08, 22), '#ffd76a', 'glow', { rx: H, ao: 0 }); k.add(torus(r, 0.05, 6, 22), GOLD, 'gold', { ao: 0 }); }), toyMat.clone()); m.material.userData = {}; m.material.glow.value = 0; m.userData.solo = true; m.name = 'zero:lamp:' + id; m.position.set(x, y, 0.7); (y > 1.05 ? up : low).add(m); lamps[i] = m; };
  ['coin', 'bell', 'plaque', 'whisker', 'paw', 'eye'].forEach(add); const eyeR = new THREE.Mesh(lamps[5].geometry, lamps[5].material); eyeR.userData.solo = true; eyeR.position.set(-1.55, 2.02, 0.7); up.add(eyeR);
  return { root, lamps, light: (i, k) => { lamps[i].material.glow.value = k; }, open: (u) => { up.position.y = u * 1.5; low.position.y = -u * 1.0; low.visible = u < 0.98; }, tip: spot(root, 0, 1.2, 1.1), dispose() { for (const m of lamps) m.material.dispose(); } };
}

// ---------------------------------------------------------------- 二幕：吊闸、配重、压板、双开关
/** 往上升的铁闸，w 米宽。set(0–1) 升到顶 */
export function liftGate(w = 4, h = 2.7) {
  const m = w === 4 && h === 2.7 ? gpt('zero_lift') : null; if (m) { const g = m.nodes.gate; return { root: m.root, gate: g, set: (u) => { g.position.y = u * (h - 0.25); } }; }
  const root = group('zero:lift'), g = group('gate'), key = w.toFixed(1) + 'x' + h; g.add(mesh('gate' + key, (k) => { for (let i = 0; i <= Math.round(w / 0.32); i++) { const x = -w / 2 + 0.08 + (i * (w - 0.16)) / Math.round(w / 0.32); k.add(cyl(0.045, 0.045, h - 0.2, 7), STEEL2, 'metal', { x, y: h / 2 }); k.add(taper(0.09, 0.14, 0.09, 0.02, 0.02, 0), STEEL2, 'metal', { x, y: 0.05, rx: PI }); } for (const y of [0.35, h * 0.55, h - 0.18]) k.add(box(w - 0.04, 0.13, 0.13, 0.025), STEEL, 'metal', { y }); hazard(k, w - 0.1, 0.12, 0.066, 0.35, Math.round(w * 2.2)); }));
  root.add(mesh('gateframe' + key, (k) => { k.both((q, s) => q.add(box(0.24, h + 0.15, 0.5, 0.04), GOLD, 'gold', { x: s * (w / 2 + 0.08), y: h / 2 })); k.add(box(w + 0.4, 0.3, 0.56, 0.05), GOLD, 'gold', { y: h + 0.05 }); }), g); return { root, gate: g, set: (u) => { g.position.y = u * (h - 0.25); } };
}
export function weightDraft() { const r = D.block; return { root: mesh('weight', (k) => { k.add(box(r * 2, 0.85, r * 2, 0.16), STEEL, 'metal', { y: 0.45 }); k.add(taper(r * 1.9, 0.36, r * 1.9, 0.8, 0.8, 0.08), STEEL, 'metal', { y: 1.02 }); k.add(torus(0.26, 0.075, 7, 18), STEEL2, 'metal', { y: 1.27 }); for (let i = 0; i < 4; i++) k.at({ ry: i * H }, () => { k.add(box(r * 2 - 0.2, 0.16, 0.02, 0), YELLOW, 'paint', { y: 0.16, z: r }); hazard(k, r * 2 - 0.24, 0.15, r + 0.012, 0.16, 6); }); for (const s of [-1, 1]) { k.add(cyl(0.07, 0.07, 0.02, 10), CREAM, 'matte', { rx: H, x: s * 0.28, y: 0.62, z: r + 0.005 }); k.add(box(0.26, 0.04, 0.02, 0), CREAM, 'matte', { x: s * 0.28, y: 0.76, z: r + 0.005, rz: s * 0.35 }); } k.add(tube([[-0.24, 0.36, r + 0.01], [0, 0.44, r + 0.01], [0.24, 0.36, r + 0.01]], 0.018, 6, 4), CREAM, 'matte'); }), push: null }; }
/** 两吨配重块，半边 .85 米 */
export function counterweight() { const m = gpt('zero_weight'); return { root: m ? m.root : weightDraft().root, r: D.block }; }
/** 配重要压上去的方踏板：press(0–1) */
export function weighPlate(r = 1) { const m = pad('zero_weigh', r); if (m) return { root: m.root, r, press: m.press }; const root = group('zero:weigh'), top = mesh('weightop' + r, (k) => { k.add(box(r * 2, 0.12, r * 2, 0.03), RED, 'paint', { y: 0.06 }); k.add(extrude(rrect(0.24, 0.8, 0.06), 0.02, 0), CREAM, 'paint', { rx: -H, y: 0.125 }); }); root.add(mesh('weighbase' + r, (k) => { k.add(box(r * 2 + 0.34, 0.08, r * 2 + 0.34, 0.03), STEEL, 'metal', { y: 0.04 }); for (let i = 0; i < 4; i++) k.at({ ry: i * H }, () => k.add(box(r * 2 + 0.2, 0.05, 0.08, 0.01), YELLOW, 'paint', { y: 0.09, z: r + 0.08 })); }), top); return { root, r, press: (u) => { top.position.y = 0.08 - u * 0.1; } }; }
/** 墙上的大拉杆开关：lever(0–1) 往下掰，lamp(真) 绿灯。贴墙，正面 +Z */
export function twinSwitch() {
  const m = gpt('zero_dolly'); if (!m) return twinSwitchDraft(); const root = group('zero:switch'), box0 = m.nodes.switch, arm = axle(m.nodes.lever, [0.5, 0.08, 0.3]); root.add(box0); box0.position.set(0, 0, 0.18);
  const dome = (key, c, glow) => { const o = mesh(key, (k) => k.add(sphere(0.125, 12, 8), c, glow, { y: 1.2, z: 0, ao: 0 })); box0.add(o); return o; }, on = dome('swon2', '#7dff8a', 'glow'), off = dome('swoff2', '#ff5a3a', 'warm'), lever = (u) => { arm.rotation.x = 0.12 + u * 1.75; }; lever(0); on.visible = false;
  return { root, lever, lamp: (v) => { on.visible = !!v; off.visible = !v; }, hand: spot(arm, 0, 0.45, 0.04) };
}
export function twinSwitchDraft() {
  const root = group('zero:switch'), arm = group('lever'), on = mesh('swon', (k) => { k.add(sphere(0.13, 10, 8), '#7dff8a', 'glow', { y: 1.86, z: 0.2, ao: 0 }); }), off = mesh('swoff', (k) => { k.add(sphere(0.13, 10, 8), '#ff5a3a', 'warm', { y: 1.86, z: 0.2, ao: 0 }); });
  root.add(mesh('swbox', (k) => { k.add(box(0.86, 1.5, 0.22, 0.05), RED, 'paint', { y: 1.15, z: 0.11 }); k.add(box(0.5, 0.95, 0.06, 0.02), STEEL, 'metal', { y: 1.02, z: 0.23 }); k.add(cyl(0.17, 0.17, 0.1, 12), BRASS, 'brass', { y: 1.86, z: 0.12, rx: H }); hazard(k, 0.76, 0.12, 0.222, 0.5, 5); }), arm, on, off); arm.position.set(0, 1.02, 0.24); arm.add(mesh('swarm', (k) => { k.add(cyl(0.04, 0.05, 0.62, 8), STEEL2, 'metal', { y: 0.3 }); k.add(sphere(0.11, 10, 8), YELLOW, 'gloss', { y: 0.64 }); })); arm.rotation.x = 0.5; on.visible = false;
  return { root, lever: (u) => { arm.rotation.x = 0.5 + u * 1.9; }, lamp: (v) => { on.visible = !!v; off.visible = !v; }, hand: spot(arm, 0, 0.64, 0) };
}
/** 双开关那道门：两扇往两边滑。set(0–1) */
export function slideDoor(w = 4, h = 2.6) { const m = w === 4 && h === 2.6 ? gpt('zero_slide') : null; if (m) { const { a, b } = m.nodes; return { root: m.root, set: (u) => { a.position.x = -w / 4 - u * (w / 2 - 0.06); b.position.x = w / 4 + u * (w / 2 - 0.06); a.visible = b.visible = u < 0.97; } }; } const root = group('zero:slide'), a = group('a'), b = group('b'), leaf = mesh('slide', (k) => { k.add(box(w / 2, h, 0.22, 0.04), STEEL, 'metal', { y: h / 2 }); k.add(box(w / 2 - 0.3, h - 0.5, 0.27, 0.06), '#4a4542', 'metal', { y: h / 2 }); k.add(cyl(0.3, 0.3, 0.3, 16), BRASS, 'brass', { y: h / 2, rx: H }); }); a.add(leaf); b.add(leaf.clone()); root.add(a, b, mesh('slideframe', (k) => { k.both((q, s) => q.add(box(0.22, h + 0.1, 0.5, 0.04), GOLD, 'gold', { x: s * (w / 2 + 0.06), y: h / 2 })); k.add(box(w + 0.4, 0.26, 0.54, 0.04), GOLD, 'gold', { y: h + 0.02 }); })); return { root, set: (u) => { a.position.x = -w / 4 - u * (w / 2 - 0.06); b.position.x = w / 4 + u * (w / 2 - 0.06); a.visible = b.visible = u < 0.97; } }; }

// ---------------------------------------------------------------- 板车、拖车、吊臂
export function dollyDraft() {
  const root = group('zero:dolly'), r = D.dolly; root.add(mesh('dolly', (k) => { k.add(cyl(r, r, 0.16, 26, 0.04), WOOD, 'wood', { y: 0.3 }); k.add(ring(r + 0.05, r - 0.06, 0.2, 26), RED, 'paint', { y: 0.3 }); for (let i = 0; i < 5; i++) k.add(box(0.05, 0.012, r * 1.7, 0), WOOD2, 'wood', { x: (i - 2) * 0.4, y: 0.385 }); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * H; k.add(cyl(0.15, 0.15, 0.13, 14), DARK, 'rubber', { x: Math.cos(a) * r * 0.74, y: 0.15, z: Math.sin(a) * r * 0.74, rz: H }); } k.add(torus(0.12, 0.03, 6, 14), STEEL2, 'metal', { y: 0.24, z: r + 0.12, rx: H }); })); return { root, rope: spot(root, 0, 0.22, r + 0.18), cat: spot(root, 0, 0.4, 0) };
}
/** 拖金猫的底板车，直径 2.3 米。rope 拴绳子的环（在 +Z 那头），cat 金猫坐的地方 */
export function dolly() { const m = gpt('zero_dolly'); if (!m) return dollyDraft(); const g = m.nodes.dolly, root = group('zero:dolly'); root.add(g); g.position.set(0, 0, 0); const o = { root }; for (const k of ['rope', 'cat']) { const s = m.sockets[k], p = s.position.clone(); if (s.parent !== g && s.parent !== null) p.sub(new THREE.Vector3(-0.292, 0, -0.217)); o[k] = spot(root, p.x, p.y, p.z); } return o; }
export function flatbedDraft() {
  const root = group('zero:flatbed'), [w, d, y] = D.bed, ramp = group('ramp'), winch = group('winch'), front = group('wheelsF'), rear = group('wheelsR'); root.add(mesh('bed', (k) => { k.add(box(w, 0.16, d, 0.03), WOOD, 'wood', { y: y - 0.08 }); for (let i = 0; i < 7; i++) k.add(box(0.05, 0.014, d - 0.1, 0), WOOD2, 'wood', { x: (i - 3) * 0.33, y: y + 0.005 }); k.both((q, s) => { q.add(box(0.12, 0.24, d, 0.03), RED, 'paint', { x: s * (w / 2), y: y - 0.06 }); q.add(tube([[s * 0.7, y - 0.12, d / 2 - 0.1], [s * 0.2, y - 0.12, d / 2 + 0.75], [0, y - 0.1, d / 2 + 1.1]], 0.055, 8, 7), STEEL, 'metal'); for (const z of [0.1, 0.35]) q.add(cyl(0.05, 0.05, 0.1, 10), z > 0.2 ? '#ff5a3a' : '#ffb02a', 'glow', { x: s * 0.95, y: y - 0.06, z: -d / 2 - 0.02 + z * 0, rx: H }); }); k.add(cyl(0.09, 0.09, 0.1, 10), STEEL2, 'metal', { y: y - 0.05, z: d / 2 + 1.12 }); k.add(box(0.7, 0.36, 0.3, 0.04), YELLOW, 'paint', { y: y + 0.2, z: d / 2 - 0.3 }); }), ramp, winch, front, rear);
  const pair = (g, z) => { g.position.set(0, 0.3, z); g.add(mesh('bedwheels', (k) => { k.both((q, s) => { q.add(cyl(0.3, 0.3, 0.2, 18, 0.04), DARK, 'rubber', { x: s * 1.05, rz: H }); q.add(cyl(0.15, 0.15, 0.22, 10), STEEL2, 'metal', { x: s * 1.05, rz: H }); }); k.add(cyl(0.05, 0.05, 2, 7), STEEL, 'metal', { rz: H }); })); }; pair(front, -1); pair(rear, -1.8); winch.position.set(0, 0.85, d / 2 - 0.3); winch.add(mesh('drum', (k) => { k.add(cyl(0.16, 0.16, 0.6, 14), '#c8a060', 'fabric', { rz: H }); k.both((q, s) => q.add(cyl(0.22, 0.22, 0.05, 16), STEEL, 'metal', { x: s * 0.32, rz: H })); }));
  ramp.position.set(0, y, -d / 2); ramp.add(mesh('ramp', (k) => { k.add(box(w - 0.2, 0.08, 1.25, 0.02), WOOD, 'wood', { y: 0.62, z: 0, rx: H }); for (let i = 0; i < 4; i++) k.add(box(w - 0.3, 0.05, 0.05, 0.01), RED, 'paint', { y: 0.2 + i * 0.28, z: -0.06 }); })); return { root, ramp, winch, front, rear, hitch: spot(root, 0, 0.5, d / 2 + 1.1), cat: spot(root, 0, 0.65, -0.3), note: spot(root, 0, 0.5, -d / 2 - 0.03) };
}
/** 平板拖车：车头那边（拴钩）朝 +Z，猫从 −Z 那头上。tail(0–1) 尾板放下来；roll(弧度) 轮子和绞盘；note 挂借条的地方 */
export function flatbed() {
  const m = gpt('zero_flatbed'), n = m?.nodes, o = m ? { root: m.root, ramp: n.ramp, winch: axle(n.winch), front: axle(n.wheelsF), rear: axle(n.wheelsR), hitch: m.sockets.hitch, cat: m.sockets.cat, note: m.sockets.note } : flatbedDraft(); o.tail = (u) => { o.ramp.rotation.x = -u * 1.93; }; o.roll = (a) => { o.front.rotation.x = o.rear.rotation.x = a; }; o.reel = (a) => { o.winch.rotation.x = a; };
  const p = words(L('借条：一定还', 'IOU: WILL RETURN'), 0.44, 0.3); p.position.copy(o.note.position); p.rotation.y = PI; (o.note.parent || o.root).add(p); o.iou = p; return o;
}
export function craneDraft() {
  const root = group('zero:crane'), arm = group('arm'), drum = group('drum'); root.add(mesh('crane', (k) => { k.add(box(1.7, 0.22, 1.6, 0.05), WOOD2, 'wood', { x: -1, y: 0.11 }); for (const [x, z] of [[-0.62, -0.62], [0.62, -0.62], [0, 0.72]]) k.add(tube([[-1 + x, 0.2, z], [-1 + x * 0.3, 2.8, z * 0.3], [-1, 5.2, 0]], 0.075, 8, 7), BAMBOO, 'satin'); for (const y of [1.4, 2.9, 5]) k.add(torus(0.62 - y * 0.1, 0.05, 6, 16), RED, 'fabric', { x: -1, y, rx: H }); }), arm, drum); arm.position.set(-1, 5.2, 0); drum.position.set(-1, 1.1, 0.55);
  arm.add(mesh('cranearm', (k) => { k.add(tube([[-0.8, -0.25, 0], [0.4, 0.25, 0], [2.7, 1.2, 0]], 0.085, 12, 8), BAMBOO, 'satin'); k.add(sphere(0.2, 10, 8), '#8a8078', 'matte', { x: -0.8, y: -0.36 }); k.add(torus(0.15, 0.045, 6, 16), BRASS, 'brass', { x: 2.7, y: 1.14 }); k.add(tube([[0, 1.1, 0], [1.4, 1.05, 0], [2.6, 1.2, 0]], 0.02, 6, 5), '#c8a060', 'fabric'); k.add(cyl(0.07, 0.07, 1.2, 8), BAMBOO, 'satin', { y: 0.55 }); })); drum.add(mesh('cranedrum', (k) => { k.add(cyl(0.2, 0.2, 0.7, 14), '#c8a060', 'fabric', { rz: H }); k.both((q, s) => { q.add(cyl(0.3, 0.3, 0.06, 16), WOOD2, 'wood', { x: s * 0.36, rz: H }); for (let i = 0; i < 3; i++) q.add(cyl(0.028, 0.028, 0.9, 6), BAMBOO, 'satin', { x: s * 0.42, rx: (i * PI) / 3 }); }); }));
  return { root, arm, drum, pulley: spot(arm, 2.7, 1, 0), push: spot(root, -1, 1.1, 1) };
}
/** 竹吊臂：swing(弧度) 转胳膊，wind(弧度) 摇绞盘；pulley 吊绳从这儿垂下来，push 人站着摇的地方 */
export function bambooCrane() { const m = gpt('zero_crane'), o = m ? { root: m.root, arm: m.nodes.arm, drum: axle(m.nodes.drum), pulley: m.sockets.pulley, push: m.sockets.push } : craneDraft(); o.swing = (a) => { o.arm.rotation.y = a; }; o.wind = (a) => { o.drum.rotation.x = a; }; return o; }

/** 初稿各几面，陈列室和测试用：{ 名字: 造它的函数 } */
export const DRAFTS = { zero_pool: foamPoolDraft, zero_sixlock: sixLockDraft, zero_weight: weightDraft, zero_dolly: dollyDraft, zero_dolly_switch: twinSwitchDraft, zero_flatbed: flatbedDraft, zero_crane: craneDraft };
/** 平白拼一个角色拿的托盘 */
export const keyTray = () => mesh('tray', (k) => { k.add(lathe([[0, 0], [0.4, 0], [0.46, 0.05], [0.42, 0.05], [0.38, 0.025], [0, 0.025]], 22, 0.006), RED, 'paint', {}); });
export { Kit, lerp };
