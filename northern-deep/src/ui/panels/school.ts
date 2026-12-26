// 谱：八派技能树、双修共鸣、琴曲。
// 树画成一条测深绳：在本派投几点，铅锤就沉几点，沉到哪一行，哪一行就开。
import type { SchoolId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import type { ActiveSkill, Passive, SongDef } from '../../sim/fight/api';
import type { SkillNode } from '../../sim/build/api';
import { SLOT_LV } from '../../sim/build/api';
import type { Cmd } from '../../sim/progress/api';
import type { PanelCtx } from '../api';
import { BOND_NEED, NODES, PLANS, bondId, bondRank, nodeCost, registry, schoolPoints, songsFor } from '../../sim/build';
import { RES } from '../../data/schools/_kit';
import { cn, h, svg } from '../dom';
import { btn, chip, tip } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { NOTES, NOTE_COL } from '../theme';
import { change, diff, diffList, pop, popKey, presetOf, roman, schoolInk, schoolName, schoolTag, trial, refocus } from './shared';
import './school.css';

const KIND = { active: '主动技', passive: '被动', heart: '心法', ult: '绝技' } as const;
/** 铅锤每一行的刻度：各行所需点数，末尾是满谱 */
const DEPTH = [0, 3, 6, 9, 14, 36];
const defOf = (id: string): ActiveSkill | Passive => registry.actives.get(id) ?? registry.passives.get(id)!;
const strip = (s: string) => s.replace(/^〔[^〕]*〕/, '');
/** 主动技、绝技在卡面上的耗用 */
const costOf = (d: ActiveSkill | Passive) => ('cost' in d ? [d.charges ? `每场 ${d.charges} 次` : `耗劲 ${d.cost}`, !d.charges && `冷却 ${d.cd} 秒`].filter(Boolean).join('　') : '');
let last: { tab: string; sel: Partial<Record<string, string | null>> } = { tab: '', sel: {} };

registerPanel('school', (c) => {
  const P = c.progress, pre = () => presetOf(P.s), pts = () => schoolPoints(pre().nodes); let tab = '', sel: string | null = null, route = -1, said = '';
  const best = () => { const p = pts(); return SCHOOLS.slice().sort((a, b) => (p[b] ?? 0) - (p[a] ?? 0))[0]!; };
  const arg = typeof c.arg === 'string' ? c.arg : '', argNode = NODES.get(arg), start = argNode?.school ?? ((SCHOOLS as string[]).includes(arg) || arg === 'bond' || arg === 'song' ? arg : last.tab || ((pts()[best()] ?? 0) ? best() : SCHOOLS.find((s) => !P.can({ c: 'learn', node: registry.schools.get(s)!.nodes[0]!.id })) ?? 'bengshan'));
  c.title('谱', '阿弦：先挑一派像你的，再挑一派管你的');
  const draw = () => {
    const el = c.body, keep = Array.from(el.querySelectorAll('.scroll')).map((x) => x.scrollTop);
    el.replaceChildren(tab === 'bond' ? bonds() : tab === 'song' ? songs() : school(tab as SchoolId)); el.querySelectorAll('.scroll').forEach((x, i) => { x.scrollTop = keep[i] ?? 0; }); foot(); refocus(c);
  };
  const run = (x: Cmd, note = '') => { if (!c.run(x)) return false; said = note; draw(); return true; };

  // ───── 装配 ─────
  const slots = () => { const p = pre(), lv = P.s.lv; return [...SLOT_LV.actives.map((need, i) => ({ kind: 'active' as const, i, need, id: p.actives[i] ?? null })), { kind: 'ult' as const, i: 0, need: SLOT_LV.ult, id: p.ult }, ...SLOT_LV.hearts.map((need, i) => ({ kind: 'heart' as const, i, need, id: p.hearts[i] ?? null })), { kind: 'bond' as const, i: 0, need: SLOT_LV.bond, id: p.bond }].map((x) => ({ ...x, open: lv >= x.need })); };
  type Slot = ReturnType<typeof slots>[number];
  const label = { active: '主动技', ult: '绝技', heart: '心法', bond: '共鸣' };
  const put = (s: Slot, id: string | null) => run({ c: 'slot', kind: s.kind, i: s.i, id }, id ? `「${defOf(id)?.name ?? registry.bonds.get(id)?.name}」装进了${label[s.kind]}${s.kind === 'active' ? '第' + roman(s.i + 1) : ''}格` : '');
  const find = (id: string) => slots().find((s) => s.id === id);
  /** 装上：有空格就进空格，满了让人挑替谁 */
  const equip = (id: string, kind: Slot['kind']) => {
    const all = slots().filter((s) => s.kind === kind && s.open), free = all.find((s) => !s.id); if (!all.length) { const s = slots().find((x) => x.kind === kind)!; P.can({ c: 'slot', kind, i: s.i, id }) && c.run({ c: 'slot', kind, i: s.i, id }); return; }
    if (free || all.length === 1) { put(free ?? all[0]!, id); return; } pop(c, '替下哪一手', (shut) => all.map((s) => h('button.row', { 'data-f': 'rep' + s.i, onclick: () => { shut(); put(s, id); } }, h('div.lead', null, glyph(s.id)), h('div', null, h('div.nm', null, defOf(s.id!).name), h('div.nt', null, strip(defOf(s.id!).desc(pre().nodes[s.id!] ?? 1)))), h('div.rt', null, s.kind === 'active' ? `第${roman(s.i + 1)}格` : ''))));
  };
  const pick = (s: Slot) => {
    if (!s.open) { c.toast(`${s.need} 级开这一格`, 'bad'); return; } if (s.kind === 'bond') { const e = c.root.querySelector<HTMLElement>('[data-f="tab-bond"]'); if (tab !== 'bond') { sel = s.id; e?.click(); } return; }
    if (s.id) { const n = NODES.get(s.id)!; if (n.school === tab && sel === s.id) { put(s, null); return; } last.sel[n.school] = s.id; if (n.school !== tab) c.root.querySelector<HTMLElement>(`[data-f="tab-${n.school}"]`)?.click(); else { sel = s.id; draw(); } return; }
    const have = Object.keys(pre().nodes).filter((id) => NODES.get(id)?.kind === s.kind && !find(id)); if (!have.length) { c.toast(s.kind === 'active' ? '没有闲着的主动技，先去树上学一手' : s.kind === 'heart' ? '还没悟到心法，树的第三行正中就是' : '还没学到绝技，在树的第四行正中', 'info'); return; }
    pop(c, `挑一门${label[s.kind]}`, (shut) => have.map((id) => h('button.row', { 'data-f': 'pk' + id, onclick: () => { shut(); put(s, id); } }, h('div.lead', null, glyph(id)), h('div', null, h('div.nm', null, defOf(id).name, schoolTag(NODES.get(id)!.school)), h('div.nt', null, strip(defOf(id).desc(pre().nodes[id]!)))))));
  };
  const glyph = (id: string | null, cls = '') => { if (!id) return h('i.gl.none', { class: cls }); const b = registry.bonds.get(id), n = NODES.get(id), s = b ? ([] as SchoolId[]).concat(b.school ?? [])[0]! : n!.school; return h('i.gl', { class: `${b ? 'bond' : n!.kind} ${cls}`, style: { '--sc': schoolInk(s) } }, (b ?? defOf(id)).name[0]!); };
  function foot() {
    const { total, used } = P.points(), left = total - used, dock = h('div.dock', null, slots().map((s) => { const e = h('button', { class: `${s.kind} ${s.open ? '' : 'shut'} ${s.id && s.id === sel ? 'cur' : ''}`, 'data-f': `slot-${s.kind}${s.i}`, 'aria-label': s.open ? `${label[s.kind]}格` : `${s.need} 级开${label[s.kind]}格`, onclick: () => pick(s) }, s.open ? (s.id ? glyph(s.id) : h('i.gl.none', null, s.kind === 'active' ? String(s.i + 1) : { ult: '绝', heart: '心', bond: '鸣' }[s.kind])) : h('i.gl.none', null, String(s.need))); return s.id ? tip(e, `[${(defOf(s.id) ?? registry.bonds.get(s.id)).name}]\n${s.kind === 'bond' ? registry.bonds.get(s.id)!.desc(bondRank(s.id, pts()) || 1) : strip(defOf(s.id).desc(pre().nodes[s.id] ?? 1))}`) : e; }));
    c.foot.replaceChildren(h('div.foot-l', null, dock), h('div.pts', { class: left ? 'has' : '' }, h('b.n', null, String(left)), h('span', null, '余点', h('small', null, `已投 ${used} / ${total}`))),
      btn('照谱点', plan, { id: 'plan', off: tab === 'bond' || tab === 'song' ? '先翻到某一派' : left ? null : '谱点用完了，升级或打倒海主再来' }), btn('洗点', wash, { id: 'wash', kind: 'quiet', off: P.can({ c: 'respec' }) }));
  }
  /** 按该派的标准次序把余点花掉，学到的主动技顺手装上 */
  function plan() {
    const s = tab as SchoolId, steps = PLANS[s].steps; let k = 0;
    for (let again = true; again && k < 80; ) { again = false; for (const [id, to] of steps) { const now = pre().nodes[id] ?? 0, n = NODES.get(id)!; if (nodeCost(now) >= nodeCost(to)) continue; const x: Cmd = { c: 'learn', node: id, ...(n.kind === 'active' && now === 2 ? { variant: to as 3 | 4 } : {}) }; if (P.can(x)) continue; c.run(x); k++; again = true; break; } }
    if (!k) { c.toast(P.can({ c: 'learn', node: registry.schools.get(s)!.nodes[0]!.id }) ?? '这一派能学的都学了', 'info'); return; }
    for (const sl of slots()) if (sl.open && !sl.id && sl.kind !== 'bond') { const id = [...PLANS[s].act, ...Object.keys(pre().nodes)].find((x) => pre().nodes[x] && NODES.get(x)?.kind === sl.kind && !find(x)); if (id) c.run({ c: 'slot', kind: sl.kind, i: sl.i, id }); }
    said = `照阿弦的次序投了 ${k} 点。不顺手随时能洗`; draw();
  }
  async function wash() { const mine = pts(), here = (SCHOOLS as string[]).includes(tab) && mine[tab as SchoolId] ? (tab as SchoolId) : null; if (await c.confirm({ title: '洗掉重来？', text: here && Object.keys(mine).length > 1 ? `只洗${schoolName(here)}这一派的 ${mine[here]} 点，别派不动。` : '投下的点全部还你，装着的技能会一并摘下。回港洗点不要钱。', ok: '洗' })) run({ c: 'respec', ...(here && Object.keys(mine).length > 1 ? { school: here } : {}) }, '点都还回来了'); }

  // ───── 一派 ─────
  function school(s: SchoolId) {
    const d = registry.schools.get(s)!, ink = schoolInk(s), n = pts()[s] ?? 0;
    return h('div.cols.scx', { style: { '--sc': ink } }, h('div.scroll.sk-intro', null, intro(s)), h('div.scroll.sk-tree', null, tree(s, n)), h('div.scroll.sk-det', null, sel && NODES.get(sel)?.school === s ? detail(NODES.get(sel)!) : [h('div.only-s', null, intro(s, 's')), h('div.no-s', null, h('p.dim', null, '点一枚看它做什么。圆的是主动技，方的是被动，朱印是心法，双圈是绝技。')), h('span.lab', null, `${d.name}入门`), coreRows(s, n)]));
  }
  function coreRows(s: SchoolId, n: number) {
    const k = registry.passives.get(NODES_CORE(s))!, r = n >= 16 ? 3 : n >= 8 ? 2 : n ? 1 : 0;
    return h('div.core', null, h('p', null, k.desc(Math.max(1, r))), h('div.core-t', null, [1, 8, 16].map((x, i) => h('span', { class: r > i ? 'on' : '' }, `${x} 点`, h('small', null, i ? '更强' : '即得')))));
  }
  function intro(s: SchoolId, k = '') {
    const d = registry.schools.get(s)!, rs = Object.values(RES).find((r) => r.school === s), n = pts()[s] ?? 0, off = P.can({ c: 'learn', node: d.nodes[0]!.id });
    return [h('div.sk-motto.brush', null, Array.from(d.motto.replace(/[。]$/, '')).join('').split('，').map((x) => h('span', null, x))), h('p.txt', null, d.desc), !n && off && !/谱点|顶/.test(off) && h('p.note.cin', null, off),
      rs && h('div.sk-res', null, h('span', null, `攒「${rs.name}」`), h('i', null, Array.from({ length: Math.min(10, rs.max) }, (_, i) => h('b', { style: { opacity: String(0.25 + i * 0.075) } }))), h('small.n', null, `满 ${rs.max}`)),
      d.fear && [h('span.lab', null, '最怕'), h('p.txt', null, d.fear)],
      d.routes?.length ? [h('span.lab', null, '走得通的路，点一条看关键件'), h('div.routes', null, d.routes.map((r, i) => h('button', { class: route === i ? 'on' : '', 'data-f': 'route' + k + i, onclick: () => { route = route === i ? -1 : i; draw(); } }, h('b', null, r.name, h('small.n', null, `${r.core.filter((x) => pre().nodes[x]).length}/${r.core.length}`)), h('span', null, r.text))))] : null];
  }
  /** 点数 → 绳子沉到第几行（带小数） */
  const depth = (n: number) => { let i = 0; while (i < 4 && n >= DEPTH[i + 1]!) i++; return i + Math.min(1, (n - DEPTH[i]!) / (DEPTH[i + 1]! - DEPTH[i]!)); };
  function tree(s: SchoolId, n: number) {
    const d = registry.schools.get(s)!, core = route >= 0 ? d.routes?.[route]?.core : undefined, at = depth(n);
    return h('div.tree', { class: core ? 'hl' : '' }, h('div.rope', { style: { '--at': String(at) } }, h('i.ln'), h('i.wt', null, h('b.n', null, String(n)))),
      [0, 1, 2, 3, 4].map((r) => { const need = DEPTH[r]!, open = n >= need; return h('div.tr', { class: open ? '' : 'deep' }, h('span.need.n', null, String(need), !open && h('small', null, `差 ${need - n}`)), d.nodes.filter((x) => x.row === r).map((x) => node(x, core))); }));
  }
  function node(x: SkillNode, core?: string[]) {
    const lv = pre().nodes[x.id] ?? 0, d = defOf(x.id), why = P.can({ c: 'learn', node: x.id, variant: 3 }), slot = find(x.id), full = nodeCost(lv) >= x.max, form = lv >= 3 && 'forms' in d ? d.forms?.[lv - 3] : null;
    const e = h('button.nd-n', { class: `${x.kind} ${lv ? 'got' : why ? 'lock' : 'can'} ${!why && !full ? 'up' : ''} ${sel === x.id ? 'on' : ''} ${core?.includes(x.id) ? 'core' : ''}`, style: { gridColumn: String(x.col + 2) }, 'data-f': x.id, 'data-first': sel === x.id, 'aria-label': d.name, onclick: () => { sel = x.id; last.sel[tab] = sel; said = ''; draw(); } },
      h('i.gl', { class: x.kind }, d.name[0]!, slot && h('em', null, slot.kind === 'active' ? String(slot.i + 1) : '装')), h('span.nn', { class: (form ?? d.name).length > 3 ? 'long' : '' }, form ?? d.name), h('span.lv', null, x.kind === 'active' ? [0, 1, 2].map((i) => h('i', { class: nodeCost(lv) > i ? 'on' : '' }, i === 2 && lv >= 3 ? (lv === 3 ? '甲' : '乙') : '')) : Array.from({ length: x.max }, (_, i) => h('i', { class: lv > i ? 'on' : '' }))));
    return e;
  }
  function detail(x: SkillNode) {
    const d = defOf(x.id), lv = pre().nodes[x.id] ?? 0, act = 'cost' in d ? d : null, slot = find(x.id), kind = x.kind === 'passive' ? null : (x.kind as Slot['kind']), full = nodeCost(lv) >= x.max, two = x.kind === 'active' && lv >= 2, out: (Node | null | false)[] = [];
    const why = P.can({ c: 'learn', node: x.id, ...(two ? { variant: 3 } : {}) }), alt = 'tags' in d && d.tags?.includes('alt');
    const now = P.loadout(), pv = (to: number) => (x.kind === 'heart' || x.kind === 'active' || x.kind === 'ult' ? [] : diff(now, trial(c, (s) => { presetOf(s).nodes[x.id] = to; })));
    out.push(h('h3.nmb', null, d.name, h('small', null, [KIND[x.kind], alt && '替代解', act && costOf(act)].filter(Boolean).join('　'))));
    if (said) out.push(h('p.said', null, said));
    if (!lv) out.push(h('p.txt.big', null, strip(d.desc(1)))); else out.push(h('span.lab', null, lv >= 3 ? `现在　${lv === 3 ? '甲' : '乙'}` : x.max > 1 ? `现在　${roman(lv)}级` : '现在'), h('p.txt.big', null, strip(d.desc(lv))));
    if (x.kind === 'heart') out.push(h('p.note', { style: { marginTop: '1rem' } }, '心法改的是规矩，不是数字。装进心法格才生效，全身只有一格，四十五级开第二格。'));
    if (!two && !full && lv) out.push(h('span.lab', null, `再投一点　${roman(lv + 1)}级`), h('p.txt', null, change(strip(d.desc(lv)), strip(d.desc(lv + 1)))));
    if (!two && !full) { const f = pv(lv + 1); if (f.length) out.push(h('span.lab', null, '面板会变'), diffList(f)); }
    if (two && act?.forms) out.push(h('span.lab', null, lv >= 3 ? '两种变招，随时能换' : '第三点，二选一'), h('div.forms', null, ([3, 4] as const).map((k) => { const off = lv === k ? null : P.can({ c: 'learn', node: x.id, variant: k }); return h('button', { class: `${lv === k ? 'on' : ''} ${off ? 'no' : ''}`, 'data-f': 'form' + k, onclick: () => { if (lv === k) return; run({ c: 'learn', node: x.id, variant: k }, lv >= 3 ? `换成了「${act.forms![k - 3]}」` : `「${d.name}」练成「${act.forms![k - 3]}」`); } }, h('b', null, h('i', null, k === 3 ? '甲' : '乙'), act.forms![k - 3]!), h('span', null, change(strip(d.desc(2)), strip(d.desc(k)))), h('em', null, lv === k ? '用着' : lv >= 3 ? '换这式，不花点' : off ?? '取这式')); })));
    else if (x.kind === 'active' && act?.forms && lv < 2) out.push(h('span.lab', null, '练到第三点，二选一'), h('div.forms.pre', null, [3, 4].map((k) => h('div', null, h('b', null, h('i', null, k === 3 ? '甲' : '乙'), act.forms![k - 3]!), h('span', null, change(strip(d.desc(2)), strip(d.desc(k))))))));
    if (act) out.push(h('div.tags', null, act.tags.filter((t) => TAG[t]).map((t) => chip(TAG[t]!))));
    if (why && !full && !two) out.push(h('p.dim', { style: { marginTop: '1rem' } }, why));
    out.push(h('div.btns', null, !full && !two && btn(lv ? `升到${roman(lv + 1)}级` : '学会', () => run({ c: 'learn', node: x.id }, lv ? `「${d.name}」升到${roman(lv + 1)}级` : `学会了「${d.name}」`) && autoEquip(x), { kind: 'main', id: 'learn', off: why, note: why ? undefined : '1 点' }), kind && lv > 0 && (slot ? btn('卸下', () => put(slot, null), { id: 'unequip' }) : btn('装上', () => equip(x.id, kind), { id: 'equip', kind: full || two ? 'main' : 'line' }))));
    return out;
  }
  /** 新学的主动技、绝技、心法，有空格就直接装上，少一步 */
  const autoEquip = (x: SkillNode) => { if (x.kind === 'passive' || find(x.id)) return; const s = slots().find((q) => q.kind === x.kind && q.open && !q.id); if (s) { c.run({ c: 'slot', kind: s.kind, i: s.i, id: x.id }); said += '，已经装上'; draw(); } };

  // ───── 共鸣：八乘八的下三角 ─────
  function bonds() {
    const p = pts(), cur = pre().bond, id0 = sel && registry.bonds.has(sel) ? sel : cur ?? bondId(...(SCHOOLS.slice().sort((a, b) => (p[b] ?? 0) - (p[a] ?? 0)).slice(0, 2) as [SchoolId, SchoolId])), b = registry.bonds.get(id0)!, two = ([] as SchoolId[]).concat(b.school ?? []), rk = bondRank(id0, p); sel = id0;
    const grid = h('div.bmx', null, SCHOOLS.map((a, i) => [h('span.bh.v', { style: { gridArea: `${i + 1}/1`, '--sc': schoolInk(a) }, class: i ? '' : 'hide' }, icon(a), h('b', null, schoolName(a)), h('small.n', null, String(p[a] ?? 0))), i < 7 && h('span.bh.h', { style: { gridArea: `9/${i + 2}`, '--sc': schoolInk(a) } }, icon(a), h('small', null, schoolName(a)))]),
      SCHOOLS.flatMap((a, i) => SCHOOLS.slice(0, i).map((q, j) => { const id = bondId(a, q), k = bondRank(id, p), x = registry.bonds.get(id)!; return h('button', { class: `rk${k} ${id === id0 ? 'on' : ''} ${id === cur ? 'use' : ''}`, 'data-f': id, 'data-first': id === id0, style: { gridArea: `${i + 1}/${j + 2}` }, onclick: () => { sel = id; draw(); } }, x.name); })));
    const off = P.can({ c: 'slot', kind: 'bond', i: 0, id: id0 });
    return h('div.cols.bd', null, h('div.scroll', null, grid, h('p.dim', { style: { marginTop: '1.2rem' } }, `两派各投 ${BOND_NEED[0]} 点可用，各投 ${BOND_NEED[1]} 点升二阶。二十八组随你翻，身上只能装一组。`)), h('div.scroll', null, h('h3.nmb', null, b.name, h('small', null, rk ? `${roman(rk)}阶可用` : '还差点数')), h('div.two', null, two.map((s) => h('div', { style: { '--sc': schoolInk(s) } }, icon(s), h('span', null, schoolName(s)), h('b.n', null, `${p[s] ?? 0}`), h('small', null, (p[s] ?? 0) >= 16 ? '已够二阶' : `再投 ${((p[s] ?? 0) >= 8 ? 16 : 8) - (p[s] ?? 0)} 点${(p[s] ?? 0) >= 8 ? '升二阶' : ''}`)))),
      h('span.lab', null, '一阶'), h('p.txt.big', null, b.desc(1)), h('span.lab', null, '二阶'), h('p.txt', null, change(b.desc(1), b.desc(2))), h('div.btns', null, cur === id0 ? btn('卸下', () => run({ c: 'slot', kind: 'bond', i: 0, id: null }), { id: 'bond-x' }) : btn('装上', () => run({ c: 'slot', kind: 'bond', i: 0, id: id0 }), { id: 'bond-x', kind: 'main', off })), off && cur !== id0 && h('p.dim', { style: { marginTop: '.6rem' } }, off)));
  }
  // ───── 琴曲 ─────
  function songs() {
    const have = new Set(P.loadout().songs.map((s) => s.id)), all = [...registry.songs.values()], id = sel && registry.songs.has(sel) ? sel : all.find((s) => have.has(s.id))?.id ?? all[0]!.id, s = registry.songs.get(id)!; sel = id;
    const need = (x: SongDef) => { for (let n = 0; n <= 36; n++) if (songsFor(n, 0, 0).some((q) => q.id === x.id)) return n; return -1; }, KEY = ['收', '放', '倾', '顿', '静'];
    return h('div.cols.sg', null, h('div.scroll', null, h('div.songs', null, all.map((x) => { const n = need(x); return h('button', { class: `${x.id === id ? 'on' : ''} ${have.has(x.id) ? '' : 'no'}`, 'data-f': x.id, onclick: () => { sel = x.id; draw(); } }, h('b', null, x.name), score(x, 150, 44), h('small', null, have.has(x.id) ? x.seq.map((k) => KEY[k]).join('') : n > 0 ? `知音 ${n} 点` : '另有琴谱')); }))),
      h('div.scroll', null, h('h3.nmb', null, s.name, h('small', null, have.has(id) ? '会奏' : '还不会')), h('p.txt.big', null, s.desc(1)), h('div.sg-big', null, score(s, 320, 120)), h('div.sg-seq', null, s.seq.map((k) => h('span', null, h('b', { style: { background: NOTE_COL[k] } }, NOTES[k]), KEY[k]))), h('p.note', { style: { marginTop: '1.4rem' } }, '收、放按下算一声，按住每 0.9 秒再算一声；倾竿过大半算角；顿是徵；松手半秒是羽。按尾巴认曲，最后一声落下就响。'), h('p.dim', { style: { marginTop: '.8rem' } }, '同一首连着奏会乏，隔八秒最好。渔歌人人会哼，不必学知音。')));
  }
  c.tabs([...SCHOOLS.map((s) => ({ id: s, name: schoolName(s), badge: false })), { id: 'bond', name: '共鸣' }, { id: 'song', name: '琴曲' }], (id) => { if (tab) last.sel[tab] = sel; tab = last.tab = id; route = -1; said = ''; sel = last.sel[id] ?? null; if (argNode?.school === id && !last.sel[id]) sel = argNode.id; draw(); }, start);
  return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});
const NODES_CORE = (s: SchoolId) => [...registry.passives.values()].find((p) => p.school === s && p.tags?.includes('core'))!.id;
const TAG: Record<string, string> = { damage: '伤精力', posture: '伤架势', pull: '拉近', control: '控制', red: '吃满弦', stance: '架子', cost: '耗弦韧', heal: '回弦韧', gadget: '机关', song: '曲', companion: '役鱼', wind: '借风', guard: '护弦', charge: '电荷', chill: '寒', break: '破势' };
/** 五线小谱：一线一音，点连成一条起伏的线 */
function score(s: SongDef, w: number, ht: number) {
  const gy = (ht - 14) / 4, X = (i: number) => 14 + (i * (w - 28)) / Math.max(1, s.seq.length - 1), Y = (k: number) => ht - 7 - [0, 1, 2, 3, 4][k]! * gy, p = s.seq.map((k, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(k).toFixed(1)}`).join('');
  return svg(`<svg viewBox="0 0 ${w} ${ht}" class="score">${[0, 1, 2, 3, 4].map((k) => `<path class="g" d="M4 ${Y(k)}H${w - 4}"/>`).join('')}<path class="l" d="${p}"/>${s.seq.map((k, i) => `<circle cx="${X(i)}" cy="${Y(k)}" r="${ht > 60 ? 6.5 : 4}" fill="${NOTE_COL[k]}"/>`).join('')}</svg>`);
}
