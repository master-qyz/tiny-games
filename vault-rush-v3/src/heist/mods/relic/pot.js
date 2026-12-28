// 大铜锅（王婶的面馆）：抱起来就倒扣在头上。一跑就咣当咣当响，走路不响；睡着的人离得近会被吵醒。
// 被扑中时替你挨一下，“咣——！”，保安自己震晕两秒，一晚一次，锅上多一个坑。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { B } from '../../../art/characterKit.js';
import { relicGeo } from '../../../art/relics.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), WEAR = [0, 1.02, -0.02], WAKE = 3; // 扣在头上时锅底离脖子多高；多近会把人吵醒

/** 磕出来的那个坑：正面偏一边，凹进去一块 */
function dented(g) {
  const q = g.clone(), P = q.attributes.position, c = [0.2, 0.33, 0.35], R = 0.2; q.userData = {};
  for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i); const k = Math.max(0, 1 - Math.hypot(_p.x - c[0], _p.y - c[1], _p.z - c[2]) / R), d = k * k * (3 - 2 * k) * 0.11, l = Math.hypot(_p.x, _p.z) || 1; if (d) P.setXYZ(i, _p.x - (_p.x / l) * d, _p.y, _p.z - (_p.z / l) * d); }
  q.computeVertexNormals(); return q;
}

export default class Pot extends Relic {
  constructor(S) { super(S); this.sound = ['rl_simmer', 2.6]; this.left = this.D.shields; this.beat = 0; this.wob = 0; }
  dress() { this.bent = this.part(dented(relicGeo('pot'))); this.bent.visible = false; this.S.warm.push(this.bent); }
  /** 扣到头上 / 摘下来 */
  worn(on) {
    const b = this.body; if (on === this.hat) return; this.hat = on; const h = this.S.player.held; b.rotation.set(0, 0, 0);
    if (on) { this.S.player.ch.mesh.skeleton.bones[B.head].add(b); b.position.set(...WEAR); b.rotation.x = Math.PI; if (h?.item === this.item) h.pose = 'none'; this.S.audio.play('rl_pot_on'); } else { this.box.add(b); b.position.set(0, 0, 0); }
  }
  tick(dt, held) {
    this.wob = Math.max(0, this.wob - dt * 3); if (!held) return; const S = this.S, P = S.player; if (this.hat) { this.body.rotation.z = Math.sin(S.t * (P.running ? 23 : 9)) * (P.running ? 0.09 : 0.025 * Math.min(1, P.speed)) + Math.sin(S.t * 34) * 0.16 * this.wob; this.body.position.y = WEAR[1] + (P.running ? Math.abs(Math.sin(S.t * 11.5)) * 0.05 : 0); }
    if (!P.running || P.speed < 2) { this.beat = 0; return; } if ((this.beat += dt) < this.D.every) return; this.beat -= this.D.every;
    S.audio.play('rl_clang'); this.squash = 0.6; this.say(this.D.sec, L('咣当', 'Clang')); this._guards(WAKE, (g) => S.guards.wake(g));
  }
  /** 替你挨一下 */
  hit(g) {
    if (this.left <= 0) return false; this.left--; const S = this.S, P = S.player, dx = g.x - P.pos.x, dz = g.z - P.pos.z, l = Math.hypot(dx, dz) || 1; this.wob = 1; this.mesh.visible = false; this.bent.visible = true;
    S.guards.down(g, this.D.stun, 'pot', (dx / l) * 4.5, (dz / l) * 4.5, 2.6); P.inv = Math.max(P.inv, 1.2); S.audio.play('rl_gong'); S.engine.shake(0.5); S.hitStop(0.12); S.fx.emit('spark', _p.set(P.pos.x + (dx / l) * 0.4, 1.7, P.pos.z + (dz / l) * 0.4), 22, { speed: 4.5, up: 3 }); S.fx.emit('star', _p.set(g.x, 1.6, g.z), 10, { speed: 2.4, up: 2.6 });
    S.floatP(L('咣——！', 'CLAAANG!'), 'gold', 1.7); this.chip?.set(L('磕瘪了', 'Dented')); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: true }); return true;
  }
}
