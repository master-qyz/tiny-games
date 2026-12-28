// 理发转椅（阿强理发）：推着走。没人坐它自己会转，车头左右飘，跑起来飘得更厉害；蹭到墙是软皮子，不响。
// 有人从后头扑你，椅子猛转一圈把他甩出去，晕两秒半；转完得缓五秒才能再甩。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp } from '../../../core/util.js';
import { relicPart, PART_AT, SHAPE_B } from '../../../art/relicsB.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), PI2 = Math.PI * 2, FLING = 7.5, LIFT = 4, TIP = 1.2; // 把人甩多快、多高；推起来几秒以后教那一句（先让“绑在车顶带回家”那条说完）
const SPIN = { idle: 0.5, push: 1.5, poof: 9, whirl: 34 }; // 椅面每秒转几弧度：闲着；推着走每快一米加这么多；蹭墙那一下；甩人那一下

export default class Chair extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_B.chair; this.sound = ['rl_spin', 3]; this.w = SPIN.idle; this.dir = 1; this.cd = 0; this.swayT = 0; this.amp = 0; this.n = 0; }
  /** 底座不动，椅面单独一块转 */
  dress() { this.mesh.geometry = relicPart('chair', 'body'); const m = (this.seat = this.part(relicPart('chair', 'seat'))); m.position.set(...PART_AT.chair.seat); }
  /**
   * 推起来：把方向键包一层。转向由引擎按“你要去的方向”慢慢拧，所以要飘就得先把那个方向左右摆，
   * 直接去拧车头会被当场拧回去。人反着打一点方向就能走直
   */
  worn(on) {
    const h = this.S.player.held; if (!on || !h?.drive || h.sways) return; h.sways = true; this.swayT = 0; this.amp = 0; const go = h.drive;
    h.drive = (dt, mx, mz, run) => {
      const mag = Math.hypot(mx, mz), v = Math.hypot(this.p.vx, this.p.vz), D = this.D; this.amp = damp(this.amp, mag > 0.15 && !this.calm ? (((run ? D.swayRun : D.sway) * Math.PI) / 180) * clamp(v / 1.6, 0, 1) : 0, 3, dt); this.swayT += dt;
      const a = this.amp * Math.sin((this.swayT / D.period) * PI2), c = Math.cos(a), s = Math.sin(a); return go(dt, mx * c + mz * s, mz * c - mx * s, run);
    };
    if (!this.S.state.d.seen['rl.chair']) this.tipT = TIP;
  }
  /** 蹭墙：噗的一下弹开，反着转。真 = 归我，不按撞车罚 */
  bump(v) { const S = this.S, p = this.p; this.dir = -this.dir; this.w = this.dir * Math.max(SPIN.poof, v * 3); p.tilt = 0.07 * this.dir; this.squash = 1; S.audio.play('rl_poof', { vol: clamp(v / 3.5, 0.5, 1) }); S.fx.emit('dust', _p.set(p.x, 0.3, p.z), 5, { speed: 1.6 }); return true; }
  tick(dt, held, sp) {
    const S = this.S; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.chair'] = S.run.no || 1; S.floatP(L('它自己会转，慢点推更稳', 'It spins on its own. Go slow!'), 'info', 1.3); }
    this.w = damp(this.w, this.dir * (SPIN.idle + (held ? sp * SPIN.push : 0)), 1.6, dt); this.seat.rotation.y = (this.seat.rotation.y + this.w * dt) % PI2;
    const was = this.cd; if (was > 0) { this.cd -= dt; if (this.cd <= 0) this.chip?.kick('pop'); }
    this.chip?.set(!this.moved ? '' : this.cd > 0 ? L(`缓 ${Math.ceil(this.cd)}`, `Wait ${Math.ceil(this.cd)}`) : L('能甩人', 'Ready'));
  }
  /** 有人扑上来：转一圈把他甩出去 */
  hit(g) {
    if (this.cd > 0) return false; const S = this.S, P = S.player, dx = g.x - P.pos.x, dz = g.z - P.pos.z, l = Math.hypot(dx, dz) || 1, side = (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) < 0 ? -1 : 1; this.cd = this.D.cd; this.dir = side; this.w = side * SPIN.whirl; this.n++; this.squash = 1;
    const tx = (dz / l) * side * 0.5, tz = (-dx / l) * side * 0.5; // 不是直着推开，是顺着转的方向斜甩出去
    S.guards.down(g, this.D.stun, 'chair', (dx / l + tx) * FLING, (dz / l + tz) * FLING, LIFT); P.inv = Math.max(P.inv, 1);
    S.audio.play('rl_whirl'); S.engine.shake(0.5); S.hitStop(0.1); S.fx.emit('star', _p.set(g.x, 1.5, g.z), 14, { speed: 3.4, up: 3 }); S.fx.emit('dust', _p.set(this.x, 0.3, this.z), 14, { speed: 3.6 });
    S.ui.floatAt(this._over(), S.camera, L('转飞了！', 'Spun out!'), 'gold', 1.7); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: true }); return true;
  }
  /** 上了车顶：摆正，别再转 */
  settle() { this.seat.rotation.y = 0; this.w = 0; }
}
