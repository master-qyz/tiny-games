// 老点唱机（夜总会）：推着走。每隔十八到二十四秒自己放一首歌：先“沙沙”一秒半，再唱六秒，九米内巡逻的走过来看。
// 沙沙响的那一秒半里拍它一下，“啪”，这次就不唱了。铃响以后让它唱：五米内的追兵忍不住扭两下，停两秒，每人每晚两次。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { damp } from '../../../core/util.js';
import { relicPartC, PART_AT_C, SHAPE_C } from '../../../art/relicsC.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), PI2 = Math.PI * 2, FIRST = 7, NEAR = 1.75, BEAT = 0.4; // 头一首歌：推起来几秒以后；离它多近够得着拍；一拍几秒
const SPIN = { hiss: 3, song: 7 }; // 唱片每秒转几弧度
const DEAF = new Set(['gone', 'sleep', 'nap', 'enter', 'stun', 'pin']);
const GROOVE = { action: 'grab', lean: 0 }; // 扭起来的姿势，几个人共用一份，跟着拍子走

export default class Jukebox extends Relic {
  /** st：wait 等下一首（t 还有几秒）· hiss 沙沙，能拍 · song 唱着 */
  constructor(S) { super(S); this.shape = SHAPE_C.jukebox; this.sound = ['rl_juke', 3.4]; this.st = 'wait'; this.t = FIRST; this.w = 0; this.danced = new WeakMap(); this.on5 = []; this.n = 0; this.songs = 0; this.slaps = 0; this.beatT = 0; }
  dress() { this.mesh.geometry = relicPartC('jukebox', 'body'); const m = (this.disc = this.part(relicPartC('jukebox', 'disc'))); m.position.set(...PART_AT_C.jukebox.disc); m.castShadow = false; }
  tick(dt) {
    const S = this.S; this.w = damp(this.w, SPIN[this.st] || 0, 4, dt); this.disc.rotation.z = (this.disc.rotation.z - this.w * dt) % PI2; if (!this.moved || this.calm) return; this._groove(dt); this.t -= dt;
    if (this.st === 'wait') { this.chip?.set(Math.max(1, Math.ceil(this.t))); if (this.t <= 0) this._hiss(); }
    else if (this.st === 'hiss') { this.squash = Math.max(this.squash, 0.18); if (this.t <= 0) this._sing(); }
    else {
      S.audio.loop('rl_song', 1); if ((this.beatT -= dt) <= 0) { this.beatT = BEAT; this.squash = Math.max(this.squash, 0.5); S.fx.emit('star', _p.set(this.x, 1.7, this.z), 2, { speed: 1.1, up: 2, color: this.songs & 1 ? '#ffd25a' : '#7fe0e8' }); }
      if (S.alarm) this._dance(); if (this.t <= 0) this._rest();
    }
  }
  /** 预告：沙沙。这会儿能拍 */
  _hiss() {
    const S = this.S; this.st = 'hiss'; this.t = this.D.hiss; S.audio.play('rl_static'); S.ui.floatAt(this._over(), S.camera, L('沙沙……', 'Kssh...'), 'info', 1.35); this.chip?.set(L('拍它！', 'Thump!')); this.chip?.kick('pop');
    if (!S.state.d.seen['rl.jukebox']) { S.state.d.seen['rl.jukebox'] = S.run.no || 1; S.floatP(L('要唱歌了，拍它一下！', "It's about to sing. Thump it!"), 'bad', 1.35); }
  }
  /** 开唱：响声两级，近处巡逻的过来看 */
  _sing() {
    const S = this.S, D = this.D; this.st = 'song'; this.t = D.song; this.songs++; this.beatT = 0; this.chip?.set(L('唱着呢', 'Singing')); S.audio.play('rl_drop'); this.sayT = 0; this.say(D.sec, L('点唱机唱起来了', 'The jukebox is singing'));
    if (!S.alarm) S.guards.lure({ x: this.x, z: this.z, sec: D.song, r: D.ear, filter: (g) => g.state === 'patrol' });
  }
  _rest() { const [a, b] = this.D.gap; this.st = 'wait'; this.t = a + (b - a) * this.S.rng(); this.S.audio.loop('rl_song', 0); }
  /** 五米内的追兵扭两秒。一首歌里一个人只扭一回，一晚最多两回 */
  _dance() {
    const S = this.S, D = this.D; for (const g of S.guards.list) {
      if (DEAF.has(g.state) || g.kind === 'dog' || g.stun > 0 || g.pin > 0 || g.y > 0 || Math.hypot(g.x - this.x, g.z - this.z) > D.danceR) continue; let q = this.danced.get(g); if (!q) this.danced.set(g, (q = { n: 0, song: 0 })); if (q.n >= D.danceMax || q.song === this.songs) continue;
      if (!S.guards.pin(g, D.dance, { pose: GROOVE, relic: this.rid })) continue; q.n++; q.song = this.songs; this.n++; this.on5.push({ g, t: D.dance, yaw: g.yaw }); S.audio.play('rl_groove'); S.fx.emit('star', _p.set(g.x, 1.9, g.z), 6, { speed: 1.6, up: 2.2, color: '#ff9ac0' });
      S.ui.floatAt(_p.set(g.x, 2.5, g.z), S.camera, L('……扭两下', 'Just one dance...'), 'gold', 1.4); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: true, dance: this.n });
    }
  }
  /** 扭着的人左一下右一下 */
  _groove(dt) {
    const a = this.S.t * (PI2 / (BEAT * 2)); GROOVE.lean = Math.sin(a * 2) * 0.16; for (let i = this.on5.length - 1; i >= 0; i--) { const q = this.on5[i]; if ((q.t -= dt) <= 0 || q.g.state !== 'pin') { this.on5.splice(i, 1); continue; } q.g.yaw = q.yaw + Math.sin(a) * 0.6; }
  }
  tapText(t) { if (this.st !== 'hiss') return false; t.verb = L('拍它一下', 'Thump it'); t.touch = L('拍', 'Thump'); t.sub = L('这次就不唱了', 'It skips this song'); return true; }
  tap() { if (this.st !== 'hiss') return false; const S = this.S; this.slaps++; this._rest(); this.squash = 1; if (this.p) this.p.tilt = 0.08; S.player.act('grab', 0.2); S.audio.play('rl_slap'); S.engine.shake(0.15); S.fx.emit('dust', _p.set(this.x, 1.3, this.z), 5, { speed: 1.6 }); S.ui.floatAt(this._over(), S.camera, L('啪！', 'SLAP!'), 'good', 1.4); return true; }
  /** 推着东西时动作键是“松手”，所以这一下得排在它前头；没推着、站在旁边也拍得到 */
  _tapTarget() {
    const R = this, S = this.S; S.interact.add({ get x() { return R.x; }, get z() { return R.z; }, y: 2.3, r: 9, pri: 9, kind: 'relic', mode: 'tap', ic: 'rl_any', touch: '', slap: true, near: (x, z) => (R.st === 'hiss' && (R.held || Math.hypot(R.x - x, R.z - z) < NEAR) ? 0 : 99), ready: (t) => { t.val = 0; t.quiet = false; return R.state !== 'roof' && R.tapText(t) ? 1 : 0; }, down: () => R.tap() });
  }
  prefer(best) { return best?.slap ? best : super.prefer(best); }
  _quiet() { this.S.audio.loop('rl_song', 0); }
  settle() { this._quiet(); this.st = 'wait'; this.w = 0; }
}
