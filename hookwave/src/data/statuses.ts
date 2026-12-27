// 状态规则写死在这里，搏鱼模拟读取，流派与采样作者照此写描述。stats.status 只放大效果，不放大层数。
import type { StatusId, StatMods } from '../sim/fight/api';
import { t } from '../i18n';
export interface StatusRule { id: StatusId; name: string; ch: string; color: string; max: number; dur: number; desc: string; k: Record<string, number> }
const R = (id: StatusId, name: string, ch: string, color: string, max: number, dur: number, desc: string, k: Record<string, number>): StatusRule => ({ id, name, ch, color, max, dur, desc, k });
export const STATUS: Record<StatusId, StatusRule> = {
  chill: R('chill', t('Chill|~status'), 'CH', '#5fd4ff', 10, 8, 'Swims 4% slower per stack. At 10 stacks it turns to Frozen.', { slow: 0.04 }),
  freeze: R('freeze', t('Frozen|~status'), 'FR', '#d6f6ff', 1, 2.5, 'No moves, +60% damage taken. BREAK it now to shatter the ice. Refreezing soon needs more Chill.', { vuln: 0.6, shatterPosture: 20, shatterDmg: 2, dimin: 0.6, recover: 20 }),
  charge: R('charge', t('Charge|~status'), 'EL', '#d4ff3a', 20, 12, 'Answer a move and it goes off: 0.25 damage and 1 Guard per stack. A GOOD sets off only half.', { dmg: 0.25, posture: 1 }),
  bleed: R('bleed', t('Rattled|~status'), 'RA', '#ff7fce', 10, 10, 'Notes shake loose: 0.04 damage per second per stack. Double while your line is in the Red.', { dps: 0.04, redMul: 2 }),
  snare: R('snare', t('Tangled|~status'), 'TA', '#2fd980', 3, 6, 'Pulls 12% weaker per stack.', { pull: 0.12 }),
  drunk: R('drunk', t('Dizzy|~status'), 'DZ', '#ffb23a', 5, 8, 'Stars around its head. Your timing windows are 6% wider per stack.', { window: 0.06 }),
  fear: R('fear', t('Stage Fright|~status'), 'SF', '#b79bff', 3, 8, 'Takes 10% more Guard damage per stack, but tries to run more often.', { posture: 0.1, flee: 2 }),
  mark: R('mark', t('Marked|~status'), 'MK', '#ffe14a', 5, 12, 'Your next skill or Strike uses it all up for +20% damage per stack.', { amp: 0.2 }),
  burn: R('burn', t('Heated|~status'), 'HT', '#ff7a2f', 10, 8, '0.06 damage per second per stack. Loses 1 stack a second. Diving below 15 m cools it off.', { dps: 0.06, decay: 1, douse: 15 }),
  weak: R('weak', t('Winded|~status'), 'WD', '#9fb4d6', 5, 8, 'Once your line is past 80%, its sudden yanks hit 6% softer per stack.', { jolt: 0.06 }),
};
/** 跨派反应：Chill 遇 Heated 互消；Frozen 时引爆 Charge；Rattled 遇 Stage Fright */
export const REACT = { chillBurn: 0.3, frozenCharge: 1.5, bleedFear: 1.5 };
/** 9~10 级鱼身上：控制时长减半，效果 ×0.6 */
export const GREAT_RESIST = { dur: 0.5, eff: 0.6 };
/** 玩家身上的负面（buff 且 bad=true），拆中任意招即清；c.unbuff(id) 也可解除 */
export interface AilRule { id: string; name: string; ch: string; dur: number; desc: string; mods?: StatMods; k?: Record<string, number> }
export const AILMENTS: Record<string, AilRule> = {
  heat: { id: 'heat', name: 'Hot Line', ch: 'HL', dur: 4, desc: 'Your Line loses 3 every second.', k: { hps: 3 } },
  burrowed: { id: 'burrowed', name: 'Holed Up', ch: 'HU', dur: 30, desc: 'Reeling does nothing. Keep the line tight and Strike 3 times to pull it out.', k: { strikes: 3 } },
  snarl: { id: 'snarl', name: 'Line Twist', ch: 'LT', dur: 6, desc: 'You reel 40% slower.', mods: { reel: { mul: 0.6 } } },
  ice: { id: 'ice', name: 'Iced Line', ch: 'IC', dur: 8, desc: 'Your line is 15% weaker.', mods: { strength: { mul: 0.85 } } },
  numb: { id: 'numb', name: 'Numb Hands', ch: 'NH', dur: 0.8, desc: "Your hands won't listen for a moment." },
  weed: { id: 'weed', name: 'Weedy', ch: 'WE', dur: 6, desc: 'You reel 20% slower and the line runs a little tighter.', mods: { reel: { mul: 0.8 } }, k: { tension: 0.1 } },
};
