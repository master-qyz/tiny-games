// 道具页：从上往下是一句话（有几格、怎么放）、一条腰带、选中那件的说明、拥有的道具和伙计、凑齐同一派的加成、怎么拿到下一件；打过三单以后最上面多三套搭配。
// 点一下放进去，再点拿出来；不做拖拽，触屏容易误触。没有的东西不占地方，只在最下面说去哪家店拿。
// 只管画和改 save.kit：改完叫 onChange(现在这套)，存盘、发事件、换车尾摆设由宿主做。onShop(店) 点了“下一件”里的哪家店；不给就只写字。
// forbid：今晚带不了的（零号金库、借拖车那晚）→ 放不进去，已经在里头的盖上灰，写清楚；badge(id)：这件东西旁边要不要贴个小图标，返回图标名。news：{ is(id) 没看过的贴“新”, look(id) 看过了 }。onSay(字, 是不是坏消息)：说明卡里那句滚到屏幕外头了，宿主换个看得见的地方说。
// 装在老街外壳里（embed）时跟着奶油纸面板一起滚，焦点归外壳管，返回的 keys、tabs、start 交给它；单独用时 root 多大就摆多大。
import { h, fill, money } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { watchFit } from '../../core/ui.js';
import { focus } from '../../core/focus.js';
import { keyed } from '../../core/keys.js';
import { L, plural } from '../../i18n.js';
import { COLS, CREW, HOW, ITEMS, NAMES, ODD, SCHOOLS, TEXT } from '../../data/kit.js';
import { KIT } from '../../data/tune.js';
import { STREET } from '../../data/tune/street.js';
import * as K from '../../game/kit.js';
import { canBuy, next as ledger } from '../../game/eco.js';
import { ready } from '../../data/ready.js';
import { SHOPS } from '../../data/street.js';
import { icon } from '../icons.js';
import { nameInput } from '../nameInput.js';
import { kick } from '../widgets.js';
import { swapped, undo } from './swap.js';
import './kit.css';

/** 图标节点。cls 形如 '.big' */
export const pic = (id, cls = '') => icon(id, cls.slice(1).replaceAll('.', ' '));
export const colOf = (id) => (id in CREW ? 'crew' : ITEMS[id]?.col), hueOf = (id) => SCHOOLS[colOf(id)]?.hue || '#7d6a58';
/** 腰带上格子窄，英文长名放不下时写短的（格子多宽由 kit.css 看） */
const BRIEF = L(null, { jack: 'Jack', twin: 'Winch', vacuum: 'Vacuum', score: 'Score', tramp: 'Bounce', strap: 'Cord', skates: 'Skates', horn: 'Speaker', dyna: 'Pops', ticker: 'Watch', hoodie: 'Hoodie', steth: 'Steth', uniform: 'Butler', loupe: 'Loupe' }), brief = (id) => BRIEF && (BRIEF[id] || K.nameOf(id));
const pockets = (n) => L(`占 ${n} 格`, n === 1 ? '1 slot' : `${n} slots`);
/** 怎么用。说的是到银行里才按的键，触屏上投掷键固定画银行里那只手（刚开完车回来，按钮记着的还是氮气罐），道具键的图标就是这件东西自己 */
const how = (id) => keyed(HOW[id].replaceAll('{throw}', '{throw:arm}').replaceAll('{action}', '{action:gloves}')).map((n) => { if (n.dataset?.k === 'tool' && document.documentElement.dataset.dev === 'touch') n.replaceChildren(pic(id)); return n; });
/** 一件东西的说明：名字、哪一派、占几格、说明、代价、怎么用。三选一也用它 */
export const detail = (id, { size = true } = {}) => { const t = TEXT[id], c = colOf(id); return [
  h('div.kp-dh', h('b', t.name), c && h('span.kp-chip', { style: { '--hue': hueOf(id) } }, pic('sch_' + c), SCHOOLS[c].name), size && h('span.kp-size', pockets(K.sizeOf(id)))),
  h('p', t.does), h('p.cost', icon('minus'), h('span', t.cost)), HOW[id] ? h('p.use', how(id)) : null,
]; };
/** 哪家店还会给这一派的东西：['陈伯杂货铺', …]，只算还没到手的 */
const sellers = (save, c) => { const o = K.owned(save), mine = [...o.items, ...o.crew], all = Object.entries({ ...ITEMS, ...CREW }).filter(([id, t]) => colOf(id) === c && !mine.includes(id) && ready('kit', id) && SHOPS[t.from?.[0]] && (id !== 'rabbit')); return [...new Set(all.map(([, t]) => SHOPS[t.from[0]].name))]; };
/** 这一派凑齐了没有、凑齐了多两样什么、还差几格、去哪弄 */
const school = (c, n, save) => { const s = SCHOOLS[c], left = KIT.signAt - n, from = left > 0 ? sellers(save, c).slice(0, 2) : []; return [
  h('div.kp-dh', h('b', s.name), h('span.kp-chip', { style: { '--hue': s.hue } }, pic('sch_' + c), left > 0 ? L('加成', 'Bonus') : L('加成生效了', 'Bonus on'))),
  h('p.need' + (left > 0 ? '' : '.on'), left > 0 ? L(`再带 ${left} 格${s.name}的道具就生效`, `Pack ${plural(left, 'more slot')} of ${s.name} gadgets to switch it on`) : L('同一派带满 3 格，已经生效', '3 slots of one school. It is working')),
  h('p.way', icon('lock'), h('span', L('在银行里：', 'In the bank: '), s.bank)), h('p.way', icon('route'), h('span', L('在路上：', 'On the road: '), s.road)), from.length ? h('p.way', icon('tab_street'), h('span', L(`${from.join('、')}会送`, `Comes from ${from.join(', ')}`))) : null,
]; };
/** 放不下、换下来的时候说清为什么 */
const WHY = {
  full: () => L('格子不够，先拿一件出来', 'No room. Take something out first.'),
  key: (x) => L(`要按键的只能带一件，${x}换下来了`, `One gadget on the button at a time. ${x}: out.`),
  ban: (x) => L(`车只有一个样子，${x}换下来了`, `One van, one look. ${x}: out.`),
  here: () => L('他坐着副驾驶呢，已经带上了', 'Already riding in the front seat.'),
  tonight: () => L('今晚车后头要拖东西，这件用不了', "We're towing something tonight. That one stays home."),
};

export function mountKit(root, { save, card = null, onChange = () => {}, onClose = null, onNo = null, onShop = null, embed = false, forbid = [], badge = null, news = null, onSay = null }) {
  const cur = () => save.kit.sets[save.kit.cur], dev = document.documentElement.dataset, nav = () => !!dev.nav || dev.dev === 'pad', at = (id) => focus.cur()?.dataset?.focus === id; let own, sel = null, naming = null, say = null, rest = false;
  const sets = h('div.kp-sets', { role: 'tablist', 'aria-label': L('三套配法', 'Three Loadouts') }, Array.from({ length: KIT.sets }, (_, i) => h('button.kp-set', { type: 'button', role: 'tab', 'data-focus': 'set' + i, onclick: () => turn(i) }, h('i.num', String(i + 1)), h('span')))), lead = h('p.kp-lead'), belt = h('div.kp-belt'), marks = h('div.kp-marks'), grid = h('div.kp-grid'), more = h('div.kp-more'), body = h('div.kp-body.scroll', grid, more), info = h('div.kp-info', { 'aria-live': 'polite' }), tips = h('div.kp-tips');
  const pen = h('button.kp-ib', { type: 'button', 'data-focus': 'pen', 'aria-label': L('改名', 'Rename'), onclick: () => rename() }, pic('kp_pen')), shut = onClose && h('button.kp-ib', { type: 'button', 'data-focus': 'shut', 'aria-label': L('返回', 'Back'), onclick: () => onClose() }, icon('close'));
  const head = h('div.kp-head'), inner = h('div.kp-in.scroll', head, lead, belt, body, info, tips, h('div.kp-keys.only-pad', keys()), h('div.kp-keys.only-kbm', keys())), el = h('section.kp' + (embed ? '.in' : '.paper'), { 'aria-label': L('道具', 'Gadgets') }, inner); root.append(el); if (!embed) { watchFit(body); watchFit(inner); }
  const start = () => belt.querySelector('.gap') || grid.querySelector('button') || belt.querySelector('button'), hot = { X: () => (naming ? named() : sets3() && rename()), Y: () => { if (sel in CREW) ride(sel); } }, off = embed ? () => {} : focus.scope(el, { start, back: () => (naming ? named() : onClose?.()), tabs: () => (naming ? [] : [...sets.children]), keys: hot });
  /** 三套搭配什么时候露出来：打过三单，或者已经用过第二套 */
  function sets3() { return (save.stat?.runs || 0) >= STREET.setsFrom || save.kit.cur > 0 || save.kit.sets.some((q, i) => i && (q?.items?.length || q?.crew?.length)); }
  function keys() { return [sets3() ? h('span', keyed(L('{x} 改名', '{x} Rename'))) : null, h('span', keyed(L('{y} 坐副驾驶', '{y} Front Seat'))), h('span', embed ? '' : keyed(L('{tabs} 换一套', '{tabs} Switch Set')))]; }

  // ---------- 改 ----------
  /** 手机上点底下那几样道具时，说明卡早滚到屏幕外头去了，“格子不够”写在里头等于没写 */
  const aloud = () => { const q = onSay && say && boxOf(info.lastElementChild), b = q && boxOf(el.closest('.p-body') || el); if (q && (q.top < b.top || q.bottom > b.bottom)) onSay(say.t, !!say.bad); };
  /** 存下来、告诉宿主、重画。keep 之后焦点还在原来那个格子上 */
  function commit(next, note = null) { const lit = K.signs(cur()); K.saveKit(save, next); say = note; onChange(cur()); paint(); aloud(); for (const c of K.signs(cur())) if (!lit.includes(c)) kick(marks.querySelector(`[data-focus="sch_${c}"]`), 'glow'); }
  /** 点了一派：说明卡换成它；亮着哪个就写哪个的名字 */
  const pickSchool = (c) => { show('sch_' + c); paintMarks(); };
  const nope = (why, node) => { say = { t: WHY[why](), bad: true }; paintInfo(); aloud(); kick(belt, 'no'); kick(node, 'no'); onNo?.(why); };
  function toggle(id, node) {
    const k = cur(); sel = id; look(id); if (k.items.includes(id) || k.crew.includes(id)) { const r = undo(save, k, id, forbid); return commit(r.kit, r.back.length ? { t: L(`${r.back.map(K.nameOf).join('、')}放回来了`, `Back in: ${r.back.map(K.nameOf).join(', ')}`) } : null); } if (k.seat === id) return nope('here', node); if (forbid.includes(id)) return nope('tonight', node);
    const r = K.canAdd(save, k, id); if (!r.ok) return nope(r.why || 'full', node);
    swapped(save, k, id, r.drop); commit(K.put(k, id, save), r.drop.length ? { t: WHY[r.why](r.drop.map(K.nameOf).join(L('、', ', '))) } : null); kick(belt.querySelector(`[data-id="${id}"]`), 'in');
  }
  const ride = (id) => { sel = id; const k = cur(); if (k.seat !== id && own.crew.includes(id)) commit(K.seat(k, id)); else paintInfo(); };
  /** 副驾驶那一格：点一下换下一位，格子里的伙计会和他换座 */
  const nextSeat = () => { const c = own.crew; ride(c[(c.indexOf(cur().seat) + 1) % c.length]); };
  /** 点过、停上去过就算看过，“新”字拿掉 */
  const look = (id) => { if (news?.look(id)) grid.querySelector(`[data-focus="${id}"] .kp-new`)?.remove(); };
  const show = (id) => { look(id); if (sel === id && !say) return; const was = sel; sel = id; say = null; paintInfo(); if ((was + id).includes('sch_')) paintMarks(); };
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
    head.hidden = !sets3(); if (head.hidden) return;
    head.classList.toggle('naming', !!naming); if (naming) { fill(head, naming, h('button.btn.kp-ok', { type: 'button', 'data-focus': 'named', onclick: named }, L('好了', 'Done'))); return; }
    [...sets.children].forEach((b, i) => { const q = save.kit.sets[i], t = i === save.kit.cur || q && (q.name || q.items.length || q.crew.length) ? K.kitName(save, i) : L('空着', 'Empty'); b.setAttribute('aria-selected', String(i === save.kit.cur)); b.setAttribute('aria-label', L(`第 ${i + 1} 套：${t}`, `Set ${i + 1}: ${t}`)); b.lastChild.textContent = t.replace(/一队$/, '一\u2060队'); }); // 折行时“一队”不拆开
    if (sets.parentNode !== head) fill(head, h('small.kp-t', L('三套搭配，随时换', 'Three loadouts. Switch any time')), sets, pen, shut);
  }
  function paintBelt() {
    const k = cur(), n = K.cells(save), free = n - K.used(k), all = [...k.items, ...k.crew]; belt.style.setProperty('--n', n); const left = own.items.some((id) => !k.items.includes(id) && !forbid.includes(id)) || own.crew.some((id) => id !== k.seat && !k.crew.includes(id));
    fill(lead, !own.items.length && own.crew.length < 2 ? L(`你有 ${n} 个道具格，修好老街的店就有东西放`, `You have ${n} gadget slots. Shops on the street will fill them`) : free > 0 && left ? L(`你有 ${n} 个道具格，还空着 ${free} 个。选下面的道具，放进去`, `${n} gadget slots, ${free} free. Choose a gadget below to pack it`) : L(`${n} 个道具格，${free > 0 ? `还空着 ${free} 个` : '装满了'}。选中拿出来，再选一次放回去`, `${n} gadget slots, ${free > 0 ? free + ' free' : 'all full'}. Select to unpack, select again to put it back`));
    const slots = all.map((id, i) => h('button.kp-slot' + (forbid.includes(id) ? '.off' : ''), { type: 'button', 'data-focus': 'slot' + i, 'data-id': id, 'aria-label': L(`${K.nameOf(id)}，点一下拿出来`, `${K.nameOf(id)}. Take it out`), style: { '--hue': hueOf(id), gridColumn: 'span ' + K.sizeOf(id) }, onfocus: () => show(id), onclick: () => toggle(id) }, pic(id), h('small', { 'data-s': forbid.includes(id) ? L(null, 'Off') : brief(id) }, forbid.includes(id) ? L('今晚用不了', 'Not tonight') : K.nameOf(id))));
    for (let i = 0; i < free; i++) slots.push(h('button.kp-slot.gap', { type: 'button', 'data-focus': 'slot' + (all.length + i), 'aria-label': L('空格', 'Empty slot'), onclick: hint }, icon('plus')));
    fill(belt, h('div.kp-cells' + (n > 4 ? '.many' : ''), slots), h('button.kp-slot.kp-seat', { type: 'button', 'data-focus': 'seat', 'aria-label': L(`副驾驶：${K.nameOf(k.seat)}`, `Front seat: ${K.nameOf(k.seat)}`), onfocus: () => show(k.seat), onclick: nextSeat }, pic(k.seat), h('small', L('副驾驶', 'Front'))));
  }
  /** 点了空格：晃一下还能放的那些，方向键的焦点跳到第一件 */
  function hint() { const can = [...grid.children].filter((b) => b.getAttribute('aria-pressed') === 'false' && K.canAdd(save, cur(), b.dataset.focus).ok); for (const b of can) kick(b, 'in'); if (can[0] && nav()) focus.set(can[0]); }
  function paintMarks() {
    const c = K.colors(cur()), lit = K.signs(cur());
    for (const b of marks.children) { if (!b.dataset.focus.startsWith('sch_')) continue; const id = b.dataset.focus.slice(4), n = Math.min(KIT.signAt, c[id] || 0); b.classList.toggle('on', lit.includes(id)); b.classList.toggle('sel', sel === b.dataset.focus); b.style.setProperty('--p', n / KIT.signAt); b.lastChild.textContent = lit.includes(id) ? L('生效', 'On') : `${n}/${KIT.signAt}`; b.setAttribute('aria-label', L(`${SCHOOLS[id].name}，${n}/${KIT.signAt} 格`, `${SCHOOLS[id].name}, ${n}/${KIT.signAt} slots`)); }
  }
  function paintGrid() { const k = cur(); for (const b of grid.children) { const id = b.dataset.focus, on = k.items.includes(id) || k.crew.includes(id), sit = k.seat === id; b.setAttribute('aria-pressed', String(on || sit)); b.classList.toggle('sit', sit); } }
  function paintInfo() {
    const k = cur(); if (!sel) sel = k.items[0] || k.crew[0] || own.items[0] || k.seat; const sch = sel.startsWith('sch_') ? sel.slice(4) : null, had = at('ride');
    fill(info, h('div.kp-dp', { style: { '--hue': sch ? SCHOOLS[sch].hue : hueOf(sel) } }, pic(sel)), h('div.kp-dt', sch ? school(sch, K.colors(k)[sch] || 0, save) : [detail(sel), k.seat === sel ? h('p.use', L('坐在副驾驶，跟着你去，不占道具格', 'Rides up front with you. Takes no gadget slot')) : null]), sel in CREW && k.seat !== sel ? h('button.btn.ghost.kp-ride', { type: 'button', 'data-focus': 'ride', onclick: () => ride(sel) }, L('坐副驾驶', 'Front Seat')) : null, say && h('div.kp-say' + (say.bad ? '.bad' : ''), say.t));
    if (had) focus.set(info.querySelector('.kp-ride') || belt.querySelector('.kp-seat'));
  }
  function paintTips() {
    const k = cur(), odd = ODD.filter(([a, b]) => k.items.includes(a) && k.items.includes(b)).map((x) => L(x[2], x[3])), never = save.kit.sets.every((s) => !s?.items.length && !s?.crew.length), tip = never && (own.items.length || own.crew.length > 1) ? [L('带上才会用上', 'Pack it to use it')] : [...odd, ...K.advice(save, k, card).map((x) => L(...x))];
    fill(tips, tip.slice(0, 2).map((t) => h('p', icon('up'), h('span', t))));
  }
  /** 重画会把腰带上的按钮换掉：用方向键走的，画完停回同一格；鼠标、手指点的不用还 */
  function paint() { const f = focus.cur()?.dataset?.focus; if (!naming) paintHead(); paintBelt(); paintMore(); paintMarks(); paintGrid(); paintInfo(); paintTips(); if (f && nav() && !focus.cur()) { const n = el.querySelector(`[data-focus="${f}"]`); if (n) focus.set(n); } }
  /** 店开了、存档变了：从头来一遍 */
  function refresh() {
    K.saveKit(save, K.fix(save, cur() || K.useKit(save, save.kit.cur))); own = K.owned(save); const rank = (id) => (COLS.indexOf(colOf(id)) + 1 || COLS.length + 1) * 100, top = body.scrollTop; // 按颜色排，没颜色的在最后；伙计跟在“人”这一派里
    const all = [...own.items, ...own.crew].map((id, i) => [id, rank(id) + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    const have = COLS.filter((c) => own.items.some((id) => colOf(id) === c) || (c === 'crew' && own.crew.length > 1)), hid = COLS.length - have.length; rest = rest && hid > 0; // 手里一件都没有的派别先收起来
    fill(marks, (rest ? COLS : have).map((c) => h('button.kp-mark' + (have.includes(c) ? '' : '.none'), { type: 'button', 'data-focus': 'sch_' + c, style: { '--hue': SCHOOLS[c].hue }, onfocus: () => show('sch_' + c), onclick: () => pickSchool(c) }, h('i', pic('sch_' + c)), h('b', SCHOOLS[c].name), h('small.num'))), hid ? h('button.kp-mark.all', { type: 'button', 'data-focus': 'schools', onclick: () => { rest = !rest; refresh(); } }, h('i', h('em.num', rest ? '−' : '+' + hid)), h('b', rest ? L('收起来', 'Show less') : L('还没碰过的', 'Not found yet'))) : null);
    fill(grid, all.map((id) => { const tag = badge?.(id), b = h('button.kp-tile' + (forbid.includes(id) ? '.off' : ''), { type: 'button', 'data-focus': id, 'data-item': id, style: { '--hue': hueOf(id) }, onfocus: () => show(id), onclick: () => toggle(id, b) }, pic(id), h('span', TEXT[id].name), h('em', id in CREW ? L('伙计', null) || pic('sch_crew') /* 英文两个词会压住头像，画成小图标，和别的派一样 */ : colOf(id) ? pic('sch_' + colOf(id)) : ''), h('i.dots', Array.from({ length: K.sizeOf(id) }, () => h('i'))), tag ? h('i.kp-tag', icon(tag)) : news?.is(id) ? h('i.kp-new', L('新', 'New')) : null); return b; }));
    paint(); body.scrollTop = top;
  }
  /** 凑齐同一派、怎么拿到下一件。每家店写它下一级会给什么，便宜的在前，最多三家 */
  function paintMore() {
    const list = Object.keys(SHOPS).filter((id) => ready('shop', id)).map((id) => { const n = ledger(save, 'shop:' + id), q = canBuy(save, 'shop:' + id); return { id, n, q, on: save.street.build.some((b) => b.k === 'shop' && b.id === id) }; }).filter((x) => x.n.gives?.length && (x.on || ['cash', 'queue', null, undefined].includes(x.q.why))).sort((a, b) => b.on - a.on || a.n.price - b.n.price).slice(0, 3);
    fill(more, marks.firstChild ? [h('div.kp-h', h('b', L('凑齐同一派有加成', 'Same school, bonus')), h('span', L('同一派的道具带满 3 格就生效，点一下看是什么', 'Pack 3 slots of one school to switch it on. Tap to see what it does'))), marks] : null, h('div.kp-h', h('b', L('怎么拿到下一件', 'How to get the next one')), h('span', list.length ? L('修好老街的店，街坊就送', 'Fix up shops on the street and the neighbors hand them over') : save.story.ch >= 7 ? L('能拿的道具都拿齐了', 'You have every gadget there is') : L('这一章能拿的都拿到了，下一章还有', 'You have everything this chapter offers. More next chapter'))),
      list.map((x) => h('button.kp-next', { type: 'button', 'data-focus': 'get-' + x.id, disabled: !onShop, onclick: () => onShop?.(x.id) }, h('span.kp-ics', x.n.gives.map((g) => h('i', { style: { '--hue': hueOf(g.id) } }, pic(g.id)))), h('span.kp-nt', h('b', x.n.gives.map((g) => g.name).join(L('、', ', '))), h('span', x.on ? L(`${x.n.name}正在盖，下一单回来就有`, `${x.n.name} opens after your next job`) : save.street.shops[x.id] ? L(`${x.n.name}升到 ${x.n.lv + 1} 级`, `${x.n.name}, level ${x.n.lv + 1}`) : L(`${x.n.name}开张`, `Open ${x.n.name}`))), x.on ? icon('check') : h('em.num', money(x.n.price)))));
  }
  refresh();
  /** 从别处点过来看某一件：说明卡换成它。还没点它，“新”字先留着 */
  const pick = (id) => { if (!own.items.includes(id) && !own.crew.includes(id)) return; sel = id; say = null; paintInfo(); };
  return { refresh, pick, el, start, keys: hot, back: () => (naming ? (named(), true) : false), dispose() { if (naming) { naming.done(); naming = null; } off(); el.remove(); } };
}
