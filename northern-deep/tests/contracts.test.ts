// 契约层自检：符号表、id 互查、叠加公式。任何模块改坏契约都会在这里报错。
import { describe, expect, it } from 'vitest';
import { REGION_LIST } from '../src/data/regions';
import { MOVES, MOVE_MAP } from '../src/data/moves';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { SOULS } from '../src/data/souls';
import { CLANS } from '../src/data/clans';
import { BASE_STATS, foldStats, staminaAt } from '../src/sim/fight/api';
import { TECH_INFO } from '../src/core/types';
import { AILMENTS } from '../src/data/statuses';
import { seaY } from '../src/core/math';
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
