// 街道上的生活痕迹：长椅、花箱、电话亭、报刊亭、小摩托、电线杆、干草卷、缆绳……只在高画质起摆放，不参与碰撞。
// 用自己的随机数，不动关卡的那一串，路线和障碍与低画质完全一致。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, taper, tube, quad } from '../art/kit.js';
import { cityMesh as city } from '../art/buildings.js';
import { CELL } from '../art/facade.js';
import { D } from '../art/detail.js';
import { makeRng } from '../core/util.js';
import { CHUNK } from './routes.js';

const L = Math.PI / 2, INK = '#2c3438', CREAM = '#f3e6c8', IRON = '#33484a', V = (x, y, z) => new THREE.Vector3(x, y, z);
const toy = (fn, cast = true) => { const k = new Kit(); fn(k); return k.mesh({ cast }); };
const bush = (k, x, y, z, r, c) => { k.add(new THREE.IcosahedronGeometry(r, 1), c, 'matte', { x, y, z, sy: 0.82, ao: 0.6 }); };

export const MODEL = {
  bench: () => toy((k) => { for (const s of [-0.8, 0.8]) { k.add(box(0.08, 0.45, 0.5, 0), IRON, 'satin', { x: s, y: 0.22 }); k.add(box(0.08, 0.5, 0.07, 0), IRON, 'satin', { x: s, y: 0.68, z: -0.25, rx: -0.2 }); } for (let i = 0; i < 3; i++) k.add(box(2, 0.06, 0.14, 0), '#b5713c', 'wood', { y: 0.47, z: -0.16 + i * 0.17 }); for (let i = 0; i < 2; i++) k.add(box(2, 0.13, 0.05, 0), '#b5713c', 'wood', { y: 0.68 + i * 0.18, z: -0.24 - i * 0.04, rx: -0.2 }); }),
  planter: () => city((k) => { k.add(taper(1.5, 0.55, 0.7, 1.7, 0.84, 0.04), '#cbb894', 'matte', { y: 0.28 }); for (let i = 0; i < 3; i++) bush(k, -0.5 + i * 0.5, 0.72, 0, 0.38, ['#5d8f4c', '#76a352', '#4f7f4a'][i]); for (let i = 0; i < 9; i++) k.add(sphere(0.08, 5, 3), ['#ff7a4a', '#ffd04a', '#fff0d0'][i % 3], 'satin', { x: -0.7 + i * 0.175, y: 0.98 + (i % 3) * 0.07, z: 0.16 - (i % 2) * 0.3, ao: 0 }); }, { '#cbb894': D.concrete }),
  meter: () => toy((k) => { k.add(cyl(0.05, 0.05, 1.1, 6, 0), IRON, 'satin', { y: 0.55 }); k.add(cyl(0.13, 0.15, 0.32, 8, 0.02), '#8fa3a4', 'metal', { y: 1.22 }); k.add(sphere(0.15, 8, 5), '#8fa3a4', 'metal', { y: 1.38, sy: 0.7 }); k.add(quad(0.15, 0.1), CREAM, 'lit', { y: 1.36, z: 0.14 }); }),
  booth: () => city((k) => { for (const x of [-0.46, 0.46]) for (const z of [-0.46, 0.46]) k.add(box(0.1, 2.4, 0.1, 0), '#c8391f', 'satin', { x, y: 1.2, z }); k.add(box(1.1, 0.34, 1.1, 0.05), '#c8391f', 'satin', { y: 2.5 }); k.add(box(1.02, 0.6, 1.02, 0.02), '#c8391f', 'satin', { y: 0.3 }); for (let i = 0; i < 4; i++) k.cell(CELL.dark(1), 0.82, 1.65, '#dff0e4', [0.1, 0, 0.35], { x: Math.sin(i * L) * 0.47, y: 1.45, z: Math.cos(i * L) * 0.47, ry: i * L }); for (let i = 0; i < 4; i++) k.add(quad(0.8, 0.2), '#fff2d0', 'warm', { x: Math.sin(i * L) * 0.556, y: 2.5, z: Math.cos(i * L) * 0.556, ry: i * L }); }),
  kiosk: () => city((k) => { k.add(box(2.6, 2.3, 1.3, 0.04), '#1f7a74', 'satin', { y: 1.15 }); k.cell(CELL.shop(6), 2.2, 1.15, '#fff', [0.5, 0, 0.6], { y: 1.5, z: 0.66 }); k.add(box(2.7, 0.1, 0.5, 0), CREAM, 'satin', { y: 0.86, z: 0.85 }); for (let i = 0; i < 6; i++) k.cell(CELL.post(i), 0.34, 0.48, '#fff', 'satin', { x: -0.95 + i * 0.38, y: 0.5, z: 0.665 }); for (let i = 0; i < 8; i++) k.add(box(0.36, 0.06, 1.0, 0), i & 1 ? CREAM : '#dd4a2c', 'cloth', { x: -1.26 + i * 0.36, y: 2.34, z: 0.95, rx: 0.32 }); k.add(box(2.8, 0.14, 1.5, 0.03), '#dd4a2c', 'satin', { y: 2.4 }); for (const s of [-1, 1]) k.cell(CELL.post(s + 3), 0.8, 1.2, '#fff', 'satin', { x: s * 1.305, y: 1.3, ry: s * L }); }),
  scooter: () => toy((k) => { for (const z of [-0.55, 0.55]) k.add(cyl(0.24, 0.24, 0.12, 10, 0.02), '#241f22', 'rubber', { y: 0.24, z, rz: L }); k.add(box(0.34, 0.12, 0.7, 0.03), '#e9dcbc', 'gloss', { y: 0.34 }); k.add(taper(0.38, 0.5, 0.75, 0.3, 0.6, 0.08), '#e2502c', 'gloss', { y: 0.55, z: -0.42 }); k.add(box(0.32, 0.1, 0.72, 0.04), '#3a2622', 'leather', { y: 0.84, z: -0.36 }); k.add(taper(0.42, 0.72, 0.14, 0.34, 0.1, 0.04), '#e2502c', 'gloss', { y: 0.68, z: 0.44, rx: -0.22 }); k.add(tube([V(-0.32, 1.08, 0.28), V(0, 1.05, 0.38), V(0.32, 1.08, 0.28)], 0.03, 5, 5), '#aab4b0', 'chrome'); k.add(sphere(0.1, 7, 5), '#ffe9b8', 'satin', { y: 0.98, z: 0.5 }); }),
  board: () => city((k) => { for (const s of [1, -1]) { k.add(box(0.7, 1.05, 0.05, 0), '#8a5230', 'satin', { y: 0.52, z: s * 0.18, rx: -s * 0.22 }); k.cell(CELL.post(s > 0 ? 4 : 3), 0.56, 0.84, '#fff', 'satin', { y: 0.54, z: s * 0.215, rx: -s * 0.22, ry: s > 0 ? 0 : Math.PI }); } }),
  crates: () => toy((k) => { for (const [x, y, z, r] of [[0, 0.25, 0, 0.1], [0.66, 0.25, 0.1, -0.2], [0.3, 0.76, 0.05, 0.3]]) { k.at({ x, y, z, ry: r }, () => { k.add(box(0.6, 0.5, 0.5, 0.02), '#b9824a', 'wood', {}); for (const e of [-0.17, 0.17]) k.add(box(0.63, 0.07, 0.53, 0), '#8f5c30', 'wood', { y: e }); }); } }),
  pole: () => toy((k) => { k.add(cyl(0.17, 0.11, 9, 8, 0), '#6b4a38', 'wood', { y: 4.5 }); for (const y of [8.2, 7.3]) { k.add(box(2.4, 0.14, 0.14, 0), '#5c3f30', 'wood', { y }); for (const x of [-1.05, -0.4, 0.4, 1.05]) k.add(cyl(0.05, 0.07, 0.18, 6, 0), '#7fb5ac', 'gloss', { x, y: y + 0.15 }); } k.add(cyl(0.26, 0.26, 0.9, 9, 0.03), '#8f9a94', 'satin', { x: 0.32, y: 6.4 }); }),
  wire: () => { const P = [], I = [], S = [[-1.05, 8.45, 0.9], [-0.4, 8.45, 1.05], [0.4, 8.45, 0.95], [1.05, 7.55, 1.15], [-1.05, 7.55, 1.2]], n = 8; for (const [x, y, sag] of S) for (let i = 0; i < n; i++) { const q = (t) => [x, y - sag * 4 * t * (1 - t), t], [a, b] = [q(i / n), q((i + 1) / n)], o = P.length / 3; for (const [p, e] of [[a, 0.018], [a, -0.018], [b, -0.018], [b, 0.018]]) P.push(p[0], p[1] + e, p[2]); I.push(o, o + 1, o + 2, o, o + 2, o + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#2a2224', side: THREE.DoubleSide })); m.castShadow = false; return m; },
  tlight: () => toy((k) => { k.add(cyl(0.12, 0.09, 6.2, 8, 0), IRON, 'satin', { y: 3.1 }); k.add(tube([V(0, 6, 0), V(0, 6.4, 0.8), V(0, 6.45, 4.6)], 0.07, 8, 6), IRON, 'satin'); for (const z of [3, 4.6]) { k.add(box(0.34, 1.15, 0.36, 0.05), '#e0a52c', 'satin', { y: 5.8, z }); for (let i = 0; i < 3; i++) { k.add(cyl(0.11, 0.11, 0.04, 9, 0), ['#5a1a12', '#7a5a12', '#4affb0'][i], i === 2 ? 'glow' : 'gloss', { x: 0.18, y: 6.15 - i * 0.34, z, rz: L }); k.add(box(0.14, 0.03, 0.26, 0), INK, 'satin', { x: 0.24, y: 6.29 - i * 0.34, z }); } } }),
  hay: () => toy((k) => { k.add(cyl(0.85, 0.85, 1.4, 14, 0.06), (x, y, z) => new THREE.Color('#d9b04a').multiplyScalar(0.86 + 0.2 * Math.abs(Math.sin(Math.hypot(y, z) * 16))), 'fabric', { y: 0.85, rz: L }); }),
  fence: () => toy((k) => { for (const z of [-2, 0, 2]) k.add(box(0.14, 1.15, 0.14, 0), '#efe4c8', 'wood', { y: 0.57, z }); for (const y of [0.45, 0.9]) k.add(box(0.06, 0.13, 4, 0), '#efe4c8', 'wood', { y }); }),
  shrub: () => toy((k) => { bush(k, 0, 0.4, 0, 0.7, '#6f9a4a'); bush(k, 0.7, 0.28, 0.25, 0.48, '#85ab52'); bush(k, -0.55, 0.26, 0.3, 0.5, '#5c8a48'); }),
  dry: () => toy((k) => { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.1; k.add(cyl(0.07, 0.01, 0.7 + (i % 4) * 0.16, 4, 0), ['#a8a04a', '#c9b05a', '#8a8f48'][i % 3], 'matte', { x: Math.cos(a) * r, y: 0.34, z: Math.sin(a) * r, rz: -Math.cos(a) * 0.6, rx: Math.sin(a) * 0.6 }); } }),
  barrels: () => toy((k) => { [[0, 0, '#c8472c'], [0.72, 0.12, '#2a7f7a'], [0.34, 0.66, '#d9a03a']].forEach(([x, z, c]) => { k.add(cyl(0.32, 0.32, 0.92, 12, 0.03), c, 'satin', { x, y: 0.46, z }); for (const y of [0.3, 0.62]) k.add(cyl(0.34, 0.34, 0.05, 12, 0), c, 'satin', { x, y, z, k: 0.7 }); k.add(cyl(0.27, 0.27, 0.02, 12, 0), INK, 'satin', { x, y: 0.925, z }); }); }),
  rope: () => toy((k) => { for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.42 - i * 0.03, 0.07, 6, 16), i & 1 ? '#c9a66a' : '#b8935a', 'knit', { y: 0.08 + i * 0.12, rx: L }); }),
  pallet: () => toy((k) => { for (let i = 0; i < 5; i++) { for (const y of [0.05, 0.22]) k.add(box(0.2, 0.04, 1.1, 0), '#b58a54', 'wood', { x: -0.48 + i * 0.24, y }); } for (const z of [-0.45, 0, 0.45]) k.add(box(1.16, 0.12, 0.1, 0), '#9a7040', 'wood', { y: 0.135, z }); k.add(box(1.0, 0.75, 0.95, 0.06), '#8fa89c', 'cloth', { y: 0.63 }); for (const x of [-0.25, 0.25]) k.add(box(0.05, 0.77, 0.97, 0), '#e8a83a', 'satin', { x, y: 0.63 }); }),
  brail: () => toy((k) => { for (const z of [-1.95, 0]) k.add(box(0.1, 0.8, 0.14, 0), '#c8412a', 'satin', { y: 0.4, z }); for (const y of [0.42, 0.78]) k.add(box(0.07, 0.07, 4.02, 0), '#f0dfba', 'satin', { y }); }, false),
  stack: () => city((k) => { let y = -1; for (const [r, h, c] of [[7, 5, '#96604a'], [5.6, 6, '#ad7350'], [4.4, 5.5, '#a36a4a'], [3.6, 3.4, '#c99a6c']]) { const g = cyl(r, r * 0.86, h, 9, 0.2); k.add(g, c, 'matte', { x: r * 0.06, y: y + h / 2, ry: r, sz: 0.8 }); y += h - 0.2; } }, { '#96604a': D.rock, '#ad7350': D.rock, '#a36a4a': D.rock, '#c99a6c': D.rock }),
  grate: () => { const g = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-L), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#4a4038', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.receiveShadow = true; return m; },
};
/** 每条路线用到的小物与容量 */
const SET = {
  suburb: { bench: 12, meter: 0, planter: 14, pole: 12, wire: 12, grate: 60, board: 12 }, downtown: { bench: 16, meter: 50, planter: 24, booth: 8, kiosk: 8, grate: 60, board: 16, tlight: 8 },
  market: { scooter: 30, board: 24, crates: 30, planter: 12 }, highway: { hay: 40, fence: 90, shrub: 50, dry: 50 }, harbor: { barrels: 24, rope: 30, pallet: 24 }, canyon: { dry: 70, brail: 170, stack: 6 },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3();

export class Deco {
  constructor(props, track, route, seed, crossAt) {
    Object.assign(this, { P: props, T: track, key: route.key, rng: makeRng((seed ^ 0x5bd1e995) >>> 0), crossAt }); this.on = SET[route.key] || {};
    for (const n in this.on) if (this.on[n]) props.def('d_' + n, MODEL[n], this.on[n], n === 'wire' || n === 'brail' || n === 'scooter' || n === 'board' ? { cast: false } : undefined);
  }
  dress(ci, list, zone) {
    const s0 = ci * CHUNK, { P, T, rng, key } = this, cross = this.crossAt(ci), put = (n, s, ...a) => { if (this.rail === undefined || Math.abs(s - this.rail) > 6.5) P.put(list, 'd_' + n, s, ...a); }, free = (s) => !(cross && s % CHUNK > 7 && s % CHUNK < 29);
    if (zone === 'street') {
      const edge = (n, s, sd, off, yaw = -sd * L) => { if (free(s)) put(n, s, sd * (T.half(s) + off), 0.18, yaw); };
      if (key === 'suburb') {
        put('pole', s0 + 2, -(T.half(s0 + 2) + 4.2), 0.15, 0); T.pos(s0 + 2, -(T.half(s0 + 2) + 4.2), 0.15, _a); T.pos(s0 + 42, -(T.half(s0 + 42) + 4.2), 0.15, _b); this._wire(list);
        for (const sd of [-1, 1]) { if (rng.chance(0.4)) edge('bench', s0 + rng.range(4, 36), sd, 3.1); if (rng.chance(0.45)) edge('planter', s0 + rng.range(4, 36), sd, 3.0); if (rng.chance(0.3)) edge('board', s0 + rng.range(4, 36), sd, 2.0, rng.range(-0.4, 0.4)); }
      } else if (key === 'downtown') {
        for (const sd of [-1, 1]) { for (let i = 0; i < 4; i++) edge('meter', s0 + 5 + i * 9.3, sd, 0.75); const s = s0 + rng.range(4, 34); edge(rng.pick(['bench', 'planter', 'planter', 'kiosk', 'booth', 'bench']), s, sd, 3.2); edge('board', s0 + rng.range(3, 38), sd, 3.4, rng.range(-0.4, 0.4)); }
        if (cross) for (const sd of [-1, 1]) put('tlight', sd > 0 ? s0 + 29 : s0 + 7.4, sd * (T.half(s0 + 18) + 0.75), 0.15, -sd * L);
      } else if (key === 'market') for (const sd of [-1, 1]) { for (let i = 0; i < 3; i++) if (rng.chance(0.4)) edge('scooter', s0 + 3 + i * 13 + rng.range(0, 3), sd, 1.15, rng.range(-0.2, 0.2) + (sd > 0 ? -1.2 : 1.2)); if (rng.chance(0.7)) edge('crates', s0 + rng.range(2, 38), sd, 4.1, rng.range(-0.3, 0.3)); if (rng.chance(0.6)) edge('board', s0 + rng.range(2, 38), sd, 1.9, rng.range(-0.4, 0.4)); if (rng.chance(0.3)) edge('planter', s0 + rng.range(2, 38), sd, 4.0); }
    } else if (key === 'highway' && zone === 'rail') for (const sd of [-1, 1]) {
      for (let s = s0 + 2; s < s0 + CHUNK; s += 4) put('fence', s, sd * (T.half(s) + 13), -2.15, 0); if (rng.chance(0.5)) { const s = s0 + rng.range(6, 30), n = rng.int(1, 4); for (let i = 0; i < n; i++) put('hay', s + i * 2.6 + rng.range(-0.6, 0.6), sd * (T.half(s) + rng.range(15, 24)), -2.5, rng.range(0, 3)); }
      for (let i = 0; i < 3; i++) put(i ? 'dry' : 'shrub', s0 + rng.range(0, CHUNK), sd * (T.half(s0) + rng.range(4, 10)), -0.35 - 0.6 * i, rng.range(0, 6), rng.range(0.8, 1.6));
    } else if (key === 'harbor' && zone === 'quay') {
      const put1 = (n, s, ...a) => { if (free(s)) put(n, s, ...a); };
      for (let s = s0 + 10; s < s0 + CHUNK; s += 18) put1('rope', s, T.half(s) + 6.9, 0.02, 0); if (rng.chance(0.5)) put1('barrels', s0 + rng.range(4, 36), T.half(s0) + rng.range(3, 6), 0, rng.range(0, 6)); for (let i = 0; i < 2; i++) if (rng.chance(0.4)) { const s = s0 + rng.range(4, 36); put1(rng.pick(['pallet', 'barrels']), s, -(T.half(s) + 3.2), 0, rng.range(-0.3, 0.3)); }
    } else if (zone === 'sea') { for (const sd of [-1, 1]) for (let s = s0 + 2; s < s0 + CHUNK; s += 4) if (this.on.brail) put('brail', s, sd * (T.half(s) + 1.15), 0.42, 0); }
    else if (key === 'canyon' && zone === 'rock') {
      for (let i = 0; i < 4; i++) put('dry', s0 + rng.range(0, CHUNK), -(T.half(s0) + rng.range(1.5, 2.6)), -0.08, rng.range(0, 6), rng.range(0.7, 1.3)); for (let i = 0; i < 2; i++) put('dry', s0 + rng.range(0, CHUNK), T.half(s0) + rng.range(1.9, 2.3), -0.12, rng.range(0, 6), rng.range(0.6, 1));
      if (ci % 5 === 3) put('stack', s0 + rng.range(5, 35), T.half(s0) + rng.range(48, 86), -14, rng.range(0, 6), rng.range(0.8, 1.4));
    }
  }
  /** 降到中低画质时整批收起 */
  show(on) { for (const [n, p] of this.P.pools) if (n.startsWith('d_')) for (const m of p.meshes) m.visible = on; }
  /** 树下的树池，由 Dresser 在放树时顺手调用 */
  tree(list, s, x) { if (this.on.grate) this.P.put(list, 'd_grate', s, x, 0.195, 0); }
  /** 两根电线杆之间拉一束电线：模型长 1，按两端位置拉伸定向 */
  _wire(list) { _z.subVectors(_b, _a); _x.crossVectors(_y, _z).normalize(); _m.makeBasis(_x, _y, _z).setPosition(_a); list.push(this.P.pool('d_wire'), Float32Array.from(_m.elements)); }
}
