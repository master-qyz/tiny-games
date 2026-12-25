// 粒子：几种形状各一个 InstancedMesh（同类粒子一次绘制），空的自动隐藏；运行时零分配。
import * as THREE from 'three';
import { cachedGeo, box, cyl, extrude, starPts } from './kit.js';
import { toyInst, billMat } from './materials.js';

const share = (x) => { x.userData.shared = true; return x; };
let _glow = null, _chip = null;
const glowMat = () => (_glow ||= share(new THREE.MeshBasicMaterial({ color: '#ffffff' })));
const chipMat = () => (_chip ||= share(new THREE.MeshStandardMaterial({ roughness: 0.35, side: THREE.DoubleSide })));
/** 微微卷曲的单张钞票，长边 1 */
const billGeo = () => cachedGeo('fx_bill', () => { const g = new THREE.PlaneGeometry(1, 0.46, 4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.09 * Math.sin(p.getX(i) * 5.2) + 0.03 * p.getY(i)); g.computeVertexNormals(); return g; });
const SHAPE = {
  puff: [() => cachedGeo('fx_puff', (k) => k.add(new THREE.IcosahedronGeometry(0.5, 2), '#ffffff', [1, 0, 0.22], { ao: 0.5 })), () => toyInst],
  fire: [() => cachedGeo('fx_fire', () => new THREE.IcosahedronGeometry(0.5, 1)), glowMat],
  streak: [() => cachedGeo('fx_streak', () => box(1, 0.16, 0.16, 0)), glowMat],
  bill: [billGeo, () => billMat],
  coin: [() => cachedGeo('fx_coin', (k) => { k.add(cyl(0.5, 0.5, 0.14, 12, 0.04), '#ffc02e', 'gold', { rx: Math.PI / 2, ao: 0 }); k.add(box(0.1, 0.44, 0.17, 0), '#ff9f1a', 'gold', { ao: 0 }); }), () => toyInst],
  star: [() => cachedGeo('fx_star', () => extrude(starPts(0.5, 0.23), 0.16, 0.03)), glowMat],
  chip: [() => cachedGeo('fx_chip', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.3, 0, 0.45, -0.38, 0.04, 0.1, 0.45, 0], 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); return g; }), chipMat],
  tag: [() => cachedGeo('fx_tag', () => new THREE.PlaneGeometry(1, 0.6)), chipMat],
};
// size 米；air 自身速度的空气阻力；g 重力；grow [起始, 峰值时刻, 结束] 尺寸曲线；spin 转速；hdr 亮度倍数（>1 泛光）；b 弹跳；flut 飘动
const KIND = {
  spark: { shape: 'streak', col: ['#ffd36b', '#ffb02e', '#fff0c0'], size: 0.2, life: 0.5, g: 13, air: 0.6, up: 2.5, hdr: 2.1, b: 0.45, grow: [1, 0, 0] },
  rain: { shape: 'streak', col: ['#cfe4e0'], size: 0.5, life: 0.8, g: 26, air: 0, up: 0, hdr: 0.9, b: 0, grow: [1, 0, 1] },
  smoke: { shape: 'puff', col: ['#d8ccba', '#c9bba8', '#e6dccb'], size: 0.55, life: 1.2, g: -1.1, air: 1.6, up: 1.2, hdr: 1, b: 0, grow: [0.35, 0.45, 0] },
  dust: { shape: 'puff', col: ['#ecd9b0', '#dcc497', '#f3e4c2'], size: 0.24, life: 0.7, g: -0.2, air: 3, up: 0.8, hdr: 1, b: 0, grow: [0.4, 0.35, 0] },
  fire: { shape: 'fire', col: ['#ff7a10', '#ffa41c', '#ffd24a', '#ff5206'], size: 0.42, life: 0.65, g: -3.2, air: 1.8, up: 2.4, hdr: 1.35, b: 0, grow: [0.6, 0.2, 0], cool: 1 },
  cash: { shape: 'bill', col: ['#ffffff', '#f2fff0', '#e4f7e0'], size: 0.42, life: 2, g: 6.5, air: 1.5, up: 3, spin: 7, hdr: 1, b: 0.05, grow: [1, 0, 1], flut: 1 },
  coin: { shape: 'coin', col: ['#ffffff'], size: 0.2, life: 1.3, g: 15, air: 0.2, up: 3.4, spin: 14, hdr: 1, b: 0.5, grow: [1, 0, 1] },
  glass: { shape: 'chip', col: ['#dff6f1', '#a9dcd6', '#ffffff'], size: 0.16, life: 1.1, g: 15, air: 0.3, up: 2.6, spin: 13, hdr: 1.25, b: 0.32, grow: [1, 0, 1] },
  confetti: { shape: 'tag', col: ['#ef4a2a', '#ffc23d', '#2aa79b', '#fff3d8', '#ff8a3c', '#e8708a'], size: 0.17, life: 2, g: 6, air: 1.7, up: 3.4, spin: 11, hdr: 1.05, b: 0, grow: [1, 0, 1], flut: 1 },
  star: { shape: 'star', col: ['#ffd36b', '#ffe9a8', '#ffb43a'], size: 0.24, life: 0.85, g: 4.5, air: 1.4, up: 2.4, spin: 5, hdr: 1.5, b: 0, grow: [0.3, 0.22, 0], face: 1 },
};
const COL = new Map(); // 颜色缓存，避免每次 emit 解析字符串
const rgb = (c) => { if (c && c.isColor) return c; let v = COL.get(c); if (!v) COL.set(c, (v = new THREE.Color(c))); return v; };
const R = Math.random;

/** 粒子池。object 放进场景；emit 之后每帧 update(dt) */
export class Particles {
  constructor(max = 400) {
    this.max = max; this.object = new THREE.Group(); this.object.name = 'fx'; this.n = 0; this.cur = 0; this.mesh = {};
    this.p = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, bx: 0, by: 0, bz: 0, ax: 0, ay: 1, az: 0, a: 0, w: 0, t: 0, life: 1, size: 1, g: 0, r: 1, gg: 1, b: 1, fl: -1e9, ph: 0, K: null }));
  }
  _mesh(s) {
    let m = this.mesh[s]; if (m) return m;
    const [geo, mt] = SHAPE[s]; m = this.mesh[s] = new THREE.InstancedMesh(geo(), mt(), this.max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = 0; m.visible = false; this.object.add(m); return m;
  }
  /**
   * @param kind spark|smoke|cash|coin|glass|dust|star|fire|rain|confetti  @param pos {x,y,z}  @param n 个数
   * @param o {speed 水平散开速度, up 上抛速度, spread 出生点抖动, size 米, life 秒, color, gravity, vel:[x,y,z] 叠加的整体速度, floor 地面高度}
   */
  emit(kind, pos, n = 8, o) {
    const K = KIND[kind] || KIND.dust, sp = o?.speed ?? 2, up = o?.up ?? K.up, jit = o?.spread ?? 0, V = o?.vel; this._mesh(K.shape);
    for (let i = 0; i < n; i++) {
      let q; if (this.n < this.max) q = this.p[this.n++]; else { this.cur = (this.cur + 1) % this.max; q = this.p[this.cur]; }
      const a = R() * 6.2832, s = sp * (0.25 + 0.75 * R()), c = rgb(o?.color ?? K.col[(R() * K.col.length) | 0]), l = 0.88 + R() * 0.24;
      q.K = K; q.x = pos.x + (R() - 0.5) * jit; q.y = pos.y + (R() - 0.5) * jit; q.z = pos.z + (R() - 0.5) * jit; q.vx = Math.cos(a) * s; q.vz = Math.sin(a) * s; q.vy = up * (0.35 + 0.95 * R()); if (V) { q.bx = V[0]; q.by = V[1]; q.bz = V[2]; } else q.bx = q.by = q.bz = 0;
      q.t = 0; q.life = (o?.life ?? K.life) * (0.7 + 0.5 * R()); q.size = (o?.size ?? K.size) * (0.72 + 0.56 * R()); q.g = o?.gravity ?? K.g; q.fl = o?.floor ?? 0.02; if (q.y < q.fl) q.fl = q.y - 0.02; q.r = c.r * K.hdr * l; q.gg = c.g * K.hdr * l; q.b = c.b * K.hdr * l;
      const ux = R() - 0.5, uy = R() - 0.5, uz = R() - 0.5, ul = Math.hypot(ux, uy, uz) || 1; q.ax = ux / ul; q.ay = uy / ul; q.az = uz / ul; q.a = K.face ? (R() - 0.5) * 0.8 : R() * 6.28; if (K.face) { q.ax = 0; q.ay = 0; q.az = 1; } q.w = (K.spin || 0) * (R() < 0.5 ? -1 : 1) * (0.5 + 0.8 * R()); q.ph = R() * 6.28;
    }
  }
  update(dt) {
    const P = this.p, M = this.mesh; dt = Math.min(dt, 0.05);
    for (const k in M) M[k].count = 0;
    for (let i = 0; i < this.n; i++) {
      const q = P[i]; q.t += dt; if (q.t >= q.life) { const e = P[--this.n]; P[this.n] = q; P[i] = e; i--; continue; }
      const K = q.K, u = q.t / q.life, d = Math.exp(-K.air * dt), bd = Math.exp(-0.7 * dt);
      q.vx *= d; q.vz *= d; q.vy = K.flut && q.vy < 0 ? Math.max(q.vy - q.g * dt, -1.9) : q.vy * (q.g < 0 ? d : 1) - q.g * dt; q.bx *= bd; q.by *= bd; q.bz *= bd;
      q.x += (q.vx + q.bx) * dt; q.y += (q.vy + q.by) * dt; q.z += (q.vz + q.bz) * dt; if (K.flut) { q.x += Math.sin(q.ph + q.t * 5) * 0.7 * dt; q.z += Math.cos(q.ph + q.t * 4.1) * 0.7 * dt; }
      if (K.g > 0 && q.y < q.fl + 0.02) { q.y = q.fl + 0.02; if (K.b && q.vy < -0.8) { q.vy *= -K.b; q.vx *= 0.7; q.vz *= 0.7; q.w *= 0.6; } else { q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; q.bx *= 0.8; q.bz *= 0.8; q.w *= 0.7; } }
      q.a += q.w * dt;
      const [g0, gp, g1] = K.grow; let s = gp > 0 && u < gp ? g0 + (1 - g0) * Math.sin((u / gp) * 1.5708) : gp > 0 ? 1 + (g1 - 1) * ((u - gp) / (1 - gp)) ** 1.6 : g0 + (g1 - g0) * u; if (g1 === 1) s *= Math.min(1, (1 - u) * 6); s *= q.size; if (s < 1e-4) continue;
      const m = M[K.shape], j = m.count++, A = m.instanceMatrix.array, C = m.instanceColor.array, o = j * 16, k = j * 3;
      if (K.shape === 'streak') { // 沿速度方向拉长
        let dx = q.vx + q.bx, dy = q.vy + q.by, dz = q.vz + q.bz; const v = Math.hypot(dx, dy, dz) || 1; dx /= v; dy /= v; dz /= v; const len = s * (0.6 + Math.min(3, v * 0.16)); let ux = -dz, uz = dx; const h = Math.hypot(ux, uz); if (h < 1e-3) { ux = 1; uz = 0; } else { ux /= h; uz /= h; }
        A[o] = dx * len; A[o + 1] = dy * len; A[o + 2] = dz * len; A[o + 4] = ux * s; A[o + 5] = 0; A[o + 6] = uz * s; A[o + 8] = dy * uz * s; A[o + 9] = (dz * ux - dx * uz) * s; A[o + 10] = -dy * ux * s;
      } else if (K.shape === 'puff' || K.shape === 'fire') { A[o] = A[o + 5] = A[o + 10] = s; A[o + 1] = A[o + 2] = A[o + 4] = A[o + 6] = A[o + 8] = A[o + 9] = 0; } else { // 轴角旋转
        const c = Math.cos(q.a), n = Math.sin(q.a), t = 1 - c, x = q.ax, y = q.ay, z = q.az; A[o] = (t * x * x + c) * s; A[o + 1] = (t * x * y + n * z) * s; A[o + 2] = (t * x * z - n * y) * s; A[o + 4] = (t * x * y - n * z) * s; A[o + 5] = (t * y * y + c) * s; A[o + 6] = (t * y * z + n * x) * s; A[o + 8] = (t * x * z + n * y) * s; A[o + 9] = (t * y * z - n * x) * s; A[o + 10] = (t * z * z + c) * s;
      }
      A[o + 3] = A[o + 7] = A[o + 11] = 0; A[o + 12] = q.x; A[o + 13] = q.y; A[o + 14] = q.z; A[o + 15] = 1; const cool = K.cool ? 1 - u * 0.55 : 1; C[k] = q.r * (K.cool ? 1 - u * 0.25 : 1); C[k + 1] = q.gg * cool * cool; C[k + 2] = q.b * cool * cool;
    }
    for (const k in M) { const m = M[k]; if ((m.visible = m.count > 0)) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; } }
  }
  clear() { this.n = 0; for (const k in this.mesh) { this.mesh[k].count = 0; this.mesh[k].visible = false; } }
  dispose() { this.clear(); for (const k in this.mesh) this.mesh[k].dispose(); this.object.removeFromParent(); }
}

/**
 * 漫天飘钞。object 放进场景；start() 持续飘落，stop() 停止补充，burst(pos,n) 向上喷一大把。
 * opts: {count 张数, area:[宽,高,深] 飘落范围, size 单张长度}；移动 object.position 即移动整片钞票雨
 */
export class CashRain {
  constructor({ count = 120, area = [12, 8, 8], size = 0.42 } = {}) {
    this.n = count; this.area = area; this.size = size; this.on = false; const m = (this.object = new THREE.InstancedMesh(billGeo(), billMat, count)); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = count; m.visible = false; m.name = 'cashrain';
    this.p = Array.from({ length: count }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ph: R() * 6.28, f: 0.7 + R() * 0.6, t: 0, rest: 0 })); this._o = new THREE.Object3D(); this.cur = 0;
  }
  _spawn(q, any) { const [w, h, d] = this.area; q.on = true; q.x = (R() - 0.5) * w; q.y = any ? R() * h : h + R() * 1.5; q.z = (R() - 0.5) * d; q.vx = q.vz = 0; q.vy = -1; q.rest = 0; q.t = R() * 9; }
  /** full=true：立刻铺满整个范围，不用等第一张落下 */
  start(full = false) { this.on = true; this.object.visible = true; this.wait = 0; if (full) for (const q of this.p) this._spawn(q, true); return this; }
  stop() { this.on = false; return this; }
  burst(pos = { x: 0, y: 1, z: 0 }, n = 40, power = 7) { this.object.visible = true; for (let i = 0; i < n; i++) { const q = this.p[(this.cur = (this.cur + 1) % this.n)], a = R() * 6.28, s = R() * power * 0.55; q.on = true; q.rest = 0; q.x = pos.x; q.y = pos.y; q.z = pos.z; q.vx = Math.cos(a) * s; q.vz = Math.sin(a) * s; q.vy = power * (0.55 + 0.6 * R()); q.t = R() * 9; } return this; }
  update(dt) {
    if (!this.object.visible) return; dt = Math.min(dt, 0.05); const o = this._o; let live = 0;
    if (this.on) { this.wait = (this.wait || 0) + dt * this.n * (1.5 / (this.area[1] + 2)); for (const q of this.p) { if (this.wait < 1) break; if (!q.on) { this._spawn(q); this.wait--; } } if (this.wait > 3) this.wait = 3; }
    this.p.forEach((q, i) => {
      if (q.on) {
        q.t += dt; const d = Math.exp(-1.7 * dt); q.vx *= d; q.vz *= d; q.vy = Math.max(q.vy - 7 * dt, -1.5 * q.f);
        if (q.y > 0.03) { q.x += (q.vx + Math.sin(q.t * 2.1 * q.f + q.ph) * 0.9) * dt; q.z += (q.vz + Math.cos(q.t * 1.7 * q.f + q.ph) * 0.7) * dt; q.y = Math.max(0.03, q.y + (q.vy + Math.sin(q.t * 4.2 * q.f) * 0.5) * dt); o.rotation.set(Math.sin(q.t * 3.1 * q.f + q.ph) * 1.1 - 1.2, q.ph + q.t * 1.3 * q.f, Math.cos(q.t * 2.6 * q.f) * 0.7); q.rx = o.rotation.x; q.ry = o.rotation.y; } else { q.rest += dt; o.rotation.set(-Math.PI / 2, 0, q.ph); if (q.rest > 1.6) q.on = false; }
        o.position.set(q.x, q.y, q.z); o.scale.setScalar(this.size * Math.min(1, (1.6 - q.rest) * 4)); live++;
      } else { o.position.set(0, -99, 0); o.scale.setScalar(0); }
      o.updateMatrix(); this.object.setMatrixAt(i, o.matrix);
    });
    this.object.instanceMatrix.needsUpdate = true; if (!live && !this.on) this.object.visible = false;
  }
  dispose() { this.object.dispose(); this.object.removeFromParent(); }
}
