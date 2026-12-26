// 天物甲组：负屿、熔脊、灯塔、应龙。机器人能打完、胜率与时长在带里、检查点接得上、收尾是放手。
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SPECIES_MAP } from '../src/data/species';
import type { FightEvent, FightResult } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight/index';
import { giantModule } from '../src/sim/giants/index';
import { FUYU, fuyuLane } from '../src/sim/giants/mossback';
import { YINGLONG, yinglongSpine, yinglongTrack } from '../src/sim/giants/longwave';

type G = Extract<FightEvent, { k: 'giant' }>;
interface Run { r: FightResult; ev: (G & { t: number })[]; bad: number; jump: number }
const IDS = ['mossback', 'caldera', 'lighthouse', 'longwave'] as const;
function fight(id: string, lv: number, seed: number, phase?: number): Run {
  const sp = SPECIES_MAP.get(id)!, region = sp.regions[0]!, fish = makeFish(sp, new Rng(seed), { region, big: false, gold: false, mood: null });
  const sim = createFight(plainSetup(fish, fish.pow, seed, { region, skipBite: true, modules: [giantModule(id)!], resume: phase ? { phase } : undefined })), b = bot(lv, seed * 7 + 3), ev: Run['ev'] = []; let n = 0, bad = 0, jump = 0, bx = sim.state.boat.x, bz = sim.state.boat.z;
  while (sim.state.phase !== 'done' && n++ < 60 * 1300) {
    sim.step(b(sim.state, sim.ctx)); const s = sim.state; for (const v of [s.fish.x, s.fish.y, s.fish.z, s.boat.x, s.boat.z, s.boat.yaw, s.line.tension, ...Object.values(s.giant!.d)]) if (!Number.isFinite(v)) bad++;
    jump = Math.max(jump, Math.hypot(s.boat.x - bx, s.boat.z - bz)); bx = s.boat.x; bz = s.boat.z; for (const e of sim.drain()) if (e.k === 'giant') ev.push({ ...e, t: s.t });
  }
  return { r: sim.result(), ev, bad, jump };
}
const has = (r: Run, w: string) => r.ev.some((e) => e.what === w), won = (r: Run) => r.r.outcome === 'released';
/** 每条自己的招牌事件，字幕、配乐与特效都靠它们 */
const SIGN: Record<string, string[]> = { mossback: ['chain', 'birds', 'unwrap', 'free', 'move', 'snap_chain', 'surface', 'lift', 'falls', 'slam', 'gate', 'eye'], caldera: ['inhale', 'exhale', 'burp', 'eruption_warn', 'eruption', 'gate', 'surface', 'roar'], lighthouse: ['lamp_on', 'lamp_off', 'found', 'breath', 'maw', 'tooth', 'lanterns', 'flash', 'hail', 'reply'], longwave: ['surface', 'roar', 'arch', 'knot', 'loosen', 'untie', 'bolt', 'eye', 'calm', 'beard', 'leap'] };

describe('天物甲组', () => {
  for (const id of IDS) {
    it(`${id}：高手走完三段，最后是放手`, () => {
      const r = fight(id, 2, 5); expect(won(r)).toBe(true); expect(r.bad).toBe(0); expect(r.jump).toBeLessThan(1); expect(r.r.phase).toBe(3); expect(r.ev.filter((e) => e.what === 'phase').map((e) => e.v)).toEqual([1, 2, 3]); for (const w of [...SIGN[id]!, 'part', 'release_ready', 'release']) expect(has(r, w), w).toBe(true); expect(r.r.time / 60).toBeGreaterThan(5); expect(r.r.time / 60).toBeLessThan(12);
    }, 60000);
    it(`${id}：中等手法打得过，也不白给`, () => {
      const R = Array.from({ length: 12 }, (_, i) => fight(id, 1, 11 + i * 17)), w = R.filter(won), T = w.map((x) => x.r.time / 60).sort((a, b) => a - b); expect(R.every((x) => !x.bad)).toBe(true); expect(w.length).toBeGreaterThanOrEqual(5); expect(T[T.length >> 1]!).toBeGreaterThan(6); expect(T[T.length >> 1]!).toBeLessThan(12);
      for (const x of R) if (!won(x)) { expect(x.r.phase).toBeGreaterThanOrEqual(1); expect(x.r.phase).toBeLessThanOrEqual(3); }
    }, 120000);
    it(`${id}：从检查点接着打`, () => { for (const p of [2, 3]) { const r = fight(id, 2, 9, p); expect(r.ev[0]).toMatchObject({ what: 'phase', v: p }); expect(won(r)).toBe(true); expect(r.r.time / 60).toBeLessThan(p === 3 ? 6 : 9); } }, 60000);
  }
  it('负屿的水道两边都有石头，中间留得下一条船', () => { const L = fuyuLane(); for (const q of L) { let m = 1e9; for (let i = 1; i < FUYU.lane.length; i++) { const [ax, az] = FUYU.lane[i - 1]!, [bx, bz] = FUYU.lane[i]!, dx = bx - ax, dz = bz - az, k = Math.min(1, Math.max(0, ((q.x - ax) * dx + (q.z - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(q.x - ax - dx * k, q.z - az - dz * k)); } expect(m - q.r).toBeGreaterThan(5); } });
  it('应龙的身子是连着的，桥洞过得去', () => {
    const d: Record<string, number> = { rs: 1, ra: 0.4, rx: 30, rz: -80, adv: 3.45, byaw: 0.3, bx: 10, bz: 20 }, a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    for (const mix of [0, 0.5, 1, 1.5, 2, 2.5, 3]) { d.mix = mix; d.leap = 0.5; for (let i = 1; i <= 300; i++) { yinglongSpine(d, (i - 1) / 300, a); yinglongSpine(d, i / 300, b); expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(20); } }
    d.mix = 0; for (const g of [1, 2, 3]) { yinglongTrack(d, g, a); let top = 0; for (let i = 0; i <= 600; i++) { yinglongSpine(d, i / 600, b); if (Math.hypot(b.x - a.x, b.z - a.z) < 9) top = Math.max(top, b.y); } expect(top - YINGLONG.tall / 2).toBeGreaterThan(30); }
  });
});
