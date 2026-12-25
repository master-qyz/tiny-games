// 路面与两侧断面：按 40 米街区流式生成几何体，驶过后回收。街景物件的摆放交给 dress 回调。
import * as THREE from 'three';
import { canvasTex } from '../art/materials.js';
import { makeRng } from '../core/util.js';
import { CHUNK } from './routes.js';

const ROWS = 10, SEG = CHUNK / ROWS;

/** 断面模板：从路边向外的一条条带 [起点偏移, 起点高, 终点偏移, 终点高, 颜色键, 选项]。
 *  选项 f：x = 半路宽 * f + 偏移（默认 1）；alt：奇数排换色；j：岩石抖动幅度 */
const EDGES = {
  street: [
    [0, 0, 0.3, 0.01, 'gutter'], [0.3, 0.01, 0.34, 0.17, 'curb'], [0.34, 0.17, 0.62, 0.17, 'curb'],
    [0.62, 0.17, 4.7, 0.19, 'walk', { alt: 'walk2' }], [4.7, 0.19, 30, 0.1, 'ground'], [30, 0.1, 46, -7, 'ground'],
  ],
  // 路口：人行道断开，露出横街
  cross: [[0, 0, 30, 0.02, 'road'], [30, 0.02, 46, -7, 'ground']],
  alley: [
    [0, 0, 0.25, 0.01, 'gutter'], [0.25, 0.01, 0.28, 0.13, 'curb'], [0.28, 0.13, 1.9, 0.14, 'walk', { alt: 'walk2' }], [1.9, 0.14, 20, 0.1, 'ground'], [20, 0.1, 46, -7, 'ground'],
  ],
  rail: [
    [0, 0, 1.7, 0, 'gutter'], [1.7, 0, 3.2, -0.12, 'gravel'], [3.2, -0.12, 13, -2.1, 'ground', { alt: 'ground2' }], [13, -2.1, 30, -2.6, 'ground2'], [30, -2.6, 48, -7, 'ground'],
  ],
  quay: [
    [0, 0, 1.3, 0, 'gutter'], [1.3, 0, 1.32, 0.24, 'hazard', { alt: 'dark' }], [1.32, 0.24, 1.75, 0.24, 'hazard', { alt: 'dark' }], [1.75, 0.24, 1.77, 0.03, 'dark'],
    [1.77, 0.03, 12, 0, 'walk', { alt: 'walk2' }], [12, 0, 30, 0, 'walk2', { alt: 'walk' }], [30, 0, 46, -7, 'ground'],
  ],
  // 码头临水侧
  wharf: [
    [0, 0, 1.3, 0, 'gutter'], [1.3, 0, 1.32, 0.24, 'hazard', { alt: 'dark' }], [1.32, 0.24, 1.75, 0.24, 'hazard', { alt: 'dark' }], [1.75, 0.24, 1.77, 0.03, 'dark'],
    [1.77, 0.03, 8.5, 0, 'walk', { alt: 'walk2' }], [8.5, 0, 8.7, -9, 'dark'],
  ],
  rock: [
    [0, 0, 1.1, 0, 'gutter'], [1.1, 0, 2.6, -0.1, 'gravel'], [2.6, -0.1, 4.2, 4.6, 'rock', { alt: 'rock2', j: 0.8 }], [4.2, 4.6, 7.4, 9.5, 'rock2', { alt: 'rock', j: 1.5 }],
    [7.4, 9.5, 9.6, 15.5, 'rock', { alt: 'rock3', j: 1.9 }], [9.6, 15.5, 16, 19, 'rock3', { j: 1.6 }], [16, 19, 34, 21, 'ground', { j: 0.8 }],
  ],
  drop: [
    [0, 0, 1.3, 0, 'gutter'], [1.3, 0, 2.2, -0.05, 'gravel'], [2.2, -0.05, 4.4, -4, 'rock2', { alt: 'rock', j: 0.7 }], [4.4, -4, 9, -14, 'rock', { alt: 'rock2', j: 1.4 }],
  ],
  sea: [
    [0, 0, 0.9, 0, 'gutter'], [0.9, 0, 0.95, 0.42, 'rail'], [0.95, 0.42, 1.35, 0.42, 'rail'], [1.35, 0.42, 1.4, -1.8, 'rail2'], [1.4, -1.8, -6, -2.2, 'dark'],
  ],
  tunnel: [
    [0, 0, 0.45, 0, 'gutter'], [0.45, 0, 0.75, 1.0, 'tileD'], [0.75, 1.0, 0.95, 1.12, 'stripe'], [0.95, 1.12, 1.0, 3.6, 'tile', { alt: 'tile2' }],
    [1.0, 3.6, 0, 5.5, 'vault', { f1: 0.8 }], [0, 5.5, 0, 6.3, 'vault2', { f: 0.8, f1: 0 }],
    // 山体外壳：从洞口外看过去是一座小山
  ],
};
const HILL = [[2.5, 0, 3, 9, 'rock'], [3, 9, 0, 10, 'ground', { f1: 0 }], [2.5, 0, 26, -1, 'ground']];

export class Road {
  /**
   * @param {{edge:(ci:number,side:number)=>string, cross:(ci:number)=>boolean, dress:(ci:number,list:Array)=>void}} o
   */
  constructor(parent, track, R, colors, props, o) {
    this.parent = parent; this.track = track; this.R = R; this.props = props; this.o = o;
    this.chunks = new Map(); this.free = []; this.meshes = []; this.onMesh = null;
    this.col = {};
    for (const k in colors) this.col[k] = new THREE.Color(colors[k]);
    this.roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(R, colors), roughness: 0.93 });
    if (o.wet) { this.roadMat.roughnessMap = puddleTexture(); this.roadMat.roughness = 1; this.roadMat.envMapIntensity = 0.7; }
    this.sideMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    this.first = Infinity; this.last = -Infinity;
  }
  /** 让 [s-back, s+ahead] 范围内的街区存在 */
  update(s, ahead = 300, back = 70) {
    const a = Math.floor((s - back) / CHUNK), b = Math.min(Math.floor((s + ahead) / CHUNK), Math.floor(this.track.end / CHUNK) - 1);
    if (a === this.first && b === this.last) return;
    this.first = a; this.last = b;
    for (const [i, c] of this.chunks) if (i < a || i > b) { this.chunks.delete(i); c.road.visible = c.side.visible = false; this.free.push(c); }
    for (let i = a; i <= b; i++) if (!this.chunks.has(i)) this.chunks.set(i, this._build(i));
    this.props.rebuild([...this.chunks.values()].map((c) => c.list));
  }
  _build(ci) {
    const c = this.free.pop() || this._alloc();
    c.list = [];
    this._road(c, ci); this._sides(c, ci);
    c.road.visible = !this.o.hideRoad?.(ci); c.side.visible = true;
    this.o.dress(ci, c.list);
    return c;
  }
  _alloc() {
    const g = new THREE.BufferGeometry(), n = (ROWS + 1) * 2;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const idx = []; for (let r = 0; r < ROWS; r++) { const a = r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const road = new THREE.Mesh(g, this.roadMat); road.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.BufferGeometry(), this.sideMat); side.receiveShadow = true;
    this.parent.add(road, side); this.meshes.push(road, side); if (this.onMesh) { this.onMesh(road); this.onMesh(side); }
    return { road, side, list: [] };
  }
  _road(c, ci) {
    const P = c.road.geometry.attributes.position, N = c.road.geometry.attributes.normal, U = c.road.geometry.attributes.uv, o = this.track.o;
    for (let r = 0; r <= ROWS; r++) {
      const s = ci * CHUNK + r * SEG; this.track.at(s);
      const cx = -Math.cos(o.h), cz = Math.sin(o.h);
      for (let k = 0; k < 2; k++) {
        const x = (k ? 1 : -1) * o.w, i = r * 2 + k;
        P.setXYZ(i, o.x + cx * x, o.y, o.z + cz * x); N.setXYZ(i, 0, 1, 0);
        U.setXY(i, k, s / 16);
      }
    }
    P.needsUpdate = N.needsUpdate = U.needsUpdate = true;
    c.road.geometry.computeBoundingSphere();
  }
  /** 两侧断面：每条带每 4 米一个独立四边形，颜色边界清晰 */
  _sides(c, ci) {
    const pos = [], nor = [], col = [], idx = [], o = this.track.o, tmp = new THREE.Color(), cross = this.o.cross(ci);
    const strip = (t, sg, from, to) => {
      const [x0, y0, x1, y1, key, op = {}] = t, f0 = op.f ?? 1, f1 = op.f1 ?? f0;
      for (let r = from; r < to; r++) {
        const base = pos.length / 3;
        tmp.copy(this.col[op.alt && r & 1 ? op.alt : key] || this.col.ground);
        if (op.j) tmp.multiplyScalar(1 + 0.12 * jitter(r + ci * 10, x1));
        for (let e = 0; e < 2; e++) {
          const s = ci * CHUNK + (r + e) * SEG; this.track.at(s);
          const j0 = op.j && x0 > 3 ? jitter(s, x0) * op.j : 0, j1 = op.j ? jitter(s, x1) * op.j : 0;
          const ax = sg * (o.w * f0 + x0 + j0), bx = sg * (o.w * f1 + x1 + j1), ay = y0 + j0 * 0.3, by = y1 + j1 * 0.3;
          const cx = -Math.cos(o.h), cz = Math.sin(o.h);
          pos.push(o.x + cx * ax, o.y + ay, o.z + cz * ax, o.x + cx * bx, o.y + by, o.z + cz * bx);
          const dx = Math.abs(bx) - Math.abs(ax), dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * sg, ny = dx / l;
          const nz = op.j ? jitter(r + ci * 10, x0 + 9) * 0.55 : 0, L = Math.hypot(1, nz); // 岩壁每块朝向略偏，像切削面
          for (let q = 0; q < 2; q++) nor.push((cx * nx + Math.sin(o.h) * nz) / L, ny / L, (cz * nx + Math.cos(o.h) * nz) / L);
          col.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b);
        }
        const a = base, b = base + 1, a2 = base + 2, b2 = base + 3;
        sg > 0 ? idx.push(a, b, a2, b, b2, a2) : idx.push(a, a2, b, b, a2, b2);
      }
    };
    for (const sg of [-1, 1]) {
      const edge = this.o.edge(ci, sg);
      for (const t of EDGES[edge]) if (cross && edge === 'street') { strip(t, sg, 0, 3); strip(t, sg, 6, ROWS); } else strip(t, sg, 0, ROWS);
      if (cross && edge === 'street') for (const t of EDGES.cross) strip(t, sg, 3, 6); // 横街占中间 12 米
      if (edge === 'tunnel') for (const t of HILL) strip(t, sg, 0, ROWS);
    }
    c.side.geometry.dispose();
    const g = (c.side.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere();
  }
}
const jitter = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** 路面贴图：横向一整幅路，纵向 16 米循环 */
function roadTexture(R, colors) {
  const W = 1024, H = 1024;
  const t = canvasTex(W, H, (g) => {
    const rng = makeRng(77);
    g.fillStyle = colors.road; g.fillRect(0, 0, W, H);
    // 沥青颗粒与补丁：大色块为主，避免噪点脏感
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${rng.chance(0.5) ? '20,12,14' : '255,236,210'},${rng.range(0.025, 0.06)})`; g.fillRect(rng() * W, rng() * H, rng.range(80, 300), rng.range(60, 260)); }
    for (let i = 0; i < 5200; i++) { g.fillStyle = rng.chance(0.5) ? 'rgba(20,12,14,.16)' : 'rgba(255,240,220,.10)'; const r = rng.range(1, 3); g.fillRect(rng() * W, rng() * H, r, r * 2); }
    // 车辙
    const lw = W / R.lanes;
    for (let i = 0; i < R.lanes; i++) for (const k of [0.27, 0.73]) { const x = (i + k) * lw, gr = g.createLinearGradient(x - 40, 0, x + 40, 0); gr.addColorStop(0, 'rgba(18,10,12,0)'); gr.addColorStop(0.5, 'rgba(18,10,12,.16)'); gr.addColorStop(1, 'rgba(18,10,12,0)'); g.fillStyle = gr; g.fillRect(x - 40, 0, 80, H); }
    const px = W / (R.half * 2); // 每米像素
    const line = (x, w, color, dash) => {
      g.fillStyle = color;
      if (!dash) g.fillRect(x - w / 2, 0, w, H);
      else for (let y = 0; y < H; y += H / 2) g.fillRect(x - w / 2, y + 40, w, H * 0.27);
    };
    line(0.35 * px, 0.16 * px, colors.line); line(W - 0.35 * px, 0.16 * px, colors.line);
    for (let i = 1; i < R.lanes; i++) {
      if (i === R.oncoming) { line(i * lw - 0.14 * px, 0.13 * px, colors.center); line(i * lw + 0.14 * px, 0.13 * px, colors.center); }
      else line(i * lw, 0.15 * px, colors.line, true);
    }
  }, { repeat: true });
  t.anisotropy = 8;
  return t;
}
/** 积水：大片低粗糙度水洼 */
function puddleTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    const rng = makeRng(5);
    g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 22; i++) {
      const x = rng() * w, y = rng() * h, rx = rng.range(10, 34), ry = rng.range(16, 60), v = Math.round(rng.range(84, 112));
      for (const oy of [-h, 0, h]) { const gr = g.createRadialGradient(x, y + oy, 1, x, y + oy, ry); gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(0.6, `rgba(${v},${v},${v},.85)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.save(); g.translate(x, y + oy); g.scale(rx / ry, 1); g.translate(-x, -y - oy); g.fillStyle = gr; g.fillRect(x - ry, y + oy - ry, ry * 2, ry * 2); g.restore(); }
    }
  }, { repeat: true });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
