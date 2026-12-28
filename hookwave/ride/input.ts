// 键鼠、触屏、手柄：方向一条轴，加一个大键。触屏左半边哪里按下哪里就是摇杆，右半边整片都是大键。
import { clamp } from '../src/core/math';
import type { RideInput } from './api';

export class Input {
  readonly out: RideInput = { steer: 0, hold: false }; /** 最近用的是哪一种 */ kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  /** 触屏摇杆画在哪；null 为没按 */ stick: { x: number; y: number; dx: number } | null = null; onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); private mouse = false; private left = -1; private right = -1; private axis = 0;
  constructor(el: HTMLElement) {
    const any = (k: Input['kind']) => { this.onAny?.(); if (k !== this.kind) { this.kind = k; this.onKind?.(); } };
    window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; this.keys.add(e.code); if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (!e.repeat) any('key'); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code)); const drop = () => { this.keys.clear(); this.mouse = false; this.left = this.right = -1; this.stick = null; }; addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return; e.preventDefault(); if (e.pointerType === 'mouse') { if (e.button === 0) this.mouse = true; any('key'); return; }
      any('touch'); try { el.setPointerCapture(e.pointerId); } catch { /* 指头已经抬起 */ } if (e.clientX < innerWidth * 0.5 && this.left < 0) { this.left = e.pointerId; this.stick = { x: e.clientX, y: e.clientY, dx: 0 }; } else if (this.right < 0) this.right = e.pointerId;
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === this.left && this.stick) { const s = this.stick; s.dx = clamp((e.clientX - s.x) / 52, -1, 1); if (Math.abs(e.clientX - s.x) > 70) s.x = e.clientX - Math.sign(e.clientX - s.x) * 70; } }); // 拖过头，摇杆跟着走，回头立刻就有反应
    const up = (e: PointerEvent) => { if (e.pointerType === 'mouse') this.mouse = false; if (e.pointerId === this.left) { this.left = -1; this.stick = null; } if (e.pointerId === this.right) this.right = -1; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  poll(): RideInput {
    const k = this.keys, d = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0); let ax = d, hold = this.mouse || k.has('Space') || this.right >= 0; if (this.stick) ax = Math.abs(this.stick.dx) < 0.12 ? 0 : this.stick.dx;
    for (const p of navigator.getGamepads?.() ?? []) { if (!p) continue; const x = p.axes[0] ?? 0, b = p.buttons, dx = (b[15]?.pressed ? 1 : 0) - (b[14]?.pressed ? 1 : 0), press = !!(b[0]?.pressed || b[7]?.pressed || b[5]?.pressed); if (Math.abs(x) > 0.18 || dx || press) { if (this.kind !== 'pad') { this.kind = 'pad'; this.onKind?.(); } if (press) this.onAny?.(); ax = dx || (Math.abs(x) > 0.18 ? clamp(x * 1.15, -1, 1) : 0); hold ||= press; } }
    this.axis = ax; this.out.steer = this.axis; this.out.hold = hold; return this.out;
  }
}
