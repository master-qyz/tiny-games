// 按键接上规则：在新玩法里「松手」就是甩竿，所以开局那一按、来电、切走、系统抢手势，都不许变成一竿。接法照 sea/main.ts。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../sea/input';
import { F, sea } from '../sea/measure';

type Fn = (e: unknown) => void;
class Fake { on = new Map<string, Fn[]>(); style: Record<string, string> = {}; hidden = false; addEventListener(k: string, f: Fn) { this.on.set(k, [...(this.on.get(k) ?? []), f]); } setPointerCapture() { /* 用不着 */ } hasPointerCapture() { return true; } focus() { /* 用不着 */ } fire(k: string, e: object) { for (const f of this.on.get(k) ?? []) f({ type: k, preventDefault() { /* 用不着 */ }, target: null, buttons: 1, button: 0, touches: [], ...e }); } }
let win: Fake, el: Fake; beforeEach(() => { win = new Fake(); el = new Fake(); vi.stubGlobal('window', win); vi.stubGlobal('document', new Fake()); vi.stubGlobal('matchMedia', () => ({ matches: true })); vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('innerHeight', 700); vi.stubGlobal('navigator', {}); }); afterEach(() => { vi.unstubAllGlobals(); });
/** 一局：live 之前规则照走、手不算数；第一下点哪儿都算「出海」 */
const game = () => {
  const i = new Input(el as unknown as HTMLElement), g = sea(3, 30, -60), seen: string[] = []; g.s.fish.length = 0; g.stream = () => {}; let live = false; i.onAny = () => { if (live) return; live = true; i.spend(); };
  const run = (secs: number) => { for (let n = 0; n < secs / F; n++) { const o = i.poll(); g.tick(F, live ? { ...o } : { x: 0, y: 0, reel: false }); for (const e of g.ev) if (['charge0', 'cast'].includes(e.k)) seen.push(e.k); if (g.s.cast.phase !== 'charge') i.idle(); } return seen.splice(0); }, at = (k: string, id: number, x: number, y = 600, type = 'touch') => (win.on.has(k) && !el.on.has(k) ? win : el).fire(k, { pointerId: id, pointerType: type, clientX: x, clientY: y }); run(1); return { i, s: g.s, run, at };
};
describe('只有他自己松的手才算甩', () => {
  it('点「出海」那一下，点哪儿、按多久、用什么按，都不会甩出去；抬了手再按才蓄力', () => {
    for (const x of [300, 700, 900]) for (const type of ['touch', 'mouse']) for (const hold of [0.05, 1.2]) { const { run, at } = game(); at('pointerdown', 7, x, 400, type); expect(run(hold)).toEqual([]); at('pointermove', 7, x + 30, 400, type); at('pointerup', 7, x + 30, 400, type); expect(run(1), `${type} 点在 ${x}`).toEqual([]); at('pointerdown', 8, 900, 600, type); expect(run(0.5)).toEqual(['charge0']); at('pointerup', 8, 900, 600, type); expect(run(0.3)).toEqual(['cast']); }
    const { run } = game(), key = (k: string) => win.fire(k, { code: 'Space', key: ' ' }); key('keydown'); expect(run(0.6)).toEqual([]); key('keyup'); expect(run(0.6)).toEqual([]); key('keydown'); expect(run(0.4)).toEqual(['charge0']);
  });
  it('蓄着力来电、切走、系统抢手势：这一竿作废，回来再按照样灵', () => { for (const why of ['blur', 'pointercancel', 'pagehide'] as const) { const { s, run, at } = game(); at('pointerdown', 1, 300); at('pointerup', 1, 300); run(0.3); at('pointerdown', 2, 900); expect(run(0.7)).toEqual(['charge0']); if (why === 'pointercancel') at(why, 2, 900); else win.fire(why, {}); expect(run(0.5), why).toEqual([]); expect([s.cast.phase, s.rope.tail]).toEqual(['idle', 'none']); at('pointerup', 2, 900); run(0.2); at('pointerdown', 3, 900); expect(run(0.5)).toEqual(['charge0']); at('pointerup', 3, 900); expect(run(0.2)).toEqual(['cast']); } });
  it('拇指滑远了就不甩；别的指头碰一下，不抢拇指的活', () => { const { s, run, at } = game(); at('pointerdown', 1, 300); at('pointerup', 1, 300); run(0.3); at('pointerdown', 2, 900); run(0.4); at('pointerdown', 3, 650, 250); at('pointerup', 3, 650, 250); run(0.1); expect(s.cast.phase, '还蓄着').toBe('charge'); at('pointermove', 2, 720, 480); run(0.1); expect(s.cast.phase).toBe('idle'); at('pointerup', 2, 720, 480); expect(run(0.5)).toEqual([]); });
});
