/**
 * 配方表。写法：[产出, 材料, 秒, 科技?, 配方id?]；产出 "id*n"，材料 "id 数量 id 数量"。
 * 配方 id 默认等于产物 id；同一产物的其他做法带后缀。所有站点时间为 speed=1 的单件耗时，手工瞬时完成。
 */
import type { RecipeDef, StationKind } from '../types';
import { WEAR_ROWS } from './wear';

type Row = [out: string, ins: string, time: number, tech?: string, id?: string];
const stacks = (s: string) => { const t = s.split(' '), o: { id: string; n: number }[] = []; for (let i = 0; i < t.length; i += 2) o.push({ id: t[i], n: +t[i + 1] }); return o; };
const at = (station: 'hand' | StationKind, cat: RecipeDef['cat'], rows: Row[]): RecipeDef[] =>
  rows.map(([o, ins, time, tech, rid]) => { const [id, n] = o.split('*'); return { id: rid ?? id, out: { id, n: n ? +n : 1 }, in: stacks(ins), station, time, cat, ...(tech ? { tech } : {}) }; });
/** 留种：作物 -> 种子 */
const seeds = (station: 'hand' | StationKind, tech: string, ...rows: [crop: string, n: number, from?: string][]) =>
  at(station, 'farm', rows.map(([c, n, from]): Row => [`seed_${c}*${n}`, `${from ?? c} 1`, 2, tech]));

export const RECIPES: RecipeDef[] = [
  // ───────── 手工 ─────────
  ...at('hand', 'basic', [
    ['rope', 'fiber 4', 1],
    ['plank', 'wood 2', 1],
    ['paper', 'fiber 4', 1],
  ]),
  ...at('hand', 'tool', [
    ['axe1', 'wood 3 stone 3 fiber 2', 2],
    ['pick1', 'wood 3 stone 4 fiber 2', 2],
    ['hoe1', 'wood 3 stone 2 fiber 2', 2],
    ['sickle1', 'wood 2 stone 2 fiber 2', 2],
    ['can1', 'clay 5', 2],
  ]),
  ...at('hand', 'talisman', [['talisman1', 'paper 1 herb 1', 2]]),
  ...at('hand', 'potion', [['bandage', 'herb 1 fiber 3', 1]]),
  ...at('hand', 'farm', [['feed_grass*2', 'fiber 6 herb 1', 1]]),
  ...seeds('hand', 'tech_farm', ['rice', 2], ['wheat', 2], ['radish', 2], ['cabbage', 2], ['pumpkin', 2], ['berry', 1], ['cotton', 1], ['tea', 1], ['chili', 1], ['mushroom', 1], ['herb', 1], ['lotus', 1], ['moonflower', 1], ['ginseng', 1], ['starfruit', 1]),

  // ───────── 工作台 ─────────
  ...at('workbench', 'basic', [
    ['plank*3', 'wood 4', 3, undefined, 'plank_bench'],
    ['rope*2', 'fiber 6', 2, undefined, 'rope_bench'],
    ['paper*3', 'fiber 8 wood 1', 4, undefined, 'paper_bench'],
  ]),
  ...at('workbench', 'material', [
    ['leather', 'hide 2 herb 1', 6],
    ['flour', 'wheat 1', 3],
    ['runestone', 'stone 6 crystal 1', 6],
  ]),
  ...at('workbench', 'talisman', [
    ['talisman1*4', 'paper 3 herb 2 feather 1', 6, undefined, 'talisman1_bench'],
    ['talisman2', 'paper 2 crystal 1 greenwood 1', 8, 'tech_talisman2'],
    ['talisman2*2', 'paper 3 spiritink 1 silk 1', 12, 'tech_talisman2', 'talisman2_ink'],
  ]),
  ...at('workbench', 'farm', [
    ['fert1*3', 'fiber 8 coal 2', 6, 'tech_farm'],
    ['feed_meat*2', 'meat 2', 4],
    ['feed_fish*2', 'fish 2', 4],
    ['feed_fruit*2', 'berry 4 fiber 2', 4],
    ['feed_mineral*2', 'stone 4 ironore 1 shell 1', 6],
    ['feed_mineral*2', 'stone 4 copperore 3', 6, undefined, 'feed_mineral_copper'],
    ['seed_crystal', 'crystal 2 dewdrop 2', 8, 'tech_mutate'],
    ['egg*2', 'feed_fruit 1 fiber 4', 6],
    ['milk*2', 'rice 2 dewdrop 1', 6],
  ]),
  ...seeds('workbench', 'tech_mutate', ['firerice', 1], ['frostrice', 1], ['thunderwheat', 1], ['jaderadish', 1], ['dewcabbage', 1], ['lanternpumpkin', 1], ['soulpumpkin', 1], ['frostberry', 1], ['cloudcotton', 1], ['cloudtea', 1], ['solarflower', 1], ['darklotus', 1], ['thunderchili', 1], ['snowlotus', 1], ['ghostshroom', 1], ['goldlotus', 1], ['kingginseng', 1], ['galaxyfruit', 1]),

  // ───────── 熔炉 ─────────
  ...at('furnace', 'material', [
    ['coal*2', 'wood 3', 5],
    ['coal*5', 'netherwood 1 frostpine 1', 8, undefined, 'coal_spirit'],
    ['brick*2', 'clay 3', 6],
    ['glass', 'stone 4 coal 1', 8],
    ['glass*2', 'glasssand 2', 6, undefined, 'glass_sand'],
    ['copperbar', 'copperore 2 coal 1', 8],
    ['ironbar', 'ironore 2 coal 1', 11],
    ['ironbar*3', 'swordfrag 1 coal 1', 12, undefined, 'ironbar_sword'],
    ['emberbar', 'emberore 2 sulfur 1', 14],
    ['frostbar', 'frostore 2 coal 2', 17],
    ['skybar', 'skyore 2 coal 2', 20],
    ['netherbar', 'netherore 2 soulshard 1', 24],
    ['mithrilbar', 'mithrilore 2 oil 1', 28],
  ]),

  // ───────── 织机 ─────────
  ...at('loom', 'material', [
    ['cloth', 'cotton 2', 6],
    ['cloth', 'fiber 9', 9, undefined, 'cloth_fiber'],
    ['cloth*2', 'wool 2', 8, undefined, 'cloth_wool'],
    ['rope*4', 'fiber 8', 4, undefined, 'rope_loom'],
    ['leather*2', 'hide 3', 8, undefined, 'leather_loom'],
    ['moonsilk', 'silk 3 moonflower 2', 16, 'tech_home'],
    ['cloudsilk*2', 'cloudcotton 3', 14, 'tech_mutate', 'cloudsilk_cotton'],
    ['cloudcloth', 'cloudsilk 3 silk 2', 22, 'tech_home2'],
    ['soulthread', 'silk 2 soulshard 2', 18, 'tech_seal'],
  ]),

  // ───────── 灶台（篝火亦可，较慢） ─────────
  ...at('cookpot', 'food', [
    ['roastmeat', 'meat 1', 6],
    ['roastfish', 'fish 1', 6],
    ['mushskewer', 'mushroom 2', 5],
    ['boiledegg', 'egg 1', 5],
    ['berryjam', 'berry 4', 8],
    ['herbsoup', 'herb 2 mushroom 1', 8],
    ['bread', 'flour 2', 8],
    ['ricebowl', 'rice 2', 8],
    ['radishstew', 'radish 2 meat 2', 12],
    ['cabbageroll', 'cabbage 2 meat 1 rice 1', 12],
    ['pumpkinpie', 'pumpkin 1 flour 2', 12],
    ['teaegg', 'egg 2 tea 1', 10],
    ['cactusice', 'cactusfruit 2 dewdrop 1', 8],
    ['honeycake', 'flour 2 honey 1 egg 1', 14, 'tech_cook'],
    ['milktea', 'milk 1 tea 1 honey 1', 10, 'tech_cook'],
    ['fishsoup', 'fish 2 mushroom 1 herb 1', 12, 'tech_cook'],
    ['kelpnoodle', 'kelp 3 chili 1', 10, 'tech_cook'],
    ['lotuspaste', 'lotus 2 honey 1', 12, 'tech_cook'],
    ['hotpot', 'chili 2 meat 2 cabbage 1 mushroom 2', 18, 'tech_cook'],
    ['inknoodle', 'flour 2 ink 1 fish 2', 16, 'tech_cook2'],
    ['ginsengsoup', 'ginseng 1 bone 3 meat 2 herb 2', 24, 'tech_cook2'],
    ['skycandy', 'skyfruit 2 honey 1', 14, 'tech_cook2'],
    ['firericeball', 'firerice 2 meat 2', 16, 'tech_cook2'],
    ['frostcongee', 'frostrice 2 dewdrop 2', 16, 'tech_cook2'],
    ['thunderpancake', 'thunderwheat 2 egg 2', 16, 'tech_cook2'],
    ['jadesoup', 'jaderadish 2 bone 2 herb 1', 18, 'tech_cook2'],
    ['dewsalad', 'dewcabbage 2 berry 2 dewdrop 1', 14, 'tech_cook2'],
    ['lanternbowl', 'lanternpumpkin 1 meat 2 mushroom 2 rice 1', 20, 'tech_cook2'],
    ['soulpudding', 'soulpumpkin 1 milk 2 egg 2', 18, 'tech_cook2'],
    ['frostparfait', 'frostberry 2 milk 1 honey 1', 14, 'tech_cook2'],
    ['cloudteacup', 'cloudtea 2', 12, 'tech_cook2'],
    ['ghostrisotto', 'ghostshroom 2 rice 2 milk 1', 18, 'tech_cook2'],
    ['suncake', 'solarflower 1 flour 3 honey 1 egg 1', 20, 'tech_cook2'],
    ['thunderpot', 'thunderchili 2 meat 3 mushroom 2', 20, 'tech_cook2'],
    ['starpie', 'starfruit 2 flour 2 honey 1', 18, 'tech_cook2'],
    ['nightwine', 'darklotus 1 rice 3 skyfruit 1', 26, 'tech_cook3'],
    ['seafeast', 'bigfish 3 fish 3 kelp 2 chili 1', 30, 'tech_cook3'],
    ['kingsoup', 'kingginseng 1 egg 3 bone 4 honey 2', 36, 'tech_cook3'],
    ['lotusfeast', 'goldlotus 1 snowlotus 1 cloudtea 2 rice 4 honey 2', 40, 'tech_cook3'],
    ['galaxycake', 'galaxyfruit 2 flour 4 milk 2 stardust 1', 40, 'tech_cook3'],
    ['dragonfeast', 'kingginseng 1 goldlotus 1 galaxyfruit 1 bigfish 2 firerice 3 frostrice 3', 60, 'tech_cook3'],
  ]),

  // ───────── 丹炉 ─────────
  ...at('alchemy', 'potion', [
    ['potion_hp1*2', 'herb 4 berry 2 dewdrop 1', 10],
    ['potion_hp2', 'herb 4 honey 1 ginseng 1', 16, 'tech_alchemy2'],
    ['potion_hp2', 'potion_hp1 2 snowlotus 1', 14, 'tech_alchemy2', 'potion_hp2_lotus'],
    ['potion_hp3', 'potion_hp2 1 kingginseng 1 dragonvein 1', 30, 'tech_alchemy3'],
    ['potion_hp3', 'potion_hp2 2 goldlotus 1', 30, 'tech_alchemy3', 'potion_hp3_lotus'],
    ['potion_sp1*2', 'moonflower 1 dewdrop 2 herb 2', 10],
    ['potion_sp1*2', 'crystal 1 dewdrop 2 tea 1', 10, undefined, 'potion_sp1_tea'],
    ['potion_sp2', 'potion_sp1 2 iceheart 1', 18, 'tech_alchemy2'],
    ['potion_sp2', 'potion_sp1 2 darklotus 1', 18, 'tech_alchemy2', 'potion_sp2_lotus'],
    ['salve', 'herb 5 honey 1 venom 1', 14],
    ['revive', 'snowlotus 1 sulfur 2 ginseng 1 crystal 2', 28, 'tech_alchemy2'],
    ['elixir_harvest', 'herb 3 honey 1 bone 3', 14],
    ['elixir_haste*2', 'feather 6 herb 4 windstone 2', 14],
    ['elixir_capture', 'honey 2 moonflower 1 berry 3', 16],
    ['elixir_heat*2', 'iceheart 1 lotus 2 herb 2', 16, 'tech_climate'],
    ['elixir_heat', 'cactusfruit 3 dewdrop 2', 14, 'tech_climate', 'elixir_heat_cactus'],
    ['elixir_cold', 'chili 2 sulfur 2 honey 1', 14, 'tech_climate'],
    ['elixir_atk', 'fang 3 chili 2 swordfrag 1', 22, 'tech_alchemy2'],
    ['elixir_atk', 'fang 4 magmacore 1', 22, 'tech_alchemy2', 'elixir_atk_ember'],
    ['elixir_def', 'shell 3 scale 2 coral 1', 22, 'tech_alchemy2'],
    ['elixir_luck', 'starfruit 2 mawtooth 1', 26, 'tech_alchemy2'],
    ['elixir_luck', 'lanternpumpkin 1 pearl 1 stardust 1', 26, 'tech_alchemy2', 'elixir_luck_lantern'],
    ['elixir_reaction', 'firerice 1 frostrice 1 thunderwheat 1 jaderadish 1 dewcabbage 1', 30, 'tech_alchemy3'],
    ['elixir_ult', 'miragepearl 1 galaxyfruit 1', 34, 'tech_alchemy3'],
  ]),
  ...at('alchemy', 'material', [
    ['spiritink*2', 'ink 1 crystal 1 coal 2', 10],
    ['spiritink*2', 'coal 2 berry 5 crystal 1', 12, undefined, 'spiritink_berry'],
    ['spiritink*3', 'soulshard 1 coal 4 berry 4', 12, undefined, 'spiritink_soul'],
    ['oil', 'kelp 1 fish 1', 8],
    ['oil*3', 'bigfish 1', 10, undefined, 'oil_bigfish'],
  ]),
  ...at('alchemy', 'farm', [
    ['fert2*3', 'fert1 3 bone 3 herb 3', 12, 'tech_fert'],
    ['fert3*2', 'fert2 3 dragonvein 1', 20, 'tech_fert3'],
    ['feed_spirit*2', 'dewdrop 2 rice 2 honey 1', 8, 'tech_ranch'],
    ['feed_royal*2', 'feed_meat 1 feed_fish 1 feed_fruit 1 feed_mineral 1 feed_spirit 1 honey 2', 18, 'tech_feed'],
    ['feed_royal*3', 'mawtooth 1 rice 4 honey 2', 18, 'tech_feed', 'feed_royal_maw'],
  ]),

  // ───────── 锻台 ─────────
  ...at('forge', 'tool', [
    ['axe2', 'ironbar 3 leather 1 plank 2', 16],
    ['pick2', 'ironbar 3 leather 1 plank 2', 16],
    ['hoe2', 'ironbar 2 leather 1 plank 2', 14],
    ['sickle2', 'ironbar 2 leather 1 plank 2', 14],
    ['can2', 'copperbar 4 glass 1', 14],
    ['axe3', 'frostbar 4 frostpine 3 iceheart 1', 26, 'tech_frostforge'],
    ['pick3', 'frostbar 4 frostpine 3 iceheart 1', 26, 'tech_frostforge'],
  ]),
  ...at('forge', 'material', [
    ['gearpart', 'ironbar 1', 8, undefined, 'gearpart_forge'],
    ['lens', 'glass 3 crystal 1', 12],
    ['magmaglass', 'obsidian 3 emberbar 1', 18],
    ['chaosbar', 'chaosstone 2 mithrilbar 1 netherbar 1', 40, 'tech_chaos'],
    ['chaosbar*3', 'worldseed 1 chaosstone 2 skybar 2 emberbar 2 frostbar 2', 50, 'tech_chaos', 'chaosbar_seed'],
  ]),

  // ───────── 机巧台（需供电） ─────────
  ...at('assembler', 'material', [
    ['gearpart*3', 'ironbar 1 copperbar 1', 8],
    ['runestone*4', 'stone 16 crystal 2 copperbar 1', 12, undefined, 'runestone_press'],
    ['circuit', 'copperbar 2 glass 2 thunderjade 1', 20, 'tech_circuit'],
    ['circuit*2', 'mithrilbar 1 crystal 2', 20, 'tech_circuit', 'circuit_mithril'],
    ['powercell', 'skybar 1 thunderjade 1 oil 2', 26, 'tech_powercell'],
    ['oil*2', 'coal 6 kelp 1', 12, 'tech_power', 'oil_coal'],
  ]),
  ...at('assembler', 'talisman', [
    ['talisman1*10', 'paper 8 spiritink 1', 14, undefined, 'talisman1_press'],
    ['talisman2*5', 'paper 6 spiritink 2 gearpart 1', 22, 'tech_talisman2', 'talisman2_press'],
  ]),
  ...at('assembler', 'special', [
    ['mechcore', 'gearpart 6 circuit 3 powercell 1 netherbar 2', 60, 'tech_mechcore'],
    ['mechcore', 'mithrilbar 2 circuit 2 powercell 1', 50, 'tech_mechcore', 'mechcore_mithril'],
  ]),

  // ───────── 观星台 ─────────
  ...at('research', 'special', [
    ['starchart', 'paper 4 lens 1 spiritink 1 windstone 2', 24],
    ['insight1', 'paper 5 spiritink 1 moonflower 1', 24],
    ['insight2', 'insight1 2 stardust 1 voiddust 1', 40, 'tech_treasure'],
    ['insight3', 'insight2 2 dragonvein 1 chaosstone 1', 80, 'tech_void'],
    ['recallscroll*2', 'paper 3 windstone 2 crystal 2', 12],
    ['realmkey', 'crystal 3 runestone 1 silk 1', 18, 'tech_rift'],
    ['realmkey*2', 'voiddust 3 crystal 2', 18, 'tech_rift', 'realmkey_void'],
  ]),
  ...at('research', 'talisman', [
    ['talisman3', 'paper 3 spiritink 1 pearl 1 crystal 1', 20, 'tech_talisman3'],
    ['talisman3*2', 'talisman2 3 iceheart 1 magmacore 1', 24, 'tech_talisman3', 'talisman3_core'],
    ['talisman4', 'talisman3 2 stardust 2 voiddust 2', 34, 'tech_talisman4'],
    ['talisman4*2', 'talisman3 3 dragonvein 1 miragepearl 1', 40, 'tech_talisman4', 'talisman4_dragon'],
  ]),
  // 化宝：把秘宝拆解为修行所需（售价略亏，换的是买不到的东西）
  ...at('research', 'special', [
    ['talisman3*5', 'relic_jade 1', 20, 'tech_treasure', 'melt_jade'],
    ['realmkey*9', 'relic_bronze 1', 20, 'tech_treasure', 'melt_bronze'],
    ['insight2*7', 'relic_mask 1', 30, 'tech_treasure', 'melt_mask'],
    ['talisman4*5', 'relic_sword 1', 30, 'tech_treasure', 'melt_sword'],
    ['insight3*4', 'relic_crown 1', 40, 'tech_treasure', 'melt_crown'],
    ['worldseed*8', 'relic_heart 1', 60, 'tech_treasure', 'melt_heart'],
  ]),
  // 灵纹拓印：把相熟灵兽的灵纹拓成刻印
  ...at('research', 'special', [
    ['seal:mossbun', 'runestone 2 spiritink 1 voiddust 2 herb 12', 40, 'tech_seal'],
    ['seal:leafox', 'runestone 2 spiritink 1 voiddust 4 greenwood 10', 40, 'tech_seal'],
    ['seal:galehawk', 'runestone 2 spiritink 1 voiddust 4 feather 12', 40, 'tech_seal'],
    ['seal:pebblehog', 'runestone 2 spiritink 1 voiddust 2 windstone 8', 40, 'tech_seal'],
    ['seal:cindercub', 'runestone 2 spiritink 1 voiddust 4 emberbar 3', 40, 'tech_seal'],
    ['seal:snowpaw', 'runestone 2 spiritink 1 voiddust 4 frostbar 2', 40, 'tech_seal'],
    ['seal:icicrab', 'runestone 2 spiritink 1 voiddust 4 iceheart 2', 40, 'tech_seal'],
    ['seal:voltel', 'runestone 2 spiritink 1 voiddust 4 thunderjade 2', 40, 'tech_seal'],
    ['seal:cloudsheep', 'runestone 2 spiritink 1 voiddust 4 cloudsilk 3', 40, 'tech_seal'],
    ['seal:thunderlark', 'runestone 2 spiritink 1 voiddust 4 thunderjade 3', 40, 'tech_seal'],
    ['seal:soulcat', 'runestone 2 soulthread 1 voiddust 4 soulshard 3', 40, 'tech_seal'],
    ['seal:gearmouse', 'runestone 2 spiritink 1 voiddust 4 gearpart 10', 40, 'tech_seal'],
  ]),
  // ───────── 自己的装备（见 wear.ts） ─────────
  ...WEAR_ROWS.flatMap(([station, row]) => at(station, 'wear', [row])),
];
