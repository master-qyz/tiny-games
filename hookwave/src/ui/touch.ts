// 触屏：一层透明板收全部指针事件，按几何归属分派（不靠各按钮自己的事件），所以多指、滑入、抬起都可靠。
// 输出 TouchState：lean reel give amt bait throttle steer 为持续量；strike skill act 为「置位即留」，由消费者读后清零
// （game/input：if (t.strike) { …; t.strike = false; }）。strikeAt 为 performance.now()/1000。
import type { FightState } from '../sim/fight/api';
import type { TouchState, UiSettings } from './api';
import { clamp, hypot2 } from '../core/math';
import { t } from '../i18n';
import { cls, h, replay, sty, svg, txt } from './dom';
import { icon, keycap, type Act } from './icons';
import { KEYS, keyName, type KeyId } from './keymap';
import type { View } from './theme';
import { KNOB, STICK, STRIKE, THROTTLE, THUMB, WHEEL, ghostAt, ghostKeys, type GhostCtl, type GhostKey, type GhostPath } from './touch-art';
import './touch.css';
export type { GhostCtl, GhostPath };

interface Disc { x: number; y: number; r: number }
/** 一场搏鱼所需的全部位置（css 像素）。HUD 与触控共用，保证画在哪就按在哪 */
export interface Layout {
  touch: boolean; k: number; stick: Disc; wheel: { x: number; y: number; w: number; h: number }; strike: Disc; skills: Disc[]; bait: Disc; act: Disc; throttle: { x: number; y: number; w: number; h: number };
  /** Hype 的弧。触屏：绕着轮柄外缘的路径；键鼠与手柄：右下角一只小表，dial 为它的圆 */
  hype: string; dial: Disc | null;
  /** 弦：张力刻度的两端与静止高度；tx 为 Line 数值的左端，hx 为预测与连击的右端 */
  str: { x0: number; x1: number; y: number; tx: number; hx: number };
  /** 字幕与教学条的安身处：弦的上方、两侧控件之间，y 为下缘 */
  cap: { x0: number; x1: number; y: number };
  /** 提示盘中心允许出现的范围，已给盘下的动作词留好地方 */
  safe: { l: number; t: number; r: number; b: number };
}
const RAD = Math.PI / 180;
export function layout(v: View, touch: boolean, lefty: boolean): Layout {
  const { w, h: H, safe: s } = v, flip = (x: number) => (lefty ? w - x : x), none = { x: -999, y: -999, r: 0 }, bar = { x: -999, y: -999, w: 0, h: 0 };
  if (!touch) { // 键鼠与手柄：技能绕着右下角的 Hype 表排成一段弧，和触屏上绕着轮柄是同一个样子
    const k = v.k, half = Math.min(310 * k, w * 0.27), y = H - s.b - 82 * k, d = { x: w - s.r - 74 * k, y: H - s.b - 72 * k, r: 40 * k }, at = (a: number, r = 27): Disc => ({ x: d.x + 150 * k * Math.cos(a * RAD), y: d.y - 150 * k * Math.sin(a * RAD), r: r * k });
    const X1 = Math.min(w / 2 + half, d.x - 200 * k), a0 = (120 * RAD), a1 = 60 * RAD, p = (a: number) => `${(d.x + d.r * Math.cos(a)).toFixed(1)} ${(d.y + d.r * Math.sin(a)).toFixed(1)}`;
    return { touch, k, stick: none, wheel: bar, strike: none, throttle: bar, act: none, skills: [at(188), at(161), at(134), at(107), at(78, 33)], bait: { x: w / 2, y: H - s.b - 48 * k, r: 30 * k }, dial: d, hype: `M${p(a0)}A${d.r} ${d.r} 0 1 1 ${p(a1)}`,
      str: { x0: X1 - half * 2, x1: X1, y, tx: X1 - half * 2, hx: X1 }, cap: { x0: 230 * k, x1: w - 260 * k, y: y - 86 * k }, safe: { l: 190 * k, r: w - 210 * k, t: 104 * k, b: y - 168 * k } };
  }
  const W = w - s.r, B = H - s.b, k = clamp((B - s.t - 10) / 350, 0.82, 1) * Math.min(v.k, clamp(w / 900, 0.9, 1.35)), cx = W - 92 * k, cy = B - 116 * k, at = (a: number, r = 32): Disc => ({ x: flip(cx + 210 * k * Math.cos(a * RAD)), y: cy - 210 * k * Math.sin(a * RAD), r: r * k });
  const x0 = s.l + 186 * k, hiX = W - 372 * k, high = hiX - x0 >= 470 * k, x1 = high ? hiX : W - 286 * k, y = high ? B - 138 * k : B - 46 * k, m = (a: number, b: number): [number, number] => (lefty ? [w - b, w - a] : [a, b]), [sx0, sx1] = m(x0, x1), [c0, c1] = m(high ? s.l + 336 * k : x0 - 6 * k, W - 392 * k);
  const o = 78 * k, q = (dx: number, dy: number) => `${flip(cx + dx * k).toFixed(1)} ${(cy + dy * k).toFixed(1)}`, sw = lefty ? 0 : 1; // 从顿键上方起，贴着胶囊绕到右下
  const hype = `M${q(-78, 0)}L${q(-78, -34)}A${o} ${o} 0 0 ${sw} ${q(78, -34)}L${q(78, 34)}A${o} ${o} 0 0 ${sw} ${q(40, 101)}`, up = high ? 192 : 178;
  return { touch, k, stick: { x: flip(s.l + 110 * k), y: B - 106 * k, r: 62 * k }, wheel: { x: flip(cx), y: cy, w: 132 * k, h: 200 * k }, strike: { x: flip(W - 216 * k), y: B - 74 * k, r: 52 * k },
    skills: [at(180), at(159), at(138), at(117), /* 绝技坐在 Hype 弧顶上：手机上右上角要留给暂停键 */ { x: flip(cx), y: cy - 161 * k, r: 38 * k }], bait: { x: flip(s.l + (high ? 252 : 206) * k), y: B - (high ? 266 : 190) * k, r: 38 * k }, act: { x: flip(W - 168 * k), y: B - 80 * k, r: 58 * k }, throttle: { x: flip(W - 54 * k), y: B - 138 * k, w: 76 * k, h: 236 * k }, hype, dial: null,
    str: { x0: sx0, x1: sx1, y, /* 摇杆亮起来时外缘有一枚箭头，数值与预测都要躲开它 */ tx: lefty ? (high ? sx0 : w - hiX + 8 * k) : sx0 + 20 * k, hx: lefty ? sx1 - (high ? 44 : 20) * k : high ? sx1 : hiX - 8 * k }, cap: { x0: c0, x1: c1, y: y - (high ? 62 : 78) * k /* 窄屏上字幕底下就是弦韧的大数字，要整个让过去 */ }, safe: lefty ? { l: w - hiX + 60 * k, r: w - s.l - 130 * k, t: 70 * k, b: y - up * k } : { l: s.l + 130 * k, r: hiX - 60 * k, t: 70 * k, b: y - up * k } };
}
/** 提示盘这一刻要玩家动哪个控件；盘与控件同一帧亮。角度为屏幕系弧度（右 0、下 π/2） */
export interface Cue { act: Act; also?: Act; ang: number; /** 收缩环：1 远 0 贴上；-1 没有 */ close: number; /** 就是现在 */ now: boolean; /** 正做对 */ ok: boolean; spin: 1 | -1 }
/** 教到才出现的控件。FightHud 与触屏共用一份名单 */
export type HudPart = 'stick' | 'reel' | 'give' | 'strike' | 'skills' | 'hype' | 'guard' | 'next' | 'line' | 'riff';

type Role = 'stick' | 'wheel' | 'strike' | 'skill' | 'bait' | 'throttle' | 'act' | 'blank';
interface Ptr { role: Role; x: number; y: number; ox: number; oy: number; inStrike: boolean; skill: number }
export type TouchMode = 'none' | 'fight' | 'sail' | 'cast';
export class Touch {
  readonly state: TouchState = { lean: [0, 0], reel: false, give: false, amt: 1, strike: false, strikeAt: 0, skill: 0, bait: false, throttle: 0, steer: 0, act: null, held: false, haul: false, look: [0, 0], pinch: 0 };
  readonly el = h('div.touch'); isTouch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; onKind: ((touch: boolean) => void) | null = null;
  /** 可用性由 HUD 写入：灰着的键不响应 */
  baitOn = false; actLabel: string | null = null; actId: string | null = null; /** 抛竿时亮出摇杆：左右转向、上下调深浅 */ set aiming(v: boolean) { cls(this.el, 'aiming', v); }
  private ptr = new Map<number, Ptr>(); private L!: Layout; private mode: TouchMode = 'none'; private set: UiSettings; private roll = 0;
  private stick = h('div.t-stick', null, svg(STICK), svg(KNOB)); private wheel = h('div.t-wheel', null, svg(WHEEL), h('b.gv.tt', null, t('GIVE|~action')), h('b.rl.tt', null, t('REEL|~action'))); private strike = h('div.t-strike', null, svg(STRIKE), h('b.tt', null, t('STRIKE|~action')));
  private bait = h('div.t-bait', null, h('i'), icon('live'), h('b.tt', null, t('Go Live'))); private thr = h('div.t-thr', null, svg(THROTTLE), h('b', null, h('i'))); private act = h('div.t-act', null, h('b.tt'), h('small.tt')); private thumb = h('div.t-ghost', null, h('i.rp'), svg(THUMB), h('span.kc'));
  constructor(s: UiSettings) {
    this.set = s; /* 德文俄文的动作词更长：字号按字数收 */ for (const b of [...this.wheel.querySelectorAll('b'), ...this.strike.querySelectorAll('b')]) b.style.setProperty('--n', String([...b.textContent!].length)); this.el.append(this.stick, this.wheel, this.strike, this.bait, this.thr, this.act, this.thumb); const e = this.el, opt = { passive: false } as const;
    e.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse') return; ev.preventDefault(); try { e.setPointerCapture(ev.pointerId); } catch { /* 指针已失效 */ } this.fix(); this.down(ev.pointerId, ...this.at(ev)); }, opt);
    e.addEventListener('pointermove', (ev) => { if (!this.ptr.has(ev.pointerId)) return; const l = ev.getCoalescedEvents?.() ?? []; for (const c of l.length ? l : [ev]) this.move(ev.pointerId, ...this.at(c)); }, opt);
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) e.addEventListener(k, (ev) => this.up(ev.pointerId));
    for (const k of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'dblclick', 'selectstart']) e.addEventListener(k, (ev: Event) => ev.preventDefault(), opt);
    // 最近一次输入是手指还是鼠标决定显示哪套控件；触屏合成的鼠标事件不算
    addEventListener('pointerdown', (ev: PointerEvent) => this.kind(ev.pointerType === 'touch' || ev.pointerType === 'pen'), true); addEventListener('keydown', () => this.kind(false), true);
    addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
  }
  // 外层在 iPad 误放大时会给整个舞台套反向缩放，客户区坐标与版面坐标就不再是一比一，每次落指重新量一遍
  private box = { x: 0, y: 0, q: 1, w: 1, h: 1 }; private fix() { const e = this.el, r = e.getBoundingClientRect(), w = e.offsetWidth || innerWidth; this.box = { x: r.left, y: r.top, q: r.width ? w / r.width : 1, w, h: e.offsetHeight || innerHeight }; }
  private at(e: { clientX: number; clientY: number }): [number, number] { const b = this.box; return [(e.clientX - b.x) * b.q, (e.clientY - b.y) * b.q]; }
  private kind(t: boolean) { if (t === this.isTouch) return; this.isTouch = t; this.release(); this.onKind?.(t); }
  settings(s: UiSettings) { this.set = s; }
  setMode(m: TouchMode) { if (m === this.mode) return; const thr = this.state.throttle; this.release(); this.mode = m; if (m === 'sail') this.state.throttle = thr; for (const x of ['none', 'fight', 'sail', 'cast']) cls(this.el, 'm-' + x, x === m); }
  place(L: Layout) {
    this.L = L; const put = (e: HTMLElement, x: number, y: number, w: number, ht = w) => { Object.assign(e.style, { left: `${x - w / 2}px`, top: `${y - ht / 2}px`, width: `${w}px`, height: `${ht}px` }); e.style.setProperty('--k', String(L.k)); };
    put(this.stick, L.stick.x, L.stick.y, L.stick.r * 2); put(this.wheel, L.wheel.x, L.wheel.y, L.wheel.w, L.wheel.h); put(this.strike, L.strike.x, L.strike.y, L.strike.r * 2); put(this.bait, L.bait.x, L.bait.y, L.bait.r * 2); put(this.thr, L.throttle.x, L.throttle.y, L.throttle.w, L.throttle.h); put(this.act, L.act.x, L.act.y, L.act.r * 2);
  }
  release() { this.ptr.clear(); const s = this.state; s.lean[0] = s.lean[1] = 0; s.reel = s.give = s.bait = s.held = false; s.steer = 0; s.strike = false; s.skill = 0; s.haul = false; s.look = [0, 0]; s.pinch = 0; this.paint(); }
  private hit(x: number, y: number, d: Disc, pad = 0) { return hypot2(x - d.x, y - d.y) <= d.r + pad; }
  private down(id: number, x: number, y: number) {
    const L = this.L, m = this.mode, p: Ptr = { role: 'blank', x, y, ox: x, oy: y, inStrike: false, skill: 0 }; if (m === 'none') return; const left = this.set.lefty ? x > this.box.w * 0.6 : x < this.box.w * 0.4, has = (r: Role) => [...this.ptr.values()].some((q) => q.role === r);
    if (m === 'fight') {
      const w = L.wheel, si = this.has('skills') ? L.skills.findIndex((d) => this.hit(x, y, d, 5 * L.k)) : -1;
      if (this.baitOn && this.hit(x, y, L.bait, 10 * L.k)) { p.role = 'bait'; this.state.bait = true; }
      else if (si >= 0) { p.role = 'skill'; this.cast(p, si + 1); }
      else if (this.has('strike') && this.hit(x, y, L.strike, 6 * L.k)) { p.role = 'strike'; this.hitStrike(p); }
      else if (Math.abs(x - w.x) < w.w / 2 + 14 * L.k && Math.abs(y - w.y) < w.h / 2 + 14 * L.k && !has('wheel') && (this.has('reel') || this.has('give'))) p.role = 'wheel';
    } else if (m === 'sail') { const t = L.throttle; if (Math.abs(x - t.x) < t.w / 2 + 12 && Math.abs(y - t.y) < t.h / 2 + 14) p.role = 'throttle', this.state.haul = true; else if (this.actId && this.hit(x, y, L.act, 8)) { p.role = 'act'; this.state.act = this.actId; this.tap?.(this.actId); } }
    else if (m === 'cast') { if (this.actId && this.hit(x, y, L.act, 14)) { p.role = 'act'; this.state.reel = true; } }
    // 摇杆是浮动的：左侧空白处按哪里就以哪里为心，但贴边时往里收，免得推不满
    if (p.role === 'blank' && left && y > this.box.h * 0.3 && !has('stick') && (m !== 'fight' || this.has('stick'))) { p.role = 'stick'; const r = L.stick.r, v = this.box.w; p.ox = clamp(x, r * 0.9, v - r * 0.9); p.oy = clamp(y, r, this.box.h - r * 0.8); }
    this.ptr.set(id, p); this.move(id, x, y);
  }
  /** 提示键被点时的回调（航行交互） */
  tap: ((id: string) => void) | null = null;
  private hitStrike(p: Ptr) { p.inStrike = true; const s = this.state; s.strike = true; s.strikeAt = performance.now() / 1000; s.held = true; replay(this.strike, 'hit'); this.buzz(12); }
  private cast(p: Ptr, n: number) { p.skill = n; this.state.skill = n as 1; this.onSkill?.(n); this.buzz(8); }
  onSkill: ((slot: number) => void) | null = null;
  buzz(ms: number | number[]) { if (this.set.haptic && this.isTouch && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate?.(ms); } catch { /* 不支持就算了 */ } }
  private move(id: number, x: number, y: number) {
    const p = this.ptr.get(id); if (!p) return; const L = this.L, s = this.state, was = [p.x, p.y] as const; p.x = x; p.y = y;
    if (p.role === 'stick') {
      const dx = (x - p.ox) / L.stick.r, dy = (y - p.oy) / L.stick.r, m = hypot2(dx, dy), q = m < 0.12 ? 0 : Math.min(1, (m - 0.12) / 0.8) / m;
      if (this.mode === 'fight') { s.lean[0] = dx * q; s.lean[1] = -dy * q; } else { s.steer = clamp(dx * q * 1.05, -1, 1); s.lean[0] = dx * q; s.lean[1] = -dy * q; }
    } else if (p.role === 'throttle') { const t = L.throttle, f = clamp(1 - (y - (t.y - t.h / 2 + 18 * L.k)) / (t.h - 36 * L.k)), v = f < 0.24 ? -0.35 * (1 - f / 0.24) : (f - 0.24) / 0.76; s.throttle = Math.abs(v) < 0.06 ? 0 : v; }
    else if (this.mode === 'sail' && p.role === 'blank') { // 空白处：一指转镜头，两指拉远近
      const o = [...this.ptr.values()].find((q) => q !== p && q.role === 'blank'); if (!o) s.look = [(s.look?.[0] ?? 0) + x - was[0], (s.look?.[1] ?? 0) + y - was[1]]; else { const a = hypot2(was[0] - o.x, was[1] - o.y), b = hypot2(x - o.x, y - o.y); if (a > 20 && b > 20) s.pinch = (s.pinch ?? 0) + Math.log(a / b) / 0.09; }
    } else if (this.mode === 'fight') {
      const inS = this.has('strike') && this.hit(x, y, L.strike, p.inStrike ? 12 * L.k : -3 * L.k);
      if (!inS && p.inStrike) { p.inStrike = false; s.held = false; } else if (inS && !p.inStrike && (p.role === 'wheel' || p.role === 'strike' || p.role === 'blank')) this.hitStrike(p);
      if (p.role === 'blank' && this.has('skills')) { const i = L.skills.findIndex((d) => this.hit(x, y, d, -6 * L.k)); if (i >= 0) { p.role = 'skill'; this.cast(p, i + 1); } }
    }
    this.sync();
  }
  private up(id: number) { const p = this.ptr.get(id); if (!p) return; this.ptr.delete(id); const s = this.state; if (p.role === 'stick') { s.lean[0] = s.lean[1] = 0; s.steer = 0; } if (p.role === 'bait') s.bait = false; if (p.role === 'throttle') s.haul = false; if (p.role === 'act') s.reel = false; if (p.inStrike) s.held = false; this.sync(); }
  /** 轮柄：离中线越远力度越大（0.35→1），拇指不抬就能滑换收放；滑到「顿」上时先停手 */
  private sync() {
    const s = this.state; if (this.mode === 'fight') { s.reel = s.give = false; for (const p of this.ptr.values()) if (p.role === 'wheel' && !p.inStrike) { const w = this.L.wheel, d = (p.y - w.y) / (w.h / 2), a = Math.abs(d); if (a > 0.05) { s.reel = d > 0 && this.has('reel'); s.give = d < 0 && this.has('give'); s.amt = 0.35 + 0.65 * clamp((a - 0.08) / 0.77); } } } this.paint();
  }
  private paint() {
    if (!this.L) return; const s = this.state, st = [...this.ptr.values()].find((p) => p.role === 'stick'), L = this.L, k = this.stick.lastElementChild as SVGElement, G = this.gv; cls(this.stick, 'on', !!st || G?.c === 'stick');
    if (st) { const dx = st.x - st.ox, dy = st.y - st.oy, m = hypot2(dx, dy), f = m > L.stick.r ? L.stick.r / m : 1; sty(this.stick, 'translate', `${st.ox - L.stick.x}px ${st.oy - L.stick.y}px`); sty(k, 'translate', `${dx * f}px ${dy * f}px`); } else { sty(this.stick, 'translate', '0px 0px'); sty(k, 'translate', G?.c === 'stick' ? `${G.x * L.stick.r}px ${-G.y * L.stick.r}px` : '0px 0px'); }
    const gh = G && (G.c === 'reel' || G.c === 'give') && G.d ? (G.y > 0 ? -0.9 : 0.9) : 0, v = s.reel ? s.amt : s.give ? -s.amt : gh; cls(this.wheel, 'reel', v > 0); cls(this.wheel, 'give', v < 0); sty(this.wheel, '--v', Math.abs(v).toFixed(2)); cls(this.strike, 'down', !!s.held || (G?.c === 'strike' && G.d)); cls(this.bait, 'down', s.bait);
    const f = s.throttle < 0 ? 0.24 * (1 + s.throttle / 0.35) : 0.24 + s.throttle * 0.76; sty(this.thr, '--f', f.toFixed(3));
  }
  /** 与提示盘同一帧亮起对应的控件；null 为没有提示 */
  cue(c: Cue | null) {
    const a = c?.act, off = a === 'off', lean = !!c && (a === 'lean' || c.also === 'lean'), hit = a === 'strike' || c?.also === 'strike'; cls(this.el, 'off', off); cls(this.stick, 'cue', lean); cls(this.stick, 'spin', a === 'ring'); if (lean) sty(this.stick, '--a', `${((c!.ang * 180) / Math.PI).toFixed(1)}deg`); if (a === 'ring') sty(this.stick, '--sp', String(c!.spin));
    cls(this.stick, 'ok', !!c?.ok); cls(this.wheel, 'ok', !!c?.ok); cls(this.wheel, 'cue-r', a === 'reel' || c?.also === 'reel'); cls(this.wheel, 'cue-g', a === 'give' || c?.also === 'give'); cls(this.strike, 'cue', hit); cls(this.strike, 'now', hit && !!c?.now); sty(this.strike, '--c', hit && c!.close >= 0 ? (1 + c!.close * 0.42).toFixed(3) : '0');
  }
  /** 还没教到的控件不出现；传 null 全部恢复。藏起来的键也不响应 */
  parts(only: readonly HudPart[] | null) { this.only = only; for (const p of ['stick', 'reel', 'give', 'strike', 'skills'] as const) cls(this.el, 'no-' + p, !!only && !only.includes(p)); }
  private only: readonly HudPart[] | null = null; private has(p: HudPart) { return !this.only || this.only.includes(p); }
  // ───── 幽灵拇指：在真控件上演一遍。只动画面，不产生输入 ─────
  private gk: { c: GhostCtl; k: GhostKey[]; t: number; loop: boolean; end: () => void } | null = null; private gv: { c: GhostCtl; x: number; y: number; d: boolean } | null = null; /** 没有触屏控件时，键帽演示放在这里（HUD 写入提示盘下方） */ anchor: { x: number; y: number } | null = null;
  /** ghost('stick', 'left')、ghost('reel', 'swap')、ghost('strike', 'tap', { loop: false })。返回收走它的函数；不循环时演完自己走，done 会被调用 */
  ghost(control: GhostCtl | null, path: GhostPath = 'tap', o: { loop?: boolean; done?: () => void; /** 键鼠上改显这些键，空格隔开 */ keys?: string } = {}): () => void {
    const stop = () => { if (this.gk !== g) return; this.gk = null; this.gv = null; cls(this.thumb, 'on', false); if (this.L) this.paint(); }; const g = control && { c: control, k: ghostKeys(path), t: 0, loop: o.loop ?? true, end: () => { stop(); o.done?.(); } }; this.gk = g; this.gv = null; if (!g) { cls(this.thumb, 'on', false); if (this.L) this.paint(); return () => {}; }
    const key = (o.keys ?? GHOST_KEY[typeof path === 'string' && control === 'stick' ? path : control] ?? 'strike').split(' '); this.thumb.lastElementChild!.replaceChildren(...key.map((k) => keycap(k in KEYS ? keyName(k as KeyId) : k))); return stop;
  }
  get ghosting() { return !!this.gk; }
  private spot(c: GhostCtl): { x: number; y: number; w: number; h: number } {
    const L = this.L, d = (q: Disc) => ({ x: q.x, y: q.y, w: q.r, h: q.r }); switch (c) { case 'stick': return d(L.stick); case 'reel': case 'give': return { x: L.wheel.x, y: L.wheel.y, w: L.wheel.w / 2, h: L.wheel.h / 2 }; case 'strike': return d(L.strike); case 'bait': return d(L.bait); case 'act': return d(L.act); case 'throttle': return { x: L.throttle.x, y: L.throttle.y, w: L.throttle.w / 2, h: L.throttle.h / 2 }; default: return d(L.skills[+c[5]! - 1] ?? L.skills[0]!); }
  }
  private ghostTick(dt: number) {
    const g = this.gk; if (!g || !this.L) return; g.t += dt; const end = g.k[g.k.length - 1]![0]; if (g.t > end) { if (!g.loop) { g.end(); return; } g.t %= end; } const p = ghostAt(g.k, g.t), q = this.spot(g.c), key = q.x < -900 || !this.isTouch, half = g.c === 'reel' || g.c === 'give', y = half && !p.y ? (g.c === 'reel' ? -0.55 : 0.55) : p.y;
    cls(this.thumb, 'on', true); cls(this.thumb, 'key', key); cls(this.thumb, 'dn', p.down); sty(this.thumb, 'opacity', p.a.toFixed(2)); const x = key ? (this.anchor?.x ?? innerWidth / 2) : q.x + p.x * q.w, z = key ? (this.anchor?.y ?? innerHeight / 2) : q.y - y * q.h; sty(this.thumb, 'transform', `translate(${x.toFixed(1)}px,${z.toFixed(1)}px)`); this.gv = { c: g.c, x: p.x, y, d: p.down }; this.paint();
  }
  /** 每帧：轮子随收放滚动、留饵进度、交互键文字、幽灵拇指 */
  tick(dt: number, reel?: number, baitHold = 0) {
    this.ghostTick(dt); if (this.mode === 'fight' && reel !== undefined) { this.roll = (this.roll + reel * dt * 22) % 32; sty(this.wheel, '--roll', `${this.roll.toFixed(1)}px`); cls(this.bait, 'on', this.baitOn); sty(this.bait, '--p', clamp(baitHold).toFixed(3)); }
    cls(this.act, 'on', !!this.actId); if (this.actLabel) { const [a, b] = this.actLabel.split('\n'); txt(this.act.firstElementChild!, a!); txt(this.act.lastElementChild!, b ?? ''); }
  }
}
const GHOST_KEY: Record<string, string> = { left: 'left', right: 'right', up: 'up', down: 'down', cw: 'up right down left', ccw: 'up left down right', reel: 'LMB', give: 'RMB', strike: 'strike', skill1: 's1', skill2: 's2', skill3: 's3', skill4: 's4', skill5: 'drop', bait: 'live', act: 'strike' };
/** 「长按代替连点」：按住顿时在拍点上代打。游戏层每帧调用，返回 true 则本帧送出一次 strike。mem 由调用者保存 */
export function autoStrike(s: FightState, held: boolean, mem: { last: number }): boolean {
  if (!held) { mem.last = -9; return false; } const m = s.move, gap = s.t - mem.last; if (gap < 0.4) return false;
  if (s.phase === 'baiting') { if (!s.chain.predators.some((p) => p.gape >= 0.5)) return false; mem.last = s.t; return true; }
  if (m && m.phase === 'act') { const b = m.tech === 'still' ? undefined : m.beats?.find((x) => x.hit === undefined && x.at >= m.t - 0.06); /* 诈死的节拍是「静」的分段，要顿的只有 hitAt 那一下 */ if (b) { if (Math.abs(b.at - m.t) < 0.05) { mem.last = s.t; return true; } return false; } if (m.hitAt !== undefined) { if (Math.abs(m.hitAt - m.t) < 0.05) { mem.last = s.t; return true; } return false; } }
  return false;
}
