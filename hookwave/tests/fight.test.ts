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
import { SPECIES_MAP } from '../src/data/species';
import { SOULS } from '../src/data/souls';
import { giantModule } from '../src/sim/giants';
import { autoStrike } from '../src/ui/touch';
import type { Sim } from '../src/sim/fight/sim';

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
  it('同一个种子、同样的手，一模一样', () => { for (const s of ['heavy', 'crew', 'remix'] as const) { const L = compileLoadout(sampleBuild(s, 30)), run = () => { const log: string[] = [], p = play('fx6a', 1, 77, { setup: { loadout: L }, keep: true, each: (sim) => { if (Math.round(sim.state.t * 60) % 60 === 0) log.push([sim.state.fish.x, sim.state.fish.z, sim.state.line.tension, sim.state.line.hp].join()); } }); return JSON.stringify([log, p.r, p.ev.length]); }; expect(run()).toBe(run()); } }, 60000);
  it('慢动作：完美那一下放慢，转眼就回来，时间照实走', () => { let slow = 0, n = 0, end = 1; const p = play('fx4a', 2, 9, { each: (sim) => { n++; if (sim.state.timeScale < 0.98) slow++; end = sim.state.timeScale; expect(sim.state.timeScale).toBeGreaterThan(0.1); } }); expect(slow).toBeGreaterThan(5); expect(slow / n).toBeLessThan(0.35); expect(p.sim.state.t).toBeLessThan(n / 60 + 0.01); expect(end).toBeGreaterThan(0); });
  it('换环：上一条成了链里的一环，弦韧与劲接着用', () => { let ok = 0; for (let i = 0; i < 6; i++) { let before = -1, after = -1, n = 0; const p = play('fx3b', 2, 5 + i, { gear: 3.5, opt: { chain: 1 }, setup: { predators: (_c, r) => [makeFish('fx5b' as never, r, { region: 'sunny', big: false })] }, keep: true, each: (sim) => { const s = sim.state; if (s.phase === 'baiting') before = s.line.hp; else if (before >= 0 && after < 0 && s.chain.n > n) { after = s.line.hp; n = s.chain.n; } } }); if (p.r.links.length > 1 && p.r.outcome === 'landed') { ok++; expect(p.r.links[0]!.inst.sp).toBe('fx3b'); expect(p.r.links.at(-1)!.inst.sp).toBe('fx5b'); expect(p.ev.some((e) => e.k === 'chain')).toBe(true); expect(after).toBeLessThanOrEqual(before + 1); } } expect(ok).toBeGreaterThanOrEqual(3); }, 60000);
  it('单步开销在百分之几毫秒的量级', () => { const L = compileLoadout(sampleBuild('crew', 48)); play('fx8a', 1, 3, { setup: { loadout: L } }); const t = performance.now(); let n = 0; for (let i = 0; i < 4; i++) n += play('fx8a', 1, 20 + i, { setup: { loadout: L } }).steps; expect((performance.now() - t) / n).toBeLessThan(0.25); }, 60000); // 实测 0.02 上下，留足余量给忙碌的机器
});

/** 终审里查实过的毛病，各留一条看着它别再回来 */
describe('旧账', () => {
  const IDLE: FightInput = { lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false };
  /** 弦绷到正区、手上没招，随时可以指定它出哪一招 */
  const ready = (o: Parameters<typeof plainSetup>[3] = {}, f = fishOf('fx4b', 3), gear = 4) => { const sim = createFight(plainSetup(f, gear, 9, { skipBite: true, ...o })) as FightSimApi & Sim; for (let i = 0; i < 90; i++) { sim.ai.next = 999; sim.step({ ...IDLE, reel: sim.state.line.tension < 0.6 }); } sim.drain(); return sim; };
  /** 一招从前兆演到出结果，返回评价；手由 hand 给 */
  const act = (sim: FightSimApi & Sim, id: string, hand: (sim: FightSimApi) => FightInput) => { sim.startMove(id); for (let n = 0; n < 1500 && sim.state.phase === 'fight'; n++) { sim.ai.next = 999; sim.step(hand(sim)); if (!sim.state.move || sim.state.move.phase === 'end') break; } return sim.state.move?.grade; };

  it('拆中要出反制伤，完美比化解疼', () => { const by = (plan: 'perfect' | 'good') => { let v = 0; for (let s = 1; s <= 4; s++) v += play('fx5b', 2, s, { opt: { plan, skills: false } }).r.damageBySrc.counter ?? 0; return v; }; const a = by('perfect'), b = by('good'); expect(b).toBeGreaterThan(0); expect(a).toBeGreaterThan(b); });
  it('虚：满弦那一截真的软下来', () => { const top = (weak: boolean) => { const sim = ready(), b = bot(2, 4, { plan: 'none', skills: false }); let m = 0; act(sim, 'dive', () => { if (weak) sim.ctx.status('weak', 5); m = Math.max(m, sim.state.line.tension); return b(sim.state, sim.ctx); }); return m; }; const a = top(false); expect(a).toBeGreaterThan(1); expect(top(true)).toBeLessThan(a - 0.03); });
  it('贴底、结霜愣着不动：吃亏，但一招磨不断一根好弦', () => {
    for (const [sp, id, gear] of [['ironsnail', 'suction', 2], ['snapturtle', 'suction', 3], ['stonefish', 'suction', 3], ['icefish', 'frostline', 3]] as const) for (let s = 1; s <= 3; s++) { const S = SPECIES.find((x) => x.id === sp)!, sim = ready({}, makeFish(S, new Rng(s), { region: S.regions[0]!, big: false, gold: false, mood: null }), gear), h = sim.state.line.hp; expect(act(sim, id, () => IDLE), sp).toBe('miss'); expect(sim.state.line.hp, sp).toBeGreaterThan(h * 0.4); expect(sim.state.line.hp, sp).toBeLessThan(h); }
  });
  it('慢弦、判定窗口对每一种手法都有用', () => {
    const rank = { miss: 0, good: 1, perfect: 2 }, gain: Record<string, number> = {};
    for (const id of ['headshake', 'cut', 'roll', 'ink', 'suction', 'counterlure']) for (let s = 1; s <= 10; s++) {
      const go = (assist: number) => { const sim = ready({ assist }), b = bot(s % 2, s, { skills: false, cfg: { react: 0.25 } }), late = (s % 5) * (id === 'ink' ? 0.8 : 0.35); return rank[act(sim, id, (q) => { const o = b(q.state, q.ctx), m = q.state.move; return m?.phase === 'act' && m.t < late ? (id === 'counterlure' ? { ...IDLE, reel: m.t < late * 0.3 } : IDLE) : o; }) ?? 'miss']; };
      gain[id] = (gain[id] ?? 0) + go(1.8) - go(1);
    }
    for (const id in gain) expect(gain[id], id).toBeGreaterThan(0);
  });
  it('长按代替连点：诈死等到它蹬那一下才顿，留饵时张口也替你顿', () => {
    const sim = ready(), b = bot(2, 3, { plan: 'perfect', skills: false }), mem = { last: -9 }; expect(act(sim, 'feign', (q) => ({ ...b(q.state, q.ctx), strike: autoStrike(q.state, true, mem) }))).not.toBe('miss');
    const p = { gape: 0.3 }, s = { phase: 'baiting', t: 5, chain: { predators: [p] } } as unknown as FightSimApi['state']; expect(autoStrike(s, true, { last: -9 })).toBe(false); p.gape = 0.55; expect(autoStrike(s, true, { last: -9 })).toBe(true); expect(autoStrike(s, false, { last: -9 })).toBe(false);
  });
  it('解了麻手，手就真能动', () => { const sim = ready(); sim.ail('numb'); sim.step({ ...IDLE, reel: true }); expect(sim.inp.reel).toBe(false); sim.unbuff('numb'); sim.step({ ...IDLE, reel: true }); sim.step({ ...IDLE, reel: true }); expect(sim.inp.reel).toBe(true); });
  it('弦将断时写了回多少就回多少，平日的回弦才打折', () => { const sim = ready(); sim.state.line.hp = 1; sim.heal(56, 'a', true); expect(sim.state.line.hp).toBeCloseTo(Math.min(57, sim.state.line.hpMax)); sim.state.line.hp = 1; sim.heal(40, 'b'); expect(sim.state.line.hp).toBeCloseTo(1 + 14 + 26 * 0.3); });
  it('第一次碰上假字，教的是「疑」，不是那个假手法', () => { let n = 0; for (let s = 1; s <= 6; s++) { const known = MOVES.map((m) => m.tech).filter((t) => t !== 'doubt'), sim = ready({ taught: new Set(known.filter((t, i) => i % 2 === s % 2)) }); sim.startMove('falsecue'); for (const e of sim.drain()) if (e.k === 'teach') { n++; expect(e.tech).toBe('doubt'); } } expect(n).toBeGreaterThan(0); });
  it('字早早露面（全示），手快照样抢得到先机', () => { const sim = ready({ hints: 'full' }), b = bot(2, 1, { plan: 'perfect', skills: false, cfg: { react: 0.05, early: 1 } }); sim.startMove('cut'); let early = false; for (let i = 0; i < 90; i++) { sim.ai.next = 999; sim.step(b(sim.state, sim.ctx)); early ||= !!sim.state.move?.early; } expect(early).toBe(true); });
  it('以让代解：看见它来了再放才算，一路按住放不算', () => {
    const L = compileLoadout(sampleBuild('flow', 30)); if (!L.passives.some((p) => p.def.id === 'ls.yirang')) return expect.fail('样板流水没点以让代解');
    const go = (lazy: boolean) => act(ready({ loadout: L }), 'dive', (q) => { const m = q.state.move; return { ...IDLE, give: lazy || (m?.phase === 'tell' ? m.t > m.tell * 0.5 : true) }; }); expect(go(true)).toBe('miss'); expect(go(false)).not.toBe('miss');
  });
  it('之字：上风里每拆中一招都有赚头', () => { const L = compileLoadout(sampleBuild('drift', 30)), sim = ready({ loadout: L }), b = bot(2, 2, { plan: 'perfect', skills: false }); sim.addBuff('cf.zhi', '之字', 60, {}); act(sim, 'cut', (q) => b(q.state, q.ctx)); expect(sim.result().damageBySrc['cf.qiangshang'] ?? 0).toBeGreaterThan(0); });
  it('冰面：十秒里连着跃两回，两回都撞在冰上，第二回力气减半', () => {
    const L = compileLoadout(sampleBuild('frost', 30)), sim = ready({ loadout: L }), hit: number[] = [], raw = sim.damage.bind(sim); sim.addBuff('st.bing', '冰封', 60, {}); // 看下手的力道：寒层越叠越疼，最后的伤数不好比
    sim.damage = (x, src, ...o) => { if (src === 'st.bingfeng') hit.push(x); return raw(x, src, ...o); };
    for (let k = 0; k < 2; k++) { let up = -9; act(sim, 'leap', () => { up = Math.max(up, sim.state.fish.y); return IDLE; }); expect(sim.state.move).toBeUndefined(); expect(up).toBeLessThan(0.6); for (let i = 0; i < 100; i++) { sim.ai.next = 999; sim.step({ ...IDLE, reel: sim.state.line.tension < 0.6 }); } }
    expect(hit).toHaveLength(2); expect(hit[1]).toBeCloseTo(hit[0]! / 2);
  });
  it('枯骨拖不成不死身，以彼之道不会替你打完整场', () => {
    const bone = ready({ loadout: { ...compileLoadout(sampleBuild('heavy', 30)), passives: [{ def: SOULS.fossilfish!, lv: 3 }] } }); bone.state.jin = 100; bone.state.line.hp = bone.state.line.hpMax * 0.2; bone.wasLow = false; bone.hurt(1, 'miss'); let on = 0; const mem = () => (bone.ctxs as unknown as { views: { id: string; mem: Record<string, number> }[] }).views.find((v) => v.id === 'soul:fossilfish')!.mem; for (let i = 0; i < 60 * 60; i++) { bone.ai.next = 999; bone.state.jin = Math.min(100, bone.state.jin + 5 / 60); bone.step({ ...IDLE, reel: bone.state.line.tension < 0.6 }); if ((mem().on ?? 0) > 0) on++; } expect(on / 60).toBeGreaterThan(11); expect(on / 60).toBeLessThan(30);
    const ways = ready({ loadout: { ...compileLoadout(sampleBuild('heavy', 30)), passives: [{ def: SOULS.feedback!, lv: 3 }] } }), g: string[] = []; for (let k = 0; k < 3; k++) { ways.state.line.hp = 100; ways.state.fish.stamina = ways.state.fish.staminaMax; ways.state.fish.posture = ways.state.fish.postureMax; g.push(act(ways, 'dive', () => IDLE) ?? '-'); for (let i = 0; i < 60 * 9; i++) { ways.ai.next = 999; ways.step({ ...IDLE, reel: ways.state.line.tension < 0.6 }); } } expect(g).toEqual(['miss', 'perfect', 'miss']);
  });
  it('天物面前，满级也不能只按住收线', () => {
    for (const id of ['lighthouse', 'whiteout', 'caldera']) { const sp = SPECIES_MAP.get(id)!, L = compileLoadout(sampleBuild('heavy', 60, { souls: false })), sim = createFight(plainSetup(makeFish(sp, new Rng(1), { region: sp.regions[0]!, big: false, gold: false, mood: null }), 0, 1, { loadout: L, skipBite: true, region: sp.regions[0]!, modules: [giantModule(id)!] })); for (let i = 0; i < 60 * 600 && sim.state.phase !== 'done'; i++) sim.step((sim.state.giant?.d.release ?? 0) > 0 ? { ...IDLE, give: true } : { ...IDLE, reel: true }); expect(sim.state.outcome, id).toBe('snapped'); }
  }, 60000);
});
