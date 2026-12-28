// 董事长的豪宅：他就睡在保险柜旁边。他呼气的时候按住拧，吸气停手；一呼只来得及拧一道。错三次他坐起来，柜子锁死，已经开的还是你的。
//   没有钟，看天色：S.time 从 180 走到 0 就天亮，响声照样扣，冲刺时走得快三成半。HUD 的钟换成一扇小窗。
//   柜子：idle ─呼气时按住→ turn（0.9 秒）─→ click（这道开了，松手再按下一道）；最后一道 → open（0.6 秒，货飞进背包，里面那只露出来）→ idle
//         吸气时按、拧着拧着吸气了 → slip（一秒不能碰，这道重来，错 +1）　空手按住抛键 0.6 秒 → 整个推走（gone）　他醒了 → bolt（锁死在地板上）
//   老管家：第一次来他在餐厅伺候；第二次起端着烛台巡夜，看见你先客气一句，1.2 秒后才喊。
// 他的动作在 chairman.js，样子在 mansionView.js，数字在 tune/special.js 的 DOLL。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { NEST, SAY, mouthOf } from '../../../data/special.js';
import { DOLL, KIT } from '../../../data/tune.js';
import { nestLoot } from '../../../art/special/mansion.js';
import { makeButler } from '../../../art/special/mansionFolk.js';
import { haptics } from '../../../core/haptics.js';
import { clamp, dampAngle, money } from '../../../core/util.js';
import { lean } from '../../guards.js';
import { Chairman } from './chairman.js';
import { MansionView, SkyClock } from './mansionView.js';
import { Talk, Teach, hasSound, say, sound } from './kit.js';

const D = DOLL, SAID = SAY.mansion, N = D.pay.length, SUM = D.pay.reduce((a, b) => a + b, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), POSE = { action: 'none', lean: 0 }, PI2 = Math.PI / 2;

/** 呼吸：呼 1.6 秒、吸 1.2 秒，从进场就开始，一直到他醒 */
export class Breath {
  constructor() { this.phase = 'out'; this.t = 0; this.n = 0; }
  get len() { return D[this.phase]; }
  get k() { return clamp(this.t / this.len, 0, 1); }
  get left() { return Math.max(0, this.len - this.t); }
  /** 返回真 = 这一步里换了气 */
  update(dt) { let turned = false; this.t += dt; while (this.t >= this.len) { this.t -= this.len; this.phase = this.phase === 'out' ? 'in' : 'out'; this.n++; turned = true; } return turned; }
  /** 现在拧算不算错：呼气时都行，吸气的头和尾各宽限一点 */
  get ok() { return this.phase === 'out' || this.t <= D.grace || this.left <= D.grace; }
}

/** 套娃柜。layer 开了几层，lock 这一层开了几道，turn 手上这道拧了几成 */
export class Doll {
  constructor(M, at) { this.M = M; this.x = at.x; this.z = at.z; this.layer = 0; this.lock = 0; this.turn = 0; this.st = 'idle'; this.t = 0; this.got = []; }
  go(st) { this.st = st; this.t = 0; }
  /** 还能开、能推 */
  get open() { return this.layer < N && this.st !== 'gone' && this.st !== 'bolt'; }
  get need() { return this.M.locksOf(D.locks[this.layer]); }
  /** 第 n 层（0 起）那件值多少底价 */
  value(n) { return this.M.mouth * D.pay[n]; }
  /** 没开的几层一起推走值多少底价 */
  rest() { let v = 0; for (let i = this.layer; i < N; i++) v += this.value(i); return v * D.push; }
  ready(t) {
    const M = this.M, S = M.S; t.val = 0; t.sub = ''; t.busy = false; if (this.layer >= N || this.st === 'gone' || this.st === 'open' || S.carry.toss.on) return 0;
    if (this.st === 'bolt') { t.verb = L('锁死了', 'Bolted down'); t.sub = L('他一醒就锁在地板上', 'It locked to the floor when he woke'); return 2; }
    t.val = Math.round(this.value(this.layer)); if (S.player.held) return S.interact.busy(t, t.val); const go = M.can(); t.sub = `${say(NEST[this.layer])} · ${L(`第 ${this.lock + 1}/${this.need} 道`, `Lock ${this.lock + 1}/${this.need}`)}`;
    if (this.st === 'slip') { t.verb = L('嘘……', 'Shh…'); return 2; } if (this.st === 'click') { t.verb = L('开了，松手', 'Click. Let go'); return 1; } t.verb = L('拧开这一道', 'Turn the lock'); if (go || this.st === 'turn') return 1;
    t.verb = say(SAID.teach[1]); t.sub = L('他一呼你就拧', 'Turn when he breathes out'); return 2;
  }
  /** 吸气的时候偏要按 */
  denied() { if (this.st === 'idle' && this.M.asleep && !this.S.player.held && !this.M.can()) this.slip(); }
  down() { if (this.st !== 'idle') return; this.S.interact.got = true; this.turn = 0; this.go('turn'); sound(this.S, 'ms_turn', { vol: 0.8 }); }
  hold(dt) {
    const S = this.S; if (this.st === 'click') { S.player.slow = 0.5; return; } if (this.st !== 'turn') return; S.player.act('pick', 0.15); S.player.slow = 0; this.turn += (dt * S.mult.get('act')) / D.turn;
    if (this.turn >= 1) this._click(); else if (!this.M.can()) this.slip(); // 同一帧拧到头又吸气：算开了
  }
  up() { if (this.st === 'turn' || this.st === 'click') { this.turn = 0; this.go('idle'); } }
  get S() { return this.M.S; }
  slip() { this.turn = 0; this.go('slip'); this.M.slip('turn'); }
  _click() {
    const S = this.S; this.turn = 0; this.lock++; this.M.clicks++; haptics.feel('pop'); if (this.lock < this.need) { sound(S, 'ms_unlock', { rate: 1 + this.lock * 0.05 }); this.go('click'); return; }
    this.go('open'); sound(S, 'ms_unlock', {}); sound(S, 'ms_layer', { delay: 0.12 }); this.M.view.show(this.layer + 1); S.fx.emit('spark', _a.set(this.x, 0.8, this.z + 0.6), 10, { speed: 2.5, up: 2.5 });
  }
  /** 门开到头：货到手，轮到里面那只 */
  _give() {
    const S = this.S, P = S.player, n = this.layer, v = this.value(n), src = S.level._src('doll', this.x, this.z, { v, look: () => nestLoot(n + 1) }), it = S.take.make('nest' + (n + 1), src), worth = S.take.worth(it); this.layer++; this.lock = 0; this.go('idle'); this.got.push(it);
    const h = S.items.make(it.type, { look: src.look }), last = n === N - 1; _a.set(this.x, 0.75, this.z + 0.35); S.take.got(it);
    if (P.canStow(it)) { P.stow(it); S.items.launch(h, _a, (o) => P.back(o), { dur: last ? 0.8 : 0.5, arc: last ? 1.6 : 1.1, s0: 1.5, s1: 0.5, spin: 0.6 }); S.hud.pop(); }
    else { const a = Math.atan2(P.pos.x - this.x, P.pos.z - this.z), r = 1.15; S.items.place(h, _a.x, _a.y, _a.z); S.items.drop(it, this.x + Math.sin(a) * r, 0.9, this.z + Math.cos(a) * r, Math.sin(a) * 1.2, 2, Math.cos(a) * 1.2, { h, hold: 0.8 }); }
    _b.set(this.x, 2.5, this.z); S.ui.floatAt(_b, S.camera, `${say(NEST[n])}  +${money(worth)}`, 'gold', last ? 1.5 : 1.15); S.fx.emit('coin', _a, last ? 24 : 8, { speed: 3, up: 3.5 }); if (last) { S.fx.emit('confetti', _a, 50, { speed: 5, up: 5 }); S.audio.play('bigwin', { vol: 0.8 }); S.hitStop(0.1); } S.bus.emit('doll:layer', { n: n + 1, value: worth }); this.M.opened(n + 1);
  }
  /** 他醒了：剩下的锁死在地板上。正在拧的作废，门已经弹开的那层照拿 */
  bolt() { if (!this.open || this.st === 'open') { this.late = this.st === 'open'; return; } this.turn = 0; this.go('bolt'); sound(this.S, 'ms_unlock', { vol: 1, rate: 0.6 }); }
  update(dt) { this.t += dt; if (this.st === 'slip' && this.t >= D.slip) this.go('idle'); else if (this.st === 'open' && this.t >= D.open) { this._give(); if (this.late) this.bolt(); } }
  /** 整个推走：只值没开的那几层的四成，占四个车位，而且他一定醒 */
  canPush() { return this.open && this.st !== 'open' && this.st !== 'turn' && !this.S.player.held && !this.S.carry.toss.on; }
  push() {
    const M = this.M, S = this.S; if (!this.canPush()) return false; const st = S.run.stats, v = this.rest(), src = S.level._src('doll', this.x, this.z, { v, slots: 4 }), it = S.take.make('trophy', src), chase = S.api.chase; this.go('gone'); M.ground(false);
    chase?.take(it, { push: true, radius: 0.82 }); S.take.got(it); const V = st.moveSpeed * 0.79 * D.pushV * (S.run.kit.has.jack ? D.jack : 1);
    const p = (this.p = S.heavy.add({ type: 'trophy', x: this.x, z: this.z, r: 0.82, h: 1.4, v: V / st.jackSpeed, slots: 4, base: v, mesh: M.view.load(this.layer), it, src, onBump: (q) => M.armor(q) })); S.heavy.grab(p); S.audio.play('clank', { vol: 0.9, rate: 0.7 }); S.engine.shake(0.3); M.wake('push'); return true;
  }
}

export default class Mansion {
  static order = 100;
  constructor(S) {
    const sp = S.run.sp || {}, map = S.level.map, G = S.grid, bed = S.level.slots.bed?.[0] || { x: G.X(map.bed[0]), z: G.Z(map.bed[1]), yaw: 0 }, at = sp.spot || map.doll.at; this.S = S; this.first = sp.first !== false; this.bed = { x: bed.x, z: bed.z, yaw: bed.yaw || 0 };
    this.breath = new Breath(); this.mouth = mouthOf(S.run.stats.vanSlots) * S.run.mult; this.doll = new Doll(this, { x: G.X(at[0]), z: G.Z(at[1]) }); this.errs = 0; this.asleep = true; this.why = null; this.clicks = 0; this.saw = 0; this.loud = 0; this.told = {}; this.talk = new Talk(S);
    const r = (map.rooms || []).find((q) => q.id === 'bed'), d = r?.doors.find((q) => q.id === 'main') || r?.doors[0]; this.room = r?.id; this.door = d ? { x: G.X(d.at[0] + (d.n - 1) / 2), z: G.Z(d.at[1]), w: d.n * 2 } : null;
    const M = this; S.mods.provide('host', {
      asleep: () => M.asleep, slip: (why) => M.slip(why), wake: (why) => M.wake(why), locksOf: (n) => M.locksOf(n), can: () => M.can(), breath: this.breath, bed: this.bed, get errs() { return M.errs; }, get layer() { return M.doll.layer; }, get lock() { return M.doll.lock; }, get st() { return M.doll.st; }, get x() { return M.doll.x; }, get z() { return M.doll.z; },
    });
  }
  /** 听诊器：每层少拧一道，最少一道 */
  locksOf(n) { return Math.max(1, n - (this.S.run.kit.has.steth ? KIT.steth.pins : 0)); }
  /** 现在拧算不算错 */
  can() { return !this.asleep || this.breath.ok; }

  // ---------------------------------------------------------------- 搭场景
  build() {
    const S = this.S, W = this.doll, V = S.level; this.view = new MansionView(this, this.bed, W); this.boss = new Chairman(S, this.bed); this.boss.stock(this.view.spare); S.areas?.own(this.boss.ch.root, this.bed.x, this.bed.z);
    let p = null, b = 1.5; for (const q of S.heavy.list) { const d = Math.hypot(q.x - W.x, q.z - W.z); if (q.type === 'pallet' && d < b) { b = d; p = q; } } // 地图上替套娃柜占位置的那垛钞票换掉
    if (p) { S.heavy.remove(p); p.mesh.removeFromParent(); V.total -= S.take.unit('pallet'); } V.total = Math.max(1, V.total + this.mouth * SUM);
    this.c = { x: W.x, z: W.z, r: 0.72, h: 1.75, on: true, tag: 'doll' }; S.grid.circles.push(this.c); S.refreshPaths(); this._butler();
    S.interact.add({
      x: W.x, z: W.z, y: 2.45, r: 1.95, pri: 0.3, kind: 'doll', doll: W, ic: 'lock', touch: L('拧', 'Turn'), mode: 'hold', ready: (t) => { const k = W.ready(t); t.prog = W.st === 'turn' ? W.turn : 0; t.touch = t.busy || this.can() ? L('拧', 'Turn') : L('停手', 'Wait'); return k; }, down: () => W.down(), hold: (t, dt) => { W.hold(dt); t.prog = W.turn; }, up: (t) => { W.up(); t.prog = 0; }, denied: () => W.denied(),
      alt: { key: 'throw', ic: 'push', verb: L('整个推走', 'Push it all out'), touch: L('推走', 'Push it'), sec: D.pushHold, ready: () => W.canPush(), done: () => W.push() },
    });
    const near = (r) => Math.hypot(S.player.pos.x - W.x, S.player.pos.z - W.z) < r; if (this.first) this.teach = new Teach(S, [
      { title: say(SAID.teach[0]), text: L('他一呼，你一拧，一口气只够拧一道', 'One breath out, one turn, one lock'), when: () => near(3.4), ok: () => this.clicks > 0 },
      { title: say(SAID.teach[1]), text: L('圈变红就松手。错三次他就醒', "Red ring, let go. Three slips and he's up"), when: () => this.clicks > 0 && near(3.4), ok: () => this.clicks > 2 || (this.breath.n > (this.n0 ??= this.breath.n) + 2) },
      { title: say(SAID.teach[2]), text: L('推走一定吵醒他，只值四成', 'Pushing always wakes him, and pays 40%'), when: () => W.layer > 0 && near(3.4), ok: () => W.layer > 1 || W.st === 'gone' || !near(5) },
    ]);
  }
  /** 着地 / 离地：挡路的那个圆 */
  ground(on) { const g = this.S.grid.circles, i = g.indexOf(this.c); if (!on && i >= 0) g.splice(i, 1); this.S.refreshPaths(); }
  /** 地图上巡逻的保安换成老管家；第一次来他在餐厅伺候着，不巡 */
  _butler() {
    const S = this.S, G = S.guards, old = G.list.find((g) => g.kind === 'guard' && g.state === 'patrol'), ch = lean(S, makeButler); if (old) { G.list.splice(G.list.indexOf(old), 1); old.ch.root.removeFromParent(); old.ch.mesh.geometry.dispose(); if (old.fan) { old.fan.mesh.removeFromParent(); old.fan.geo.dispose(); old.fan.mat.dispose(); } }
    const walk = !this.first && old?.way, t = (S.level.map.props || []).find((q) => q[0] === 'dining'), x = t ? S.grid.X(t[1] - 1.5) : this.door.x, z = t ? S.grid.Z(t[2] + 0.1) : this.door.z - 3;
    this.but = walk ? G.spawn('butler', old.x, old.z, { state: 'patrol', way: old.way, ch, inCap: false }) : G.spawn('butler', x, z, { state: 'sleep', ch, inCap: false, yaw: PI2 }); this.serve = !walk; if (this.serve) this.post = { x, z, yaw: PI2 }; ch.root.name = 'butler';
  }
  hud() { const S = this.S; this.sky = new SkyClock(S); S.clockTalk = false; S.hud.replaceClock(this.sky.el, (dt) => this.sky.draw(dt)); }
  start() { this.talk.say(say(SAID.enter), 20); this.talk.t = this.S.t - 5.2; }

  /** 半路松了手的套娃柜：没有万能地牛也能接着推 */
  prompt(t) { const p = this.doll.p; if (!p || t.p !== p || p.loaded || p.held || this.S.player.held) return; t.rd = 1; t.busy = false; t.verb = L('接着推', 'Keep pushing'); t.sub = L('占 4 格车位', 'Takes 4 slots'); }

  // ---------------------------------------------------------------- 错、醒
  /** 错一次：他哼一声翻个身，头上飞走一个 Z。满三次坐起来 */
  slip(why = 'turn') {
    if (!this.asleep || this.errs >= D.err) return false; const S = this.S; this.errs++; sound(S, 'ms_grunt', {}); haptics.feel('thud'); S.engine.shake(0.12); S.bus.emit('boss:slip', { errs: this.errs, why }); if (this.errs >= D.err) { this.wake('slip'); return true; }
    this.boss.roll(); if (this.errs === D.err - 1) this.talk.say(say(SAID.two), 5); return true;
  }
  /** 他醒了。why：slip 错满　push 柜子被推走　dawn 天亮　bell 别处响的铃 */
  wake(why = 'bell') {
    if (!this.asleep) return false; const S = this.S; this.asleep = false; this.why = why; this.doll.bolt(); this.boss.wake(why); this.teach?.stop(); S.mult.clear('clock', 'mansion'); S.bus.emit('boss:woke', { why }); this.talk.q.length = 0; this.talk.t = -1e9; this.talk.say(say(SAID.wake), 10); /* 这一句插队：不能他都追来了电台还在说“他睡着呢” */ if (this.but && this.serve) this.but.ch.fear = true;
    if (!S.alarm && why !== 'dawn' && !(why === 'push' && S.api.chase)) S.ring('chairman'); return true; // 推走的那声铃由断路那套来响；天亮的由钟来响
  }
  clockOut() { this.wake('dawn'); }
  alarm(cause) { this.wake(cause === 'clock' ? 'dawn' : 'bell'); }
  /** 他床边 6 米内的巨响、主卧里的大声，各算错一次。下一帧再算：这会儿扣钟还没扣完 */
  noise(n) { if (this.asleep && this.S.phase === 'play' && ((n.lv >= 3 && this.boss.near(n.x, n.z, D.bedR)) || (n.lv >= 2 && this.room && this.S.areas?.at(n.x, n.z)?.id === this.room))) this.boom = true; }
  opened(n) { if (n === 1) { this.c.r = 1; this.S.refreshPaths(); } if (n === N) this.talk.say(say(SAID.egg), 10); }
  /** 推着柜子撞上盔甲：哐当一声大的，不扣成色 */
  armor(p) {
    const S = this.S, G = S.grid; if (!(this.suits ||= (S.level.map.props || []).filter((q) => q[0] === 'armor').map((q) => ({ x: G.X(q[1]), z: G.Z(q[2]) }))).some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.7)) return false;
    S.audio.play('clank', { vol: 1, rate: 0.8 }); S.audio.play('bump'); S.engine.shake(0.3); S.noise(0, '', _a.set(p.x, 0, p.z), 'bump'); return true;
  }

  // ---------------------------------------------------------------- 董事长、管家
  drive(g, dt, d) { if (g === this.boss?.g) return this.boss.drive(g, dt, d); if (g === this.but) return this._walk(g, dt, d); return null; }
  _walk(g, dt, d) {
    const shown = this.act?.(g, dt); if (shown) return shown; // 进场演出正借着他
    const S = this.S, P = S.player.pos, c = g.ch; POSE.action = 'none'; POSE.lean = 0; g.vx = g.vz = this.serve ? 0 : g.vx; if (g.state === 'ask' || this.serve) g.vz = g.vx = 0;
    if (this.serve) { g.state = 'sleep'; g.x = this.post.x; g.z = this.post.z; const hi = this.asleep && d < D.butler.stay && S.phase === 'play'; c.bow = clamp(c.bow + (hi && g.nod < 1.4 ? dt : -dt) * 3, 0, 0.7); g.nod = hi ? (g.nod || 0) + dt : Math.max(0, (g.nod || 0) - dt * 0.2); g.yaw = dampAngle(g.yaw, hi ? Math.atan2(P.x - g.x, P.z - g.z) : this.post.yaw, 5, dt); return POSE; }
    if (g.state === 'patrol' && !S.alarm && g.see > 0.3 + Math.min(d, 7) * 0.05) { g.state = 'ask'; g.t = 0; g.see = 0; g.fan.mesh.visible = false; S.bus.emit('butler:saw', { n: ++this.saw }); S.ui.floatAt(_a.set(g.x, 2.6, g.z), S.camera, say(SAID.butler), 'info', 1.15); S.audio.play('ahem', { vol: 0.9, rate: 0.85 }); }
    if (g.state === 'ask') { g.yaw = dampAngle(g.yaw, Math.atan2(P.x - g.x, P.z - g.z), 10, dt); c.bow = 0.35 * Math.sin(Math.PI * clamp(g.t / 0.8, 0, 1)); if (g.t >= D.butler.ask) { c.bow = 0; if (S.alarm) { g.state = 'patrol'; S.guards.wake(g); } else S.guards.spot(g); } return POSE; } return null;
  }
  /** 谁碰着床上那位（闪光弹、砸过来的钱袋、撞过去的推车）：吓醒，不是放倒 */
  guard(g, what) { if (what === 'down' && g === this.boss?.g && this.asleep) { g.stun = 0; g.y = g.vy = g.vx = g.vz = 0; g.state = 'sleep'; this.jolt = true; } }
  grabbed(g) { if (g === this.boss?.g && this.doll.layer >= 4) this.boss._cry(SAID.teeth, 1.4); }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, live = S.phase === 'play', P = S.player; if (this.jolt) { this.jolt = false; this.wake('bell'); } this.loud = Math.max(0, this.loud - dt); if (this.boom) { this.boom = false; if (this.loud <= 0 && live) { this.loud = D.loud; this.slip('noise'); } }
    if (this.asleep) for (let k = dt; k > 1e-6; k -= 0.1) this._breathe(Math.min(0.1, k), live); this.boss.breath = this.view.breath; this.doll.update(dt); this.boss.update(dt);
    if (live) {
      if (this.asleep) S.mult.set('clock', 'mansion', P.running && P.speed > 1 ? D.run : 1); S.light.sky(clamp((1 - S.time / S.run.time - 0.35) / 0.65, 0, 1)); this.talk.update(); this.teach?.update(dt);
      if (this.asleep && !S.alarm) { if (S.cam.lay === 'p' && Math.hypot(P.pos.x - this.doll.x, P.pos.z - this.doll.z) < D.seeR) S.cam.lz += D.see[S.hud.e.radio.hidden ? 0 : 1] * 2.2 * dt; /* 2.2 是镜头自己往回收的快慢，正好停在那么远 */ if (S.time <= D.bird && !this.told.bird) { this.told.bird = true; this._birds(); } if (S.time <= D.jiggle) { const n = Math.ceil(S.time); if (n !== this.told.tick) { this.told.tick = n; S.audio.play('ticktock', { vol: 0.5, rate: 1.2 }); if (n === 6) this._birds(); } } }
    }
    this.view.update(dt);
  }
  _breathe(dt, live) {
    const b = this.breath, S = this.S, w = b.left; if (b.update(dt) && !this.quiet) sound(S, b.phase === 'out' ? 'ms_out' : 'ms_in', { vol: this._hear() }); // 全屋听得到，越近越响
    if (live && b.phase === 'out' && w > D.tick && b.left <= D.tick && this.boss.near(S.player.pos.x, S.player.pos.z, 7)) haptics.feel('tick');
  }
  _hear() { const p = this.S.player.pos; return clamp(1.15 - Math.hypot(p.x - this.bed.x, p.z - this.bed.z) / 24, 0.22, 1); }
  /** 天快亮了：窗外几声鸟叫。专门的 ms_bird 做好以前拿短哨吹快了顶上 */
  _birds() { const own = hasSound('ms_bird'); [0, 0.22, 0.38, 1.1, 1.26].forEach((t, i) => (own ? sound(this.S, 'ms_bird', { vol: 0.7, rate: 1 + (i % 3) * 0.12, delay: t }) : this.S.audio.play('whistle1', { vol: 0.22, rate: 2.1 + (i % 3) * 0.25, delay: t }))); }
  leave(ok) { this.teach?.stop(); const n5 = this.S.run.cargo.some((c) => c.type === 'nest5'); this.S.run.mansion = { ok: !!ok, asleep: this.asleep, why: this.why, errs: this.errs, layer: this.doll.layer, pushed: this.doll.st === 'gone', butler: this.saw, nest5: n5, hits: this.boss.hits || 0 }; }
  dispose() { this.boss?.dispose(); this.view?.dispose(); this.S.mult?.clear('clock', 'mansion'); }
}
