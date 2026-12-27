// Fish-dex：Pip 的画本 ALL WRONG。左页是她用蜡笔画错的那条，右页贴着真鱼的照片和怎么跟它打；书口的索引贴换海，底下一排贴纸换鱼。
// 没见过的鱼她也早就画了。另两页：Chains（一口接一口的鱼）与 Legends（named.ts 的通行证墙）。
import type { RegionId, Species } from '../../core/types';
import { REGION_ORDER, TECH_INFO } from '../../core/types';
import type { MoveDef } from '../../sim/fight/api';
import { CHAINS } from '../../data/chains';
import { CLANS } from '../../data/clans';
import { MOVE_MAP } from '../../data/moves';
import { SOULS } from '../../data/souls';
import { SPECIES, SPECIES_MAP, speciesIn } from '../../data/species';
import { BAIT_NAME, KIND_NAME } from '../../world/ecology';
import { SLOT_NAME, WEATHER_NAME } from '../../world/env';
import { P as plural, T, t } from '../../i18n';
import { depthText, h, lenText, massText, svg } from '../dom';
import { btn, gl, rarity, rich, row, rows, sayNo } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon, techIcon } from '../icons';
import { fishSvg } from '../portrait-fish';
import { seaCol } from '../theme';
import type { PanelCtx, PanelId } from '../api';
import { type Kid, RANK, act, pic, pips, pop, popKey, redraw, regionName, schoolTag, tierText, refocus } from './shared';
import { doodle } from './dex-doodle';
import { BOOK_TAB, bookOpen, namedBook } from './named';
import { clue } from './soul';
import './dex.css';

type PicOpt = { shadow?: boolean; gold?: boolean; bg?: boolean };
/** 贴在书里的照片：真立绘带它自己的鲜亮底；没接渲染器时退回扁平鱼像 */
export function photo(c: PanelCtx, s: Species, w: number, ht: number, o: PicOpt = {}) {
  const e = h('div.dx-ph', { class: o.shadow ? 'sh' : '', style: { '--p1': seaCol(s.regions[0]!) } }), into = c.ui.portraitInto as ((i: HTMLImageElement, s: Species, w: number, h: number, o: PicOpt) => void) | undefined, img = h('img', { alt: '', draggable: false });
  if (into) { into(img, s, w, ht, o); e.append(img); return e; } if (c.ui.portrait) try { img.src = (c.ui.portrait as (s: Species, w: number, h: number, o: PicOpt) => string)(s, w, ht, o); e.append(img); return e; } catch { /* 立绘失败退回扁平鱼像 */ }
  e.append(svg(fishSvg(s.look, { sil: o.shadow, gold: o.gold }))); return e;
}
/** 一口接一口：n 条鱼从小到大，后一条正张嘴 */
const gulp = (n: number) => svg(`<svg viewBox="0 0 ${40 + n * 44} 60" aria-hidden="true" class="dx-gulp">${Array.from({ length: n }, (_, i) => { const r = 8 + i * 5, x = 16 + i * 32 + i * i * 5; return `<path d="M${x - r} 30L${x - r * 0.1} ${30 - r * 0.86}Q${x + r * 0.9} ${30 - r * 0.9} ${x + r * 1.3} 30Q${x + r * 0.9} ${30 + r * 0.9} ${x - r * 0.1} ${30 + r * 0.86}ZM${x + r * 1.15} 30L${x + r * 1.75} ${30 - r * 0.6}V${30 + r * 0.6}Z"/>`; }).join('')}</svg>`);

registerPanel('dex', (c) => {
  const P = c.progress, arg = typeof c.arg === 'string' ? c.arg : '', argSp = SPECIES_MAP.get(arg), dex = (id: string) => P.s.dex[id], rk = (id: string) => P.mastery(id).rank, open = REGION_ORDER.filter((r) => P.s.unlocked.includes(r) || SPECIES.some((s) => s.regions[0] === r && dex(s.id)?.n));
  let tab = '', sea: RegionId = argSp ? argSp.regions.find((r) => open.includes(r)) ?? open[0]! : open.includes(arg as RegionId) ? (arg as RegionId) : P.s.region, sel = argSp?.id ?? '', show: 'all' | 'no' | 'near' = 'all', flip = false;
  const SHOW = { all: t('Every fish'), no: t('Not met yet'), near: t('Almost a new page') } as const; c.title(t('Fish-dex'), t('ALL WRONG, a book by Pip. Now with photos.'));
  const named = bookOpen(c), toBook = named && /^named(:|$)/.test(arg), book = namedBook(c, () => paint(), toBook ? arg.slice(6) : undefined);
  const listOf = () => speciesIn(sea).slice().sort((a, b) => a.tier - b.tier || a.len[1] - b.len[1]).filter((s) => { if (show === 'all') return true; const m = P.mastery(s.id); return show === 'no' ? !m.rank : m.rank > 0 && m.rank < 5 && m.next - m.n <= 3; });
  const paint = () => {
    if (tab === BOOK_TAB.id) { redraw(c, book.view()); c.foot.replaceChildren(...book.foot()); refocus(c); return; } if (tab === 'chain') { c.foot.replaceChildren(); redraw(c, chains()); refocus(c); return; }
    const L = listOf(); if (!L.some((s) => s.id === sel)) sel = (L.find((s) => rk(s.id)) ?? L[0])?.id ?? ''; const s = SPECIES_MAP.get(sel), old = c.body.querySelector('.dx-l')?.scrollLeft;
    redraw(c, h('div.dx-tb', { style: { '--dc': seaCol(sea) } }, h('i.dx-cr.a'), h('i.dx-cr.b'), spread(s ? left(s) : null, s ? right(s) : h('p.dx-no', null, show === 'no' ? t('You have met everyone who lives here.') : t('Nobody here is that close.'))), index(), strip(L))); c.foot.replaceChildren(); flip = false;
    const r = c.body.querySelector<HTMLElement>('.dx-l'), o = r?.querySelector<HTMLElement>('.on'); if (r) { r.scrollLeft = old ?? 0; if (o && (o.offsetLeft < r.scrollLeft || o.offsetLeft + o.offsetWidth > r.scrollLeft + r.clientWidth)) r.scrollLeft = o.offsetLeft - r.clientWidth / 2 + o.offsetWidth / 2; } refocus(c);
  };
  const spread = (a: Kid, b: Kid, cls = '') => h('div.dx-bk.on-foam', { class: cls }, h('div.dx-pg.a', { class: flip ? 'flip' : '' }, a), h('div.dx-pg.b.scroll', { class: flip ? 'flip' : '' }, b), h('div.dx-sp', { 'aria-hidden': true }, Array.from({ length: 9 }, () => h('i'))));
  const toSea = (r: RegionId) => { sea = r; sel = ''; flip = true; c.string.pluck(0.5, 1); paint(); };
  /** 书口的索引贴。矮屏放不下九枚，换成贴纸条左端的一颗钮 */
  const index = () => h('nav.dx-ix', { 'aria-label': t('Stops') }, open.map((r) => h('button', { class: r === sea ? 'on' : '', 'data-f': 'r-' + r, title: regionName(r), 'aria-label': regionName(r), style: { '--ic': seaCol(r) }, onclick: () => toSea(r) }, icon('sea:' + r))));
  function strip(L: Species[]) {
    const all = speciesIn(sea), met = all.filter((s) => rk(s.id)).length, pickShow = () => pop(c, t('Which fish?'), (shut) => rows((['all', 'no', 'near'] as const).map((k) => row({ id: 'sh-' + k, on: k === show, name: SHOW[k], pick: () => { shut(); show = k; paint(); } })))), pickSea = () => pop(c, t('Which stop?'), (shut) => rows(open.map((r) => row({ id: 'sr-' + r, on: r === sea, lead: icon('sea:' + r), name: regionName(r), pick: () => { shut(); toSea(r); } }))));
    return h('div.dx-st', null, h('div.dx-sh', null, h('button.dx-sea', { 'data-f': 'sea', 'aria-label': t('Which stop?'), onclick: pickSea }, icon('sea:' + sea)), h('p', null, h('b.tt', null, regionName(sea)), h('small', null, T`${met} of ${all.length} met`)), h('button.dx-fl', { class: show === 'all' ? '' : 'on', 'data-f': 'flt', 'aria-label': SHOW[show], title: SHOW[show], onclick: pickShow }, icon('filter')), h('button.dx-fl', { 'data-f': 'rec', 'aria-label': t('Records'), title: t('Records'), onclick: () => c.ui.open('records') }, icon('disc'))),
      h('div.dx-l', null, L.map((s) => { const k = rk(s.id), e = dex(s.id); return h('button', { class: `${sel === s.id ? 'on' : ''} ${k ? '' : 'no'}`, 'data-f': s.id, 'data-first': sel === s.id, 'aria-label': k ? s.name : t('Not met yet'), onclick: () => { sel = s.id; flip = true; paint(); } }, pic(c, s, 112, 56, { known: k > 0 }), k ? pips(k, 5) : h('span.q.tt', null, '?'), k > 0 && e?.first === P.s.day && h('i.dot')); })));
  }
  function left(s: Species): Kid {
    const d = doodle(s), shut = s.tier >= 9 && !dex(s.id)?.seen; // 大家伙没露面之前，那一页她折着
    return shut ? h('div.dx-fold', null, h('i'), h('p.dx-say.tt', null, t('I folded this one. You are not ready.')), h('small', null, t('Pip, age 8'))) : [svg(d.svg), h('p.dx-say.tt', null, d.say), h('small.dx-by', null, t('Pip, age 8'))];
  }
  const fact = (k: string, ...v: Kid[]) => h('div', null, h('small', null, k), h('b', null, ...v));
  const move = (m: MoveDef) => { const known = (P.s.taught as string[]).includes(m.tech); return h('button.dx-mv', { 'data-f': 'mv-' + m.id, 'aria-label': T`Practice ${TECH_INFO[m.tech].name}`, onclick: () => (known ? c.ui.open('soundcheck' as PanelId, m.tech) : sayNo(t('You learn this one the first time a fish makes you do it.'))) }, techIcon(m.tech), h('span', null, h('b.tt', null, m.name), h('small', null, rich(m.answer)))); };
  /** 还没翻开的一段，写明还差几条 */
  const veil = (s: Species, need: number, what: string) => { const m = P.mastery(s.id); return h('p.dx-ve', null, icon('lock'), h('span', null, h('b', null, what), h('small', null, m.rank + 1 === need && m.next ? plural(m.next - m.n, 'Catch {0} more', 'Catch {0} more') : T`Opens at Mastery ${need}`))); };
  function right(s: Species): Kid {
    const k = rk(s.id), e = dex(s.id), m = P.mastery(s.id);
    if (!k) return [photo(c, s, 720, 330, { shadow: true }), h('h3.tt', null, e?.seen ? t('You saw it. It saw you first.') : t('No photo yet')), h('p.dx-m', null, h('span', null, tierText(s.tier)), rarity(s.rarity)), h('span.lb', null, t('Where to look')), clue(c, s.id), e?.seen ? h('p.dx-lore', null, plural(e.seen, 'Met {0} time. It got away.', 'Met {0} times. It got away every time.')) : null, h('div.btns', null, btn(t('Show on Chart'), () => c.ui.open('chart', { region: sea }), { id: 'chart', icon: 'map' }))];
    const best = e!.best, [lo, hi] = s.len, at = Math.max(0, Math.min(1, (best - lo) / (hi - lo))), mv = [...new Set(s.moves.map((x) => x.id))].map((id) => MOVE_MAP.get(id)!).filter(Boolean), so = SOULS[s.id];
    return [h('div.dx-top', null, photo(c, s, 720, 330, { gold: !!e!.gold, bg: true }), h('div.dx-ru', { style: { '--at': String(at) } }, h('i'), h('b.tt.n', null, lenText(best)), h('small', null, lenText(lo)), h('small', null, lenText(hi)))),
      h('div.dx-nm', null, h('h3.tt', null, s.name), h('p.dx-ep', null, s.epithet), h('p.dx-m', null, h('span', null, tierText(s.tier)), h('span', null, CLANS[s.clan].name), rarity(s.rarity))),
      h('div.dx-ma', null, h('span', { 'aria-hidden': true }, [1, 2, 3, 4, 5].map((i) => h('i', { class: i <= k ? 'on' : '' }))), h('b', null, RANK[k]), k < 5 && m.next > m.n && h('small', null, plural(m.next - m.n, '{0} more to the next page', '{0} more to the next page'))),
      h('span.lb', null, t('How it fights')), k >= 2 ? [h('p.dx-ti', null, rich(s.tactic)), h('div.dx-mvs', null, mv.map(move))] : veil(s, 2, t('Its moves, and how to answer them')),
      h('span.lb', null, t('Where to find it')), h('div.dx-w', null, fact(t('Water'), s.zones.map((z) => KIND_NAME[z]).join(', ')), fact(t('Depth'), `${s.depth[0]}–${depthText(s.depth[1])}`), fact(t('Time|~of day'), s.times ? s.times.map((x) => SLOT_NAME[x]).join(', ') : t('Any time')), fact(t('Weather'), s.weathers ? s.weathers.map((w) => WEATHER_NAME[w]).join(', ') : t('Any weather')), fact(t('Bait'), s.chainOnly ? t('Live fish only. Use Go Live.') : s.baits.map((b) => BAIT_NAME[b]).join(', ')), !!s.eats?.length && fact(t('Also eats'), s.eats.slice(0, 4).map((x) => CLANS[x as Species['clan']]?.name ?? SPECIES_MAP.get(x)?.name ?? '').filter(Boolean).join(', '))),
      so && h('span.lb', null, t('Its Sample')), so && (k >= 3 ? h('div.dx-so', null, h('b.tt', null, so.name), schoolTag(so.sig?.for), h('p', null, rich(so.desc(Math.max(1, P.soulRank(s.id))))), h('div.btns', null, btn(t('Open in Samples'), () => c.ui.open('soul', s.id), { id: 'soul', kind: 'quiet', icon: 'pads' }), s.tier >= 9 && P.fx('replay') > 0 && btn(t('Meet it again in a dream'), () => act(c, `replay:${s.id}`), { id: 'replay', kind: 'quiet', icon: 'moon' }))) : veil(s, 3, t('What it can teach your rod'))),
      h('span.lb', null, t('You two')), h('div.dx-w', null, fact(t('Caught'), String(e!.n)), fact(t('Biggest'), lenText(best)), fact(t('About'), massText(s.k * best ** 3 * 1000)), fact(t('Got away'), String(e!.lost ?? 0)), e!.big > 0 && fact(t('XXL'), String(e!.big)), e!.gold > 0 && fact(t('Golden'), String(e!.gold)), e!.first !== undefined && fact(t('First met'), T`Day ${e!.first}`)), h('p.dx-lore', null, s.lore)];
  }
  function chains(): HTMLElement {
    const got = new Set(P.s.chains), item = (x: (typeof CHAINS)[number], i: number) => { const ok = got.has(x.id); return h('article', { class: ok ? 'on' : '' }, gulp(2 + (i % 4)), h('div', null, h('h4.tt', null, ok ? x.name : t('???|~unnamed chain')), h('p', null, ok ? x.poem : x.hint), ok ? h('small', null, x.hint) : x.pearl ? h('small.prl', null, gl('pearl'), String(x.pearl)) : null)); }, half = Math.ceil(CHAINS.length / 2);
    return h('div.dx-tb.cn', { style: { '--dc': seaCol(sea) } }, spread(h('div.scroll', null, h('header', null, h('h3.tt', null, T`${got.size} of ${CHAINS.length} Chains named`), h('p', null, t('A small fish bites. A bigger fish bites that one. Some of those have names.'))), CHAINS.slice(0, half).map(item)), CHAINS.slice(half).map((x, i) => item(x, i + half)), 'cn'));
  }
  c.tabs([{ id: 'fish', name: t('Fish|~tab') }, { id: 'chain', name: t('Chains') }, ...(named ? [BOOK_TAB] : [])], (id) => { tab = id; paint(); }, toBook ? BOOK_TAB.id : arg === 'chain' ? 'chain' : 'fish');
  return { size: 'free', veil: 1, refresh: paint, key: (k) => popKey(c, k) || ((k === 'Escape' || k === 'Backspace') && tab === BOOK_TAB.id && book.back()) };
});
