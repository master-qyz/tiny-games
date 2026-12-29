// 「一片海」样片的规则（sea/）。守的是主人的两个问题：换一种鱼、换一种开法，结果是不是真的不一样；不钓鱼时有没有别的事可做、做过的事留不留得下。
import { describe, expect, it } from 'vitest';
import type { SeaInput } from '../sea/api';
import { SeaBot, type Lure } from '../sea/bot';
import { BAY, EDGE, GATE, O, REEFS, ROCKS, at, uv } from '../sea/map';
import { F, NONE, OPEN, WAYS, bout, dodge, fx, fz, haul, hooked, med, sea, tow } from '../sea/measure';
import { Sea } from '../sea/sim';
import { G } from '../sea/spec';

const many = <T>(n: number, f: (seed: number) => T) => Array.from({ length: n }, (_, i) => f(i + 1)), landed = (r: { end: string }) => r.end === 'air' || r.end === 'board';
const tries = (kind: 'mahi' | 'mako', way: string, n = 8) => many(n, (k) => bout(way === '绕柱' ? hooked(kind, k, 60, 20) : hooked(kind, k), WAYS[way]!(k), 40));

describe('船', () => {
  it('推哪边就往哪边开：一秒多跑起来，半秒多掉过头', () => {
    const g = sea(1, 0, -20), b = g.s.boat; g.s.fish.length = 0; for (let i = 0; i < 90; i++) g.tick(F, { x: 1, y: 0, reel: false }); expect(b.speed).toBeGreaterThan(12); expect(uv(b.x, b.z).u, '推右就往屏幕右边').toBeGreaterThan(8);
    let t = 0; const v = uv(b.x, b.z).v; for (; t < 2; t += F) { g.tick(F, { x: 0, y: 1, reel: false }); if (Math.abs(Math.atan2(Math.sin(b.yaw - Math.PI), Math.cos(b.yaw - Math.PI))) < 0.15) break; } expect(t).toBeLessThan(0.9); for (let i = 0; i < 60; i++) g.tick(F, { x: 0, y: 1, reel: false }); expect(uv(b.x, b.z).v - v, '推上就往屏幕里').toBeGreaterThan(8);
  });
  it('随便乱开三分钟：不穿礁石、不出界、没有坏数，结果与帧率基本无关', () => {
    for (const seed of [2, 5]) { const g = sea(seed), s = g.s, b = s.boat; let d = 0; for (let i = 0; i < 180 * 60; i++) { if (i % 130 === 0) d += Math.sin(i * 1.7 + seed) * 2.4; g.tick(F, { x: Math.cos(d), y: Math.sin(d), reel: Math.sin(i * 0.02) > 0.3 }); for (const c of ROCKS) if (!(b.air && b.y > c.h)) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(c.r + G.boat.r - 0.35); expect(Math.hypot(b.x - O.x, b.z - O.z)).toBeLessThan(EDGE + 14); expect(Number.isFinite(b.x + b.z + b.vx + s.rope.span + s.rope.tension)).toBe(true); for (const f of s.fish) expect(Number.isFinite(f.x + f.y + f.z + f.yaw + f.roll)).toBe(true); } }
    const run = (hz: number) => { const g = sea(4, 0, -20); g.s.fish.length = 0; for (let i = 0; i < 3 * hz; i++) g.tick(1 / hz, { x: Math.sin(i / hz), y: 1, reel: false }); return g.s.boat; }, a = run(30), c = run(120); expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeLessThan(1);
  });
  it('同一个种子、同样的手，结果一模一样', () => { const run = () => { const g = sea(9), bot = new SeaBot({ fight: 'matador' }); for (let i = 0; i < 40 * 60; i++) g.tick(F, bot.play(g.s)); return JSON.stringify([g.s.boat, g.s.tally, g.s.fish]); }; expect(run()).toBe(run()); });
  it('鱼不许瞬移：每一帧挪动都不超过它此刻的速度', () => {
    for (const seed of [3, 8]) { const g = sea(seed), bot = new SeaBot({ fight: 'matador' }), was = new Map<number, { x: number; y: number; z: number; m: string }>(); for (let i = 0; i < 120 * 60; i++) { g.tick(F, bot.play(g.s)); for (const f of g.s.fish) { const p = was.get(f.id); if (p && p.m !== 'gone' && f.mood !== 'gone') expect(Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z), `${f.kind} ${p.m}→${f.mood}`).toBeLessThan(0.75); was.set(f.id, { x: f.x, y: f.y, z: f.z, m: f.mood }); } } }
  });
});

describe('换一种鱼，就得换一种办法', () => {
  it('鲨鱼：死拽、傻跟、光收线、直着跑都拿不下；等它冲过来急转，能行', () => { for (const w of ['死拽', '跟着', '只收线', '直冲']) expect(tries('mako', w).filter(landed).length, w).toBeLessThanOrEqual(2); const r = tries('mako', '斗牛'); expect(r.filter(landed).length).toBeGreaterThanOrEqual(7); expect(med(r.filter(landed).map((q) => q.t))).toBeLessThan(20); });
  it('对付鲯鳅那套拿来对付鲨鱼没用', () => { expect(tries('mako', '抢落点').filter(landed).length).toBeLessThanOrEqual(2); });
  it('鲯鳅：抢到落点前头去接，比跟在屁股后头、比死拽都快得多', () => { const t = (w: string) => { const r = tries('mahi', w); return { n: r.filter(landed).length, air: r.filter((q) => q.end === 'air').length, t: med(r.map((q) => q.t)) }; }, a = t('抢落点'), b = t('跟着'), c = t('死拽'), d = t('斗牛'); expect(a.n).toBe(8); expect(a.air, '凌空接住').toBeGreaterThanOrEqual(6); expect(a.t).toBeLessThan(b.t * 0.75); expect(a.t).toBeLessThan(c.t * 0.5); expect(a.t).toBeLessThan(d.t * 0.5); expect(tries('mahi', '直冲').filter(landed).length).toBeLessThanOrEqual(1); });
  it('沙丁：直着冲捞几条，先绕着赶紧了再冲，一捞一大片', () => { const a = many(6, (s) => haul(s, 0)), b = many(6, (s) => haul(s, 2)); expect(med(a)).toBeGreaterThanOrEqual(1); expect(med(a)).toBeLessThanOrEqual(8); expect(med(b)).toBeGreaterThanOrEqual(20); });
  it('没有一招能通吃三种鱼', () => { for (const w of Object.keys(WAYS)) { const mako = tries('mako', w, 6), mahi = tries('mahi', w, 6), good = +(mako.filter(landed).length >= 4) + +(mahi.filter(landed).length >= 4 && med(mahi.map((r) => r.t)) < 11); expect(good, w).toBeLessThanOrEqual(1); } });
});

describe('同一条鲨鱼，不止一种解法', () => {
  it('急转有讲究：早早转、及时转多半能翻它，眼看撞上才转就晚了，不转准被撞', () => { const flips = (late: number) => many(12, (s) => dodge(s, late)).filter((r) => r === 'flip').length, hit = (late: number) => many(12, (s) => dodge(s, late)).filter((r) => r === 'ram').length; expect(flips(1.3)).toBeGreaterThanOrEqual(9); expect(hit(0.5)).toBeGreaterThanOrEqual(8); expect(hit(-1)).toBeGreaterThanOrEqual(8); });
  it('同样的开法，绳子挂上礁柱就把它绊翻，海里没柱子就不行', () => {
    const run = (seed: number, pillar: boolean) => { const g = hooked('mako', seed), s = g.s, b = s.boat, f = s.hooked!, c = ROCKS.find((r) => Math.abs(uv(r.x, r.z).u - 26) < 1)!; if (!pillar) s.rocks = []; const th = seed * 0.7, ux = Math.cos(th), uz = Math.sin(th), nx = -uz, nz = ux; b.x = c.x - ux * 13 - nx * 2.6; b.z = c.z - uz * 13 - nz * 2.6; b.vx = nx * 9; b.vz = nz * 9; b.yaw = f.yaw = Math.atan2(-ux, -uz); f.x = c.x + ux * 5 - nx * 2.6; f.z = c.z + uz * 5 - nz * 2.6; f.vx = ux * 14; f.vz = uz * 14; f.dur = 4; f.t = 0; s.rope.len = 18; (g as unknown as { mind: Map<number, { calm: number }> }).mind.get(f.id)!.calm = 0; for (let i = 0; i < 3 / F; i++) { g.tick(F, { ...SeaBot.go(s, b.x + nx * 20 - ux * 4, b.z + nz * 20 - uz * 4), reel: true }); for (const e of g.ev) if (e.k === 'flip') return e.how; } return ''; };
    expect(many(8, (s) => run(s, true)).filter((h) => h === 'pillar').length).toBeGreaterThanOrEqual(7); expect(many(8, (s) => run(s, false)).filter(Boolean).length).toBeLessThanOrEqual(1);
  });
  it('骗它一头撞上礁石，它自己就晕了', () => { let n = 0; for (let seed = 1; seed <= 8; seed++) { const g = hooked('mako', seed), s = g.s, f = s.hooked!, c = ROCKS.find((r) => Math.abs(uv(r.x, r.z).u - 60) < 1)!; f.x = c.x + 14; f.z = c.z; f.yaw = Math.PI / 2; f.vx = -15; f.vz = 0; f.deed = 'charge'; f.t = 0.5; f.dur = 3; s.boat.x = c.x - c.r - 4; s.boat.z = c.z; s.boat.vx = s.boat.vz = 0; for (let i = 0; i < 2 / F; i++) { g.tick(F, NONE); if (g.ev.some((e) => e.k === 'flip' && e.how === 'crash')) { n++; break; } } } expect(n).toBeGreaterThanOrEqual(6); });
});

describe('引鱼', () => {
  it('鲯鳅只扑跳出水面的饵；横着甩饵，鲨鱼来得比鲯鳅勤', () => { const first = (lure: Lure, seed: number) => { const g = sea(seed), bot = new SeaBot({ lure }); for (let i = 0; i < 50 / F; i++) { g.tick(F, bot.lure(g.s)); for (const e of g.ev) if (e.k === 'bite') return e.kind; } return ''; }; expect(many(8, (s) => first('hop', s)).filter((k) => k === 'mahi').length).toBeGreaterThanOrEqual(5); for (const l of ['swing', 'drag'] as const) expect(many(8, (s) => first(l, s)).filter((k) => k === 'mako').length, l).toBeGreaterThanOrEqual(6); });
  it('钩上的鲯鳅自己也是饵：鲨鱼会来抢', () => { let n = 0; for (let seed = 1; seed <= 6; seed++) { const g = sea(seed, 40, 10), s = g.s, f = s.fish.find((q) => q.kind === 'mahi' && !q.big)!, m = s.fish.find((q) => q.kind === 'mako')!; f.x = s.boat.x + 8; f.z = s.boat.z; m.x = f.x + 12; m.z = f.z; s.rope.tail = 'bait'; g.bite(f, false); for (let i = 0; i < 25 / F; i++) { g.tick(F, NONE); if (g.ev.some((e) => e.k === 'steal')) { n++; expect(s.hooked!.kind).toBe('mako'); break; } } } expect(n).toBeGreaterThanOrEqual(4); });
});

describe('不钓鱼也有事做，做过的留得下', () => {
  it('往外拽，小船十几秒就出来；反着拽一动不动', () => { for (const t of many(3, (s) => tow(s, 1))) { expect(t).toBeGreaterThan(4); expect(t).toBeLessThan(22); } expect(tow(1, -1, 25)).toBe(Infinity); });
  const inside = (g: ReturnType<typeof sea>) => { const p = uv(g.s.boat.x, g.s.boat.z); return Math.hypot(p.u - BAY.u, p.v - BAY.v) < BAY.r - 4; };
  const push = (g: ReturnType<typeof sea>, p: { x: number; z: number }, secs: number) => { for (let i = 0; i < secs / F && !inside(g); i++) g.tick(F, { ...SeaBot.go(g.s, p.x, p.z), reel: false }); return inside(g); };
  it('水道堵着时开不进内湾，救走小船就开得进去，下回再来也还是通的', () => {
    const shut = sea(1, GATE.u + 14, GATE.v + 3); shut.s.baits = 0; shut.s.rope.tail = 'none'; expect(push(shut, at(BAY.u, BAY.v), 8)).toBe(false);
    const g = sea(1, GATE.u + 7, GATE.v), bot = new SeaBot(); g.s.fish.length = 0; let moored = false; for (let i = 0; i < 60 / F && !moored; i++) { g.tick(F, g.s.skiff.mood === 'stuck' || g.s.skiff.mood === 'tow' ? bot.tug(g.s) : { x: 0, y: 0, reel: false }); moored = g.ev.some((e) => e.k === 'moor'); } expect(moored).toBe(true); expect(g.s.tally.freed).toBe(true); const p = at(GATE.u + 12, GATE.v); g.s.boat.x = p.x; g.s.boat.z = p.z; expect(push(g, at(BAY.u + 12, BAY.v - 8), 8)).toBe(true);
    const again = new Sea(OPEN, 2, { freed: true }); expect(again.s.skiff.mood).toBe('moor');
  });
  it('浅礁贴着水怎么都过不去；骑上一道浪，浪碎时把船抛过去', () => { const go = (wait: number, calm = false) => { const g = sea(1, -72, calm ? -10 : -50); g.s.fish.length = 0; if (calm) { g.s.swells.length = 0; (g as unknown as { swellT: number }).swellT = 1e9; } for (let i = 0; i < wait * 60; i++) g.tick(F, NONE); for (let i = 0; i < 14 / F; i++) { g.tick(F, { x: 0, y: 1, reel: false }); if (uv(g.s.boat.x, g.s.boat.z).v > 22) return true; } return false; }; expect(Array.from({ length: 10 }, (_, i) => go(i * 0.65)).filter(Boolean).length).toBeGreaterThanOrEqual(9); expect(go(0, true)).toBe(false); expect(REEFS.length).toBe(2); });
  it('飞进内湾的人不会被关在里头：从里往外顶几下，小船就松了', () => { const g = sea(1, GATE.u - 14, GATE.v), s = g.s, out = { x: fx(GATE.out), z: fz(GATE.out) }; s.fish.length = 0; s.baits = 0; let t = 0; for (; t < 30 && !s.tally.freed; t += F) { void out; const p = at(GATE.u - 13, GATE.v), back = t % 3.6 < 1.4; g.tick(F, { ...(back ? SeaBot.go(s, p.x, p.z) : SeaBot.go(s, s.skiff.x, s.skiff.z)), reel: false }); } expect(t).toBeLessThan(25); });
  it('不会玩死：饵用光了，冲一冲沙丁群就又有了', () => { const g = sea(3); g.s.baits = 0; const c = g.s.schools[0]!; const i0: SeaInput = NONE; void i0; for (let i = 0; i < 30 / F && g.s.rope.tail !== 'bait'; i++) g.tick(F, { ...SeaBot.go(g.s, c.cx, c.cz), reel: false }); expect(g.s.rope.tail).toBe('bait'); });
});
void fx; void fz;
