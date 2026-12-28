// 手艺共用的几个动作（没有默认导出，不算插件）。今晚开场说“学会了”：次数够不够、轮没轮到，是 game/skills.js 和计划说了算；
// 装上来的手艺里，正好是今晚要教的那一招就在能动的那一刻说一遍，存档等结算时写。
import { L } from '../../../i18n.js';
import { keyedText } from '../../../core/keys.js';
import { SKILLS } from '../../../data/skills.js';

/** 今晚教的是不是这一招 */
export const today = (S, id) => S.run.plan.treat === 'skill.' + id && !S.state.d.skill.has.includes(id);
/** 开场那一下：横幅 + 头上一圈星。返回真 = 说过了 */
export function lesson(S, id) {
  if (!today(S, id)) return false; const D = SKILLS[id], P = S.player;
  S.ui.banner(L(`学会了：${D.name}`, `New move: ${D.name}`), keyedText(D.tip), 'gold', 3200); S.audio.play('skillnew'); S.fx.emit('star', P.pos, 18, { speed: 3, up: 4 }); P.act('cheer', 0.5);
  S.bus.emit('skill:new', { id }); return true;
}
