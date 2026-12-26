// 天物乙组：星罗、玄英、鲲、鹏。机器人能打完、时长与胜率在带里、检查点接得上、收尾拍点准。
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SPECIES_MAP } from '../src/data/species';
import type { FightEvent, FightResult } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight/index';
import { giantModule } from '../src/sim/giants/index';
import { FIN, ITEMS, KUN } from '../src/sim/giants/atlas';
import { PENG } from '../src/sim/giants/crescendo';

type G = Extract<FightEvent, { k: 'giant' }>;
interface Run { r: FightResult; ev: (G & { t: number })[]; hp: number; bad: number; drift: number }
/** 打一局。放手段松开一切，和真人被提示「放」之后一样 */
function fight(id: string, lv: number, seed: number, o: { phase?: number; hold?: boolean; max?: number; dt?: (i: number) => boolean } = {}): Run {
  const sp = SPECIES_MAP.get(id)!, region = sp.regions[0]!, fish = makeFish(sp, new Rng(seed), { region, big: false, gold: false, mood: null });
  const sim = createFight(plainSetup(fish, sp.pow!, seed, { region, skipBite: true, modules: [giantModule(id)!], floor: 600, boat: { x: 160, z: -1060, yaw: 0 }, hook: { x: 162, z: -1082, depth: 2 }, resume: o.phase ? { phase: o.phase } : undefined })), b = bot(lv, seed * 7), ev: Run['ev'] = []; let n = 0, hp = 1, bad = 0, drift = 0;
  while (sim.state.phase !== 'done' && n++ < 60 * (o.max ?? 1300)) {
    const i = b(sim.state, sim.ctx), d = sim.state.giant!.d; if ((d.release ?? 0) > 0) Object.assign(i, { reel: !!o.hold, give: false, strike: false, lean: [0, 0] });
    sim.step(i); const s = sim.state; hp = Math.min(hp, s.line.hp / s.line.hpMax); if (id === 'atlas') drift = Math.max(drift, Math.hypot(s.boat.x - KUN.x, s.boat.z - KUN.z));
    for (const v of [s.fish.x, s.fish.y, s.fish.z, s.boat.x, s.boat.z, s.boat.yaw, s.line.tension, ...Object.values(d)]) if (!Number.isFinite(v)) bad++;
    for (const e of sim.drain()) if (e.k === 'giant') ev.push({ ...e, t: s.t });
  }
  return { r: sim.result(), ev, hp, bad, drift };
}
const has = (r: Run, what: string) => r.ev.some((e) => e.what === what), won = (r: Run) => r.r.outcome === 'released';

describe('星罗与玄英', () => {
  for (const [id, lo, hi] of [['nebula', 6, 12], ['whiteout', 6, 12]] as const) it(`${id}：中等手法多半能成，时长合适`, () => {
    const R = Array.from({ length: 14 }, (_, i) => fight(id, 1, 31 + i * 23)), w = R.filter(won), T = w.map((x) => x.r.time / 60).sort((a, b) => a - b); expect(R.every((x) => x.bad === 0)).toBe(true);
    expect(w.length / R.length).toBeGreaterThanOrEqual(0.5); expect(T[T.length >> 1]!).toBeGreaterThan(lo); expect(T[T.length >> 1]!).toBeLessThan(hi);
    for (const r of w) { expect(r.ev.filter((e) => e.what === 'phase').map((e) => e.v)).toEqual([1, 2, 3]); expect(has(r, 'release_ready') && has(r, 'release')).toBe(true); } for (const r of R) if (!won(r)) expect(r.r.phase).toBeGreaterThanOrEqual(1);
  });
  it('高手稳成；从检查点接着打不必重头来', () => { for (const id of ['nebula', 'whiteout']) { expect(won(fight(id, 2, 5))).toBe(true); const r = fight(id, 2, 9, { phase: 3 }); expect(won(r)).toBe(true); expect(r.ev[0]).toMatchObject({ what: 'phase', v: 3 }); expect(r.r.time / 60).toBeLessThan(5); } });
  it('星星一颗颗亮，三幅星图都连上；冰崖会塌，眼睛会转过来', () => { const a = fight('nebula', 2, 5); expect(a.ev.filter((e) => e.what === 'figure').map((e) => e.v)).toEqual([1, 2, 3]); expect(a.ev.filter((e) => e.what === 'star').length).toBe(14); const b = fight('whiteout', 2, 5); for (const w of ['drift', 'crack', 'calve', 'hush', 'eye', 'heave', 'turn', 'breath']) expect(has(b, w), w).toBe(true); });
});

describe('鲲', () => {
  it('六段走完，八样东西各用一次，人始终钉在灯塔上', () => {
    const r = fight('atlas', 2, 11); expect(won(r)).toBe(true); expect(r.bad).toBe(0); expect(r.drift).toBeLessThan(0.6); expect(r.ev.filter((e) => e.what === 'phase').map((e) => e.v)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.ev.filter((e) => e.what === 'item').map((e) => e.v)).toEqual(ITEMS.map((_, i) => i)); expect(r.r.phase).toBe(6);
    const at = (w: string) => r.ev.find((e) => e.what === w)!.t, t0 = at('release'); for (const w of ['leap', 'rush', 'breach', 'apex', 'wings', 'sky'] as const) expect(Math.abs(at(w) - t0 - FIN[w]), w).toBeLessThan(1.5); // 字幕与配乐都对着这些拍点
  });
  it('中等手法：胜率略宽，十来分钟', () => { const R = Array.from({ length: 10 }, (_, i) => fight('atlas', 1, 41 + i * 23)), w = R.filter(won), T = w.map((x) => x.r.time / 60).sort((a, b) => a - b); expect(w.length).toBeGreaterThanOrEqual(6); expect(T[T.length >> 1]!).toBeGreaterThan(11); expect(T[T.length >> 1]!).toBeLessThan(16); }, 120000);
  it('不放手，它就一直等着，不会输也不会走', () => { const r = fight('atlas', 2, 11, { phase: 5, hold: true, max: 400 }); expect(has(r, 'release_ready')).toBe(true); expect(has(r, 'release')).toBe(false); expect(r.ev.filter((e) => e.what === 'waiting').length).toBeGreaterThan(2); expect(r.hp).toBeGreaterThan(0); });
});

describe('鹏', () => {
  it('不会输：乱打也能飞到头，八片海依次从身下过去', () => {
    for (const lv of [0, 1, 2]) { const r = fight('crescendo', lv, 3 + lv); expect(won(r)).toBe(true); expect(r.hp).toBe(1); expect(r.bad).toBe(0); expect(r.r.time / 60).toBeGreaterThan(4.5); expect(r.r.time / 60).toBeLessThan(9); expect(r.ev.filter((e) => e.what === 'sea').map((e) => e.v)).toEqual(PENG.seas.map((_, i) => i)); expect(has(r, 'smoke')).toBe(true); }
  });
});
