// 手感样片的规则（ride/）：确定、不停、不上岸、蠢办法赢不了、每种招两侧都有解、时长、抢鱼、落点、鱼线、帧率无关。
import { describe, expect, it } from 'vitest';
import type { ActId, FishId, RideEvent, RideInput, RideState } from '../ride/api';
import { Bot } from '../ride/bot';
import { BOTS, med, play, SEAS, type Report } from '../ride/measure';
import { Ride } from '../ride/sim';
import { FISH } from '../ride/spec';

/** 直接摆出一个局面，不用一路玩过去。只碰这几个私有口子 */
interface Guts { s: RideState; ev: RideEvent[]; tick(dt: number, i: RideInput): number; bite(id: FishId, x: number, z: number, stamina: number): void; act(id: ActId, side: number): void; gap: number; wag: number; due: number; lesson: ActId[] }
const F = 1 / 60, ACTS: ActId[] = ['cut', 'run', 'leap', 'charge', 'dive'], OPEN = SEAS['开阔']!.w;
const until = (g: Guts, ok: () => boolean, inp: RideInput = { steer: 0, hold: true }, max = 1200) => { for (let i = 0; i < max && !ok(); i++) g.tick(F, inp); expect(ok(), '等不到').toBe(true); };
const start = (id: FishId, seed = 3) => { const g = new Ride(OPEN, seed) as unknown as Guts; g.bite(id, 0, -10, 1); until(g, () => g.s.phase === 'fight'); g.lesson = []; g.gap = 1e9; return g; };
/** 让机器人只对付这一招，返回这招的结局 */
const duel = (id: FishId, act: ActId, side: number, react: number, seed: number) => {
  const g = start(id, seed), bot = new Bot({ react, slip: 0, seed }); let now = 0, out = ''; for (let i = 0; i < 40; i++) g.tick(F, bot.play(g.s, F, (now += F))); g.act(act, side); g.gap = 1e9;
  while (now < 14 && !out) { g.tick(F, bot.play(g.s, F, (now += F))); for (const e of g.ev) { if (e.k === 'win' || (e.k === 'whip' && act === 'leap')) out = 'win'; else if (e.k === 'miss') out = 'miss'; } if (!out && g.s.fish?.act === 'swim') out = 'none'; } return out;
};
/** 单独打一条：从咬钩到甩出去几秒 */
const bout = (id: FishId, seed: number) => { const o = BOTS['普通人'], g = new Ride(OPEN, seed) as unknown as Guts, bot = new Bot({ ...o, seed }); g.s.tally.best.mahi = 1; g.lesson = []; g.bite(id, 0, -10, 1); for (let now = 0; now < 90; ) { g.tick(F, bot.play(g.s, F, (now += F))); if (g.ev.some((e) => e.k === 'toss')) return g.s.t; if (g.s.phase === 'lost') return NaN; } return NaN; };
const cache = new Map<string, Report[]>();
/** 同一种人在开阔海面上玩几局，几个用例共用 */
const games = (who: keyof typeof BOTS, secs = 170, seeds = who === '普通人' ? [1, 14, 27, 40] : who === '高手' ? [1, 14, 27] : [1, 14]) => { const k = who + secs; let r = cache.get(k); if (!r) cache.set(k, (r = seeds.map((s) => play('开阔', BOTS[who], secs, s)))); return r; };
const total = (rs: Report[], f: (r: Report) => number) => rs.reduce((a, r) => a + f(r), 0), long = (rs: Report[], id: FishId) => med(rs.flatMap((r) => r.dur[id]));

describe('手感', () => {
  it('压满四分之一秒内船就切过去，左右一样，松手后回正不来回晃', () => {
    // 跟一条不压的船比，才不会把鱼自己的摆动算进去
    const swing = (d: number, n: number, back = 0) => { const g = start('mahi'), b = g.s.boat; until(g, () => g.s.pt > 0.8); g.wag = 0; for (let i = 0; i < n + back; i++) g.tick(F, { steer: i < n ? d : 0, hold: true }); return b; }, off = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const still = swing(0, 15); for (const d of [-1, 1]) { const b = swing(d, 15); expect(-off(b.yaw, still.yaw) * d, '0.25 秒').toBeGreaterThan(0.6); expect(b.drift * d, '甩尾').toBeGreaterThan(0.3); expect(b.lean * d).toBeGreaterThan(0.9); const c = swing(d, 20, 40), z = swing(0, 60); expect(Math.abs(c.lean)).toBeLessThan(0.02); expect(Math.abs(c.drift), '甩尾收住了').toBeLessThan(0.3); expect(Math.abs(off(c.yaw, z.yaw)), '回正').toBeLessThan(0.6); }
  });
  it('压着哪边，鱼就被带往哪边；顺着压线凉，反着压线热', () => {
    const go = (steer: number, wag: number) => { const g = start('mahi'), f = g.s.fish!; g.wag = wag; const y0 = f.yaw; let turn = 0, was = y0; for (let i = 0; i < 110; i++) { g.tick(F, { steer, hold: true }); turn -= Math.atan2(Math.sin(f.yaw - was), Math.cos(f.yaw - was)); was = f.yaw; } return { turn, g }; };
    expect(go(1, 0).turn).toBeGreaterThan(0.6); expect(go(-1, 0).turn).toBeLessThan(-0.6); expect(Math.abs(go(0, 0).turn)).toBeLessThan(0.75);
    const heat = (steer: number) => { const g = start('mahi'); g.wag = 0; g.s.line.heat = 0.4; for (let i = 0; i < 70; i++) g.tick(F, { steer, hold: true }); return { heat: g.s.line.heat, st: g.s.fish!.stamina }; }, a = heat(-1), c = heat(1); expect(a.heat, '反着压').toBeGreaterThan(0.5); expect(c.heat, '顺着压').toBeLessThan(0.4); expect(a.st).toBeLessThan(c.st);
  });
  it('蓄满那一下松手是满甩，错过还有下一回', () => {
    for (const late of [0.1, 1.2]) { const g = start('mahi'); g.s.fish!.stamina = 0; until(g, () => g.s.phase === 'dizzy'); let fulls = 0; for (let i = 0; i < 900 && g.s.phase === 'dizzy'; i++) { for (const e of g.ev) if (e.k === 'full') fulls++; const out = g.s.want.whip && (late < 1 || fulls >= 2); g.tick(F, { steer: 0, hold: !out }); } expect(g.s.air?.full).toBe(true); expect(fulls).toBe(late < 1 ? 1 : 2); }
  });
});

describe('五种闹法', () => {
  it('反应快的人，每种招、每种鱼、左右两边都有解', () => { for (const id of ['mahi', 'whaleshark'] as const) for (const act of ACTS) for (const side of [-1, 1]) expect(duel(id, act, side, 0.2, 5), `${id} ${act} ${side}`).toBe('win'); for (const side of [-1, 1]) for (const act of FISH.sardine.acts) expect(duel('sardine', act, side, 0.2, 5), `沙丁 ${act} ${side}`).toBe('win'); });
  it('反应半秒的新手，看见前兆再动手也有六成把握', () => { for (const act of ACTS) { let n = 0, ok = 0; for (const id of ['mahi', 'whaleshark'] as const) for (const side of [-1, 1]) for (let s = 1; s < 5; s++) { n++; if (duel(id, act, side, 0.5, s * 7) === 'win') ok++; } expect(ok / n, act).toBeGreaterThanOrEqual(0.6); } });
  it('同一招不会连着三回，越到后面越密', () => { const rs = [...games('普通人'), ...games('高手')]; expect(Math.max(...rs.map((r) => r.row))).toBeLessThanOrEqual(2); expect(med(rs.flatMap((r) => r.gapB))).toBeLessThan(med(rs.flatMap((r) => r.gapA)) * 0.92); for (const a of ACTS) expect(total(rs, (r) => r.tried[a] ?? 0), a).toBeGreaterThan(4); });
  it('冲船时傻站着准被顶上天，不会擦身而过把线拖老长', () => { for (const seed of [2, 5, 9, 14, 23]) for (const side of [-1, 1]) for (const id of ['mahi', 'whaleshark'] as const) {
    const g = start(id, seed); let ram = false, far = 0; g.act('charge', side); until(g, () => { ram ||= g.ev.some((e) => e.k === 'ram'); far = Math.max(far, Math.hypot(g.s.fish!.x - g.s.boat.x, g.s.fish!.z - g.s.boat.z)); return g.s.fish!.act === 'swim'; }); expect(ram, `${id} ${seed}`).toBe(true); expect(far).toBeLessThan(32); } });
  it('一直不拉，它会自己跳起来把钩吐了', () => { const r = games('不按', 80); expect(total(r, (x) => x.n.spit ?? 0)).toBeGreaterThan(4); for (const g of r.flatMap((x) => x.gone)) expect(g).toBeLessThan(18); expect(total(r, (x) => x.score)).toBe(0); });
});

describe('一条鱼多久', () => {
  it('沙丁五到八秒，鲯鳅十八到二十六秒，鲸鲨三十五到四十五秒，找鱼三到六秒', () => {
    const r = games('普通人'); for (const [id, a, b] of [['sardine', 4.5, 8], ['mahi', 18, 26], ['whaleshark', 35, 45]] as const) { const t = med(Array.from({ length: 7 }, (_, i) => bout(id, i * 9 + 2)).filter(Number.isFinite)); expect(t, id).toBeGreaterThanOrEqual(a); expect(t, id).toBeLessThanOrEqual(b); }
    const f = med(r.flatMap((x) => x.find)); expect(f).toBeGreaterThan(3); expect(f).toBeLessThan(6); const air = r.flatMap((x) => x.air); expect(Math.min(...air)).toBeGreaterThanOrEqual(1.2); expect(Math.max(...air)).toBeLessThanOrEqual(5);
  });
  it('普通人头一下就接住的不少于七成', () => { const r = games('普通人'); expect(total(r, (x) => x.first[0]) / total(r, (x) => x.first[1])).toBeGreaterThanOrEqual(0.7); });
  it('只按住、不按、乱按、全压反，都远不如好好玩，但也不会永远打不完', () => {
    const good = games('普通人'), score = total(good, (r) => r.score) / good.length; for (const who of ['只按住', '乱按', '压反'] as const) { const r = games(who); expect(total(r, (x) => x.score) / r.length, who).toBeLessThan(score * 0.5); expect(long(r, 'mahi'), who).toBeGreaterThan(long(good, 'mahi') * 1.8); expect(total(r, (x) => (x.n.catch ?? 0) + (x.n.snap ?? 0) + (x.n.steal ?? 0)), who).toBeGreaterThan(3); }
  });
});

describe('哪片海都一样', () => {
  for (const sea of Object.keys(SEAS)) it(`${sea}：船不停、不上岸、不出海域，落点开得到，接住以后没有线`, () => {
    for (const [who, seed, secs] of [['普通人', 3, 100], ['高手', 8, 70], ['乱按', 5, 50]] as const) { const r = play(sea, BOTS[who], secs, seed); expect(r.bad, who).toEqual([]); expect(r.low, who).toBeGreaterThanOrEqual(4); expect(r.graze, who).toBeGreaterThanOrEqual(3); expect(r.crawl, `${who} 半秒里真挪动的`).toBeGreaterThan(3); expect(med(r.speed), who).toBeGreaterThan(10); if (who === '普通人') expect(r.n.catch ?? 0, who).toBeGreaterThan(0); }
  });
});

describe('抢鱼', () => {
  it('开场那条沙丁必被鲯鳅抢走，之后两三条里来一次，最多抢到鲸鲨', () => {
    for (const r of [...games('普通人'), ...games('高手')]) {
      expect(r.steals[0]).toEqual({ id: 'sardine', steal: true, sure: true }); expect(r.n.steal).toBeGreaterThan(0); expect(r.chain).toBeLessThanOrEqual(3); expect(r.steals.filter((x) => x.sure).length).toBe(1);
      const can = r.steals.filter((x) => x.id !== 'whaleshark').map((x) => x.steal); for (let i = 1; i < can.length; i++) expect(can[i]! && can[i - 1]!, '连着两条都被盯上').toBe(false); for (let i = 3; i < can.length; i++) if (i > 4) expect(can.slice(i - 2, i + 1).some(Boolean), '三条里没来过').toBe(true);
      for (const x of r.steals) if (x.id === 'whaleshark') expect(x.steal).toBe(false);
    }
  });
  it('让开不接就归它，抢在它前头就是虎口夺食', () => {
    // 摆好一条快被甩上天、又有大鱼等着的鲯鳅；go 为 1 往落点开，为 -1 躲着它开
    const race = (seed: number, go: number) => { const g = start('mahi', seed), s = g.s, bot = new Bot({ react: 0.2, slip: 0, seed }); let now = 0; s.tally.fish = 3; g.due = 0; s.fish!.stamina = 0; g.gap = 0; for (; now < 20; ) { const a = s.air, inp = a ? { steer: Math.abs(a.off) < 0.6 && go > 0 ? 0 : Math.sign(a.off) * go, hold: false } : bot.play(s, F, now); g.tick(F, inp); now += F; for (const e of g.ev) if (e.k === 'snatch' || e.k === 'steal' || e.k === 'catch') return e.k === 'steal' ? `${e.k} ${e.id} ${e.chain}` : s.caught!.snatch ? 'snatch' : 'catch'; } return ''; };
    for (const seed of [2, 6, 11, 17, 23, 31]) { expect(race(seed, -1), `躲开 ${seed}`).toBe('steal whaleshark 2'); expect(race(seed, 1), `去接 ${seed}`).toBe('snatch'); }
  });
});

describe('算得准', () => {
  const trace = (fps: number, secs: number) => { const g = new Ride(OPEN, 9) as unknown as Guts, out: number[] = []; for (let i = 0; i < secs * fps; i++) { const t = Math.floor((i / fps) * 5) / 5; g.tick(1 / fps, { steer: Math.sign(Math.sin(t * 1.7)) * (t % 3 < 2 ? 1 : 0), hold: t % 2.4 < 2 }); } const s = g.s; out.push(s.boat.x, s.boat.z, s.t, s.fish?.stamina ?? 1); return { out, s }; };
  it('同种子同输入，逐帧一模一样', () => { const a = new Ride(OPEN, 5), b = new Ride(OPEN, 5), p = new Bot({ react: 0.3, slip: 0.2, seed: 2 }), q = new Bot({ react: 0.3, slip: 0.2, seed: 2 }); for (let i = 0; i < 3600; i++) { a.tick(F, p.play(a.s, F, i * F)); b.tick(F, q.play(b.s, F, i * F)); if (i % 60 === 0) expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s)); expect(b.ev.length).toBe(a.ev.length); } });
  it('三十、六十、一百二十帧玩出来差不多', () => { const a = trace(30, 14), b = trace(60, 14), c = trace(120, 14); for (const x of [a, c]) { expect(x.s.phase).toBe(b.s.phase); expect(Math.hypot(x.out[0]! - b.out[0]!, x.out[1]! - b.out[1]!)).toBeLessThan(4); expect(Math.abs(x.out[2]! - b.out[2]!)).toBeLessThan(0.3); expect(Math.abs(x.out[3]! - b.out[3]!)).toBeLessThan(0.08); } const T = [30, 120].map((f) => med(play('开阔', BOTS['普通人'], 90, 3, f).dur.mahi)); expect(Math.abs(T[0]! - T[1]!)).toBeLessThan(6); });
});
