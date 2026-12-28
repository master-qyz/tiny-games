// 五招手艺：玩熟自动会，不占口袋、不加按键。move 记哪种次数（run.moves / save.skill.n）；门槛和手感的数字在 tune/kit.js 的 SKILL
import { L } from '../i18n.js';
/** name 名字；tip 学会那晚开场说的那一行（{action} {throw} 由 keyed 换成当前设备的按键） */
export const SKILLS = {
  slide: { move:'scoop', name:L('滑铲','Power Slide'),   tip:L('跑着按 {action}，一把搂十捆','Press {action} at a run: ten in one scoop') },
  brick: { move:'stack', name:L('飞砖','Brick Toss'),    tip:L('按住 {throw}，抽塔顶一根砸他','Hold {throw}: one bar, one bump') },
  bank:  { move:'hoop',  name:L('打板','Off the Wall'),  tip:L('先撞墙再进车，投篮奖翻倍','Off the wall and in: double bonus') },
  spree: { move:'box',   name:L('连开','Hot Streak'),    tip:L('连开两格没滑手，第三格白送','Two clean in a row, third one\'s free') },
  ride:  { move:'push',  name:L('站上去','Joyride'),     tip:L('推快了按 {throw}，跳上去','Going fast? Press {throw}, hop on') },
};
export const SKILL_IDS = Object.keys(SKILLS);
