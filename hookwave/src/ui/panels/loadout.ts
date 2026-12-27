// Loadout：上面挂着整根竿，每一件的牌子就在它真实的位置上；下面是打开的航空箱，技能、采样、伙伴各躺各的槽。
import type { SchoolId } from '../../core/types';
import type { FishInstance, StatKey } from '../../sim/fight/api';
import type { Preset } from '../../sim/build/api';
import { SLOT_LV } from '../../sim/build/api';
import { STAT_INFO, bondRank, explain, registry, schoolPoints, traitLv } from '../../sim/build';
import { SOULS } from '../../data/souls';
import { SPECIES_MAP } from '../../data/species';
import { T, t } from '../../i18n';
import { h, lenText, num, pctText } from '../dom';
import { blank, btn, iconBtn, rich, row, rows, tip } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { skillIcon } from '../hud-skill';
import { icon } from '../icons';
import { type Kid, GEAR_NAME, diff, diffLine, filter, pic, pop, popKey, presetOf, redraw, schoolInk, schoolName, tierText, trial, refocus } from './shared';
import { RIG_H, RIG_W, SPOT } from './gear-art';
import { baitArt } from './stock-art';
import { SLOTS, bestBtn, gearName, rigStage, tierOf } from './gear';
import './loadout.css';

const nameOf = (sp: string) => SPECIES_MAP.get(sp)?.name ?? sp;
export const baitSize = (z: readonly [number, number]) => (z[0] === z[1] ? tierText(z[0]) : T`Tier ${z[0]}–${z[1]} fish`);
registerPanel('loadout', (c) => {
  const P = c.progress; c.title(t('Loadout'), t('One rod, five ways to play it')); const stage = rigStage();
  /** 矮屏的页头放不下五个名字：只写正在用的那套，其余写号码 */
  const isThin = () => !!document.querySelector('.bp-phone, .bp-small'), setups = () => { const thin = isThin(); return P.s.presets.map((x, i) => ({ id: String(i), name: thin && i !== P.s.preset ? String(i + 1) : x.name || T`Setup ${i + 1}` })); };
  const schoolsOf = (p: Preset) => Object.entries(schoolPoints(p.nodes)).filter((x) => x[1]).sort((a, b) => b[1]! - a[1]!) as [SchoolId, number][];
  const go = (id: 'gear' | 'school' | 'soul', arg?: unknown) => () => c.ui.open(id, arg);
  const draw = () => { redraw(c, h('div.lo', null, wall(), kase())); c.foot.replaceChildren(btn(t('All stats'), () => sheet(), { id: 'stats', icon: 'sort' }), bestBtn(c, draw)); refocus(c); };

  function wall() {
    const s = P.s, p = presetOf(s), g = p.gear, of = (k: keyof typeof g) => registry.gear.get(g[k])!; stage.to({ rod: of('rod'), reel: of('reel'), line: of('line'), hook: of('hook') }, null);
    const tag = (k: (typeof SLOTS)[number]) => { const d = of(k), e = h('button', { class: `lo-tag t-${k}`, 'data-f': 'g-' + k, 'data-first': k === 'rod', style: { left: `${SPOT[k][0] * 100}%` }, onclick: go('gear', k) }, h('small', null, GEAR_NAME[k], ' ', h('i.n', null, tierText(tierOf(P, d)))), h('b.nm', null, gearName(P, d))); return tip(e, d.trait ? `[${d.trait.name}] ${d.trait.desc(traitLv(d, tierOf(P, d)) || 1)}` : d.desc); };
    const b = p.bait ? registry.baits.get(p.bait) : null, L = P.loadout(), big: [string, string][] = [[t('Gear tier'), L.gear.toFixed(1)], [t('{line} Line'), String(Math.round(L.stats.lineHp))], [t('Damage|~stat'), pctText(L.stats.power)]];
    return h('div.lo-w', null, h('div.lo-g', { style: { '--ar': `${RIG_W} / ${RIG_H}` } }, stage.el, SLOTS.map(tag)), h('dl.lo-n', null, big.map(([a, v]) => h('div', null, h('dt', null, rich(a)), h('dd.tt', null, v)))),
      h('button.lo-bait', { 'data-f': 'bait', onclick: baits }, baitArt(p.bait), h('span', null, h('small', null, t('Bait')), h('b.nm', null, b?.name ?? t('Bare hook'))), b && !b.reusable && h('b.n.lo-ct', null, `×${num(s.baits[b.id] ?? 0)}`)));
  }
  /** 航空箱：海绵里挖好的槽 */
  function kase() {
    const s = P.s, p = presetOf(s), L = P.loadout(), sc = schoolsOf(p), slot = (o: { id: string; art: Kid; name?: string; on: () => void; col?: string; cls?: string; tip?: string }) => { const e = h('button', { class: `lo-s ${o.cls ?? ''}`, 'data-f': o.id, style: o.col ? { '--sc': o.col } : undefined, onclick: o.on }, h('i', null, o.art), o.name && h('span', null, o.name)); return o.tip ? tip(e, o.tip) : e; };
    const shut = (n: number, id: string) => slot({ id, art: icon('lock'), name: T`Level ${n}`, cls: 'shut', on: () => c.toast(T`Opens at level ${n}`, 'bad') });
    const skills = [...SLOT_LV.actives.map((n, i) => { const a = p.actives[i], d = a ? registry.actives.get(a) : null, x = L.actives.find((q) => q.def.id === a); return s.lv < n ? shut(n, 'k' + i) : d ? slot({ id: 'k' + i, art: skillIcon(d), name: d.name, col: schoolInk(d.school), on: go('school', d.id), tip: `[${d.name}] ${d.desc(x?.lv ?? 1)}` }) : slot({ id: 'k' + i, art: icon('plus'), cls: 'empty', on: go('school') }); }),
      s.lv < SLOT_LV.ult ? shut(SLOT_LV.ult, 'ult') : p.ult && registry.actives.get(p.ult) ? slot({ id: 'ult', art: skillIcon(registry.actives.get(p.ult)!), name: registry.actives.get(p.ult)!.name, cls: 'ult', col: schoolInk(registry.actives.get(p.ult)!.school), on: go('school', p.ult), tip: `[${registry.actives.get(p.ult)!.name}] ${registry.actives.get(p.ult)!.desc(L.ult?.lv ?? 1)}` }) : slot({ id: 'ult', art: icon('drop'), cls: 'empty ult', name: t('The Drop'), on: go('school') })];
    const notes = [...p.hearts.filter((x): x is string => !!x && registry.passives.has(x)).map((x) => { const d = registry.passives.get(x)!; return tip(h('button.lo-c', { 'data-f': 'h-' + x, onclick: go('school', x) }, h('small', null, t('Core|~style')), h('b', null, d.name)), `[${d.name}] ${d.desc(1)}`); }), p.bond && registry.bonds.get(p.bond) && tip(h('button.lo-c', { 'data-f': 'bond', onclick: go('school', 'bond') }, h('small', null, t('Mashup')), h('b', null, registry.bonds.get(p.bond)!.name)), `[${registry.bonds.get(p.bond)!.name}] ${registry.bonds.get(p.bond)!.desc(bondRank(p.bond, schoolPoints(p.nodes)) || 1)}`)];
    return h('div.lo-k', null,
      h('section.a', null, h('h3.lb', null, t('Skills'), h('span', null, sc.slice(0, 3).map(([k, n]) => h('span.lo-y', { style: { '--sc': schoolInk(k) } }, icon(k), schoolName(k), h('b.n', null, String(n)))))), h('div.lo-r', null, skills), h('div.lo-cs', null, notes)),
      h('section.b', null, h('h3.lb', null, t('Samples')), h('div.lo-r', null, SLOT_LV.souls.map((n, i) => { const id = p.souls[i]; return s.lv < n ? shut(n, 'so' + i) : id ? slot({ id: 'so' + i, art: pic(c, id, 84, 44), name: SOULS[id]!.name, on: go('soul', id), tip: `[${SOULS[id]!.name}] ${SOULS[id]!.desc(P.soulRank(id) || 1)}` }) : slot({ id: 'so' + i, art: icon('plus'), cls: 'empty', on: go('soul', i) }); }))),
      h('section.c', null, h('h3.lb', null, t('Bandmates')), h('div.lo-r', null, SLOT_LV.companions.map((n, i) => { const f = s.pond.find((x) => x.uid === p.companions[i]); return s.lv < n ? shut(n, 'co' + i) : f ? slot({ id: 'co' + i, art: pic(c, f.sp, 84, 44, { gold: f.gold }), name: nameOf(f.sp), on: () => mates(i) }) : slot({ id: 'co' + i, art: icon('plus'), cls: 'empty', on: () => mates(i) }); }))));
  }
  const mates = (i: number) => pop(c, t('Who comes along?'), (shut) => { const s = P.s, cur = presetOf(s).companions[i]; return rows(cur && row({ id: 'mx', lead: icon('close'), name: t('Leave this spot empty'), pick: () => { shut(); if (c.run({ c: 'slot', kind: 'companion', i, id: null })) draw(); } }), s.pond.length ? s.pond.map((f: FishInstance & { lv: number }) => row({ id: 'mt' + f.uid, on: f.uid === cur, off: P.can({ c: 'slot', kind: 'companion', i, id: f.uid }), lead: pic(c, f.sp, 72, 40, { gold: f.gold }), name: nameOf(f.sp), note: lenText(f.len), right: T`Lv ${f.lv}`, pick: () => { shut(); if (c.run({ c: 'slot', kind: 'companion', i, id: f.uid })) draw(); } })) : blank(t('Your Aquarium is empty. At the market, keep a fish you like instead of selling it.'))); }, t('Fish from your Aquarium play along in a fight'));
  const baits = () => pop(c, t('Change bait'), (shut) => { const s = P.s, cur = presetOf(s).bait; return rows(row({ id: 'b0', on: !cur, lead: baitArt(null), name: t('Bare hook'), note: t('Some fish respect the honesty. Not many.'), pick: () => { shut(); if (c.run({ c: 'bait', id: null })) draw(); } }), [...registry.baits.values()].filter((b) => s.baits[b.id]).sort((a, b) => b.tier - a.tier).map((b) => row({ id: 'b-' + b.id, on: cur === b.id, lead: baitArt(b.id), name: b.name, note: [b.size && h('b', null, baitSize(b.size), ' '), b.desc], right: b.reusable ? t('Never runs out') : `×${num(s.baits[b.id]!)}`, pick: () => { shut(); if (c.run({ c: 'bait', id: b.id })) draw(); } }))); });
  function rename() {
    const i = P.s.preset, box = h('input.lo-i', { value: P.s.presets[i]!.name, maxlength: 14, 'aria-label': t('Setup name') }) as HTMLInputElement, ok = () => { const name = box.value.trim(); shut(); if (name && name !== P.s.presets[i]!.name && c.run({ c: 'presetName', i, name })) { tabs(); } };
    const shut = pop(c, t('Name this setup'), () => [box, h('div.lo-id', null, [t('Everyday|~setup'), t('Rainy day|~setup'), t('Big fish|~setup'), t('Long fights|~setup'), t('Quick trips|~setup')].map((n) => h('button', { 'data-f': 'nm' + n, onclick: () => { box.value = n; } }, n))), btn(t('Save name'), ok, { kind: 'main', id: 'okn' })]); box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') ok(); if (e.key === 'Escape') shut(); }); setTimeout(() => box.select(), 60);
  }
  /** 全部数值：点一行看它从哪来；下面跟别的方案对照 */
  function sheet() {
    let open = '', grp = '';
    pop(c, t('All stats'), (shut) => { const box = h('div.lo-x'), paint = () => {
      const s = P.s, L = P.loadout(), lines = explain(L), groups = [...new Set(lines.map((l) => STAT_INFO[l.key as StatKey].group as string))], others = s.presets.map((p, i) => ({ p, i })).filter(({ p, i }) => i !== s.preset && (Object.keys(p.nodes).length || p.souls.some(Boolean)));
      box.replaceChildren(filter([['', t('All|~filter')], ...groups.map((g) => [g, g] as [string, string])], grp, (v) => { grp = v; paint(); }),
        ...lines.filter((l) => !grp || STAT_INFO[l.key as StatKey].group === grp).map((l) => h('button.lo-l', { class: open === l.key ? 'on' : '', 'data-f': 'x-' + l.key, 'aria-expanded': String(open === l.key), onclick: () => { open = open === l.key ? '' : l.key; paint(); } }, h('span', null, l.name), h('b.n', { class: l.dir > 0 ? 'delta-up' : l.dir < 0 ? 'delta-dn' : '' }, l.text), open === l.key && h('div', null, h('p', null, rich(l.tip)), l.parts.map((q) => h('p', null, h('span', null, q.name), h('b.n', null, q.text)))))),
        ...(others.length ? [h('h3.lb', null, t('If you switch to')), ...others.map(({ p, i }) => row({ id: 'cmp' + i, name: p.name || T`Setup ${i + 1}`, note: diffLine(diff(L, trial(c, (x) => { x.preset = i; })), 4), pick: () => { shut(); if (c.run({ c: 'preset', i })) tabs(); } }))] : []));
    }; paint(); return box; }, t('Tap a number to see where it comes from'));
  }
  const tabs = () => { c.tabs(setups(), (id) => { const i = Number(id); if (i !== P.s.preset) { c.run({ c: 'preset', i }); if (isThin()) { tabs(); return; } } draw(); }, String(P.s.preset)); c.root.querySelector('.p-tabs')!.append(iconBtn('edit', t('Rename this setup'), rename), iconBtn('camera', t('Tour pass'), () => c.ui.open('look'))); };
  tabs(); if ((c.arg as { slot?: string } | undefined)?.slot === 'bait') setTimeout(baits, 0); return { size: 'free', veil: 0, refresh: draw, key: (k) => popKey(c, k) };
});
