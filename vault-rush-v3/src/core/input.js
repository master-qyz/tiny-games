// 统一输入：键盘 / 鼠标 / 触屏摇杆 + 按钮 / 手柄，进到游戏里都是同一组键（动作、抛、三件道具、闪光弹）加方向、跑、推镜头。
// 眼下用的是哪种设备看 device，换设备时提示、按钮、焦点环一起跟着换
import { h, clamp, damp } from './util.js';
import { pointOf, boxOf } from './screen.js';
import { Pad, STD } from './pad.js';
import { prefs } from './prefs.js';
import { setDevice, touchIcon } from './keys.js';
import { focus } from './focus.js';
import { haptics } from './haptics.js';
import { L } from '../i18n.js';
import { LOOK, PAD } from '../data/tune/input.js';
import { TOSS } from '../data/tune/toss.js';
import { icon } from '../ui/icons.js';
export { KEYCAP, MOUSECAP } from './keys.js';

const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  KeyE: 'action', KeyJ: 'action', Enter: 'action', Space: 'throw', KeyK: 'throw', KeyQ: 'tool', KeyR: 'tool2', KeyC: 'tool3', KeyL: 'tool', KeyG: 'flash', Escape: 'pause', KeyP: 'pause',
};
const NAMES = ['up', 'down', 'left', 'right', 'run', 'action', 'throw', 'tool', 'tool2', 'tool3', 'flash', 'pause'];
const HOLD = new Set(['up', 'down', 'left', 'right', 'run']); // 按住型：暂停 / 转场结束后按物理状态重新套用

const R = 56;            // 摇杆半径：推到这里就是全速走
const RUN = 1.35;        // 拖出这么多倍半径（外圈）才算奔跑
const ZONE = { w: 0.46, top: 0.3 }; // 摇杆触区，与 play.css 的 .t-zone 一致
const TEXT = 'textarea,input:not([type=range])';
/** 调用处没给图标 id 时的老办法：按中文短词猜。新代码一律 setLabel(键, 字, 图标id)，英文在这里查不到 */
const GLYPH = {
  开锁: 'pick', '撬！': 'pick', '切/砸': 'cutter', 上车: 'tab_van', 取宝: 'tab_trophy', 取画: 'fragile', 抱起: 'fragile', 取钩: 'winch', 挂钩: 'winch', 叠金: 'stack', 扛起: 'toss', 扫钞: 'bag',
  推车: 'push', 松手: 'gloves', 架钻机: 'drill', '踹！': 'shoes', 抛: 'arm', 挣脱: 'power', 放下: 'down', 闪光: 'flash', 氮气: 'nitro', 撒钱: 'cash',
};
const STILL = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const RING = '<svg viewBox="0 0 100 100"><circle class="tk" cx="50" cy="50" r="47"/><circle class="fl" cx="50" cy="50" r="47" pathLength="100"/></svg>';
// 摇杆底盘：四向短箭头 + 细刻度，全部静态，不参与每帧更新
const DISH = `<svg viewBox="-64 -64 128 128">${Array.from({ length: 24 }, (_, i) => (i % 6 ? `<path class="t" d="M0-59v4" transform="rotate(${i * 15})"/>` : `<path class="a" d="M-6-49 0-55 6-49" transform="rotate(${i * 15})"/>`)).join('')}</svg>`;

export class Input {
  constructor(root) {
    this.b = {};
    for (const n of NAMES) this.b[n] = { down: false, pressed: false, released: false, held: 0, _p: false, _r: false, _src: new Set() };
    this.move = { x: 0, y: 0 };
    this.run = false;
    this.enabled = true;
    this.look = { x: 0, y: 0 };  // 推镜头 −1~1，已经抹平；触屏恒为 0，菜单开着归 0
    this.holding = null;         // 场景每帧写：眼下的动作是不是长按型（写目标本身更好，换了目标会自动松开）。配合设置里的“按住改成按一下”
    this.watch = new Set();      // 换设备时叫一遍：(设备) => {}
    this.device = globalThis.desktop?.deck ? 'pad' : matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'kbm';
    this.gone = false;           // 正用着的手柄刚拔掉：暂停页顶上要写一句
    this.pad = new Pad({
      ongone: () => {
        if (this.device !== 'pad') return;
        this.use('kbm'); this._ls = false;
        if (this.blocked()) focus.host.ui?.toast(L('手柄断开了', 'Controller disconnected'), 'bad');
        else { this.gone = true; this.b.pause._p = true; }
      },
      onodd: () => focus.host.ui?.toast(L('这只手柄认不出来，用 Steam 的手柄设置打开就行', "This pad isn't recognised. Turn on Steam Input for it."), 'bad', 5200),
    });
    this._ms = { x: 0, y: 0, idle: 99, px: 0, py: 0, at: 0 }; this._hn = 0; this._eat = null; this._padLive = false;
    this.mouse = { x: 0, y: 0 };  // 光标眼下在画面哪儿（-1~1，上为正），一像素都不丢；瞄准用
    this.point = { x: 0, y: 0, k: 0, on: false }; // 抛键往哪指：触屏按住「抛」往外拖、手柄右摇杆。k 拖出去几成
    this.aimBy = 'keys';          // 瞄准听谁的：'mouse' 光标 | 'keys' 键盘（自动挑）| 'touch' | 'pad'
    this.stick = { x: 0, y: 0, active: false, run: false };
    this.bot = null; // 测试用：{move:{x,y}, run, action, throw, tool, tool2, tool3, flash}
    this.blocked = () => false; // 由 main 注入：暂停、转场、有弹窗时为 true，此时按键不进游戏
    this.keys = new Map();      // 物理上正按着的键 code → 动作名，任何时候都记录
    this._live = false;
    const game = (this.game = root.closest?.('#game') || root);
    addEventListener('keydown', (e) => { if (e.code && !e.target.closest?.(TEXT)) this.use('kbm'); }, true);
    addEventListener('keydown', (e) => {
      const n = KEYS[e.code];
      if (!n || n === 'flash' && this.layout !== 'heist' || e.ctrlKey || e.metaKey || (e.code !== 'Escape' && e.target.closest?.(TEXT))) return;
      if (HOLD.has(n) || !e.repeat) this.keys.set(e.code, n);
      if (e.defaultPrevented || (n !== 'pause' && !this.live)) return; // 留给界面：回车 / 空格点按钮、方向键走焦点。刚被焦点吃掉的那一下（比如用 E 点了“继续”）不能再漏进游戏
      e.preventDefault();
      if (!e.repeat || HOLD.has(n)) this._set(n, true, 'k' + e.code);
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Meta') { this.keys.clear(); this.releaseAll(); return; } // macOS 按着 Command 时收不到其他键的抬起
      const n = KEYS[e.code]; if (n) { this.keys.delete(e.code); this._set(n, false, 'k' + e.code); }
    });
    addEventListener('blur', () => { this.keys.clear(); this.releaseAll(); });
    this._mouse(game); this._buildTouch(root);
    document.documentElement.dataset.dev = this.device; setDevice(this.device, globalThis.desktop?.deck ? 'deck' : this.pad.kind); focus.bind({ input: this }); haptics.bind({ input: this });
  }
  get touch() { return this.device === 'touch'; }
  /** 换设备：重画按键、露出或藏起触屏按钮（藏鼠标归样式表） */
  use(dev) {
    if (dev === this.device && (dev !== 'pad' || this._kind === this.pad.kind)) return; this.device = dev; this._kind = this.pad.kind; document.documentElement.dataset.dev = dev;
    if (dev !== 'pad') haptics.stop(); if (dev !== 'touch') this._drop(); this.el.hidden = !(this.layout && this.touch); setDevice(dev, this.pad.kind); for (const f of this.watch) f(dev);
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
  /** 手柄按钮 → 游戏按键。菜单开着时一个都不进游戏，归 focus.js */
  _pad(P) {
    if (!P.on) { if (this._padLive) for (const n of ['action', 'throw', 'tool', 'tool2', 'tool3', 'flash', 'run']) this._set(n, false, 'pad'); this._padLive = false; return; }
    const live = this.live, D = P.now, drive = this.layout === 'escape'; if (live && !this._padLive) this._eat = D.slice(); this._padLive = live;
    const E = this._eat; if (E) for (let i = 0; i < 16; i++) if (!D[i]) E[i] = 0;                     // 关掉菜单的那一下 A 还按着：松开以前不算
    const one = (i) => D[i] && !E?.[i], on = (a, b, c) => live && !!(one(a) || one(b) || one(c));
    this._set('action', on(STD.A), 'pad'); this._set('throw', on(STD.X, STD.RT, STD.B), 'pad'); this._set('tool', on(STD.Y), 'pad'); this._set('tool2', on(STD.RB), 'pad'); // B 也算抛：抱着东西想放下的人本能会按它
    if (this.sheetChord && D[STD.LB] && P.hit(STD.VIEW) && E) E[STD.VIEW] = 1; // 舱单先松左肩也别铺床
    this._set('tool3', on(STD.VIEW), 'pad');
    this._set('flash', this.layout === 'heist' && on(STD.RS), 'pad'); // 老街按右摇杆缩放地图
    if (live && P.hit(STD.LS)) this._ls = !this._ls; if (!P.x && !P.y) this._ls = false;              // 按下左摇杆切换跑，松摇杆自动关
    this._set('run', live && !drive && !!(D[STD.LT] || D[STD.LB] || this._ls || (prefs.fullRun && Math.hypot(P.x, P.y) >= PAD.full)), 'pad');
    if (P.hit(STD.MENU) && !focus.takes('MENU')) this.b.pause._p = true;                            // 只看按下那一瞬：暂停时会 releaseAll，按住当“又按了一次”就马上弹回去了
  }
  /** 按住改成按一下：长按型的动作，按一下 = 一直按着，再按一下 = 松开；目标没了、换了、暂停了都自动松开。抛的蓄力不改，它要靠松手的时机 */
  _tapHold(live) {
    const b = this.b.action, kept = b._src.has('hold'), n = b._src.size - (kept ? 1 : 0), t = prefs.tapHold && live && this.holding;
    if (!t || (kept && t !== this._ht)) { if (kept) this._latch(false); this._hn = t ? n : 0; this._ht = t; return; }
    this._ht = t; if (n && !this._hn) this._latch(!kept); this._hn = n;
  }
  _latch(on) { this._set('action', on, 'hold'); this.tb.action.classList.toggle('kept', on); }
  /** 推镜头：右摇杆直接给；鼠标看离画面中心多远，5 秒没动就慢慢归零（只用键盘的人不会被停在角落的鼠标带歪） */
  _look(dt) {
    const P = this.pad, m = this._ms, s = focus.top(), ok = !this.blocked() && (this.live || !s || s.nodes) && prefs.look > 0; let x = 0, y = 0; m.idle += dt;
    if (ok && this.device === 'pad') { x = P.lx; y = P.ly; }
    else if (ok && this.device === 'kbm' && m.idle < LOOK.idle) { const D = LOOK.dead, f = (v) => Math.sign(v) * clamp((Math.abs(v) - D) / (1 - D), 0, 1) * LOOK.mouse; x = f(m.x); y = f(m.y); }
    this.look.x = damp(this.look.x, x * prefs.look, LOOK.damp, dt); this.look.y = damp(this.look.y, y * prefs.look, LOOK.damp, dt);
    if (Math.abs(this.look.x) + Math.abs(this.look.y) < .002) this.look.x = this.look.y = 0;
  }
  /** 俯视镜头该挪几米，写进 out.x、out.z（往银行里是负 z）。tall 竖屏；free 空手（触屏没有右摇杆，空手时自己往里偏一点） */
  push(out, tall = false, free = false) {
    out.x = this.look.x * LOOK.x * (tall ? LOOK.tall : 1); out.z = -this.look.y * LOOK.z - (this.touch && free ? LOOK.touchIn : 0); return out;
  }
  /** 操作权回到游戏：一直按着的方向键、没离开过的摇杆手指立即重新生效（动作 / 抛 / 道具不补） */
  _resume() { for (const [code, n] of this.keys) if (HOLD.has(n)) this._set(n, true, 'k' + code); if (this._st.id !== null) this._aim(); }

  // ---------- 鼠标：左键 = 动作，右键 = 抛 ----------
  _mouse(game) {
    let was = 0; // 第二个鼠标键按下时浏览器只发 pointermove，所以统一看 buttons 位
    const sync = (e) => {
      if (e.pointerType !== 'mouse') return; const m = this._ms, t = e.timeStamp, g = this.game && boxOf(this.game), p = pointOf(e); if (g?.width) /* 页面还没搭好时鼠标就动了：先不管 */ { this.mouse.x = ((p.x - g.left) / g.width) * 2 - 1; this.mouse.y = 1 - ((p.y - g.top) / g.height) * 2; }
      if (t - m.at > 200) { m.at = t; m.px = e.clientX; m.py = e.clientY; } // 200 毫秒里挪了 8 像素以上才算“在用鼠标”，桌子震一下不算
      if (e.type === 'pointerdown' || Math.abs(e.clientX - m.px) + Math.abs(e.clientY - m.py) >= 8) { this.use('kbm'); this.aimBy = 'mouse'; m.x = (e.clientX / innerWidth) * 2 - 1; m.y = 1 - (e.clientY / innerHeight) * 2; m.idle = 0; }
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
    const was = this.pad.on, P = this.pad.poll(); if (P.active || (!was && P.on)) this.use('pad'); this._pad(P);
    const live = this.live;
    if (live && !this._live) this._resume();
    this._live = live;
    if (this.bot) for (const n of ['action', 'throw', 'tool', 'tool2', 'tool3', 'flash']) this._set(n, !!this.bot[n], 'bot');
    this._tapHold(live);
    for (const n of NAMES) {
      const b = this.b[n];
      b.pressed = b._p; b.released = b._r; b._p = b._r = false;
      b.held = b.down ? b.held + dt : b.released ? b.held : 0;
    }
    let x = this.b.right.down - this.b.left.down, y = this.b.up.down - this.b.down.down;
    let run = this.b.run.down;
    if (this.stick.active) { x = this.stick.x; y = this.stick.y; run = this.stick.run; }
    if (this.device === 'pad' && P.on) {
      const px = P.now[STD.RIGHT] - P.now[STD.LEFT], py = P.now[STD.UP] - P.now[STD.DOWN]; if (px || py) { x = px; y = py; } else if (P.x || P.y) { x = P.x; y = P.y; }
      if (this.layout === 'escape' && P.lt > PAD.trig) y = -P.lt; // 开车：LT 踩多深刹多重
    }
    if (this.bot) { x = this.bot.move?.x || 0; y = this.bot.move?.y || 0; run = !!this.bot.run; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.move.x = this.enabled ? x : 0; this.move.y = this.enabled ? y : 0;
    this.run = this.enabled && run;
    this._aimSrc(); this._look(dt); focus.step(dt);
  }
  /** 瞄准听谁的。动过鼠标就听光标；键盘按了抛、或者鼠标放着不动光在走路，就换回自动挑 */
  _aimSrc() {
    const P = this.pad, q = this.point, b = this.b, t = b.throw;
    if (this.device === 'pad') { this.aimBy = 'pad'; const l = P.on ? Math.hypot(P.lx, P.ly) : 0; q.on = l > TOSS.wheel.pad; if (q.on) { q.x = P.lx / l; q.y = P.ly / l; q.k = Math.min(1, l); } return; }
    if (this.device === 'touch') { this.aimBy = 'touch'; if (q.on && !t.down && !t.released) this._wheel(0, 0); return; } // 松手那一帧还要用到方向，过后才收
    q.on = false; if (this.bot) this.aimBy = 'keys'; if (this.aimBy !== 'mouse') { this.aimBy = 'keys'; return; }
    const idle = this._ms.idle, keyed = t.pressed && !t._src.has('m2'), walk = b.up.down || b.down.down || b.left.down || b.right.down; if ((keyed && idle > TOSS.mouse.key) || (walk && idle > TOSS.mouse.idle)) this.aimBy = 'keys';
  }
  /** 左键正按着（扛着钱袋、手边又没别的可做时，它也管扔） */
  get left() { return this.b.action._src.has('m1'); }
  /** 光标的样子：'' 平常 | 'on' 准星 | 'lock' 准星套住了东西 */
  setAim(m) { if ((this._am || '') === m) return; this._am = m; if (m) document.documentElement.dataset.aim = m; else delete document.documentElement.dataset.aim; }
  /** 触屏「抛」外面那圈轮盘：dx dy 从按下的地方拖出去多少像素。拖回来就又变成自动 */
  _wheel(dx, dy) {
    const q = this.point, l = Math.hypot(dx, dy), W = TOSS.wheel; q.on = l > W.dead; if (q.on) { q.x = dx / l; q.y = -dy / l; q.k = clamp((l - W.dead) / (W.full - W.dead), 0, 1); }
    const el = this.tb.throw; el.classList.toggle('aim', q.on); const k = Math.min(1, l / W.full) * W.full; this.nub.style.transform = q.on ? `translate(${((dx / l) * k).toFixed(1)}px,${((dy / l) * k).toFixed(1)}px)` : ''; if (q.on) this.wheel.style.setProperty('--a', Math.atan2(dy, dx).toFixed(2) + 'rad');
  }
  /** 轮盘亮不亮（正在蓄力瞄准的时候） */
  setWheel(on) { if (this._wh === on) return; this._wh = on; this.tb.throw.classList.toggle('wheel', on); }

  // ---------- 触屏 ----------
  _buildTouch(root) {
    this.el = h('div.touch', { hidden: true },
      (this.zone = h('div.t-zone', { 'data-raw': '' }, (this.base = h('div.t-base', { 'data-t': L('跑', 'Run') }, h('i.t-pad', { html: DISH }), (this.dir = h('i.t-dir')), (this.knob = h('div.t-knob')))))),
      (this.btns = h('div.t-btns')));
    this.tb = {};
    for (const n of ['flash', 'tool3', 'tool2', 'tool', 'throw', 'action']) {
      const el = (this.tb[n] = h('button.t-btn.t-' + n, { 'data-raw': '' }, h('i.t-ring', { html: RING }), h('span.t-ic'), h('b'), h('em.num')));
      el._ring = el.querySelector('.fl'); this.btns.append(el);
    }
    root.append(this.el); this.tb.throw.append((this.wheel = h('i.t-wheel', h('i.t-way'), (this.nub = h('i.t-nub')))));
    for (const n in this.tb) {
      const el = this.tb[n];
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} this._set(n, true, 't'); el.classList.add('on'); if (n === 'throw') { const p = pointOf(e); el._x = p.x; el._y = p.y; el._id = e.pointerId; this._wheel(0, 0); } });
      if (n === 'throw') el.addEventListener('pointermove', (e) => { if (e.pointerId !== el._id || !this.b.throw._src.has('t')) return; const p = pointOf(e); this._wheel(p.x - el._x, p.y - el._y); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => { this._set(n, false, 't'); el.classList.remove('on'); });
    }
    // 摇杆：手指按下处为圆心。转场中就按住的手指也先记下，等操作权回来再接管
    const st = (this._st = { id: null, ox: 0, oy: 0, x: 0, y: 0, box: null });
    addEventListener('touchstart', () => this.use('touch'), { passive: true });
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
  /** layout: null | 'heist' | 'escape'；labels: { action, throw, tool, tool2, tool3, flash }，每项写 [字, 图标id]，null 藏起该按钮 */
  setLayout(layout, labels = {}) {
    this.sheetChord = false; this.layout = layout; this.labels = labels;
    this.el.hidden = !(layout && this.touch);
    this.el.dataset.layout = layout || '';
    for (const n in this.tb) { const l = labels[n]; Array.isArray(l) ? this.setLabel(n, ...l) : this.setLabel(n, l ?? null); this.setRing(n, null); this.setMood(n, ''); }
    if (!layout) {
      // 新场景会先更新一帧才轮到输入采样。清掉上一帧的结果，仍按着的方向键和摇杆留给 _resume。
      this.releaseAll(); this.move.x = this.move.y = 0; this.run = this._live = this._padLive = this._ls = false;
      for (const n of NAMES) { const b = this.b[n]; b.pressed = b.released = b._r = false; b.held = 0; }
      this.holding = this._ht = null; this._hn = 0; this._latch(false); this.setAim(''); this.setWheel(false); this._wheel(0, 0);
    }
  }
  /** 触屏按钮上的字和图标 id。"闪光\n3" 里换行后的部分显示成角标；英文最长 6 个字母，再长自动小一号 */
  setLabel(n, text, ic) {
    const el = this.tb[n]; if (el._t === text && el._i === ic) return;
    el._t = text; el._i = ic; el.classList.toggle('off', !text); if (!text) { this.setRing(n, null); return; }
    const [w, badge = ''] = text.split('\n'), g = ic || GLYPH[w] || 'gloves'; el.classList.toggle('long', w.length > 6); touchIcon(n, g);
    if (el._g !== g) { el._g = g; const i = icon(g); el.children[1].replaceChildren(i); if (!STILL) i.animate([{ scale: 0.4, opacity: 0 }, { scale: 1.15, offset: 0.6 }, { scale: 1 }], 200); }
    const label=el.children[2], count=el.children[3];
    if (label.textContent!==w) { if (label.firstChild) label.firstChild.data=w; else label.textContent=w; }
    if (count.textContent!==badge) { if (count.firstChild && badge) count.firstChild.data=badge; else count.textContent=badge; }
  }
  /** 画在按键外沿的进度环（手指挡不住）：v 0~1，null 隐藏。tone: '' 蓄力 | 'cd' 冷却 | 'lock' 到位 | 'fuel' 余量 */
  setRing(n, v, tone = '') {
    const el = this.tb[n], q = v == null ? -1 : Math.round(clamp(v, 0, 1) * 100);
    if (el._q !== q) { if ((el._q < 0) !== (q < 0) || el._q === undefined) el.classList.toggle('ringed', q >= 0); el._q = q; if (el._spin) el._spin(Math.max(0,q)); else if (q >= 0) { el._ring.style.strokeDashoffset = 100 - q; el._ring.style.opacity = q > 0 ? 1 : 0; } }
    if (el._tone !== tone) el.dataset.ring = el._tone = tone;
  }
  /** 按键的状态感：'idle' 眼下没事可做（变淡）| '' 平常 | 'hot' 正该按（发亮） */
  setMood(n, m) { const el = this.tb[n]; if (el._m !== m) el.dataset.m = el._m = m; }
}
