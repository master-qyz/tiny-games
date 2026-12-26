// 跨模块共用的 id 与基础参数，任何人不得另编。
import type { MatId, RegionId, Clan } from '../core/types';
export const SHIP_IDS = ['sanban', 'wupeng', 'fuchuan', 'polang', 'louchuan', 'buxizhou'] as const;
export type ShipId = (typeof SHIP_IDS)[number];
export interface ShipDef { id: ShipId; name: string; joke: string; len: number; beam: number; /** 甲板钓位相对船原点 */ stand: [number, number, number]; speed: number; accel: number; turn: number; draft: number; tow: number; hold: number; live: number; price: number; gearReq: number; desc: string }
export const SHIPS: Record<ShipId, ShipDef> = {
  sanban: { id: 'sanban', name: '舢板', joke: '「旺财号」', len: 5, beam: 1.5, stand: [0, 0.35, -0.8], speed: 7, accel: 1.6, turn: 0.75, draft: 0.4, tow: 0.6, hold: 10, live: 1, price: 0, gearReq: 1, desc: '一块木头，两支桨，三代人。' },
  wupeng: { id: 'wupeng', name: '乌篷', joke: '「不沉二号」', len: 8, beam: 2.2, stand: [0, 0.55, -2.4], speed: 9, accel: 1.7, turn: 0.62, draft: 0.6, tow: 0.8, hold: 18, live: 2, price: 1800, gearReq: 2, desc: '篷是新的，名字里的「二号」是有原因的。' },
  fuchuan: { id: 'fuchuan', name: '福船', joke: '「大富大贵大脚」', len: 15, beam: 4.6, stand: [0, 1.5, -5.2], speed: 11, accel: 1.5, turn: 0.5, draft: 1.2, tow: 1, hold: 32, live: 2, price: 9000, gearReq: 3.5, desc: '船尾画着鹢鸟，据说能吓退水怪。水怪没说什么。' },
  polang: { id: 'polang', name: '破浪', joke: '「风吹屁股凉」', len: 13, beam: 3, stand: [0, 1.1, -4.6], speed: 16, accel: 2.4, turn: 0.6, draft: 0.9, tow: 1.25, hold: 28, live: 2, price: 36000, gearReq: 5, desc: '瘦长快船，专治雷泽的浪。' },
  louchuan: { id: 'louchuan', name: '楼船', joke: '「鲁班看了都说好」', len: 26, beam: 7.5, stand: [0, 2.6, -9.5], speed: 12.5, accel: 1.2, turn: 0.38, draft: 1.8, tow: 1.8, hold: 60, live: 3, price: 140000, gearReq: 7, desc: '三层楼，能抗冰，能摆酒，能把七阶的大鱼绑在两舷。' },
  buxizhou: { id: 'buxizhou', name: '不系舟', joke: '（鲁大脚想了很久，没舍得起名）', len: 9, beam: 2, stand: [0, 0.6, -2.8], speed: 18, accel: 2.8, turn: 0.7, draft: 0.4, tow: 2, hold: 50, live: 3, price: 0, gearReq: 9, desc: '巧者劳而智者忧，无能者无所求，泛若不系之舟。' },
};
/** 起获一条鱼掉的材料：scale:<族类> × ceil(tier/2)；25% 得 core:<海域>；9 级以上首次得 relic:<id> */
export const matName = (m: MatId, regionName: (r: RegionId) => string, clanName: (c: Clan) => string, spName: (s: string) => string): string => {
  const [k, v] = m.split(':'); if (k === 'scale') return clanName(v as Clan) + '鳞'; if (k === 'core') return regionName(v as RegionId) + '精魄'; if (k === 'relic') return spName(v!) + '信物';
  return ({ wood: '木料', iron: '铁料', silk: '丝', pearl: '珍珠' } as Record<string, string>)[k!] ?? k!;
};
export const FX_ELEM = ['thunder', 'ice', 'water', 'fire', 'wind', 'blood', 'ink', 'gold', 'spirit', 'sound', 'iron', 'wood'] as const;
export const FX_FORM = ['burst', 'ring', 'beam', 'rain', 'field', 'shield', 'trail', 'mark', 'shatter', 'chain'] as const;
export const SCHOOL_ELEM = { bengshan: 'iron', liushui: 'water', jinglei: 'thunder', shuangtian: 'ice', bailin: 'spirit', chengfeng: 'wind', tiangong: 'gold', zhiyin: 'sound' } as const;
export const PROP_KINDS = ['buoy', 'net', 'cannon', 'mine', 'sonar', 'autoreel', 'icefield', 'ice', 'totem', 'spirit', 'anchor', 'lantern'] as const;
/** 谱点总量：2~60 级每级 1 点，每条海主 1 点 */
export const pointsAt = (level: number, lords: number) => Math.max(0, level - 1) + lords;
