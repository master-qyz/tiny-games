// 各港货架。装备与饵的本体在 data/gear、data/baits（构筑模块），这里只管「哪儿、什么时候、什么价」。
import type { MatId, RegionId } from '../core/types';
import type { StatMods } from '../sim/fight/api';
export interface ShopDef { region: RegionId; keeper: string; name: string; hello: string[]; /** 装备阶范围 */ gear: [number, number]; /** 木铁丝的单价倍率 */ mat: number }
export const SHOPS: Record<RegionId, ShopDef> = {
  qingluo: { region: 'qingluo', keeper: 'pangju', name: '胖橘鱼市', hello: ['先称鱼，再说话。', '今天的秤准。昨天的也准，只是朝着我准。', '你上次赊的那条鱼干，我记着呢。'], gear: [1, 3], mat: 1 },
  qianyu: { region: 'qianyu', keeper: 'zhujie', name: '竹筏杂货', hello: ['雾大，东西摸着挑。', '竹子的都结实，铁的也有，贵。', '找零给你两颗笋，行不行？'], gear: [2, 4], mat: 1.6 },
  chijiao: { region: 'chijiao', keeper: 'meiqiu', name: '铁炉镇铺子', hello: ['铁器便宜，水贵。', '别靠着那面墙，那是炉子。', '烫手的货，字面意思。'], gear: [4, 5], mat: 2.2 },
  chenzhou: { region: 'chenzhou', keeper: 'tiemao', name: '帆墓旧货', hello: ['都是船上捞的，船主没有意见。', '这个罗盘只会指向上一任主人。便宜。', '雾散之前不退不换。雾没散过。'], gear: [5, 6], mat: 3 },
  leize: { region: 'leize', keeper: 'zhamao', name: '避雷崖补给', hello: ['大声点！刚打完雷！', '绳子要粗的，话要短的。', '买两件送一顿热汤，不喝也得喝。'], gear: [6, 7], mat: 4.2 },
  liuli: { region: 'liuli', keeper: 'yeming', name: '琉璃渡夜市', hello: ['慢慢看，天不会亮的。', '灯是借星星的，货是真的。', '这块石头会发光，也只会发光。'], gear: [7, 8], mat: 5.6 },
  shuangmen: { region: 'shuangmen', keeper: 'xuetuan', name: '暖屋柜台', hello: ['先把门关上，再把手拿出来。', '酒不卖，暖手用的那种卖。', '你眉毛上有冰，要不要顺便敲一下？'], gear: [8, 9], mat: 7.5 },
  beiming: { region: 'beiming', keeper: 'pangju', name: '胖橘鱼市（北）', hello: ['岛搬到哪儿，铺子就开到哪儿。', '这里没有别的客人，所以价钱好商量。骗你的。', '水太黑了，我不喜欢看见两个月亮。'], gear: [9, 10], mat: 9 },
  tianhai: { region: 'tianhai', keeper: 'pangju', name: '胖橘鱼市（天）', hello: ['云不好扫。', '我现在是全天下位置最高的猫。', '东西往下掉会掉很久，拿稳。'], gear: [10, 10], mat: 9 },
};
/** 木铁丝的底价与每日货量 */
export const MAT_STOCK: { id: MatId; coin: number; n: number }[] = [{ id: 'wood', coin: 14, n: 20 }, { id: 'iron', coin: 26, n: 14 }, { id: 'silk', coin: 48, n: 10 }];
/** 精魄订货：价 = 该海域一条同级鱼价的若干倍 */
export const CORE_FISH = 2.2;
export interface PaintDef { id: string; name: string; desc: string; coin?: number; pearl?: number; token?: number; from?: string; hull: number; trim: number; sail: number }
/** 涂装：颜色为 sRGB 十六进制，船模块自取 */
export const PAINTS: PaintDef[] = [
  { id: 'plain', name: '原木', desc: '木头本来的样子，雨后有香味。', coin: 0, hull: 0x7a5a3a, trim: 0x4a3626, sail: 0xe8dcc0 },
  { id: 'haiqing', name: '海青', desc: '停在水里像少了一条船。', coin: 400, hull: 0x24505c, trim: 0x9fc4bf, sail: 0xe6ece4 },
  { id: 'zhusha', name: '朱砂', desc: '喜庆。鱼看见了也替你高兴。', coin: 1200, hull: 0x8c2f22, trim: 0xe0b36a, sail: 0xf2e6cf },
  { id: 'mo', name: '墨船', desc: '夜里出门记得挂灯，不然会撞见自己。', coin: 3600, hull: 0x1c1d20, trim: 0x8a8f94, sail: 0xc9c6bd },
  { id: 'zhuqing', name: '竹青', desc: '千屿的渔婆说，这个颜色会长高。', coin: 6000, hull: 0x5b7a3e, trim: 0xd8d9a0, sail: 0xf0efda },
  { id: 'ouhe', name: '藕荷', desc: '鲁大脚坚持说这不是粉色。', coin: 14000, hull: 0xb58a96, trim: 0xf0dfe0, sail: 0xf8f1ee },
  { id: 'jinlin', name: '金鳞', desc: '太阳底下没人能直视你。这就是目的。', pearl: 8, hull: 0xb8862f, trim: 0xf4d98a, sail: 0xf9efcf },
  { id: 'yese', name: '夜光', desc: '琉璃渡的漆，天越黑它越得意。', pearl: 12, hull: 0x12324a, trim: 0x46e0e6, sail: 0x9fd8e0 },
  { id: 'shuangbai', name: '霜白', desc: '在冰山旁边停船，要靠喊的才找得到。', pearl: 10, hull: 0xdfe8ec, trim: 0x7fa6b8, sail: 0xffffff },
  { id: 'tianya', name: '天涯', desc: '去过天涯的船，漆是自己变色的。', token: 30, from: '天涯远航', hull: 0x3a3357, trim: 0xd98f5c, sail: 0xe9d7e6 },
];
/** 特别之物：不进装备栏，买了就生效 */
export interface SpecialDef { id: string; name: string; desc: string; lv: number; region?: RegionId; coin?: number; pearl?: number; token?: number; /** 只卖一次 */ once?: boolean; give?: { mats?: Partial<Record<MatId, number>>; bait?: Record<string, number>; flag?: string; coinPerLv?: number }; mods?: StatMods }
export const SPECIALS: SpecialDef[] = [
  { id: 'sp:gourd', name: '外婆的水葫芦', desc: '晃一晃还有声音。弦韧上限 +4，一直有效。', lv: 3, region: 'qingluo', coin: 480, once: true, mods: { lineHp: { add: 4 } } },
  { id: 'sp:hat', name: '不漏的斗笠', desc: '据说戴过它的人都没被雷劈过。寒江没有反驳。三抗各 +6%。', lv: 9, region: 'qianyu', coin: 3200, once: true, mods: { resShock: { add: 0.06 }, resHeat: { add: 0.06 }, resCold: { add: 0.06 } } },
  { id: 'sp:glove', name: '火浣布手套', desc: '脏了扔进火里就干净。满弦时弦受的消耗少 8%。', lv: 16, region: 'chijiao', coin: 9800, once: true, mods: { redCost: { mul: 0.92 } } },
  { id: 'sp:bell', name: '沉船铜铃', desc: '一有鱼靠近，它就假装自己响过。咬钩快 10%。', lv: 24, region: 'chenzhou', coin: 22000, once: true, mods: { bite: { mul: 1.1 } } },
  { id: 'sp:nail', name: '雷击木钉', desc: '钉在竿尾，手不麻，心麻。技能冷却快 5%。', lv: 32, region: 'leize', pearl: 5, once: true, mods: { cdr: { mul: 1.05 } } },
  { id: 'sp:prism', name: '七面琉璃', desc: '从任何一面看，鱼都比刚才大一点。巨物率加两成。', lv: 40, region: 'liuli', pearl: 6, once: true, mods: { big: { mul: 1.2 } } },
  { id: 'sp:ember', name: '不灭炭', desc: '在霜门，这就是钱。劲多得 6%。', lv: 48, region: 'shuangmen', pearl: 7, once: true, mods: { jinGain: { mul: 1.06 } } },
  { id: 'sp:mirror', name: '无水之镜', desc: '照不见你，照得见鱼。金鳞率加三成。', lv: 54, region: 'beiming', pearl: 9, once: true, mods: { gold: { mul: 1.3 } } },
  { id: 'sp:pearlbox', name: '材料匣', desc: '打开之前谁也不知道里面是什么。打开之后也不太知道。', lv: 14, pearl: 1, give: { mats: { wood: 8, iron: 8, silk: 6 } } },
  { id: 'sp:bait', name: '蒙眼饵包', desc: '什么都有一点，像剩菜，但鱼不讲究。', lv: 10, pearl: 1, give: { bait: { '*': 18 } } },
  { id: 'sp:drum', name: '天涯鼓皮', desc: '敲一下，远处有人应一下。架势伤 5%。', lv: 14, token: 25, once: true, mods: { posture: { mul: 1.05 } } },
  { id: 'sp:knot', name: '天涯结', desc: '解不开，所以不会散。弦强 5%。', lv: 14, token: 45, once: true, mods: { strength: { mul: 1.05 } } },
  { id: 'sp:letter', name: '没有地址的信', desc: '每个读过的人都觉得是写给自己的。经验多 6%。', lv: 14, token: 70, once: true, mods: { xp: { mul: 1.06 } } },
];
export const SPECIAL_MAP: Map<string, SpecialDef> = new Map(SPECIALS.map((s) => [s.id, s]));
export const PAINT_MAP: Map<string, PaintDef> = new Map(PAINTS.map((p) => [p.id, p]));
