// 手把手：第一次回街带着走几步，以后每样新东西第一次用得上时再补一条。一次只亮一样，其余压暗，一只手指着真按钮点。
// 压暗的那层不吃点击：想点哪儿都行。点到亮框外面，暗的马上撤、手指还在；再按一个别的按钮就当这一步过了。自己先买了、先用了，也算过。
// 指着哪一样是定死的（推荐的那样），不跟着玩家的手跑；手指、鼠标按着的时候不重瞄、不滚动；一步只在刚开始时把那一行滚出来一次——不然列表会从手底下滚走，买错东西。
// 教过没有记在 d.seen['guide:…'] = 第几单教的。第一次回街才挂上 'guide:on'；从旧版升上来的存档也挂，只补技能、买装备两步（'guide:old' = 当时的装备级数 + 1）。
import { h, clamp, money } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { L } from '../../i18n.js';
import { SHOPS, SHOP_IDS } from '../../data/street.js';
import { points, spent } from '../../game/level.js';
import { canAdd, fix, owned } from '../../game/kit.js';
import { shopLv } from '../../game/progress.js';
import { advise, canBuy, goal, jobsTo, next, pageOf, pickGear, pieces, runsText, todo } from './model.js';
import { prefs } from '../../core/prefs.js';
import { kick } from '../../ui/widgets.js';

/** trip 第一趟回来最多教几样、以后每趟几样；rest 买完让人看够，隔几秒再指下一样，show 换了新样、要看它演完；turn 翻页的动画走完再指；look 多久重新量一次位置；off 按了别的几个按钮就算过；quiet 手停下来几秒以后才许滚动列表；seat 刚指过去这几秒里，页面重排把它顶走了再摆一次；mid 离正中多远（占列表高度几成）就要滚；kit 道具页那句停几秒 */
const G = { trip: [3, 1], rest: 1.3, show: 2.9, turn: .4, look: .1, off: 2, quiet: .9, seat: .8, mid: .2, kit: 9 };
/** two 第一趟的第二件装备；more 钱还够买推荐的：只亮框、不压暗 */
// 第二次回街刚拿到新道具，先教怎么看。修得起店时，小票和看完道具后的“下一步”仍会指去修店。
const K = (id) => 'guide:' + id, STEPS = ['buy', 'two', 'skill', 'kit', 'shop', 'more', 'go'], OLD = ['skill', 'buy'], FREE = ['two', 'more', 'go'];

/** 第一家店：开了、正在盖的都算 */
const shopped = (d) => SHOP_IDS.some((id) => id !== 'garage' && id !== 'noodle' && (shopLv(d, id) || d.street.build.some((b) => b.id === id)));
/** 自己已经会了的，不用再教 */
const known = { buy: (d) => pieces(d) >= (d.seen[K('old')] || 1), two: (d) => d.stat.runs > 1 || pieces(d) > 1, shop: shopped, skill: (d) => spent(d) > 0 && !points(d), more: (d) => d.stat.runs > 1, kit: () => false, go: (d) => d.stat.runs > 1 };
/** “下一步”正写着再买哪一件 */
const upgrade = (d) => { const t = todo(d); return t.extra && t.id.startsWith('up:') ? { key: t.go.key, why: t.reward } : null; };
/** 现在教得了吗。教得了就说清楚：教哪一样、在哪一页 */
const can = {
  buy: (d) => { const a = d.seen[K('old')] ? pickGear(d) : advise(d, 'gear')[0]; return a?.ok ? a : null; },
  two: (d) => (pieces(d) === 1 ? upgrade(d) : null), more: upgrade,
  shop: (d) => { const a = advise(d, 'shop').find((x) => x.ok && !['shop:garage', 'shop:noodle'].includes(x.key)); return a || null; },
  skill: (d) => { const a = points(d) ? advise(d, 'tal')[0] : null; return a?.ok ? a : null; },
  kit: (d) => (d.stat.runs > 1 && owned(d).items.length ? { key: 'kit:', why: '' } : null),
  go: (d) => (d.stat.runs === 1 ? { key: 'job:', why: '' } : null),
};
/** 该教哪一样：{ id, key, why } | null。纯函数，只看存档。钱还够买推荐的，就先指着它，买不动了再叫人出发 */
export function lesson(d) {
  const s = d.seen, no = d.stat.runs; if (!s[K('on')]) return null; const list = s[K('old')] ? OLD : STEPS, left = list.filter((id) => !s[K(id)] && !known[id](d)), full = list.filter((id) => !FREE.includes(id) && s[K(id)] === no).length >= G.trip[no > 1 && !s[K('old')] ? 1 : 0];
  for (const id of left) { if (full && !FREE.includes(id)) continue; const a = can[id](d); if (a) return { id, key: a.key, why: a.why }; } return null;
}
/** 回街开始逛的时候叫：第一次回来挂上记号；旧版升上来的也挂 */
export function begin(d) { const s = d.seen; if (s['up:new'] && !s[K('on')]) { s[K('on')] = 1; s[K('old')] = pieces(d) + 1; } if (d.stat.runs === 1 && !s[K('on')]) s[K('on')] = 1; }
const mark = (d, id) => { d.seen[K(id)] ||= d.stat.runs || 1; };
/** 手指正指着的那一步，“下一步”那条该跟着写什么；null = 照常写 todo */
export const follow = (id, d) => (id === 'go' ? goal(d, 'skill') : id === 'kit' ? { id: 'kit', text: L('看看带了什么道具', "See which gadgets you're carrying"), have: 0, need: 1, unit: 'n', go: { page: 'kit', key: null }, reward: L('随时能换，不花钱', 'Swap any time, for free'), extra: true, lv: 0 } : null);

/** 手：食指尖在 (20, 3)，朝上。猫爪手套的红袖口 */
const HAND = '<svg viewBox="0 0 48 60"><path d="M14.500 8.500a5.500 5.500 0 0 1 11 0V24l3 .6c1-1.600 4-1.500 5.200.7 1.800-1 4.300 0 4.800 2 2.400-.3 4 1.300 4 3.700v7c0 5-2.500 9-5.500 11H17.500c-2-3-6-8.500-9.800-13.500-2.500-3.600 1.800-7 4.800-4.300l2 2z" fill="#fffaf0" stroke="#3a1d12" stroke-width="2.600" stroke-linejoin="round"/><path d="M28.500 25v6M33.800 26v5.500M38.600 28v5" stroke="#3a1d12" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M15.500 48.500h23a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-23a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z" fill="#ef4a2a" stroke="#3a1d12" stroke-width="2.600"/></svg>';

export function mountGuide(S, U, bar) {
  const { state } = S, dim = h('i.gd-dim'), hand = h('span.gd-hand', { html: '<i></i>' + HAND }), title = h('b'), why = h('span'), tip = h('div.gd-tip', { role: 'status' }, title, why), el = h('div.guide', { hidden: true, 'aria-live': 'polite' }, dim, hand, tip); U.el.append(el);
  let now = null, soft = 0, wait = .5, tick = 0, spot = null, sig = '', kitT = 0, late = 0, still = 0, page = S.page, held = false, idle = 9, aimed = ''; // late：车库还在搭，等它搭好再指，第一次买下去才看得见猫当场换上；held：手指或鼠标正按着；idle：手停了几秒；aimed：这一步已经滚出来过了
  const on = (node, sel) => node?.querySelector(sel) || null, tabOf = (k) => U.tabs[k];
  const say = (n, t, s, area = null) => ({ n, t, s, area });
  const press = (b, s) => (b.heavy && !prefs.tapHold ? L('按住不放，买下它', 'Hold it down to buy') + (s ? L('。', '. ') + s : '') : s);
  /** 装备、货车里的某一件：不在那一页就指页签，在了就指那一行右边的票根 */
  function gear(l, t0, s0, t1) {
    const { page: k, item: id } = pageOf(l.key), b = S.page === k && on(U.body, `[data-item="${id}"] .pb.can`), n = next(state.d, l.key), q = advise(state.d, 'gear').find((a) => a.key === l.key); if (!b) return say(tabOf(k), t0(n), s0(n, q));
    return say(b, t1(n), press(b, [q?.why || l.why, q?.gain].filter(Boolean).join(L('。', '. '))), b.closest('.row'));
  }
  const again = (l) => gear(l, (n) => L(`钱还够，再买个${n.name}`, `You can still afford ${n.name}`), (n, q) => q?.gain || '', (n) => (n.lv ? L(`钱还够，${n.name}再升一级`, `Still enough cash. Upgrade ${n.name}`) : L(`钱还够，再买个${n.name}`, `Still enough cash. Get ${n.name}`)));
  /** 这一步现在该指哪个按钮 */
  const AIM = {
    buy: (l) => (state.d.seen[K('old')] ? again(l) : gear(l, () => L('赚到了！先去买件装备', 'You got paid! Go buy some gear'), () => l.why, (n) => L(`赚到了！先买${n.name}`, `You got paid! Buy the ${n.name}`))), two: again, more: again,
    shop(l) { const id = l.key.slice(5), b = S.page === 'street' && on(U.body, `[data-focus="s-${id}"]`); return b ? say(b, L(`修好${SHOPS[id].name}，街坊会帮你`, `Fix up ${SHOPS[id].name}. The neighbors will help you`), press(b, L('干完下一单回来就开张', 'It opens after your next job')), b.closest('.row')) : say(tabOf('street'), L('钱够修一家店了', 'You can afford a shop'), L('修一家店，街坊会帮你', 'Fix up a shop and the neighbors will help')); },
    skill(l) { const id = l.key.slice(4), n = next(state.d, l.key), b = S.page === 'skill' && on(U.body, `[data-focus="t-${id}"]`), p = points(state.d); return b ? say(b, n.lv ? L(`再点一次，${n.name}升到 ${n.lv + 1} 级`, `Tap again for ${n.name} Lv. ${n.lv + 1}`) : L(`点一下，学会${n.name}`, `Tap to learn ${n.name}`), n.lv ? n.gain : l.why, b.closest('.row')) : say(tabOf('skill'), L(`升级了！有 ${p} 点技能点`, `Level up! ${p} skill points to spend`), L('点技能旁的加号，花技能点，不花钱', 'Use the plus button. It costs skill points, no cash')); },
    /** 不教“放下”：唯一的一件照着按就没带上，白跑一趟。有放得下、还没带的就教带上；没有就指着说明卡，讲这是什么、到银行里怎么用 */
    kit() {
      const { d } = state, k = fix(d, d.kit.sets[d.kit.cur]); if (S.page !== 'kit') return say(tabOf('kit'), k.items.length ? L('看看出门带了什么', 'Check your loadout') : L('你有新道具了', 'You have new gadgets'), L('来看看怎么用', 'See how they work'));
      const spare = [...U.body.querySelectorAll('.kp-tile[aria-pressed="false"]')].find((b) => { const r = canAdd(d, k, b.dataset.focus); return r.ok && !r.drop.length; }); if (spare) return say(spare, L('按一下，带上它', 'Tap to pack it'), L('道具格有限，随时能换，不花钱', 'Slots are limited. Swap any time, for free'));
      const card = on(U.body, '.kp-info'); return card && say(card, L('金色底的道具已经带上了', 'Gold tiles mean packed'), L('用法写在这儿。想换就先点一下取出来', 'Read how it works here. Tap a packed gadget to take it out'), card);
    },
    go() {
      const { d } = state, g = goal(d, 'skill'), key = g.go.key, lack = g.need - g.have, short = g.unit === 'cash' && lack > 0, b = S.page === 'job' && on(U.foot, '.go-btn'), up = d.street.build[0], open = up && next(d, `${up.k}:${up.id}`)?.name;
      const s = upgrade(d) ? L('钱还够，出发前也可以再买一样', 'You still have cash. One more buy before you go?') : open ? (up.k === 'shop' && up.to === 1 ? L(`回来的时候，${open}就开张了`, `${open} opens when you get back`) : L(`回来的时候，${open}就修好了`, `${open} will be done when you get back`)) : short ? L(`再攒 ${money(lack)} 就能修${next(d, key)?.name || '店'}，${runsText(jobsTo(d, lack))}`, `${money(lack)} more to fix ${next(d, key)?.name || 'a shop'}. ${runsText(jobsTo(d, lack))}`) : L('钱多了，能买的就更多', 'More money, more to buy');
      return b ? say(b, L('准备好了，出发！', 'All set. Head out!'), s) : say(tabOf('job'), L('再去干一单', 'Go do another job'), s);
    },
  };

  /** 换步、换页以后重新认一次该教什么 */
  function sync() {
    const { d } = state; if (S.mode !== 'free') { now = null; el.hidden = true; return; } if (S.page !== page) { if (now?.id === 'kit' && page === 'kit') mark(d, 'kit'); page = S.page; wait = Math.max(wait, G.turn); aimed = ''; } if (now && known[now.id](d)) mark(d, now.id); // 自己会了
    if (S.wish && S.page && S.page !== S.wish) S.wish = null; // 小票上点了建议过来的：先让他把想买的买了，离开那一页再接着教
    const l = S.wish ? null : lesson(d); if (l?.id !== now?.id || l?.key !== now?.key) { if (now) wait = Math.max(wait, G.rest); soft = l?.id === 'more' ? 1 : 0; sig = aimed = ''; kitT = 0; } now = l; if (!now) { el.hidden = true; spot = null; } tick = 0;
  }
  /** 买成了。换了新样的，等它演完再压暗 */
  function bought(was) { S.wish = null; wait = Math.max(wait, was && (!was.lv || was.newLookIn === 1) ? G.show : G.rest); }
  /** 点到哪儿都看一眼：点到亮框外面，先把暗的撤掉；第二次按别的按钮，这一步就算过了 */
  function onclick(e) {
    if (!now || el.hidden || e.target.closest('.goal')) return; const b = e.target.closest('button'); if (now.id === 'kit' && S.page === 'kit') { pass(); return; }
    if (spot && (spot.area || spot.n).contains(e.target)) { if (!b) kick(spot.n, 'nudge'); return; } if (b) soft++; else soft ||= 1; el.classList.add('soft'); if (soft >= G.off + (now.id === 'more' ? 1 : 0)) { if (now.id === 'go') el.hidden = true; else pass(); }
  }
  function pass() { if (!now) return; if (now.id === 'two') mark(state.d, 'more'); mark(state.d, now.id); state.touch(); sync(); }
  const down = () => { held = true; idle = 0; }, up = (e) => { if (e.type === 'blur' && e.target !== globalThis) return; held = false; idle = 0; }, wheel = () => { idle = 0; };
  U.el.addEventListener('click', onclick, true); U.el.addEventListener('pointerdown', down, true); U.el.addEventListener('wheel', wheel, { passive: true, capture: true }); for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, up, true);

  /** 要亮的那样离列表正中还差多少：露着又在中间附近是 0；已经滚到头、再也滚不动的也是 0。面板里头还有自己会滚的框，就认那个框 */
  function away(n) {
    if (!U.body.contains(n)) return null; let p = n.parentElement; while (p !== U.body && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    const q = boxOf(n), b = boxOf(p), o = boxOf(U.body), top = Math.max(b.top, o.top), low = Math.min(b.bottom, o.bottom), by = q.height > low - top ? q.top - top : (q.top + q.bottom - top - low) / 2; if (q.top >= top + 6 && q.bottom <= low - 10 && Math.abs(by) <= (low - top) * G.mid) return null; // 比列表还高的，对齐上边
    const go = clamp(by, -p.scrollTop, p.scrollHeight - p.clientHeight - p.scrollTop); return Math.abs(go) > 1 ? () => { p.scrollTop += go; } : null;
  }

  const rel = (n, o) => { const q = boxOf(n); return { x: q.left - o.left, y: q.top - o.top, w: q.width, h: q.height }; }, over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  /** 量位置：手从哪边伸过来、气泡摆哪儿。字压不到指着的那样东西；页签、“下一步”那条、写着要紧数字的地方（data-keep）也尽量让开 */
  function place(a) {
    const o = boxOf(U.el), W = o.width, H = o.height, q = rel(a.n, o), r = a.area ? rel(a.area, o) : q, cx = q.x + q.w / 2, cy = q.y + q.h / 2, inner = U.body.contains(a.n) ? rel(U.body, o) : null, tall = W < H; if (q.x + q.w < 8 || q.x > W - 8 || q.y > H - 8) return false; // 面板还没滑进来：先不亮，免得手指在屏幕外头
    if (inner && (Math.min(cy, q.y + 40) < inner.y + 4 || Math.min(cy, q.y + 40) > inner.y + inner.h - 4)) return false; if (inner && Math.min(r.y + r.h, inner.y + inner.h) - Math.max(r.y, inner.y) < Math.min(r.h, inner.h) * .6) return false; const pad = a.area ? 3 : 2, HL = 58; // 滚出去了、只露着一条边，就先不指
    Object.assign(dim.style, { left: r.x - pad + 'px', top: r.y - pad + 'px', width: r.w + pad * 2 + 'px', height: r.h + pad * 2 + 'px' });
    const nav = rel(U.tabs.job.parentElement, o), tab = Object.values(U.tabs).includes(a.n), right = W - (q.x + q.w), low = H - (q.y + q.h), dir = tab && tall ? 'down' : right > 330 ? 'left' : low > 96 ? 'up' : 'down', T = dir === 'left' ? [q.x + q.w - Math.min(18, q.w * .2), cy] : dir === 'up' ? [cx, q.y + q.h * .72] : [cx, q.y + q.h * .3]; hand.dataset.dir = dir; hand.style.transform = `translate(${T[0].toFixed(1)}px, ${T[1].toFixed(1)}px)`;
    const w = tip.offsetWidth, k = tip.offsetHeight, mid = clamp(cx - w / 2, 10, W - w - 10), hd = dir === 'left' ? { x: T[0], y: cy - 24, w: HL, h: 48 } : { x: cx - 24, y: dir === 'up' ? T[1] : T[1] - HL, w: 48, h: HL }, keep = [r, hd, ...(tab && !tall ? [] : [nav]), ...(bar.el.hidden ? [] : [rel(bar.el, o)]), ...[...U.el.querySelectorAll('[data-keep]')].map((n) => rel(n, o))];
    const at = dir === 'left' ? [[T[0] + HL + 14, cy - k / 2], [mid, r.y - k - 14], [mid, r.y + r.h + 14]] : dir === 'up' ? [[mid, r.y - k - 14], [mid, T[1] + HL + 12], [mid, bar.h + 12]] : [[mid, Math.min(r.y, T[1] - HL) - k - 10], [mid, bar.h + 12], [mid, r.y + r.h + 12]]; let best = null;
    for (const [x, y] of at) { const p = { x: clamp(x, 10, W - w - 10), y: clamp(y, 8, H - k - 8), w, h: k }, bad = keep.reduce((n, b) => n + over(p, b), 0); if (!best || bad < best.bad - 40) best = { ...p, bad }; } tip.style.transform = `translate(${best.x.toFixed(1)}px, ${best.y.toFixed(1)}px)`; return true;
  }
  function update(dt) {
    idle += dt; if (!now) return; if (wait > 0) { wait -= dt; el.hidden = true; return; } if (S.going && (late += dt) < 4) { el.hidden = true; return; } if (bar.busy || S.ui.stack.length || S.game.switching || S.hudBusy) { el.hidden = true; return; } if (soft >= G.off && now.id === 'go') return;
    if (held) return; if (now.id === 'kit' && S.page === 'kit' && (kitT += dt) > G.kit) { pass(); return; } if ((tick -= dt) > 0) return; tick = G.look; const a = AIM[now.id](now); if (!a?.n || !a.n.isConnected) { el.hidden = true; return; }
    const s = [now.id, S.page, a.n.dataset.focus, a.t, a.s].join('|'); if (s !== sig) { sig = s; hand.hidden = a.n.classList.contains('kp-info'); title.textContent = a.t; why.textContent = a.s || ''; why.hidden = !a.s; } el.classList.toggle('soft', soft > 0);
    const to = now.id + now.key + S.page + (a.n.dataset.focus || ''), move = (!soft || now.id === 'more') && (to !== aimed || still > 0) ? away(a.area || a.n) : null; if (move && idle < G.quiet) { el.hidden = true; if (to === aimed) still = 0; return; } // 亮之前先把它滚到中间；手还在忙就等他停下来
    if (to !== aimed) { aimed = to; still = G.seat; move?.(); if (!soft || now.id === 'more') S.focusTo(a.n); } else if (still > 0) { still -= G.look; move?.(); } // 一步只摆这一次，刚摆好的那一小会儿里页面又动了就补一下，之后手滚到哪儿都不拉回来
    spot = a; const was = el.hidden; if (was) el.classList.add('snap'); el.hidden = false; if (!place(a)) { el.hidden = true; return; } if (was) { el.classList.remove('in'); void el.offsetWidth; el.classList.remove('snap'); el.classList.add('in'); } // 刚露面直接出现在那儿，不从上一处飞过来
  }
  return {
    sync, update, bought, get now() { return now; }, get on() { return !!now && !el.hidden; }, /** 出发了 */ gone() { if (now?.id === 'go') mark(state.d, 'go'); now = null; el.hidden = true; },
    dispose() { U.el.removeEventListener('click', onclick, true); U.el.removeEventListener('pointerdown', down, true); U.el.removeEventListener('wheel', wheel, { capture: true }); for (const n of ['pointerup', 'pointercancel', 'blur']) removeEventListener(n, up, true); el.remove(); },
  };
}
