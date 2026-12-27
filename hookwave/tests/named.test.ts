// 有名字的鱼：名册数据、请它来的条件、存档与奖励、规矩确实起作用。
import { describe, expect, it } from 'vitest';
import { BAIT_MAP } from '../src/data/baits';
import { AGAIN, NAMED, NAMED_MAP, againIn, namedFish, namedIn } from '../src/data/named';
import { MOVE_MAP } from '../src/data/moves';
import { NPCS } from '../src/data/npcs';
import { REGIONS } from '../src/data/regions';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { Rng } from '../src/core/rng';
import { ALL_NAMED, NAMED_OPEN, againOpen, awake, comes, nearly, parts, type CallCtx } from '../src/sim/named/call';
import { RULES, namedModule } from '../src/sim/named';
import { bot, createFight, plainEnv, plainLoadout, plainSetup } from '../src/sim/fight/index';
import type { Sim } from '../src/sim/fight/sim';
import { createProgress, newSave } from '../src/sim/progress';
import { repair } from '../src/sim/progress/save';
import { CJK, lint } from '../tools/textrules';

const TAGS = new Set(['worm', 'shrimp', 'fish', 'squid', 'plant', 'shiny', 'blood', 'glow', 'hot', 'cold', 'song', 'spirit', 'live']);
const len = (s: string) => [...s].length;
/** 每样条件都满足的场面 */
const good = (id: string): CallCtx => {
  const n = NAMED_MAP.get(id)!, c = n.call, slot = n.when?.slot?.[0] ?? 'day', bait = c.bare || !c.bait ? null : BAIT_MAP.has(c.bait) ? c.bait : [...BAIT_MAP.values()].find((b) => b.tags.includes(c.bait as never))?.id ?? null;
  return { region: n.region, zone: n.spot, hour: n.when?.hours?.[0] ?? 12, slot, weather: n.when?.weather?.[0] ?? 'clear', bait, depth: c.depth ? (c.depth[0] + c.depth[1]) / 2 : 5, still: c.still ?? 0, holds: () => 1, freed: () => true };
};
describe('名册数据', () => {
  it('编号、底子、钓点、人物、招式、饵都对得上', () => {
    for (const n of ALL_NAMED) {
      expect(NAMED_MAP.get(n.id), n.id).toBe(n); expect(SPECIES.some((s) => s.name === n.name), n.name).toBe(false); expect(SPECIES.some((s) => s.id === n.sp), n.id).toBe(true); expect(NPCS[n.by], n.id + ' ' + n.by).toBeTruthy(); const z = REGIONS[n.region].zones.find((q) => q.id === n.spot); expect(z, n.id).toBeTruthy();
      if (n.call.depth) { expect(n.call.depth[0]).toBeLessThan(n.call.depth[1]); expect(n.call.depth[0], n.id + ' 深度够不到').toBeLessThan(z!.depth - 0.5); } if (n.call.bait) expect(BAIT_MAP.has(n.call.bait) || TAGS.has(n.call.bait), n.id + n.call.bait).toBe(true); for (const m of n.over?.moves ?? []) expect(MOVE_MAP.has(m.id), n.id + m.id).toBe(true); for (const q of n.over?.strings ?? []) for (const m of q.seq) expect(MOVE_MAP.has(m), n.id + m).toBe(true);
      if (n.when?.weather) expect(REGIONS[n.region].weather.some((w) => n.when!.weather!.includes(w.id)), n.id + ' 这片海没有这种天').toBe(true); if (REGIONS[n.region].sky.lockTime !== undefined) expect(n.when?.slot ?? n.when?.hours, n.id + ' 这片海的时辰是定死的').toBeUndefined();
      const prey = n.call.prey ?? n.call.freed; if (prey) expect(SPECIES_MAP.has(prey), n.id).toBe(true);
    }
    expect(new Set(ALL_NAMED.map((n) => n.id)).size).toBe(ALL_NAMED.length); expect(new Set(ALL_NAMED.map((n) => n.name)).size).toBe(ALL_NAMED.length);
  });
  it('话说得短：英文源文，规矩一句，补的一句、线索、那一页都在卡片里放得下', () => {
    for (const n of ALL_NAMED) {
      const say = [n.name, n.epithet, n.clue, n.rule, n.tip, ...n.meet, ...n.after, n.page].filter((s): s is string => !!s);
      for (const s of say) { expect(CJK.test(s), `${n.id} 还有中文：${s}`).toBe(false); expect(lint({ k: s, p: `named.${n.id}.page` } as never), `${n.id}：${s}`).toEqual([]); }
      expect(len(n.name), n.id + ' 名字').toBeLessThanOrEqual(30); expect(len(n.epithet), n.id + ' 外号').toBeLessThanOrEqual(48); expect(len(n.rule), n.id + ' 规矩').toBeLessThanOrEqual(82);
      for (const s of [n.clue, n.tip, n.page]) if (s) expect(len(s), `${n.id}：${s}`).toBeLessThanOrEqual(110); for (const s of [...n.meet, ...n.after]) expect(len(s), `${n.id}：${s}`).toBeLessThanOrEqual(90);
      expect(n.meet.length, n.id).toBeGreaterThanOrEqual(1); expect(n.after.length, n.id).toBeGreaterThanOrEqual(2); expect(len(n.page), n.id + ' 那一页太短').toBeGreaterThanOrEqual(45);
    }
    expect(new Set(ALL_NAMED.map((n) => n.name)).size).toBe(ALL_NAMED.length); expect(new Set(ALL_NAMED.map((n) => n.rule)).size, '规矩各不相同').toBe(ALL_NAMED.length);
  });
  it('每条都有规矩', () => { for (const n of ALL_NAMED) expect(RULES[n.id], n.id).toBeTruthy(); for (const k in RULES) expect(NAMED_MAP.has(k), k).toBe(true); });
});
describe('请它来', () => {
  const flags = { [NAMED_OPEN]: 1 };
  it('条件齐了就来，缺一样就不来并说得出缺什么', () => {
    for (const n of NAMED) { const x = good(n.id); expect(parts(n, x).filter((p) => !p.ok).map((p) => p.text), n.id).toEqual([]); expect(comes(flags, x)?.id, n.id).toBe(n.id); const y = { ...x, depth: 999 }; if (n.call.depth) { expect(comes(flags, y)?.id).not.toBe(n.id); expect(nearly(flags, y)?.miss.some((p) => p.k === 'depth')).toBe(true); } }
  });
  it('没开门不来；见过不再来，点了再会才来；三条齐了海主才再来', () => {
    const n = NAMED[0]!, x = good(n.id); expect(comes({}, x)).toBeNull(); expect(comes({ ...flags, [n.id]: 1 }, x)?.id).not.toBe(n.id); expect(comes({ ...flags, [n.id]: 1, named_again: 1 }, x)?.id).toBe(n.id);
    expect(againOpen(flags, n.region)).toBe(false); expect(againOpen({ ...flags, ...Object.fromEntries(namedIn(n.region).map((q) => [q.id, 1])) }, n.region)).toBe(true); const a = againIn(n.region); if (a) { expect(awake(flags, a)).toBe(false); expect(awake({ ...flags, ...Object.fromEntries(namedIn(n.region).map((q) => [q.id, 1])) }, a)).toBe(true); }
  });
  it('同一片海里两条的条件不会撞在一起', () => { for (const n of ALL_NAMED) { const f: Record<string, number> = { ...flags }; if (n.id.startsWith('yx_')) for (const q of namedIn(n.region)) f[q.id] = 1; expect(comes(f, good(n.id))?.id, n.id).toBe(n.id); } });
});
describe('记账', () => {
  it('见成了记旗标、发奖励、只发一回；没见成只记次数', () => {
    const p = createProgress(newSave(3)), n = NAMED[0]!; p.drain(); p.arrive({ kind: 'named', id: n.id, ok: false }); expect(p.s.flags[n.id]).toBeUndefined(); expect(p.s.named![n.id]!.tries).toBe(1); const was = p.s.pearl;
    const ev = p.arrive({ kind: 'named', id: n.id, ok: true, v: 88, q: 70 }); expect(ev.some((e) => e.k === 'named' && e.first)).toBe(true); expect(p.s.flags[n.id]).toBe(1); expect(p.s.pearl).toBeGreaterThan(was); const mid = p.s.pearl; p.arrive({ kind: 'named', id: n.id, ok: true, v: 66, q: 60 }); expect(p.s.pearl).toBe(mid); expect(p.s.named![n.id]).toMatchObject({ sec: 66, q: 70, tries: 3 });
    expect(p.s.dex[n.id]).toBeUndefined(); const back = repair(JSON.parse(p.serialize())); expect(back.named).toEqual(p.s.named); expect(back.flags[n.id]).toBe(2);
  });
  it('当天放走过谁，换日就不算了', () => {
    const p = createProgress(newSave(5)), S = p.s as { hold: unknown[]; day: number }; S.hold.push({ uid: 'a', sp: 'sardine', len: 0.1, mass: 1, tier: 1, pow: 1, seed: 1, q: 50 }); p.run({ c: 'free', uid: 'a' }); expect(p.s.freedDay).toEqual({ day: p.s.day, sp: ['sardine'] }); expect(p.s.freedDay!.day === p.s.day + 1).toBe(false);
  });
});
describe('规矩', () => {
  const play = (id: string, seed: number, hand: 'bot' | 'reel' | 'give', bare = false) => { const n = NAMED_MAP.get(id)!, G = 9.5, f = namedFish(id, G, new Rng(seed)), z = REGIONS[n.region].zones.find((q) => q.id === n.spot)!, mod = bare ? null : namedModule(id), sim = createFight(plainSetup(f, G, seed, { region: n.region, env: plainEnv(n.region), floor: Math.max(6, z.depth), skipBite: true, loadout: plainLoadout(G), modules: mod ? [mod] : [] })), b = bot(2, seed); let k = 0; while (sim.state.phase !== 'done' && k++ < 60 * 700) { sim.step(hand === 'bot' ? b(sim.state, sim.ctx) : { lean: [0, 0], reel: hand === 'reel', give: hand === 'give', strike: false, skill: 0, bait: false }); sim.drain(); } if (sim.state.phase !== 'done') sim.end('fled'); return sim.result(); };
  it('你领先时它急、线难养；落后时照常；Chill 与触屏放宽时不急', () => {
    const at = (assist: number, hp: number, stam: number) => { const G = 9.5, sim = createFight(plainSetup(namedFish('nm_sunny_2', G, new Rng(1)), G, 1, { region: 'sunny', env: plainEnv('sunny'), floor: 20, skipBite: true, loadout: plainLoadout(G), modules: [namedModule('nm_sunny_2')!], assist })) as Sim, s = sim.state; for (let i = 0; i < 30; i++) sim.step({ lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false }); s.line.hp = s.line.hpMax * hp; s.fish.stamina = s.fish.staminaMax * stam; const h = s.line.hp, hurry = sim.hurry; sim.heal(4); return { hurry, got: s.line.hp - h }; };
    const lead = at(1, 0.8, 0.3), even = at(1, 0.5, 0.5), behind = at(1, 0.3, 0.8), chill = at(1.4, 0.8, 0.3);
    expect(lead.hurry).toBeLessThan(0.8); expect(lead.hurry).toBeGreaterThanOrEqual(0.5); expect(even.hurry).toBe(1); expect(behind.hurry).toBe(1); expect(chill.hurry).toBe(1); expect(lead.got).toBeLessThan(even.got); expect(behind.got).toBeCloseTo(chill.got);
  });
  it('高手打得过，只按住一个键打不过，数值始终有限', () => {
    for (const n of ALL_NAMED) { let win = 0; for (let i = 0; i < 4; i++) { const r = play(n.id, 11 + i * 7, 'bot'); expect(Number.isFinite(r.time) && Number.isFinite(r.quality), n.id).toBe(true); if (r.outcome === 'landed' || r.outcome === 'released') win++; } expect(win, n.id + ' 高手四局').toBeGreaterThanOrEqual(3); for (const h of ['reel', 'give'] as const) expect(['landed', 'released'], n.id + h).not.toContain(play(n.id, 5, h).outcome); }
  }, 120000);
});
