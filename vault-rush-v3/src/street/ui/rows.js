// 升级条目：装备、货车、老街共用的一张票据，左边是东西，右边是可以撕下来的票根（价格按钮）。第二版 hub/rows.js 搬来的，字改成双语，数从 model.next 拿。
import { h, money, clamp, fill } from '../../core/util.js';
import { L } from '../../i18n.js';
import { GEAR } from '../../data/gear.js';
import { icon } from '../../ui/icons.js';
import { pips, setPips, effParts, kick, stampMark } from '../../ui/widgets.js';
import { canBuy, next, runsText, whyNot } from './model.js';
import { heavy, holdText, press } from './fx.js';

/** 票根。sync({ cost, have, fmt, max, label, runs, owned, wait }) 刷新；wait：现在买不了的理由（正在盖、工匠忙着），写在价钱下面 */
export function priceButton(onclick, attrs = {}, U = null) {
  const go = () => onclick(el), bar = h('i.pb-fill'), top = h('span.pb-top'), price = h('b.num'), low = h('span.pb-low'), el = h('button.pb', { type: 'button', ...attrs, onclick: (e) => press.click(el, e, go, !!U?.S.okDown()), onpointerdown: (e) => press.down(el, e, go), onpointerup: () => press.up(el), onpointercancel: () => press.up(el) }, bar, h('i.pb-hold'), top, price, low); let key = '', shown = '';
  el.sync = ({ cost, have, fmt = money, max = false, label = '', name = '', runs = 0, owned = L('已满级', 'Maxed'), wait = '' }) => {
    const can = !max && !wait && have >= cost, big = can && heavy(cost, have), lack = can || max || wait ? '' : fmt(cost - have), far = lack && runs ? runsText(runs) : '', k = [can, big, max, cost, wait, far || label, can || max ? 0 : Math.round((have / cost) * 60), lack].join(); if (k === key) return; key = k;
    el.heavy = big; el.classList.toggle('can', can); el.classList.toggle('heavy', big); el.classList.toggle('max', max); el.classList.toggle('wait', !!wait); el.setAttribute('aria-disabled', String(!can)); bar.style.transform = `scaleX(${can || max || wait ? 0 : clamp(have / cost, 0, 1)})`;
    top.textContent = max || wait ? '' : far || label; const text = max ? owned : wait && !cost ? '' : fmt(cost); if (text !== shown) { price.textContent = text; if (shown) kick(price, 'tick'); shown = text; } // 价格换了就像里程表一样翻上来
    price.hidden = !text; low.textContent = wait || (lack ? L(`还差 ${lack}`, `${lack} short`) : big ? holdText() : ''); low.hidden = !low.textContent; top.hidden = !top.textContent;
    el.setAttribute('aria-label', [name, max ? owned : `${label} ${fmt(cost)}`, wait || low.textContent, far].filter(Boolean).join(L('，', ', ')));
  }; return el;
}
/** 成交：在条目上盖一枚章，盖完自己消失 */
export function stampRow(row, text) { row.querySelector('.rs.done')?.remove(); const s = stampMark(text, '.in.done'); row.append(s); s.addEventListener('animationend', (e) => { if (e.animationName === 'stamp-out') s.remove(); }); }

/** 新点亮的那几颗圆点跳一下 */
const lit = (pip, from, to) => { for (let i = from; i < to; i++) kick(pip.children[i], 'lit'); };
const arrow = () => h('span.arr', { 'aria-hidden': 'true' }), cut = (s) => String(s || '').split(/，|, /);
/** 现在 → 以后：旧的淡、新的大而绿。没变的那段不写；没买过的只写买了有什么 */
/** 两句里都有数字才拆开只亮数字；一句是“还没学”这种就整句换，不然英文会从单词中间切开。拆开的地方落在单词里也整句换 */
function parts(a, b) { const whole = ['', a, b, '']; if (!/\d/.test(a) || !/\d/.test(b)) return whole; const p = effParts(a, b), w = /[a-z]/i; return (w.test(p[0].at(-1) || '') && !a.startsWith(p[0] + ' ')) || (w.test(p[3][0] || '') && !a.endsWith(' ' + p[3])) ? whole : p; }
export function effSay([now, then] = [], { lv = 1, max = false } = {}) {
  if (max || !then) return h('div.eff', now ? h('b.ep.now', now) : null); if (!now) return h('div.eff', h('b.enew', then)); const A = cut(now), B = cut(then); if (now === then) return h('div.eff', h('b.ep.now', now)); void lv;
  return h('div.eff', B.map((y, i) => { if (A[i] === y) return null; if (A[i] == null) return h('span.ep', h('b.enew', '+ ' + y)); const [pre, x, z, post] = parts(A[i], y); return h('span.ep', pre && h('span.ek', pre), x && h('b.ea.num', x), arrow(), h('b.eb.num', z), post && h('span.eu', post)); }));
}
/** 下一次换样。再买一级就换样时整条点亮 */
function lookLine() {
  const tag = h('i'), text = h('b'), el = h('div.row-look', tag, text);
  el.sync = (n) => { const inN = n.newLookIn, hot = inN === 1; el.hidden = !inN; if (!inN) return; tag.textContent = hot ? L('下一级换新样', 'New look next') : L(`再升 ${inN} 级换新样`, `New look in ${inN}`); text.textContent = n.newLook; el.classList.toggle('hot', hot); }; return el;
}
export const soonRow = (pic, name, text) => Object.assign(h('div.row.soon', pic, h('div.row-main', h('div.row-name', name), h('div.row-soon', icon('lock'), text))), { sync() {} });

/** 一行装备或改装。U 是外壳（shell.js） */
export function gearRow(U, id, { verb, first }) {
  const { state } = U, key = 'gear:' + id, g = GEAR[id], tag = h('span.tag.best', { hidden: true }, L('推荐', 'Best buy')), lvl = h('span.row-lv.num'), eff = h('div.row-effs'), pip = g.max <= 14 ? pips(0, g.max) : null, look = lookLine(); if (pip) for (const n of g.at || []) pip.children[n - 1]?.classList.add('di'); // 会换样的那几级，圆点换成大菱形
  const btn = priceButton((b) => U.buy(key, b), { 'data-focus': 'g-' + id, onfocus: () => U.look(id) }, U), el = h('div.row', { 'data-item': id, onpointerdown: () => U.look(id) }, h('div.row-ic', icon(id)), h('div.row-main', h('div.row-name', g.name, lvl, tag), h('div.row-desc', g.desc), eff, look, pip), btn); let last = -1, prev = null;
  el.sync = () => {
    const { d } = state, n = next(d, key), r = canBuy(d, key), max = n.lv >= n.max; if (n.lv !== last) { if (last >= 0) { kick(el, 'bump'); stampRow(el, max ? L('满级', 'Maxed') : L('成交', 'SOLD')); if (pip) lit(pip, last, n.lv); kick(lvl, 'land'); } const show = () => fill(eff, effSay(n.say, { lv: n.lv, max })); last >= 0 && n.lv > last && prev ? U.fx.roll(eff, prev, show) : show(); last = n.lv; prev = n; lvl.textContent = n.lv ? L(`${n.lv} 级`, `Lv. ${n.lv}`) : ''; if (pip) setPips(pip, n.lv); look.sync(n); el.classList.toggle('owned', n.lv > 0); el.classList.toggle('maxed', max); }
    btn.sync({ cost: r.cost ?? n.price, have: d.cash, max, name: g.name, label: n.lv ? verb : first, runs: !max && !r.ok ? U.runsFor((r.cost ?? n.price) - d.cash) : 0, wait: r.ok || r.why === 'cash' || max ? '' : whyNot(r) }); tag.hidden = U.best !== key || max; el.classList.toggle('pick', !tag.hidden);
  }; el.btn = btn; return el;
}
/** 技能：花点数的小票 */
export function pointRow(U, t) {
  const { state } = U, key = 'tal:' + t.id, pip = pips(0, t.max || 5), eff = h('div.row-effs'), lvl = h('span.row-lv.num'), tag = h('span.tag.best', { hidden: true }, L('先学它', 'Learn first')), btn = h('button.pt', { type: 'button', 'data-focus': 't-' + t.id, onclick: (e) => press.click(btn, e, () => U.buy(key, btn), !!U.S.okDown()) }), el = h('div.row.pointrow', { 'data-item': t.id }, h('div.row-ic', icon(t.id)), h('div.row-main', h('div.row-name', t.name, lvl, pip, tag), eff), btn); let last = -1, was = '', prev = null;
  el.sync = () => {
    const n = next(state.d, key), r = canBuy(state.d, key), max = n.lv >= n.max; if (n.lv !== last) { const show = () => fill(eff, effSay(n.say, { lv: n.lv, max })); if (last >= 0) { kick(el, 'bump'); lit(pip, last, n.lv); kick(lvl, 'land'); U.fx.roll(eff, prev, show); } else show(); last = n.lv; prev = n; setPips(pip, n.lv); el.classList.toggle('owned', n.lv > 0); el.classList.toggle('maxed', max); }
    tag.hidden = U.bestTal !== key || max; el.classList.toggle('pick', !tag.hidden); const k = r.ok + '|' + max; if (k === was) return; was = k; btn.classList.toggle('can', r.ok); btn.classList.toggle('max', max); btn.setAttribute('aria-disabled', String(!r.ok)); fill(btn, max ? [icon('check'), h('span', L('学满', 'Max'))] : [icon('plus'), h('span', L('1 点', '1 point'))]); btn.setAttribute('aria-label', max ? L(`${t.name}，学满了`, `${t.name}, maxed`) : L(`${t.name}，要 1 点技能`, `${t.name}, costs 1 skill point`));
  }; el.btn = btn; return el;
}
