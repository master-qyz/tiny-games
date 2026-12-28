// 广场：布告栏上能买的摆设。点一样 → 街上先摆出来看，底下一条选位置（A / B / C）再按住付；买过的折在下面，挪地方不要钱。
import { h, fill, money } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { PLAZA, PLAZA_BUY } from '../../data/street.js';
import { canBuy } from '../../game/eco.js';
import { move, offers } from '../../game/street.js';
import { icon } from '../../ui/icons.js';
import { payBtn, payText, sheet, whyNot } from './parts.js';

/** 摆上以后街上会多什么 */
const WHAT = {
  lamp: L('三盏路灯，两丛花', 'Three lamps and two flower beds'), chess: L('两位大爷，一盘永远下不完的棋', 'Two grandpas and one endless game'), grill: L('香味能飘到街口', 'You can smell it from the corner'), line: L('床单和鸽子，风一吹就动', 'Sheets, pigeons and a breeze'), lantern: L('天一黑，整条街都是暖的', 'Warm light over the whole street'),
  candy: L('一根签子六颗，小孩排队', 'Six on a stick. Kids will queue'), toycar: L('投币会晃，小孩不肯下来', 'Drop a coin, it wobbles. Kids never leave'), tree: L('树底下坐一圈人', 'A ring of neighbours under the tree'), teatable: L('三张桌子，一壶茶坐一下午', 'Three tables, one pot, all afternoon'), dance: L('音响一响，阿姨们就来', 'Hit play and the aunties appear'),
};
const ABC = ['A', 'B', 'C'];

export function mountPlaza(S, { id = null } = {}) {
  let cur = null, at = 0, off = null, list = null; const box = h('div.sp-wrap'), { d: d0 } = S.state; S.host.append(box); if (id && PLAZA_BUY.includes(id)) { cur = id; at = d0.street.plaza[id]?.at || 0; }
  const swap = (el, start, back) => { off?.(); off = null; fill(box, el); off = focus.scope(el, { start, back }); };

  /** 名单：能买的在上，买过的在下 */
  function names() {
    cur = null; S.town.unpreview(); S.dress('panel'); S.cam.to('board', .6); const { d } = S.state, on = offers(d).filter((o) => o.kind === 'plaza'), have = PLAZA_BUY.filter((k) => d.street.plaza[k] && PLAZA[k].spots > 1), done = PLAZA_BUY.length - PLAZA_BUY.filter((k) => !d.street.plaza[k]).length;
    const row = (o) => h('button.sp-row' + (o.state === 'can' ? '' : '.poor'), { type: 'button', 'data-focus': 'pl-' + o.id, onclick: () => pick(o.id) }, h('span.sp-rt', h('b', PLAZA[o.id].name), h('small', WHAT[o.id])), o.state === 'here' ? h('em', L('正在摆', 'On its way')) : h('span.sp-price.num', money(o.cost))), old = (k) => h('button.sp-row.have', { type: 'button', 'data-focus': 'mv-' + k, onclick: () => pick(k) }, h('span.sp-rt', h('b', PLAZA[k].name)), h('em', L('换个位置', 'Move it')));
    const body = [on.length ? on.map(row) : h('p.sp-say', L('这一章的都摆上了。', 'Everything for now is up.')), have.length ? h('details.sp-more', { open: !on.length }, h('summary', { tabindex: 0, 'data-focus': 'more' }, L(`已经摆上的 ${have.length}`, `Already out: ${have.length}`)), have.map(old)) : null], sh = sheet({ title: L('布告栏', 'Notice Board'), side: h('span.sp-side.num', `${done}/${PLAZA_BUY.length}`), cls: '.plaza', onclose: () => S.close(), body }); list = sh;
    swap(sh.el, () => sh.el.querySelector('.sp-row:not(.poor)') || sh.el.querySelector('.sp-row') || sh.shut, () => S.close());
  }
  /** 挑位置：总览 + 底下一条 */
  function pick(k) {
    cur = k; const { d } = S.state, own = d.street.plaza[k], b = d.street.build.find((x) => x.k === 'plaza' && x.id === k); at = own?.at ?? b?.at ?? 0; if (b) { S.audio.play('deny'); return; } S.audio.play('tab'); S.dress('bar'); S.cam.to('over', .6); show(at, true);
  }
  function show(n, first = false) {
    at = n; const { d } = S.state, own = d.street.plaza[cur], key = 'plaza:' + cur, r = canBuy(d, key), moved = own && own.at !== n; S.town.preview(cur, n); if (!first) S.audio.play('drop', { vol: .5 }); const q = S.town.chunks.get('preview')?.picks?.[0]?.box; if (q) S.cam.peek((q.min.x + q.max.x) / 2, (q.min.z + q.max.z) / 2); if (q) S.folk.crowd('look', { where: [(q.min.x + q.max.x) / 2, (q.min.z + q.max.z) / 2], radius: 5, secs: 1 });
    const spots = ABC.slice(0, PLAZA[cur].spots).map((c, i) => h('button.sp-abc' + (i === n ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(i === n), 'data-focus': 'at' + i, 'aria-label': L(`位置 ${c}`, `Spot ${c}`), onclick: () => show(i) }, c));
    const main = own ? h('button.btn.gold.sp-pay', { type: 'button', 'data-focus': 'pay', disabled: !moved, onclick: () => { move(S.state, cur, at); S.audio.play('land'); S.state.touch(); done(); } }, L('就放这儿', 'Put it here')) : payBtn(S, { cls: r.ok ? '' : '.off', kids: payText(L('买下', 'Buy'), r.cost, r.ok ? L('下一单回来就摆好', 'Up after your next job') : whyNot(r, d)), can: () => canBuy(S.state.d, key).ok, no: () => S.audio.play('deny'), attrs: { 'data-focus': 'pay', 'aria-disabled': String(!r.ok) }, pay: () => { if (S.buy('plaza', cur, at).ok) S.close(); else show(at, true); } });
    const el = h('section.sp.paper.plot', { 'aria-label': PLAZA[cur].name }, h('b.plot-n', PLAZA[cur].name), h('div.plot-at', { role: 'radiogroup', 'aria-label': L('放哪儿', 'Where') }, spots), main, h('button.btn.ghost.sp-no', { type: 'button', 'data-focus': 'no', onclick: names }, L('算了', 'Never mind'))); swap(el, () => el.querySelector(first ? '[data-focus=pay]' : `[data-focus=at${n}]`), names); if (!first) S.focusTo(el.querySelector(`[data-focus=at${n}]`));
  }
  const done = () => { Object.assign(S.live.street.plaza, JSON.parse(JSON.stringify(S.state.d.street.plaza))); const k = cur, n = at; S.close(); S.town.swap(k, n).then(() => S.town.commit(k, { pop: .45 })); };
  const self = { el: box, get pan() { return !!cur; }, refresh() { if (!cur) names(); }, get id() { return cur; }, get list() { return list; }, dispose() { off?.(); box.remove(); } }; cur ? pick(cur) : names(); return self;
}
