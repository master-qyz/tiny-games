// Legends：后台那面墙，每条有名字的鱼一张通行证，挂在自己那一站的横杆上。没见过的只有剪影；点一张，它荡到面前，右边写怎么请它来，或者 Dr. Quill 的那一页。
// 长在 Fish-dex 面板里（dex.ts 用）。门没开（named_open）时 dex.ts 不给这一页。
import type { RegionId } from '../../core/types';
import { REGION_ORDER } from '../../core/types';
import type { NamedFish } from '../../data/named/types';
import type { PanelCtx } from '../api';
import { AGAIN, NAMED, NAMED_MAP, namedIn } from '../../data/named';
import { LAST_PAGE } from '../../data/quests/side11';
import { REGIONS } from '../../data/regions';
import { ALL_NAMED, NAMED_OPEN, againOpen, met, metCount, parts, wanted, type CallCtx, type CallPart } from '../../sim/named/call';
import { zoneAt } from '../../world/chart';
import { P as plural, T, t } from '../../i18n';
import { h, lenText } from '../dom';
import { btn, rich, rule } from '../dom-kit';
import { icon } from '../icons';
import { secText } from '../named-card';
import { pass } from '../pass';
import { seaCol } from '../theme';
import { type Kid, npcName, panelWorld as worldNow, real, regionName } from './shared';
import './named.css';

export const BOOK_TAB = { id: 'named', name: t('Legends|~collection') };
export const bookOpen = (c: PanelCtx) => !!c.progress.s.flags[NAMED_OPEN];
const deluxe = (n: NamedFish) => n.id.startsWith('yx_');

/** 通行证的鱼像要走渲染器，三十五张不能一口气画：滚进视野才挂上去 */
const jobs = new WeakMap<Element, () => void>(); let io: IntersectionObserver | null = null;
const lazy = (e: HTMLElement, f: () => void) => { io ??= new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { io!.unobserve(x.target); jobs.get(x.target)?.(); } }, { rootMargin: '240px' }); jobs.set(e, f); io.observe(e); return e; };

/** redraw 由图鉴给：整页重画并找回焦点。goto 给 'named:<id>' 里的 id，直达那一张 */
export function namedBook(c: PanelCtx, redraw: () => void, goto?: string) {
  const P = c.progress, F = () => P.s.flags; let sel = goto && NAMED_MAP.has(goto) ? goto : '', last = '';
  const go = (id: string) => { last = id || sel; sel = id; c.string.pluck(0.5, 1); redraw(); };
  /** 船此刻的处境。depth、still 是下了竿才有的事，这里不判 */
  const ctx = (n: NamedFish): CallCtx => {
    const s = P.s, w = worldNow(), e = w.env, here = s.region === n.region, z = here && w.boat ? zoneAt(REGIONS[n.region], w.boat.x, w.boat.z, e) : null;
    return { region: s.region, zone: z?.id ?? null, hour: e?.clock ?? e?.time ?? s.time, slot: e?.slot ?? 'day', weather: e?.weather ?? 'clear', bait: P.loadout().bait?.id ?? null, depth: 0, still: 0, holds: (sp) => s.hold.filter((f) => f.sp === sp).length, freed: (sp) => s.freedDay?.day === s.day && s.freedDay.sp.includes(sp) };
  };
  const judged = (n: NamedFish, p: CallPart) => (p.k === 'bait' || p.k === 'prey' || p.k === 'freed' ? true : p.k === 'depth' || p.k === 'still' ? false : P.s.region === n.region && !!worldNow().env);
  function needs(n: NamedFish): Kid {
    const ps = parts(n, ctx(n)), lack = ps.filter((p) => judged(n, p) && !p.ok).length, here = P.s.region === n.region;
    return [h('h4.lb', null, !here ? T`It plays ${regionName(n.region)}. You are somewhere else.` : lack ? plural(lack, '{0} thing still missing', '{0} things still missing') : t('That is everything. Go and cast.')), h('ul.nb-need', null, ps.map((p) => { const j = judged(n, p); return h('li', { class: j ? (p.ok ? 'ok' : 'no') : '' }, h('i', null, j && p.ok && icon('check')), h('span', null, p.text)); }))];
  }
  const stampOf = (n: NamedFish) => { const k = F()[n.id] ?? 0; return k > 1 ? T`MET ×${k}` : undefined; };
  const tag = (n: NamedFish) => { const f = F(), on = met(f, n.id), e = h('button.nb-t', { class: on ? 'on' : '', 'data-f': 'c-' + n.id, 'data-first': n.id === last, 'aria-label': on ? n.name : t('Not met yet'), onclick: () => go(n.id) }); return lazy(e, () => e.append(pass(c.ui, n, { known: on, stamp: stampOf(n) }), ...real(wanted(f) === n.id && h('i.nb-w', { title: t('Invited back') }, icon('bell'))))); };
  function wall(): HTMLElement {
    const f = F(), n = metCount(f), tail = LAST_PAGE[f.book_last ?? 0], rail = (name: string, l: readonly NamedFish[], col: string, cnt: string) => h('section.nb-r', { style: { '--nc': col } }, h('div.nb-rh', null, h('h4.tt', null, name), h('span.n', null, cnt)), rule(l.length), h('div.nb-rk', null, l.map(tag)));
    return h('div.nb.scroll', null, h('div.nb-hd', null, h('h3.tt', null, T`${n} of ${NAMED.length} met`), h('p', null, t('Fish with names. Each one shows up only if you do what it says.'))),
      h('div.nb-g', null, REGION_ORDER.map((r) => { const l = namedIn(r); return l.length > 0 && rail(regionName(r), l, seaCol(r), `${l.filter((x) => met(f, x.id)).length}/${l.length}`); })), AGAIN.length > 0 && h('div.nb-g.lux', null, rail(t('Deluxe|~legends'), AGAIN, 'var(--sun)', `${AGAIN.filter((x) => met(f, x.id)).length}/${AGAIN.length}`)), h('div.nb-last', null, h('span.lb', null, t('The last page')), h('p', null, tail || t('Still blank.'))));
  }
  const kv = (a: string, b: Kid) => h('div', null, h('small', null, a), h('b.tt.n', null, b));
  function open(n: NamedFish): HTMLElement {
    const f = F(), on = met(f, n.id), lock = deluxe(n) && !againOpen(f, n.region) && !on, want = wanted(f) === n.id, r = P.s.named?.[n.id], z = REGIONS[n.region].zones.find((q) => q.id === n.spot)?.name;
    return h('div.nb.one', { style: { '--nc': seaCol(n.region) } }, h('div.nb-big', null, pass(c.ui, n, { known: on, stamp: stampOf(n) })), h('div.nb-x.scroll', null, h('h3.tt', null, on ? n.name : t('Somebody new')), h('p.nb-ep', null, on ? n.epithet : T`Dr. Quill's notes, ${regionName(n.region)}`),
      on ? [h('blockquote', null, h('p', null, n.page), h('footer', null, n.by === 'quill' ? t('Notes by Dr. Quill') : T`Notes by Dr. Quill. Named by ${npcName(n.by)}.`)), h('div.nb-kv', null, kv(t('Length'), lenText(n.len)), r && kv(t('Fastest'), secText(r.sec)), r && kv(t('First met'), T`Day ${r.day}`), z && kv(t('Hangs out at'), z)), want && needs(n)]
        : lock ? [h('p.nb-cl', null, t('It comes back once you have met all three of these.')), h('div.nb-kin', null, namedIn(n.region).map((k) => { const ok = met(f, k.id); return h('button', { class: ok ? 'on' : '', 'data-f': 'kin-' + k.id, onclick: () => go(k.id) }, h('i', null, ok && icon('check')), ok ? k.name : t('Not met yet')); }))]
        : [h('p.nb-cl', null, rich(n.clue)), needs(n)]));
  }
  return {
    view: (): HTMLElement => { const n = NAMED_MAP.get(sel); return n ? open(n) : wall(); },
    foot(): HTMLElement[] {
      const n = NAMED_MAP.get(sel); if (!n) return []; const f = F(), want = wanted(f) === n.id, again = () => { if (c.run({ c: 'flag', id: 'named_again', v: want ? 0 : ALL_NAMED.indexOf(n) + 1 })) { c.toast(want ? t('Some other time, then.') : t('Word is out. Set everything up again and it will come.'), want ? 'info' : 'good'); redraw(); } };
      return [btn(t('Back to the wall'), () => go(''), { id: 'nb-back', kind: 'quiet' }), btn(t('Show on Chart'), () => c.ui.open('chart', { region: n.region }), { id: 'nb-chart', icon: 'map' }), ...real(met(f, n.id) && btn(want ? t('Call it off') : t('Invite it back'), again, { id: 'nb-again', kind: want ? 'line' : 'main', first: true, icon: 'bell' }))];
    },
    /** 看着一张时，返回键先回到墙上 */
    back: () => { if (!sel) return false; go(''); return true; },
  };
}
