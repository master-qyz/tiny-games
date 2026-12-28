// 基地界面外壳：顶部栏、标签栏、面板、购买流程、新手引导。3D 部分通过 scene3d 回调。
import { boxOf } from '../core/screen.js';
import { fullButton } from '../ui/fullscreen.js';
import { fill, h, money, fmt, clamp } from '../core/util.js';
import { BANKS, UPGRADES, CREW, xpNeed } from '../data/config.js';
import { icon } from '../ui/icons.js';
import { Roll, stripes, kick } from '../ui/widgets.js';
import { PANELS } from './panels.js';
import { estimateHaul, rankUpgrades } from './advice.js';
import { openSettings } from './settings.js';
import { rankBanner } from './showKit.js';
import { watchFit } from '../core/ui.js';

export const TABS = [
  ['job', '行动'], ['gear', '装备'], ['van', '车库'], ['skill', '技能'], ['crew', '团队'], ['biz', '生意'], ['trophy', '收藏'], ['legend', '传奇'],
];

export class HubUI {
  /** scene3d: { focus(tab), react(cat,id), refresh(), burst(), lookTrophy(id) } */
  constructor(ctx, scene3d) {
    this.ctx = ctx; this.scene3d = scene3d; this.state = ctx.state; this.ui = ctx.ui; this.audio = ctx.audio;
    this.bizMode = 1; this.best = null; this.tab = null; this.t = 0; this.scrolls = {};
    this.bankId = this.pickBank();
    this.build();
    this.off = [this.state.bus.on('change', () => { this.dirty = true; })];
    this.dirty = true;
  }
  pickBank() { const want = this.state.d.seen.lastBank; return want != null && this.state.bank(want).unlocked ? want : this.state.topBank(); }
  sfx(n, vol = 1) { this.audio.play(n, { vol }); }

  build() {
    const cash = h('b.tb-cash.num'), rate = h('span.tb-rate');
    this.roll = new Roll(cash, this.state.d.cash);
    this.rateEl = rate; this.cashEl = cash;
    this.lvN = h('b.num'); this.xpT = h('b.num'); this.badge = h('span.tb-badge', h('span', h('small', 'Lv'), this.lvN)); // 经验画成徽章外圈的一道环
    this.ptsN = h('b.num'); this.pts = h('button.tb-chip', { type: 'button', 'aria-label': '技能点', onclick: () => this.setTab('skill') }, icon('tab_skill'), this.ptsN);
    this.lgN = h('b.num'); this.lg = h('button.tb-chip.lg', { type: 'button', 'aria-label': '传奇点', onclick: () => this.setTab('legend') }, icon('tab_legend'), this.lgN);
    this.tabBtns = {};
    this.noteEl = h('span.p-note'); this.head = h('div.p-head'); this.body = h('div.p-body'); this.foot = h('div.p-foot');
    this.el = h('div.hub',
      h('header.topbar',
        h('div.tb-money', h('span.tb-note', h('i'), h('i')), h('div', cash, rate)),
        h('div.tb-sp'),
        this.lg, this.pts,
        h('button.tb-lv', { type: 'button', 'aria-label': '等级', onclick: () => this.setTab('skill') }, this.badge, h('span.tb-xp', h('small', '经验'), this.xpT)),
        fullButton(this.ctx, '.tb-gear.tb-fs'),
        h('button.tb-gear', { type: 'button', 'aria-label': '设置', onclick: () => openSettings(this.ctx) }, icon('gear'))),
      h('div.desk',
        h('nav.tabs', { role: 'tablist' }, TABS.map(([k, name]) => (this.tabBtns[k] = h('button.tab', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => { if (this.tab !== k) this.sfx('tab'); this.setTab(k); } }, icon('tab_' + k), h('span', name), h('i.dot', { hidden: true }))))),
        h('section.panel', { role: 'tabpanel' }, this.head, this.body, this.foot)));
    this.coachEl = h('div.coach', { hidden: true }, h('span'));
    this.el.append(this.coachEl);
    this.ui.screen.replaceChildren(this.el); watchFit(this.body);
  }
  dispose() { this.off.forEach((f) => f()); this.el.remove(); }

  /** 露出 3D 的屏幕区域（像素），相机据此构图 */
  freeRect(w, h2) {
    const tb = boxOf(this.el.querySelector('.topbar')), d = boxOf(this.el.querySelector('.desk')), o = boxOf(this.el);
    const top = tb.bottom - o.top;
    if (d.width < w * 0.9) { const x = d.right - o.left; return { x, y: top, w: w - x, h: h2 - top }; }
    return { x: 0, y: top, w, h: d.top - o.top - top };
  }

  // ---------- 标签 ----------
  setTab(k, item) {
    if (this.tab) this.scrolls[this.tab] = this.body.scrollTop;
    const same = this.tab === k; this.tab = k;
    for (const n in this.tabBtns) { const on = n === k; this.tabBtns[n].classList.toggle('on', on); this.tabBtns[n].setAttribute('aria-selected', on); }
    this.refreshBest();
    this.panel = PANELS[k](this);
    this.el.dataset.tab = k;
    fill(this.head, h('div', h('h1.mis', this.panel.title), h('p', this.panel.sub), this.noteEl), stripes()); this.syncNote();
    fill(this.body, this.panel.body);
    fill(this.foot, this.panel.foot); this.foot.hidden = !this.panel.foot;
    this.body.scrollTop = this.scrolls[k] || 0;
    if (!same) kick(this.body, 'enter');
    this.panel.sync();
    if (!same) this.scene3d.focus(k);
    if (item) this.reveal(item);
    this.updateCoach();
  }
  reveal(id) { const r = this.body.querySelector(`[data-item="${id}"]`); if (r) { this.center(r); kick(r, 'flash'); } }
  /** 把条目滚到面板中间（不用 scrollIntoView，它会连带滚动外层页面） */
  center(el) { const a = boxOf(el), b = boxOf(this.body); this.body.scrollTop += a.top + a.height / 2 - (b.top + b.height / 2); }
  rebuild() { const k = this.tab; this.scrolls[k] = this.body.scrollTop; this.setTab(k); }
  selectBank(id) { if (id === this.bankId) return; this.bankId = id; this.sfx('tab'); this.body.scrollTop = 0; this.panel.sync(); this.scene3d.lookBank?.(id); }

  // ---------- 购买 ----------
  runsFor(need) { return Math.max(1, Math.ceil(need / Math.max(1, this.income))); }
  refreshBest() {
    this.income = estimateHaul(this.state, this.state.topBank(), undefined, false).mid;
    const r = rankUpgrades(this.state).filter((x) => x.gain > 0);
    this.best = (r.find((x) => x.can) || r[0])?.id || null;
  }
  tryBuy(cat, id, btn, cost = null) {
    const s = this.state;
    if (s.isMax(cat, id)) return false;
    if (cost != null || !s.buy(cat, id)) {
      this.sfx('deny'); kick(btn, 'shake');
      if (!s.isListed(cat, id)) { this.ui.toast(`先攻下「${BANKS[s.def(cat, id).bank].name}」`, 'bad', 1400); return false; }
      const need = (cost ?? s.cost(cat, id)) - s.d[s.wallet(cat)];
      this.ui.toast(cat === 'talent' ? '没有技能点了，升级可以再拿 2 点' : cat === 'perk' ? '传奇点不够' : `还差 ${money(need)}`, 'bad', 1400);
      return false;
    }
    this.bought(cat, id, btn, 1);
    return true;
  }
  bought(cat, id, btn, n) {
    const lv = this.state.lvl(cat, id), first = lv === n;
    this.sfx(first && (cat === 'crew' || id === 'jack' || id === 'winch') ? 'unlock' : 'buy');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch { /* 忽略 */ }
    kick(btn, 'paid');
    const r = boxOf(btn), o = boxOf(this.el);
    const name = this.state.def(cat, id).name;
    this.ui.float(clamp(r.left + r.width / 2 - o.left, 70, o.width - 70), r.top - o.top, first && cat !== 'talent' ? `${name} 到手` : n > 1 ? `+${n}` : `Lv.${lv}`, 'gold', 0.95);
    if (this.state.wallet(cat) === 'cash') kick(this.cashEl.parentElement, 'spend');
    this.scene3d.react(cat, id, first);
    const seen = this.state.d.seen; if (!seen.firstBuy) { seen.firstBuy = 1; this.state.save(); }
  }
  unlock(id, btn) {
    const s = this.state, b = BANKS[id];
    if (!s.unlockBank(id)) {
      this.sfx('deny'); kick(btn, 'shake');
      const lack = b.unlock - s.d.cash;
      this.ui.toast(!s.bank(id - 1).unlocked ? `先攻下「${BANKS[id - 1].name}」` : lack > 0 ? `还差 ${money(lack)}` : `先在「${BANKS[id - 1].name}」成功撤离一次`, 'bad', 1600);
      return;
    }
    this.sfx('unlock'); this.ui.banner(b.name, b.sub, 'gold', 1900); this.scene3d.react('bank', id, true);
    const fresh = [...UPGRADES, ...CREW].filter((x) => x.bank === id).map((x) => x.name);
    if (fresh.length) this.ui.toast(`新上架：${fresh.join('、')}`, 'good', 4200);
    this.rebuild();
  }
  depart(id) {
    if (this.gone) return;
    this.gone = true; this.state.d.seen.lastBank = id; this.state.d.seen.guide = 9; this.state.save();
    this.sfx('engineStart'); this.scene3d.react('depart', id, true); this.el.classList.add('leaving');
    this.ctx.game.startHeist(id).catch((e) => { console.error(e); this.gone = false; this.el.classList.remove('leaving'); });
  }
  prestige() {
    const g = this.state.prestige(); if (!g) return;
    this.sfx('prestige'); this.bankId = 0; this.state.d.seen.lastBank = 0;
    this.scene3d.react('prestige', g, true);
    this.scrolls = {}; this.setTab('legend');
    rankBanner(this.scene3d, '江湖再见', `带走 ${fmt(g)} 点传奇，车和装备都留下`, 3200); // 贴着 3D 区放：不盖住传奇点，又看得见货车变回送奶车
  }

  // ---------- 刷新 ----------
  sync() {
    const s = this.state, d = s.d, rate = s.idleRate();
    this.roll.set(d.cash);
    this.rateEl.textContent = rate > 0 ? `每秒 +${money(rate)}` : '手头现金';
    this.lvN.textContent = d.level; const need = xpNeed(d.level); this.badge.style.setProperty('--p', clamp(d.xp / need, 0, 1)); this.xpT.textContent = `${fmt(d.xp)} / ${fmt(need)}`;
    this.ptsN.textContent = d.points; this.pts.classList.toggle('hot', d.points > 0); this.pts.classList.toggle('zero', !d.points);
    this.lg.hidden = !(d.prestiges || d.legend); this.lgN.textContent = fmt(d.legend); this.lg.classList.toggle('zero', !d.legend);
    const nextId = s.topBank() + 1, dot = {
      job: nextId < BANKS.length && s.canUnlock(nextId), gear: s.affordable('up', (x) => x.tab === 'gear'), van: s.affordable('up', (x) => x.tab === 'van'),
      skill: d.points > 0 && s.affordable('talent'), crew: s.affordable('crew'), biz: s.affordable('biz'), legend: s.prestigeInfo().open && (s.affordable('perk') || s.prestigeInfo().gain > d.legend * 0.5 + 2),
    };
    for (const k in dot) this.tabBtns[k].querySelector('.dot').hidden = !dot[k];
    this.panel?.sync(); this.syncNote();
  }
  /** 标题右侧的小结，没有内容就不占地方 */
  syncNote() { const t = this.panel?.note?.() || ''; if (this.noteEl.textContent !== t) this.noteEl.textContent = t; this.noteEl.hidden = !t; }
  update(dt) {
    this.roll.update(dt);
    this.t += dt;
    if (this.dirty) { this.dirty = false; this.refreshBest(); this.sync(); this.scene3d.refresh(); this.updateCoach(); }
    else if (this.t > 0.25) { this.t = 0; if (this.state.idleRate() > 0) this.sync(); }
  }

  // ---------- 新手引导：第一次回基地 → 买一件装备 → 再出发 ----------
  updateCoach() {
    const s = this.state, seen = s.d.seen, c = this.coachEl;
    let target = null, text = '', side = '';
    if (!seen.guide && s.d.stat.runs > 0) {
      const can = rankUpgrades(s, { cats: ['up'] }).filter((x) => x.can);
      if (!seen.firstBuy && can.length) {
        const pick = can.find((x) => x.def.tab === this.tab) || can[0];
        if (this.tab === pick.def.tab) { target = this.body.querySelector(`[data-item="${pick.id}"] .pb`); text = '点这里，买下它'; if (target && !this.coached) { this.coached = true; this.center(target); } }
        else { target = this.tabBtns[pick.def.tab]; text = pick.def.tab === 'van' ? '钱到手了，先改装面包车' : '钱到手了，先买件装备'; side = 'tab'; }
      } else if (this.tab !== 'job') { target = this.tabBtns.job; text = seen.firstBuy ? '升级好了，再干一单' : '再干一单攒钱'; side = 'tab'; }
      else { target = this.foot.querySelector('.go-btn'); text = '准备好就出发'; }
    }
    this.coachTarget = target; c.hidden = !target;
    this.el.querySelectorAll('.coached').forEach((x) => x !== target && x.classList.remove('coached'));
    if (!target) return;
    target.classList.add('coached'); c.firstChild.textContent = text; c.dataset.side = side;
    this.placeCoach();
  }
  placeCoach() {
    const t = this.coachTarget, c = this.coachEl; if (!t || c.hidden) return;
    const r = boxOf(t), o = boxOf(this.el), cw = c.offsetWidth, ch = c.offsetHeight;
    const vis = this.body.contains(t) ? boxOf(this.body) : null;
    c.style.visibility = vis && (r.bottom < vis.top + 10 || r.top > vis.bottom - 10) ? 'hidden' : '';
    const rail = c.dataset.side === 'tab' && o.width >= o.height;
    // 横屏：贴着标签，但不压面板标题；竖屏：在标签上方，再让开“出发”按钮。箭头始终指着标签
    if (rail) {
      const m = r.top - o.top + r.height / 2, lo = m - ch + 14, hi = m - 14, n = this.body.querySelector('.photo-t h2'), b = n && boxOf(n); let y = Math.max(m - ch / 2, Math.min(hi, boxOf(this.head).bottom - o.top + 8));
      if (b) { const over = (v) => Math.min(v + ch, b.bottom - o.top) - Math.max(v, b.top - o.top); if (over(y) > 0) for (const v of [lo, hi]) if (over(v) < over(y) && v > boxOf(this.head).bottom - o.top) y = v; } // 尽量不盖住银行名
      c.dataset.arrow = 'left'; c.style.left = r.right - o.left + 12 + 'px'; c.style.top = y + 'px'; c.style.setProperty('--ay', clamp(m - y, 14, ch - 14) + 'px'); return;
    }
    const cx = r.left + r.width / 2 - o.left, x = clamp(cx - cw / 2, 8, o.width - cw - 8);
    c.dataset.arrow = 'down'; c.style.left = x + 'px'; const go = c.dataset.side === 'tab' && this.foot.firstChild ? boxOf(this.foot).top : r.top; c.style.top = Math.min(r.top, go) - o.top - ch - 12 + 'px'; c.style.setProperty('--al', Math.max(0, r.top - go) + 'px'); c.style.setProperty('--ax', clamp(cx - x, 16, cw - 16) + 'px');
  }
}
