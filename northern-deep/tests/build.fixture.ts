// 构筑测试的替身战场：按契约的钩子规则派发，不含鱼的行为。用来把每个钩子、每次施技都真跑一遍。
import { Rng } from '../src/core/rng';
import { MOVE_MAP } from '../src/data/moves';
import { SPECIES } from '../src/data/species';
import { STATUS } from '../src/data/statuses';
import type { EnvState, MoveId, Species } from '../src/core/types';
import { BASE_STATS, NO_INPUT, foldStats } from '../src/sim/fight/api';
import type { ActiveMove, BuffInst, FightCtx, FightInput, FightState, Hooks, Loadout, Passive, PropHooks, Stats, StatusId, Zone } from '../src/sim/fight/api';

export interface Log { dmg: number; pos: number; heal: number; jin: number; hurt: number; pull: number; cancel: number; counter: number; fx: string[]; srcs: Set<string>; bad: string[] }
export const ENV: EnvState = { region: 'chijiao', time: 10, sunDir: [0, 1, 0], moonDir: [0, -1, 0], weather: 'clear', next: 'clear', mix: 0, cloud: 0.2, rain: 0.2, snow: 0, fog: 0, lightning: 0, aurora: 0, ash: 0, wind: 9, windDir: 1.1, slot: 'day' };
const blank = (): Log => ({ dmg: 0, pos: 0, heal: 0, jin: 0, hurt: 0, pull: 0, cancel: 0, counter: 0, fx: [], srcs: new Set(), bad: [] });
type View = FightCtx & { id: string };
export class Fake {
  log = blank(); s: FightState; rng = new Rng(7); input: FightInput = { ...NO_INPUT }; stats: Stats; nest = 0; inMod = false;
  private views = new Map<string, View>(); private timers: { at: number; f: () => void }[] = []; private hooks: { d: Passive; lv: number; v: View; busy: Set<string> }[]; private pid = 0;
  private propHooks = new Map<number, { v: View; on?: PropHooks; n: number }>();
  constructor(readonly L: Loadout, o: { sp?: Species; mem?: boolean } = {}) {
    const sp = o.sp ?? SPECIES.find((x) => x.tier === 5)!; this.stats = { ...L.stats };
    this.s = {
      t: 0, phase: 'fight', region: 'chijiao', viewYaw: 0.3,
      fish: { inst: { uid: 'f', sp: sp.id, len: 2, mass: 40, tier: sp.tier, pow: 5, seed: 1 }, sp, x: 0, y: -4, z: 20, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, anim: 'swim', animT: 0, stamina: 1000, staminaMax: 1000, posture: 100, postureMax: 100, stage: 1, stages: 3, statuses: [], hooked: true },
      boat: { x: 0, z: 0, yaw: 0, speed: 0, roll: 0, towed: false, steer: 0 }, line: { out: 22, dist: 20, max: 120, tension: 0.6, zone: 'sweet', hp: 80, hpMax: 100, hook: 20, vib: 0, note: 0, heat: 0, ice: 0, shock: 0, reelSpeed: 0 },
      rod: { lean: [0, 0], bend: 0.5 }, jin: 80, jinMax: 100, cds: [...L.actives.map((a) => ({ t: 0, dur: a.def.cd, ...(a.def.perFight ? { charges: a.def.charges ?? 2, maxCharges: a.def.charges ?? 2 } : {}) })), { t: 0, dur: L.ult?.def.cd ?? 0 }],
      buffs: [], resources: [], combo: 0, quality: 20, notes: [], chain: { n: 0, links: [], predators: [], hold: 0, ready: false }, obstacles: [],
      companions: L.companions.map((c) => ({ clan: c.clan, sp: c.sp, uid: c.uid, lv: c.lv, x: 0, y: -2, z: 5, act: 'orbit', cd: 2, hp: 100 })), props: [], timeScale: 1,
    };
    this.hooks = L.passives.map((p) => ({ d: p.def, lv: p.lv, v: this.view(p.def.id), busy: new Set<string>() }));
  }
  private num(where: string, x: number) { if (!Number.isFinite(x)) this.log.bad.push(where); return Number.isFinite(x) ? x : 0; }
  refold() { this.stats = foldStats(BASE_STATS, [...this.L.mods.map((m) => ({ m })), ...this.s.buffs.filter((b) => b.mods).map((b) => ({ m: b.mods!, n: b.stacks }))]); for (const k in this.stats) this.num('stat ' + k, this.stats[k as keyof Stats]); this.s.jinMax = this.stats.jinMax; }
  view(id: string): View {
    const old = this.views.get(id); if (old) return old; const S = this, s = this.s, lg = () => S.log;
    const act = (w: string) => { if (S.inMod) S.log.bad.push(`${id} 在 mod 钩子里调用了 ${w}`); };
    const v: View = {
      id, get s() { return S.s; }, get stats() { return S.stats; }, get rng() { return S.rng; }, env: ENV, loadout: S.L, get input() { return S.input; }, get depth() { return Math.max(0, S.nest - 1); }, mem: {}, store: {},
      damage(x, src, opt) { act('damage'); S.num(`${id} damage`, x); if (!(x > 0)) { if (x < 0) lg().bad.push(`${id} 负伤害`); return 0; } const d = { amount: x, src, tags: opt?.tags ?? [], crit: false, inc: 0, more: 1 }; if (!opt?.raw) S.mod('modDamage', d); const st = S.stats, r = S.num(`${src} inc`, x * (opt?.raw ? 1 : st.power * (opt?.crit ? 1 + st.crit * (st.critDmg - 1) : 1)) * (1 + d.inc) * d.more * (s.phase === 'broken' ? st.breakDmg : 1)); if (opt?.crit && S.nest === 1 && S.rng.chance(st.crit)) S.fire('crit', d); lg().dmg += r; lg().srcs.add(src); return r; },
      posture(x, src) { act('posture'); S.num(`${id} posture`, x); if (s.phase !== 'fight' || !(x > 0)) return 0; x *= S.stats.posture; lg().pos += x; lg().srcs.add(src); return x; },
      hurt(x, src, tags) { act('hurt'); S.num(`${id} hurt`, x); S.hurt(x, src, tags ?? []); }, heal(x) { act('heal'); S.num(`${id} heal`, x); if (x < 0) lg().bad.push(`${id} 负治疗`); lg().heal += x; s.line.hp = Math.min(s.line.hpMax, s.line.hp + x); },
      jin(x) { act('jin'); S.num(`${id} jin`, x); lg().jin += x; s.jin = Math.min(s.jinMax, Math.max(0, s.jin + x)); }, unhook(x) { act('unhook'); S.num(`${id} unhook`, x); s.line.hook = Math.max(0, Math.min(99, s.line.hook + x)); },
      status(k, n, dur) { act('status'); S.num(`${id} status`, n); if (dur !== undefined) S.num(`${id} statusDur`, dur); if (!STATUS[k]) { lg().bad.push(`${id} 没有状态 ${k}`); return; } if (!(n > 0)) return; const a = s.fish.statuses; let q = a.find((y) => y.id === k); if (q) { q.stacks = Math.min(STATUS[k].max, q.stacks + n); q.t = 0; } else a.push((q = { id: k, stacks: Math.min(STATUS[k].max, n), t: 0, dur: dur ?? STATUS[k].dur })); if (k === 'chill' && q.stacks >= 10) { a.splice(a.indexOf(q), 1); v.status('freeze', 1); S.fire('frozen'); return; } S.fire('status', { id: k, stacks: q.stacks }); },
      stacks: (k) => s.fish.statuses.find((y) => y.id === k)?.stacks ?? 0, consume(k: StatusId, n = Infinity) { act('consume'); const a = s.fish.statuses, q = a.find((y) => y.id === k); if (!q) return 0; const m = Math.min(q.stacks, n); q.stacks -= m; if (q.stacks <= 0) a.splice(a.indexOf(q), 1); return m; },
      buff(bid, name, dur, o = {}) { act('buff'); S.num(`${bid} dur`, dur); if (!name) lg().bad.push(`${bid} 没有名字`); if (!(dur > 0)) return; let b: BuffInst | undefined = s.buffs.find((y) => y.id === bid); const n = o.stacks ?? 1; if (b) { b.max = Math.max(b.max, o.max ?? 1); b.stacks = Math.min(b.max, b.stacks + n); b.t = 0; b.dur = dur; if (o.mods) b.mods = o.mods; } else { b = { id: bid, name, stacks: Math.min(o.max ?? n, n), max: o.max ?? n, t: 0, dur, ...(o.mods ? { mods: o.mods } : {}), ...(o.bad ? { bad: true } : {}) }; s.buffs.push(b); } S.refold(); },
      buffStacks: (k) => s.buffs.find((y) => y.id === k)?.stacks ?? 0, unbuff(k) { act('unbuff'); const i = s.buffs.findIndex((y) => y.id === k); if (i >= 0) { s.buffs.splice(i, 1); S.refold(); } },
      res(k, o) { let r = s.resources.find((y) => y.id === k); if (!r) { if (!o) return 0; r = { id: k, v: 0, name: o.name, max: o.max, color: o.color, ...(o.school ? { school: o.school } : {}) }; s.resources.push(r); } return r.v; }, addRes(k, x) { S.num(`${id} addRes`, x); const r = s.resources.find((y) => y.id === k); if (!r) { lg().bad.push(`${id} 资源 ${k} 未登记`); return 0; } return (r.v = Math.max(0, Math.min(r.max, r.v + x))); },
      pull(x) { act('pull'); lg().pull += S.num(`${id} pull`, x); }, interrupt(kind) { act('interrupt'); const m = s.move; if (!m || m.phase === 'end') return false; if (kind !== 'counter') { lg().cancel++; delete s.move; } else { lg().counter++; S.finish('good', id.startsWith('song:') ? 'song' : 'gadget'); } return true; },
      provoke(m) { act('provoke'); if (m && !MOVE_MAP.has(m)) lg().bad.push(`${id} 招式 ${m} 不存在`); if (!s.move) S.begin(m ?? s.fish.sp.moves[0]!.id); }, quality(x) { s.quality += S.num(`${id} quality`, x); }, cooldown(i, x) { S.num(`${id} cooldown`, x); s.cds.forEach((c, j) => { if (i === 'all' || i === j) c.t = Math.max(0, c.t - x); }); },
      cast(k) { act('cast'); const a = S.L.actives.find((y) => y.def.id === k) ?? (S.L.ult?.def.id === k ? S.L.ult : undefined); if (a && S.nest < 6) S.run(() => a.def.cast(S.view(k), a.lv)); }, after(sec, f) { S.num(`${id} after`, sec); S.timers.push({ at: s.t + sec, f: () => S.run(() => f(v)) }); },
      prop(kind, dur, at, x, on) { const p = { id: ++S.pid, kind, x: at?.x ?? 0, y: at?.y ?? -2, z: at?.z ?? 10, t: 0, dur, ...(x !== undefined ? { v: x } : {}) }; S.num(`${kind} dur`, dur); if (s.props.length >= 12) { const q = s.props.shift()!; S.propHooks.delete(q.id); } s.props.push(p); S.propHooks.set(p.id, { v, on, n: 0 }); return p; },
      note(n) { S.note(n); }, fx(k, x) { if (x !== undefined) S.num(`${k} v`, x); lg().fx.push(k); }, lineFx(k, x) { s.line[k] = Math.max(0, Math.min(1, s.line[k] + S.num(`${id} lineFx`, x))); }, time() {},
      summon(o) { act('summon'); if (!SPECIES.some((y) => y.id === o.sp)) lg().bad.push(`${id} 召了不存在的鱼 ${o.sp}`); if (s.companions.length >= 6) return null; const c = { clan: 'sardine' as never, ghost: !!o.ghost, dur: o.dur, sp: o.sp, uid: 'g' + ++S.pid, lv: o.lv ?? 1, x: 0, y: 0, z: 0, act: 'orbit' as const, cd: 0, hp: 100 }; s.companions.push(c); return c; },
      order(_w, a, n = 1) { act('order'); let k = 0; for (const who of s.companions.slice(0, 6)) for (let i = 0; i < Math.max(1, n); i++) { k++; if (a === 'bite') lg().dmg += 0.4 * S.stats.companion; S.fire('companion', { who, clan: who.clan, act: a }); } return k; },
      charge(i, n) { let k = 0; S.L.actives.forEach((a, j) => { const c = s.cds[j]!; if (c.charges === undefined || (i === 'gadget' ? !a.def.perFight : i !== j)) return; const was = c.charges; c.charges = Math.max(0, Math.min(c.maxCharges! + 2, was + n)); k += c.charges - was; }); return k; },
      song(k, p = 1) { act('song'); S.song(k, p, true); }, boat(o) { for (const x of Object.values(o)) S.num(`${id} boat`, x!); },
    };
    this.views.set(id, v); return v;
  }
  hurt(x: number, src: never | Parameters<FightCtx['hurt']>[1], tags: string[] = []) { const d = { amount: x, src, tags }; this.mod('modHurt', d); this.num(`hurt ${src}`, d.amount); if (d.amount < -1e-9) this.log.bad.push('弦伤被减成负数'); this.log.hurt += d.amount; const l = this.s.line, was = l.hp; l.hp -= d.amount; if (was >= l.hpMax * 0.3 && l.hp < l.hpMax * 0.3) this.fire('low'); if (l.hp <= 0) { this.fire('snap'); l.hp = Math.max(1, l.hp); } }
  song(id: string, p: number, isEcho: boolean) { const d = this.L.songs.find((x) => x.id === id); if (!d || this.nest > 6) return; this.run(() => d.play(this.view('song:' + id), p)); this.fire('song', { id, n: 1, echo: isEcho }); }
  note(n: 0 | 1 | 2 | 3 | 4) { this.s.notes.push(n); if (this.s.notes.length > 8) this.s.notes.shift(); this.fire('note', n); if (n < 3) return; const q = this.s.notes.join(''); const best = this.L.songs.filter((x) => q.endsWith(x.seq.join(''))).sort((a, b) => b.seq.length - a.seq.length)[0]; if (best) { this.s.notes.length = 0; this.song(best.id, 1, false); } }
  run<T>(f: () => T): T { this.nest++; try { return f(); } finally { this.nest--; } }
  mod(n: 'modDamage' | 'modHurt', d: never | object) { const was = this.inMod; this.inMod = true; for (const h of this.hooks) (h.d.hooks?.[n] as ((c: FightCtx, d: object, lv: number) => void) | undefined)?.(h.v, d, h.lv); this.inMod = was; }
  fire(n: keyof Hooks, e?: unknown) { if (this.nest >= 3) return; for (const h of this.hooks) { const f = h.d.hooks?.[n] as ((...a: unknown[]) => unknown) | undefined; if (!f || h.busy.has(n)) continue; h.busy.add(n); this.run(() => (e === undefined ? f.call(h.d.hooks, h.v, h.lv) : f.call(h.d.hooks, h.v, e, h.lv))); h.busy.delete(n); } }
  begin(id: MoveId) { const def = MOVE_MAP.get(id)!; const m: ActiveMove = { id, def, tech: def.tech, phase: 'tell', t: 0, tell: def.tell, dur: def.dur, progress: 0, window: 0.2, shown: def.tech, reveal: 0.4, need: [1, 0] }; this.s.move = m; this.fire('move', m); return m; }
  finish(grade: 'perfect' | 'good' | 'miss', via: string) { const m = this.s.move; if (!m) return; m.grade = grade; m.phase = 'end'; this.fire('judge', { m, grade, via }); if (grade === 'miss') { this.s.combo = 0; this.fire('fail', { move: m.def, tech: m.tech }); this.hurt(m.def.fail.hurt, 'miss', [m.id]); } else { this.s.combo++; this.fire('counter', { move: m.def, tech: m.tech, grade }); } delete this.s.move; }
  cast(id: string): boolean { const a = this.L.actives.find((x) => x.def.id === id) ?? (this.L.ult?.def.id === id ? this.L.ult : undefined); if (!a) return false; const cd = this.s.cds[this.L.actives.indexOf(a)]; if (cd?.charges !== undefined && cd.charges < 1) return false; const r = this.run(() => a.def.cast(this.view(id), a.lv)); if (r === false) return false; if (cd?.charges !== undefined) cd.charges--; this.fire('skill', { id, school: a.def.school, tags: a.def.tags }); return true; }
  zone(z: Zone) { const from = this.s.line.zone; if (from === z) return; this.s.line.zone = z; this.s.line.tension = z === 'red' ? 0.9 : z === 'over' ? 1.1 : z === 'loose' ? 0.3 : z === 'slack' ? 0.05 : 0.6; this.fire('zone', { from, to: z }); }
  step(sec: number, dt = 1 / 20) {
    for (let k = Math.round(sec / dt); k > 0; k--) {
      const s = this.s; s.t += dt; s.line.reelSpeed = this.input.give ? -4 : this.input.reel ? 1.5 : 0; s.line.dist = Math.max(4, Math.min(60, s.line.dist - s.line.reelSpeed * dt)); if (s.move) { s.move.t += dt; if (s.move.phase === 'tell' && s.move.t >= s.move.tell) { s.move.phase = 'act'; s.move.t = 0; } }
      this.run(() => { for (const h of this.hooks) h.d.hooks?.tick?.(h.v, dt, h.lv); }); for (const h of this.hooks) if (h.d.hooks?.modTension) { this.inMod = true; this.num(`${h.d.id} modTension`, h.d.hooks.modTension(h.v, s.line.tension, h.lv)); this.inMod = false; }
      for (let i = 0; i < this.timers.length; i++) if (this.timers[i]!.at <= s.t) { const q = this.timers.splice(i--, 1)[0]!; q.f(); }
      for (const p of [...s.props]) { const h = this.propHooks.get(p.id); p.t += dt; if (h?.on?.every && h.on.pulse && p.t >= (h.n + 1) * h.on.every) { h.n++; this.run(() => h.on!.pulse!(h.v, p)); } if (p.t >= p.dur) { s.props.splice(s.props.indexOf(p), 1); this.propHooks.delete(p.id); if (h?.on?.end) this.run(() => h.on!.end!(h.v, p)); } }
      for (const c of s.companions) if ((c.cd -= dt) <= 0) { c.cd = 4 + (s.companions.indexOf(c) % 3); if (s.phase !== 'done') { this.log.dmg += 0.4 * this.stats.companion; this.fire('companion', { who: c, clan: c.clan, act: s.companions.indexOf(c) % 2 ? 'sing' : 'bite' }); } }
      for (const c of [...s.companions]) if (c.dur !== undefined && (c.dur -= dt) <= 0) s.companions.splice(s.companions.indexOf(c), 1);
      const n = s.buffs.length; for (const b of [...s.buffs]) if ((b.t += dt) >= b.dur) s.buffs.splice(s.buffs.indexOf(b), 1); if (s.buffs.length !== n) this.refold(); for (const x of [...s.fish.statuses]) if ((x.t += dt) >= x.dur) s.fish.statuses.splice(s.fish.statuses.indexOf(x), 1);
      for (const r of s.resources) if (!Number.isFinite(r.v)) this.log.bad.push('资源 ' + r.id);
    }
  }
}
