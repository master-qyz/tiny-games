// Freestyle 自动跑局：npx tsx tools/expedition.ts [每派局数=20] [Encore=1] [机器人档=1] [派别,逗号]
// 环境变量：JOBS 并行数，MAXSEC 到点收工，LOG=文件 边跑边记、下次接着跑没跑过的，CARDS=1 看 Loop 胜率，DUMP=1 逐局流水。
// 八派各跑若干局，报通关率、时长、死在哪儿；再看哪张 Loop 没人要、哪张拿了就赢。
import { fork } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { SCHOOLS, type SchoolId } from '../src/core/types';
import { countBoons } from '../src/data/boons';
import { autoFight, autoRun, botStart, heatOf, viewCard } from '../src/sim/expedition';
import { RELICS } from '../src/data/boons';
import { Rng } from '../src/core/rng';
import { rollCards, take } from '../src/sim/expedition/deck';
import { makeFoe } from '../src/sim/expedition/foes';
import { registry } from '../src/sim/build';

interface Job { school: SchoolId; seed: number; tier: number; lv: 0 | 1 | 2 }
interface Res { school: SchoolId; seed: number; win: boolean; why: string; layer: number; min: number; fights: number; fightMin: number; token: number; picks: number; hist: [number, string, string, number, string, number, number][]; seen: Record<string, number>; took: Record<string, number>; deck: string[]; ms: number }
const one = (j: Job): Res => { const t = performance.now(), a = autoRun(botStart(j.school, j.seed, j.tier), j.lv), s = a.run.s; return { school: j.school, seed: j.seed, win: !!s.over?.win, why: s.over?.why ?? 'stuck:' + s.phase, layer: s.layer, min: a.minutes, fights: a.fights.length, fightMin: a.fights.reduce((x, f) => x + f.sec, 0) / 60, token: s.over?.token ?? 0, picks: s.tally.picks, hist: a.fights.map((f) => [f.layer, f.kind, f.sp, f.sec, f.out, f.hp, f.min]), seen: a.seen, took: a.took, deck: s.deck.map((d) => d.id + '@' + d.lv), ms: performance.now() - t }; };
/** 单件 Gold Record 的分量：同一副中局牌，带与不带各打四场，看剩多少 Line、快了多少 */
interface RJob { relic: string; school: SchoolId } interface RRes extends RJob { hp: number; sec: number; n: number }
function relicOne(j: RJob): RRes {
  let hp = 0, sec = 0, n = 0; for (let seed = 1; seed <= 3; seed++) { const r = botStart(j.school, 300 + seed), s = r.s, g = new Rng(seed * 97); for (let i = 0; i < 8; i++) { const c = rollCards(s, g, 3, 0.3).filter((x) => x.id[0] !== 'r' && x.id[0] !== 'g'); if (c[0]) take(s, c.sort((a, b) => viewCard(s, b).syn.length - viewCard(s, a).syn.length)[0]!, g); } if (j.relic) take(s, { id: j.relic, lv: 1 }, g); s.coin = 160; s.layer = 1; s.phase = 'fight'; if (j.relic === 'r:fangsheng') s.store['r:fangsheng'] = { vow: 2 }; r.rev++;
    for (const k of ['elite', 'lord'] as const) { s.foe = makeFoe(k, new Rng(seed * 13), { layer: 1, region: s.regions[1]!, heat: heatOf(1) }); s.hp = r.hpMax * 0.85; const q = autoFight(r.fightSetup().setup, 1, seed * 5); hp += q.outcome === 'snapped' ? -0.3 : q.end.hp / r.hpMax; sec += q.time; n++; } }
  return { ...j, hp: hp / n, sec: sec / n, n };
}
if (process.env.RELIC) { // RELIC=<第几份>/<共几份> LOG=文件：分几个进程跑，最后 RELIC=sum 汇总
  const log = process.env.LOG!, S: SchoolId[] = ['heavy', 'flow', 'volt', 'frost', 'crew', 'drift', 'rig', 'remix'], all: RJob[] = ['', ...RELICS.map((r) => r.id)].flatMap((relic) => S.map((school) => ({ relic, school }))), had = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as RRes) : [];
  if (process.env.RELIC === 'sum') { const base = new Map(had.filter((r) => !r.relic).map((r) => [r.school, r])); for (const o of RELICS.map((r) => { const a = had.filter((x) => x.relic === r.id && base.has(x.school)); return { r, n: a.length, dh: a.reduce((q, x) => q + x.hp - base.get(x.school)!.hp, 0) / Math.max(1, a.length), dt: a.reduce((q, x) => q + base.get(x.school)!.sec / x.sec, 0) / Math.max(1, a.length) }; }).sort((a, b) => b.dt + b.dh - a.dt - a.dh)) console.log(`${o.r.name}\t快 ×${o.dt.toFixed(2)}\tLine ${o.dh >= 0 ? '+' : ''}${(o.dh * 100).toFixed(0)}%\t${o.n} 派`); }
  else { const [a, b] = process.env.RELIC.split('/').map(Number) as [number, number], t0 = Date.now(), key = new Set(had.map((r) => r.relic + r.school)); for (const [i, j] of all.entries()) if (i % b === a && !key.has(j.relic + j.school)) { if (Date.now() - t0 > (Number(process.env.MAXSEC) || 90) * 1000) break; appendFileSync(log, JSON.stringify(relicOne(j)) + '\n'); } }
} else if (process.env.EXP_WORKER) { process.on('disconnect', () => process.exit(0)); process.on('message', (j: Job | 'bye') => { if (j === 'bye') process.exit(0); process.send!(one(j)); }); }
else {
  const [n = 20, tier = 1, lv = 1] = process.argv.slice(2, 5).map(Number), who = (process.argv[5]?.split(',') ?? SCHOOLS) as SchoolId[], jobs: Job[] = []; for (let i = 0; i < n; i++) for (const s of who) jobs.push({ school: s, seed: 1000 + i * 37 + (Number(process.env.SEED) || 0), tier, lv: lv as 0 | 1 | 2 });
  const log = process.env.LOG, out: Res[] = log && existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Res).filter((r) => who.includes(r.school)) : [], had0 = new Set(out.map((r) => r.school + r.seed)), todo = jobs.filter((j) => !had0.has(j.school + j.seed)), t0 = Date.now(), w = Math.min(availableParallelism(), Number(process.env.JOBS) || 4); let next = 0;
  await new Promise<void>((done) => { let alive = w; for (let i = 0; i < w; i++) { const c = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, EXP_WORKER: '1' } }); const feed = () => (next < todo.length && Date.now() - t0 < (Number(process.env.MAXSEC) || 105) * 1000 ? c.send(todo[next++]!) : c.send('bye')); c.on('message', (r: Res) => { out.push(r); if (log) appendFileSync(log, JSON.stringify(r) + '\n'); feed(); }); c.on('exit', () => { if (!--alive) done(); }); feed(); } });
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), p = (x: number) => (x * 100).toFixed(0) + '%';
  console.log(`Loop 总数 ${JSON.stringify(countBoons())}；跑了 ${out.length}/${jobs.length} 局，Encore ${tier}，机器人 ${lv}，用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒，单局 ${(avg(out.map((r) => r.ms)) / 1000).toFixed(1)} 秒`);
  for (const s of who) { const a = out.filter((r) => r.school === s), w1 = a.filter((r) => r.win); console.log(`${registry.schools.get(s)!.name}\t通关 ${p(w1.length / Math.max(1, a.length))}\t通关局 ${avg(w1.map((r) => r.min)).toFixed(1)} 分（搏鱼 ${avg(w1.map((r) => r.fightMin)).toFixed(1)}）\t场数 ${avg(w1.map((r) => r.fights)).toFixed(1)}\t倒在各层 ${[0, 1, 2].map((l) => a.filter((r) => !r.win && r.layer === l).length).join('/')}\t令 ${avg(a.map((r) => r.token)).toFixed(1)}`); }
  console.log(`合计通关 ${p(out.filter((r) => r.win).length / out.length)}；没走完的 ${out.filter((r) => r.why.startsWith('stuck')).length}`);
  const H = out.flatMap((r) => r.hist); for (const l of [0, 1, 2]) for (const k of ['fish', 'elite', 'lord', 'giant']) { const a = H.filter((x) => x[0] === l && x[1] === k); if (a.length) { const prev = a.map((x) => x[3]); console.log(`第${l + 1}层 ${k}\t${a.length} 场\t均 ${avg(prev).toFixed(0)} 秒\t胜 ${p(a.filter((x) => /landed|released/.test(x[4])).length / a.length)}\t断 ${p(a.filter((x) => x[4] === 'snapped').length / a.length)}\t战后 Line ${avg(a.map((x) => x[5])).toFixed(0)}`); } }
  if (process.env.CARDS) { const seen: Record<string, number> = {}, took: Record<string, number> = {}, won: Record<string, number> = {}, had: Record<string, number> = {}; for (const r of out) { for (const [k, v] of Object.entries(r.seen)) seen[k] = (seen[k] ?? 0) + v; for (const [k, v] of Object.entries(r.took)) took[k] = (took[k] ?? 0) + v; if (r.layer > 0) for (const k of Object.keys(r.took)) { had[k] = (had[k] ?? 0) + 1; if (r.win) won[k] = (won[k] ?? 0) + 1; } }
    const nm = (id: string) => viewCard(botStart('heavy', 1).s, { id, lv: 1 }).name, late = out.filter((r) => r.layer > 0), base = late.filter((r) => r.win).length / Math.max(1, late.length), rows = Object.keys(had).filter((k) => had[k]! >= 6).map((k) => ({ k, n: had[k]!, w: (won[k] ?? 0) / had[k]! })).sort((a, b) => b.w - a.w); console.log(`进过第二层的局通关率 ${p(base)}；持有 6 局以上的：\n最肥 ${rows.slice(0, 16).map((r) => `${nm(r.k)}[${r.k}] ${p(r.w)}/${r.n}`).join('，')}\n最瘦 ${rows.slice(-16).map((r) => `${nm(r.k)}[${r.k}] ${p(r.w)}/${r.n}`).join('，')}`); }
  if (process.env.DUMP) for (const r of out) console.log(r.school, r.seed, r.win ? '通' : r.why, r.hist.map((h) => `${h[0]}${h[1][0]}:${h[2]} ${h[3]}s ${h[4][0]}${h[4][1]} hp${h[5]}`).join(' | '));
}
