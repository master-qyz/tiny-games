// 大礼花筒（陈伯的杂货铺）：推着走。撞一下墙磕一下，磕满三下引信就着了：嘶嘶三秒，朝炮口方向一炮，你被顶退一米半。
// 炮口前八米一个扇面里的保安全炸翻，展柜玻璃一起碎。想打谁，就把炮口对着谁再去磕那第三下。打完是空筒，不再有脾气。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { cachedGeo, cyl, torus } from '../../../art/kit.js';
import { clamp, wrapAngle } from '../../../core/util.js';
import { Fan } from '../../hazards.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), MUZZLE = 1.2, KICK = 0.22; // 炮口离轴心多远；人被顶退那一下几秒
/** 炮管的转轴、三只灯座、引信头：和 art/relics.js 里的礼花筒一一对上，模型换了跟着改这一行 */
const BARREL = { y: 0.55, z: 0.12, rx: -0.15 }, LAMPS = [-0.28, -0.13, 0.02], LAMP_Y = 0.258, WICK = [0.04, 0.43, -0.87];

export default class Cannon extends Relic {
  constructor(S) { super(S); this.sound = ['rl_creak', 3]; this.n = 0; this.fuse = 0; this.empty = false; this.kick = 0; }
  /** 三只红圈平时是暗的，磕一下亮一只；引信着了地上亮出要炸到的那一片 */
  dress() {
    const b = (this.barrel = new THREE.Group()); b.position.set(0, BARREL.y, BARREL.z); b.rotation.x = BARREL.rx; this.body.add(b);
    this.lamps = LAMPS.map((z) => { const m = this.part(lampGeo(), b); m.castShadow = false; m.position.set(0, LAMP_Y, z); m.visible = false; this.S.warm.push(m); return m; });
    this.fan = new Fan(this.S.scene, { range: this.D.range, half: (this.D.half * Math.PI) / 180, color: '#ff7a3a', opacity: 0.4, rays: 20 }); this.fan.mesh.visible = false; this.S.warm.push(this.fan.mesh);
  }
  get yaw() { return this.p.yaw; }
  /** 磕了一下。返回真 = 撞墙这件事归我（不按普通推车罚） */
  bump(v) {
    const S = this.S, p = this.p; p.tilt = 0.08 * (S.rng() < 0.5 ? -1 : 1); S.audio.play('rl_knock', { rate: 1 + this.n * 0.12 }); S.engine.shake(clamp(v * 0.08, 0.15, 0.35)); S.fx.emit('dust', _p.set(p.x, 0.2, p.z), 6, { speed: 1.8 }); if (this.empty || this.calm || this.fuse > 0) return true;
    this.n++; this._show(); S.fx.emit('spark', this._muzzle(0.4), 14, { speed: 2.6, up: 3 }); this.chip?.kick('pop'); if (this.n >= this.D.bumps) this._light(); else S.ui.floatAt(this._over(), S.camera, L(`磕了 ${this.n} 下`, `Bump ${this.n} of ${this.D.bumps}`), 'bad', 1.2); return true;
  }
  _show() { this.lamps.forEach((m, i) => { m.visible = i < this.n; }); this.chip?.set(this.empty ? L('空筒', 'Empty') : `${Math.min(this.n, this.D.bumps)}/${this.D.bumps}`); }
  _seen() { const was = this.state; super._seen(); if (was === 'hint') this._show(); }
  _light() { const S = this.S; this.fuse = this.D.fuse; this.fan.mesh.visible = true; S.audio.play('rl_spark'); S.floatP(L('点着了！对准保安！', "It's lit! Aim it!"), 'bad', 1.35); S.bus.emit('relic:temper', { id: this.rid, fuse: true }); }
  /** 炮口在世界里的位置，off 再往前多少 */
  _muzzle(off = 0) { const a = this.yaw, d = MUZZLE + off; return _p.set(this.p.x + Math.sin(a) * d, 0.78, this.p.z + Math.cos(a) * d); }
  tick(dt) {
    const S = this.S; if (this.kick > 0) this._shove(dt); if (!(this.fuse > 0)) return; const u = this.fuse / this.D.fuse; this.fuse -= dt; S.audio.loop('rl_fuse', 0.55 + 0.45 * (1 - u), { rate: 1 + 0.35 * (1 - u) }); const a = this.yaw;
    S.fx.emit('spark', this.barrel.localToWorld(_p.set(...WICK)), 1, { speed: 1.2, up: 1.8, size: 0.07 }); this.fan.update(S.grid, this.p.x, this.p.z, a); this.fan.mat.opacity = 0.22 + 0.28 * Math.abs(Math.sin(S.t * (4 + 9 * (1 - u)))); this.lamps.forEach((m, i) => { m.visible = Math.sin(S.t * (10 + 16 * (1 - u)) + i * 2) > -0.3; }); this.squash = Math.max(this.squash, 0.25);
    if (this.fuse <= 0) this._fire();
  }
  _fire() {
    const S = this.S, D = this.D, P = S.player, a = this.yaw, fx = Math.sin(a), fz = Math.cos(a), half = (D.half * Math.PI) / 180, held = this.held; this._quiet(); this.empty = true; this.n = 0; this._show(); let n = 0;
    S.audio.play('rl_boom'); S.engine.shake(1); S.hitStop(0.09); this._muzzle(); const at = _p.clone(); S.fx.emit('confetti', at, 90, { speed: 4, up: 4, spread: 0.4, vel: [fx * 9, 1, fz * 9] }); S.fx.emit('smoke', at, 12, { speed: 1.6, up: 1, size: 0.6, vel: [fx * 4, 0, fz * 4] }); S.fx.emit('spark', at, 24, { speed: 3, up: 3, vel: [fx * 7, 0, fz * 7] });
    const hit = (x, z, r = 0) => { const dx = x - this.p.x, dz = z - this.p.z, d = Math.hypot(dx, dz); return d < D.range + r && (d < 1.6 ? dx * fx + dz * fz > 0 : Math.abs(wrapAngle(Math.atan2(dx, dz) - a)) < half + (r + 0.35) / d); };
    for (const g of S.guards.list) if (g.state !== 'gone' && hit(g.x, g.z) && S.grid.los(this.p.x, this.p.z, g.x, g.z, 0.02, { h: 1.2 }) && S.guards.down(g, D.stun, 'cannon', fx * 8, fz * 8, 5.5)) { n++; S.fx.emit('star', _p.set(g.x, 1.5, g.z), 10, { speed: 3, up: 3 }); }
    let glass = 0; for (const c of S.level.cases) if (!c.done && hit(c.x, c.z, 0.5)) glass += S.crack.smashNear(c.x, c.z, 0.3, { how: 'cannon' }) || 0;
    this.sayT = 0; this.say(D.sec, L('轰！！', 'BOOM!'), 'blast', at); if (n) S.floatP(n > 1 ? L(`一炮放倒 ${n} 个！`, `${n} down in one shot!`) : L('正中！', 'Bullseye!'), 'gold', 1.5); S.bus.emit('relic:temper', { id: this.rid, boom: true, n, glass, saved: n > 0 });
    const q = P.pos, back = (q.x - this.p.x) * -fx + (q.z - this.p.z) * -fz; if (held || (Math.hypot(q.x - this.p.x, q.z - this.p.z) < 1.8 && back > 0)) { if (held) S.heavy.letGo(); this.kick = KICK; this.kx = -fx * (D.kick / KICK); this.kz = -fz * (D.kick / KICK); P.scared = 0.6; } this.p.vx = -fx * 2.4; this.p.vz = -fz * 2.4;
  }
  /** 后坐力：人往后滑一米半，撞墙就停 */
  _shove(dt) { const S = this.S, P = S.player, k = Math.min(dt, this.kick); this.kick -= dt; P.pos.x += this.kx * k; P.pos.z += this.kz * k; S.grid.resolve(P.pos, P.r); }
  _quiet() { this.fuse = 0; if (this.fan) this.fan.mesh.visible = false; this.S.audio.loop('rl_fuse', 0); }
  /** 上了车顶：引信掐掉 */
  settle() { this._quiet(); this.lamps.forEach((m) => { m.visible = false; }); }
}
/** 亮起来的红灯：一只玻璃帽加一圈光。初稿，尺寸和灯座对齐 */
export const lampGeo = () => cachedGeo('rl_lamp', (k) => { k.add(cyl(0.036, 0.03, 0.028, 12, 0.006), '#ff3a1c', [0.5, 0, 2.4], { ao: 0 }); k.add(torus(0.052, 0.012, 5, 14), '#ff6a3a', [0.5, 0, 1.6], { rx: Math.PI / 2, ao: 0 }); });
