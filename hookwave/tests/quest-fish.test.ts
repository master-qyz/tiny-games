import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/data/quests';
import { REGIONS } from '../src/data/regions';
import { SPECIES_MAP } from '../src/data/species';

// 任务点名要的鱼，必须真能在任务指的地方钓到
describe('任务指路', () => {
  it('点名的鱼在所指的海域与钓点出没', () => {
    const bad: string[] = [];
    for (const q of QUESTS) q.steps.forEach((st, i) => {
      const g = st.goal as { g: string; sp?: string; region?: string; zone?: string }; if (!g.sp || !['catch', 'free', 'chain', 'tech'].includes(g.g)) return;
      const sp = SPECIES_MAP.get(g.sp); if (!sp) { bad.push(`${q.id}#${i} 没有鱼种 ${g.sp}`); return; } if (sp.tier >= 9) return;
      const rg = (st.at?.region ?? g.region) as keyof typeof REGIONS | undefined, zid = st.at?.zone ?? g.zone; if (rg && !sp.regions.includes(rg)) bad.push(`${q.id}#${i} ${sp.name} 不在 ${rg}`);
      if (!rg || !zid) return; const z = REGIONS[rg].zones.find((x) => x.id === zid); if (!z) { bad.push(`${q.id}#${i} 没有钓点 ${zid}`); return; }
      const spots = (sp as { spots?: string[] }).spots; if (spots?.length ? !spots.includes(zid) && !spots.includes(rg + ':' + zid) : !sp.zones.includes(z.kind)) bad.push(`${q.id}#${i} ${sp.name} 不在 ${z.name}(${zid},${z.kind})：${spots?.join() ?? sp.zones.join()}${sp.chainOnly ? '（活饵链）' : ''}`);
    });
    expect(bad).toEqual([]);
  });
});
