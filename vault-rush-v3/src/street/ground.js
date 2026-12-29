// 地面：石板、猫爪印圆盘、车库引道、斑马线都是真的小平面，凑近看也不糊；上头再盖一层半透明的“脏”（水渍、油污、墙脚的暗）。按档位从破旧画到干净。
import { THREE, LY, quad, box, extrude, cyl, H, PI, makeRng, L, text } from './kit.js';
import { VAN_FIT as ROAD_Y } from '../data/tune/van.js';
import { FIXED, SHOP_AT } from '../data/town.js';
import { Grp, Chunk } from './chunk.js';

const [CX, CZ] = FIXED.cat.at, ROAD = 10.6, WEST = -9, NORTH = -8, EAST = 31, K = 1.36; // K：楼房材质会把贴地的东西压暗，这里补回来
const hsl = (h, s, l) => new THREE.Color().setHSL(h / 360, s / 100, l / 100, THREE.SRGBColorSpace).getStyle(), mix = (a, b, t) => a + (b - a) * t;
const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-H), O = { ao: 0, k: K, cast: false };
/** 圆环上的一瓣 */
const wedge = (r0, r1, a0, a1, n = 2) => { const g = new THREE.RingGeometry(r0, r1, n, 1, a0, a1 - a0); g.rotateX(-H); return g; };
/** 这一档的地面有多旧：1 全旧 → 0 全新 */
export const wearOf = (tier) => [1, 1, 0.55, 0.16, 0, 0][tier];

export function groundChunk(atlas, tier) {
  const c = new Grp(atlas, { lv: 3, seed: 41, ao: 0 }), w = wearOf(tier), r = makeRng(41), G = SHOP_AT.gallery; c.r = r;
  const base = [mix(33, 34, w), mix(27, 9, w), mix(59, 47, w)], put = (g, col, x, y, z, o) => c.add(g, col, 'matte', { x, y, z, d: 0, ...O, ...o }), S = { d: LY.concrete };
  // 垫底的一整片（石板缝里露出来的就是它）；画廊下台阶那块要留洞
  const under = hsl(base[0], base[1], base[2] - 17), gx0 = G.at[0] - G.w / 2 + 0.2, gx1 = G.at[0] - 0.25, gz = NORTH - 2.3;
  for (const [x0, x1, z0, z1] of [[-60, gx0, -40, ROAD], [gx1, 90, -40, ROAD], [gx0, gx1, NORTH, ROAD], [gx0, gx1, -40, gz]]) put(flat(x1 - x0, z1 - z0), under, (x0 + x1) / 2, 0, (z0 + z1) / 2, { ...S });
  // 石板：错缝，大小、深浅各不一样；旧的时候有裂的、有翘边的
  const slab = (x, z, sw, sd) => {
    const l = base[2] + (r() - 0.5) * mix(9, 13, w), col = hsl(base[0] + (r() - 0.5) * 12, Math.max(2, base[1] + (r() - 0.5) * 8), l), broke = r() < w * 0.1, lift = broke ? 0.012 : 0;
    put(flat(sw - 0.04, sd - 0.04), col, x + sw / 2, 0.006 + lift, z + sd / 2, { ...S, rx: broke ? 0.015 : 0, rz: broke ? -0.012 : 0 });
    if (!c.lite) put(flat(sw - 0.1, 0.028), hsl(base[0], base[1], l + 7), x + sw / 2, 0.0075 + lift, z + 0.035); // 上沿一线亮边
    if (broke) for (let j = 0, X = x + sw * (0.3 + r() * 0.4), Z = z + 0.03; j < 3; j++) { const nx = X + (r() - 0.5) * 0.24, nz = Z + (sd - 0.06) / 3; put(flat(0.022, Math.hypot(nx - X, nz - Z)), '#3a302c', (X + nx) / 2, 0.021, (Z + nz) / 2, { ry: Math.atan2(nx - X, nz - Z) }); X = nx; Z = nz; }
  };
  const row = (z, x0, x1, sd) => { let x = x0 - r() * 0.8; while (x < x1) { let sw = 0.85 + r() * 0.75; const a = Math.max(x, x0), b = Math.min(x + sw, x1); if (b - a > 0.1 && !(b < -1.4 && z > 2.6) && Math.hypot(Math.max(0, Math.abs((a + b) / 2 - CX) - (b - a) / 2), z + sd / 2 - CZ) < 60 && !inDisc(a, b, z, sd)) slab(a, z, b - a, sd); x += sw; } };
  const SD = 0.74; for (let z = NORTH; z < ROAD - 0.3; z += SD) row(z, z > 2.5 ? -1.3 : WEST, 27, SD); for (let z = NORTH - 6; z < NORTH - 0.1; z += SD) row(z, 16.8, 27, SD);
  // 圆盘：一圈圈铺地，外圈 16 只猫爪印
  const mu = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), w).getStyle(), col = { a: mu('#b5533a', '#7d6f63'), b: mu('#e9cf9e', '#8f8272'), b2: mu('#e2c48f', '#887b6b'), c: mu('#2f7a72', '#6a6a60'), d: mu('#e2bf86', '#85786a'), p: mu('#b5533a', '#6a5c50') }, DS = { ...S };
  const ringOf = (r0, r1, n, f, y) => { for (let i = 0; i < n; i++) c.add(wedge(r0, r1, (i / n) * PI * 2, ((i + 1) / n) * PI * 2, n > 40 ? 1 : 2), f(i), 'matte', { x: CX, y, z: CZ, ...DS, ...O }); };
  ringOf(5.55, 5.72, 48, () => col.c, 0.012); ringOf(4.28, 5.55, 48, (i) => (i & 1 ? col.b : col.b2), 0.012); ringOf(4.14, 4.28, 48, () => col.a, 0.012); ringOf(3.35, 4.14, 32, (i) => (i & 1 ? col.a : col.d), 0.012); ringOf(3.22, 3.35, 48, () => col.c, 0.012); ringOf(2.4, 3.22, 32, (i) => (i & 1 ? col.b : col.b2), 0.012);
  const pad = (x, z, a, b, rot, t) => c.add(new THREE.CircleGeometry(1, 10).rotateX(-H), col.p, 'matte', { x, y: 0.018, z, ry: rot, sx: a, sz: b, d: 0, ...O, k: K * t });
  for (let i = 0; i < 16; i++) { const a = (i * PI) / 8 + 0.1, X = CX + Math.sin(a) * 4.92, Z = CZ + Math.cos(a) * 4.92, t = 0.92 + (i % 3) * 0.06, q = (x, z) => [X + x * Math.cos(a) + z * Math.sin(a), Z - x * Math.sin(a) + z * Math.cos(a)]; pad(...q(0, -0.08), 0.21, 0.17, a, t); for (const [x, z] of [[-0.25, 0.1], [-0.09, 0.24], [0.09, 0.24], [0.25, 0.1]]) pad(...q(x, z), 0.075, 0.1, a, t); }
  // 店门口的下水沟、两只井盖
  const gut = hsl(base[0], base[1], base[2] - 12); put(flat(EAST + 9, 0.2), gut, 11, 0.016, NORTH + 0.14, S); put(flat(0.2, 10.4), gut, WEST + 0.14, 0.016, -2.8, S); for (let i = 0; i < 12; i++) { put(flat(0.5, 0.13), '#4a4240', -7.4 + i * 2.1, 0.019, NORTH + 0.14); }
  for (const [x, z] of [[8.6, 6.9], [-3.4, -1.9]]) { c.add(cyl(0.36, 0.36, 0.02, 18, 0), '#6a625c', 'satin', { x, y: 0.016, z, ...O }); for (let i = -2; i < 3; i++) put(flat(0.5 - Math.abs(i) * 0.08, 0.035), '#4a4440', x, 0.029, z + i * 0.11); }
  // 车库门前：水泥引道 + 黄黑线
  const ap = mu('#a09488', '#79736c'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) put(flat(1.85, 1.96), ap, WEST + 0.96 + i * 1.9, ROAD_Y.apron, 3.5 + j * 2.02, { ...S, k: K * (0.94 + r() * 0.1) });
  const Y = mu('#ffc23d', '#9a8d62'), B = mu('#3a3030', '#4e4844'), hazard = (x, z, len, dir) => { for (let i = 0, n = Math.round(len / 0.22); i < n; i++) { const e = len / n, a = i * e, s = 0.11, p = dir ? [[0, a - s], [0, a + e - s], [0.24, a + e + s], [0.24, a + s]] : [[a - s, 0], [a + e - s, 0], [a + e + s, 0.24], [a + s, 0.24]]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(([X, Z]) => [X, 0, Z]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex(dir ? [0, 1, 2, 0, 2, 3] : [0, 3, 2, 0, 2, 1]); put(g, i & 1 ? B : Y, x, 0.02, z); } };
  hazard(-8.7, 2.6, 7.2, 0); hazard(-1.6, 2.75, 7.6, 1);
  // 马路、路牙、虚线、斑马线
  const rd = mu('#75727a', '#5c5a58'); put(flat(150, 28), rd, 15, ROAD_Y.asphalt, ROAD + 14, { d: LY.asphalt }); /* 往南多铺出去：低机位（回家、庙会）看得到路那边，别露出底 */ const kb = mu('#d6c8ae', '#8a857e');
  for (let x = -17; x < 40; x += 1.15) if (!(x > -9.6 && x < 5.2)) c.add(box(1.11, 0.09, 0.26, 0.02), kb, 'matte', { x: x + 0.55, y: 0.045, z: ROAD + 0.08, d: LY.concrete, ao: 0.1, k: K * (0.95 + r() * 0.08), cast: false });
  const ln = mu('#f6e9cc', '#a39c8c'); for (let x = -16; x < 40; x += 2.6) put(flat(1.5, 0.15), ln, x, 0.012, ROAD + 3.6, S); for (let i = 0; i < 7; i++) put(flat(0.5, 5.6), ln, 0.62 + i * 0.86, 0.013, ROAD + 3.35, { ...S, k: K * (0.96 + r() * 0.08) });
  c.at({ x: 9.4, y: 0.014, z: ROAD + 2.0, rx: -H }, () => c.face('slow', 2.6, 1.0, (g, W, q) => text(g, L('慢', 'SLOW'), W / 2, q / 2, W, 0.9, 'rgba(246,233,204,.86)'), {}, 0, 0.8)); // 路面上刷的“慢”
  // 荒街的枯叶纸屑；庙会的彩纸
  const n = tier < 2 ? 90 : tier < 3 ? 34 : tier === 5 ? 260 : 0, C = tier === 5 ? ['#ef4a2a', '#ffc23d', '#fff1cf', '#2fa39a', '#ff8a5a'] : ['#d8cfb8', '#b9a888', '#9a5a3c', '#c9bfa8', '#7a8a84'];
  for (let i = 0; i < n; i++) { const x = tier === 5 ? CX + (r() - 0.5) * 24 : -8.5 + r() * 27, z = tier === 5 ? CZ + (r() - 0.45) * 15 : -7.4 + r() * 17; if (Math.hypot(x - CX, z - CZ) < 2.9 || z > ROAD + 2) continue; put(flat(0.09 + r() * 0.08, 0.05 + r() * 0.05), r.pick(C), x, 0.024 + r() * 0.012, z, { ry: r() * 6, rx: (r() - 0.5) * 0.3 }); }
  const ch = new Chunk('ground', c, { kind: 'ground' }); ch.meshes.forEach((m) => { m.renderOrder = 3; }); /* 地面铺满半个屏幕、上色又最贵，所以排在街上东西后面画：被挡住的那些像素就不用算了 */ ch.dirt = dirt(w); ch.group.add(ch.dirt); ch.meshes.push(ch.dirt);
  const dispose = ch.dispose.bind(ch); ch.dispose = () => { ch.dirt.userData.map.dispose(); dispose(); }; void extrude; void quad; return ch;
}
const inDisc = (a, b, z, d) => { let far = 0; for (const x of [a, b]) for (const q of [z, z + d]) far = Math.max(far, Math.hypot(x - CX, q - CZ)); return far < 5.6; };

let DIRT = null; // 全街就这一份材质，换档只换贴图：跟着地面一起放掉的话，着色器每换一档就得重编一次
const dirtMat = (map) => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, fog: false, toneMapped: false }); m.userData.shared = true; return m; };
/** 盖在最上面的一层“脏”，乘在地面上：水渍、油污、墙脚的暗、车轮印。软的东西，1024 就够 */
function dirt(w) {
  const X0 = -10, Z0 = -8.6, DW = 38, DH = 20.6, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 560; const g = cv.getContext('2d'), r = makeRng(9); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 560); g.scale(1024 / DW, 560 / DH); g.translate(-X0, -Z0);
  const blot = (x, z, R, a, c = '70,52,44') => { const q = g.createRadialGradient(x, z, 0, x, z, R); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.7, `rgba(${c},${a * 0.6})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, z - R, R * 2, R * 2); };
  const edge = (x0, z0, x1, z1, W, H2, a) => { const q = g.createLinearGradient(x0, z0, x1, z1); q.addColorStop(0, `rgba(52,34,34,${a})`); q.addColorStop(1, 'rgba(52,34,34,0)'); g.fillStyle = q; g.fillRect(Math.min(x0, x1), Math.min(z0, z1), W, H2); };
  edge(0, -8.05, 0, -6.6, 1, 1, 0); { const q = g.createLinearGradient(0, -8.05, 0, -6.4); q.addColorStop(0, 'rgba(52,34,34,.5)'); q.addColorStop(1, 'rgba(52,34,34,0)'); g.fillStyle = q; g.fillRect(-9, -8.05, 25.8, 1.65); } { const q = g.createLinearGradient(-9.05, 0, -7.5, 0); q.addColorStop(0, 'rgba(52,34,34,.5)'); q.addColorStop(1, 'rgba(52,34,34,0)'); g.fillStyle = q; g.fillRect(-9.05, -8, 1.55, 18.5); }
  blot(CX, CZ, 3.9, 0.34); for (let i = 0; i < 26; i++) blot(-8 + r() * 28, -7 + r() * 17, 0.6 + r() * 1.6, 0.05 + r() * 0.08); for (let i = 0; i < Math.round(50 * w); i++) blot(-8 + r() * 28, -7 + r() * 19, 0.5 + r() * 1.7, 0.14 + r() * 0.2, '44,38,38');
  for (let i = 0; i < 5; i++) blot(-6.6 + r() * 4, 4 + r() * 5, 0.3 + r() * 0.5, 0.25, '40,34,40'); g.strokeStyle = 'rgba(46,38,42,.16)'; g.lineWidth = 0.24; for (const s of [-0.75, 0.75]) { g.beginPath(); g.moveTo(-8.6, 6.4 + s); g.quadraticCurveTo(-3, 7.6 + s, 1.6 + s, 9.2); g.quadraticCurveTo(3.2 + s, 10.6, 4 + s, 12); g.stroke(); } // 车库开出来的车辙
  if (w > 0.2) for (let i = 0; i < 130 * w; i++) { g.fillStyle = `rgba(${96 + r() * 30},${108 + r() * 30},66,${0.5 * w})`; g.beginPath(); g.ellipse(-8.8 + r() * 28, -7.8 + r() * 18, 0.05 + r() * 0.14, 0.04 + r() * 0.07, r() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH).rotateX(-H), DIRT ||= dirtMat(t)); m.userData.map = DIRT.map = t; m.onBeforeRender = () => { DIRT.map = t; }; m.position.set(X0 + DW / 2, 0.04, Z0 + DH / 2); m.renderOrder = -1; m.name = 'dirt'; return m;
}
