// 大铁锤：两手空着，按住动作键 0.45 秒抡一下，5 秒巨响。
//   箱墙一面开六格、2.5 米内的展柜一起碎（砸出来的货打六五折）；锁着的门、老闸门、落下的卷闸一锤就开；猫头门、运钞车门、压力踏板砸不动。
// 目标自己带 break(how) 的，锤子就叫它；带 hard 的叮一声弹回来。点按还是原来那一下。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { hammerProp } from '../../../art/kitWorld.js';
import { wear } from '../../../art/kitHero.js';

const K = KIT.hammer, _a = new THREE.Vector3(), HARD = new Set(['catdoor', 'truckdoor', 'plate']), BACK = { x: 0.24, y: -0.2, z: -0.36, rz: 0.95, rx: 0 };
const DOWN = 0.12, FIRST = L('先放下货', 'Put it down first'), NOPE = L('这个不行', 'Nope');

export default class Hammer {
  static order = 420;
  constructor(S) { this.S = S; this.up = 0; this.held = false; this.fall = null; this.back = 0; this.queue = []; this.n = { swings: 0, boxes: 0, cases: 0, doors: 0, bars: 0 }; }
  build() { this.o = hammerProp(); this._sling(); }
  _sling() { wear(this.S.player.ch, 'chest', this.o, BACK); this.held = false; }
  _grip(k) { const S = this.S; if (!this.held) { wear(S.player.ch, 'handR', this.o); this.held = true; } this.o.position.set(0, -0.08, -0.06); this.o.rotation.set(1.5 - k, 0, 0); }

  /** 面前这个目标，锤子怎么对付：[怎么砸, 票签上写什么]，不归锤子管的返回 null */
  _plan(t) {
    if (!t || t.gone || t.done) return null; if (t.hard || HARD.has(t.kind)) return ['hard', L('砸一锤', 'Give it a whack')];
    switch (t.kind) {
      case 'box': return ['box', t.b.safe ? L('砸开小保险柜', 'Smash the safe') : L(`一锤开 ${K.doors} 格`, `Smash ${K.doors} boxes`)];
      case 'case': return ['case', L('一锤全碎', 'Smash the lot')];
      case 'gate': return ['gate', L('砸开闸门', 'Smash the gate')];
      case 'bar': return ['break', t.verb0 || L('砸开卷闸', 'Smash the shutter')];
      case 'door': { const d = t.door ?? t.d; return d?.state === 'locked' && this.S.api.rooms?.unlock ? ['door', L('砸开这扇门', 'Smash the door')] : null; }
      default: return t.break ? ['break', L('砸一锤', 'Give it a whack')] : null;
    }
  }
  /** 卷闸、锁门平时不吭声，带着锤子才亮出来；手里有货先提醒放下 */
  prompt(t) {
    if (t.kind !== 'bar') return; t.verb0 ??= t.verb; /* 轮流开关的那两道写的是“闸门”，用它自己的字 */ const full = !!this.S.player.held; t.rd = full ? 2 : 1; t.mode = 'hold'; t.verb = full ? FIRST : t.verb0; t.sub = full ? '' : this._cost(); t.denied = () => this.S.floatP(FIRST, 'info', 0.9);
  }
  _cost() { const S = this.S; return S.run.kit.has.horn ? '' : S.alarm ? L('很吵', 'Very loud') : L(`会早到 ${K.sec} 秒`, `Costs ${K.sec}s`); }
  hold(t) {
    const S = this.S, P = S.player; if (P.held || P.grab || this.fall || S.api.chase?.carrying || t?.kind === 'tiger') return null; /* 老虎的“按住”是喂它：不让，带着锤子就喂不成，一按就白响 5 秒 */ const p = this._plan(t); if (!p || (p[0] === 'hard' && t.mode === 'hold' && !t.dim)) return null; // 砸不动的东西本来就有自己的“按住”（猫头门插钥匙）：别抢
    return { sec: K.wind, verb: p[1], sub: this._cost(), ic: 'hammer', touch: BTN.hammer, tick: (dt) => this._raise(dt), done: () => { this.fall = { t: DOWN, how: p[0], tg: t, x: t.x, z: t.z }; P.act('smash', 0.34); } };
  }
  _raise(dt) { if (!this.up) this.S.audio.play('hammerup'); this.up = Math.min(1, this.up + (dt / K.wind) * this.S.mult.get('act')); this.back = 0.1; this._grip(-0.5 + this.up * 1.5); }

  // ---------------------------------------------------------------- 落锤
  _hit(f) {
    const S = this.S, P = S.player, t = f.tg, at = _a.set(f.x, 1.1, f.z); this.n.swings++; this.back = 0.35; const ok = this[`_${f.how}`](t);
    if (!ok) { S.audio.play('deny'); S.audio.play('kick', { rate: 1.9, vol: 0.5 }); S.floatP(NOPE, 'info', 1); S.fx.emit('spark', at, 8, { speed: 3, up: 2 }); P.vx -= Math.sin(P.yaw) * 2.5; P.vz -= Math.cos(P.yaw) * 2.5; return; } // 砸不动的只叮一声，不算响
    S.audio.play('hammer'); S.engine.shake(0.45); S.hitStop(0.06); S.fx.emit('spark', at, 18, { speed: 5, up: 3 }); S.fx.emit('dust', at.setY(0.4), 12, { speed: 2.4, up: 1.5 });
    S.noise(K.sec, L('一锤！', 'Smash!'), { x: f.x, y: 2, z: f.z }, 'hammer'); for (const g of S.guards.list) { const dx = g.x - f.x, dz = g.z - f.z, d = Math.hypot(dx, dz) || 1; if (d < 2.4 && !(g.stun > 0) && g.state !== 'gone') { g.vx += (dx / d) * 6; g.vz += (dz / d) * 6; g.vy = Math.max(g.vy, 2); g.y = Math.max(g.y, 0.01); } } // 不伤人：离得近的往后跳一步
  }
  _hard() { return false; }
  /** 同一面箱墙，离得最近的几格依次弹开，货蹦到脚前 */
  _box(t) {
    const S = this.S, P = S.player.pos, me = t.b, list = me.safe ? [me] : S.level.boxes.filter((b) => !b.done && !b.claim && !b.safe && b.wall === me.wall).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) + Math.abs(a.y - 1.2) * 0.3 - Math.hypot(b.x - P.x, b.z - P.z) - Math.abs(b.y - 1.2) * 0.3).slice(0, K.doors);
    list.forEach((b, i) => { b.claim = this; this.queue.push({ b, t: i * 0.05 }); }); this.n.boxes += list.length; return list.length > 0;
  }
  _spill(b) {
    const S = this.S, R = S.rng; b.claim = null; S.crack.reveal(b, (it, h, from) => { const a = b.yaw + (R() - 0.5) * 1.6, v = 1.5 + R() * 1.6; S.items.drop(S.take.lock(it, 'me'), from.x, from.y, from.z, Math.sin(a) * v, 1.6, Math.cos(a) * v, { h, hold: 0.5 }); S.take.got(it); }, { how: 'smash', quiet: true });
  }
  _case(t) { const n = this.S.crack.smashNear(t.x, t.z, K.caseR); this.n.cases += n; return n > 0; }
  _gate(t) {
    const S = this.S, g = S.level.gates.find((q) => q.state === 'shut' && Math.abs(q.x - t.x) < 0.1 && Math.abs(q.z - t.z) < 0.1); if (!g) return false; g.state = 'open'; g.solid.on = false; g.side = Math.sign(S.player.pos.z - g.z) || -1; S.refreshPaths();
    S.audio.play('doorbang'); S.light.burst(g.x, g.z, g.side, 3.4, 6, 0.6, '#ffb060'); this.n.doors++; S.bus.emit('door:open', { id: 'gate', room: null, how: 'hammer' }); this._saved(); return true;
  }
  _door(t) { const ok = this.S.api.rooms.unlock(t.door ?? t.d, 'hammer') !== false; if (ok) { this.n.doors++; this._saved(); } return ok; }
  _saved() { this.S.floatP(L('门开了，省一只钻头', 'No drill needed'), 'good', 1); }
  _break(t) { const ok = t.break('hammer') !== false; if (ok && t.kind === 'bar') this.n.bars++; return ok; }

  took(it, by, src) { if (src?.how === 'smash') it.m.smash = true; }
  update(dt) {
    const S = this.S, f = this.fall; if (f && (f.t -= dt) <= 0) { this.fall = null; this._hit(f); } if (f) this._grip(1 - (1 - Math.max(0, f.t) / DOWN) * 2.4);
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if ((q.t -= dt) <= 0) { this.queue.splice(i, 1); this._spill(q.b); } }
    if (this.held && !this.fall && (this.back -= dt) <= 0) { this.up = 0; this._sling(); } else if (!this.held) this.up = 0; if (S.player.grab && this.queue.length) for (const q of this.queue) q.t = 0;
  }
}
