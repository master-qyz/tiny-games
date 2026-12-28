// 拖着走的大东西：一块带轮子的板，前头拴一根绳子，另一头在你手里。大活六的右爪、第二幕的金猫、演习的铁皮猫都用它
//   const t = new Tow(S, { mesh, r, v, rope, at: { x, z, yaw }, heavy, ring, seats, free })   mesh 自己加进场景，原点在地面；这里只管把它摆到哪
//   t.grab() / t.drop() / t.on        抓绳子 / 松手 / 是不是拉着。手里那一份 P.held 归叫的人写（大活有自己的一份），不写就用 t.held()
//   t.pull(dt, P) → 车的速度          人先自己走完这一步再叫：绳子绷直了车朝人走，人也被绳子拽住。每帧都要叫，没拉着也叫（让它自己停稳）
//   t.nearRear(d) / t.winch(dt, 按着吗, 要几秒) → 0..1     到车尾没有；按住绞上去，身边三米有人就停
//   t.cling(g) → 扒上了吗 / t.shake(r) → 推开几个 / t.hang(g) → 扒着的那个这一帧什么姿势（插件的 drive 钩子里转给它）
//   t.boost(k, 名字) / t.unboost(名字)   帮手：每秒多走 k 米。地牛、街坊加多少在 tune 的 FINALE.act2
//   t.dispose()
// 绳子贴着地、沿人走过的拐点走，不切墙角；板车也照着这条线跟。卡住了自己找它钻得过的路，真没路就说一声
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { clamp, damp, dampAngle } from '../../core/util.js';

const SEG = 24, MAX = 3, ALONE = 3, GAP = 0.62, STUCK = 0.7, NUDGE = 3, OFF = 3.2, SWEEP = 2.7; // 绳子最多几段；最多扒几个；绞的时候几米内不能有人；人离板车边最近多远；卡多久去找路、多久硬挪半米；推开的躺几秒；推的时候几米内站着的一起倒
const SEATS = [Math.PI, Math.PI - 1.35, Math.PI + 1.35], ROPE = 0.7; // 扒车的三个位子：离镜头最远的那边、右边、左边。朝镜头那半圈不许扒，不然把车上的东西整个挡住；绳子这一侧让开多少弧度
const seatAt = (i, yaw) => { const a = SEATS[i], d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); return Math.abs(d) < ROPE ? yaw + (i === 2 ? -ROPE : ROPE) : a; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _p = { x: 0, z: 0 }, HANG = { action: 'grab', lean: 0.55 };

export class Tow {
  constructor(S, { mesh, r, v, rope = 3.2, at, heavy = false, ring = { y: 0.2, z: 0.56 }, cling = FINALE.act2.cling, free = 3 }) {
    Object.assign(this, { S, mesh, r, v, rope, heavy, ring, slow: cling, free }); this.x = at.x; this.z = at.z; this.yaw = at.yaw || 0; this.vx = this.vz = this.sp = 0; this.on = false; this.pts = []; this.help = new Map(); this.grips = []; this.stuck = 0; this.no = 0; this.way = null; this.prog = 0; this.taut = false; this.bumpT = 0; this.tilt = 0; this.run = 0; this.far = 0;
    this.c = { x: this.x, z: this.z, r, h: 1.2, on: true, tag: 'tow', owner: this }; S.grid.circles.push(this.c); S.refreshPaths();
    const g = new THREE.CylinderGeometry(0.034, 0.034, 1, 7, 1, true); g.translate(0, 0.5, 0); this.line = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#f1e3bf', roughness: 0.7 }), SEG); this.line.count = 0; this.line.frustumCulled = false; this.line.castShadow = true; this.line.name = 'tow:rope'; S.scene.add(this.line); S.warm.push(this.line); this._put(0);
  }
  /** 拉绳子的人手里那一份。more：叫的人自己要带的字段 */
  held(more = {}) { const t = this; return { kind: 'tow', tow: t, item: null, icon: 'winch', pose: 'pull', heft: 0, drive: (dt, mx, mz) => t.walk(dt, mx, mz), release: () => t.drop(), scatter: () => t.drop(), ...more }; }
  grab() { if (this.on) return; this.on = true; this.pts.length = 0; this.prog = 0; this.stuck = 0; this.way = null; this._move(true); this.S.audio.play('ropetake'); }
  drop() { if (!this.on) return; this.on = false; this.pts.length = 0; this.way = null; this.prog = 0; this.taut = false; const P = this.S.player; if (P.held?.tow === this) P.held = null; this.S.audio.play('ropetake', { vol: 0.5, rate: 0.8 }); }
  boost(k, id) { this.help.set(id, k); }
  unboost(id) { this.help.delete(id); }
  /** 现在绷直了能拉多快：帮手往上加，扒着的往下拽 */
  get top() { let v = this.v; for (const k of this.help.values()) v += k; return v * Math.max(0.2, 1 - this.slow * this.grips.length) * this.S.mult.get('move'); }
  _move(on) { if (!!this.c.moving === on) return; this.c.moving = on; this.S.refreshPaths(); }
  _los(x0, z0, x1, z1, r) { return this.S.grid.los(x0, z0, x1, z1, r); }

  /** 没人替它写走法的时候：人自己走 */
  walk(dt, mx, mz) { const P = this.S.player, l = Math.hypot(mx, mz) || 1, m = P.busy?.lock ? 0 : Math.min(1, l), v = this.free * m * P.slow; P.vx = damp(P.vx, (mx / l) * v, 9, dt); P.vz = damp(P.vz, (mz / l) * v, 9, dt); P.pos.x += P.vx * dt; P.pos.z += P.vz * dt; this.S.grid.resolve(P.pos, P.r); if (m > 0.05) P.yaw = dampAngle(P.yaw, Math.atan2(mx, mz), 11, dt); this.pull(dt, P); return Math.hypot(P.vx, P.vz); }

  // ---------------------------------------------------------------- 绳子
  /** 记下人拐过的弯：看得见前一个弯就把后一个忘掉 */
  _trace(P) {
    const K = this.pts, last = () => K[K.length - 1] || this, prev = () => (K.length > 1 ? K[K.length - 2] : this); while (K.length) { const q = prev(); if (!this._los(q.x, q.z, P.x, P.z, q === this ? this.r * 0.8 : 0.3)) break; K.pop(); }
    const a = last(); if (!this._los(a.x, a.z, P.x, P.z, 0.22) && this.lx !== undefined && Math.hypot(this.lx - a.x, this.lz - a.z) > 0.35 && K.length < SEG - 3) K.push({ x: this.lx, z: this.lz }); this.lx = P.x; this.lz = P.z; while (K.length && Math.hypot(K[0].x - this.x, K[0].z - this.z) < 0.4) K.shift();
  }
  _len(P) { let d = 0, a = this; for (const q of this.pts) { d += Math.hypot(q.x - a.x, q.z - a.z); a = q; } return d + Math.hypot(P.x - a.x, P.z - a.z); }
  /** 每帧：车跟着绳子走，绳子绷直了把人也拽住 */
  pull(dt, P) {
    const S = this.S, p = P.pos; this.bumpT = Math.max(0, this.bumpT - dt); this.no = Math.max(0, this.no - dt); for (let i = this.grips.length - 1; i >= 0; i--) if (this.grips[i].state !== 'cling') this.grips.splice(i, 1); let want = 0, dx = 0, dz = 0;
    if (this.on) {
      this._trace(p); const len = this._len(p); this.far = len; this.taut = len > this.rope - 0.06; const near = this.r + GAP, e = this.pts[this.pts.length - 1] || this, el = Math.hypot(p.x - e.x, p.z - e.z) || 1, away = (P.vx * (p.x - e.x) + P.vz * (p.z - e.z)) / el > 0.15; if (this.taut && away) want = this.top; else if (away && this.sp > 0.05 && len > near + 0.5) want = Math.min(this.sp, this.top * 0.6); // 人在往外走才算在拉；人一停它也就停了
      const to = this._aim(p); dx = to.x - this.x; dz = to.z - this.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (len < near) want = 0;
    }
    const k = want ? (this.heavy ? 2.4 : 5) : 5; this.vx = damp(this.vx, dx * want, k, dt); this.vz = damp(this.vz, dz * want, k, dt); this._roll(dt, want, dx, dz);
    if (this.on) { const len = this._len(p), over = len - this.rope; if (over > 0) { const a = this.pts[this.pts.length - 1] || this, ax = a.x - p.x, az = a.z - p.z, l = Math.hypot(ax, az) || 1, m = Math.min(over, l); p.x += (ax / l) * m; p.z += (az / l) * m; S.grid.resolve(p, P.r ?? 0.42, { self: this.c }); const out = -(P.vx * ax + P.vz * az) / l; if (out > this.sp) { P.vx += (ax / l) * (out - this.sp); P.vz += (az / l) * (out - this.sp); } } } // 绷直了：人只能跟车一样快
    this._hangs(dt); this._put(dt); return this.sp;
  }
  /** 车现在朝哪儿走：找过路就照着路，不然朝绳子的头一个弯 */
  _aim(p) { const W = this.way; if (W) { while (W.length && Math.hypot(W[0].x - this.x, W[0].z - this.z) < 0.22) W.shift(); if (W.length && !(this.stuck === 0 && !this.pts.length && this._los(this.x, this.z, p.x, p.z, this.r * 0.98))) return W[0]; this.way = null; } return this.pts[0] || p; }
  _roll(dt, want, dx, dz) {
    const S = this.S, x0 = this.x, z0 = this.z; _p.x = x0 + this.vx * dt; _p.z = z0 + this.vz * dt; const hit = S.grid.resolve(_p, this.r, { self: this.c, skip: 'door' }) > 0; if (hit) { const nx = S.grid.nx, nz = S.grid.nz, vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx; this.vz -= vn * nz; if (vn < -1.5 && !this.bumpT) { this.bumpT = 0.6; this.tilt = 0.07; S.audio.play('towstuck', { vol: 0.5 }); S.engine.shake(0.12); } } }
    this.x = _p.x; this.z = _p.z; const mv = Math.hypot(this.x - x0, this.z - z0) / Math.max(dt, 1e-3); this.sp = damp(this.sp, mv, 18, dt); this.run += mv * dt; if (mv > 0.25) this.yaw = dampAngle(this.yaw, Math.atan2(this.x - x0, this.z - z0), this.heavy ? 2.4 : 4.5, dt); this.c.x = this.x; this.c.z = this.z; this._move(this.on || this.sp > 0.1);
    if (want > 0.3 && this.taut && mv < want * 0.3 && dx * dx + dz * dz > 0.5) this._jam(dt); else if (mv > want * 0.6) this.stuck = Math.max(0, this.stuck - dt * 3);
    const push = this.sp > 1.2 ? S.guards.ram(this.x, this.z, this.r * 0.75, this.vx, this.vz, 1.6 * S.mult.get('ram'), (g) => (g.state === 'cling' || g.state === 'windup' || g.state === 'lunge' || !this.heavy ? 0 : 1.6)) : 0; if (push) S.audio.play('bump');
  }
  /** 卡住了：先找一条它钻得过的路；没有就说一声；还不动就往人那边硬挪半米 */
  _jam(dt) {
    const S = this.S, G = S.grid, P = S.player.pos, was = this.stuck; this.stuck += dt; if (was < STUCK && this.stuck >= STUCK) { const w = G.path(this.x, this.z, P.x, P.z, this.r); let len = 0; if (w) for (let i = 1; i < w.length; i++) len += Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z); if (w && len < this.rope * 3.2) this.way = w.slice(1); else this._refuse(); }
    if (this.stuck >= NUDGE) { this.stuck = 0; const n = G.nav(this.r), w = G.path(this.x, this.z, P.x, P.z, this.r); if (!w) { this._refuse(); return; } const k = G.node(n, this.x + Math.sign(w[1]?.x - this.x || 0) * 0.4, this.z + Math.sign(w[1]?.z - this.z || 0) * 0.4); if (k >= 0) { const x = G.nodeX(n, k), z = G.nodeZ(n, k), l = Math.hypot(x - this.x, z - this.z) || 1, m = Math.min(0.5, l); this.x += ((x - this.x) / l) * m; this.z += ((z - this.z) / l) * m; } this.way = w.slice(1); }
  }
  _refuse() { if (this.no > 0) return; this.no = 2.4; this.S.audio.play('towstuck'); this.S.floatP(L('过不去，绕一下', "Won't fit. Go around"), 'bad', 1.15); }

  // ---------------------------------------------------------------- 扒车
  /** 保安扒上来：一个慢几成，最多三个。返回真 = 扒上了 */
  cling(g) {
    if (this.grips.length >= MAX || this.grips.includes(g) || g.kind === 'dog') return false; const S = this.S; g.state = 'cling'; g.t = 0; g.lure = null; g.vx = g.vz = 0; if (g.fan) g.fan.mesh.visible = false; const used = new Set(this.grips.map((q) => q.seat)); g.seat = [0, 1, 2].find((i) => !used.has(i)); this.grips.push(g);
    S.audio.play('towgrip'); S.engine.shake(0.15); S.ui.floatAt(_a.set(g.x, 2.3, g.z), S.camera, L('扒住了！', 'Got it!'), 'bad', 1.1); return true;
  }
  /** 扒着的都在板车后半圈挂着，跟着车走 */
  _hangs(dt) { for (const g of this.grips) { const a = seatAt(g.seat, this.yaw), r = this.r + 0.3, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r, k = 1 - Math.exp(-14 * dt); g.x += (x - g.x) * k; g.z += (z - g.z) * k; g.vx = this.vx; g.vz = this.vz; g.yaw = dampAngle(g.yaw, Math.atan2(this.x - g.x, this.z - g.z), 12, dt); } }
  hang(g) { if (g.state !== 'cling') return null; if (!this.grips.includes(g)) { g.state = 'chase'; g.t = 0; return null; } HANG.lean = 0.5 + Math.sin(this.S.t * 9 + g.seat) * 0.08; return HANG; }
  /** 走到车边推开：人和板车的距离在 r 以内才够得着 */
  shake(r = 1.1) {
    const S = this.S, P = S.player.pos; if (!this.grips.length || Math.hypot(P.x - this.x, P.z - this.z) > this.r + r) return 0; let n = 0; for (const g of this.grips.splice(0)) { const dx = g.x - this.x, dz = g.z - this.z, l = Math.hypot(dx, dz) || 1; g.state = 'chase'; S.guards.down(g, OFF, 'free', (dx / l) * 6, (dz / l) * 6, 2.6); n++; }
    for (let g; (g = S.guards.near(this.x, this.z, SWEEP)); ) { const dx = g.x - this.x, dz = g.z - this.z, l = Math.hypot(dx, dz) || 1; S.guards.down(g, OFF, 'ram', (dx / l) * 6, (dz / l) * 6, 2.6); if (!(g.stun > 0)) break; } // 正围上来的也让这一把撞倒，腾出绞车的工夫
    S.player.act('smash', 0.3); S.audio.play('kick'); S.engine.shake(0.3); S.hitStop(0.05); S.fx.emit('star', _a.set(this.x, 1, this.z), 8 * n, { speed: 3.4, up: 3 }); S.floatP(L('都给我下去！', 'Get off!'), 'good', 1.2); return n;
  }

  // ---------------------------------------------------------------- 上车
  /** 能绞了吗：板车离车尾 d 米以内，或者人已经站在车尾、板车就在绳子那头 */
  nearRear(d = 2) { const V = this.S.van.at, P = this.S.player.pos, far = (x, z, r) => (z < V.rear - 0.4 ? 99 : Math.hypot(Math.max(0, Math.abs(x - V.x) - 0.9), Math.max(0, z - V.rear - r))), c = far(this.x, this.z, this.r * 0.6); return c < d || (this.on && far(P.x, P.z, 0) < 1.5 && c < this.rope); }
  /** 按住绞上去，要 sec 秒。松手慢慢退；三米内有人盯着就停，扒着的也算 */
  winch(dt, holding, sec) {
    const S = this.S, V = S.van.at; this.busy = false; if (holding && (this.prog > 0 || this.nearRear())) {
      this.busy = this.grips.length > 0 || !!S.guards.near(this.x, this.z, ALONE); if (!this.busy) { if (!this.prog) this.from = { x: this.x, z: this.z }; this.prog = Math.min(1, this.prog + (dt * S.mult.get('act')) / sec); const k = this.prog * this.prog * (3 - 2 * this.prog), f = this.from; this.x = f.x + (V.x - f.x) * k; this.z = f.z + (V.rear + this.r * 0.7 - f.z) * k; this.vx = this.vz = 0; this.c.x = this.x; this.c.z = this.z; S.player.act('reel', 0.12); }
    } else if (this.prog) { this.prog = Math.max(0, this.prog - dt * 0.35); if (this.from) this.from = { x: this.x, z: this.z }; }
    S.audio.loop('winch', holding && !this.busy && this.prog > 0 && this.prog < 1 ? 0.8 : 0, { rate: 0.9 + this.prog * 0.5 }); return this.prog;
  }

  // ---------------------------------------------------------------- 画
  _put(dt) {
    const S = this.S, k = this.sp; this.tilt = damp(this.tilt, 0, 7, dt); this.mesh.position.set(this.x, Math.abs(Math.sin(this.run * 9)) * 0.012 * Math.min(1, k), this.z); this.mesh.rotation.set(this.tilt, this.yaw, Math.sin(this.run * 5.3) * 0.01 * Math.min(1, k)); this.c.on = !this.gone; if (dt) S.audio.loop('towroll', this.gone ? 0 : clamp(k / 2.3, 0, 1), { rate: 0.8 + k * 0.12 });
    let n = 0; if (!this.gone) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); _a.set(this.x + s * this.ring.z, this.ring.y, this.z + c * this.ring.z); if (this.on) { S.player.hands(_b); const hx = _b.x, hy = _b.y, hz = _b.z, sag = this.taut ? 0 : 1; for (let i = 0; i <= this.pts.length; i++) { const q = this.pts[i]; if (q) _b.set(q.x, 0.07, q.z); else _b.set(hx, hy, hz); if (!q && sag) { _s.set((_a.x + hx) / 2, Math.max(0.05, Math.min(_a.y, hy) * 0.5), (_a.z + hz) / 2); const mx = _s.x, my = _s.y, mz = _s.z; n = this._seg(_a, _s, n); _a.set(mx, my, mz); _b.set(hx, hy, hz); } n = this._seg(_a, _b, n); if (q) _a.set(q.x, 0.07, q.z); else _a.set(hx, hy, hz); } } else for (let i = 0; i < 7; i++) { const a0 = this.yaw + i * 0.9, a1 = a0 + 0.9, x = this.x + s * (this.ring.z + 0.34), z = this.z + c * (this.ring.z + 0.34); _a.set(x + Math.sin(a0) * 0.2, 0.05 + i * 0.006, z + Math.cos(a0) * 0.2); _b.set(x + Math.sin(a1) * 0.2, 0.055 + i * 0.006, z + Math.cos(a1) * 0.2); n = this._seg(_a, _b, n); } } // 没人拉着：绳子盘一小圈在车头
    this.line.count = n; this.line.instanceMatrix.needsUpdate = true;
  }
  _seg(a, b, n) { if (n >= SEG) return n; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 0.01) return n; _q.setFromUnitVectors(_u, _dir.set(dx / l, dy / l, dz / l)); this.line.setMatrixAt(n, _m.compose(a, _q, _one.set(1, l, 1))); return n + 1; }
  /** 上了车：绳子收起来，不再占路 */
  stow() { this.drop(); this.gone = true; this.c.on = false; this._move(false); this.S.refreshPaths(); for (const g of this.grips.splice(0)) { g.state = 'chase'; g.t = 0; } this.line.count = 0; this.S.audio.loop('towroll', 0); this.S.audio.loop('winch', 0); }
  dispose() { this.line.removeFromParent(); this.line.geometry.dispose(); this.line.material.dispose(); const i = this.S.grid.circles.indexOf(this.c); if (i >= 0) this.S.grid.circles.splice(i, 1); }
}
const _dir = new THREE.Vector3(), _one = new THREE.Vector3();
