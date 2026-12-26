// 役鱼与鱼灵：绕着主鱼游，每隔几秒按族类出手；礁鱼、甲壳替你挡一下。
import type { Clan, SpeciesId } from '../../core/types';
import { damp } from '../../core/math';
import { CLANS } from '../../data/clans';
import { SPECIES_MAP } from '../../data/species';
import type { CompanionState } from './api';
import type { Sim } from './sim';

interface Priv { acc: number; guard: number; ang: number; show: number; bite: number; rest: number }
const PRIV = new WeakMap<CompanionState, Priv>();
/** 口劲：平均每条役鱼 7 秒内连着出手超过 free 次，每一下就轻些（伤害、架势、状态一起轻）。各种「再咬一口」会互相喂，不递减就停不下来 */
export const CROWD = { sec: 7, free: 1.2, pow: 0.92 };
const EVERY = 6, LAST = new WeakMap<Sim, Clan>();
const power = (S: Sim, c: CompanionState) => (0.5 + 0.03 * c.lv) * S.st.companion * (c.ghost ? 0.5 : 1);
function add(S: Sim, o: { sp: SpeciesId; clan: Clan; uid: string; lv: number; dur?: number; ghost?: boolean }): CompanionState {
  const f = S.state.fish, a = S.state.companions, c: CompanionState = { clan: o.clan, sp: o.sp, uid: o.uid, lv: o.lv, x: (S.state.boat.x + f.x) / 2, y: -1.5, z: (S.state.boat.z + f.z) / 2, act: 'orbit', cd: 1.5 + a.length * 1.7, hp: 100 };
  if (o.ghost) c.ghost = true; if (o.dur) c.dur = o.dur; a.push(c); PRIV.set(c, { acc: 0, guard: CLANS[o.clan].k.guard ? 1 : 0, ang: a.length * 2.1, show: 0, bite: 0, rest: 0 }); return c;
}
export function companionsInit(S: Sim) { for (const c of S.loadout.companions.slice(0, 3)) add(S, c); }
export function summon(S: Sim, o: { sp: SpeciesId; dur: number; lv?: number; ghost?: boolean }): CompanionState | null {
  const a = S.state.companions, sp = SPECIES_MAP.get(o.sp); if (!sp || a.length >= 6) return null; const c = add(S, { sp: o.sp, clan: sp.clan, uid: 'g' + S.state.t.toFixed(2) + a.length, lv: o.lv ?? 1, dur: o.dur, ghost: o.ghost }); c.cd = 0.6; return c;
}
/** 冒出来的零头攒够整层再给，状态层数保持整数 */
const whole = (p: Priv, v: number) => { p.acc += v; const k = Math.floor(p.acc + 1e-6); p.acc -= k; return k; };
function act(S: Sim, c: CompanionState, kind: 'bite' | 'guard' | 'sing', mul = 1, as: Clan = c.clan) {
  if (kind !== 'guard' && as === c.clan) S.crowd += 1 / Math.max(1, S.state.companions.length);
  const p = PRIV.get(c)!, k = CLANS[as].k, q = power(S, c) * mul * (S.crowd > CROWD.free ? Math.pow(S.crowd / CROWD.free, -CROWD.pow) : 1), X = S.ctx, src = 'comp:' + c.clan; p.show = 0.8; c.act = kind;
  if (kind === 'guard') p.guard = 1;
  else if (k.echo) { const last = LAST.get(S); if (last && !CLANS[last].k.echo) { act(S, c, 'bite', mul * k.echo, last); return; } X.damage(0.2 * q, src, { tags: ['companion'] }); }
  else {
    if (k.bite) { p.bite = 0.5; const n = k.n ?? 1; X.damage(k.bite * q, src, { tags: ['companion'] }); for (let i = 1; i < n; i++) X.after(i * 0.16, (x) => x.damage(k.bite! * q, src, { tags: ['companion'] })); }
    if (k.posture) X.posture(k.posture * q, src); if (k.pull) X.pull(k.pull * q); if (k.jin) X.jin(k.jin * q); if (k.heal) X.heal(k.heal * q); if (k.guard && kind === 'bite') { X.damage(0.25 * q, src, { tags: ['companion'] }); p.bite = 0.5; }
    for (const id of ['bleed', 'charge', 'snare', 'mark', 'drunk', 'fear', 'weak'] as const) { const v = k[id]; if (v) { const n = whole(p, v * q); if (n > 0) X.status(id, n); } }
    if (as === c.clan) LAST.set(S, c.clan);
  }
  S.ctxs.fire1('companion', { who: c, clan: c.clan, act: kind });
}
export function order(S: Sim, who: string, kind: 'bite' | 'guard' | 'sing', n: number): number {
  let k = 0; for (const c of [...S.state.companions]) if (who === 'all' || c.clan === who || c.uid === who) { if (PRIV.get(c)!.rest > 0) continue; k++; for (let i = 0; i < Math.max(1, Math.min(8, Math.round(n))); i++) if (i) S.ctx.after(i * 0.22, () => act(S, c, kind)); else act(S, c, kind); } return k;
}
/** 单次弦伤先由护着的役鱼吃掉一截 */
export function guardHit(S: Sim, v: number): number {
  for (const c of S.state.companions) { const p = PRIV.get(c)!; if (!p.guard || v <= 0 || p.rest > 0) continue; const g = (CLANS[c.clan].k.guard ?? 8) * Math.max(0.5, 0.7 * power(S, c)), k = Math.min(g, v); p.guard = 0; c.cd = EVERY * 3; c.act = 'guard'; p.show = 0.8; v -= k; c.hp -= k * 1.6; if (c.hp <= 0) { c.hp = 0; p.rest = 20; c.act = 'rest'; } S.fx('spirit.shield', 0.7, c); }
  return v;
}
export function companionsStep(S: Sim, dt: number) {
  S.crowd *= Math.exp(-dt / CROWD.sec);
  const a = S.state.companions; if (!a.length) return; const s = S.state, f = s.fish, live = s.phase === 'fight' || s.phase === 'broken', R = 2.2 + 0.5 * Math.min(f.inst.len, 20);
  for (let i = a.length - 1; i >= 0; i--) {
    const c = a[i]!, p = PRIV.get(c)!; if (c.dur !== undefined && (c.dur -= dt) <= 0) { S.fx('spirit.burst', 0.6, c); a.splice(i, 1); continue; }
    if (p.rest > 0) { p.rest -= dt; if (p.rest <= 0) { c.hp = 100; c.act = 'orbit'; } }
    if (p.show > 0 && (p.show -= dt) <= 0 && c.act !== 'rest') c.act = p.guard && CLANS[c.clan].k.guard ? 'guard' : 'orbit'; p.bite = Math.max(0, p.bite - dt);
    if (live && p.rest <= 0 && (c.cd -= dt) <= 0) { c.cd = EVERY; const g = !!CLANS[c.clan].k.guard; if (g && p.guard) c.cd = 0.5; else act(S, c, g ? 'guard' : CLANS[c.clan].k.jin ? 'sing' : 'bite'); }
    p.ang += dt * (0.8 + 0.1 * i); const r = p.bite > 0 ? 0.4 * R * (1 - Math.sin(p.bite * 6.28) * 0.9) : R, home = c.act === 'rest', k = p.bite > 0 ? 9 : 2.4;
    c.x = damp(c.x, home ? s.boat.x + 1.5 : f.x + Math.cos(p.ang + i * 2.1) * r, k, dt); c.z = damp(c.z, home ? s.boat.z + 1.5 : f.z + Math.sin(p.ang + i * 2.1) * r, k, dt); c.y = damp(c.y, Math.min(-0.4, f.y + 0.6 * Math.sin(p.ang * 1.3)), k, dt);
  }
}
