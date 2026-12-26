// 构筑内容与编译：数量、引用、文案、加点规则、来源对齐。
import { describe, expect, it } from 'vitest';
import { SCHOOLS } from '../src/core/types';
import { BASE_STATS, STAT_CAP, foldStats } from '../src/sim/fight/api';
import type { Passive, StatKey, StatMods } from '../src/sim/fight/api';
import { CLANS } from '../src/data/clans';
import { REGION_LIST } from '../src/data/regions';
import { SPECIES_MAP } from '../src/data/species';
import { STAT_INFO, bondId, compileLoadout, defaultPreset, explain, gearScore, learnReason, modsLine, registry as R, sampleBuild, samplePreset, schoolPoints, songsFor, usedPoints, validatePreset, NODES, PLANS, SLOT_LV, gearAt, levelFor } from '../src/sim/build';
import { SCHOOL_PACKS } from '../src/data/schools';
import { SONGS } from '../src/data/songs';
import { BONDS } from '../src/data/bonds';
import { GEAR, STARTER_GEAR } from '../src/data/gear';
import { BAITS } from '../src/data/baits';
import { pointsAt } from '../src/data/ids';
import { SKILL_BOOK } from '../src/sim/fight/skills';

const FX = /^(thunder|ice|water|fire|wind|blood|ink|gold|spirit|sound|iron|wood)\.(burst|ring|beam|rain|field|shield|trail|mark|shatter|chain)$/;
const packs = SCHOOLS.map((s) => SCHOOL_PACKS[s]), acts = packs.flatMap((p) => [...p.actives, p.ult]), pas = packs.flatMap((p) => [p.core, ...p.passives, p.heart]);
const texts = (d: { desc(lv: number): string; max?: number }) => Array.from({ length: d.max ?? 1 }, (_, i) => d.desc(i + 1));
const modsOf = (d: Passive, lv: number): StatMods => (typeof d.mods === 'function' ? d.mods(lv) : (d.mods ?? {}));
const okText = (t: string, id: string) => { expect(t.length, id).toBeGreaterThan(5); expect(t, id).not.toMatch(/undefined|NaN|\[object|的的|，，|。。/); };
const matOk = (k: string) => { if (['wood', 'iron', 'silk', 'pearl', 'coin'].includes(k)) return true; const [t, x] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]; return t === 'scale' ? x in CLANS : t === 'core' ? REGION_LIST.some((r) => r.id === x) : t === 'relic' ? (SPECIES_MAP.get(x)?.tier ?? 0) >= 9 : false; };

describe('八派', () => {
  it('数量与点数：每派 5 主动 9 被动 1 心法 1 绝技，共 36 点', () => {
    for (const p of packs) { expect([p.actives.length, p.passives.length], p.def.id).toEqual([5, 9]); expect(p.def.nodes.length).toBe(16); expect(p.def.nodes.reduce((n, x) => n + x.max, 0), p.def.id).toBe(36); expect(p.def.routes!.length).toBeGreaterThanOrEqual(2); expect(p.def.fear!.length).toBeGreaterThan(8); }
    const ids = [...acts, ...pas].map((x) => x.id); expect(new Set(ids).size).toBe(ids.length); expect(new Set(acts.map((a) => a.name)).size).toBe(48);
  });
  it('每个节点都指向内容，路线关键件存在', () => {
    for (const p of packs) { for (const n of p.def.nodes) { expect(R.actives.has(n.id) || R.passives.has(n.id), n.id).toBe(true); expect(n.need).toBe([0, 3, 6, 9, 14][n.row]); } for (const r of p.def.routes!) for (const c of r.core) expect(NODES.has(c), c).toBe(true); }
    for (const a of acts) expect(SKILL_BOOK.get(a.id)).toBe(a);
  });
  it('主动技：文案、变招、特效名、打分', () => {
    for (const a of acts) { for (const t of texts(a)) okText(t, a.id); expect(a.fx, a.id).toMatch(FX); expect(typeof a.ai).toBe('function'); if (!a.ult) { expect(a.forms!.length).toBe(2); expect(a.desc(3)).not.toBe(a.desc(4)); expect(a.desc(3)).toContain(a.forms![0]); } if (a.perFight) expect(typeof a.auto, a.id).toBe('function'); else expect(a.cost, a.id).toBeGreaterThanOrEqual(15); }
  });
  it('被动：替代解与心法带机器人提示，more 只在许可处', () => {
    for (const p of packs) { expect(p.passives[0]!.tags).toContain('alt'); expect(p.passives[0]!.bot, p.def.id).toBeTruthy(); expect(p.heart.bot, p.heart.id).toBeTruthy(); }
    for (const d of [...pas, ...BONDS, ...GEAR.flatMap((g) => (g.trait ? [g.trait] : []))]) for (let lv = 1; lv <= (d.max ?? 1); lv++) { okText(d.desc(lv), d.id); const m = modsOf(d, lv), free = d.tags?.includes('heart') || d.id.startsWith('bond.') || GEAR.some((g) => g.trait === d && g.rarity === 5); for (const k in m) { const e = m[k as StatKey]!; expect(k in BASE_STATS, `${d.id} ${k}`).toBe(true); if (!free) expect(e.more, d.id).toBeUndefined(); if (BASE_STATS[k as StatKey] === 0) expect(e.mul ?? e.more, `${d.id} ${k} 基准为 0`).toBeUndefined(); } }
  });
});
describe('共鸣与琴曲', () => {
  it('28 对各有其一，两阶不同', () => { expect(BONDS.length).toBe(28); for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { const b = R.bonds.get(bondId(SCHOOLS[i]!, SCHOOLS[j]!)); expect(b).toBeTruthy(); expect(bondId(SCHOOLS[j]!, SCHOOLS[i]!)).toBe(b!.id); expect(b!.desc(1)).not.toBe(b!.desc(2)); expect(b!.school).toEqual([SCHOOLS[i], SCHOOLS[j]]); } });
  it('14 首曲：末音徵或羽，短曲不会截断长曲', () => {
    expect(SONGS.length).toBe(14); expect(new Set(SONGS.map((s) => s.seq.join(''))).size).toBe(14);
    for (const s of SONGS) { expect([3, 4]).toContain(s.seq[s.seq.length - 1]); okText(s.desc(1), s.id); const own = s.seq.join(''); for (const q of SONGS) if (q !== s) for (let n = 1; n < own.length; n++) expect(own.slice(0, n).endsWith(q.seq.join('')), `弹 ${s.name} 到第 ${n} 音会先成 ${q.name}`).toBe(false); }
  });
  it('曲随点数解锁', () => { expect(songsFor(0).map((s) => s.id)).toEqual(['hum']); expect(songsFor(10).length).toBe(10); expect(songsFor(20, 2, 2).length).toBe(14); });
});
describe('装备与饵', () => {
  it('数量、阶与稀有度覆盖、器性', () => {
    const n = (s: string) => GEAR.filter((g) => g.slot === s).length; expect([n('rod'), n('reel'), n('line'), n('hook'), BAITS.length]).toEqual([24, 14, 16, 14, 30]);
    expect(R.gear.size).toBe(68); expect(R.baits.size).toBe(30); expect(new Set(GEAR.map((g) => g.name)).size).toBe(68);
    for (const s of ['rod', 'reel', 'line', 'hook']) { const own = GEAR.filter((g) => g.slot === s); for (let r = 1; r <= 5; r++) expect(own.some((g) => g.rarity === r), `${s} 稀有度 ${r}`).toBe(true); if (s === 'rod') for (let t = 1; t <= 10; t++) expect(own.some((g) => g.tier === t), `竿 ${t} 阶`).toBe(true); }
    for (let t = 1; t <= 10; t++) expect(GEAR.some((g) => g.tier === t)).toBe(true);
    for (const g of GEAR) { okText(g.desc, g.id); if (g.rarity >= 3) expect(g.trait, g.id).toBeTruthy(); if (g.slot !== 'hook') expect(g.look, g.id).toBeTruthy(); expect(g.price || g.craft || g.from, `${g.id} 没有来路`).toBeTruthy(); for (const k in g.mods) expect(k in BASE_STATS, g.id + k).toBe(true); }
    for (const s of Object.values(STARTER_GEAR)) expect(R.gear.get(s)!.tier).toBe(1);
  });
  it('配方材料都是认得的', () => { for (const g of [...GEAR, ...BAITS]) for (const k of Object.keys(g.craft ?? {})) expect(matOk(k), `${g.id}: ${k}`).toBe(true); });
  it('外婆的老弦随有效阶成长', () => { const p = defaultPreset(), lv = (t: number) => compileLoadout({ preset: p, level: 1, plus: {}, forge: { nanasline: t as 1 }, soulRank: () => 0, companions: [] }).passives.find((x) => x.def.id === 'tr.nanasline')!.lv; expect([lv(1), lv(4), lv(10)]).toEqual([1, 2, 5]); });
});
describe('加点', () => {
  it('校验：非法方案被修正且不改原对象，合法方案原样通过', () => {
    const p = defaultPreset(); p.nodes = { 'bs.bashan': 2, 'bs.pishan': 9, nope: 3, 'bs.juding': 3, 'bs.yingkang': 2 }; p.actives = ['bs.pishan', 'bs.pishan', 'jl.pili', 'bs.juding']; p.ult = 'bs.bashan'; p.bond = 'bond.heavy.flow'; p.hearts = ['bs.heart', null]; p.gear.rod = 'woodspool'; const raw = structuredClone(p);
    const v = validatePreset(p, 5); expect(p).toEqual(raw); expect(v.fixed.length).toBeGreaterThan(3); expect(usedPoints(v.preset.nodes)).toBeLessThanOrEqual(pointsAt(5, 8)); expect(v.preset.ult).toBeNull(); expect(v.preset.bond).toBeNull(); expect(v.preset.gear.rod).toBe('handmedown'); expect(v.preset.actives.filter((x) => x === 'bs.pishan').length).toBe(1); expect(v.preset.nodes['bs.pishan']).toBeLessThanOrEqual(4);
    expect(validatePreset(v.preset, 5).fixed).toEqual([]); expect(validatePreset(v.preset, 5).preset).toEqual(v.preset);
  });
  it('随便乱点，修正后总是合法', () => {
    let x = 12345; const r = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), ids = [...NODES.keys()];
    for (let i = 0; i < 150; i++) { const p = defaultPreset(); for (let k = 0; k < 40; k++) p.nodes[ids[Math.floor(r() * ids.length)]!] = Math.floor(r() * 6); p.actives = [0, 1, 2, 3].map(() => ids[Math.floor(r() * ids.length)]!); p.hearts = [ids[Math.floor(r() * ids.length)]!, 'x']; const lv = 1 + Math.floor(r() * 60), v = validatePreset(p, lv, { lords: 0 }), n = v.preset.nodes; expect(usedPoints(n)).toBeLessThanOrEqual(pointsAt(lv, 0)); for (const id in n) { const d = NODES.get(id)!; let sum = 0; for (const k in n) { const e = NODES.get(k)!; if (e.school === d.school && e.row < d.row) sum += Math.min(3, n[k]!); } expect(sum).toBeGreaterThanOrEqual(d.need); } expect(validatePreset(v.preset, lv, { lords: 0 }).fixed).toEqual([]); compileLoadout({ preset: v.preset, level: lv, plus: {}, soulRank: () => 0, companions: [] }); }
  });
  it('学习条件给出中文原因', () => { expect(learnReason({}, 'bs.juding', 5)).toBeNull(); expect(learnReason({}, 'bs.bashan', 5)).toContain('点'); expect(learnReason({ 'bs.juding': 3 }, 'bs.juding', 9)).toContain('到头'); expect(learnReason({ 'bs.juding': 2 }, 'bs.pishan', 2)).toContain('不够'); });
});
describe('编译', () => {
  it('同样的输入得到同样的结果，输入不被改动', () => { const b = sampleBuild('volt', 40), raw = JSON.stringify(b.preset); expect(JSON.stringify(compileLoadout(b))).toBe(JSON.stringify(compileLoadout(b))); expect(JSON.stringify(b.preset)).toBe(raw); });
  it('面板等于逐项叠加，来源逐项对齐', () => {
    for (const s of SCHOOLS) for (const lv of [1, 9, 25, 48, 60]) { const L = compileLoadout(sampleBuild(s, lv)); expect(L.srcs!.length).toBe(L.mods.length); expect(L.stats).toEqual(foldStats(BASE_STATS, L.mods.map((m) => ({ m })))); for (const x of L.srcs!) expect(x.name, x.id).toBeTruthy(); for (const k in STAT_CAP) { const c = STAT_CAP[k as StatKey]!, x = L.stats[k as StatKey]; expect(x).toBeGreaterThanOrEqual(c[0]); expect(x).toBeLessThanOrEqual(c[1]); } for (const e of explain(L)) { expect(e.parts.length).toBeGreaterThan(0); expect(e.text).not.toContain('NaN'); } }
    expect(explain(compileLoadout(sampleBuild('heavy', 30)), true).length).toBe(Object.keys(BASE_STATS).length); for (const k in BASE_STATS) expect(STAT_INFO[k as StatKey], k).toBeTruthy(); expect(modsLine({ power: { mul: 1.1 }, sweetLo: { add: -0.05 } })).toContain('+10%');
  });
  it('标准方案每派每级都合法且花光点数，关键栏位不空', () => {
    for (const s of SCHOOLS) { expect(PLANS[s].steps.every(([id]) => NODES.has(id)), s).toBe(true); for (let lv = 1; lv <= 60; lv++) { const p = samplePreset(s, lv), pts = schoolPoints(p.nodes); expect(validatePreset(p, lv).fixed, `${s} ${lv}`).toEqual([]); expect(usedPoints(p.nodes)).toBeGreaterThanOrEqual(pointsAt(lv, 0)); if (lv >= 2) expect(p.actives[0], `${s} ${lv}`).toBeTruthy(); if (lv >= SLOT_LV.ult) expect(p.ult, `${s} ${lv}`).toBeTruthy(); if (lv >= 8) expect(p.hearts[0], `${s} ${lv}`).toBeTruthy(); if ((pts[PLANS[s].second] ?? 0) >= 8) expect(p.bond).toBe(bondId(s, PLANS[s].second)); } }
  });
  it('装备阶公式与等级曲线', () => { expect(gearScore({ rod: 'handmedown', reel: 'woodspool', line: 'nanasline', hook: 'plainhook' }, {})).toBeCloseTo(1); expect(gearScore({ rod: 'handmedown', reel: 'woodspool', line: 'nanasline', hook: 'plainhook' }, { handmedown: 4 }, { handmedown: 3 })).toBeCloseTo(2.05); for (const s of SCHOOLS) for (const lv of [8, 14, 22, 30, 38, 46, 53, 59]) expect(Math.abs(compileLoadout(sampleBuild(s, lv)).gear - gearAt(lv)), `${s} ${lv}`).toBeLessThan(1.2); expect(levelFor(5)).toBe(22); });
  it('远航归一：装备阶与等级归一，器性默认不带', () => { const b = { ...sampleBuild('volt', 60), norm: { gear: 6, level: 30 } }, L = compileLoadout(b); expect(L.gear).toBe(6); expect(L.passives.some((p) => p.def.id.startsWith('tr.'))).toBe(false); expect(compileLoadout({ ...b, norm: { ...b.norm, trait: true } }).passives.some((p) => p.def.id.startsWith('tr.'))).toBe(true); });
  it('饵只计一次', () => { const b = sampleBuild('heavy', 20), x = BAITS.find((q) => q.mods && Object.keys(q.mods).length)!; b.preset.bait = x.id; const L = compileLoadout(b); expect(L.bait!.id).toBe(x.id); expect(L.bait!.mods).toBeUndefined(); expect(L.srcs!.some((q) => q.kind === 'bait')).toBe(true); });
});
