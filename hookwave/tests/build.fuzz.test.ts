// 构筑的耐折腾测试：随机 300 套合法方案各打 20 秒；得势与失势；机器人能把每派打成形。
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SCHOOLS, type GearSlot, type SpeciesId, type Tier } from '../src/core/types';
import { pointsAt } from '../src/data/ids';
import { MOVE_MAP } from '../src/data/moves';
import { SCHOOL_PACKS } from '../src/data/schools';
import { SPECIES } from '../src/data/species';
import { NODES, compileLoadout, learnReason, lordsAt, registry, sampleBuild, usedPoints, validatePreset, type Preset } from '../src/sim/build';
import type { CompanionInst } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight';
import { fishOf } from './fight.fixture';

const nodes = [...NODES.values()], souls = [...registry.souls.keys()], bonds = [...registry.bonds.keys()], fish = SPECIES.filter((s) => s.tier <= 8);
const gearBy = (s: GearSlot) => [...registry.gear.values()].filter((g) => g.slot === s).map((g) => g.id), GEARS = { rod: gearBy('rod'), reel: gearBy('reel'), line: gearBy('line'), hook: gearBy('hook') };
/** 随手乱点出来的合法方案：一到三派，谱点花光，栏位乱塞 */
function scramble(rng: Rng, level: number): Preset {
  const own = rng.shuffle([...SCHOOLS]).slice(0, rng.int(1, 3)), n: Record<string, number> = {}, total = pointsAt(level, lordsAt(level)), pool = nodes.filter((d) => own.includes(d.school));
  for (let i = 0; i < 600 && usedPoints(n) < total; i++) { const d = rng.pick(pool); if (learnReason(n, d.id, total)) continue; const v = (n[d.id] ?? 0) + 1; n[d.id] = d.kind === 'active' && v === 3 && rng.chance(0.5) ? 4 : v; }
  const have = Object.keys(n), of = (k: string) => rng.shuffle(have.filter((x) => NODES.get(x)!.kind === k)), pick6 = rng.shuffle([...souls]).slice(0, 6);
  const p: Preset = { name: 'Scramble', gear: { rod: rng.pick(GEARS.rod), reel: rng.pick(GEARS.reel), line: rng.pick(GEARS.line), hook: rng.pick(GEARS.hook) }, bait: rng.pick([...registry.baits.keys()]), actives: [0, 1, 2, 3].map((i) => of('active')[i] ?? null), ult: of('ult')[0] ?? null, hearts: [of('heart')[0] ?? null, of('heart')[1] ?? null], souls: pick6, companions: ['a', 'b', 'c'], bond: null, nodes: n };
  for (const b of rng.shuffle([...bonds])) { const q = validatePreset({ ...p, bond: b }, level).preset; if (q.bond) { p.bond = b; break; } } return validatePreset(p, level).preset;
}

describe('乱点的构筑', () => {
  it('300 套随机方案各跑 20 秒：不抛错、没有 NaN、伤害不飞上天', () => {
    const rng = new Rng(3000), used = new Set<string>(); let peak = 0;
    for (let i = 0; i < 300; i++) {
      const level = rng.int(6, 60), mates: CompanionInst[] = ['a', 'b', 'c'].map((uid) => { const s = rng.pick(fish); return { uid, sp: s.id as SpeciesId, clan: s.clan, tier: s.tier as Tier, lv: rng.int(1, 12) }; }), p = scramble(rng, level), rank = rng.int(1, 3) as 1 | 2 | 3;
      const L = compileLoadout({ preset: p, level, plus: {}, soulRank: () => rank, companions: mates.filter((m) => p.companions.includes(m.uid)), ...(rng.chance(0.15) ? { uncapped: true } : {}) }); for (const x of L.passives) used.add(x.def.id); for (const x of L.actives) used.add(x.def.id); if (L.ult) used.add(L.ult.def.id);
      for (const [k, v] of Object.entries(L.stats)) if (!Number.isFinite(v)) throw new Error(`第 ${i} 套面板 ${k}=${v}`);
      const sp = rng.pick(fish), region = sp.regions[0]!, f = makeFish(sp, rng, { region }); f.pow = L.gear; const sim = createFight({ ...plainSetup(f, L.gear, i, { region, skipBite: true }), loadout: L }), b = bot(rng.int(0, 2), i * 3 + 1), from = sim.state.fish.staminaMax; sim.ctx.jin(60);
      for (let n = 0; n < 60 * 20 && sim.state.phase !== 'done'; n++) { sim.step(b(sim.state, sim.ctx)); const s = sim.state; if (n % 12 === 0) for (const v of [s.fish.x, s.fish.y, s.fish.z, s.fish.stamina, s.fish.posture, s.line.tension, s.line.hp, s.jin, s.boat.x, s.boat.z]) if (!Number.isFinite(v)) throw new Error(`第 ${i} 套 ${JSON.stringify(p.nodes)} 魄 ${p.souls} 对 ${sp.id}：${v}`); if (s.fish.staminaMax === from) peak = Math.max(peak, 1 - s.fish.stamina / from); }
      sim.drain(); const r = sim.result(); for (const v of Object.values(r.damageBySrc)) expect(Number.isFinite(v)).toBe(true);
    }
    expect(used.size).toBeGreaterThan(300); expect(peak).toBeLessThanOrEqual(1);
  }, 180000);
});

describe('得势与失势', () => {
  const feel = (school: (typeof SCHOOLS)[number], move: string, plan: 'perfect' | 'none') => { const f = fishOf('fx5b', 3), sim = createFight({ ...plainSetup(f, 5, 41, { skipBite: true }), loadout: compileLoadout(sampleBuild(school, 26, { souls: false })) }), hand = bot(2, 3, { plan, skills: false }); let n = 0; for (let i = 0; i < 70; i++) sim.step(hand(sim.state, sim.ctx)); for (const b of [...sim.state.buffs]) if (b.id.startsWith('shi.')) sim.ctx.unbuff(b.id); while ((sim.state.move || !sim.startMove(move)) && n++ < 900) sim.step(hand(sim.state, sim.ctx)); n = 0; const seen = new Set<string>(); while (sim.state.move && sim.state.move.phase !== 'end' && n++ < 1200) { sim.step(hand(sim.state, sim.ctx)); for (const b of sim.state.buffs) seen.add(b.id); } for (let i = 0; i < 3; i++) sim.step(hand(sim.state, sim.ctx)); for (const b of sim.state.buffs) seen.add(b.id); return seen; };
  const ONE: Record<string, string> = { oppose: 'cut', give: 'dash', bow: 'leap', hoist: 'dive', pluck: 'armor', pump: 'suction', unwind: 'roll', still: 'shock', rhythm: 'pulse', tune: 'song', track: 'ink', chase: 'charge', breath: 'gulp', arc: 'wrap', steer: 'tow', doubt: 'falsecue' };
  it('八派各有顺手与别扭的手法，互不重叠，说明里写得明白', () => { for (const s of SCHOOLS) { const d = SCHOOL_PACKS[s].def; expect(d.like!.length, s).toBeGreaterThanOrEqual(2); expect(d.hate!.length, s).toBeGreaterThanOrEqual(2); expect(d.like!.some((t) => d.hate!.includes(t)), s).toBe(false); expect(d.core!.desc(1)).toMatch(/On a Roll[\s\S]*Off Beat/); expect(d.fear, s).toBeTruthy(); } });
  it('拆中顺手的招就得势，别扭的招一出来就失势', () => { expect(feel('volt', ONE.breath!, 'perfect').has('shi.up')).toBe(true); expect(feel('volt', ONE.still!, 'perfect').has('shi.down')).toBe(true); expect(feel('heavy', ONE.pump!, 'perfect').has('shi.up')).toBe(true); expect(feel('flow', ONE.chase!, 'none').has('shi.down')).toBe(true); });
  it('每派都有合适的对手，也都有头疼的对手', () => { for (const s of SCHOOLS) { const d = SCHOOL_PACKS[s].def, share = (a: readonly string[]) => fish.filter((f) => { const w = f.moves.reduce((x, m) => x + (m.w ?? 1), 0); return f.moves.reduce((x, m) => x + (a.includes(techOf(m.id)) ? (m.w ?? 1) : 0), 0) / w > 0.45; }).length; expect(share(d.like!), s + ' 顺手').toBeGreaterThanOrEqual(8); expect(share(d.hate!), s + ' 别扭').toBeGreaterThanOrEqual(8); } });
});
const techOf = (id: string) => MOVE_MAP.get(id as never)!.tech;
