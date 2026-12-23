// 可变形地形：高度场 + 土层硬度 + 塌方 + 会流动的水
import { noise2, fbm, clamp, lerp, smooth, mulberry32 } from './rng.js';
import { DISH_R } from './constants.js';

export const N = 192;              // 每边格子数
export const CELL = 0.8;           // 每格米数
export const VN = N + 1;           // 每边顶点数
export const HALF = (N * CELL) / 2;
export const VCOUNT = VN * VN;
export const SEA = 0;              // 海平面
export const MAX_H = 26;

export const MAT = { SOIL: 0, CLAY: 1, ROCK: 2, SKIN: 3 };
// 各层占"地表到鲸鱼皮"总厚度的比例
export const F_CLAY = 0.34, F_ROCK = 0.68;

const REPOSE = [0.98, 2.3, 5.0, 5.0]; // 各层能保持的最大坡度 tan（松土永远开得上去）
const REPOSE_PACKED = 3.0;           // 压实的滑道/坡道
const SQ2 = Math.SQRT2;
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [-1, 1, SQ2], [1, -1, SQ2], [-1, -1, SQ2]];

export class Terrain {
  constructor(seed) {
    this.seed = seed | 0;
    this.h = new Float32Array(VCOUNT);
    this.nat = new Float32Array(VCOUNT);  // 岛屿天然地貌（只由种子决定）
    this.h0 = new Float32Array(VCOUNT);   // 本班次的原始地表（天然 + 起伏 + 蛤总凹盘）
    this.skin = new Float32Array(VCOUNT); // 鲸鱼皮（挖不动的底）
    this.thick = new Float32Array(VCOUNT);
    this.w = new Float32Array(VCOUNT);    // 水深
    this.fr = new Float32Array(VCOUNT);   // 向右水流
    this.fd = new Float32Array(VCOUNT);   // 向下水流
    this.pk = new Uint8Array(VCOUNT);     // 0 生土 1 压实的滑道/坡道 2 护堤
    this.own = new Uint8Array(VCOUNT);    // 谁修的（玩家槽位+1）
    this.lock = new Uint8Array(VCOUNT);   // 1 = 不可编辑
    this.sea = new Uint8Array(VCOUNT);    // 1 = 海（恒定水面）
    this.dirtyMask = new Uint8Array(VCOUNT);
    this.dirty = [];                      // 自上次取走以来改变的顶点
    this.actMask = new Uint8Array(VCOUNT);
    this.active = [];                     // 等待塌方检查的顶点
    this.waterAwake = 0;
    this.generate();
    this.setBase(0, makeHub(this, 0));
    this.reset();
  }

  generate() {
    const s = this.seed, rnd = mulberry32(s ^ 0x5bd1);
    // 鱼钩、喷气孔的位置
    const ha = rnd() * Math.PI * 2;
    this.hook = { x: Math.round(Math.cos(ha) * 34), z: Math.round(Math.sin(ha) * 34) };
    const ba = ha + Math.PI + (rnd() - 0.5) * 0.7;
    this.blow = { x: Math.round(Math.cos(ba) * 27), z: Math.round(Math.sin(ba) * 27) };
    // 几个"皮薄"的地方：不用挖太深就能碰到粉肉
    const thin = [];
    for (let k = 0; k < 3; k++) {
      const a = ha + 1.1 + k * 1.3, r = 26 + rnd() * 16;
      thin.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
      const id = j * VN + i;
      const x = i * CELL - HALF, z = j * CELL - HALF;
      const r = Math.sqrt(x * x + z * z);
      const rr = r + (fbm(x * 0.045 + 50, z * 0.045 + 50, s + 5, 2) - 0.5) * 14 * smooth(16, 50, r); // 不规则海岸
      const A = 2.6 + 5.2 * fbm(x * 0.03 + 9, z * 0.03 + 9, s + 11, 2);
      let y;
      if (rr < 43) y = 4.2 + A * smooth(8, 43, rr);
      else if (rr < 62) y = lerp(4.2 + A, 0.9, smooth(43, 62, rr));
      else y = lerp(0.9, -5.5, smooth(62, 74, rr));
      y += (fbm(x * 0.1, z * 0.1, s + 23, 3) - 0.5) * 2.4 * smooth(8, 20, r) * smooth(74, 58, rr);
      let depth = 8.4 + 2.2 * fbm(x * 0.05 + 20, z * 0.05 + 20, s + 31, 2);
      for (const [tx, tz] of thin) {
        const d = Math.sqrt((x - tx) * (x - tx) + (z - tz) * (z - tz));
        depth = lerp(5.2, depth, smooth(2, 9, d));
      }
      this.nat[id] = y;
      this.thick[id] = depth;
      this.sea[id] = rr > 67 && y < -1 ? 1 : 0;
      this.w[id] = 0;
    }
  }

  // 设定本班次的地表。hub 换位置 = 换一道新谜题
  setBase(seed2, hub) {
    this.seed2 = seed2; this.hub = hub;
    const { nat, h0, skin, thick, lock } = this;
    for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
      const id = j * VN + i;
      const x = i * CELL - HALF, z = j * CELL - HALF;
      const r = Math.sqrt(x * x + z * z);
      const land = smooth(63, 50, r);
      const dx = x - hub.x, dz = z - hub.z, d = Math.sqrt(dx * dx + dz * dz);
      let y = nat[id];
      if (seed2) y += (noise2(x * 0.08, z * 0.08, seed2) - 0.5) * 2.6 * land;
      if (hub.lift) y += hub.lift * smooth(26, 9, d) * land;
      // 环形土埂：拦住滚动的宝贝，直到有人挖开缺口
      const g = (d - 20.5) / 2.7;
      if (g > -3 && g < 3) y += 2.7 / (1 + g * g * g * g * 1.6) * land * (0.72 + 0.5 * noise2(x * 0.12 + 7, z * 0.12, this.seed + 77));
      let lk = 0;
      // 蛤总凹盘
      const dish = hub.y + Math.max(0, d - 2) * 0.17;
      if (d < 16) y = lerp(dish, y, smooth(DISH_R + 0.8, 16, d));
      if (d < DISH_R + 0.5) lk = 1;
      for (const q of hub.pads) {
        const e = Math.sqrt((x - q.x) * (x - q.x) + (z - q.z) * (z - q.z));
        if (e < q.r + 3) y = lerp(hub.y + 1.3, y, smooth(q.r, q.r + 3, e));
        if (e < q.r) lk = 1;
      }
      const b = Math.sqrt((x - this.blow.x) ** 2 + (z - this.blow.z) ** 2);
      if (b < 3.4) lk = 1;
      if (i < 2 || j < 2 || i > N - 2 || j > N - 2) lk = 1;
      lock[id] = lk;
      h0[id] = Math.round(y * 100) / 100;
      skin[id] = Math.round(Math.min(nat[id] - thick[id], y - 4.6) * 100) / 100;
    }
  }

  // 恢复到原始地表
  reset() {
    this.h.set(this.h0); this.pk.fill(0); this.own.fill(0);
    this.fr.fill(0); this.fd.fill(0);
    for (let id = 0; id < VCOUNT; id++) this.w[id] = this.seaWater(id);
    for (const id of this.active) this.actMask[id] = 0;
    this.active = [];
  }

  seaWater(id) {
    if (this.h0[id] >= SEA) return 0;
    const x = (id % VN) * CELL - HALF, z = ((id / VN) | 0) * CELL - HALF;
    return x * x + z * z > 50 * 50 ? SEA - this.h0[id] : 0;
  }

  // ---------- 采样 ----------
  // 与渲染网格相同的三角剖分，保证轮子不会穿进地面
  height(x, z, a = this.h) {
    let u = (x + HALF) / CELL, v = (z + HALF) / CELL;
    u = clamp(u, 0, N - 0.0001); v = clamp(v, 0, N - 0.0001);
    const i = u | 0, j = v | 0, fx = u - i, fz = v - j;
    const id = j * VN + i;
    const A = a[id], B = a[id + 1], C = a[id + VN], D = a[id + VN + 1];
    // 沿等高线方向切四边形（规则和 terrainview.quad 一致）
    if (Math.abs(A - D) < Math.abs(B - C) - 0.02) return fz > fx ? A + (D - C) * fx + (C - A) * fz : A + (B - A) * fx + (D - B) * fz;
    return fx + fz < 1 ? A + (B - A) * fx + (C - A) * fz : D + (C - D) * (1 - fx) + (B - D) * (1 - fz);
  }

  grad(x, z, e = 0.5) {
    return [
      (this.height(x + e, z) - this.height(x - e, z)) / (2 * e),
      (this.height(x, z + e) - this.height(x, z - e)) / (2 * e),
    ];
  }

  waterDepth(x, z) { return this.height(x, z, this.w); }

  idx(x, z) {
    const i = clamp(Math.round((x + HALF) / CELL), 0, N), j = clamp(Math.round((z + HALF) / CELL), 0, N);
    return j * VN + i;
  }

  // 0..1.. ：已挖穿的比例。负数 = 上面有新堆的土
  frac(id) { return (this.h0[id] - this.h[id]) / (this.h0[id] - this.skin[id]); }

  matAt(id) {
    const f = this.frac(id);
    return this.h[id] - this.skin[id] < 0.06 ? MAT.SKIN : f < F_CLAY ? MAT.SOIL : f < F_ROCK ? MAT.CLAY : MAT.ROCK;
  }

  // ---------- 编辑 ----------
  touch(id) {
    if (!this.dirtyMask[id]) { this.dirtyMask[id] = 1; this.dirty.push(id); }
    if (!this.actMask[id]) { this.actMask[id] = 1; this.active.push(id); }
  }

  takeDirty() {
    const d = this.dirty;
    for (const id of d) this.dirtyMask[id] = 0;
    this.dirty = [];
    return d;
  }

  forDisc(x, z, r, fn) {
    const i0 = Math.max(0, Math.ceil((x - r + HALF) / CELL)), i1 = Math.min(N, Math.floor((x + r + HALF) / CELL));
    const j0 = Math.max(0, Math.ceil((z - r + HALF) / CELL)), j1 = Math.min(N, Math.floor((z + r + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - HALF - x, dz = j * CELL - HALF - z, d2 = dx * dx + dz * dz;
      if (d2 <= r * r) fn(j * VN + i, d2 / (r * r));
    }
  }

  // 开槽：沿 (dx,dz) 方向推进的铲刀，槽底压实、两侧自动起护堤
  trench(x, z, dx, dz, hw, floorY, speeds, own) {
    let vol = 0, skin = 0, n = 0, mat = 0;
    const R = hw + 1.7;
    this.forDisc(x, z, R, (id) => {
      if (this.lock[id]) return;
      const px = (id % VN) * CELL - HALF - x, pz = ((id / VN) | 0) * CELL - HALF - z;
      const al = px * dx + pz * dz, la = Math.abs(px * dz - pz * dx);
      if (al < -1.1 || al > 1.0) return;
      if (la <= hw) {
        const m = this.matAt(id); n++; if (m > mat) mat = m;
        const lim = Math.max(floorY, this.skin[id]);
        const dh = this.h[id] - lim;
        if (dh > 0.004) {
          if (m === MAT.SKIN) { skin++; return; }
          const mv = Math.min(dh, Math.max(0.05, dh * 0.42) * speeds[m]);
          this.h[id] -= mv; vol += mv * CELL * CELL;
        } else if (dh < -0.004 && dh > -0.7) this.h[id] -= dh * 0.4; // 填平小坑，免得卡住
        else if (dh < -0.7) return;
        this.pk[id] = 1; this.own[id] = own;
        this.touch(id);
      } else if (la <= hw + 1.15 && this.pk[id] !== 1) {
        const top = floorY + 1.45 - Math.abs(la - hw - 0.55) * 0.5;
        if (this.h[id] < top && this.h[id] > floorY - 0.8) {
          this.h[id] += (top - this.h[id]) * 0.3; this.pk[id] = 2; this.own[id] = own;
          this.touch(id);
        }
      }
    });
    if (vol > 0) this.waterAwake = 240;
    return { vol, skin: n ? skin / n : 0, mat };
  }

  // 铺坡：在 (x,z) 朝 (dx,dz) 方向盖一块压实的楔形坡道
  wedge(x, z, dx, dz, len, hw, rise, y0, own) {
    let vol = 0;
    const cx = x + dx * len / 2, cz = z + dz * len / 2;
    this.forDisc(cx, cz, len / 2 + hw + 0.5, (id) => {
      if (this.lock[id]) return;
      const px = (id % VN) * CELL - HALF - x, pz = ((id / VN) | 0) * CELL - HALF - z;
      const al = px * dx + pz * dz, la = Math.abs(px * dz - pz * dx);
      if (al < -0.4 || al > len + 0.2 || la > hw) return;
      const y = Math.min(MAX_H, y0 + rise * clamp(al / len, 0, 1));
      if (this.h[id] < y) { vol += (y - this.h[id]) * CELL * CELL; this.h[id] = y; }
      else if (this.h[id] < y + 0.6) this.h[id] = Math.max(y, this.skin[id]); // 抹平
      this.pk[id] = 1; this.own[id] = own;
      this.touch(id);
    });
    this.waterAwake = 240;
    return vol;
  }

  // 挖：speeds[mat] 是每层的速度系数。返回挖出的方量、碰到皮的程度、平均材质
  dig(x, z, r, power, speeds, floorY = -99) {
    let vol = 0, skin = 0, n = 0, mat = 0, hardN = 0;
    this.forDisc(x, z, r, (id, q) => {
      if (this.lock[id]) return;
      const m = this.matAt(id);
      n++; mat = Math.max(mat, m);
      if (m === MAT.SKIN) { skin++; return; }
      const sp = speeds[m];
      if (sp < 0.12) hardN++;
      let dh = power * (1 - q * q) * sp;
      const lim = Math.max(this.skin[id], floorY);
      dh = Math.min(dh, this.h[id] - lim);
      if (dh <= 0.0005) return;
      this.h[id] -= dh; vol += dh * CELL * CELL;
      if (dh > 0.02) this.pk[id] = 0;
      this.touch(id);
    });
    if (vol > 0) this.waterAwake = 240;
    return { vol, skin: n ? skin / n : 0, mat, hard: n ? hardN / n : 0 };
  }

  // 堆土：按体积堆成一个小土包，之后由塌方自然摊开
  deposit(x, z, vol, r = clamp(Math.cbrt(vol) * 1.15, 1.3, 4.5)) {
    let sum = 0;
    this.forDisc(x, z, r, (id, q) => { if (!this.lock[id]) sum += (1 - q) * (1 - q); });
    if (sum <= 0) return 0;
    const k = vol / (sum * CELL * CELL);
    this.forDisc(x, z, r, (id, q) => {
      if (this.lock[id]) return;
      const nh = Math.min(MAX_H, this.h[id] + k * (1 - q) * (1 - q));
      if (nh !== this.h[id]) { this.h[id] = nh; if (this.pk[id] && k * (1 - q) > 0.05) this.pk[id] = 0; this.touch(id); }
    });
    this.waterAwake = 240;
    return vol;
  }

  crater(x, z, r, depth, rim = 0.25) {
    let vol = 0;
    this.forDisc(x, z, r * 1.6, (id, q) => {
      if (this.lock[id]) return;
      const d = Math.sqrt(q) * 1.6; // 以 r 为单位
      let dh = d < 1 ? -depth * (1 - d * d) : depth * rim * (1 - (d - 1) / 0.6) * (d - 1) * 4;
      if (dh < 0) dh = -Math.min(-dh, this.h[id] - this.skin[id]);
      if (Math.abs(dh) < 0.001) return;
      this.h[id] += dh; vol -= dh * CELL * CELL; this.pk[id] = 0;
      this.touch(id);
    });
    this.waterAwake = 240;
    return vol;
  }

  // 塌方：坡度超过休止角的土往低处滑
  slump(budget = 2600) {
    if (!this.active.length) return 0;
    const list = this.active; this.active = [];
    const n = Math.min(list.length, budget);
    for (let k = n; k < list.length; k++) this.active.push(list[k]);
    for (let k = 0; k < n; k++) this.actMask[list[k]] = 0;
    let moved = 0;
    const h = this.h;
    for (let k = 0; k < n; k++) {
      const id = list[k];
      if (this.lock[id]) continue;
      const i = id % VN, j = (id / VN) | 0;
      for (const [di, dj, dist] of NB) {
        const a = i + di, b = j + dj;
        if (a < 1 || b < 1 || a >= N || b >= N) continue;
        const o = b * VN + a;
        const hi = h[id] >= h[o] ? id : o, lo = hi === id ? o : id;
        if (this.lock[lo] || this.lock[hi]) continue;
        const max = (this.pk[hi] ? REPOSE_PACKED : REPOSE[this.matAt(hi)]) * CELL * dist;
        const diff = h[hi] - h[lo];
        if (diff > max) {
          const mv = Math.min((diff - max) * 0.28, h[hi] - this.skin[hi]);
          if (mv < 0.004) continue;
          h[hi] -= mv; h[lo] += mv; moved += mv;
          this.touch(hi); this.touch(lo);
        }
      }
    }
    return moved;
  }

  // 水：虚拟管道模型。返回改变的顶点（给网络同步用）
  stepWater(dt, out) {
    if (this.waterAwake <= 0) return;
    this.waterAwake--;
    const { h, w, fr, fd, sea } = this;
    const k = 9 * dt;
    let busy = false;
    for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
      const id = j * VN + i, H = h[id] + w[id];
      const r = id + 1, d = id + VN;
      if (w[id] > 0.004 || w[r] > 0.004) fr[id] = fr[id] * 0.94 + k * (H - h[r] - w[r]); else fr[id] = 0;
      if (w[id] > 0.004 || w[d] > 0.004) fd[id] = fd[id] * 0.94 + k * (H - h[d] - w[d]); else fd[id] = 0;
    }
    // 限流：流出量不能超过存量
    for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
      const id = j * VN + i;
      if (sea[id]) continue;
      const L = id - 1, U = id - VN;
      const o = Math.max(0, fr[id]) + Math.max(0, fd[id]) + Math.max(0, -fr[L]) + Math.max(0, -fd[U]);
      if (o * dt > w[id]) {
        const s = o > 0 ? w[id] / (o * dt) : 0;
        if (fr[id] > 0) fr[id] *= s; if (fd[id] > 0) fd[id] *= s;
        if (fr[L] < 0) fr[L] *= s; if (fd[U] < 0) fd[U] *= s;
      }
    }
    for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
      const id = j * VN + i;
      if (sea[id]) { w[id] = Math.max(0, SEA - h[id]); continue; }
      const dw = (fr[id - 1] - fr[id] + fd[id - VN] - fd[id]) * dt;
      if (dw > 0.002 || dw < -0.002) { busy = true; if (out) out.add(id); }
      let nw = w[id] + dw;
      if (nw < 0.0) nw = 0;
      if (nw < 0.03 && h[id] + nw > SEA + 0.05) { nw = Math.max(0, nw - 0.002); if (out && w[id] > 0) out.add(id); } // 薄水会渗走
      w[id] = nw;
    }
    if (busy) this.waterAwake = Math.max(this.waterAwake, 40);
  }

  // 喷嚏之后：换新地表，旧坑保留 keep 比例。mask(x,z)=true 的地方原样保留
  quake(seed2, hub, keep = 0.3, mask = null) {
    const old = Float32Array.from(this.h0), oh = Float32Array.from(this.h), op = Uint8Array.from(this.pk), oo = Uint8Array.from(this.own);
    this.setBase(seed2, hub);
    this.reset();
    for (let id = 0; id < VCOUNT; id++) {
      if (this.lock[id]) continue;
      const d = oh[id] - old[id];
      if (d > -0.02 && d < 0.02) continue;
      const x = (id % VN) * CELL - HALF, z = ((id / VN) | 0) * CELL - HALF;
      if (mask && mask(x, z)) { this.h[id] = clamp(oh[id], this.skin[id], MAX_H); this.pk[id] = op[id]; this.own[id] = oo[id]; }
      else this.h[id] = clamp(this.h0[id] + d * keep, this.skin[id], MAX_H);
      this.touch(id);
    }
    for (let k = 0; k < 24 && this.active.length; k++) this.slump(1e9);
    this.waterAwake = 300;
    this.takeDirty();
  }

  // 与原始地表不同的格子（给新加入者 / 地震后全量同步）
  diffCells() {
    const c = [], w = [];
    for (let id = 0; id < VCOUNT; id++) {
      if (this.pk[id] || Math.abs(this.h[id] - this.h0[id]) > 0.008) c.push(id);
      if (Math.abs(this.w[id] - this.seaWater(id)) > 0.03) w.push(id);
    }
    return { c, w };
  }
}

// 蛤总搬到哪：k=0 在岛中心；之后随机换地方（低洼 / 山顶 / 海边）
export function makeHub(t, k) {
  let x = 0, z = 0, lift = 0;
  if (k > 0) {
    const rnd = mulberry32(t.seed * 31 + k * 977);
    const kind = k === 1 ? 'low' : ['low', 'hill', 'shore', 'mid'][(rnd() * 4) | 0];
    const bad = [[t.hook, 23], [t.blow, 20], [t.hub || { x: 0, z: 0 }, 22]];
    for (let tries = 0; tries < 60; tries++) {
      const a = rnd() * Math.PI * 2, r = kind === 'mid' ? rnd() * 10 : kind === 'shore' ? 42 + rnd() * 4 : 26 + rnd() * 10;
      x = Math.round(Math.cos(a) * r); z = Math.round(Math.sin(a) * r);
      if (bad.every(([p, m]) => Math.hypot(p.x - x, p.z - z) > m - tries * 0.2)) break;
    }
    lift = kind === 'hill' ? 4.5 : kind === 'mid' ? 0 : -6;   // 低洼处要够低，四周的货才滚得进来
  }
  let y = 0, n = 0;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { y += t.height(x + i * 3, z + j * 3, t.nat); n++; }
  y = Math.max(1.6, y / n + (lift ? lift : -1.4));
  const a0 = Math.hypot(x, z) > 5 ? Math.atan2(-z, -x) : 0.8;    // 商店开在朝岛心的一侧
  const at = (a, r) => ({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r });
  const shop = { ...at(a0 + 0.45, 14), r: 3.6 }, well = { ...at(a0 - 0.75, 13.5), r: 2.6 };
  return { k, x, z, y: Math.round(y * 100) / 100, lift, shop, well, pads: [shop, well] };
}

// 弧长不敏感的射线检测：返回命中点距离，或 -1
export function raycast(t, ox, oy, oz, dx, dy, dz, max = 120, step = 0.5) {
  let prev = 0;
  for (let s = 0; s <= max; s += step) {
    const y = oy + dy * s;
    if (y <= t.height(ox + dx * s, oz + dz * s)) {
      let a = prev, b = s;
      for (let k = 0; k < 8; k++) {
        const m = (a + b) / 2;
        if (oy + dy * m <= t.height(ox + dx * m, oz + dz * m)) b = m; else a = m;
      }
      return b;
    }
    prev = s;
    if (s > 30) step = 1;
  }
  return -1;
}
