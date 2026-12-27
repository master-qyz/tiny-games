// Legends 实验台。
//   npx tsx tools/namedlab.ts [id 前缀…] [--n 局数] [--g 装备阶] [--bare]     各档机器人的胜率与时长；--bare 去掉规矩，用来对照
//   npx tsx tools/namedlab.ts --schools [id…] [--n 局数]                     八派满级样板各打一遍：规矩专克哪一派时看得出来（缺省是没有流派的白板）
//                                                                            加 --hush：不主动 Strike，只在它点名要的时候敲（机器人不读「别敲」那种规矩）
//   npx tsx tools/namedlab.ts --matrix [id…] [--n 60] [--jobs 3] [--out 文件]  全表：每条 × 八派，中等手；列出低于 35%、高于 92% 的格子与败因。--out 存 JSON
//   npx tsx tools/namedlab.ts --cal [id…] [--aim 0.67] [--n 6] [--rounds 6] [--jobs 3]     校准：八派一起打，来回调 hurt / pace / rush / stam 与逐派的 bias，让平均胜率落在 aim、中位时长落在 sec；一行一条 JSON，自己抄回 data/named。只打印建议，自己抄回 data/named
//   npx tsx tools/namedlab.ts --lazy [id…]                                  只按住收 / 只按住放 / 不管规矩（照常打，不看 coach）
//   npx tsx tools/namedlab.ts --trace <id> [--lv 1] [--seed 1] [--flow 等流派] [--hush]              一局的事件流水，看规矩有没有按说的走
import { writeFileSync } from 'node:fs';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Rng } from '../src/core/rng';
import { AGAIN, NAMED, NAMED_MAP, namedFish } from '../src/data/named';
import type { NamedFish } from '../src/data/named/types';
import { REGIONS } from '../src/data/regions';
import { SPECIES_MAP } from '../src/data/species';
import { clamp } from '../src/core/math';
import type { FightEvent, FightInput, FightResult } from '../src/sim/fight/api';
import { bot, createFight, plainEnv, plainLoadout, plainSetup } from '../src/sim/fight/index';
import { namedModule } from '../src/sim/named';
import { compileLoadout, sampleBuild } from '../src/sim/build';
import { SCHOOLS, type SchoolId } from '../src/core/types';

const A = process.argv.slice(2), flag = (k: string) => A.includes('--' + k), arg = (k: string, d: number) => { const i = A.indexOf('--' + k); return i >= 0 ? Number(A[i + 1]) : d; }, ids = A.filter((x) => /^(nm|yx)_/.test(x));
const list = [...NAMED, ...AGAIN].filter((n) => !ids.length || ids.some((x) => n.id.startsWith(x))), N = arg('n', 30), G = arg('g', 9.5), /** 样板的等级：通关时约 55 级，满级 60 */ LV = arg('level', 60), med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? NaN, pct = (x: number) => (x * 100).toFixed(0).padStart(3) + '%';
type Hand = 0 | 1 | 2 | 'slow' | 'reel' | 'give' | 'deaf';
export function fight(n: NamedFish, hand: Hand, seed: number, o: { bare?: boolean; school?: SchoolId; hush?: boolean; log?: (t: number, e: FightEvent) => void; say?: (t: number, x: string) => void } = {}): FightResult {
  const L = o.school ? compileLoadout(sampleBuild(o.school, LV)) : plainLoadout(G), g = o.school ? L.gear : G; // 游戏里它总比你手上的装备高 d 阶，所以跟着这套装备的阶走，不能写死
  const f = namedFish(n.id, g, new Rng(seed)), z = REGIONS[n.region].zones.find((q) => q.id === n.spot)!, mod = o.bare ? null : namedModule(n.id), S = plainSetup(f, g, seed, { region: n.region, env: plainEnv(n.region), floor: Math.max(6, z.depth), known: 5, skipBite: true, loadout: L, assist: hand === 'slow' ? 1.4 : 1, modules: mod ? [mod] : [] });
  const sim = createFight(S), lv = hand === 'slow' || hand === 0 ? 0 : hand === 2 ? 2 : 1, b = bot(lv, seed); let k = 0, said = ''; const lazy: FightInput = { lean: [0, 0], reel: hand === 'reel', give: hand === 'give', strike: false, skill: 0, bait: false };
  while (sim.state.phase !== 'done' && k++ < 60 * 900) { if (hand === 'deaf' && sim.state.named) delete sim.state.named.coach; const inp = hand === 'reel' || hand === 'give' ? lazy : b(sim.state, sim.ctx); if (o.hush && inp.strike && sim.state.named?.coach?.at === undefined && !sim.state.broken) inp.strike = false; sim.step(inp); for (const e of sim.drain()) o.log?.(sim.state.t, e); const y = sim.state.named?.say ?? ''; if (y !== said) { said = y; if (y) o.say?.(sim.state.t, y); }
    for (const v of [sim.state.fish.x, sim.state.fish.y, sim.state.fish.z, sim.state.line.tension, sim.state.fish.stamina]) if (!Number.isFinite(v)) throw new Error(`${n.id} 第 ${k} 步出现非数`); }
  if (sim.state.phase !== 'done') sim.end('fled'); return sim.result();
}
const run = (n: NamedFish, h: Hand, c = N, bare = false, school?: SchoolId) => { const r = Array.from({ length: c }, (_, i) => fight(n, h, 1000 + i * 37, { bare, school, hush: flag('hush') })), w = r.filter((x) => x.outcome === 'landed'); return { win: w.length / c, t: med(w.map((x) => x.time)), all: med(r.map((x) => x.time)), r }; };
function main() {
  if (flag('trace')) { const n = list[0]!, r = fight(n, arg('lv', 1) as 0 | 1 | 2, arg('seed', 1), { bare: flag('bare'), hush: flag('hush'), school: SCHOOLS.find((s) => flag(s)), log: (t, e) => { if (!['dmg', 'posture', 'zone', 'note', 'heal', 'status', 'buff', 'beat'].includes(e.k)) console.log(t.toFixed(1).padStart(6), e.k, Object.entries(e).filter(([k]) => k !== 'k').map(([k, v]) => `${k}=${typeof v === 'number' ? +v.toFixed(2) : v}`).join(' ')); }, say: (t, x) => console.log(t.toFixed(1).padStart(6), '「' + x + '」') }); console.log(r.outcome, r.time.toFixed(1), '拆', r.perfects, r.goods, r.misses, r.damageBySrc); return; }
  if (flag('lazy')) { for (const n of list) { const a = run(n, 'reel', 12), b = run(n, 'give', 12), c = run(n, 'deaf', 20), d = run(n, 1, 20); console.log(`${n.id.padEnd(15)}${n.name}　只收 ${pct(a.win)}　只放 ${pct(b.win)}　不看规矩 ${pct(c.win)} ${c.t.toFixed(0)}s　照规矩 ${pct(d.win)} ${d.t.toFixed(0)}s`); } return; }
  if (flag('schools')) { for (const n of list) console.log(n.id.padEnd(15) + SCHOOLS.map((s) => { const r = run(n, 1, N, false, s); return `${s} ${pct(r.win)} ${(r.t || r.all).toFixed(0)}s`; }).join('　')); return; }
  for (const n of list) { const b = flag('bare'), a0 = run(n, 0, N, b), s = run(n, 'slow', N, b), a1 = run(n, 1, N, b), a2 = run(n, 2, N, b), k = a1.t / n.sec, bad = [a1.win < 0.45 || a1.win > 0.85 ? '中手胜率' : '', a2.win < 0.8 ? '高手胜率' : '', s.win < 0.2 ? 'Chill Mode' : '', k < 0.75 || k > 1.35 ? '时长' : ''].filter(Boolean); console.log(`${n.id.padEnd(15)}${n.name}　新 ${pct(a0.win)} Chill ${pct(s.win)} 中 ${pct(a1.win)} ${a1.t.toFixed(0)}s(×${k.toFixed(2)}) 高 ${pct(a2.win)} ${a2.t.toFixed(0)}s${bad.length ? '　✗ ' + bad.join('、') : ''}`); }
}
/** 一格：某条鱼 × 某派，中等手 */
interface Cell { id: string; school: SchoolId; win: number; t: number; why: Record<string, number>; perf: number }
const cell = (n: NamedFish, school: SchoolId, c: number, from = 0): Cell => { const r = Array.from({ length: c }, (_, i) => fight(n, 1, 1000 + (i + from) * 37, { school })), w = r.filter((x) => x.outcome === 'landed'), why: Record<string, number> = {}; for (const x of r) if (x.outcome !== 'landed') why[x.outcome] = (why[x.outcome] ?? 0) + 1; return { id: n.id, school, win: w.length / c, t: med((w.length ? w : r).map((x) => x.time)), why, perf: r.reduce((a, x) => a + x.perfects / Math.max(1, x.perfects + x.goods + x.misses), 0) / c }; };
async function matrix() {
  const jobs = list.flatMap((n) => SCHOOLS.map((s) => ({ id: n.id, s }))), out: Cell[] = [], c = arg('n', 60), from = arg('from', 0); let at = 0;
  await Promise.all(Array.from({ length: Math.min(arg('jobs', 3), jobs.length) }, () => new Promise<void>((ok, no) => {
    const p = fork(fileURLToPath(import.meta.url), ['--cell', '--n', String(c), '--from', String(from), '--g', String(G), '--level', String(LV)], { execArgv: process.execArgv }), next = () => { const j = jobs[at++]; if (j) p.send(j); else { p.disconnect(); ok(); } };
    p.on('message', (m: Cell | 'up') => { if (m !== 'up') out.push(m); next(); }); p.on('error', no); p.on('exit', (x) => (x ? no(new Error('子进程退出 ' + x)) : 0));
  })));
  const at2 = (id: string, s: SchoolId) => out.find((x) => x.id === id && x.school === s)!; console.log(''.padEnd(15) + SCHOOLS.map((s) => s.padStart(10)).join('')); let bad = 0;
  for (const n of list) { const q = SCHOOLS.map((s) => at2(n.id, s)); console.log(n.id.padEnd(15) + q.map((x) => `${x.win < 0.35 ? '▼' : x.win > 0.92 ? '▲' : ' '}${(x.win * 100).toFixed(0)}% ${x.t.toFixed(0)}s`.padStart(10)).join('') + `   ${(Math.min(...q.map((x) => x.win)) * 100).toFixed(0)}~${(Math.max(...q.map((x) => x.win)) * 100).toFixed(0)}  目标 ${n.sec}s ${q.filter((x) => x.win < 0.35).map((x) => x.school + JSON.stringify(x.why)).join(' ')}`); bad += q.filter((x) => x.win < 0.35 || x.win > 0.92).length; }
  console.log('平均'.padEnd(13) + SCHOOLS.map((s) => { const q = out.filter((x) => x.school === s); return `${((q.reduce((a, x) => a + x.win, 0) / q.length) * 100).toFixed(0)}%`.padStart(10); }).join('') + `   出格 ${bad} / ${out.length}`);
  const i = A.indexOf('--out'); if (i >= 0) writeFileSync(A[i + 1]!, JSON.stringify(out));
}
/** 一条鱼的校准。每轮八派各打 n 局，每轮换种子：胜率走对数几率，时长走比例，步子越来越小；最后取后几轮的平均，免得追着噪声跑 */
interface Fit { id: string; pace: number; hurt: number; rush: number; stam: number; bias: Record<string, number>; log: string }
function calibrate(n: NamedFish): Fit {
  const stat = SPECIES_MAP.get(n.id)!.stat as { stam?: number }, base = stat.stam! / (n.stam ?? 1), aim = arg('aim', 0.67), lg = (p: number) => Math.log(p / (1 - p)), R = arg('rounds', 6), v = { hurt: n.hurt ?? 1, pace: n.pace ?? 1, rush: n.rush ?? 1, stam: n.stam ?? 1 }, bias: Record<string, number> = Object.fromEntries(SCHOOLS.map((s) => [s, n.bias?.[s] ?? 1])), keep: number[][] = []; let log = '';
  for (let k = 0; k < R; k++) {
    Object.assign(n, { hurt: v.hurt, pace: v.pace, rush: v.rush, bias: { ...bias } }); stat.stam = base * v.stam; const q = SCHOOLS.map((s) => cell(n, s, N, 200 + k * N)), p = q.map((x) => (x.win * N + 0.7) / (N + 1.4)), win = q.reduce((a, x) => a + x.win, 0) / 8, t = med(q.map((x) => x.t)), step = [1, 0.8, 0.65, 0.5, 0.4][k] ?? 0.33;
    log += ` ${v.hurt.toFixed(2)}/${v.pace.toFixed(2)}/${v.rush.toFixed(2)}→${(win * 100).toFixed(0)}% ${t.toFixed(0)}s`;
    let x = step * 0.9 * (lg(clamp(win, 0.04, 0.96)) - lg(aim)); // 先动 hurt，到头了紧时窗，再到头才让它更急；放宽时倒着来
    const eat = (key: 'hurt' | 'pace' | 'rush', lo: number, hi: number, w: number) => { const was = v[key], to = clamp(was * Math.exp(x * w), lo, hi); v[key] = to; x -= Math.log(to / was) / w; };
    if (x > 0) { eat('hurt', 0.6, 2.2, 0.8); eat('pace', 0.75, 1, -0.35); eat('rush', 0.5, 3.5, 1); } else { eat('rush', 1, 3.5, 1); eat('pace', 0.75, 1, -0.35); eat('hurt', 0.6, 2.2, 0.8); eat('rush', 0.4, 3.5, 1); }
    const mid = p.reduce((a, y) => a + lg(y), 0) / 8; SCHOOLS.forEach((s, i) => (bias[s] = clamp(bias[s]! * Math.exp(step * 0.45 * (lg(p[i]!) - mid)), 0.35, 2.8))); v.stam *= (n.sec / t) ** (step * 0.8);
    if (k >= R - 3) keep.push([v.hurt, v.pace, v.rush, v.stam, ...SCHOOLS.map((s) => bias[s]!)]);
  } const m = keep[0]!.map((_, i) => Math.exp(keep.reduce((a, r) => a + Math.log(r[i]!), 0) / keep.length)); return { id: n.id, hurt: m[0]!, pace: m[1]!, rush: m[2]!, stam: m[3]!, bias: Object.fromEntries(SCHOOLS.map((s, i) => [s, m[4 + i]!])), log };
}
if (flag('fit')) { process.on('message', (id: string) => process.send!(calibrate(NAMED_MAP.get(id)!))); process.send!('up'); }
else if (flag('cal')) { let at = 0; void Promise.all(Array.from({ length: Math.min(arg('jobs', 3), list.length) }, () => new Promise<void>((ok) => { const p = fork(fileURLToPath(import.meta.url), ['--fit', ...A.filter((x) => x !== '--cal')], { execArgv: process.execArgv }), next = () => { const j = list[at++]; if (j) p.send(j.id); else { p.disconnect(); ok(); } }; p.on('message', (m: Fit | 'up') => { if (m !== 'up') console.log(JSON.stringify(m)); next(); }); }))); }
else if (flag('cell')) { process.on('message', (j: { id: string; s: SchoolId }) => process.send!(cell([...NAMED, ...AGAIN].find((n) => n.id === j.id)!, j.s, N, arg('from', 0)))); process.send!('up'); } else if (flag('matrix')) void matrix(); else main();
