// 整局：连着玩十分钟，也往坏里玩。守的是：总有鱼钓、不卡死、没有坏数、谁都不瞬移；帧率不同玩起来一样；旧存档照样能接着玩。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SeaInput, SeaState, Tally } from '../sea/api';
import { SeaBot } from '../sea/bot';
import { ROCKS, at } from '../sea/map';
import { F, NONE, OPEN, cast, match, med, sea, type Guts, type Log } from '../sea/measure';
import { Sea } from '../sea/sim';

const fresh = (seed: number, tally: Partial<Tally> = { mako: 4, mahi: 4 }) => new Sea(OPEN, seed, { tally }) as unknown as Guts, won = (l: Log) => l.fights.filter((f) => f.end === 'ring' || f.end === 'hoist'), bot = (o: ConstructorParameters<typeof SeaBot>[0] = {}) => { const b = new SeaBot({ react: 0.25, ...o }); return (s: SeaState) => b.play(s); };
const sane = (g: Guts) => { const s = g.s, b = s.boat; if (!Number.isFinite(b.x + b.y + b.z + b.vx + b.vz + s.rope.len + s.rope.span + s.rope.tension + s.tug.heat + s.bait.x + s.bait.y + s.bait.z + s.cast.far) || s.fish.some((f) => !Number.isFinite(f.x + f.y + f.z + f.yaw + f.roll + f.pitch + f.tired))) throw new Error(`坏数 第 ${s.t.toFixed(1)} 秒`); };

describe('代码本身', () => {
  it('行里的 // 不许把后头的代码一起吞掉（合并时丢过换行，竿子从此不弯）', () => { const bad: string[] = [], dir = new URL('../sea/', import.meta.url); for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((l, i) => { if (/(^|[\s;}])\/\/ .*(\bthis\.\w+(\.\w+)* [-+*/]?= .*;|\} (else )?\{)/.test(l)) bad.push(`${f}:${i + 1}`); }); expect(bad).toEqual([]); });
});

describe('连着玩', () => {
  it('十分钟不断有鱼：每分钟两条上下，空档不过一分半，上来的条条揭晓过，谁也不瞬移', () => {
    for (const [seed, secs] of [[5, 600], [23, 240]] as const) { const g = fresh(seed), l = match(g, bot(), secs, 60, sane), n = won(l), pace = (n.length / secs) * 60; expect(pace).toBeGreaterThan(1.7); expect(pace).toBeLessThan(4.8); expect(l.gap).toBeLessThan(90); expect(l.blind).toBe(0); expect(new Set(n.map((f) => f.temper)).size, '六种都见得着（四分钟那局只够见四种）').toBeGreaterThanOrEqual(secs > 300 ? 5 : 4); expect(Math.max(...l.fights.map((f) => f.t))).toBeLessThan(75); expect(l.jump.d, l.jump.who).toBeLessThan(1); const T = g.s.tally; expect(T.mako + T.mahi - 8).toBe(n.length); expect(Object.values(T.coats).reduce<number>((a, b) => a + (b ?? 0), 0), '图鉴里不算内湾那条大的').toBe(n.filter((f) => !f.big).length); expect(T.perfect).toBe(l.grades.filter((q) => q === 2).length); }
  });
  it('新号也一样：头一条是最好懂的，三十来秒就有一条，五分钟里见着四种以上', () => { const l = match(fresh(9, {}), bot({ react: 0.5 }), 300, 60, sane), n = won(l); expect(['plain', 'high']).toContain(n[0]!.temper); expect(300 / n.length).toBeLessThan(45); expect(new Set(n.map((f) => f.temper)).size).toBeGreaterThanOrEqual(4); });
  it('三十、六十、一百二十帧玩起来一个样：甩得一样远，钓得差不多快，都不瞬移', () => {
    const far = (hz: number) => { const g = sea(3, 30, -60), s = g.s; s.fish.length = 0; for (let i = 0; i < hz * 0.6; i++) g.tick(1 / hz, NONE); for (let i = 0; i < hz * 0.8; i++) g.tick(1 / hz, { x: 0, y: 0, reel: true }); let d = 0; for (let i = 0; i < hz * 2; i++) { g.tick(1 / hz, NONE); for (const e of g.ev) if (e.k === 'splash') d = e.far; } return d; }, a = [30, 60, 120].map(far); expect(Math.max(...a) - Math.min(...a)).toBeLessThan(1.2);
    const rate = [30, 60, 120].map((hz) => { let n = 0; for (const seed of [4, 11, 30]) { const l = match(fresh(seed), bot(), 200, hz, sane); n += won(l).length; expect(l.jump.d, `${hz} 帧 ${l.jump.who}`).toBeLessThan(hz === 30 ? 1.6 : 1); } return n; }); expect(Math.min(...rate) / Math.max(...rate), rate.join()).toBeGreaterThan(0.65);
  }, 180000); // 三种帧率各玩好几局，机器忙的时候一分钟跑不完
  it('慢动作里也认得出按没按：揭晓、翻身那会儿按下去照样算数', () => { const g = sea(4, 30, -60), s = g.s; s.fish.length = 0; cast(g, 0.4); for (let i = 0; i < 20; i++) g.tick(F, NONE); (g as unknown as { slowK: number; slowT: number }).slowK = 0.22; (g as unknown as { slowT: number }).slowT = 2; for (let i = 0; i < 20; i++) g.tick(F, NONE); expect(s.slow).toBeLessThan(0.3); let hop = false; for (let i = 0; i < 12; i++) { g.tick(F, { x: 0, y: 0, reel: i < 5 }); hop ||= g.ev.some((e) => e.k === 'hopbait'); } expect(hop, '按了八十毫秒').toBe(true); });
});

describe('往坏里玩', () => {
  const near = (s: SeaState) => ROCKS.reduce((a, c) => (Math.hypot(c.x - s.boat.x, c.z - s.boat.z) - c.r < Math.hypot(a.x - s.boat.x, a.z - s.boat.z) - a.r ? c : a)), put = (g: Guts, u: number, v: number) => { const p = at(u, v); g.s.boat.x = p.x; g.s.boat.z = p.z; return g; };
  const W: Record<string, [() => (s: SeaState) => SeaInput, number, number]> = {
    开着船往礁石上撞: [() => { const b = bot(); return (s) => ({ ...SeaBot.go(s, near(s).x, near(s).z), reel: b(s).reel }); }, 58, 20],
    贴着石头甩: [() => bot(), -20, 47], 停在浅礁跟前: [() => bot({ lure: 'still' }), -72, 8], 骑着浪: [() => bot({ fight: 'wave' }), -66, -30], 不停甩最远: [() => { const b = bot(); return (s) => (s.hooked ? b(s) : s.cast.phase === 'charge' ? { x: Math.cos(s.t), y: Math.sin(s.t), reel: s.cast.k < 1 } : { x: 0, y: 0, reel: s.float.sunk || (s.rope.tail === 'none' && s.t % 1 < 0.5) }); }, 20, -40],
  };
  it('撞礁石、贴着石头甩、停在浅礁、骑着浪、次次甩最远：照样有鱼，不卡死、不瞬移', () => { for (const [n, [w, u, v]] of Object.entries(W)) for (const seed of [6, 19]) { const l = match(put(fresh(seed), u, v), w(), 110, 60, sane); expect(won(l).length, n).toBeGreaterThanOrEqual(2); expect(l.gap, n).toBeLessThan(75); expect(l.jump.d, `${n} ${l.jump.who}`).toBeLessThan(1.1); expect(med(l.bites.map((b) => b.t)), n).toBeLessThan(8); } });
  it('边开边狂点、一直按死、什么都不按：不出坏数，松开手就又能玩', () => { const w: ((s: SeaState) => SeaInput)[] = [(s) => ({ x: Math.cos(s.t / 3), y: Math.sin(s.t / 3), reel: s.t % 0.2 < 0.1 }), () => ({ x: 0, y: 0, reel: true }), () => NONE, (s) => ({ x: Math.sin(s.t * 7), y: Math.cos(s.t * 5), reel: Math.sin(s.t * 13) > 0, cancel: Math.sin(s.t * 3) > 0.8 })]; for (const [i, p] of w.entries()) { const g = fresh(12 + i); match(g, p, 90, 60, sane); const l = match(g, bot(), 100, 60, sane); expect(won(l).length, String(i)).toBeGreaterThanOrEqual(2); } });
  it('闭着眼打拍子，怎么都不如看着线：一样长的时间里钓上来的少得多', () => { const run = (p: () => (s: SeaState) => SeaInput) => [3, 14, 25].reduce((a, k) => a + won(match(fresh(k), p(), 200)).length, 0), see = run(() => bot()); for (const [T, on] of [[0.2, 0.1], [0.5, 0.25], [1, 0.6], [1.5, 1]] as const) expect(run(() => (s) => ({ x: 0, y: 0, reel: s.t % T < on })), `${T} 秒一拍`).toBeLessThan(see * 0.6); });
});

describe('旧存档', () => {
  it('存档坏了一块（空的、缺的、不成样子的）照样开得起来，还能接着钓', () => { for (const [i, o] of ([{ mako: 3, mahi: 3, tempers: null, coats: null, tricks: null }, { tempers: null }, { mako: null, mahi: null, dry: null }, null] as unknown as Partial<Tally>[]).entries()) { const g = new Sea(OPEN, 40 + i, { tally: o }) as unknown as Guts, l = match(g, bot(), 70, 60, sane); expect(won(l).length, String(i)).toBeGreaterThan(0); expect(Object.keys(g.s.tally.coats).length).toBeGreaterThan(0); } });
  it('老版本存的收获没有图鉴、保底、完美这些：接着玩，数目都对得上', () => {
    const olds = [{ sardine: 12, mahi: 3, mako: 2, bestMako: 3.1, bestMahi: 1.2, haul: 9, freed: true, tricks: { turn: 1 }, tempers: { plain: 2 } }, { mako: 1 }, { sardine: 3, mahi: 1, mako: 0, bestMako: 0, bestMahi: 1, haul: 3, freed: false, tricks: {} }, {}] as unknown as Partial<Tally>[];
    for (const [i, o] of olds.entries()) { const keep = JSON.stringify(o), g = fresh(20 + i, o), T = g.s.tally, n0 = T.mako + T.mahi; for (const k of ['sardine', 'mahi', 'mako', 'dry', 'dryStar', 'perfect', 'bestMako'] as const) expect(Number.isFinite(T[k]), k).toBe(true); const l = match(g, bot(), 90, 60, sane); expect(won(l).length).toBeGreaterThan(0); expect(T.mako + T.mahi - n0).toBe(won(l).length); expect(Object.keys(T.coats).length).toBeGreaterThan(0); expect(JSON.stringify(o), '传进来的存档不许被改').toBe(keep); expect(g.s.skiff.mood).toBe(o.freed ? 'moor' : 'stuck'); const again = new Sea(OPEN, 5, { tally: JSON.parse(JSON.stringify(T)) as Tally }); expect(again.s.tally).toEqual(T); }
  });
});
