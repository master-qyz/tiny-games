// 两件大家伙、两个小零件和一个副驾。借来的只占今晚的位置。
import { h, fill } from '../../core/util.js';
import { watchFit } from '../../core/ui.js';
import { focus } from '../../core/focus.js';
import { keyed } from '../../core/keys.js';
import { L } from '../../i18n.js';
import { CREW, HOW, ITEMS, NAMES, SCHOOLS, TEXT, ROAD_USE, TOOL_KEYS } from '../../data/kit.js';
import { PAIRS } from '../../data/pairs.js';
import { GEAR } from '../../data/gear.js';
import { KIT } from '../../data/tune.js';
import { STREET } from '../../data/tune/street.js';
import * as K from '../../game/kit.js';
import { COUNTER } from '../../data/street.js';
import { icon } from '../icons.js';
import { nameInput } from '../nameInput.js';
import { kick } from '../widgets.js';
import './kit.css';

/** 图标节点。cls 形如 '.big' */
export const pic = (id, cls = '') => icon(id, cls.slice(1).replaceAll('.', ' '));
export const colOf = (id) => (id in CREW ? 'crew' : ITEMS[id]?.col), hueOf = (id) => SCHOOLS[colOf(id)]?.hue || '#7d6a58';
const pockets = (n) => n === 2 ? L('大家伙','Big gadget') : L('小零件','Part');
/** 怎么用。说的是到银行里才按的键，触屏上投掷键固定画银行里那只手（刚开完车回来，按钮记着的还是氮气罐），道具键的图标就是这件东西自己 */
const how = (id) => keyed(HOW[id].replaceAll('{throw}', '{throw:arm}').replaceAll('{action}', '{action:gloves}')).map((n) => { if (n.dataset?.k === 'tool' && document.documentElement.dataset.dev === 'touch') n.replaceChildren(pic(id)); return n; });
/** 一件东西的说明：名字、哪一派、占几格、说明、代价、怎么用。三选一也用它 */
export const detail = (id, { size = true } = {}) => { const t = TEXT[id], c = colOf(id); return [
  h('div.kp-dh', h('b', t.name), c && h('span.kp-chip', { style: { '--hue': hueOf(id) } }, pic('sch_' + c), SCHOOLS[c].name), size && h('span.kp-size', pockets(K.sizeOf(id)))),
  h('p', t.does), h('p.cost', icon('minus'), h('span', t.cost)), HOW[id] ? h('p.use', how(id)) : null,
]; };
const short = {
  jack:L('连提款机也能整个推走','Roll away an entire ATM'), skates:L('松手还能滑过一条走廊','Coast down a hallway after letting go'), ticker:L('钟走完再拿，货更值钱','Loot gets pricier after the bell'), loupe:L('进门就能看出真品','Spot originals at the door'), driver:L('擦车也能赚外快','Earn on near misses'),
};
export function mountKit(root, { save, card = null, onChange = () => {}, onClose = null, onNo = null, onShop = null, embed = false, forbid = [], badge = null, news = null, onSay = null }) {
  const cur = () => save.kit.sets[save.kit.cur], dev = document.documentElement.dataset, nav = () => !!dev.nav || dev.dev === 'pad', at = (id) => focus.cur()?.dataset?.focus === id; let own, swap = null, sel = null, naming = null;
  const sets = h('div.kp-sets', { role: 'tablist', 'aria-label': L('三套配法', 'Three Loadouts') }, Array.from({ length: KIT.sets }, (_, i) => h('button.kp-set', { type: 'button', role: 'tab', 'data-focus': 'set' + i, onclick: () => turn(i) }, h('i.num', String(i + 1)), h('span')))), belt = h('div.load-slots'), grid = h('div.load-list'), info = h('div.kp-info.load-info',{ 'aria-live':'polite' });
  const pen = h('button.kp-ib', { type: 'button', 'data-focus': 'pen', 'aria-label': L('改名', 'Rename'), onclick: () => rename() }, pic('kp_pen')), shut = onClose && h('button.kp-ib', { type: 'button', 'data-focus': 'shut', 'aria-label': L('返回', 'Back'), onclick: () => onClose() }, icon('close'));
  const head = h('div.kp-head'), inner = h('div.kp-in.scroll', head, belt, info, grid, h('div.kp-keys.only-pad', keys()), h('div.kp-keys.only-kbm', keys())), el = h('section.kp' + (embed ? '.in' : '.paper'), { 'aria-label': L('道具', 'Gadgets') }, inner); root.append(el); if (!embed) { watchFit(inner); }
  const start = () => grid.querySelector('button') || belt.querySelector('button'), hot = { X: () => (naming ? named() : sets3() && rename()), Y: () => { if (sel in CREW) ride(sel); } }, off = embed ? () => {} : focus.scope(el, { start, back: () => (naming ? named() : onClose?.()), tabs: () => (naming ? [] : [...sets.children]), keys: hot });
  /** 三套搭配什么时候露出来：打过三单，或者已经用过第二套 */
  function sets3() { return (save.stat?.runs || 0) >= STREET.setsFrom || save.kit.cur > 0 || save.kit.sets.some((q, i) => i && (q?.items?.length || q?.crew?.length)); }
  function keys() { return [sets3() ? h('span', keyed(L('{x} 改名', '{x} Rename'))) : null, h('span', keyed(L('{y} 坐副驾驶', '{y} Front Seat'))), h('span', embed ? '' : keyed(L('{tabs} 换一套', '{tabs} Switch Set')))]; }

  function turn(i) { if (i === save.kit.cur) return; K.useKit(save,i); sel = null; onChange(cur()); refresh(); }
  function ride(id) { if (CREW[id]) toggle(id); }
  function matches(k) {
    const seat = id => CREW[id]?.walks ? 'crew' : id, has = id => id==='crew' ? CREW[k.seat]?.walks : k.items.includes(id);
    const id = seat(sel), both = q => has(q.a) && has(q.b);
    const pairs = Object.values(PAIRS).filter(q => id===q.a || id===q.b);
    const active = pairs.find(both) || Object.values(PAIRS).find(both);
    const name = x => x==='crew' ? L('伙计','the crew') : TEXT[x].name;
    const row = q => h('span.kp-pair'+(both(q)?'.lit':''),h('b',name(q.a)+' + '+name(q.b)),L('：',' · '),q.how);
    for (const b of grid.children) {
      const other = seat(b.dataset.item), q = pairs.find(q => q.a===other && q.b===id || q.b===other && q.a===id);
      b.querySelector('.kp-pair')?.remove();
      if (q) {
        const line = row(q);
        if (both(q) && q.a!=='crew') line.append(h('span',L(`接上后 ${KIT.pair.quick} 秒收货快，首次接力还能在铃响前拖慢钟`,`Faster pickups for ${KIT.pair.quick}s. First combo slows the clock before the alarm.`)));
        b.lastChild.append(line);
      }
    }
    const top = pairs.find(q=>both(q) && (q.a!=='crew' || id==='crew')) || pairs[0] || active;
    if (top) fill(info,row(top));
    else fill(info,k.items.length<K.cells() ? L('还有空位，找回老物件能借到新家伙','Find lost heirlooms to borrow new gear.') : L('选一件新道具，再点要换下的那件','Pick a new gadget, then choose what to replace.'));
  }
  function select(id,k) { swap = null; sel = id; matches(k); }
  function toggle(id) {
    sel = id; news?.look(id); const k = K.fix(save,cur()), loan = save.street.loan, inBag = k.items.includes(id), can = K.canAdd(save,k,id);
    const no = t => { fill(info,t); kick(belt,'no'); onSay?.(t,true); onNo?.('full'); };
    if (id === loan) return no(L('借来的占一个大格，今晚不能换，明早归还','Loan takes one fixed big slot until morning.'));
    if (k.seat === id) return select(id,k);
    if (forbid.includes(id)) return no(L('今晚带不了这件','Unavailable tonight'));
    if (!inBag && !can.ok && can.why==='ban') return no(L('车尾留给借来的那件了','The borrowed gadget has the rear mount.'));
    if (!inBag && (can.why==='full' || can.why==='ban')) {
      const ids = can.drop.length ? can.drop : k.items.filter(x=>x!==loan && K.sizeOf(x)===K.sizeOf(id));
      const replace = old => {
        if (swap!==id) return;
        // 按原位替换。借用时暂时没带出的另一件也留在存档里。
        const raw = K.take(cur(),id); raw.items = raw.items.map(x=>x===old ? id : x);
        K.saveKit(save,raw); onChange(cur()); refresh();
      };
      swap = id;
      fill(info,h('div.kp-swap',h('b',can.why==='ban' ? L('共用车尾，换掉这件？','Same mount. Replace this one?') : L(`${pockets(K.sizeOf(id))}满了，${TEXT[id].name}换哪件？`,`${pockets(K.sizeOf(id))} slots full. Swap in ${TEXT[id].name} for…`)),
        ids.map(x=>h('button',{type:'button',onclick:()=>replace(x)},pic(x),TEXT[x].name)),
        h('button.cancel',{type:'button',onclick:()=>{ select(id,k); if (nav()) focus.set(grid.querySelector('[data-item="'+id+'"]')); }},L('取消','Cancel'))));
      if (nav()) focus.set(info.querySelector('button')); return;
    }
    K.saveKit(save,inBag ? K.take(cur(),id) : K.put(cur(),id,save)); onChange(cur()); refresh();
  }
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
  function refresh() {
    const k = K.fix(save,cur()), loan = save.street.loan, was = focus.cur()?.dataset?.focus;
    own = K.owned(save); if (loan && !own.items.includes(loan)) own.items.push(loan);
    swap = null;
    const slot = id => h('div.slot' + (id ? '.packed' : ''),id ? pic(id) : icon('plus'),id ? TEXT[id].name : '',id && id===loan ? h('small',L('借的','Loan')) : null);
    const slots = sz => { const ids = k.items.filter(id=>K.sizeOf(id)===sz), cap = K.limit(sz);
      return h('div.'+(sz===2?'big':'small'),h('b',pockets(sz)+' '+ids.length+'/'+cap),Array.from({length:cap},(_,i)=>slot(ids[i]))); };
    const rest = cur().items.find(x=>!k.items.includes(x));
    if (!naming) paintHead(); fill(belt,slots(2),slots(1),h('div.seat',h('b',L('副驾','Crew')),slot(k.seat)),loan ? h('small',L('借来的占一个大格，今晚不能换，明早归还','Loan takes one fixed big slot until morning.')+(rest ? L(` · ${TEXT[rest].name}留在家里`,` ${TEXT[rest].name} stays home.`) : '')) : null);
    sel ||= k.items[0];
    const n = GEAR.flash.eff.flashN[save.gear.flash], free = h('div.kp-tile',{ style:{ '--hue':'#23756a' } },pic('flash'),h('div',h('b',TEXT.flash.name,L(` ×${n} · 随身自带`,` ×${n} · Always equipped`)),h('div',TEXT.flash.does),h('small',how('flash'))));
    fill(grid,free,[...own.items,...own.crew].map((id) => {
      const big = ITEMS[id]?.size === 2, on = k.items.includes(id) || k.seat === id, extra = badge?.(id), use = HOW[id], key = TOOL_KEYS.find((_,i)=>K.toolOf(k,i)===id) || 'tool';
      const line = big ? COUNTER[ITEMS[id].from[0]].rule : short[id] || TEXT[id].does;
      return h('button.kp-tile',{ type:'button','data-focus':id,'data-item':id,'aria-pressed':String(on),style:{ '--hue':hueOf(id) },onclick:() => toggle(id),onfocus:() => { if (nav()) select(id,k); } },pic(id),h('div',h('b',TEXT[id].name,extra ? pic(extra) : null,id === loan ? L(' · 借的',' · Borrowed') : news?.is(id) ? L(' · 新',' · New') : ''),h('div',line),on && ROAD_USE[id] ? h('div',ROAD_USE[id]) : null,use && on ? h('small',keyed(use.replaceAll('{tool}','{' + key + ':' + id + '}').replaceAll('{action}','{action:gloves}').replaceAll('{throw}','{throw:arm}'))) : null));
    }));
    matches(k);
    if (was && nav()) { const b = [...grid.children].find((x) => x.dataset.focus === was); if (b) focus.set(b); }
  }
  refresh();
  const pick = (id) => { const b = [...grid.children].find((x) => x.dataset.focus === id); if (b) { select(id,K.fix(save,cur())); kick(b,'pop'); } };
  return { refresh, pick, el, start, keys: hot, back: () => (naming ? (named(), true) : false), dispose() { if (naming) { naming.done(); naming = null; } off(); el.remove(); } };
}
