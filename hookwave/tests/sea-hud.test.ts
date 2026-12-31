import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { sea } from '../sea/measure';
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
