// 钱的规则：东西多少钱、能不能买、付钱；一单值多少（按当晚的货估价）。纯函数，数字全在 tune/eco.js。
// key 写法：'gear:cargo' | 'tal:calm'（花技能点）| 'shop:tea' | 'plaza:lamp' | 'fest'（结局后办一场庙会）
import { L } from '../i18n.js';
import { GEAR, GEAR_IDS, LADDER, round, priceTag } from '../data/gear.js';
import { TALENTS } from '../data/talents.js';
import { COUNTER, DECOR, SHOPS, SHOP_IDS, PLAZA, PLAZA_BUY, RELICS } from '../data/street.js';
import { ITEMS, CREW, TEXT } from '../data/kit.js';
import { banks, placeOf } from '../data/places.js';
import { ready } from '../data/ready.js';
import { ECO, FINALE } from '../data/tune.js';
import { bigOf, fix, saveKit } from './kit.js';
import { points } from './level.js';
import { queue, repairLevel, delivery } from './progress.js';
import { decor, stats } from './stats.js';
export { round };

const six = (ch) => Math.min(Math.max(ch | 0, 1), 6), at0 = (n, len) => (Number.isInteger(n) && n > 0 && n < len ? n : 0);

// ---------- 一单值多少 ----------
/** 报馆只买照片。小票和行动卡用同一个价 */
export const photoPay = (ch) => Math.round(ECO.ruler[six(ch) - 1] * ECO.photo);
/** 第几档的加成。已经含在 par 里，别再乘一次 */
export const scale = (tier = 1) => ECO.tier[tier - 1] ?? 1;
const spot = (place) => (typeof place === 'object' ? place : placeOf(place));
/** 当章货单用哪种钞票。开局货少，预算单列，实际入账只数装回来的货。 */
export const notesOf = (ch, opening = false) => opening ? ECO.change : ECO.notes[six(ch) - 1];
export const openingPay = (d, p) => d.story.ch === 1 && p.id === 'corner' && !d.relics.home.pot ? ECO.start[d.stat.runs] || 0 : 0;
/** 普通装备能搬走多少，按实测货量、当章面额、道具和难度估。只用于预估和挑战目标。 */
export const par = (place, tier = 1, ch = 1) => { const k = six(ch) - 1, v = ECO.base[spot(place).id]?.[k] || 0; return Math.round(v * ECO.kit[k] * scale(tier) * notesOf(ch) / ECO.notes[0]); };
/** 某一章普通人的装备：以前几章该买的都买了，这一章的从便宜到贵买了 f 成 */
export function fairGear(ch, f = .5) {
  const g = Object.fromEntries(GEAR_IDS.map((id) => [id, 0])), now = LADDER.filter((x) => x.ch === ch);
  for (const x of [...LADDER.filter((y) => y.ch < ch), ...now.slice(0, Math.round(now.length * f))]) g[x.id] = Math.max(g[x.id], x.lv); return g;
}
/** 打这一家时该有的装备：战书、机器人、调试进场用 */
export const fair = (place) => fairGear(spot(place).chapter);
/** 已经开张的银行里最新的那家 */
export const newest = (d) => banks().filter((p) => p.chapter <= six(d.story.ch) && (p.chapter === 1 || ready('place', p.id))).at(-1).id;

// ---------- 价钱 ----------
const split = (key) => { const [kind, id] = String(key).split(':'); return [kind, id]; };
const TABLE = { gear: GEAR, tal: TALENTS, shop: SHOPS, plaza: PLAZA };
/** 一样东西：{ lv 现在几级, max 最多几级, price 下一级多少钱（技能是几点）, ch 下一级第几章能买 }；没这样东西返回 null */
function look(d, key) {
  const [kind, id] = split(key); if (kind === 'fest') return { kind, id: 'fest', lv: 0, max: 1, price: priceTag(ECO.festival * ECO.ruler[six(d.story.ch) - 1]), ch: 8 };
  const t = Object.hasOwn(TABLE, kind) && Object.hasOwn(TABLE[kind], id) ? TABLE[kind][id] : null; if (!t) return null;
  if (kind === 'gear') { const lv = d.gear[id] || 0; return { kind, id, lv, max: t.max, price: t.price[lv] || 0, ch: 0 }; } // 装备、货车不按章锁，钱就是门槛
  if (kind === 'tal') return { kind, id, lv: d.tal[id] || 0, max: t.max, price: 1, ch: 0 };
  if (kind === 'shop') {
    const lv = d.street.shops[id] || 0, ch = d.story.ch, { three, raise } = ECO.cost;
    // 小活挣得少，三级跟着便宜，但翻新大店不能比上次还便宜。
    const pay = ch === 7 && lv === 2 ? Math.round(FINALE.miniPay * par('reserve', 1, 7)) : ECO.ruler[six(ch) - 1];
    return { kind, id, lv, max: 3, price: lv === 2 ? priceTag(Math.max(t.price[1] * raise, pay * three)) : t.price[lv] || 0, ch: [t.open, t.two][lv] || 0 };
  }
  return { kind, id, lv: d.street.plaza[id] ? 1 : 0, max: t.price ? 1 : 0, price: t.price || 0, ch: t.ch || 0 };                               // 送的、搬回来的 max = 0，永远买不了
}
/** 下一级多少钱；满了、不卖的返回 0 */
export function price(d, key) { const t = look(d, key); return !t || t.lv >= t.max ? 0 : t.price; }
/** 能不能买。why：soon 还没做好 | max 满了或不卖 | here 正在盖 | chapter 没到那一章 | queue 两处工地都占着 | point 没有技能点 | cash 钱不够 | null 可以 */
export function canBuy(d, key) {
  const t = look(d, key), no = (why, cost = 0) => ({ ok: false, why, cost }); if (!t) return no('max'); const town = t.kind === 'shop' || t.kind === 'plaza';
  if (town && !ready(t.kind, t.id)) return no('soon');
  if (t.lv >= t.max) return no('max');
  if (d.street.build.some((x) => x.k === t.kind && x.id === t.id)) return no('here', t.price);
  if (t.kind === 'fest' ? !d.story.ended : t.ch > d.story.ch) return no('chapter', t.price);
  if (t.kind === 'shop' && t.lv < repairLevel(t.id)) {
    if (!d.relics.home[SHOPS[t.id].relic]) return no('missing',t.price);
    if (!d.street.returned[t.id]) return no('loan',t.price);
  }
  if (t.kind === 'shop' && t.lv === 1 && (delivery(d) || d.street.loan)) return no('queue',t.price);
  if (town && !queue(d).free) return no('queue', t.price);
  if (t.kind === 'tal') return points(d) < t.price ? no('point', t.price) : { ok: true, why: null, cost: t.price };
  return d.cash < t.price ? no('cash', t.price) : { ok: true, why: null, cost: t.price };
}
const priority = (d,key) => { const [k,id] = split(key); return +(k === 'shop' && d.street.shops[id] < repairLevel(id)); };
/** 现在能动工的里面最便宜的一处，付不付得起都算；店排在摆设前面。没有就是 null */
export function cheapSite(d) { return [...SHOP_IDS.map((id) => 'shop:' + id), ...PLAZA_BUY.map((id) => 'plaza:' + id)].filter((k) => ['cash', null].includes(canBuy(d, k).why)).sort((a, b) => priority(d,b) - priority(d,a) || price(d, a) - price(d, b) || a.startsWith('plaza') - b.startsWith('plaza'))[0] || null; }
/** 付钱（技能付点数）。装备和技能当场生效；店和广场搭脚手架，下一单回来揭幕。state 收 State 也收存档本身；事件由 State 发，这里只改数据。lv = 买成了第几级 */
export function buy(state, key, at = 0) {
  const d = state.d ?? state, r = canBuy(d, key); if (!r.ok) return r;
  const t = look(d, key), to = t.lv + 1; if (t.kind !== 'tal') d.cash -= r.cost; if (t.kind !== 'fest') d.street.bought[key] ??= t.lv;
  if (t.kind === 'gear') d.gear[t.id] = to; else if (t.kind === 'tal') d.tal[t.id] = to;
  else if (t.kind === 'fest') d.street.fest++;
  else if (t.kind === 'shop' && to === 1) {
    d.street.shops[t.id] = to; d.night.cards = null; const item = bigOf(t.id), k = d.kit.sets[d.kit.cur];
    if (d.street.loan === item) d.street.loan = null;
    saveKit(d,fix(d,{ ...k, items:[...k.items,item] }));
  }
  else { if (t.kind === 'shop' && to === 2) d.night.cards = null; d.street.build.push({ k: t.kind, id: t.id, to, at: t.kind === 'plaza' ? at0(at, PLAZA[t.id].spots) : 0, on: d.stat.runs + 1 }); }
  return { ...r, lv: to };
}

// ---------- 一样东西的下一级 ----------
/** 这样装备第 lv 级时，它管的那几项一共是多少：技能、摆设给的也算进去，和银行里看到的数一样（不算今晚带的道具）。lv 可以是小数，滚数字用 */
function real(d, id, lv) {
  const a = Math.floor(Math.min(Math.max(lv, 0), GEAR[id].max)), k = lv - a, of = (n) => stats({ ...d, gear: { ...d.gear, [id]: n } }), A = of(a), B = k > 0 && a < GEAR[id].max ? of(a + 1) : A;
  return Object.fromEntries(Object.keys(GEAR[id].eff).map((n) => [n, typeof A[n] === 'number' ? A[n] + (B[n] - A[n]) * Math.max(0, k) : A[n]]));
}
/** 这家店第 lv 级开始卖、开始来的：道具和伙计 */
const gives = (id, lv) => Object.entries({ ...ITEMS, ...CREW }).filter(([k, t]) => t.from?.[0] === id && t.from[1] === lv && ready('kit', k)).map(([k, t]) => ({ id: k, name: TEXT[k].name, crew: k in CREW }));
const same = (x) => [x, x];
/**
 * 一样东西的下一级，所有页面都只读它，不自己拼数字。没这样东西返回 null
 *   lv 现在几级（店也是 0–3）  max 最多几级  full 到顶了  price 下一级多少  unit 'cash' 钱 | 'pt' 技能点  say [现在什么样, 买了以后什么样]  gain 这一级多了什么，一句话
 *   name desc icon（ui/icons 里的名字）  newLookIn 再升几级换新样（1 = 就是这一级，null = 没有了）  newLook 新样子叫什么  roll(k) 数字从旧滚到新时第 k（0–1）刻念什么
 *   店另有：tag 好处的名目  gives [{ id, name, crew }] 这一级开始卖的道具、来的伙计  relic { id, name } 开门要找回这件老物件
 */
export function next(d, key) {
  const t = look(d, key); if (!t) return null; const { kind, id, lv, price } = t, base = { key, kind, id, lv, max: t.max, full: lv >= t.max, price: lv >= t.max ? 0 : price, unit: 'cash', icon: id, newLookIn: null, newLook: '', gain: '', desc: '' }, up = base.full ? lv : lv + 1;
  if (kind === 'fest') return { ...base, name: L('庙会', 'Street Festival'), say: same(''), icon: 'lantern', roll: () => '' };
  if (kind === 'gear') {
    const g = GEAR[id], say = (n) => g.say(real(d, id, n)), i = g.at.findIndex((x) => x > lv), roll = (k) => (up > lv ? say(lv + Math.min(1, Math.max(0, k))) : say(lv));
    return { ...base, name: g.name, desc: g.desc, say: [say(lv), say(up)], gain: base.full ? '' : g.more(real(d, id, lv), real(d, id, up)), newLookIn: i < 0 ? null : g.at[i] - lv, newLook: g.look[i] || '', roll };
  }
  if (kind === 'tal') { const x = TALENTS[id], say = (n) => (n ? x.say(n) : L('还没学', 'Not learned')); return { ...base, unit: 'pt', name: x.name, say: [say(lv), say(up)], gain: base.full ? '' : x.more(lv, up), branch: x.branch, roll: (k) => say(k < 1 ? lv : up) }; }
  if (kind === 'plaza') { const n = decor(d), has = !!t.lv, say = [DECOR.say(n), DECOR.say(has ? n : n + 1)]; return { ...base, max: 1, full: has, name: PLAZA[id].name, tag: DECOR.tag, say, gain: has ? '' : DECOR.more(), roll: (k) => say[k < 1 ? 0 : 1] }; }
  const a = COUNTER[id], lines = [L('还没修好','Needs repairs'),id === 'garage' ? L('升级装备和货车','Upgrade gear and van') : a.rule,a.two,L('一晚一次，','Once a night, ') + a.three], say = [lines[lv],lines[up]];
  return { ...base, name:SHOPS[id].name, tag:TEXT[bigOf(id)].name, say, gain:base.full ? '' : say[1], gives:base.full ? [] : gives(id,up), roll:(k) => say[k < 1 ? 0 : 1] };
}
/** 上一单以后买的、下一单第一次用上的：[{ key, name, from, to, text '背包 24 格' }]，出门和进场时报“新背包：背包 24 格”。list 默认是现在这份存档的 */
export const newly = (d, list = d.street.bought) => Object.keys(list).map((key) => { const n = next(d, key); return n && (n.kind === 'gear' || n.kind === 'tal') && n.lv > list[key] ? { key, icon: n.icon, name: n.name, from: list[key], to: n.lv, text: n.say[0] } : null; }).filter(Boolean);
