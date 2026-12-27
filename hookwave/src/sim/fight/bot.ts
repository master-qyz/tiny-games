// 机器人：看得见的和玩家一样多，只是手快手慢、心细心粗有别。平衡工具与演示都用它。
import { clamp, wrapPi } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Tech } from '../../core/types';
import type { ActiveMove, FightCtx, FightInput, FightState, Grade, Note } from './api';

/** react 反应秒；perfect / miss 为每招的概率，其余为化解；early 起手抢在字前的比例；tidy 游弋时认真布局的比例；cast 技能用得勤不勤 */
export interface BotCfg { react: number; perfect: number; miss: number; early: number; tidy: number; cast: number }
export const BOT_LEVELS: BotCfg[] = [
  { react: 0.32, perfect: 0.2, miss: 0.4, early: 0, tidy: 0.25, cast: 0.45 },
  { react: 0.22, perfect: 0.45, miss: 0.17, early: 0.15, tidy: 0.5, cast: 0.75 },
  { react: 0.15, perfect: 0.8, miss: 0.03, early: 0.45, tidy: 0.95, cast: 0.95 },
];
export interface BotOpt { /** 想接到第几环（缺省 0 不留饵） */ chain?: number; /** 换环时最多接受的胜算档，缺省 2 */ maxOdds?: number; skills?: boolean; /** 等口时不顿，放它走 */ skipBite?: boolean; cfg?: Partial<BotCfg>; /** 每招固定按这个评价去打，测试用 */ plan?: Grade | 'none' }
export type BotFn = (s: FightState, ctx: FightCtx) => FightInput;

const N = 32; // 张力记忆，用来装出反应延迟
export function bot(level: 0 | 1 | 2 | number, seed: number, opt: BotOpt = {}): BotFn {
  const cfg: BotCfg = { ...BOT_LEVELS[clamp(Math.round(level), 0, 2)]!, ...opt.cfg }, idle = new Rng((seed >>> 0) ^ 0x1b873593), hist = new Float64Array(N); let hi = 0, seen = 0, nth = 0, rng = new Rng((seed >>> 0) ^ 0x5bd1e995);
  const o: FightInput & { lean: [number, number] } = { lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false };
  let want: [number, number] = [0, 0], cur: ActiveMove | null = null, act = false, plan: Grade | 'none' = 'good', know = 0, off = 0, k = 0, last = -9, alt = '', ph = 0, pick = -1, sat = 0, tidy = true, tidyT = 0, castT = 0, biteAt = -1, seg = -1, landAt = 0, landHits = -1, giveT = 0, song = -1, note = 0, noteT = 0, wrong = 0, baitT = 0;
  let hints: { lo: number; hi: number; every: number; give: number; notes: Note[][]; wind: boolean } | null = null, strikeT = 0; const cue = { k: '', t: 0, on: false, off: 0, hit: false };
  const readHints = (c: FightCtx) => {
    const h = { lo: 0.5, hi: 0.76, every: 0, give: 0, notes: [] as Note[][], wind: false }; let w = 0;
    for (const { def, lv } of c.loadout.passives) { const b = def.bot; if (!b) continue; if (b.tension && lv >= w) { w = lv; h.lo = b.tension[0]; h.hi = b.tension[1]; } if (b.strikeEvery) h.every = h.every ? Math.min(h.every, b.strikeEvery) : b.strikeEvery; if (b.give) h.give = Math.max(h.give, b.give); if (b.notes) for (const n of b.notes) h.notes.push(n); if (b.wind) h.wind = true; }
    h.lo = clamp(h.lo, 0.2, 0.95); h.hi = clamp(h.hi, h.lo + 0.08, 1); return h;
  };
  const felt = (d: number) => { const n = Math.min(seen - 1, Math.round(d * 60), N - 1); return hist[(hi - n + N * 2) % N]!; };
  /** 把张力养在一段区间里 */
  const keep = (lo: number, hiT: number, d = cfg.react) => { const T = felt(d); o.reel = T < (lo + hiT) / 2 || (T < hiT - 0.05 && o.reel); o.give = !o.reel && T > hiT + 0.08; };
  const hit = (s: FightState, gap = 0.4) => { if (s.t - last < gap) return false; last = s.t; o.strike = true; return true; };
  const lean = (x: number, y: number) => { want[0] = x; want[1] = y; };
  const T0 = (s: FightState) => s.line.tension;

  function begin(m: ActiveMove) {
    cur = m; act = false; rng = new Rng(((seed >>> 0) ^ 0x5bd1e995) + ++nth * 0x3779b1); const r = rng.next(); /* 第几招打成什么样只看种子：换套构筑，手还是那双手，才比得出构筑的好坏 */ plan = opt.plan ?? (r < cfg.miss ? 'miss' : r < cfg.miss + cfg.perfect ? 'perfect' : 'good'); const quick = rng.chance(cfg.early); know = quick ? cfg.react : Math.max(cfg.react, Math.min(m.reveal, m.tell * 0.8) + cfg.react * 0.8);
    off = rng.gauss() * 0.11; k = 0; ph = 0; seg = -1; wrong = 0; alt = ''; pick = -1; sat = 0; if (m.alts?.length && opt.plan === undefined && plan !== 'miss' && cfg.early > 0 && rng.chance(0.5)) alt = m.alts[rng.int(0, m.alts.length - 1)]!;
  }
  /** 起手势：看懂来势后先摆好架子 */
  function ready(s: FightState, m: ActiveMove, t: Tech) {
    const n = m.need;
    switch (t) {
      case 'oppose': lean(n ? n[0] : 0, 0); keep(0.4, 0.7); break; case 'give': o.give = true; break; case 'bow': lean(0, -1); if (T0(s) > 0.8) o.give = true; break; case 'hoist': lean(0, 1); o.reel = true; break;
      case 'pluck': keep(0.6, 0.79, 0.03); break; case 'pump': lean(0, 1); break; case 'unwind': turn(m, 1.15); break; case 'track': aim(s, m, plan === 'perfect'); break; case 'chase': o.reel = true; break; case 'breath': o.give = true; break; case 'arc': if (m.path) lean(m.path[0]![0], m.path[0]![1]); keep(0.35, 0.65); break;
      case 'steer': rudder(s, m); break; case 'tune': tune(s, m); break; case 'still': case 'doubt': break; case 'rhythm': break;
    }
  }
  const turn = (m: ActiveMove, rps: number) => { ph -= (m.spin ?? 1) * rps * Math.PI * 2 * dts; lean(Math.cos(ph), Math.sin(ph)); };
  const rudder = (s: FightState, m: ActiveMove) => { const e = wrapPi(s.boat.yaw - (m.heading ?? s.boat.yaw)); lean(clamp(e * 3.2, -1, 1), 0); return Math.abs(e); };
  const tune = (s: FightState, m: ActiveMove) => { const d = m.target! - T0(s) + off * 0.1, w = m.tol! * (o.reel || o.give ? 0.15 : 0.55); o.reel = d > w; o.give = d < -w; };
  const aim = (s: FightState, m: ActiveMove, right: boolean) => { const D = m.decoys; if (!D?.length) return; let i = D.findIndex((x) => x.real === right); if (i < 0) i = D.findIndex((x) => x.real); lean(D[i]!.dir[0], D[i]!.dir[1]); void s; };
  let dts = 1 / 60;

  function answer(s: FightState, m: ActiveMove) {
    const t = m.t, T = m.hitAt ?? m.dur, w = m.window, p = plan, pf = p === 'perfect', n = m.need;
    if (p === 'none') { if (m.tech === 'still' || m.tech === 'doubt') o.reel = true; return; } // 不应对：照旧，该收还在收
    if (alt) { if (alt === 'parry') { keep(0.45, 0.75); if (!k && t >= (pf ? Math.max(0, off * 0.5) : 0.6 * 0.26 * clamp(w || 1, 0.7, 1.2))) { k = 1; hit(s); } return; } if (alt === 'hold') { const h = 0.88; o.reel = T0(s) < h; o.give = T0(s) > 0.97; if (n && m.tech === 'oppose') lean(n[0], 0); return; } if (alt !== m.tech) { pose(s, m, alt as Tech); return; } }
    if (p === 'miss') { // 慌了：手还在按老样子收放，方向和时机都不对
      if (m.tech === 'still' || m.tech === 'doubt') { if (t > 0.1) o.reel = true; return; } if (m.tech === 'chase') { o.give = T0(s) > 0.6; return; } if (m.tech === 'tune' || m.tech === 'track') { const far = (m.target ?? 0.7) > 0.55; keep(far ? 0.25 : 0.62, far ? 0.42 : 0.8); return; } if (m.tech === 'steer') { lean(0.3 * Math.sin(t * 1.3), 0); keep(0.5, 0.8); return; } if (m.tech === 'breath') { o.reel = !m.exhale; if (T0(s) > 0.95) { o.reel = false; } return; }
      if ((m.tech === 'bow' || m.tech === 'give') && !k && t > T * 0.45) { k = 1; hit(s); } lean(0, 0); keep(0.5, 0.8); return;
    }
    switch (m.tech) {
      case 'oppose': { const h = m.def.p?.hold ?? 0.55, to = pf ? 9 : clamp((Math.min(0.78, h + 0.08)) / 0.8, 0, 0.97); if (n && seg !== Math.sign(n[0])) { seg = Math.sign(n[0]); sat = t; } if (n && (t - sat >= (sat > 0 ? cfg.react * (pf ? 0.45 : 0.8) : 0) || t < 0.05)) lean(m.progress < to ? n[0] : 0, 0); keep(0.5, 0.74, 0.08); break; }
      case 'give': { const late = pf ? clamp(off, -0.25, 0.25) * w : 0.6 * w * Math.sign(off || 1); if (t > T - w * 0.55 && n && pf) lean(n[0], 0); if (t < T - 0.02 || !k) o.give = t < T; if (!k && t >= T + late - 0.004) { k = 1; hit(s); } break; }
      case 'bow': { const hop = m.beats?.length ? seg : 0; if (m.beats?.length) { const i = Math.max(0, m.beats.findIndex((b) => !b.hit)); if (i !== hop) { seg = i; k = 0; } } lean(0, -1); if (T0(s) > 0.9) o.give = true; const at = T + (pf ? clamp(off, -0.25, 0.25) * w : 0.6 * w); if (!k && t >= at - 0.004) { k = 1; hit(s); } break; }
      case 'hoist': if (pf || t > m.dur * 0.38) { lean(0, 1); o.reel = true; } else keep(0.5, 0.75); break;
      case 'pluck': { keep(0.72, 0.92, 0); if (s.line.tension < 0.62) break; const b = m.beats ?? []; const i = b.findIndex((x) => !x.hit), at = i < 0 ? 1e9 : b[i]!.at; if (i !== seg) { seg = i; off = rng.gauss() * 0.11; } if (i === 0 ? s.t - last > 0.42 : t >= at + (!pf && i === 1 && !wrong ? w + 0.05 : clamp(off, -0.6, 0.6) * w) - 0.004) { if (hit(s) && i === 1 && !pf) wrong = 1; } break; }
      case 'pump': { const up = 0.24, cyc = pf ? 0.52 : 0.62, q = (t + (pf ? 0 : 0.1)) % cyc; if (q < up) lean(0, 1); else { lean(0, -0.7); o.reel = pf ? true : q > up + 0.12 && q < cyc - 0.06; } break; }
      case 'unwind': if (m.spin !== seg) { seg = m.spin!; sat = t; } if (t - sat < (t > 0.5 ? cfg.react * 0.7 : 0)) break; turn(m, pf ? 1.2 : 1.85); keep(0.4, 0.7); break;
      case 'still': if (m.hitAt !== undefined) { const at = T + (pf ? clamp(off, -0.25, 0.25) : 0.55) * w; if (!k && t >= at - 0.004) { k = 1; hit(s); } } else if ((m.beats?.length ?? 1) > 1 && pf) { let on = false; for (const b of m.beats!) { const d = m.def.p?.dur1 ?? 0.7, q = t - b.at; if (q > -0.12 && q < d + 0.02) on = true; } if (!on) o.reel = true; } break;
      case 'doubt': break;
      case 'rhythm': { const b = m.beats!, i = b.findIndex((x) => !x.hit); if (i < 0) break; if (i !== seg) { seg = i; off = rng.gauss() * 0.13; k = 0; } if (!pf && i >= Math.min(b.length - 1, Math.ceil(b.length * 0.6))) break; if (!k && t >= b[i]!.at + clamp(off, -0.8, 0.8) * w - 0.004) { k = 1; hit(s, 0.3); } break; }
      case 'tune': if (pf || t > 0.5) tune(s, m); if (!pf && m.progress > 0.35 && !wrong) { wrong = 1; sat = t; } if (wrong && t - sat < 0.45) { o.reel = m.target! < 0.55; o.give = !o.reel; } break;
      case 'track': { const D = m.decoys; if (!D?.length) break; if (t < (!pf && D.length === 1 ? 0.75 : cfg.react * 0.6 + 0.1)) break; aim(s, m, pf || D.length < (seg = seg < 0 ? D.length : seg)); keep(0.35, 0.6); break; }
      case 'chase': { const b0 = m.def.p?.feint ? T * 0.3 : 0; if (t < b0) { o.give = true; break; } o.reel = true; if (!m.need) { if (!pf && t > b0 + (T - b0) * 0.6) o.reel = false; break; } if (pf && t >= T - w * 0.25) { o.reel = false; lean(n![0], 0); } break; }
      case 'breath': { const a = m.beats?.[1]?.at ?? 1, lag = pf ? 0.04 : 0.35 * (m.exhale ? (m.beats?.[2]?.at ?? m.dur) - a : a); if (m.exhale !== !!seg) { if (seg === -1) { seg = m.exhale ? 1 : 0; sat = t; } else { seg = m.exhale ? 1 : 0; sat = t; } } const ex = t - sat >= lag || sat === 0 ? m.exhale : !m.exhale; if (ex) o.reel = true; else o.give = true; break; }
      case 'arc': { const i = m.pathAt ?? 0, d = m.path![i]!; if (i !== seg) { seg = i; sat = t; } const wait = pf ? cfg.react * 0.5 : i % 2 ? 0.58 : 0.2; if (t - sat >= wait || i === 0) lean(d[0], d[1]); keep(0.45, 0.72); break; }
      case 'steer': { const e = rudder(s, m); if (!pf) { want[0] *= 0.8; if (Math.sin(t * 2.1 + off * 9) > 0.7) want[0] = 0; } if (e < 0.3) o.reel = T0(s) < 0.82; else if (T0(s) > 0.85) o.give = true; break; }
    }
  }
  /** 替代解的姿势：全段照做 */
  function pose(s: FightState, m: ActiveMove, t: Tech) { const sd = m.need && m.tech !== 'hoist' ? m.need[0] : 0; switch (t) { case 'give': o.give = true; break; case 'still': break; case 'oppose': if (m.need) lean(m.need[0], m.need[1]); else { const f = s.fish, r = Math.cos(s.viewYaw) * f.vx - Math.sin(s.viewYaw) * f.vz; lean(r > 0 ? -1 : 1, 0); } keep(0.45, 0.75); break; case 'bow': lean(0, -1); if (T0(s) > 0.9) o.give = true; break; case 'hoist': lean(0, 1); o.reel = true; break; case 'chase': o.reel = true; break; case 'steer': { const f = s.fish, r = Math.cos(s.viewYaw) * f.vx - Math.sin(s.viewYaw) * f.vz; lean(sd ? -sd : r > 0 ? 1 : -1, 0); keep(0.5, 0.8); break; } default: keep(0.5, 0.8); } }

  function roam(s: FightState, c: FightCtx) {
    const h = hints!, dt = dts; if ((tidyT -= dt) <= 0) { tidyT = idle.range(1, 2); tidy = idle.chance(cfg.tidy); }
    if (s.buffs.some((b) => b.id === 'burrowed')) { keep(0.72, 0.92, 0.05); if (T0(s) >= 0.62) hit(s, 0.5); return; }
    keep(h.lo, h.hi); if (tidy) { const f = s.fish, r = Math.cos(s.viewYaw) * f.vx - Math.sin(s.viewYaw) * f.vz; if (Math.abs(r) > 0.35) sat = r > 0 ? -1 : 1; lean(sat, 0.15); } else lean(0, 0);
    if (h.wind) { const e = c.env.windDir, a = e - s.viewYaw; lean(-Math.sin(a), Math.cos(a)); }
    if (h.give) { giveT = (giveT + dt) % 3; if (giveT < 3 * h.give) { o.reel = false; o.give = true; } else { o.give = false; o.reel = T0(s) < h.hi; } }
    if (h.every && T0(s) > 0.3 && (strikeT += dt) >= h.every) { strikeT = 0; hit(s, 0.82); }
    if (h.notes.length) tuneful(s, h.notes);
  }
  /** 按谱弹琴：把曲子拆成一个个动作 */
  function tuneful(s: FightState, L: Note[][]) {
    if (song < 0) { song = idle.int(0, L.length - 1); note = 0; noteT = 0; } const q = L[song]!; noteT += dts; const n = q[note]!, prev = note ? q[note - 1] : -1, T = T0(s); o.reel = false; o.give = false; lean(0, 0); let need = 0.2;
    if (noteT < (prev === n ? 0.28 : 0.03)) return; // 同一个音要隔开才算两声
    switch (n) { case 0: o.reel = true; if (T > 0.92) { o.reel = false; } break; case 1: o.give = true; break; case 2: { const f = s.fish, r = Math.cos(s.viewYaw) * f.vx - Math.sin(s.viewYaw) * f.vz; lean(r > 0 ? -1 : 1, 0); need = 0.22; break; } case 3: if (hit(s)) need = 0; else return; break; case 4: need = 0.56; break; }
    if (noteT >= need + (prev === n ? 0.28 : 0.03)) { note++; noteT = 0; if (note >= q.length) { song = -1; } }
  }
  function skills(s: FightState, c: FightCtx) {
    if (opt.skills === false || (castT -= dts) > 0) return; castT = 0.15; const A = c.loadout.actives, U = c.loadout.ult; let best = 0.5, bi = 0;
    for (let i = 0; i < 5; i++) { const a = i < 4 ? A[i] : U, cd = i < 4 ? (i < A.length ? s.cds[i] : undefined) : s.cds[s.cds.length - 1]; if (!a || !cd || (cd.charges !== undefined ? cd.charges < 1 : cd.t > 0)) continue; if (!a.def.perFight && s.jin < a.def.cost * c.stats.cost) continue; let v = 0; try { v = a.def.ai(c); } catch { v = 0; } if (v > best) { best = v; bi = i + 1; } }
    if (bi && idle.chance(cfg.cast)) o.skill = bi as FightInput['skill'];
  }

  /** 有名字的鱼：照规矩的提示做。每一回重新反应，也可能看漏 */
  function heed(s: FightState, C: NonNullable<NonNullable<FightState['named']>['coach']>) {
    if (C.k !== cue.k) { cue.k = C.k; cue.t = s.t + cfg.react * idle.range(0.7, 1.3); cue.on = opt.plan ? opt.plan !== 'none' && opt.plan !== 'miss' : !idle.chance(cfg.miss); cue.off = idle.chance(cfg.perfect) ? idle.gauss() * 0.12 : idle.range(-0.75, 0.75); cue.hit = false; }
    if (!cue.on || s.t < cue.t) return; if (C.lean) lean(C.lean[0], C.lean[1]); if (C.keep) keep(C.keep[0], C.keep[1]); if (C.hand) { o.reel = C.hand === 'reel'; o.give = C.hand === 'give'; } if (C.hand || C.quiet) o.strike = false; /* 点名要手上做什么的时候，流派平常那几下不敲 */
    if (C.at !== undefined) { o.strike = false; if (!cue.hit && s.t >= C.at + cue.off * (C.win ?? 0.2) - 0.004) { cue.hit = true; hit(s, 0.3); } }
  }

  return (s, c) => {
    dts = s.timeScale / 60; hints ??= readHints(c); hi = (hi + 1) % N; hist[hi] = s.line.tension; seen++; o.strike = false; o.skill = 0; o.bait = false; o.cut = false; const m = s.move; want[0] = 0; want[1] = 0; const reel = o.reel; o.give = false; o.reel = false;
    switch (s.phase) {
      case 'bite': { const b = s.bite; if (b?.state === 'take' && !opt.skipBite) { if (biteAt < 0) biteAt = b.t + cfg.react * rng.range(0.85, 1.35); if (b.t >= biteAt) { biteAt = 1e9; hit(s, 0); } } break; }
      case 'landing': { const L = s.landing!; if (L.hits !== landHits || L.t < 0) { landHits = L.hits; landAt = L.dur + (opt.plan === 'perfect' || rng.chance(cfg.perfect) ? 0.15 : 0.6) * (L.window ?? 0.3) * (rng.chance(0.5) ? 1 : -1); if (rng.chance(cfg.miss * 0.5) && opt.plan === undefined) landAt = L.dur * 0.55; } if (L.t >= landAt - 0.004 && L.hits < L.need) { landAt = 1e9; hit(s); } break; }
      case 'broken': o.reel = true; if (s.chain.ready && (opt.chain ?? 0) > s.chain.links.length) o.bait = true; else skills(s, c); if (hints.every && !s.broken?.spent && s.line.tension > 0.2) hit(s, 0.82); baitT = 0; pick = -1; break;
      case 'baiting': {
        baitT += dts; const P = s.chain.predators, max = opt.maxOdds ?? 2; let i = -1, best = -9; for (let j = 0; j < P.length; j++) { const p = P[j]!; if (p.pest || p.odds > max) continue; const v = p.odds + p.interest; if (v > best) { best = v; i = j; } }
        const g = P.findIndex((p) => p.gape > 0); if (g >= 0) { const p = P[g]!; if (g !== pick) { pick = g; k = 0; off = rng.chance(cfg.miss) ? 0.1 : rng.range(0.5, 0.85); } if (!k && p.gape >= Math.max(off, 0.05) && (p.pest || p.odds <= max || off < 0.2)) { k = 1; hit(s); } if (p.gape < 0.05) k = 0; }
        else pick = -1; if (i >= 0) { const p = P[i]!, dx = p.x - s.fish.x, dz = p.z - s.fish.z, d = Math.max(0.1, Math.hypot(dx, dz)); lean((Math.cos(s.viewYaw) * dx - Math.sin(s.viewYaw) * dz) / d, -(Math.sin(s.viewYaw) * dx + Math.cos(s.viewYaw) * dz) / d); } else if (baitT > 7 && g < 0) o.reel = true; break;
      }
      case 'fight': {
        if (m && m.phase !== 'end') { if (m !== cur) begin(m); if (m.phase === 'act' && !act) { act = true; k = 0; seg = -1; sat = 0; if (m.tech !== 'unwind') ph = 0; } o.reel = reel;
          if (m.phase === 'tell') { if (plan === 'none') { o.reel = false; } else if (m.t < know || plan === 'miss') { if (m.t < know) { keep(hints.lo, hints.hi); } else keep(0.5, 0.8); } else { o.reel = m.tech === 'oppose' || m.tech === 'arc' ? reel : false; if (alt && alt !== 'parry' && alt !== 'hold') pose(s, m, alt as Tech); else if (alt) keep(0.6, 0.85); else ready(s, m, m.tech); if (plan === 'good' && (m.tech === 'still' || m.tech === 'doubt') && m.t < m.reveal + 0.34) { lean(0, 0); o.reel = true; } } }
          else { if (m.tech !== 'oppose' && m.tech !== 'arc' && m.tech !== 'tune' && m.tech !== 'pluck' && plan !== 'miss') o.reel = false; answer(s, m); }
          if (plan !== 'none') skills(s, c);
        } else { cur = null; if (m && m.phase === 'end' && opt.plan === 'none') break; o.reel = reel; roam(s, c); skills(s, c); }
      }
    }
    if (s.named?.coach && (s.phase === 'fight' || s.phase === 'broken')) heed(s, s.named.coach);
    o.lean[0] = want[0]; o.lean[1] = want[1]; if ((s.giant?.d.release ?? 0) > 0) { o.reel = o.strike = false; o.give = true; o.lean[0] = o.lean[1] = 0; } /* 天物收尾要松手 */ if (o.give) o.reel = false; return o;
  };
}
