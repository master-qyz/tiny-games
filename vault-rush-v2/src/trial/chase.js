// 断路追逐的规则：抱起镇店货 → 静半秒 → 铃响断路 → 被追着走新路 → 扑上车。
// 只管规则和记账，画面、声音在 stage.js（在正确的时刻叫它一声）；和路有关的算法在 route.js，保安怎么派在 squad.js。
// heist/ 下的正式代码只在 if (TRIAL) 里叫这里的方法，开关关着时整段不进成品。
import * as THREE from 'three';
import { INTEL } from '../data/config.js';
import { money } from '../core/util.js';
import { ChaseStage } from './stage.js';
import { Ways, offPath } from './route.js';
import { Squad } from './squad.js';
import { PLAY } from './log.js';

/** 所有能调的数。没注明的都是秒、米 */
export const TUNE = {
  play: PLAY,                                              // 开打条件：100 秒安静时间、挣脱 3 次、闪光弹 1 颗、失手保 60%（写在 log.js）
  lift: 0.8,                                               // 镇店货按住多久抱起
  hush: 0.5,                                               // 抱起后静多久才响铃
  slam: 0.08, burst: 0.32, paws: 0.5, talk: 0.8, late: 0.25, // 铃响后多久：卷闸砸下、侧窗弹开、脚印亮起、对讲机喊话；late：铃早就响了的，抱起后先缓一口气再断
  carry: 0.62,                                             // 抱货的人算多粗（寻路用）
  far: 4, brink: 2, longer: 6, ratio: 2.2,                 // 断路：抱起那一刻离人至少多远、真砸下时至少多远；至少多绕几米、最多是原路几倍
  stray: 4, again: 1,                                      // 偏离脚印这么远就重算，两次至少隔多久
  wave: 12,                                                // 铃响后第几秒来下一波，之后每波隔多久（和正式版一样）
  chaser: { speed: 0.95, upto: 0.6, pace: 0.9, lag: { front: 0.8, vault: 0.8 }, min: 0.4, max: 7, knock: 13 }, // 追人的：速度倍率；在新路的前 upto 段里总比人慢 lag 秒（按人走 pace 成速度算，真人会犹豫、蹭墙）；最早、最晚进门；断圆门时最晚撞到第几秒就得绕过去追
  knock: { every: 1.3, hit: 0.12, away: 0.6, run: 0.86 },  // 断圆门：追人的先冲到卷闸外面撞，几秒一轮；一轮里撞完停到几秒、退到几秒、几秒起冲
  startle: 1.1,                                            // 钟先走完才去抱：在场的保安愣多久
  calm: 2,                                                 // 抱起后要掉头，铃响后这么久以内不算急转；卷闸刚落下这么久以内撞上去不算磕碰。大字亮了，人还要一秒多才转得过来，短了就成了刚叫他掉头又罚他掉头
  post: { front: 2.2, window: 1.6, delay: 0.3, look: 9, see: 3.9, wind: 0.46, again: 0.8, bored: { front: 15, window: 11 }, wake: { front: { min: 0.8, max: 2, lead: 1.5 }, window: 0 } }, // 守门的：站在墙里侧几米（两个出口）、几秒后进场、看得见多远、多近就扑、起手多久、扑空后歇多久、站多久没见人就去找、人从别处出去了愣多久才追（人还要几秒到车尾，减去 lead，夹在 min 和 max 之间）
  leap: { r: 2.2, safe: 6, hold: 0.4, pre: 0.25, fly: 0.34 }, // 扑车：离车尾多近、多近没保安要按住、按住多久、提前按多久也算、飞多久
  linger: 0.7,                                             // 铃响后抱着镇店货进装卸区，等多久才自动装
  close: { r: 2.5, slow: 0.6, rate: 0.35, bonus: 0.05 },   // 差一点：保安多近、慢动作几秒（真实时间）、慢到几倍、镇店货多值几成
  shield: { cut: 0.2, stun: 3, inv: 1.2 },                 // 货挡一下：少值几成、保安晕多久、人多久不会再被扑中
  drop: { cut: 0.1, back: 2, r: 1.1, stun: 2.5 },          // 被抓：货少值几成、挣脱后几秒内碰到自动抱起、多近算碰到、抓人的保安倒地多久
};

/** 进场前把这一单摆成固定条件。plan 由外壳给，没有就按种子挑；网址参数只在调试时管用 */
export function prepareRun(run, debug) {
  const T = TUNE.play, k = Math.floor(run.seed / 7), plan = (run.plan ||= { cut: k & 1 ? 'front' : 'vault', spot: k & 2 ? 'left' : 'right' });
  if (debug) { const q = new URLSearchParams(location.search), c = q.get('cut'), s = q.get('spot'); if (c === 'front' || c === 'vault') plan.cut = c; if (s === 'left' || s === 'right') plan.spot = s; }
  run.stats = { ...run.stats, hearts: T.hearts, flash: T.flash, insure: T.insure }; run.time = T.time; run.trophyTaken = false; run.intel = INTEL.find((x) => x.id === 'none') || run.intel;
  run.chase = { cut: null, spot: plan.spot, took: false, clock: false, bellAt: null, secs: null, takeSecs: null, loadSecs: null, home: false, q: null, shield: 0, flash: 0, grabs: 0, near: null, close: false, how: null, van: 0, treasure: 0 };
}
const r1 = (v) => Math.round(v * 10) / 10;

export class Chase {
  constructor(S) {
    this.S = S; this.T = TUNE; this.rec = S.run.chase; this.v = new THREE.Vector3(); this.u = new THREE.Vector3();
    // —— 画面只读这些
    this.phase = 'quiet'; this.cut = null; this.guarded = null; this.t = 0; this.since = 0; this.near = 99; this.route = []; this.shieldLeft = 1; this.canLeap = false;
    this.ways = new Ways(S.grid, TUNE); this.bars = this.ways.bars; this.exits = this.ways.exits;
    // —— 自己记的
    this.item = null; this.out = false; this.clockT = 0; this.cutT = 0; this.step = 9; this.plan = null; this.againT = 0; this.zoneT = 0; this.reT = 0; this.resT = 0; this.grabbed = null; this.slowT = 0; this.pre = 0; this.clean = false; this.tap = false; this.flyT = 0; this.fx = this.fz = 0; this.leaped = false; this.slamT = 1e9;
    this.squad = new Squad(this); this._target(); this._fresh();
    this.stage = new ChaseStage(S, this);
  }
  /** 路变了：寻路网、去车尾的场、保安手里的场全部作废 */
  _fresh() { const S = this.S, D = S.guards; S.grid.invalidate(); S.vanField = null; D.field = null; D.bare = false; D.ft = 0; for (const g of D.list) g.think = 0; }
  get carrying() { return !!this.item && this.S.player.held?.item === this.item; }
  /** 掉在地上的镇店货 */
  _loose() { if (this.item) for (const l of this.S.items.loose) if (l.item === this.item) return l; return null; }

  // ---------------------------------------------------------------- 响铃与断路
  /** 展台前的提示（carry.js 调） */
  label(t) { t.touch = '抱起'; t.verb = `抱起「${this.S.run.bank.trophy.name}」`; t.sub = this.S.alarm ? '抱起来就跑，路会变' : '镇店货，一抱起来就响铃'; }
  /** 按住抱起（carry.js 调）。不扣时间，也不弹横幅：接下来半秒要静 */
  lift(t, T, dt) {
    const S = this.S; t.prog += dt / TUNE.lift; S.player.act('grab', 0.1); if (t.prog < 1) return;
    T.taken = true; S.carry._takeArt({ type: 'trophy', q: 1, trophy: true }, T.mesh); S.fx.emit('star', T.top, 18, { speed: 3, up: 3 }); this.take();
  }
  /** 刚抱起镇店货。断哪里现在就定：等到砸下来再量，人已经往门口跑出去两米了 */
  take() {
    const S = this.S, P = S.player; this.item = P.held.item; this.rec.took = true; this.t = 0; this.step = 0; this.plan = this.ways.choose(S.run.plan.cut, P.pos.x, P.pos.z); this._fresh();
    if (S.alarm) { this.cutT = -TUNE.late; this.squad.startle(); } else { this.phase = 'hush'; this.stage.hush(); }
  }
  /** 响铃。byClock：钟自己走完的（保安来，但不断路） */
  ring(byClock) {
    const S = this.S, D = S.guards; S.alarm = true; this.phase = 'run'; this.since = 0; this.rec.clock = byClock; this.rec.bellAt = r1(this.clockT);
    if (byClock) { S.time = 0; this.out = true; D.startAlarm(); S.ui.banner('安保到了！', '还能接着搬。现在装的货多值 20%，镇店货不加', 'bad', 2400); }
    else { D.wave = 1; D.waveT = TUNE.wave; this.cutT = 0; } // 头两个由 squad 派，第 12 秒起照常一波一波来
    S.people.arrive(); S.hud.hurt(); S.engine.shake(0.8); this.stage.bell();
  }
  /** 断路是一串动作：砸卷闸、弹侧窗、亮脚印、对讲机喊话 */
  _beats(dt) {
    const T = TUNE, S = this.S; this.cutT += dt;
    if (this.step === 0 && this.cutT >= T.slam) { this.step = 1; this._slam(); }
    if (this.step === 1 && this.cutT >= T.burst) { this.step = 2; this.stage.burst(); }
    if (this.step === 2 && this.cutT >= T.paws) { this.step = 3; this.againT = T.again; this.stage.route(this.route, this.guarded); }
    if (this.step === 3 && this.cutT >= T.talk) { this.step = 9; S.hud.radio(this.cut === 'front' ? '正门封死了！去守住侧窗！' : this.cut === 'vault' ? '圆门封死了！去守住正门！' : '守住正门，别让他跑了！'); }
  }
  _slam() {
    const S = this.S, P = S.player.pos, W = this.ways; let p = this.plan; if (p.cut && W.gap(p.cut, P.x, P.z) < TUNE.brink) p = W.choose(p.cut === 'front' ? 'vault' : 'front', P.x, P.z);
    this.cut = this.rec.cut = p.cut; this.guarded = p.guarded; if (p.cut) { this.bars[p.cut].on = true; this.squad.clear(this.bars[p.cut]); }
    this.bars.window.on = false; this._fresh(); this.route = this._way() || []; const L = this._loose(); if (L?.rest) S.items._settle(L); // 窗的碰撞盒跟卷闸一起换，画面上它晚一拍弹开，人离得远看不出来
    this.slamT = this.t; if (p.cut) this.stage.slam(p.cut); this.squad.assign(p.guarded);
  }
  /** 从玩家脚下回车尾的新路。正门有人守着就当它堵住，脚印指向没人守的侧窗 */
  _way() { const P = this.S.player.pos, shut = this.guarded === 'front' && this.cut !== 'front' && P.z > this.exits.front.z ? 'front' : null; return this.ways.path(P.x, P.z, shut) || (shut && this.ways.path(P.x, P.z)); }
  reroute() { if (this.step < 3 || this.phase !== 'run') return; this.againT = TUNE.again; const p = this._way(); if (p) { this.route = p; this.stage.route(p, this.guarded); } }

  // ---------------------------------------------------------------- 钟与加价
  /** 接管响铃以后的钟（heist.js 的 _clock 调）。原来的钟接着走，走完那一刻起才加价。返回 true：这一帧归我管 */
  clock(dt) {
    const S = this.S; if (this.phase === 'quiet') return false;
    if (!this.out) { S.time = Math.max(0, S.time - dt); if (S.time > 0 || !S.alarm) return true; this.out = true; S.ui.toast('原来的钟走完了，现在装的货多值 20%，镇店货不加', 'gold', 2400); }
    S.run.overstay += dt; return true;
  }
  greed() { return this.out && this.S.alarm ? Math.min(1.6, 1.2 + 0.1 * Math.floor(this.S.run.overstay / 15)) : 1; }

  // ---------------------------------------------------------------- 每帧
  update(dt, raw) {
    const S = this.S; if (this.slowT > 0 && (this.slowT -= raw) <= 0) this._unslow();
    if (S.phase === 'play') this._play(dt);
    this.stage.update(dt);
  }
  _play(dt) {
    const S = this.S, P = S.player; this.clockT += dt; if (this.rec.took) this.t += dt;
    if (this.phase === 'hush' && this.t >= TUNE.hush) this.ring(false);
    if (S.alarm) this.since += dt; if (this.phase === 'run' && this.step < 9) this._beats(dt);
    this.squad.tick(dt); this.squad.nearest(); this.near = this.squad.nd; const R = this.rec;
    if (S.alarm && this.near < (R.near ?? 50)) { const g = this.squad.nearest(); if (S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) R.near = this.near; } // 隔着墙的不算“追到跟前”
    if (this.phase === 'leap') { this._fly(dt); return; }
    this._recover(dt); this._press(dt);
    if (this.phase === 'run' && (this.againT -= dt) <= 0 && this.step > 3 && this.route.length && offPath(this.route, P.pos.x, P.pos.z) > TUNE.stray) this.reroute();
    this.zoneT = S.van.inZone(P.pos.x, P.pos.z) ? this.zoneT + dt : 0;
  }

  // ---------------------------------------------------------------- 被扑、被抓、捡回来
  /** 这一下不掉成色（carry.js 的 hurtArt 调）：抱起来头两三秒谁都得掉头，卷闸又是突然砸到眼前的，躲不开的不罚。label 是磕碰，没有就是急转 */
  spare(label) {
    if (!this.carrying) return false; if (!label) return this.t < TUNE.hush + TUNE.calm; const P = this.S.player.pos;
    return !!this.cut && this.t - this.slamT < TUNE.calm && this.ways.gap(this.cut, P.x, P.z) < 0.9;
  }
  /** 被扑中时手里有镇店货：货替人挡一下，不算被抓。每单一次（player.js 的 caught 调） */
  block(g) {
    if (!this.shieldLeft || !this.carrying) return false; const S = this.S, P = S.player, T = TUNE.shield; this.shieldLeft = 0; this.rec.shield = 1;
    this.item.q = Math.max(0.3, this.item.q - T.cut); P.inv = Math.max(P.inv, T.inv); this._knock(g, T.stun); S.hitStop(0.1); S.hud.flash('art'); S.floatP(`货替你挡了一下 -${Math.round(T.cut * 100)}%`, 'gold', 1.15); this.stage.shield(); return true;
  }
  /** 把保安撂倒 secs 秒，往远离玩家的方向摔 */
  _knock(g, secs) { const P = this.S.player.pos, dx = g.x - P.x, dz = g.z - P.z, l = Math.hypot(dx, dz) || 1; this.S.guards.stunG(g, secs, (dx / l) * 5, (dz / l) * 5, 2.4); g.stun = secs; g.t = 0; }
  /** 真被抓住：镇店货掉在脚边一米内，少值一成；别的货照旧撒一地（紧接着的 carry.scatter 管） */
  spill() {
    const S = this.S, P = S.player, h = P.held; if (!this.carrying) return; this.item.q = Math.max(0.3, this.item.q - TUNE.drop.cut); P.held = null;
    let a = P.yaw + Math.PI, n = 0; while (n++ < 8 && !S.grid.los(P.pos.x, P.pos.z, P.pos.x + Math.sin(a) * 0.9, P.pos.z + Math.cos(a) * 0.9, 0.25)) a += 0.8; // 挑一个没有墙的方向，免得掉进夹缝
    S.items.drop(h.item, P.pos.x, 0.9, P.pos.z, Math.sin(a) * 0.9, 2.4, Math.cos(a) * 0.9, { h: { type: 'trophy', mesh: h.mesh }, hold: 0.3, spin: 0, yaw: P.yaw });
  }
  _recover(dt) {
    const S = this.S, P = S.player, T = TUNE.drop;
    if (P.grab) this.grabbed = P.grab.guard; else if (this.grabbed) { const g = this.grabbed; this.grabbed = null; this._knock(g, T.stun); this.reT = T.back; }
    if (this.reT > 0) { this.reT -= dt; const L = this._loose(); if (L && !P.held && !P.busy && !P.grab && L.y < 0.7 && Math.hypot(L.x - P.pos.x, L.z - P.pos.z) < T.r) { this.reT = 0; S.items.remove(L, true); S.carry._takeArt(L.item, L.h.mesh); S.floatP('又抱起来了', 'good', 0.95); } }
    if ((this.resT -= dt) <= 0) { this.resT = 1; const L = this._loose(); if (L?.rest) S.items._settle(L); } // 兜底：滚到够不着的缝里就让它蹦回走得到的地方
  }

  // ---------------------------------------------------------------- 扑上车
  /** 离车尾多远。车尾是一条边，不是一个点；人在车两侧不算 */
  _tail(x, z) { const V = this.S.van.at, dz = z - V.rear; return dz < -0.2 ? 99 : Math.hypot(Math.max(0, Math.abs(x - V.x) - 0.9), Math.max(0, dz)); }
  /** 扑车不进 Interact 的列表：它要让着地上能捡的货，又要压过“手里占着”那种灰提示，见 prefer */
  _target() {
    const S = this.S, V = S.van.at, T = TUNE.leap;
    this.leapT = {
      x: V.x, z: V.rear, y: 2.75, r: T.r, pri: 0, mode: 'tap', kind: 'leap', touch: '上车', prog: 0, val: 0, near: (x, z) => this._tail(x, z),
      ready: (t) => { if (!this.canLeap) return 0; t.mode = this.tap ? 'tap' : 'hold'; t.auto = this.clean; t.verb = '扑上车！'; t.sub = this.carrying ? '抱着镇店货一起走' : S.player.held || S.player.bag.length ? '身上的货一起走' : S.run.cargo.length ? `已装 ${money(S.van.value)}` : '车厢还是空的'; return 1; },
      down: (t) => { t.prog = 0; if (this.tap) this.leap(); }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => { if (this.phase === 'leap' || S.phase !== 'play') return; t.prog += dt / T.hold; if (this.tap || t.prog >= 1) this.leap(); },
    };
  }
  /** 记住刚按下的动作键：进圈前按早一点也算。这一下要是被别的交互用掉了（捡金条、挣脱），就不作数 */
  _press(dt) {
    const S = this.S, P = S.player, b = S.input.btn('action'), I = S.interact; this.pre = Math.max(0, this.pre - dt);
    if (I.active && I.active !== this.leapT) { this.pre = 0; this.clean = false; }
    if (P.grab) { this.pre = 0; this.clean = false; } else if (b.pressed) { this.pre = TUNE.leap.pre; this.clean = true; } else if (!b.down) this.clean = false;
    this.tap = Math.min(this.near, this.squad.down) < TUNE.leap.safe; /* 躺着的也算：货刚替人挡一下、刚丢完闪光弹，正是最该一点就走的时候 */ this.canLeap = this.phase === 'run' && !P.grab && !P.busy?.lock && this._tail(P.pos.x, P.pos.z) <= TUNE.leap.r;
  }
  /** Interact 挑完目标后问一声：地上有能捡的货就让着它，否则扑车优先（手里占着的灰提示也让开） */
  prefer(best) {
    if (best?.busy && best.dim && this.carrying) best = null; // 抱着镇店货逃命时，沿路每件货都冒一句“手里占着”太吵
    if (!this.canLeap || (best && !best.dim) || !this.leapT.ready(this.leapT)) return best; const t = this.leapT; t.dim = false;
    if (this.pre > 0 && this.tap && !this.S.input.btn('action').pressed) { this.leap(); return null; } return t;
  }
  /** 扑！手里、背上的东西一起进车厢，人飞进去，车马上开 */
  leap() {
    if (this.phase !== 'run') return; const S = this.S, P = S.player, C = TUNE.close, g = this.squad.nearest(), near = !!g && this.squad.nd <= C.r && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05); this.phase = 'leap'; this.canLeap = false; this.leaped = true; this.flyT = 0; this.fx = P.pos.x; this.fz = P.pos.z; this.pre = 0;
    S.cancelBusy(); P.busy = { lock: true, yaw: Math.PI, action: 'throw' }; P.inv = 9; P.vx = P.vz = 0; this._board();
    if (near) {
      this.rec.close = true; const c = S.run.cargo.find((q) => q.trophy); if (c) { const v = Math.round(c.value * C.bonus); c.value += v; S.van.value += v; }
      this.squad.miss(g); S.hs = 0; this.slowT = C.slow; S.game.timeScale = C.rate; // 慢动作里不再叠加顿帧，否则会像卡死
    }
    this.stage.leap(near);
  }
  /** 抱着的全部装车；装不下又不值得换的留在地上 */
  _board() {
    const S = this.S, P = S.player, V = S.van, h = P.held, a = this.u, put = (type, o) => { const r = V.load(type, { dur: 0.36, arc: 0.5, spin: 0.5, ...o }); if (!r && o.h) S.items.kill(o.h); };
    if (h?.kind === 'art') put(h.item.type, { q: h.item.q, trophy: h.item.trophy, seed: h.item.seed, from: h.mesh.position, h: { type: h.item.type, mesh: h.mesh }, spin: 0 });
    if (h?.kind === 'stack') while (h.bars.length) { S.carry._barPos(h, h.bars.length - 1, a); const b = h.bars.pop(); S.items.tint(b.h, null); put('gold', { from: a, h: b.h }); }
    if (h?.kind === 'sack') { S.carry.prev.visible = false; P.ch.anchors.shoulder.getWorldPosition(a); for (const q of h.h) put('coin', { from: a, h: q }); }
    P.held = null; if (!P.bag.length) return; P.back(a); const W = (b) => S.level.val(b.type, b.q); for (const b of P.bag.sort((p, q) => W(q) - W(p))) put(b.type, { q: b.q, from: a }); P.bag.length = 0; P.bagSlots = 0; P.ch.setBag(0);
  }
  _fly(dt) { // 位置每帧由这里盖过去（player.js 会把人推出车身、按回地面）
    const S = this.S, P = S.player, V = S.van.at, u = Math.min(1, (this.flyT += dt) / TUNE.leap.fly), x = V.x + Math.max(-0.5, Math.min(0.5, this.fx - V.x)); P.pos.set(this.fx + (x - this.fx) * u, 0.62 * u + Math.sin(u * Math.PI) * 0.75, this.fz + (V.rear - 0.7 - this.fz) * u); if (u >= 1) S.leave();
  }
  _unslow() { this.slowT = 0; if (this.S.phase !== 'busted') this.S.game.timeScale = 1; }

  // ---------------------------------------------------------------- 装车
  /** 镇店货进了装卸区先不自动装，给人留出“抱着扑进去”的工夫（carry.js 的 _dock 调） */
  linger() { return this.S.alarm && this.carrying && this.zoneT < TUNE.linger; }
  /** 镇店货一定装得下：从最便宜的踢起，腾够为止（van.js 的 load 调） */
  room(w) {
    const V = this.S.van, need = V.weight + w - V.cap, pick = []; let kg = 0, lose = 0;
    if (need > 1e-6) for (const c of this.S.run.cargo.filter((q) => !q.trophy).sort((a, b) => a.value / a.weight - b.value / b.weight)) { pick.push(c); lose += c.value; if ((kg += c.weight) >= need - 1e-6) break; }
    return { pick, lose };
  }
  loaded(c) { if (!c.trophy) return; const R = this.rec; R.home = true; R.q = c.quality ?? 1; R.loadSecs = this.S.alarm ? r1(this.since) : null; }
  /** 驾驶门：抱着镇店货坐不进去，提醒去车尾，免得手一滑把它扔了。返回 0 就照旧 */
  door(t) { if (!this.carrying) return 0; t.verb = '抱着镇店货坐不进去'; t.sub = '绕到车尾扑上去'; t.val = 0; return 2; }

  // ---------------------------------------------------------------- 收尾
  /** 开走或失手，记账（heist.js 的 _finalize 调） */
  settle(ok) {
    const S = this.S, R = this.rec, c = S.run.cargo.find((q) => q.trophy); this.phase = 'gone'; this.canLeap = false; if (!ok) this._unslow();
    R.how = !ok ? 'busted' : this.leaped ? 'leap' : 'door'; R.secs = ok && S.alarm ? r1(this.since) : null; R.takeSecs = ok && R.took ? r1(this.t) : null; /* 抱起到开走：钟先走完才去拿的，光看铃响到开走会把前面搬货的时间也算进去 */ R.flash = S.run.stats.flash - S.haz.flashes; R.grabs = S.run.grabs; R.home = !!c; R.treasure = c ? c.value : 0; R.van = S.run.cargo.reduce((a, q) => a + q.value, 0); if (R.near !== null) R.near = r1(R.near); if (R.q !== null) R.q = +R.q.toFixed(3);
  }
  dispose() { if (this.slowT > 0) this._unslow(); this.stage.dispose(); }
}
