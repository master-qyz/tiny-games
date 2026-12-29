import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { lab, type Lab } from './lab';
import { svc } from '../src/sim/services';
import { cs, MAX_PROJ, MAX_SUMMON, MAX_ZONE, uc } from '../src/sim/combat/state';
import { DODGE_COST } from '../src/sim/combat/player';
import { reactionOf } from '../src/sim/combat/react';
import { REACTIONS } from '../src/shared/data/reactions';
import { ITEMS } from '../src/shared/data';
import { brain } from '../src/sim/systems/ai/common';
import { addPlot } from '../src/sim/systems/home/plots';
import { ELEMENTS, type CompiledSkill, type Element, type SkillOp, type SpecialId, type WorldFx } from '../src/shared/types';
import type { BeastEnt, DropEnt, MiscEnt, SummonEnt } from '../src/sim/ents';
import type { Aim } from '../src/shared/protocol';

let L: Lab; const pay = (power = 1, o = {}) => ({ power, ...o });
beforeAll(() => { L = lab(3); });
beforeEach(() => { L.clear(); for (const p of L.ps) { p.hp = p.stats.maxHp; p.statuses = []; p.buffs = []; p.shield = 0; p.cds = {}; p.sp = 100; p.stamina = 100; p.ult = 0; p.gauges = {}; p.downed = undefined; svc.refreshStats(p); } const [, a, b] = L.ps; a.x = L.x + 40; b.x = L.x + 42; L.w.reindex(a); L.w.reindex(b); });
const lost = (d: BeastEnt) => 5000 - d.hp;
const ops = (op: string) => L.fx.filter(f => f.f === 'op' && f.op === op) as Extract<(typeof L.fx)[number], { f: 'op' }>[];
const has = (u: { statuses: { id: string }[] }, id: string) => u.statuses.some(s => s.id === id);
const node = (id: string, dx: number, dz: number) => svc.spawnNode(L.w, id, L.x + dx, L.z + dz, { temp: 600 })!;

describe('基础 op', () => {
  it('melee：扇形命中前方、放过身后，多段', () => {
    const a = L.dummy(0, 2), b = L.dummy(0, -2); L.cast([{ op: 'melee', reach: 3, angle: 1.6, hits: 3, interval: 0.1, payload: pay(1, { gauge: 0 }) }]); L.run(0.05); const one = lost(a); L.run(0.5);
    expect(one).toBeGreaterThan(50); expect(lost(a)).toBeGreaterThan(one * 1.9); expect(lost(b)).toBe(0); expect(ops('melee').length).toBe(3);
  });
  it('melee：墙体遮挡', () => {
    const d = L.dummy(0, 5); L.w.add<MiscEnt>({ kind: 'wall', x: L.x, y: L.p.y, z: L.z + 2.5, rot: 0, radius: 3, height: 3, r: 6, h: 3, team: 'W', def: 'wall', data: { _hp: 1e6 } }); L.run(0.05);
    L.cast([{ op: 'melee', reach: 6, angle: 1, payload: pay() }]); expect(lost(d)).toBe(0); L.cast([{ op: 'proj', count: 1, speed: 40, radius: 0.3, dist: 12, payload: pay() }]); L.run(1); expect(lost(d)).toBe(0);
  });
  it('proj：直射、穿透、弹射、回旋、追踪、滚雪球、onHit/onEnd/拖尾', () => {
    const a = L.dummy(0, 5), b = L.dummy(0, 8); L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 12, payload: pay(1, { gauge: 0 }) }]); L.run(0.6); expect(lost(a)).toBeGreaterThan(0); expect(lost(b)).toBe(0); expect(L.fx.some(f => f.f === 'projEnd' && f.hit)).toBe(true);
    a.hp = b.hp = 5000; L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 12, pierce: 3, payload: pay(1, { gauge: 0 }) }]); L.run(0.6); expect(lost(a)).toBeGreaterThan(0); expect(lost(b)).toBeGreaterThan(0);
    const c = L.dummy(5, 5); a.hp = b.hp = 5000; L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 12, bounce: 2, payload: pay(1, { gauge: 0 }) }]); L.run(1); expect(lost(a) > 0 && lost(b) > 0 && lost(c) > 0).toBe(true);
    a.hp = b.hp = c.hp = 5000; L.cast([{ op: 'proj', count: 1, speed: 20, radius: 0.3, dist: 6.5, boomerang: true, pierce: 5, payload: pay(1, { gauge: 0 }) }]); L.run(0.4); const go = lost(a); L.run(1.5); expect(lost(a)).toBeGreaterThan(go * 1.7);
    c.hp = 5000; L.w.remove(a); L.w.remove(b); L.cast([{ op: 'proj', count: 1, speed: 14, radius: 0.3, dist: 20, homing: 6, payload: pay(1, { gauge: 0 }) }], { target: c.id }); L.run(2); expect(lost(c)).toBeGreaterThan(0);
    L.w.remove(c); const near = L.dummy(0, 3), far = L.dummy(0, 14); L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 18, pierce: 5, grow: 0.12, payload: pay(1, { gauge: 0 }), onHit: [{ op: 'buff', who: 'self', id: 'hitmark', name: '印', dur: 5 }], onEnd: [{ op: 'nova', radius: 2, payload: pay(1) }], trail: { radius: 1, dur: 2, tick: 0.5, payload: pay(0.1) } }]);
    L.run(0.3); expect(cs(L.w).zones.length).toBeGreaterThan(0); L.run(0.9); expect(lost(far)).toBeGreaterThan(lost(near)); expect(L.p.buffs.some(b => b.id === 'hitmark')).toBe(true); expect(ops('nova').length).toBe(1);
  });
  it('proj：扇形/环形/连射/天降/抛物', () => {
    L.cast([{ op: 'proj', count: 5, spread: 1, speed: 20, radius: 0.3, dist: 8, payload: pay() }, { op: 'proj', pattern: 'ring', count: 8, speed: 20, radius: 0.3, dist: 8, payload: pay() }]); expect(cs(L.w).projs.length).toBe(13);
    L.clear(); L.cast([{ op: 'proj', pattern: 'burst', count: 4, interval: 0.1, speed: 20, radius: 0.3, dist: 8, payload: pay() }]); expect(cs(L.w).projs.length).toBe(1); L.run(0.35); expect(ops('proj').length).toBe(4);
    L.clear(); const d = L.dummy(0, 6); L.cast([{ op: 'proj', pattern: 'rain', count: 5, area: 3, speed: 25, radius: 1, dist: 12, payload: pay(1) }]); L.run(2); expect(lost(d)).toBeGreaterThan(80); expect(ops('proj').every(f => f.p.pattern === 'rain')).toBe(true);
    L.clear(); const e = L.dummy(0, 9); L.cast([{ op: 'proj', count: 1, speed: 16, gravity: 14, radius: 0.4, dist: 20, payload: pay(0), onEnd: [{ op: 'nova', radius: 2.5, payload: pay(1) }] }], { az: L.z + 9 }); L.run(2); expect(lost(e)).toBeGreaterThan(50);
  });
  it('beam：持续照射直线上全部目标，跟随朝向', () => { const a = L.dummy(0, 4), b = L.dummy(0, 9), c = L.dummy(6, 0); L.cast([{ op: 'beam', length: 14, width: 1.2, dur: 1, tick: 0.2, follow: true, payload: pay(0.3, { gauge: 0 }) }]); L.run(0.5); expect(lost(a) > 0 && lost(b) > 0).toBe(true); expect(lost(c)).toBe(0); L.p.rot = Math.PI / 2; L.run(0.4); expect(lost(c)).toBeGreaterThan(0); L.run(0.5); expect(cs(L.w).beams.length).toBe(0); });
  it('nova：圆形范围 + 治疗友方', () => { const d = L.dummy(3, 0), f = L.dummy(9, 0); L.p.hp = 20; L.cast([{ op: 'nova', radius: 4, payload: pay(1, { heal: 0.3 }) }]); expect(lost(d)).toBeGreaterThan(0); expect(lost(f)).toBe(0); expect(L.p.hp).toBeGreaterThan(40); });
  it('zone：持续伤害、牵引、漂移、跟随、onTick/onEnd', () => {
    const d = L.dummy(0, 9); L.cast([{ op: 'zone', radius: 4, dur: 2, tick: 0.25, pull: 0.5, payload: pay(0.2), onEnd: [{ op: 'nova', radius: 5, payload: pay(1) }] }]); const z0 = d.z; L.run(1.5); expect(lost(d)).toBeGreaterThan(60); expect(d.z).toBeLessThan(z0 - 1); expect(ops('nova').length).toBe(0); L.run(0.8); expect(ops('nova').length).toBe(1);
    L.cast([{ op: 'zone', at: 'self', radius: 2, dur: 1, tick: 0.5, follow: true, payload: pay(0.1), onTick: [{ op: 'nova', radius: 1, payload: pay(0.1) }] }, { op: 'zone', at: 'self', radius: 2, dur: 1, tick: 0.5, drift: 4, payload: pay(0.1) }]); L.p.x += 3; L.run(0.5); const [a, b] = cs(L.w).zones; expect(a.x).toBeCloseTo(L.p.x, 1); expect(b.z).toBeGreaterThan(L.z + 1); expect(ops('nova').length).toBeGreaterThan(1);
  });
  it('wall：阻挡敌方弹体与单位、可被打碎、到期消失', () => {
    const d = L.dummy(0, 8); L.cast([{ op: 'wall', length: 6, height: 3, dur: 3, payload: pay(0.5) }], { az: L.z + 3 }); L.run(0.1); const wl = [...L.w.ents.values()].find(e => e.kind === 'wall') as MiscEnt; expect(wl).toBeTruthy(); const hp = L.p.hp;
    L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 14, payload: pay() }], { ax: L.p.x, ay: L.p.y + 1, az: L.p.z, rot: Math.PI }, d); L.run(0.6); expect(L.p.hp).toBe(hp); const left = wl.data._hp; L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 14, payload: pay(500) }], { ax: L.p.x, ay: L.p.y + 1, az: L.p.z, rot: Math.PI }, d); L.run(0.6); expect(left).toBeLessThan(1200 * 1.01); expect(wl.dead).toBe(true);
    L.cast([{ op: 'wall', length: 6, height: 3, dur: 1 }]); L.run(1.3); expect([...L.w.ents.values()].some(e => e.kind === 'wall')).toBe(false);
  });
  it('dash：沿途伤害、拖尾、onEnd，并向客户端发送 impulse', () => {
    const d = L.dummy(0, 3), z0 = L.p.z; L.b.conn.clear(); L.cast([{ op: 'dash', dist: 7, time: 0.25, width: 2, invuln: true, payload: pay(), onEnd: [{ op: 'nova', radius: 2, payload: pay() }], trail: { radius: 1, dur: 2, tick: 0.5, payload: pay(0.1) } }]); expect(has(L.p, 'invuln')).toBe(true); L.run(0.4);
    expect(L.p.z - z0).toBeGreaterThan(6); expect(lost(d)).toBeGreaterThan(0); expect(ops('nova').length).toBe(1); expect(cs(L.w).zones.length).toBeGreaterThan(2); expect(L.b.conn.of('impulse').some(m => m.kind === 'dash')).toBe(true);
    const z1 = L.p.z; L.cast([{ op: 'dash', dist: 4, time: 0.2, dir: 'back' }]); L.run(0.3); expect(L.p.z).toBeLessThan(z1 - 3);
  });
  it('blink：瞬移并斩过路径', () => { const d = L.dummy(0, 4), z0 = L.p.z; L.cast([{ op: 'blink', dist: 8, payload: pay(), onEnd: [{ op: 'nova', radius: 2, payload: pay() }] }]); expect(L.p.z - z0).toBeGreaterThan(6); expect(lost(d)).toBeGreaterThan(0); expect(ops('blink')[0].p.dist).toBeGreaterThan(6); });
  it('launch：玩家收到腾空冲量，野兽被抛起', () => { L.b.conn.clear(); L.cast([{ op: 'launch', up: 5, forward: 4, glide: 3 }]); L.run(0.05); const m = L.b.conn.of('impulse').find(m => m.kind === 'launch')!; expect(m.y).toBeGreaterThan(10); expect(has(L.p, 'feather')).toBe(true); const d = L.dummy(0, 4), y = d.y; L.cast([{ op: 'launch', up: 4 }], {}, d); L.run(0.3); expect(d.y).toBeGreaterThan(y + 1.5); L.run(2); expect(d.y).toBeLessThan(y + 1); });
  it('buff：面板、护盾、治疗、状态、携带触发器；allies 惠及队友', () => {
    const q = L.ps[1]; q.x = L.x + 3; q.z = L.z; L.w.reindex(q); L.p.hp = 10; const a0 = L.p.stats.atk; L.cast([{ op: 'buff', who: 'allies', radius: 8, dur: 2, name: '鼓舞', stats: { atk: 0.5 }, shield: 0.3, heal: 0.2, status: [{ id: 'haste', dur: 2 }], procs: [{ on: 'hit', ops: [{ op: 'nova', radius: 2, payload: pay(0.5) }] }] }]);
    expect(L.p.stats.atk).toBeCloseTo(a0 * 1.5, 3); expect(q.shield).toBeGreaterThan(20); expect(L.p.hp).toBeGreaterThan(25); expect(has(q, 'haste')).toBe(true); expect(L.p.stats.mods.move).toBeGreaterThan(0); L.dummy(0, 2); L.cast([{ op: 'melee', reach: 3, angle: 2, payload: pay() }]); expect(ops('nova').length).toBe(1); L.run(2.2); expect(L.p.stats.atk).toBeCloseTo(a0, 3); expect(L.p.buffs.length).toBe(0);
    L.cast([{ op: 'buff', who: 'companions', dur: 2, name: '合', stats: { atk: 0.2 } }]); expect(L.p.buffs.length).toBe(1);
  });
  it('summon：图腾/灵体/幻兽攻击，分身带外形，嘲讽，到期消失', () => {
    const d = L.dummy(0, 7), base: Extract<SkillOp, { op: 'summon' }> = { op: 'summon', kind: 'totem', count: 1, dur: 3, interval: 0.5, reach: 9, ops: [{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 12, payload: pay(0.5) }] };
    for (const kind of ['totem', 'spirit', 'beast'] as const) { d.hp = 5000; L.cast([{ ...base, kind, count: 2, reach: kind === 'beast' ? 2 : 9, ops: kind === 'beast' ? [{ op: 'melee', reach: 2.5, angle: 2, payload: pay(0.5) }] : base.ops, taunt: kind === 'beast' }]); expect(cs(L.w).summons.length).toBe(2); L.run(2.5); expect(lost(d), kind).toBeGreaterThan(30); L.run(1); expect(cs(L.w).summons.length).toBe(0); }
    L.cast([{ ...base, kind: 'spirit', clone: true, at: 'self' }]); const s = L.w.unit(cs(L.w).summons[0]) as SummonEnt; expect(s.form).toBe('clone'); expect(s.look).toBeTruthy(); svc.hurt(L.w, s, 1e6); L.run(0.1); expect(cs(L.w).summons.length).toBe(0);
  });
  it('orbit：环绕伤害并在结束时释放', () => { const d = L.dummy(2, 0); L.cast([{ op: 'orbit', count: 3, radius: 2, dur: 1.5, speed: 5, payload: pay(0.3), release: [{ op: 'nova', radius: 3, payload: pay(1) }] }]); L.run(1); expect(lost(d)).toBeGreaterThan(40); expect(ops('nova').length).toBe(0); L.run(0.8); expect(ops('nova').length).toBe(1); expect(cs(L.w).orbits.length).toBe(0); });
  it('chain：依次跳跃；单体时在原目标回弹', () => { const l = [L.dummy(0, 4), L.dummy(3, 6), L.dummy(6, 7), L.dummy(9, 8)]; L.cast([{ op: 'chain', jumps: 3, jumpRange: 5, payload: pay(1, { gauge: 0 }) }]); expect(l.every(d => lost(d) > 0)).toBe(true); expect(lost(l[3])).toBeLessThan(lost(l[0])); expect(ops('chain')[0].p.n).toBe(5); for (const d of l.slice(1)) L.w.remove(d); l[0].hp = 5000; L.cast([{ op: 'chain', jumps: 3, jumpRange: 5, payload: pay(1, { gauge: 0 }) }]); expect(lost(l[0])).toBeGreaterThan(110); });
  it('trap：激活后踩中触发', () => { const d = L.dummy(0, 12); L.cast([{ op: 'trap', count: 1, radius: 1.5, arm: 0.3, dur: 10, ops: [{ op: 'nova', radius: 2.5, payload: pay(2) }] }]); L.run(1); expect(lost(d)).toBe(0); d.z = L.z + 6; L.w.reindex(d); L.run(0.2); expect(lost(d)).toBeGreaterThan(100); expect(cs(L.w).traps.length).toBe(0); });
  it('platform：单块与桥', () => { L.cast([{ op: 'platform', kind: 'cloud', radius: 2, dur: 2, up: 3 }]); L.run(0.05); expect(L.w.ground(L.x, L.z + 6, 1e4)).toBeGreaterThan(L.w.terrain.height(L.x, L.z + 6) + 2.5); L.cast([{ op: 'platform', kind: 'vine', radius: 1.5, dur: 2, count: 5 }]); L.run(0.05); expect(cs(L.w).platforms.length).toBe(6); L.run(2.2); expect(cs(L.w).platforms.length).toBe(0); });
  it('yaw：镜影朝反方向施放', () => { const a = L.dummy(0, 3), b = L.dummy(0, -3); L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 8, yaw: Math.PI, payload: pay() }, { op: 'melee', reach: 4, angle: 1, yaw: Math.PI, payload: pay(0.1) }]); L.run(0.5); expect(lost(a)).toBe(0); expect(lost(b)).toBeGreaterThan(50); });
  it('delay：延迟执行；施法者倒下则取消', () => { const d = L.dummy(0, 2); L.cast([{ op: 'nova', radius: 3, delay: 0.5, payload: pay() }]); L.run(0.3); expect(lost(d)).toBe(0); L.run(0.4); expect(lost(d)).toBeGreaterThan(0); d.hp = 5000; L.cast([{ op: 'nova', radius: 3, delay: 0.3, payload: pay() }]); L.p.hp = 0; L.run(0.5); expect(lost(d)).toBe(0); });
});

describe('载荷', () => {
  it('击退/聚拢/击飞/状态/斩杀/吸血/暴击', () => {
    const d = L.dummy(0, 3); L.cast([{ op: 'nova', radius: 5, payload: pay(0.1, { knock: 4 }) }]); L.run(1); expect(d.z - L.z).toBeGreaterThan(5.5); L.cast([{ op: 'nova', radius: 9, payload: pay(0.1, { knock: -4 }) }]); L.run(1); expect(d.z - L.z).toBeLessThan(5.5);
    const y = d.y; L.cast([{ op: 'nova', radius: 9, payload: pay(0.1, { lift: 2 }) }]); L.run(0.3); expect(d.y).toBeGreaterThan(y + 1);
    d.hp = 400; L.p.hp = 10; L.cast([{ op: 'nova', radius: 9, payload: pay(0.1, { execute: 0.1, leech: 0.5, status: [{ id: 'burn', dur: 3 }] }) }]); expect(d.hp).toBe(0); expect(L.p.hp).toBeGreaterThan(20);
  });
  it('状态：控制递减、dot 结算、破绽增伤、净化', () => {
    const d = L.dummy(0, 3); svc.applyStatus(L.w, d, { id: 'stun', dur: 2 }, L.p); expect(d.statuses[0].left).toBe(2); expect(d.stats.mods.move).toBe(-1); L.run(2.1); expect(has(d, 'stun')).toBe(false); svc.applyStatus(L.w, d, { id: 'stun', dur: 2 }, L.p); expect(d.statuses[0].left).toBeCloseTo(1.3, 1);
    svc.applyStatus(L.w, d, { id: 'burn', dur: 3, stack: 3 }, L.p); L.run(1.2); expect(lost(d)).toBeGreaterThan(3); const h0 = d.hp; svc.applyStatus(L.w, d, { id: 'mark', dur: 9, stack: 5 }, L.p); expect(d.stats.mods.dmgTaken).toBeCloseTo(0.6); expect(d.hp).toBe(h0);
    svc.applyStatus(L.w, L.p, { id: 'poison', dur: 9 }, d); L.cast([{ op: 'special', id: 'cleanse', at: 'self' }]); expect(has(L.p, 'poison')).toBe(false);
  });
  it('无敌、护盾、反震、致盲', () => {
    const d = L.dummy(0, 2); const strike = () => L.cast([{ op: 'melee', reach: 4, angle: 6.3, payload: pay(0.2, { gauge: 0 }) }], { ax: L.p.x, az: L.p.z, atk: 50 }, d); svc.applyStatus(L.w, L.p, { id: 'invuln', dur: 1 }); const hp = L.p.hp; strike(); expect(L.p.hp).toBe(hp); svc.clearStatus(L.w, L.p, 'invuln');
    svc.addShield(L.w, L.p, 60, 1); strike(); expect(L.p.hp).toBe(hp); expect(L.p.shield).toBeLessThan(60); L.run(1.2); expect(L.p.shield).toBe(0); svc.applyStatus(L.w, L.p, { id: 'reflect', dur: 3, power: 0.5 }); strike(); expect(lost(d)).toBeGreaterThan(0); expect(L.p.hp).toBeLessThan(hp);
  });
  it('中立与队友不受伤害，玩家间默认同队', () => { const q = L.ps[1]; q.x = L.x + 1; q.z = L.z; L.w.reindex(q); const hp = q.hp; L.cast([{ op: 'nova', radius: 5, payload: pay(3) }]); expect(q.hp).toBe(hp); q.team = 'X'; L.cast([{ op: 'nova', radius: 5, payload: pay(0.1) }]); expect(q.hp).toBeLessThan(hp); q.team = 'P'; });
});

describe('专门效果', () => {
  const sp = (id: SpecialId, o: Partial<Extract<SkillOp, { op: 'special' }>> = {}, c = {}) => L.cast([{ op: 'special', id, ...o }], c); const tested = new Set<string>();
  const T = (id: SpecialId, name: string, fn: () => void) => it(`${id} ${name}`, () => { tested.add(id); fn(); expect(ops('special').some(f => f.p.id === id)).toBe(true); });
  T('rewind', '回到过去的位置与生命', () => { L.run(1); const x = L.p.x; L.p.x += 6; L.w.reindex(L.p); L.p.hp = 5; L.run(0.5); const n = node('grass_tuft', 1, 1); n.hp = 0; sp('rewind', { dur: 1, at: 'self', radius: 6 }); expect(L.p.x).toBeCloseTo(x, 0); expect(L.p.hp).toBeGreaterThan(50); });
  T('mimic', '施放相邻两位', () => { const mk = (e: Element): CompiledSkill => ({ key: 'armor', name: 't', element: e, tags: [], cd: 1, cost: 1, cast: 0, anim: 'cast', ops: [{ op: 'nova', radius: 4, payload: pay(1) }], procs: [], atk: 50, spi: 50, lines: [] }); L.p.compiled.skills = { armor: mk('ice'), wing: mk('wind') }; const d = L.dummy(0, 2); sp('mimic', { power: 0.5 }); L.run(0.6); expect(ops('nova').length).toBe(2); expect(lost(d)).toBeGreaterThan(20); L.p.compiled.skills = {}; });
  T('devour', '吞噬低血敌人与资源', () => { const d = L.dummy(0, 4, { hp: 500 }); L.p.hp = 20; sp('devour', { power: 0.25 }); expect(d.hp).toBe(0); expect(L.p.hp).toBeGreaterThan(30); expect(L.p.buffs.some(b => b.id === 'devour')).toBe(true); L.run(0.1); const n = node('rock_wind', 0, 6); sp('devour'); expect(n.hp).toBeLessThanOrEqual(0); });
  T('rebirth', '致命伤后重生并施放', () => { const d = L.dummy(0, 2); sp('rebirth', { dur: 8, power: 0.5, ops: [{ op: 'nova', radius: 4, payload: pay(2) }] }); svc.hurt(L.w, L.p, 1e6, { src: d }); expect(L.p.hp).toBeCloseTo(L.p.stats.maxHp * 0.5, 0); expect(lost(d)).toBeGreaterThan(0); expect(has(L.p, 'rebirth')).toBe(false); });
  T('parry', '免伤并反击', () => { const d = L.dummy(0, 2), hp = L.p.hp; sp('parry', { dur: 1.5, power: 2, ops: [{ op: 'melee', reach: 4, angle: 2, payload: pay(1) }] }); L.cast([{ op: 'melee', reach: 4, angle: 6.3, payload: pay() }], {}, d); expect(L.p.hp).toBe(hp); expect(lost(d)).toBeGreaterThan(100); L.cast([{ op: 'melee', reach: 4, angle: 6.3, payload: pay(0.1) }], {}, d); expect(L.p.hp).toBeLessThan(hp); });
  T('decoy', '幻象嘲讽并在消失时施放', () => { const d = L.dummy(0, 5); sp('decoy', { count: 2, dur: 1, ops: [{ op: 'nova', radius: 5, payload: pay(1) }] }); expect(cs(L.w).summons.length).toBe(2); L.run(1.2); expect(lost(d)).toBeGreaterThan(0); expect(cs(L.w).summons.length).toBe(0); });
  T('timestop', '冻结敌人与敌方弹体', () => { const d = L.dummy(0, 5); L.cast([{ op: 'proj', count: 1, speed: 10, radius: 0.3, dist: 14, payload: pay() }], { ax: L.p.x, ay: L.p.y + 1, az: L.p.z, rot: Math.PI }, d); sp('timestop', { dur: 2, radius: 8 }); const z = cs(L.w).projs[0].z; L.run(1); expect(has(d, 'timestop')).toBe(true); expect(cs(L.w).projs[0].z).toBe(z); });
  T('bubble', '困住并提升捕捉率', () => { const d = L.dummy(0, 6); sp('bubble', { dur: 3, power: 0.25 }); expect(has(d, 'float')).toBe(true); expect(d.stats.mods.capture).toBeCloseTo(0.25); });
  T('magnet', '拉拽敌人、剥离矿脉', () => { const d = L.dummy(8, 6), n = node('ore_copper', 3, 6); sp('magnet', { radius: 12 }); L.run(1); expect(Math.hypot(d.x - L.x, d.z - L.z - 6)).toBeLessThan(5); expect(n.hp).toBeLessThan(10); });
  T('soulreap', '亡魂越多威力越高', () => { const d = L.dummy(0, 5), o = { ops: [{ op: 'nova', radius: 6, payload: pay(1, { gauge: 0 }) }] as SkillOp[], power: 0.5, radius: 14 }; sp('soulreap', o); const a = lost(d); for (let i = 0; i < 3; i++) svc.hurt(L.w, L.dummy(3 + i, 5), 1e6, { src: L.p }); d.hp = 5000; sp('soulreap', o); expect(lost(d)).toBeGreaterThan(a * 1.8); });
  T('overclock', '冷却流速提升', () => { L.p.cds.weapon = 10; sp('overclock', { at: 'self', dur: 5, power: 1 }); L.run(1); expect(L.p.cds.weapon).toBeCloseTo(8, 0); });
  T('dream', '沉睡期间伤害延后爆发', () => { const d = L.dummy(0, 5); sp('dream', { dur: 2, power: 0.2 }); expect(has(d, 'sleep')).toBe(true); expect(d.stats.mods.capture).toBeCloseTo(0.2); svc.hurt(L.w, d, 100, { src: L.p }); expect(lost(d)).toBe(0); L.run(2.3); expect(lost(d)).toBeGreaterThan(110); });
  T('portal', '踏入裂隙传送', () => { sp('portal', { dur: 8 }, { az: L.z + 12 }); L.run(1.4); expect(L.p.z).toBeGreaterThan(L.z + 9); });
  T('cleanse', '移除减益', () => { const mv = L.p.stats.mods.move ?? 0; svc.applyStatus(L.w, L.p, { id: 'slow', dur: 9 }); expect(L.p.stats.mods.move).toBeLessThan(mv); sp('cleanse', { at: 'self' }); expect(L.p.statuses.length).toBe(0); expect(L.p.stats.mods.move ?? 0).toBeCloseTo(mv, 9); });
  T('reset', '重置其他冷却', () => { L.p.cds = { weapon: 9, armor: 9, wing: 9 }; sp('reset', { power: 1 }); expect(L.p.cds).toEqual({ weapon: 9, armor: 0, wing: 0 }); });
  T('taunt', '吸引仇恨', () => { const d = L.dummy(0, 5); const q = L.ps[1]; q.x = L.x + 3; q.z = L.z; L.w.reindex(q); svc.hurt(L.w, d, 50, { src: q }); sp('taunt', { at: 'self', radius: 10, dur: 3 }); expect(brain(d).hate.has(q.id)).toBe(true); expect(brain(d).taunt?.id).toBe(L.p.id); });
  T('scan', '标记敌人', () => { const d = L.dummy(0, 8); sp('scan', { at: 'self', radius: 30, dur: 5 }); expect(has(d, 'mark')).toBe(true); });
  T('sow', '把背包里的种子撒进空地', () => { const y = L.w.terrain.height(L.x, L.z + 6), l = [0, 1, 2].map(i => addPlot(L.w, L.x - 1 + i, y, L.z + 6, L.p.pid)), seed = ITEMS.find(i => i.seed)!, bag = L.p.save.bag, old = bag[0]; bag[0] = { id: seed.id, n: 2 }; sp('sow', { radius: 5 }); expect(l.filter(e => e.crop === seed.seed!.crop).length).toBe(2); expect(bag[0]).toBeFalsy(); bag[0] = old; });
  T('revive', '救起队友；无人倒地时治疗', () => { const q = L.ps[1]; q.x = L.x + 2; q.z = L.z; L.w.reindex(q); q.hp = 0; q.downed = 20; sp('revive', { at: 'self', radius: 6, power: 0.5 }); expect(q.downed).toBeUndefined(); expect(q.hp).toBeGreaterThan(20); });
  T('sprout', '长出临时资源点', () => { sp('sprout', { arg: 'grass_tuft', count: 3, dur: 20 }); expect([...L.w.ents.values()].filter(e => e.kind === 'node').length).toBe(3); });
  T('weather', '改变天气', () => { sp('weather', { arg: 'rain', dur: 20 }); expect(L.w.weather).toBe('rain'); L.w.weather = 'clear'; });
  T('capture', '对虚弱野兽结契', () => { const d = L.dummy(0, 6, { hp: 200 }); sp('capture', { radius: 6, power: 0.2 }); expect(L.fx.some(f => f.f === 'capture') || d.dead || has(d, 'invuln')).toBe(true); });
  T('coinrain', '消耗灵玉降下钱雨', () => { const d = L.dummy(0, 6), j = L.p.save.jade = 100; sp('coinrain', { count: 10 }); L.run(2); expect(L.p.save.jade).toBeLessThan(j); expect(lost(d)).toBeGreaterThan(50); });
  T('burrow', '不可选中，结束破土', () => { const d = L.dummy(0, 2); sp('burrow', { dur: 1, ops: [{ op: 'nova', radius: 4, payload: pay(1.5) }] }); expect(has(L.p, 'invuln') && has(L.p, 'stealth')).toBe(true); L.run(1.3); expect(lost(d)).toBeGreaterThan(50); expect(has(L.p, 'invuln')).toBe(false); });
  T('swap', '交换位置', () => { const d = L.dummy(0, 7); sp('swap', { ops: [{ op: 'nova', radius: 3, payload: pay() }] }, { target: d.id }); expect(L.p.z).toBeCloseTo(L.z + 7, 1); expect(d.z).toBeCloseTo(L.z, 1); expect(lost(d)).toBeGreaterThan(0); });
  T('absorb', '吞掉敌方弹体并强化下一击', () => { const d = L.dummy(0, 6); L.cast([{ op: 'proj', count: 3, spread: 0.2, speed: 8, radius: 0.3, dist: 14, payload: pay() }], { ax: L.p.x, ay: L.p.y + 1, az: L.p.z, rot: Math.PI }, d); sp('absorb', { at: 'self', radius: 9, power: 0.2 }); expect(cs(L.w).projs.length).toBe(0); expect(uc(L.p).absorb!.mul).toBeCloseTo(1.6); });
  T('link', '分担伤害、共享治疗', () => { const q = L.ps[1]; q.x = L.x + 2; q.z = L.z; L.w.reindex(q); q.hp = q.stats.maxHp; const d = L.dummy(9, 9), hq = q.hp, hp = L.p.hp; sp('link', { at: 'self', radius: 10, dur: 5 }); svc.hurt(L.w, L.p, 40, { src: d }); expect(L.p.hp).toBeCloseTo(hp - 20, 0); expect(q.hp).toBeCloseTo(hq - 20, 0); });
  it('全部 SpecialId 均有用例', () => { expect(tested.size).toBe(27); });
});

describe('元素反应', () => {
  const ground = svc.groundFx;
  it('36 对全覆盖且 id/名称不重复', () => { expect(REACTIONS.length).toBe(36); expect(new Set(REACTIONS.map(r => r.id)).size).toBe(36); expect(new Set(REACTIONS.map(r => r.name)).size).toBe(36); for (const a of ELEMENTS) for (const b of ELEMENTS) if (a !== b) expect(reactionOf(a, b), a + b).toBeTruthy(); for (const r of REACTIONS) { expect(r.life.length).toBeGreaterThan(6); expect(Object.keys(r.world ?? {}).length).toBeGreaterThan(0); } });
  for (const r of REACTIONS) it(`${r.name}（${r.pair.join('+')}）`, () => {
    const d = L.dummy(0, 4), seen: string[] = []; L.b.game.bus.on('reaction', e => { seen.push(e.id); }); L.p.hp = 30; const n = { chop: node('tree_green', 2.6, 4), mine: node('ore_copper', -2.6, 4), reap: node('grass_tuft', 0, 6.6) }, got: Partial<Record<keyof WorldFx, number>> = {}; svc.groundFx = (w, s, x, z, q, fx, c) => { if (c?.skillId === r.id && c.key === 'reaction') for (const k in fx) got[k as keyof WorldFx] = fx[k as keyof WorldFx]; ground(w, s, x, z, q, fx, c); };
    L.cast([{ op: 'nova', at: 'aim', radius: 1, payload: pay(0, { gauge: 1 }) }], { element: r.pair[0], az: L.z + 4 }); expect(d.gauges[r.pair[0]]).toBe(1); L.cast([{ op: 'nova', at: 'aim', radius: 1, payload: pay(0, { gauge: 1 }) }], { element: r.pair[1], az: L.z + 4 }); L.run(3);
    expect(seen).toContain(r.id); expect(L.fx.some(f => f.f === 'reaction' && f.r === r.id)).toBe(true); expect(seen.filter(s => s === r.id).length).toBeLessThan(4); expect(lost(d) + (L.p.hp - 30) + L.p.shield).toBeGreaterThan(20); expect(Number.isFinite(d.hp + d.x + d.y + d.z)).toBe(true); svc.groundFx = ground;
    for (const k in r.world) { expect(got[k as keyof WorldFx], `${r.id} 应产生 ${k}`).toBeGreaterThan(0); if (k in n) { const e = n[k as keyof typeof n]; expect(e.hp, `${r.id} 应作用于 ${e.def.id}`).toBeLessThan(e.def.hp); } }
  });
  it('熔流命中矿脉直接出锭，燃烧命中树木直接出炭', () => {
    const drops = () => [...L.w.ents.values()].filter(e => e.kind === 'drop').map(e => (e as DropEnt).stack.id);
    for (const [a, b, id, want] of [['fire', 'rock', 'ore_copper', /bar/], ['fire', 'wood', 'tree_green', /coal/]] as [Element, Element, string, RegExp][]) { L.clear(); const e = node(id, 0, 6); for (const el of [a, b, a, b, a, b, a, b]) { L.cast([{ op: 'nova', at: 'aim', radius: 1.5, payload: pay(0, { gauge: 1, world: { reveal: 0.01 } }) }], { element: el }); L.run(0.6); if (e.hp <= 0) break; } expect(e.hp, id).toBeLessThanOrEqual(0); const l = drops(); expect(l.some(x => want.test(x)), `${id} -> ${l}`).toBe(true); }
  });
  it('附着抵消、同反应 0.5s 内置冷却、连锁有界', () => { const d = L.dummy(0, 4); let n = 0; L.b.game.bus.on('reaction', () => { n++; }); const both = () => { svc.applyElement(L.w, d, 'fire', 1, L.p, svc.makeCtx(L.p, 'fire')); svc.applyElement(L.w, d, 'water', 1, L.p, svc.makeCtx(L.p, 'water')); }; both(); expect(n).toBe(1); expect(d.gauges.fire).toBeUndefined(); both(); expect(n).toBe(1); L.run(0.6); d.gauges = {}; both(); expect(n).toBe(2); });
  it('异元素区域相遇反应、生活目标上也能反应', () => {
    const seen: string[] = []; L.b.game.bus.on('reaction', e => { seen.push(e.id); }); L.cast([{ op: 'zone', radius: 3, dur: 3, tick: 0.5, element: 'fire', payload: pay(0.1) }, { op: 'zone', radius: 3, dur: 3, tick: 0.5, element: 'wind', payload: pay(0.1) }]); L.run(1); expect(seen).toContain('firewhirl');
    L.clear(); seen.length = 0; const t = node('tree_ancient', 0, 5); L.cast([{ op: 'nova', at: 'aim', radius: 2, payload: pay(0.2) }], { element: 'fire', az: L.z + 5 }); L.cast([{ op: 'nova', at: 'aim', radius: 2, payload: pay(0.2) }], { element: 'wood', az: L.z + 5 }); expect(seen).toContain('burn'); L.run(0.5); expect(t.hp).toBeLessThan(18);
  });
  it('雨天挂水，火系即刻蒸腾', () => { const d = L.dummy(0, 4), seen: string[] = []; L.b.game.bus.on('reaction', e => { seen.push(e.id); }); L.w.weather = 'rain'; L.run(1.6); expect(d.gauges.water).toBeGreaterThan(0.2); L.cast([{ op: 'nova', at: 'aim', radius: 3, payload: pay(0.2) }], { element: 'fire', az: L.z + 4 }); expect(seen).toContain('steam'); L.w.weather = 'clear'; });
  it('太平时节：火陷阱不去炸菜地，水陷阱仍会浇苗；带吹拢之效的召唤兽叼回掉落', () => {
    const bed = () => { const e = addPlot(L.w, L.x, L.w.terrain.height(L.x, L.z + 4), L.z + 4, L.p.pid); e.crop = 'radish'; e.growth = 0.5; e.water = 0.2; return e; }, trap = (world: WorldFx): SkillOp => ({ op: 'trap', count: 1, radius: 1.5, arm: 0.2, dur: 20, at: 'aim', range: 20, ops: [{ op: 'nova', radius: 2, payload: pay(1, { gauge: 0, world }) }] });
    let q = bed(); L.cast([trap({ heat: 2 })], { ax: q.x, az: q.z }); L.run(3); expect(q.growth).toBeGreaterThanOrEqual(0.5); expect(ops('nova').length).toBe(0);
    L.clear(); q = bed(); L.cast([trap({ water: 0.5 })], { element: 'water', ax: q.x, az: q.z }); L.run(3); expect(q.water).toBeGreaterThan(0.5);
    const fetch = (gust: number) => { L.clear(); const d = svc.spawnDrop(L.w, L.x + 7, L.p.y, L.z, { id: 'stone', n: 1 })! as DropEnt; L.cast([{ op: 'summon', at: 'self', kind: 'beast', species: 'bonewolf', count: 1, dur: 10, interval: 0.8, reach: 2.6, ops: [{ op: 'melee', reach: 2.8, angle: 2, payload: pay(0.5, { gauge: 0, world: { reap: 1, ...(gust && { gust }) } }) }] }], { element: 'shadow' }); L.run(7); return d.dead || Math.hypot(d.x - L.p.x, d.z - L.p.z) < 4 || d.magnet !== undefined; };
    expect(fetch(0)).toBe(false); expect(fetch(1)).toBe(true);
  });
  it('冰寒冻结水面形成浮冰', () => { const w = L.w; if (w.terrain.water === null) return; let at: [number, number] | undefined; for (let i = 0; i < 4000 && !at; i++) { const a = i * 2.4, d = Math.sqrt(i) * 3; if (w.isWater(Math.sin(a) * d, Math.cos(a) * d)) at = [Math.sin(a) * d, Math.cos(a) * d]; } if (!at) return; svc.groundFx(w, L.p, at[0], at[1], 3, { chill: 1.5 }, svc.makeCtx(L.p, 'ice')); L.run(0.05); expect(w.ground(at[0], at[1])).toBeCloseTo(w.terrain.water + 0.05, 0); });
});

describe('生活作用', () => {
  it('同一技能伐木采矿收割，采尽触发 harvest', () => { const t = node('tree_green', 0, 3), o = node('ore_copper', 1.5, 3); L.cast([{ op: 'melee', reach: 4, angle: 3, payload: pay(1, { world: { chop: 20, mine: 5 } }) }], { procs: [{ on: 'harvest', ops: [{ op: 'nova', radius: 3, payload: pay(0.5) }] }] }); expect(t.hp).toBe(0); expect(o.hp).toBeLessThan(6); expect(ops('nova').length).toBeGreaterThan(0); });
  it('弹体会被大树挡下并砍伐；野兽施放不产生生活作用', () => { const t = node('tree_green', 0, 5), d = L.dummy(0, 9); L.cast([{ op: 'proj', count: 1, speed: 30, radius: 0.3, dist: 14, payload: pay(1, { world: { chop: 3 } }) }]); L.run(0.6); expect(t.hp).toBeCloseTo(6, 0); expect(lost(d)).toBe(0); L.cast([{ op: 'nova', radius: 9, payload: pay(1, { world: { chop: 9 } }) }], { key: 'ai' }, d); expect(t.hp).toBeCloseTo(6, 0); });
  it('链与追踪在没有敌人时转向资源', () => { const l = [node('grass_tuft', 0, 4), node('grass_tuft', 3, 5), node('grass_tuft', 5, 7)]; L.cast([{ op: 'chain', jumps: 4, jumpRange: 6, payload: pay(1, { world: { reap: 3 } }) }]); expect(l.every(n => n.hp <= 0)).toBe(true); });
});

describe('玩家出招', () => {
  const aim = (dx = 0, dz = 6): Aim => ({ x: L.p.x + dx, y: L.p.y, z: L.p.z + dz, rot: Math.atan2(dx, dz), pitch: 0 });
  const skill = (o: Partial<CompiledSkill> = {}): CompiledSkill => ({ key: 'weapon', name: '试剑', element: 'fire', tags: [], cd: 5, cost: 20, cast: 0.1, anim: 'slash', ops: [{ op: 'nova', radius: 4, payload: pay(1, { gauge: 0 }) }], procs: [], atk: 50, spi: 50, lines: [], ...o });
  beforeEach(() => { L.b.game.save.tech = [...L.b.game.save.tech]; svc.recompile(L.p); L.p.compiled.skills = { weapon: skill() }; uc(L.p).busy = 0; uc(L.p).queue = undefined; L.p.ramp = {}; uc(L.p).icd.clear(); });
  it('冷却/灵力/前摇/事件', () => { const d = L.dummy(0, 2); let n = 0; L.b.game.bus.on('cast', e => { if (e.key === 'weapon') n++; }); L.b.cmd({ c: 'cast', key: 'weapon', aim: aim() }); expect(L.p.sp).toBe(80); expect(lost(d)).toBe(0); L.run(0.2); expect(lost(d)).toBeGreaterThan(20); expect(n).toBe(1); expect(svc.castSkill(L.w, L.p, 'weapon', aim())).toBe(false); L.p.cds = {}; L.p.sp = 5; expect(svc.castSkill(L.w, L.p, 'weapon', aim())).toBe(false); });
  it('控制打断并退还灵力；倒地/未装备/非法瞄准不能施放', () => {
    const d = L.dummy(0, 2); L.p.compiled.skills.weapon = skill({ cast: 0.6 }); expect(svc.castSkill(L.w, L.p, 'weapon', aim())).toBe(true); L.run(0.2); svc.applyStatus(L.w, L.p, { id: 'stun', dur: 1 }, d); L.run(0.6); expect(lost(d)).toBe(0); expect(L.p.sp).toBeGreaterThan(95); expect(L.p.cds.weapon).toBeLessThan(2); expect(svc.castSkill(L.w, L.p, 'armor', aim())).toBe(false);
    L.p.statuses = []; L.p.cds = {}; expect(svc.castSkill(L.w, L.p, 'weapon', { ...aim(), x: NaN })).toBe(false); L.p.downed = 9; expect(svc.castSkill(L.w, L.p, 'weapon', aim())).toBe(false); L.p.downed = undefined;
  });
  it('ramp / hpCost / refund / prism / 预输入', () => {
    const d = L.dummy(0, 2); L.p.compiled.skills.weapon = skill({ cast: 0, cd: 0.3, cost: 0, ramp: { per: 0.5, max: 2 }, hpCost: 0.1, prism: true }); const hits: number[] = [], els = new Set<string>(); for (let i = 0; i < 4; i++) { const h = d.hp, my = L.p.hp; L.p.cds = {}; expect(svc.castSkill(L.w, L.p, 'weapon', aim())).toBe(true); hits.push(h - d.hp); expect(L.p.hp).toBeLessThan(my); els.add(ops('nova').at(-1)!.el); L.run(0.5); }
    expect(hits[2]).toBeGreaterThan(hits[0] * 1.5); expect(els.size).toBe(4); L.p.compiled.skills.weapon = skill({ cast: 0, refund: 1 }); L.p.cds = {}; L.p.sp = 100; svc.castSkill(L.w, L.p, 'weapon', aim()); expect(L.p.cds.weapon).toBeLessThanOrEqual(0.3); expect(L.p.sp).toBe(100); expect(svc.castSkill(L.w, L.p, 'weapon', aim())).toBe(false); const h = d.hp; L.run(0.5); expect(d.hp).toBeLessThan(h);
  });
  it('普攻连段推进、频率受 dur 限制、命中积攒真气', () => { const d = L.dummy(0, 1.6); L.p.compiled.ult = { lead: 'dummy', slot: 'weapon', name: '试', desc: '', start: [], atk: 80, spi: 80, dur: 15, stats: {} }; let n = 0; const seen = new Set<number>(); for (let i = 0; i < 60; i++) { L.b.cmd({ c: 'attack', aim: aim(0, 1.6) }); L.run(0.05); } for (const f of L.fx) if (f.f === 'cast' && f.key === 'attack') { n++; seen.add(f.i ?? 0); } expect(n).toBeGreaterThan(6); expect(n).toBeLessThan(22); expect(seen.size).toBeGreaterThan(2); expect(lost(d)).toBeGreaterThan(8); expect(L.p.ult).toBeGreaterThan(3); });
  it('闪避：耗体力、无敌、位移、冷却', () => { const z = L.p.z; L.b.cmd({ c: 'dodge', rot: 0 }); expect(L.p.stamina).toBe(100 - DODGE_COST); expect(has(L.p, 'invuln')).toBe(true); L.b.cmd({ c: 'dodge', rot: 0 }); expect(L.p.stamina).toBe(100 - DODGE_COST); L.run(0.4); expect(L.p.z - z).toBeGreaterThan(4); L.run(3); expect(L.p.stamina).toBeCloseTo(100 * (1 + (L.p.stats.mods.stamina ?? 0)), 6); L.p.stamina = 3; L.b.cmd({ c: 'dodge', rot: 0 }); expect(L.p.stamina).toBe(3); });
  it('换世界/断线清理：延迟、跟随、召唤全部收回', () => { L.cast([{ op: 'orbit', count: 3, radius: 2, dur: 9, speed: 4, payload: pay() }, { op: 'summon', kind: 'totem', count: 2, dur: 30, interval: 1, reach: 9, ops: [] }, { op: 'nova', radius: 3, delay: 1, payload: pay() }]); L.run(0.1); L.b.game.bus.emit('leaveWorld', { p: L.p, w: L.w }); L.run(0.1); const c = cs(L.w); expect(c.orbits.length + c.summons.length + c.delays.length).toBe(0); });
});

describe('野兽招式的命中保证', () => {
  const ai = (d: BeastEnt, l: SkillOp[]) => svc.castOps(L.w, d, l, svc.makeCtx(d, 'fire', { key: 'ai', atk: 20, ax: L.p.x, ay: L.p.y, az: L.p.z, target: L.p.id, rot: Math.PI }));
  it('巨型/悬浮单位的光束与环形弹不会从头顶飞过', () => { for (const o of [{ op: 'beam', at: 'self', length: 16, width: 1.5, dur: 1, tick: 0.2, follow: true, payload: pay(0.5) }, { op: 'proj', at: 'self', pattern: 'ring', count: 8, speed: 14, radius: 0.5, dist: 16, payload: pay(0.5) }] as SkillOp[]) { L.clear(); const d = L.dummy(0, 8, { height: 8, radius: 2.5 }), hp = L.p.hp; d.y += 2; d.rot = Math.PI; ai(d, [o]); L.run(1.2); expect(L.p.hp, o.op).toBeLessThan(hp); } });
  it('扑击/瞬移/遁地贴近目标，不会越过', () => { const nova: SkillOp = { op: 'nova', at: 'self', radius: 2.2, payload: pay(0.5) }; for (const [o, dist] of [[{ op: 'dash', dist: 9, time: 0.3, onEnd: [nova] }, 3], [{ op: 'blink', dist: 10, onEnd: [nova] }, 4], [{ op: 'special', id: 'burrow', at: 'self', dur: 1, ops: [nova] }, 8]] as [SkillOp, number][]) { L.clear(); const d = L.dummy(0, dist), hp = L.p.hp; d.rot = Math.PI; ai(d, [o]); L.run(1.4); expect(L.p.hp, o.op).toBeLessThan(hp); } });
});

describe('稳定性', () => {
  it('互相触发的 proc 不会死循环', () => { for (let i = 0; i < 12; i++) L.dummy((i % 4) - 1.5, 2 + Math.floor(i / 4)); const nova: SkillOp = { op: 'nova', radius: 6, payload: pay(0.1, { crit: 1 }) }; const procs = (['hit', 'crit', 'kill', 'reaction', 'cast', 'hurt'] as const).flatMap(on => [{ on, icd: 0, ops: [nova, { op: 'chain', jumps: 5, jumpRange: 6, payload: pay(0.1) } as SkillOp] }, { on, icd: 0, ops: [nova] }]); L.p.buffs.push({ id: 'loop', name: '', left: 99, procs }); const t = performance.now(); L.cast([nova], { procs }); L.run(1); expect(performance.now() - t).toBeLessThan(3000); });
  it('数量上限丢弃最旧', () => { for (let i = 0; i < 40; i++) L.cast([{ op: 'proj', pattern: 'ring', count: 30, speed: 1, radius: 0.1, dist: 90, payload: pay() }, ...Array.from({ length: 8 }, () => ({ op: 'zone', radius: 1, dur: 60, tick: 5, payload: pay(0) }) as SkillOp), { op: 'summon', kind: 'totem', count: 8, dur: 60, interval: 9, reach: 1, ops: [] }]); const c = cs(L.w); expect(c.projs.length).toBeLessThanOrEqual(MAX_PROJ); expect(c.zones.length).toBeLessThanOrEqual(MAX_ZONE); expect(c.summons.length).toBeLessThanOrEqual(MAX_SUMMON); L.run(0.2); });
  it('极端参数不产生 NaN', () => { const d = L.dummy(0, 0.0); L.cast([{ op: 'nova', radius: 0, payload: pay(1, { knock: 3 }) }, { op: 'proj', count: 0, speed: 0, radius: 0, dist: 0, payload: pay() }, { op: 'zone', radius: 3, dur: 0, tick: 0, pull: 2, payload: pay() }, { op: 'dash', dist: 0, time: 0 }, { op: 'blink', dist: 0 }, { op: 'beam', length: 0, width: 0, dur: 0, tick: 0, payload: pay() }, { op: 'orbit', count: 0, radius: 0, dur: 0, speed: 0, payload: pay() }], { ax: L.p.x, az: L.p.z }); L.run(1); for (const u of [d, L.p]) expect([u.x, u.y, u.z, u.hp].every(Number.isFinite)).toBe(true); });
  // 目标 tick < 8ms 以打包后的代码为准（实测均值约 4ms）；vitest 的模块包装会让同一负载慢一倍以上，这里只防数量级退化
  it('性能：10 人混战 + 120 单位 + 1500 静态实体，每秒全员同时施放（回归守卫）', () => {
    const B = lab(10, 7), w = B.w; for (let i = 0; i < 120; i++) B.dummy(Math.sin(i * 2.4) * Math.sqrt(i) * 3, Math.cos(i * 2.4) * Math.sqrt(i) * 3, { hp: 1e9 }); for (let i = 0; i < 1500; i++) { const a = i * 2.4, d = 6 + Math.sqrt(i) * 2.6; svc.spawnNode(w, i % 3 ? 'grass_tuft' : 'tree_ancient', B.x + Math.sin(a) * d, B.z + Math.cos(a) * d, { slot: 20000 + i }); }
    const kit: SkillOp[] = [{ op: 'proj', count: 7, spread: 1.2, speed: 24, radius: 0.4, dist: 18, pierce: 3, homing: 3, payload: pay(0.5), onHit: [{ op: 'nova', radius: 2.5, payload: pay(0.3) }] }, { op: 'zone', radius: 4, dur: 5, tick: 0.5, payload: pay(0.2) }, { op: 'orbit', count: 4, radius: 2.5, dur: 5, speed: 4, payload: pay(0.2) }, { op: 'summon', kind: 'totem', count: 1, dur: 6, interval: 1, reach: 12, ops: [{ op: 'chain', jumps: 4, jumpRange: 6, payload: pay(0.3) }] }];
    B.run(1); const T: number[] = []; for (let i = 0; i < 400; i++) { if (i % 20 === 0) B.ps.forEach((p, k) => { p.hp = p.stats.maxHp; B.cast(kit, { element: ELEMENTS[(i / 20 + k) % 9], ax: p.x + Math.sin(k) * 8, az: p.z + Math.cos(k) * 8, rot: k }, p); }); const t = process.cpuUsage(); w.tick(0.05); const u = process.cpuUsage(t); if (i >= 60) T.push((u.user + u.system) / 1000); }      // CPU 时间，去掉 3 秒预热，不受同机其他进程影响
    T.sort((a, b) => a - b); const avg = T.reduce((a, b) => a + b, 0) / T.length; console.log(`tick 均值 ${avg.toFixed(2)}ms p95 ${T[Math.floor(T.length * 0.95)].toFixed(2)}ms 最大 ${T[T.length - 1].toFixed(2)}ms`); expect(avg).toBeLessThan(20);
  }, 60000);
});
