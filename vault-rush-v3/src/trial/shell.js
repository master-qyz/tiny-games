// 小试玩的外壳，顶替基地场景：开始页 → （金库）→ 结果页 → 再来一单；打满十单看总结。
// 这里只管换页、换背景；页面在 pages.js，账本和标准在 log.js，背景在 show.js。
import '../ui/ui.css';
import './shell.css';
import { startPage, resultPage, sumPage } from './pages.js';
import { Show } from './show.js';
import { sync } from './log.js';

export class TrialScene {
  constructor(ctx) {
    this.ctx = ctx; this.mode = null; this.view = null; this.go = { start: () => this.open('start'), result: () => this.open('result'), sum: () => this.open('sum'), play: () => this.play(), book: () => this.book };
    this._resize = () => this.layout(true);
    // 回车等于点主按钮。没有放进按钮焦点里：自动聚焦会在按钮外圈画一道高亮框
    this._key = (e) => {
      if (e.code !== 'Enter' || ctx.ui.stack.length || ctx.game.switching) return; const b = e.target.closest?.('button,textarea,input');
      if (b?.matches('.tc-rate')) { if (e.repeat) { e.preventDefault(); return; } if (b.getAttribute('aria-pressed') !== 'true') return; } else if (b) return; // 用 Tab 选到评价上：头一下回车是选它，选好了再按就是往下走，不是收回（收回按空格）
      if (e.repeat || this.age < (this.mode === 'start' ? 0.2 : 0.6)) return; e.preventDefault(); this.view?.main?.click(); // 结果页刚出来时手还在键盘上乱按，多挡一会儿；开始页不用，挡久了像是键盘坏了
    };
    // 鼠标、手指点过的按钮不留焦点，不然下一次回车又按到它：点完评价按回车会把评价取消，点完全屏按回车会退出全屏。赶在按钮自己的 onclick 之前放掉，弹窗关上时也就不会把焦点还给它。键盘按出来的 click，detail 是 0
    this._drop = (e) => { const a = document.activeElement; if (e.detail > 0 && a?.closest('.tc')) a.blur(); };
    this._sync = () => { if (!document.hidden) sync(ctx.state); }; // 别的标签页记了新的一单：换过来，下一帧 update 里重画
  }
  get show() { return (this._show ||= new Show(this.ctx)); }
  get scene() { return this.show.scene; }
  get camera() { return this.show.camera; }
  get book() { return this.fake || this.ctx.state.d.chase; }

  /** mode：title / hub 都是开始页（网址和暂停页沿用正式版的叫法）；result 刚打完；sum 总结，只有调试时能从网址直达 */
  async enter({ mode = 'title' } = {}) {
    const { ctx } = this; ctx.engine.onResize.add(this._resize); addEventListener('keydown', this._key); addEventListener('click', this._drop, true); addEventListener('storage', this._sync); document.addEventListener('visibilitychange', this._sync); this._sync(); ctx.input.setLayout(null); ctx.audio.stopLoops?.();
    if (ctx.debug && new URLSearchParams(location.search).has('fake')) this.fake ||= (await import('./fake.js')).fakeBook(new URLSearchParams(location.search).get('fake')); // 只在调试时有：假账本，不进存档
    this.show.look(); this.open(mode === 'sum' && ctx.debug ? 'sum' : mode === 'result' && this.book.runs.length ? 'result' : 'start');
    document.fonts?.ready.then(() => this.mode && this.layout(true));
  }
  exit() { const { ctx } = this; ctx.engine.onResize.delete(this._resize); removeEventListener('keydown', this._key); removeEventListener('click', this._drop, true); removeEventListener('storage', this._sync); document.removeEventListener('visibilitychange', this._sync); this.view?.el.remove(); this.view = this.mode = null; this.show.release(); }

  open(mode) {
    const { ctx } = this, last = this.book.runs.at(-1); this.mode = mode; this.age = 0; this.shown = this.book; this.touch = ctx.input.touch;
    this.view = (mode === 'result' ? resultPage : mode === 'sum' ? sumPage : startPage)(ctx, this.book, this.go); ctx.ui.screen.replaceChildren(this.view.el); this.view.ready?.();
    this.show.set(mode !== 'result' ? 'run' : { busted: 'busted', empty: 'empty' }[last.how] || (last.secs === null ? 'quiet' : 'win')); ctx.audio.music(mode === 'start' ? 'title' : 'result', mode === 'result' && last.how === 'busted' ? 0.35 : 0.6); this.layout(true);
  }
  play() { if (this.gone || this.ctx.game.switching) return; this.gone = true; this.ctx.audio.play('board'); this.ctx.game.startHeist(1).finally(() => { this.gone = false; }); }
  /** 让背景里的人和车落在页面留出的空白里 */
  layout(now = false) {
    if (!this.view) return; const { w, h } = this.ctx.engine, p = this.view.panel, x = p.offsetLeft + p.offsetWidth, side = w >= h && x < w * 0.82;
    this.show.frame(w, h, this.mode === 'sum' ? { x: w * 0.28, y: 0, w: w * 0.44, h: h * 0.6 } : side ? { x: x - 10, y: h * 0.1, w: w - x, h: h * 0.84 } : { x: 0, y: h * 0.02, w, h: Math.max(90, (w < h ? p.offsetTop : h) - h * 0.02) }, now);
  }
  /** 正式版的主循环会问基地要不要弹离线收入，这里没有生意 */
  flushOffline() {}
  update(dt) {
    if (!this.view) return; this.age += dt;
    if (this.shown !== this.book) this.open(this.mode === 'sum' ? 'sum' : 'start'); // 账本被别的标签页的换掉了，手里这一页的数字已经旧了
    if (this.mode === 'start' && this.touch !== this.ctx.input.touch) this.open('start'); // 刚发现是触屏：操作说明换一套
    this.show.update(dt);
  }
}
