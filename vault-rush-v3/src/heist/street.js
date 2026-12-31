// 院外：银行坐落在一个街角。四面有人行道和马路，北边隔街是店面，东西南是邻居的屋顶，院子一圈有路灯和杂物。
// 全部是不可到达的布景：比主场景暗、饱和度低，合成少数几个网格；镜面倒影里不画。
import { VAN_FIT } from '../data/tune/van.js';
import * as THREE from 'three';
import { toyMat } from '../art/materials.js';
import { Kit, quad } from '../art/kit.js';
import { box, cyl, sphere, lathe, taper, extrude, ico, setLite } from './lite.js';
import * as City from '../art/city.js';
import { setCityLook } from '../art/facade.js';
import { timeOf } from '../art/times.js';
import { createTraffic } from '../art/vehicles.js';
import { makeRng } from '../core/util.js';
import { mix, floorLook } from './looks.js';
import { tileSet } from './tiles.js';
import { tileMat, matTier, manhole, dusk, SUB } from './floor.js';
import { Chunks } from './walls.js';
import { bakeStatic } from './pool.js';

const PI = Math.PI, INK = '#2f2a2c', BRASS = '#d9a441';
const TIME = ['dusk', 'sunset', 'night', 'dawn', 'rain', 'sunset'], KEY = ['suburb', 'downtown', 'market', 'downtown', 'downtown', 'downtown'];
const WALLC = [['#c98f6a', '#a8604a', '#7f9a8c', '#d0b48a'], ['#8fa39a', '#c98a62', '#a86a52', '#cdb890'], ['#6a4a62', '#8a4a52', '#4f5f74', '#7a5a4a'], ['#a89c94', '#b98a68', '#7f8c94', '#c4ac8a'], ['#7a8c84', '#8f7a62', '#5f746c', '#a08c70'], ['#a8604a', '#c9a27a', '#7f6a62', '#b98a5c']];
const SIDE = VAN_FIT.bankWalk, ROAD = 5.4, FAR = 46; // 人行道、马路宽度

/** 一座低矮的邻居房：女儿墙、屋面和屋顶上的零碎，朝南一面有门窗雨棚 */
function house(k, r, x0, z0, x1, z1, h, col, night, front) {
  const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, trim = mix(col, '#fff0d8', 0.5), roof = r.pick(['#5f5a5c', '#6b5f58', '#4f5a5c', '#7a5248']), lit = (p = 0.6) => (night && r() < p ? [r.pick(['#ffc060', '#ffae48', '#ffd48a']), [0.6, 0, 0.8]] : ['#34525c', 'glassy']);
  k.add(box(w, h, d, 0.05), col, 'matte', { x, y: h / 2, z }); k.add(box(w - 0.5, 0.04, d - 0.5, 0), roof, 'matte', { x, y: h + 0.02, z, ao: 0 }); for (const s of [1, -1]) { k.add(box(w + 0.16, 0.42, 0.28, 0.04), trim, 'satin', { x, y: h + 0.1, z: z + s * (d / 2 - 0.1) }); k.add(box(0.28, 0.42, d + 0.16, 0.04), trim, 'satin', { x: x + s * (w / 2 - 0.1), y: h + 0.1, z }); }
  for (let i = 1; i < d / 1.6; i++) k.add(box(w - 0.5, 0.02, 0.05, 0), mix(roof, '#1c1416', 0.3), 'matte', { x, y: h + 0.045, z: z0 + i * 1.6, ao: 0 }); // 防水卷材的接缝
  const n = Math.max(2, Math.round((w * d) / 11)); for (let i = 0; i < n; i++) {
    const a = x0 + 1 + r() * Math.max(0.1, w - 2), b = z0 + 0.9 + r() * Math.max(0.1, d - 1.8), t = r.int(0, 6), y = h + 0.04;
    if (t === 0) { k.add(box(1.3, 0.75, 0.9, 0.05), '#b8b4a4', 'satin', { x: a, y: y + 0.42, z: b }); k.add(cyl(0.34, 0.34, 0.06, 14, 0.01), INK, 'satin', { x: a, y: y + 0.82, z: b }); for (let j = 0; j < 3; j++) k.add(box(0.6, 0.02, 0.05, 0), '#8a8a80', 'metal', { x: a, y: y + 0.86, z: b, ry: (j * PI) / 3 }); }
    else if (t === 1) { k.add(lathe([[0, 0], [0.13, 0], [0.13, 0.5], [0.24, 0.56], [0.2, 0.74], [0, 0.78]], 12, 0.01), '#a9aca4', 'metal', { x: a, y, z: b }); }
    else if (t === 2) { k.add(box(1.7, 0.24, 1.2, 0.03), trim, 'satin', { x: a, y: y + 0.12, z: b }); k.add(taper(1.5, 0.4, 1.0, 1.1, 0.12, 0.01), ...lit(0.8), { x: a, y: y + 0.44, z: b, ao: 0 }); }
    else if (t === 3) { k.add(box(1.5, 0.05, 0.95, 0.01), '#22405a', [0.12, 0, 0], { x: a, y: y + 0.36, z: b, rx: 0.42 }); for (let j = -2; j < 3; j++) k.add(box(0.02, 0.06, 0.95, 0), '#9fb4bc', 'metal', { x: a + j * 0.36, y: y + 0.365, z: b, rx: 0.42 }); k.add(box(1.4, 0.4, 0.05, 0), '#8a8a84', 'metal', { x: a, y: y + 0.24, z: b - 0.4 }); }
    else if (t === 4) { for (let j = 0; j < 3; j++) { k.add(box(0.62, 0.28, 0.42, 0.02), '#8a5a3c', 'wood', { x: a - 0.7 + j * 0.7, y: y + 0.14, z: b }); k.add(ico(0.3), j & 1 ? '#5f8a4c' : '#47784a', 'matte', { x: a - 0.7 + j * 0.7, y: y + 0.42, z: b, sy: 0.8 }); } }
    else if (t === 5) { k.add(cyl(0.62, 0.62, 0.9, 16, 0.03), '#9a5f3c', 'wood', { x: a, y: y + 0.75, z: b }); k.add(cyl(0.7, 0.04, 0.34, 16, 0.01), '#5a4a44', 'satin', { x: a, y: y + 1.36, z: b }); for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(box(0.08, 0.34, 0.08, 0), INK, 'satin', { x: a + p * 0.4, y: y + 0.16, z: b + q * 0.4 }); }
    else { k.add(cyl(0.03, 0.02, 1.5, 6, 0), INK, 'satin', { x: a, y: y + 0.75, z: b }); for (let j = 0; j < 3; j++) k.add(box(0.8 - j * 0.2, 0.025, 0.025, 0), '#8a8a84', 'metal', { x: a, y: y + 0.95 + j * 0.22, z: b }); }
  }
  if (!front) return; const m = Math.max(1, Math.round(w / 2.6)), c = r.pick(['#c9472f', '#1f7a74', '#d9962c', '#7a2f4a']);
  for (let i = 0; i < m; i++) { const a = x0 + ((i + 0.5) * w) / m, door = i === (m >> 1); k.add(box(door ? 1.1 : 1.7, door ? 1.7 : 1.05, 0.1, 0.02), trim, 'satin', { x: a, y: door ? 0.86 : 1.05, z: z1 + 0.02 }); k.add(quad(door ? 0.9 : 1.5, door ? 1.55 : 0.85), ...lit(), { x: a, y: door ? 0.84 : 1.05, z: z1 + 0.08, ao: 0 }); }
  for (let i = 0; i < Math.round(w / 0.5); i++) k.add(extrude([[0, 0], [0.75, -0.32], [0.75, -0.24], [0, 0.1]], w / Math.round(w / 0.5) - 0.01, 0), i & 1 ? '#f4e6c8' : c, 'fabric', { x: x0 + ((i + 0.5) * w) / Math.round(w / 0.5), y: Math.min(h - 0.2, 1.95), z: z1 + 0.02, ry: -PI / 2 });
}

/** @returns { group, mats, lamps:[{x,z}] } */
export function buildStreet(S, G, rf, voids = []) {
  const id = S.run.skin, E = S.engine, tier = E.tier, r = makeRng(id * 53 + 11), L = S.light.L, night = id === 2 || id === 4 || id === 0 || L.dark, k3 = new Chunks(Kit, S.level?.blocks?.outside || (tier > 1 ? 24 : 30), { ao: 0.25 }), k = { add: (g, c, s, o = {}) => k3.at(o.x || 0, o.z || 0).add(g, c, s, o) }, junk = [];
  const X0 = G.ox, X1 = -G.ox, Z0 = G.oz, Z1 = -G.oz, v = G.van, xa = X0 - SIDE, xb = X1 + SIDE, za = Z0 - SIDE, zb = Z1 + SIDE, C = WALLC[id], void_ = (cx, cz) => G.at(cx, cz) === ' ';
  // ---- 路面与人行道
  const strips = { r: [], p: [] }, put = (K, x0, z0, x1, z1, y) => strips[K].push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0), RY = VAN_FIT.bankRoad;
  put('r', -FAR, za - ROAD, FAR, za, RY); put('r', -FAR, zb, FAR, zb + ROAD, RY); put('r', xa - ROAD, za, xa, zb, RY); put('r', xb, za, xb + ROAD, zb, RY); put('r', v.x - 4.4, -FAR - 14, v.x + 4.4, za - ROAD, RY); put('r', v.x - 4.4, za, v.x + 4.4, Z0, 0);
  put('p', xa, za, v.x - 4.4, Z0, 0); put('p', v.x + 4.4, za, xb, Z0, 0); put('p', xa, Z0, X0, Z1, 0); put('p', X1, Z0, xb, Z1, 0); put('p', xa, Z1, xb, zb, 0); for (let cz = 0; cz < G.H; cz++) for (let cx = 0; cx < G.W; cx++) if (void_(cx, cz)) put('p', X0 + cx * 2, Z0 + cz * 2, X0 + cx * 2 + 2, Z0 + cz * 2 + 2, 0);
  for (const q of voids) put('p', ...q, 0);
  const zn = za - ROAD, zs = zb + ROAD, xw = xa - ROAD, xe = xb + ROAD; for (const [a, b] of [[-FAR, v.x - 4.4], [v.x + 4.4, FAR]]) put('p', a, zn - 16, b, zn, 0); put('p', -FAR, zs, FAR, zs + 20, 0); put('p', -FAR, za, xw, zb, 0); put('p', xe, za, FAR, zb, 0);
  const wash = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r * a, g * a, b * a, a * 255]), 1, 1); t.needsUpdate = true; junk.push(t); return t; }; // 1×1 痕迹贴图：整体罩一层色
  const F = floorLook(id, S.run.place.pal, S.run.place.id), pv = [mix(C[3], '#b3a698', 0.6), mix(C[3], '#988c82', 0.68), '#ffffff', '#ffffff', '#6a6060'], group = new THREE.Group(), mats = [];
  for (const [K, f] of [['r', F[',']], ['p', { tile: ['paver', pv], rough: 1, metal: 0 }]]) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(strips[K], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(strips[K].map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); const m = tileMat(tileSet(E.renderer, f.tile[0], f.tile[1], K === 'p' ? 512 : SUB[E.quality], tier > 1), K === 'p' ? wash(0, 0, 0, 0) : wash(52, 50, 66, 0.3), [0, 0, 1, 1], f); if (rf && f.strength) rf.apply(m, { strength: f.strength, edge: 0.65, blur: 1.4, gloss: 0.3, warp: 0.5 }); const o = new THREE.Mesh(g, m); o.receiveShadow = true; group.add(o); mats.push(m);
  }
  setLite(0); // 路缘和邻居的房子只在画面边缘露一角，任何档位都不倒角
  // 路缘石、标线、斑马线
  const curbC = mix(C[3], '#c9bca8', 0.6), curb = (x0, z0, x1, z1) => { const w = Math.max(0.18, x1 - x0), d = Math.max(0.18, z1 - z0), n = Math.max(1, Math.round(Math.max(w, d) / 8)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.add(box(w > d ? w / n - 0.03 : w, 0.16, w > d ? d : d / n - 0.03, 0.03), curbC, 'satin', { x: w > d ? x0 + w * t : (x0 + x1) / 2, y: -0.055, z: w > d ? (z0 + z1) / 2 : z0 + d * t }); } };
  curb(xa, za, v.x - 4.4, za); curb(v.x + 4.4, za, xb, za); curb(xa, zb, xb, zb); curb(xa, za, xa, zb); curb(xb, za, xb, zb); curb(-FAR, zn, v.x - 4.4, zn); curb(v.x + 4.4, zn, FAR, zn); curb(-FAR, zs, FAR, zs); curb(xw, za, xw, zb); curb(xe, za, xe, zb); for (const s of [1, -1]) curb(v.x + s * 4.4, zn - 30, v.x + s * 4.4, zn);
  const white = mix('#f4ecd8', '#8a8078', 0.25), ln = (x0, z0, x1, z1, c = white) => k.add((() => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-PI / 2); return g; })(), c, 'matte', { x: (x0 + x1) / 2, y: RY + 0.006, z: (z0 + z1) / 2, ao: 0 });
  for (const zz of [(za + zn) / 2, (zb + zs) / 2]) for (let x = -34; x < 34; x += 2.6) if (zz > 0 || Math.abs(x + 0.7 - v.x) > 6.5) ln(x, zz - 0.06, x + 1.4, zz + 0.06, '#e8b84a'); for (const xx of [(xa + xw) / 2, (xb + xe) / 2]) for (let z = za + 1; z < zb - 1; z += 2.6) ln(xx - 0.06, z, xx + 0.06, z + 1.4, '#e8b84a');
  for (const s of [1, -1]) for (let i = 0; i < 8; i++) ln(v.x + s * 5.5 - 0.9, zn + 0.32 + i * 0.63, v.x + s * 5.5 + 0.9, zn + 0.64 + i * 0.63); for (let i = 0; i < 12; i++) ln(v.x - 4.1 + i * 0.71, zn - 2.3, v.x - 3.76 + i * 0.71, zn - 0.5); for (let i = 0; i < 8; i++) ln(v.x - 0.07, zn - 5.4 - i * 3.4, v.x + 0.07, zn - 3.6 - i * 3.4, '#e8b84a');
  // ---- 北面沿街店面（借撤离路线的楼）
  setCityLook(timeOf(L.dark ? 'night' : TIME[id], KEY[id]), tier); const out = [], bk = City.buildingMesh; for (const s of [1, -1]) { let x = v.x + s * 6.4, i = id + (s > 0 ? 0 : 3); while (Math.abs(x) < Math.max(X1 + 16, 26)) { const b = bk(i++, { key: KEY[id], time: L.dark ? 'night' : TIME[id] }), w = b.userData.size.x; b.position.set(x + (s * w) / 2, 0, zn - 1.9 - b.userData.size.z / 2); out.push(b); x += s * (w + 0.7); } }
  // ---- 邻居屋顶：贴着银行的空格子、东西两侧、南边
  const fill = []; for (let cz = 0; cz < G.H; cz++) for (let cx = 0; cx < G.W; cx++) if (void_(cx, cz) && !fill.some((f) => cx >= f[0] && cx <= f[2] && cz >= f[1] && cz <= f[3])) { let a = cx, b = cz; while (a + 1 < G.W && void_(a + 1, cz)) a++; const row = (q) => { for (let i = cx; i <= a; i++) if (!void_(i, q)) return false; return true; }; while (b + 1 < G.H && row(b + 1)) b++; fill.push([cx, cz, a, b]); }
  let ci = 0; for (const [a, b, c, d] of fill) { const n = Math.max(1, Math.round((c - a + 1) / 5)), x0 = X0 + a * 2, w = ((c - a + 1) * 2) / n; for (let i = 0; i < n; i++) { const L0 = x0 + i * w + 0.35, R0 = x0 + (i + 1) * w - 0.35; if (R0 - L0 > 2 && d > b) house(k, r, L0, Z0 + b * 2 + 0.5, R0, Z0 + d * 2 + 1.2, 2 + r() * 0.7, C[ci++ % 4], night, false); } }
  for (const s of [1, -1]) { let z = za + 0.4; while (z < zb - 2) { const d = Math.min(zb - z, 5.5 + r() * 4); const a = s > 0 ? xe + 1.5 : xw - 1.5 - 9; if (d > 3) house(k, r, a, z, a + 9, z + d - 0.8, 2.2 + r() * 1.6, C[ci++ % 4], night, true); z += d; } }
  { let x = -30; while (x < 30) { const w = 6 + r() * 5; house(k, r, x, zs + 1.6, x + w - 0.8, zs + 10, 1.5 + r() * 0.7, C[ci++ % 4], night, false); x += w; } }
  setLite(tier);
  // ---- 树、路灯、停着的车、街道小品
  const lamps = [], add = (o, x, z, ry = 0, s = 1) => { o = o.root || o; o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(s); o.updateMatrixWorld(true); out.push(o); }, tree = (x, z, s = 0.8) => { add(City.tree(r.int(0, 2)), x, z, r() * 6, s); k.add(box(1.1, 0.1, 1.1, 0.02), curbC, 'satin', { x, y: 0.03, z }); k.add(box(0.9, 0.12, 0.9, 0.02), '#4a3a30', 'matte', { x, y: 0.04, z }); }, lamp = (x, z, ry) => { add(City.streetLamp(), x, z, ry, 0.82); lamps.push({ x, z }); };
  for (const s of [1, -1]) { lamp(v.x + s * 5.6, za + 0.6, s > 0 ? PI / 2 : -PI / 2); for (let x = v.x + s * 9; x > xa + 1 && x < xb - 1; x += s * 5) tree(x, za + 1, 0.68 + r() * 0.18); for (let z = Z0 + 3, i = 0; z < Z1; z += 7, i++) { const x = s > 0 ? xb - 0.75 : xa + 0.75; if (G.marks.E?.some((m) => Math.abs(m.z - z) < 2.4)) continue; if (i & 1) lamp(x, z, s > 0 ? -PI / 2 : PI / 2); else tree(x, z, 0.62 + r() * 0.15); } }
  if (tier > 1) { const cars = [[xa - 1.2, Z0 + 5, 0], [xb + 1.2, Z0 + 9, PI], [v.x - 11, zs - 1.2, PI / 2], [v.x + 8, zs - 1.2, PI / 2], [v.x - 10, zn + 1.2, PI / 2], [xb + 1.2, Z0 + 20, PI]]; cars.forEach(([x, z, ry], i) => { const c = createTraffic(id * 3 + i, { kind: ['sedan', 'taxi', 'wagon', 'pickup', 'sedan', 'van'][(i + id) % 6] }).root; add(c, x, z, ry); c.position.y = RY; }); }
  for (const [x, z] of [[v.x - 7.4, za + 0.5], [xb - 0.6, Z1 - 3]]) { k.add(lathe([[0, 0], [0.17, 0], [0.17, 0.06], [0.11, 0.1], [0.11, 0.46], [0.15, 0.5], [0.12, 0.6], [0, 0.68]], 12, 0.012), '#c9402a', 'paint', { x, y: 0, z }); k.add(cyl(0.06, 0.06, 0.36, 8, 0.012), BRASS, 'brass', { x, y: 0.38, z, rz: PI / 2 }); }
  for (const [x, z, c] of [[v.x + 7.6, za + 0.7, '#2a6a5c'], [v.x + 8.9, za + 0.75, '#8a4a34']]) { k.add(taper(1.15, 0.95, 0.75, 1.3, 0.85, 0.04), c, 'paint', { x, y: 0.52, z }); k.add(box(1.36, 0.09, 0.92, 0.03), INK, 'satin', { x, y: 1.03, z, rx: 0.05 }); for (const s of [1, -1]) k.add(cyl(0.08, 0.08, 0.08, 8, 0.01), INK, 'rubber', { x: x + s * 0.45, y: 0.05, z: z + 0.2, rx: PI / 2 }); }
  for (let i = 0; i < 5; i++) k.add(sphere(0.24, 10, 7), ['#2f3a3c', '#3a3234'][i & 1], [0.3, 0, 0], { x: v.x + 10.1 + (i % 3) * 0.42, y: 0.18 + (i > 2 ? 0.26 : 0), z: za + 0.7 + (i & 1) * 0.3, sy: 0.85 });
  for (const [x, z] of [[v.x + 1.7, zn - 7], [v.x - 9, za - 2], [v.x + 12, zb + 2], [v.x - 7, zb + 3.4]]) manhole({ add: (g, c, s, o) => k3.at(x, z).add(g, c, s, o) }, x, z, RY);
  // 南墙根的一排花箱与长椅：矮于 0.7m，不挡金库
  for (let x = X0 + 1.6, i = 0; x < X1 - 1; x += 3.1, i++) { if (i % 3 === 2) { k.add(box(1.7, 0.07, 0.42, 0.02), '#8a5a3c', 'wood', { x, y: 0.42, z: zb - 0.55 }); for (const s of [1, -1]) k.add(box(0.08, 0.4, 0.4, 0.015), INK, 'satin', { x: x + s * 0.68, y: 0.2, z: zb - 0.55 }); continue; } const z = Z1 - 0.1; k.add(box(2.5, 0.4, 0.62, 0.04), mix(C[1], '#3a302e', 0.35), 'satin', { x, y: 0.2, z }); k.add(box(2.6, 0.07, 0.72, 0.02), curbC, 'satin', { x, y: 0.4, z }); for (let j = 0; j < 6; j++) k.add(ico(0.27 + r() * 0.06), ['#4a7a44', '#5f8f4c', '#3f6a48'][(i + j) % 3], 'matte', { x: x - 1 + j * 0.4, y: 0.52, z: z + (r() - 0.5) * 0.12, sy: 0.75 }); for (let j = 0; j < 7; j++) k.add(sphere(0.055, 6, 4), ['#f2b13c', '#e2583c', '#f6e6d0'][(i + j) % 3], 'satin', { x: x - 1.05 + r() * 2.1, y: 0.7 + r() * 0.06, z: z + (r() - 0.5) * 0.36, ao: 0 }); }
  for (let x = X0 + 6; x < X1; x += 9) { k.add(box(0.9, 0.02, 0.5, 0), '#3a3a3e', 'metal', { x, y: 0.008, z: zb - 1.3, ao: 0 }); for (let j = 0; j < 5; j++) k.add(box(0.05, 0.024, 0.4, 0), '#1a1a1e', 'matte', { x: x - 0.32 + j * 0.16, y: 0.012, z: zb - 1.3, ao: 0 }); }
  // 出入口岗亭与抬起的栏杆
  { const x = v.x + 6.2, z = Z0 - 0.95; k.add(box(1.3, 0.9, 1.2, 0.04), '#d9d0ba', 'satin', { x, y: 0.45, z }); k.add(box(1.2, 0.7, 1.1, 0.02), night ? '#ffd48a' : '#4a7078', night ? [0.4, 0, 0.7] : 'glassy', { x, y: 1.22, z }); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(box(0.09, 0.8, 0.09, 0.01), '#d9d0ba', 'satin', { x: x + a * 0.6, y: 1.24, z: z + b * 0.55 }); k.add(box(1.6, 0.13, 1.5, 0.04), '#c9402a', 'paint', { x, y: 1.66, z }); k.add(box(0.26, 0.95, 0.26, 0.03), '#ffbe34', 'paint', { x: v.x + 4.85, y: 0.48, z }); const q = k3.at(v.x + 4.8, z); q.at({ x: v.x + 4.85, y: 0.9, z, rz: 1.28 }, () => { for (let i = 0; i < 8; i++) q.add(box(0.44, 0.1, 0.06, 0.01), i & 1 ? '#d9402a' : '#fbf2dc', 'paint', { x: 0.22 + i * 0.44 }); }); }
  const baked = bakeStatic(out, { size: tier > 1 ? 24 : 30, name: 'street', toyMat, toySize: S.level?.blocks?.outside }); group.add(baked, ...k3.meshes()); group.traverse((o) => { if (o.isMesh && tier < 2) o.castShadow = false; });
  return { group, mats, lamps, alarm(a) { dusk(mats[0], a, 0.35); dusk(mats[1], a, 0.6); }, quality(t) { matTier(mats[0], F[','].wet, t, E.renderer); matTier(mats[1], 0, t, E.renderer); }, dispose() { junk.forEach((t) => t.dispose()); } };
}
