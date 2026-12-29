/** 内容数据校验：引用完整、字段合理。内容作者用 `npx vitest run tests/content.test.ts` 自检。 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as D from '../src/shared/data';
import { WEAPONS } from '../src/shared/data/weapons';
import { ACTIVE_SLOTS, ELEMENTS, FAMILIES, type SkillOp, type SpeciesDef } from '../src/shared/types';
import { SPECIES_A } from '../src/shared/data/species/a';
import { SPECIES_B } from '../src/shared/data/species/b';
import { SPECIES_C } from '../src/shared/data/species/c';
import { SPECIES_D } from '../src/shared/data/species/d';

const KINDS = {
  weapon: ['sword', 'greatsword', 'dagger', 'spear', 'hammer', 'scythe', 'bow', 'gun', 'staff', 'fist', 'whip', 'fan', 'ring', 'umbrella', 'lute', 'cannon'],
  armor: ['plate', 'robe', 'shell', 'cloak', 'exo', 'scale', 'bark', 'crystal'],
  wing: ['feather', 'bat', 'butterfly', 'dragon', 'crystal', 'jet', 'cloud', 'fin', 'leaf', 'spirit', 'board', 'tails'],
  relic: ['lantern', 'bell', 'orb', 'mirror', 'gourd', 'tome', 'totem', 'mask', 'hourglass', 'drum', 'compass', 'chest', 'brush', 'seal', 'flute', 'mortar'],
};
const FEATURES = `ears:long|cat|fox|round|feather|leaf|droop horns:stag|tree|ram|single|dragon|crystal|qilin|bull tail:fluffy|leaf|flame|lizard|fish|scorpion|lantern|nine|feather|long|cloud|spike|ribbon mane:leaf|flame|cloud|ice|fur|lightning back:moss|flowers|spikes|crystal|volcano|coral|gear|shell|stone|mushroom|ice|stars wings:feather|bat|butterfly|crystal|flame|small|dragon face:mask|beak|whiskers|tusk|bigmouth|thirdeye|clock|mirror|snout mark:stripes|spots|stars|rune|circuit|swirl|taotie aura:flame|leaves|snow|sparks|bubbles|souls|dust|petals|stars|shadow|gears|water claws:big|drill|crab lamp collar:bell scarf armor:bone|plate`
  .split(' ').flatMap(g => { const [a, b] = g.split(':'); return b ? b.split('|').map(x => a + ':' + x) : [a]; });
export function walkOps(ops: SkillOp[] | undefined, fn: (o: SkillOp, depth: number) => void, depth = 0): void {
  for (const o of ops ?? []) { fn(o, depth); const a = o as any; for (const k of ['ops', 'onHit', 'onEnd', 'onTick', 'release']) walkOps(a[k], fn, depth + 1); for (const p of a.procs ?? []) walkOps(p.ops, fn, depth + 1); }
}
const hexs = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
function checkOps(where: string, ops: SkillOp[], bad: string[]) {
  if (!ops?.length) bad.push(`${where}: ops 为空`);
  walkOps(ops, (o, d) => {
    if (d > 4) bad.push(`${where}: 嵌套过深`);
    for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${where}: ${o.op}.${k} 非法数字`);
    const a = o as any;
    if (a.dur !== undefined && (a.dur <= 0 || a.dur > 120)) bad.push(`${where}: ${o.op}.dur=${a.dur}`);
    if (a.tick !== undefined && a.tick < 0.1) bad.push(`${where}: ${o.op}.tick 太小`);
    if (a.radius !== undefined && (a.radius <= 0 || a.radius > 40)) bad.push(`${where}: ${o.op}.radius=${a.radius}`);
    if (a.payload && (a.payload.power < 0 || a.payload.power > 14)) bad.push(`${where}: power=${a.payload.power}`);
    if (o.op === 'proj' && (o.count < 1 || o.count > 40 || o.speed <= 0 || o.dist <= 0)) bad.push(`${where}: proj 参数`);
    if (o.op === 'special' && o.id === 'sprout' && !D.getNode(o.arg ?? '')) bad.push(`${where}: sprout 资源点不存在 ${o.arg}`);
  });
}
export function checkSpecies(s: SpeciesDef): string[] {
  const bad: string[] = [], at = s.id;
  if (!ELEMENTS.includes(s.element) || !FAMILIES.includes(s.family)) bad.push(at + ' 元素/家族');
  for (const k of ['main', 'belly', 'accent', 'glow', 'eye'] as const) if (!hexs(s.body.colors[k])) bad.push(`${at} 颜色 ${k}`);
  for (const f of s.body.features) if (!FEATURES.includes(f)) bad.push(`${at} 未知特征 ${f}`);
  if (s.rune.id !== s.id || !s.rune.mods.length || s.rune.desc.length < 6 || s.rune.life.length < 6) bad.push(at + ' 灵纹');
  for (const slot of ACTIVE_SLOTS) {
    const f = s.forms[slot], w = `${at}.${slot}`; if (!f) { bad.push(w + ' 缺失'); continue; }
    if (!KINDS[slot].includes(f.kind)) bad.push(`${w} kind=${f.kind}`);
    if (f.skill.id !== w) bad.push(`${w} skill.id 应为 ${w}`);
    if (f.skill.desc.length < 12 || f.skill.life.length < 8) bad.push(`${w} 描述过短`);
    if (f.skill.cd < 3 || f.skill.cd > 60 || f.skill.cost < 0 || f.skill.cost > 60) bad.push(`${w} cd/cost`);
    if (f.awaken.length !== 2 || f.awaken.some(a => !a.mods.length || !a.desc)) bad.push(`${w} 觉醒`);
    checkOps(w, f.skill.ops, bad); for (const p of f.passive?.procs ?? []) checkOps(w + '.passive', p.ops, bad);
  }
  checkOps(at + '.ult.start', s.ult.start, bad); if (!s.ult.start.length || !s.ult.mods?.length || !Object.keys(s.ult.stats).length) bad.push(at + ' 变身缺开场/强化/加成');
  for (const k in s.ult) if (!['name', 'desc', 'stats', 'start', 'mods'].includes(k)) bad.push(`${at} 变身多余字段 ${k}`);
  if (!/^[\u4e00-\u9fa5]{2,5}$/.test(s.ult.name)) bad.push(`${at} 奥义名 ${s.ult.name}`); if (s.ult.desc.length < 24 || s.ult.desc.length > 48 || !s.ult.desc.includes('变身期间它的幻技')) bad.push(`${at} 奥义说明 ${s.ult.desc.length} 字`);
  if (s.attacks.length < (s.boss ? 5 : 2)) bad.push(at + ' 招式过少'); for (const a of s.attacks) checkOps(`${at}.atk.${a.id}`, a.ops, bad);
  if (!Object.keys(s.work).length) bad.push(at + ' 无工种');
  for (const i of [s.ranch.product, ...s.ranch.likes, ...s.drops.map(d => d.item)]) if (D.ITEMS.length && !D.getItem(i)) bad.push(`${at} 物品不存在 ${i}`);
  const sum = s.base.hp + s.base.atk + s.base.def + s.base.spi; if (sum < 330 || sum > 620) bad.push(`${at} base 总和 ${sum}`);
  return bad;
}
for (const [n, l, ids] of [
  ['A', SPECIES_A, 'mossbun leafox galehawk pebblehog dewmoth verdantstag cindercub magmole sandviper ashvulture glassscarab magmadon swordspirit'],
  ['B', SPECIES_B, 'snowpaw frostowl icicrab auroray yetimp frostwyrm bubblefin coralturtle voltel inkoct pearlclam leviakun dreamtapir'],
  ['C', SPECIES_C, 'cloudsheep thunderlark windkoi starbeetle pinwheel skyqilin soulcat gravebat bonewolf lanternfungus mirrorwraith ninefox voidmantis'],
  ['D', SPECIES_D, 'gearmouse magnetoad dronebee furnagolem clockowl mechtitan chaosmochi phoenixling baize taotiecub jadeserpent primordragon mimicchest'],
] as const) describe('species ' + n, () => {
  it('名册齐全', () => expect(l.map(s => s.id).sort()).toEqual(ids.split(' ').sort()));
  it('字段合法', () => expect(l.flatMap(checkSpecies)).toEqual([]));
  it('技能名/装备名不重复', () => { const names = l.flatMap(s => ACTIVE_SLOTS.flatMap(k => [s.forms[k].skill.name, s.forms[k].name])); expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([]); });
});
describe('content', () => {
  it('开场奥义五十二个不重名，也不和幻技撞名', () => { const names = D.SPECIES.map(s => s.ult.name), used = new Set(D.SPECIES.flatMap(s => ACTIVE_SLOTS.map(k => s.forms[k].skill.name))); expect(names.length).toBe(52); expect(new Set(names).size).toBe(52); expect(names.filter(n => used.has(n))).toEqual([]); });
  /** 换掉的叫法：真身幻化、阵眼、翼位（遁位）以及由它们拼出来的位置名 */ const OLD = /真身|阵眼|翼位|「翼」|「眼」|兵翼|翼器|兵、翼|翼、器|化身为/;
  it('指引、提示、帮助里也不再有旧说法', () => { for (const f of ['hud/guide.ts', 'hud/tips.tsx', 'panels/help.tsx']) expect(readFileSync(new URL('../src/client/ui/' + f, import.meta.url), 'utf8').split('\n').filter(l => OLD.test(l)), f).toEqual([]); });
  it('内容文案里不再有旧说法', () => { const bad: string[] = [], see = (at: string, v: unknown): void => { if (typeof v === 'string') { if (OLD.test(v)) bad.push(`${at}：${v}`); } else if (v && typeof v === 'object') for (const k in v) see(`${at}.${(v as { id?: string }).id ?? ''}${k}`, (v as Record<string, unknown>)[k]); }; for (const [k, l] of Object.entries({ 灵兽: D.SPECIES, 科技: D.TECHS, 物品: D.ITEMS, 任务: D.QUESTS, 共鸣: D.RESONANCES, 特性: D.TRAITS, 人物: D.NPCS, 建筑: D.BUILDINGS, 配方: D.RECIPES, 反应: D.REACTIONS, 世界: D.WORLDS, 秘境: D.REALMS, 作物: D.CROPS, 资源: D.NODES })) see(k, l); expect(bad).toEqual([]); });
  const item = (id: string) => !!D.getItem(id);
  it('兵器 16 种', () => { for (const t of KINDS.weapon) expect(WEAPONS[t as 'sword']?.combo.length, t).toBeGreaterThan(0); });
  it('数量达标', () => {
    expect(D.ITEMS.length).toBeGreaterThan(140); expect(D.RECIPES.length).toBeGreaterThan(110); expect(D.BUILDINGS.length).toBeGreaterThan(45); expect(D.CROPS.length).toBeGreaterThan(17);
    expect(D.TECHS.length).toBeGreaterThan(28); expect(D.QUESTS.length).toBeGreaterThan(38); expect(D.WORLDS.length).toBe(8); expect(D.REALMS.length).toBe(3); expect(D.REACTIONS.length).toBeGreaterThanOrEqual(24);
    expect(D.RESONANCES.filter(r => r.kind === 'bond').length).toBeGreaterThanOrEqual(24); expect(D.RESONANCES.filter(r => r.combo).length).toBeGreaterThanOrEqual(14); expect(D.TRAITS.length).toBeGreaterThan(24);
  });
  it('id 唯一', () => { for (const l of [D.ITEMS, D.RECIPES, D.BUILDINGS, D.CROPS, D.TECHS, D.QUESTS, D.NODES, D.TRAITS, D.REACTIONS, D.RESONANCES, D.NPCS, D.SPECIES] as { id: string }[][]) { const ids = l.map(x => x.id); expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]); } });
  it('引用完整', () => {
    const bad: string[] = [];
    for (const r of D.RECIPES) { if (!item(r.out.id)) bad.push(`配方 ${r.id} 产出 ${r.out.id}`); for (const i of r.in) if (!item(i.id)) bad.push(`配方 ${r.id} 材料 ${i.id}`); if (r.tech && !D.getTech(r.tech)) bad.push(`配方 ${r.id} 科技 ${r.tech}`); if (r.station !== 'hand' && !D.BUILDINGS.some(b => b.func.t === 'station' && b.func.kind === r.station)) bad.push(`配方 ${r.id} 设施 ${r.station}`); }
    for (const b of D.BUILDINGS) { for (const c of b.cost) if (!item(c.id)) bad.push(`建筑 ${b.id} 材料 ${c.id}`); if (b.tech && !D.getTech(b.tech)) bad.push(`建筑 ${b.id} 科技 ${b.tech}`); }
    for (const c of D.CROPS) { if (!item(c.out.id)) bad.push(`作物 ${c.id} 产出`); if (D.getItem(c.seed)?.seed?.crop !== c.id) bad.push(`作物 ${c.id} 种子 ${c.seed}`); for (const m of c.mutate ?? []) if (!D.getCrop(m.into)) bad.push(`作物 ${c.id} 变异 ${m.into}`); }
    for (const t of D.TECHS) { for (const c of t.cost) if (!item(c.id)) bad.push(`科技 ${t.id} 材料 ${c.id}`); for (const r of t.req) if (!D.getTech(r)) bad.push(`科技 ${t.id} 前置 ${r}`); }
    for (const n of D.NODES) for (const d of n.drops) if (!item(d.item)) bad.push(`资源点 ${n.id} 掉落 ${d.item}`);
    for (const w of [...D.WORLDS, ...D.REALMS]) { for (const n of w.nodes) if (!D.getNode(n.id)) bad.push(`世界 ${w.id} 资源点 ${n.id}`); for (const s of w.spawns) if (!D.getSpecies(s.sp)) bad.push(`世界 ${w.id} 灵兽 ${s.sp}`); if (w.boss && !D.getSpecies(w.boss.sp)) bad.push(`世界 ${w.id} boss`); if (w.core && !item(w.core)) bad.push(`世界 ${w.id} 界核`); for (const n of w.npcs) if (!D.getNpc(n)) bad.push(`世界 ${w.id} NPC ${n}`);
      for (const u of w.unlock.flat()) { if (u.t === 'tech' && !D.getTech(u.id)) bad.push(`解锁科技 ${u.id}`); if (u.t === 'quest' && !D.getQuest(u.id)) bad.push(`解锁任务 ${u.id}`); if (u.t === 'offer') for (const i of u.items) if (!item(i.id)) bad.push(`献祭 ${i.id}`); } }
    for (const r of D.REALMS) for (const l of r.loot) if (!item(l.item)) bad.push(`秘境 ${r.id} 战利品 ${l.item}`);
    for (const n of D.NPCS) for (const s of n.shop?.sell ?? []) if (!item(s.id)) bad.push(`商店 ${n.id} ${s.id}`);
    for (const q of D.QUESTS) { for (const i of q.rewards.items ?? []) if (!item(i.id)) bad.push(`任务 ${q.id} 奖励 ${i.id}`); if (q.rewards.beast && !D.getSpecies(q.rewards.beast.sp)) bad.push(`任务 ${q.id} 灵兽`); for (const r of q.req ?? []) if (!D.getQuest(r)) bad.push(`任务 ${q.id} 前置 ${r}`); if (q.npc && !D.getNpc(q.npc)) bad.push(`任务 ${q.id} NPC ${q.npc}`);
      for (const { g } of q.goals) { if ((g.t === 'gather' || g.t === 'have' || g.t === 'craft') && !item(g.item)) bad.push(`任务 ${q.id} 物品 ${g.item}`); if ((g.t === 'capture' || g.t === 'kill' || g.t === 'boss') && g.sp && !D.getSpecies(g.sp)) bad.push(`任务 ${q.id} 灵兽 ${g.sp}`); if (g.t === 'build' && !D.getBuilding(g.bld)) bad.push(`任务 ${q.id} 建筑 ${g.bld}`); if (g.t === 'tech' && !D.getTech(g.id)) bad.push(`任务 ${q.id} 科技 ${g.id}`); if (g.t === 'reaction' && g.id && !D.getReaction(g.id)) bad.push(`任务 ${q.id} 反应 ${g.id}`); if (g.t === 'resonance' && g.id && !D.getResonance(g.id)) bad.push(`任务 ${q.id} 共鸣 ${g.id}`); if (g.t === 'harvest' && g.crop && !D.getCrop(g.crop)) bad.push(`任务 ${q.id} 作物 ${g.crop}`); } }
    for (const r of D.RESONANCES) for (const s of r.need.species ?? []) if (!D.getSpecies(s)) bad.push(`羁绊 ${r.id} 灵兽 ${s}`);
    expect(bad).toEqual([]);
  });
  it('每个物品都有来源', () => {
    const src = new Set<string>(['jade']); for (const r of D.RECIPES) src.add(r.out.id); for (const n of D.NODES) for (const d of n.drops) src.add(d.item); for (const s of D.SPECIES) { src.add(s.ranch.product); for (const d of s.drops) src.add(d.item); } for (const c of D.CROPS) { src.add(c.out.id); src.add(c.seed); }
    for (const r of D.REALMS) for (const l of r.loot) src.add(l.item); for (const n of D.NPCS) for (const s of n.shop?.sell ?? []) src.add(s.id); for (const q of D.QUESTS) for (const i of q.rewards.items ?? []) src.add(i.id); for (const w of D.WORLDS) if (w.core) src.add(w.core);
    for (const s of D.SPECIES) for (let t = 0; t < 9; t++) src.add(`arm_${s.forms.weapon.kind}_${t}`);   // 夺宝者掉手里那把兵器，代数随等级（见 wear.test.ts）
    expect(D.ITEMS.filter(i => !src.has(i.id)).map(i => i.id)).toEqual([]);
  });
  it('反应与羁绊技能合法', () => { const bad: string[] = []; for (const r of D.REACTIONS) if (r.ops.length) checkOps(r.id, r.ops, bad); for (const r of D.RESONANCES) if (r.combo) checkOps(r.id, r.combo.ops, bad); expect(bad).toEqual([]); });
});
