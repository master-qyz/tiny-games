// 搏鱼实验台。
//   npx tsx tools/fightlab.ts <鱼种 id> [--g 装备阶] [--lv 0|1|2|all] [--n 局数] [--pow 强度] [--trace] [--move 招式 id] [--plan perfect|good|miss|none]
//   npx tsx tools/fightlab.ts --sweep [--g 装备阶] [--n 局数]      扫全部鱼种，列出时长与离群项
//   npx tsx tools/fightlab.ts --moves [--g 装备阶]                  逐招看标准正解与完全不应对的代价
//   npx tsx tools/fightlab.ts --pace [鱼种 id…] [--n 局数]         节奏体检：各阶段占时、最长空档、每分钟决策、手法构成、手上在忙什么
//   npx tsx tools/fightlab.ts --build 流派 --lvl 等级 <鱼种 id>       用样板构筑来打
import { MOVES } from '../src/data/moves';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { TECH_INFO } from '../src/core/types';
import type { SchoolId, Species, Tech } from '../src/core/types';
import { hash, Rng } from '../src/core/rng';
import { TTK, type FightEvent, type FightResult, type Loadout } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainLoadout, plainSetup } from '../src/sim/fight/index';
import type { BotOpt } from '../src/sim/fight/bot';

const A = process.argv.slice(2), flag = (k: string) => A.includes('--' + k), arg = (k: string, d: string) => { const i = A.indexOf('--' + k); return i >= 0 && A[i + 1] !== undefined ? A[i + 1]! : d; }, num = (k: string, d: number) => { const v = Number(arg(k, '')); return arg(k, '') !== '' && Number.isFinite(v) ? v : d; };
const n = num('n', 40), med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)]! : NaN; }, pct = (x: number) => (x * 100).toFixed(0).padStart(3) + '%';
export interface Lab { r: FightResult; steps: number; ms: number }
function one(sp: Species, g: number, lv: number, seed: number, o: { pow?: number; opt?: BotOpt; load?: Loadout; log?: (t: number, e: FightEvent) => void } = {}): Lab {
  const f = makeFish(sp, new Rng(seed), { region: sp.regions[0]!, big: false, gold: false }); f.pow = o.pow ?? f.pow; const sim = createFight({ ...plainSetup(f, g, seed, { region: sp.regions[0]!, known: 5 }), ...(o.load ? { loadout: o.load } : {}) }), b = bot(lv, seed * 7 + hash(sp.id), o.opt); let k = 0; const t = performance.now();
  while (sim.state.phase !== 'done' && k < 60 * 1500) { sim.step(b(sim.state, sim.ctx)); k++; const ev = sim.drain(); if (o.log) for (const e of ev) o.log(sim.state.t, e); }
  if (sim.state.phase !== 'done') sim.end('fled'); return { r: sim.result(), steps: k, ms: performance.now() - t };
}
const row = (name: string, tier: number, L: Lab[]) => { const win = L.filter((x) => x.r.outcome === 'landed'), t = med(win.map((x) => x.r.time)), k = TTK[tier]!; return `${name} 胜 ${pct(win.length / L.length)}  时长 ${t.toFixed(1).padStart(6)}s ×${(t / k).toFixed(2)}  Line 低点 ${med(L.map((x) => x.r.minLineHp)).toFixed(0).padStart(3)}  BREAK ${med(L.map((x) => x.r.breaks))}  PERFECT/GOOD/失手 ${med(L.map((x) => x.r.perfects))}/${med(L.map((x) => x.r.goods))}/${med(L.map((x) => x.r.misses))}  Quality ${med(L.map((x) => x.r.quality)).toFixed(0)}`; };
const fmt = (e: FightEvent) => { const { k, ...rest } = e as FightEvent & Record<string, unknown>; return k + ' ' + Object.entries(rest).map(([a, v]) => `${a}=${typeof v === 'number' ? +(v as number).toFixed(2) : Array.isArray(v) ? v.join(',') : v}`).join(' '); };

async function main() {
  if (flag('moves')) { const g = num('g', 5); for (const m of MOVES) moveRow(m.id, g); return; }
  if (flag('sweep')) {
    const list = SPECIES.filter((s) => s.tier <= num('tier', 8)); let bad = 0;
    for (const s of list) { const f = makeFish(s, new Rng(1), { region: s.regions[0]!, big: false }), g = num('g', f.pow), T = TTK[s.tier]!, r = [0, 1, 2].map((lv) => Array.from({ length: n }, (_, i) => one(s, g, lv, i * 97 + 13))), t = r.map((L) => med(L.map((x) => x.r).filter((x) => x.outcome === 'landed').map((x) => x.time)) / T), w = r.map((L) => L.filter((x) => x.r.outcome === 'landed').length / L.length), out = [t[0]! > 1.5 && '新手慢', (t[1]! < 0.85 || t[1]! > 1.2) && '中等越界', t[2]! > 0.8 && '高手慢', w[1]! < 0.8 && '中等易断'].filter(Boolean); if (out.length) bad++;
      console.log(`${s.id.padEnd(16)} ${String(s.tier).padStart(2)}级 g${g.toFixed(1)}  ×${t.map((x) => x.toFixed(2)).join(' ×')}  胜 ${w.map(pct).join(' ')}  ${out.join('、')}`); }
    console.log(`共 ${list.length} 种，离群 ${bad}`); return;
  }
  if (flag('pace')) { pace(); return; }
  const id = A.find((x, i) => !x.startsWith('--') && !(i && A[i - 1]!.startsWith('--') && !['--trace', '--sweep', '--moves'].includes(A[i - 1]!))) ?? 'grouper', s = SPECIES_MAP.get(id); if (!s) { console.log('没有这种鱼：' + id + '\n可用：' + SPECIES.map((x) => x.id).join(' ')); return; }
  const base = makeFish(s, new Rng(1), { region: s.regions[0]!, big: false }), g = num('g', base.pow), pow = num('pow', base.pow); let load: Loadout | undefined;
  if (flag('build')) { const B = await import('../src/sim/build/index'); load = B.compileLoadout(B.sampleBuild(arg('build', 'heavy') as SchoolId, num('lvl', B.levelFor(g)))); console.log(`构筑 ${arg('build', '')}：装备阶 ${load.gear.toFixed(1)}，被动 ${load.passives.length}，技能 ${load.actives.map((a) => a.def.name).join(' ')}`); }
  const plan = arg('plan', '') as BotOpt['plan'] | '', opt: BotOpt | undefined = plan ? { plan } : undefined, xs = { pow, ...(opt ? { opt } : {}), ...(load ? { load } : {}) };
  if (flag('trace')) { const L = one(s, g, num('lv', 1), num('seed', 13), { ...xs, log: (t, e) => { if (!['dmg', 'note', 'posture', 'zone', 'status', 'beat'].includes(e.k) || flag('all')) console.log(t.toFixed(2).padStart(7) + '  ' + fmt(e)); } }); console.log(row(s.name, s.tier, [L])); console.log(L.r.techs, L.r.damageBySrc); return; }
  console.log(`${s.name}（${s.id}）${s.tier} 级 强度 ${pow}，装备阶 ${g}${load ? '' : '，白板构筑'}，标准时长 ${TTK[s.tier]} 秒，各 ${n} 局`);
  for (const lv of arg('lv', 'all') === 'all' ? [0, 1, 2] : [num('lv', 1)]) { const L = Array.from({ length: n }, (_, i) => one(s, g, lv, i * 97 + 13, xs)); console.log(row(['新手', '中等', '高手'][lv]!, s.tier, L)); const out: Record<string, number> = {}; for (const x of L) out[x.r.outcome] = (out[x.r.outcome] ?? 0) + 1; const src: Record<string, number> = {}; let all = 0; for (const x of L) for (const [k, v] of Object.entries(x.r.damageBySrc)) { src[k] = (src[k] ?? 0) + v; all += v; }
    console.log('      结局 ' + Object.entries(out).map(([k, v]) => k + ' ' + v).join('，') + '；伤害 ' + Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + pct(v / all)).join('，') + `；每步 ${((L.reduce((a, x) => a + x.ms, 0) / L.reduce((a, x) => a + x.steps, 0)) * 1000).toFixed(1)}µs`); }
}
/** 一招一行：PERFECT、GOOD、不应对各自掉的 Line、Slip、张力峰值 */
function moveRow(id: string, g: number) {
  const s = SPECIES.find((x) => x.tier === 5) ?? SPECIES[0]!, cells = (['perfect', 'good', 'none'] as const).map((plan) => {
    let hurt = 0, hook = 0, peak = 0, got: Record<string, number> = {}; const K = 12;
    for (let i = 0; i < K; i++) {
      const f = makeFish(s, new Rng(i), { region: s.regions[0]!, big: false, mood: null }); f.pow = g; const sim = createFight(plainSetup(f, g, i * 31 + 5, { skipBite: true, hints: 'full' })), b = bot(2, i, { plan, skills: false, cfg: { react: plan === 'none' ? 0.1 : 0.05, early: 0 } }), idle = bot(2, i, { skills: false }); for (let q = 0; q < 70; q++) sim.step(idle(sim.state, sim.ctx)); let w = 0; while ((sim.state.move || !sim.startMove(id)) && w++ < 900) sim.step(idle(sim.state, sim.ctx)); const h0 = sim.state.line.hp; sim.state.line.hook = 30; let q = 0, gr = '?';
      while (sim.state.move && sim.state.move.phase !== 'end' && q++ < 1200) { sim.step(b(sim.state, sim.ctx)); peak = Math.max(peak, sim.state.line.tension); } gr = sim.state.move?.grade ?? (sim.state.phase === 'broken' ? 'perfect' : '断'); got[gr] = (got[gr] ?? 0) + 1; hurt += h0 - sim.state.line.hp; hook += sim.state.line.hook - 30;
    } return `${plan} ${Object.entries(got).map(([k, v]) => k[0] + v).join('/')} 伤${(hurt / K).toFixed(1)} 钩${(hook / K).toFixed(1)} 峰${peak.toFixed(2)}`;
  }); console.log(id.padEnd(12) + cells.join('  |  '));
}
/** 节奏体检：把一局切成游弋、前兆、发动、收尾、BREAK、起鱼，看有没有大段没事干，也看各家到底在考什么 */
const TWELVE = ['sardine', 'flyingfish', 'grouper', 'triggerfish', 'redsnapper', 'scorchoctopus', 'cowbell', 'yellowfin', 'torpedoray', 'eagleray', 'swordfish', 'oarfish', 'frilledshark', 'dipperray', 'graywhale'];
function pace() {
  const ids = A.filter((x) => SPECIES_MAP.has(x)), list = (ids.length ? ids : TWELVE).map((x) => SPECIES_MAP.get(x)!); console.log('鱼            法       时长  │ 游弋 前兆 发动 收尾 BREAK 起鱼 │ 最长空档 招/分 决策/分 │ 收   放   倾   静  顿/分 │ Verse 换段 BREAK 串 │ 手法');
  for (const s of list) {
    const N = Math.min(n, 12), T: Record<string, number> = {}, tech: Record<string, number> = {}; let time = 0, gap = 0, moves = 0, dec = 0, reel = 0, give = 0, lean = 0, idle = 0, str = 0, brk = 0, chains = 0; const st: number[] = [];
    for (let i = 0; i < N; i++) {
      const f = makeFish(s, new Rng(i * 97 + 13), { region: s.regions[0]!, big: false, gold: false }), sim = createFight({ ...plainSetup(f, f.pow, i * 97 + 13, { region: s.regions[0]!, known: 5 }), skipBite: true }), b = bot(num('lv', 1), i * 7 + hash(s.id)); let free = 0, was = -1, k = 0;
      while (sim.state.phase !== 'done' && k++ < 60 * 900) { const inp = b(sim.state, sim.ctx), m = sim.state.move, w = sim.state.phase === 'fight' ? (m ? m.phase : 'roam') : sim.state.phase, key = (inp.reel ? 1 : 0) + (inp.give ? 2 : 0) + (Math.abs(inp.lean[0]) > 0.5 ? (inp.lean[0] > 0 ? 4 : 8) : 0) + (Math.abs(inp.lean[1]) > 0.5 ? (inp.lean[1] > 0 ? 16 : 32) : 0);
        if (inp.strike) { str++; dec++; } if (key !== was) { was = key; dec++; } reel += +inp.reel; give += +inp.give; lean += +(Math.hypot(...inp.lean) > 0.5); idle += +(!inp.reel && !inp.give && !inp.strike); T[w] = (T[w] ?? 0) + 1; time++; free = w === 'roam' || w === 'end' ? free + 1 / 60 : 0; gap = Math.max(gap, free); sim.step(inp); for (const e of sim.drain()) { if (e.k === 'tell') moves++; if (e.k === 'counter') tech[e.tech] = (tech[e.tech] ?? 0) + 1; } }
      const r = sim.result(); brk += r.breaks; chains += r.strings; r.stageTimes.slice(1).forEach((x, j) => (st[j] = (st[j] ?? 0) + x / r.time / N));
    }
    const p = (k: string) => pct((T[k] ?? 0) / time), min = time / 3600, all = Object.values(tech).reduce((a, b) => a + b, 0);
    console.log(`${s.name.padEnd(5, '　')} ${String(s.tier)}级 ${s.style.padEnd(9)} ${(time / 60 / N).toFixed(0).padStart(4)}s │ ${p('roam')} ${p('tell')} ${p('act')} ${p('end')} ${p('broken')} ${p('landing')} │ ${gap.toFixed(1).padStart(5)}s ${(moves / min).toFixed(1).padStart(6)} ${(dec / min).toFixed(0).padStart(5)} │ ${pct(reel / time)} ${pct(give / time)} ${pct(lean / time)} ${pct(idle / time)} ${(str / min).toFixed(0).padStart(4)} │ ${st.map((x) => pct(x)).join(' ').padEnd(9)} ${(brk / N).toFixed(1)} ${(chains / N).toFixed(1)} │ ${Object.entries(tech).sort((a, b) => b[1] - a[1]).map(([k, v]) => TECH_INFO[k as Tech].name + Math.round((v / all) * 100)).join(' ')}`);
  }
}
void main();
