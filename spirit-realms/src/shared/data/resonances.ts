import type { CastAnim, Element, Family, Payload, Proc, ResonanceDef, SkillDef, SkillMod, SkillOp, SkillTag, StatMods, StatusApply, StatusId } from '../types';
/**
 * 共鸣与羁绊。统计范围为全阵 11 位。
 * - 元素/家族：同组只激活达到的最高一档，因此每档数据自含低档效果；双元素灵兽两边都计数。
 * - 羁绊：指定灵兽同时上阵即触发，可多组并存；combo 为 Z 键合体技。
 * mods 作用于全部幻技（含合体技），procs 为常驻触发器。
 */
const st = (id: StatusId, dur: number, chance?: number, power?: number, stack?: number): StatusApply => ({ id, dur, ...(chance !== undefined && { chance }), ...(power !== undefined && { power }), ...(stack !== undefined && { stack }) });
const hit = (power: number, o: Omit<Payload, 'power'> = {}): Payload => ({ power, ...o });
type Extra = Pick<ResonanceDef, 'mods' | 'slotMods' | 'procs'>;

// ───────────────────────── 元素共鸣 2 / 3 / 5 / 7 ─────────────────────────
const el = (e: Element, tiers: [string, string, string, StatMods, Extra?][]): ResonanceDef[] => tiers.map(([name, desc, life, stats, x], i) => ({ id: `el_${e}_${[2, 3, 5, 7][i]}`, name, desc, life, kind: 'element', need: { element: e, count: [2, 3, 5, 7][i] }, stats, ...x }));
const ember = (power: number, radius: number, dur: number): Proc => ({ on: 'reaction', icd: 1.5, desc: '触发元素反应后留下余烬', ops: [{ op: 'zone', at: 'origin', radius, dur, tick: 0.5, shape: 'flame', element: 'fire', payload: hit(power, { element: 'fire', gauge: 0.3, world: { heat: 0.4 } }) }] });
const tide = (heal: number, radius: number, icd: number): Proc => ({ on: 'cast', icd, desc: '施放幻技时荡开一圈治疗水纹', ops: [{ op: 'nova', at: 'self', radius, shape: 'drop', element: 'water', payload: hit(0, { heal, gauge: 0.3, element: 'water', world: { water: 0.25 } }) }] });
const crack = (power: number, radius: number): Proc => ({ on: 'crit', icd: 0.7, desc: '暴击时寒冰迸裂，冰屑四溅', ops: [{ op: 'nova', at: 'origin', radius, shape: 'shard', element: 'ice', payload: hit(power, { element: 'ice', gauge: 0.5, world: { mine: 1.2, chill: 0.4 } }) }] });
const strike = (power: number, count: number): Proc => ({ on: 'crit', icd: 1, desc: `暴击时引落 ${count} 道天雷`, ops: [{ op: 'proj', pattern: 'rain', at: 'origin', count, area: 2, speed: 40, radius: 0.8, dist: 14, shape: 'bolt', element: 'thunder', payload: hit(power, { element: 'thunder', gauge: 0.5, world: { charge: 1, mine: 0.8 } }) }] });
const gale = (power: number, count: number): Proc => ({ on: 'dash', icd: 1.2, desc: `位移时向四周甩出 ${count} 道风刃`, ops: [{ op: 'proj', pattern: 'ring', at: 'self', count, speed: 20, radius: 0.5, dist: 9, pierce: 2, shape: 'blade', element: 'wind', payload: hit(power, { element: 'wind', gauge: 0.3, world: { reap: 1, chop: 0.5, gust: 1 } }) }] });
const bramble = (root: number, heal: number): Proc => ({ on: 'hit', chance: 0.18, icd: 3, desc: '命中时有几率破土生出缠根，缚敌并疗愈友方', ops: [{ op: 'zone', at: 'origin', radius: 2.6, dur: 3, tick: 0.6, shape: 'vine', element: 'wood', payload: hit(0.12, { element: 'wood', gauge: 0.3, heal, status: [st('root', root, 0.4)], world: { grow: 10 } }) }] });
const beaconLight = (power: number, heal: number, icd: number): Proc => ({ on: 'hit', icd, desc: '命中时降下光柱：伤敌、疗友、照亮四周', ops: [{ op: 'nova', at: 'origin', radius: 3.2, shape: 'pillar', element: 'light', payload: hit(power, { element: 'light', gauge: 0.5, heal, world: { light: 2, grow: 10, reveal: 1 } }) }] });
const burn = (chance: number): SkillMod => ({ k: 'status', s: st('burn', 3, chance) });
const slow = (chance: number, power: number): SkillMod => ({ k: 'status', s: st('slow', 2, chance, power) });
const ELEMENTAL: ResonanceDef[] = [
  ...el('fire', [
    ['星火', '焰属性伤害 +10%。', '体内有一缕暖意，耐寒 +5 度。', { dmg_fire: 0.1, coldRes: 5 }],
    ['余烬', '焰属性伤害 +16%；触发元素反应后，原地留下灼烧敌人的余烬 5 秒。', '余烬能为熔炉与灶台添一把火；耐寒 +8 度。', { dmg_fire: 0.16, coldRes: 8 }, { procs: [ember(0.16, 2.2, 5)] }],
    ['炎脉', '焰属性伤害 +25%，反应强度 +12%；幻技 25% 概率点燃目标，余烬更旺。', '余烬范围更大、更热；耐寒 +12 度。', { dmg_fire: 0.25, reaction: 0.12, coldRes: 12 }, { mods: [burn(0.25)], procs: [ember(0.22, 2.8, 6)] }],
    ['焚天', '焰属性伤害 +36%，反应强度 +22%；幻技 45% 概率点燃目标并引发小爆，余烬燃成火海。', '焚天之火能把露天矿石直接烧得通红；耐寒 +20 度。', { dmg_fire: 0.36, reaction: 0.22, coldRes: 20 }, { mods: [burn(0.45), { k: 'blast', radius: 2, power: 0.2 }], procs: [ember(0.3, 3.6, 7)] }],
  ]),
  ...el('water', [
    ['涓流', '水属性伤害 +8%，治疗效果 +8%。', '耐热 +5 度，种植产量 +4%。', { dmg_water: 0.08, healing: 0.08, heatRes: 5, farm: 0.04 }],
    ['回澜', '水属性伤害 +12%，治疗效果 +14%，灵力回复 +12%；施放幻技时荡开治疗水纹。', '水纹所过，田垄自润；耐热 +8 度。', { dmg_water: 0.12, healing: 0.14, spRegen: 0.12, heatRes: 8, farm: 0.06 }, { procs: [tide(0.22, 5, 3)] }],
    ['沧浪', '水属性伤害 +20%，治疗效果 +22%，灵力回复 +20%；幻技持续时间 +12%，水纹更广。', '水纹能同时浇灌一整片田；种植产量 +12%。', { dmg_water: 0.2, healing: 0.22, spRegen: 0.2, heatRes: 12, farm: 0.12 }, { mods: [{ k: 'dur', mul: 1.12 }], procs: [tide(0.34, 7, 2.6)] }],
    ['归墟', '水属性伤害 +30%，治疗效果 +32%，灵力回复 +30%；幻技持续时间 +20%，并在命中处生出回卷的水涡。', '水涡会把散落的收成卷到一处；种植产量 +18%，耐热 +18 度。', { dmg_water: 0.3, healing: 0.32, spRegen: 0.3, heatRes: 18, farm: 0.18 }, { mods: [{ k: 'dur', mul: 1.2 }, { k: 'gravity', radius: 3.5, force: 0.8 }], procs: [tide(0.45, 9, 2.2)] }],
  ]),
  ...el('ice', [
    ['凝霜', '冰属性伤害 +8%，防御 +5%。', '耐热 +6 度，酷暑亦觉清凉。', { dmg_ice: 0.08, def: 0.05, heatRes: 6 }],
    ['覆雪', '冰属性伤害 +14%，防御 +8%；幻技 35% 概率使目标迟缓。', '耐热 +9 度；水面在幻技之下更易结冰成路。', { dmg_ice: 0.14, def: 0.08, heatRes: 9 }, { mods: [slow(0.35, 0.3), { k: 'world', mul: 1, add: { chill: 0.4 } }] }],
    ['碎玉', '冰属性伤害 +22%，防御 +12%；幻技 12% 概率冻结目标，暴击时寒冰迸裂伤及四周。', '迸裂的冰屑会敲落矿石；耐热 +13 度。', { dmg_ice: 0.22, def: 0.12, crit: 0.04, heatRes: 13 }, { mods: [slow(0.5, 0.35), { k: 'status', s: st('frozen', 1.4, 0.12) }, { k: 'world', mul: 1, add: { chill: 0.5 } }], procs: [crack(0.45, 2.6)] }],
    ['玄冬', '冰属性伤害 +32%，防御 +18%；幻技 20% 概率冻结目标，暴击时冰裂更盛，且能处决残敌。', '冰裂成片开采矿脉；耐热 +20 度。', { dmg_ice: 0.32, def: 0.18, crit: 0.07, critDmg: 0.15, heatRes: 20 }, { mods: [slow(0.7, 0.4), { k: 'status', s: st('frozen', 1.6, 0.2) }, { k: 'execute', v: 0.06 }, { k: 'world', mul: 1.1, add: { chill: 0.8 } }], procs: [crack(0.7, 3.6)] }],
  ]),
  ...el('thunder', [
    ['惊蛰', '雷属性伤害 +10%，暴击率 +3%。', '制作速度 +5%，机括闻雷而动。', { dmg_thunder: 0.1, crit: 0.03, craft: 0.05 }],
    ['连霆', '雷属性伤害 +15%，暴击率 +5%；幻技命中后电弧弹向 1 个邻近目标。', '电弧同样会劈开相邻的矿脉、击晕成群的鱼。', { dmg_thunder: 0.15, crit: 0.05, craft: 0.08 }, { mods: [{ k: 'chain', jumps: 1, power: 0.25 }] }],
    ['雷狱', '雷属性伤害 +24%，暴击率 +8%；电弧弹向 2 个目标，暴击时引落天雷。', '天雷为沿途机括充能；制作速度 +12%。', { dmg_thunder: 0.24, crit: 0.08, craft: 0.12 }, { mods: [{ k: 'chain', jumps: 2, power: 0.28 }], procs: [strike(0.6, 1)] }],
    ['天劫', '雷属性伤害 +35%，暴击率 +12%，暴击伤害 +20%；电弧弹向 3 个目标，暴击时引落双雷，冷却 -8%。', '所过之处蓄灵匣尽满；制作速度 +20%。', { dmg_thunder: 0.35, crit: 0.12, critDmg: 0.2, craft: 0.2 }, { mods: [{ k: 'chain', jumps: 3, power: 0.32 }, { k: 'cdr', mul: 0.92 }], procs: [strike(0.8, 2)] }],
  ]),
  ...el('wind', [
    ['清飔', '风属性伤害 +8%，移动速度 +5%。', '体力上限 +10%，远行不倦。', { dmg_wind: 0.08, move: 0.05, stamina: 0.1 }],
    ['逐风', '风属性伤害 +13%，移动速度 +8%；幻技射程 +12%。', '体力上限 +15%；掉落物更易被风送到手边。', { dmg_wind: 0.13, move: 0.08, stamina: 0.15 }, { mods: [{ k: 'range', mul: 1.12 }, { k: 'world', mul: 1, add: { gust: 0.4 } }] }],
    ['扶摇', '风属性伤害 +20%，移动速度 +12%；幻技射程 +18% 并自行寻敌，位移时甩出风刃。', '风刃沿途割草伐枝；体力上限 +22%。', { dmg_wind: 0.2, move: 0.12, stamina: 0.22 }, { mods: [{ k: 'range', mul: 1.18 }, { k: 'homing', v: 2 }, { k: 'world', mul: 1, add: { gust: 0.6 } }], procs: [gale(0.3, 6)] }],
    ['巽极', '风属性伤害 +30%，移动速度 +17%；幻技数量 +1、射程 +24%，位移时风刃成环。', '一次穿行便是一次收割；体力上限 +35%，采集效率 +10%。', { dmg_wind: 0.3, move: 0.17, stamina: 0.35, harvest: 0.1 }, { mods: [{ k: 'range', mul: 1.24 }, { k: 'multi', add: 1 }, { k: 'homing', v: 3 }, { k: 'world', mul: 1, add: { gust: 0.8 } }], procs: [gale(0.42, 10)] }],
  ]),
  ...el('wood', [
    ['萌蘖', '木属性伤害 +8%，每秒回复 0.2% 生命。', '种植产量 +6%。', { dmg_wood: 0.08, regen: 0.002, farm: 0.06 }],
    ['葱茏', '木属性伤害 +12%，每秒回复 0.35% 生命；幻技附带催生之力。', '幻技落处作物拔节；种植产量 +11%。', { dmg_wood: 0.12, regen: 0.0035, farm: 0.11 }, { mods: [{ k: 'world', mul: 1, add: { grow: 8 } }] }],
    ['森罗', '木属性伤害 +20%，每秒回复 0.5% 生命；命中时有几率生出缠根，缚敌疗友。', '种植产量 +18%，幻技催熟更强。', { dmg_wood: 0.2, regen: 0.005, farm: 0.18 }, { mods: [{ k: 'world', mul: 1.1, add: { grow: 14 } }], procs: [bramble(1.2, 0.1)] }],
    ['建木', '木属性伤害 +30%，每秒回复 0.7% 生命；施放处立起建木虚影，代你施放幻技；缠根更盛，并汲取生命。', '建木虚影会一直照看田地；种植产量 +28%。', { dmg_wood: 0.3, regen: 0.007, farm: 0.28 }, { mods: [{ k: 'world', mul: 1.15, add: { grow: 22 } }, { k: 'totem', dur: 6, interval: 2.4, power: 0.16 }, { k: 'leech', v: 0.04 }], procs: [bramble(1.6, 0.16)] }],
  ]),
  ...el('rock', [
    ['磐石', '岩属性伤害 +8%，防御 +8%。', '采集效率 +6%。', { dmg_rock: 0.08, def: 0.08, harvest: 0.06 }],
    ['叠嶂', '岩属性伤害 +12%，防御 +13%；施放幻技时披上一层石肤护盾。', '采集效率 +10%；幻技能顺手修补墙垣。', { dmg_rock: 0.12, def: 0.13, harvest: 0.1 }, { mods: [{ k: 'guard', shield: 0.35 }, { k: 'world', mul: 1, add: { mend: 0.8 } }] }],
    ['镇岳', '岩属性伤害 +20%，防御 +19%，受到伤害 -5%；护盾更厚，幻技 10% 概率震晕目标。', '采集效率 +16%，修缮更快。', { dmg_rock: 0.2, def: 0.19, dmgTaken: -0.05, harvest: 0.16 }, { mods: [{ k: 'guard', shield: 0.55 }, { k: 'status', s: st('stun', 0.8, 0.1) }, { k: 'world', mul: 1, add: { mend: 1.5, mine: 0.4 } }] }],
    ['坤舆', '岩属性伤害 +30%，防御 +27%，受到伤害 -9%；幻技范围 +14%、命中爆裂，护盾如山。', '大地听凭差遣：采集效率 +25%，幻技可开山整地。', { dmg_rock: 0.3, def: 0.27, dmgTaken: -0.09, harvest: 0.25 }, { mods: [{ k: 'guard', shield: 0.8 }, { k: 'area', mul: 1.14 }, { k: 'blast', radius: 2.2, power: 0.22 }, { k: 'status', s: st('stun', 0.9, 0.15) }, { k: 'world', mul: 1.15, add: { mend: 2.5, mine: 0.8, till: 0.6 } }] }],
  ]),
  ...el('shadow', [
    ['薄暮', '影属性伤害 +10%。', '机缘 +4%，暗处之物易入眼。', { dmg_shadow: 0.1, luck: 0.04 }],
    ['幽隐', '影属性伤害 +15%，暴击率 +4%；位移后隐入暗影 1.2 秒，破隐一击必定暴击。', '隐匿时野兽难以察觉，便于近身投契；机缘 +6%。', { dmg_shadow: 0.15, crit: 0.04, luck: 0.06 }, { procs: [{ on: 'dash', icd: 7, desc: '位移后隐匿 1.2 秒', ops: [{ op: 'buff', who: 'self', id: 'res_shadow', name: '幽隐', dur: 1.2, status: [st('stealth', 1.2)], shape: 'smoke' }] }] }],
    ['夜行', '影属性伤害 +23%，暴击率 +7%；幻技汲取 4% 伤害为生命，并处决生命低于 5% 的敌人；隐匿延长至 1.8 秒。', '机缘 +10%，幻技可揭开隐藏机关。', { dmg_shadow: 0.23, crit: 0.07, luck: 0.1 }, { mods: [{ k: 'leech', v: 0.04 }, { k: 'execute', v: 0.05 }, { k: 'world', mul: 1, add: { reveal: 0.5 } }], procs: [{ on: 'dash', icd: 6, desc: '位移后隐匿 1.8 秒', ops: [{ op: 'buff', who: 'self', id: 'res_shadow', name: '夜行', dur: 1.8, status: [st('stealth', 1.8)], shape: 'smoke' }] }] }],
    ['永夜', '影属性伤害 +34%，暴击率 +10%；影子化作分身同步施放，汲取与处决更狠；隐匿延长至 2.4 秒。', '影子也会帮忙采集；机缘 +16%。', { dmg_shadow: 0.34, crit: 0.1, luck: 0.16 }, { mods: [{ k: 'leech', v: 0.06 }, { k: 'execute', v: 0.07 }, { k: 'clone', power: 0.2, dur: 5 }, { k: 'world', mul: 1, add: { reveal: 0.8 } }], procs: [{ on: 'dash', icd: 5, desc: '位移后隐匿 2.4 秒', ops: [{ op: 'buff', who: 'self', id: 'res_shadow', name: '永夜', dur: 2.4, status: [st('stealth', 2.4)], shape: 'smoke' }] }] }],
  ]),
  ...el('light', [
    ['晨曦', '光属性伤害 +8%，治疗效果 +6%。', '经验 +4%，身周微有光亮。', { dmg_light: 0.08, healing: 0.06, xp: 0.04 }],
    ['朗照', '光属性伤害 +13%，治疗效果 +10%；幻技 30% 概率照出目标破绽。', '幻技自带光照，夜间作物亦能生长；经验 +6%。', { dmg_light: 0.13, healing: 0.1, xp: 0.06 }, { mods: [{ k: 'status', s: st('mark', 4, 0.3) }, { k: 'world', mul: 1, add: { light: 0.6 } }] }],
    ['大光明', '光属性伤害 +21%，治疗效果 +16%；命中时降下光柱，伤敌、疗友、照亮四周。', '光柱驱散夜色、显出藏物；经验 +9%。', { dmg_light: 0.21, healing: 0.16, xp: 0.09, crit: 0.03 }, { mods: [{ k: 'status', s: st('mark', 5, 0.4) }, { k: 'world', mul: 1, add: { light: 1 } }], procs: [beaconLight(0.5, 0.2, 4)] }],
    ['曜天', '光属性伤害 +31%，治疗效果 +25%；光柱愈发频繁，幻技额外弹射 1 次并凝出光盾。', '白昼随身而行，农事不分昼夜；经验 +14%。', { dmg_light: 0.31, healing: 0.25, xp: 0.14, crit: 0.06 }, { mods: [{ k: 'status', s: st('mark', 6, 0.5) }, { k: 'bounce', add: 1 }, { k: 'guard', shield: 0.4 }, { k: 'world', mul: 1.1, add: { light: 1.6, reveal: 0.6 } }], procs: [beaconLight(0.75, 0.32, 2.6)] }],
  ]),
  {
    id: 'all_elements', name: '万象归一', kind: 'element', need: { count: 9 },
    desc: '九元素齐聚：全元素伤害 +12%，反应强度 +40%；触发元素反应后，日、月、星三枚异色灵珠自天而降；幻技冷却 -6%。',
    life: '天地间再无你不能取用之物：采集、种植、制作、牧养各 +12%，幻技的生活作用 +25%。',
    stats: { dmgDealt: 0.12, reaction: 0.4, harvest: 0.12, farm: 0.12, craft: 0.12, ranch: 0.12 },
    mods: [{ k: 'cdr', mul: 0.94 }, { k: 'world', mul: 1.25 }],
    procs: [{ on: 'reaction', icd: 2.5, desc: '触发元素反应后，三枚异色灵珠自天而降', ops: [{ op: 'proj', pattern: 'rain', at: 'origin', count: 1, area: 2, speed: 26, radius: 1, dist: 14, shape: 'sun', element: 'light', payload: hit(0.5, { element: 'light' }) }, { op: 'proj', pattern: 'rain', at: 'origin', count: 1, area: 2, speed: 26, radius: 1, dist: 14, delay: 0.3, shape: 'moon', element: 'shadow', payload: hit(0.5, { element: 'shadow' }) }, { op: 'proj', pattern: 'rain', at: 'origin', count: 1, area: 2, speed: 26, radius: 1, dist: 14, delay: 0.6, shape: 'star', element: 'thunder', payload: hit(0.5, { element: 'thunder' }) }] }],
  },
];

// ───────────────────────── 家族共鸣 2 / 4 / 6 ─────────────────────────
const fam = (f: Family, tiers: [string, string, string, StatMods, Extra?][]): ResonanceDef[] => tiers.map(([name, desc, life, stats, x], i) => ({ id: `fam_${f}_${[2, 4, 6][i]}`, name, desc, life, kind: 'family', need: { family: f, count: [2, 4, 6][i] }, stats, ...x }));
const FAMILIAL: ResonanceDef[] = [
  ...fam('beast', [
    ['合群', '攻击 +5%，生命 +5%。', '随行灵兽强度 +5%。', { atk: 0.05, hp: 0.05, companion: 0.05 }],
    ['狼奔', '攻击 +9%，生命 +8%，移动速度 +5%。', '随行灵兽强度 +12%，采集时更卖力。', { atk: 0.09, hp: 0.08, move: 0.05, companion: 0.12, harvest: 0.06 }],
    ['百兽率舞', '攻击 +14%，生命 +13%，移动速度 +8%；击杀时发出兽吼，自身与随行获得神力 8 秒。', '随行灵兽强度 +22%，牧养产出 +10%。', { atk: 0.14, hp: 0.13, move: 0.08, companion: 0.22, harvest: 0.1, ranch: 0.1 }, { procs: [{ on: 'kill', icd: 6, desc: '击杀时兽吼鼓舞全队', ops: [{ op: 'buff', at: 'self', who: 'allies', radius: 12, dur: 8, id: 'res_beast', name: '兽吼', status: [st('might', 8)], shape: 'wave' }] }] }],
  ]),
  ...fam('bird', [
    ['比翼', '移动速度 +4%，暴击率 +3%。', '体力上限 +8%，滑翔更从容。', { move: 0.04, crit: 0.03, stamina: 0.08 }],
    ['雁阵', '移动速度 +7%，暴击率 +5%；幻技射程 +12%。', '体力上限 +15%，机缘 +4%。', { move: 0.07, crit: 0.05, stamina: 0.15, luck: 0.04 }, { mods: [{ k: 'range', mul: 1.12 }] }],
    ['百鸟朝凤', '移动速度 +10%，暴击率 +8%；幻技数量 +1、射程 +18% 并自行寻敌。', '体力上限 +25%，机缘 +8%；从高处俯瞰，万物尽收眼底。', { move: 0.1, crit: 0.08, stamina: 0.25, luck: 0.08 }, { mods: [{ k: 'multi', add: 1 }, { k: 'range', mul: 1.18 }, { k: 'homing', v: 2.5 }] }],
  ]),
  ...fam('scale', [
    ['潜鳞', '防御 +7%，生命 +4%。', '冷热皆有鳞甲相隔：耐热、耐寒各 +4 度。', { def: 0.07, hp: 0.04, heatRes: 4, coldRes: 4 }],
    ['蜕甲', '防御 +12%，生命 +8%，受到伤害 -4%；受击时 20% 概率蜕去旧甲，化作护盾。', '耐热、耐寒各 +8 度。', { def: 0.12, hp: 0.08, dmgTaken: -0.04, heatRes: 8, coldRes: 8 }, { procs: [{ on: 'hurt', chance: 0.2, icd: 6, desc: '受击时蜕甲成盾', ops: [{ op: 'buff', who: 'self', id: 'res_scale', name: '蜕甲', dur: 5, shield: 1.2, shape: 'crystal' }] }] }],
    ['化龙', '防御 +18%，生命 +13%，受到伤害 -7%；幻技威力 +12%、范围 +10%，蜕甲更频。', '耐热、耐寒各 +14 度，真气积攒 +15%。', { def: 0.18, hp: 0.13, dmgTaken: -0.07, heatRes: 14, coldRes: 14, ultGain: 0.15 }, { mods: [{ k: 'power', mul: 1.12 }, { k: 'area', mul: 1.1 }], procs: [{ on: 'hurt', chance: 0.3, icd: 4.5, desc: '受击时蜕甲成盾', ops: [{ op: 'buff', who: 'self', id: 'res_scale', name: '化龙', dur: 6, shield: 1.8, shape: 'dragon' }] }] }],
  ]),
  ...fam('bug', [
    ['振翅', '灵力回复 +8%，暴击率 +2%。', '传粉之功：种植产量 +5%。', { spRegen: 0.08, crit: 0.02, farm: 0.05 }],
    ['虫鸣', '灵力回复 +14%，暴击率 +4%；幻技灵力消耗 -10%，25% 概率使目标中毒。', '种植产量 +10%，制作速度 +5%。', { spRegen: 0.14, crit: 0.04, farm: 0.1, craft: 0.05 }, { mods: [{ k: 'cost', mul: 0.9 }, { k: 'status', s: st('poison', 4, 0.25) }] }],
    ['万蛊噬心', '灵力回复 +22%，暴击率 +6%；幻技消耗 -16%，毒性层层相叠，命中后迸出 2 枚蛊虫。', '种植产量 +16%，制作速度 +10%。', { spRegen: 0.22, crit: 0.06, farm: 0.16, craft: 0.1 }, { mods: [{ k: 'cost', mul: 0.84 }, { k: 'status', s: st('poison', 5, 0.45, undefined, 2) }, { k: 'split', count: 2, power: 0.22 }] }],
  ]),
  ...fam('plant', [
    ['同根', '每秒回复 0.2% 生命，治疗效果 +6%。', '种植产量 +10%。', { regen: 0.002, healing: 0.06, farm: 0.1 }],
    ['连枝', '每秒回复 0.4% 生命，治疗效果 +12%；幻技附带催生之力。', '种植产量 +18%，采集效率 +6%。', { regen: 0.004, healing: 0.12, farm: 0.18, harvest: 0.06 }, { mods: [{ k: 'world', mul: 1.1, add: { grow: 10, water: 0.1 } }] }],
    ['百草丰茂', '每秒回复 0.6% 生命，治疗效果 +20%；幻技持续时间 +15%，采尽或收割处药香四溢，疗愈友方。', '种植产量 +30%，采集效率 +12%。', { regen: 0.006, healing: 0.2, farm: 0.3, harvest: 0.12 }, { mods: [{ k: 'world', mul: 1.2, add: { grow: 18, water: 0.2 } }, { k: 'dur', mul: 1.15 }], procs: [{ on: 'harvest', icd: 1.5, desc: '采集时药香疗愈友方并催熟四周', ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'petal', element: 'wood', payload: hit(0, { heal: 0.2, gauge: 0, world: { grow: 15 } }) }] }] }],
  ]),
  ...fam('aqua', [
    ['游鳞', '灵力强度 +5%，灵力上限 +6%。', '耐热 +4 度。', { spi: 0.05, sp: 0.06, heatRes: 4 }],
    ['潮信', '灵力强度 +9%，灵力上限 +10%，灵力回复 +12%；幻技冷却 -5%。', '耐热 +8 度，牧养产出 +6%。', { spi: 0.09, sp: 0.1, spRegen: 0.12, heatRes: 8, ranch: 0.06 }, { mods: [{ k: 'cdr', mul: 0.95 }] }],
    ['龙宫夜宴', '灵力强度 +14%，灵力上限 +16%，灵力回复 +22%；幻技冷却 -9%，命中后弹射 1 次。', '耐热 +12 度，牧养产出 +12%，机缘 +6%。', { spi: 0.14, sp: 0.16, spRegen: 0.22, heatRes: 12, ranch: 0.12, luck: 0.06 }, { mods: [{ k: 'cdr', mul: 0.91 }, { k: 'bounce', add: 1 }] }],
  ]),
  ...fam('spirit', [
    ['通灵', '灵力强度 +6%，真气积攒 +6%。', '机缘 +3%。', { spi: 0.06, ultGain: 0.06, luck: 0.03 }],
    ['夜宴', '灵力强度 +11%，真气积攒 +12%；幻技汲取 3% 伤害为生命。', '机缘 +6%，捕捉率 +3%。', { spi: 0.11, ultGain: 0.12, luck: 0.06, capture: 0.03 }, { mods: [{ k: 'leech', v: 0.03 }] }],
    ['万灵朝宗', '灵力强度 +17%，真气积攒 +22%；幻技汲取 5% 伤害，并以 18% 威力自行回响一次。', '机缘 +10%，捕捉率 +6%。', { spi: 0.17, ultGain: 0.22, luck: 0.1, capture: 0.06 }, { mods: [{ k: 'leech', v: 0.05 }, { k: 'echo', times: 1, delay: 0.6, power: 0.18 }] }],
  ]),
  ...fam('mech', [
    ['咬合', '冷却缩减 +3%，防御 +4%。', '制作速度 +10%。', { cdr: 0.03, def: 0.04, craft: 0.1 }],
    ['传动', '冷却缩减 +5%，防御 +7%；连续施放同一幻技时威力渐增。', '制作速度 +18%，采集效率 +6%。', { cdr: 0.05, def: 0.07, craft: 0.18, harvest: 0.06 }, { mods: [{ k: 'ramp', per: 0.03, max: 6 }] }],
    ['天工', '冷却缩减 +8%，防御 +11%；威力渐增更快，12% 概率返还冷却与灵力。', '制作速度 +32%，采集效率 +12%。', { cdr: 0.08, def: 0.11, craft: 0.32, harvest: 0.12 }, { mods: [{ k: 'ramp', per: 0.05, max: 6 }, { k: 'refund', chance: 0.12 }] }],
  ]),
];

// ───────────────────────── 羁绊 ─────────────────────────
type ComboIn = { name: string; el: Element; tags: SkillTag[]; cd: number; cost: number; anim: CastAnim; cast?: number; desc: string; life: string; ops: SkillOp[] };
const bond = (id: string, name: string, species: string[], desc: string, life: string, x: { stats?: StatMods; combo?: ComboIn } & Extra): ResonanceDef => {
  const { combo, ...rest } = x; const r: ResonanceDef = { id, name, desc, life, kind: 'bond', need: { species }, ...rest };
  if (combo) { const { el: element, ...c } = combo; r.combo = { id: `combo.${id}`, element, cast: 0.45, ...c } satisfies SkillDef; }
  return r;
};
/** 仅作用于生活侧的一圈：不伤敌、不附着 */
const tend = (radius: number, world: Payload['world'], o: Partial<Extract<SkillOp, { op: 'nova' }>> = {}): SkillOp => ({ op: 'nova', at: 'self', radius, ...o, payload: { power: 0, gauge: 0, world, ...o.payload } });
const BONDS: ResonanceDef[] = [
  // ── 生活向合体技 ──
  bond('guanghan', '广寒捣药', ['mossbun', 'frostowl'], '月宫玉兔与守夜寒鸮共守一轮冷月：治疗效果 +12%，灵力回复 +10%。', '种植产量 +8%；合体技洒下玄霜灵药，群疗并催熟整片田地。', {
    stats: { healing: 0.12, spRegen: 0.1, farm: 0.08 },
    combo: { name: '玄霜灵药', el: 'wood', tags: ['heal', 'zone', 'life'], cd: 60, cost: 30, anim: 'raise', desc: '明月悬顶 8 秒，药霜如雪：16 米内友方每秒大量回复并解除减益，踏入其中的敌人被寒意迟滞。', life: '药霜落处，作物累计催熟约四分钟并保持湿润，夜里也照长不误。', ops: [{ op: 'special', id: 'cleanse', at: 'self', radius: 16, power: 1, shape: 'moon' }, { op: 'zone', at: 'self', radius: 16, dur: 8, tick: 1, follow: true, shape: 'moon', payload: hit(0.15, { heal: 0.7, gauge: 0.3, status: [st('slow', 1.5, 1, 0.4)], world: { grow: 28, water: 0.2, light: 1 } }) }] },
  }),
  bond('wugu', '五谷丰登', ['pinwheel', 'windkoi'], '风车与游鲤同乘一阵好风：移动速度 +5%，风属性伤害 +8%。', '种植产量 +12%；合体技一口气收尽四野并当场补种。', {
    stats: { move: 0.05, dmg_wind: 0.08, farm: 0.12 },
    combo: { name: '金风报岁', el: 'wind', tags: ['area', 'life'], cd: 50, cost: 28, anim: 'spin', desc: '金色大风自脚下卷起，三度席卷 18 米，把敌人抛起并推离。', life: '成熟作物尽数收割、吹回脚边；随后自动播下背包中的种子，再落一场细雨润苗。', ops: [...[0, 0.5, 1].map((delay): SkillOp => ({ op: 'nova', at: 'self', delay, radius: 18, shape: 'tornado', payload: hit(0.9, { knock: 2, lift: 1, gauge: 0.6, world: { reap: 4, gust: 4 } }) })), { op: 'special', id: 'magnet', at: 'self', radius: 20, power: 0.2, delay: 1.3, shape: 'leaf' }, { op: 'special', id: 'sow', at: 'self', radius: 18, delay: 1.8, shape: 'seed' }, tend(18, { water: 0.8, grow: 30 }, { delay: 2.3, shape: 'drop', element: 'water' })] },
  }),
  bond('luhuo', '炉火纯青', ['magmole', 'furnagolem'], '地心鼹引来岩浆，炉心傀掌握火候：焰属性伤害 +10%，防御 +6%。', '制作速度 +12%；合体技开采并当场熔炼四周矿石。', {
    stats: { dmg_fire: 0.1, def: 0.06, craft: 0.12 },
    combo: { name: '地火明夷', el: 'rock', tags: ['area', 'zone', 'life'], cd: 60, cost: 34, anim: 'smash', desc: '一拳贯地，地火循矿脉奔涌：14 米内岩震与火浪交替八重，岩火相激处处熔炸，最后化作熔池灼烧 6 秒。', life: '范围内矿脉受岩火交攻，当场崩解并直接流出金属锭；炉灶同时烧到最旺。', ops: [...[0, 1, 2, 3, 4, 5, 6, 7].map((i): SkillOp => i % 2 ? { op: 'nova', at: 'self', delay: i * 0.22, radius: 14, shape: 'flame', element: 'fire', payload: hit(0.34, { element: 'fire', gauge: 1, world: { heat: 3 } }) } : { op: 'nova', at: 'self', delay: i * 0.22, radius: 14, shape: 'rock', payload: hit(0.4, { lift: i ? 0.4 : 1.2, gauge: 1, world: { mine: 0.4 } }) }), { op: 'zone', at: 'self', delay: 1.8, radius: 12, dur: 6, tick: 0.5, shape: 'flame', element: 'fire', payload: hit(0.28, { element: 'fire', gauge: 0.6, world: { heat: 2 } }) }, { op: 'special', id: 'magnet', at: 'self', radius: 16, power: 0.2, delay: 2.2, shape: 'spark' }] },
  }),
  bond('queqiao', '鹊桥仙', ['auroray', 'thunderlark'], '灵雀衔来极光，一夕成桥：移动速度 +6%，光、雷属性伤害 +6%。', '体力上限 +12%；合体技铺出横跨深谷的长桥。', {
    stats: { move: 0.06, dmg_light: 0.06, dmg_thunder: 0.06, stamina: 0.12 },
    combo: { name: '银汉迢迢', el: 'light', tags: ['terrain', 'heal', 'move'], cd: 40, cost: 24, anim: 'raise', desc: '星河自足下铺展成桥，桥上友方加速并持续回复；雀群沿桥掠过，击穿来犯之敌。', life: '朝瞄准方向架起约五十米的极光长桥，留存 90 秒，可越海、跨谷、登浮岛，全队皆可通行。', ops: [{ op: 'platform', kind: 'light', radius: 2.6, dur: 90, count: 16, range: 50, shape: 'star' }, { op: 'buff', who: 'allies', radius: 20, dur: 12, id: 'combo_queqiao', name: '鹊桥', stats: { move: 0.35 }, status: [st('regen', 12), st('feather', 12)] }, { op: 'proj', count: 7, spread: 0.35, speed: 30, radius: 0.6, dist: 44, pierce: 9, homing: 2, delay: 0.3, shape: 'bird', payload: hit(0.8, { infuse: [{ element: 'thunder', gauge: 0.6 }] }) }] },
  }),
  bond('yunteng', '云腾致雨', ['dewmoth', 'cloudsheep'], '云腾致雨，露结为霜：水属性伤害 +8%，治疗效果 +8%。', '种植产量 +10%；合体技唤来覆盖整个世界的灵雨。', {
    stats: { dmg_water: 0.08, healing: 0.08, farm: 0.1 },
    combo: { name: '甘霖普降', el: 'water', tags: ['zone', 'heal', 'life'], cd: 90, cost: 34, anim: 'raise', desc: '云海压境，灵雨倾盆：20 米内敌人被浇透迟滞，友方沐雨回复 10 秒。', life: '整个世界下起 120 秒灵雨，所有露天田地自行湿润；脚下田垄当场浇透。', ops: [{ op: 'special', id: 'weather', arg: 'spiritrain', dur: 120, at: 'self', shape: 'cloud' }, tend(20, { water: 1, chill: 1 }, { shape: 'drop' }), { op: 'zone', at: 'self', radius: 20, dur: 10, tick: 1, follow: true, shape: 'cloud', payload: hit(0.2, { heal: 0.35, gauge: 0.8, status: [st('slow', 1.5, 1, 0.25)], world: { water: 0.4, grow: 12 } }) }] },
  }),
  bond('hepu', '合浦珠还', ['pearlclam', 'mimicchest'], '珠贝念旧，宝匣贪新，失物终将归来：机缘 +15%。', '采集效率 +8%；合体技照出藏宝，并把远处失散之物唤回手边。', {
    stats: { luck: 0.15, harvest: 0.08 },
    combo: { name: '珠光照海', el: 'light', tags: ['area', 'buff', 'life'], cd: 60, cost: 26, anim: 'raise', desc: '宝珠升空，光照百步：照出隐匿之敌并标记破绽，溢出的珠光凝成 6 枚追敌明珠。', life: '显出四十米内的宝箱、稀有灵兽与隐藏机关 40 秒，周围掉落物尽数飞回，30 秒内鸿运当头。', ops: [{ op: 'special', id: 'scan', at: 'self', radius: 40, dur: 40, shape: 'sun' }, { op: 'special', id: 'magnet', at: 'self', radius: 40, power: 0.2, delay: 0.4, shape: 'coin' }, { op: 'buff', who: 'allies', radius: 20, dur: 30, id: 'combo_hepu', name: '珠还', status: [st('lucky', 30, undefined, undefined, 2)] }, { op: 'orbit', count: 6, radius: 2.4, dur: 3, speed: 5, shape: 'orb', payload: hit(0.3), release: [{ op: 'proj', count: 6, spread: 2.4, speed: 18, radius: 0.45, dist: 26, homing: 6, shape: 'orb', payload: hit(1, { world: { reveal: 2, light: 1 } }) }] }] },
  }),
  bond('paoying', '如梦幻泡影', ['bubblefin', 'dreamtapir'], '一切有为法，如梦幻泡影：水、影属性伤害 +7%。', '捕捉率 +8%；合体技让兽群安然入梦，并接连结契。', {
    stats: { dmg_water: 0.07, dmg_shadow: 0.07, capture: 0.08 },
    combo: { name: '一枕黄粱', el: 'water', tags: ['control', 'life'], cd: 75, cost: 32, anim: 'channel', desc: '梦泡漫天，14 米内敌人沉睡 5 秒；梦中所受之伤，醒来时一并清算。', life: '野兽被梦泡托起、放下戒心，随后对其中最虚弱的三只依次尝试结契（成功率 +18%）。', ops: [{ op: 'special', id: 'dream', at: 'self', radius: 14, dur: 5, power: 0.2, shape: 'bubble' }, tend(14, { lure: 4 }, { shape: 'bubble' }), { op: 'proj', pattern: 'rain', at: 'self', count: 8, area: 12, speed: 9, radius: 1.2, dist: 9, shape: 'bubble', payload: hit(0.35, { status: [st('float', 1.2, 0.5)], world: { lure: 1, gust: 1 } }) }, ...[1.2, 2.2, 3.2].map((delay): SkillOp => ({ op: 'special', id: 'capture', at: 'self', radius: 14, power: 0.18, delay, shape: 'bubble' }))] },
  }),
  bond('muniu', '木牛流马', ['pebblehog', 'gearmouse'], '石豚拉磨，齿轮推车：防御 +8%，冷却缩减 +4%。', '采集效率 +12%；合体技把远处矿石与货物隔空搬来。', {
    stats: { def: 0.08, cdr: 0.04, harvest: 0.12 },
    combo: { name: '千里馈粮', el: 'rock', tags: ['area', 'control', 'life'], cd: 45, cost: 26, anim: 'raise', desc: '无形辎队自四方奔来，三度把 24 米内敌人拖拽到身前，末了重重碾过。', life: '四十米内的掉落物全数送到脚边，途经的矿脉被连续采掘，抵得上一整天往返。', ops: [...[0, 0.7, 1.4].map((delay): SkillOp => ({ op: 'special', id: 'magnet', at: 'self', radius: 24, power: 1.2, delay, shape: 'gear' })), { op: 'nova', at: 'self', radius: 7, delay: 2, shape: 'boulder', payload: hit(2.6, { lift: 1.5, status: [st('stun', 1.2)], world: { mine: 5, till: 1 } }) }, { op: 'special', id: 'magnet', at: 'self', radius: 40, power: 0.2, delay: 2.4, shape: 'gear' }] },
  }),
  bond('butian', '炼石补天', ['glassscarab', 'jadeserpent'], '琉璃为石，玉螭为炉，天漏亦可补：防御 +7%，治疗效果 +10%。', '制作速度 +8%；合体技瞬间修复大片建筑并加固。', {
    stats: { def: 0.07, healing: 0.1, craft: 0.08 },
    combo: { name: '五色石', el: 'light', tags: ['guard', 'heal', 'life'], cd: 70, cost: 30, anim: 'raise', desc: '五色灵石自天而降：友方得厚盾与坚守，18 米内敌人被落石砸中。', life: '瞬间修满 26 米内全部建筑的破损，并净化被侵蚀的机关。', ops: [{ op: 'buff', who: 'allies', radius: 18, dur: 12, id: 'combo_butian', name: '五色石', shield: 3.2, status: [st('fortify', 12, undefined, undefined, 2)], shape: 'prism' }, tend(26, { mend: 80, light: 2 }, { shape: 'prism' }), { op: 'special', id: 'cleanse', at: 'self', radius: 18, power: 1.5, shape: 'prism' }, { op: 'proj', pattern: 'rain', at: 'self', count: 10, area: 14, speed: 24, radius: 1.3, dist: 16, delay: 0.3, shape: 'crystal', payload: hit(0.9, { knock: 1, infuse: [{ element: 'water', gauge: 0.5 }], world: { mend: 6, light: 1, grow: 8 } }) }] },
  }),
  bond('longmen', '鱼跃龙门', ['windkoi', 'frostwyrm'], '一鲤逆流三千尺，烛龙衔门相候：暴击伤害 +12%，风、冰属性伤害 +6%。', '机缘 +6%；合体技令整片水域的鱼群跃入囊中。', {
    stats: { critDmg: 0.12, dmg_wind: 0.06, dmg_ice: 0.06, luck: 0.06 },
    combo: { name: '龙门三叠浪', el: 'water', tags: ['proj', 'area', 'life'], cd: 45, cost: 28, anim: 'leap', desc: '踏浪腾空，三重巨浪依次向前推去，浪头化龙，一叠重于一叠。', life: '二十米内的鱼群受龙门之召接连跃起，自行落到脚边；巨浪所经田地一并灌透。', ops: [{ op: 'launch', up: 4, glide: 3, allies: 6 }, ...[0.2, 0.8, 1.4].map((delay, i): SkillOp => ({ op: 'proj', count: 1, speed: 16, radius: 2.4 + i * 0.5, dist: 26, pierce: 40, grow: 0.03, delay, shape: i === 2 ? 'dragon' : 'wave', payload: hit(1.2 + i * 0.5, { knock: 2.5, lift: 0.8, gauge: 1, world: { water: 0.8, reap: 4, charge: 2 } }) })), ...[0.6, 1.4].map((delay): SkillOp => tend(20, { reap: 5, charge: 5 }, { delay, shape: 'fish' })), { op: 'special', id: 'magnet', at: 'self', radius: 24, power: 0.2, delay: 1.9, shape: 'fish' }] },
  }),
  bond('kumu', '枯木逢春', ['verdantstag', 'lanternfungus'], '鹿王的角上落了一朵幽荧：每秒回复 0.4% 生命，木属性伤害 +8%。', '种植产量 +14%；合体技令枯田一夕返青。', {
    stats: { regen: 0.004, dmg_wood: 0.08, farm: 0.14 },
    combo: { name: '一夜春风', el: 'wood', tags: ['zone', 'heal', 'life'], cd: 70, cost: 30, anim: 'smash', desc: '鹿角顿地，枯荣倒转：16 米内敌人被春根缠住并持续流失生机，生机尽归友方。', life: '范围内作物直接催熟约五分钟，被采尽的树木草丛有八处当场重新长出；若没有这么多枯株，便另生青灵草补足八数。', ops: [tend(16, { grow: 200, water: 0.6 }, { shape: 'petal' }), { op: 'zone', at: 'self', radius: 16, dur: 6, tick: 0.75, shape: 'vine', payload: hit(0.4, { leech: 0.3, heal: 0.25, gauge: 0.5, status: [st('root', 0.9, 0.35)], world: { grow: 14 } }) }, { op: 'special', id: 'sprout', arg: 'herb_spirit', regrow: true, at: 'self', radius: 16, count: 8, dur: 90, delay: 0.8, shape: 'mushroom' }, { op: 'special', id: 'revive', at: 'self', radius: 16, power: 0.4, delay: 1, shape: 'petal' }] },
  }),
  bond('luyang', '鲁阳挥戈', ['clockowl', 'swordspirit'], '鲁阳公挥戈，日为之退三舍：冷却缩减 +5%，攻击 +5%。', '采集效率 +10%；合体技拨回日影，令采尽的山林矿脉复原。', {
    stats: { cdr: 0.05, atk: 0.05, harvest: 0.1 },
    combo: { name: '日返三舍', el: 'light', tags: ['control', 'area', 'life'], cd: 80, cost: 34, anim: 'slash', desc: '一戈挥出，日影倒转：18 米内敌人与飞矢静止 2.5 秒，待时光复流，万千古剑同时落下。', life: '拨回日影，使 20 米内采尽的资源点复原多达 24 处；其余幻技的冷却亦有几率一并清空。', ops: [{ op: 'special', id: 'timestop', at: 'self', radius: 18, dur: 2.5, shape: 'clock' }, { op: 'special', id: 'rewind', at: 'self', radius: 20, dur: 0.5, count: 24, shape: 'clock' }, { op: 'special', id: 'reset', power: 0.5, shape: 'clock' }, { op: 'proj', pattern: 'rain', at: 'self', count: 16, area: 13, speed: 34, radius: 0.9, dist: 16, delay: 1.6, interval: 0.06, shape: 'sword', payload: hit(0.75, { gauge: 0.5, world: { mine: 1, chop: 1, light: 0.5 } }) }] },
  }),
  bond('tiangong', '天工开物', ['magmadon', 'mechtitan'], '焚岳为炉，千臂执锤：攻击 +6%，防御 +6%。', '制作速度 +18%；合体技令方圆工坊一齐超频。', {
    stats: { atk: 0.06, def: 0.06, craft: 0.18 },
    combo: { name: '百工齐作', el: 'fire', tags: ['summon', 'buff', 'life'], cd: 80, cost: 34, anim: 'smash', desc: '机关臂自熔岩中升起三座锻台，轮番锤击来敌 14 秒；自身超频，幻技冷却飞转。', life: '30 米内熔炉、工作台与机巧设施以三倍之速运转 30 秒，炉温同时拉满。', ops: [{ op: 'special', id: 'overclock', at: 'self', radius: 30, dur: 30, power: 2, shape: 'gear' }, tend(20, { heat: 20, charge: 10, mend: 10 }, { shape: 'spark' }), { op: 'summon', kind: 'totem', at: 'self', count: 3, dur: 14, interval: 1.6, reach: 14, shape: 'hammer', ops: [{ op: 'nova', at: 'target', radius: 2.8, shape: 'hammer', payload: hit(0.85, { knock: 0.6, infuse: [{ element: 'rock', gauge: 0.6 }], world: { mine: 2, heat: 2 } }) }] }] },
  }),
  bond('baizetu', '白泽绘图', ['baize', 'inkoct'], '黄帝问，白泽言，墨章执笔录万妖：暴击率 +5%，暴击伤害 +10%。', '捕捉率 +5%，经验 +6%；合体技把方圆之内的一切绘于图上。', {
    stats: { crit: 0.05, critDmg: 0.1, capture: 0.05, xp: 0.06 },
    combo: { name: '万妖图录', el: 'shadow', tags: ['area', 'control', 'life'], cd: 60, cost: 28, anim: 'cast', desc: '泼墨成图，将 20 米内之敌一一点名：叠满破绽并破甲，随后八道墨笔追身而落。', life: '显出四十米内稀有灵兽、宝箱与矿脉 45 秒；图中野兽心神被摄，更易安抚结契。', ops: [{ op: 'special', id: 'scan', at: 'self', radius: 40, dur: 45, shape: 'ink' }, { op: 'nova', at: 'self', radius: 20, shape: 'ink', payload: hit(0.6, { status: [st('mark', 12, 1, undefined, 4), st('armorBreak', 10, 1, undefined, 2)], world: { reveal: 5, lure: 2 } }) }, { op: 'proj', pattern: 'rain', at: 'self', count: 8, area: 12, speed: 26, radius: 1.1, dist: 14, delay: 0.7, interval: 0.12, shape: 'ink', payload: hit(1, { crit: 0.3, infuse: [{ element: 'light', gauge: 0.6 }] }) }] },
  }),
  bond('wangyang', '亡羊补牢', ['cloudsheep', 'icicrab'], '羊既归栏，更筑冰垣：防御 +6%，生命 +6%。', '牧养产出 +16%；合体技筑起冰栏，安抚栏中万兽。', {
    stats: { def: 0.06, hp: 0.06, ranch: 0.16 },
    combo: { name: '云栏冰圈', el: 'ice', tags: ['guard', 'terrain', 'life'], cd: 55, cost: 26, anim: 'guard', desc: '四面冰垣拔地而起，把战场圈成羊栏；栏内友方得云绒护体，敌人步履维艰 10 秒。', life: '栏内野兽渐渐温驯，15 秒内更易结契；近处破损的建筑与围栏也一并补好。', ops: [...[0, 1, 2, 3].map((i): SkillOp => ({ op: 'wall', at: 'aim', range: 7, length: 9, height: 2.6, dur: 10, yaw: i * Math.PI / 2, shape: 'crystal', payload: hit(0.4, { knock: -1 }) })), { op: 'zone', at: 'self', radius: 8, dur: 10, tick: 1, shape: 'cloud', payload: hit(0.2, { shield: 0.35, gauge: 0.5, status: [st('slow', 1.5, 1, 0.5)], world: { lure: 1.2, chill: 0.5 } }) }, tend(16, { mend: 25, lure: 3 }, { shape: 'cloud' })] },
  }),
  // ── 战斗向合体技 ──
  bond('ganjiang', '干将莫邪', ['swordspirit', 'cindercub'], '炉火不纯，剑不成，以身投之：攻击 +8%，焰属性伤害 +8%。', '制作速度 +6%；剑雨亦可伐木开矿。', {
    stats: { atk: 0.08, dmg_fire: 0.08, craft: 0.06 },
    combo: { name: '雌雄双剑', el: 'fire', tags: ['proj', 'melee'], cd: 45, cost: 34, anim: 'slash', desc: '雄剑裂地而前，雌剑自天追落；双剑交汇处爆开剑冢，十二柄残剑环绕 5 秒后齐射。', life: '雄剑一路劈开树木岩石，残剑环绕时可顺手采伐四周。', ops: [{ op: 'proj', count: 1, speed: 30, radius: 1.6, dist: 28, pierce: 30, shape: 'sword', payload: hit(2.4, { knock: 1, world: { chop: 6, mine: 4 } }), trail: { radius: 1.6, dur: 4, tick: 0.5, payload: hit(0.2, { gauge: 0.3 }) } }, { op: 'proj', pattern: 'rain', at: 'aim', range: 20, count: 1, area: 0.5, speed: 36, radius: 2.6, dist: 16, delay: 0.6, shape: 'sword', payload: hit(2.6, { lift: 1.5, infuse: [{ element: 'rock', gauge: 1 }], world: { mine: 6 } }) }, { op: 'orbit', count: 12, radius: 2.8, dur: 5, speed: 6, delay: 0.8, shape: 'sword', payload: hit(0.28, { world: { chop: 1, mine: 0.8, reap: 1 } }), release: [{ op: 'proj', count: 12, spread: 1.2, speed: 34, radius: 0.4, dist: 26, pierce: 2, homing: 3, shape: 'sword', payload: hit(0.5) }] }] },
  }),
  bond('longfeng', '龙凤呈祥', ['frostwyrm', 'phoenixling'], '烛龙衔夜，雏凰破晓，冰火相济：全元素反应强度 +25%，生命 +6%。', '耐热、耐寒各 +10 度，四时皆宜。', {
    stats: { reaction: 0.25, hp: 0.06, heatRes: 10, coldRes: 10 },
    combo: { name: '太极两仪', el: 'ice', tags: ['area', 'control'], cd: 70, cost: 38, anim: 'spin', cast: 0.6, desc: '冰龙与火凤盘旋而下，绕身追逐成太极；八秒内冰火轮番席卷 13 米，终以融解大爆收束。', life: '冰焰相激可融开一切冰封宝箱，亦能让炉灶与冷窖各得其所。', ops: [{ op: 'zone', at: 'self', follow: true, radius: 11, dur: 7.8, tick: 0.5, shape: 'dragon', payload: hit(0.24, { gauge: 0.8, status: [st('slow', 1.5, 1, 0.4)], world: { chill: 1.5, mine: 0.8 } }) }, { op: 'zone', at: 'self', follow: true, radius: 11, dur: 7.8, tick: 0.5, delay: 0.25, shape: 'bird', element: 'fire', payload: hit(0.24, { element: 'fire', gauge: 0.8, world: { heat: 1.5 } }) }, { op: 'nova', at: 'self', radius: 13, delay: 8, shape: 'sun', element: 'fire', payload: hit(3.6, { element: 'fire', gauge: 2, infuse: [{ element: 'ice', gauge: 2 }], knock: 3, heal: 1.5, world: { heat: 6, chill: 3 } }) }] },
  }),
  bond('xiaoyue', '雪夜啸月', ['bonewolf', 'yetimp'], '白骨与白毛在同一场雪里奔跑：攻击 +7%，冰属性伤害 +8%。', '随行强度 +10%，狼群会叼回猎物与掉落。', {
    stats: { atk: 0.07, dmg_ice: 0.08, companion: 0.1 },
    combo: { name: '群狼踏雪', el: 'ice', tags: ['summon', 'area'], cd: 60, cost: 34, anim: 'raise', desc: '仰天长啸，慑住 14 米内敌人；五匹骨狼踏雪而出，协猎 16 秒，所咬之处寒毒入骨。', life: '骨狼在无敌可猎时会撕咬矿脉与树木，为你采集。', ops: [{ op: 'nova', at: 'self', radius: 14, shape: 'moon', payload: hit(0.8, { status: [st('fear', 1.6), st('weaken', 6)] }) }, { op: 'summon', kind: 'beast', at: 'self', count: 5, dur: 16, hp: 0.5, interval: 1.1, reach: 2.6, species: 'bonewolf', shape: 'wolf', scale: 0.8, ops: [{ op: 'melee', reach: 2.8, angle: 1.8, shape: 'fang', payload: hit(0.42, { gauge: 0.4, status: [st('slow', 1.5, 0.5, 0.3), st('bleed', 4, 0.4)], world: { mine: 1.2, chop: 1.2, reap: 1, gust: 1 } }) }] }, { op: 'buff', who: 'companions', dur: 16, id: 'combo_xiaoyue', name: '啸月', stats: { atk: 0.3, move: 0.3 } }] },
  }),
  bond('huwei', '狐假虎威', ['leafox', 'taotiecub'], '小狐在前，巨兽在后，百兽皆走：防御 +5%，攻击 +6%。', '捕捉率 +5%，胆怯的野兽更易就擒。', {
    stats: { def: 0.05, atk: 0.06, capture: 0.05 },
    combo: { name: '百兽辟易', el: 'shadow', tags: ['control', 'area'], cd: 55, cost: 30, anim: 'raise', desc: '狐影身后浮起饕餮巨相，一声低吼震退 16 米内敌人，惊惧虚弱；随后巨口合拢，吞噬残敌。', life: '巨口亦可一口吞下整块矿岩或巨木；受惊的野兽被驱离田地。', ops: [{ op: 'nova', at: 'self', radius: 16, shape: 'fang', payload: hit(1.8, { knock: 2.5, status: [st('fear', 2.2), st('weaken', 8, 1, undefined, 2)] }) }, ...[0.9, 1.3, 1.7].map((delay): SkillOp => ({ op: 'special', id: 'devour', at: 'self', radius: 12, power: 0.3, delay, shape: 'fang' })), { op: 'nova', at: 'self', radius: 12, delay: 2, shape: 'fang', payload: hit(3.4, { knock: -3, leech: 0.2, world: { mine: 4, chop: 4 } }) }] },
  }),
  bond('qingqiu', '青丘旧盟', ['leafox', 'cindercub', 'ninefox'], '叶狐、烬狸、九尾，同出青丘：幻技数量 +1，暴击率 +4%。', '机缘 +8%，狐火为夜行者引路。', {
    stats: { crit: 0.04, luck: 0.08 }, mods: [{ k: 'multi', add: 1 }],
    combo: { name: '九尾归山', el: 'fire', tags: ['proj', 'summon'], cd: 70, cost: 38, anim: 'spin', cast: 0.6, desc: '青、赤、玄三色狐影环身三匝，九团狐火以焰、木、影三元素交替追敌，触之即绽。', life: '木火点燃枯木成炭，影火照出暗藏之物，青火催发新芽。', ops: [...(['fire', 'wood', 'shadow'] as Element[]).map((element, i): SkillOp => ({ op: 'orbit', count: 3, radius: 2.2 + i * 0.5, dur: 3, speed: 5 + i, element, shape: 'flame', payload: hit(0.24, { element, gauge: 0.25 }), release: [{ op: 'proj', pattern: 'ring', count: 3, speed: 17, radius: 0.7, dist: 26, homing: 7, element, shape: 'fireball', payload: hit(0.7, { element, gauge: 0.6 }), onHit: [{ op: 'nova', radius: 2.6, element, shape: 'flame', payload: hit(0.3, { element, gauge: 0 }) }] }] })), { op: 'special', id: 'decoy', at: 'self', count: 2, dur: 6, radius: 10, shape: 'flame', ops: [{ op: 'nova', radius: 4, shape: 'flame', payload: hit(1.2) }] }] },
  }),
  bond('leidian', '雷公电母', ['thunderlark', 'voltel'], '一个在天擂鼓，一个在水执镜：雷属性伤害 +12%，暴击率 +4%。', '制作速度 +8%；雷火为全境机括充能。', {
    stats: { dmg_thunder: 0.12, crit: 0.04, craft: 0.08 },
    combo: { name: '天鼓地镜', el: 'thunder', tags: ['area', 'control'], cd: 55, cost: 34, anim: 'raise', desc: '天鼓十二响，雷落 15 米；地镜应声化作电网，敌人之间电弧往复，连跳十次。', life: '为 24 米内一切机括、蓄灵匣瞬间充能，水中鱼群尽数电晕浮起。', ops: [{ op: 'proj', pattern: 'rain', at: 'self', count: 12, area: 13, speed: 60, radius: 1.4, dist: 16, interval: 0.14, shape: 'bolt', payload: hit(0.85, { gauge: 0.8, status: [st('shock', 4)], world: { charge: 3, mine: 1 } }) }, { op: 'chain', jumps: 10, jumpRange: 9, range: 18, falloff: 0.95, delay: 0.9, shape: 'spark', payload: hit(1, { infuse: [{ element: 'water', gauge: 0.8 }] }) }, tend(24, { charge: 12, reap: 2 }, { delay: 0.4, shape: 'spark' })] },
  }),
  bond('kunpeng', '鲲鹏扶摇', ['galehawk', 'leviakun'], '抟扶摇而上者九万里：移动速度 +8%，风、水属性伤害 +7%。', '体力上限 +15%，海天之间任意往来。', {
    stats: { move: 0.08, dmg_wind: 0.07, dmg_water: 0.07, stamina: 0.15 },
    combo: { name: '扶摇九万里', el: 'wind', tags: ['move', 'area'], cd: 55, cost: 34, anim: 'leap', desc: '乘风直上十二米，全队随行滑翔；身下水龙卷吸聚四方之敌，六秒后轰然坠海。', life: '一跃可登浮岛、越海峡；龙卷沿途灌溉田地，并把散落之物卷作一堆。', ops: [{ op: 'launch', up: 12, forward: 4, glide: 12, allies: 10 }, { op: 'zone', at: 'self', radius: 8, dur: 6, tick: 0.4, pull: 1.1, drift: 2.5, shape: 'tornado', payload: hit(0.34, { gauge: 0.5, infuse: [{ element: 'water', gauge: 0.5 }], world: { water: 0.25, gust: 2, reap: 1 } }), onEnd: [{ op: 'nova', radius: 10, shape: 'wave', element: 'water', payload: hit(2.8, { element: 'water', gauge: 1.5, knock: 3, lift: 2, world: { water: 1, chop: 2 } }) }] }] },
  }),
  bond('wuchang', '黑白无常', ['soulcat', 'snowpaw'], '一黑一白，专候时辰已到之人：暴击率 +5%，影、冰属性伤害 +7%。', '机缘 +6%，夜行无惧。', {
    stats: { crit: 0.05, dmg_shadow: 0.07, dmg_ice: 0.07, luck: 0.06 },
    combo: { name: '阎王点卯', el: 'shadow', tags: ['move', 'control'], cd: 50, cost: 34, anim: 'dash', desc: '黑白双影交错闪杀三次，处决生命低于 22% 之敌；亡者魂火汇成潮水，层层加重。', life: '双影掠过处，草木齐根而断，隐藏之物无所遁形。', ops: [...[0, 0.35, 0.7].map((delay, i): SkillOp => ({ op: 'nova', at: 'target', range: 16, radius: 4.5, delay, element: i % 2 ? 'ice' : 'shadow', shape: 'scythe', payload: hit(1.25, { element: i % 2 ? 'ice' : 'shadow', execute: 0.22, crit: 0.2, status: [st('slow', 3, 1, 0.4)], world: { reap: 3, chop: 2, reveal: 1 } }) })), { op: 'special', id: 'soulreap', at: 'self', radius: 18, dur: 15, power: 0.25, delay: 1.1, shape: 'soul', ops: [{ op: 'nova', at: 'self', radius: 10, shape: 'soul', payload: hit(1.6, { leech: 0.25, status: [st('silence', 3)] }) }] }] },
  }),
  bond('huangque', '黄雀在后', ['glassscarab', 'voidmantis', 'thunderlark'], '螳螂捕蝉，黄雀在后，一环杀一环：暴击伤害 +22%，暴击率 +5%。', '机缘 +8%，总能多得一份。', {
    stats: { critDmg: 0.22, crit: 0.05, luck: 0.08 },
    combo: { name: '一环扣一环', el: 'shadow', tags: ['proj', 'control'], cd: 50, cost: 36, anim: 'slash', desc: '蝉影诱敌嘲讽，螳刃裂空破甲，雀群最后落下收割：三段伤害一段重过一段，末段必定暴击。', life: '裂空一刀可贯穿整列树木或矿脉，雀群替你衔回掉落。', ops: [{ op: 'special', id: 'decoy', at: 'aim', range: 14, count: 1, dur: 2.2, radius: 14, shape: 'butterfly', ops: [{ op: 'nova', radius: 4, shape: 'prism', element: 'light', payload: hit(1, { element: 'light', status: [st('blind', 2)] }) }] }, { op: 'proj', count: 1, speed: 44, radius: 1.8, dist: 26, pierce: 40, delay: 0.7, shape: 'scythe', payload: hit(1.8, { status: [st('armorBreak', 8, 1, undefined, 3), st('mark', 8, 1, undefined, 3)], world: { chop: 6, mine: 4, reap: 3 } }) }, { op: 'proj', pattern: 'rain', at: 'aim', range: 16, count: 9, area: 5, speed: 38, radius: 1, dist: 16, delay: 1.5, interval: 0.07, element: 'thunder', shape: 'bird', payload: hit(0.65, { element: 'thunder', crit: 1, critDmg: 0.3, gauge: 0.6, world: { gust: 2 } }) }] },
  }),
  bond('siling', '麟凤龟灵', ['skyqilin', 'phoenixling', 'coralturtle'], '麟、凤、龟、龙，谓之四灵；三灵在此，龙虚位以待：生命 +10%，治疗效果 +15%。', '种植、牧养产出各 +10%，祥瑞所至百业兴旺。', {
    stats: { hp: 0.1, healing: 0.15, farm: 0.1, ranch: 0.1 },
    combo: { name: '四灵降瑞', el: 'light', tags: ['heal', 'guard', 'buff'], cd: 90, cost: 40, anim: 'raise', cast: 0.7, desc: '祥云垂落：救起倒地队友，全队获得厚盾、神力与 15 秒涅槃庇佑；瑞雷击退四面来敌。', life: '瑞气所及，作物润泽拔节，牲畜安宁，破屋重光。', ops: [{ op: 'special', id: 'revive', at: 'self', radius: 20, power: 0.6, shape: 'sun' }, { op: 'buff', who: 'allies', radius: 20, dur: 15, id: 'combo_siling', name: '四灵降瑞', shield: 4, heal: 3, stats: { dmgTaken: -0.12 }, status: [st('might', 15, undefined, undefined, 2), st('rebirth', 15, undefined, 0.35), st('regen', 15)], shape: 'cloud' }, { op: 'proj', pattern: 'rain', at: 'self', count: 9, area: 11, speed: 50, radius: 1.4, dist: 16, delay: 0.4, element: 'thunder', shape: 'bolt', payload: hit(1, { element: 'thunder', knock: 2, world: { charge: 2 } }) }, tend(18, { grow: 60, water: 0.6, mend: 15, lure: 2, light: 2 }, { shape: 'petal' })] },
  }),
  bond('pangu', '盘古开天', ['chaosmochi', 'primordragon'], '天地混沌如鸡子，一线既开，清浊始分：攻击 +8%，灵力强度 +8%。', '幻技的生活作用 +20%。', {
    stats: { atk: 0.08, spi: 0.08 }, mods: [{ k: 'world', mul: 1.2 }],
    combo: { name: '鸿蒙一线', el: 'light', tags: ['beam', 'area'], cd: 75, cost: 40, anim: 'channel', cast: 0.55, desc: '混沌在胸前坍缩成一点，将 12 米内万物扯入；随即一线天光劈开，光影双元素交替湮灭前方 36 米。', life: '一线所过，树倒石开；坍缩之时四方掉落尽归掌中。', ops: [{ op: 'zone', at: 'self', radius: 12, dur: 1.4, tick: 0.2, pull: 1.4, element: 'shadow', shape: 'portal', payload: hit(0.18, { element: 'shadow', gauge: 0.6, world: { gust: 4 } }) }, { op: 'beam', length: 36, width: 5, dur: 2.2, tick: 0.2, delay: 1.4, follow: true, shape: 'sun', payload: hit(0.42, { gauge: 0.25, infuse: [{ element: 'shadow', gauge: 0.15 }], knock: 0.4, world: { chop: 2.5, mine: 2.5, reap: 2, light: 1 } }) }, { op: 'nova', at: 'self', radius: 12, delay: 3.7, shape: 'star', payload: hit(2.2, { knock: 4, infuse: [{ element: 'shadow', gauge: 1 }] }) }] },
  }),
  bond('zhuzhao', '烛照九幽', ['frostwyrm', 'ninefox'], '烛龙衔烛照九幽，瞑则为夜，视则为昼：影、冰属性伤害 +9%，反应强度 +12%。', '机缘 +6%；幽暗之处亦如白昼。', {
    stats: { dmg_shadow: 0.09, dmg_ice: 0.09, reaction: 0.12, luck: 0.06 },
    combo: { name: '瞑昼为夜', el: 'shadow', tags: ['control', 'area'], cd: 75, cost: 38, anim: 'channel', cast: 0.6, desc: '龙目一瞑，天地俱黑：16 米内敌人致盲封灵、寒意侵骨 4 秒；龙目一睁，冰棱自幽暗中贯出，冻结全场。', life: '睁眼一瞬照出四周一切隐藏机关与宝物，水面同时冻成坚冰。', ops: [{ op: 'zone', at: 'self', radius: 16, dur: 4, tick: 0.5, shape: 'smoke', payload: hit(0.26, { gauge: 0.4, status: [st('blind', 1), st('silence', 1), st('slow', 1, 1, 0.5)], world: { reveal: 0.6 } }), onEnd: [{ op: 'nova', radius: 16, shape: 'shard', element: 'ice', payload: hit(2.6, { element: 'ice', gauge: 2, status: [st('frozen', 2.5)], world: { chill: 5, mine: 4, reveal: 4 } }) }] }, { op: 'buff', who: 'self', dur: 4, id: 'combo_zhuzhao', name: '瞑夜', status: [st('stealth', 4)], stats: { move: 0.25 } }, { op: 'special', id: 'scan', at: 'self', radius: 40, dur: 20, delay: 4, shape: 'sun' }] },
  }),
  bond('haishi', '海市蜃楼', ['pearlclam', 'mirrorwraith'], '蜃吐楼台，镜照虚实，谁也说不准哪个才是你：受到伤害 -5%，灵力强度 +5%。', '机缘 +5%；幻楼可作暂歇之所。', {
    stats: { dmgTaken: -0.05, spi: 0.05, luck: 0.05 },
    combo: { name: '蜃气楼台', el: 'light', tags: ['summon', 'control', 'terrain'], cd: 60, cost: 34, anim: 'cast', desc: '四个幻身散布四方引开敌人，破灭时爆出炫光；自身隐匿 3 秒，两面灵镜代为施放折光 10 秒。', life: '幻楼升起三级光阶，可借以登高越墙，留存 40 秒。', ops: [{ op: 'special', id: 'decoy', at: 'self', count: 4, dur: 5, radius: 14, shape: 'mirror', ops: [{ op: 'nova', radius: 4.5, shape: 'prism', payload: hit(1.4, { status: [st('blind', 2.5), st('charm', 1.2, 0.5)], infuse: [{ element: 'water', gauge: 0.8 }] }) }] }, { op: 'buff', who: 'self', dur: 3, id: 'combo_haishi', name: '虚身', status: [st('stealth', 3)], stats: { move: 0.3 } }, { op: 'summon', kind: 'totem', at: 'self', count: 2, dur: 10, interval: 1.2, reach: 16, shape: 'mirror', ops: [{ op: 'beam', length: 16, width: 0.9, dur: 0.4, tick: 0.2, shape: 'prism', payload: hit(0.45, { gauge: 0.4, world: { light: 1, reveal: 0.5 } }) }] }, { op: 'platform', kind: 'light', radius: 2.4, dur: 40, count: 3, range: 9, up: 3, shape: 'cloud' }] },
  }),
  bond('qixing', '七星伴月', ['starbeetle', 'gravebat'], '北斗七星垂夜野，蝠影绕月不肯栖：光、影属性伤害 +8%，暴击率 +3%。', '机缘 +7%；星砂常落于脚边。', {
    stats: { dmg_light: 0.08, dmg_shadow: 0.08, crit: 0.03, luck: 0.07 },
    combo: { name: '斗转星移', el: 'light', tags: ['area', 'move'], cd: 55, cost: 34, anim: 'cast', desc: '七颗星斗依次砸落，最后一颗最大；每落一星，蝠群自弹坑飞出扑向余敌，并为你汲取生命。', life: '落星照亮夜田、震开矿脉，月华之下作物继续生长。', ops: [...[0, 1, 2, 3, 4, 5].map((i): SkillOp => ({ op: 'proj', pattern: 'rain', at: 'aim', range: 18, count: 1, area: 5, speed: 30, radius: 1.6, dist: 16, delay: i * 0.28, shape: 'star', payload: hit(0.95, { gauge: 0.6, world: { mine: 2.5, light: 2, grow: 10 } }), onEnd: [{ op: 'proj', pattern: 'ring', count: 2, speed: 14, radius: 0.5, dist: 14, homing: 6, element: 'shadow', shape: 'bat', payload: hit(0.3, { element: 'shadow', gauge: 0.5, leech: 0.4 }) }] })), { op: 'proj', pattern: 'rain', at: 'aim', range: 18, count: 1, area: 1, speed: 24, radius: 3.6, dist: 16, delay: 2.1, shape: 'moon', payload: hit(3, { gauge: 1.5, knock: 2.5, lift: 1.5, status: [st('stun', 1)], world: { mine: 6, light: 4, grow: 30, reveal: 2 } }) }] },
  }),
  // ── 常驻羁绊（无合体技） ──
  bond('zhuangzhou', '庄周梦蝶', ['dewmoth', 'dreamtapir'], '不知周之梦为蝴蝶与，蝴蝶之梦为周与：幻技 15% 概率使目标沉睡 1.5 秒，每秒回复 0.3% 生命。', '入梦的野兽更易结契：捕捉率 +7%；牧养产出 +8%。', { stats: { regen: 0.003, capture: 0.07, ranch: 0.08 }, mods: [{ k: 'status', s: st('sleep', 1.5, 0.15) }] }),
  bond('yanshu', '鼹鼠饮河', ['magmole', 'dewmoth'], '鼹鼠饮河，不过满腹，取之有度：幻技灵力消耗 -18%，灵力上限 +8%。', '所需少则所余多：采集效率 +8%，浇灌类幻技更省灵力。', { stats: { sp: 0.08, harvest: 0.08 }, mods: [{ k: 'cost', mul: 0.82 }] }),
  bond('tangbi', '螳臂当车', ['voidmantis', 'gearmouse'], '明知不可而为之：施放幻技获得护盾，生命越险越显锋芒——处决线 +5%。', '机巧亦为之动容：制作速度 +10%。', { stats: { craft: 0.1 }, mods: [{ k: 'guard', shield: 0.6 }, { k: 'execute', v: 0.05 }] }),
  bond('jingwa', '井蛙语海', ['magnetoad', 'leviakun'], '井蛙终于听懂了海的宽阔：幻技范围 +16%，水属性伤害 +6%。', '灌溉、采掘类幻技覆盖更广；磁引之力远及深海。', { stats: { dmg_water: 0.06 }, mods: [{ k: 'area', mul: 1.16 }, { k: 'world', mul: 1.1, add: { gust: 0.5 } }] }),
  bond('shouzhu', '守株待兔', ['mossbun', 'sandviper'], '树下懒兔，沙底伏蛇，总有自投罗网者：施放幻技时撒下 2 枚灵符，踩中即触发弱化幻技。', '灵符落在作物与矿脉旁会自行触发；捕捉率 +6%。', { stats: { capture: 0.06 }, mods: [{ k: 'mine', count: 2, power: 0.24 }] }),
  bond('fengchai', '蜂虿有毒', ['dronebee', 'sandviper'], '蜂虿虽小，其毒不可轻：幻技 40% 概率使目标中毒并破甲。', '蜂群授粉，毒性入药：种植产量 +8%。', { stats: { farm: 0.08 }, mods: [{ k: 'status', s: st('poison', 5, 0.4, undefined, 2) }, { k: 'status', s: st('armorBreak', 4, 0.25) }] }),
  bond('guitu', '龟兔竞走', ['mossbun', 'coralturtle'], '一个太快，一个太稳，终点却在一处：移动速度 +8%，防御 +8%。', '体力上限 +20%，长途跋涉不觉疲累。', { stats: { move: 0.08, def: 0.08, stamina: 0.2 }, mods: [{ k: 'haste', dur: 2.5, v: 0.15 }] }),
  bond('fushou', '福寿双全', ['gravebat', 'coralturtle'], '蝠者福也，龟者寿也：生命 +10%，每秒回复 0.3% 生命。', '机缘 +12%，福气临门。', { stats: { hp: 0.1, regen: 0.003, luck: 0.12 } }),
  bond('feie', '飞蛾扑火', ['dewmoth', 'ashvulture'], '明知是火，仍要扑去：攻击 +12%，受到伤害 +4%；幻技灌注焰元素。', '湿翅遇火蒸腾，所过田地温润：种植产量 +6%。', { stats: { atk: 0.12, dmgTaken: 0.04, farm: 0.06 }, mods: [{ k: 'infuse', element: 'fire', gauge: 0.6 }] }),
  bond('beigong', '杯弓蛇影', ['sandviper', 'mirrorwraith'], '杯中蛇影，疑心自乱阵脚：幻技 20% 概率使目标惊惧，影属性伤害 +6%。', '田边野兽望影而逃；机缘 +5%。', { stats: { dmg_shadow: 0.06, luck: 0.05 }, mods: [{ k: 'status', s: st('fear', 1.2, 0.2) }] }),
];
export const RESONANCES: ResonanceDef[] = [...ELEMENTAL, ...FAMILIAL, ...BONDS];
