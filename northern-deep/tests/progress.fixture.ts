// 成长测试的公共替身：小号构筑注册表、三个任务、造一竿结果。
import type { Clan, EnvState, RegionId, SpeciesId } from '../src/core/types';
import type { QuestDef } from '../src/data/quests/types';
import { SPECIES_MAP } from '../src/data/species';
import type { BaitDef, BuildRegistry, GearDef, Preset, SchoolDef, SkillNode } from '../src/sim/build/api';
import { BASE_STATS, foldStats } from '../src/sim/fight/api';
import type { ActiveSkill, FightResult, FishInstance, Outcome, Passive, Stats } from '../src/sim/fight/api';
import type { BuildDeps } from '../src/sim/progress/deps';
const gear = (id: string, slot: GearDef['slot'], tier: number, rarity: number, price?: number, craft?: Record<string, number>): GearDef => ({ id, name: id, slot, tier: tier as GearDef['tier'], rarity: rarity as GearDef['rarity'], mods: {}, desc: '', price, craft });
const node = (id: string, school: 'bengshan' | 'liushui', kind: SkillNode['kind'], row: number, need: number, max: number): SkillNode => ({ id, school, kind, row, col: 0, need, max });
const school = (id: 'bengshan' | 'liushui'): SchoolDef => ({ id, name: id, motto: '', desc: '', color: '', ink: '', nodes: [node(id + '.a1', id, 'active', 0, 0, 3), node(id + '.a2', id, 'active', 0, 0, 3), node(id + '.p1', id, 'passive', 0, 0, 2), node(id + '.p2', id, 'passive', 1, 3, 2), node(id + '.h', id, 'heart', 2, 6, 1), node(id + '.u', id, 'ult', 3, 9, 2)] });
const act = (id: string, ult = false): ActiveSkill => ({ id, name: id, school: 'bengshan', cost: 20, cd: 8, tags: [], desc: () => '', cast: () => {}, ai: () => 0, ult });
const map = <T extends { id: string }>(a: T[]) => new Map(a.map((x) => [x.id, x]));
export const PRESET: Preset = { name: '', gear: { rod: 'rod1', reel: 'reel1', line: 'line1', hook: 'hook1' }, bait: 'worm', actives: [null, null, null, null], ult: null, hearts: [null, null], souls: [null, null, null, null, null, null], companions: [null, null, null], bond: null, nodes: {} };
const soul = (id: string): Passive => ({ id: 'soul:' + id, name: id, max: 3, desc: () => '' });
export const REG: BuildRegistry = {
  gear: map([gear('rod1', 'rod', 1, 1), gear('reel1', 'reel', 1, 1), gear('line1', 'line', 1, 1), gear('hook1', 'hook', 1, 1), gear('rod2', 'rod', 2, 2, 150), gear('rod3', 'rod', 3, 3, 320), gear('rod4', 'rod', 4, 4, undefined, { iron: 4, 'core:qingluo': 2 }), gear('line3', 'line', 3, 2, 260)]),
  baits: map([{ id: 'worm', name: '蚯蚓', tags: ['worm'], tier: 1, price: 2, desc: '' }, { id: 'shrimp', name: '虾', tags: ['shrimp'], tier: 2, price: 5, desc: '' }, { id: 'lure', name: '亮片', tags: ['shiny'], tier: 2, price: 60, desc: '', reusable: true }, { id: 'eye', name: '夜眼', tags: ['glow'], tier: 5, price: 40, desc: '' }] as BaitDef[]),
  schools: new Map([['bengshan', school('bengshan')], ['liushui', school('liushui')]]), actives: map(['bengshan.a1', 'bengshan.a2', 'liushui.a1', 'liushui.a2'].map((x) => act(x)).concat(act('bengshan.u', true), act('liushui.u', true))),
  passives: new Map(), souls: new Map([...SPECIES_MAP.keys()].map((k) => [k, soul(k)])), songs: new Map(), bonds: new Map([['bond', { id: 'bond', name: '共鸣', school: ['bengshan', 'liushui'], desc: () => '' }]]),
};
export const BUILD: BuildDeps = {
  registry: REG, defaultPreset: () => structuredClone(PRESET),
  compileLoadout: (b) => { const g = Object.values(b.preset.gear).map((id) => Math.max(REG.gear.get(id)!.tier, b.forge?.[id] ?? 0) + 0.05 * (b.plus[id] ?? 0)); const mods = (b.extra ?? []).map((x) => (typeof x.def.mods === 'function' ? x.def.mods(x.lv) : x.def.mods ?? {})); const stats: Stats = foldStats(BASE_STATS, mods.map((m) => ({ m }))); return { gear: g[0]! * 0.5 + g[1]! * 0.2 + g[2]! * 0.2 + g[3]! * 0.1, stats, mods, songs: [], actives: [], passives: b.extra ?? [], schools: {}, companions: b.companions, look: { rod: '', reel: '', line: '' } }; },
};
export const QUESTS3: QuestDef[] = [
  { id: 't1', name: '开张', kind: 'main', chapter: 1, region: 'qingluo', auto: true, self: true, intro: [{ who: 'pangju', text: '先钓两条沙丁。' }], steps: [{ text: '钓两条沙丁', goal: { g: 'catch', sp: 'shading', n: 2 }, lines: [{ text: '够了。' }] }, { text: '回港', goal: { g: 'go', region: 'qingluo', harbor: 'home' } }, { text: '找胖橘', goal: { g: 'talk', npc: 'pangju' }, lines: [{ who: 'pangju', text: '卖不卖？', choices: [{ text: '卖', flag: 'sold_first' }, { text: '不卖', flag: 'mood=2' }] }] }], reward: { coin: 100, xp: 20, soul: 'shading' } },
  { id: 't2', name: '两环', kind: 'main', chapter: 1, giver: 'zhuang', region: 'qingluo', auto: true, need: { done: ['t1'] }, steps: [{ text: '接出两环', goal: { g: 'chain', n: 2 } }, { text: '用逆压两次', goal: { g: 'tech', tech: 'oppose', n: 2 } }], reward: { coin: 50, unlock: 'qianyu', flags: ['met_zhuang'], items: { shrimp: 5, 'letter1': 1 } } },
  { id: 's1', name: '三样鱼', kind: 'side', chapter: 1, giver: 'xiaoluo', region: 'qingluo', need: { level: 2, flags: ['!sold_out'] }, steps: [{ text: '三种不同的鱼', goal: { g: 'catch', kinds: true, n: 3 } }, { text: '交三份木料', goal: { g: 'have', mat: 'wood', n: 3, take: true } }], reward: { pearl: 1 } },
];
let uid = 0;
export function fish(sp: SpeciesId, o: Partial<FishInstance> = {}): FishInstance { const s = SPECIES_MAP.get(sp)!, len = o.len ?? (s.len[0] + s.len[1]) / 2; return { uid: 'f' + ++uid, sp, len, mass: s.k * len ** 3 * 1000, tier: s.tier, pow: s.pow ?? s.tier, seed: uid, ...o }; }
export function result(links: FishInstance[], o: Partial<FightResult> = {}, q = 60, outcome: Outcome = 'landed'): FightResult {
  const won = outcome === 'landed' || outcome === 'released', kept = won ? links : links.slice(0, -1); // 与 sim.ts compile 同口径：没留住的那条在 lost 里
  return { outcome, time: 30, links: kept.map((inst) => ({ inst, quality: q })), ...(won || outcome === 'left' || !links.length ? {} : { lost: links[links.length - 1] }), quality: q, perfects: 2, goods: 2, misses: 1, maxCombo: 3, techs: { oppose: { perfect: 1, good: 1, miss: 0 } }, minLineHp: 60, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: {}, songs: 0, crashes: 0, breaks: 1, earlies: 0, strings: 0, stageTimes: [], end: { hp: 60, hpMax: 100, jin: 0, res: {}, store: {} }, ...o };
}
export const ENV = (o: Partial<EnvState> = {}): EnvState => ({ region: 'qingluo', time: 12, sunDir: [0, 1, 0], moonDir: [0, -1, 0], weather: 'clear', next: 'clear', mix: 0, cloud: 0, rain: 0, snow: 0, fog: 0, lightning: 0, aurora: 0, ash: 0, wind: 4, windDir: 0, slot: 'day', ...o });
export const at = (region: RegionId = 'qingluo', zone?: string, o: Partial<EnvState> = {}) => ({ region, zone, env: ENV(o) });
export const mem = () => { const m = new Map<string, string>(); return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); }, remove: (k: string) => { m.delete(k); } }; };
export type { Clan };
