// 回家那三分钟盖在画面上的东西：黑幕和那句开场字、按键提示、暂停键、照片、签收单。全是现成字号和纸面，样式在 home.css。
//   new HomeUi(S, { pause, skip })；veil(字|null, 秒) dark(k) say(整句带 {action}) skip(0..1|null) photo(旧, 新) receipt(行) done() 收走
import { h } from '../../../core/util.js';
import { focus } from '../../../core/focus.js';
import { keyed } from '../../../core/keys.js';
import { L } from '../../../i18n.js';
import { icon } from '../../../ui/icons.js';
import { GATE_IDS, GATES, RECEIPT } from '../../../data/finale.js';
import { SHOPS } from '../../../data/street.js';
import { SHOP_AT } from '../../../data/town.js';
import { FOLK } from '../../../data/folk.js';
import './home.css';

/** 到场帮过忙的街坊，照关口的次序。配重那关来的是车库里吃面的棕熊，不是看车库的兔子 */
export const helpers = (friends = {}) => [...new Set(GATE_IDS.filter((id) => friends[id]).map((id) => (id === 'block' ? 'bear' : SHOP_AT[GATES[id].shop].who)))];
/**
 * 签收单上的字，逐字照 data/finale.js。f = story.finale：flew 路上一共拍飞几辆，friends 哪几关有街坊来帮忙
 * → [{ k 栏目, v 内容 }]
 */
export function slip(f = {}) {
  const names = helpers(f.friends).map((id) => L(...(FOLK[id]?.name || [SHOPS[id]?.name, id]))), who = names.length ? names.join(L('、', ', ')) : L(...RECEIPT.every);
  return RECEIPT.rows.map(([k, v]) => ({ k: L(...k), v: L(...v).replace('{n}', f.flew | 0).replace('{names}', who) }));
}
/** 盖在签收单上的爪印：一个掌垫四个指头 */
const paw = () => h('div.hm-seal', { 'aria-label': L(...RECEIPT.seal), role: 'img' }, h('i'), h('i'), h('i'), h('i'), h('i'));

export class HomeUi {
  constructor(S, { pause, skip }) {
    this.S = S; this.word = h('p'); this.black = h('div.hm-veil', this.word); this.tip = h('div.hm-tip', { hidden: true }); this.bar = h('i'); this.jump = h('button.hm-skip', { type: 'button', hidden: true, onclick: () => { if (!this.jump.hidden) skip(); } }, h('span.only-touch', L('跳过', 'Skip')), h('span.no-touch', keyed(L('按住 {action} 跳过', 'Hold {action} to skip'))), this.bar); this.flash = h('div.hm-flash'); this.desk = h('div.hm-desk');
    this.stop = h('button.hm-pause', { type: 'button', 'aria-label': L('暂停', 'Pause'), onclick: pause }, icon('pause')); this.el = h('div.hm', this.desk, this.flash, this.tip, this.jump, this.stop, this.black); S.el.append(this.el); S.el.dataset.home = '1'; this.k = 1; this.said = null;
  }
  /** 黑幕上的一句字 */
  title(text) { this.word.textContent = text || ''; this.word.classList.toggle('in', !!text); }
  /** 黑到几成 */
  dark(k) { this.k = k; this.black.style.opacity = k; this.black.style.visibility = k > .004 ? 'visible' : 'hidden'; }
  /** 屏幕下面那条提示；null 收起来。一样的字不重画 */
  say(text) { if (text === this.said) return; this.said = text; this.tip.hidden = !text; if (text) { this.tip.replaceChildren(...keyed(text)); this.tip.classList.remove('in'); void this.tip.offsetWidth; this.tip.classList.add('in'); } }
  /** 点一下跳过这一段。键盘和手柄按住动作键时，底边显示进度 */
  skip(k) { const hide = k === null; if (this.jump.hidden !== hide) this.jump.hidden = hide; if (!hide) this.bar.style.transform = `scaleX(${k.toFixed(3)})`; }
  /** 咔嚓一下 */
  snap() { this.flash.classList.remove('go'); void this.flash.offsetWidth; this.flash.classList.add('go'); }
  /** 新照片盖在旧照片上，同一个角度；split() 以后两张并排（竖屏一上一下） */
  photo(old, now) {
    const card = (c, cls, t) => h('figure.hm-photo.' + cls, c || h('div.hm-blank'), h('figcaption', t)); this.shots = h('div.hm-shots', card(old, 'was', L('那一年', 'Back then')), card(now, 'now', L('今晚', 'Tonight'))); this.desk.replaceChildren(this.shots); void this.shots.offsetWidth; this.shots.classList.add('in');
    return { split: () => this.shots?.classList.add('split'), lay: (k) => { const n = this.shots?.lastChild; if (n) n.style.opacity = k; }, off: () => this.shots?.classList.add('out') };
  }
  /** 签收单。line(i) 打出第 i 行，seal() 盖爪印、露出按钮；done 按了按钮 */
  receipt(rows, done) {
    const list = rows.map((r) => h('li', h('span', r.k), h('b', r.v))), btn = h('button.btn.gold', { type: 'button', 'data-focus': 'homedone', disabled: true, onclick: done }, L('回到街上', 'Back to the Street')), box = h('div.hm-slip.paper', { role: 'dialog', 'aria-label': L(...RECEIPT.head) }, h('h2', L(...RECEIPT.head)), h('ul', list), paw());
    // 签收单独占焦点。B 签收回街，Esc 和开始键仍然暂停。
    this.off = focus.scope(this.el, { start: btn, back: () => { if (!btn.disabled) done(); }, keys: { ESC: () => this.stop.click() } }); this.slip = h('div.hm-slips', box, btn); this.desk.replaceChildren(this.slip); return { n: list.length, line: (i) => list[i]?.classList.add('in'), seal: () => { box.classList.add('sealed'); btn.disabled = false; btn.classList.add('in'); }, ready: () => { this.S._unlock?.(); focus.set(btn); } };
  }
  clear() { this.desk.replaceChildren(); this.shots = this.slip = null; }
  done() { this.off?.(); this.el.remove(); delete this.S.el.dataset.home; }
}
