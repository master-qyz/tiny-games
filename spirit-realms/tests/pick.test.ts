/** 触屏随手键：该递上哪一样、什么时候亮 */
import { describe, expect, it } from 'vitest';
import { bestFood, bestMed, type Body, directUse, foodCall, foodsOf, gain, medCall, medsOf, packable, seedsOf, useful } from '../src/client/ui/hud/pick';

const bag = (...l: [string, number][]) => [null, ...l.map(([id, n]) => ({ id, n })), null], body = (o: Partial<Body> = {}): Body => ({ hp: 1000, maxHp: 1000, sp: 200, maxSp: 200, hunger: 80, temp: 20, ...o });
const ALL = bag(['berry', 9], ['bread', 4], ['roastmeat', 6], ['herbsoup', 5], ['wood', 40], ['potion_hp1', 6], ['potion_hp2', 3], ['potion_sp1', 4], ['elixir_cold', 2], ['elixir_atk', 1], ['talisman1', 8], ['seed_wheat', 3], ['seed_rice', 9], ['berry', 3]);
describe('随手键', () => {
  it('归类：同一样合并计数，熟食在前，材料与契符不混进来', () => {
    const f = foodsOf(ALL); expect(f.map(p => p.id).sort()).toEqual(['berry', 'bread', 'herbsoup', 'roastmeat'].sort()); expect(f.at(-1)).toMatchObject({ id: 'berry', n: 12 }); expect(medsOf(ALL).map(p => p.id).slice(0, 3)).toEqual(['potion_hp1', 'potion_hp2', 'potion_sp1']); expect(medsOf(ALL)).toHaveLength(5); expect(seedsOf(ALL)[0].id).toBe('seed_rice');
  });
  it('食物：有熟的不先吃生的；挑过的一直用到吃完', () => {
    const f = foodsOf(ALL); expect(bestFood(f, body({ hunger: 20 }))!.id).not.toBe('berry'); expect(bestFood(f, body({ hunger: 20 }), 'berry')!.id).toBe('berry'); expect(bestFood(f, body(), 'apple_gone')).toBeTruthy(); expect(bestFood([], body())).toBeUndefined();
  });
  it('药：伤得重给够用的回血药，冷了给驱寒，缺灵力给回灵；都不急才给挑过的', () => {
    const m = medsOf(ALL); expect(bestMed(m, body({ hp: 850 }))!.id).toBe('potion_hp1'); expect(bestMed(m, body({ hp: 150 }))!.id).toBe('potion_hp2'); expect(bestMed(m, body({ hp: 150 }), 'elixir_atk')!.id).toBe('potion_hp2'); expect(bestMed(m, body({ hp: 150 }), 'potion_hp1')!.id).toBe('potion_hp1');
    expect(bestMed(m, body({ temp: 2 }))!.id).toBe('elixir_cold'); expect(bestMed(m, body({ sp: 20 }))!.id).toBe('potion_sp1'); expect(bestMed(m, body(), 'elixir_atk')!.id).toBe('elixir_atk');
  });
  it('手挑的增益丹不会每次轻点都重开选择框；自动推荐仍保留饱食保护', () => {
    const pill = medsOf(ALL).find(p => p.id === 'elixir_atk')!, bread = foodsOf(ALL).find(p => p.id === 'bread')!;
    expect(directUse(pill, body())).toBe(false); expect(directUse(pill, body(), pill.id)).toBe(true);
    expect(directUse(bread, body({ hunger: 97 }))).toBe(false); expect(directUse(bread, body({ hunger: 10 }))).toBe(true);
  });
  it('该用时才亮；用不着时不会白吃', () => {
    const m = medsOf(ALL), f = foodsOf(ALL); expect(foodCall(body())).toBeNull(); expect(foodCall(body({ hunger: 22 }))!.lv).toBe('want'); expect(foodCall(body({ hunger: 4 }))!.lv).toBe('dire'); expect(medCall(body(), m[0])).toBeNull(); expect(medCall(body({ hp: 200 }), m[0])!.lv).toBe('dire');
    expect(useful(m[0], body())).toBe(false); expect(useful(m[0], body({ hp: 700 }))).toBe(true); expect(useful(f[0], body({ hunger: 97 }))).toBe(false); expect(useful(f[0], body({ hunger: 40 }))).toBe(true); expect(gain(f[0].d)).toMatch(/饱食\+\d/);
  });
  it('进秘境默认先带药与契符，再带熟食；材料、种子不在其列', () => { const l = packable(ALL); expect(l[0]).toMatch(/^potion_hp/); expect(l.indexOf('talisman1')).toBeLessThan(l.indexOf('bread')); expect(l.at(-1)).toBe('berry'); expect(l).not.toContain('wood'); expect(l).not.toContain('seed_wheat'); });
});
