/** 一键收服：选目标与选契符的判断（客户端纯函数）、取数与防连点（Catcher）、模拟层的补掷、必中、不误杀、不白费 */
import { beforeAll, describe, expect, it } from 'vitest';
import { signal } from '@preact/signals';
import { boot } from './helpers';
import { injectDefs, mustSpecies } from '../src/shared/data';
import type { Aim, FxEvent } from '../src/shared/protocol';
import type { SpeciesDef, StatusId } from '../src/shared/types';
import type { BeastEnt, PlayerEnt, Unit } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { svc } from '../src/sim/services';
import { viewOf } from '../src/sim/views';
import { captureOdds, THROW } from '../src/sim/systems/ai/capture';
import { charmsIn, Chooser, grade, pickCharm, SNARE, tier, worth, type Prey } from '../src/client/input/snare';
import { Catcher } from '../src/client/input/catcher';
import { odds } from '../src/client/input/arc';

const prey = (id: number, o: Partial<Prey> = {}): Prey => ({ id, hp: 0.3, dist: 5, odds: 0.4, ...o });
const yes = () => true;

describe('收服键该不该露面', () => {
  it('打到六成血以下、或把握过四成才提示；满血的从不主动提示', () => {
    expect(worth(prey(1, { hp: 0.61, odds: 0.2, ago: 1 }))).toBe(false); expect(worth(prey(1, { hp: 0.6, odds: 0.1, ago: 1 }))).toBe(true); expect(worth(prey(1, { hp: 0.8, odds: 0.4, ago: 1 }))).toBe(true); expect(worth(prey(1, { hp: 0.9, odds: 0.27, ago: 1 }))).toBe(false);
    expect(worth(prey(1, { hp: 1, odds: 0.9, aimed: true }))).toBe(false); expect(worth(prey(1, { hp: 0.99, odds: 0.9, locked: true }))).toBe(false);
    expect(worth(prey(1, { hp: 0.8, odds: 0.5 }))).toBe(false);                                  // 没打过、没瞄着的路过小动物，把握再大也不弹
    expect(worth(prey(1, { hp: 1, odds: 0.05, boss: true }))).toBe(true);                        // 界主臣服窗口总要提示
  });
  it('优先锁定，其次准星，再是刚打过的，最后才看血量', () => {
    const l = [prey(1, { hp: 0.05 }), prey(2, { hp: 0.5, ago: 2 }), prey(3, { hp: 0.55, aimed: true }), prey(4, { hp: 0.58, locked: true })], take = (a: Prey[]) => new Chooser().next(0, a, yes)?.id;
    expect(l.map(tier)).toEqual([4, 3, 1, 0]); expect(take(l)).toBe(4); expect(take(l.slice(0, 3))).toBe(3); expect(take(l.slice(0, 2))).toBe(2); expect(take([prey(1, { hp: 0.4 }), prey(5, { hp: 0.2 })])).toBe(5); expect(take([])).toBeUndefined();
    expect(take([prey(1, { hp: 0.7, odds: 0.1, aimed: true }), prey(2, { hp: 0.2, ago: 1 })])).toBe(2);   // 准星指着的还很健康，就看刚打残的那只
    expect(new Chooser().next(0, l, id => id !== 4 && id !== 3)?.id).toBe(2);                    // 看不见的跳过
  });
  it('界线上来回不闪：收起的界线比露面更宽', () => {
    const c = new Chooser(), at = (t: number, hp: number, o = 0.1) => c.next(t, [prey(1, { hp, odds: o, ago: 1 })], yes)?.id; expect(at(0, 0.62)).toBeUndefined(); expect(at(0.1, 0.59)).toBe(1);
    for (let i = 0; i < 20; i++) expect(at(0.2 + i / 10, i % 2 ? 0.58 : 0.66)).toBe(1); expect(at(3, 0.72)).toBeUndefined(); expect(at(3.1, 0.66)).toBeUndefined();
    expect(at(4, 0.8, 0.41)).toBe(1); expect(at(4.1, 0.8, 0.32)).toBe(1); expect(at(4.2, 0.8, 0.29)).toBeUndefined();
  });
  it('换目标要隔一会儿，锁定立刻换；被挡住有宽限', () => {
    const c = new Chooser(), a = prey(1, { hp: 0.5, ago: 1 }), b = prey(2, { hp: 0.1, ago: 1 }); expect(c.next(0, [a], yes)!.id).toBe(1); expect(c.next(0.3, [a, b], yes)!.id).toBe(1); expect(c.next(SNARE.dwell + 0.05, [a, b], yes)!.id).toBe(2);
    expect(c.next(1, [a, { ...b, hp: 0.45 }], yes)!.id).toBe(2);                                  // 差不多残的不换
    expect(c.next(0.8, [{ ...a, locked: true }, b], yes)!.id).toBe(1); const hid = () => false; expect(c.next(1, [a], hid)!.id).toBe(1); expect(c.next(0.8 + SNARE.grace + 0.1, [a], hid)).toBeNull(); expect(c.next(3, [a], yes)!.id).toBe(1);
    expect(c.next(3.05, [b], yes)!.id).toBe(2);                                                   // 原来那只没了，不必等
  });
});
describe('用哪张契符', () => {
  const l = [{ id: 'c', bonus: 2.4, n: 1 }, { id: 'a', bonus: 1, n: 5 }, { id: 'b', bonus: 1.6, n: 2 }], by = (k: number) => (c: { bonus: number }) => Math.min(0.98, c.bonus * k);
  it('够用的里面最便宜的；都不够就用最好的；用完的不算', () => {
    expect(pickCharm(l, by(0.55))!.id).toBe('a'); expect(pickCharm(l, by(0.35))!.id).toBe('b'); expect(pickCharm(l, by(0.1))!.id).toBe('c'); expect(pickCharm(l, by(0))!.id).toBe('a');   // 都一样没用时别浪费好的
    expect(pickCharm([{ id: 'a', bonus: 1, n: 0 }, l[2]], by(0.9))!.id).toBe('b'); expect(pickCharm([], by(1))).toBeNull(); expect(pickCharm(l, by(0.47), 'a')!.id).toBe('a'); expect(pickCharm(l, by(0.47))!.id).toBe('b');
  });
  it('背包同名合并，别的东西不算', () => { expect(charmsIn([{ id: 'a', n: 2 }, null, { id: 'x', n: 9 }, { id: 'a', n: 3 }], id => id === 'a' ? 1 : undefined)).toEqual([{ id: 'a', bonus: 1, n: 5 }]); expect([0.6, 0.3, 0.1].map(grade)).toEqual(['hi', 'mid', 'lo']); });
});

// ───── 模拟层 ─────
beforeAll(() => { const calm: SpeciesDef = { ...mustSpecies('mossbun'), active: 'any', drops: [] }; const l: SpeciesDef[] = [{ ...calm, id: 't_calm', temper: 'neutral' }, { ...calm, id: 't_wolf', temper: 'aggressive' }]; injectDefs('species', l); });
type Env = ReturnType<typeof boot>;
const tp = (w: World, p: PlayerEnt, x: number, z: number) => { p.x = x; p.z = z; p.y = w.ground(x, z); p.safePos = [x, p.y, z]; p.impulseUntil = w.time + 1; w.reindex(p); };
/** 清场：没有别的野兽、资源点与新手赠礼干扰。roll=结契掷骰的结果 */
function arena(n = 1): [Env, World, PlayerEnt, (ok: boolean) => void] {
  const e = boot(n), w = e.w(), p = e.p; w.state.spawn.next = 1e9; for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u); for (const q of [...w.ents.values()]) if (q.kind === 'node' && Math.hypot(q.x - p.x, q.z - p.z) < 60) w.remove(q);
  const chance = w.rng.chance.bind(w.rng); return [e, w, p, ok => { w.rng.chance = (k: number) => k < 0.985 ? ok : chance(k); }];
}
const put = (w: World, p: PlayerEnt, dx: number, dz: number, hp = 0.2, sp = 't_calm') => { const b = svc.spawnBeast(w, sp, 1, p.x + dx, p.z + dz); b.hp = b.stats.maxHp * hp; return b; };
const aimAt = (p: PlayerEnt, b: Unit): Aim => ({ x: b.x, y: b.y + 0.5, z: b.z, rot: Math.atan2(b.x - p.x, b.z - p.z), pitch: 0, target: b.id });
const slot = (p: PlayerEnt, id = 'talisman1') => (p.realm?.bag ?? p.save.bag).findIndex(s => s?.id === id);
const cast = (e: Env, b: Unit, id?: string) => e.cmd({ c: 'useItem', slot: slot(e.p, id), aim: aimAt(e.p, b) });
const caps = (e: Env, i = 0) => (e.conns[i].of('fx').flatMap(m => m.e) as FxEvent[]).filter(f => f.f === 'capture') as Extract<FxEvent, { f: 'capture' }>[];
const stock = (p: PlayerEnt, n: number, id = 'talisman1') => { const c = svc.count(p, id); if (c) svc.take(p, id, c); svc.give(p, id, n); };
const level = (p: PlayerEnt, lv: number) => { p.save.lv = p.lv = lv; svc.recompile(p); p.hp = p.stats.maxHp; };
const smash = (w: World, b: BeastEnt, p: PlayerEnt | null = null) => svc.hurt(w, b, 1e6, { src: p });

describe('投符手感', () => {
  it('普攻挥到一半、刚吃完东西都能立刻投，不必先选中契符', () => {
    const [e, w, p] = arena(); stock(p, 3); svc.give(p, 'berry', 2); const b = put(w, p, 0, 8); p.save.hunger = 40; e.run(0.1); e.cmd({ c: 'attack', aim: aimAt(p, b) }); expect(p.cds.basic).toBeGreaterThan(0); e.cmd({ c: 'useItem', slot: slot(p, 'berry'), aim: aimAt(p, b) }); expect(p.save.hunger).toBeGreaterThan(40);
    e.conn.clear(); cast(e, b); expect(svc.count(p, 'talisman1')).toBe(2); e.run(0.05); expect(caps(e).map(f => [f.stage, f.id])).toEqual([['throw', b.id]]); expect(p.hold ?? null).toBeNull();
  });
  it('冷却里按下的那次不会被吞：冷却一到补掷，且只补一张', () => {
    const [e, w, p, roll] = arena(); roll(false); stock(p, 9); const a = put(w, p, -3, 8), b = put(w, p, 3, 8); e.run(0.1); e.conn.clear(); cast(e, a); for (let i = 0; i < 5; i++) cast(e, b); expect(svc.count(p, 'talisman1')).toBe(8); e.run(THROW.cd - 0.1); expect(svc.count(p, 'talisman1')).toBe(8); e.run(0.2);
    expect(svc.count(p, 'talisman1')).toBe(7); expect(caps(e).filter(f => f.stage === 'throw').map(f => f.id)).toEqual([a.id, b.id]); e.run(6); expect(svc.count(p, 'talisman1')).toBe(7);
  });
  it('连点同一只只花一张：在途、摇动、收走之后都不再扣', () => {
    const [e, w, p, roll] = arena(); roll(true); stock(p, 9); const b = put(w, p, 0, 10); e.run(0.1); for (let i = 0; i < 90 && !b.dead; i++) { cast(e, b); e.run(0.05); } expect(b.dead).toBe(true); expect(p.save.beasts.at(-1)?.sp).toBe('t_calm'); for (let i = 0; i < 4; i++) { cast(e, b); e.run(0.3); } expect(svc.count(p, 'talisman1')).toBe(8);
  });
  it('锁定的契符不会被中间的另一只截走，目标跑动也必中', () => {
    const [e, w, p, roll] = arena(); roll(true); stock(p, 5); const far = put(w, p, 0, 16), mid = put(w, p, 0, 8); e.run(0.1); cast(e, far); for (let i = 0; i < 20; i++) { far.x += 0.45; w.reindex(far); far.vx = 9; e.run(0.05); } expect(mid.ai.cap).toBeUndefined(); expect(far.ai.cap?.pid).toBe(p.pid); e.run(3); expect(far.dead).toBe(true); expect(mid.dead).toBeFalsy();
  });
  it('射程、冷却、数量由服务端说了算', () => {
    const [e, w, p] = arena(); stock(p, 1); const b = put(w, p, 0, THROW.range + 6); e.run(0.1); e.conn.clear(); cast(e, b); e.run(0.05); expect(caps(e)).toEqual([]); expect(e.conn.of('toast').some(t => t.text.includes('够不着'))).toBe(true); e.run(2); expect(b.ai.cap).toBeUndefined(); expect(svc.count(p, 'talisman1')).toBe(1);   // 够不着：不掷也不扣，并说明缘由
    e.conn.clear(); e.cmd({ c: 'useItem', slot: slot(p), aim: { ...aimAt(p, b), target: undefined } }); e.run(0.05); const [f] = caps(e); expect(f).toMatchObject({ stage: 'throw', id: 0 }); expect(Math.hypot(f.x - p.x, f.z - p.z)).toBeLessThanOrEqual(THROW.range + 0.01); e.run(2); expect(b.ai.cap).toBeUndefined(); stock(p, 0);   // 没指定目标、指得再远也只落在射程之内
    const c = put(w, p, 0, 6); e.conn.clear(); e.cmd({ c: 'useItem', slot: 0, aim: aimAt(p, c) }); e.cmd({ c: 'useItem', slot: slot(p), aim: aimAt(p, c) }); e.run(1.5); expect(caps(e).filter(f => f.stage === 'throw')).toEqual([]); expect(c.ai.cap).toBeUndefined();
  });
  it('画面慢一拍：按下时还在射程内、送到时刚跑出去一两步的，照样投得中', () => {
    const [e, w, p, roll] = arena(); roll(true); stock(p, 2); const b = put(w, p, 0, THROW.range + 1.5); e.run(0.1); e.conn.clear(); cast(e, b); e.run(0.05); expect(caps(e)[0]).toMatchObject({ stage: 'throw', id: b.id }); e.run(1.2); expect(b.ai.cap?.pid).toBe(p.pid); expect(svc.count(p, 'talisman1')).toBe(1);
  });
  it('秘境里花的是灵囊里的符，补掷也一样', () => {
    const [e, w, p, roll] = arena(); roll(false); stock(p, 4); p.realm = { squad: 'P', bag: [null, { id: 'talisman2', n: 3 }], safe: [], beasts: [], startedAt: 0, kills: 0 }; const a = put(w, p, -3, 7), b = put(w, p, 3, 7); cast(e, a, 'talisman2'); cast(e, b, 'talisman2'); e.run(0.6); expect(p.realm.bag[1]).toMatchObject({ n: 1 }); expect(p.save.bag.reduce((n, s) => n + (s?.id === 'talisman1' ? s.n : 0), 0)).toBe(4);
  });
  it('途中被同伴先收走：契符飞回手中', () => {
    const [e, w, p, roll] = arena(2); roll(true); stock(p, 2); const b = put(w, p, 0, 14); tp(w, e.ps[1], p.x + 2, p.z + 12); e.run(0.1); cast(e, b); expect(svc.count(p, 'talisman1')).toBe(1); svc.tryCapture(w, e.ps[1], b, 9, 1); e.run(0.1); expect(svc.count(p, 'talisman1')).toBe(2); e.run(4); expect(e.ps[1].save.beasts.length).toBe(1); expect(p.save.beasts.length).toBe(0);
  });
});
describe('不误杀', () => {
  it('契符在途、摇动、刚挣脱时都打不死；之后照常', () => {
    const [e, w, p, roll] = arena(); roll(false); stock(p, 5); const b = put(w, p, 0, 12); e.run(0.1); cast(e, b); smash(w, b, p); smash(w, b); expect(b.hp).toBeGreaterThan(0); expect(b.hp).toBeLessThanOrEqual(1);
    for (let i = 0; i < 40 && !b.ai.cap; i++) { smash(w, b, p); e.run(0.05); } expect(b.ai.cap).toBeTruthy(); svc.applyStatus(w, b, { id: 'burn', dur: 9, power: 99, stack: 5 }, p);
    let n = 0; while (b.ai.cap && n++ < 80) { smash(w, b, p); smash(w, b); e.run(0.05); expect(b.dead).toBeFalsy(); } expect(b.ai.cap).toBeUndefined(); const t = w.time; while (w.time < t + THROW.mercy - 0.1) { smash(w, b, p); expect(b.hp).toBeGreaterThan(0); e.run(0.05); }
    e.run(0.3); svc.clearStatus(w, b, 'invuln'); /* 苔团兔自己会隐身无敌 */ smash(w, b, p); expect(b.hp).toBe(0);
  });
  it('摇动前染上的灼烧毒伤，挣脱时一并抖落，不会转眼烧死', () => {
    const [e, w, p, roll] = arena(); roll(false); stock(p, 5); const b = put(w, p, 0, 6); for (const id of ['burn', 'poison', 'bleed', 'shock'] as StatusId[]) svc.applyStatus(w, b, { id, dur: 60, power: 9, stack: 3 }, p); cast(e, b); e.run(0.6); expect(b.ai.cap).toBeTruthy(); for (let i = 0; i < 80 && b.ai.cap; i++) e.run(0.05); expect(b.statuses.map(s => s.id).filter(i => ['burn', 'poison', 'bleed', 'shock'].includes(i))).toEqual([]); e.run(1.5); expect(b.hp).toBeGreaterThan(0); expect(b.dead).toBeFalsy();
  });
  it('主人投过契符的，随从早早收手；没投过的照打', () => {
    const run = (wooed: boolean) => { const [e, w, p] = arena(); stock(p, 5); level(p, 10); const i = svc.newInst('t_wolf', 10); svc.giveBeast(p, i, 'reward'); e.cmd({ c: 'loadout', slot: 'f1', uid: i.uid }); e.run(0.5); const b = put(w, p, 0, 5, 0.3); b.base.atk = b.stats.atk = 0; if (wooed) b.ai.wooed = w.time + 30; const h = b.hp; svc.hurt(w, b, 0.01, { src: p }); for (let k = 0; k < 160 && b.hp > h * 0.9; k++) { svc.hurt(w, b, 0.001, { src: p, silent: true }); e.run(0.05); } return b.hp / h; };
    expect(run(false)).toBeLessThan(0.95); expect(run(true)).toBeGreaterThan(0.95);
  });
  it('没投符的野兽照样打得死', () => { const [e, w, p] = arena(), b = put(w, p, 0, 6); e.run(0.1); smash(w, b, p); expect(b.hp).toBe(0); });
});

// ───── 客户端取数 ─────
/** 只有取数所需字段的假客户端 */
function fake(e: Env, w: World, p: PlayerEnt) {
  const ents = new Map<number, any>(), s: any = { t: 0, now: () => s.t, ents, you: p.id, me: p, loadout: signal({ stats: p.stats }), sheet: signal({ stats: p.stats, temp: [] }), profile: signal({ lv: p.lv }), beasts: signal(p.save.beasts), realm: signal(null) };
  const sync = () => { ents.clear(); for (const u of w.units.values()) if (!u.dead) { const v = viewOf(u); ents.set(u.id, { id: u.id, v, x: u.x, y: u.y, z: u.z, rot: u.rot, hpr: u.hp / u.stats.maxHp }); } }; sync();
  const c: any = { store: s, ents: { model: () => undefined } }, aimer: any = { target: null, lock: null, visible: () => true }; return { c, s, sync, aimer, k: new Catcher(c, aimer, () => p.save.bag) };
}
describe('界面上的成功率', () => {
  it('与服务端掷骰用的数字一致（等级、血量、状态、精英、迷醉、臣服与怜悯）', () => {
    const [e, w, p] = arena(); let n = 0; for (let i = 0; i < 60; i++) {
      const b = put(w, p, (i % 7) - 3, 5 + i % 9, 0.05 + (i * 37 % 95) / 100, ['mossbun', 'leafox', 'ironboar', 't_wolf'].filter(s => { try { return mustSpecies(s); } catch { return false; } })[i % 3]); b.lv = 1 + i % 25; b.rot = i; b.tame = i % 3 ? 0 : i; if (i % 4 === 0) b.ai.elite = true; if (i % 5 === 0) svc.applyStatus(w, b, { id: (['sleep', 'frozen', 'root', 'stun'] as StatusId[])[i % 4], dur: 5 }); if (i % 6 === 0) svc.addBuff(w, b, { id: 'lure', name: '迷醉', dur: 8, stats: { capture: 0.2 } }); if (i % 11 === 0) { b.mode = 'boss'; b.ai.submit = w.time + 60; b.mood = 'sleep'; b.ai.pity = i % 4; }
      const { c } = fake(e, w, p), it = { talisman: { bonus: 1 + i % 3 } } as any; expect(odds(c, c.store.ents.get(b.id), it)).toBeCloseTo(captureOdds(w, p, b, 1 + i % 3), 2); n++; w.remove(b);
    } expect(n).toBe(60);
  });
  it('迷醉这类加成一上身就同步给客户端', () => { const [e, w, p] = arena(), b = put(w, p, 0, 6); e.run(0.2); e.conn.clear(); svc.addBuff(w, b, { id: 'lure', name: '迷醉', dur: 0.4, stats: { capture: 0.2 } }); const last = () => e.conn.of('ents').flatMap(m => m.upd ?? []).filter(v => v.id === b.id).at(-1); e.run(0.15); expect(last()?.data?.bond).toBe(0.2); e.run(0.6); expect(last()?.data?.bond).toBeUndefined(); });
});
describe('收服键的状态', () => {
  it('打残 → 可投 → 出手后不再可点 → 挣脱后立刻又可投；打死与收走就收起', () => {
    const [e, w, p] = arena(); stock(p, 5); const b = put(w, p, 0, 6, 0.9), { k, s, sync } = fake(e, w, p), fx = (o: object) => k.event({ f: 'capture', id: b.id, src: p.id, x: 0, y: 0, z: 0, ...o } as FxEvent), at = (t: number) => { s.t = t; sync(); k.update(1, true); return k.view.value; };
    expect(at(1)).toBeNull(); k.event({ f: 'dmg', id: b.id, src: p.id, n: 5, x: 0, y: 0, z: 0 } as FxEvent); b.hp = b.stats.maxHp * 0.3; const v = at(1.2)!; expect(v).toMatchObject({ id: b.id, state: 'ready', item: 'talisman1', n: 5 }); expect(v.odds).toBeCloseTo(captureOdds(w, p, b, 1), 2); expect(at(1.3)).toBe(v);   // 内容没变就不更新信号，界面不重绘
    k.sent(b.id); expect(k.view.value!.state).toBe('busy'); expect(at(2)!.state).toBe('busy'); fx({ stage: 'throw', n: 0.5 }); fx({ stage: 'shake', n: 2 }); expect(at(2.3)).toMatchObject({ state: 'busy', step: 2, id: b.id }); fx({ stage: 'fail' }); expect(at(2.4)!.state).toBe('ready');
    k.sent(b.id); expect(at(3)!.state).toBe('busy'); expect(at(4)!.state).toBe('ready');          // 服务端没理会（没掷成）：过一会儿恢复
    stock(p, 0); expect(at(4.2)).toMatchObject({ state: 'none', item: null, n: 0 }); b.hp = 0; expect(at(4.4)).toBeNull(); k.update(1, false); expect(k.view.value).toBeNull();
  });
  it('在射程边上来回跑：亮起后要退得更远才收，不忽闪', () => {
    const [e, w, p] = arena(); stock(p, 5); const b = put(w, p, 0, SNARE.range + 0.6), { k, s, sync } = fake(e, w, p), at = (t: number, d: number) => { s.t = t; b.z = p.z + d; sync(); k.update(1, true); return !!k.view.value; };
    expect(at(1, SNARE.range + 0.6)).toBe(false); expect(at(1.1, SNARE.range - 0.2)).toBe(true); for (let i = 0; i < 20; i++) expect(at(1.2 + i / 10, SNARE.range + (i % 2 ? 0.8 : -0.8))).toBe(true); expect(at(4, SNARE.rangeOff + 0.2)).toBe(false); expect(at(4.1, SNARE.range + 0.6)).toBe(false); expect(SNARE.rangeOff).toBeLessThan(THROW.range);
  });
  it('自家随从、放养的、别人正在结契的都不算', () => {
    const [e, w, p] = arena(); stock(p, 5); const a = put(w, p, 0, 5), b = put(w, p, 2, 5), c = put(w, p, 4, 5); a.owner = p.id; a.mode = 'follow'; b.mode = 'ranch'; c.mood = 'capture'; const { k } = fake(e, w, p); k.refresh(); expect(k.view.value).toBeNull();
  });
  it('界主：交战时不提示，臣服后立刻提示，照样能投出去', () => {
    const [e, w, p] = arena(); stock(p, 5); const b = svc.spawnBeast(w, 'verdantstag', 14, p.x, p.z + 8, { mode: 'boss' }), f = fake(e, w, p); b.hp = b.stats.maxHp * 0.2; f.sync(); f.k.refresh(); expect(f.k.view.value).toBeNull();
    svc.hurt(w, b, 1e9, { src: p, trueDmg: true } as never); expect(b.ai.submit).toBeGreaterThan(0); f.sync(); f.k.refresh(); expect(f.k.view.value).toMatchObject({ id: b.id, state: 'ready', item: 'talisman1' }); e.cmd({ c: 'useItem', slot: p.save.bag.findIndex(x => x?.id === 'talisman1'), aim: { x: b.x, y: b.y + 1, z: b.z, rot: 0, pitch: 0, target: b.id } }); e.run(1); expect(svc.count(p, 'talisman1')).toBe(4); expect(b.ai.cap).toBeTruthy();
  });
  it('随从打残的也算我打的；囊满时说明', () => {
    const [e, w, p] = arena(); stock(p, 5); const b = put(w, p, 0, 8, 0.75), pet = put(w, p, 1, 1, 1); pet.owner = p.id; pet.mode = 'follow'; stock(p, 3, 'talisman4'); const f = fake(e, w, p); f.k.refresh(); expect(f.k.view.value).toBeNull(); f.k.event({ f: 'dmg', id: b.id, src: pet.id, n: 5, x: 0, y: 0, z: 0 } as FxEvent); f.k.refresh(); expect(f.k.view.value).toMatchObject({ id: b.id, state: 'ready' });
    f.s.beasts.value = Array(200).fill({}); f.k.refresh(); expect(f.k.view.value!.state).toBe('full');
  });
});
