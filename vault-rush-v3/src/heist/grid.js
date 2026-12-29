// 关卡的逻辑骨架：解析 ASCII 地图 → 墙体 / 碰撞盒 / 寻路。纯逻辑，不依赖 three。
import { clamp } from '../core/util.js';
import { BUMP } from '../data/tune/body.js';

export const CELL = 2;
const WALLISH = '#%';
const FLOORY = '.:;,@VOX';
export const isWall = (c) => WALLISH.includes(c);
const isVoid = (c) => c === ' ';
const THICK = { '#': 0.7, '%': 1.1 };
export const STEP = 0.5, RES = CELL / STEP; // 寻路网格
const SP = { x: 0, z: 0 }, FAR = 1e9, BUCK = Array.from({ length: 8 }, () => []), OUT = { out: true };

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
    this.van.door = { x: v.x - 2.02, z: this.van.z - 1.35 };  // 驾驶座旁
    this.start = this.marks['@']?.[0]; if (map.spawn) { const [cx, cz] = map.spawn; this.start = { cx: Math.floor(cx), cz: Math.floor(cz), x: this.X(cx), z: this.Z(cz), c: '@' }; } // 地图写了 spawn 的从那儿开始（零号金库、翻墙进的那几处）
    this.solidBox(v.x - 1.06, this.van.z - 2.5, v.x + 1.06, this.van.rear, { tag: 'van', h: 2.3 });
    this.front = this._front();
    // 空处与地图外都是实心
    this.navs = new Map();
  }
  /** 正门：院子进大厅的那个门洞 { x0, x1, x, w, z }（z 为墙中线，院子在 −Z 一侧） */
  _front() {
    const s = this.marks['@']?.[0] || this.start; let cz = s.cz + 1; while (cz < this.H - 1 && !this.rows[cz].includes('#')) cz++;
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
   * 把半径 r 的圆推出实体。p 就地修改；返回 0 或命中的穿透量，法线写入 this.nx/nz，撞的是谁 hitTag hitObj，碰在哪一点 hitX/hitZ（盒子表面上）。
   * y: 高度高于实体时忽略（抛掷物）；skip: 忽略的 tag。实体写了 c = 四角圆掉多少米：圆桌、木桶不再有看不见的方角（寻路仍按整个方盒算，只会更宽松）
   */
  resolve(p, r, { y = 0, skip = null, circles = true, self = null } = {}) {
    let hit = 0; this.nx = this.nz = 0; this.hitTag = this.hitObj = null;
    for (let it = 0; it < 3; it++) {
      let best = 0, bx = 0, bz = 0, tag = null, ob = null, cx = 0, cz = 0;
      for (const s of this.near(p.x, p.z)) {
        if (!s.on || y > s.h || (skip && skip === s.tag)) continue;
        const c = s.c || 0, rc = r + c, qx = clamp(p.x, s.x0 + c, s.x1 - c), qz = clamp(p.z, s.z0 + c, s.z1 - c);
        let dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= rc * rc) continue;
        let d = Math.sqrt(d2), pen;
        if (d > 1e-5) { pen = rc - d; dx /= d; dz /= d; } else { // 圆心在盒内：走最近的边
          const l = p.x - s.x0, rr = s.x1 - p.x, t = p.z - s.z0, b = s.z1 - p.z, m = Math.min(l, rr, t, b);
          dx = m === l ? -1 : m === rr ? 1 : 0; dz = dx ? 0 : m === t ? -1 : 1; pen = m + r;
        }
        if (pen > best) { best = pen; bx = dx; bz = dz; tag = s.tag; ob = s; cx = qx + dx * c; cz = qz + dz * c; }
      }
      if (circles) for (const c of this.circles) {
        if (c === self || !c.on || y > c.h) continue;
        const dx = p.x - c.x, dz = p.z - c.z, R = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-4, pen = R - d;
        if (pen > best) { best = pen; bx = dx / d; bz = dz / d; tag = c.tag; ob = c; cx = c.x + bx * c.r; cz = c.z + bz * c.r; }
      }
      if (best <= 1e-6) break;
      p.x += bx * best; p.z += bz * best;
      if (best > hit) { hit = best; this.nx = bx; this.nz = bz; this.hitTag = tag; this.hitObj = ob; this.hitX = cx; this.hitZ = cz; }
    }
    // 地图边界 / 空处：逐轴夹回有地面的格子
    if (y < 9) this._bounds(p, r, y > 0.1);
    return hit;
  }
  /** 半径 r 的圆放在这儿碰不碰东西（只看，不动谁） */
  free(x, z, r) { const p = SP; p.x = x; p.z = z; const { nx, nz, hitTag, hitObj, hitX, hitZ } = this, k = !this.resolve(p, r) && Math.abs(p.x - x) + Math.abs(p.z - z) < 1e-6; this.nx = nx; this.nz = nz; this.hitTag = hitTag; this.hitObj = hitObj; this.hitX = hitX; this.hitZ = hitZ; return k; }
  /**
   * 人朝 (dx, dz) 走，被 o 的一面顶住了（法线 nx nz）：身子离这一面的哪一头不到 reach 米、那头又过得去，就返回该往哪边让。
   * 结果写进 out = { x, z, d 差多少米 }；两头都不行返回 null
   */
  round(p, r, dx, dz, nx, nz, o, reach, out) {
    const X = Math.abs(nx) > Math.abs(nz), a = X ? p.z : p.x, lo = (o.r ? (X ? o.z : o.x) - o.r : X ? o.z0 : o.x0) - r - 0.02, hi = (o.r ? (X ? o.z : o.x) + o.r : X ? o.z1 : o.x1) + r + 0.02, side = X ? dz : dx; let best = null;
    for (const [e, s] of [[lo, -1], [hi, 1]]) {
      const d = Math.abs(e - a); if (d > reach || (s > 0 ? e < a : e > a) || side * s < -0.45 || (best && best.d <= d)) continue; // 人明明往另一头按的，不跟他拧着来
      const x = X ? p.x : e, z = X ? e : p.z, test = r - BUMP.ease.gap; if (!this.free((p.x + x) / 2, (p.z + z) / 2, test) || !this.free(x, z, test) || !this.free(x - nx * 0.3, z - nz * 0.3, test)) continue; // 让过去以后还得真的走得动
      best = out; out.x = X ? 0 : s; out.z = X ? s : 0; out.d = d;
    }
    return best;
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
  los(ax, az, bx, bz, r = 0.3, { skip = null, h = 0, out = false } = {}) { // out：起点自己陷在里头的那几块不算挡着
    const dx = bx - ax, dz = bz - az, x0 = Math.min(ax, bx) - r, x1 = Math.max(ax, bx) + r, z0 = Math.min(az, bz) - r, z1 = Math.max(az, bz) + r;
    for (const s of this.solids) {
      if (!s.on || s.h < h || (skip && s.tag === skip) || s.x1 < x0 || s.x0 > x1 || s.z1 < z0 || s.z0 > z1 || (out && ax > s.x0 && ax < s.x1 && az > s.z0 && az < s.z1)) continue;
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

  // ---------- 寻路（0.5m 网格，结点落在半米线上：格心、格边都有，2m 的门洞推车也过得去） ----------
  nav(r = 0.42, bare = false) { // bare：不把停着的钞票垛、巨像算作障碍
    const key = bare ? -r : r; let n = this.navs.get(key);
    if (!n) { n = this._buildNav(r, bare); this.navs.set(key, n); }
    return n;
  }
  invalidate() { this.navs.clear(); this.ver = (this.ver || 0) + 1; }
  /** 可走结点：先全开，再按每个碰撞盒把离它不到 r 的结点抹掉（比逐点查快得多） */
  _buildNav(r, bare) {
    const NW = this.W * RES, NH = this.H * RES, free = new Uint8Array(NW * NH).fill(1), rr = r * r - 1e-6, { ox, oz } = this;
    const cut = (x0, z0, x1, z1) => {
      const i0 = Math.max(0, Math.ceil((x0 - r - ox) / STEP)), i1 = Math.min(NW - 1, Math.floor((x1 + r - ox) / STEP)), j0 = Math.max(0, Math.ceil((z0 - r - oz) / STEP)), j1 = Math.min(NH - 1, Math.floor((z1 + r - oz) / STEP));
      for (let j = j0; j <= j1; j++) { const z = oz + j * STEP, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0; for (let i = i0; i <= i1; i++) { const x = ox + i * STEP, dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0; if (dx * dx + dz * dz < rr) free[j * NW + i] = 0; } }
    };
    for (const s of this.solids) if (s.on) cut(s.x0, s.z0, s.x1, s.z1);
    for (let cz = 0; cz < this.H; cz++) for (let cx = 0; cx < this.W; cx++) { const c = this.at(cx, cz); if (isVoid(c) || c === 'E') cut(ox + cx * CELL, oz + cz * CELL, ox + (cx + 1) * CELL, oz + (cz + 1) * CELL); }
    if (!bare) for (const c of this.circles) if (c.on && !c.moving) { // 停着的重货：绕着走
      const R = c.r + r, i0 = Math.max(0, Math.ceil((c.x - R - ox) / STEP)), i1 = Math.min(NW - 1, Math.floor((c.x + R - ox) / STEP)), j0 = Math.max(0, Math.ceil((c.z - R - oz) / STEP)), j1 = Math.min(NH - 1, Math.floor((c.z + R - oz) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((ox + i * STEP - c.x) ** 2 + (oz + j * STEP - c.z) ** 2 < R * R) free[j * NW + i] = 0;
    }
    const B = 1e3; cut(-B, -B, B, oz); cut(-B, -oz, B, B); cut(-B, -B, ox, B); cut(-ox, -B, B, B); // 地图外
    return { r, NW, NH, free, bare };
  }
  nodeX(n, k) { return this.ox + (k % n.NW) * STEP; }
  nodeZ(n, k) { return this.oz + ((k / n.NW) | 0) * STEP; }
  node(n, x, z) { // 最近的可走结点；挡在薄隔断另一侧的不算。起点陷在家具里（东西贴着柜子放）的时候，那件家具自己不算隔断，不然身边几圈全被罚，反倒挑中柜子背面 2.5 米外的
    const i = clamp(Math.round((x - this.ox) / STEP), 0, n.NW - 1), j = clamp(Math.round((z - this.oz) / STEP), 0, n.NH - 1);
    if (n.free[j * n.NW + i]) return j * n.NW + i;
    let best = -1, bd = 1e9;
    for (let R = 1; R < 13 && (best < 0 || bd > (R - 0.5) ** 2 * STEP * STEP); R++) for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a += Math.abs(b) === R ? 1 : 2 * R) {
      const u = i + a, v = j + b;
      if (u < 0 || v < 0 || u >= n.NW || v >= n.NH || !n.free[v * n.NW + u]) continue;
      const px = this.ox + u * STEP, pz = this.oz + v * STEP, d = (px - x) ** 2 + (pz - z) ** 2 + (R < 5 && !this.los(x, z, px, pz, 0, OUT) ? 9 : 0);
      if (d < bd) { bd = d; best = v * n.NW + u; }
    }
    return best;
  }
  /** 从 (x,z) 出发的距离场（环形桶队列，直 5 斜 7，单位 0.1 米）。out 可复用 */
  distField(x, z, r = 0.42, out = null, bare = false) {
    const n = this.nav(r, bare), N = n.NW * n.NH, f = out && out.length === N ? out : new Int32Array(N);
    f.fill(FAR); f.nav = n;
    const s = this.node(n, x, z);
    if (s < 0) return f;
    f[s] = 0; const { NW, NH, free } = n;
    for (const q of BUCK) q.length = 0;
    BUCK[0].push(s);
    for (let d = 0, idle = 0; idle < 8; d++) {
      const q = BUCK[d & 7]; if (!q.length) { idle++; continue; } idle = 0;
      for (let k = 0; k < q.length; k++) {
        const c = q[k]; if (f[c] !== d) continue;
        const ci = c % NW, cj = (c / NW) | 0, w = ci > 0 && free[c - 1], e = ci < NW - 1 && free[c + 1], u = cj > 0 && free[c - NW], v = cj < NH - 1 && free[c + NW], a = d + 5, b = d + 7;
        if (w && a < f[c - 1]) { f[c - 1] = a; BUCK[a & 7].push(c - 1); }
        if (e && a < f[c + 1]) { f[c + 1] = a; BUCK[a & 7].push(c + 1); }
        if (u && a < f[c - NW]) { f[c - NW] = a; BUCK[a & 7].push(c - NW); }
        if (v && a < f[c + NW]) { f[c + NW] = a; BUCK[a & 7].push(c + NW); }
        // 斜走要两边都空，免得蹭角
        if (u && w && free[c - NW - 1] && b < f[c - NW - 1]) { f[c - NW - 1] = b; BUCK[b & 7].push(c - NW - 1); }
        if (u && e && free[c - NW + 1] && b < f[c - NW + 1]) { f[c - NW + 1] = b; BUCK[b & 7].push(c - NW + 1); }
        if (v && w && free[c + NW - 1] && b < f[c + NW - 1]) { f[c + NW - 1] = b; BUCK[b & 7].push(c + NW - 1); }
        if (v && e && free[c + NW + 1] && b < f[c + NW + 1]) { f[c + NW + 1] = b; BUCK[b & 7].push(c + NW + 1); }
      }
      q.length = 0;
    }
    return f;
  }
  /** 距离（米）。不可达返回 Infinity */
  dist(f, x, z) { const k = this.node(f.nav, x, z); return k < 0 || f[k] >= FAR ? Infinity : f[k] / 10; }
  /** 直线上有没有停着的重货挡路 */
  _heavy(ax, az, bx, bz, r) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (const c of this.circles) { if (!c.on || c.moving) continue; const t = clamp(((c.x - ax) * dx + (c.z - az) * dz) / l2, 0, 1), ex = ax + dx * t - c.x, ez = az + dz * t - c.z, R = c.r + r; if (ex * ex + ez * ez < R * R && (ax - c.x) ** 2 + (az - c.z) ** 2 > ex * ex + ez * ez + 1e-4) return true; }
    return false;
  }
  _clear(n, ax, az, bx, bz, r) { return this.los(ax, az, bx, bz, r) && (n.bare || !this._heavy(ax, az, bx, bz, r)); }
  /** 距离场上更近一步的邻居；没有返回自己 */
  _down(f, c) {
    const { NW, NH, free } = f.nav, ci = c % NW, cj = (c / NW) | 0; let b = c;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const i = ci + u, j = cj + v; if (i < 0 || j < 0 || i >= NW || j >= NH) continue;
      const m = j * NW + i; if (f[m] >= f[b] || (u && v && (!free[cj * NW + i] || !free[j * NW + ci]))) continue;
      b = m;
    }
    return b;
  }
  /** 沿距离场朝目标走：返回可直达的最远引导点（写入 out） */
  steer(f, x, z, r, out, goal) {
    const n = f.nav;
    if (goal && this._clear(n, x, z, goal.x, goal.z, r)) { out.x = goal.x; out.z = goal.z; return true; }
    let c = this.node(n, x, z);
    if (c < 0 || f[c] >= FAR) return false;
    out.x = this.nodeX(n, c); out.z = this.nodeZ(n, c);
    for (let s = 0; s < 28 && f[c] > 0; s++) {
      const b = this._down(f, c); if (b === c) break; c = b;
      const px = this.nodeX(n, c), pz = this.nodeZ(n, c);
      if (s > 0 && !this._clear(n, x, z, px, pz, r)) break;
      out.x = px; out.z = pz;
    }
    return true;
  }
  /** A→B 的完整折线（已拉直）。不可达返回 null */
  path(ax, az, bx, bz, r = 0.42) {
    const f = this.distField(bx, bz, r, (this._pf ||= null)); this._pf = f;
    const n = f.nav; let c = this.node(n, ax, az);
    if (c < 0 || f[c] >= FAR) return null;
    const raw = [{ x: ax, z: az }];
    while (f[c] > 0) { const b = this._down(f, c); if (b === c) break; c = b; raw.push({ x: this.nodeX(n, c), z: this.nodeZ(n, c) }); }
    raw.push({ x: bx, z: bz });
    const out = [raw[0]]; let i = 0;
    while (i < raw.length - 1) {
      let k = i + 1;
      for (let j = Math.min(raw.length - 1, i + 48); j > i + 1; j--) if (this._clear(n, raw[i].x, raw[i].z, raw[j].x, raw[j].z, r)) { k = j; break; }
      out.push(raw[k]); i = k;
    }
    return out;
  }
}
