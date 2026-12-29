/** 骑乘：哪只灵兽怎么走、多快、化多大。模拟层校验、客户端预测、画面与界面都从这里取（docs/MORPH.md 第 4 节） */
import type { BodyPlan, SkillKey, StatusId } from './types';
import type { Cmd } from './protocol';
import { getItem, getSpecies } from './data';
import { SLOT_LV } from './data/elements';

/** 奔、跃、浮、飞、游、重 */
export type RideGait = 'run' | 'hop' | 'float' | 'fly' | 'swim' | 'heavy';
export const GAIT_NAME: Record<RideGait, string> = { run: '奔', hop: '跃', float: '浮', fly: '飞', swim: '游', heavy: '重' };
export interface RideDef {
  gait: RideGait; /** 相对玩家疾跑的倍率 */ speed: number; /** 水里的倍率（相对疾跑） */ water: number; /** 相对玩家起跳的倍率 */ jump: number;
  /** 离地高度，掠水不沉。实体的 y 已经含着它，画面不必再抬 */ hover: number; /** 起跳后能滑翔 */ glide: boolean;
  /** 画面：骑乘时把模型放大到多高（米），小灵兽化大、界主收小 */ height: number;
}
const G: Record<RideGait, Omit<RideDef, 'gait' | 'height'>> = {
  run: { speed: 1.6, water: 0.7, jump: 1.15, hover: 0, glide: false }, hop: { speed: 1.5, water: 0.65, jump: 1.4, hover: 0, glide: false },
  float: { speed: 1.45, water: 1.45, jump: 1.1, hover: 0.5, glide: true }, fly: { speed: 1.6, water: 1.6, jump: 1.25, hover: 0.5, glide: true },
  swim: { speed: 1.3, water: 2, jump: 1.05, hover: 0.35, glide: false }, heavy: { speed: 1.35, water: 0.8, jump: 1, hover: 0, glide: false },
};
const PLAN: Partial<Record<BodyPlan, RideGait>> = { bird: 'fly', bat: 'fly', moth: 'fly', dragon: 'fly', manta: 'fly', whale: 'fly', fish: 'swim', turtle: 'swim', octopus: 'swim', clam: 'swim', crab: 'heavy', golem: 'heavy', beetle: 'heavy', toad: 'hop', chest: 'hop', mushroom: 'hop', blob: 'hop', biped: 'run', mantis: 'run', serpent: 'run', quad: 'run', drone: 'float', ghost: 'float', pinwheel: 'float', swords: 'float' };
/** 体型看不出来的单独写 */
const OWN: Record<string, RideGait> = { mossbun: 'hop', cloudsheep: 'float', voltel: 'swim', windkoi: 'fly', skyqilin: 'fly', magmadon: 'heavy', pebblehog: 'heavy' };
const cache = new Map<string, RideDef>();
export function rideOf(sp: string): RideDef {
  let r = cache.get(sp); if (r) return r; const d = getSpecies(sp), gait = OWN[sp] ?? (d && PLAN[d.body.plan]) ?? 'run', size = d?.body.size ?? 1.5;
  r = { gait, ...G[gait], speed: G[gait].speed + ((d?.rarity ?? 1) - 1) * 0.04, height: Math.min(3, Math.max(1.7, size * 1.25)) }; cache.set(sp, r); return r;
}

/** 「比疾跑快 45%」：界面各处说坐骑快慢都用这一句 */
export const paceText = (mul: number) => `比疾跑${mul < 1 ? '慢' : '快'} ${Math.round(Math.abs(mul - 1) * 100)}%`;
/** 骑乘规矩的系数都在这里。mount=上马秒数 ban=摔下来后多久不能再骑 jolt=一下伤害超过体魄上限的几成会摔 grace=下来后移动校验再宽多久（在途的位置） glide=滑翔时保住几成速度 sink=滑翔每秒落几米 */
export const RIDE = { mount: 0.5, ban: 3, jolt: 0.08, grace: 0.6, glide: 0.9, sink: 2 };
/** 移速加成在坐骑上只算一半，减速照旧全算 */
export const rideMul = (mul: number) => mul > 1 ? 1 + (mul - 1) * 0.5 : mul;
/** 这些状态缠身就会摔下来，也骑不上去 */
export const UNSEAT: ReadonlySet<StatusId> = new Set<StatusId>(['stun', 'frozen', 'sleep', 'float', 'timestop', 'fear', 'charm', 'root']);
const HANDS = new Set<Cmd['c']>(['attack', 'cast', 'dodge', 'tool', 'interact', 'build', 'demolish', 'way', 'travel', 'reviveAlly', 'realm']);
/** 放不出来的原因（缺真气、灵力、体力）；空串=够。骑着时先看这一句：做不成的事不必先下来。cost=这一招的灵力或体力 */
export const shortOf = (key: SkillKey | 'dodge', have: number, cost: number): string => have >= cost ? '' : key === 'ult' ? `真气还没攒满（${Math.floor(have)}%），再打一会儿` : key === 'dodge' ? '体力不足' : '灵力不足';
/** 要腾出手脚的事：骑着按下去，先下来再做。吃食、刻印、研读可以坐在背上办。item=useItem 那一格的物品 */
export const dismounts = (c: Cmd, item?: string) => HANDS.has(c.c) || (c.c === 'useItem' && ['throw', 'plant', 'fert'].includes(getItem(item ?? '')?.use ?? ''));
/** 变身那套动作里腾不出手的事：一概不做。攻击与幻技另走排队，不在此列 */
export const holds = (c: Cmd) => c.c === 'ride' || c.c === 'useItem' || HANDS.has(c.c) && c.c !== 'attack' && c.c !== 'cast';
/** 眼下为什么骑不了；空串=可以。服务器照此放行，界面照此说明 */
export function rideWhy(o: { sp?: string; lv: number; realm?: boolean; ban?: number; held?: boolean; down?: boolean }): string {
  if (o.down) return '倒下了，骑不了'; if (o.realm) return '秘境里灵气紊乱，召不来坐骑'; if (!o.sp) return o.lv < SLOT_LV.core! ? `坐骑位 ${SLOT_LV.core} 级开启` : '还没有坐骑：在灵阵正中的「骑」位放一只灵兽'; if (o.held) return '身不由己，骑不上去';
  return o.ban && o.ban > 0 ? `刚摔下来，再等 ${Math.ceil(o.ban)} 秒` : '';
}
