// 街上七个页面读的“账本”：每样东西几级、下一级给什么、多少钱、买不买得起；等级、技能点、建议、目标。只读存档，不画。
// 数字和说法全部来自 game/*（eco.next、level、advise、goal），页面一个字都不自己拼。
import { L, plural } from '../../i18n.js';
import { GEAR_IDS, ON_VAN } from '../../data/gear.js';
import { PLAZA_BUY, SHOP_IDS } from '../../data/street.js';
import { TALENT_IDS } from '../../data/talents.js';
import { ready } from '../../data/ready.js';
import { canBuy, cheapSite, newest, next, par, price } from '../../game/eco.js';
import { bar, points } from '../../game/level.js';
import { advise } from '../../game/advise.js';
import { goal, pageOf as where } from '../../game/goal.js';

export { advise, canBuy, goal, next };
/** 一单大约赚多少：看最近三单；还没干过就按这一章的行情 */
export function income(d) { const last = (d.stat.pay || []).slice(-3).map((p) => p[3]).filter((v) => v > 0); return last.length ? last.reduce((a, b) => a + b, 0) / last.length : par(newest(d), 1, d.story.ch); }
/** 下一单按平常的几成算，才敢说“不耽误修店” */
const SURE = .8;
/** 主目标要攒钱时，现在能先花掉多少、下一单回来照样够。→ [能花多少, 是不是在给哪家店攒钱] */
function spare(d, g) {
  const key = g.go.page !== 'job' ? g.go.key : g.id === 'open' ? cheapSite(d) : null; if (!key) return [d.cash, false]; if (key.startsWith('gear:') || (g.go.page !== 'job' && canBuy(d, key).ok)) return [0, false];
  return [Math.min(d.cash, d.cash + income(d) * SURE - price(d, key)), true];
}
/**
 * 顶上那条“下一步”现在写什么。平时就是主目标，前面最多插两种顺手的事（extra）：有技能点先用掉；钱花了也不耽误主目标的，先升一级。
 * 一样一样来，都做完了自己回到主目标——每次回来都有东西可买，也知道什么时候该停手攒钱
 */
export function todo(d) {
  const g = goal(d), p = points(d); if (g.id === 'first' || g.id === 'gear') return g; const a = p ? advise(d, 'tal')[0] : null;
  if (a?.ok) return { id: 'skill', text: L(`升级了，有 ${p} 点技能点可以用`, `You leveled up. ${plural(p, 'skill point')} to spend`), have: 0, need: 1, unit: 'n', go: { page: 'skill', key: a.key }, reward: a.gain, extra: true };
  const [most, save] = spare(d, g), q = advise(d, 'gear').find((x) => x.ok && canBuy(d, x.key).cost <= most); if (!q) return g; const n = next(d, q.key), id = q.key.slice(5);
  return { id: 'up:' + id, lv: n.lv, text: save ? (n.lv ? L(`先升一级${n.name}，不耽误修店`, `Upgrade ${n.name} now. The shop can wait one job`) : L(`先买${n.name}，不耽误修店`, `Get ${n.name} now. The shop can wait one job`)) : n.lv ? L(`钱够了，${n.name}再升一级`, `You can afford it: ${n.name}, one level up`) : L(`钱够了，先买${n.name}`, `You can afford it: ${n.name}`), have: 0, need: 1, unit: 'n', go: { page: where(q.key), key: q.key }, reward: q.gain, extra: true };
}
/** 上面写着的那条做完了没有（没做完就换成别的，不打勾） */
export const done = (d, g) => (g.id === 'skill' ? !points(d) : g.extra ? (d.gear[g.go.key.slice(5)] || 0) > g.lv : goal(d).id !== g.id);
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
