// 撤离路段专用的小布景（货摊、灯笼串、护栏、龙门架、斜拉索……），用美术模块的 Kit 拼装，风格一致。
import * as THREE from 'three';
import { Kit, box, cyl, taper, sphere, tube, lathe } from '../art/kit.js';
import { textTex, fitText } from '../art/materials.js';

const build = (fn, opt) => { const k = new Kit(); fn(k); return k.mesh(opt); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 货摊：条纹雨棚 + 台面 + 一堆水果箱。正面朝 +Z */
export const stall = (v = 0) => build((k) => {
  const A = [['#ef4a2a', '#fff3d6'], ['#1f8a80', '#ffe3a3'], ['#ffc23d', '#c8412a']][v % 3];
  k.add(box(2.5, 0.85, 1.1, 0.06), '#a8683a', 'satin', { y: 0.43 });
  k.add(box(2.6, 0.08, 1.2, 0), '#e2b574', 'satin', { y: 0.88 });
  for (const x of [-1.18, 1.18]) for (const z of [-0.5, 0.5]) k.add(cyl(0.045, 0.045, 2.3, 5, 0), '#5c3a2a', 'satin', { x, y: 1.15, z });
  for (let i = 0; i < 6; i++) k.add(box(0.45, 0.07, 1.75, 0), A[i & 1], 'cloth', { x: -1.12 + i * 0.45, y: 2.42, z: 0.15, rx: 0.3 });
  const F = ['#ff7a3a', '#ffd04a', '#8fcf6a', '#e2453a'];
  for (let i = 0; i < 4; i++) { k.add(box(0.52, 0.18, 0.6, 0), '#c98b4a', 'satin', { x: -0.9 + i * 0.6, y: 1.0, z: 0.1, rx: 0.25 }); for (let j = 0; j < 4; j++) k.add(sphere(0.125, 6, 3), F[(i + v) % 4], 'gloss', { x: -1.02 + i * 0.6 + (j & 1) * 0.24, y: 1.14 + (j > 1 ? 0.05 : 0), z: 0.22 - (j >> 1) * 0.22 }); }
  k.add(sphere(0.13, 8, 5), '#ffdf9a', 'glow', { x: 0, y: 2.1, z: 0.4 });
});
/** 横跨街道的灯笼串，宽 w */
export const lanternLine = (w = 16, hot = '#ff6a3a') => build((k) => {
  const pts = [], n = 9; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V((t - 0.5) * w, 6.4 - Math.sin(t * Math.PI) * 1.15, 0)); }
  k.add(tube(pts, 0.025, 14, 3), '#3a2320', 'matte');
  for (let i = 1; i < n; i++) { const p = pts[i], c = i & 1 ? hot : '#ffcf5a'; k.add(sphere(0.3, 8, 5), c, 'glow', { x: p.x, y: p.y - 0.42, z: 0, sy: 0.86 }); k.add(cyl(0.12, 0.12, 0.08, 6, 0), '#ffc23d', 'satin', { x: p.x, y: p.y - 0.14 }); k.add(cyl(0.03, 0.05, 0.3, 4, 0), '#ffc23d', 'cloth', { x: p.x, y: p.y - 0.8 }); }
}, { cast: false });
/** 电线 + 三角彩旗 */
export const buntingLine = (w = 18) => build((k) => {
  const C = ['#ef4a2a', '#ffc23d', '#1f8a80', '#fff3d6'], n = 15;
  const P = (t) => V((t - 0.5) * w, 7 - Math.sin(t * Math.PI) * 1.3, 0);
  k.add(tube(Array.from({ length: 10 }, (_, i) => P(i / 9)), 0.02, 24, 4), '#3a2320', 'matte');
  for (let i = 1; i < n; i++) { const p = P(i / n); k.add(taper(0.05, 0.55, 0.03, 0.5, 0.03, 0.005), C[i % 4], 'cloth', { x: p.x, y: p.y - 0.3 }); }
}, { cast: false });
/** 晾衣绳 */
export const laundryLine = (w = 13) => build((k) => {
  const C = ['#fff3d6', '#ef8a5a', '#8fc7c0', '#ffd36b', '#d96a6a'], P = (t) => V((t - 0.5) * w, 6.2 - Math.sin(t * Math.PI) * 0.7, 0);
  k.add(tube(Array.from({ length: 8 }, (_, i) => P(i / 7)), 0.02, 16, 4), '#3a2320', 'matte');
  for (let i = 1; i < 9; i++) { const p = P(i / 9); k.add(box(0.75, 0.6 + (i % 3) * 0.25, 0.04, 0.02), C[(i * 2) % 5], 'cloth', { x: p.x, y: p.y - 0.4 - (i % 3) * 0.12 }); }
}, { cast: false });
/** 4 米一节波形护栏，沿 Z */
export const guardRail = () => build((k) => {
  for (const y of [0.55, 0.78]) k.add(box(0.09, 0.17, 4.02, 0.04), '#d9d4c6', 'metal', { y });
  k.add(box(0.05, 0.14, 4.02, 0), '#a9a498', 'metal', { y: 0.66 });
  for (const z of [-1, 1]) k.add(box(0.12, 0.8, 0.12, 0), '#8a8a82', 'satin', { x: 0.1, y: 0.4, z });
  k.add(box(0.03, 0.12, 0.12, 0), '#ff8a3a', 'warm', { x: -0.06, y: 0.67, z: 0 });
}, { cast: false });
/** 弯道导向牌，面朝 −Z（迎着来车），箭头指向 dir（1=右） */
export const chevron = (dir = 1) => build((k) => {
  k.add(box(1.5, 0.95, 0.1, 0.03), '#2a1d1a', 'satin', { y: 1.25 });
  for (const ox of [-0.35, 0.3]) for (const u of [1, -1]) k.add(box(0.2, 0.52, 0.04, 0.01), '#ffc23d', 'warm', { x: -dir * ox, y: 1.25 + u * 0.18, z: -0.07, rz: u * dir * -0.75 });
  for (const x of [-0.5, 0.5]) k.add(cyl(0.05, 0.05, 0.85, 6), '#8a8a82', 'satin', { x, y: 0.42 });
}, { cast: false });
/** 高速龙门架，跨 w；牌面朝 −Z */
export function gantry(w = 21, lines = ['环城高速', '老码头 2km']) {
  const g = new THREE.Group();
  g.add(build((k) => {
    k.both((q, s) => q.add(box(0.4, 7.2, 0.5, 0.06), '#8d9a98', 'satin', { x: (s * w) / 2, y: 3.6 }));
    for (const y of [6.3, 7.1]) k.add(box(w, 0.22, 0.3, 0.04), '#8d9a98', 'satin', { y });
    for (let i = 0; i < 14; i++) k.add(box(0.1, 0.95, 0.1, 0.02), '#7a8886', 'satin', { x: -w / 2 + 0.8 + (i * (w - 1.6)) / 13, y: 6.7, rz: i & 1 ? 0.7 : -0.7 });
  }));
  lines.forEach((t, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), new THREE.MeshStandardMaterial({ roughness: 0.6, map: textTex(384, 128, (c, W, H) => { c.fillStyle = i ? '#1f6f6b' : '#c8412a'; c.fillRect(0, 0, W, H); c.strokeStyle = '#fff3d6'; c.lineWidth = 6; c.strokeRect(9, 9, W - 18, H - 18); fitText(c, t, W / 2, H / 2 + 3, W - 50, 62, { color: '#fff3d6' }); }) }));
    m.position.set((i - (lines.length - 1) / 2) * -7.2, 6.7, -0.35); m.rotation.y = Math.PI; g.add(m);
  });
  return g;
}
/** 隧道顶灯条，一节 4 米 */
export const tunnelLamp = (c = '#ffd08a') => build((k) => { k.add(box(0.34, 0.1, 2.6, 0.03), c, 'hot', {}); k.add(box(0.5, 0.1, 2.9, 0.03), '#3b2c28', 'satin', { y: 0.08 }); }, { cast: false });
/** 隧道口：拱形门面，净宽 w（面朝 −Z） */
export const tunnelMouth = (w = 7) => build((k) => {
  const W = w + 1, C = '#d8c3a0', D = '#8a5a44';
  k.both((q, s) => { q.add(box(2.2, 5.2, 1.6, 0.1), C, 'matte', { x: s * (W + 1.1), y: 2.6 }); q.add(box(2.5, 0.5, 1.9, 0.08), D, 'matte', { x: s * (W + 1.1), y: 5.1 }); q.add(sphere(0.26, 10, 8), '#ffd08a', 'glow', { x: s * (W + 1.1), y: 4.2, z: -0.95 }); });
  const n = 11; for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, y = 7.5 - Math.abs(t) ** 2.4 * 2.1; k.add(box((W * 2) / n + 0.35, 2.5, 1.5, 0.08), i & 1 ? C : '#cbb28c', 'matte', { x: t * W, y: y + 0.5, rz: -t * 0.28 }); }
  k.add(box(W * 2 + 5, 0.6, 2, 0.1), D, 'matte', { y: 9.6 });
  k.add(box(W * 2 + 4.4, 1.8, 1.2, 0.05), C, 'matte', { y: 8.8 });
});
/** 限高杆式的窄巷门楼 */
export const archGate = (w = 12, text = '夜市') => {
  const g = new THREE.Group();
  g.add(build((k) => {
    k.both((q, s) => { q.add(cyl(0.28, 0.32, 5.6, 12), '#c8412a', 'gloss', { x: (s * w) / 2, y: 2.8 }); q.add(box(0.9, 0.5, 0.9, 0.08), '#8a7a68', 'matte', { x: (s * w) / 2, y: 0.25 }); });
    k.add(box(w + 2.4, 0.5, 0.8, 0.08), '#c8412a', 'gloss', { y: 5.5 }); k.add(box(w + 3.4, 0.22, 1.7, 0.08), '#1f6f6b', 'gloss', { y: 6.9 }); k.add(box(w + 1.2, 0.2, 1.1, 0.06), '#ffc23d', 'gloss', { y: 7.12 });
    for (let i = 0; i < 9; i++) k.add(sphere(0.125, 7, 4), '#ffd98a', 'glow', { x: -w / 2 + (i * w) / 8, y: 5.12, z: -0.42 });
  }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshStandardMaterial({ emissive: '#ffffff', emissiveIntensity: 0.5, map: textTex(384, 96, (c, W, H) => { c.fillStyle = '#ffc23d'; c.fillRect(0, 0, W, H); c.strokeStyle = '#8c2417'; c.lineWidth = 8; c.strokeRect(6, 6, W - 12, H - 12); fitText(c, text, W / 2, H / 2 + 3, W - 40, 66, { color: '#8c2417', spacing: 10 }); }) }));
  m.material.emissiveMap = m.material.map; m.position.set(0, 6.2, -0.45); m.rotation.y = Math.PI; g.add(m);
  return g;
};
/** 斜拉桥塔（跨路面），半宽 w */
export const pylon = (w = 9) => build((k) => {
  const C = '#d6452c', D = '#a8331f';
  k.both((q, s) => { q.add(taper(1.5, 34, 2.2, 1.0, 1.4, 0.12), C, 'satin', { x: s * (w + 0.6), y: 13 }); q.add(sphere(0.35, 10, 8), '#ff5a3a', 'hot', { x: s * (w + 0.6), y: 30.3 }); });
  for (const [y, h] of [[8.2, 1.2], [18, 1], [27.5, 1.3]]) k.add(box(w * 2 + 1.6, h, 1.3, 0.1), y < 9 ? D : C, 'satin', { y });
});
/** 一侧的斜拉索扇面：从塔顶到路边，长 L（沿 ±Z 对称） */
export const cables = (L = 72) => build((k) => {
  for (let i = 1; i <= 7; i++) for (const s of [-1, 1]) {
    const a = V(0, 29 - (7 - i) * 1.5, 0), b = V(0, 0.4, (s * L * i) / 14);
    k.add(tube([a, b], 0.07, 1, 5), '#f2dfc0', 'satin');
  }
}, { cast: false });
export const bin = () => build((k) => { k.add(cyl(0.3, 0.34, 0.85, 12), '#1f6f6b', 'satin', { y: 0.43 }); k.add(cyl(0.38, 0.36, 0.12, 12), '#164e4c', 'satin', { y: 0.9 }); k.add(box(0.36, 0.12, 0.05, 0.01), '#f8edd2', 'satin', { y: 0.55, z: 0.33 }); });
export const hydrant = () => build((k) => { k.add(cyl(0.16, 0.2, 0.6, 10), '#ef4a2a', 'gloss', { y: 0.3 }); k.add(sphere(0.18, 10, 7), '#ef4a2a', 'gloss', { y: 0.62 }); k.add(cyl(0.08, 0.08, 0.5, 8), '#ffc23d', 'gloss', { y: 0.42, rz: Math.PI / 2 }); });
export const mailbox = () => build((k) => { k.add(box(0.6, 0.9, 0.55, 0.12), '#c8412a', 'gloss', { y: 0.75 }); for (const x of [-0.2, 0.2]) k.add(box(0.08, 0.35, 0.4, 0.01), '#6b2a20', 'satin', { x, y: 0.17 }); k.add(box(0.4, 0.05, 0.05, 0.01), '#2a1d1a', 'satin', { y: 0.95, z: 0.28 }); });
export const boulder = (v = 0) => build((k) => { const g = new THREE.IcosahedronGeometry(0.95, 0).toNonIndexed(); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = 0.86 + 0.26 * Math.sin(x * 5.1 + v) * Math.cos(z * 4.3 + y * 3); P.setXYZ(i, x * f, y * f * 0.85, z * f); } g.computeVertexNormals(); k.add(g, v ? '#b5673f' : '#a2563a', 'matte', { y: 0.75 }); });
export const bollard = () => build((k) => { k.add(cyl(0.24, 0.28, 0.5, 10), '#2a3a3a', 'satin', { y: 0.25 }); k.add(cyl(0.38, 0.3, 0.18, 10), '#ffc23d', 'satin', { y: 0.58 }); });
export const waterBarrier = (v = 0) => build((k) => { k.add(taper(1.9, 0.95, 0.55, 1.7, 0.24, 0.06), v ? '#fff3d6' : '#ef4a2a', 'satin', { y: 0.48 }); k.add(box(1.5, 0.14, 0.4, 0.02), v ? '#ef4a2a' : '#fff3d6', 'satin', { y: 0.62 }); });
export const arrowBoard = (dir = 1) => build((k) => {
  k.add(box(2.3, 1.3, 0.14, 0.05), '#2a1d1a', 'satin', { y: 1.75 });
  k.add(box(1.2, 0.16, 0.05, 0.01), '#ffb52e', 'hot', { x: dir * 0.1, y: 1.75, z: -0.1 });
  for (const u of [1, -1]) k.add(box(0.7, 0.16, 0.05, 0.01), '#ffb52e', 'hot', { x: -dir * 0.55, y: 1.75 + u * 0.22, z: -0.1, rz: dir * u * -0.72 });
  k.both((q, s) => q.add(box(0.1, 1.15, 0.1, 0.02), '#8a8a82', 'satin', { x: s * 0.8, y: 0.56 }));
});
/** 氮气瓶（可拾取） */
export const nitroBottle = () => build((k) => {
  k.add(lathe([[0, 0], [0.34, 0.02], [0.36, 0.3], [0.36, 1.0], [0.16, 1.24], [0.13, 1.34], [0, 1.36]], 14, 0.03), '#23b0a2', 'paint', { ao: 0 });
  k.add(cyl(0.37, 0.37, 0.24, 14), '#fff3d6', 'glow', { y: 0.62 }); k.add(cyl(0.2, 0.2, 0.16, 10), '#ffc23d', 'glow', { y: 1.42 });
}, { cast: false });
/** 扳手补给（修车） */
export const repairKit = () => build((k) => {
  k.add(box(0.95, 0.66, 0.42, 0.08), '#ef4a2a', 'gloss', { y: 0.45 }); k.add(box(0.5, 0.16, 0.44, 0.02), '#fff3d6', 'glow', { y: 0.45 }); k.add(box(0.16, 0.5, 0.44, 0.02), '#fff3d6', 'glow', { y: 0.45 });
  k.add(tube([V(-0.22, 0.78, 0), V(-0.18, 0.98, 0), V(0.18, 0.98, 0), V(0.22, 0.78, 0)], 0.05, 10, 6), '#2a1d1a', 'satin');
}, { cast: false });
/** 行人（木偶人）。颜色由实例色相乘，所以衣服留白 */
export const pegPerson = () => build((k) => {
  k.add(taper(0.46, 0.62, 0.3, 0.36, 0.24, 0.1), '#ffffff', 'satin', { y: 0.86 });
  k.both((q, s) => { q.add(box(0.17, 0.55, 0.2, 0), '#5a463c', 'satin', { x: s * 0.12, y: 0.28 }); q.add(box(0.13, 0.52, 0.14, 0.05), '#ffffff', 'satin', { x: s * 0.33, y: 1.32, rz: s * -0.5 }); q.add(sphere(0.09, 6, 4), '#f0c39a', 'satin', { x: s * 0.45, y: 1.6 }); });
  k.add(sphere(0.25, 9, 7), '#f0c39a', 'satin', { y: 1.42 }); k.add(sphere(0.262, 9, 7), '#4a3026', 'satin', { y: 1.47, z: -0.035 });
});
/** 给路灯罩上一束看得见的光（夜雾、雨幕里才有）。灯头在 (0, 5.3, 1.2) */
export function lampCone(lamp, k = 0.25) {
  const g = new THREE.Group(), h = 5.2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 2.7, h, 18, 1, true).translate(0, 5.25 - h / 2, 1.2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { k: { value: k }, c: { value: new THREE.Color('#ffc983') } },
    vertexShader: `varying float vH; varying vec3 vN, vV; void main(){ vec4 p = vec4(position, 1.); vec3 n = normal;
      #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      vH = uv.y; vec4 q = modelViewMatrix * p; vN = normalMatrix * n; vV = -q.xyz; gl_Position = projectionMatrix * q; }`,
    fragmentShader: 'varying float vH; varying vec3 vN, vV; uniform float k; uniform vec3 c; void main(){ float d = length(vV), f = abs(dot(normalize(vN), vV / d)); gl_FragColor = vec4(c * k * f * f * (vH * vH * .9 + .1 * vH) * exp(-d * .012) * smoothstep(1.5, 9., d), 1.); }',
  })); c.castShadow = c.receiveShadow = false; g.add(lamp, c); return g;
}
/** 地面光斑（路灯、霓虹、探照灯） */
export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 63);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
export function lightPool(color, size = 9, opacity = 0.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, map: glowTexture(), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.castShadow = false; m.receiveShadow = false;
  return m;
}
/** 斑马线贴花，跨 w 米 */
export function crosswalk(w = 14) {
  const n = Math.floor(w / 1.1), g = new THREE.BufferGeometry(), P = [], I = [];
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.55 + i * 1.1, b = P.length / 3; P.push(x - 0.27, 0, -1.6, x + 0.27, 0, -1.6, x - 0.27, 0, 1.6, x + 0.27, 0, 1.6); I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.receiveShadow = true;
  return m;
}
