// 听诊器：没翻开的门（锁着的也行）旁边按住 1 秒，听出里面最多三样东西、有没有人，画在盖板上一直到翻开（盖板归 rooms/lids.js 画）。镇店货只画一顶皇冠。
// 每个箱子少撬一道，在 game/kit.js 里算。旁边 8 米内一有响声（自己撬滑的不算）：正在听的从头来，正在撬的退回第一道。软垫盖掉的不算响声。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { TAP } from '../../interact.js';
import { stethoscope, wear } from '../../../art/kitHero.js';

const K = KIT.steth, _v = new THREE.Vector3(), NUM = [L('没有', 'No'), L('一', 'One'), L('两', 'Two'), L('三', 'Three')], DOOR = new Set(['door', 'kick']);

export default class Steth {
  static order = 415; // 排在喇叭后面：喇叭只是不扣钟，声音还是有
  constructor(S) { this.S = S; this.heard = {}; this.hearT = -9; this.n = { heard: 0, lost: 0 }; this.offer = { sec: K.listen - TAP, /* 前四分之一秒在分是点按还是按住，合起来正好一秒 */ ic: 'steth', touch: BTN.steth, verb: L('贴着门听听', 'Listen at the door'), sub: L('里面有什么', "What's in there"), valid: () => this._door()===this.d, tick: (dt) => this._tick(dt), done: () => this._done() }; }
  build() { this.o = wear(this.S.player.ch, 'chest', stethoscope(), { y: 0.28, z: 0.14, s: 0.9 }); }
  /** 够得着的、还没听过的那扇门 */
  _door() { const R = this.S.api.rooms, p = this.S.player.pos, d = R?.door(p.x, p.z, K.reach); if (!d) return null; const id = d.room?.id ?? d.room; return this.heard[id] || R.isOpen(id) ? null : d; }
  /** 跟前有别的能拿能开的，先让着；门自己的“点按”（架钻头、踢门）照旧 */
  hold(t) { if ((t && !t.dim && !DOOR.has(t.kind)) || this.S.player.held?.drive) return null; const d = this._door(); if (!d) return null; this.d = d; return this.offer; }
  _tick(dt) {
    const S = this.S, d = this.d; this.hearT = S.t; S.player.faceYaw = Math.atan2(d.x - S.player.pos.x, d.z - S.player.pos.z); if (!this.on) { this.on = true; this.beat = 0; this._hush(K.duck); S.audio.play('hover', { vol: 0.5, rate: 0.7 }); }
    if ((this.beat -= dt) <= 0) { this.beat = 0.33; S.audio.play('heartbeat', { vol: 0.7 }); }
  }
  /** 配乐压低 / 恢复 */
  _hush(v) { const A = this.S.audio; A.B?.duck.gain.setTargetAtTime(v, A.ctx.currentTime, 0.12); }
  _done() {
    const S = this.S, d = this.d; if (!d) return; const id = d.room?.id ?? d.room, q = S.api.rooms.peek(d); if (!q) return; this.heard[id] = q; this.n.heard++; S.audio.play('stepdone'); const n = Math.min(K.icons, q.icons.length);
    _v.set(d.x, 2.3, d.z); S.ui.floatAt(_v, S.camera, q.who === 'guard' ? L('里面有人！', "Someone's in there!") : n ? L(`有${NUM[n]}样东西，没人`, `${NUM[n]} thing${n > 1 ? 's' : ''}. Nobody home.`) : L('空的，没人', 'Nothing. Nobody.'), q.who === 'guard' ? 'bad' : 'good', 1);
  }
  noise(n) {
    const S = this.S, P = S.player.pos; if (n.mute || !(n.lv >= 1) || n.kind === 'slip' || Math.hypot(n.x - P.x, n.z - P.z) > K.r) return; const k = S.crack.lock, s = S.interact.spec;
    if (S.t - this.hearT < 0.1 && s?.q === this.offer) { s.prog = 0; this._lost(); } else if (k && k.pin > 0) { k.pin = 0; k.perfect = -9; k.shake = 1; S.crack._zone(); this._lost(); }
  }
  _lost() { const S = this.S; this.n.lost++; S.audio.play('lockfail', { vol: 0.6 }); S.floatP(L('太吵了，从头来', 'Too loud. Start over.'), 'bad', 0.9); }
  update() {
    const S = this.S, on = S.t - this.hearT < 0.1; if (this.on && !on) { this.on = false; S.player.faceYaw = undefined; this._hush(1); }
  }
  dispose() { if (this.on) this._hush(1); }
}
