// 车身盒与翻滚：路上会挡路的东西（面包车、车流、横穿车、警车、残骸、路障）都用同一种盒子。
// 盒子是路面坐标系 (s 向前, x 向右) 里的有向矩形，外加离地的上下沿；车横过来、翻过来，盒子跟着转。
// 碰撞、跟车、找空当、tools/overlap.mjs 的测量都以它为准，别处不要再拿“半宽半长”自己算。
import * as THREE from 'three';

const abs = Math.abs;
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Hull {
  constructor() { this.s = 0; this.x = 0; this.c = 1; this.n = 0; this.hw = 1; this.hl = 2; this.y0 = 0; this.y1 = 2; this.es = 2; this.ex = 1; }
  /** 平放的车：yaw 正值 = 车头偏右 */
  set(s, x, yaw, hw, hl, y0, y1) { this.s = s; this.x = x; this.c = Math.cos(yaw); this.n = Math.sin(yaw); this.hw = hw; this.hl = hl; this.y0 = y0; this.y1 = y1; return this.ext(); }
  /** 任意姿态的车：中心 (s, x, cy) + 四元数，投到地面得到外接的有向矩形 */
  quat(s, x, cy, q, hw, hh, hl) {
    axes(q); const f = Math.hypot(_Z.z, _Z.x), A = f > 0.35 ? _Z : _Y, l = Math.hypot(A.z, A.x) || 1, c = A.z / l, n = -A.x / l; // 车头朝天时改用车顶的朝向
    this.s = s; this.x = x; this.c = c; this.n = n;
    this.hl = abs(_X.z * c - _X.x * n) * hw + abs(_Y.z * c - _Y.x * n) * hh + abs(_Z.z * c - _Z.x * n) * hl;
    this.hw = abs(_X.z * n + _X.x * c) * hw + abs(_Y.z * n + _Y.x * c) * hh + abs(_Z.z * n + _Z.x * c) * hl;
    const e = abs(_X.y) * hw + abs(_Y.y) * hh + abs(_Z.y) * hl; this.y0 = cy - e; this.y1 = cy + e; return this.ext();
  }
  /** 沿 s、x 两个方向的半边长（跟车、找空当用） */
  ext() { const c = abs(this.c), n = abs(this.n); this.es = c * this.hl + n * this.hw; this.ex = n * this.hl + c * this.hw; return this; }
  shift(ds, dx) { this.s += ds; this.x += dx; }
  holds(s, x) { const a = s - this.s, b = x - this.x; return abs(a * this.c + b * this.n) <= this.hl && abs(b * this.c - a * this.n) <= this.hw; }
}
function axes(q) { _X.set(1, 0, 0).applyQuaternion(q); _Y.set(0, 1, 0).applyQuaternion(q); _Z.set(0, 0, 1).applyQuaternion(q); }

/** 最近一次相交的结果：d 深度，(ns, nx) 从 a 指向 b 的分离方向，(s, x) 接触点 */
export const HIT = { d: 0, ns: 1, nx: 0, s: 0, x: 0 };
/** 两个盒子有没有压在一起（只看平面，高度由调用者先判）。有则写进 HIT */
export function overlap(a, b) {
  const ds = b.s - a.s, dx = b.x - a.x, cr = abs(a.c * b.c + a.n * b.n), sr = abs(a.n * b.c - a.c * b.n); let d, m, k = 0;
  const af = ds * a.c + dx * a.n, ar = dx * a.c - ds * a.n, bf = ds * b.c + dx * b.n, br = dx * b.c - ds * b.n;
  m = a.hl + b.hl * cr + b.hw * sr - abs(af); if (m <= 0) return false;
  d = a.hw + b.hl * sr + b.hw * cr - abs(ar); if (d <= 0) return false; if (d < m) { m = d; k = 1; }
  d = b.hl + a.hl * cr + a.hw * sr - abs(bf); if (d <= 0) return false; if (d < m - 0.02) { m = d; k = 2; }
  d = b.hw + a.hl * sr + a.hw * cr - abs(br); if (d <= 0) return false; if (d < m - 0.02) { m = d; k = 3; }
  const h = k < 2 ? a : b, p = k === 0 ? af : k === 1 ? ar : k === 2 ? bf : br, g = p < 0 ? -1 : 1;
  HIT.d = m; if (k & 1) { HIT.ns = -h.n * g; HIT.nx = h.c * g; } else { HIT.ns = h.c * g; HIT.nx = h.n * g; }
  // 接触点：互相伸进对方肚子里的角取平均，没有就取两车中间
  let n = 0, cs = 0, cx = 0; for (let i = 0; i < 8; i++) { const o = i < 4 ? a : b, q = i < 4 ? b : a, u = i & 1 ? o.hl : -o.hl, v = i & 2 ? o.hw : -o.hw, s = o.s + u * o.c - v * o.n, x = o.x + u * o.n + v * o.c; if (q.holds(s, x)) { n++; cs += s; cx += x; } }
  HIT.s = n ? cs / n : (a.s + b.s) / 2; HIT.x = n ? cx / n : (a.x + b.x) / 2; return true;
}

/** 路上一个会挡路的东西。type 见下；fixed 推不动，soft 开车的人不会躲它（锥桶） */
export const VAN = 0, CAR = 1, COP = 2, OBS = 3;
export class Body {
  constructor(type) {
    this.type = type; this.hull = new Hull(); this.s = this.x = this.y = this.yaw = 0; this.v = this.vs = this.vx = this.vy = 0; this.dir = 1; this.mode = ''; this.cross = 0;
    this.hw = 1; this.hl = 2; this.hh = 0.8; this.mass = 1; this.fixed = this.soft = this.gone = false; this.hit = 0; this.idx = -1; this.pin = 0; this.moved = 0;
    this.q = null; this.w = null; this.cs = this.cx = this.cy = 0; this.still = false; this.boomed = false;
  }
  get wreck() { return this.mode === 'wreck'; }
  /** 沿路方向的速度 */
  get VS() { return this.mode === 'wreck' || this.cross ? this.vs : this.v * this.dir; }
  kick(ds, dx) { if (this.fixed) return; if (this.mode === 'wreck' || this.cross) { this.vs += ds; this.still = false; } else this.v = Math.max(0, this.v + ds * this.dir); this.vx += dx; }
  shift(ds, dx) { this.s += ds; this.x += dx; if (this.mode === 'wreck') { this.cs += ds; this.cx += dx; } this.hull.shift(ds, dx); }
  /** 按当前位姿更新盒子 */
  fit() { if (this.mode === 'wreck') this.hull.quat(this.cs, this.cx, this.cy, this.q, this.hw, this.hh, this.hl); else this.hull.set(this.s, this.x, this.yaw, this.hw, this.hl, this.y, this.y + this.hh * 2); return this; }

  // ---------- 翻车 ----------
  /** 抛飞：vs vx vy 速度；roll 向右滚、pitch 向前栽、spin 原地转（弧度/秒）。车顶、车头压扁一点，看着才像撞过 */
  toss(vs, vx, vy, roll, pitch, spin = 0) {
    this.q ||= new THREE.Quaternion(); this.w ||= new THREE.Vector3(); this.q.setFromAxisAngle(UP, -this.yaw);
    if (!this.squash) { this.squash = 1; this.hh *= 0.93; this.hl *= 0.95; }
    this.mode = 'wreck'; this.cross = 0; this.vs = vs; this.vx = vx; this.vy = vy; this.w.set(pitch, -spin, roll); this.cs = this.s; this.cx = this.x; this.cy = this.y + this.hh; this.still = false; this.wt = 0; this.floor = 0; this.fit();
  }
  /** 推进一步翻滚；返回这一步砸到地面的速度（没砸为 0）。角落先着地就从角落弹，滚不动了自己放平 */
  tumble(dt) {
    this.wt += dt; if (this.still) return 0; const W = this.w; let imp = 0;
    this.vy -= 21 * dt; this.cs += this.vs * dt; this.cx += this.vx * dt; this.cy += this.vy * dt;
    const r = W.length(); if (r > 1e-3) this.q.premultiply(_q.setFromAxisAngle(_t.copy(W).multiplyScalar(1 / r), r * dt)).normalize();
    axes(this.q); const e = abs(_X.y) * this.hw + abs(_Y.y) * this.hh + abs(_Z.y) * this.hl, low = this.cy - e - this.floor;
    if (low < 0) {
      this.cy -= low; if (this.vy < -2.6) { imp = -this.vy; this.vy *= -0.34; W.multiplyScalar(0.74); } else this.vy = 0;
    }
    if (low < 0.06) { // 贴着地：磨地减速，朝最近的一面倒下去（轮子、车顶、侧面都算一面）
      const f = Math.exp(-(imp ? 0.6 : 1.9) * dt); this.vs *= f; this.vx *= f;
      const a = abs(_X.y) * 0.92, b = abs(_Y.y), c = abs(_Z.y) * 0.6, A = b >= a && b >= c ? _Y : a >= c ? _X : _Z, g = A.y < 0 ? -1 : 1; _t.copy(A).multiplyScalar(g).cross(UP);
      const y = W.y * Math.exp(-2.2 * dt); W.addScaledVector(_t, 62 * dt).multiplyScalar(Math.exp(-(r > 3.6 ? 1.7 : 5.5) * dt)); W.y = y;
      if (abs(A.y) > 0.9995 && W.lengthSq() < 0.02 && this.vs * this.vs + this.vx * this.vx < 0.05 && this.vy === 0) { this.still = true; this.vs = this.vx = 0; }
    }
    axes(this.q); this.s = this.cs - _Y.z * this.hh; this.x = this.cx + _Y.x * this.hh; this.y = this.cy - _Y.y * this.hh; return imp;
  }
}
