// 今晚卡：两张并排的卡（地点和货单、今晚可能、委托和奖金），带黑客时卡底翻开两三张小房间牌；下面口袋一条、出发。
// 点卡 = 选中；委托默认不接，点勾才接；出发才走。只读宿主给的 cards（save.night.cards），抽牌在回到老街那一刻做完，这里不抽。
// 大小跟着 root 走：平板、电脑两张并排，手机横屏矮一截，手机竖屏上下叠。标题、关闭由宿主画。
import { h, fill, money } from '../../core/util.js';
import { watchFit } from '../../core/ui.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { placeOf } from '../../data/places.js';
import { BOUNTIES, EVENTS, MANIFESTS } from '../../data/deals.js';
import { BIGJOBS } from '../../data/bigjobs.js';
import { SCHOOLS } from '../../data/kit.js';
import { peekRooms } from '../../game/deal.js';
import { fix, advice, kitName, signs } from '../../game/kit.js';
import { flips } from '../../game/night.js';
import { previewHand } from '../../game/run.js';
import { hackHint } from '../../game/special.js';
import { icon } from '../icons.js';
import { trophyPic } from '../portraits.js';
import { pic } from './panel.js';

const say = (t) => (Array.isArray(t) ? L(...t) : t), WHO = { guard: L('有保安', 'Guard inside'), laser: L('有激光', 'Lasers') };
/** 第一行：这一晚打什么。普通银行写货单，大活写要拿的那一件，别的写地点自己那句介绍 */
function what(card, p) {
  if (card.kind === 'bank') { const m = MANIFESTS[card.manifest]; return [m.ic, L(m.zh[0], m.en[0]), L(m.zh[1], m.en[1])]; }
  if (card.kind === 'big') return ['tab_trophy', L('大活', 'The Big Job'), BIGJOBS[card.script] ? L(...BIGJOBS[card.script].name) : p.sub]; return ['star', p.sub, ''];
}

/**
 * cards 今晚的几张；onGo(card, { take }) 出发，take = 接没接委托；onKit() 去配口袋；onPick(card) 换了一张（口袋面板的“缺什么”要跟着换）。
 * sel 一开始选第几张；face(card) 返回节点就用它当卡面（特殊地点那张小卡由宿主画）。返回 { refresh, dispose, el, now() 现在选中的那张，接了委托的带 take:true }
 */
export function mountNight(root, { save, cards, onGo = () => {}, onKit = () => {}, onPick = () => {}, sel = 0, face = null }) {
  const take = new Set(), row = h('div.nc-row', { role: 'radiogroup', 'aria-label': L('今晚去哪？', 'Where to tonight?') }), strip = h('button.nc-kit', { type: 'button', 'data-focus': 'kit', onclick: () => onKit() }), tips = h('div.nc-tips', { 'aria-live': 'polite' }), go = h('button.btn.nc-go', { type: 'button', 'data-focus': 'go', onclick: () => onGo(cards[sel], { take: took() }) }, icon('arrow'), L('出发', 'Go'));
  const el = h('section.nc', { 'aria-label': L('今晚', 'Tonight') }, h('div.nc-scroll.scroll', row), h('div.nc-foot', strip, go, tips)); root.append(el); watchFit(el.firstChild);
  const took = (i = sel) => take.has(i) && !!cards[i]?.bounty, now = () => ({ ...cards[sel], take: took() });
  const off = focus.scope(el, { start: () => row.querySelector(`[data-focus="card${sel}"]`), keys: { X: () => onKit(), Y: () => { const f = +(focus.cur()?.dataset?.card ?? sel); if (cards[f]?.bounty) job(f); } } });

  function pick(i) { if (i !== sel) { sel = i; onPick(now()); } paint(); }
  /** 勾委托：顺手把那张卡也选上，没人会给不去的地方接活 */
  function job(i) { take.has(i) ? take.delete(i) : take.add(i); sel = i; onPick(now()); paint(); }

  function cardEl(card, i, open) {
    const p = placeOf(card.place), [ic, t, d] = what(card, p), ev = EVENTS[card.hint], b = BOUNTIES[card.bounty], own = !!save.places[card.place]?.jack, custom = face?.(card);
    const rooms = open && card.kind === 'bank' ? peekRooms(card.place, previewHand(save, card), open) : [], look = open && card.kind === 'special' ? hackHint(card) : '';
    return h('div.nc-card.' + card.kind, { style: { '--wall': p.pal?.wall || '#6d2743', '--trim': p.pal?.trim || '#ffc23d' } },
      h('button.nc-pick', { type: 'button', role: 'radio', 'data-focus': 'card' + i, 'data-card': i, onclick: () => pick(i) }, custom || [
        h('span.nc-top', card.head ? h('small', say(card.head)) : null, h('b', p.name), p.skin != null && card.kind !== 'zero' ? trophyPic(p.skin, own, own ? '' : L('镇店货还没拿到过', 'Showpiece: not yours yet')) : null),
        h('span.nc-l.nc-what', pic(ic), h('span', h('b', t), d && h('small', d))),
        ev ? h('span.nc-l.nc-ev', pic(ev.ic), h('span', L(...ev.may))) : null,
        rooms.length ? h('span.nc-rooms', rooms.map((r) => h('span.nc-room', h('small', say(r.name)), h('span', r.empty ? h('em', L('空的', 'Empty')) : r.icons.map((k) => pic(k)), r.who ? h('em.who', WHO[r.who]) : null)))) : null, look ? h('span.nc-l.nc-look', pic('hacker'), h('span', look)) : null,
      ], card.shadow ? h('span.nc-shadow', { role: 'img', 'aria-label': L('今晚这里有一件没见过的老物件', 'Something old is hiding here tonight') }, pic('rl_any')) : null),
      b ? h('button.nc-job', { type: 'button', role: 'checkbox', 'data-focus': 'job' + i, 'data-card': i, onclick: () => job(i) }, h('i.nc-box', icon('check')), h('span.nc-jt', h('b', L(...b.name)), h('small', L(...b.rule))), h('span.nc-pay.num', '+' + money(card.pay))) : null);
  }
  function paint() {
    [...row.children].forEach((c, i) => { c.classList.toggle('on', i === sel); c.querySelector('.nc-pick').setAttribute('aria-checked', String(i === sel)); const j = c.querySelector('.nc-job'); if (j) { j.setAttribute('aria-checked', String(take.has(i))); } });
    const k = fix(save, save.kit.sets[save.kit.cur]), lit = signs(k), miss = cards[sel] ? advice(save, k, now()) : []; go.disabled = !cards[sel];
    fill(strip, h('span.nc-bag', [...k.items, ...k.crew, k.seat].map((id) => pic(id))), h('span.nc-kn', h('b', kitName(save)), lit.length ? h('small', lit.map((c) => h('span', { style: { '--hue': SCHOOLS[c].hue } }, pic('sch_' + c), SCHOOLS[c].mark))) : null), h('em', L('换口袋', 'Pockets')));
    fill(tips, miss.map((x) => h('p', icon('up'), h('span', L(...x)))));
  }
  /** 口袋换过了：黑客翻几张、口袋一条、缺什么都重来；选中的、勾上的都还在 */
  function refresh(next = cards) {
    if (next !== cards) { cards = next; take.clear(); sel = 0; } sel = Math.min(sel, Math.max(0, cards.length - 1)); const open = flips(fix(save, save.kit.sets[save.kit.cur]), save), f = focus.cur()?.dataset?.focus;
    row.style.setProperty('--n', cards.length); fill(row, cards.map((c, i) => cardEl(c, i, open))); paint(); if (f && !focus.cur()) { const n = el.querySelector(`[data-focus="${f}"]`); if (n) focus.set(n); }
  }
  refresh(); return { refresh, el, now, dispose() { off(); el.remove(); } };
}
