// 今晚卡：回到老街那一刻抽好（ensure），存进 save.night.cards；打完一单（得手、被抓）才换新牌，中途退出还是这一副。
// 有几张、去哪、第几档、能出哪几种货单突发委托，全听 game/story.js（offer / planNight）；这里只管抽、不许重样、相克的不碰头、委托一定做得到。
// card = { id, place, kind:'bank'|'special'|'big'|'mini'|'zero'|'lamp'|'war', tier, manifest, seed, hint 今晚可能, hits 真发生, bounty, pay, shadow 今晚有哪件老物件, badge 'big'|'special'|null, script, head }；种子 28 位以内
import { placeOf, placeNo } from '../data/places.js';
import { MANIFESTS, OK, EVENTS, BOUNTIES, CLASH, NOT_AT, NOT_WITH } from '../data/deals.js';
import { LOOT } from '../data/loot.js';
import { DEAL, MATE, STORY } from '../data/tune.js';
import { makeRng, nightsOf } from './deal.js';
import { mult, par } from './eco.js';
import { roundPay } from '../data/gear.js';
import { crewList } from './kit.js';
import { tonight } from './relics.js';
import { previewHand } from './run.js';
import { firstCard, offer, onCard, planNight } from './story.js';

const hash = (a, b, c = 0) => { let h = (a ^ Math.imul(b + 1, 0x9e3779b1) ^ Math.imul(c + 1, 0x85ebca6b)) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0; return (h ^ (h >>> 15)) >>> 0; };
const KIND = { new: 'bank', old: 'bank' };
/** 今晚第 i 张卡的种子：只看存档总种子和第几副牌，所以重进、重开都一样 */
export const seedOf = (save, i = 0) => hash(save.seed, save.night.no, i) % 2 ** 28 || 1;
/** 空白的一张卡：地点、种子有了，别的都是“没有” */
export const blank = (o) => ({ id: `${o.kind || 'bank'}:${o.place}`, place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: 1, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null, ...o });

// ---------- 碰不碰得到一起 ----------
/** 这条委托和今晚的货单、突发、地点相不相克 */
export const clash = (job, manifest, ev, place) => CLASH.some(([id, m, e, p]) => id === job && (m.includes(manifest) || e.includes(ev) || p.includes(place)));
/** 这种突发今晚能不能出在这家。on = 今晚生效的规矩 */
export const eventOk = (ev, place, on = []) => !NOT_AT[ev]?.includes(place) && !NOT_WITH[ev]?.some((r) => on.includes(r));
/** 接了委托至少要装回多少票面的货才算做到（防空手领钱） */
export const floorOf = (card, ch = placeOf(card.place).chapter) => Math.ceil((DEAL.floor[card.bounty] || 0) * par(card.place, card.tier, ch) / (mult(card.place, card.tier, ch) || 1));
/** 委托的奖金，卡上直接写这个数。ch 第几章，不给就按那家自己的章 */
export const bountyPay = (card, ch = placeOf(card.place).chapter) => (card.bounty ? roundPay(DEAL.pay[card.bounty] * par(card.place, card.tier, ch)) : 0);
/**
 * 这副货做不做得到那条委托。items = previewHand(…).items；镇店货在里面的 value 是 0，这里按地点补上
 * 十二件：全场最贵那十二件要有门槛的 1.3 倍；两趟：最值钱的两处加起来要够门槛（一处一趟）；别的只要全场够门槛
 */
export function feasible(card, items, ch = placeOf(card.place).chapter) {
  if (!card.bounty || !items?.length) return true; const p = placeOf(card.place), need = floorOf(card, ch), big = (a, n) => a.sort((x, y) => y - x).slice(0, n).reduce((s, v) => s + v, 0);
  const spots = items.filter((i) => !i.fake).map((i) => (i.type === 'trophy' ? { v: LOOT.trophy.value * p.trophyMul, n: 1 } : { v: i.value, n: Math.max(1, i.n) }));
  if (card.bounty === 'twelve') return big(spots.flatMap((s) => Array(Math.min(s.n, DEAL.pieces)).fill(s.v / s.n)), DEAL.pieces) >= need * DEAL.safe;
  return big(spots.map((s) => s.v), card.bounty === 'twotrips' ? DEAL.trips : Infinity) >= need;
}

// ---------- 抽一张 ----------
const weigh = (r, list, w) => { const all = list.reduce((a, x) => a + w(x), 0); let x = r() * all; for (const k of list) if ((x -= w(k)) < 0) return k; return list.at(-1) ?? null; };
/** 和上一单一样的少出、近两单出过的也少出；连着两单同一种，第三单不出它 */
const chance = (hist) => (m) => MANIFESTS[m].w * (hist[0] === m ? DEAL.again : 1) * (hist.slice(0, 2).includes(m) ? DEAL.recent : 1);
const worn = (hist, m) => hist.length >= DEAL.maxRow && hist.slice(0, DEAL.maxRow).every((x) => x === m);

/**
 * 一张普通银行的卡。c = blank(…)；taken 另一张卡，两张的货单、委托都不重样；hist 近几单的货单；plan 今晚怎么打（不给就问主线）
 * 今晚头一回出的小新鲜（plan.treat）一定出在卡上：'list.box' 就是开箱夜，'ev.rain' 就一定真下雨，'job.forty' 就是那条委托
 */
export function fillCard(save, c, { taken = null, hist = save.night.hist, plan = planNight(save, c.place, c.seed, { card: c }) } = {}) {
  const r = makeRng(hash(c.seed, 0x3c)), allow = plan.allow, ch = save.story.ch, treat = plan.treat || '', first = (pre) => (treat.startsWith(pre) ? treat.slice(pre.length) : null), job = first('job.'), ev = first('ev.');
  c.tier = plan.tier; c.shadow = tonight(save, c.place, plan)?.id || null; const can = nightsOf(c.place), lists = OK[c.place].filter((m) => can.includes(m) && allow.lists.includes(m) && !(job && clash(job, m, null, c.place))), base = lists.length ? lists : ['plain'];
  // 货单：能不重样就不重样；实在只有一种可出就还是它
  const other = base.filter((m) => m !== taken?.manifest), fresh = other.filter((m) => !worn(hist, m)), pool = fresh.length ? fresh : other.length ? other : base; c.manifest = pool.includes(first('list.')) ? first('list.') : weigh(r, pool, chance(hist));
  const evs = Object.keys(EVENTS).filter((e) => allow.events.includes(e) && eventOk(e, c.place, plan.on) && !(job && clash(job, c.manifest, e, c.place)));
  // 打听到的：一样一样轮着来，连着两单不说同一条；只有一样可说，就隔一单说一次
  if (evs.length) { const roll = r.pick(evs), luck = r(), turn = (save.night.no | 0) + (taken ? 1 : 0); void roll; c.hint = evs.includes(ev) ? ev : evs.length > 1 ? evs[turn % evs.length] : turn & 1 ? null : evs[0]; c.hits = !!c.hint && (luck < DEAL.chance || c.hint === ev); }
  // 委托：撞上相克、另一张卡已经有、这副货做不到，就换一条；都不行就不出
  let hand = null; const items = () => (hand ||= previewHand(save, c).items), jobs = Object.keys(BOUNTIES).filter((b) => allow.jobs.includes(b) && !clash(b, c.manifest, c.hint, c.place)), order = [...(jobs.includes(job) && job !== taken?.bounty ? [job] : []), ...r.shuffle(jobs.filter((b) => b !== job && b !== taken?.bounty))];
  for (const b of order.slice(0, DEAL.tries)) { c.bounty = b; if (feasible(c, b === 'twelve' || b === 'twotrips' ? items() : null, ch)) break; c.bounty = null; }
  c.pay = bountyPay(c, ch); return c;
}

/** 抽今晚的几张。第一单永远是固定那张；大活、特殊地点、小活、零号金库、灯会只有地点，没有货单、突发、委托 */
export function draw(save) {
  if (!save.stat.runs && save.story.ch === 1) return [firstCard(save)];
  const out = []; for (const [i, o] of offer(save).entries()) {
    const kind = KIND[o.kind] || o.kind, twin = out.filter((c) => c.place === o.place && c.kind === kind).length;
    const c = blank({ place: o.place, kind, tier: o.tier, seed: kind === 'special' && save.special.card === o.place && save.special.seed || seedOf(save, i), badge: kind === 'big' || kind === 'special' ? kind : null, script: o.script || null }); if (twin) c.id += ':' + (twin + 1);
    if (kind === 'bank') fillCard(save, c, { taken: out.find((x) => x.kind === 'bank') }); else c.tier = o.tier || planNight(save, c.place, c.seed, { card: c }).tier || 1; out.push(c);
  }
  return out;
}
/** 今晚的卡还没抽就抽，抽过就是那几张 */
export const ensure = (save) => (save.night.cards ||= draw(save));
// 必出一间没教过的房间，才把探图写进下一步。
export const newRoom = (d, c) => c.kind === 'bank' && !!planNight(d, c.place, c.seed, { card: c }).must;
// 换地方或续站时，先找能教新招、出新委托的银行，才看熟悉的货单。只读玩家已经拿到的牌。
export function variety(d, c) {
  const v = STORY.variety; if (c.kind === 'special') return d.special.done[c.place] ? v.job : v.first;
  if (c.kind !== 'bank') return 0;
  const p = planNight(d, c.place, c.seed, { card: c });
  // 两张卡不能有同一条委托。计划中有、实际被挤掉的那条，不算这张卡有新玩法。
  return (p.treat && onCard(c, p.treat)) || (p.beat && p.beat !== 'free') ? v.lesson : c.shadow ? v.relic : c.bounty && c.bounty !== d.street.snap?.job?.id ? v.job : c.manifest !== d.night.hist[0] ? v.list : 0;
}
// 只排推荐，不动抽牌、种子和主线进度。先看还没去成的地方，再挑能带东西回来或有委托的那张。
export function detour(d, cards = d.night.cards) {
  const last = d.stat.pay.slice(-STORY.repeat), id = last[0]?.[1]; if (last.length < STORY.repeat || !last.every((x) => x[1] === id)) return null;
  cards ||= draw(d); const here = (c) => placeNo(c.place) === id;
  if (!cards.some(here) || cards.some((c) => c.kind === 'mini' || c.kind === 'zero')) return null;
  const other = cards.filter((c) => !here(c));
  if (d.story.ch >= 4 && other.length) return other.sort((a, b) => variety(d, b) - variety(d, a))[0];
  return other.find((c) => c.kind === 'special' && !d.special.done[c.place]) || other.find((c) => c.shadow || c.bounty || newRoom(d, c)) || other.find((c) => c.kind === 'bank') || other[0] || (!cards.some((c) => c.kind === 'big') && cards.find((c) => c.bounty || c.shadow || newRoom(d, c))) || null;
}
/** 选单打开先停在第几张：上回去的那家今晚有活就还是它，没有才停第一张。排位一律不动，推荐只写在“下一步”那行字里 */
export const usual = (d, cards = ensure(d)) => Math.max(0, cards.findIndex((c) => c.place === lastPlace(d)));
export const lastPlace = (d) => d.night.at || d.street.snap?.place || null;
/** 打完一单（得手或被抓；中途退出不叫）：换新牌。card = 刚打完的那张，货单记进近几晚；只有普通银行夜才算“出过” */
export function finish(save, { ok, card = null } = {}) { void ok; const n = save.night; n.no++; n.quits = 0; n.cards = null; if (card && (card.kind || 'bank') === 'bank') n.hist = [card.manifest || 'plain', ...n.hist].slice(0, 3); }
/** 黑客能先翻几张房间牌；没带黑客是 0 */
export const flips = (kit, save) => { const w = crewList(kit, save).find((c) => c.id === 'hacker'); return w ? MATE.hacker.flips[w.lv - 1] : 0; };
