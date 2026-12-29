// 吞金银行的运钞车（突发 night/armored 用）：一只长了轮子的保险柜。车头朝 +Z，原点在脚底正中，2.3 × 5 × 2.5 米。
// 定稿是 GPT 的 model('armored')，没有就用下面 armoredDraft 的初稿。两份节点名、挂点一样：
//   节点 N_doorL / N_doorR（后门左右扇，绕 y 转，关着是 0）、N_wheelF / N_wheelR（前后轴，绕 x 转）；挂点 S_cargo（下层架子）、S_beacon（车顶转灯）、S_sign（侧面写字的地方）
// 都是玩具材质，开场就建好的话跟全场合批，不多花绘制；车顶和两侧的字一张贴图、一次绘制。
import { radius, wells } from './wheelFit.js';
import * as THREE from 'three';
import { L } from '../i18n.js';
import { FONT } from '../core/fonts.js';
import { cachedMesh, box, cyl, ring, soft, sphere, taper, torus } from './kit.js';
import { model } from './gpt/index.js';
import { once, ready, tint } from './retint.js';

const STEEL = '#46587a', DEEP = '#2f3c57', EDGE = '#5d7197', GOLD = '#ffbf3a', INK = '#1b1a22', CREAM = '#ffeccb', PI2 = Math.PI / 2;
export const WORDS = [L('吞金银行', 'GULP BANK')];
/** 节点、挂点在哪（游戏坐标，车头 +Z） */
export const PIVOT = { N_doorL: [1.05, 1.3, -2.4], N_doorR: [-1.05, 1.3, -2.4], N_wheelF: [0, 0.42, 1.6], N_wheelR: [0, 0.42, -1.4] };
export const SOCKET = { S_cargo: [0, 0.75, -1.6], S_beacon: [0, 2.45, 1.2], S_sign: [1.16, 1.6, -0.4] };

/** 一扇厚门：从铰链往里长。s = 1 左扇（往 −x 长），-1 右扇 */
const leaf = (s) => (k) => {
  k.add(soft(1.0, 1.72, 0.13, 0.05, 1), STEEL, 'paint', { x: -s * 0.52, z: -0.03 }); k.add(box(0.8, 1.48, 0.05, 0.02), EDGE, 'paint', { x: -s * 0.52, z: -0.1 }); k.add(box(0.84, 1.52, 0.03, 0), '#8a94a8', 'brushed', { x: -s * 0.52, z: 0.045 });
  for (const y of [-0.62, 0.62]) { k.add(cyl(0.055, 0.055, 0.24, 8, 0), GOLD, 'brass', { y, z: -0.05 }); for (const x of [0.16, 0.88]) k.add(sphere(0.035, 4, 2), '#c3cbd8', 'metal', { x: -s * x, y, z: -0.125, ao: 0 }); }
  if (s > 0) { k.add(torus(0.21, 0.03, 5, 14), GOLD, 'brass', { x: -0.6, z: -0.2 }); for (let i = 0; i < 3; i++) k.add(cyl(0.018, 0.018, 0.4, 4, 0), GOLD, 'brass', { x: -0.6, z: -0.2, rz: (i * Math.PI) / 3 }); k.add(cyl(0.06, 0.06, 0.14, 8, 0), GOLD, 'brass', { x: -0.6, z: -0.16, rx: PI2 }); }
  else k.add(box(0.4, 0.14, 0.02, 0.006), INK, 'glassy', { x: 0.52, y: 0.45, z: -0.13 }); // 小得可怜的窗
};
const axle = (k) => {
  k.add(cyl(0.07, 0.07, 1.7, 6, 0), INK, 'metal', { rz: PI2 }); k.both((q, s) => {
    q.add(cyl(0.42, 0.42, 0.34, 14, 0.06), '#23222a', 'rubber', { x: s * 0.94, rz: PI2 }); q.add(cyl(0.24, 0.24, 0.06, 10, 0), '#c3cbd8', 'metal', { x: s * 1.1, rz: PI2 }); q.add(cyl(0.09, 0.09, 0.09, 6, 0), GOLD, 'brass', { x: s * 1.12, rz: PI2 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; q.add(sphere(0.026, 4, 2), INK, 'metal', { x: s * 1.13, y: Math.sin(a) * 0.17, z: Math.cos(a) * 0.17, ao: 0 }); }
  });
};
/** 每个节点一块初稿，原点就在节点上；body 的原点在脚底正中 */
export const DRAFT = {
  body(k) {
    k.add(box(2.0, 0.22, 4.7, 0), INK, 'satin', { y: 0.46 }); // 大梁
    // 货厢：后面开口的钢盒子，看得进去
    k.add(box(2.3, 0.18, 3.2, 0.05), STEEL, 'paint', { y: 0.62, z: -0.8 }); k.add(soft(2.3, 0.2, 3.2, 0.08, 1), STEEL, 'paint', { y: 2.36, z: -0.8 }); k.add(box(2.1, 1.7, 0.12, 0), DEEP, 'paint', { y: 1.5, z: 0.72 });
    k.both((q, s) => {
      q.add(soft(0.17, 1.86, 3.2, 0.06, 1), STEEL, 'paint', { x: s * 1.065, y: 1.5, z: -0.8 }); q.add(box(0.02, 1.6, 2.9, 0), '#8a94a8', 'brushed', { x: s * 0.97, y: 1.5, z: -0.86 }); // 里面一层亮铁皮
      for (const z of [-2.3, 0.7]) q.add(box(0.08, 1.8, 0.16, 0.03), EDGE, 'paint', { x: s * 1.14, y: 1.5, z }); q.add(box(0.03, 0.12, 3.1, 0), GOLD, 'brass', { x: s * 1.155, y: 1.12, z: -0.8 }); q.add(box(0.03, 0.56, 2.06, 0), CREAM, 'gloss', { x: s * 1.15, y: 1.6, z: -0.4 });
      for (let i = 0; i < 7; i++) for (const y of [0.78, 2.2]) q.add(sphere(0.042, 4, 2), '#c3cbd8', 'metal', { x: s * 1.155, y, z: -2.2 + i * 0.47, ao: 0 });
      q.add(box(0.1, 1.7, 0.08, 0), GOLD, 'brass', { x: s * 1.02, y: 1.5, z: -2.4 }); q.add(cyl(0.06, 0.06, 0.05, 8, 0), '#ff3a22', 'warm', { x: s * 0.92, y: 0.56, z: -2.42, rx: PI2 }); // 门框、尾灯
      q.add(taper(0.34, 0.2, 1.05, 0.24, 0.8, 0.05), DEEP, 'paint', { x: s * 0.98, y: 0.86, z: -1.4 }); q.add(taper(0.34, 0.2, 1.05, 0.24, 0.8, 0.05), DEEP, 'paint', { x: s * 0.98, y: 0.86, z: 1.6 }); // 轮眉
      q.add(box(0.02, 0.32, 0.5, 0), INK, 'glassy', { x: s * 1.06, y: 1.62, z: 1.36 }); q.add(ring(0.17, 0.12, 0.08, 12, 0), GOLD, 'brass', { x: s * 0.76, y: 0.98, z: 2.36, rx: PI2 }); q.add(sphere(0.12, 8, 4), '#fff2c0', 'glow', { x: s * 0.76, y: 0.98, z: 2.36, sz: 0.4, ao: 0 }); // 侧窗、大灯
      q.add(cyl(0.13, 0.012, 0.17, 4, 0), GOLD, 'gold', { x: s * 0.16, y: 1.33, z: 2.4, rz: -s * 0.3 }); q.add(sphere(0.028, 5, 3), INK, 'gloss', { x: s * 0.08, y: 1.14, z: 2.57, ao: 0 }); // 猫耳朵、眼睛
    });
    for (const y of [0.72, 1.34]) { k.add(box(1.92, 0.05, 1.5, 0), '#a9b4c4', 'brushed', { y, z: -1.62 }); k.add(box(1.92, 0.08, 0.04, 0), GOLD, 'brass', { y, z: -2.36 }); } k.add(box(1.9, 0.05, 0.05, 0), '#fff0c4', 'glow', { y: 2.2, z: -2.2, ao: 0 }); // 两层架子，门楣底下一条灯
    // 车头：方脑袋，猫头徽
    k.add(taper(2.12, 1.5, 1.5, 1.86, 1.0, 0.1, 0, -0.22), STEEL, 'paint', { y: 1.32, z: 1.5 }); k.add(soft(2.0, 0.72, 0.5, 0.1, 1), STEEL, 'paint', { y: 0.9, z: 2.12 }); k.add(box(1.4, 0.36, 0.06, 0.03), INK, 'glassy', { y: 1.72, z: 2.02, rx: -0.3 }); k.add(box(1.52, 0.06, 0.08, 0), EDGE, 'paint', { y: 1.92, z: 1.94 });
    for (let i = 0; i < 5; i++) k.add(box(0.08, 0.3, 0.05, 0), '#c3cbd8', 'metal', { x: -0.36 + i * 0.18, y: 0.8, z: 2.4 }); k.add(soft(2.2, 0.2, 0.26, 0.07, 1), '#8a94a8', 'metal', { y: 0.5, z: 2.4 }); k.add(box(2.2, 0.16, 0.2, 0.04), '#8a94a8', 'metal', { y: 0.5, z: -2.46 });
    k.add(sphere(0.22, 12, 8), GOLD, 'gold', { y: 1.14, z: 2.4, sz: 0.75, sy: 0.88 }); k.add(sphere(0.03, 5, 3), '#ff8a5a', 'gloss', { y: 1.08, z: 2.575, ao: 0 });
    k.add(cyl(0.16, 0.17, 0.07, 10, 0), INK, 'metal', { y: 2.48, z: 0.55 }); k.add(sphere(0.13, 8, 5), '#ffa21f', 'glow', { y: 2.53, z: 0.55, ao: 0 }); // 转灯
  },
  N_doorL: leaf(1), N_doorR: leaf(-1), N_wheelF: axle, N_wheelR: axle,
};

function armoredDraft() {
  const root = new THREE.Group(), nodes = {}, sockets = {}; root.name = 'armored'; const mesh = (n) => cachedMesh('armored_' + n, DRAFT[n]); root.add(mesh('body'));
  for (const n in PIVOT) { nodes[n] = mesh(n); nodes[n].position.set(...PIVOT[n]); root.add(nodes[n]); } for (const n in SOCKET) { sockets[n] = new THREE.Object3D(); sockets[n].position.set(...SOCKET[n]); root.add(sockets[n]); } sockets.S_beacon.position.set(0, 2.55, 0.55); return { root, nodes, sockets };
}
// 定稿：图上车身只有 1.86 宽，拉到占地那么宽；钢件偏黄褐，换回银行的钢蓝和亮钢。三层架子用上面两层。model() 给的名字不带 N_ / S_，这里补回来，两份才一样用
const WIDE = 1.2, TONE = [['#4e5862', STEEL, 'paint'], ['#c5a684', '#c3cbd8', 'metal'], ['#72512f', '#8a94a8', 'brushed'], ['#f0ab17', GOLD, 'gold'], ['#f1ce9b', CREAM, 'gloss'], ['#2d2218', '#23222a', 'rubber']], pre = (p, bag) => Object.fromEntries(Object.entries(bag).map(([n, o]) => [p + n, o]));
const final = () => {
  const m = model('armored'); if (!m) return null; const nodes = pre('N_', m.nodes); if (!Object.keys(PIVOT).every((n) => nodes[n])) return null;
  for (const n in nodes) nodes[n].geometry = once('armored' + n, nodes[n].geometry, (g) => tint(g, TONE)); m.root.scale.x = WIDE; m.sockets.beacon?.position.set(0, 2.4, 0.5); return { ...m, nodes, sockets: pre('S_', m.sockets), side: [0.975, 1.4, -0.43], roof: 2.135, big: 0.72 };
};

/** 车顶（从上往下看得最清楚）和两侧的行名：一张 512×128 的贴图，三块牌子一次绘制 */
function sign(at, roof = 2.475, big = 1) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `96px ${FONT.display}`; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#2f3c57'; g.strokeText(WORDS[0], 256, 68, 480); g.fillStyle = '#ffbf3a'; g.fillText(WORDS[0], 256, 68, 480);
  const P = [], N = [], U = [], I = [], put = (c, r, u, n, w = 2, h = 0.5) => { const b = P.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(c[0] + (r[0] * i * w + u[0] * j * h) / 2, c[1] + (r[1] * i * w + u[1] * j * h) / 2, c[2] + (r[2] * i * w + u[2] * j * h) / 2); N.push(...n); U.push((i + 1) / 2, (j + 1) / 2); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const [x, y, z] = at; put([x + 0.015, y, z], [0, 0, -1], [0, 1, 0], [1, 0, 0]); put([-x - 0.015, y, z], [0, 0, 1], [0, 1, 0], [-1, 0, 0]); put([0, roof, -0.75], [-1, 0, 0], [0, 0, 1], [0, 1, 0], 2 * big, 0.5 * big); // 车顶那块字头朝车头：倒着停的时候正对镜头
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'armored:sign'; m.receiveShadow = true; return m;
}

/** 现金在车厢里怎么码：两层架子，每层三排五摞，摞两捆高。车的坐标，先里后外、先下后上，从最外面最上面的开始拿 */
export function cargoSlots() {
  const [lo, hi, z, w] = ready('armored') ? [1.05, 1.51, -1.6, 0.37] : [0.745, 1.365, -1.72, 0.4], out = []; for (let r = 0; r < 3; r++) for (let s = 0; s < 2; s++) for (let l = 0; l < 2; l++) for (let c = 0; c < 5; c++) out.push(new THREE.Vector3((c - 2) * w, (s ? hi : lo) + l * 0.122, z - r * 0.24)); return out;
}

/** 整辆车：{ root, final 是不是定稿, open(0..1) 开后门, roll(米) 轮子转, sockets, dispose } */
export function createArmored() {
  const F = final(), m = F || armoredDraft(), S = m.sockets, at = F?.side || SOCKET.S_sign, text = sign(at, F?.roof, F?.big); m.root.add(text); let a = 0; m.root.traverse((o) => { if (o.isMesh && o !== text) o.castShadow = o.receiveShadow = true; });
  // 定稿两根轴的挂点偏离了胎心，先找回圆心，再绕它滚。沿用共用网格。
  const axles = [m.nodes.N_wheelF, m.nodes.N_wheelR];
  for (const w of axles) {
    if (F) {
      const b = w.geometry; b.computeBoundingBox(); const c = b.boundingBox.getCenter(new THREE.Vector3());
      w.position.z += c.z; w.geometry = once('axle_' + w.name,b,g => g.clone().translate(0,-c.y,-c.z));
    }
    w.position.y = radius(w);
  }
  wells(m.root.children[0].geometry, axles.map(w => w.position.z), F ? .44 : .74, .42, .445);
  return {
    root: m.root, final: !!F, sockets: S,
    open(k) { const e = k * 2.2; m.nodes.N_doorL.rotation.y = -e; m.nodes.N_doorR.rotation.y = e; },
    roll(d) { a += d / 0.42; for (const w of axles) { w.rotation.x = a; w.position.y = radius(w); } },
    dispose() { text.material.map.dispose(); text.material.dispose(); text.geometry.dispose(); m.root.removeFromParent(); },
  };
}
