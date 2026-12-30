import { FORMS } from '../../shared/data/forms';
import type { FollowRules } from './follow';

// 额外直伤倍率，遁和攻击甲只补漏，持续甲另按余力反震。
// 普通形态接招机会少，成功衔接时补足本次普攻。
export const LINK_POWER = 1.32;
export const LINK_FLOW = .085;
export const FOLLOW: FollowRules = {
  forms: FORMS,
  wing:   { attack: 0.8, jump: 0.3, dodge: 0.35 },
  armor:  { attack: 0.9, jump: 1.1, dodge: 0.8 },
  weapon: { attack: 2.75, jump: 2.65, dodge: 2.15 },
  relic:  { attack: 2.65, jump: 2.5, dodge: 2.35 },
};
