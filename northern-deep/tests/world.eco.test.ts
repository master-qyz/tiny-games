import { describe, expect, it } from 'vitest';
import { bestReach, biteQuery, chainPath, createEcology, dailyRun, eaters, eatsIt, locate, oddsOf } from '../src/world/ecology';
import { secretOpen, zoneAt } from '../src/world/chart';
import { createEnv } from '../src/world/env';
import { REGIONS, REGION_LIST } from '../src/data/regions';
import { SPECIES, SPECIES_MAP, speciesIn } from '../src/data/species';
import { BASE_STATS, REGION_G, type FishInstance } from '../src/sim/fight/api';
import { Rng } from '../src/core/rng';
import type { BaitTag, RegionId } from '../src/core/types';
import type { BiteQuery } from '../src/world/api';
const TAGS: BaitTag[][] = [['worm'], ['shrimp'], ['fish', 'blood'], ['squid'], ['shiny'], ['plant']];
const q = (r: RegionId, zone: string, o: Partial<BiteQuery> = {}): BiteQuery => { const R = REGIONS[r], z = R.zones.find((k) => k.id === zone)!, env = createEnv(R, 1); env.setWeather('clear', 0); return { region: R, x: z.x, z: z.z, zone: z, kind: z.kind, floor: z.depth, depth: Math.min(10, z.depth - 0.5), bait: { id: 'x', tags: ['shrimp', 'worm'] }, env: env.s, stats: { ...BASE_STATS }, flags: {}, rng: new Rng(4), ...o }; };
const share = (t: { sp: string; w: number }[], id: string) => (t.find((x) => x.sp === id)?.w ?? 0) / t.reduce((a, x) => a + x.w, 0);
const filled = REGION_LIST.filter((r) => speciesIn(r.id).filter((s) => s.tier < 9).length >= 12); // 内容写满的海域才查生态完整性
describe('内容自检（随鱼种数据生效）', () => {
  it('每种能抛竿钓到的鱼，都有某个可达条件让它占到 2% 以上', () => { const bad: string[] = []; for (const s of SPECIES) if (!s.chainOnly && s.tier <= 8) { const r = bestReach(s); if (!r || r.p < 0.02) bad.push(`${s.name}(${s.id}) 最高 ${((r?.p ?? 0) * 100).toFixed(1)}%${r ? `，在${r.at} ${r.depth} 米` : '，没有可去的钓点'}`); } expect(bad).toEqual([]); });
  it('只吃活饵的鱼与海主，都能从抛竿钓到的鱼一路接上来', () => { const bad: string[] = []; for (const s of SPECIES) if ((s.chainOnly || s.tier === 9) && s.tier <= 9 && filled.some((r) => s.regions.includes(r.id)) && !chainPath(s)) bad.push(`${s.name}(${s.id}) 吃 ${s.eats?.join('、') ?? '没写'}，接不上`); expect(bad).toEqual([]); });
  it('写满的海域里，三级以下的鱼多数有天敌', () => { for (const r of filled) { const small = speciesIn(r.id).filter((s) => s.tier <= 3 && !s.chainOnly); expect(small.filter((s) => eaters(s, r.id, {}).length).length / small.length, r.name).toBeGreaterThan(0.6); } });
  it('钓点有个性：寻常饵下常见 3 种以上，头名不垄断', () => { const eco = createEcology(); for (const r of filled) { const tops: number[] = [], ns: number[] = []; for (const h of [6.5, 12, 18.5, 23]) for (const z of r.zones.filter((k) => !k.secret)) for (const tags of TAGS) { const env = createEnv(r, 1); env.setTime(h); const t = eco.table({ ...q(r.id, z.id), env: env.s, bait: { id: 'x', tags } }), s = t.reduce((a, x) => a + x.w, 0); tops.push(t[0]!.w / s); ns.push(t.filter((x) => x.w / s > 0.04).length); } tops.sort((a, b) => a - b); ns.sort((a, b) => a - b); expect(tops[tops.length >> 1]!, r.name).toBeLessThan(0.62); expect(ns[ns.length >> 1]!, r.name).toBeGreaterThanOrEqual(3); } });
});
describe('咬钩', () => {
  it('开场浅滩用虫虾，沙丁最多；等口 3~12 秒，小鱼更快', () => {
    const eco = createEcology(), k = q('qingluo', 'q1', { depth: 3 }); expect(eco.table(k)[0]!.sp).toBe('shading'); const by: Record<number, number[]> = {};
    for (let i = 0; i < 3000; i++) { const z = REGIONS.qingluo.zones[i % 7]!, f = eco.roll(q('qingluo', z.id, { rng: new Rng(i + 1), depth: Math.min(25, z.depth * 0.7), bait: { id: 'x', tags: ['fish', 'shrimp'] } }))!; expect(f.wait).toBeGreaterThanOrEqual(3); expect(f.wait).toBeLessThanOrEqual(12); expect(f.fish.tier).toBeLessThanOrEqual(8); (by[f.fish.tier] ??= []).push(f.wait); }
    const m = (t: number) => by[t]!.reduce((a, x) => a + x, 0) / by[t]!.length; expect(m(1)).toBeLessThan(m(3)); expect(m(3)).toBeLessThan(m(5)); expect(m(1)).toBeLessThan(5);
  });
  it('海主、天物、只吃活饵的鱼不会自己咬钩', () => { const eco = createEcology(); for (const r of filled) for (const z of r.zones) for (const x of eco.table(q(r.id, z.id, { bait: { id: 'x', tags: ['live', 'fish', 'squid'] } }))) { const s = SPECIES_MAP.get(x.sp)!; expect(s.chainOnly ?? false).toBe(false); expect(s.tier).toBeLessThanOrEqual(8); } });
  it('饵、深度、时段、天气、鱼汛都管用', () => {
    const eco = createEcology(), base = q('qingluo', 'q1', { depth: 3 }), at = (o: Partial<BiteQuery>) => share(eco.table({ ...base, ...o }), 'shading');
    expect(at({ bait: { id: 'x', tags: ['squid'] } })).toBeLessThan(at({}) * 0.7); expect(at({ boost: { shading: 4 } })).toBeGreaterThan(at({})); expect(at({ boost: { silver: 4 } })).toBeGreaterThan(at({})); expect(at({ bait: { id: 'x', tags: ['shrimp'], size: [4, 6] } })).toBeLessThan(at({ bait: { id: 'x', tags: ['shrimp'] } }));
    const day = SPECIES.find((s) => s.regions.includes('qingluo') && s.tier < 9 && !s.chainOnly && s.times && !s.times.includes('night'))!, z = REGIONS.qingluo.zones.find((k) => day.zones.includes(k.kind))!, w = (h: number) => { const e = createEnv('qingluo', 1); e.setWeather('clear', 0); e.setTime(h); return eco.table(q('qingluo', z.id, { env: e.s, bait: { id: 'x', tags: day.baits }, depth: day.depth[0] + 2 })).find((x) => x.sp === day.id)?.w ?? 0; }; const h = { dawn: 6, day: 12, dusk: 18, night: 12 }[day.times![0]!]; expect(w(23)).toBeLessThan(w(h) * 0.2);
  });
  it('没见过的鱼略受照顾，越久没见新鱼越照顾；关掉保底则不变', () => {
    const eco = createEcology(), z = 'q2', only = (id: string) => (s: string) => (s === id ? 0 : 5), t0 = eco.table(q('qingluo', z)), rare = t0.find((x) => share(t0, x.sp) < 0.12 && share(t0, x.sp) > 0.005)!.sp, p = () => share(eco.table(q('qingluo', z, { seen: only(rare) })), rare), a = share(t0, rare), b = p(); expect(b).toBeGreaterThan(a);
    let n = 0; for (; n < 12; n++) if (eco.roll(q('qingluo', z, { seen: () => 3, rng: new Rng(n + 1) })) === null) break; expect(p()).toBeGreaterThan(b * 1.3); expect(share(eco.table(q('qingluo', z, { seen: only(rare), fresh: false })), rare)).toBeCloseTo(a);
  });
  it('巨物、金鳞的概率随属性走，脾气约占一半、风暴多烈', () => {
    const eco = createEcology(), n = 6000, cnt = (o: Partial<BiteQuery>) => { let big = 0, gold = 0, mood = 0, lie = 0; const rng = new Rng(9); for (let i = 0; i < n; i++) { const f = eco.roll(q('qingluo', 'q2', { ...o, rng }))!.fish; big += +!!f.big; gold += +!!f.gold; mood += +!!f.mood; lie += +(f.mood === 'lie'); } return { big: big / n, gold: gold / n, mood: mood / n, lie: lie / n }; };
    const a = cnt({}), b = cnt({ stats: { ...BASE_STATS, big: 3, gold: 3 } }), e = createEnv('qingluo'); e.setWeather('storm', 0); const c = cnt({ env: e.s }); expect(a.big).toBeGreaterThan(0.035); expect(a.big).toBeLessThan(0.065); expect(a.gold).toBeGreaterThan(0.011); expect(a.gold).toBeLessThan(0.023); expect(b.big).toBeGreaterThan(a.big * 2.2); expect(b.gold).toBeGreaterThan(a.gold * 2); expect(a.mood).toBeGreaterThan(0.45); expect(a.mood).toBeLessThan(0.55); expect(c.lie).toBeGreaterThan(a.lie * 1.4);
  });
  it('老相识会回来，只在它该出现的地方', () => { const eco = createEcology(), f: FishInstance = { uid: 'old', sp: 'guitoudao', len: 1.7, mass: 30, tier: 4, pow: 3.5, seed: 1, scar: 1 }, hit = (z: string, h: number) => { const e = createEnv('qingluo'); e.setWeather('clear', 0); e.setTime(h); let n = 0; const rng = new Rng(2); for (let i = 0; i < 800; i++) if (eco.roll(q('qingluo', z, { rivals: [f], rng, env: e.s, depth: 12 }))!.fish.uid === 'old') n++; return n; }; expect(hit('q8', 12)).toBeGreaterThan(30); expect(hit('q1', 23)).toBeLessThan(25); });
  it('界面查询：水情归一、说得出话、说得清它为什么不来', () => {
    const eco = createEcology(); for (const r of REGION_LIST) for (const z of r.zones) { const w = eco.water(q(r.id, z.id)); expect(w.lines.length).toBeGreaterThan(0); expect(w.wait[0]).toBeLessThanOrEqual(w.wait[1]); if (w.top.length) expect(w.top.reduce((a, x) => a + x.p, 0)).toBeGreaterThan(0.93); }
    const k = q('qingluo', 'q1', { depth: 3 }); expect(eco.why('shiban', k).text).toContain('礁石'); expect(eco.why('shading', { ...k, bait: { id: 'x', tags: ['plant'] } }).text).toContain('饵'); expect(eco.why('tunzhou', k).text).toContain('弦上'); expect(eco.why('shading', k).text).toContain('条件都对');
  });
});
describe('只认地方的鱼', () => {
  const shy = SPECIES.filter((s) => s.spots), at = (s: (typeof SPECIES)[number], zone: string, open: boolean) => { const R = REGIONS[s.regions[0]!], z = R.zones.find((k) => k.id === zone)!, env = createEnv(R, 1), sec = z.secret, wx = s.weathers?.[0] ?? sec?.weather?.[0] ?? 'clear'; env.setWeather(wx, 0); env.setTime(sec?.time ? (open ? sec.time[0] + 0.2 : sec.time[1] + 3) : { dawn: 6, day: 12, dusk: 18.4, night: 23 }[s.times?.[0] ?? 'day']); if (!open && sec?.weather) env.setWeather(R.weather.find((w) => !sec.weather!.includes(w.id))!.id, 0); return q(R.id, zone, { env: env.s, depth: (s.depth[0] + Math.min(s.depth[1], z.depth)) / 2, bait: { id: 'x', tags: s.baits } }); };
  it('只在自己的钓点咬钩，秘境没开就不来，界面说得出去哪儿找', () => {
    const eco = createEcology(); expect(shy.length).toBeGreaterThan(6); for (const s of shy) { const R = REGIONS[s.regions[0]!], w = (k: BiteQuery) => share(eco.table(k), s.id); expect(R.zones.map((z) => z.id), s.id).toEqual(expect.arrayContaining(s.spots!)); expect(w(at(s, s.spots![0]!, true)), s.name).toBeGreaterThan(0.02);
      for (const z of R.zones) if (!s.spots!.includes(z.id)) expect(w(at(s, z.id, true)), `${s.name} 跑到 ${z.name}`).toBe(0); if (R.zones.find((z) => z.id === s.spots![0])!.secret) expect(w(at(s, s.spots![0]!, false)), s.name).toBe(0); const other = R.zones.find((z) => !s.spots!.includes(z.id))!; expect(eco.why(s.id, at(s, other.id, true)).text, s.name).toContain(R.zones.find((z) => z.id === s.spots![0])!.name); }
  });
  it('当掠食影时也一样：不在它的地盘就不会循着活饵来', () => { const eco = createEcology(); for (const s of shy.filter((x) => x.eats?.length)) { const R = REGIONS[s.regions[0]!], prey = speciesIn(R.id).find((p) => eaters(p, R.id, {}).includes(s)); if (!prey) continue; const z = R.zones.find((k) => !s.spots!.includes(k.id))!; for (let i = 0; i < 60; i++) for (const f of eco.predators([{ inst: { uid: 'a', sp: prey.id, len: 1, mass: 1, tier: prey.tier, pow: 5, seed: 1 }, quality: 50 }], q(R.id, z.id, { rng: new Rng(i + 1) }), 9)) expect(f.sp).not.toBe(s.id); } });
});
describe('以鱼钓鱼', () => {
  const link = (id: string, r: RegionId) => { const s = SPECIES_MAP.get(id)!, G = REGION_G[r]; return { inst: { uid: 'a', sp: id, len: s.len[0], mass: 1, tier: s.tier, pow: Math.min(Math.max(s.tier, G - 2), G + 1), seed: 1 } as FishInstance, quality: 50 }; };
  it('来的都是吃它的，两到三道，至少一道不高于吃力；级差以 0 与 +1 为主', () => {
    const eco = createEcology(), st = [0, 0, 0, 0]; for (const r of filled) for (const s of speciesIn(r.id)) { if (s.tier > 7) continue; const G = REGION_G[r.id]; for (let i = 0; i < 40; i++) { const p = eco.predators([link(s.id, r.id)], q(r.id, r.zones[i % r.zones.length]!.id, { rng: new Rng(i * 7 + 1) }), G); const can = eaters(s, r.id, {}); if (!can.length) { expect(p).toEqual([]); continue; } expect(p.length).toBeGreaterThanOrEqual(2); expect(p.length).toBeLessThanOrEqual(3); for (const f of p) { const e = SPECIES_MAP.get(f.sp)!; expect(eatsIt(e, s)).toBe(true); expect(e.tier).toBeLessThan(9); if (e.clan !== 'whale') st[e.tier - s.tier]!++; } expect(p.some((f) => oddsOf(f.pow, G) <= 2), s.id).toBe(true); expect(eco.baitable(link(s.id, r.id), q(r.id, r.zones[0]!.id))).toBe(true); } }
    const t = st.reduce((a, b) => a + b, 0); if (t) { expect((st[0]! + st[1]!) / t).toBeGreaterThan(0.45); expect(st[3]! / t).toBeLessThan(0.12); }
  });
  it('七级及以下的鱼都有天敌，来客级差靠近 45/40/15', () => {
    const st = [0, 0, 0, 0], W = [0.45, 0.4, 0.15, 0.02], lone: string[] = []; for (const r of filled) for (const s of speciesIn(r.id).filter((x) => x.tier <= 7)) { const e = eaters(s, r.id, {}); if (!e.length) lone.push(s.name); const w = W.map((x, k) => (e.some((p) => p.clan !== 'whale' && p.tier - s.tier === k) ? x : 0)), t = w.reduce((a, b) => a + b, 0); if (t) w.forEach((x, k) => (st[k]! += x / t)); }
    expect(lone).toEqual([]); const t = st.reduce((a, b) => a + b, 0); expect(st[0]! / t).toBeGreaterThan(0.25); expect(st[1]! / t).toBeLessThan(0.55); expect(st[2]! / t).toBeLessThan(0.22); expect(st[3]! / t).toBeLessThan(0.03);
  });
  it('装备再差，也次次有一道不高于吃力——开局第一条链就靠它', () => {
    const eco = createEcology(); for (const r of filled) for (const gear of [1, REGION_G[r.id] - 2, REGION_G[r.id] - 1]) for (const s of speciesIn(r.id)) { if (s.tier > 7 || !eaters(s, r.id, {}).some((e) => e.tier < 9)) continue; for (const n of [0, 1, 4]) for (let i = 0; i < 9; i++) { const p = eco.predators(Array.from({ length: n + 1 }, () => link(s.id, r.id)), q(r.id, r.zones[0]!.id, { rng: new Rng(i * 13 + 1) }), gear), min = Math.min(...p.map((f) => f.pow)) + 0.2 * n; expect(oddsOf(min, gear), `${r.name} ${s.name} 装备 ${gear} 第 ${n + 1} 环`).toBeLessThanOrEqual(2); for (const f of p) { const e = SPECIES_MAP.get(f.sp)!; expect(f.len).toBeGreaterThanOrEqual(e.len[0] * 0.99); expect(f.mass).toBeGreaterThan(0); } } }
  });
  it('海主要剧情开了锁才来，只看食性', () => { const eco = createEcology(), seen = (flags: Record<string, number>, prey: string) => { let n = 0; for (let i = 0; i < 300; i++) if (eco.predators([link(prey, 'qingluo')], q('qingluo', 'q8', { flags, rng: new Rng(i + 1) }), 2.5).some((f) => f.sp === 'tunzhou')) n++; return n; }; expect(seen({}, 'guitoudao')).toBe(0); expect(seen({ lord_tunzhou: 1 }, 'guitoudao')).toBeGreaterThan(60); expect(seen({ lord_tunzhou: 1 }, 'shading')).toBe(0); });
  it('环数越多巨物越多', () => { const eco = createEcology(), big = (n: number) => { let b = 0, t = 0; for (let i = 0; i < 2500; i++) for (const f of eco.predators(Array.from({ length: n }, () => link('shading', 'qingluo')), q('qingluo', 'q2', { rng: new Rng(i + 1) }), 3)) { t++; b += +!!f.big; } return b / t; }; expect(big(4)).toBeGreaterThan(big(1) * 1.4); });
});
describe('钓点', () => {
  it('归类与秘境', () => { const r = REGIONS.qingluo; expect(locate(r, 40, 60, 6).zone?.id).toBe('q1'); expect(locate(r, 0, -300, 8).kind).toBe('shore'); expect(locate(r, 0, -300, 28).kind).toBe('open'); expect(locate(REGIONS.tianhai, 0, 0, 90).kind).toBe('sky'); const e = createEnv('qingluo'), z = r.zones.find((k) => k.id === 'q7')!; e.setTime(5.5); expect(secretOpen(z, e.s)).toBe(true); expect(zoneAt(r, z.x, z.z, e.s)?.id).toBe('q7'); e.setTime(12); expect(secretOpen(z, e.s)).toBe(false); expect(zoneAt(r, z.x, z.z, e.s)).toBeNull(); expect(zoneAt(r, z.x, z.z, e.s, true)?.id).toBe('q7'); });
  it('锁定时刻的海里，秘境仍按真实钟点开', () => { const e = createEnv('liuli'), z = REGIONS.liuli.zones.find((k) => k.id === 'n7')!; e.setTime(3); expect(secretOpen(z, e.s)).toBe(true); e.setTime(12); expect(secretOpen(z, e.s)).toBe(false); });
  it('每片海的秘境都有机会开', () => { for (const r of REGION_LIST) for (const z of r.zones.filter((k) => k.secret)) { if (z.secret!.weather) expect(z.secret!.weather.some((w) => r.weather.some((x) => x.id === w)), z.name).toBe(true); let open = 0; for (let s = 1; s <= 4; s++) { const e = createEnv(r, s); for (let t = 0; t < 12000; t += 5) { e.tick(5); open += +secretOpen(z, e.s); } } expect(open, z.name).toBeGreaterThan(0); } });
  it('每日鱼汛可复现、在本海域、钓得到', () => { for (const r of filled) for (let d = 1; d < 8; d++) { const a = dailyRun(r, d, 1)!; expect(dailyRun(r, d, 1)).toEqual(a); expect(SPECIES_MAP.get(a.sp)!.zones).toContain(a.zone.kind); } const k = biteQuery({ region: REGIONS.qingluo, x: 40, z: 60, floor: 6, depth: 99, env: createEnv('qingluo').s, rng: new Rng(1) }); expect(k.depth).toBeLessThan(6); expect(k.zone?.id).toBe('q1'); });
});

describe('任务点名的鱼', () => {
  it('水情与饵都对了至少占一成多，差一样照旧不来', () => {
    const R = REGIONS.qingluo, z = R.zones.find((k) => k.name === '花礁园')!, env = createEnv(R, 3), eco = createEcology(), s = SPECIES_MAP.get('haima')!; env.setWeather('clear', 0); env.setTime(6);
    const share = (want: string[], bait: BaitTag) => { const t = eco.table(biteQuery({ region: R, x: z.x, z: z.z, floor: z.depth, depth: z.depth * 0.7, env: env.s, rng: new Rng(1), want, bait: { id: 'x', tags: [bait] } })), sum = t.reduce((a, x) => a + x.w, 0); return (t.find((x) => x.sp === 'haima')?.w ?? 0) / sum; };
    expect(share(['haima'], s.baits[0]!)).toBeGreaterThan(0.12); expect(share(['haima'], s.baits[0]!)).toBeGreaterThanOrEqual(share([], s.baits[0]!)); expect(share(['haima'], TAGS.flat().find((t) => !s.baits.includes(t))!)).toBeLessThan(0.05); expect(share(['hundun'], 'spirit')).toBe(share([], 'spirit'));
  });
});
