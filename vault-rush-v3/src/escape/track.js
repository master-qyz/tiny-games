// 道路中心线：把逻辑坐标 (s, x, y) 映射到世界。整条路在进场时预计算采样，查询只做线性插值。
// s 沿路前进；x 向右为正（以行驶方向为准）；y 高出路面。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/util.js';

const STEP = 4;       // 采样间隔
const PRE = 120;      // 起点之前多铺的长度（镜头在车后）
const _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _one = new THREE.Vector3(1, 1, 1);

export class Track {
  /**
   * @param {object} R    ROUTES 里的一项
   * @param {object} plan planSections 的结果
   */
  constructor(R, plan, rng, post = 420) {
    this.R = R; this.total = plan.total; this.end = plan.total + post;
    const n = (this.n = Math.ceil((PRE + this.end) / STEP) + 2);
    this.k = new Float32Array(n); this.h = new Float32Array(n);
    this.px = new Float32Array(n); this.py = new Float32Array(n); this.pz = new Float32Array(n);
    this.w = new Float32Array(n).fill(R.half);
    this._curves(plan, rng);
    this._widths(plan);
    this._integrate(plan, rng);
    this.o = { x: 0, y: 0, z: 0, h: 0, k: 0, w: 0, slope: 0 }; this.tl = { y: 0, p: 0, r: 0 };
  }
  idx(s) { return clamp((s + PRE) / STEP, 0, this.n - 2); }

  /** 直道与弯道交替；航向始终在 ±1.1 弧度内，保证路不会绕回来自交 */
  _curves(plan, rng) {
    let s = 50, h = 0;
    const calm = (a) => plan.sections.some((x) => (x.type === 'finale' && a > x.s0 - 40));
    while (s < plan.total) {
      let len = rng.range(80, 170);
      let dir = rng.chance(0.5) ? 1 : -1;
      if (Math.abs(h) > 0.45) dir = -Math.sign(h);
      let turn = rng.range(0.28, 0.75) * this.R.curve * dir; // 总转角
      if (Math.abs(h + turn) > 1.1) turn = Math.sign(turn) * Math.max(0.1, 1.1 - Math.abs(h));
      len = Math.max(len, Math.abs(turn) * 1.571 * 90); // 最急弯半径 90 米
      if (calm(s + len)) break;
      const i0 = Math.round(this.idx(s)), i1 = Math.round(this.idx(s + len));
      // 正弦包络：入弯出弯都平滑；峰值曲率 = 转角/长度 * π/2
      for (let i = i0; i <= i1; i++) this.k[i] += (turn / len) * (Math.PI / 2) * Math.sin(((i - i0) / (i1 - i0)) * Math.PI);
      h += turn;
      s += len + rng.range(20, 90);
    }
  }
  _widths(plan) {
    for (const x of plan.sections) if (x.type === 'narrow') {
      for (let i = 0; i < this.n; i++) {
        const s = i * STEP - PRE;
        const t = clamp(Math.min((s - x.s0 + 10) / 45, (x.s1 + 10 - s) / 45), 0, 1);
        if (t > 0) this.w[i] = lerp(this.w[i], this.R.narrow, smooth(t));
      }
    }
  }
  // 不动中心线和终点，外沿按新路最大宽铺。两边不等宽，实际能开到哪里由通道决定。
  byways(W) {
    this.ways = W;
    for(let s=W.start;s<=W.end;s+=STEP) this.w[this.idx(s)] = Math.max(W.outer(s,-1),W.outer(s,1));
  }
  _integrate(plan, rng) {
    const A = this.R.hill, p1 = rng() * 6.28, p2 = rng() * 6.28, fin = plan.sections[plan.sections.length - 1].s0;
    let x = 0, z = 0, h = 0;
    // 让第 0 米落在世界原点、航向 0
    const i0 = PRE / STEP;
    for (let i = i0; i < this.n; i++) {
      this.h[i] = h; this.px[i] = x; this.pz[i] = z;
      h += this.k[i] * STEP;
      x += Math.sin(h) * STEP; z += Math.cos(h) * STEP;
    }
    for (let i = i0 - 1; i >= 0; i--) { this.h[i] = 0; this.px[i] = 0; this.pz[i] = (i - i0) * STEP; }
    for (let i = 0; i < this.n; i++) {
      const s = i * STEP - PRE;
      const m = smooth(clamp(s / 90, 0, 1)) * smooth(clamp((fin - s) / 110, 0, 1)); // 起终点保持平地
      this.py[i] = m * A * (1.9 * Math.sin(s / 61 + p1) + 1.1 * Math.sin(s / 27 + p2) * 0.45);
    }
  }

  /** 查询 s 处的道路状态。默认写入内部复用对象，需要保留时传 out */
  at(s, out = this.o) {
    const f = this.idx(s), i = f | 0, t = f - i, j = i + 1;
    out.x = lerp(this.px[i], this.px[j], t); out.y = lerp(this.py[i], this.py[j], t); out.z = lerp(this.pz[i], this.pz[j], t);
    out.h = lerp(this.h[i], this.h[j], t); out.k = lerp(this.k[i], this.k[j], t); out.w = lerp(this.w[i], this.w[j], t);
    out.slope = (this.py[j] - this.py[i]) / STEP;
    return out;
  }
  half(s) { const f = this.idx(s), i = f | 0; return lerp(this.w[i], this.w[i + 1], f - i); }
  /** 路面高度（逻辑 y=0 对应的世界高度） */
  elev(s) { const f = this.idx(s), i = f | 0; return lerp(this.py[i], this.py[i + 1], f - i); }
  /** 半长 hl、朝向 yaw 的车停在坡上：中间垫高 y、抬头 p、侧倾 r。长车取前后轴的连线，车头车尾都不扎进路面 */
  tilt(s, yaw, hl) {
    const c = Math.cos(yaw), d = Math.max(0.8, Math.abs(c) * hl * 0.7), a = this.elev(s + d), b = this.elev(s - d), k = Math.atan((a - b) / (2 * d)), t = this.tl;
    t.y = (a + b) / 2 - this.elev(s); t.p = k * c; t.r = k * Math.sin(yaw); return t;
  }
  /** 逻辑坐标 → 世界坐标 */
  pos(s, x, y, out) {
    const o = this.at(s);
    return out.set(o.x - Math.cos(o.h) * x, o.y + y, o.z + Math.sin(o.h) * x);
  }
  /** 把物体摆到 (s,x,y)。yaw 正值 = 车头偏向右侧；pitch 正值 = 抬头；roll 正值 = 向右倾 */
  place(obj, s, x, y, yaw = 0, pitch = 0, roll = 0, follow = true) {
    const o = this.at(s);
    obj.position.set(o.x - Math.cos(o.h) * x, o.y + y, o.z + Math.sin(o.h) * x);
    const k = follow ? Math.atan(o.slope) : 0; _e.set(-pitch - k * Math.cos(yaw), o.h - yaw, roll + k * Math.sin(yaw));
    obj.quaternion.setFromEuler(_e);
  }
  /** 同 place，但输出矩阵（实例化用） */
  matrix(m, s, x, y, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
    const o = this.at(s);
    _v.set(o.x - Math.cos(o.h) * x, o.y + y, o.z + Math.sin(o.h) * x);
    _e.set(-pitch, o.h - yaw, roll);
    return m.compose(_v, _q.setFromEuler(_e), _x.set(sx, sy, sz));
  }
  /** 翻滚物体：逻辑位置 + 任意旋转四元数 */
  matrixQ(m, s, x, y, quat, scale = 1) { return m.compose(_v, this.turn(s, x, y, quat), _z.setScalar(scale)); }
  /** 同上，直接摆物体 */
  placeQ(obj, s, x, y, quat) { obj.quaternion.copy(this.turn(s, x, y, quat)); obj.position.copy(_v); }
  /** 先顺着路的航向和坡度，再叠上翻滚姿态。位置写进 _v */
  turn(s, x, y, quat) {
    const o = this.at(s); _v.set(o.x - Math.cos(o.h) * x, o.y + y, o.z + Math.sin(o.h) * x);
    return _q2.multiplyQuaternions(_q.setFromEuler(_e.set(-Math.atan(o.slope), o.h, 0)), quat);
  }
}
