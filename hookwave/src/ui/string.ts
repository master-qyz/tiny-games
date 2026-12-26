// 全局母题「弦」：一根活的波形。页签的钩、进度、主按钮、载入、分隔、对话都用这一个组件。
//
//   const s = live({ hook: true });  box.append(s.el);     // 横贯全宽，正在播的歌就是它的波形
//   s.pluck(0.3, 1);                                       // 拨一下：u 为 0~1 的位置，v 为力度
//   s.fill(0.6);                                           // 当进度条：0.6 之前绷紧发亮，之后松着下垂
//   s.hook(0.42);                                          // 钩子沿弦滑到 42% 处（带惯性），弦被它坠下去一点
//   live({ rest: true })                                   // 平时静止、不占帧，拨了或 s.wake(true) 才动（按钮、列表用这种）
//
// 省电：全页共用一个 rAF；看不见的弦不算；画质低时降到 20~30 帧；减弱动态时只画一条不动的波形，拨弦无效。
import { h } from './dom';
import './string.css';

type Bands = readonly [number, number, number, number];
const TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg', clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
/** 平滑过的四频段：起得快、落得慢，直接用原值弦会发抖 */
const E: [number, number, number, number] = [0.2, 0.14, 0.1, 0.16];
/** 按钮、行每次重画都会造新的弦，所以全体只留弱引用，元素没了就跟着回收 */
const awake = new Set<LiveString>(), all = new Set<WeakRef<LiveString>>();
let src: (() => Bands | undefined) | null = null, gap = 1 / 60, calm = false, raf = 0, last = 0, acc = 0, clock = 0;

function advance(dt: number) {
  clock += dt; let b: Bands | undefined; try { b = src?.(); } catch { b = undefined; }
  const quiet = !b || b[0] + b[1] + b[2] + b[3] < 0.02;
  for (let i = 0; i < 4; i++) {
    // 没有曲子时也别死掉：很轻地呼吸
    const v = quiet ? [0.2, 0.13, 0.08, 0.17][i]! * (1 + 0.35 * Math.sin(clock * (0.7 + i * 0.31) + i * 2)) : clamp(b![i]!);
    E[i] = E[i]! + (v - E[i]!) * (1 - Math.exp(-dt * (v > E[i]! ? 26 : 7)));
  }
  for (const s of awake) if (!s.step(dt)) awake.delete(s);
}
function loop(ms: number) {
  raf = 0; const dt = Math.min(0.1, (ms - last) / 1000); last = ms; acc += dt;
  if (acc >= gap - 0.003) { advance(acc); acc = 0; }
  if (awake.size) raf = requestAnimationFrame(loop);
}
const kick = () => { if (!raf && awake.size) { last = performance.now(); raf = requestAnimationFrame(loop); } };
const seen = new WeakMap<Element, LiveString>();
const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((l) => { for (const e of l) seen.get(e.target)?.show(e.isIntersecting); }, { rootMargin: '40px' }) : null;
const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((l) => { for (const e of l) seen.get(e.target)?.size(e.contentRect.width, e.contentRect.height); }) : null;

/** 全局开关，由 index.ts 接到音频与设置上 */
export const strings = {
  source(f: () => Bands | undefined) { src = f; },
  fps(n: number) { gap = 1 / n; },
  calm(v: boolean) { if (calm === v) return; calm = v; for (const r of all) { const s = r.deref(); if (s) s.show(s.visible); else all.delete(r); } },
  /** 无头截图用：不等 rAF，直接推进 */ step(dt: number) { advance(dt); },
  /** 此刻的四频段（平滑过），给别的跟拍小件用 */ get bands(): Bands { return E; },
};

export interface StringOpt {
  /** 最大振幅占盒高的比例，缺省 .42 */ amp?: number;
  /** 中线在盒高的哪里，缺省 .5 */ mid?: number;
  /** 两头是否固定。页头那种顶满屏宽的弦传 false */ pin?: boolean;
  /** 平时静止 */ rest?: boolean;
  /** 挂一只钩（页签） */ hook?: boolean;
  /** 当进度条用的初值；给了就分成绷紧、松垂两段 */ fill?: number;
  /** 直接压在 3D 画面上：底下垫一圈墨 */ over?: boolean;
  /** 整体音量，缺省 1；声音条可以拉到 2 */ gain?: number;
  /** 波的疏密，缺省 1 */ wave?: number;
  class?: string;
}
interface Hit { u: number; v: number; t: number }
export class LiveString {
  readonly el: SVGSVGElement; visible = false; gain: number;
  private on: SVGPathElement; private sl: SVGPathElement | null = null; private bed: SVGPathElement | null = null; private hk: SVGGElement | null = null; private knot: SVGCircleElement | null = null;
  private w = 0; private hh = 0; private hits: Hit[] = []; private hot = false; private p = 1; private pTo = 1; private x = 0.5; private xTo = 0.5; private vx = 0; private swing = 0; private vs = 0; private down = 1; private chk = 0; private hid = false;
  constructor(private o: StringOpt = {}) {
    const mk = <K extends keyof SVGElementTagNameMap>(n: K, c: string) => { const e = document.createElementNS(NS, n); e.setAttribute('class', c); this.el.append(e); return e; };
    this.el = document.createElementNS(NS, 'svg'); this.el.setAttribute('class', 'str' + (o.class ? ' ' + o.class : '')); this.el.setAttribute('aria-hidden', 'true'); this.gain = o.gain ?? 1;
    if (o.over) this.bed = mk('path', 'bed'); if (o.fill !== undefined) { this.sl = mk('path', 'sl'); this.p = this.pTo = clamp(o.fill); } this.on = mk('path', 'on'); if (o.fill !== undefined) this.knot = mk('circle', 'knot');
    if (o.hook) { this.hk = mk('g', 'hk'); this.hk.innerHTML = HOOK; }
    seen.set(this.el, this); all.add(new WeakRef(this)); if (all.size % 64 === 0) for (const r of all) if (!r.deref()) all.delete(r); io?.observe(this.el); ro?.observe(this.el);
  }
  /** 沿弦 u（0~1）处拨一下 */
  pluck(u = 0.5, v = 1) { if (calm) return; this.hits.push({ u: clamp(u), v, t: 0 }); if (this.hits.length > 4) this.hits.shift(); this.go(); }
  /** 静止的弦临时醒来（悬停、按住） */
  wake(v: boolean) { this.hot = v; if (v) this.go(); }
  fill(p: number, now = false) { this.pTo = clamp(p); if (now || calm) this.p = this.pTo; this.go(); }
  hook(u: number | null, now = false) { if (u === null) { this.hk?.setAttribute('display', 'none'); this.down = 0; this.go(); return; } this.hk?.removeAttribute('display'); this.down = 1; this.xTo = u; if (now || calm) { this.x = u; this.vx = 0; } this.go(); }
  /** 演完就扔的弦（横幅、片名）可以主动停掉，不调也会随元素回收 */
  free() { io?.unobserve(this.el); ro?.unobserve(this.el); awake.delete(this); }
  size(w: number, hh: number) { if (Math.abs(w - this.w) < 0.5 && Math.abs(hh - this.hh) < 0.5) return; this.w = w; this.hh = hh; this.draw(); }
  show(v: boolean) { this.visible = v; if (v) { this.go(); this.draw(); } else awake.delete(this); }
  private go() { if (calm) { this.draw(); return; } if (this.visible || !io) { awake.add(this); kick(); } }
  /** 返回 false 表示已经静下来，可以不再占帧 */
  step(dt: number): boolean {
    if (!this.el.isConnected) { this.visible = false; return false; } if ((this.chk -= dt) <= 0) { this.chk = 0.4; this.hid = this.el.checkVisibility ? !this.el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : false; } if (this.hid) return true;
    for (const q of this.hits) q.t += dt; this.hits = this.hits.filter((q) => q.t < 1.1);
    this.p += (this.pTo - this.p) * (1 - Math.exp(-9 * dt)); if (Math.abs(this.pTo - this.p) < 0.0008) this.p = this.pTo;
    // 钩子：略欠阻尼的弹簧，横移多快就往后荡多少
    for (let n = Math.max(1, Math.ceil(dt / 0.017)), d = dt / n; n > 0; n--) { this.vx += ((this.xTo - this.x) * 190 - this.vx * 21) * d; this.x += this.vx * d; this.vs += (-this.swing * 120 - this.vs * 7 - this.vx * 150) * d; this.swing += this.vs * d; }
    this.draw();
    return !this.o.rest || this.hot || this.hits.length > 0 || this.p !== this.pTo || Math.abs(this.xTo - this.x) > 0.001 || Math.abs(this.swing) > 0.2;
  }
  private draw() {
    const { w: W, hh: H, o } = this; if (W < 2 || H < 1) return;
    const A = H * (o.amp ?? 0.42), mid = H * (o.mid ?? 0.5), c = Math.max(0.7, W / 520) * (o.wave ?? 1), pin = o.pin ?? true, g = this.gain * (o.rest && !this.hot ? 0 : 1), t = calm ? 0.4 : clock, e = calm ? [0.3, 0.2, 0.1, 0.25] : E, full = this.sl === null, p = full ? 1 : this.p, X = this.x * W;
    const y = (x: number, taut: boolean) => {
      const u = x / W, env = pin ? Math.sin(Math.PI * clamp(u, 0.0001, 0.9999)) ** 0.55 : 1; let v = 0;
      // 底鼓是长波，旋律是中波；军鼓与高频只在一段一段的「包」里出现，走过去就静下来，这样才像声音而不像抖动
      if (g) { const pk = Math.max(0, Math.sin(TAU * (0.55 * c * u - 0.23 * t))) ** 2, q = A * env * (taut && !full ? 0.34 : 1) * (0.95 * e[0]! * Math.sin(TAU * (1.05 * c * u - 0.42 * t)) + 0.6 * e[3]! * Math.sin(TAU * (2.3 * c * u + 0.6 * t) + 1) + pk * (0.75 * e[1]! * Math.sin(TAU * (6.1 * c * u - 1.1 * t) + 2) + 0.4 * e[2]! * Math.sin(TAU * (13 * c * u + 2.2 * t)))); v += A * Math.tanh((g * q) / A); }
      if (!taut) { const q = (u - p) / Math.max(0.001, 1 - p); v += A * 1.05 * Math.min(1, (1 - p) * 2.4) * 4 * q * (1 - q); }
      for (const h of this.hits) { const d = Math.abs(x - h.u * W), k = Math.exp(-5 * h.t); v += A * h.v * (k * Math.cos(TAU * 8 * h.t) * Math.max(0, 1 - d / Math.min(260, W * 0.6)) + 0.65 * Math.exp(-3.4 * h.t) * Math.exp(-(((d - 1050 * h.t) / 44) ** 2)) * Math.sin(h.t * 60 + 1)) * (pin ? Math.min(1, u * 18, (1 - u) * 18) : 1); }
      if (this.hk && this.down) { const d = Math.abs(x - X) / 90; if (d < 1) v += Math.min(7, H * 0.24) * (1 - d) ** 1.6; }
      return mid + v;
    };
    const path = (a: number, b: number, taut: boolean) => {
      const n = Math.max(2, Math.min(150, Math.ceil((b - a) / (calm || W < 260 ? 5 : 9)))); let px = a, py = y(a, taut), d = `M${px.toFixed(1)} ${py.toFixed(1)}`;
      for (let i = 1; i <= n; i++) { const x = a + ((b - a) * i) / n, q = y(x, taut); d += i === n ? `L${x.toFixed(1)} ${q.toFixed(1)}` : `Q${px.toFixed(1)} ${py.toFixed(1)} ${((px + x) / 2).toFixed(1)} ${((py + q) / 2).toFixed(1)}`; px = x; py = q; } return d;
    };
    const k = p * W, a = k > 1 ? path(0, k, true) : ''; this.on.setAttribute('d', a);
    if (this.sl) { const s = W - k > 1 ? path(k, W, false) : ''; this.sl.setAttribute('d', s); this.bed?.setAttribute('d', a + s); const r = this.knot!; r.setAttribute('cx', k.toFixed(1)); r.setAttribute('cy', y(Math.min(k, W - 0.01), true).toFixed(1)); r.setAttribute('r', String(Math.max(3, H * 0.13).toFixed(1))); } else this.bed?.setAttribute('d', a);
    if (this.hk) this.hk.setAttribute('transform', `translate(${X.toFixed(1)} ${(y(X, true) + 1).toFixed(1)}) rotate(${clamp(this.swing, -38, 38).toFixed(1)}) scale(${(1.25 * parseFloat(getRem())).toFixed(3)})`);
  }
}
/** 钩子的原点在弦上：眼环套着弦，钩身垂下去 */
const HOOK = '<path d="M0 3.500V17a6 6 0 0 1-12 0v-3.500l3.400 3.600" vector-effect="non-scaling-stroke"/><circle r="3.200" vector-effect="non-scaling-stroke"/>';
let rem = '1', remAt = 0; const getRem = () => { if (clock - remAt > 0.5 || remAt === 0) { remAt = clock || 0.001; rem = String((parseFloat(document.documentElement.style.fontSize) || 10) / 10); } return rem; };

export const live = (o?: StringOpt) => new LiveString(o);
/** 静止的分隔弦：只画一次，没有监听，可以放很多 */
export function rule(seed = 0): SVGSVGElement {
  const e = document.createElementNS(NS, 'svg'); e.setAttribute('class', 'str still'); e.setAttribute('viewBox', '0 0 600 12'); e.setAttribute('preserveAspectRatio', 'none'); e.setAttribute('aria-hidden', 'true');
  let d = 'M0 6'; for (let x = 12; x <= 600; x += 12) { const v = Math.sin((Math.PI * x) / 600) ** 0.6; d += `L${x} ${(6 + v * (2.6 * Math.sin(x / 31 + seed) + 1.6 * Math.sin(x / 9 + seed * 2))).toFixed(1)}`; } e.innerHTML = `<path class="on" d="${d}" vector-effect="non-scaling-stroke"/>`; return e;
}
/** 载入：弦随真实进度从松到紧。给 set(0~1, 文字)；拿到 1 时自己拨响一声 */
export function loader(label = ''): { el: HTMLElement; string: LiveString; set(p: number, label?: string): void } {
  const s = live({ fill: 0, amp: 0.4 }), tx = h('div.ld-t', null, label), el = h('div.loader', null, h('div.ld-s', null, s.el), tx); let done = false;
  return { el, string: s, set(p, l) { s.fill(p); if (l !== undefined) tx.textContent = l; if (p >= 1 && !done) { done = true; s.pluck(0.5, 1.4); } } };
}
