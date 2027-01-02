// 血条：挨了一下才掉一截，掉的那截先亮着、再慢慢缩过来
import { describe, expect, it } from 'vitest';
import { F, bout, tempered } from '../sea/measure';
import { SeaBot } from '../sea/bot';
import { G } from '../sea/spec';
import { VIM, Vim } from '../sea/vim';
const run = (v: Vim, secs: number) => { for (let i = 0; i < Math.round(secs / F); i++) v.step(F); };
describe('延迟扣血', () => {
  it('头一回是满的；没挨打不掉；挨一下当场掉，后头那截停一停再缩到头', () => { const v = new Vim(); expect(v.cut(0.5)).toBe(false); v.watch(7); expect(v.k).toBe(1); run(v, 1); expect(v.k).toBe(1); expect(v.cut(0.2)).toBe(true); expect(v.k).toBeCloseTo(Vim.of(0.2), 6); expect(v.ghost).toBe(1); run(v, VIM.hold * 0.9); expect(v.ghost, '先亮着').toBe(1); run(v, VIM.shrink * 0.5 + VIM.hold * 0.1); expect(v.ghost).toBeLessThan(0.97); expect(v.ghost).toBeGreaterThan(v.k); let was = v.ghost; for (let i = 0; i < 20; i++) { v.step(F); expect(v.ghost).toBeLessThanOrEqual(was); was = v.ghost; } expect(v.ghost).toBe(v.k); expect(v.stay, '缩完还留一会儿').toBeGreaterThan(0.2); });
  it('没缩完又挨一下：接着从还亮着的地方缩，不跳回去', () => { const v = new Vim(); v.watch(1); v.cut(0.2); run(v, VIM.hold + VIM.shrink * 0.5); const g = v.ghost; v.cut(0.3); expect(v.ghost).toBe(g); expect(v.k).toBeCloseTo(Vim.of(0.3), 6); run(v, 1); expect(v.ghost).toBe(v.k); });
  it('自己的招式当场掉；随后半秒里的受击没有特效，血条也不掉，攒到下一下', () => { const v = new Vim(); v.watch(1); expect(v.cut(0.3, true)).toBe(true); run(v, 0.3); expect(v.cut(0.35)).toBe(false); run(v, 0.4); expect(v.cut(0.4)).toBe(true); expect(v.k).toBeCloseTo(Vim.of(0.4), 6); });
  it('大家伙一段磨空：掉到底、缩完收起来，下一段从满的重新来；换了条鱼也是满的', () => { const v = new Vim(); v.watch(1); v.cut(0.7); v.empty(); expect(v.k).toBeCloseTo(VIM.floor, 6); expect(v.cut(0.02), '底子还没收，下一段的先不画').toBe(false); run(v, 2); expect(v.k).toBe(1); expect(v.cut(0.05)).toBe(true); v.watch(2); expect(v.k).toBe(1); });
  it('真打一场：血条只在受击、猛拽、飞天一拽、变金的那一帧掉；每一下受击都看得出掉了一截', () => { for (const t of ['plain', 'double', 'dive', 'high', 'skip', 'feint'] as const) { const g = tempered(t, 4), v = new Vim(), b = new SeaBot({ fight: 'master', react: 0.3, folk: true }); g.s.tally.mako = g.s.tally.mahi = 4; let hits = 0, seen = 0, quiet = 0; bout(g, (s) => { const f = s.hooked; if (f) { v.watch(f.id); const was = v.k; let hit = false; for (const e of g.ev) { if (e.k === 'drain') { hits++; hit = true; if (quiet > 0) hits--; else if (v.cut(f.tired / G.haul.tame)) { seen++; expect(was - v.k).toBeGreaterThan(0.015); } } else if (e.k === 'wrench' || e.k === 'soar') { hit = true; quiet = VIM.hush; v.cut(f.tired / G.haul.tame, true); } else if (e.k === 'gold') { hit = true; v.cut(1, true); } } if (!hit) expect(v.k).toBe(was); quiet -= F; v.step(F); } return b.play(s); }); expect(hits, t).toBeGreaterThan(4); expect(seen / hits, t).toBeGreaterThan(0.85); } });
});
