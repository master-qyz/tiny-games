import { LINK_POWER } from './rules';
import { ULT_RULE } from '../../shared/data/ult-styles';
/** 幻技接招。是否可接、用掉哪一招、命中与落点均由所在世界裁定。 */
import type { ActiveSlot, CastAnim, Element, WeaponType } from '../../shared/types';
import type { Aim, FollowAction, FollowHand, Vitals } from '../../shared/protocol';
import { angDiff, clamp } from '../../shared/math';
import { DT } from '../../shared/constants';
import type { CastCtx, PlayerEnt, Unit } from '../ents';
import type { World } from '../world';
import { GRAV, here, hyp, later, uc } from './state';
import { around, clip, isFoe, los, mid, segUnit, type Pt } from './geom';
import { hit, makeCtx } from './damage';
import { dash } from './motion';
import { dress, makeSummon, tauntFrom } from './summon';
import type { FormRule, Step } from '../../shared/data/forms';
import { clearForms, interrupted } from './stance';
import { disabled, locked } from './status';

export type FollowRules = Record<ActiveSlot, Record<FollowAction, number>> & { forms?: Record<string, FormRule> };
export interface Follow { slot: ActiveSlot; el: Element; until?: number; used?: FollowAction; blocked?: boolean; form?: Step; scale?: number }
const HAND: Record<WeaponType, FollowHand> = {
  sword: 'sword', dagger: 'sword', spear: 'sword', scythe: 'sword', whip: 'sword', umbrella: 'sword', fist: 'sword',
  hammer: 'hammer', greatsword: 'hammer',
  bow: 'bow', gun: 'bow', staff: 'bow', cannon: 'bow', lute: 'bow', ring: 'bow', fan: 'bow',
};
export function ready(w: World, p: PlayerEnt, slot: ActiveSlot, el: Element) {
  const s = uc(p);
  if (p.hp > 0) s.follow = { slot, el, until: s.dash ? undefined : w.time + 2 };
}
export function tickFollow(w: World, p: PlayerEnt) {
  const s = uc(p), f = s.follow;
  if (interrupted(p)) return clearForms(w, p);
  if (f && !s.dash && f.until === undefined) f.until = w.time + 2;
  if (f?.until !== undefined && f.until <= w.time + 1e-6) s.follow = undefined;
  if (s.landing && s.landing.until < w.time) s.landing = undefined;
  if (s.art && p.ultOn && p.ultOn.rise === undefined) {
    for (const slot of ['wing', 'armor'] as const) {
      const sk = p.compiled.skills[slot], rule = sk?.species && w.follow.forms?.[sk.species];
      if (sk && rule) s[slot] ??= { slot, el: sk.element, total: p.ultOn.base, until: Infinity, order: 0, form: slot === 'wing' ? rule.form : undefined };
    }
    if (s.wing && !p.airborne && p.moveAnim !== 'jump') s.wing.jumped = s.wing.airStep = false;
    return;
  }
  if (s.wing) {
    // 超频、变身中冷却流逝更快，不能续到下一次施法。
    s.wing.until = Math.min(s.wing.until, w.time + (p.cds.wing ?? 0) - DT);
    if (s.wing.until <= w.time + 1e-6) { s.wing = undefined; w.touch(p); }
    else if (!p.airborne && p.moveAnim !== 'jump') s.wing.jumped = s.wing.airStep = false;
  }
  const a = s.armor;
  if (a && a.until <= w.time + 1e-6) {
    s.armor = undefined; w.touch(p);
    if (a.bond) a.bond.close(w, p, true);
    else if (!s.follow && (!s.wing || a.order > s.wing.order)) {
      s.follow = { slot: 'armor', el: a.el, blocked: a.blocked, until: w.time + 2 };
    }
  }
}
// 新放的短招先接一次。两件共存时后放的先化招，位移仍交给遁。
function active(w: World, p: PlayerEnt, action: FollowAction) {
  const { follow, armor, wing } = uc(p);
  if (interrupted(p)) return;
  if (follow && !follow.used && (follow.until ?? Infinity) > w.time + 1e-6) return follow;
  if (uc(p).art && action === 'attack') return;
  if (action === 'attack' && armor?.bond && armor.until > w.time && (!wing || armor.order > wing.order)) return armor;
  if (wing && wing.until > w.time) return wing;
}
export function followHint(w: World, p: PlayerEnt): Vitals['follow'] {
  const f = active(w, p, 'attack') ?? uc(p).follow;
  if (f?.until && f.until > w.time) return { slot: f.slot, left: f.until - w.time, ...('total' in f ? { long: true } : { used: f.used }) };
}
function take(w: World, p: PlayerEnt, action: FollowAction): Follow | undefined {
  const f = active(w, p, action);
  if (!f?.until) return;
  if (!('total' in f)) { f.used = action; f.until = w.time + .32; return f; }
  const s = uc(p), { slot, el, form, blocked } = f;
  if (slot === 'armor') {
    const scale = f.bond!.power(p, (f.until - w.time) / f.total);
    s.armor = undefined; w.touch(p); f.bond!.close(w, p);
    return { slot, el, blocked, used: action, scale };
  }
  if (s.art && action !== 'attack') {
    if (w.time + 1e-6 < s.art[action] || w.isVoid(p.x, p.z)) return;
    s.art[action] = w.time + ULT_RULE.stepGap;
    return { slot, el, form, used: action };
  }
  if (action !== 'attack') f.until -= 1;
  if (action === 'attack' || f.until <= w.time) { s.wing = undefined; w.touch(p); }
  return { slot, el, form, used: action };
}
const pos = ({ x, y, z }: Pt) => ({ x, y, z });
function move(w: World, p: PlayerEnt, f: Follow, rot: number, basic?: CastCtx) {
  const { slot, el } = f, action = f.used!, hand = basic ? HAND[p.compiled.basic.type] : 'sword';
  const ctx = makeCtx(p, el, { key: 'basic', rot, follow: true, round: basic?.round, species: p.compiled.skills[slot]?.species, extend: basic?.extend ?? { used: false }, skillId: 'follow.' + slot });
  const power = w.follow[slot][action] * (f.scale ?? 1) * (uc(p).art ? 1 : LINK_POWER), seen = new Set<number>(), origin = pos(p);
  const valid = () => here(w, p) && p.hp > 0 && p.downed === undefined;
  const fx = (stage: 'start' | 'strike' | 'impact', pt: Pt, reach = 0, dur = 0, dy = 0) =>
    w.fx({ f: 'follow', form: f.form, src: p.id, slot, action, hand, el, stage, ...pos(pt), rot, reach, dur, dy });
  const touch = (u: Unit, from: Pt, waited = false) => {
    // 原箭在 tickProjs 才命中，给它走完到目标的路再判断是否补漏。
    if (hand === 'bow' && !waited && (slot === 'wing' || slot === 'armor')) {
      const delay = slot === 'wing' ? DT : DT + hyp(u.x - from.x, u.z - from.z) / 34;
      later(w, delay, () => { if (here(w, u)) touch(u, from, true); }, p); return;
    }
    if (seen.size >= 3 || seen.has(u.id) || !valid() || !isFoe(p, ctx, u) || !los(w, { ...from, y: from.y + 1 }, { ...pos(u), y: mid(u) }, p.team)) return;
    const overlap = !f.scale && (slot === 'armor' || slot === 'wing') && basic?.originalHits?.has(u.id);
    const n = hit(w, p, u, { power: overlap ? 0 : power, gauge: seen.size ? 0 : 1, knock: slot === 'armor' ? 3.2 : 1.65, lift: slot === 'armor' ? 0.8 : 0.3 }, { ...ctx, ox: from.x, oy: from.y, oz: from.z });
    if (!overlap && !n) return;
    if (!seen.size) fx('impact', { ...pos(u), y: mid(u) });
    seen.add(u.id);
  };
  const sweep = (from: Pt, r: number, half = Math.PI, up = 3) => {
    if (!valid()) return;
    if (action !== 'dodge' || f.form !== 'wheel') fx('strike', from, r);
    for (const u of around(w, from.x, from.y, from.z, r, u => isFoe(p, ctx, u), up)) {
      const x = u.x - from.x, z = u.z - from.z;
      if (hyp(x, z) <= u.radius || Math.abs(angDiff(rot, Math.atan2(x, z))) <= half) touch(u, from);
    }
  };
  // 每帧扫过整段，折返和夹击共用命中表。追箭只跟原来的瞄准目标。
  const fly = (range: number, width: number, speed: number, back = false, track?: number, slope = 0) => {
    const a = { ...origin, y: origin.y + 1 }, dx = Math.sin(rot), dz = Math.cos(rot);
    const reach = clip(w, a, dx, slope, dz, range, p.team), dur = Math.max(DT, reach / speed);
    if (reach < 0.01) return;
    fx('strike', origin, reach, dur, reach * slope);
    let last = a;
    const step = (t: number) => {
      if (!valid()) return;
      const k = Math.min(1, t / dur), d = reach * k, target = w.unit(track);
      let b = { x: a.x + dx * d, y: a.y + slope * d, z: a.z + dz * d };
      if (target && isFoe(p, ctx, target) && hyp(target.x - a.x, target.z - a.z) <= reach + target.radius) {
        b = { x: a.x + (target.x - a.x) * k, y: a.y + (mid(target) - a.y) * k, z: a.z + (target.z - a.z) * k };
      }
      if (t > dur && back) {
        const q = Math.min(1, (t - dur) / dur);
        b.x += (p.x - b.x) * q; b.y += (p.y + 1 - b.y) * q; b.z += (p.z - b.z) * q;
      }
      const r = hyp(last.x - b.x, last.z - b.z) + width;
      for (const u of around(w, last.x, last.y, last.z, r, u => isFoe(p, ctx, u), r + 3))
        if (segUnit(last.x, last.y, last.z, b.x, b.y, b.z, u, width) >= 0) touch(u, origin);
      last = b;
      if (t < dur * (back ? 2 : 1) && seen.size < 3) later(w, DT, () => step(t + DT), p);
    };
    later(w, DT, () => step(DT), p);
  };
  return { fx, sweep, fly, ctx, hand, origin, valid };
}

/** 在原普攻执行前认领，结算留到原招之后，蓄力箭也按出手一刻判时。 */
export function followAttack(w: World, p: PlayerEnt, basic: CastCtx, delay: number) {
  const f = take(w, p, 'attack'); if (!f) return;
  const s = uc(p);
  if (!s.art) {
    basic.mul *= LINK_POWER;
    s.flow = w.time + 5;
  }
  basic.originalHits = new Set(); basic.extend = { used: false };
  const { slot } = f, { fly, sweep, hand, origin, valid } = move(w, p, f, basic.rot, basic);
  const bow = hand === 'bow', heavy = hand === 'hammer';
  const anim: CastAnim = bow ? 'shoot' : heavy ? 'smash' : slot === 'armor' ? 'spin' : slot === 'weapon' ? 'slash' : slot === 'wing' ? 'throw' : 'thrust';
  const strike = () => {
    if (!valid()) return;
    if (slot === 'armor') return sweep(origin, f.blocked ? 7 : 5);
    const dist = hyp(basic.ax - origin.x, basic.az - origin.z);
    const slope = clamp((basic.ay - origin.y - 1) / Math.max(1, dist), -1, 1);
    if (f.form === 'boots') return sweep(origin, 4.8, 1.25, 5);
    if (f.form === 'board') {
      const d = clip(w, { ...origin, y: origin.y + 1 }, Math.sin(basic.rot), 0, Math.cos(basic.rot), clamp(dist, 1, 8), p.team);
      const x = origin.x + Math.sin(basic.rot) * d, z = origin.z + Math.cos(basic.rot) * d;
      if (!w.isVoid(x, z)) sweep({ x, z, y: w.ground(x, z, origin.y + 1) }, 3.4);
      return;
    }
    if (f.form) return fly(f.form === 'wheel' ? 9 : 13, 1.65, f.form === 'wheel' ? 36 : 30, f.form === 'wheel', undefined, slope);
    if (bow) return fly(slot === 'wing' && basic.target ? clamp(dist, 1, 32) : 32, slot === 'weapon' ? 1.55 : 0.8, slot === 'wing' ? 34 : 44, false, slot === 'wing' ? basic.target : undefined, slope);
    if (slot === 'wing') return fly(12, 1.5, heavy ? 21 : 28, !heavy, undefined, heavy ? 0 : slope);
    if (heavy) return sweep(origin, slot === 'weapon' ? 6 : 4.8, 0.86);
    if (slot === 'weapon') return sweep(origin, 5.6, 1.46);
    fly(9, 1.6, 35, false, undefined, slope);
  };
  return { anim, run: () => delay > 0 ? later(w, delay, strike, p) : strike() };
}

function boost(w: World, p: PlayerEnt, y: number, glide: number) {
  // 回包抵达前客户端还在沿本来的抛物线上升，保留普通跳或踏空的上升余量。
  uc(p).boost = { top: p.y + 2 + y * y / (2 * GRAV), until: w.time + 1 + y / GRAV + glide };
  w.game.send(p, { m: 'impulse', kind: 'boost', x: 0, y, z: 0, time: 0, glide });
}
export function followJump(w: World, p: PlayerEnt, aim: Aim) {
  if (disabled(p) || locked(p) || ![aim.x, aim.z, aim.rot].every(Number.isFinite)) return;
  const state = uc(p).wing;
  if (state && !uc(p).follow && w.isVoid(p.x, p.z)) return;
  const f = take(w, p, 'jump'); if (!f) return;
  const rot = hyp(aim.x - p.x, aim.z - p.z) < 0.5 ? aim.rot : Math.atan2(aim.x - p.x, aim.z - p.z), { fx, sweep, origin, valid } = move(w, p, f, rot);
  fx('start', origin);
  if (f.form) {
    const wing = f.form === 'wings', wheel = f.form === 'wheel', board = f.form === 'board';
    const y = wing ? 11 : wheel ? 10 : board ? 13 : 15;
    if (wheel || board) {
      dash(w, p, rot, wheel ? 4.5 : 2.7, .27);
      uc(p).dash!.evadable = true;
    }
    boost(w, p, y, wing ? 1.65 : 0);
    if (wheel) uc(p).landing = { until: w.time + 5, run: () => sweep(pos(p), 3.5) };
    return;
  }
  if (f.slot === 'wing' || f.slot === 'relic') {
    const high = f.slot === 'wing';
    boost(w, p, high ? 14 : 11, high ? 1.9 : 0);
    if (!high) later(w, 0.4, () => {
      if (!valid()) return;
      const d = clamp(hyp(aim.x - p.x, aim.z - p.z), 0, 9);
      const x = p.x + Math.sin(rot) * d, z = p.z + Math.cos(rot) * d, y = w.ground(x, z, p.y + 1);
      if (!w.isVoid(x, z) && los(w, { x: p.x, y: p.y + 1, z: p.z }, { x, y: y + 1, z }, p.team)) sweep({ x, y, z }, 3.6);
    }, p);
  } else {
    // 不截断原跳跃；以实际落脚点结算，坡面、踏云与滑翔不会提前震地。
    const armor = f.slot === 'armor';
    uc(p).landing = { until: w.time + 8, run: () => sweep(pos(p), armor ? 5 : 5.8, armor ? Math.PI : 1.05) };
  }
}

export function followDodge(w: World, p: PlayerEnt, rot: number) {
  const f = take(w, p, 'dodge'); if (!f) return;
  const { slot } = f, { ctx, fx, fly, sweep, origin } = move(w, p, f, slot === 'weapon' ? rot + Math.PI : rot);
  if (slot === 'weapon') return fly(11, 1.45, 28);
  if (slot === 'armor') return sweep(origin, 4.5);
  if (f.form) {
    const first = uc(p).dash!, wheel = f.form === 'wheel', board = f.form === 'board', boots = f.form === 'boots';
    fx('start', origin);
    if (wheel) first.step = () => sweep(pos(p), 1.65);
    first.end = () => {
      if (first.t < first.time - 1e-6 || interrupted(p) || !here(w, p)) return;
      dash(w, p, rot, board ? 7 : wheel ? 3 : boots ? 4 : 5, board ? .44 : boots ? .14 : .2,
        wheel ? { step: () => sweep(pos(p), 1.65) } : {});
      uc(p).dash!.evadable = true;
    };
    return;
  }
  const wing = slot === 'wing', dur = wing ? 2 : 1.25;
  const d = makeSummon(w, p, ctx, { form: 'decoy', at: origin, dur, hp: 0.45, shape: wing ? 'mirror' : 'orb', ops: [], interval: 1, reach: 9, taunt: true, el: f.el });
  tauntFrom(w, d, 9, dur); fx('start', origin, 0, dur);
  if (wing) {
    dress(w, d, p);
    const first = uc(p).dash!;
    first.end = () => { if (first.t >= first.time - 1e-6 && !locked(p)) dash(w, p, rot, 4, 0.16); };
  } else d.onExpire = () => sweep(pos(d), 5);
}
