// 回街的大卡和行动页看的是同一张票。开门、手里有票但要等、这轮还没发票，三件事分开说。
import { h } from '../../core/util.js';
import { L, plural } from '../../i18n.js';
import { SPECIALS } from '../../data/special.js';
import { SETS, RELICS } from '../../data/street.js';
import { INVITES, keep, rule } from '../../data/invite.js';
import { SPECIAL } from '../../data/tune/special.js';
import { delivered, door, letters } from '../../game/invite.js';
import { bankImage } from '../../ui/bankart.js';
import { icon } from '../../ui/icons.js';
import { sketch } from './inviteArt.js';
import './invite.css';

export function tag({ state, left }) {
  if (state === 'held') return L('票还在','On hold');
  if (state === 'kept') return L('已留票','Reserved');
  if (state === 'busy') return L('等下一轮','Next round');
  if (state === 'rotate') return L(`再抢 ${left} 单来票`,`Ticket in ${left}`);
  return L(`再抢 ${left} 单开门`,`Opens in ${left}`);
}
export function waiting(d, id, t) {
  const other = SPECIALS[d.special.card]?.name, n = t.left;
  if (t.state === 'kept' && d.special.spare?.includes(id)) {
    const ahead = d.special.spare.indexOf(id) + 2;
    return L(`票收好了。先用掉前面 ${ahead} 张票，再来这里。`,`Your ticket is safe. Use the ${ahead} tickets ahead of it first.`);
  }
  if (t.state === 'kept') return L(`这张票收好了。用完「${other}」的票就轮到这里。`,`Your ticket is safe. Use the one for ${other} first.`);
  if (t.state === 'held') {
    if (d.street.loan) return L('先带借来的道具去银行试试，票留着。','Try the borrowed gadget at the bank first. Your ticket is safe.');
    if (id === 'casino' && !d.special.done.casino && !d.relics.home.chair) return L('先从储蓄行带回理发转椅，乐宫给你留着票。','Bring the Barber Chair back from Savings first. The Gulp will hold your ticket.');
    return L('这张票不过期。先办完今晚的正事，再来看金牌。','Your ticket won’t expire. Finish the main job first, then look for the gold tag.');
  }
  if (t.state === 'busy') return L(`先用掉「${other}」的票，再抢 ${n} 单银行，下一家就来送票。`,`Use your ticket to ${other}, then do ${plural(n,'bank job')} for the next invitation.`);
  return t.state === 'rotate' ? L(`再抢 ${n} 单银行，就有一家开门。几家轮着请，不连开同一家。`,`One place reopens after ${plural(n,'more bank job')}. They never invite you twice in a row.`) : L(`再抢 ${n} 单银行，这里就开门。`,`This place reopens after ${plural(n,'more bank job')}.`);
}
const rules = (d) => h('div.inv-rule',icon('star'),h('div',h('b',rule(d.special.open.length > 1)),h('p',keep)));
function letter(S, id, done) {
  const d = S.state.d, p = SPECIALS[id], a = INVITES[id], set = SETS[p.set], t = door(d,id), now = t.state === 'tonight';
  const body = h('div.inv-body',{ style:{ '--inked':a.ink,'--trim':a.trim } },
    h('div.inv-place',{ style:{ backgroundImage:`url(${bankImage(id,false,760,300)})` } },h('b',p.name),h('i',a.paper)),
    h('p.inv-why',L(`你凑齐了「${set.name}」一套老物件，${p.name}的人找上门了。`,`You completed the relic set “${set.name}”. That got you an invitation to ${p.name}.`)),
    h('div.inv-art',set.items.map((k) => h('div',sketch(k),h('b',RELICS[k].name)))),
    h('p.inv-play',a.play),rules(d),now ? null : h('p.inv-hold',waiting(d,id,t)));
  let go = false;
  S.ui.modal({ title:now ? L('有客来送票，今晚开门','A ticket for tonight') : L('有人来送票了','A ticket for you'), cls:'invite', body,
    buttons:[{ text:L('去看看','Show me'),focus:true,act:() => { go = true; } },{ text:L('以后再说','Later'),kind:'ghost' }],
    onclose:() => { done(); if (go) S.open('job',{ id }); } });
  delivered(d,[id]); S.state.touch(); S.audio.play('unlock');
}
function reminder(S, ids, done) {
  const d = S.state.d;
  S.ui.modal({ title:L('老地方，照旧给你留票','Your tickets are safe'),cls:'invite.old',body:h('div',h('p.inv-why',L('开过的特殊地点都在“行动”页，排在六家银行后面。点照片就能查还有几单开门。','Find your special places after the six banks in Jobs. Tap a photo to check when the next ticket is due.')),rules(d)),buttons:[{ text:L('知道了','Got It') }],onclose:done });
  delivered(d,ids); S.state.touch();
}
/** 小票关了以后补一句，等其他弹窗收了再说，免得被奖品挡住。 */
export function backNote(d, snap) {
  if (snap?.kind !== 'special' || snap.lamp || !Object.hasOwn(SPECIALS,snap.place)) return null;
  const id = snap.place, name = SPECIALS[id].name, n = SPECIAL.every;
  if (d.special.card === id) return L(`${name}这趟没去成，票还在，想去再去。`,`No luck at ${name}. Your ticket is still good.`);
  if (d.special.card) return L(`${name}歇业了。上回的票还在，用完再抢 ${n} 单银行就有新票。`,`${name} is closed. Your other ticket is back. Use it, then do ${plural(n,'bank job')} for a new one.`);
  return d.special.open.length > 1 ? L(`${name}歇业了。再抢 ${n} 单银行，换一家开门。`,`${name} is closed. Another place opens after ${plural(n,'bank job')}.`) : L(`${name}歇业 ${n} 晚，再抢 ${n} 单银行又开门。`,`${name} is closed for ${plural(n,'night')}. Do ${plural(n,'bank job')} to reopen it.`);
}
export function inviteCards(S) {
  const d = S.state.d, { first, old } = letters(d), note = S.home && backNote(d,S.sum?.snap);
  if (old.length) S.cards.push((done) => reminder(S,old,done));
  // 同一趟的奖品先领，免得点「去看看」刚打开行动页就被下一张奖品挡住。
  S.cards.push(...first.map((id) => (done) => letter(S,id,done)));
  if (note) S.cards.push((done) => { S.note.push([note,'gold']); done(); });
}

/** 续票才报一声。第一次有专门的大卡，旧票还回来也在回街那句话里说。 */
export function newTicket(S, id) {
  const d = S.state.d; if (d.special.card !== id || !Object.hasOwn(SPECIALS,id) || d.seen['invite:' + id] !== 2 || S.sum?.snap?.kind === 'special') return;
  const name = SPECIALS[id].name;
  S.note.push([door(d,id).state === 'tonight' ? L(`${name}今晚开门了，票不过期。`,`${name} is open tonight. Your ticket won't expire.`) : L(`${name}送来了新票，先替你收着。`,`A new ticket to ${name}. We’ll keep it safe.`),'gold']);
}
