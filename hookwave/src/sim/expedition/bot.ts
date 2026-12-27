// 自动跑局：选路、挑卡、逛海市。给测试、平衡脚本与试玩预览用；水准约等于会玩但不背攻略的人。
import type { SchoolId } from '../../core/types';
import { Rng } from '../../core/rng';
import { bot, createFight } from '../fight';
import type { FightResult, FightSetup } from '../fight/api';
import type { BoonView, MapNode, RunState } from './api';
import { EVENT_MAP } from './events';
import { Run } from './run';
import { honeable, viewCard } from './deck';
import { RELIC_MAP, kindOfNode } from '../../data/boons';

/** 一场跑到底。限时防挂死 */
export function autoFight(setup: FightSetup, level: 0 | 1 | 2, seed: number, chain = 0): FightResult {
  const sim = createFight(setup), b = bot(level, seed, { chain }); let n = 0; const cap = 60 * 900;
  while (sim.state.phase !== 'done' && n++ < cap) { const i = b(sim.state, sim.ctx); if ((sim.state.giant?.d?.release ?? 0) > 0) { i.give = true; i.reel = i.strike = false; } /* 天物收尾要松手，通用机器人不认得 */ sim.step(i); if (n % 30 === 0) sim.drain(); } return sim.result();
}
/** 卡面打分：本派、相应、稀有度，带一点手气 */
export function scoreCard(run: Pick<RunState, 'school' | 'side' | 'deck' | 'slots'>, v: BoonView, g: Rng): number {
  if (v.kind === 'curse') return -9; if (v.kind === 'goods') return 0.8; const kind = v.kind === 'node' ? kindOfNode(v.id.slice(2)) : '', acts = run.deck.filter((d) => viewLite(d.id)).length;
  let k = 1 + v.rarity * 0.55 + v.syn.length * 0.9; if (v.kind === 'node') { if (v.school !== run.school) k -= 1; if (kind === 'active') k += run.slots.length < 3 ? 1.6 : run.slots.length < 4 ? 0.8 : -1.6; if (kind === 'heart') k += 1.6; if (kind === 'ult') k += 0.9; } if (v.kind === 'form') k += 0.7; if (v.kind === 'bond') k += 1;
  return k + g.range(0, 1.6) + acts * 0;
}
const viewLite = (id: string) => id[0] === 'n';
const WORTH = (r: Run, n: MapNode): number => { const f = r.s.hp / r.hpMax; switch (n.kind) { case 'elite': return f > 0.72 ? 3 : f > 0.5 ? 1.2 : -2; case 'fish': return f > 0.35 ? 1.8 : 0.4; case 'rest': return f < 0.6 ? 4 : 1.2; case 'shop': return r.s.coin > 60 ? (f < 0.6 ? 3 : 2.4) : 0.6; case 'event': return 1.7; default: return 0; } };
/** 走到底还要面对什么：看两步 */
const look = (r: Run, n: MapNode, d = 2): number => WORTH(r, n) + (d && n.next.length ? 0.6 * Math.max(...n.next.map((id) => look(r, r.node(id)!, d - 1))) : 0);

export interface AutoRun { run: Run; fights: { layer: number; kind: string; sp: string; sec: number; out: string; hp: number; min: number }[]; /** 挑过的与见过的 */ seen: Record<string, number>; took: Record<string, number>; minutes: number }
/** 把一趟跑完 */
export function autoRun(run: Run, level: 0 | 1 | 2, o: { fight?: (s: FightSetup) => FightResult } = {}): AutoRun {
  const g = new Rng(run.s.seed ^ 0x7e57), s = run.s, fights: AutoRun['fights'] = [], seen: Record<string, number> = {}, took: Record<string, number> = {}; let sec = 0, guard = 0;
  while (s.phase !== 'over' && guard++ < 400) switch (s.phase) {
    case 'map': { const c = run.choices(); sec += 6; run.choose([...c].sort((a, b) => look(run, b) - look(run, a))[0]!.id); break; }
    case 'fight': { const f = run.fightSetup(), sp = f.setup.fish.sp, layer = s.layer, r = o.fight ? o.fight(f.setup) : autoFight(f.setup, level, f.setup.seed ^ 0x51, 0); sec += r.time + 18; // 转场、抛竿、起鱼的演出
      run.afterFight(r); fights.push({ layer, kind: f.kind, sp, sec: Math.round(r.time), out: r.outcome, hp: Math.round(s.hp), min: Math.round(r.minLineHp) }); break; }
    case 'pick': { const v = run.current(); sec += 14; for (const x of v) seen[x.id] = (seen[x.id] ?? 0) + 1; const best = v.map((x, i) => ({ x, i, k: scoreCard(s, x, g) })).sort((a, b) => b.k - a.k)[0]!; if (best.k < 2.2 && s.rerolls > 0) run.reroll(); else { took[best.x.id] = (took[best.x.id] ?? 0) + 1; run.pick(best.i); } break; }
    case 'shop': { sec += 40; const f = () => s.hp / run.hpMax; if (f() < 0.62) run.mend(); for (const { i } of s.shop!.wares.map((w, i) => ({ i, k: scoreCard(s, viewCard(s, w), g) - w.price / 40 })).sort((a, b) => b.k - a.k)) { const w = s.shop!.wares[i]!; if (viewCard(s, w).kind === 'goods' || s.coin - w.price < (f() < 0.5 ? 32 : 0)) continue; const id = w.id; if (!run.buy(i)) took[id] = (took[id] ?? 0) + 1; } if (f() < 0.85) run.mend(); const c = s.deck.find((d) => d.id[0] === 'c'); if (c) run.wash(c.id); run.leave(); break; }
    case 'rest': { sec += 15; const f = s.hp / run.hpMax, c = honeable(s); if (f < 0.7 && !run.rest('mend')) { run.leave(); break; } if (!c.length || run.rest('hone', c.sort((a, b) => scoreCard(s, viewCard(s, b), g) - scoreCard(s, viewCard(s, a), g))[0]!.id)) run.rest('hum'); run.leave(); break; }
    case 'event': { sec += 28; const e = EVENT_MAP.get(s.event!.id)!, f = s.hp / run.hpMax; if (s.event!.out) { run.leave(); break; }
      const worth = e.choices.map((c, i) => { const w = c.out.reduce((a, x) => a + x.w, 0); let k = 0; for (const x of c.out) { const q = x.fx; k += (x.w / w) * ((q.hp ?? 0) * (f < 0.6 ? 0.12 : 0.04) + (q.coin ?? 0) * 0.025 + (q.hpAdd ?? 0) * 0.1 + (q.up ?? 0) * 1.6 + (q.offer ? 2 + q.offer.rar * 0.8 : 0) - (q.curse ? 1.6 : 0) - (q.lose ? 1.8 : 0) + (q.hum ?? 0) * 0.8 + (q.fight ? (f > 0.65 ? 1.2 : -2) : 0) + (q.wash ? 0.6 : 0)); } return { i, k: k + g.range(0, 0.8) }; }).sort((a, b) => b.k - a.k);
      for (const w of worth) if (!run.answer(w.i)) break; run.leave(); break; }
  }
  return { run, fights, seen, took, minutes: sec / 60 };
}
export const botStart = (school: SchoolId, seed: number, tier = 1) => Run.start({ school, seed, tier });
export { RELIC_MAP };
