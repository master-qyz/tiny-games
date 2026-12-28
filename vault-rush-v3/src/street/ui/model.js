// 街上七个页面读的“账本”：每样东西几级、下一级给什么、多少钱、买不买得起；等级、技能点、建议、目标。只读存档，不画。
// 数字和说法全部来自 game/*（eco.next、level、advise、goal），页面一个字都不自己拼。
import { L, plural } from '../../i18n.js';
import { GEAR_IDS, ON_VAN } from '../../data/gear.js';
import { PLAZA_BUY, SHOP_IDS } from '../../data/street.js';
import { TALENT_IDS } from '../../data/talents.js';
import { ready } from '../../data/ready.js';
import { canBuy, next } from '../../game/eco.js';
import { bar, points } from '../../game/level.js';
import { advise } from '../../game/advise.js';
import { goal, pageOf as where } from '../../game/goal.js';

export { advise, canBuy, goal, next };
/** 顶上那条“下一步”现在写什么：平时就是主目标；升级得了技能点，先提醒去用掉（不花钱，一下就好），用完自己回到主目标 */
export function todo(d) {
  const g = goal(d), p = points(d); if (!p || g.id === 'first' || g.id === 'gear') return g; const a = advise(d, 'tal')[0]; if (!a?.ok) return g;
  return { id: 'skill', text: L(`升级了，有 ${p} 点技能点可以用`, `You leveled up. ${plural(p, 'skill point')} to spend`), have: 0, need: 1, unit: 'n', go: { page: 'skill', key: a.key }, reward: a.gain, extra: true };
}
export const VAN = ON_VAN, CAT = GEAR_IDS.filter((id) => !ON_VAN.includes(id));
/** 等级：{ lv, xp 这一级攒了多少, need 这一级要多少, k 0~1, points 没用的技能点 } */
export function level(d) { const b = bar(d.xp || 0); return { lv: b.lv, xp: b.have, need: b.need, k: b.k, max: b.max, points: points(d) }; }

/** 'gear:cargo' 在哪一页、哪一行 */
export const pageOf = (key) => ({ page: where(key), item: String(key || '').split(':').at(-1) });
/** 摆得出来的店和摆设：没做好的不返回 */
export const shops = () => SHOP_IDS.filter((id) => ready('shop', id)), plazas = () => PLAZA_BUY.filter((id) => ready('plaza', id));

/** 每一页现在有几样买得起（红点上的数字） */
export function dots(d) { const n = (kind, ids) => ids.reduce((a, id) => a + (canBuy(d, `${kind}:${id}`).ok ? 1 : 0), 0); return { gear: n('gear', CAT), van: n('gear', VAN), skill: n('tal', TALENT_IDS) ? points(d) : 0, street: n('shop', SHOP_IDS) + n('plaza', PLAZA_BUY) }; }
/** 为什么买不了，说成一句话；钱不够的不在这儿说（票根上自己写还差多少） */
export const whyNot = (r) => ({ queue: L('工匠忙着', 'Crews are busy'), here: L('正在盖', 'Under construction'), max: L('修满了', 'Complete'), point: L('升级就有技能点', 'Level up for points') })[r?.why] || '';
/** 还差的钱大约要再干几单 */
export const runsText = (n) => (n > 99 ? L('还差很多单', 'Many jobs to go') : L(`再干约 ${n} 单`, `About ${plural(n, 'more job')}`));
