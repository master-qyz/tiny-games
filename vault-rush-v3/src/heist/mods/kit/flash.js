// 随身闪光弹独立听键，不走其他道具的拦截。扔出去才记一次，追逐和教学都听原来的事件。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { flashbang } from '../../../art/props.js';

const K = KIT.flash, _a = new THREE.Vector3();

export default class Flash {
  static order = 1200;
  constructor(S) { this.S = S; this.air = null; }
  build() { if (this.S.haz.flashes == null) return; const o = (this.o = flashbang()); for (const m of o.children) m.castShadow = false; /* 飞三分之一秒，不投影，省一个着色器 */ o.visible = false; this.S.scene.add(o); this.S.warm.push(o); }
  toss() {
    const S = this.S, P = S.player, H = S.haz; if (this.air || P.grab || !(H.flashes > 0)) {
      S.floatP(P.grab ? L('先挣脱保安！','Wriggle free first!') : this.air ? L('上一颗还在飞','Flashbang in flight') : L('闪光弹用完了','Out of flashbangs'),'info'); return;
    }
    H.flashes--; P.act('throw', 0.25); S.audio.play('throw', { rate: 1.3 }); this.o.visible = true; this.air = { t: 0, x: P.pos.x + Math.sin(P.yaw) * 0.8, z: P.pos.z + Math.cos(P.yaw) * 0.8 }; S.bus.emit('tool','flash');
  }
  update(dt) {
    if (this.S.phase === 'play' && this.S.input.btn('flash').pressed) this.toss();
    const a = this.air; if (!a) return; const S = this.S, k = Math.min(1, (a.t += dt) / K.fly); this.o.position.set(a.x, 1 - k * 0.9 + Math.sin(k * Math.PI) * 0.6, a.z); this.o.rotation.x += dt * 16; if (k < 1) return;
    this.air = null; this.o.visible = false; _a.set(a.x, 0.6, a.z); S.audio.play('flash'); S.hud.white(); S.engine.shake(0.55); S.hitStop(0.08); S.fx.emit('spark', _a, 40, { speed: 8, up: 4 }); S.fx.emit('smoke', _a, 10, { size: 0.7, speed: 3 });
    const n = S.guards.stunArea(a.x, a.z, K.r, K.stun, 'flash'); for (const c of S.haz.cams) if (Math.hypot(c.x - a.x, c.z - a.z) < K.r + K.camExtra) c.blind = K.cams; if (n) S.floatP(L(`震晕 ${n} 人`, `Stunned ${n}`), 'good', 1.1);
  }
}
