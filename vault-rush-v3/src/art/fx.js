// 粒子：软的（烟、尘、火、火花、水、星光）走 fxSprites.js 的面片，一次绘制；硬的（钞票、硬币、碎玻璃、彩纸）各一个 InstancedMesh。运行时零分配。
import * as THREE from 'three';
import { clamp, makeRng } from '../core/util.js';
import { cachedGeo, box, lathe } from './kit.js';
import { toyInst, billMat, ToyMaterial } from './materials.js';
import { Sprites, SP } from './fxSprites.js';
export { Sprites, SP };

const share = (x) => { x.userData.shared = true; return x; };
let _chip = null, _tag = null;
// 碎玻璃：清漆级的光滑面，翻到角度就闪一下
const chipMat = () => (_chip ||= share(new ToyMaterial({ vertexColors: false, roughness: 1, metalness: 1, emissive: '#5f8f8a', emissiveIntensity: 0.18, side: THREE.DoubleSide }, { def: [0.05, 0, 0] })));
const tagMat = () => (_tag ||= share(new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide })));
/** 弯曲的单张钞票，长边 1：S 形卷 + 一角翘起 */
const billGeo = () => cachedGeo('fx_bill', () => { const g = new THREE.PlaneGeometry(1, 0.46, 8, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.12 * Math.sin(x * 5.6 + 0.4) + 0.05 * Math.cos(x * 2.4 + y * 5) + 0.22 * Math.max(0, x + y - 0.36)); } g.computeVertexNormals(); return g; });
const curl = (w, h) => { const g = new THREE.PlaneGeometry(w, h, 4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.3 * p.getX(i) ** 2 + 0.06 * p.getY(i)); g.computeVertexNormals(); return g; };
const SHAPE = {
  bill: [billGeo, () => billMat],
  coin: [() => cachedGeo('fx_coin', (k) => { k.add(lathe([[0, -0.05], [0.4, -0.05], [0.42, -0.075], [0.5, -0.07], [0.5, 0.07], [0.42, 0.075], [0.4, 0.05], [0, 0.05]], 16, 0.012), '#ffc02e', 'gold', { rx: Math.PI / 2, ao: 0 }); for (const r of [0, 1]) k.add(box(0.24, 0.24, 0.13, 0.012), r ? '#ffd45c' : '#ffb01f', 'gold', { ao: 0, rz: Math.PI / 4, s: r ? 0.55 : 1, z: 0, sz: r ? 1.12 : 1 }); }), () => toyInst],
  chip: [() => cachedGeo('fx_chip', () => { const P = [[-0.5, -0.22], [0.1, -0.42], [0.5, -0.05], [0.22, 0.4], [-0.3, 0.24]], pos = [], I = []; P.forEach(([x, y]) => pos.push(x, y, 0.035 + x * 0.06, x, y, -0.035 + x * 0.06)); for (let i = 1; i < 4; i++) I.push(0, i * 2, i * 2 + 2, 1, i * 2 + 3, i * 2 + 1); for (let i = 0; i < 5; i++) { const a = i * 2, b = ((i + 1) % 5) * 2; I.push(a, a + 1, b, a + 1, b + 1, b); } let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); return g; }), chipMat],
  tag: [() => cachedGeo('fx_tag', () => curl(1, 0.55)), tagMat],
};
// size 米；air 自身速度的空气阻力；g 重力；grow [起始, 峰值时刻, 结束] 尺寸曲线；spin 转速；hdr 亮度倍数（>1 泛光）；b 弹跳；flut 飘动；a 不透明度；big 软面片相对标称尺寸的放大
const KIND = {
  spark: { sp: SP.streak, col: ['#ffb648', '#ff9226', '#ffd98a'], size: 0.2, life: 0.5, g: 13, air: 0.6, up: 2.5, hdr: 3.4, b: 0.45, grow: [1, 0, 0.25], a: 1, big: 1.5 },
  rain: { sp: SP.rain, col: ['#e4f4f0'], size: 0.5, life: 0.8, g: 26, air: 0, up: 0, hdr: 1.4, b: 0, grow: [1, 0, 1], a: 0.5, big: 1 },
  smoke: { sp: SP.puff, col: ['#d8ccba', '#c9bba8', '#e6dccb'], size: 0.55, life: 1.2, g: -1.1, air: 1.6, up: 1.2, hdr: 1, b: 0, grow: [0.38, 1, 1.25], a: 0.6, big: 1.45 },
  dust: { sp: SP.puff, col: ['#ecd9b0', '#dcc497', '#f3e4c2'], size: 0.24, life: 0.7, g: -0.2, air: 3, up: 0.8, hdr: 1, b: 0, grow: [0.45, 1, 1.4], a: 0.46, big: 1.7 },
  fire: { sp: SP.fire, col: ['#ffffff', '#fff0dc', '#ffe6d2'], size: 0.42, life: 0.65, g: -3.2, air: 1.8, up: 2.4, hdr: 1, b: 0, grow: [0.5, 0.45, 1.05], a: 0.95, big: 1.35 },
  water: { sp: SP.water, col: ['#e6f6f2', '#ffffff'], size: 0.12, life: 0.8, g: 17, air: 0.4, up: 5, hdr: 1.3, b: 0, grow: [1, 0, 0.5], a: 0.95, big: 0.62 },
  cash: { shape: 'bill', col: ['#ffffff', '#f2fff0', '#e4f7e0'], size: 0.42, life: 2, g: 6.5, air: 1.5, up: 3, spin: 7, hdr: 1, b: 0.05, grow: [1, 0, 1], flut: 1 },
  coin: { shape: 'coin', col: ['#ffffff'], size: 0.2, life: 1.3, g: 15, air: 0.2, up: 3.4, spin: 14, hdr: 1, b: 0.5, grow: [1, 0, 1] },
  glass: { shape: 'chip', col: ['#dff6f1', '#a9dcd6', '#ffffff'], size: 0.16, life: 1.1, g: 15, air: 0.3, up: 2.6, spin: 13, hdr: 1.1, b: 0.32, grow: [1, 0, 1] },
  confetti: { shape: 'tag', col: ['#ef4a2a', '#ffc23d', '#2aa79b', '#fff3d8', '#ff8a3c', '#e8708a'], size: 0.17, life: 2, g: 6, air: 1.7, up: 3.4, spin: 11, hdr: 1.05, b: 0, grow: [1, 0, 1], flut: 1 },
  star: { sp: SP.star, col: ['#ffd36b', '#ffe9a8', '#ffb43a'], size: 0.24, life: 0.85, g: 4.5, air: 1.4, up: 2.4, spin: 5, hdr: 1.7, b: 0, grow: [0.3, 0.22, 0], a: 1, big: 0.95 },
};
const COL = new Map(); // 颜色缓存，避免每次 emit 解析字符串
const rgb = (c) => { if (c && c.isColor) return c; let v = COL.get(c); if (!v) COL.set(c, (v = new THREE.Color(c))); return v; };
const R = makeRng();

/** 粒子池。object 放进场景；emit 之后每帧 update(dt) */
export class Particles {
  constructor(max = 400) {
    this.max = max; this.eye = null; this.object = new THREE.Group(); this.object.name = 'fx'; this.n = 0; this.cur = 0; this.mesh = {};
    this.p = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, bx: 0, by: 0, bz: 0, ax: 0, ay: 1, az: 0, a: 0, w: 0, t: 0, life: 1, size: 1, g: 0, r: 1, gg: 1, b: 1, fl: -1e9, ph: 0, al: 1, K: null }));
    // 网格一次建齐：后视镜登记得到、第一次喷发也不会卡在编译上。烟在下，火和火花在上
    for (const s in SHAPE) this._mesh(s); this.soft = new Sprites(max); this.hot = new Sprites(max); this.hot.mesh.renderOrder = 11; this.object.add(this.soft.mesh, this.hot.mesh);
  }
  _mesh(s) {
    let m = this.mesh[s]; if (m) return m;
    const [geo, mt] = SHAPE[s]; m = this.mesh[s] = new THREE.InstancedMesh(geo(), mt(), this.max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = 0; m.visible = false; this.object.add(m); return m;
  }
  /**
   * @param kind spark|smoke|cash|coin|glass|dust|star|fire|rain|confetti|water  @param pos {x,y,z}  @param n 个数
   * @param o {speed 水平散开速度, up 上抛速度, spread 出生点抖动, size 米, life 秒, color, gravity, vel:[x,y,z] 叠加的整体速度, floor 地面高度, alpha 软面片的浓淡倍数}
   */
  emit(kind, pos, n = 8, o) {
    const K = KIND[kind] || KIND.dust, sp = o?.speed ?? 2, up = o?.up ?? K.up, jit = o?.spread ?? 0, V = o?.vel;
    for (let i = 0; i < n; i++) {
      let q; if (this.n < this.max) q = this.p[this.n++]; else { this.cur = (this.cur + 1) % this.max; q = this.p[this.cur]; }
      const a = R() * 6.2832, s = sp * (0.25 + 0.75 * R()), c = rgb(o?.color && K !== KIND.fire ? o.color : K.col[(R() * K.col.length) | 0]), l = 0.88 + R() * 0.24;
      q.K = K; q.al = o?.alpha ?? 1; q.x = pos.x + (R() - 0.5) * jit; q.y = pos.y + (R() - 0.5) * jit; q.z = pos.z + (R() - 0.5) * jit; q.vx = Math.cos(a) * s; q.vz = Math.sin(a) * s; q.vy = up * (0.35 + 0.95 * R()); if (V) { q.bx = V[0]; q.by = V[1]; q.bz = V[2]; } else q.bx = q.by = q.bz = 0;
      q.t = 0; q.life = (o?.life ?? K.life) * (0.7 + 0.5 * R()); q.size = (o?.size ?? K.size) * (0.72 + 0.56 * R()); q.g = o?.gravity ?? K.g; q.fl = o?.floor ?? 0.02; if (q.y < q.fl) q.fl = q.y - 0.02; q.r = c.r * K.hdr * l; q.gg = c.g * K.hdr * l; q.b = c.b * K.hdr * l;
      const ux = R() - 0.5, uy = R() - 0.5, uz = R() - 0.5, ul = Math.hypot(ux, uy, uz) || 1; q.ax = ux / ul; q.ay = uy / ul; q.az = uz / ul; q.a = K === KIND.star || K === KIND.fire ? (R() - 0.5) * 0.9 : R() * 6.28; q.w = K.shape || K === KIND.star ? (K.spin || 0) * (R() < 0.5 ? -1 : 1) * (0.5 + 0.8 * R()) : (R() - 0.5) * 1.3; q.ph = R() * 6.28;
    }
  }
  update(dt) {
    if (!this.n && this.empty) return; this.empty = !this.n;
    const P = this.p, M = this.mesh, S = this.soft, H = this.hot, E = this.eye; dt = Math.min(dt, 0.05); S.begin(); H.begin();
    // 一朵烟花的火星共用阻力，整批算一次就够。
    const bd = Math.exp(-0.7 * dt); let air, d;
    for (const k in M) M[k].count = 0;
    for (let i = 0; i < this.n; i++) {
      const q = P[i]; q.t += dt; if (q.t >= q.life) { const e = P[--this.n]; P[this.n] = q; P[i] = e; i--; continue; }
      const K = q.K, u = q.t / q.life; if (K.air !== air) { air = K.air; d = Math.exp(-air * dt); }
      q.vx *= d; q.vz *= d; q.vy = K.flut && q.vy < 0 ? Math.max(q.vy - q.g * dt, -1.9) : q.vy * (q.g < 0 ? d : 1) - q.g * dt; q.bx *= bd; q.by *= bd; q.bz *= bd;
      q.x += (q.vx + q.bx) * dt; q.y += (q.vy + q.by) * dt; q.z += (q.vz + q.bz) * dt; if (K.flut) { q.x += Math.sin(q.ph + q.t * 5) * 0.7 * dt; q.z += Math.cos(q.ph + q.t * 4.1) * 0.7 * dt; }
      if (K.g > 0 && q.y < q.fl + 0.02) { if (K === KIND.water) { q.t = q.life; continue; } q.y = q.fl + 0.02; if (K.b && q.vy < -0.8) { q.vy *= -K.b; q.vx *= 0.7; q.vz *= 0.7; q.w *= 0.6; } else { q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; q.bx *= 0.8; q.bz *= 0.8; q.w *= 0.7; } }
      q.a += q.w * dt;
      const g0 = K.grow[0], gp = K.grow[1], g1 = K.grow[2]; let s = gp > 0 && u < gp ? g0 + (1 - g0) * Math.sin((u / gp) * 1.5708) : gp > 0 && gp < 1 ? 1 + (g1 - 1) * ((u - gp) / (1 - gp)) ** 1.6 : g0 + (g1 - g0) * u; if (g1 === 1) s *= Math.min(1, (1 - u) * 6); s *= q.size;
      if (E && K.shape) s *= clamp((Math.hypot(q.x - E.x, q.y - E.y, q.z - E.z) - 0.8) / 3.2, 0, 1); // 快贴上镜头的纸片收小，不然一张钞票糊住半个屏幕
      if (s < 1e-4) continue;
      if (K.sp !== undefined) { // 软面片：烟尘按 4 段淡入淡出，其余靠自身形状
        const fade = K.sp === SP.puff ? Math.min(1, u * 9) * (1 - u) ** 0.8 : K.sp === SP.streak ? 1 - u * u : 1, sd = q.ph * 0.159;
        // 烟花一帧几百颗，直接填已有的四列，免得每颗向 push 传十几个小数。
        const sheet = K.sp === SP.puff ? S : H; if (sheet.n >= sheet.max) continue;
        const j = sheet.n++ * 4, { A, B, C, D } = sheet;
        A[j] = q.x; A[j + 1] = q.y; A[j + 2] = q.z; A[j + 3] = s * K.big; B[j] = q.vx + q.bx; B[j + 1] = q.vy + q.by; B[j + 2] = q.vz + q.bz; B[j + 3] = K.sp;
        C[j] = q.r; C[j + 1] = q.gg; C[j + 2] = q.b; C[j + 3] = K.a * fade * q.al; D[j] = u; D[j + 1] = sd; D[j + 2] = q.fl; D[j + 3] = q.a; continue;
      }
      const m = M[K.shape], j = m.count++, A = m.instanceMatrix.array, C = m.instanceColor.array, o = j * 16, k = j * 3;
      const c = Math.cos(q.a), n = Math.sin(q.a), t = 1 - c, x = q.ax, y = q.ay, z = q.az, f = K.flut ? s * (0.55 + 0.75 * Math.sin(q.ph + q.t * 9)) : s; // 纸片的卷曲随风一张一合
      A[o] = (t * x * x + c) * s; A[o + 1] = (t * x * y + n * z) * s; A[o + 2] = (t * x * z - n * y) * s; A[o + 4] = (t * x * y - n * z) * s; A[o + 5] = (t * y * y + c) * s; A[o + 6] = (t * y * z + n * x) * s; A[o + 8] = (t * x * z + n * y) * f; A[o + 9] = (t * y * z - n * x) * f; A[o + 10] = (t * z * z + c) * f;
      A[o + 3] = A[o + 7] = A[o + 11] = 0; A[o + 12] = q.x; A[o + 13] = q.y; A[o + 14] = q.z; A[o + 15] = 1; C[k] = q.r; C[k + 1] = q.gg; C[k + 2] = q.b;
    }
    for (const k in M) { const m = M[k]; if ((m.visible = m.count > 0)) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; } }
    S.end(); H.end();
  }
  clear() { this.n = 0; for (const k in this.mesh) { this.mesh[k].count = 0; this.mesh[k].visible = false; } this.soft.begin(); this.soft.end(); this.hot.begin(); this.hot.end(); }
  dispose() { this.clear(); for (const k in this.mesh) this.mesh[k].dispose(); this.soft.dispose(); this.hot.dispose(); this.object.removeFromParent(); }
}

/**
 * 漫天飘钞。object 放进场景；start() 持续飘落，stop() 停止补充，burst(pos,n) 向上喷一大把。
 * opts: {count 张数, area:[宽,高,深] 飘落范围, size 单张长度}；移动 object.position 即移动整片钞票雨
 */
export class CashRain {
  constructor({ count = 120, area = [12, 8, 8], size = 0.42 } = {}) {
    this.n = count; this.eye = null; this.area = area; this.size = size; this.on = false; const m = (this.object = new THREE.InstancedMesh(billGeo(), billMat, count)); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = count; m.visible = false; m.name = 'cashrain';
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
        o.position.set(q.x, q.y, q.z); const E = this.eye, w = this.object.position; o.scale.setScalar(this.size * Math.min(1, (1.6 - q.rest) * 4) * (E ? clamp((Math.hypot(q.x + w.x - E.x, q.y + w.y - E.y, q.z + w.z - E.z) - 0.8) / 3.2, 0, 1) : 1)); live++;
      } else { o.position.set(0, -99, 0); o.scale.setScalar(0); }
      o.updateMatrix(); this.object.setMatrixAt(i, o.matrix);
    });
    this.object.instanceMatrix.needsUpdate = true; if (!live && !this.on) this.object.visible = false;
  }
  dispose() { this.object.dispose(); this.object.removeFromParent(); }
}
