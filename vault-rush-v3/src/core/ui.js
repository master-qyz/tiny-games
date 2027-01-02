// 公共 UI 层：提示、飘字、横幅、弹窗、转场。各场景自己的 HUD 挂在 ui.hud 下，离开场景时由场景清除。
import { h } from './util.js';
import { focus } from './focus.js';
import '../ui/ui.css'; // 图标的配色在里面，局内也要用；要排在 play.css 前面
import '../ui/platform.css'; // 按键图标、焦点环、设备开关、英文字体

/** 滚动区内容没溢出时关掉触摸平移（加 .fits），否则手势会漏出去带动外层页面 */
export function watchFit(el) {
  const ro = new ResizeObserver(() => el.classList.toggle('fits', el.scrollHeight <= el.clientHeight + 1));
  const sync = () => { ro.disconnect(); ro.observe(el); for (const c of el.children) ro.observe(c); };
  new MutationObserver(sync).observe(el, { childList: true }); sync();
}
const RETURN = '.modal-wrap, .screen'; // 弹窗关闭后只把焦点还给这些界面里的按钮，不还给行动中的 HUD

export class UI {
  constructor(root, engine) {
    this.root = root; this.engine = engine;
    this.hud = h('div.layer.hud');          // 场景 HUD 容器
    this.fx = h('div.layer.fx');            // 飘字
    this.screen = h('div.layer.screen');    // 全屏面板（基地、结算）
    this.toasts = h('div.toasts', { 'aria-live': 'polite' });
    this.bannerEl = h('div.banner', { hidden: true });
    this.modals = h('div.layer.modals');
    this.wipeEl = h('div.wipe');
    root.append(this.hud, this.fx, this.screen, this.toasts, this.bannerEl, this.modals, this.wipeEl);
    this._p = {};
    this.stack = []; // 打开中的弹窗，最后一个在最上层
    this.floatTop = 0; // 飘字升到最高也不许越过这条线（银行里是倒计时的下沿，由 hud.js 填，离场清零）
    this.wiping = false; focus.bind({ ui: this });
    addEventListener('keydown', (e) => this._key(e), true);
  }
  /** 有弹窗时的按键：Esc / P 只关最上层；不可关的（暂停页）放给主循环处理 */
  _key(e) {
    const top = this.stack.at(-1); if (!top) return;
    const typing = e.target.closest?.('textarea,input:not([type=range])'), eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.code === 'Escape' || (e.code === 'KeyP' && !typing)) { if (e.repeat) eat(); else if (top.closable) { eat(); top.close(); } } // 按住 Esc 不会一路关到底
    else if (e.repeat && !typing && /^(Enter|NumpadEnter|Space)$/.test(e.code)) eat(); // 按住回车不连点
    else if (e.code === 'Tab') { eat(); focus.tab(e.shiftKey ? -1 : 1); } // 焦点只在弹窗里循环
  }
  /** 提示条：左边一截色块票根，右边正文。kind: 'info' | 'good' | 'bad' | 'gold' */
  toast(text, kind = 'info', ms = 2200) {
    if (this._lastToast === text && this.toasts.lastChild) return;
    this._lastToast = text;
    const el = h('div.toast.' + kind, h('i', { 'aria-hidden': 'true' }), h('span', text));
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); if (this._lastToast === text) this._lastToast = null; }, 300); }, ms);
  }
  /** 屏幕坐标飘字 */
  float(x, y, text, kind = 'gold', size = 1) {
    if (this.fx.children.length > 26) this.fx.firstChild.remove();
    // 竖着拿的手机上，长英文会冲出屏幕：估一下多宽（不量，免得每冒一个字就重排一次），太宽就缩小，靠边就往里挪
    const W = this.engine.w - 14, w = (n) => [...String(text)].reduce((m, c) => m + (c > '\u2e7f' ? 1 : 0.52), 0) * 28 * n; if (w(size) > W) size *= W / w(size); const half = Math.min(W, w(size)) / 2 + 7; x = Math.max(half, Math.min(this.engine.w - half, x));
    // 同一位置短时间内连续冒字时逐条上移，避免糊成一团
    const now = performance.now(), R = (this._recent = (this._recent || []).filter((r) => now - r.t < 420));
    let k = 0;
    for (const r of R) if (Math.abs(r.x - x) < 90 && Math.abs(r.y - y) < 40) k++;
    R.push({ t: now, x, y });
    y -= (k % 5) * 26 * size; if (this.floatTop && y > 0) y = Math.max(y, this.floatTop + 46 * size); // 46：字的上半截加上往上飘的那一截（play.css 的 rise）
    const el = h('div.float.' + kind + (size >= 1.25 ? '.big' : ''), { style: { left: x + 'px', top: y + 'px', '--s': size, '--r': ((this._tilt = -(this._tilt || 1)) * 2.5) + 'deg' } }, text);
    this.fx.append(el);
    el.addEventListener('animationend', (e) => { if (e.target === el && !e.pseudoElement) el.remove(); }); return el;
  }
  /** 世界坐标飘字。返回那一条，要提前收掉就 remove() */
  floatAt(v, camera, text, kind, size) {
    const p = this.engine.project(v, camera, this._p);
    return p.z < 1 ? this.float(p.x, p.y, text, kind, size) : null;
  }
  /** 屏幕中央大字横幅：一条向两端淡出的色带 + 套印错位的标题。kind 同 toast */
  banner(title, sub = '', kind = 'gold', ms = 1800) {
    const el = this.bannerEl;
    clearTimeout(this._bt);
    // 进场动画都挂在下面新建的子元素上，不必隐藏横幅再强制排版。
    el.className = 'banner ' + kind;
    el.replaceChildren(h('i.band'), h('b', title), sub ? h('span', sub) : '');
    el.hidden = false;
    this._bt = setTimeout(() => { el.classList.add('out'); this._bt = setTimeout(() => { el.hidden = true; }, 180); }, Math.max(200, ms - 180));
  }
  /**
   * 弹窗，返回关闭函数（会连同叠在它上面的一起关）。body 可为节点或字符串。
   * buttons: [{text, kind:'main'|'ghost'|'danger', act, focus}]，focus 指定默认焦点，缺省为第一个；act 返回 false 则不关。
   * onclose 传 null 表示 Esc 关不掉；关不掉的可以给 back：手柄 B 键做什么（暂停页 = 继续）。
   * start 默认停在哪（函数），比 buttons 里的 focus 优先；tabs / keys / nodes / wrap 原样交给焦点（见 focus.js）
   */
  modal({ title, body, buttons = [], cls = '', onclose, start, back: onback, tabs, keys, nodes, wrap: loop }) {
    const back = document.activeElement;
    const close = () => {
      const i = this.stack.indexOf(me); if (i < 0) return;
      while (this.stack.length > i + 1) this.stack.at(-1).close();
      this.stack.pop(); off(); this._leave(wrap);
      if (back?.isConnected && back.closest(RETURN)) back.focus({ preventScroll: true });
      onclose?.();
    };
    const btns = buttons.map((b) => h('button.btn.' + (b.kind || 'main'), { type: 'button', onclick: () => { if (b.act?.() !== false) close(); } }, b.text));
    const box = h('div.modal.paper' + (cls ? '.' + cls : ''), title && h('h2', title), h('div.modal-body', body), btns.length ? h('div.modal-btns', btns) : null);
    const wrap = h('div.modal-wrap', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' }, box), me = { el: wrap, close, closable: onclose !== null };
    this.modals.append(wrap); this.stack.push(me); watchFit(box);
    const first = start?.() || btns[Math.max(0, buttons.findIndex((b) => b.focus))] || wrap.querySelector('button'), off = focus.scope(wrap, { modal: true, start: start || first, back: onback || (me.closable ? close : null), tabs, keys, nodes, wrap: loop });
    if (first) focus.set(first);
    return close;
  }
  closeAll() { this.stack[0]?.close(); }
  /** 弹窗退场：立刻让出操作，画面上再淡出一小会儿 */
  _leave(wrap) {
    if (this.instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { wrap.remove(); return; }
    wrap.inert = true; wrap.classList.add('bye'); wrap.removeAttribute('role'); setTimeout(() => wrap.remove(), 150);
  }
  /** 圆形遮罩转场：遮住 → 执行 fn → 揭开。secs 合拢要几秒 */
  async wipe(fn, secs = .42) {
    const w = this.wipeEl; w.style.setProperty('--wt', secs + 's'); this.wiping = true; // 遮着的时候方向键、手柄一下都不算
    w.classList.add('in');
    if (!this.instant) await new Promise((r) => setTimeout(r, secs * 1000 + 10));
    this.toasts.replaceChildren(); this.fx.replaceChildren(); this.bannerEl.hidden = true;
    try { await fn(); } finally {
      if (!this.instant) await new Promise((r) => setTimeout(r, 60));
      w.classList.remove('in'); this.wiping = false;
    }
  }
}
