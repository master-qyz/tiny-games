// 猫爪软垫：名单里的动静整个盖掉（级别归零，画面照演，飘一个灰的省略号）；脚步几乎没声，不能跑。
// 换沙袋：镇店货旁多按一会儿（1.6 秒），底座压着沙袋，铃晚响 4 秒，而且是闷的。一晚一只。这 4 秒归追逐插件拖（S.api.chase.delay，它自己本来就静半秒），
// 4 秒到了它来拉铃，在 ring 里换成闷的那声；钟先走完就照钟走完的响。铁锤、炸药盖不住。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { CHASE, KIT, NOISE } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { sandbag } from '../../../art/kitWorld.js';
import { pawShoe, wear } from '../../../art/kitHero.js';

const K = KIT.paws, LIST = new Set(NOISE.paws), _v = new THREE.Vector3(), COUNT = [[0.02, L('一', 'One')], [0.4, L('二', 'two')], [0.8, L('换！', 'swap.')]];

export default class Paws {
  static order = 400; // 最先问响声：盖掉的，后面的喇叭、听诊器都不用再管
  constructor(S) { this.S = S; this.left = K.n; this.armT = -9; this.said = 0; this.soft = false; this.until = 0; this.cd = 0; this.told = false; this.n = { hush: 0, saved: 0, swaps: 0 }; S.bus.on('took', (it, by) => { if (it === this.prize && by === 'me') this._swap(); }); }
  build() {
    const S = this.S, P = S.player, ch = P.ch; for (const f of ['footL', 'footR']) wear(ch, f, pawShoe()); this.bag = sandbag(); this.bag.visible = false; S.scene.add(this.bag); S.warm.push(this.bag);
    P._steps = function (dt) { this.stepT += this.speed * dt; if (this.stepT > 1.15) { this.stepT = 0; S.audio.play('step', { vol: 0.3 * K.step, rate: 0.8 }); S.carry.onStep?.(false); } }; // 只换这一个主角的脚步
  }
  // ---------------------------------------------------------------- 盖住响声
  noise(n) {
    if (n.mute || !(n.sec > 0) || !LIST.has(n.kind)) return; const S = this.S; n.mute = true; if (S.run.usedKit) S.run.usedKit.paws = 1; this.n.hush++; this.n.saved += n.sec; if (this.cd > 0) return; this.cd = 0.4;
    S.audio.play('hushpuff'); S.ui.floatAt(_v.set(n.x, 2.1, n.z), S.camera, L('……', '…'), 'info', 0.85); S.fx.emit('dust', _v.set(n.x, 0.3, n.z), 3, { speed: 0.8, up: 0.8 });
  }

  // ---------------------------------------------------------------- 换沙袋
  _can(t) { return t.kind === 'trophy' && this.left > 0 && !this.S.alarm && !!this.S.api.chase; }
  prompt(t) { if (t.rd === 1 && this._can(t)) { t.touch = BTN.paws; t.ic = 'paws'; t.sub = L(`换上沙袋，铃晚 ${K.delay} 秒响`, `Swap in a sandbag: the bell waits ${K.delay} seconds`); } }
  lift(t) {
    if (!this._can(t)) return; const S = this.S; t.sec = K.swap; this.armT = S.t; const p = t.prog || 0; if (p < 0.02) this.said = 0;
    while (this.said < COUNT.length && p >= COUNT[this.said][0]) { S.floatP(COUNT[this.said][1], this.said > 1 ? 'gold' : 'info', 0.9 + this.said * 0.1); this.said++; }
  }
  /** 从底座上按满了拿走的才算换；捆到塔顶那种一把抄走的不算 */
  took(it, by) { if (it.type === 'trophy' && by === 'me' && !this.S.alarm && this.left > 0 && this.S.t - this.armT < 0.12) this.prize = it; }
  _swap() {
    const S = this.S, T = S.level.trophy; this.left--; this.n.swaps++; if (S.run.usedKit) S.run.usedKit.paws = 1; S.run.decoy = (S.run.decoy || 0) + 1; this.bag.position.copy(T.top); this.bag.rotation.set(0.1, 0.5, 0.12); this.bag.visible = true; S.audio.play('hushpuff', { rate: 0.8 });
    if (S.api.chase.delay(K.delay - CHASE.hush)) { this.soft = true; this.until = S.t + K.delay; }
  }
  /** 底座撑不住了：自己拉那声闷的 */
  ring(cause) { if (cause !== 'trophy' || !this.soft) return false; this.soft = false; this.S.ring(cause, { force: true, soft: true }); return true; }
  alarm() { if (!(this.until > 0)) return; this.until = 0; this.soft = false; this.fall = 0.5; }

  hud() { this.chip = this.S.hud.chip({ icon: 'paws', at: 'tl', cls: '.sm' }); this.chip.set(''); }
  update(dt) {
    const S = this.S, P = S.player; this.cd -= dt; if (this.until > 0) { const n = Math.max(0, Math.ceil(this.until - S.t)); if (n !== this.shown) { this.shown = n; this.chip.set(n || ''); this.chip.kick('pop'); S.audio.play('tick', { vol: 0.6 }); } this.bag.rotation.z = 0.12 + Math.sin(S.t * 18) * 0.05 * (1 - (this.until - S.t) / K.delay); } else if (this.shown) { this.shown = 0; this.chip.set(''); }
    if (this.fall > 0) { this.fall -= dt; const k = 1 - Math.max(0, this.fall) / 0.5; this.bag.rotation.z = 0.12 + k * 1.3; this.bag.position.y = S.level.trophy.top.y + Math.sin(k * Math.PI) * 0.25; }
    if (!this.told && S.phase === 'play' && S.input.run && P.speed > 1) { this.told = true; S.floatP(L('软垫跑不起来', 'No running in these'), 'info', 0.9); }
  }
}
