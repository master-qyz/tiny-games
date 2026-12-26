// 钩子派发与 FightCtx 视图：每个被动、技能各有一份，记忆互不相干；嵌套过深不再派发。
import type { Clan, MoveId, SpeciesId } from '../../core/types';
import type { CompanionState, DamageInfo, FightCtx, FightInput, FightState, Grade, Hooks, HurtInfo, HurtSrc, Loadout, Note, Passive, Prop, PropHooks, StatMods, Stats, StatusId } from './api';
import type { SchoolId, EnvState } from '../../core/types';
import type { Rng } from '../../core/rng';
import { clamp } from '../../core/math';
import type { Sim } from './sim';
import { addStatus, consume, stacksOf } from './status';
import { playSong } from './songs';
import { order, summon } from './companions';
import { addProp } from './props';
import { castFree, charge } from './skills';
import { cancelMove, provoke } from './ai';

/** 不会再引起连锁的读取之外，凡真正做了事的方法都记一次触发 */
export class View implements FightCtx {
  mem: Record<string, number> = {}; store: Record<string, number>; touched = false;
  constructor(readonly S: Sim, readonly id: string, store?: Record<string, number>) { this.store = store ? { ...store } : {}; }
  get s(): Readonly<FightState> { return this.S.state; } get stats(): Readonly<Stats> { if (this.S.dirty) this.S.refresh(); return this.S.st; } get rng(): Rng { return this.S.luck; }
  get env(): Readonly<EnvState> { return this.S.setup.env; } get loadout(): Readonly<Loadout> { return this.S.loadout; }
  get input(): Readonly<FightInput> { return this.S.inp; } get depth(): number { return this.S.ctxs.depth; }
  private ok() { if (this.S.ctxs.inMod || this.S.state.phase === 'done') return false; this.touched = true; return true; }
  damage(v: number, src: string, opt?: { tags?: string[]; crit?: boolean | 'roll'; raw?: boolean }) { return this.ok() ? this.S.damage(v, src, opt) : 0; }
  posture(v: number, src: string) { return this.ok() ? this.S.posture(v, src) : 0; }
  hurt(v: number, src: HurtSrc, tags?: string[]) { if (this.ok()) this.S.hurt(v, src, tags); }
  heal(v: number, full = false) { if (this.ok()) this.S.heal(v, this.id, full); }
  jin(v: number) { if (this.ok()) this.S.gainJin(v); }
  unhook(v: number) { if (this.ok()) this.S.unhook(v); }
  status(id: StatusId, stacks: number, dur?: number) { if (this.ok()) addStatus(this.S, id, stacks, dur); }
  stacks(id: StatusId) { return stacksOf(this.S, id); }
  consume(id: StatusId, n?: number) { return this.ok() ? consume(this.S, id, n) : 0; }
  buff(id: string, name: string, dur: number, opt?: { mods?: StatMods; stacks?: number; max?: number; bad?: boolean; icon?: string }) { if (this.ok()) this.S.addBuff(id, name, dur, opt); }
  buffStacks(id: string) { return this.S.hasBuff(id); }
  unbuff(id: string) { if (this.ok()) this.S.unbuff(id); }
  res(id: string, opt?: { name: string; max: number; color: string; school?: SchoolId }) {
    const a = this.S.state.resources; for (const r of a) if (r.id === id) return r.v; if (!opt) return 0;
    const v = clamp(this.S.setup.carry?.res?.[id] ?? 0, 0, opt.max); a.push(opt.school ? { id, name: opt.name, v, max: opt.max, color: opt.color, school: opt.school } : { id, name: opt.name, v, max: opt.max, color: opt.color }); return v;
  }
  addRes(id: string, v: number) { for (const r of this.S.state.resources) if (r.id === id) { if (Number.isFinite(v)) { this.touched = true; r.v = clamp(r.v + v, 0, r.max); } return r.v; } return 0; }
  pull(m: number) { if (this.ok() && Number.isFinite(m)) this.S.pullQ = clamp(this.S.pullQ + m, -40, 40); }
  interrupt(kind: 'cancel' | 'counter' | 'wall', grade?: Grade) { if (!this.ok()) return false; const r = this.S.run; if (!r || r.m.phase === 'end') return false; if (kind === 'counter') { this.S.counter(grade ?? 'good', this.id.startsWith('song:') ? 'song' : 'gadget'); return true; } return cancelMove(this.S, kind === 'wall'); }
  provoke(move?: MoveId) { if (this.ok()) provoke(this.S, move); }
  quality(v: number) { if (this.ok()) this.S.addQuality(v); }
  cooldown(slot: number | 'all', sec: number) { if (!this.ok() || !Number.isFinite(sec)) return; const c = this.S.state.cds; for (let i = 0; i < c.length; i++) if (slot === 'all' || slot === i) c[i]!.t = clamp(c[i]!.t - sec, 0, Math.max(c[i]!.dur, c[i]!.t)); }
  cast(skillId: string, _free: true) { if (this.ok()) castFree(this.S, skillId); }
  after(sec: number, f: (c: FightCtx) => void) { const X = this.S.ctxs, n = X.nest; this.S.after(sec, () => X.within(n, this, f)); }
  prop(kind: string, dur: number, at?: { x: number; y: number; z: number }, v?: number, on?: PropHooks): Prop { this.touched = true; return addProp(this.S, this, kind, dur, at, v, on); }
  note(n: Note) { if (this.ok()) this.S.note(n); }
  fx(id: string, v?: number, at?: { x: number; y: number; z: number }) { this.S.fx(id, v, at); }
  lineFx(k: 'heat' | 'ice' | 'shock', v: number) { if (this.ok() && Number.isFinite(v)) { const l = this.S.state.line; l[k] = clamp(l[k] + v); } }
  time(scale: number, dur: number) { this.S.time(scale, dur); }
  summon(o: { sp: SpeciesId; dur: number; lv?: number; ghost?: boolean }): CompanionState | null { return this.ok() ? summon(this.S, o) : null; }
  order(who: string | 'all' | Clan, act: 'bite' | 'guard' | 'sing', n = 1) { return this.ok() ? order(this.S, who, act, n) : 0; }
  charge(slot: number | 'gadget', n: number) { return this.ok() ? charge(this.S, slot, n) : 0; }
  song(id: string, power = 1) { if (this.ok()) playSong(this.S, id, power, true); }
  boat(o: { thrust?: number; turn?: number; anchor?: number }) { if (!this.ok()) return; const S = this.S; if (o.thrust) S.thrust = clamp(S.thrust + o.thrust, -12, 12); if (o.turn) S.byr = clamp(S.byr + o.turn, -2.5, 2.5); if (o.anchor !== undefined) S.anchorT = Math.max(0, o.anchor); }
}
type Name = keyof Hooks;
interface Entry { f: (...a: unknown[]) => unknown; v: View; lv: number; id: string; busy: boolean }
const NAMES: Name[] = ['start', 'tick', 'hooked', 'move', 'judge', 'crit', 'song', 'companion', 'crash', 'counter', 'fail', 'strike', 'break', 'breakEnd', 'zone', 'note', 'skill', 'status', 'frozen', 'jump', 'splash', 'stage', 'chain', 'low', 'snap', 'landing', 'modDamage', 'modHurt', 'modTension'];

export class Ctxs {
  /** 嵌套层数：0 在钩子外；钩子体内 depth = nest-1 */
  nest = 0; inMod = false; readonly root: View; private readonly map = {} as Record<Name, Entry[]>; private readonly views: View[] = []; private readonly skills = new Map<string, View>();
  get depth() { return Math.max(0, this.nest - 1); }
  constructor(readonly S: Sim) {
    this.root = new View(S, 'root'); for (const n of NAMES) this.map[n] = []; const seen = new Map<string, number>();
    for (const { def, lv } of S.loadout.passives) this.add(def, lv, seen);
  }
  private add(def: Passive, lv: number, seen: Map<string, number>) {
    const k = seen.get(def.id) ?? 0; seen.set(def.id, k + 1); const v = new View(this.S, def.id, this.S.setup.carry?.store?.[k ? def.id + '#' + k : def.id]); this.views.push(v); const h = def.hooks; if (!h) return;
    for (const n of NAMES) { const f = h[n]; if (f) this.map[n].push({ f: f.bind(h) as Entry['f'], v, lv, id: def.id, busy: false }); }
  }
  /** 技能的视图：同一技能整场共用一份记忆 */
  skill(id: string): View { let v = this.skills.get(id); if (!v) { v = new View(this.S, id, this.S.setup.carry?.store?.['skill:' + id]); this.skills.set(id, v); } return v; }
  stores() { const o: Record<string, Record<string, number>> = {}; const seen = new Map<string, number>(); for (const v of this.views) { const k = seen.get(v.id) ?? 0; seen.set(v.id, k + 1); for (const _ in v.store) { o[k ? v.id + '#' + k : v.id] = { ...v.store }; break; } } for (const [id, v] of this.skills) for (const _ in v.store) { o['skill:' + id] = { ...v.store }; break; } return o; }
  within(nest: number, v: View, f: (c: FightCtx) => void) { const n = this.nest, was = v.touched; this.nest = Math.max(1, Math.min(3, nest)); v.touched = false; try { f(v); } finally { this.nest = n; } if (v.touched && this.views.includes(v)) { const p = this.S.rs.procs; p[v.id] = (p[v.id] ?? 0) + 1; } v.touched ||= was; }
  /** 以玩家动作的身份执行（施技、奏曲） */
  run<T>(f: () => T): T { this.nest++; try { return f(); } finally { this.nest--; } }
  private call(q: Entry, a: unknown, b?: unknown) {
    if (q.busy) return undefined; q.busy = true; this.nest++; q.v.touched = false; let r: unknown;
    try { r = b === undefined ? q.f(q.v, a) : q.f(q.v, a, b); } finally { this.nest--; q.busy = false; } if (q.v.touched) { const p = this.S.rs.procs; p[q.id] = (p[q.id] ?? 0) + 1; } return r;
  }
  fire0(n: Name) { if (this.nest >= 3) return; for (const q of this.map[n]) this.call(q, q.lv); }
  fire1(n: Name, e: unknown) { if (this.nest >= 3) return; for (const q of this.map[n]) this.call(q, e, q.lv); }
  tick(dt: number) { for (const q of this.map.tick) { if (this.S.state.phase === 'done') return; this.call(q, dt, q.lv); } }
  snap(): boolean { for (const q of this.map.snap) if (this.call(q, q.lv) === true) { const p = this.S.rs.procs; p[q.id] = (p[q.id] ?? 0) + 1; return true; } return false; }
  mod(n: 'modDamage' | 'modHurt', d: DamageInfo | HurtInfo) { const a = this.map[n]; if (!a.length) return; const was = this.inMod; this.inMod = true; for (const q of a) if (!q.busy) { q.busy = true; try { q.f(q.v, d, q.lv); } finally { q.busy = false; } } this.inMod = was; if (n === 'modDamage') { const x = d as DamageInfo; if (!Number.isFinite(x.inc)) x.inc = 0; if (!Number.isFinite(x.more)) x.more = 1; } else if (!Number.isFinite(d.amount)) (d as HurtInfo).amount = 0; }
  modTension(t: number) { const a = this.map.modTension; if (!a.length) return t; const was = this.inMod; this.inMod = true; for (const q of a) { const x = q.f(q.v, t, q.lv) as number; if (Number.isFinite(x)) t = Math.max(0, x); } this.inMod = was; return t; }
}
