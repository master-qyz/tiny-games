// 大活那一件绑在车顶上，一路看得见：金币像轮子一样立着转，铃铛一颠一晃，左眼盯着最近的警车，胡须颤，右爪朝后招手，铜牌当车顶板。
// 纯好看，不改任何驾驶数值。东西归这里建、归这里放；绑带、跟着车身弹是 van.roofLoad 管的
import * as THREE from 'three';
import { catPart, goldCat, PART_FORM } from '../../../art/goldcat.js';
import { clamp, damp } from '../../../core/util.js';

export default class OnRoof {
  static order = 240;
  constructor(E) { this.E = E; this.k = 0; this.bump = 0; this.x = 0; }
  build() {
    const E = this.E, id = E.run.plan.big, whole = id === 'fakecat', R = whole ? { y: 0 } : PART_FORM[id]?.roof; if (!R || !E.run.bigHome) return; this.which = id; const p = (this.part = whole ? goldCat({ k: 0.35 }) : catPart(id)), /* 整只的那晚：和仓里绑上去时一样，缩到一半大 */ box = (this.box = new THREE.Group()); // 没装上车的（空着手开走）车顶就是空的
    box.name = 'onroof'; if (whole) p.root.scale.setScalar(0.5); p.root.position.y = R.y; p.root.rotation.set(R.rx || 0, R.ry || 0, R.rz || 0, 'YXZ'); box.add(p.root); E.van.model.roofLoad(box);
  }
  /** 颠一下：落地、挨撞 */
  _jolt(v) { this.bump = Math.max(this.bump, v); if (this.which === 'bell' && v > 0.5) this.E.audio.play('roofbell', { vol: clamp(v, 0.3, 1) }); }
  land(air) { if (this.part) this._jolt(clamp(air, 0.4, 1.2)); }
  hurt(dmg, H) { if (this.part && H.what !== 'scrape') this._jolt(0.7); return dmg; }
  update(dt) {
    const p = this.part, E = this.E, v = E.van; if (!p) return; this.k += dt; this.bump = damp(this.bump, 0, 3.2, dt); const t = this.k, go = clamp(v.v / 40, 0, 1.4), sway = Math.sin(t * 9) * (0.05 * go + this.bump * 0.5);
    if (this.which === 'coin') p.mesh.rotation.z -= dt * (1.4 + go * 5 + this.bump * 8);
    else if (this.which === 'bell') { p.root.rotation.z = sway * 0.35; p.tongue(-sway * 1.8, Math.cos(t * 7) * 0.12 * go); }
    else if (this.which === 'eye') { const g = this._cop(); this.x = damp(this.x, g ? clamp(Math.atan2(g.x - v.x, Math.max(2, v.s - g.s)) * -1, -0.6, 0.6) : Math.sin(t * 0.7) * 0.3, 6, dt); p.look(this.x, 0.12); p.blink(t % 3.4 < 0.12 || this.bump > 0.6); }
    else if (this.which === 'whisker') { p.bow(0.1 + go * 0.12); p.tip(sway * 1.6); }
    else if (this.which === 'paw') p.curl(0.5 + Math.sin(t * 3.2) * 0.5);
  }
  /** 离得最近的那辆警车 */
  _cop() { const v = this.E.van; let b = null, bd = 60; for (const c of this.E.police?.list || []) { const d = Math.abs(v.s - c.s); if (d < bd && c.mode !== 'wreck' && c.mode !== 'parked') { bd = d; b = c; } } return b; }
  /** 冲线那一下转得最欢 */
  win() { this.bump = 1.2; }
  dispose() { this.part?.dispose(); }
}
