// 搏鱼模拟的验收线（DESIGN §2.7）：招招有解、解了不亏、乱来不赚、打多久说了算、怎么折腾都不坏。
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SCHOOLS } from '../src/core/types';
import { MOVES } from '../src/data/moves';
import { SPECIES } from '../src/data/species';
import { compileLoadout, sampleBuild } from '../src/sim/build';
import { TTK, type FightInput, type FightSimApi } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight/index';
import { FIX, fishOf, median, play } from './fight.fixture';

/** 让它使出指定的一招，按固定的打法应对，量弦韧与脱钩的净变化 */
function drill(id: string, plan: 'perfect' | 'none', seed: number) {
  const f = fishOf('fx5b', seed), sim = createFight(plainSetup(f, 5, seed * 31 + 5, { skipBite: true, hints: 'full' })), hand = bot(2, seed, { plan, skills: false, cfg: { react: plan === 'none' ? 0.1 : 0.05, early: 0 } }), idle = bot(2, seed, { skills: false }); let n = 0;
  for (let q = 0; q < 70; q++) sim.step(idle(sim.state, sim.ctx)); while ((sim.state.move || !sim.startMove(id)) && n++ < 900) sim.step(idle(sim.state, sim.ctx));
  const hp = sim.state.line.hp; sim.state.line.hook = 30; n = 0; while (sim.state.move && sim.state.move.phase !== 'end' && n++ < 1200) sim.step(hand(sim.state, sim.ctx));
  return { hurt: hp - sim.state.line.hp, hook: sim.state.line.hook - 30, grade: sim.state.move?.grade ?? 'perfect' };
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('每一招', () => {
  it('照标准正解来：不伤弦，钩也不会更松', () => { for (const m of MOVES) { const R = [1, 2, 3, 4].map((s) => drill(m.id, 'perfect', s)); expect(R.every((r) => r.grade !== 'miss'), m.id).toBe(true); expect(avg(R.map((r) => r.hurt)), m.id).toBeLessThan(0.6); expect(avg(R.map((r) => r.hook)), m.id).toBeLessThanOrEqual(0); } }, 120000);
  it('完全不应对：判失手，弦要吃苦头，但一次要不了命', () => { for (const m of MOVES) { const R = [1, 2, 3].map((s) => drill(m.id, 'none', s)), h = avg(R.map((r) => r.hurt)); expect(R.every((r) => r.grade === 'miss'), m.id).toBe(true); expect(h, m.id).toBeGreaterThan(5); expect(h, m.id).toBeLessThan(60); } }, 120000);
});

describe('打多久', () => {
  for (let t = 1; t <= 8; t++) it(`${t} 级：装备相当时，中等手 0.85~1.2 倍标准时长，越熟越快`, () => {
    const run = (lv: number) => { const R: number[] = []; let n = 0; for (const s of FIX) if (s.tier === t) for (let i = 0; i < 8; i++) { const { r } = play(s.id, lv, 100 + i * 37); n++; if (r.outcome === 'landed') R.push(r.time / TTK[t]!); } return { m: median(R), win: R.length / n }; }, [a, b, c] = [run(0), run(1), run(2)];
    expect(b.m).toBeGreaterThan(0.85); expect(b.m).toBeLessThan(1.2); if (a.win > 0) expect(a.m).toBeLessThan(1.5); expect(c.win).toBeGreaterThan(0.95); expect(c.m).toBeLessThan(b.m);
    // 一级鱼标准十秒，咬钩与起鱼就占五秒，高手没有多少可快的；四级起才量得出功夫
    if (t >= 4) expect(c.m).toBeLessThan(0.82); if (t <= 6) expect(b.win).toBeGreaterThan(0.8);
  }, 180000);
});

describe('不占便宜', () => {
  it('没事连着顿竿：不会更快，弦更伤', () => {
    const run = (spam: boolean) => { const T: number[] = [], H: number[] = []; for (const id of ['fx3a', 'fx5b', 'fx6b']) for (let i = 0; i < 6; i++) { const seed = 11 + i * 29, sim = createFight(plainSetup(fishOf(id, seed), +id[2]!, seed, { skipBite: true })), b = bot(1, seed); let n = 0, low = 1; while (sim.state.phase !== 'done' && n++ < 60 * 400) { const o = b(sim.state, sim.ctx); if (spam && sim.state.phase === 'fight' && !sim.state.move && n % 9 === 0) o.strike = true; sim.step(o); low = Math.min(low, sim.state.line.hp / sim.state.line.hpMax); } const r = sim.result(); T.push(r.outcome === 'landed' ? r.time / TTK[+id[2]!]! : 2); H.push(low); } return { t: avg(T), h: avg(H) }; }, a = run(false), b = run(true);
    expect(b.t).toBeGreaterThan(a.t * 0.98); expect(b.h).toBeLessThan(a.h + 0.02);
  }, 120000);
  it('被拖着跑时外力再拉，鱼也不会被甩成炮弹', () => { for (let s = 1; s <= 4; s++) { let top = 0; play('fx5a', 1, s, { each: (sim) => { if (sim.state.phase !== 'fight') return; if (Math.floor(sim.state.t * 60) % 40 === 0) sim.ctx.pull(3); const f = sim.state.fish; top = Math.max(top, Math.hypot(f.vx, f.vz)); } }); expect(top).toBeLessThan(45); } });
});

describe('结实', () => {
  const finite = (sim: FightSimApi, at: string) => { const s = sim.state; for (const v of [s.fish.x, s.fish.y, s.fish.z, s.fish.vx, s.fish.vy, s.fish.vz, s.fish.yaw, s.fish.stamina, s.fish.posture, s.boat.x, s.boat.z, s.boat.yaw, s.line.tension, s.line.hp, s.line.hook, s.line.dist, s.jin, s.quality, s.viewYaw]) if (!Number.isFinite(v)) throw new Error(`${at} 出现 ${v}`); };
  it('随机乱按 200 局，不抛错、不出 NaN', () => {
    const rng = new Rng(20260), all = SPECIES.filter((s) => s.tier <= 8), L = SCHOOLS.flatMap((s) => [9, 26, 48].map((lv) => compileLoadout(sampleBuild(s, lv)))); let done = 0;
    for (let g = 0; g < 200; g++) {
      const sp = rng.pick(all), region = sp.regions[0]!, f = makeFish(sp, rng, { region }), sim = createFight({ ...plainSetup(f, f.pow, g, { region, floor: rng.range(1.5, 120), skipBite: rng.chance(0.5), predators: (_c, r) => [makeFish(r.pick(all), r, { region }), makeFish(r.pick(all), r, { region })], obstacles: (x, z) => (g % 3 ? [] : [{ x: x + 6, z: z + 3, r: 2, h: 2, kind: 'reef' } as never]) }), ...(rng.chance(0.7) ? { loadout: rng.pick(L) } : {}) });
      const o: FightInput = { lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false };
      for (let i = 0; i < 60 * 30 && sim.state.phase !== 'done'; i++) { if (i % 7 === 0) { if (rng.chance(0.3)) o.lean = [rng.range(-1.5, 1.5), rng.range(-1.5, 1.5)]; if (rng.chance(0.2)) o.reel = rng.chance(0.6); if (rng.chance(0.2)) o.give = rng.chance(0.3); if (rng.chance(0.1)) o.bait = rng.chance(0.5); } o.strike = rng.chance(0.08); o.strikeAge = rng.range(0, 0.1); o.skill = (rng.chance(0.03) ? rng.int(1, 5) : 0) as FightInput['skill']; sim.step(o); if (i % 5 === 0) finite(sim, `${sp.id} 第 ${g} 局`); } sim.drain(); if (sim.state.phase === 'done') { done++; finite(sim, sp.id); expect(Number.isFinite(sim.result().time)).toBe(true); }
    } expect(done).toBeGreaterThan(20);
  }, 180000);
  it('同一个种子、同样的手，一模一样', () => { for (const s of ['bengshan', 'bailin', 'zhiyin'] as const) { const L = compileLoadout(sampleBuild(s, 30)), run = () => { const log: string[] = [], p = play('fx6a', 1, 77, { setup: { loadout: L }, keep: true, each: (sim) => { if (Math.round(sim.state.t * 60) % 60 === 0) log.push([sim.state.fish.x, sim.state.fish.z, sim.state.line.tension, sim.state.line.hp].join()); } }); return JSON.stringify([log, p.r, p.ev.length]); }; expect(run()).toBe(run()); } }, 60000);
  it('慢动作：完美那一下放慢，转眼就回来，时间照实走', () => { let slow = 0, n = 0, end = 1; const p = play('fx4a', 2, 9, { each: (sim) => { n++; if (sim.state.timeScale < 0.98) slow++; end = sim.state.timeScale; expect(sim.state.timeScale).toBeGreaterThan(0.1); } }); expect(slow).toBeGreaterThan(5); expect(slow / n).toBeLessThan(0.35); expect(p.sim.state.t).toBeLessThan(n / 60 + 0.01); expect(end).toBeGreaterThan(0); });
  it('换环：上一条成了链里的一环，弦韧与劲接着用', () => { let ok = 0; for (let i = 0; i < 6; i++) { let before = -1, after = -1, n = 0; const p = play('fx3b', 2, 5 + i, { gear: 3.5, opt: { chain: 1 }, setup: { predators: (_c, r) => [makeFish('fx5b' as never, r, { region: 'qingluo', big: false })] }, keep: true, each: (sim) => { const s = sim.state; if (s.phase === 'baiting') before = s.line.hp; else if (before >= 0 && after < 0 && s.chain.n > n) { after = s.line.hp; n = s.chain.n; } } }); if (p.r.links.length > 1 && p.r.outcome === 'landed') { ok++; expect(p.r.links[0]!.inst.sp).toBe('fx3b'); expect(p.r.links.at(-1)!.inst.sp).toBe('fx5b'); expect(p.ev.some((e) => e.k === 'chain')).toBe(true); expect(after).toBeLessThanOrEqual(before + 1); } } expect(ok).toBeGreaterThanOrEqual(3); }, 60000);
  it('单步开销在百分之几毫秒的量级', () => { const L = compileLoadout(sampleBuild('bailin', 48)); play('fx8a', 1, 3, { setup: { loadout: L } }); const t = performance.now(); let n = 0; for (let i = 0; i < 4; i++) n += play('fx8a', 1, 20 + i, { setup: { loadout: L } }).steps; expect((performance.now() - t) / n).toBeLessThan(0.25); }, 60000); // 实测 0.02 上下，留足余量给忙碌的机器
});
