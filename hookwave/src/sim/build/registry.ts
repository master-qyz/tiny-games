// 内容注册表：把各派、共鸣、曲、鱼魄、装备、饵拢到一处，其他模块只从这里取。
import type { ActiveSkill, Passive } from '../fight/api';
import type { BuildRegistry, SchoolDef, SkillNode } from './api';
import type { SchoolId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import { SCHOOL_PACKS } from '../../data/schools';
import { BONDS } from '../../data/bonds';
import { SONGS } from '../../data/songs';
import { GEAR } from '../../data/gear';
import { BAITS } from '../../data/baits';
import { SOULS } from '../../data/souls';
import { SKILL_BOOK } from '../fight/skills';

const packs = SCHOOLS.map((s) => SCHOOL_PACKS[s]);
const actives: ActiveSkill[] = packs.flatMap((p) => [...p.actives, p.ult]);
/** passives 含八心法与入门（tags 有 heart / core），actives 含八绝技（ult 为真） */
const passives: Passive[] = packs.flatMap((p) => [p.core, ...p.passives, p.heart]);
export const registry: BuildRegistry = {
  bonds: new Map(BONDS.map((b) => [b.id, b])), songs: new Map(SONGS.map((s) => [s.id, s])),
  actives: new Map(actives.map((a) => [a.id, a])), passives: new Map(passives.map((p) => [p.id, p])),
  souls: new Map(Object.entries(SOULS)), gear: new Map(GEAR.map((g) => [g.id, g])), baits: new Map(BAITS.map((b) => [b.id, b])),
  schools: new Map<SchoolId, SchoolDef>(packs.map((p) => [p.def.id, p.def])),
};
export const NODES: Map<string, SkillNode> = new Map(packs.flatMap((p) => p.def.nodes.map((n) => [n.id, n])));
// ctx.cast 引出未装备的技能时，搏鱼模拟从这本册子里找
for (const a of actives) SKILL_BOOK.set(a.id, a);
