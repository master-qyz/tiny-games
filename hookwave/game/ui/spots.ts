// 要点、要拖、要拽的：一圈会轻轻一缩一放的白圈，要拖的再画一道箭头指过去，带价钱的底下挂一枚贝壳加数字。
// 只往 spot 里写三样：k 做到几成，p 手指这会儿把东西拖到世界里哪儿，done 刚做成（分镜机看过那一帧就清掉）。
// 手指的落点按人手算：热区半径至少 56 像素；两个挨得近的，归离手指近的那个。
import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp, lerp, smooth } from '../../src/core/math';
import { img } from '../art';
import { el } from '../dom';
import type { Spot } from '../story/types';
import { price } from './icons';

const V = new Vector3(), F = new Vector3();
/** 世界里一点落在屏上哪儿、离镜头多深（负的是在背后） */
export interface Dot { x: number; y: number; z: number }
export const project = (c: PerspectiveCamera, x: number, y: number, z: number, W: number, H: number, o: Dot) => { V.set(x, y, z).applyMatrix4(c.matrixWorldInverse); o.z = -V.z; if (o.z < 0.3) return false; V.applyMatrix4(c.projectionMatrix); o.x = (V.x * 0.5 + 0.5) * W; o.y = (0.5 - V.y * 0.5) * H; return true; };
/** 屏上一点、这么深，在世界里是哪儿 */
const lift = (c: PerspectiveCamera, x: number, y: number, z: number, W: number, H: number, o: [number, number, number]) => { F.set((x / W) * 2 - 1, 1 - (y / H) * 2, 0.5).unproject(c).sub(V.setFromMatrixPosition(c.matrixWorld)); const k = z / -F.dot(V.setFromMatrixColumn(c.matrixWorld, 2)); F.multiplyScalar(k).add(V.setFromMatrixPosition(c.matrixWorld)); o[0] = F.x; o[1] = F.y; o[2] = F.z; };

interface View { e: HTMLElement; way: SVGSVGElement; line: SVGPathElement[]; tip: SVGPathElement[]; pill: HTMLElement; s: Spot | null; /** 认得的那一个：同一个 id 换了新的也重新来 */ id: string; /** 按着它的手指；在哪儿按下的、这会儿在哪儿 */ hand: number | null; x0: number; y0: number; x: number; y: number; a: Dot; b: Dot; /** 多大一圈（像素）、拖多远算到头 */ r: number; far: number; /** 做成了，等着分镜机收走；等了几秒（没收走就是还要再点一回） */ fin: boolean; wait: number; /** 松手没到，正滑回去：东西在屏上偏了多少 */ bx: number; by: number; p: [number, number, number]; c: string; d: string; txt: string; on: boolean }
export class Spots {
  private v: View[] = []; private finger: HTMLElement; private show = 0; private f0 = ''; private W = 1; private H = 1;
  constructor(private root: HTMLElement) { this.finger = el(root, 'div', 'finger', img('i-thumb')); }
  /** 手指正拖着东西没有 */ get held() { return this.v.some((q) => q.hand !== null); }
  private make(): View {
    const way = el<HTMLElement>(this.root, 'div', '', '<svg class="way" aria-hidden="true"><path class="o"/><path class="o h"/><path class="y"/><path class="y h"/></svg>').firstElementChild as unknown as SVGSVGElement, q = [...way.querySelectorAll('path')], e = el(this.root, 'div', '', '<s></s><i></i><em></em>'); e.dataset.ui = '';
    const v: View = { e, way, line: [q[0]!, q[2]!], tip: [q[1]!, q[3]!], pill: e.lastElementChild as HTMLElement, s: null, id: '', hand: null, x0: 0, y0: 0, x: 0, y: 0, a: { x: 0, y: 0, z: 1 }, b: { x: 0, y: 0, z: 1 }, r: 56, far: 1, fin: false, wait: 0, bx: 0, by: 0, p: [0, 0, 0], c: '', d: '', txt: '', on: false };
    e.addEventListener('pointerdown', (o) => { o.preventDefault(); if (o.pointerType === 'mouse' && o.button) return; let t = v, d = 1e9; for (const u of this.v) if (u.s && u.on && !u.fin && u.hand === null) { const n = Math.hypot(o.clientX - u.a.x, o.clientY - u.a.y); if (n <= u.r + 4 && n < d) { d = n; t = u; } } if (!t.s || t.fin || t.hand !== null) return; t.hand = o.pointerId; t.x = o.clientX; t.y = o.clientY; t.x0 = t.x - t.bx; t.y0 = t.y - t.by; /* 正往回滑着又按住：从滑到的地方接着拖 */ this.show = -2.6; try { e.setPointerCapture(o.pointerId); } catch { /* 抓不住也能拖 */ } });
    const of = (o: PointerEvent) => this.v.find((u) => u.hand === o.pointerId); e.addEventListener('pointermove', (o) => { const u = of(o); if (u) { u.x = o.clientX; u.y = o.clientY; } });
    const up = (ok: boolean) => (o: PointerEvent) => { const u = of(o); if (!u) return; u.hand = null; const s = u.s; if (!s || u.fin) return; if (s.kind === 'tap') { if (ok && Math.hypot(o.clientX - u.a.x, o.clientY - u.a.y) < u.r * 1.5) { s.k = 1; s.done = u.fin = true; } } else { u.bx = u.x - u.x0; u.by = u.y - u.y0; } }; e.addEventListener('pointerup', up(true)); e.addEventListener('pointercancel', up(false)); e.addEventListener('lostpointercapture', up(false)); for (const k of ['touchstart', 'contextmenu']) e.addEventListener(k, (o) => o.preventDefault(), { passive: false }); return v;
  }
  /** 松开手里的一切（转手机、打开设置） */ drop() { for (const v of this.v) { if (v.hand !== null) { v.bx = v.x - v.x0; v.by = v.y - v.y0; } v.hand = null; } }
  frame(list: readonly Spot[], cam: PerspectiveCamera, W: number, H: number, U: number, rdt: number, shy: (x: number, y: number, r: number) => void) {
    this.W = W; this.H = H; for (const v of this.v) if (v.s && !list.includes(v.s)) { v.s = null; v.hand = null; v.bx = v.by = 0; v.fin = false; }
    for (const v of this.v) if (!v.fin) v.wait = 0; else if ((v.wait += rdt) > 0.6) { v.fin = false; if (v.s) { v.s.k = 0; v.s.p = null; } }
    let demo: View | null = null; for (const s of list) {
      let v = this.v.find((q) => q.s === s); if (!v) { v = this.v.find((q) => !q.s); if (!v) this.v.push((v = this.make())); v.s = s; v.fin = false; v.bx = v.by = 0; v.hand = null; v.d = ''; this.show = 0; const t = s.price ? price(s.price) : (s.label ?? ''); if (t !== v.txt) { v.txt = t; v.pill.innerHTML = t; } }
      const a = v.a, b = v.b, front = project(cam, s.at[0], s.at[1], s.at[2], W, H, a), m = Math.max(46 * U + 8, v.txt ? 52 : 0); v.on = front; v.r = Math.max(56, s.r * U); if (!front) continue; a.x = clamp(a.x, m, W - m); a.y = clamp(a.y, m, H - m); // 竖着拿的时候东西可能只露半截：手要按的地方一定得在屏里
      if (s.to && project(cam, s.to[0], s.to[1], s.to[2], W, H, b)) { b.x = clamp(b.x, m * 0.6, W - m * 0.6); b.y = clamp(b.y, m * 0.6, H - m * 0.6); } else { const own = s.kind === 'own', l = own ? H * 0.32 : Math.max(90, H * 0.16), dx = own ? W / 2 - a.x : 0, dy = own ? H - a.y : 1, n = Math.hypot(dx, dy) || 1; b.x = a.x + (dx / n) * l; b.y = a.y + (dy / n) * l; b.z = a.z; }
      if (s.kind === 'pull') { b.x = a.x; b.y = a.y + Math.max(90, s.to ? b.y - a.y : H * 0.16); b.z = a.z; } v.far = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (s.kind !== 'tap') this.haul(v, s, cam, U, rdt); if (s.show && !demo && v.hand === null && !v.fin && !s.p) demo = v; shy(a.x, a.y, 62 * U + 10); if (s.kind !== 'tap') shy((a.x + b.x) / 2, (a.y + b.y) / 2, 40 * U);
    }
    for (const v of this.v) this.draw(v, U); this.point(demo, U, rdt);
  }
  /** 拖着走：东西的中心跟手指差多少一直不变；深浅从起点到去处慢慢换过去，看着就是贴着手指 */
  private haul(v: View, s: Spot, cam: PerspectiveCamera, U: number, rdt: number) {
    const { a, b } = v, ux = (b.x - a.x) / v.far, uy = (b.y - a.y) / v.far; if (v.fin) return; if (v.hand === null) { v.bx = damp(v.bx, 0, 13, rdt); v.by = damp(v.by, 0, 13, rdt); if (Math.hypot(v.bx, v.by) < 2) { v.bx = v.by = 0; s.k = 0; s.p = null; return; } }
    let x = v.hand === null ? v.bx : v.x - v.x0, y = v.hand === null ? v.by : v.y - v.y0, along = x * ux + y * uy; const side = x * -uy + y * ux;
    if (s.kind === 'pull') { along = clamp(along, 0, v.far); x = ux * along - uy * side * 0.15; y = uy * along + ux * side * 0.15; s.k = along / v.far; }
    else if (s.kind === 'own' && along < 0) { s.k = -0.3 * (1 - Math.exp(along / (v.far * 0.6))); x = ux * s.k * v.far * 0.5; y = uy * s.k * v.far * 0.5; } // 往外拖：越拖越死，几乎不动
    else s.k = clamp(along / v.far);
    const z = lerp(a.z, b.z, clamp(s.k)); lift(cam, a.x + x, a.y + y, z, this.W, this.H, v.p); s.p = v.p; if (v.hand === null) return;
    const near = Math.min(Math.max(90, 110 * U), v.far * 0.45), got = s.kind === 'pull' ? s.k > 0.985 : Math.hypot(a.x + x - b.x, a.y + y - b.y) < near || (s.kind === 'own' && s.k > 0.9); if (!got) return; s.k = 1; s.done = v.fin = true; if (s.to && s.kind !== 'pull') { v.p[0] = s.to[0]; v.p[1] = s.to[1]; v.p[2] = s.to[2]; }
  }
  private draw(v: View, U: number) {
    const s = v.s, on = !!s && v.on && !v.fin, drag = on && s!.kind !== 'tap', busy = drag && !!s!.p, c = on ? `spot ${s!.kind}${v.hand !== null ? ' down' : ''}${busy ? ' busy' : ''}` : 'spot off'; if (c !== v.c) { v.c = c; v.e.className = c; v.way.classList.toggle('on', drag); v.way.classList.toggle('busy', busy); } if (!on) return;
    v.e.style.transform = `translate(${v.a.x.toFixed(1)}px,${v.a.y.toFixed(1)}px)`; const r = v.r.toFixed(0); if (v.e.dataset.r !== r) { v.e.dataset.r = r; v.e.style.setProperty('--r', `${r}px`); } if (!drag) return;
    const { a, b } = v, d = `${a.x.toFixed(0)},${a.y.toFixed(0)},${b.x.toFixed(0)},${b.y.toFixed(0)}`; if (d === v.d) return; v.d = d; // 箭身微微拱起来一点，箭头朝着去处
    const l = v.far, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, g = 34 * U, h = 30 * U, bow = Math.abs(ux) > 0.25 ? -Math.sign(ux) * Math.min(0.16 * l, 60 * U) : 0, cx = (a.x + b.x) / 2 - uy * bow, cy = (a.y + b.y) / 2 + ux * bow, n = Math.hypot(b.x - cx, b.y - cy) || 1, vx = (b.x - cx) / n, vy = (b.y - cy) / n, q = (k: number, w: number) => `${(b.x - vx * k - vy * w).toFixed(1)} ${(b.y - vy * k + vx * w).toFixed(1)}`, n0 = Math.hypot(cx - a.x, cy - a.y) || 1, p = `M${(a.x + ((cx - a.x) / n0) * g).toFixed(1)} ${(a.y + ((cy - a.y) / n0) * g).toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${q(h * 0.9, 0)}`, t = `M${q(-4 * U, 0)}L${q(h, h * 0.78)}L${q(h, -h * 0.78)}Z`;
    for (const e of v.line) e.setAttribute('d', p); for (const e of v.tip) e.setAttribute('d', t);
  }
  /** 拇指先做一遍给他看，做完就收；愣着不动，隔几秒再来一遍 */
  private point(v: View | null, U: number, rdt: number) {
    const f = this.finger, hide = () => { if (this.f0) { this.f0 = ''; f.className = ''; } }; if (!v?.s || this.held) { hide(); return; } this.show += rdt; const T = 1.7, t = this.show - 0.45; if (t < 0) { hide(); return; } if (t > T) { hide(); if (t > T + 3.6) this.show = 0.45; return; }
    const q = t / T, a = v.a, b = v.b, tap = v.s.kind === 'tap', go = tap ? 0 : smooth(0.24, 0.74, q) * (v.s.kind === 'pull' ? 0.9 : 1), off = tap ? 40 * U * (1 - smooth(0.04, 0.3, q) + smooth(0.62, 0.95, q)) : 0, x = lerp(a.x, b.x, go) + off, y = lerp(a.y, b.y, go) + off, o = Math.min(smooth(0, 0.14, q), 1 - smooth(0.84, 1, q)), press = tap ? q > 0.34 && q < 0.6 : q > 0.16 && q < 0.82;
    f.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${press ? 0.92 : 1})`; f.style.opacity = o.toFixed(2); if (!this.f0) { this.f0 = 'on'; f.className = 'on'; }
  }
}
