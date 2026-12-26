// 输入合成：键鼠与触屏合并成「开船」「抛竿」「搏鱼」三种输入。边沿动作（顿、技能）先锁存，模拟真正吃到才清。
import { clamp } from '../core/math';
import type { FightInput } from '../sim/fight/api';
import type { UiApi } from '../ui/api';
import { autoStrike } from '../ui/touch';
import type { FightState } from '../sim/fight/api';
import { GEARS, shiftGear } from '../world/sail';
import type { SailInput } from '../world/api';

const SKILL: Record<string, 1 | 2 | 3 | 4 | 5> = { KeyQ: 1, KeyE: 2, KeyR: 3, KeyF: 4, KeyX: 5, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5 };
export class Input {
  private keys = new Set<string>(); private hit = new Set<string>(); private btn = 0; private strikeT = -1; private skill: 0 | 1 | 2 | 3 | 4 | 5 = 0; private mem = { last: -9 }; private order: ('reel' | 'give')[] = [];
  /** 鼠标：归一化位置（中心为 0）与本帧拖动量（像素） */
  mx = 0; my = 0; dragX = 0; dragY = 0; wheel = 0; gear = 0; mode: 'sail' | 'cast' | 'fight' | 'none' = 'none';
  /** 最近一次用的是手柄 */ pad = false; private padPrev: boolean[] = [];
  constructor(private ui: () => UiApi, canvas: HTMLElement) {
    addEventListener('keydown', (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); this.hit.add(e.code); this.edge(e.code); });
    addEventListener('keyup', (e: KeyboardEvent) => { this.keys.delete(e.code); this.drop(e.code); });
    addEventListener('blur', () => this.release());
    canvas.addEventListener('pointerdown', (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; this.btn |= 1 << e.button; if (this.mode === 'fight') { if (e.button === 0) this.push('reel'); if (e.button === 2) this.push('give'); if (e.button === 1) this.strikeT = performance.now() / 1000; } });
    addEventListener('pointerup', (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; this.btn &= ~(1 << e.button); if (e.button === 0) this.pull('reel'); if (e.button === 2) this.pull('give'); });
    addEventListener('pointermove', (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; this.mx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); this.my = clamp(1 - (e.clientY / innerHeight) * 2, -1, 1); if (this.btn & 5) { this.dragX += e.movementX; this.dragY += e.movementY; } });
    addEventListener('wheel', (e: WheelEvent) => { if (!this.ui().modal) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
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
    const x = +this.held('KeyD', 'ArrowRight') - +this.held('KeyA', 'ArrowLeft'), y = +this.held('KeyW', 'ArrowUp') - +this.held('KeyS', 'ArrowDown'), l = Math.hypot(x, y) || 1; let ax = x / l, ay = y / l; const g = this.gp(); if (g && !x && !y) { const u = dead(g.axes[0] ?? 0), v = dead(-(g.axes[1] ?? 0)); if (u || v) { ax = u; ay = v; this.pad = true; } } return [ax, ay];
  }
  private gp() { try { return navigator.getGamepads?.().find((g) => g && g.connected) ?? null; } catch { return null; } }
  private padEdge(i: number) { const g = this.gp(), d = !!g?.buttons[i]?.pressed, was = this.padPrev[i] ?? false; this.padPrev[i] = d; return d && !was; }
  sail(): SailInput {
    const t = this.ui().touch, touch = this.ui().isTouch, [x, y] = this.axis(); if (this.pressed('KeyW', 'ArrowUp')) this.gear = shiftGear(this.gear, 1); if (this.pressed('KeyS', 'ArrowDown')) this.gear = shiftGear(this.gear, -1); void y;
    const steer = Math.abs(t.steer) > 0.02 ? t.steer : x; if (touch) { this.gear = t.throttle; return { throttle: t.throttle, steer }; } if (this.pressed('KeyX')) this.gear = 0; return { throttle: this.gear, steer, anchor: this.held('KeyX') };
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
    if (g) { if (this.padEdge(0)) { this.strikeT = now; this.pad = true; } for (const [b, k] of [[2, 1], [3, 2], [1, 3], [4, 4], [5, 5]] as const) if (this.padEdge(b)) this.skill = k; }
    const rt = g?.buttons[7]?.value ?? 0, lt = g?.buttons[6]?.value ?? 0, last = this.order[this.order.length - 1]; let reel = t.reel || last === 'reel' || rt > 0.1, give = t.give || last === 'give' || lt > 0.1; if (reel && give) { if (last === 'reel') give = false; else reel = false; }
    if (u.settings.hold && autoStrike(s, !!t.held || this.held('Space'), this.mem)) this.strikeT = now;
    const age = this.strikeT > 0 ? now - this.strikeT : 0; if (age > 0.25) this.strikeT = -1; const strike = this.strikeT > 0;
    return { lean: [x, y], reel, give, amt: t.reel || t.give ? t.amt : rt > 0.1 ? 0.35 + 0.65 * rt : lt > 0.1 ? 0.35 + 0.65 * lt : 1, strike, strikeAge: strike ? clamp(age, 0, 0.1) : 0, skill: this.skill, bait: t.bait || this.held('KeyC') || !!g?.buttons[12]?.pressed };
  }
  ate() { this.strikeT = -1; this.skill = 0; }
}
const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
