/** 灵兽数据书写小工具 */
import type { ActiveSlot, Element, FormDef, Payload, Proc, SkillDef, SkillMod, SkillOp, SpeciesDef, StatusApply, StatusId } from '../../types';
export const hit = (power: number, o: Omit<Payload, 'power'> = {}): Payload => ({ power, ...o });
export const st = (id: StatusId, dur: number, stack?: number, chance?: number, power?: number): StatusApply => ({ id, dur, stack, chance, power });
export const aw = (desc: string, ...mods: SkillMod[]) => ({ desc, mods });
/** 形态：自动补 skill.id */
export const form = (sp: string, slot: ActiveSlot, f: Omit<FormDef, 'skill'> & { skill: Omit<SkillDef, 'id'> }): FormDef => ({ ...f, skill: { id: `${sp}.${slot}`, ...f.skill } });

/**
 * 被动与增益附带的触发效果，施放时默认沿用「玩家兵位」的元素。
 * 这里把它们定为灵兽自身（或该幻技）的元素：烬尾狸的炭火永远是火，不会因为手里握着木剑就变成木。
 * 已写明元素的不改；灵纹触发不在此列，它本就该随所附幻技变化。
 */
const SUBS = ['ops', 'onHit', 'onEnd', 'onTick', 'release'] as const;
const mapSubs = (o: SkillOp, f: (l: SkillOp[]) => SkillOp[]): SkillOp => { const n = { ...o } as SkillOp & Partial<Record<(typeof SUBS)[number], SkillOp[]>>; for (const k of SUBS) if (n[k]) n[k] = f(n[k]!); return n; };
const dye = (l: SkillOp[], el: Element): SkillOp[] => l.map(o => { const e = o.element ?? el; return mapSubs({ ...o, element: e }, x => dye(x, e)); });
const bindProcs = (l: Proc[] | undefined, el: Element): Proc[] | undefined => l?.map(p => ({ ...p, ops: dye(p.ops, el) }));
const bindOps = (l: SkillOp[], el: Element): SkillOp[] => l.map(o => {
  const e = o.element ?? el; return o.op === 'buff' ? (o.procs ? { ...o, procs: bindProcs(o.procs, e) } : o) : mapSubs(o, x => bindOps(x, e));
});
export const bindSpecies = (s: SpeciesDef): SpeciesDef => {
  const forms = { ...s.forms };
  for (const k of ['weapon', 'armor', 'wing', 'relic'] as const) {
    const f = forms[k]; forms[k] = { ...f, passive: f.passive && { ...f.passive, procs: bindProcs(f.passive.procs, s.element) }, skill: { ...f.skill, ops: bindOps(f.skill.ops, f.skill.element) } };
  }
  return { ...s, forms, ult: { ...s.ult, start: bindOps(s.ult.start, s.element) } };
};
