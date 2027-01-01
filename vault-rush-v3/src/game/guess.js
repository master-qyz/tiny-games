// 预计收益：照现在的装备、技能、摆设、带的道具，估下一单能到手多少。行动页只读它。纯函数，不改存档，数字在 tune/eco.js 的 GUESS。
// 做法：每单得手时把“这个人的手气”记下来（到手 ÷ 尺子 ÷ 当时的装备有多强），下一单 = 尺子 × 现在的装备有多强 × 手气。
// 所以买了东西数字当场就涨；失手的单不算；换了一章、换了一家，按那一章该有的装备去比。
import { canOver } from './slots.js';
import { fix, sizeOf } from './kit.js';
import { ECO, OVER, GUESS as G } from '../data/tune.js';
import { placeOf } from '../data/places.js';
import { fairGear, openingPay, par } from './eco.js';
import { stats } from './stats.js';

/** 这套属性在这家能搬回多少，只有大小没有单位 */
function reach(st, place, roof) {
  let k = ((place.time + st.timeBonus + G.over) / (place.time + G.over)) ** G.time; for (const id in G.exp) k *= st[id] ** (roof && id === 'vanSlots' ? OVER.exp : G.exp[id]);
  return k * (1 + st.sell + place.stars * st.starPay) * (1 + G.exp.grabRate * (st.comboRate - 1)); // 连扫越快也算手快
}
const bare = { gear: {}, tal: {}, story: { ch: 1 }, street: { shops: {}, plaza: {} } }, memo = {};
/** 那一章的普通人（只有装备）有多强：比它强几成，就多赚几成 */
const norm = (ch, place, roof) => (memo[ch + place.id + roof] ||= reach(stats({ ...bare, gear: fairGear(Math.min(Math.max(ch, 1), 6)) }), place, roof));
/** 这套属性比那一章的普通人强多少倍 */
export const roofGain = (place, ch) => OVER.gain[place.id]?.[Math.min(ch,6)-OVER.chapter] ?? 1;
export const edge = (st, place, ch, roof = false) => reach(st, place, roof) / norm(ch, place, roof) * (roof ? roofGain(place,ch) : 1);

// 同手牌实打的普通配法已含车顶。空手只算能用的车顶，带大家伙时不再叠一次。
function earning(st, p, ch, roof, kit) {
  const k = edge(st,p,ch,roof); if (!roof) return k;
  const i = Math.min(ch,6) - 1, regular = kit?.items?.some(id => sizeOf(id) === 2);
  return k * G.bank[i] * (regular ? 1 / roofGain(p,ch) : 1 / ECO.kit[i]);
}

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
/** 手气：最近几单得手的，最后一单占一半。老存档的记录里没有“手气”，就用那几单的到手除以尺子和现在的装备 */
function luck(d, now) {
  const all = (d.stat.pay || []).map((r) => (r.length > 5 ? r[5] : r[3] / Math.max(1, par(placeOf(r[1]), r[2], r[0])) / now)).filter((k) => k > 0 && Number.isFinite(k)).slice(-G.keep); if (!all.length) return 0;
  const last = all.at(-1); return Math.min(G.clamp[1], Math.max(G.clamp[0], last, avg(all) * (1 - G.last) + last * G.last)); // 不低于最近那一单：东西都还在，没有理由越干越少
}
/** 结算时叫：这一单的手气。take 真正靠自己赚到的（不算街坊的红包、委托奖金） */
export const luckOf = (run, take) => (run.par > 0 && take > 0 ? +(take / run.par / earning(run.stats, run.place, run.ch, run.over, run.kit)).toFixed(3) : 0);

/** 上一单以后买的装备、技能退回去是什么样：用来说“买完以后多了多少” */
function before(d) { const gear = { ...d.gear }, tal = { ...d.tal }; for (const [key, lv] of Object.entries(d.street.bought || {})) { const [kind, id] = key.split(':'); if (kind === 'gear') gear[id] = lv; else if (kind === 'tal') tal[id] = lv; } return { ...d, gear, tal }; }
/**
 * 今晚这张卡大约能到手多少。kit = 归一化过的道具（kit.fix 的结果）
 * → { mid 中间数, lo, hi 写给人看的范围, was 上一单以后没买东西的话是多少, gear 装备让你多拿多少 }
 */
export function guess(d, card, kit = null) {
  kit ??= fix(d,d.kit.sets[d.kit.cur],{ forbid:card.script?.plan?.forbid });
  const p = placeOf(card.place), ch = d.story.ch, roof = canOver(ch,p,kit.items,card,card.script?.plan), estimate = save => earning(stats(save,kit),p,ch,roof,kit);
  const now = estimate(d), start = openingPay(d,p), base = start || par(p,card.tier,ch), k = luck(d,now) || (roof ? 1 : G.first / edge(stats({ ...bare, story:d.story }),p,ch)), at = x => Math.max(!d.stat.runs ? ECO.gift[0] : 0, base * x * k), mid = at(now);
  return { mid, lo: mid * G.lo, hi: mid * (G.more[p.id] || G.hi), was: at(estimate(before(d))), gear: Math.max(0, mid - at(estimate({ ...d, gear: {} }))) };
}
