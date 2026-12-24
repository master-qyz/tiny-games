// 升级条目：装备 / 车辆 / 团队 / 天赋 / 特权共用的一行卡片，以及价格按钮。
import { h, money, clamp } from '../core/util.js';
import { BANKS } from '../data/config.js';
import { icon } from '../ui/icons.js';
import { pips, setPips, effLine, kick } from '../ui/widgets.js';

/** 价格按钮。sync({cost, have, unit, max, label}) 刷新状态 */
export function priceButton(onclick) {
  const fill = h('i.pb-fill'), top = h('span.pb-top'), price = h('b.num'), low = h('span.pb-low');
  const el = h('button.pb', { type: 'button', onclick: () => onclick(el) }, fill, top, price, low);
  let key = '';
  el.sync = ({ cost, have, fmt = money, max = false, label = '', runs = 0, owned = '已满级' }) => {
    const can = !max && have >= cost;
    const k = [can, max, cost, label, runs, can || max ? 0 : Math.round((have / cost) * 60), can || max ? 0 : fmt(cost - have)].join();
    if (k === key) return;
    key = k;
    el.classList.toggle('can', can); el.classList.toggle('max', max);
    el.setAttribute('aria-disabled', !can);
    fill.style.transform = `scaleX(${can || max ? 0 : clamp(have / cost, 0, 1)})`;
    top.textContent = max ? '' : label;
    price.textContent = max ? owned : fmt(cost);
    low.textContent = can || max ? '' : runs === 1 ? '再干 1 单' : runs > 1 && runs < 100 ? `约 ${runs} 单` : `差 ${fmt(cost - have)}`;
    low.hidden = can || max; top.hidden = !top.textContent;
    el.setAttribute('aria-label', max ? owned : `${label || '升级'} ${fmt(cost)}${can ? '' : `，还差 ${fmt(cost - have)}`}`);
  };
  return el;
}

/** 一行升级。hub 提供 state / tryBuy / runsFor / best */
export function upgradeRow(hub, cat, def, { verb = '', firstVerb = '', compact = false } = {}) {
  const { state } = hub;
  if (!state.isListed(cat, def.id)) {
    return Object.assign(h('div.row.soon', h('div.row-ic', icon(def.id)), h('div.row-main', h('div.row-name', def.name), h('div.row-soon', icon('lock'), `攻下「${BANKS[def.bank].name}」后上架`))), { sync() {} });
  }
  const name = h('div.row-name', def.name), tag = h('span.tag.best', { hidden: true }, '推荐'), lvl = h('span.row-lv.num');
  const eff = h('div.row-eff'), desc = h('div.row-desc', def.desc || ''), pip = def.max <= 14 ? pips(0, def.max) : null;
  const btn = priceButton((b) => hub.tryBuy(cat, def.id, b));
  name.append(lvl, tag);
  const el = h('div.row' + (compact ? '.compact' : ''), { 'data-item': def.id }, h('div.row-ic', icon(def.id)), h('div.row-main', name, compact ? null : desc, eff, pip), btn);
  let last = -1;
  el.sync = () => {
    const lv = state.lvl(cat, def.id), max = state.isMax(cat, def.id), cost = max ? 0 : state.cost(cat, def.id), have = state.d[state.wallet(cat)];
    if (lv !== last) {
      if (last >= 0) kick(el, 'bump');
      last = lv;
      lvl.textContent = lv ? `Lv.${lv}` : '';
      eff.replaceChildren(effLine(def, lv, max));
      if (pip) setPips(pip, lv);
      el.classList.toggle('owned', lv > 0); el.classList.toggle('maxed', max);
    }
    btn.sync({ cost, have, max, label: lv ? verb : firstVerb || verb, runs: !max && have < cost ? hub.runsFor(cost - have) : 0 });
    tag.hidden = hub.best !== def.id;
  };
  el.btn = btn;
  return el;
}

/** 点数购买（天赋 / 特权）的小按钮行 */
export function pointRow(hub, cat, def, unit) {
  const { state } = hub;
  const pip = def.max <= 10 ? pips(0, def.max) : null, eff = h('div.row-eff'), lvl = h('span.row-lv.num');
  const btn = h('button.pt', { type: 'button', onclick: () => hub.tryBuy(cat, def.id, btn) });
  const el = h('div.row.compact.pointrow', { 'data-item': def.id }, h('div.row-ic', icon(def.id)), h('div.row-main', h('div.row-name', def.name, lvl), def.desc ? h('div.row-desc', def.desc) : null, eff, pip), btn);
  let last = -1, key = '';
  el.sync = () => {
    const lv = state.lvl(cat, def.id), max = state.isMax(cat, def.id), cost = max ? 0 : state.cost(cat, def.id), can = state.canBuy(cat, def.id);
    if (lv !== last) {
      if (last >= 0) kick(el, 'bump');
      last = lv; lvl.textContent = pip || !lv ? '' : `Lv.${lv}`; eff.replaceChildren(effLine(def, lv, max)); if (pip) setPips(pip, lv);
      el.classList.toggle('owned', lv > 0); el.classList.toggle('maxed', max);
    }
    const k = can + '|' + max + '|' + cost;
    if (k !== key) {
      key = k; btn.classList.toggle('can', can); btn.classList.toggle('max', max); btn.setAttribute('aria-disabled', !can);
      btn.replaceChildren(...(max ? [icon('check')] : [icon('plus'), h('span', cost > 1 || unit !== '点' ? `${cost} ${unit}` : '1 点')]));
      btn.setAttribute('aria-label', max ? '已满级' : `升级 ${def.name}，需要 ${cost} ${unit}`);
    }
  };
  return el;
}
