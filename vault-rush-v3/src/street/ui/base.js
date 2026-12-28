// 底子：猫五样、车四样，一页看完。按住付钱，买了当场换上，在车库里转给你看。车库（hub/garage.js）没搭好之前先看街上那辆车。
import { h, fill, money } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { GEAR, GEAR_IDS, ON_VAN } from '../../data/gear.js';
import { banks } from '../../data/places.js';
import { canBuy } from '../../game/eco.js';
import { icon } from '../../ui/icons.js';
import { bricks, payBtn, sheet, whyNot } from './parts.js';

const isVan = (id) => ON_VAN.includes(id), CATS = GEAR_IDS.filter((id) => !isVan(id)), num = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
/** 这一级换来什么，说成一句：第一条会动的数，[现在, 以后] */
const SAY = {
  bagCap: [L('一趟能装', 'Bag holds'), num], grabRate: [L('扫钞每秒', 'Cash per second'), num], stackMax: [L('金塔叠到', 'Tower height'), num], moveSpeed: [L('跑多快', 'Run speed'), num], timeBonus: [L('安静多几秒', 'Extra quiet seconds'), num], vanSlots: [L('车位', 'Space'), num], topSpeed: [L('最快', 'Top speed'), (v) => Math.round(v * 100) + '%'], armorHP: [L('车有多耐撞', 'Van toughness'), num], nitro: [L('氮气几罐', 'Nitro tanks'), num],
};
const first = (id) => { const e = GEAR[id].eff, k = Object.keys(e).find((x) => SAY[x]) || Object.keys(e)[0]; return [k, e[k]]; };
const gain = (id, lv) => { const [k, v] = first(id), [t, f] = SAY[k] || [GEAR[id].desc, num]; if (typeof v[lv] !== 'number') return h('span.bs-eff', GEAR[id].desc); return h('span.bs-eff', t, h('span.bs-v', h('b.num', f(v[lv])), lv + 1 < v.length ? [h('i', '→'), h('b.num.up', f(v[lv + 1]))] : null)); };

export function mountBase(S, { id = null } = {}) {
  let off = null, on = id || CATS.concat(ON_VAN).find((x) => canBuy(S.state.d, 'gear:' + x).ok) || 'backpack', hits = new Map(); const list = h('div.bs-list'), sh = sheet({ title: L('底子', 'Basics'), side: h('small.sp-side', L('一直带在身上，不占口袋', 'Always on you. Takes no pocket space')), cls: '.base', onclose: () => S.close(), body: list }); S.host.append(sh.el);
  const look = (x) => { if (on === x) return; on = x; S.indoor?.look(x, isVan(x)); };
  function row(x) {
    const { d } = S.state, g = GEAR[x], lv = d.gear[x] || 0, r = canBuy(d, 'gear:' + x), top = lv >= g.max, late = r.why === 'chapter', next = top ? '' : g.look[lv];
    const tail = top ? h('em.bs-top', L('齐了', 'Complete')) : late ? h('em.bs-top', L(`第 ${g.ch[lv]} 章见`, `Chapter ${g.ch[lv]}`)) : payBtn(S, { cls: '.sm' + (r.ok ? '' : '.off'), kids: [h('b.num', money(r.cost)), r.ok ? null : h('small', whyNot(r, d))], can: () => canBuy(S.state.d, 'gear:' + x).ok, no: () => { look(x); S.audio.play('deny'); }, attrs: { 'data-focus': 'g-' + x, 'aria-disabled': String(!r.ok), 'aria-label': `${g.name}, ${next}, ${money(r.cost)}`, onfocus: () => look(x) }, pay: () => pay(x) });
    const el = h('div.bs-row' + (r.ok ? '.can' : ''), { 'data-gear': x, onpointerdown: () => look(x) }, h('span.bs-ic', icon(x)), h('span.bs-t', h('span.bs-n', h('b', g.name), bricks(lv, g.max)), next ? h('small', next) : h('small', g.look[g.max - 1]), gain(x, lv)), tail); hits.set(x, el); return el;
  }
  /** 单子最底下：六家的镇店货，点了镜头过去看柜子 */
  const shelf = () => { const all = banks(), n = all.filter((b) => S.state.d.places[b.id]?.jack).length; return h('button.sp-row.have.bs-case', { type: 'button', 'data-focus': 'case', onclick: () => { if (!S.indoor) return; on = null; S.audio.play('tab'); S.indoor.focus('trophy'); } }, h('span.sp-rt', h('b', L('看看柜子', 'The display case')), h('small', L('每家银行一件镇店货', 'One prize from every bank'))), h('em.num', `${n}/${all.length}`)); };
  function draw() { const at = sh.main.scrollTop, cur = focus.cur()?.dataset?.focus; hits = new Map(); fill(list, h('h3', icon('gloves'), L('猫身上', 'The Cat')), CATS.map(row), h('h3', icon('engine'), L('车上', 'The Van')), ON_VAN.map(row), S.engine.tier ? shelf() : null); sh.main.scrollTop = at; const n = cur && sh.el.querySelector(`[data-focus="${cur}"]`); if (n) S.focusTo(n); }
  function pay(x) { const r = S.buy('gear', x); if (!r.ok) return; S.state.flushNow?.(); on = x; S.indoor?.react(x, S.state.d.gear[x], isVan(x)); draw(); const el = hits.get(x); if (el) { el.classList.add('got'); setTimeout(() => el.classList.remove('got'), 700); } }
  draw(); off = focus.scope(sh.el, { start: () => sh.el.querySelector('.sp-pay:not(.off)') || sh.el.querySelector('.sp-pay') || sh.shut, back: () => S.close() }); S.cam.to('garage', .6);
  const self = { el: sh.el, refresh: draw, dispose() { off?.(); S.leaveGarage(); sh.el.remove(); } }; S.enterGarage(() => on); return self;
}
