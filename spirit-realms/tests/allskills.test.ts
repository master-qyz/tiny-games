/** 真实灵兽数据实测：52 灵兽 × 4 形态 + 变身 + 普攻 + AI 招式，全部在引擎里真正施放一遍 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { let s = 20261229; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; });   // 招式的散布与几率有随机，先固定，免得偶尔全数打空
import { lab, type Lab } from './lab';
import { svc } from '../src/sim/services';
import { cs, uc } from '../src/sim/combat/state';
import { farmSystem } from '../src/sim/systems/farm';
import { addPlot, sow } from '../src/sim/systems/home/plots';
import { CROPS, RESONANCES, SPECIES, TECHS } from '../src/shared/data';
import { MORPH, RISE } from '../src/shared/constants';
import { compileSkillPreview } from '../src/shared/morph/compile';
import { factsOf } from '../src/client/ui/panels/spirit/calc';
import type { ActiveSlot, SkillKey } from '../src/shared/types';
import type { BeastEnt, NodeEnt } from '../src/sim/ents';
import type { Plot } from '../src/sim/systems/home/common';

const SLOTS: ActiveSlot[] = ['weapon', 'wing', 'relic', 'armor'], REAL = SPECIES.filter(s => s.id !== 'dummy');
let L: Lab; // 停掉农田系统的自然生长，否则「作物长大」会被误判成技能效果
beforeAll(() => { L = lab(1, 11); L.b.game.systems = L.b.game.systems.filter(s => s !== farmSystem); L.b.game.save.tech.push(...TECHS.filter(t => t.unlock?.slot?.length).map(t => t.id)); });

interface Scene { d: BeastEnt; tree: NodeEnt; ore: NodeEnt; plot: Plot; young: Plot; ids: Set<number> }
/** near：资源摆在脚边，用于检验以自身为心的技能 */
function scene(near = false): Scene {
  L.clear(); const { w, p, x, z } = L, y = w.terrain.height(x, z + 5); for (const e of [...w.ents.values()]) if (e.kind === 'plot') w.remove(e);
  const d = L.dummy(0, 3.2), tree = svc.spawnNode(w, 'tree_green', x + 1.7, z + (near ? 1.4 : 4), { temp: 900 })!, ore = svc.spawnNode(w, 'ore_copper', x - 1.7, z + (near ? 1.4 : 4), { temp: 900 })!;
  const plot = addPlot(w, x + 0.5, y, z + (near ? 1.8 : 5.5), p.pid), young = addPlot(w, x - 0.5, y, z + (near ? 1.8 : 5.5), p.pid); for (const q of [plot, young]) sow(w, q, CROPS[0].id, p.pid); plot.growth = 1; young.growth = 0.2; young.water = 0.1;
  Object.assign(p, { statuses: [], buffs: [], gauges: {}, shield: 0, cds: {}, ramp: {}, ultOn: undefined, downed: undefined, stamina: 100, vx: 0, vy: 0, vz: 0, rot: 0 }); const s = uc(p); s.busy = 0; s.queue = undefined; s.absorb = undefined; s.icd.clear(); p.save.jade = 500;
  svc.refreshStats(p); p.sp = 999; p.hp = p.stats.maxHp * 0.4; w.weather = 'clear'; return { d, tree, ore, plot, young, ids: new Set(w.ents.keys()) };
}
/** 可观测效果集合 */
function effects(s: Scene, at: { x: number; z: number; hp: number }, enemy = true): Set<string> {
  const o = new Set<string>(), { p, w } = L, c = cs(w); if (enemy && s.d.hp < 5000) o.add('伤害'); if (enemy && (s.d.statuses.length || s.d.buffs.length)) o.add('状态'); if (enemy && Math.hypot(s.d.x - L.x, s.d.z - L.z - 3.2) > 0.5) o.add('位移');
  if (p.hp > at.hp + 0.5) o.add('治疗'); if (p.buffs.length || p.statuses.length) o.add('增益'); if (p.shield > 0) o.add('护盾'); if (Math.hypot(p.x - at.x, p.z - at.z) > 0.5 || L.fx.some(f => f.f === 'op' && f.op === 'launch')) o.add('位移');
  for (const e of w.ents.values()) if (!s.ids.has(e.id) && e.kind !== 'drop') o.add('实体'); if (c.zones.length || c.traps.length || c.orbits.length) o.add('实体');
  if (s.tree.hp < s.tree.def.hp || s.ore.hp < s.ore.def.hp || s.tree.dead || s.ore.dead) o.add('采集'); if (s.plot.dead || s.plot.growth < 1 || !s.plot.crop || s.young.growth > 0.2 || s.young.water > 0.1 || Object.keys(s.young.boost).length) o.add('农田'); return o;
}
const finite = (tag: string) => { for (const e of L.w.ents.values()) for (const k in e) { const v = (e as unknown as Record<string, unknown>)[k]; if (typeof v === 'number' && Number.isNaN(v)) throw Error(`${tag}: ${e.kind}.${k} NaN`); } for (const f of L.fx) for (const [k, v] of Object.entries({ ...f, ...(f.f === 'op' ? f.p : {}) })) if (typeof v === 'number' && !Number.isFinite(v)) throw Error(`${tag}: fx ${f.f}.${k} = ${v}`); };
const equip = (l: Partial<Record<string, string>>, lv = 20, mastery = 0) => { const p = L.p, pre: Record<string, string> = {}; p.save.lv = 60; p.save.beasts = []; for (const k in l) { const i = svc.newInst(l[k]!, lv, { mastery, bond: 60, shiny: false }); p.save.beasts.push(i); pre[k] = i.uid; } p.save.presets[p.save.preset] = pre; svc.recompile(p); };
/** 施放并取样：途中任何时刻出现过的效果都算 */
function fire(key: SkillKey, sec: number, enemy = true, near = false) { const s = scene(near), { p } = L; if (!enemy) { L.w.remove(s.d); s.ids.delete(s.d.id); } const at = { x: p.x, z: p.z, hp: p.hp }, ok = svc.castSkill(L.w, p, key, { x: L.x, y: L.w.terrain.height(L.x, L.z + 3.2) + 0.6, z: L.z + 3.2, rot: 0, pitch: 0, target: enemy ? s.d.id : undefined }), o = new Set<string>(); for (let t = 0; t < sec; t += 0.25) { L.run(0.25); for (const e of effects(s, at, enemy)) o.add(e); } return { ok, o }; }

describe('全灵兽实测', () => {
  it('数据齐备', () => { expect(REAL.length).toBeGreaterThanOrEqual(52); });
  for (const mastery of [0, 600]) it(`四位幻技（${mastery ? '满阶' : '初阶'}）全部可施放且有效果`, () => {
    const bad: string[] = [], life: string[] = []; for (const sp of REAL) for (const slot of SLOTS) { const tag = `${sp.id}.${slot} ${sp.forms[slot].skill.name}`; equip({ [slot]: sp.id }, 20, mastery); const r = fire(slot, 4); finite(tag); if (!r.ok) bad.push(tag + '：无法施放'); else if (!r.o.size) bad.push(tag + '：无可观测效果'); if (!mastery) { let q = fire(slot, 5, false); /* 有的招式落点带随机（小蝠各自乱飞），一次没碰着东西就再放两次 */ for (let k = 0; k < 2 && !q.o.size; k++) q = fire(slot, 5, false); finite(tag); if (!q.o.size) bad.push(tag + '：无敌人时无效果'); if (!q.o.has('采集') && !q.o.has('农田')) { const n = fire(slot, 5, false, true); finite(tag); if (!n.o.has('采集') && !n.o.has('农田')) life.push(tag); } } }
    if (life.length) console.log(`无敌人时对树/矿/作物没有直接作用（${life.length}）：\n` + life.join('\n')); expect(bad).toEqual([]);
  }, 120000);
  it('变身：每只都能领头放开场一击，期间手里的兵器照打，到时散去', () => {
    const bad: string[] = []; for (const [i, sp] of REAL.entries()) { equip({ weapon: sp.id, wing: REAL[(i + 1) % REAL.length].id }, 20, 600); const s = scene(), p = L.p; p.ult = 100; const at = { x: p.x, z: p.z, hp: p.hp }; if (!svc.castSkill(L.w, p, 'ult', { x: L.x, y: p.y, z: L.z + 3.2, rot: 0, pitch: 0, target: s.d.id })) { bad.push(sp.id + '：变不了身'); continue; }
      const seen = new Set<string>(); const struck = () => L.fx.some(e => e.f === 'op' && e.src === p.id); L.fx.length = 0; L.run(RISE.land); if (struck() || s.d.hp < 5000) bad.push(sp.id + '：没触地就出手'); L.run(0.05); if (!struck()) bad.push(sp.id + '：触地没出手'); for (let t = 0; t < 1; t += 0.25) { L.run(0.25); for (const e of effects(s, at)) seen.add(e); } if (p.ultOn?.sp !== sp.id) bad.push(sp.id + '：没有领头'); if (!seen.size) bad.push(sp.id + '：开场无效果'); const d = L.dummy(0, 1.8); p.x = L.x; p.z = L.z; L.w.reindex(p); L.fx.length = 0; for (let i = 0; i < 60; i++) { p.x = L.x; p.z = L.z; L.w.reindex(p); d.x = p.x; d.z = p.z + 1.8; L.w.reindex(d); svc.basicAttack(L.w, p, { x: d.x, y: d.y + 0.6, z: d.z, rot: 0, pitch: 0, target: d.id }); L.run(0.05); } if (d.hp >= 5000) bad.push(sp.id + '：变身普攻无伤害'); const c = L.fx.find(f => f.f === 'cast' && f.key === 'attack') as { anim: string } | undefined; if (!c || !p.compiled.basic.combo.some(x => x.anim === c.anim)) bad.push(sp.id + '：普攻不是手里的兵器'); L.run(MORPH.sec + 1); if (p.ultOn) bad.push(sp.id + '：变身未结束'); finite(sp.id + '.ult'); } expect(bad).toEqual([]);
  }, 120000);
  it('开场奥义：站着的人放出来个个有效果，十五秒内收得干净', () => {
    const bad: string[] = []; for (const sp of REAL) {
      equip({ weapon: sp.id }, 20); const s = scene(), p = L.p, at = { x: p.x, z: p.z, hp: p.hp }, y = L.w.terrain.height(L.x, L.z + 3.2) + 0.6;
      svc.castOps(L.w, p, sp.ult.start, svc.makeCtx(p, sp.element, { key: 'ult', atk: p.stats.atk, spi: p.stats.spi, ax: L.x, ay: y, az: L.z + 3.2, rot: 0, target: s.d.id, skillId: sp.id + '.ult', species: sp.id }));
      const o = new Set<string>(); for (let t = 0; t < 4; t += 0.25) { L.run(0.25); for (const e of effects(s, at)) o.add(e); }
      if (!o.has('伤害')) bad.push(sp.id + '：开场一击没伤害'); if (o.size < 2) bad.push(`${sp.id}：开场一击只有${[...o].join()}`); finite(sp.id + '.ult');
      for (const x of sp.ult.start) if ('dur' in x && x.op !== 'special' && x.op !== 'platform' && x.dur > 15) bad.push(`${sp.id}：${x.op} 拖到变身之后（${x.dur} 秒）`);
    } expect(bad).toEqual([]);
  }, 120000);
  it('变身强化：放在四位里的哪一位都用得上，又不至于一只顶三只', () => {
    const bad: string[] = []; for (const sp of REAL) { const i = svc.newInst(sp.id, 20, { mastery: 0, bond: 0, shiny: false }); i.traits = []; i.mut = undefined; for (const k of SLOTS) {
      const a = compileSkillPreview(i, k, [], 20), b = compileSkillPreview(i, k, [sp.ult.mods ?? []], 20), sum = (x: typeof a) => { const f = factsOf(x); return Math.max(0.6, f.mul + f.heal + f.shield * 0.5) / x.cd; }, r = sum(b) / sum(a);
      if (JSON.stringify([a.ops, a.procs, a.cd, a.cost, a.prism]) === JSON.stringify([b.ops, b.procs, b.cd, b.cost, b.prism])) bad.push(`${sp.id}.${k} 没变化`); if (r > 2.6) bad.push(`${sp.id}.${k} 强到 ${r.toFixed(2)} 倍`); } } expect(bad).toEqual([]);
  });
  it('武器形态普攻连段都能打出伤害', () => { const bad: string[] = []; for (const sp of REAL) { equip({ weapon: sp.id }); scene(); const d = L.dummy(0, 2), p = L.p, seen = new Set<number>(); let hits = 0; for (let i = 0; i < 80; i++) { p.x = L.x; p.z = L.z; d.x = p.x; d.z = p.z + 2; L.w.reindex(p); L.w.reindex(d); const h = d.hp; svc.basicAttack(L.w, p, { x: d.x, y: d.y + 0.6, z: d.z, rot: 0, pitch: 0, target: d.id }); L.run(0.05); if (d.hp < h) hits++; } for (const f of L.fx) if (f.f === 'cast' && f.key === 'attack') seen.add(f.i ?? 0); if (hits < 3 || seen.size < Math.min(3, p.compiled.basic.combo.length)) bad.push(`${sp.id} ${p.compiled.basic.type} 命中${hits} 段${seen.size}`); finite(sp.id + '.basic'); } expect(bad).toEqual([]); }, 120000);
  it('AI 招式对玩家全部可施放', () => {
    const bad: string[] = []; for (const sp of REAL) for (const a of sp.attacks) { const s = scene(), p = L.p, dist = Math.max(1.6, Math.min(a.range * 0.6, 9)); L.w.remove(s.tree); L.w.remove(s.ore); L.w.remove(s.d); const m = svc.spawnBeast(L.w, sp.id, 10, L.x, L.z + dist, { shiny: false }); p.hp = p.stats.maxHp; const hp0 = p.hp, c = svc.makeCtx(m, sp.element, { key: 'ai', skillId: `${sp.id}.${a.id}`, ax: p.x, ay: p.y + 0.8, az: p.z, target: p.id, rot: Math.PI }); m.rot = Math.PI; const n0 = L.w.ents.size;
      svc.castOps(L.w, m, a.ops, c); let hit = false; for (let t = 0; t < 3 && !hit; t += 0.1) { L.run(0.1); hit = p.hp < hp0 || p.statuses.length > 0 || m.statuses.length + m.buffs.length > 0 || m.shield > 0 || L.w.ents.size > n0 || Math.hypot(p.x - L.x, p.z - L.z) > 0.3 || cs(L.w).zones.length + cs(L.w).traps.length + cs(L.w).orbits.length > 0; } if (!hit) bad.push(`${sp.id}.${a.id} ${a.name} @${dist.toFixed(1)}`); finite(`${sp.id}.${a.id}`); } expect(bad).toEqual([]);
  }, 120000);
  it('带伤害的 AI 招式：近/中/远三个距离至少能命中一次站立的玩家', () => {
    const skip = new Set(['mimicchest.boxes', 'pearlclam.mirage']), bad: string[] = [];      // 封路陷阱与后撤幻象，本就不以站桩目标为落点
    for (const sp of REAL) for (const a of sp.attacks) { const tag = `${sp.id}.${a.id}`; if (skip.has(tag) || !/"power":(0\.\d*[1-9]|[1-9])/.test(JSON.stringify(a.ops))) continue; const lo = Math.max(a.min ?? 0, 1.6); let hit = false;
      for (const dist of [lo, (lo + a.range) / 2, a.range * 0.92]) { if (hit) break; L.clear(); equip({}); const p = L.p, w = L.w; p.hp = p.stats.maxHp; const h = p.hp, m = svc.spawnBeast(w, sp.id, 3, L.x, L.z + dist, { shiny: false }); m.rot = Math.PI; svc.castOps(w, m, a.ops, svc.makeCtx(m, a.element ?? sp.element, { key: 'ai', ax: p.x, ay: p.y, az: p.z, target: p.id, rot: Math.PI })); for (let t = 0; t < 4 && !hit; t += 0.1) { L.run(0.1); hit = p.hp < h - 0.5; } }
      if (!hit) bad.push(`${tag} ${a.name}`); } expect(bad).toEqual([]);
  }, 120000);
  it('满阵随机搭配 + 合体技：全键连放不出错、不产生 NaN', () => {
    const rng = L.w.rng, ids = REAL.map(s => s.id), keys: SkillKey[] = ['weapon', 'wing', 'relic', 'armor', 'combo', 'ult']; let combos = 0; const cast = new Map<string, number>();
    const sets: Partial<Record<string, string>>[] = RESONANCES.filter(r => r.need.species?.length).map(r => Object.fromEntries((r.need.species ?? []).slice(0, 4).map((id, i) => [SLOTS[i], id]))); for (let i = 0; i < 60; i++) sets.push({});
    for (const base of sets) { const l: Record<string, string> = {}; for (const s of [...SLOTS, 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2']) l[s] = base[s] ?? rng.pick(ids); equip(l, 40, 600); if (L.p.compiled.combo) combos++; const s = scene(); L.p.ult = 100; for (const k of keys) { L.p.cds = {}; L.p.sp = 999; L.p.hp = Math.max(L.p.hp, L.p.stats.maxHp * 0.5); uc(L.p).busy = 0; if (svc.castSkill(L.w, L.p, k, { x: s.d.x, y: s.d.y + 0.6, z: s.d.z, rot: 0, pitch: 0, target: s.d.id })) cast.set(k, (cast.get(k) ?? 0) + 1); L.run(0.4); } L.run(0.6); finite(JSON.stringify(l)); }
    console.log(`随机阵 ${sets.length} 组，其中带合体技 ${combos}`, Object.fromEntries(cast)); expect(combos).toBeGreaterThan(10); for (const k of keys) expect(cast.get(k) ?? 0, k).toBeGreaterThan(10);
  }, 120000);
});
