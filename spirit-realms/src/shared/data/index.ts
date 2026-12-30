/** 内容数据注册表。各内容文件只导出数组，这里统一建立索引。 */
import type { BuildingDef, ContainerDef, CropDef, ItemDef, NodeDef, NpcDef, QuestDef, RealmDef, RealmId, RecipeDef, ReactionDef, RealmMutator, ResonanceDef, SpeciesDef, TechDef, TraitDef, WorldDef, WorldId } from '../types';
import { SPECIES_A } from './species/a';
import { SPECIES_B } from './species/b';
import { SPECIES_C } from './species/c';
import { SPECIES_D } from './species/d';
import { ITEMS } from './items';
import { RECIPES } from './recipes';
import { BUILDINGS } from './buildings';
import { CROPS } from './crops';
import { TECHS } from './tech';
import { QUESTS, NPCS } from './quests';
import { WORLDS, REALMS, CONTAINERS, MUTATORS } from './worlds';
import { NODES } from './nodes';
import { TRAITS } from './traits';
import { REACTIONS } from './reactions';
import { RESONANCES } from './resonances';

const index = <T extends { id: string }>(a: readonly T[]) => new Map(a.map(x => [x.id, x]));
export const SPECIES: SpeciesDef[] = [...SPECIES_A, ...SPECIES_B, ...SPECIES_C, ...SPECIES_D].sort((a, b) => a.no - b.no);
export { ITEMS, RECIPES, BUILDINGS, CROPS, TECHS, QUESTS, NPCS, WORLDS, REALMS, CONTAINERS, MUTATORS, NODES, TRAITS, REACTIONS, RESONANCES };
const M = {
  species: index(SPECIES), item: index(ITEMS), recipe: index(RECIPES), building: index(BUILDINGS), crop: index(CROPS), tech: index(TECHS), quest: index(QUESTS), npc: index(NPCS),
  world: index<WorldDef>([...WORLDS, ...REALMS]), container: index(CONTAINERS), mutator: index(MUTATORS), node: index(NODES), trait: index(TRAITS), reaction: index(REACTIONS), resonance: index(RESONANCES),
};
/** 必定存在的查询用 mustXxx，会抛错；可空查询用 getXxx */
export const getSpecies = (id: string | undefined): SpeciesDef | undefined => id === undefined ? undefined : M.species.get(id);
export const mustSpecies = (id: string): SpeciesDef => { const d = M.species.get(id); if (!d) throw new Error('未知灵兽 ' + id); return d; };
const seals = new Map<string, ItemDef>();
export const getItem = (id: string): ItemDef | undefined => {
  const d = M.item.get(id); if (d) return d;
  if (id.startsWith('seal:')) { // 灵纹刻印：seal:<speciesId>
    let s = seals.get(id); if (s) return s; const sp = M.species.get(id.slice(5)); if (!sp) return undefined;
    s = { id, name: `灵纹刻印·${sp.rune.name}`, desc: `为一只灵兽刻入第二灵纹「${sp.rune.name}」：${sp.rune.desc}`, cat: 'seal', rarity: Math.min(5, sp.rarity + 1) as ItemDef['rarity'], stack: 10, value: 120 * sp.rarity, icon: { shape: 'seal', c1: sp.body.colors.main, c2: sp.body.colors.glow }, seal: { species: sp.id }, use: 'seal' };
    seals.set(id, s); return s;
  }
  return undefined;
};
export const mustItem = (id: string): ItemDef => { const d = getItem(id); if (!d) throw new Error('未知物品 ' + id); return d; };
export const getRecipe = (id: string): RecipeDef | undefined => M.recipe.get(id);
export const getBuilding = (id: string): BuildingDef | undefined => M.building.get(id);
export const getCrop = (id: string): CropDef | undefined => M.crop.get(id);
export const getTech = (id: string): TechDef | undefined => M.tech.get(id);
export const getQuest = (id: string): QuestDef | undefined => M.quest.get(id);
export const getNpc = (id: string): NpcDef | undefined => M.npc.get(id);
export const getWorld = (id: string): WorldDef | undefined => M.world.get(id);
export const mustWorld = (id: string): WorldDef => { const d = M.world.get(id); if (!d) throw new Error('未知世界 ' + id); return d; };
export const getRealm = (id: string): RealmDef | undefined => { const d = M.world.get(id); return d && (d as RealmDef).realm ? d as RealmDef : undefined; };
export const getContainer = (id: string): ContainerDef | undefined => M.container.get(id);
export const getMutator = (id: string): RealmMutator | undefined => M.mutator.get(id);
export const getNode = (id: string): NodeDef | undefined => M.node.get(id);
const yields = new Map<string, string[]>();
/** 某界里采得到某物的资源点 id：必掉的优先，没有才算碰运气的；不含元素机关。采集指引与 seek 共用 */
export const nodesOf = (w: WorldDef, item: string): string[] => {
  const k = w.id + ':' + item; let l = yields.get(k); if (l) return l; const of = (c: number) => w.nodes.map(n => n.id).filter(id => { const d = M.node.get(id); return !!d && d.kind !== 'lock' && d.drops.some(o => o.item === item && o.chance >= c); });
  l = of(0.9); if (!l.length) l = of(0.1); if (yields.size > 4000) yields.clear(); yields.set(k, l); return l;
};
export const getTrait = (id: string): TraitDef | undefined => M.trait.get(id);
export const getReaction = (id: string): ReactionDef | undefined => M.reaction.get(id);
export const getResonance = (id: string): ResonanceDef | undefined => M.resonance.get(id);
export const isRealm = (id: WorldId | RealmId | string) => id === 'tomb' || id === 'mirage' || id === 'maw';

/** 仅测试用：注入/覆盖定义 */
export const injectDefs = (kind: keyof typeof M, defs: { id: string }[]) => { for (const d of defs) (M[kind] as Map<string, unknown>).set(d.id, d); };
