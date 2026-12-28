/** 攻击键上的滑动：点按、按住照常出手；上滑跳、左滑闪；滑住、收回、再滑；一次按压里先攻后跳；挪拇指不误触发 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { const m = new Map<string, string>(), any = globalThis as Record<string, unknown>; any.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; });
import { flickOf, SWIPE, Swiper, swipeProps } from '../src/client/ui/hud/swipe';

/** 一根手指：log 记下按键收到的动作，go(dx, dy, 毫秒) 匀速挪过去 */
function finger(k = 1, again = true) {
  const log: string[] = [], s = new Swiper({ attack: d => log.push(d ? '攻' : '收'), rest: () => log.push('停'), flick: (f, d) => log.push((f === 'jump' ? '跳' : '闪') + (d ? '' : '止')), again: () => again }); let x = 100, y = 100, t = 0;
  const wait = (ms: number) => { t += ms; vi.advanceTimersByTime(ms); };
  return { s, log, wait, down: () => s.down(x, y, t, k), up: (ok = true) => s.up(ok), say: () => log.splice(0).join(' '), go: (dx: number, dy: number, ms = 60) => { const n = Math.max(1, Math.round(ms / 10)); for (let i = 0; i < n; i++) { wait(ms / n); x += dx / n; y += dy / n; s.move(x, y, t); } } };
}
beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });

describe('方向', () => {
  it('以主轴论，斜左上归到更近的一边；朝下、朝右、走得不够远都不算', () => {
    expect(flickOf(30, 0, 26)).toBe('jump'); expect(flickOf(0, 30, 26)).toBe('dodge'); expect(flickOf(30, 28, 26)).toBe('jump'); expect(flickOf(28, 30, 26)).toBe('dodge');
    expect(flickOf(-40, -40, 26)).toBeNull(); expect(flickOf(-40, 10, 26)).toBeNull(); expect(flickOf(25, 25, 26)).toBeNull();
  });
});
describe('普攻不迟钝', () => {
  it('按住不动，五十毫秒内出手；松开收手', () => { const f = finger(); f.down(); f.wait(SWIPE.look); expect(f.say()).toBe('攻'); f.wait(2000); expect(f.say()).toBe(''); f.up(); expect(f.say()).toBe('收'); expect(SWIPE.look).toBeLessThanOrEqual(50); });
  it('极快地点一下也出一次手', () => { const f = finger(); f.down(); f.wait(15); f.up(); expect(f.say()).toBe('攻 收'); f.wait(500); expect(f.say()).toBe(''); });
  it('手抖几个像素照样立即出手；慢吞吞往上挪的，最多等到 wait', () => { const f = finger(); f.down(); f.go(2, -3, 40); f.wait(10); expect(f.say()).toBe('攻'); f.up(); f.say(); f.down(); f.go(0, -8, 40); f.wait(20); expect(f.say()).toBe(''); f.wait(SWIPE.wait); expect(f.say()).toBe('攻'); });
  it('画面卡过一下、定时器晚到：先等排在后头的挪动进来，再定出不出手', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0), f = finger(); f.down(); now.mockReturnValue(200); vi.advanceTimersByTime(SWIPE.look); expect(f.say()).toBe(''); f.s.move(100, 60, 200); vi.advanceTimersByTime(20); expect(f.say()).toBe('跳'); f.up(); f.say();
    now.mockReturnValue(300); f.down(); now.mockReturnValue(500); vi.advanceTimersByTime(SWIPE.look + 1); expect(f.say()).toBe('攻'); now.mockRestore();
  });
  it('画面卡住几百毫秒，迟到的挪动照手指动的时刻算：上滑不被吞掉', () => {
    const on = new Map<string, (e: unknown) => void>(), log: string[] = []; vi.stubGlobal('window', { addEventListener: (k: string, f: (e: unknown) => void) => on.set(k, f), removeEventListener: (k: string) => on.delete(k) }); vi.stubGlobal('innerWidth', 844); vi.stubGlobal('innerHeight', 390);
    const el = { setPointerCapture() {}, classList: { add() {}, remove() {} }, addEventListener() {}, removeEventListener() {} }, at = (y: number, timeStamp: number) => ({ pointerId: 7, clientX: 700, clientY: y, timeStamp, currentTarget: el, preventDefault() {}, stopPropagation() {} }), clock = vi.spyOn(performance, 'now');
    const p = swipeProps(new Swiper({ attack: d => log.push(d ? '攻' : '收'), rest: () => log.push('停'), flick: (f, d) => log.push(f + (d ? '' : '止')) }));
    clock.mockReturnValue(1000); p.onPointerDown(at(285, 990)); clock.mockReturnValue(1012); on.get('pointermove')!(at(262, 1005)); clock.mockReturnValue(1500); on.get('pointermove')!(at(250, 1040)); expect(log.join()).toBe('jump'); clock.mockRestore(); vi.unstubAllGlobals();
  });
  it('按住期间拇指慢慢挪位、来回晃，不误跳误闪', () => { const f = finger(); f.down(); f.wait(100); for (let i = 0; i < 12; i++) f.go(i % 4 < 2 ? -7 : 7, i % 3 ? -6 : 6, 220); for (let i = 0; i < 10; i++) f.go(-6, -8, 400); expect(f.say()).toBe('攻'); });
});
describe('跳与闪', () => {
  it('一上手就滑：只跳不出手', () => { const f = finger(); f.down(); f.go(0, -40, 80); expect(f.say()).toBe('跳'); f.up(); expect(f.say()).toBe('跳止'); });
  it('往左滑是闪', () => { const f = finger(); f.down(); f.go(-40, -6, 90); expect(f.say()).toBe('闪'); f.up(); expect(f.say()).toBe('闪止'); });
  it('往上滑住不放等于一直按着跳，越滑越远也不断', () => { const f = finger(); f.down(); f.go(0, -40, 80); f.wait(3000); f.go(4, -60, 300); f.wait(1000); f.go(20, 0, 200); expect(f.say()).toBe('跳'); f.up(); expect(f.say()).toBe('跳止'); });
  it('先攻击再接跳、接闪：先停手，抬手时不再补一刀', () => { const f = finger(); f.down(); f.wait(400); f.go(0, -34, 70); expect(f.say()).toBe('攻 停 跳'); f.go(0, 34, 70); expect(f.say()).toBe('跳止'); f.go(-34, 0, 70); expect(f.say()).toBe('闪'); f.up(); expect(f.say()).toBe('闪止'); });
  it('收回中间就能再来，不必抬手；停住则接着普攻', () => { const f = finger(); f.down(); f.go(0, -40, 70); f.go(0, 34, 60); f.go(0, -34, 60); expect(f.say()).toBe('跳 跳止 跳'); f.go(0, 36, 60); expect(f.say()).toBe('跳止'); f.wait(SWIPE.again); expect(f.say()).toBe('攻'); f.up(); expect(f.say()).toBe('收'); });
  it('手里是要投的东西：收回来不接着瞄', () => { const f = finger(1, false); f.down(); f.go(0, -40, 70); f.go(0, 36, 60); f.wait(600); f.up(); expect(f.say()).toBe('跳 跳止'); });
  it('阈值跟着界面放大', () => { const f = finger(1.5); f.down(); f.wait(60); f.go(0, -30, 60); expect(f.say()).toBe('攻'); f.go(0, -12, 30); expect(f.say()).toBe('停 跳'); });
  it('被系统打断：按着的放开，没出的手作罢，瞄着的不投', () => { const f = finger(); f.down(); f.up(false); f.wait(300); expect(f.say()).toBe(''); f.down(); f.wait(100); f.up(false); expect(f.say()).toBe('攻 停'); f.down(); f.go(0, -40, 60); f.up(false); expect(f.say()).toBe('跳 跳止'); });
});
