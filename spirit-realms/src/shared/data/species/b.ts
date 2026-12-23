/** 灵兽数据组 B：霜穹界 + 沧溟界 + 食梦貘（秘境·幻海蜃楼） */
import type { Element, Proc, SkillMod, SkillOp, SpeciesDef } from '../../types';
import { B1 } from './b1';
import { B2 } from './b2';
import { B3 } from './b3';
import { B4 } from './b4';

/**
 * 触发器里未写 element 的 op 会沿用触发那一刻的武器元素。这里统一补成灵兽自身的元素：
 * 霜翎、冰刺无论配什么武器都是冰，也因此能与异元素武器稳定引发反应。
 */
type Nested = Partial<Record<'ops' | 'onHit' | 'onEnd' | 'onTick' | 'release', SkillOp[]>>;
const subs = (o: SkillOp) => { const n = o as Nested; return [n.ops, n.onHit, n.onEnd, n.onTick, n.release].filter(l => l !== undefined); };
const paint = (ops: SkillOp[], el: Element): void => { for (const o of ops) { o.element ??= el; for (const l of subs(o)) paint(l, o.element); } };
const stamp = (procs: Proc[] | undefined, el: Element) => { for (const p of procs ?? []) paint(p.ops, el); };
const stampBuffs = (ops: SkillOp[], el: Element): void => { for (const o of ops) { const e = o.element ?? el; if (o.op === 'buff') stamp(o.procs, e); for (const l of subs(o)) stampBuffs(l, e); } };
const stampMods = (mods: SkillMod[], el: Element) => { for (const m of mods) if (m.k === 'proc') stamp([m.proc], el); };
const own = (sp: SpeciesDef): SpeciesDef => {
  for (const f of Object.values(sp.forms)) { stamp(f.passive?.procs, sp.element); stampBuffs(f.skill.ops, f.skill.element); for (const a of f.awaken) stampMods(a.mods, f.skill.element); }
  stampMods(sp.rune.mods, sp.element); return sp;
};

export const SPECIES_B: SpeciesDef[] = [...B1, ...B2, ...B3, ...B4].map(own);
