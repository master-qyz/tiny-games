/** 资源点与元素机关。模型名(model)与配色说明见 docs/WORLDGEN.md。hp 以「徒手一击=1」为单位；tier 为建议工具阶位。 */
import type { Element, NodeDef, WorldFx } from '../types';

type Drop = NodeDef['drops'][number];
type Need = keyof WorldFx;
/** 掉落简写："wood 3-5 fiber 1-2:0.5" —— 物品 数量[:概率] */
const drops = (s: string): Drop[] => { const t = s.split(' '), o: Drop[] = []; for (let i = 0; i < t.length; i += 2) { const [n, c] = t[i + 1].split(':'), [a, b] = n.split('-').map(Number); o.push({ item: t[i], n: [a, b ?? a], chance: c ? +c : 1 }); } return o; };
const N = (id: string, name: string, kind: NodeDef['kind'], hp: number, tier: number, need: Need[], d: string, respawn: number, size: [number, number], model: string, c1: string, c2: string, bonus?: Element): NodeDef =>
  ({ id, name, kind, hp, tier, need, drops: drops(d), respawn, radius: size[0], height: size[1], bonus, model, c1, c2 });
const CHOP: Need[] = ['chop'], MINE: Need[] = ['mine'], REAP: Need[] = ['reap'], CUT: Need[] = ['reap', 'chop'], FISH: Need[] = ['reap', 'charge'];

const RESOURCES: NodeDef[] = [
  // ── 通用（多界出现） ──
  N('ore_copper', '赤铜矿脉', 'ore', 10, 1, MINE, 'copperore 2-4 stone 1-2:0.6', 420, [0.9, 1.3], 'ore_vein', '#8a7a6c', '#e08a4a', 'thunder'),
  N('ore_iron', '精铁矿脉', 'ore', 14, 1, MINE, 'ironore 2-4 stone 1-2:0.6', 480, [1, 1.4], 'ore_vein', '#6c7078', '#c9d3de', 'thunder'),
  N('ore_coal', '黑炭矿脉', 'ore', 9, 1, MINE, 'coal 3-5 stone 1-1:0.5', 420, [0.9, 1.1], 'ore_vein', '#5a5a5e', '#1d1d22', 'fire'),
  N('crystal_spirit', '灵晶簇', 'crystal', 10, 1, MINE, 'crystal 1-3', 540, [0.7, 1.6], 'crystal_cluster', '#8fe0d6', '#e8fffb', 'light'),
  N('herb_spirit', '灵草', 'herb', 1.5, 0, REAP, 'herb 1-2 dewdrop 1-1:0.15', 300, [0.4, 0.5], 'herb_glow', '#5fbf6a', '#d8ffb0', 'water'),
  N('fish_silver', '银鳞鱼群', 'fish', 3, 0, FISH, 'fish 1-3 pearl 1-1:0.03 kelp 1-1:0.2', 300, [1.6, 0.3], 'fish_school', '#cfe6f2', '#7fb4d6', 'thunder'),
  // ── 青岚界 ──
  N('tree_green', '青灵树', 'tree', 9, 0, CHOP, 'wood 3-5 greenwood 1-1:0.35 seed_tea 1-1:0.05', 420, [0.55, 6.5], 'tree_broad', '#6b4a2f', '#6fbf52', 'wind'),
  N('tree_ancient', '苍梧古木', 'tree', 22, 1, CHOP, 'wood 5-8 greenwood 2-4 honey 1-1:0.3', 900, [1, 10], 'tree_ancient', '#5a4634', '#3f9a5a', 'wind'),
  N('grass_tuft', '灵草丛', 'bush', 1, 0, CUT, 'fiber 2-3 seed_rice 1-2:0.14 seed_wheat 1-2:0.14 seed_radish 1-2:0.12 seed_cabbage 1-1:0.1 seed_pumpkin 1-1:0.07 seed_cotton 1-1:0.08 seed_tea 1-1:0.05', 240, [0, 0.8], 'grass_tuft', '#7cc45a', '#d4ec8a', 'wind'),
  N('bush_berry', '灵莓丛', 'bush', 2, 0, CUT, 'berry 2-4 fiber 1-1:0.4 seed_berry 1-1:0.25', 300, [0.7, 1.2], 'bush_berry', '#4f9a4a', '#e8486a', 'wood'),
  N('rock_wind', '岚石堆', 'rock', 7, 0, MINE, 'stone 3-5 windstone 1-1:0.4', 360, [0.9, 1.2], 'rock_pile', '#9aa79c', '#c9e2d0', 'ice'),
  N('mound_clay', '黏土丘', 'rock', 5, 0, ['mine', 'till'], 'clay 2-4', 360, [0.8, 0.7], 'mound', '#b9825a', '#d8a880', 'water'),
  N('mushroom_patch', '香菇丛', 'herb', 1.5, 0, REAP, 'mushroom 1-3', 300, [0.4, 0.5], 'mushroom_patch', '#c98a5a', '#f2dfc2', 'shadow'),
  N('hive_wild', '野灵蜂巢', 'bush', 3, 0, ['reap', 'heat'], 'honey 1-2 silk 1-1:0.2', 600, [0.5, 1.8], 'hive', '#d8a040', '#ffe08a', 'fire'),
  // ── 熔砂界 ──
  N('tree_char', '焦炎木', 'tree', 12, 1, CHOP, 'wood 3-5 coal 1-3:0.7 seed_chili 1-1:0.06', 480, [0.5, 5], 'tree_dead', '#3d2a26', '#ff7a3a', 'wind'),
  N('rock_obsidian', '黑曜石柱', 'rock', 16, 2, MINE, 'obsidian 2-3 stone 1-2:0.6', 480, [0.9, 2.2], 'rock_spike', '#2a2430', '#8a5cc0', 'ice'),
  N('ore_ember', '炎铜矿脉', 'ore', 18, 2, MINE, 'emberore 2-4 stone 1-1:0.5', 540, [1, 1.4], 'ore_vein', '#5a3a34', '#ff6a2a', 'fire'),
  N('mound_sulfur', '硫磺丘', 'rock', 9, 1, MINE, 'sulfur 2-4', 420, [0.9, 0.9], 'mound', '#a88a3a', '#f4e04a', 'fire'),
  N('mound_glass', '琉璃砂丘', 'rock', 7, 1, ['mine', 'till'], 'glasssand 2-4 clay 1-2:0.3', 420, [1, 0.8], 'mound', '#e8c890', '#fff2cc', 'light'),
  N('cactus_flame', '炎掌', 'bush', 4, 1, CUT, 'cactusfruit 1-3 fiber 1-2:0.6 seed_chili 1-1:0.2', 360, [0.5, 2], 'cactus', '#5f9a5a', '#ff5a6a', 'water'),
  N('vent_magma', '熔核喷口', 'crystal', 24, 2, ['mine', 'chill'], 'magmacore 1-1 sulfur 1-2:0.5 obsidian 1-1:0.5', 900, [1.1, 1.4], 'vent', '#3a2422', '#ff9a2a', 'ice'),
  // ── 霜穹界 ──
  N('tree_frostpine', '寒松', 'tree', 16, 1, CHOP, 'frostpine 2-4 wood 1-3 seed_ginseng 1-1:0.05', 480, [0.55, 7.5], 'tree_pine', '#5a4a42', '#cfe8f0', 'fire'),
  N('ore_frost', '霜银矿脉', 'ore', 22, 2, MINE, 'frostore 2-4 stone 1-1:0.5', 540, [1, 1.4], 'ore_vein', '#7a8fa6', '#d8f4ff', 'fire'),
  N('crystal_ice', '冰心簇', 'crystal', 18, 2, ['mine', 'heat'], 'iceheart 1-2 crystal 1-1:0.5', 660, [0.8, 1.9], 'crystal_cluster', '#7fd0ff', '#ffffff', 'fire'),
  N('herb_snowlotus', '雪莲', 'herb', 2, 1, REAP, 'snowlotus 1-2 seed_lotus 1-1:0.12', 540, [0.4, 0.5], 'flower_lotus', '#f4fbff', '#9fd8ff', 'light'),
  N('rock_glacier', '冰川漂石', 'rock', 14, 1, MINE, 'stone 3-5 iceheart 1-1:0.06', 420, [1.1, 1.5], 'rock_pile', '#a8bccb', '#eef8ff', 'fire'),
  N('bush_frost', '霜果丛', 'bush', 3, 1, CUT, 'berry 2-3 fiber 1-2 seed_cabbage 1-1:0.15 seed_ginseng 1-1:0.08', 360, [0.7, 1.1], 'bush_berry', '#7fa8a0', '#8ad8ff', 'wood'),
  N('fish_ice', '冰湖鱼群', 'fish', 5, 1, FISH, 'fish 2-3 bigfish 1-1:0.2 pearl 1-1:0.08', 360, [1.6, 0.3], 'fish_school', '#e8f8ff', '#8ac8f0', 'thunder'),
  // ── 沧溟界 ──
  N('tree_palm', '椰灵树', 'tree', 16, 1, CHOP, 'wood 3-5 fiber 2-3:0.7 seed_starfruit 1-1:0.03', 480, [0.45, 7], 'tree_palm', '#a8825a', '#5fc080', 'wind'),
  N('coral_reef', '珊瑚礁', 'rock', 16, 1, MINE, 'coral 2-4 shell 1-1:0.3', 480, [1, 1.6], 'coral', '#ff8a9a', '#ffd0a0', 'water'),
  N('clam_pearl', '沧珠蚌', 'crystal', 18, 2, ['mine', 'reap', 'light'], 'pearl 1-2 shell 1-2:0.6', 720, [0.8, 0.8], 'clam', '#8fb0d0', '#fff0fa', 'light'),
  N('kelp_bed', '灵藻丛', 'herb', 2.5, 0, REAP, 'kelp 2-4 fiber 1-1:0.4', 300, [0.6, 1.6], 'kelp', '#3f8a5a', '#a8e08a', 'water'),
  N('fish_big', '沧溟鱼群', 'fish', 8, 1, FISH, 'bigfish 1-3 fish 1-2:0.5 ink 1-1:0.15 pearl 1-1:0.05', 420, [2.2, 0.3], 'fish_school', '#4a90d8', '#ffe08a', 'thunder'),
  N('rock_sea', '海蚀岩', 'rock', 14, 1, MINE, 'stone 3-5 glasssand 1-2:0.4', 420, [1.1, 1.6], 'rock_pile', '#7a8a94', '#c0d8d8', 'ice'),
  // ── 天浮界 ──
  N('tree_cloud', '云絮树', 'tree', 18, 1, CHOP, 'wood 3-5 cloudsilk 1-2:0.7', 480, [0.5, 6], 'tree_cloud', '#d8c8b8', '#ffffff', 'wind'),
  N('ore_sky', '天浮金矿脉', 'ore', 26, 2, MINE, 'skyore 2-4 stone 1-1:0.4', 540, [1, 1.4], 'ore_vein', '#8a94b8', '#ffe28a', 'wind'),
  N('crystal_thunder', '雷纹玉簇', 'crystal', 24, 2, ['mine', 'charge'], 'thunderjade 1-2', 660, [0.8, 2.2], 'crystal_cluster', '#8a6ae0', '#f0e0ff', 'thunder'),
  N('bush_skyfruit', '浮空果藤', 'bush', 4, 1, CUT, 'skyfruit 1-3 seed_starfruit 1-1:0.15 cloudsilk 1-1:0.15', 420, [0.7, 1.8], 'bush_vinefruit', '#6ac8a0', '#ffd84a', 'wind'),
  N('meteor_star', '星砂坠石', 'crystal', 26, 2, MINE, 'stardust 2-4 crystal 1-1:0.3', 720, [1, 1.3], 'meteor', '#4a4a78', '#fff0a0', 'light'),
  N('rock_float', '浮岩', 'rock', 16, 1, MINE, 'stone 3-5 windstone 1-2:0.5', 420, [1, 1.4], 'rock_pile', '#a8a4b8', '#d8f0e8', 'wind'),
  // ── 幽冥界 ──
  N('tree_nether', '幽冥枯木', 'tree', 24, 1, CHOP, 'netherwood 2-4 wood 1-2:0.5', 540, [0.55, 6.5], 'tree_dead', '#2e2638', '#9a6ae0', 'light'),
  N('ore_nether', '冥铁矿脉', 'ore', 30, 2, MINE, 'netherore 2-4 stone 1-1:0.4', 600, [1, 1.4], 'ore_vein', '#3a3448', '#7a5aff', 'light'),
  N('crystal_soul', '魂晶簇', 'crystal', 26, 2, ['mine', 'light'], 'soulshard 1-3', 600, [0.7, 1.8], 'crystal_cluster', '#5ad8c8', '#d0fff0', 'light'),
  N('herb_darklotus', '幽昙', 'herb', 3, 1, REAP, 'darklotus 1-2 seed_moonflower 1-1:0.2', 540, [0.4, 0.6], 'flower_lotus', '#4a2a78', '#e08aff', 'shadow'),
  N('mushroom_ghost', '磷火菇', 'herb', 2.5, 0, REAP, 'mushroom 2-4 herb 1-1:0.5 seed_moonflower 1-1:0.06', 360, [0.5, 0.9], 'mushroom_patch', '#3a5a78', '#7affe0', 'shadow'),
  N('bone_pile', '枯骨堆', 'rock', 12, 0, ['mine', 'reap'], 'bone 2-4 soulshard 1-1:0.2 fang 1-1:0.15', 420, [0.9, 0.9], 'bone_pile', '#d8d0bc', '#8a7a6a', 'shadow'),
  N('fish_ghost', '冥河盲鱼', 'fish', 9, 1, FISH, 'fish 2-4 ink 1-2:0.35 soulshard 1-1:0.1', 420, [1.8, 0.3], 'fish_school', '#b0a0e0', '#6affd8', 'thunder'),
  // ── 机巧界 ──
  N('ore_mithril', '秘银矿脉', 'ore', 36, 3, MINE, 'mithrilore 2-4 ironore 1-1:0.4', 600, [1, 1.4], 'ore_vein', '#6a7078', '#a8fff0', 'thunder'),
  N('scrap_gear', '齿轮残堆', 'rock', 20, 2, MINE, 'gearpart 2-4 ironore 1-2:0.4 copperore 1-2:0.4', 480, [1.1, 1.3], 'scrap_pile', '#a8804a', '#d8c08a', 'thunder'),
  N('board_circuit', '灵路残碑', 'crystal', 26, 2, ['mine', 'charge'], 'circuit 1-2 crystal 1-1:0.3', 660, [0.7, 2], 'circuit_stele', '#3a4a52', '#5affc8', 'thunder'),
  N('spring_oil', '灵油泉', 'herb', 6, 1, ['reap', 'heat', 'gust'], 'oil 2-3', 480, [0.9, 0.4], 'oil_spring', '#2a2430', '#c88aff', 'fire'),
  N('cell_relic', '蓄灵残匣', 'crystal', 32, 3, ['charge', 'mine'], 'powercell 1-1 circuit 1-1:0.3', 900, [0.7, 1.2], 'power_cell', '#4a5560', '#6ad8ff', 'thunder'),
  N('tree_copper', '铜枝灵木', 'tree', 28, 2, CHOP, 'wood 3-5 copperore 1-3 oil 1-1:0.15', 540, [0.5, 6], 'tree_metal', '#a8683a', '#6ac8a8', 'thunder'),
  // ── 太初界 ──
  N('crystal_chaos', '混沌石簇', 'crystal', 40, 3, MINE, 'chaosstone 1-3', 720, [0.9, 2.4], 'crystal_cluster', '#6a3ab8', '#ffd87a', 'shadow'),
  N('crystal_dragon', '龙脉晶柱', 'crystal', 48, 3, ['mine', 'charge'], 'dragonvein 1-2', 900, [0.9, 3.2], 'crystal_pillar', '#ffb43c', '#fff4c8', 'light'),
  N('tree_world', '界木幼株', 'tree', 44, 3, CHOP, 'greenwood 3-5 netherwood 1-3:0.5 frostpine 1-3:0.5 worldseed 1-1:0.18', 900, [0.7, 8], 'tree_world', '#e8dcc0', '#8affd0', 'wood'),
  N('herb_primal', '太初灵芝', 'herb', 5, 2, REAP, 'herb 3-5 dewdrop 2-3:0.6 snowlotus 1-1:0.3 darklotus 1-1:0.3 worldseed 1-1:0.04', 540, [0.5, 0.8], 'mushroom_patch', '#c85a4a', '#ffe08a', 'light'),
  N('ore_primal', '五色矿母', 'ore', 44, 3, MINE, 'mithrilore 1-3 skyore 1-2:0.5 netherore 1-2:0.5 frostore 1-2:0.5 emberore 1-2:0.5', 720, [1.2, 1.7], 'ore_vein', '#5a4a6a', '#ff8ad8', 'rock'),
  N('rock_chaos', '浮沉岩', 'rock', 24, 2, MINE, 'stone 4-6 obsidian 1-2:0.5 voiddust 1-1:0.1', 420, [1.1, 1.6], 'rock_pile', '#7a6a8a', '#e0c8ff', 'wind'),
  N('fish_star', '星河灵鱼', 'fish', 14, 2, FISH, 'bigfish 2-4 stardust 1-2:0.4 pearl 1-1:0.2', 480, [2, 0.3], 'fish_school', '#ffe8a0', '#a88aff', 'thunder'),
  // ── 秘境专属 ──
  N('sword_mound', '残剑冢', 'rock', 18, 1, MINE, 'swordfrag 1-3 ironore 1-2:0.4', 99999, [0.9, 1.4], 'sword_mound', '#6a6a72', '#c8d8e8', 'rock'),
  N('mirage_cluster', '蜃影珠簇', 'crystal', 18, 1, ['mine', 'light', 'reap'], 'miragepearl 1-2 pearl 1-1:0.3', 99999, [0.7, 1.4], 'crystal_cluster', '#a88ae8', '#ffe0fa', 'light'),
  N('fang_growth', '噬齿丛', 'bush', 16, 1, ['mine', 'chop', 'reap'], 'mawtooth 1-3 fang 1-1:0.5 venom 1-1:0.3', 99999, [0.8, 1.6], 'fang_growth', '#c8485a', '#ffe8c8', 'fire'),
  N('crystal_void', '虚尘晶', 'crystal', 24, 1, MINE, 'voiddust 1-3', 99999, [0.7, 1.8], 'crystal_cluster', '#3a2a5a', '#c08aff', 'shadow'),
];

/** 元素机关：任一 need 作用量累计达到 hp 即开启。奖励随世界档位提升 */
type LockType = 'ice' | 'mech' | 'vine' | 'bell' | 'altar' | 'tree' | 'boulder' | 'hidden' | 'brazier' | 'furnace' | 'stele' | 'conch';
export const LOCK_TYPES: Record<LockType, { name: string; need: Need[]; hp: number; size: [number, number]; c: [string, string]; bonus: Element }> = {
  ice: { name: '冰封宝箱', need: ['heat'], hp: 6, size: [0.9, 1.6], c: ['#8fd8ff', '#ffffff'], bonus: 'fire' },
  mech: { name: '沉睡机括', need: ['charge'], hp: 6, size: [0.9, 1.8], c: ['#8a7a5a', '#b98bff'], bonus: 'thunder' },
  vine: { name: '荆棘封印', need: ['heat', 'reap'], hp: 7, size: [1.1, 1.8], c: ['#4a7a3a', '#c05a7a'], bonus: 'fire' },
  bell: { name: '风铃塔', need: ['gust'], hp: 6, size: [0.8, 4.5], c: ['#c8a86a', '#5fe3b0'], bonus: 'wind' },
  altar: { name: '暗影祭坛', need: ['light'], hp: 6, size: [1.1, 1.4], c: ['#3a2a4a', '#ffe27a'], bonus: 'light' },
  tree: { name: '干涸神木', need: ['water', 'grow'], hp: 5, size: [1, 5], c: ['#8a7a6a', '#7ce0a0'], bonus: 'water' },
  boulder: { name: '巨石封门', need: ['mine'], hp: 30, size: [1.6, 3], c: ['#8a8278', '#e0a63c'], bonus: 'rock' },
  hidden: { name: '隐匿宝匣', need: ['reveal'], hp: 4, size: [0.7, 1], c: ['#5a4a8a', '#cfb0f0'], bonus: 'shadow' },
  brazier: { name: '熄灭的圣火盆', need: ['heat'], hp: 8, size: [0.8, 1.7], c: ['#7a5a3a', '#ff8a3a'], bonus: 'fire' },
  furnace: { name: '过热炉心', need: ['chill'], hp: 7, size: [1.1, 2.2], c: ['#5a4a42', '#ff5a2a'], bonus: 'ice' },
  stele: { name: '极光石碑', need: ['light', 'chill'], hp: 7, size: [0.8, 3], c: ['#6a8aa8', '#a8ffe0'], bonus: 'light' },
  conch: { name: '潮音巨螺', need: ['gust', 'water'], hp: 6, size: [1, 1.8], c: ['#f0c8a8', '#8ad8ff'], bonus: 'wind' },
};
const L = (world: string, tier: number, type: LockType, loot: string): NodeDef => { const t = LOCK_TYPES[type]; return { id: `lock_${type}_${world}`, name: t.name, kind: 'lock', hp: Math.round(t.hp * (1 + tier * 0.35) * 10) / 10, tier: Math.min(3, tier), need: t.need, drops: drops(loot), respawn: 5400, radius: t.size[0], height: t.size[1], bonus: t.bonus, model: 'lock_' + type, c1: t.c[0], c2: t.c[1] }; };
const LOCKS: NodeDef[] = [
  L('verdant', 0, 'vine', 'crystal 2-4 talisman1 2-3 potion_hp1 1-2 seed_pumpkin 1-2 realmkey 1-1:0.35'),
  L('verdant', 0, 'bell', 'windstone 3-5 feather 2-4 talisman1 1-3 seed_moonflower 1-1:0.5 realmkey 1-1:0.3'),
  L('verdant', 0, 'tree', 'dewdrop 3-5 greenwood 4-6 honey 1-2 seed_ginseng 1-1:0.6 fert1 2-3'),
  L('ember', 1, 'mech', 'emberbar 1-3 crystal 3-5 talisman2 1-2 gearpart 1-1:0.3 realmkey 1-1:0.4'),
  L('ember', 1, 'boulder', 'obsidian 4-6 magmacore 1-2 potion_hp1 1-3 realmkey 1-1:0.4'),
  L('ember', 1, 'brazier', 'magmacore 1-1 sulfur 3-5 talisman2 1-2 seed_chili 1-3 recallscroll 1-1:0.5'),
  L('frost', 2, 'ice', 'frostbar 2-3 iceheart 1-3 talisman2 1-3 potion_hp2 1-2 realmkey 1-1:0.45'),
  L('frost', 2, 'stele', 'crystal 4-6 snowlotus 2-3 talisman2 1-2 seed_lotus 1-2:0.7 potion_sp1 1-2'),
  L('tide', 3, 'conch', 'pearl 2-3 coral 3-5 talisman2 2-3 recallscroll 1-1:0.5 realmkey 1-1:0.45'),
  L('tide', 3, 'hidden', 'pearl 1-3 relic_bronze 1-1:0.5 talisman3 1-1 potion_hp2 1-2'),
  L('tide', 3, 'vine', 'kelp 4-6 bigfish 2-3 salve 1-1 fert2 1-3 seed_starfruit 1-1:0.5'),
  L('sky', 4, 'bell', 'cloudsilk 3-5 stardust 2-4 talisman3 1-2 seed_starfruit 1-2:0.6 realmkey 1-2:0.5'),
  L('sky', 4, 'mech', 'thunderjade 2-4 skybar 1-3 talisman3 1-2 powercell 1-1:0.2 potion_sp2 1-1'),
  L('shade', 5, 'altar', 'soulshard 4-6 netherbar 2-3 talisman3 1-2 realmkey 1-2:0.6 revive 1-1:0.4'),
  L('shade', 5, 'hidden', 'relic_jade 1-1:0.6 darklotus 2-4 talisman3 1-2 potion_hp3 1-1'),
  L('shade', 5, 'brazier', 'soulshard 3-5 netherwood 3-5 salve 1-2 seed_moonflower 1-3'),
  L('gear', 6, 'mech', 'circuit 2-4 powercell 1-2 mithrilbar 2-3 talisman3 1-3 realmkey 1-2:0.6'),
  L('gear', 6, 'furnace', 'mithrilbar 2-4 oil 3-5 mechcore 1-1:0.3 talisman4 1-1:0.5'),
  L('gear', 6, 'boulder', 'gearpart 5-8 mithrilore 4-6 relic_mask 1-1:0.4 revive 1-1:0.4'),
  L('primal', 7, 'altar', 'chaosstone 3-5 dragonvein 1-3 talisman4 1-2 realmkey 2-3:0.6'),
  L('primal', 7, 'tree', 'worldseed 1-1 dewdrop 5-8 herb 5-8 fert3 2-3 talisman4 1-1'),
  L('primal', 7, 'hidden', 'relic_crown 1-1:0.4 dragonvein 2-3 stardust 4-6 talisman4 1-2 revive 1-1'),
];
// 试玩院子的矿脉沿用本界物产，不加入野外分布。
const trial = (base: string, id: string, name: string): NodeDef => ({ ...RESOURCES.find(n => n.id === base)!, id, name });
export const NODES: NodeDef[] = [...RESOURCES, ...LOCKS, trial('ore_iron', 'ore_darkiron', '玄铁矿脉'), trial('rock_wind', 'rock_blue', '青石堆')];
