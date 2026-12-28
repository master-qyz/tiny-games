// 钢琴（大树广场）：推着走，轮子最好，全场最快。可是撞上墙、撞上家具就“咚”一声一大串和弦，慢慢推不出声。
// 直路上谁都追不上；真有人挡在前头，撞上去躺三秒半，还带一声高音。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp } from '../../../core/util.js';
import { relicPartC, PART_AT_C, SHAPE_C } from '../../../art/relicsC.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), KEYS = ['keyA', 'keyB', 'keyC'], DOWN = 0.13, TIP = 1.2, HARD = 1.9, GAP = 0.5; // 琴键按下去多少弧度；推起来几秒以后教那一句；引擎从多快起才来问撞墙；两声和弦最少隔几秒

export default class Piano extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_C.piano; this.sound = ['rl_plink', 3.2]; this.n = 0; this.hits = 0; this.px = this.pz = 0; this.pressT = 0; }
  dress() { this.mesh.geometry = relicPartC('piano', 'body'); this.keys = KEYS.map((k) => { const m = this.part(relicPartC('piano', k)); m.position.set(...PART_AT_C.piano[k]); m.castShadow = false; return { m, t: 0 }; }); }
  worn(on) { if (!on) return; this.px = this.p?.vx || 0; this.pz = this.p?.vz || 0; if (!this.S.state.d.seen['rl.piano']) this.tipT = TIP; }
  tick(dt, held, sp) {
    const S = this.S, p = this.p; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.piano'] = S.run.no || 1; S.floatP(L('它跑得最快，别撞墙！', "Fastest of the lot. Don't hit walls!"), 'info', 1.3); }
    for (const k of this.keys) { k.t = Math.max(0, k.t - dt); k.m.rotation.x = damp(k.m.rotation.x, k.t > 0 ? DOWN : 0, 22, dt); } this.chip?.set(this.n ? L(`撞飞 ${this.n}`, `Bowled ${this.n}`) : '');
    if (sp > 0.8 && (this.pressT -= dt) <= 0) { this.pressT = 0.24; this.keys[(this.hits + Math.floor(S.t * 4)) % 3].t = 0.14; } // 推着走，琴键自己一颠一颠
    if (this.moved && !this.calm) { const dv = Math.hypot(p.vx - this.px, p.vz - this.pz) / 1.3; if (dv > this.D.bump && dv < HARD + 0.2 && !(p.bumpT > S.t)) { p.bumpT = S.t + GAP; this.bump(dv); } } this.px = p.vx; this.pz = p.vz; // 引擎只在撞得更狠时才来问，差的这一小截自己量：一帧里速度被墙吃掉这么多就算撞上了
  }
  /** 撞上了：一串和弦 */
  bump(v) {
    const S = this.S, p = this.p; if (this.calm) return true; this.hits++; p.tilt = 0.06 * (this.hits & 1 ? 1 : -1); this.squash = 1; for (const k of this.keys) k.t = 0.3; S.audio.play('rl_chord', { vol: clamp(0.65 + v * 0.1, 0.7, 1) }); S.engine.shake(clamp(v * 0.1, 0.2, 0.5));
    S.fx.emit('dust', _p.set(p.x, 0.2, p.z), 8, { speed: 2 }); S.fx.emit('star', _p.set(p.x, 1.5, p.z), 7, { speed: 2.2, up: 2.4, color: '#ffe9b0' }); this.say(this.D.sec, L('咚——！', 'DUNNN!')); return true;
  }
  /** 撞上保安：多躺一会儿，再弹一个高音 */
  ram() { const S = this.S; this.n++; this.keys[2].t = 0.4; S.audio.play('rl_ping'); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: true, ram: this.n }); return this.D.ram; }
  settle() { for (const k of this.keys) { k.t = 0; k.m.rotation.x = 0; } }
}
