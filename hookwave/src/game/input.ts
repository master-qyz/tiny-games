// 输入合成：键鼠与触屏合并成「开船」「抛竿」「搏鱼」三种输入。边沿动作（顿、技能）先锁存，模拟真正吃到才清。
import { clamp } from '../core/math';
import type { FightInput } from '../sim/fight/api';
import type { UiApi } from '../ui/api';
import { autoStrike } from '../ui/touch';
import type { FightState } from '../sim/fight/api';
import { GEARS, shiftGear } from '../world/sail';
import type { SailInput } from '../world/api';

const SKILL: Record<string, 1 | 2 | 3 | 4 | 5> = { KeyQ: 1, KeyE: 2, KeyR: 3, KeyF: 4, KeyX: 5, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5 };
// 手柄：搏鱼里直接读轴与键；别处翻译成键盘事件，菜单、对话、航行便都沿用同一套键位。12~15 十字键，20~23 是左杆推过六成的上下左右
const PAD_DIR = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }, PAD_STICK = { 20: 'ArrowUp', 21: 'ArrowDown', 22: 'ArrowLeft', 23: 'ArrowRight' };
const PAD: Record<'menu' | 'sail' | 'cast' | 'fight' | 'photo', Record<number, string>> = {
  menu: { ...PAD_DIR, ...PAD_STICK, 0: 'Enter', 1: 'Escape', 4: 'KeyQ', 5: 'KeyE', 9: 'Escape' }, sail: { ...PAD_DIR, 20: 'KeyW', 21: 'KeyS', 0: 'Space', 1: 'KeyX', 2: 'KeyF', 3: 'KeyH', 6: 'KeyS', 7: 'KeyW', 8: 'KeyM', 9: 'Escape', 11: 'KeyV' },
  cast: { ...PAD_DIR, 1: 'KeyR', 2: 'KeyT', 9: 'Escape', 11: 'KeyV' }, fight: { 9: 'Escape', 11: 'KeyV' }, photo: { ...PAD_DIR, ...PAD_STICK, 1: 'Escape', 9: 'Escape' },
};
export class Input {
  private keys = new Set<string>(); private hit = new Set<string>(); private btn = 0; private strikeT = -1; private skill: 0 | 1 | 2 | 3 | 4 | 5 = 0; private mem = { last: -9 }; /** 上一次问搏鱼输入的时刻 */ private askT = 0; private order: ('reel' | 'give')[] = [];
  /** 鼠标：归一化位置（中心为 0）与本帧拖动量（像素） */
  mx = 0; my = 0; dragX = 0; dragY = 0; wheel = 0; gear = 0; mode: 'sail' | 'cast' | 'fight' | 'none' = 'none';
  private padDown = new Set<number>(); private padHit = new Set<number>(); private padKey = new Map<number, string>(); private padRep = 0;
  constructor(private ui: () => UiApi, canvas: HTMLElement) {
    addEventListener('keydown', (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); this.hit.add(e.code); this.edge(e.code); });
    addEventListener('keyup', (e: KeyboardEvent) => { this.keys.delete(e.code); this.drop(e.code); });
    addEventListener('blur', () => this.release());
    // 按着一个键再按另一个，浏览器不发 pointerdown，只发 pointermove：所以不看事件种类，看 buttons 比上一次多了谁、少了谁
    canvas.addEventListener('pointerdown', (e: PointerEvent) => { if (e.pointerType === 'mouse') this.buttons(e.buttons); }); const sync = (e: PointerEvent) => { if (e.pointerType === 'mouse' && this.btn) this.buttons(e.buttons); }; addEventListener('pointerup', sync); addEventListener('pointercancel', sync);
    addEventListener('pointermove', (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; sync(e); this.mx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); this.my = clamp(1 - (e.clientY / innerHeight) * 2, -1, 1); if (this.btn & 3) { this.dragX += e.movementX; this.dragY += e.movementY; } });
    addEventListener('wheel', (e: WheelEvent) => { if (!this.ui().modal) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** 鼠标键位图：1 左 2 右 4 中 */
  private buttons(b: number) { const on = b & ~this.btn, off = this.btn & ~b; this.btn = b; if (off & 1) this.pull('reel'); if (off & 2) this.pull('give'); if (this.mode !== 'fight') return; if (on & 1) this.push('reel'); if (on & 2) this.push('give'); if (on & 4) this.strikeT = performance.now() / 1000; }
  private push(k: 'reel' | 'give') { this.pull(k); this.order.push(k); } private pull(k: 'reel' | 'give') { this.order = this.order.filter((x) => x !== k); }
  private edge(c: string) { if (this.mode !== 'fight') return; if (c === 'Space') this.strikeT = performance.now() / 1000; if (c === 'KeyJ') this.push('reel'); if (c === 'KeyK') this.push('give'); const s = SKILL[c]; if (s) this.skill = s; }
  private drop(c: string) { if (c === 'KeyJ') this.pull('reel'); if (c === 'KeyK') this.pull('give'); }
  release() { this.keys.clear(); this.hit.clear(); this.btn = 0; this.order = []; this.strikeT = -1; this.skill = 0; this.dragX = this.dragY = this.wheel = 0; }
  setMode(m: Input['mode']) { if (m === this.mode) return; const keep = this.keys.has('Space'); this.mode = m; this.order = []; this.strikeT = -1; this.skill = 0; this.hit.clear(); if (m === 'fight') { if (this.btn & 1) this.push('reel'); if (keep) this.keys.add('Space'); } }
  /** 这一帧刚按下 */ pressed(...c: string[]) { return c.some((k) => this.hit.has(k)); }
  held(...c: string[]) { return c.some((k) => this.keys.has(k)); }
  get mouse() { return this.btn; }
  /** 每帧末清掉边沿与拖动量 */
  flush() { this.hit.clear(); this.dragX = this.dragY = 0; this.wheel = 0; }
  private axis(): [number, number] {
    const x = +this.held('KeyD', 'ArrowRight') - +this.held('KeyA', 'ArrowLeft'), y = +this.held('KeyW', 'ArrowUp') - +this.held('KeyS', 'ArrowDown'), l = Math.hypot(x, y) || 1; let ax = x / l, ay = y / l; const g = this.gp(); if (g && !x && !y) { const u = dead(g.axes[0] ?? 0), v = dead(-(g.axes[1] ?? 0)); if (u || v) { ax = u; ay = v; } } return [ax, ay];
  }
  private gp() { try { return navigator.getGamepads?.().find((g) => g && g.connected) ?? null; } catch { return null; } }
  /** 每帧开头问一次手柄。at 是眼下的场合；换了场合还按着不放的键不算新按 */
  poll(dt: number, at: keyof typeof PAD) {
    const g = this.gp(); this.padHit.clear(); if (!g && !this.padDown.size) return; const [x = 0, y = 0, rx = 0, ry = 0] = g?.axes ?? [], now = new Set<number>(); g?.buttons.forEach((b, i) => { if (i < 20 && b.pressed) now.add(i); }); [-y, y, -x, x].forEach((v, i) => { if (v > 0.6) now.add(20 + i); });
    const send = (type: string, code: string, repeat = false) => dispatchEvent(new KeyboardEvent(type, { code, key: code, repeat, cancelable: true })); for (const [i, c] of this.padKey) if (!now.has(i)) { this.padKey.delete(i); send('keyup', c); }
    for (const i of now) if (!this.padDown.has(i)) { this.padHit.add(i); const c = PAD[at][i]; if (!c) continue; if (at === 'sail' && i >= 20) { this.hit.add(c); continue; } /* 前推换挡只算一下，不占住转舵 */ this.padRep = 0.4; this.padKey.set(i, c); send('keydown', c); }
    if (at === 'menu' && (this.padRep -= dt) <= 0) { this.padRep = 0.12; for (const c of this.padKey.values()) if (c.startsWith('Arrow')) send('keydown', c, true); } if (at === 'sail') { this.dragX += dead(rx) * 640 * dt; this.dragY += dead(ry) * 420 * dt; } this.padDown = now;
  }
  sail(): SailInput {
    const t = this.ui().touch, touch = this.ui().isTouch, [x, y] = this.axis(); if (this.pressed('KeyW', 'ArrowUp')) this.gear = shiftGear(this.gear, 1); if (this.pressed('KeyS', 'ArrowDown')) this.gear = shiftGear(this.gear, -1); void y;
    const steer = Math.abs(t.steer) > 0.02 ? t.steer : x; if (touch) { if (t.look && (t.look[0] || t.look[1])) { this.dragX += t.look[0]; this.dragY += t.look[1]; t.look = [0, 0]; } if (t.pinch) { this.wheel += t.pinch; t.pinch = 0; } this.gear = t.throttle; return { throttle: t.throttle, steer }; } if (this.pressed('KeyX')) this.gear = 0; return { throttle: this.gear, steer, anchor: this.held('KeyX') };
  }
  /** 换挡后同步触屏油门，自动航行、靠港用 */
  setGear(v: number) { this.gear = v; this.ui().touch.throttle = v; }
  stopGear() { this.setGear(GEARS[1]); }
  /** 抛竿态：转向、深浅、蓄力 */
  cast(): { x: number; y: number; hold: boolean } { const t = this.ui().touch, [x, y] = this.axis(); return { x: Math.abs(t.steer) > 0.02 ? t.steer : Math.abs(t.lean[0]) > 0.05 ? t.lean[0] : x, y: Math.abs(t.lean[1]) > 0.35 ? t.lean[1] : y, hold: t.reel || this.held('Space', 'KeyJ') || !!(this.btn & 1) || !!this.gp()?.buttons[0]?.pressed }; }
  /** 搏鱼态。strike 与 skill 为锁存值，模拟步进后调用 ate() */
  fight(s: FightState): FightInput {
    const u = this.ui(), t = u.touch, now = performance.now() / 1000; let [x, y] = this.axis(); if (t.lean[0] || t.lean[1]) { x = t.lean[0]; y = t.lean[1]; } else if (u.settings.mouseLean && !u.isTouch && !x && !y) { const m = Math.hypot(this.mx, this.my), k = m < 0.18 ? 0 : Math.min(1, (m - 0.18) / 0.5) / m; x = this.mx * k; y = this.my * k; }
    if (t.strike) { this.strikeT = t.strikeAt || now; t.strike = false; } if (t.skill) { this.skill = t.skill; t.skill = 0; } const g = this.gp();
    if (this.padHit.has(0)) this.strikeT = now; for (const [b, k] of [[2, 1], [3, 2], [1, 3], [4, 4], [5, 5]] as const) if (this.padHit.has(b)) this.skill = k;
    const rt = g?.buttons[7]?.value ?? 0, lt = g?.buttons[6]?.value ?? 0, last = this.order[this.order.length - 1]; let reel = t.reel || last === 'reel' || rt > 0.1, give = t.give || last === 'give' || lt > 0.1; if (reel && give) { if (last === 'reel') give = false; else reel = false; }
    if (u.settings.hold && autoStrike(s, !!t.held || this.held('Space'), this.mem)) this.strikeT = now;
    const age = this.strikeT > 0 ? now - this.strikeT : 0; if (age > 0.25 && (this.strikeT < this.askT || now - this.askT > 1)) this.strikeT = -1; this.askT = now; /* 顿在一帧长卡里按下的，照样算数 */ const strike = this.strikeT > 0;
    return { lean: [x, y], reel, give, amt: t.reel || t.give ? t.amt : rt > 0.1 ? 0.35 + 0.65 * rt : lt > 0.1 ? 0.35 + 0.65 * lt : 1, strike, strikeAge: strike ? clamp(age, 0, 0.1) : 0, skill: this.skill, bait: t.bait || this.held('KeyC') || !!g?.buttons[12]?.pressed };
  }
  ate() { this.strikeT = -1; this.skill = 0; }
}
const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
