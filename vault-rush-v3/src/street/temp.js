// 临时老街：纯 DOM 的一页。上一单的小票、现金、能买的、口袋、六家银行挑一家出发。真的老街搭好以后整个删掉。
// 只调 game/* 的纯函数和 state，不碰引擎里的东西，所以也拿它来验接口够不够用。
import * as THREE from 'three';
import { h, fill, money } from '../core/util.js';
import { focus } from '../core/focus.js';
import { L } from '../i18n.js';
import { icon } from '../ui/icons.js';
import { titleLogo } from '../ui/logo.js';
import { fullButton } from '../ui/fullscreen.js';
import { openSettings } from '../ui/settings.js';
import { banks, placeOf } from '../data/places.js';
import { GEAR, GEAR_IDS } from '../data/gear.js';
import { SHOPS, PLAZA, RELICS, SETS, SITES } from '../data/street.js';
import { ITEMS, CREW } from '../data/kit.js';
import { canBuy } from '../game/eco.js';
import { sites } from '../game/progress.js';
import { ensure, blank } from '../game/night.js';
import { owned, cells, used, canAdd, put, take, fix } from '../game/kit.js';
import { shown } from '../game/street.js';

const CSS = `
.ts { position: absolute; inset: 0; pointer-events: auto; overflow: auto; touch-action: pan-y; overscroll-behavior: contain; background: radial-gradient(120% 90% at 50% 0, #1f6f6b, #14504f 60%, #0b3433); padding: calc(14px + var(--st)) calc(16px + var(--sr)) calc(20px + var(--sb)) calc(16px + var(--sl)); }
.ts-in { max-width: 1080px; margin: 0 auto; display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); align-items: start; }
.ts-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; color: var(--paper); } .ts-top b { font: 700 34px/1 var(--num); color: var(--gold); } .ts-top div > span { margin-left: 12px; font-size: var(--fs-2); opacity: .86; } .ts-top i { flex: 1; }
.ts-top .btn { min-width: 48px; padding: 9px 12px 11px; }
.ts section { padding: 14px 16px 16px; } .ts h2 { margin: 0 0 8px; font: 400 24px/1.2 var(--display); } .ts p { margin: 6px 0 0; font-size: var(--fs-2); color: var(--ink-2); }
.ts-row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 3px 0; font-size: var(--fs-3); } .ts-row b { font: 700 19px/1.2 var(--num); white-space: nowrap; } .ts-row.sum { margin-top: 4px; padding-top: 8px; border-top: 2px dashed var(--line); font-weight: 900; } .ts-row.sum b { font-size: 28px; }
.ts-it { display: flex; width: 100%; min-height: 52px; align-items: center; gap: 10px; margin-top: 8px; padding: 7px 12px; text-align: left; border-radius: var(--r2); background: var(--card); box-shadow: var(--sh-1); } .ts-it > span { flex: 1; font-size: var(--fs-3); font-weight: 700; line-height: 1.3; } .ts-it small { display: block; font-size: var(--fs-1); font-weight: 400; color: var(--ink-2); }
.ts-it b { font: 700 19px/1.1 var(--num); white-space: nowrap; } .ts-it.can { background: linear-gradient(#ffe7a6, var(--gold-soft)); } .ts-it[aria-disabled=true] { background: var(--desk-2); box-shadow: none; } .ts-it[aria-pressed=true] { box-shadow: inset 0 0 0 3px var(--red), var(--sh-1); }
.ts-col { display: grid; gap: 14px; } .ts-go { position: sticky; bottom: 0; grid-column: 1 / -1; } .ts-go .btn { width: 100%; min-height: 58px; font: 400 26px/1.1 var(--display); }
.ts-title { position: absolute; inset: 0; pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 20px; background: radial-gradient(120% 90% at 50% 30%, #1f6f6b, #14504f 60%, #0b3433); color: var(--paper); text-align: center; } .ts-title .logo-wrap { width: min(72vw, 46vh, 420px); } .ts-title > .btn { min-width: 220px; } .ts-title .row-btns { display: flex; gap: 12px; } .ts-title .row-btns .btn { flex: none; width: 56px; padding: 9px 12px 11px; } .ts-title p { margin: 0; opacity: .8; }
`;
const rowOf = (a, b, cls = '') => h('div.ts-row' + cls, h('span', a), h('b', b));
const WHY = { max: L('满级', 'Maxed'), here: L('下一单回来揭幕', 'Opens after your next job'), queue: L('两处工地都占着', 'Both crews are busy') };

export class TempStreet {
  static keep = (engine) => engine.quality !== 'low';
  constructor(ctx) {
    Object.assign(this, ctx); this.ctx = ctx; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#14504f'); this.camera = new THREE.PerspectiveCamera(50, 1.6, .1, 10);
    this.el = h('div'); this.pickId = null; this.off = null; this.note = null;
    /** 机器人和手柄用的口子，和真老街同名的那几个 */
    this.api = { list: () => this.goods(), buy: (key, at) => this.buy(key, at), cards: () => this.cards(), pick: (i) => { this.pickId = this.cards()[i].place; this.draw(); }, go: () => this.depart(), snap: () => this.snap };
  }
  async enter({ mode = 'free', sum = null } = {}) {
    const { game, ui, audio, state } = this; this.busy = false; this.snap = sum?.snap || state.d.street.snap; this.news = this.read();
    if (game.back) { if (game.back.sum) this.note = L('上一单没做完，牌给你留着', 'Last job was cut short. Same cards tonight.'); game.back = null; }
    if (state.from === 'bak') { this.note = L('存档坏了，用了上一次的备份', 'Save was damaged. Loaded the last backup.'); state.from = 'main'; }
    if (state.newer) this.note = L('存档来自更新的版本，请刷新页面', 'This save is from a newer version. Please refresh.');
    ui.screen.append(h('style', CSS), this.el); this.to(mode); this.off = state.bus.on('change', () => this.draw());
    audio.music(mode === 'title' ? 'title' : sum ? 'result' : 'hub', sum && !sum.ok ? .35 : .6); game.prefetch('heist');
    if (sum?.total) audio.play('total'); if (mode === 'garage') focus.set(this.el.querySelector('[data-key]')); // 焦点管理器自己会滚到看得见的地方
  }
  /** 标题和老街之间换页：焦点重新落到这一页的主按钮上 */
  to(mode) { this.mode = mode; this.unscope?.(); this.draw(); this.unscope = focus.scope(this.el, { start: () => this.el.querySelector('[data-start]'), back: () => mode !== 'title' && this.to('title') }); }
  update() { if (this.note && !this.game.switching) { this.ui.toast(this.note, 'info', 4200); this.note = null; } }
  exit() { this.off?.(); this.off = null; this.unscope?.(); this.unscope = null; this.el.remove(); }
  dispose() { this.el.replaceChildren(); }

  // ---------- 数据 ----------
  /** 揭幕队列念成几行字，念过就删（真老街会一条条演） */
  read() {
    const { state } = this, q = state.d.street.show.slice(), out = []; if (!q.length) return out;
    for (const x of q) {
      const t = { shop: () => L(`${SHOPS[x.id].name}${x.from ? `升到 ${x.to} 级` : '开张'}了`, `${SHOPS[x.id].name} ${x.from ? `is now level ${x.to}` : 'is open'}`), plaza: () => L(`广场上多了${PLAZA[x.id].name}`, `New on the plaza: ${PLAZA[x.id].name}`), relic: () => L(`${RELICS[x.id].name}回家了`, `${RELICS[x.id].name} came home`), set: () => L(`凑齐了一套：${SETS[x.id].name}`, `Set complete: ${SETS[x.id].name}`), box: () => L('街坊们用纸箱糊了一只猫，摆在金猫的位置上', 'The neighbors made a cardboard cat for the empty plinth'), chapter: () => L(`进了第 ${x.ch} 章`, `Chapter ${x.ch} begins`), gift: () => L('老朋友，帽兜给你留着呢', 'Kept your old hood for you.') }[x.k];
      if (t) out.push(t()); shown(state, x);
    }
    state.touch(); return out;
  }
  /** 能买的：[{ key, name, sub, cost, ok, why }]，还没做好的不列 */
  goods() {
    const { d } = this.state, L1 = [...GEAR_IDS.map((id) => ['gear:' + id, GEAR[id], d.gear[id], GEAR[id].max, GEAR[id].look[d.gear[id]]]), ...Object.values(SHOPS).map((s) => ['shop:' + s.id, s, d.street.shops[s.id], 2]), ...Object.values(PLAZA).filter((p) => p.price).map((p) => ['plaza:' + p.id, p, d.street.plaza[p.id] ? 1 : 0, 1])];
    return L1.map(([key, t, lv, max, look]) => { const r = canBuy(d, key), ch = key.startsWith('gear') ? t.ch[lv] : t.ch || (lv ? t.two : t.open); return { key, name: t.name, lv, max, sub: r.why === 'max' ? '' : look ? L(`下一级：${look}`, `Next: ${look}`) : '', cost: r.cost, ok: r.ok, why: r.why, say: r.why === 'chapter' ? L(`第 ${ch} 章`, `Chapter ${ch}`) : WHY[r.why] || money(r.cost) }; }).filter((x) => x.why !== 'soon');
  }
  /** 六家都能挑：今晚的牌里有的用今晚那张，别的临时编一张，同一晚不变。第一单永远是固定牌 */
  cards() {
    const { d } = this.state, had = d.night.cards, hand = d.stat.runs ? ensure(d) : []; if (hand !== had && d.stat.runs) queueMicrotask(() => this.state.touch());
    return banks().map((p, i) => (!d.stat.runs && p.id === 'corner' ? { place: p.id, first: true } : hand.find((c) => c.place === p.id) || blank({ place: p.id, seed: ((d.seed >>> 0) + d.night.no * 977 + i * 7919) % 2 ** 28 || 1 })));
  }
  buy(key, at) {
    const r = this.state.buy(key, at); this.audio.play(r.ok ? 'buy' : 'deny'); if (r.ok) this.ui.toast(L('买好了', 'Bought'), 'good', 1400);
    else if (r.why === 'cash') this.ui.toast(L(`还差 ${money(r.cost - this.state.d.cash)}`, `${money(r.cost - this.state.d.cash)} short`), 'bad'); return r;
  }
  depart() {
    if (this.busy) return null; this.busy = true; const { d } = this.state, card = this.cards().find((c) => c.place === this.pickId) || this.cards()[0], ch = placeOf(card.place).chapter; this.audio.play('board');
    return this.game.startRun(card.first ? null : card, ch > d.story.ch ? { force: { ch } } : {}); // 还没到那一章的银行：按那一章的行情试打，底子还是自己的
  }

  // ---------- 画面 ----------
  draw() {
    const top = this.el.firstChild?.scrollTop || 0; fill(this.el, this.mode === 'title' ? this.title() : this.page()); if (this.el.firstChild) this.el.firstChild.scrollTop = top;
  }
  tools() { const open = () => openSettings(this.ctx); return [fullButton(this.ctx, '.btn.ghost'), h('button.btn.ghost', { type: 'button', onclick: open, 'aria-label': L('设置', 'Settings') }, icon('gear'))]; }
  title() {
    const { d } = this.state, go = () => { this.audio.play('board'); if (!d.stat.runs) { this.pickId = 'corner'; this.depart(); return; } this.audio.music('hub', .6); this.to('free'); };
    return h('div.ts-title', titleLogo(), h('p', L('修好老街，把金猫搬回家', 'Fix the street. Bring the cat home.')), h('button.btn.gold', { type: 'button', 'data-start': '', onclick: go }, d.stat.runs ? L('接着干', 'Back to work') : L('开始', 'Play')), h('div.row-btns', this.tools()));
  }
  ticket() {
    const s = this.snap; if (!s) return null; const lost = s.gross - s.lost - s.net;
    return h('section.paper', h('h2', s.empty ? L('空车回来', 'Empty Van') : s.ok ? L('上一单', 'Last Job') : s.quit ? L('半路收工', 'Called Off') : L('失手了', 'Busted')), rowOf(placeOf(s.place).name, L(`${s.secs} 秒`, `${s.secs}s`)),
      s.lines.map((x) => rowOf(`${x.name} ×${x.n}`, money(x.value))), s.bonus.map((x) => rowOf(x.label, '+' + money(x.v))), s.lost ? rowOf(L('路上掉的', 'Lost on the road'), '-' + money(s.lost)) : null, lost > 0 ? rowOf(L('失手只留六成', 'Busted: you keep 60%'), '-' + money(lost)) : null, s.nearCash ? rowOf(L(`擦车 ×${s.near}`, `Near misses ×${s.near}`), '+' + money(s.nearCash)) : null, s.job.v ? rowOf(s.job.text, '+' + money(s.job.v)) : null,
      rowOf(L('到手', 'Take-home'), money(s.total), '.sum'), this.news.map((t) => h('p', t)));
  }
  kit() {
    const { state } = this, { d } = state, now = fix(d, d.kit.sets[d.kit.cur]), own = owned(d), ids = [...own.items, ...own.crew.filter((id) => id !== 'rabbit')];
    const flip = (id) => { const has = now.items.includes(id) || now.crew.includes(id), next = has ? take(now, id) : canAdd(d, now, id).ok ? put(now, id, d) : null; this.audio.play(next ? 'click' : 'deny'); if (!next) return; d.kit.sets[d.kit.cur] = next; state.touch(); };
    return h('section.paper', h('h2', L(`口袋 ${used(now)}/${cells(d)}`, `Pockets ${used(now)}/${cells(d)}`)), ids.length ? ids.map((id) => { const on = now.items.includes(id) || now.crew.includes(id); return h('button.ts-it', { type: 'button', 'aria-pressed': String(on), onclick: () => flip(id) }, h('span', (ITEMS[id] || CREW[id]).name || id), h('b', on ? L('带着', 'Packed') : '')); }) : h('p', L('还空着。店开起来，才有东西往里装。', 'Empty for now. Open some shops to fill them.')));
  }
  page() {
    const { d } = this.state, cs = this.cards(), pick = cs.find((c) => c.place === this.pickId) || cs[0]; this.pickId = pick.place;
    return h('div.ts', h('div.ts-in',
      h('div.ts-top', h('div', h('b', money(d.cash)), h('span', L(`街修好 ${sites(d)}/${SITES}`, `Street ${sites(d)}/${SITES}`))), h('i'), this.tools()),
      h('section.paper', h('h2', L('今晚去哪', 'Tonight')), cs.map((c) => { const p = placeOf(c.place), w = d.places[p.id]; return h('button.ts-it', { type: 'button', 'aria-pressed': String(p.id === pick.place), 'data-place': p.id, onclick: () => { this.pickId = p.id; this.audio.play('click'); this.draw(); } }, h('span', p.name, h('small', p.sub)), h('b', w ? `${w.wins}/${w.runs}` : '')); })),
      h('div.ts-col', this.ticket(), this.kit()),
      h('section.paper', { 'data-buy': '' }, h('h2', L('添置', 'Buy')), this.goods().map((x) => h('button.ts-it' + (x.ok ? '.can' : ''), { type: 'button', 'data-key': x.key, 'aria-disabled': x.ok ? null : 'true', onclick: () => this.buy(x.key) }, h('span', `${x.name} ${x.lv}/${x.max}`, x.sub ? h('small', x.sub) : null), h('b', x.say)))),
      h('div.ts-go', h('button.btn.gold', { type: 'button', 'data-start': '', 'data-go': '', onclick: () => this.depart() }, L('出发', 'Go')))));
  }
}
