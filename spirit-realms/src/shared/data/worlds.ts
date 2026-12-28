/** 八界、三秘境、容器与秘境词缀。八界都是浮岛：terrain.core 是旧图边长，核心按它原样生成，外圈续写到 size；nodes 的数量写进了老存档，不可改，外圈另加的写在 outer（按新添面积补，每亩不少于旧图）。地貌由 shared/worldgen 按 terrain.style 生成；植被/粒子/构件 id 见 docs/WORLDGEN.md */
import type { ContainerDef, RealmDef, RealmMutator, WorldDef, WorldTheme } from '../types';

type Spawns = WorldDef['spawns'];
/** "leafox:10 dewmoth:2:night:water" —— 灵兽:权重[:昼夜|-][:生境] */
const sp = (s: string): Spawns => s.split(' ').map(t => { const [id, w, time, near] = t.split(':'); return { sp: id, w: +w, ...(time && time !== '-' ? { time: time as 'day' | 'night' } : {}), ...(near ? { near: near as 'water' | 'forest' | 'high' | 'any' } : {}) }; });
/** "tree_green:60 ..." */
const nd = (s: string) => s.split(' ').map(t => { const [id, n] = t.split(':'); return { id, n: +n }; });
const wt = (s: string): WorldDef['weather'] => s.split(' ').map(t => { const [id, w] = t.split(':'); return { id: id as WorldDef['weather'][number]['id'], w: +w }; });
const th = (t: { sky: [string, string, string]; night: [string, string]; fog: [string, number, number]; ground: [string, string, string, string, string]; water?: [string, string, number?]; flora: string; particles?: string; light: [string, number, string, number]; music: string }): WorldTheme => ({
  sky: { top: t.sky[0], horizon: t.sky[1], sun: t.sky[2] }, night: { top: t.night[0], horizon: t.night[1] }, fog: { color: t.fog[0], near: t.fog[1], far: t.fog[2] },
  ground: { low: t.ground[0], mid: t.ground[1], high: t.ground[2], cliff: t.ground[3], path: t.ground[4] }, water: t.water && { shallow: t.water[0], deep: t.water[1], glow: t.water[2] },
  flora: t.flora.split(' '), particles: t.particles, light: { sun: t.light[0], intensity: t.light[1], ambient: t.light[2], ambientIntensity: t.light[3] }, music: t.music,
});
const lv = (a: number, b: number): [number, number] => [a, b];

export const WORLDS: WorldDef[] = [
  {
    id: 'verdant', name: '青岚界', title: '风吹草低，万灵初生', desc: '草浪翻涌的起始之界。湖心映着云影，河谷里回荡鹿鸣，远山常年披着薄岚。每一位幻灵师的第一只灵兽，几乎都在这里结契。',
    lv: lv(1, 12), size: 832, terrain: { style: 'hills', amp: 15, scale: 92, water: 0, void: -40, core: 512 }, temp: 20,
    theme: th({ sky: ['#4f9fe8', '#d9f1f2', '#fff3cf'], night: ['#0d1a3a', '#2a4668'], fog: ['#cfe9e4', 60, 260], ground: ['#a9c46a', '#74b34f', '#5c9a55', '#8c8674', '#cdb384'], water: ['#7fd8d0', '#1f7a9c'], flora: 'grass tallgrass flower_wild clover fern reed lily_pad shrub', particles: 'pollen', light: ['#fff1d0', 2.6, '#a8cfe0', 1.05], music: 'verdant' }),
    weather: wt('clear:6 rain:3 wind:2 fog:1 storm:1 spiritrain:0.4'),
    nodes: nd('tree_green:74 tree_ancient:12 grass_tuft:80 bush_berry:30 rock_wind:42 ore_copper:26 ore_iron:18 ore_coal:20 mound_clay:18 crystal_spirit:14 herb_spirit:34 mushroom_patch:20 hive_wild:8 fish_silver:14 lock_vine_verdant:3 lock_bell_verdant:2 lock_tree_verdant:2'),
    outer: nd('tree_green:115 tree_ancient:19 grass_tuft:217 bush_berry:47 rock_wind:66 ore_copper:41 ore_iron:28 ore_coal:31 mound_clay:28 crystal_spirit:22 herb_spirit:53 mushroom_patch:31 hive_wild:13 fish_silver:11 lock_vine_verdant:2 lock_bell_verdant:1 lock_tree_verdant:1'),
    spawns: sp('mossbun:12:-:forest leafox:9 galehawk:8:day:high pebblehog:10 dewmoth:2.5:night:water cindercub:0.6 cloudsheep:0.7:day:high soulcat:0.3:night:forest'),
    boss: { sp: 'verdantstag', lv: 14 }, npcs: ['npc_qingxuan', 'npc_wantong', 'npc_ouye', 'npc_jiangsou'], unlock: [], core: 'core_verdant',
  },
  {
    id: 'ember', name: '熔砂界', title: '金沙之下，地火长燃', desc: '沙丘如凝固的浪，赤色峡谷里流淌着熔岩河。风化的石拱是古商路的门楣，夜里能听见焚岳炎犀翻身时的地鸣。踏入熔岩会被灼伤，备好耐热的幻化。',
    lv: lv(10, 20), size: 832, terrain: { style: 'dunes', amp: 13, scale: 78, water: null, void: -40, core: 512 }, temp: 39,
    theme: th({ sky: ['#e8a05a', '#ffe3b0', '#fff0c0'], night: ['#24122c', '#7a3a34'], fog: ['#f4cf9a', 60, 270], ground: ['#e8c07a', '#dda45c', '#c97f45', '#9a4f38', '#f0d8a4'], flora: 'dead_bush desert_grass pebble bone_small succulent ember_flower', particles: 'embers', light: ['#ffd9a0', 3, '#e0a888', 0.95], music: 'ember' }),
    weather: wt('clear:6 sand:3 ash:2 wind:2 spiritrain:0.3'),
    nodes: nd('tree_char:40 rock_obsidian:34 ore_ember:32 ore_iron:16 ore_coal:12 mound_sulfur:24 mound_glass:28 cactus_flame:44 vent_magma:12 crystal_spirit:10 herb_spirit:16 lock_mech_ember:3 lock_boulder_ember:3 lock_brazier_ember:2'),
    outer: nd('tree_char:59 rock_obsidian:50 ore_ember:48 ore_iron:24 ore_coal:18 mound_sulfur:36 mound_glass:42 cactus_flame:65 vent_magma:18 crystal_spirit:15 herb_spirit:24 lock_mech_ember:1 lock_boulder_ember:2 lock_brazier_ember:1'),
    spawns: sp('cindercub:11 magmole:9 sandviper:10 ashvulture:8:day:high glassscarab:2.2:day pebblehog:1.5 bonewolf:0.4:night furnagolem:0.3'),
    boss: { sp: 'magmadon', lv: 22 }, npcs: ['npc_saya', 'npc_wuxiang'], unlock: [[{ t: 'boss', sp: 'verdantstag', text: '击败青岚界主「苍梧鹿王」' }]], core: 'core_ember',
  },
  {
    id: 'frost', name: '霜穹界', title: '极光之下，万籁成冰', desc: '冰川堆叠成阶，湖面冻得能照见星河。极光降临的夜晚，霜瞳鸮会睁开第二只眼。寒气侵骨，记得带上火系幻化或热汤。',
    lv: lv(16, 26), size: 832, terrain: { style: 'glacier', amp: 18, scale: 96, water: 0, void: -40, core: 512 }, temp: -6,
    theme: th({ sky: ['#6fa8d8', '#e6f2fa', '#fdf6ff'], night: ['#071430', '#2c5a7c'], fog: ['#dcebf5', 55, 250], ground: ['#d4e6f2', '#eef6fb', '#ffffff', '#7f96ad', '#c2d2de'], water: ['#a8e8f8', '#2a6a9a', 0.15], flora: 'snow_grass ice_shard frost_fern pebble_snow pine_small', particles: 'snowflakes', light: ['#e8f2ff', 2.4, '#a8c8e8', 1.1], music: 'frost' }),
    weather: wt('clear:4 snow:4 blizzard:2 fog:1 aurora:2.5'),
    nodes: nd('tree_frostpine:66 ore_frost:32 crystal_ice:24 herb_snowlotus:22 rock_glacier:42 bush_frost:32 ore_coal:14 ore_iron:14 crystal_spirit:10 fish_ice:12 lock_ice_frost:5 lock_stele_frost:3'),
    outer: nd('tree_frostpine:112 ore_frost:55 crystal_ice:41 herb_snowlotus:38 rock_glacier:71 bush_frost:55 ore_coal:24 ore_iron:24 crystal_spirit:17 fish_ice:3 lock_ice_frost:2 lock_stele_frost:2'),
    spawns: sp('snowpaw:11 frostowl:8:night:forest icicrab:9:-:water yetimp:9:-:high auroray:2:night mossbun:0.8 pearlclam:0.4:-:water bonewolf:0.8:night'),
    boss: { sp: 'frostwyrm', lv: 28 }, npcs: ['npc_xuelan'], unlock: [[{ t: 'tech', id: 'tech_starfrost', text: '研究科技「星轨校准·霜」' }]], core: 'core_frost',
  },
  {
    id: 'tide', name: '沧溟界', title: '潮起珊瑚，鲲影沉星', desc: '碧海之上散落着数十座岛屿。退潮后的浅滩可以涉水而行，更远处就要靠冰桥、幻翼或一身水性。渔火亮起时，老渔翁总说自己见过鲲。',
    lv: lv(20, 30), size: 832, terrain: { style: 'archipelago', amp: 16, scale: 84, water: 0, void: -40, core: 540 }, temp: 25,
    theme: th({ sky: ['#3aa8e8', '#c8f4f0', '#fff6d8'], night: ['#061c3c', '#1c5a78'], fog: ['#c4ecee', 65, 280], ground: ['#f2e2b4', '#8ccf72', '#5cae6a', '#a89a84', '#e8d8a8'], water: ['#6ff0dc', '#0c6aa8', 0.1], flora: 'grass beach_grass palm_small starfish shell_small sea_lily hibiscus', particles: 'spray', light: ['#fff4d8', 2.8, '#98dcea', 1.1], music: 'tide' }),
    weather: wt('clear:5 rain:3 storm:2 fog:1 wind:2 spiritrain:0.6'),
    nodes: nd('tree_palm:54 coral_reef:44 clam_pearl:22 kelp_bed:42 fish_silver:14 fish_big:20 rock_sea:32 bush_berry:16 ore_iron:12 crystal_spirit:10 herb_spirit:16 lock_conch_tide:3 lock_hidden_tide:3 lock_vine_tide:2'),
    outer: nd('tree_palm:42 coral_reef:33 clam_pearl:17 kelp_bed:32 fish_silver:11 fish_big:15 rock_sea:25 bush_berry:13 ore_iron:10 crystal_spirit:8 herb_spirit:13 lock_conch_tide:2 lock_hidden_tide:1 lock_vine_tide:1'),
    spawns: sp('bubblefin:11:-:water coralturtle:9:-:water voltel:8:-:water inkoct:8:night:water pearlclam:2.2:-:water dewmoth:1:night windkoi:0.6 icicrab:0.8:-:water'),
    boss: { sp: 'leviakun', lv: 32 }, npcs: ['npc_haitang'], unlock: [[{ t: 'quest', id: 'q_tide3', text: '完成任务链「渔火故人」' }], [{ t: 'offer', items: [{ id: 'pearl', n: 5 }], text: '在星门献上 5 枚沧珠' }]], core: 'core_tide',
  },
  {
    id: 'sky', name: '天浮界', title: '云海为路，星砂作舟', desc: '大地碎成十余座浮岛，悬在无底的云海之上。石桥连起旧日的天阶，碎岛是勇者的捷径；一步踏空便坠入云海，再睁眼已在床榻或星门前。',
    lv: lv(26, 36), size: 832, terrain: { style: 'skyisles', amp: 9, scale: 60, water: null, void: -40, core: 520 }, temp: 12, gravity: 1,
    theme: th({ sky: ['#5a8cf0', '#ffe8f0', '#fff8e0'], night: ['#141040', '#5a4a9a'], fog: ['#f0e6f6', 70, 300], ground: ['#b8d88a', '#8ed0a0', '#c8e8c0', '#b0a0c0', '#ece0cc'], flora: 'grass cloud_puff wind_chime_grass flower_star pinwheel_flower', particles: 'clouds', light: ['#fff0e0', 2.8, '#c0c8f8', 1.15], music: 'sky' }),
    weather: wt('clear:6 wind:4 storm:2 fog:1 aurora:1 spiritrain:0.5'),
    nodes: nd('tree_cloud:46 ore_sky:32 crystal_thunder:24 bush_skyfruit:32 meteor_star:18 rock_float:32 crystal_spirit:10 herb_spirit:16 lock_bell_sky:4 lock_mech_sky:3'),
    outer: nd('tree_cloud:90 ore_sky:63 crystal_thunder:47 bush_skyfruit:63 meteor_star:36 rock_float:63 crystal_spirit:20 herb_spirit:32 lock_bell_sky:2 lock_mech_sky:2'),
    spawns: sp('cloudsheep:11 thunderlark:9:-:high windkoi:9 pinwheel:8 starbeetle:2.2:night galehawk:1.5:day:high auroray:0.6:night clockowl:0.3'),
    boss: { sp: 'skyqilin', lv: 38 }, npcs: ['npc_yunya'], unlock: [[{ t: 'resonance', element: 'wind', count: 3, text: '在共鸣祭坛上阵 3 只风系灵兽共鸣' }]], core: 'core_sky',
  },
  {
    id: 'shade', name: '幽冥界', title: '永夜无风，魂火引路', desc: '没有日出的国度。大地被裂谷撕开，谷底冥河静静发亮。枯林间飘着引魂灯，跟着它走，或许是归途，或许是九幽烛狐的晚宴。',
    lv: lv(32, 42), size: 832, terrain: { style: 'chasm', amp: 14, scale: 80, water: -9, void: -40, core: 512 }, temp: 6,
    theme: th({ sky: ['#1a1438', '#4a3a70', '#c8b0ff'], night: ['#0a0820', '#3a2a5c'], fog: ['#352a52', 45, 230], ground: ['#3a4458', '#4a4460', '#5c5470', '#2c2838', '#7a7090'], water: ['#5affd8', '#123a5a', 0.75], flora: 'ghost_grass spider_lily dead_branch soul_lamp grave_small glow_shroom', particles: 'souls', light: ['#b0a0ff', 1.5, '#5a5090', 1.25], music: 'shade' }),
    weather: wt('clear:4 fog:4 rain:2 storm:1 spiritrain:0.8'),
    nodes: nd('tree_nether:62 ore_nether:32 crystal_soul:28 herb_darklotus:24 mushroom_ghost:30 bone_pile:28 fish_ghost:12 crystal_spirit:8 ore_coal:10 lock_altar_shade:4 lock_hidden_shade:3 lock_brazier_shade:3'),
    outer: nd('tree_nether:107 ore_nether:56 crystal_soul:49 herb_darklotus:42 mushroom_ghost:52 bone_pile:49 fish_ghost:11 crystal_spirit:14 ore_coal:18 lock_altar_shade:2 lock_hidden_shade:1 lock_brazier_shade:1'),
    spawns: sp('soulcat:11 gravebat:9 bonewolf:9 lanternfungus:9:-:forest mirrorwraith:2.2 frostowl:0.8:-:forest inkoct:0.6:-:water chaosmochi:0.3'),
    boss: { sp: 'ninefox', lv: 44 }, npcs: ['npc_mengqi', 'npc_dushu'], unlock: [[{ t: 'extract', realm: 'tomb', tier: 2, text: '从葬剑古墟 Ⅱ 阶以上带出「冥府路引」' }]], core: 'core_shade',
  },
  {
    id: 'gear', name: '机巧界', title: '天工未眠，铜城自转', desc: '上古匠神留下的机械都城，街区整齐如棋局，齿轮在深坑里缓慢咬合。灯火万年不灭，只是再没有主人。机关苏醒时，请站稳。',
    lv: lv(38, 48), size: 832, terrain: { style: 'terraces', amp: 12, scale: 48, water: null, void: -40, core: 520 }, temp: 27,
    theme: th({ sky: ['#4a6a7a', '#f0c890', '#ffe0a0'], night: ['#0c1a24', '#5a4a3a'], fog: ['#c8b090', 60, 260], ground: ['#6a7078', '#8a8478', '#a89878', '#5a4a3c', '#b8a07a'], water: ['#c88aff', '#4a2a6a', 0.4], flora: 'bolt_grass wire_vine cog_small pipe_small lamp_small copper_fern', particles: 'sparks', light: ['#ffe0b0', 2.4, '#90b0b8', 1.05], music: 'gear' }),
    weather: wt('clear:5 ash:2 fog:2 storm:2 wind:1'),
    nodes: nd('ore_mithril:34 scrap_gear:46 board_circuit:28 spring_oil:22 cell_relic:16 tree_copper:42 ore_iron:14 ore_copper:12 crystal_spirit:10 herb_spirit:12 lock_mech_gear:4 lock_furnace_gear:3 lock_boulder_gear:3'),
    outer: nd('ore_mithril:40 scrap_gear:54 board_circuit:33 spring_oil:26 cell_relic:19 tree_copper:50 ore_iron:17 ore_copper:15 crystal_spirit:12 herb_spirit:15 lock_mech_gear:2 lock_furnace_gear:1 lock_boulder_gear:1'),
    spawns: sp('gearmouse:11 magnetoad:9 dronebee:9 furnagolem:9 clockowl:2 magmole:1 voltel:0.5 swordspirit:0.15'),
    boss: { sp: 'mechtitan', lv: 50 }, npcs: ['npc_yanqi', 'npc_xiaochi'], unlock: [[{ t: 'offer', items: [{ id: 'mechcore', n: 1 }], text: '在星门献上 1 枚机巧核心' }, { t: 'tech', id: 'tech_gearboot', text: '研究科技「天工重启」' }], [{ t: 'codex', n: 30, text: '图鉴收录 30 种灵兽' }]], core: 'core_gear',
  },
  {
    id: 'primal', name: '太初界', title: '混沌未分，应龙开天', desc: '一切世界的源头与尽头。大地沿着看不见的漩涡旋升，巨岩悬停在半空，龙脉晶柱从裂隙里刺向星海。九元素在此不分彼此。',
    lv: lv(46, 60), size: 832, terrain: { style: 'primal', amp: 20, scale: 88, water: -4, void: -40, core: 520 }, temp: 18,
    theme: th({ sky: ['#2a1a5a', '#ffb88a', '#fff0b8'], night: ['#0c0630', '#7a3a7a'], fog: ['#c890a8', 65, 290], ground: ['#7a5a8a', '#a87a8c', '#e0b88a', '#4a3a66', '#ffe0b0'], water: ['#ffd8f0', '#6a3ab8', 0.6], flora: 'star_grass crystal_small rune_flower float_pebble dragon_fern gold_reed', particles: 'motes', light: ['#ffe0b8', 2.6, '#b898e0', 1.15], music: 'primal' }),
    weather: wt('clear:5 aurora:3 spiritrain:2 storm:2 wind:1'),
    nodes: nd('crystal_chaos:32 crystal_dragon:22 tree_world:36 herb_primal:26 ore_primal:32 rock_chaos:36 crystal_spirit:12 fish_star:10 crystal_void:8 lock_altar_primal:4 lock_tree_primal:3 lock_hidden_primal:3'),
    outer: nd('crystal_chaos:48 crystal_dragon:33 tree_world:54 herb_primal:39 ore_primal:48 rock_chaos:54 crystal_spirit:18 fish_star:5 crystal_void:12 lock_altar_primal:2 lock_tree_primal:1 lock_hidden_primal:1'),
    spawns: sp('chaosmochi:10 taotiecub:9 jadeserpent:7:-:water baize:2.2:day phoenixling:2.2:day mirrorwraith:1.5:night starbeetle:1.5:night dreamtapir:0.15:night voidmantis:0.15:night'),
    boss: { sp: 'primordragon', lv: 60 }, npcs: ['npc_taixu'], unlock: [[{ t: 'cores', n: 7, text: '集齐七界界核' }]], core: 'core_primal',
  },
];

/** "swordfrag:14 relic_jade:3@2" —— 物品:权重[@最低阶位] */
const lt = (s: string): RealmDef['loot'] => s.split(' ').map(t => { const [a, m] = t.split('@'), i = a.lastIndexOf(':'); return { item: a.slice(0, i), w: +a.slice(i + 1), ...(m ? { minTier: +m } : {}) }; });
/** 各秘境共有的补给与货币类战利品 */
const COMMON_LOOT = 'crystal:9 voiddust:8 talisman1:6 talisman2:5 talisman3:3@3 talisman4:1.2@4 potion_hp1:6 potion_hp2:4@2 potion_hp3:2.5@4 potion_sp1:5 potion_sp2:2.5@3 salve:2.5 revive:1.1 recallscroll:1.5 realmkey:2.2 relic_jade:2.4 relic_bronze:1.7@2 relic_mask:1.1@3 relic_crown:0.45@4 relic_heart:0.3@5 mechcore:0.6@2 worldseed:0.25@5';
const ALL_MUT = ['fog', 'gravity', 'manaflow', 'bloodlust', 'dream', 'bounty', 'doubleraid', 'surge', 'dark', 'collapse', 'runes', 'glass', 'wardens', 'swarm', 'drought', 'swift', 'omen', 'pact'];
export const REALMS: RealmDef[] = [
  {
    id: 'tomb', realm: true, name: '葬剑古墟', title: '万剑归土，陵门不闭', desc: '层层石室与甬道拼成的陵墓迷城。每一具石棺都葬着一柄名剑，也葬着来取剑的人。剑冢灵只认配得上它的主人。',
    lv: lv(10, 60), size: 300, terrain: { style: 'ruins', amp: 5, scale: 40, water: null }, temp: 16, dur: 720,
    theme: th({ sky: ['#2a3444', '#8a8a86', '#e8e0c8'], night: ['#0e141e', '#3a4048'], fog: ['#6a706e', 35, 150], ground: ['#6a6a5e', '#7a7668', '#8a8474', '#4a4a48', '#9a927c'], flora: 'dead_branch grave_small moss_patch sword_rusty ghost_grass', particles: 'dust', light: ['#e8dcc0', 1.8, '#8090a0', 1], music: 'tomb' }),
    weather: wt('fog:2 clear:3'), nodes: nd('sword_mound:14 crystal_void:8 bone_pile:8'),
    spawns: sp('swordspirit:0 bonewolf:8 gravebat:7 soulcat:6 pebblehog:5 leafox:4 yetimp:4 glassscarab:3 mirrorwraith:2 magnetoad:3 furnagolem:3 icicrab:3'),
    npcs: [], unlock: [], containers: nd('crate_wood:16 sarcophagus:16 spirit_locker:8 sword_case:7 jade_coffer:4 treasure_vault:2'), mutators: ALL_MUT, exclusive: ['swordspirit', 'mimicchest'],
    // 路引权重为 0：不随机掉落，由 realm/containers.ts 保证二阶以上每局恰有一纸
    loot: lt(`netherpass:0@2 swordfrag:14 bone:5 ironbar:6 copperbar:4 emberbar:3@2 frostbar:3@2 obsidian:4 soulshard:3@3 netherbar:2.5@3 mithrilbar:1.5@4 relic_sword:1@3 dragonvein:0.8@5 chaosstone:0.8@5 ${COMMON_LOOT}`),
  },
  {
    id: 'mirage', realm: true, name: '幻海蜃楼', title: '楼台千重，皆是一梦', desc: '镜海上浮着重重楼阁，雾来时换一副模样。看见的宝光可能是贝，看见的同伴可能不是人。食梦貘在最深的廊下打盹。',
    lv: lv(10, 60), size: 290, terrain: { style: 'mirage', amp: 5, scale: 36, water: 0 }, temp: 18, dur: 660,
    theme: th({ sky: ['#6a78d0', '#f6bcdc', '#fff0f4'], night: ['#1c1848', '#7a4c92'], fog: ['#c4a8de', 30, 140], ground: ['#d8c8e0', '#e8dcd8', '#f4ecdc', '#9a88b0', '#f0dcc0'], water: ['#a4ecec', '#5a62cc', 0.4], flora: 'sea_lily paper_lantern mirage_reed shell_small petal_drift', particles: 'petals', light: ['#ffe8f0', 2, '#b8b0e8', 1.15], music: 'mirage' }),
    weather: wt('fog:4 clear:2 aurora:1'), nodes: nd('mirage_cluster:14 crystal_void:7 kelp_bed:8'),
    spawns: sp('dreamtapir:0 bubblefin:7 inkoct:7 pearlclam:3 auroray:4 dewmoth:5 windkoi:5 mirrorwraith:3 voltel:5 cloudsheep:4 starbeetle:3 frostowl:4'),
    npcs: [], unlock: [], containers: nd('crate_wood:14 mirage_shell:18 scroll_shelf:12 spirit_locker:7 jade_coffer:6 treasure_vault:2'), mutators: ALL_MUT, exclusive: ['dreamtapir', 'mimicchest'],
    loot: lt(`miragepearl:14 pearl:6 coral:4 silk:5 cloth:4 paper:4 ink:3 stardust:3@2 cloudsilk:3@2 darklotus:2.5@3 seed_moonflower:2 seed_starfruit:1.5@2 thunderjade:2@3 dragonvein:0.8@5 chaosstone:0.8@5 ${COMMON_LOOT}`),
  },
  {
    id: 'maw', realm: true, name: '饕餮腹渊', title: '入我腹者，皆为珍馐', desc: '远古饕餮沉睡时张着嘴，于是有人走了进去。洞壁会呼吸，胃池里泡着被吞下的城池与宝藏。千万别吵醒它。',
    lv: lv(10, 60), size: 280, terrain: { style: 'maw', amp: 6, scale: 34, water: null }, temp: 30, dur: 600,
    theme: th({ sky: ['#3a1420', '#7a2a34', '#ffb090'], night: ['#1c0810', '#4a1822'], fog: ['#5a222c', 28, 130], ground: ['#8a3a44', '#a04a50', '#b86a60', '#5a1f2c', '#c08878'], water: ['#c8e85a', '#5a7a1a', 0.6], flora: 'polyp vein_vine tooth_small spore_sac bone_small', particles: 'spores', light: ['#ff9a80', 1.7, '#a04a58', 1.2], music: 'maw' }),
    weather: wt('clear:3 ash:1 fog:1'), nodes: nd('fang_growth:16 crystal_void:8 bone_pile:8'),
    spawns: sp('voidmantis:0 taotiecub:3 sandviper:7 lanternfungus:6 ashvulture:5 magmole:6 gravebat:6 cindercub:6 dronebee:3 chaosmochi:2 bonewolf:5 yetimp:3'),
    npcs: [], unlock: [], containers: nd('blood_sac:22 crate_wood:10 sarcophagus:6 spirit_locker:7 stomach_vault:6 treasure_vault:3'), mutators: ALL_MUT, exclusive: ['voidmantis', 'mimicchest'],
    loot: lt(`mawtooth:14 meat:4 hide:5 fang:5 venom:4 magmacore:2.5@2 oil:3@3 gearpart:3@2 circuit:2@3 powercell:1.4@4 netherwood:2.5@3 relic_heart:0.35@4 dragonvein:0.9@5 chaosstone:0.9@5 ${COMMON_LOOT}`),
  },
];

/** search=每格搜索秒数；rolls=格数；bias=品质偏向(0 普通 ~ 3 极佳)；lock=封印元素（用该元素幻技破封，否则搜索耗时 ×3） */
export const CONTAINERS: ContainerDef[] = [
  { id: 'crate_wood', name: '木匣', search: 0.9, rolls: [2, 3], bias: 0, model: 'crate' },
  { id: 'scroll_shelf', name: '经柜', search: 0.8, rolls: [3, 5], bias: 0.15, model: 'shelf' },
  { id: 'blood_sac', name: '血囊', search: 0.8, rolls: [2, 4], bias: 0.3, model: 'sac' },
  { id: 'sarcophagus', name: '石棺', search: 1.4, rolls: [3, 4], bias: 0.6, model: 'sarcophagus' },
  { id: 'mirage_shell', name: '蜃贝', search: 1.2, rolls: [2, 3], bias: 0.7, model: 'shell' },
  { id: 'spirit_locker', name: '锁灵柜', search: 1.3, rolls: [3, 4], bias: 1, model: 'locker', lock: 'thunder' },
  { id: 'sword_case', name: '剑匣', search: 1.6, rolls: [2, 3], bias: 1.3, model: 'swordcase' },
  { id: 'jade_coffer', name: '玉函', search: 1.8, rolls: [2, 3], bias: 1.7, model: 'coffer', lock: 'light' },
  { id: 'stomach_vault', name: '噬宝胃囊', search: 1.7, rolls: [4, 5], bias: 1.4, model: 'stomach', lock: 'fire' },
  { id: 'treasure_vault', name: '秘藏宝龛', search: 2, rolls: [4, 6], bias: 2.3, model: 'vault' },
  { id: 'fallen_bag', name: '遗落灵囊', search: 0, rolls: [0, 0], bias: 0, model: 'bag' },          // 阵亡者留下，内容即时可见
  // 主世界宝箱（全房间共享一次）
  { id: 'chest_wild', name: '遗落宝箱', search: 0, rolls: [3, 4], bias: 0.2, model: 'chest_wood' },
  { id: 'chest_old', name: '古纹宝箱', search: 0, rolls: [4, 5], bias: 0.9, model: 'chest_iron' },
  { id: 'chest_boss', name: '界主宝箱', search: 0, rolls: [6, 8], bias: 1.6, model: 'chest_gold' },
];

export const MUTATORS: RealmMutator[] = [
  { id: 'fog', name: '雾锁', desc: '浓雾封路，视野大减；雾中藏宝，容器品质提升。', good: false },
  { id: 'gravity', name: '千钧', desc: '重力加剧：所有单位移速 -12%，灵师体力上限 -25%。', good: false },
  { id: 'manaflow', name: '灵潮', desc: '灵脉奔涌：灵力回复翻倍，幻技冷却 -15%。', good: true },
  { id: 'bloodlust', name: '嗜血', desc: '血气弥漫：所有单位伤害 +15%，并获得 8% 吸血。', good: false },
  { id: 'dream', name: '迷梦', desc: '每 40 秒掠过一阵梦潮，站着不动的一切都会沉睡片刻。', good: false },
  { id: 'bounty', name: '丰饶', desc: '每个容器额外多一格战利品。', good: true },
  { id: 'doubleraid', name: '群盗', desc: '夺宝者小队数量翻倍，他们身上的战利品也翻倍。', good: false },
  { id: 'surge', name: '元素暴走', desc: '元素反应强度 +60%；每隔片刻有失控的元素在你身边炸开。', good: false },
  { id: 'dark', name: '昏暗', desc: '天光尽灭，异兽在黑暗中移速 +15%；独占灵兽出现率翻倍。', good: false },
  { id: 'collapse', name: '急速崩塌', desc: '秘境时长 -25%，灵雾更早收缩；容器品质提升。', good: false },
  { id: 'runes', name: '灵纹激荡', desc: '灵纹刻印掉率 ×3，灵师伤害 +12%。', good: true },
  { id: 'glass', name: '琉璃之躯', desc: '所有单位承受的伤害 +30%。', good: false },
  { id: 'wardens', name: '守陵者', desc: '守卫生命 +60%，击败后必掉一件珍品。', good: false },
  { id: 'swarm', name: '兽潮', desc: '兽群来得更勤、数量 +60%，捕捉率 +10%。', good: false },
  { id: 'drought', name: '枯竭', desc: '治疗效果 -40%；秘宝出现率翻倍。', good: false },
  { id: 'swift', name: '巧手', desc: '搜索速度 +60%，所有封印失效。', good: true },
  { id: 'omen', name: '天眼', desc: '进入时显现所有秘藏宝龛与玉函的位置。', good: true },
  { id: 'pact', name: '灵契', desc: '捕捉率 +15%，来袭的兽群必带异变。', good: true },
];
