// 金库场景：流程（破门 → 搬运 → 安保赶到 → 撤离/被捕）与各子系统的装配。
// 故事里警报在破门时就被柜员按下了，倒计时是安保赶来的路程。两件事分开记：S.alarm = 铃响了、安保已经到了；S.out = 原来那口钟走完了。
// 平时两样同时发生；抱起镇店货会提前拉铃，那时 alarm 先真，钟照走，走完 out 才真——加价和星级只认 out。
// 道具、地点、老物件、追逐全是插件：钩子表和一帧的先后见 mods.js，装哪些见 modlist.js。这里只管走钟、拉铃、算响声、进出场。
import * as THREE from 'three';
import { breathe, disposeTree, sliceWork } from '../core/engine.js';
import { cullBeforeRender } from '../core/cull.js';
import { trimShadows } from './pool.js';
import { beginBit } from './breakin/gags.js';
import { ToyBatch } from './batch.js';
import { Reflection } from '../core/reflect.js';
import { Bus, clamp, freshHint, makeRng, money } from '../core/util.js';
import { Mult } from '../core/mult.js';
import { fontsFor } from '../core/fonts.js';
import { TOOL_KEYS } from '../data/kit.js';
import { LOOT } from '../data/loot.js';
import { PACE } from '../data/tune/quality.js';
import { FEEL, TIME } from '../data/tune/heist.js';
import { NOISE } from '../data/tune/kit.js';
import { L, Z, plural } from '../i18n.js';
import { bankKinds } from '../art/cast3/bank.js';
import { specialKinds } from '../art/cast3/special.js';
import { primeSkins, releaseSkins } from '../art/castSkin.js';
import { releaseUniforms } from '../art/characterCast.js';
import { initMaterials } from '../art/materials.js';
import { Particles } from '../art/fx.js';
import { MAPS } from '../data/maps/index.js';
import { compose } from '../game/deal.js';
import { Items } from './items.js';
import { Level } from './level.js';
import { darkLook, lookOf, mix } from './looks.js';
import { Rig } from './light.js';
import { Interact } from './interact.js';
import { VanDock } from './van.js';
import { Player } from './player.js';
import { Carry } from './carry.js';
import { Heavy } from './heavy.js';
import { Crack } from './crack.js';
import { Hazards } from './hazards.js';
import { dealAhead, plotAhead, warmBank } from './warm.js';
import { Guards, idleGuards } from './guards.js';
import { Crew } from './crew.js';
import { CamRig } from './cam.js';
import { Hud } from './hud.js';
import { Tutorial } from './tutorial.js';
import { FrontDoor } from './door.js';
import { People } from './people.js';
import { BreakIn } from './breakin.js';
import { SHOWS } from './show/index.js';
import { Take, lower } from './take.js';
import { TRACK_NAMES } from '../audio/audio.js';
import { install, words } from './modlist.js';

const _v = new THREE.Vector3();
const LEAVE = 1.7;
/** 对讲机里的动静：[还剩几秒, 说什么] */
const RADIO = [L('还有 30 秒到，看住出口！', '30 seconds out. Watch the doors!'), L('看到银行了，准备冲进去！', 'I see the bank. Get ready to go in!')], NEAR = L('看到他们的车了，准备冲进去！', 'I see their van. Get ready to go in!'); // NEAR：赌场、豪宅、印钞厂、码头不是银行
/** 换货提示里怎么数：[中文带量词, 英文单数]。没写的说“件” */
const UNIT = { cash: ['捆钞票', 'cash'], gold: ['根金条', 'gold bar'], coin: ['袋金币', 'gold coin sack'], painting: ['幅名画', 'painting'], pallet: ['垛钞票', 'cash pallet'], statue: ['尊金像', 'gold statue'], token: ['枚金虎币', 'Tiger Coin'] };
const count = (t, k) => { const u = UNIT[t], n = LOOT[t].name; return u ? L(`${k} ${u[0]}`, plural(k, u[1], t === 'cash' ? 'cash' : undefined)) : L(`${k} 件${n}`, `${k} ${lower(n)}`); };
/** 没有进场演出的地方（零号金库）：直接能动 */
const NOSHOW = { mode: null, done: {}, bell: 0, rate: () => 1, update() {}, veil() {}, dispose() {} };

export class HeistScene {
  static prefetch(game, place, card) {
    if (!place && game.state.d.stat.runs) return; // 结算回街还没选下一家。新档第一单没有选卡，仍提前做。
    idleGuards(game, place); if (card || !place) dealAhead(game, card);
  }
  async prime() { if (this.run.place.kind === 'bank') await warmBank(this); }
  constructor(ctx) { Object.assign(this, ctx); this.ctx = ctx; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(); }

  async enter({ run }) {
    this.teardown();
    initMaterials(this.engine);
    await fontsFor([run.place.name, run.kit.name || '', L('装车上营业中押运位', 'LOAD HERE OPEN ARMORED'), Z('装车上营业中0123456789'), ...words(run)]); // 画在贴图上的字；取不到也照样开场
    const pal = run.place.pal, scene = (this.scene = new THREE.Scene());
    this.run = run; this.hints = new Map(); this.t = 0; this.paint = this.hudTime = 0; this.phase = 'boot'; this.alarm = false; this.time = run.time; this.hs = 0; this.vanField = null; this._refT = 0; this._tick = 99; this.sw = null; this._scr = false; this._t0 = null;
    this.bus = new Bus(); this.mult = new Mult(); this.rng = makeRng((run.seed ^ 0x5eed) >>> 0); this.take = new Take(this); this.out = false; this.quiet = 0; this.areas = null; this.clockTalk = true; this.warm = []; this._n = {};
    scene.background = new THREE.Color(mix(pal.bg, '#1a0f0c', 0.08)); scene.fog = new THREE.Fog(scene.background, 48, 96);
    const dark = false; this.dark = dark; /* 停电那晚的画面，等突发插件来开 */ this._bloom0 = this.engine.bloom; this.engine.bloom = { strength: dark ? 0.5 : 0.3, radius: 0.5, threshold: 1.3 };
    this.light = new Rig(this, dark ? darkLook(lookOf(run)) : lookOf(run));
    const rf = (this.rf = scene.userData.reflect = new Reflection(this.engine, { far: 110 }));
    await breathe();
    this.items = new Items(this); this.level = new Level(this, compose(MAPS[run.map], run.hand)); /* 今晚的牌落到地图上 */ await this.level.build(); this.grid = this.level.grid; if (this.engine.mobile) await breathe(); this.light.build(this.level); this.light.hideIn(rf); rf.hide.push(this.level.floor.group); rf.small = 0.02;
    await breathe();
    this.interact = new Interact(this); this.van = new VanDock(this); if (this.engine.mobile) await breathe(); if (!run.place.wet) rf.hide.push(this.van.root); /* 干的沥青不反光，车不用进镜子 */ this.fx = new Particles(this.engine.quality === 'low' ? 260 : 460); scene.add(this.fx.object);
    this.player = new Player(this); this.carry = new Carry(this); this.heavy = new Heavy(this); this.crack = new Crack(this); this.haz = new Hazards(this);
    await breathe();
    this.guards = new Guards(this); this.crew = new Crew(this); if (this.engine.mobile) await breathe(); this.cam = new CamRig(this); this.camera = this.cam.cam;
    this.door = new FrontDoor(this); if (this.engine.mobile) await breathe(); this.people = new People(this); rf.hide.push(this.door.root); // 正门、银行里的人（倒影里不画门的残骸）
    await breathe();
    install(this, this.debug); if (this.engine.mobile) await this.mods.buildInParts(sliceWork(this.engine)); else this.mods.call('build'); this._listen(); if (this.engine.mobile && run.place.kind === 'bank') plotAhead(this); // 插件：构造 → build，都赶在剔除、合批、预编译之前
    const { pools } = this.items; cullBeforeRender(scene, this.camera, this.light.probe, (visit) => { for (const t in pools) for (const p of pools[t].parts) visit(p.cull, pools[t].hi); }); trimShadows(scene, this.camera, this.light, this.engine.fastPath ? this.areas.rooms : []);
    await breathe();
    this.hud = new Hud(this); this.mods.call('hud', this.hud.root); this.tut = new Tutorial(this);
    this._door();
    this.input.setLayout('heist', { action: [L('动作', 'Use'), 'gloves'], throw: null, tool: null });
    this.audio.music(this._song === 'heist' ? 'heist' : null, 0.12); // 有自己曲子的地方，进场演出时先不放，人能动那一刻才起
    // 破门演出：头一次来演全套，再来只演短的；调试直接开始（intro=1 / intro=short 强制演）
    const want = new URLSearchParams(location.search).get('intro'), seen = this.state.d.seen['bk.' + run.place.id]; this.phase = 'intro'; this._said = 0;
    this.ui.banner(run.place.name, run.place.sub, 'gold', 2300);
    const mode = this.ctx.prepareBank ? null : want === '1' ? 'full' : want === 'short' ? 'short' : this.debug ? null : seen ? 'short' : 'full', Show = SHOWS[run.place.id] || BreakIn;
    this.show = run.plan.act || run.plan.mini ? NOSHOW : new Show(this, mode, seen);
    this.ctx.prepareBank?.(this); // 体检的固定巡逻队和机位也要参加合批、试画
    if (this.engine.mobile) await breathe();
    if (!new URLSearchParams(location.search).has('nobatch')) (this.batch = new ToyBatch(this)).build(scene); if (!this.show.mode) this._startPlay(); else beginBit(this);
    // 按这次真正造出来的人点名，包括地点演出、破门和藏在车里的伙计。警报后的增援不一定在场。
    const kinds = new Set(['guard', 'swat']); scene.traverse((o) => { const kind = o.material?.userData?.skin; if (kind) kinds.add(kind); });
    await primeSkins(kinds);
  }
  /** 藏着的东西（S.warm 里登记的）在黑幕里先露一面，跟着第一帧画出来，下一帧再藏回去：贴图和顶点提前进显存 */
  views() { if (this.engine.mobile && this.run.place.kind === 'bank') return []; this._peek = this.warm.map((o) => { const q = [o, o.visible, o.frustumCulled]; o.visible = true; o.frustumCulled = false; return q; }); return []; }
  /** 底座自己听的几件事 */
  _listen() {
    const B = this.bus; B.on('loaded', (c, plan) => { this._swap(c, plan); if (!c.m.hoop) this.hud?.kick(this.hud.e.total, 'pop'); });
    B.on('clock', (left) => { const k = TIME.radio.indexOf(left); if (k >= 0 && this.clockTalk && !this.alarm) this.hud.radio(k === 1 && this.run.place.kind !== 'bank' ? NEAR : RADIO[k]); });
  }

  // ---------------------------------------------------------------- 小工具（子系统共用）
  /** 星只跟着钟走完以后的时间涨，提前响铃不算 */
  stars() { return Math.min(5, this.run.stars0 + Math.floor(this.run.overT / TIME.star)); }
  floatP(text, kind, size = 1) { if (kind==='info' && this.run.place.kind==='bank' && !freshHint(this,text)) return; _v.set(this.player.pos.x, 2.15, this.player.pos.z); this.ui.floatAt(_v, this.camera, text, kind, size); }
  floatV(text, kind, size = 1) { _v.set(this.van.at.x + (this.rng() - 0.5) * 0.9, 2.5, this.van.at.rear); this.ui.floatAt(_v, this.camera, text, kind, size); }
  puff(p, n = 2) { _v.set(p.x, 0.12, p.z); this.fx.emit('dust', _v, n, { speed: 0.9, up: 0.5, size: 0.16 }); }
  hitStop(s) { this.hs = Math.max(this.hs, s); }
  /** 摄像头、巡逻、挤在车边的保安看多远（米）。0 = 看不见 */
  vis(who) { return this.mods.fold('vision', who?.range ?? (who === 'cam' ? 8.5 : 6.5), who) * this.mult.get('vision'); }
  /** 实心的东西变了（门开了、柜子推走了）就叫一次：寻路全部重算 */
  refreshPaths() { this.grid.invalidate(); this.vanField = null; this.guards?.stale(); }
  /** 响声。先问插件（软垫、喇叭在这里改），再扣钟——铃响以后改成下一波来得更早，最后发事件。kind 见 NOISE.lv */
  noise(sec, text, at, kind = 'misc') {
    const P = this.player.pos, n = this._n; n.raw = sec; n.sec = sec * this.run.stats.noise; n.text = text; n.x = at?.x ?? P.x; n.z = at?.z ?? P.z; n.kind = kind; n.mute = false;
    n.lv = NOISE.lv[kind] || (sec >= NOISE.big ? 3 : sec >= NOISE.loud ? 2 : 1); this.mods.call('noise', n); if (n.mute) n.sec = n.lv = 0;
    if (!this.alarm) this.time = Math.max(0.01, this.time - n.sec); else this.guards.waveT = Math.max(0.5, this.guards.waveT - n.sec);
    if (n.lv >= 2) this.quiet = 0; if (n.lv > this.run.loud) this.run.loud = n.lv; if (n.lv > 0) this.people.flinch(n.x, n.z, 9);
    if (n.sec > 0 && n.text) this._lost(n.sec, n.text, n.x, at?.y || 0, n.z); this.bus.emit('noise', n); return n;
  }
  /** 只扣钟，不算响声（老虎吐币、插件的代价） */
  hurry(sec, text, at) { if (this.api.coach?.clock() || this.out || !(sec > 0)) return; this.time = Math.max(0.01, this.time - sec); const P = this.player.pos; if (text) this._lost(sec, text, at?.x ?? P.x, at?.y || 0, at?.z ?? P.z, true); }
  _lost(sec, text, x, y, z, clock = !this.alarm) {
    _v.set(x, y + 2.3, z); if (!clock) { this.ui.floatAt(_v, this.camera, text, 'bad', 0.95); return; }
    const n = sec < 1 ? sec.toFixed(1) : String(Math.round(sec * 10) / 10); this.ui.floatAt(_v, this.camera, L(`-${n}秒 ${text}`, `-${n}s ${text}`), 'bad', 1.15); this.hud.lost(sec, text);
  }
  refuse() { if (this._refT > this.t) return; this._refT = this.t + 2.2; this.audio.play('deny'); this.ui.toast(L('车满了，换贵的', 'Full. Trade up'), 'bad', 1800); }
  /** 换货记账：一次卸货里换下多少、补进多少，停手后合并成一条提示 */
  _swap(c, plan) {
    let w = this.sw; if (!plan.pick.length && !w) return; if (!w) w = this.sw = { n: {}, net: 0 };
    for (const o of plan.pick) { w.n[o.type] = (w.n[o.type] || 0) + 1; w.net -= o.value; } w.net += c.value; w.t = 0.45;
  }
  _swapFlush() {
    const w = this.sw, what = Object.entries(w.n).map(([t, k]) => count(t, k)).join(L('、', ', ')); this.sw = null;
    this.ui.toast(w.net > 0 ? L(`换下 ${what}，净赚 ${money(w.net,true)}`, `Swapped out ${what}, up ${money(w.net,true)}`) : L(`换下 ${what}`, `Swapped out ${what}`), 'info', 2000);
  }
  cancelBusy() { this.player.busy?.cancel?.(); this.player.busy = null; this.interact.reset(); }
  itemBounce(L, v) { if (v < 2.2) return; if (v > 5) this.people.flinch(L.x, L.z, 4.5); const vol = clamp(v / 9, 0.12, 0.7); if (L.type === 'coin') { this.audio.play('land', { vol }); this.puff(L, 3); if (v > 5) this.fx.emit('coin', _v.set(L.x, 0.2, L.z), 4, { speed: 2, up: 2 }); } else if (L.type === 'gold') this.audio.play('gold', { vol: vol * 0.7, rate: 0.8 + this.rng() * 0.3 }); }
  /** 搬空比例：按每件的基准价值算，不含任何加价 */
  clearRatio() { return clamp(this.van.base / (this.level.total || 1), 0, 1); }

  // ---------------------------------------------------------------- 驾驶座
  _door() {
    const d = this.grid.van.door, S = this;
    this.interact.add({
      x: d.x, z: d.z, y: 2.7, r: 1.35, pri: -0.2, kind: 'leave', ic: 'tab_van', touch: L('上车', 'Drive'),
      ready: (t) => {
        const P = S.player; if (P.held?.kind === 'push') return 0; const empty = !S.run.cargo.length; t.verb = empty ? L('空车开走？', 'Leave with nothing?') : L('上车撤离', 'Drive away'); t.val = 0;
        const left = S._behind(); t.sub = left ? left : empty ? L('车厢还是空的', 'The van is empty') : L(`已装 ${money(S.van.value,true)}`, `${money(S.van.value,true)} loaded`); return 1;
      },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; }, hold: (t, dt) => { t.prog = (t.prog || 0) + dt / (S.run.cargo.length && !S._behind() ? FEEL.leave : FEEL.leaveEmpty); /* 要丢东西的，和空车一样得多按一会儿 */ S.player.slow = 0.2; if (t.prog >= 1) S.leave(); },
    });
  }

  /** 从驾驶座开走会丢下什么：说清是手里的还是背包里的、值多少钱；什么都不丢返回 '' */
  _behind() {
    const P = this.player, H = P.held?.empty ? null : P.held, T = this.take, bag = P.bag.length > 0; if (!H && !bag) return ''; let v = 0; const add = (it) => { if (it && !LOOT[it.type].free) v += T.worth(it); };
    P.bag.forEach(add); if (H?.bars) { for (const b of H.bars) add(b.it); add(H.top?.item); } else if (Array.isArray(H?.h)) for (const q of H.h) add(q.it); else add(H?.item);
    const m = v ? money(v,true) : ''; return !bag ? L(`手里的带不走 ${m}`, `You'd lose what you're holding ${m}`) : H ? L(`手里和背包里的带不走 ${m}`, `You'd lose your bag and what you're holding ${m}`) : L(`背包里的带不走 ${m}`, `You'd lose what's in your bag ${m}`);
  }

  // ---------------------------------------------------------------- 流程
  _startPlay() { if (this.phase !== 'intro') return; this.phase = 'play'; this._t0 = this.t; this.level.vaultDoor?.set(1); this.ui.bannerEl.hidden = true; this.tut.start(); this.mods.call('start');
    const p = this.run.plan; if (p.hint) this.audio.play(p.hint === 'pot' ? 'potgong' : 'squawk'); if (p.say && !this.tut.early && !this.api.coach?.active && !p.big && !p.mini && !p.act && !/\.tier\d$/.test(p.beat)) this.ui.toast(L(...p.say), 'info', 4000); // 今晚第一次碰上的规矩，开场说一句。档位规矩、大活各有自己的插件说
  }
  /**
   * 拉铃，重复叫没事。cause：'clock' = 钟自己走完；别的（trophy beam tiger …）都是提前响，钟照走。
   * 插件的 ring 可以先压住，自己稍后带 force 再拉；soft = 不砸门、声音小一半
   */
  ring(cause, { force = false, soft = false } = {}) {
    if (this.alarm || this.phase !== 'play') return false; if (!force && this.mods.first('ring', cause)) return false;
    const run = this.run, P = this.player.pos; this.alarm = true; run.alarmBy = cause; run.alarmAt = this.t; this.guards.startAlarm(); this.people.arrive(); this.hud.hurt(); this.engine.shake(soft ? 0.3 : 0.8);
    this.audio.play('alarm', { vol: soft ? 0.5 : 1 }); this.audio.play('doorbang', { vol: soft ? 0.5 : 1 });
    if (cause === 'clock') this.ui.banner(L('安保到了！', "They're here!"), L('还能接着搬，别被抓住', "Keep loading. Just don't get caught."), 'bad', 2200);
    this.quiet = 0; this.bus.emit('noise', { raw: 0, sec: 0, text: '', kind: 'bell', lv: 3, mute: false, soft, x: P.x, z: P.z }); this.mods.call('alarm', cause); this.bus.emit('alarm', { cause }); return true;
  }
  _finalize(ok, how) {
    const r = this.run; this.mods.call('leave', ok); this.bus.emit('leave', ok); const T = { mul: 1, bonus: 0, lines: [] }; this.mods.call('tally', T); r.whole = T;
    r.stars = this.stars(); r.clear = this.clearRatio(); r.left = this.level.remain(); r.hearts = this.player.hearts; r.used = this._t0 === null ? 0 : this.t - this._t0; r.how = how; this.tut.finish(ok && r.cargo.length > 0);
  }
  /** 开走。how：'door' 从驾驶座上车 | 'leap' 被追着扑上车 */
  leave(how = 'door') {
    if (this.phase !== 'play') return; this.cancelBusy(); this.van.board(this.player,this.crew.list); const crew = this.crew.board(); if (this.sw) this._swapFlush(); this._finalize(true, how); this.phase = 'leaving'; this.leaveT = 0; const P = this.player; P.hidden = true; P.vx = P.vz = 0; P.held && this.carry.release();
    if (crew > 0) this.ui.toast(L(`伙计抱着货跳上车 +${money(crew,true)}`, `Your crew jumped in with ${money(crew,true)}`), 'good', 1800); this.audio.play('board'); this.audio.play('engineStart', { delay: .85 }); this.input.setLayout(null); this.hud.tut(null); this.hud.root.classList.add('out'); beginBit(this);
  }
  busted(g) {
    if (this.phase !== 'play') return; this._finalize(false, 'busted'); this.run.busted = true; this.phase = 'busted'; this.bustT = 0; this.cancelBusy(); this.audio.play('bust'); this.engine.shake(0.9); this.game.timeScale = 0.25;
    this.ui.banner(L('被捕了！', 'Busted!'), this.run.warOf ? L('这封战书这次算零分', 'This try scores zero') : this.run.cargo.length ? L('车里的货还能保住一部分', 'You keep some of what was in the van') : L('两手空空……', 'Nothing to show for it…'), 'bad', 2600); this.player.grab = { t: -99, dur: 99, guard: g }; this.input.setLayout(null); beginBit(this);
  }
  /** 暂停页“退出这一单”：当场收尾、记账。已经被抓的照被抓算 */
  quit() { const r = this.run; if (!r || this.phase === 'done') return; if (this.phase !== 'busted') { if (this.phase !== 'leaving') this._finalize(false, 'quit'); r.quit = true; r.how = 'quit'; } this._end(); }
  /** 车开动了、被抓的镜头：结局已定，不许再打开暂停页（不然能把到手的退成六成） */
  get canPause() { return this.phase === 'intro' || this.phase === 'play'; }
  /** 暂停的那一刻（main 叫）：蓄到一半的抛、按到一半的放下都作废，不然松开的按键会被当成松手发射 */
  onPause() { if (this.phase === 'play') this.carry.hush(); }
  _end() { if (this.phase === 'done') return; this.phase = 'done'; this.game.timeScale = 1; this.audio.stopLoops(); this.game.finishHeist(this.run); }

  // ---------------------------------------------------------------- 每帧
  update(dt, rawDt = dt) {
    if (!this.run || this.phase === 'boot' || this.phase === 'done') return;
    if (this._peek) { for (const [o, v, c] of this._peek) { o.visible = v; o.frustumCulled = c; } this._peek = null; }
    if (this.bit) { this.bit.tick(rawDt); return; }
    if (this.tut.hold > 0) { this.tut.wait(rawDt); return; }
    if (this.hs > 0) { this.hs -= rawDt; dt *= 0.05; }
    if (this.phase === 'intro') dt *= this.show.rate();
    // 碰撞、输入和视线每步照走。触屏只给旁人骨骼、光锥外观和面板限频，攒足时间再推进。
    this.paint += dt; this.hudTime += rawDt; const full = !this.engine.coarse || this.phase !== 'play' || this.hudTime >= PACE.hud || this.t === 0 || this.crack.lock;
    this.poseDt = full ? this.paint : 0;
    this.t += dt; const P = this.player, inp = this.input, live = this.phase !== 'intro'; this.show.update(dt, rawDt);
    if (this.api.coach?.tour) { this.api.coach.look(rawDt); this.paint = this.hudTime = 0; return; }
    if (this.phase === 'play') this._clock(dt); if (this.sw && (this.sw.t -= dt) <= 0) this._swapFlush();
    if (this.phase === 'play') {
      const k = this.run.kit;
      if (!k.tool && k.items.length && inp.btn('tool').pressed) this.floatP(L('这套行装不用道具键','No gadget button needed for this loadout'),'info');
      for (const key of TOOL_KEYS) if (k[key] && inp.btn(key).pressed) {
        if (P.grab) this.floatP(L('先挣脱保安！','Wriggle free first!'),'info');
        else if (this.mods.gadget(k[key],'tool',key)) this.bus.emit('tool',k[key]);
      }
    }
    if (live) P.update(dt); P.slow = 1; this.mods.call('update', dt, rawDt); if (!this.run || this.phase === 'done') return;
    this.interact.update(dt); this.carry.update(dt); this.crack.update(dt); this.heavy.update(dt); this.haz.update(dt); this.guards.update(dt); if (live) this.crew.update(dt); else this.show.veil(); this.door.update(dt); this.people.update(dt);
    if (this.bit) { this.bit.frame(0,rawDt); return; }
    if (this.phase === 'leaving') { this.leaveT += dt; this.van.depart(this.leaveT, dt); const r = this.van.root.position; if (this.leaveT > 1.05) this.fx.emit('smoke', _v.set(r.x + (this.rng() - 0.5) * 1.6, 0.25, r.z + 1.8), 2, { speed: 1.4, up: 0.8, size: 0.55 }); if (this.leaveT > 1.1 && !this._scr) { this._scr = true; this.audio.play('whoosh'); this.audio.loop('skid', 0.7); this.engine.shake(0.4); } if (this.leaveT >= LEAVE) { this._scr = false; this._end(); return; } }
    if (this.phase === 'busted') { this.bustT += rawDt; if (this.bustT > 2.1) { this._end(); return; } }
    this.items.update(dt); this.level.update(dt); this.van.update(dt); this.fx.update(dt); this.cam.update(dt); this.tut.update(dt); if (full) { this.hud.update(this.hudTime); this.paint = this.hudTime = 0; }
    // 骨骼和面板一起更新的那一拍尽量不抢着画影图。切镜头、演出和特殊地点仍逐帧画。
    if(this.engine.flexible && this.run.place.kind==='bank')this.scene.userData.pose=this.phase==='play' && !this.crack.lock ? !!full : null;
    this.light.update(dt); this._sound();
  }
  /** 走钟。铃是提前拉响的话，钟照走到底：走完才开始加价、涨星 */
  _clock(dt) {
    const run = this.run; if (!this.alarm) { this.quiet += dt; if (this.quiet > run.quietMax) run.quietMax = this.quiet; }
    if (this.mods.first('clock', dt)) return; dt *= this.mult.get('clock');
    if (!this.out) {
      this.time -= dt * (!this.alarm && this.haz.seen ? TIME.seen : 1); this._ticks(); if (this.time > 0) return;
      this.time = 0; this.out = true; this.mods.call('clockOut'); this.bus.emit('clock', 0); if (!this.alarm) this.ring('clock'); return;
    }
    const a = this.stars(); run.overT += dt; if (this.stars() > a) this._wanted();
  }
  /** 每过一整秒：最后十秒滴答、最后十五秒心跳、对讲机报时。看天色不看钟的地方（clockTalk 关掉）一声不出 */
  _ticks() {
    const run = this.run, s = Math.ceil(this.time), was = this._tick, talk = this.clockTalk && !this.alarm; if (s === was) return; this._tick = s;
    for (const k of TIME.radio) if (s <= k && was > k && run.time > k + 6) this.bus.emit('clock', k); // 一声巨响可能一口气扣掉好几秒，跨过去也算
    if (talk && s > 0) { if (s <= 10) this.audio.play('tick', { rate: s <= 5 ? 1.2 : 1 }); if (s <= 15) this.audio.play('heartbeat', { vol: 0.5 + (15 - s) * 0.03 }); }
    if (talk && !this.tut.early && !this._said && this.t > 1 && run.time - this.time > 2) { this._said = 1; this.hud.radio(L('收到警报，马上出发！', 'Got the alarm. On our way!')); }
  }
  _wanted() { this.audio.play('guardshout'); this.ui.toast(L(`通缉升级 · ${this.stars()} 星`, `Wanted level up · ${this.stars()} stars`), 'bad', 1500); }
  /** 平时放哪首：地点卡片写了 music、曲子也登记了就放它；铃响以后一律放警报段 */
  get _song() { const m = this.run.place.music; return !this.alarm && TRACK_NAMES.includes(m) ? m : 'heist'; }
  _sound() {
    const song = this._song;
    const run = this.run, talk = this.clockTalk, near = this.alarm ? 1 : talk ? clamp(1 - this.time / run.time, 0, 1) : 0.3; this.audio.music(this.phase === 'intro' && song !== 'heist' ? null : song, this.phase === 'intro' ? (this.show.done.bang ? 0.5 : 0) : this.alarm ? 1 : 0.12 + near * 0.6 + (talk && this.time < 15 ? 0.15 : 0));
    const live = this.phase === 'play' || this.phase === 'leaving', far = this.alarm || talk ? clamp(1 - this.time / 26, 0, 1) : 0; this.audio.loop('alarm', this.alarm && live ? 0.45 : this.show.bell * 0.34); // 刚按下时响一阵，之后只剩报警钮上的灯在闪
    this.audio.loop('siren', !live ? 0 : this.alarm ? 0.3 : 0.32 * far ** 1.6, { rate: 0.86 + far * 0.14 }); // 警笛从几条街外一路近过来
  }

  exit() { this.audio.stopLoops(); const job = this.teardown(true); this.input.setLayout(null); return job; }
  teardown(leaving = false) {
    if (!this.run) return; this.phase = 'done'; this.bit?.dispose(); this.tut?.clear(); this.mods?.dispose(); this.items?.rim(1); this._peek = null; if (this._bloom0) { this.engine.bloom = this._bloom0; this._bloom0 = null; } this.hud?.dispose(); this.show?.dispose(); this.engine.trauma = 0; this.scene.traverse((o) => { if (o.isLight) o.shadow?.dispose(); }); this.batch?.dispose(); const job = disposeTree(this.scene, leaving && this.engine); this.level?.dispose(); this.light?.dispose(); this.rf?.dispose(); this.run = null;
    for (const k of ['items', 'level', 'grid', 'interact', 'van', 'fx', 'player', 'carry', 'heavy', 'crack', 'haz', 'guards', 'crew', 'hud', 'tut', 'light', 'rf', 'door', 'people', 'show', 'batch', 'take', 'mods', 'api', 'mult', 'bus', 'rng', 'areas', 'warm', 'bitStock', 'puddles', 'vanField']) this[k] = null;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(); this.cam = this.hud = this._peek = null; // 旧场景整个松手：以前一直抱到下一单进门，几十兆画布和模型陪着老街白占
    releaseSkins(bankKinds); releaseSkins(specialKinds); releaseUniforms(); return job;
  }
}
