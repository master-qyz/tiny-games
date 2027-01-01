// 新解锁的大卡：店开张送的道具和伙计、开了新银行。一样一行，说清能干什么、代价是什么，按“带上它”当场装进口袋。
// 口袋满了，按钮上直接写清要换下谁，按一下就换；不想换就“先放着”，以后在道具页随时能换。
import { h, fill, money } from '../../core/util.js';
import { L, plural } from '../../i18n.js';
import { SPECIALS } from '../../data/special.js';
import { PLAZA, SHOPS } from '../../data/street.js';
import { CREW, ITEMS, TEXT } from '../../data/kit.js';
import { banks } from '../../data/places.js';
import { ready } from '../../data/ready.js';
import { canAdd, fix, nameOf, owned, put, saveKit, sizeOf, take } from '../../game/kit.js';
import { icon } from '../../ui/icons.js';
import { bankImage } from '../../ui/bankart.js';
import { hueOf, pic } from '../../ui/kit/panel.js';
import { swapped, undo } from '../../ui/kit/swap.js';
import { kick } from '../../ui/widgets.js';
import { backfill, looked, told } from './found.js';
import { next } from './model.js';

const mine = (d) => fix(d, d.kit.sets[d.kit.cur]), has = (k, id) => k.items.includes(id) || k.crew.includes(id) || k.seat === id;
/** 带上 id，谁得下来：{ kit 换好的口袋, drop:[被换下来的] } | null 怎么换都放不下。规矩要求换的先换；还不够就挑最少的几样拿，一样多就拿占格最少的 */
export function bring(d, k, id) {
  const all = [...k.crew, ...k.items]; let best = null;
  for (let m = 0; m < 1 << all.length; m++) {
    const out = all.filter((_, i) => m >> i & 1); if (best && out.length > best.n) continue; const r = canAdd(d, out.reduce(take, k), id); if (!r.ok) continue;
    const drop = [...out, ...r.drop], n = drop.length, s = drop.reduce((a, q) => a + sizeOf(q), 0); if (!best || n < best.n || (n === best.n && s < best.s)) best = { n, s, kit: put(out.reduce(take, k), id, d), drop };
  } return best && { kit: best.kit, drop: best.drop };
}
/** 这次回街新开的店：[{ shop, from, to, ids:[送的道具、伙计] }]。东西只列已经做好、真的到手了的；什么都没送的也有一张，写长期好处。
 *  特殊地点头一回得手带回来的道具也算一张：{ place, ids }，没带回东西就没有 */
export function gifts(d, unveils = []) {
  const o = owned(d), got = [...o.items, ...o.crew], src = (id) => (ITEMS[id] || CREW[id]).from; return unveils.filter((x) => x.k === 'shop' && SHOPS[x.id]).map((x) => ({ shop: x.id, from: x.from | 0, to: x.to, ids: got.filter((id) => { const [s, lv] = src(id); return s === x.id && lv > (x.from | 0) && lv <= x.to; }) }))
    .concat(unveils.filter((x) => x.k === 'plaza' && PLAZA[x.id]?.gift).map((x) => ({ place: PLAZA[x.id].gift, ids: got.filter((id) => src(id)[0] === PLAZA[x.id].gift) })).filter((x) => x.ids.length));
}

/** 店里送的那张。done 关掉以后叫 */
export function giftCard(S, g, done) {
  const { state, audio, ui } = S, d = state.d, s = SHOPS[g.shop], rows = g.ids.map(row); backfill(d, g.ids); told(d, g.ids); state.touch(); let close = null;
  function row(id) {
    const b = h('button.btn.gold', { type: 'button', 'data-focus': 'bring-' + id, onclick: () => tap() }), el = h('div.ul-row', { 'data-item': id, style: { '--hue': hueOf(id) } }, h('span.ul-pic', pic(id)), h('div.ul-main', h('div.ul-name', h('b', nameOf(id)), h('i', id in CREW ? L('来帮忙的伙计', 'Crew member') : L(`占 ${sizeOf(id)} 格`, sizeOf(id) === 1 ? '1 slot' : `${sizeOf(id)} slots`))), h('p', TEXT[id].does), TEXT[id].cost ? h('p.ul-cost', icon('minus'), TEXT[id].cost) : null), b);
    el.sync = () => { const k = mine(d), on = has(k, id), r = on ? null : bring(d, k, id); el.classList.toggle('on', on); b.classList.toggle('gold', !on); b.classList.toggle('ghost', on); b.disabled = !on && !r; fill(b, on ? [icon('check'), L('带上了', 'Packed')] : r?.drop.length ? h('span.two', L('带上它', 'Bring it'), h('small', L(`换下${r.drop.map(nameOf).join('、')}`, `Swaps out ${r.drop.map(nameOf).join(', ')}`))) : L('带上它', 'Bring it')); };
    const tap = () => { const k = mine(d); if (has(k, id)) saveKit(d, undo(d, k, id).kit); /* 反悔了：换下来的那样也回到原来那格 */ else { const r = bring(d, k, id); if (!r) return; swapped(d, k, id, r.drop); saveKit(d, r.kit); looked(d, id); audio.play('hook'); audio.play('stepdone', { delay: .1 }); kick(el, 'got'); } state.touch(); S.live.kit = JSON.parse(JSON.stringify(d.kit)); for (const x of rows) x.sync(); S.indoor?.sync(d); S.hud?.showKit(); };
    return el;
  }
  const boon = g.place ? null : next(d, 'shop:' + g.shop).say?.[0]; for (const r of rows) r.sync(); close = ui.modal({ title: g.place ? L(`${SPECIALS[g.place].name}，得手了`, `${SPECIALS[g.place].name}: cleaned out`) : g.from ? L(`${s.name}翻新好了`, `${s.name} got better`) : L(`${s.name}开张了`, `${s.name} is open`), cls: 'unlock', body: h('div', boon ? h('div.ul-boon', icon('up'), h('div', h('small', L('从今以后', 'From now on')), h('b', boon))) : null, rows.length ? h('p.ul-say', g.place ? L('从那儿带回来的，带上试试', 'You brought this back. Try it out') : L('街坊送你的新家伙，带上试试', 'New toys from the neighbors. Try them out')) : null, rows), start: () => rows[0]?.querySelector('.btn'), buttons: [{ text: L('好了', 'Done') }], onclose: done }); kick(ui.modals.lastChild?.firstChild, 'burst'); audio.play('unlock'); return close;
}
/** 手上多了几样道具、一直没跟他说过（多半是旧存档第一次打开新版）：列出来，说清各自干什么，带他去道具页。ids 最多列四样（矮屏两样），多的说个数 */
export function foundCard(S, ids, done) {
  const { state, audio, ui } = S, few = ids.slice(0, innerHeight < 640 ? 2 : 4) /* 小屏四样一屏放不下，标题会被顶出去 */, more = ids.length - few.length; told(state.d, ids); state.touch(); audio.play('unlock');
  const shut = ui.modal({ title: L('你有新道具了', 'You have new gadgets'), cls: 'unlock', onclose: done, buttons: [{ text: L('去看看', 'Show me'), focus: true, act: () => { setTimeout(() => S.open('kit', { id: ids[0] }), 0); } }, { text: L('等会儿再说', 'Later'), kind: 'ghost' }],
    body: h('div', h('p.ul-say', L('都放在道具页了。带上才用得上，随时能换，不花钱', "They're on the Gadgets page. Pack one to use it. Swap any time, free")), few.map((id) => h('div.ul-row.plain.toy', { style: { '--hue': hueOf(id) } }, h('span.ul-pic', pic(id)), h('div.ul-main', h('div.ul-name', h('b', nameOf(id))), h('p', TEXT[id].does)))), more > 0 ? h('p.ul-say', L(`还有 ${more} 样，道具页上标着“新”`, `${more} more, marked New on the page`)) : null) }); kick(ui.modals.lastChild?.firstChild, 'burst'); return shut;
}
/** 从上一版存档过来的：装备改成一级一级升了，退了多少钱、补了几点技能点。back 退的钱，pts 现在能用的点数 */
export function upCard(S, { back = 0, pts = 0 }, done) {
  const { ui, audio } = S; audio.play('unlock'); const line = (ic, b, p) => h('div.ul-row.plain', h('span.ul-pic', icon(ic)), h('div.ul-main', h('div.ul-name', h('b', b)), h('p', p)));
  const shut = ui.modal({ title: L('装备改了，升起来更痛快', 'Gear works a new way'), cls: 'unlock', onclose: done, buttons: [{ text: L('去看看', 'Show me'), focus: true }], body: h('div', h('p.ul-say', L('背包、手套、车厢这些，现在一级一级往上升，每升一级都写清楚多了什么', 'Backpack, gloves, cargo bay: each one now goes up level by level, and every level says what you get')),
    back > 0 ? line('cash', L(`多出来的钱退给你 ${money(back)}`, `${money(back)} back in your pocket`), L('在左上角，随便花', 'Top left. Spend it how you like')) : null, pts > 0 ? line('tab_skill', L(`补给你 ${pts} 点技能点`, `${plural(pts, 'skill point')} for you`), L('去“技能”学，学了马上有用', 'Use them on the Skills page. They work right away')) : null) }); kick(ui.modals.lastChild?.firstChild, 'burst'); return shut;
}
// 真弹出来才销掉记号，排队时退出下次还能看。
export function payCard(S, done) {
  const { state, ui } = S;
  const shut = ui.modal({ cls:'unlock', title:L('猫老板贴了张条','A note from the Boss'), body:h('p.ul-say',L('收货的换人了，以后车上多少就拿多少。','We’ve got a new buyer. From now on, you keep every dollar you bring home.')), buttons:[{ text:L('知道了','Got It'), focus:true }], onclose:done });
  delete state.d.seen['up:cash']; state.touch(); return shut;
}
/** 开了新银行那张 */
export function bankCard(S, ch, done) {
  const b = banks().find((x) => x.chapter === ch); if (!b || !ready('place', b.id)) return null; const { ui, audio } = S; audio.play('unlock');
  const shut = ui.modal({ title: L('新银行开放了', 'A new bank is open'), cls: 'unlock', onclose: done, buttons: [{ text: L('去看看', 'Show me'), focus: true, act: () => { setTimeout(() => S.open('job', { id: b.id }), 0); } }, { text: L('等会儿再说', 'Later'), kind: 'ghost' }],
    body: h('div', h('div.ul-bank', { style: { backgroundImage: `url(${bankImage(b.id, false, 640, 300)})` } }, h('b', b.name)), h('p.ul-say', L('货更值钱，保安也更多。街上能修的也多了几处', 'Better loot, more guards. More of the street can be fixed too'))) }); kick(ui.modals.lastChild?.firstChild, 'burst'); return shut;
}
