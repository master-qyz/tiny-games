// 连环劫三选一：三张道具卡，点一张就拿走，不再问一遍。还没有的那几件角上写“试用”：今晚借着用，散了就还。
import { h } from '../../core/util.js';
import { watchFit } from '../../core/ui.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { ITEMS, SCHOOLS, TEXT } from '../../data/kit.js';
import { KIT } from '../../data/tune.js';
import { colors, fix, owned } from '../../game/kit.js';
import { tempKit } from '../../game/chain.js';
import { colOf, detail, hueOf, pic } from './panel.js';

/** ids 从 chain.offers 来；onPick(id) 只叫一次。不能不选，所以没有返回 */
export function mountPick3(root, { ids, save, onPick }) {
  const own = owned(save).items, k = fix(save, save.kit.sets[save.kit.cur]), c = colors({ ...k, items: [...k.items, ...tempKit(save)] }); let done = false;
  /** 拿了它，这一派会到几格：正好凑满就说一声 */
  const mark = (id) => { const s = colOf(id); if (!s) return null; const a = c[s] || 0, b = a + ITEMS[id].size, hit = a < KIT.signAt && b >= KIT.signAt; return h('div.p3-sch' + (hit ? '.hit' : ''), pic('sch_' + s), h('span', hit ? L(`拿了就亮：${SCHOOLS[s].mark}`, `Lights up ${SCHOOLS[s].mark}`) : a >= KIT.signAt ? L(`${SCHOOLS[s].name}已经亮了`, `${SCHOOLS[s].name}: lit`) : L(`${SCHOOLS[s].name} ${b}/${KIT.signAt} 格`, `${SCHOOLS[s].name} ${b}/${KIT.signAt}`))); };
  const cards = ids.map((id, i) => h('button.p3-card', { type: 'button', 'data-focus': id, 'aria-label': TEXT[id].name, style: { '--hue': hueOf(id), '--i': i }, onclick: () => { if (done) return; done = true; el.classList.add('done'); cards[i].classList.add('got'); onPick(id); } },
    own.includes(id) ? null : h('i.p3-tag', L('试用', 'Try It')), h('div.p3-pic', pic(id)), h('div.p3-t', detail(id, { size: false })), mark(id)));
  const el = h('section.p3', { 'aria-label': L('三样里拿一样', 'Take one of three'), style: { '--n': ids.length } }, h('div.p3-row.scroll', cards)); root.append(el); watchFit(el.firstChild);
  const off = focus.scope(el, { start: cards[Math.floor(cards.length / 2)], wrap: true }); return { el, dispose() { off(); el.remove(); } };
}
