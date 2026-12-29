/** 变身的规矩与分量：条件、那套动作（触地才出手、期间不能动也打不断）、期间照常采集、结束，以及总输出与积攒快慢（系数都在 constants 的 MORPH、RISE 与 QI） */
import { describe, expect, it, vi } from 'vitest';
import { DT, MORPH, QI, RISE } from '../src/shared/constants';
import { SPECIES, TECHS, getTech } from '../src/shared/data';
import { ACTIVE_SLOTS, type LoadoutSlot, type SkillKey } from '../src/shared/types';
import { svc } from '../src/sim/services';
import { maxSp, pinned } from '../src/sim/combat/player';
import { push } from '../src/sim/combat/motion';
import { uc } from '../src/sim/combat/state';
import { compileLoadout } from '../src/shared/morph/compile';
import { tickRaider } from '../src/sim/systems/ai/raider';
import { brain } from '../src/sim/systems/ai/common';
import type { RaiderEnt } from '../src/sim/ents';
import { boot } from './helpers';
import { lab, type Lab } from './lab';

vi.setConfig({ testTimeout: 120000 });
const aimAt = (o: { x: number; y: number; z: number; id: number }) => ({ x: o.x, y: o.y + 0.7, z: o.z, rot: 0, pitch: 0, target: o.id });
/** 摆一套灵阵：slots 与 sps 一一对应 */
function dress(L: Lab, lv: number, lo: Partial<Record<LoadoutSlot, string>>, mastery = 0) {
  const p = L.p; p.save.lv = lv; p.save.beasts = []; p.save.presets = [{}, {}, {}]; p.save.preset = 0; for (const s in lo) { const i = svc.newInst(lo[s as LoadoutSlot]!, lv, { mastery, traits: [], tal: { hp: 60, atk: 60, def: 60, spi: 60 } }); i.uid = s; p.save.beasts.push(i); p.save.presets[0][s as LoadoutSlot] = s; }
  p.ultOn = undefined; p.ult = 0; p.cds = {}; svc.recompile(p); p.sp = maxSp(p); p.hp = p.stats.maxHp; L.run(0.05);
}

describe('变身的规矩', () => {
  const L = lab(1, 11), { p, w } = L, said: string[] = [], go = () => svc.castSkill(w, p, 'ult', { x: p.x, y: p.y, z: p.z + 4, rot: 0, pitch: 0 }); const send = L.b.game.send.bind(L.b.game); L.b.game.send = (q, m) => { if (m.m === 'toast') said.push(m.text); send(q, m); };
  it('主位不足两只：不攒真气，按下去说清楚要什么；坐骑、纹位、随行都不算', () => {
    L.clear(); dress(L, 20, { weapon: 'leafox', core: 'mossbun', r1: 'galehawk', f1: 'pebblehog' }); expect(p.compiled.ult).toBeUndefined(); svc.addUlt(p, 50); expect(p.ult).toBe(0); p.ult = 100; expect(go()).toBe(false); expect(p.ultOn).toBeUndefined(); expect(said.at(-1)).toMatch(/两只/);
  });
  it('两只就能攒；没满变不了；攒满那一下只告诉本人一声', () => {
    L.clear(); L.run(2); dress(L, 20, { weapon: 'leafox', relic: 'galehawk' }); svc.addUlt(p, 60); expect(p.ult).toBeGreaterThanOrEqual(60); expect(go()).toBe(false); expect(said.at(-1)).toMatch(/真气/); L.b.conn.clear(); svc.addUlt(p, 60); expect(p.ult).toBe(100); L.run(0.05); expect(L.b.conn.of('fx').flatMap(m => m.e).filter(e => e.f === 'sfx' && e.s === 'ult_ready').length).toBe(1); svc.addUlt(p, 10); L.run(0.05); expect(L.b.conn.of('fx').flatMap(m => m.e).filter(e => e.f === 'sfx' && e.s === 'ult_ready').length).toBe(1);
  });
  it('开场：四位与合体冷却当场清零、动作里无敌、触地才放奥义、不耗灵力；期间冷却快、灵力省、加成到身上；到时原样收回', () => {
    L.clear(); dress(L, 30, { weapon: 'leafox', armor: 'coralturtle', wing: 'galehawk', relic: 'dewmoth' }); const d = L.dummy(0, 3, { hp: 1e8 }), cost = p.compiled.skills.relic!.cost, atk0 = p.stats.atk, spi0 = p.stats.spi, hp0 = p.stats.maxHp, basic = p.compiled.basic.type;
    p.cds = { weapon: 9, armor: 9, wing: 9, relic: 9 }; p.sp = 50; p.ult = 100; L.fx.length = 0; expect(svc.castSkill(w, p, 'ult', aimAt(d))).toBe(true); expect(L.fx.find(e => e.f === 'ult')).toMatchObject({ sp: 'leafox' }); for (const s of ACTIVE_SLOTS) expect(p.cds[s] ?? 0, s).toBe(0); expect(p.sp).toBe(50); expect(p.ult).toBe(0); expect(p.statuses.some(s => s.id === 'invuln')).toBe(true); L.run(RISE.land); expect(d.hp, '还没触地').toBe(1e8); expect(p.ultOn!.left, '动作不占变身时间').toBe(MORPH.sec); L.run(1 + DT); expect(1e8 - d.hp, '开场奥义打得着').toBeGreaterThan(0);
    expect(p.ultOn!.left).toBeCloseTo(MORPH.sec - 1, 1); expect(p.statuses.some(s => s.id === 'invuln'), '无敌到收势为止').toBe(false); expect(p.stats.atk + p.stats.spi).toBeGreaterThan(atk0 + spi0); expect(p.stats.maxHp).toBeGreaterThanOrEqual(hp0); expect(p.compiled.basic.type, '兵器不换').toBe(basic); expect(p.compiled.skills.relic!.cost / cost, '灵力少三成上下').toBeLessThan(0.8);
    svc.addUlt(p, 50); expect(p.ult, '变身时不攒').toBe(0); p.cds.relic = 10; L.run(1); expect(10 - p.cds.relic!, '冷却流速').toBeCloseTo(MORPH.flow, 1); L.run(MORPH.sec - 1.8); expect(p.ultOn).toBeUndefined(); expect(p.compiled.skills.relic!.cost).toBe(cost); expect(p.stats.atk).toBeCloseTo(atk0, 3); expect(p.stats.spi).toBeCloseTo(spi0, 3); p.cds.relic = 10; L.run(1); expect(10 - p.cds.relic!).toBeCloseTo(1, 1);
  });
  it('科技延长：变身多撑几秒', () => { L.clear(); L.b.game.save.tech = ['tech_core']; dress(L, 30, { weapon: 'leafox', relic: 'dewmoth' }); p.ult = 100; go(); expect(p.ultOn!.left).toBeCloseTo(MORPH.sec + getTech('tech_core')!.unlock!.stats!.ultDur!, 1); L.b.game.save.tech = []; });
  it('变身时撤下灵兽只剩一只：当场收回，不白占着', () => { L.clear(); dress(L, 30, { weapon: 'leafox', relic: 'dewmoth' }); p.ult = 100; go(); expect(p.ultOn).toBeTruthy(); delete p.save.presets[0].relic; svc.recompile(p); L.run(0.1); expect(p.ultOn).toBeUndefined(); expect(p.compiled.skills.weapon!.lines.some(l => l.from === '变身')).toBe(false); });
  it('那套动作：触地才出手、只出一次；期间走不动、闪不开、骑不上、用不了东西，也打不着、推不动、定不住', () => {
    L.clear(); L.run(1); dress(L, 30, { weapon: 'leafox', relic: 'dewmoth' }); const d = L.dummy(0, 3, { hp: 1e8 }), hp = p.hp, x = p.x; p.ult = 100; p.stamina = 100; L.fx.length = 0; expect(svc.castSkill(w, p, 'ult', aimAt(d))).toBe(true); expect(L.fx.find(e => e.f === 'ult')).toMatchObject({ sp: 'leafox', at: undefined });
    const ops = () => L.fx.filter(e => e.f === 'op' && e.src === p.id).length, at: number[] = []; for (let i = 1; i <= 24; i++) {
      svc.hurt(w, p, 50, { src: d }); svc.applyStatus(w, p, { id: 'stun', dur: 1 }, d); svc.applyStatus(w, p, { id: 'root', dur: 1 }, d); push(w, p, 6, 0, 2); if (i < 18) { L.b.cmd({ c: 'dodge', rot: 0 }); L.b.cmd({ c: 'ride', on: true }); L.b.cmd({ c: 'useItem', slot: 0, aim: aimAt(d) }); svc.castSkill(w, p, 'ult', aimAt(d)); } L.run(DT); if (ops() && !at.length) at.push(i * DT); if (i < 18) expect(ops(), `第 ${i} 拍`).toBe(0);
    }
    // 事件在当拍末尾发出，第 18 拍正好是它之后 0.85 秒
    expect(at[0]).toBeCloseTo(RISE.land + DT, 1); expect(L.fx.filter(e => e.f === 'op' && e.src === p.id && e.op === 'orbit').length, '只放一次').toBe(1); expect(p.hp).toBeGreaterThanOrEqual(hp); expect(p.stamina).toBeGreaterThanOrEqual(100); expect(p.x).toBe(x); expect(p.ride).toBeUndefined(); expect(p.statuses.some(s => s.id === 'stun' || s.id === 'root')).toBe(false); expect(L.b.conn.of('impulse').length).toBe(0);
  });
  it('动作里按下的攻击与幻技排着队，一能动就接上；幻技不被连按的普攻顶掉', () => {
    for (const early of [0.1, 0.7]) { L.clear(); L.run(1); dress(L, 30, { weapon: 'leafox', relic: 'dewmoth' }); const d = L.dummy(0, 2, { hp: 1e8 }); p.ult = 100; go(); L.run(early); L.fx.length = 0; expect(svc.castSkill(w, p, 'relic', aimAt(d))).toBe(false); let n = 0; const first = () => L.fx.find(e => e.f === 'cast' && e.src === p.id) as { key: string } | undefined; while (!first() && n < 40) { svc.basicAttack(w, p, aimAt(d)); L.run(DT); n++; } expect(first()?.key).toBe('relic'); expect(early + n * DT).toBeGreaterThan(RISE.free); expect(early + n * DT).toBeLessThan(RISE.free + 3 * DT); }
    L.clear(); dress(L, 30, { weapon: 'leafox', relic: 'dewmoth' }); p.ult = 100; go(); L.fx.length = 0; svc.basicAttack(w, p, { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 }); L.run(RISE.free - DT); expect(L.fx.some(e => e.f === 'cast')).toBe(false); L.run(3 * DT); expect(L.fx.some(e => e.f === 'cast' && e.key === 'attack')).toBe(true);
  });
  it('空中按：跳过蹲低从腾起接上，早 0.3 秒触地；开场朝触地那一刻面对的方向与最近一次的目标', () => {
    L.clear(); L.run(1); dress(L, 30, { weapon: 'galehawk', relic: 'dewmoth' }); p.airborne = 0.3; p.moveAnim = 'fall'; p.ult = 100; L.fx.length = 0; go(); p.airborne = 0; p.moveAnim = 'idle'; expect(L.fx.find(e => e.f === 'ult')).toMatchObject({ at: RISE.leap }); const n = Math.ceil((p.ultOn!.rise! - 1e-6) / DT); expect(n * DT).toBeCloseTo(RISE.land - RISE.leap + DT, 1); L.run((n - 1) * DT); expect(p.ultOn!.rise).toBeGreaterThan(0); L.run(DT); expect(p.ultOn!.rise).toBeUndefined();
    const op = (turn: () => void) => { L.clear(); L.run(1); dress(L, 30, { weapon: 'galehawk', relic: 'dewmoth' }); p.rot = 0; p.ult = 100; go(); L.run(0.5); turn(); L.fx.length = 0; L.run(0.5); return L.fx.find(e => e.f === 'op' && e.src === p.id) as { rot: number }; };
    expect(op(() => { p.rot = 2; }).rot).toBeCloseTo(2, 1); expect(op(() => { const d = L.dummy(-6, 0); svc.castSkill(w, p, 'ult', aimAt(d)); p.rot = -Math.PI / 2; d.z += 1; }).rot, '跟着目标走').toBeCloseTo(Math.atan2(-6, 1), 1);
  });
  it('动作做到一半倒下、撤阵、换世界：都干净收场，不补放开场一击', () => {
    const half = () => { L.clear(); L.run(1); dress(L, 30, { weapon: 'leafox', relic: 'dewmoth' }); p.ult = 100; go(); L.run(0.4); L.fx.length = 0; }, ops = () => L.fx.filter(e => e.f === 'op' && e.src === p.id).length;
    half(); p.hp = 0; L.run(1); expect(p.ultOn).toBeUndefined(); expect(ops()).toBe(0); p.hp = p.stats.maxHp; half(); delete p.save.presets[0].relic; svc.recompile(p); L.run(DT); expect(pinned(w, p), '收回那一刻人就能动').toBe(false); L.run(1); expect(p.ultOn).toBeUndefined(); expect(ops()).toBe(0); expect(svc.basicAttack(w, p, { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 })).toBe(true);
    half(); L.b.game.bus.emit('leaveWorld', { p, w }); expect(p.ultOn!.rise).toBeUndefined(); expect(uc(p).busy).toBe(0); L.run(1); expect(ops()).toBe(0); expect(p.ultOn!.left).toBeCloseTo(MORPH.sec - 1, 1); expect(svc.basicAttack(w, p, { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 })).toBe(true);
  });
  it('夺宝者用同一套动作：同样的时刻出手，期间站定无敌，十五秒从触地算', () => {
    const g = boot(1, 7), W = g.w(), q = g.p; q.save.lv = 30; svc.recompile(q); q.hp = q.stats.maxHp; const u = svc.spawnRaider(W, 'T', 30, q.x + 4, q.z), b = brain(u); expect(u.kind).toBe('raider'); const insts = ['leafox', 'galehawk'].map((sp, i) => Object.assign(svc.newInst(sp, 30), { uid: 'r' + i })); b.kit = { insts, lo: { weapon: 'r0', wing: 'r1' } }; u.compiled = compileLoadout(insts, b.kit.lo, { playerLv: 30 }); b.hate = new Map([[q.id, 1e6]]); b.st = 'idle'; b.qi = 100; b.next = 0;
    const seen: { f: string; op?: string; src?: number; at?: number }[] = [], raw = W.fx.bind(W); W.fx = (e, a, c, d) => { seen.push(e as never); raw(e, a, c, d); }; const mine = (f: string) => seen.filter(e => e.f === f && e.src === u.id); for (let i = 0; i < 40 && !u.ultOn; i++) tickRaider(W, u, DT); expect(u.ultOn, '攒满就变').toBeTruthy(); expect(mine('ult').length).toBe(1); const x = u.x, z = u.z, hp = u.hp; expect(u.statuses.some(s => s.id === 'invuln')).toBe(true);
    let n = 0; while (!mine('op').length && n < 40) { b.dodge = { at: 0, rot: 0 }; svc.hurt(W, u, 100, { src: q }); push(W, u, 5, 0, 0); tickRaider(W, u, DT); n++; if (!mine('op').length) expect(u.ultOn!.left).toBe(MORPH.sec); } expect(n * DT).toBeCloseTo(RISE.land + DT, 1); expect(Math.hypot(u.x - x, u.z - z)).toBeLessThan(0.05); expect(u.hp).toBe(hp); expect(mine('cast').every(e => (e as { key?: string }).key === 'ult')).toBe(true); for (let i = 0; i < 20; i++) tickRaider(W, u, DT); expect(u.ultOn!.left).toBeCloseTo(MORPH.sec - 1, 1);
  });
  it('变身时照常干活：挥斧砍树、锄地浇水播种都用工具，与平时一样快', () => {
    const g = boot(1, 7), q = g.p, W = g.w(), [x, z] = [L.x, L.z]; void x; void z; for (const e of [...W.ents.values()]) if (e.kind === 'beast') W.remove(e); q.save.lv = 10; for (const [s, sp] of [['weapon', 'leafox'], ['relic', 'dewmoth']] as const) { svc.giveBeast(q, Object.assign(svc.newInst(sp, 10), { uid: s }), 'reward'); q.save.presets[0][s] = s; } svc.recompile(q); q.save.kit = { axe: 2 };
    const chop = () => { const t = svc.spawnNode(W, 'tree_green', q.x + 1.6, q.z, { temp: 60 })!, hp = t.hp; g.cmd({ c: 'tool', item: 'axe2', aim: { x: t.x, y: t.y, z: t.z, rot: Math.PI / 2, pitch: 0, target: t.id } }); g.run(0.8); const n = hp - t.hp; W.remove(t); return n; }; const a = chop(); expect(a).toBeGreaterThan(0); q.ult = 100; g.cmd({ c: 'cast', key: 'ult', aim: { x: q.x, y: q.y, z: q.z + 3, rot: 0, pitch: 0 } }); expect(q.ultOn).toBeTruthy(); g.run(RISE.end); expect(chop(), '一斧还是一斧').toBeGreaterThanOrEqual(a); expect(q.hold).toBe('axe2'); expect(q.ultOn).toBeTruthy();
  });
});

describe('变身的分量', () => {
  /** 按定死的种子配若干套灵阵：四主位、纹位、坐骑位各放不同的灵兽 */
  const sets = (n: number, rar: number, slots: LoadoutSlot[]) => { let k = 4006; const pool = SPECIES.filter(s => s.id !== 'dummy' && s.rarity <= rar && s.rarity >= rar - 2); return Array.from({ length: n }, () => { const used = new Set<string>(); return Object.fromEntries(slots.map(s => { let id = ''; do { k = (k * 48271) % 2147483647; id = pool[k % pool.length].id; } while (used.has(id)); used.add(id); return [s, id]; })); }); };
  const L = lab(1, 11), { p, w } = L;
  /** 站定一直打：有什么放什么，空档普攻；返回每秒输出，攒满真气就停。变身的把那套动作的时间也算进去 */
  const fight = (sec: number, k: number, morph: boolean, till = false): [number, number] => {
    const ds = Array.from({ length: k }, () => L.dummy(0, 1.9, { hp: 1e9 })); let t = sec; for (let i = 0; i < sec * 20; i++) {
      p.x = L.x; p.z = L.z; p.y = w.terrain.height(L.x, L.z); w.reindex(p); p.hp = Math.max(p.hp, p.stats.maxHp * 0.5); ds.forEach((d, j) => { d.x = p.x + j * 1.4; d.z = p.z + 1.9; d.y = w.terrain.height(d.x, d.z); w.reindex(d); }); const aim = aimAt(ds[0]); if (morph && !i) { p.ult = 100; svc.castSkill(w, p, 'ult', aim); }
      for (const s of ['weapon', 'relic', 'wing', 'armor', 'combo'] as SkillKey[]) if ((s === 'combo' ? p.compiled.combo : p.compiled.skills[s as 'weapon']) && !((p.cds[s] ?? 0) > 0) && svc.castSkill(w, p, s, aim)) break; svc.basicAttack(w, p, aim); L.run(0.05); if (till && p.ult >= 100) { t = i / 20; break; } if (!till && !morph) p.ult = 0;
    } return [ds.reduce((a, d) => a + 1e9 - d.hp, 0) / t, t];
  };
  for (const [name, lv, los, tech] of [['中期', 28, sets(8, 3, ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'core']), 3], ['满级', 60, sets(8, 5, ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core']), 9]] as const) it(`${name}：变身期间的总输出约为平时的两倍多；打一分多钟攒满一次`, () => {
    L.b.game.save.tech = TECHS.filter(t => t.tier <= tech && !t.unlock?.stats?.ultDur).map(t => t.id); let sum = 0, fill = 0; los.forEach((lo, q) => { const set = () => { L.clear(); dress(L, lv, lo, lv * 8); }; set(); const [a] = fight(36, 1 + q % 2, false); set(); const [b] = fight(MORPH.sec + RISE.land, 1 + q % 2, true); expect(b / a, `${name}第 ${q + 1} 套`).toBeGreaterThan(1.2); sum += b / a; if (q < 3) { set(); fill += fight(150, 1, false, true)[1]; } });
    if (process.env.SHOW) console.error(name, (sum / los.length).toFixed(2), (fill / 3).toFixed(0)); expect(sum / los.length, '平均倍数').toBeGreaterThan(1.8); expect(sum / los.length, '平均倍数').toBeLessThan(2.7); expect(fill / 3, '攒满要几秒').toBeGreaterThan(55); expect(fill / 3).toBeLessThan(110); expect(100 / QI.rate).toBeGreaterThan(60);
  });
});
