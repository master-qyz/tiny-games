// Sunny Cay、The Stacks、Ember Coast 三片海的鱼与 Samples：数量与梯度、食物链、连段、文案、规则，以及用假的一场搏鱼把每个钩子都跑到。
// SOUL_TABLE=1 npx vitest run tests/species-sunny.test.ts 可打印每个魄的粗估强度（折合每秒伤）。
import { describe, expect, it } from 'vitest';
import type { Species } from '../src/core/types';
import type { ActiveSkill, FightCtx, Grade, Hooks, HurtInfo, HurtSrc, Note, Passive, Prop, PropHooks, StatusId, Zone } from '../src/sim/fight/api';
import { BASE_STATS, BUDGET, REGION_G, powerAt } from '../src/sim/fight/api';
import { Rng } from '../src/core/rng';
import { SUNNY } from '../src/data/species/sunny';
import { STACKS } from '../src/data/species/stacks';
import { EMBER } from '../src/data/species/ember';
import { SOULS_SUNNY } from '../src/data/souls/sunny';
import { SOULS_STACKS } from '../src/data/souls/stacks';
import { SOULS_EMBER } from '../src/data/souls/ember';
import { MOVES, MOVE_MAP } from '../src/data/moves';
import { REGIONS } from '../src/data/regions';
import { STATUS } from '../src/data/statuses';
import { SCHOOL_ELEM } from '../src/data/ids';
import { bestReach, chainPath, eatsIt } from '../src/world/ecology';
import { bot, createFight, makeFish, plainLoadout, plainSetup } from '../src/sim/fight/index';

const SEAS = [
  { id: 'sunny' as const, list: SUNNY, souls: SOULS_SUNNY, techs: ['oppose', 'give', 'bow', 'hoist'] },
  { id: 'stacks' as const, list: STACKS, souls: SOULS_STACKS, techs: ['arc', 'pluck', 'pump'] },
  { id: 'ember' as const, list: EMBER, souls: SOULS_EMBER, techs: ['bow', 'breath'] },
];
const ALL = SEAS.flatMap((s) => s.list), KEYS = new Set(ALL.map((s) => s.id)), SCHOOL_IDS = Object.keys(SCHOOL_ELEM), noNum = (s: string) => s.replace(/[\d.\s%]+/g, '');

describe.each(SEAS)('鱼种 $id', ({ id, list, techs }) => {
  const R = REGIONS[id], common = list.filter((s) => s.tier <= 8);
  it('十六种寻常鱼，外加海主与天物', () => {
    expect(common.length).toBe(16); expect(list.find((s) => s.id === R.lord)?.tier).toBe(9); if (R.giant) expect(list.find((s) => s.id === R.giant)?.tier).toBe(10);
    expect(list.length).toBe(16 + 1 + (R.giant ? 1 : 0)); for (const s of list) expect(s.regions).toContain(id);
  });
  it('大小有梯度，稀有度有梯度', () => {
    const n = (f: (s: Species) => boolean) => common.filter(f).length;
    expect(n((s) => s.tier <= 2)).toBeGreaterThanOrEqual(2); expect(n((s) => s.tier >= 3 && s.tier <= 4)).toBeGreaterThanOrEqual(4); expect(n((s) => s.tier >= 5)).toBeGreaterThanOrEqual(4); expect(n((s) => s.tier >= 7)).toBeGreaterThanOrEqual(1);
    for (const [r, lo] of [[1, 3], [2, 4], [3, 3], [4, 1]] as const) expect(n((s) => s.rarity === r), '稀有度 ' + r).toBeGreaterThanOrEqual(lo);
  });
  it('主手法铺得开，且用上这片海的新手法', () => {
    const main = common.map((s) => MOVE_MAP.get([...s.moves].sort((a, b) => (b.w ?? 1) - (a.w ?? 1))[0]!.id)!.tech), cnt = new Map<string, number>(); for (const t of main) cnt.set(t, (cnt.get(t) ?? 0) + 1);
    expect(cnt.size).toBeGreaterThanOrEqual(8); for (const [t, k] of cnt) expect(k, t).toBeLessThanOrEqual(3); for (const t of techs) expect(cnt.has(t), t).toBe(true);
  });
  it('只靠活饵的鱼至少两种，且真的接得上；海主有两条以上来路', () => {
    const co = common.filter((s) => s.chainOnly); expect(co.length).toBeGreaterThanOrEqual(2);
    for (const s of co) { expect(s.baits, s.id).toEqual(expect.arrayContaining(['live'])); expect(chainPath(s), s.id).toBeTruthy(); }
    const lord = list.find((s) => s.id === R.lord)!; expect(chainPath(lord)).toBeTruthy();
    const ends = common.filter((s) => eatsIt(lord, s)); expect(ends.length).toBeGreaterThanOrEqual(2); // 不同的最后一环，就是不同的来路
    for (const e of ends) expect(e.chainOnly ? chainPath(e) : true, e.id).toBeTruthy();
  });
  it('抛得到的鱼，总有一处一时一饵值得等', () => {
    for (const s of common) if (!s.chainOnly) { const b = bestReach(s); expect(b, s.id).toBeTruthy(); expect(b!.p, `${s.name} 最好也只有 ${(b!.p * 100).toFixed(1)}%`).toBeGreaterThan(0.02); }
  });
  it('秘境钓点有专属鱼，出没时辰对得上', () => {
    const z = R.zones.find((x) => x.secret)!, own = common.filter((s) => s.spots?.includes(z.id)); expect(own.length).toBeGreaterThanOrEqual(1);
    for (const s of own) { expect(s.zones).toContain(z.kind); expect(s.depth[0]).toBeLessThan(z.depth); const w = z.secret!.weather; if (w && s.weathers) expect(s.weathers.some((x) => w.includes(x)), s.id).toBe(true); }
    for (const s of list) for (const q of s.spots ?? []) expect(R.zones.some((x) => x.id === q), s.id).toBe(true);
  });
  it('饵、水域、天气都写得有意义', () => {
    const zk = new Set([...R.zones.map((z) => z.kind), 'shore', 'open', 'deep']), wk = new Set(R.weather.map((w) => w.id));
    for (const s of list) {
      expect(s.baits.length, s.id).toBeGreaterThan(0); expect(s.zones.some((z) => zk.has(z)), s.id).toBe(true); expect(s.depth[0]).toBeLessThan(s.depth[1]); if (s.times) expect(s.times.length).toBeGreaterThan(0);
      for (const w of s.weathers ?? []) expect(wk.has(w), `${s.id} ${w}`).toBe(true);
    }
    expect(new Set(common.flatMap((s) => s.baits)).size).toBeGreaterThanOrEqual(7); expect(common.filter((s) => s.times).length).toBeGreaterThanOrEqual(6);
  });
});

/** 玩家看得见的字：英文源文、无禁词、不靠破折号和套话 */
const BAN = /[\u2e80-\u9fff\uf900-\uffef]|\p{Extended_Pictographic}|\u2014|undefined|\bnan\b|\b(dao|sage|jade|ink wash|lanterns?|silk|bamboo|dragons?|koi|scrolls?|temples?|blood|bleed(s|ing)?|kill(s|ed)?|die[sd]?|dead|death|drunk|harpoon|cannons|testament|whispers?)\b|\bnot [^.]{1,30}, it's\b/iu;
const clean = (s: string, who: string, lo: number, hi: number) => { expect(s.length >= lo && s.length <= hi, `${who} ${s.length} 字：${s}`).toBe(true); expect(BAN.exec(s)?.[0], `${who}：${s}`).toBeUndefined(); expect(/\s{2}|^\s|\s$/.test(s), `${who} 空格：${s}`).toBe(false); };
const copy = (s: Species) => { clean(s.epithet, s.id + ' 别称', 6, 40); clean(s.tactic, s.id + ' 打法', 50, 230); clean(s.lore, s.id + ' 小传', 50, 220); const n = s.lore.split(/[.?!](?:["')]|\s|$)/).filter((x) => x.trim()).length; expect(n >= 2 && n <= 6, `${s.id} 小传 ${n} 句`).toBe(true); };

describe('鱼种通则', () => {
  it('名字、别称、旋律各不相同', () => {
    for (const f of [(s: Species) => s.id, (s: Species) => s.name, (s: Species) => s.epithet, (s: Species) => s.motif.notes.join() + '|' + s.motif.beats.join()]) expect(new Set(ALL.map(f)).size).toBe(ALL.length);
    for (const s of ALL) { expect(s.name.length, s.name).toBeLessThanOrEqual(20); expect(s.motif.notes.length).toBe(s.motif.beats.length); expect(s.motif.notes.length).toBeGreaterThanOrEqual(2); for (const n of s.motif.notes) expect(Number.isInteger(n) && Math.abs(n) <= 9, s.id).toBe(true); }
  });
  it('颜色在线性空间的合理范围，斤两说得过去', () => {
    for (const s of ALL) {
      const c = s.look.col, cs = [c.back, c.side, c.belly, c.fin, c.accent, c.eye, s.look.pat?.col, s.look.glow?.col].filter((x) => !!x) as number[][];
      for (const x of cs) { expect(x.length).toBe(3); for (const v of x) expect(v >= 0 && v <= (x === s.look.glow?.col ? 3 : 0.95), `${s.id} 颜色 ${x.join()}`).toBe(true); }
      expect(s.len[0], s.id).toBeLessThan(s.len[1]); expect(s.k > 0.0005 && s.k < 0.12, `${s.id} k=${s.k}`).toBe(true); for (const v of Object.values(s.stat)) expect(v! >= 0.3 && v! <= 2, s.id).toBe(true);
      expect(s.value).toBeGreaterThan(0); if (s.tier >= 9) expect(s.pow).toBeTruthy(); else expect(s.pow).toBeUndefined();
    }
  });
  it('文案都在，不长不短', () => {
    for (const s of ALL) {
      copy(s);
    }
  });
  it('招式引用与参数名合法', () => {
    const extra = new Set(['tell', 'dur']), any = new Set(MOVES.flatMap((m) => Object.keys(m.p ?? {})));
    for (const s of ALL) { expect(new Set(s.moves.map((m) => m.id)).size, s.id).toBe(s.moves.length); expect(s.moves.some((m) => (m.from ?? MOVE_MAP.get(m.id)!.minStage ?? 1) === 1), s.id).toBe(true); for (const m of s.moves) { const d = MOVE_MAP.get(m.id)!, own = new Set(Object.keys(d.p ?? {})); for (const k of Object.keys(m.p ?? {})) expect(own.has(k) || extra.has(k), `${s.id}:${m.id}.${k}${any.has(k) ? '（别的招才有）' : ''}`).toBe(true); } }
  });
  it('连段：数量随级别，驭类只收尾，七级以上有三连，斗志够了才出', () => {
    for (const s of ALL) {
      const q = s.strings ?? [], need = s.tier <= 2 ? 0 : s.tier <= 4 ? 1 : s.tier <= 6 ? 2 : 3; if (!need) expect(q.length, s.id).toBe(0); else expect(q.length, s.id).toBeGreaterThanOrEqual(need); if (s.tier >= 7) expect(q.some((x) => x.seq.length >= 3), s.id).toBe(true);
      expect(new Set(q.map((x) => x.seq.join())).size, s.id).toBe(q.length); const stages = s.tier >= 7 ? 3 : 2;
      for (const x of q) {
        expect(x.seq.length).toBeGreaterThanOrEqual(2); const from = x.from ?? 1; expect(from, `${s.id} ${x.seq.join()}`).toBeLessThanOrEqual(stages);
        x.seq.forEach((m, i) => { const d = MOVE_MAP.get(m)!, ref = s.moves.find((y) => y.id === m); expect(ref, `${s.id}:${m}`).toBeTruthy(); if (d.tech === 'steer') expect(i, `${s.id} 驭类放在了串中`).toBe(x.seq.length - 1); expect(Math.min(stages, ref!.from ?? d.minStage ?? 1), `${s.id} ${x.seq.join()} 里 ${m} 出得太早`).toBeLessThanOrEqual(from); });
      }
    }
  });
  it('食性只写认得的族类或鱼', () => { const clans = new Set(ALL.map((s) => s.clan as string)); for (const s of ALL) for (const e of s.eats ?? []) expect(clans.has(e) || KEYS.has(e), `${s.id} 吃 ${e}`).toBe(true); });
});

describe.each(SEAS)('Samples $id', ({ list, souls }) => {
  const all = Object.entries(souls);
  it('一鱼一魄，触发与动词写全', () => {
    expect(Object.keys(souls).sort()).toEqual(list.map((s) => s.id).sort());
    for (const [k, p] of all) { expect(p.id).toBe('soul:' + k); expect(p.max).toBe(3); clean(p.name, k + ' 名字', 5, 20); for (const l of [1, 2, 3]) clean(p.desc(l), `${k} ${l} 阶说明`, 20, 320); expect(p.sig, k).toBeTruthy(); expect(Object.keys(p.hooks ?? {}).length, k).toBeGreaterThan(0); expect(Object.keys(p.hooks!), `${k} 声明的触发没有对应钩子`).toContain(p.sig!.on); }
  });
  it('八派都有份，百搭不过三成，Headliner 与 Titan 标为 great', () => {
    const f = all.map(([, p]) => p.sig!.for); for (const s of SCHOOL_IDS) expect(f, s).toContain(s); expect(f.filter((x) => x === 'any').length / f.length).toBeLessThanOrEqual(0.3);
    for (const [k, p] of all) expect(!!p.tags?.includes('great'), k).toBe(list.find((s) => s.id === k)!.tier >= 9);
  });
  it('没有纯数值魄：面板加成至多一项且不过一成二', () => {
    for (const [k, p] of all) for (const lv of [1, 2, 3]) { const m = typeof p.mods === 'function' ? p.mods(lv) : p.mods ?? {}, e = Object.values(m); expect(e.length, k).toBeLessThanOrEqual(1); for (const x of e) { expect(Math.abs(x!.add ?? 0), k).toBeLessThanOrEqual(0.12); for (const y of [x!.mul, x!.more]) if (y !== undefined) expect(Math.abs(y - 1), k).toBeLessThanOrEqual(0.1201); } }
  });
  it('说明三档都写得出，数字随档变，三阶改规则', () => {
    for (const [k, p] of all) { const d = [1, 2, 3].map((l) => p.desc(l)); for (const x of d) { expect(x.length, k).toBeGreaterThan(15); expect(/undefined|NaN|\[object/.test(x), x).toBe(false); expect(/\d/.test(x), `${k} 没写数值`).toBe(true); } expect(d[0], k).not.toBe(d[1]); expect(noNum(d[1]!), `${k} 一二阶规则该相同`).toBe(noNum(d[0]!)); expect(noNum(d[2]!), `${k} 三阶没改规则`).not.toBe(noNum(d[1]!)); }
  });
});
it('三片海的魄：同一个「触发加动词」不超过两次，名字不重复', () => {
  const all = SEAS.flatMap((s) => Object.values(s.souls)), n = new Map<string, number>(); for (const p of all) { const k = p.sig!.on + '/' + p.sig!.verb; n.set(k, (n.get(k) ?? 0) + 1); } for (const [k, v] of n) expect(v, k).toBeLessThanOrEqual(2); expect(new Set(all.map((p) => p.name)).size).toBe(all.length);
});

// ───── 假的一场搏鱼 ─────
/** 粗略折算：10 劲 = 伤 1 = 架势 5 = 弦韧 2 = 拉近 4 米；状态按常见层数估 */
const ST: Record<StatusId, number> = { chill: 0.12, freeze: 2, charge: 0.45, bleed: 0, snare: 0.35, drunk: 0.15, fear: 0.2, mark: 0.1, burn: 0, weak: 0.2 };
const ELEM = new Set('thunder ice water fire wind blood ink gold spirit sound iron wood'.split(' ')), FORM = new Set('burst ring beam rain field shield trail mark shatter chain'.split(' '));
const PROPS = new Set('buoy net cannon mine sonar autoreel icefield ice totem spirit anchor lantern'.split(' '));
class Fake {
  rng: Rng; t = 0; val = 0; procs = 0; inMod = false; nest = 0; timers: { at: number; f: (c: FightCtx) => void }[] = []; props: { p: Prop; on?: PropHooks; e: number }[] = []; saved = 0;
  s: any; ctx: FightCtx; input: any = { lean: [0, 0], reel: true, give: false, strike: false, skill: 0, bait: false }; loadout: any; busy = new Set<string>(); buffs = new Map<string, number>();
  constructor(readonly soul: Passive, readonly lv: number, readonly sp: Species, seed: number, readonly env: any) {
    this.rng = new Rng(seed); const act = (id: string, perFight = false): ActiveSkill => ({ id, name: id, school: 'flow', forms: ['', ''], max: 4, cost: 30, cd: 12, tags: [], desc: () => '', cast: () => {}, ai: () => 0, ...(perFight ? { perFight: true } : {}) }) as unknown as ActiveSkill;
    this.loadout = { gear: 2.5, stats: BASE_STATS, mods: [], passives: [{ def: soul, lv }], actives: [{ def: act('a'), lv: 1 }, { def: act('g', true), lv: 1 }], songs: [], companions: [] };
    this.s = { t: 0, phase: 'fight', region: 'sunny', viewYaw: 0, fish: { inst: { uid: 'f', sp: sp.id, len: sp.len[0], mass: 10, tier: Math.min(sp.tier, 6), pow: 3, seed: 1 }, sp, x: 0, y: -5, z: -20, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, anim: 'swim', animT: 0, stamina: 1200, staminaMax: 1200, posture: 100, postureMax: 100, stage: 1, stages: 2, statuses: [], hooked: true }, boat: { x: 0, z: 0, yaw: 0, speed: 0, roll: 0, towed: false, steer: 0 }, line: { out: 20, dist: 20, max: 120, tension: 0.6, zone: 'sweet', hp: 100, hpMax: 100, hook: 0, vib: 0, note: 0, heat: 0, ice: 0, shock: 0, reelSpeed: 0 }, rod: { lean: [0, 0], bend: 0 }, jin: 40, jinMax: 100, cds: [{ t: 0, dur: 12 }, { t: 0, dur: 0, charges: 2, maxCharges: 2 }, { t: 0, dur: 0 }], buffs: [], resources: [], combo: 0, quality: 50, notes: [], chain: { n: 0, links: [], predators: [], hold: 0, ready: false }, obstacles: [], companions: [], props: [], timeScale: 1 };
    this.ctx = this.make();
  }
  /** 做了真事的方法不许在 mod* 钩子里叫，参数必须是有限的正常数 */
  private ok(name: string, ...n: number[]) { if (this.inMod) throw new Error(`${this.soul.id} 在 mod 钩子里调用了 ${name}`); for (const x of n) if (!Number.isFinite(x)) throw new Error(`${this.soul.id} ${name} 收到 ${x}`); this.procs++; }
  private st(id: StatusId) { return this.s.fish.statuses.find((x: any) => x.id === id); }
  private make(): FightCtx {
    const F = this, s = this.s, L = s.line; const mem: Record<string, number> = {};
    const c = {
      s, stats: BASE_STATS, rng: this.rng, env: this.env, loadout: this.loadout, input: this.input, mem, store: {}, get depth() { return Math.max(0, F.nest - 1); },
      damage(v: number, src: string, o?: { raw?: boolean }) { F.ok('damage', v); if (v <= 0) throw new Error(F.soul.id + ' 伤害不为正'); expect(src).toBe(F.soul.id); const d = { amount: v, src, tags: [], crit: false, inc: 0, more: 1 }; if (!o?.raw) F.mod('modDamage', d); const x = v * (1 + d.inc) * d.more; F.val += Math.min(x, s.fish.stamina / powerAt(2.5)); s.fish.stamina = Math.max(0, s.fish.stamina - x * powerAt(2.5)); return x; },
      posture(v: number, src: string) { F.ok('posture', v); expect(src).toBe(F.soul.id); if (s.phase !== 'fight') return 0; const x = Math.min(v, s.fish.posture); s.fish.posture -= x; F.val += x / 5; return x; },
      hurt(v: number, src: HurtSrc) { F.ok('hurt', v); F.hurt(v, src); F.val -= v / 2; }, heal(v: number) { F.ok('heal', v); const x = Math.min(v, L.hpMax - L.hp); L.hp += x; F.val += x / 2; }, jin(v: number) { F.ok('jin', v); s.jin = Math.max(0, Math.min(100, s.jin + v)); F.val += v / 10; }, unhook(v: number) { F.ok('unhook', v); const w = L.hook; L.hook = Math.max(0, Math.min(100, L.hook + v)); F.val += (w - L.hook) / 40; },
      status(id: StatusId, n: number) { F.ok('status', n); if (!STATUS[id]) throw new Error('没有状态 ' + id); if (n <= 0) throw new Error(F.soul.id + ' 状态层数 ' + n); let x = F.st(id); if (!x) s.fish.statuses.push((x = { id, stacks: 0, t: 0, dur: STATUS[id].dur })); const was = x.stacks; x.stacks = Math.min(STATUS[id].max, x.stacks + n); x.t = 0; F.val += (x.stacks - was) * ST[id]; F.fire('status', { id, stacks: x.stacks }); if (id === 'chill' && x.stacks >= 10) { c.consume('chill'); F.val += ST.freeze; F.fire('frozen'); } },
      stacks: (id: StatusId) => F.st(id)?.stacks ?? 0, consume(id: StatusId, n = Infinity) { F.ok('consume'); const x = F.st(id); if (!x) return 0; const k = Math.min(n, x.stacks); x.stacks -= k; if (x.stacks <= 0) s.fish.statuses.splice(s.fish.statuses.indexOf(x), 1); return k; },
      buff(id: string, name: string, dur: number, o?: { mods?: { power?: { mul?: number } } }) { F.ok('buff', dur); expect(name.length).toBeGreaterThan(0); expect(dur).toBeGreaterThan(0); F.buffs.set(id, s.t + dur); const m = o?.mods; if (m) F.val += dur * (m.power?.mul ? m.power.mul - 1 : 0.05); }, buffStacks: (id: string) => ((F.buffs.get(id) ?? -1) > s.t ? 1 : 0), unbuff(id: string) { F.ok('unbuff'); F.buffs.delete(id); },
      res(id: string, o?: any) { let r = s.resources.find((x: any) => x.id === id); if (!r) { if (!o) return 0; s.resources.push((r = { id, v: 0, ...o })); } return r.v; }, addRes(id: string, v: number) { const r = s.resources.find((x: any) => x.id === id); if (!r) return 0; if (!Number.isFinite(v)) throw new Error('addRes ' + v); r.v = Math.max(0, Math.min(r.max, r.v + v)); return r.v; },
      pull(m: number) { F.ok('pull', m); const w = L.dist; L.dist = Math.max(6, L.dist - m); F.val += (w - L.dist) / 4; },
      interrupt(k: 'cancel' | 'counter', g?: Grade) { F.ok('interrupt'); if (!s.move || s.move.phase === 'end') return false; F.val += k === 'cancel' ? 1.2 : 2; if (k === 'counter') F.resolve(g ?? 'good'); else delete s.move; return true; },
      provoke(m?: string) { F.ok('provoke'); if (m) expect(MOVE_MAP.has(m), `provoke ${m}`).toBe(true); }, quality(v: number) { F.ok('quality', v); }, cooldown(i: number | 'all', v: number) { F.ok('cooldown', v); if (v < 0) throw new Error('cooldown 应为缩短'); s.cds.forEach((x: any, j: number) => { if (i === 'all' || i === j) { const w = x.t; x.t = Math.max(0, x.t - v); F.val += (w - x.t) * 0.12; } }); },
      cast() { F.ok('cast'); }, after(sec: number, f: (c: FightCtx) => void) { F.ok('after', sec); F.timers.push({ at: s.t + sec, f }); },
      prop(kind: string, dur: number, at?: any, v?: number, on?: PropHooks) { F.ok('prop', dur); expect(PROPS.has(kind), kind).toBe(true); const p: Prop = { id: 1, kind, x: at?.x ?? 0, y: at?.y ?? 0, z: at?.z ?? 0, t: 0, dur, v }; F.props.push({ p, on, e: 0 }); return p; },
      note(n: Note) { F.ok('note', n); F.fire('note', n); }, fx(id: string, v = 1) { const [a, b] = id.split('.'); expect(ELEM.has(a!) && FORM.has(b!), `特效 ${id}`).toBe(true); expect(v > 0 && v <= 4).toBe(true); }, lineFx() { F.ok('lineFx'); }, time(a: number, b: number) { expect(a > 0 && a <= 1 && b > 0).toBe(true); },
      summon(o: { sp: string; dur: number; lv?: number }) { F.ok('summon', o.dur); expect(KEYS.has(o.sp), o.sp).toBe(true); const q = { clan: 'reef', sp: o.sp, uid: 'g' + s.t, lv: o.lv ?? 1, x: 0, y: 0, z: 0, act: 'orbit', cd: 6, hp: 100, dur: o.dur }; s.companions.push(q); F.val += o.dur * 0.04; return q; }, order(_w: string, act: string, n = 1) { F.ok('order'); F.val += s.companions.length * n * 0.35; for (const q of [...s.companions]) F.fire('companion', { who: q, clan: q.clan, act }); return s.companions.length; },
      charge(i: number | 'gadget', n: number) { F.ok('charge', n); const x = s.cds[1]; if (i !== 'gadget' && i !== 1) return 0; const w = x.charges; x.charges = Math.min(4, w + n); F.val += (x.charges - w) * 1.2; return x.charges - w; }, song() { F.ok('song'); }, boat() { F.ok('boat'); },
    };
    return c as unknown as FightCtx;
  }
  fire(n: keyof Hooks, e?: unknown): unknown { const h = this.soul.hooks as any; if (!h[n] || this.busy.has(n) || this.nest >= 3) return undefined; this.busy.add(n); this.nest++; try { return e === undefined ? h[n](this.ctx, this.lv) : h[n](this.ctx, e, this.lv); } finally { this.nest--; this.busy.delete(n); } }
  mod(n: 'modDamage' | 'modHurt', d: unknown) { const h = this.soul.hooks as any; if (!h[n]) return; this.inMod = true; try { h[n](this.ctx, d, this.lv); } finally { this.inMod = false; } }
  hurt(v: number, src: HurtSrc) { const d: HurtInfo = { amount: v, src, tags: [] }; this.mod('modHurt', d); if (!Number.isFinite(d.amount)) throw new Error(this.soul.id + ' modHurt 弄出 ' + d.amount); if (src === 'cost' || src === 'debt') expect(d.amount, this.soul.id + ' 动了代价').toBeGreaterThanOrEqual(v); d.amount = Math.max(0, d.amount); if (d.amount !== v) this.procs++; this.val += (v - d.amount) / 2; const L = this.s.line, was = L.hp; L.hp -= d.amount; if (was >= 30 && L.hp < 30) this.fire('low'); if (L.hp <= 0) { L.hp = 0; if (this.saved < 2 && this.fire('snap') === true) { this.saved++; expect(L.hp, '续命后弦韧该回来').toBeGreaterThan(0); } else L.hp = 40; } }
  resolve(g: Grade) { const m = this.s.move; if (!m || m.phase === 'end') return; m.phase = 'end'; m.t = 0; m.grade = g; this.fire('judge', { m, grade: g, via: m.tech }); if (g === 'miss') { this.s.combo = 0; this.hurt(m.def.fail.hurt, 'miss'); this.s.line.hook = Math.min(100, this.s.line.hook + (m.def.fail.hook ?? 4)); this.fire('fail', { move: m.def, tech: m.tech }); } else { this.s.combo++; this.s.jin = Math.min(100, this.s.jin + 8); this.base(2.9 * (g === 'perfect' ? 1 : 0.45), 'counter'); this.fire('counter', { move: m.def, tech: m.tech, grade: g }); } }
  /** 玩家自己打出的伤：过一遍 modDamage，只把多出来的部分记到魄头上 */
  base(v: number, src: string) { if (!this.soul.hooks!.modDamage) return; const d = { amount: v, src, tags: [src], crit: false, inc: 0, more: 1 }; this.mod('modDamage', d); const x = v * (1 + d.inc) * d.more * (this.s.phase === 'broken' ? 2.2 : 1); if (!Number.isFinite(x)) throw new Error(this.soul.id + ' modDamage 弄出 ' + x); const more = x - v * (this.s.phase === 'broken' ? 2.2 : 1); if (more) this.procs++; this.val += more; }
  zone(z: Zone) { const f = this.s.line.zone; if (f === z) return; this.s.line.zone = z; this.s.line.tension = { slack: 0.05, loose: 0.3, sweet: 0.6, red: 0.92, over: 1.15 }[z]; this.fire('zone', { from: f, to: z }); }
  strike() { this.fire('note', 3); this.fire('strike', { hit: true, broken: this.s.phase === 'broken' }); }
  /** 一位中等玩家打 sec 秒：约每 4.5 秒拆一招，八成拆得中，隔几秒顿一次，偶尔进满区 */
  run(sec: number, skill = 0.8) {
    const s = this.s, r = this.rng, dt = 1 / 30, moves = this.sp.moves.map((m) => MOVE_MAP.get(m.id)!); let next = 1.5, brk = 0, zoneT = 2, hand = 1, str = 1.5, sk = 5, noteR = 0, noteG = 0, idle = 0, jump = 6, lk = 60;
    this.fire('start'); this.fire('hooked', { grade: 'good' }); const base = this.val;
    for (let i = 0; i < sec * 30; i++) {
      s.t += dt; const I = this.input;
      if ((hand -= dt) <= 0) { hand = r.range(0.6, 2); const k = r.next(); I.reel = k < 0.55; I.give = k >= 0.55 && k < 0.85; const a = r.range(0, 6.28), q = r.chance(0.6) ? 1 : 0; I.lean[0] = Math.cos(a) * q; I.lean[1] = Math.sin(a) * q; s.rod.lean[0] = I.lean[0]; s.rod.lean[1] = I.lean[1]; if (q) this.fire('note', 2); }
      if (I.reel) { if (noteR <= 0) { this.fire('note', 0); noteR = 0.9; } noteR -= dt; s.line.dist = Math.max(6, s.line.dist - 0.8 * dt); } else noteR = 0; if (I.give) { if (noteG <= 0) { this.fire('note', 1); noteG = 0.9; } noteG -= dt; s.line.dist = Math.min(110, s.line.dist + 2.2 * dt); } else noteG = 0;
      if (!I.reel && !I.give && !I.lean[0]) { if ((idle += dt) > 0.5) { idle = 0; this.fire('note', 4); } } else idle = 0;
      if (s.phase === 'broken') { if ((brk -= dt) <= 0) { s.phase = 'fight'; s.fish.posture = s.fish.postureMax; this.fire('breakEnd'); } }
      else {
        if ((zoneT -= dt) <= 0) { zoneT = r.range(1.2, 3); const k = r.next(); this.zone(k < 0.6 ? 'sweet' : k < 0.8 ? 'red' : k < 0.93 ? 'loose' : k < 0.97 ? 'over' : 'slack'); } if (s.line.zone === 'red') this.hurt(3 * dt, 'red'); const T = s.line.tension; let mt = T; if (this.soul.hooks?.modTension) { this.inMod = true; mt = this.soul.hooks.modTension(this.ctx, T, this.lv); this.inMod = false; if (!Number.isFinite(mt)) throw new Error(this.soul.id + ' modTension 弄出 ' + mt); } if (mt > 1) this.hurt(22 * dt, 'over'); else if (T > 1) this.val += 11 * dt;
        const m = s.move; if (!m) { if ((next -= dt) <= 0) { next = r.range(1.2, 2.4); const d = r.pick(moves); s.move = { id: d.id, def: d, tech: d.tech, phase: 'tell', t: 0, tell: d.tell, dur: d.dur, progress: 0, window: 0.3, shown: d.tech, reveal: 0.4, early: r.chance(0.4) }; this.fire('move', s.move); } }
        else { m.t += dt; if (m.phase === 'tell' && m.t >= m.tell) { m.phase = 'act'; m.t = 0; if (m.tech === 'bow') { this.fire('jump'); s.fish.y = 1; } } else if (m.phase === 'act' && m.t >= m.dur) { if (m.tech === 'bow') { s.fish.y = -1; this.fire('splash'); } this.resolve(r.chance(skill) ? (r.chance(0.4) ? 'perfect' : 'good') : 'miss'); } else if (m.phase === 'end' && m.t >= 0.4) delete s.move; }
        s.fish.posture -= 5.5 * dt; if (s.fish.posture <= 0) { s.fish.posture = 0; delete s.move; s.phase = 'broken'; brk = 5; this.fire('break'); }
      }
      if ((str -= dt) <= 0) { str = s.phase === 'broken' ? 0.8 : r.range(1.5, 3.2); this.strike(); }
      if ((sk -= dt) <= 0) { sk = r.range(6, 10); const g = r.chance(0.3); this.fire('skill', { id: g ? 'g' : 'a', school: 'flow', tags: [] }); s.cds[0].t = 12; if (g) s.cds[1].charges = Math.max(0, s.cds[1].charges - 1); }
      if ((jump -= dt) <= 0) { jump = 9; if (!s.move) { this.fire('jump'); this.fire('splash'); } } if ((lk -= dt) <= 0) { lk = 60; s.chain.n++; s.line.dist = 30; s.fish.stage = 1; s.fish.stamina = s.fish.staminaMax; this.fire('chain', { n: s.chain.n, eaten: this.sp }); } if (s.fish.stage < 2 && s.fish.stamina < 600) { s.fish.stage = 2; this.fire('stage', { stage: 2 }); }
      s.fish.stamina = Math.max(1, s.fish.stamina - 19.5 * dt); this.base({ slack: 0, loose: 0.35, sweet: 1, red: 1.5, over: 1.5 }[s.line.zone as Zone] * dt, 'drain'); s.fish.y += (-6 - s.fish.y) * 0.4 * dt + r.range(-3, 3) * dt; s.line.hp = Math.min(100, s.line.hp + (s.phase === 'broken' ? 5 : 0.8) * dt); s.line.hook = Math.max(0, Math.min(99, s.line.hook + (s.line.zone === 'slack' ? 14 : -1.5) * dt)); s.boat.towed = s.t % 40 < 6;
      for (const x of s.cds) x.t = Math.max(0, x.t - dt); for (const x of [...s.fish.statuses]) { x.t += dt; if (x.id === 'burn') { this.val += 0.06 * x.stacks * dt; x.stacks -= dt; } else if (x.id === 'bleed') this.val += 0.04 * x.stacks * dt * (s.line.zone === 'red' ? 2 : 1); if (x.t >= x.dur || x.stacks <= 0.01) s.fish.statuses.splice(s.fish.statuses.indexOf(x), 1); } for (const x of [...s.companions]) if ((x.dur -= dt) <= 0) s.companions.splice(s.companions.indexOf(x), 1); else if ((x.cd -= dt) <= 0) { x.cd = 6; this.fire('companion', { who: x, clan: x.clan, act: 'bite' }); }
      for (const x of [...this.timers]) if (x.at <= s.t) { this.timers.splice(this.timers.indexOf(x), 1); this.nest++; try { x.f(this.ctx); } finally { this.nest--; } } if (this.timers.length > 200) throw new Error(this.soul.id + ' 堆积了太多延时');
      for (const x of [...this.props]) { x.p.t += dt; if (x.on?.every && (x.e += dt) >= x.on.every) { x.e = 0; x.on.pulse?.(this.ctx, x.p); } if (x.p.t >= x.p.dur) { this.props.splice(this.props.indexOf(x), 1); x.on?.end?.(this.ctx, x.p); } } if (this.props.length > 12) throw new Error(this.soul.id + ' 场上物件太多');
      this.fire('tick', dt); if (s.fish.posture <= 0 && s.phase === 'fight') { s.fish.posture = 0; delete s.move; s.phase = 'broken'; brk = 5; this.fire('break'); }
    }
    this.fire('landing'); void base; return this.val / sec;
  }
}
const ENV = { region: 'sunny', time: 12, slot: 'day', weather: 'clear', next: 'clear', mix: 0, cloud: 0.3, rain: 0, wind: 6, windDir: 0, lightning: 0 };
const table: string[] = [];
describe.each(SEAS)('Samples 上场 $id', ({ list, souls }) => {
  it('三档都能打满一场：钩子不抛错、mod 钩子只改数、都真的触发', () => {
    const bad: string[] = []; for (const [k, p] of Object.entries(souls)) {
      const own = list.find((s) => s.id === k)!, foe = list.filter((s) => s.tier >= 3 && s.tier <= 7), val = [0, 0, 0];
      for (const lv of [1, 2, 3]) { let pr = 0; const N = 5; for (let i = 0; i < N; i++) { const f = new Fake(p, lv, i ? foe[(i * 5) % foe.length]! : own, 11 + i * 37, ENV); val[lv - 1]! += f.run(120, [0.8, 0.6, 0.85, 0.9, 0.85][i]!) / N; pr += f.procs; } expect(pr, `${k} 从没触发`).toBeGreaterThan(0); }
      table.push(`${k.padEnd(12)} ${p.name.padEnd(5)} ${val.map((x) => x.toFixed(3).padStart(7)).join('')}`);
      // 粗估只用来挡离谱的值：普通魄三阶封顶约在预算 0.1 的五倍内（构筑成形后总输出是标准伤的两三倍，魄按占比校准，见 docs/BALANCE.md），海主与天物放宽。防守类的好处多半不在这张表里
      const cap = BUDGET.soul * (p.tags?.includes('great') ? 7 : 5); if (val[2]! > cap) bad.push(`${k} 三阶过强 ${val[2]!.toFixed(3)}`); if (val[2]! < 0.015) bad.push(`${k} 三阶过弱 ${val[2]!.toFixed(3)}`); if (val[2]! < val[0]! * 0.9) bad.push(`${k} 三阶不如一阶`);
    }
    if (process.env.SOUL_TABLE) console.log(table.splice(0).join('\n')); expect(bad).toEqual([]);
  }, 60000);
  it('没有招式、破势、断弦边缘、无役鱼等冷门局面也不抛错', () => {
    for (const [k, p] of Object.entries(souls)) for (const lv of [1, 2, 3]) {
      const own = list.find((s) => s.id === k)!, f = new Fake(p, lv, own, 5, ENV), mv = MOVE_MAP.get(own.moves[0]!.id)!, H = p.hooks!;
      for (const ph of ['bite', 'fight', 'broken', 'landing', 'baiting'] as const) {
        f.s.phase = ph; delete f.s.move; const am = { id: mv.id, def: mv, tech: mv.tech, phase: 'tell', t: 0, tell: 1, dur: 1, progress: 0, window: 0.3, shown: mv.tech, reveal: 0 };
        for (let i = 0; i < 9; i++) for (const n of Object.keys(H) as (keyof Hooks)[]) {
          f.s.t += 0.7; if (n === 'modHurt') { for (const src of ['over', 'red', 'miss', 'crash', 'env', 'debt', 'cost', 'pest'] as HurtSrc[]) f.hurt(20, src); continue; } if (n === 'modDamage') { f.mod(n, { amount: 1, src: 'x', tags: [], crit: false, inc: 0, more: 1 }); continue; } if (n === 'modTension') { f.inMod = true; expect(Number.isFinite(H.modTension!(f.ctx, 1.3, lv))).toBe(true); f.inMod = false; continue; }
          const e = ({ tick: 0.5, hooked: { grade: 'miss' }, move: am, judge: { m: am, grade: i % 2 ? 'miss' : 'good', via: mv.tech }, crit: {}, song: { id: 'x', n: 1, echo: false }, companion: { who: {}, clan: 'reef', act: 'bite' }, crash: { who: 'boat', kind: 'rock', v: 2 }, counter: { move: mv, tech: mv.tech, grade: 'good' }, fail: { move: mv, tech: mv.tech }, strike: { hit: false, broken: false }, zone: { from: 'red', to: 'sweet' }, note: i % 5, skill: { id: '没装的技能', tags: [] }, status: { id: 'burn', stacks: 1 }, stage: { stage: 2 }, chain: { n: 1, eaten: own } } as Record<string, unknown>)[n]; f.fire(n, e);
        }
      }
    }
  });
});

// ───── 真的搏鱼模拟 ─────
const fight = (s: Species, seed: number, o: { lv?: number; gear?: number; soul?: Passive; slv?: number } = {}) => {
  const region = s.regions[0]!, f = makeFish(s, new Rng(seed), { region, big: false, gold: false }), g = o.gear ?? f.pow, base = plainLoadout(g);
  const sim = createFight({ ...plainSetup(f, g, seed, { region, known: 5, floor: Math.max(28, Math.min(120, s.depth[1])) }), loadout: o.soul ? { ...base, passives: [{ def: o.soul, lv: o.slv ?? 3 }] } : base }), b = bot(o.lv ?? 1, seed);
  for (let k = 0; sim.state.phase !== 'done' && k < 60 * 900; k++) { sim.step(b(sim.state, sim.ctx)); sim.drain(); } if (sim.state.phase !== 'done') sim.end('fled'); return sim.result();
};
describe('真模拟', () => {
  it('每种鱼都打得完：中等玩家拿相称的家伙，寻常鱼大多能上船', () => {
    for (const s of ALL) { let win = 0; for (let i = 0; i < 3; i++) { const r = fight(s, 13 + i * 97); expect(['landed', 'snapped', 'unhooked', 'fled'], s.id).toContain(r.outcome); if (r.outcome === 'landed') win++; } if (s.tier <= 7) expect(win, `${s.name} 三场只赢 ${win}`).toBeGreaterThanOrEqual(2); }
  }, 120000);
  it('每个 Sample 上三阶打真鱼不抛错，弦韧与精力不会变成非数', () => {
    for (const { list, souls, id } of SEAS) { const foe = list.filter((s) => s.tier >= 4 && s.tier <= 6); Object.entries(souls).forEach(([k, soul], i) => { for (const slv of [1, 3]) { const r = fight(foe[i % foe.length]!, 31 + i, { soul, slv, gear: REGION_G[id] }); expect(Number.isFinite(r.time) && Number.isFinite(r.minLineHp), k).toBe(true); for (const v of Object.values(r.damageBySrc)) expect(Number.isFinite(v), k).toBe(true); } }); }
  }, 120000);
});
