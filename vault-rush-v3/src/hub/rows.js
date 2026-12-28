// 升级条目：装备 / 车辆 / 团队 / 天赋 / 特权共用的一张票据。左边是东西，右边是可以撕下来的票根（价格按钮）。
import { h, money, clamp } from '../core/util.js';
import { BANKS } from '../data/config.js';
import { STAGES, nextStage, vanNote, gearNote } from '../data/stages.js';
import { KEYCAP } from '../core/input.js';
import { icon } from '../ui/icons.js';
import { pips, setPips, effLine, kick, stampMark } from '../ui/widgets.js';

/** 票根。sync({cost, have, unit, max, label, locked}) 刷新状态；locked：已拥有但要先攻下某家银行才能继续升 */
export function priceButton(onclick) {
  const fill = h('i.pb-fill'), top = h('span.pb-top'), price = h('b.num'), low = h('span.pb-low');
  const el = h('button.pb', { type: 'button', onclick: () => onclick(el) }, fill, top, price, low);
  let key = '', shown = '';
  el.sync = ({ cost, have, fmt = money, max = false, label = '', runs = 0, owned = '已满级', locked = false }) => {
    if (locked) {
      if (key === 'locked') return; key = 'locked';
      el.classList.remove('can', 'max'); el.classList.add('locked'); el.setAttribute('aria-disabled', true); el.setAttribute('aria-label', '尚未开放');
      fill.style.transform = 'scaleX(0)'; top.hidden = low.hidden = true; price.replaceChildren(icon('lock')); shown = ''; return;
    }
    el.classList.remove('locked');
    const can = !max && have >= cost, lack = can || max ? '' : fmt(cost - have), far = lack && runs ? (runs > 99 ? '还差很多单' : `再干约 ${runs} 单`) : '';
    const k = [can, max, cost, far || label, can || max ? 0 : Math.round((have / cost) * 60), lack].join();
    if (k === key) return;
    key = k;
    el.classList.toggle('can', can); el.classList.toggle('max', max);
    el.setAttribute('aria-disabled', !can);
    fill.style.transform = `scaleX(${can || max ? 0 : clamp(have / cost, 0, 1)})`;
    top.textContent = max ? '' : far || label; // 买不起时换成大约还要干几单，平板上没有悬停提示
    const text = max ? owned : fmt(cost);
    if (text !== shown) { price.textContent = text; if (shown) kick(price, 'tick'); shown = text; } // 价格换了就像里程表一样翻上来
    low.textContent = lack ? `还差 ${lack}` : '';
    low.hidden = !lack; top.hidden = !top.textContent;
    el.setAttribute('aria-label', max ? owned : `${label || '升级'} ${fmt(cost)}${can ? '' : `，还差 ${lack}${far ? `，${far}` : ''}`}`);
  };
  return el;
}

/** 成交：在条目上盖一枚章，盖完自己消失 */
export function stampRow(row, text) {
  row.querySelector('.rs.done')?.remove();
  const s = stampMark(text, '.in.done'); row.append(s);
  s.addEventListener('animationend', (e) => { if (e.animationName === 'stamp-out') s.remove(); });
}

/** 主动道具的用法，按输入方式写键名或按钮名 */
const useText = (hub, def) => (!def.use ? '' : hub.ctx.input.touch ? `点「${def.use[1]}」使用。` : `按 ${KEYCAP[def.use[0]]} 使用。`);
/** 还没上架的东西：只露一个剪影，写明什么时候有 */
export const soonRow = (pic, name, text) => Object.assign(h('div.row.soon', pic, h('div.row-main', h('div.row-name', name), h('div.row-soon', icon('lock'), text))), { sync() {} });

/** 下一次外形变化。再买一级就换样时整条点亮；大样子都换完了就写下一级添什么 */
function lookLine() {
  const tag = h('i'), text = h('b'), el = h('div.row-look', tag, text);
  el.sync = (id, lv, max) => {
    const n = max ? null : nextStage(id, lv), hot = !!n && n.lv === lv + 1, note = n || max ? '' : vanNote(id, lv + 1) || gearNote(id, lv + 1); el.hidden = !n && !note; if (el.hidden) return;
    tag.textContent = hot ? '下一级变样' : n ? `Lv.${n.lv} 变样` : '下一级'; text.textContent = n ? n.name : note; el.classList.toggle('hot', hot);
  };
  return el;
}

/** 一行升级。hub 提供 state / tryBuy / runsFor / best；pic 为自带的插画，缺省用图标 */
export function upgradeRow(hub, cat, def, { verb = '', firstVerb = '', pic = null } = {}) {
  const { state } = hub, listed = state.isListed(cat, def.id), at = BANKS[def.bank ?? 0].name, img = pic || h('div.row-ic', icon(def.id));
  if (!listed && !state.lvl(cat, def.id)) return soonRow(img, def.name, `攻下「${at}」后上架`); // 已经拥有的（如转生后留下的队员）照常显示
  const name = h('div.row-name', def.name), tag = h('span.tag.best', { hidden: true }, '推荐'), lvl = h('span.row-lv.num');
  const eff = h('div.row-eff'), desc = h('div.row-desc', (def.desc || '') + useText(hub, def)), pip = def.max <= 14 ? pips(0, def.max) : null, ST = cat === 'up' && STAGES[def.id], look = ST ? lookLine() : null;
  if (ST && pip) for (const [n] of ST) pip.children[n - 1]?.classList.add('st'); // 会换样的那几级，圆点换成大菱形
  const btn = priceButton((b) => hub.tryBuy(cat, def.id, b));
  name.append(lvl, tag);
  const el = h('div.row' + (pic ? '.haspic' : ''), { 'data-item': def.id }, img, h('div.row-main', name, desc, eff, look, pip, listed || state.isMax(cat, def.id) ? null : h('div.row-soon', icon('lock'), `攻下「${at}」后可继续${verb}`)), btn);
  let last = -1;
  el.sync = () => {
    const lv = state.lvl(cat, def.id), max = state.isMax(cat, def.id), cost = max ? 0 : state.cost(cat, def.id), have = state.d[state.wallet(cat)];
    if (lv !== last) {
      if (last >= 0) { kick(el, 'bump'); stampRow(el, max ? '满级' : '成交'); }
      last = lv;
      lvl.textContent = lv ? `Lv.${lv}` : '';
      eff.replaceChildren(effLine(def, lv, max || !listed));
      if (pip) setPips(pip, lv); look?.sync(def.id, lv, max);
      el.classList.toggle('owned', lv > 0); el.classList.toggle('maxed', max);
    }
    btn.sync({ cost, have, max, locked: !listed && !max, label: lv ? verb : firstVerb || verb, runs: !max && have < cost ? hub.runsFor(cost - have) : 0 });
    tag.hidden = hub.best !== def.id;
  };
  el.btn = btn;
  return el;
}

/** 点数购买（天赋 / 特权）的小票 */
export function pointRow(hub, cat, def, unit) {
  const { state } = hub;
  const pip = def.max <= 10 ? pips(0, def.max) : null, eff = h('div.row-eff'), lvl = h('span.row-lv.num');
  const btn = h('button.pt', { type: 'button', onclick: () => hub.tryBuy(cat, def.id, btn) });
  const el = h('div.row.pointrow', { 'data-item': def.id }, h('div.row-ic', icon(def.id)), h('div.row-main', h('div.row-name', def.name, lvl, pip), def.desc ? h('div.row-desc', def.desc) : null, eff), btn);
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
      btn.replaceChildren(...(max ? [icon('check'), h('span', '学满')] : [icon('plus'), h('span', cost > 1 || unit !== '点' ? `${cost} ${unit}` : '1 点')]));
      btn.setAttribute('aria-label', max ? '已满级' : `升级 ${def.name}，需要 ${cost} ${unit}`);
    }
  };
  return el;
}
