// 吞金乐宫：八只铁皮老虎。走近看亮着几盏灯 → 喂几口 → 嚼三秒 → 中了就鼓着腮帮等你三秒：走开吐两倍，再按一次搏六倍。
// 规则（灯、停在哪、吐多少）在 game/tigerOdds.js，样子在 casinoView.js，地上的币在 tokens.js，这里只管状态机、怎么喂、铃和钟。
//   far ──走近──→ open ──一口──→ bite ──停手或三口──→ chew ─┬ 没中 → burp ┐
//                  ↑                                        ├ 金灯 → spit ×6 ┤ 还有灯回 open，没灯了 sleep（一晚不再醒）
//                  └────────────────────────────────────────┴ 中 → hold ─ 走开 / 到点 → spit ×2；按一下 → 再 chew 一次，中了 ×6
// 离场时还在嚼的那一顿作废；鼓着腮帮没人理的自动吐两倍，从不因为没赶上而亏。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { SAY } from '../../../data/special.js';
import { TIGER, SPIN } from '../../../data/tune.js';
import { setup, chew, spit, chance } from '../../../game/tigerOdds.js';
import { clamp, money, wrapAngle } from '../../../core/util.js';
import { CasinoView, RIG, WORDS, goldTiger } from './casinoView.js';
import { Tokens } from './tokens.js';
import { CALM, Talk, Teach, hasSound, hum, say, sound, tenths } from './kit.js';

const T = TIGER, SAID = SAY.casino, _a = new THREE.Vector3(), _b = new THREE.Vector3(), CONE = (T.cone * Math.PI) / 180;
const near2 = (ax, az, bx, bz, r) => (ax - bx) ** 2 + (az - bz) ** 2 < r * r;

class Tiger {
  constructor(G, i, slot, odds) {
    this.G = G; this.i = i; this.o = odds; this.x = slot.x; this.z = slot.z; this.a = slot.yaw + (slot.o?.a || 0);
    const s = Math.sin(this.a), c = Math.cos(this.a); this.mx = this.x + s * RIG.mouth[2]; this.mz = this.z + c * RIG.mouth[2]; this.fx = this.x + s * 1.15; this.fz = this.z + c * 1.15; // 嘴；嘴前面站得了人的一点
    this.st = 'far'; this.t = 0; this.known = false; this.show = odds.lamps.slice(); this.was = this.show; this.meal = null; this.r = null; this.again = false; this.mult = 0; this.wait = 0; this.biteT = 9; this.noT = 0; this.shutT = 0; this.close = false; this.stopped = false; this.ticks = -1;
  }
  get S() { return this.G.S; }
  go(st) { this.st = st; this.t = 0; }
  dist(p = this.S.player.pos) { return Math.hypot(p.x - this.x, p.z - this.z); }
  /** 还吃得下 */
  get open() { return this.st === 'far' || this.st === 'open' || (this.st === 'bite' && this.meal.n < T.max); }
  see() { if (!this.known) { this.known = true; } if (this.st === 'far') { this.go('open'); sound(this.S, 'tg_open', { vol: 0.8 }); } }
  /** 吃下去一份：m 口（扔进来的零碎可以不满一口），一共值 v */
  eat(m, v, wait = T.wait) {
    this.see(); if (this.st === 'open') { this.go('bite'); this.meal ||= { n: 0, part: 0, v: 0 }; } const q = this.meal; q.v += v; q.part += m; const n = Math.min(T.max, Math.floor(q.part + 1e-6)), bit = n > q.n; q.n = n; this.wait = n >= T.max ? 0.3 : wait; this.biteT = 0;
    if (bit) sound(this.S, 'tg_bite', { rate: 1 + 0.06 * (n - 1) }); this.S.fx.emit('dust', _a.set(this.mx, T.mouthH, this.mz), 3, { speed: 0.8, up: 0.5, size: 0.14 }); return bit;
  }
  /** 开嚼。结果这一刻就算好了，跑灯只是演 */
  chew(again = false) {
    const S = this.S; this._hush(); this.was = this.show.slice(); this.again = again; this.r = chew(this.o, again); this.stopped = false; this.ticks = -1; this.go('chew'); sound(S, 'tg_chew', { rate: again ? 0.92 : 1 }); if (hasSound('tg_spin')) sound(S, 'tg_spin', { delay: T.spinAt });
    if (!again) S.bus.emit('tiger:fed', { i: this.i, mouths: this.meal.n, value: this.meal.v });
  }
  /** 此刻灯跑到第几盏；没在跑是 -1。停下以后留一会儿，看得清停在哪 */
  spin() {
    if (!this.r) return -1; if (this.st !== 'chew') return this.stopped && this.t < 0.7 && this.st !== 'open' && this.st !== 'far' ? this.r.stop : -1; const n = SPIN.length; if (CALM) return this.t > T.spinAt + SPIN[n - 1] ? this.r.stop : -1;
    let k = 0; while (k < n && SPIN[k] + T.spinAt <= this.t) k++; return k ? (this.r.stop - (n - k) + 100) % 10 : -1;
  }
  _out() {
    const S = this.S, G = this.G, r = this.r; this.show = this.o.lamps.slice(); sound(S, 'tg_lamp', { delay: 0.5 }); this.stopped = true;
    if (!r.hit) { this.go('burp'); sound(S, 'tg_gulp'); S.bus.emit('tiger:out', { i: this.i, mult: 0, again: this.again, gold: false, value: 0 }); this.float(say(SAID.gulp), 'info', 0.95); return; }
    sound(S, 'tg_hit'); G.bell(this, r.gold ? T.secGold : T.sec); if (r.mult === T.big) return this.pay(T.big);
    if (!this.o.n) return this.pay(T.win); // 灯全灭了：再嚼一定没有，直接吐
    this.close = this.dist() < T.walk; this.go('hold'); sound(S, 'tg_hold');
  }
  /** 鼓腮那声有三秒长，提前吐、提前再嚼就先收掉 */
  _hush() { if (this.st === 'hold') this.S.audio.cut?.('tg_hold'); }
  pay(mult) {
    const S = this.S, G = this.G, m = this.meal, q = spit(m.n, m.v, mult), big = mult === T.big; this.mult = mult; this._hush(); this.go('spit'); sound(S, big ? 'tg_big' : 'tg_spit');
    const yaw = this.a + clamp(wrapAngle(Math.atan2(S.player.pos.x - this.x, S.player.pos.z - this.z) - this.a), -0.7, 0.7) * 0.6; // 总往身前吐，稍微偏向人那边，免得落到虎背后
    G.coins.spit(this.mx, T.mouthH, this.mz, yaw, q.n, q.total, big ? 0.95 : 0.7, this.fx, this.fz); _a.set(this.mx, T.mouthH, this.mz); S.fx.emit('coin', _a, big ? 20 : 8, { speed: 3, up: 3 }); S.fx.emit('star', _a, big ? 18 : 6, { speed: 3, up: 3 });
    this.float(`×${mult}  +${money(q.total,true)}`, 'gold', big ? 1.5 : 1.15); if (big) { S.fx.emit('confetti', _a, 40, { speed: 5, up: 5 }); S.hitStop(0.12); S.engine.shake(0.4); G.push = 1; G.talk.say(say(SAID.six)); } else S.engine.shake(0.12);
    G.paid += q.total; if (big) G.six = (G.six || 0) + 1; S.bus.emit('tiger:out', { i: this.i, mult, again: this.again, gold: this.r.gold, value: q.total });
  }
  _rest() { this.meal = null; this.r = null; if (this.o.asleep) { this.go('sleep'); sound(this.S, 'tg_sleep'); this.G.slept(this); } else this.go(this.dist() < T.far ? 'open' : 'far'); }
  /** 不吃的东西：呸，头一扭 */
  spitOut() { if (this.noT <= 0) sound(this.S, 'tg_no'); this.noT = 0.5; }
  float(text, kind, size) { this.S.ui.floatAt(_b.set(this.x, 2.7, this.z), this.S.camera, text, kind, size); }
  update(dt) {
    this.t += dt; this.biteT += dt; this.noT = Math.max(0, this.noT - dt); this.shutT = Math.max(0, this.shutT - dt); const d = this.dist();
    switch (this.st) {
      case 'far': if (d < T.near && this.S.phase === 'play') this.see(); break;
      case 'open': if (d > T.far) this.go('far'); break;
      case 'bite': if (this.G.feeding === this) break; if ((this.wait -= dt) <= 0) { if (this.meal.n) this.chew(); else if (this.t > 3) this.go('open'); } break; // 不满一口的先含着，等下一口
      case 'chew': { const n = this.spin(); if (n !== this.ticks) { if (n >= 0 && !hasSound('tg_spin')) this.S.audio.play('tick', { vol: 0.35, rate: 1.3 + n * 0.06 }); this.ticks = n; } this.stopped = this.t >= T.spinAt + SPIN[SPIN.length - 1]; if (this.t >= T.chew) this._out(); break; }
      case 'hold': if (d < T.walk) this.close = true; if (this.t >= T.hold || (this.close && d > T.walk && this.t > T.lock)) this.pay(T.win); break;
      case 'spit': if (this.t >= T.spit) this._rest(); break;
      case 'burp': if (this.t >= T.burp) this._rest(); break;
      default:
    }
  }
}

export default class Casino {
  static order = 100;
  static words = WORDS;
  constructor(S) {
    const sp = S.run.sp || {}; this.S = S; this.night = sp.night || 'nor'; this.first = !!sp.first; this.talk = new Talk(S); this.feeding = null; this.acc = 0; this.extra = 0; this.paid = 0; this.fedV = 0; this.push = 0; this.allT = 0; this.of = {}; this.aim = null; this.ate = new WeakMap();
    const odds = setup(this.night, sp.seed ?? S.run.seed, this.first), slots = S.level.slots.tiger || []; this.list = slots.slice(0, odds.length).map((s, i) => new Tiger(this, i, s, odds[i])); this.coins = new Tokens(S);
    const G = this; S.mods.provide('tiger', {
      list: this.list.map((q) => ({ i: q.i, x: q.x, z: q.z, get st() { return q.st; }, get known() { return q.known; }, get lamps() { return q.known ? q.show : null; }, get fed() { return q.o.fed; } })),
      feed: (item, i) => this.feed(item, i), ate: (item) => this.ate.get(item) ?? -1, asleep: () => this.list.filter((q) => q.st === 'sleep').length, fed: () => this.list.filter((q) => q.o.fed > 0).length,
      coins: { near: (x, z, r) => this.coins.near(x, z, r), find: (x, z) => this.coins.find(x, z), take: (n, x, z, r, by) => this.coins.take(n, x, z, r, by) }, get first() { return G.first; },
    });
    S.bus.on('loaded', (c) => { if (c.type !== 'token' || !c.base) return; S.van.base -= c.base; c.base = 0; S.run.clear = S.clearRatio(); }); // 币是虎吐的，不是搬空的：不算进“搬空几成”
    S.bus.on('tool', (id) => { if (id === 'flash') for (const q of this.list) if (q.dist() < 9 && q.st !== 'sleep') q.shutT = 1; }); // 闪光弹：晃得它们眯一秒眼，别的什么都不变
  }
  build() {
    this.view = new CasinoView(this.S, this.list, this.night); const I = this.S.interact; for (const q of this.list) q.target = I.add(this._target(q));
    const V = this.S.level.trophy; if (V && !V.taken) { const m = goldTiger(); m.position.copy(V.mesh.position); V.mesh.removeFromParent(); this.S.level.root.add(m); this.S.areas?.own(m, V.x, V.z); V.mesh = m; } // 镇店货换成招财金虎
    if (this.first) this.teach = new Teach(this.S, [
      { title: say(SAID.teach[1]), text: L('8 捆钞票、2 根金条或 1 袋金币算一口。灯越多，越容易中', '8 cash, 2 bars or 1 gold coin sack makes a bite. More lights, better odds'), when: () => this.list.some((q) => q.st === 'open' && q.dist() < 4.5), ok: () => this.list.some((q) => q.o.fed > 0) },
      { title: say(SAID.teach[2]), text: L('亮几盏灯，就是几成机会。没中就全没了', 'Lit lamps are your odds. Miss and it keeps everything'), when: () => this.list.some((q) => q.st === 'hold'), ok: () => !this.list.some((q) => q.st === 'hold') },
    ]);
  }
  start() { if (!this.first) this.talk.say(say(SAID[this.night]), 20); this.talk.t = this.S.t - 5; }

  // ---------------------------------------------------------------- 喂
  _target(tg) {
    const S = this.S;
    return {
      x: tg.mx, z: tg.mz, y: 3.35, r: T.feedR, pri: 0.1, kind: 'tiger', tiger: tg, mode: 'hold', ic: 'bag', touch: L('喂', 'Feed'),
      ready: (t) => {
        t.val = 0; t.sub = ''; t.busy = false; t.touch = L('喂', 'Feed'); t.ic = 'bag';
        if (tg.st === 'hold') { if (tg.t < T.lock) return 0; t.mode = 'tap'; t.ic = 'x6'; t.verb = say(SAID.again); t.touch = L('再嚼', 'Chew Again'); t.sub = `${say(SAID.odds, tenths(tg.o.n))} · ${say(SAID.hold)}`; return 1; }
        if (!tg.open || tg.st === 'far' || S.carry.toss.on || S.player.held?.drive || S.player.held?.kind === 'hook') return 0; const o = this.offer(), left = tg.st === 'bite' ? T.max - tg.meal.n : T.max; t.verb = L('喂它', 'Feed it');
        if (o.no) { t.busy = true; t.verb = say(SAID.wont); t.sub = S.player.held ? L('先把手里的送上车', "Load what you're holding first") : L('只吃钞票、金条、金币袋', 'Cash, gold bars and gold coin sacks only'); return 2; }
        if (!o.kind) { t.busy = true; t.sub = o.short ? say(SAID.short, o.short) : L('8 捆钞票、2 根金条或 1 袋金币', '8 cash, 2 bars or 1 gold coin sack'); return 2; }
        t.ic = { cash: 'bag', gold: 'stack', coin: 'toss' }[o.kind]; t.val = o.v; t.sub = `${say(SAID.odds, tenths(tg.o.n))} · ${{ cash: L('8 捆钞票', '8 cash'), gold: L('2 根金条', '2 bars'), coin: L('1 袋金币', '1 gold coin sack') }[o.kind]} · ${T.max - left}/${T.max}`; return 1;
      },
      down: (t) => { if (tg.st === 'hold') { S.interact.got = true; tg.chew(true); return; } this.acc = 0; t.prog = 0; this.feeding = tg; this._bite(tg); },
      hold: (t, dt) => { if (this.feeding !== tg) return; this.acc += dt; S.player.act('grab', 0.12); S.player.slow = 0.6; t.prog = clamp(this.acc / T.bite, 0, 1); if (this.acc >= T.bite) { this.acc -= T.bite; this._bite(tg); } },
      up: (t) => { t.prog = 0; if (this.feeding === tg) this.feeding = null; }, denied: () => tg.spitOut(), break: () => tg.spitOut(),
    };
  }
  /** 身上现在凑得出哪一口：手里的先，背包里的钞票后。→ { kind, v, short 还差几件, no 手里、背上的它不吃 } */
  offer() {
    const S = this.S, P = S.player, h = P.held, o = this.of, W = (it) => S.take.worth(it); o.kind = null; o.v = o.short = 0; o.no = false; let bars = 0;
    if (h?.kind === 'sack') { const q = h.h[h.h.length - 1]; if (q && !h.lift) { o.kind = 'coin'; o.v = W(q.it); } return o; }
    if (h) { if (h.kind !== 'stack' || h.top) { o.no = true; return o; } bars = h.bars.length; if (bars >= T.mouth.gold) { o.kind = 'gold'; for (let i = 1; i <= T.mouth.gold; i++) o.v += W(h.bars[bars - i].it); return o; } }
    let n = 0; for (let i = P.bag.length - 1; i >= 0 && n < T.mouth.cash; i--) { const it = P.bag[i]; if (it.type === 'cash') { n += it.n; o.v += W(it); } } if (n >= T.mouth.cash) { o.kind = 'cash'; return o; }
    o.v = 0; o.short = bars ? T.mouth.gold - bars : n ? T.mouth.cash - n : 0; o.no = !o.short && P.bag.length > 0; return o;
  }
  /** 从身上拿一口喂进去 */
  _bite(tg) {
    const S = this.S, P = S.player, o = this.offer(); if (!o.kind || !tg.open) return false; let v = 0, k = 0; S.interact.got = true;
    const swallow = (it, h, from) => { v += this._gone(it); const l = h || S.items.make(it.type, { seed: it.seed }); S.items.launch(l, from, _a.set(tg.mx, T.mouthH, tg.mz), { dur: 0.24, arc: 0.45, s1: 0.45, delay: k++ * 0.022 }); };
    if (o.kind === 'coin') { const q = P.held.h.pop(); if (!P.held.h.length) P.held = null; P.ch.anchors.shoulder.getWorldPosition(_b); swallow(q.it, q.h, _b); }
    else if (o.kind === 'gold') for (let i = 0; i < T.mouth.gold; i++) { const b = P.held.bars.pop(); S.items.tint(b.h, null); P.hands(_b); _b.y += 0.13 * P.held.bars.length; swallow(b.it, b.h, _b); }
    else for (let n = 0, i = P.bag.length - 1; i >= 0 && n < T.mouth.cash; i--) if (P.bag[i].type === 'cash') { const it = P.unstow(i); n += it.n; P.back(_b); swallow(it, null, _b); }
    P.act('grab', 0.2); S.hud.pop(); tg.eat(1, v); return true;
  }
  /** 一件货进了虎肚子：从“全场一共多少”里扣掉，返回它值多少 */
  _gone(it) { const S = this.S, v = S.take.worth(it); S.level.total = Math.max(1, S.level.total - S.take.base(it) * it.n); this.fedV += v; return v; }
  /** 一件货直接进嘴（扔进来的、别的插件给的）。i 不写 = 最近的那只。返回吃没吃。一整包扔过来的，领头那件被谁吃了问 api.ate(item) → 第几只 | -1，其余几件再 feed 给它 */
  feed(it, i) {
    const m = T.mouth[it?.type]; if (!m) return false; let tg = this.list[i]; if (!tg) { let bd = 1e9; for (const q of this.list) { const d = q.dist(); if (q.open && d < bd) { bd = d; tg = q; } } } if (!tg?.open) return false;
    this.S.take.lock(it); this.ate.set(it, tg.i); tg.eat(it.n / m, this._gone(it), T.join); return true;
  }
  /** 站在两只中间：挑嘴更正对着的那只 */
  prefer(best) {
    if (best?.kind !== 'tiger') return undefined; const P = this.S.player.pos, y = this.S.player.yaw; let b = best, bs = 1e9;
    for (const q of this.list) { const t = q.target, d = Math.hypot(q.mx - P.x, q.mz - P.z); if (d > t.r || t.rd !== best.rd) continue; const s = Math.abs(wrapAngle(Math.atan2(q.mx - P.x, q.mz - P.z) - y)) * 0.6 / Math.PI + (d / t.r) * 0.4 - (t === this.S.interact.cur ? 0.08 : 0); if (s < bs) { bs = s; b = t; } } return b;
  }

  // ---------------------------------------------------------------- 扔着喂
  /** 抛的方向 ±14° 里、够得着的一只：瞄准圈套到它嘴上。推着摇杆就按摇杆的方向挑：套住以后身子会一直对着它，按身子算就再也转不开了 */
  lock(x, z, yaw, range) {
    const { x: mx, y: my } = this.S.input.move; if (Math.hypot(mx, my) > 0.25) yaw = Math.atan2(mx, -my); this.aim = null; if (this.S.player.held?.kind === 'art') return null; const far = Math.max(T.throwR, Math.min(range, T.throwFar)); let b = null, bs = CONE;
    for (const q of this.list) { if (!q.open) continue; const d = Math.hypot(q.mx - x, q.mz - z); if (d > far || d < 0.8) continue; const a = Math.abs(wrapAngle(Math.atan2(q.mx - x, q.mz - z) - yaw)); if (a < bs && this.S.grid.los(x, z, q.fx, q.fz, 0.12, { h: 1.2 })) { bs = a; b = q; } }
    if (!b) return null; this.aim = { q: b, t: this.S.t }; return { x: b.mx, y: T.mouthH, z: b.mz };
  }
  /** 飞着的东西：到了嘴边就吃；正嚼着、睡着的、不吃的弹回来 */
  flying(l) {
    if (l.tg === undefined) { const a = this.aim; l.tg = a && this.S.t - a.t < 0.12 && !l.aimed ? a.q.i : -1; if (l.tg >= 0) l.ghost = 0.5; this.aim = null; } if (l.spat || !l.thrown) return false; // 瞄准了松手必进：路上不蹭虎身子
    for (const q of this.list) {
      const near = q.i === l.tg ? T.mouthR : T.mouthR * 0.9; if (!near2(l.x, l.z, q.mx, q.mz, near) || Math.abs(l.y + 0.15 - T.mouthH) > near) continue; const S = this.S;
      if (this.feed(l.it, q.i)) { S.items.remove(l, true); S.items.launch(l.h, _b.set(l.x, l.y, l.z), _a.set(q.mx, T.mouthH - 0.1, q.mz), { dur: 0.12, arc: 0.05, s1: 0.4, spin: 0.3 }); S.hitStop(0.03); return true; }
      q.spitOut(); const s = Math.sin(q.a), c = Math.cos(q.a); l.spat = true; l.ghost = 0; l.x = q.fx; l.z = q.fz; l.vx = s * 2; l.vz = c * 2; l.vy = 1.5; l.sp = 5; return false;
    }
    return false;
  }
  landed(l) { if (l.spill || l.type !== 'token') return; this.coins.adopt(l); this.S.items.remove(l); }

  // ---------------------------------------------------------------- 铃和钟
  /** 中了一次：响铃前保安早到几秒；响铃后多来一个保安，一晚最多五个 */
  bell(tg, sec) {
    const S = this.S; if (S.alarm) { if (this.extra < T.extra) { this.extra++; S.guards.call(1, 'tiger'); tg.float(L('保安又来一个', 'One more guard'), 'bad', 0.95); } return; }
    if (S.out) return; S.hurry(sec); S.hud.lost(sec); _b.set(tg.fx, 0.5, tg.fz); /* 飘在脚边：头顶上是灯和提示票 */ S.ui.floatAt(_b, S.camera, say(SAID.sooner, sec), 'bad', 1);
  }
  slept(tg) {
    const S = this.S, left = this.list.filter((q) => q.st !== 'sleep').length; S.bus.emit('tiger:sleep', { i: tg.i, left }); if (left) return; S.light.dim(0.8); this.talk.say(say(SAID.full), 20);
  }
  alarm() { this.teach?.stop(); }
  leave() { this.feeding = null; this.teach?.stop(); hum(this.S, 'tg_hall', 0); this.S.run.tiger = { fed: this.list.filter((q) => q.o.fed > 0).length, value: this.fedV, paid: this.paid, six: this.six || 0, left: this.coins.left() }; }
  update(dt) {
    const S = this.S, live = S.phase === 'play'; if (this.feeding && S.interact.active !== this.feeding.target) this.feeding = null;
    for (let k = dt; k > 1e-6; k -= 0.1) { const h = Math.min(0.1, k); if (live) for (const q of this.list) q.update(h); this.coins.update(h); } // 切后台回来一步太长：拆成小步走
    if (this.push > 0) { this.push = Math.max(0, this.push - dt / 0.9); S.mult.set('cam', 'tiger', 1 - 0.06 * Math.sin(Math.PI * this.push)); if (!this.push) S.mult.set('cam', 'tiger', 1); }
    if (live) { this.talk.update(); this.teach?.update(dt); hum(S, 'tg_hall', S.grid.floorAt(S.player.pos.x, S.player.pos.z) === '.' ? 1 : 0.5); } this.view.update(dt);
  }
  /** 肚子上那句“几成”：给体检和机器人看 */
  odds(i) { return chance(this.list[i].o); }
  dispose() { this.view?.dispose(); this.coins.dispose(); }
}
