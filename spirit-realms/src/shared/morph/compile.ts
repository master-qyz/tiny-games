/**
 * 灵阵编译：灵兽个体 + 阵位 -> 实际可释放的技能。纯函数，sim 与 UI 共用同一份结果。
 * 顺序：基础技能 → 本命 → 觉醒 → 自身特性/异变 → 相邻纹位灵纹(rune + rune2) → 共鸣 → lines。
 * 同类修饰先归并(mods.ts gather)再统一锻造(forge.ts)，因此结果与摆放先后无关。
 *
 * 引擎侧约定：
 * - CompiledSkill.atk/spi 已含玩家基础与该槽灵兽，百分比加成(stats.atk 等)由面板刷新时另乘。
 * - ramp.max 为最大层数：威力 ×(1 + per × min(层数, max))；hpCost 为最大生命比例；refund 为概率；prism=true 时每次施放轮换元素。
 * - procs 只对本技能造成的事件生效（含命中资源点/作物）；CompiledLoadout.procs 为常驻触发器。
 * - op.yaw：施放方向相对瞄准方向的偏转（镜影=π），瞄准点随之绕施法者旋转。
 */
import type { ActiveSlot, BeastInst, CastAnim, CompiledLoadout, CompiledSkill, Loadout, LoadoutSlot, Proc, ResonanceDef, RuneSlot, SkillDef, SkillKey, SkillMod, SkillOp, SkillOpKind, SkillTag, SpeciesDef, StatKey, StatMods, WeaponType, Wear, WorldFx } from '../types';
import { ACTIVE_SLOTS, ELEMENTS, LOADOUT_SLOTS, RUNE_LINKS, RUNE_SLOTS } from '../types';
import { getSpecies, getTrait, mustSpecies, RESONANCES } from '../data';
import { ATTACH, ATTACH_BEASTS, ATTACH_POWER, type Rider } from '../data/attach';
import { ELEMENT_WORLD } from '../data/elements';
import { RUNE_AMP } from '../data/traits';
import { WEAPONS } from '../data/weapons';
import { addMods, beastStats, masteryRank, playerBase } from '../formulas';
import { armOf, BLADE_MUL, bodyOf, wearGains, wearOf } from '../wear';
import { bladeName, bladeOk } from '../data/blades';
import { clamp } from '../math';
import { MORPH } from '../constants';
import { child, clone, floorPower, forge, proxy, replay, round, SHAPE, strongest, walk } from './forge';
import { adaptNote, describeMod, ease, gather, scaleMod } from './mods';

export { adaptNote, describeMod, describeMods, describeProc, describeStats, describeStatus, describeWorld, STATUS_NAME, WORLD_NAME } from './mods';
export interface CompileOpts {
  playerLv: number;
  guests?: Partial<Record<ActiveSlot, readonly (Rider | string)[]>>;
  /** 玩家身上的装备。给了它：底子用 heroBase，普攻的打法由手里的兵器定（空手为拳套），各件的点数与加成一并计入。不给（夺宝者、旧调用）：底子用 playerBase，兵形沿用灵兽本来的 */
  wear?: Wear;
  /** 指定使用哪一组羁绊的合体技（羁绊 id 或 'combo.<id>'）；缺省取稀有度最高者 */
  combo?: string;
  /** 变身期间置 true：每只主位灵兽的 ult.mods 加在自己那一位，普攻另有加成（四主位不足两只时不起作用） */
  ult?: boolean;
}
interface Source { from: string; mods: SkillMod[]; text?: string }
export const SIGNATURE_MUL = 1.25;

// ───────── 相邻关系 ─────────
/** 纹位 -> 受其影响的两个主位；主位 -> 自身 */
export const adjacentSkills = (slot: LoadoutSlot): ActiveSlot[] => (slot in RUNE_LINKS ? [...RUNE_LINKS[slot as RuneSlot]] : (ACTIVE_SLOTS as LoadoutSlot[]).includes(slot) ? [slot as ActiveSlot] : []);
/** 主位 -> 影响它的两个纹位 */
export const adjacentRunes = (slot: ActiveSlot): RuneSlot[] => RUNE_SLOTS.filter(r => RUNE_LINKS[r].includes(slot));
/** 主位 -> 环上相邻的两个主位（拟态等「相邻幻技」用） */
export const neighborSkills = (slot: ActiveSlot): ActiveSlot[] => adjacentRunes(slot).map(r => RUNE_LINKS[r].find(s => s !== slot)!);

// ───────── 个体 -> 修饰来源 ─────────
const innate = (inst: BeastInst): Source[] => {
  const out: Source[] = [];
  for (const id of inst.traits) { const t = getTrait(id); if (t?.mods?.length) out.push({ from: `特性·${t.name}`, mods: t.mods }); }
  const m = inst.mut ? getTrait(inst.mut) : undefined; if (m?.mods?.length) out.push({ from: `异变·${m.name}`, mods: m.mods });
  return out;
};
function runeSources(inst: BeastInst): Source[] {
  const sp = getSpecies(inst.sp), out: Source[] = []; if (!sp) return out;
  let amp = 1; for (const t of inst.traits) amp += RUNE_AMP[t] ?? 0;
  const grade = (mods: SkillMod[]) => (amp === 1 ? mods : mods.map(m => scaleMod(m, amp)));
  out.push({ from: `灵纹·${sp.rune.name}`, mods: grade(sp.rune.mods) });
  const s2 = inst.rune2 ? getSpecies(inst.rune2) : undefined; if (s2) out.push({ from: `传承灵纹·${s2.rune.name}`, mods: grade(s2.rune.mods) });
  for (const s of innate(inst)) out.push({ from: `${s.from}（纹传）`, mods: s.mods.map(m => scaleMod(m, 0.5)) });
  return out;
}
/** 该灵兽放在纹位时赋予相邻幻技的全部修饰（灵纹 + 传承灵纹，含特性增幅与特性/异变折半传导） */
export const runeModsOf = (inst: BeastInst): SkillMod[] => runeSources(inst).flatMap(s => s.mods);
function skillSources(inst: BeastInst, sp: SpeciesDef, slot: ActiveSlot): Source[] {
  const out: Source[] = [], form = sp.forms[slot], rank = masteryRank(inst.mastery);
  if (sp.signature === slot) out.push({ from: '本命', mods: [{ k: 'power', mul: SIGNATURE_MUL }], text: `本命之位，威力 +${Math.round((SIGNATURE_MUL - 1) * 100)}%` });
  if (rank >= 2) out.push({ from: '觉醒·二阶', mods: form.awaken[0].mods, text: form.awaken[0].desc });
  if (rank >= 3) out.push({ from: '觉醒·三阶', mods: form.awaken[1].mods, text: form.awaken[1].desc });
  return out.concat(innate(inst));
}

// ───────── 技能锻造 ─────────
const ANIM: Partial<Record<SkillTag, CastAnim>> = { melee: 'slash', proj: 'shoot', beam: 'channel', move: 'dash', guard: 'guard', summon: 'raise', trap: 'throw', buff: 'raise', heal: 'raise' };
function build(def: SkillDef, src: Source[], o: { key: SkillKey; atk: number; spi: number; species?: string }): CompiledSkill {
  const kinds = new Set<SkillOpKind>(); walk(def.ops, x => { kinds.add(x.op); });
  const a = gather(src.flatMap(s => s.mods)), f = forge(def.ops, def.element, a);
  const lines = src.map(s => ({ from: s.from, text: s.text ?? s.mods.map(m => { const n = adaptNote(m, kinds); return describeMod(m) + (n && `（${n}）`); }).join('，') }));
  const tags = [...def.tags]; for (const [t, on] of [['summon', a.totem || a.clone], ['trap', a.mine], ['guard', a.guard]] as const) if (on && !tags.includes(t)) tags.push(t);
  const s: CompiledSkill = {
    key: o.key, name: def.name, element: def.element, tags, cd: Math.max(0.8, Math.round(def.cd * a.cdr * 100) / 100), cost: Math.max(def.cost > 0 ? 1 : 0, Math.round(def.cost * a.cost)), cast: def.cast ?? 0.15, anim: def.anim ?? ANIM[def.tags[0]] ?? 'cast',
    ops: f.ops, procs: f.procs, atk: o.atk, spi: o.spi, lines,
  };
  if (a.hpCost > 0) s.hpCost = a.hpCost; if (a.refund > 0) s.refund = a.refund; if (a.ramp) s.ramp = a.ramp; if (a.prism) s.prism = true; if (o.species) s.species = o.species;
  round(s); return s;
}
/** UI 预览：指定个体放在某主位、受若干组灵纹影响时的技能。runes 每项为一只纹位灵兽的 runeModsOf 结果 */
export function compileSkillPreview(inst: BeastInst, slot: ActiveSlot, runes: SkillMod[][], playerLv: number): CompiledSkill {
  const sp = mustSpecies(inst.sp), b = beastStats(inst, sp), p = playerBase(playerLv);
  const src = skillSources(inst, sp, slot).concat(runes.filter(r => r.length).map((mods, i) => ({ from: runes.length > 1 ? `灵纹·${'甲乙丙丁'[i] ?? i + 1}` : '灵纹', mods })));
  return build(sp.forms[slot].skill, src, { key: slot, atk: p.atk + b.atk, spi: p.spi + b.spi, species: sp.id });
}

// ───────── 共鸣 ─────────
/** 判定一组上阵灵兽激活的共鸣；同元素/家族只取最高档（高档数据自含低档效果） */
export function matchResonances(team: readonly SpeciesDef[], list: readonly ResonanceDef[] = RESONANCES): { def: ResonanceDef; tier?: number }[] {
  const n = new Map<string, number>(), ids = new Set<string>(), els = new Set<string>(), add = (k: string) => n.set(k, (n.get(k) ?? 0) + 1);
  for (const s of team) { ids.add(s.id); add('f:' + s.family); add('e:' + s.element); els.add(s.element); if (s.element2 && s.element2 !== s.element) { add('e:' + s.element2); els.add(s.element2); } }
  const best = new Map<string, { def: ResonanceDef; tier: number }>(), out: { def: ResonanceDef; tier?: number }[] = [];
  for (const r of list) {
    if (r.kind === 'bond') { if (r.need.species?.length && r.need.species.every(s => ids.has(s))) out.push({ def: r }); continue; }
    const key = r.kind === 'family' ? 'f:' + r.need.family : r.need.element ? 'e:' + r.need.element : '';
    if (!key) { if (els.size >= (r.need.count ?? 9)) out.push({ def: r }); continue; }
    if ((n.get(key) ?? 0) < (r.need.count ?? 2)) continue;
    const b = best.get(key); if (!b || (b.def.need.count ?? 0) < (r.need.count ?? 0)) best.set(key, { def: r, tier: 0 });
  }
  for (const [key, b] of best) b.tier = 1 + list.filter(r => r.kind === b.def.kind && (r.kind === 'family' ? 'f:' + r.need.family : 'e:' + r.need.element) === key && (r.need.count ?? 0) < (b.def.need.count ?? 0)).length;
  return [...best.values(), ...out];
}
interface Placed { slot: LoadoutSlot; inst: BeastInst; sp: SpeciesDef }
function placed(beasts: readonly BeastInst[], loadout: Loadout): Placed[] {
  const want = new Map<string, LoadoutSlot>(), out: Placed[] = [];
  for (const s of LOADOUT_SLOTS) { const u = loadout[s]; if (u && !want.has(u)) want.set(u, s); }
  if (want.size) for (const b of beasts) { const slot = want.get(b.uid); if (!slot) continue; want.delete(b.uid); const sp = getSpecies(b.sp); if (sp) out.push({ slot, inst: b, sp }); }
  return out.sort((x, y) => LOADOUT_SLOTS.indexOf(x.slot) - LOADOUT_SLOTS.indexOf(y.slot));
}
const comboRank = (r: ResonanceDef) => { const l = (r.need.species ?? []).map(s => getSpecies(s)?.rarity ?? 1); return Math.max(0, ...l) * 100 + l.reduce((x, y) => x + y, 0); };
/** 当前灵阵可用的合体技（按稀有度降序），供 UI 切换 */
export const availableCombos = (beasts: readonly BeastInst[], loadout: Loadout): { id: string; name: string; skill: SkillDef }[] =>
  matchResonances(placed(beasts, loadout).map(p => p.sp)).filter(r => r.def.combo).sort((a, b) => comboRank(b.def) - comboRank(a.def)).map(r => ({ id: r.def.id, name: r.def.name, skill: r.def.combo! }));

// ───────── 普攻 ─────────
/** 普攻：兵器连段 + r1/r4 灵纹折半；命中追加与整技复制类灵纹改为半概率触发器 */
function compileBasic(w: Placed | undefined, src: Source[], atk: number, wear?: Wear): { basic: CompiledLoadout['basic']; passive: Proc[] } {
  const kind = wear ? armOf(wear) : w?.sp.forms.weapon.kind as WeaponType | undefined, blade = w && wear && wearOf(wear.hand) && bladeOk(w.sp.id, armOf(wear)) ? BLADE_MUL : 1, def = (kind && WEAPONS[kind]) || WEAPONS.fist, element = w?.sp.element ?? 'wood';
  const full = src.flatMap(s => s.mods), num = gather(full.map(m => scaleMod(m, 0.5))), raw = gather(full);
  const light = { ...num, echo: undefined, mirror: 0, chain: undefined, split: undefined, blast: undefined, gravity: undefined, orbit: undefined, totem: undefined, mine: undefined, skyfall: undefined, clone: undefined, trail: [], procs: [], boons: [], guard: 0, haste: undefined, prism: 0, power: num.power * ease(num.dur, 0.3) * (num.ramp ? 1 + num.ramp.per * num.ramp.max * 0.4 : 1) };
  const speed = clamp(num.cdr * ease(num.cost, 0.3) * (1 - num.refund * 0.4), 0.6, 1.3);
  let hasProj = false;
  const combo = def.combo.map((step, i) => {
    const ops = clone(step.ops);
    walk(ops, o => {
      if (o.op === 'proj') hasProj = true; const p = o.payload; if (!p) return;
      if (!w) { p.power *= 1.15; p.gauge = 0; if (p.world) p.world = {}; return; } p.power *= blade;
      if (p.world) for (const f in ELEMENT_WORLD[element]) if (f !== 'chop' && f !== 'mine' && f !== 'reap' && f !== 'till') { const k = f as keyof WorldFx; p.world[k] = (p.world[k] ?? 0) + ELEMENT_WORLD[element][k]! * p.power * 0.5; }
      if (raw.prism && p.power > 0) { const e = ELEMENTS[(ELEMENTS.indexOf(element) + 1 + i * 2 + (raw.prism - 1)) % ELEMENTS.length]; (p.infuse ??= []).push({ element: e, gauge: 0.4 }); }
    });
    const r = forge(ops, element, light, true); round(r.ops); return { ops: r.ops, dur: Math.round(step.dur * speed * 1000) / 1000, anim: step.anim };
  });
  const procs: Proc[] = [], passive: Proc[] = [], first = combo[0].ops, ref = floorPower(strongest(first[0]) ?? { power: 0.4 }, 0.3), shape = SHAPE[element];
  const swing = (k: number, mode: 'echo' | 'mirror', wait: number) => replay(first, k, mode, wait).map(o => ({ ...o, at: o.at ?? 'self' }) as SkillOp);
  /** 兵位灵兽附在工具上时引出的余波：砍凿割各带一点，不翻地 */
  const work = (l: SkillOp[]) => { const c = clone(l); walk(c, o => { if (o.payload && o.payload.power > 0) o.payload.world = { chop: 0.6, mine: 0.6, reap: 0.6 }; }); return c; };
  const on = (ev: Proc['on'], icd: number, desc: string, ops: SkillOp[], chance = 0.5) => { procs.push({ on: ev, chance, icd, desc: `普攻${ev === 'hit' ? '命中' : ''}有 ${Math.round(chance * 100)}% 概率${desc}`, ops }); if (ev === 'hit') procs.push({ on: 'harvest', chance, icd, desc: `工具采尽资源时有 ${Math.round(chance * 100)}% 概率${desc}`, ops: work(ops) }); };
  if (raw.echo) on('basic', 0.35, '回响一击', Array.from({ length: raw.echo.times }, (_, i) => swing(raw.echo!.power, 'echo', raw.echo!.delay * (i + 1))).flat());
  if (raw.mirror) on('basic', 0.35, '同时挥向身后', swing(raw.mirror, 'mirror', 0));
  if (raw.split) on('hit', 0.35, `分裂为 ${raw.split.count} 份`, [{ op: 'proj', pattern: 'ring', at: 'origin', count: raw.split.count, speed: 18, radius: 0.3, dist: 6, shape, payload: child(ref, raw.split.power) }]);
  if (raw.blast) on('hit', 0.4, '引发爆裂', [{ op: 'nova', at: 'origin', radius: raw.blast.radius, shape, payload: child(ref, raw.blast.power) }]);
  const jumps = (raw.chain?.jumps ?? 0) + (hasProj ? 0 : num.bounce);
  if (jumps) on('hit', 0.35, `弹向附近 ${Math.min(9, jumps)} 个目标`, [{ op: 'chain', at: 'origin', jumps: Math.min(9, jumps), jumpRange: 6.5, falloff: 0.92, shape, payload: child(ref, raw.chain?.power ?? 0.5) }]);
  if (raw.skyfall) on('hit', 1.2, `引落 ${raw.skyfall.count} 记天降打击`, [{ op: 'proj', pattern: 'rain', at: 'origin', count: raw.skyfall.count, area: 2, speed: 24, radius: 0.8, dist: 14, shape: element === 'thunder' ? 'bolt' : 'meteor', payload: child(ref, raw.skyfall.power) }]);
  if (raw.gravity) on('hit', 1.6, '生出引力漩涡', [{ op: 'zone', at: 'origin', radius: raw.gravity.radius * 0.8, dur: 0.6, tick: 0.15, pull: raw.gravity.force * 0.3, shape: 'portal', payload: { power: 0, gauge: 0, world: { gust: 0.4 } } }]);
  for (const t of raw.trail) on('hit', 1.2, '留下元素痕', [{ op: 'zone', at: 'origin', radius: 1.6, dur: Math.min(4, t.dur), tick: 0.5, element: t.element, shape: SHAPE[t.element], payload: { power: t.power * 0.6, element: t.element, gauge: 0.4 } }]);
  if (raw.orbit) on('basic', 6, `唤出 ${raw.orbit.count} 枚灵珠环绕`, [{ op: 'orbit', at: 'self', count: raw.orbit.count, radius: 2, dur: raw.orbit.dur * 0.6, speed: 4.5, shape, payload: { power: raw.orbit.power * 0.6, gauge: 0.25 } }]);
  if (raw.clone) on('basic', 8, '唤出分身助攻', [{ op: 'summon', kind: 'spirit', clone: true, at: 'self', count: 1, dur: raw.clone.dur * 0.6, interval: 1.2, reach: 10, shape: 'mirror', ops: proxy(first, raw.clone.power, 'target') }]);
  if (raw.totem) on('basic', 10, '立下图腾助攻', [{ op: 'summon', kind: 'totem', at: 'self', count: 1, dur: raw.totem.dur * 0.6, interval: raw.totem.interval, reach: 12, shape: 'totem', ops: proxy(first, raw.totem.power, 'target') }]);
  if (raw.mine) on('basic', 5, '遗落灵符', [{ op: 'trap', at: 'self', count: Math.ceil(raw.mine.count / 2), spread: 2, radius: 1.6, arm: 0.5, dur: 15, shape: 'crystal', ops: proxy(first, raw.mine.power, 'origin') }]);
  if (raw.guard) on('basic', 4, '凝出护盾', [{ op: 'buff', who: 'self', id: 'rune_guard_b', name: '护纹', dur: 4, shield: raw.guard * 0.5 }]);
  if (raw.haste) on('basic', 3, '加速', [{ op: 'buff', who: 'self', id: 'rune_haste_b', name: '疾纹', dur: raw.haste.dur, stats: { move: raw.haste.v * 0.5 } }]);
  if (raw.boons.length) on('basic', 6, '获得灵泽', [{ op: 'buff', who: 'self', id: 'rune_boon_b', name: '灵泽', dur: Math.max(...raw.boons.map(b => b.dur)), status: clone(raw.boons) }]);
  for (const p of raw.procs) { const q: Proc = { ...clone(p), chance: (p.chance ?? 1) * 0.5, icd: Math.max(0.2, p.icd ?? 0.4) }; if (q.on === 'cast') q.on = 'basic'; (q.on === 'hurt' || q.on === 'dash' ? passive : procs).push(q); }
  round(procs); round(passive);
  return { basic: { type: def.type, element, combo, atk, procs }, passive };
}

// ───────── 总入口 ─────────
/** 变身由谁领头：兵、甲、遁、器依次找 */
const LEAD: ActiveSlot[] = ['weapon', 'armor', 'wing', 'relic'];
/** 变身期间普攻的加成。普攻上的修饰一律减半，这里先翻倍，折完正好是 MORPH 里写的数 */
const SURGE: SkillMod[] = [{ k: 'power', mul: MORPH.power * 2 - 1 }, { k: 'area', mul: MORPH.reach * 2 - 1 }];
/** 有益数值按个体品质小幅浮动；代价不放大 */
const personal = (inst: BeastInst, sp: SpeciesDef) => 1 + (sp.rarity - 1) * 0.02 + inst.bond / 100 * 0.1 + (inst.shiny ? 0.05 : 0);
const addForm = (into: StatMods, m: StatMods, k: number) => { for (const f in m) { const s = f as StatKey, v = m[s]!, good = s === 'dmgTaken' ? v < 0 : v > 0; into[s] = (into[s] ?? 0) + v * (good ? k : 1); } };
/** 灵阵与身上装备带来的每一笔面板属性。compileLoadout 用它求和，角色界面的来源拆分用它逐条列出，两处不会各算各的 */
export interface Gain { kind: 'beast' | 'form' | 'trait' | 'reso' | 'wear'; name: string; slot?: LoadoutSlot; inst?: BeastInst; /** 装备的物品 id */ item?: string; /** 计入几成：主位 1，纹位/坐骑/随行的基础面板 0.25、特性 0.5 */ share: number; flat?: { hp: number; atk: number; def: number; spi: number }; stats?: StatMods }
function gains(team: Placed[], res: { def: ResonanceDef }[], wear?: Wear): Gain[] {
  const out: Gain[] = [];
  for (const { slot, inst, sp } of team) {
    const main = (ACTIVE_SLOTS as LoadoutSlot[]).includes(slot), b = beastStats(inst, sp), k = main ? 1 : 0.25, half = main ? 1 : 0.5;
    out.push({ kind: 'beast', name: inst.nick || sp.name, slot, inst, share: k, flat: { hp: b.hp * k, atk: b.atk * k, def: b.def * k, spi: b.spi * k } });
    if (main) { const f = sp.forms[slot as ActiveSlot], m: StatMods = {}; addForm(m, f.stats, personal(inst, sp)); out.push({ kind: 'form', name: slot === 'weapon' && wear ? bladeName(sp.id, armOf(wear)) : f.name, slot, inst, share: 1, stats: m }); }
    for (const id of inst.mut ? [...inst.traits, inst.mut] : inst.traits) { const t = getTrait(id); if (t?.stats) out.push({ kind: 'trait', name: t.name, slot, inst, share: half, stats: addMods({}, t.stats, half) }); }
  }
  for (const { def: r } of res) if (r.stats) out.push({ kind: 'reso', name: r.name, share: 1, stats: r.stats });
  return out;
}
export const loadoutGains = (beasts: readonly BeastInst[], loadout: Loadout, wear?: Wear): Gain[] => { const team = placed(beasts, loadout); return [...wearGains(wear), ...gains(team, matchResonances(team.map(p => p.sp)), wear)]; };
export function compileLoadout(beasts: BeastInst[], loadout: Loadout, o: CompileOpts): CompiledLoadout {
  const team = placed(beasts, loadout), at = new Map(team.map(p => [p.slot, p])), base = o.wear ? bodyOf(o.playerLv, o.wear) : playerBase(o.playerLv);
  const stats: StatMods = {}, procs: Proc[] = [], flat = { hp: 0, atk: 0, def: 0, spi: 0 }, skills: CompiledLoadout['skills'] = {}, panel = new Map(team.map(p => [p.slot, beastStats(p.inst, p.sp)]));
  for (const { slot, sp } of team) { const f = sp.forms[slot as ActiveSlot] as SpeciesDef['forms'][ActiveSlot] | undefined; if (f?.passive?.procs) procs.push(...clone(f.passive.procs)); }
  // 共鸣
  const res = matchResonances(team.map(p => p.sp)), resonant = (slot?: ActiveSlot): Source[] => res.flatMap(({ def: r }) => { const mods = [...(r.mods ?? []), ...(slot ? r.slotMods?.[slot] ?? [] : [])]; return mods.length ? [{ from: `共鸣·${r.name}`, mods }] : []; });
  for (const { def: r } of res) if (r.procs) procs.push(...clone(r.procs));
  // 面板：主位 100%，纹位/坐骑/随行 25%；形态、特性与共鸣的百分比另加
  for (const g of [...wearGains(o.wear), ...gains(team, res)]) { if (g.flat) { flat.hp += g.flat.hp; flat.atk += g.flat.atk; flat.def += g.flat.def; flat.spi += g.flat.spi; } addMods(stats, g.stats); }
  // 变身：领头的是兵位灵兽，兵位空着按甲、遁、器找；各位只用自己那份 ult.mods
  const thrift: SkillMod[] = [{ k: 'cost', mul: MORPH.cost }], mains = LEAD.filter(s => at.has(s)), can = mains.length >= MORPH.beasts, up = !!o.ult && can, ascend = (slot: ActiveSlot): Source[] => up ? [{ from: '变身', mods: [...at.get(slot)?.sp.ult.mods ?? [], ...thrift] }] : [];
  const runes = new Map(RUNE_SLOTS.map(r => { const p = at.get(r); return [r, p ? runeSources(p.inst) : []]; }));
  // 四主位
  for (const slot of ACTIVE_SLOTS) {
    const p = at.get(slot); if (!p) continue; const b = panel.get(slot)!;
    const guests = o.guests?.[slot]?.slice(0, ATTACH.host).flatMap(r => {
      const sp = typeof r === 'string' ? r : r.sp, d = ATTACH_BEASTS[sp];
      return d?.mods ? [{ from: '附身·' + mustSpecies(sp).name, mods: d.mods, power: ATTACH_POWER[sp]?.[slot] ?? 1 }] : [];
    });
    const sk = skills[slot] = build(p.sp.forms[slot].skill, [...skillSources(p.inst, p.sp, slot), ...adjacentRunes(slot).flatMap(r => runes.get(r)!), ...resonant(slot), ...ascend(slot), ...guests ?? []], { key: slot, atk: base.atk + b.atk, spi: base.spi + b.spi, species: p.sp.id });
    if (guests?.length) {
      if (slot === 'weapon') sk.baseSpi = sk.spi;
      for (const { power } of guests) {
        const [atk, spi] = typeof power === 'number' ? [power, power] : power;
        sk.atk *= atk; sk.spi *= spi;
      }
      // 原招已有风廊或冰道，默认锻造只叠数值。把合并后的痕迹换成来客的元素。
      const mods = guests.flatMap(d => d.mods), trail = mods.find(m => m.k === 'trail'), bolt = mods.some(m => m.k === 'chain');
      const mark = (ops: SkillOp[]) => walk(ops, op => {
        if (trail && op.trail) op.trail.payload.element = trail.element;
        if (bolt && op.op === 'chain') op.shape = 'spark';
      });
      if (trail || bolt) { mark(sk.ops); for (const p of sk.procs) mark(p.ops); }
    }
  }
  // 普攻
  const w = at.get('weapon'), sign: Source[] = w?.sp.signature === 'weapon' ? [{ from: '本命', mods: [{ k: 'power', mul: SIGNATURE_MUL }] }] : [];
  const { basic, passive } = compileBasic(w, [...sign, ...(w ? innate(w.inst) : []), ...adjacentRunes('weapon').flatMap(r => runes.get(r)!), ...(up ? [{ from: '变身', mods: [...w?.sp.ult.mods ?? [], ...SURGE] }] : [])], base.atk + (panel.get('weapon')?.atk ?? 0), o.wear);
  procs.push(...passive);
  // 合体技：攻击取参与灵兽均值的 1.2 倍
  const out: CompiledLoadout = { basic, skills, resonances: res.map(({ def: r, tier }) => ({ id: r.id, name: r.name, desc: r.desc, ...(tier && { tier }) })), stats, procs, flat };
  const combos = res.filter(r => r.def.combo).sort((x, y) => comboRank(y.def) - comboRank(x.def)), pick = combos.find(r => r.def.id === o.combo || r.def.combo!.id === o.combo) ?? combos[0];
  if (pick) {
    const who = team.filter(p => pick.def.need.species!.includes(p.sp.id)), avg = (k: 'atk' | 'spi') => who.reduce((s, p) => s + panel.get(p.slot)![k], 0) / Math.max(1, who.length) * 1.2;
    out.combo = build(pick.def.combo!, [{ from: `羁绊·${pick.def.name}`, mods: [], text: `${who.map(p => p.inst.nick ?? p.sp.name).join('与')}合力施展` }, ...resonant(), ...(up ? [{ from: '变身', mods: thrift }] : [])], { key: 'combo', atk: base.atk + avg('atk'), spi: base.spi + avg('spi'), species: who[0]?.sp.id });
  }
  if (can) {
    const { sp } = at.get(mains[0])!, b = panel.get(mains[0])!, sum: StatMods = {}; for (const s of mains) addMods(sum, at.get(s)!.sp.ult.stats, MORPH.share); round(sum);
    out.ult = { lead: sp.id, slot: mains[0], name: sp.ult.name, desc: sp.ult.desc, start: sp.ult.start, atk: base.atk + b.atk, spi: base.spi + b.spi, dur: MORPH.sec, stats: sum };
  }
  round(out.stats); round(out.flat); round(out.procs);
  return out;
}
