// 鱼的脑子：游弋、按站位选招、连段、斗志，以及一次出招从前兆到结算的流程。
import type { MoveId, Tech } from '../../core/types';
import { clamp, damp } from '../../core/math';
import { MOVE_MAP } from '../../data/moves';
import { JIN, OPEN, REGEN } from './api';
import type { ActiveMove, Grade, MoveDef } from './api';
import { WIND, bump, ease, newRun, setAnim, type Run } from './kit';
import { HANDLERS } from './moves/index';
import { altGrade, altTick } from './moves/alts';
import { detonate, stacksOf, eff } from './status';
import { refill } from './skills';
import { STATUS } from '../../data/statuses';
import type { Sim } from './sim';

interface Entry { id: MoveId; p?: Record<string, number>; w: number; from: number; seq?: MoveId[]; def: MoveDef }
export interface Ai {
  next: number; str: { seq: MoveId[]; i: number } | null; pool: Entry[] | null; cd: Map<MoveId, number>; noCancel: Map<MoveId, number>; force: MoveId | null; dry: number; sig: boolean; bolt: boolean;
  side: 1 | -1; sideT: number; out: number; yT: number; press: number; surge: number; surgeT: number; dart: number; near: number; stagger: number; grace: number; ph: number;
  runV: number; runT: number; burrow: number; froze: number; frozeT: number; freezeCancel: boolean; dot: number; dotT: number; hintT: number; endT: number; shown: Map<MoveId, number>;
}
export const aiReset = (): Ai => ({ next: 1.5, str: null, pool: null, cd: new Map(), noCancel: new Map(), force: null, dry: 0, sig: false, bolt: false, side: 1, sideT: 0, out: 0.5, yT: NaN, press: 0, surge: 0, surgeT: 1.5, dart: 0, near: 0, stagger: 0, grace: 0.8, ph: 0, runV: 0, runT: 0, burrow: 0, froze: 0, frozeT: 0, freezeCancel: false, dot: 0, dotT: 0, hintT: 0, endT: 0, shown: new Map() });

const VS = [0, 1.5, 1.8, 2.2, 2.6, 3, 3.4, 3.8, 4.2, 5, 6];
/** 这条鱼的巡游速度 m/s */
export const speedOf = (S: Sim) => { const f = S.state.fish; return VS[f.inst.tier]! * (f.sp.stat.speed ?? 1) * (0.72 + 0.28 * (f.stamina / f.staminaMax)); };
const temperOf = (S: Sim) => { const f = S.state.fish, m = f.inst.mood; return Math.max(0.4, (f.sp.stat.temper ?? 1) * (m === 'lie' ? 1.3 : m === 'juan' ? 0.8 : 1)); };

// ───── 游弋 ─────
function wander(S: Sim, dt: number) {
  const s = S.state, f = s.fish, b = S.b, ai = S.ai, vs = speedOf(S), agi = f.sp.stat.agility ?? 1, lean = S.inp.lean, st = f.stamina / f.staminaMax, D = s.line.dist;
  if (Number.isNaN(ai.yT)) { ai.yT = f.y; ai.side = S.rng.chance(0.5) ? 1 : -1; ai.ph = S.rng.range(0, 6.28); }
  if ((ai.sideT -= dt) <= 0) { if (S.rng.chance(0.62)) ai.side = -ai.side as 1 | -1; ai.sideT = S.rng.range(1.3, 2.8) / Math.max(0.5, agi); ai.out = S.rng.range(0.2, 1); }
  if (S.shoal > 0 && ai.sideT > 0.4) ai.sideT = 0.4;
  // 倾向鱼头反侧久了，它会被带得掉头
  if (lean[0] * ai.side < -0.5 && S.T > 0.3) { if ((ai.press += dt * S.st.control) > 1.15) { ai.press = 0; ai.side = -ai.side as 1 | -1; ai.sideT = S.rng.range(1.4, 2.4); } } else ai.press = Math.max(0, ai.press - dt);
  const [d0, d1] = f.sp.depth, pref = -clamp(d0 + (d1 - d0) * 0.35, 0.8, Math.min(S.floor * 0.8, 24)) * (0.4 + 0.6 * st) * (f.inst.mood === 'chen' ? 1.4 : 1);
  ai.yT = clamp(ai.yT + clamp(pref - ai.yT, -0.4, 0.4) * dt + lean[1] * 2.8 * S.st.control * dt, S.lo + 0.2, S.hi - 0.35);
  if ((ai.surgeT -= dt) <= 0) { ai.surgeT = S.rng.range(1.8, 3.6); ai.surge = 0.55; } ai.surge = Math.max(0, ai.surge - dt);
  // 贴着船待不住，隔一阵就往外窜一截
  if (D < 7 && st > 0.12) { if ((ai.near += dt) > 2.4) { ai.near = -3; ai.dart = 1; } } else ai.near = Math.max(Math.min(ai.near, 0), ai.near - dt); ai.dart = Math.max(0, ai.dart - dt); ai.stagger = Math.max(0, ai.stagger - dt);
  const t = s.t + ai.ph; let p = 0.42 + 0.045 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 4.3) + 0.15 * bump(ai.surge / 0.55) + 0.02 * (f.stage - 1);
  p *= 0.84 + 0.16 * st; b.lat = ai.side * vs * (0.42 + 0.3 * ai.out); b.vert = clamp((ai.yT - f.y) * 1.1, -vs * 0.7, vs * 0.7); b.agil = 2.4 + 0.8 * agi; b.turn = 2.2 + 1.4 * agi;
  if (ai.stagger > 0) { p *= 0.65; b.lat *= 0.3; } if (ai.dart > 0) { p = Math.max(p, 0.72); b.drag = 0.1; b.lat *= 0.5; } b.pull = p; b.anim = ai.dart > 0 ? 'dash' : ai.press > 0.7 ? 'turn' : 'swim';
}

// ───── 选招 ─────
function pool(S: Sim): Entry[] {
  const f = S.state.fish, a: Entry[] = []; for (const m of [...f.sp.moves, ...(S.setup.moves ?? [])]) { const def = MOVE_MAP.get(m.id); if (def) a.push({ id: m.id, p: m.p, w: m.w ?? 1, from: Math.min(f.stages, m.from ?? def.minStage ?? 1), def }); }
  const own = a.length; for (const q of f.sp.strings ?? []) { const def = MOVE_MAP.get(q.seq[0]!); if (def && q.seq.length > 1) a.push({ id: q.seq[0]!, w: (q.w ?? 1) * Math.max(0.5, own * 0.28), from: Math.min(f.stages, q.from ?? 1), seq: q.seq, def }); } return a;
}
/** 站位决定它想出什么 */
function weight(S: Sim, e: Entry): number {
  const s = S.state, f = s.fish, ai = S.ai, d = e.def, tags = d.tags; if (e.from > f.stage || (ai.cd.get(e.id) ?? -1) > s.t || e.w <= 0) return 0; let w = e.w;
  if (e.seq && f.inst.tier < 3) return 0;
  const depth = -f.y, bottom = f.y - S.lo, dl = S.inp.lean[0] * ai.side, m = f.inst.mood;
  if (d.tech === 'bow' || tags?.includes('air')) { if (e.id !== 'burnline') w *= depth < 3.5 ? 2.5 : depth < 12 ? 2.5 - (2.3 * (depth - 3.5)) / 8.5 : 0.2; }
  if (tags?.includes('deep')) { w *= bottom < Math.max(1.5, S.floor * 0.22) ? 2 : depth < 2.5 ? 0.3 : 1; if (m === 'chen') w *= 1.6; }
  if (tags?.includes('lateral')) w *= dl > 0.35 ? 1.6 : dl < -0.35 ? 0.5 : 1;
  if (d.tech === 'give') { if (S.redT > 2) w *= 2; if (m === 'jing') w *= 1.6; const fear = stacksOf(S, 'fear'); if (fear) w *= 1 + (STATUS.fear.k.flee! - 1) * Math.min(1, fear * 0.5); }
  if (d.tech === 'chase' && (S.slackT > 0.3 || s.line.dist < 8)) w *= 2.5;
  if (d.tech === 'doubt') w *= f.sp.stat.cunning ?? 1;
  return w;
}
function choose(S: Sim) {
  const ai = S.ai, f = S.state.fish; ai.pool ??= pool(S);
  if (ai.force) { const id = ai.force; ai.force = null; if (beginMove(S, id)) return; }
  if (ai.bolt) { ai.bolt = false; if (beginMove(S, 'bolt', { dist: 10 + 4 * f.inst.tier, dur: 2.2 + 0.2 * f.inst.tier })) return; }
  if (ai.sig) { ai.sig = false; let best: Entry | undefined; for (const e of ai.pool) if (e.seq && e.from <= f.stage && (!best || e.from > best.from)) best = e; if (best && f.inst.tier >= 3) { ai.str = { seq: best.seq!, i: 0 }; if (beginMove(S, best.id)) return; ai.str = null; } }
  let e = S.rng.weighted(ai.pool, (x) => weight(S, x));
  // 会的招少，又都在歇：顶多愣一会儿，就把最早歇好的那招提前使出来
  if (!e) { if ((ai.dry += 0.35) < 1) { ai.next = 0.35; return; } const at = (x: Entry) => ai.cd.get(x.id) ?? 0; for (const x of ai.pool) if (!x.seq && x.from <= f.stage && x.w > 0 && (!e || at(x) < at(e))) e = x; if (!e) { ai.next = 0.35; return; } } ai.dry = 0;
  if (e.seq) ai.str = { seq: e.seq, i: 0 }; if (!beginMove(S, e.id)) { ai.str = null; ai.next = 0.5; }
}
export function provoke(S: Sim, move?: MoveId) { if (S.run || S.state.phase !== 'fight') return; S.ai.force = move && MOVE_MAP.has(move) ? move : null; S.ai.next = 0; }
export function hintStep(S: Sim, dt: number) {
  const s = S.state, ai = S.ai; if (S.known < 3 || s.phase !== 'fight' || S.run) { if (s.hint) delete s.hint; return; } if ((ai.hintT -= dt) > 0) return; ai.hintT = 0.2; ai.pool ??= pool(S);
  const m = ai.shown; m.clear(); let sum = 0, best = '', bw = 0; const sure = ai.str && ai.str.i > 0 ? ai.str.seq[ai.str.i] : ai.force;
  if (sure) { s.hint = { move: sure, p: 1 }; return; } for (const e of ai.pool) { const w = weight(S, e); if (w <= 0) continue; sum += w; const v = (m.get(e.id) ?? 0) + w; m.set(e.id, v); if (v > bw) { bw = v; best = e.id; } } if (sum > 0) s.hint = { move: best, p: bw / sum }; else delete s.hint;
}

// ───── 每步 ─────
export function aiStep(S: Sim, dt: number, driven: boolean) {
  const s = S.state, f = s.fish, ai = S.ai, b = S.b; ai.grace = Math.max(0, ai.grace - dt);
  if (ai.freezeCancel) { ai.freezeCancel = false; if (S.run && S.run.m.phase !== 'end' && S.run.m.tech !== 'steer') { dropMove(S); ai.str = null; ai.next = 0.6; } }
  if (S.run) return; if (f.y > 0.03 && !driven) { b.air = true; b.agil = 0.4; b.pull = 0.2; b.anim = 'leap'; return; }
  if (S.frozen()) { b.pull = 0.2; b.lat = 0; b.anim = 'limp'; b.turn = 0; return; }
  if (ai.burrow > 0) { b.hold = true; b.stuck = true; b.anim = 'cling'; b.vert = 0; return; }
  if (ai.runT > 0) { ai.runT -= dt; b.pull = 0.62; b.drag = 0.62 / Math.max(2, ai.runV * 1.5); b.lat = ai.side * 1.2; b.anim = 'dash'; s.line.out = Math.min(s.line.max, s.line.out + ai.runV * dt); ai.grace = Math.max(ai.grace, 0.5); return; }
  if (driven) return; wander(S, dt); if ((ai.next -= dt) <= 0) choose(S);
}
const REVEAL = [0.35, 0.7];
export function beginMove(S: Sim, id: MoveId, over?: Record<string, number>): boolean {
  const def = MOVE_MAP.get(id), s = S.state, f = s.fish, ai = S.ai; if (!def || S.run || s.phase !== 'fight' || ai.burrow > 0) return false; ai.pool ??= pool(S);
  let real = def, ref = ai.pool.find((e) => e.id === id && !e.seq), fake: Tech | null = null; const tier = f.inst.tier;
  if (def.tech === 'doubt') { // 假相：抽一招真的打，字是假的；反钓：真招就是「别碰」
    if (!def.p?.lure) { const c = ai.pool.filter((e) => !e.seq && e.from <= f.stage && e.def.tech !== 'doubt' && e.def.tech !== 'steer' && e.def.tech !== 'tune' && e.def.tech !== 'rhythm'); const e = c.length ? S.rng.pick(c) : undefined; real = e?.def ?? MOVE_MAP.get('cut')!; ref = e; }
    const opts = (['oppose', 'give', 'hoist', 'chase', 'pump', 'pluck', 'unwind', 'still'] as Tech[]).filter((t) => t !== real.tech && !(def.p?.lure && t === 'still')); fake = S.rng.pick(opts);
  }
  const p: Record<string, number> = { ...real.p, ...ref?.p, ...over }, h = HANDLERS[real.tech]!, i = ai.str?.i ?? 0, chainTell = i > 0 ? 0.6 : 1, agi = f.sp.stat.agility ?? 1;
  let tell = (p.tell ?? Math.max(real.tell, def.tell)) * chainTell * clamp(1.12 - 0.12 * agi, 0.8, 1.2) * (f.inst.mood === 'lie' ? 0.92 : 1) * (f.stage === 3 ? 0.92 : 1); if (i > 0) tell = Math.max(0.45, tell);
  const m: ActiveMove = { id, def, tech: real.tech, phase: 'tell', t: 0, tell, dur: p.dur ?? real.dur, progress: 0, window: 0, shown: fake ?? real.tech, reveal: 0 }; if (fake) m.fake = true; if (ai.str) m.string = { i, n: ai.str.seq.length };
  const r = newRun(m, def, real, h, p); r.side = S.rng.chance(0.5) ? 1 : -1; r.d0 = s.line.dist; r.y0 = f.y; r.w = winOf(S, false); S.run = r; h.setup(S, r);
  const su = S.setup, taught = su.taught, lesson: Tech = fake ? 'doubt' : m.tech, first = !!taught && !taught.has(lesson);
  // 字几时露面与先机几时截止是两回事：全示、地听让字早早亮出来，手快照样抢得到先机
  m.lead = su.hints === 'none' ? 99 : m.tell * (REVEAL[0]! + (REVEAL[1]! - REVEAL[0]!) * (su.hints === 'full' ? 0 : clamp((su.fam?.[m.tech] ?? 0) / 10))); m.reveal = su.hints === 'full' || first ? 0 : m.lead;
  if (first) { taught.add(lesson); S.emit({ k: 'teach', tech: lesson }); S.time(0.3, 1.4); }
  ai.cd.set(id, s.t + m.tell + m.dur + def.cd); s.move = m; setAnim(S, real.anim, true); S.vibK = Math.min(1, S.vibK + 0.4); S.emit(fake ? { k: 'tell', move: id, tech: m.shown, fake: true } : { k: 'tell', move: id, tech: m.tech }); S.ctxs.fire1('move', m); return true;
}
/** 判定窗口倍率：装备 × 宽松度 × 醉 × 先机 */
const winOf = (S: Sim, early: boolean) => clamp(S.st.window * (S.setup.assist ?? 1) * (1 + STATUS.drunk.k.window! * stacksOf(S, 'drunk') * eff(S)) * (early ? 1.25 : 1), 0.4, 2.6);

export function moveStep(S: Sim, dt: number) {
  const r = S.run!, m = r.m, b = S.b, s = S.state; m.t += dt; b.anim = s.fish.anim;
  if (m.phase === 'tell') {
    const wd = WIND[r.real.anim]; if (wd) s.fish.animT = wd * ease(m.t / m.tell);
    b.pull = 0.34; b.vert = 0; b.lat = 0; b.agil = 3; b.slip = 1; r.h.tell?.(S, r, dt); const pr = m.t > 0.05 && r.h.prep(S, r); S.prot = pr; // 架子摆对了，前兆里就护着你
    if (!m.early && m.t < (m.lead ?? m.reveal) && m.t > 0.08) { if (pr) { r.prep += dt; if (r.prep > 0.1) { m.early = true; S.rs.earlies++; S.gainJin(6); S.emit({ k: 'early', move: m.id }); } } else r.prep = 0; }
    if (r.parry) { resolve(S, r, r.parry, 'parry'); return; }
    if (m.t >= m.tell) { m.t -= m.tell; m.phase = 'act'; r.w = winOf(S, !!m.early); s.fish.animT = WIND[r.real.anim] ?? s.fish.animT; r.h.begin?.(S, r); S.emit({ k: 'act', move: m.id, tech: m.tech }); }
    if (m.phase === 'tell') return;
  }
  if (m.phase === 'act') {
    r.ok = false; let g = r.h.act(S, r, dt); const alt = m.alts?.length ? altTick(S, r, dt) : false; if (S.run !== r || m.phase !== 'act') return;
    if (r.ok) r.okAt = s.t; const fine = s.t - r.okAt < 0.12; if (r.ok && m.t < 0.05) r.k = 0.6; // 换手的一瞬不算松懈
    r.k = damp(r.k, fine ? 0.6 : 1, 14, dt); S.prot = fine || alt; if (r.parry) { resolve(S, r, r.parry, 'parry'); return; }
    // 有替代解时先不判死，打完整段再看哪边成立
    if (m.alts?.length) { if (r.stash && g) g = 'miss'; if (g === 'miss' && m.t < m.dur * 0.94) { r.stash = true; g = 0; } if (r.stash && m.t >= m.dur) g = 'miss'; if (g) { const [ag, via] = altGrade(r); if (rank(ag) > rank(g)) { resolve(S, r, ag, via); return; } } }
    if (g) resolve(S, r, g, m.tech); return;
  }
  // 收尾：拆中露破绽，失手则拖着线跑
  S.prot = m.grade !== 'miss'; b.pull = m.grade === 'miss' ? 0.5 : 0.24; b.lat = r.side * (m.grade === 'miss' ? 2 : 0.4); if (s.fish.y > 0.02) b.air = true; if (S.ai.runT > 0) { S.ai.runT -= dt; b.pull = 0.62; b.drag = 0.62 / Math.max(2, S.ai.runV * 1.5); s.line.out = Math.min(s.line.max, s.line.out + S.ai.runV * dt); }
  if (m.t >= S.ai.endT) { S.run = null; delete s.move; if (S.ai.burrow > 0) setAnim(S, 'cling', true); if (S.ai.str) { if (!beginMove(S, S.ai.str.seq[S.ai.str.i]!)) { S.ai.str = null; S.ai.next = 0.6; } } }
}
const rank = (g: Grade | 0) => (g === 'perfect' ? 2 : g === 'good' ? 1 : 0);
export function moveStrike(S: Sim, age: number): boolean {
  const r = S.run, ai = S.ai; if (!r) { if (ai.burrow > 0 && S.state.line.tension >= 0.6) { ai.burrow--; S.vibK = 1; S.fx('snap', 0.5); if (ai.burrow <= 0) { S.unbuff('burrowed'); S.posture(6, 'burrow'); ai.stagger = 0.8; } return true; } return false; }
  const m = r.m, at = (m.phase === 'tell' ? m.t - m.tell : m.t) - age; if (m.phase === 'end') return false;
  if (m.alts?.includes('parry') && !r.done && at > -0.85 && at < 0.5) { const w = 0.26 * r.w * (m.ease ?? 1), d = Math.abs(at); r.done = true; r.parry = d <= w * 0.3 ? 'perfect' : d <= w ? 'good' : 0; S.emit({ k: 'beat', i: 0, grade: r.parry || 'miss' }); if (r.parry) return true; }
  if (m.phase !== 'act') { r.noise = m.t; return false; } return r.h.strike?.(S, r, at) ?? false;
}
export function dropMove(S: Sim) { if (!S.run) return; S.run = null; delete S.state.move; }
export function cancelMove(S: Sim, wall = false): boolean {
  const r = S.run, ai = S.ai, t = S.state.t; if (!r || r.m.phase === 'end' || (!wall && (ai.noCancel.get(r.m.id) ?? -1) > t)) return false; ai.noCancel.set(r.m.id, t + 10); dropMove(S); ai.str = null; ai.next = S.rng.range(0.8, 1.3); ai.stagger = 0.5; return true;
}

// ───── 结算 ─────
type Via = Tech | 'parry' | 'hold' | 'song' | 'gadget';
const STRIKEY = new Set<Tech>(['give', 'bow', 'pluck', 'rhythm']);
export function resolve(S: Sim, r: Run, g: Grade, via: Via) {
  const m = r.m, s = S.state, ai = S.ai, rs = S.rs, tech = m.tech, def = r.def, cut = m.phase === 'tell' ? 0.2 : 1; if (m.phase === 'end') return;
  if (m.fake && g !== 'miss' && via === tech) g = m.early ? 'perfect' : 'good'; // 识破假字还得快，才算完美
  m.grade = g; m.phase = 'end'; m.t = 0; S.prot = false; if (g !== 'miss') m.progress = 1;
  const tl = (rs.techs[tech] ??= { perfect: 0, good: 0, miss: 0 }); tl[g]++; if (m.fake && tech !== 'doubt') (rs.techs.doubt ??= { perfect: 0, good: 0, miss: 0 })[g]++;
  S.ctxs.fire1('judge', { m, grade: g, via }); if (s.phase !== 'fight') return; const last = !ai.str || ai.str.i >= ai.str.seq.length - 1;
  if (g === 'miss') {
    S.woundT = s.t + REGEN.wound; S.slips++; rs.misses++; s.combo = 0; S.addQuality(-7); S.emit({ k: 'counter', move: m.id, tech, grade: g, combo: 0 }); const F = def.fail;
    if (F.hook) S.unhook(F.hook / S.st.hook); if (F.run) { ai.runV = F.run / 0.8; ai.runT = 0.8; } if (F.status) S.ail(F.status); if (F.hurt) S.hurt(F.hurt * S.hurtK * S.nag, 'miss', [m.id, ...(def.tags ?? [])]);
    if (ai.str) { ai.str = null; S.emit({ k: 'string', ok: false }); } S.ctxs.fire1('fail', { move: def, tech }); ai.endT = 0.8;
  } else {
    if (via !== 'gadget' && via !== 'song') S.slips = 0; const pf = g === 'perfect'; if (pf) rs.perfects++; else rs.goods++; s.combo++; rs.maxCombo = Math.max(rs.maxCombo, s.combo); S.emit({ k: 'counter', move: m.id, tech, grade: g, combo: s.combo });
    S.cleanse(); S.gainJin(pf ? JIN.perfect : JIN.good); S.unhook(pf ? -12 : -5); S.addQuality(pf ? 6 : 2.5);
    const total = Math.min(m.tell + (m.dur / r.ext) * cut, (r.real.tell + r.real.dur) * 1.5); // 反制伤补的是陪它演完这一招的时间；前兆里就弹掉的，省下的时间已经是赚头
    S.damage(total * (pf ? 1 : 0.45), 'counter', { tags: ['counter', tech], crit: 'roll' });
    S.posture(def.posture[pf ? 0 : 1] * (m.early ? 1.35 : 1) * (STRIKEY.has(tech) ? 1 + (S.st.strike - 1) * 0.5 : 1), 'counter'); detonate(S, pf);
    S.recent.counters++; if (S.recent.counters % 3 === 0) refill(S);
    S.ctxs.fire1('counter', { move: def, tech, grade: g }); ai.endT = pf ? 0.5 : 0.38; ai.stagger = pf ? 0.9 : 0.45; if (pf) s.fish.open = OPEN.dur;
    if (ai.str && last) { ai.str = null; rs.strings++; S.emit({ k: 'string', ok: true }); S.posture(25, 'string'); }
  }
  if (ai.str) { ai.str.i++; ai.endT = S.rng.range(0.15, 0.35); ai.stagger = 0; } else ai.next = interval(S) * S.hurry + (g === 'perfect' ? 0.25 : 0);
  if (r.h.safe) S.safeT = 0.4;
}
const GAPS: [number, number][] = [[1.8, 2.8], [1.2, 2], [0.7, 1.4]];
function interval(S: Sim) { const f = S.state.fish, g = GAPS[f.stage - 1]!; return (S.rng.range(g[0], g[1]) / temperOf(S)) * (f.stamina < f.staminaMax * 0.2 ? 0.7 : 1); }
export function enterStage(S: Sim, n: 1 | 2 | 3, silent = false) {
  const s = S.state; if (s.fish.stage >= n && !silent) return; s.fish.stage = n; if (!silent) { S.rs.stageTimes.push(s.t - S.t0); S.emit({ k: 'stage', stage: n }); } S.ai.sig = true; if (silent) return; refill(S); if (!S.run) S.ai.next = Math.min(S.ai.next, 0.6); S.ctxs.fire1('stage', { stage: n });
}
