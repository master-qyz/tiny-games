// 触屏：左半边哪里按下哪里就是摇杆，右半边整片都是那一个大键（甩竿、收线、提）。键盘：方向键或 WASD 开船，空格是大键（鼠标按住也算）。手柄：左摇杆加 A。
// 甩竿蓄着力反悔了：拇指滑远一截就不甩，键盘按 Esc 或 Shift，手柄按 B。
// 最怕的是按键卡住：失焦、切走、来电、指头滑出屏幕，一律当作全松开；指头其实还在屏幕上的，一动就又认得它。
import type { SeaInput } from './api';
/** 有的宿主页不许用手柄，一读就抛错：当作没有 */
const pads = (): readonly (Gamepad | null)[] => { try { return navigator.getGamepads?.() ?? []; } catch { return []; } }, focus = () => { try { window.focus(); } catch { /* 要不到就算了 */ } };
/** 一根指头：从哪儿按下、现在在哪；edge 贴着屏幕边，多半是扶着平板的手掌；key 按在大键附近 */
interface Finger { x0: number; y0: number; x: number; y: number; edge: boolean; key: boolean }
const DEAD = 7, /** 右手拇指滑出去多少像素就不甩了；手机上短一点 */ away = () => Math.min(110, Math.max(84, Math.min(innerWidth, innerHeight) * 0.2));
export class Input {
  readonly out: SeaInput = { x: 0, y: 0, reel: false, cancel: false }; kind: 'key' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  /** 摇杆画在哪：底座中心与拇指偏了多少像素；没按着为 null */ stick: { x: number; y: number; dx: number; dy: number } | null = null; /** 摇杆推到底是多少像素 */ readonly reach = 58;
  /** 右手拇指滑出去几成 0..1，到 1 这一竿就不甩了 */ slide = 0;
  onAny: (() => void) | null = null; onKind: (() => void) | null = null;
  private keys = new Set<string>(); private lefts = new Map<number, Finger>(); private rights = new Map<number, Finger>(); /** 管着方向的是哪一根 */ private left: number | null = null; /** 右手算不算按着：手掌一直搁着，拇指一抬照样算松手 */ private grip = false; /** 按着大键的是哪一根 */ private thumb: number | null = null; /** 这一按已经反悔了，松手才复位 */ private quit = false; private mouse = false; /** 两帧之间按下又松开也算按过一次 */ private tapped = false; private padWas = false;
  constructor(private root: HTMLElement) {
    const ui = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-ui]'), o = { passive: false } as const; root.style.touchAction = 'none';
    root.addEventListener('pointerdown', (e) => {
      if (ui(e)) { this.onAny?.(); return; } e.preventDefault(); focus(); const m = e.pointerType === 'mouse'; if (m && e.button !== 0) return; this.use(m ? 'key' : 'touch'); this.onAny?.(); try { root.setPointerCapture(e.pointerId); } catch { /* 抓不住也能玩 */ }
      if (m) this.mouse = this.tapped = true; else this.press(e, true);
    }, o);
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') { if (!(e.buttons & 1)) this.mouse = false; return; } if (ui(e) || !e.buttons) return; e.preventDefault(); const id = e.pointerId, r = this.rights.get(id); if (r) { r.x = e.clientX; r.y = e.clientY; return; } const f = this.lefts.get(id); if (!f) { this.press(e, false); return; } // 刚才被迫松开的那根还搁在屏幕上：接着认它
      f.x = e.clientX; f.y = e.clientY; if (id !== this.left && Math.hypot(f.x - f.x0, f.y - f.y0) > 14 && !this.pushing()) this.steer(id, f.x0, f.y0); if (id === this.left) this.lean(f);
    }, o);
    // 触屏默认由起点元素收着指头，改到这里收时起点会先报一次「丢了」，那次不算
    const up = (e: PointerEvent) => { focus(); if (e.pointerType === 'mouse') this.mouse = false; else this.release(e.pointerId); if (e.type === 'pointerup') this.onAny?.(); /* 苹果要到抬手才许出声 */ }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', (e) => { if (e.target === root && !root.hasPointerCapture(e.pointerId) && !(e.pointerType === 'mouse' && e.buttons & 1)) up(e); });
    // 有的平板会漏掉抬手的指针事件：屏幕上一根指头都没有了，就是全松开
    const none = (e: TouchEvent) => { if (!e.touches.length) this.lift(); }; window.addEventListener('touchend', none, { passive: true }); window.addEventListener('touchcancel', none, { passive: true });
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick', 'selectstart', 'dragstart']) root.addEventListener(t, (e) => { if (!ui(e)) e.preventDefault(); }, o); root.addEventListener('contextmenu', () => { this.mouse = false; });
    window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || (ui(e) && /^(Space|Enter)$/.test(e.code))) return; if (/^(Arrow|Key[WASD]$|Space$|Enter$)/.test(e.code)) { e.preventDefault(); if (!e.repeat && /^(Space|Enter)$/.test(e.code)) this.tapped = true; this.keys.add(e.code); this.use('key'); this.onAny?.(); } }); window.addEventListener('keyup', (e) => { if (/^(Meta|Control|Alt)/.test(e.key)) this.keys.clear(); else this.keys.delete(e.code); }); window.addEventListener('keydown', (e) => { if (/^(Escape|Shift(Left|Right))$/.test(e.code)) this.keys.add(e.code); }); // 按着 Cmd 时别的键抬起来不报，一并清掉
    const off = () => this.drop(); window.addEventListener('blur', off); window.addEventListener('pagehide', off); document.addEventListener('visibilitychange', () => { if (document.hidden) off(); }); document.addEventListener('freeze', off);
  }
  drop() { this.keys.clear(); this.lift(); this.mouse = this.tapped = false; }
  private lift() { this.lefts.clear(); this.rights.clear(); this.left = null; this.stick = null; this.thumb = null; this.grip = false; }
  private use(k: Input['kind']) { if (this.kind !== k) { this.kind = k; this.onKind?.(); } }
  private press(e: PointerEvent, fresh: boolean) {
    const x = e.clientX, y = e.clientY, W = innerWidth, H = innerHeight, f: Finger = { x0: x, y0: y, x, y, edge: Math.min(x, W - x, H - y) < 16, key: Math.hypot(W - x - 99, H - y - 97) < 105 };
    if (x < W * 0.5) { this.lefts.set(e.pointerId, f); if (!f.edge && (this.left === null || !this.pushing())) this.steer(e.pointerId, x, y); } else { this.rights.set(e.pointerId, f); if (!f.edge || f.key) { this.grip = true; this.thumb = e.pointerId; if (fresh) this.tapped = true; } }
  }
  private release(id: number) {
    const r = this.rights.get(id); if (r) { this.rights.delete(id); if (this.thumb === id) this.thumb = null; this.grip = this.grip && [...this.rights.values()].some((q) => q.key || (!r.key && !q.edge)); }
    if (this.lefts.delete(id) && id === this.left) { this.left = null; this.stick = null; for (const [k, f] of this.lefts) if (!f.edge) { this.steer(k, f.x, f.y); break; } }
  }
  private pushing() { return !!this.stick && Math.hypot(this.stick.dx, this.stick.dy) > 14; }
  private steer(id: number, x: number, y: number) { this.left = id; this.stick = { x, y, dx: 0, dy: 0 }; }
  /** 拇指推出圈外，底座跟着挪：来回掉头不用抬手 */
  private lean(f: Finger) { const k = this.stick!, R = this.reach * 1.35; let dx = f.x - k.x, dy = f.y - k.y; const d = Math.hypot(dx, dy); if (d > R) { const over = d - R; k.x += (dx / d) * over; k.y += (dy / d) * over; dx = f.x - k.x; dy = f.y - k.y; } k.dx = dx; k.dy = dy; }
  poll(): SeaInput {
    const o = this.out, K = this.keys, has = (a: string, b: string) => K.has(a) || K.has(b); o.x = +has('ArrowRight', 'KeyD') - +has('ArrowLeft', 'KeyA'); o.y = +has('ArrowUp', 'KeyW') - +has('ArrowDown', 'KeyS'); o.reel = has('Space', 'Enter') || this.grip || this.mouse || this.tapped; this.tapped = false;
    if (this.stick) { const { dx, dy } = this.stick, d = Math.hypot(dx, dy); if (d > DEAD) { const m = Math.min(1, (d - DEAD) / (this.reach * 0.8 - DEAD)); o.x = (dx / d) * m; o.y = (-dy / d) * m; } }
    let any = false; for (const p of pads()) if (p?.connected) { const b = p.buttons, on = (i: number) => +!!b[i]?.pressed, x = (p.axes[0] ?? 0) + on(15) - on(14), y = (p.axes[1] ?? 0) + on(13) - on(12), l = Math.hypot(x, y), r = !!(on(0) || on(5) || on(7)); if (l > 0.25 && l > Math.hypot(o.x, o.y)) { o.x = x; o.y = -y; if (l > 0.4) this.use('pad'); } if (r) o.reel = true; if (on(1)) this.quit = true; any ||= r || !!on(9); }
    if (any && !this.padWas) { this.use('pad'); this.onAny?.(); } this.padWas = any;
    const t = this.thumb === null ? undefined : this.rights.get(this.thumb); this.slide = t ? Math.min(1, Math.hypot(t.x - t.x0, t.y - t.y0) / away()) : 0; if (this.slide >= 1 || has('Escape', 'ShiftLeft') || K.has('ShiftRight')) this.quit = true; if (!o.reel) this.quit = false; o.cancel = this.quit;
    const l = Math.hypot(o.x, o.y); if (l > 1) { o.x /= l; o.y /= l; } return o;
  }
}
