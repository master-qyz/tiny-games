// 启动、主循环、场景切换
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { UI } from './core/ui.js';
import { State } from './game/state.js';

const Q = new URLSearchParams(location.search);
const debug = Q.has('debug');

// 场景惰性加载；构建时会内联进同一个文件
const LOAD = {
  hub: () => import('./hub/hub.js').then((m) => m.HubScene),
  heist: () => import('./heist/heist.js').then((m) => m.HeistScene),
  escape: () => import('./escape/escape.js').then((m) => m.EscapeScene),
};

class Game {
  async boot() {
    const root = document.getElementById('game');
    this.root = root;
    this.debug = debug;
    this.state = new State();
    const hot = globalThis.claude?.hot;
    let loaded = !Q.has('fresh') && this.state.load();
    if (!loaded && hot?.data?.save) loaded = this.state.load(hot.data.save);
    hot?.snapshot?.(() => ({ save: JSON.stringify(this.state.d) }));
    const set = this.state.d.settings;
    this.engine = new Engine(document.getElementById('gl'), { quality: Q.get('q') || set.quality });
    this.engine.shakeScale = set.shake;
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
    this.ctx = { game: this, engine: this.engine, input: this.input, ui: this.ui, audio: this.audio, state: this.state, debug };
    this.scenes = {};
    this.timeScale = 1;
    this.paused = false;
    addEventListener('visibilitychange', () => { if (document.hidden) { this.state.save(); if (this.name === 'heist' || this.name === 'escape') this.pause(true); } });
    addEventListener('pagehide', () => this.state.save());
    globalThis.__vr = this;

    const off = this.state.claimOffline();
    const start = Q.get('scene') || 'hub';
    if (start === 'heist') await this.startHeist(+Q.get('bank') || 0, { seed: +Q.get('seed') || undefined });
    else if (start === 'escape') await this.go('escape', { run: this.fakeRun(+Q.get('bank') || 0) });
    else await this.go('hub', { mode: Q.get('mode') || 'title', offline: off });
    const b = document.getElementById('boot'); b.classList.add('out'); setTimeout(() => b.remove(), 450);
    this.last = performance.now();
    if (!Q.has('noloop')) requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- 流程 ----------
  async startHeist(bankId, opt) {
    const run = this.state.createRun(bankId, opt);
    await this.go('heist', { run });
  }
  /** heist 结束（开车离开或被捕）时调用 */
  async finishHeist(run) {
    if (run.busted) return this.showResult(run);
    if (!run.cargo.length) { run.escaped = true; return this.showResult(run); }
    await this.go('escape', { run });
  }
  /** escape 结束时调用（run.escaped 表示是否逃脱） */
  async finishEscape(run) { return this.showResult(run); }
  async showResult(run) { await this.go('hub', { mode: 'result', summary: this.state.settle(run) }); }

  /** 切场景：hub | heist | escape */
  async go(name, params = {}) {
    if (this.switching) return;
    this.switching = true;
    try {
      const Cls = await LOAD[name]();
      await this.ui.wipe(async () => {
        this.cur?.exit?.(); this.audio.stopLoops?.();
        this.ui.hud.replaceChildren(); this.ui.screen.replaceChildren();
        this.input.setLayout(null); this.input.bot = null;
        this.timeScale = 1; this.paused = false; this.engine.trauma = 0;
        this.cur = this.scenes[name] ||= new Cls(this.ctx);
        this.name = name; this.root.dataset.scene = name;
        await this.cur.enter(params);
        this.cur.update(0.0001, 0.0001); // 保证首帧相机就位
        if (!Q.has('norender')) this.engine.render(this.cur.scene, this.cur.camera, 0.016);
      });
    } finally { this.switching = false; }
  }

  // ---------- 暂停 ----------
  async pause(on = !this.paused) {
    if (on === this.paused || (this.name !== 'heist' && this.name !== 'escape') || this.switching) return;
    this.paused = on;
    this.audio.duck?.(on);
    if (on) {
      this.input.releaseAll();
      const { openPause } = await import('./hub/settings.js');
      this._closePause = openPause(this.ctx, {
        onresume: () => { this._closePause = null; this.pause(false); },
        onquit: () => { this._closePause = null; this.paused = false; this.audio.duck?.(false); this.go('hub', { mode: 'hub' }); },
      });
    } else { this._closePause?.(); this._closePause = null; }
  }

  // ---------- 循环 ----------
  /** 推进一帧逻辑（不渲染）。dt 秒 */
  step(dt) {
    this.input.update(dt);
    if (this.input.btn('pause').pressed) this.pause();
    this.state.tick(dt);
    if (!this.paused && !this.switching) this.cur?.update(dt * this.timeScale, dt);
    this.audio.update?.(dt);
  }
  frame(t) {
    requestAnimationFrame((x) => this.frame(x));
    const real = (t - this.last) / 1000;
    this.last = t;
    if (this.frozen) return;
    this.step(Math.min(0.05, Math.max(0.001, real)));
    if (this.cur && !Q.has('norender')) this.engine.render(this.cur.scene, this.cur.camera, Math.min(0.25, real));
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
    const cap = run.stats.vanCap * load, W = { cash: 1, gold: 10, coin: 14 };
    while (w < cap && i < 400) { const t = i % 9 === 0 ? types[1 + (i % 2)] : 'cash'; run.cargo.push({ type: t, value: this.state.lootValue(t, run), weight: W[t], name: t }); run.count[t] = (run.count[t] || 0) + 1; w += W[t]; i++; }
    run.stars = run.baseStars; run.loadRatio = w / run.stats.vanCap; run.overstay = 0; run.clear = 0.5;
    return run;
  }
}

new Game().boot().catch((e) => { console.error(e); const s = document.querySelector('#boot span'); if (s) s.textContent = '启动失败：' + e.message; });
