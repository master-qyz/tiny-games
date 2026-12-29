// 老街的镜头：总览能拖能缩放，点哪家推近哪家，关掉面板退回刚才拖到的地方；演出镜头排成一串放。
// 一个机位（SHOTS）写的是“看哪一点、从哪边看、要装下几米宽几米高”，离多远按屏幕空白处现算，所以四种屏幕共用一张表。
import * as THREE from 'three';
import { clamp, easeInOut, lerp, wrapAngle } from '../core/util.js';
import { BOUNDS, FIXED, GATE, PAN, SHOP_AT, SHOTS, shopPoint } from '../data/town.js';

const KEYS = ['x', 'y', 'z', 'pitch', 'd', 'fov', 'ox', 'oy'], _v = new THREE.Vector3(), _d = new THREE.Vector3();
const FLING = 5.2, NEAR = 4, FAR = 95; // 松手后滑多快停；最近最远几米
/** 竖着拿的屏幕用机位里 tall 那组宽高；大全景没写的，横着只装下四成——全装下就得退到雾里去，还会露出地面的边 */
export const wantOf = (s, W, H) => (H <= W * 1.05 ? s : s.tall ? { ...s, ...s.tall } : s.w > 30 ? { ...s, w: s.w * .4 } : s);
/** 机位 + 屏幕 → 相机的数。rect 屏幕上没被面板挡住的那块（像素） */
export function solve(shot, W, H, rect = { x: 0, y: 0, w: W, h: H }) {
  if (shot.pos) { const [ax, ay, az] = shot.at, dx = shot.pos[0] - ax, dy = shot.pos[1] - ay, dz = shot.pos[2] - az, d = Math.hypot(dx, dy, dz); return { x: ax, y: ay, z: az, yaw: Math.atan2(dx, dz), pitch: Math.asin(dy / d), d, fov: shot.fov, ox: 0, oy: 0 }; } // 照片机位不跟屏幕走
  const s = wantOf(shot, W, H), tan = Math.tan((s.fov * Math.PI) / 360), rw = Math.max(40, rect.w), rh = Math.max(40, rect.h), mpp = Math.max(s.w / rw, s.h / rh); // 一个像素几米
  return { x: s.look[0], y: s.look[1], z: s.look[2], yaw: s.yaw, pitch: s.pitch, d: s.fov < 20 ? (mpp * H) / (2 * tan) : clamp((mpp * H) / (2 * tan), NEAR, FAR), fov: s.fov, ox: W / 2 - (rect.x + rect.w / 2), oy: H / 2 - (rect.y + rect.h / 2) };
}

// ---------------------------------------------------------------- 谁会挡镜头：八家店、牌坊、猫、路牌；高一点的摆设由 town.js 现报
const crate3 = (x0, x1, y0, y1, z0, z1) => new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1)));
const post = (id, r, h) => { const [x, z] = FIXED[id].at; return crate3(x - r, x + r, 0, h, z - r, z + r); };
export const BLOCKS = [
  ...Object.entries(SHOP_AT).map(([id, s]) => { const [a, b] = shopPoint(id, -s.w / 2, .2), [c, d] = shopPoint(id, s.w / 2, -s.deep); return crate3(a, c, 0, s.h, b, d); }),
  post('arch1', .3, 4.5), post('arch2', .3, 4.5), crate3(GATE[0] - 3.3, GATE[0] + 3.3, 4.5, 6.3, GATE[1] - .3, GATE[1] + .3), post('sign', .8, 2.6), post('cat', 1.7, 4.6),
];
const PROBES = [[0, 0, 2], [.5, 0, 1.5], [-.5, 0, 1.5], [1, 0, .7], [-1, 0, .7], [0, -1, .5], [.9, -1, .3], [-.9, -1, .3]];
const _ray = new THREE.Ray(), _hit = new THREE.Vector3(), _q = new THREE.Vector3(), _side = new THREE.Vector3();
/** 从 eye 看 at 那一片（左右各偏 w 米、往下偏 h 米）挡了多少：越靠正中的算得越重，全挡住是 7.5。只算离目标还远的东西，目标自己不算 */
export function hidden(eye, at, w, more = [], h = 1) {
  let n = 0; _side.set(at.z - eye.z, 0, eye.x - at.x).normalize(); for (const [s, y, k] of PROBES) {
    _q.copy(at).addScaledVector(_side, s * w); _q.y = Math.max(.6, _q.y + y * h); const len = eye.distanceTo(_q); _ray.direction.copy(_q).sub(eye).normalize(); _ray.origin.copy(eye);
    for (let i = 0; i < BLOCKS.length + more.length; i++) { const b = i < BLOCKS.length ? BLOCKS[i] : more[i - BLOCKS.length]; if (!b.containsPoint(_q) && _ray.intersectBox(b, _hit) && (b.containsPoint(eye) || _hit.distanceTo(eye) < len - .5)) { n += k; break; } }
  } return n;
}

export class StreetCam {
  /** tall()：现在街上还有哪些高东西会挡镜头（Box3 一串），由 town.js 给 */
  constructor(camera, { engine = null, tall = null } = {}) {
    this.cam = camera; this.e = engine; this.tall = tall; this.W = this.H = 1; this.rect = null; this.pan = { x: SHOTS.over.look[0], z: SHOTS.over.look[2], zoom: 1 }; this.vel = { x: 0, z: 0 }; this.shot = 'over'; this.cur = null; this.tw = null; this.line = []; this.t = 0; this.held = false;
    this.still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; camera.near = .5; camera.far = 420;
  }
  get over() { return this.shot === 'over'; }
  /** 屏幕变了、面板开关了：rect 是空白处。now 不演 */
  frame(W, H, rect = null, now = false) {
    if (!now && this.cur && !rect && this.full && this.W === W && this.H === H) return;
    this.full = !rect; this.W = Math.max(1, W); this.H = Math.max(1, H); this.rect = rect || { x: 0, y: 0, w: this.W, h: this.H }; if (!this.cur || now) { this.tw = null; this.cur = this._pose(this.shot); this._put(); } else if (this.tw) this.tw.to = this._pose(this.shot); else this._go(this._pose(this.shot), .35); }
  /** 某个机位在这块屏幕上的数。总览要算上拖到哪、放大几倍；别的被挡住就转一转 */
  _pose(shot) {
    const s = typeof shot === 'string' ? SHOTS[shot] : shot, p = solve(s, this.W, this.H, this.rect || undefined); if (shot === 'over') { p.d /= this.pan.zoom; p.x = Math.min(this.pan.x, this._east(p)); p.z = this.pan.z; return p; }
    if (s.pos || s.fov < 20 || s === SHOTS.tonight) return p; const more = this.tall?.() || [], o = wantOf(s, this.W, this.H), w = o.w * .3, h = Math.max(1, o.h * .3), at = _d.set(p.x, p.y, p.z), yaw = p.yaw; let best = 99, pick = yaw; // 被挡住就往两边让一点，挑挡得最少的那个角度
    for (let i = 0; i < 13 && best; i++) { p.yaw = yaw + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * .08; const n = hidden(this._eye(p, _v), at, w, more, h); if (n < best) { best = n; pick = p.yaw; } } p.yaw = pick;
    return p;
  }
  _eye(p, out) { const c = Math.cos(p.pitch) * p.d; return out.set(p.x + Math.sin(p.yaw) * c, p.y + Math.sin(p.pitch) * p.d, p.z + Math.cos(p.yaw) * c); }
  _go(to, secs, ease = easeInOut) { this.tw?.ok?.(); this.tw = null; if (this.still || secs <= 0 || !this.cur) { this.cur = { ...to }; this._put(); return Promise.resolve(); } return new Promise((ok) => { this.tw = { from: { ...this.cur }, to, t: 0, secs, ease, ok }; }); }
  /** 去某个机位：id 或者一份机位。到了才兑现 */
  to(shot, secs = .55) { this.vel.x = this.vel.z = 0; this.shot = shot; return this._go(this._pose(shot), secs); }
  /** 退回总览，回到刚才拖到的地方 */
  home(secs = .45) { return this.to('over', secs); }

  // ---------- 总览：拖、甩、缩放 ----------
  /** 一个像素在街面上是几米：[左右, 前后] */
  _mpp() { const p = this.tw?.to || this.cur, m = (2 * Math.tan((p.fov * Math.PI) / 360) * p.d) / this.H; return [m, Math.min(m / Math.sin(p.pitch), m * 2.4)]; }
  /** 往东能拖到哪：竖屏、放大以后一屏装不下几米，多让一段，最东头的印钞机和滑滑梯才拖得出来、点得到 */
  _east(p = this.tw?.to || this.cur) { return Math.max(PAN.x[1], BOUNDS.eastLater - Math.tan((p.fov * Math.PI) / 360) * p.d * (this.W / this.H) * .9); }
  _shift(mx, mz) { const y = SHOTS.over.yaw, c = Math.cos(y), s = Math.sin(y), P = this.pan; P.x = clamp(P.x - c * mx - s * mz, PAN.x[0], this._east()); P.z = clamp(P.z + s * mx - c * mz, ...PAN.z); }
  /** 手指拖了 dx dy 像素。街跟着手指走 */
  drag(dx, dy, dt = 1 / 60) { if (!this.over || !this.cur) return; const [a, b] = this._mpp(), k = Math.max(dt, .008); this.held = true; this._shift(dx * a, dy * b); this.vel.x = lerp(this.vel.x, (dx * a) / k, .4); this.vel.z = lerp(this.vel.z, (dy * b) / k, .4); if (this.tw) this.tw.to = this._pose('over'); else { this.cur.x = this.pan.x; this.cur.z = this.pan.z; } }
  release() { this.held = false; }
  /** 摇杆、方向键推着走：v 每秒几米 */
  nudge(vx, vz, dt) { if (this.over && this.cur && (vx || vz)) { this.vel.x = this.vel.z = 0; this._shift(-vx * dt, -vz * dt); if (!this.tw) { this.cur.x = this.pan.x; this.cur.z = this.pan.z; } else this.tw.to = this._pose('over'); } }
  /** 缩放：k > 1 放大 */
  zoom(k) { if (!this.over || !this.cur) return; const z = this.pan.zoom, n = clamp(z * k, ...PAN.zoom); if (n === z) return; this.pan.zoom = n; if (this.tw) this.tw.to = this._pose('over'); else { this.cur.d *= z / n; this.cur.x = Math.min(this.pan.x, this._east()); } }
  /** 让总览对准某一点（手柄走焦点时跟过去） */
  peek(x, z) { const P = this.pan; P.x = clamp(lerp(P.x, x, .7), PAN.x[0], this.cur ? this._east() : PAN.x[1]); P.z = clamp(lerp(P.z, z, .4), ...PAN.z); if (this.over && this.cur) this._go(this._pose('over'), .35); }

  // ---------- 演出 ----------
  /** 一串机位：[{ shot, t 几秒移过去, hold 停几秒 }]。放完兑现；skip() 直接跳到最后一个 */
  async play(shots) { const run = (this.run = { skip: null }); for (const [i, s] of shots.entries()) { if (this.run !== run) return; if (run.done && i < shots.length - 1) continue; await this.to(s.shot, run.done ? 0 : s.t ?? .55); if (s.hold && !run.done && this.run === run) await new Promise((ok) => { this.line.push({ t: s.hold, ok }); }); } if (this.run === run) this.run = null; }
  skip() { if (this.run) this.run.done = true; for (const l of this.line.splice(0)) l.ok(); if (this.tw) { const T = this.tw; this.tw = null; this.cur = { ...T.to }; this._put(); T.ok?.(); } }

  update(dt) {
    this.t += dt; if (!this.cur) return; if (this.line.length) for (const l of this.line.slice()) if ((l.t -= dt) <= 0) { this.line.splice(this.line.indexOf(l), 1); l.ok(); }
    const T = this.tw, c = this.cur; if (T) {
      T.t = Math.min(1, T.t + dt / T.secs); const k = T.ease(T.t); for (const n of KEYS) c[n] = lerp(T.from[n], T.to[n], k); c.yaw = T.from.yaw + wrapAngle(T.to.yaw - T.from.yaw) * k; if (T.t >= 1) { this.tw = null; T.ok?.(); }
    } else if (this.over && !this.held && (Math.abs(this.vel.x) > .02 || Math.abs(this.vel.z) > .02)) { this._shift(this.vel.x * dt, this.vel.z * dt); const f = Math.exp(-FLING * dt); this.vel.x *= f; this.vel.z *= f; c.x = this.pan.x; c.z = this.pan.z; }
    this._put();
  }
  _put() {
    const c = this.cur, { cam } = this, S = this.still || (typeof this.shot === 'object' ? this.shot.pos : this.shot === 'photo') ? 0 : clamp(9 / c.d, .1, .5), T = this.t, yaw = c.yaw, pitch = c.pitch; // 手持感：越近越明显，总览几乎不动
    c.yaw += (Math.sin(T * .23) * .012 + Math.sin(T * .81 + 2) * .003) * S; c.pitch += Math.sin(T * .19 + 1) * .007 * S; this._eye(c, cam.position); c.yaw = yaw; c.pitch = pitch;
    cam.fov = c.fov; cam.up.set(0, 1, 0); cam.lookAt(c.x, c.y, c.z); cam.setViewOffset(this.W, this.H, c.ox, c.oy, this.W, this.H); cam.updateMatrixWorld(); // setViewOffset 里已经更新了投影
    const D = this.e?.look?.dof; if (D) { D.focus = c.d; D.span = Math.max(3.2, c.d * .34); D.near = Math.max(4, c.d * .5); D.far = Math.max(12, c.d * .7); }
  }
  /** 屏幕上一点（像素）→ 从镜头射出去的线 */
  ray(px, py, out = new THREE.Raycaster()) { return out.setFromCamera(_n.set((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.cam), out; }
  /** 屏幕上一点落在街面哪儿：{ x, z }，朝天上时 null */
  ground(px, py) { const { origin: o, direction: d } = this.ray(px, py, _r).ray; if (d.y > -.01) return null; const t = -o.y / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t }; }
}
const _n = new THREE.Vector2(), _r = new THREE.Raycaster();
