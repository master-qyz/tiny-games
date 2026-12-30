import { ATTACH, ATTACH_BEASTS, SPREADS, VERBS, type Perch, type Verb } from '../../shared/data/attach';
import { getBuilding, getNode, REACTIONS } from '../../shared/data';
import type { Cmd, EntView } from '../../shared/protocol';
import { perch } from './attach';

export const chest = (v: EntView) => v.k === 'bld' && getBuilding(v.def ?? '')?.func.t === 'chest';
export const movable = (v: EntView) => v.k === 'bld' && (!!perch(v) || chest(v));
export const verbOf = (v: EntView) => ATTACH_BEASTS[v.hosts?.[0]?.sp ?? '']?.verb as Verb | undefined;
export function spark(a: EntView, b: EntView) {
  const va = verbOf(a), vb = verbOf(b), x = va && VERBS[va].el, y = vb && VERBS[vb].el;
  return x && y && x !== y ? REACTIONS.find(r => r.pair.includes(x) && r.pair.includes(y)) : undefined;
}
type Pos = { x: number; z: number };
export function intake(from: Pos, to: Pos, box: Pos) {
  const x = to.x - from.x, z = to.z - from.z;
  const u = Math.max(0, Math.min(1, ((box.x - from.x) * x + (box.z - from.z) * z) / (x * x + z * z || 1)));
  return Math.hypot(box.x - from.x - x * u, box.z - from.z - z * u) <= ATTACH.chest ? u : Infinity;
}
export function ahead(me: Pos, yaw: number) {
  return { x: me.x + 2.2 * Math.sin(yaw), z: me.z + 2.2 * Math.cos(yaw) };
}
export function moveCmd(v: EntView, you: number, to?: Pos): Cmd | undefined {
  if (!movable(v)) return;
  if (v.carried === undefined) return { c: 'carry', id: v.id };
  if (v.carried === you) return to ? { c: 'place', x: to.x, z: to.z } : { c: 'place' };
}

export function reach(k: Perch, extra?: string) {
  const s = SPREADS[k], scale = extra === 'pebblehog' ? 1.7 : 1;
  return { r: s.r * scale, pick: s.pick && s.pick + (extra === 'leafox' ? 2 : 0), focus: s.focus && s.focus.r * scale };
}
const distance = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.z - b.z);
function rank(v: EntView, verb?: Verb) {
  const node = v.k === 'node' ? getNode(v.def ?? '') : undefined, kind = node?.kind;
  const ore = kind === 'ore' || kind === 'rock' || v.k === 'node' && /^(ore|rock)_/.test(v.def ?? '');
  const plot = v.k === 'plot', water = Number(v.data?.w ?? 0), unit = v.k === 'beast' || v.k === 'player';
  switch (verb) {
    case 'rain': return plot ? water : 1;
    case 'zap': return v.wet === 'water' || plot && water >= .6 ? 0 : v.def === 'ore_darkiron' ? 1 : unit ? 2 : 3;
    case 'reap': return plot && Number(v.data?.g) >= 1 ? 0 : kind === 'tree' ? 1 : 2;
    case 'slam': return ore ? 0 : 1;
    case 'pull': return v.k === 'drop' ? 0 : ore ? 1 : Infinity;
    default: return 0;
  }
}
/** 预览只用眼前的快照。敲响以后以 knock.hit 为准，不能拿预览代替结算。 */
export function preview(source: EntView, from: Pos, all: Iterable<EntView>) {
  const k = perch(source), box = chest(source), verb = verbOf(source);
  const { r, pick, focus } = k ? reach(k, source.hosts?.[1]?.sp) : { r: ATTACH.chest, pick: undefined, focus: undefined };
  const more = source.hosts?.[1]?.sp === 'leafox' ? 2 : 0, list = [];
  for (const v of all) {
    if (v.id === source.id || v.carried !== undefined || v.data?.gong || (v.hpp ?? 1) <= 0 || (v.hp ?? 1) <= 0) continue;
    if (box ? v.k !== 'drop' : !['plot', 'bld', 'node', 'beast', 'player', 'drop', 'chest'].includes(v.k)) continue;
    const d = distance(v, from); if (d > r + (focus ?? more)) continue;
    const priority = rank(v, verb); if (Number.isFinite(priority)) list.push({ v, d, priority });
  }
  list.sort((a, b) => a.priority - b.priority || a.d - b.d || a.v.id - b.v.id);
  const near = list.filter(q => q.d <= r), centers: EntView[] = [];
  const hits: EntView[] = [];
  if (focus) {
    for (const q of near) {
      if (hits.includes(q.v)) continue;
      centers.push(q.v);
      for (const a of list) if (distance(a.v, q.v) <= focus && !hits.includes(a.v)) hits.push(a.v);
      if (centers.length > more) break;
    }
  } else {
    for (const q of near.slice(0, pick)) hits.push(q.v);
    if (!pick && more) for (const q of list.filter(q => q.d > r).slice(0, more)) hits.push(q.v);
  }
  return { r, pick, focus, centers, hits };
}

export function yardReaction(s: import('../state').Store, p: Pos) {
  if (!s.vit.peek()?.attach) return false;
  for (const { v } of s.ents.values()) {
    if ((v.k === 'node' || v.k === 'plot' || v.k === 'bld' || v.k === 'drop') && distance(p, v) < .85) return true;
  }
  return false;
}

function footprint(v: EntView) {
  const b = getBuilding(v.def ?? ''), swap = Math.round(v.rot * 2 / Math.PI) & 1;
  return b ? [b.size[swap ? 2 : 0] / 2, b.size[swap ? 0 : 2] / 2] : [.5, .5];
}
/** 只给预览和退回提示用，能否落地由模拟裁定。 */
export function obstruction(v: EntView, p: Pos, s: import('../state').Store) {
  const [w, h] = footprint(v);
  const yard = (ATTACH as { yard?: { left: number; right: number; back: number; front: number } }).yard;
  if (yard && s.yard && (p.x - w < s.yard.x + yard.left || p.x + w > s.yard.x + yard.right ||
    p.z - h < s.yard.z + yard.back || p.z + h > s.yard.z + yard.front)) return '超出院界';
  for (const { v: q } of s.ents.values()) {
    if (q.id === v.id || q.carried !== undefined || !['plot', 'bld', 'node', 'player', 'beast', 'drop'].includes(q.k)) continue;
    const x = Math.abs(q.x - p.x) - w, z = Math.abs(q.z - p.z) - h;
    if (q.k === 'player' || q.k === 'beast' || q.k === 'drop') {
      if (x < .18 && z < .18) return q.k === 'drop' ? '地上还有东西' : '这里有人或灵兽';
    } else if (q.k === 'node') {
      const node = getNode(q.def ?? '');
      if (Math.hypot(Math.max(0, x), Math.max(0, z)) < (node?.radius ?? .5) * (q.scale ?? 1)) return '挡住了' + (node?.name ?? '采集点');
    } else {
      const [a, b] = footprint(q);
      if (x < a - .01 && z < b - .01) return q.k === 'plot' ? '压住了田地' : '这里已有' + (getBuilding(q.def!)?.name ?? '家什');
    }
  }
  const t = s.info?.terrain;
  if (t) for (const u of [-w, 0, w]) for (const d of [-h, 0, h]) {
    if (Math.abs(t.height(p.x + u, p.z + d) - t.height(p.x, p.z)) > .2) return '地面太斜';
  }
}
