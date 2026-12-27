// Styles：一张八轨调音台。每派一条通道，推子就是投了几点，推子推过哪条线，哪一排旋钮就通电；顶上的跳线是两派之间的 Mashup。
// 另两页：Mashups 是接线板近景，Riffs 是步进音序器。第一次来先看三选一的大卡（school-pick.ts）。
import type { SchoolId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import type { ActiveSkill, Passive, SongDef } from '../../sim/fight/api';
import type { SkillNode } from '../../sim/build/api';
import { SLOT_LV } from '../../sim/build/api';
import type { Cmd } from '../../sim/progress/api';
import { BOND_NEED, NODES, PLANS, bondId, bondRank, nodeCost, registry, schoolPoints, songsFor } from '../../sim/build';
import { RES } from '../../data/schools/_kit';
import { P as plural, T, t } from '../../i18n';
import { h, svg, wait } from '../dom';
import { blank, btn, chip, gl, iconBtn, meter, rich, row, rows, tip } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { skillIcon } from '../hud-skill';
import { icon } from '../icons';
import { pickView } from './school-pick';
import { type Kid, change, diff, diffList, pop, popKey, presetOf, real, redraw, roman, schoolInk, schoolName, trial, refocus } from './shared';
import './school.css';

const KIND = { active: t('Skill|~style'), passive: t('Always on|~style'), heart: t('Core|~style'), ult: t('The Drop') } as const;
/** 各排通电所需点数，末尾是满推 */
const GATE = [0, 3, 6, 9, 14, 36];
const ACT = ['reel', 'give', 'lean', 'strike', 'off'] as const;
const defOf = (id: string): ActiveSkill | Passive => registry.actives.get(id) ?? registry.passives.get(id)!;
const bondOf = (id: string) => registry.bonds.get(id), pairOf = (id: string) => ([] as SchoolId[]).concat(bondOf(id)?.school ?? []);
const costOf = (d: ActiveSkill | Passive) => ('cost' in d ? [d.charges ? plural(d.charges, '{0} use a fight', '{0} uses a fight') : T`${d.cost} {hype}`, !d.charges && T`${d.cd} s to recharge`].filter((x): x is string => !!x) : []);
/** 点数 → 推子高度 0~5，过整数就是那一排通电 */
export const level = (n: number) => { let i = 0; while (i < 4 && n >= GATE[i + 1]!) i++; return i + Math.min(1, (n - GATE[i]!) / (GATE[i + 1]! - GATE[i]!)); };
const NS = 'http://www.w3.org/2000/svg';
let last: { tab: string; s: SchoolId | ''; sel: Partial<Record<string, string | null>> } = { tab: '', s: '', sel: {} };
/** Riff 的五条道：什么算一个音 */
const LANE = [[t('REEL|~action'), t('One press, or hold 0.9 s')], [t('GIVE|~action'), t('One press, or hold 0.9 s')], [t('LEAN|~action'), t('One big lean')], [t('STRIKE|~action'), t('Every strike')], [t('HANDS OFF|~action'), t('Half a second')]] as const;

/** 一根跳线：两头插头，中间垂下去 */
function cable(a: [number, number], b: [number, number], ca: string, cb: string, sag: number, w: number, id: string) {
  const d = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}C${a[0].toFixed(1)} ${(a[1] + sag).toFixed(1)} ${b[0].toFixed(1)} ${(b[1] + sag).toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`, g = document.createElementNS(NS, 'g');
  g.innerHTML = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${a[0]}" y1="0" x2="${b[0] + 0.1}" y2="0"><stop offset=".12" stop-color="${ca}"/><stop offset=".88" stop-color="${cb}"/></linearGradient></defs><path d="${d}" fill="none" stroke="var(--ink)" stroke-width="${w + 5}" stroke-linecap="round" opacity=".7"/><path d="${d}" fill="none" stroke="url(#${id})" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${Math.max(1, w * 0.18)}" stroke-linecap="round" opacity=".4" transform="translate(-${w * 0.16} -${w * 0.16})"/>${[[a, ca], [b, cb]].map(([p, c]) => { const [x, y] = p as [number, number]; return `<circle cx="${x}" cy="${y}" r="${w * 1.15}" fill="var(--foam)"/><circle cx="${x}" cy="${y}" r="${w * 0.7}" fill="${c as string}"/>`; }).join('')}`; return g;
}

registerPanel('school', (c) => {
  const P = c.progress, pre = () => presetOf(P.s), pts = () => schoolPoints(pre().nodes), arg = typeof c.arg === 'string' ? c.arg : '', an = NODES.get(arg); let tab = '', cur: SchoolId, sel: string | null = null, route = -1, said = '', bondA: SchoolId | null = null, songRun = 0, after: (() => void) | null = null;
  const best = () => { const p = pts(); return SCHOOLS.slice().sort((a, b) => (p[b] ?? 0) - (p[a] ?? 0))[0]!; };
  cur = an?.school ?? ((SCHOOLS as string[]).includes(arg) ? (arg as SchoolId) : last.s || best()); if (an) last.sel[cur] = an.id; sel = last.sel[cur] ?? null;
  c.title(t('Styles'), t('How you fight. Mix two of them.'));
  /** 小屏一次只看一样：先是整排推子，点一轨才进去看旋钮，返回键退回来 */
  const slim = () => c.ui.root.matches('.bp-phone, .bp-small'); let one = !!an || (SCHOOLS as string[]).includes(arg);
  const run = (x: Cmd, note = '') => { if (!c.run(x)) return false; said = note; draw(); return true; };
  const draw = () => { redraw(c, h('div.mx', { class: 'p-' + tab }, tab === 'bond' ? bonds() : tab === 'song' ? songs() : desk())); foot(); requestAnimationFrame(() => after?.()); refocus(c); };

  // ───── 装配 ─────
  const slots = () => { const p = pre(), lv = P.s.lv; return [...SLOT_LV.actives.map((need, i) => ({ kind: 'active' as const, i, need, id: p.actives[i] ?? null })), { kind: 'ult' as const, i: 0, need: SLOT_LV.ult, id: p.ult }, ...SLOT_LV.hearts.map((need, i) => ({ kind: 'heart' as const, i, need, id: p.hearts[i] ?? null })), { kind: 'bond' as const, i: 0, need: SLOT_LV.bond, id: p.bond }].map((x) => ({ ...x, open: lv >= x.need })); };
  type Slot = ReturnType<typeof slots>[number]; const find = (id: string) => slots().find((s) => s.id === id), glyph = (id: string) => { const n = NODES.get(id), d = registry.actives.get(id); return d ? skillIcon(d) : icon(n ? (n.kind === 'heart' ? 'star' : n.school) : 'mixer'); };
  const put = (s: Slot, id: string | null) => run({ c: 'slot', kind: s.kind, i: s.i, id }, id ? t('Plugged in.') : '');
  /** 装上：有空格就进空格，满了让人挑替谁 */
  const equip = (id: string, kind: Slot['kind']) => {
    const all = slots().filter((s) => s.kind === kind && s.open), free = all.find((s) => !s.id); if (!all.length) { const s = slots().find((x) => x.kind === kind)!; c.run({ c: 'slot', kind, i: s.i, id }); return; }
    if (free || all.length === 1) { put(free ?? all[0]!, id); return; } pop(c, t('Swap out which one?'), (shut) => rows(all.map((s) => row({ id: 'rep' + s.i, lead: glyph(s.id!), name: defOf(s.id!).name, note: defOf(s.id!).desc(pre().nodes[s.id!] ?? 1), pick: () => { shut(); put(s, id); } }))));
  };
  const openStyle = (s: SchoolId, node: string | null = last.sel[s] ?? null) => { const was = tab; cur = last.s = s; sel = node; last.sel[s] = node; route = -1; said = ''; one = true; if (was !== 'desk') c.root.querySelector<HTMLElement>('[data-f="tab-desk"]')?.click(); else draw(); };
  const pick = (s: Slot) => {
    if (!s.open) { c.toast(T`Opens at level ${s.need}`, 'bad'); return; } if (s.kind === 'bond') { c.root.querySelector<HTMLElement>('[data-f="tab-bond"]')?.click(); return; } if (s.id) { openStyle(NODES.get(s.id)!.school, s.id); return; }
    const have = Object.keys(pre().nodes).filter((id) => NODES.get(id)?.kind === s.kind && !find(id)); if (!have.length) { c.toast(s.kind === 'active' ? t('No spare Skill yet. Learn one first.') : s.kind === 'heart' ? t('No Core yet. It is the square button in the middle of each Style.') : t('No Drop yet. It is the big round button near the top of each Style.'), 'info'); return; }
    pop(c, s.kind === 'active' ? t('Pick a Skill') : s.kind === 'heart' ? t('Pick a Core') : t('Pick a Drop'), (shut) => rows(have.map((id) => row({ id: 'pk' + id, col: schoolInk(NODES.get(id)!.school), lead: glyph(id), name: defOf(id).name, note: defOf(id).desc(pre().nodes[id]!), pick: () => { shut(); put(s, id); } }))));
  };
  const dock = () => h('div.mx-dk.foot-l', null, slots().map((s) => { const n = s.id ? NODES.get(s.id) : null, e = h('button', { class: `${s.kind} ${s.open ? '' : 'shut'} ${s.id && s.id === sel ? 'cur' : ''} ${s.id ? 'has' : ''}`, 'data-f': `slot-${s.kind}${s.i}`, 'aria-label': s.id ? (defOf(s.id) ?? bondOf(s.id))?.name : KIND[s.kind as 'active'] ?? t('Mashup'), style: s.id ? { '--sc': schoolInk(n?.school ?? pairOf(s.id)[0]!), '--sd': schoolInk(pairOf(s.id)[1] ?? n?.school ?? 'heavy') } : undefined, onclick: () => pick(s) }, !s.open ? icon('lock') : s.id ? glyph(s.id) : icon({ active: 'plus', ult: 'drop', heart: 'star', bond: 'mixer' }[s.kind]));
    return s.id ? tip(e, `[${(defOf(s.id) ?? bondOf(s.id)!).name}] ${s.kind === 'bond' ? bondOf(s.id)!.desc(bondRank(s.id, pts()) || 1) : defOf(s.id).desc(pre().nodes[s.id] ?? 1)}`) : e; }));
  /** 按这一派的推荐次序把余点花掉，学到的技能顺手装上 */
  function fill(s: SchoolId) {
    const steps = PLANS[s].steps; let k = 0;
    for (let again = true; again && k < 80; ) { again = false; for (const [id, to] of steps) { const now = pre().nodes[id] ?? 0, n = NODES.get(id)!; if (nodeCost(now) >= nodeCost(to)) continue; const x: Cmd = { c: 'learn', node: id, ...(n.kind === 'active' && now === 2 ? { variant: to as 3 | 4 } : {}) }; if (P.can(x)) continue; c.run(x); k++; again = true; break; } }
    if (!k) { c.toast(P.can({ c: 'learn', node: registry.schools.get(s)!.nodes[0]!.id }) ?? t('Nothing left to learn here'), 'info'); return 0; }
    for (const sl of slots()) if (sl.open && !sl.id && sl.kind !== 'bond') { const id = [...PLANS[s].act, ...Object.keys(pre().nodes)].find((x) => pre().nodes[x] && NODES.get(x)?.kind === sl.kind && !find(x)); if (id) c.run({ c: 'slot', kind: sl.kind, i: sl.i, id }); }
    said = plural(k, '{0} point placed. You can always move it.', '{0} points placed. You can always move them.'); c.string.pluck(0.5, 1.4); return k;
  }
  async function wash() { const mine = pts(), one = mine[cur] && Object.values(mine).filter(Boolean).length > 1; if (await c.confirm({ title: one ? T`Reset ${schoolName(cur)}?` : t('Reset every point?'), text: one ? T`All ${mine[cur] ?? 0} points come back. Your other Styles stay as they are.` : t('Every point comes back and your Skills are unplugged. It costs nothing at a harbor.'), ok: t('Reset|~points') })) run({ c: 'respec', ...(one ? { school: cur } : {}) }, t('All points are back.')); }
  function foot() {
    if (tab === 'desk') {
      const x = sel && (one || !slim()) ? NODES.get(sel) : null, lv = x ? pre().nodes[x.id] ?? 0 : 0, full = x ? nodeCost(lv) >= x.max : true, two = x?.kind === 'active' && lv >= 2, kind = x && x.kind !== 'passive' ? (x.kind as Slot['kind']) : null, slot = x && find(x.id), left = P.points().total - P.points().used;
      c.foot.replaceChildren(...real(dock(), kind && lv > 0 && (slot ? btn(t('Unplug'), () => put(slot, null), { id: 'unequip' }) : btn(t('Plug in'), () => equip(x!.id, kind), { id: 'equip', kind: full || two ? 'main' : 'line' })),
        x && !full && !two ? btn(lv ? T`Raise to ${roman(lv + 1)}` : t('Learn|~skill'), () => { if (run({ c: 'learn', node: x.id }, '')) { c.string.pluck(0.5, 1.4); autoEquip(x); } }, { kind: 'main', id: 'learn', off: P.can({ c: 'learn', node: x.id }), note: t('1 point') }) : !x && left > 0 ? btn(t('Fill for me'), () => { if (fill(cur)) draw(); }, { kind: 'main', id: 'plan' }) : null)); return;
    }
    if (tab === 'bond') { const id = sel!, on = pre().bond === id; c.foot.replaceChildren(dock(), on ? btn(t('Unplug'), () => run({ c: 'slot', kind: 'bond', i: 0, id: null }), { id: 'bond-x' }) : btn(t('Plug in'), () => { if (run({ c: 'slot', kind: 'bond', i: 0, id })) c.string.pluck(0.5, 1.6); }, { id: 'bond-x', kind: 'main', off: P.can({ c: 'slot', kind: 'bond', i: 0, id }) })); return; }
    c.foot.replaceChildren(dock());
  }
  /** 新学的技能有空格就直接装上，少一步 */
  const autoEquip = (x: SkillNode) => { if (x.kind === 'passive' || find(x.id)) return; const s = slots().find((q) => q.kind === x.kind && q.open && !q.id); if (s) { c.run({ c: 'slot', kind: s.kind, i: s.i, id: x.id }); said = t('Learned, and plugged in for you.'); draw(); } };

  // ───── 调音台 ─────
  function desk() {
    const p = pts(), { total, used } = P.points(), left = total - used, thin = slim(); after = wires; if (thin && one) return track(cur, p[cur] ?? 0);
    return [h('div.mx-pb', null, svg('<svg class="mx-wr" aria-hidden="true"></svg>'), h('button.mx-bl', { 'data-f': 'to-bond', onclick: () => c.root.querySelector<HTMLElement>('[data-f="tab-bond"]')?.click() }, h('span.lb', null, t('Mashups')), h('b', null, lit().length ? plural(lit().length, '{0} ready', '{0} ready') : T`${BOND_NEED[0]} points in two Styles lights one up`))),
      h('div.mx-ch', null, SCHOOLS.map((s) => strip(s, p[s] ?? 0, thin)), h('div.mx-ms', null, h('span.lb', null, t('Points|~style')), h('b.hero', { class: left ? 'has' : '' }, String(left)), h('small', null, T`${used} of ${total} used`), h('div', null, !thin && btn(t('Fill for me'), () => { if (fill(cur)) draw(); }, { id: 'fill', off: left ? null : t('No points left. Level up or win big to get more.') }), btn(t('Reset|~points'), () => void wash(), { id: 'wash', kind: 'quiet', off: P.can({ c: 'respec' }) }))))];
  }
  const lit = () => { const p = pts(); return SCHOOLS.flatMap((a, i) => SCHOOLS.slice(0, i).map((b) => bondId(a, b))).filter((id) => bondRank(id, p)); };
  const fader = (n: number, big = false) => h('div.mx-fd', { class: big ? 'big' : '', style: { '--at': String(level(n) / 5) } }, h('i.ln'), h('i.fl'), [1, 2, 3, 4].map((r) => h('i.gt', { class: n >= GATE[r]! ? 'on' : '', style: { bottom: `${r * 20}%` } }, big && h('span.n', null, String(GATE[r])))), h('i.kb'));
  function strip(s: SchoolId, n: number, thin = false) {
    const on = s === cur && !thin, head = h('div.mx-nm', { style: { '--nl': String(Math.max(5, schoolName(s).length)) } }, icon(s), h('b', null, schoolName(s)), h('i.jk', { 'data-j': s }));
    if (!on) return h('button.mx-st', { 'data-f': 'st-' + s, 'data-first': thin && s === cur, class: n ? 'lit' : '', style: { '--sc': schoolInk(s) }, 'aria-label': T`${schoolName(s)}, ${n} points`, onclick: () => openStyle(s) }, head, fader(n), h('b.mx-n.n', null, String(n)));
    const d = registry.schools.get(s)!, core = route >= 0 ? d.routes?.[route]?.core : undefined, x = sel ? NODES.get(sel) : null;
    return h('div.mx-st.on', { class: x ? 'dt' : '', style: { '--sc': schoolInk(s) } }, h('div.mx-bd', null, head, fader(n, true), h('div.mx-nd', { class: core ? 'hl' : '' }, svg('<svg class="mx-rt" aria-hidden="true"></svg>'), [4, 3, 2, 1, 0].map((r) => h('div', { class: n >= GATE[r]! ? '' : 'off' }, d.nodes.filter((q) => q.row === r).sort((a, b) => a.col - b.col).map((q) => node(q, core)))), h('span'))), h('div.mx-dt.scroll', null, x ? detail(x) : intro(s, n)));
  }
  /** 小屏的一轨：左边是哪一派，中间旋钮，右边说明 */
  function track(s: SchoolId, n: number) {
    const d = registry.schools.get(s)!, core = route >= 0 ? d.routes?.[route]?.core : undefined, x = sel ? NODES.get(sel) : null, i = SCHOOLS.indexOf(s), to = (k: number) => { const e = iconBtn(k < 0 ? 'back' : 'next', schoolName(SCHOOLS[(i + k + 8) % 8]!), () => openStyle(SCHOOLS[(i + k + 8) % 8]!)); e.dataset.f = k < 0 ? 'st-prev' : 'st-next'; return e; };
    return [h('div.mx-one', { style: { '--sc': schoolInk(s) } }, h('div.mx-sd', null, icon(s), h('b.tt', { style: { '--nl': String(Math.max(5, schoolName(s).length)) } }, schoolName(s)), h('span.hero.n', null, String(n)), h('div', null, to(-1), to(1))), fader(n, true), h('div.mx-nd', { class: core ? 'hl' : '' }, svg('<svg class="mx-rt" aria-hidden="true"></svg>'), [4, 3, 2, 1, 0].map((r) => h('div', { class: n >= GATE[r]! ? '' : 'off' }, d.nodes.filter((q) => q.row === r).sort((a, b) => a.col - b.col).map((q) => node(q, core))))), h('div.mx-dt.scroll', null, x ? detail(x) : intro(s, n)))];
  }
  function node(x: SkillNode, core?: string[]) {
    const lv = pre().nodes[x.id] ?? 0, d = defOf(x.id), why = P.can({ c: 'learn', node: x.id, variant: 3 }), slot = find(x.id), used = nodeCost(lv), full = used >= x.max, name = lv >= 3 && 'forms' in d ? d.forms?.[lv - 3] ?? d.name : d.name;
    const arc = (i: number, m: number) => { const g = 0.16, a = -2.2 + ((4.4 / m) * i + g), b = -2.2 + ((4.4 / m) * (i + 1) - g), q = (t2: number) => `${(30 + Math.sin(t2) * 27).toFixed(1)} ${(30 - Math.cos(t2) * 27).toFixed(1)}`; return `<path class="${i < used ? 'on' : ''}" d="M${q(a)}A27 27 0 0 1 ${q(b)}"/>`; };
    const art = x.kind === 'passive' ? h('i.sw', { style: { '--v': String(used / x.max) } }, h('i')) : h(`i.kn.${x.kind}`, null, svg(`<svg viewBox="0 0 60 60" aria-hidden="true">${Array.from({ length: x.max }, (_, i) => arc(i, x.max)).join('')}</svg>`), h('i', null, x.kind === 'heart' ? icon('star') : skillIcon(d as ActiveSkill)));
    return h('button.mx-k', { class: `${x.kind} ${lv ? 'got' : why ? 'lock' : ''} ${!why && !full ? 'can' : ''} ${sel === x.id ? 'on' : ''} ${core?.includes(x.id) ? 'core' : ''}`, 'data-f': x.id, 'data-first': sel === x.id, 'aria-label': name, onclick: () => { sel = sel === x.id ? null : x.id; last.sel[cur] = sel; said = ''; draw(); } }, art, slot && h('em', null, slot.kind === 'active' ? String(slot.i + 1) : icon('check')), h('span', null, name));
  }
  function intro(s: SchoolId, n: number): Kid {
    const d = registry.schools.get(s)!, res = Object.values(RES).find((r) => r.school === s), k = [...registry.passives.values()].find((p) => p.school === s && p.tags?.includes('core')), r = n >= 16 ? 3 : n >= 8 ? 2 : 1;
    return [said && h('p.mx-say', null, said), h('h3.tt.bal', null, d.motto), h('p', null, rich(d.desc)), k && h('div.mx-co', null, h('span.lb', null, res ? T`You build ${res.name}` : t('You start with')), h('p', null, rich(k.desc(r))), h('div.mx-cr', null, [1, 8, 16].map((x, i) => h('i', { class: n >= x ? 'on' : '' }, i ? T`Stronger at ${x} points` : t('Yours from 1 point'))))),
      d.fear && h('p.mute', null, h('b.lb', null, t('Hates|~style')), ' ', rich(d.fear)), d.routes?.length ? h('div.mx-ro', null, h('span.lb', null, t('Ways to play it')), d.routes.map((q, i) => h('button', { class: route === i ? 'on' : '', 'data-f': 'route' + i, onclick: () => { route = route === i ? -1 : i; draw(); } }, h('b', null, q.name, h('small.n', null, `${q.core.filter((z) => pre().nodes[z]).length}/${q.core.length}`)), route === i && h('span', null, rich(q.text))))) : null];
  }
  function detail(x: SkillNode): Kid {
    const d = defOf(x.id), lv = pre().nodes[x.id] ?? 0, act = 'cost' in d ? d : null, full = nodeCost(lv) >= x.max, two = x.kind === 'active' && lv >= 2, why = P.can({ c: 'learn', node: x.id, ...(two ? { variant: 3 } : {}) });
    const pv = !two && !full && x.kind === 'passive' ? diff(P.loadout(), trial(c, (s) => { presetOf(s).nodes[x.id] = lv + 1; })) : [];
    return [said && h('p.mx-say', null, said), h('button.mx-x', { 'data-f': 'dt-x', onclick: () => { sel = null; last.sel[cur] = null; draw(); } }, icon('back'), schoolName(cur)), h('h3.tt.bal', null, d.name), h('p.mx-kd', null, h('b.lb', null, KIND[x.kind], x.max > 1 && lv ? ` ${roman(Math.min(3, lv))}` : ''), act && costOf(act).map((q) => h('span', null, rich(q)))),
      h('p.mx-ds', null, !two && !full && lv ? change(d.desc(lv), d.desc(lv + 1)) : rich(d.desc(lv || 1))), !two && !full && lv > 0 && h('small.mute', null, T`Bright numbers show level ${roman(lv + 1)}.`), pv.length > 0 && diffList(pv), x.kind === 'heart' && h('p.mute', null, t('A Core changes the rules, not the numbers. You can run one, and a second from level 45.')),
      act?.forms && (two ? h('div.mx-fm', null, h('span.lb', null, lv >= 3 ? t('Two versions. Swap any time.') : t('Last point: pick a version')), ([3, 4] as const).map((k) => { const off = lv === k ? null : P.can({ c: 'learn', node: x.id, variant: k }); return h('button', { class: `${lv === k ? 'on' : ''} ${off ? 'no' : ''}`, 'data-f': 'form' + k, onclick: () => { if (lv !== k) run({ c: 'learn', node: x.id, variant: k }); } }, h('b', null, act.forms![k - 3]!), h('span', null, change(d.desc(2), d.desc(k)))); })) : h('p.mute', null, T`At level III it splits into ${act.forms[0]!} or ${act.forms[1]!}.`)),
      why && !full && !two && h('p.mx-wy', null, why)];
  }
  /** 跳线与路线都要等排完版才知道插孔在哪 */
  function wires() {
    const w = c.body.querySelector<SVGSVGElement>('.mx-wr'); if (w) { const o = w.getBoundingClientRect(), at = (s: SchoolId): [number, number] => { const r = c.body.querySelector(`[data-j="${s}"]`)!.getBoundingClientRect(); return [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top]; }; w.replaceChildren(...lit().sort((a) => (a === pre().bond ? 1 : -1)).map((id, i) => { const [a, b] = pairOf(id).map((s) => [s, at(s)] as const).sort((p, q) => p[1][0] - q[1][0]), on = id === pre().bond, up = Math.min(o.height * 1.15, 26 + Math.abs(a![1][0] - b![1][0]) * 0.13); const g = cable(a![1], b![1], schoolInk(a![0]), schoolInk(b![0]), -up * (on ? 1.18 : 0.9), on ? 9 : 4, 'mxw' + i); if (!on) g.style.opacity = '.75'; return g; })); }
    const r = c.body.querySelector<SVGSVGElement>('.mx-rt'), core = route >= 0 ? registry.schools.get(cur)!.routes?.[route]?.core : null; if (r) { const o = r.getBoundingClientRect(), p = (core ?? []).map((id) => { const q = c.body.querySelector(`[data-f="${CSS.escape(id)}"] > i`)?.getBoundingClientRect(); return q ? [q.left + q.width / 2 - o.left, q.top + q.height / 2 - o.top] as [number, number] : null; }).filter((x): x is [number, number] => !!x).sort((a, b) => b[1] - a[1]); r.replaceChildren(...p.slice(1).map((b, i) => cable(p[i]!, b, schoolInk(cur), schoolInk(cur), 34, 5, 'mxr' + i))); }
  }

  // ───── Mashups：接线板近景 ─────
  function bonds(): Kid {
    const p = pts(), two = SCHOOLS.slice().sort((a, b) => (p[b] ?? 0) - (p[a] ?? 0)).slice(0, 2) as [SchoolId, SchoolId]; if (!sel || !bondOf(sel)) sel = pre().bond ?? bondId(...two); const pr = pairOf(sel); if (!bondA || !pr.includes(bondA)) bondA = (p[pr[0]!] ?? 0) >= (p[pr[1]!] ?? 0) ? pr[0]! : pr[1]!; const A = bondA, B = pr.find((x) => x !== A)!, b = bondOf(sel)!, rk = bondRank(sel, p);
    after = () => { const w = c.body.querySelector<SVGSVGElement>('.mx-bw'); if (!w) return; const o = w.getBoundingClientRect(), at = (s: SchoolId): [number, number] => { const r = c.body.querySelector(`[data-f="jk-${s}"] > i`)!.getBoundingClientRect(); return [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top]; }, ids = SCHOOLS.filter((s) => s !== A).sort((x) => (x === B ? 1 : -1)); w.replaceChildren(...ids.map((s, i) => { const on = s === B, ok = bondRank(bondId(A, s), p), f = at(A), g = at(s), e = cable(f, g, schoolInk(A), schoolInk(s), Math.min(o.height - f[1] - 8, 60 + Math.abs(f[0] - g[0]) * 0.34) * (on ? 1.28 : 1), on ? 16 : ok ? 6 : 3, 'mxb' + i); e.style.opacity = on ? '1' : ok ? '.8' : '.22'; return e; })); };
    const go = (s: SchoolId) => { if (s === A) { bondA = B; } else sel = bondId(A, s); said = ''; draw(); };
    return [h('div.mx-bp', null, svg('<svg class="mx-bw" aria-hidden="true"></svg>'), SCHOOLS.map((s) => { const id = s === A ? null : bondId(A, s), k = id ? bondRank(id, p) : 0; return h('button', { class: `${s === A ? 'a' : s === B ? 'b' : ''} ${k ? 'ok' : ''}`, 'data-f': 'jk-' + s, 'data-first': s === B, style: { '--sc': schoolInk(s) }, onclick: () => go(s) }, h('span.lb', null, schoolName(s)), h('small.n', null, plural(p[s] ?? 0, '{0} point', '{0} points')), h('em', null, h('span', null, id ? bondOf(id)!.name : t('Tap another Style'))), h('i', null, icon(s)), id && id === pre().bond && chip(t('Plugged in'), { fill: true })); })),
      h('div.mx-bi', null, h('div', null, h('h3.tt.bal', null, b.name), [A, B].map((s) => { const n = p[s] ?? 0, next = n >= BOND_NEED[1]! ? BOND_NEED[1]! : n >= BOND_NEED[0]! ? BOND_NEED[1]! : BOND_NEED[0]!; return meter(h('span.sh-st', { style: { '--sc': schoolInk(s) } }, icon(s), schoolName(s)), Math.min(n, next), next, { col: schoolInk(s) }); })), h('div', { class: rk >= 1 ? 'xx' : '' }, h('span.lb', null, rk >= 1 ? t('Rank I, ready') : T`Rank I: ${BOND_NEED[0]} points in both`), h('p', null, rich(b.desc(1)))), h('div', { class: rk >= 1 ? '' : 'xx' }, h('span.lb', null, rk >= 2 ? t('Rank II, ready') : T`Rank II: ${BOND_NEED[1]} points in both`), h('p', null, change(b.desc(1), b.desc(2)))))];
  }
  // ───── Riffs：步进音序器 ─────
  function songs(): Kid {
    after = null; const have = new Set(P.loadout().songs.map((s) => s.id)), all = [...registry.songs.values()], id = sel && registry.songs.has(sel) ? sel : all.find((s) => have.has(s.id))?.id ?? all[0]!.id, S = registry.songs.get(id)!; sel = id; if (!all.length) return blank(t('No Riffs yet'));
    const need = (x: SongDef) => { for (let n = 0; n <= 36; n++) if (songsFor(n, 0, 0).some((q) => q.id === x.id)) return n; return -1; };
    const pop2 = (e: Element | null | undefined) => e?.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], 260);
    const play = async (x: SongDef, e: HTMLElement | null) => { const my = ++songRun; for (const [i, k] of x.seq.entries()) { if (my !== songRun || !c.root.isConnected || tab !== 'song') return; pop2(e?.children[i]); c.body.querySelectorAll(`.mx-rl [data-i="${i}"]`).forEach((q) => { q.classList.add('now'); setTimeout(() => q.classList.remove('now'), 230); if (q.childElementCount) pop2(q); }); c.audio.note(k, 0.8); await wait(0.26); } };
    const seq = (x: SongDef, n = x.seq.length) => h('span.mx-sq', null, Array.from({ length: Math.max(n, x.seq.length) }, (_, i) => { const k = x.seq[i]; return h('i', { class: k === undefined ? '' : 'a' + k }, k !== undefined && gl(ACT[k]!)); })), max = Math.max(...all.map((x) => x.seq.length));
    return [h('div.mx-rf.scroll', null, all.map((x) => { const n = need(x), ok = have.has(x.id), q = seq(x, max); return h('button', { class: `${x.id === id ? 'on' : ''} ${ok ? '' : 'no'}`, 'data-f': x.id, 'data-first': x.id === id, onclick: () => { sel = x.id; draw(); const e = c.body.querySelector<HTMLElement>(`[data-f="${x.id}"] .mx-sq`); if (e) void play(x, e); } }, h('b', null, x.name), q, h('small', null, ok ? '' : n > 0 ? T`Remix ${n}` : t('Learn it somewhere else'))); })),
      h('div.mx-ri', null, h('div', null, h('h3.tt', null, S.name), iconBtn('play', t('Hear it|~riff'), () => void play(S, c.body.querySelector(`[data-f="${S.id}"] .mx-sq`))), h('p.mx-ds', null, rich(S.desc(1)))),
        h('div.mx-rl', { style: { '--n': String(S.seq.length) } }, [0, 2, 3, 4, 1].map((k) => h('div', { class: 'a' + k + (S.seq.includes(k as never) ? ' has' : '') }, h('span', null, gl(ACT[k]!), h('b.tt', null, LANE[k]![0]), h('small', null, LANE[k]![1])), S.seq.map((q, i) => h('i', { 'data-i': String(i), class: q === k ? 'a' + k : '' }, q === k && gl(ACT[k]!)))))),
        h('p.mute', null, t('Play the notes in order and the Riff goes off. The same one twice in a row gets tired: give it 8 seconds.')))];
  }
  const tabs = () => c.tabs([{ id: 'desk', name: t('Mixer') }, { id: 'bond', name: t('Mashups') }, { id: 'song', name: t('Riffs') }], (id) => { if (tab === 'desk') last.sel[cur] = sel; tab = last.tab = id; said = ''; route = -1; sel = id === 'desk' ? last.sel[cur] ?? null : id === 'bond' && bondOf(arg) ? arg : null; draw(); }, arg === 'bond' || bondOf(arg) ? 'bond' : arg === 'song' ? 'song' : 'desk');
  let first = arg === 'pick' || (!Object.keys(pre().nodes).length && !an && P.points().total > 0), tk: ((dt: number) => void) | null = null;
  if (first) { c.title(t('Pick your sound'), t('Three easy ways to start')); tk = pickView(c, (s) => { first = false; tk = null; cur = last.s = s ?? 'heavy'; if (s) fill(s); c.root.classList.remove('scp-on'); c.title(t('Styles'), t('How you fight. Mix two of them.')); tabs(); }); c.root.classList.add('scp-on'); } else tabs();
  const re = () => { if (!first) requestAnimationFrame(() => after?.()); }; addEventListener('resize', re);
  return { size: 'free', veil: 0, refresh: () => { if (!first) draw(); }, tick: (dt) => tk?.(dt), close: () => removeEventListener('resize', re), key: (k) => popKey(c, k), back: () => { if (first || tab !== 'desk' || !one || !slim()) return false; one = false; draw(); return true; } };
});
