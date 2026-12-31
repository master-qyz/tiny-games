/** 摆阵的来路只跟这一茬、这一堆走。主人离场后仍用 pid 结算，不借用玩家的招式。 */
import { ATTACH, type ArrayView } from '../../shared/data/attach';
import { GOALS } from '../../shared/data/attach-tour';
import { getCrop } from '../../shared/data';
import type { Element } from '../../shared/types';
import type { DropEnt, Ent } from '../ents';
import type { World } from '../world';
import { ofType, stash } from './home/common';

type Steps = ArrayView['steps'];
export interface ArraySource { owner: string; x: number; z: number; steps: Steps; pull?: number }
interface Trace { steps: Steps; into?: string }
const traces = new WeakMap<Ent, Trace>();
export const traceOf = (e: Ent) => traces.get(e);
export const forget = (e: Ent) => traces.delete(e);
export function remember(e: Ent, steps: Steps, pair?: Element[]) {
  if (e.kind !== 'plot' && e.kind !== 'node') return;
  const into = e.kind === 'plot' && e.crop && pair ? getCrop(e.crop)?.mutate?.find(m => pair.includes(m.element))?.into : undefined;
  // 变种定下来以后，后续单独沾上的元素不能冲掉这一茬的来路。
  if (into || !traceOf(e)?.into && (pair || (traceOf(e)?.steps.length ?? 0) < 2)) traces.set(e, { steps, into });
  return into;
}

export function recordGoal(w: World, owner: string, item: string) {
  const a = w.game.players.get(owner)?.attach;
  if (!a || a.earned?.includes(item) || !GOALS.some(g => g.item === item)) return;
  a.earned = [...(a.earned ?? []), item];
}

interface Notice { owner: string; a: ArrayView; at: number; drop?: DropEnt }
interface Book { seen: Set<string>; pending: Map<string, Notice> }
const book = (w: World): Book => w.state.arrays ??= { seen: new Set(), pending: new Map() };
function send(w: World, key: string, note: Notice) {
  const p = w.game.players.get(note.owner);
  if (!p?.conn || !w.players.has(p.id) || w.time < note.at) { book(w).pending.set(key, note); return; }
  w.game.send(p, { m: 'array', a: note.a }); book(w).pending.delete(key);
}
export function flushCards(w: World) {
  if (w.state.arrays) for (const [key, note] of book(w).pending) send(w, key, note);
}
function discover(w: World, owner: string, a: ArrayView, drop?: DropEnt) {
  const key = owner + (a.react ? ':r:' + a.react : ':i:' + a.item), { seen } = book(w);
  if (seen.has(key)) return;
  seen.add(key);
  // 留出一轮传递的时间，入箱时提前发；手收或反应无需等。
  send(w, key, { owner, a, at: w.time + (drop ? 3 : 0), drop });
}
export function reacted(w: World, src: ArraySource, react: string) {
  discover(w, src.owner, { steps: src.steps, react });
}
export function produced(w: World, e: Ent, item: string, src?: ArraySource, d?: DropEnt | null) {
  const owner = src?.owner ?? (e.kind === 'plot' ? e.owner : d?.owner);
  if (!owner) return;
  recordGoal(w, owner, item);
  const prev = traceOf(e)?.steps ?? [], tail = src?.steps ?? [];
  let steps = prev;
  if (tail.length > 1 || !prev.length) steps = tail;
  else if (tail.length && tail[0] !== prev.at(-1)) steps = [...prev, tail[0]];
  discover(w, owner, { item, steps }, d ?? undefined);
}

/** 只有正在被吸的东西过箱才收，满箱剩下的仍在原来那堆。 */
export function catchDrop(w: World, d: DropEnt, by?: ArraySource, x = d.x, z = d.z) {
  if (d.dead) return true;
  // 一拍能飞过整只箱子，量箱子到这一段路的最短距离。
  const dx = d.x - x, dz = d.z - z, len = dx * dx + dz * dz;
  let n = d.stack.n;
  for (const box of ofType(w, 'chest')) {
    if (box.dead || box.carried !== undefined) continue;
    const k = len && Math.max(0, Math.min(1, ((box.x - x) * dx + (box.z - z) * dz) / len));
    if (Math.hypot(x + k * dx - box.x, z + k * dz - box.z) > ATTACH.chest) continue;
    n = stash(w, box.x, box.z, { ...d.stack, n }, 0);
    if (!n) break;
  }
  if (n === d.stack.n) return false;
  if (w.state.arrays) for (const [key, note] of book(w).pending) if (note.drop === d) {
    const step = by?.steps.at(-1);
    if (step && step !== note.a.steps.at(-1)) note.a.steps = [...note.a.steps, step];
    note.drop = undefined; note.at = w.time; send(w, key, note);
  }
  if (n) { d.stack.n = n; w.touch(d); return false; }
  w.remove(d); return true;
}
export function drawDrop(w: World, d: DropEnt, by: ArraySource, k: number) {
  const { x, z } = d, t = Math.min(1, k);
  d.magnet = undefined; d.x += (by.x - x) * t; d.z += (by.z - z) * t;
  if (catchDrop(w, d, by, x, z)) return;
  d.y = w.terrain.height(d.x, d.z) + .5; w.reindex(d); w.touch(d);
}
