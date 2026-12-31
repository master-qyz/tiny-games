import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { sea } from '../sea/measure';
import { drum, hand, shine } from '../sea/reel';
/** 界面不进浏览器测不了，只守住：规则报了的要紧事，界面都有人接。丢过一回「被抢食」：它跟「上钩」同一瞬间报出来，上钩时清空没弹完的提示，把它一起清了 */
describe('要紧的事界面都得说', () => {
  const hud = readFileSync(new URL('../sea/hud.ts', import.meta.url), 'utf8'), guide = readFileSync(new URL('../sea/guide.ts', import.meta.url), 'utf8');
  it('被抢食、抢食开锅、大浪、揭晓、到手、刺中，都有对应的提示', () => { for (const k of ['steal', 'frenzy', 'reveal', 'catch', 'set']) expect(hud, k).toContain(`case '${k}'`); expect(hud).toContain('被抢食了'); expect(hud).toContain("sweep('wave')"); });
  it('被抢食不许走那条会被「上钩」清空的队，也不许只弹头一回', () => { const row = hud.split('\n').find((l) => l.includes("case 'steal'"))!; expect(row).toContain("sweep('rob')"); expect(row).not.toContain('queue'); });
  it('规则：每回被抢都报，紧跟着才报新鱼上钩', () => {
    for (let n = 0, seed = 1; n < 2; n++) { const g = sea(seed, 40, 10), s = g.s, f = s.fish.find((q) => q.kind === 'mahi' && !q.big)!, m = s.fish.find((q) => q.kind === 'mako')!; s.tally.tricks.steal = n; g.bite(f, false, 0); g.ev.length = 0; g.bite(m, true, 0); const k = g.ev.map((e) => e.k); expect(k.indexOf('steal'), `第 ${n + 1} 回`).toBeGreaterThanOrEqual(0); expect(k.indexOf('set')).toBeGreaterThan(k.indexOf('steal')); expect(s.hooked).toBe(m); }
  });
  it('抢走那一刻，「盯上它了」马上收掉；要说「拖着船跑」也等横签走了', async () => {
    vi.stubGlobal('location', { search: '' }); const { Guide } = await import('../sea/guide');
    const g = sea(1, 40, 10), s = g.s, f = s.fish.find((q) => q.kind === 'mahi' && !q.big)!, m = s.fish.find((q) => q.kind === 'mako')!, c = new Guide({ kind: 'touch' } as never) as unknown as { now: { id: string; cut?: boolean } | null; wait: { id: string; t: number }[]; speak(id: string, t: string, p: number): void; green: boolean; event(e: unknown, s: unknown): void };
    g.bite(f, false, 0); c.green = false; c.speak('thief', '有大家伙盯上它了……', 3); g.ev.length = 0; g.bite(m, true, 0); for (const e of g.ev) c.event(e, s); expect(c.now === null || c.now.cut === true || c.now.id !== 'thief').toBe(true); expect(c.wait.some((w) => w.id === 'thief')).toBe(false); expect(c.wait.find((w) => w.id === 'run')!.t).toBeGreaterThan(2.3);
  });
  it('断线、跑鱼、挣脱，船长都有话说', () => { for (const k of ['snap', 'spit', 'slip']) expect(guide, k).toContain(`case '${k}'`); });
});
/** 用户两稿都提：「我往上拖一些也是一样的转速」。原因是整个轮子照线真收进来多快转，搏斗时净收回接近零，怎么拉都一样。摇把必须只认手 */
describe('线轮的转速跟手', () => {
  it('摇得越快转得越快，几档之间一眼分得开', () => { const a = hand(0.2), b = hand(0.5), c = hand(1); expect(hand(0)).toBe(0); expect(hand(0.12)).toBeGreaterThan(1); expect(hand(0.12)).toBeLessThan(1.8); expect(b / a).toBeGreaterThan(1.9); expect(c / b).toBeGreaterThan(1.9); expect(b - a).toBeGreaterThan(1.8); for (let k = 0.02, w = 0; k <= 1; k += 0.02) { expect(hand(k)).toBeGreaterThan(w); w = hand(k); } });
  it('最快也不许快到看着像停住、倒转：一秒三十帧时一帧不到大半个半圈', () => { expect(hand(1) / 30).toBeLessThan(0.34); expect(hand(5)).toBe(hand(1)); expect(Math.abs(drum(-999)) / 30).toBeLessThan(0.34); });
  it('同样的净线速，手摇多快摇把就转多快；线被拖出去时线盘倒着转，摇把照样往前', async () => {
    const cls = { toggle() {}, contains: () => false }, node = (): Record<string, unknown> => { const n: Record<string, unknown> = { style: {}, classList: cls, textContent: '', animate() {}, toggleAttribute() {}, appendChild() {}, append() {}, prepend() {}, setAttribute() {} }; n.querySelector = () => node(); return n; }; vi.stubGlobal('document', { createElement: node }); const { Reel } = await import('../sea/reel');
    const spin = (c: number, v: number) => { const r = new Reel(node() as never) as unknown as { run(v: number, c: number, s: number, d: number, t: number): void; at: number; at2: number }; for (let i = 0; i < 60; i++) r.run(v, c, 0, 1, 1 / 60); const a = r.at, b = r.at2; for (let i = 0; i < 60; i++) r.run(v, c, 0, 1, 1 / 60); return [(r.at - a) / 6.2832, (r.at2 - b) / 6.2832] as const; };
    for (const v of [0, 0.4, -6]) { const [a, l] = spin(0.2, v), [b] = spin(0.5, v), [c, m] = spin(1, v); expect(b / a, `净线速 ${v}`).toBeGreaterThan(1.9); expect(c / b, `净线速 ${v}`).toBeGreaterThan(1.9); expect(l).toBeCloseTo(m, 3); if (v < 0) expect(l).toBeLessThan(-3); }
  });
  it('转快了才发光：慢收没有，三成隐约，六成明显，拉满全亮；不用金色', () => { const g = (c: number) => shine(hand(c)); expect(g(0.12)).toBe(0); expect(g(0.33)).toBeGreaterThan(0.02); expect(g(0.33)).toBeLessThan(0.25); expect(g(0.6)).toBeGreaterThan(0.5); expect(g(1)).toBeGreaterThan(0.97); });
  it('界面把手速、打滑都接给了线轮', () => { const hud = readFileSync(new URL('../sea/hud.ts', import.meta.url), 'utf8'); expect(hud).toContain('g.crank'); expect(hud).toContain('g.slip'); expect(hud).toContain('this.input.stretch'); });
});
