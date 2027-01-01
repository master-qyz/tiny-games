// 刚开张或刚还东西的铺子放在最上头，其余按修缮进度排。
import { again, repairLevel } from '../../../game/progress.js';
import { bigOf, borrow } from '../../../game/kit.js';
import { TEXT } from '../../../data/kit.js';
import { fill, h, money } from '../../../core/util.js';
import { L } from '../../../i18n.js';
import { PLAZA, RELICS, SHOPS, COUNTER } from '../../../data/street.js';
import { SHOTS } from '../../../data/town.js';
import { move } from '../../../game/street.js';
import { chapterOf } from '../../../game/story.js';
import { icon } from '../../../ui/icons.js';
import { bar, kick } from '../../../ui/widgets.js';
import { canBuy, next, plazas, shops, whyNot } from '../model.js';
import { placePic } from '../pics.js';
import { effSay, priceButton, stampRow } from '../rows.js';
import { group } from './gear.js';

const ABC = ['A', 'B', 'C'], WHAT = {
  lamp: L('三盏路灯，两丛花', 'Three lamps, two flower beds'), chess: L('两位大爷，一盘下不完的棋', 'Two grandpas, one endless game'), grill: L('香味能飘到街口', 'You can smell it from the corner'), line: L('床单和鸽子，风一吹就动', 'Sheets, pigeons and a breeze'), lantern: L('天一黑，整条街都是暖的', 'Warm light over the whole street'),
  candy: L('红亮亮插满一把，小孩排队', 'A whole bundle of them. Kids will queue'), toycar: L('发条铁皮猫，只会倒着走', 'Wind-up tin cats. They only walk backwards'), tree: L('树底下坐一圈人', 'A ring of neighbours in the shade'), teatable: L('一壶茶坐一下午', 'One pot, all afternoon'), dance: L('音响一响，阿姨们就来', 'Hit play and the aunties appear'),
};

export function streetPage(U, o = {}) {
  const { S, state } = U, rows = new Map(), pb = bar('.fat'), pt = h('span'), pn = h('b'), num = h('b.num'); let sel = null;
  const focusOn = (id, move = true) => {
    if (sel === id && move) return; const was = sel; sel = id; U.item = id; if (was && was !== id) S.town.unpreview(); for (const [k, r] of rows) r.classList.toggle('sel', k === id); rows.get(was)?.sync(); rows.get(id)?.sync(); if (!id) return;
    if (SHOPS[id]) { if (move) S.cam.to(SHOTS[id] ? id : 'over', .6); S.light.focus(S.town.chunks.get(id) || null); const p = S.town.spot(id); S.folk.focus(p.x, p.z, false); } else { S.light.focus(null); if (move) S.cam.to('over', .5); rows.get(id).look?.(); }
  };
  const K = (id) => (SHOPS[id] ? 'shop:' : 'plaza:') + id, state0 = (id) => { const { d } = state; if (SHOPS[id] && (d.street.loan === bigOf(id) || d.street.returned[id] === d.stat.runs && d.street.shops[id] < repairLevel(id))) return 'desk';
    const { ok, why } = canBuy(d, K(id)); return ok ? 'can' : why === 'missing' || why === 'loan' ? 'closed' : why === 'here' ? 'here' : why === 'cash' || why === 'queue' ? 'save' : why === 'chapter' || why === 'soon' ? 'later' : 'done'; };
  /* 开着页的时候不再换位置：分组和次序只在打开那一刻排 */ const box = { desk:[], closed:[], can: [], here: [], save: [], done: [], later: [] }; for (const id of [...shops(), ...(state.d.story.ch > 1 ? plazas() : [])]) box[state0(id)].push([next(state.d, K(id)).price || 0, id]); for (const k of ['can', 'save']) box[k].sort((a, b) => a[0] - b[0]);
  const make = ([, id]) => { const r = SHOPS[id] ? shopRow(U, id, focusOn) : plazaRow(U, id, focusOn, () => sel === id); rows.set(id, r); return r; }, part = (k, title, note) => (box[k].length ? group(title, note, h('div.rows', box[k].map(make))) : null);
  const far = box.later.filter(([, id]) => SHOPS[id]), farBox = h('div.rows', { hidden: true }, far.map(make)), wait = h('button.later', { type: 'button', 'data-focus': 'later', 'aria-expanded': 'false', onclick: () => { U.audio.play('click'); unfold(farBox.hidden); } }, icon('lock'), h('div', h('b', L(`还有 ${box.later.length} 处，后面几章开放`, `${box.later.length} more open in later chapters`)), h('span', box.later.map(([, id]) => (SHOPS[id] || PLAZA[id]).name).join(L('、', ', ')))), far.length ? icon('arrow') : null);
  const unfold = (on) => { if (!far.length) return; farBox.hidden = !on; wait.classList.toggle('open', on); wait.setAttribute('aria-expanded', String(on)); };
  const page = {
    title: L('老街', 'Street'), sub: L('先用一晚，修好就归你','Try it tonight. Fix it to keep it.'), keep: !!o.id, cls: '.p-town',
    body: [h('div.chbar', h('div', pn, pt), num, pb),
      part('desk', L('店主有话说','A word from the owner'), ''), part('can', L('现在买得起', 'You can afford these'), ''), part('here', L('正在盖', 'Under way'), L('下一单回来开张', 'Opens after your next job')), part('save', L('攒够钱就能修', 'Save up for these'), L('票根上写着还差多少', 'The ticket says how much is missing')), part('done', L('弄好了的', 'Done'), ''), part('closed',L('还没开张','Still closed'),''), box.later.length ? wait : null, farBox],
    note: () => { const n = [...rows].filter(([id]) => canBuy(state.d, K(id)).ok).length; return n ? L(`${n} 样买得起`, `${n} you can afford`) : ''; },
    start: () => (sel && rows.get(sel)?.btn) || [...rows.values()].find((r) => r.btn?.classList.contains('can'))?.btn || rows.values().next().value.btn,
    /** 街上点了哪家：停到那一行 */
    pick(id, flash = true) { if (!rows.has(id)) return; if (farBox.contains(rows.get(id))) unfold(true); focusOn(id); U.reveal(id, flash); }, get pan() { return S.cam.over; }, get id() { return sel; },
    sync() { const { d } = state, c = chapterOf(d), have = Math.max(0, c.need - c.streetLeft); pn.textContent = L(`第 ${c.n} 章 · ${c.name[0]}`, `Ch. ${c.n} · ${c.name[1]}`); pt.textContent = c.streetLeft ? L(`再修 ${c.streetLeft} 处，开大活`, `Fix ${c.streetLeft} more to unlock the big job`) : L(...c.say); /* 和“下一步”同一句话 */ num.textContent = c.need ? L(`修好 ${have} / ${c.need} 处`, `${have} / ${c.need} fixed`) : ''; pb.hidden = !c.need; pb.set(c.need ? have / c.need : 1); for (const r of rows.values()) r.sync(); },
    dispose() { S.town.unpreview(); S.light.focus(null); },
  };
  if (o.id && rows.has(o.id)) queueMicrotask(() => { if (S.pane === page) page.pick(o.id, o.flash !== false); }); return page;
}

function shopRow(U,id,pick) {
  const { state } = U, k = 'shop:' + id, s = SHOPS[id], c = COUNTER[id], item = bigOf(id), name = TEXT[item].name, level = h('span.row-lv.num'), note = h('strong'), btn = priceButton((b) => { pick(id); U.buy(k,b); },{ 'data-focus':'s-' + id },U);
  const el = h('div.row.shop-card',{ 'data-item':id,onclick:(e) => { if (!e.target.closest('button')) pick(id); } });
  if (!state.d.relics.home[s.relic] && state.d.street.shops[id] < repairLevel(id)) {
    el.append(h('div.row-main',h('div.row-name',s.name),h('div.row-desc',L('还没找到他丢的东西','Still looking for the missing heirloom')))); el.sync = () => {}; return el;
  }
  const loan = h('button.btn.teal.small',{ type:'button','data-focus':'lend-' + id, onclick:() => { if (!borrow(state.d,id)) return; state.touch(); U.sync(); } },L('再借一晚','Borrow again'));
  el.append(h('img',{ src:import.meta.env.BASE_URL + 'shops/' + c.pic + '.webp',alt:c.rule }),h('div.row-main',h('div.row-name',s.name,level),h('b',name + L(' · ',' · ') + c.rule),note,h('div',L('二级 · ','Lv 2 · ') + c.two),h('div',L('三级 · 每晚一次 · ','Lv 3 · Once a night · ') + c.three),loan),btn);
  el.sync = () => {
    const { d } = state, n = next(d,k), r = canBuy(d,k), borrowed = d.street.loan === item, first = n.lv < repairLevel(id), wait = r.why === 'chapter' ? L('下一章','Next chapter') : r.why === 'here' ? L('正在盖','Under way') : r.ok || r.why === 'cash' ? '' : whyNot(r);
    level.textContent = first ? '' : L('级别 ','Lv ') + n.lv;
    note.textContent = borrowed ? L('借的 · 今晚自动带上','Borrowed · Packed for tonight') : first ? L('值不值？修好就归你。','Worth it? Fix it to keep it.') : '';
    loan.hidden = !again(d,id); el.classList.toggle('owned',!first);
    btn.sync({ cost:r.why === 'here' ? 0 : r.cost || n.price,have:d.cash,max:n.full,owned:L('修满了','Complete'),name:s.name,label:first ? L('修好它','Fix it') : L('升级','Upgrade'),runs:r.why === 'cash' ? U.runsFor(r.cost - d.cash) : 0,wait:n.full ? '' : borrowed && !d.street.returned[id] ? L('先用一晚','Try it first') : wait });
  }; el.btn = btn; return el;
}

function plazaRow(U, id, pick, isSel) {
  const { S, state } = U, k = 'plaza:' + id, p = PLAZA[id], tag = h('span.tag.best', { hidden: true }, L('推荐', 'Best buy')), eff = h('div.row-effs'), spots = h('div.spots', { hidden: true, role: 'radiogroup', 'aria-label': L('放哪儿', 'Where') }), btn = priceButton((b) => { if (!isSel()) pick(id); const own = state.d.street.plaza[id]; if (own) return; U.buy(k, b, at); if (!canBuy(state.d, k).ok) S.town.unpreview(); }, { 'data-focus': 'pl-' + id }, U); let at = 0, was = null, moved = null;
  const el = h('div.row.haspic', { 'data-item': id, onclick: (e) => { if (e.target.closest('.pb, .spots')) return; U.audio.play('tab'); pick(id); } }, h('div.row-pic', placePic(id)), h('div.row-main', h('div.row-name', p.name, tag), h('div.row-desc', WHAT[id]), eff, spots), btn);
  /** 街上先摆出来看 */
  el.look = () => { const { d } = state; if (d.street.build.some((x) => x.k === 'plaza' && x.id === id)) return; const own = d.street.plaza[id]; at = own?.at ?? at; S.town.preview(id, at); peek(); };
  const peek = () => { const q = S.town.chunks.get('preview')?.picks?.[0]?.box; if (q) { const x = (q.min.x + q.max.x) / 2, z = (q.min.z + q.max.z) / 2; S.cam.peek(x, z); S.folk.crowd('look', { where: [x, z], radius: 5, secs: 1 }); } };
  const put = (i) => { at = i; moved = i; S.town.preview(id, i); U.audio.play('drop', { vol: .5 }); peek(); el.sync(); };
  const settle = () => { const n = at; S.town.unpreview(); move(state, id, n); U.audio.play('land'); state.touch(); Object.assign(S.live.street.plaza, JSON.parse(JSON.stringify(state.d.street.plaza))); moved = null; el.sync(); S.town.swap(id, n).then(() => S.town.commit(id, { pop: .45 })); };
  el.sync = () => {
    const { d } = state, own = d.street.plaza[id], b = d.street.build.find((x) => x.k === 'plaza' && x.id === id), r = canBuy(d, k), n = next(d, k), sel = isSel(), sig = [!!own, !!b].join();
    if (sig !== was) { if (was != null) { kick(el, 'bump'); if (b) stampRow(el, L('动工', 'STARTED')); } was = sig; el.classList.toggle('owned', !!own); el.classList.toggle('building', !!b); } fill(eff, effSay([own || b ? n.say[0] : '', own || b ? n.say[0] : n.gain], { lv: own ? 1 : 0, max: !!own }));
    spots.hidden = !sel || !!b || (p.spots < 2); if (!spots.hidden) { const cur = moved ?? own?.at ?? at; fill(spots, h('span', own ? L('换个地方', 'Move it') : L('放哪儿', 'Where')), ABC.slice(0, p.spots).map((c, i) => h('button.spot' + (i === cur ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(i === cur), 'data-focus': `at-${id}-${i}`, 'aria-label': L(`位置 ${c}`, `Spot ${c}`), onclick: () => put(i) }, c)), own && moved != null && moved !== own.at ? h('button.btn.teal.small', { type: 'button', 'data-focus': 'mv-' + id, onclick: settle }, L('就放这儿', 'Put it here')) : null); }
    const soon = r.why === 'chapter' ? L('下一章开放', 'Next chapter') : r.why === 'soon' ? L('还在画图纸', 'Coming later') : ''; btn.sync({ cost: soon || (b && !own) ? 0 : r.cost || n.price, have: d.cash, max: !!own, owned: L('摆上了', 'Placed'), name: p.name, label: L('买下', 'Buy'), runs: r.why === 'cash' ? U.runsFor(r.cost - d.cash) : 0, wait: own ? '' : b ? L('正在盖，下一单回来就有', 'Ready after your next job') : soon || (r.why === 'cash' || r.ok ? '' : whyNot(r)) });
    tag.hidden = U.best !== k || !!own; el.classList.toggle('pick', !tag.hidden);
  }; el.btn = btn; void money; void RELICS; return el;
}
