// 万能地牛：场上的提款机、整只小保险柜、钢琴都登记成能推的大件（走 heavy.js 那一套）；推什么都快三成（game/kit.js 里改数）。
// 保险柜旁点按还是撬锁，按抛键是整只推走，推走就不能再撬，连柜子一起卖，比里面那件多两成半。
// 抱着镇店货时按动作键支开推车搁上去：走得快，不能冲，跳不了侧窗；正面撞人撞得开，别的方向被扑，货替你挡一下。再按一下抱回怀里。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { CHASE, KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { LOOT } from '../../../data/loot.js';
import { wrapAngle } from '../../../core/util.js';
import { lootMesh } from '../../../art/loot.js';
import { powerJack } from '../../../art/kitWorld.js';

const K = KIT.jack, _v = new THREE.Vector3(), FRONT = (K.front * Math.PI) / 180;
const SELF = 1.75, HOME = 3.6, AHEAD = 1.8, TURN = [0, 0.4, -0.4, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]; // AHEAD：推车支在身前多远；TURN：眼前没地方就转着找；SELF：跟着人走的目标算在多远，正好让着真够得着的东西、压过“手里占着”的灰提示；HOME：离车尾这么近就不提了，那里要扑车

export default class Jack {
  static order = 430;
  constructor(S) { this.S = S; this.safes = []; this.seatT = 0; this.tipT = 0; this.tight = 0; this.shield = true; this.first = true; this.n = { atm: 0, safe: 0, piano: 0, seats: 0, rams: 0 }; }
  build() {
    const S = this.S, H = S.heavy, G = S.grid; S.scene.remove(H.jack); H.jack = powerJack(); H.jack.visible = false; S.scene.add(H.jack); S.warm.push(H.jack);
    this.park = powerJack(); this.park.position.set(G.van.x - 1.75, 0, G.van.rear - 0.7); this.park.rotation.y = Math.PI; S.scene.add(this.park);
    this.movers(['atm', 'piano']); this._target();
  }
  /** 只有地牛和整柜下锅用，合带时只登记一次。 */
  movers(types) {
    const S = this.S, V = S.level;
    for (const type of types) for (const [i, q] of (V.slots[type] || []).entries()) { if (q.solid) q.solid.on = false; this._add(type, q, { mesh: lootMesh(type, { skin: S.run.skin, seed: i }), src: V._src(type, q.x, q.z) }); }
    for (const q of V.safes || []) { const list = q.boxes.filter((b) => !b.done); if (!list.length) continue; if (q.solid) q.solid.on = false; const p = this._add('safe', q, { mesh: q.o, base: Math.round(list.reduce((a, b) => a + S.take.unit(b.type), 0) * K.boxK), src: { ...list[0].src, kind: 'safe' } }); p.boxes = list; this.safes.push(p); for (const b of q.boxes) { b.big = true; b.door.mesh.userData.par = new THREE.Object3D(); } } // 柜子自己在场景里，翻开房间时别顺着它往上找到整个场景
    S.refreshPaths();
  }
  _add(type, q, o) { const p = this.S.heavy.add({ type, x: q.x, z: q.z, yaw: q.yaw, r: K[type], slots: LOOT[type].slots, ...(type === 'atm' && { base: Math.round(this.S.take.unit(type) * K.atmK) }), ...o, onGrab: (e) => this._grab(e) }); p.home = true; p.t.pri = K.pri; return p; }
  /** 柜门平时由实例化那一份画，柜子一动就只留柜子自己身上那扇 */
  _door(m) { const l = []; m.traverse((o) => { if (o.visible) l.push(o); }); for (const o of l) o.visible = false; this.S.level.doorBatch.refresh(m); for (const o of l) o.visible = true; }
  /** 头一回推动 */
  _grab(p) {
    if (!p.home) return; const S = this.S; p.home = false; this.n[p.type]++; for (const b of p.boxes || []) { b.claim = 'jack'; this._door(b.door.mesh); } S.refreshPaths(); S.audio.play('hammerup', { vol: 0.5 }); S.fx.emit('spark', _v.set(p.x, 0.3, p.z), 10, { speed: 2.5, up: 2 }); S.engine.shake(0.15);
    if (this.first) { this.first = false; S.floatP(p.type === 'atm' ? L('连机器一起搬', 'Taking the whole machine') : p.type === 'safe' ? L('整只推走，回去慢慢开', 'Whole thing. Open it at home.') : L('慢点，别碰坏琴键', 'Easy. Mind the keys.'), 'gold', 1.1); }
  }
  /** 保险柜：没开的时候“推”让位给“撬”，推走挂在抛键上；开过的是空壳，不推 */
  prompt(t) {
    if (t.kind === 'letgo' && this.cart && this._tail()) { t.rd = 0; return; } // 推到车尾了：动作键让给“扑上车”，不是抱起来
    if (t.kind === 'heavy' && t.p.boxes && t.p.home) { t.rd = 0; return; }
    if (t.kind !== 'box' || !t.b.safe || t.rd !== 1) return; const p = this.safes.find((q) => q.home && q.boxes.includes(t.b)); if (p && !p.boxes.some((b) => b.done)) t.alt = p.alt ||= { key: 'throw', verb: L('整只推走', 'Take the whole safe'), touch: BTN.jack, ic: 'push', ready: () => p.home && !this.S.player.held && !p.boxes.some((b) => b.done || b.claim), done: () => this.S.heavy.grab(p) };
  }

  // ---------------------------------------------------------------- 镇店货上推车
  get cart() { const h = this.S.player.held; return h?.kind === 'cart' ? h : null; }
  /** 铃响以后推到了车尾、够得着扑车 */
  _tail() { const S = this.S, V = S.van.at, P = S.player.pos, dz = P.z - V.rear; return S.alarm && dz > -0.2 && Math.hypot(Math.max(0, Math.abs(P.x - V.x) - 0.9), Math.max(0, dz)) <= CHASE.leap.r; }
  /** 抱着镇店货、身边没别的事时，跟着人走的一个目标 */
  _target() {
    const S = this.S, P = S.player; S.interact.add({
      get x() { return P.pos.x; }, get z() { return P.pos.z; }, y: 2.2, r: 9, kind: 'cartup', mode: 'tap', ic: 'push', touch: BTN.jackLoad, near: () => SELF,
      ready: (t) => { const h = P.held; if (h?.kind !== 'art' || h.item.type !== 'trophy' || h.lift || this.seatT > 0 || S.van.at.rear + HOME > P.pos.z) return 0; if ((this.yaw = this._open()) === null) { t.verb = L('这里转不开', 'No room here'); t.sub = L('找块宽点的地方支推车', 'Unfold the cart somewhere wider'); t.val = 0; t.quiet = true; return 2; } t.verb = L('支开推车，搁上去', 'Unfold the cart'); t.sub = L('推着跑得快，跳不了窗', 'Faster, but no windows'); t.val = 0; t.quiet = S.t - this.tipT > 4; return 1; },
      down: () => this._unfold(),
    });
  }
  /** 推车支在身前要一块空地：先看眼前，再往两边转。都没有 = null */
  _open() { const S = this.S, P = S.player, x = P.pos.x, z = P.pos.z; for (const d of TURN) { const a = P.yaw + d; if (S.grid.los(x, z, x + Math.sin(a) * AHEAD, z + Math.cos(a) * AHEAD, 0.68)) return a; } return null; }
  _unfold() { const S = this.S, P = S.player; this.seatT = K.seat; P.busy = this.busy = { lock: true, stay: true, yaw: this.yaw, action: 'grab' }; P.vx *= 0.3; P.vz *= 0.3; S.audio.play('flip'); }
  _seat() {
    const S = this.S, P = S.player, h = P.held; if (P.busy === this.busy) P.busy = null; if (h?.kind !== 'art' || h.item.type !== 'trophy' || P.grab) return; P.yaw = this.yaw;
    S.heavy.seat({ item: h.item, mesh: h.mesh, v: K.v }); const q = P.held; q.drive = (dt, mx, mz) => S.heavy.drive(dt, mx, mz, false); /* 不能用体力冲 */ this.n.seats++; S.api.route?.wide?.(true); S.audio.play('land', { vol: 0.5 }); this.wide = true;
  }
  /** 推着镇店货被扑：正面撞开；别的方向货替你挡一下，一晚一次（和抱着时共用） */
  caught(g) {
    const S = this.S, P = S.player, h = this.cart; if (!h || g.kind === 'dog') return false; const dx = g.x - P.pos.x, dz = g.z - P.pos.z, d = Math.hypot(dx, dz) || 1, front = Math.abs(wrapAngle(Math.atan2(dx, dz) - h.yaw)) < FRONT;
    if (front && Math.abs(h.v) >= K.hit) { S.guards.down(g, K.stun * S.mult.get('ram'), 'ram', (dx / d) * 6 + P.vx, (dz / d) * 6 + P.vz, 4); S.audio.play('bump'); S.engine.shake(0.35); this.n.rams++; return true; }
    if (!this.shield || !S.api.chase?.shieldLeft) return false; const T = CHASE.shield; this.shield = false; h.item.q = Math.max(0.3, h.item.q - T.cut); P.inv = Math.max(P.inv, T.inv); S.guards.down(g, T.stun, 'free', (dx / d) * 5, (dz / d) * 5, 2.4); S.hitStop(0.1); S.hud.flash();
    const n = Math.round(T.cut * 100); S.floatP(L(`货替你挡了一下 -${n}%`, `Your loot took the hit -${n}%`), 'gold', 1.15); return true;
  }

  // ---------------------------------------------------------------- 每帧
  /** 窄门：比推着的东西还窄的那扇 */
  _narrow(p) { for (const r of this.S.areas?.rooms || []) for (const d of r.doors) { const w = Math.max(d.x1 - d.x0, d.z1 - d.z0) - 0.36; if (w < p.r * 2 && Math.hypot(d.x - p.x, d.z - p.z) < p.r + 0.9) return true; } return false; }
  update(dt) {
    const S = this.S, P = S.player, h = P.held, H = S.heavy, J = H.jack, on = !!h?.p, U = J.userData;
    if (this.seatT > 0) { if (P.grab) { this.seatT = 0; P.busy = null; } else if ((this.seatT -= dt) <= 0) this._seat(); }
    if (h?.kind === 'art' && h.item.type === 'trophy') { if (this.was !== h) { this.was = h; this.tipT = S.t; } } if (this.wide && !this.cart) { this.wide = false; S.api.route?.wide?.(false); }
    this.park.visible = !on; const v = on ? Math.abs(h.v) : 0; S.audio.loop('jackmotor', on ? 0.25 + Math.min(0.45, v * 0.1) : 0, { rate: 0.75 + v * 0.12 }); if (!on) return;
    U.fork.position.y = h.p.liftT * 0.1; U.handle.rotation.x = -0.2 - h.p.liftT * 0.32; U.wheels.rotation.x += (h.v * dt) / (U.wheelR || 0.13); U.lamp.visible = v < 0.4 || Math.sin(S.t * 22) > -0.3; // 跑起来电池灯闪
    this.tight -= dt; const m = Math.hypot(S.input.move.x, S.input.move.y); if (m > 0.4 && v < 0.6 && h.p.liftT > 0.9 && this.tight <= 0 && this._narrow(h.p)) { this.tight = 3; S.audio.play('deny'); S.ui.floatAt(_v.set(h.p.x, 2.4, h.p.z), S.camera, L('太窄了', 'Too narrow'), 'bad', 1); }
  }
  leave() { this.S.audio.loop('jackmotor', 0); }
  dispose() { this.S.audio.loop('jackmotor', 0); }
}
