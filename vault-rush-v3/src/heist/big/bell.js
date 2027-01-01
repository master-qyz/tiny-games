// 大活二 · 金铃铛（储蓄银行）：一走就响，除非先把它的舌头堵住。教：先准备再动手
// 塞：扛着钱袋点一下塞一袋，背包里有钞票点一下塞十捆，按住才是抱起来（一抱可能就响，不能手滑）；塞进去的真的跟着走，到家照付，不占车位。走着会漏，走快了漏得更凶，撞墙漏一大截，放下不漏，随时能放下再塞。
// 堵不到一半开始叮当（一声一声扣安静时间），快空了就一路响。不塞直接抱走也行：当场响铃，纯追逐。被扑第一下，它扣在保安头上。数在 tune/story.js 的 BIG.bell
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { clamp, damp, dampAngle, h, money } from '../../core/util.js';
import { icon } from '../../ui/icons.js';
import { catPart, PART_FORM } from '../../art/goldcat.js';
import { BigJob } from './base.js';
import './big.css';

const PI = Math.PI, AHEAD = 0.66, UP = 0.94, LIE = 0.5, TILT = -0.75, DOCK = 2.4, PACK = 10, HAT = 1.1, HAND = 0.6; // 抱着时球心在身前多远、多高；放在地上球心多高、嘴往上翻多少；离车尾几米能直接装；一下塞几捆；在保安头上扣几秒；没按跑键时走到最快的几成算“慢走”
const OUT = [[0, -0.4, 0.2, 0.3], [-0.19, -0.36, 0.14, -0.5], [0.19, -0.36, 0.14, 0.7], [-0.08, -0.4, -0.08, 1.2], [0.1, -0.31, 0.32, -0.2]]; // 塞进去的钞票从铃口露出来的几捆：[x, y, z, 转]
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
/** HUD 上那只小铃铛：剖开的样子，里头的钱堆多高就是塞了多少 */
const CUT = '<svg viewBox="0 0 34 34"><defs><clipPath id="bell-cut"><path d="M17 4a12.500 12.500 0 0 0-9 21.200h18A12.500 12.500 0 0 0 17 4z"/></clipPath></defs><g clip-path="url(#bell-cut)"><rect class="in" x="2" y="2" width="30" height="26"/><g class="pack"><rect class="m1" x="2" y="4" width="30" height="26"/><path class="m2" d="M2 9h30M2 14h30M2 19h30M2 24h30M10 4v5M22 9v5M12 14v5M24 19v5"/></g></g><path class="rim" d="M17 4a12.500 12.500 0 0 0-9 21.200M17 4a12.500 12.500 0 0 1 9 21.200M5 26h7.500M21.500 26H29"/><circle class="loop" cx="17" cy="3.200" r="2"/><path class="tg" d="M17 12v13"/><circle class="tb" cx="17" cy="28" r="3"/></svg>';

export default class BigBell extends BigJob {
  static part = 'bell'; static icon = 'gold'; static push = false;
  make() {
    const S = this.S, T = this.T, B = this; this.model = catPart('bell'); this.box.add(this.model.root); this.model.root.position.y = HAND; this.model.root.rotation.order = 'YXZ'; this.model.light('gold', 1.2);
    /** fill 塞了几成；stuffed 塞在里头的货 [{ it, h 露在外面的那捆 }]；st：tongue 顺着舌头滑下来 | set 放着 | held 抱着 | helm 扣在保安头上 | roll 弹下来滚到脚边 */
    this.fill = 0; this.stuffed = []; this.loss = 0; this.st = 'tongue'; this.sT = 0; this.at = new THREE.Vector3(); this.rx = 0; this.yaw = this.spot.yaw; this.liftT = 0; this.from = new THREE.Vector3(); this.fastT = 0; this.bumpT = 0; this.jT = 0; this.dogT = 0; this.sw = 0; this.swV = 0; this.busyT = 0; this.told = 0; this.hat = null; this.hum = 0;
    this.c = { x: 0, z: 0, r: T.r, h: 1, on: false, tag: 'heavy' }; S.grid.circles.push(this.c);
    this.grip = S.interact.add({
      x: 0, z: 0, y: 1.6, r: 1.45, pri: 0.3, kind: 'big', ic: 'bag', mode: 'tap', ready: (t) => B._ready(t),
      down: (t) => { t.prog = 0; if (t.mode === 'tap') B._tap(); }, up: (t, held) => { t.prog = 0; if (t.mode === 'dual' && held < 0.25) B._tap(); },
      hold: (t, dt, held = 0) => { if (t.mode === 'tap' || (t.mode === 'dual' && held < 0.25)) return; t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / 0.35; S.player.act('grab', 0.1); if (t.prog >= 1) B._lift(); },
    });
    this._spare();
  }
  /** 门边固定放一袋金币：背包空空走到这儿的人，也有东西可塞。照平常的钱袋卖 */
  _spare() {
    const S = this.S, q = this.spot, F = S.grid.distField(q.fx + q.dx * 1.2, q.fz + q.dz * 1.2, 0.42); if (S.items.loose.some((l) => l.type === 'coin' && S.grid.dist(F, l.x, l.z) < 6)) return; // 几步路里本来就有
    for (const s of [1, -1]) for (const [f, k] of [[0.7, 2.4], [1.6, 2.6], [2.6, 2.4], [3.6, 1.8], [4.4, 0.8]]) { // 离铃铛放下的地方两米开外，伸手不会摸错
      const x = q.fx + q.dx * f + q.dz * k * s, z = q.fz + q.dz * f - q.dx * k * s; _a.set(x, 0, z); if (S.grid.resolve(_a, 0.45, { circles: false }) || !(S.grid.dist(F, x, z) < 6)) continue;
      this.spare = S.items.drop(S.take.lay('coin', { kind: 'sack', how: 'cat', room: S.areas?.at?.(x, z)?.id ?? null, x, z }), x, 0, z, 0, 0, 0, { rest: true, hold: 0 }); return;
    }
  }
  hud() { this.chip = h('span.hh-chip.bell', { hidden: true }, h('span.bell-cut', { html: CUT }), (this.txt = h('b.num'))); this.pack = this.chip.querySelector('.pack'); this.S.hud.slot('mid').append(this.chip); }
  out() { this.st = 'tongue'; this.sT = 0; this.S.audio.play('belljing', { vol: 1 }); this.swV = 5; }

  // ---------------------------------------------------------------- 塞
  /** 背包里有几捆钞票能塞 */
  _paper() { let n = 0; for (const b of this.S.player.bag) if (b.type === 'cash') n++; return n; }
  /** 还差几捆塞满 */
  _need() { return Math.ceil((1 - this.fill) * this.T.need.cash - 0.02); }
  _ready(t) {
    if ((this.phase !== 'out' && this.phase !== 'rest') || this.st !== 'set') return 0; const S = this.S, P = S.player, H = P.held, need = this._need(); t.val = 0; t.busy = t.auto = false; t.sub = ''; t.ic = 'bag';
    if (H?.kind === 'sack') { if (P.charge > 0 || H.lift) return 0; t.verb = L('塞一袋钱进去', 'Stuff the sack in'); t.touch = L('塞钱', 'Stuff'); if (need > 0) return 1; t.verb = L('塞满了', 'Stuffed full'); t.sub = L('把手空出来，抱起来就走', 'Free your hands, then lift it'); return 2; }
    if (H) { t.busy = true; t.verb = L('手里占着', 'Paws full'); t.sub = L('先把手空出来', 'Empty your hands first'); return 2; }
    const n = Math.min(PACK, need, this._paper()), quiet = this.fill >= this.T.warn || this.rung; t.ic = 'gold'; t.mode = 'hold'; t.auto = true; t.verb = L('抱起铃铛', 'Lift the bell'); t.touch = L('抱起', 'Hug');
    if (n > 0) { t.mode = 'dual'; t.touch = L('塞/抱', 'Stuff'); t.tap = L(`塞 ${n} 捆钞票`, `Stuff ${n} bundles in`); return 1; }
    t.sub = this.rung ? '' : this.fill < this.T.loud ? L('舌头没堵住，一抱就响', 'Nothing in it. It rings the moment you lift it') : quiet ? L('堵住了，慢点走就不响', 'Muffled. Walk slow and it stays quiet') : L('没堵严，会叮当响', 'Half stuffed. It will jingle'); return 1;
  }
  _tap() { if (this.busyT > 0) return; if (this.S.player.held?.kind === 'sack') return this._sack(); const n = Math.min(PACK, this._need(), this._paper()); if (n > 0) this._cash(n); }
  _sack() {
    const S = this.S, P = S.player, H = P.held, q = H.h.pop(); if (!H.h.length) P.held = null; this.busyT = 0.35; P.act('throw', 0.3); P.ch.anchors.shoulder.getWorldPosition(_a); const e = { it: q.it, h: q.h, fly: true }; this.stuffed.push(e); this._add(1 / this.T.need.sack);
    S.items.launch(q.h, _a, (o) => o.copy(this.at), { dur: 0.32, arc: 0.7, spin: 0.4, done: () => { e.fly = false; this._in(); } });
  }
  _cash(n) {
    const S = this.S, P = S.player, list = P.bag.filter((b) => b.type === 'cash').sort((a, b) => S.take.worth(a) - S.take.worth(b)).slice(0, n); this.busyT = 0.4; P.act('grab', 0.4); P.back(_a);
    list.forEach((it, i) => { P.unstow(P.bag.indexOf(it)); const e = { it, h: S.items.make('cash', it), fly: true }; this.stuffed.push(e); S.items.launch(e.h, _a, (o) => o.copy(this.at), { dur: 0.26, arc: 0.6, delay: i * 0.024, done: () => { e.fly = false; if (this._shown() > OUT.length) { S.items.kill(e.h); e.h = null; } if (i === list.length - 1) this._in(); } }); }); this._add(n / this.T.need.cash);
  }
  _shown() { let n = 0; for (const e of this.stuffed) if (e.h && !e.fly && e.it.type === 'cash') n++; return n; }
  _add(k) { const was = this.fill; this.fill = Math.min(1, this.fill + k); if (this.fill >= this.T.warn) this.told &= ~1; this.S.floatP(this.fill > 0.97 ? L('塞满了，一点声都没有', 'Stuffed full. Not a sound') : L(`塞了 ${Math.round(this.fill * 100)}%`, `${Math.round(this.fill * 100)}% stuffed`), this.fill >= this.T.warn ? 'good' : 'info', 1); if (was < 0.97 && this.fill >= 0.97) this.full = true; }
  _in() { const S = this.S; S.audio.play('bellstuff', { rate: 0.9 + this.fill * 0.25 }); this.swV *= 0.2; S.puff(this.at, 2); if (this.full) { this.full = false; S.audio.play('stepdone', { vol: 0.6 }); S.hud?.kick?.(this.chip, 'stamp'); } }
  /** 漏掉 k：掉够一捆的量，就真掉一捆在身后，捡回来还能再塞 */
  _leak(k) {
    const S = this.S, was = this.fill; if (!(was > 0)) return; this.fill = Math.max(0, was - k); this.loss += was - this.fill; const u = 1 / this.T.need.cash;
    while (this.loss >= u) {
      this.loss -= u; const i = this.stuffed.findLastIndex((e) => e.it.type === 'cash' && !e.fly); S.fx.emit('coin', _a.copy(this.at).setY(this.at.y - 0.3), 3, { speed: 1.4, up: 1 }); if (i < 0) continue; // 只塞了钱袋：掉的是金币，袋子还在里头
      const e = this.stuffed.splice(i, 1)[0], P = S.player, x = P.pos.x - Math.sin(P.yaw) * 0.5, z = P.pos.z - Math.cos(P.yaw) * 0.5; S.carry._drop(e.it, 'bump', x, 0.5, z, 0, 1, 0, { h: e.h || undefined, hold: 1.4 });
    }
    if (was >= this.T.warn && this.fill < this.T.warn && !this.rung) { S.floatP(L('漏了，开始响了！放下再塞', "It's leaking! Set it down and stuff it"), 'bad', 1.05); S.hud?.kick?.(this.chip, 'no'); }
  }

  // ---------------------------------------------------------------- 抱起、走、放下
  _lift() {
    const S = this.S, P = S.player; if (P.held || this.st !== 'set') return; S.cancelBusy(); this.st = 'held'; this.liftT = 1; this.from.copy(this.at); this.fastT = 0; this._solid(false); S.audio.play('bellup');
    this.hands({ pose: 'two', heft: Math.max(0, (P.st.moveSpeed / this.T.v - 1) / 0.0105) }); this.swV += 3; if (!this.rung && this.fill < this.T.loud) this.bell('loud');
  }
  move(dt, mx, mz, run) {
    const T = this.T, S = this.S, m = Math.min(1, Math.hypot(mx, mz)), kb = S.input.device === 'kbm', fast = m > 0.1 && (run || (!kb && m > 0.92)), v = this.rung || run || !kb ? T.v : T.v * 0.84, sp = this.stroll(dt, mx, mz, v, 0.54); // 键盘：不按跑键就是慢走；摇杆：推多少走多快
    this.fastT = fast ? this.fastT + dt : Math.max(0, this.fastT - dt * 2); if (sp > 0.5) this._leak((this.fastT > 1.5 || (kb && run) ? T.leak.rush : T.leak.walk) * dt); return sp;
  }
  bump(v) { const S = this.S; if (this.bumpT > 0 || v < 2.3) return; this.bumpT = 0.6; this.swV += 5; S.audio.play('bellbump', { vol: clamp(v / 4, 0.5, 1) }); S.engine.shake(0.2); S.hud.flash(); if (this.fill > 0) S.floatP(L('撞漏了！', 'Bumped some loose!'), 'bad', 0.95); this._leak(this.T.leak.bump); }
  act() {
    const S = this.S; if (this.tail() < DOCK) { this.home(); return; }
    S.audio.play('deny', { vol: 0.5 }); S.floatP(this.fill < 0.97 && (this._paper() || S.items.nearest(this.pos.x, this.pos.z, 4, (l) => l.type === 'coin')) ? L('先放下，再往里塞', 'Set it down first, then stuff it') : L('抱稳了，送上车', 'Hold tight. Get it to the van'), 'info', 0.9);
  }
  keys() { return { action: this.tail() < DOCK ? [L('装上车', 'Load It'), 'tab_van'] : [L('抱稳', 'Hold on'), 'gold', true], throw: [L('放下', 'Drop'), 'toss'] }; }
  hint() { return L('{throw} 轻轻放下', '{throw} Set it down'); }
  /** 离了手：放在身前的地上，铃口朝着镜头，看得见里头塞了什么 */
  lay(how) {
    const S = this.S, P = S.player.pos, y = S.player.yaw; if (how === 'hit') return; this.from.copy(this.at); this.liftT = 1; _a.set(P.x + Math.sin(y) * 0.85, 0, P.z + Math.cos(y) * 0.85); if (!S.grid.los(P.x, P.z, _a.x, _a.z, 0.3)) _a.set(P.x, 0, P.z); S.grid.resolve(_a, this.T.r + 0.04, { self: this.c }); this.pos.copy(_a);
    this.st = 'set'; S.audio.play('bellset', { vol: how === 'put' ? 0.8 : 1 }); this.swV += how === 'put' ? 1.5 : 5; this._solid(true);
  }
  _solid(on) { if (this.c.on === on) return; this.c.x = this.pos.x; this.c.z = this.pos.z; this.c.on = on; this.S.refreshPaths(); }

  // ---------------------------------------------------------------- 被扑：扣在他头上
  hit(g) {
    if (!this.shield) return false; this.shield = 0; const S = this.S, P = S.player, J = this.T.helm; S.guards.down(g, J + HAT, 'free', 0, 0, 0); P.inv = Math.max(P.inv, 1.4); this.drop('hit'); this.phase = 'rest'; this.st = 'helm'; this.hat = { g, t: 0 }; this.from.copy(this.at); this.swV += 9;
    S.audio.play('bellhelm'); S.hitStop(0.1); S.hud.flash(); S.engine.shake(0.4); S.ui.floatAt(_b.set(g.x, 2.5, g.z), S.camera, L('嗡——', 'BONNNG'), 'gold', 1.6); S.floatP(L('扣在他头上了！', 'Wear this!'), 'good', 1.15); return true;
  }
  _helm(dt) {
    const S = this.S, H = this.hat, g = H.g, P = S.player.pos; H.t += dt; const u = Math.min(1, H.t / 0.12);
    if (this.st === 'helm') { _b.set(g.x, g.y + 1.12 + Math.sin(H.t * 40) * 0.012, g.z); this.at.lerpVectors(this.from, _b, u); this.yaw = g.yaw; this.rx = damp(this.rx, 0, 20, dt); if (H.t < HAT) return; this.st = 'roll'; H.t = 0; this.from.copy(this.at); const dx = g.x - P.x, dz = g.z - P.z, l = Math.hypot(dx, dz) || 1; this.pos.set(P.x + (dx / l) * 0.8, 0, P.z + (dz / l) * 0.8); if (!S.grid.los(P.x, P.z, this.pos.x, this.pos.z, 0.3)) this.pos.set(P.x, 0, P.z); S.grid.resolve(this.pos, this.T.r + 0.04, { self: this.c }); S.audio.play('bellroll'); return; }
    const k = Math.min(1, H.t / 0.6); this.at.set(this.from.x + (this.pos.x - this.from.x) * k, LIE + (this.from.y - LIE) * (1 - k) ** 2 + Math.abs(Math.sin(k * PI * 2)) * 0.28 * (1 - k), this.from.z + (this.pos.z - this.from.z) * k); this.rx = k * (TILT + PI * 2); this.swV += dt * 20;
    if (k >= 1) { this.rx = TILT; this.st = 'set'; this.liftT = 0; this.hat = null; this._solid(true); S.audio.play('bellset'); S.puff(this.pos, 4); }
  }

  // ---------------------------------------------------------------- 每帧
  tick(dt) {
    const S = this.S, P = S.player, T = this.T; this.bumpT = Math.max(0, this.bumpT - dt); this.busyT = Math.max(0, this.busyT - dt); this.liftT = Math.max(0, this.liftT - dt * 4.5); const u = this.liftT * this.liftT;
    if (this.st === 'tongue') { const q = this.spot, k = Math.min(1, (this.sT += dt / 0.65)); this.door.along(0.2 + 0.8 * k * k, _b); this.pos.set(q.x + q.dx * (_b.z + 0.32 * k), 0, q.z + q.dz * (_b.z + 0.32 * k)); this.at.set(this.pos.x, _b.y + LIE - 0.06 * k, this.pos.z); this.rx = TILT * k; if (k >= 1) { this.st = 'set'; this.liftT = 0; S.audio.play('bellset'); S.puff(this.pos, 4); this._solid(true); S.ui.toast(L('先往铃口里塞钱，塞严了再抱', 'Stuff money in its mouth before you lift it'), 'info', 3200); } }
    else if (this.st === 'held') {
      const up = clamp(-Math.cos(P.yaw) * 1.5, 0, 1), sx = Math.sin(P.yaw), sz = Math.cos(P.yaw), bob = Math.sin(S.t * 11) * 0.022 * Math.min(1, P.speed / 2); _b.set(P.pos.x + sx * AHEAD, UP + up * 0.42 + bob, P.pos.z + sz * AHEAD); this.at.lerpVectors(_b, this.from, u); this.at.y += Math.sin(this.liftT * PI) * 0.2;
      this.pos.set(this.at.x, 0, this.at.z); this.yaw = dampAngle(this.yaw, P.yaw, 16, dt); this.rx = damp(this.rx, -0.22, 12, dt); this._ringing(dt);
    }
    else if (this.st === 'set') { _b.set(this.pos.x, LIE, this.pos.z); this.at.lerpVectors(_b, this.from, u); this.rx = damp(this.rx, TILT, 14, dt); this.yaw = dampAngle(this.yaw, 0, 8, dt); }
    else if (this.hat) this._helm(dt);
    // 舌头：一只摆，塞得越满越摆不动
    const free = 1 - this.fill, kick = this.st === 'held' ? P.speed * 3.4 * Math.sin(S.t * 10.5) : 0; this.swV += (kick * free - this.sw * 46 - this.swV * (1.6 + this.fill * 9)) * dt; this.sw = clamp(this.sw + this.swV * dt, -0.62, 0.62);
    this.pose(); this._gauge(); const on = this.st === 'held' && P.speed > 0.5 && this.fill < T.loud ? 1 : 0; if (on !== this.hum) { this.hum = on; S.audio.loop('bellrun', on * 0.7); }
  }
  /** 走着响不响：半满以下一声一声叮当，快空了一路响。警犬在的那几晚，再满一点它也听得见 */
  _ringing(dt) {
    const S = this.S, T = this.T, P = S.player; if (P.speed < 0.6) return; if (this.fill < T.loud) { if (!this.rung) { S.floatP(L('一路响！', 'It won\'t stop ringing!'), 'bad', 1.2); this.bell('loud'); for (const g of S.guards.list) S.guards.wake(g); } return; }
    if (this.fill < T.warn) { if ((this.jT -= dt) <= 0) { this.jT = 0.75 + this.fill; this.swV += 4; S.audio.play('belljing', { vol: 0.9 - this.fill }); this.dogT = 1; S.noise(this.rung ? 0 : 0.5, this.rung ? '' : L('叮当', 'Jingle'), this.pos, 'jingle'); } }
    else if (this.fill < 0.7 && (this.dogT -= dt) <= 0) { this.dogT = 1.1; if (S.guards.list.some((g) => g.kind === 'dog')) { S.audio.play('belljing', { vol: 0.25 }); S.noise(0, '', this.pos, 'jingle'); } }
  }
  /** 露在铃口的那几捆、那一袋，跟着铃铛转 */
  pose() {
    const r = this.model.root; this.box.position.set(this.at.x, this.at.y - HAND, this.at.z); this.box.rotation.set(0, 0, 0); r.rotation.set(this.rx, this.yaw, this.sw * 0.16); this.model.tongue(this.sw, this.st === 'set' ? 0.12 : 0); this.grip.x = this.pos.x; this.grip.z = this.pos.z;
    _m.makeRotationFromEuler(_e.set(this.rx, this.yaw, 0)); let n = 0, k = 0; const I = this.S.items;
    for (const e of this.stuffed) { if (!e.h || e.fly) continue; const s = e.it.type === 'cash' ? OUT[n++] : null; if (e.it.type === 'cash' && !s) continue; if (s) _a.set(s[0], s[1], s[2]); else _a.set(0, -0.27 + k++ * 0.1, 0.12); _a.applyMatrix4(_m).add(this.at); if (s) I.place(e.h, _a.x, _a.y - 0.05, _a.z, this.yaw + s[3], this.rx + 0.5, s[3] * 0.4, 1.15); else I.place(e.h, _a.x, _a.y - 0.18, _a.z, this.yaw + 0.4, this.rx + 0.6, 0.2, 0.95); }
  }
  _gauge() {
    const c = this.chip, on = this.phase !== 'home' && this.phase !== 'wait' && this.phase !== 'open' && !this.rung && !this.S.alarm; if (!c) return; /* 铃都响了，堵没堵住不要紧了 */ if (c.hidden === on) c.hidden = !on; if (!on) return; const f = Math.round(this.fill * 50) / 50, T = this.T, lv = f >= T.warn ? 0 : f >= T.loud ? 1 : 2; if (this.gf === f && this.gl === lv) return; this.gf = f; if (this.gl !== lv) { this.gl = lv; c.dataset.lv = lv; }
    this.pack.style.transform = `translateY(${((1 - f) * 25).toFixed(1)}px)`; this.txt.textContent = lv === 2 ? (f > 0 ? L('快空了', 'Nearly empty') : L('没堵住', 'Unstuffed')) : lv ? L(`在响 ${Math.round(f * 100)}%`, `Jingling ${Math.round(f * 100)}%`) : L(`堵住 ${Math.round(f * 100)}%`, `Muffled ${Math.round(f * 100)}%`);
  }

  // ---------------------------------------------------------------- 上车
  home() {
    if (this.phase === 'home') return; const S = this.S, list = this.stuffed.splice(0); this.st = 'home'; _b.copy(this.at); super.home(); let sum = 0; const V = S.van.at;
    for (const e of list) { e.it.slots = 0; const r = S.van.load(e.it, { from: _b.set(V.x, 1.6, V.rear + 0.8), h: e.h || undefined, dur: 0.45, arc: 0.8 }); if (r) sum += r.net; else if (e.h) S.items.kill(e.h); } // 它自己带来的钱，不占车位
    if (sum > 0) { S.floatV(`+${money(sum,true)}`, 'good', 1.15); S.audio.play('total', { vol: 0.6 }); } this.S.audio.loop('bellrun', 0); this.hum = 0; if (this.chip) this.chip.hidden = true; this._solid(false);
  }
  roof() { const R = PART_FORM.bell.roof, r = this.model.root; r.position.set(0, R.y, 0); r.rotation.set(0, 0, 0); this.model.tongue(0, 0); }
  dispose() { super.dispose(); this.S.audio.loop('bellrun', 0); this.model?.dispose(); this.chip?.remove(); }
}
