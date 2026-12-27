// 货架按编号去重：装备、饵、材料要是撞了编号，后上架的那件就悄悄没了（Braid 就这样在几家店里消失过）。
import { describe, expect, it } from 'vitest';
import { GEAR } from '../src/data/gear';
import { BAITS } from '../src/data/baits';
import { MAT_STOCK, SHOPS } from '../src/data/shop';
import { createProgress, newSave } from '../src/sim/progress';
import type { RegionId } from '../src/core/types';
import type { Save } from '../src/sim/progress';

describe('店里的货架', () => {
  it('装备、饵、材料的编号互不相撞', () => { const ids = [...GEAR.map((x) => x.id), ...BAITS.map((x) => x.id), ...MAT_STOCK.map((x) => x.id), 'pearl']; expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]); });
  it('每片海的店天天有三样基本料', () => {
    const p = createProgress(newSave(5)), s = p.s as { -readonly [K in keyof Save]: Save[K] }, seas = Object.keys(SHOPS) as RegionId[]; s.unlocked = seas; s.lv = 40; s.docked = 'home';
    for (const r of seas) for (let d = 1; d < 6; d++) { s.region = r; s.day = d; const have = p.shop().filter((x) => x.kind === 'mat').map((x) => x.id); for (const m of MAT_STOCK) expect(have, `${r} 第 ${d} 天`).toContain(m.id); }
  });
  it('旧存档里的 Smoothie 认得出来', () => { const s = JSON.parse(JSON.stringify(newSave(5))); s.gear.silk = { plus: 4 }; delete s.gear.silkline; s.presets[0].gear.line = 'silk'; const p = createProgress(s); expect(p.s.gear.silkline).toEqual({ plus: 4 }); expect(p.s.presets[0]!.gear.line).toBe('silkline'); });
});
