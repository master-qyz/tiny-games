// 配口袋：上面三套配法和一条腰带，中间八派圆章和拥有的道具、伙计，下面一张小条（名字、说明、代价、怎么用），最底下说缺什么。
// 点一下放进去，再点拿出来；不做拖拽，触屏容易误触。没有的东西一样都不出现。
// 只管画和改 save.kit：改完叫 onChange(现在这套)，存盘、发事件、换车尾摆设由宿主做。root 多大就摆多大，宿主只给一个有宽有高的框。
import { h, fill } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { watchFit } from '../../core/ui.js';
import { focus } from '../../core/focus.js';
import { keyed } from '../../core/keys.js';
import { L } from '../../i18n.js';
import { COLS, CREW, HOW, ITEMS, NAMES, ODD, SCHOOLS, TEXT } from '../../data/kit.js';
import { KIT } from '../../data/tune.js';
import * as K from '../../game/kit.js';
import { ICONS } from '../icons/kit.js';
import { icon } from '../icons.js';
import { nameInput } from '../nameInput.js';
import { kick } from '../widgets.js';
import './kit.css';

/** 口袋这一块的图标节点；不是我这块的（钱、箱子、勾）照旧问公共图标 */
export const pic = (id, cls = '') => (ICONS[id] ? h('span.ic' + cls, { 'aria-hidden': 'true', html: `<svg viewBox="0 0 32 32">${ICONS[id]}<g class="sh" clip-path="url(#ic-half)">${ICONS[id]}</g></svg>` }) : icon(id, cls.slice(1).replaceAll('.', ' ')));
export const colOf = (id) => (id in CREW ? 'crew' : ITEMS[id]?.col), hueOf = (id) => SCHOOLS[colOf(id)]?.hue || '#7d6a58';
const pockets = (n) => L(`占 ${n} 格`, n === 1 ? '1 pocket' : `${n} pockets`);
/** 怎么用。触屏上道具键的图标就是这件东西自己 */
const how = (id) => keyed(HOW[id]).map((n) => { if (n.dataset?.k === 'tool' && document.documentElement.dataset.dev === 'touch') n.replaceChildren(pic(id)); return n; });
/** 一件东西的说明：名字、哪一派、占几格、说明、代价、怎么用。三选一也用它 */
export const detail = (id, { size = true } = {}) => { const t = TEXT[id], c = colOf(id); return [
  h('div.kp-dh', h('b', t.name), c && h('span.kp-chip', { style: { '--hue': hueOf(id) } }, pic('sch_' + c), SCHOOLS[c].name), size && h('span.kp-size', pockets(K.sizeOf(id)))),
  h('p', t.does), h('p.cost', icon('minus'), h('span', t.cost)), HOW[id] ? h('p.use', how(id)) : null,
]; };
/** 招牌亮了没有、亮了多两样什么、还差几格 */
const school = (c, n) => { const s = SCHOOLS[c], left = KIT.signAt - n; return [
  h('div.kp-dh', h('b', s.name), h('span.kp-chip', { style: { '--hue': s.hue } }, pic('sch_' + c), s.mark), h('span.kp-size', left > 0 ? L(`还差 ${left} 格`, `${left} more to go`) : L('亮了', 'Lit'))),
  h('p.way', icon('lock'), h('span', s.bank)), h('p.way', icon('route'), h('span', s.road)),
]; };
/** 放不下、换下来的时候说清为什么 */
const WHY = {
  full: () => L('格子不够，先拿一件出来', 'No room. Take something out first.'),
  key: (x) => L(`要按键的只能带一件，${x}换下来了`, `One gadget on the button at a time. ${x}: out.`),
  ban: (x) => L(`车只有一个样子，${x}换下来了`, `One van, one look. ${x}: out.`),
  here: () => L('他坐着副驾驶呢，已经带上了', 'Already riding in the front seat.'),
};

export function mountKit(root, { save, card = null, onChange = () => {}, onClose = null, onNo = null }) {
  const cur = () => save.kit.sets[save.kit.cur], dev = document.documentElement.dataset, nav = () => !!dev.nav || dev.dev === 'pad', at = (id) => focus.cur()?.dataset?.focus === id; let own, sel = null, naming = null, say = null;
  const sets = h('div.kp-sets', { role: 'tablist', 'aria-label': L('三套配法', 'Three Loadouts') }, Array.from({ length: KIT.sets }, (_, i) => h('button.kp-set', { type: 'button', role: 'tab', 'data-focus': 'set' + i, onclick: () => turn(i) }, h('i.num', String(i + 1)), h('span')))), belt = h('div.kp-belt'), marks = h('div.kp-marks'), grid = h('div.kp-grid'), body = h('div.kp-body.scroll', marks, grid), info = h('div.kp-info', { 'aria-live': 'polite' }), tips = h('div.kp-tips');
  const pen = h('button.kp-ib', { type: 'button', 'data-focus': 'pen', 'aria-label': L('改名', 'Rename'), onclick: () => rename() }, pic('kp_pen')), shut = onClose && h('button.kp-ib', { type: 'button', 'data-focus': 'shut', 'aria-label': L('返回', 'Back'), onclick: () => onClose() }, icon('close'));
  const head = h('div.kp-head'), inner = h('div.kp-in.scroll', head, belt, body, info, tips, h('div.kp-keys.only-pad', keys()), h('div.kp-keys.only-kbm', keys())), el = h('section.kp.paper', { 'aria-label': L('口袋', 'Pockets') }, inner); root.append(el); watchFit(body); watchFit(inner);
  const off = focus.scope(el, { start: () => belt.querySelector('.gap') || grid.querySelector('button') || belt.querySelector('button'), back: () => (naming ? named() : onClose?.()), tabs: () => (naming ? [] : [...sets.children]), keys: { X: () => (naming ? named() : rename()), Y: () => { if (sel in CREW) ride(sel); } } });
  function keys() { return [h('span', keyed(L('{x} 改名', '{x} Rename'))), h('span', keyed(L('{y} 坐副驾驶', '{y} Front Seat'))), h('span', keyed(L('{tabs} 换一套', '{tabs} Switch Set')))]; }

  // ---------- 改 ----------
  /** 存下来、告诉宿主、重画。keep 之后焦点还在原来那个格子上 */
  function commit(next, note = null) { const lit = K.signs(cur()); K.saveKit(save, next); say = note; onChange(cur()); paint(); for (const c of K.signs(cur())) if (!lit.includes(c)) kick(marks.querySelector(`[data-focus="sch_${c}"]`), 'glow'); }
  const nope = (why, node) => { say = { t: WHY[why](), bad: true }; paintInfo(); kick(belt, 'no'); kick(node, 'no'); onNo?.(why); };
  function toggle(id, node) {
    const k = cur(); sel = id; if (k.items.includes(id) || k.crew.includes(id)) return commit(K.take(k, id)); if (k.seat === id) return nope('here', node);
    const r = K.canAdd(save, k, id); if (!r.ok) return nope(r.why || 'full', node);
    commit(K.put(k, id, save), r.drop.length ? { t: WHY[r.why](r.drop.map(K.nameOf).join(L('、', ', '))) } : null); kick(belt.querySelector(`[data-id="${id}"]`), 'in');
  }
  const ride = (id) => { sel = id; const k = cur(); if (k.seat !== id && own.crew.includes(id)) commit(K.seat(k, id)); else paintInfo(); };
  /** 副驾驶那一格：点一下换下一位，格子里的伙计会和他换座 */
  const nextSeat = () => { const c = own.crew; ride(c[(c.indexOf(cur().seat) + 1) % c.length]); };
  const show = (id) => { if (sel === id && !say) return; sel = id; say = null; paintInfo(); };
  function turn(i) { if (i === save.kit.cur) return; K.saveKit(save, K.fix(save, K.useKit(save, i))); say = null; sel = null; onChange(cur()); paint(); }
  function rename() {
    if (naming) return; const was = cur().name; let v = was, ime = false;
    naming = nameInput({ value: was, max: KIT.nameMax[1], pool: NAMES, label: L('配法的名字', 'Loadout Name'), onchange: (x) => { v = x; if (!ime) trim(); } });
    const trim = () => { const c = K.cleanName(v); if (c.length < v.trim().length) naming.input.value = v = c; }; naming.input.placeholder = K.autoName(cur());
    naming.input.addEventListener('compositionstart', () => { ime = true; }); naming.input.addEventListener('compositionend', () => { ime = false; v = naming.input.value; trim(); });
    naming.input.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) { e.preventDefault(); named(); } }); // 打完字回车、Esc 都算写好了
    naming.done = () => { K.nameKit(save, v); }; paintHead(); if (dev.dev !== 'touch') focus.set(focus.host.input?.device === 'pad' ? naming.querySelector('button') : naming.input);
  }
  function named() { if (!naming) return; naming.done(); naming = null; paintHead(); focus.set(pen); onChange(cur()); }

  // ---------- 画 ----------
  function paintHead() {
    head.classList.toggle('naming', !!naming); if (naming) { fill(head, naming, h('button.btn.kp-ok', { type: 'button', 'data-focus': 'named', onclick: named }, L('好了', 'Done'))); return; }
    [...sets.children].forEach((b, i) => { const q = save.kit.sets[i], t = i === save.kit.cur || q && (q.name || q.items.length || q.crew.length) ? K.kitName(save, i) : L('空着', 'Empty'); b.setAttribute('aria-selected', String(i === save.kit.cur)); b.setAttribute('aria-label', L(`第 ${i + 1} 套：${t}`, `Set ${i + 1}: ${t}`)); b.lastChild.textContent = t.replace(/一队$/, '一\u2060队'); }); // 折行时“一队”不拆开
    if (sets.parentNode !== head) fill(head, sets, pen, shut);
  }
  function paintBelt() {
    const k = cur(), n = K.cells(save), free = n - K.used(k), all = [...k.items, ...k.crew]; belt.style.setProperty('--n', n);
    const slots = all.map((id, i) => h('button.kp-slot', { type: 'button', 'data-focus': 'slot' + i, 'data-id': id, 'aria-label': L(`${K.nameOf(id)}，点一下拿出来`, `${K.nameOf(id)}. Take it out`), style: { '--hue': hueOf(id), gridColumn: 'span ' + K.sizeOf(id) }, onfocus: () => show(id), onclick: () => toggle(id) }, pic(id)));
    for (let i = 0; i < free; i++) slots.push(h('button.kp-slot.gap', { type: 'button', 'data-focus': 'slot' + (all.length + i), 'aria-label': L('空格', 'Empty pocket'), onclick: hint }, icon('plus')));
    fill(belt, h('div.kp-cells' + (n > 4 ? '.many' : ''), slots), h('button.kp-slot.kp-seat', { type: 'button', 'data-focus': 'seat', 'aria-label': L(`副驾驶：${K.nameOf(k.seat)}`, `Front seat: ${K.nameOf(k.seat)}`), onfocus: () => show(k.seat), onclick: nextSeat }, pic(k.seat), h('small', L('副驾驶', 'Front'))));
  }
  /** 点了空格：晃一下还能放的那些，方向键的焦点跳到第一件 */
  function hint() { const can = [...grid.children].filter((b) => b.getAttribute('aria-pressed') === 'false' && K.canAdd(save, cur(), b.dataset.focus).ok); for (const b of can) kick(b, 'in'); if (can[0] && nav()) focus.set(can[0]); }
  function paintMarks() {
    const c = K.colors(cur()), lit = K.signs(cur());
    for (const b of marks.children) { const id = b.dataset.focus.slice(4), n = Math.min(KIT.signAt, c[id] || 0); b.classList.toggle('on', lit.includes(id)); b.style.setProperty('--p', n / KIT.signAt); b.setAttribute('aria-label', L(`${SCHOOLS[id].name}，${n}/${KIT.signAt} 格`, `${SCHOOLS[id].name}, ${n}/${KIT.signAt} pockets`)); }
  }
  function paintGrid() { const k = cur(); for (const b of grid.children) { const id = b.dataset.focus, on = k.items.includes(id) || k.crew.includes(id), sit = k.seat === id; b.setAttribute('aria-pressed', String(on || sit)); b.classList.toggle('sit', sit); } }
  function paintInfo() {
    const k = cur(); if (!sel) sel = k.items[0] || k.crew[0] || own.items[0] || k.seat; const sch = sel.startsWith('sch_') ? sel.slice(4) : null, had = at('ride');
    fill(info, h('div.kp-dp', { style: { '--hue': sch ? SCHOOLS[sch].hue : hueOf(sel) } }, pic(sel)), h('div.kp-dt', sch ? school(sch, K.colors(k)[sch] || 0) : detail(sel)), sel in CREW && k.seat !== sel ? h('button.btn.ghost.kp-ride', { type: 'button', 'data-focus': 'ride', onclick: () => ride(sel) }, L('坐副驾驶', 'Front Seat')) : null, say && h('div.kp-say' + (say.bad ? '.bad' : ''), say.t));
    if (had) focus.set(info.querySelector('.kp-ride') || belt.querySelector('.kp-seat'));
  }
  function paintTips() {
    const k = cur(), odd = ODD.filter(([a, b]) => k.items.includes(a) && k.items.includes(b)).map((x) => L(x[2], x[3])), never = save.kit.sets.every((s) => !s?.items.length && !s?.crew.length), tip = never && (own.items.length || own.crew.length > 1) ? [L('放进口袋才会用上', 'Pack it to use it')] : [...odd, ...K.advice(save, k, card).map((x) => L(...x))];
    fill(tips, tip.slice(0, 2).map((t) => h('p', icon('up'), h('span', t))));
  }
  /** 重画会把腰带上的按钮换掉：用方向键走的，画完停回同一格；鼠标、手指点的不用还 */
  function paint() { const f = focus.cur()?.dataset?.focus; if (!naming) paintHead(); paintBelt(); paintMarks(); paintGrid(); paintInfo(); paintTips(); if (f && nav() && !focus.cur()) { const n = el.querySelector(`[data-focus="${f}"]`); if (n) focus.set(n); } }
  /** 店开了、存档变了：从头来一遍 */
  function refresh() {
    K.saveKit(save, K.fix(save, cur() || K.useKit(save, save.kit.cur))); own = K.owned(save); const rank = (id) => (COLS.indexOf(colOf(id)) + 1 || COLS.length + 1) * 100, top = body.scrollTop; // 按颜色排，没颜色的在最后；伙计跟在“人”这一派里
    const all = [...own.items, ...own.crew].map((id, i) => [id, rank(id) + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    fill(marks, COLS.map((c) => h('button.kp-mark', { type: 'button', 'data-focus': 'sch_' + c, style: { '--hue': SCHOOLS[c].hue }, onfocus: () => show('sch_' + c), onclick: () => show('sch_' + c) }, h('i', pic('sch_' + c)))));
    fill(grid, all.map((id) => { const b = h('button.kp-tile', { type: 'button', 'data-focus': id, style: { '--hue': hueOf(id) }, onfocus: () => show(id), onclick: () => toggle(id, b) }, pic(id), h('span', TEXT[id].name), h('em', colOf(id) ? SCHOOLS[colOf(id)].tag : ''), h('i.dots', Array.from({ length: K.sizeOf(id) }, () => h('i')))); return b; }), own.items.length < 2 ? h('p.kp-none', L('街上的店开张了，就有新家伙可带', 'Open a shop on the street to get new gadgets.')) : null);
    paint(); body.scrollTop = top;
  }
  refresh();
  return { refresh, el, dispose() { if (naming) { naming.done(); naming = null; } off(); el.remove(); } };
}
