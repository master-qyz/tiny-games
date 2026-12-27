// 启动、主循环、场景切换
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { UI } from './core/ui.js';
import { State } from './game/state.js';
import { fontCssIn } from './core/fonts.js';
import { createScreen } from './core/screen.js';
import { takeCarried } from './core/carry.js';
import { syncFull, toggleFull } from './ui/fullscreen.js';
import { TRIAL } from './trial/flag.js';
import { record, sync } from './trial/log.js';

const Q = new URLSearchParams(location.search);
const debug = Q.has('debug');

// 场景惰性加载；构建时会内联进同一个文件
const LOAD = {
  hub: TRIAL ? () => import('./trial/shell.js').then((m) => m.TrialScene) : () => import('./hub/hub.js').then((m) => m.HubScene), // 追逐小试玩没有基地，开始页和结果页顶上
  heist: () => import('./heist/heist.js').then((m) => m.HeistScene),
  escape: TRIAL ? null : () => import('./escape/escape.js').then((m) => m.EscapeScene),
};
const RUN = new Set(['heist', 'escape']); // 行动中的场景：可暂停、倒计时在走

/** 宿主热更新接口（没有则为空）：页面换新版本时把上一页的进度带过来 */
async function hotData(hot) {
  try { return hot?.ready ? await Promise.race([new Promise((r) => { hot.ready(r); }), new Promise((r) => { setTimeout(r, 1200); })]) : hot?.data; } catch { return null; }
}

class Game {
  async boot() {
    const root = document.getElementById('game'), fonts = fontCssIn(1500); // 与其余启动工作并行等
    this.root = root;
    this.debug = debug;
    this.state = new State();
    const hot = globalThis.claude?.hot;
    if (!Q.has('fresh')) {
      const loaded = this.state.load(), kept = (await hotData(hot))?.save, alt = kept && new State(null);
      if (alt?.load(kept) && (!loaded || alt.d.last > this.state.d.last)) this.state.load(kept); // 两份都有时取较新的
      const code = TRIAL ? null : takeCarried(); if (code && !loaded && !kept) this.carried = this.state.importCode(code); // 第一次从主屏幕图标打开
    }
    try { hot?.snapshot?.(() => { this.state.d.last = Date.now(); return { save: JSON.stringify(this.state.d) }; }); this.state.hot = !!hot?.snapshot; } catch { /* 宿主不支持 */ }
    const set = this.state.d.settings;
    this.engine = new Engine(document.getElementById('gl'), { quality: Q.get('q') || set.quality, learned: set.tier, onlearn: (q) => { this.state.d.settings.tier = q; } });
    this.engine.shakeScale = set.shake; this.engine.renderer.debug.checkShaderErrors = debug; // 正式版不查着色器日志，省掉每次首用的同步等待
    this.input = new Input(document.getElementById('ui'));
    this.ui = new UI(document.getElementById('ui'), this.engine);
    this.ui.root.append(this.input.el, this.ui.toasts, this.ui.bannerEl, this.ui.modals, this.ui.wipeEl); // 触屏层在弹窗之下
    this.ui.instant = debug;
    try {
      const { AudioMan } = await import('./audio/audio.js');
      this.audio = new AudioMan(set);
    } catch (e) { console.warn('audio 不可用', e); this.audio = new Proxy({}, { get: () => () => {} }); }
    const unlock = () => this.audio.unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { passive: true });
    this.screen = createScreen({ stage: root, onchange: (s) => syncFull(s.on), onleave: () => this.pause(true) }); // 按 Esc 或被系统退出全屏：顺便暂停
    addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('textarea,input:not([type=range])')) { e.preventDefault(); toggleFull(this.ctx); } });
    this.ctx = { game: this, screen: this.screen, engine: this.engine, input: this.input, ui: this.ui, audio: this.audio, state: this.state, debug };
    this.scenes = {};
    this.timeScale = 1;
    this.paused = false;
    this.input.blocked = () => this.paused || this.switching || this.ui.stack.length > 0;
    this._watchAway(); this._watchGpu();
    globalThis.__vr = this;

    this.offline = this.state.claimOffline(); // 待展示的离开期间收入，由基地领走
    await fonts;
    const start = TRIAL && Q.get('scene') !== 'heist' ? 'hub' : Q.get('scene') || 'hub';
    if (start === 'heist') await this.startHeist(+Q.get('bank') || 0, { seed: +Q.get('seed') || undefined });
    else if (start === 'escape') await this.go('escape', { run: this.fakeRun(+Q.get('bank') || 0) });
    else await this.go('hub', { mode: Q.get('mode') || 'title' });
    const b = document.getElementById('boot'); b.classList.add('out'); setTimeout(() => b.remove(), 450);
    this.last = performance.now(); this._wall = Date.now();
    if (!Q.has('noloop')) requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- 流程 ----------
  async startHeist(bankId, opt) {
    const run = this.state.createRun(bankId, opt);
    await this.go('heist', { run });
  }
  /** heist 结束（开车离开或被捕）时调用 */
  async finishHeist(run) {
    if (TRIAL) { sync(this.state); record(this.state.d.chase, run); this.state.save(); return this.go('hub', { mode: 'result' }); } // 先落账再转场：转场时关掉网页也不丢这一单
    if (run.busted) return this.showResult(run);
    if (!run.cargo.length) { run.empty = true; return this.showResult(run); } // 空车开走：不算成功也不算失败
    await this.go('escape', { run });
  }
  /** escape 结束时调用（run.escaped 表示是否逃脱） */
  async finishEscape(run) { return this.showResult(run); }
  async showResult(run) { await this.go('hub', { mode: 'result', summary: this.state.settle(run) }); }

  /** 切场景：hub | heist | escape */
  async go(name, params = {}) {
    if (this.switching) return;
    this.switching = true; this._busy();
    try {
      const Cls = await LOAD[name]();
      await this.ui.wipe(async () => {
        this.warming = true; // 从释放旧场景到预编译完新场景都不渲染，免得把已释放的贴图又传回显存
        this.engine.keepPrograms(); this.cur?.exit?.(); this.audio.stopLoops?.();
        this.ui.hud.replaceChildren(); this.ui.screen.replaceChildren();
        this.input.setLayout(null); this.input.bot = null;
        this.timeScale = 1; this.paused = false; this.engine.trauma = 0;
        this.engine.rest(); this.cur = this.scenes[name] ||= new Cls(this.ctx);
        this.name = name; this.root.dataset.scene = name;
        await this.cur.enter(params);
        this.cur.update(0.0001, 0.0001); // 保证首帧相机就位
        if (Q.has('norender')) return;
        await this.engine.warm(this.cur.scene, this.cur.camera, this.cur.views?.()); this.warming = false;
        this.engine.render(this.cur.scene, this.cur.camera, 0.016);
      });
    } finally { this.switching = this.warming = false; this._busy(); }
    if (document.hidden || this._away) this.pause(true); // 转场期间玩家切走了
  }

  // ---------- 离开与回来 ----------
  /** 显卡上下文被系统收走（iPad 切后台太久、内存紧张）：先存档、暂停；还回来后，在基地就干脆重开页面，行动中则原地重画，这一单不丢 */
  _watchGpu() {
    const c = this.engine.canvas; let was = false;
    c.addEventListener('webglcontextlost', () => { was = this.warming; this.warming = true; this.state.save(); this.pause(true); });
    c.addEventListener('webglcontextrestored', () => {
      this.warming = was; const last = +sessionStore('vr-gpu') || 0;
      if (this.name === 'hub' && !this.switching && this.state.canPersist && Date.now() - last > 60000) { sessionStore('vr-gpu', Date.now()); location.reload(); return; }
      if (this.cur?.scene) this.engine.restore(this.cur.scene);
    });
  }
  _watchAway() {
    this._wall = Date.now(); this._away = false;
    addEventListener('visibilitychange', () => { if (document.hidden) { this._wall = Date.now(); this.state.save(); this.pause(true); } else this.catchUp(); });
    addEventListener('pagehide', () => this.state.save());
    // 焦点跑到 iframe 外：键盘已失灵而倒计时还在走，自动暂停。触屏没有焦点问题；测试驱动（debug）不受影响
    addEventListener('blur', () => { if (debug || this.input.touch) return; this._away = true; this.pause(true); });
    for (const ev of ['focus', 'pointerdown', 'keydown']) addEventListener(ev, () => { this._away = false; }, true);
  }
  /** 页面在后台或滚出视野时主循环会停：回来后按真实流逝时间补发生意收入，与离线同一口径 */
  catchUp() {
    const now = Date.now(), secs = (now - this._wall) / 1000; this._wall = now;
    if (secs < 2) return;
    const got = this.state.claimOffline(secs, 2); if (!got || got.secs < 60) return; // 零碎时间静默入账
    const o = this.offline; this.offline = o ? { secs: o.secs + got.secs, cash: o.cash + got.cash } : got;
    if (this.name === 'hub' && !this.switching) this.cur.flushOffline();
  }
  /** 告诉音频现在能不能放开手脚合成素材：行动进行中让路，其余时间（标题、基地、转场、暂停）抓紧做 */
  _busy() { this.audio.setBusy?.(RUN.has(this.name) && !this.paused && !this.switching); }

  // ---------- 暂停 ----------
  async pause(on = !this.paused) {
    if (on === this.paused || !RUN.has(this.name) || this.switching) return;
    if (on && this.cur?.canPause === false) return; // 结局已定，庆祝 / 被捕镜头不许打断
    this.paused = on;
    this.audio.duck?.(on); this._busy();
    this.input.releaseAll();
    if (!on) { this._closePause?.(); this._closePause = null; return; }
    const { openPause } = await import('./hub/settings.js');
    if (!this.paused || this._closePause) return; // 加载期间已经恢复
    this._closePause = openPause(this.ctx, {
      onresume: () => { this._closePause = null; this.pause(false); },
      onquit: () => { this._closePause = null; this.paused = false; this.audio.duck?.(false); this.go('hub', { mode: 'hub' }); },
    });
  }

  // ---------- 循环 ----------
  /** 推进一帧逻辑（不渲染）。dt 秒 */
  step(dt) {
    this.input.update(dt);
    if (this.input.btn('pause').pressed && this.ui.stack.length < 2) this.pause(); // 暂停页上还叠着确认框时，由弹窗自己处理
    this.state.tick(dt);
    if (!this.paused && !this.switching) this.cur?.update(dt * this.timeScale, dt);
    this.audio.update?.(dt);
  }
  frame(t) {
    requestAnimationFrame((x) => this.frame(x));
    const real = (t - this.last) / 1000;
    this.last = t;
    this.catchUp();
    if (this.frozen) return;
    this.step(Math.min(0.05, Math.max(0.001, real)));
    if (this.cur && !this.warming && !Q.has('norender')) this.engine.render(this.cur.scene, this.cur.camera, Math.min(0.25, real));
    if (real > 0.05 && real < 2) this.state.tick(real - 0.05); // 掉帧时逻辑会放慢，生意收入仍按真实时间算
    this._sv = (this._sv || 0) + real;
    if (this._sv > 15) { this._sv = 0; if (this.name === 'hub') this.state.save(); }
  }
  /** 测试：不渲染地快进 secs 秒。each(i,t) 每步回调，返回 true 提前结束 */
  fast(secs, each, hz = 30) {
    const n = Math.round(secs * hz);
    for (let i = 0; i < n; i++) { if (each?.(i, i / hz) === true) return i / hz; this.step(1 / hz); if (this.switching) return i / hz; }
    return secs;
  }
  /** 测试 / 直达撤离关卡用的假行动 */
  fakeRun(bankId, load = 0.7) {
    const run = this.state.createRun(bankId);
    const types = ['cash', 'gold', 'coin'];
    let w = 0, i = 0;
    const cap = run.stats.vanCap * load, W = { cash: 1, gold: 10, coin: 12 };
    while (w < cap && i < 400) { const t = i % 9 === 0 ? types[1 + (i % 2)] : 'cash'; run.cargo.push({ type: t, value: this.state.lootValue(t, run), weight: W[t], name: t }); run.count[t] = (run.count[t] || 0) + 1; w += W[t]; i++; }
    run.stars = run.baseStars; run.loadRatio = w / run.stats.vanCap; run.overstay = 0; run.clear = 0.5;
    return run;
  }
}

/** 沙箱里 sessionStorage 可能不能用 */
function sessionStore(k, v) { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } }

new Game().boot().catch((e) => { console.error(e); const s = document.querySelector('#boot span'); if (s) s.textContent = '启动失败：' + e.message; });
