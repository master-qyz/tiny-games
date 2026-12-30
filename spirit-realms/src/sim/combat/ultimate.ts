/** 变身。客户端只拿格数、剑位和预判，充能、冷却和命中都由当前世界判。 */
import { ULT_RULE as R, ULT_STYLES as A, markBonus, canBurst, styleOf, spiritCount, type UltGauge, type UltPin } from '../../shared/data/ult-styles';
import { ULT_BEASTS, type UltVariant } from '../../shared/data/ult-beasts';
import { anchorPoint, clearGround, field, leaveShadow, shadowPath } from './ult-ground';
import { openDrum, tapDrum, tickDrum, type Drum, type Press } from './ult-beat';
import { returnShadow } from '../systems/progress/move';
import { bonus, circle, extra, flower, orders, party } from './ult-effects';
import { ACTIVE_SLOTS } from '../../shared/types';
import { DT, MORPH } from '../../shared/constants';
import { damage, masteryRank } from '../../shared/formulas';
import type { CastCtx, PlayerEnt, Unit } from '../ents';
import type { World } from '../world';
import { cs, here, hyp, later, uc } from './state';
import { around, clip, isFoe, los, mid, segUnit, type Pt } from './geom';
import { addShield, applyStatus, clearStatus, disabled, getStatus, hasStatus } from './status';
import { deal, exposedMul, makeCtx } from './damage';

export interface ArtState {
  fire?: Map<Unit, number>; drum?: Drum; press?: number;
  variant?: UltVariant; set: Extract<UltVariant, { set: unknown }>['set']; used: Set<number>;
  hurt: number; hurtAt: number; command?: { id: number; split: boolean };
  gauge: UltGauge; marks: Set<Unit>; next: number; cut: number; kill: number; jump: number; dodge: number;
  awakened: number; recent: number[]; pending: Pt[]; floor: Record<string, number>; winding?: boolean;
}
const pos = ({ x, y, z }: Pt) => ({ x, y, z });
const point = (u: Pt): [number, number, number] => [u.x, u.y, u.z];
export function startArt(w: World, p: PlayerEnt) {
  const o = p.ultOn;
  if (!o) return;
  const sp = p.compiled.skills.armor?.species ?? o.sp, style = styleOf(sp);
  const variant = ULT_BEASTS[sp]?.variant;
  const set = variant && 'set' in variant ? variant.set : {};
  const gauge = Object.assign(o, { style, seg: 0, pins: [] as UltPin[] });
  uc(p).art = { variant, set, used: new Set(), hurt: 0, hurtAt: 0, gauge, marks: new Set(), awakened: 1, recent: [], pending: [], next: 0, cut: 0, kill: 0, jump: 0, dodge: 0, floor: {} };
}
export function clearArt(w: World, p: PlayerEnt) {
  const s = uc(p), a = s.art; if (!a) return;
  for (const u of a.marks) clearStatus(w, u, 'ultmark', p.id);
  clearGround(w, p, a); delete a.gauge.beatTime;
  s.art = undefined;
  if (p.ultOn) { delete p.ultOn.style; delete p.ultOn.seg; delete p.ultOn.pins; }
}
export function gaugeView(p: PlayerEnt): UltGauge | undefined {
  const o = p.ultOn;
  if (o?.style) return { style: o.style, seg: o.seg!, pins: o.pins!.map(q => ({ ...q })),
    ...(o.anchor && { anchor: [...o.anchor] as [number, number, number], radius: o.radius, embers: o.embers?.map(([id, n]) => [id, n] as [number, number]) }),
    ...(o.beatTime !== undefined && { beatTime: o.beatTime }) };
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
  if (g.style === 'field' && g.seg === A.field.plantAt) field(w, p, a);
  if (g.style === 'shadow' && g.seg === A.shadow.anchorAt) leaveShadow(w, p, a);
  if (g.style !== 'recall' || g.seg % A.recall.perPin) return;
  const rot = Math.atan2(t.x - p.x, t.z - p.z), dx = Math.sin(rot), dz = Math.cos(rot);
  const d = clip(w, { ...t, y: t.y + .8 }, dx, 0, dz, a.set.behind ?? A.recall.behind, p.team);
  const x = t.x + dx * d, z = t.z + dz * d;
  const pin = { id: w.game.nextId(), x, z, y: w.isVoid(x, z) ? t.y : w.ground(x, z, t.y + 1) };
  g.pins.push(pin); w.touch(p); w.fx({ f: 'ultpin', src: p.id, ...pin });
}
export function tickArt(w: World, p: PlayerEnt) {
  const a = uc(p).art; if (!a) return;
  const g = a.gauge;
  if (g.style === 'mark') countMarks(w, p, a); else charge(w, p, a);
  if (g.style === 'field' && g.anchor) field(w, p, a);
  if (g.style === 'shadow' && g.seg >= A.shadow.anchorAt) leaveShadow(w, p, a);
  if (a.drum) tickDrum(w, p, a);
}
export function braceHurt(w: World, p: PlayerEnt) {
  const a = uc(p).art;
  if (!a || p.ultOn?.rise !== undefined || a.hurt >= A.brace.hurtCap || a.hurtAt > w.time + 1e-6 || a.gauge.seg + a.pending.length >= 9) return;
  a.hurt += A.brace.hurtGain; a.hurtAt = w.time + A.brace.hurtGap;
  a.pending.push(pos(p)); charge(w, p, a);
}
export function artHit(w: World, p: PlayerEnt, u: Unit, ctx: CastCtx) {
  const a = uc(p).art;
  if (!a || p.ultOn?.rise !== undefined || ctx.follow || ctx.skillId?.startsWith('tool:')) return;
  const basic = ctx.key === 'basic' && !ctx.periodic;
  const skill = !!ctx.extend && (ctx.key === 'combo' || ACTIVE_SLOTS.some(k => k === ctx.key));
  if (!basic && !skill) return;
  if (basic && w.time + 1e-6 >= a.cut) {
    a.cut = w.time + R.hitGap;
    for (const k of ACTIVE_SLOTS) if (p.cds[k]) p.cds[k] = Math.max(0, p.cds[k] - R.cut * MORPH.flow * (1 + (getStatus(p, 'overclock')?.power ?? 0)));
  }
  if (a.gauge.style === 'mark') {
    const marked = ctx.batch && (ctx.batch.marks ??= new Set());
    if (marked?.has(u.id)) return;
    marked?.add(u.id);
    applyStatus(w, u, { id: 'ultmark', dur: a.set.life ?? A.mark.life }, p);
    a.marks.add(u); countMarks(w, p, a);
    extra(w, p, a.variant, a.used, 'stack', u, { seg: a.gauge.seg, layers: getStatus(u, 'ultmark', p.id)?.stack });
    return;
  }
  // 满旗和限流期也能改令。同次扫中多人只听第一个目标。
  if (a.gauge.style === 'pack' && !ctx.extend?.used && !ctx.batch?.ordered) {
    (ctx.batch ??= {}).ordered = true;
    a.command = { id: u.id, split: skill };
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
  return deal(w, u, n, { src: p, echo: true, ctx: makeCtx(p, 'wood', { follow: true, skillId: 'ult.direct' }) });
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
  const ctx = makeCtx(p, 'rock'), width = uc(p).art?.set.line ?? A.recall.width;
  return pins.map(q => {
    const r = hyp(q.x - p.x, q.z - p.z) + width;
    return around(w, p.x, p.y, p.z, r, u => isFoe(p, ctx, u) && !hasStatus(u, 'invuln')
      && segUnit(q.x, q.y + .8, q.z, p.x, p.y + .8, p.z, u, width / 2) >= 0, Math.abs(p.y - q.y) + 3);
  });
}
export function preview(w: World, p: PlayerEnt) {
  const g = gaugeView(p), a = uc(p).art;
  if (g && a) {
    if (g.style === 'shadow') Object.assign(g, shadowPath(w, p, a));
    if (a.drum) { g.beatStart = a.drum.at; g.beatMask = a.drum.mask; g.tolerance = a.set.tolerance; }
    if (a.winding) g.blocked = '正在举刃';
    if (disabled(p) || hasStatus(p, 'silence')) g.blocked = '受控中，暂不能放绝技';
  }
  if (g?.style === 'pack') return { ...g, order: orders(w, p, uc(p).art?.command).order };
  if (g?.style !== 'recall') return g;
  return { ...g, cuts: [...new Set(paths(w, p, g.pins).flat().map(u => u.id))] };
}
export function burst(w: World, p: PlayerEnt, rot: number, key: Press = {}) {
  const a = uc(p).art;
  if (!a || p.ultOn?.rise !== undefined || a.winding || !p.hp || p.downed !== undefined) return false;
  if (a.gauge.style === 'mark') countMarks(w, p, a);
  const g = a.gauge, { pins, seg } = g, style = g.style;
  if (disabled(p) || hasStatus(p, 'silence')) return false;
  if (style === 'beat' && key.press !== undefined) {
    if (key.press <= (a.press ?? 0)) return true;
    a.press = key.press;
  }
  if (a.drum) { tapDrum(w, p, a, key); return true; }
  const path = style === 'shadow' ? shadowPath(w, p, a) : undefined;
  if (path?.blocked) return false;
  const pack = style === 'pack' ? orders(w, p, a.command) : undefined;
  if (!canBurst(pack ? { ...g, order: pack.order } : g)) return false;
  const wall = style === 'field' ? field(w, p, a) : undefined;
  const { variant, set, used } = a, check = { seg, charged: a.hurt > 0, order: pack?.order };
  a.used = new Set(); a.command = undefined; a.hurt = 0;
  g.seg = 0; g.pins = []; a.pending.length = 0; if (pins.length) w.touch(p); else p.mrev++;
  const lo = p.save.presets[p.save.preset];
  const awake = ACTIVE_SLOTS.filter(k => p.compiled.skills[k] && masteryRank(p.save.beasts.find(b => b.uid === lo?.[k])?.mastery ?? 0) >= 2);
  const power = a.awakened = 1 + awake.length * R.awakened;
  const fx = (units?: Unit[] | UltPin[], n = units?.length ?? seg, radius?: number, allies?: number[]) =>
    w.fx({ f: 'ultburst', src: p.id, style, rot, ...pos(p), n, pts: units?.map(point), radius, allies,
      // 只有一灵时分扑也只有一个爆心，不能靠点数判断。
      split: pack?.order === 'split' || undefined });
  const strike = (u: Unit, k: number, hit?: { beat?: number; embers?: number; cuts?: number; layers?: number; targets?: number }) => {
    const c = { ...check, ...hit, low: u.hp < u.stats.maxHp * .3 };
    if (direct(w, p, u, power * k * bonus(variant, c)) <= 0) return;
    extra(w, p, variant, used, 'hit', u, c);
    if (hit?.beat === A.beat.beats) applyStatus(w, u, { id: 'slow', power: A.beat.lastSlow, dur: A.beat.slowSeconds, art: true }, p);
  };
  if (style === 'nine') {
    const wind = set.wind ?? A.nine.wind;
    a.winding = true; p.rot = rot;
    applyStatus(w, p, { id: 'invuln', dur: wind + DT }, p);
    w.fx({ f: 'cast', src: p.id, key: 'attack', anim: 'raise', dur: wind });
    later(w, wind - 1e-6, () => {
      if (uc(p).art !== a || !p.hp) return;
      a.winding = false; fx();
      for (const u of forward(w, p, rot, set.reach ?? A.nine.reach, set.span ?? A.nine.span).foes) strike(u, A.nine.power);
    }, p);
  } else if (style === 'mark') {
    const enemies = [...a.marks], mult = A.mark.power * markBonus(enemies.length);
    a.marks.clear(); fx(enemies);
    for (const u of enemies) {
      const n = getStatus(u, 'ultmark', p.id)?.stack ?? 0;
      clearStatus(w, u, 'ultmark', p.id); if (n) strike(u, mult * n, { layers: n, targets: enemies.length });
    }
  } else if (style === 'recall') {
    fx(pins);
    const times = new Map<Unit, number>();
    for (const line of paths(w, p, pins)) for (const u of line) {
      const n = times.get(u) ?? 0; times.set(u, n + 1);
      strike(u, A.recall.power * (1 + n * A.recall.overlap), { cuts: n + 1 });
    }
  } else if (style === 'brace' || style === 'bloom') {
    const radius = set.radius ?? A[style].radius, full = seg === 9;
    const mates = party(w, p, style === 'brace' ? set.shieldRadius ?? A.brace.shieldRadius : radius);
    const others = mates.filter(u => u !== p);
    fx(others, seg, radius, others.map(u => u.id));
    for (const u of mates) {
      if (style === 'brace') addShield(w, u, u.stats.maxHp * A.brace.shield, set.shieldSeconds ?? A.brace.shieldSeconds, 'brace', p.id);
      else {
        const low = u.hp < u.stats.maxHp * .4;
        flower(w, p, u, full ? A.bloom.fullHeal : A.bloom.heal);
        extra(w, p, variant, used, 'healed', u, { ...check, low });
      }
    }
    for (const u of circle(w, p, p, radius)) strike(u, style === 'bloom' && full ? A.bloom.fullPower : A[style].power);
  } else if (wall) {
    const { inside, n } = wall;
    w.fx({ f: 'ultburst', style, src: p.id, ...anchorPoint(g.anchor!), rot, n, radius: g.radius });
    clearGround(w, p, a);
    for (const u of inside) strike(u, A.field.power + n * A.field.perEmber, { embers: n });
  } else if (style === 'shadow') {
    const [x, y, z] = g.anchor!, { radius, minRange, power, farPower } = A.shadow;
    w.fx({ f: 'ultburst', style, src: p.id, ...pos(p), rot, n: seg, radius, pts: [[x, y, z]] });
    clearGround(w, p, a);
    for (const u of circle(w, p, p, radius)) strike(u, path!.distance! >= minRange ? farPower : power);
    returnShadow(w, p, x, y, z);
    extra(w, p, variant, used, 'return', p, check);
  } else if (style === 'beat') {
    const b = A.beat;
    fx(undefined, 0, b.radius);
    openDrum(w, p, a, key, n => {
      used.clear();
      for (const u of circle(w, p, p, b.radius)) strike(u, b.beatPower, { beat: n });
    });
    for (const u of circle(w, p, p, b.radius)) strike(u, b.power);
  } else if (pack) {
    const n = spiritCount(seg), radius = set.splashRadius ?? A.pack.splashRadius;
    const split = pack.order === 'split', targets = pack.foes.slice(0, split ? n : 1);
    fx(targets, n, radius);
    extra(w, p, variant, used, 'launch', p, check);
    if (split) {
      for (const t of targets) for (const u of circle(w, p, t, radius)) strike(u, A.pack.splashPower);
    } else for (let i = 0; i < n; i++) strike(targets[0], A.pack.focusPower);
  }
  return true;
}
