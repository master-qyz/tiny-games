/** 变身。客户端只拿格数、剑位和预判，充能、冷却和命中都由当前世界判。 */
import { ULT_RULE as R, ULT_STYLES as A, markBonus, canBurst, styleOf, type UltGauge, type UltPin } from '../../shared/data/ult-styles';
import { ACTIVE_SLOTS } from '../../shared/types';
import { DT, MORPH } from '../../shared/constants';
import { damage, masteryRank } from '../../shared/formulas';
import type { CastCtx, PlayerEnt, Unit } from '../ents';
import type { World } from '../world';
import { cs, here, hyp, later, uc } from './state';
import { around, clip, isFoe, los, mid, segUnit, type Pt } from './geom';
import { applyStatus, clearStatus, disabled, getStatus, hasStatus } from './status';
import { deal, exposedMul, makeCtx } from './damage';

export interface ArtState {
  gauge: UltGauge; marks: Set<Unit>; next: number; cut: number; kill: number; jump: number; dodge: number;
  awakened: number; recent: number[]; pending: Pt[]; floor: Record<string, number>; winding?: boolean;
}
const pos = ({ x, y, z }: Pt) => ({ x, y, z });
const point = (u: Pt): [number, number, number] => [u.x, u.y, u.z];
export function startArt(w: World, p: PlayerEnt) {
  const o = p.ultOn;
  if (!o) return;
  const style = styleOf(p.compiled.skills.armor?.species ?? o.sp);
  const gauge = Object.assign(o, { style, seg: 0, pins: [] as UltPin[] });
  uc(p).art = { gauge, marks: new Set(), awakened: 1, recent: [], pending: [], next: 0, cut: 0, kill: 0, jump: 0, dodge: 0, floor: {} };
}
export function clearArt(w: World, p: PlayerEnt) {
  const s = uc(p), a = s.art; if (!a) return;
  for (const u of a.marks) clearStatus(w, u, 'ultmark', p.id);
  s.art = undefined;
  if (p.ultOn) { delete p.ultOn.style; delete p.ultOn.seg; delete p.ultOn.pins; }
}
export function gaugeView(p: PlayerEnt) {
  const o = p.ultOn;
  if (o?.style) return { style: o.style, seg: o.seg!, pins: o.pins!.map(q => ({ ...q })) };
}
function countMarks(w: World, p: PlayerEnt, a: ArtState) {
  let sum = 0;
  for (const u of a.marks) {
    const mark = getStatus(u, 'ultmark', p.id);
    if (!here(w, u) || !mark || !isFoe(p, makeCtx(p, 'thunder'), u)) {
      if (mark) clearStatus(w, u, 'ultmark', p.id);
      a.marks.delete(u);
    } else sum += mark.stack;
  }
  if (a.gauge.seg !== Math.min(9, sum)) { a.gauge.seg = Math.min(9, sum); p.mrev++; }
}
function charge(w: World, p: PlayerEnt, a: ArtState) {
  if (a.next > w.time + 1e-6 || !a.pending.length) return;
  const t = a.pending.shift()!, g = a.gauge;
  a.next = w.time + R.hitGap; g.seg++; p.mrev++;
  if (g.style !== 'recall' || g.seg % A.recall.perPin) return;
  const rot = Math.atan2(t.x - p.x, t.z - p.z), dx = Math.sin(rot), dz = Math.cos(rot);
  const d = clip(w, { ...t, y: t.y + .8 }, dx, 0, dz, A.recall.behind, p.team);
  const x = t.x + dx * d, z = t.z + dz * d;
  const pin = { id: w.game.nextId(), x, z, y: w.isVoid(x, z) ? t.y : w.ground(x, z, t.y + 1) };
  g.pins.push(pin); w.touch(p); w.fx({ f: 'ultpin', src: p.id, ...pin });
}
export function tickArt(w: World, p: PlayerEnt) {
  const a = uc(p).art; if (!a) return;
  if (a.gauge.style === 'mark') countMarks(w, p, a); else charge(w, p, a);
}
export function artHit(w: World, p: PlayerEnt, u: Unit, ctx: CastCtx) {
  const a = uc(p).art;
  if (!a || p.ultOn?.rise !== undefined || ctx.follow || ctx.skillId?.startsWith('tool:')) return;
  const basic = ctx.key === 'basic' && !ctx.periodic;
  const skill = ctx.key !== 'proc' && ctx.key !== 'basic' && !!ctx.extend;
  if (!basic && !skill) return;
  if (basic && w.time + 1e-6 >= a.cut) {
    a.cut = w.time + R.hitGap;
    for (const k of ACTIVE_SLOTS) if (p.cds[k]) p.cds[k] = Math.max(0, p.cds[k] - R.cut * MORPH.flow * (1 + (getStatus(p, 'overclock')?.power ?? 0)));
  }
  if (a.gauge.style === 'mark') {
    const marked = ctx.batch && (ctx.batch.marks ??= new Set());
    if (marked?.has(u.id)) return;
    marked?.add(u.id);
    applyStatus(w, u, { id: 'ultmark', dur: A.mark.life }, p);
    a.marks.add(u); countMarks(w, p, a); return;
  }
  // 幻技只认第一次，第二格留到下一拍。普攻扫中多只仍只占一拍。
  if (ctx.extend?.used || basic && (a.next > w.time + 1e-6 || a.pending.length)) return;
  for (let i = 0; i < (basic ? 1 : 2) && a.gauge.seg + a.pending.length < 9; i++) a.pending.push(pos(u));
  charge(w, p, a);
}
export function artKill(w: World, p: PlayerEnt) {
  const a = uc(p).art; if (!a || !p.ultOn || w.time + 1e-6 < a.kill) return;
  a.kill = w.time + R.killGap; for (const k of ACTIVE_SLOTS) delete p.cds[k];
}
export function waitTime(w: World, p: PlayerEnt, key: string) {
  const raw = p.cds[key] ?? 0, a = uc(p).art;
  if (!a || !p.ultOn || key === 'dodge' || key === 'basic') return raw;
  const buff = getStatus(p, 'overclock'), fast = buff?.power ?? 0, end = p.ultOn!.left + (p.ultOn!.rise ?? 0);
  let t = 0, left = raw;
  for (const at of [end, buff?.left ?? 0, Infinity].sort((x, y) => x - y)) {
    const speed = (t < end ? MORPH.flow : 1) * (t < (buff?.left ?? 0) ? 1 + fast : 1);
    if (left <= (at - t) * speed) return Math.max(0, (a.floor[key] ?? 0) - w.time, t + left / speed);
    left -= (at - t) * speed; t = at;
  }
  return raw;
}
/** 按本次施法整组替换，保留同一招的多只蜂、多道场，不触发被替换者的到期爆炸。 */
export function replaceCast(w: World, p: PlayerEnt, ctx: CastCtx) {
  const s = uc(p), a = s.art, casts = s.casts ??= new Map(), key = ctx.skillId!;
  const prev = casts.get(key);
  casts.set(key, ctx.batch = {});
  if (!a) return;
  if (prev) prev.retired = true;
  // 返还、刷新叠加时仍能接着放，连续两轮以后的杀伤按衰减算。
  if (a.recent.length > R.chainLimit) a.recent.shift();
  a.recent.push(w.time);
  a.floor[ctx.key] = w.time + R.minCd;
  const st = cs(w), old = (c: CastCtx) => {
    if (c.skillId !== ctx.skillId) return false;
    if (c.batch) c.batch.retired = true;
    return true;
  };
  st.summons = st.summons.filter(id => {
    const s = w.unit(id);
    if (s?.kind !== 'summon' || s.owner !== p.id || !old(s.ctx)) return true;
    s.dead = true; w.fx({ f: 'die', id, ...pos(s) }); return false;
  });
  for (const list of [st.zones, st.beams, st.orbits, st.traps, st.walls]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i]; if (o.caster !== p || !old(o.ctx)) continue;
      const e = w.get(o.id); if (e?.kind === 'wall') e.dead = true;
      w.fx({ f: 'end', id: o.id }, p.x, p.z); list.splice(i, 1);
    }
  }
}
function forward(w: World, p: PlayerEnt, rot: number, length: number, width: number) {
  const dx = Math.sin(rot), dz = Math.cos(rot), ctx = makeCtx(p, 'wood'), origin = { ...pos(p), y: p.y + 1 };
  const len = clip(w, origin, dx, 0, dz, length, p.team);
  const depth = (u: Unit) => (u.x - p.x) * dx + (u.z - p.z) * dz;
  const foes = around(w, p.x, p.y, p.z, len + width, u => isFoe(p, ctx, u) && depth(u) >= -u.radius && depth(u) <= len + u.radius
    && Math.abs((u.x - p.x) * dz - (u.z - p.z) * dx) <= width / 2 + u.radius && los(w, origin, { ...pos(u), y: mid(u) }, p.team), 3);
  return { len, foes: foes.sort((a, b) => depth(a) - depth(b)) };
}
function direct(w: World, p: PlayerEnt, u: Unit, power: number) {
  const n = damage(p.stats.atk, power, u.stats.def, 1) * exposedMul(p, u);
  deal(w, u, n, { src: p, echo: true, ctx: makeCtx(p, 'wood', { follow: true, skillId: 'ult.direct' }) });
}
export function wave(w: World, p: PlayerEnt, rot: number, delay: number) {
  const a = uc(p).art; if (!a) return;
  const hand = p.compiled.basic.type;
  const run = () => {
    if (uc(p).art !== a || !p.hp) return;
    const { len, foes } = forward(w, p, rot, hand === 'bow' ? R.bow : R.length, R.width);
    w.fx({ f: 'ultwave', src: p.id, ...pos(p), y: p.y + (hand === 'hammer' ? .08 : .9), rot, len, w: R.width });
    for (const u of foes.slice(0, R.cap)) direct(w, p, u, R.wave);
  };
  if (delay) later(w, delay, run, p); else run();
}
function paths(w: World, p: PlayerEnt, pins: UltPin[]) {
  const ctx = makeCtx(p, 'rock');
  return pins.map(q => {
    const r = hyp(q.x - p.x, q.z - p.z) + A.recall.width;
    return around(w, p.x, p.y, p.z, r, u => isFoe(p, ctx, u) && !hasStatus(u, 'invuln')
      && segUnit(q.x, q.y + .8, q.z, p.x, p.y + .8, p.z, u, A.recall.width / 2) >= 0, Math.abs(p.y - q.y) + 3);
  });
}
export function preview(w: World, p: PlayerEnt) {
  const g = gaugeView(p); if (!g || g.style !== 'recall') return g;
  return { ...g, cuts: [...new Set(paths(w, p, g.pins).flat().map(u => u.id))] };
}
export function burst(w: World, p: PlayerEnt, rot: number) {
  const a = uc(p).art;
  if (!a || p.ultOn?.rise !== undefined || a.winding || !p.hp || p.downed !== undefined) return false;
  if (a.gauge.style === 'mark') countMarks(w, p, a);
  const g = a.gauge, { style, pins, seg } = g;
  if (disabled(p) || hasStatus(p, 'silence')) return false;
  if (!canBurst(g)) return false;
  g.seg = 0; g.pins = []; a.pending.length = 0; if (pins.length) w.touch(p); else p.mrev++;
  const lo = p.save.presets[p.save.preset];
  const awake = ACTIVE_SLOTS.filter(k => p.compiled.skills[k] && masteryRank(p.save.beasts.find(b => b.uid === lo?.[k])?.mastery ?? 0) >= 2);
  const power = a.awakened = 1 + awake.length * R.awakened;
  const fx = (pts?: [number, number, number][]) => w.fx({ f: 'ultburst', src: p.id, style, rot, ...pos(p), n: pts?.length ?? seg, pts });
  if (style === 'nine') {
    a.winding = true; p.rot = rot;
    applyStatus(w, p, { id: 'invuln', dur: A.nine.wind + DT }, p);
    w.fx({ f: 'cast', src: p.id, key: 'attack', anim: 'raise', dur: A.nine.wind });
    later(w, A.nine.wind - 1e-6, () => {
      if (uc(p).art !== a || !p.hp) return;
      a.winding = false; fx();
      for (const u of forward(w, p, rot, A.nine.reach, A.nine.span).foes) direct(w, p, u, power * A.nine.power);
    }, p);
  } else if (style === 'mark') {
    const enemies = [...a.marks], mult = power * A.mark.power * markBonus(enemies.length);
    a.marks.clear(); fx(enemies.map(point));
    for (const u of enemies) {
      const n = getStatus(u, 'ultmark', p.id)?.stack ?? 0;
      clearStatus(w, u, 'ultmark', p.id); if (n) direct(w, p, u, mult * n);
    }
  } else if (style === 'recall') {
    fx(pins.map(point));
    const times = new Map<Unit, number>();
    for (const line of paths(w, p, pins)) for (const u of line) {
      const n = times.get(u) ?? 0; times.set(u, n + 1);
      direct(w, p, u, power * A.recall.power * (1 + n * A.recall.overlap));
    }
  }
  return true;
}
