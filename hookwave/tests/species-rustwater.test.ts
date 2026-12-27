// Rustwater、Voltage Bay、Neon Gulf 的鱼与 Samples：数量与梯度、食物链、连段规则、魄的硬规则；钩子先在假 ctx 上逐个跑，再带进真的搏鱼里跑。
import { describe, expect, it } from 'vitest';
import type { RegionId, Species, Tech } from '../src/core/types';
import type { ActiveMove, ActiveSkill, FightCtx, FightInput, FightState, Grade, HurtInfo, Loadout, Note, Passive, PropHooks, SongDef, StatusId, Zone } from '../src/sim/fight/api';
import { BASE_STATS, NO_INPUT } from '../src/sim/fight/api';
import { Rng } from '../src/core/rng';
import { MOVES, MOVE_MAP } from '../src/data/moves';
import { REGIONS } from '../src/data/regions';
import { STATUS } from '../src/data/statuses';
import { FX_ELEM, FX_FORM, PROP_KINDS, SCHOOL_ELEM } from '../src/data/ids';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { RUSTWATER } from '../src/data/species/rustwater';
import { VOLTAGE } from '../src/data/species/voltage';
import { NEON } from '../src/data/species/neon';
import { SOULS } from '../src/data/souls';
import { SOULS_RUSTWATER } from '../src/data/souls/rustwater';
import { SOULS_VOLTAGE } from '../src/data/souls/voltage';
import { SOULS_NEON } from '../src/data/souls/neon';
import { bestReach, chainPath, eatsIt } from '../src/world/ecology';
import { bot } from '../src/sim/fight/bot';
import { Sim } from '../src/sim/fight/sim';
import { plainEnv, plainLoadout } from '../src/sim/fight/plain';

const SEAS: { id: RegionId; list: Species[]; souls: Record<string, Passive>; lord: string; giant: string; techs: Tech[] }[] = [
  { id: 'rustwater', list: RUSTWATER, souls: SOULS_RUSTWATER, lord: 'heavymetal', giant: 'lighthouse', techs: ['track', 'doubt'] },
  { id: 'voltage', list: VOLTAGE, souls: SOULS_VOLTAGE, lord: 'kickdrum', giant: 'longwave', techs: ['steer', 'still'] },
  { id: 'neon', list: NEON, souls: SOULS_NEON, lord: 'mirrorball', giant: 'nebula', techs: ['tune', 'rhythm'] },
];
const ALL = SEAS.flatMap((s) => s.list), SCHOOLS = Object.keys(SCHOOL_ELEM), LV = [1, 2, 3], bare = (s: string) => s.replace(/[\d.%]+/g, '');
const need = (s: Species, id: string) => { const r = s.moves.find((m) => m.id === id)!; return r.from ?? MOVE_MAP.get(id)!.minStage ?? 1; };

describe.each(SEAS)('$id 的鱼', ({ id, list, lord, giant, techs }) => {
  const R = REGIONS[id], common = list.filter((s) => s.tier <= 8), n = (f: (s: Species) => boolean) => common.filter(f).length;
  it('十六种寻常鱼，加海主与天物', () => {
    expect([R.lord, R.giant]).toEqual([lord, giant]); expect(common.length).toBe(16); expect(list.length).toBe(18);
    expect(SPECIES_MAP.get(lord)?.tier).toBe(9); expect(SPECIES_MAP.get(giant)?.tier).toBe(10); for (const s of list) expect(s.regions, s.id).toContain(id);
  });
  it('由小到大都有，稀有度有梯度', () => {
    expect(n((s) => s.tier <= 2)).toBeGreaterThanOrEqual(3); expect(n((s) => s.tier === 3 || s.tier === 4)).toBeGreaterThanOrEqual(4); expect(n((s) => s.tier === 5 || s.tier === 6)).toBeGreaterThanOrEqual(4); expect(n((s) => s.tier >= 7)).toBeGreaterThanOrEqual(2);
    for (const r of [1, 2, 3, 4, 5]) expect(n((s) => s.rarity === r), `稀有度 ${r}`).toBeGreaterThanOrEqual(1); expect(n((s) => s.rarity <= 2)).toBeGreaterThan(n((s) => s.rarity >= 4));
  });
  it('主手法铺得开，用上这片海的新手法', () => {
    const cnt = new Map<Tech, number>(); for (const s of common) { const t = MOVE_MAP.get(s.moves[0]!.id)!.tech; cnt.set(t, (cnt.get(t) ?? 0) + 1); }
    expect(cnt.size).toBeGreaterThanOrEqual(10); for (const [t, k] of cnt) expect(k, t).toBeLessThanOrEqual(3); for (const t of techs) expect(cnt.has(t), t).toBe(true);
  });
  it('只吃活饵的至少两种，海主至少两条来路，每步都接得上', () => {
    const co = common.filter((s) => s.chainOnly), L = SPECIES_MAP.get(lord)!; expect(co.length).toBeGreaterThanOrEqual(2);
    for (const s of [...co, L]) { expect(s.baits, s.id).toEqual(['live']); const p = chainPath(s); expect(p, s.id).toBeTruthy(); expect(SPECIES_MAP.get(p![0]!)!.chainOnly, s.id).toBeFalsy(); }
    const last = common.filter((s) => eatsIt(L, s)); expect(last.length).toBeGreaterThanOrEqual(2);
    // 从最小的鱼一级一级喂上去，也能喂到海主
    const seen = new Set(common.filter((s) => s.tier <= 2 && !s.chainOnly).map((s) => s.id)); for (let i = 0; i < 9; i++) for (const p of list) if (!seen.has(p.id) && list.some((q) => seen.has(q.id) && eatsIt(p, q) && (p.tier === 9 || (p.tier >= q.tier && p.tier - q.tier <= 2)))) seen.add(p.id);
    expect(last.filter((s) => seen.has(s.id)).length).toBeGreaterThanOrEqual(2); expect(seen.has(lord)).toBe(true);
  });
  it('抛得到的鱼，总有一处一时一饵值得等', () => { for (const s of common) if (!s.chainOnly) expect(bestReach(s)?.p ?? 0, s.name).toBeGreaterThan(0.08); });
  it('秘境有专属鱼，天气时辰对得上', () => {
    const z = R.zones.find((x) => x.secret)!, own = common.filter((s) => s.spots?.includes(z.id)); expect(own.length).toBeGreaterThanOrEqual(1);
    for (const s of own) { expect(s.zones).toContain(z.kind); expect(s.depth[0]).toBeLessThan(z.depth); const w = z.secret!.weather; if (w && s.weathers) expect(s.weathers.some((x) => w.includes(x)), s.id).toBe(true); }
  });
  it('水域、天气、时辰、饵都有意义', () => {
    const zk = new Set([...R.zones.map((z) => z.kind), 'shore', 'open']), wk = new Set(R.weather.map((w) => w.id));
    for (const s of list) {
      expect(s.zones.length && s.zones.every((z) => zk.has(z)), s.id).toBe(true); expect(s.depth[0], s.id).toBeLessThan(s.depth[1]); expect(s.baits.length, s.id).toBeGreaterThan(0); expect(new Set(s.baits).size).toBe(s.baits.length);
      for (const w of s.weathers ?? []) expect(wk.has(w), `${s.id} ${w}`).toBe(true); if (id === 'neon' && s.times) expect(s.times, s.id).toContain('night');
    }
    expect(new Set(common.flatMap((s) => s.baits)).size).toBeGreaterThanOrEqual(8);
  });
});

/** 玩家看得见的字：英文源文、无禁词、不靠破折号和套话 */
const BAN = /[\u2e80-\u9fff\uf900-\uffef]|\p{Extended_Pictographic}|\u2014|undefined|\bnan\b|\b(dao|sage|jade|ink wash|lanterns?|silk|bamboo|dragons?|koi|scrolls?|temples?|blood|bleed(s|ing)?|kill(s|ed)?|die[sd]?|dead|death|drunk|harpoon|cannons|testament|whispers?)\b|\bnot [^.]{1,30}, it's\b/iu;
const clean = (s: string, who: string, lo: number, hi: number) => { expect(s.length >= lo && s.length <= hi, `${who} ${s.length} 字：${s}`).toBe(true); expect(BAN.exec(s)?.[0], `${who}：${s}`).toBeUndefined(); expect(/\s{2}|^\s|\s$/.test(s), `${who} 空格：${s}`).toBe(false); };
const copy = (s: Species) => { clean(s.epithet, s.id + ' 别称', 6, 40); clean(s.tactic, s.id + ' 打法', 50, 230); clean(s.lore, s.id + ' 小传', 50, 220); const n = s.lore.split(/[.?!](?:["')]|\s|$)/).filter((x) => x.trim()).length; expect(n >= 2 && n <= 6, `${s.id} 小传 ${n} 句`).toBe(true); };
/** 后两片海还在换成英文源文：换完把这里改成恒真 */
const done = (s: Species) => s.regions[0] === 'rustwater';

describe('鱼种通则', () => {
  it('名字、短评、动机各不相同', () => {
    for (const f of [(s: Species) => s.id, (s: Species) => s.name, (s: Species) => s.epithet, (s: Species) => s.motif.notes.join() + '|' + s.motif.beats.join()]) expect(new Set(ALL.map(f)).size).toBe(ALL.length);
    for (const s of ALL) { expect(SPECIES.filter((x) => x.name === s.name).length, s.name).toBe(1); expect(s.motif.notes.length, s.id).toBe(s.motif.beats.length); expect(s.motif.notes.length).toBeGreaterThanOrEqual(3); for (const x of s.motif.notes) expect(Number.isInteger(x) && x >= -7 && x <= 9, s.id).toBe(true); }
  });
  it('大小、斤两、颜色说得过去', () => {
    const span = [[0, 0], [0.05, 0.4], [0.08, 0.45], [0.35, 1.2], [0.35, 1.3], [1.1, 4.1], [1.1, 4.1], [4, 20], [4, 20], [20, 200], [200, 2000]];
    for (const s of ALL) {
      expect(s.len[0], s.id).toBeGreaterThanOrEqual(span[s.tier]![0]!); expect(s.len[1], s.id).toBeLessThanOrEqual(span[s.tier]![1]!); expect(s.len[0]).toBeLessThan(s.len[1]); expect(s.k > 0.0003 && s.k < 0.1, `${s.id} k`).toBe(true);
      const c = s.look.col; for (const x of [c.back, c.side, c.belly, c.fin, c.accent, c.eye, s.look.pat?.col]) for (const y of x ?? []) expect(y >= 0.005 && y <= 0.95, `${s.id} 反照率 ${y}`).toBe(true);
      for (const y of Object.values(s.stat)) expect(y! >= 0.3 && y! <= 2, s.id).toBe(true); if (s.tier >= 9) expect(s.pow, s.id).toBeTruthy(); else expect(s.pow, s.id).toBeUndefined();
    }
    for (const { list } of SEAS) expect(new Set(list.map((s) => `${s.look.body}|${s.look.pat?.kind}|${s.look.tail}|${s.look.col.back.map((x) => x.toFixed(1)).join()}`)).size).toBe(18);
  });
  it('文案齐全', () => { for (const s of ALL) if (done(s)) copy(s); else expect(s.lore.length, s.id).toBeGreaterThanOrEqual(20); });
  it('招式参数名认得', () => {
    const known = new Set(MOVES.flatMap((m) => Object.keys(m.p ?? {})).concat('tell', 'dur', 'cycles', 'inT', 'outT', 'flip', 'force', 'turnWin', 'landWin', 'height', 'dur1'));
    for (const s of ALL) { expect(new Set(s.moves.map((m) => m.id)).size, s.id).toBe(s.moves.length); expect(need(s, s.moves[0]!.id), s.id).toBe(1); for (const m of s.moves) for (const k in m.p) expect(known.has(k), `${s.id} ${m.id}.${k}`).toBe(true); }
  });
  it('连段：够数、只用自己的招、驭类收尾、阶段接得上', () => {
    for (const s of ALL) {
      const q = s.strings ?? [], stages = s.tier >= 7 ? 3 : 2; expect(q.length, s.id).toBeGreaterThanOrEqual(s.tier <= 2 ? 0 : s.tier <= 4 ? 1 : s.tier <= 6 ? 2 : 3); if (s.tier <= 2) expect(q.length, s.id).toBe(0); if (s.tier >= 7) expect(q.some((x) => x.seq.length === 3), s.id).toBe(true);
      for (const x of q) { const from = x.from ?? 1; expect(from).toBeLessThanOrEqual(stages); x.seq.forEach((m, i) => { expect(s.moves.some((y) => y.id === m), `${s.id} ${m}`).toBe(true); expect(need(s, m), `${s.id} ${m}`).toBeLessThanOrEqual(from); if (MOVE_MAP.get(m)!.tech === 'steer') expect(i, `${s.id} ${m}`).toBe(x.seq.length - 1); }); }
      expect(q.some((x) => (x.from ?? 1) === 1) || s.tier <= 2, s.id).toBe(true);
    }
  });
});

describe.each(SEAS)('$id 的鱼魄', ({ list, souls }) => {
  const all = Object.entries(souls);
  it('一鱼一魄，写法合规', () => {
    expect(Object.keys(souls).sort()).toEqual(list.map((s) => s.id).sort());
    for (const [k, p] of all) {
      expect(p.id).toBe('soul:' + k); expect(p.max).toBe(3); if (done(SPECIES_MAP.get(k)!)) { clean(p.name, k + ' 名字', 5, 20); for (const l of LV) clean(p.desc(l), `${k} ${l} 阶说明`, 20, 320); } expect(Object.keys(p.hooks ?? {}), k).toContain(p.sig!.on); expect(!!p.tags?.includes('great'), k).toBe(SPECIES_MAP.get(k)!.tier >= 9);
      for (const lv of LV) { const m = typeof p.mods === 'function' ? p.mods(lv) : (p.mods ?? {}), e = Object.values(m); expect(e.length, k).toBeLessThanOrEqual(1); for (const x of e) { expect(Math.abs(x!.add ?? 0)).toBeLessThanOrEqual(0.12); expect(Math.abs((x!.mul ?? 1) - 1)).toBeLessThanOrEqual(0.12001); expect(x!.more).toBeUndefined(); } }
    }
  });
  it('八派都照顾到，百搭不过三成', () => { const f = all.map(([, p]) => p.sig!.for); for (const s of SCHOOLS) expect(f, s).toContain(s); expect(f.filter((x) => x === 'any').length / 18).toBeLessThanOrEqual(0.3); });
  it('同一触发加动词不超过两次', () => { const m = new Map<string, number>(); for (const [, p] of all) { const k = p.sig!.on + '+' + p.sig!.verb; m.set(k, (m.get(k) ?? 0) + 1); } for (const [k, v] of m) expect(v, k).toBeLessThanOrEqual(2); });
  it('说明写清数字，三阶改规则', () => { for (const [k, p] of all) { const d = LV.map((l) => p.desc(l)); for (const x of d) { expect(/undefined|NaN|\[object/.test(x), k).toBe(false); expect(/\d/.test(x), k).toBe(true); } expect(d[0], k).not.toBe(d[1]); expect(bare(d[1]!), k).not.toBe(bare(d[2]!)); expect(bare(d[0]!), k).toBe(bare(d[1]!)); } });
});
it('全书鱼魄不重名', () => { const mine = new Set(SEAS.flatMap((s) => Object.keys(s.souls))); for (const k of mine) expect(Object.values(SOULS).filter((p) => p.name === SOULS[k]!.name).length, SOULS[k]!.name).toBe(1); });

// ───── 假 ctx ─────
const songs: SongDef[] = [{ id: 'a', name: '甲', seq: [0, 1, 3], desc: () => '', play() {} }, { id: 'b', name: '乙', seq: [2, 4, 3], desc: () => '', play() {} }];
const skill = (id: string, o: Partial<ActiveSkill> = {}): ActiveSkill => ({ id, name: id, school: 'volt', cost: 20, cd: 8, tags: [], desc: () => '', cast() {}, ai: () => 0.8, ...o });
const loadout = (passives: Loadout['passives'] = []) => plainLoadout(7, { songs, actives: [{ def: skill('s1'), lv: 1 }, { def: skill('g1', { perFight: true, charges: 2 }), lv: 1 }], passives, companions: [{ uid: 'm', sp: 'sardine', clan: 'silver', tier: 2, lv: 5 }] });
const FX = new RegExp(`^(${FX_ELEM.join('|')})\\.(${FX_FORM.join('|')})$`);
/** 热路径里跑几百万次，expect 太慢 */
const must = (ok: boolean, why: string) => { if (!ok) throw new Error(why); };
function fake(sp: Species) {
  const did: string[] = [], timers: ((c: FightCtx) => void)[] = [], props: { on?: PropHooks }[] = []; let mod = false, depth = 0;
  const ok = (w: string, ...x: (number | undefined)[]) => { must(!mod, `mod 钩子里调用了 ${w}`); for (const y of x) must(y === undefined || Number.isFinite(y), w + ' 不是数'); did.push(w); };
  const s = {
    t: 0, phase: 'fight', region: 'neon', viewYaw: 0, fish: { sp, y: -14, x: 0, z: -20, stamina: 60, staminaMax: 100, posture: 60, postureMax: 100, stage: 1, stages: 2, statuses: [] as { id: StatusId; stacks: number; t: number; dur: number }[] }, boat: { x: 0, z: 0, yaw: 0, speed: 6, roll: 0, towed: true, steer: 0 },
    line: { out: 70, dist: 70, max: 120, tension: 0.6, zone: 'sweet' as Zone, hp: 60, hpMax: 100, hook: 20 }, move: undefined as ActiveMove | undefined, jin: 40, jinMax: 100, cds: [{ t: 4, dur: 8 }, { t: 0, dur: 0, charges: 1, maxCharges: 2 }, { t: 0, dur: 0 }], buffs: [], resources: [] as { id: string; v: number; max: number }[], notes: [], companions: [], props: [], combo: 0, quality: 50,
  };
  const input: FightInput = { ...NO_INPUT, lean: [0, 0] }, st = (id: StatusId) => s.fish.statuses.find((x) => x.id === id);
  const c = {
    s: s as unknown as FightState, stats: BASE_STATS, rng: new Rng(3), env: { ...plainEnv('voltage'), weather: 'storm', wind: 18 }, loadout: loadout(), input, get depth() { return depth; }, mem: {}, store: {},
    damage(v: number) { ok('damage', v); must(v > 0, '伤害不为正'); return v; }, posture(v: number) { ok('posture', v); return v; }, hurt(v: number) { ok('hurt', v); }, heal(v: number) { ok('heal', v); }, jin(v: number) { ok('jin', v); }, unhook(v: number) { ok('unhook', v); },
    status(id: StatusId, n: number) { ok('status', n); const x = st(id), k = STATUS[id].max; if (x) x.stacks = Math.min(k, x.stacks + n); else s.fish.statuses.push({ id, stacks: Math.min(k, n), t: 0, dur: 9 }); }, stacks: (id: StatusId) => st(id)?.stacks ?? 0, consume(id: StatusId) { ok('consume'); const x = st(id); if (!x) return 0; s.fish.statuses.splice(s.fish.statuses.indexOf(x), 1); return x.stacks; },
    buff(_i: string, n: string, d: number) { ok('buff', d); must(!!n, 'buff 没有名字'); }, buffStacks: () => 1, unbuff() { ok('unbuff'); }, res(id: string, o?: { max: number }) { let r = s.resources.find((x) => x.id === id); if (!r && o) s.resources.push((r = { id, v: 0, max: o.max })); return r?.v ?? 0; }, addRes(id: string, v: number) { const r = s.resources.find((x) => x.id === id)!; return (r.v = Math.max(0, Math.min(r.max, r.v + v))); },
    pull(m: number) { ok('pull', m); }, interrupt(k: string) { ok('interrupt:' + k); if (!s.move) return false; s.move = undefined; return true; }, provoke(m?: string) { ok('provoke'); must(!m || MOVE_MAP.has(m as never), '没有这一招'); }, quality(v: number) { ok('quality', v); }, cooldown(_i: number | 'all', v: number) { ok('cooldown', v); }, cast(id: string) { ok('cast'); must(['s1', 'g1'].includes(id), '技能 ' + id); },
    after(t: number, f: (c: FightCtx) => void) { ok('after', t); timers.push(f); }, prop(k: string, d: number, _a?: unknown, _v?: number, on?: PropHooks) { ok('prop', d); must((PROP_KINDS as readonly string[]).includes(k), '物件 ' + k); props.push(on ? { on } : {}); return { id: 1, kind: k, x: 0, y: 0, z: 0, t: 0, dur: d }; },
    note(n: Note) { ok('note'); must(n >= 0 && n <= 4, '音'); }, fx(id: string, v?: number) { must(FX.test(id) && (v === undefined || Number.isFinite(v)), '特效 ' + id); did.push('fx'); }, lineFx() { ok('lineFx'); }, time() { ok('time'); }, summon(o: { sp: string }) { ok('summon'); must(SPECIES_MAP.has(o.sp), '召 ' + o.sp); return null; }, order() { ok('order'); return 1; }, charge() { ok('charge'); return 1; }, song(id: string) { ok('song'); must(['a', 'b'].includes(id), '曲 ' + id); }, boat() { ok('boat'); },
  } as unknown as FightCtx;
  return { c, s, input, did, flush() { depth = 1; for (let i = 0; i < 6 && timers.length; i++) for (const f of timers.splice(0)) f(c); for (const p of props.splice(0)) { p.on?.pulse?.(c, {} as never); p.on?.near?.(c, {} as never); p.on?.end?.(c, {} as never); } depth = 0; }, inMod<T>(f: () => T) { mod = true; try { return f(); } finally { mod = false; } } };
}
const mk = (sp: Species, i: number): ActiveMove => { const d = MOVE_MAP.get(sp.moves[i % sp.moves.length]!.id)!; return { id: d.id, def: d, tech: d.tech, phase: 'tell', t: 0, tell: d.tell, dur: d.dur, progress: 0, window: 0.3, shown: 'cut' as never, reveal: 0.3, fake: true }; };

describe('钩子在假 ctx 上逐个跑', () => {
  const every = SEAS.flatMap(({ souls }) => Object.entries(souls));
  it.each(every)('%s', (id, p) => {
    for (const lv of LV) {
      const F = fake(SPECIES_MAP.get(id)!), { c, s, input } = F, H = p.hooks!, dt = 0.1; H.start?.(c, lv); H.hooked?.(c, { grade: 'good' }, lv);
      for (let i = 0; i < 1800; i++) {
        s.t += dt; const k = i % 60, sp = SPECIES_MAP.get(id)!; s.fish.y = k < 30 ? -26 : -1; s.boat.speed = i % 200 < 120 ? 6 : 1; s.line.dist = i % 100 < 50 ? 70 : 9; s.phase = i % 400 > 350 ? 'broken' : 'fight'; input.give = k > 2 && k < 14; input.reel = k >= 14 && k < 24; input.lean = [k % 10 < 5 ? 1 : -1, i % 120 < 60 ? 1 : 0];
        if (k === 5) { s.move = mk(sp, i / 60 | 0); const was = s.move.tell, m = s.move; H.move?.(c, m, lv); if (m.tell !== was || m.early) F.did.push('move'); } if (k === 14) H.note?.(c, 0, lv); if (k % 12 === 3) H.note?.(c, ((i / 12 | 0) % 5) as Note, lv);
        if (k === 7 || k === 17 || k === 27) H.strike?.(c, { hit: true, broken: s.phase === 'broken' }, lv);
        if (k === 9) { const m = mk(sp, i / 60 | 0), g: Grade = i % 180 < 60 ? 'perfect' : i % 180 < 120 ? 'good' : 'miss'; H.judge?.(c, { m: { ...m, early: i % 360 < 60 }, grade: g, via: m.tech }, lv); if (g === 'miss') { F.inMod(() => { const d: HurtInfo = { amount: 12, src: 'miss', tags: ['electric'] }; H.modHurt?.(c, d, lv); must(d.amount >= 0 && d.amount <= 12.001, id + ' 失手弦伤'); }); H.fail?.(c, { move: m.def, tech: m.tech }, lv); } else H.counter?.(c, { move: m.def, tech: m.tech, grade: g }, lv); }
        const z: Zone = k < 10 ? 'loose' : k < 14 ? 'slack' : k < 40 ? 'sweet' : k < 43 ? 'loose' : k < 50 ? 'red' : 'sweet'; if (z !== s.line.zone) { const from = s.line.zone; s.line.zone = z; H.zone?.(c, { from, to: z }, lv); }
        F.inMod(() => { for (const src of ['red', 'over', 'env', 'crash', 'debt', 'cost', 'pest'] as const) { const d: HurtInfo = { amount: src === 'red' ? 0.3 : 8, src, tags: [] }; H.modHurt?.(c, d, lv); must(Number.isFinite(d.amount) && d.amount >= 0, `${id} ${src}`); if (d.amount < (src === 'red' ? 0.3 : 8)) F.did.push('guard'); must((src !== 'cost' && src !== 'debt') || d.amount === 8, `${id} 赖了 ${src}`); } const t = H.modTension?.(c, 1.2, lv); if (t !== undefined) { must(t > 0 && t <= 1.2, id + ' 张力'); if (t < 1.2) F.did.push('guard'); } H.modDamage?.(c, { amount: 1, src: 'x', tags: [], crit: false, inc: 0, more: 1 }, lv); });
        if (k === 20) { H.status?.(c, { id: 'chill', stacks: 2 }, lv); H.skill?.(c, { id: i % 120 < 60 ? 's1' : 'g1', tags: [] } as never, lv); H.song?.(c, { id: 'a', n: 1, echo: false }, lv); H.companion?.(c, { who: { sp: 'sardine' }, clan: 'silver', act: 'bite' } as never, lv); }
        if (i % 400 === 351) H.break?.(c, lv); if (i % 400 === 0 && i) H.breakEnd?.(c, lv); if (i === 600) H.stage?.(c, { stage: 2 }, lv); if (i === 900) H.chain?.(c, { n: 1, eaten: sp }, lv);
        H.tick?.(c, dt, lv); F.flush();
      }
      for (const n of ['frozen', 'jump', 'splash', 'low', 'snap', 'landing'] as const) (H[n] as ((c: FightCtx, lv: number) => void) | undefined)?.(c, lv);
      expect(F.did.length, `${id} ${lv} 阶什么也没做`).toBeGreaterThan(0);
    }
  });
});

/** 记下一枚魄在真搏鱼里有没有动过手：只看它调用过会改变局面的方法 */
const LOOK = new Set(['stacks', 'res', 'buffStacks', 'constructor']);
const spy = (p: Passive, seen: Set<string>): Passive => {
  const wrap = new WeakMap<object, FightCtx>(), of = (c: FightCtx) => { let w = wrap.get(c); if (!w) { w = new Proxy(c, { get(t, k) { const v = t[k as keyof FightCtx] as unknown; return typeof v === 'function' ? (...a: unknown[]) => { if (!LOOK.has(String(k))) seen.add(p.id); return (v as (...a: unknown[]) => unknown).apply(t, a); } : v; } }); wrap.set(c, w); } return w; };
  return { ...p, hooks: Object.fromEntries(Object.entries(p.hooks!).map(([k, f]) => [k, (c: FightCtx, ...a: unknown[]) => (f as (...a: unknown[]) => unknown)(k.startsWith('mod') ? c : of(c), ...a)])) as Passive['hooks'] };
};
it('带进真的搏鱼里也不出岔子，三阶都有动静', { timeout: 60000 }, () => {
  const all = SEAS.flatMap(({ souls }) => Object.values(souls)), seen = new Set<string>();
  for (let q = 0; q < all.length; q += 6) for (const [n, id] of ['surfbass', 'swordfish', 'giantsquid', 'opah', 'wavecutter'].entries()) {
    const sp = SPECIES_MAP.get(id)!, len = (sp.len[0] + sp.len[1]) / 2, B = bot(n % 2 ? 2 : 1, 7 + q + n);
    const sim = new Sim({ fish: { uid: 'x', sp: sp.id, len, mass: sp.k * len ** 3 * 1000, tier: sp.tier, pow: 7, seed: 1 }, loadout: loadout(all.slice(q, q + 6).map((p) => ({ def: spy(p, seen), lv: 3 }))), env: { ...plainEnv('voltage'), weather: 'storm', wind: 16 }, region: 'voltage', seed: 11 + q + n, boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 2, z: -40, depth: 24 }, floor: 60, skipBite: true });
    // 机器人只顾把弦养在正区里；隔一阵替它换个打法，让松、满、慢、快、静的条件都轮得到
    for (let i = 0; i < 60 * 90 && sim.state.phase !== 'done'; i++) {
      const o = B(sim.state, sim.ctx), T = sim.state.line.tension, w = Math.floor(i / 420) % 6, u = i % 90, inp: FightInput = sim.state.move ? o : w === 1 ? { ...o, reel: false, give: T > 0.25 && i % 420 < 200, strike: false } : w === 2 ? { ...o, reel: T < 0.95, give: false, lean: [i % 60 < 30 ? 1 : -1, 1] } : w === 3 ? { ...NO_INPUT, lean: [0, 0], give: T > 0.95 } : w === 5 ? { ...NO_INPUT, reel: u < 12, give: u >= 14 && u < 26, strike: u === 30 } : w === 4 ? { ...o, strike: i % 60 === 0, reel: T < 0.6, give: T > 0.68, amt: Math.min(1, Math.abs(T - 0.64) * 6) } : o;
      sim.step(inp); sim.state.line.hp = Math.max(sim.state.line.hp, 40); sim.state.line.hook = 0; if (i % 60 === 0) sim.drain(); if (i < 4800) sim.state.fish.stamina = Math.max(sim.state.fish.stamina, sim.state.fish.staminaMax * 0.3);
    }
    const f = sim.state.fish; expect([f.x, f.y, f.z, f.stamina, sim.state.line.hp, sim.state.line.tension, sim.state.jin].every(Number.isFinite), sp.id).toBe(true);
  }
  expect(all.filter((p) => !seen.has(p.id)).map((p) => p.id)).toEqual([]);
});
