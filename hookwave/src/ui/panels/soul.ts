// Samples：一台 4×4 打击垫采样机。每块垫是一种鱼留下的一段声音，拍一下就响；右边屏幕写它给你什么，屏幕下面六格是装在竿上的。
import type { SchoolId, Species } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import { SLOT_LV } from '../../sim/build/api';
import { SOULS } from '../../data/souls';
import { SPECIES, SPECIES_MAP } from '../../data/species';
import { KIND_NAME } from '../../world/ecology';
import { SLOT_NAME, WEATHER_NAME } from '../../world/env';
import { P as plural, T, t } from '../../i18n';
import { depthText, h, replay, svg } from '../dom';
import { btn, chip, iconBtn, rich, row, rows } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { type Kid, change, diff, diffList, pic, pop, popKey, presetOf, real, redraw, regionName, roman, schoolInk, schoolName, tierText, trial, refocus } from './shared';
import './soul.css';

const nameOf = (sp: string) => SPECIES_MAP.get(sp)?.name ?? sp;
/** 去哪儿找它：一条线索一枚签，不拼句子。见过才说得细 */
export function clue(c: PanelCtx, sp: string): HTMLElement {
  const s = SPECIES_MAP.get(sp)!, seen = (c.progress.s.dex[sp]?.seen ?? 0) > 0 || c.progress.fx('seeHint') > 0, r = s.regions.filter((x) => c.progress.s.unlocked.includes(x)), box = (...k: (string | false | undefined)[]) => h('div.smp-cl', null, k.map((x) => x && chip(x)));
  if (!r.length) return box(t('Lives in a sea you have not reached')); if (s.chainOnly) return box(...r.map(regionName), t('Only bites a live fish. Use Go Live.')); if (!seen) return box(regionName(r[0]!), KIND_NAME[s.zones[0]!]);
  return box(...r.map(regionName), ...s.zones.map((z) => KIND_NAME[z]), `${s.depth[0]}–${depthText(s.depth[1])}`, ...(s.times ?? []).map((x) => SLOT_NAME[x]), ...(s.weathers ?? []).map((w) => WEATHER_NAME[w]));
}
/** 一段旋律画成音块：一格一音，高低看音，长短看拍 */
function roll(s: Species) {
  const m = s.motif, sum = m.beats.reduce((a, b) => a + b, 0); let x = 0; return svg(`<svg viewBox="0 0 200 50" preserveAspectRatio="none" class="smp-ro" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<path d="M0 ${5 + i * 10}H200" class="g"/>`).join('')}${m.notes.map((n, i) => { const w = ((m.beats[i] ?? 0.5) / sum) * 200, e = `<rect x="${(x + 1).toFixed(1)}" y="${41 - Math.min(4, n) * 10}" width="${Math.max(2, w - 2).toFixed(1)}" height="8" rx="1.500"/>`; x += w; return e; }).join('')}<path class="ph" d="M0 0V50"/></svg>`);
}

registerPanel('soul', (c) => {
  const P = c.progress, sig = (id: string) => SOULS[id]?.sig?.for as SchoolId | 'any' | undefined, col = (id: string) => { const f = sig(id); return f && f !== 'any' ? schoolInk(f) : 'var(--live)'; }; let who: SchoolId | 'any' | 'all' = 'all', page = 0, slot = -1, sel = '';
  c.title(t('Samples'), t('Passive powers from fish')); const souls = () => presetOf(P.s).souls, rank = (id: string) => P.soulRank(id);
  if (typeof c.arg === 'string' && SOULS[c.arg]) sel = c.arg; else if (typeof c.arg === 'number') { slot = c.arg; sel = souls()[slot] ?? ''; }
  const list = () => SPECIES.filter((s) => SOULS[s.id] && (who === 'all' || (sig(s.id) ?? 'any') === who)).map((s) => ({ s, r: rank(s.id), at: souls().indexOf(s.id), seen: !!P.s.dex[s.id]?.seen })).sort((a, b) => Number(b.r > 0) - Number(a.r > 0) || (a.r ? b.r - a.r || b.s.tier - a.s.tier : Number(b.seen) - Number(a.seen) || a.s.tier - b.s.tier));
  const put = (i: number, id: string | null) => { if (c.run({ c: 'slot', kind: 'soul', i, id })) { slot = -1; if (id) hit(id); c.string.pluck((i + 0.5) / 6, 1.2); draw(); } };
  const wear = (id: string) => { const open = SLOT_LV.souls.filter((n) => P.s.lv >= n).length, free = slot >= 0 ? slot : souls().findIndex((x, i) => i < open && !x); if (free >= 0) { put(free, id); return; } pop(c, t('Swap out which one?'), (shut) => rows(souls().slice(0, open).map((x, i) => row({ id: 'rs' + i, col: col(x!), lead: pic(c, x!, 72, 40), name: SOULS[x!]!.name, note: SOULS[x!]!.desc(rank(x!) || 1), pick: () => { shut(); put(i, id); } })))); };
  /** 拍一下：垫子亮、屏幕上的播放头扫过去、鱼唱它自己的那段 */
  const hit = (id: string) => { const s = SPECIES_MAP.get(id)!; c.audio.motif(s.motif, rank(id) ? { gain: 0.9 } : { gain: 0.6, muffle: 0.85 }); requestAnimationFrame(() => { const e = c.body.querySelector<HTMLElement>(`[data-f="${CSS.escape(id)}"]`); if (e) replay(e, 'hit'); const ph = c.body.querySelector<SVGElement>('.smp-ro .ph'), sec = (s.motif.beats.reduce((a, b) => a + b, 0) * 60) / (s.motif.bpm ?? 100); ph?.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(200px)', opacity: 1 }], { duration: sec * 1000 }); }); };
  const seek = (id: string) => { const i = list().findIndex((x) => x.s.id === id); if (i >= 0) page = Math.floor(i / 16); };
  const flt = (w: typeof who) => { who = w; page = 0; sel = ''; draw(); };
  const draw = () => {
    const L = list(), pages = Math.max(1, Math.ceil(L.length / 16)); page = (page + pages) % pages; if (!L.some((x) => x.s.id === sel)) sel = L[page * 16]?.s.id ?? ''; const got = L.filter((x) => x.r).length, view = L.slice(page * 16, page * 16 + 16);
    const bank = (k: typeof who, name: string) => h('button', { class: who === k ? 'on' : '', 'data-f': 'w-' + k, title: name, 'aria-label': name, style: { '--sc': k === 'all' || k === 'any' ? 'var(--foam)' : schoolInk(k) }, onclick: () => flt(k) }, k === 'all' ? h('b', null, t('All|~filter')) : icon(k === 'any' ? 'star' : k));
    redraw(c, h('div.smp', null, h('div.smp-bk', null, bank('all', t('All|~filter')), SCHOOLS.map((s) => bank(s, schoolName(s))), bank('any', t('Any Style'))),
      h('div.smp-pd', null, Array.from({ length: 16 }, (_, i) => { const x = view[i]; if (!x) return h('i.smp-p.none'); const { s, r, at, seen } = x; return h('button.smp-p', { class: `${sel === s.id ? 'on' : ''} ${r ? 'got' : ''}`, 'data-f': s.id, 'data-first': sel === s.id, 'aria-label': r || seen ? SOULS[s.id]!.name : t('Unknown Sample'), style: { '--sc': col(s.id) }, onclick: () => { sel = s.id; draw(); hit(s.id); } }, pic(c, s, 110, 62, { known: seen || r > 0 }), h('b', null, r || seen ? SOULS[s.id]!.name : '? ? ?'), r > 0 && h('span', null, [1, 2, 3].map((k) => h('i', { class: k <= r ? 'on' : '' }))), at >= 0 && h('em', null, String(at + 1))); })),
      h('div.smp-r', null, h('div.smp-lc', null, sel ? screen(sel) : h('p.mute', null, t('Nothing on this bank yet.'))),
        h('div.smp-pg', null, iconBtn('prev', t('Previous bank'), () => { page--; sel = ''; draw(); }), h('span', null, h('b.tt', null, T`Bank ${page + 1}/${pages}`), h('small', null, T`${got} of ${L.length} recorded`)), iconBtn('next', t('Next bank'), () => { page++; sel = ''; draw(); }), h('button.smp-fl', { 'data-f': 'flt', onclick: () => pop(c, t('Show which Style?'), (shut) => rows((['all', ...SCHOOLS, 'any'] as const).map((k) => row({ id: 'fw-' + k, on: k === who, lead: k === 'all' ? undefined : icon(k === 'any' ? 'star' : k), name: k === 'all' ? t('All|~filter') : k === 'any' ? t('Any Style') : schoolName(k), pick: () => { shut(); flt(k); } })))) }, icon('filter'))),
        h('div.smp-sl', null, SLOT_LV.souls.map((need, i) => { const open = P.s.lv >= need, id = open ? souls()[i] : null; return h('button', { class: `${open ? '' : 'shut'} ${slot === i ? 'aim' : ''} ${id && id === sel ? 'cur' : ''}`, 'data-f': 'sl' + i, style: id ? { '--sc': col(id) } : undefined, 'aria-label': id ? SOULS[id]!.name : T`Sample Slot ${i + 1}`, onclick: () => { if (!open) { c.toast(T`Opens at level ${need}`, 'bad'); return; } if (id && sel !== id) { sel = id; slot = -1; who = 'all'; seek(id); draw(); hit(id); } else { slot = slot === i ? -1 : i; draw(); } } }, h('i', null, open ? id ? pic(c, id, 80, 42) : icon('plus') : icon('lock')), h('small.n', null, open ? String(i + 1) : T`Lv ${need}`)); })))));
    const at = souls().indexOf(sel), r = sel ? rank(sel) : 0; c.foot.replaceChildren(...real(!!sel && btn(t('Fish-dex'), () => c.ui.open('dex', sel), { id: 'dex', kind: 'quiet', icon: 'book', aria: t('Fish-dex'), off: P.s.dex[sel]?.seen ? null : t('You have not met this fish yet') }), sel && r > 0 ? at >= 0 ? btn(t('Take off'), () => put(at, null), { id: 'take' }) : btn(slot >= 0 ? T`Put in slot ${slot + 1}` : t('Put on the rod'), () => wear(sel), { kind: 'main', id: 'wear' }) : null)); refocus(c);
  };
  function screen(id: string): Kid {
    const d = SOULS[id]!, s = SPECIES_MAP.get(id)!, r = rank(id), seen = !!P.s.dex[id]?.seen, m = P.mastery(id), at = souls().indexOf(id), f = sig(id);
    const base = at >= 0 ? trial(c, (x) => { presetOf(x).souls[at] = null; }) : P.loadout(), to = at >= 0 ? P.loadout() : r ? trial(c, (x) => { const p = presetOf(x), i = slot >= 0 ? slot : p.souls.findIndex((q) => !q); if (i >= 0) p.souls[i] = id; }) : base, D = r ? diff(base, to) : [];
    return [h('div.smp-h', { style: { '--sc': col(id) } }, pic(c, s, 240, 116, { known: seen || r > 0 }), roll(s)), h('h3.tt.bal', null, r || seen ? d.name : t('Unknown Sample')), h('p.smp-m', null, h('b', null, seen ? s.name : t('Never met')), h('span', null, tierText(s.tier)), h('span.sh-st', { style: { '--sc': col(id) } }, f && f !== 'any' ? [icon(f), schoolName(f)] : t('Any Style'))),
      h('div.scroll.smp-tx', null, r || seen ? h('p', null, rich(d.desc(r || 1))) : h('p', null, t('Meet it once to find out what it does.')), r > 0 && r < 3 && h('p.mute', null, h('b', null, T`Rank ${roman(r + 1)}`, ' '), change(d.desc(r), d.desc(r + 1))),
        !r ? [h('p.smp-g', null, s.tier >= 9 ? t('Beat it once and the Sample is yours.') : plural(Math.max(1, (m.next || 1) - m.n), 'Land {0} more to record it.', 'Land {0} more to record it.')), clue(c, id)] : r < 3 && m.next > m.n && h('p.mute', null, plural(m.next - m.n, '{0} more catch to the next rank. Golden and XXL count extra.', '{0} more catches to the next rank. Golden and XXL count extra.')), D.length > 0 && at < 0 && diffList(D, undefined, 2))];
  }
  if (sel) seek(sel); draw(); return { size: 'free', veil: 0, refresh: draw, key: (k) => popKey(c, k) };
});
