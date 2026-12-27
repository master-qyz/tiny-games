// 经济口径：先把「等级 × 环数打算」的真实抛竿打一遍存成竿册，再按现行公式算账，改公式不用重打。
// 用法：npx tsx tools/economy.ts rods --out .shots/growth/rods.jsonl [--n 40] [--lv 3,8,15] [--part 0/2]   打竿（慢，分批追加）
//       npx tsx tools/economy.ts rate --in .shots/growth/rods.jsonl                                       单钓与连钓每小时的钱与经验
//       npx tsx tools/economy.ts band [--n 30]                                                             去更远的海、回头刷近海划不划算
//       npx tsx tools/economy.ts curve                                                                    等级曲线、每小时标尺、各样东西值几小时
import { appendFileSync, readFileSync } from 'node:fs';
import { Rng, hash } from '../src/core/rng';
import { SCHOOLS, type RegionId, type SchoolId } from '../src/core/types';
import { REGIONS } from '../src/data/regions';
import { SPECIES_MAP } from '../src/data/species';
import { SHIPS } from '../src/data/ids';
import { HOME } from '../src/data/home';
import { compileLoadout, registry, sampleBuild } from '../src/sim/build';
import { bot, createFight, makeFish, oddsOf } from '../src/sim/fight';
import type { FishInstance } from '../src/sim/fight/api';
import { baseXp, chainMul, EATEN, fishValue, fishXp, hopsOf, lvHours, perHour, powOfLv, tierOfLv, xpNeed } from '../src/sim/progress/economy';
import { biteQuery, createEcology } from '../src/world/ecology';
import { createEnv } from '../src/world/env';

const arg = (k: string, d: string) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] ?? d; };
/** 抛竿、展示、断线后的收拾，与 playtime 同一套假设 */
const CAST = 6, DONE = 7, FAIL = 9;
interface Rod { lv: number; g: number; rg: RegionId; k: number; wait: number; t: number; out: string; L: { f: FishInstance; q: number }[] }
/** 这一级通常待在哪片海 */
const seaAt = (lv: number): RegionId => (Object.values(REGIONS).filter((r) => r.id !== 'skysea' && r.level[0] <= lv).sort((a, b) => b.order - a.order)[0] ?? REGIONS.sunny).id;

/** lv 级的玩家在 rg 海、打算接到 k 环，连抛 N 竿 */
function cast(lv: number, rg: RegionId, k: number, N: number): Rod[] {
  const R = REGIONS[rg], rng = new Rng(hash(`econ${lv}:${k}${rg === seaAt(lv) ? '' : rg}`)), eco = createEcology({ make: makeFish }), env = createEnv(rg, lv * 7 + k), zones = R.zones.filter((z) => !z.secret), baits = [...registry.baits.values()].filter((b) => b.price && b.tier <= Math.max(1, lv / 8 + 1)).sort((a, b) => b.tier - a.tier).slice(0, 6), out: Rod[] = [];
  for (let i = 0; i < N; i++) {
    env.setTime(rng.range(0, 24)); const school = SCHOOLS[(i + lv) % SCHOOLS.length] as SchoolId, lo = compileLoadout(sampleBuild(school, lv)), z = rng.pick(zones), b = rng.pick(baits); let wait = 0, fish: FishInstance | null = null, q = null as ReturnType<typeof biteQuery> | null;
    for (let g = 0; g < 12 && !fish; g++) { q = biteQuery({ region: R, x: z.x, z: z.z, floor: z.depth, depth: Math.min(z.depth * 0.92, rng.pick([4, 12, 30, 60, 110, 180])), bait: b ? { id: b.id, tags: b.tags, size: b.size } : null, env: env.s, stats: lo.stats, flags: {}, rng }); const o = eco.roll(q); wait += CAST + (o?.wait ?? 10); if (o && oddsOf(o.fish.pow, lo.gear) <= 2) fish = o.fish; }
    if (!fish || !q) { out.push({ lv, g: lo.gear, rg, k, wait, t: 0, out: 'none', L: [] }); continue; } const Q = q, sim = createFight({ fish, loadout: lo, env: env.s, region: rg, seed: rng.int(1, 2 ** 30), boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 0, z: -14, depth: Q.depth }, floor: z.depth, predators: (c, r) => eco.predators(c, { ...Q, rng: r }, lo.gear), hints: 'half', fam: {}, known: 6, taught: new Set() } as Parameters<typeof createFight>[0]), play = bot(1, rng.int(1, 1e9), { chain: k - 1, maxOdds: 2 });
    for (let n = 0; n < 60 * 1200 && sim.state.phase !== 'done'; n++) { sim.step(play(sim.state, sim.ctx)); sim.drain(); } if (sim.state.phase !== 'done') sim.end('fled'); const r = sim.result();
    out.push({ lv, g: lo.gear, rg, k, wait, t: r.time, out: r.outcome, L: [...r.links.map((l) => ({ f: l.inst, q: l.quality })), ...(r.lost ? [{ f: r.lost, q: -1 }] : [])] });
  } return out;
}
function rods() {
  const out = arg('out', '.shots/growth/rods.jsonl'), N = +arg('n', '40'), lvs = arg('lv', '2,5,8,12,16,20,25,30,35,40,45,50,55,60').split(',').map(Number), [pi, pn] = arg('part', '0/1').split('/').map(Number) as [number, number]; let j = 0;
  for (const lv of lvs) for (const k of [1, 2, 3, 4, 7]) { if (j++ % pn !== pi) continue; const L = cast(lv, seaAt(lv), k, N); appendFileSync(out, L.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log(lv, k, L.length); }
}
const perH = (a: Rod[]) => { let c = 0, x = 0, t = 0, w = 0; for (const r of a) { const v = worth(r), won = r.out === 'landed' || r.out === 'released'; c += v.coin; x += v.xp; t += r.wait + r.t + (won ? DONE + r.L.length : FAIL); w += +won; } return { coin: (c / t) * 3600, xp: (x / t) * 3600, win: w / a.length }; };
/** 越海与回头：低装备去远海捡大的、满级回头刷小的，每小时比老实待在本海多挣多少。剧情会锁海，越一海是能做到的极限，越两海只当压力测试 */
function band() {
  const N = +arg('n', '30'); console.log('级 → 去处：每小时钱、经验相对本海单钓的倍数（成竿率）');
  for (const [lv, to] of [[5, 'stacks'], [8, 'ember'], [14, 'ember'], [14, 'rustwater'], [22, 'voltage'], [30, 'neon'], [38, 'aurora'], [46, 'hush'], [20, 'sunny'], [38, 'ember'], [60, 'sunny'], [60, 'voltage']] as [number, RegionId][]) {
    const h = perH(cast(lv, seaAt(lv), 1, N)); console.log(`lv${lv} ${REGIONS[seaAt(lv)].name}→${REGIONS[to].name}  ` + [1, 3].map((k) => { const v = perH(cast(lv, to, k, N)); return `${k}环 钱×${(v.coin / h.coin).toFixed(2)} 经×${(v.xp / h.xp).toFixed(2)}（${Math.round(v.win * 100)}%）`; }).join('  '));
  }
}
/** 一竿的钱与经验（不含首见、升阶、链名）。q<0 的是没留住的那条 */
export function worth(r: Rod): { coin: number; xp: number } {
  const L = r.L.filter((l) => l.q >= 0), won = r.out === 'landed' || r.out === 'released', mul = chainMul(hopsOf(L.map((l) => l.f.sp))); let coin = 0, xp = 0;
  L.forEach((l, i) => { const sp = SPECIES_MAP.get(l.f.sp)!, k = i < L.length - 1 ? EATEN : 1; if (won) coin += fishValue(sp, { ...l.f, q: l.q, cm: L.length > 1 ? mul * k : undefined }); xp += fishXp(l.f, l.q, r.lv) * (won ? mul * k : 0.5); });
  if (!won) { const f = r.L.find((l) => l.q < 0)?.f; if (f) xp += baseXp(f.tier, f.pow) * Math.min(1, r.t / 60) * 0.15; } return { coin, xp };
}
function rate() {
  const all = readFileSync(arg('in', '.shots/growth/rods.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Rod), lvs = [...new Set(all.map((r) => r.lv))].sort((a, b) => a - b), ks = [1, 2, 3, 4, 7];
  console.log('每小时（只算抛竿、等口、搏斗、展示）：钱 / 经验；括号内为单钓的倍数、成竿率、平均环数'); const sum: Record<number, number[]> = {};
  for (const lv of lvs) {
    const h = perHour(lv); let base = 0; const row = ks.map((k) => { const a = all.filter((r) => r.lv === lv && r.k === k); if (!a.length) return '-'; let c = 0, x = 0, t = 0, w = 0, n = 0; const each: number[] = []; for (const r of a) { const v = worth(r), won = r.out === 'landed' || r.out === 'released'; c += v.coin; x += v.xp; t += r.wait + r.t + (won ? DONE + r.L.length : FAIL); w += +won; n += r.L.length; each.push(v.coin); } const pc = (c / t) * 3600, px = (x / t) * 3600; if (k === 1) base = pc; (sum[k] ??= []).push(pc / base); return `${k}环 ${Math.round(pc)}/${Math.round(px)}（×${(pc / base).toFixed(2)} ${Math.round((w / a.length) * 100)}% ${(n / a.length).toFixed(1)}）`; });
    console.log(`lv${lv} ${REGIONS[seaAt(lv)].name} 标尺 ${Math.round(h.coin)}/${Math.round(h.xp)}  ${row.join('  ')}`);
  }
  console.log('连钓相对单钓的均值：' + ks.map((k) => `${k}环 ×${(sum[k]!.reduce((a, b) => a + b, 0) / sum[k]!.length).toFixed(2)}`).join('  '));
}
function curve() {
  let h = 0; for (let l = 1; l < 60; l++) { if (l % 4 === 1 || l < 9) { const p = perHour(l); console.log(`lv${l} 累计 ${h.toFixed(2)}h 需 ${xpNeed(l)} 经验；每小时 ${p.n.toFixed(0)} 条 ${Math.round(p.coin)} Clams ${Math.round(p.xp)} 经；面对 ${tierOfLv(l).toFixed(1)} 级 ${powOfLv(l).toFixed(1)} 阶`); } h += lvHours(l); } console.log(`满级 ${h.toFixed(1)}h`);
  const at = (lv: number) => perHour(lv).coin; for (const s of Object.values(SHIPS)) if (s.price) { const lv = [0, 2, 8, 16, 32, 47][Object.keys(SHIPS).indexOf(s.id)]!; console.log(`${s.name} ${s.price} Clams = lv${lv} 的 ${(s.price / at(lv)).toFixed(1)} 小时`); }
  for (let i = 0; i < 5; i++) console.log(`Backbeat 各建筑 ${i + 1} 级合计 ${HOME.reduce((a, x) => a + x.levels[i]!.cost.coin, 0)} Clams = ${HOME.reduce((a, x) => a + x.levels[i]!.cost.coin / at(x.levels[i]!.lv), 0).toFixed(1)} 小时`);
  for (const g of registry.gear.values()) if (g.price && g.price > 200) { const lv = [1, 1, 4, 8, 14, 22, 30, 38, 46, 53, 59][g.tier]!; console.log(`${g.tier}阶 ${g.name} ${g.price} = lv${lv} 的 ${((g.price / at(lv)) * 60).toFixed(0)} 分钟`); }
}
({ rods, rate, curve, band })[process.argv[2] as 'rods' | 'rate' | 'curve' | 'band']?.();
