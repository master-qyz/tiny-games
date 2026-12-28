// 键盘、鼠标、手柄、触屏：方向一条轴，加一个大键，随时换着用。触屏左半边哪里按下哪里就是摇杆，右半边整片都是大键。
// 只有一只手拿鼠标时，按住往左右拖也能压船。最怕的是「按键卡住」：失焦、切走、来电、指头滑出屏幕，一律当作全松开。
import { clamp } from '../src/core/math';
import type { RideInput } from './api';

export class Input {
  readonly out: RideInput = { steer: 0, hold: false }; /** 最近用的是哪一种 */ kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key'; /** 大键最近是用鼠标按的 */ mouse = false; /** 方向用的是箭头键 */ arrows = false;
  /** 触屏摇杆画在哪；null 为没按 */ stick: { x: number; y: number; dx: number } | null = null; onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); private click = -1; private left = -1; private right = -1; private drag = { x: 0, dx: 0 }; private steered = -1e9; private padWas = false; private wait = false;
  constructor(el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(k: K, f: (e: WindowEventMap[K]) => void) => window.addEventListener(k, f), ui = (e: Event) => (e.target as HTMLElement | null)?.closest?.('button,[data-ui]');
    on('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (ui(e) && /^(Space|Enter|Tab)$/.test(e.code)) || e.code === 'Tab' || e.code === 'Escape') return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); this.keys.add(e.code); if (e.repeat) return;
      if (/^(Key[AD]|Arrow(Left|Right))$/.test(e.code)) { const a = e.code[0] === 'A'; this.steered = performance.now(); if (a !== this.arrows) { this.arrows = a; this.onKind?.(); } } this.use('key', e.code === 'Space' ? false : this.mouse);
    });
    // 按着 Cmd 时别的键抬起来不报，一并清掉
    on('keyup', (e) => { if (/^(Meta|Control|Alt)/.test(e.key)) this.keys.clear(); else this.keys.delete(e.code); });
    const drop = () => this.drop(); on('blur', drop); on('pagehide', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); }); document.addEventListener('freeze', drop);
    // 不设它，浏览器会把拖动当成滚屏抢走
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.click = -1; }); for (const k of ['gesturestart', 'dblclick', 'selectstart', 'dragstart']) document.addEventListener(k, (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (ui(e)) return; e.preventDefault(); const m = e.pointerType === 'mouse'; if (m && e.button !== 0) return; this.use(m ? 'key' : 'touch', m); try { el.setPointerCapture(e.pointerId); } catch { /* 指头已经抬起 */ }
      if (m) { this.click = e.pointerId; this.drag.x = e.clientX; this.drag.dx = 0; } else if (e.clientX < innerWidth * 0.5 && this.left < 0) { this.left = e.pointerId; this.stick = { x: e.clientX, y: e.clientY, dx: 0 }; } else if (this.right < 0) this.right = e.pointerId;
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.click) { if (!(e.buttons & 1)) this.click = -1; const x = e.clientX - this.drag.x; this.drag.dx = clamp((Math.abs(x) - 24) / 90) * Math.sign(x); return; }
      // 拖过头，摇杆跟着走，回头立刻就有反应
      if (e.pointerId !== this.left || !this.stick) return; const s = this.stick, d = e.clientX - s.x; s.dx = clamp(d / 48, -1, 1); if (Math.abs(d) > 62) s.x = e.clientX - Math.sign(d) * 62;
    });
    // 触屏默认由起点元素收着，改到这里收时起点会先报一次「丢了」，那次不算
    const up = (e: PointerEvent) => { if (e.pointerId === this.click) this.click = -1; if (e.pointerId === this.left) { this.left = -1; this.stick = null; } if (e.pointerId === this.right) this.right = -1; }; on('pointerup', up); on('pointercancel', up); el.addEventListener('lostpointercapture', (e) => { if (e.target === el && !el.hasPointerCapture(e.pointerId)) up(e); });
    // 有的手机会漏掉抬手的指针事件：屏幕上一根手指都没有了，就是全松开
    const none = (e: TouchEvent) => { if (!e.touches.length) { this.left = this.right = -1; this.stick = null; } }; for (const k of ['touchend', 'touchcancel'] as const) window.addEventListener(k, none, { passive: true });
  }
  /** 全松开 */
  drop() { this.keys.clear(); this.click = this.left = this.right = -1; this.stick = null; }
  /** 点开始的那一下不算按大键，抬起来再按才算 */
  eat() { this.wait = true; }
  private use(k: Input['kind'], mouse = false) { const was = this.kind, m = this.mouse; this.kind = k; this.mouse = mouse; if (k !== was || mouse !== m) this.onKind?.(); this.onAny?.(); }
  poll(): RideInput {
    const k = this.keys, d = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0); let ax = d, hold = this.click >= 0 || k.has('Space') || this.right >= 0; if (this.stick) ax = Math.abs(this.stick.dx) < 0.12 ? 0 : this.stick.dx; else if (!d && this.click >= 0 && performance.now() - this.steered > 8000) ax = this.drag.dx;
    let any = false; for (const p of navigator.getGamepads?.() ?? []) { if (!p?.connected) continue; const x = p.axes[0] ?? 0, b = p.buttons, dx = (b[15]?.pressed ? 1 : 0) - (b[14]?.pressed ? 1 : 0), press = !!(b[0]?.pressed || b[7]?.pressed || b[5]?.pressed); if (Math.abs(x) > 0.2 || dx) { ax = dx || clamp(Math.sign(x) * (Math.abs(x) - 0.12) * 1.25, -1, 1); if (this.kind !== 'pad') this.use('pad'); } any ||= press || !!b[9]?.pressed; hold ||= press; }
    if (any && !this.padWas) this.use('pad'); this.padWas = any; if (this.wait) { if (hold) hold = false; else this.wait = false; } this.out.steer = ax; this.out.hold = hold; return this.out;
  }
}
