// 统一输入：键盘 / 鼠标 / 触屏摇杆 + 按钮
import { h, clamp } from './util.js';

const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  KeyE: 'action', KeyJ: 'action', Enter: 'action', Space: 'throw', KeyK: 'throw', KeyQ: 'tool', KeyL: 'tool', Escape: 'pause', KeyP: 'pause',
};
const NAMES = ['up', 'down', 'left', 'right', 'run', 'action', 'throw', 'tool', 'pause'];
const HOLD = new Set(['up', 'down', 'left', 'right', 'run']); // 按住型：暂停 / 转场结束后按物理状态重新套用
/** 桌面提示用的键名 */
export const KEYCAP = { action: 'E', throw: '空格', tool: 'Q', run: 'Shift', move: 'WASD' };
/** 桌面鼠标等价键 */
export const MOUSECAP = { action: '左键', throw: '右键' };

const R = 56;            // 摇杆半径：推到这里就是全速走
const RUN = 1.35;        // 拖出这么多倍半径（外圈）才算奔跑
const ZONE = { w: 0.46, top: 0.3 }; // 摇杆触区，与 style.css 的 .t-zone 一致
const TEXT = 'textarea,input:not([type=range])';

export class Input {
  constructor(root) {
    this.b = {};
    for (const n of NAMES) this.b[n] = { down: false, pressed: false, released: false, held: 0, _p: false, _r: false, _src: new Set() };
    this.move = { x: 0, y: 0 };
    this.run = false;
    this.enabled = true;
    this.touch = !!matchMedia?.('(pointer: coarse)').matches;
    this.stick = { x: 0, y: 0, active: false, run: false };
    this.bot = null; // 测试用：{move:{x,y}, run, action, throw, tool}
    this.blocked = () => false; // 由 main 注入：暂停、转场、有弹窗时为 true，此时按键不进游戏
    this.keys = new Map();      // 物理上正按着的键 code → 动作名，任何时候都记录
    this._live = false;
    const game = (this.game = root.closest?.('#game') || root);
    addEventListener('keydown', (e) => {
      const n = KEYS[e.code];
      if (!n || e.ctrlKey || e.metaKey || (e.code !== 'Escape' && e.target.closest?.(TEXT))) return;
      if (HOLD.has(n) || !e.repeat) this.keys.set(e.code, n);
      if (n !== 'pause' && !this.live) return; // 留给界面：回车 / 空格点按钮、方向键滚动
      e.preventDefault();
      if (!e.repeat || HOLD.has(n)) this._set(n, true, 'k' + e.code);
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Meta') { this.keys.clear(); this.releaseAll(); return; } // macOS 按着 Command 时收不到其他键的抬起
      const n = KEYS[e.code]; if (n) { this.keys.delete(e.code); this._set(n, false, 'k' + e.code); }
    });
    addEventListener('blur', () => { this.keys.clear(); this.releaseAll(); });
    this._mouse(game); this._taps(game); this._buildTouch(root);
  }
  /** 此刻操作是否归游戏所有 */
  get live() { return !!this.layout && !this.blocked(); }
  _set(n, on, src) {
    const b = this.b[n];
    on ? b._src.add(src) : b._src.delete(src);
    const down = b._src.size > 0;
    if (down && !b.down) b._p = true;
    if (!down && b.down) b._r = true;
    b.down = down;
  }
  releaseAll() { for (const n of NAMES) { const b = this.b[n]; if (b.down) b._r = true; b._p = false; b._src.clear(); b.down = false; } const s = this.stick; s.x = s.y = 0; s.active = s.run = false; }
  /** 操作权回到游戏：一直按着的方向键、没离开过的摇杆手指立即重新生效（动作 / 抛 / 道具不补） */
  _resume() { for (const [code, n] of this.keys) if (HOLD.has(n)) this._set(n, true, 'k' + code); if (this._st.id !== null) this._aim(); }

  // ---------- 鼠标：左键 = 动作，右键 = 抛 ----------
  _mouse(game) {
    let was = 0; // 第二个鼠标键按下时浏览器只发 pointermove，所以统一看 buttons 位
    const sync = (e) => {
      if (e.pointerType !== 'mouse') return;
      const now = e.type === 'pointercancel' ? 0 : e.buttons, free = this.live && !e.target.closest?.('button,input,textarea,.modal-wrap,.no-game') && game.contains(e.target);
      for (const [bit, n] of [[1, 'action'], [2, 'throw']]) if ((now ^ was) & bit) { if (!(now & bit)) this._set(n, false, 'm' + bit); else if (free) this._set(n, true, 'm' + bit); }
      was = now;
    };
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(ev, sync);
    game.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); });
  }
  // ---------- 多指点按：左手按着摇杆时浏览器不给第二根手指合成 click，这里补上 ----------
  _taps(game) {
    const down = new Map(); // pointerId → 按下时的按钮（没有则为 null）
    game.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; if (e.isPrimary) down.clear(); down.set(e.pointerId, e.target.closest?.('button:not(.t-btn)')); }, true);
    addEventListener('pointercancel', (e) => down.delete(e.pointerId));
    addEventListener('pointerup', (e) => {
      const b = down.get(e.pointerId); down.delete(e.pointerId);
      if (!b || (e.isPrimary && !down.size) || !b.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
      b._tap = performance.now(); b.click();
    });
    addEventListener('click', (e) => { const b = e.isTrusted && e.target.closest?.('button'); if (b && performance.now() - (b._tap || -1e9) < 600) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // 个别浏览器随后又补发的点击
  }
  btn(n) { return this.b[n]; }

  /** 每帧开头由 main 调用一次 */
  update(dt) {
    const live = this.live;
    if (live && !this._live) this._resume();
    this._live = live;
    if (this.bot) for (const n of ['action', 'throw', 'tool']) this._set(n, !!this.bot[n], 'bot');
    for (const n of NAMES) {
      const b = this.b[n];
      b.pressed = b._p; b.released = b._r; b._p = b._r = false;
      b.held = b.down ? b.held + dt : b.released ? b.held : 0;
    }
    let x = this.b.right.down - this.b.left.down, y = this.b.up.down - this.b.down.down;
    let run = this.b.run.down;
    if (this.stick.active) { x = this.stick.x; y = this.stick.y; run = this.stick.run; }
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
    // 摇杆：手指按下处为圆心。转场中就按住的手指也先记下，等操作权回来再接管
    const st = (this._st = { id: null, ox: 0, oy: 0, x: 0, y: 0, box: null });
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; this.setLayout(this.layout, this.labels); } }, { passive: true });
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      if (e.isPrimary && st.id !== null) this._drop(); // 上一根手指的抬起事件丢了
      if (st.id !== null || e.target.closest?.('button,input,textarea,.modal-wrap,.no-game')) return;
      const g = this.game.getBoundingClientRect(), x = e.clientX - g.left, y = e.clientY - g.top;
      if (x > g.width * ZONE.w || y < g.height * ZONE.top) return;
      if (e.target === this.zone) try { this.zone.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ }
      Object.assign(st, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, box: g });
      Object.assign(this.base.style, { left: x + 'px', top: y - g.height * ZONE.top + 'px', bottom: 'auto' });
      this.base.classList.add('on'); if (this.live) this._aim();
    });
    addEventListener('pointermove', (e) => { if (e.pointerId !== st.id) return; st.x = e.clientX; st.y = e.clientY; if (this.live) this._aim(); });
    for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (e.pointerId === st.id) this._drop(); });
  }
  /** 由手指位置算出方向与是否奔跑 */
  _aim() {
    const st = this._st, s = this.stick, px = st.x - st.ox, py = st.y - st.oy, l = Math.hypot(px, py) / R || 0, ux = l ? px / l / R : 0, uy = l ? py / l / R : 0;
    // 离屏幕边太近、拖不到外圈的方向按剩余空间放宽
    const room = Math.min(ux < 0 ? (st.ox - st.box.left - 14) / -ux : 1e9, uy > 0 ? (st.box.bottom - st.oy - 18) / uy : 1e9), need = clamp(room / R, 1.04, RUN);
    const k = Math.min(1, l), dead = l < 0.12 ? 0 : 1;
    s.active = true; s.x = ux * k * dead; s.y = -uy * k * dead; s.run = l >= need || (s.run && l > need - 0.18);
    this.base.classList.toggle('run', s.run);
    this.knob.style.transform = `translate(${ux * Math.min(l, need) * R}px,${uy * Math.min(l, need) * R}px)`;
  }
  _drop() {
    this._st.id = null; const s = this.stick; s.active = s.run = false; s.x = s.y = 0; this.knob.style.transform = '';
    this.base.classList.remove('on', 'run'); Object.assign(this.base.style, { left: '', top: '', bottom: '' });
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
