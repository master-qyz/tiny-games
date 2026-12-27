import { CHAIN_MAP } from '../src/data/chains';
import { beforeAll, describe, expect, it } from 'vitest';
import { chainMul, createProgress, createSaveStore, newSave, packText, repair, unpackText, useBuild, xpNeed } from '../src/sim/progress';
import type { Cmd, PEvent, Progress, Save } from '../src/sim/progress';
import { compress, decompress } from '../src/sim/progress/codec';
import { EATEN, hopsOf, lvHours, questReward } from '../src/sim/progress/economy';
import { Rng } from '../src/core/rng';
import { at, BUILD, fish, mem, QUESTS3, result } from './progress.fixture';

const W = (p: Progress) => p.s as Save; // 测试里直接拨数
const mk = (f?: (s: Save) => void, quests = QUESTS3) => { const s = newSave(7); f?.(s); const p = createProgress(s, { quests }); return p; };
const has = (ev: PEvent[], k: PEvent['k'], o: object = {}) => ev.some((e) => e.k === k && Object.entries(o).every(([a, b]) => (e as unknown as Record<string, unknown>)[a] === b));
const ok = (p: Progress, c: Cmd) => { expect(p.can(c), JSON.stringify(c)).toBeNull(); return p.run(c); };
beforeAll(() => useBuild(BUILD));

describe('存档', () => {
  it('压缩：随机内容往返一致', () => {
    const g = new Rng(3);
    for (let k = 0; k < 120; k++) { const n = g.int(0, 900), al = g.int(1, 255), b = Uint8Array.from({ length: n }, () => g.int(0, al)); expect(decompress(compress(b))).toEqual(b); }
  });
  it('文字码：导出导入、容忍换行、识破漏抄', () => {
    const p = mk(); p.addCatch(result([fish('sardine')]), at()); const code = createSaveStore(mem()).exportText(p.s as Save);
    expect(code).toMatch(/^HOOK1\.[0-9a-f]{8}\.[\w-]+$/); const spaced = code.replace(/(.{40})/g, '$1\n');
    expect(createSaveStore(mem()).importText(spaced)).toEqual(repair(JSON.parse(p.serialize())));
    expect(() => unpackText(code.slice(0, -9))).toThrow(/missing|cut short/); expect(() => unpackText('你好')).toThrow(/doesn't look like/);
    const i = code.length - 20; expect(() => unpackText(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1))).toThrow();
    expect(unpackText(packText('Größe, 鱼, 🐟'))).toBe('Größe, 鱼, 🐟');
  });
  it('双槽轮换，坏一个能救回上一份', () => {
    const st = mem(), a = createSaveStore(st, () => 1234); expect(a.load()).toBeNull(); const p = mk();
    W(p).coin = 1; expect(a.write(W(p))).toBeNull(); W(p).coin = 2; a.write(W(p)); W(p).coin = 3; a.write(W(p));
    const b = createSaveStore(st).load()!; expect(b.save.coin).toBe(3); expect(b.at).toBe(1234); expect(b.rescued).toBe(false);
    st.m.set('hush.' + b.slot, st.m.get('hush.' + b.slot)!.replace('"coin":3', '"coin":9')); const c = createSaveStore(st).load()!; expect(c.save.coin).toBe(2); expect(c.rescued).toBe(true);
  });
  it('写不进去时说人话，不抛错', () => { const s = createSaveStore({ get: () => null, set: () => { throw new Error('quota'); } }); expect(s.write(newSave(1))).toMatch(/Couldn't save/); });
  it('迁移与修补：旧字段、脏数据、未知鱼种', () => {
    const s = repair({ v: 0, money: 77, level: 9, dex: { sardine: { n: 3 } }, hold: [{ uid: 'x', sp: '没有这鱼', len: 1 }, 5], coin: undefined, unlocked: ['stacks', '火星'], ship: 'ufo', home: { market: 99 }, presets: 'bad' });
    expect(s.coin).toBe(77); expect(s.lv).toBe(9); expect(s.dex.sardine!.n).toBe(3); expect(s.hold).toEqual([]); expect(s.unlocked).toEqual(['sunny', 'stacks']); expect(s.ship).toBe('skiff'); expect(s.home.market).toBe(5); expect(s.presets).toHaveLength(5);
    expect(() => repair({ v: 99 })).toThrow(/newer version/); expect(() => repair(3)).toThrow();
    const f = newSave(5); expect(repair(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
});

describe('经验与升级', () => {
  it('曲线：单调，约 8 分钟到 3 级、2 小时到 8 级', () => {
    for (let l = 2; l < 60; l++) expect(xpNeed(l), 'lv' + l).toBeGreaterThanOrEqual(xpNeed(l - 1)); const h = (n: number) => Array.from({ length: n - 1 }, (_, i) => lvHours(i + 1)).reduce((a, b) => a + b, 0);
    expect(h(3) * 60).toBeGreaterThan(6); expect(h(3) * 60).toBeLessThan(10); expect(h(8)).toBeGreaterThan(1.6); expect(h(8)).toBeLessThan(2.4); expect(h(60)).toBeGreaterThan(28); expect(h(60)).toBeLessThan(38);
  });
  it('升级事件带解锁说明；满级溢出折钱', () => {
    const p = mk((s) => { s.lv = 7; s.xp = xpNeed(7) - 1; }); const ev = p.addCatch(result([fish('mahi')]), at()); const lv = ev.find((e) => e.k === 'level') as { lv: number; unlocks: string[] };
    expect(lv.lv).toBe(8); expect(lv.unlocks.join()).toMatch(/Core/);
    const q = mk((s) => { s.lv = 60; }, []), c0 = q.s.coin; q.addCatch(result([fish('grouper')]), at()); expect(q.s.coin).toBeGreaterThan(c0); expect(q.s.lv).toBe(60);
  });
  it('报酬标尺随等级上涨', () => { let last = 0; for (let l = 1; l <= 60; l += 4) { const r = questReward(l, 20); expect(r.coin).toBeGreaterThanOrEqual(last); last = r.coin; } });
});

describe('一竿的结算', () => {
  it('精通 1/3/6/15/30 与大鱼 1/1/2/4/7，金鳞直达', () => {
    const p = mk((s) => { s.flags.x = 1; }, []); const ranks: number[] = []; for (let i = 0; i < 30; i++) { p.addCatch(result([fish('grouper')]), at()); ranks.push(p.mastery('grouper').rank); W(p).hold = []; }
    expect([0, 2, 5, 14, 29].map((i) => ranks[i])).toEqual([1, 2, 3, 4, 5]); expect(ranks[4]).toBe(2); expect(p.soulRank('grouper')).toBe(3);
    const g = p.addCatch(result([fish('mahi', { gold: true })]), at()); expect(p.mastery('mahi').rank).toBe(5); expect(has(g, 'soul', { sp: 'mahi', rank: 3 })).toBe(true); expect(has(g, 'pearl')).toBe(true);
    p.addCatch(result([fish('gulliver')]), at()); expect(p.mastery('gulliver')).toMatchObject({ rank: 2, n: 1, next: 2 });
  });
  it('第三尾沙丁必得第一枚魄', () => { const p = mk(undefined, []); let ev: PEvent[] = []; for (let i = 0; i < 3; i++) ev = p.addCatch(result([fish('sardine')]), at()); expect(has(ev, 'soul', { sp: 'sardine', rank: 1 })).toBe(true); expect(p.can({ c: 'slot', kind: 'soul', i: 0, id: 'sardine' })).toBeNull(); });
  it('连钓：倍率归末环，被吃过的只算一成，首见链名有奖', () => {
    const p = mk(undefined, []), a = fish('sardine'), b = fish('mahi'); const ev = p.addCatch(result([a, b]), at()); expect(p.s.hold).toHaveLength(2); expect(p.s.hold[1]!.cm).toBeCloseTo(chainMul(1)); expect(p.s.hold[0]!.cm).toBeCloseTo(chainMul(1) * EATEN); expect(p.s.hold[0]!.eaten).toBe(true); expect(p.s.hold[1]!.eaten).toBeUndefined(); expect(chainMul(2)).toBeCloseTo(1.78);
    expect(hopsOf(['a', 'b', 'c'])).toBe(2); expect(hopsOf(['a', 'b', 'b', 'b'])).toBeCloseTo(1.6); // 同一种鱼反复来，不算新环
    expect(has(ev, 'chain', { name: CHAIN_MAP.get('lianshou')!.name, first: true })).toBe(true); const ev2 = p.addCatch(result([fish('sardine'), fish('mahi')]), at()); expect(has(ev2, 'chain', { first: false })).toBe(true); expect(has(ev2, 'chain', { first: true })).toBe(false);
    const solo = { ...p.s.hold[1]!, cm: undefined }; expect(p.sellValue(p.s.hold[1]!) / p.sellValue(solo)).toBeCloseTo(chainMul(1), 1);
  });
  it('断链：货全失，前几环计精通，末环成老相识', () => {
    const p = mk(undefined, []), big = fish('mahi', { tier: 5 }); const ev = p.addCatch(result([fish('sardine'), big], {}, 50, 'snapped'), at()); expect(p.s.hold).toHaveLength(0); expect(p.s.dex.sardine!.n).toBe(1); expect(p.s.dex.mahi!.n).toBe(0); expect(p.s.dex.mahi!.lost).toBe(1);
    expect(has(ev, 'rival')).toBe(true); expect(p.rivalsIn('sunny')).toHaveLength(1); const r = p.rivalsIn('sunny')[0]!; expect(r.scar).toBe(1); expect(r.len).toBeGreaterThan(big.len); expect(r.uid).toBe(big.uid);
    p.addCatch(result([r], {}, 50, 'unhooked'), at()); expect(p.s.rivals).toHaveLength(1); expect(p.s.rivals[0]!.scar).toBe(2); p.addCatch(result([p.s.rivals[0]!]), at()); expect(p.s.rivals).toHaveLength(0); expect(p.s.ach).toContain('rival');
    for (let i = 0; i < 12; i++) p.addCatch(result([fish('mahi', { tier: 5 })], {}, 50, 'snapped'), at()); expect(p.s.rivals).toHaveLength(8);
  });
  it('没顿竿放走的那条：补上 fish 才认得，不扣饵、不计起获', () => {
    const p = mk((s) => { s.baits = { worm: 3 }; }, []), f = fish('grouper'); p.addCatch(result([], {}, 0, 'left'), { ...at(), fish: f }); expect(p.s.dex.grouper).toMatchObject({ seen: 1, n: 0 }); expect(p.s.baits.worm).toBe(3); expect(p.s.ach).toContain('letgo');
    p.run({ c: 'gain', coin: 30, mats: { wood: 2 }, flags: { 'enc:a': 3 }, hours: 30 }); expect(p.s.mats.wood).toBe(2); expect(p.s.flags['enc:a']).toBe(3); expect(p.s.day).toBeGreaterThan(1); expect(p.can({ c: 'gain', coin: -1e9 })).toMatch(/clams/);
  });
  it('海主：检查点、遗物、放归不占舱、旗标、谱点', () => {
    const p = mk(undefined, []), t = () => fish('gulliver'); expect(has(p.addCatch(result([fish('sardine'), t()], { phase: 2 }, 50, 'snapped'), at()), 'checkpoint')).toBe(true); expect(p.s.checkpoint).toEqual({ sp: 'gulliver', phase: 2 });
    const pt = p.points().total, ev = p.addCatch(result([t()]), at()); expect(p.s.hold).toHaveLength(0); expect(p.s.checkpoint).toBeUndefined(); expect(p.s.flags.giant_gulliver).toBe(1); expect(p.s.mats['relic:gulliver']).toBe(1); expect(p.points().total).toBeGreaterThan(pt); expect(has(ev, 'flag', { id: 'giant_gulliver' })).toBe(true);
    W(p).checkpoint = { sp: 'x', phase: 1 }; p.arrive({ kind: 'dock', id: 'home' }); expect(p.s.checkpoint).toBeUndefined();
  });
  it('舱满：先放走最不值钱的', () => {
    const p = mk(undefined, []); let ev: PEvent[] = []; for (let i = 0; i < 10; i++) p.addCatch(result([fish('sardine')]), at()); expect(p.holdUsed()).toBe(p.holdMax()); ev = p.addCatch(result([fish('mahi')]), at()); expect(has(ev, 'full')).toBe(true); expect(p.s.hold.some((f) => f.sp === 'mahi')).toBe(true); expect(p.holdUsed()).toBeLessThanOrEqual(p.holdMax());
  });
  it('饵：用一枚少一枚，没咬不扣，用完自动摘下', () => {
    const p = mk((s) => { s.baits = { worm: 2 }; }, []); p.addCatch(result([], {}, 0, 'left'), at()); expect(p.s.baits.worm).toBe(2); p.addCatch(result([fish('sardine')]), at()); const ev = p.addCatch(result([fish('sardine')]), at()); expect(p.s.baits.worm).toBeUndefined(); expect(p.s.presets[0]!.bait).toBeUndefined(); expect(has(ev, 'note')).toBe(true);
  });
  it('售价：越大越贵，品相、金鳞、脾气、链都算数', () => {
    const p = mk(undefined, []), v = (o: object, q = 60) => p.sellValue({ ...fish('grouper', o), q }); const base = v({}); expect(v({ len: 0.88 })).toBeGreaterThan(base); expect(v({}, 96)).toBeGreaterThan(base * 1.2); expect(v({ gold: true }) / base).toBeCloseTo(5, 0); expect(v({ mood: 'juan' })).toBeLessThan(base); expect(v({ pow: 4 }) / v({ pow: 3 })).toBeCloseTo(1.6, 1);
  });
});

describe('任务', () => {
  it('自动接取、分步、到港、对白、选项、换到下一个', () => {
    const p = mk(); const first = p.drain(); expect(has(first, 'quest', { id: 't1', state: 'new' })).toBe(true); expect(has(first, 'dialog', { id: 't1:intro' })).toBe(true); expect(p.dialog('t1:intro')[0]!.text).toMatch(/沙丁/);
    p.addCatch(result([fish('sardine')]), at()); expect(p.tracked()!.prog).toEqual([[1, 2]]); p.addCatch(result([fish('sardine')], {}, 50, 'snapped'), at()); expect(p.tracked()!.prog).toEqual([[1, 2]]);
    const ev = p.addCatch(result([fish('sardine')]), at()); expect(has(ev, 'quest', { id: 't1', state: 'step' })).toBe(true); expect(has(ev, 'dialog', { id: 't1:0' })).toBe(true);
    p.arrive({ kind: 'dock', id: 'home' }); expect(p.tracked()!.step).toBe(2); expect(p.talkable('biscuit').ready).toEqual(['t1']);
    const done = p.run({ c: 'talk', npc: 'biscuit' }); expect(has(done, 'quest', { id: 't1', state: 'done' })).toBe(true); expect(has(done, 'quest', { id: 't2', state: 'new' })).toBe(true); expect(has(done, 'soul', { sp: 'sardine' })).toBe(true); expect(p.s.done).toEqual(['t1']);
    ok(p, { c: 'choose', quest: 't1', choice: 1 }); expect(p.s.flags.mood).toBe(2); expect(p.can({ c: 'choose', quest: 't1', choice: 5 })).toBeTruthy();
    p.addCatch(result([fish('sardine'), fish('mahi')]), at()); const r = p.addCatch(result([fish('sardine')]), at()); expect(has(r, 'quest', { id: 't2', state: 'ready' })).toBe(true); expect(p.quests().find((q) => q.def.id === 't2')!.state).toBe('ready');
    const f = p.run({ c: 'talk', npc: 'quill' }); expect(has(f, 'region', { id: 'stacks' })).toBe(true); expect(p.s.flags.met_quill).toBe(1); expect(p.s.baits.shrimp).toBe(5); expect(p.s.bag!.letter1).toBe(1);
  });
  it('支线：条件、不同种、交材料、放弃', () => {
    const p = mk((s) => { s.lv = 2; s.done = ['t1', 't2']; }); expect(p.quests().some((q) => q.def.id === 's1' && q.state === 'open')).toBe(true); ok(p, { c: 'accept', id: 's1' }); expect(p.can({ c: 'accept', id: 's1' })).toBeTruthy();
    for (const sp of ['sardine', 'sardine', 'grouper']) p.addCatch(result([fish(sp)]), at()); expect(p.quests()[0]!.prog).toEqual([[2, 3]]); p.addCatch(result([fish('seahorse')]), at()); W(p).mats.wood = 5; p.run({ c: 'flag', id: 'x', v: 1 }); expect(p.s.mats.wood).toBe(2); ok(p, { c: 'turnin', id: 's1' }); expect(p.s.done).toContain('s1');
    const q = mk((s) => { s.lv = 2; s.flags.sold_out = 1; s.done = ['t1', 't2']; }); expect(q.can({ c: 'accept', id: 's1' })).toBeTruthy();
  });
  it('状态类与旁观类目标', () => {
    const g = (goal: object) => { const d = { id: 'z', name: 'z', kind: 'side' as const, chapter: 1, region: 'sunny' as const, auto: true, self: true, steps: [{ text: '', goal }], reward: {} }; return mk((s) => { s.lv = 5; }, [d as never]); };
    let p = g({ g: 'watch', region: 'sunny', zone: 'q1', sec: 5 }); for (let i = 0; i < 5; i++) p.arrive({ kind: 'find', id: 'watch:q1', v: 1 }); expect(p.s.done).toEqual(['z']);
    p = g({ g: 'go', region: 'sunny', zone: 'q7', hours: [4, 7] }); p.arrive({ kind: 'zone', id: 'q7' }); expect(p.s.done).toEqual([]); W(p).time = 5; p.tick(1.1); expect(p.s.done).toEqual(['z']);
    p = g({ g: 'rest', n: 1 }); p.arrive({ kind: 'dock', id: 'home' }); const d = p.s.day; ok(p, { c: 'rest', until: 6 }); expect(p.s.day).toBe(d + 1); expect(p.s.done).toEqual(['z']);
    p = g({ g: 'rest', n: 1 }); p.arrive({ kind: 'dock', id: 'home' }); W(p).time = 1.5; const d2 = p.s.day; ok(p, { c: 'rest', until: 6 }); expect(p.s.day).toBe(d2); expect(p.s.done, '后半夜才睡也算一夜').toEqual(['z']); p = g({ g: 'rest', n: 1 }); p.arrive({ kind: 'dock', id: 'home' }); W(p).time = 9; ok(p, { c: 'rest', until: 17.2 }); expect(p.s.done, '白天打盹不算').toEqual([]);
    p = g({ g: 'level', n: 5 }); expect(p.s.done).toEqual(['z']); p = g({ g: 'find', id: 'plate', n: 2 }); p.arrive({ kind: 'find', id: 'plate' }); p.arrive({ kind: 'find', id: 'plate' }); expect(p.s.done).toEqual(['z']);
    p = g({ g: 'free', n: 1, sp: 'grouper' }); p.addCatch(result([fish('grouper')], {}, 60, 'released'), at()); expect(p.s.done).toEqual(['z']); p = g({ g: 'free', n: 1 }); p.addCatch(result([fish('grouper')]), at()); ok(p, { c: 'free', uid: p.s.hold[0]!.uid }); expect(p.s.done).toEqual(['z']);
  });
});

describe('买卖与养成', () => {
  const rich = (f?: (s: Save) => void) => mk((s) => { s.lv = 30; s.coin = 1e6; s.pearl = 50; s.unlocked = ['sunny', 'stacks', 'ember', 'rustwater']; s.mats = { wood: 999, iron: 999, silk: 999, 'core:sunny': 99, 'core:stacks': 99, 'core:ember': 99, 'core:rustwater': 99, 'core:voltage': 99 }; f?.(s); }, []);
  it('不靠岸什么都办不成，理由都是整句', () => {
    const p = rich(); W(p).hold = [{ ...fish('sardine'), q: 50 }];
    for (const c of [{ c: 'sell', uids: 'all' }, { c: 'buy', id: 'rod2' }, { c: 'temper', id: 'rod1' }, { c: 'build', id: 'market' }, { c: 'buyShip', id: 'sunrunner' }, { c: 'rest', until: 6 }] as Cmd[]) { expect(p.can(c)).toMatch(/^[A-Z][^\u3000-\u9fff]{8,108}[.!?]$/); expect(p.run(c)[0]).toMatchObject({ k: 'note' }); }
  });
  it('卖鱼、买竿、装上、淬炼、重斫', () => {
    const p = rich((s) => { s.home = { workshop: 3 }; }); p.arrive({ kind: 'dock', id: 'home' }); W(p).hold = [{ ...fish('grouper'), q: 50 }]; const v = p.sellValue(p.s.hold[0]!), c0 = p.s.coin; ok(p, { c: 'sell', uids: 'all' }); expect(p.s.coin).toBe(c0 + v); expect(p.s.ach).toContain('sell1');
    ok(p, { c: 'buy', id: 'rod3' }); expect(p.can({ c: 'buy', id: 'rod3' })).toMatch(/already have/); expect(p.can({ c: 'equip', slot: 'reel', id: 'rod3' })).toBeTruthy(); const g0 = p.loadout().gear; ok(p, { c: 'equip', slot: 'rod', id: 'rod3' }); expect(p.loadout().gear).toBeGreaterThan(g0);
    for (let i = 0; i < 7; i++) ok(p, { c: 'temper', id: 'rod3' }); expect(p.can({ c: 'temper', id: 'rod3' })).toMatch(/Workshop/); expect(p.can({ c: 'forge', id: 'rod2' })).toBeTruthy(); ok(p, { c: 'forge', id: 'rod3' }); expect(p.s.gear.rod3!.forge).toBe(4); ok(p, { c: 'craft', id: 'rod4' }); expect(p.s.gear.rod4).toBeTruthy();
  });
  it('换船先看舱：装不下就不让换，买新船也不倒掉一条鱼', () => {
    const p = rich((s) => { s.ships = ['skiff', 'sunrunner', 'mainstage']; s.ship = 'mainstage'; }); p.arrive({ kind: 'dock', id: 'home' }); const small = () => { W(p).ship = 'skiff'; const n = p.holdMax(); W(p).ship = 'mainstage'; return n; }, n = small(); expect(p.holdMax()).toBeGreaterThan(n + 1); W(p).hold = Array.from({ length: n + 1 }, () => ({ ...fish('sardine'), q: 50 }));
    expect(p.can({ c: 'ship', id: 'skiff' })).toMatch(/won't fit/); p.run({ c: 'ship', id: 'skiff' }); expect(p.s.ship).toBe('mainstage'); W(p).hold = W(p).hold.slice(1); ok(p, { c: 'ship', id: 'skiff' }); p.addCatch(result([], {}, 60, 'left'), at()); expect(p.s.hold).toHaveLength(n);
    const b = rich((s) => { s.ships = ['skiff', 'mainstage']; s.ship = 'mainstage'; for (const k in s.gear) s.gear[k] = { plus: 10, forge: 9 }; }); W(b).hold = Array.from({ length: b.holdMax() }, () => ({ ...fish('sardine'), q: 50 })); const full = b.holdMax(); b.arrive({ kind: 'dock', id: 'home' }); const e = ok(b, { c: 'buyShip', id: 'sunrunner' }); expect(b.s.ships).toContain('sunrunner'); expect(b.s.ship).toBe('mainstage'); expect(has(e, 'note')).toBe(true); expect(b.s.hold).toHaveLength(full);
  });
  it('学谱：层数门槛、变招二选一、洗点会摘技能', () => {
    const p = rich(); ok(p, { c: 'learn', node: 'heavy.a1' }); expect(p.can({ c: 'learn', node: 'heavy.p2' })).toMatch(/3 points/); ok(p, { c: 'learn', node: 'heavy.a1' }); expect(p.can({ c: 'learn', node: 'heavy.a1' })).toMatch(/two versions/); ok(p, { c: 'learn', node: 'heavy.a1', variant: 4 }); expect(p.points().used).toBe(3); ok(p, { c: 'learn', node: 'heavy.a1', variant: 3 }); expect(p.points().used).toBe(3);
    ok(p, { c: 'slot', kind: 'active', i: 0, id: 'heavy.a1' }); expect(p.can({ c: 'slot', kind: 'active', i: 1, id: 'heavy.a2' })).toMatch(/haven't learned/); expect(p.can({ c: 'respec' })).toMatch(/Dock/); p.arrive({ kind: 'dock', id: 'home' }); ok(p, { c: 'respec' }); expect(p.points().used).toBe(0); expect(p.s.presets[0]!.actives[0]).toBeNull();
    const n = mk((s) => { s.lv = 2; s.flags.pick_heavy = 1; }, []); expect(n.can({ c: 'learn', node: 'flow.a1' })).toMatch(/level 3/); ok(n, { c: 'learn', node: 'heavy.a1' }); expect(n.can({ c: 'learn', node: 'heavy.a1' })).toMatch(/No Style Points/);
  });
  it('共鸣要两派各八点；魄位互换不重复；役鱼受船与等级限制', () => {
    const p = rich((s) => { s.dex = { sardine: { seen: 9, n: 9, best: 1, big: 0, gold: 0, perfect: 0 }, grouper: { seen: 9, n: 9, best: 1, big: 0, gold: 0, perfect: 0 } }; s.pond = [{ ...fish('sardine'), lv: 1, xp: 0 }]; }); expect(p.can({ c: 'slot', kind: 'bond', i: 0, id: 'bond' })).toMatch(/8 points/); ok(p, { c: 'slot', kind: 'soul', i: 0, id: 'sardine' }); ok(p, { c: 'slot', kind: 'soul', i: 1, id: 'grouper' }); ok(p, { c: 'slot', kind: 'soul', i: 1, id: 'sardine' }); expect(p.s.presets[0]!.souls.slice(0, 2)).toEqual(['grouper', 'sardine']);
    ok(p, { c: 'slot', kind: 'companion', i: 0, id: p.s.pond[0]!.uid }); expect(p.loadout().companions).toHaveLength(1); expect(p.can({ c: 'slot', kind: 'companion', i: 1, id: p.s.pond[0]!.uid })).toMatch(/Livewell/); expect(p.can({ c: 'slot', kind: 'companion', i: 2, id: null })).toMatch(/level 40/);
  });
  it('船与改装：装备阶不够鲁大脚不卖，改装进面板', () => {
    const p = rich((s) => { s.home = { boatyard: 3 }; }); p.arrive({ kind: 'dock', id: 'home' }); expect(p.can({ c: 'buyShip', id: 'skimmer' })).toMatch(/Tunde/); ok(p, { c: 'buy', id: 'rod3' }); ok(p, { c: 'equip', slot: 'rod', id: 'rod3' }); ok(p, { c: 'buyShip', id: 'sunrunner' }); expect(p.s.ship).toBe('sunrunner'); const sp = p.shipNow().speed, hp = p.loadout().stats.lineHp;
    ok(p, { c: 'mod', id: 'sunrunner:fan' }); for (let i = 0; i < 3; i++) ok(p, { c: 'mod', id: 'sunrunner:tai' }); expect(p.can({ c: 'mod', id: 'sunrunner:tai' })).toMatch(/Boatyard/); expect(p.shipNow().speed).toBeGreaterThan(sp); expect(p.loadout().stats.lineHp).toBeGreaterThan(hp); expect(p.loadout().stats.window).toBeGreaterThan(1); expect(p.can({ c: 'buyShip', id: 'weightless' })).toMatch(/isn't for sale/);
  });
  it('归岛：动工、产出、离线、喂鱼、茶、委托格数', () => {
    const p = rich(); p.arrive({ kind: 'dock', id: 'home' }); for (const id of ['smokehouse', 'smokehouse', 'aquarium', 'aquarium', 'juicebar', 'juicebar', 'museum']) ok(p, { c: 'build', id }); expect(p.s.board.length).toBe(5); expect(p.pending().coin).toBe(0); p.arrive({ kind: 'offline', id: '', v: 8 * 3600 }); const w = p.pending(); expect(w.hours).toBeCloseTo(4.8, 1); expect(w.coin).toBeGreaterThan(0); const c0 = p.s.coin; ok(p, { c: 'collect' }); expect(p.s.coin).toBe(c0 + w.coin); expect(p.can({ c: 'collect' })).toBeTruthy();
    W(p).hold = [{ ...fish('grouper'), q: 50 }, { ...fish('mahi'), q: 90 }]; ok(p, { c: 'keep', uid: p.s.hold[0]!.uid }); const u = p.s.pond[0]!.uid; ok(p, { c: 'feed', uid: u, food: p.s.hold[0]!.uid }); expect(p.s.pond[0]!.lv + p.s.pond[0]!.xp).toBeGreaterThan(1); ok(p, { c: 'tea', id: 'jiang' }); expect(p.loadout().stats.lineHp).toBe(108); expect(p.can({ c: 'tea', id: 'cu' })).toMatch(/One a day/); ok(p, { c: 'rest', until: 6 }); expect(p.loadout().stats.lineHp).toBe(100);
  });
  it('方案：七级前不能换，改名截断', () => { const p = mk((s) => { s.lv = 3; }, []); expect(p.can({ c: 'preset', i: 1 })).toBeTruthy(); const q = rich(); ok(q, { c: 'preset', i: 1 }); ok(q, { c: 'presetName', i: 1, name: 'My very long Voltage Bay loadout name' }); expect(q.s.presets[1]!.name.length).toBe(20); });
  it('两套档互不影响；同一档同样操作结果一致', () => { const run = () => { const p = mk(); for (let i = 0; i < 8; i++) p.addCatch(result([{ ...fish('grouper'), uid: 'k' + i, seed: i }]), at()); p.arrive({ kind: 'dock', id: 'home' }); p.run({ c: 'sell', uids: 'all' }); return p.serialize(); }; expect(run()).toBe(run()); });
});

describe('雾里的货担', () => {
  it('买走一件不等于重抽货架：余下的货与价钱当天不变，买光为止', () => {
    const p = createProgress(newSave(4)); p.run({ c: 'gain', coin: 1e7, xp: 0 }); const s = p.s as { docked: string | null; fogShop?: boolean }; s.docked = null; s.fogShop = true; const sig = () => p.shop().map((x) => `${x.id}:${x.cost.coin}`), was = sig(); let n = 0;
    for (; n < 40; n++) { const it0 = p.shop().find((x) => !p.can({ c: 'buy', id: x.id })); if (!it0) break; p.run({ c: 'buy', id: it0.id }); expect(sig()).toEqual(was); } expect(n).toBe(was.length);
  });
  it('海上没靠岸也能买，收摊后就买不成', () => {
    const p = createProgress(newSave(3)); p.run({ c: 'gain', coin: 1e6, xp: 0 }); const s = p.s as { docked: string | null; fogShop?: boolean }; s.docked = null; s.fogShop = true;
    const L = p.shop(); expect(L.length).toBeGreaterThanOrEqual(2); const it0 = L[0]!; expect(p.can({ c: 'buy', id: it0.id })).toBeNull(); p.run({ c: 'buy', id: it0.id }); expect(p.s.gear[it0.id]).toBeTruthy();
    delete s.fogShop; expect(p.can({ c: 'buy', id: L[1]!.id })).toMatch(/Dock/);
  });
});
