// 路面与两侧断面：按 40 米街区流式生成几何体，驶过后回收。街景物件的摆放交给 dress 回调。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PACE } from '../data/tune/quality.js';
import { waySurface } from './waySurface.js';
import { CHUNK } from './routes.js';
import { D, LOOP, TILE, ZONE, roadMaterial, roadTexture, sideMaterial } from './surface.js';

const ROWS = 10, SEG = CHUNK / ROWS;

/** 断面模板：从路边向外的一条条带 [起点偏移, 起点高, 终点偏移, 终点高, 颜色键, 选项]。
 *  选项 f：x = 半路宽 * f + 偏移（默认 1）；alt：奇数排换色；j：岩石抖动幅度；t：细节层（缺省按 LAYER）；k：[内侧, 外侧] 明暗（墙根、路缘的积暗） */
const EDGES = {
  street: [
    [0, 0, 0.42, -0.02, 'gutter', { k: [0.95, 0.62] }], [0.42, -0.02, 0.46, 0.17, 'curb', { k: [0.6, 1] }], [0.46, 0.17, 0.8, 0.18, 'curb'],
    [0.8, 0.18, 3.3, 0.19, 'walk', { k: [0.92, 1] }], [3.3, 0.19, 4.7, 0.19, 'walk2', { k: [1, 0.55] }], [4.7, 0.19, 30, 0.1, 'ground', { k: [0.55, 1] }], [30, 0.1, 46, -7, 'ground'],
  ],
  // 路口：人行道断开，露出横街（标线、路缘、转角见 _cross）
  cross: [[0, 0, 30, 0.02, 'road'], [30, 0.02, 41, 0.06, 'road']],
  alley: [
    [0, 0, 0.25, -0.02, 'gutter', { k: [0.9, 0.55] }], [0.25, -0.02, 0.28, 0.13, 'curb', { k: [0.6, 1] }], [0.28, 0.13, 1.9, 0.14, 'walk', { k: [1, 0.5] }], [1.9, 0.14, 20, 0.1, 'ground'], [20, 0.1, 46, -7, 'ground'],
  ],
  rail: [
    [0, 0, 1.7, 0, 'gutter', { k: [1, 0.86] }], [1.7, 0, 3.2, -0.12, 'gravel'], [3.2, -0.12, 13, -2.1, 'ground', { k: [0.92, 1] }], [13, -2.1, 30, -2.6, 'ground2'], [30, -2.6, 48, -7, 'ground'],
  ],
  quay: [
    [0, 0, 1.3, 0, 'gutter', { k: [1, 0.7] }], [1.3, 0, 1.32, 0.24, 'hazard', { alt: 'dark' }], [1.32, 0.24, 1.75, 0.24, 'hazard', { alt: 'dark' }], [1.75, 0.24, 1.77, 0.03, 'dark'],
    [1.77, 0.03, 12, 0, 'walk', { k: [0.75, 1] }], [12, 0, 30, 0, 'walk2'], [30, 0, 46, -7, 'ground'],
  ],
  // 码头的路口：黄黑路缘断开。陆地一侧通进堆场，临水一侧是一条伸出去的栈桥（侧壁、端头见 _dock）
  yardway: [[0, 0, 30, 0.02, 'road'], [30, 0.02, 56, 0.04, 'walk2']],
  jetty: [[0, 0, 56, 0.02, 'road']],
  // 码头临水侧
  wharf: [
    [0, 0, 1.3, 0, 'gutter', { k: [1, 0.7] }], [1.3, 0, 1.32, 0.24, 'hazard', { alt: 'dark' }], [1.32, 0.24, 1.75, 0.24, 'hazard', { alt: 'dark' }], [1.75, 0.24, 1.77, 0.03, 'dark'],
    [1.77, 0.03, 8.1, 0, 'walk', { k: [0.75, 1] }], [8.1, 0, 8.12, 0.3, 'curb'], [8.12, 0.3, 8.6, 0.3, 'curb'], [8.6, 0.3, 8.7, -9, 'dark', { t: D.concrete }],
  ],
  rock: [
    [0, 0, 1.1, 0, 'gutter'], [1.1, 0, 2.6, -0.1, 'gravel', { k: [1, 0.6] }], [2.6, -0.1, 3.5, 2.6, 'rock', { j: 0.5, k: [0.6, 1] }], [3.5, 2.6, 4.6, 3.4, 'rock3', { j: 0.8 }], [4.6, 3.4, 6.2, 9.2, 'rock2', { j: 1.2, k: [0.7, 1.05] }], [6.2, 9.2, 8.2, 10.4, 'rock3', { j: 1.2 }],
    [8.2, 10.4, 9.9, 16.4, 'rock', { j: 1.6, k: [0.72, 1.05] }], [9.9, 16.4, 16, 19, 'rock3', { j: 1.6 }], [16, 19, 34, 21, 'ground', { j: 0.8 }],
  ],
  drop: [
    [0, 0, 1.3, 0, 'gutter'], [1.3, 0, 2.2, -0.05, 'gravel'], [2.2, -0.05, 4.4, -4, 'rock2', { j: 0.7, k: [1, 0.8] }], [4.4, -4, 9, -14, 'rock', { j: 1.4, k: [0.8, 0.6] }],
  ],
  sea: [
    [0, 0, 0.9, 0, 'gutter', { k: [1, 0.7] }], [0.9, 0, 0.95, 0.42, 'rail'], [0.95, 0.42, 1.35, 0.42, 'rail'], [1.35, 0.42, 1.4, -1.8, 'rail2'], [1.4, -1.8, -6, -2.2, 'dark'],
  ],
  tunnel: [
    [0, 0, 0.45, 0, 'gutter', { k: [1, 0.6] }], [0.45, 0, 0.75, 1.0, 'tileD', { k: [0.7, 1] }], [0.75, 1.0, 0.95, 1.12, 'stripe'], [0.95, 1.12, 1.0, 3.6, 'tile'],
    [1.0, 3.6, 0, 5.5, 'vault', { f1: 0.8 }], [0, 5.5, 0, 6.3, 'vault2', { f: 0.8, f1: 0 }],
    // 山体外壳：从洞口外看过去是一座小山
  ],
};
// 岩壁的抖动幅度跟着边走：里侧那条边用前一条带的幅度，两条带才接得上，不漏天光
for (const list of Object.values(EDGES)) list.forEach((t, i) => { t[5] = { ...t[5], j0: list[i - 1]?.[5]?.j ?? 0 }; });
const HILL = [[2.5, 0, 3, 9, 'rock'], [3, 9, 0, 10, 'ground', { f1: 0 }], [2.5, 0, 26, -1, 'ground']];
/** 颜色键 → 细节层 */
const LAYER = { gutter: D.concrete, curb: D.concrete, walk: D.paving, walk2: D.paving, ground: D.grass, ground2: D.grass, road: D.asphalt, gravel: D.gravel, rock: D.rock, rock2: D.rock, rock3: D.rock, tile: D.tile, tileD: D.tile, vault: D.concrete, vault2: D.concrete, rail: D.concrete };

export class Road {
  /**
   * @param {{edge:(ci:number,side:number)=>string, cross:(ci:number)=>boolean, dress:(ci:number,list:Array)=>void, zone:(ci:number)=>string, u:Object, tier:number, layers:Object}} o
   */
  constructor(parent, track, R, colors, props, o) {
    this.parent = parent; this.track = track; this.R = R; this.props = props; this.o = o;
    this.chunks = new Map(); this.free = []; this.meshes = []; this.onMesh = null;
    this.col = {};
    for (const k in colors) this.col[k] = new THREE.Color(colors[k]);
    this.layer = { ...LAYER, ...o.layers };
    this.roadMat = roadMaterial(o.u, roadTexture(R, colors, o.tier), o.tier); this.sideMat = sideMaterial(o.u, o.tier);
    if(track.ways) {
      const mesh=this.byway=waySurface(track.ways,this.sideMat,colors.road); this.parent.add(mesh); this.meshes.push(mesh);
    }
    if (o.grouped) this.groups = new Map();
    this.first = Infinity; this.last = -Infinity;
  }
  /** 让 [s-back, s+ahead] 范围内的街区存在 */
  update(s, ahead = 300, back = 70) {
    const a = Math.floor((s - back) / CHUNK), b = Math.min(Math.floor((s + ahead) / CHUNK), Math.floor(this.track.end / CHUNK) - 1);
    if (a === this.first && b === this.last) return;
    this.first = a; this.last = b; this.byway?.userData.window(a,b);
    if (this.groups) this._groups(a, b);
    else {
      for (const [i, c] of this.chunks) if (i < a || i > b) { this.chunks.delete(i); c.road.visible = c.side.visible = false; this.free.push(c); }
      for (let i = a; i <= b; i++) if (!this.chunks.has(i)) this.chunks.set(i, this._build(i));
    }
    const at = [...this.chunks.keys()]; this.props.rebuild([...this.chunks.values()].map((c) => c.list), (k) => at[k] * CHUNK > s + 60 || (at[k] + 1) * CHUNK < s - 30); // 六十米外、车后面的街区换省面版
  }
  // 路面和两侧按连续街区各焊一次。只有过街口时才移绘制范围，街景仍照原次序摆，断桥留空。
  _groups(a,b) {
    const n = PACE.roadGroup, end = Math.floor(this.track.end / CHUNK);
    for (const i of this.chunks.keys()) if (i < a || i > b) this.chunks.delete(i);
    for (let i = a; i <= b; i++) if (!this.chunks.has(i)) {
      const list = []; this.o.dress(i, list); this.chunks.set(i, { list });
    }
    for (const [i, parts] of this.groups) if (i+n <= a) {
      for (const { mesh } of parts) { mesh.removeFromParent(); mesh.geometry.dispose(); this.meshes.splice(this.meshes.indexOf(mesh), 1); }
      this.groups.delete(i);
    } else if (i > b) for (const { mesh } of parts) mesh.visible = false;
    for (let i = Math.floor(a/n)*n; i <= b; i += n) {
      const parts = this.groups.get(i) || this._join(i,Math.min(i+n,end));
      for (const { mesh, offsets } of parts) {
        const from = offsets[Math.max(0,a-i)], to = offsets[Math.min(offsets.length-1,b-i+1)];
        mesh.visible = to > from; mesh.geometry.setDrawRange(from, to-from);
      }
    }
  }
  _join(i,end) {
    const parts = [], lanes = [[],[],[]]; // 沥青、路边、挡阳光的隧道壳
    for (let j = i; j < end; j++) {
      if(this.track.ways?.has(j*CHUNK)) continue;
      const c = this._alloc(false); this._sides(c,j);
      if (!this.o.hideRoad?.(j)) { this._road(c,j); lanes[0][j-i] = c.road.geometry; }
      lanes[c.side.castShadow ? 2 : 1][j-i] = c.side.geometry;
    }
    for (let k = 0; k < lanes.length; k++) {
      const lane = lanes[k], items = lane.filter(Boolean); if (!items.length) continue;
      const offsets = [0]; for (let j = 0; j < end-i; j++) offsets.push(offsets[j] + (lane[j]?.index.count || 0));
      const mesh = new THREE.Mesh(mergeGeometries(items), k ? this.sideMat : this.roadMat);
      mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.receiveShadow = true; mesh.castShadow = k === 2; mesh.renderOrder = 4;
      this.parent.add(mesh); this.meshes.push(mesh); this.onMesh?.(mesh); parts.push({ mesh, offsets });
    }
    this.groups.set(i,parts); return parts;
  }
  _build(ci) {
    const c = this.free.pop() || this._alloc();
    c.list = [];
    if(this.track.ways?.has(ci*CHUNK)) { c.road.visible=c.side.visible=false; this.o.dress(ci,c.list); return c; }
    this._road(c, ci);
    const side = this.ahead?.get(ci);
    if (side) { c.side.geometry.dispose(); Object.assign(c.side, side); this.ahead.delete(ci); }
    else this._sides(c, ci);
    c.road.visible = !this.o.hideRoad?.(ci); c.side.visible = true;
    this.o.dress(ci, c.list);
    return c;
  }
  // 触屏在上路前按街区备好两侧断面。车经过才挂上，后面的街区还不用占显存。
  async prepare(pause) {
    if (this.groups) {
      const n = PACE.roadGroup, end = Math.floor(this.track.end / CHUNK);
      for (let i = (Math.floor(this.last/n)+1)*n; i < end; i += n) {
        for (const { mesh } of this._join(i, Math.min(i+n,end))) mesh.visible = false;
        const wait = pause(); if (wait) await wait;
      }
      return;
    }
    const spare = this._alloc(); spare.road.visible = spare.side.visible = false; this.free.push(spare);
    this.ahead = new Map();
    for (let ci = this.last + 1; ci < Math.floor(this.track.end / CHUNK); ci++) {
      const side = {}; this._sides({ side }, ci); this.ahead.set(ci, side);
      const wait = pause(); if (wait) await wait;
    }
  }
  _alloc(add = true) {
    const g = new THREE.BufferGeometry(), n = (ROWS + 1) * 2;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('rd', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    const idx = []; for (let r = 0; r < ROWS; r++) { const a = r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const road = new THREE.Mesh(g, this.roadMat); road.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.BufferGeometry(), this.sideMat); side.receiveShadow = true; road.renderOrder = side.renderOrder = 4; // 路和地面最后画：楼后面、车底下的那一大片不用算光
    if (!add) return { road, side };
    this.parent.add(road, side); this.meshes.push(road, side); if (this.onMesh) { this.onMesh(road); this.onMesh(side); }
    return { road, side, list: [] };
  }
  _road(c, ci) {
    const P = c.road.geometry.attributes.position, N = c.road.geometry.attributes.normal, U = c.road.geometry.attributes.uv, Q = c.road.geometry.attributes.rd, o = this.track.o, zn = this._zone(ci);
    for (let r = 0; r <= ROWS; r++) {
      const s = ci * CHUNK + r * SEG; this.track.at(s);
      const cx = -Math.cos(o.h), cz = Math.sin(o.h);
      for (let k = 0; k < 2; k++) {
        const x = (k ? 1 : -1) * o.w, i = r * 2 + k;
        P.setXYZ(i, o.x + cx * x, o.y, o.z + cz * x); N.setXYZ(i, 0, 1, 0);
        U.setXY(i, k, s / LOOP); Q.setXYZW(i, x, s, zn, o.w);
      }
    }
    P.needsUpdate = N.needsUpdate = U.needsUpdate = Q.needsUpdate = true;
    c.road.geometry.computeBoundingSphere();
  }
  /** 这个街区的灯光分区（见 surface.js） */
  _zone(ci) { return ZONE[this.o.zone(ci)] ?? 1; }
  /** 两侧断面：每条带每 4 米一个独立四边形，颜色边界清晰 */
  _sides(c, ci) {
    const pos = [], nor = [], col = [], rd = [], dt = [], idx = [], o = this.track.o, tmp = new THREE.Color(), cross = this.o.cross(ci), zn = this._zone(ci);
    const strip = (t, sg, from, to) => {
      const [x0, y0, x1, y1, key, op = {}] = t, f0 = op.f ?? 1, f1 = op.f1 ?? f0, ly = op.t ?? this.layer[key] ?? D.none, m = TILE[ly], [k0, k1] = op.k || FLAT, zz = t === HILL[0] || t === HILL[1] || t === HILL[2] ? 0 : zn;
      for (let r = from; r < to; r++) {
        const base = pos.length / 3;
        tmp.copy(this.col[op.alt && r & 1 ? op.alt : key] || this.col.ground);
        if (op.j) tmp.multiplyScalar(1 + 0.05 * jitter(r + ci * 10, x1));
        for (let e = 0; e < 2; e++) {
          const s = ci * CHUNK + (r + e) * SEG; this.track.at(s);
          const j0 = op.j0 ? jitter(s, x0) * op.j0 : 0, j1 = op.j ? jitter(s, x1) * op.j : 0;
          const ax = sg * (o.w * f0 + x0 + j0), bx = sg * (o.w * f1 + x1 + j1), ay = y0 + j0 * 0.3, by = y1 + j1 * 0.3;
          const cx = -Math.cos(o.h), cz = Math.sin(o.h);
          pos.push(o.x + cx * ax, o.y + ay, o.z + cz * ax, o.x + cx * bx, o.y + by, o.z + cz * bx);
          const dx = Math.abs(bx) - Math.abs(ax), dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * sg, ny = dx / l;
          const nz = op.j ? jitter(r + ci * 10, x0 + 9) * 0.3 : 0, L = Math.hypot(1, nz); // 岩壁每块朝向略偏，像切削面
          for (let q = 0; q < 2; q++) nor.push((cx * nx + Math.sin(o.h) * nz) / L, ny / L, (cz * nx + Math.cos(o.h) * nz) / L);
          col.push(tmp.r * k0, tmp.g * k0, tmp.b * k0, tmp.r * k1, tmp.g * k1, tmp.b * k1);
          const u0 = Math.abs(dy) > Math.abs(dx) ? y0 : x0; rd.push(ax, s, zz, o.w, bx, s, zz, o.w); dt.push(s / m, u0 / m, ly, s / m, (u0 + l) / m, ly);
        }
        const a = base, b = base + 1, a2 = base + 2, b2 = base + 3;
        sg > 0 ? idx.push(a, b, a2, b, b2, a2) : idx.push(a, a2, b, b, a2, b2);
      }
    };
    // 任意一块平面：四角 [s, 离路边多远, 高]，按 A B / C D 排；n 为法线 [向外, 上, 沿路]，k 每角明暗
    const quad = (sg, A, B, C, E, n, key, k = ONES, ly = this.layer[key] ?? D.none) => {
      const base = pos.length / 3, m = TILE[ly], K = this.col[key]; let hx = 0, hz = 0;
      [A, B, C, E].forEach(([s, x, y], i) => {
        this.track.at(s); const cx = -Math.cos(o.h), cz = Math.sin(o.h), ax = sg * (o.w + x), q = k[i]; hx = Math.sin(o.h); hz = Math.cos(o.h);
        pos.push(o.x + cx * ax, o.y + y, o.z + cz * ax); nor.push(cx * sg * n[0] + hx * n[2], n[1], cz * sg * n[0] + hz * n[2]); col.push(K.r * q, K.g * q, K.b * q); rd.push(ax, s, zn, o.w); dt.push((n[1] ? s : x) / m, (n[1] ? x : y) / m, ly);
      });
      const p = (i, j) => pos[(base + i) * 3 + j], u = [0, 1, 2].map((j) => p(1, j) - p(0, j)), v = [0, 1, 2].map((j) => p(2, j) - p(0, j)), N = nor.slice(base * 3, base * 3 + 3);
      const up = (u[1] * v[2] - u[2] * v[1]) * N[0] + (u[2] * v[0] - u[0] * v[2]) * N[1] + (u[0] * v[1] - u[1] * v[0]) * N[2] > 0;
      up ? idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2) : idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    };
    for (const sg of [-1, 1]) {
      const edge = this.o.edge(ci, sg);
      const dock = cross && (edge === 'quay' || edge === 'wharf');
      for (const t of EDGES[edge]) if (cross && edge === 'street' || dock) { strip(t, sg, 0, 3); strip(t, sg, 6, ROWS); } else strip(t, sg, 0, ROWS);
      if (cross && edge === 'street') { for (const t of EDGES.cross) strip(t, sg, 3, 6); this._cross(ci * CHUNK, sg, quad); } // 横街占中间 12 米
      if (dock) { for (const t of EDGES[edge === 'wharf' ? 'jetty' : 'yardway']) strip(t, sg, 3, 6); this._dock(ci * CHUNK, sg, quad, edge === 'wharf'); }
      if (edge === 'tunnel') for (const t of HILL) strip(t, sg, 0, ROWS);
    }
    c.side.geometry?.dispose();
    const g = (c.side.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('rd', new THREE.Float32BufferAttribute(rd, 4)); g.setAttribute('dt', new THREE.Float32BufferAttribute(dt, 3));
    g.setIndex(idx); g.computeBoundingSphere(); c.side.castShadow = zn === 2; // 隧道的壳挡住阳光
  }
  /** 码头的路口：路缘断头封口、栈桥的侧壁与护轮坎、标线 */
  _dock(s0, sg, quad, sea) {
    const flat = (sa, sb, xa, xb, y, key, k) => quad(sg, [sa, xa, y], [sa, xb, y], [sb, xa, y], [sb, xb, y], UP, key, k);
    for (const f of [1, -1]) { // 近侧、远侧
      const s = s0 + 18 - f * 6, wall = (xa, xb, y0, y1, key, n = f, at = s) => quad(sg, [at, xa, y0], [at, xb, y0], [at, xa, y1], [at, xb, y1], [0, 0, n], key);
      wall(1.32, 1.75, 0, 0.24, 'hazard');
      if (sea) { wall(8.1, 8.6, 0, 0.3, 'curb'); wall(8.6, 56, -9, 0.02, 'dark', -f); const a = s + f * 0.05, b = s + f * 0.45; flat(a, b, 8.6, 56, 0.3, 'hazard'); wall(8.6, 56, 0, 0.3, 'hazard', f, b); wall(8.6, 56, 0, 0.3, 'dark', -f, a); }
      flat(s0 + 18 - f * 0.35, s0 + 18 - f * 0.18, 6.6, 54, 0.05, 'center');
    }
    if (sea) for (let r = 0; r < 3; r++) quad(sg, [s0 + 12 + r * 4, 56, -9], [s0 + 16 + r * 4, 56, -9], [s0 + 12 + r * 4, 56, 0.02], [s0 + 16 + r * 4, 56, 0.02], [1, 0, 0], 'dark');
    flat(s0 + 18 + (sg > 0 ? -4.5 : 0.4), s0 + 18 + (sg > 0 ? -0.4 : 4.5), 4.1, 4.5, 0.04, 'line', SOFT);
  }
  /** 横街：转角与两侧人行道、路缘、斑马线、停车线、中线，尽头一片平地（楼由 dress.js 摆） */
  _cross(s0, sg, quad) {
    const flat = (sa, sb, xa, xb, y, key, k) => quad(sg, [sa, xa, y], [sa, xb, y], [sb, xa, y], [sb, xb, y], UP, key, k);
    for (const f of [1, -1]) { // 近侧、远侧
      const at = (d) => s0 + 18 - f * d, face = (d, xa, xb, y0, y1) => quad(sg, [at(d), xa, y0], [at(d), xb, y0], [at(d), xa, y1], [at(d), xb, y1], [0, 0, f], 'curb', [0.55, 0.55, 1, 1]);
      // 转角切一刀斜边：顶面、朝主路和斜着的立面、跟着拐弯的水沟
      const Q = (A, B, C, E, n, key, k) => quad(sg, ...[A, B, C, E].map(([d, x, y]) => [at(d), x, y]), n, key, k), G = 0.035;
      Q([6, 0.42, 0.18], [6, 0.95, 0.19], [5.55, 0.42, 0.18], [5.1, 0.95, 0.19], UP, 'curb');
      Q([6, 0.42, 0], [5.55, 0.42, 0], [6, 0.42, 0.18], [5.55, 0.42, 0.18], [-1, 0, 0], 'curb', [0.55, 0.55, 1, 1]); Q([5.55, 0.42, 0], [5.1, 0.95, 0], [5.55, 0.42, 0.18], [5.1, 0.95, 0.19], [-0.65, 0, 0.76 * f], 'curb', [0.55, 0.55, 1, 1]);
      Q([6, 0, G], [6, 0.42, G], [5.4, 0.06, G], [5.55, 0.42, G], UP, 'gutter', [0.95, 0.62, 0.95, 0.62]); Q([5.4, 0.06, G], [5.55, 0.42, G], [4.75, 0.78, G], [5.1, 0.95, G], UP, 'gutter', [0.95, 0.62, 0.95, 0.62]);
      face(5.1, 0.95, 41, 0, 0.19); flat(at(5.1), at(5.4), 0.95, 41, 0.19, 'curb'); // 路缘
      flat(at(5.4), at(6), 0.95, 4.7, 0.19, 'walk'); flat(at(5.4), at(7.5), 4.7, 41, 0.2, 'walk', [1, 1, 0.7, 0.7]);
      flat(at(4.75), at(5.1), 0.78, 41, G, 'gutter', [0.95, 0.95, 0.6, 0.6]);
      flat(s0 + 18 - f * 0.35, s0 + 18 - f * 0.18, 6.6, 40, 0.05, 'center'); // 双黄线
    }
    for (let d = -4.2; d < 4.4; d += 1.2) flat(s0 + 18 + d, s0 + 18 + d + 0.6, 1.3, 3.9, 0.04, 'line', SOFT); // 横街上的斑马线
    flat(s0 + 18 + (sg > 0 ? -4.5 : 0.4), s0 + 18 + (sg > 0 ? -0.4 : 4.5), 5.1, 5.5, 0.04, 'line', SOFT); // 停车线
    for (let r = 0; r < 3; r++) flat(s0 - 6 + r * 16, s0 + 10 + r * 16, 29, 56, r === 1 ? 0.0 : 0.05, 'ground2');
  }
}
const FLAT = [1, 1], ONES = [1, 1, 1, 1], SOFT = [0.88, 0.94, 0.94, 0.86], UP = [0, 1, 0];
const jitter = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

