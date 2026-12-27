// Legends 实验台。
//   npx tsx tools/namedlab.ts [id 前缀…] [--n 局数] [--g 装备阶] [--bare]     各档机器人的胜率与时长；--bare 去掉规矩，用来对照
//   npx tsx tools/namedlab.ts --lazy [id…]                                  只按住收 / 只按住放 / 不管规矩（照常打，不看 coach）
//   npx tsx tools/namedlab.ts --trace <id> [--lv 1] [--seed 1]              一局的事件流水，看规矩有没有按说的走
import { Rng } from '../src/core/rng';
import { AGAIN, NAMED, namedFish } from '../src/data/named';
import type { NamedFish } from '../src/data/named/types';
import { REGIONS } from '../src/data/regions';
import type { FightEvent, FightInput, FightResult } from '../src/sim/fight/api';
import { bot, createFight, plainEnv, plainLoadout, plainSetup } from '../src/sim/fight/index';
import { namedModule } from '../src/sim/named';

const A = process.argv.slice(2), flag = (k: string) => A.includes('--' + k), arg = (k: string, d: number) => { const i = A.indexOf('--' + k); return i >= 0 ? Number(A[i + 1]) : d; }, ids = A.filter((x) => /^(nm|yx)_/.test(x));
const list = [...NAMED, ...AGAIN].filter((n) => !ids.length || ids.some((x) => n.id.startsWith(x))), N = arg('n', 30), G = arg('g', 9.5), med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? NaN, pct = (x: number) => (x * 100).toFixed(0).padStart(3) + '%';
type Hand = 0 | 1 | 2 | 'slow' | 'reel' | 'give' | 'deaf';
export function fight(n: NamedFish, hand: Hand, seed: number, o: { bare?: boolean; log?: (t: number, e: FightEvent) => void; say?: (t: number, x: string) => void } = {}): FightResult {
  const f = namedFish(n.id, G, new Rng(seed)), z = REGIONS[n.region].zones.find((q) => q.id === n.spot)!, mod = o.bare ? null : namedModule(n.id), S = plainSetup(f, G, seed, { region: n.region, env: plainEnv(n.region), floor: Math.max(6, z.depth), known: 5, skipBite: true, loadout: plainLoadout(G), assist: hand === 'slow' ? 1.4 : 1, modules: mod ? [mod] : [] });
  const sim = createFight(S), lv = hand === 'slow' || hand === 0 ? 0 : hand === 2 ? 2 : 1, b = bot(lv, seed); let k = 0, said = ''; const lazy: FightInput = { lean: [0, 0], reel: hand === 'reel', give: hand === 'give', strike: false, skill: 0, bait: false };
  while (sim.state.phase !== 'done' && k++ < 60 * 900) { if (hand === 'deaf' && sim.state.named) delete sim.state.named.coach; sim.step(hand === 'reel' || hand === 'give' ? lazy : b(sim.state, sim.ctx)); for (const e of sim.drain()) o.log?.(sim.state.t, e); const y = sim.state.named?.say ?? ''; if (y !== said) { said = y; if (y) o.say?.(sim.state.t, y); }
    for (const v of [sim.state.fish.x, sim.state.fish.y, sim.state.fish.z, sim.state.line.tension, sim.state.fish.stamina]) if (!Number.isFinite(v)) throw new Error(`${n.id} 第 ${k} 步出现非数`); }
  if (sim.state.phase !== 'done') sim.end('fled'); return sim.result();
}
const run = (n: NamedFish, h: Hand, c = N, bare = false) => { const r = Array.from({ length: c }, (_, i) => fight(n, h, 1000 + i * 37, { bare })), w = r.filter((x) => x.outcome === 'landed'); return { win: w.length / c, t: med(w.map((x) => x.time)), all: med(r.map((x) => x.time)), r }; };
function main() {
  if (flag('trace')) { const n = list[0]!, r = fight(n, arg('lv', 1) as 0 | 1 | 2, arg('seed', 1), { bare: flag('bare'), log: (t, e) => { if (!['dmg', 'posture', 'zone', 'note', 'heal', 'status', 'buff', 'beat'].includes(e.k)) console.log(t.toFixed(1).padStart(6), e.k, Object.entries(e).filter(([k]) => k !== 'k').map(([k, v]) => `${k}=${typeof v === 'number' ? +v.toFixed(2) : v}`).join(' ')); }, say: (t, x) => console.log(t.toFixed(1).padStart(6), '「' + x + '」') }); console.log(r.outcome, r.time.toFixed(1), '拆', r.perfects, r.goods, r.misses, r.damageBySrc); return; }
  if (flag('lazy')) { for (const n of list) { const a = run(n, 'reel', 12), b = run(n, 'give', 12), c = run(n, 'deaf', 20), d = run(n, 1, 20); console.log(`${n.id.padEnd(15)}${n.name}　只收 ${pct(a.win)}　只放 ${pct(b.win)}　不看规矩 ${pct(c.win)} ${c.t.toFixed(0)}s　照规矩 ${pct(d.win)} ${d.t.toFixed(0)}s`); } return; }
  for (const n of list) { const b = flag('bare'), a0 = run(n, 0, N, b), s = run(n, 'slow', N, b), a1 = run(n, 1, N, b), a2 = run(n, 2, N, b), k = a1.t / n.sec, bad = [a1.win < 0.45 || a1.win > 0.85 ? '中手胜率' : '', a2.win < 0.8 ? '高手胜率' : '', s.win < 0.2 ? 'Chill Mode' : '', k < 0.75 || k > 1.35 ? '时长' : ''].filter(Boolean); console.log(`${n.id.padEnd(15)}${n.name}　新 ${pct(a0.win)} Chill ${pct(s.win)} 中 ${pct(a1.win)} ${a1.t.toFixed(0)}s(×${k.toFixed(2)}) 高 ${pct(a2.win)} ${a2.t.toFixed(0)}s${bad.length ? '　✗ ' + bad.join('、') : ''}`); }
}
main();
