// 手把手：第一次回街带着走三步，以后每样新东西第一次用得上时再补一条。一次只亮一样，其余压暗，一只手指着真按钮点。
// 压暗的那层不吃点击：想点哪儿都行。点了别的一下，暗的先撤、手指还在；再点就当这一步过了。自己先买了、先用了，也算过。
// 教过没有记在 d.seen['guide:…'] = 第几单教的。第一次回街才挂上 'guide:on'，老存档没有这个记号，就不演。
import { h, clamp, money } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { L } from '../../i18n.js';
import { SHOPS, SHOP_IDS } from '../../data/street.js';
import { GEAR_IDS } from '../../data/gear.js';
import { points, spent } from '../../game/level.js';
import { fix, owned } from '../../game/kit.js';
import { shopLv } from '../../game/progress.js';
import { advise, canBuy, goal, next, pageOf } from './model.js';
import { prefs } from '../../core/prefs.js';

/** trip 第一趟回来最多教几样、以后每趟几样；rest 买完让人看够，隔几秒再指下一样；turn 翻页的动画走完再指；look 多久重新量一次位置；off 点了别的几下就算过；seat 刚指过去这几秒里，露一半的会滚到中间，之后随玩家自己滚；kit 道具页那句停几秒 */
const G = { trip: [2, 1], rest: 1.3, turn: .4, look: .1, off: 2, seat: .4, kit: 7 };
const K = (id) => 'guide:' + id, STEPS = ['buy', 'shop', 'skill', 'kit', 'go'];

/** 第一家店：开了、正在盖的都算 */
const shopped = (d) => SHOP_IDS.some((id) => id !== 'garage' && id !== 'noodle' && (shopLv(d, id) || d.street.build.some((b) => b.id === id)));
/** 自己已经会了的，不用再教 */
const known = { buy: (d) => GEAR_IDS.some((id) => d.gear[id]), shop: shopped, skill: (d) => spent(d) > 0 && !points(d), kit: () => false, go: (d) => d.stat.runs > 1 };
/** 现在教得了吗。教得了就说清楚：教哪一样、在哪一页 */
const can = {
  buy: (d) => { const a = advise(d, 'gear')[0]; return a?.ok ? a : null; },
  shop: (d) => { const a = advise(d, 'shop').find((x) => x.ok && !['shop:garage', 'shop:noodle'].includes(x.key)); return a || null; },
  skill: (d) => { const a = points(d) ? advise(d, 'tal')[0] : null; return a?.ok ? a : null; },
  kit: (d) => (d.stat.runs > 1 && owned(d).items.length ? { key: 'kit:', why: '' } : null),
  go: (d) => (d.stat.runs === 1 ? { key: 'job:', why: '' } : null),
};
/** 该教哪一样：{ id, key, why } | null。纯函数，只看存档 */
export function lesson(d) {
  const s = d.seen, no = d.stat.runs; if (!s[K('on')]) return null; const left = STEPS.filter((id) => !s[K(id)] && !known[id](d)), today = STEPS.filter((id) => id !== 'go' && s[K(id)] === no).length, full = today >= G.trip[no > 1 ? 1 : 0];
  for (const id of left) { if (full && id !== 'go') continue; const a = can[id](d); if (a) return { id, key: a.key, why: a.why }; } return null;
}
/** 回街开始逛的时候叫：第一次回来挂上记号；自己已经会了的顺手划掉 */
export function begin(d) { const s = d.seen; if (d.stat.runs === 1 && !s[K('on')]) s[K('on')] = 1; }
const mark = (d, id) => { d.seen[K(id)] ||= d.stat.runs; };

/** 手：食指尖在 (20, 3)，朝上。猫爪手套的红袖口 */
const HAND = '<svg viewBox="0 0 48 60"><path d="M14.500 8.500a5.500 5.500 0 0 1 11 0V24l3 .6c1-1.600 4-1.500 5.200.7 1.800-1 4.300 0 4.800 2 2.400-.3 4 1.300 4 3.700v7c0 5-2.500 9-5.500 11H17.500c-2-3-6-8.500-9.800-13.500-2.500-3.600 1.800-7 4.800-4.300l2 2z" fill="#fffaf0" stroke="#3a1d12" stroke-width="2.600" stroke-linejoin="round"/><path d="M28.500 25v6M33.800 26v5.500M38.600 28v5" stroke="#3a1d12" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M15.500 48.500h23a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-23a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z" fill="#ef4a2a" stroke="#3a1d12" stroke-width="2.600"/></svg>';

export function mountGuide(S, U, bar) {
  const { state } = S, dim = h('i.gd-dim'), hand = h('span.gd-hand', { html: '<i></i>' + HAND }), title = h('b'), why = h('span'), tip = h('div.gd-tip', { role: 'status' }, title, why), el = h('div.guide', { hidden: true, 'aria-live': 'polite' }, dim, hand, tip); U.el.append(el);
  let now = null, soft = 0, wait = .5, tick = 0, spot = null, sig = '', kitT = 0, kitOn = '', late = 0, still = 0, page = S.page; // late：车库还在搭，等它搭好再指，第一次买下去才看得见猫当场换上；kitOn：刚教他放下的那一样，再指一次让他带回来
  const on = (node, sel) => node?.querySelector(sel) || null, tabOf = (k) => U.tabs[k];
  const say = (n, t, s, area = null) => ({ n, t, s, area });
  /** 这一步现在该指哪个按钮：不在那一页就指页签，在了就指那一行右边的票根 */
  const AIM = {
    buy(l) {
      const page = pageOf(l.key).page, here = S.page === 'gear' || S.page === 'van', b = here && (on(U.body, `[data-item="${U.item}"] .pb.can`) || on(U.body, '.row.pick .pb.can') || on(U.body, '.pb.can')); if (!b) return say(tabOf(page), L('赚到了！先去买件装备', 'You got paid! Go buy some gear'), l.why);
      const row = b.closest('.row'), id = row.dataset.item, n = next(state.d, 'gear:' + id), q = advise(state.d, 'gear').find((a) => a.key === 'gear:' + id); return say(b, L(`赚到了！先买${n.name}`, `You got paid! Buy the ${n.name}`), press(b, [q?.why || l.why, q?.gain].filter(Boolean).join(L('。', '. '))), row);
    },
    shop(l) { const id = l.key.slice(5), b = S.page === 'street' && on(U.body, `[data-focus="s-${id}"]`); return b ? say(b, L(`修好${SHOPS[id].name}，街坊会帮你`, `Fix up ${SHOPS[id].name}. The neighbors will help you`), press(b, L('干完下一单回来就开张', 'It opens after your next job')), b.closest('.row')) : say(tabOf('street'), L('钱够修一家店了', 'You can afford a shop'), L('修一家店，街坊会帮你', 'Fix up a shop and the neighbors will help')); },
    skill(l) { const id = l.key.slice(4), n = next(state.d, l.key), b = S.page === 'skill' && on(U.body, `[data-focus="t-${id}"]`), p = points(state.d); return b ? say(b, spent(state.d) ? L(`还有 ${p} 点，再学一样`, `${p} left. Learn one more`) : L(`点一下，学会${n.name}`, `Tap to learn ${n.name}`), spent(state.d) ? n.name + L('：', ': ') + l.why : l.why, b.closest('.row')) : say(tabOf('skill'), L(`升级了！有 ${p} 点技能点`, `Level up! ${p} skill points to spend`), L('不花钱，去学一样', 'They cost no money. Go learn something')); },
    kit() {
      if (S.page !== 'kit') { const k = fix(state.d, state.d.kit.sets[state.d.kit.cur]).items.length; return say(tabOf('kit'), k ? L('王婶送的道具已经带上了', "Auntie Wang's gadgets are packed") : L('你有新道具了', 'You have new gadgets'), L('来看看都带了什么', "See what you're carrying")); }
      const one = kitOn && on(U.body, `.kp-tile[data-focus="${kitOn}"]`), off = on(U.body, '.kp-tile[aria-pressed="false"]'), b = one || off || on(U.body, '.kp-tile'); if (one) return say(b, L('再按一下，又带上了', 'Tap again to pack it back'), L('随时能换，不花钱', 'Swap any time, for free'));
      return off ? say(b, L('按一下，带上它', 'Tap to pack it'), L('道具格有限，随时能换，不花钱', 'Slots are limited. Swap any time, for free')) : say(b, L('亮着的就是带上了，按一下放下', 'Lit means packed. Tap to put it back'), L('格子有限，好给别的腾地方', 'Slots are limited, so make room when you need it'));
    },
    go() { const g = goal(state.d), key = g.go.key, short = g.unit === 'cash' && g.have < g.need, b = S.page === 'job' && on(U.foot, '.go-btn'), up = state.d.street.build[0], open = up && next(state.d, `${up.k}:${up.id}`)?.name, s = open ? (up.k === 'shop' && up.to === 1 ? L(`回来的时候，${open}就开张了`, `${open} opens when you get back`) : L(`回来的时候，${open}就修好了`, `${open} will be done when you get back`)) : short ? L(`再攒 ${money(g.need - g.have)}，就能修${next(state.d, key)?.name || '店'}`, `${money(g.need - g.have)} more and you can fix ${next(state.d, key)?.name || 'a shop'}`) : L('钱多了，能买的就更多', 'More money, more to buy'); return b ? say(b, L('准备好了，出发！', 'All set. Head out!'), s) : say(tabOf('job'), L('再去干一单', 'Go do another job'), s); },
  };
  const press = (b, s) => (b.heavy && !prefs.tapHold ? L('按住不放，买下它', 'Hold it down to buy') + (s ? L('。', '. ') + s : '') : s);

  /** 换步、换页以后重新认一次该教什么 */
  function sync() {
    const { d } = state; if (S.mode !== 'free') { now = null; el.hidden = true; return; } if (S.page !== page) { if (now?.id === 'kit' && page === 'kit') mark(d, 'kit'); page = S.page; wait = Math.max(wait, G.turn); } for (const id of STEPS) if (now?.id === id && known[id](d)) mark(d, id); // 自己会了
    const l = lesson(d); if (l?.id !== now?.id || (l?.id === 'skill' && l.key !== now.key)) { if (now) wait = G.rest; soft = 0; sig = ''; kitOn = ''; kitT = 0; } now = l; if (!now) { el.hidden = true; spot = null; } tick = 0;
  }
  /** 点到哪儿都看一眼：点的不是正指着的那个，就先把暗的撤掉；第二下算这一步过了 */
  function onclick(e) {
    if (!now || el.hidden || e.target.closest('.goal')) return; const b = e.target.closest('button'); if (!b || (spot && (spot.n === b || spot.area?.contains(b)))) { if (now.id === 'kit' && S.page === 'kit') { if (!kitOn && b?.matches('.kp-tile[aria-pressed="true"]')) { kitOn = b.dataset.focus; kitT = tick = 0; } else pass(); } return; }
    if (now.id === 'kit' && S.page === 'kit') { pass(); return; } soft++; el.classList.add('soft'); if (soft >= G.off && now.id !== 'go') pass(); if (soft >= G.off && now?.id === 'go') el.hidden = true;
  }
  function pass() { if (!now) return; mark(state.d, now.id); state.touch(); sync(); }
  U.el.addEventListener('click', onclick, true);

  /** 要按的那样只露一半（手机上道具格常在最底下，按过一下上面还会多出一行把它顶下去）：把它滚到中间来 */
  function seat(n) {
    if (!U.body.contains(n)) return; let p = n.parentElement; while (p !== U.body && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    const q = boxOf(n), b = boxOf(p), o = boxOf(U.body), top = Math.max(b.top, o.top), low = Math.min(b.bottom, o.bottom); if (q.top < top + 6 || q.bottom > low - 10) p.scrollTop += q.top + q.height / 2 - (top + low) / 2;
  }

  /** 量位置：手从哪边伸过来、气泡摆哪儿。字压不到指着的那样东西 */
  function place(a) {
    const o = boxOf(U.el), q = boxOf(a.n), r = a.area ? boxOf(a.area) : q, W = o.width, H = o.height, x = q.left - o.left, y = q.top - o.top, cx = x + q.width / 2, cy = y + q.height / 2, inner = U.body.contains(a.n) ? boxOf(U.body) : null;
    if (inner && (cy + o.top < inner.top + 4 || cy + o.top > inner.bottom - 4)) return false; const ax = r.left - o.left, ay = r.top - o.top, pad = a.area ? 3 : 2, HL = 58; // 滚出去了就先不指
    Object.assign(dim.style, { left: ax - pad + 'px', top: ay - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    const right = W - (x + q.width), low = H - (y + q.height), dir = right > 330 ? 'left' : low > 96 ? 'up' : 'down', T = dir === 'left' ? [x + q.width - Math.min(18, q.width * .2), cy] : dir === 'up' ? [cx, y + q.height * .72] : [cx, y + q.height * .3]; hand.dataset.dir = dir; hand.style.transform = `translate(${T[0].toFixed(1)}px, ${T[1].toFixed(1)}px)`;
    const tw = tip.offsetWidth, th = tip.offsetHeight; let tx, ty; if (dir === 'left') { tx = T[0] + HL + 14; ty = cy - th / 2; } else if (dir === 'up') { tx = cx - tw / 2; ty = ay - th - 14; if (ty < 70) ty = T[1] + HL + 12; } else { tx = cx - tw / 2; ty = T[1] - HL - 12 - th; }
    tx = clamp(tx, 10, W - tw - 10); ty = clamp(ty, 8, H - th - 8); tip.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`; return true;
  }
  function update(dt) {
    if (!now) return; if (wait > 0) { wait -= dt; el.hidden = true; return; } if (S.going && (late += dt) < 4) { el.hidden = true; return; } if (bar.busy || S.ui.stack.length || S.game.switching || S.hudBusy) { el.hidden = true; return; } if (soft >= G.off && now.id === 'go') return;
    if (now.id === 'kit' && S.page === 'kit' && (kitT += dt) > G.kit) { pass(); return; } if ((tick -= dt) > 0) return; tick = G.look; const a = AIM[now.id](now); if (!a?.n || !a.n.isConnected) { el.hidden = true; return; }
    const s = [now.id, S.page, a.n.dataset.focus, a.t, a.s].join('|'), first = s !== sig; if (first) { sig = s; title.textContent = a.t; why.textContent = a.s || ''; why.hidden = !a.s; } el.classList.toggle('soft', soft > 0);
    if (first && a.area && spot?.n !== a.n) { U.reveal(a.area.dataset.item, false); S.focusTo(a.n); } else if (first && spot?.n !== a.n) S.focusTo(a.n); if (first) still = G.seat; if (!a.area && (still -= G.look) > -G.look) seat(a.n); spot = a; const was = el.hidden; if (was) el.classList.add('snap'); el.hidden = false; if (!place(a)) { el.hidden = true; return; } if (was) { el.classList.remove('in'); void el.offsetWidth; el.classList.remove('snap'); el.classList.add('in'); } // 刚露面直接出现在那儿，不从上一处飞过来
  }
  return { sync, update, get now() { return now; }, get on() { return !!now && !el.hidden; }, /** 出发了 */ gone() { if (now?.id === 'go') mark(state.d, 'go'); now = null; el.hidden = true; }, dispose() { U.el.removeEventListener('click', onclick, true); el.remove(); } };
}
