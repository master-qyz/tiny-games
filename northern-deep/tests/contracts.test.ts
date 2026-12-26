// 契约层自检：符号表、id 互查、叠加公式。任何模块改坏契约都会在这里报错。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REGION_LIST } from '../src/data/regions';
import { MOVES, MOVE_MAP } from '../src/data/moves';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { SOULS } from '../src/data/souls';
import { CLANS } from '../src/data/clans';
import { BASE_STATS, foldStats, staminaAt } from '../src/sim/fight/api';
import { TECH_INFO } from '../src/core/types';
import { AILMENTS } from '../src/data/statuses';
import { seaY } from '../src/core/math';
import { Input } from '../src/game/input';
import { Perf } from '../src/game/perf';
import type { Engine } from '../src/render/engine';
import type { UiApi } from '../src/ui/api';
import type { FightState } from '../src/sim/fight/api';
describe('契约', () => {
  it('叠加公式：mul 相加、more 相乘、截断', () => {
    const s = foldStats(BASE_STATS, [{ m: { power: { mul: 1.2 } } }, { m: { power: { mul: 1.3 } }, n: 2 }, { m: { power: { more: 1.5 } } }, { m: { sweetLo: { add: -1 } } }]);
    expect(s.power).toBeCloseTo((1 + 0.2 + 0.6) * 1.5); expect(s.sweetLo).toBe(0.15);
    expect(staminaAt(9, 3)).toBeLessThan(staminaAt(9, 5));
  });
  it('海面换算', () => { expect(seaY(1, 2)).toBe(3); expect(seaY(-20, 2)).toBe(-20); });
  it('招式引用合法', () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
    for (const m of MOVES) { expect(TECH_INFO[m.tech]).toBeTruthy(); if (m.fail.status) expect(AILMENTS[m.fail.status], m.id).toBeTruthy(); }
  });
  it('鱼种字段互相查得到', () => {
    const regs = new Set(REGION_LIST.map((r) => r.id));
    expect(SPECIES_MAP.size).toBe(SPECIES.length);
    for (const s of SPECIES) {
      for (const r of s.regions) expect(regs.has(r), s.id).toBe(true);
      expect(CLANS[s.clan], s.id).toBeTruthy(); expect(s.moves.length, s.id).toBeGreaterThan(0);
      const own = new Set(s.moves.map((m) => m.id));
      for (const m of own) expect(MOVE_MAP.has(m), `${s.id}:${m}`).toBe(true);
      for (const q of s.strings ?? []) for (const m of q.seq) expect(own.has(m), `${s.id} 连段用了招式表外的 ${m}`).toBe(true);
      for (const e of s.eats ?? []) expect(e in CLANS || SPECIES_MAP.has(e), `${s.id} 吃 ${e}`).toBe(true);
      if (s.tier >= 9) expect(s.pow, s.id).toBeTruthy();
    }
    for (const id of Object.keys(SOULS)) expect(SPECIES_MAP.has(id), '鱼魄 ' + id).toBe(true);
  });
});

describe('键鼠与手柄', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const rig = () => {
    const win = new EventTarget(), canvas = new EventTarget(), pads: { connected: boolean; axes: number[]; buttons: { pressed: boolean; value: number }[] }[] = [], touch = { lean: [0, 0], reel: false, give: false, amt: 1, strike: false, strikeAt: 0, skill: 0, bait: false, throttle: 0, steer: 0, act: null, held: false };
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win)); vi.stubGlobal('dispatchEvent', win.dispatchEvent.bind(win)); vi.stubGlobal('innerWidth', 800); vi.stubGlobal('innerHeight', 600); vi.stubGlobal('navigator', { getGamepads: () => pads });
    vi.stubGlobal('KeyboardEvent', class extends Event { code: string; repeat: boolean; constructor(t: string, o: { code: string; repeat?: boolean }) { super(t, { cancelable: true }); this.code = o.code; this.repeat = !!o.repeat; } });
    const input = new Input(() => ({ touch, isTouch: false, modal: false, settings: { hold: false, mouseLean: false } }) as unknown as UiApi, canvas as unknown as HTMLElement), mouse = (t: string, buttons: number) => { const e = Object.assign(new Event(t), { pointerType: 'mouse', buttons, clientX: 0, clientY: 0, movementX: 0, movementY: 0 }); (t === 'pointerdown' ? canvas : win).dispatchEvent(e); };
    return { input, mouse, pads, win, ask: () => { const i = input.fight({} as FightState); return i.reel ? '收' : i.give ? '放' : '无'; } };
  };
  it('两个鼠标键交替按：后按的算数，松开就退回还按着的那个', () => {
    const { input, mouse, ask } = rig(); input.setMode('fight'); // 浏览器在已有键按着时，第二个键的按下与松开都只来 pointermove
    mouse('pointerdown', 1); expect(ask()).toBe('收'); mouse('pointermove', 3); expect(ask()).toBe('放'); mouse('pointermove', 2); expect(ask()).toBe('放'); mouse('pointermove', 3); expect(ask()).toBe('收'); mouse('pointermove', 1); expect(ask()).toBe('收'); mouse('pointerup', 0); expect(ask()).toBe('无');
    mouse('pointermove', 1); expect(ask()).toBe('无'); // 从界面按钮上起手的不算
  });
  it('手柄推杆能开船；换了场合还按着不放的键不算新按', () => {
    const { input, pads, win } = rig(), codes: string[] = []; win.addEventListener('keydown', (e) => codes.push((e as unknown as { code: string }).code)); const g = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }; pads.push(g); input.setMode('sail');
    input.poll(0.016, 'sail'); expect(input.sail().throttle).toBe(0); g.axes[1] = -1; input.poll(0.016, 'sail'); expect(input.sail().throttle).toBeGreaterThan(0); input.flush(); g.axes[1] = 0;
    g.buttons[0]!.pressed = true; input.poll(0.016, 'menu'); input.poll(0.016, 'sail'); expect(codes).toEqual(['Enter']); g.buttons[0]!.pressed = false; input.poll(0.016, 'sail'); g.buttons[0]!.pressed = true; input.poll(0.016, 'sail'); expect(codes).toEqual(['Enter', 'Space']);
  });
});
describe('自动画质', () => {
  type Fake = { q: { level: string }; renderScale: number };
  /** 假显卡：耗时随像素数走，再按 60 赫兹取整；lock 为系统锁住的帧距。返回画面尺寸变了几次 */
  const rig = (level = 'mid') => { const PR: Record<string, number> = { low: 1, mid: 1.25, high: 1.5, ultra: 2 }, e = { q: { level }, renderScale: 1, setQuality(l: string) { e.q = { level: l }; } }, p = new Perf(e as unknown as Engine), cost = (k: number, x: Fake) => 4 + (k - 4) * ((x.renderScale * PR[x.q.level]!) / 1.25) ** 2 * (x.q.level === 'low' ? 0.6 : 1);
    const run = (sec: number, k: number, lock = 16.667) => { let n = 0, was = ''; for (let t = 0; t < sec;) { const ms = Math.max(lock, Math.ceil(cost(k, e) / 16.667 - 0.02) * 16.667); p.frame(ms); t += ms / 1000; const now = e.q.level + e.renderScale; if (was && now !== was) n++; was = now; } return n; }; return { e, p, run }; };
  it('性能压线的设备会停下来，不来回横跳', () => { for (const k of [15, 17, 18, 20, 22, 26, 30]) { const { e, run } = rig(), a = run(600, k), b = run(1800, k); expect(a, `${k} 毫秒`).toBeLessThan(18); expect(b, `${k} 毫秒，后半小时`).toBeLessThan(14); expect(e.q.level).toBe('mid'); expect(e.renderScale).toBeGreaterThan(0.65); } });
  it('系统把帧锁在 30（低电量）时不降画质，解锁后也照旧', () => { for (const auto of [true, false]) { const { e, p, run } = rig(); p.auto = auto; run(60, 6, 33.333); expect([e.q.level, e.renderScale]).toEqual(['mid', 1]); run(60, 6); expect([e.q.level, e.renderScale]).toEqual(['mid', 1]); } });
  it('搏鱼中不换档，打完再换；宽裕久了，趁黑幕或面板升回来', () => { const { e, p, run } = rig(); let q: 0 | 1 | 2 = 0; p.quiet = () => q; run(60, 90); expect(e.q.level).toBe('mid'); expect(e.renderScale).toBeLessThanOrEqual(0.6); q = 1; run(2, 90); expect(e.q.level).toBe('low'); run(600, 8); expect([e.q.level, e.renderScale]).toEqual(['low', 1]); q = 2; run(60, 8); expect([e.q.level, e.renderScale]).toEqual(['mid', 1]); });
});
