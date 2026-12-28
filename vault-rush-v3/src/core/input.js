// 统一输入：键盘 / 鼠标 / 触屏摇杆 + 按钮
import { h, clamp } from './util.js';
import { pointOf, boxOf } from './screen.js';
import { icon } from '../ui/icons.js';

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
const ZONE = { w: 0.46, top: 0.3 }; // 摇杆触区，与 play.css 的 .t-zone 一致
const TEXT = 'textarea,input:not([type=range])';
/** 触屏按键上的图标，按短词取；没列出的用手套 */
const GLYPH = {
  开锁: 'pick', '撬！': 'pick', '切/砸': 'cutter', 上车: 'tab_van', 取宝: 'tab_trophy', 取画: 'fragile', 抱起: 'fragile', 取钩: 'winch', 挂钩: 'winch', 叠金: 'stack', 扛起: 'toss', 扫钞: 'bag',
  推车: 'push', 松手: 'gloves', 架钻机: 'drill', '踹！': 'shoes', 抛: 'arm', 挣脱: 'power', 放下: 'down', 闪光: 'flash', 氮气: 'nitro', 撒钱: 'cash', 漏油: 'oil',
};
const STILL = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const RING = '<svg viewBox="0 0 100 100"><circle class="tk" cx="50" cy="50" r="47"/><circle class="fl" cx="50" cy="50" r="47" pathLength="100"/></svg>';
// 摇杆底盘：四向短箭头 + 细刻度，全部静态，不参与每帧更新
const PAD = `<svg viewBox="-64 -64 128 128">${Array.from({ length: 24 }, (_, i) => (i % 6 ? `<path class="t" d="M0-59v4" transform="rotate(${i * 15})"/>` : `<path class="a" d="M-6-49 0-55 6-49" transform="rotate(${i * 15})"/>`)).join('')}</svg>`;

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
    this._mouse(game); this._buildTouch(root);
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
      (this.zone = h('div.t-zone', { 'data-raw': '' }, (this.base = h('div.t-base', h('i.t-pad', { html: PAD }), (this.dir = h('i.t-dir')), (this.knob = h('div.t-knob')))))),
      (this.btns = h('div.t-btns')));
    this.tb = {};
    for (const n of ['tool', 'throw', 'action']) {
      const el = (this.tb[n] = h('button.t-btn.t-' + n, { 'data-raw': '' }, h('i.t-ring', { html: RING }), h('span.t-ic'), h('b'), h('em.num')));
      el._ring = el.querySelector('.fl'); this.btns.append(el);
    }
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
      const g = boxOf(this.game), { x, y } = pointOf(e);
      if (x > g.width * ZONE.w || y < g.height * ZONE.top) return;
      if (e.target === this.zone) try { this.zone.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ }
      Object.assign(st, { id: e.pointerId, ox: x, oy: y, x, y, box: g });
      Object.assign(this.base.style, { left: x + 'px', top: y - g.height * ZONE.top + 'px', bottom: 'auto' });
      this.base.classList.add('on'); if (this.live) this._aim();
    });
    addEventListener('pointermove', (e) => { if (e.pointerId !== st.id) return; Object.assign(st, pointOf(e)); if (this.live) this._aim(); });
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
    this.dir.style.transform = `rotate(${Math.atan2(uy, ux).toFixed(2)}rad)`; this.dir.style.opacity = dead * k; // 盘沿朝推的方向亮起一段
  }
  _drop() {
    this._st.id = null; const s = this.stick; s.active = s.run = false; s.x = s.y = 0; this.knob.style.transform = ''; this.dir.style.opacity = 0;
    this.base.classList.remove('on', 'run'); Object.assign(this.base.style, { left: '', top: '', bottom: '' });
  }
  /** layout: null | 'heist' | 'escape'；labels: {action, throw, tool}（null 隐藏该按钮） */
  setLayout(layout, labels = {}) {
    this.layout = layout; this.labels = labels;
    this.el.hidden = !(layout && this.touch);
    this.el.dataset.layout = layout || '';
    for (const n in this.tb) { this.setLabel(n, labels[n]); this.setRing(n, null); this.setMood(n, ''); }
    if (!layout) this.releaseAll();
  }
  /** 按键文字：短词自动配图标；"漏油\n×3" 里换行后的部分显示成角标 */
  setLabel(n, text) {
    const el = this.tb[n];
    if (el._t === text) return;
    el._t = text; el.classList.toggle('off', !text); if (!text) { this.setRing(n, null); return; }
    const [w, badge = ''] = text.split('\n'), g = GLYPH[w] || 'gloves';
    if (el._g !== g) { el._g = g; const i = icon(g === 'down' ? 'up' : g, g === 'down' ? 'flip' : ''); el.children[1].replaceChildren(i); if (!STILL) i.animate([{ scale: 0.4, opacity: 0 }, { scale: 1.15, offset: 0.6 }, { scale: 1 }], 200); }
    el.children[2].textContent = w; el.children[3].textContent = badge;
  }
  /** 画在按键外沿的进度环（手指挡不住）：v 0~1，null 隐藏。tone: '' 蓄力 | 'cd' 冷却 | 'lock' 到位 | 'fuel' 余量 */
  setRing(n, v, tone = '') {
    const el = this.tb[n], q = v == null ? -1 : Math.round(clamp(v, 0, 1) * 100);
    if (el._q !== q) { if ((el._q < 0) !== (q < 0) || el._q === undefined) el.classList.toggle('ringed', q >= 0); el._q = q; if (q >= 0) { el._ring.style.strokeDashoffset = 100 - q; el._ring.style.opacity = q > 0 ? 1 : 0; } }
    if (el._tone !== tone) el.dataset.ring = el._tone = tone;
  }
  /** 按键的状态感：'idle' 眼下没事可做（变淡）| '' 平常 | 'hot' 正该按（发亮） */
  setMood(n, m) { const el = this.tb[n]; if (el._m !== m) el.dataset.m = el._m = m; }
}
