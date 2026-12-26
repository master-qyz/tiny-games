// 关卡的逻辑骨架：解析 ASCII 地图 → 墙体 / 碰撞盒 / 寻路。纯逻辑，不依赖 three。
import { clamp } from '../core/util.js';

export const CELL = 2;
const WALLISH = '#%';
const FLOORY = '.:;,@VOX';
export const isWall = (c) => WALLISH.includes(c);
const isVoid = (c) => c === ' ';
const THICK = { '#': 0.7, '%': 1.1 };

export class Grid {
  constructor(map) {
    this.map = map;
    const W = (this.W = Math.max(...map.rows.map((r) => r.length))), H = (this.H = map.rows.length);
    this.rows = map.rows.map((r) => r.padEnd(W, ' '));
    this.ox = (-W * CELL) / 2; this.oz = (-H * CELL) / 2;
    this.solids = []; this.circles = [];
    this.buckets = Array.from({ length: W * H }, () => []);
    this.marks = {}; // 字符 → [{cx,cz,x,z}]
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const c = this.rows[z][x];
      if (!WALLISH.includes(c) && c !== ' ') (this.marks[c] ||= []).push({ cx: x, cz: z, x: this.X(x), z: this.Z(z), c });
    }
    this._floors();
    this._walls();
    // 出入口：面包车
    const v = this.marks.V[0];
    this.van = { x: v.x, rear: v.z + 1, z: v.z + 1 - 2.5 };   // rear: 车尾平面 z；z: 车身中心
    this.van.door = { x: v.x - 1.72, z: this.van.z - 1.35 };  // 驾驶座旁
    this.start = this.marks['@'][0];
    this.solidBox(v.x - 1.06, this.van.z - 2.5, v.x + 1.06, this.van.rear, { tag: 'van', h: 2.3 });
    this.front = this._front();
    // 空处与地图外都是实心
    this.navs = new Map();
  }
  /** 正门：院子进大厅的那个门洞 { x0, x1, x, w, z }（z 为墙中线，院子在 −Z 一侧） */
  _front() {
    const s = this.start; let cz = s.cz + 1; while (cz < this.H - 1 && !this.rows[cz].includes('#')) cz++;
    let a = s.cx, b = s.cx; while (!isWall(this.at(a - 1, cz)) && a > 0) a--; while (!isWall(this.at(b + 1, cz)) && b < this.W - 1) b++;
    const x0 = this.X(a) - 1, x1 = this.X(b) + 1; return { x0, x1, x: (x0 + x1) / 2, w: x1 - x0, z: this.Z(cz), cz };
  }
  X(cx) { return this.ox + (cx + 0.5) * CELL; }
  Z(cz) { return this.oz + (cz + 0.5) * CELL; }
  CX(x) { return Math.floor((x - this.ox) / CELL); }
  CZ(z) { return Math.floor((z - this.oz) / CELL); }
  at(cx, cz) { return cx < 0 || cz < 0 || cx >= this.W || cz >= this.H ? ' ' : this.rows[cz][cx]; }
  /** 该世界坐标的地面类型 . : ; , 或 ' ' */
  floorAt(x, z) { const cx = this.CX(x), cz = this.CZ(z); return cx < 0 || cz < 0 || cx >= this.W || cz >= this.H ? ' ' : this.floor[cz * this.W + cx]; }
  isYard(x, z) { return this.floorAt(x, z) === ','; }

  /** 物件格没有自带地面类型，从邻居继承 */
  _floors() {
    const { W, H } = this, f = (this.floor = new Array(W * H).fill(null));
    const set = (x, z, v) => { f[z * W + x] = v; };
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const c = this.at(x, z);
      if ('.:;,'.includes(c)) set(x, z, c); else if (c === '@' || c === 'V') set(x, z, ','); else if (c === 'O' || c === 'X') set(x, z, ':'); else if (c === ' ') set(x, z, ' ');
      else if (isWall(c)) set(x, z, '#');
    }
    for (let pass = 0; pass < 6; pass++) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (f[z * W + x] == null) {
      for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const v = f[(z + dz) * W + x + dx];
        if (v && '.:;,'.includes(v)) { f[z * W + x] = v; break; }
      }
    }
    for (let i = 0; i < f.length; i++) f[i] ??= '.';
  }

  /** 墙：横向、纵向各取最长连续段，按材质切开，成为细长的盒子 */
  _walls() {
    const { W, H } = this;
    this.walls = [];
    const scan = (n, m, get, dir) => {
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        if (!isWall(get(i, j))) continue;
        let e = i; while (e + 1 < n && isWall(get(e + 1, j))) e++;
        const single = e === i;
        const vert = (k) => isWall(get(k, j - 1)) || isWall(get(k, j + 1));
        if (!single || !vert(i)) {
          // 按材质切段
          let a = i;
          while (a <= e) {
            const t = get(a, j); let b = a; while (b + 1 <= e && get(b + 1, j) === t) b++;
            const open = (k) => { const c = get(k, j); return !isVoid(c) && c !== undefined; };
            const lo = a === i ? (vert(a) && !(open(a - 1) && !single) ? -THICK[t] / 2 : open(a - 1) ? -1 : -THICK[t] / 2) : -1;
            const hi = b === e ? (vert(b) && !(open(b + 1) && !single) ? THICK[t] / 2 : open(b + 1) ? 1 : THICK[t] / 2) : 1;
            this._wall(dir, a, b, j, lo, hi, t);
            a = b + 1;
          }
        }
        i = e;
      }
    };
    scan(W, H, (i, j) => this.at(i, j), 'h');
    scan(H, W, (i, j) => this.at(j, i), 'v');
  }
  _wall(dir, a, b, j, lo, hi, type) {
    const t = THICK[type] / 2;
    let x0, x1, z0, z1, h = 1.25, tall = 0;
    if (dir === 'h') {
      x0 = this.X(a) + lo; x1 = this.X(b) + hi; z0 = this.Z(j) - t; z1 = this.Z(j) + t;
      // 北侧全是空/院子的横墙做高，像舞台背景
      let vo = true, yard = true;
      for (let k = a; k <= b; k++) { const c = this.at(k, j - 1); if (!isVoid(c)) vo = false; if (!isVoid(c) && !this._isYardCell(k, j - 1)) yard = false; }
      if (vo) { h = 2.7; tall = 2; } else if (yard) { h = 1.95; tall = 1; }
    } else { z0 = this.Z(a) + lo; z1 = this.Z(b) + hi; x0 = this.X(j) - t; x1 = this.X(j) + t; }
    const w = { x0, x1, z0, z1, h, type, dir, tall, a, b, j };
    this.walls.push(w);
    w.solid = this.solidBox(x0, z0, x1, z1, { tag: 'wall', h });
  }
  _isYardCell(cx, cz) { return this.floor[cz * this.W + cx] === ','; }
  /** 某格紧贴的墙：返回 {dir:'N'|'W'|'E'|'S', yaw(物件朝向), face(墙面坐标), h, type} */
  wallNear(cx, cz, order = 'NWES') {
    for (const d of order) {
      const [dx, dz] = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[d], c = this.at(cx + dx, cz + dz);
      if (!isWall(c)) continue;
      const off = 2 - THICK[c] / 2; // 从格心到墙面
      const w = this.walls.find((w) => (d === 'N' || d === 'S') === (w.dir === 'h') && this.X(cx + dx) >= w.x0 - 0.01 && this.X(cx + dx) <= w.x1 + 0.01 && this.Z(cz + dz) >= w.z0 - 0.01 && this.Z(cz + dz) <= w.z1 + 0.01);
      return { dir: d, dx, dz, yaw: { N: 0, W: Math.PI / 2, E: -Math.PI / 2, S: Math.PI }[d], off, h: w?.h ?? 1.25, type: c };
    }
    return null;
  }

  // ---------- 碰撞 ----------
  solidBox(x0, z0, x1, z1, o = {}) {
    const s = { x0, z0, x1, z1, h: 9, on: true, ...o };
    this.solids.push(s);
    for (let cz = Math.max(0, this.CZ(z0 - 1.2)); cz <= Math.min(this.H - 1, this.CZ(z1 + 1.2)); cz++)
      for (let cx = Math.max(0, this.CX(x0 - 1.2)); cx <= Math.min(this.W - 1, this.CX(x1 + 1.2)); cx++) this.buckets[cz * this.W + cx].push(s);
    return s;
  }
  near(x, z) { const cx = clamp(this.CX(x), 0, this.W - 1), cz = clamp(this.CZ(z), 0, this.H - 1); return this.buckets[cz * this.W + cx]; }
  /**
   * 把半径 r 的圆推出实体。p 就地修改；返回 0 或命中的穿透量，法线写入 this.nx/nz。
   * y: 高度高于实体时忽略（抛掷物）；skip: 忽略的 tag
   */
  resolve(p, r, { y = 0, skip = null, circles = true, self = null } = {}) {
    let hit = 0; this.nx = this.nz = 0; this.hitTag = null;
    for (let it = 0; it < 3; it++) {
      let best = 0, bx = 0, bz = 0, tag = null, ob = null;
      for (const s of this.near(p.x, p.z)) {
        if (!s.on || y > s.h || (skip && skip === s.tag)) continue;
        const qx = clamp(p.x, s.x0, s.x1), qz = clamp(p.z, s.z0, s.z1);
        let dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        let d = Math.sqrt(d2), pen;
        if (d > 1e-5) { pen = r - d; dx /= d; dz /= d; } else { // 圆心在盒内：走最近的边
          const l = p.x - s.x0, rr = s.x1 - p.x, t = p.z - s.z0, b = s.z1 - p.z, m = Math.min(l, rr, t, b);
          dx = m === l ? -1 : m === rr ? 1 : 0; dz = dx ? 0 : m === t ? -1 : 1; pen = m + r;
        }
        if (pen > best) { best = pen; bx = dx; bz = dz; tag = s.tag; ob = s; }
      }
      if (circles) for (const c of this.circles) {
        if (c === self || !c.on || y > c.h) continue;
        const dx = p.x - c.x, dz = p.z - c.z, R = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-4, pen = R - d;
        if (pen > best) { best = pen; bx = dx / d; bz = dz / d; tag = c.tag; ob = c; }
      }
      if (best <= 1e-6) break;
      p.x += bx * best; p.z += bz * best;
      if (best > hit) { hit = best; this.nx = bx; this.nz = bz; this.hitTag = tag; this.hitObj = ob; }
    }
    // 地图边界 / 空处：逐轴夹回有地面的格子
    if (y < 9) this._bounds(p, r, y > 0.1);
    return hit;
  }
  _solidCell(cx, cz) { const c = this.at(cx, cz); return isVoid(c); }
  _bounds(p, r) {
    const cx = this.CX(p.x), cz = this.CZ(p.z), lx = p.x - this.ox - cx * CELL, lz = p.z - this.oz - cz * CELL;
    if (this._solidCell(cx - 1, cz) && lx < r) p.x += r - lx;
    if (this._solidCell(cx + 1, cz) && lx > CELL - r) p.x -= lx - (CELL - r);
    if (this._solidCell(cx, cz - 1) && lz < r) p.z += r - lz;
    if (this._solidCell(cx, cz + 1) && lz > CELL - r) p.z -= lz - (CELL - r);
    p.x = clamp(p.x, this.ox + r, -this.ox - r); p.z = clamp(p.z, this.oz + r, -this.oz - r);
  }

  // ---------- 视线 ----------
  /** 半径 r 的圆能否从 a 直线走到 b */
  los(ax, az, bx, bz, r = 0.3, { skip = null, h = 0 } = {}) {
    const dx = bx - ax, dz = bz - az, x0 = Math.min(ax, bx) - r, x1 = Math.max(ax, bx) + r, z0 = Math.min(az, bz) - r, z1 = Math.max(az, bz) + r;
    for (const s of this.solids) {
      if (!s.on || s.h < h || (skip && s.tag === skip) || s.x1 < x0 || s.x0 > x1 || s.z1 < z0 || s.z0 > z1) continue;
      let t0 = 0, t1 = 1, ok = true;
      for (let k = 0; k < 2 && ok; k++) {
        const o = k ? az : ax, d = k ? dz : dx, lo = (k ? s.z0 : s.x0) - r, hi = (k ? s.z1 : s.x1) + r;
        if (Math.abs(d) < 1e-6) { if (o <= lo || o >= hi) ok = false; } else {
          let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 >= t1) ok = false;
        }
      }
      if (ok) return false;
    }
    return true;
  }

  // ---------- 寻路（1m 网格） ----------
  nav(r = 0.42) {
    let n = this.navs.get(r);
    if (!n) { n = this._buildNav(r); this.navs.set(r, n); }
    return n;
  }
  invalidate() { this.navs.clear(); }
  _buildNav(r) {
    const NW = this.W * 2, NH = this.H * 2, free = new Uint8Array(NW * NH);
    const save = this.circles; this.circles = [];
    for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
      const x = this.ox + i + 0.5, z = this.oz + j + 0.5, c = this.at(i >> 1, j >> 1);
      if (isVoid(c) || c === 'E') continue;
      let ok = 1;
      for (const s of this.near(x, z)) {
        if (!s.on) continue;
        const qx = clamp(x, s.x0, s.x1), qz = clamp(z, s.z0, s.z1);
        if ((x - qx) ** 2 + (z - qz) ** 2 < r * r) { ok = 0; break; }
      }
      free[j * NW + i] = ok;
    }
    this.circles = save;
    return { r, NW, NH, free, field: new Map() };
  }
  node(n, x, z) { // 最近的可走结点
    const i = clamp(Math.floor(x - this.ox), 0, n.NW - 1), j = clamp(Math.floor(z - this.oz), 0, n.NH - 1);
    if (n.free[j * n.NW + i]) return j * n.NW + i;
    let best = -1, bd = 1e9;
    for (let R = 1; R < 6 && best < 0; R++) for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const u = i + a, v = j + b;
      if (u < 0 || v < 0 || u >= n.NW || v >= n.NH || !n.free[v * n.NW + u]) continue;
      const d = (this.ox + u + 0.5 - x) ** 2 + (this.oz + v + 0.5 - z) ** 2;
      if (d < bd) { bd = d; best = v * n.NW + u; }
    }
    return best;
  }
  /** 从 (x,z) 出发的距离场（Dial 桶队列，直 10 斜 14）。out 可复用 */
  distField(x, z, r = 0.42, out = null) {
    const n = this.nav(r), N = n.NW * n.NH, f = out && out.length === N ? out : new Int32Array(N);
    f.fill(1e9); f.nav = n;
    const s = this.node(n, x, z);
    if (s < 0) return f;
    f[s] = 0;
    const Q = [[s]]; const { NW, NH, free } = n;
    for (let d = 0; d < Q.length; d++) {
      const q = Q[d]; if (!q) continue;
      for (let k = 0; k < q.length; k++) {
        const c = q[k]; if (f[c] !== d) continue;
        const ci = c % NW, cj = (c / NW) | 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          if (!a && !b) continue;
          const u = ci + a, v = cj + b; if (u < 0 || v < 0 || u >= NW || v >= NH) continue;
          const m = v * NW + u; if (!free[m]) continue;
          if (a && b && (!free[cj * NW + u] || !free[v * NW + ci])) continue;
          const nd = d + (a && b ? 14 : 10);
          if (nd < f[m]) { f[m] = nd; (Q[nd] ||= []).push(m); }
        }
      }
      Q[d] = null;
    }
    return f;
  }
  /** 距离（米）。不可达返回 Infinity */
  dist(f, x, z) { const k = this.node(f.nav, x, z); return k < 0 || f[k] >= 1e9 ? Infinity : f[k] / 10; }
  /** 沿距离场朝目标走：返回可直达的最远引导点（写入 out） */
  steer(f, x, z, r, out, goal) {
    const n = f.nav, { NW, NH } = n;
    if (goal && this.los(x, z, goal.x, goal.z, r)) { out.x = goal.x; out.z = goal.z; return true; }
    let c = this.node(n, x, z);
    if (c < 0 || f[c] >= 1e9) return false;
    out.x = this.ox + (c % NW) + 0.5; out.z = this.oz + ((c / NW) | 0) + 0.5;
    for (let s = 0; s < 14 && f[c] > 0; s++) {
      const ci = c % NW, cj = (c / NW) | 0; let b = c;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const i = ci + u, j = cj + v; if (i < 0 || j < 0 || i >= NW || j >= NH) continue;
        const m = j * NW + i; if (f[m] >= f[b]) continue;
        if (u && v && (!n.free[cj * NW + i] || !n.free[j * NW + ci])) continue;
        b = m;
      }
      if (b === c) break; c = b;
      const px = this.ox + (c % NW) + 0.5, pz = this.oz + ((c / NW) | 0) + 0.5;
      if (s > 0 && !this.los(x, z, px, pz, r)) break;
      out.x = px; out.z = pz;
    }
    return true;
  }
  /** A→B 的完整折线（已拉直）。不可达返回 null */
  path(ax, az, bx, bz, r = 0.42) {
    const f = this.distField(bx, bz, r, (this._pf ||= null)); this._pf = f;
    const n = f.nav, { NW, NH } = n;
    let c = this.node(n, ax, az);
    if (c < 0 || f[c] >= 1e9) return null;
    const raw = [{ x: ax, z: az }];
    while (f[c] > 0) {
      const ci = c % NW, cj = (c / NW) | 0; let b = c;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const i = ci + u, j = cj + v; if (i < 0 || j < 0 || i >= NW || j >= NH) continue;
        const m = j * NW + i; if (f[m] >= f[b] || (u && v && (!n.free[cj * NW + i] || !n.free[j * NW + ci]))) continue;
        b = m;
      }
      if (b === c) break; c = b;
      raw.push({ x: this.ox + (c % NW) + 0.5, z: this.oz + ((c / NW) | 0) + 0.5 });
    }
    raw.push({ x: bx, z: bz });
    const out = [raw[0]]; let i = 0;
    while (i < raw.length - 1) {
      let k = i + 1;
      for (let j = Math.min(raw.length - 1, i + 24); j > i + 1; j--) if (this.los(raw[i].x, raw[i].z, raw[j].x, raw[j].z, r)) { k = j; break; }
      out.push(raw[k]); i = k;
    }
    return out;
  }
}
