// 基地场景：标题 / 结算 / 基地三种模式共用一个场景类，按需搭建 3D。
import '../ui/ui.css';
import './hub.css';
import './title.css';
import './result.css';
import { h, money } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { duration } from '../ui/widgets.js';
import { HubUI } from './base.js';
import { TitleUI } from './title.js';
import { ResultUI } from './result.js';
import { Poster } from './poster.js';
import { Garage } from './garage.js';
import { run } from './surfaces.js';
import { releaseScene } from '../core/shadow.js';

export class HubScene {
  constructor(ctx) {
    this.ctx = ctx; this.mode = null; this.view = null; // view: 当前文字层（TitleUI | HubUI | ResultUI）
    this._resize = () => this.layout(true);
  }
  get garage() { return (this._garage ||= run(this.making())); }
  making() { return (this._make ||= Garage.build(this.ctx)); }
  /** 标题画面里趁空把基地的烘焙先做掉，每帧只占几毫秒；玩家点得快就在转场里补完 */
  prepare(ms = 4) { if (this._garage || this.ready) return; const it = this.making(), t = performance.now(); do { const r = it.next(); if (r.value === 'cast' || r.done) { this.ready = true; if (r.done) this._garage = r.value; } } while (!this.ready && performance.now() - t < ms); }
  get poster() { return (this._poster ||= new Poster(this.ctx)); }
  use(set) { this.set = set; this.scene = set.scene; this.camera = set.camera; }

  async enter({ mode = 'hub', summary, tab, item, bank } = {}) {
    const { ctx } = this;
    ctx.engine.onResize.add(this._resize);
    ctx.input.setLayout(null);
    ctx.audio.stopLoops?.();
    if (mode === 'title') this.openTitle();
    else if (mode === 'result' && summary) this.openResult(summary);
    else this.openHub({ tab, item, bank });
  }
  /** 离场时把标题和基地占的显存让出来：阴影贴图、画布贴图下次用到会自动重建 */
  exit() { this.ctx.engine.onResize.delete(this._resize); this.view?.dispose(); this.view = null; this.mode = null; for (const s of [this._poster, this._garage]) if (s) releaseScene(s.scene); }

  /** 让 3D 主体始终落在界面留出的空白里 */
  layout(now = false) { const e = this.ctx.engine; if (this.view) this.set.frame(e.w, e.h, this.view.freeRect(e.w, e.h), now); }

  // ---------- 标题 ----------
  openTitle() {
    const { ctx } = this, { game } = ctx;
    this.mode = 'title'; this.use(this.poster); this.view?.dispose();
    this.poster.look();
    this.view = new TitleUI(ctx, { onStart: (saved) => (saved ? game.go('hub', { mode: 'hub' }) : game.startHeist(0)) });
    ctx.audio.music('title', 0.6);
    this.layout(true); this.relayout = 1.2;
    document.fonts?.ready.then(() => { if (this.mode === 'title') this.layout(true); });
  }
  // ---------- 结算 ----------
  openResult(summary) {
    const { ctx } = this, g = this.garage;
    this.mode = 'result'; this.use(g); this.view?.dispose(); g.reset();
    g.look(summary.empty ? 'empty' : summary.ok ? 'result' : 'bust');
    // 先把现金堆摆成出发前的样子，清点完再长高
    const now = ctx.state.d.cash; ctx.state.d.cash = summary.before.cash; g.refresh(true); ctx.state.d.cash = now; g.freeze = true;
    this.view = new ResultUI(ctx, g, summary, { done: (to) => this.openHub(to), again: () => ctx.game.startHeist(summary.bank.id) });
    this.view.layout = (n) => this.layout(n);
    ctx.audio.music('result', summary.ok ? 0.8 : 0.35);
    g.focus('result', true); this.layout(true);
  }
  // ---------- 基地 ----------
  openHub({ tab = 'job', item, bank } = {}) {
    const { ctx } = this, g = this.garage, fromResult = this.mode === 'result';
    this.view?.dispose(); if (!fromResult) g.reset(); g.freeze = false; g.prize.visible = false; g.refresh(!fromResult);
    this.mode = 'hub'; this.use(g); g.look();
    const ui = (this.view = new HubUI(ctx, g));
    if (bank != null) ui.bankId = bank;
    if (!fromResult) g.focus(tab, true);
    ui.setTab(tab, item); this.layout(!fromResult);
    ctx.audio.music('hub', 0.6);
    this.flushOffline(); this.saveHint();
  }
  /** 离开期间的门店收入（已入账）：数额明显弹一次窗，零头只提一句。标题、结算、行动中先攒着，回基地再说 */
  flushOffline() {
    const { game, ui, state } = this.ctx, o = game.offline;
    if (!o || this.mode !== 'hub') return;
    game.offline = null;
    if (o.cash >= state.d.cash * 0.01 && !ui.stack.length) this.showOffline(o); else ui.toast(`门店进账 +${money(o.cash)}`, 'good');
  }
  /** 存档提醒，各一次：从主屏幕图标第一次打开（进度带没带过来）；浏览器存不了档 */
  saveHint() {
    const { state, ui, screen, game } = this.ctx, d = state.d;
    if (screen.ios && screen.app && !d.seen.homeHint) { d.seen.homeHint = 1; if (game.carried) ui.toast('已带入浏览器里的进度', 'good', 5000); else if (!d.stat.runs) ui.toast('在浏览器里玩过？去「设置 → 备份 / 导入」粘贴存档码就能接着玩', 'gold', 7000); }
    if (state.canPersist || d.seen.saveHint || !d.stat.runs) return;
    d.seen.saveHint = 1; ui.toast('这个页面存不了档，关掉前去「设置」复制存档码', 'gold', 6500);
  }
  showOffline({ secs, cash }) {
    const { ui, audio } = this.ctx;
    ui.modal({
      title: '生意没停过', cls: 'offline',
      body: h('div', icon('moon', 'off-ic'), h('p', `你离开了 ${duration(secs)}，几家店替你攒下`), h('b.off-cash.num', money(cash)), h('p.note', '已经入账。门店越多，睡一觉赚得越多。')),
      buttons: [{ text: '收下', act: () => { audio.play('total'); this.garage.rain(14); } }],
    });
  }

  update(dt) {
    if (!this.view) return;
    if (this.relayout > 0) { this.relayout -= dt; if (this.relayout <= 0) this.layout(true); }
    this.view.update?.(dt);
    if (this.mode === 'title' && (this.idle = (this.idle || 0) + dt) > 1.6) this.prepare();
    if (this.mode === 'hub') { this.view.placeCoach(); this.layout(false); }
    this.set.update(dt);
  }
}
