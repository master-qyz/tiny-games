// 魄与总览。魄：鱼把本事借给你。总览：五套方案、换装、每一点数值从哪来。
import type { RegionId, SchoolId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import type { FishInstance, StatKey } from '../../sim/fight/api';
import type { Preset } from '../../sim/build/api';
import { SLOT_LV } from '../../sim/build/api';
import { STAT_INFO, bondRank, explain, registry, schoolPoints, traitLv, effTier } from '../../sim/build';
import { SOULS } from '../../data/souls';
import { SPECIES, SPECIES_MAP } from '../../data/species';
import { KIND_NAME } from '../../world/ecology';
import { SLOT_NAME, WEATHER_NAME } from '../../world/env';
import { h, lenText } from '../dom';
import { btn, blank, tip } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { type Diff, type Kid, GEAR_NAME, change, diff, diffLine, diffList, filter, pic, pop, popKey, presetOf, regionName, roman, schoolInk, schoolName, schoolTag, tierText, trial, refocus } from './shared';
import { gearArt } from './gear';
import './soul.css';

const nameOf = (sp: string) => SPECIES_MAP.get(sp)?.name ?? sp;
/** 去哪儿找它。见过才说得细 */
export function clue(c: PanelCtx, sp: string): string {
  const s = SPECIES_MAP.get(sp)!, seen = (c.progress.s.dex[sp]?.seen ?? 0) > 0 || c.progress.fx('seeHint') > 0, r = s.regions.filter((x) => c.progress.s.unlocked.includes(x)); if (!r.length) return '在你还没去过的海里。';
  if (s.chainOnly) return `在${regionName(r[0]!)}。它不吃寻常的饵，只认活鱼。`; if (!seen) return `在${regionName(r[0]!)}的${KIND_NAME[s.zones[0]!]}一带，还没跟你照过面。`;
  return `${r.map(regionName).join('、')}，${s.zones.map((z) => KIND_NAME[z]).join('、')}，水下 ${s.depth[0]} 到 ${s.depth[1]} 米${s.times ? `，${s.times.map((t) => SLOT_NAME[t]).join('、')}` : ''}${s.weathers ? `，${s.weathers.map((w) => WEATHER_NAME[w]).join('、')}天` : ''}。`;
}

registerPanel('soul', (c) => {
  const P = c.progress; let who: SchoolId | 'any' | 'all' = 'all', own: 'own' | 'no' = 'own', slot = -1, sel = '', region: RegionId | 'all' = 'all'; c.title('鱼魄', '每条鱼把一样本事留在你这儿');
  const souls = () => presetOf(P.s).souls, rank = (id: string) => P.soulRank(id);
  if (typeof c.arg === 'string' && SOULS[c.arg]) sel = c.arg; else if (typeof c.arg === 'number') slot = c.arg;
  const put = (i: number, id: string | null) => { if (c.run({ c: 'slot', kind: 'soul', i, id })) { slot = -1; draw(); } };
  const wear = (id: string) => { const open = SLOT_LV.souls.filter((n) => P.s.lv >= n).length, free = slot >= 0 ? slot : souls().findIndex((x, i) => i < open && !x); if (free >= 0) { put(free, id); return; } pop(c, '替下哪一枚', (shut) => souls().slice(0, open).map((x, i) => h('button.row', { 'data-f': 'rs' + i, onclick: () => { shut(); put(i, id); } }, h('div.lead', null, pic(c, x!, 60, 34)), h('div', null, h('div.nm', null, SOULS[x!]!.name, h('small.dim', null, `${roman(rank(x!))}阶`)), h('div.nt', null, SOULS[x!]!.desc(rank(x!) || 1))), h('div.rt', null, `第${roman(i + 1)}位`)))); };
  const draw = () => { const top = c.body.querySelectorAll('.scroll')[0]?.scrollTop ?? 0; c.body.replaceChildren(body()); const s = c.body.querySelectorAll('.scroll')[0]; if (s) s.scrollTop = top; refocus(c); };
  function body() {
    const inRegion = SPECIES.filter((s) => region === 'all' || s.regions[0] === region || s.regions.includes(region)), all = inRegion.filter((s) => (own === 'own') === rank(s.id) > 0), fit = (id: string) => who === 'all' || SOULS[id]?.sig?.for === who, list = all.filter((s) => fit(s.id)).sort((a, b) => (own === 'own' ? rank(b.id) - rank(a.id) || b.tier - a.tier : a.tier - b.tier));
    if (!list.some((s) => s.id === sel)) sel = souls().find((x) => x && list.some((s) => s.id === x)) ?? list[0]?.id ?? ''; const got = SPECIES.filter((s) => rank(s.id)).length;
    return h('div.cols.so', null, h('div.so-l', null, h('div.so-s', null, SLOT_LV.souls.map((need, i) => { const id = P.s.lv >= need ? souls()[i] : null, open = P.s.lv >= need, s = id ? SOULS[id]! : null; return h('button', { class: `${open ? '' : 'shut'} ${slot === i ? 'on' : ''} ${id && id === sel ? 'cur' : ''}`, 'data-f': 'sl' + i, onclick: () => { if (!open) { c.toast(`${need} 级开第${roman(i + 1)}位`, 'bad'); return; } if (id && sel !== id) { sel = id; slot = -1; own = 'own'; who = 'all'; region = 'all'; } else slot = slot === i ? -1 : i; draw(); } }, id ? [pic(c, id, 96, 46), h('b', null, s!.name), h('small', null, `${nameOf(id)}　${roman(rank(id))}阶`)] : [h('i.so-e', null, open ? icon('plus') : icon('lock')), h('small', null, open ? (slot === i ? '挑一枚' : '空着') : `${need} 级`)]); })),
      h('div', null, h('div.so-f', null, filter<'own' | 'no'>([['own', '已得', got], ['no', '未得', SPECIES.length - got]], own, (v) => { own = v; sel = ''; draw(); }), h('button.drop', { 'data-f': 'region', onclick: () => pop(c, '哪片海', (shut) => (['all', ...P.s.unlocked] as (RegionId | 'all')[]).map((r) => h('button.row', { class: r === region ? 'on' : '', 'data-f': 'rg' + r, onclick: () => { region = r; shut(); draw(); } }, h('div.lead', null), h('div', null, h('div.nm', null, r === 'all' ? '所有海域' : regionName(r))), h('div.rt', null, String(SPECIES.filter((s) => (r === 'all' || s.regions.includes(r)) && rank(s.id)).length))))) }, region === 'all' ? '所有海域' : regionName(region), icon('down'))),
        h('div.so-w', null, (['all', 'any', ...SCHOOLS] as const).map((k) => h('button', { class: who === k ? 'on' : '', style: { '--sc': k === 'all' || k === 'any' ? 'var(--ink)' : schoolInk(k) }, 'data-f': 'w-' + k, onclick: () => { who = k; draw(); } }, k === 'all' ? '全部' : k === 'any' ? '通用' : schoolName(k))))),
      h('div.scroll', null, list.length ? h('div.so-g', null, list.map((s) => { const r = rank(s.id), d = SOULS[s.id]!, at = souls().indexOf(s.id); return h('button', { class: `${sel === s.id ? 'on' : ''} ${r ? '' : 'no'}`, 'data-f': s.id, 'data-first': sel === s.id, onclick: () => { sel = s.id; draw(); } }, pic(c, s, 92, 44, { known: !!P.s.dex[s.id]?.seen }), h('b', null, r || P.s.dex[s.id]?.seen ? d.name : '？？'), h('small', null, r ? h('span', { style: { color: d.sig?.for === 'any' || !d.sig ? '' : schoolInk(d.sig.for as SchoolId) } }, `${roman(r)}阶　${d.sig?.for === 'any' || !d.sig ? '通用' : schoolName(d.sig.for as SchoolId)}`) : P.s.dex[s.id]?.seen ? nameOf(s.id) : regionName(s.regions[0]!)), at >= 0 && h('em', null, String(at + 1))); })) : blank(own === 'own' ? '这一类还没攒到。去谱里看看哪派缺什么魄' : '都得了。鱼也开始认得你了'))), h('div.scroll.sk-det', null, sel ? detail(sel) : null));
  }
  function detail(id: string): Kid {
    const d = SOULS[id]!, s = SPECIES_MAP.get(id)!, r = rank(id), seen = !!P.s.dex[id]?.seen, m = P.mastery(id), at = souls().indexOf(id), base = at >= 0 ? trial(c, (x) => { presetOf(x).souls[at] = null; }) : P.loadout(), to = at >= 0 ? P.loadout() : r ? trial(c, (x) => { const p = presetOf(x), i = slot >= 0 ? slot : p.souls.findIndex((q) => !q); if (i >= 0) p.souls[i] = id; }) : base, D: Diff[] = r ? diff(base, to) : [];
    return [h('div.so-pic', null, pic(c, s, 260, 110, { known: seen })), h('h3.nmb', null, r || seen ? d.name : '？？', h('small', null, seen ? s.name : '没见过', '　', tierText(s.tier)), schoolTag(d.sig?.for)), !r && h('p.note', null, h('b', null, '怎么得　'), clue(c, id), h('br'), s.tier >= 9 ? '赢它一次，魄就是你的。' : `钓上 ${m.next || '几'} 条${m.n ? `（已有 ${m.n}）` : ''}，它就肯把本事借你。`),
      seen || r ? h('ol.so-r', null, [1, 2, 3].map((k) => h('li', { class: k === r ? 'on' : k < r ? 'past' : '' }, h('i', null, roman(k)), h('p', null, k === 1 || k === r ? d.desc(k) : change(d.desc(k - 1), d.desc(k)))))) : h('p.dim', { style: { marginTop: '1rem' } }, '先照个面，才知道它有什么本事。'),
      r > 0 && r < 3 && h('p.dim', null, m.next ? `再钓 ${m.next - m.n} 条升到${roman(r + 1)}阶，金鳞或巨物算得更快` : ''), D.length > 0 && [h('span.lab', null, at >= 0 ? '它给你的' : '装上之后'), diffList(D)],
      h('div.btns', null, r > 0 && (at >= 0 ? btn('取下', () => put(at, null), { id: 'take' }) : btn(slot >= 0 ? `装到第${roman(slot + 1)}位` : '装上', () => wear(id), { kind: 'main', id: 'wear' })), btn('翻图鉴', () => c.ui.open('dex', id), { id: 'dex', kind: 'quiet', off: seen ? null : '图鉴上还没有它' }))];
  }
  draw(); return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});

// ───── 总览 ─────
registerPanel('loadout', (c) => {
  const P = c.progress, TEMPER: string[] = ['攻', '守', '巧', '运']; let open = '', grp = ''; c.title('行装', '同一根竿，换一身打法');
  const draw = () => { const top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop); c.body.replaceChildren(h('div.cols.lo', null, h('div.scroll', null, left()), h('div.scroll', null, right()))); c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); refocus(c); };
  const schoolsOf = (p: Preset) => Object.entries(schoolPoints(p.nodes)).sort((a, b) => b[1]! - a[1]!) as [SchoolId, number][];
  const go = (id: 'gear' | 'school' | 'soul' | 'pond', arg?: unknown) => () => c.ui.open(id, arg);
  function left(): Kid {
    const s = P.s, p = presetOf(s), L = P.loadout(), sc = schoolsOf(p);
    return [h('div.lo-p', null, s.presets.map((x, i) => { const top = schoolsOf(x).slice(0, 2); return h('button', { class: i === s.preset ? 'on' : '', 'data-f': 'pre' + i, 'data-first': i === s.preset, onclick: () => { if (i === s.preset) void rename(); else if (c.run({ c: 'preset', i })) draw(); } }, h('b', null, x.name || `方案${roman(i + 1)}`), h('small', null, top.length ? top.map(([k, n]) => h('span', { style: { color: schoolInk(k) } }, `${schoolName(k)} ${n}`)) : '还空着'), i === s.preset && icon('gear')); })),
      h('div.lo-g', null, (['rod', 'reel', 'line', 'hook'] as const).map((k) => { const d = registry.gear.get(p.gear[k]!)!, g = s.gear[d.id], t = Math.max(effTier(d), g?.forge ?? 0); return tip(h('button', { 'data-f': 'g-' + k, onclick: go('gear', k) }, gearArt(d, t, 40), h('span', null, h('small', null, GEAR_NAME[k]), h('b', null, d.name, !!g?.plus && h('em', null, `+${g.plus}`))), h('small.tn', null, tierText(t))), d.trait ? `器性[${d.trait.name}]\n${d.trait.desc(traitLv(d, t) || 1)}` : d.desc); })),
      h('button.lo-b', { 'data-f': 'bait', onclick: baits }, icon('bait'), h('span', null, h('small', null, '饵'), h('b', null, p.bait ? registry.baits.get(p.bait)?.name ?? '' : '空钩')), h('small.tn', null, p.bait && !registry.baits.get(p.bait)?.reusable ? `剩 ${s.baits[p.bait] ?? 0}` : '')),
      h('span.lab', null, sc.length ? '技能' : '技能　还没拜师'), h('div.lo-k', null, [...L.actives.map((a) => ({ d: a.def, lv: a.lv, u: false })), ...(L.ult ? [{ d: L.ult.def, lv: L.ult.lv, u: true }] : [])].map(({ d, lv, u }) => tip(h('button', { 'data-f': 'k-' + d.id, style: { '--sc': schoolInk(d.school) }, onclick: go('school', d.id) }, h('i', { class: u ? 'u' : '' }, d.name[0]!), h('span', null, d.name)), d.desc(lv))), h('button.add', { 'data-f': 'to-school', onclick: go('school') }, h('i', null, icon('book')), h('span', null, '翻谱'))),
      p.bond && registry.bonds.get(p.bond) && h('p.lo-n', null, h('b', null, `共鸣　${registry.bonds.get(p.bond)!.name}`), registry.bonds.get(p.bond)!.desc(bondRank(p.bond, schoolPoints(p.nodes)) || 1)), p.hearts.filter((x) => x && registry.passives.get(x)).map((x) => h('p.lo-n', null, h('b', null, `心法　${registry.passives.get(x!)!.name}`), registry.passives.get(x!)!.desc(1))),
      h('span.lab', null, '鱼魄'), h('div.lo-s', null, SLOT_LV.souls.map((n, i) => { const id = p.souls[i], ok = s.lv >= n, e = h('button', { class: ok ? '' : 'shut', 'data-f': 'so' + i, onclick: ok ? go('soul', id ?? i) : () => c.toast(`${n} 级开这一位`, 'bad') }, id && ok ? [pic(c, id, 62, 32), h('small', null, SOULS[id]!.name)] : [h('i', null, ok ? '＋' : ''), h('small', null, ok ? '空着' : `${n}级`)]); return id && ok ? tip(e, `[${SOULS[id]!.name}]\n${SOULS[id]!.desc(P.soulRank(id) || 1)}`) : e; })),
      h('span.lab', null, '同行的鱼'), h('div.lo-s.m', null, SLOT_LV.companions.map((n, i) => { const f = s.pond.find((x) => x.uid === p.companions[i]), ok = s.lv >= n; return h('button', { class: ok ? '' : 'shut', 'data-f': 'co' + i, onclick: () => (ok ? mates(i) : c.toast(`${n} 级能多带一条`, 'bad')) }, f && ok ? [pic(c, f.sp, 62, 32, { gold: f.gold }), h('small', null, `${nameOf(f.sp)} ${f.lv}级`)] : [h('i', null, ok ? '＋' : ''), h('small', null, ok ? '空着' : `${n}级`)]); }))];
  }
  const mates = (i: number) => pop(c, '带谁出海', (shut) => { const s = P.s, cur = presetOf(s).companions[i]; return [...(cur ? [h('button.row', { 'data-f': 'mx', onclick: () => { shut(); if (c.run({ c: 'slot', kind: 'companion', i, id: null })) draw(); } }, h('div.lead', null, icon('close')), h('div', null, h('div.nm', null, '让它歇着')), h('div.rt'))] : []), ...(s.pond.length ? s.pond.map((f: FishInstance & { lv: number }) => { const off = P.can({ c: 'slot', kind: 'companion', i, id: f.uid }); return h('button.row', { class: `${off ? 'no' : ''} ${f.uid === cur ? 'on' : ''}`, 'data-f': 'mt' + f.uid, onclick: () => { if (off) { c.toast(off, 'bad'); return; } shut(); if (c.run({ c: 'slot', kind: 'companion', i, id: f.uid })) draw(); } }, h('div.lead', null, pic(c, f.sp, 60, 34, { gold: f.gold })), h('div', null, h('div.nm', null, nameOf(f.sp)), h('div.nt', null, lenText(f.len))), h('div.rt', null, `${f.lv} 级`)); }) : [blank('塘里还没有鱼。钓到喜欢的，在鱼市「放进鱼塘」')])]; });
  const baits = () => pop(c, '换饵', (shut) => { const s = P.s, cur = presetOf(s).bait; return [h('button.row', { class: cur ? '' : 'on', 'data-f': 'b0', onclick: () => { shut(); if (c.run({ c: 'bait', id: null })) draw(); } }, h('div.lead', null), h('div', null, h('div.nm', null, '空钩'), h('div.nt', null, '愿者上钩。愿者不多')), h('div.rt')), ...[...registry.baits.values()].filter((b) => s.baits[b.id]).sort((a, b) => b.tier - a.tier).map((b) => h('button.row', { class: cur === b.id ? 'on' : '', 'data-f': 'b-' + b.id, onclick: () => { shut(); if (c.run({ c: 'bait', id: b.id })) draw(); } }, h('div.lead', null, icon('bait')), h('div', null, h('div.nm', null, b.name, b.size && h('small.dim', null, `钓 ${b.size[0]} 到 ${b.size[1]} 阶`)), h('div.nt', null, b.desc)), h('div.rt', null, b.reusable ? '用不完' : String(s.baits[b.id]))))]; });
  async function rename() {
    const i = P.s.preset, box = h('input.lo-i', { value: P.s.presets[i]!.name, maxlength: 8, 'aria-label': '方案名' }) as HTMLInputElement, ok = () => { const name = box.value.trim(); shut(); if (name && name !== P.s.presets[i]!.name && c.run({ c: 'presetName', i, name })) draw(); };
    const shut = pop(c, '这套叫什么', () => [box, h('div.flt', { style: { marginTop: '1rem' } }, ['走江湖', '磨老头', '雨天用', '钓大的', '省弦', '带孩子'].map((n) => h('button', { 'data-f': 'nm' + n, onclick: () => { box.value = n; } }, n))), h('div.btns', null, btn('就叫这个', ok, { kind: 'main', id: 'okn' }))]); box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') ok(); if (e.key === 'Escape') shut(); }); setTimeout(() => box.select(), 60);
  }
  /** 右栏：面板数值。点一行看来源，底下跟别的方案对照 */
  function right(): Kid {
    const s = P.s, L = P.loadout(), lines = explain(L), groups: string[] = [...new Set(lines.map((l) => STAT_GRP(l.key) as string))].sort((a, b) => TEMPER.indexOf(a) - TEMPER.indexOf(b)); if (grp && !groups.includes(grp)) grp = '';
    const others = s.presets.map((p, i) => ({ p, i })).filter(({ p, i }) => i !== s.preset && (Object.keys(p.nodes).length || p.souls.some(Boolean)));
    return [h('div.lo-h', null, h('div', null, h('small', null, '装备阶'), h('b.n', null, L.gear.toFixed(2))), h('div', null, h('small', null, '弦韧'), h('b.n', null, String(Math.round(L.stats.lineHp)))), h('div', null, h('small', null, '伤害'), h('b.n', null, `${Math.round(L.stats.power * 100)}%`)), h('div', null, h('small', null, '得劲'), h('b.n', null, `${Math.round((L.stats.jinGain ?? 1) * 100)}%`))),
      h('p.dim', null, '只列跟白板不一样的。点一行，看这点属性从哪来。'), filter([['', '全部'], ...groups.map((g) => [g, g] as [string, string])], grp, (v) => { grp = v; draw(); }),
      h('div.lo-x', null, lines.filter((l) => !grp || STAT_GRP(l.key) === grp).map((l) => h('button', { class: open === l.key ? 'on' : '', 'data-f': 'x-' + l.key, 'aria-expanded': String(open === l.key), onclick: () => { open = open === l.key ? '' : l.key; draw(); } }, h('span', null, l.name), h('i', null, h('u', { style: barOf(l.value, l.base) })), h('b.n', { class: l.dir > 0 ? 'delta-up' : l.dir < 0 ? 'delta-dn' : '' }, l.text), open === l.key && h('div.src', null, h('p', null, l.tip), l.parts.map((q) => h('div', null, h('span', null, q.name, h('small', null, KIND[q.kind] ?? '')), h('span.n', null, q.text))))))),
      others.length > 0 && [h('span.lab', null, '换一套会变什么'), others.map(({ p, i }) => h('button.lo-c', { 'data-f': 'cmp' + i, onclick: () => { if (c.run({ c: 'preset', i })) draw(); } }, h('b', null, p.name || `方案${roman(i + 1)}`), diffLine(diff(L, trial(c, (x) => { x.preset = i; })), 5)))]];
  }
  c.foot.replaceChildren(btn('鱼魄', go('soul'), { icon: 'pearl' }), btn('斫琴铺', go('gear'), { icon: 'gear' }), btn('谱', go('school'), { icon: 'book', kind: 'main' }));
  draw(); if ((c.arg as { slot?: string } | undefined)?.slot === 'bait') setTimeout(baits, 0); return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});
const KIND: Record<string, string> = { gear: '装备', temper: '淬炼', bait: '饵', soul: '鱼魄', school: '谱', alt: '谱', heart: '心法', bond: '共鸣', trait: '器性', boon: '归岛与杂项', ship: '船' };
const STAT_GRP = (k: StatKey) => STAT_INFO[k].group;
const barOf = (v: number, b: number) => { const f = Math.max(-1, Math.min(1, b ? (v - b) / Math.abs(b) : v)); return { left: `${f < 0 ? 50 + f * 50 : 50}%`, width: `${Math.abs(f) * 50}%` }; };
