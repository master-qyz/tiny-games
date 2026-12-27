// Freestyle 的牌面：Loop 是一圈首尾相接的波形，每张的波形由它自己的 id 长出来，认得出、不重样。
// 三选一、随身的一叠、The Afterparty、路上的事、歇脚都在这儿；各屏只管画，动作交给 Run。
import { EVENT_MAP } from '../../sim/expedition/events';
import { ECON, activesIn, honeable, viewCard, type BoonView, type Card, type Run } from '../../sim/expedition';
import { registry } from '../../sim/build';
import { T, t } from '../../i18n';
import { NPCS } from '../../data/npcs';
import { h, num, svg } from '../dom';
import { btn, rarity, rich } from '../dom-kit';
import { icon, iconInner } from '../icons';
import { personSvg } from '../portrait';
import type { PanelCtx } from '../api';
import { type Kid, face, npcName, pic, schoolInk } from './shared';

export interface View { c: PanelCtx; r: Run; draw(): void; /** 面板自己记的东西：选中谁、开着哪一层 */ ui: { sel: string; mode: string } }
type Look = Pick<BoonView, 'id' | 'kind' | 'ch' | 'school' | 'sp'>;
/** 底色：有流派的随流派，其余各有一色。Gold Record 是金的，Jinx 没有颜色 */
export const boonInk = (v: Pick<BoonView, 'school' | 'kind'>) => (v.school && v.kind !== 'soul' ? schoolInk(v.school) : { soul: 'var(--aqua)', relic: 'var(--sun)', bond: 'var(--s-remix)', mate: 'var(--s-crew)', goods: 'var(--foam)', curse: 'var(--mute)', node: 'var(--foam)', form: 'var(--foam)' }[v.kind]);
const seed = (s: string) => { let k = 7; for (const ch of s) k = (Math.imul(k, 31) + ch.charCodeAt(0)) >>> 0; return k; };
/** 一圈波形。外圈长短由 id 定；Gold Record 换成唱片的纹，Jinx 缺一角 */
export function loopRing(v: Look): SVGSVGElement {
  const k = seed(v.id), N = 72, f1 = 2 + (k % 4), f2 = 5 + ((k >> 3) % 6), p1 = (k % 628) / 100, p2 = ((k >> 5) % 628) / 100, P = (r: number, a: number) => `${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}`; let d = '';
  if (v.kind !== 'relic') for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 - Math.PI / 2; if (v.kind === 'curse' && i > 8 && i < 20) continue; const e = 0.5 + 0.28 * Math.sin(a * f1 + p1) + 0.22 * Math.sin(a * f2 + p2), n = ((k >> (i % 13)) & 3) / 3; d += `M${P(66, a)}L${P(70 + (e * 0.72 + n * 0.28) * 27, a)}`; }
  const body = v.kind === 'relic' ? `<circle cx="100" cy="100" r="97" class="g0"/>${[88, 80, 72, 64, 56].map((r) => `<circle cx="100" cy="100" r="${r}" class="g1"/>`).join('')}<path class="g2" d="M100 100L${P(97, -2.2)}A97 97 0 0 1 ${P(97, -1.75)}ZM100 100L${P(97, 0.94)}A97 97 0 0 1 ${P(97, 1.4)}Z"/><circle cx="100" cy="100" r="44" class="g3"/>` : `<path d="${d}" class="w"/><circle cx="100" cy="100" r="58" class="k"/>`;
  return svg(`<svg viewBox="0 0 200 200" class="lp-r" aria-hidden="true">${body}</svg>`);
}
/** 圆心里放什么：有鱼放鱼，别的放两个字母，字母也是它的唱片贴纸 */
export const loopArt = (c: PanelCtx, v: Look, w: number, blind = false) => h('span.lp', { class: `k-${v.kind}` }, loopRing(blind ? { ...v, id: '?', kind: 'node' } : v), blind ? h('b.hero', null, '?') : v.sp ? pic(c, v.sp, Math.round(w * 0.74), Math.round(w * 0.37)) : h('b.hero', null, v.ch), v.kind === 'relic' && h('i'));

const dud = (): string => t("The label is smudged. You'll find out when you pick it.");
/** 大牌：上半一整块颜色，下半写字 */
export function boonCard(c: PanelCtx, v: BoonView, o: { id: string; pick: () => void; first?: boolean }) {
  const up = v.from > 0 && !v.blind; return h('button.lc', { class: `k-${v.kind}`, 'data-f': o.id, 'data-first': o.first, style: { '--sc': boonInk(v) }, onclick: o.pick },
    h('span.lc-a', null, rarity(v.rarity), v.school && !v.blind && icon(v.school, 'lc-s'), loopArt(c, v, 200, v.blind), up && h('em.lb', null, icon('up'), T`Lv ${v.from} to ${v.lv}`)),
    h('span.lc-t', null, h('b.tt', null, v.blind ? '???' : v.name), h('small', null, v.blind ? t('Mystery Loop') : v.type), h('span.lc-d', null, rich(v.blind ? dud() : v.desc)), !v.blind && v.cost && h('span.lc-c', null, icon('warn'), h('span', null, rich(v.cost))), !v.blind && v.syn.length > 0 && h('span.lc-f', null, v.syn.slice(0, 2).map((x) => h('i', null, x)))));
}
/** 小牌：横着一条，货架、精修、交换用 */
export function boonRow(c: PanelCtx, v: BoonView, o: { id: string; pick: () => void; first?: boolean; right?: Kid; off?: string | null; sold?: boolean }) {
  return h('button.lr', { class: `k-${v.kind} ${o.sold ? 'sold' : ''} ${o.off ? 'no' : ''}`, 'data-f': o.id, 'data-first': o.first, disabled: o.sold, style: { '--sc': boonInk(v) }, onclick: () => (o.off ? c.toast(o.off, 'bad') : o.pick()) }, h('span.lr-a', null, loopArt(c, v, 100, v.blind)), h('span.lr-t', null, h('b.tt', null, v.blind ? '???' : v.name), h('small', null, v.type, ' ', rarity(v.rarity)), h('span', null, rich(v.blind ? dud() : v.desc), v.cost && !v.blind && h('em', null, ' ', rich(v.cost)))), o.right && h('span.lr-p', null, o.right));
}
/** 随身的小圆牌 */
export const token = (c: PanelCtx, r: Run, d: Card, o: { on?: boolean; pick?: () => void; id?: string } = {}) => { const v = viewCard(r.s, d), slot = d.id[0] === 'n' ? r.s.slots.indexOf(d.id.slice(2)) : -1; return h('button.lt', { class: `k-${v.kind} ${o.on ? 'on' : ''}`, 'data-f': `d-${d.id}`, title: v.name, 'aria-label': v.name, style: { '--sc': boonInk(v) }, onclick: o.pick }, h('span', null, v.sp ? pic(c, v.sp, 44, 22) : h('b.tt', null, v.ch)), v.max > 1 && v.lv > 1 && h('i.n', null, String(v.lv)), slot >= 0 && h('u.n', null, String(slot + 1))); };
/** 随身的一叠：能放的技能在前，其余按种类 */
export function deckList(v: View): Kid {
  const { c, r, ui } = v, D = r.s.deck, acts = activesIn(D), is = (d: Card) => d.id[0] === 'n' && acts.includes(d.id.slice(2)), at = (d: Card) => { const i = r.s.slots.indexOf(d.id.slice(2)); return i < 0 ? 9 : i; };
  const g = (name: string, l: Card[]) => l.length > 0 && h('div.xd', null, h('span.lb', null, name), h('div', null, l.map((d) => token(c, r, d, { on: ui.sel === d.id, pick: () => { ui.sel = ui.sel === d.id ? '' : d.id; v.draw(); } })))), of = (k: string) => D.filter((d) => k.includes(d.id[0]!) && !is(d));
  return [g(t('Skills|~loops'), D.filter(is).sort((a, b) => at(a) - at(b))), g(t('Loops'), of('nfb')), g(t('Samples and Bandmates'), of('sm')), g(t('Gold Records'), of('r')), g(t('Jinxes'), of('c'))];
}
/** 选中的那张写的是什么；场下的技能可在此换上场 */
export function deckInfo(v: View): Kid {
  const { c, r, ui } = v, d = r.s.deck.find((x) => x.id === ui.sel); if (!d) return null; const b = viewCard(r.s, d), node = d.id.slice(2), out = d.id[0] === 'n' && activesIn(r.s.deck).includes(node) && !r.s.slots.includes(node);
  return h('div.xi', { style: { '--sc': boonInk(b) } }, h('div.xi-h', null, loopArt(c, b, 90), h('div', null, h('h4.tt', null, b.name), h('small', null, b.type))), h('p', null, rich(b.desc)), b.cost && h('p.lc-c', null, icon('warn'), h('span', null, rich(b.cost))), out && h('div.xi-b', null, h('span.lb', null, t('Swap it in for')), r.s.slots.map((x, i) => btn(registry.actives.get(x)?.name ?? '', () => { r.equip(i, node); v.draw(); }, { id: 'eq' + i }))));
}
export const tickets = (n: number, lack = false) => h('span.tk.n', { class: lack ? 'lack' : '', title: t('Tickets') }, icon('ticket'), num(n));

// ───── 三选一 ─────
export function pickView(v: View): Kid {
  const { c, r } = v, o = r.s.offers[0]!, cards = r.current(); return h('div.lp-v', null, h('div.lp-h', null, h('h3.tt', null, o.title), h('p', null, o.left > 1 ? T`Take ${o.left} of these.` : cards.length > 1 ? t('Take one. It stays with you for this run.') : t('Last one'))),
    h('div.lp-c', { class: `n${cards.length}` }, cards.map((b, i) => boonCard(c, b, { id: 'pick' + i, first: i === 0, pick: () => { const blind = b.blind, name = b.name; c.audio.play(b.rarity >= 4 ? 'ui.good' : 'ui.card'); c.string.pluck((i + 0.5) / cards.length, 1.5); r.pick(i); if (blind) c.toast(T`It was ${name}!`, 'good'); v.ui.sel = ''; v.draw(); } }))));
}

// ───── The Afterparty：雾里的夜市 ─────
const market = () => { const C = ['#FF7FCE', '#1FE0D2', '#FFC933', '#7C5CFF'], stall = (x: number, w: number, c: string, y = 560) => `<g transform="translate(${x} ${y})"><path d="M0 0H${w}V240H0Z" fill="#0A1536"/><path d="M-20 0L16 -74H${w - 16}L${w + 20} 0Z" fill="${c}"/>${Array.from({ length: Math.round(w / 60) }, (_, i) => `<path d="M${-20 + (i * (w + 40)) / Math.round(w / 60)} 0h${(w + 40) / Math.round(w / 60)}a${(w + 40) / Math.round(w / 60) / 2} 26 0 0 1 ${-(w + 40) / Math.round(w / 60)} 0Z" fill="${i % 2 ? '#F5FBFF' : c}"/>`).join('')}<path d="M14 30H${w - 14}V128H14Z" fill="${c}" opacity=".28"/><path d="M-8 128H${w + 8}V150H-8Z" fill="#F5FBFF" opacity=".9"/></g>`;
  const cord = (y: number, s: number, o: number) => { let g = `<path d="M-20 ${y}Q400 ${y + s} 800 ${y}T1620 ${y}" stroke="#26324F" stroke-width="3" fill="none"/>`; for (let i = 0; i < 34; i++) { const u = i / 33, x = u * 1600, q = (u * 2) % 1, yy = y + (u < 0.5 ? 1 : -1) * s * 2 * q * (1 - q); g += `<circle cx="${x.toFixed(0)}" cy="${(yy + 9).toFixed(0)}" r="15" fill="${C[(i + o) % 4]}" opacity=".16"/><circle cx="${x.toFixed(0)}" cy="${(yy + 9).toFixed(0)}" r="6" fill="${C[(i + o) % 4]}"/>`; } return g; };
  return svg(`<svg class="ap-bg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="apf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140B3A"/><stop offset=".6" stop-color="#4A1F78"/><stop offset="1" stop-color="#B23A8A"/></linearGradient></defs><rect width="1600" height="900" fill="url(#apf)"/><g opacity=".5">${stall(120, 240, C[1]!, 500)}${stall(520, 200, C[2]!, 510)}${stall(1220, 230, C[0]!, 500)}</g><path d="M0 640Q300 590 620 640T1240 630T1700 640V900H0Z" fill="#B23A8A" opacity=".5"/>${stall(-40, 260, C[0]!, 600)}${stall(1330, 300, C[3]!, 600)}<path d="M0 760Q400 700 800 750T1600 740V900H0Z" fill="#071427" opacity=".75"/>${cord(150, 70, 0)}${cord(230, -56, 2)}</svg>`); };
export function shopView(v: View): Kid {
  const { c, r, ui } = v, s = r.s, S = s.shop!, curse = s.deck.find((d) => d.id[0] === 'c'), say = (why: string | null, ok: string) => { if (why) c.toast(why, 'bad'); else { c.toast(ok, 'good'); c.string.pluck(0.6, 1.4); } v.draw(); };
  if (ui.mode === 'swap') return h('div.ap', null, market(), h('div.ap-sw.scroll', null, h('p', null, t('Hand Mirage one Loop. You get another, just as rare. No peeking first. The price goes up every time.')), h('div.lr-g', null, s.deck.filter((d) => d.id[0] !== 'c').map((d, i) => boonRow(c, viewCard(s, d), { id: 'sw' + i, first: i === 0, pick: () => { const had = new Map(s.deck.map((x) => [x.id, x.lv])), old = viewCard(s, d).name, why = r.swap(d.id), got = s.deck.find((x) => (had.get(x.id) ?? 0) < x.lv); ui.mode = ''; say(why, got ? T`${old} became ${viewCard(s, got).name}` : t('Swapped')); } })))));
  const line = S.ticket ? t("That's my own ticket. First one is on the house.") : s.coin < 30 ? t("Looking is free. So is looking twice.") : [t('Somebody lost all of this. Tonight somebody finds it.'), t('Good fog tonight. Everything looks better in fog.'), t('I remember every price. I forget every face.')][s.layer % 3]!;
  const work = (name: string, note: string, right: Kid, id: string, ic: string, on: () => void) => h('button.ap-w', { 'data-f': id, onclick: on }, icon(ic), h('span', null, h('b', null, name), h('small', null, note)), right);
  return h('div.ap', null, market(), h('div.ap-m', null, svg(personSvg('mirage', 'sly', { bust: true }))), h('div.ap-l', null, h('p.ap-s', null, face('mirage', 'sly'), h('b.lb', null, npcName('mirage')), h('span', null, line)),
    work(t('Fix your Line'), S.mended ? t('Closed for tonight') : T`+${Math.round(r.hpMax * ECON.mendHp)} Line`, S.mended ? null : tickets(S.mend, s.coin < S.mend), 'mend', 'line', () => say(r.mend(), t('Good as new. Better, if you ask Mirage.'))), work(t('Trade a Loop'), t('One for another, just as rare'), tickets(S.swap, s.coin < S.swap), 'swap', 'swap', () => { if (s.coin < S.swap) { c.toast(t('Not enough tickets'), 'bad'); return; } ui.mode = 'swap'; v.draw(); }), curse && work(t('Wash off a Jinx'), viewCard(s, curse).name, tickets(S.wash, s.coin < S.wash), 'wash', 'clear', () => say(r.wash(curse.id), t('Gone. You feel lighter.')))),
    h('div.ap-g.scroll', null, S.wares.map((w, i) => { const b = viewCard(s, w); return boonRow(c, b, { id: 'buy' + i, first: i === 0, sold: w.sold, off: w.sold ? null : !S.ticket && s.coin < w.price ? t('Not enough tickets') : null, right: w.sold ? h('b.lb', null, t('Sold')) : S.ticket ? h('b.lb', null, t('Free|~price')) : tickets(w.price, s.coin < w.price), pick: () => say(r.buy(i), T`${b.name} is yours`) }); })));
}

// ───── 路上的事 ─────
export function eventView(v: View): Kid {
  const { c, r } = v, s = r.s, ev = s.event!, d = EVENT_MAP.get(ev.id)!, who = d.who && NPCS[d.who] ? d.who : null;
  return h('div.ev', null, h('div.ev-a', null, h('span.ev-d', null, loopRing({ id: d.id, kind: 'node', ch: d.ch })), who ? h('span.ev-p', null, svg(personSvg(who, ev.out ? 'happy' : 'calm', { bust: true }))) : h('span.ev-q', null, icon('compass'))),
    h('div.ev-t.scroll', null, who && h('b.lb.live', null, npcName(who)), h('h3.tt', null, d.name), h('p.ev-x', null, rich(ev.out ?? d.text)),
      ev.out ? [h('div.ev-g', null, (ev.got ?? []).map((g, i) => h('span', { class: ev.bad?.[i] ? 'bad' : '' }, icon(ev.bad?.[i] ? 'down' : 'up'), h('span', null, rich(g)))), !ev.got?.length && h('span.none', null, t('Nothing happened. That happens too.'))), btn(s.offers.length ? t('See what it is') : s.foe ? t('Cast in') : t('Move on'), () => { r.leave(); v.draw(); }, { kind: 'main', id: 'go', first: true })]
        : h('div.ev-c', null, d.choices.map((o, i) => { const off = o.need?.coin && s.coin < o.need.coin ? T`Costs ${o.need.coin} tickets. You have ${s.coin}.` : null; return h('button', { class: off ? 'no' : '', 'data-f': 'ans' + i, 'data-first': i === 0, onclick: () => { const why = off ?? r.answer(i); if (why) c.toast(why, 'bad'); else c.string.pluck(0.3 + i * 0.2, 1); v.draw(); } }, h('b.n', null, String(i + 1)), h('span', null, h('b', null, o.label), h('small', null, off ?? rich(o.note)))); }))));
}

// ───── 歇脚：四张唱片，今晚只放得完一张 ─────
export function restView(v: View): Kid {
  const { c, r, ui } = v, s = r.s, used = s.rest?.used, can = honeable(s), curse = s.deck.find((d) => d.id[0] === 'c'), mend = Math.round(Math.min(r.hpMax - s.hp, r.hpMax * ECON.rest * r.heat.mend)), done = (why: string | null, ok: string) => { if (why) c.toast(why, 'bad'); else { ui.mode = ''; c.toast(ok, 'good'); c.string.pluck(0.5, 1.5); } v.draw(); };
  if (used) return h('div.rs.end', null, h('div.rs-h', null, h('h3.tt', null, t('Almost morning')), h('p', null, ({ mend: t('You checked every inch and waxed the rough bits. The Line says nothing. It feels good, though.'), hone: t('You did the same move 200 times. The next one did itself.'), hum: t('You hummed a bit. Something under the boat hummed along, half a beat late.'), wash: t('It took three buckets. The third one stayed clean.') } as Record<string, string>)[used] ?? ''), btn(t('Set off'), () => { r.leave(); v.draw(); }, { kind: 'main', id: 'go', first: true })));
  if (ui.mode === 'hone') return h('div.rs-l.scroll', null, h('p', null, t('Which one do you want to practice?')), h('div.lr-g', null, can.map((x, i) => { const b = viewCard(s, x); return boonRow(c, b, { id: 'hone' + i, first: i === 0, right: h('b.lb.live', null, T`Lv ${b.lv}`), pick: () => done(r.rest('hone', x.id), T`${b.name} got better`) }); })));
  const opt = (id: string, ic: string, col: string, name: string, note: string, on: () => void, off?: string | null) => h('button.rs-o', { class: off ? 'no' : '', 'data-f': id, 'data-first': id === (mend < 1 ? 'hone' : 'mend'), style: { '--sc': col }, onclick: () => (off ? c.toast(off, 'bad') : on()) }, svg(`<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="98" class="v0"/>${[88, 80, 72, 64].map((q) => `<circle cx="100" cy="100" r="${q}" class="v1"/>`).join('')}<circle cx="100" cy="100" r="52" class="v2"/><g class="v3" transform="translate(66 66) scale(2.83)">${iconInner(ic)}</g></svg>`), h('b.tt', null, name), h('small', null, off ?? note));
  return h('div.rs', null, h('div.rs-h', null, h('h3.tt', null, t('One quiet night')), h('p', null, t('Calm water, a cooler and a record player. There is time to play one record.'))), h('div.rs-g', null, opt('mend', 'line', 'var(--aqua)', t('Fix your Line'), T`+${mend} Line`, () => done(r.rest('mend'), t('All fixed')), mend < 1 ? t('Your Line is already full') : null), opt('hone', 'up', 'var(--volt)', t('Practice'), t('Level up one Loop'), () => { ui.mode = 'hone'; v.draw(); }, can.length ? null : t('Nothing left to level up')), opt('hum', 'note', 'var(--s-drift)', t('Hum a tune'), t('Next pick has one more Loop, and better ones'), () => done(r.rest('hum'), t('Something down there remembers it now'))), curse && opt('wash', 'clear', 'var(--mute)', t('Wash off a Jinx'), viewCard(s, curse).name, () => done(r.rest('wash', curse.id), t('All clean')))));
}
