/**
 * 元素反应：九元素两两相遇，36 对全覆盖。ops 在反应点施放（默认作用点=反应点），world 为反应瞬间对周围资源点/作物/设施/机关的作用量。
 * 倍率以施法者灵力强度(spi)×(1+反应强度) 为基数；反应载荷默认不附着元素，避免自激。
 * 采集与种田侧另有按元素对识别的专属产出（熔炼出锭、燎原出炭、飞花补种、虹霓提质、光合夜长、繁生催熟）。
 */
import type { Element, FxShape, Payload, ReactionDef, SkillOp, StatusApply, WorldFx } from '../types';

type P = Omit<Payload, 'power'>;
const pl = (power: number, o: P = {}): Payload => ({ power, ...o });
const nova = (radius: number, shape: FxShape, power: number, o: P = {}, x: Partial<Extract<SkillOp, { op: 'nova' }>> = {}): SkillOp => ({ op: 'nova', radius, shape, payload: pl(power, o), ...x });
const zone = (radius: number, dur: number, tick: number, shape: FxShape, power: number, o: P = {}, x: Partial<Extract<SkillOp, { op: 'zone' }>> = {}): SkillOp => ({ op: 'zone', radius, dur, tick, shape, payload: pl(power, o), ...x });
const ring = (count: number, shape: FxShape, power: number, o: P = {}, x: Partial<Extract<SkillOp, { op: 'proj' }>> = {}): SkillOp => ({ op: 'proj', pattern: 'ring', count, shape, speed: 17, radius: 0.35, dist: 9, payload: pl(power, o), ...x });
const rain = (count: number, area: number, shape: FxShape, power: number, o: P = {}, x: Partial<Extract<SkillOp, { op: 'proj' }>> = {}): SkillOp => ({ op: 'proj', pattern: 'rain', count, area, shape, speed: 26, radius: 1, dist: 14, interval: 0.16, payload: pl(power, o), ...x });
const chain = (jumps: number, jumpRange: number, shape: FxShape, power: number, o: P = {}): SkillOp => ({ op: 'chain', jumps, jumpRange, shape, falloff: 0.92, payload: pl(power, o) });
const bless = (name: string, radius: number, dur: number, o: Partial<Extract<SkillOp, { op: 'buff' }>>): SkillOp => ({ op: 'buff', who: 'allies', name, radius, dur, ...o });
const st = (id: StatusApply['id'], dur: number, o: Partial<StatusApply> = {}): StatusApply => ({ id, dur, ...o });
const R = (id: string, name: string, pair: [Element, Element], color: string, desc: string, life: string, world: WorldFx, worldRadius: number, ...ops: SkillOp[]): ReactionDef => ({ id, name, pair, color, desc, life, world, worldRadius, ops });

export const REACTIONS: ReactionDef[] = [
  // ───── 焰 ─────
  R('steam', '蒸腾', ['fire', 'water'], '#d9ecf2', '水火相激，蒸汽云笼罩四周 5 秒：灼伤并致盲敌人，云中同伴持续愈合。', '蒸汽润湿周围作物，并烘暖灶台与熔炉。', { water: 0.4, heat: 1.2 }, 4.5,
    nova(3.5, 'cloud', 0.6, { knock: 1 }), zone(4.2, 5, 0.6, 'cloud', 0.12, { element: 'water', heal: 0.16, status: [st('blind', 1.2, { chance: 0.6 })] })),
  R('burn', '燎原', ['fire', 'wood'], '#ff7a2a', '草木引火，烈焰向四周蔓延，敌人叠上 2 层灼烧，地面继续燃烧 4 秒。', '树木在烈焰中直接炼成木炭，野蜂巢与枯丛一并烧开。', { chop: 8, heat: 1.5 }, 4.2,
    nova(4, 'flame', 0.6, { status: [st('burn', 5, { stack: 2 })] }), zone(3.6, 4, 0.5, 'flame', 0.1, { status: [st('burn', 3, { chance: 0.15 })] })),
  R('thaw', '融解', ['fire', 'ice'], '#ffc4a0', '极寒骤暖，瞬间释放全部温差：单点最猛烈的爆发，并震退敌人。', '融开冰封宝匣与冰心簇，融水顺势浇灌田地。', { heat: 5, water: 0.35 }, 4,
    nova(3.4, 'crystal', 2.3, { knock: 1.6, critDmg: 0.2 })),
  R('blast', '爆燃', ['fire', 'thunder'], '#ff9ad0', '雷火相撞炸开：大范围爆炸，击飞并短暂震晕敌人。', '一声巨响震碎周围岩矿，余电给机括充能。', { mine: 5, charge: 2 }, 4.8,
    nova(4.6, 'fireball', 1.5, { knock: 2.6, lift: 1.2, status: [st('stun', 0.5, { chance: 0.7 })] })),
  R('firewhirl', '火旋', ['fire', 'wind'], '#ffa040', '风助火势，火龙卷缓缓前行 4.5 秒，把敌人卷入中心反复灼烧。', '热风扫过工坊加速冶炼，并把散落的收成卷成一堆。', { heat: 3, gust: 3, reap: 1 }, 5,
    zone(3.2, 4.5, 0.45, 'tornado', 0.3, { status: [st('burn', 3, { chance: 0.35 })], world: { gust: 1 } }, { pull: 0.7, drift: 2.4 })),
  R('melt', '熔炼', ['fire', 'rock'], '#ff5a1a', '岩石化作熔流淌开 5 秒：持续灼烧并熔穿护甲。', '矿脉受热熔融，直接流出金属锭；熔炉大幅升温。', { mine: 8, heat: 4 }, 4,
    nova(3, 'rock', 0.7, { status: [st('armorBreak', 6)] }), zone(3.6, 5, 0.5, 'flame', 0.24, { status: [st('burn', 3, { chance: 0.4 })] })),
  R('netherflame', '冥焰', ['fire', 'shadow'], '#b04ad8', '六簇冥火离地而起追噬生者，汲取生命并令其虚弱。', '冥火照见隐藏之物，也能为灶炉添一把阴火。', { reveal: 3, heat: 1.5, reap: 1 }, 5,
    ring(6, 'soul', 0.45, { element: 'shadow', leech: 0.25, status: [st('weaken', 4)] }, { homing: 5, dist: 18, speed: 13 })),
  R('sunflare', '烈阳', ['fire', 'light'], '#ffd84a', '一轮小日当空坠下，延迟半息后焚灭落点，敌人致盲燃烧。', '烈阳高照：作物补足日照，机关被点燃，暗处无所遁形。', { light: 3, heat: 3, grow: 25 }, 5,
    nova(3.6, 'sun', 1.9, { element: 'light', status: [st('burn', 4), st('blind', 1.5)] }, { delay: 0.35 }), bless('暖阳', 6, 6, { heal: 0.3, status: [st('warm', 30)] })),
  // ───── 水 ─────
  R('freeze', '冻结', ['water', 'ice'], '#8fe6ff', '水遇寒凝结，将敌人冻在原地 1.8 秒。冻结者受岩系与重击时碎冰暴伤。', '水面立刻冻成可行走的浮冰，熔核喷口随之冷却。', { chill: 4 }, 3.6,
    nova(3, 'crystal', 0.4, { element: 'ice', status: [st('frozen', 1.8)] })),
  R('electro', '感电', ['water', 'thunder'], '#9a8bff', '电流顺水窜行，在敌人间连跳 6 次并留下感电。', '电晕整片鱼群，机括与蓄灵匣同时充能。', { charge: 5, reap: 1.5 }, 5,
    chain(6, 9, 'bolt', 0.6, { element: 'thunder', status: [st('shock', 5)] }), nova(2.6, 'spark', 0.4, { element: 'thunder' })),
  R('bloom', '繁生', ['water', 'wood'], '#7fe08a', '遍地开花 4 秒：花丛治愈同伴，藤蔓缠住敌人。', '作物得水而狂长：周围作物大幅催熟并补足水分。', { water: 0.6, grow: 90, lure: 0.6 }, 5,
    nova(4, 'petal', 0.5, { element: 'wood', status: [st('root', 1.2, { chance: 0.7 })] }), zone(4.4, 4, 0.8, 'petal', 0, { heal: 0.32, element: 'wood' })),
  R('mire', '泥沼', ['water', 'rock'], '#a8885a', '地面化为泥沼 6 秒：敌人深陷其中，缓慢且破甲。', '硬土化作松软湿泥：翻耕田地并一次浇透。', { water: 0.6, till: 2.5, mine: 2 }, 4.5,
    zone(4.6, 6, 0.6, 'rock', 0.14, { element: 'rock', status: [st('slow', 1.2, { power: 0.5 }), st('armorBreak', 3, { chance: 0.35 })] })),
  R('waterspout', '水龙卷', ['water', 'wind'], '#5ac8f0', '水柱拔地而起向前推进 4 秒，卷起并拖拽沿途敌人。', '甘霖横扫八方，一次灌溉整片大田，并把掉落物带回。', { water: 0.9, gust: 3 }, 8,
    zone(3.6, 4, 0.5, 'tornado', 0.28, { element: 'water', lift: 0.5, world: { water: 0.2, gust: 0.6 } }, { pull: 0.8, drift: 3 })),
  R('rainbow', '虹霓', ['light', 'water'], '#ff9ae0', '虹桥横空，七道虹光逐敌而去；桥下同伴机缘与伤害提升 8 秒。', '沐浴虹光的作物品质提升一档（每茬一次）。', { water: 0.4, light: 1.5, reveal: 1 }, 6,
    ring(7, 'prism', 0.3, { element: 'light' }, { homing: 4.5, dist: 16 }), bless('虹佑', 8, 8, { stats: { luck: 0.2, dmgDealt: 0.08 } })),
  R('inkstain', '墨染', ['shadow', 'water'], '#5a4a9a', '浓墨泼洒成沼 5 秒：敌人目盲步缓，同伴踏墨隐身片刻。', '墨迹自行流向隐藏的宝藏与机关，惊起水中鱼群。', { reveal: 3, water: 0.3, reap: 2 }, 5,
    zone(4.5, 5, 0.5, 'ink', 0.13, { element: 'shadow', status: [st('blind', 1, { power: 0.6 }), st('slow', 1, { power: 0.3 })] }), bless('墨隐', 4.5, 2, { status: [st('stealth', 1.8)] })),
  // ───── 冰 ─────
  R('superconduct', '超导', ['ice', 'thunder'], '#c0b0ff', '极寒中电流毫无阻滞地迸开，敌人护甲碎裂 2 层，持续 8 秒。', '瞬间充满周围机括；矿脉冻脆，更易开采。', { charge: 4, mine: 3, chill: 1 }, 5.5,
    nova(5, 'spark', 1, { element: 'thunder', status: [st('armorBreak', 8, { stack: 2 })] })),
  R('blizzard', '暴雪', ['ice', 'wind'], '#cfeaff', '暴雪肆虐 5 秒，敌人越走越慢，风雪停歇时一齐冻住。', '寒风冻结大片水面、替设施降温，并吹拢散落之物。', { chill: 2.5, gust: 2 }, 6,
    zone(5.4, 5, 0.5, 'snowball', 0.18, { element: 'ice', status: [st('slow', 1.2, { power: 0.45 })] }, { onEnd: [nova(5, 'shard', 0.5, { element: 'ice', status: [st('frozen', 1)] })] })),
  R('shatter', '碎裂', ['ice', 'rock'], '#a8d8e8', '冰岩一同崩碎，必有要害：高暴击爆裂并迸射 8 枚碎片。', '采矿暴击：寒脆的矿脉应声而裂。', { mine: 11 }, 3.8,
    nova(3.2, 'rock', 1.2, { crit: 0.4, critDmg: 0.3 }), ring(8, 'shard', 0.28, { element: 'ice', crit: 0.2 }, { pierce: 2, dist: 8 })),
  R('frostbloom', '霜华', ['ice', 'wood'], '#b8f0d0', '霜花层层绽放：缠住敌人，花瓣为同伴凝成护盾。', '霜气锁住鲜嫩：周围的草药、灌木与熟果即刻采下。', { reap: 5, chill: 1, grow: 20 }, 4.8,
    nova(3.8, 'petal', 0.8, { element: 'ice', status: [st('root', 1.2), st('slow', 3, { power: 0.3 })] }), bless('霜华', 6, 7, { shield: 0.7 })),
  R('prism', '棱镜', ['light', 'ice'], '#e8f4ff', '冰晶折光，九道棱光穿透并在敌人间折射。', '光路四散：照亮田地、点亮光系机关，并切开晶簇。', { light: 2, mine: 4, reveal: 2 }, 5.5,
    nova(2.6, 'prism', 0.6, { element: 'light' }), ring(9, 'prism', 0.4, { element: 'light' }, { pierce: 3, bounce: 2, dist: 12, speed: 24 })),
  R('gloomfrost', '幽寒', ['ice', 'shadow'], '#6a7ad0', '阴寒直透魂魄：敌人惊惧溃逃，攻势大减。', '寒雾沉降，显出暗门，并让设施与鲜货一并冷却。', { chill: 2.5, reveal: 3 }, 5,
    nova(4.2, 'skull', 0.9, { element: 'shadow', status: [st('fear', 1.4), st('weaken', 6, { stack: 2 })] })),
  // ───── 雷 ─────
  R('catalyze', '激化', ['thunder', 'wood'], '#b8f05a', '雷光催动草木之力：迸发伤害，并令同伴暴击与灵力回复提升 6 秒。', '一道春雷唤醒生机：作物催熟、机括通电，树木震落枝干。', { grow: 50, charge: 2, chop: 4 }, 4.8,
    nova(3.8, 'leaf', 1.1, { element: 'wood', status: [st('shock', 4)] }), bless('激化', 7, 6, { stats: { crit: 0.12, spRegen: 0.6 } })),
  R('magstorm', '磁暴', ['thunder', 'rock'], '#c0a060', '强磁把敌人一齐拽到中心，再以电涌重创。', '矿脉被磁力剥离，矿石与散落之物自行飞到你手边。', { mine: 5, charge: 1.5 }, 5,
    { op: 'special', id: 'magnet', radius: 9, power: 1, shape: 'gear' }, nova(3.6, 'spark', 1.1, { element: 'thunder', status: [st('slow', 2.5, { power: 0.4 })] }, { delay: 0.3 })),
  R('thunderstorm', '雷暴', ['thunder', 'wind'], '#a0a0ff', '乌云聚顶，六道落雷轮番劈下。', '落雷击倒树木、为机括充能，狂风随后把木料吹来。', { charge: 3, chop: 5, gust: 2 }, 5.5,
    rain(6, 4.6, 'bolt', 0.5, { element: 'thunder', status: [st('shock', 4, { chance: 0.6 })], world: { charge: 0.5 } })),
  R('judgment', '天罚', ['thunder', 'light'], '#fff0a0', '一道天雷直贯而下，重创并震晕落点敌人。', '天光贯注：雷、光机关同时响应，蓄灵设施瞬间充盈。', { charge: 5, light: 3, mine: 3 }, 4,
    rain(1, 0.5, 'bolt', 2.2, { element: 'thunder', status: [st('stun', 0.9)] }, { radius: 1.8, speed: 40 })),
  R('nethervolt', '幽雷', ['thunder', 'shadow'], '#8a5ae8', '黑雷在敌人间跳跃 7 次，封住灵力并抽取生机。', '黑雷循着灵脉游走，震落晶簇、唤醒沉睡机括。', { charge: 3, reveal: 2, mine: 4 }, 5,
    chain(7, 8, 'bolt', 0.5, { element: 'shadow', leech: 0.2, status: [st('silence', 2.5)] })),
  // ───── 风 ─────
  R('petals', '飞花', ['wood', 'wind'], '#ffb0c8', '万千花叶卷成刃雨，划出流血的伤口并治愈同伴。', '成熟作物自动收割并就地补种，收成随风飘到你身旁。', { reap: 7, gust: 4, chop: 2 }, 6,
    nova(5, 'petal', 0.9, { element: 'wood', heal: 0.25, status: [st('bleed', 5, { stack: 2 })] }), { op: 'special', id: 'sow', radius: 6, shape: 'seed' }),
  R('sandstorm', '沙暴', ['wind', 'rock'], '#e0c080', '黄沙蔽日 6 秒：持续磨蚀敌人并令其看不清方向。', '风沙剥去浮土，露出埋藏的矿物与宝藏。', { mine: 4, reveal: 3, till: 1 }, 6,
    zone(5.4, 6, 0.5, 'sand', 0.15, { element: 'rock', status: [st('blind', 1, { chance: 0.7, power: 0.5 })] })),
  R('nightwind', '夜行', ['wind', 'shadow'], '#5a8a9a', '夜风掠影：斩击周围敌人，同伴隐身疾行 3 秒，下一击必暴。', '悄无声息地割下草药，野兽也不会受惊。', { reap: 4, gust: 2, lure: 1.5 }, 5,
    nova(4.2, 'scythe', 0.8, { element: 'shadow', crit: 0.25 }), bless('夜行', 6, 3, { status: [st('stealth', 3), st('haste', 4)] })),
  R('aurorawind', '霁风', ['wind', 'light'], '#b8ffe0', '云开见日：驱散同伴一切减益并治疗，清风把敌人推开。', '和风送暖，作物补足光照，被侵蚀的机关重获清明。', { light: 2.5, gust: 3, grow: 20 }, 6.5,
    nova(5, 'wave', 0.55, { element: 'wind', knock: 2.8 }), { op: 'special', id: 'cleanse', radius: 8, power: 1.6, shape: 'feather' }, bless('霁风', 8, 5, { status: [st('haste', 5)] })),
  // ───── 木 / 岩 / 影 / 光 ─────
  R('entwine', '根缚', ['wood', 'rock'], '#8a9a4a', '巨根破土，把敌人牢牢捆住 2.2 秒。', '在断崖与水面上搭起藤桥，并把根须编进房舍修补破损。', { mend: 6, mine: 3, chop: 1 }, 4.5,
    nova(4, 'vine', 0.8, { element: 'wood', status: [st('root', 2.2)] }), { op: 'platform', kind: 'vine', radius: 1.7, dur: 25, count: 5 }),
  R('wither', '枯荣', ['shadow', 'wood'], '#7a6a4a', '一岁一枯荣：夺走敌人生机 5 秒，化作同伴的滋养。', '枯者归尘、荣者再发：采下成熟之物，并让幼苗加速生长。', { reap: 4, grow: 45 }, 5,
    zone(4.4, 5, 0.6, 'spore', 0.17, { element: 'shadow', heal: 0.12, leech: 0.15, status: [st('poison', 4, { chance: 0.6 }), st('weaken', 3, { chance: 0.4 })] })),
  R('photosyn', '光合', ['light', 'wood'], '#d0f07a', '光合领域 6 秒：同伴持续回复生命并获得护盾。', '储存日光：周围作物快速生长，入夜后仍不停歇。', { light: 4, grow: 70 }, 5.5,
    zone(5, 6, 1, 'leaf', 0, { element: 'light', heal: 0.34 }), bless('光合', 6, 6, { shield: 0.5 }), nova(3.6, 'leaf', 0.5, { element: 'light' })),
  R('annihilate', '湮灭', ['shadow', 'light'], '#f0d0ff', '光暗对消，万物归寂：极高伤害并封住幸存者的灵力。', '湮灭之光照彻幽冥：开启光、影机关，震碎魂晶。', { light: 4, reveal: 5, mine: 6 }, 5,
    nova(4.4, 'star', 2.4, { element: 'light', status: [st('silence', 2)] })),
  R('collapse', '陷渊', ['rock', 'shadow'], '#6a5a8a', '地陷成渊，强大引力将敌人拖向中心，随后轰然塌陷。', '岩层塌落，矿脉自行崩解，深处的密藏露出一角。', { mine: 7, reveal: 2 }, 5,
    zone(5, 1.8, 0.2, 'portal', 0.05, { element: 'shadow' }, { pull: 1, onEnd: [nova(3.8, 'boulder', 1.4, { element: 'rock', status: [st('stun', 0.6)] })] })),
  R('crystallize', '晶化', ['light', 'rock'], '#ffe8b0', '灵光凝晶：同伴获得厚重护盾与 5 秒反震，晶刺刺伤近敌。', '晶体填补裂隙：修缮周围建筑，并从矿脉中逼出晶簇。', { mend: 9, mine: 4, light: 1 }, 5.5,
    nova(3.2, 'crystal', 0.7, { element: 'rock' }), bless('晶甲', 8, 10, { shield: 1.3, status: [st('reflect', 5, { power: 0.3 })] })),
];
