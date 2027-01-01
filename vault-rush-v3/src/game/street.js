// 老街的规则：现在第几档、摆得出哪些能买的、演出队列整理成一次回街、演完一条划掉一条、挪摆设。纯函数，不碰 three 和 DOM。
// 钱、能不能买在 eco.js；落成、三级、数几处在 progress.js；这里只管“怎么摆给人看”。
import { PLAZA, PLAZA_BUY, SHOPS, SHOP_IDS } from '../data/street.js';
import { PHASES } from '../data/town.js';
import { STREET } from '../data/tune/street.js';
import { canBuy } from './eco.js';
import { pickHeadline, publish } from './news.js';
import { shopLv, sites } from './progress.js';

/** 修好 n 处算第几档。第 5 档只看结局，不看处数 */
const phase = (n) => PHASES.filter((p) => p.id < 5 && p.from <= n).at(-1)?.id || 1;
/** 街现在该是第几档 1–5：金猫到家 = 5，其余按修好几处；只升不降 */
export const tier = (d) => (d.story.home ? 5 : Math.max(d.street.tier, phase(sites(d))));

/**
 * 摆得出来的牌子：[{ kind:'shop'|'plaza', id, key, to, cost, state }]，没到章的、还没做好的不返回（不摆灰牌子）
 * state：'can' 付得起 | 'poor' 差多少见 cost | 'queue' 两处工地都占着 | 'here' 这处正在盖
 * 面馆开张不走这儿：第一单回来当场亮灯
 */
export function offers(d) {
  const out = [], put = (kind, id, to) => { const key = `${kind}:${id}`, r = canBuy(d, key), state = { cash: 'poor', queue: 'queue', here: 'here' }[r.why] || (r.ok ? 'can' : null); if (state) out.push({ kind, id, key, to, cost: r.cost, state }); };
  for (const id of SHOP_IDS) { const lv = shopLv(d, id); if (lv < 3) put('shop', id, lv + 1); }
  for (const id of PLAZA_BUY) put('plaza', id, 1); return out;
}
/** 三级还差哪件老物件；已经三级、还没到二级都是 null */
export const wants = (d, id) => (!shopLv(d,id) && !d.relics.home[SHOPS[id].relic] ? SHOPS[id].relic : null);

/** 队列里哪几种不单独演：头版、路牌、横幅上提一句就划掉 */
export const TALK = ['gift', 'chapter', 'tier', 'special', 'lamp'];
/** 街坊学上一单的样子，从上往下挑。snap 是 settle 写的摘要。没演过的先演；演过的要歇够 STREET.reactRest 次回街；都没得演就不演 */
const REACTS = [['fell', (s) => s.fell >= 8], ['dive', (s) => s.dive], ['swish', (s) => s.swish >= 5], ['downs', (s) => s.downs >= 2], ['quiet', (s) => s.ok && !s.loud], ['smashed', (s) => s.smashed >= 3], ['heavy', (s) => s.heavy >= 3], ['rich', (s) => s.ok && s.rich >= STREET.richBig], ['empty', (s) => s.empty]];

const reacts = (d, s) => { const at = (k) => d.seen['react.' + k] || 0, can = REACTS.filter(([k, f]) => f(s) && (!at(k) || d.street.visit + 1 - at(k) >= STREET.reactRest)).map(([k]) => k); return [...can.filter((k) => !at(k)), ...can.filter(at)].slice(0, STREET.reactOnce); };

/**
 * 把演出队列整理成一次回街要演的（只读）：
 * { snap, first 第一单回来, unveils 队列里 shop / plaza 那几条, relic:{ id }|null, kit 凑齐哪套, box 纸箱猫, part:{ id }|null, fake, tierUp 升到第几档|null, news, reacts, notes 只提一句的那几条 }
 */
export function homecoming(d, snap) {
  const q = d.street.show, of = (k) => q.find((x) => x.k === k) || null, unveils = q.filter((x) => (x.k === 'shop' && SHOPS[x.id]) || (x.k === 'plaza' && PLAZA[x.id])), box = !!of('box');
  const more = unveils.reduce((a, x) => a + (x.k === 'shop' ? x.to - x.from : PLAZA[x.id].later ? 0 : 1), 0), was = d.story.ended ? 5 : Math.min(d.street.tier, phase(sites(d) - more)), now = tier(d), s = snap || {};
  // 新店照常营业，伙计也马上能上车。挤在一起就推迟看报，刊号、照片素材和存档里的出版顺序不变。
  const issue = snap ? pickHeadline(d, snap) : null, prev = d.street.news.at(-1), pending = prev && d.seen['news:later'] === prev.no && issue && prev.no !== issue.no;
  const later = issue && unveils.length + q.filter((x) => ['part', 'box', 'relic'].includes(x.k)).length + 1 >= STREET.newsLater;
  return { issue, later, invites: q.filter((x) => x.k === 'invite' && d.seen['invite:' + x.id] === 1), snap: s, first: box, opening: of('opening'), unveils, relic: of('relic'), kit: of('set')?.id || null, box, part: of('part'), fake: !!of('fake'), tierUp: now > was ? now : null, news: pending ? prev : later ? null : issue, reacts: snap && !snap.busted && !snap.quit && !box ? reacts(d, s) : [], notes: q.filter((x) => TALK.includes(x.k)) };
}
/** 进街记账：第几次回街、第几档、街坊这回学了哪件。先记下再演——演出靠倒回去的副本，演到一半关网页也不差结果。back = 是打完一单回来的；home = homecoming 的结果 */
export function visit(state, back = true, home = null) { const d = state.d ?? state; if (back) d.street.visit++;
  if (back && home?.issue && home.issue !== home.news) {
    publish(d, home.issue); if (home.later) d.seen['news:later'] = home.issue.no; else delete d.seen['news:later'];
  }
  for (const k of home?.reacts || []) d.seen['react.' + k] = d.street.visit; d.street.tier = tier(d); return d.street.tier; }
/** 演完一条：从队列里删掉。item 可以是队列里的那个对象，也可以是长得一样的一份。返回删了没有 */
export function shown(state, item) {
  const s = (state.d ?? state).street, i = s.show.includes(item) ? s.show.indexOf(item) : s.show.findIndex((x) => x.k === item.k && x.id === item.id && (item.to === undefined || x.to === item.to)); if (i >= 0) s.show.splice(i, 1); return i >= 0;
}
/** 挪摆设，不要钱，立刻生效；正在盖的也能挪。号越界夹到 0。没有这样东西、挪不了的返回 false */
export function move(state, id, at) {
  const d = state.d ?? state, p = d.street.plaza[id] || d.street.build.find((b) => b.k === 'plaza' && b.id === id), n = PLAZA[id]?.spots || 0; if (!p || n < 2) return false; p.at = at > 0 && at < n ? at | 0 : 0; return true;
}
