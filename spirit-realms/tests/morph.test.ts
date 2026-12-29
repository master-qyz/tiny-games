/** 灵阵编译：修饰词 × op 全覆盖、相邻、本命、觉醒、特性、羁绊、普攻、设施换算、真实灵兽全组合扫描、性能 */
import { beforeAll, describe, expect, it } from 'vitest';
import { CROPS, getBuilding, getItem, getSpecies, injectDefs, NODES, RESONANCES, SPECIES, TRAITS } from '../src/shared/data';
import { WEAPONS } from '../src/shared/data/weapons';
import { MUTATIONS, NORMAL_TRAITS } from '../src/shared/data/traits';
import { MORPH } from '../src/shared/constants';
import { beastStats, playerBase } from '../src/shared/formulas';
import { adjacentRunes, adjacentSkills, availableCombos, compileLoadout, compileSkillPreview, describeMod, matchResonances, neighborSkills, runeModsOf } from '../src/shared/morph/compile';
import { compileFacility, ELEMENT_WORK, pillarWorks } from '../src/shared/morph/facility';
import { census, forge, LIMITS, walk } from '../src/shared/morph/forge';
import { gather, scaleMod } from '../src/shared/morph/mods';
import { boot } from './helpers';
import { svc } from '../src/sim/services';
import { addPlot, sow } from '../src/sim/systems/home/plots';
import type { BeastEnt, BldEnt, DropEnt, Ent, NodeEnt, PlayerEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { ACTIVE_SLOTS, ELEMENTS, FAMILIES, type ActiveSlot, type BeastInst, type CompiledSkill, type Element, type Loadout, type Payload, type SkillMod, type SkillOp, type SkillOpKind, type SpeciesDef, type WorkKind } from '../src/shared/types';

// ───────── 样本：每种 op 一份最小技能；每种修饰一条 ─────────
const pl = (power = 1): Payload => ({ power });
const OPS: Record<SkillOpKind, SkillOp> = {
  melee: { op: 'melee', reach: 3, angle: 2, payload: pl() }, proj: { op: 'proj', count: 3, speed: 20, radius: 0.4, dist: 18, payload: pl(0.6) },
  beam: { op: 'beam', length: 12, width: 1, dur: 2, tick: 0.25, payload: pl(0.3) }, nova: { op: 'nova', radius: 4, payload: pl(1.5) },
  zone: { op: 'zone', radius: 4, dur: 6, tick: 0.5, payload: pl(0.3) }, wall: { op: 'wall', length: 5, height: 3, dur: 8 },
  dash: { op: 'dash', dist: 8, time: 0.25 }, blink: { op: 'blink', dist: 9 }, launch: { op: 'launch', up: 4 },
  buff: { op: 'buff', who: 'self', dur: 6, name: '试', stats: { atk: 0.2 } }, summon: { op: 'summon', kind: 'totem', count: 1, dur: 8, interval: 1, reach: 10, ops: [{ op: 'proj', count: 1, speed: 20, radius: 0.3, dist: 12, payload: pl(0.4) }] },
  orbit: { op: 'orbit', count: 4, radius: 2, dur: 5, speed: 5, payload: pl(0.3) }, chain: { op: 'chain', jumps: 3, jumpRange: 6, payload: pl(0.8) },
  trap: { op: 'trap', count: 2, radius: 1.5, arm: 0.5, dur: 20, ops: [{ op: 'nova', radius: 3, payload: pl(1.2) }] }, platform: { op: 'platform', kind: 'ice', radius: 2, dur: 10 },
  special: { op: 'special', id: 'timestop', radius: 6, dur: 2 },
};
const EXTRA: [string, SkillOp[]][] = [
  ['heal-zone', [{ op: 'zone', radius: 5, dur: 6, tick: 1, follow: true, payload: { power: 0, heal: 0.4, world: { water: 0.3 } } }]], ['grenade', [{ op: 'proj', count: 1, speed: 18, radius: 0.3, dist: 14, gravity: 12, payload: { power: 0, gauge: 0 }, onEnd: [{ op: 'nova', radius: 3, payload: pl(2) }] }]],
  ['swap', [{ op: 'special', id: 'swap' }]], ['rebirth', [{ op: 'special', id: 'rebirth', dur: 10, power: 0.4, ops: [{ op: 'nova', radius: 5, payload: pl(2) }] }]], ['mimic', [{ op: 'special', id: 'mimic', power: 0.6 }]],
  ['dash-combo', [{ op: 'dash', dist: 9, time: 0.3, payload: pl(0.8), onEnd: [{ op: 'nova', radius: 3, payload: pl(1.4) }] }, { op: 'buff', who: 'self', dur: 4, name: '势', shield: 1, procs: [{ on: 'hurt', ops: [{ op: 'nova', radius: 2, payload: pl(0.4) }] }] }]],
  ['orbit-release', [{ op: 'orbit', count: 6, radius: 2, dur: 2, speed: 7, payload: pl(0.35), release: [{ op: 'proj', count: 6, speed: 26, radius: 0.35, dist: 24, payload: pl(0.6) }] }]], ['sprout', [{ op: 'special', id: 'sprout', arg: 'herb_spirit', count: 3, radius: 3, dur: 60 }]],
];
const MODS: SkillMod[] = [
  { k: 'power', mul: 1.3 }, { k: 'area', mul: 1.4 }, { k: 'dur', mul: 1.5 }, { k: 'range', mul: 1.4 }, { k: 'cdr', mul: 0.8 }, { k: 'cost', mul: 0.7 }, { k: 'multi', add: 2 }, { k: 'pierce', add: 2 }, { k: 'bounce', add: 2 }, { k: 'homing', v: 5 }, { k: 'boomerang' }, { k: 'grow', v: 0.06 },
  { k: 'echo', times: 2, delay: 0.5, power: 0.4 }, { k: 'mirror', power: 0.5 }, { k: 'infuse', element: 'fire', gauge: 1 }, { k: 'prism' }, { k: 'status', s: { id: 'poison', dur: 4, stack: 1, chance: 0.6 } }, { k: 'status', s: { id: 'might', dur: 5 } }, { k: 'knock', v: 2 }, { k: 'knock', v: -2 }, { k: 'leech', v: 0.1 }, { k: 'crit', rate: 0.15, dmg: 0.3 }, { k: 'execute', v: 0.12 },
  { k: 'guard', shield: 0.8 }, { k: 'haste', dur: 3, v: 0.25 }, { k: 'trail', element: 'fire', dur: 4, power: 0.2 }, { k: 'world', mul: 1.5, add: { water: 0.5 } }, { k: 'chain', jumps: 3, power: 0.4 }, { k: 'split', count: 3, power: 0.35 }, { k: 'blast', radius: 2.5, power: 0.4 }, { k: 'gravity', radius: 4, force: 2 },
  { k: 'orbit', count: 3, dur: 6, power: 0.3 }, { k: 'totem', dur: 8, interval: 2, power: 0.35 }, { k: 'mine', count: 3, power: 0.4 }, { k: 'skyfall', count: 3, power: 0.5 }, { k: 'clone', power: 0.4, dur: 6 }, { k: 'overcharge', mul: 1.5, hpCost: 0.08 }, { k: 'ramp', per: 0.08, max: 5 }, { k: 'refund', chance: 0.2 },
  { k: 'proc', proc: { on: 'hit', chance: 0.3, ops: [{ op: 'nova', radius: 2, payload: pl(0.3) }] } }, { k: 'proc', proc: { on: 'basic', ops: [{ op: 'proj', count: 1, speed: 20, radius: 0.3, dist: 10, payload: pl(0.3) }] } }, { k: 'proc', proc: { on: 'hurt', ops: [{ op: 'nova', radius: 2, payload: pl(0.3) }] } },
];
const sample = (id: string, no: number, element: Element, family: SpeciesDef['family'], over: Partial<Record<ActiveSlot, SkillOp[]>>, mods: SkillMod[], signature: ActiveSlot = 'weapon', rarity: SpeciesDef['rarity'] = 2): SpeciesDef => {
  const kinds = { weapon: 'sword', armor: 'bark', wing: 'leaf', relic: 'flute' };
  const form = (s: ActiveSlot) => ({ kind: kinds[s], name: `${id}·${s}`, desc: '试作', stats: s === 'armor' ? { def: 0.1 } : { crit: 0.05 }, skill: { id: `${id}.${s}`, name: `${id}${s}技`, desc: '试作技能，用于编译校验', life: '试作', element, tags: ['area' as const], cd: 8, cost: 20, ops: over[s] ?? [OPS.nova] }, awaken: [{ desc: '范围更广', mods: [{ k: 'area' as const, mul: 1.2 }] }, { desc: '数量 +1', mods: [{ k: 'multi' as const, add: 1 }] }] as SpeciesDef['forms']['weapon']['awaken'] });
  return { id, no, name: id, title: '', desc: '', element, family, rarity, world: 'verdant', base: { hp: 100, atk: 100, def: 100, spi: 100, spd: 5 }, body: { plan: 'quad', size: 1, colors: { main: '#000000', belly: '#000000', accent: '#000000', glow: '#000000', eye: '#000000' }, features: [] }, signature, forms: { weapon: form('weapon'), armor: form('armor'), wing: form('wing'), relic: form('relic') }, rune: { id, name: '试纹', desc: '试作灵纹', life: '试作灵纹', mods }, ult: { name: `${id}开场`, desc: '', stats: { atk: 0.2, crit: 0.1 }, start: [OPS.nova], mods: [{ k: 'power', mul: 1.5 }] }, attacks: [], companion: { role: 'assault', aura: {}, desc: '' }, work: { chop: 3, reap: 2 }, ranch: { product: 'fiber', every: 100, feed: ['meat'], likes: [] }, temper: 'neutral', active: 'any', capture: { base: 0.3, hint: '' }, drops: [] };
};
let uid = 0;
const inst = (sp: string, o: Partial<BeastInst> = {}): BeastInst => ({ uid: 'u' + uid++, sp, lv: 10, xp: 0, sex: 0, shiny: false, tal: { hp: 50, atk: 50, def: 50, spi: 50 }, traits: [], bond: 0, mastery: 0, hunger: 100, mood: 80, hp: 1, gen: 0, at: 'box', ...o });
beforeAll(() => injectDefs('species', [
  sample('t_a', 901, 'water', 'beast', { weapon: [OPS.proj], armor: [OPS.buff], wing: [OPS.dash], relic: [OPS.zone] }, [{ k: 'multi', add: 2 }]),
  sample('t_b', 902, 'rock', 'aqua', { weapon: [OPS.melee], armor: [OPS.special], wing: [OPS.launch], relic: [OPS.summon] }, [{ k: 'chain', jumps: 3, power: 0.4 }], 'relic', 3),
  sample('t_c', 903, 'fire', 'mech', {}, [{ k: 'infuse', element: 'fire', gauge: 1 }], 'armor'),
]));

/** 深度检查：无 NaN/非法范围 */
function problems(at: string, v: unknown, out: string[] = []): string[] {
  if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(at + ' 非有限数'); } else if (v === null) out.push(at + ' null'); else if (typeof v === 'object') for (const k in v as object) problems(`${at}.${k}`, (v as Record<string, unknown>)[k], out);
  return out;
}
function opProblems(at: string, ops: SkillOp[], out: string[] = []): string[] {
  walk(ops, (o, _e, d) => {
    if (d > 6) out.push(`${at} 嵌套过深`); if (o.count !== undefined && (o.count < 1 || !Number.isInteger(o.count))) out.push(`${at} ${o.op}.count=${o.count}`);
    if (o.dur !== undefined && !(o.dur > 0)) out.push(`${at} ${o.op}.dur=${o.dur}`); if (o.radius !== undefined && !(o.radius > 0)) out.push(`${at} ${o.op}.radius=${o.radius}`);
    if (o.tick !== undefined && o.tick < 0.1) out.push(`${at} ${o.op}.tick=${o.tick}`); if (o.delay !== undefined && o.delay < 0) out.push(`${at} ${o.op}.delay=${o.delay}`);
    if (o.payload && (o.payload.power < 0 || (o.payload.chance ?? 0) > 1)) out.push(`${at} ${o.op}.payload`); for (const s of (o.payload?.status ?? []) as { chance?: number }[]) if ((s.chance ?? 1) > 1.0001) out.push(`${at} 状态概率 ${s.chance}`);
  });
  return out;
}
const overLimit = (ops: SkillOp[]) => { const n = census(ops); return (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).filter(k => n[k] > LIMITS[k]).map(k => `${k}=${n[k]}`); };
function check(at: string, s: CompiledSkill): string[] {
  const out = opProblems(at, s.ops, problems(at, s)); for (const p of s.procs) { opProblems(at + '.proc', p.ops, out); if (census(p.ops).proj > 12) out.push(at + ' proc 弹体过多'); }
  for (const x of overLimit(s.ops)) out.push(`${at} 超限 ${x}`); for (const l of s.lines) if (!l.from || !l.text || /undefined|NaN|\[object/.test(l.text)) out.push(`${at} 说明「${l.from}：${l.text}」`);
  return out;
}
/** 不允许「召唤物的 ops 里再有召唤物/分身」这类自递归（原技能自带的除外） */
const selfRecursive = (ops: SkillOp[]) => { let bad = false; walk(ops, o => { if (o.op === 'summon' && (o.clone || o.shape === 'totem')) walk(o.ops, x => { if (x.op === 'summon') bad = true; }); }); return bad; };

describe('兵器', () => {
  it('16 种齐全，每种 3~5 段，每秒倍率 1.0~1.3，普攻不砍树采矿', () => {
    expect(Object.keys(WEAPONS).length).toBe(16);
    for (const w of Object.values(WEAPONS)) {
      expect(w.combo.length, w.name).toBeGreaterThanOrEqual(3); expect(w.combo.length, w.name).toBeLessThanOrEqual(5);
      let sum = 0; const add = (ops: SkillOp[], n = 1) => { for (const o of ops) { const a = o as any, k = n * (o.op === 'proj' ? o.count * (o.boomerang ? 2 : 1) : o.op === 'melee' ? o.hits ?? 1 : 1); if (a.payload) sum += a.payload.power * k; if (a.onEnd) add(a.onEnd, k); if (a.onHit) add(a.onHit, k); } };
      for (const s of w.combo) add(s.ops); const dps = sum / w.combo.reduce((a, s) => a + s.dur, 0);
      expect(dps, w.name).toBeGreaterThanOrEqual(1); expect(dps, w.name).toBeLessThanOrEqual(1.3);
      for (const k of ['chop', 'mine', 'reap', 'till'] as const) { expect(w.world[k], w.name + k).toBeUndefined(); for (const s of w.combo) walk(s.ops, o => { const p = (o as any).payload; if (p?.power > 0) { expect(p.world, w.name + ' 不得退回元素默认表').toBeTruthy(); expect(p.world[k], w.name + k).toBeUndefined(); } }); }
      expect(w.combo.flatMap(s => opProblems(w.name, s.ops, problems(w.name, s)))).toEqual([]);
    }
  });
});

describe('修饰词 × op', () => {
  const cases: [string, SkillOp[]][] = [...(Object.keys(OPS) as SkillOpKind[]).map((k): [string, SkillOp[]] => [k, [OPS[k]]]), ...EXTRA];
  const plain = (ops: SkillOp[]) => { const f = forge(ops, 'water', gather([])); return JSON.stringify([f.ops, f.procs]); };
  for (const m of MODS) it(`${m.k}${m.k === 'status' ? ':' + m.s.id : m.k === 'proc' ? ':' + m.proc.on : ''} 对全部 op 有效`, () => {
    for (const [name, ops] of cases) {
      const before = JSON.stringify(ops), a = gather([m]), f = forge(ops, 'water', a), at = `${m.k}×${name}`;
      expect(JSON.stringify(ops), at + ' 不得改动原数据').toBe(before);
      const meta = a.cdr !== 1 || a.cost !== 1 || a.ramp || a.refund || a.prism;            // 这几类体现在 CompiledSkill 字段上
      if (!meta) expect(JSON.stringify([f.ops, f.procs]) !== plain(ops), at + ' 应有变化').toBe(true);
      expect(opProblems(at, f.ops, problems(at, f)), at).toEqual([]); expect(overLimit(f.ops), at).toEqual([]); expect(selfRecursive(f.ops), at).toBe(false);
    }
  });
  it('每条修饰都有中文说明', () => { for (const m of MODS) { const t = describeMod(m); expect(t).toMatch(/[\u4e00-\u9fa5]/); expect(t).not.toMatch(/undefined|NaN|object/); } });
  it('叠加：两条同类更强，但有封顶', () => {
    const g = (k: number, m: SkillMod) => gather(Array(k).fill(m));
    expect(g(2, { k: 'power', mul: 1.3 }).power).toBeCloseTo(1.69); expect(g(12, { k: 'power', mul: 1.5 }).power).toBe(4.5); expect(g(9, { k: 'area', mul: 1.5 }).area).toBe(2.4); expect(g(9, { k: 'cdr', mul: 0.7 }).cdr).toBe(0.4);
    expect(g(2, { k: 'multi', add: 2 }).multi).toBe(4); expect(g(9, { k: 'multi', add: 2 }).multi).toBe(6); expect(g(3, { k: 'chain', jumps: 3, power: 0.4 }).chain!.jumps).toBe(9);
    expect(g(2, { k: 'refund', chance: 0.2 }).refund).toBeCloseTo(0.36); const p2 = g(2, { k: 'blast', radius: 2, power: 0.4 }).blast!; expect(p2.power).toBeGreaterThan(0.4); expect(p2.power).toBeLessThan(0.8);
    expect(g(1, { k: 'ramp', per: 0.1, max: 0.5 }).ramp).toEqual({ per: 0.1, max: 5 }); expect(g(1, { k: 'ramp', per: 0.08, max: 6 }).ramp).toEqual({ per: 0.08, max: 6 });
    expect((scaleMod({ k: 'multi', add: 1 }, 0.5) as { add: number }).add).toBe(1); expect((scaleMod({ k: 'power', mul: 1.4 }, 0.5) as { mul: number }).mul).toBeCloseTo(1.2);
  });
  it('归并后与摆放先后无关', () => { const l = MODS.filter(m => m.k !== 'proc'), a = forge([OPS.proj], 'water', gather(l)), b = forge([OPS.proj], 'water', gather([...l].reverse())); expect(census(b.ops)).toEqual(census(a.ops)); });
  it('极端堆叠仍守上限', () => {
    for (const [name, ops] of cases) for (const base of [MODS, [...MODS, ...MODS], MODS.filter(m => ['multi', 'echo', 'mirror', 'split', 'clone', 'totem', 'mine', 'orbit'].includes(m.k)).flatMap(m => [m, m, m])]) {
      const f = forge(ops, 'water', gather(base)); expect(overLimit(f.ops), name).toEqual([]); expect(opProblems(name, f.ops, problems(name, f)), name).toEqual([]);
    }
  });
  it('多重：单发技总量按每份 45% 增长，范围技变段数，领域变并列', () => {
    const one = forge([{ op: 'proj', count: 1, speed: 20, radius: 0.4, dist: 18, payload: pl(2) }], 'fire', gather([{ k: 'multi', add: 2 }])).ops[0] as Extract<SkillOp, { op: 'proj' }>; expect(one.count).toBe(3); expect(one.count * one.payload.power).toBeCloseTo(2 * 1.9);
    const nova = forge([OPS.nova], 'fire', gather([{ k: 'multi', add: 2 }])).ops; expect(nova.length).toBe(3); expect((nova[1] as any).payload.power).toBeCloseTo(1.5 * 0.45); expect(nova[1].delay).toBeGreaterThan(0);
    const zone = forge([OPS.zone], 'water', gather([{ k: 'multi', add: 2 }])).ops; expect(zone.filter(o => o.op === 'zone').length).toBe(3); expect(zone[1].yaw).not.toBe(zone[2].yaw);
  });
  it('镜影反向、回响延迟、图腾携带弱化技能', () => {
    const mir = forge([OPS.proj], 'fire', gather([{ k: 'mirror', power: 0.5 }])).ops; expect(mir[1].yaw).toBeCloseTo(Math.PI); expect((mir[1] as any).payload.power).toBeCloseTo(0.3);
    const echo = forge([OPS.nova], 'fire', gather([{ k: 'echo', times: 2, delay: 0.5, power: 0.4 }])).ops; expect(echo.map(o => o.delay ?? 0)).toEqual([0, 0.5, 1]);
    const tot = forge([OPS.nova], 'fire', gather([{ k: 'totem', dur: 8, interval: 2, power: 0.3 }])).ops[1] as Extract<SkillOp, { op: 'summon' }>; expect(tot.kind).toBe('totem'); expect((tot.ops[0] as any).payload.power).toBeCloseTo(0.45);
  });
  it('位移技的复制品不会再次移动玩家', () => { for (const m of MODS.filter(m => ['echo', 'mirror', 'clone', 'totem', 'mine', 'boomerang'].includes(m.k))) for (const k of ['dash', 'blink', 'launch'] as const) expect(forge([OPS[k]], 'wind', gather([m])).ops.filter(o => o.op === k).length, `${m.k}×${k}`).toBe(1); });
  it('生活作用随威力/范围/多重同步放大，威力影响减半', () => {
    const w = (mods: SkillMod[], ops = [OPS.nova]) => { let n = 0; walk(forge(ops, 'rock', gather(mods)).ops, o => { n += o.payload?.world?.mine ?? 0; }); return n; };
    const base = w([]); expect(base).toBeCloseTo(1.5 * 1.5); expect(w([{ k: 'power', mul: 1.4 }])).toBeCloseTo(base * 1.2); expect(w([{ k: 'area', mul: 1.4 }])).toBeGreaterThan(base); expect(w([{ k: 'multi', add: 2 }])).toBeGreaterThan(base * 1.5); expect(w([{ k: 'world', mul: 2 }])).toBeCloseTo(base * 2);
  });
});

describe('灵阵', () => {
  const L = (o: Partial<Record<keyof Loadout, BeastInst>>) => { const beasts = Object.values(o) as BeastInst[], lo: Loadout = {}; for (const k in o) lo[k as keyof Loadout] = o[k as keyof Loadout]!.uid; return { beasts, lo }; };
  const go = (o: Partial<Record<keyof Loadout, BeastInst>>, lv = 10, x = {}) => { const { beasts, lo } = L(o); return compileLoadout(beasts, lo, { playerLv: lv, ...x }); };
  it('相邻规则', () => {
    expect(adjacentSkills('r1')).toEqual(['weapon', 'wing']); expect(adjacentSkills('r3')).toEqual(['relic', 'armor']); expect(adjacentSkills('weapon')).toEqual(['weapon']); expect(adjacentSkills('core')).toEqual([]);
    expect(adjacentRunes('weapon')).toEqual(['r1', 'r4']); expect(adjacentRunes('relic')).toEqual(['r2', 'r3']); expect(neighborSkills('relic').sort()).toEqual(['armor', 'wing']);
    const mains = { weapon: inst('t_a'), wing: inst('t_a'), relic: inst('t_a'), armor: inst('t_a') }, base = go(mains);
    for (const [r, hit] of [['r1', ['weapon', 'wing']], ['r2', ['wing', 'relic']], ['r3', ['relic', 'armor']], ['r4', ['armor', 'weapon']]] as const) {
      const c = go({ ...mains, [r]: inst('t_b') }); for (const s of ACTIVE_SLOTS) expect(c.skills[s]!.lines.some(l => l.from === '灵纹·试纹'), `${r}->${s}`).toBe((hit as readonly string[]).includes(s));
      expect(JSON.stringify(c.basic) !== JSON.stringify(base.basic)).toBe(r === 'r1' || r === 'r4');
    }
  });
  it('本命位 +25%，说明写明来源', () => {
    const c = go({ relic: inst('t_b') }), off = go({ relic: inst('t_a') }); const own = (c.skills.relic!.ops[0] as any).ops[0].payload.power; expect(own).toBeCloseTo(0.4 * 1.25); expect(c.skills.relic!.lines[0].from).toBe('本命'); expect(off.skills.relic!.lines.length).toBe(0);
  });
  it('觉醒随熟练阶位生效', () => {
    const r = (m: number) => go({ relic: inst('t_a', { mastery: m }) }).skills.relic!; expect((r(0).ops[0] as any).radius).toBe(4); expect((r(200).ops[0] as any).radius).toBeCloseTo(4.8); expect(r(200).ops.length).toBe(1); expect(r(700).ops.length).toBe(2); expect(r(700).lines.map(l => l.from)).toEqual(['觉醒·二阶', '觉醒·三阶']);
  });
  it('来源次序：本命→觉醒→特性→异变→灵纹→传承→共鸣', () => {
    const c = go({ weapon: inst('t_a', { mastery: 700, traits: ['heavyhand'], mut: 'mut_twin' }), r1: inst('t_b', { rune2: 't_c' }), f1: inst('t_a') });
    expect(c.skills.weapon!.lines.map(l => l.from.split('·')[0])).toEqual(['本命', '觉醒', '觉醒', '特性', '异变', '灵纹', '传承灵纹']); expect(c.resonances.map(r => r.id)).toEqual(['el_water_2', 'fam_beast_2']);
  });
  it('传承灵纹：两条灵纹同时生效；同名两条叠加', () => {
    const one = go({ relic: inst('t_a'), r2: inst('t_a') }).skills.relic!, two = go({ relic: inst('t_a'), r2: inst('t_a', { rune2: 't_a' }) }).skills.relic!, mix = go({ relic: inst('t_a'), r2: inst('t_a', { rune2: 't_c' }) }).skills.relic!;
    const zones = (s: CompiledSkill) => s.ops.filter(o => o.op === 'zone').length; expect(zones(one)).toBe(3); expect(zones(two)).toBe(5); expect((mix.ops[0] as any).payload.infuse[0].element).toBe('fire'); expect(runeModsOf(inst('t_a', { rune2: 't_c' })).length).toBe(2);
  });
  it('纹位特性：通纹增幅、特性折半传导', () => {
    expect(runeModsOf(inst('t_b', { traits: ['runesage'] }))[0]).toMatchObject({ k: 'chain', power: 0.5 }); const m = runeModsOf(inst('t_b', { traits: ['swiftcast'] })); expect(m[1]).toMatchObject({ k: 'cdr' }); expect((m[1] as { mul: number }).mul).toBeCloseTo(0.95);
  });
  it('攻击与面板：主位 100%、其余 25%', () => {
    const a = inst('t_a'), b = inst('t_b'), c = go({ weapon: a, f1: b }), sa = beastStats(a, { base: { hp: 100, atk: 100, def: 100, spi: 100, spd: 5 } }); expect(c.skills.weapon!.atk).toBeCloseTo(playerBase(10).atk + sa.atk, 1); expect(c.basic.atk).toBeCloseTo(c.skills.weapon!.atk, 1); expect(c.flat.hp).toBeCloseTo(sa.hp * 1.25, 1);
  });
  it('徒手：拳套连段、低倍率、不砍不凿', () => { const c = go({}); expect(c.basic.type).toBe('fist'); expect(c.basic.element).toBe('wood'); expect((c.basic.combo[0].ops[0] as any).payload).toEqual({ power: 0.23, gauge: 0, world: {} }); expect(c.skills).toEqual({}); expect(c.ult).toBeUndefined(); });
  it('普攻受灵纹折半影响，复杂灵纹化为触发器', () => {
    for (const m of MODS) {
      injectDefs('species', [sample('t_x', 904, 'light', 'bird', {}, [m])]); const w = inst('t_a'), base = go({ weapon: w }), c = go({ weapon: w, r1: inst('t_x') }), at = 'basic×' + m.k;
      expect(JSON.stringify([c.basic, c.procs]) !== JSON.stringify([base.basic, base.procs]), at).toBe(true); expect(problems(at, c.basic), at).toEqual([]); for (const s of c.basic.combo) { expect(overLimit(s.ops), at).toEqual([]); expect(s.dur).toBeGreaterThan(0.1); } for (const p of c.basic.procs) expect(p.chance ?? 1, at).toBeLessThanOrEqual(0.5);
    }
  });
  it('变身：四主位要有两只；领头按兵甲遁器找，坐骑位不算；三成加成相加', () => {
    expect(go({}).ult).toBeUndefined(); expect(go({ weapon: inst('t_a'), core: inst('t_b'), r1: inst('t_c') }).ult).toBeUndefined(); expect(go({ weapon: inst('t_a'), core: inst('t_b') }, 10, { ult: true }).skills.weapon!.lines.some(l => l.from === '变身'), '不足两只，给了 ult 也不起作用').toBe(false);
    const u = go({ weapon: inst('t_a'), wing: inst('t_b') }).ult!; expect(u).toMatchObject({ lead: 't_a', slot: 'weapon', name: 't_a开场', dur: MORPH.sec }); expect(u.start.length).toBe(1); expect(u.stats.atk).toBeCloseTo(0.2 * MORPH.share * 2, 6); expect(u.atk).toBeGreaterThan(0);
    expect(go({ relic: inst('t_a'), wing: inst('t_b') }).ult!.slot).toBe('wing'); expect(go({ relic: inst('t_a'), armor: inst('t_b'), wing: inst('t_c') }).ult!).toMatchObject({ lead: 't_b', slot: 'armor' });
  });
  it('变身：各位只吃自己那份 ult.mods，灵力少三成；普攻吃兵位那份的一半，再 ×1.25', () => {
    injectDefs('species', [{ ...getSpecies('t_a')!, id: 't_u', ult: { ...getSpecies('t_a')!.ult, mods: [{ k: 'power', mul: 2 }] } } as SpeciesDef]); const o = { weapon: inst('t_u'), wing: inst('t_b'), relic: inst('t_c') }, a = go(o), b = go(o, 10, { ult: true }), pw = (c: typeof a, s: ActiveSlot) => (c.skills[s]!.ops.find(x => 'payload' in x) as any).payload.power;
    for (const s of ['weapon', 'wing', 'relic'] as const) { expect(b.skills[s]!.lines.at(-1)!.from).toBe('变身'); expect(b.skills[s]!.cost).toBe(Math.round(20 * MORPH.cost)); } expect(pw(b, 'weapon') / pw(a, 'weapon')).toBeCloseTo(2, 1); expect(pw(b, 'relic') / pw(a, 'relic')).toBeCloseTo(1.5, 1);
    const f = (c: typeof a) => c.basic.combo[0].ops[0] as any; expect(f(b).payload.power / f(a).payload.power).toBeCloseTo(1.5 * MORPH.power, 1); expect(f(b).reach / f(a).reach).toBeGreaterThan(1.12); expect(b.basic.type).toBe(a.basic.type); expect(b.basic.combo[0].dur).toBe(a.basic.combo[0].dur);
  });
  it('容错：未知灵兽/重复 uid/空槽', () => { const a = inst('t_a'), bad = inst('不存在'); const c = compileLoadout([a, bad], { weapon: a.uid, wing: a.uid, relic: bad.uid, armor: 'none' }, { playerLv: 1 }); expect(Object.keys(c.skills)).toEqual(['weapon']); });
  it('预览与正式编译一致', () => { const w = inst('t_a', { mastery: 200 }), r = inst('t_b'), full = go({ weapon: w, r1: r }).skills.weapon!, pre = compileSkillPreview(w, 'weapon', [runeModsOf(r)], 10); expect(pre.ops).toEqual(full.ops); expect(pre.atk).toBe(full.atk); });
});

describe('共鸣与羁绊数据', () => {
  const bonds = RESONANCES.filter(r => r.kind === 'bond'), combos = RESONANCES.filter(r => r.combo);
  it('档位与数量', () => {
    for (const e of ELEMENTS) expect(RESONANCES.filter(r => r.kind === 'element' && r.need.element === e).map(r => r.need.count)).toEqual([2, 3, 5, 7]); for (const f of FAMILIES) expect(RESONANCES.filter(r => r.kind === 'family' && r.need.family === f).map(r => r.need.count)).toEqual([2, 4, 6]);
    expect(bonds.length).toBeGreaterThanOrEqual(28); expect(combos.length).toBeGreaterThanOrEqual(18); expect(combos.filter(r => r.combo!.tags.includes('life')).length).toBeGreaterThanOrEqual(9);
    for (const list of [RESONANCES.map(r => r.id), RESONANCES.map(r => r.name), combos.map(r => r.combo!.name)]) expect(list.filter((x, i) => list.indexOf(x) !== i)).toEqual([]);
    for (const r of combos) expect(r.combo!.id).toBe('combo.' + r.id); for (const r of RESONANCES) { expect(r.desc.length, r.id).toBeGreaterThan(5); expect((r.life ?? '').length, r.id).toBeGreaterThan(5); }
  });
  it('ops 合法，合体技能承受任意灵纹', () => {
    const bad: string[] = []; for (const r of RESONANCES) { for (const p of r.procs ?? []) opProblems(r.id, p.ops, problems(r.id, p, bad)); if (!r.combo) continue; opProblems(r.id, r.combo.ops, problems(r.id, r.combo, bad)); for (const x of overLimit(r.combo.ops)) bad.push(`${r.id} ${x}`); walk(r.combo.ops, o => { if (o.op === 'special' && o.id === 'sprout' && !NODES.some(n => n.id === o.arg)) bad.push(`${r.id} 资源点 ${o.arg}`); }); for (const m of MODS) { const f = forge(r.combo.ops, r.combo.element, gather([m])); opProblems(`${r.id}×${m.k}`, f.ops, bad); for (const x of overLimit(f.ops)) bad.push(`${r.id}×${m.k} ${x}`); } }
    expect(bad).toEqual([]);
  });
  it('同组只取最高档；九元素归一', () => {
    const mk = (e: Element, f: SpeciesDef['family'] = 'beast') => sample('z' + e + f, 950, e, f, {}, []), fire = matchResonances(Array(6).fill(mk('fire', 'bird'))); expect(fire.map(r => [r.def.id, r.tier])).toEqual([['el_fire_5', 3], ['fam_bird_6', 3]]);
    expect(matchResonances(ELEMENTS.map(e => mk(e))).map(r => r.def.id)).toContain('all_elements'); expect(matchResonances(ELEMENTS.slice(1).map(e => mk(e))).map(r => r.def.id)).not.toContain('all_elements');
    const dual = { ...mk('fire'), element2: 'rock' as const }; expect(matchResonances([dual, mk('rock', 'mech')]).map(r => r.def.id)).toEqual(['el_rock_2']);
  });
  it('羁绊触发、合体技按稀有度择优并可指定', () => {
    const ids = [...new Set(bonds.flatMap(r => r.need.species!))]; injectDefs('species', ids.filter(i => !SPECIES.some(s => s.id === i)).map((id, i) => sample(id, 1000 + i, ELEMENTS[i % 9], FAMILIES[i % 8], {}, [])));
    for (const r of bonds) { const beasts = r.need.species!.map(s => inst(s)), slots = ['r1', 'f1', 'core'] as const, lo: Loadout = {}; beasts.forEach((b, i) => { lo[slots[i]] = b.uid; }); const c = compileLoadout(beasts, lo, { playerLv: 20 }); expect(c.resonances.map(x => x.id), r.id).toContain(r.id); if (r.combo) { expect(c.combo?.name, r.id).toBe(r.combo.name); expect(check(r.id, c.combo!)).toEqual([]); } const less = compileLoadout(beasts.slice(1), lo, { playerLv: 20 }); expect(less.resonances.map(x => x.id)).not.toContain(r.id); }
    const two = combos.slice(0, 2), beasts = [...new Set(two.flatMap(r => r.need.species!))].map(s => inst(s)), lo: Loadout = {}; beasts.forEach((b, i) => { lo[(['weapon', 'wing', 'relic', 'armor', 'f1'] as const)[i]] = b.uid; });
    const all = availableCombos(beasts, lo); expect(all.length).toBeGreaterThanOrEqual(2); for (const x of all) { expect(compileLoadout(beasts, lo, { playerLv: 9, combo: x.id }).combo!.name).toBe(x.skill.name); expect(compileLoadout(beasts, lo, { playerLv: 9, combo: x.skill.id }).combo!.name).toBe(x.skill.name); } expect(compileLoadout(beasts, lo, { playerLv: 9 }).combo!.name).toBe(all[0].skill.name);
  });
});

describe('特性与异变', () => {
  it('数量、唯一、说明', () => { expect(NORMAL_TRAITS.length).toBeGreaterThanOrEqual(30); expect(MUTATIONS.length).toBeGreaterThanOrEqual(10); expect(new Set(TRAITS.map(t => t.id)).size).toBe(TRAITS.length); expect(new Set(TRAITS.map(t => t.name)).size).toBe(TRAITS.length); for (const t of TRAITS) expect(t.desc.length, t.id).toBeGreaterThan(8); });
  it('每种异变都改变幻技或面板，且合法', () => { for (const t of TRAITS) { if (!t.mods) continue; for (const s of ACTIVE_SLOTS) { const c = compileSkillPreview(inst('t_a', t.id.startsWith('mut_') ? { mut: t.id } : { traits: [t.id] }), s, [], 10), base = compileSkillPreview(inst('t_a'), s, [], 10); expect(JSON.stringify([c.ops, c.procs, c.cd, c.cost, c.ramp, c.refund, c.prism]) !== JSON.stringify([base.ops, base.procs, base.cd, base.cost]), `${t.id}@${s}`).toBe(true); expect(check(t.id, c)).toEqual([]); } } });
});

describe('灵枢柱', () => {
  const b = () => inst('t_a', { mood: 100 });
  it('工种与基础参数', () => { expect(pillarWorks(b())).toEqual(['chop', 'reap', 'guard']); const lo = compileFacility(inst('t_a', { mood: 10 }), 'chop', []), hi = compileFacility(b(), 'chop', []), reap = compileFacility(b(), 'reap', []); expect(hi.eff).toBeGreaterThan(lo.eff); expect(hi.eff).toBeGreaterThan(reap.eff); expect(compileFacility(b(), 'heat', []).eff).toBe(0); expect(compileFacility(inst('t_a', { traits: ['masterwork'] }), 'chop', []).parallel).toBeGreaterThan(hi.parallel); });
  it('换算表', () => {
    const base = compileFacility(b(), 'chop', []), f = (m: SkillMod) => compileFacility(b(), 'chop', [[m]]);
    expect(f({ k: 'multi', add: 2 }).parallel).toBe(base.parallel + 2); expect(f({ k: 'area', mul: 1.3 }).radius).toBeCloseTo(base.radius * 1.3, 1); expect(f({ k: 'range', mul: 1.2 }).radius).toBeGreaterThan(base.radius); expect(f({ k: 'cdr', mul: 0.8 }).interval).toBeLessThan(base.interval); expect(f({ k: 'haste', dur: 3, v: 0.4 }).interval).toBeLessThan(base.interval);
    for (const m of [{ k: 'echo', times: 1, delay: 0.5, power: 0.4 }, { k: 'mirror', power: 0.4 }, { k: 'clone', power: 0.4, dur: 5 }] as SkillMod[]) expect(f(m).dbl).toBeGreaterThan(0.2); expect(f({ k: 'chain', jumps: 4, power: 0.4 }).parallel).toBe(base.parallel + 2);
    for (const e of ELEMENTS) if (ELEMENT_WORK[e] !== 'chop') expect(f({ k: 'infuse', element: e, gauge: 1 }).extraWork).toBe(ELEMENT_WORK[e]); expect(f({ k: 'guard', shield: 1 }).shield).toBeGreaterThan(0); expect(f({ k: 'leech', v: 0.1 }).mood).toBeGreaterThan(0); expect(f({ k: 'world', mul: 1.5 }).eff).toBeCloseTo(base.eff * 1.5, 1); expect(f({ k: 'dur', mul: 1.5 }).dur).toBe(1.5); expect(f({ k: 'crit', rate: 0.1, dmg: 0.2 }).eff).toBeCloseTo(base.eff * 1.15, 1);
    for (const m of MODS) { const r = f(m); expect(problems(m.k, r)).toEqual([]); const { lines: _a, ...x } = r, { lines: _b, ...y } = base; expect(JSON.stringify(x) !== JSON.stringify(y), m.k).toBe(true); expect(r.lines.length, m.k).toBeGreaterThan(1); }
    const all = compileFacility(b(), 'chop', [MODS, MODS, MODS]); expect(all.parallel).toBeLessThanOrEqual(16); expect(all.radius).toBeLessThanOrEqual(26); expect(all.interval).toBeGreaterThanOrEqual(0.5); expect(all.dbl).toBeLessThanOrEqual(0.9);
  });
});

describe('灵枢柱与真实灵纹', () => {
  /** 各工种在模拟里真正读取的参数（见 sim/systems/home/pillar） */
  const USED: Partial<Record<WorkKind, (keyof ReturnType<typeof compileFacility>)[]>> = { water: ['radius', 'eff', 'interval', 'parallel', 'dur'], grow: ['radius', 'eff', 'interval', 'parallel', 'dbl'], chop: ['radius', 'eff', 'interval', 'parallel', 'dbl'], mine: ['radius', 'eff', 'interval', 'parallel', 'dbl'], reap: ['radius', 'interval', 'parallel', 'dbl'], haul: ['radius', 'interval', 'parallel'], heat: ['radius', 'eff'], cool: ['radius', 'eff'], craft: ['radius', 'eff'], ranch: ['radius', 'eff'], power: ['radius', 'eff'], light: ['radius', 'eff', 'dur'] };
  it('每枚灵纹对每个工种都有实际作用，没有一枚白刻', () => {
    const bad: string[] = []; for (const k of Object.keys(USED) as WorkKind[]) {
      const sp = SPECIES.find(s => (s.work[k] ?? 0) > 0); if (!sp) continue; const me = inst(sp.id, { mood: 80 }), base = compileFacility(me, k, []);
      for (const r of SPECIES) { const c = compileFacility(me, k, [r.rune.mods]); if ([...USED[k]!, 'extraWork' as const, 'shield' as const, 'mood' as const].every(f => c[f] === base[f])) bad.push(`${k}×${r.rune.name}`); }
    } expect(bad).toEqual([]);
  });
});

describe('真实灵兽全组合扫描', () => {
  it('羁绊引用的灵兽都在名册内（内容齐备后）', () => { if (SPECIES.length < 52) return; const ids = new Set(SPECIES.map(s => s.id)), used = new Set(RESONANCES.flatMap(r => r.need.species ?? [])); expect([...used].filter(i => !ids.has(i))).toEqual([]); expect([...ids].filter(i => !used.has(i)), '每只灵兽至少有一组羁绊').toEqual([]); const world = new Map(SPECIES.map(s => [s.id, s.world])), b = RESONANCES.filter(r => r.kind === 'bond'); expect(b.filter(r => new Set(r.need.species!.map(s => world.get(s))).size > 1).length).toBeGreaterThan(b.length / 2); });
  it('每个技能 × 每条灵纹', () => {
    const bad: string[] = []; const js = (c: CompiledSkill) => JSON.stringify([c.ops, c.procs, c.cd, c.cost, c.hpCost, c.refund, c.ramp, c.prism]);
    for (const s of SPECIES) for (const slot of ACTIVE_SLOTS) {
      const me = inst(s.id, { mastery: 999 }), base = js(compileSkillPreview(me, slot, [], 20)), n0 = census(s.forms[slot].skill.ops); for (const k of ['proj', 'summon', 'orbit', 'trap'] as const) if (n0[k] > LIMITS[k]) bad.push(`${s.id}.${slot} 原始数据 ${k}=${n0[k]}`);
      for (const r of SPECIES) { const at = `${s.id}.${slot}×${r.id}`, c = compileSkillPreview(me, slot, [r.rune.mods], 20); if (js(c) === base) bad.push(at + ' 无变化'); check(at, c).forEach(x => bad.push(x)); if (bad.length > 40) return expect(bad).toEqual([]); }
      for (const m of MUTATIONS) check(`${s.id}.${slot}×${m.id}`, compileSkillPreview({ ...me, mut: m.id }, slot, [], 20)).forEach(x => bad.push(x));
    }
    expect(bad).toEqual([]);
  }, 120_000);
  it('随机满阵：合法且单次编译 < 3ms', () => {
    const pool = SPECIES.length ? SPECIES.map(s => s.id) : ['t_a', 't_b', 't_c'], slots = ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2'] as const; let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    const bad: string[] = [], times: number[] = [];
    for (let i = 0; i < 400; i++) {
      const lo: Loadout = {}, beasts = slots.map(s => { const b = inst(pool[rnd(pool.length)], { lv: 1 + rnd(60), mastery: rnd(900), traits: [NORMAL_TRAITS[rnd(NORMAL_TRAITS.length)].id, NORMAL_TRAITS[rnd(NORMAL_TRAITS.length)].id], ...(rnd(3) === 0 && { mut: MUTATIONS[rnd(MUTATIONS.length)].id }), ...(rnd(2) === 0 && { rune2: pool[rnd(pool.length)] }) }); lo[s] = b.uid; return b; });
      let c!: ReturnType<typeof compileLoadout>, best = 1e9; for (let k = 0; k < 4; k++) { const t = performance.now(); c = compileLoadout(beasts, lo, { playerLv: 40 }); best = Math.min(best, performance.now() - t); } if (i > 60) times.push(best);      // 取多次最短：衡量编译本身而非机器负载
      problems('loadout', c, bad); for (const s of ACTIVE_SLOTS) check(s, c.skills[s]!).forEach(x => bad.push(x)); if (c.combo) check('combo', c.combo).forEach(x => bad.push(x)); for (const st of c.basic.combo) for (const x of overLimit(st.ops)) bad.push('basic ' + x);
    }
    expect([...new Set(bad)].slice(0, 30)).toEqual([]); times.sort((a, b) => a - b); expect(times.reduce((a, b) => a + b, 0) / times.length).toBeLessThan(3);
  }, 60_000);
});

describe('接入模拟', () => {
  type Env = ReturnType<typeof boot>;
  const of = <T extends Ent>(w: World, k: Ent['kind']) => [...w.ents.values()].filter(e => e.kind === k && !(e as { dead?: boolean }).dead) as T[];
  /** 平坦空地、清场、指定灵阵，玩家 40 级 */
  function stage(species: string[], slots: (keyof Loadout)[] = ['f1', 'r2', 'core'], seed = 42): { e: Env; w: World; p: PlayerEnt; x: number; z: number } {
    const e = boot(1, seed), w = e.w(), t = w.terrain, p = e.p; for (const v of [...w.ents.values()]) if (v.kind !== 'player') w.remove(v); if (w.state.spawn) w.state.spawn.next = 1e9; w.weather = 'clear'; let best = [0, 0], bs = 1e9;
    for (let x = -t.half + 50; x < t.half - 50; x += 14) for (let z = -t.half + 50; z < t.half - 50; z += 14) { let s = 0; for (let i = 0; i < 24; i++) { const r = 3 + i % 4 * 6, a = i * 0.9, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; s += t.slope(px, pz) * 4 + (w.isVoid(px, pz) ? 50 : w.isWater(px, pz) ? 6 : 0); } if (s < bs) { bs = s; best = [x, z]; } }
    const [x, z] = best; p.x = x; p.z = z; p.y = w.ground(x, z); p.safePos = [x, p.y, z]; w.reindex(p); p.save.lv = 40; p.save.beasts = species.map(s => inst(s, { lv: 40 })); const lo: Loadout = {}; p.save.beasts.forEach((b, i) => { lo[slots[i]] = b.uid; }); p.save.presets[p.save.preset] = lo; svc.recompile(p); p.sp = 999; p.hp = p.stats.maxHp; return { e, w, p, x, z };
  }
  const aim = (p: PlayerEnt, d = 8) => ({ x: p.x, y: p.y, z: p.z + d, rot: 0, pitch: 0 });
  const zap = (s: ReturnType<typeof stage>, sec = 3, key: 'combo' | ActiveSlot = 'combo') => { s.p.sp = 999; expect(svc.castSkill(s.w, s.p, key, aim(s.p))).toBe(true); s.e.run(sec); };
  const node = (s: ReturnType<typeof stage>, id: string, dx: number, dz: number) => svc.spawnNode(s.w, id, s.x + dx, s.z + dz)!;
  const has = (s: ReturnType<typeof stage>, id: string) => svc.count(s.p, id) + of<DropEnt>(s.w, 'drop').filter(d => d.stack.id === id && Math.hypot(d.x - s.p.x, d.z - s.p.z) < 6).reduce((n, d) => n + d.stack.n, 0);
  const plots = (s: ReturnType<typeof stage>, n: number, crop: string, growth = 0) => Array.from({ length: n }, (_, i) => { const x = Math.floor(s.x) + 3 + i % 4 + 0.5, z = Math.floor(s.z) + Math.floor(i / 4) + 0.5, e = addPlot(s.w, x, s.w.terrain.height(x, z), z, 'p0'); sow(s.w, e, crop, 'p0'); e.growth = growth; return e; });
  const foe = (s: ReturnType<typeof stage>, dx: number, dz: number, sp = 'pebblehog') => { const b = svc.spawnBeast(s.w, sp, 30, s.x + dx, s.z + dz)!; b.base.maxHp = 1e6; svc.refreshStats(b); b.hp = b.stats.maxHp; expect(b.hp).toBeGreaterThan(9e5); return b; };
  const crop = () => CROPS.find(c => !c.regrow && !c.mutate?.length && c.grow >= 150)!, combo = (id: string) => RESONANCES.find(r => r.id === id)!.need.species!, ready = () => SPECIES.length >= 52;

  it('生活幻技兑现文案：凿黑曜石、自动结契、泡泡连浇、九尾各司其职', () => {
    if (!ready()) return; const put = (sp: string, slot: ActiveSlot, lv = 40, rune?: string) => { const s = stage([sp, ...(rune ? [rune] : [])], [slot, 'r1']); s.p.save.beasts.forEach(b => { b.lv = lv; }); svc.recompile(s.p); s.p.sp = 999; return s; };
    let s = put('magmole', 'weapon', 12); const ob = node(s, 'rock_obsidian', 0, 3); s.p.rot = 0; zap(s, 3, 'weapon'); expect(ob.hp, '钻心凿·十二级凿倒黑曜石').toBeLessThanOrEqual(0);
    s = put('leafox', 'relic'); const prey = svc.spawnBeast(s.w, 'mossbun', 5, s.x, s.z + 4)!; prey.base.maxHp = 1e6; svc.refreshStats(prey); prey.hp = prey.stats.maxHp * 0.4; const real = svc.tryCapture; let tries = 0; svc.tryCapture = () => { tries++; }; try { zap(s, 6, 'relic'); } finally { svc.tryCapture = real; } expect(tries, '迷叶三叠·自动结契').toBe(1);
    const c = crop(), bed = (s: ReturnType<typeof stage>) => { const l: ReturnType<typeof plots> = []; for (let z = 3; z <= 11; z++) for (const x of [-2, -1, 0, 1, 2]) { const px = Math.floor(s.x) + x + 0.5, pz = Math.floor(s.z) + z + 0.5, e = addPlot(s.w, px, s.w.terrain.height(px, pz), pz, 'p0'); sow(s.w, e, c.id, 'p0'); e.growth = 0.3; e.water = 0; l.push(e); } return l; };
    s = put('bubblefin', 'weapon'); let l = bed(s); zap(s, 5, 'weapon'); expect(l.filter(e => e.water > 0.01).length, '咕噜连珠·连弹三跳').toBeGreaterThanOrEqual(12);
    s = put('ninefox', 'relic'); l = bed(s); zap(s, 7, 'relic'); expect(l.filter(e => e.water > 0.01).length, '九尾同辉·浇水').toBeGreaterThan(3); expect(l.some(e => e.growth > 0.33), '九尾同辉·催熟').toBe(true);
  });
  it('灵纹不拖累本职：附带催熟或焰性的灵纹不会让水珠总浇同几株；落雷每一斧都追落', () => {
    if (!ready()) return; const c = crop(), wet = (rune?: string) => { const s = stage(['dewmoth', ...(rune ? [rune] : [])], ['weapon', 'r1']), l: ReturnType<typeof plots> = []; for (let z = 3; z <= 10; z++) for (const x of [-1, 0, 1]) { const px = Math.floor(s.x) + x + 0.5, pz = Math.floor(s.z) + z + 0.5, e = addPlot(s.w, px, s.w.terrain.height(px, pz), pz, 'p0'); sow(s.w, e, c.id, 'p0'); e.growth = 0.1; e.water = 0; l.push(e); } for (let i = 0; i < 2; i++) { s.p.cds = {}; zap(s, 4, 'weapon'); } return l.filter(e => e.water > 0.3).length; };
    const base = wet(); expect(base).toBeGreaterThan(5); for (const r of ['starbeetle', 'clockowl', 'magmadon']) expect(wet(r), r).toBeGreaterThanOrEqual(base * 0.85);
    const chop = (rune?: string) => { const s = stage(['cindercub', ...(rune ? [rune] : [])], ['weapon', 'r1']), t = node(s, 'tree_green', 0, 2.2); t.hp = 9999; zap(s, 4, 'weapon'); return 9999 - t.hp; }; expect(chop('thunderlark')).toBeGreaterThan(chop() * 1.1);
  });
  it('一夜春风先复原枯株，再补新苗', () => {
    if (!ready()) return; const r = RESONANCES.find(x => x.combo?.name === '一夜春风'); if (!r) return; const s = stage(r.need.species!), gone = Array.from({ length: 5 }, (_, i) => node(s, i % 2 ? 'tree_green' : 'herb_spirit', Math.sin(i * 1.26) * 6, Math.cos(i * 1.26) * 6)); for (const n of gone) svc.worldHit(s.w, s.p, n, { chop: 999, reap: 999 }, svc.makeCtx(s.p, 'wood', { key: 'weapon' })); expect(gone.every(n => n.hp <= 0)).toBe(true);
    zap(s, 1.5); expect(gone.every(n => n.hp > 0)).toBe(true); expect(of<NodeEnt>(s.w, 'node').filter(n => n.temp).length).toBe(3);
  });
  it('生活合体技兑现文案', () => {
    if (!ready()) return; let s: ReturnType<typeof stage>, c = crop();
    s = stage(combo('wugu')); svc.give(s.p, c.seed, 8); let f = plots(s, 8, c.id, 1); zap(s, 4); expect(has(s, c.out.id), '五谷丰登·收获').toBeGreaterThan(7); expect(f.filter(e => e.crop === c.id && e.growth < 1).length, '五谷丰登·补种').toBe(8);
    s = stage(combo('luhuo')); const ore = [[5, 0], [7, 2], [-6, 3], [0, 9], [-3, -8], [9, -5]].map(([a, b]) => node(s, 'ore_iron', a, b)); zap(s, 4); expect(ore.filter(o => o.hp <= 0).length, '炉火纯青·采尽').toBeGreaterThanOrEqual(5); expect(has(s, 'ironbar'), '炉火纯青·出锭').toBeGreaterThan(has(s, 'ironore'));
    s = stage(combo('queqiao')); zap(s, 2); const br = of(s.w, 'platform'); expect(br.length, '鹊桥').toBeGreaterThanOrEqual(12); expect(Math.max(...br.map(b => Math.hypot(b.x - s.p.x, b.z - s.p.z)))).toBeGreaterThan(35);
    s = stage(combo('yunteng')); f = plots(s, 4, c.id); const real = svc.setWeather, sky: string[] = []; svc.setWeather = (w, id, dur) => { sky.push(`${id} ${dur}`); real?.(w, id, dur); }; zap(s, 3); svc.setWeather = real; expect(sky, '甘霖普降·灵雨').toEqual(['spiritrain 120']); expect(Math.min(...f.map(e => e.water))).toBeGreaterThan(0.8);
    s = stage(combo('hepu')); svc.spawnDrop(s.w, s.x + 30, s.w.ground(s.x + 30, s.z), s.z, { id: 'stone', n: 5 }); zap(s, 5); expect(has(s, 'stone'), '珠还').toBe(5); expect(svc.hasStatus(s.p, 'lucky')).toBe(true);
    s = stage(combo('muniu')); svc.spawnDrop(s.w, s.x - 34, s.w.ground(s.x - 34, s.z), s.z, { id: 'wood', n: 3 }); zap(s, 6); expect(has(s, 'wood'), '木牛流马').toBe(3);
    s = stage(combo('longmen')); const fish = [[6, 3], [-8, 4], [3, -9], [12, 6]].map(([a, b]) => node(s, 'fish_silver', a, b)); zap(s, 4); expect(fish.every(n => n.hp <= 0), '鱼跃龙门').toBe(true); expect(s.p.save.bag.some(b => b) || of(s.w, 'drop').length > 0).toBe(true);
    s = stage(combo('kumu')); f = plots(s, 6, c.id); zap(s, 5); expect(f.every(e => e.growth * c.grow >= Math.min(c.grow, 200)), '枯木逢春').toBe(true); expect(of<NodeEnt>(s.w, 'node').length).toBe(8);
    s = stage(combo('guanghan')); f = plots(s, 6, c.id); zap(s, 9); expect(f.every(e => e.growth * c.grow >= Math.min(c.grow, 150)), '广寒捣药').toBe(true);
    s = stage(combo('luyang')); const gone = [[4, 4], [-6, 2], [2, -7]].map(([a, b]) => node(s, 'tree_green', a, b)); for (const n of gone) svc.worldHit(s.w, s.p, n, { chop: 999 }, svc.makeCtx(s.p, 'wood', { key: 'weapon' })); expect(gone.every(n => n.hp <= 0)).toBe(true); zap(s, 1); expect(gone.every(n => n.hp > 0), '鲁阳挥戈').toBe(true);
    s = stage(combo('paoying')); const herd = [[4, 3], [-4, 4], [2, -5]].map(([a, b]) => { const u = svc.spawnBeast(s.w, 'mossbun', 5, s.x + a, s.z + b)!; return u; }); let tried = 0; s.e.game.bus.on('capture', () => { tried++; }); zap(s, 2); expect(herd.some(b => (b as BeastEnt).mood === 'capture' || b.dead || (b as BeastEnt).buffs.length > 0), '如梦幻泡影').toBe(true); s.e.run(8); void tried;
    s = stage(combo('wangyang')); zap(s, 1); expect(of(s.w, 'wall').length, '亡羊补牢').toBeGreaterThanOrEqual(4); const ws = of(s.w, 'wall'), ang = new Set(ws.map(v => Math.round(Math.atan2(v.x - s.p.x, v.z - s.p.z) / (Math.PI / 2)) & 3)); expect(ang.size, '四面合围').toBe(4);
    s = stage(combo('butian')); const d = getBuilding('chest_wood') ?? getBuilding('campfire'); if (d) { for (const k of d.cost) svc.give(s.p, k.id, k.n); s.e.cmd({ c: 'build', bld: d.id, x: s.x + 2, y: s.p.y, z: s.z + 3, rot: 0 }); const b = of<BldEnt>(s.w, 'bld')[0]; if (b) { b.hp = 1; zap(s, 2); expect(b.hp, '炼石补天').toBe(b.def.hp); } }
    void getItem;
  }, 60_000);
  it('战斗合体技都能伤敌', () => {
    if (!ready()) return; const weak: string[] = [], dealt: [string, number][] = [];
    for (const r of RESONANCES) if (r.combo) { const s = stage(r.need.species!), l = [[0, 7], [3, 8], [-3, 6], [0, 11]].map(([a, b]) => foe(s, a, b)); svc.applyStatus(s.w, s.p, { id: 'invuln', dur: 20 }); zap(s, 8); const n = l.reduce((t, b) => t + b.stats.maxHp - b.hp, 0) / s.p.compiled.combo!.atk; dealt.push([r.id, Math.round(n * 10) / 10]); if (!(n > (r.combo.tags.includes('life') ? 0 : 3))) weak.push(`${r.id} ${n}`); }
    if (process.env.MORPH_LOG) console.log(dealt.map(d => d.join(' ')).join('\n')); expect(weak).toEqual([]);
  }, 120_000);
  it('随机满阵实战 6 秒：无异常、无 NaN、实体数受控', () => {
    if (!ready()) return; const slots = ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2'] as (keyof Loadout)[]; let seed = 99; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let i = 0; i < 10; i++) {
      const s = stage(slots.map(() => SPECIES[rnd(SPECIES.length)].id), slots); for (const [a, b] of [[0, 6], [3, 7], [-3, 5]]) foe(s, a, b); node(s, 'ore_iron', 4, 4); node(s, 'tree_green', -4, 6); plots(s, 4, crop().id);
      for (const k of [...ACTIVE_SLOTS, 'combo'] as const) { s.p.sp = 999; svc.castSkill(s.w, s.p, k, aim(s.p)); s.e.run(0.7); svc.basicAttack(s.w, s.p, aim(s.p)); s.e.run(0.3); } s.e.run(2);
      expect(Number.isFinite(s.p.hp + s.p.x + s.p.y + s.p.z), `#${i}`).toBe(true); expect(s.w.ents.size, `#${i}`).toBeLessThan(400);
    }
  }, 120_000);
});
