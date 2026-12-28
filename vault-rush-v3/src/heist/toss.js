// 抛：按住蓄力 → 画抛物线 → 松手发射 → 飞进车厢 / 砸保安。
// 能扔什么由“抛法”说了算：{ range 最远几米, flat 平着飞, take() → { it, h, r 砸人的半径, stun 晕几秒, n 最多砸几个 } }。
// 扛着的钱袋是内置的那份，别的（大手套、飞砖、把镇店货往前抛）由插件在 aim 钩子里给。车厢口多高多大只读 S.van，两种车壳都对得上。
import * as THREE from 'three';
import { L } from '../i18n.js';
import { clamp, wrapAngle, money } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4();
const G = 16; // 与 items.js 一致
const LOBS = [[1, -0.35, 0], [1.25, -0.35, 0], [1.55, 0.25, 0.1], [1.9, 0.25, 0.1], [2.3, 0.25, 0.1]]; // 投篮的几种抛法，越往后越高：[滞空几倍, 落点离车尾多远, 出手后头几秒不蹭墙（人贴着墙根，袋子还没升过墙头）]
const FAR = 7.5; // 离车尾这么远投进算“超远”

export class Toss {
  constructor(S) { this.S = S; this.shot = null; this.o = new THREE.Vector3(); this.v = { x: 0, y: 0, z: 0, T: 1, lock: false, van: false, ghost: 0 }; this.land = { x: 0, y: 0, z: 0 }; this._preview(); }
  _preview() {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: 0.95, depthWrite: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), m, 15); this.dots.frustumCulled = false;
    this.ringM = new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.56, 32), this.ringM); this.ring.rotation.x = -Math.PI / 2;
    g.add(this.dots, this.ring); g.visible = false; g.renderOrder = 3; this.prev = g; this.S.scene.add(g);
  }
  get on() { return !!this.shot; }
  begin(spec) { const P = this.S.player; this.shot = spec; this.cd = 1; P.charge = 0.02; P.aimYaw = P.yaw; this.S.audio.play('whoosh', { vol: 0.25, rate: 0.7 }); }
  cancel() { if (!this.shot && !this.prev.visible) return; this.shot = null; this.S.player.charge = 0; this.prev.visible = false; }
  /** 蓄着力的每一帧 */
  update(dt, btn) {
    const S = this.S, P = S.player, range = this.shot.range, mx = S.input.move.x, mz = -S.input.move.y; if (Math.hypot(mx, mz) > 0.25) P.aimYaw = Math.atan2(mx, mz);
    // 轻微吸附：朝向车厢附近时自动对准
    S.van.hoop(_c, P.pos.x, P.pos.z); const hy = Math.atan2(_c.x - P.pos.x, _c.z - P.pos.z); if (P.pos.z > _c.z + 0.6 && Math.abs(wrapAngle(hy - P.aimYaw)) < 0.42 && Math.hypot(_c.x - P.pos.x, _c.z - P.pos.z) < range + 2) P.aimYaw = hy;
    if (btn.down) { this.cd = P.charge >= 1 ? -1 : P.charge <= 0.25 ? 1 : this.cd || 1; P.charge = clamp(P.charge + (this.cd * dt) / (this.cd > 0 ? 0.75 : 1.1), 0.02, 1); } // 力度条来回摆，过头了可以等它回来
    this._aim(range); this._draw(); if (!btn.down) this._throw();
  }
  /** 算出初速度：默认扔到前方几米，车厢套得上就瞄车厢，套不上再问插件（虎嘴、门洞） */
  _aim(range) {
    const S = this.S, P = S.player, v = this.v, R = range * (0.22 + 0.78 * P.charge), yaw = P.yaw, sx = Math.sin(yaw), cz = Math.cos(yaw), flat = this.shot.flat ? 0.62 : 1, low = flat < 1 ? 0.8 : 0.1; P.ch.anchors.shoulder.getWorldPosition(this.o); const o = this.o;
    const free = () => { v.lock = v.van = false; v.ghost = 0; return [P.pos.x + sx * R, low, P.pos.z + cz * R]; };
    let [tx, ty, tz] = free(), k = 1; S.van.hoop(_c, P.pos.x, P.pos.z); const hx = _c.x - P.pos.x, hz = _c.z - P.pos.z, hd = Math.hypot(hx, hz), da = Math.abs(wrapAngle(Math.atan2(hx, hz) - yaw)), time = (x, z) => (0.42 + Math.hypot(x - o.x, z - o.z) * 0.062) * flat;
    if (P.pos.z > _c.z + 0.6 && da < 0.34 && hd < range + 1.5 && Math.abs(hd - R) < 1.7 && Math.abs(hx) < hd * 1.6) { // 站在正门墙根底下：平着扔会砸墙弹回来，改成高抛（落点挪到车尾跟前）；怎么抛都过不去就不亮金圈
      const y = _c.y - 0.1, T = time(_c.x, _c.z - 0.35), q = LOBS.find(([n, dz, skip]) => this._flies(_c.x, y, _c.z + dz, T * n, skip));
      if (q) { v.lock = v.van = true; v.ghost = q[2]; k = q[0]; tx = _c.x; ty = y; tz = _c.z + q[1]; v.T = T * k; }
    }
    if (!v.lock) { const q = S.mods.first('lock', P.pos.x, P.pos.z, P.aimYaw ?? yaw, range); if (q) { v.lock = true; tx = q.x; ty = q.y ?? 1; tz = q.z; P.aimYaw = Math.atan2(tx - P.pos.x, tz - P.pos.z); } v.T = time(tx, tz); }
    v.x = (tx - o.x) / v.T; v.z = (tz - o.z) / v.T; v.y = (ty - o.y) / v.T + 0.5 * G * v.T; this.land.x = tx; this.land.y = ty; this.land.z = tz;
  }
  /** T 秒飞到车厢口的抛物线，路上会不会撞到墙或家具 */
  _flies(tx, ty, tz, T, skip) {
    const S = this.S, g = S.grid, o = this.o, dx = tx - o.x, dz = tz - o.z, vy = (ty - o.y) / T + 8 * T, n = 48, r = S.van.van.hoop.r, top = _c.y + r - 0.15, bot = _c.y - r + 0.05;
    for (let i = 1; i <= n; i++) {
      const t = (i / n) * T, x = o.x + (dx * i) / n, z = o.z + (dz * i) / n, y = o.y + vy * t - 8 * t * t - 0.12 - 0.2 * t; // 留点余量：逐帧积分会比公式低一点
      if (z < _c.z + 0.6 && Math.abs(x - _c.x) < r) { if (y < top) return y > bot; continue; } // 到车厢口了
      if (t > skip) for (const s of g.near(x, z)) if (s.on && y <= s.h && x > s.x0 - 0.32 && x < s.x1 + 0.32 && z > s.z0 - 0.32 && z < s.z1 + 0.32) return false;
    }
    return false;
  }
  _draw() {
    const { v, o, land } = this, n = this.dots.count, t0 = this.S.t; this.prev.visible = true; const phase = (t0 * 1.6) % 1;
    for (let i = 0; i < n; i++) { const t = ((i + phase) / n) * v.T; _m.makeScale(1, 1, 1).setPosition(o.x + v.x * t, o.y + v.y * t - 0.5 * G * t * t, o.z + v.z * t); this.dots.setMatrixAt(i, _m); }
    this.dots.instanceMatrix.needsUpdate = true;
    const c = v.lock ? '#ffc23d' : '#fff3d2'; this.dots.material.color.set(c); this.ringM.color.set(c);
    const s = (v.lock ? 1.5 : 1) * (1 + Math.sin(t0 * 10) * 0.07); this.ring.scale.setScalar(s); this.ring.position.set(land.x, v.van ? land.y + 0.05 : v.lock ? land.y : 0.05, land.z + (v.van ? 0.4 : 0)); this.ring.rotation.x = v.lock ? 0 : -Math.PI / 2;
  }
  _throw() {
    const S = this.S, P = S.player, { v, o } = this, spec = this.shot; this.cancel(); const q = spec.take(); if (!q) return;
    const l = S.items.drop(q.it, o.x, o.y, o.z, v.x, v.y, v.z, { h: q.h, thrown: true, spin: 7, hold: 0.45, yaw: P.yaw, ghost: v.ghost });
    l.from = Math.hypot(P.pos.x - S.van.at.x, P.pos.z - S.van.at.rear); l.reach = q.r ?? 0.75; l.stun = q.stun ?? 3; l.left = q.n ?? 1; l.aimed = v.van; l.by = 'me';
    P.act('throw', 0.3); S.audio.play('throw', { rate: 1.15 }); P.vx -= Math.sin(P.yaw) * 1.2; P.vz -= Math.cos(P.yaw) * 1.2;
  }
  /** 飞着的东西每一步：插件先问，再看进没进车厢、砸没砸到人。返回 true = 这一步归别人管了 */
  fly(l, dt) {
    const S = this.S; if (S.mods.first('flying', l, dt)) return true; const q = S.van.enter(l);
    if (q) {
      const far = l.from > FAR, board = l.wall, it = S.take.lock(l.it), r = S.van.load(it, { hoop: it.type !== 'trophy', board, far, by: l.by, box: q.box, from: _a.set(l.x, l.y, l.z), h: l.h, dur: 0.16, arc: 0.1 });
      if (r) {
        if (!board && Math.abs(l.x - q.x) < q.r * 0.4) S.run.swish++; S.items.remove(l, true); S.audio.play('hoop'); S.engine.shake(0.18); _b.set(q.x, q.y, q.rear);
        S.fx.emit('confetti', _b, 26, { speed: 4, up: 4 }); S.fx.emit('coin', _b, 10, { speed: 3, up: 3 });
        S.ui.floatAt(_b.setY(2.6), S.camera, `${board ? L('打板！', 'Off the wall!') : far ? L('超远投篮！', 'From downtown!') : L('投篮！', 'Nice shot!')} ${r.net > 0 ? '+' + money(r.net) : ''}`, 'gold', 1.3); S.hitStop(0.05); S.bus.emit('hoop', { c: r.c, far, board }); return true;
      }
      l.vz = Math.abs(l.vz) * 0.5; l.aimed = false; S.refuse(); return false;
    }
    if (l.left > 0 && Math.hypot(l.vx, l.vz) > 2.2 && S.guards.hitBy(l, l.reach, l.stun)) { if (--l.left <= 0) { l.vx *= -0.25; l.vz *= -0.25; l.vy = 2; } S.fx.emit('coin', _a.set(l.x, 1.2, l.z), 12, { speed: 3, up: 3 }); }
    return false;
  }
}
