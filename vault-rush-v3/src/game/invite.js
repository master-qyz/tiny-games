// 路牌、相册和回街弹卡共用的口径。能出发只认今晚真抽到的卡，主线借道、收在后面的票也得看得见。
import { banks, placeOf } from '../data/places.js';
import { ORDER, SPECIALS } from '../data/special.js';
import { SPECIAL } from '../data/tune/special.js';
import { ready } from '../data/ready.js';
import { delivery } from './progress.js';
import { usual } from './night.js';
import { backBank } from './story.js';

const known = (s, id) => s.open.includes(id) || s.done[id] || s.card === id || s.kept === id;
export function door(d, id, cards = d.night.cards || []) {
  const s = d.special, left = Math.max(1, SPECIAL.every - s.n), many = s.open.length > 1;
  if (cards.some((c) => c.kind === 'special' && c.place === id)) return { state: 'tonight', left: 0 };
  if (s.card === id) return { state: 'held', left: 0 };
  if (s.kept === id || s.spare?.includes(id)) return { state: 'kept', left: 0 };
  if (!known(s, id)) return { state: 'secret' };
  // 多处轮换，倒数的是下一张票。还攥着一张时，先用掉才从头计数。
  return { state: s.card ? 'busy' : many ? 'rotate' : 'rest', left };
}
/** 六家银行一直在原位。特殊地点按名册排；零号金库的三单小活各有自己的入口。 */
export function photos(d, cards) {
  const at = (id) => cards.flatMap((c, i) => c.place === id ? [i] : []), list = banks().map((p) => ({ p, at: at(p.id), open: p.chapter <= d.story.ch && (p.chapter === 1 || ready('place', p.id)) }));
  for (const id of ORDER) {
    const ticket = door(d, id, cards), open = ticket.state !== 'secret'; if (!open && id !== ORDER[0]) continue;
    list.push({ p: SPECIALS[id], at: at(id), open, extra: true, ticket });
  }
  cards.forEach((c, i) => { if (c.kind === 'mini' || c.kind === 'zero') list.push({ p: placeOf(c.place), at: [i], open: true, extra: true, finale: true }); });
  return list;
}
/** 上回的特殊地点歇业才回银行。旧档已抽过的牌里可能没有它，仍能停在照片上，不换掉玩家手里的牌。 */
export function jobPick(d, cards, list, at, id) {
  const place = id || (at == null && !delivery(d) && backBank(d,cards)), card = at ?? usual(d,cards);
  return Math.max(0,list.findIndex((x) => place ? x.p.id === place : x.at.includes(card)));
}
// 1 = 这次新开的，还欠一张大卡；2 = 卡已亮过。旧档只有 open，没有这行记号，合起来讲一次。
export function letters(d) {
  const opened = ORDER.filter((id) => known(d.special, id)), mark = (id) => d.seen['invite:' + id];
  return { first: opened.filter((id) => mark(id) === 1), old: opened.filter((id) => !mark(id)) };
}
export function delivered(d, ids) { for (const id of ids) d.seen['invite:' + id] = 2; }
