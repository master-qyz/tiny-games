import { ATTACH as A, ATTACH_BEASTS, SPREADS, VERBS, perchOf, type Rider, type Verb } from '../../shared/data/attach';
import { footprint, quarterOf } from '../../shared/building';
import { getCrop } from '../../shared/data';
import type { WorldFx } from '../../shared/types';
import { isUnit, type BldEnt, type CastCtx, type Ent, type PlayerEnt } from '../ents';
import type { World } from '../world';
import { svc } from '../services';
import { later } from '../combat/state';
import { fadeMarks, markLife, type Pulse } from '../combat/react';
import { push } from '../combat/motion';
import { drawDrop, flushCards, type ArraySource } from './array';
import { home, type Field, type Plot } from './home/common';
import { boostGrow, ripe, show, sow } from './home/plots';

export type Host = BldEnt | Plot;
export interface PlotData {
  _lesson?: boolean; _target?: number; wheat?: 'dry' | 'green' | 'purple';
  _seed?: string; _root?: number; _idle?: number; _ready?: number; hosts?: Rider[];
  _move?: number; lit?: boolean; floating?: boolean; _heat?: Field; _until?: number;
}
const kind = (e: Host) => e.kind === 'plot' ? 'plot' : perchOf(e.def.id)!;
export const hosts = (e: Host): Rider[] => e.data?.hosts ?? [];
export function getHost(w: World, id: number): Host | undefined {
  const e = w.get(id); if (!e || e.dead) return;
  if (e.kind === 'bld' && perchOf(e.def.id)) return e;
  if (e.kind === 'plot' && e.crop === 'pumpkin') return w.get<Plot>(e.data?._root) ?? e;
}
const patch = (w: World, e: Host) => e.kind === 'plot' && e.data?._seed === 'pumpkin'
  ? [...home(w).plots].filter(p => p.data?._seed === 'pumpkin') : [e];

export function setHosts(w: World, e: Host, l: Rider[]) {
  // 九格共用一藤，只有落手的那格负责计时、连锁，九格各自长熟与收获。
  for (const q of patch(w, e)) {
    const d = q.data ??= {}; d.hosts = l; d._idle = w.time + A.idle;
    if (q.kind === 'plot') {
      const v = l[0] && ATTACH_BEASTS[l[0].sp].verb;
      d._root = l.length ? e.id : undefined; d.lit = v === 'heat'; d.floating = v === 'pull';
      if (d.lit) q.lit = A.idle * 2;
    }
    w.touch(q);
  }
}

function extinguish(w: World, e: Host) {
  const d = e.data!;
  if (d._heat) home(w).fields = home(w).fields.filter(f => f !== d._heat);
  delete d._heat; delete d._until; delete d.lit; w.touch(e);
}
export function carry(w: World, p: PlayerEnt, e: BldEnt) {
  if (e.dead || e.owner !== p.pid || e.carried !== undefined || p.attach!.carrying !== undefined) return;
  if (!perchOf(e.def.id) && e.def.func.t !== 'chest') return;
  // 坐标留作放不下时的退路。carried 让两端同时撤碰撞，搬运中不参与作业。
  p.attach!.carrying = e.id; e.carried = p.id; e.data._move = (e.data._move ?? 0) + 1;
  extinguish(w, e);
}
function fits(w: World, e: BldEnt, x: number, z: number) {
  const at = w.state.yard, a = A.yard, [u, v] = footprint(e.def, quarterOf(e.rot));
  if (!at || !Number.isFinite(x) || !Number.isFinite(z) || x - u < at.x + a.left || x + u > at.x + a.right
    || z - v < at.z + a.back || z + v > at.z + a.front) return false;
  const t = w.terrain, y = t.height(x, z);
  for (const i of [-u, 0, u]) for (const j of [-v, 0, v]) {
    if (w.isVoid(x + i, z + j) || w.isWater(x + i, z + j) || Math.abs(t.height(x + i, z + j) - y) > .2) return false;
  }
  const overlaps = (q: { x: number; z: number }, hx: number, hz: number) =>
    Math.abs(q.x - x) < u + hx && Math.abs(q.z - z) < v + hz;
  if (t.solids.some(s => !s.decor && s.y1 > y && s.y0 < y + e.height && overlaps(s, s.hx, s.hz))) return false;
  let ok = true;
  w.each(x, z, e.radius + 6, q => {
    if (q === e) return;
    if (q.kind === 'bld' ? overlaps(q, ...footprint(q.def, quarterOf(q.rot))) : overlaps(q, q.radius, q.radius)) ok = false;
  });
  return ok;
}
export function putDown(w: World, p: PlayerEnt, x?: number, z?: number) {
  const a = p.attach; if (a?.carrying === undefined) return;
  const e = w.get(a.carrying); delete a.carrying;
  if (e?.kind !== 'bld' || e.carried !== p.id) return;
  if (x !== undefined && z !== undefined && fits(w, e, x, z)) {
    e.x = x; e.z = z; e.y = w.terrain.height(x, z); w.reindex(e);
  } else if (x !== undefined || z !== undefined) svc.toast(p, '这里放不下，已放回原处');
  delete e.carried; e.data._idle = w.time + A.idle; w.touch(e);
}

const mineral = (t: Ent) => t.kind === 'node' && t.def.need.includes('mine');
const target = (t: Ent, v: Verb) => !t.dead && t.carried === undefined && (t.kind !== 'node' || t.hp > 0)
  && (v === 'pull' ? t.kind === 'drop' || mineral(t)
    : t.kind === 'plot' || t.kind === 'node' || t.kind === 'drop' || t.kind === 'chest' || t.kind === 'bld' || isUnit(t) && t.hp > 0);
function priority(t: Ent, v: Verb) {
  switch (v) {
    case 'rain': return t.kind === 'plot' ? t.water : t.wet === 'water' ? 2 : 1;
    case 'zap':
      if (t.wet === 'water' || t.kind === 'plot' && t.water >= .6 || isUnit(t) && t.gauges.water) return 0;
      if (t.kind === 'node' && t.def.id.includes('iron') || t.kind === 'drop' && t.stack.id.includes('iron')) return 1;
      return isUnit(t) ? 2 : 3;
    case 'reap': return t.kind === 'plot' && ripe(t) ? 0 : t.kind === 'node' && t.def.kind === 'tree' ? 1 : 2;
    case 'slam': return mineral(t) ? 0 : 1;
    case 'pull': return t.kind === 'drop' ? 0 : 1;
    case 'heat': return 0;
  }
}
function spread(w: World, e: Host, v: Verb, size: number, extra: number) {
  const s = SPREADS[kind(e)], r = s.r * size, from = patch(w, e), near = new Map<Ent, number>();
  // 圈铺满了，副灵多带两处圈外沿的目标。点选和聚焦则多选两个落点。
  const edge = !s.pick && !s.focus && extra ? 2 : 0;
  for (const f of from) w.each(f.x, f.z, r + edge, (t, d) => {
    if (d > r + edge || t === e && e.kind !== 'plot' || !target(t, v)) return;
    near.set(t, Math.min(d, near.get(t) ?? Infinity));
  });
  const order = [...near.keys()].sort((a, b) => priority(a, v) - priority(b, v) || near.get(a)! - near.get(b)! || a.id - b.id);
  // 石灯本来会对准最近的人或掉落。教学时固定落点，别让走近看的人挡掉这一束火。
  if (e.data?._target) return order.filter(t => t.id === e.data!._target);
  // 教学田六格同一畦，第一道电沿湿土传遍整畦，另一束接井。之后恢复竹灯的三次点选。
  if (e.data?._lesson && v === 'zap') return order.filter(t => t.kind === 'plot' || t.kind === 'bld' && t.def.id === 'well');
  if (s.pick) return order.slice(0, s.pick + extra);
  if (!s.focus) return order.filter(t => near.get(t)! <= r || extra-- > 0);
  const hit = new Set<Ent>(), splash = s.focus.r * size;
  let left = 1 + extra;
  for (const q of order) {
    if (hit.has(q)) continue;
    w.each(q.x, q.z, splash, (t, d) => { if (d <= splash && (t !== e || e.kind === 'plot') && target(t, v)) hit.add(t); });
    if (!--left) break;
  }
  return [...hit];
}
function light(w: World, e: Host, k: number, r: number) {
  const d: PlotData = e.data ??= {};
  d.lit = true; d._until = Math.max(d._until ?? 0, w.time + 15 * k);
  if (d._heat) d._heat.eff = k;
  else {
    d._heat = { kind: 'heat', x: e.x, z: e.z, r, eff: k };
    home(w).fields.push(d._heat);
  }
  w.touch(e);
}
const effects: Record<Verb, WorldFx> = {
  rain: { water: 1 }, zap: { charge: 1 }, heat: { heat: 1, light: .25 },
  slam: { mine: 6 }, reap: { chop: 10, reap: 1 }, pull: { mine: 2.5 },
};
function work(w: World, e: Host, sp: string, hit: Ent[], k: number) {
  const v = ATTACH_BEASTS[sp].verb, el = VERBS[v].el, perch = kind(e);
  const by: ArraySource = { owner: e.owner, x: e.x, z: e.z, steps: [{ sp, perch }], pull: v === 'pull' ? k : undefined };
  const ctx = svc.makeCtx(null, el ?? 'rock', { key: 'facility', array: by, species: sp, mul: k, ox: e.x, oy: e.y, oz: e.z });
  const pulse: Pulse = { after: [], areas: new Map(), nodes: new Map() };
  if (el) {
    // 发出动作的家什本身也沾元素，不占点选名额。
    if (e.kind === 'bld') markLife(w, null, e, el, ctx, pulse);
    for (const t of hit) if (target(t, v)) markLife(w, null, t, el, ctx, pulse);
    for (const resolve of pulse.after) resolve();
  }
  const fx: WorldFx = {};
  for (const key of Object.keys(effects[v]) as (keyof WorldFx)[]) fx[key] = effects[v][key]! * k;
  if (v === 'heat') light(w, e, k, 2);
  else if (e.kind === 'bld' && e.def.func.t === 'light') {
    e.data.lit = true; e.data._until = Math.max(e.data._until ?? 0, w.time + 5 * k); w.touch(e);
  }
  for (const t of hit) {
    if (!target(t, v)) continue;
    if (v === 'pull' && t.kind === 'drop') { drawDrop(w, t, by, k); continue; }
    if (v === 'heat' && t.kind === 'bld' && t.def.func.t === 'light') light(w, t, k, 2);
    if (isUnit(t)) {
      if (v === 'heat' && t.kind === 'player') {
        svc.applyStatus(w, t, { id: 'warm', dur: 15 * k }); svc.heal(w, null, t, t.stats.maxHp * .22 * k);
      }
      if (v === 'zap' && t.kind === 'player') svc.applyStatus(w, t, { id: 'slow', dur: .4 * k, power: .1 });
      if (v === 'zap' && (t.kind === 'beast' || t.faction !== 'player')) svc.applyStatus(w, t, { id: 'stun', dur: 3 * k });
      if (v === 'slam' && t.kind === 'beast') {
        const a = Math.atan2(t.x - e.x, t.z - e.z); push(w, t, Math.sin(a) * 5 * k, Math.cos(a) * 5 * k, 2 * k);
      }
    } else {
      // 反应先打裂、这一击才采尽的矿或树，也让采集系统按同一次反应结算。
      const cause = pulse.nodes.get(t.id);
      svc.worldHit(w, null, t, fx, cause ?? ctx);
    }
  }
}

interface Chain { seen: Set<number>; n: number }
function run(w: World, e: Host, chain?: Chain) {
  const [first, second] = hosts(e);
  if (!first || e.dead || e.carried !== undefined) return;
  const d = e.data!, move = d._move, s = SPREADS[kind(e)], mods = second && ATTACH_BEASTS[second.sp].mods;
  const extra = mods?.find(m => m.k === 'multi')?.add ?? 0, size = mods?.find(m => m.k === 'area')?.mul ?? 1;
  const k = (s.focus?.k ?? 1) * (chain ? 1 : .5), n = chain ? chain.n++ : -1;
  if (chain) { d._idle = w.time + A.idle; d._ready = w.time + A.knock; }
  const active = () => !e.dead && e.carried === undefined && d._move === move && hosts(e)[0] === first;
  function fire(rider: Rider, power: number) {
    if (!active() || !hosts(e).includes(rider)) return;
    const { sp } = rider, hit = spread(w, e, ATTACH_BEASTS[sp].verb, size, extra);
    const moved = hit.map(t => t.kind === 'bld' ? t.data._move : undefined);
    w.fx({ f: 'knock', id: e.id, sp, n, x: e.x, y: e.y, z: e.z, hit: hit.map(t => t.id) });
    if (chain) for (const t of hit) {
      const q = getHost(w, t.id);
      if (!q || chain.seen.has(q.id) || !hosts(q).length) continue;
      chain.seen.add(q.id);
      const at = q.data?._move;
      later(w, A.hop - 1e-6, () => { if (active() && q.data?._move === at) run(w, q, chain); });
    }
    later(w, A.delay - 1e-6, () => {
      if (!active() || !hosts(e).includes(rider)) return;
      // 副灵出手时前一轮尚未落地，吸取按落地时重选，才能带走刚收下的东西。
      const v = ATTACH_BEASTS[sp].verb;
      const targets = v === 'pull' ? spread(w, e, v, size, extra)
        : hit.filter((t, i) => t.kind !== 'bld' || t.data._move === moved[i]);
      work(w, e, sp, targets, power);
    });
  }
  fire(first, k);
  if (second && !extra && size === 1) later(w, A.echo - 1e-6, () => fire(second, k * .5));
}
export function knock(w: World, e: Host, seen = new Set<number>()) {
  if (!hosts(e).length || seen.has(e.id) || e.carried !== undefined || w.time < (e.data!._ready ?? 0) - 1e-6) return;
  seen.add(e.id); run(w, e, { seen, n: 0 });
}
export function touchHost(w: World, id: number, ctx: CastCtx) {
  const e = getHost(w, id); if (e && ctx.round) knock(w, e, ctx.round.seen);
}
export function tickHome(w: World) {
  fadeMarks(w); flushCards(w);
  if (w.game.tickN % 5) return;
  const h = home(w);
  for (const q of [...h.all, ...h.plots]) {
    const d = q.data;
    if (q.dead || !d || q.carried !== undefined) continue;
    if (d._until && w.time >= d._until) extinguish(w, q);
    if (d._heat && !h.fields.includes(d._heat)) h.fields.push(d._heat);
    if (q.kind === 'plot' && d._seed) {
      if (d.lit) q.lit = Math.max(1, q.lit ?? 0);
      if (!q.crop) sow(w, q, d._seed);
      if (!d.wheat && !ripe(q)) { boostGrow(q, (getCrop(d._seed)?.grow ?? 300) / 64); show(w, q); }
    }
    if (d._lesson || !d.hosts?.length || d._root && d._root !== q.id || w.time < (d._idle ?? Infinity) - 1e-6) continue;
    d._idle = w.time + A.idle; run(w, q);
  }
}
