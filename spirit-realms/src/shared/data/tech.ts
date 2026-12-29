/**
 * 科技树：六分支 × tier(0~6) × col(0~5)。科技全房间共享，悟性由研究者个人支付。
 * stats 解锁后对全体玩家永久生效；unlock.slot 解锁灵阵槽位；unlock.world 仅供界面标注（实际条件见 worlds.ts）。
 */
import type { TechDef } from '../types';

const stacks = (s: string) => { if (!s) return []; const t = s.split(' '), o: { id: string; n: number }[] = []; for (let i = 0; i < t.length; i += 2) o.push({ id: t[i], n: +t[i + 1] }); return o; };
type Row = [id: string, name: string, tier: number, col: number, insight: number, cost: string, req: string, desc: string, unlock?: TechDef['unlock']];
const branch = (b: TechDef['branch'], rows: Row[]): TechDef[] =>
  rows.map(([id, name, tier, col, insight, cost, req, desc, unlock]) => ({ id: 'tech_' + id, name, desc, branch: b, tier, col, cost: stacks(cost), insight, req: req ? req.split(' ').map(r => 'tech_' + r) : [], ...(unlock ? { unlock } : {}) }));

export const TECHS: TechDef[] = [
  // ───────── 求生：冶炼 · 炊事 · 丹道 · 淬体 ─────────
  ...branch('survive', [
    ['smelt', '薪火冶炼', 0, 1, 5, 'stone 12 wood 10', '', '掌握炉火之道。可建造「熔炉」，烧制木炭、青砖、琉璃与金属锭。'],
    ['weave', '经纬织造', 0, 3, 5, 'fiber 20 wood 10', '', '可建造「织机」，织布、鞣革、搓绳，并解锁地毯与旗幡。'],
    ['cook', '人间烟火', 0, 5, 5, 'meat 3 berry 6 mushroom 3', '', '可建造「灵膳灶台」，学会蜜糕、灵乳茶、鲜汤、凉拌灵藻与赤椒火锅等带增益的料理。'],
    ['forge', '精铁锻造', 1, 1, 12, 'copperbar 6 ironore 10 coal 10', 'smelt', '可建造「锻造台」，打造精铁工具、齿轮与星瞳镜。精铁工具的效率是石器的两倍，还啃得动二阶的硬矿硬木。'],
    ['body1', '淬体·引气', 1, 3, 10, 'herb 12 honey 2 hide 6', 'weave', '以灵草沐浴，引气入体。生命 +6%，体力上限 +10%。', { stats: { hp: 0.06, stamina: 0.1 } }],
    ['alchemy', '丹道入门', 1, 5, 12, 'herb 15 crystal 3 copperbar 3', 'cook', '可建造「炼丹炉」，炼制回春散、聚灵散、灵愈膏、灵墨与各式散剂。'],
    ['climate', '寒暑调和', 2, 1, 16, 'copperbar 6 coal 15 windstone 6', 'forge', '可建造铜火盆、地龙暖炉与冰鉴，炼制辟火丹、驱寒丹。自身耐热、耐寒各 +3℃。', { stats: { heatRes: 3, coldRes: 3 } }],
    ['cook2', '五味灵膳', 2, 5, 18, 'honey 3 milk 2 flour 6', 'cook', '学会以变异作物入馔：赤焰饭团御寒、霜华冷粥解暑、灯笼瓜盅添福……二十余味皆有奇效。'],
    ['body2', '淬体·洗髓', 3, 3, 32, 'emberbar 4 scale 6 ginseng 2', 'body1', '脱胎换骨。生命 +8%，防御 +8%，每秒回复 0.1% 生命。', { stats: { hp: 0.08, def: 0.08, regen: 0.001 } }],
    ['alchemy2', '凝神丹法', 3, 5, 28, 'emberbar 3 iceheart 1 herb 25', 'alchemy', '炼制生肌丹、凝神丹、还魂丹、虎魄丹、玄龟丹与鸿运丹，并可建造双倍速的「八卦丹炉」。'],
    ['frostforge', '霜银百炼', 3, 1, 34, 'frostbar 5 emberbar 5 coal 30', 'climate', '打造霜银斧、霜银镐与霜银兵器，足以撬动秘银与混沌石。采集效率 +8%。', { stats: { harvest: 0.08 } }],
    ['cook3', '仙馔宴席', 4, 5, 46, 'bigfish 3 cloudtea 2 lanternpumpkin 1', 'cook2', '可建造「御膳灶」，烹制沧溟全鱼宴、参王大补汤、九品莲华宴等筵席级灵膳。'],
    ['body3', '淬体·金身', 5, 3, 72, 'netherbar 4 kingginseng 1 thunderjade 4', 'body2', '筋骨如金，百邪不侵。生命 +12%，攻击 +6%，受到伤害 -4%。', { stats: { hp: 0.12, atk: 0.06, dmgTaken: -0.04 } }],
    ['alchemy3', '九转还元', 5, 5, 62, 'soulshard 8 goldlotus 1 darklotus 4', 'alchemy2', '炼制九转还元丹、五行合气丹与化真丹。治疗效果 +10%。', { stats: { healing: 0.1 } }],
  ]),
  // ───────── 农牧：耕作 · 育种 · 牧养 ─────────
  ...branch('farm', [
    ['farm', '引水开畦', 0, 1, 5, 'seed_rice 3 clay 8 wood 8', '', '识得农时。可从收成中留种、沤制草木灰肥、搭建瓜棚，种植产量 +10%。', { stats: { farm: 0.1 } }],
    ['ranch', '牧灵之术', 1, 3, 10, 'fiber 20 rope 4 feed_grass 4', 'farm', '可建造「牧场桩」与「食槽」，放养灵兽以定期收获羽、绒、蜜、鳞等物产，并可蒸制灵息糕。'],
    ['fert', '灵骨沃田', 1, 1, 14, 'bone 6 fert1 4 herb 10', 'farm', '沤制灵骨肥，显著提升作物品质。种植产量 +5%。', { stats: { farm: 0.05 } }],
    ['mutate', '五行育种', 2, 1, 20, 'rice 6 crystal 4 dewdrop 6', 'fert', '参透「以幻技点化作物」之理：变异作物可留种续种，还能把灵晶种成晶芽，以云棉纺出云丝。'],
    ['breed', '育灵传承', 2, 3, 22, 'egg 4 milk 4 crystal 6', 'ranch', '可建造「育灵巢」。繁育的后代可继承双亲的资质、特性与灵纹——一只灵兽身负两条灵纹，由此而始。'],
    ['feed', '百味调饲', 3, 5, 26, 'feed_meat 4 feed_fruit 4 feed_fish 4 honey 4', 'breed', '调制六味合一的「百味灵膳」，任何灵兽都难以抗拒。捕捉率 +4%。', { stats: { capture: 0.04 } }],
    ['ranch2', '灵苑清规', 3, 3, 30, 'frostbar 4 wool 10 milk 6', 'breed', '可建造容纳八只灵兽的「灵苑玉桩」，牧养产出 +20%。', { stats: { ranch: 0.2 } }],
    ['planter', '玉畦九宫', 4, 1, 40, 'frostbar 4 glass 12 fert2 8', 'mutate', '可建造九格相连的「玉畦」，让多重、连锁、巨化灵纹在田间大显身手。种植产量 +8%。', { stats: { farm: 0.08 } }],
    ['fert3', '龙脉沃土', 5, 1, 66, 'chaosstone 2 dragonvein 2 fert2 10', 'planter', '以龙脉晶粉调土，扦根筷子都能发芽。种植产量 +12%。', { stats: { farm: 0.12 } }],
  ]),
  // ───────── 灵契：灵纹 · 阵谱 · 契符 ─────────
  ...branch('spirit', [
    ['rune2', '灵纹贯通·一', 1, 1, 15, 'crystal 6 greenwood 6 copperbar 4', '', '打通「遁—器」之间的灵脉，解锁纹位 r2。放在这里的灵兽会把灵纹同时赋予遁位与器位的幻技。', { slot: ['r2'] }],
    ['talisman2', '灵契符法', 1, 4, 10, 'paper 10 crystal 3 feather 6', '', '学会绘制「灵契符」，捕捉倍率提升至 1.6 倍。'],
    ['preset', '阵谱推演', 2, 0, 16, 'paper 12 crystal 5 windstone 4', 'rune2', '把战斗、农耕、探索三套阵谱（按 X 切换）反复推演，直至换阵如换衣。冷却缩减 +3%，灵力回复 +10%。', { stats: { cdr: 0.03, spRegen: 0.1 } }],
    ['altar', '九元共鸣', 2, 2, 18, 'runestone 4 crystal 6 dewdrop 6', 'rune2', '可建造「共鸣祭坛」。同源灵兽在坛前共鸣，能叩开天浮界之门。元素反应强度 +5%。', { stats: { reaction: 0.05 } }],
    ['companion', '同心之契', 2, 4, 20, 'honey 6 feed_fruit 6 leather 4', 'talisman2', '人兽同心。随行灵兽的强度 +15%，捕捉率 +3%。', { stats: { companion: 0.15, capture: 0.03 } }],
    ['rune3', '灵纹贯通·二', 3, 1, 36, 'emberbar 6 magmacore 2 runestone 4', 'rune2', '打通「器—甲」之间的灵脉，解锁纹位 r3。', { slot: ['r3'] }],
    ['runepillar', '纹柱布阵', 3, 2, 26, 'runestone 6 emberbar 4 crystal 8', 'altar', '可建造「纹柱」，把灵纹借给八米内的灵枢柱。整座家园从此也是一副可搭配的灵阵。'],
    ['talisman3', '玄契符法', 3, 4, 36, 'spiritink 4 pearl 3 silk 6', 'companion', '学会绘制「玄契符」，捕捉倍率提升至 2.4 倍，可结珍稀灵兽。'],
    ['core', '变身·久持', 4, 0, 52, 'frostbar 5 pearl 4 iceheart 3 magmacore 3', 'rune3', '变身多撑 4 秒。真气攒满按 V，四个主位上的灵兽一齐显形，幻技连着放。', { stats: { ultDur: 4 } }],
    ['rune4', '灵纹贯通·三', 4, 1, 60, 'skybar 5 thunderjade 4 cloudsilk 6', 'rune3', '打通「甲—兵」之间的灵脉，解锁纹位 r4。灵阵至此首尾相衔，周流不息。', { slot: ['r4'] }],
    ['seal', '灵纹拓印', 4, 3, 46, 'spiritink 6 voiddust 6 stardust 4', 'runepillar talisman3', '可在观星台把灵兽的灵纹拓成「刻印」，为任意灵兽刻入第二灵纹；并学会纺制魂丝。'],
    ['talisman4', '天契符法', 5, 4, 82, 'stardust 8 soulshard 8 voiddust 8', 'talisman3 seal', '学会绘制「天契符」，捕捉倍率 4 倍，界主亦会低头。'],
    ['ascend', '变身·化境', 5, 0, 76, 'netherbar 5 miragepearl 2 soulthread 3', 'core', '气随心走，攒得快、变得勤。真气积攒 +25%，灵力强度 +6%。', { stats: { ultGain: 0.25, spi: 0.06 } }],
    ['unity', '万象归一', 6, 2, 120, 'chaosbar 3 dragonvein 4 worldseed 1', 'ascend talisman4', '九元归一，诸法同源。攻击与灵力强度 +8%，元素反应强度 +15%，随行强度 +15%，并可立「万象碑」。', { stats: { atk: 0.08, spi: 0.08, reaction: 0.15, companion: 0.15 } }],
  ]),
  // ───────── 营造：建材 · 居所 · 储藏 ─────────
  ...branch('build', [
    ['stone', '石作营造', 0, 1, 5, 'stone 20 clay 10', '', '解锁青砖、石料结构件与青石灵井。石屋的坚固程度是木屋的三倍。'],
    ['light', '万家灯火', 1, 3, 8, 'wood 12 honey 1 crystal 1', '', '解锁灯笼、石灯、桌椅、风铃与木人桩。'],
    ['storage', '纳物之阵', 1, 5, 12, 'ironbar 4 plank 10', '', '可建造三十六格的「铁皮箱」。'],
    ['home', '雅居清供', 2, 3, 15, 'cloth 6 silk 3 plank 12', 'light', '解锁雕花木床、书架、屏风、茶席、盆景、苍梧石像等陈设，并可织造月华锦。'],
    ['glass', '琉璃作', 2, 1, 20, 'glass 10 ironbar 4 crystal 5', 'stone', '解锁通透华美的琉璃结构件与灵晶灯，造一间真正的温室或观星阁。'],
    ['healer', '灵泉引脉', 2, 0, 22, 'dewdrop 10 crystal 8 herb 20', 'stone', '可建造「灵泉」，治疗伤势与灵兽的灵伤。治疗效果 +5%。', { stats: { healing: 0.05 } }],
    ['market', '坊市开张', 3, 5, 25, 'cloth 8 copperbar 10 leather 4', 'storage', '可建造「集市摊」，足不出户售卖物产。'],
    ['home2', '云上仙居', 4, 3, 42, 'cloudsilk 6 stardust 4 moonsilk 2', 'home', '解锁云锦榻、星砂穹灯、引魂灯树等仙家陈设，并可织造云锦。'],
    ['storage2', '须弥纳芥', 4, 5, 46, 'skybar 4 thunderjade 4 moonsilk 2', 'market', '可建造六十格的「须弥匣」。'],
  ]),
  // ───────── 界域：星门 · 秘境 · 保险 ─────────
  ...branch('realm', [
    ['research', '观星问道', 1, 2, 8, 'paper 8 crystal 3 plank 6', '', '可建造「观星台」：绘星图、写残简、制归乡符，一切界域之术由此起步。'],
    ['rift', '裂隙之钥', 2, 1, 18, 'crystal 8 ironbar 4 silk 2', 'research', '可建造「秘境裂门」并打磨「秘境符钥」。门后高风险、高回报：带得出来的，才是你的。'],
    ['stargate', '星门营造', 2, 3, 24, 'starchart 1 runestone 4 crystal 10', 'research', '可在家园建造「星门」，不必再跋涉至野外遗迹。'],
    ['safe1', '芥子锦囊·一', 3, 0, 20, 'silk 4 crystal 6 leather 4', 'rift', '秘境灵囊的保险格 +1（共 3 格）。保险格内之物，纵使倒下也不会遗失。'],
    ['treasure', '辨宝心得', 3, 1, 34, 'voiddust 4 paper 12 emberbar 2', 'rift', '学会在观星台拆解秘宝、撰写《周天真解》。机缘 +8%，秘境中更易见珍品。', { stats: { luck: 0.08 } }],
    ['starfrost', '星轨校准·霜', 3, 3, 30, 'starchart 2 emberbar 4 magmacore 1', 'stargate', '以熔核为针、星图为盘，将星门校准至极北之位——【解锁世界：霜穹界】。那里终年低于零下，请先备好暖炉与赤椒火锅。', { world: 'frost' }],
    ['safe2', '芥子锦囊·二', 4, 0, 40, 'voiddust 6 frostbar 3 silk 6', 'safe1', '秘境灵囊的保险格 +1（共 4 格）。'],
    ['safe3', '芥子锦囊·三', 5, 0, 66, 'voiddust 12 cloudsilk 6 pearl 4', 'safe2', '秘境灵囊的保险格 +1（共 5 格）。'],
    ['wayfare', '缩地成寸', 4, 3, 48, 'windstone 20 cloudsilk 4 skybar 2', 'starfrost', '踏遍诸界的脚力。移动速度 +5%，体力上限 +15%。', { stats: { move: 0.05, stamina: 0.15 } }],
    ['safe4', '芥子锦囊·四', 6, 0, 100, 'voiddust 20 miragepearl 3 mawtooth 3 swordfrag 3', 'safe3', '秘境灵囊的保险格 +1（共 6 格），已是此术极限。'],
    ['gearboot', '天工重启', 5, 3, 76, 'gearpart 12 circuit 3 netherbar 4 starchart 3', 'wayfare', '破译上古机枢的启动星码。研究完成后，在星门献上一枚「机巧核心」——【解锁世界：机巧界】。（图鉴收录 30 种灵兽亦可绕过此法。）', { world: 'gear' }],
    ['void', '太虚游', 6, 2, 104, 'chaosstone 6 dragonvein 3 voiddust 20', 'gearboot safe3', '出入诸界如归家。经验 +12%，机缘 +8%，并可撰写《太初玉册》、供养界木盆栽与应龙影壁。', { stats: { xp: 0.12, luck: 0.08 } }],
  ]),
  // ───────── 机巧：供电 · 灵路 · 天工 ─────────
  ...branch('mech', [
    ['gear', '机巧初探', 1, 2, 15, 'gearpart 4 copperbar 6 oil 1', 'forge', '可建造「机巧台」与为其供电的「风轮机」，批量压制齿轮、符石与契符。'],
    ['power', '雷池引电', 2, 2, 22, 'copperbar 10 gearpart 6 crystal 6', 'gear', '摸清电流脾性，学会以木炭炼油。制作速度 +10%。雷系灵兽驻守灵枢柱，便是最好的发电机。', { stats: { craft: 0.1 } }],
    ['furnace2', '星火高炉', 3, 1, 32, 'emberbar 6 magmacore 3 brick 30', 'power', '可建造两倍有余炉速的「星火高炉」，以及镇暑的「玄冰柱」。'],
    ['circuit', '灵路经纬', 3, 2, 38, 'thunderjade 3 skybar 2 glass 10', 'power', '学会在玉板上嵌出灵力经络，制作「灵路板」。'],
    ['craft', '天工巧手', 4, 4, 42, 'skybar 4 magmaglass 2 leather 8', 'power', '可建造「天工锻台」。制作速度 +20%。', { stats: { craft: 0.2 } }],
    ['powercell', '蓄灵成匣', 4, 1, 50, 'circuit 4 thunderjade 6 oil 6', 'circuit furnace2', '制作「蓄灵匣」，并可建造发电十四的「蓄灵机」。'],
    ['mechcore', '机巧之心', 5, 3, 70, 'powercell 1 circuit 4 netherbar 4', 'powercell craft', '赋死物以灵明，组装「机巧核心」。它是叩开机巧界的祭品，也是一切高阶傀儡的心脏。'],
    ['chaos', '混沌锻造', 6, 2, 112, 'mithrilbar 8 chaosstone 6 mechcore 1', 'mechcore', '以混沌石调和诸金，炼成「混沌金」。攻击 +6%，暴击伤害 +15%。', { stats: { atk: 0.06, critDmg: 0.15 } }],
  ]),
];
