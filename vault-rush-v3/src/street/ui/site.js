// 一家店：修到几级、开张以后有什么、差哪样老物件，按住付钱。付完当场搭脚手架，面板自己收走，下一单回来揭幕。
// 左右键、LB / RB 换隔壁那家。快搬公司也在这里修（二级），底子另有一页。
import { h, fill } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { SHOPS, SHOP_IDS, RELICS } from '../../data/street.js';
import { CREW, ITEMS, TEXT } from '../../data/kit.js';
import { SHOTS, SHOP_AT } from '../../data/town.js';
import { ready } from '../../data/ready.js';
import { canBuy } from '../../game/eco.js';
import { icon } from '../../ui/icons.js';
import { pic } from '../../ui/kit/panel.js';
import { bricks, payBtn, payText, sheet, whyNot } from './parts.js';

/** 每家一句介绍（主人自己的口气） */
const BLURB = {
  garage: L('咱家的车库。门一拉开，全街都听得见。', 'Home base. When the door goes up, the whole street hears it.'), noodle: L('凌晨三点还有热汤。王婶说，吃饱了手才稳。', 'Hot soup at 3 a.m. Auntie Wang says steady paws need a full belly.'), tea: L('说书先生的老地方，银行的事他都知道。', 'The storyteller knows every bank in town. Sit down, have some tea.'),
  grocer: L('陈伯什么都卖，锤子特别多。', 'Uncle Chen sells everything. Mostly hammers.'), barber: L('阿强剪头发快，手更快。', 'Ah Qiang cuts hair fast. His paws are faster.'), laundry: L('孙阿婆洗得干净，什么都洗得干净。', 'Granny Sun gets anything clean. Anything.'), gallery: L('梅姨看一眼就知道真假。', 'Auntie Mei can spot a fake from across the room.'), club: L('阿龙把着门，进来的都得会跳舞。', "Long's on the door. If you can't dance, he'll teach you."),
};
const order = () => SHOP_IDS.slice().sort((a, b) => SHOP_AT[a].at[0] - SHOP_AT[b].at[0] || SHOP_AT[a].at[1] - SHOP_AT[b].at[1]);
/** 这一级开了以后送什么：[{ id, name, does }] */
export const gives = (shop, lv) => [...Object.entries(ITEMS), ...Object.entries(CREW)].filter(([, x]) => x.from?.[0] === shop && x.from[1] === lv).map(([id]) => ({ id, name: TEXT[id].name, does: TEXT[id].does }));

export function mountSite(S, { id = 'noodle' } = {}) {
  let cur = id, off = null; const box = h('div.sp-wrap'), seat = [...order()]; S.host.append(box);
  const hop = (by) => { cur = seat[(seat.indexOf(cur) + by + seat.length) % seat.length]; S.audio.play('tab'); draw(); };
  const tabs = seat.map((x) => h('button.st-tab', { type: 'button', tabindex: -1, 'aria-label': SHOPS[x].name, onclick: () => { cur = x; draw(); } })), tray = h('div.st-tabs', tabs);
  function shot() { S.cam.to(SHOTS[cur] ? cur : 'over', .6); S.light.focus(S.town.chunks.get(cur) || null); const p = S.town.spot(cur); S.folk.focus(p.x, p.z, false); }

  function draw(move = true) {
    const { d } = S.state, s = SHOPS[cur], lv = d.street.shops[cur] || 0, b = d.street.build.find((x) => x.k === 'shop' && x.id === cur), r = canBuy(d, 'shop:' + cur), to = Math.min(3, lv + 1), top = lv >= 3, tier3 = lv === 2, name = RELICS[s.relic].name; tabs.forEach((t, i) => t.setAttribute('aria-selected', String(seat[i] === cur)));
    const got = gives(cur, to), note = cur === 'garage' && to === 2 ? [h('p.sp-note', icon('garage'), L('车位宽敞了，口袋再多两格', 'More room to work. Two more pocket spaces.'))] : [];
    const body = [
      h('div.sp-lv', bricks(lv, 3, !!b), h('span', b ? L('正在盖', 'Under construction') : top ? L('齐了', 'Complete') : lv ? L(`${lv} 级`, `Level ${lv}`) : L('还关着门', 'Shuttered'))), h('p.sp-say', BLURB[cur]),
      got.length || note.length ? h('div.sp-gift', h('h3', lv ? L('修好以后送你', 'Fix it and get') : L('开张以后送你', 'Open it and get')), note, got.map((g) => h('div.sp-g' + (ready('kit', g.id) ? '' : '.soon'), pic(g.id), h('span', h('b', g.name), h('small', g.does))))) : null,
      tier3 && !b ? h('div.sp-need', h('span.sp-sil', pic(s.relic)), h('span', h('small', L('还差一样东西', 'One thing missing')), h('b', name))) : null,
    ];
    let foot = null; if (b) foot = h('p.sp-foot.busy', L('正在盖，你出门的时候它不停。', "Under construction. It won't stop while you're out.")); else if (!top && !tier3) {
      const low = r.ok ? L('下一单回来揭幕', 'Opens after your next job') : r.why === 'chapter' || r.why === 'soon' ? '' : whyNot(r, d); if (r.why === 'chapter') foot = h('p.sp-foot', L('还没到这一步', 'Not yet')); else if (r.why === 'soon') foot = h('p.sp-foot', L('木工还在画图纸', 'Still on the drawing board')); else foot = payBtn(S, { cls: '.sp-main' + (r.ok ? '' : '.off'), kids: payText(lv ? L('修好二楼', 'Fix it up') : L('开张', 'Open'), r.cost, low), can: () => canBuy(S.state.d, 'shop:' + cur).ok, no: () => S.audio.play('deny'), attrs: { 'data-focus': 'pay', 'aria-disabled': String(!r.ok) }, pay });
    }
    const nav = h('div.sp-nav', h('button.sp-arrow', { type: 'button', 'data-focus': 'prev', 'aria-label': L('左边那家', 'Previous shop'), onclick: () => hop(-1) }, icon('arrow')), h('button.sp-arrow.r', { type: 'button', 'data-focus': 'next', 'aria-label': L('右边那家', 'Next shop'), onclick: () => hop(1) }, icon('arrow')));
    const go = cur === 'garage' ? h('button.btn.teal.sp-in-garage', { type: 'button', 'data-focus': 'in', onclick: () => S.open('base') }, L('进去看看底子', 'Step inside')) : null, sh = sheet({ title: s.name, cls: '.site', onclose: () => S.close(), body: [...body, go], foot: h('footer.sp-bar', foot, nav) }); fill(box, tray, sh.el);
    off?.(); off = focus.scope(sh.el, { start: () => box.querySelector('[data-focus=pay]:not(.off)') || box.querySelector('[data-focus=next]'), back: () => S.close(), tabs }); if (move) shot();
  }
  function pay() { const r = S.buy('shop', cur, 0); if (!r.ok) { draw(false); return; } S.state.flushNow?.(); const at = cur; draw(false); setTimeout(() => { if (S.page === 'site' && at === cur && S.pane === self) S.close(); }, 1200); }
  const self = { el: box, refresh: () => draw(false), get id() { return cur; }, show: (x) => { cur = x; draw(); }, dispose() { off?.(); box.remove(); } }; draw(); return self;
}
