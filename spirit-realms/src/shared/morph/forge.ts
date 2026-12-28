/**
 * 锻技：把归并后的修饰(Agg)落实到一组 SkillOp 上。
 * 次序固定，因此灵纹摆放先后不影响结果：
 *   载荷类(元素/状态/吸血…) → 几何类(范围/时长/射程) → 投射类 → 数量 → 威力 → 痕迹 → 命中追加(分裂/爆裂/连锁…) → 整技复制(回响/镜影/分身/图腾/灵符) → 限量。
 * 任何修饰遇到不适用的 op 都会等价转换；完全没有载荷的功能技会先补一圈「灵潮」作为承载。
 */
import type { Element, FxShape, Payload, Proc, SkillOp, SpecialId, StatMods, WorldFx } from '../types';
import { ELEMENT_WORLD } from '../data/elements';
import { clamp } from '../math';
import { ease, turnRate, type Agg } from './mods';

export const LIMITS = { proj: 24, summon: 8, orbit: 12, trap: 8, nodes: 150 } as const;
/** 读写任意 op 的宽松视图 */
type O = SkillOp & Record<string, any>;
const NEST = ['ops', 'onHit', 'onEnd', 'onTick', 'release'] as const;
const TICKING = new Set(['beam', 'zone', 'orbit', 'wall', 'chain']);
const AIMED = new Set(['zone', 'trap', 'summon', 'wall', 'platform', 'special']);
const LASTING = new Set(['zone', 'beam', 'wall', 'buff', 'summon', 'orbit', 'trap', 'platform']);
/** power 表示概率/比例的特效，强化时封顶 */
const RATIO = new Set<SpecialId>(['devour', 'rebirth', 'bubble', 'dream', 'reset', 'capture', 'revive']);
/** 不宜自动重复的特效：复制时只取其附带 ops */
const ONCE = new Set<SpecialId>(['rewind', 'swap', 'portal', 'burrow', 'rebirth', 'reset', 'weather', 'coinrain', 'revive', 'link', 'soulreap', 'overclock', 'capture', 'mimic', 'devour', 'timestop']);
export const SHAPE: Record<Element, FxShape> = { fire: 'flame', water: 'drop', ice: 'shard', thunder: 'spark', wind: 'blade', wood: 'leaf', rock: 'rock', shadow: 'soul', light: 'star' };
const TAU = Math.PI * 2;

export function clone<T>(v: T): T {
  if (Array.isArray(v)) { const r = new Array(v.length); for (let i = 0; i < v.length; i++) r[i] = clone(v[i]); return r as T; }
  if (v && typeof v === 'object') { const r: Record<string, unknown> = {}; for (const k in v) { const x = v[k]; if (x !== undefined) r[k] = typeof x === 'object' ? clone(x) : x; } return r as T; }
  return v;
}
/** 深度遍历。el 随 op.element 向下继承 */
export function walk(ops: readonly SkillOp[] | undefined, fn: (o: O, el: Element, depth: number) => void, el: Element = 'wood', depth = 0): void {
  if (!ops) return;
  for (const x of ops) { const o = x as O, e = o.element ?? el; fn(o, e, depth); for (const k of NEST) if (o[k]) walk(o[k], fn, e, depth + 1); if (o.op === 'buff' && o.procs) for (const p of o.procs) walk(p.ops, fn, e, depth + 1); }
}
const hurts = (p?: Payload) => !!p && (p.power > 0 || !!p.heal || !!p.shield);
const live = (p?: Payload) => !!p && (hurts(p) || !!p.status?.length || !!p.knock || !!p.lift || !!p.world || p.gauge !== 0);
export const r3 = (n: number) => Math.round(n * 1000) / 1000;

// ───────── 缩放 ─────────
const scaleWorld = (w: WorldFx, k: number) => { for (const f in w) w[f as 'chop']! *= k; };
function scalePayload(p: Payload, k: number) { p.power *= k; if (p.heal) p.heal *= k; if (p.shield) p.shield *= k; if (p.world) scaleWorld(p.world, ease(k)); }
const scaleStats = (s: StatMods, k: number) => { for (const f in s) s[f as 'atk']! *= k; if (s.dmgTaken !== undefined) s.dmgTaken = Math.max(-0.8, s.dmgTaken); if (s.cdr !== undefined) s.cdr = Math.min(0.6, s.cdr); };
/** 通用兜底：给没有威力概念的特效一个可感知的增减 */
function bump(o: O, k: number) {
  if (o.power !== undefined) { const v = o.power * k; o.power = o.op === 'special' && RATIO.has(o.id) ? Math.max(Math.min(v, 0.9), Math.min(o.power, v)) : v; }
  else if (o.dur !== undefined) o.dur *= k; else if (o.radius !== undefined) o.radius *= k; else if (o.count !== undefined) o.count = Math.max(1, Math.round(o.count * k + (k > 1 ? 0.5 : 0))); else o.range = (o.range ?? 12) * k;
}
function powerOp(o: O, k: number) {
  if (o.payload) scalePayload(o.payload, k); if (o.trail) scalePayload(o.trail.payload, k);
  switch (o.op) {
    case 'buff': if (o.shield) o.shield *= k; if (o.heal) o.heal *= k; if (o.stats) scaleStats(o.stats, ease(k)); if (!o.shield && !o.heal && !o.stats) o.dur *= ease(k); break;
    case 'launch': o.up *= ease(k, 0.35); break;
    case 'platform': o.radius *= ease(k, 0.3); o.dur *= ease(k); break;
    case 'wall': if (!o.payload) { o.dur *= ease(k); o.height *= ease(k, 0.3); } break;
    case 'dash': case 'blink': if (!live(o.payload) && !o.onEnd?.length && !o.onHit?.length && !o.trail) o.dist *= ease(k, 0.3); break;
    case 'summon': if (o.hp) o.hp *= ease(k); break;
    case 'special': if (!o.ops?.length || o.power !== undefined) bump(o, ease(k)); break;
  }
}
const powerTree = (ops: SkillOp[], k: number) => walk(ops, o => powerOp(o, k));
const wider = (r: number, k: number) => (k > 1 ? Math.min(r * k, Math.max(r, 16)) : r * k);
function areaOp(o: O, k: number) {
  if (o.payload?.world) scaleWorld(o.payload.world, ease(k, 0.25));
  if (o.trail) o.trail.radius = wider(o.trail.radius, k);
  switch (o.op) {
    case 'melee': o.reach = wider(o.reach, ease(k, 0.8)); o.angle = Math.min(TAU, o.angle * Math.sqrt(k)); break;
    case 'proj': o.radius = Math.min(o.radius * k, Math.max(o.radius, 4)); if (o.area) o.area = wider(o.area, k); break;
    case 'beam': o.width *= k; o.length *= ease(k, 0.3); break;
    case 'nova': case 'zone': case 'trap': case 'platform': o.radius = wider(o.radius, k); if (o.op === 'trap' && o.spread) o.spread *= k; break;
    case 'wall': o.length *= k; o.height *= ease(k, 0.4); break;
    case 'dash': o.width = (o.width ?? 1.4) * k; if (!live(o.payload)) o.dist *= ease(k, 0.3); break;
    case 'blink': o.dist *= ease(k, 0.35); break;
    case 'launch': o.up *= ease(k, 0.2); if (o.allies || k > 1) o.allies = Math.max(o.allies ?? 0, 2.5) * k; break;
    case 'buff': if (o.who !== 'self') o.radius = wider(o.radius ?? 8, k); else if (k > 1) { o.who = 'allies'; o.radius = 3.5 * k; } else o.dur *= ease(k); break;
    case 'summon': o.reach *= ease(k); o.scale = (o.scale ?? 1) * Math.sqrt(k); if (o.hp) o.hp *= ease(k); break;
    case 'orbit': o.radius *= ease(k, 0.6); break;
    case 'chain': o.jumpRange *= k; break;
    case 'special': if (o.radius) o.radius = wider(o.radius, k); else if (o.dur !== undefined) o.dur *= ease(k); else if (!o.ops?.length) o.range = (o.range ?? 12) * k; break;
  }
}
function durOp(o: O, k: number) {
  for (const p of [o.payload, o.trail?.payload] as (Payload | undefined)[]) if (p?.status) for (const s of p.status) s.dur *= ease(k);
  if (o.trail) o.trail.dur *= k;
  if (o.status) for (const s of o.status) s.dur *= k;
  switch (o.op) {
    case 'zone': case 'wall': case 'buff': case 'summon': case 'orbit': case 'trap': case 'platform': o.dur = Math.min(o.dur * k, Math.max(o.dur, 60)); break;
    case 'beam': o.dur = Math.min(o.dur * k, Math.max(o.dur, 8)); break;
    case 'special': if (o.dur !== undefined) o.dur *= o.id === 'timestop' || o.id === 'burrow' ? ease(k) : k; break;
    case 'launch': if (o.glide || k > 1) o.glide = (o.glide ?? 2) * k; break;
    case 'proj': o.dist *= ease(k, 0.25); break;
  }
}
function rangeOp(o: O, k: number, top: boolean) {
  if (o.range) o.range *= k; else if (top && (AIMED.has(o.op) ? (o.at ?? 'aim') === 'aim' : o.at === 'aim')) o.range = 12 * k;
  switch (o.op) {
    case 'proj': o.dist *= k; o.speed *= Math.sqrt(k); break;
    case 'melee': o.reach *= ease(k, 0.6); break;
    case 'beam': o.length *= k; break;
    case 'dash': o.dist = Math.min(o.dist * ease(k, 0.75), Math.max(o.dist, 22)); break;
    case 'blink': o.dist = Math.min(o.dist * k, Math.max(o.dist, 26)); break;
    case 'launch': o.up *= ease(k); if (o.forward) o.forward *= k; break;
    case 'chain': o.jumpRange *= ease(k); o.range = (o.range ?? 14 * k); break;
    case 'summon': o.reach *= k; break;
    case 'orbit': o.radius *= ease(k); break;
    case 'trap': o.spread = (o.spread ?? 1.5) * k; break;
    case 'nova': case 'zone': if (!top || (o.at ?? (o.op === 'zone' ? 'aim' : 'self')) !== 'aim') o.radius *= ease(k, 0.35); break;
    case 'buff': if (o.radius) o.radius *= k; else o.dur *= ease(k, 0.35); break;
  }
}

// ───────── 作用点 ─────────
/** 该 op 的作用中心；在同一列表里追加 op 时沿用 */
function placeOf(o: O, nested: boolean): { at: NonNullable<SkillOp['at']>; range?: number } {
  if (o.at) return o.range ? { at: o.at, range: o.range } : { at: o.at };
  if (nested) return { at: 'origin' };
  if (AIMED.has(o.op)) return { at: 'aim', range: o.range ?? 12 };
  if (o.op === 'proj') return o.pattern === 'ring' ? { at: 'self' } : { at: 'aim', range: Math.min(o.range ?? o.dist, 20) };
  if (o.op === 'beam') return { at: 'aim', range: Math.min(o.length, 12) };
  if (o.op === 'chain') return { at: 'target', range: o.range ?? 14 };
  return { at: 'self' };
}
const sizeOf = (o: O): number => { switch (o.op) { case 'melee': return o.reach * 0.8; case 'nova': case 'zone': case 'trap': case 'platform': return o.radius; case 'dash': return Math.max(1.2, (o.width ?? 1.6) * 0.8); case 'beam': return Math.max(1.4, o.width); case 'orbit': return o.radius; case 'wall': return o.length * 0.45; case 'special': return o.radius ?? 2.5; case 'proj': return Math.max(1.2, o.area ?? o.radius * 1.6); default: return 2; } };
const lifeOf = (o: O): number => (o.delay ?? 0) + (LASTING.has(o.op) || o.op === 'special' ? Math.min(o.dur ?? 0, 30) : o.op === 'dash' ? o.time : o.op === 'melee' ? ((o.hits ?? 1) - 1) * (o.interval ?? 0.15) : 0);
/** 主体 op：真正「施放一次」就会发生的那些（不含命中后的子效果，除非父 op 只是载具） */
/** every：位于召唤物技能内时的出手间隔（用于折算残留区域的重叠） */
interface Prim { o: O; list: SkillOp[]; nested: boolean; n: number; every?: number }
function primaries(list: SkillOp[], nested = false, n = 1, out: Prim[] = [], every?: number): Prim[] {
  for (const x of list) {
    const o = x as O; out.push({ o, list, nested, n, ...(every && { every }) });
    const sub = (l: SkillOp[] | undefined, k = 1) => { if (l?.length) primaries(l, true, n * k, out, o.op === 'summon' ? o.interval : every); };
    switch (o.op) {
      case 'orbit': sub(o.release); break;
      case 'dash': case 'blink': sub(o.onEnd); if (!hurts(o.payload)) sub(o.onHit); break;
      case 'zone': sub(o.onEnd); sub(o.onTick); break;
      case 'summon': case 'trap': case 'special': sub(o.ops, o.count ?? 1); break;
      default: if (!hurts(o.payload)) { sub(o.onHit, o.count ?? 1); sub(o.onEnd, o.count ?? 1); }
    }
  }
  return out;
}
/** 在 op 的作用点追加一个 op */
function leave(p: Prim, x: O, wait = 0) {
  const o = p.o, pl = placeOf(o, p.nested);
  if (o.op === 'dash' || o.op === 'blink' || (o.op === 'proj' && o.count === 1 && o.pattern !== 'rain')) { (o.onEnd ??= []).push({ ...x, at: 'origin' } as SkillOp); return; }
  const y = { ...x, ...pl } as O; const d = (o.delay ?? 0) + wait; if (d > 0) y.delay = d; if (o.yaw) y.yaw = o.yaw;
  if (o.op === 'zone' && o.follow && y.op === 'zone') { y.follow = true; y.at = 'self'; }
  p.list.push(y);
}
/** 召唤物反复出手会让残留区域层层相叠：按同时存在的层数折算单层威力，总量与只留一层时相当 */
const layered = (p: Prim, pl: Payload, dur: number): Payload => { const k = p.every ? 1 / Math.max(1, dur / p.every * p.n) : 1; if (k < 1) { pl.power *= k; if (pl.world) scaleWorld(pl.world, k); } return pl; };
/** 灵潮：功能技没有载荷时的承载体 */
const pulse = (o: O | undefined, k = 1): O => ({ op: 'nova', radius: 3.2, shape: o?.shape ?? 'wave', payload: { power: 0.55 * k } }) as O;

// ───────── 派生载荷 ─────────
export function child(p: Payload, k: number): Payload {
  const c: Payload = { power: p.power * k, gauge: Math.min(0.5, (p.gauge ?? 1) * 0.5) };
  if (p.heal) c.heal = p.heal * k; if (p.shield) c.shield = p.shield * k; if (p.element) c.element = p.element;
  if (p.infuse) c.infuse = p.infuse.map(i => ({ element: i.element, gauge: i.gauge * 0.5 }));
  if (p.leech) c.leech = p.leech; if (p.crit) c.crit = p.crit; if (p.critDmg) c.critDmg = p.critDmg; if (p.execute) c.execute = p.execute;
  if (p.status) c.status = p.status.map(s => ({ ...s, chance: (s.chance ?? 1) * 0.5 }));
  if (p.world) { c.world = { ...p.world }; scaleWorld(c.world, clamp(k * 1.1, 0.25, 1)); }
  return c;
}
/** op 的代表载荷：自身与直接后续中最强者 */
export function strongest(o: SkillOp & Record<string, any>): Payload | undefined {
  let best = undefined as Payload | undefined; const v = (p: Payload) => p.power + (p.heal ?? 0) + (p.shield ?? 0) * 0.5;
  const see = (p?: Payload) => { if (live(p) && (!best || v(p!) > v(best!))) best = p; };
  see(o.payload); for (const k of ['onEnd', 'onHit'] as const) for (const c of (o[k] ?? []) as O[]) if (c.op === 'nova' || c.op === 'zone') see(c.payload); see(o.trail?.payload);
  return best;
}
export const floorPower = (p: Payload, min: number): Payload => (hurts(p) ? p : { ...p, power: min });

// ───────── 数量 ─────────
/** count 类 op 增加数量：总量至多按每份 45% 增长，避免单发技被多重翻数倍 */
function countUp(o: O, n: number, key = 'count') {
  const b = o[key] ?? 1, c = b + n, k = Math.min(c / b, 1 + 0.45 * n) * b / c; o[key] = c;
  if (k < 0.999) { if (o.payload) scalePayload(o.payload, k); for (const s of NEST) if (o[s]) powerTree(o[s], k); }
}
function multi(list: SkillOp[], n: number, nested: boolean) {
  for (const x of [...list]) {
    const o = x as O, extra = (i: number, k = 0.45) => { const c = clone(o); powerTree([c], k); c.delay = (o.delay ?? 0) + i; return c; };
    switch (o.op) {
      case 'proj': countUp(o, n); if (o.pattern === undefined || o.pattern === 'fan') o.spread = Math.max(o.spread ?? 0, Math.min(1.6, 0.13 * o.count)); break;
      case 'orbit': countUp(o, n); if (o.release) multi(o.release, n, true); break;
      case 'summon': countUp(o, n); break;
      case 'trap': countUp(o, n); o.spread = Math.max(o.spread ?? 0, 1.2 + 0.5 * o.count); break;
      case 'chain': countUp(o, n, 'jumps'); break;
      case 'platform': o.count = (o.count ?? 1) + n; break;
      case 'melee': for (let i = 1; i <= n; i++) list.push(extra(0.17 * i + ((o.hits ?? 1) - 1) * (o.interval ?? 0.15))); break;
      case 'nova': for (let i = 1; i <= n; i++) { const c = extra(0.22 * i); c.radius *= 1 + 0.1 * i; list.push(c); } break;
      case 'beam': case 'wall': for (let i = 1; i <= n; i++) { const c = extra(0); c.yaw = (o.yaw ?? 0) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (o.op === 'beam' ? 0.3 : 0.7); if (o.op === 'wall') c.length *= 0.7; list.push(c); } break;
      case 'zone': {
        const m = Math.min(n, 4), k = 0.45 * n / m;
        if (placeOf(o, nested).at === 'aim') for (let i = 1; i <= m; i++) { const c = extra(0.08 * i, k); c.radius *= 0.8; c.yaw = (o.yaw ?? 0) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5; list.push(c); }
        else { const c = extra(0, k); delete c.follow; delete c.delay; c.at = 'origin'; c.radius *= 0.8; list.push({ op: 'proj', pattern: 'rain', ...placeOf(o, nested), count: m, area: o.radius * 1.5, speed: 22, radius: 0.3, dist: 12, shape: o.shape ?? 'orb', payload: { power: 0, gauge: 0 }, onEnd: [c] } as O); }
        if (o.onEnd) multi(o.onEnd, n, true); break;
      }
      case 'dash': case 'blink': {
        if (o.onEnd?.length) multi(o.onEnd, n, true);
        if (live(o.payload) || !o.onEnd?.length) { const base: O = live(o.payload) ? { op: 'nova', radius: Math.max(1.8, (o.width ?? 1.6) * 1.2), shape: o.shape ?? 'blade', payload: clone(o.payload) } as O : pulse(o); for (let i = 1; i <= n; i++) { const c = clone(base); powerTree([c], 0.45); c.delay = 0.14 * i; c.at = 'origin'; (o.onEnd ??= []).push(c); } }
        break;
      }
      case 'launch': for (let i = 1; i <= Math.min(n, 3); i++) { const c = clone(o); c.up *= 0.45; if (c.forward) c.forward *= 0.6; c.delay = (o.delay ?? 0) + 0.55 * i; list.push(c); } break;
      case 'buff': if (o.shield) o.shield *= 1 + 0.25 * n; if (o.heal) o.heal *= 1 + 0.25 * n; if (o.stats) scaleStats(o.stats, 1 + 0.12 * n); if (!o.shield && !o.heal && !o.stats) o.dur *= 1 + 0.15 * n; break;
      case 'special': if (o.count) o.count += n; else if (o.ops?.length) multi(o.ops, n, true); else { if (o.radius) o.radius = wider(o.radius, 1 + 0.12 * n); if (o.dur) o.dur *= 1 + 0.12 * n; if (!o.radius && !o.dur) bump(o, 1 + 0.12 * n); } break;
    }
  }
}

// ───────── 整技复制 ─────────
/** 位移技的残影：不移动施法者，只沿路斩过 */
function ghost(o: O): O {
  const g = { op: 'proj', count: 1, shape: o.shape ?? 'soul', speed: clamp(o.dist / (o.time ?? 0.25), 18, 40), dist: Math.max(6, o.dist), radius: Math.max(0.8, (o.width ?? 1.8) / 2), pierce: 99, payload: live(o.payload) ? clone(o.payload) : { power: 0.4 } } as O;
  if (o.onHit) g.onHit = clone(o.onHit); if (o.onEnd) g.onEnd = clone(o.onEnd); if (o.delay) g.delay = o.delay; if (o.element) g.element = o.element; if (o.yaw) g.yaw = o.yaw; if (o.dir === 'back') g.yaw = (g.yaw ?? 0) + Math.PI;
  return g;
}
const updraft = (o: O): O => ({ op: 'nova', at: 'self', radius: 3, shape: 'feather', payload: { power: 0.4, lift: Math.min(2, o.up * 0.25), world: { gust: 1.5 } }, ...(o.delay && { delay: o.delay }) }) as O;
/** 由施法者再次施放的弱化版（回响/镜影/去而复返） */
export function replay(ops: readonly SkillOp[], k: number, mode: 'echo' | 'mirror', wait: number): SkillOp[] {
  const out: SkillOp[] = [];
  for (const x of ops) {
    let o = clone(x) as O, w = wait;
    const fewer = () => { o.count = Math.max(1, Math.ceil((o.count ?? 1) / 2)); };
    switch (o.op) {
      case 'dash': case 'blink': o = ghost(o); break;
      case 'launch': o = updraft(o); break;
      case 'buff': o.id = `${o.id ?? o.name ?? 'b'}~${mode}`; if (mode === 'mirror') { o.who = 'companions'; o.radius = o.radius ?? 14; } if (o.stats) scaleStats(o.stats, k); if (o.shield) o.shield *= k; if (o.heal) o.heal *= k; if (o.status) for (const s of o.status) s.dur *= k; delete o.procs; break;
      case 'summon': fewer(); o.dur *= 0.6; break;
      case 'orbit': fewer(); o.dur *= 0.7; if (mode === 'mirror') { o.speed = -o.speed; o.radius *= 1.35; } break;
      case 'trap': fewer(); break;
      case 'wall': case 'platform': if (mode === 'echo') { w += Math.max(0, o.dur - wait); o.dur *= k; } else o.dur *= ease(k); break;
      case 'zone': if (mode === 'echo' && o.dur > 4) o.dur *= 0.7; break;
      case 'special': if (ONCE.has(o.id)) { if (o.ops?.length) out.push(...replay(o.ops.map((c: O) => ({ ...c, at: c.at === 'origin' || !c.at ? 'self' : c.at })), k, mode, wait)); continue; } if (o.dur) o.dur *= ease(k); if (o.count) fewer(); break;
    }
    if (o.op !== 'buff') powerTree([o], k);
    if (mode === 'mirror') { o.yaw = (o.yaw ?? 0) + Math.PI; if (o.at === 'target') { o.at = 'aim'; o.range ??= 12; } if (placeOf(o, false).at === 'self' && (o.op === 'nova' || o.op === 'zone')) { w += 0.18; o.radius *= 1.12; } }
    const d = (o.delay ?? 0) + w; if (d > 0) o.delay = d;
    out.push(o);
  }
  if (!out.length) { const p = pulse(ops[0] as O, k * 1.4); if (wait > 0) p.delay = wait; if (mode === 'mirror') p.yaw = Math.PI; out.push(p); }
  return out;
}
/** 由图腾/分身(at=target)或灵符(at=origin)代为施放的精简版：不含位移、召唤、平台，避免自递归与数量失控 */
export function proxy(ops: readonly SkillOp[], k: number, at: 'target' | 'origin', depth = 0): SkillOp[] {
  const out: O[] = [];
  for (const x of ops) {
    if (out.length >= 4) break;
    const o = clone(x) as O, nova = (radius: number, payload: Payload, extra: Partial<O> = {}) => { const v = { op: 'nova', at, radius, payload, ...extra } as O; if (o.shape) v.shape = o.shape; if (o.element) v.element = o.element; if (o.delay) v.delay = Math.min(o.delay, 1.2); out.push(v); };
    const into = (l?: SkillOp[]) => { if (l?.length && depth < 2) out.push(...(proxy(l, 1, at, depth + 1) as O[])); };
    switch (o.op) {
      case 'melee': nova(o.reach * 0.7, o.payload, o.onHit && { onHit: o.onHit }); break;
      case 'nova': delete o.range; o.at = at; delete o.yaw; out.push(o); break;
      case 'proj': if (o.payload.power === 0 && o.payload.gauge === 0 && o.onEnd) { into(o.onEnd); break; } delete o.trail; o.count = Math.min(o.count, 6); if (at === 'origin') { if (o.pattern === 'rain') o.at = 'origin'; else { o.pattern = 'ring'; o.at = 'origin'; o.dist = Math.min(o.dist, 9); delete o.boomerang; } } else if (o.pattern === 'rain') o.at = 'target'; else delete o.at; delete o.yaw; out.push(o); break;
      case 'beam': if (at === 'target') { o.dur = Math.min(o.dur, 1); delete o.follow; delete o.at; out.push(o); } else { scalePayload(o.payload, Math.min(4, o.dur / o.tick * 0.5)); nova(clamp(o.length * 0.3, 2, 5), o.payload); } break;
      case 'zone': o.at = at; delete o.range; delete o.follow; delete o.yaw; o.dur = Math.min(o.dur, 3); delete o.onTick; out.push(o); break;
      case 'chain': o.at = at; out.push(o); break;
      case 'wall': if (live(o.payload)) nova(Math.min(4, o.length * 0.5), o.payload!); break;
      case 'dash': case 'blink': if (live(o.payload)) nova(Math.max(1.8, o.width ?? 2), o.payload!); into(o.onEnd); break;
      case 'orbit': scalePayload(o.payload, Math.min(4, o.count) * 0.6); nova(o.radius + 0.5, o.payload); into(o.release); break;
      case 'summon': case 'trap': into(o.ops); break;
      case 'buff': if (o.shield || o.heal || o.stats) out.push({ op: 'buff', who: 'allies', radius: 6, dur: Math.min(o.dur, 4), at: at === 'origin' ? 'origin' : 'self', id: `${o.id ?? o.name ?? 'b'}~proxy`, ...(o.name && { name: o.name }), ...(o.shield && { shield: o.shield }), ...(o.heal && { heal: o.heal }), ...(o.stats && { stats: (scaleStats(o.stats, k / ease(k)), o.stats) }) } as O); break;
      case 'special': if (o.ops?.length) into(o.ops); else if (!ONCE.has(o.id) && o.id !== 'parry' && o.id !== 'decoy' && o.id !== 'dream' && o.id !== 'bubble') { o.at = at; delete o.range; if (o.dur) o.dur = Math.min(o.dur, 3); out.push(o); } break;
    }
  }
  if (depth) return out;
  if (!out.some(o => o.op !== 'buff' && o.op !== 'special')) out.push({ ...pulse(ops[0] as O), at });
  powerTree(out, k); let proj = 0; walk(out, o => { if (o.op === 'proj') { o.count = Math.max(1, Math.min(o.count, 6 - proj)); proj += o.count; } });
  return out.slice(0, 4);
}

// ───────── 限量 ─────────
const KEY: Record<string, keyof typeof LIMITS> = { proj: 'proj', summon: 'summon', orbit: 'orbit', trap: 'trap' };
export function census(ops: readonly SkillOp[]) { const n = { proj: 0, summon: 0, orbit: 0, trap: 0, nodes: 0 }; walk(ops, o => { n.nodes++; const k = KEY[o.op]; if (k) n[k] += o.count ?? 1; }); return n; }
const over = (n: ReturnType<typeof census>) => (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).some(k => n[k] > LIMITS[k]);
/** 按比例收束数量，减少的份数转为单份威力（至多 ×3）；单发项无法再减，差额由数量最多的一组逐个让出 */
function shrink(ops: SkillOp[]) {
  const n = census(ops);
  for (const kind of ['proj', 'summon', 'orbit', 'trap'] as const) {
    const cap = LIMITS[kind]; if (n[kind] <= cap) continue;
    const all: { o: O; c: number }[] = []; walk(ops, o => { if (o.op === kind) all.push({ o: o as O, c: Math.max(1, Math.floor(((o as O).count ?? 1) * cap / n[kind])) }); });
    let total = all.reduce((t, x) => t + x.c, 0);
    while (total > cap) { const top = all.reduce((a, b) => b.c > a.c ? b : a); if (top.c <= 1) break; top.c--; total--; }
    while (total < cap) { const low = all.reduce((a, b) => (b.o.count ?? 1) / b.c > (a.o.count ?? 1) / a.c ? b : a); if (low.c >= (low.o.count ?? 1)) break; low.c++; total++; }
    for (const { o, c } of all) { const k = Math.min(3, (o.count ?? 1) / c); if (k <= 1) continue; o.count = c; if (o.payload) scalePayload(o.payload, k); for (const s of NEST) if (o[s]) powerTree(o[s], k); }
  }
}
export function round(v: unknown): void {
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) typeof v[i] === 'number' ? v[i] = r3(v[i]) : round(v[i]); return; }
  if (v && typeof v === 'object') { const o = v as Record<string, unknown>; for (const k in o) { const x = o[k]; if (typeof x === 'number') o[k] = r3(x); else if (x && typeof x === 'object') round(x); } }
}

export interface Forged { ops: SkillOp[]; procs: Proc[] }
/**
 * 对一组 ops 施加修饰。light=true 用于普攻：只做数值与投射类变换（命中追加与整技复制由调用方转成概率触发器）。
 */
export function forge(src: readonly SkillOp[], element: Element, a: Agg, light = false): Forged {
  const ops = clone(src) as SkillOp[], procs: Proc[] = [];
  // 1 功能技补灵潮
  const wantsHit = a.pierce || a.bounce || a.homing || a.grow || a.infuse.length || a.status.length || a.knock || a.leech || a.crit || a.critDmg || a.execute || a.world !== 1 || a.worldAdd || a.chain || a.split || a.blast || a.gravity || a.skyfall;
  const carrier = (l: readonly SkillOp[]): boolean => l.some(x => { const o = x as O; return live(o.payload) || live(o.trail?.payload) || (o.op !== 'buff' && !(o.op === 'special' && o.id === 'rebirth') && NEST.some(k => o[k] && carrier(o[k]))); });
  if (wantsHit && !carrier(ops)) { const h = (ops.find(o => o.op !== 'buff') ?? ops[0]) as O; if (h) leave({ o: h, list: ops, nested: false, n: 1 }, pulse(h)); else ops.push({ ...pulse(undefined), at: 'self' }); }
  // 2 生活作用量落定（轮换元素的技能留给引擎按当下元素推导；灌注元素的作用量由引擎 lifeFx 按 infuse 追加）
  const fix = !a.prism || a.world !== 1 || !!a.worldAdd;
  if (fix) walk(ops, (o, e) => { for (const p of [o.payload, o.trail?.payload] as (Payload | undefined)[]) if (p && !p.world && p.gauge !== 0) { const g = p.gauge ?? 1; p.world = { ...ELEMENT_WORLD[p.element ?? e] }; scaleWorld(p.world, g * Math.max(0.5, p.power)); } }, element);
  // 3 载荷类
  let anyPower = false, anyHeal = false; walk(ops, o => { for (const p of [o.payload, o.trail?.payload] as (Payload | undefined)[]) if (p) { if (p.power > 0) anyPower = true; if (p.heal || p.shield) anyHeal = true; } });
  let hasProj = false; walk(ops, o => { if (o.op === 'proj' && live(o.payload)) hasProj = true; });
  const seed = (a.leech || a.crit || a.critDmg || a.execute) && !anyPower && !anyHeal;
  walk(ops, o => {
    for (const p of [o.payload, o.trail?.payload] as (Payload | undefined)[]) {
      if (!p || !live(p)) continue; const tick = TICKING.has(o.op) || p === o.trail?.payload;
      if (seed) p.power = tick ? 0.1 : 0.35;
      if (a.leech) p.leech = (p.leech ?? 0) + a.leech; if (a.crit) p.crit = (p.crit ?? 0) + a.crit; if (a.critDmg) p.critDmg = (p.critDmg ?? 0) + a.critDmg; if (a.execute) p.execute = Math.min(0.4, Math.max(p.execute ?? 0, a.execute) + Math.min(p.execute ?? 0, a.execute) * 0.5);
      if (!anyPower && anyHeal) { const k = 1 + Math.max(0, a.crit) * (0.5 + a.critDmg) + (a.crit ? 0 : a.critDmg * 0.15) + a.leech + a.execute; if (p.heal) p.heal *= k; if (p.shield) p.shield *= k; }
      for (const i of a.infuse) { const g = i.gauge * (tick ? 0.5 : 1), l = (p.infuse ??= []), e = l.find(z => z.element === i.element); if (e) e.gauge = Math.min(2, e.gauge + g * 0.6); else l.push({ element: i.element, gauge: g }); }
      if (p !== o.trail?.payload) for (const s of a.status) { const l = (p.status ??= []), e = l.find(z => z.id === s.id), c = (s.chance ?? 1) * (tick ? 0.6 : 1); if (e) { e.chance = 1 - (1 - (e.chance ?? 1)) * (1 - c); e.dur = Math.max(e.dur, s.dur) + Math.min(e.dur, s.dur) * 0.3; e.stack = Math.min(8, (e.stack ?? 1) + (s.stack ?? 1)); } else l.push({ ...s, chance: c }); }
      if (a.knock) { if (o.op === 'zone' && a.knock < 0) o.pull = (o.pull ?? 0) - a.knock * 0.2; else p.knock = (p.knock ?? 0) + a.knock * (tick ? 0.25 : 1); }
      if (a.world !== 1 && p.world) scaleWorld(p.world, a.world);
      if (a.worldAdd) { const l = (p.world ??= {}); for (const f in a.worldAdd) l[f as 'chop'] = (l[f as 'chop'] ?? 0) + a.worldAdd[f as 'chop']! * (tick ? 0.35 : (o.count ?? o.hits ?? 1) > 4 ? 0.5 : 1); }
      if (a.pierce && !hasProj) { const l = (p.status ??= []), n = Math.min(5, Math.ceil(a.pierce / 2)), e = l.find(z => z.id === 'armorBreak'); if (e) { e.dur += 1.5; e.stack = Math.min(6, (e.stack ?? 1) + n); } else l.push({ id: 'armorBreak', dur: 4, stack: n }); }
      if (a.grow && !hasProj) { scalePayload(p, 1 + Math.min(0.6, a.grow * 4)); const l = (p.status ??= []); if (!l.some(z => z.id === 'mark')) l.push({ id: 'mark', dur: 4, stack: 1, ...(tick && { chance: 0.5 }) }); }
    }
  });
  // 4 几何类
  if (a.dur !== 1) {
    const prims = primaries(ops), lasting = prims.some(p => LASTING.has(p.o.op) || (p.o.op === 'special' && p.o.dur) || p.o.trail || p.o.payload?.status?.length || p.o.op === 'launch');
    walk(ops, o => durOp(o, a.dur));
    if (a.dur > 1 && !lasting && !light) { const p = prims.find(q => hurts(q.o.payload)) ?? prims[0]; if (p) { const ref = strongest(p.o); leave(p, { op: 'zone', radius: sizeOf(p.o), dur: 1 + (a.dur - 1) * 4, tick: 0.5, shape: p.o.shape ?? SHAPE[element], payload: layered(p, ref ? child(ref, 0.12) : { power: 0.1, gauge: 0.3 }, 1 + (a.dur - 1) * 4) } as O); } }
  }
  if (a.area !== 1) walk(ops, o => areaOp(o, a.area));
  if (a.range !== 1) walk(ops, (o, _e, d) => rangeOp(o, a.range, d === 0));
  // 5 投射类，及其在非投射技上的转化
  walk(ops, o => {
    if (o.op === 'proj' && live(o.payload)) {
      if (a.pierce) o.pierce = (o.pierce ?? 0) + a.pierce; if (a.bounce) o.bounce = (o.bounce ?? 0) + a.bounce; if (a.homing) { const h = turnRate(o.homing ?? 0); o.homing = Math.min(14, Math.max(h, a.homing) + Math.min(h, a.homing) * 0.4); }
      if (a.grow) o.grow = (o.grow ?? 0) + a.grow; if (a.boom) { if (o.boomerang || a.boom > 1) scalePayload(o.payload, 1.15); o.boomerang = true; o.pierce = Math.max(o.pierce ?? 0, 3); }
    } else if (o.op === 'chain') { if (a.bounce) o.jumps += a.bounce; if (a.pierce) o.jumpRange *= 1 + 0.06 * a.pierce; }
    if (hasProj) return;
    if (a.pierce) { const k = 1 + 0.05 * a.pierce; if (o.op === 'melee') o.reach *= k; else if (o.op === 'beam') { o.length *= k; o.width *= k; } else if (o.op === 'nova' || o.op === 'zone' || o.op === 'orbit') o.radius *= ease(k); else if (o.op === 'dash') o.width = (o.width ?? 1.4) * k; }
    if (a.grow) { const k = 1 + Math.min(0.5, a.grow * 3); if (o.op === 'melee') o.reach *= ease(k); else if (o.op === 'beam' || o.op === 'dash') o.width = (o.width ?? 1.4) * k; else if (o.radius && o.op !== 'buff') o.radius = wider(o.radius, k); }
  });
  let chain = a.chain && { ...a.chain };
  if (a.bounce && !hasProj && !primaries(ops).some(p => p.o.op === 'chain')) chain = chain ? { jumps: Math.min(10, chain.jumps + a.bounce), power: Math.max(chain.power, 0.5) } : { jumps: a.bounce, power: 0.5 };
  if (a.homing && !hasProj) for (const p of primaries(ops)) {
    const o = p.o, at = placeOf(o, p.nested).at, draw = Math.min(2.5, 0.6 + a.homing * 0.25);
    if (at === 'aim' && o.op !== 'beam' && o.op !== 'platform') { o.at = 'target'; o.range = (o.range ?? 12) * 1.15; }
    if (o.op === 'zone') o.pull = (o.pull ?? 0) + Math.min(0.6, 0.1 * a.homing); else if (live(o.payload) && ['melee', 'nova', 'dash', 'blink', 'wall'].includes(o.op)) o.payload.knock = (o.payload.knock ?? 0) - draw;
    if (o.op === 'melee') o.reach *= 1.15; else if (o.op === 'beam') { o.follow = true; o.width *= 1.3; } else if (o.op === 'dash') o.width = (o.width ?? 1.4) * 1.5; else if (o.op === 'chain') { o.jumpRange *= 1.4; o.jumps += 1; } else if (o.op === 'summon') o.reach *= 1.3; else if (o.op === 'trap') o.radius *= 1.3;
    else if (o.op === 'orbit') (o.release ??= []).push({ op: 'proj', pattern: 'ring', count: Math.min(o.count, 6), speed: 16, radius: 0.35, dist: 16, homing: a.homing + 2, shape: o.shape ?? SHAPE[element], payload: child(o.payload, 1.2) });
  }
  // 6 数量
  if (a.multi) multi(ops, a.multi, false);
  // 7 威力
  if (a.power !== 1) powerTree(ops, a.power);
  // 8 元素痕
  if (a.trail.length && !light) {
    const movers = primaries(ops).filter(p => (p.o.op === 'dash' || (p.o.op === 'proj' && p.o.count <= 6 && p.o.pattern !== 'rain')) && !(p.o.op === 'proj' && !live(p.o.payload)));
    for (const t of a.trail) {
      const pl: Payload = { power: t.power, element: t.element, gauge: 0.6, world: { ...ELEMENT_WORLD[t.element] } }; scaleWorld(pl.world!, 0.4);
      if (movers.length) for (const m of movers) { const o = m.o; /* 多枚/弹射的飞行物会铺出很多段痕迹，按段数摊薄 */ const thin = o.op === 'proj' ? 1 / Math.sqrt(Math.max(1, o.count) * (1 + 0.5 * (o.bounce ?? 0)) * (o.boomerang ? 1.5 : 1)) : 1; if (!o.trail) o.trail = { radius: o.op === 'dash' ? Math.max(1.1, (o.width ?? 1.6) * 0.6) : Math.max(0.9, o.radius * 1.3), dur: t.dur, tick: 0.5, payload: layered(m, { ...clone(pl), power: pl.power * thin }, t.dur) }; else { o.trail.dur = Math.max(o.trail.dur, t.dur); const q = o.trail.payload as Payload; q.power += t.power * 0.6 * thin; (q.infuse ??= []).push({ element: t.element, gauge: 0.5 }); if (q.world) for (const f in pl.world) q.world[f as 'chop'] = (q.world[f as 'chop'] ?? 0) + pl.world![f as 'chop']!; } }
      else { const ps = primaries(ops), p = ps.find(q => live(q.o.payload)) ?? ps[0]; if (p) leave(p, { op: 'zone', radius: Math.max(1.6, sizeOf(p.o) * 0.8), dur: t.dur, tick: 0.5, element: t.element, shape: SHAPE[t.element], payload: layered(p, clone(pl), t.dur) } as O); }
    }
  }
  const core = !light && (a.boom || a.clone || a.totem || a.mine) ? clone(ops) : [];
  // 9 命中追加：瞬发类直接挂在命中上；持续类改为带内置冷却的触发器
  if (!light && (a.split || a.blast || chain || a.gravity || a.skyfall)) {
    const all = primaries(ops), pick = all.some(p => hurts(p.o.payload)) ? hurts : live, val = (p: Prim) => { const s = strongest(p.o); return s ? (s.power + (s.heal ?? 0)) * p.n * (p.o.count ?? 1) : 0; };
    const burst = all.filter(p => !TICKING.has(p.o.op) && pick(p.o.payload)).sort((x, y) => val(y) - val(x)).slice(0, 3), tick = all.filter(p => TICKING.has(p.o.op) && pick(p.o.payload)).sort((x, y) => val(y) - val(x))[0];
    const tickRef = tick && child(floorPower(strongest(tick.o)!, 0.12), clamp(0.6 / (tick.o.tick ?? 0.4), 1, 3)), chance = burst.length ? 0.5 : undefined;
    // 命中敌人触发之外，采尽资源/收下作物时也触发一次，让连锁、爆裂、引力同样服务于采集
    const both = (icd: number, ops: SkillOp[], desc: string, chance?: number, stroke?: boolean) => procs.push({ on: 'hit', icd, ops, desc: `命中时${desc}`, ...(chance && { chance }) }, { on: 'harvest', icd: stroke ? icd : icd * 0.5, ops: clone(ops), desc: `${stroke ? '采伐命中' : '采尽资源'}或收割时${desc}`, ...(stroke && { stroke }) });
    for (const p of burst) {
      const o = p.o, ref = floorPower(strongest(o)!, 0.35), shape = o.shape ?? SHAPE[element], per = o.op === 'melee' ? 1 / Math.sqrt(o.hits ?? 1) : 1;
      if (a.split) {
        const shard = (count: number, k: number, extra: Partial<O>): O => ({ op: 'proj', pattern: 'ring', count, speed: 18, radius: 0.35, dist: 7, shape, payload: child(ref, k), ...extra }) as O;
        if (o.op === 'proj') { const room = Math.max(1, Math.floor(LIMITS.proj / Math.max(1, p.n * o.count))), c = Math.min(a.split.count, room); (o.onHit ??= []).push(shard(c, a.split.power * Math.min(2.5, a.split.count / c), { at: 'origin' })); }
        else { const c = Math.min(8, a.split.count * 2); leave(p, shard(c, a.split.power * per * Math.min(2, a.split.count * 2 / c), { dist: sizeOf(o) + 5 }), 0.1); }
      }
      if (a.blast) { const boom = { op: 'nova', radius: a.blast.radius, shape, payload: child(ref, a.blast.power * per) } as O; if (o.op === 'proj') (o.onHit ??= []).push({ ...boom, at: 'origin' }); else leave(p, { ...boom, radius: Math.max(a.blast.radius, sizeOf(o) * 0.9) }, 0.24); }
      if (chain) { const c = { op: 'chain', at: 'origin', jumps: chain.jumps, jumpRange: 7, falloff: 0.92, shape: SHAPE[element], payload: child(ref, chain.power * per) } as O; if (o.op === 'blink') (o.onEnd ??= []).push(c); else (o.onHit ??= []).push(c); }
    }
    if (tick && tickRef) {
      const o = tick.o, shape = o.shape ?? SHAPE[element];
      if (a.split) both(0.6, [{ op: 'proj', pattern: 'ring', at: 'origin', count: a.split.count, speed: 18, radius: 0.35, dist: 7, shape, payload: child(tickRef, a.split.power) }], `迸出 ${a.split.count} 枚碎片`, chance);
      if (a.blast) both(0.7, [{ op: 'nova', at: 'origin', radius: a.blast.radius, shape, payload: child(tickRef, a.blast.power) }], '引发爆裂', chance);
      if (chain) { if (o.op === 'chain') { o.jumps += chain.jumps; scalePayload(o.payload, 1 + chain.power * 0.3); } else both(0.45, [{ op: 'chain', at: 'origin', jumps: chain.jumps, jumpRange: 7, falloff: 0.92, shape: SHAPE[element], payload: child(tickRef, chain.power) }], `弹向附近 ${chain.jumps} 个目标`, chance); }
    }
    const ref = tickRef && !burst.length ? tickRef : burst[0] ? floorPower(strongest(burst[0].o)!, 0.35) : { power: 0.4 };
    if (a.gravity) { for (const p of all) if (p.o.op === 'zone') p.o.pull = (p.o.pull ?? 0) + a.gravity.force * 0.25; both(1.1, [{ op: 'zone', at: 'origin', radius: a.gravity.radius, dur: 0.75, tick: 0.15, pull: a.gravity.force * 0.35, shape: 'portal', payload: { power: 0, gauge: 0, world: { gust: 0.6 } } }], '生出引力漩涡'); }
    // 长效幻技会反复触发：按持续时间拉长间隔，整段约落 4~5 轮
    if (a.skyfall) both(clamp(Math.max(0, ...all.map(p => lifeOf(p.o))) / 4, 0.9, 2.5), [{ op: 'proj', pattern: 'rain', at: 'origin', count: a.skyfall.count, area: 2.4, speed: 24, radius: 0.9, dist: 14, shape: element === 'thunder' ? 'bolt' : element === 'light' ? 'star' : 'meteor', payload: child(ref, a.skyfall.power) }], `引落 ${a.skyfall.count} 记天降打击`, undefined, true);
  }
  // 10 整技复制
  const extras: { ops: SkillOp[]; w: number }[] = [];
  if (a.boom && !hasProj) {
    const back: SkillOp[] = [], k = light ? 0.2 : Math.min(0.6, 0.4 + 0.1 * (a.boom - 1));
    for (const x of core.length ? core : clone(ops)) { const o = x as O;
      if (o.op === 'dash' || o.op === 'blink') { const g = ghost(o); delete g.onEnd; g.boomerang = true; powerTree([g], k); g.delay = (o.delay ?? 0) + (o.time ?? 0.1) + 0.1; back.push(g); }
      else if (o.op === 'buff') { const b = clone(o); b.id = `${o.id ?? o.name ?? 'b'}~back`; b.dur *= k; b.delay = lifeOf(o); delete b.procs; back.push(b); }
      else if (['wall', 'platform', 'summon', 'trap'].includes(o.op)) { const b = clone(o); b.dur *= k; b.delay = lifeOf(o); back.push(b); }
      else back.push(...replay([o], k, 'echo', lifeOf(o) - (o.delay ?? 0) + (light ? 0.2 : 0.4)));
    }
    extras.push({ ops: back, w: k });
  }
  if (!light) {
    const main = primaries(ops)[0], spot = main ? placeOf(main.o, false) : { at: 'self' as const };
    if (a.mirror) extras.push({ ops: replay(ops, a.mirror, 'mirror', 0), w: a.mirror });
    if (a.echo) for (let i = 1; i <= a.echo.times; i++) extras.push({ ops: replay(ops, a.echo.power, 'echo', a.echo.delay * i), w: a.echo.power });
    if (a.clone) { const interval = Math.max(1.4, a.clone.dur / 2); extras.push({ w: a.clone.power, ops: [{ op: 'summon', kind: 'spirit', clone: true, at: 'self', count: 1, dur: a.clone.dur, interval, reach: 12, shape: 'mirror', ops: proxy(core, a.clone.power, 'target') }] }); }
    if (a.totem) { const casts = a.totem.dur / a.totem.interval, k = a.totem.power * Math.min(1, 2.4 / (casts * a.totem.power)); extras.push({ w: Math.min(1, casts * k * 0.5), ops: [{ op: 'summon', kind: 'totem', ...(spot.at === 'target' || spot.at === 'origin' ? { at: 'aim' as const, range: 12 } : spot), count: 1, dur: a.totem.dur, interval: a.totem.interval, reach: 14, shape: 'totem', ops: proxy(core, k, 'target') }] }); }
    if (a.mine) extras.push({ w: a.mine.power, ops: [{ op: 'trap', at: 'self', count: a.mine.count, spread: 1.5 + a.mine.count * 0.6, radius: 1.7, arm: 0.5, dur: 20, shape: 'crystal', ops: proxy(core, a.mine.power, 'origin') }] });
    if (a.orbit) { let ref: Payload | undefined; for (const p of primaries(ops)) { const s = strongest(p.o); if (s && (!ref || s.power > ref.power)) ref = s; } extras.push({ w: 0.2, ops: [{ op: 'orbit', at: 'self', count: a.orbit.count, radius: 2.1, dur: a.orbit.dur, speed: 4.5, shape: SHAPE[element], payload: ref ? { ...child(floorPower(ref, 0.5), 1), power: a.orbit.power * clamp(ref.power, 0.6, 1.4), gauge: 0.35 } : { power: a.orbit.power * 0.8, gauge: 0.35 } }] }); }
  }
  // 11 施放时自益（先于限量构建：蓄纹里的触发弹体也计入总数）
  const self: SkillOp[] = [];
  if (!light) {
    const held = a.procs.filter(p => p.on === 'hurt' || p.on === 'dash' || p.on === 'basic');
    if (a.guard) self.push({ op: 'buff', who: 'self', id: 'rune_guard', name: '护纹', dur: 6, shield: a.guard, shape: 'crystal' });
    if (a.haste) self.push({ op: 'buff', who: 'self', id: 'rune_haste', name: '疾纹', dur: a.haste.dur, stats: { move: a.haste.v }, shape: 'feather' });
    if (a.boons.length) self.push({ op: 'buff', who: 'self', id: 'rune_boon', name: '灵泽', dur: Math.max(...a.boons.map(b => b.dur)), status: a.boons.map(b => ({ ...b })) });
    if (held.length) self.push({ op: 'buff', who: 'self', id: 'rune_proc_' + held.map(p => p.on).join(''), name: '蓄纹', dur: 8, procs: held.map(p => ({ ...clone(p), icd: Math.max(0.2, p.icd ?? 0.4) })) });
    for (const p of a.procs) if (!held.includes(p)) procs.push({ ...clone(p), ...(p.on !== 'cast' && { icd: Math.max(0.15, p.icd ?? 0.4) }) });
  }
  // 12 限量：先收束数量，仍超出则舍去末位副本并折成主体威力
  for (;;) {
    const all = [...self, ...ops, ...extras.flatMap(e => e.ops)]; shrink(all);
    if (!over(census(all))) break;
    const e = extras.pop(); if (!e) { const n = census(ops); if (n.nodes <= LIMITS.nodes && ops.length < 2) break; const cut = ops.pop() as O | undefined; if (!cut) break; if (ops[0]) powerTree([ops[0]], 1.1); continue; }
    powerTree(ops, 1 + e.w * 0.6);
  }
  ops.push(...extras.flatMap(e => e.ops)); ops.unshift(...self);
  return { ops, procs };
}
