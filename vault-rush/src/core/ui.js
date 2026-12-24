// 公共 UI 层：提示、飘字、横幅、弹窗、转场。各场景自己的 HUD 挂在 ui.hud 下，离开场景时由场景清除。
import { h } from './util.js';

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
  }
  /** kind: 'info' | 'good' | 'bad' | 'gold' */
  toast(text, kind = 'info', ms = 2200) {
    if (this._lastToast === text && this.toasts.lastChild) return;
    this._lastToast = text;
    const el = h('div.toast.' + kind, text);
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); if (this._lastToast === text) this._lastToast = null; }, 300); }, ms);
  }
  /** 屏幕坐标飘字 */
  float(x, y, text, kind = 'gold', size = 1) {
    if (this.fx.children.length > 26) this.fx.firstChild.remove();
    // 同一位置短时间内连续冒字时逐条上移，避免糊成一团
    const now = performance.now(), R = (this._recent = (this._recent || []).filter((r) => now - r.t < 420));
    let k = 0;
    for (const r of R) if (Math.abs(r.x - x) < 90 && Math.abs(r.y - y) < 40) k++;
    R.push({ t: now, x, y });
    y -= (k % 5) * 26 * size;
    const el = h('div.float.' + kind, { style: { left: x + 'px', top: y + 'px', '--s': size } }, text);
    this.fx.append(el);
    el.addEventListener('animationend', () => el.remove());
  }
  /** 世界坐标飘字 */
  floatAt(v, camera, text, kind, size) {
    const p = this.engine.project(v, camera, this._p);
    if (p.z < 1) this.float(p.x, p.y, text, kind, size);
  }
  /** 屏幕中央大字横幅，kind 同 toast */
  banner(title, sub = '', kind = 'gold', ms = 1800) {
    const el = this.bannerEl;
    clearTimeout(this._bt);
    el.hidden = true; void el.offsetWidth;
    el.className = 'banner ' + kind;
    el.replaceChildren(h('b', title), sub ? h('span', sub) : '');
    el.hidden = false;
    this._bt = setTimeout(() => { el.hidden = true; }, ms);
  }
  /** 弹窗。buttons: [{text, kind:'main'|'ghost'|'danger', act}]，返回关闭函数。body 可为节点或字符串 */
  modal({ title, body, buttons = [], cls = '', onclose }) {
    const close = () => { wrap.remove(); removeEventListener('keydown', key); onclose?.(); };
    const key = (e) => { if (e.code === 'Escape' && onclose !== null) { e.stopPropagation(); close(); } };
    const wrap = h('div.modal-wrap', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' },
      h('div.modal.paper' + (cls ? '.' + cls : ''),
        title && h('h2', title), h('div.modal-body', body),
        buttons.length ? h('div.modal-btns', buttons.map((b) => h('button.btn.' + (b.kind || 'main'), { onclick: () => { if (b.act?.() !== false) close(); } }, b.text))) : null));
    this.modals.append(wrap);
    addEventListener('keydown', key);
    (wrap.querySelector('.modal-btns .btn') || wrap.querySelector('button'))?.focus({ preventScroll: true });
    return close;
  }
  /** 圆形遮罩转场：遮住 → 执行 fn → 揭开 */
  async wipe(fn) {
    const w = this.wipeEl;
    w.classList.add('in');
    if (!this.instant) await new Promise((r) => setTimeout(r, 430));
    this.toasts.replaceChildren(); this.fx.replaceChildren(); this.bannerEl.hidden = true;
    try { await fn(); } finally {
      if (!this.instant) await new Promise((r) => setTimeout(r, 60));
      w.classList.remove('in');
    }
  }
}
