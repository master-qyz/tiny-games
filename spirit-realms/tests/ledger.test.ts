/** 角色界面：属性来源拆分与模拟层实际用的数逐键一致，说明里的定数与引擎一致 */
import { describe, expect, it } from 'vitest';
import { boot } from './helpers';
import { lab } from './lab';
import { svc } from '../src/sim/services';
import { ITEMS, SPECIES, TECHS, TRAITS } from '../src/shared/data';
import { LOADOUT_SLOTS, type LoadoutSlot, type StatKey, type StatMods, type StatusId } from '../src/shared/types';
import { INNATE, isMain, openLedger, tidy, type Ledger } from '../src/shared/morph/ledger';
import { compileLoadout } from '../src/shared/morph/compile';
import { STATUS, tempGains } from '../src/sim/combat/status';
import { maxSp, maxStamina, CDR_CAP, DODGE_COST } from '../src/sim/combat/player';
import { COMFORT, REST_AFTER } from '../src/sim/systems/progress/survival';
import { armor, effect, FACT, INFO, KEYS, MAINS, spRate } from '../src/client/ui/panels/role/info';
import { basicPower, skillPower } from '../src/client/ui/panels/role/power';
import { bodyOf, garbOf, heroBase } from '../src/shared/wear';
import type { PlayerEnt } from '../src/sim/ents';

const sum = (l: Ledger) => l.rows.reduce((a, r) => a + r.v, 0);
const of = (p: PlayerEnt, tech: string[]) => openLedger({ lv: p.save.lv, beasts: p.save.beasts, loadout: p.save.presets[p.save.preset] ?? {}, wear: p.save.wear, tech, temp: tempGains(p) });
/** 模拟层此刻用的数 */
const real = (p: PlayerEnt, k: StatKey): number => k === 'hp' ? p.stats.maxHp : k === 'atk' || k === 'def' || k === 'spi' ? p.stats[k] : k === 'sp' ? maxSp(p) : k === 'stamina' ? maxStamina(p) : (p.stats.mods[k] ?? 0) + (k === 'crit' || k === 'critDmg' ? INNATE[k] : 0);
function check(p: PlayerEnt, tech: string[], why = '') { const f = of(p, tech); for (const k of KEYS) { const l = f(k); expect(l.total, `${why} ${k} 总数`).toBeCloseTo(real(p, k), 6); expect(sum(l), `${why} ${k} 相加`).toBeCloseTo(l.total, 6); } }
/** 按给定的一队摆满阵位 */
function team(p: PlayerEnt, l: string[], o: (i: number) => object = () => ({})) { p.save.beasts = l.map((sp, i) => svc.newInst(sp, 5 + i * 3, { shiny: i % 3 === 0, bond: i * 9, ...o(i) })); p.save.presets[p.save.preset] = Object.fromEntries(p.save.beasts.map((b, i) => [LOADOUT_SLOTS[i], b.uid])) as Record<LoadoutSlot, string>; svc.recompile(p); }

describe('属性账本', () => {
  it('赤手空拳：只有等级与与生俱来', () => {
    const g = boot(), p = g.p; p.save.wear = {}; svc.recompile(p); check(p, []); const f = of(p, []); expect(f('hp').rows).toHaveLength(1); expect(f('hp').total).toBe(heroBase(1).hp); expect(f('crit').total).toBeCloseTo(0.05); expect(f('critDmg').total).toBe(1.5); expect(f('stamina').total).toBe(100); expect(f('luck').rows).toHaveLength(0);
  });
  it('穿上开局那一身：每件各占一笔，底子还是等级那一笔', () => {
    const g = boot(), p = g.p; check(p, []); const f = of(p, []), src = (k: StatKey) => f(k).rows.map(r => r.item ?? r.kind); expect(src('hp')).toEqual(['lv', 'coat_0']); expect(src('atk')).toEqual(['lv', 'arm_sword_0']); expect(src('def')).toEqual(['lv', 'coat_0']); expect(src('spi')).toEqual(['lv', 'hat_0']); expect(src('crit')).toEqual(['base', 'arm_sword_0', 'cuff_0']); expect(src('stamina')).toEqual(['base', 'boot_0']); expect(src('move')).toEqual(['boot_0']); expect(f('hp').total).toBeCloseTo(104, 6);
  });
  it('每一种灵兽轮流占满十一位，加科技、料理、丹药、光环与状态，逐键等于模拟层', () => {
    const g = boot(), p = g.p; p.save.lv = 33; p.save.wear = { hand: 'arm_umbrella_5', ...garbOf(5) }; let boundBySome = 0;
    for (let i = 0; i < SPECIES.length; i += 5) {
      const l = Array.from({ length: 11 }, (_, j) => SPECIES[(i + j) % SPECIES.length].id); team(p, l, j => ({ traits: [TRAITS[(i * 3 + j) % TRAITS.length].id, TRAITS[(i + j * 7) % TRAITS.length].id], mut: j % 4 === 1 ? TRAITS[(i * 5 + j) % TRAITS.length].id : undefined }));
      g.game.save.tech = TECHS.filter((_, j) => (j + i) % 3 === 0).map(t => t.id); p.buffs = []; p.statuses = []; p.save.buffs = []; svc.recompile(p); check(p, g.game.save.tech, '常驻' + i);
      p.save.buffs = [{ name: '莓酱', left: 60, stats: { hp: 0.1, atk: 0.08, sp: 0.2, luck: 0.1 }, food: true }, { name: '丹', left: 60, stats: { spi: 0.3, stamina: 0.4, coldRes: 8, capture: 0.1 } }];
      const w = g.w(); svc.addBuff(w, p, { id: 'aura:x', name: '叶狐·同行', dur: 9, stats: { atk: 0.05, move: 0.1, regen: 0.004 } }); for (const s of ['might', 'fortify', 'slow', 'focus'] as StatusId[]) svc.applyStatus(w, p, { id: s, dur: 9, stack: 2 }, p); svc.refreshStats(p);
      check(p, g.game.save.tech, '临时' + i); const f = of(p, g.game.save.tech); if (p.compiled.resonances.length) boundBySome++; expect(f('atk').rows.map(r => r.kind)).toEqual(expect.arrayContaining(['lv', 'wear', 'beast', 'food', 'aura', 'status']));
      const c = f('atk').chain!; expect(c.flat * c.perm * c.temp!).toBeCloseTo(p.stats.atk, 6);
    }
    expect(boundBySome).toBeGreaterThan(3);
  });
  it('触底、定身与封顶单列一笔，相加仍等于总数', () => {
    const g = boot(), p = g.p, w = g.w(), bad: StatMods = { atk: -5, def: -0.95, hp: -3, move: -3 }; svc.addBuff(w, p, { id: 'x', name: '重咒', dur: 9, stats: bad }); check(p, []); const f = of(p, []); expect(f('atk').rows.at(-1)!.kind).toBe('cap'); expect(f('atk').total).toBeCloseTo(bodyOf(1, p.save.wear).atk * 0.1, 6); expect(f('move').total).toBe(-0.9);
    svc.applyStatus(w, p, { id: 'stun', dur: 5 }); check(p, []); expect(of(p, [])('move').total).toBe(-1); expect(of(p, [])('move').rows.at(-1)!.name).toContain('定住');
  });
  it('亲密度涨了而面板还没重算时，以模拟层在用的编译结果为准', () => {
    const g = boot(), p = g.p; team(p, ['leafox', 'mossbun', 'pebblehog']); for (const b of p.save.beasts) b.bond = 100;
    const f = openLedger({ lv: p.save.lv, beasts: p.save.beasts, loadout: p.save.presets[p.save.preset], wear: p.save.wear, tech: [], temp: [], c: p.compiled }); for (const k of KEYS) { expect(f(k).total, k).toBeCloseTo(real(p, k), 6); expect(sum(f(k)), k).toBeCloseTo(f(k).total, 6); }
  });
  it('拆分与编译共用同一份来源：编译结果没有多出来的键', () => {
    const g = boot(), p = g.p; team(p, SPECIES.slice(0, 11).map(s => s.id)); const c = compileLoadout(p.save.beasts, p.save.presets[p.save.preset], { playerLv: p.save.lv, wear: p.save.wear }); for (const k in c.stats) expect(KEYS, k).toContain(k);
    for (const s of SPECIES) for (const f of Object.values(s.forms)) for (const k in f.stats) expect(KEYS, k).toContain(k); for (const i of ITEMS) for (const k in i.wear?.stats ?? {}) expect(KEYS, k).toContain(k); for (const t of TRAITS) for (const k in t.stats ?? {}) expect(KEYS, k).toContain(k); for (const id in STATUS) for (const k in STATUS[id as StatusId].stats?.(0.2, 1) ?? {}) expect(KEYS, k).toContain(k);
  });
  it('取整后各条之和仍等于显示的总数', () => {
    expect(tidy([3.4, 3.4, 3.4], 10)).toEqual([4, 3, 3]); expect(tidy([10.6, -2.3], 8)).toEqual([10, -2]); expect(tidy([0.052, 0.013], 65, 0.001)).toEqual([52, 13]);
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { const v = Array.from({ length: 1 + i % 9 }, () => rnd() * 60 - 12), t = v.reduce((a, b) => a + b, 0); for (const n of [Math.round(t), Math.ceil(t)]) { const r = tidy(v, n); expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(n, 9); r.forEach((x, j) => expect(Math.abs(x - v[j])).toBeLessThanOrEqual(1)); } }
  });
});

describe('随身分区', () => {
  it('状态、料理、定身一变就发，光环续期不重发；内容即模拟层的面板', () => {
    const g = boot(), p = g.p, w = g.w(), n = () => g.conn.of('self').filter(m => m.s.sheet).length, last = () => g.conn.of('self').filter(m => m.s.sheet).at(-1)!.s.sheet!;
    g.run(0.1); expect(n()).toBeGreaterThan(0); p.save.kit = { axe: 2 }; g.game.dirty(p, 'profile'); g.conn.clear(); g.run(0.2); expect(n()).toBe(0); expect(g.conn.of('self').find(m => m.s.profile)!.s.profile!.kit).toEqual({ axe: 2 });
    svc.addBuff(w, p, { id: 'aura:a', name: '甲·同行', dur: 3, stats: { atk: 0.1 } }); g.run(0.1); expect(n()).toBe(1); expect(last().stats.atk).toBeCloseTo(p.stats.atk, 6); expect(last().temp).toEqual([{ k: 'aura', n: '甲·同行', s: { atk: 0.1 } }]);
    svc.addBuff(w, p, { id: 'aura:a', name: '甲·同行', dur: 3, stats: { atk: 0.1 } }); g.run(0.1); expect(n()).toBe(1); svc.applyStatus(w, p, { id: 'root', dur: 1 }); g.run(0.1); expect(n()).toBe(2); expect(last().temp.at(-1)).toMatchObject({ n: 'root', lock: true });
    g.run(6); expect(last().temp).toEqual([]); expect(last().stats.atk).toBeCloseTo(p.stats.atk, 6);
  });
});

describe('属性说明', () => {
  it('六项主属性在前，其余每项都有分组、名字与说明', () => { expect(MAINS.every(k => INFO[k].g === 'main')).toBe(true); expect(KEYS.filter(k => INFO[k].g === 'main')).toHaveLength(6); for (const k of KEYS) { expect(INFO[k].name, k).toBeTruthy(); expect(INFO[k].how.length, k).toBeGreaterThan(5); } expect(KEYS.filter(isMain)).toHaveLength(4); });
  it('说明里的定数与引擎一致', () => {
    expect(FACT.cdrCap).toBe(CDR_CAP); expect(FACT.dodge).toBe(DODGE_COST); expect(FACT.comfort).toEqual([...COMFORT]); expect(FACT.healAfter).toBe(REST_AFTER);
    const L = lab(), p = L.p, now = () => ({ lv: p.save.lv, stats: p.stats }); p.sp = 0; p.stamina = 0; L.run(1); expect(p.sp).toBeCloseTo(spRate(now(), true), 0); expect(p.stamina).toBeCloseTo(FACT.stamina, 0); p.sp = 0; p.lastCombat = L.w.time + 3; L.run(1); expect(p.sp).toBeCloseTo(spRate(now()), 0);
    svc.addShield(L.w, p, 1e6); expect(p.shield).toBeCloseTo(p.stats.maxHp * FACT.shieldCap, 3);
    p.shield = 0; const d = L.dummy(0, 2), q = d.stats.def; d.stats.def = 100; expect(armor(100)).toBe(0.5); d.stats.def = q; for (const k of KEYS) expect(effect(k, now())).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('灵装的每秒伤害与实打木桩同一量级', () => {
    const L = lab(), p = L.p; team(p, ['leafox']); p.save.beasts[0].traits = []; svc.recompile(p); const d = L.dummy(0, 1.8, { hp: 1e7, stats: { maxHp: 1e7, atk: 1, def: 0, spi: 1, mods: {} }, base: { maxHp: 1e7, atk: 1, def: 0, spi: 1, mods: {} } }), aim = () => ({ x: d.x, y: d.y, z: d.z, rot: 0, pitch: 0, target: d.id });
    const h0 = d.hp, T = 12; for (let i = 0; i < T * 20; i++) { svc.basicAttack(L.w, p, aim()); d.x = p.x; d.z = p.z + 1.8; L.run(0.05); } const got = (h0 - d.hp) / T, est = basicPower(p.compiled, { lv: p.save.lv, stats: p.stats }).dps; expect(got / est).toBeGreaterThan(0.55); expect(got / est).toBeLessThan(1.8);
    const k = skillPower(p.compiled, p.compiled.skills.weapon!, { lv: p.save.lv, stats: p.stats }); expect(k.dps).toBeGreaterThan(0); expect(k.atk).toBeGreaterThan(10);
  });
});
