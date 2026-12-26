// 状态规则写死在这里，搏鱼模拟读取，流派与鱼魄作者照此写描述。stats.status 只放大效果，不放大层数。
import type { StatusId, StatMods } from '../sim/fight/api';
export interface StatusRule { id: StatusId; name: string; ch: string; color: string; max: number; dur: number; desc: string; k: Record<string, number> }
const R = (id: StatusId, name: string, ch: string, color: string, max: number, dur: number, desc: string, k: Record<string, number>): StatusRule => ({ id, name, ch, color, max, dur, desc, k });
export const STATUS: Record<StatusId, StatusRule> = {
  chill: R('chill', '寒', '寒', '#8fd3ff', 10, 8, '每层游速 -4%，满 10 层清空并冻住', { slow: 0.04 }),
  freeze: R('freeze', '冻', '冻', '#d6f2ff', 1, 2.5, '不出招，弦只要不松就照正区磨，受伤 +60%；冻中破势会碎冰（架势 20、伤 2）。每冻一次，之后寒的获得量 ×0.6，20 秒恢复一档', { vuln: 0.6, shatterPosture: 20, shatterDmg: 2, dimin: 0.6, recover: 20 }),
  charge: R('charge', '电荷', '电', '#b79cff', 20, 12, '拆招时自动引爆，每层伤 0.25、架势 1；化解只引爆一半', { dmg: 0.25, posture: 1 }),
  bleed: R('bleed', '流血', '血', '#e0564a', 10, 10, '每层每秒伤 0.04，满弦时翻倍', { dps: 0.04, redMul: 2 }),
  snare: R('snare', '缚', '缚', '#8bbf6a', 3, 6, '每层拉力 -12%', { pull: 0.12 }),
  drunk: R('drunk', '醉', '醉', '#e6a7d8', 5, 8, '每层判定窗口 +6%', { window: 0.06 }),
  fear: R('fear', '惧', '惧', '#8a86a8', 3, 8, '每层受架势伤 +10%，但更爱逃窜', { posture: 0.1, flee: 2 }),
  mark: R('mark', '标记', '标', '#ffd166', 5, 12, '下一次技能或顿竿耗尽，每层 +20% 伤', { amp: 0.2 }),
  burn: R('burn', '灼', '灼', '#ff8a4c', 10, 8, '每层每秒伤 0.06，每秒掉 1 层，潜过 15 米即熄', { dps: 0.06, decay: 1, douse: 15 }),
  weak: R('weak', '虚', '虚', '#b8b0a0', 5, 8, '弦绷过八成之后，再往上冲的那一截每层减 6%', { jolt: 0.06 }),
};
/** 跨派反应：寒遇灼互消；冻时引爆电荷；血遇惧 */
export const REACT = { chillBurn: 0.3, frozenCharge: 1.5, bleedFear: 1.5 };
/** 9~10 级鱼身上：控制时长减半，效果 ×0.6 */
export const GREAT_RESIST = { dur: 0.5, eff: 0.6 };
/** 玩家身上的负面（buff 且 bad=true），拆中任意招即清；c.unbuff(id) 也可解除 */
export interface AilRule { id: string; name: string; ch: string; dur: number; desc: string; mods?: StatMods; k?: Record<string, number> }
export const AILMENTS: Record<string, AilRule> = {
  heat: { id: 'heat', name: '烫弦', ch: '烫', dur: 4, desc: '弦韧每秒 -3', k: { hps: 3 } },
  burrowed: { id: 'burrowed', name: '进洞', ch: '洞', dur: 30, desc: '收线无效，绷紧弦顿三次才拽得出来', k: { strikes: 3 } },
  snarl: { id: 'snarl', name: '绞线', ch: '绞', dur: 6, desc: '收线慢四成', mods: { reel: { mul: 0.6 } } },
  ice: { id: 'ice', name: '结冰', ch: '冰', dur: 8, desc: '弦强 -15%', mods: { strength: { mul: 0.85 } } },
  numb: { id: 'numb', name: '麻手', ch: '麻', dur: 0.8, desc: '短暂不能动作' },
  weed: { id: 'weed', name: '挂草', ch: '草', dur: 6, desc: '收线慢两成，弦上多一分力', mods: { reel: { mul: 0.8 } }, k: { tension: 0.1 } },
};
