import type { FormRule, Step } from '../../shared/data/forms';
import type { Element, SkillOp } from '../../shared/types';
import type { Vitals } from '../../shared/protocol';
import { MORPH } from '../../shared/constants';
import type { BuffInst, CastCtx, PlayerEnt, StatusInst } from '../ents';
import type { World } from '../world';
import { uc, type UnitState } from './state';
import { disabled, locked, refreshStats, syncShield } from './status';

export interface Stance {
  slot: 'wing' | 'armor'; el: Element; until: number; total: number; order: number;
  form?: Step; blocked?: boolean; bond?: ArmorBond; airStep?: boolean; jumped?: boolean;
}
/** 只撤本次施法给自己的那份。按实例认领，避免把别处给的同名盾和状态一起撤掉。 */
export class ArmorBond {
  closed = false;
  cancelled = false;
  private buffsOwned = new Set<BuffInst>();
  private shields = new Set<UnitState['shields'][number]>();
  private statuses = new Map<StatusInst, { until: number; prior?: StatusInst }>();
  private specials = new Map<'parry' | 'rebirth' | 'link', object>();

  private capacity = 0;
  owns(b: BuffInst) { return this.buffsOwned.has(b); }
  power(p: PlayerEnt, remaining: number) {
    const shield = uc(p).shields.reduce((n, a) => n + (this.shields.has(a) ? a.n : 0), 0);
    return .55 + remaining * (this.capacity ? .7 + .3 * shield / this.capacity : 1);
  }
  apply(w: World, p: PlayerEnt, run: () => void) {
    const s = uc(p), buffs = new Set(p.buffs), shields = new Set(s.shields), statuses = new Map(p.statuses.map(x => [x, { ...x, left: w.time + x.left }]));
    const { parry, rebirth, link } = s;
    run();
    for (const b of p.buffs) if (!buffs.has(b)) this.buffsOwned.add(b);
    for (const a of s.shields) if (!shields.has(a)) { this.shields.add(a); this.capacity += a.n; }
    for (const x of p.statuses) {
      if (['invuln', 'burn', 'warm', 'cool'].includes(x.id)) continue;
      const old = statuses.get(x), until = w.time + x.left;
      if (old && old.left === until && old.stack === x.stack && old.power === x.power) continue;
      this.statuses.set(x, { until, prior: this.statuses.has(x) ? this.statuses.get(x)!.prior : old });
    }
    if (s.parry && s.parry !== parry) this.specials.set('parry', s.parry);
    if (s.rebirth && s.rebirth !== rebirth) this.specials.set('rebirth', s.rebirth);
    if (s.link && s.link !== link) this.specials.set('link', s.link);
  }
  close(w: World, p: PlayerEnt, expired = false) {
    this.closed = true; this.cancelled = !expired;
    const s = uc(p);
    p.buffs = p.buffs.filter(b => !this.buffsOwned.has(b));
    s.shields = s.shields.filter(a => !this.shields.has(a)); syncShield(w, p);
    // 同名状态原地刷新。保留后来续得更长的来源，否则还原施法前尚未到期的那份。
    p.statuses = p.statuses.filter(x => {
      const entry = this.statuses.get(x);
      if (!entry || w.time + x.left > entry.until + .001) return true;
      const old = entry.prior;
      if (!old || old.left <= w.time) return false;
      Object.assign(x, old, { left: old.left - w.time }); return true;
    });
    for (const [key, obj] of this.specials) if (s[key] === obj) {
      if (key === 'link' && s.link) {
        const group = s.link.group, at = group.indexOf(p);
        if (at >= 0) group.splice(at, 1);
      }
      s[key] = undefined;
    }
    refreshStats(p); w.touch(p);
  }
}
export function clearForms(w: World, p: PlayerEnt) {
  const s = uc(p);
  s.armor?.bond?.close(w, p);
  if (s.wing || s.armor) w.touch(p);
  s.flow = undefined;
  s.wing = s.armor = s.follow = s.landing = undefined;
}
export const interrupted = (p: PlayerEnt) => p.hp <= 0 || p.downed !== undefined || !!p.ride || disabled(p) || locked(p);
export function beginForm(w: World, p: PlayerEnt, slot: string, ctx: CastCtx, cd: number) {
  const rule = ctx.species && w.follow.forms?.[ctx.species];
  if (p.ultOn?.style || !rule || slot !== 'wing' && slot !== 'armor' || interrupted(p)) return;
  const s = uc(p), total = slot === 'armor' ? rule.armor : Math.min(rule.wing, Math.max(.05, cd / (p.ultOn ? MORPH.flow : 1) - .1));
  const until = w.time + total, el = ctx.prism ?? ctx.element;
  if (slot === 'armor') s.armor?.bond?.close(w, p);
  s.follow = undefined;
  const stance: Stance = { slot, el, total, until, order: s.castId };
  if (slot === 'wing') stance.form = rule.form;
  else if (rule.kind === 'sustain') ctx.bond = stance.bond = new ArmorBond();
  s[slot] = stance; w.touch(p);
  return rule;
}
/** 只延长原有的护持，不再施放一次。短暂无敌、环境耐性和自伤仍照原拍。 */
export function armorOps(rule: FormRule, ops: SkillOp[]): SkillOp[] {
  return ops.map(op => {
    if (op.delay || !('dur' in op) || !op.dur || op.dur >= rule.armor) return op;
    if (op.op === 'special' && op.id === 'parry' || op.op === 'zone' && op.dur >= 5) return { ...op, dur: rule.armor };
    if (op.op !== 'buff' || op.dur < 1.8 || op.who === 'companions' || op.status?.some(x => x.id === 'invuln')) return op;
    return { ...op, dur: rule.armor, status: op.status?.map(x => x.dur === op.dur && x.id !== 'burn' ? { ...x, dur: rule.armor } : x) };
  });
}
export function formHint(w: World, p: PlayerEnt): Vitals['forms'] {
  if (!w.follow.forms) return;
  const { wing, armor } = uc(p);
  const clock = (f: Stance) => p.ultOn?.style ? { left: p.ultOn.left, total: p.ultOn.base } : ({ left: f.until - w.time, total: f.total });
  return { wing: wing?.form && wing.until > w.time ? { ...clock(wing), form: wing.form, air: !wing.airStep && (uc(p).art?.jump ?? 0) <= w.time + 1e-6 } : undefined, armor: armor && armor.until > w.time ? clock(armor) : undefined, sustain: !!armor?.bond || !!p.ultOn?.style };
}
