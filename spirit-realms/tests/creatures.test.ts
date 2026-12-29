import { beforeAll, describe, expect, it } from 'vitest';
import { boot } from './helpers';
import { getItem, getSpecies, injectDefs, mustSpecies, SPECIES, WORLDS } from '../src/shared/data';
import { captureChance, wildStats } from '../src/shared/formulas';
import type { ActiveSlot, BeastInst, SpeciesDef } from '../src/shared/types';
import type { BeastEnt, ChestEnt, PlayerEnt, RaiderEnt } from '../src/sim/ents';
import type { FxEvent } from '../src/shared/protocol';
import { svc } from '../src/sim/services';
import { interacts, itemUses } from '../src/sim/registry';
import type { World } from '../src/sim/world';
import { captureOdds } from '../src/sim/systems/ai/capture';
import { companionsOf, COMP, party } from '../src/sim/systems/ai/companion';
import { BOSS } from '../src/sim/systems/ai/boss';
import { ensureBoss } from '../src/sim/systems/spawn';
import { shareXp } from '../src/sim/systems/beasts';
import { spawnMaster, spawnSquad } from '../src/sim/systems/raiders';
import { begin } from '../src/sim/systems/ai/attack';
import { goTo } from '../src/sim/systems/ai/move';
import { threat } from '../src/sim/systems/ai/common';

const form = (sp: string, slot: ActiveSlot, kind: string) => ({ kind, name: sp + slot, desc: '', stats: {}, awaken: [{ desc: '', mods: [] }, { desc: '', mods: [] }] as any, skill: { id: `${sp}.${slot}`, name: slot + '技', desc: '', life: '', element: 'wood' as const, tags: ['proj' as const], cd: 5, cost: 5, ops: slot === 'wing' ? [{ op: 'dash' as const, dist: 6, time: 0.3, payload: { power: 1 } }] : slot === 'armor' ? [{ op: 'buff' as const, who: 'self' as const, dur: 4, shield: 2 }] : [{ op: 'proj' as const, count: 3, spread: 0.3, speed: 20, radius: 0.4, dist: 18, payload: { power: 0.8 } }] } });
const mk = (id: string, o: Partial<SpeciesDef> = {}): SpeciesDef => ({
  id, no: 900, name: '试·' + id, title: '', desc: '', element: 'wood', family: 'beast', rarity: 1, world: 'verdant', base: { hp: 100, atk: 100, def: 100, spi: 100, spd: 5 }, body: { plan: 'quad', size: 1, colors: { main: '#fff', belly: '#fff', accent: '#fff', glow: '#fff', eye: '#000' }, features: [] }, signature: 'weapon',
  forms: { weapon: form(id, 'weapon', 'sword'), armor: form(id, 'armor', 'bark'), wing: form(id, 'wing', 'leaf'), relic: form(id, 'relic', 'orb') } as any, rune: { id, name: '试纹', desc: '', life: '', mods: [{ k: 'power', mul: 1.1 }] }, ult: { name: '', desc: '', stats: {}, start: [] },
  attacks: [{ id: 'bite', name: '扑咬', ops: [{ op: 'melee', reach: 2.4, angle: 1.6, payload: { power: 1 } }], range: 2, cd: 1.2, windup: 0.4 }, { id: 'spit', name: '喷吐', ops: [{ op: 'proj', count: 1, speed: 18, radius: 0.4, dist: 14, payload: { power: 0.8 } }], min: 4, range: 11, cd: 3, windup: 0.5 }],
  companion: { role: 'assault', aura: { atk: 0.05 }, desc: '' }, work: { chop: 3, mine: 2 }, ranch: { product: 'fiber', every: 100, feed: ['grass'], likes: ['berry'] }, temper: 'aggressive', active: 'any', capture: { base: 0.4, hint: '' }, drops: [{ item: 'hide', n: [1, 2], chance: 1 }], ...o,
});
beforeAll(() => {
  injectDefs('species', [mk('t_wolf'), mk('t_shy', { temper: 'timid' }), mk('t_calm', { temper: 'neutral' }), mk('t_guard', { companion: { role: 'guard', aura: { def: 0.1 }, desc: '' } }), mk('t_medic', { companion: { role: 'support', aura: { regen: 0.001 }, desc: '' } }), mk('t_pick', { companion: { role: 'gather', aura: { harvest: 0.1 }, desc: '' }, temper: 'neutral' }),
    mk('t_easy', { temper: 'neutral', capture: { base: 1, hint: '' } }), mk('t_hard', { temper: 'neutral', capture: { base: 0, hint: '' } }), mk('t_bird', { body: { ...mk('x').body, plan: 'bird', hover: 1.5 } }),
    mk('t_boss', { boss: true, rarity: 4, element2: 'light', body: { ...mk('x').body, size: 5 }, capture: { base: 0.9, hint: '' }, attacks: [...mk('x').attacks, { id: 'p2', name: '怒潮', phase: 2, ops: [{ op: 'nova', radius: 6, payload: { power: 1.2 } }], range: 6, cd: 4, windup: 0.7 }] })]);
});
type Env = ReturnType<typeof boot>;
/** 关掉刷新导演并清空野兽，找一块开阔平地放置玩家 */
function quiet(e: Env): World {
  const w = e.w(); w.state.spawn.next = 1e9; for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u);
  for (const n of [...w.ents.values()]) if (n.kind === 'node' && Math.hypot(n.x - e.p.x, n.z - e.p.z) < 40) w.remove(n); return w;
}
const tp = (w: World, p: PlayerEnt, x: number, z: number) => { p.x = x; p.z = z; p.y = w.ground(x, z); p.safePos = [x, p.y, z]; p.impulseUntil = w.time + 1; w.reindex(p); };
/** 找一片直径 ~50m、无水缓坡的空地 */
function field(e: Env): [World, number, number] {
  const w = quiet(e), t = w.terrain; let best: [number, number] = [e.p.x, e.p.z], bs = 1e9;
  for (let i = 0; i < 400; i++) { const x = w.rng.range(-t.half + 50, t.half - 50), z = w.rng.range(-t.half + 50, t.half - 50); let s = 0; for (let k = 0; k < 24; k++) { const r = 5 + (k % 4) * 7, a = k * 0.9, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; s += t.slope(px, pz) + (w.isWater(px, pz) || w.isVoid(px, pz) ? 5 : 0); } w.each(x, z, 30, n => { if (n.kind !== 'node' && n.kind !== 'drop') s += 3; }); if (s < bs) { bs = s; best = [x, z]; } }
  for (const n of [...w.ents.values()]) if (n.kind === 'node' && Math.hypot(n.x - best[0], n.z - best[1]) < 40) w.remove(n); tp(w, e.p, ...best); e.p.lastCombat = -99; return [w, ...best];
}
const give = (p: PlayerEnt, sp: string, lv = 5, o: Partial<BeastInst> = {}) => { const i = svc.newInst(sp, lv, { shiny: false, traits: [], ...o }); svc.giveBeast(p, i, 'reward'); return i; };
const fxs = (e: Env, i = 0) => e.conns[i].of('fx').flatMap(m => m.e) as FxEvent[];
const until = (e: Env, f: () => boolean, sec: number) => { for (let i = 0; i < sec * 20; i++) { if (f()) return true; e.run(0.05); } return f(); };
const level = (e: Env, lv: number, i = 0) => { const p = e.ps[i]; p.save.lv = p.lv = lv; svc.recompile(p); p.hp = p.stats.maxHp; };

describe('灵兽个体', () => {
  it('资质/特性/异色分布合理，uid 唯一', () => {
    let shiny = 0; const ids = new Set<string>(); for (let i = 0; i < 6000; i++) { const b = svc.newInst('t_wolf', 7); ids.add(b.uid); if (b.shiny) shiny++; for (const k of ['hp', 'atk', 'def', 'spi'] as const) { expect(b.tal[k]).toBeGreaterThanOrEqual(0); expect(b.tal[k]).toBeLessThanOrEqual(100); } expect(new Set(b.traits).size).toBe(b.traits.length); expect(b.traits.length).toBeLessThanOrEqual(3); expect(b.traits.some(t => t.startsWith('mut'))).toBe(false); }
    expect(ids.size).toBe(6000); expect(shiny).toBeGreaterThan(8); expect(shiny).toBeLessThan(70); expect(svc.newInst('t_wolf', 999).lv).toBe(60);
  });
  it('入囊：图鉴/悟性/事件；秘境中先进灵囊；囊满拒收', () => {
    const e = boot(1), p = e.p, ev: string[] = []; quiet(e); e.game.bus.on('capture', x => ev.push(x.inst.sp)); const ins = p.save.insight; give(p, 't_wolf'); expect(p.save.codex.t_wolf).toMatchObject({ seen: true, caught: 1 }); expect(p.save.insight).toBeGreaterThan(ins); expect(ev).toEqual(['t_wolf']);
    const i2 = p.save.insight; give(p, 't_wolf'); expect(p.save.codex.t_wolf.caught).toBe(2); expect(p.save.insight).toBe(i2);
    p.realm = { squad: 'P', bag: [], safe: [], beasts: [], startedAt: 0, kills: 0 }; give(p, 't_shy'); expect(p.realm.beasts.length).toBe(1); expect(p.save.beasts.length).toBe(2); expect(ev.length).toBe(2); p.realm = undefined;
    while (p.save.beasts.length < 200) p.save.beasts.push(svc.newInst('t_wolf', 1)); give(p, 't_shy'); expect(p.save.beasts.length).toBe(200);
  });
  it('经验等级上限=玩家等级+3，熟练度升阶', () => {
    const e = boot(1), p = e.p; quiet(e); const i = give(p, 't_wolf', 1); svc.addBeastXp(p, i, 1e7); expect(i.lv).toBe(p.save.lv + 3); svc.addBeastXp(p, i, NaN); svc.addBeastXp(p, i, -5); expect(Number.isFinite(i.xp)).toBe(true); svc.addMastery(p, i, 160); expect(i.mastery).toBe(160);
  });
  it('照料：喂食/抚摸/改名/刻印/放生/疗伤，非法参数无效', () => {
    const e = boot(1), p = e.p; quiet(e); const a = give(p, 't_wolf'), b = give(p, 't_calm'); a.hunger = 20; a.mood = 40; if (getItem('berry')) { svc.give(p, 'berry', 3); const n = svc.count(p, 'berry'); e.cmd({ c: 'beast', op: 'feed', uid: a.uid, arg: 'berry' }); expect(a.hunger).toBeGreaterThan(20); expect(a.mood).toBeGreaterThan(50); expect(svc.count(p, 'berry')).toBe(n - 1); }
    const bd = a.bond; e.cmd({ c: 'beast', op: 'pet', uid: a.uid }); expect(a.bond).toBeGreaterThan(bd); const b2 = a.bond; e.cmd({ c: 'beast', op: 'pet', uid: a.uid }); expect(a.bond).toBe(b2);
    e.cmd({ c: 'beast', op: 'rename', uid: a.uid, arg: ' <小白>名字特别特别特别长啊 ' }); expect([...a.nick!].length).toBeLessThanOrEqual(10); expect(a.nick).not.toContain('<'); e.cmd({ c: 'beast', op: 'rename', uid: 'nope', arg: 'x' });
    svc.give(p, 'seal:t_shy', 1); e.cmd({ c: 'beast', op: 'seal', uid: a.uid, arg: 'seal:t_shy' }); expect(a.rune2).toBe('t_shy'); expect(svc.count(p, 'seal:t_shy')).toBe(0); e.cmd({ c: 'beast', op: 'seal', uid: b.uid, arg: 'seal:t_wolf' }); expect(b.rune2).toBeUndefined();
    e.cmd({ c: 'loadout', slot: 'weapon', uid: b.uid }); e.cmd({ c: 'beast', op: 'release', uid: b.uid }); expect(p.save.beasts).toEqual([a]); expect(p.save.presets[0].weapon).toBeUndefined(); e.cmd({ c: 'beast', op: 'release', uid: a.uid }); expect(p.save.beasts.length).toBe(1);
  });
});

describe('灵阵装配', () => {
  it('解锁、交换、一只不占两槽、卸下', () => {
    const e = boot(1), p = e.p, eq: string[] = []; quiet(e); e.game.bus.on('equip', x => eq.push(x.slot)); const a = give(p, 't_wolf'), b = give(p, 't_calm'), lo = () => p.save.presets[p.save.preset];
    e.cmd({ c: 'loadout', slot: 'weapon', uid: a.uid }); expect(lo().weapon).toBe(a.uid); expect(p.compiled.skills.weapon).toBeTruthy(); e.cmd({ c: 'loadout', slot: 'wing', uid: b.uid }); expect(lo().wing).toBeUndefined();
    level(e, 3); e.cmd({ c: 'loadout', slot: 'wing', uid: b.uid }); expect(lo().wing).toBe(b.uid); e.cmd({ c: 'loadout', slot: 'wing', uid: a.uid }); expect(lo()).toMatchObject({ wing: a.uid, weapon: b.uid }); expect(new Set(Object.values(lo())).size).toBe(Object.values(lo()).length);
    e.cmd({ c: 'loadout', slot: 'r2', uid: a.uid }); expect(lo().r2).toBeUndefined(); e.cmd({ c: 'loadout', slot: 'bogus' as never, uid: a.uid }); e.cmd({ c: 'loadout', slot: 'f1', uid: 'nope' }); expect(lo().f1).toBeUndefined();
    e.cmd({ c: 'loadout', slot: 'wing', uid: null }); expect(lo().wing).toBeUndefined(); expect(eq.length).toBeGreaterThan(3); expect(svc.slotUnlocked(p, 'core')).toBe(false); level(e, 4); expect(svc.slotUnlocked(p, 'core'), '四级开坐骑位').toBe(true); level(e, 10); for (const s of ['weapon', 'wing', 'relic', 'armor', 'r1', 'f1', 'f2', 'core'] as const) expect(svc.slotUnlocked(p, s)).toBe(true); for (const s of ['r2', 'r3', 'r4'] as const) expect(svc.slotUnlocked(p, s)).toBe(false);
  });
  it('灵伤/驻守自动离阵并在恢复后归位', () => {
    const e = boot(1), p = e.p; quiet(e); const a = give(p, 't_wolf'), lo = () => p.save.presets[0]; e.cmd({ c: 'loadout', slot: 'weapon', uid: a.uid }); a.wound = 3; e.run(1.5); expect(lo().weapon).toBeUndefined(); e.cmd({ c: 'loadout', slot: 'weapon', uid: a.uid }); expect(lo().weapon).toBeUndefined(); e.run(4); expect(a.wound).toBeUndefined(); expect(lo().weapon).toBe(a.uid);
    e.cmd({ c: 'loadout', slot: 'weapon', uid: null }); a.at = 'bld:x'; e.cmd({ c: 'loadout', slot: 'weapon', uid: a.uid }); expect(lo().weapon).toBeUndefined(); a.at = 'box';
    e.cmd({ c: 'loadout', slot: 'weapon', uid: a.uid }); a.wound = 500; e.run(1.2); if (getItem('salve')) { svc.give(p, 'salve', 1); e.cmd({ c: 'beast', op: 'heal', uid: a.uid }); expect(a.wound).toBeUndefined(); expect(lo().weapon).toBe(a.uid); }
  });
  it('阵谱切换：战斗中 8 秒冷却；秘境内不能换入新灵兽', () => {
    const e = boot(1), p = e.p, w = quiet(e), a = give(p, 't_wolf'), b = give(p, 't_calm'); e.cmd({ c: 'loadout', slot: 'weapon', uid: a.uid }); e.cmd({ c: 'preset', i: 1 }); expect(p.save.preset).toBe(1); e.cmd({ c: 'loadout', slot: 'weapon', uid: b.uid }); e.cmd({ c: 'preset', i: 9 }); expect(p.save.preset).toBe(1);
    p.lastCombat = w.time; e.cmd({ c: 'preset', i: 0 }); expect(p.save.preset).toBe(0); p.lastCombat = w.time; e.cmd({ c: 'preset', i: 1 }); expect(p.save.preset).toBe(0); e.run(8.2); p.lastCombat = w.time; e.cmd({ c: 'preset', i: 1 }); expect(p.save.preset).toBe(1); p.lastCombat = -99;
    p.realm = { squad: 'P', bag: [], safe: [], beasts: [], startedAt: 0, kills: 0 }; e.cmd({ c: 'loadout', slot: 'f1', uid: a.uid }); expect(p.save.presets[1].f1).toBeUndefined(); e.cmd({ c: 'loadout', slot: 'f1', uid: b.uid }); expect(p.save.presets[1]).toEqual({ f1: b.uid }); e.cmd({ c: 'preset', i: 0 }); expect(p.save.preset).toBe(0); p.realm = undefined;
  });
});

describe('结契', () => {
  it('成功率：残血/控制/背后/契符/等级差', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, b = svc.spawnBeast(w, 't_calm', 3, x, z + 5); level(e, 3); b.rot = Math.PI; const full = captureOdds(w, p, b, 1); b.hp = b.stats.maxHp * 0.1; const low = captureOdds(w, p, b, 1); expect(low).toBeGreaterThan(full * 2); expect(captureOdds(w, p, b, 1.6)).toBeGreaterThan(low);
    b.rot = 0; expect(captureOdds(w, p, b, 1)).toBeGreaterThan(low); b.rot = Math.PI; svc.applyStatus(w, b, { id: 'sleep', dur: 5 }); expect(captureOdds(w, p, b, 1)).toBeGreaterThan(low); b.lv = 20; expect(captureOdds(w, p, b, 1)).toBeLessThan(low + 0.16); expect(captureChance(0.4, 1, 0, 1, 0)).toBeLessThan(0.2);
  });
  it('投掷 → 命中 → 摇动 → 成功入囊', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, b = svc.spawnBeast(w, 't_easy', 1, x, z + 8); b.hp = 1; e.conn.clear(); const use = itemUses.get('throw')!, it = { id: 'talisman4', talisman: { bonus: 4 } } as any, aim = { x: b.x, y: b.y, z: b.z, rot: 0, pitch: 0, target: b.id };
    let ok = false; for (let k = 0; k < 6 && !ok; k++) { if (!b.dead) { b.hp = 1; expect(use(w, p, it, 0, { ...aim, x: b.x, y: b.y, z: b.z })).toBe(true); expect(use(w, p, it, 0, aim)).toBe(false); } const x0 = b.x; ok = until(e, () => b.dead === true, 3.5); if (!ok) { e.run(1); expect(b.ai.cap).toBeUndefined(); } else expect(Math.abs(b.x - x0)).toBeLessThan(3); }
    expect(ok).toBe(true); expect(p.save.beasts.map(q => q.sp)).toEqual(['t_easy']); const st = fxs(e).filter(f => f.f === 'capture').map(f => (f as any).stage); expect(st[0]).toBe('throw'); expect(st).toContain('shake'); expect(st.at(-1)).toBe('ok'); expect(w.get(b.id)).toBeUndefined();
  });
  it('失败会激怒并反击；落空不伤及无辜；断线安全', () => {
    const e = boot(2), [w, x, z] = field(e), p = e.p, b = svc.spawnBeast(w, 't_hard', 1, x, z + 6); tp(w, e.ps[1], x + 30, z); b.hp = b.stats.maxHp * 0.9; svc.tryCapture(w, p, b, 1, -1); expect(b.ai.cap).toBeTruthy(); expect(b.mood).toBe('capture'); svc.tryCapture(w, e.ps[1], b, 99, 1); e.run(2.6); expect(p.save.beasts.length).toBe(0); expect(b.ai.st).toBe('chase'); expect(b.mood).toBe('angry'); expect(until(e, () => p.hp < p.stats.maxHp, 8)).toBe(true);
    const c = svc.spawnBeast(w, 't_easy', 1, x + 34, z); svc.tryCapture(w, e.ps[1], c, 9, 1); e.game.drop(e.conns[1]); e.run(3); expect(c.ai.cap).toBeUndefined(); expect(c.dead).toBeFalsy();
  });
  it('投喂至 100 结缘，喜好 ×3', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; if (!getItem('berry')) return; svc.give(p, 'berry', 30); const n = svc.count(p, 'berry'), b = svc.spawnBeast(w, 't_calm', 1, x, z + 2), it = interacts.get('beast')!; it(w, p, b, undefined, undefined); expect(b.tame).toBeGreaterThan(20); expect(svc.count(p, 'berry')).toBe(n - 1); it(w, p, b, undefined, undefined); expect(svc.count(p, 'berry')).toBe(n - 1);
    for (let i = 0; i < 12 && !b.dead; i++) { e.run(1.3); it(w, p, b, undefined, undefined); } expect(b.dead).toBe(true); expect(p.save.beasts[0]?.sp).toBe('t_calm'); expect(p.save.beasts[0].bond).toBeGreaterThanOrEqual(20);
  });
});

describe('野生 AI', () => {
  it('攻击型会追击并造成伤害，前摇有预警', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; e.conn.clear(); const b = svc.spawnBeast(w, 't_wolf', 2, x, z + 10); b.rot = Math.PI; p.moveAnim = 'run'; expect(until(e, () => b.ai.st === 'chase', 4)).toBe(true); expect(until(e, () => p.hp < p.stats.maxHp, 10)).toBe(true); const f = fxs(e); expect(f.some(q => q.f === 'tele' && q.src === b.id)).toBe(true); expect(f.some(q => q.f === 'cast' && q.src === b.id && q.name === '扑咬' || q.f === 'cast' && q.name === '喷吐')).toBe(true); expect(Math.hypot(b.x - p.x, b.z - p.z)).toBeLessThan(12);
  });
  it('硬控打断前摇', () => {
    const e = boot(1), [w, x, z] = field(e), b = svc.spawnBeast(w, 't_wolf', 2, x, z + 2); expect(until(e, () => !!b.ai.cast && b.ai.cast.done === undefined, 6)).toBe(true); const hp = e.p.hp; svc.applyStatus(w, b, { id: 'stun', dur: 1.5 }); e.run(1); expect(b.ai.cast).toBeUndefined(); expect(e.p.hp).toBeGreaterThanOrEqual(hp - 0.01);
  });
  it('胆小者逃跑，中立者受击才还手，同伴响应呼救', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, s = svc.spawnBeast(w, 't_shy', 1, x, z + 3); p.moveAnim = 'run'; expect(until(e, () => s.ai.st === 'flee', 3)).toBe(true); e.run(3); expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(8);
    level(e, 8); const a = svc.spawnBeast(w, 't_calm', 1, x + 8, z), b = svc.spawnBeast(w, 't_calm', 1, x + 10, z + 4); e.run(3); expect(a.ai.st).not.toBe('chase'); svc.hurt(w, a, 3, { src: p }); expect(a.ai.st).toBe('chase'); expect(b.ai.st).toBe('chase');
  });
  it('新人保护：Lv4 前同族不来助阵，Lv4 起只来最近一只，Lv8 起三只；低级野兽体魄与攻击渐长', () => {
    for (const [lv, n] of [[1, 0], [4, 1], [8, 3]]) {
      const e = boot(1), [w, x, z] = field(e); level(e, lv); const a = svc.spawnBeast(w, 't_calm', 1, x + 6, z), l = [2, 4, 6, 8].map(d => svc.spawnBeast(w, 't_calm', 1, x + 6 + d, z + 1)); e.run(0.2); svc.hurt(w, a, 1, { src: e.p }); expect(a.ai.st).toBe('chase');
      expect(l.map(b => b.ai.st === 'chase'), `Lv${lv}`).toEqual(l.map((_, i) => i < n));
    }
    const e = boot(1), [w, x, z] = field(e), d = mustSpecies('t_calm'), r = [1, 5, 13].map(lv => { const b = svc.spawnBeast(w, 't_calm', lv, x, z + 9), s = wildStats(lv, d, 1, w.game.save.rules.difficulty); return [b.stats.maxHp / s.hp, b.stats.atk / s.atk]; });
    expect(r[0][1]).toBeLessThan(r[1][1]); expect(r[1][1]).toBeLessThan(r[2][1]); expect(r[0][0]).toBeLessThan(r[2][0]);
  });
  it('超出牵引距离脱战归巢并回血', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, b = svc.spawnBeast(w, 't_calm', 1, x, z + 4); svc.hurt(w, b, b.stats.maxHp * 0.5, { src: p }); e.run(1); expect(b.ai.st).toBe('chase'); tp(w, p, x + 80 > w.terrain.half ? x - 80 : x + 80, z); e.run(7); expect(['return', 'idle', 'wander', 'eat', 'sleep']).toContain(b.ai.st); expect(until(e, () => b.hp >= b.stats.maxHp * 0.99, 14)).toBe(true); expect(b.ai.hate.size).toBe(0);
  });
  it('嘲讽强制转火；目标死亡后不再追打', () => {
    const e = boot(2), [w, x, z] = field(e), [p, q] = e.ps; tp(w, q, x + 6, z); const b = svc.spawnBeast(w, 't_calm', 1, x, z + 4); svc.hurt(w, b, 5, { src: p }); e.run(0.6); svc.taunt(w, b, q, 5); expect(until(e, () => b.ai.tgt === q.id, 2)).toBe(true); p.hp = 0; q.hp = 0; p.downed = q.downed = 20; b.ai.cast = undefined; e.run(5); expect(b.ai.st).not.toBe('chase');
  });
  it('绕过障碍抵达目标；飞行单位保持悬浮', () => {
    const e = boot(1), [w, x, z] = field(e), b = svc.spawnBeast(w, 't_calm', 1, x, z), y = w.terrain.height(x, z); w.cols.add({ t: 'box', id: 9001, x, z: z + 5, hx: 6, hz: 0.4, y0: y - 5, y1: y + 6, walk: false }, { t: 'box', id: 9001, x: x - 6, z: z + 2, hx: 0.4, hz: 3.4, y0: y - 5, y1: y + 6, walk: false }, { t: 'box', id: 9001, x: x + 6, z: z + 2, hx: 0.4, hz: 3.4, y0: y - 5, y1: y + 6, walk: false }); tp(w, e.p, x + 30, z);
    let ok = false; for (let i = 0; i < 600 && !ok; i++) { w.time += 0.05; ok = goTo(w, b, 0.05, x, z + 12, 5, 0.8); } expect(ok).toBe(true); w.cols.remove(9001);
    const f = svc.spawnBeast(w, 't_bird', 1, x + 20, z); f.ai.st = 'idle'; tp(w, e.p, x - 20, z); e.run(4); expect(f.y - Math.max(w.terrain.height(f.x, f.z), w.terrain.water ?? -1e9)).toBeGreaterThan(0.8);
  });
  it('击杀：经验、掉落、图鉴、事件；组队均分', () => {
    const e = boot(2), [w, x, z] = field(e), [p, q] = e.ps; tp(w, q, x + 5, z); const ev: any[] = []; e.game.bus.on('kill', k => ev.push(k)); const b = svc.spawnBeast(w, 't_calm', 3, x, z + 3), x0 = [p.save.xp, q.save.xp], l0 = [p.save.lv, q.save.lv]; svc.hurt(w, b, 1e6, { src: p }); expect(b.dead).toBe(true); expect(ev.length).toBe(1); expect(ev[0].players.length).toBe(2);
    for (let i = 0; i < 2; i++) expect(e.ps[i].save.lv * 1000 + e.ps[i].save.xp).toBeGreaterThan(l0[i] * 1000 + x0[i]); expect(p.save.codex.t_calm?.seen).toBe(true); if (getItem('hide')) { let n = 0; w.each(x, z, 8, d => { if (d.kind === 'drop') n++; }); expect(n + svc.count(p, 'hide') + svc.count(q, 'hide')).toBeGreaterThan(0); }
  });
});

describe('界主', () => {
  it('三阶段 → 臣服 → 界核/宝箱 → 结契 → 重生', () => {
    const e = boot(2), [w, x, z] = field(e), [p, q] = e.ps; w.def = { ...w.def, boss: { sp: 't_boss', lv: 6 } }; w.terrain.pois = [...w.terrain.pois.filter(k => k.kind !== 'boss'), { kind: 'boss', x, y: 0, z: z + 10, r: 24 }]; for (const pl of e.ps) { level(e, 40, e.ps.indexOf(pl)); } tp(w, q, x + 5, z);
    w.state.spawn.boss = undefined; w.state.spawn.bossAt = 0; const b = ensureBoss(w)!; expect(b.mode).toBe('boss'); expect(ensureBoss(w)).toBe(b); e.conn.clear(); const hp1 = b.stats.maxHp; expect(until(e, () => b.ai.st === 'fight', 4)).toBe(true); expect(b.stats.maxHp).toBeGreaterThan(hp1 * 1.3);
    b.hp = b.stats.maxHp * 0.6; e.run(0.2); expect(b.phase).toBe(2); const h = b.hp; svc.hit(w, p, b, { power: 5 }, svc.makeCtx(p, 'fire')); expect(b.hp).toBe(h); expect([...w.units.values()].filter(u => u.kind === 'beast' && u.mode === 'summon').length).toBeGreaterThan(0); e.run(2.5); for (const pl of e.ps) pl.hp = pl.stats.maxHp;
    b.hp = b.stats.maxHp * 0.2; e.run(0.2); expect(b.phase).toBe(3); e.run(3); for (const pl of e.ps) { pl.hp = pl.stats.maxHp; pl.downed = undefined; } const kills: any[] = []; e.game.bus.on('kill', k => kills.push(k)); svc.hurt(w, b, 1e9, { src: p }); expect(b.dead).toBeFalsy(); expect(b.ai.submit).toBeGreaterThan(w.time + 50); expect(b.mood).toBe('sleep'); expect(b.hp).toBe(1); expect(e.game.save.bossKills.t_boss).toBe(1); expect(kills.filter(k => k.victim === b).length).toBe(1); expect(kills.find(k => k.victim === b).players.length).toBe(2);
    if (getItem('core_verdant')) for (const pl of e.ps) expect(svc.count(pl, 'core_verdant')).toBe(1); expect([...w.ents.values()].some(c => c.kind === 'chest' && c.def === 'chest_boss' && (c as ChestEnt).items.length > 0)).toBe(true); e.run(1); svc.hurt(w, b, 1e9, { src: p }); expect(b.dead).toBeFalsy(); expect(svc.hostile(b, p)).toBeFalsy();
    let ok = false; for (let i = 0; i < 12 && !ok; i++) { svc.tryCapture(w, p, b, 1, 0); e.run(3); ok = !!b.dead; } expect(ok).toBe(true); expect(p.save.beasts.some(k => k.sp === 't_boss')).toBe(true); expect(ensureBoss(w)).toBeUndefined(); e.game.save.played += BOSS.respawn + 1; const nb = ensureBoss(w); expect(nb).toBeTruthy(); expect(nb).not.toBe(b);
  });
  it('背包满时界核也记入曾获得且落地不散；太初界核在万象碑建成前再战必得', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, fell = () => { const b = svc.spawnBeast(w, 't_boss', 6, x, z + 10, { mode: 'boss' }); svc.hurt(w, b, 1e9, { src: p, trueDmg: true } as never); expect(b.ai.submit).toBeGreaterThan(0); w.remove(b); }; level(e, 40);
    const old = [...p.save.bag]; for (let i = 0; i < p.save.bag.length; i++) p.save.bag[i] = { id: 'stone', n: getItem('stone')!.stack }; fell(); expect(svc.count(p, 'core_verdant')).toBe(0); expect(e.game.save.offered['core:core_verdant']).toBeGreaterThan(0); expect([...w.ents.values()].some(d => d.kind === 'drop' && d.stack.id === 'core_verdant' && d.expire === undefined)).toBe(true);
    p.save.bag.splice(0, p.save.bag.length, ...old.map(() => null)); w.def = { ...w.def, core: 'core_primal' }; w.rng.chance = () => false; fell(); expect(svc.count(p, 'core_primal')).toBe(1); fell(); expect(svc.count(p, 'core_primal')).toBe(1); svc.take(p, 'core_primal', 1); fell(); expect(svc.count(p, 'core_primal')).toBe(1);
    svc.take(p, 'core_primal', 1); (p.save.marks ??= {})['build:monument'] = 1; fell(); expect(svc.count(p, 'core_primal')).toBe(0);
  });
  it('够不着的高台上也会挨天雷；臣服后分身一并散去', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; level(e, 40); const b = svc.spawnBeast(w, 't_boss', 20, x, z + 6, { mode: 'boss', home: { x, z: z + 6, r: 24 } }); expect(until(e, () => b.ai.st === 'fight', 4)).toBe(true);
    const y = w.ground(x, z) + 14; let hurt = 0; e.game.bus.on('damage' as never, ((d: any) => { if (d.tgt === p) hurt += d.n; }) as never); w.add({ kind: 'platform', x, y, z, rot: 0, radius: 2, height: 0.4, r: 2, dead: false } as never); for (let i = 0; i < 300; i++) { p.x = x; p.z = z; p.y = y; p.downed = undefined; p.hp = p.stats.maxHp; e.game.tick(); } expect(hurt).toBeGreaterThan(0);
    svc.castOps(w, b, [{ op: 'summon', kind: 'spirit', count: 2, dur: 30, interval: 1, reach: 3, ops: [], clone: true }], svc.makeCtx(b, 'fire')); const mine = () => [...w.units.values()].filter(u => u.kind === 'summon' && u.owner === b.id && !u.dead).length; expect(mine()).toBeGreaterThan(0); svc.hurt(w, b, 1e9, { src: p }); expect(b.ai.submit).toBeGreaterThan(0); expect(mine()).toBe(0);
  });
  it('脱战重置回满并回到一阶段；臣服超时离去', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; level(e, 50); const b = svc.spawnBeast(w, 't_boss', 5, x, z + 10, { mode: 'boss', home: { x, z: z + 10, r: 24 } }); until(e, () => b.ai.st === 'fight', 4); b.hp = b.stats.maxHp * 0.5; e.run(0.2); expect(b.phase).toBe(2); tp(w, p, x > 0 ? x - 110 : x + 110, z); expect(until(e, () => b.phase === 1 && b.ai.st === 'idle', 30)).toBe(true); expect(b.hp).toBe(b.stats.maxHp); expect([...w.units.values()].filter(u => u.kind === 'beast' && u.mode === 'summon').length).toBe(0);
    tp(w, p, x, z); until(e, () => b.ai.st === 'fight', 8); svc.hurt(w, b, 1e9, { src: p }); expect(b.ai.submit).toBeGreaterThan(0); e.run(1); w.state.spawn.next = 1e9; expect(until(e, () => !!b.dead, BOSS.submit + 5)).toBe(true);
  });
});

describe('回归', () => {
  it('界主后撤与追击不会把自己带出场地而重置', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; level(e, 50); const b = svc.spawnBeast(w, 't_boss', 20, x, z + 6, { mode: 'boss', home: { x, z: z + 6, r: 24 } }); let far = 0, back = 0;
    for (let i = 0; i < 1200; i++) { const st = b.ai.st; tp(w, p, b.x + 3, b.z); p.hp = p.stats.maxHp; p.downed = undefined; b.hp = b.stats.maxHp * 0.9; e.game.tick(); far = Math.max(far, Math.hypot(b.x - b.home.x, b.z - b.home.z)); if (st === 'fight' && b.ai.st === 'return') back++; } expect(back).toBe(0); expect(far).toBeLessThan(40);
  });
  it('需要距离的招式在贴身缠斗中也会使出', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; level(e, 30); injectDefs('species', [mk('t_charge', { attacks: [mk('x').attacks[0], { id: 'rush', name: '远冲', ops: [{ op: 'dash', dist: 8, time: 0.4, payload: { power: 1 } }], min: 6, range: 14, cd: 8, windup: 0.4 }] })]); const b = svc.spawnBeast(w, 't_charge', 5, x, z + 3); svc.hurt(w, b, 1, { src: p }); e.conn.clear();
    expect(until(e, () => { p.hp = p.stats.maxHp; b.hp = b.stats.maxHp; return fxs(e).some(f => f.f === 'cast' && f.src === b.id && f.name === '远冲'); }, 30)).toBe(true);
  });
  it('胆小灵兽久逃力竭，追得上', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, b = svc.spawnBeast(w, 't_shy', 1, x, z + 3); svc.hurt(w, b, 1, { src: p }); const v = (sec: number) => { let s = 0; for (let i = 0; i < sec * 20; i++) { const a = b.x, c = b.z; tp(w, p, b.x + 4, b.z + 1); if (b.ai.st !== 'flee') { b.ai.from = p.id; b.ai.st = 'flee'; } b.ai.until = w.time + 5; e.game.tick(); s += Math.hypot(b.x - a, b.z - c); } return s / sec; }; v(0.5); const fast = v(3); v(5); expect(b.ai.tired).toBeGreaterThan(7); expect(v(2)).toBeLessThan(fast * 0.8);
  });
  it('强度曲线：野外随等级增强、玩家个体不受影响，随行同步成长', () => {
    const e = boot(1), [w, x, z] = field(e), lo = svc.spawnBeast(w, 't_calm', 1, x, z), hi = svc.spawnBeast(w, 't_calm', 30, x, z), own = svc.spawnBeast(w, 't_calm', 30, x, z, { mode: 'ranch', faction: 'player' }); expect(threat(1)).toEqual({ hp: 1, atk: 1 }); expect(hi.stats.maxHp / own.stats.maxHp).toBeGreaterThan(5); expect(lo.stats.maxHp).toBeLessThan(200); expect(threat(60).hp).toBeLessThan(6.5);
  });
});

describe('随行', () => {
  const setup = (sp = 't_wolf', lv = 8) => { const e = boot(1), [w, x, z] = field(e), i = give(e.p, sp, lv); level(e, lv); e.cmd({ c: 'loadout', slot: 'f1', uid: i.uid }); return { e, w, x, z, i, p: e.p, c: () => companionsOf(e.p)[0] as BeastEnt }; };
  it('召出、跟随、攻击主人目标、光环、经验', () => {
    const { e, w, x, z, p, c, i } = setup(); expect(c()).toBeTruthy(); expect(c().faction).toBe('player'); e.run(2.5); expect(p.buffs.some(b => b.id.startsWith('aura:'))).toBe(true); tp(w, p, x + 14, z); e.run(4); expect(Math.hypot(c().x - p.x, c().z - p.z)).toBeLessThan(6);
    const t = svc.spawnBeast(w, 't_calm', 3, p.x, p.z + 8); svc.hurt(w, t, 1, { src: p }); const h = t.hp, lx = i.lv * 1e6 + i.xp; expect(until(e, () => t.hp < h - 3, 12)).toBe(true);
    // 主人带着契符时，跟随模式会对可结契的残血野兽留手；改为进攻指令才会下杀手
    svc.give(p, 'talisman1', 1); for (let k = 0; k < 40 && t.hp > t.stats.maxHp * 0.18; k++) { p.hp = p.stats.maxHp; e.run(1); } expect(t.hp).toBeLessThan(t.stats.maxHp * 0.18); e.run(8); expect(t.dead).toBeFalsy(); e.cmd({ c: 'command', mode: 'attack', target: t.id }); expect(until(e, () => !!t.dead, 40)).toBe(true); expect(i.lv * 1e6 + i.xp).toBeGreaterThan(lx);
  });
  it('倒下 30 秒后归队；离开世界时收回；远离时传送', () => {
    const { e, w, x, z, p, c, i } = setup(); const id = c().id; tp(w, p, x + (x > 0 ? -60 : 60), z); e.run(0.3); expect(c().id).toBe(id); expect(Math.hypot(c().x - p.x, c().z - p.z)).toBeLessThan(5); svc.hurt(w, c(), 1e9); expect(c()).toBeUndefined(); expect(party(p).down.has(i.uid)).toBe(true); e.run(COMP.revive - 3); expect(c()).toBeUndefined(); e.run(5); expect(c()).toBeTruthy();
    const w2 = e.game.world('ember'), old = c().id; e.game.enter(p, w2, 0, 0); expect(w.get(old)).toBeUndefined(); expect(w2.get(c().id)).toBe(c()); e.game.drop(e.conn); expect([...w2.units.values()].some(u => u.kind === 'beast' && u.mode === 'follow')).toBe(false);
  });
  it('受安抚的胆小灵兽不再惊逃，挨了打仍会跑', () => {
    const e = boot(1), [w, x, z] = field(e), run = (lure: boolean) => { const b = svc.spawnBeast(w, 't_shy', 5, x, z + 3)!; if (lure) b.buffs.push({ id: 'lure', name: '迷醉', left: 99, stats: {} }); e.run(3); const d = Math.hypot(b.x - e.p.x, b.z - e.p.z); return { b, d }; };
    const wild = run(false); expect(wild.d).toBeGreaterThan(6); w.remove(wild.b); const calm = run(true); expect(calm.d).toBeLessThan(6); expect(calm.b.mood).not.toBe('flee'); svc.hurt(w, calm.b, 1, { src: e.p }); expect(calm.b.mood).toBe('flee');
  });
  it('随行灵兽自身的采集加成让它干得更快', () => {
    const done = (k: number) => { const a = setup('t_pick'); a.c().buffs.push({ id: 'hv', name: '', left: 999, stats: { harvest: k } }); svc.refreshStats(a.c()); const tree = svc.spawnNode(a.w, 'tree_green', a.x + 3, a.z + 3)!; tree.hp = 1e5; a.e.cmd({ c: 'command', mode: 'gather' }); a.e.run(14); return 1e5 - tree.hp; };
    const base = done(0); expect(base).toBeGreaterThan(0); expect(done(1)).toBeGreaterThan(base * 1.4);
  });
  it('采集模式砍树拾取；停留模式原地待命；护卫嘲讽；辅助治疗', () => {
    const a = setup('t_pick'); const tree = svc.spawnNode(a.w, 'tree_green', a.x + 5, a.z + 5); if (tree) { a.e.cmd({ c: 'command', mode: 'gather' }); const h = tree.hp; expect(until(a.e, () => tree.hp < h, 15)).toBe(true); }
    a.e.cmd({ c: 'command', mode: 'stay' }); a.e.run(0.5); const sx = a.c().home.x; tp(a.w, a.p, a.x + 12, a.z); a.e.run(3); expect(Math.hypot(a.c().x - sx, a.c().z - a.c().home.z)).toBeLessThan(3.5); a.e.cmd({ c: 'command', mode: 'zzz' as never }); expect(a.p.cmdMode).toBe('stay');
    const g = setup('t_guard'), f = svc.spawnBeast(g.w, 't_calm', 3, g.x, g.z + 4); svc.hurt(g.w, f, 2, { src: g.p }); expect(until(g.e, () => f.ai.taunt?.id === g.c()?.id && !!g.c(), 6)).toBe(true); expect(g.p.shield).toBeGreaterThan(0);
    const m = setup('t_medic'); m.p.hp = m.p.stats.maxHp * 0.4; const h0 = m.p.hp; m.e.run(3); expect(m.p.hp).toBeGreaterThan(h0 + 2);
  });
});

describe('战斗经验', () => {
  it('同阵灵兽一起升级时灵阵只重编一次，面板即为最新', () => {
    const e = boot(1), p = e.p; quiet(e); level(e, 30); const l = (['weapon', 'wing', 'relic', 'armor'] as const).map(s => { const i = give(p, 't_wolf', 5); e.cmd({ c: 'loadout', slot: s, uid: i.uid }); return i; }); expect(Object.keys(p.save.presets[0]).length).toBe(4);
    const raw = svc.recompile; let n = 0; svc.recompile = q => { n++; raw(q); }; try { shareXp(p, 5000); } finally { svc.recompile = raw; } expect(l.every(i => i.lv > 5)).toBe(true); expect(n).toBe(1); const now = JSON.stringify(p.base); svc.recompile(p); expect(JSON.stringify(p.base)).toBe(now);
  });
});

describe('随行与掉落', () => {
  it('主人亲手丢下的不会被捡回来，野外掉落照捡', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p, i = give(p, 't_pick', 8), n = () => svc.count(p, 'crystal'); level(e, 8); e.cmd({ c: 'loadout', slot: 'f1', uid: i.uid }); e.cmd({ c: 'command', mode: 'gather' }); svc.give(p, 'crystal', 5); e.run(0.5);
    e.cmd({ c: 'inv', op: 'drop', a: p.save.bag.findIndex(s => s?.id === 'crystal') }); expect(n()).toBe(0); e.run(3); tp(w, p, x + 6, z); e.run(4); expect(n()).toBe(0);
    svc.spawnDrop(w, p.x + 6, p.y, p.z, { id: 'crystal', n: 2 }); expect(until(e, () => n() === 2, 12)).toBe(true);
    // 丢在同类野外掉落旁边：各成一堆，野外那堆仍可照常拾取
    e.cmd({ c: 'command', mode: 'follow' }); e.run(1); svc.spawnDrop(w, p.x + Math.sin(p.rot) * 1.4, p.y, p.z + Math.cos(p.rot) * 1.4, { id: 'crystal', n: 9 }); e.cmd({ c: 'inv', op: 'drop', a: p.save.bag.findIndex(s => s?.id === 'crystal') }); const near = [...w.ents.values()].filter(d => d.kind === 'drop' && d.stack.id === 'crystal' && Math.hypot(d.x - p.x, d.z - p.z) < 5); expect(near.length).toBe(2); e.run(2); expect(n()).toBe(9);
  });
});

describe('掠夺者', () => {
  it('小队用幻技攻击玩家，死亡吐出搜刮所得', () => {
    if (!SPECIES.length) return; const e = boot(1), [w, x, z] = field(e), p = e.p; level(e, 30); e.conn.clear(); const sq = spawnSquad(w, 20, x, z + 14, 3), names = new Set(sq.map(r => r.name)); expect(names.size).toBe(3); expect(sq.filter(r => r.ai.lead).length).toBe(1); for (const r of sq) { expect(getSpecies(r.gear.weapon)).toBeTruthy(); expect(Object.keys(r.compiled.skills).length).toBeGreaterThanOrEqual(3); r.rot = Math.PI; }
    const keep = () => { if (p.hp < p.stats.maxHp * 0.3) p.hp = p.stats.maxHp; return fxs(e).filter(f => f.f === 'cast' && f.key !== 'attack' && sq.some(r => r.id === f.src)).length >= 3; }; let low = p.hp; expect(until(e, () => { low = Math.min(low, p.hp); return keep() && low < p.stats.maxHp; }, 40)).toBe(true);
    const r = sq.find(q => q.hp > 0)! as RaiderEnt; r.loot.push({ id: 'wood', n: 7 }); let kills = 0; e.game.bus.on('kill', k => { if (k.victim === r) kills++; }); svc.clearStatus(w, r, 'invuln'); svc.hurt(w, r, 1e9, { src: p, trueDmg: true }); if (!r.dead) { svc.clearStatus(w, r, 'invuln'); svc.hurt(w, r, 1e9, { src: p, trueDmg: true }); } expect(r.dead).toBe(true); expect(kills).toBe(1); let got = svc.count(p, 'wood'); w.each(r.x, r.z, 5, d => { if (d.kind === 'drop' && d.stack.id === 'wood') got += d.stack.n; }); expect(got).toBe(7);
  });
  it('游方幻灵师：先礼后兵，对手残血即收手', () => {
    if (!SPECIES.length) return; const e = boot(1), [w] = field(e), p = e.p; level(e, 15); const m = spawnMaster(w, p)!; expect(m).toBeTruthy(); e.run(2); expect(m.ai.hate.size).toBe(0); expect(p.hp).toBe(p.stats.maxHp); interacts.get('raider')!(w, p, m, undefined, undefined); expect(m.ai.hate.size).toBe(1); tp(w, p, m.x + 4, m.z); e.run(1.5); p.hp = p.stats.maxHp * 0.2; expect(until(e, () => m.ai.st === 'bye', 3)).toBe(true); e.run(4); expect(m.dead).toBe(true);
  });
});

describe('真实数据', () => {
  it('各界界主：降临、三阶段、臣服掉核、可结契', () => {
    for (const def of WORLDS) {
      const boss = def.boss!, core = def.core!; expect(boss && core, def.id).toBeTruthy();
      const e = boot(1), p = e.p, w = e.game.world(def.id); level(e, Math.min(60, boss.lv + 5)); e.game.enter(p, w, 0, 0); const poi = w.terrain.pois.find(k => k.kind === 'boss')!; expect(poi, def.id).toBeTruthy(); tp(w, p, poi.x + 8, poi.z); w.state.spawn.next = 1e9; const b = ensureBoss(w)!; expect(b.sp).toBe(boss.sp);
      const go = (sec: number, f: () => boolean) => until(e, () => { p.hp = p.stats.maxHp; p.downed = undefined; w.state.spawn.next = 1e9; return f(); }, sec); expect(go(6, () => b.ai.st === 'fight'), def.id).toBe(true); b.hp = b.stats.maxHp * 0.6; expect(go(1, () => b.phase === 2), def.id).toBe(true); go(3, () => false); b.hp = b.stats.maxHp * 0.3; expect(go(6, () => b.phase === 3), def.id).toBe(true); go(3, () => false);
      svc.hurt(w, b, 1e9, { src: p, trueDmg: true }); expect(b.ai.submit, def.id).toBeGreaterThan(w.time); expect(svc.count(p, core), def.id).toBe(1); expect(go(80, () => { if (!b.dead && !b.ai.cap) svc.tryCapture(w, p, b, 4, 0.5); return !!b.dead; }), def.id).toBe(true); expect(p.save.beasts.some(k => k.sp === boss.sp), def.id).toBe(true);
    }
  }, 60000);
  it('全部灵兽的每个招式都能执行，面板与坐标保持有限', () => {
    const e = boot(1), [w, x, z] = field(e), p = e.p; level(e, 30);
    for (const d of SPECIES) { if (d.id.startsWith('t_')) continue; expect(d.attacks.length, d.id).toBeGreaterThan(0); const b = svc.spawnBeast(w, d.id, 20, x, z + 6); for (const a of d.attacks) { begin(w, b, a, p); e.run(a.windup + 0.4); p.hp = p.stats.maxHp; p.downed = undefined; expect(Number.isFinite(b.x + b.y + b.z + b.hp + p.x + p.y + p.z + p.hp), d.id + a.id).toBe(true); b.hp = b.stats.maxHp; } for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u); tp(w, p, x, z); }
  }, 60000);
});

describe('刷新与性能', () => {
  it('数量稳定，远离清理，出生点附近无攻击性野兽', () => {
    if (!SPECIES.length) return; const e = boot(1), w = e.w(), p = e.p, sp = w.terrain.pois.find(k => k.kind === 'spawn')!; const cnt = () => [...w.units.values()].filter(u => u.kind === 'beast' && u.mode === 'wild').length; e.run(20); const a = cnt(); expect(a).toBeGreaterThanOrEqual(8); expect(a).toBeLessThanOrEqual(24); e.run(60); const b = cnt(); expect(b).toBeGreaterThanOrEqual(8); expect(b).toBeLessThanOrEqual(60);
    for (const u of w.units.values()) if (u.kind === 'beast' && u.mode === 'wild' && Math.hypot(u.home.x - sp.x, u.home.z - sp.z) < sp.r + 15) expect(['timid', 'neutral']).toContain(getSpecies(u.sp)!.temper);
    const old = new Set([...w.units.values()].filter(u => u.kind === 'beast' && u.mode === 'wild').map(u => u.id)); const far = w.terrain.half - 60; tp(w, p, sp.x > 0 ? -far : far, sp.z > 0 ? -far : far); p.save.hunger = 90; e.run(5); expect([...w.units.values()].filter(u => old.has(u.id) && Math.hypot(u.x - p.x, u.z - p.z) > 180).length).toBe(0);
  });
  it('10 玩家 + 120 灵兽 tick 耗时', () => {
    const e = boot(10), [w, x, z] = field(e); e.ps.forEach((p, i) => { level(e, 30, i); tp(w, p, x + (i % 5) * 4, z + Math.floor(i / 5) * 6); }); for (let i = 0; i < 120; i++) svc.spawnBeast(w, i % 3 ? 't_wolf' : 't_calm', 5, x + w.rng.range(-35, 35), z + w.rng.range(-35, 35));
    e.run(2); const t = process.cpuUsage(); let n = 0;   // 用 CPU 时间而非墙钟，避免机器繁忙时误报 for (let i = 0; i < 100; i++) { for (const p of e.ps) p.hp = p.stats.maxHp; e.game.tick(); n++; } const c = process.cpuUsage(t), ms = (c.user + c.system) / 1000 / n; console.log(`tick ${ms.toFixed(2)}ms units=${w.units.size}`); expect(ms).toBeLessThan(25);
  });
});
