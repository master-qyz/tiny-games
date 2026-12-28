// 手感样片的触屏：iPad、iPhone 的手指编号常常是负的大数，不能拿编号的正负当「按没按」（线上那版因此在 iPad 上大键全没反应）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../ride/input';

type Fn = (e: unknown) => void;
class Fake { on = new Map<string, Fn[]>(); style: Record<string, string> = {}; hidden = false; addEventListener(k: string, f: Fn) { this.on.set(k, [...(this.on.get(k) ?? []), f]); } setPointerCapture() { /* 用不着 */ } hasPointerCapture() { return true; } focus() { /* 用不着 */ } fire(k: string, e: object) { for (const f of this.on.get(k) ?? []) f({ type: k, preventDefault() { /* 用不着 */ }, target: null, buttons: 1, button: 0, ...e }); } }
let win: Fake, el: Fake, now = 0;
beforeEach(() => { win = new Fake(); el = new Fake(); now = 1000; vi.stubGlobal('window', win); vi.stubGlobal('document', new Fake()); vi.stubGlobal('matchMedia', () => ({ matches: true })); vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('innerHeight', 700); vi.stubGlobal('navigator', {}); vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const make = () => new Input(el as unknown as HTMLElement), send = (k: string, id: number, x: number, pointerType = 'touch') => { const e = { pointerId: id, pointerType, clientX: x, clientY: 600 }; (win.on.has(k) && !el.on.has(k) ? win : el).fire(k, e); };

describe('手指编号是什么都一样', () => {
  for (const base of [1, 0, 2147483000, -1, -1436788213, -2147483648]) {
    it(`编号从 ${base} 起：右边按下就拉、抬手就放；两只手一起、狂点都不丢`, () => {
      const i = make(); send('pointerdown', base, 850); expect(i.poll().hold).toBe(true); expect(i.poll().hold).toBe(true); send('pointerup', base, 850); expect(i.poll().hold).toBe(false);
      send('pointerdown', base + 1, 100); send('pointermove', base + 1, 170); send('pointerdown', base + 2, 900); const o = i.poll(); expect([o.steer, o.hold]).toEqual([1, true]); send('pointerup', base + 1, 170); { const q = i.poll(); expect([q.steer, q.hold]).toEqual([0, true]); } send('pointerup', base + 2, 900); expect(i.poll().hold).toBe(false);
      let n = 0, was = false; for (let k = 0; k < 20; k++) { send('pointerdown', base + 3 + k, 850); send('pointerup', base + 3 + k, 850); for (let j = 0; j < 3; j++) { const h = i.poll().hold; if (h && !was) n++; was = h; } } expect(n).toBe(20);
    });
    it(`编号从 ${base} 起：点一下左边的鱼算按一下；按住鱼不动算一直拉；切走一定松开`, () => {
      const i = make(); send('pointerdown', base, 300); now += 90; send('pointerup', base, 300); expect([i.poll().hold, i.poll().hold]).toEqual([true, false]);
      send('pointerdown', base + 1, 300); now += 400; expect(i.poll().hold).toBe(true); win.fire('blur', {}); const o = i.poll(); expect([o.hold, o.cancel, o.steer]).toEqual([false, true, 0]);
    });
  }
});

describe('平板上手掌搁着、系统抢手势', () => {
  it('手掌先搁在右半边：大键照样按得动、一抬就松', () => {
    const i = make(), at = (k: string, id: number, x: number, y: number) => (win.on.has(k) && !el.on.has(k) ? win : el).fire(k, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y }); at('pointerdown', -9, 980, 200); expect(i.poll().hold).toBe(true); at('pointerdown', -8, 900, 620); at('pointerup', -8, 900, 620); expect(i.poll().hold, '拇指抬起就是松手').toBe(false);
    let n = 0, was = false; for (let k = 0; k < 6; k++) { at('pointerdown', k, 900, 620); at('pointerup', k, 900, 620); for (let j = 0; j < 3; j++) { const h = i.poll().hold; if (h && !was) n++; was = h; } } expect(n).toBe(6);
    at('pointerdown', 50, 900, 620); expect(i.poll().hold).toBe(true); at('pointerdown', 51, 560, 300); at('pointerup', 51, 560, 300); expect(i.poll().hold, '按着大键时别的指头碰一下不算松').toBe(true);
  });
  it('手掌先搁在左半边：左拇指照样推得动方向，也不会变成按大键', () => { const i = make(); send('pointerdown', -9, 30); send('pointerdown', -8, 200); send('pointermove', -8, 280); const o = i.poll(); expect([o.steer, o.hold]).toEqual([1, false]); });
  it('系统把手指抢走，不当成玩家松手', () => { const i = make(); send('pointerdown', -5, 900); expect(i.poll().hold).toBe(true); send('pointercancel', -5, 900); const o = i.poll(); expect([o.hold, o.cancel]).toEqual([false, true]); });
  it('点开始那一下，点哪边都不会甩竿', () => { for (const x of [300, 800]) { const i = make(); i.onAny = () => { i.eat(); i.onAny = null; }; send('pointerdown', -3, x); i.poll(); now += 90; send('pointerup', -3, x); for (let k = 0; k < 4; k++) expect(i.poll().hold).toBe(false); send('pointerdown', -2, 300); now += 400; i.poll(); expect(i.poll().hold, '按住左边的鱼也算拉').toBe(true); send('pointerup', -2, 300); } });
  const touch = (i: Input) => ({ i, at: (k: string, id: number, x: number, y: number) => (win.on.has(k) && !el.on.has(k) ? win : el).fire(k, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y }), taps: (id: number, x: number, y: number, n: number) => { let c = 0, was = i.poll().hold; for (let k = 0; k < n; k++) { (el.fire('pointerdown', { pointerId: id + k, pointerType: 'touch', clientX: x, clientY: y })); for (let j = 0; j < 3; j++) { const h = i.poll().hold; if (h && !was) c++; was = h; } now += 120; win.fire('pointerup', { pointerId: id + k, pointerType: 'touch', clientX: x, clientY: y }); for (let j = 0; j < 3; j++) was = i.poll().hold; now += 200; } return c; } });
  it('左手点开始后一直搁着不动：大键照样下下都灵', () => { const { i, at, taps } = touch(make()); i.onAny = () => { i.eat(); i.onAny = null; }; at('pointerdown', -100, 200, 500); now += 900; for (let k = 0; k < 5; k++) expect(i.poll().hold).toBe(false); expect(taps(-90, 900, 600, 8)).toBe(8); at('pointermove', -100, 270, 500); expect(i.poll().steer, '搁着的左手推起来也管用').toBe(1); });
  it('拇指按着右边中间，别的指头蹭一下离开：不算松手', () => { const { i, at } = touch(make()); at('pointerdown', 1, 700, 350); now += 600; expect(i.poll().hold).toBe(true); at('pointerdown', 2, 800, 200); now += 90; at('pointerup', 2, 800, 200); for (let k = 0; k < 4; k++) expect(i.poll().hold).toBe(true); at('pointerup', 1, 700, 350); expect(i.poll().hold).toBe(false); });
  it('拇指按着大键，掌根落到右下角：拇指一松就是松手', () => { const { i, at, taps } = touch(make()); at('pointerdown', 1, 900, 600); now += 600; i.poll(); at('pointerdown', 2, 985, 690); now += 600; expect(i.poll().hold).toBe(true); at('pointerup', 1, 900, 600); expect(i.poll().hold).toBe(false); expect(taps(10, 900, 600, 5), '掌根还压着，再点也都灵').toBe(5); });
  it('掌根压着右下角，拇指在右边中间点：下下都灵', () => { const { i, at, taps } = touch(make()); at('pointerdown', 1, 985, 690); now += 900; i.poll(); at('pointerdown', 2, 700, 350); now += 100; at('pointerup', 2, 700, 350); i.poll(); expect(i.poll().hold).toBe(false); expect(taps(10, 700, 350, 5)).toBe(5); });
  it('直接按屏幕上的大箭头，就是往那边推；箭头不在时那儿还是大键', () => { const { i, at } = touch(make()); i.way = { x: 720, y: 420, w: 120, h: 70, dir: 1 }; at('pointerdown', 1, 700, 400); { const o = i.poll(); expect([o.steer, o.hold]).toEqual([1, false]); } at('pointerdown', 2, 900, 600); { const o = i.poll(); expect([o.steer, o.hold], '另一根按着大键').toEqual([1, true]); } at('pointerup', 1, 700, 400); { const o = i.poll(); expect([o.steer, o.hold]).toEqual([0, true]); } at('pointerup', 2, 900, 600); i.way = null; i.poll(); at('pointerdown', 3, 700, 400); expect(i.poll().hold).toBe(true); });
});
