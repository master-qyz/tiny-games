import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cellAt, choices, houseFocus, PalmPress, partCmd, tray } from '../src/client/input/attach';
import { pickFocus } from '../src/client/input/focus';
import type { Ctx } from '../src/client/contract';
import type { CEnt } from '../src/client/state';
import type { AttachView } from '../src/shared/data/attach';
import type { EntView } from '../src/shared/protocol';

const hand = ['dewmoth', 'leafox', 'pebblehog', 'voltel', 'magnetoad', 'cindercub'].map((sp, i) => ({ sp, uid: String(i) }));
const a: AttachView = { hand, palm: '0', home: {}, on: { wing: [{ ...hand[0], uid: '6' }] }, aim: { id: 7, uid: '1', auto: true } };
const v: EntView = { id: 7, k: 'bld', def: 'well', x: 1, y: 0, z: 0, rot: 0 };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe('仅在附身场', () => {
  it('踩在灯脚边，转身也不会把再来一次切成放进瓜里', () => {
    const ent = (v: EntView): CEnt => ({ ...v, v, anim: 'idle', hpr: 1, speed: 0, buf: [], born: 0, rev: 1 });
    const lamp = ent({ ...v, def: 'lamp_paper', hosts: [hand[0]] });
    const melon = ent({ ...v, id: 8, x: 2.8, z: .1, k: 'plot', def: 'pumpkin', data: { g: 1 } });
    const ctx = { store: { now: () => 0, ents: new Map([[7, lamp], [8, melon]]), vit: { value: { attach: a } } } } as unknown as Ctx;
    expect(pickFocus(ctx, 1.04, 0, .08, 0, 1, .7, lamp, null)).toBe(lamp);
    expect(pickFocus(ctx, 2.4, 0, .08, 1, 0, 1.57, lamp, null)).toBe(melon);
    lamp.v.hosts = [];
    expect(pickFocus(ctx, 1.62, .01, .04, -.12, .99, 1.5, lamp, null)).toBe(lamp);
    expect(pickFocus(ctx, 2.4, 0, .08, 1, 0, 1.57, lamp, null)).toBe(melon);
  });
  it('小院只用灵兽条换兽，按住附身键也只触发一次放入', () => {
    vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('innerWidth', 844); vi.stubGlobal('innerHeight', 390);
    const state = { ...a, tour: 'free' as const }, tap = vi.fn(), send = vi.fn(), p = new PalmPress(() => state, send, tap);
    p.begin(performance.now(), 770, 210, false); vi.advanceTimersByTime(800);
    expect(p.menu.value).toBeNull(); p.end(performance.now(), false);
    expect(tap).toHaveBeenCalledTimes(1); expect(send).not.toHaveBeenCalled();
    expect(houseFocus({ ...v, hosts: [hand[0]] }, state)?.acts.map(q => q.act)).toEqual(['knock']);
  });
  it('轻点一次，220 毫秒弹出，滑动松手只换兽或叫回，取消不出手', () => {
    vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('innerWidth', 360); vi.stubGlobal('innerHeight', 720);
    const send = vi.fn(), tap = vi.fn(), press = new PalmPress(() => a, send, tap);
    const down = (ms: number) => { press.begin(performance.now(), 280, 500, false); vi.advanceTimersByTime(ms); };
    down(219); expect(press.menu.value).toBeNull(); press.end(performance.now(), false);
    down(220); const t = press.menu.value!; expect(t.cols).toBe(6);
    press.move(t.left + 70, t.top + 20); press.end(performance.now(), false);
    expect(send).toHaveBeenCalledWith({ c: 'palm', uid: '1' });
    down(300); press.move(t.left + 20, t.top + 69); press.end(performance.now(), false);
    expect(send).toHaveBeenCalledWith({ c: 'detach', uid: '6', from: 'wing' });
    down(500); press.cancel(); press.end(performance.now(), false); expect(tap).toHaveBeenCalledTimes(1); expect(send).toHaveBeenCalledTimes(2);
  });
  it('锁鼠时按原位的左右位移换兽，另一根手指松开不抢这一按', () => {
    vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('innerWidth', 1280); vi.stubGlobal('innerHeight', 720);
    vi.stubGlobal('document', { pointerLockElement: {} });
    const send = vi.fn(), tap = vi.fn(), p = new PalmPress(() => a, send, tap);
    p.begin(performance.now()); vi.advanceTimersByTime(220);
    expect(p.move(80, 20, false)).toBe(false); p.end(performance.now(), false);
    expect(p.menu.value).not.toBeNull();
    expect(p.move(54, 0, true, true)).toBe(true); p.end(performance.now());
    expect(send).toHaveBeenCalledWith({ c: 'palm', uid: '1' }); expect(tap).not.toHaveBeenCalled();
    p.begin(performance.now()); vi.advanceTimersByTime(300); p.end(performance.now());
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('长按中途离开试玩，松手不再发送指令', () => {
    vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
    let mode: AttachView | undefined = a;
    const send = vi.fn(), tap = vi.fn(), p = new PalmPress(() => mode, send, tap);
    p.begin(performance.now(), 220, 410, false); vi.advanceTimersByTime(240);
    const t = p.menu.value!; p.move(t.left + 15, t.top + 15); mode = undefined; p.end(performance.now(), false);
    expect(p.menu.value).toBeNull(); expect(send).not.toHaveBeenCalled(); expect(tap).not.toHaveBeenCalled();
  });
  it('忙帧里指针事件先于计时器送达，仍按实际经过的时间选中', () => {
    vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('innerWidth', 800); vi.stubGlobal('innerHeight', 400);
    const send = vi.fn(), tap = vi.fn(), p = new PalmPress(() => a, send, tap);
    p.begin(performance.now() - 240, 400, 300, false);
    const t = tray(choices(a), 800, 400, 400, 300);
    expect(p.move(t.left + 62, t.top + 20)).toBe(true); p.end(performance.now(), false);
    vi.runAllTimers(); expect(p.menu.value).toBeNull(); expect(tap).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledExactlyOnceWith({ c: 'palm', uid: '1' });
  });
  it('部位轮换、点中同一只交回自动、最后一只上锁', () => {
    const e: EntView = { ...v, k: 'raider', parts: hand.slice(0, 3).map(r => ({ ...r, slot: 'armor', crack: 0 })) };
    expect(partCmd(e, a)).toEqual({ c: 'part', id: 7, uid: '2' });
    expect(partCmd(e, { ...a, aim: { id: 7, uid: '2', auto: false } })).toMatchObject({ uid: '0' });
    expect(partCmd(e, a, '1')).toMatchObject({ uid: '1' });
    expect(partCmd(e, { ...a, aim: { ...a.aim!, auto: false } }, '1')).toMatchObject({ uid: null });
    expect(partCmd({ ...e, parts: [{ ...e.parts![0], last: true }] }, a)).toBeUndefined();
  });
  it('井边预告取掌心，住进去后取屋主，熟瓜地可敲', () => {
    expect(houseFocus(v, a)).toMatchObject({ label: '甘霖井', note: '井上聚起一朵云，把旁边的地都浇透', acts: [] });
    expect(houseFocus({ ...v, hosts: [hand[1]] }, a)).toMatchObject({ label: '旋叶井', acts: [{ act: 'knock' }, { act: 'detach', hold: true }] });
    expect(houseFocus({ ...v, k: 'plot', def: 'pumpkin', hosts: [hand[2]] }, a)?.label).toBe('山君瓜');
  });
  it('横竖与平板的选兽格不越界，松手只落在一格', () => {
    for (const [w, h] of [[320, 640], [667, 375], [1024, 768]]) {
      const t = tray(choices(a), w, h, w - 40, h - 100);
      for (let i = 0; i < t.list.length; i++) for (const j of [1, 53]) {
        const x = t.left + 54 * (i % t.cols) + j, y = t.top + 54 * Math.floor(i / t.cols) + j;
        expect(x).toBeLessThan(w); expect(y).toBeLessThan(h); expect(cellAt(t, x, y)).toBe(i);
      }
    }
  });
  it('独立跳闪、附身、三部位与四位幻技的圆触区互不相交', () => {
    const css = readFileSync(new URL('../src/client/ui/hud/attach.css', import.meta.url), 'utf8');
    const px = (k: string) => Number(css.match(new RegExp('--' + k + ':(-?\\d+)px'))![1]);
    for (const short of [false, true]) {
      const dots = [[0, 0, px('ra')], [0, -px('ri'), px('kj') / 2], [-px('ri'), 0, px('kj') / 2], [px('sdx'), px('sdy'), 23]];
      for (const k of ['n-weapon', 'n-wing', 'n-armor', 'n-relic', 'part-0', 'part-1', 'part-2']) {
        const rule = [...css.matchAll(new RegExp('\\.' + k + '\\{([^}]+)', 'g'))].at(short ? -1 : 0)![1];
        dots.push([Number(rule.match(/left:(-?\d+)/)![1]), Number(rule.match(/top:(-?\d+)/)![1]), k.startsWith('n-') ? px('kn') / 2 : 23]);
      }
      dots.forEach(([x, y, r], i) => { for (const [u, v, s] of dots.slice(i + 1)) expect(Math.hypot(x - u, y - v)).toBeGreaterThanOrEqual(r + s); });
    }
  });
});
