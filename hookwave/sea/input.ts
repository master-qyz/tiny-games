// 触屏：左半边哪里按下哪里就是摇杆，右半边整片都是「收线」。键盘：方向键或 WASD 开船，空格收线。手柄：左摇杆加 A。
// 最怕的是按键卡住：失焦、切走、来电、指头滑出屏幕，一律当作全松开。
import type { SeaInput } from './api';
const pads = (): readonly (Gamepad | null)[] => { try { return navigator.getGamepads?.() ?? []; } catch { return []; } };
export class Input {
  readonly out: SeaInput = { x: 0, y: 0, reel: false }; kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  /** 摇杆画在哪：底座中心与拇指偏了多少像素；没按着为 null */ stick: { x: number; y: number; dx: number; dy: number } | null = null; /** 摇杆推到底是多少像素 */ readonly reach = 58;
  onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); private left: number | null = null; private rights = new Set<number>(); private mouse = false; /** 两帧之间按下又松开也算按过一次 */ private tapped = false;
  constructor(private root: HTMLElement) {
    const ui = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-ui]'), o = { passive: false } as const;
    root.addEventListener('pointerdown', (e) => { if (ui(e)) { this.onAny?.(); return; } e.preventDefault(); this.use(e.pointerType === 'touch' ? 'touch' : 'key'); this.onAny?.(); try { root.setPointerCapture(e.pointerId); } catch { /* 抓不住也能玩 */ } if (e.pointerType === 'mouse') { this.mouse = true; this.tapped = true; return; } if (e.clientX < innerWidth * 0.5) { if (this.left === null) { this.left = e.pointerId; this.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; } } else { this.rights.add(e.pointerId); this.tapped = true; } }, o);
    root.addEventListener('pointermove', (e) => { if (e.pointerId !== this.left || !this.stick) return; e.preventDefault(); const k = this.stick; let dx = e.clientX - k.x, dy = e.clientY - k.y; const d = Math.hypot(dx, dy), R = this.reach; if (d > R * 1.35) { const over = d - R * 1.35; k.x += (dx / d) * over; k.y += (dy / d) * over; dx = e.clientX - k.x; dy = e.clientY - k.y; } k.dx = dx; k.dy = dy; }, o); // 拇指推出圈外，底座跟着挪：来回掉头不用抬手
    const up = (e: PointerEvent) => { if (e.pointerId === this.left) { this.left = null; this.stick = null; } this.rights.delete(e.pointerId); if (e.pointerType === 'mouse') this.mouse = false; }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', up);
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick', 'selectstart']) root.addEventListener(t, (e) => { if (!ui(e)) e.preventDefault(); }, o);
    window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Key[WASD]$|Space$|Enter$)/.test(e.code)) { e.preventDefault(); if (!e.repeat && e.code === 'Space') this.tapped = true; this.keys.add(e.code); this.use('key'); this.onAny?.(); } }); window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    const off = () => this.drop(); addEventListener('blur', off); document.addEventListener('visibilitychange', () => { if (document.hidden) off(); }); addEventListener('pagehide', off);
  }
  drop() { this.keys.clear(); this.left = null; this.stick = null; this.rights.clear(); this.mouse = this.tapped = false; }
  private use(k: Input['kind']) { if (this.kind !== k) { this.kind = k; this.onKind?.(); } }
  poll(): SeaInput {
    const o = this.out, K = this.keys, has = (...c: string[]) => c.some((x) => K.has(x)); o.x = +has('ArrowRight', 'KeyD') - +has('ArrowLeft', 'KeyA'); o.y = +has('ArrowUp', 'KeyW') - +has('ArrowDown', 'KeyS'); o.reel = has('Space', 'Enter') || this.rights.size > 0 || this.mouse || this.tapped; this.tapped = false;
    if (this.stick) { const d = Math.hypot(this.stick.dx, this.stick.dy), R = this.reach, dead = 7; if (d > dead) { const m = Math.min(1, (d - dead) / (R * 0.8 - dead)); o.x = (this.stick.dx / d) * m; o.y = (-this.stick.dy / d) * m; } }
    for (const p of pads()) if (p) { const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0; if (Math.hypot(x, y) > 0.2) { o.x = x; o.y = -y; this.use('pad'); } if (p.buttons[0]?.pressed || p.buttons[7]?.pressed) { if (!o.reel) this.use('pad'); o.reel = true; } }
    const l = Math.hypot(o.x, o.y); if (l > 1) { o.x /= l; o.y /= l; } return o;
  }
}
