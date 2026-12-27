// 三片北海（Aurora Shelf、The Hush、Skysea）的鱼种与 Samples 自检；文案一条管后五片海：数量、字段、连段、食物链、鱼魄规矩，钩子用假 ctx 全触发一遍。
import { describe, expect, it } from 'vitest';
import { SCHOOLS, type MoveId, type RegionId, type Species, type Tech } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { BASE_STATS, type ActiveMove, type DamageInfo, type FightCtx, type FightState, type HurtInfo, type Passive, type Prop, type PropHooks, type StatusId, type Zone } from '../src/sim/fight/api';
import { MOVES, MOVE_MAP } from '../src/data/moves';
import { REGIONS } from '../src/data/regions';
import { FX_ELEM, FX_FORM, PROP_KINDS } from '../src/data/ids';
import { bot, createFight, makeFish, plainLoadout, plainSetup } from '../src/sim/fight';
import { compileLoadout, levelFor, sampleBuild } from '../src/sim/build';
import { chainPath } from '../src/world/ecology';
import { SPECIES_MAP } from '../src/data/species';
import { AURORA } from '../src/data/species/aurora';
import { HUSH } from '../src/data/species/hush';
import { SKYSEA } from '../src/data/species/skysea';
import { VOLTAGE } from '../src/data/species/voltage';
import { NEON } from '../src/data/species/neon';
import { SOULS } from '../src/data/souls';
import { lint } from '../tools/textrules';
import { SOULS_AURORA } from '../src/data/souls/aurora';
import { SOULS_HUSH } from '../src/data/souls/hush';
import { SOULS_SKYSEA } from '../src/data/souls/skysea';

const SEAS: { r: RegionId; fish: Species[]; souls: Record<string, Passive>; n: number }[] = [
  { r: 'aurora', fish: AURORA, souls: SOULS_AURORA, n: 18 }, { r: 'hush', fish: HUSH, souls: SOULS_HUSH, n: 18 }, { r: 'skysea', fish: SKYSEA, souls: SOULS_SKYSEA, n: 13 },
];
const ALL = SEAS.flatMap((s) => s.fish), SOUL = SEAS.flatMap((s) => Object.entries(s.souls));
const tech = (id: MoveId) => MOVE_MAP.get(id)!.tech;
const main = (s: Species): Tech => tech([...s.moves].sort((a, b) => (b.w ?? 1) - (a.w ?? 1))[0]!.id);
const eats = (p: Species, q: Species) => !!p.eats?.some((e) => e === q.clan || e === q.id);

describe('鱼种', () => {
  it('数量与级别', () => {
    for (const { r, fish, n } of SEAS) {
      expect(fish.length, r).toBe(n); for (const s of fish) expect(s.regions, s.id).toContain(r);
      const norm = fish.filter((s) => s.tier <= 8), tiers = new Set(norm.map((s) => s.tier)); expect(norm.length).toBe(r === 'skysea' ? 12 : 16); for (let t = 1; t <= 8; t++) expect(tiers.has(t as Species['tier']), `${r} ${t} 级`).toBe(true);
      expect(fish.filter((s) => s.tier === 9).length).toBe(r === 'skysea' ? 0 : 1); expect(fish.filter((s) => s.tier === 10).length).toBe(1);
      expect(norm.filter((s) => s.chainOnly).length, r).toBeGreaterThanOrEqual(2);
    }
    for (const k of ['id', 'name', 'epithet', 'lore', 'tactic'] as const) expect(new Set(ALL.map((s) => s[k])).size, k).toBe(ALL.length);
  });
  it('字段合理：深度、长度、颜色、钓点、天气', () => {
    for (const s of ALL) {
      const R = REGIONS[s.regions[0]!]; expect(s.len[0], s.id).toBeLessThan(s.len[1]); expect(s.depth[0], s.id).toBeLessThan(s.depth[1]); expect(s.k).toBeGreaterThan(0.0005); expect(s.k).toBeLessThan(0.08);
      expect(s.baits.length, s.id).toBeGreaterThan(0);
      const kinds = new Set(R.zones.map((z) => z.kind)); if (s.tier < 9) expect(s.zones.some((z) => kinds.has(z) || ['shore', 'open'].includes(z) && !R.sea.cloudSea), s.id).toBe(true);
      for (const id of s.spots ?? []) expect(R.zones.some((z) => z.id === id), `${s.id}:${id}`).toBe(true); for (const w of s.weathers ?? []) expect(R.weather.some((x) => x.id === w), `${s.id}:${w}`).toBe(true);
      const cols = [s.look.col.back, s.look.col.side, s.look.col.belly, s.look.col.fin]; for (const c of cols) for (const x of c) { expect(x, s.id).toBeGreaterThanOrEqual(0); expect(x, s.id).toBeLessThanOrEqual(0.95); }
      for (const x of Object.values(s.stat)) { expect(x, s.id).toBeGreaterThanOrEqual(0.4); expect(x, s.id).toBeLessThanOrEqual(2); }
      if (s.tier >= 9) expect(s.pow, s.id).toBeGreaterThanOrEqual(9.5); else expect(s.pow, s.id).toBeUndefined();
    }
  });
  it('动机音各不相同', () => {
    for (const s of ALL) { expect(s.motif.notes.length, s.id).toBeGreaterThanOrEqual(2); expect(s.motif.beats.length, s.id).toBe(s.motif.notes.length); expect(s.motif.bpm).toBeGreaterThan(30); }
    expect(new Set(ALL.map((s) => s.motif.notes.join())).size).toBe(ALL.length);
  });
  it('招式参数都是那一招认得的', () => { for (const s of ALL) for (const m of s.moves) for (const k of Object.keys(m.p ?? {})) expect(k in (MOVE_MAP.get(m.id)!.p ?? {}), `${s.id} ${m.id}.${k}`).toBe(true); });
  it('连段规矩', () => {
    for (const s of ALL) {
      const q = s.strings ?? [], own = new Map(s.moves.map((m) => [m.id, m])), need = s.tier <= 2 ? 0 : s.tier <= 4 ? 1 : s.tier <= 6 ? 2 : 3;
      if (!need) expect(q.length, s.id).toBe(0); else if (s.tier < 9 || s.id !== 'atlas') expect(q.length, s.id).toBeGreaterThanOrEqual(need); if (need === 3 && s.id !== 'atlas') expect(q.some((x) => x.seq.length >= 3), s.id).toBe(true);
      for (const x of q) x.seq.forEach((m, i) => {
        const ref = own.get(m); expect(ref, `${s.id}:${m}`).toBeTruthy(); if (tech(m) === 'steer') expect(i, `${s.id} 驭类只能收尾`).toBe(x.seq.length - 1);
        expect(x.from ?? 1, `${s.id}:${x.seq.join('→')} 早于 ${m} 解锁`).toBeGreaterThanOrEqual(Math.max(ref!.from ?? 1, MOVE_MAP.get(m)!.minStage ?? 1)); if (s.tier <= 6) expect(x.from ?? 1, s.id).toBeLessThanOrEqual(2);
      });
    }
  });
  it('主手法铺开', () => {
    for (const { r, fish } of SEAS) { const n = new Map<Tech, number>(), norm = fish.filter((s) => s.tier <= 8); for (const s of norm) n.set(main(s), (n.get(main(s)) ?? 0) + 1); expect(n.size, r + JSON.stringify([...n])).toBeGreaterThanOrEqual(r === 'hush' ? 16 : 11); expect(Math.max(...n.values()), r).toBeLessThanOrEqual(3); }
    const w = HUSH.find((s) => s.tier === 9)!; expect(new Set(w.moves.map((m) => tech(m.id))).size, '无名每种手法都会').toBe(new Set(MOVES.map((m) => m.tech)).size);
  });
  it('食物链：两条以上不同的链接得到海主，天海接到两位只吃活饵的大家伙', () => {
    for (const { r, fish } of SEAS) {
      const ends = r === 'skysea' ? fish.filter((s) => s.chainOnly && s.tier === 8) : fish.filter((s) => s.tier === 9), start = fish.filter((s) => s.tier <= 3 && !s.chainOnly);
      const chains: string[][] = []; const walk = (p: Species, path: string[]) => { if (ends.includes(p)) { chains.push(path); return; } if (path.length > 7) return; for (const q of fish) if (q.tier > p.tier && q.tier - p.tier <= 3 && q.tier <= 9 && eats(q, p)) walk(q, [...path, q.id]); };
      for (const s of start) walk(s, [s.id]); for (const e of ends) { const c = chains.filter((x) => x.at(-1) === e.id); expect(new Set(c.map((x) => x[0])).size, e.id).toBeGreaterThanOrEqual(2); }
      for (const s of fish.filter((x) => x.chainOnly && x.tier <= 8)) expect(fish.some((q) => q.tier <= 8 && q.tier <= s.tier && s.tier - q.tier <= 3 && eats(s, q)), s.id + ' 没饭吃').toBe(true);
    }
  });
});

// 后五片海一起看：英文、不超长、不犯禁词、3 阶以上会发光、没有东方部件
const FIVE = [...VOLTAGE, ...NEON, ...ALL], sent = (x: string) => x.split(/[.?!](?:["')]|\s|$)/).filter((y) => y.trim()).length;
const clean = (k: string, id: string, a: number, b: number, p = '') => { expect(k, id).not.toMatch(/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/); expect(k.length, `${id}「${k}」`).toBeGreaterThanOrEqual(a); expect(k.length, `${id}「${k}」`).toBeLessThanOrEqual(b); expect(lint({ k, p, at: id }).map((i) => i.why), `${id}「${k}」`).toEqual([]); };
describe('后五片海的文案与造型', () => {
  it('别称、打法、小传', () => { for (const s of FIVE) { clean(s.name, s.id, 3, 22); clean(s.epithet, s.id, 4, 40); clean(s.tactic, s.id, 50, 230); clean(s.lore, s.id, 50, 220); const n = sent(s.lore); expect(n >= 2 && n <= 6, `${s.id} 小传 ${n} 句`).toBe(true); } for (const k of ['epithet', 'lore', 'tactic'] as const) expect(new Set(FIVE.map((s) => s[k])).size, k).toBe(FIVE.length); });
  it('鲸不上钩：打法里不说已经钩住了它', () => { for (const s of FIVE) if (['beluga', 'orca', 'spermwhale', 'quietwhale', 'atlas', 'crescendo', 'icebreaker'].includes(s.id)) expect(s.tactic, s.id).not.toMatch(/hooked|the hook\b/i); });
  it('造型：3 阶以上有发光纹，没有东方体型与部件，鳍色跟身子拉得开', () => {
    for (const s of FIVE) { const L = s.look; expect(['koi', 'dragon'], s.id).not.toContain(L.body); for (const x of L.extras ?? []) expect(['barbel', 'beard', 'antler', 'lantern', 'halo'], s.id).not.toContain(x); if (s.tier >= 3) expect(L.glow?.amt ?? 0, s.id + ' 要发光').toBeGreaterThanOrEqual(0.5);
      const c = [L.col.back, L.col.side, L.col.belly, L.col.fin].flat(); expect(Math.max(...c), s.id + ' 太暗').toBeGreaterThan(0.5); }
  });
  it('Samples：名字像踏板或唱片名，说明说人话', () => { for (const s of FIVE) { const p = SOULS[s.id]!; clean(p.name, s.id, 3, 22, 'x.name'); const d = [1, 2, 3].map((l) => p.desc(l)); for (const x of d) { clean(x, s.id, 40, 460); expect(x, s.id).toMatch(/[.!?]$/); expect(x, s.id).not.toMatch(/undefined|NaN|\[object|\{\d/); } } expect(new Set(FIVE.map((s) => SOULS[s.id]!.name)).size).toBe(FIVE.length); });
});

const bare = (s: string) => s.replace(/[0-9.]/g, '');
describe('Samples', () => {
  it('一鱼一魄，字段齐全', () => {
    for (const { fish, souls } of SEAS) expect(Object.keys(souls).sort()).toEqual(fish.map((s) => s.id).sort());
    expect(new Set(SOUL.map(([, p]) => p.name)).size).toBe(SOUL.length);
    for (const [id, p] of SOUL) {
      expect(p.id).toBe('soul:' + id); expect(p.max, id).toBe(3);
      expect(Object.keys(p.hooks ?? {}).length, id).toBeGreaterThan(0); expect(p.sig, id).toBeTruthy(); expect(Object.keys(p.mods ?? {}).length, id).toBeLessThanOrEqual(1);
      const great = ALL.find((s) => s.id === id)!.tier >= 9; expect(!!p.tags?.includes('great'), id).toBe(great);
    }
  });
  it('触发与动作不撞车，八派各有所得，通用不过三成', () => {
    const n = new Map<string, number>(); for (const [, p] of SOUL) { const k = p.sig!.on + '/' + p.sig!.verb; n.set(k, (n.get(k) ?? 0) + 1); } for (const [k, x] of n) expect(x, k).toBeLessThanOrEqual(2);
    for (const { r, souls } of SEAS) { const f = new Set(Object.values(souls).map((p) => p.sig!.for)); for (const s of ['heavy', 'flow', 'volt', 'frost', 'crew', 'drift', 'rig', 'remix'] as const) expect(f.has(s), `${r} 缺 ${s}`).toBe(true); }
    expect(SOUL.filter(([, p]) => p.sig!.for === 'any').length / SOUL.length).toBeLessThanOrEqual(0.3);
  });
  it('描述：三阶都说得清，第三阶改的是规则', () => {
    for (const [id, p] of SOUL) {
      const d = [1, 2, 3].map((l) => p.desc(l)); for (const x of d) { expect(x, id).not.toMatch(/undefined|NaN|\[object/); expect(x, id).toMatch(/[.!?]$/); }
      expect(d[0], id).not.toBe(d[1]); expect(bare(d[1]!), id).not.toBe(bare(d[2]!));
    }
  });
});

// ───── 假 ctx：数值随便给，钩子该跑的都跑到 ─────
interface Log { dmg: number; post: number; heal: number; fx: string[]; props: string[]; bad: string[]; acts: number }
function fake(p: Passive, seed: number) {
  const log: Log = { dmg: 0, post: 0, heal: 0, fx: [], props: [], bad: [], acts: 0 }, st = new Map<StatusId, number>(), later: { at: number; f: () => void }[] = [], props: { p: Prop; on?: PropHooks; next: number }[] = []; let inMod = false, busy = false;
  const fish = { x: 0, y: -4, z: -15, stamina: 100, staminaMax: 100, posture: 100, postureMax: 100, stage: 1, stages: 3, statuses: [], sp: AURORA[0], inst: { tier: 5 } };
  const s = { t: 0, phase: 'fight', fish, boat: { x: 0, z: 0, yaw: 0, speed: 1, roll: 0, towed: true, steer: 0 }, line: { out: 20, dist: 20, max: 120, tension: 0.6, zone: 'sweet' as Zone, hp: 60, hpMax: 100, hook: 20, heat: 0, ice: 0, shock: 0 }, jin: 50, jinMax: 100, cds: [0, 1, 2, 3, 4].map(() => ({ t: 0, dur: 10 })), buffs: [] as { id: string; bad?: boolean }[], resources: [], combo: 0, companions: [] as unknown[], props: [], move: undefined as ActiveMove | undefined };
  const act = <T>(name: string, r: T): T => { if (inMod) log.bad.push('在 mod 钩子里做了 ' + name); log.acts++; return r; }, num = (name: string, x: number) => { if (!Number.isFinite(x)) log.bad.push(name + ' 收到 ' + x); };
  const act0 = (id: string) => ({ def: { id, tags: [], cost: 20 }, lv: 1 });
  const c = {
    s: s as unknown as FightState, stats: { ...BASE_STATS }, rng: new Rng(seed), env: {}, loadout: { gear: 5, actives: ['a', 'b', 'c', 'd'].map(act0), songs: [{ id: 's1' }, { id: 's2' }], companions: [], passives: [] }, input: { lean: [0, 0], give: false, reel: false, strike: false, amt: 1 }, depth: 0, mem: {}, store: {},
    damage: (v: number, src: string) => { num('damage', v); act('damage', 0); if (src !== p.id) log.bad.push('来源写错：' + src); if (v > 0) log.dmg += v; return v; }, posture: (v: number) => { num('posture', v); act('posture', 0); log.post += v; return v; },
    hurt: (v: number, src: string) => { num('hurt', v); act('hurt', 0); if (src === 'cost' || src === 'debt') s.line.hp -= v; }, heal: (v: number) => { num('heal', v); act('heal', 0); log.heal += v; }, jin: (v: number) => { num('jin', v); act('jin', 0); s.jin = Math.max(0, Math.min(100, s.jin + v)); }, unhook: (v: number) => { num('unhook', v); act('unhook', 0); },
    status: (id: StatusId, n: number) => { num('status', n); act('status', 0); st.set(id, (st.get(id) ?? 0) + n); }, stacks: (id: StatusId) => st.get(id) ?? 0, consume: (id: StatusId, n = 99) => { const k = Math.min(st.get(id) ?? 0, n); st.set(id, (st.get(id) ?? 0) - k); return act('consume', k); },
    buff: (_i: string, _n: string, d: number) => { num('buff', d); act('buff', 0); }, buffStacks: (id: string) => s.buffs.filter((b) => b.id === id).length, unbuff: (id: string) => { act('unbuff', 0); s.buffs = s.buffs.filter((b) => b.id !== id); }, res: () => 0, addRes: () => 0,
    pull: (m: number) => { num('pull', m); act('pull', 0); }, interrupt: () => { act('interrupt', 0); if (!s.move) return false; s.move = undefined; return true; }, provoke: () => { act('provoke', 0); }, quality: () => { act('quality', 0); }, cooldown: (_: unknown, x: number) => { num('cooldown', x); act('cooldown', 0); }, cast: () => { act('cast', 0); },
    after: (sec: number, f: (c: FightCtx) => void) => { num('after', sec); act('after', 0); later.push({ at: s.t + sec, f: () => f(c) }); }, prop: (kind: string, dur: number, at?: { x: number; y: number; z: number }, v?: number, on?: PropHooks) => { act('prop', 0); log.props.push(kind); const q = { id: props.length, kind, x: at?.x ?? 0, y: at?.y ?? 0, z: at?.z ?? 0, t: 0, dur, v } as Prop; props.push({ p: q, on, next: on?.every ?? 0 }); return q; },
    note: () => { act('note', 0); }, fx: (id: string) => { log.fx.push(id); }, lineFx: () => { act('lineFx', 0); }, time: () => {}, summon: (o: { sp: string }) => { act('summon', 0); if (!ALL.some((x) => x.id === o.sp)) log.bad.push('召唤了不存在的 ' + o.sp); return null; }, order: () => act('order', 1), charge: (slot: unknown) => act('charge', slot === 'gadget' ? 0 : 1), song: () => { act('song', 0); }, boat: () => { act('boat', 0); },
  } as unknown as FightCtx;
  const h = p.hooks!, mod = <T>(f: () => T) => { inMod = true; try { return f(); } finally { inMod = false; } };
  const run = (dt: number, lv: number) => { s.t += dt; for (let i = 0; i < later.length; i++) if (later[i]!.at <= s.t) later.splice(i--, 1)[0]!.f(); for (const q of [...props]) { q.p.t += dt; if (q.on?.pulse && q.p.t >= q.next) { q.next += q.on.every ?? 1; q.on.pulse(c, q.p); } if (q.p.t >= q.p.dur) { q.on?.end?.(c, q.p); props.splice(props.indexOf(q), 1); } } if (!busy) { busy = true; h.tick?.(c, dt, lv); busy = false; } };
  return { c, s, h, st, log, mod, run };
}
const KEYS = ['start', 'tick', 'hooked', 'move', 'judge', 'crit', 'song', 'companion', 'crash', 'counter', 'fail', 'strike', 'break', 'breakEnd', 'zone', 'note', 'skill', 'status', 'frozen', 'jump', 'splash', 'stage', 'chain', 'low', 'snap', 'landing', 'modDamage', 'modHurt', 'modTension'];
/** 演 90 秒：出招、拆招、失手、破势、换区、施技、奏曲轮着来。返回统计 */
function play(p: Passive, lv: number, seed: number): Log {
  const { c, s, h, st, log, mod, run } = fake(p, seed), r = new Rng(seed * 7 + 1), dt = 0.1, inp = c.input as unknown as { lean: number[]; give: boolean; reel: boolean; strike: boolean }, zones: Zone[] = ['loose', 'sweet', 'red', 'over', 'slack'];
  const hurt = (amount: number, src: HurtInfo['src']) => { const d = { amount, src, tags: [] } as HurtInfo; mod(() => h.modHurt?.(c, d, lv)); if (!(Number.isFinite(d.amount) && d.amount >= 0)) log.bad.push('弦伤算坏了'); s.line.hp = Math.max(5, s.line.hp - d.amount); };
  h.start?.(c, lv); h.hooked?.(c, { grade: 'good' }, lv);
  for (let i = 0; i < 900; i++) {
    const def = r.pick(MOVES); if (i % 40 === 0) { inp.lean = [r.pick([-1, 1, 0]), 0]; inp.give = r.chance(0.35); inp.reel = !inp.give && r.chance(0.6); s.fish.y = -r.range(0.5, 12); s.boat.speed = r.range(0, 9); s.fish.stamina = 100 - i / 10; } if (i % 12 === 0 && r.chance(0.5)) inp.lean = [-inp.lean[0]!, 0];
    if (inp.give) { s.line.out += 0.4; s.line.dist += 0.4; } else s.line.dist = s.line.out = Math.max(6, s.line.out - 0.2); inp.strike = i % 11 === 0 && r.chance(0.6);
    if (i % 60 === 10) { const m = { id: def.id, def, tech: def.tech, phase: 'tell', t: 0, tell: 0.6, dur: 1.2, progress: 0, window: 1, shown: def.tech, reveal: 0 } as ActiveMove; s.move = m; h.move?.(c, m, lv); }
    if (s.move && i % 60 === 18) s.move.phase = 'act';
    if (i % 60 === 30) { const m = s.move, g = r.pick(['perfect', 'good', 'miss'] as const); if (m) { m.phase = 'end'; m.grade = g; h.judge?.(c, { m, grade: g, via: m.tech } as never, lv); if (g === 'miss') { hurt(12, 'miss'); h.fail?.(c, { move: m.def, tech: m.tech } as never, lv); } else h.counter?.(c, { move: m.def, tech: m.tech, grade: g } as never, lv); } s.move = undefined; }
    if (inp.strike) h.strike?.(c, { hit: true, broken: s.phase === 'broken' } as never, lv);
    if (i % 25 === 0) { const from = s.line.zone, to = r.pick(zones); s.line.zone = to; s.line.tension = { slack: 0.05, loose: 0.3, sweet: r.range(0.45, 0.75), red: 0.9, over: 1.1 }[to]; if (from !== to) h.zone?.(c, { from, to } as never, lv); }
    if (s.line.tension > 1) hurt(2, 'over'); else if (s.line.zone === 'red') hurt(0.3, 'red');
    if (i % 90 === 5) h.skill?.(c, { id: r.pick(['a', 'b', 'c', 'd']), slot: 0, tags: i % 180 === 5 ? ['ult'] : [] } as never, lv); if (i % 90 === 50) h.song?.(c, { id: r.pick(['s1', 's2']), n: 4, echo: false } as never, lv); if (i % 8 === 0) h.note?.(c, r.pick([0, 1, 2, 3, 4]) as never, lv);
    if (i % 35 === 0) { h.companion?.(c, { who: {}, clan: 'silver', act: 'bite' } as never, lv); h.status?.(c, { id: 'chill', stacks: 1 } as never, lv); st.set('mark', 1); } if (i % 200 === 100) { st.set('freeze', 1); h.frozen?.(c, lv); } if (i % 200 === 126) st.set('freeze', 0);
    if (i % 300 === 200) { s.phase = 'broken'; h.break?.(c, lv); } if (i % 300 === 245) { s.phase = 'fight'; h.breakEnd?.(c, lv); } if (i === 300 || i === 600) h.stage?.(c, { stage: i / 300 + 1 } as never, lv); if (i === 500) h.low?.(c, lv); if (i === 700) h.snap?.(c, lv); if (i === 750) h.chain?.(c, { n: 1 } as never, lv); if (i % 150 === 0) s.buffs.push({ id: i % 300 ? 'ice' : 'weed', bad: true });
    const d = { amount: 10, src: 'drain', tags: ['drain'], crit: false, inc: 0, more: 1 } as DamageInfo; mod(() => h.modDamage?.(c, d, lv)); if (!Number.isFinite(d.inc + d.more)) log.bad.push('伤害算坏了'); const T = mod(() => h.modTension?.(c, s.line.tension, lv)) ?? s.line.tension; if (!(T >= 0 && T < 3)) log.bad.push('张力算坏了');
    run(dt, lv); if (i % 100 === 0) s.line.hp = 60;
  }
  return log;
}
describe('Sample 钩子', () => {
  const fx = new Set(FX_ELEM.flatMap((a) => FX_FORM.map((b) => `${a}.${b}`)));
  it('只用契约里有的钩子名', () => { for (const [id, p] of SOUL) for (const k of Object.keys(p.hooks!)) expect(KEYS, id).toContain(k); });
  it('三阶各演 90 秒：不抛错、不出 NaN、mod 钩子里只记账', () => {
    for (const [id, p] of SOUL) for (const lv of [1, 2, 3]) for (const seed of [1, 2]) {
      const L = play(p, lv, seed); expect(L.bad, `${id} ${lv}`).toEqual([]); expect(L.fx.filter((x) => !fx.has(x)), id + ' 特效').toEqual([]); expect(L.props.filter((k) => !(PROP_KINDS as readonly string[]).includes(k)), id).toEqual([]); expect(L.dmg, id).toBeLessThan(120);
    }
  });
  it('每个魄都真的会做点什么', () => { for (const [id, p] of SOUL) { let n = 0; for (let seed = 1; seed <= 6 && !n; seed++) n += play(p, 3, seed).acts; expect(n, id).toBeGreaterThan(0); } });
});

// ───── 接上真的搏鱼模拟与生态 ─────
const duel = (id: string, seed: number, gear: number, o: Parameters<typeof plainSetup>[3] = {}, sec = 600) => {
  const region = SPECIES_MAP.get(id)!.regions[0]!, f = makeFish(id, new Rng(seed), { region, mood: null, big: false }), sim = createFight(plainSetup(f, gear, seed, { region, skipBite: true, floor: 80, ...o })), b = bot(1, seed);
  for (let i = 0; i < 60 * sec && sim.state.phase !== 'done'; i++) { sim.step(b(sim.state, sim.ctx)); sim.drain(); } return sim;
};
describe('真模拟', () => {
  it('只吃活饵的与两位海主，都能从抛竿钓到的鱼接上来', () => { for (const s of ALL) if ((s.chainOnly || s.tier === 9) && s.tier <= 9) expect(chainPath(s), s.id).toBeTruthy(); });
  it('装备相当的中等玩家，八级以下每种鱼都钓得起来（七级起带上流派）', () => { for (const s of ALL) if (s.tier <= 8) { const g = makeFish(s, new Rng(1), { region: s.regions[0]! }).pow; let ok = false; for (let i = 1; i <= (s.tier < 7 ? 4 : 8) && !ok; i++) ok = duel(s.id, 40 + i, g, s.tier < 7 ? {} : { loadout: { ...compileLoadout(sampleBuild(SCHOOLS[i % 8]!, levelFor(g))), gear: g } }).result().outcome === 'landed'; expect(ok, s.id).toBe(true); } }, 60000);
  it('每个魄装进成型构筑里打一场，不抛错，数值不飞', () => {
    const cache = new Map<string, ReturnType<typeof plainLoadout>>();
    for (const [id, p] of SOUL) {
      const sc = p.sig!.for === 'any' ? 'flow' : p.sig!.for; let L = cache.get(sc); if (!L) cache.set(sc, (L = compileLoadout(sampleBuild(sc, 53))));
      const sim = duel('blinkmarlin', 7, L.gear, { loadout: { ...L, passives: [...L.passives, { def: p, lv: 3 }] } }, 45), r = sim.result(); expect(Number.isFinite(sim.state.fish.stamina + sim.state.line.hp + sim.state.jin + sim.state.line.dist), id).toBe(true);
      const sum = Object.values(r.damageBySrc).reduce((a, x) => a + x, 0); expect((r.damageBySrc[p.id] ?? 0) / Math.max(1, sum), `${id} 占输出太多`).toBeLessThan(p.tags?.includes('great') ? 0.35 : 0.3);
    }
  }, 60000);
});
