// 手感样片的规则（ride/）：确定、不停、不上岸、蠢办法赢不了、每种招两侧都有解、时长、抢鱼、落点、鱼线、帧率无关。
import { RideCam } from '../ride/cam';
import { comfort, mean } from '../ride/comfort';
import { cue, cue0 } from '../ride/cue';
import { describe, expect, it } from 'vitest';
import type { ActId, FishId, RideEvent, RideInput, RideState, World } from '../ride/api';
import { Bot } from '../ride/bot';
import { BOTS, drop, med, play, SEAS, type Report } from '../ride/measure';
import { Ride } from '../ride/sim';
import { FISH, G } from '../ride/spec';
import { Rng } from '../src/core/rng';

/** 直接摆出一个局面，不用一路玩过去。只碰这几个私有口子 */
interface Guts { s: RideState; ev: RideEvent[]; tick(dt: number, i: RideInput): number; bite(id: FishId, x: number, z: number, stamina: number): void; act(id: ActId, side: number): void; gap: number; wag: number; due: number; busy: number; lastBig: number; robbed: boolean; grudge: FishId | null; lesson: ActId[]; swing: object | null }
const F = 1 / 60, ACTS: ActId[] = ['cut', 'run', 'leap', 'charge', 'dive'], OPEN = SEAS['开阔']!.w;
const until = (g: Guts, ok: () => boolean, inp: RideInput = { steer: 0, hold: true }, max = 1200) => { for (let i = 0; i < max && !ok(); i++) g.tick(F, inp); expect(ok(), '等不到').toBe(true); };
/** 已经会玩了：头两条有照顾（累得快、不吐钩），这里都按之后的算 */
const old = (seed: number) => { const g = new Ride(OPEN, seed) as unknown as Guts; g.s.tally.fish = 2; return g; };
const start = (id: FishId, seed = 3) => { const g = old(seed); g.bite(id, 0, -10, 1); until(g, () => g.s.phase === 'fight'); g.lesson = []; g.gap = 1e9; return g; };
/** 让机器人只对付这一招，返回这招的结局 */
const duel = (id: FishId, act: ActId, side: number, react: number, seed: number) => {
  const g = start(id, seed), bot = new Bot({ react, slip: 0, seed }); let now = 0, out = ''; for (let i = 0; i < 40; i++) g.tick(F, bot.play(g.s, F, (now += F))); g.act(act, side); g.gap = 1e9;
  while (now < 14 && !out) { g.tick(F, bot.play(g.s, F, (now += F))); for (const e of g.ev) { if (e.k === 'win' || (e.k === 'whip' && act === 'leap')) out = 'win'; else if (e.k === 'miss') out = 'miss'; } if (!out && g.s.fish?.act === 'swim') out = 'none'; } return out;
};
/** 单独打一条：从咬钩到甩出去几秒。calm：两次闹之间不反着压 */
const bout = (id: FishId, seed: number, who: keyof typeof BOTS = '普通人', calm = false) => { const g = old(seed), bot = new Bot({ ...BOTS[who], seed }); let heat = 0; g.lesson = []; g.bite(id, 0, -10, 1); for (let now = 0; now < 90; ) { const i = { ...bot.play(g.s, F, (now += F)) }; if (calm && g.s.phase === 'fight' && g.s.fish!.act === 'swim') i.steer = 0; g.tick(F, i); heat = Math.max(heat, g.s.line.heat); if (g.ev.some((e) => e.k === 'toss')) return { t: g.s.t, heat }; if (g.s.phase === 'lost') break; } return { t: NaN, heat }; };
const cache = new Map<string, Report[]>();
/** 同一种人在开阔海面上玩几局，几个用例共用 */
const games = (who: keyof typeof BOTS, secs = 170, seeds = who === '普通人' ? [1, 14, 27, 40] : who === '高手' ? [1, 14, 27] : [1, 14]) => { const k = who + secs; let r = cache.get(k); if (!r) cache.set(k, (r = seeds.map((s) => play('开阔', BOTS[who], secs, s)))); return r; };
const total = (rs: Report[], f: (r: Report) => number) => rs.reduce((a, r) => a + f(r), 0), long = (rs: Report[], id: FishId) => med(rs.flatMap((r) => r.dur[id]));

describe('手感', () => {
  it('压满四分之一秒内船就切过去，左右一样，松手后回正不来回晃', () => {
    // 跟一条不压的船比，才不会把鱼自己的摆动算进去
    const swing = (d: number, n: number, back = 0) => { const g = start('mahi'), b = g.s.boat; until(g, () => g.s.pt > 0.8); g.wag = 0; for (let i = 0; i < n + back; i++) g.tick(F, { steer: i < n ? d : 0, hold: true }); return b; }, off = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const still = swing(0, 15); for (const d of [-1, 1]) { const b = swing(d, 15); expect(-off(b.yaw, still.yaw) * d, '0.25 秒').toBeGreaterThan(0.6); expect(b.drift * d, '甩尾').toBeGreaterThan(0.3); expect(b.lean * d).toBeGreaterThan(0.9); const c = swing(d, 20, 40), z = swing(0, 60); expect(Math.abs(c.lean)).toBeLessThan(0.02); expect(Math.abs(c.drift), '甩尾收住了').toBeLessThan(0.45); expect(Math.abs(off(c.yaw, z.yaw)), '回正').toBeLessThan(0.6); }
  });
  it('推着哪边，鱼和船就往哪边去，画面却不跟着转；线只有做错了才热', () => {
    const go = (steer: number) => { const g = start('mahi'), f = g.s.fish!, r0 = g.s.ref, x0 = f.x - g.s.boat.x; g.wag = 0; let side = 0; for (let i = 0; i < 90; i++) { g.tick(F, { steer, hold: true }); side = Math.max(side, Math.abs((f.x - g.s.boat.x) - x0)); } return { off: (f.x - g.s.boat.x) * Math.cos(g.s.ref) - (f.z - g.s.boat.z) * Math.sin(g.s.ref), turn: Math.abs(Math.atan2(Math.sin(g.s.ref - r0), Math.cos(g.s.ref - r0))), heat: g.s.line.heat }; };
    const a = go(-1), c = go(1); expect(a.off, '船荡到左边，鱼就在右边').toBeGreaterThan(3); expect(c.off).toBeLessThan(-3); for (const q of [a, c]) { expect(q.turn, '一秒半里画面转不到二十度').toBeLessThan(0.35); expect(q.heat).toBeLessThan(0.05); }
  });
  it('蓄满那一下松手是满甩，错过还有下一回', () => {
    for (const late of [0.1, 1.2]) { const g = start('mahi'); g.s.fish!.stamina = 0; until(g, () => g.s.phase === 'dizzy'); let fulls = 0; for (let i = 0; i < 900 && g.s.phase === 'dizzy'; i++) { for (const e of g.ev) if (e.k === 'full') fulls++; const out = g.s.want.whip && (late < 1 || fulls >= 2); g.tick(F, { steer: 0, hold: !out }); } expect(g.s.air?.full).toBe(true); expect(fulls).toBe(late < 1 ? 1 : 2); }
  });
});

describe('五种闹法', () => {
  it('反应快的人，每种招、每种鱼、左右两边都有解', () => { for (const id of ['mahi', 'whaleshark'] as const) for (const act of ACTS) for (const side of [-1, 1]) expect(duel(id, act, side, 0.2, 5), `${id} ${act} ${side}`).toBe('win'); for (const side of [-1, 1]) for (const act of FISH.sardine.acts) expect(duel('sardine', act, side, 0.2, 5), `沙丁 ${act} ${side}`).toBe('win'); });
  it('反应半秒的新手，看见前兆再动手也有六成把握', () => { for (const act of ACTS) { let n = 0, ok = 0; for (const id of ['mahi', 'whaleshark'] as const) for (const side of [-1, 1]) for (let s = 1; s < 5; s++) { n++; if (duel(id, act, side, 0.5, s * 7) === 'win') ok++; } expect(ok / n, act).toBeGreaterThanOrEqual(0.6); } });
  it('五种招，几局里都见得着', () => { const rs = [...games('普通人'), ...games('高手')]; for (const a of ACTS) expect(total(rs, (r) => r.tried[a] ?? 0), a).toBeGreaterThan(2); });
  it('冲船时傻站着准被顶上天，不会擦身而过把线拖老长', () => { for (const seed of [2, 5, 9, 14, 23]) for (const side of [-1, 1]) for (const id of ['mahi', 'whaleshark'] as const) {
    const g = start(id, seed); let ram = false, far = 0; g.act('charge', side); until(g, () => { ram ||= g.ev.some((e) => e.k === 'ram'); far = Math.max(far, Math.hypot(g.s.fish!.x - g.s.boat.x, g.s.fish!.z - g.s.boat.z)); return g.s.fish!.act === 'swim'; }); expect(ram, `${id} ${seed}`).toBe(true); expect(far).toBeLessThan(32); } });
  it('做错了要说得清：压反、死拽着不松、站着不躲才算错，差一点没够着不算', () => {
    const miss = (id: ActId, inp: (g: Guts) => RideInput) => { const g = start('mahi', 5); g.act(id, 1); for (let i = 0; i < 900; i++) { g.tick(F, inp(g)); for (const e of g.ev) if (e.k === 'miss') return e.wrong; if (g.s.fish!.act === 'swim') return 'none'; } return '没完'; };
    expect(miss('cut', () => ({ steer: 1, hold: true }))).toBe(true); expect(miss('cut', () => ({ steer: 0, hold: true })), '没压够').toBe(false); expect(miss('leap', () => ({ steer: 0, hold: true }))).toBe(true); expect(miss('charge', () => ({ steer: 0, hold: true }))).toBe(true); expect(miss('dive', () => ({ steer: 0, hold: false }))).toBe(true);
  });
  it('抡圆从它所在的地方起步：头一帧不瞬移，报出去的速度封得住，正点那下拍得重', () => {
    for (const id of ['sardine', 'mahi', 'whaleshark'] as const) for (const seed of [2, 5, 9]) for (const late of [0, 1]) {
      const g = start(id, seed), f = g.s.fish!, b = g.s.boat, bot = new Bot({ react: 0.2, slip: 0, seed }), step: number[] = []; let now = 0, first = NaN, sweet: boolean | null = null, top = 0; g.act('leap', 1); const at = () => [f.x - b.x, f.y, f.z - b.z] as const; let p = at();
      for (; now < 12; ) { const was = g.swing, up = f.flash; g.tick(F, late && f.flash > 0 && f.flash < 0.6 ? { steer: 0, hold: false } : late ? { steer: 0, hold: true } : bot.play(g.s, F, now)); now += F; const q = at(), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); p = q; if (g.swing && !was) first = d; else if (!g.swing) step.push(Math.hypot(f.vx, f.vz) * F); top = Math.max(top, Math.hypot(f.vx, f.vy, f.vz)); const w = g.ev.find((e) => e.k === 'whip'), l = g.ev.find((e) => e.k === 'slam'); if (w?.k === 'whip') sweet = w.sweet; if (l?.k === 'slam') { expect(l.sweet ?? false).toBe(sweet); break; } void up; }
      expect(sweet, `${id} ${seed} 甩出去了`).not.toBeNull(); expect(first, `${id} ${seed} 第一帧`).toBeLessThan(med(step) * 2); expect(top, `${id} ${seed}`).toBeLessThanOrEqual(G.fling + 1);
    }
  });
  it('上了钩一直不拉，它会自己跳起来把钩吐了；头两条不吐', () => { for (const seed of [2, 7, 12]) for (const fish of [0, 2]) { const g = start('sardine', seed); g.s.tally.fish = fish; let t = -1; for (let now = 0; now < 40 && t < 0; now += F) { g.tick(F, { steer: 0, hold: false }); if (g.ev.some((e) => e.k === 'spit')) t = now; } if (fish) { expect(t).toBeGreaterThan(8); expect(t).toBeLessThan(20); } else expect(t).toBe(-1); } });
});

describe('一条鱼多久', () => {
  it('三档玩家都在点上：沙丁五到八秒，鲯鳅十五到二十五秒，鲸鲨三十五到五十秒', () => {
    for (const who of ['高手', '普通人', '新手'] as const) for (const [id, a, b] of [['sardine', 5, 8], ['mahi', 15, 25], ['whaleshark', 35, 50]] as const) { const t = med(Array.from({ length: 30 }, (_, i) => bout(id, i * 9 + 2, who).t).filter(Number.isFinite)); expect(t, `${who} ${id}`).toBeGreaterThanOrEqual(a); expect(t, `${who} ${id}`).toBeLessThanOrEqual(b); }
  });
  it('找鱼三到六秒，滞空一到五秒，慢动作算进去也不过五秒', () => {
    const r = games('普通人'), f = med(r.flatMap((x) => x.find)); expect(f).toBeGreaterThan(3); expect(f).toBeLessThan(6); const air = r.flatMap((x) => x.air); expect(Math.min(...air)).toBeGreaterThanOrEqual(1.2); expect(Math.max(...air)).toBeLessThanOrEqual(5);
    const sky = [...r, ...games('高手')].flatMap((x) => [...x.sky.mahi, ...x.sky.whaleshark]); expect(sky.length).toBeGreaterThan(8); expect(Math.max(...sky)).toBeLessThanOrEqual(5);
  });
  it('没事的时候只按着就行：不去反着推，也慢不了多少', () => {
    const run = (calm: boolean) => Array.from({ length: 16 }, (_, i) => bout('mahi', i * 9 + 2, '普通人', calm)), a = run(false), b = run(true); expect(med(b.map((x) => x.t)) - med(a.map((x) => x.t))).toBeLessThan(2.5);
  });
  it('点着拉、乱按、死按，哪种按法两分钟里都有个结果', () => {
    const ways: [string, (t: number, i: number) => RideInput][] = [...([[1, 2.5], [0.5, 1.2], [0.4, 0.4], [0.2, 3], [3, 0.3]] as const).map(([on, off]) => [`按${on}松${off}`, (t: number) => ({ steer: 0, hold: t % (on + off) < on })] as [string, (t: number) => RideInput]), ['死按', () => ({ steer: 0, hold: true })], ['压着一边点', (t) => ({ steer: -1, hold: t % 3.5 < 1 })], ['乱来', (t, i) => ({ steer: Math.sign(Math.sin(t * 1.3 + i)), hold: Math.sin(t * 2.1 + i * 2) + Math.sin(t * 5.7) > 0.4 })]];
    for (const id of ['sardine', 'mahi', 'whaleshark'] as const) for (const [name, f] of ways) for (let k = 0; k < 3; k++) { const g = new Ride(OPEN, k * 17 + 3) as unknown as Guts; g.lesson = []; g.bite(id, 0, -10, 1); let now = 0, end = ''; for (; now < 130 && !end; now += F) { g.tick(F, f(now, k)); for (const e of g.ev) if (e.k === 'toss' || e.k === 'spit' || e.k === 'snap') end = e.k; } expect(end, `${id} ${name} ${k}`).not.toBe(''); expect(now, `${id} ${name} ${k}`).toBeLessThan(120); }
  });
  it('照箭头把船开过去，接得又准又稳；手不碰头一下接不住，弹两下也捞得回来', () => {
    const go = (how: '照箭头' | '不碰', react: number) => Array.from({ length: 16 }, (_, i) => drop('mahi', how, react, i * 7 + 1)), good = (a: { grade: string }[]) => a.filter((x) => x.grade === 'perfect').length / a.length;
    for (const react of [0.2, 0.35, 0.5]) { const a = go('照箭头', react); expect(good(a), `反应 ${react}`).toBeGreaterThanOrEqual(0.75); expect(a.filter((x) => !x.bounce).length / a.length).toBeGreaterThan(0.85); }
    const idle = go('不碰', 0.3); expect(good(idle)).toBeLessThan(0.1); expect(idle.filter((x) => !x.bounce).length / idle.length, '头一下').toBeLessThan(0.2); for (const x of idle) { expect(['good', 'ok']).toContain(x.grade); expect(x.bounce).toBeLessThanOrEqual(2); }
  });
  it('天上一直按着箭头不放，也至少是第二档：过了圈心只慢慢往外蹭', () => {
    for (let k = 0; k < 16; k++) { const g = start('mahi', k * 7 + 1), s = g.s, bot = new Bot({ react: 0.3, slip: 0, seed: k }); s.tally.fish = 3; g.robbed = true; g.due = 9; s.fish!.stamina = 0; g.gap = 0; let dir = 0, got = ''; for (let now = 0; now < 30 && !got; now += F) { const i = { ...bot.play(s, F, now) }; if (s.phase === 'air') { if (!dir && s.pt > 0.3) dir = s.want.steer ?? 0; i.steer = dir; } g.tick(F, i); for (const e of g.ev) if (e.k === 'catch') got = `${e.grade} ${s.air!.bounce}`; } expect(['perfect 0', 'good 0'], `种子 ${k}`).toContain(got); }
  });
  it('没劲时一下一下点，照样攒得够、甩得出去', () => {
    for (const [on, off] of [[0.08, 0.12], [0.1, 0.15], [0.12, 0.25], [0.3, 0.3]] as const) for (const id of ['sardine', 'mahi', 'whaleshark'] as const) { const g = start(id), s = g.s; s.fish!.stamina = 0; g.gap = 0; until(g, () => s.phase === 'dizzy'); const t = s.t; let done = -1; for (let now = 0; now < 5 && done < 0; now += F) { g.tick(F, { steer: 0, hold: now % (on + off) < on }); if (g.ev.some((e) => e.k === 'toss')) done = s.t - t; } expect(done, `${id} 按${on}松${off}`).toBeGreaterThan(0); }
  });
  it('说的永远是一件事：箭头从头到尾不变，按住和松手不会一起出现，拉扯时松手只有甩', () => {
    for (const seed of [3, 16, 29]) { const g = new Ride(OPEN, seed) as unknown as Guts, s = g.s, bot = new Bot({ react: 0.32, slip: 0.1, seed }), c = cue0(); let act = '', dir = 0, was = '', at = 0; const inp = { steer: 0, hold: false }; for (let now = 0; now < 150; now += F) { Object.assign(inp, bot.play(s, F, now)); g.tick(F, inp); cue(s, inp, c); const key = `${s.fish?.act}${s.fish?.phase}`; if (s.phase !== 'fight') { act = ''; was = ''; continue; }
      expect(c.say).not.toBe(''); if (c.dir) { if (act === key) expect(c.dir, `${key} 半道上换了方向`).toBe(dir); act = key; dir = c.dir; } if (s.boat.stun <= 0) expect(s.want.hold === false, '叫人松手只能是甩').toBe(s.want.whip); if (c.verb === 'release') expect(s.fish!.flash).toBeGreaterThan(0.1);
      const v = c.verb + c.dir; if (v !== was) { if (was && was !== 'hold0' && was !== 'release0' && c.verb !== 'release') expect(s.t - at, `${was} → ${v} 换得太快，人看不过来`).toBeGreaterThan(0.2); was = v; at = s.t; } } }
  });
  it('普通人头一下就接住的不少于七成', () => { const r = games('普通人'); expect(total(r, (x) => x.first[0]) / total(r, (x) => x.first[1])).toBeGreaterThanOrEqual(0.7); });
  it('只按住、全压反远不如好好玩，乱按也能钓到但比高手少四分之一以上，都不会永远打不完', () => {
    const L = 420, sd = [1, 14, 27, 40], good = games('普通人', L, sd), score = total(good, (r) => r.score) / good.length; /* 一条大家伙顶十条小的，局短了全看碰没碰上它：打长些、多打几局才比得准 */ const top = games('高手', L, sd), ace = total(top, (r) => r.score) / top.length; for (const who of ['只按住', '乱按', '压反'] as const) { const r = games(who, L, sd); expect(total(r, (x) => x.score) / r.length, who).toBeLessThan(who === '乱按' ? ace * 0.75 : score * 0.5); { const t = (w: keyof typeof BOTS) => med(Array.from({ length: 16 }, (_, i) => bout('mahi', i * 9 + 2, w).t).filter(Number.isFinite)); expect(t(who), `${who} 过了头两条以后`).toBeGreaterThan(t('普通人') * 1.2); } expect(total(r, (x) => (x.n.catch ?? 0) + (x.n.snap ?? 0) + (x.n.steal ?? 0)), who).toBeGreaterThan(3); }
  });
});

describe('哪片海都一样', () => {
  for (const sea of Object.keys(SEAS)) it(`${sea}：船不停、不上岸、不出海域，落点开得到，接住以后没有线`, () => {
    for (const [who, seed, secs] of [['普通人', 3, 100], ['高手', 8, 70], ['乱按', 5, 50]] as const) { const r = play(sea, BOTS[who], secs, seed); expect(r.bad, who).toEqual([]); expect(r.low, who).toBeGreaterThanOrEqual(4); expect(r.graze, who).toBeGreaterThanOrEqual(3); expect(r.crawl, `${who} 半秒里真挪动的`).toBeGreaterThan(3); expect(med(r.speed), who).toBeGreaterThan(10); if (who === '普通人') expect(r.n.catch ?? 0, who).toBeGreaterThan(0); }
  });
});

describe('抢鱼', () => {
  it('头一条沙丁十八秒内稳稳到手，第二条必被鲯鳅抢走，之后两三条里来一次，最多抢到鲸鲨', () => {
    expect(med([...games('普通人'), ...games('高手')].map((r) => r.firstAt))).toBeLessThanOrEqual(18); expect(med(games('新手').map((r) => r.firstAt))).toBeLessThanOrEqual(18);
    const second = [1, 14, 27, 40].map((seed) => { const g = new Ride(OPEN, seed), bot = new Bot({ ...BOTS['普通人'], seed }); let n = 0, now = 0; for (; now < 120 && n < 2; now += F) { g.tick(F, bot.play(g.s, F, now)); for (const e of g.ev) if (e.k === 'catch') n++; } return now; }); expect(med(second), '第二条到手').toBeLessThanOrEqual(54);
    for (const r of [...games('普通人'), ...games('高手')]) {
      expect(r.steals[0]).toEqual({ id: 'sardine', steal: false, sure: false }); expect(r.steals[1]).toEqual({ id: 'sardine', steal: true, sure: true }); expect(r.n.steal).toBeGreaterThan(0); expect(r.chain).toBeLessThanOrEqual(3); expect(r.steals.filter((x) => x.sure).length).toBe(1);
      const can = r.steals.filter((x) => x.id !== 'whaleshark').map((x) => x.steal); for (let i = 1; i < can.length; i++) expect(can[i]! && can[i - 1]!, '连着两条都被盯上').toBe(false); for (let i = 3; i < can.length; i++) if (i > 4) expect(can.slice(i - 2, i + 1).some(Boolean), '三条里没来过').toBe(true);
      for (const x of r.steals) if (x.id === 'whaleshark') expect(x.steal).toBe(false);
    }
  });
  it('头一条怎么开都接得住，还是最稳的那一档', () => {
    for (const steer of [0, -1, 1]) for (const seed of [1, 4, 8]) { const g = new Ride(OPEN, seed) as unknown as Guts, s = g.s, bot = new Bot({ react: 0.35, slip: 0.1, seed }); let got = ''; for (let now = 0; now < 40 && !got; now += F) { g.tick(F, s.phase === 'air' ? { steer, hold: false } : bot.play(s, F, now)); for (const e of g.ev) { if (e.k === 'catch') got = `${e.id} ${e.grade} ${s.air!.bounce}`; expect(e.k).not.toBe('steal'); } } expect(got, `${steer} ${seed}`).toBe('sardine perfect 0'); }
  });
  it('头两条到手以前没有鲸鲨，发呆也一样；开过头没钓的还会再来', () => {
    for (const seed of [1, 5, 9]) { const g = new Ride(OPEN, seed) as unknown as Guts; let gone = 0, seen = new Set<object>(); for (let i = 0; i < 60 * 40; i++) { g.tick(F, { steer: 0, hold: false }); for (const q of g.s.shades) { seen.add(q); expect(q.id).toBe('sardine'); } } gone = seen.size; expect(gone, '一直有鱼可钓').toBeGreaterThan(3); }
    for (const r of games('普通人')) expect(r.steals.slice(0, 2).some((x) => x.id === 'whaleshark')).toBe(false);
  });
  it('有大鱼等着的那条，也在落进手里之前先脱钩；从那以后没有线', () => {
    let n = 0; for (const seed of [2, 6, 11, 17]) { const g = start('mahi', seed), s = g.s, bot = new Bot({ react: 0.2, slip: 0, seed }); s.tally.fish = 3; g.due = 0; g.busy = 99; g.lastBig = -9; s.fish!.stamina = 0; g.gap = 0; let off = -1, now = 0; for (; now < 20; now += F) { g.tick(F, bot.play(s, F, now)); if (g.ev.some((e) => e.k === 'unhook')) off = s.t; if (off >= 0 && s.phase === 'air') expect(['reel', 'none']).toContain(s.line.mode); if (g.ev.some((e) => e.k === 'catch')) { expect(s.t - off).toBeGreaterThan(0.2); expect(s.t - off).toBeLessThan(0.5); n++; break; } if (g.ev.some((e) => e.k === 'steal')) break; } } expect(n).toBeGreaterThan(2);
  });
  it('扑空的大鱼要么不蹿，蹿起来就飞完再砸回水里，不在半空没了', () => {
    let flew = 0; for (const sea of Object.keys(SEAS)) for (const seed of [2, 6, 11, 17]) { const { w, at } = SEAS[sea]!, g = new Ride(w, seed, at) as unknown as Guts, s = g.s, bot = new Bot({ react: 0.2, slip: 0, seed }); g.lesson = []; s.tally.fish = 3; g.robbed = true; g.due = 0; g.busy = 99; g.lastBig = -9; g.bite('mahi', at.x, at.z - 10, 0.01); let on = false, y = 0, slam = false, up = false; for (let now = 0; now < 40; now += F) { const was = on; y = s.air?.steal?.y ?? y; g.tick(F, bot.play(s, F, now)); on = s.phase === 'caught' && !!s.air?.steal; if (s.phase === 'caught') { up ||= g.ev.some((e) => e.k === 'lunge'); slam ||= g.ev.some((e) => e.k === 'slam'); } if (was && !on) { if (up) flew++; expect(slam, `${sea} ${seed}`).toBe(up); expect(y).toBeLessThan(-1); break; } if (g.ev.some((e) => e.k === 'steal' || e.k === 'done')) break; } }
    expect(flew).toBeGreaterThan(8);
  });
  it('让开不接就归它，抢在它前头就是虎口夺食', () => {
    // 摆好一条快被甩上天、又有大鱼等着的鲯鳅；go 为 1 往落点开，为 -1 躲着它开
    const race = (seed: number, go: number) => { const g = start('mahi', seed), s = g.s, bot = new Bot({ react: 0.2, slip: 0, seed }); let now = 0; s.tally.fish = 3; g.due = 0; g.busy = 99; g.lastBig = -9; s.fish!.stamina = 0; g.gap = 0; for (; now < 20; ) { const a = s.air, inp = a ? { steer: Math.abs(a.off) < 0.6 && go > 0 ? 0 : Math.sign(a.off) * go, hold: false } : bot.play(s, F, now); g.tick(F, inp); now += F; for (const e of g.ev) if (e.k === 'snatch' || e.k === 'steal' || e.k === 'catch') return e.k === 'steal' ? `${e.k} ${e.id} ${e.chain}` : s.caught!.snatch ? 'snatch' : 'catch'; } return ''; };
    for (const seed of [2, 6, 11, 17, 23, 31]) { expect(race(seed, -1), `躲开 ${seed}`).toBe('steal whaleshark 2'); expect(race(seed, 1), `去接 ${seed}`).toBe('snatch'); }
  });
});

describe('巨物', () => {
  it('落水以后浪圈推到船底，船才被托起来往前冲', () => {
    for (const seed of [2, 5, 8]) { const g = start('whaleshark', seed), s = g.s, bot = new Bot({ react: 0.25, slip: 0, seed }); s.fish!.stamina = 0; g.gap = 0; let t0 = -1, x = 0, z = 0, up = -1; for (let now = 0; now < 30 && up < 0; now += F) { g.tick(F, bot.play(s, F, now)); if (g.ev.some((e) => e.k === 'wave')) { t0 = s.t; x = s.fish!.x; z = s.fish!.z; } if (t0 >= 0 && s.boat.hop > 0.05) up = s.t; } const D = Math.hypot(s.boat.x - x, s.boat.z - z), R = G.wave * (up - t0) + 1; expect(up - t0).toBeGreaterThan(0.5); expect(up - t0).toBeLessThan(1.3); expect(Math.abs(D - R), '浪峰就在船底').toBeLessThan(2); let v = 0; for (let i = 0; i < 90; i++) { g.tick(F, { steer: 0, hold: false }); v = Math.max(v, s.boat.speed); } expect(v).toBeGreaterThan(17); }
  });
});

describe('不是玩家松的手', () => {
  it('失焦时蓄着的力清零，但不甩、不抛、不甩饵', () => {
    const cut = (g: Guts) => { const out: string[] = []; g.tick(F, { steer: 0, hold: false, cancel: true }); out.push(...g.ev.map((e) => e.k)); for (let i = 0; i < 20; i++) { g.tick(F, { steer: 0, hold: false }); out.push(...g.ev.map((e) => e.k)); } return out; };
    const a = start('mahi'); a.s.fish!.stamina = 0; until(a, () => a.s.phase === 'dizzy' && a.s.charge > 0.5); expect(cut(a)).not.toContain('toss'); expect(a.s.phase).toBe('dizzy'); expect(a.s.charge).toBe(0);
    const b = start('mahi'); b.act('leap', 1); until(b, () => b.s.fish!.flash > 0.5); expect(cut(b)).not.toContain('whip');
  });
});

describe('不看说明也玩得下去', () => {
  type P = (t: number, r: Rng, m: { n: number; s: number; h: boolean }) => RideInput;
  const wild: P = (t, r, m) => { if (t > m.n) { m.n = t + 0.4 + r.next() * 1.5; m.s = [-1, 0, 0, 1][Math.floor(r.next() * 4)]!; m.h = r.next() < 0.5; } return { steer: m.s, hold: m.h }; };
  const WHO: [string, P, number][] = [['一直按着不放', () => ({ steer: 0, hold: true }), 20], ['一直按着乱开', (t, r, m) => ({ ...wild(t, r, m), hold: true }), 24], ['一秒点两下', (t) => ({ steer: 0, hold: t % 0.5 < 0.12 }), 22], ['两秒才点一下', (t) => ({ steer: 0, hold: t % 2 < 0.12 }), 30], ['乱按乱开', wild, 26]];
  for (const [name, f, most] of WHO) it(`${name}：四秒内上钩，头一条接得到，两分钟里至少两条，一条不跑`, () => {
    for (const sea of ['开阔', '群岛', '浅滩']) for (let k = 0; k < 6; k++) { const { w, at } = SEAS[sea]!, g = new Ride(w, k * 13 + 1, at), r = new Rng(k + 5), m = { n: 0, s: 0, h: false }; let bite = 0, first = 0, n = 0, lost = 0; for (let now = 0; now < 120; now += F) { g.tick(F, f(now, r, m)); for (const e of g.ev) { if (e.k === 'bite' && !bite) bite = now; if (e.k === 'catch') { n++; first ||= now; } if (e.k === 'spit' || e.k === 'snap') lost++; } }
      expect(bite, `${sea} ${k} 上钩`).toBeGreaterThan(0); expect(bite, `${sea} ${k} 上钩`).toBeLessThan(4.2); expect(first, `${sea} ${k} 头一条`).toBeGreaterThan(0); expect(first, `${sea} ${k} 头一条`).toBeLessThan(most); expect(n, `${sea} ${k} 条数`).toBeGreaterThanOrEqual(2); expect(lost, `${sea} ${k} 跑鱼`).toBe(0); }
  });
  it('巡航时按一下就甩，从不落空：有亮着的鱼影就钓它，没有就引一条来', () => {
    for (const [sea, { w, at }] of Object.entries(SEAS)) for (let k = 0; k < 40; k++) { const g = new Ride(w, k * 7 + 2, at), s = g.s; for (let i = 0; i < 20 + k * 9; i++) g.tick(F, { steer: Math.sin(k + i * 0.01), hold: false }); const want = s.shades[s.cast.lock]?.id; g.tick(F, { steer: 0, hold: true }); let got: FishId | null = null, threw = false; for (let i = 0; i < 160 && !got; i++) { for (const e of g.ev) { if (e.k === 'throw') threw = true; if (e.k === 'bite') got = e.id; } g.tick(F, { steer: 0, hold: false }); } expect(threw, `${sea} ${k}`).toBe(true); expect(got, `${sea} ${k}`).not.toBeNull(); if (want) expect(got, `${sea} ${k}`).toBe(want); }
  });
  it('力气见了底就不再回，也不再出新招：手不按也不会越歇越有劲', () => { for (const id of ['sardine', 'mahi', 'whaleshark'] as const) for (const act of ACTS) { const g = start(id); g.act(act, 1); g.s.fish!.stamina = 0; let more = 0; until(g, () => { more = Math.max(more, g.s.fish?.stamina ?? 0); return g.s.phase === 'dizzy'; }, { steer: 0, hold: false }, 420); expect(more, `${id} ${act}`).toBe(0); } });
  it('没劲以后不管按不按，五秒内总会甩上天', () => { for (const id of ['sardine', 'mahi', 'whaleshark'] as const) for (const hold of [true, false]) { const g = start(id); g.s.fish!.stamina = 0; g.gap = 0; until(g, () => g.s.phase === 'dizzy', { steer: 0, hold }); const t = g.s.t; until(g, () => g.s.phase === 'air', { steer: 0, hold }); expect(g.s.t - t).toBeLessThan(5.2); } });
});

describe('算得准', () => {
  const trace = (fps: number, secs: number) => { const g = new Ride(OPEN, 9) as unknown as Guts, out: number[] = []; for (let i = 0; i < secs * fps; i++) { const t = Math.floor((i / fps) * 5) / 5; g.tick(1 / fps, { steer: Math.sign(Math.sin(t * 1.7)) * (t % 3 < 2 ? 1 : 0), hold: t % 2.4 < 2 }); } const s = g.s; out.push(s.boat.x, s.boat.z, s.t, s.fish?.stamina ?? 1); return { out, s }; };
  it('同种子同输入，逐帧一模一样', () => { const a = new Ride(OPEN, 5), b = new Ride(OPEN, 5), p = new Bot({ react: 0.3, slip: 0.2, seed: 2 }), q = new Bot({ react: 0.3, slip: 0.2, seed: 2 }); for (let i = 0; i < 3600; i++) { a.tick(F, p.play(a.s, F, i * F)); b.tick(F, q.play(b.s, F, i * F)); if (i % 60 === 0) expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s)); expect(b.ev.length).toBe(a.ev.length); } });
  it('三十、六十、一百二十帧玩出来差不多', () => { const a = trace(30, 14), b = trace(60, 14), c = trace(120, 14); for (const x of [a, c]) { expect(x.s.phase).toBe(b.s.phase); expect(Math.hypot(x.out[0]! - b.out[0]!, x.out[1]! - b.out[1]!)).toBeLessThan(4); expect(Math.abs(x.out[2]! - b.out[2]!)).toBeLessThan(0.3); expect(Math.abs(x.out[3]! - b.out[3]!)).toBeLessThan(0.08); } const T = [30, 120].map((f) => med(play('开阔', BOTS['普通人'], 90, 3, f).dur.mahi)); expect(Math.abs(T[0]! - T[1]!)).toBeLessThan(6); });
});

describe('镜头不晕', () => {
  for (const [name, aspect] of [['平板横着', 1.44], ['平板竖着', 0.69], ['手机横着', 2.16]] as const) it(`${name}：转得慢、不来回甩、不歪，人一直在画面里`, () => {
    const rs = []; for (const who of ['普通人', '新手'] as const) for (const [sea, seed] of [['群岛', 14], ['群岛', 27], ['开阔', 3], ['开阔', 41]] as const) { const { w, at } = SEAS[sea]!, g = new Ride(w, seed, at), cam = new RideCam(), b = new Bot({ ...BOTS[who], seed: 2 }); cam.touch = true; const r = comfort(g, cam, w, (s, dt, now) => b.play(s, dt, now), 45, aspect); rs.push(r);
      const at_ = `${who} ${sea} ${seed}`; expect(r.yawMax, `${at_} 最快每秒几度`).toBeLessThan(48); expect(r.swings, `${at_} 一分钟来回几次`).toBeLessThan(13); expect(r.roll, `${at_} 歪`).toBeLessThan(0.01); expect(r.manIn, `${at_} 人在画面里`).toBeGreaterThan(0.995); expect(r.fishIn, `${at_} 鱼在画面里`).toBeGreaterThan(0.85); expect(r.low, `${at_} 离水`).toBeGreaterThan(1.8); }
    const m = mean(rs); expect(m.yaw95, '平时每秒几度').toBeLessThan(30); expect(m.yawSum, '一分钟一共几度').toBeLessThan(400); expect(m.swings, '一分钟来回几次').toBeLessThan(9); expect(m.pitch95).toBeLessThan(10); expect(m.fishIn).toBeGreaterThan(0.93); expect(m.pumps, '一分钟忽远忽近几次').toBeLessThan(4.5); expect(m.gone, '鱼心不在画面里').toBeLessThan(0.03); expect(m.dist, '平时站多远').toBeGreaterThan(9); expect(m.dist, '平时站多远').toBeLessThan(19.5);
  });
});

describe('箭头不半路改口', () => {
  it('鱼闹一招，从头到尾只指一边：顺着推、反着推、推一下就松都一样', () => {
    for (const id of ['mahi', 'whaleshark'] as const) for (const act of ['cut', 'run', 'charge'] as const) for (const side of [-1, 1]) for (const how of [0, 1, 2, 3, 4, 5]) { const g = start(id), way = new Set<number>(); g.act(act, side); let first = 0; for (let i = 0; i < 240 && g.s.phase === 'fight' && g.s.fish!.act === act; i++) { const w = g.s.want.steer; if (w) { first ||= w; way.add(w); } g.tick(F, { steer: how === 0 ? 0 : how === 1 ? first : how === 2 ? (i < 12 ? first : 0) : how === 4 ? -first : how === 5 ? (i % 40 < 20 ? 1 : -1) : first * Math.min(1, i / 20), hold: true }); } expect([...way], `${id} ${act} ${side} ${how}`).toHaveLength(1); }
  });
  it('箭头和眼睛看到的不打架：鱼撞过来就背着它躲，鱼跑了就朝着它追', () => {
    const n = { charge: 0, run: 0 }; for (const [who, sea, seed] of [['普通人', '开阔', 3], ['新手', '群岛', 6], ['新手', '礁石', 11], ['高手', '开阔', 5], ['普通人', '沙洲', 9]] as const) { let was = ''; watch(who, seed, 240, (g) => { const s = g.s, f = s.fish; if (!f || s.phase !== 'fight' || (f.act !== 'charge' && f.act !== 'run') || f.phase !== 'tell') { was = ''; return; } const d = s.want.steer; if (!d || was) return; was = f.act; const o = (f.x - s.boat.x) * Math.cos(s.ref) - (f.z - s.boat.z) * Math.sin(s.ref); if (Math.abs(o) < 1.2) return; n[f.act]++; expect(Math.sign(o) * d, `${who} ${seed} ${s.t.toFixed(1)} ${f.act} 鱼在${o.toFixed(1)}`).toBe(f.act === 'run' ? 1 : -1); }, sea); }
    expect(n.charge).toBeGreaterThan(5); expect(n.run).toBeGreaterThan(3);
  });
  it('鱼刚抛上天，头一眼说往哪边就是往哪边：手不碰，提示不变', () => {
    for (const id of ['sardine', 'mahi'] as const) for (let k = 0; k < 24; k++) { const g = start(id, k + 1), lean = ((k % 5) - 2) / 2; for (let i = 0; i < 40; i++) g.tick(F, { steer: lean, hold: true }); g.s.fish!.stamina = 0; until(g, () => g.s.phase === 'dizzy', { steer: lean, hold: true }); until(g, () => g.s.charge > 0.95, { steer: lean, hold: true }); until(g, () => g.s.phase === 'air', { steer: 0, hold: false }); const way: number[] = []; while (g.s.phase === 'air' && !g.s.air!.bounce && g.s.air!.dur - g.s.air!.t > 0.35) { g.tick(F, { steer: 0, hold: false }); const w = g.s.want.steer ?? 0; if (way.at(-1) !== w) way.push(w); } expect(way.length, `${id} ${k} ${way}`).toBeLessThanOrEqual(1); }
  });
});

describe('鱼不瞬移', () => {
  it('拉扯的、来抢的、海面上蹦的，每一帧都只挪一点点；换手时还在原地、还是那么大', () => {
    const n = { steal: 0, snatch: 0, lure: 0 };
    for (const [who, react] of [['接', 0.15], ['让', 0.2], ['乱', 0.5]] as const) for (const sea of ['开阔', '群岛', '浅滩']) for (let k = 0; k < 3; k++) {
      const { w, at } = SEAS[sea]!, g = new Ride(w, k * 11 + 4, at) as unknown as Guts, s = g.s, bot = new Bot({ react, slip: who === '乱' ? 0.3 : 0, seed: k }); let f0 = { x: 0, y: 0, z: 0, id: '', draw: 0, on: false }, q0 = { ...f0 }; const near = new Map<object, { x: number; z: number; k: number }>();
      for (let now = 0; now < 100; now += F) {
        let i = bot.play(s, F, now); if (who === '让' && s.phase === 'air' && s.air?.steal) i = { steer: s.air.off > 0 ? -1 : 1, hold: false }; if (who === '乱' && s.phase === 'cruise' && s.cast.lock < 0 && s.pt > 0.4) i = { steer: 0, hold: true }; const b0 = { x: s.boat.x, z: s.boat.z }; if (who !== '乱') { g.robbed = true; g.due = 0; g.busy = 99; g.lastBig = -9; } /* 条条都有大鱼来抢：抢赢、被抢都要量到 */ g.tick(F, i); expect(Math.hypot(s.boat.x - b0.x, s.boat.z - b0.z), `${who} ${sea} ${k} 船`).toBeLessThan(0.6); const at_ = `${who} ${sea} ${k} ${s.t.toFixed(2)} ${s.phase}/${s.fish?.act}/${s.fish?.phase} ${g.ev.map((e) => e.k)}`;
        const f = s.fish, q = s.air?.steal, took = g.ev.some((e) => e.k === 'steal'), bx = s.boat.x - b0.x, bz = s.boat.z - b0.z; if (took) n.steal++; if (g.ev.some((e) => e.k === 'snatch')) n.snatch++;
        if (f && s.phase !== 'caught') { if (took) { expect(q0.on, at_).toBe(true); expect(Math.hypot(f.x - q0.x, f.y - q0.y, f.z - q0.z), at_).toBeLessThan(1.5); expect(f.draw / q0.draw, at_).toBeCloseTo(1, 3); } else if (f0.on && f0.id === f.id) expect(Math.hypot(f.x - f0.x - bx, f.y - f0.y, f.z - f0.z - bz), at_).toBeLessThan(1.35); }
        if (q && q0.on) expect(Math.hypot(q.x - q0.x - bx, q.y - q0.y, q.z - q0.z - bz), `${at_} 抢`).toBeLessThan(1.9);
        if (q0.on && !q && !took) expect(q0.y, `${at_} 抢的那条没了`).toBeLessThan(-1);
        for (const h of s.shades) { const o = near.get(h); if (o) { expect(Math.hypot(h.x - o.x, h.z - o.z), `${at_} 鱼影`).toBeLessThan(0.4); expect(Math.abs(h.k - o.k), `${at_} 鱼影深浅`).toBeLessThan(0.12); } else { expect(h.k, `${at_} 鱼影冒出来`).toBeLessThan(0.15); if (s.phase === 'cast') n.lure++; } near.set(h, { x: h.x, z: h.z, k: h.k }); }
        if (!g.ev.some((e) => e.k === 'bite')) for (const [h, o] of near) if (!s.shades.includes(h as never)) { expect(o.k, `${at_} 鱼影没了`).toBeLessThan(0.1); near.delete(h); } if (g.ev.some((e) => e.k === 'bite')) for (const h of [...near.keys()]) if (!s.shades.includes(h as never)) near.delete(h);
        f0 = f && s.phase !== 'caught' ? { x: f.x, y: f.y, z: f.z, id: f.id, draw: f.draw, on: true } : { ...f0, on: false }; q0 = q ? { x: q.x, y: q.y, z: q.z, id: q.id, draw: q.draw, on: true } : { ...q0, on: false };
      }
    }
    expect(n.steal).toBeGreaterThan(5); expect(n.snatch).toBeGreaterThan(2); expect(n.lure).toBeGreaterThan(3);
  });
});

/** 一局从头打到尾，每帧交给 see 看 */
const watch = (who: keyof typeof BOTS, seed: number, secs: number, see: (g: Guts, now: number, i: RideInput) => void, sea = '开阔') => { const { w, at } = SEAS[sea]!, g = new Ride(w, seed, at) as unknown as Guts, bot = new Bot({ ...BOTS[who], seed }); for (let now = 0; now < secs; now += F) { const i = bot.play(g.s, F, now); g.tick(F, i); see(g, now, i); } return g; };
describe('每种鱼一个脾气', () => {
  const seen: Record<string, ActId[][]> = {}; for (const [who, seed] of [['普通人', 3], ['高手', 5], ['普通人', 21], ['新手', 8]] as const) watch(who, seed, 300, (g) => { for (const e of g.ev) { const id = g.s.fish?.id; if (e.k === 'bite') (seen[e.id] ??= []).push([]); if (e.k === 'act' && id) seen[id]!.at(-1)!.push(e.id); } });
  const share = (id: string, a: ActId) => { const x = seen[id]!.flat(); return x.filter((q) => q === a).length / x.length; };
  it('鲯鳅爱连着跳，鲭鲨爱撞船，鲸鲨只拖着跑和往下沉', () => {
    for (const id of ['sardine', 'mahi', 'mako', 'whaleshark']) expect(seen[id]!.length, id).toBeGreaterThan(2);
    expect(share('mahi', 'leap')).toBeGreaterThan(0.65); expect(share('mako', 'charge')).toBeGreaterThan(0.65); expect(share('whaleshark', 'run') + share('whaleshark', 'dive')).toBeGreaterThan(0.6); expect(share('whaleshark', 'cut') + share('whaleshark', 'charge')).toBe(0);
  });
  it('一上来就亮招牌：鲯鳅连跳三下，鲭鲨连撞三回', () => { for (const [id, a] of [['mahi', 'leap'], ['mako', 'charge']] as const) { const full = seen[id]!.filter((x) => x.length >= 3); expect(full.length, id).toBeGreaterThan(2); expect(full.filter((x) => x.slice(0, 3).every((q) => q === a)).length / full.length, id).toBeGreaterThan(0.8); } });
  it('箭头要换边，先全灭一秒：连撞三回也不会一下左一下右追着换', () => {
    for (const [who, seed] of [['普通人', 4], ['高手', 9], ['新手', 12]] as const) { let dir = 0, off = 0, id = ''; watch(who, seed, 240, (g, now) => { const w = g.s.phase === 'fight' ? g.s.want.steer ?? 0 : 0; if (g.s.fish?.id !== id || g.s.phase !== 'fight') { id = g.s.fish?.id ?? ''; dir = 0; } if (w) { if (dir && w !== dir) expect(off, `${who} ${seed} ${now.toFixed(1)} ${id} ${g.s.fish?.act}`).toBeGreaterThan(0.95); dir = w; off = 0; } else off += F; }); }
  });
});

describe('海会静下来', () => {
  it('打够一阵就静：没有鱼影、没有提示、不催人；压着长浪能飞起来好几回', () => {
    let calms = 0, soars = 0, on = 0, longest = 0; for (const [sea, seed] of [['开阔', 3], ['开阔', 17], ['群岛', 6]] as const) { on = 0; watch('普通人', seed, 300, (g, now) => {
      const s = g.s, live = s.phase !== 'cruise' && s.phase !== 'caught'; on = s.calm > 0 ? 0 : on + F; longest = Math.max(longest, on); for (const e of g.ev) { if (e.k === 'calm') calms++; if (e.k === 'soar') soars++; } if (!s.calm) return; expect(live).toBe(false); expect(s.want.steer).toBeNull(); expect(s.want.hold).toBeNull(); expect(s.cast.lock).toBe(-1); if (s.calm0 - s.calm > 3.5) { const c = cue(s, { steer: 0, hold: false }, cue0()); expect(c.say + c.why, `${now}`).toBe(''); } if (s.calm > 3.6 && s.calm0 - s.calm > 1) expect(s.shades.filter((q) => !q.away).length).toBe(0);
    }, sea); } expect(calms).toBeGreaterThanOrEqual(8); expect(soars / calms).toBeGreaterThan(1.8); expect(longest, '两回之间最长：末尾连着被抢两回，得一口气打完').toBeLessThan(165);
  });
  const quiet = (seed: number) => { const g = new Ride(OPEN, seed) as unknown as Guts & { calmDown(): void }; g.s.tally.fish = 3; g.robbed = true; g.calmDown(); return g; };
  it('一直按着不放不会自己甩；静完了开到鱼影跟前，按着照旧自动甩', () => { for (const seed of [2, 7]) { const g = quiet(seed), s = g.s; (g as unknown as { wasHold: boolean }).wasHold = true; /* 静海之前就一直按着 */ let bite = 0; for (let t = 0; t < 60 && !bite; t += F) { g.tick(F, { steer: s.want.steer ?? 0, hold: true }); if (s.calm > 0) expect(s.phase).toBe('cruise'); if (g.ev.some((e) => e.k === 'bite')) bite = t; } expect(bite, `${seed}`).toBeGreaterThan(12); expect(bite, `${seed}`).toBeLessThan(40); } });
  it('新按一下就结束，当场甩竿，一秒多就有鱼咬', () => { for (const seed of [2, 7, 11]) { const g = quiet(seed), s = g.s; let bite = 0; for (let t = 0; t < 12 && !bite; t += F) { g.tick(F, { steer: 0, hold: t > 3 && t < 3.2 }); if (g.ev.some((e) => e.k === 'bite')) bite = t; } expect(bite, `${seed}`).toBeGreaterThan(3); expect(bite, `${seed}`).toBeLessThan(5.2); expect(s.calm).toBe(0); } });
  it('静海里左一下右一下随便推，画面也几乎不转', () => { const g = quiet(3), cam = new RideCam(); cam.touch = true; const r = comfort(g as unknown as Ride, cam, OPEN, (_, __, now) => ({ steer: Math.sign(Math.sin(now * 1.3)), hold: false }), 12, 1.44); expect(r.yawMax).toBeLessThan(18); expect(r.pitch95).toBeLessThan(6); expect(r.manIn).toBeGreaterThan(0.99); });
  it('大海边上也有鱼钓：一直按着、只照提示玩，都不会一直空等', () => {
    const BIG: World = { radius: 1800, depth: () => 30, collide: () => null }; for (const how of ['按着', '照提示'] as const) for (const [a, k] of [[0, 0], [1.2, 1], [2.6, 2]] as const) {
      const g = new Ride(BIG, 5 + k, { x: 1690, z: 0, yaw: a - Math.PI / 2 }) as unknown as Guts & { calmDown(): void }, s = g.s; s.tally.fish = 3; g.robbed = true; g.calmDown(); let idle = 0, worst = 0; const o = cue0();
      for (let t = 0; t < 120; t += F) { const c = cue(s, { steer: 0, hold: false }, o); g.tick(F, { steer: c.dir, hold: how === '按着' || (c.verb === 'tap' ? t % 0.6 < 0.2 : c.verb === 'hold' || c.verb === 'left' || c.verb === 'right') }); idle = s.phase === 'cruise' ? idle + F : 0; worst = Math.max(worst, idle); } expect(worst, `${how} ${a}`).toBeLessThan(45);
    }
  });
  it('按一下没等到，马上又按一下：不会被当成乱点丢掉', () => { for (const [a, b] of [[0.2, 0.8], [0.5, 1.2], [1, 1.7]] as const) { const g = quiet(6), s = g.s; let bite = 0; for (let t = 0; t < 8 && !bite; t += F) { g.tick(F, { steer: 0, hold: (t > a && t < a + 0.12) || t > b }); if (g.ev.some((e) => e.k === 'bite')) bite = t; } expect(bite, `${a} ${b}`).toBeGreaterThan(0); expect(bite, `${a} ${b}`).toBeLessThan(5); } });
  it('海刚静下来那一下就按，也算数，不会被吞掉；一下一下点惯了的，接着点的几下不算', () => {
    for (const at of [0.1, 0.4]) { const g = quiet(4), s = g.s; let bite = 0; for (let t = 0; t < 6 && !bite; t += F) { g.tick(F, { steer: 0, hold: t > at }); if (g.ev.some((e) => e.k === 'bite')) bite = t; } expect(bite, `${at}`).toBeGreaterThan(0); expect(bite, `${at}`).toBeLessThan(3.4); }
    const g = quiet(4), s = g.s; s.calm = 0; for (let t = 0; t < 1.5; t += F) g.tick(F, { steer: 0, hold: false }); const h = quiet(9); let end = 0; for (let t = 0; t < 8 && !end; t += F) { h.tick(F, { steer: 0, hold: t % 0.4 < 0.12 }); if (h.s.calm <= 0) end = t; } expect(end).toBeGreaterThan(0.6);
  });
  it('船飞起来，镜头不跟着一起一落', () => {
    const g = quiet(3), cam = new RideCam(), ys: number[] = []; cam.touch = true; const put = cam.apply.bind(cam); cam.apply = (c, st, sub, ...r) => { const b = st.boat, h = st.rollers.reduce((n, q) => n + 1.5 * q.k * Math.exp(-(((b.x - q.x) * -Math.sin(q.yaw) + (b.z - q.z) * -Math.cos(q.yaw)) ** 2) / 14), 0); for (const v of [sub.boat, sub.head, sub.bow, sub.stern, sub.port, sub.star, sub.tip]) v.y += h; /* 船还被浪托起来 */ put(c, st, sub, ...r); ys.push(c.position.y); }; comfort(g as unknown as Ride, cam, OPEN, () => ({ steer: 0, hold: false }), 12, 1.44);
    let fast = 0; for (let i = 180; i < ys.length; i++) fast = Math.max(fast, Math.abs(ys[i]! - ys[i - 6]!) * 10); expect(fast, '最快每秒几米').toBeLessThan(1.2); const late = ys.slice(180); expect(Math.max(...late) - Math.min(...late), '一共起落几米').toBeLessThan(1);
  });
  it('跑了鱼不静：让他马上报仇', () => { const g = start('mahi'), s = g.s; g.busy = 200; until(g, () => s.phase === 'lost', { steer: 0, hold: false }, 60 * 40); until(g, () => s.phase === 'cruise', { steer: 0, hold: false }); expect(s.calm).toBe(0); });
});

describe('慢动作省着用', () => {
  it('每分钟真慢下来的不过十一回，平时拽一下甩一下只是一顿', () => { for (const who of ['普通人', '高手'] as const) { let n = 0, t = 0; for (const seed of [3, 14]) watch(who, seed, 240, (g) => { if (g.s.slow < 0.7) t += F; else { if (t > 0.14) n++; t = 0; } }); expect(n / 8, who).toBeLessThan(11); } });
});
