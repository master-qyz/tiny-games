// 警犬（海湾储蓄三档）：走廊西头趴着一条胖斗牛犬，耳朵比人尖。走路吵不醒；四米内跑动攒够 0.4 秒、八米内一声二级以上的响、碰到它、铃响，都会醒。
// 耳朵竖起几成 = 快醒了几成。醒来先打一秒哈欠，这时跑开八米它又趴下。不然就追：咬住裤腿，走得慢、跑不动，按三下甩开，不算被抓、货不掉。
// 它醒着的时候往边上扔样东西，它就放下你去叼，叼回来放在你脚边。镇店货叼不动，只会绕着叫。院子里它不去，自己回窝；没响铃就接着睡。
// 它在保安名单里，但不占名额，开车冲出去的时候也不算“身边有保安”。红布、晃眼的都管用，制服骗不了它。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { BIG, RULE, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { createDog } from '../../../art/dog.js';
import { damp, dampAngle } from '../../../core/util.js';
import { moveAgent } from '../../guards.js';
import { First, hit } from './first.js';

const T = TIER.dog, R = RULE.dog, TOUCH = 0.8, BITE = 0.95, HANG = 0.66, LOST = 1.2; // 多近算踩到它、多近咬得着、咬着的时候离你多远；叼不到的东西绕着叫几秒
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _o = { x: 0, z: 0 }, POSE = { action: 'none', lean: 0 }, UP = new Set(['run', 'sit', 'home', 'bite']); // 这几种时候看得见扔出去的东西

export default class Dog {
  static order = 300;
  constructor(S) {
    this.S = S; this.g = null; this.ear = 0; this.zz = 1; this.bell = -1; this.bark = 0; this.shakes = 0; this.goal = { x: 0, z: 0, f: null, ver: -1 }; this.item = null; this.n = { woke: 0, bites: 0, fetched: 0, dozed: 0 };
    this.first = new First(S, 'dog', { ic: 'rm_zzz', near: 6, sec: 1.4, at: () => this.g && { x: this.g.x, z: this.g.z, y: 1.7 } }); this.un = S.bus.on('noise', (n) => this._hear(n));
  }
  build() {
    const S = this.S, G = S.grid, [cx, cz] = TIERS[S.run.map].dog.at[0], x = G.X(cx), z = G.Z(cz), dog = (this.dog = createDog()); this.home = { x, z }; dog.bed.position.set(x, 0, z); S.scene.add(dog.bed);
    this.g = S.guards.spawn('dog', x, z, { state: 'sleep', ch: dog, yaw: Math.PI / 2 - 0.5 }); this.g.speed = 1; dog.want.sleep = dog.want.bed = 1; dog.snap(); dog.animate(0);
    this.off = S.interact.add({ x, z, y: 3.1, r: 9, pri: 9, kind: 'dog', mode: 'tap', ic: 'shoes', touch: L('甩腿', 'Kick'), verb: L('甩开狗', 'Shake it off'), val: 0, near: () => 0, ready: (t) => { if (this.g.state !== 'bite') return 0; t.x = S.player.pos.x; t.z = S.player.pos.z; t.sub = `${this.shakes}/${T.shake}`; return 1; }, down: () => this._shake() });
  }
  start() { this.first.start(); }

  // ---------------------------------------------------------------- 吵醒
  get asleep() { return this.g?.state === 'sleep'; }
  /** 响声。没塞严的铃铛（jingle）它隔着加倍远也听得见，多小声都醒 */
  _hear(n) {
    const g = this.g; if (!g || !this.asleep || n.by === this || n.mute) return; const d = Math.hypot(n.x - g.x, n.z - g.z), bell = n.kind === 'jingle'; if (bell ? d < T.ear * BIG.bell.dog : n.lv >= 2 && d < T.ear) return this._wake();
    if (n.lv > 0 && d < T.ear) this.twitch = 0.5; // 小响：耳朵动一下，不醒
  }
  _wake() {
    const S = this.S, g = this.g; if (!this.asleep) return; this._to('yawn'); this.ear = 1; this.ran = 0; this.n.woke++; S.audio.play('gasp', { rate: 0.55 }); S.ui.floatAt(_v.set(g.x, 1.7, g.z), S.camera, L('啊——呜？', 'Yaaawn?'), 'bad', 1.3); hit(S, this.first, 'dog');
  }
  _to(s) { const g = this.g; g.state = s; g.t = 0; g.think = 0; g.vx = g.vz = 0; }
  _say(text, kind = 'info', k = 1) { const g = this.g, S = this.S; S.ui.floatAt(_v.set(g.x, 1.6, g.z), S.camera, text, kind, k); }
  /** 汪。loud：真算一声（1 级响声，不扣钟） */
  _woof(loud = false) { const S = this.S, g = this.g; this.bark = 1.5 + S.rng() * 0.8; this.dog.bark(); S.audio.play('guardshout', { rate: 1.75, vol: 0.7 }); S.audio.play('kick', { rate: 1.6, vol: 0.35 }); this._say(L('汪！', 'Woof!'), 'bad', 1.15); if (loud) { S.noise(0, '', g, 'woof'); } }

  // ---------------------------------------------------------------- 脑子
  drive(g, dt, d) {
    if (g !== this.g || g.state === 'cape') return null; const S = this.S, P = S.player, live = S.phase === 'play', yard = S.grid.isYard(P.pos.x, P.pos.z), W = this.dog.want, v = T.v * S.mult.get('guardSpeed');
    if (!KNOWN.has(g.state)) this._to('run'); // 晕完爬起来、被人叫醒：引擎给的状态一律当“去追”
    this.bark -= dt; W.sleep = g.state === 'sleep' ? 1 : 0; W.bed = Math.hypot(g.x - this.home.x, g.z - this.home.z) < 0.6 ? 1 : 0; W.yawn = g.state === 'yawn' && g.t > 0.15 && g.t < R.yawn - 0.15 ? 1 : 0; W.sit = g.state === 'sit' ? 1 : 0; W.wag = g.state === 'sit' || g.state === 'bring' ? 1 : 0; W.hang = g.state === 'bite' ? 1 : 0; W.mouth = this.item ? 1 : 0; W.ear = this.asleep ? this.ear : g.state === 'sit' ? 0.4 : 1;
    switch (g.state) {
      case 'sleep': g.vx = g.vz = 0; break;
      case 'yawn': g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(P.pos.x - g.x, P.pos.z - g.z), 5, dt); if (g.t < R.yawn) break; if (!S.alarm && d >= R.give) { this._to('sleep'); this.ear = 0; this.n.dozed++; this._say(L('……呼噜', '…zzz'), 'good', 1.1); S.floatP(L('又趴下了，好险', 'Back to sleep. Phew'), 'good', 1.05); } else { this._to('run'); this._woof(); } break;
      case 'run': if (!live) { g.vx = g.vz = 0; break; } if (g.lure) { this._go(g.lure.who || g.lure, v, dt); break; } if (yard) { this._to('home'); break; } if (g.blind > 0) { g.vx = g.vz = 0; g.yaw += Math.sin(g.t * 6) * 3 * dt; break; }
        if (this.bark <= 0) this._woof(); this._chase(g, v, dt); if (d < BITE && P.inv <= 0 && !P.grab && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) this._bite(g); break;
      case 'bite': this._hold(g, dt, yard || !live); break;
      case 'sit': g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(P.pos.x - g.x, P.pos.z - g.z), 6, dt); if (g.t > R.sit) this._to(S.alarm && !yard ? 'run' : 'home'); break;
      case 'home': if (S.alarm && !yard && g.t > 0.5) { this._to('run'); break; } if (this._go(this.home, v * 0.55, dt) < 0.3) { g.vx = g.vz = 0; g.x = damp(g.x, this.home.x, 8, dt); g.z = damp(g.z, this.home.z, 8, dt); if (!S.alarm) { this._to('sleep'); this.ear = 0; this.zz = 0.6; } } break;
      case 'fetch': this._fetch(g, v, dt); break;
      case 'bring': this._bring(g, v * 0.85, dt, d); break;
      case 'fuss': this._fuss(g, v * 0.7, dt); break;
    } return POSE;
  }
  /** 走到 T，路按格子走。返回还有多远 */
  _go(T0, v, dt) {
    const g = this.g, G = this.S.grid, q = this.goal, d = Math.hypot(T0.x - g.x, T0.z - g.z); if ((g.think -= dt) <= 0) { g.think = 0.18; if (!q.f || q.ver !== G.ver || Math.hypot(q.x - T0.x, q.z - T0.z) > 0.3) { q.x = T0.x; q.z = T0.z; q.ver = G.ver; q.f = G.distField(q.x, q.z, 0.42, q.f); } const ok = !G.los(g.x, g.z, T0.x, T0.z, 0.34) && G.steer(q.f, g.x, g.z, 0.38, _o, T0); g.tx = ok ? _o.x : T0.x; g.tz = ok ? _o.z : T0.z; }
    if (d > 0.12) moveAgent(this.S, g, g.tx, g.tz, Math.min(v, d * 7), dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0; return d;
  }
  /** 追你：用保安们共用的那张路图 */
  _chase(g, v, dt) { const S = this.S, G = S.grid, p = S.player.pos; if ((g.think -= dt) <= 0) { g.think = 0.14; const ok = !G.los(g.x, g.z, p.x, p.z, 0.34) && S.guards.field && G.steer(S.guards.field, g.x, g.z, 0.38, _o, p); g.tx = ok ? _o.x : p.x; g.tz = ok ? _o.z : p.z; } moveAgent(S, g, g.tx, g.tz, v, dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0; }

  // ---------------------------------------------------------------- 咬裤腿
  /** 该咬了。先问有没有东西替人挡 */
  _bite(g) {
    const S = this.S, P = S.player; this.asking = true; const no = S.mods.first('caught', g); this.asking = false; if (no) { if (g.state === 'run') this._to('sit'); return; }
    this._to('bite'); this.shakes = 0; this.n.bites++; S.mult.set('move', 'dog', T.slow); P.lockRun('dog'); P.running = false; S.audio.play('grabbed', { vol: 0.6 }); S.audio.play('scrape', { vol: 0.6 }); S.engine.shake(0.25); S.ui.floatAt(_v.set(P.pos.x, 2.5, P.pos.z), S.camera, L('咬住裤腿了！', 'It has your pants!'), 'bad', 1.3); S.hud.hurt();
  }
  /** 别处来问狗能不能抓人：不能，改成咬裤腿 */
  caught(g) { if (g !== this.g || this.asking) return undefined; if (g.state !== 'bite' && g.state !== 'sit') this._bite(g); return true; }
  _hold(g, dt, let_go) {
    const P = this.S.player, a = P.yaw + Math.PI + Math.sin(g.t * 5) * 0.25, k = 1 - Math.exp(-14 * dt), x0 = g.x, z0 = g.z; _p.set(P.pos.x + Math.sin(a) * HANG, 0, P.pos.z + Math.cos(a) * HANG); this.S.grid.resolve(_p, 0.3, { skip: 'door' });
    g.x += (_p.x - g.x) * k; g.z += (_p.z - g.z) * k; g.vx = (g.x - x0) / dt; g.vz = (g.z - z0) / dt; g.yaw = dampAngle(g.yaw, Math.atan2(P.pos.x - g.x, P.pos.z - g.z), 16, dt); if (let_go || g.t > R.hold) this._drop(false);
  }
  _shake() {
    const S = this.S, P = S.player; this.shakes++; P.act('kick', 0.2); S.audio.play('whoosh', { rate: 1.2 + this.shakes * 0.12 }); S.engine.shake(0.1); S.fx.emit('dust', _v.set(P.pos.x, 0.2, P.pos.z), 5, { speed: 2 }); if (this.shakes >= T.shake) this._drop(true);
  }
  /** 松口。mine：自己甩开的 */
  _drop(mine) {
    const S = this.S, g = this.g; this._free(); this._to('sit'); if (!mine) return; const a = Math.atan2(g.x - S.player.pos.x, g.z - S.player.pos.z); g.vx = Math.sin(a) * 4; g.vz = Math.cos(a) * 4; g.vy = 3; g.y = 0.01;
    S.floatP(L('甩开了！', 'Got loose!'), 'good', 1.2); S.audio.play('breakfree'); S.fx.emit('star', _v.set(g.x, 0.8, g.z), 8, { speed: 2.6, up: 2.4 });
  }
  _free() { this.S.mult.clear('move', 'dog'); this.S.player.freeRun('dog'); }

  // ---------------------------------------------------------------- 捡东西
  landed(l) {
    const S = this.S, g = this.g; if (!g || !l.thrown || !UP.has(g.state) || l.gone || g.stun > 0 || S.grid.isYard(l.x, l.z) || Math.hypot(l.x - g.x, l.z - g.z) > R.fetchR) return;
    if (g.state === 'bite') this._free(); this.toy = l; this._to(l.type === 'trophy' ? 'fuss' : 'fetch'); this._say(l.type === 'trophy' ? '？！' : '！', 'info', 1.6); S.audio.play('hover', { rate: 1.5 });
  }
  _fetch(g, v, dt) {
    const l = this.toy, S = this.S; if (!l || l.gone || l.claim || g.t > T.fetch * 1.5) { this.toy = null; this._to(S.alarm ? 'run' : 'home'); return; } if (this._go(l, v, dt) > 0.55) return;
    this.toy = null; S.items.remove(l, true); this.item = l; this._to('bring'); S.audio.play('pickup'); this._carry();
  }
  /** 嘴里那件跟着头走 */
  _carry() { const m = this.dog.anchors.mouth; m.updateWorldMatrix(true, false); m.getWorldPosition(_v); this.S.items.place(this.item.h, _v.x, Math.max(0.05, _v.y - 0.16), _v.z, this.g.yaw + Math.PI / 2); }
  _bring(g, v, dt, d) {
    const S = this.S, P = S.player.pos, far = this._go(P, v, dt); this._carry(); const back = S.grid.isYard(P.x, P.z) && S.grid.isYard(g.x, g.z); if (far > 1.15 && g.t < T.fetch && !back) return;
    this._put(P); if (far > 1.8) { this._to('sit'); return; } this._to('sit'); this.n.fetched++; S.floatP(L('好狗！', 'Good dog!'), 'gold', 1.35); S.audio.play('sparkle'); S.fx.emit('star', _v.set(g.x, 1, g.z), 14, { speed: 2.2, up: 2.6 }); hit(S, this.first, 'dog', { win: true });
  }
  /** 放下。还是原来那件货，东西不会丢 */
  _put(at) { const l = this.item, g = this.g, S = this.S; if (!l) return; this.item = null; const a = at ? Math.atan2(at.x - g.x, at.z - g.z) : g.yaw; S.items.drop(l.it, g.x + Math.sin(a) * 0.45, 0.35, g.z + Math.cos(a) * 0.45, Math.sin(a) * 0.8, 1, Math.cos(a) * 0.8, { h: l.h, hold: 0.25, yaw: l.yaw }); S.audio.play('drop', { vol: 0.6 }); }
  /** 镇店货叼不动：绕着它转，叫两声 */
  _fuss(g, v, dt) { const l = this.toy, S = this.S; if (!l || l.gone || g.t > LOST * 2.6) { this.toy = null; this._to(S.alarm ? 'run' : 'home'); return; } const a = g.t * 3.4; _p.set(l.x + Math.sin(a) * 1.1, 0, l.z + Math.cos(a) * 1.1); moveAgent(S, g, _p.x, _p.z, v, dt); if (this.bark <= 0) { this._woof(true); this.bark = LOST; } }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, g = this.g; this.first.update(dt); if (!g) return; if (this.item && g.state !== 'bring') this._put(null); // 叼着的时候被放倒、被红布引走：东西先放下
    if (this.biting && g.state !== 'bite') this._free(); this.biting = g.state === 'bite'; if (g.stun > 0) { const W = this.dog.want; W.sleep = W.bed = W.sit = W.hang = 0; } if (!this.asleep) return;
    if (this.bell >= 0 && (this.bell -= dt) < 0) return this._wake(); if (S.phase !== 'play') return; const d = Math.hypot(P.pos.x - g.x, P.pos.z - g.z); if (d < TOUCH) return this._wake();
    this.twitch = Math.max(0, (this.twitch || 0) - dt); this.ran = P.running && d < T.run ? (this.ran || 0) + dt : Math.max(0, (this.ran || 0) - dt * 0.3); this.ear = Math.max(this.ran / R.runSec, this.twitch); if (this.ran >= R.runSec) return this._wake();
    if (this.ran > 0.05 && !this.warned) { this.warned = true; this._say(L('？', '?'), 'bad', 1.7); S.audio.play('hover', { rate: 0.8 }); } else if (this.ran <= 0) this.warned = false;
    if ((this.zz -= dt) <= 0) { this.zz = 1.7; if (d < 15) this._say(L('呼噜……', 'Zzz…'), 'info', 0.95); if (d < 9) S.audio.play('scrape', { vol: 0.16, rate: 0.45 }); }
  }
  alarm() { this.first.end(); this.bell = 0.3; }
  leave() { this.first.end(); this._free(); }
  dispose() { this.un?.(); }
}
const KNOWN = new Set(['sleep', 'yawn', 'run', 'bite', 'sit', 'home', 'fetch', 'bring', 'fuss']);
