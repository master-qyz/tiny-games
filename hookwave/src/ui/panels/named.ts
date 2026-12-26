// 名册：庄先生那本《海里有的东西》的后半本，长在图鉴面板里的一页（dex.ts 用）。左边九片海，右边一页一条；头一页是扉页，盖着一方方小印。
// 没见过的只有影子和线索，逐样写明缺什么；见过的是鱼拓。门没开（named_open）时 dex.ts 不给这一页。
import type { RegionId } from '../../core/types';
import { REGION_ORDER } from '../../core/types';
import type { NamedFish } from '../../data/named/types';
import type { PanelCtx } from '../api';
import { AGAIN, NAMED, NAMED_MAP, namedIn } from '../../data/named';
import { LAST_PAGE } from '../../data/quests/side11';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';
import { ALL_NAMED, NAMED_OPEN, againOpen, met, metCount, parts, wanted, type CallCtx, type CallPart } from '../../sim/named/call';
import { zoneAt } from '../../world/chart';
import { cn, h, lenText } from '../dom';
import { btn } from '../dom-kit';
import { icon } from '../icons';
import { secText } from '../named-card';
import { rubbing, sealOf } from '../rubbing';
import { type Kid, leader, npcName, panelWorld as worldNow, pic, regionName } from './shared';
import './named.css';

export const BOOK_TAB = { id: 'named', name: '名册' };
export const bookOpen = (c: PanelCtx) => !!c.progress.s.flags[NAMED_OPEN];
const boss = (n: NamedFish) => n.id.startsWith('yx_');
type At = 'cover' | 'again' | RegionId;

/** redraw 由图鉴给：整页重画并找回焦点。goto 给 'named:<id>' 里的 id，直达那一条 */
export function namedBook(c: PanelCtx, redraw: () => void, goto?: string) {
  const P = c.progress, F = () => P.s.flags, first = goto ? NAMED_MAP.get(goto) : undefined; let at: At = first ? (boss(first) ? 'again' : first.region) : 'cover', sel = first?.id ?? '', jump = !!first;
  const list = (a: At) => (a === 'again' ? AGAIN : a === 'cover' ? [] : namedIn(a)), go = (a: At, id = '') => { at = a; sel = id; redraw(); };
  /** 船此刻的处境。depth、still 是下了竿才有的事，这里不判 */
  const ctx = (n: NamedFish): CallCtx => {
    const s = P.s, w = worldNow(), e = w.env, here = s.region === n.region, z = here && w.boat ? zoneAt(REGIONS[n.region], w.boat.x, w.boat.z, e) : null;
    return { region: s.region, zone: z?.id ?? null, hour: e?.clock ?? e?.time ?? s.time, slot: e?.slot ?? 'day', weather: e?.weather ?? 'clear', bait: P.loadout().bait?.id ?? null, depth: 0, still: 0, holds: (sp) => s.hold.filter((f) => f.sp === sp).length, freed: (sp) => s.freedDay?.day === s.day && s.freedDay.sp.includes(sp) };
  };
  const judged = (n: NamedFish, p: CallPart) => (p.k === 'bait' || p.k === 'prey' || p.k === 'freed' ? true : p.k === 'depth' || p.k === 'still' ? false : P.s.region === n.region && !!worldNow().env);
  function needs(n: NamedFish): Kid {
    const ps = parts(n, ctx(n)), lack = ps.filter((p) => judged(n, p) && !p.ok), here = P.s.region === n.region;
    return [h('span.lab', null, !here ? `它在${regionName(n.region)}，不在这片海` : lack.length ? `还差${cn(lack.length)}样` : '人和都齐了，去下竿吧'), h('ul.nb-need', null, ps.map((p) => { const j = judged(n, p); return h('li', { class: j ? (p.ok ? 'ok' : 'no') : '' }, h('i', { 'aria-hidden': true }, j && icon(p.ok ? 'check' : 'close')), h('span', null, p.text), j && !p.ok && h('small', null, '还缺')); }))];
  }
  const chart = (n: NamedFish) => btn('去海图看看', () => c.ui.open('chart', { region: n.region }), { id: 'nb-chart', icon: 'compass', kind: 'quiet' });
  function page(n: NamedFish): Kid {
    const sp = SPECIES_MAP.get(n.id); if (!sp) return null; const f = F(), lock = boss(n) && !againOpen(f, n.region) && !met(f, n.id), kin = namedIn(n.region);
    if (!met(f, n.id)) return [h('div.nb-p.un', null, h('div.nb-sh', null, pic(c, sp, 340, 170, { known: false })), h('div.nc-ins', null, h('b.brush', { class: n.name.length > 4 ? 'long' : '' }, n.name))),
      h('div.nb-d', null, lock ? [h('p.note', null, '三条都见过，它才来。'), h('div.nb-kin', null, kin.map((k) => h('button', { class: met(f, k.id) ? 'on' : '', 'data-f': 'kin-' + k.id, onclick: () => go(k.region, k.id) }, icon(met(f, k.id) ? 'check' : 'fish'), h('span', null, k.name))))] : [h('p.note.sea', null, n.clue), needs(n)],
      h('div.btns', null, chart(n)))];
    const r = P.s.named?.[n.id], want = wanted(f) === n.id, idx = ALL_NAMED.indexOf(n) + 1, seen = f[n.id] ?? 1;
    return [h('div.nb-p', null, rubbing(c.ui, sp, 620, 330), h('div.nc-ins', null, h('b.brush', { class: n.name.length > 4 ? 'long' : '' }, n.name), sealOf(n.seal ?? n.name, 'on'))), h('div.nb-d', null, h('p.nb-page', null, n.page),
      h('div.nb-kv', null, leader('谁起的名', npcName(n.by)), leader('体长', lenText(n.len)), r && leader('最快一回', secText(r.sec)), leader('见过', `${cn(seen)}回`), r && leader('头一回', `第 ${r.day} 天`), leader('住处', `${regionName(n.region)}·${REGIONS[n.region].zones.find((z) => z.id === n.spot)?.name ?? ''}`)),
      h('div.btns', null, btn(want ? '不等了' : '再会', () => { if (c.run({ c: 'flag', id: 'named_again', v: want ? 0 : idx })) { c.toast(want ? '那就下回' : '捎过话了。照旧备齐，它就来', want ? 'info' : 'good'); redraw(); } }, { id: 'nb-again', kind: want ? 'line' : 'main', first: true, note: want ? '话已经捎到了' : undefined }), chart(n)), want && needs(n))];
  }
  function cover(): Kid {
    const f = F(), cell = (n: NamedFish) => { const on = met(f, n.id); return h('button.nb-c', { class: on ? 'on' : '', 'data-f': 'c-' + n.id, 'aria-label': on ? n.name : '还没见过', onclick: () => go(boss(n) ? 'again' : n.region, n.id) }, on ? sealOf(n.seal ?? n.name) : h('i')); }, last = LAST_PAGE[f.book_last ?? 0];
    return h('div.nb-cover', null, h('div.nb-t', null, h('h3.brush', null, /*brush*/ '海里有的东西'), h('p', null, '有名字的，另算。')), h('div.nb-n', null, h('div', null, h('b.n', null, `${metCount(f)}`), h('span', null, ` / ${NAMED.length}　有名字的`)), h('div', null, h('b.n', null, `${AGAIN.filter((n) => met(f, n.id)).length}`), h('span', null, ` / ${AGAIN.length}　后来的它们`))),
      h('div.nb-g', null, REGION_ORDER.map((r) => h('div', null, namedIn(r).map(cell), h('small', null, regionName(r))))), AGAIN.length > 0 && h('div.nb-g.b', null, AGAIN.map((n) => h('div', null, cell(n)))), h('div.nb-last', { class: last ? 'on' : '' }, h('small', null, '最后一页'), h('p', null, last || '还空着。')));
  }
  return {
    view(): HTMLElement {
      const f = F(), l = list(at); if (at !== 'cover' && !l.some((n) => n.id === sel)) sel = (l.find((n) => !met(f, n.id)) ?? l[0])?.id ?? '';
      const row = (a: At, name: string, right: Kid) => h('button.nb-r', { class: at === a ? 'on' : '', 'data-f': 'nb-' + a, 'data-first': at === a && !jump, onclick: () => go(a) }, h('span', null, name), h('em', null, right)), cur = NAMED_MAP.get(sel); jump = false;
      return h('div.cols.nb', null, h('div.scroll.nb-l', null, row('cover', '扉页', null), REGION_ORDER.map((r) => row(r, regionName(r), namedIn(r).map((n) => h('i', { class: met(f, n.id) ? 'on' : '' })))), row('again', '后来的它们', h('small.n', null, `${AGAIN.filter((n) => met(f, n.id)).length}/${AGAIN.length}`))),
        h('div.scroll.nb-b', { 'data-at': at + sel }, at === 'cover' ? cover() : !l.length ? h('p.dim', null, '这一页还没写。') : [h('div.nb-s', null, l.map((n) => h('button', { class: `${n.id === sel ? 'on' : ''} ${met(f, n.id) ? 'met' : ''}`, 'data-f': n.id, onclick: () => go(at, n.id) }, n.name))), cur && h('div.nb-pg', null, page(cur))]));
    },
  };
}
