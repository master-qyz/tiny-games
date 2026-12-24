// 统一输入：键盘 / 鼠标 / 触屏摇杆 + 按钮
import { h, clamp } from './util.js';

const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  KeyE: 'action', KeyJ: 'action', Enter: 'action', Space: 'throw', KeyK: 'throw', KeyQ: 'tool', KeyL: 'tool', Escape: 'pause', KeyP: 'pause',
};
const NAMES = ['up', 'down', 'left', 'right', 'run', 'action', 'throw', 'tool', 'pause'];
/** 桌面提示用的键名 */
export const KEYCAP = { action: 'E', throw: '空格', tool: 'Q', run: 'Shift', move: 'WASD' };

export class Input {
  constructor(root) {
    this.b = {};
    for (const n of NAMES) this.b[n] = { down: false, pressed: false, released: false, held: 0, _p: false, _r: false, _src: new Set() };
    this.move = { x: 0, y: 0 };
    this.run = false;
    this.enabled = true;
    this.touch = !!matchMedia?.('(pointer: coarse)').matches;
    this.stick = { x: 0, y: 0, active: false };
    this.bot = null; // 测试用：{move:{x,y}, run, action, throw, tool}
    addEventListener('keydown', (e) => {
      const n = KEYS[e.code];
      if (!n || e.target.closest?.('input,textarea') || e.ctrlKey || e.metaKey) return;
      if (this.layout || n === 'pause') {
        if (e.code !== 'Enter' || !document.activeElement?.closest?.('button')) e.preventDefault();
        if (!e.repeat) this._set(n, true, 'k' + e.code);
      }
    });
    addEventListener('keyup', (e) => { const n = KEYS[e.code]; if (n) this._set(n, false, 'k' + e.code); });
    addEventListener('blur', () => this.releaseAll());
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || !this.layout || e.target.closest('button,.no-game')) return;
      this._set(e.button === 2 ? 'throw' : 'action', true, 'm' + e.button);
    });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') this._set(e.button === 2 ? 'throw' : 'action', false, 'm' + e.button); });
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; this.setLayout(this.layout, this.labels); } }, { passive: true });
    this._buildTouch(root);
  }
  _set(n, on, src) {
    const b = this.b[n];
    on ? b._src.add(src) : b._src.delete(src);
    const down = b._src.size > 0;
    if (down && !b.down) b._p = true;
    if (!down && b.down) b._r = true;
    b.down = down;
  }
  releaseAll() { for (const n of NAMES) { const b = this.b[n]; if (b.down) b._r = true; b._src.clear(); b.down = false; } this.stick.x = this.stick.y = 0; this.stick.active = false; }
  btn(n) { return this.b[n]; }

  /** 每帧开头由 main 调用一次 */
  update(dt) {
    if (this.bot) for (const n of ['action', 'throw', 'tool']) this._set(n, !!this.bot[n], 'bot');
    for (const n of NAMES) {
      const b = this.b[n];
      b.pressed = b._p; b.released = b._r; b._p = b._r = false;
      b.held = b.down ? b.held + dt : b.released ? b.held : 0;
    }
    let x = this.b.right.down - this.b.left.down, y = this.b.up.down - this.b.down.down;
    let run = this.b.run.down;
    if (this.stick.active) { x = this.stick.x; y = this.stick.y; run = Math.hypot(x, y) > 0.94; }
    if (this.bot) { x = this.bot.move?.x || 0; y = this.bot.move?.y || 0; run = !!this.bot.run; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.move.x = this.enabled ? x : 0; this.move.y = this.enabled ? y : 0;
    this.run = this.enabled && run;
  }

  // ---------- 触屏 ----------
  _buildTouch(root) {
    this.el = h('div.touch', { hidden: true },
      (this.zone = h('div.t-zone', (this.base = h('div.t-base', (this.knob = h('div.t-knob')))))),
      (this.btns = h('div.t-btns',
        (this.tb = { tool: h('button.t-btn.t-tool'), throw: h('button.t-btn.t-throw'), action: h('button.t-btn.t-action') }).tool, this.tb.throw, this.tb.action)));
    root.append(this.el);
    for (const n in this.tb) {
      const el = this.tb[n];
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} this._set(n, true, 't'); el.classList.add('on'); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => { this._set(n, false, 't'); el.classList.remove('on'); });
    }
    let id = null, ox = 0, oy = 0;
    const R = 56;
    this.zone.addEventListener('pointerdown', (e) => {
      if (id !== null || e.pointerType === 'mouse') return;
      id = e.pointerId; this.zone.setPointerCapture(id);
      const r = this.zone.getBoundingClientRect(); ox = e.clientX; oy = e.clientY;
      Object.assign(this.base.style, { left: ox - r.left + 'px', top: oy - r.top + 'px', bottom: 'auto' });
      this.base.classList.add('on'); this.stick.active = true; this.stick.x = this.stick.y = 0;
    });
    this.zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = (e.clientX - ox) / R, dy = (e.clientY - oy) / R; const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      this.knob.style.transform = `translate(${dx * R}px,${dy * R}px)`;
      const dead = l < 0.12 ? 0 : 1;
      this.stick.x = clamp(dx, -1, 1) * dead; this.stick.y = -clamp(dy, -1, 1) * dead;
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; this.stick.active = false; this.stick.x = this.stick.y = 0; this.knob.style.transform = '';
      this.base.classList.remove('on'); Object.assign(this.base.style, { left: '', top: '', bottom: '' });
    };
    this.zone.addEventListener('pointerup', end); this.zone.addEventListener('pointercancel', end);
  }
  /** layout: null | 'heist' | 'escape'；labels: {action, throw, tool}（null 隐藏该按钮） */
  setLayout(layout, labels = {}) {
    this.layout = layout; this.labels = labels;
    this.el.hidden = !(layout && this.touch);
    this.el.dataset.layout = layout || '';
    for (const n in this.tb) this.setLabel(n, labels[n]);
    if (!layout) this.releaseAll();
  }
  setLabel(n, text) {
    const el = this.tb[n];
    if (el._t === text) return;
    el._t = text; el.textContent = text || ''; el.classList.toggle('off', !text);
  }
}
