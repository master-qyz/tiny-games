// 任务簿与委托板。
import type { RegionId } from '../../core/types';
import { TECH_INFO } from '../../core/types';
import type { Contract, QuestView } from '../../sim/progress/api';
import { MOOD_INFO } from '../../sim/fight/api';
import { CONTRACT_MAX, contractNeed } from '../../sim/progress';
import { registry } from '../../sim/build';
import { CLANS } from '../../data/clans';
import { NPCS } from '../../data/npcs';
import { CHAPTERS, MAIN, QUESTS, chapterOf, homeAt, npcAt, sameHarbor } from '../../data/quests';
import { REGIONS, isleUp } from '../../data/regions';
import { SHIPS, type ShipId } from '../../data/ids';
import { SOULS } from '../../data/souls';
import { SPECIES_MAP } from '../../data/species';
import { SLOT_NAME, WEATHER_NAME } from '../../world/env';
import { cn, h, lenText, num } from '../dom';
import { blank, btn, chip, matLabel } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { type Kid, act, face, hoursText, keeper, npcName, panelWorld, popKey, regionName, tierText, refocus } from './shared';
import './quest.css';

export interface Dest { region: RegionId; x?: number; z?: number; zone?: string; harbor?: string; name: string }
const harborAt = (region: RegionId, harbor: string): Dest => { const i = REGIONS[region].islands.find((x) => x.id === harbor || (x.harbor && sameHarbor(x.id, harbor))); return { region, harbor: i?.id ?? harbor, x: i?.x, z: i?.z, name: i?.harbor?.name ?? i?.name ?? '港口' }; };
/** 这件事下一步该去哪 */
export function destOf(c: PanelCtx, q: QuestView): Dest | null {
  const st = q.def.steps[q.step], who = q.state === 'open' || q.state === 'ready' ? q.def.giver : st?.goal.g === 'talk' ? st.goal.npc : undefined;
  if (who && NPCS[who]) { const at = npcAt(NPCS[who]!, c.progress.s.flags); if (at) return harborAt(at.region, at.harbor); }
  const a = q.at; if (!a || q.away) return null; if (a.harbor && !sameHarbor(a.harbor, 'home') && !isleUp(a.region, a.harbor, c.progress.s.flags)) return null; if (a.harbor) { const o = sameHarbor(a.harbor, 'home') ? homeAt(c.progress.s.flags) : { region: a.region, harbor: a.harbor }; return harborAt(o.region, o.harbor); } const zid = st?.at?.zone, z = REGIONS[a.region].zones.find((o) => o.id === zid) ?? (a.x === undefined ? undefined : REGIONS[a.region].zones.find((o) => Math.hypot(o.x - a.x!, o.z - a.z!) < 1)); return { region: a.region, x: a.x ?? z?.x, z: a.z ?? z?.z, zone: z?.id, name: z?.name ?? regionName(a.region) };
}
/** 「带我去」：同海自动航行，异海启程；已经在那儿就不出按钮 */
export function goButton(c: PanelCtx, d: Dest | null, id = 'go'): HTMLElement | null {
  if (!d) return null; const s = c.progress.s, busy = panelWorld().canSail === false ? '眼下走不开' : null;
  if (d.region !== s.region) return btn(`启程去${regionName(d.region)}`, () => act(c, `travel:${d.region}${d.harbor && s.flags['sea:' + d.region] ? ':' + d.harbor : ''}`), { id, icon: 'sail', kind: 'main', off: busy ?? (s.unlocked.includes(d.region) ? null : '那片海还没开') });
  if (d.harbor && sameHarbor(s.docked, d.harbor)) return h('span.dim.here', null, `就在${d.name}，下船走两步`); if (d.harbor) return btn(`驶向${d.name}`, () => act(c, `dock:${d.harbor}`), { id, icon: 'sail', kind: 'main', off: busy }); if (d.x === undefined) return null;
  return btn(`自动航行到${d.name}`, () => act(c, `goto:${Math.round(d.x!)},${Math.round(d.z!)}`), { id, icon: 'sail', kind: 'main', off: busy });
}
export function rewardChips(r: { coin?: number; xp?: number; pearl?: number; items?: Record<string, number>; mats?: Partial<Record<string, number>>; bait?: Record<string, number>; unlock?: RegionId; ship?: string; soul?: string }): Kid[] {
  const o: Kid[] = []; if (r.coin) o.push(h('span', null, icon('coin'), num(r.coin))); if (r.xp) o.push(h('span', null, icon('star'), `${num(r.xp)} 经验`)); if (r.pearl) o.push(h('span', null, icon('pearl'), `${r.pearl}`));
  for (const [k, n] of Object.entries(r.mats ?? {})) o.push(h('span', null, `${matLabel(k as never)} ×${n}`)); for (const [k, n] of Object.entries({ ...r.items, ...r.bait })) { const nm = registry.gear.get(k)?.name ?? registry.baits.get(k)?.name; if (nm) o.push(h('span', null, nm, n > 1 && ` ×${n}`)); }
  if (r.soul) o.push(h('span', null, `鱼魄「${SOULS[r.soul]?.name ?? ''}」`)); if (r.ship && r.ship in SHIPS) o.push(h('span.big', null, `新船「${SHIPS[r.ship as ShipId].name}」`)); if (r.unlock) o.push(h('span.big', null, `航路：${regionName(r.unlock)}`)); return o;
}

/** 主线空档：说清楚差什么 */
const waitFor = (lv: number, done: readonly string[]) => { const nx = MAIN.find((q) => !done.includes(q.id)); return !nx ? '主线走到头了。海还在' : nx.need?.level && nx.need.level > lv ? `下一件事要等你到 ${nx.need.level} 级。先去钓鱼` : '还没到时候。出海走走，自会有人找你'; };
registerPanel('quest', (c) => {
  const P = c.progress; let tab = '', sel = typeof c.arg === 'string' ? c.arg : ''; c.title('任务簿', '记着，省得海忘了');
  const list = () => P.quests(), of = (k: string): QuestView[] => { const q = list(); return k === 'main' ? q.filter((x) => x.def.kind === 'main' && x.state !== 'done') : k === 'side' ? q.filter((x) => x.def.kind === 'side' && x.state !== 'done').sort((a, b) => ORD[a.state] - ORD[b.state]) : q.filter((x) => x.state === 'done'); };
  const ORD = { ready: 0, active: 1, open: 2, done: 3 } as const, draw = () => { const top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop); c.body.replaceChildren(tab === 'board' ? h('div.scroll.bd-w', null, slips(c, true, draw)) : body()); c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); refocus(c); };
  function body() {
    if (tab === 'done') { const ids = new Set(P.s.done), all = QUESTS.filter((q) => ids.has(q.id)); return h('div.scroll.qd', null, all.length ? CHAPTERS.filter((k) => all.some((q) => q.chapter === k.n)).map((k) => h('section', null, h('h4.brush', null, k.name.replace(/^第.章 /, ''), h('small', null, `${k.sub}　${k.verse}`)), h('p', null, all.filter((q) => q.chapter === k.n).map((q) => h('span', { class: q.kind }, q.name))))) : blank('一件都还没了结。先钓鱼')); }
    const L = of(tab), tr = P.tracked(); if (!L.some((q) => q.def.id === sel)) sel = L.find((q) => q.def.id === tr?.def.id)?.def.id ?? L[0]?.def.id ?? ''; const q = L.find((x) => x.def.id === sel), ch = CHAPTERS[chapterOf(P.s.flags) - 1]!;
    return h('div.cols.qs', null, h('div.scroll', null, tab === 'main' && h('div.qs-c', null, h('small', null, ch.name.split(' ')[0]!), h('h4.brush', null, ch.name.split(' ')[1]!), h('p', null, `「${ch.verse}」`)), L.length ? h('div.rows', null, L.map((x) => h('button.row', { class: sel === x.def.id ? 'on' : '', 'data-f': x.def.id, 'data-first': sel === x.def.id, onclick: () => { sel = x.def.id; draw(); } }, h('div.lead', null, x.def.giver ? face(x.def.giver) : icon('quest')), h('div', null, h('div.nm', null, x.def.name, x.state === 'ready' && chip('可交差', { fill: true }), x.state === 'open' && chip('还没接'), tr?.def.id === x.def.id && h('i.trk', { title: '追踪中' }, icon('pin'))), h('div.nt', null, x.state === 'open' && !x.away ? `${npcName(x.def.giver)}有话说` : x.text)), h('div.rt', null, h('small.dim', null, regionName(destOf(c, x)?.region ?? x.def.region)))))) : blank(tab === 'main' ? waitFor(P.s.lv, P.s.done) : '眼下没人托你办事。各港转转，头上有墨点的就是')), h('div.scroll', null, q ? detail(q, tr?.def.id === q.def.id) : null));
  }
  function detail(q: QuestView, tr: boolean): Kid {
    const d = q.def, dest = destOf(c, q), R = rewardChips(d.reward), off = P.can({ c: 'drop', id: d.id });
    return [h('h3.nmb', null, d.name, h('small', null, d.line ?? (d.kind === 'main' ? '主线' : '支线'), '　', regionName(d.region))), d.intro?.length && q.state !== 'open' && h('p.qs-q', null, d.intro.filter((l) => l.who && l.who !== 'you' && !l.if).slice(0, 1).map((l) => [h('small', null, npcName(l.who)), l.text])),
      q.state === 'open' ? h('p.note.sea', { style: { marginTop: '1.2rem' } }, q.away ? q.away + '。' : `去${dest?.name ?? '港里'}找${npcName(d.giver)}，把事情问清楚。`) : h('ol.qs-s', null, d.steps.map((s, i) => { const past = i < q.step || q.state === 'ready', now = i === q.step && q.state === 'active'; return h('li', { class: past ? 'past' : now ? 'now' : 'later' }, h('i', null, past && icon('check')), h('div', null, h('p', null, past || now || i === q.step + 1 ? s.text : '……'), now && q.prog.map(([a, b]) => b > 1 && h('div.qs-b', null, h('span', null, h('u', { style: { width: `${Math.min(1, a / b) * 100}%` } })), h('b.n', null, `${num(a)} / ${num(b)}`))), now && need(s.goal as never), now && q.away && h('p.dim', null, q.away))); }), q.state === 'ready' && d.giver && h('li.now', null, h('i'), h('div', null, h('p', null, q.away ?? `回去找${npcName(d.giver)}交差`)))),
      R.length > 0 && [h('span.lab', null, '谢礼'), h('div.rw', null, R)], dest && h('p.qs-w', null, icon('pin'), `${regionName(dest.region)}　${dest.name}`),
      h('div.btns.stick', null, q.state !== 'open' && btn(tr ? '不追踪' : '追踪', () => { if (c.run({ c: 'track', id: tr ? null : d.id })) draw(); }, { id: 'track', icon: 'pin' }), dest && btn('海图上看', () => c.ui.open('chart', dest), { id: 'map', kind: 'quiet' }), !off && btn('放下', async () => { if (await c.confirm({ title: `放下「${d.name}」？`, text: '进度会清掉。想起来了再去找他接。', ok: '放下', danger: true })) { if (c.run({ c: 'drop', id: d.id })) draw(); } }, { id: 'drop', kind: 'quiet' }), goButton(c, dest))];
  }
  const badge = (k: string) => of(k).some((q) => q.state === 'ready') || undefined;
  c.tabs([{ id: 'main', name: '主线', badge: badge('main') }, { id: 'side', name: '支线', badge: badge('side') }, { id: 'board', name: '委托', badge: P.s.board.some((b) => b.taken && b.prog >= contractNeed(b.want)) || undefined }, { id: 'done', name: '已了' }], (id) => { tab = id; draw(); }, sel === 'board' ? 'board' : list().find((q) => q.def.id === sel)?.def.kind ?? 'main');
  return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});
/** 目标里不那么显眼的条件，写成签条 */
type Want = Partial<Contract['want']> & { sizeMin?: number };
function conds(w: Want): string[] {
  const o: string[] = []; if (w.tierMin) o.push(`${tierText(w.tierMin)}以上`); if (w.sizeMin) o.push(`${lenText(w.sizeMin)}以上`); if (w.sizeMax) o.push(`不过 ${lenText(w.sizeMax)}`); if (w.qualityMin) o.push(`品相 ${w.qualityMin} 以上`); if (w.chainMin) o.push(`${cn(w.chainMin)}环以上`); if (w.rings) o.push(`恰好${cn(w.rings)}环`); if (w.ringsMin) o.push(`${cn(w.ringsMin)}环以上`);
  if (w.mood && w.mood in MOOD_INFO) o.push(`性子${MOOD_INFO[w.mood as keyof typeof MOOD_INFO].ch}的`); if (w.big) o.push('巨物'); if (w.gold) o.push('金鳞'); if (w.scar) o.push('老相识'); if (w.slot) o.push(SLOT_NAME[w.slot]); if (w.hours) o.push(hoursText(...w.hours)); if (w.weather) o.push(w.weather.map((x) => WEATHER_NAME[x]).join('或'));
  if (w.noMiss) o.push('不失手'); if (w.noSkill) o.push('不用技能'); if (w.hpMin) o.push(`弦韧不低于 ${Math.round(w.hpMin * 100)}%`); if (w.within) o.push(`${w.within} 秒内`); if (w.atLeast) o.push(`撑够 ${w.atLeast} 秒`); if (w.early) o.push(`先机 ${w.early} 次`); if (w.songs) o.push(`奏曲 ${w.songs} 次`); if (w.strings) o.push(`拆完 ${w.strings} 串连段`); return o;
}
const need = (g: Want & { g: string }) => { const o = g.g === 'catch' || g.g === 'free' || g.g === 'go' || g.g === 'watch' ? conds(g) : []; return o.length ? h('div.cd', null, o.map((t) => chip(t))) : null; };

/** 委托：一张张纸条钉在板上。mine 只看已揽的 */
function slips(c: PanelCtx, mine: boolean, draw: () => void): Kid {
  const P = c.progress, B = P.s.board.filter((b) => !mine || b.taken); if (!B.length) return blank(mine ? '手上没有委托。去委托板揭一张' : '板子空了，明早再来');
  return h('div.bd-g', null, B.map((b, i) => { const n = contractNeed(b.want), done = b.taken && b.prog >= n, left = b.expire - P.s.day, sp = b.want.sp ? SPECIES_MAP.get(b.want.sp) : undefined, what = b.want.n > 0 ? `${sp?.name ?? (b.want.clan ? CLANS[b.want.clan as keyof typeof CLANS]?.name : '随便什么鱼')} ${b.want.n} 条` : `${TECH_INFO[b.want.tech!]?.name ?? ''} ${b.want.techN ?? 1} 次`, off = P.can({ c: b.taken ? 'turnin' : 'accept', id: b.id });
    return h('article', { class: `${b.taken ? 'mine' : ''} ${done ? 'done' : ''}`, style: { rotate: `${[-0.5, 0.35, -0.2, 0.55, 0.15, -0.4][i % 6]}deg` } }, h('i.nail'), h('header', null, face(b.giver), h('div', null, h('b', null, npcName(b.giver)), h('small', null, `${regionName(b.region)}　${left <= 0 ? '今天到期' : `还有 ${left} 天`}`))), h('p', null, b.text), h('div.cd', null, chip(what, { col: 'var(--sea)' }), b.want.tech && b.want.n > 0 && chip(`用${TECH_INFO[b.want.tech].name}`), conds(b.want).map((t) => chip(t))),
      b.taken && h('div.qs-b', null, h('span', null, h('u', { style: { width: `${Math.min(1, b.prog / n) * 100}%` } })), h('b.n', null, `${Math.min(b.prog, n)} / ${n}`)), h('footer', null, h('div.rw', null, rewardChips(b.reward as never)), done ? btn('交付', () => { if (c.run({ c: 'turnin', id: b.id })) { c.audio.play('ui.coin'); draw(); } }, { kind: 'main', id: 'b' + b.id, off }) : b.taken ? btn('撕了', async () => { if (await c.confirm({ title: '不干了？', text: '撕了就没了，对方会记两天。', ok: '撕' }) && c.run({ c: 'drop', id: b.id })) draw(); }, { kind: 'quiet', id: 'b' + b.id }) : btn('揽下', () => { if (c.run({ c: 'accept', id: b.id })) draw(); }, { id: 'b' + b.id, off }))); }));
}
registerPanel('board', (c) => {
  const P = c.progress; c.title('委托板', '谁都能贴，谁都能揭');
  const draw = () => { const t = c.body.scrollTop, k = P.price('refreshBoard')?.coin ?? 0; c.body.replaceChildren(h('div.bd-h', null, keeper(c, 'zhuang', ['字写得丑的，鱼要得急。', '揭之前看看日子。', '这张我替他改过三个错字。'][P.s.day % 3])), slips(c, false, draw) as HTMLElement); c.body.scrollTop = t; c.foot.replaceChildren(h('div.foot-l', null, `手上 ${P.s.board.filter((b) => b.taken).length} / ${CONTRACT_MAX} 份`), btn('换一批', () => { if (c.run({ c: 'refreshBoard' })) draw(); }, { id: 'refresh', icon: 'rotate', note: k ? `${num(k)} 铜钱` : '今天头一次，不收钱', off: P.can({ c: 'refreshBoard' }) })); refocus(c); };
  draw(); return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});
