// 平衡工具：八派 × 十四种搏法 × 鱼级，机器人真打。
//   npx tsx tools/balance.ts heat  [--tiers=3,6,8] [--seeds=8] [--bot=1] [--brief]   热力表（中位时长 ÷ TTK，括号里是胜率）
//   npx tsx tools/balance.ts gate  [--seeds=16]                            三档机器人 × 十级，对照验收线
//   npx tsx tools/balance.ts src   [--tiers=6] [--schools=rig]        伤害来源占比、各技能施放次数
//   npx tsx tools/balance.ts cull  [--tiers=6]                             剔除测试：摘掉一件，时长变化多少
//   npx tsx tools/balance.ts solo  [--tiers=6] [--schools=…] [--ids=…]     每个节点单独装，量它自己值多少（每 10 点 Hype 值多少伤）
//   各命令加 --from=8 换用第 9 号起的种子：调完数值拿没用过的种子验收，免得只对着老种子调
//   npx tsx tools/balance.ts wild [--n=40] [--schools=…]                  从零乱点，找远超标准线的方案
//   npx tsx tools/balance.ts souls [--tiers=6] [--ids=…]                   每枚三阶 Sample 值多少
//   npx tsx tools/balance.ts mash  [--tiers=6,8]                          28 种 Mashup 对半开的方案跟八派单修比：谁独大、谁废了
//   npx tsx tools/balance.ts casts                                         每个主动技与 Drop 一场放得出几次
//   npx tsx tools/balance.ts bonds                                         Mashup 逐个装上，看值多少
//   npx tsx tools/balance.ts hill  [--rounds=30] [--schools=…]             爬山找破格方案
// 通用：--schools=a,b --styles=runner,diver --jobs=4 --json
import { writeFileSync } from 'node:fs';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Rng } from '../src/core/rng';
import { SCHOOLS } from '../src/core/types';
import type { FightStyle, SchoolId, Species, SpeciesId } from '../src/core/types';
import { SPECIES } from '../src/data/species';
import { BONDS } from '../src/data/bonds';
import { GEAR } from '../src/data/gear';
import { pointsAt } from '../src/data/ids';
import { BASE_STATS, BUILD_EXPECT, TTK, foldStats, type FightResult, type Loadout } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainEnv, plainLoadout } from '../src/sim/fight';
import { SOULS } from '../src/data/souls';
import { NODES, PLANS, registry, compileLoadout, learnReason, levelFor, lordsAt, sampleBuild, validatePreset, type Preset } from '../src/sim/build';

const STYLES: FightStyle[] = ['runner', 'diver', 'jumper', 'spinner', 'clinger', 'brawler', 'trickster', 'singer', 'tower', 'schooler', 'shocker', 'ghost', 'lurker', 'drifter'];
/** 打法直接写 id，流派写游戏里的名字 */
const nameOf = (k: string): string => (k === 'plain' ? '白板' : registry.schools.get(k as SchoolId)?.name ?? k);
type Who = SchoolId | 'plain';
/** drop：摘掉的内容 id；preset：直接指定方案（爬山用） */
interface Job { who: Who; style: FightStyle; tier: number; seed: number; bot: number; drop?: string; preset?: Preset; bond?: string; level?: number; /** 只装这一枚 Sample（配流派方案，三阶） */ soul?: string; /** 裸派：只有 preset 里那一件，另补成型构筑的增伤 */ bare?: boolean; /** 弦将断就续上并记一次「救」：量伤害时不让输赢搅局 */ keep?: boolean }
interface Out { /** keep 时续了几次弦 */ saves: number; win: boolean; r: number; why: string; perf: number; hp: number; brk: number; src?: Record<string, number>; casts?: Record<string, number>; procs?: Record<string, number> }

// ───── 单场 ─────
const pools = new Map<string, Species[]>();
function speciesFor(style: FightStyle, tier: number): Species[] { const k = style + tier; let p = pools.get(k); if (!p) { const a = SPECIES.filter((s) => s.style === style && s.tier < 9 && !s.chainOnly).sort((x, y) => Math.abs(x.tier - tier) - Math.abs(y.tier - tier)); pools.set(k, (p = a.slice(0, 3))); } return p; }
const cache = new Map<string, Loadout>();
function loadoutOf(j: Job): Loadout {
  const key = JSON.stringify([j.who, j.tier, j.drop, j.preset, j.bond, j.level, j.soul, j.bare]); let L = cache.get(key); if (L) return L;
  if (j.who === 'plain') L = plainLoadout(j.tier);
  else { const b = sampleBuild(j.who, j.level ?? levelFor(j.tier), j.soul !== undefined ? { souls: j.soul ? [j.soul as SpeciesId] : [] } : j.bare ? { souls: false, companions: j.who === 'crew' } : {}); if (j.soul) b.soulRank = () => 3; if (j.preset) b.preset = { ...j.preset, souls: b.preset.souls, companions: b.preset.companions }; if (j.bond) b.preset.bond = j.bond;
    if (j.drop) { const d = j.drop, p = b.preset; if (d.startsWith('soul:')) p.souls = p.souls.map((x) => (x === d.slice(5) ? null : x)); else if (d === 'bond') p.bond = null; else if (d === 'ult') p.ult = null; else if (d === 'heart') p.hearts = p.hearts.map(() => null); }
    L = compileLoadout(b);
    // 摘节点时不动 Style Point：资源与行规则不受牵连，量出来的才是它自己
    if (j.drop && !['bond', 'ult', 'heart'].includes(j.drop) && !j.drop.startsWith('soul:')) { const p = L.passives.filter((x) => x.def.id !== j.drop), keep = L.mods.map((m, i) => ({ m, s: L!.srcs![i]! })).filter((x) => x.s.id !== j.drop); L = { ...L, passives: p, mods: keep.map((x) => x.m), srcs: keep.map((x) => x.s), actives: L.actives.filter((x) => x.def.id !== j.drop) }; } }
  if (j.bare && j.who !== 'plain') { const power = { power: { mul: BUILD_EXPECT[j.tier]! } }, mods = [...L.mods.filter((_, i) => L!.srcs![i]!.kind !== 'gear' && L!.srcs![i]!.kind !== 'trait'), power]; L = { ...L, passives: L.passives.filter((p) => !p.def.id.startsWith('tr.')), mods, stats: foldStats(BASE_STATS, mods.map((m) => ({ m }))) }; }
  L = { ...L, gear: j.tier }; cache.set(key, L); if (cache.size > 400) cache.delete(cache.keys().next().value!); return L;
}
/** 小鱼的 Stamina、Guard 系数只有 0.6，拔高到六八级来测会显得格外好打；离本级两级以上的收回到 1 附近，量的才是搏法 */
const even = (s: Species, tier: number, k: 'stam' | 'posture') => { const x = s.stat[k] ?? 1; return Math.abs(s.tier - tier) < 2 ? 1 : (1 + (x - 1) * 0.2) / x; };
export function trial(j: Job): Out {
  const pool = speciesFor(j.style, j.tier), sp = pool[j.seed % pool.length]!, region = sp.regions[0]!, f = makeFish(sp, new Rng(1000 + j.seed * 31), { region, big: false, gold: false, mood: null }); f.tier = j.tier as typeof f.tier; f.pow = j.tier;
  const env = { ...plainEnv(region), windDir: (j.seed * 1.7) % 6.28, wind: 6 }, sim = createFight({ fish: f, loadout: loadoutOf(j), env, region, seed: 7 + j.seed, boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 2, z: -16, depth: 5 }, floor: Math.max(16, Math.min(60, sp.depth[1] + 6)), skipBite: true });
  const fk = sim.state.fish, ks = even(sp, j.tier, 'stam'), kp = even(sp, j.tier, 'posture'); fk.staminaMax *= ks; fk.stamina *= ks; fk.postureMax *= kp; fk.posture *= kp;
  const b = bot(j.bot, j.seed * 13 + 1), cap = TTK[j.tier]! * 4, l = sim.state.line; let n = 0, saves = 0; while (sim.state.phase !== 'done' && sim.state.t < cap) { sim.step(b(sim.state, sim.ctx)); if (++n % 300 === 0) sim.drain(); if (j.keep) { if (l.hp < l.hpMax * 0.2) { l.hp = l.hpMax * 0.7; saves++; } if (l.hook > 80) l.hook = 40; } }
  const q: FightResult = sim.result(); return { saves, win: q.outcome === 'landed', r: q.time / TTK[j.tier]!, why: sim.state.phase === 'done' ? q.outcome : 'timeout', perf: q.perfects / Math.max(1, q.perfects + q.goods + q.misses), hp: q.minLineHp, brk: q.breaks, src: q.damageBySrc, casts: q.casts, procs: q.procs };
}
export const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
/** 输的场次按打满上限的两倍计入，免得只有好运气的场次被统计 */
const score = (o: Out[]) => median(o.map((x) => (x.win ? x.r : Math.max(2, x.r))));
const winRate = (o: Out[]) => o.filter((x) => x.win).length / Math.max(1, o.length);

// ───── 并行 ─────
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k!, v ?? '1']; })) as Record<string, string>;
const JOBS = Math.max(1, +(args.jobs ?? 4));
async function runAll(jobs: Job[]): Promise<Out[]> {
  if (JOBS === 1 || jobs.length < 24) return jobs.map(trial);
  const out = new Array<Out>(jobs.length), order = jobs.map((_, i) => i).sort((a, b) => jobs[b]!.tier - jobs[a]!.tier); let at = 0;
  await Promise.all(Array.from({ length: JOBS }, () => new Promise<void>((done, fail) => {
    const w = fork(fileURLToPath(import.meta.url), ['--worker'], { execArgv: process.execArgv }), next = () => { if (at >= order.length) { w.disconnect(); done(); return; } const ids = order.slice(at, at + 6); at += 6; w.send(ids.map((i) => [i, jobs[i]])); };
    w.on('message', (m: 'up' | [number, Out][]) => { if (m !== 'up') for (const [i, o] of m) out[i] = o; next(); }); w.on('error', fail); w.on('exit', (c) => { if (c) fail(new Error('工作进程退出 ' + c)); });
  })));
  return out;
}
const list = <T extends string>(k: string, all: readonly T[]): T[] => (args[k] ? (args[k]!.split(',') as T[]) : [...all]);
const tiers = (d: number[]) => (args.tiers ? args.tiers.split(',').map(Number) : d), seeds = (d: number) => Array.from({ length: +(args.seeds ?? d) }, (_, i) => +(args.from ?? 0) + i + 1);
const pad = (s: string, n: number) => { let w = 0; for (const c of s) w += c.charCodeAt(0) > 255 ? 2 : 1; return ' '.repeat(Math.max(0, n - w)) + s; };
const group = <K>(jobs: Job[], out: Out[], key: (j: Job) => K) => { const m = new Map<K, Out[]>(); jobs.forEach((j, i) => { const k = key(j), a = m.get(k); if (a) a.push(out[i]!); else m.set(k, [out[i]!]); }); return m; };
const cell = (o: Out[] | undefined) => { if (!o) return '-'; const s = median(o.filter((x) => x.win).map((x) => x.r)), w = winRate(o); return (Number.isNaN(s) ? ' -- ' : s.toFixed(2)) + (w < 1 ? `(${Math.round(w * 100)})` : ''); };

// ───── 命令 ─────
async function heat() {
  const S = list<Who>('schools', ['plain', ...SCHOOLS]), Y = list('styles', STYLES), T = tiers([3, 6, 8]), B = +(args.bot ?? 1), jobs: Job[] = [];
  for (const tier of T) for (const who of S) for (const style of Y) for (const seed of seeds(8)) jobs.push({ who, style, tier, seed, bot: B });
  const out = await runAll(jobs), m = group(jobs, out, (j) => `${j.tier}|${j.who}|${j.style}`), all = group(jobs, out, (j) => `${j.tier}|${j.who}`);
  if (!args.brief) for (const t of T) { console.log(`\n${t} 级 · 机器人 ${B} · 中位时长 ÷ TTK（胜率% 只在不满时标出）`); console.log(pad('', 6) + Y.map((y) => pad(nameOf(y), 10)).join('') + pad('合计', 11) + pad('比白板', 8)); const base = median((all.get(`${t}|plain`) ?? []).filter((x) => x.win).map((x) => x.r));
    for (const s of S) { const a = all.get(`${t}|${s}`)!; console.log(pad(nameOf(s), 6) + Y.map((y) => pad(cell(m.get(`${t}|${s}|${y}`)), 10)).join('') + pad(cell(a), 11) + pad((median(a.filter((x) => x.win).map((x) => x.r)) / base).toFixed(2), 8)); } }
  const by = group(jobs, out, (j) => `${j.who}|${j.style}`), who = group(jobs, out, (j) => j.who); console.log('\n总表（各级并在一起）。最顺最逆按「输算两倍时长」的几何均值排；验收：胜 75~92，时长 0.8~1.25，顺逆 ≥1.5 倍，最逆胜率 ≥55');
  for (const s of S) { const q = Y.map((y) => ({ y, o: by.get(`${s}|${y}`)! })).map((x) => ({ ...x, v: mean(x.o) })).sort((a, b) => a.v - b.v), lo = q[0]!, hi = q[q.length - 1]!; console.log(pad(nameOf(s), 6) + ' 分级 ' + T.map((t) => pad(cell(all.get(`${t}|${s}`)), 9)).join('') + `  总 ${cell(who.get(s))}`.padEnd(16) + `顺 ${q.slice(0, 3).map((x) => nameOf(x.y) + x.v.toFixed(2)).join(' ')}  逆 ${q.slice(-3).reverse().map((x) => nameOf(x.y) + x.v.toFixed(2)).join(' ')}  相差 ${(hi.v / lo.v).toFixed(2)}  最低胜率 ${Math.round(Math.min(...q.map((x) => winRate(x.o))) * 100)}`); }
  if (args.json) console.log(JSON.stringify([...m].map(([k, o]) => [k, score(o), winRate(o)])));
}
async function gate() {
  const S = list<Who>('schools', ['plain', ...SCHOOLS]), T = tiers([1, 2, 3, 4, 5, 6, 7, 8]), jobs: Job[] = []; for (const tier of T) for (const who of S) for (const b of [0, 1, 2]) for (const seed of seeds(14)) jobs.push({ who, tier, bot: b, seed, style: STYLES[seed % STYLES.length]! });
  const out = await runAll(jobs), m = group(jobs, out, (j) => `${j.tier}|${j.who}|${j.bot}`); console.log('每格：新手 / 中等 / 高手。验收：新手 ≤1.5，中等 0.85~1.2，高手 ≤0.8'); console.log(pad('', 6) + T.map((t) => pad(t + ' 级', 30)).join(''));
  for (const s of S) console.log(pad(nameOf(s), 6) + T.map((t) => pad([0, 1, 2].map((b) => cell(m.get(`${t}|${s}|${b}`))).join(' / '), 30)).join(''));
}
async function src() {
  const S = list<Who>('schools', SCHOOLS), T = tiers([6]), jobs: Job[] = []; for (const tier of T) for (const who of S) for (const style of list('styles', STYLES)) for (const seed of seeds(3)) jobs.push({ who, style, tier, seed, bot: +(args.bot ?? 1) }); const out = await runAll(jobs);
  for (const t of T) for (const s of S) { const o = out.filter((_, i) => jobs[i]!.who === s && jobs[i]!.tier === t), sum = (k: 'src' | 'casts' | 'procs') => { const a: Record<string, number> = {}; for (const x of o) for (const [id, v] of Object.entries(x[k] ?? {})) a[id] = (a[id] ?? 0) + v; return a; }, d = sum('src'), tot = Object.values(d).reduce((a, b) => a + b, 0);
    console.log(`\n${nameOf(s)} ${t} 级 ${cell(o)}  BREAK ${(o.reduce((n, x) => n + x.brk, 0) / o.length).toFixed(1)} 次 最低 Line ${median(o.map((x) => x.hp)).toFixed(0)}  伤害：` + Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${((v / tot) * 100).toFixed(1)}%`).join('  ')); console.log('  每场施放：' + Object.entries(sum('casts')).map(([k, v]) => `${k} ${(v / o.length).toFixed(1)}`).join('  ')); }
}
/** 每一件在两套以上方案里各测一次：太低是废物，太高是必选 */
async function cull() {
  const S = list<SchoolId>('schools', SCHOOLS), T = tiers([6]), Y = list('styles', STYLES), jobs: Job[] = [], names = new Map<string, string>();
  for (const tier of T) for (const who of S) { const L = loadoutOf({ who, tier, style: 'runner', seed: 1, bot: 1 }), ids = ['', ...L.passives.map((p) => { names.set(p.def.id, p.def.name); return p.def.id; }), ...L.actives.map((a) => { names.set(a.def.id, a.def.name); return a.def.id; }), ...(L.ult ? ['ult'] : [])]; for (const drop of ids) for (const style of Y) for (const seed of seeds(3)) jobs.push({ who, tier, style, seed, bot: 1, ...(drop ? { drop } : {}) }); }
  const out = await runAll(jobs), m = group(jobs, out, (j) => `${j.tier}|${j.who}|${j.drop ?? ''}`);
  for (const t of T) for (const s of S) { const base = m.get(`${t}|${s}|`)!, b0 = mean(base); console.log(`\n${nameOf(s)} ${t} 级 全套 ${cell(base)}；摘掉后耗时变化（正数=它有用）`); const rows = [...m].filter(([k]) => k.startsWith(`${t}|${s}|`) && !k.endsWith('|')).map(([k, o]) => [k.split('|')[2]!, mean(o) / b0 - 1, winRate(o) - winRate(base)] as const).sort((a, b) => b[1] - a[1]); console.log(rows.map(([id, d, w]) => `${names.get(id) ?? id}(${id}) ${d >= 0 ? '+' : ''}${(d * 100).toFixed(1)}%${Math.abs(w) > 0.02 ? ` 胜${w > 0 ? '+' : ''}${(w * 100).toFixed(0)}` : ''}`).join('  ')); }
}
/** 输算两倍时长，再取几何平均，比中位数稳 */
const mean = (o: Out[]) => Math.exp(o.reduce((n, x) => n + Math.log(x.win ? x.r : Math.max(2, x.r)), 0) / o.length);
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
async function bonds() {
  const jobs: Job[] = []; for (const b of BONDS) { const [x, y] = b.school as SchoolId[]; const preset = duo(x!, y!, 40); for (const bond of [b.id, '']) for (const style of STYLES) for (const seed of seeds(3)) jobs.push({ who: x!, tier: 7, style, seed, bot: 1, preset: { ...preset, bond: bond || null } }); }
  const out = await runAll(jobs); for (const b of BONDS) { const f = (id: string | null) => out.filter((_, i) => jobs[i]!.preset!.bond === id && jobs[i]!.who === (b.school as SchoolId[])[0] && JSON.stringify(jobs[i]!.preset!.nodes) === JSON.stringify(duo((b.school as SchoolId[])[0]!, (b.school as SchoolId[])[1]!, 40).nodes)); const on = f(b.id), off = f(null); console.log(`${b.name}(${b.id}) 装上快 ${((mean(off) / mean(on) - 1) * 100).toFixed(1)}%  ${cell(on)}`); }
}
/** 两派对半开、装上各自的 Mashup，跟八派标准方案放在一张表里比：有没有一家独大、有没有废掉的 */
async function mash() {
  const T = tiers([6, 8]), only = args.schools?.split(',') as SchoolId[] | undefined, pairs = BONDS.filter((b) => !only || only.some((s) => (b.school as SchoolId[]).includes(s))), jobs: Job[] = [];
  for (const tier of T) { const level = Math.max(levelFor(tier), 34); for (const b of pairs) { const [x, y] = b.school as SchoolId[]; for (const [p, q] of [[x!, y!], [y!, x!]] as const) { const preset = { ...duo(p, q, level), bond: b.id }; for (const style of STYLES) for (const seed of seeds(3)) jobs.push({ who: p, tier, style, seed, bot: 1, preset, level, bond: b.id }); } } for (const who of SCHOOLS) for (const style of STYLES) for (const seed of seeds(6)) jobs.push({ who, tier, style, seed, bot: 1, level }); }
  const out = await runAll(jobs), std = out.filter((_, i) => !jobs[i]!.bond), b0 = mean(std), by = group(jobs, out, (j) => j.bond ?? j.who), casts = group(jobs, out, (j) => (j.bond ? 'x' : 'std')).get('x')!;
  console.log(`八派标准方案合在一起：${cell(std)}，折算 ${b0.toFixed(2)}。下面「快」是跟它比，正数 = 更快；输算两倍时长`); const row = (n: string, o: Out[]) => ({ n, g: b0 / mean(o) - 1, o }); const rows = pairs.map((b) => row(`${b.name}（${(b.school as SchoolId[]).map(nameOf).join(' × ')}）`, by.get(b.id)!)).sort((x, y) => y.g - x.g);
  for (const r of rows) console.log(`${pad(r.n, 40)}  快 ${pad((r.g * 100).toFixed(0), 4)}%  ${cell(r.o)}  断线 ${pad(((r.o.filter((x) => x.why === 'snapped').length / r.o.length) * 100).toFixed(0), 2)}%`); console.log('单修：' + SCHOOLS.map((s) => { const r = row(nameOf(s), by.get(s)!); return `${r.n} ${r.g >= 0 ? '+' : ''}${(r.g * 100).toFixed(0)}% ${cell(r.o)}`; }).join('　'));
  const c: Record<string, number> = {}; for (const x of casts) for (const [k, v] of Object.entries(x.casts ?? {})) c[k] = (c[k] ?? 0) + v; console.log('混搭里带了却没放过的技能：' + ([...new Set(jobs.flatMap((j) => (j.bond ? [...j.preset!.actives, j.preset!.ult] : [])))].filter((k) => k && !c[k]).join('、') || '没有'));
}
/** 40 个主动、8 个 Drop，各自换进本派标准方案的第一格：真打时一场放几次。放不出来的，要么估价函数写死了，要么条件凑不齐 */
async function casts() {
  const tier = tiers([6])[0]!, rows: { id: string; lv: number; who: SchoolId }[] = [], jobs: Job[] = []; for (const [id, d] of NODES) { if (d.kind !== 'active' && d.kind !== 'ult') continue; for (const lv of d.kind === 'ult' ? [1, 2] : [1, 3, 4]) { rows.push({ id, lv, who: d.school }); const p = sampleBuild(d.school, 60).preset, preset: Preset = { ...p, nodes: { ...p.nodes, [id]: lv }, ...(d.kind === 'ult' ? { ult: id } : { actives: [id, ...p.actives.filter((x) => x && x !== id)].slice(0, 4) }) }; for (const style of STYLES) for (const seed of seeds(1)) jobs.push({ who: d.school, tier, style, seed, bot: 1, preset, level: 60 }); } }
  const out = await runAll(jobs), k = out.length / rows.length; rows.forEach((r, i) => { const o = out.slice(i * k, (i + 1) * k), n = o.reduce((a, x) => a + (x.casts?.[r.id] ?? 0), 0) / k, zero = o.filter((x) => !x.casts?.[r.id]).length; console.log(`${n < 0.5 ? '✗ ' : '  '}${nameOf(r.who).padEnd(7)}${(NODES.get(r.id)!.kind === 'ult' ? 'Drop ' : '') + (registry.actives.get(r.id)?.name ?? r.id)} ${r.id}${r.lv}  每场 ${n.toFixed(1)} 次，${zero}/${k} 场没放过　${cell(o)}`); });
}
/** 每件单独装在补足增伤的裸派上，量它自己值多少：快几成、每 10 点 Hype 值多少伤、多回多少 Line */
async function solo() {
  const S = list<SchoolId>('schools', SCHOOLS), tier = tiers([6])[0]!, jobs: Job[] = [], rows: { id: string; lv: number; who: SchoolId }[] = [], Y = list('styles', STYLES);
  for (const who of S) { const base = sampleBuild(who, 60).preset; for (const [id, d] of NODES) { if (d.school !== who || (args.ids && !args.ids.split(',').includes(id))) continue; for (const lv of d.kind === 'active' ? [1, 2, 3, 4] : d.max > 1 ? [1, 2] : [1]) {
    const preset: Preset = { ...base, nodes: { [id]: lv }, actives: [d.kind === 'active' ? id : null, null, null, null], hearts: [d.kind === 'heart' ? id : null, null], ult: d.kind === 'ult' ? id : null, bond: null }; rows.push({ id, lv, who }); for (const style of Y) for (const seed of seeds(2)) for (const drop of [undefined, d.kind === 'ult' ? 'ult' : id]) jobs.push({ who, tier, style, seed, bot: 1, preset, bare: true, keep: true, level: 60, ...(drop ? { drop } : {}) }); } } }
  const out = await runAll(jobs), k = out.length / rows.length; let was = '';
  rows.forEach((r, i) => { const o = out.slice(i * k, (i + 1) * k), on = o.filter((_, j) => j % 2 === 0), off = o.filter((_, j) => j % 2), d = NODES.get(r.id)!, gain = mean(off) / mean(on) - 1, casts = on.reduce((n, x) => n + (Object.values(x.casts ?? {})[0] ?? 0), 0) / on.length, def = registry.actives.get(r.id) ?? registry.passives.get(r.id)!, cost = (def as { cost?: number }).cost ?? 0, t = mean(on) * TTK[tier]!, dv = d.kind === 'active' || d.kind === 'ult' ? `  ${casts.toFixed(1)} 次${cost ? `，每 10 Hype 值伤 ${((gain * t) / Math.max(1, casts * cost / JIN_UNIT)).toFixed(2)}` : `，每次值伤 ${((gain * t) / Math.max(1, casts)).toFixed(2)}`}` : '';
    if (was !== r.who) { was = r.who; console.log('\n' + nameOf(r.who)); } console.log(`  ${pad(def.name, 10)} ${r.id}${r.lv}`.padEnd(30) + `快 ${(gain * 100).toFixed(1)}%  韧 ${hpOf(on) - hpOf(off) >= 0 ? '+' : ''}${(hpOf(on) - hpOf(off)).toFixed(0)}${dv}`); });
}
const JIN_UNIT = 10, /** Line 的账：最低点减去续弦的次数，越高越耐打 */ hpOf = (o: Out[]) => o.reduce((n, x) => n + x.hp - x.saves * 50, 0) / o.length;
/** 每枚三阶 Sample 装进它该去的流派方案（通用的看三派），量快几成。目标 6~14 */
async function souls() {
  const tier = tiers([6])[0]!, ids = Object.keys(SOULS).filter((id) => !args.ids || args.ids.split(',').includes(id)), Y: FightStyle[] = list('styles', STYLES), jobs: Job[] = [], home = (id: string): SchoolId[] => { const f = SOULS[id as SpeciesId]?.sig?.for; return f && f !== 'any' ? [f] : ['frost', 'drift', 'heavy']; };
  const N = +(args.seeds ?? 3); for (const id of ids) { const h = home(id); for (const style of Y) for (let q = 1; q <= N; q++) { const who = h[(q + Y.indexOf(style)) % h.length]!; jobs.push({ who, tier, style, seed: q, bot: 1, soul: id, keep: true }); } }
  const bases = new Map<string, number>(); for (const j of [...jobs]) { const k = `${j.who}|${j.style}|${j.seed}`; if (!bases.has(k)) { bases.set(k, jobs.length); jobs.push({ ...j, soul: '' }); } }
  const out = await runAll(jobs), k = Y.length * N, res = ids.map((id, i) => { const js = jobs.slice(i * k, (i + 1) * k), on = out.slice(i * k, (i + 1) * k), off = js.map((j) => out[bases.get(`${j.who}|${j.style}|${j.seed}`)!]!), pr = on.reduce((n, x) => n + (x.procs?.['soul:' + id] ?? 0), 0) / k, own = avg(on.map((x) => { const all = Object.values(x.src ?? {}).reduce((p, q) => p + q, 0) || 1; return (x.src?.['soul:' + id] ?? 0) / all; })), g = mean(off) / mean(on) - 1, hp = hpOf(on) - hpOf(off); return { id, own, g, hp, e: Math.max(own, 0.8 * g) + 0.0036 * Math.max(0, hp), pr, sig: SOULS[id as SpeciesId]!.sig! }; }).sort((a, b) => a.e - b.e);
  for (const r of res) console.log(`${pad(SOULS[r.id as SpeciesId]!.name, 10)} ${r.id.padEnd(12)} 值 ${(r.e * 100).toFixed(1).padStart(5)}%  占输出 ${(r.own * 100).toFixed(1).padStart(4)}%  快 ${(r.g * 100).toFixed(1).padStart(5)}%  韧 ${r.hp >= 0 ? '+' : ''}${r.hp.toFixed(0)}  触发 ${r.pr.toFixed(1)}  ${r.sig.on}/${r.sig.verb}/${r.sig.for}`); console.log(`中位 ${(median(res.map((r) => r.e)) * 100).toFixed(1)}%  <6%：${res.filter((r) => r.e < 0.06).length}  6~14%：${res.filter((r) => r.e >= 0.06 && r.e <= 0.14).length}  >14%：${res.filter((r) => r.e > 0.14).length}`);
}
/** 两派对半开的方案 */
function duo(a: SchoolId, b: SchoolId, level: number): Preset {
  const p = sampleBuild(a, level).preset, total = pointsAt(level, lordsAt(level)); p.nodes = {}; const steps = (s: SchoolId) => PLANS[s].steps; let i = 0; const A = [...steps(a)], B = [...steps(b)]; const cost = (n: Record<string, number>) => Object.values(n).reduce((x, y) => x + Math.min(3, y), 0);
  for (let guard = 0; guard < 400 && cost(p.nodes) < total; guard++) { const q = i++ % 2 ? B : A; let ok = false; for (const [id, to] of q) { const now = Math.min(3, p.nodes[id] ?? 0), d = NODES.get(id)!; if (now >= Math.min(3, to)) continue; let low = 0; for (const k in p.nodes) { const e = NODES.get(k)!; if (e.school === d.school && e.row < d.row) low += Math.min(3, p.nodes[k]!); } if (low < d.need) continue; p.nodes[id] = now + 1 === 3 && d.kind === 'active' ? to : now + 1; ok = true; break; } if (!ok && cost(p.nodes) === 0) break; }
  const act = [...PLANS[a].act.slice(0, 2), ...PLANS[b].act.slice(0, 2)].filter((x) => p.nodes[x]); p.actives = [0, 1, 2, 3].map((k) => act[k] ?? null); p.hearts = [NODES.has(`${a}`) ? null : (Object.keys(p.nodes).find((x) => NODES.get(x)!.kind === 'heart' && NODES.get(x)!.school === a) ?? null), null]; p.ult = Object.keys(p.nodes).find((x) => NODES.get(x)!.kind === 'ult') ?? null; return p;
}
/** 从零乱点：每派若干套合法方案（一至两派、栏位随机），看有没有远超标准线的 */
async function wild() {
  const S = list<SchoolId>('schools', SCHOOLS), N = +(args.n ?? 40), tier = tiers([6])[0]!, level = +(args.lvl ?? 60), rng = new Rng(+(args.seed ?? 9)), total = pointsAt(level, lordsAt(level)), all = [...NODES.values()], Y: FightStyle[] = ['runner', 'diver', 'brawler', 'clinger', 'trickster', 'jumper'];
  const make = (who: SchoolId): Preset => { const own = [who, ...(rng.chance(0.7) ? [rng.pick(SCHOOLS.filter((x) => x !== who))] : [])], n: Record<string, number> = {}, pool = all.filter((d) => own.includes(d.school)); for (let i = 0, c = 0; i < 900 && c < total; i++) { const d = rng.pick(pool); if (learnReason(n, d.id, total)) continue; const v = (n[d.id] ?? 0) + 1; n[d.id] = d.kind === 'active' && v === 3 && rng.chance(0.5) ? 4 : v; c++; }
    const std = sampleBuild(who, level).preset, of = (k: string) => rng.shuffle(Object.keys(n).filter((x) => NODES.get(x)!.kind === k)), a = of('active'); const p: Preset = { ...std, nodes: n, actives: [0, 1, 2, 3].map((i) => a[i] ?? null), ult: of('ult')[0] ?? null, hearts: [of('heart')[0] ?? null, of('heart')[1] ?? null], bond: null }; for (const b of rng.shuffle([...BONDS])) { const q = validatePreset({ ...p, bond: b.id }, level).preset; if (q.bond) { p.bond = b.id; break; } } return validatePreset(p, level).preset; };
  const jobs: Job[] = [], sets = S.map((who) => [sampleBuild(who, level).preset, ...Array.from({ length: N }, () => make(who))]); S.forEach((who, k) => { for (const preset of sets[k]!) for (const style of Y) jobs.push({ who, tier, style, seed: 1 + (Y.indexOf(style) % 2), bot: 1, preset, level }); });
  const out = await runAll(jobs); let at = 0; const top: { who: SchoolId; p: Preset }[] = []; S.forEach((who, k) => { const v = sets[k]!.map((p) => { const o = out.slice(at, at + Y.length); at += Y.length; return { p, r: mean(o), w: winRate(o) }; }), std = v[0]!.r, r = v.slice(1).sort((a, b) => a.r - b.r); console.log(`${nameOf(who)} 标准 ${std.toFixed(2)}  乱点中位 ${r[r.length >> 1]!.r.toFixed(2)}  快过标准一成的 ${r.filter((x) => x.r < std / 1.1).length}/${N}`); top.push({ who, p: v[0]!.p }, ...r.slice(0, 2).map((x) => ({ who, p: x.p }))); });
  // 各派最快的两套换种子、全部打法复核
  if (args.dump) writeFileSync(args.dump, JSON.stringify(top)); const js = top.flatMap(({ who, p }) => STYLES.map((style, i): Job => ({ who, tier, style, seed: 31 + (i % 3), bot: 1, preset: p, level }))), o2 = await runAll(js), val = top.map((_, i) => o2.slice(i * STYLES.length, (i + 1) * STYLES.length)); for (let i = 0; i < top.length; i++) if (i % 3) { const { who, p } = top[i]!, b = mean(val[i - (i % 3)]!), m = mean(val[i]!); console.log(`复核 ${nameOf(who)} 快 ${((b / m - 1) * 100).toFixed(0)}% 胜 ${(winRate(val[i]!) * 100).toFixed(0)}  技 ${p.actives.join(',')} 绝 ${p.ult} 心 ${p.hearts.join(',')} 鸣 ${p.bond}`); }
}
/** 从标准方案出发随机改一处，好就留下。找出远超标准线的组合 */
async function hill() {
  const S = list<SchoolId>('schools', SCHOOLS), R = +(args.rounds ?? 24), tier = tiers([6])[0]!, level = +(args.lvl ?? 60), rng = new Rng(+(args.seed ?? 5)), total = pointsAt(level, 8), ids = [...NODES.keys()], Y: FightStyle[] = ['runner', 'diver', 'brawler', 'clinger', 'trickster', 'jumper', 'tower'];
  const evalAll = async (ps: Preset[], who: SchoolId, full = false) => { const ys = full ? STYLES : Y.slice(0, 4), jobs = ps.flatMap((preset) => ys.flatMap((style) => seeds(full ? 2 : 1).map((seed): Job => ({ who, tier, style, seed: full ? seed + 20 : seed, bot: 1, preset, level })))), out = await runAll(jobs), k = out.length / ps.length; return ps.map((_, i) => mean(out.slice(i * k, (i + 1) * k))); }; // 小样本找路，换一批种子、全部打法来复核
  for (const who of S) {
    let best = sampleBuild(who, level).preset, bv = (await evalAll([best], who))[0]!; const start = bv;
    for (let r = 0; r < R; r++) {
      const cand = Array.from({ length: +(args.wide ?? 8) }, () => { const p = structuredClone(best); for (let k = rng.int(1, 3); k > 0; k--) { const x = rng.next(); if (x < 0.45) { const has = Object.keys(p.nodes), a = rng.pick(has); const n = Math.min(3, p.nodes[a]!); if (n <= 1) delete p.nodes[a]; else p.nodes[a] = n - 1; for (let g = 0; g < 30; g++) { const id = rng.pick(ids), d = NODES.get(id)!, now = Math.min(3, p.nodes[id] ?? 0); if (now < d.max) { p.nodes[id] = now + 1 === 3 && d.kind === 'active' ? 3 + rng.int(0, 1) : now + 1; break; } } } else if (x < 0.7) { const own = Object.keys(p.nodes).filter((q) => NODES.get(q)!.kind === 'active'); p.actives[rng.int(0, 3)] = rng.pick(own); } else if (x < 0.8) { const slot = rng.pick(['rod', 'reel', 'line', 'hook'] as const); p.gear[slot] = rng.pick(GEAR.filter((q) => q.slot === slot && q.rarity >= 3)).id; } else if (x < 0.9) p.bond = rng.pick(BONDS).id; else { const own = Object.keys(p.nodes).filter((q) => NODES.get(q)!.kind === 'heart'); p.hearts = [own[0] ?? null, own[1] ?? null]; const u = Object.keys(p.nodes).filter((q) => NODES.get(q)!.kind === 'ult'); if (u.length) p.ult = rng.pick(u); } } return validatePreset(p, level, { lords: 8 }).preset; });
      const v = await evalAll(cand, who); v.forEach((x, i) => { if (x < bv * 0.99) { bv = x; best = cand[i]!; } });
    }
    const [a0, a1] = await evalAll([sampleBuild(who, level).preset, best], who, true); console.log(`\n${nameOf(who)} 探索 ${start.toFixed(2)} → ${bv.toFixed(2)}，复核 ${a0!.toFixed(2)} → ${a1!.toFixed(2)}（快 ${((a0! / a1! - 1) * 100).toFixed(0)}%）（${total} 点）`); console.log('  ' + Object.entries(best.nodes).map(([k, n]) => k + n).join(' ')); console.log('  技', best.actives.join(','), '绝', best.ult, '心', best.hearts.join(','), '鸣', best.bond, '装', Object.values(best.gear).join(','));
  }
}
if (process.argv[2] === '--worker') { process.on('message', (m: [number, Job][]) => { process.send!(m.map(([i, j]) => [i, trial(j)])); }); process.send!('up'); }
else if (process.argv[1]?.endsWith('balance.ts')) { const cmd = process.argv[2] ?? 'heat', t0 = Date.now(), f = { heat, gate, src, cull, solo, souls, bonds, mash, casts, hill, wild }[cmd]; if (!f) { console.log('用法见文件开头'); process.exit(1); } await f(); console.log(`\n用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`); }
