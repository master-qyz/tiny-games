// 启动、主循环、场景切换、一单从出发到回街的分流
import { FrameLog, nextFrame, frameTime } from './core/performance.js';
import { OVER } from './data/tune/kit.js';
import { PACE } from './data/tune/quality.js';
import { inspectPad } from './core/padSafety.js';
import { Engine, breathe } from './core/engine.js';
import { primeFaces } from './art/characters.js';
import { initMaterials } from './art/materials.js';
import { primeSkins } from './art/castSkin.js';
import { CREW_KIND } from './art/characterCast.js';
import { readyFolk } from './street/people/load.js';
import './art/cast3/street.js'; // 也管直达撤离：车窗和敞篷车里的伙计
import { releaseScene } from './core/shadow.js';
import { Input } from './core/input.js';
import { UI } from './core/ui.js';
import { focus } from './core/focus.js';
import { haptics } from './core/haptics.js';
import { fresh } from './game/fresh.js';
import { State } from './game/state.js';
import { createRun } from './game/run.js';
import { isEmpty } from './game/settle.js';
import { earn, earned } from './game/feats.js';
import { actDone, firstCard } from './game/story.js';
import { blank } from './game/night.js';
import { canStart } from './game/chain.js';
import { endWar, warRun } from './game/war.js';
import { LOOT } from './data/loot.js';
import { ITEMS, CREW } from './data/kit.js';
import { EVENTS } from './data/deals.js';
import { placeOf } from './data/places.js';
import { fontCssIn } from './core/fonts.js';
import { createScreen } from './core/screen.js';
import { takeCarried } from './core/carry.js';
import { holdOut, dropOut, outElsewhere } from './core/outlock.js';
import { prefs, setPref } from './core/prefs.js';
import { newer, once, renew, verOf, verText } from './core/version.js';
import { achieve, storage } from './core/platform.js';
import { h } from './core/util.js';
import { L } from './i18n.js';
import { syncFull, toggleFull } from './ui/fullscreen.js';

const Q = new URLSearchParams(location.search);
const debug = Q.has('debug'), direct = Q.has('bench'), pick = Q.has('pick'); // pick：试玩选关（ui/pick.js），用一份只在内存里的存档
if (L('zh', 'en') === 'en') {
  document.title = 'Flat Broke Bandits';
  // 主屏幕图标下面放得下的是短名；桌面版没有清单这一行
  document.querySelector('meta[name=apple-mobile-web-app-title]')?.setAttribute('content', 'Flat Broke'); const m = document.querySelector('link[rel=manifest]'); if (m) m.href = m.href.replace('manifest.webmanifest', 'en-manifest.webmanifest');
}

// 场景惰性加载；构建时会内联进同一个文件
const LOAD = {
  street: () => import('./street/index.js').then((m) => m.StreetScene),
  heist: () => import('./heist/heist.js').then((m) => m.HeistScene),
  escape: () => import('./escape/escape.js').then((m) => m.EscapeScene),
};
const RUN = new Set(['heist', 'escape']); // 行动中的场景：可暂停、倒计时在走

/** 宿主热更新接口（没有则为空）：页面换新版本时把上一页的进度带过来 */
async function hotData(hot) {
  try { return hot?.ready ? await Promise.race([new Promise((r) => { hot.ready(r); }), new Promise((r) => { setTimeout(r, 1200); })]) : hot?.data; } catch { return null; }
}

class Game {
  async boot() {
    const root = document.getElementById('game'), fonts = fontCssIn(1500), skins = primeSkins(['player', 'runner']); // 与其余启动工作并行等。角色贴图没解开就登场会闪一下黑
    this.root = root;
    this.debug = debug; this.log = new FrameLog(); this.badge = h('div.perf-live', { hidden: !prefs.fps }); root.append(this.badge);
    const state = this.state = new State(pick || direct ? null : storage);
    const hot = pick ? null : globalThis.claude?.hot;
    if (!pick && !Q.has('fresh')) {
      const loaded = direct ? (await import('./ui/bench.js')).preview(state, storage) : state.load(), kept = (await hotData(hot))?.save, alt = kept && new State(null);
      if (alt?.load(kept) && (!loaded || alt.d.rev > this.state.d.rev)) this.state.load(kept); // 两份都有时取存得更新的那份
      const code = takeCarried(); if (code && !loaded && !kept) this.state.importCode(code); // 第一次从主屏幕图标打开
    }
    const bindSave = () => { try { hot?.snapshot?.(() => ({ save: JSON.stringify(state.d) })); state.hot = !!hot?.snapshot; } catch { /* 宿主不支持 */ } };
    if (!direct) bindSave();
    else if (!pick) this.resumeSave = () => { this.resumeSave = null; state.storage = storage; state.pull(); bindSave(); this.feats(null,true); state.save(); };
    this.engine = new Engine(document.getElementById('gl'), { quality: Q.get('q') || prefs.quality, learned: prefs.tier, onlearn: (q) => setPref('tier', q) });
    globalThis.__boot?.go(.76); initMaterials(this.engine); // 要赶在第一个场景搭起来之前：以前进过一次银行才认画质档，低画质的机器在老街上一直跑着最贵的着色器和最细的人
    this.engine.shakeScale = prefs.shake; this.engine.renderer.debug.checkShaderErrors = debug; // 正式版不查着色器日志，省掉每次首用的同步等待
    this.input = new Input(document.getElementById('ui'));
    this.ui = new UI(document.getElementById('ui'), this.engine);
    this.ui.root.append(this.input.el, this.ui.toasts, this.ui.bannerEl, this.ui.modals, this.ui.wipeEl); // 触屏层在弹窗之下
    this.ui.instant = debug;
    try {
      const { AudioMan } = await import('./audio/audio.js');
      this.audio = new AudioMan(prefs);
    } catch (e) { console.warn('audio 不可用', e); this.audio = new Proxy({}, { get: () => () => {} }); }
    globalThis.__boot?.go(.79);
    const unlock = () => this.audio.unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { passive: true });
    // 桌面版允许直接播放。纯手柄不会触发网页的鼠标或键盘手势。
    this.input.watch.add((dev) => { if (dev === 'pad') unlock(); });
    this.screen = createScreen({ stage: root, onchange: (s) => syncFull(s.on), onleave: () => this.pause(true) }); // 按 Esc 或被系统退出全屏：顺便暂停
    addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('textarea,input:not([type=range])')) { e.preventDefault(); toggleFull(this.ctx); } });
    this.ctx = { game: this, screen: this.screen, engine: this.engine, input: this.input, ui: this.ui, audio: this.audio, state: this.state, debug };
    this.scenes = {};
    this.timeScale = 1;
    this.paused = false;
    this.input.blocked = () => this.bench || this.paused || this.switching || this.ui.stack.length > 0;
    haptics.bind({ audio: this.audio }); // 菜单走动的声音、手柄震动都跟着音效走
    this._watchAway(); this._watchGpu();
    globalThis.__vr = this; if (debug) this.debug = { start: (o) => this.start(o) }; // 机器人唯一的进场口

    this.back = this.state.d.out && await outElsewhere() ? null : this.state.resumeOut(); // 上一单中途关了网页：先收尾，老街上飘一句。另一页正打着的那一单不碰
    this.feats(null, true); this.state.bus.on('chapter', () => this.feats()); // 平台成就：以前记下的开机再报一遍；金猫到家不走结算，听换章
    globalThis.__boot?.go(.81); await fonts; await skins; globalThis.__boot?.go(.9, 2400); // 搭街这一两秒主线程很忙，条由浏览器自己往前补
    const start = debug ? Q.get('scene') : null, n = (k) => (Q.get(k) === null ? undefined : +Q.get(k)), place = Q.get('place') || Q.get('map')?.split(':')[0] || 'corner';
    const opt = { over: Q.has('over') ? !!n('over') : undefined, ch: n('ch'), tier: n('tier'), seed: n('seed'), gear: Q.get('gear') || undefined, kit: Q.get('kit') || undefined, night: Q.get('night') || undefined, relic: Q.get('relic') || undefined, plan: Q.get('plan') ? JSON.parse(Q.get('plan')) : undefined };
    if (direct) await this.go('street', { mode: 'title' });
    else if (start === 'heist') await this.start({ place, ...opt });
    else if (start === 'escape') await this.go('escape', { run: this.fakeRun(place, { ...opt, load:n('load') }) });
    else if (pick) this.pickOne(); // 开机那块牌子照样收，选关页自己把街转出来
    else await this.go('street', { mode: Q.get('mode') || 'title' });
    globalThis.__boot?.done(); this.fetchRest();
    if (this.name === 'street' && !state.d.stat.runs) this.prefetch('heist'); // 第一单没有翻卡，等标题就绪才备保安和地图
    this.last = performance.now();
    if (direct) this.checkup(); else if (!pick && !debug) { this.checkVer(true); setInterval(() => this.checkVer(), 300000); }
    this.tick = (t) => this.frame(t); if (!Q.has('noloop')) requestAnimationFrame(this.tick);
  }

  /** 首页先开，银行和公路那几块在后面悄悄下好，点出发时不用等 */
  fetchRest() { readyFolk(); for (const f of globalThis.__LOAD?.later || []) document.head.append(h('link', { rel: 'modulepreload', href: f })); for (const f of globalThis.__LOAD?.art || []) new Image().src = f; /* 角色贴图只下到缓存里，用到谁才解谁 */ }
  /** 线上有新版：还停在标题就直接换过去，已经在玩就在老街上挂个按钮，等玩家点 */
  async checkVer(title = false) {
    if (document.hidden) return 0; const n = await newer(); if (n <= 0) return n;
    const swap = () => { this.state.flushNow(); renew(n); };
    if (title && this.name === 'street' && !this.switching && this.cur.mode === 'title' && once(n, sessionStore)) { this.ui.toast(L(`正在更新到 ${verOf(n)}…`, `Updating to ${verOf(n)}…`), 'good'); swap(); return n; }
    this.verBtn ||= this.root.appendChild(h('button.btn.gold.ver-new', { type: 'button', onclick: swap })); this.verBtn.textContent = L(`有新版本 ${verOf(n)}，点这里更新`, `Update to ${verOf(n)}`); return n;
  }
  /** 直达时连回到标题也不写档。玩家下一次主动点标题页的按钮才接回正常存档。 */
  async checkup() {
    if (this.name !== 'street' || this.switching || this.bench) return;
    const at = performance.now(); this.bench = true;
    try { const { checkup } = await import('./ui/bench.js'); await checkup(this, at); }
    catch (e) { console.error(e); this.ui.toast(L('没能完成体检，请再试一次', 'Check failed. Please try again.'), 'bad'); }
    finally {
      this.bench = false; this.due = 0; this.last = performance.now(); this.skipPace = true;
      if (direct && Q.has('bench')) {
        Q.delete('bench'); const u = new URL(location.href); u.searchParams.delete('bench');
        try { history.replaceState(history.state,'',u); } catch { /* 沙箱可能不许改网址 */ }
        if (this.resumeSave) this.ui.screen.addEventListener('click',this.resumeSave,{capture:true,once:true});
      }
    }
  }

  // ---------- 一单的分流 ----------
  /** 重玩只给银行和撤离一份内存档。老街、自动保存和平台成就始终拿着原档。 */
  replayFirst() {
    if (this.switching || this.name !== 'street') return;
    this.ui.closeAll(); this.practice = new State(null); this.returnMode = this.cur.mode === 'free' ? 'free' : 'title';
    const d = this.practice.d, run = createRun(d, firstCard(d)); this.practice.depart(run); return this.go('heist',{run});
  }
  /** 出发。card 为空 = 新存档第一单；opt 见 game/run.js。先写“出门了”并落盘，再转场 */
  async startRun(card, opt) {
    if (card?.kind === 'zero' && !opt?.force && !opt?.packed && !(await this.zeroKit())) return this.go('street', { mode: 'home' }); // 零号金库出门前先配道具，说不去就留在街上
    const run = createRun(this.state.d, card, opt, this.engine.mobile && this._hand); this._hand = null; this.state.depart(run); if (!pick && !this.bench) holdOut();
    return this.go(run.plan.act === 3 || run.plan.mini === 'mini1' ? 'escape' : 'heist', { run });
  }
  /** 银行那一段结束：开车离开、被抓、中途退出 */
  finishHeist(run) {
    const bad = run.busted || run.quit;
    if (run.warOf) return this.warDone(run); if (run.plan.act) return this.finale(run, !bad); if (bad) return this.home(run);
    if (run.plan.mini) return this.home(run); // 小活二、三只有屋里那一段，做没做成看 run.miniOk
    if (isEmpty(run)) { run.empty = true; return this.home(run); } // 空车开走：不算成功也不算失败
    if (run.plan.big && run.bigHome) run.keep = { ...run, cargo: run.cargo.map((c) => ({ ...c })), count: { ...run.count }, crewN: { ...run.crewN } }; // 出门这一刻的底稿，撤离失手能从路上再来一次
    return this.go('escape', { run });
  }
  /** 撤离结束。run.escaped 逃掉没有 */
  async finishEscape(run) {
    if (run.warOf) return this.warDone(run); if (run.plan.act) return this.finale(run, run.escaped);
    if (!run.escaped && !run.quit && run.keep && await this.ask({ title: L('还差最后一段路', 'So close'), text: L('那一件还在车上，从刚上路的地方再开一次？只有这一次。', "The big one's still in the van. Drive that road again? You only get one more try."), yes: L('从路上再来一次', 'Try the drive again'), no: L('算了，回老街', 'Head home') })) { const again = run.keep; run.keep = null; return this.go('escape', { run: again }); }
    return this.home(run);
  }
  /** 回街：先落账、落盘，再转场，转场时关掉网页也不丢这一单。够条件再来一家、或者连环劫刚打完一站，先开“不回家”那一页 */
  async home(run) { if (this.practice) { this.practice = null; return this.go('street',{mode:this.returnMode,fromPractice:true}); } const sum = this.state.settle(run); if (pick) return this.pickOne({ run, sum }); this.feats(run); dropOut(); if (await this.again(run)) return; return this.go('street', { mode: 'home', sum, run }); }
  /** 试玩选关：垫着标题那条街开选关页，挑好就走，打完回到这里 */
  async pickOne(last = null) {
    if (this.state.d.story.finale.act) this.state.load(fresh()); // 刚从终局回来：换回一份新的，别带着打完的街去打信用社
    await this.go('street', { mode: 'title' }); const { openPick, pickOf } = await import('./ui/pick.js'), { o, road, end } = await openPick(this.ctx, last); if (end) return this.pickEnd(end); const [card, opt] = this._force(pickOf(o, (performance.now() * 7919) | 0));
    if (!road) return this.startRun(card, opt); const run = this.fakeRun(o.place, { ...pickOf(o, card.seed) }); this.state.depart(run); return this.go('escape', { run });
  }
  /** 新达成的成就记进存档、告诉平台（网页版没人接）。all：把记着的全报一遍 */
  /** 选关页里的零号金库：1|2|3 从那一幕打起，打完接着下一幕；home、lamps 直接看回家、看灯会。看完回选关页 */
  async pickEnd(step) {
    const { endSave } = await import('./ui/pick.js'); endSave(this.state.d, step); /* 就地填，不换一份：换了老街会以为进度变了，自己重进一遍 */ if (!+step) return this.pickShow(step === 'home' ? 'homecoming' : 'lanterns');
    return await this.zeroKit() ? this.startRun(blank({ place: 'zero', kind: 'zero', seed: ((performance.now() * 7919) | 0) % 2 ** 28 }), { packed: true }) : this.pickOne();
  }
  async pickShow(show) { await this.go('street', { show }); const S = this.cur, t = setInterval(() => { if (this.cur === S && (S.mode !== 'free' || this.switching)) return; clearInterval(t); if (this.cur === S) this.pickOne(); }, 1200); }
  feats(run = null, all = false) { if (pick || this.resumeSave) return; const { d } = this.state, now = earn(d, run); if (now.length) this.state.touch(); for (const id of all ? earned(d) : now) achieve(id); }
  /** “不回家”那一页（ui/kit/chain.js）：挑好下一家就直接出发，返回 true。run 不给 = 停在两站之间关了网页，回来接着问 */
  async again(run = null) {
    const { d } = this.state; if (run ? !run.chainN && !canStart(d, run) : !d.chain) return false; const { openChain } = await import('./ui/kit/chain.js'), card = await openChain(this.ctx, { run }); if (!card) return false;
    this.startRun(card, { chain: true, take: card.take }); return true;
  }
  /** 零号金库每一幕前那一页配道具：true 走 | false 先回老街。o：{ ok 刚才那幕成没成, help 新来帮忙的守哪一关 } */
  zeroKit(o) { return import('./ui/kit/zero.js').then((m) => m.openZeroKit(this.ctx, { act: Math.min(3, this.state.d.story.finale.act || 1), ...o })); }
  /** 零号金库三幕共用，不结算：记下这一幕、清掉“出门了”，再配一次道具接着来。自己退出的不算失手 */
  async finale(run, ok) {
    const { act } = run.plan; this.state.pull(); const help = run.quit ? null : actDone(this.state.d, act, ok, run.stuck); if (ok && act === 3) this.state.d.story.finale.flew = run.tally?.paw || 0; /* 签收单上写拍飞几辆 */ this.state.close(run); dropOut(); // 先并别的标签页存的，不然 close 里一并就把这一幕冲掉了。help：下回来帮忙的那位守的是哪一关
    if (ok && act === 3) return pick ? this.pickShow('homecoming') : this.go('street', { show: 'homecoming' });
    return !run.quit && await this.zeroKit({ ok, help }) ? this.startRun(blank({ place: 'zero', kind: 'zero', seed: (run.seed + 1) % 2 ** 28 }), { packed: true }) : pick ? this.pickOne() : this.go('street', { mode: 'home' });
  }
  /** 战书打完：不结算、不算单数。成绩记在那封上，清掉“出门了”，摊开两张红纸；还想打就照原样再来一次 */
  async warDone(run) {
    this.state.pull(); const end = endWar(this.state.d, run); this.state.close(run); dropOut(); if (!end) return this.go('street', { mode: 'home' }); // 中途退出的不记
    const { openWarCard } = await import('./street/ui/war.js'), own = await openWarCard(this.ctx, end); if (own === null) return this.go('street', { mode: 'home' });
    const r = warRun(end.war, this.state.d, own); return this.startRun(r.card, r.opt);
  }
  /** 暂停页“退出这一单”：场景当场收尾，再走 finishHeist / finishEscape */
  abandon() { this.cur?.quit?.(); }
  /** 老街翻到今晚的卡时先取代码，触屏空闲时顺手准备角色。place：顺手先合成那个地方要用的声音 */
  prefetch(name, place, card) { if (place) this.audio.warmPlace?.(place); return LOAD[name]().then(Cls => { if (name === 'heist' && (!place || placeOf(place)?.kind === 'bank')) Cls.prefetch?.(this, place, card); return Cls; }).catch(() => {}); }
  /** 留在显存里、眼下又不看的场景（老街）：影子和大画布先放掉，回来自动重传。but：这个别放 */
  rest(but) { for (const [n, x] of Object.entries(this.scenes)) if (n !== but && x.constructor.keep && x.scene) releaseScene(x.scene); }
  /** 问一句，默认停在“好”上；关掉等于“不” */
  ask({ title, text, yes, no }) { return new Promise((res) => { let r = false; this.ui.modal({ title, body: h('p', text), cls: 'settings', buttons: [{ text: yes, act: () => { r = true; } }, { text: no, kind: 'ghost' }], onclose: () => res(r) }); }); }

  /** 切场景：street | heist | escape。params.wipe 黑幕合上要几秒 */
  async go(name, params = {}) {
    if (this.switching) return;
    this.switching = true; this._guardGen = (this._guardGen || 0) + 1; this._busy(); const at = name === 'heist' ? params.run?.place.id : name === 'street' ? name : null; if (at) this.audio.warmPlace?.(at); // 那边要用的声音先合成，备好过的不会重来
    try {
      const Cls = await LOAD[name]().catch((e) => { if (!globalThis.__LOAD) throw e; this.state.flushNow(); renew(Date.now().toString(36)); return new Promise(() => {}); }); // 刚发新版，这一块已经换掉了：存好档重新打开
      await this.ui.wipe(async () => {
        this.warming = true; // 从释放旧场景到预编译完新场景都不渲染，免得把已释放的贴图又传回显存
        this.log.flush(); await this.cur?.exit?.(); this.audio.stopLoops?.(); if (this.engine.mobile) await breathe();
        const K = this.cur?.constructor.keep; if (K && this.name !== name && !K(this.engine)) { this.cur.dispose(); delete this.scenes[this.name]; } this.rest(name); // 老街低画质下整个放掉，平时留着几何和着色器。银行、撤离每次离开自己就清干净了
        this.ui.hud.replaceChildren(); this.ui.screen.replaceChildren();
        this.input.setLayout(null); this.input.bot = null;
        this.timeScale = 1; this.paused = false; this.engine.trauma = 0;
        const lowFirst = this.engine.fastPath && !this.engine.level && Number.isFinite(this.engine.probeMs) && this.engine.probeMs > PACE.spike;
        await breathe(); this.log.enter(name); this.engine.rest(name,name==='heist' && params.run?.place.kind!=='bank'); this.cur = this.scenes[name] ||= new Cls(this.ctx);
        this.name = name; this.root.dataset.scene = name;
        if (RUN.has(name)) this.cur.state = this.practice || this.state;
        if (RUN.has(name)) await readyFolk();
        if (name === 'escape') await primeSkins(params.run.kit.crew.map(({ id }) => CREW_KIND[id]));
        await this.cur.enter(params); globalThis.__boot?.go(.97, 2400);
        this.cur.update(0.0001, 0.0001); // 保证首帧相机就位
        if (Q.has('norender')) return;
        const E = this.engine, { scene, camera } = this.cur, loop = !Q.has('noloop'), views = this.cur.views?.();
        await breathe(); await primeFaces(scene, breathe);
        if (E.mobile && loop) {
          // 定档以后才比对。旧画法只需画同一机位一次，不替另一档和后视镜再编一套。
          // 上一场直出也很慢时，先量这一场的直出。能跑得动就从原来的档位重测，不沿用上一场的结论。
          const start = E.level;
          if (start && lowFirst) E._level(0);
          if (start) { await E.warm(scene, camera, [], false, true); inspectPad(E,'shadow',()=>E.render(scene,camera,0)); }
          this.cur.update(.0001, .0001);
          if (start) {
            await E.probe(scene, camera);
            if (lowFirst && E.probeMs <= PACE.fit && E.fastPath) {
              E._level(start); await E.warm(scene, camera, [], false, true); E.render(scene, camera, 0); await E.probe(scene, camera);
            }
          }
          await E.warm(scene, camera, E.tier ? views : [], true);
          if (!E.fastPath && !E.level) await E.probe(scene, camera);
        } else {
          await E.warm(scene, camera, views, true);
          if (loop) { E.render(scene, camera, 0); this.cur.update(.0001, .0001); if (await E.probe(scene, camera)) { await E.warm(scene, camera); if (!E.level) await E.probe(scene, camera); } }
        }
        await this.cur.prime?.(); this.warming = false;
        inspectPad(E,'shadow',()=>E.render(this.cur.scene,this.cur.camera,0.016));
      }, params.wipe);
    } finally { this.switching = this.warming = false; this.skipPace = true; this._busy(); }
    if (document.hidden || this._away) this.pause(true); // 转场期间玩家切走了
  }

  // ---------- 离开与回来 ----------
  /** 显卡上下文被系统收走（iPad 切后台太久、内存紧张）：先存档、暂停；还回来后，在老街就干脆重开页面，行动中则原地重画，这一单不丢 */
  _watchGpu() {
    const c = this.engine.canvas; let was = false;
    c.addEventListener('webglcontextlost', () => { was = this.warming; this.warming = true; if (!this.bench) this.state.save(); this.pause(true); });
    c.addEventListener('webglcontextrestored', () => {
      this.warming = was; const last = +sessionStore('vr-gpu') || 0;
      if (this.name === 'street' && !this.switching && !this.bench && this.state.canPersist && Date.now() - last > 60000) { sessionStore('vr-gpu', Date.now()); location.reload(); return; }
      if (this.cur?.scene) this.engine.restore(this.cur.scene);
    });
  }
  _watchAway() {
    this._away = false;
    // 有的宿主只发 pagehide 或 freeze。多个事件一起到也只存一次，回来后等玩家继续。
    let away = false;
    const hide = () => { if (away) return; away = true; this.skipPace = true; if (!this.bench) this.state.flushNow(); this.pause(true); };
    const show = () => { if (!away || document.hidden) return; away = false; this.due = 0; this.last = performance.now(); this.skipPace = true; this.engine.resetPace(); if (this.name === 'street' && !this.switching && !this.bench) this.state.pull(); if (this.verBtn === undefined && !this.debug && !this.bench) this.checkVer(); };
    document.addEventListener('visibilitychange', () => document.hidden ? hide() : show());
    document.addEventListener('freeze', hide); document.addEventListener('resume', show);
    addEventListener('pagehide', hide); addEventListener('pageshow', show);
    // 焦点跑到 iframe 外：键盘已失灵而倒计时还在走，自动暂停。触屏没有焦点问题；测试驱动（debug）不受影响
    addEventListener('blur', () => { if (debug || this.input.touch) return; this._away = true; this.pause(true); });
    for (const ev of ['focus', 'pointerdown', 'keydown']) addEventListener(ev, () => { this._away = false; }, true);
  }
  /** 告诉音频现在能不能放开手脚合成素材：行动进行中让路，其余时间（标题、老街、转场、暂停）抓紧做 */
  _busy() { this.audio.setBusy?.(RUN.has(this.name) && !this.paused && !this.switching); }

  // ---------- 暂停 ----------
  // 只在玩家点了按钮之后换档。行动中借用暂停，免得看提示时还在倒数。
  _offerAuto() {
    return this.ui.modal({ title: L('画质', 'Graphics'), body: h('p', L('画质太高，跑不动了。改成自动？', 'The game is struggling at this quality. Switch to Auto?')),
      buttons: [{ text: L('改成自动', 'Switch to Auto'), act: () => { setPref('quality', 'auto'); this.engine.setQuality('auto', true); } }, { text: L('就这样', 'Keep it'), kind: 'ghost', focus: true }],
      onclose: () => { if (this.paused) this.pause(false); } });
  }
  async pause(on = !this.paused, offer = false) {
    if (this.bench || on === this.paused || !RUN.has(this.name) || this.switching) return;
    if (on && this.cur?.canPause === false) return; // 结局已定，庆祝 / 被捕镜头不许打断
    this.paused = on;
    this.audio.duck?.(on); this._busy();
    this.input.releaseAll(); if (on) { haptics.stop(); this.cur?.onPause?.(); }
    if (!on) { if (this.engine.flexible) this.engine.resetPace(); this._closePause?.(); this._closePause = null; return; }
    if (offer) { this._closePause = this._offerAuto(); return; }
    const { openPause } = await import('./ui/settings.js');
    if (!this.paused || this._closePause) return; // 加载期间已经恢复
    this._closePause = openPause(this.ctx, {
      onresume: () => { this._closePause = null; this.pause(false); },
      onquit: () => { this._closePause = null; this.paused = false; this.audio.duck?.(false); this.abandon(); },
    });
  }

  // ---------- 循环 ----------
  /** 推进一帧逻辑（不渲染）。dt 秒 */
  step(dt) {
    this.input.update(dt); focus.update(dt);
    if (this.input.btn('pause').pressed && this.ui.stack.length < 2) this.pause(); // 暂停页上还叠着确认框时，由弹窗自己处理
    if (!this.paused && !this.switching) this.cur?.update(dt * this.timeScale, dt);
    this.audio.update?.(dt);
  }
  frame(t) {
    requestAnimationFrame(this.tick);
    if (document.hidden || this.frozen || this.bench) return;
    const E = this.engine, due = nextFrame(t, this.due, E.limit);
    if (!due) return; this.due = due;
    const real = (t - this.last) / 1000;
    this.last = t;
    // 到这次回调才知道上帧有没有漏拍，配上帧自己的主线程耗时。自动档照旧在提交后统计。
    if (E.flexible && !this.skipPace && !this.paused && !this.switching && E.lastCpu != null && !(this.name==='heist' && this.cur?.phase==='intro')) E._adapt(real, E.lastCpu);
    E.lastCpu = null;
    const start = performance.now();
    const elapsed = E.mobile ? frameTime(this, real, this.skipPace || this.switching || this.paused) : real;
    this.step(Math.min(0.05, Math.max(0.001, elapsed)));
    if (this.cur && !this.warming && !Q.has('norender')) {
      const i = E.renderer.info; i.autoReset = false; i.reset(); E.render(this.cur.scene, this.cur.camera, Math.min(0.25, elapsed)); i.autoReset = true;
      if (!this.switching && !this.paused && !this.skipPace) {
        const cpu = performance.now() - start; this.log.frame(real, cpu, E, this.audio); if (E.flexible) E.lastCpu = cpu; else E._adapt(real, cpu);
        if (prefs.fps && (this.log.badgeT -= real) <= 0) { this.log.badgeT = PACE.badge; this.badge.textContent = L(`${E.fps || '…'} 帧 · ${E.level} 级 · ${(E.pixels / 1e6).toFixed(1)} 百万像素 · ${verText}`, `${E.fps || '…'} fps · L${E.level} · ${(E.pixels / 1e6).toFixed(1)} MP · ${verText}`); }
      }
      if (!this.switching && !this.skipPace && E.watchFrames(real, !this.paused && !this.ui.stack.length && (this.name === 'street' ? this.cur.mode === 'free' : this.cur.canPause !== false), !E.flexible || E.flex.bottomSlow)) {
        if (RUN.has(this.name)) this.pause(true, true); else this._offerAuto();
      }
      this.skipPace = false;
    }
    this._sv = (this._sv || 0) + real;
    if (this._sv > 15) { this._sv = 0; if (this.name === 'street') this.state.save(); }
  }
  /** 测试：不渲染地快进 secs 秒。each(i,t) 每步回调，返回 true 提前结束 */
  fast(secs, each, hz = 30) {
    const n = Math.round(secs * hz);
    for (let i = 0; i < n; i++) { if (each?.(i, i / hz) === true) return i / hz; this.step(1 / hz); if (this.switching) return i / hz; }
    return secs;
  }
  // ---------- 调试 ----------
  /** 网址参数和机器人的写法 → createRun 的 [卡, opt]。place 地点 id；gear 不给就用打这一家该有的底子，'save' 用存档里的，'cargo:2,shoes:1' 或 { cargo:2 } 改几样；kit 'wok,bear' 或整个口袋，不问拥没拥有；
   *  night 特殊地点今晚什么样，银行则是货单或突发的名字；first 第一次来（信用社 = 那一单固定牌）；relic 今晚的老物件：id、{ id, night } 或 null 没有；其余原样 */
  _force({ place = 'corner', tier, ch, kit, gear = 'fair', night, seed = 1, plan, first, relic, over, map = debug && Q.get('map'), bench }) {
    const p = placeOf(place), bank = p.kind === 'bank', ids = typeof kit === 'string' ? kit.split(',').filter(Boolean) : null, bag = ids ? { items: ids.filter((i) => ITEMS[i]), seat: ids.find((i) => CREW[i]) } : kit || null;
    if (/:/.test(gear)) gear = Object.fromEntries(gear.split(',').map((x) => x.split(':')).map(([k, v]) => [k, +v]));
    const card = blank({ place: p.id, kind: plan?.big ? 'big' : plan?.mini ? 'mini' : p.kind === 'finale' ? 'zero' : p.kind, tier: tier || 1, seed: (seed >>> 0) % 2 ** 28 || 1, ...(bank && night && (EVENTS[night] ? { hint: night, hits: true } : { manifest: night })), ...(first && p.id === 'corner' && { id: 'first' }) });
    const force = { map, bench, over, ...(tier && { tier }), ...(ch && { ch }), ...(gear !== 'save' && { gear }), ...(plan && { plan }), ...(bag && { kit: true }), ...(!bank && night && { night }), ...(first !== undefined && { first }), ...(relic !== undefined && { relic }) }; return [card, { ...(bag && { kit: bag }), force }];
  }
  /** __vr.debug.start({ place, tier, ch, kit, gear, night, seed, plan, save, first, relic, over })。save 可以给一整份存档，先换上再出发 */
  start({ save, ...o } = {}) { if (save) this.state.load(save); return this.startRun(...this._force(o)); }
  /** 直达撤离用的假行动：按格子塞钞票、金条、金币袋，塞到车厢的 load 成。o 除了 load、stars 都和 start 的一样 */
  fakeRun(place, { load = 0.7, stars, ...o } = {}) {
    const run = createRun(this.state.d, ...this._force({ place, ...o })), bay = run.stats.vanSlots, cap = bay * (run.over ? Math.min(1+OVER.slots,load) : load); let w = 0, i = 0;
    while (w < cap && i < 900) { const type = i % 9 === 0 ? ['gold', 'coin'][(i / 9) % 2] : 'cash', roof = run.over && w >= bay, id = run.over && w + LOOT[type].slots > (roof ? bay*(1+OVER.slots) : bay) ? 'cash' : type, t = LOOT[id]; run.cargo.push({ ...(roof && { roof, tie:i }), type:id, name: t.name, n: 1, value: Math.round(t.value), slots: t.slots }); run.count[id] = (run.count[id] || 0) + 1; w += t.slots; i++; }
    run.stars = stars || run.stars0; run.clear = 0.5; run.loadRatio = w / run.stats.vanSlots; run.how = 'door'; return run;
  }
}

/** 沙箱里 sessionStorage 可能不能用 */
function sessionStore(k, v) { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } }

new Game().boot().catch((e) => { console.error(e); globalThis.__boot?.fail(L('启动失败：', 'Failed to start: ') + e.message, () => location.reload()); });
