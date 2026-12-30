// 街上七个页面读的“账本”：每样东西几级、下一级给什么、多少钱、买不买得起；等级、技能点、建议、目标。只读存档，不画。
// 数字和说法全部来自 game/*（eco.next、level、advise、goal），页面一个字都不自己拼。
import { L, plural } from '../../i18n.js';
import { GEAR_IDS, ON_VAN } from '../../data/gear.js';
import { PLAZA_BUY, SHOP_IDS } from '../../data/street.js';
import { TALENT_IDS } from '../../data/talents.js';
import { ADVISE } from '../../data/tune.js';
import { ready } from '../../data/ready.js';
import { canBuy, cheapSite, newest, next, price } from '../../game/eco.js';
import { guess } from '../../game/guess.js';
import { bar, points, spent } from '../../game/level.js';
import { advise } from '../../game/advise.js';
import { goal, pageOf as where } from '../../game/goal.js';

export { advise, canBuy, goal, next };
/** 一单大约赚多少：照现在的装备和手气估（game/guess.js），和行动页上写的是同一个数 */
export const income = (d) => Math.max(1, guess(d, { place: newest(d), tier: 1 }).mid);
/** 还差 need 这么多钱，大约再干几单。指引、票根、老街页都读它，不会一处说一单、一处说两单 */
export const jobsTo = (d, need) => Math.max(1, Math.ceil(need / income(d)));
/** 下一单按平常的几成算，才敢说“不耽误修店” */
const SURE = .8;
/** 管钱的主目标：技能点还没用的时候，钱照样得给修店留着 */
const plan = (d) => goal(d, 'skill');
/** 主目标在给哪一处攒钱：'shop:tea'；不是攒钱的事就是 null */
const saveFor = (d, g) => { const key = g.go.page !== 'job' ? g.go.key : g.id === 'open' ? cheapSite(d) : null; return /^(shop|plaza):/.test(key || '') ? key : null; };
/** 主目标要攒钱时，现在能先花掉多少、攒够那天一点不晚。→ [能花多少, 是不是在给哪一处攒钱]。修得起了就先去修，修完还剩的才算能花的 */
function spare(d, g) {
  const key = saveFor(d, g); if (!key) return [d.cash, false]; if (g.go.page !== 'job' && canBuy(d, key).ok) return [d.cash - price(d, key), false];
  // 商业行这一章连着修几处大工程。只提前花下一单的余钱，别每晚都把第二单也算进去。
  if (d.story.ch === 4) return [Math.max(0, d.cash + income(d) * ADVISE.centralSave - price(d, key)), true];
  const lack = price(d, key) - d.cash, left = (k) => d.cash + Math.max(1, Math.ceil(lack / (income(d) * k))) * income(d) * k - price(d, key), one = !Object.keys(d.street.bought || {}).some((k) => k.startsWith('gear')) || firstTrip(d);
  return [Math.min(d.cash, Math.max(left(SURE), one ? left(1) : 0)), true]; // 每次回来的头一样，按平常的收成算就行：不让人空着手出门
}
/** 装备里现在最该买、又不耽误主目标的那一样；没有就是 null。“推荐”角标、小票建议、“下一步”都是它 */
export function pickGear(d, g = plan(d)) { const [top] = spare(d, g), A = advise(d, 'gear').filter((x) => x.ok && canBuy(d, x.key).cost <= top), one = !d.seen['guide:two'] && firstTrip(d); return (one && A.find((x) => !d.gear[x.key.slice(5)])) || A[0] || null; } // 第一趟的第二件挑一样没买过的
/** 装备一共买了几级 */
export const pieces = (d) => GEAR_IDS.reduce((a, id) => a + d.gear[id], 0);
/** 第一趟回街、刚买了一件：钱还够就接着再买一件，再去学技能 */
const firstTrip = (d) => d.stat.runs === 1 && pieces(d) === 1;
/**
 * “下一步”现在写什么，所有页面都是这一句。平时就是主目标，前面最多插两种顺手的事（extra）：有技能点先用掉；钱花了也不耽误主目标的，先升一级。
 * 一样一样来，都做完了自己回到主目标——每次回来都有东西可买，也知道什么时候该停手攒钱
 */
export function todo(d) {
  const g = plan(d), p = points(d); if (g.id === 'shop' && canBuy(d,g.go.key).ok || g.id === 'first' || g.id === 'gear' || g.id === 'lamps') return g; const a = p ? advise(d, 'tal')[0] : null, two = !d.seen['guide:two'] && firstTrip(d) && !spent(d) && pickGear(d, g); // 点完第一点，预计收入会变。先把剩下的点数用完，免得在技能和装备间来回跳
  if (a?.ok && !two) return { id: 'skill', text: L(`升级了，有 ${p} 点技能点可以用`, `You leveled up. ${plural(p, 'skill point')} to spend`), have: 0, need: 1, unit: 'n', go: { page: 'skill', key: a.key }, reward: a.gain, extra: true };
  const save = spare(d, g)[1], q = pickGear(d, g), site = saveFor(d, g); if (!q || (!two && site && g.go.page !== 'job' && canBuy(d, site).ok)) return g; const n = next(d, q.key), id = q.key.slice(5);
  return { id: 'up:' + id, lv: n.lv, text: save ? (n.lv ? L(`先升一级${n.name}，不耽误修店`, `Upgrade ${n.name} first. Shop stays on time`) : L(`先买${n.name}，不耽误修店`, `Get ${n.name} first. Shop stays on time`)) : n.lv ? L(`钱还够，${n.name}再升一级`, `You can still afford ${n.name}, one level up`) : L(`钱还够，再买${n.name}`, `You can still afford ${n.name}`), have: 0, need: 1, unit: 'n', go: { page: where(q.key), key: q.key }, reward: q.gain, extra: true };
}
/** 现在该打上“推荐”的那一样：修得起的那一处，或者最该买的装备 */
export function best(d) { const g = plan(d), key = saveFor(d, g); return key && g.go.page !== 'job' && canBuy(d, key).ok ? key : pickGear(d, g)?.key || null; }
/**
 * 小票上的两条建议，和“下一步”说的是同一件事：[{ key, kind }]。kind：'ok' 现在就买得起 | 'near' 还差一点
 * 修得起店了先推店；离修店还差一单以内的，写还差多少；剩下的位置给装备、技能点，都是花了也不耽误修店的
 */
export function tips(d) {
  const g = plan(d), key = saveFor(d, g), out = [], add = (k, kind = 'ok') => k && out.length < 2 && !out.some((x) => x.key === k) && out.push({ key: k, kind }), site = key && g.go.page !== 'job', lack = site ? price(d, key) - d.cash : 0;
  if (site && canBuy(d, key).ok) add(key); const q = pickGear(d, g); add(q?.key); const t = points(d) ? advise(d, 'tal')[0] : null; if (t?.ok) add(t.key);
  if (site && lack > 0 && lack <= income(d)) add(key, 'near'); if (q) add(advise(d, 'gear').find((x) => x.ok && x.key !== q.key && canBuy(d, x.key).cost + canBuy(d, q.key).cost <= spare(d, g)[0])?.key);
  if (!out.length) add(site && lack > 0 ? key : advise(d)[0]?.key, 'near'); return out;
}
/** 上面写着的那条做完了没有（没做完就换成别的，不打勾） */
export const done = (d, g) => (g.id === 'skill' ? !points(d) : g.id === 'kit' ? !!d.seen['guide:kit'] : g.extra ? (d.gear[g.go.key.slice(5)] || 0) > g.lv : plan(d).id !== g.id);
export const VAN = ON_VAN, CAT = GEAR_IDS.filter((id) => !ON_VAN.includes(id));
/** 等级：{ lv, xp 这一级攒了多少, need 这一级要多少, k 0~1, points 没用的技能点 } */
export function level(d) { const b = bar(d.xp || 0); return { lv: b.lv, xp: b.have, need: b.need, k: b.k, max: b.max, points: points(d) }; }

/** 'gear:cargo' 在哪一页、哪一行 */
export const pageOf = (key) => ({ page: where(key), item: String(key || '').split(':').at(-1) });
/** 摆得出来的店和摆设：没做好的不返回 */
export const shops = () => SHOP_IDS.filter((id) => ready('shop', id)), plazas = () => PLAZA_BUY.filter((id) => ready('plaza', id));

/** 老街页一打开镜头对着哪家：下一处该修的店；这一章的都修完了就是 null，看整条街 */
export const nextSite = (d) => { const k = cheapSite(d); return k?.startsWith('shop:') ? k.slice(5) : null; };

/** 每一页现在有几样买得起（红点上的数字） */
export function dots(d) { const n = (kind, ids) => ids.reduce((a, id) => a + (canBuy(d, `${kind}:${id}`).ok ? 1 : 0), 0); return { gear: n('gear', CAT), van: n('gear', VAN), skill: n('tal', TALENT_IDS) ? points(d) : 0, street: n('shop', SHOP_IDS) + n('plaza', PLAZA_BUY) }; }
/** 为什么买不了，说成一句话；钱不够的不在这儿说（票根上自己写还差多少） */
export const whyNot = (r) => ({ queue: L('工匠忙着', 'Crews are busy'), here: L('正在盖，下一单回来开张', 'Opens after your next job'), max: L('修满了', 'Complete'), point: L('升级就有技能点', 'Level up for points') })[r?.why] || '';
/** 还差的钱大约要再干几单 */
export const runsText = (n) => (n > 99 ? L('还差很多单', 'Many jobs to go') : L(`再干约 ${n} 单`, `About ${plural(n, 'more job')}`));
