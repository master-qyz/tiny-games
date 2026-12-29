// 老街的外壳：顶栏（现金、等级、全屏、设置）、左边一排页签、奶油纸面板、店门上的价牌，加上演出时要的三样（跳过、抛键、点灯）。
// 版式和手感整套来自第二版 hub/base.js；七个页面各在 pages/*.js，返回 { title, sub, body, foot, note(), sync(), … }，由这里装进面板。
// 开哪一页归 scene.js（S.page）说了算，这里只管画。右边露出来的那块 3D：老街看街，别的六页看车库里各自的角落。
import { boxOf } from '../../core/screen.js';
import { clamp, fill, fmt, h, money } from '../../core/util.js';
import { watchFit } from '../../core/ui.js';
import { key } from '../../core/keys.js';
import { L } from '../../i18n.js';
import { icon } from '../../ui/icons.js';
import { fullButton } from '../../ui/fullscreen.js';
import { Roll, kick, stripes } from '../../ui/widgets.js';
import { ON_VAN } from '../../data/gear.js';
import { advise, best, dots, jobsTo, level, next, whyNot } from './model.js';
import { mountPins } from './pins.js';
import { mountFx } from './fx.js';
import { mountGoal } from './goalbar.js';
import { begin, mountGuide } from './guide.js';
import { jobPage } from './pages/job.js';
import { gearPage, vanPage, skillPage } from './pages/gear.js';
import { kitPage } from './pages/kit.js';
import { streetPage } from './pages/street.js';
import { trophyPage } from './pages/trophy.js';
import './shell.css';
import './guide.css';

export const TABS = [['job', L('行动', 'Jobs')], ['gear', L('装备', 'Gear')], ['van', L('货车', 'Van')], ['skill', L('技能', 'Skills')], ['kit', L('道具', 'Gadgets')], ['street', L('老街', 'Street')], ['trophy', L('收藏', 'Finds')]];
const MAKE = { job: jobPage, gear: gearPage, van: vanPage, skill: skillPage, kit: kitPage, street: streetPage, trophy: trophyPage };
export const PAGES = Object.keys(MAKE);
/** 这几页右边看的是车库，每页一个角落（hub/garage.js 的 SHOTS）；只有老街看街 */
export const INDOOR = ['job', 'gear', 'van', 'skill', 'kit', 'trophy'];

export function mountShell(S) {
  const { state, audio, ui } = S, btn = (cls, o, ...kids) => h('button' + cls, { type: 'button', ...o }, kids), scrolls = {};
  // ---------- 顶栏 ----------
  const cash = h('b.tb-cash.num'), roll = new Roll(cash, state.d.cash, { rate: 6 }), rate = h('span.tb-rate'), lvN = h('b.num'), xpT = h('b.num'), badge = h('span.tb-badge', h('span', h('small', 'Lv'), lvN)), ptsN = h('b.num'), pts = btn('.tb-chip', { 'data-focus': 'pts', onclick: () => S.open('skill') }, icon('tab_skill'), ptsN);
  const bar = h('header.topbar', h('div.tb-money', h('span.tb-note', h('i'), h('i')), h('div', cash, rate)), h('div.tb-sp'), pts, btn('.tb-lv', { 'data-focus': 'lv', 'aria-label': L('等级', 'Level'), onclick: () => S.open('skill') }, badge, h('span.tb-xp', h('small', L('经验', 'XP')), xpT)), fullButton(S.ctx, '.tb-gear.tb-fs'), btn('.tb-gear', { 'data-focus': 'set', 'aria-label': L('设置', 'Settings'), onclick: () => S.settings() }, icon('gear')));
  // ---------- 页签、面板 ----------
  const tabs = {}, nav = h('nav.tabs', { role: 'tablist', 'aria-label': L('回街以后做什么', 'What to do') }, TABS.map(([k, t]) => (tabs[k] = btn('.tab', { role: 'tab', 'data-tab': k, 'data-focus': 'tab-' + k, onclick: () => { if (S.page === k) return; audio.play('tab'); S.open(k); } }, icon('tab_' + k), h('span', t), h('i.dot.num', { hidden: true })))));
  const note = h('span.p-note', { hidden: true }), head = h('div.p-head'), body = h('div.p-body'), foot = h('div.p-foot'), panel = h('section.panel', { role: 'tabpanel' }, head, body, foot);
  const fold = btn('.fold', { 'data-focus': 'fold', onclick: () => (S.page ? S.close() : S.open(U.last)) }, icon('fold')), desk = h('div.desk', nav, panel, fold), pins = mountPins(S);
  // ---------- 演出时 ----------
  const skip = btn('.sh-skip', { hidden: true, onclick: () => { if (!S.runner.live) S.runner.skip(); } }, h('span.only-touch', L('跳过', 'Skip')), h('span.only-kbm', L('跳过', 'Skip')), h('span.only-pad', key('ok'), L('跳过，按住全跳', 'Skip. Hold to skip all')));
  const pow = h('i.sh-pow'), throwB = btn('.sh-throw', { 'data-focus': 'throw', 'data-focus-pass': '', hidden: true }, pow, h('span.sh-ti', icon('toss')), h('b')), lamp = h('div.sh-lamp', { hidden: true });
  const el = h('div.hub', { 'aria-live': 'off' }, pins.el, bar, desk, skip, throwB, lamp); S.el.append(el); watchFit(body); let toss = { k: 0, gold: false }, page = null, dirty = true, kept = null, guide = null, next1 = null;

  const press = (on) => { if (throwB.hidden) return; throwB.classList.toggle('on', on); on ? S.runner.press() : S.runner.release(); };
  throwB.addEventListener('pointerdown', (e) => { e.preventDefault(); try { throwB.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ } press(true); }); for (const n of ['pointerup', 'pointercancel']) throwB.addEventListener(n, () => press(false));

  const U = {
    S, el, body, foot, head, tabs, state, audio, ui, roll, press, cash, last: 'job', best: null, bestTal: null, item: null, get page() { return page; }, get night() { return start(); },
    // ---------- 换页 ----------
    /** 把某一页装进面板。o.id 停在哪一行，o.flash 让它亮一下 */
    show(k, o = {}) {
      if (page) { scrolls[page.tab] = body.scrollTop; page.dispose?.(); } const fresh = page?.tab !== k; U.last = k; U.item = o.id || null; el.classList.remove('shut'); el.dataset.tab = k; paintTabs(k); think(); page = MAKE[k](U, o); page.tab = k;
      fill(head, h('div', h('h1.mis', page.title), h('p', page.sub), note), stripes()); fill(body, page.body); fill(foot, page.foot || []); foot.hidden = !page.foot; body.className = ('p-body' + (page.cls || '')).replaceAll('.', ' '); body.scrollTop = o.id ? 0 : scrolls[k] || 0; if (fresh) kick(body, 'enter'); U.sync(); if (o.id && !page.keep) U.reveal(o.id, o.flash !== false); fold.setAttribute('aria-label', L('收起面板，看整条街', 'Fold the panel, see the street')); lay(); return page;
    },
    /** 收起面板，只剩顶栏和导航 */
    hide() { if (page) { scrolls[page.tab] = body.scrollTop; page.dispose?.(); } page = null; el.classList.add('shut'); delete el.dataset.tab; paintTabs(null); fill(body); fill(foot); fold.setAttribute('aria-label', L('打开面板', 'Open the panel')); lay(); dirty = true; },
    /** 滚到某一行，亮一下。不用 scrollIntoView，它会连带滚动外层页面 */
    reveal(id, flash = true) { const r = body.querySelector(`[data-item="${id}"]`); if (!r) return null; const a = boxOf(r), b = boxOf(body); body.scrollTop += a.top + a.height / 2 - (b.top + b.height / 2); if (flash) kick(r, 'flash'); return r; },
    /** 手停在哪一件：车库里转过去看 */
    look(id) { if (U.item === id) return; U.item = id; if (S.indoor) S.indoor.look(S._nook(), id); },
    // ---------- 花钱 ----------
    /** 大约再干几单能凑够这些钱 */
    runsFor: (need) => jobsTo(state.d, need),
    /** 按了票根：成了就盖章、飘字、当场换上；不成说清为什么 */
    buy(k, b = null, at = 0) {
      const [kind, id] = k.split(':'), was = next(state.d, k), stub = b && fx.stub(b), r = S.buy(kind, id, at); if (!r.ok) { if (b) kick(b, 'shake'); const need = r.cost - state.d.cash; ui.toast(kind === 'tal' && r.why !== 'max' ? L('没有技能点了，升一级拿 2 点', 'No skill points. Each level gives 2') : r.why === 'cash' ? L(`还差 ${money(need)}`, `${money(need)} short`) : whyNot(r) || L('现在还买不了', 'Not for sale yet'), 'bad', 1600); return r; }
      const n = next(state.d, k); if (navigator.vibrate) try { navigator.vibrate(12); } catch { /* 忽略 */ } if (kind !== 'tal') { kick(cash.parentElement, 'spend'); fx.spend(r.cost); roll.set(state.d.cash); } audio.play('stamp', { delay: .06, vol: .8 });
      if (b) { fx.tear(stub); kick(b, 'paid'); const q = boxOf(b), o = boxOf(el); ui.float(clamp(q.left + q.width / 2 - o.left, 70, o.width - 70), q.top - o.top, kind === 'shop' || kind === 'plaza' ? L('动工！', 'Work begins!') : was && !was.lv && kind === 'gear' ? L(`${was.name}到手`, `${was.name}!`) : L(`${n?.lv ?? 1} 级`, `Lv. ${n?.lv ?? 1}`), 'gold', .95); }
      if (kind === 'gear') { U.item = id; S.indoor?.react(id, state.d.gear[id], ON_VAN.includes(id)); } else if (kind === 'tal') S.indoor?.cheer?.(n.name, L(`学会了 · ${n.lv} 级`, `Learned · Lv. ${n.lv}`)); S.onBuy?.(k, was, n); state.flushNow?.(); think(); guide.bought(was); U.sync(); return r;
    },
    // ---------- 刷新 ----------
    get fx() { return fx; }, get goal() { return next1; }, get guide() { return guide; }, refresh() { dirty = true; }, /** 小票上的经验条还没涨完：顶栏先停在旧的等级上。q = { lv, have, need, k, points }，null 放开 */
    holdLevel(q) { kept = q && { ...q, xp: q.have }; U.top(); },
    top() { const { d } = state, q = kept || level(d); lvN.textContent = q.lv; badge.style.setProperty('--p', q.k.toFixed(3)); xpT.textContent = `${fmt(Math.floor(q.xp))} / ${fmt(q.need)}`; ptsN.textContent = q.points; pts.setAttribute('aria-label', L(`${q.points} 点技能`, `${q.points} skill points`)); pts.classList.toggle('hot', q.points > 0); pts.hidden = !q.points; },
    sync() { dirty = false; const { d } = state; U.top(); if (S.mode === 'free') roll.set(d.cash); const n = dots(d); for (const k in tabs) { const i = tabs[k].lastChild, v = n[k] || 0; i.hidden = !v; i.textContent = v > 9 ? '9+' : v || ''; tabs[k].setAttribute('aria-label', TABS.find((t) => t[0] === k)[1] + (v ? L(`，${v} 样能买`, `, ${v} to buy`) : '')); } rate.textContent = L('手头现金', 'Cash on hand'); if (page) { page.sync?.(); const t = page.note?.() || ''; note.textContent = t; note.hidden = !t; } pins.sync(); guide.sync(); next1.sync(); },
    update(dt) { const show = !!S.runner.id && !S.runner.live; if (skip.hidden === show) skip.hidden = !show; roll.update(dt); fx.update(dt, S.okDown()); if (dirty && S.mode === 'free') { think(); U.sync(); } pins.update(dt); page?.update?.(dt); next1.update(dt); guide.update(dt); },
    /** 开始逛了：第一次回来的挂上手把手的记号；出发了：收手 */
    begin() { begin(state.d); lay(); U.refresh(); }, leave() { guide.gone(); next1.el.hidden = true; },
    /** 露出 3D 的屏幕区域（像素），镜头据此构图。量的是摆好以后的位置：面板正滑着的时候量屏幕坐标会量到半路上 */
    freeRect(w, hh) { if (S.mode !== 'free') return null; const t = Math.max(bar.offsetHeight, next1.h), x0 = desk.offsetLeft, y0 = desk.offsetTop; if (w > hh) { const x = x0 + (S.page ? desk.offsetWidth : nav.offsetLeft + nav.offsetWidth); return { x, y: t, w: Math.max(80, w - x), h: hh - t }; } return { x: 0, y: t, w, h: Math.max(80, y0 + (S.page ? 0 : nav.offsetTop) - t) }; },
    /** 收起面板的把手停稳以后占着哪块（店门上的牌子要让开它），填进 o。它滑过去要三分之一秒，按终点算 */
    grip(o) { const wide = S.engine.w > S.engine.h, w = fold.offsetWidth, k = fold.offsetHeight; o.l = desk.offsetLeft + (wide ? (page ? desk.offsetWidth : nav.offsetLeft + nav.offsetWidth + 8) : fold.offsetLeft); o.t = desk.offsetTop + (wide ? fold.offsetTop : (page ? 0 : nav.offsetTop - 8) - k); o.r = o.l + w; o.b = o.t + k; return o; },
    size(w, hh) { lay(); page?.size?.(w, hh); pins.size(); }, /** 右边留多宽，含刘海 */ edge: () => parseFloat(getComputedStyle(bar).paddingRight) - 6 || 0,
    // ---------- 演出要的 ----------
    ready() {}, showKit() { dirty = true; kick(tabs.kit, 'pop'); }, kick(n) { if (tabs[n]) kick(tabs[n], 'pop'); },
    /** 抛键露出来：字写在按钮底下 */
    /* 第一次扔钱袋：按钮摆在人的左手边，不挡着给手套的王婶；掉在地上就说是按久了还是按短了 */
    throwKey(on) { throwB.hidden = !on; toss = { k: 0, gold: false }; throwB.lastChild.textContent = L('圈变金色就松手', 'Let go when the ring turns gold'); const p = on && S.spot('player'); if (p) { const w = innerWidth < 600 || innerHeight < 480 ? 104 : 128; Object.assign(throwB.style, { right: 'auto', bottom: 'auto', left: clamp(p.x - w * 1.9, 14, innerWidth - w - 14) + 'px', top: clamp(p.y - w * .5, 70, innerHeight - w - 18) + 'px' }); } throwB.classList.remove('on', 'lock'); pow.style.setProperty('--p', 0); el.classList.toggle('throwing', on); if (on) S.focusTo(throwB); },
    power(k, lock) { if (k > 0) toss = { k, gold: toss.gold || lock, lock }; else if (toss.k) { if (!toss.lock) throwB.lastChild.textContent = toss.gold ? L('按太久了，变金就松手', 'Held too long. Let go on gold') : L('按太短了，等它变金', 'Too short. Wait for gold'); toss = { k: 0, gold: false }; } pow.style.setProperty('--p', clamp(k, 0, 1).toFixed(3)); throwB.classList.toggle('lock', !!lock); },
    /** 第一晚：把灯点上。点了才兑现 */
    lamp(owe, cost) { return new Promise((ok) => { const b = btn('.btn.gold', { 'data-focus': 'lamp', 'data-focus-pass': '', 'data-lamp': '', onclick: () => { lamp.hidden = true; lamp.replaceChildren(); audio.play('buy'); ok(true); } }, owe > 0 ? L('先点上，算我的', "Light it up. It's on me") : h('span', L('把灯点上', 'Light it up'), ' · ', h('span.num', money(cost)))), boon = next({ ...state.d, street: { ...state.d.street, shops: { ...state.d.street.shops, noodle: 0 } } }, 'shop:noodle').say[1]; b.append(h('small.lamp-b', L(`以后${boon}`, `From now on: ${boon}`))); fill(lamp, owe > 0 ? h('p', L('王婶：钱不够？下一单再说。', 'Auntie Wang: Short on cash? Pay me after the next job.')) : null, b); lamp.hidden = false; S.focusTo(b); }); },
    lampOff() { lamp.hidden = true; lamp.replaceChildren(); },
    dispose() { page?.dispose?.(); page = null; pins.dispose(); guide.dispose(); fx.dispose(); el.remove(); },
  };
  /** 现在最该买什么：和“下一步”是同一样，打上“推荐” */
  function think() { const { d } = state, A = advise(d); U.advice = A; U.best = best(d); U.bestTal = A.find((a) => a.ok && a.key.startsWith('tal:'))?.key || null; U.why = Object.fromEntries(A.slice(0, 3).map((a) => [a.key, a.why])); }
  function paintTabs(k) { for (const n in tabs) { const on = n === k; tabs[n].classList.toggle('on', on); tabs[n].setAttribute('aria-selected', String(on)); } }
  /** 方向键、手柄进来先停在哪：页面自己说了算，收起来时停在“行动” */
  function start() { return page?.start?.() || (page ? foot.querySelector('.btn') || body.querySelector('.pb.can,.pt.can') || body.querySelector('button') : null) || tabs.job; }
  /** “下一步”那条从哪儿开始：横着的时候让开左边的面板 */
  function lay() { if (!next1) return; const x = S.engine.w > S.engine.h ? desk.offsetLeft + (page ? desk.offsetWidth : nav.offsetLeft + nav.offsetWidth) : 0; next1.place(x, S.engine.w - x - U.edge()); }
  const fx = mountFx(U); next1 = mountGoal(S, U); bar.after(next1.el); guide = mountGuide(S, U, next1); U.hide(); U.top(); return U; // 小票还盖着的时候顶栏就得有数
}
