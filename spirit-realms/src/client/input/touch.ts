/** 触屏层：左侧浮动摇杆、右侧拖动视角、双指缩放、点选目标；建造按键。战斗按键由 HUD 绘制，缺席时此处兜底。 */
import { effect } from '@preact/signals';
import type { Ctx, PressKey } from '../contract';
import { clamp } from '../../shared/math';

export interface TouchHost { rotate(dx: number, dy: number): void; zoom(k: number): void; press(k: PressKey, down: boolean): void; tap(x: number, y: number): void; buildKey(k: string, down: boolean): void }
const CSS = `
.tl{position:fixed;inset:0;touch-action:none;user-select:none;-webkit-user-select:none;display:none;color:#f3ead3;font-size:calc(14px*var(--tk,1))}
.tl.tl-on{display:block}.tl.tl-off{visibility:hidden;pointer-events:none}
.tl-base{position:absolute;width:var(--j);height:var(--j);margin:calc(var(--j)/-2) 0 0 calc(var(--j)/-2);border-radius:50%;border:1.5px solid #fff9;background:#fff1;box-sizing:border-box}
.tl-base.tl-live{border-color:white}.tl-base.tl-run{border-color:var(--sun)}
.tl-base i{position:absolute;inset:calc(5px*var(--tk,1));display:flex;justify-content:center}
.tl-base i:after{content:"";width:6px;height:6px;border:solid #fffc;border-width:2px 0 0 2px;transform:rotate(45deg)}
.tl-stick{position:absolute;left:50%;top:50%;width:calc(40px*var(--tk,1));height:calc(40px*var(--tk,1));margin:calc(-20px*var(--tk,1));border-radius:50%;background:#17153b40;box-sizing:border-box;border:2px solid white;display:grid;place-items:center;will-change:transform}
.tl-stick:after{content:"";width:calc(13px*var(--tk,1));height:calc(13px*var(--tk,1));background:var(--sun);border-radius:50%}
.tl-k{position:absolute;display:grid;place-items:center;box-sizing:border-box;border-radius:50%;width:calc(52px*var(--tk,1));height:calc(52px*var(--tk,1));background:var(--ink);border:1.5px solid white;font-weight:600;letter-spacing:.06em;transition:transform .07s,background .1s}
.tl-k.tl-down{transform:scale(.92);background:var(--grape)}.tl-k.tl-big{width:calc(78px*var(--tk,1));height:calc(78px*var(--tk,1));font-size:calc(17px*var(--tk,1));background:var(--coral);border-color:var(--sun)}
.tl-build{position:absolute;right:calc(18px*var(--tk,1) + var(--gx,0px) + env(safe-area-inset-right));bottom:calc(18px*var(--tk,1) + var(--gy,0px) + env(safe-area-inset-bottom));display:none;grid-template:". . . exit" calc(44px*var(--tk,1)) "up turn place place" calc(52px*var(--tk,1)) "down wreck place place" calc(52px*var(--tk,1)) / calc(56px*var(--tk,1)) calc(56px*var(--tk,1)) calc(56px*var(--tk,1)) calc(56px*var(--tk,1));gap:calc(9px*var(--tk,1))}
.tl-build .tl-k{position:static;width:100%;height:100%;border-radius:var(--rad);font-family:var(--label)}.tl-build .tl-k.tl-big{border-radius:calc(20px*var(--tk,1));font-size:calc(19px*var(--tk,1));background:var(--sun);color:var(--ink);border:3px solid white}
.tl.tl-bm .tl-build{display:grid}.tl.tl-bm .tl-pad{display:none}
/* 竖屏：收窄到摇杆右侧，免得推摇杆时碰到升降层 */@media(max-width:480px){.tl-build{right:14px;width:max(194px,70vw - 56px);grid-template-columns:repeat(4,1fr);gap:9px 6px}}
`;
const PAD: [PressKey, string, number, number, number][] = [['attack', '攻', 26, 26, 78], ['jump', '跃', 24, 122, 54], ['dodge', '闪', 92, 104, 54], ['weapon', '兵', 116, 40, 54], ['wing', '遁', 176, 24, 54], ['relic', '器', 158, 86, 54], ['armor', '甲', 34, 186, 54], ['combo', '合', 94, 168, 48], ['ult', '变', 152, 146, 48], ['interact', '取', 236, 30, 54], ['ride', '骑', 212, 122, 48]];
/** 平板屏大、手指不变长：按短边放大触屏界面，手机恒为 1；再大的平板也是同一双手，封顶 1.5，免得键距越拉越远。主界面与摇杆共用(根元素上的 --tk) */
export const touchScale = (w = innerWidth, h = innerHeight) => Math.round(clamp(Math.min(w, h) / 565, 1, 1.5) * 100) / 100;
/** 摇杆的让位。平板是握着两侧玩的，拇指落点离角落有一段，往里、往上让；手机横握时拇指就在角上，不让；竖握要让出底下的快捷栏与功能键两排（高见 ui/hud/phone.css 的 --bt） */
export const touchGrip = (w = innerWidth, h = innerHeight): [number, number] => { const r = clamp((Math.min(w, h) / 565 - 1) / 0.25, 0, 1); return [Math.round(w * 0.056 * r), Math.round(Math.max(h * 0.135 * r, h > w ? (Math.min(w, h) < 600 ? 116 : 125) * touchScale(w, h) : 0))]; };
export class TouchLayer {
  /** 摇杆输出：x 右 y 前，长度 0..1；run=推到外圈 */
  mx = 0; my = 0; run = false; el = document.createElement('div'); private style = document.createElement('style'); private base = document.createElement('div'); private stick = document.createElement('div'); private pad: HTMLElement | null = null; private wreck!: HTMLElement; private place!: HTMLElement; private offs: (() => void)[] = [];
  private j = { id: -1, x: 0, y: 0, lock: 0 }; private looks = new Map<number, { x: number; y: number; x0: number; y0: number; t: number; far: boolean }>(); private pinch = 0; private J = 118;
  constructor(private c: Ctx, canvas: HTMLElement, private h: TouchHost) {
    this.style.textContent = CSS; document.head.append(this.style); const el = this.el; el.className = 'tl'; el.dataset.raw = ''; this.base.className = 'tl-base'; this.stick.className = 'tl-stick'; for (let i = 0; i < 4; i++) { const a = document.createElement('i'); a.style.rotate = i * 90 + 'deg'; this.base.append(a); } this.base.append(this.stick); el.append(this.base); canvas.after(el);
    const bar = document.createElement('div'); bar.className = 'tl-build'; for (const [k, n] of [['up', '升层'], ['down', '降层'], ['turn', '旋转'], ['toggle', '拆除'], ['exit', '退出'], ['place', '放置']]) { const b = this.key(n, `grid-area:${k === 'toggle' ? 'wreck' : k}`, d => h.buildKey(k, d), k === 'place'); bar.append(b); if (k === 'toggle') this.wreck = b; if (k === 'place') this.place = b; } el.append(bar);
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => el.addEventListener(k, f as EventListener, { passive: false });
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) on(k, e => this.up(e, k === 'pointerup')); on('contextmenu', e => e.preventDefault()); on('wheel', e => h.zoom(Math.sign(e.deltaY)));
    this.offs.push(effect(() => { const t = c.settings.touch.value; el.classList.toggle('tl-on', t); document.getElementById('ui')?.classList.toggle('touch', t); if (t) this.rest(); else this.reset(); }));
    const first = (e: PointerEvent) => { if (e.pointerType === 'touch' && !c.settings.touch.value) c.settings.touch.value = true; }; addEventListener('pointerdown', first, true); this.offs.push(() => removeEventListener('pointerdown', first, true));
    // 左手的落点不固定，起手可能正落在物品或功能键上：点一下是用它，一拖开就算推摇杆
    let s0: PointerEvent | undefined; const near = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && this.j.id < 0 && (e.target as Element).closest?.('.hb, .dock button') && e.clientX < innerWidth * 0.42) s0 = e; }, drag = (e: PointerEvent) => { if (s0?.pointerId !== e.pointerId || Math.hypot(e.clientX - s0.clientX, e.clientY - s0.clientY) < 12) return; const { clientX: x, clientY: y } = s0; s0 = undefined; if (this.j.id >= 0) return; el.setPointerCapture(e.pointerId); this.hold(e, x, y); }, drop = (e: PointerEvent) => { if (s0?.pointerId === e.pointerId) s0 = undefined; };
    for (const [k, f] of [['pointerdown', near], ['pointermove', drag], ['pointerup', drop], ['pointercancel', drop]] as const) { addEventListener(k, f, true); this.offs.push(() => removeEventListener(k, f, true)); }
    const rs = () => this.rest(); addEventListener('resize', rs); this.offs.push(() => removeEventListener('resize', rs));
  }
  private key(text: string, css: string, f: (down: boolean) => void, big = false) {
    const b = document.createElement('div'); b.className = 'tl-k' + (big ? ' tl-big' : ''); b.textContent = text; b.style.cssText = css; b.setAttribute('role', 'button');
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add('tl-down'); f(true); }); const end = (e: Event) => { e.stopPropagation(); if (b.classList.contains('tl-down')) { b.classList.remove('tl-down'); f(false); } }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); return b;
  }
  /** 摇杆静止位：左下角，避开安全区 */
  private rest() { const k = touchScale(), [gx, gy] = touchGrip(), root = document.documentElement.style; this.J = 100 * k; root.setProperty('--tk', k + ''); root.setProperty('--gx', gx + 'px'); root.setProperty('--gy', gy + 'px'); this.el.style.setProperty('--j', this.J + 'px'); if (this.j.id < 0) { this.base.style.left = `calc(${this.J * 0.5 + (innerWidth < innerHeight && k === 1 && innerWidth > 384 ? 20 : 9 * k) + gx}px + env(safe-area-inset-left))`; /* 竖屏摇杆略往里，太窄的屏就靠边，给右手键群让路 */ this.base.style.top = `calc(100% - ${this.J * 0.5 + 7 * k + gy}px - env(safe-area-inset-bottom))`; } }
  private down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button === 2) { e.preventDefault(); this.h.press('weapon', true); this.h.press('weapon', false); return; } e.preventDefault(); this.el.setPointerCapture(e.pointerId); this.c.audio.unlock();
    if (this.j.id < 0 && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3) { this.hold(e, e.clientX, e.clientY); return; }
    this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: false }); this.pinch = 0;
  }
  /** 摇杆在 (x,y) 落点生根 */
  private hold(e: PointerEvent, x: number, y: number) { const p = this.J * 0.5 + 8; this.j = { id: e.pointerId, x: clamp(x, p, innerWidth), y: clamp(y, p, innerHeight - p), lock: 0 }; this.base.style.left = this.j.x + 'px'; this.base.style.top = this.j.y + 'px'; this.base.classList.add('tl-live'); this.push(e.clientX, e.clientY); }
  private push(x: number, y: number) {
    const R = this.J * 0.5, dx = x - this.j.x, dy = y - this.j.y, l = Math.hypot(dx, dy), k = Math.min(1, l / R), a = l > R * 0.14 ? clamp((k - 0.14) / 0.6, 0, 1) : 0; this.mx = l ? dx / l * a : 0; this.my = l ? -dy / l * a : 0; this.run = l > R * 1.12 || (this.run && l > R * 0.92);
    this.stick.style.transform = `translate(${l ? dx / l * k * R * 0.72 : 0}px,${l ? dy / l * k * R * 0.72 : 0}px)`; this.base.classList.toggle('tl-run', this.run); if (l > R * 1.7) { this.j.x += dx * (1 - R * 1.7 / l); this.j.y += dy * (1 - R * 1.7 / l); this.base.style.left = this.j.x + 'px'; this.base.style.top = this.j.y + 'px'; }
  }
  private move(e: PointerEvent) {
    if (e.pointerId === this.j.id) return this.push(e.clientX, e.clientY); const l = this.looks.get(e.pointerId); if (!l) return; const dx = e.clientX - l.x, dy = e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; if (Math.hypot(l.x - l.x0, l.y - l.y0) > 9) l.far = true;
    if (this.looks.size >= 2) { const [a, b] = [...this.looks.values()], d = Math.hypot(a.x - b.x, a.y - b.y); a.far = b.far = true; if (this.pinch) this.h.zoom((this.pinch - d) * 0.045); this.pinch = d; return; }
    const g = 820 / Math.max(420, Math.min(innerWidth, 1100)); this.h.rotate(dx * g * 1.7, dy * g * 1.5);
  }
  private up(e: PointerEvent, real: boolean) {
    if (e.pointerId === this.j.id) { this.j.id = -1; this.mx = this.my = 0; this.run = false; this.stick.style.transform = ''; this.base.classList.remove('tl-live', 'tl-run'); this.rest(); return; }
    const l = this.looks.get(e.pointerId); if (!l) return; this.looks.delete(e.pointerId); this.pinch = 0; if (real && !l.far && performance.now() - l.t < 260) this.h.tap(e.clientX, e.clientY);
  }
  reset() { this.j.id = -1; this.looks.clear(); this.mx = this.my = 0; this.run = false; this.stick.style.transform = ''; this.base.classList.remove('tl-live', 'tl-run'); this.rest(); }
  /** 每半秒检查一次 HUD 是否已提供按键；倒地时它有意撤下键群，也算在场 */
  sync(open: boolean, build: boolean, wreck = false) {
    this.el.classList.toggle('tl-off', open); this.el.classList.toggle('tl-bm', build); this.wreck.textContent = wreck ? '营造' : '拆除'; this.place.textContent = wreck ? '拆下' : '放置'; if (!this.c.settings.touch.value) return; const has = !!document.querySelector('#ui [data-touch-keys], #ui .hud.touch');
    if (has && this.pad) { this.pad.remove(); this.pad = null; } else if (!has && !this.pad) { const p = this.pad = document.createElement('div'); p.className = 'tl-pad'; for (const [k, n, r, b, s] of PAD) p.append(this.key(n, `right:calc(${r}px + env(safe-area-inset-right));bottom:calc(${b}px + env(safe-area-inset-bottom));width:${s}px;height:${s}px`, d => this.h.press(k, d), k === 'attack')); this.el.append(p); }
  }
  dispose() { for (const f of this.offs) f(); this.el.remove(); this.style.remove(); }
}
