// 闪光弹：没带要按键的道具时，道具键上就是它。一趟一颗：6 米内的保安躺 4 秒，摄像头瞎 5 秒。剩几颗记在 S.haz.flashes 上，按钮角标读它。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { flashbang } from '../../../art/props.js';

const K = KIT.flash, FLY = 0.32, _a = new THREE.Vector3();

export default class Flash {
  static order = 1200; // 最后问：别的道具都不要这个键才轮到它
  constructor(S) { this.S = S; this.air = null; }
  build() { const o = (this.o = flashbang()); for (const m of o.children) m.castShadow = false; /* 飞三分之一秒，不投影，省一个着色器 */ o.visible = false; this.S.scene.add(o); this.S.warm.push(o); }
  tool() {
    const S = this.S, P = S.player, H = S.haz; if (S.run.kit.tool !== 'flash') return false; if (this.air || P.grab) return false; if (H.flashes <= 0) { S.audio.play('deny'); return false; } // 没用成就不算用过
    H.flashes--; P.act('throw', 0.25); S.audio.play('throw', { rate: 1.3 }); this.o.visible = true; this.air = { t: 0, x: P.pos.x + Math.sin(P.yaw) * 0.8, z: P.pos.z + Math.cos(P.yaw) * 0.8 }; return true;
  }
  update(dt) {
    const a = this.air; if (!a) return; const S = this.S, k = Math.min(1, (a.t += dt) / FLY); this.o.position.set(a.x, 1 - k * 0.9 + Math.sin(k * Math.PI) * 0.6, a.z); this.o.rotation.x += dt * 16; if (k < 1) return;
    this.air = null; this.o.visible = false; _a.set(a.x, 0.6, a.z); S.audio.play('flash'); S.hud.white(); S.engine.shake(0.55); S.hitStop(0.08); S.fx.emit('spark', _a, 40, { speed: 8, up: 4 }); S.fx.emit('smoke', _a, 10, { size: 0.7, speed: 3 });
    const n = S.guards.stunArea(a.x, a.z, K.r, K.stun, 'flash'); for (const c of S.haz.cams) if (Math.hypot(c.x - a.x, c.z - a.z) < K.r + 2) c.blind = K.cams; if (n) S.floatP(L(`震晕 ${n} 人`, `Stunned ${n}`), 'good', 1.1);
  }
  label(k) { return k === 'tool' && this.S.run.kit.tool === 'flash' ? { n: this.S.haz.flashes, busy: this.S.haz.flashes <= 0 } : null; }
}
