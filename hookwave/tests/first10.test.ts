// 开场的教练与教学：照着做、什么都不按、乱按、一直失手，四种人都走得到吞舟那一刻
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SPECIES_MAP } from '../src/data/species';
import { Coach, type Step } from '../src/game/coach';
import { Drill, drillMoves, partner, ROUND } from '../src/game/drill';
import { LATER, Tutor } from '../src/game/tutor';
import { TECH_INFO, type Tech } from '../src/core/types';
import { createFight } from '../src/sim/fight/index';
import { bot } from '../src/sim/fight/bot';
import type { FightInput, FightSetup, FightSimApi, FightState } from '../src/sim/fight/api';
import { createProgress, newSave } from '../src/sim/progress/index';
import type { UiApi } from '../src/ui/api';
import { makeFish } from '../src/sim/fight/fish';

const DT = 1 / 30, STEP = 1 / 60, none = (): FightInput => ({ lean: [0, 0], reel: false, give: false, strike: false, bait: false, skill: 0 });
type Hand = (s: FightState, sim: FightSimApi, step: Step, t: number) => FightInput;
function play(hand: Hand, max = 400, was?: { tutor: Tutor; coach: Coach }, cut?: Step) {
  const p = createProgress(newSave(7)), shown: string[][] = [], ghosts: string[] = [], ui = { hudParts: (x: readonly string[]) => shown.push([...x]), ghost: (c: string, k: string) => { ghosts.push(c + ':' + k); return () => {}; } } as unknown as UiApi;
  const tutor = was?.tutor ?? new Tutor(() => ui), mk = (sp: string, len: number) => makeFish(SPECIES_MAP.get(sp)!, new Rng(5), { region: 'sunny', len, mood: null }), big = mk('mahi', 1.15), at: [Step, number][] = [], coach = (tutor.coach = was?.coach ?? new Coach(() => big)); let t = 0; coach.onStep = (k) => at.push([k, +t.toFixed(1)]);
  const setup = { fish: mk('sardine', 0.14), loadout: p.loadout([]), env: { time: 17, weather: 'clear', wind: 2, windDir: 0, rain: 0, wave: 0.4, fog: 0 } as unknown as FightSetup['env'], region: 'sunny', seed: 3, boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 0, z: -14, depth: 3 }, floor: 12, predators: () => [big], assist: 1.6, latency: 0, hints: 'half', fam: {}, known: 0, taught: new Set(), modules: [tutor.mercy, coach] } as unknown as FightSetup;
  const sim = createFight(setup); shown.push([...(tutor.start(true, -1) ?? [])]); let acc = 0, slow = 1, hit = false, zones = new Set<string>(), low = 1; const counts: Record<string, number> = {}, techs: string[] = [];
  for (; t < max; t += DT) {
    acc = Math.min(acc + DT * slow, 0.1); const i = hand(sim.state, sim, coach.step, t); if (cut && coach.step === cut) i.cut = true; const raw = { ...i }; /* 顿是锁存的：没跑到一步就留到下一帧 */ hit ||= i.strike; i.strike = raw.strike = hit; tutor.touch(i, sim); let n = 0; while (acc >= STEP) { sim.step(n++ ? { ...i, strike: false } : i); acc -= STEP; if (sim.state.phase === 'done') break; } if (n) hit = false;
    const ev = sim.drain(); tutor.events(ev); for (const e of ev) { counts[e.k] = (counts[e.k] ?? 0) + 1; if (e.k === 'zone') zones.add(e.to); if (e.k === 'counter') techs.push(e.tech + ':' + e.grade); if (e.k === 'hurt' && e.v > 0) counts.pain = (counts.pain ?? 0) + 1; } slow = tutor.tick(DT, sim.state, raw); low = Math.min(low, sim.state.line.hp / sim.state.line.hpMax);
    if (sim.state.phase === 'done' || (sim.state.fish.sp.id === 'mahi' && sim.state.phase === 'broken')) break;
  }
  return { tutor, coach, t: +t.toFixed(1), at, shown, ghosts, counts, zones, low, techs, sim, end: sim.state.phase, sp: sim.state.fish.sp.id };
}
/** 看着屏幕照做：半秒左右的反应 */
const follow = (): Hand => { const b = bot(1, 9, { chain: 1, plan: 'good', cfg: { react: 0.05 } }); return (s, sim, step) => { const o = { ...b(s, sim.ctx) }; if (step === 'reel' || step === 'pull') { o.reel = true; o.give = false; } if (step === 'red') { o.give = s.line.tension > 0.86; o.reel = !o.give; } if (step === 'live') o.bait = true; return o; }; };
describe('开场', () => {
  const ORDER = ['reel', 'red', 'counter', 'break', 'pull', 'live', 'take', 'mahi', 'end'];
  it('照着做：每一步依次来到，进过红区，鬼头刀放、压各两次，全程不扣弦', () => {
    const r = play(follow()); expect(r.at.map((x) => x[0])).toEqual(ORDER); expect(r.zones.has('red')).toBe(true); expect(r.sp).toBe('mahi'); expect(r.end).toBe('broken'); expect(r.low).toBe(1); expect(r.techs.slice(-4).map((x) => x.split(':')[0])).toEqual(['give', 'bow', 'give', 'bow']); expect(r.shown.map((x) => x.join())).toContain('');
  });
  it('什么都不按：等满就由幽灵拇指代做，也走得到头', () => { const r = play(() => none()); expect(r.at.map((x) => x[0])).toEqual(ORDER); expect(r.end).toBe('broken'); expect(r.low).toBe(1); });
  it('乱按：走得到头', () => { for (const seed of [1, 2, 3]) { const R = new Rng(seed); let h = none(), n = 0; const r = play(() => { if (--n <= 0) { n = R.int(2, 14); h = { lean: [R.range(-1, 1), R.range(-1, 1)], reel: R.chance(0.5), give: R.chance(0.4), strike: false, bait: R.chance(0.3), skill: 0 }; } return { ...h, strike: R.chance(0.2) }; }); expect(r.at.map((x) => x[0])).toEqual(ORDER); expect(r.end).toBe('broken'); } });
  it('Go Live 要按住：只会一下一下点的人也放得出去', () => { const f = follow(); const r = play((s, sim, step, t) => { const o = f(s, sim, step, t); o.bait = Math.floor(t / 0.1) % 4 === 0; return o; }); expect(r.at.map((x) => x[0])).toEqual(ORDER); const at = Object.fromEntries(r.at) as Record<Step, number>; expect(at.take - at.live).toBeLessThan(10); });
  it('半路剪了线：下一竿不从头教，直接到 BREAK 与大影子', () => { const a = play(follow(), 400, undefined, 'mahi'); expect(a.sim.state.outcome).toBe('fled'); const b = play(follow(), 400, a); expect(b.at.map((x) => x[0])).toEqual(ORDER.slice(3)); expect(b.end).toBe('broken'); });
  it('手法一直做反：第三回由幽灵的手做对，走得到头', () => { const f = follow(); const r = play((s, sim, step, t) => { const o = f(s, sim, step, t); return s.move ? { ...none(), reel: true, lean: [-(s.move.need?.[0] ?? 0), -(s.move.need?.[1] ?? 0)] } : o; }); expect(r.at.map((x) => x[0])).toEqual(ORDER); expect(r.techs.filter((x) => x === 'oppose:miss').length).toBe(2); expect(r.techs.some((x) => x.startsWith('oppose:') && !x.endsWith('miss'))).toBe(true); expect(r.end).toBe('broken'); });
});
describe('断弦之后', () => {
  it('每条鱼多露一样，次序固定', () => { const t = new Tutor(() => ({}) as UiApi); expect([0, 1, 2, 3].map((n) => t.start(false, n)?.join() ?? '*')).toEqual(['stick,reel,give,strike,line,hype', 'stick,reel,give,strike,line,hype,guard', 'stick,reel,give,strike,line,hype,guard,skills,riff', '*']); expect(LATER.length).toBe(6); });
});
describe('练习场', () => {
  it.each(Object.keys(TECH_INFO) as Tech[])('%s：陪练只出这一手，打满一轮自己收；会的人大多接得住，什么都不会也不断弦', (tech) => {
    const moves = drillMoves(tech); expect(moves.length).toBeGreaterThan(0);
    for (const plan of ['perfect', 'none'] as const) {
      const p = createProgress(newSave(7)), drill = new Drill(moves), sim = createFight({ fish: makeFish(partner(moves[0]!), new Rng(5), { region: 'sunny', mood: null }), loadout: p.loadout([]), env: { time: 12, weather: 'clear', wind: 2, windDir: 0, rain: 0, wave: 0.4, fog: 0 }, region: 'sunny', seed: 3, boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 0, z: -14, depth: 3 }, floor: 22, skipBite: true, assist: 1, latency: 0, hints: 'full', fam: {}, known: 0, moves: [...moves, 'cut', 'dash'].map((id) => ({ id })), modules: [drill] } as unknown as FightSetup), b = bot(2, 4, { plan, skills: false }); let t = 0, seen = new Set<string>();
      for (; t < 240 && sim.state.phase !== 'done'; t += STEP) { sim.step(b(sim.state, sim.ctx)); for (const e of sim.drain()) if (e.k === 'counter') seen.add(e.tech); }
      expect(sim.state.outcome).toBe('released'); expect(drill.tries).toBe(ROUND); if (tech !== 'doubt') expect([...seen]).toEqual([tech]); if (plan === 'perfect') expect(drill.hits).toBeGreaterThanOrEqual(ROUND * 0.6);
    }
  });
});
