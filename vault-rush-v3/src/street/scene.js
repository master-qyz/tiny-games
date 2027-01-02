import { tabs } from '../game/progress.js';
// 老街：把街（town）、天光（light）、镜头（cam）、街坊（folk）、演出（show）和几块面板装在一起，管“现在在干什么”。
//   mode：title 标题 | opening 开场 | home 回街的演出 | free 自己逛 | depart 出发。page：free 时面板停在哪一页（收起来就是 null）
// 街是常驻的：低画质以外离开时不拆，再进来只换变了的那几块。演出靠一份倒回去的副本（live），存档在进街那一刻就记好了，演到一半关网页也不差结果。
// 手指、焦点节点在 street/hands.js；界面外壳是 street/ui/shell.js，七页在 street/ui/pages/，结算小票是 street/ui/result.js。main.js 只认 enter / update / exit / dispose / scene / camera / api。
import { breathe as NAP } from '../core/engine.js';
import { ENTRY } from '../data/tune/quality.js';
import { warmView } from '../core/warm.js';
import { STD } from '../core/pad.js';
import * as THREE from 'three';
import { L } from '../i18n.js';
import { h } from '../core/util.js';
import { focus } from '../core/focus.js';
import { releaseArt } from '../art/artworks.js';
import { Particles } from '../art/fx.js';
import { trimGeos } from '../art/kit.js';
import { disposeTree } from '../core/engine.js';
import { LOOP_NAMES } from '../audio/audio.js';
import { openSettings, openStreetPause } from '../ui/settings.js';
import { ON_VAN } from '../data/gear.js';
import { PLAZA, RELICS, SETS, SHOPS, SHOP_IDS } from '../data/street.js';
import { STREET } from '../data/tune/street.js';
import { ready } from '../data/ready.js';
import { readyFolk, titleFolk } from './people/load.js';
import { streetKinds } from '../art/cast3/street.js';
import { CREW_KIND } from '../art/characterCast.js';
import { primeSkins } from '../art/castSkin.js';
import { cast } from '../data/cast.js';
import { HEAD } from '../data/headlines.js';
import { NEW_CAST, PAST_CAST } from './show/photo.js';
import { PHASES, SHOP_AT, SHOTS } from '../data/town.js';
import { banks } from '../data/places.js';
import { ensure } from '../game/night.js';
import { crewList, fix } from '../game/kit.js';
import { bar as xpBar, points } from '../game/level.js';
import { homecoming, shown, visit } from '../game/street.js';
import { Garage } from '../hub/garage.js';
import { DECOR_ART, Town, planOf } from './town.js';
import { StreetLight } from './light.js';
import { Folk } from './people/folk.js';
import { Talk } from './people/talk.js';
import { Runner } from './show/runner.js';
import { SHOWS } from './show/index.js';
import { park, playlist, rewind } from './show/arrive.js';
import depart from './show/depart.js';
import { play as combine } from './show/combine.js';
import opening, { warmPast } from './show/opening.js';
import { bind } from './hands.js';
import { api } from './show/stage.js';
import { shootNow } from './press.js';
import { INDOOR, PAGES, mountShell } from './ui/shell.js';
import { openPapers } from './ui/paper.js';
import { openLamps } from './ui/lamps.js';
import { openBoard, openWar } from './ui/war.js';
import { warOpen } from '../game/war.js';
import { festDue } from './lampbook.js';
import { prepareHaul } from './ui/haul.js';
import { mountResult } from './ui/result.js';
import { bankCard, foundCard, giftCard, gifts, payCard, upCard } from './ui/unlock.js';
import { inviteCards, newTicket } from './ui/invite.js';
import { backfill, untold } from './ui/found.js';
import { tell, words } from './ui/said.js';
import { ShellCam } from './ui/view.js';
import { mountTitle } from './ui/title.js';
import { advise, next, nextSite, pageOf } from './ui/model.js';
import './ui/street.css';

/** 屏幕怎么摆：wide 横着的平板、电脑 | flat 手机横着 | tall 竖着 */
const shapeOf = (W, H) => (W > H ? (H < 560 ? 'flat' : 'wide') : 'tall');
/** 别处还在用的旧页名 → 现在是哪一页 */
const ALIAS = { base: 'gear', site: 'street', plaza: 'street', relics: 'trophy', tonight: 'job', ticket: 'job' };
/** 第三幕打完了、回家那段还没演到头（中途关了网页）：下回进街从头演 */
const owed = (d) => (d.story.finale.act > 3 && !d.story.ended ? 'homecoming' : null);
const copy = (d) => JSON.parse(JSON.stringify(d)), STILL = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** 街上一直有的小声音：[循环声, 第几档起, 多大声] */
const HUM = [['streetwind', 1, .5], ['pigeons', 2, .3], ['noodlepot', 1, .35, 'noodle'], ['polehum', 1, .2, 'barber'], ['washer', 1, .22, 'laundry'], ['sparrows', 3, .3], ['tram', 4, .25]];

export class StreetScene {
  static keep = (engine) => engine.quality !== 'low';
  constructor(ctx) {
    Object.assign(this, ctx); this.ctx = ctx; this.scene = this.street = new THREE.Scene(); this.camera = this.lens = new THREE.PerspectiveCamera(30, 1.6, .5, 420);
    this.mode = 'none'; this.page = null; this.pane = null; this.holds = new Set(); this.offs = []; this.t = 0; this.live = null; this.town = null; this.indoor = null; this.snap = null; this.note = []; this.pick = null;
    this.api = api(this);
  }

  // ---------------------------------------------------------------- 进街
  /** mode：title 标题页 | home 打完一单回来（sum 是结算） | free 直接逛（跳过没演的） | garage 逛，先开底子页。show：指定放哪一段大演出 */
  async enter({ mode = 'free', sum = null, show = null, fromPractice = false } = {}) {
    // 在小票前离开过，旧演出队列不能带进新一趟。没演完的从存档重排。
    releaseArt();
    const { state, game, ui, engine, audio } = this, gone = game.back; game.back = null; this.after = this.rest = null; this.mode = 'enter'; this.show = show; this.sum = sum || gone?.sum || null; this.note = [];
    if (gone) this.note.push([gone.kind === 'war' ? L('那封战书没打完，还在布告栏上', "You left a dare halfway. It's still on the board.") : L('上一单没做完，牌给你留着', 'Last job was cut short. Same cards tonight.')]);
    if (state.from === 'bak') { this.note.push([L('存档坏了，用了上一次的备份', 'Save was damaged. Loaded the last backup.')]); state.from = 'main'; } if (state.newer) this.note.push([L('存档来自更新的版本，请刷新页面', 'This save is from a newer version. Please refresh.'), 'bad']);
    const { d } = state, calm = (this.calm = mode === 'free' || mode === 'garage'); if (calm && !fromPractice) d.street.show.length = 0; const due = !!sum || d.street.show.length > 0; this.home = due ? homecoming(d, this.sum?.snap || null) : null;
    this.snap = this.sum?.snap || d.street.snap; if (!fromPractice) { visit(state, !!sum, this.home); if (d.stat.runs) ensure(d); state.touch(); } this.seen = this.mine = d; this.stale = false; this.live = due ? rewind(d) : copy(d); this.pick = null; // 选的第几张今晚卡。空着就停在上回去的那家
    this.el = h('div.st', { 'data-mode': 'enter' }); ui.screen.append(this.el); await this._build(mode); this.shape();
    this.talk = new Talk({ folk: this.folk, host: ui.hud, camera: this.lens, save: () => state.d, audio }); this.runner = this._runner(); this.hud = mountShell(this);
    this.offs = [state.bus.on('change', () => this._changed()), bind(this)]; const size = () => this._size(), qual = () => this.town?.quality(); engine.onResize.add(size); engine.onQuality.add(qual); this.offs.push(() => { engine.onResize.delete(size); engine.onQuality.delete(qual); });
    this.cam.shot = 'over'; this._size(true); this._hum(); audio.music(mode === 'title' ? 'title' : sum ? 'result' : 'hub', sum && !sum.ok ? .35 : .6); this._band();
    if (mode === 'title') this._title(); else if ((this.show = show || owed(this.state.d)) && this._big(this.show)) { /* 大演出自己接着走 */ } else if (this.home) this._homecoming(); else this._free(mode === 'garage' ? { page: 'gear' } : {});
  }
  async prime() {
    // 进街就要开室内页，或看完小票、横幅后再开，都在进场时编好车库。常驻的只编一次。
    if ((this.going || this.mode === 'home' || this.after) && this.engine.tier && !this.garage?.hot) {
      while (!this._garage(ENTRY.slice)) await NAP();
      const G = this.garage; await (G.hot ||= this.engine.warm(G.scene, G.camera));
    }
    if (!this.engine.mobile || this.scene !== this.street) return;
    // 回街演出一推镜头，合画的店面就会各自亮灯、单画。连同街坊和撒花一起先画一遍。
    if (this.sum && !this.ticket && !this.haul) this.haul = prepareHaul(this, this.snap);
    const shops = new Set();
    for (const g of this.town.row.groups) for (const p of g.parts) shops.add(p.m);
    await warmView(this, this.camera, this.engine.post.rt, shops);
  }
  /** 第一次整条搭起来，一帧一块；以后只换变了的 */
  async _build(mode) {
    const { engine, scene, live, state: { d } } = this, plan = planOf(live);
    // 揭幕前后两班都要算。街上的老秦和铁匠不是银行保安和浣熊，按外形认人，别按岗位名。
    const low = this.folk?.low ?? !engine.tier, list = cast(live, live.street.snap, low ? PHASES[plan.tier - 1]?.low : null), names = new Set();
    const add = (look) => { const kind = CREW_KIND[look] || (look === 'smith' ? 'blacksmith' : look.startsWith('n:') ? look.split(':')[1] : look); if (streetKinds.includes(kind)) names.add(kind); };
    for (const p of list) add(p.look);
    if (this.home) for (const p of cast(d)) add(p.look);
    const photo = this.show === 'homecoming' || owed(d) ? NEW_CAST : !d.stat.runs ? PAST_CAST : [];
    for (const p of photo) add(p.look);
    for (const ed of [...d.street.news, this.home?.news]) { const shot = HEAD[ed?.id]?.shot; if (shot === 'heavy' || shot === 'crew') add('bear'); if (shot === 'crew') add('raccoon'); }
    const early = mode === 'title' && !d.stat.runs && !this.home && list.every((p) => ['sun', 'chen', 'bean', 'player', 'rabbit'].includes(p.look));
    const skins = Promise.all([primeSkins(names), early ? titleFolk() : readyFolk()]);
    if (!early) await skins; // 搭理发店时就要取客人的头

    if (!this.town) {
      this.light = new StreetLight(engine, scene); this.town = new Town({ engine, scene, light: this.light, onBell: () => this.mode !== 'title' && this.audio.play('catbell', { vol: .25 }) }); for (const k of this.town.build(plan)) { void k; await NAP(); }
      this.folk = new Folk({ low: !engine.tier, audio: this.audio }); scene.add(this.folk.group); this.town.extra = (ray) => this.folk.hit(ray); this.fx = new Particles(300); scene.add(this.fx.object); this.cam = new ShellCam(this.lens, { engine, tall: this.town.tall }); await this.town.atlas.refont?.(2500);
    } else { this.town.sync(plan); this.folk.settle(); }
    this.folk.doll.rig.trim = this.engine.mobile;
    await skins; for (const _ of this.folk.cast(live, { list })) { void _; await NAP(); } this.scene = this.street; this.camera = this.lens; this.light.enter(this.live.street.tier); this.light.dim(0); this.light.focus(null); park({ van: this.town.van }); const van = this.town.van; van.doors.open(0); van.setLoad?.(0); van.roofLoad?.(null); van.seat?.(null); this.folk.focus(0, 0, true);
  }
  _runner() {
    const { state } = this, hud = () => this.hud; return new Runner({
      scene: this.street, camera: this.lens, cam: this.cam, town: this.town, light: this.light, folk: this.folk, talk: this.talk, van: this.town.van, audio: this.audio, fx: this.fx, live: this.live, save: () => state.d,
      quick: this.engine.shakeScale ? (x) => {
        const tap = e => { if (x.cut() || e.repeat || this.ui.stack.length) return; e.preventDefault(); e.stopImmediatePropagation(); this.runner.skip(); };
        x.bit = true; addEventListener('keydown',tap,true); addEventListener('pointerdown',tap,true);
        x.unhook = () => { removeEventListener('keydown',tap,true); removeEventListener('pointerdown',tap,true); x.bit = false; };
      } : null,
      shown: (item) => { if (state.d === this.mine && shown(state, item)) state.touch(); }, // 半路换了存档：旧队列里的不许去划新存档的
      ui: {
        ready: () => {}, ticket: (snap) => this._ticket(snap), lamp: ({ owe }) => { this._unlock(); this._cashIn(); return hud().lamp(owe, SHOPS.noodle.price[0]).then((v) => { this._lock(); this.earned = true; hud().roll.set(state.d.cash); return v; }); }, lampDone: () => hud().lampOff(),
        fly: (what, at) => { this._fly(at); if (what?.shop) this._boon(what.shop, what.lv); },
        done: () => {}, caption: (t) => this._caption(t),
      },
    }, { still: STILL(), onIdle: () => this._idle() });
  }

  // ---------------------------------------------------------------- 状态
  _mode(m) { this.mode = this.el.dataset.mode = m; this.hud?.refresh(); }
  /** 演出时：没有能走到的按钮，确定键 = 跳过 */
  _lock() { focus.lock(true, (all) => (all ? this.runner.skipAll() : this.runner.skip())); this.el.dataset.live = '0'; }
  _unlock() { focus.lock(false); this.el.dataset.live = '1'; }
  _title() { this._mode('title'); this.light.focus(null); this.pane = mountTitle(this, { go: () => this._start() }); this.page = null; if (!this.state.d.stat.runs) warmPast(this); }
  /** 标题上按了开始：新存档放开场，接着就是第一单；打过的先把没演完的演完 */
  _start() {
    if (this.mode !== 'title' || this.game.switching) return; if (this.state.d.chain) { this.game.again().then((on) => on || this._start()); return; } /* 停在连环劫的两站之间：先问完那一页 */ this.audio.play('board'); this.pane?.dispose(); this.pane = null; if (this.state.d.stat.runs) { this.audio.music('hub', .6); this._band(); this.cam.home(.8); const due = owed(this.state.d); if (due && this._big(due)) return; if (this.home) this._homecoming(); else this._free(); return; }
    this._mode('opening'); this._lock(); this.runner.push(opening(this)).then(() => { if (this.mode === 'opening') this._run(null); });
  }
  /** 回街：先演停车，停稳了打小票；看完小票选去哪，再接着演揭幕、投篮、头版那几段 */
  _homecoming() {
    this._mode('home'); this._lock(); const list = playlist(this.home, SHOWS), sum = this.sum; if (sum) { const q = this.snap?.xp; this.hud.roll.set(sum.cash?.before ?? this.state.d.cash, true); if (q?.n) this.hud.holdLevel({ ...xpBar(q.from), points: Math.max(0, points(this.state.d) - q.ups * 2) }); /* 小票上的经验条还没涨，顶栏先不剧透 */ } this.earned = false; this.lit = list.some((s) => s.id === 'lightup');
    this.rest = list.filter((s) => s.id !== 'arrive'); this.paid = !sum; this.to = {}; if (sum) this.runner.push(list.filter((s) => s.id === 'arrive')); else this._rest();
  }
  _rest() { const q = this.rest; this.rest = null; if (q?.length) { this._lock(); this.runner.push(q); } else if (this.mode === 'home') this._free(this.to); }
  /** 零号金库回家、灯会那种整段的（6D、6E 写在 street/show/ 里）；还没有这一段就照常逛 */
  _big(id) { const make = SHOWS[id]; if (typeof make !== 'function') return false; const s = make(this); if (!s) return false; this._mode('home'); this._size(); this._lock(); this.paid ??= true; this.to ||= {}; this.runner.push(s); return true; }
  /** 灯会页上点“再看一遍”：先收起面板，演完回来接着逛 */
  replay(id) { if (this.mode !== 'free' || this.game.switching) return; this.close(true); this.home = null; this.to = {}; if (!this._big(id)) this._free(); }
  _idle() { if (this.mode !== 'home' || this.ticket) return; if (!this.paid) this._ticket(this.snap); else this._rest(); }
  /** 开始逛。to = { page, item } 停在哪一页哪一行；不给就停在最该买的那样，都买不起就停在“行动” */
  _free(to = {}) {
    if (this.rest?.length) { this.to = to; this.paid = true; this._closeTicket(); this._rest(); this.runner.skipAll(); if (this.mode !== 'home') return; } // 还有几段没演：直接摆到演完的样子
    if (festDue(this.state.d) && !this.feted) { this.to = to; this.paid = true; this._closeTicket(); this._mode('home'); this._lock(); this.feted = 1; return; } // 十盏都亮了、灯会那晚还没放过：下一帧起放，放完再逛（不在这儿直接放：跳过全部的时候会把它一起跳掉）
    focus.lock(false); this._mode('free'); this.earned = this.paid = true; this._closeTicket(); Object.assign(this.live, copy(this.state.d)); this.hud.lampOff(); if (!this.cam.over) this.cam.home(); this.talk.hush(); this.hud.roll.set(this.state.d.cash); this.audio.music('hub', .6); this._band(); this.wish = null; this.cards = this.home && !this.home.first ? gifts(this.state.d, this.home.unveils).map((g) => (done) => giftCard(this, g, done)) : []; const said = this._news(); this._moved(); this._found(); inviteCards(this); this.hud.begin();
    const { d } = this.state, best = !to.page && this.home && d.stat.runs ? advise(d)[0] : null, shop = this.home && (this.snap?.returned || this.home.opening?.id), early = this.home && ['','gear','van','skill'][d.stat.runs], at = shop ? { page:'street',item:shop } : early ? { page:early } : best?.ok ? pageOf(best.key) : null; this.page = null; const first = () => { if (this.mode === 'free' && !this.page) this.open(to.page || at?.page || 'job', { id: to.item || at?.item || null, quiet: true }) || this.open('job',{ quiet:true }); }; if (said) this.after = { t: said, go: first }; else first(); // 正中间有大横幅：等它收了再开面板、弹卡，两样别叠着。这会儿自己点开了哪页就听他的
  }
  /** 从上一版存档过来的：先弹一张小卡，说清装备怎么改的、退了多少钱、补了几点技能点。只弹一次 */
  _moved() { const { d } = this.state; if (d.seen['up:cash']) this.cards.unshift(done => payCard(this,done)); if (!d.seen['up:new']) return; const back = d.seen['up:back'] | 0; delete d.seen['up:new']; delete d.seen['up:back']; this.state.touch(); this.cards.unshift((done) => upCard(this, { back, pts: points(d) }, done)); }
  /** 手上有几样道具从没跟他说过（多半是旧存档第一次打开新版）：大卡都弹完了，再列一张小的。大卡上有的不重复，直接逛（导入存档、调试）时不弹 */
  _found() { const { d } = this.state; backfill(d); if (this.calm || d.stat.runs < 2) return; const big = this.home ? gifts(d, this.home.unveils).flatMap((g) => g.ids) : [], ids = untold(d).filter((id) => !big.includes(id)); if (ids.length) this.cards.push((done) => foundCard(this, ids, done)); }
  /** 不单独演的那几条（新的一章、特殊地点有消息、帽兜），提一句就划掉。返回正中间那条横幅要亮几秒，没有就是 0 */
  _news() {
    const { state, ui } = this, q = state.d.street.show.slice(); let up = 0; if (!q.length) return 0; for (const x of q) {
      if (x.k === 'chapter' && x.ch < 7 && ready('place', banks().find((b) => b.chapter === x.ch)?.id)) this.cards.push((done) => bankCard(this, x.ch, done)); else if (x.k === 'chapter') { up = 2.6; ui.banner(L(`第 ${x.ch} 章`, `Chapter ${x.ch}`), L('街上能修的又多了几处', 'More of the street can be fixed'), 'gold', up * 1000); } else if (x.k === 'special') newTicket(this, x.id); else if (x.k === 'gift') this.note.push([L('老朋友，帽兜给你留着呢', 'Kept your old hood for you.'), 'gold']); shown(state, x);
    } state.touch(); return up;
  }
  /** 去“行动”：演出没完，第一下先全跳完 */
  night() { if (this.game.switching || this.mode === 'depart') return; if (this.mode === 'home') { this.runner.skipAll(); if (this.mode === 'home') this._free(); return; } if (this.mode === 'free') this.open('job'); }
  /** 出发：伙计爬车、开走，演完转场。card 空 = 新存档第一单 */
  async depart(card, opt = {}) {
    if (this.mode === 'depart' || this.game.switching) return; const { d } = this.state, k = opt.force?.war?.use || fix(d, d.kit.sets[d.kit.cur]); /* 用对方的口袋：上车的是他带的那几位 */ this.hud.leave(); this._mode('depart'); this._lock(); this.audio.play('board'); const inside = !!this.indoor; if (inside) await this._dark(); this.close(true); if (inside) { this.cam.shot = 'van'; this._size(true); }
    this.runner.skipAll(); const set = card?.kind === 'special' && Object.values(SETS).find((s) => s.opens === card.place); if (set) await combine(this.runner, set.id, { short: true }); // 去特殊地点那晚：先看一眼那一套怎么拼
    this.game.prefetch('heist', card?.place, card); await this.runner.push(depart({ crew: crewList(k, d).map((c) => c.id), seat: k.seat })); return this._run(card, opt);
  }
  _run(card, opt) { focus.lock(false); this.mode = 'gone'; tell(this.game, words(this.state.d)); return this.game.startRun(card, opt); }

  // ---------------------------------------------------------------- 面板
  /** 开一页（ui/shell.js 的七页，旧页名也认）。o.id 停在哪一行；已经在这页就只换那一行 */
  open(name, o = {}) {
    if (name === 'lamps') { if (this.mode === 'free' && !this.page) this.open('job', { quiet: true }); return this.mode === 'free' ? this._fest(o.id) : null; } if (name === 'war') return this.mode === 'free' && warOpen(this.state.d) ? openWar(this, o) : null; const k = ALIAS[name] || name; if (this.mode !== 'free' || !PAGES.includes(k) || !tabs(this.state.d).includes(k) || (this.game.switching && !o.quiet)) return null; /* quiet：街自己开的第一页，那会儿转场还没收尾 */ if (this.page === k && o.id && this.pane?.pick) { this.pane.pick(o.id); return this.pane; } if (this.page === k && !o.id) return this.pane;
    const was = this.page, room = INDOOR.includes(k), had = INDOOR.includes(was); this.talk.hush(); this.page = k; this.el.dataset.page = k; if (!o.quiet && !was) this.audio.play('open'); this.town.unpreview(); this.light.focus(null); this.folk.focus(0, 0, true);
    this.pane = this.hud.show(k, o); if (room) { if (this.indoor) this.indoor.look(this._nook(), this._part()); else this.enterGarage(); } else if (had) this._cut(() => this.leaveGarage());
    if (!o.id) this._face(k); this._size(); this.focusTo(this.hud.night); return this.pane;
  }
  /** 街上的镜头给这一页摆在哪：老街对着下一家该修的店；别的几页平时看车库，最低画质不搭车库，就看街上对得上的那一处 */
  _face(k) { const own = { street: nextSite(this.state.d), trophy: 'plinth', job: null }, at = k in own ? own[k] : 'van'; if (at && SHOTS[at]) this.cam.to(at, .6); else if (!this.cam.over) this.cam.home(); }
  /** 收起面板看整条街，导航还在 */
  close(quiet = false) {
    if (!this.page) return; this.page = null; delete this.el.dataset.page; this.hud.hide(); this.pane = null; this.light.dim(0); this.light.focus(null); this.town.unpreview(); if (this.indoor || this.going) { if (quiet) this.leaveGarage(); else { this.going = false; this._shutter(false); this._cut(() => this.leaveGarage()); } } if (quiet) return;
    this.audio.play('close'); this.cam.home(); this._size(); this.folk.focus(0, 0, true); this.hud.refresh(); this.focusTo(this.hud.tabs[this.hud.last] || this.hud.night);
  }
  /** 点了街上一样东西该去哪 */
  go(id) {
    if (this.mode !== 'free') return; if (id === 'van') return this.open(this.state.d.stat.runs ? 'van' : 'job'); if (id === 'sign') return this.open('trophy'); if (id === 'board') return this.papers(); if (id === 'war') return this.open('war');
    if (this.state.d.street.plaza[id] && DECOR_ART[id]?.poke) return DECOR_ART[id].poke(this); // 会动的摆设：点它就动
    if (SHOPS[id] || PLAZA[id]) return this.open('street', { id });
    if (id === 'cat') { this.town.plinth.bump(); this.audio.play('catbell', { vol: .5 }); this.talk.tap('bean'); } else if (id === 'pile') this.talk.tap('bean');
  }
  /** 布告栏：做成过一次大活就先问看哪张（战书、灯会、往期头版）。之前登过报就翻开看，没拍过的那期当场补拍（排在画主画面之前，借用画布不会闪）；一期都没有就开老街页 */
  papers() {
    const { d } = this.state, news = d.street.news.length ? () => this._papers() : null, fest = d.story.ended ? () => this._fest() : null; if (warOpen(d)) return openBoard(this, { news, fest }); return fest ? fest() : news ? news() : this.open('street');
  }
  _fest(at = null) { return openLamps(this, { at, papers: this.state.d.street.news.length ? () => this._papers() : null }); }
  _papers() {
    const { engine, street, town, light, folk } = this;
    return openPapers(this, { shoot: (ed) => new Promise((ok) => { const f = () => { this.holds.delete(f); ok(this.indoor ? null : shootNow({ engine, scene: street, town, light, folk }, ed)); }; this.holds.add(f); }) });
  }
  shape() { this.el.dataset.shape = shapeOf(this.engine.w, this.engine.h); }
  _size(now = false) { const { w, h: hh } = this.engine; this.shape(); this.free = this.ticket ? this.ticket.freeRect(w, hh) : this.hud.freeRect(w, hh); this.cam.frame(w, hh, this.free, now); this.hud.size(w, hh); this.indoor?.size(w, hh, this.free, now); }
  settings() { openSettings(this.ctx); }
  focusTo(n) { if (n && !this.input.touch && document.documentElement.dataset.nav) focus.set(n); }

  // ---------------------------------------------------------------- 花钱
  /** 买一样：kind 'shop' | 'plaza' | 'gear' | 'tal'。成了就当场搭脚手架（装备、技能当场生效），返回 eco 的 { ok, why, cost } */
  buy(kind, id, at = 0) {
    const { state, audio } = this, key = id === undefined ? kind : `${kind}:${id}`, r = state.buy(key, at); if (id === undefined) [kind, id] = key.split(':'); if (!r.ok) { audio.play('deny'); return r; } audio.play(kind === 'tal' ? 'levelup' : 'buy');
    Object.assign(this.live, copy(state.d)); if (kind === 'gear') { audio.play('levelup', { delay: .12 }); this.town._van(planOf(this.live).van); } else if (kind === 'shop' && !state.d.street.build.some((b) => b.id === id)) { this.town.sync(planOf(this.live)); audio.play('unlock'); } else if (kind === 'shop' || kind === 'plaza') this._raise(kind, id, at); return r;
  }
  /** 动工：绳桩、脚手架当场长出来，扬一阵灰 */
  async _raise(kind, id, at) {
    const p = planOf(this.live), { town, fx, audio } = this, s = kind === 'shop' ? p.shops[id] : p.plaza[id], ch = await town.swap(id, kind === 'shop' ? s.lv : at, { wreck: true, ...(kind === 'shop' && { step: s.step }) }); if (!ch || town.pending.get(id) !== ch) return; town.commit(id, { pop: STILL() ? 0 : STREET.raise }); const c = town.spot(id);
    for (let i = 0; i < 3; i++) audio.play('drop', { delay: i * .16, vol: .6, rate: 1 + i * .08 }); fx.emit('dust', { x: c.x, y: .2, z: c.z }, 26, { speed: 2.6, up: 1.4, size: .8 }); this.folk.crowd('look', { where: [c.x, c.z], radius: 7, secs: 1.4 });
  }
  /** 钱从左上角飞到店门口 */
  _fly(at) { this.engine.project(at, this.lens, _p); if (_p.z > 1) return; for (let i = 0; i < 5; i++) { const c = h('i.sh-coin', { style: { '--x0': '96px', '--y0': '34px', '--x1': `${_p.x.toFixed(0)}px`, '--y1': `${_p.y.toFixed(0)}px`, animationDelay: i * 70 + 'ms' } }); this.el.append(c); setTimeout(() => c.remove(), 1000 + i * 70); } this.audio.play('cash', { vol: .5 }); }

  /** 街上某个人现在在屏幕的哪儿（像素）；不在就 null */
  spot(id) { const p = this.folk.find(id); if (!p) return null; this.engine.project({ x: p.x, y: (p.y || 0) + .8, z: p.z }, this.lens, _p); return _p.z > 1 ? null : { x: _p.x, y: _p.y }; }
  /** 揭幕、点灯那一刻，顶栏底下亮一条：从今以后一直有的好处。和大卡、老街页是同一句（eco.next） */
  _boon(id, lv = 0) {
    const { street } = this.live, n = next({ ...this.live, street: { ...street, shops: { ...street.shops, [id]: Math.max(1, lv, street.shops[id] || 0) } } }, 'shop:' + id), t = n.say?.[0], old = [...this.el.querySelectorAll('.st-boon')]; if (!t || old.some((x) => x.dataset.id === id)) return; // 照刚升到的那一级念，同一家只亮一条
    const b = h('div.st-boon', { 'data-id': id, style: { '--n': old.length } }, h('small', L(`${n.name}，从今以后`, `${n.name}, from now on`)), t); this.el.append(b); setTimeout(() => b.remove(), 3000); // 固定在顶栏底下：镜头转去下一家也不会指错门，不和店主的话叠在一起
  }

  // ---------------------------------------------------------------- 小票、开场字幕
  /** 小票念完，现金跳上去。第一晚先跳到没付面馆的数，点了灯再减下来——不然看着像白干一晚 */
  _cashIn() { if (this.earned || this.mode !== 'home') return; const { d } = this.state; this.hud.roll.set(this.lit ? Math.max(d.cash, d.cash + SHOPS.noodle.price[0] - (d.street.owe || 0)) : d.cash); }
  /** 小票：停稳了打出来，玩家看完自己选去哪 */
  _ticket(snap) {
    if (!this.sum || this.ticket || this.paid || this.mode !== 'home') return; focus.lock(false); this.el.dataset.live = '1';
    this.ticket = mountResult(this, { snap, live: true, paid: () => this._cashIn(), done: (to) => this._settled(to) });
    // 触屏刚把小票贴到页面上，排完版再按纸宽给镜头让位，避免同步量整页。
    if (this.engine.mobile && globalThis.ResizeObserver) {
      const ro = this.paperSize = new ResizeObserver(() => { ro.disconnect(); if (this.paperSize === ro) { this.paperSize = null; this._size(); } });
      ro.observe(this.ticket.el);
    } else this._size();
    this.audio.play('open', { vol: .7 }); const r = RELICS[snap?.heard]; if (r) this.ui.toast(L(`${r.name}还在里面，明晚再来`, `${r.name} is still in there. Try again tomorrow.`), 'gold', 4200);
  }
  /** 小票上选好了：剩下的几段接着演，演完停在那一页。点的是金色建议、“下一步”：直接去那一行，剩下的摆到演完的样子（头版自己钉到布告栏上，随时能看）；再来一单也不演，直接开行动页那张卡 */
  _settled(to) { if (this.mode !== 'home') return; this.paid = true; if (this.home?.opening || this.snap?.returned) to = {}; if (to.page) { this._free(to); if (this.mode === 'free') { this.wish = to.page; this.hud.refresh(); } return; } this.to = to.again ? { page: 'job' } : to; this._closeTicket(); if (to.again) { this._free(this.to); if (this.mode !== 'free') return; const c = this.state.d.night.cards?.[0]; if (c) this.depart(c); return; } if (!this.runner.busy) this._rest(); }
  _closeTicket() { this.hud.holdLevel(null); if (!this.ticket) return; this.paperSize?.disconnect(); this.paperSize = null; this.ticket.dispose(); this.ticket = null; if (this.mode !== 'gone') { this._cashIn(); this._size(); } }
  _caption(text) { this.cap?.remove(); this.cap = text ? h('div.st-cap', h('span', text)) : null; if (this.cap) this.el.append(this.cap); }

  // ---------------------------------------------------------------- 每帧
  okDown() { return this.keys?.() || false; }
  _changed() {
    if (this.state.d !== this.seen) { this.seen = this.state.d; this.stale = true; return; } // 别的标签页存得更新、导入了存档码、清空了进度：下一帧整条街照新的来
    if (this.mode === 'free') this.hud?.refresh();
  }
  _again() { this.stale = false; this.ui.stack.slice().forEach((m) => m.closable && m.close()); this.game.go('street', { mode: this.state.d.stat.runs ? 'home' : 'title' }); }
  /** 夜总会开到二级，街上的曲子加鼓；三级再加铜管 */
  _band() { const n = this.live.street.shops.club || 0; if (this.audio._wantMusic?.[0] === 'hub') this.audio.layers('hub', [n > 1 ? 1 : 0, n > 2 ? 1 : 0]); }
  _hum() { const { live, audio } = this, t = live.street.tier; for (const [n, from, k, shop] of HUM) if (LOOP_NAMES.includes(n)) audio.loop(n, t >= from && (!shop || live.street.shops[shop]) ? k : 0); }
  // ---------------------------------------------------------------- 车库内景（除“老街”以外六页右边看的）
  /** 搭一小会儿，ms 毫秒为限。返回搭好没有。最低画质不搭，就在街上看 */
  _garage(ms) {
    if (this.garage) return true; if (!this.engine.tier) return false; this.job ||= Garage.build(this.ctx); const t = performance.now();
    do { const r = this.job.next(); if (r.done) { this.job = null; this.garage = r.value; return true; } } while (performance.now() - t < ms); return false;
  }
  /** 趁玩家在看标题、看小票、逛街的时候先把车库搭好，头一回点开就能直接进去 */
  _ahead() {
    // 触屏的小票在演卸货，别同时搭车库、换环境贴图。看标题或开始逛街时照常接着搭。
    if (this.going || this.game.switching || !this.engine.tier || (this.ticket && this.engine.mobile) || !(this.ticket || this.mode === 'free' || (this.mode === 'title' && this.state.d.stat.runs))) return;
    if (!this.garage) this._garage(this.ticket ? 6 : 4); // 只搭景，编译留到进车库的卷帘门后
  }
  /** 这一页看车库的哪个角落、哪一件：装备页里装在车上的几样看车 */
  _nook() { const k = this.page; return k === 'gear' && ON_VAN.includes(this.hud.item) ? 'van' : k; }
  _part() { return this.hud.item || { van: 'cargo', gear: 'backpack' }[this.page] || null; }
  /** 开这几页时叫：搭好了黑一下就切进去；没搭好先落下卷帘门，搭好了再拉上去 */
  enterGarage() { this.going = !!this.engine.tier; if (this.going && !this.garage?.hot) this._shutter(true); }
  /** 卷帘门：盖住右边的画面，不盖面板 */
  _shutter(on) {
    if (on) { if (this.door) return; const v = (this.door = h('div.st-door', { 'aria-hidden': 'true' }, h('i'), h('b', L('正在开车库', 'Opening the garage')))); this.el.prepend(v); return; }
    const v = this.door; if (!v) return; this.door = null; v.classList.add('up'); setTimeout(() => v.remove(), STILL() ? 0 : 520);
  }
  async _goin() {
    const G = this.garage; this.going = false; await (G.hot ||= this.engine.warm(G.scene, G.camera)); if (!INDOOR.includes(this.page) || this.indoor) return;
    const go = () => { if (!INDOOR.includes(this.page) || this.indoor || this.mode !== 'free') return; this.indoor = G; this.scene = G.scene; this.camera = G.camera; G.enter(this.state.d, this.el, this._nook(), this._part()); this._size(true); G.update(1 / 60); }; // 镜头先摆到位再露脸，不然头一帧是贴在车轮上拍的
    if (this.door) { go(); this._shutter(false); } else this._cut(go);
  }
  leaveGarage() { this.going = false; this._shutter(false); if (!this.indoor) return; this.indoor.leave(); this.indoor = null; this.scene = this.street; this.camera = this.lens; this.light.enter(this.light.tier); }
  /** 收藏页点了一件搬回家的老物件：出去看它摆在哪；null 回车库看柜子 */
  sight(id) { if (this.page !== 'trophy') return; if (!id) { if (!this.indoor && !this.going) this.enterGarage(); return; } const go = () => { this.leaveGarage(); this.cam.to(id, .6); this._size(); }; if (this.indoor) this._cut(go); else go(); }
  /** 黑一下再换画面 */
  _cut(f) { this.veil?.remove(); const v = (this.veil = h('div.st-cut')); this.el.prepend(v); setTimeout(() => { if (this.mode === 'free') f(); }, STILL() ? 0 : 130); setTimeout(() => v.remove(), 420); }
  /** 黑到底的那一刻兑现：出发时从车库切回街上 */
  _dark() { this.veil?.remove(); const v = (this.veil = h('div.st-cut')); this.el.prepend(v); setTimeout(() => v.remove(), 420); return new Promise((ok) => setTimeout(ok, STILL() ? 0 : 130)); }
  update(dt, real = dt) {
    if (this.runner.now?.x.bit && this.input.pad.hit(STD.A)) { this.runner.skip(); return; }
    // 小票和送猫回家有自己的暂停。其余演出先把跳过键交给弹窗，继续时还给原来那一段。
    if (this.input.btn('pause').pressed && (this.input.device === 'pad' || this.input.gone) && !this.game.switching && !this.runner.id?.startsWith('home:')) {
      const skip = focus.lock(false); this.update = () => {}; this.audio.duck(true);
      // B 关暂停的这一帧不交给庙会，否则恢复的同时就散了场。
      openStreetPause(this, () => { this.update = () => { delete this.update; }; this.audio.duck(false); if (skip) focus.lock(true, skip); }); return;
    }
    if (this.stale && !this.game.switching && this.mode !== 'gone') { this._again(); return; } if (!this.town || this.mode === 'enter') return; const q = real > .5 ? .05 : real; this.t += q; if (this.holds.size) for (const f of [...this.holds]) f(q);
    if (this.note.length && !this.game.switching && this.mode !== 'opening') { for (const [t, k] of this.note.splice(0)) this.ui.toast(t, k || 'info', 4200); }
    if (this.after && (this.after.t -= q) <= 0) { const { go } = this.after; this.after = null; go(); }
    if (this.cards?.length && !this.after && this.mode === 'free' && !this.game.switching && !this.ui.stack.length) this.cards.shift()(() => { this.pane?.refresh?.(); this.hud?.refresh(); }); this.runner.update(real); if (this.feted === 1) { this.feted = 2; if (!this._big('lanterns')) this._free(this.to); } this.poll?.(q); if (this.going) { if (!this.game.switching && this._garage(9)) this._goin(); } else this._ahead(); if (this.indoor) { this.indoor.update(q); this.hud.update(q); return; } this.town.update(q, this.lens); this.light.update(q); this.folk.update(q, this.lens); this.fx.update(q); if (this.mode === 'title') this._sway(); this.cam.update(q); this.talk.update(q); this.ticket?.update(q); if (this.mode === 'title') this.pane?.update?.(q); this.hud.update(q);
  }
  /** 标题页：镜头左右慢慢摇 */
  _sway() { const c = this.cam.cur; if (c && !this.cam.still && !this.cam.tw) c.yaw = SHOTS.over.yaw + Math.sin((this.t / STREET.swaySec) * Math.PI * 2) * STREET.sway * Math.PI / 180; }

  // ---------------------------------------------------------------- 离开
  exit() {
    this.haul?.dispose(); this.haul = null; this.mode = 'gone'; focus.lock(false); this.close(true); this._closeTicket(); this.runner?.dispose(); this.pane?.dispose(); this.pane = null; for (const f of this.offs.splice(0)) f?.(); this.leaveGarage(); this.door?.remove(); this.door = null; this.talk?.dispose(); this.hud?.dispose(); this.holds.clear(); if (this.fx) this.fx.n = 0; this._caption(null);
    for (const [n] of HUM) if (LOOP_NAMES.includes(n)) this.audio.loop(n, 0); this.town?.unpreview(); this.scene = this.street; this.camera = this.lens; this.el?.remove(); if (!this.game.practice) this.state.touch();
  }
  dispose() {
    this.job = null; this.garage?.dispose(); this.garage = null; this.folk?.dispose(); this.town?.dispose(); this.light?.dispose(); if (this.fx) disposeTree(this.fx.object); this.town = this.folk = this.light = this.cam = null;
    // 低画质离街的黑幕里，街、照相台和车库都已拆完，下一场的车还没造。常驻的街不能这样清。
    if (this.game.cur === this && this.game.switching && !StreetScene.keep(this.engine)) trimGeos((key) => /^(st_|np_|van_wheel_|van_door_|cast_van\d)/.test(key), STREET.keepParts);
  }
  /** 手柄 LB / RB、两边的小箭头：换一家店看 */
  slide(by) { const list = SHOP_IDS.map((id) => [SHOP_AT[id].at[0], id]).sort((a, b) => a[0] - b[0]), x = this.cam.pan.x, n = by > 0 ? list.find((s) => s[0] > x + 2) || list.at(-1) : list.filter((s) => s[0] < x - 2).at(-1) || list[0]; this.cam.peek(n[0], -2); return n[1]; }
}
const _p = {};
