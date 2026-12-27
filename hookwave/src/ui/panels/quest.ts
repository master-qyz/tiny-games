// Quests：一张贴在返送音箱上的歌单。做完的划掉，手上这首在原地展开，托你办事的人站在音箱旁边。
// 揽下的 Gigs 也在这儿（quest-board.ts 画传单）。这里还放着几样公用的：这件事去哪儿 destOf、带我去 goButton、报酬 rewardChips、条件签 conds。
import type { RegionId, TimeSlot, WeatherId } from '../../core/types';
import type { Contract, QuestView } from '../../sim/progress/api';
import type { Mood } from '../../sim/fight/api';
import type { QuestDef } from '../../data/quests/types';
import { contractNeed } from '../../sim/progress';
import { stars as starOf } from '../../sim/progress/economy';
import { registry } from '../../sim/build';
import { NPCS } from '../../data/npcs';
import { CHAPTERS, MAIN, QUESTS, chapterOf, homeAt, npcAt, sameHarbor } from '../../data/quests';
import { REGIONS, isleUp } from '../../data/regions';
import { SHIPS, type ShipId } from '../../data/ids';
import { SOULS } from '../../data/souls';
import { SLOT_NAME, WEATHER_NAME } from '../../world/env';
import { P as plural, T, list as listOf, t } from '../../i18n';
import { h, lenText, num, svg } from '../dom';
import { btn, chip, gl, matLabel, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { personSvg } from '../portrait';
import { type Kid, act, face, hoursText, npcName, panelWorld, real, redraw, regionName, refocus, tierText } from './shared';
import { gigs } from './quest-board';
import './quest.css';

export interface Dest { region: RegionId; x?: number; z?: number; zone?: string; harbor?: string; name: string }
const harborAt = (region: RegionId, harbor: string): Dest => { const i = REGIONS[region].islands.find((x) => x.id === harbor || (x.harbor && sameHarbor(x.id, harbor))); return { region, harbor: i?.id ?? harbor, x: i?.x, z: i?.z, name: i?.harbor?.name ?? i?.name ?? regionName(region) }; };
/** 这件事下一步该去哪 */
export function destOf(c: PanelCtx, q: QuestView): Dest | null {
  const st = q.def.steps[q.step], F = c.progress.s.flags, who = q.state === 'open' || q.state === 'ready' ? q.def.giver : st?.goal.g === 'talk' ? st.goal.npc : undefined;
  if (who && NPCS[who]) { const at = npcAt(NPCS[who]!, F); if (at) return harborAt(at.region, at.harbor); }
  const a = q.at; if (!a || q.away) return null; const home = sameHarbor(a.harbor, 'home');
  if (a.harbor) { if (!home && !isleUp(a.region, a.harbor, F)) return null; const o = home ? homeAt(F) : { region: a.region, harbor: a.harbor }; return harborAt(o.region, o.harbor); }
  const Z = REGIONS[a.region].zones, z = Z.find((o) => o.id === st?.at?.zone) ?? (a.x === undefined ? undefined : Z.find((o) => Math.hypot(o.x - a.x!, o.z - a.z!) < 1));
  return { region: a.region, x: a.x ?? z?.x, z: a.z ?? z?.z, zone: z?.id, name: z?.name ?? regionName(a.region) };
}
/** 「×3」：标题字体里的乘号太小，单独用正文体写 */
export const times = (n: number): Kid => [h('i.ql-tx', null, '×'), num(n)];
export const busyNow = () => (panelWorld().canSail === false ? t("You can't sail right now") : null);
/** 「带我去」：同海自动航行，异海启程；已经在那儿就写一句话。目的地写在钮的第二行，动词不跟地名拼 */
export function goButton(c: PanelCtx, d: Dest | null, id = 'go'): HTMLElement | null {
  if (!d) return null; const s = c.progress.s, off = busyNow(), go = (a: string, text: string, why: string | null = off) => btn(text, () => act(c, a), { id, icon: 'sail', kind: 'main', note: d.name, off: why });
  if (d.region !== s.region) return btn(t('Set course'), () => act(c, `travel:${d.region}${d.harbor && s.flags['sea:' + d.region] ? ':' + d.harbor : ''}`), { id, icon: 'sail', kind: 'main', note: regionName(d.region), off: off ?? (s.unlocked.includes(d.region) ? null : t('That stop is not open yet')) });
  if (d.harbor && sameHarbor(s.docked, d.harbor)) return h('span.ql-here', null, icon('anchor'), t('You are docked right here')); if (d.harbor) return go(`dock:${d.harbor}`, t('Sail there')); if (d.x === undefined) return null;
  return go(`goto:${Math.round(d.x!)},${Math.round(d.z!)}`, t('Sail there'));
}
export function rewardChips(r: { coin?: number; xp?: number; pearl?: number; items?: Record<string, number>; mats?: Partial<Record<string, number>>; bait?: Record<string, number>; unlock?: RegionId; ship?: string; soul?: string }): Kid[] {
  const o: Kid[] = [], one = (...k: Kid[]) => o.push(h('span.ql-rw', null, ...k)), many = (name: string, n: number) => one(n > 1 ? T`${name} ×${n}` : name);
  if (r.unlock) o.push(h('span.ql-rw.big', null, T`New stop: ${regionName(r.unlock)}`)); if (r.ship && r.ship in SHIPS) o.push(h('span.ql-rw.big', null, T`New boat: ${SHIPS[r.ship as ShipId].name}`)); if (r.soul) o.push(h('span.ql-rw.big', null, T`Sample: ${SOULS[r.soul]?.name ?? ''}`));
  if (r.coin) one(gl('clam'), num(r.coin)); if (r.pearl) one(gl('pearl'), num(r.pearl)); if (r.xp) one(T`${num(r.xp)} XP`);
  for (const [k, n] of Object.entries(r.mats ?? {})) if (n) many(matLabel(k as never), n); for (const [k, n] of Object.entries({ ...r.items, ...r.bait })) { const nm = registry.gear.get(k)?.name ?? registry.baits.get(k)?.name; if (nm) many(nm, n); } return o;
}

// ───── 条件签 ─────
/** 要哪种脾气的鱼。一种一整句，不拿脾气名去拼 */
const MOOD_ASK: Record<Mood, string> = { lie: t('Wild ones only'), jing: t('Jumpy ones only'), chen: t('Heavy ones only'), ao: t('Proud ones only'), juan: t('Sleepy ones only') };
type Want = Partial<Contract['want']> & { sizeMin?: number };
export function conds(w: Want): string[] {
  const o: string[] = [], add = (ok: unknown, f: () => string) => { if (ok) o.push(f()); };
  add(w.tierMin, () => T`${tierText(w.tierMin!)} or higher`); add(w.sizeMin, () => T`${lenText(w.sizeMin!)} or longer`); add(w.sizeMax, () => T`No longer than ${lenText(w.sizeMax!)}`); add(w.qualityMin, () => T`Quality ${w.qualityMin!} or better, ${starOf(w.qualityMin!)} stars`);
  add(w.chainMin, () => T`A chain of ${w.chainMin!} or more`); add(w.rings, () => T`A chain of exactly ${w.rings!}`); add(w.ringsMin, () => T`A chain of ${w.ringsMin!} or more`); add(w.mood && w.mood in MOOD_ASK, () => MOOD_ASK[w.mood as Mood]);
  add(w.big, () => t('XXL only')); add(w.gold, () => t('Golden only')); add(w.scar, () => t('One with a Grudge')); add(w.slot, () => SLOT_NAME[w.slot as TimeSlot]); add(w.hours, () => hoursText(...w.hours!)); add(w.weather, () => listOf((w.weather as WeatherId[]).map((x) => WEATHER_NAME[x]), 'or'));
  add(w.noMiss, () => t('Zero misses')); add(w.noSkill, () => t('No skills')); add(w.hpMin, () => T`Keep Line above ${Math.round(w.hpMin! * 100)}%`); add(w.within, () => T`In ${w.within!} s or less`); add(w.atLeast, () => T`Hold on for ${w.atLeast!} s`);
  add(w.early, () => plural(w.early!, '{0} CALLED IT!', '{0} CALLED IT!')); add(w.songs, () => plural(w.songs!, 'Play {0} Riff', 'Play {0} Riffs')); add(w.strings, () => plural(w.strings!, 'Answer {0} full combo', 'Answer {0} full combos')); return o;
}
const needs = (g: Want & { g: string }): string[] => (g.g === 'catch' || g.g === 'free' || g.g === 'go' || g.g === 'watch' ? conds(g) : []);

/** 主线空档：说清楚差什么 */
const waitFor = (lv: number, done: readonly string[]) => { const nx = MAIN.find((q) => !done.includes(q.id)); return !nx ? t('That was the last song. The sea is still open.') : nx.need?.level && nx.need.level > lv ? T`The next one starts at level ${nx.need.level}. Go catch something.` : t('Nothing yet. Head out, and somebody will come and find you.'); };
const ORD = { ready: 0, active: 1, open: 2, done: 3 } as const;

/** 音箱网罩后面的两只纸盆：整块布景 */
const cab = () => h('div.ql-cab', { 'aria-hidden': true }, svg('<svg viewBox="0 0 400 400"><circle cx="200" cy="200" r="196" class="a"/><circle cx="200" cy="200" r="168" class="b"/><circle cx="200" cy="200" r="120" class="c"/><circle cx="200" cy="200" r="62" class="d"/></svg>'), svg('<svg viewBox="0 0 400 400"><circle cx="200" cy="200" r="196" class="a"/><circle cx="200" cy="200" r="168" class="b"/><circle cx="200" cy="200" r="120" class="c"/><circle cx="200" cy="200" r="62" class="d"/></svg>'), h('i.ql-gr'), h('i.ql-hw.tt', null, 'HOOKWAVE'));

registerPanel('quest', (c) => {
  const P = c.progress; let tab = '', sel = typeof c.arg === 'string' ? c.arg : ''; c.title(t('Quests'), t('Cross them off as you go'));
  const of = (k: string): QuestView[] => { const q = P.quests(); return k === 'main' ? q.filter((x) => x.def.kind === 'main' && x.state !== 'done') : q.filter((x) => x.def.kind === 'side' && x.state !== 'done').sort((a, b) => ORD[a.state] - ORD[b.state]); };
  const sheet = (...k: Kid[]) => h('div.ql-sh.on-foam', null, h('i.tp.a'), h('i.tp.b'), h('i.tp.c'), h('div.scroll', null, ...k));
  const paint = () => {
    c.foot.replaceChildren(); let q: QuestView | undefined;
    if (tab === 'board') { redraw(c, h('div.ql', null, cab(), h('div.scroll.ql-gg', null, gigs(c, true, paint)))); refocus(c); return; }
    if (tab !== 'done') { const L = of(tab), tr = P.tracked(); if (!L.some((x) => x.def.id === sel)) sel = (L.find((x) => x.def.id === tr?.def.id) ?? L[0])?.def.id ?? ''; q = L.find((x) => x.def.id === sel); }
    redraw(c, h('div.ql', { class: q ? '' : 'solo' }, cab(), tab === 'done' ? past() : tab === 'main' ? story() : side(), q && who(q))); if (q) foot(q); refocus(c);
  };
  /** 一首歌。选中的在原地展开成分步 */
  const song = (q: QuestView, no: Kid) => {
    const on = q.def.id === sel, tr = P.tracked()?.def.id === q.def.id; return h('li', { class: `${q.state} ${on ? 'on' : ''}` }, h('button.ql-s', { 'data-f': q.def.id, 'data-first': on, onclick: () => { sel = q.def.id; c.string.pluck(0.3, 0.8); paint(); } }, h('i.no', null, no), h('b.tt', null, q.def.name), tr && h('span.ql-tr', { title: t('Pinned to your screen') }, icon('pin')), q.state === 'ready' && h('span.ql-ok.tt', null, t('DONE! Tell them|~quest')), q.state === 'open' && !on && h('span.ql-new', null, t('Has not started'))), on && steps(q));
  };
  const steps = (q: QuestView) => {
    const d = q.def; if (q.state === 'open') return h('p.ql-go', null, q.away ?? T`Go and talk to ${npcName(d.giver)}. That is how it starts.`);
    return h('ol.ql-st', null, d.steps.map((s, i) => { const past = i < q.step || q.state === 'ready', now = i === q.step && q.state === 'active'; if (!past && !now && i > q.step + 1) return null; const w = now ? needs(s.goal as never) : [];
      return h('li', { class: past ? 'past' : now ? 'now' : 'next' }, h('i', null, past ? icon('check') : ''), h('div', null, h('p', null, past || now ? rich(s.text) : t('And then something else')), now && q.prog.map(([a, b]) => b > 1 && h('div.ql-n', null, h('span', null, h('i', { style: { width: `${Math.min(1, a / b) * 100}%` } })), h('b.tt.n', null, `${num(a)}/${num(b)}`))), w.length > 0 && h('div.ql-w', null, w.map((x) => chip(x))), now && q.away && h('p.sm', null, q.away))); }),
      q.state === 'ready' && d.giver && h('li.now', null, h('i'), h('div', null, h('p', null, q.away ?? T`Go back and tell ${npcName(d.giver)}.`))));
  };
  function story() {
    const n = chapterOf(P.s.flags), ch = CHAPTERS[n - 1]!, L = of('main'), all = MAIN.filter((q) => q.chapter === n), done = all.filter((q) => P.s.done.includes(q.id)), more = Math.max(0, all.length - done.length - L.filter((x) => x.def.chapter === n).length);
    return sheet(h('header.ql-h', null, h('span.lb', null, T`Chapter ${n}`), h('h3.tt', null, ch.name), h('p', null, ch.verse)), h('ol.ql-l', null, done.map((q, i) => h('li.cut', null, h('div.ql-s', null, h('i.no', null, String(i + 1)), h('b.tt', null, h('s', null, q.name))))), L.map((q, i) => song(q, String(done.length + i + 1))), !L.length && h('li', null, h('p.ql-go', null, waitFor(P.s.lv, P.s.done))), Array.from({ length: Math.min(3, more) }, (_, i) => h('li.hid', { 'aria-label': t('Not on the list yet') }, h('div.ql-s', null, h('i.no', null, String(done.length + L.length + i + 1)), h('u', { style: { width: `${[62, 44, 54][i]}%` } }))))));
  }
  function side() {
    const L = of('side'), mine = L.filter((q) => q.state !== 'open'), open = L.filter((q) => q.state === 'open'), put = (q: QuestView) => song(q, q.def.giver ? face(q.def.giver) : icon('quest'));
    return sheet(!L.length ? [h('header.ql-h', null, h('h3.tt', null, t('Nobody needs a hand right now'))), h('p.ql-go', null, t('Walk around the harbors. Anyone with a mark over their head has something for you.'))] : [mine.length > 0 && [h('header.ql-h.sm', null, h('h3.tt', null, t('Playing now'))), h('ol.ql-l.f', null, mine.map(put))], open.length > 0 && [h('header.ql-h.sm', null, h('h3.tt', null, t('Requests'))), h('ol.ql-l.f', null, open.map(put))]]);
  }
  function past() {
    const ids = new Set(P.s.done), all = QUESTS.filter((q) => ids.has(q.id)), row = (q: QuestDef) => h('s', { class: q.kind }, q.name);
    return sheet(!all.length ? [h('header.ql-h', null, h('h3.tt', null, t('Nothing crossed off yet'))), h('p.ql-go', null, t('Everyone starts with a clean sheet. Go fishing.'))] : [h('header.ql-h.sm', null, h('h3.tt', null, plural(all.length, '{0} song played', '{0} songs played'))), h('div.ql-pa', null, CHAPTERS.filter((k) => all.some((q) => q.chapter === k.n)).map((k) => h('section', null, h('h4.tt', null, h('small', null, T`Chapter ${k.n}`), k.name), h('p', null, all.filter((q) => q.chapter === k.n).map(row)))))]);
  }
  /** 右边：托你办事的人，和办成了给什么 */
  function who(q: QuestView) {
    const d = q.def, line = d.intro?.find((l) => l.who && l.who !== 'you' && !l.if), id = d.giver ?? line?.who, dest = destOf(c, q), R = rewardChips(d.reward), kind = d.kind === 'main' ? t('Story|~quest tab') : d.line;
    return h('aside.ql-r', null, id && h('div.ql-b', { 'aria-hidden': true }, svg(personSvg(id, 'calm', { bust: true }))), h('div.ql-q', null, h('h4.tt', null, id ? npcName(id) : d.name), kind && h('p.ql-k', null, kind), line && q.state !== 'open' && h('p.ql-i', null, rich(line.text)), R.length > 0 && [h('span.lb', null, t('What you get')), h('div.ql-rr', null, R)], dest && h('button.ql-at', { 'data-f': 'map', title: t('Show on Chart'), onclick: () => c.ui.open('chart', dest) }, icon('map'), h('span', null, h('b', null, dest.name), dest.name !== regionName(dest.region) && h('small', null, regionName(dest.region))), icon('next')), !P.can({ c: 'drop', id: d.id }) && h('button.ql-x', { 'data-f': 'drop', onclick: () => drop(q) }, t('Drop this one|~quest'))));
  }
  async function drop({ def: d }: QuestView) { if (await c.confirm({ title: T`Drop ${d.name}?`, text: t('Your progress on it goes away. You can ask for it again later.'), ok: t('Drop it|~quest'), danger: true }) && c.run({ c: 'drop', id: d.id })) paint(); }
  function foot(q: QuestView) {
    const d = q.def, dest = destOf(c, q), tr = P.tracked()?.def.id === d.id;
    c.foot.replaceChildren(...real(q.state !== 'open' && btn(tr ? t('Unpin|~quest') : t('Pin to screen'), () => { if (c.run({ c: 'track', id: tr ? null : d.id })) paint(); }, { id: 'track', icon: 'pin' }), goButton(c, dest)));
  }
  const badge = (k: string) => of(k).some((q) => q.state === 'ready') || undefined, at = QUESTS.find((q) => q.id === sel), alive = P.quests().find((q) => q.def.id === sel);
  c.tabs([{ id: 'main', name: t('Story|~quest tab'), badge: badge('main') }, { id: 'side', name: t('Requests'), badge: badge('side') }, { id: 'board', name: t('Gigs'), badge: P.s.board.some((b) => b.taken && b.prog >= contractNeed(b.want)) || undefined }, { id: 'done', name: t('Played|~quest tab') }], (id) => { tab = id; paint(); }, sel === 'board' ? 'board' : alive && alive.state !== 'done' ? alive.def.kind : at ? 'done' : 'main');
  return { size: 'free', veil: 1, refresh: paint };
});
