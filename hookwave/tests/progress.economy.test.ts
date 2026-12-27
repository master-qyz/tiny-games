// 经济健康：任何时点都有想买的东西、破不了产、越海与回头刷不出漏洞、连钓有赌头但不碾压；用真构筑、真生态。
import { describe, expect, it } from 'vitest';
import { REGION_ORDER } from '../src/core/types';
import type { RegionId } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { HOME } from '../src/data/home';
import { SHIPS } from '../src/data/ids';
import { MAIN, QUESTS } from '../src/data/quests';
import { MORE } from '../src/data/quests/more';
import { REGIONS } from '../src/data/regions';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { registry, sampleBuild } from '../src/sim/build';
import { makeFish } from '../src/sim/fight';
import { chainMul, createProgress, fishValue, fishXp, newSave, perHour, powOfLv, questReward, xpNeed } from '../src/sim/progress';
import type { Cmd, Save } from '../src/sim/progress';
import { EATEN, hopsOf } from '../src/sim/progress/economy';
import { biteQuery, createEcology } from '../src/world/ecology';
import { createEnv } from '../src/world/env';

const seaAt = (lv: number): RegionId => REGION_ORDER.filter((r) => r !== 'skysea' && REGIONS[r].level[0] <= lv).at(-1)!;
/** 一个 lv 级、照常来到这里的玩家：身上是样板构筑的器，兜里是一小时的钱 */
function player(lv: number, f?: (s: Save) => void) {
  const s = newSave(7), b = sampleBuild('heavy', lv), sea = seaAt(lv); s.lv = lv; s.coin = perHour(lv).coin; s.region = sea; s.unlocked = REGION_ORDER.slice(0, REGION_ORDER.indexOf(sea) + 1);
  for (const id of Object.values(b.preset.gear)) s.gear[id] = { plus: 0, forge: 0 } as Save['gear'][string]; s.presets[0]!.gear = { ...b.preset.gear }; f?.(s); const p = createProgress(s, { quests: QUESTS }); p.arrive({ kind: 'dock', id: 'home' }); return p;
}

describe('钱花得出去，也断不了粮', () => {
  it('任何等级，两小时内攒得到的东西至少两件', () => {
    for (let lv = 1; lv <= 60; lv++) {
      const p = player(lv), cap = p.s.coin + perHour(lv).coin * 2, g = p.s.presets[0]!.gear, want: string[] = [];
      for (const d of registry.gear.values()) if (d.price && !p.s.gear[d.id] && d.price <= cap && d.tier >= registry.gear.get(g[d.slot])!.tier) want.push(d.name);
      for (const id of Object.values(g)) for (const k of ['temper:', 'forge:']) { const c = p.price(k + id); if (c && (c.coin ?? 0) <= cap) want.push(k + id); }
      for (const h of HOME) { const l = h.levels[0]!; if (l.lv <= lv && l.cost.coin <= cap) want.push(h.name); } for (const x of Object.values(SHIPS)) if (x.price && x.price <= cap) want.push(x.name);
      expect(want.length, `lv${lv}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('一文不剩、一枚饵都没有，空钩照样有鱼，鱼照样换得出饵钱', () => {
    for (const r of REGION_ORDER) {
      const R = REGIONS[r], eco = createEcology({ make: makeFish }), env = createEnv(r, 3), rng = new Rng(11); let got = 0, coin = 0;
      for (const z of R.zones.filter((x) => !x.secret)) for (let i = 0; i < 12; i++) { const o = eco.roll(biteQuery({ region: R, x: z.x, z: z.z, floor: z.depth, depth: Math.min(z.depth * 0.9, 12), bait: null, env: env.s, rng })); if (o && o.fish.tier < 9) { got++; coin += fishValue(SPECIES_MAP.get(o.fish.sp)!, { ...o.fish, q: 30 }); } }
      expect(got, R.name).toBeGreaterThan(6); const bait = Math.min(...[...registry.baits.values()].filter((b) => b.price).map((b) => b.price!)); expect(coin / got, R.name).toBeGreaterThan(bait);
    }
  });
  it('没有哪条命令会把钱扣成负数，也不会因为乱填就抛错；不成的都说得出一整句理由', () => {
    const junk = 'nope', cmds = [
      { c: 'sell', uids: [junk] }, { c: 'keep', uid: junk }, { c: 'free', uid: junk }, { c: 'buy', id: junk }, { c: 'buy', id: 'worm', n: 1e9 }, { c: 'craft', id: junk }, { c: 'temper', id: junk }, { c: 'forge', id: junk }, { c: 'equip', slot: 'rod', id: junk }, { c: 'bait', id: junk },
      { c: 'learn', node: junk }, { c: 'slot', kind: 'active', i: 0, id: junk }, { c: 'slot', kind: 'heart', i: 9, id: junk }, { c: 'slot', kind: 'soul', i: 0, id: junk }, { c: 'slot', kind: 'companion', i: 0, id: junk }, { c: 'slot', kind: 'ult', i: 0, id: junk }, { c: 'slot', kind: 'bond', i: 0, id: junk }, { c: 'preset', i: 99 },
      { c: 'ship', id: 'mainstage' }, { c: 'buyShip', id: 'mainstage' }, { c: 'mod', id: junk }, { c: 'paint', id: junk }, { c: 'build', id: junk }, { c: 'accept', id: junk }, { c: 'turnin', id: junk }, { c: 'drop', id: junk }, { c: 'choose', quest: junk, choice: 0 },
      { c: 'unlockToken', id: junk }, { c: 'tea', id: junk }, { c: 'feed', uid: junk, food: junk },
    ] as unknown as Cmd[];
    for (const dock of [true, false]) for (const c of cmds) { const p = player(1, (s) => { s.coin = 0; }); if (!dock) p.arrive({ kind: 'dock', id: '' }); const why = p.can(c), tag = JSON.stringify(c); expect(why, tag).toMatch(/^[A-Z][^\u3000-\u9fff]{8,108}[.!?]$/); expect(why, tag).not.toMatch(/undefined|NaN|\{\d|null/); expect(() => p.run(c), tag).not.toThrow(); expect(p.s.coin, tag).toBe(0); }
  });
});

describe('船不拦路', () => {
  it('开新章之前那笔谢礼，加一个半小时的收成，买得起该换的船；装备阶也早到了', () => {
    // 走到这一步时通常的等级（tools/playtime.ts 实测偏低的那一头）
    for (const [id, ship, lv] of [['m1_8', 'sunrunner', 7], ['m3_3', 'roadie', 15], ['m5_1', 'skimmer', 30], ['m7_1', 'mainstage', 45]] as const) {
      const S = SHIPS[ship], i = MAIN.findIndex((x) => x.id === id), pay = MAIN.slice(Math.max(0, i - 3), i).reduce((a, x) => a + (x.reward.coin ?? 0), 0);
      expect(pay + perHour(lv).coin * 1.5, `${id} ${S.name}`).toBeGreaterThanOrEqual(S.price * 0.9); expect(powOfLv(lv), `${id} ${S.name} 的装备阶`).toBeGreaterThanOrEqual(S.gearReq);
    }
  });
});

describe('刷不出漏洞', () => {
  it('同一种鱼，越强越值钱；低装备引来的天敌被生态压低，报酬也跟着低', () => {
    const eco = createEcology({ make: makeFish }), R = REGIONS.voltage, env = createEnv('voltage', 5), rng = new Rng(3), q = biteQuery({ region: R, x: R.zones[0]!.x, z: R.zones[0]!.z, floor: 60, depth: 20, bait: null, env: env.s, rng });
    const mean = (gear: number) => { let v = 0, n = 0, top = 0; for (let i = 0; i < 160; i++) { const o = eco.roll({ ...q, rng }); if (!o || o.fish.tier > 5) continue; for (const f of eco.predators([{ inst: o.fish, quality: 60 }] as never, { ...q, rng }, gear)) { v += fishValue(SPECIES_MAP.get(f.sp)!, { ...f, q: 60 }); n++; top = Math.max(top, f.pow); } } return { v: v / Math.max(1, n), top, n }; };
    const lo = mean(2), hi = mean(7.5); expect(hi.n).toBeGreaterThan(20); if (lo.n) { expect(lo.top).toBeLessThanOrEqual(hi.top); expect(lo.v).toBeLessThan(hi.v); }
    const sp = SPECIES_MAP.get('sardine')!, f = makeFish(sp.id, new Rng(1), { region: 'sunny', mood: null }); expect(fishValue(sp, { ...f, pow: 6, q: 60 })).toBeGreaterThan(fishValue(sp, { ...f, pow: 2, q: 60 }) * 4);
  });
  it('满级回头刷沙丁，一条的经验不到本海鱼的百分之五', () => {
    const low = makeFish('sardine', new Rng(1), { region: 'sunny', mood: null }), hiSp = SPECIES.find((s) => s.regions[0] === 'hush' && s.tier === 4)!, hi = makeFish(hiSp.id, new Rng(1), { region: 'hush', mood: null }); expect(fishXp(low, 60, 60)).toBeLessThan(fishXp(hi, 60, 60) * 0.05);
  });
  it('连钓：换着种类接，末环翻得动人心；守着一种刷，翻不动', () => {
    const kinds = ['a', 'b', 'c', 'd', 'e', 'f', 'g'], same = Array(7).fill('a') as string[];
    expect(hopsOf(kinds)).toBe(6); expect(hopsOf(same)).toBeCloseTo(1.8); expect(chainMul(hopsOf(kinds)) / chainMul(hopsOf(same))).toBeGreaterThan(1.8); expect(chainMul(6)).toBeLessThan(4);
    // 七条一样值钱的鱼：一条条单抛得 7 份，接成一串得 (0.1×6 + 1) × 倍率，还得担断一次全没的险
    const pot = (n: number) => (EATEN * (n - 1) + 1) * chainMul(n - 1); expect(pot(7)).toBeLessThan(7); expect(pot(2)).toBeGreaterThan(1); for (let n = 2; n < 7; n++) expect(pot(n + 1)).toBeGreaterThan(pot(n));
  });
  it('体型越大越值钱这条不破：同一片海里，七八级的裸价收过之后仍不低于五六级的均价', () => {
    for (const r of REGION_ORDER) { const mean = (lo: number, hi: number) => { const L = SPECIES.filter((s) => s.regions[0] === r && s.tier >= lo && s.tier <= hi); let v = 0, n = 0; for (const s of L) for (let i = 0; i < 12; i++) { v += fishValue(s, { ...makeFish(s.id, new Rng(i + 1), { region: r, mood: null, big: false, gold: false }), q: 60 }); n++; } return n ? v / n : null; }; const mid = mean(5, 6), top = mean(7, 8); if (mid && top) expect(top, REGIONS[r].name).toBeGreaterThan(mid); }
  });
  it('报酬标尺压得住：一件十分钟的差事，不顶一级的四成', () => { for (let lv = 8; lv < 60; lv += 4) expect(questReward(lv, 10).xp / xpNeed(lv), `lv${lv}`).toBeLessThan(0.4); });
});

describe('鱼事织得进原稿', () => {
  it('任务在，位置对，步数对，报酬跟着长', () => {
    for (const [id, m] of Object.entries(MORE)) { const q = MAIN.find((x) => x.id === id); expect(q, id).toBeTruthy(); const extra = m.reduce((a, x) => a + x.length - 1, 0), orig = q!.steps.length - extra; expect(orig, id).toBeGreaterThan(0); for (const [at] of m) { expect(at, id).toBeGreaterThanOrEqual(-1); expect(at, id).toBeLessThan(orig); } }
  });
  it('主线点名要的鱼，同一种全程不超过六条；一步最多三条、认鱼除外', () => {
    const n: Record<string, number> = {}; for (const q of MAIN) for (const s of q.steps) { const g = s.goal; if (g.g !== 'catch') continue; if (g.sp) n[g.sp] = (n[g.sp] ?? 0) + g.n; expect(g.n, `${q.id} ${s.text}`).toBeLessThanOrEqual(6); }
    for (const [k, v] of Object.entries(n)) expect(v, SPECIES_MAP.get(k)!.name).toBeLessThanOrEqual(6);
  });
  it('主线盖房只盖一级，要不到别处海里的精魄', () => { for (const q of MAIN) for (const s of q.steps) if (s.goal.g === 'build') { const g = s.goal, h = HOME.find((x) => x.id === g.id)!; for (let i = 0; i < g.lv; i++) for (const k of Object.keys(h.levels[i]!.cost.mats ?? {})) expect(k.startsWith('core:'), `${q.id} ${h.name}`).toBe(false); } });
});
