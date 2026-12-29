// 排队围栏：红绳子挂在两根铜柱上，脚下一条红地毯边。慢慢碰绳子会鼓起来，顶一会儿或者跑着冲过去就整排撞倒——柱子哐啷倒下、绳子在腿上缠一下，之后不再挡路。
// 碰撞盒由 plan.js 照 FURN.rope 放好（S.level.slots.rope），这里只管样子和“倒了没有”；倒的那一刻关掉碰撞盒、让全场重算一次寻路。
// 立柱、地毯边是普通网格，进场时被合批收走；所有绳子共用一个 InstancedMesh（全场多一次绘制）。谁叫：heist/bump.js。
import * as THREE from 'three';
import { BUMP } from '../data/tune.js';
import { L } from '../i18n.js';
import { clamp } from '../core/util.js';
import { cachedGeo, capsule } from '../art/kit.js';
import { toyInst } from '../art/materials.js';
import { ropePost, ropeBand, ROPEWAY as W } from '../art/furniture.js';

const N = 11, T = BUMP.rope, G = 13, UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const RED = new THREE.Color('#ff3a1c'), GOLD = new THREE.Color('#ffc42e');
/** 一节绳子：长 1、半径 0.5 的胶囊，摆的时候再拉成实际的长短粗细 */
const linkGeo = () => cachedGeo('rope_link', (k) => { k.add(capsule(0.5, 0.5, 3, 8), '#ffffff', 'velvet', { ao: 0, sy: 1 / 1.5 }); });

export class Ropes {
  constructor(S) {
    this.S = S; this.list = []; this.fell = 0; const at = S.level.slots?.rope || []; if (!at.length) return;
    const m = (this.mesh = new THREE.InstancedMesh(linkGeo(), toyInst, at.length * N)); m.name = 'ropes'; m.frustumCulled = false; m.castShadow = S.engine.tier > 0; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.scene.add(m); S.rf?.hide.push(m);
    at.forEach((p, i) => {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = p.o?.k || 1, r = { i, x: p.x, z: p.z, ux: c, uz: -s, half: W.x * k, solid: p.solid, up: true, t: 0, awake: 0, press: 0, p: new Float32Array((N + 1) * 3), q: new Float32Array((N + 1) * 3), posts: [], len: 0, leg: 0, room: null, hid: false };
      for (const e of [-1, 1]) { const g = ropePost({ sign: e < 0 && (p.o?.sign ?? i === 1) }), x = p.x + r.ux * r.half * e, z = p.z + r.uz * r.half * e; g.position.set(x, 0, z); g.rotation.y = p.yaw; S.scene.add(g); S.areas?.own(g, p.x, p.z); r.posts.push({ g, x, z, e, a: 0, w: 0, vx: 0, vz: 0, ax: new THREE.Vector3(1, 0, 0), wait: -1, hits: 0, top: new THREE.Vector3(x, W.y, z), q0: g.quaternion.clone() }); }
      r.band = ropeBand(); r.band.position.set(p.x, 0, p.z); r.band.rotation.y = p.yaw; r.band.scale.x = k; r.band.traverse((o) => { o.castShadow = false; }); S.scene.add(r.band); r.room = S.areas?.own(r.band, p.x, p.z) || null; r.hid = !!r.room?.hid;
      for (let j = 0; j <= N; j++) { const u = j / N * 2 - 1, h = W.y - W.sag * (1 - u * u); this._set(r.p, j, p.x + r.ux * r.half * u, h, p.z + r.uz * r.half * u); } r.q.set(r.p);
      for (let j = 0; j < N; j++) r.len += this._gap(r.p, j); r.len /= N; for (let j = 0; j < N; j++) m.setColorAt(i * N + j, j % 3 === 1 ? GOLD : RED); this.list.push(r); this._draw(r);
    });
  }
  _set(a, j, x, y, z) { a[j * 3] = x; a[j * 3 + 1] = y; a[j * 3 + 2] = z; }
  _gap(a, j) { const k = j * 3; return Math.hypot(a[k + 3] - a[k], a[k + 4] - a[k + 1], a[k + 5] - a[k + 2]); }
  /** 哪一副还立着的围栏的碰撞盒 */
  of(solid) { return this.list.find((r) => r.up && r.solid === solid) || null; }
  /** 半径 R 的圆正以 (vx, vz) 冲向围栏：够快就在碰上之前撞倒。返回撞倒的那副 | null */
  charge(x, z, vx, vz, R, min = T.bust) {
    for (const r of this.list) {
      if (!r.up || r.hid || !r.solid?.on) continue; const s = r.solid, dx = x - clamp(x, s.x0, s.x1), dz = z - clamp(z, s.z0, s.z1), d = Math.hypot(dx, dz); if (d > R + 0.1 || d < 1e-4) continue;
      const vn = -(vx * dx + vz * dz) / d; if (vn < min) continue; this.topple(r, vx, vz, x, z); return r;
    }
    return null;
  }
  /** 慢慢碰着绳子：绳子往另一头鼓。顶够了时间就倒，返回 true */
  lean(r, dt, dx, dz, vn) {
    const P = this.S.player.pos; r.awake = 1.6; r.press += dt; const n = Math.sign((P.x - r.x) * -r.uz + (P.z - r.z) * r.ux) || 1, nx = r.uz * n, nz = -r.ux * n, along = clamp(((P.x - r.x) * r.ux + (P.z - r.z) * r.uz) / r.half, -0.95, 0.95), f = (vn > 1 ? 0.05 + vn * 0.012 : 0) + dt * 1.1;
    for (let j = 1; j < N; j++) { const u = j / N * 2 - 1, w = Math.max(0, 1 - Math.abs(u - along) * 1.5); r.p[j * 3] += nx * f * w; r.p[j * 3 + 2] += nz * f * w; } for (const o of r.posts) o.lean = 0.12 * clamp(r.press / T.press, 0.35, 1);
    if (r.press < T.press) return false; this.topple(r, dx * 3.4, dz * 3.4, P.x, P.z); return true;
  }
  /** 撞倒：碰撞盒关掉，两根柱子朝冲过去的方向倒，挨着的围栏跟着倒 */
  topple(r, vx, vz, x, z, late = 0) {
    const S = this.S; if (!r.up) return; r.up = false; r.awake = 9; r.t = 0; r.leg = late ? 0 : T.drag; if (r.solid) r.solid.on = false; if (!late) { this.fell++; S.refreshPaths(); }
    const v = Math.hypot(vx, vz) || 1, dx = vx / v, dz = vz / v, n = Math.sign(dx * r.uz - dz * r.ux) || 1; // 朝绳子的另一面倒，各自往外撇一点
    for (const o of r.posts) { const side = (x - o.x) * r.ux + (z - o.z) * r.uz, sp = clamp(Math.abs(side) / 1.7, 0, 1), fx = r.uz * n + r.ux * o.e * 0.28 + dx * 0.4, fz = -r.ux * n + r.uz * o.e * 0.28 + dz * 0.4, l = Math.hypot(fx, fz) || 1; o.ax.set(fz / l, 0, -fx / l); o.w = 2.2 + v * 0.42 * (1 - sp * 0.4); o.vx = fx / l * v * 0.2; o.vz = fz / l * v * 0.2; o.wait = late + sp * 0.09; o.hits = 0; o.lean = 0; }
    for (let j = 1; j < N; j++) { const u = j / N * 2 - 1, q = ((x - r.x) * r.ux + (z - r.z) * r.uz) / r.half, w = Math.max(0.15, 1 - Math.abs(u - q)); r.q[j * 3] -= dx * v * w * 0.016; r.q[j * 3 + 2] -= dz * v * w * 0.016; r.q[j * 3 + 1] -= 0.012 * w; }
    for (const o of this.list) if (o.up && !o.hid) for (const a of o.posts) if (r.posts.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < T.chain)) { if (o.solid) o.solid.on = false; this.topple(o, vx, vz, a.x - dx, a.z - dz, late + 0.14); if (!late) S.refreshPaths(); break; }
  }
  _clang(o, v) { // 柱子着地
    const S = this.S, k = clamp(v / 7, 0.25, 1); S.player.bump?.sound('rope', 0.35 + k * 0.6, 0.92 + (o.e + 1) * 0.07); S.puff(o.top, 2); if (k > 0.5) S.fx.emit('spark', o.top, 4, { speed: 2, up: 1.6 });
  }
  update(dt) {
    if (!this.list.length || dt <= 0) return; const S = this.S, P = S.player; let dirty = false;
    for (const r of this.list) {
      if (r.hid && !r.room.hid) { r.hid = false; this._draw(r); dirty = true; } if (r.up && r.press > 0) r.press = Math.max(0, r.press - dt * 0.6); if (r.awake <= 0 || r.hid) continue; r.awake -= dt; r.t += dt; dirty = true;
      for (const o of r.posts) this._post(r, o, dt);
      if (!r.up && r.band.visible) { const k = 1 - clamp(r.t / 0.28, 0, 1); r.band.scale.z = Math.max(0.01, k); if (!k) r.band.visible = false; }
      if (r.leg > 0) { r.leg -= dt; if (P.hidden || Math.hypot(P.pos.x - r.x, P.pos.z - r.z) > 2.6) r.leg = 0; }
      const n = Math.min(4, Math.ceil(dt / 0.0085)), h = dt / n; for (let i = 0; i < n; i++) this._step(r, h); this._draw(r);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
  _post(r, o, dt) {
    if (r.up) { const k = o.lean || 0; o.lean = Math.max(0, k - dt * 0.5); o.a = k * Math.cos(r.t * 16) * Math.min(1, r.awake); o.ax.set(r.ux, 0, r.uz); } else {
      if (o.wait > 0) { o.wait -= dt; return; } const END = Math.PI / 2 - 0.075;
      if (o.hits < 4) { o.w += T.fall * Math.sin(Math.max(0.12, o.a)) * dt; o.a += o.w * dt; if (o.a >= END) { o.a = END; if (o.w > 0.8) this._clang(o, o.w); o.w *= -0.34; if (++o.hits > 3 || -o.w < 0.5) { o.hits = 9; o.w = 0; } } }
      const f = Math.exp(-3.4 * dt); o.vx *= f; o.vz *= f; o.x += o.vx * dt; o.z += o.vz * dt;
    }
    o.g.position.set(o.x, r.up ? 0 : 0.17 * Math.sin(clamp(o.a, 0, 1.5)) ** 2, o.z); _q.setFromAxisAngle(o.ax, o.a); o.g.quaternion.copy(o.q0).premultiply(_q); o.top.set(0, W.y, 0).applyQuaternion(_q).add(o.g.position);
  }
  /** 绳子走一小步：惯性、重力，两头拴在柱头上，相邻两点拉回定长，落地不穿 */
  _step(r, h) {
    const p = r.p, q = r.q, P = this.S.player, damp = Math.exp(-(r.up ? 3.2 : 1.6) * h);
    for (let j = 1; j < N; j++) for (let c = 0; c < 3; c++) { const i = j * 3 + c, v = (p[i] - q[i]) * damp; q[i] = p[i]; p[i] += v - (c === 1 ? G * h * h : 0); }
    const hold = r.leg > 0 && !r.up;
    for (let it = 0; it < 5; it++) {
      const A = r.posts[0].top, B = r.posts[1].top; this._set(p, 0, A.x, A.y, A.z); this._set(p, N, B.x, B.y, B.z);
      if (hold) { const m = (N >> 1) * 3, k = 0.5; p[m] += (P.pos.x - p[m]) * k; p[m + 1] += (0.24 - p[m + 1]) * k; p[m + 2] += (P.pos.z - p[m + 2]) * k; }
      const len = r.len * (hold ? 1.7 : 1); // 缠在腿上那一下让它拉长一点，不会把柱子拽飞
      for (let j = 0; j < N; j++) { const i = j * 3, x = p[i + 3] - p[i], y = p[i + 4] - p[i + 1], z = p[i + 5] - p[i + 2], d = Math.hypot(x, y, z) || 1e-5, e = (d - len) / d; if (d < len && hold) continue; const a = j ? (j < N - 1 ? 0.5 : 1) : 0, b = j < N - 1 ? (j ? 0.5 : 1) : 0; p[i] += x * e * a; p[i + 1] += y * e * a; p[i + 2] += z * e * a; p[i + 3] -= x * e * b; p[i + 4] -= y * e * b; p[i + 5] -= z * e * b; }
      for (let j = 1; j < N; j++) if (p[j * 3 + 1] < W.r) { p[j * 3 + 1] = W.r; const g = 0.3; q[j * 3] += (p[j * 3] - q[j * 3]) * g; q[j * 3 + 2] += (p[j * 3 + 2] - q[j * 3 + 2]) * g; }
    }
  }
  _draw(r) {
    const M = this.mesh, p = r.p; for (let j = 0; j < N; j++) {
      if (r.hid) { M.setMatrixAt(r.i * N + j, ZERO); continue; } const i = j * 3; _a.set(p[i], p[i + 1], p[i + 2]); _b.set(p[i + 3], p[i + 4], p[i + 5]).sub(_a); const d = _b.length() || 1e-4; _q.setFromUnitVectors(UP, _b.divideScalar(d)); _a.addScaledVector(_b, d / 2);
      M.setMatrixAt(r.i * N + j, _m.compose(_a, _q, _s.set(W.r * 2, d + W.r * 1.1, W.r * 2)));
    }
    M.instanceMatrix.needsUpdate = true;
  }
  get word() { return L('哗啦', 'Crash'); }
}
