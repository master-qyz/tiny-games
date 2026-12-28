// 猫头门：每家银行里那扇谁也打不开的门，半嵌在墙里的黄铜大猫头。大活那晚掀开上半个头，舌头伸出来，那一件顺着舌头滚下来。
// 约定：原点在地面、贴着墙面的正中，面朝 +Z，单位米。尺寸和挂点全在 CATDOOR 里，几何在 headGeo / jawGeo / tongueShape / eyeGeo，换模型只换这四个函数。
//   catDoor()                平日：一张网格，材质是 toyMat，能并进关卡合批（不多一次绘制）；eyes / blink 用到才画那两只眼睛
//   catDoor({ awake:true })  大活那晚：下巴、头盖、舌头、眼睛四张网格
// 都有 { root, awake, eyes(k), blink(t), dispose }；醒着的另有 open(u) tongue(u) shake(a) tip
import * as THREE from 'three';
import { Kit, box, soft, taper, cyl, sphere, extrude, tube, torus, arcPts, cachedGeo } from './kit.js';
import { toyMat } from './materials.js';
import { model, whole } from './gpt/index.js';
import { soften } from './soften.js';

/**
 * w 宽 h 高（耳尖 ear）d 凸出墙面；chin 下巴顶面的高（那一件就搁在这上面）；hinge 头盖的转轴 [y, z]；lift 掀开几度；
 * cheek 两边脸颊从 |x| 多少起（中间的口子是它的两倍宽）；tongue w 宽、len 伸出猫头多远、t 厚；eye 两只眼睛 [x, y, z, 半径]；tip 那一件搁着的地方 [y, z]；out 舌头伸到底时舌尖在哪 [y, z]
 */
export const CATDOOR = { w: 2.2, h: 2.5, ear: 2.9, d: 0.9, chin: 0.42, cheek: 0.66, hinge: [1.7, 0.35], lift: 60, tongue: { w: 0.86, len: 1.2, t: 0.07 }, eye: [0.47, 1.62, 0.875, 0.225], tip: [0.49, 0.42], out: [0.05, 2.1] };
const C = CATDOOR, PI = Math.PI, H = PI / 2, BRASS = '#d9973a', PALE = '#f0c46c', DEEP = '#7c4413', INK = '#33180f', RED = '#cf2b22';
/** 弯弯的一道缝：眼睛合上的样子。up 1 朝上弯 */
const smile = (x, y, z, r, up = 1, n = 9) => Array.from({ length: n }, (_, i) => { const a = -1.15 + (2.3 * i) / (n - 1); return [x + Math.sin(a) * r, y + up * (Math.cos(a) - 0.7) * r * 0.75, z - Math.abs(Math.sin(a)) * 0.03]; });

/** 头盖：整张脸，从嘴缝往上。坐标和整扇门一样（合着的时候） */
export function headGeo(k) {
  const y0 = C.chin + 0.03, h = C.h - y0, m = y0 + h / 2; k.add(soft(C.w, h, C.d, 0.34, 3), BRASS, 'brass', { y: m, z: C.d / 2 - 0.06 }); // 脸
  for (const s of [1, -1]) {
    k.add(extrude([[-0.42, 0], [0.4, 0], [0.12 * s + 0.02, 0.62]], 0.3, 0.05), BRASS, 'brass', { x: s * 0.66, y: C.h - 0.2, z: 0.36, rz: -s * 0.1 }); k.add(extrude([[-0.24, 0], [0.22, 0], [0.08 * s, 0.38]], 0.05, 0.02), RED, 'velvet', { x: s * 0.66, y: C.h - 0.1, z: 0.53, rz: -s * 0.1, ao: 0 }); // 耳朵、耳窝
    k.add(torus(C.eye[3] + 0.05, 0.035, 6, 26), PALE, 'gold', { x: s * C.eye[0], y: C.eye[1], z: C.eye[2] - 0.045, ao: 0 }); k.add(tube(smile(s * C.eye[0], C.eye[1], C.eye[2] - 0.02, 0.19), 0.028, 14, 6), INK, 'satin', { ao: 0 }); // 眼眶、合上的眼缝
    k.add(sphere(0.31, 16, 12), PALE, 'brass', { x: s * 0.25, y: 0.93, z: C.d - 0.12, sy: 0.8, sz: 0.55 }); for (const [y, r] of [[1.02, 0.1], [0.9, 0], [0.78, -0.1]]) k.add(cyl(0.017, 0.01, 0.62, 6, 0), PALE, 'gold', { x: s * 0.82, y: y + r * 0.35, z: C.d - 0.06, rz: s * (H + r), rx: 0, ao: 0 }); // 嘴边两团、胡子
  }
  k.add(sphere(0.13, 14, 10), RED, 'gloss', { y: 1.15, z: C.d + 0.02, sx: 1.25, sy: 0.85, sz: 0.7, ao: 0 }); // 红鼻子
  k.add(extrude([[-0.13, 0.2], [0, -0.16], [0.13, 0.2]].reverse(), 0.04, 0.012), DEEP, 'brass', { y: 2.12, z: C.d - 0.08, ao: 0 }); // 额头的花纹
  k.add(taper(C.cheek * 2 - 0.1, h - 0.7, 0.05, C.cheek * 2 - 0.4, 0.05, 0.02), '#5e1512', 'velvet', { y: y0 + (h - 0.7) / 2, z: -0.05, ao: 0.4 }); // 上颚
  for (const x of [-0.4, 0.4]) k.add(taper(0.13, 0.17, 0.1, 0.03, 0.03, 0.01), '#fff2d2', 'gloss', { x, y: y0 - 0.03, z: C.d - 0.2, rx: PI, ao: 0 }); // 两颗小虎牙
}
/** 下巴和嘴里：不动的那一半。两边脸颊夹着口子，里头黑洞洞的 */
export function jawGeo(k) {
  k.add(soft(C.w - 0.1, C.chin, C.d + 0.02, 0.14, 2), BRASS, 'brass', { y: C.chin / 2, z: C.d / 2 - 0.03 }); k.add(box(C.w + 0.12, 0.1, C.d + 0.12, 0.03), DEEP, 'brass', { y: 0.05, z: C.d / 2 });
  k.add(box(C.cheek * 2, 0.03, C.d - 0.2, 0.01), '#8e1c1a', 'velvet', { y: C.chin + 0.005, z: C.d / 2 - 0.02, ao: 0 }); k.add(box(C.w - 0.24, C.h - C.chin - 0.35, 0.06, 0.02), '#210b0a', 'matte', { y: (C.h + C.chin - 0.35) / 2, z: 0.02, ao: 0 }); // 垫着的红绒、喉咙
  for (const s of [1, -1]) k.add(box(0.34, 0.86, C.d - 0.42, 0.06), DEEP, 'brass', { x: s * (C.cheek + 0.2), y: C.chin + 0.4, z: 0.26 });
}
/** 眼睛：两只琥珀，中间一道竖瞳。单独一张网格，自己的亮度 */
export function eyeGeo(k) { const [x, y, z, r] = C.eye; for (const s of [1, -1]) { k.add(sphere(r, 20, 12), '#ff9d12', [0.25, 0, 0.55], { x: s * x, y, z: z - 0.03, sz: 0.28, ao: 0 }); k.add(sphere(r * 0.5, 10, 8), '#2a0d04', [0.2, 0, 0], { x: s * x, y, z: z + 0.028, sx: 0.36, sy: 1.5, sz: 0.2, ao: 0 }); } }
/** 舌头走的路：从喉咙平着出来，过了下巴往下搭，贴着地到头。s 米 → [y, z] */
const LINE = [[C.chin + 0.03, 0.12], [C.chin + 0.045, 0.6], [C.chin + 0.02, 0.93], [0.3, 1.2], [0.12, 1.47], [0.055, 1.75], [0.05, C.d + C.tongue.len]].map(([y, z]) => new THREE.Vector3(0, y, z)), SEG = 18, SIDE = [-1, -0.6, 0, 0.6, 1];
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
/** 舌头伸出来几成（0–1）时每个点在哪：写进 P（位置）和 N（法线）。横着 5 个点、上下两面 */
export function tongueShape(path, u, P, N) {
  const { w, t } = C.tongue; let i = 0; for (const up of [1, -1]) for (let a = 0; a <= SEG; a++) {
    const f = a / SEG, s = Math.max(0.02, u) * f; path.getPointAt(s, _p); path.getTangentAt(s, _q); const end = f > 0.8 ? Math.sqrt(Math.max(0, 1 - ((f - 0.8) / 0.2) ** 2)) : 1, hw = (w / 2) * Math.max(0.05, end), curl = u < 1 ? (1 - u) * Math.max(0, f - 0.75) * 0.9 : 0;
    for (const x of SIDE) { const dip = up > 0 ? (1 - x * x) * -0.02 + t : 0; P.setXYZ(i, x * hw, _p.y + dip * _q.z + curl, _p.z - dip * _q.y); N.setXYZ(i, x * 0.35, up * _q.z, -up * _q.y); i++; }
  }
  P.needsUpdate = N.needsUpdate = true;
}
function tongueGeo() {
  const g = new Kit(), n = SIDE.length, V = (SEG + 1) * n * 2; g.add(new THREE.PlaneGeometry(1, 1, n - 1, (SEG + 1) * 2 - 1), RED, 'velvet', { ao: 0 }); const q = g.geometry(), idx = [], at = (f, a, b) => f * (SEG + 1) * n + a * n + b; if (q.attributes.position.count !== V) throw new Error('舌头的点数不对');
  for (let a = 0; a < SEG; a++) { for (let b = 0; b < n - 1; b++) { idx.push(at(0, a, b), at(0, a + 1, b), at(0, a, b + 1), at(0, a, b + 1), at(0, a + 1, b), at(0, a + 1, b + 1)); idx.push(at(1, a, b), at(1, a, b + 1), at(1, a + 1, b), at(1, a, b + 1), at(1, a + 1, b + 1), at(1, a + 1, b)); } for (const [b, s] of [[0, 1], [n - 1, 0]]) { const r = [at(0, a, b), at(1, a, b), at(0, a + 1, b), at(1, a + 1, b)]; s ? idx.push(r[0], r[1], r[2], r[2], r[1], r[3]) : idx.push(r[0], r[2], r[1], r[2], r[3], r[1]); } }
  const c = q.attributes.color, edge = new THREE.Color('#f0b440'), mid = new THREE.Color('#a81a18'); for (let i = 0; i < V; i++) { const x = SIDE[i % n]; if (Math.abs(x) === 1) c.setXYZ(i, edge.r, edge.g, edge.b); else if (!x) c.setXYZ(i, mid.r, mid.g, mid.b); } // 金边，中间一道深的
  q.setIndex(idx); return q;
}

const part = (key, fn, cast = true) => { const m = new THREE.Mesh(cachedGeo('catdoor:' + key, fn), toyMat); m.castShadow = cast; m.receiveShadow = true; m.name = 'catdoor:' + key; return m; };
const ROUND = { tol: .007, crease: 45 }; // 定稿模型磨圆到什么程度（soften.js）
export function catDoor({ awake = false } = {}) {
  const root = new THREE.Group(), o = { root, awake, tip: null }, lamp = toyMat.clone(); root.name = 'catdoor'; lamp.userData = {}; lamp.glow.value = 0;
  const lid = new THREE.Group(), eye = new THREE.Mesh(cachedGeo('catdoor:eye', eyeGeo), lamp); eye.name = 'catdoor:eye'; eye.visible = false; eye.userData.solo = true; root.add(lid); lid.position.set(0, ...C.hinge); eye.position.set(0, -C.hinge[0], -C.hinge[1]); lid.add(eye);
  /** 眼睛亮几成：0 合着（看不见），1 睁圆了亮着，再大泛光。squint 眯起来几成 */
  o.eyes = (k, squint = 0) => { eye.visible = k > 0.01; if (o.gpt) o.gpt.nodes.eyeL.visible = o.gpt.nodes.eyeR.visible = k <= 0.01; lamp.glow.value = k; const s = Math.max(0.06, (1 - squint) * Math.min(1, k * 1.6)); eye.scale.y = s; eye.position.y = -C.hinge[0] + C.eye[1] * (1 - s); };
  /** 平日敲一下：眨一下眼。t 0→1 */
  o.blink = (t) => { const k = t <= 0 || t >= 1 ? 0 : Math.min(1, Math.sin(t * PI) * 1.5); o.eyes(k * 0.9); };
  const G = model('catdoor'); if (G && !awake) { const m = new THREE.Mesh(soften(whole('catdoor'), ROUND), toyMat); m.castShadow = m.receiveShadow = true; m.name = 'catdoor:asleep'; root.add(m); o.dispose = () => { root.removeFromParent(); lamp.dispose(); }; return o; }
  if (!awake) { root.add(part('asleep', (k) => { jawGeo(k); headGeo(k); })); o.dispose = () => { root.removeFromParent(); lamp.dispose(); }; return o; }
  const cap = part('head', headGeo), jaw = part('jaw', jawGeo), red = new THREE.Mesh(tongueGeo(), toyMat), path = new THREE.CatmullRomCurve3(LINE, false, 'centripetal'), tip = new THREE.Object3D(), A = red.geometry.attributes; cap.position.copy(eye.position); if (G) { const g = G.nodes; for (const n of ['body', 'jaw', 'upper']) if (g[n]) g[n].geometry = soften(g[n].geometry, ROUND); const off = (m) => { m.geometry = new THREE.BufferGeometry(); m.visible = false; }; g.upper.position.y -= C.hinge[0]; g.upper.position.z -= C.hinge[1]; lid.add(g.upper); root.add(g.jaw); if (g.body) root.add(g.body); g.tongue.visible = false; o.gpt = G; root.add(red, tip); } else { lid.add(cap); root.add(jaw, red, tip); } red.name = 'catdoor:tongue'; red.castShadow = red.receiveShadow = true; red.userData.solo = true; red.visible = false; path.arcLengthDivisions = 60;
  let up = 0, out = -1; tip.position.set(0, ...C.tip); o.tip = tip; red.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 1.1), 1.4);
  /** 掀开几成 0–1（可以稍微过头，弹一下） */
  o.open = (u) => { up = u; if (o.gpt) o.gpt.nodes.tongue.visible = u < 0.02 && out <= 0.01; lid.rotation.x = (-u * C.lift * PI) / 180; };
  /** 舌头伸出来几成 */
  o.tongue = (u) => { if (u === out) return; out = u; red.visible = u > 0.01; tongueShape(path, u, A.position, A.normal); };
  /** 咕噜咕噜：整张脸抖 a（0–1） */
  o.shake = (a, t = 0) => { lid.position.x = Math.sin(t * 61) * 0.012 * a; lid.position.y = C.hinge[0] + Math.abs(Math.sin(t * 43)) * 0.018 * a; lid.rotation.x = (-up * C.lift * PI) / 180 - Math.abs(Math.sin(t * 37)) * 0.03 * a; };
  /** 舌头上走了几成（0 喉咙，1 舌尖）那一点在哪，写进 out：那一件顺着滚下来用 */
  o.along = (s, v) => { path.getPointAt(Math.min(1, Math.max(0, s)), v); v.y += C.tongue.t; return v; };
  o.eyes(0); o.open(0); o.tongue(0); o.dispose = () => { root.removeFromParent(); red.geometry.dispose(); lamp.dispose(); }; return o;
}
