// 钱的规则：东西多少钱、能不能买、付钱；一单值多少（尺子 → 倍率）。纯函数，数字全在 tune/eco.js。
// key 写法：'gear:cargo' | 'shop:tea' | 'plaza:lamp' | 'fest'（结局后办一场庙会）
import { GEAR, GEAR_IDS } from '../data/gear.js';
import { SHOPS, PLAZA } from '../data/street.js';
import { banks, placeOf } from '../data/places.js';
import { ready } from '../data/ready.js';
import { ECO } from '../data/tune.js';
import { queue } from './progress.js';

const six = (ch) => Math.min(Math.max(ch | 0, 1), 6), at0 = (n, len) => (Number.isInteger(n) && n > 0 && n < len ? n : 0);
/** 价钱取整：两位有效数字左右，看着像标价。3500、42500、120000 */
export function round(n) { if (!(n > 0)) return 0; const p = 10 ** (Math.floor(Math.log10(n)) - 1), x = n / p; return Math.round((x < 20 ? Math.round(x) : x < 50 ? Math.round(x / 2.5) * 2.5 : Math.round(x / 5) * 5) * p); }

// ---------- 一单值多少 ----------
/** 第几档的加成。已经含在 par / mult 里，别再乘一次 */
export const scale = (tier = 1) => ECO.tier[tier - 1] ?? 1;
const spot = (place) => (typeof place === 'object' ? place : placeOf(place));
/** 这一单值几把尺子：当章的银行 1，去过的老银行 .8，特殊地点 .9，零号金库 0 */
const share = (p, ch) => (p.kind === 'special' ? ECO.share.special : p.kind === 'finale' ? ECO.share.zero : p.chapter < six(ch) ? ECO.share.old : ECO.share.now);
/** “这一单普通配法大约赚多少”：奖金、擦车、突发、庙会都拿它量 */
export const par = (place, tier = 1, ch = 1) => { const p = spot(place); return Math.round(share(p, ch) * ECO.ruler[six(ch) - 1] * scale(tier)); };
/** 乘在每件底价上的倍率，写进 run.mult。老银行跟着你一起涨价，所以按现在第几章查，不按那家是第几章 */
export const mult = (place, tier = 1, ch = 1) => { const p = spot(place), k = six(ch) - 1, b = ECO.base[p.id]?.[k]; return b ? +(par(p, tier, ch) / (b * ECO.kit[k])).toFixed(3) : 0; };
/** 某一章的标准底子：以前几章的全买了，这一章的买了 f 成 */
export function fairGear(ch, f = .5) {
  const g = {}, now = []; for (const id of GEAR_IDS) { g[id] = GEAR[id].ch.filter((c) => c < ch).length; for (const c of GEAR[id].ch) if (c === ch) now.push(id); }
  for (const id of now.slice(0, Math.round(now.length * f))) g[id]++; return g;
}
/** 打这一家时该有的底子：战书、机器人、调试进场用 */
export const fair = (place) => fairGear(spot(place).chapter);
/** 已经开张的银行里最新的那家 */
export const newest = (d) => banks().filter((p) => p.chapter <= six(d.story.ch) && (p.chapter === 1 || ready('place', p.id))).at(-1).id;

// ---------- 价钱 ----------
const split = (key) => { const [kind, id] = String(key).split(':'); return [kind, id]; };
const TABLE = { gear: GEAR, shop: SHOPS, plaza: PLAZA };
/** 一样东西：{ lv 现在几级, max 最多几级, price 下一级多少钱, ch 下一级第几章能买 }；没这样东西返回 null */
function look(d, key) {
  const [kind, id] = split(key); if (kind === 'fest') return { kind, id: 'fest', lv: 0, max: 1, price: Math.round(ECO.festival * ECO.ruler[six(d.story.ch) - 1]), ch: 8 };
  const t = Object.hasOwn(TABLE, kind) && Object.hasOwn(TABLE[kind], id) ? TABLE[kind][id] : null; if (!t) return null;
  if (kind === 'gear') { const lv = d.gear[id] || 0; return { kind, id, lv, max: t.max, price: t.price[lv] || 0, ch: t.ch[lv] || 0 }; }
  if (kind === 'shop') { const lv = d.street.shops[id] || 0; return { kind, id, lv, max: 2, price: t.price[lv] || 0, ch: [t.open, t.two][lv] || 0 }; } // 三级不卖：二级 + 老物件到家自动成
  return { kind, id, lv: d.street.plaza[id] ? 1 : 0, max: t.price ? 1 : 0, price: t.price || 0, ch: t.ch || 0 };                               // 送的、搬回来的 max = 0，永远买不了
}
/** 下一级多少钱；满了、不卖的返回 0 */
export function price(d, key) { const t = look(d, key); return !t || t.lv >= t.max ? 0 : t.price; }
/** 能不能买。why：soon 还没做好 | max 满了或不卖 | here 正在盖 | chapter 没到那一章 | queue 两处工地都占着 | cash 钱不够 | null 可以 */
export function canBuy(d, key) {
  const t = look(d, key), no = (why, cost = 0) => ({ ok: false, why, cost }); if (!t) return no('max');
  if (t.kind !== 'gear' && t.kind !== 'fest' && !ready(t.kind, t.id)) return no('soon');
  if (t.lv >= t.max) return no('max');
  const b = d.street.build; if (b.some((x) => x.k === t.kind && x.id === t.id)) return no('here', t.price);
  if (t.kind === 'fest' ? !d.story.ended : t.ch > d.story.ch) return no('chapter', t.price);
  if (t.kind !== 'gear' && t.kind !== 'fest' && !queue(d).free) return no('queue', t.price);
  return d.cash < t.price ? no('cash', t.price) : { ok: true, why: null, cost: t.price };
}
/** 付钱。底子当场生效；店和广场搭脚手架，下一单回来揭幕。state 收 State 也收存档本身；事件由 State 发，这里只改数据 */
export function buy(state, key, at = 0) {
  const d = state.d ?? state, r = canBuy(d, key); if (!r.ok) return r;
  const t = look(d, key); d.cash -= r.cost;
  if (t.kind === 'gear') d.gear[t.id] = t.lv + 1;
  else if (t.kind === 'fest') d.street.fest++;
  else d.street.build.push({ k: t.kind, id: t.id, to: t.lv + 1, at: t.kind === 'plaza' ? at0(at, PLAZA[t.id].spots) : 0, on: d.stat.runs + 1 });
  return r;
}
