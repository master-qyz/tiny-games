/**
 * 自己的装备（docs/MORPH.md 第 5 节）：兵器十六种 × 九代、四件衣装 × 九代，物品与配方都由这里的几张表生成。
 * 物品 id：arm_<种类>_<代>、hat_<代>、coat_<代>、boot_<代>、cuff_<代>。只引用类型与 weapons.ts，免得数据表互相绕圈。
 */
import type { IconShape, ItemDef, Rarity, StatMods, StationKind, WearSlot, WeaponType } from '../types';
import { WEAPONS } from './weapons';

/** 先开放打造的八种；其余八种只作补发与掉落 */
export const FORGEABLE: WeaponType[] = ['sword', 'greatsword', 'dagger', 'spear', 'hammer', 'scythe', 'bow', 'staff'];
export const WEAPON_TYPES = Object.keys(WEAPONS) as WeaponType[];
export type Garb = 'hat' | 'coat' | 'boot' | 'cuff';
export const GARB_SLOT: Record<Garb, Exclude<WearSlot, 'hand'>> = { hat: 'head', coat: 'body', boot: 'feet', cuff: 'wrist' };
export const GARBS = Object.keys(GARB_SLOT) as Garb[];
export const WEAR_NAME: Record<WearSlot, string> = { hand: '兵器', head: '帽冠', body: '衣袍', feet: '鞋履', wrist: '护腕' };

/** 九代：材料、衣装主题、几级能穿、稀有度、两色 */
export const TIERS: { mat: string; pre: string; set: string; lv: number; rarity: Rarity; c1: string; c2: string; how: string }[] = [
  { mat: '木', pre: '青木', set: '青岚行者', lv: 1, rarity: 1, c1: '#a87a48', c2: '#b9d487', how: '青灵木削成，轻巧趁手' },
  { mat: '赤铜', pre: '赤铜', set: '赤霞匠人', lv: 5, rarity: 1, c1: '#d9743a', c2: '#ffc08a', how: '赤铜铸成，通体凝着一抹晚霞' },
  { mat: '精铁', pre: '精铁', set: '铁岭镖师', lv: 10, rarity: 2, c1: '#6f7f92', c2: '#d5dde6', how: '精铁百锻，沉稳可靠' },
  { mat: '炎铜', pre: '流火', set: '熔砂旅人', lv: 15, rarity: 2, c1: '#c23d22', c2: '#ffb347', how: '炎铜淬过地火，握久了掌心微微发烫' },
  { mat: '霜银', pre: '凝霜', set: '霜穹猎手', lv: 22, rarity: 3, c1: '#7fb4d8', c2: '#eefaff', how: '霜银冷锻，挥动时带起一缕白霜' },
  { mat: '天浮金', pre: '浮云', set: '云海飞客', lv: 30, rarity: 3, c1: '#e0b64c', c2: '#dff3ff', how: '天浮金打造，轻得像托着一片云' },
  { mat: '冥铁', pre: '幽冥', set: '冥河渡者', lv: 38, rarity: 4, c1: '#3f3768', c2: '#9f8cf0', how: '冥铁铸就，入夜便透出幽幽冷光' },
  { mat: '秘银', pre: '天工', set: '铜城机师', lv: 45, rarity: 4, c1: '#6fc7b8', c2: '#f2e2a8', how: '秘银为骨、齿轮为心，上古匠神的手艺' },
  { mat: '混沌', pre: '混沌', set: '太初行者', lv: 55, rarity: 5, c1: '#8a4fd0', c2: '#ffd9f4', how: '混沌金熔铸，九色在其中流转不休' },
];
export const TOP_TIER = TIERS.length - 1;
/** 这个等级穿得上的最高一代 */
export const tierAt = (lv: number) => { let t = 0; while (t < TOP_TIER && lv >= TIERS[t + 1].lv) t++; return t; };

/**
 * 每一代给多少点数。人物自身的底子按同样的数让出一截（见 shared/wear.ts 的 heroBase）：让出的量在换代前一级正好等于这一代给的，
 * 所以穿着同级的一身，任何等级都不比从前弱，多出来的也不到 5%。改这四行要跑 tests/wear.test.ts。
 */
export const GROW = {
  atk: [2, 3, 4, 6, 8.5, 11.5, 15, 19, 24],
  hp: [10, 16, 22, 30, 42, 55, 68, 82, 100],
  def: [1, 1.5, 2.5, 3.5, 5, 6.5, 8, 10, 12],
  spi: [1, 2, 3, 4, 6, 8, 10, 12, 15],
};
/** 一级时先让出多少 */
export const FIRST = { atk: 1.7, hp: 6, def: 0.8, spi: 0.6 };

/** 兵器各自的脾气：攻击倍率（一成里的零头）与一条小特色，从第 0 代到第 8 代均匀长 */
const TEMPER: Record<WeaponType, { noun: string; k: number; stat: keyof StatMods; v: [number, number]; how: string }> = {
  sword: { noun: '剑', k: 1, stat: 'crit', v: [0.01, 0.02], how: '三连轻快，末式剑气脱锋而出' },
  greatsword: { noun: '巨剑', k: 1.04, stat: 'critDmg', v: [0.03, 0.06], how: '势大力沉，末式砸落震地' },
  dagger: { noun: '双匕', k: 1, stat: 'crit', v: [0.012, 0.025], how: '贴身四连，末式突进穿身' },
  spear: { noun: '长枪', k: 1.02, stat: 'critDmg', v: [0.02, 0.05], how: '刺得远，回枪扫开近身之敌' },
  hammer: { noun: '战锤', k: 1.04, stat: 'dmgTaken', v: [-0.004, -0.01], how: '抡砸三记，末锤震翻一片' },
  scythe: { noun: '长镰', k: 1.02, stat: 'leech', v: [0.002, 0.005], how: '大弧回拉，把敌人勾到身前' },
  bow: { noun: '长弓', k: 1, stat: 'critDmg', v: [0.02, 0.05], how: '远远放箭，满弦一箭贯穿成串' },
  gun: { noun: '灵铳', k: 1, stat: 'spRegen', v: [0.02, 0.05], how: '连珠点射，末式倾泻弹匣' },
  staff: { noun: '法杖', k: 1, stat: 'spRegen', v: [0.02, 0.05], how: '灵弹自寻目标，触物即绽' },
  fist: { noun: '拳套', k: 1, stat: 'ultGain', v: [0.02, 0.05], how: '连环快拳，末拳寸劲崩山' },
  whip: { noun: '长鞭', k: 1.02, stat: 'luck', v: [0.01, 0.02], how: '六步之外横扫一圈' },
  fan: { noun: '折扇', k: 1, stat: 'cdr', v: [0.004, 0.01], how: '扇出风刃，合扇推开来敌' },
  ring: { noun: '飞环', k: 1, stat: 'ultGain', v: [0.02, 0.05], how: '去而复返，来回都伤人' },
  umbrella: { noun: '罗伞', k: 1.02, stat: 'dmgTaken', v: [-0.004, -0.01], how: '收伞刺、撑伞旋，还能拨开飞矢' },
  lute: { noun: '琵琶', k: 1, stat: 'healing', v: [0.02, 0.04], how: '弦音追敌，末式一扫满弦' },
  cannon: { noun: '灵炮', k: 1.04, stat: 'reaction', v: [0.02, 0.04], how: '炮弹循弧坠地，炸开一片' },
};
/** 四件衣装逐代的名字与一句说明 */
const NAMES: Record<Garb, [name: string, desc: string][]> = {
  hat: [
    ['草编笠', '山间长草编的宽檐笠，挡得住日头，也接得住细雨。'], ['匠人头巾', '厚布头巾缀着三枚铜扣，炉边干活不怕火星。'], ['镖师斗笠', '铁骨撑檐的黑斗笠，压低些，谁也看不清你的神情。'],
    ['防沙巾', '一圈圈缠好的长巾，风沙进不来，热气出得去。'], ['雪绒暖帽', '护耳垂到肩头，霜穹界的风再大也听不见。'], ['羽翎冠', '浮云羽翎斜插冠上，风往哪吹，它先知道。'],
    ['引魂兜帽', '帽檐下一盏小小魂火，照得见归路。'], ['星瞳目镜', '匠神徒弟的护目镜，看齿轮咬合如看掌纹。'], ['应龙角冠', '仿应龙之角而铸，戴上它，云气自来相随。'],
  ],
  coat: [
    ['粗布短打', '洗得发软的粗布衣，出门、下田、打架都方便。'], ['铜扣皮褂', '匠人的旧皮褂，铜扣擦得锃亮，火星烫不穿。'], ['镖师劲装', '袖口裤脚都束紧了，胸前嵌一片护心精铁。'],
    ['熔砂长褂', '缀着鳞片的沙色长褂，走过地火也不焦。'], ['霜绒猎袄', '云绒里子、霜银扣子，猎手们传了好几代的样式。'], ['流云飞衣', '云丝织成，跳起来时下摆慢半拍才落。'],
    ['夜渡长袍', '魂火烘过的深色长袍，在暗处几乎看不见边。'], ['秘银工衣', '银线走着灵路，口袋多得数不清。'], ['太初天衣', '衣上九色随呼吸明灭，据说裁自天地初开时的第一缕霞。'],
  ],
  boot: [
    ['麻绳草履', '草底麻绳面，踩得到泥土的软硬。'], ['厚底皮靴', '钉了铜掌的厚底靴，走在碎石上笃笃作响。'], ['快步短靴', '镖师赶路的短靴，日行百里也不磨脚。'],
    ['踏火靴', '黑曜石磨成的靴底，烫脚的沙地如履平川。'], ['踏雪毡靴', '厚毡裹着霜银冰爪，结冰的湖面也站得稳。'], ['乘风靴', '靴底嵌着岚石，落脚总比抬脚轻。'],
    ['无声履', '走在枯叶上也没有声响，冥河渡者人手一双。'], ['齿轮长靴', '鞋跟藏着一组小齿轮，每一步都替你省一分力。'], ['踏星靴', '踩过的地方会亮起一点星砂，片刻才灭。'],
  ],
  cuff: [
    ['缠布护腕', '一条粗布缠到肘弯，抡斧头不伤手腕。'], ['铜片护腕', '几片赤铜缝在皮上，打铁挥锤都稳当。'], ['精铁护腕', '走镖人的老伙计，刀来了先拿它挡一挡。'],
    ['炎鳞臂鞲', '火蜥鳞片叠成的臂鞲，出手时带一股热风。'], ['霜银护臂', '薄薄一层霜银，握弓拉弦时格外沉静。'], ['云纹护腕', '云纹里藏着风，出手快了那么一丝。'],
    ['冥铁锁腕', '半截锁链扣在腕上，抬手有极轻的响声。'], ['灵路护腕', '灵路板贴着脉门，手要往哪去它先一步知道。'], ['混沌镯', '一圈混沌金，沉甸甸地压住心浮气躁。'],
  ],
};
/** 冷热抗性逐代：熔砂那顶偏耐热，霜穹那顶偏耐寒 */
const CLIME: [heat: number, cold: number][] = [[1, 1], [1, 1], [2, 2], [4, 1], [1, 4], [2, 3], [3, 3], [3, 3], [4, 4]];
const r3 = (v: number) => Math.round(v * 1000) / 1000, r1 = (v: number) => Math.round(v * 10) / 10;
const grow = ([a, b]: [number, number], t: number) => r3(a + (b - a) * t / TOP_TIER);
const TRAIT: Record<Garb, (t: number) => Pick<NonNullable<ItemDef['wear']>, 'flat' | 'stats'>> = {
  hat: t => ({ flat: { spi: GROW.spi[t] }, stats: { heatRes: CLIME[t][0], coldRes: CLIME[t][1] } }),
  coat: t => ({ flat: { hp: GROW.hp[t], def: GROW.def[t] } }),
  boot: t => ({ stats: { move: grow([0.01, 0.05], t), stamina: grow([0.02, 0.045], t) } }),   // 全身移速只此一处，不过百分之六
  cuff: t => ({ stats: { crit: grow([0.005, 0.02], t), harvest: grow([0.02, 0.06], t) } }),
};

// ───────── 材料 ─────────
/** 兵器：锭（数）、柄料（数）、固定配料。第 0 代没有锭 */
const ARM: { bar?: string; n: number; haft: string; h: number; rest: string; string?: string; gem?: string; at: 'hand' | StationKind; time: number; tech?: string }[] = [
  { n: 0, haft: 'wood', h: 5, rest: 'fiber 3', at: 'hand', time: 2 },
  { bar: 'copperbar', n: 3, haft: 'wood', h: 4, rest: 'rope 1', string: 'rope 1', gem: 'crystal 1', at: 'workbench', time: 10 },
  { bar: 'ironbar', n: 4, haft: 'plank', h: 2, rest: 'leather 1', string: 'silk 1', gem: 'crystal 1', at: 'forge', time: 16 },
  { bar: 'emberbar', n: 4, haft: 'plank', h: 4, rest: 'leather 1 obsidian 2', string: 'silk 2', gem: 'crystal 2', at: 'forge', time: 20 },
  { bar: 'frostbar', n: 4, haft: 'frostpine', h: 3, rest: 'iceheart 1', string: 'silk 2', gem: 'crystal 2', at: 'forge', time: 26, tech: 'tech_frostforge' },
  { bar: 'skybar', n: 4, haft: 'frostpine', h: 3, rest: 'windstone 4 thunderjade 1', string: 'cloudsilk 1', gem: 'stardust 1', at: 'forge', time: 30 },
  { bar: 'netherbar', n: 4, haft: 'netherwood', h: 3, rest: 'soulshard 2', string: 'cloudsilk 1', gem: 'stardust 2', at: 'forge', time: 36 },
  { bar: 'mithrilbar', n: 4, haft: 'netherwood', h: 3, rest: 'gearpart 4 oil 1', string: 'cloudsilk 2', gem: 'circuit 1', at: 'forge', time: 42 },
  { bar: 'chaosbar', n: 2, haft: 'netherwood', h: 4, rest: 'dragonvein 1 stardust 3', string: 'cloudsilk 2', gem: 'chaosstone 1', at: 'forge', time: 50 },
];
/** 种类之间的差别：重兵器多一锭，长柄与弓杖省一锭、多用些柄料 */
const SHAPE: Partial<Record<WeaponType, [bar: number, haft: number, extra?: 'string' | 'gem']>> = { greatsword: [1, 0], hammer: [1, 1], cannon: [1, 1], spear: [-1, 3], scythe: [0, 1], bow: [-1, 2, 'string'], lute: [-1, 2, 'string'], staff: [-1, 1, 'gem'] };
function armCost(type: WeaponType, t: number): string {
  const a = ARM[t], [db, dh, ex] = SHAPE[type] ?? [0, 0], l = a.bar ? [`${a.bar} ${a.n + db}`, `${a.haft} ${a.h + dh}`] : [`${a.haft} ${a.h + db + dh}`], m = new Map<string, number>();
  const all = [...l, a.rest, ...(ex && a[ex] ? [a[ex]!] : [])].join(' ').split(' '); for (let i = 0; i < all.length; i += 2) m.set(all[i], (m.get(all[i]) ?? 0) + +all[i + 1]); return [...m].map(([id, n]) => `${id} ${n}`).join(' ');
}
/** 衣装的材料。第 0 代徒手，第 1 代工作台，之后帽衣鞋上织机、护腕上锻造台 */
const CLOTH: Record<Garb, string[]> = {
  hat: ['fiber 8', 'hide 2 fiber 6 copperbar 1', 'cloth 2 leather 1 ironbar 1', 'cloth 4 emberbar 1', 'wool 4 frostbar 1', 'cloudsilk 2 feather 6 skybar 1', 'silk 4 soulshard 2 netherbar 1', 'cloudsilk 2 lens 1 mithrilbar 1', 'cloudsilk 3 stardust 3 chaosbar 1'],
  coat: ['fiber 12', 'hide 4 rope 2 copperbar 2', 'cloth 4 leather 2 ironbar 2', 'cloth 5 scale 4 emberbar 2', 'wool 6 silk 3 frostbar 2', 'cloudsilk 4 silk 2 skybar 2', 'silk 6 soulshard 3 netherbar 2', 'cloudsilk 4 circuit 1 mithrilbar 2', 'cloudsilk 6 dragonvein 1 chaosbar 1'],
  boot: ['fiber 6 rope 1', 'hide 3 rope 1 copperbar 1', 'leather 3 ironbar 1', 'leather 3 obsidian 2 emberbar 1', 'wool 3 leather 2 frostbar 1', 'cloudsilk 2 windstone 4 skybar 1', 'leather 4 soulshard 2 netherbar 1', 'leather 4 gearpart 3 mithrilbar 1', 'cloudsilk 3 stardust 3 chaosbar 1'],
  cuff: ['fiber 4 wood 2', 'hide 1 copperbar 2', 'leather 1 ironbar 2', 'leather 1 scale 2 emberbar 2', 'leather 1 silk 1 frostbar 2', 'cloudsilk 1 skybar 2', 'leather 2 soulshard 1 netherbar 2', 'gearpart 2 circuit 1 mithrilbar 1', 'dragonvein 1 stardust 2 chaosbar 1'],
};
const CLOTH_TIME = [2, 6, 10, 12, 16, 18, 22, 26, 32];
const stationOf = (g: Garb, t: number): 'hand' | StationKind => t === 0 ? 'hand' : t === 1 ? 'workbench' : g === 'cuff' ? 'forge' : 'loom';
/** 配方表用的行：[工坊, [产出, 材料, 秒, 科技?]] */
export const WEAR_ROWS: ['hand' | StationKind, [out: string, ins: string, time: number, tech?: string]][] = TIERS.flatMap((_, t) => [
  ...FORGEABLE.map((k): (typeof WEAR_ROWS)[number] => [ARM[t].at, [`arm_${k}_${t}`, armCost(k, t), ARM[t].time, ARM[t].tech]]),
  ...GARBS.map((g): (typeof WEAR_ROWS)[number] => [stationOf(g, t), [`${g}_${t}`, CLOTH[g][t], CLOTH_TIME[t]]]),
]);

/** 生成全部装备物品。售价取材料价的一半，免得打造、捡来转手牟利 */
export function wearItems(price: (id: string) => number): ItemDef[] {
  const worth = (s: string) => { const t = s.split(' '); let v = 0; for (let i = 0; i < t.length; i += 2) v += price(t[i]) * +t[i + 1]; return Math.max(1, Math.round(v / 2)); };
  const make = (id: string, name: string, desc: string, t: number, shape: IconShape, cost: string, slot: WearSlot, o: Omit<NonNullable<ItemDef['wear']>, 'slot' | 'tier' | 'lv'>): ItemDef => { const T = TIERS[t]; return { id, name, desc, cat: 'wear', rarity: T.rarity, stack: 1, value: worth(cost), icon: { shape, c1: T.c1, c2: T.c2 }, wear: { slot, tier: t, lv: T.lv, ...o } }; };
  return TIERS.flatMap((T, t) => [
    ...WEAPON_TYPES.map(k => { const m = TEMPER[k]; return make(`arm_${k}_${t}`, T.pre + m.noun, `${T.how}。${m.how}。`, t, `arm_${k}`, armCost(k, t), 'hand', { flat: { atk: r1(GROW.atk[t] * m.k) }, stats: { [m.stat]: grow(m.v, t) }, weapon: k }); }),
    ...GARBS.map(g => make(`${g}_${t}`, NAMES[g][t][0], NAMES[g][t][1], t, g, CLOTH[g][t], GARB_SLOT[g], TRAIT[g](t))),
  ]);
}
