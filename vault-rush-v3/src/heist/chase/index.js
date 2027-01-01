// 断路追逐：抱起镇店货 → 静半秒 → 铃响断路 → 被追着走新路 → 扑上车。任何地图、任何一家都装。
// 这里只管规则和记账，画面、声音在 stage.js（在正确的时刻叫它一声）；和路有关的算法在 route.js，保安怎么派在 squad.js。数值全在 data/tune/chase.js。
// 断哪里看 run.hand.cutOrder（今晚不断路的是空的）：没得断的时候铃、保安、扑车照旧，只是不落闸、不弹窗。
import * as THREE from 'three';
import { CHASE } from '../../data/tune/chase.js';
import { KIT } from '../../data/tune/kit.js';
import { L } from '../../i18n.js';
import { money, wrapAngle } from '../../core/util.js';
import { takes } from '../carry.js';
import { lower } from '../take.js';
import { ChaseStage, WORDS } from './stage.js';
import { Ways, offPath, sill } from './route.js';
import { Squad } from './squad.js';

const HOLE = 1.8, BREAKS = 2, WIDE = 0.82, JAM = 1; // 卷闸砸开多宽的洞（推着大件也过得去）、一单最多砸几次、推着大件时路要多宽、推车压在线上最多等它几秒
const r1 = (v) => Math.round(v * 10) / 10;

export default class Chase {
  static order = 220;
  static words = WORDS; // 画在贴图上的字，进场前先取字体
  constructor(S) {
    this.S = S; this.T = CHASE; this.rec = S.run.chase; this.v = new THREE.Vector3();
    // —— 画面只读这些。phase：quiet 还没拿 · hush 静半秒 · run 铃响了 · leap 扑在半空 · gone 收场
    this.phase = 'quiet'; this.cut = null; this.guarded = null; this.t = 0; this.since = 0; this.near = 99; this.route = []; this.shieldLeft = 1; this.canLeap = false; this.leaped = false; this.flyT = 0; this.fx = this.fz = 0;
    this.ways = new Ways(S.grid, CHASE, S.level.map); this.exits = this.ways.exits; this.order = []; this.plan = null;
    // —— 自己记的
    this.item = null; this.opt = {}; this.hold = false; this.home = false; this.base = this.wide = CHASE.carry; this.push = false; this.sillT = 0; this.wait = CHASE.hush; this.asked = false; this.clockT = 0; this.cutT = 0; this.step = 9; this.againT = 0; this.zoneT = 0; this.reT = 0; this.resT = 0; this.by = null; this.slowT = 0; this.pre = 0; this.clean = false; this.tap = false; this.slamT = 1e9; this.breaks = BREAKS; this.bar = null; this.locked = false; this.first = !Object.keys(S.state.d.hand.cut).length; /* 这份存档头一回断路：脚印早点亮 */ this.rush = CHASE.place[S.run.place.id]?.rush ?? 1; this.rushed = 1;
    this.squad = new Squad(this); this._leapTarget(); this._provide(S.mods);
    S.bus.on('took', (it, by) => { if (it.type === 'trophy' && by === 'me') this.take(it); }); S.bus.on('loaded', (c) => this._loaded(c)); S.bus.on('tool', (id) => { if (id === 'flash') this.rec.flash++; });
  }
  /** 公开接口：别的插件只从 S.api.chase 和 S.api.route 进来。chase 的前六样只读 */
  _provide(M) {
    const C = this; M.provide('chase', {
      get carrying() { return C.carrying; }, get shieldLeft() { return C.shieldLeft; }, get cut() { return C.cut; }, get near() { return C.near; }, get route() { return C.route; }, get item() { return C.item; },
      take: (it, o) => C.take(it, o), carry: (it, o) => C.take(it, o), cutNow: (why) => C.cutNow(why), delay: (sec) => C.delay(sec), holdItem: (on) => { C.hold = !!on; }, breakBar: (where) => C.breakBar(where),
    });
    // 路：path / judge 随便问，不改场上任何东西；wide(true) 脚印改按推车的宽度铺、不走侧窗；swat 是这一刻的小地图，每次取都是新的一份
    M.provide('route', {
      path: (x, z, o) => C.ways.path(x, z, o), judge: (cut, x, z, o) => (C.exits[cut] ? C.ways.judge(cut, x, z, { r: C.wide, push: C.push, also: C._parked(), ...o }) : null), get exits() { return C.exits; },
      reroute: () => C.reroute(), wide: (on) => C.widen(on), get swat() { return C._map(); },
    });
  }
  /** 小地图式的快照：人、车、保安、开着的口、脚印 */
  _map() {
    const S = this.S, P = S.player.pos, X = this.exits; return {
      me: { x: P.x, z: P.z }, van: { x: S.grid.van.x, z: S.grid.van.rear }, phase: this.phase, since: this.since, cut: this.cut, guarded: this.guarded, near: this.near, open: this.ways.outs.filter((id) => X[id].open), route: this.route.map((p) => ({ x: p.x, z: p.z })),
      guards: S.guards.list.filter((g) => g.state !== 'gone').map((g) => ({ x: g.x, z: g.z, kind: g.kind, state: g.state, post: g.post || null, down: g.stun > 0 || g.pin > 0 })),
    };
  }
  /** 进场就按镇店货的位置把能断的两处算好，只给它们建卷闸：抱起来那一刻不许现搭 */
  build() {
    const S = this.S, T = S.level.trophy, list = (S.run.hand?.cutOrder || []).filter((id) => this.exits[id]); this.order = T ? this.ways.pick(list, T.x, T.z) : list.slice(0, 2); S.refreshPaths();
    this.stage = new ChaseStage(S, this);
  }
  hud(root) { this.stage.dress(root); }
  /** 镇店货（或者当镇店货来追的那件）在手里、怀里、手推车上，或者正抛在半空 */
  get carrying() { const h = this.S.player.held; return !!this.item && !this.home && (h?.item === this.item || h?.p?.it === this.item || this.hold); }
  /** 掉在地上的镇店货 */
  _loose() { if (this.item) for (const l of this.S.items.loose) if (l.item === this.item) return l; return null; }

  // ---------------------------------------------------------------- 响铃与断路
  /** 停在外面、推到一半的大件：断完以后它们也得推得回车尾。没碰过的（it 还空着，老物件礼花筒也是）不算：都算进来，深处那几间一处也断不成 */
  _parked(leave = null) { return this.S.heavy.list.filter((p) => p.it && p.it !== this.item && !p.loaded && !p.held).map((p) => ({ x: p.x, z: p.z, r: Math.max(p.r, WIDE), ...(leave?.(p) && { leave: true }) })); }
  /** 先挑一处不坑任何东西的；要是每一处都会把一件普通大件关在里头，那件就不管了（手里抱着镇店货，本来也回不去推）。老物件、大活的那件永远要留路，压在闸线上的也一样 */
  _choose(order = this.order) {
    const P = this.S.player.pos, also = this._parked(), o = { r: this.wide, push: this.push }, j = this.ways.choose(order, P.x, P.z, { ...o, also });
    return j.cut || !also.length ? j : this.ways.choose(order, P.x, P.z, { ...o, also: this._parked((p) => p.it.type !== 'relic' && p.it.type !== 'part') });
  }
  /**
   * 刚抱起镇店货。断哪里现在就定：等到砸下来再量，人已经往门口跑出去两米了。
   * 别的插件也能拿别的东西来追：push 推着走的（不静那半秒，路按推车的宽度算）；radius 人和货一共多粗；onHit(g) 被扑中时返回真 = 它自己处理
   */
  take(it, { push = false, radius = 0, onHit = null } = {}) {
    if (this.item) return false; const S = this.S, T = this.T; this.item = it; this.opt = { push, onHit }; this.push = push; this.base = this.wide = radius || (push ? WIDE : T.carry); this.wait = push ? 0 : T.hush; this.rec.took = true; this.t = 0; this.plan = this._choose();
    if (S.alarm) this._start(-T.late); else { this.phase = 'hush'; this.stage.hush(); } return true;
  }
  /** 铃已经响着：从现在起断路。at 负数 = 先缓一口气 */
  _start(at) { this.phase = 'run'; this.step = 0; this.cutT = at; if (at < 0) this.squad.startle(); }
  /** 铃要响：静着的那半秒里钟正好走完，让抱货这一声盖过去。被垫子拖住的不算，照钟走完的响 */
  ring(cause) { if (cause !== 'clock' || this.phase !== 'hush' || this.asked || this.wait > this.T.hush) return false; this.wait = 0; return true; }
  /** 铃响了。手里正抱着：头两个由 squad 派，之后照常一波一波来 */
  alarm(cause) {
    const D = this.S.guards, mine = this.phase === 'hush' && !this.home && (cause === 'trophy' || this.carrying); this.since = 0; this.squad.rouse(); this.rec.clock = cause === 'clock'; this.rec.bellAt = r1(this.clockT); this.phase = 'run';
    if (mine) { D.wave = 1; D.waveT = D.plan.every * this.S.run.stats.waveGap; if (this.t > this.T.hush + 0.3) this.plan = this._choose(); /* 拖了几秒才响的：人已经走远了，重新挑 */ this._start(0); } else this.step = 9;
    this.stage.bell();
  }
  /** 马上断路（铃没响就先拉铃）。手里没东西、已经断过、已经上车的不管 */
  cutNow(why = 'trophy') { if (!this.carrying || this.cut || (this.phase === 'run' && this.step < 9)) return false; if (!this.S.alarm) { this.phase = 'hush'; return this.S.ring(why, { force: true }); } this.plan = this._choose(); this._start(0); return true; }
  /** 晚 sec 秒再响（换上去的垫子、替身压着底座）。只在静着的时候管用 */
  delay(sec) { if (this.phase !== 'hush' || this.asked) return false; this.wait = Math.max(this.wait, this.t) + sec; return true; }

  /** 断路是一串动作：砸卷闸、弹侧窗、亮脚印、对讲机喊话 */
  _beats(dt) {
    const T = this.T; this.cutT += dt;
    if (this.step === 0 && this.cutT >= T.slam) { if (this.cutT < T.slam + JAM && this.plan.cut && this.squad.jammed(this.plan.cut)) return; this.cutT = T.slam; this.step = 1; this._slam(); } // 推车正压在线上：等它过去，最多等 JAM 秒
    if (this.step === 1 && this.cutT >= T.burst) { this.step = 2; if (this.cut) this.stage.burst(this.plan.open); }
    if (this.step === 2 && this.cutT >= (this.first ? T.first.paws : T.paws)) { this.step = 3; this.againT = T.again; this.stage.lay(this.route); }
    if (this.step === 3 && this.cutT >= T.talk) { this.step = 9; this._say(); }
  }
  /** 脚印正往守着的那个口指的时候，对讲机别喊“去守住”，两边的话会打架 */
  _say() {
    const c = this.cut && this.exits[this.cut].name, p = this.plan, g = c && this.exits[p.guard]?.name;
    this.S.hud.radio(!c ? (this.S.run.hand?.cutOrder?.length ? L('守住正门，别让他跑了！', 'Hold the front door!') : L('他抱着宝贝跑了，快追！', "He's got the prize. After him!")) : p.shut && this.guarded ? L(`${c[0]}封死了！去守住${g[0]}！`, `${c[1]} sealed! Cover the ${lower(g[1])}!`) : L(`${c[0]}关上了，人还在里面！`, `${c[1]} is shut. He's still inside!`));
  }
  _slam() {
    const S = this.S, P = S.player.pos, W = this.ways; if (this.plan.cut && W.gap(this.plan.cut, P.x, P.z) < this.T.brink) this.plan = this._choose(this.order.filter((c) => c !== this.plan.cut));
    const p = this.plan; this.cut = this.rec.cut = p.cut; this.guarded = p.guard; if (p.cut) { W.set(p.cut, false); this.squad.clear(p.cut); for (const w of p.open) W.set(w, true); }
    S.refreshPaths(); this.route = this.way() || []; const l = this._loose(); if (l?.rest) S.items._settle(l); // 窗的碰撞盒跟卷闸一起换，画面上它晚一拍弹开，人离得远看不出来
    this.slamT = this.t; if (p.cut) { this.stage.slam(p.cut); this._barTarget(p.cut); const e = { cut: p.cut, window: p.open[0] ?? null, exits: this.exits }; S.mods.call('cut', e); S.bus.emit('cut', e); }
    if (this.squad.assign(p.guard) === false) { this.guarded = null; this.route = this.way() || this.route; } // 谁也没派出去守：别喊“去守住”，牌子不挂，脚印也用不着绕开那个口
  }
  /** 从玩家脚下回车尾的新路。还有别的口能走时，有人守着的当它堵住，脚印指向没人守的那个 */
  way() {
    const { x, z } = this.S.player.pos, W = this.ways, shut = this.guarded && this.plan?.shut === this.guarded && !W.outside(x, z) ? this.guarded : null, ask = (r, push) => W.path(x, z, { r, push, shut }) || (shut && W.path(x, z, { r, push }));
    return ask(this.wide, this.push) || (this.push ? ask(this.T.carry, false) : null); // 推着走的只剩侧窗能出去：照样指过去，到了窗前抱起来翻
  }
  /** 镇店货坐上推车 / 又抱回手里：脚印换一种铺法 */
  widen(on) { on = !!on; if (on === this.push) return; this.push = on || !!this.opt.push; this.wide = this.push ? Math.max(this.base, WIDE) : this.base; this.reroute(); }
  reroute() { if (this.step < 3 || this.phase !== 'run' || !this.route.length) return; this.againT = this.T.again; const p = this.way(); if (p) { this.route = p; this.stage.lay(p); } }

  // ---------------------------------------------------------------- 砸闸
  /** 落下来的闸登记成目标，平时不出声：能砸它的东西在 prompt 里把 rd 改成 1。它是一条线，离哪头近就算离哪头多远 */
  _barTarget(id) {
    const e = this.exits[id], b = this.ways.bars[id]; this.bar = this.S.interact.add({
      x: e.x, z: e.z, y: 2.2, r: 1.5, kind: 'bar', where: id, ic: 'lock', touch: L('砸闸', 'Smash'), verb: L('砸开卷闸', 'Smash the shutter'), val: 0, ready: () => 0, break: () => this.breakBar(id),
      near(x, z) { this.x = Math.max(b.x0, Math.min(b.x1, x)); this.z = Math.max(b.z0, Math.min(b.z1, z)); return Math.hypot(this.x - x, this.z - z); },
    });
  }
  /** 在卷闸上砸开一个洞，离人最近的那一段。真 = 砸开了 */
  breakBar(where = this.cut) {
    const S = this.S, P = S.player.pos, e = this.exits[where]; if (!where || where !== this.cut || e.open || this.breaks <= 0) return false; this.breaks--; const at = this.ways.reopen(where, HOLE, P.x, P.z); e.open = true;
    if (this.bar) { S.interact.remove(this.bar); this.bar = null; } S.refreshPaths(); this.stage.hole(where, at, HOLE); this.squad.unbar(); this.reroute(); return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt, raw) {
    const S = this.S; if (this.slowT > 0 && (this.slowT -= raw) <= 0) this._unslow();
    if (S.phase === 'play') this._play(dt);
    this.stage.update(dt);
  }
  /** 弹开的侧窗还有半米高的窗台：人翻得过去，推着的、滑着的大件过不去 */
  _sills(dt) {
    const S = this.S, H = S.player.held; this.sillT -= dt;
    for (const id of this.ways.wins) {
      const e = this.exits[id]; if (!e.open) continue;
      for (const p of S.heavy.list) if (!p.loaded && sill(e, p)) { if (e.nx) p.vx = 0; else p.vz = 0; if (H?.p === p) { H.v = Math.min(H.v || 0, 0.4); if (this.sillT <= 0) { this.sillT = 2.5; S.floatP(L('窗台太高，推不过去', "The sill's too high to push over"), 'bad', 0.95); S.audio.play('bump', { vol: 0.6 }); } } }
    }
  }
  _play(dt) {
    const S = this.S, P = S.player, T = this.T, R = this.rec, on = this.carrying; this.clockT += dt; if (R.took) this.t += dt;
    if (on !== this.locked) { this.locked = on; if (on) { P.lockRun('chase'); P.running = false; } else P.freeRun('chase'); } // 两只手抱着，跑不起来
    const rush = on && this.phase === 'run' ? this.rush : 1; if (rush !== this.rushed) { this.rushed = rush; if (rush === 1) S.mult.clear('move', 'chase'); else S.mult.set('move', 'chase', rush); } // 铃一响，腿自己就快了
    if (this.phase === 'hush') { if (this.t > T.hush + 0.1) this.stage.still(); if (!this.asked && this.t >= this.wait) { this.asked = true; S.ring('trophy'); } }
    if (S.alarm) this.since += dt; if (this.phase === 'run' && this.step < 9) this._beats(dt);
    this.squad.tick(dt); const g = this.squad.nearest(); this.near = this.squad.nd;
    if (S.alarm && this.near < (R.near ?? 50) && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) R.near = this.near; // 隔着墙的不算“追到跟前”
    if (this.phase === 'leap') { this._fly(dt); return; }
    if (this.cut) this._sills(dt); this._recover(dt); this._press(dt);
    if (this.phase === 'run' && (this.againT -= dt) <= 0 && this.step > 3 && this.route.length && offPath(this.route, P.pos.x, P.pos.z) > T.stray) this.reroute();
    this.zoneT = S.van.inZone(P.pos.x, P.pos.z) ? this.zoneT + dt : 0;
  }
  guard(g, what) { if (what === 'enter') this.squad.entered(g); else if (what === 'chase') this.squad.hunt(g); }
  drive(g, dt, d) { return this.squad.drive(g, dt, d); }

  // ---------------------------------------------------------------- 被扑、被抓、捡回来
  /** 这一下不掉成色：抱起来头两三秒谁都得掉头，卷闸又是突然砸到眼前的，躲不开的不罚。label 是磕碰，没有就是急转 */
  hurt(d, label, it) {
    if (it !== this.item || !this.carrying) return undefined; const T = this.T, P = this.S.player.pos; if (!label) return this.t < T.hush + T.calm ? 0 : undefined;
    return this.cut && this.t - this.slamT < T.calm && this.ways.gap(this.cut, P.x, P.z) < 0.9 ? 0 : undefined;
  }
  /** 推车正面把他撞开（万能地牛 mods/kit/jack.js 自己管）：用不着拿货去挡 */
  _rams(g, h) { const P = this.S.player.pos; return h.kind === 'cart' && Math.abs(h.v || 0) >= KIT.jack.hit && Math.abs(wrapAngle(Math.atan2(g.x - P.x, g.z - P.z) - h.yaw)) < (KIT.jack.front * Math.PI) / 180; }
  /** 被扑中时手里、手推车上有镇店货或者画：货替人挡一下，不算被抓。每单一次，抱着和推着共用。狗咬的不挡 */
  caught(g) {
    if (g.kind === 'dog') return false; if (this.carrying && this.opt.onHit?.(g)) return true; const S = this.S, P = S.player, T = this.T.shield, h = P.held; if (!this.shieldLeft || (h?.kind !== 'art' && h?.kind !== 'cart') || this._rams(g, h)) return false; this.shieldLeft = 0; this.rec.shield = 1;
    h.item.q = Math.max(0.3, h.item.q - T.cut); P.inv = Math.max(P.inv, T.inv); this._knock(g, T.stun); S.hitStop(0.1); S.hud.flash(); const n = Math.round(T.cut * 100); S.floatP(L(`货替你挡了一下 -${n}%`, `Your loot took the hit -${n}%`), 'gold', 1.15); this.stage.shield(); return true;
  }
  /** 把保安撂倒 secs 秒，往远离玩家的方向摔。不是自己动手放倒的，不记数 */
  _knock(g, secs) { const P = this.S.player.pos, dx = g.x - P.x, dz = g.z - P.z, l = Math.hypot(dx, dz) || 1; this.S.guards.down(g, secs, 'free', (dx / l) * 5, (dz / l) * 5, 2.4); }
  /** 真被抓住：银行由紧接着的 carry.scatter 一起算，别的地方照旧 */
  grabbed(g) {
    this.by = g; const S = this.S, P = S.player, h = P.held; if (S.run.place.kind === 'bank' && g.kind !== 'dog' || !this.carrying || h?.item !== this.item || !h.mesh || h.p) return; h.item.q = Math.max(0.3, h.item.q - this.T.drop.cut); P.held = null;
    let a = P.yaw + Math.PI, n = 0; while (n++ < 8 && !S.grid.los(P.pos.x, P.pos.z, P.pos.x + Math.sin(a) * 0.9, P.pos.z + Math.cos(a) * 0.9, 0.25)) a += 0.8; // 挑一个没有墙的方向，免得掉进夹缝
    S.carry._drop(h.item, 'grab', P.pos.x, 0.9, P.pos.z, Math.sin(a) * 0.9, 2.4, Math.cos(a) * 0.9, { h: { type: h.item.type, mesh: h.mesh }, hold: 0.3, spin: 0, yaw: P.yaw });
  }
  /** 挣脱：抓人的那个倒久一点；接下来两秒里碰到货就自动抱起来 */
  freed() { if (this.by) this._knock(this.by, this.T.drop.stun); this.by = null; if (this.item) this.reT = this.T.drop.back; }
  _recover(dt) {
    const S = this.S, P = S.player, T = this.T.drop;
    if (this.reT > 0) { this.reT -= dt; const l = this._loose(); if (l && !P.held && !P.busy && !P.grab && l.y < 0.7 && Math.hypot(l.x - P.pos.x, l.z - P.pos.z) < T.r) { this.reT = 0; S.items.remove(l, true); S.carry.hug(l.item, l.h.mesh); S.floatP(L('又抱起来了', 'Got it back'), 'good', 0.95); } }
    if ((this.resT -= dt) <= 0) { this.resT = 1; const l = this._loose(); if (l?.rest) S.items._settle(l); } // 兜底：滚到够不着的缝里就让它蹦回走得到的地方
  }

  // ---------------------------------------------------------------- 提示
  prompt(t) {
    if (t.kind === 'trophy' && t.rd === 1) { t.touch = L('抱起', 'Hug'); t.ic = 'fragile'; const n = takes('trophy'); t.sub = this.S.alarm ? (this.order.length ? L(`${n} · 抱起来就跑，路会变`, `${n} · Grab it and run. The way out will change`) : L(`${n} · 抱起来就跑`, `${n} · Grab it and run`)) : L(`${n} · 一抱起来就响铃`, `${n} · Lifting it sets off the alarm`); }
    else if (t.kind === 'leave' && this.carrying) { t.rd = 2; t.verb = L('抱着镇店货坐不进去', "Can't drive with your arms full"); t.sub = L('绕到车尾扑上去', 'Dive in at the back of the van'); t.val = 0; } // 驾驶门：提醒去车尾，免得手一滑把它扔了
  }

  // ---------------------------------------------------------------- 扑上车
  /** 离车尾多远。车尾是一条边，不是一个点；人在车两侧不算 */
  _tail(x, z) { const V = this.S.van.at, dz = z - V.rear; return dz < -0.2 ? 99 : Math.hypot(Math.max(0, Math.abs(x - V.x) - 0.9), Math.max(0, dz)); }
  /** 扑车不进 Interact 的列表：它要让着地上能捡的货，又要压过“手里占着”那种灰提示，见 prefer */
  _leapTarget() {
    const S = this.S, V = S.van.at, T = this.T.leap;
    this.leapT = {
      x: V.x, z: V.rear, y: 2.75, r: T.r, pri: 0, mode: 'tap', mode0: 'tap', kind: 'leap', ic: 'tab_van', touch: L('扑上车', 'Dive In'), prog: 0, val: 0, near: (x, z) => this._tail(x, z),
      ready: (t) => {
        if (!this.canLeap) return 0; t.mode = this.tap ? 'tap' : 'hold'; t.auto = this.clean; t.verb = L('扑上车', 'Dive In'); const P = S.player;
        t.sub = this.carrying ? L('抱着镇店货一起走', 'Take the prize with you') : P.held || P.bag.length ? L('身上的货一起走', 'Everything you carry comes along') : S.run.cargo.length ? L(`已装 ${money(S.van.value,true)}`, `${money(S.van.value,true)} loaded`) : L('车厢还是空的', 'The van is empty'); return 1;
      },
      down: (t) => { t.prog = 0; if (this.tap) this.leap(); }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => { if (this.phase === 'leap' || S.phase !== 'play') return; t.prog += dt / T.hold; if (this.tap || t.prog >= 1) this.leap(); },
    };
  }
  /** 记住刚按下的动作键：进圈前按早一点也算。这一下要是被别的交互用掉了（捡金条、挣脱），就不作数 */
  _press(dt) {
    const S = this.S, P = S.player, T = this.T.leap, b = S.input.btn('action'), I = S.interact; this.pre = Math.max(0, this.pre - dt);
    if (I.active && I.active !== this.leapT) { this.pre = 0; this.clean = false; }
    if (P.grab) { this.pre = 0; this.clean = false; } else if (b.pressed) { this.pre = T.pre; this.clean = true; } else if (!b.down) this.clean = false;
    this.tap = Math.min(this.near, this.squad.down) < T.safe; /* 躺着的也算：货刚替人挡一下、刚丢完闪光弹，正是最该一点就走的时候 */ this.canLeap = this.phase === 'run' && !P.grab && !P.busy?.lock && !(this.opt.push && !this.home) && this._tail(P.pos.x, P.pos.z) <= T.r;
  }
  /** Interact 挑完目标后问一声：地上有能捡的货就让着它，否则扑车优先（手里占着的灰提示也让开） */
  prefer(best) {
    if (best?.busy && best.dim && this.carrying) best = null; // 抱着镇店货逃命时，沿路每件货都冒一句“手里占着”太吵
    const t = this.leapT; if (!this.canLeap || (best && !best.dim) || !(t.rd = t.ready(t))) return best; t.dim = false;
    if (this.pre > 0 && this.tap && !this.S.input.btn('action').pressed) { this.leap(); return null; } return t;
  }
  /** 扑！手里、背上的东西一起进车厢，人飞进去，车马上开 */
  leap() {
    if (this.phase !== 'run') return; const S = this.S, P = S.player, C = this.T.close, g = this.squad.nearest(), near = !!g && !g.extra && g.kind !== 'dog' && this.squad.nd <= C.r && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05); this.phase = 'leap'; this.canLeap = false; this.leaped = true; this.flyT = 0; this.fx = P.pos.x; this.fz = P.pos.z; this.pre = 0;
    S.cancelBusy(); P.busy = { lock: true, yaw: Math.PI, action: 'throw' }; P.inv = 9; P.vx = P.vz = 0; S.carry.boardAll();
    if (near) {
      this.rec.close = true; const c = S.run.cargo.find((q) => q.item === this.item) || S.run.cargo.find((q) => q.trophy); if (c) { c.m.close = true; S.van.reprice(c, c.value * (1 + C.bonus)); }
      this.squad.miss(g); S.hs = 0; this.slowT = C.slow; S.game.timeScale = C.rate; // 慢动作里不再叠加顿帧，否则会像卡死
    }
    this.stage.leap(near);
  }
  _fly(dt) { // 位置每帧由这里盖过去（player.js 会把人推出车身、按回地面）
    const S = this.S, P = S.player, V = S.van.at, u = Math.min(1, (this.flyT += dt) / this.T.leap.fly), x = V.x + Math.max(-0.5, Math.min(0.5, this.fx - V.x)); P.pos.set(this.fx + (x - this.fx) * u, 0.62 * u + Math.sin(u * Math.PI) * 0.75, this.fz + (V.rear - 0.7 - this.fz) * u); if (u >= 1) S.leave('leap');
  }
  _unslow() { this.slowT = 0; if (this.S.phase !== 'busted') this.S.game.timeScale = 1; }

  // ---------------------------------------------------------------- 装车与收尾
  /** 镇店货进了装卸区先不自动装，给人留出“抱着扑进去”的工夫 */
  dock() { return this.S.alarm && this.carrying && this.zoneT < this.T.linger; }
  _loaded(c) { if (c.item !== this.item && !c.trophy) return; this.home = true; if (!c.trophy) return; const R = this.rec; R.home = true; R.q = c.quality ?? 1; R.loadSecs = this.S.alarm ? r1(this.since) : null; }
  /** 开走或失手，记账 */
  leave(ok) {
    const S = this.S, R = this.rec, c = S.run.cargo.find((q) => q.trophy); this.phase = 'gone'; this.canLeap = false; if (!ok) this._unslow(); this.stage.end();
    R.how = !ok ? 'busted' : this.leaped ? 'leap' : 'door'; R.secs = ok && S.alarm ? r1(this.since) : null; R.takeSecs = ok && R.took ? r1(this.t) : null; /* 抱起到开走：钟先走完才去拿的，光看铃响到开走会把前面搬货的时间也算进去 */ R.spot = S.run.hand?.trophyRoom ?? null; R.grabs = S.run.grabs; R.home = !!c; R.treasure = c ? c.value : 0; R.van = S.van.value; if (R.near !== null) R.near = r1(R.near); if (R.q !== null) R.q = +R.q.toFixed(3);
  }
  dispose() { if (this.slowT > 0) this._unslow(); this.stage?.dispose(); }
}
