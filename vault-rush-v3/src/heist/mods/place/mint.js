// 吞金印钞厂：按一下红钮就开印，越印越快，十六到三十秒之间一定卡纸。卡以前按停，这一卷的钱全归你，滚筒里压着的那一摞也整摞吐出来：停得越晚越厚，等到冒烟就厚得多；前两卷都停准了，最后一卷翻倍；
//   卡了，那一摞全搅成纸片，当晚往后印的都是花票，只值三成。看懂报信、敢多等一步的人，多赚的主要就是这一摞。
//   机器：off ─按→ spin（1.5 秒）→ run ─按→ change（换纸 4 秒）→ off；run 到了卡纸那一秒 → jam（1.6 秒）→ limp（本卷剩下的，一秒最多一捆）→ change
//         三卷用完 → empty。刚按下去还没转起来、或者才印了一两秒就再按：退回 off，不算用掉一卷（手快连点不白扔）。卡过以后再开也是 limp，不会再卡，也不再报信。
//   三步报信分得很开：抖（机身晃、指针乱跳、满屋哐哐响）→ 冒烟（烟囱白烟变黑）→ 变尖（指针进红区、红钮狂闪、机器声跳一档）。
// 印好的砖走 belt.js 那条传送带，样子在 mintView.js，数字在 tune/special.js 的 PRESS，一块值多少在 game/special.js 的 brickOf（跟着车厢格数涨）。
import * as THREE from 'three';
import { faceValue } from '../../../data/loot.js';
import { L } from '../../../i18n.js';
import { SAY } from '../../../data/special.js';
import { brickOf } from '../../../game/special.js';
import { PRESS } from '../../../data/tune.js';
import { haptics } from '../../../core/haptics.js';
import { clamp } from '../../../core/util.js';
import { PRESS_AT } from '../../../art/special/mint.js';
import { Belt, Foreman } from './belt.js';
import { MintView } from './mintView.js';
import { Talk, Teach, say, sound } from './kit.js';

const R = PRESS, SAID = SAY.mint, JAM = 1.6, _v = new THREE.Vector3(); // JAM 喷纸片喷几秒
const WARN = ['shake', 'smoke', 'shrill'], CRY = [1.4, 1.6, 1.05]; // 每一步隔几秒叫一声

/** 印钞机的规则：不碰画面和声音，出了什么事叫 on(名字, 值)。plan 三卷纸各第几秒 { shake, smoke, shrill, jam } */
export class Press {
  constructor(plan, on = () => {}) { this.plan = plan; this.on = on; this.roll = 0; this.st = 'off'; this.t = 0; this.k = 0; this.acc = 0; this.warn = 0; this.junk = false; this.made = 0; this.stops = 0; this.jams = 0; this.due = 0; this.dueT = 0; this.clean = 0; }
  /** 机器在走纸 */
  get running() { return this.st === 'run' || this.st === 'limp'; }
  /** 每秒几捆 */
  get rate() { if (!this.running) return 0; const v = Math.min(R.cap, R.base * 2 ** Math.floor(this.t / R.every)); return this.st === 'limp' ? Math.min(R.limp, v) : v; }
  /** 第几档：0 停着，1～5 */
  get gear() { return this.running ? Math.round(Math.log2(this.rate / R.base)) + 1 : 0; }
  /** 前面几卷都停准了，轮到最后一卷 */
  get jackpot() { return this.roll === R.rolls - 1 && this.clean === this.roll; }
  /** 这会儿按停，滚筒里那一摞能整摞吐出几块 */
  get drum() { return this.st === 'run' ? R.drum[this.warn] * (this.jackpot ? R.last : 1) : 0; }
  /** 这一卷还剩几成纸 */
  get paper() { return this.running || this.st === 'jam' ? clamp(1 - this.t / R.roll, 0, 1) : this.st === 'change' ? 0 : 1; }
  go(st) { this.st = st; this.k = 0; }
  /** 按一下红钮：start 开了　stop 停了　cancel 还没转起来就反悔　null 这会儿按不动 */
  press() {
    if (this.st === 'off') { this.go('spin'); this.t = 0; this.warn = 0; return 'start'; } if (this.st === 'spin') { this.go('off'); return 'cancel'; }
    if (!this.running) return null; if (this.t < R.regret) { this.go('off'); return 'cancel'; } const good = this.st === 'run', n = this.drum; if (good) { this.stops++; this.due += n; if (n) this.clean++; } const e = { roll: this.roll, t: this.t, good, n }; this._done(); this.on('stop', e); return 'stop';
  }
  /** 这一卷到此为止 */
  _done() { this.warn = 0; this.roll++; this.go(this.roll >= R.rolls ? 'empty' : 'change'); if (this.st === 'empty') this.on('empty'); }
  /** 一帧太长就拆开走，卡顿的时候不会多印 */
  update(dt) { for (let left = dt; left > 1e-6; left -= 0.1) this._step(Math.min(0.1, left)); }
  _step(dt) {
    this.k += dt; if (this.due > 0 && (this.dueT -= dt) <= 0) { this.due--; this.dueT = R.gap; this.made++; this.on('brick', 'brick'); } if (this.st === 'spin') { if (this.k >= R.spin) this.go(this.junk ? 'limp' : 'run'); return; } if (this.st === 'change') { if (this.k >= R.change) this.go('off'); return; }
    if (this.st === 'jam') { this.t += dt; if (this.k >= JAM) { if (this.t >= R.roll) this._done(); else this.go('limp'); } return; } if (!this.running) return;
    this.acc += this.rate * dt; this.t += dt; while (this.acc >= R.brick) { this.acc -= R.brick; this.made++; this.on('brick', this.junk ? 'junk' : 'brick'); }
    if (this.st === 'run') { const q = this.plan[this.roll]; while (this.warn < 3 && this.t >= q[WARN[this.warn]] && this.t < q.jam) this.on('sign', WARN[this.warn++]); if (this.t >= q.jam) { this.junk = true; this.jams++; this.warn = 0; this.go('jam'); this.on('jam', { roll: this.roll }); return; } }
    if (this.t >= R.roll) { const roll = this.roll; this._done(); this.on('spent', { roll }); }
  }
}

export default class Mint {
  static order = 100;
  constructor(S) {
    const sp = S.run.sp || {}, m = S.level.map.press, G = S.grid; this.S = S; this.first = sp.first !== false; this.at = { x: G.X(m.at[0]), z: G.Z(m.at[1]) }; this.btn = { x: G.X(m.stop[0]), z: G.Z(m.stop[1]) }; this.talk = new Talk(S); this.cry = 0; this.told = new Set(); this.last = null; this.unit = faceValue(brickOf(S.run.stats.vanSlots), S.run.notes); // 一块砖的底价：跟着车厢格数走
    const plan = sp.rolls || Array.from({ length: R.rolls }, () => ({ shake: 13, smoke: 17, shrill: 21, jam: 24 })); this.press = new Press(plan, (e, v) => this['_' + e]?.(v)); const o = PRESS_AT.out; this.belt = new Belt(S, { x: this.at.x + o[0], y: o[1], z: this.at.z + o[2] }); this.man = new Foreman(S, this.belt); this.way = { x: this.belt.lever.x, z: this.belt.lever.z, ic: 'gear' }; this.point = R.point; this.flop = 0; const M = this;
    S.mods.provide('belt', { get dir() { return M.belt.dir; }, put: (it) => M.belt.put(it), pile: () => M.belt.pile(), press: { get st() { return M.press.st; }, get t() { return M.press.t; }, get warn() { return M.press.warn; } } });
    S.bus.on('loaded', (c) => { if ((c.type !== 'brick' && c.type !== 'junk') || !c.base) return; S.van.base -= c.base; c.base = 0; S.run.clear = S.clearRatio(); }); // 现印的不是搬空的：不算进“搬空几成”
  }
  build() {
    const S = this.S, B = this.btn; this.belt.build(); this.man.build(); this.view = new MintView(this); this._button(); this._lever(); if (!this.first) return;
    const P = this.press, near = (o, r) => Math.hypot(S.player.pos.x - o.x, S.player.pos.z - o.z) < r; this.teach = new Teach(S, [
      { title: say(SAID.teach[0]), text: L('越印越快，印好的自己送到大门口', 'It gets faster. The belt takes the cash to the door'), when: () => near(B, 6), ok: () => P.running || P.roll > 0 },
      { title: say(SAID.teach[1]), text: L('先抖，再冒烟，叫得刺耳就快卡了。停得越晚，多吐得越多；卡了只值三成', 'Shaking, then smoke, then a shriek. The later you stop, the bigger the bonus. Jam it and prints pay 30%'), when: () => P.warn > 0 && ((this.was = P.stops), true), ok: () => P.stops > this.was }, // 只有按停了才打勾；卡了走 _flop
      { title: say(SAID.teach[2]), text: L('工头把传送带倒过来了，钱在往回走', 'The foreman threw it in reverse. The cash is going back'), when: () => this.belt.dir < 0, ok: () => this.belt.dir > 0 },
    ]);
  }

  /** 教学第二步没按停，卡了：不打勾，换一句话挂几秒就收，接着等第三步 */
  _flop() {
    const T = this.teach, S = this.S; if (!T || T.i !== 1) return; T.i = 2; if (!T.on) return; T.on = false; this.flop = R.flop;
    S.hud.tut({ n: 2, total: 3, title: L('卡了，下一卷早点按', 'Jammed. Stop it sooner next time'), text: L('今晚往后印的只值三成。下回再来，机器就修好了', "Tonight's prints pay 30% from here. It'll be fixed next visit") });
  }
  /** 教学票往前走一步 */
  _teach(dt) {
    const T = this.teach; if (!T) return; if (this.flop > 0) { if ((this.flop -= dt) > 0 && this.belt.dir > 0) return; this.flop = 0; this.S.hud.tut(null); }
    if (T.i === 1 && !T.on && this.belt.dir < 0) T.i = 2; T.update(dt);
  }
  /** 屏幕边上那只金箭头：带子刚倒着转的一阵子，还有钱要回头，就指道杆（在画面里它自己不出来） */
  start() { const T = this.S.tut, M = this, was = Object.getOwnPropertyDescriptor(T, 'goal'); let own = was?.value ?? null; Object.defineProperty(T, 'goal', { configurable: true, get: () => (was?.get ? was.get() : own) || M.goal(), set: (v) => { if (was?.set) was.set(v); else own = v; } }); } // 别人（教程、大活）已经在指路的，先听别人的
  _point(dt) { const back = this.belt.dir < 0; this.point = back ? this.point - dt : R.point; this.lost = back && this.belt.left() > 0; }
  goal() { return this.lost && this.point > 0 && !this.S.run.chase?.took ? this.way : null; }

  // ---------------------------------------------------------------- 红钮、道杆
  _button() {
    const P = this.press, T = { off: [L('开机', 'Start'), 'play'], go: [L('按停', 'Stop'), 'palm'] }; this.S.interact.add({
      x: this.btn.x, z: this.btn.z, y: 2.75, r: 1.75, pri: 0.6, kind: 'press', mode: 'tap', ic: 'play', touch: T.off[0], verb: '', val: 0, down: () => this.push(),
      ready: (t) => {
        const st = P.st, off = st === 'off'; t.touch = off ? T.off[0] : T.go[0]; t.ic = off ? 'play' : 'pause'; t.busy = false;
        if (st === 'empty') { t.verb = say(SAID.out); t.sub = ''; return 2; } if (st === 'change') { t.verb = L('正在换纸', 'Loading paper'); t.sub = this._rollN(); return 2; } if (st === 'jam') { t.verb = L('卡住了', 'Jammed'); t.sub = ''; return 2; }
        if (off) { t.verb = T.off[0]; t.sub = P.junk ? L('机器坏了，只值三成', 'Broken. Pays 30%') : this._rollN(); return 1; } t.verb = T.go[0];
        t.sub = P.warn ? [L(`在抖了，按停多吐 ${P.drum} 块`, `It's shaking. Stop: +${P.drum} bricks`), L(`冒烟了，按停多吐 ${P.drum} 块`, `Smoke. Stop: +${P.drum} bricks`), L(`马上就卡！按停多吐 ${P.drum} 块`, `About to jam! Stop: +${P.drum} bricks`)][P.warn - 1] : P.running ? L(`每秒 ${P.rate} 捆`, `${P.rate} a second`) : ''; return 1;
      },
    });
  }
  _rollN() { return this.press.jackpot ? L(`最后一卷，多吐的翻 ${R.last} 倍`, `Last roll: ${R.last}x bonus`) : L(`第 ${this.press.roll + 1}/${R.rolls} 卷纸`, `Roll ${this.press.roll + 1} of ${R.rolls}`); }
  _lever() {
    const B = this.belt, q = B.lever, S = this.S; S.interact.add({
      x: q.x, z: q.z, y: 1.75, r: 1.6, pri: 0.5, kind: 'lever', mode: 'hold', ic: 'gear', touch: L('扳', 'Pull'), verb: '', val: 0, prog: 0,
      ready: (t) => { if (B.dir > 0) return 0; t.verb = L('扳回来', 'Pull it back'); t.sub = L('让钱往门口走', 'Send the cash to the door'); return 1; },
      down: (t) => { t.prog = 0; S.interact.got = true; }, hold: (t, dt) => { if (B.dir > 0) return; S.player.act('grab', 0.2); t.prog = Math.min(1, t.prog + dt / R.lever); B.arm.rotation.x = 0.5 - t.prog * 0.5; if (t.prog >= 1) { t.prog = 0; this.pull(); } }, up: (t) => { t.prog = 0; },
    });
  }
  /** 你把道杆扳回来 */
  pull() { if (!this.belt.flip('me', 1)) return false; this.man.again(); this.S.floatP(L('往门口走！', 'To the door!'), 'good', 1.15); haptics.feel('thud'); return true; }
  /** 按一下红钮 */
  push() {
    const S = this.S, r = this.press.press(); if (!r) { S.audio.play('deny', { vol: 0.5 }); return null; } S.player.act('grab', 0.22); haptics.feel('pop'); S.audio.play('clank', { vol: 0.5, rate: r === 'start' ? 1.2 : 0.8 }); this.view?.poke();
    if (r === 'start') { sound(S, 'mt_start', {}); this.told.clear(); } return r;
  }

  // ---------------------------------------------------------------- 机器出了什么事
  _brick(type) { const S = this.S, l = this.belt.add(type); l.item.v = this.unit * (type === 'junk' ? R.junk : 1); sound(S, 'mt_brick', { vol: this._hear(0.3), rate: type === 'junk' ? 0.75 : 1 }); this.view?.spit(); }
  _sign(kind) {
    const S = this.S, i = WARN.indexOf(kind); this.cry = 0; S.bus.emit('press:sign', { kind }); this.talk.q.length = 0; this.talk.t = -1e9; this.talk.say(i < 2 ? say(SAID[kind]) : L('要卡了，快停！', 'Stop the presses!'), 2); /* 报信不排队：压着说就晚了 */ if (i === 2) { this._cry(L('要卡了！', 'Stop it!'), 'bad', 1.5); haptics.feel('thud'); } S.engine.shake(0.08 + i * 0.06);
  }
  _jam(e) {
    const S = this.S; S.bus.emit('press:jam', e); sound(S, 'mt_jam', { vol: this._hear(0.6) }); S.audio.cut?.('mt_shrill'); S.engine.shake(0.5); haptics.feel('slam'); this.talk.q.length = 0; this.talk.t = -1e9; this.talk.say(say(SAID.jam), 6); this.view?.burst(); this._flop();
    S.noise(3, L('咔嚓！', 'Crunch!'), { x: this.at.x, y: 0.8, z: this.at.z }, 'jam'); this._cry(L('那一摞全搅烂了！往后印的只值三成', 'Bonus stack shredded! Misprints pay 30%'), 'bad', 1.1);
  }
  _stop(e) {
    const S = this.S; this.last = e; if (!e.good) return; S.bus.emit('mint:stopped', { roll: e.roll, t: e.t }); S.audio.cut?.('mt_shrill'); const hot = e.t >= this.press.plan[e.roll].shrill;
    this._cry(hot ? L(`停得真险！多吐 ${e.n} 块`, `Just in time! +${e.n} bricks`) : e.n ? L(`停得好，多吐 ${e.n} 块`, `Nice stop. +${e.n} bricks`) : L('停早了，等它抖起来再按', 'Too early. Wait for the shaking'), hot ? 'gold' : e.n ? 'good' : 'info', hot ? 1.5 : 1.15); if (hot) { S.audio.play('stepdone', { vol: 0.8 }); S.fx.emit('confetti', _v.set(this.btn.x, 1.4, this.btn.z), 26, { speed: 3.5, up: 4 }); S.hitStop?.(0.06); }
  }
  _empty() { this.talk.say(say(SAID.out), 8); }
  _cry(text, kind, size) { this.S.ui.floatAt(_v.set(this.at.x, 3.1, this.at.z), this.S.camera, text, kind, size); }
  /** 机器离你多远就多大声，再远也听得到 least 那么响 */
  _hear(least) { const p = this.S.player.pos; return clamp(1.15 - Math.hypot(p.x - this.at.x, p.z - this.at.z) / 26, least, 1); }

  // ---------------------------------------------------------------- 每帧
  drive(g, dt) { return this.act?.(g, dt) || this.man.drive(g, dt); } // act：进场演出正借着他
  guard(g, what) { this.man.guard(g, what); }
  update(dt) {
    const S = this.S, P = this.press, live = S.phase === 'play', w = P.warn; if (live) { P.update(dt); this.talk.update(); this._teach(dt); this._point(dt); }
    if (live && w && P.warn && (this.cry -= dt) <= 0) { this.cry = CRY[w - 1]; sound(S, 'mt_' + WARN[w - 1], { vol: this._hear([0.4, 0.45, 0.55][w - 1]) }); } // 隔一会儿叫一声，满屋都听得到
    const on = live && (P.running || P.st === 'spin'), rate = P.st === 'spin' ? 0.55 + 0.1 * (P.k / R.spin) : 0.5 + 0.2 * P.gear + (w === 3 ? 0.55 : 0) + (P.st === 'limp' ? Math.sin(S.t * 5) * 0.08 : 0); S.audio.loop('mt_press', on ? 0.75 * this._hear(0.28) : 0, { rate: clamp(rate, 0.55, 2.1) });
    this.belt.update(dt, live); this.man.update(dt, live); this.view?.update(dt);
  }
  leave(ok) {
    this.teach?.stop(); const n = this.belt.left(), P = this.press; if (ok && n > 0) this.S.ui.toast(say(SAID.left, n), 'info', 2600);
    this.S.run.mint = { ok: !!ok, rolls: P.roll, stops: P.stops, jams: P.jams, made: P.made, left: n, flips: this.belt.flips };
  }
  dispose() { this.S.audio?.loop('mt_press', 0); this.belt.dispose(); this.view?.dispose(); }
}
