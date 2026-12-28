// 双头绞盘：同时拖两尊金像（heavy.lines = 2），两条缆绳各算各的。车尾换成并排两只黄轮毂卷筒。
// 代价：保安会割。离得不远、你又不在跟前的那个走到缆绳边蹲下，1.2 秒割断：金像停在原地，钩子弹回车尾，要重新挂。一条缆只有一个人在割；割的时候他不追你，放倒他就打断。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { moveAgent } from '../../guards.js';
import { twinDrums } from '../../../art/kitWorld.js';
import { h } from '../../../core/util.js';
import { icon } from '../../../ui/icons.js';
import './kit2.css';

const K = KIT.twin, _v = new THREE.Vector3(), _p = { x: 0, y: 0, z: 0 }, _q = { x: 0, z: 0 }, WALK = { action: 'none', lean: 0.1 }, CUT = { action: 'cut', lean: 0.7 }, SELF = 2.6, CAN = new Set(['chase', 'patrol']); // SELF：你离他这么近，他还是先抓你

export default class Twin {
  static order = 430;
  constructor(S) { this.S = S; this.on = new Map(); this.rest = new Map(); this.two = false; this.n = { two: 0, cut: 0 }; }
  build() {
    const S = this.S, H = S.heavy, v = S.grid.van; H.lines = K.lines; if (S.level.statues.length && !H.has) { S.run.stats.hasWinch = true; H.has = true; H.hook.visible = true; } // 带着它就有绞盘，不用再等车库装
    this.o = twinDrums(); this.o.position.set(v.x, 0.24, v.rear + 0.12); S.scene.add(this.o); H.drum.visible = false; H.drum = this.o.userData.drums[0];
  }
  /** 割的人头顶一圈倒数。k = 0 收起来 */
  _tag(g, e, k) {
    if (!e.el) { if (!k) return; e.el = h('div.kt-tag', icon('cutter')); this.S.hud.root.append(e.el); } if (!k) { e.el.remove(); e.el = null; return; }
    const S = this.S; S.engine.project(_v.set(g.x, 2.4, g.z), S.camera, _p); e.el.hidden = !(_p.z < 1); e.el.style.transform = `translate(${_p.x.toFixed(1)}px,${_p.y.toFixed(1)}px)`; const n = Math.round(k * 40) / 40; if (n !== e.k) { e.k = n; e.el.style.setProperty('--k', n); }
  }
  /** 一条缆绳上离 (x, z) 最近的点 → 距离，点写进 _q。车尾装货口那两米不算：那里人挤人 */
  _near(d, x, z) {
    let b = 1e9, a = d.s; for (const p of d.path) { const dx = p.x - a.x, dz = p.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), qx = a.x + dx * t, qz = a.z + dz * t, l = Math.hypot(qx - x, qz - z); if (l < b && Math.hypot(qx - this.S.van.at.x, qz - this.S.van.at.rear) > 2) { b = l; _q.x = qx; _q.z = qz; } a = p; } return b;
  }
  _free(g) { const e = this.on.get(g); if (!e) return; this.on.delete(g); this._tag(g, e, 0); this.rest.set(g, this.S.t + K.again); }
  drive(g, dt, d) {
    const S = this.S, H = S.heavy; if (!H.drag.length || S.phase !== 'play') return null; let e = this.on.get(g);
    if (!e) {
      if (!CAN.has(g.state) || g.lure || g.leash || g.post || g.extra || g.kind === 'dog' || d < SELF || (this.rest.get(g) ?? 0) > S.t) return null; let b = null, bd = K.see;
      for (const q of H.drag) if (![...this.on.values()].some((o) => o.d === q)) { const l = this._near(q, g.x, g.z); if (l < bd) { bd = l; b = q; } } if (!b) return null; this._near(b, g.x, g.z); if (!S.grid.los(g.x, g.z, _q.x, _q.z, 0.3)) return null; this.on.set(g, (e = { d: b, t: 0, end: S.t + 6 })); if (g.fan) g.fan.mesh.visible = false;
    }
    if (!H.drag.includes(e.d) || S.t > e.end || (d < 1.3 && e.t <= 0 && !S.player.grab)) { this._free(g); return null; }
    const l = this._near(e.d, g.x, g.z); if (l > K.cutR) { e.t = 0; this._tag(g, e, 0); moveAgent(S, g, _q.x, _q.z, S.guards.base * g.speed * S.mult.get('guardSpeed'), dt); return WALK; }
    g.vx = g.vz = 0; g.yaw = Math.atan2(_q.x - g.x, _q.z - g.z); e.t += dt; if ((e.sp = (e.sp || 0) - dt) <= 0) { e.sp = 0.18; S.fx.emit('spark', _v.set(_q.x, 0.2, _q.z), 3, { speed: 1.6, up: 1.4 }); S.audio.play('cut', { vol: 0.25, rate: 1.4 }); }
    this._tag(g, e, Math.min(1, e.t / K.cutT + 0.01)); if (e.t >= K.cutT) this._cut(g, e.d); return CUT;
  }
  _cut(g, d) {
    const S = this.S; S.heavy.unhook(d); this.n.cut++; for (const q of [...this.on.keys()]) if (this.on.get(q).d === d) this._free(q); S.audio.play('cablecut'); S.engine.shake(0.3); S.fx.emit('spark', _v.set(_q.x, 0.4, _q.z), 18, { speed: 4, up: 3 });
    S.ui.floatAt(_v.set(d.s.x, 2.8, d.s.z), S.camera, L('缆绳被割断了', 'Cable cut!'), 'bad', 1.15); S.hud.alert?.('statue', L('缆绳断了，重新挂一次', 'Cable cut. Hook it up again.'));
  }
  guard(g, what) { if (what === 'down') this._free(g); }
  update(dt) {
    const S = this.S, H = S.heavy, D = this.o.userData.drums; for (const [g] of this.on) if (g.stun > 0 || g.pin > 0 || g.state === 'gone' || !S.guards.list.includes(g)) this._free(g);
    const n = H.drag.length; if (n === 2 && !this.two) { this.n.two++; S.floatP(L('双线作业', 'Two on the line'), 'gold', 1.15); } this.two = n === 2; if (H.drag[1] && H.drag[1].s.state !== 'jam') D[1].rotation.x -= H.drag[1].v * 4 * dt;
  }
}
