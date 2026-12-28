// 老街：八家店、十样摆设，一行一处。每行写清三件事：长期好处现在 → 以后、升这一级送什么、多少钱。
// 从上往下：现在买得起的（店和摆设混着排，便宜的在前）、正在盖的、还要攒钱的、已经弄好的；后面几章才开放的收成一行，点一下才展开。
// 点一行，镜头推到那一处；点街上的店，也会打开这一页停在它那行。摆设选中以后在行里挑位置，街上当场先摆出来给你看。
import { fill, h, money } from '../../../core/util.js';
import { L } from '../../../i18n.js';
import { PLAZA, RELICS, SHOPS } from '../../../data/street.js';
import { SHOTS } from '../../../data/town.js';
import { move } from '../../../game/street.js';
import { chapterOf } from '../../../game/story.js';
import { icon } from '../../../ui/icons.js';
import { bar, kick, pips, setPips } from '../../../ui/widgets.js';
import { canBuy, next, plazas, shops, whyNot } from '../model.js';
import { placePic } from '../pics.js';
import { effSay, priceButton, stampRow } from '../rows.js';
import { group } from './gear.js';

const ABC = ['A', 'B', 'C'], LINE = {
  garage: L('咱家的车库', 'Home base'), noodle: L('王婶的汤，凌晨三点还热着', "Auntie Wang's soup, hot at 3 a.m."), tea: L('说书先生什么都知道', 'The storyteller knows every bank'), grocer: L('陈伯什么都卖', 'Uncle Chen sells everything'), barber: L('阿强手比剪子快', "Ah Qiang's paws beat his scissors"),
  laundry: L('孙阿婆什么都洗得干净', 'Granny Sun gets anything clean'), gallery: L('梅姨一眼看出真假', 'Auntie Mei can spot a fake'), club: L('阿龙把着门', "Long's on the door"),
}, WHAT = {
  lamp: L('三盏路灯，两丛花', 'Three lamps, two flower beds'), chess: L('两位大爷，一盘下不完的棋', 'Two grandpas, one endless game'), grill: L('香味能飘到街口', 'You can smell it from the corner'), line: L('床单和鸽子，风一吹就动', 'Sheets, pigeons and a breeze'), lantern: L('天一黑，整条街都是暖的', 'Warm light over the whole street'),
  candy: L('红亮亮插满一把，小孩排队', 'A whole bundle of them. Kids will queue'), toycar: L('发条铁皮猫，只会倒着走', 'Wind-up tin cats. They only walk backwards'), tree: L('树底下坐一圈人', 'A ring of neighbours in the shade'), teatable: L('一壶茶坐一下午', 'One pot, all afternoon'), dance: L('音响一响，阿姨们就来', 'Hit play and the aunties appear'),
};

export function streetPage(U, o = {}) {
  const { S, state } = U, rows = new Map(), pb = bar('.fat'), pt = h('span'), pn = h('b'), num = h('b.num'); let sel = null;
  const focusOn = (id, move = true) => {
    if (sel === id && move) return; const was = sel; sel = id; U.item = id; if (was && was !== id) S.town.unpreview(); for (const [k, r] of rows) r.classList.toggle('sel', k === id); rows.get(was)?.sync(); rows.get(id)?.sync(); if (!id) return;
    if (SHOPS[id]) { if (move) S.cam.to(SHOTS[id] ? id : 'over', .6); S.light.focus(S.town.chunks.get(id) || null); const p = S.town.spot(id); S.folk.focus(p.x, p.z, false); } else { S.light.focus(null); if (move) S.cam.to('over', .5); rows.get(id).look?.(); }
  };
  const K = (id) => (SHOPS[id] ? 'shop:' : 'plaza:') + id, state0 = (id) => { const { ok, why } = canBuy(state.d, K(id)); return ok ? 'can' : why === 'here' ? 'here' : why === 'cash' || why === 'queue' ? 'save' : why === 'chapter' || why === 'soon' ? 'later' : 'done'; };
  /* 开着页的时候不再换位置：分组和次序只在打开那一刻排 */ const box = { can: [], here: [], save: [], done: [], later: [] }; for (const id of [...shops(), ...plazas()]) box[state0(id)].push([next(state.d, K(id)).price || 0, id]); for (const k of ['can', 'save']) box[k].sort((a, b) => a[0] - b[0]);
  const make = ([, id]) => { const r = SHOPS[id] ? shopRow(U, id, focusOn) : plazaRow(U, id, focusOn, () => sel === id); rows.set(id, r); return r; }, part = (k, title, note) => (box[k].length ? group(title, note, h('div.rows', box[k].map(make))) : null);
  const far = box.later.filter(([, id]) => SHOPS[id]), farBox = h('div.rows', { hidden: true }, far.map(make)), wait = h('button.later', { type: 'button', 'data-focus': 'later', 'aria-expanded': 'false', onclick: () => { U.audio.play('click'); unfold(farBox.hidden); } }, icon('lock'), h('div', h('b', L(`还有 ${box.later.length} 处，后面几章开放`, `${box.later.length} more open in later chapters`)), h('span', box.later.map(([, id]) => (SHOPS[id] || PLAZA[id]).name).join(L('、', ', ')))), far.length ? icon('arrow') : null);
  const unfold = (on) => { if (!far.length) return; farBox.hidden = !on; wait.classList.toggle('open', on); wait.setAttribute('aria-expanded', String(on)); };
  const page = {
    title: L('老街', 'Street'), sub: L('修好一处，好处一直都在', 'Every repair pays off for good'), keep: !!o.id, cls: '.p-town',
    body: [h('div.chbar', h('div', pn, pt), num, pb),
      part('can', L('现在买得起', 'You can afford these'), L('动工以后，下一单回来就开张', 'Work starts now and it opens after your next job')), part('here', L('正在盖', 'Under way'), L('下一单回来开张', 'Opens after your next job')), part('save', L('攒够钱就能修', 'Save up for these'), L('票根上写着还差多少', 'The ticket says how much is missing')), part('done', L('弄好了的', 'Done'), L('好处一直都在', 'The bonus stays on')), box.later.length ? wait : null, farBox],
    note: () => { const n = [...rows].filter(([id]) => canBuy(state.d, K(id)).ok).length; return n ? L(`${n} 样买得起`, `${n} you can afford`) : ''; },
    start: () => (sel && rows.get(sel)?.btn) || [...rows.values()].find((r) => r.btn?.classList.contains('can'))?.btn || rows.values().next().value.btn,
    /** 街上点了哪家：停到那一行 */
    pick(id, flash = true) { if (!rows.has(id)) return; if (farBox.contains(rows.get(id))) unfold(true); focusOn(id); U.reveal(id, flash); }, get pan() { return S.cam.over; }, get id() { return sel; },
    sync() { const { d } = state, c = chapterOf(d), have = Math.max(0, c.need - c.streetLeft); pn.textContent = L(`第 ${c.n} 章 · ${c.name[0]}`, `Ch. ${c.n} · ${c.name[1]}`); pt.textContent = c.streetLeft ? L(`再修 ${c.streetLeft} 处，开大活`, `Fix ${c.streetLeft} more to unlock the big job`) : L(...c.say); /* 和“下一步”同一句话 */ num.textContent = c.need ? L(`修好 ${have} / ${c.need} 处`, `${have} / ${c.need} fixed`) : ''; pb.hidden = !c.need; pb.set(c.need ? have / c.need : 1); for (const r of rows.values()) r.sync(); },
    dispose() { S.town.unpreview(); S.light.focus(null); },
  };
  if (o.id && rows.has(o.id)) queueMicrotask(() => { if (S.pane === page) page.pick(o.id, o.flash !== false); }); return page;
}

function shopRow(U, id, pick) {
  const { state } = U, k = 'shop:' + id, s = SHOPS[id], lvl = h('span.row-lv.num'), tag = h('span.tag.best', { hidden: true }, L('推荐', 'Best buy')), pip = pips(0, 3), eff = h('div.row-effs'), gift = h('div.row-gift'), btn = priceButton((b) => { pick(id); U.buy(k, b); }, { 'data-focus': 's-' + id }, U);
  const el = h('div.row.haspic', { 'data-item': id, onclick: (e) => { if (!e.target.closest('.pb')) { U.audio.play('tab'); pick(id); } } }, h('div.row-pic', placePic(id)), h('div.row-main', h('div.row-name', s.name, lvl, tag), h('div.row-desc', LINE[id]), eff, gift, pip), btn); let was = null;
  el.sync = () => {
    const { d } = state, n = next(d, k), r = canBuy(d, k), b = d.street.build.find((x) => x.k === 'shop' && x.id === id), full = n.full, relic = n.relic, sig = [n.lv, !!b].join();
    if (sig !== was) {
      if (was != null) { kick(el, 'bump'); if (b) stampRow(el, L('动工', 'STARTED')); } was = sig; lvl.textContent = b ? L('正在盖', 'Under way') : n.lv ? L(`${n.lv} 级`, `Lv. ${n.lv}`) : L('没开张', 'Closed'); setPips(pip, n.lv, !!b); el.classList.toggle('owned', n.lv > 0); el.classList.toggle('maxed', full); el.classList.toggle('building', !!b);
      fill(eff, effSay([n.lv ? n.say[0] : '', n.say[1]], { lv: n.lv, max: full }));
      const g = full ? [] : n.gives || []; fill(gift, relic && !b ? h('span.gift.need', icon('rl_' + relic.id), h('span', L(`三级要等「${relic.name}」搬回家`, `Level 3 needs ${relic.name}`))) : g.map((x) => h('span.gift', icon(x.id), h('span', x.crew ? L(`来个伙计：${x.name}`, `Crew: ${x.name}`) : L(`送道具：${x.name}`, `Gadget: ${x.name}`))))); gift.hidden = !gift.firstChild;
    }
    const soon = r.why === 'chapter' ? L('下一章开放', 'Next chapter') : r.why === 'soon' ? L('还在画图纸', 'Coming later') : ''; btn.sync({ cost: relic || soon || b ? 0 : r.cost || n.price, have: d.cash, max: full, owned: L('修满了', 'Complete'), name: s.name, label: n.lv ? L('升级', 'Upgrade') : L('开张', 'Open'), runs: r.why === 'cash' ? U.runsFor(r.cost - d.cash) : 0, wait: full ? '' : b ? L('正在盖，下一单回来开张', 'Opens after your next job') : relic ? L('找老物件', 'Find it') : soon || (r.why === 'cash' || r.ok ? '' : whyNot(r)) });
    btn.disabled = !!relic; tag.hidden = U.best !== k || full; el.classList.toggle('pick', !tag.hidden);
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
