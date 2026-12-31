// “下一步”：顶栏下面常驻的一条票据。图标 + 一句话 + 进度 + “去看看”，读 model.js 的 todo（game/goal.js 的主目标，前面会插“有技能点先用掉”“不耽误的先升一级”），永远只有一条。
// 做完打勾、盖一下、飞走，再滑下来一条新的。正打勾的时候先不换，换的时候按那一刻的存档再取一次。
import { h, money } from '../../core/util.js';
import { L } from '../../i18n.js';
import { icon } from '../../ui/icons.js';
import { bar, kick } from '../../ui/widgets.js';
import { follow } from './guide.js';
import { canBuy, done, todo } from './model.js';

/** 打勾停几秒、飞出去几秒 */
const DONE = 1.05, OUT = .3;
/** 面板右边剩的地方比这还窄（小屏手机横着、又让开刘海）：图标收起来，按钮只留箭头，字才放得下 */
const TINY = 270;
const iconOf = (g) => (g.id === 'big' || g.id === 'cat' ? 'tab_trophy' : g.id === 'lamps' ? 'lantern' : 'tab_' + g.go.page), tail = (key) => String(key || '').split(':').at(-1);
let last = null; // 上一回看见的那条 { seed 哪个存档, id, g }：干完一单回来，才知道哪一条做完了

/** U 是外壳。el 塞进顶栏底下；busy = 正在打勾、换条 */
export function mountGoal(S, U) {
  const ic = h('span.goal-ic'), text = h('b.goal-t'), b = bar('.fat'), num = h('i.num'), gain = h('small'), sub = h('span.goal-s', b, num, gain), go = h('span.goal-go'), el = h('button.goal', { type: 'button', 'data-focus': 'goal', hidden: true, onclick: () => act() }, h('span.goal-k', { 'data-k': L('下一步', 'Next') }), ic, h('span.goal-m', text, sub), go, h('span.goal-ok', icon('check'))); let g = null, phase = '', t = 0, want = null, shown = null, look = 0, wide = 0; // wide：上回量的时候多宽。面板滑进滑出，它要过一会儿才停稳

  function paint(x) {
    if (g?.id !== x.id || !ic.firstChild) ic.replaceChildren(icon(iconOf(x))); g = x; el.dataset.goal = x.id; text.textContent = x.text; const n = x.unit === 'cash' || x.need > 1; b.hidden = num.hidden = !n;
    const s = !n ? '' : x.unit === 'cash' ? `${money(x.have)} / ${money(x.need)}` : `${x.have} / ${x.need}`; if (n) b.set(x.need ? x.have / x.need : 0); if (s && num.textContent && s !== num.textContent && !phase) kick(num, 'tick'); num.textContent = s; const less = lack(x); el.classList.toggle('lack', !!less); gain.textContent = less || x.reward || ''; label(); snug();
  }
  /** 按下去去哪。买不起、工匠忙着：先带去看一眼，已经在那一页了就叫人去干活；该干的都站在跟前了，就把那个键晃一下，不来回绕 */
  function to() {
    if (g.id === 'lamps') return { text: L('看灯墙', 'Lamps'), run: () => S.open('lamps', { id: g.go.key }) };
    const { page, key } = g.go, shop = page !== 'job', wait = shop && key && !canBuy(S.state.d, key).ok, nudge = (n) => () => { if (n) { kick(n, 'nudge'); S.focusTo(n); } };
    if (S.page === 'job' && (wait || (!shop && (!key || S.pane?.card?.place === key)))) return { text: '', run: () => nudge(U.foot.querySelector('.go-btn'))() };
    if (S.page === page && !key && shop) return { text: '', run: () => {} };
    if (S.page === page && wait) return { text: L('去干一单', 'Do a job'), run: () => S.open('job') };
    if (S.page === page && key && U.item === tail(key)) return { text: '', run: () => { const r = U.reveal(tail(key)); nudge(r?.querySelector('.pb.can, .pt'))(); } };
    return { text: L('去看看', 'Show me'), run: () => { S.open(page, key ? { id: tail(key) } : {}); } };
  }
  /** 数个数的目标（再修几处），眼下这一处钱还不够：把还差多少说出来 */
  const lack = (x) => { const k = x.id !== 'lamps' && x.unit !== 'cash' && x.go.page !== 'job' && x.go.key, r = k && canBuy(S.state.d, k); return r && r.why === 'cash' ? L(`这一处还差 ${money(r.cost - S.state.d.cash)}`, `${money(r.cost - S.state.d.cash)} short for the next one`) : ''; };
  function label() { const s = to().text; if (s === shown) return; shown = s; go.textContent = s; go.hidden = !s; }
  /** 放不下就整样收起来，不留半截：平时收好处那句；写着“还差多少”的时候收进度条，数字和差多少留下 */
  function snug() { if (el.hidden) return; const c = el.classList, over = () => gain.scrollWidth > gain.clientWidth + 1; c.remove('snug', 'slim'); if (!over()) return; if (c.contains('lack')) { c.add('slim'); if (!over()) return; c.remove('slim'); } c.add('snug'); }
  function act() { if (!g || phase) return; S.audio.play('click'); to().run(); label(); }
  /** 露出来：第一次出现时，如果上一条已经做完了，先给旧的那条打勾 */
  function sync() {
    const on = S.mode === 'free'; if (el.hidden === on) { el.hidden = !on; if (on) kick(el, 'in'); snug(); } if (!on) return; const { d } = S.state, x = follow(U.guide?.now?.id, d) || todo(d); // 所有页面写同一句；手指正指着“出发”、道具页的时候跟着它，不同时说两件事
    if (!g) { const old = last?.seed === d.seed ? last.g : d.stat.runs === 1 ? { ...todo({ ...d, stat: { ...d.stat, runs: 0 } }), have: 1 } : null; paint(old && old.id !== x.id && !x.extra && done(d, old) ? { ...old, have: old.need } : x); }
    want = x; if (phase) return; if (done(d, g)) { phase = 'done'; t = 0; b.set(1); go.hidden = true; el.classList.add('done'); S.audio.play('stepdone', { delay: .25 }); } else { if (x.id !== g.id) { shown = null; kick(el, 'in'); } paint(x); } last = { seed: d.seed, g: x };
  }
  const sizes = S.engine.coarse && globalThis.ResizeObserver ? new ResizeObserver(([e]) => { if (wide !== e.contentRect.width) { wide = e.contentRect.width; snug(); } }) : null;
  sizes?.observe(el);
  function update(dt) {
    if (el.hidden) return; if (!phase) { if ((look -= dt) <= 0) { look = .15; label(); if (sizes) return; const w = el.offsetWidth; if (w !== wide) { wide = w; snug(); } } return; } t += dt;
    if (phase === 'done' && t >= DONE) { phase = 'out'; t = 0; el.classList.add('fly'); } else if (phase === 'out' && t >= OUT) { phase = ''; shown = null; el.classList.remove('done', 'fly'); num.textContent = ''; paint(want); last = { seed: S.state.d.seed, g: want }; kick(el, 'in'); S.audio.play('tab', { vol: .6 }); sync(); }
  }
  return { el, sync, update, dispose() { sizes?.disconnect(); }, get busy() { return !!phase; }, /** 占掉顶栏下面多高 */ get h() { return el.hidden ? 0 : el.offsetTop + el.offsetHeight; }, place(x, room) { el.style.setProperty('--gx', Math.round(x) + 'px'); el.classList.toggle('tiny', room < TINY); snug(); } };
}
