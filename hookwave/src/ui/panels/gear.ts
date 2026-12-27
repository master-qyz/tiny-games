// Workshop：一根竿横贯整屏，镜头推到要换的那一件；底下一排挂着能换的，点哪件哪件当场装到竿上。
// Tuning：一台音箱的面板，淬炼就是把旋钮拧到更大。
import type { GearSlot } from '../../core/types';
import type { GearDef } from '../../sim/build/api';
import { effTier, registry, traitLv } from '../../sim/build';
import type { Progress } from '../../sim/progress/api';
import { P as plural, T, t } from '../../i18n';
import { h, svg } from '../dom';
import { btn, chip, fresh, live, price, rarity, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { type Rig, SPOT, partSvg, rigSvg } from './gear-art';
import { type Kid, GEAR_NAME, RARITY, diff, diffLine, diffList, presetOf, real, redraw, tierText, trial, refocus } from './shared';
import './gear.css';

export const SLOTS: GearSlot[] = ['rod', 'reel', 'line', 'hook'];
const TABS = { rod: t('Rods'), reel: t('Reels'), line: t('Lines|~gear'), hook: t('Hooks') } as const;
export const tierOf = (P: Progress, d: GearDef) => { const g = P.s.gear[d.id]; return g?.forge ? Math.max(d.tier, g.forge) : effTier(d); };
export const plusOf = (P: Progress, id: string) => P.s.gear[id]?.plus ?? 0;
export const gearName = (P: Progress, d: GearDef): Kid => [d.name, plusOf(P, d.id) > 0 && h('b.gr-plus.n', null, `+${plusOf(P, d.id)}`)];
const rigOf = (P: Progress): Rig => { const g = presetOf(P.s).gear; return { rod: registry.gear.get(g.rod), reel: registry.gear.get(g.reel), line: registry.gear.get(g.line), hook: registry.gear.get(g.hook) }; };
const ownIn = (P: Progress, s: GearSlot) => [...registry.gear.values()].filter((d) => d.slot === s && P.s.gear[d.id]);
/** 四件里每件挑最高阶的；同阶看稀有度，再看淬炼。已经最好就返回空 */
export function bestGear(P: Progress): { slot: GearSlot; id: string }[] {
  const score = (d: GearDef) => tierOf(P, d) * 100 + d.rarity * 10 + plusOf(P, d.id), eq = presetOf(P.s).gear;
  return SLOTS.flatMap((slot) => { const l = ownIn(P, slot).sort((a, b) => score(b) - score(a)), now = registry.gear.get(eq[slot]); return l[0] && (!now || score(l[0]) > score(now)) ? [{ slot, id: l[0].id }] : []; });
}
export function bestBtn(c: PanelCtx, done: () => void) {
  const l = bestGear(c.progress); return btn(t('Equip best'), () => { let n = 0; for (const x of l) if (c.run({ c: 'equip', ...x })) n++; if (n) { c.string.pluck(0.3, 1.2); c.toast(plural(n, '{0} part swapped', '{0} parts swapped'), 'good'); done(); } }, { id: 'best', icon: 'star', off: l.length ? null : t('You already have your best gear on') });
}
/** 推到每一件时放多大：钩子小，镜头就凑近些 */
const ZOOM: Record<GearSlot, number> = { rod: 1.4, reel: 2, line: 1.7, hook: 2.3 };
/** 横贯整屏的竿。to(rig, slot) 换件、推镜头；slot 为 null 时看整根 */
export function rigStage() {
  const el = h('div.gr-rig'); let key = '';
  return { el, to(g: Rig, slot: GearSlot | null, k = slot ? ZOOM[slot] : 1) {
    const now = [g.rod, g.reel, g.line, g.hook].map((d) => d?.id).join(); if (now !== key) { key = now; el.replaceChildren(rigSvg(g)); }
    const [x, y] = slot ? SPOT[slot] : [0.5, 0.45], s = k; el.style.setProperty('--gx', `${(-x * s * 100).toFixed(2)}%`); el.style.setProperty('--gy', `${(-y * s * 100).toFixed(2)}%`); el.style.setProperty('--gs', String(s)); el.dataset.at = slot ?? 'all';
  } };
}
/** 挂着的一排零件，可横向滚 */
function rail(P: Progress, groups: [label: string, list: GearDef[]][], sel: string, on: (id: string) => void, foot: (d: GearDef) => Kid) {
  const eq = presetOf(P.s).gear; return h('div.gr-rail.scroll', null, groups.map(([label, list]) => list.length > 0 && h('div.gr-grp', null, h('span.lb', null, label), h('div', null, list.map((d) => h('button', { class: `gr-it ${d.id === sel ? 'on' : ''}`, 'data-f': d.id, 'data-first': d.id === sel, onclick: () => on(d.id) }, partSvg(d), h('b.nm', null, gearName(P, d)), h('small', null, eq[d.slot] === d.id ? chip(t('On your rod'), { fill: true }) : foot(d))))))));
}
const shown = (e: HTMLElement) => requestAnimationFrame(() => { const o = e.querySelector<HTMLElement>('.gr-it.on'), r = e.querySelector<HTMLElement>('.gr-rail'); if (o && r) r.scrollLeft = Math.max(0, o.offsetLeft - r.clientWidth / 2 + o.offsetWidth / 2); });

registerPanel('gear', (c) => {
  const P = c.progress, fog = (c.arg as { at?: string } | undefined)?.at === 'mirage'; let slot: GearSlot = 'rod', sel = '', made = '', said = '';
  c.title(fog ? t("Mirage's Suitcase") : t('Workshop'), fog ? t('Gone when the fog lifts') : t('Rods, reels, lines and hooks'));
  const stage = rigStage(), text = h('div.gr-t'), bench = h('div.gr-b'), str = live({ pin: false, amp: 0.2, rest: true }); c.body.append(h('div.gr', null, h('div.gr-w', null, stage.el, text), bench));
  const eq = () => presetOf(P.s).gear, cost = (id: string) => P.shop().find((x) => x.id === id && x.kind === 'gear')?.cost, tier = (d: GearDef) => tierOf(P, d);
  const tryOn = (d: GearDef) => diff(P.loadout(), trial(c, (s) => { if (!P.s.gear[d.id]) s.gear[d.id] = { plus: 0 }; presetOf(s).gear[slot] = d.id; }));
  function lists(): [string, GearDef[]][] {
    const all = [...registry.gear.values()].filter((d) => d.slot === slot), stock = new Set(P.shop().filter((x) => x.kind === 'gear').map((x) => x.id)), own = all.filter((d) => P.s.gear[d.id]), top = Math.max(...own.map(tier), 1), by = (a: GearDef, b: GearDef) => tier(b) - tier(a) || b.rarity - a.rarity;
    const buy: [string, GearDef[]] = [fog ? t('In the suitcase') : t('For sale'), all.filter((d) => stock.has(d.id) && !P.s.gear[d.id]).sort(by)], mine: [string, GearDef[]] = [t('Yours|~gear'), own.sort((a, b) => (b.id === eq()[slot] ? 1 : 0) - (a.id === eq()[slot] ? 1 : 0) || by(a, b))];
    return fog ? [buy, mine] : [mine, buy, [t('Juno can make'), all.filter((d) => d.craft && !P.s.gear[d.id] && d.tier <= top + 2).sort((a, b) => a.tier - b.tier)]];
  }
  const way = (d: GearDef): Kid => { if (P.s.gear[d.id]) { const now = registry.gear.get(eq()[slot]), k = now ? tier(d) - tier(now) : 0; return h('span.gr-tn', { class: k > 0 ? 'delta-up' : k < 0 ? 'delta-dn' : 'mute' }, k ? icon(k > 0 ? 'up' : 'down') : null, tierText(tier(d))); } const k = cost(d.id); if (k) return price(k, P.s); return P.can({ c: 'craft', id: d.id }) ? h('span.mute', null, t('Needs materials')) : fresh(t('Ready to make')); };
  const draw = () => {
    const L = lists(), all = L.flatMap((x) => x[1]); if (!all.some((d) => d.id === sel)) sel = fog ? all[0]?.id ?? '' : eq()[slot]; const d = registry.gear.get(sel); if (!d) return;
    stage.to({ ...rigOf(P), [slot]: d }, slot); info(d); const r = rail(P, L, sel, (id) => { sel = id; said = ''; stage.el.classList.add('hit'); setTimeout(() => stage.el.classList.remove('hit'), 200); c.string.pluck(SPOT[slot][0], 0.8); draw(); }, way), old = bench.querySelector('.gr-rail')?.scrollLeft; bench.replaceChildren(r); if (old === undefined) shown(bench); else r.scrollLeft = old; act(d); refocus(c);
  };
  function info(d: GearDef) {
    const own = P.s.gear[d.id], on = eq()[slot] === d.id, D = on ? [] : tryOn(d);
    text.replaceChildren(h('div.gr-h', null, h('h3.tt', null, gearName(P, d)), h('p.gr-m', null, h('b', null, tierText(tier(d))), rarity(d.rarity), h('span', null, RARITY[d.rarity]), made === d.id && fresh())),
      h('div.gr-d', null, said ? h('p.gr-say', null, said) : h('p.mute', null, d.desc), d.trait && h('p.gr-tr', null, icon('star'), h('span', null, h('b', null, d.trait.name), ' ', rich(d.trait.desc(traitLv(d, tier(d)) || 1)))), !on && diffList(D), !own && d.from && h('p.mute', null, d.from),
        own && !fog && !c.ui.root.matches('.bp-phone, .bp-small') && btn(plusOf(P, d.id) ? T`Tuned to +${plusOf(P, d.id)}` : t('Tune it up'), () => c.ui.open('forge', d.id), { kind: 'quiet', id: 'to-forge', icon: 'gear' })));
  }
  function act(d: GearDef) {
    const own = P.s.gear[d.id], on = eq()[slot] === d.id, buy = !own ? cost(d.id) : undefined, make = !own && !buy && d.craft ? P.price('craft:' + d.id) : null;
    const got = (m: string) => { made = d.id; said = m; c.string.pluck(0.7, 1.4); draw(); };
    const main = own ? (on ? null : btn(t('Equip|~gear'), () => { if (c.run({ c: 'equip', slot, id: d.id })) { said = ''; c.string.pluck(SPOT[slot][0], 1.4); draw(); } }, { kind: 'main', id: 'wear' })) : buy ? btn(t('Buy'), () => { if (c.run({ c: 'buy', id: d.id })) got(t('Yours. Now put it on the rod.')); }, { kind: 'main', id: 'buy', off: P.can({ c: 'buy', id: d.id }) }) : make ? btn(t('Make it'), () => { if (c.run({ c: 'craft', id: d.id })) got(t("Done. Juno scratched something tiny into the handle. She won't say what.")); }, { kind: 'main', id: 'craft', off: P.can({ c: 'craft', id: d.id }) }) : null;
    c.foot.replaceChildren(...real((buy || make) && h('div.gr-pr', null, price(buy ?? make, P.s)), /* 矮屏的说明栏放不下，调音搬到页脚 */ own && !fog && c.ui.root.matches('.bp-phone, .bp-small') && btn(t('Tune it up'), () => c.ui.open('forge', d.id), { kind: 'quiet', id: 'to-forge', icon: 'gear' }), fog ? null : bestBtn(c, () => { sel = eq()[slot]; draw(); }), main));
  }
  bench.append(str.el); c.tabs(SLOTS.map((s) => ({ id: s, name: TABS[s] })), (id) => { slot = id as GearSlot; sel = ''; said = ''; bench.replaceChildren(); draw(); }, SLOTS.includes(c.arg as GearSlot) ? (c.arg as string) : 'rod');
  return { size: 'free', veil: 0, refresh: draw };
});

// ───── Tuning：音箱面板 ─────
const ANG = (v: number) => -135 + v * 27;
/** 刻度盘 0~10：亮到 v，下一格 sun，过了 lim 的贴着胶带 */
function dial(v: number, lim: number) {
  const at = (i: number, r: number) => { const a = ((ANG(i) - 90) * Math.PI) / 180; return `${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}`; };
  return svg(`<svg viewBox="-14 -14 228 228" aria-hidden="true"><defs><radialGradient id="tun-k" cx=".38" cy=".28" r=".9"><stop offset="0" stop-color="var(--ink3)"/><stop offset="1" stop-color="var(--ink)"/></radialGradient></defs>${lim < 10 ? `<path class="tun-tape" d="M${at(lim + 0.5, 96)}A96 96 0 0 1 ${at(10.4, 96)}"/>` : ''}${Array.from({ length: 11 }, (_, i) => `<path class="tun-t ${i <= v ? 'on' : i === v + 1 ? 'nx' : ''}" d="M${at(i, 76)}L${at(i, 87)}"/><text class="${i > lim ? 'no' : ''}" x="${at(i, 101).split(' ')[0]}" y="${at(i, 101).split(' ')[1]}">${i}</text>`).join('')}<ellipse cx="102" cy="112" rx="66" ry="64" fill="var(--ink)" opacity=".28"/><g class="tun-kn" style="transform:rotate(${ANG(v)}deg)"><path d="${Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 6.2832, b = ((i + 0.5) / 24) * 6.2832; return `${i ? 'L' : 'M'}${(100 + Math.cos(a) * 66).toFixed(1)} ${(100 + Math.sin(a) * 66).toFixed(1)}L${(100 + Math.cos(b) * 62).toFixed(1)} ${(100 + Math.sin(b) * 62).toFixed(1)}`; }).join('')}Z" fill="var(--ink)"/><circle cx="100" cy="100" r="54" fill="url(#tun-k)"/><path d="M100 ${100 - 60}V${100 - 24}" stroke="var(--sun)" stroke-width="7" stroke-linecap="round"/></g></svg>`, 'tun-dial');
}
registerPanel('forge', (c) => {
  const P = c.progress; let slot: GearSlot = 'rod', sel = '', said = ''; const eq = () => presetOf(P.s).gear, a0 = c.arg as string, d0 = registry.gear.get(a0); if (d0) { slot = d0.slot; sel = d0.id; }
  c.title(t('Tuning'), t('Turn your gear up, one notch at a time'));
  const stat = (d: GearDef, f?: (g: { plus: number; forge?: number }) => void) => trial(c, (s) => { presetOf(s).gear[slot] = d.id; f?.(s.gear[d.id]!); });
  const draw = () => {
    const own = ownIn(P, slot).sort((a, b) => (b.id === eq()[slot] ? 1 : 0) - (a.id === eq()[slot] ? 1 : 0) || tierOf(P, b) - tierOf(P, a)); if (!own.some((d) => d.id === sel)) sel = eq()[slot] ?? own[0]!.id;
    const d = registry.gear.get(sel)!, p = plusOf(P, sel), cap = P.fx('temperCap'), tr = tierOf(P, d), off1 = P.can({ c: 'temper', id: sel }), off2 = P.can({ c: 'forge', id: sel }), base = stat(d), D1 = p < 10 ? diff(base, stat(d, (g) => { g.plus++; })) : [], canRe = d.rarity >= 3 && tr < 10, D2 = canRe ? diff(base, stat(d, (g) => { g.forge = tr + 1; })) : [];
    redraw(c, h('div.tun', null, h('div.tun-p.on-foam', null, h('i.tun-s'), h('i.tun-s'), h('i.tun-s'), h('i.tun-s'),
      h('div.tun-a', null, partSvg(d), h('h3.tt', null, gearName(P, d)), h('p', null, h('b', null, tierText(tr)), rarity(d.rarity)), eq()[slot] !== sel && h('p.tun-n', null, t('Not on your rod right now'))),
      h('div.tun-c', null, dial(p, cap), h('span.lb', null, t('Tune|~knob'))),
      h('div.tun-r', null, h('h4.lb', null, p < 10 ? T`Next notch: +${p + 1}` : t('All the way up')), p < 10 ? diffList(D1) : h('p', null, t('It hums when you walk past. That is the good kind of hum.')), said && h('p.tun-say', null, said), p >= cap && p < 10 && h('p.tun-n', null, t('The tape is as far as the Workshop goes. Make it bigger at home to turn past it.')),
        h('div.tun-re', null, h('div.tun-sw', null, Array.from({ length: 10 }, (_, i) => h('i', { class: i < tr ? 'on' : i === tr && canRe ? 'nx' : '' }))), h('span.lb', null, canRe ? T`Rebuild: Tier ${tr} to ${tr + 1}` : tr >= 10 ? t('Rebuild: top Tier') : t('Rebuild: Rare gear and up')),
          canRe && [diffList(D2, undefined, 2), h('div.btns', null, btn(t('Rebuild'), async () => { if (!(await c.confirm({ title: T`Rebuild ${d.name}?`, text: T`It goes up to Tier ${tr + 1} and keeps its tuning. The materials are gone for good.`, ok: t('Rebuild') }))) return; if (c.run({ c: 'forge', id: sel })) { said = T`Taken apart, put back together, nothing left over. Tier ${tr + 1}.`; c.string.pluck(0.5, 1.6); draw(); } }, { id: 'reforge', off: off2 }), price(P.price('forge:' + sel), P.s))]))),
      h('div.gr-b', null, rail(P, [[T`Your ${TABS[slot]}`, own]], sel, (id) => { sel = id; said = ''; draw(); }, (x) => h('span.mute', null, tierText(tierOf(P, x)))))));
    c.foot.replaceChildren(...real(p < 10 && h('div.gr-pr', null, price(P.price('temper:' + sel), P.s)), p < 10 && btn(T`Turn to +${p + 1}`, () => { if (!c.run({ c: 'temper', id: sel })) return; said = ''; draw(); const k = c.body.querySelector<SVGElement>('.tun-kn'); k?.animate([{ transform: `rotate(${ANG(p)}deg)` }, { transform: `rotate(${ANG(p + 1) + 9}deg)`, offset: 0.6 }, { transform: `rotate(${ANG(p + 1)}deg)` }], { duration: 340, easing: 'ease-out' }); c.string.pluck(0.5, 1.4); }, { kind: 'main', id: 'temper', first: true, off: off1 })));
    refocus(c);
  };
  c.tabs(SLOTS.map((s) => ({ id: s, name: TABS[s] })), (id) => { if (slot !== id) sel = ''; slot = id as GearSlot; said = ''; draw(); }, slot);
  return { size: 'free', veil: 0, refresh: draw };
});
