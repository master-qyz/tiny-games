/**
 * 建筑表。网格 2m、层高 3m。结构件三种材质按 `<部件>_<wood|stone|glass>` 命名，客户端可据此拆出部件与材质。
 * snap：grid=占网格 edge=贴网格边 top=放在地面或顶面上 free=自由摆放。power：正=耗电 负=发电。
 */
import type { BuildFunc, BuildingDef } from '../types';

type Opt = Partial<Pick<BuildingDef, 'tech' | 'power' | 'limit' | 'walkTop' | 'solid' | 'model' | 'glow' | 'warm'>>;
const stacks = (s: string) => { const t = s.split(' '), o: { id: string; n: number }[] = []; for (let i = 0; i < t.length; i += 2) o.push({ id: t[i], n: +t[i + 1] }); return o; };
const B = (cat: BuildingDef['cat'], id: string, name: string, size: [number, number, number], snap: BuildingDef['snap'], hp: number, cost: string, func: BuildFunc, desc: string, o: Opt = {}): BuildingDef =>
  ({ id, name, desc, cat, size, snap, solid: true, cost: stacks(cost), hp, func, model: id, ...o });
const STRUCT: BuildFunc = { t: 'struct' }, DOOR: BuildFunc = { t: 'door' };
const deco = (comfort: number): BuildFunc => ({ t: 'decor', comfort });

/** 一整套结构件；cost 顺序：地基 墙 窗墙 门墙 楼板 屋顶 楼梯 立柱 栏杆 */
const kit = (mat: 'wood' | 'stone' | 'glass', hp: number, tech: string | undefined, cost: string[], text: [string, string][]): BuildingDef[] => {
  const parts: [string, [number, number, number], BuildingDef['snap'], BuildFunc, number, Opt][] = [
    ['foundation', [2, 0.3, 2], 'grid', STRUCT, 1.5, { walkTop: true }], ['wall', [2, 3, 0.2], 'edge', STRUCT, 1, {}], ['window', [2, 3, 0.2], 'edge', STRUCT, 0.8, {}], ['door', [2, 3, 0.2], 'edge', DOOR, 0.8, {}],
    ['floor', [2, 0.3, 2], 'grid', STRUCT, 1, { walkTop: true }], ['roof', [2, 1.2, 2], 'grid', STRUCT, 0.8, { walkTop: true }], ['stairs', [2, 3, 2], 'grid', STRUCT, 1, { walkTop: true }],
    ['post', [0.4, 3, 0.4], 'free', STRUCT, 0.8, {}], ['fence', [2, 1.1, 0.15], 'edge', STRUCT, 0.5, {}],
  ];
  return parts.map(([p, size, snap, func, k, o], i) => B('struct', `${p}_${mat}`, text[i][0], size, snap, Math.round(hp * k), cost[i], func, text[i][1], { ...o, ...(tech ? { tech } : {}) }));
};

export const BUILDINGS: BuildingDef[] = [
  // ───────── 结构：木 / 石 / 琉璃 ─────────
  ...kit('wood', 300, undefined, ['wood 6', 'wood 4 fiber 2', 'wood 4 fiber 3', 'wood 4 plank 1 rope 1', 'wood 5', 'wood 3 fiber 4', 'wood 7', 'wood 3', 'wood 3'], [
    ['木地基', '夯土垫木，安家的第一块落脚处。'], ['木墙', '原木拼成的墙，雨夜里有松香。'], ['木格窗墙', '开着方格窗的木墙，推开便是院中月色。'], ['木门墙', '带门扇的墙，按 F 开合；野兽不会敲门。'],
    ['木楼板', '架在柱墙之上的木板，二楼由此而来。'], ['茅草屋顶', '厚厚一层茅草，挡雨也藏麻雀。'], ['木楼梯', '一阶一阶通向上层，踩上去会吱呀两声。'], ['木立柱', '撑起屋檐的圆木，可在墙外自由摆放。'], ['木栅栏', '齐腰的木栅，圈得住鸡，圈不住心。']]),
  ...kit('stone', 900, 'tech_stone', ['stone 10', 'stone 5 brick 2', 'stone 4 brick 2 glass 1', 'stone 4 brick 1 plank 2', 'stone 8 plank 1', 'brick 3 plank 2', 'stone 10 brick 2', 'stone 6', 'stone 5'], [
    ['石地基', '条石垒就的地基，百年不沉。'], ['青砖墙', '磨砖对缝的青墙，挡得住山兽冲撞。'], ['花窗砖墙', '嵌着琉璃花窗的砖墙，午后会在地上印出光斑。'], ['朱漆门墙', '青砖门洞配朱漆大门，按 F 开合。'],
    ['石楼板', '厚实的石板楼面，走上去没有一点声响。'], ['青瓦屋顶', '筒瓦覆顶、滴水成帘，听雨的好地方。'], ['石阶', '宽厚的石阶，适合坐着等人。'], ['石立柱', '刻有云纹的石柱，撑得起大殿。'], ['石栏杆', '望柱与栏板相接，桥边台上皆宜。']]),
  ...kit('glass', 620, 'tech_glass', ['glass 3 stone 6', 'glass 3', 'glass 4', 'glass 3 copperbar 1', 'glass 3 plank 1', 'glass 3 copperbar 1', 'glass 4 stone 4', 'glass 2 crystal 1', 'glass 2'], [
    ['琉璃地基', '通透的琉璃台基，脚下像踩着一汪浅水。'], ['琉璃墙', '整面的琉璃，温室与观星阁的不二之选。'], ['琉璃棂窗', '细棂分格的彩窗，日光穿过便成虹。'], ['琉璃门墙', '轻盈的琉璃门，按 F 开合时叮然有声。'],
    ['琉璃楼板', '看得见楼下烟火的地板，恐高者慎入。'], ['琉璃瓦顶', '流光溢彩的宫顶，落雪时尤其好看。'], ['琉璃阶', '一阶一色的梯，走上去像登虹桥。'], ['晶柱', '内嵌灵晶的立柱，入夜泛着微光。'], ['琉璃栏杆', '临水而设的透明栏杆，不与风景争抢。']]),
  B('struct', 'gate_fence', '栅栏门', [2, 1.2, 0.15], 'edge', 150, 'wood 4 rope 1', DOOR, '与栅栏配套的小门，按 F 开合，牧场进出全靠它。'),

  // ───────── 工坊 ─────────
  B('station', 'workbench', '工作台', [2, 1.1, 1], 'top', 260, 'wood 8 stone 4 fiber 4', { t: 'station', kind: 'workbench', speed: 1 }, '一切器物的起点：木作、符纸、契符与饲料皆在此制作。匠作类灵兽驻守附近的灵枢柱可为它提速。'),
  B('station', 'campfire', '篝火', [1.2, 0.6, 1.2], 'top', 120, 'wood 4 stone 4', { t: 'station', kind: 'cookpot', speed: 0.6 }, '最简单的灶，也是最暖的灯。可烹制一切料理，只是慢些；焰系幻技可助燃。', { solid: false, glow: 9, warm: [6, 14] }),
  B('station', 'cookpot', '灵膳灶台', [2, 1.2, 1.2], 'top', 320, 'stone 10 clay 6 copperbar 3', { t: 'station', kind: 'cookpot', speed: 1.2 }, '砖砌双眼灶，火候稳定。焙火类灵兽在旁，出锅更快。', { glow: 6, warm: [4, 10], tech: 'tech_cook' }),
  B('station', 'furnace', '熔炉', [2, 2.2, 2], 'top', 500, 'stone 15 clay 8', { t: 'station', kind: 'furnace', speed: 1 }, '烧炭、制砖、炼锭。对它施放焰系幻技，或让焙火灵兽驻守在旁，炉温便会陡升。', { glow: 6, warm: [4, 10], tech: 'tech_smelt' }),
  B('station', 'loom', '织机', [2, 1.6, 1.2], 'top', 260, 'plank 8 rope 3', { t: 'station', kind: 'loom', speed: 1 }, '经纬相错，丝棉成锦。织布、鞣革、搓绳都用得上。', { tech: 'tech_weave' }),
  B('station', 'alchemy', '炼丹炉', [1.6, 2, 1.6], 'top', 420, 'brick 8 copperbar 4 crystal 2', { t: 'station', kind: 'alchemy', speed: 1 }, '三足圆腹的铜丹炉，药香能飘出半里。炼制丹药、灵墨与灵肥。', { tech: 'tech_alchemy' }),
  B('station', 'forge', '锻造台', [2, 1.2, 1.4], 'top', 600, 'stone 14 brick 6 ironbar 4 coal 6', { t: 'station', kind: 'forge', speed: 1 }, '铁砧、淬槽与风箱一应俱全。打造精铁以上的工具与器胚。', { tech: 'tech_forge' }),
  B('station', 'assembler', '机巧台', [2, 2, 2], 'top', 700, 'ironbar 8 gearpart 6 copperbar 6 crystal 4', { t: 'station', kind: 'assembler', speed: 1 }, '需供电（3）：附近的风轮机、蓄灵机，或驻有雷系灵兽的灵枢柱皆可。组装齿轮、灵路与机巧核心。', { tech: 'tech_gear', power: 3 }),
  B('station', 'research', '观星台', [2, 2.4, 2], 'top', 420, 'plank 10 paper 6 crystal 4 copperbar 3', { t: 'station', kind: 'research', speed: 1 }, '浑仪与书案。绘制星图、撰写悟道残简、拓印灵纹、打磨秘境符钥。', { tech: 'tech_research' }),
  B('station', 'blastfurnace', '星火高炉', [2, 3.2, 2], 'top', 1100, 'brick 20 emberbar 6 magmacore 2 gearpart 4', { t: 'station', kind: 'furnace', speed: 2.4 }, '以熔核为心的高炉，需供电（4）鼓风。炼锭速度是寻常熔炉的两倍有余。', { tech: 'tech_furnace2', power: 4 }),
  B('station', 'cookhall', '御膳灶', [2, 1.6, 2], 'top', 700, 'brick 12 emberbar 4 frostbar 2 plank 8', { t: 'station', kind: 'cookpot', speed: 2.2 }, '冰火双灶、八眼齐开，筵席级的灵膳台。', { glow: 6, warm: [4, 10], tech: 'tech_cook3' }),
  B('station', 'baguafurnace', '八卦丹炉', [2, 2.6, 2], 'top', 900, 'brick 12 frostbar 4 iceheart 2 runestone 4', { t: 'station', kind: 'alchemy', speed: 2 }, '八门开阖、水火既济，丹成之快令老丹师瞠目。', { tech: 'tech_alchemy2' }),
  B('station', 'starforge', '天工锻台', [2, 1.8, 2], 'top', 1300, 'netherbar 4 skybar 4 magmaglass 4 runestone 6', { t: 'station', kind: 'forge', speed: 2.2 }, '以天浮金为砧、熔晶为火，锤落处星屑四溅。', { tech: 'tech_craft' }),

  // ───────── 农事 ─────────
  B('farm', 'planter', '种植床', [2, 0.5, 2], 'top', 160, 'wood 8 clay 4 fiber 4', { t: 'plot', slots: 4 }, '四格木槽填好熟土，无需开垦即可播种，摆在屋顶、浮岛或雪原上都行。'),
  B('farm', 'planter_jade', '玉畦', [4, 0.5, 4], 'top', 420, 'brick 10 glass 6 frostbar 2 fert2 4', { t: 'plot', slots: 9 }, '九宫格的玉石苗床，三三相邻，最适合多重、连锁灵纹的浇灌与收割。', { tech: 'tech_planter' }),
  B('farm', 'scarecrow', '稻草人', [0.8, 2, 0.6], 'top', 90, 'fiber 10 wood 3 cloth 1', deco(1), '戴着你旧斗笠的稻草人。它在，十四米内的野兽便不敢来偷啃将熟的庄稼。', { solid: false }),
  B('farm', 'well', '青石灵井', [2, 2.2, 2], 'top', 500, 'stone 20 plank 4 rope 2 dewdrop 2', deco(3), '打在灵脉上的水井，井绳磨出了沟。院子有井，便有了人气。', { tech: 'tech_stone' }),
  B('farm', 'trellis', '瓜棚藤架', [2, 2.4, 2], 'grid', 140, 'wood 8 rope 2', deco(2), '爬满藤蔓的棚架，夏夜乘凉的好去处。', { solid: false, tech: 'tech_farm' }),

  // ───────── 牧养 ─────────
  B('ranch', 'ranch', '牧场桩', [0.8, 1.8, 0.8], 'top', 260, 'wood 12 rope 4 fiber 10', { t: 'ranch', slots: 4, radius: 8 }, '立桩为界，八米之内可放养四只灵兽，定期收获羽、绒、蜜、鳞等物产。', { tech: 'tech_ranch' }),
  B('ranch', 'ranch_jade', '灵苑玉桩', [1, 2.4, 1], 'top', 700, 'runestone 4 frostbar 3 leather 4 crystal 4', { t: 'ranch', slots: 8, radius: 13 }, '刻着安神纹的玉桩，方圆十三米内可放养八只灵兽。', { tech: 'tech_ranch2' }),
  B('ranch', 'trough', '食槽', [2, 0.7, 0.8], 'top', 160, 'plank 5 clay 2', { t: 'trough', slots: 6 }, '放入饲料后，附近牧场的灵兽会自行取食，省去日日投喂。', { tech: 'tech_ranch' }),
  B('ranch', 'nest', '育灵巢', [2, 1.2, 2], 'top', 320, 'greenwood 8 fiber 24 silk 2 crystal 3', { t: 'nest' }, '以青灵木与软草筑成的巢。放入同家族或同元素的一雌一雄即可繁育，资质、特性与灵纹皆可传承。', { tech: 'tech_breed' }),

  // ───────── 灵枢 ─────────
  B('spirit', 'pillar', '灵枢柱', [1, 2.6, 1], 'top', 400, 'stone 10 crystal 3 wood 4', { t: 'pillar' }, '把灵阵搬进家园的核心：灵兽驻入后，会依其所长在周围焙火、灌溉、采伐、收割或镇守。'),
  B('spirit', 'runepillar', '纹柱', [0.8, 2.2, 0.8], 'top', 400, 'runestone 4 crystal 4 copperbar 3', { t: 'runepillar' }, '驻入的灵兽不工作，而是把灵纹借给八米内的灵枢柱：多重使目标增多，巨化使范围扩大，回响使产出翻倍……', { tech: 'tech_runepillar' }),
  B('spirit', 'altar', '共鸣祭坛', [3, 1.6, 3], 'top', 900, 'runestone 6 crystal 8 windstone 8 brick 6', { t: 'altar' }, '九方刻着九元素的石坛。带着同元素灵阵在此共鸣，可叩开某些世界的门。', { tech: 'tech_altar', limit: 1 }),
  B('spirit', 'healer', '灵泉', [2.4, 1.4, 2.4], 'top', 600, 'stone 20 crystal 6 dewdrop 6 herb 10', { t: 'healer' }, '引灵脉成泉，缓慢治愈靠近的人与灵兽，亦可在此医治灵伤。', { tech: 'tech_healer', limit: 2 }),

  // ───────── 界域 ─────────
  B('portal', 'stargate', '星门', [4, 5, 1.2], 'top', 2000, 'runestone 10 crystal 16 copperbar 8 starchart 1', { t: 'gate' }, '自家院中的星门，可往来一切已解锁的世界，亦可在门前献祭叩界。', { tech: 'tech_stargate', limit: 1 }),
  B('portal', 'riftgate', '秘境裂门', [3, 4, 1], 'top', 1500, 'runestone 6 crystal 10 ironbar 6 silk 2', { t: 'riftgate' }, '以符钥撕开的裂隙。门后是葬剑古墟、幻海蜃楼与饕餮腹渊——带得出来的，才是你的。', { tech: 'tech_rift', limit: 1 }),

  // ───────── 居所与器用 ─────────
  B('decor', 'chest_wood', '木箱', [1.2, 0.9, 0.8], 'top', 180, 'wood 10 stone 2', { t: 'chest', slots: 20 }, '二十格的木箱，采掘、采伐、收割的灵枢柱会把所得送入附近的箱子。'),
  B('decor', 'chest_iron', '铁皮箱', [1.3, 1, 0.9], 'top', 480, 'plank 8 ironbar 4', { t: 'chest', slots: 36 }, '三十六格，铁皮包角，锁扣沉稳。', { tech: 'tech_storage' }),
  B('decor', 'chest_jade', '须弥匣', [1.2, 1.1, 1], 'top', 900, 'thunderjade 3 skybar 2 moonsilk 1 plank 6', { t: 'chest', slots: 60 }, '纳须弥于芥子，小小一匣容六十格。', { tech: 'tech_storage2' }),
  B('decor', 'bed_straw', '草床', [1.2, 0.5, 2.2], 'top', 80, 'fiber 14 wood 4', { t: 'bed' }, '铺着干草的床铺。睡过一次后，倒下或使用归乡符都会回到这里。', { solid: false }),
  B('decor', 'bed_wood', '雕花木床', [2, 1.6, 2.4], 'top', 260, 'plank 10 cloth 5 feather 8', { t: 'bed' }, '有帐有枕的好床，梦里都是好天气。', { tech: 'tech_home' }),
  B('decor', 'bed_cloud', '云锦榻', [2.2, 1.8, 2.4], 'top', 420, 'cloudcloth 3 skybar 2 moonsilk 2', { t: 'bed' }, '离地三寸的榻，翻身时云会让开。', { tech: 'tech_home2' }),
  B('decor', 'torch', '火把', [0.3, 1.6, 0.3], 'top', 40, 'wood 2 fiber 2', { t: 'light', radius: 8 }, '插地即燃的松脂火把，驱散一小圈夜色。', { solid: false }),
  B('decor', 'lamp_paper', '竹骨灯笼', [0.6, 2.4, 0.6], 'top', 80, 'wood 3 paper 3 honey 1', { t: 'light', radius: 11 }, '竹竿挑起的暖黄灯笼，晚归时老远便能认出家。', { solid: false, tech: 'tech_light' }),
  B('decor', 'lamp_stone', '石灯笼', [0.8, 1.6, 0.8], 'top', 260, 'stone 10 crystal 1', { t: 'light', radius: 13 }, '庭院一角的石灯，苔痕慢慢爬上灯座。', { tech: 'tech_light' }),
  B('decor', 'lamp_crystal', '灵晶灯', [0.6, 2.8, 0.6], 'top', 220, 'glass 3 crystal 2 copperbar 1', { t: 'light', radius: 17 }, '灵晶自明，其光清冷不刺眼。', { tech: 'tech_glass' }),
  B('decor', 'lamp_star', '星砂穹灯', [1, 3.2, 1], 'top', 320, 'stardust 4 glass 4 skybar 1', { t: 'light', radius: 24 }, '一盏倒扣的夜空，点亮时屋里便有了银河。', { tech: 'tech_home2' }),
  B('decor', 'brazier', '铜火盆', [1, 0.9, 1], 'top', 220, 'copperbar 3 coal 6 stone 4', { t: 'heater', radius: 7, temp: 16 }, '周围七米升温十六度，雪夜里人和灵兽都会挤过来。', { tech: 'tech_climate' }),
  B('decor', 'heater', '地龙暖炉', [1.6, 1.8, 1], 'top', 460, 'brick 10 emberbar 3 magmacore 1', { t: 'heater', radius: 13, temp: 30 }, '熔核埋于砖下，十三米内温暖如春，霜穹营地的命根子。', { tech: 'tech_climate' }),
  B('decor', 'icebox', '冰鉴', [1.2, 1.1, 1.2], 'top', 300, 'copperbar 4 glass 2 windstone 6', { t: 'heater', radius: 8, temp: -16 }, '以岚石引风、铜腹储凉，八米内降温十六度。熔砂界旅人的续命之物。', { tech: 'tech_climate' }),
  B('decor', 'icepillar', '玄冰柱', [1, 2.2, 1], 'top', 460, 'iceheart 3 frostbar 2 runestone 1', { t: 'heater', radius: 13, temp: -30 }, '冰心为核，十三米内暑气全消。', { tech: 'tech_furnace2' }),
  B('decor', 'market', '集市摊', [2.4, 2.6, 1.6], 'top', 260, 'plank 10 cloth 4 copperbar 4', { t: 'market' }, '支起布棚便有人来。可随时出售物品换取灵玉，不必再跑远路寻商人。', { tech: 'tech_market', limit: 2 }),
  B('decor', 'windmill', '风轮机', [2, 5, 2], 'top', 520, 'plank 10 ironbar 4 rope 4 windstone 6', deco(2), '迎风而转的木轮，发电（4）。为附近的机巧台、高炉供电。', { tech: 'tech_gear', power: -4 }),
  B('decor', 'dynamo', '蓄灵机', [2, 2.4, 2], 'top', 900, 'powercell 2 circuit 2 skybar 3 gearpart 6', deco(1), '把雷暴关进铜箱，稳定发电（14），足以驱动一整座工坊。', { tech: 'tech_powercell', power: -14 }),
  B('decor', 'sign', '告示牌', [1, 1.5, 0.2], 'top', 60, 'wood 4', { t: 'sign' }, '插块木牌，写上你想让人（或灵兽）知道的事。', { solid: false }),
  B('decor', 'dummy', '木人桩', [0.8, 1.9, 0.8], 'top', 600, 'wood 8 rope 2', deco(1), '挨过无数幻技的木人，脸上仍带着笑。', { tech: 'tech_light' }),
  B('decor', 'table', '八仙桌', [1.8, 0.9, 1.8], 'top', 160, 'plank 6', deco(2), '能坐八个人的方桌，正好缺两个朋友。', { tech: 'tech_light' }),
  B('decor', 'chair', '圈椅', [0.8, 1.1, 0.8], 'top', 80, 'plank 3', deco(1), '扶手圆润的圈椅，坐久了不想起来。', { solid: false, tech: 'tech_light' }),
  B('decor', 'flowerpot', '花盆', [0.6, 0.9, 0.6], 'top', 50, 'clay 3 herb 1', deco(1), '陶盆里栽一株灵草，窗台便活了。', { solid: false }),
  B('decor', 'rug_red', '绛红地毯', [3, 0.05, 2], 'top', 60, 'cloth 4 berry 6', deco(2), '灵莓染就的地毯，进门先踩两脚。', { solid: false, tech: 'tech_weave' }),
  B('decor', 'rug_beast', '灵兽团毯', [2.4, 0.05, 2.4], 'top', 60, 'wool 6 cloth 2', deco(3), '圆形绒毯，灵兽们会为谁睡正中间打架。', { solid: false, tech: 'tech_home' }),
  B('decor', 'banner', '云纹旗幡', [0.6, 3.4, 0.2], 'top', 70, 'cloth 2 wood 3 feather 2', deco(1), '风起时猎猎作响，远远便知此处有人家。', { solid: false, tech: 'tech_weave' }),
  B('decor', 'bookshelf', '书架', [2, 2.2, 0.6], 'top', 200, 'plank 8 paper 8', deco(3), '塞满游记与丹方的书架，最下面一层被啃过。', { tech: 'tech_home' }),
  B('decor', 'screen', '花鸟屏风', [2.4, 2, 0.3], 'top', 120, 'plank 4 silk 2 paper 3', deco(3), '绢面绘着青岚四时，隔出一方清静。', { tech: 'tech_home' }),
  B('decor', 'windchime', '檐角风铃', [0.4, 0.8, 0.4], 'free', 40, 'windstone 2 copperbar 1 rope 1', deco(2), '岚石片串成的风铃，风大时像有人在远处笑。', { solid: false, tech: 'tech_light' }),
  B('decor', 'bonsai', '寒松盆景', [0.8, 1.1, 0.8], 'top', 90, 'frostpine 2 clay 4 stone 2', deco(3), '一尺之内有千山，浇水时记得只浇一滴。', { solid: false, tech: 'tech_home' }),
  B('decor', 'teaset', '茶席', [1.6, 0.6, 1.2], 'top', 70, 'plank 3 clay 4 tea 3', deco(3), '矮几、陶壶、两只杯。另一只一直给客人留着。', { solid: false, tech: 'tech_home' }),
  B('decor', 'fishtub', '锦鲤缸', [1.4, 1, 1.4], 'top', 260, 'clay 12 fish 2 kelp 2', deco(3), '一缸清水两尾鱼，灵猫一坐就是半日。', { tech: 'tech_home' }),
  B('decor', 'coralvase', '珊瑚瓶', [0.7, 1.4, 0.7], 'top', 90, 'coral 4 glass 2 pearl 1', deco(4), '赤珊瑚插瓶，满室海气。', { solid: false, tech: 'tech_home2' }),
  B('decor', 'soullantern', '引魂灯树', [1.4, 3, 1.4], 'top', 260, 'netherwood 6 soulthread 1 soulshard 3', { t: 'light', radius: 15 }, '枝头悬着七盏幽灯，据说灵兽的祖先会循光回家看看。', { tech: 'tech_home2' }),
  B('decor', 'statue_stag', '苍梧石像', [2, 3.4, 2], 'top', 900, 'stone 30 greenwood 10 runestone 2', deco(5), '青岚界主的石像，角上常有真的鸟来做窝。', { tech: 'tech_home' }),
  B('decor', 'statue_dragon', '应龙影壁', [4, 3, 0.8], 'top', 1600, 'brick 20 dragonvein 2 magmaglass 2', deco(8), '龙影在壁上缓缓游动，客人总以为是自己眼花。', { tech: 'tech_void' }),
  B('decor', 'worldtree', '界木盆栽', [2, 3.6, 2], 'top', 900, 'worldseed 1 fert3 2 greenwood 10', deco(10), '一颗世界种被你养在了院子里，树冠下偶尔会飘出别处的雪。', { tech: 'tech_void', limit: 3 }),
  B('decor', 'monument', '万象碑', [3, 5, 1.6], 'top', 3000, 'core_primal 1 chaosbar 6 dragonvein 6 runestone 20', deco(20), '以太初界核为眼的巨碑，刻着八界之名，以及你和每一只灵兽的名字。', { tech: 'tech_unity', limit: 1 }),
];
