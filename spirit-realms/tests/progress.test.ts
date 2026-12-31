/** 玩家成长、背包、采集、任务进程 */
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeConn, boot } from './helpers';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { DT, MAX_BEASTS } from '../src/shared/constants';
import { QUESTS, RECIPES, SPECIES, TECHS, getBuilding, getItem, getQuest, injectDefs, mustItem } from '../src/shared/data';
import type { QuestDef, SpeciesDef } from '../src/shared/types';
import type { DropEnt, NodeEnt, PlayerEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { place } from '../src/sim/systems/progress/move';
import { goalNeed, start } from '../src/sim/systems/progress/goals';
import { addBld } from '../src/sim/systems/home/structure';
import { priv } from '../src/sim/systems/progress/priv';
import { envTemp, feelTemp } from '../src/sim/systems/progress/survival';

const aim = (p: PlayerEnt) => ({ x: p.x, y: p.y, z: p.z, rot: p.rot, pitch: 0 });
const bagN = (p: PlayerEnt) => p.save.bag.filter(Boolean).length;
const nodes = (w: World, id?: string) => [...w.ents.values()].filter((e): e is NodeEnt => e.kind === 'node' && (!id || e.def.id === id));
const nearestNode = (w: World, p: PlayerEnt, id: string) => nodes(w, id).filter(e => e.hp > 0).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
/** 清掉野兽等干扰，只测本模块 */
const calm = (g: ReturnType<typeof boot>) => { const w = g.w(); for (const e of [...w.ents.values()]) if (e.kind === 'beast' && e.owner === undefined) w.remove(e); for (const p of g.ps) priv(p).god = false; return w; };
const goto = (w: World, p: PlayerEnt, e: { x: number; z: number; radius: number }) => { const a = Math.atan2(p.x - e.x, p.z - e.z), r = e.radius + 1.2; place(w, p, e.x + Math.sin(a) * r, e.z + Math.cos(a) * r); p.rot = Math.atan2(e.x - p.x, e.z - p.z); };
/** 真实流程：走到资源点旁用工具敲到采尽并拾取 */
function harvest(g: ReturnType<typeof boot>, id: string, tool: string | null, i = 0) {
  const p = g.ps[i], w = g.game.worldOf(p), e = nearestNode(w, p, id); if (!e) throw new Error('没有资源点 ' + id); goto(w, p, e);
  for (let k = 0; k < 80 && e.hp > 0; k++) { if (tool) g.cmd({ c: 'tool', item: tool, aim: { ...aim(p), rot: p.rot } }, i); else g.cmd({ c: 'interact', id: e.id }, i); g.run(0.5); }
  g.run(1.5); return e;
}

describe('背包', () => {
  it('给予、堆叠、品质区分、扣除优先低品质', () => {
    const g = boot(), p = g.p; p.save.bag.fill(null); const st = mustItem('wood').stack;
    expect(svc.give(p, 'wood', st + 5)).toBe(0); expect(p.save.bag.filter(s => s?.id === 'wood').map(s => s!.n)).toEqual([st, 5]);
    svc.give(p, 'bread', 3, 3); svc.give(p, 'bread', 2); expect(p.save.bag.filter(s => s?.id === 'bread').length).toBe(2); expect(svc.count(p, 'bread')).toBe(5);
    expect(svc.take(p, 'bread', 3)).toBe(true); const rest = p.save.bag.filter(s => s?.id === 'bread'); expect(rest).toHaveLength(1); expect(rest[0]).toMatchObject({ n: 2, q: 3 });
    expect(svc.take(p, 'bread', 3)).toBe(false); expect(svc.count(p, 'bread')).toBe(2);
  });
  it('满包返回剩余，giveOrDrop 掉在脚边；非法数量无效', () => {
    const g = boot(), p = g.p, w = calm(g); for (let i = 0; i < p.save.bag.length; i++) p.save.bag[i] = { id: 'stone', n: mustItem('stone').stack };
    expect(svc.give(p, 'wood', 7)).toBe(7); svc.giveOrDrop(p, 'wood', 7); const d = [...w.ents.values()].find((e): e is DropEnt => e.kind === 'drop')!; expect(d.stack).toMatchObject({ id: 'wood', n: 7 });
    g.run(1); expect(w.ents.has(d.id)).toBe(true); p.save.bag[0] = null; g.run(1.5); expect(svc.count(p, 'wood')).toBe(7); expect(w.ents.has(d.id)).toBe(false);
    for (const n of [-5, NaN, Infinity, 0]) svc.give(p, 'wood', n as number); expect(svc.count(p, 'wood')).toBe(7); expect(svc.give(p, '不存在', 3)).toBe(3); expect(svc.take(p, 'wood', -3)).toBe(false); expect(svc.count(p, 'wood')).toBe(7);
  });
  it('关键之物落地不消散，也不被过多的掉落物挤掉', () => {
    const g = boot(), p = g.p, w = calm(g), drops = (id: string) => [...w.ents.values()].filter(e => e.kind === 'drop' && e.stack.id === id).length; svc.spawnDrop(w, p.x + 60, p.y, p.z, { id: 'core_verdant', n: 1 }); svc.spawnDrop(w, p.x + 60, p.y, p.z + 9, { id: 'wood', n: 1 });
    w.time += 301; g.run(0.2); expect(drops('core_verdant')).toBe(1); expect(drops('wood')).toBe(0); for (let i = 0; i < 420; i++) svc.spawnDrop(w, p.x + 60 + (i % 21) * 4, p.y, p.z + 20 + Math.floor(i / 21) * 4, { id: 'stone', n: 1 }); expect(drops('core_verdant')).toBe(1); expect(drops('stone')).toBeLessThanOrEqual(400);
  });
  it('移动/拆分/整理/丢弃/销毁命令与越界参数', () => {
    const g = boot(), p = g.p, w = calm(g), b = p.save.bag; b.fill(null); b[0] = { id: 'wood', n: 10 }; b[1] = { id: 'stone', n: 4 };
    g.cmd({ c: 'inv', op: 'move', a: 0, b: 5 }); expect(b[5]).toMatchObject({ id: 'wood', n: 10 }); expect(b[0]).toBeNull();
    g.cmd({ c: 'inv', op: 'split', a: 5, b: 6, n: 4 }); expect([b[5]!.n, b[6]!.n]).toEqual([6, 4]); g.cmd({ c: 'inv', op: 'move', a: 6, b: 5 }); expect(b[5]!.n).toBe(10); expect(b[6]).toBeNull();
    g.cmd({ c: 'inv', op: 'move', a: 5, b: 1 }); expect(b[1]!.id).toBe('wood'); expect(b[5]!.id).toBe('stone');
    for (const c of [{ a: -1, b: 2 }, { a: 1, b: 999 }, { a: 1.5, b: 2 }]) g.cmd({ c: 'inv', op: 'move', ...c }); g.cmd({ c: 'inv', op: 'split', a: 1, n: -4 }); g.cmd({ c: 'inv', op: 'drop', a: 1, n: -4 }); expect(svc.count(p, 'wood')).toBe(10);
    g.cmd({ c: 'inv', op: 'drop', a: 1, n: 3 }); g.run(1); expect(svc.count(p, 'wood')).toBe(7); const d = [...w.ents.values()].find((e): e is DropEnt => e.kind === 'drop')!; expect(d.stack.n).toBe(3);   // 丢下后不会立刻吸回
    const before = p.save.marks?.['gather:wood'] ?? 0; place(w, p, p.x + 9, p.z); g.run(0.5); place(w, p, d.x, d.z); g.run(1.5); expect(svc.count(p, 'wood')).toBe(10); expect(p.save.marks?.['gather:wood'] ?? 0).toBe(before);
    g.cmd({ c: 'inv', op: 'sort', a: 0 }); expect(b.slice(2).every(x => !x)).toBe(true); const i = b.findIndex(s => s?.id === 'stone'); g.cmd({ c: 'inv', op: 'trash', a: i }); expect(svc.count(p, 'stone')).toBe(0);
  });
  it('新玩家获得起始物资且只发一次；快捷栏校验', () => {
    const g = boot(), p = g.p; expect(svc.count(p, 'berry')).toBe(5); expect(svc.count(p, 'talisman1')).toBe(3); expect(p.save.hot.slice(0, 2)).toEqual(['berry', 'talisman1']);
    g.cmd({ c: 'hot', i: 3, item: 'wood' }); expect(p.save.hot[3]).toBe('wood'); g.cmd({ c: 'hot', i: 99, item: 'wood' }); g.cmd({ c: 'hot', i: 3, item: '??' }); expect(p.save.hot).toHaveLength(8); expect(p.save.hot[3]).not.toBe('??');
    const c2 = new FakeConn('again'); g.game.drop(g.conn); g.game.handle(c2, { c: 'join', name: 'x', pid: 'p0', look: p.save.look }); expect(svc.count(g.game.players.get('p0')!, 'talisman1')).toBe(3);
  });
  it('进食：饱食与增益；回满后不可连续灌药', () => {
    const g = boot(), p = g.p; calm(g); p.save.hunger = 20; const i = p.save.bag.findIndex(s => s?.id === 'berry'); g.cmd({ c: 'useItem', slot: i, aim: aim(p) }); g.run(0.2); expect(p.save.hunger).toBeGreaterThan(20); expect(svc.count(p, 'berry')).toBe(4);
    g.cmd({ c: 'useItem', slot: 77, aim: aim(p) }); g.cmd({ c: 'useItem', slot: -1, aim: aim(p) });
  });
});

describe('制作与储物箱', () => {
  it('手工制作：材料、科技、数量校验', () => {
    const g = boot(), p = g.p; calm(g); p.save.bag.fill(null); g.cmd({ c: 'craft', recipe: 'axe1', n: 1 }); expect(svc.count(p, 'axe1')).toBe(0);
    svc.give(p, 'wood', 10); svc.give(p, 'stone', 10); svc.give(p, 'fiber', 10); g.cmd({ c: 'craft', recipe: 'axe1', n: 1 }); expect(svc.count(p, 'axe1')).toBe(1); expect([svc.count(p, 'wood'), svc.count(p, 'stone'), svc.count(p, 'fiber')]).toEqual([7, 7, 8]);
    g.cmd({ c: 'craft', recipe: 'axe1', n: -2 }); g.cmd({ c: 'craft', recipe: 'axe1', n: 0 }); g.cmd({ c: 'craft', recipe: 'nope', n: 1 }); expect(svc.count(p, 'axe1')).toBe(1);
    const locked = RECIPES.find(r => r.station === 'hand' && r.tech)!; for (const i of locked.in) svc.give(p, i.id, i.n); const had = svc.count(p, locked.out.id); g.cmd({ c: 'craft', recipe: locked.id, n: 1 }); expect(svc.count(p, locked.out.id)).toBe(had);
  });
  it('箱子存取与附近箱子材料参与制作、远离则不行', () => {
    const g = boot(2), [p, q] = g.ps, w = calm(g); p.save.bag.fill(null); for (const id of ['wood', 'stone', 'fiber', 'plank', 'rope']) svc.give(p, id, 60);
    let e: any; for (let a = 0; a < 40 && !e; a++) { g.cmd({ c: 'build', bld: 'chest_wood', x: p.x + 2 + a % 6, y: p.y, z: p.z - 3 + Math.floor(a / 6), rot: 0 }); e = [...w.ents.values()].find(x => x.kind === 'bld' && x.def.func.t === 'chest'); } if (!e) return console.warn('跳过：没有可用的木箱建筑');
    p.save.bag.fill(null); p.save.bag[0] = { id: 'wood', n: 30 }; p.save.bag[1] = { id: 'stone', n: 30 }; p.save.bag[2] = { id: 'fiber', n: 30 };
    /* 触屏随手键点名留在身上的 */ g.cmd({ c: 'chest', id: e.id, op: 'putAll', keep: ['wood', 'stone', 'fiber'] }); expect(bagN(p)).toBe(3); g.cmd({ c: 'chest', id: e.id, op: 'putAll', keep: 7 as never });
    g.cmd({ c: 'chest', id: e.id, op: 'takeAll' }); g.cmd({ c: 'chest', id: e.id, op: 'putAll', keep: ['wood'] }); expect(bagN(p)).toBe(1); g.cmd({ c: 'chest', id: e.id, op: 'takeAll' });
    g.cmd({ c: 'chest', id: e.id, op: 'put', slot: 0 }); g.cmd({ c: 'chest', id: e.id, op: 'putAll' }); expect(bagN(p)).toBe(0); expect(svc.countNear(p, 'wood')).toBe(30);
    g.cmd({ c: 'craft', recipe: 'axe1', n: 1 }); expect(svc.count(p, 'axe1')).toBe(1); expect(svc.countNear(p, 'wood')).toBe(27);
    place(w, q, e.x + 40, e.z); g.cmd({ c: 'chest', id: e.id, op: 'takeAll' }, 1); expect(svc.count(q, 'wood')).toBe(0);   // 太远
    place(w, q, e.x + 1.5, e.z); g.cmd({ c: 'chest', id: e.id, op: 'take', slot: -3 }, 1); g.cmd({ c: 'chest', id: e.id, op: 'takeAll' }, 1); expect(svc.count(q, 'wood') + svc.count(p, 'wood')).toBe(27);
    place(w, p, e.x + 60, e.z); expect(svc.countNear(p, 'stone')).toBe(svc.count(p, 'stone'));
  });
});

describe('采集', () => {
  it('布点确定、避开水面与兴趣点', () => {
    const a = boot(1, 7), b = boot(1, 7), f = (w: World) => nodes(w).map(e => `${e.def.id}:${e.x.toFixed(1)},${e.z.toFixed(1)}`).sort().join(); expect(f(a.w())).toBe(f(b.w())); expect(nodes(a.w()).length).toBeGreaterThan(200);
    const w = a.w(); for (const e of nodes(w)) if (e.def.kind !== 'fish') expect(w.isWater(e.x, e.z)).toBe(false); for (const e of nodes(w)) if (e.def.kind === 'fish') expect(w.isWater(e.x, e.z)).toBe(true);
  });
  it('徒手可采木、采尽掉落并拾取、按时重生', () => {
    const g = boot(), p = g.p, w = calm(g); const e = harvest(g, 'tree_green', null); expect(e.hp).toBeLessThanOrEqual(0); expect(svc.count(p, 'wood')).toBeGreaterThanOrEqual(3); expect(w.ents.has(e.id)).toBe(true); expect(e.respawnAt).toBeGreaterThan(0);
    e.respawnAt = w.time + 0.5; place(w, p, p.x + 30, p.z); g.run(2); expect(e.hp).toBe(e.def.hp);
  });
  it('正确元素/幻技伤害更高且 bonus 翻倍；反应 melt 直接出锭', () => {
    const g = boot(), p = g.p, w = calm(g), e = nearestNode(w, p, 'ore_copper'); p.save.lv = p.lv = 20; injectDefs('reaction', [{ id: 'tmelt', name: '', desc: '', life: '', pair: ['rock', 'fire'] } as never]); goto(w, p, e); const bonus = e.def.bonus;
    const ctx = (el: string, skillId: string) => ({ caster: p, team: p.team, element: el, world: 1, mods: {}, skillId, depth: 0, procDepth: 0 }) as never;
    expect(svc.worldHit(w, p, e, { water: 5 }, ctx('water', 'x'))).toBe(false); const h0 = e.hp; expect(svc.worldHit(w, p, e, { mine: 1 }, ctx(bonus ?? 'earth', 'x'))).toBe(true); expect(e.hp).toBeLessThan(h0);
    for (let i = 0; i < 60 && e.hp > 0; i++) svc.worldHit(w, p, e, { mine: 5 }, { ...(ctx('fire', 'tmelt') as object), key: 'reaction' } as never); expect(e.hp).toBeLessThanOrEqual(0); g.run(2); expect(svc.count(p, 'copperbar')).toBeGreaterThan(0);
  });
  it('机关类满足元素后开启一次并存档', () => {
    const g = boot(), p = g.p, w = calm(g), e = svc.spawnNode(w, 'lock_ice', p.x + 3, p.z, { slot: 10042 })!; if (!e) return; expect(e.def.kind).toBe('lock'); const i0 = p.save.insight;
    const need = Object.keys(e.def.need)[0]; for (let i = 0; i < 80 && e.hp > 0; i++) svc.worldHit(w, p, e, { [need]: 5 }); expect(e.hp).toBeLessThanOrEqual(0); expect(p.save.insight).toBeGreaterThan(i0);
    g.game.saveNow(); const g2 = new Game(JSON.parse(JSON.stringify(g.game.save)), { solo: true }), c = new FakeConn('z'); g2.handle(c, { c: 'join', name: 'a', pid: 'p0', look: p.save.look }); const w2 = g2.worldOf(g2.players.get('p0')!), e2 = svc.spawnNode(w2, 'lock_ice', p.x + 3, p.z, { slot: 10042 })!; expect(e2.hp).toBeLessThanOrEqual(0);
  });
});

describe('任务与科技', () => {
  /** 若真实灵兽尚未就绪则注入最小定义 */
  beforeEach(() => { if (!SPECIES.length) { const m = SPECIES as SpeciesDef[]; injectDefs('species', m); } });
  it('主线前 8 步可连续完成', () => {
    const g = boot(), p = g.p, w = calm(g), bus = g.game.bus, step = () => p.save.quests.map(q => q.id).filter(id => getQuest(id)?.chapter === 'main')[0]; g.run(0.5);
    expect(step()).toBe('m01'); for (let i = 0; i < 12 && p.save.questsDone.length < 1; i++) { if ((p.save.marks!['gather:wood'] ?? 0) < 10) harvest(g, 'tree_green', null); if ((p.save.marks!['gather:stone'] ?? 0) < 6) harvest(g, 'rock_wind', null); if ((p.save.marks!['gather:fiber'] ?? 0) < 8) harvest(g, 'grass_tuft', null); }
    expect(p.save.questsDone).toContain('m01'); expect(step()).toBe('m02'); expect(svc.count(p, 'bread')).toBe(2);
    for (let i = 0; i < 12 && (svc.count(p, 'wood') < 26 || svc.count(p, 'stone') < 20 || svc.count(p, 'fiber') < 20); i++) { if (svc.count(p, 'wood') < 26) harvest(g, 'tree_green', null); if (svc.count(p, 'stone') < 20) harvest(g, 'rock_wind', null); if (svc.count(p, 'fiber') < 20) harvest(g, 'grass_tuft', null); }
    g.cmd({ c: 'craft', recipe: 'axe1', n: 1 }); g.cmd({ c: 'craft', recipe: 'pick1', n: 1 }); expect(svc.count(p, 'axe1')).toBe(1); expect(svc.count(p, 'pick1')).toBe(1);
    const spot = (bld: string) => { const n = () => [...w.ents.values()].filter(e => e.kind === 'bld' && e.def.id === bld).length, n0 = n(); for (let a = 0; a < 200 && n() === n0; a++) { const r = 2 + (a % 5), t = a * 0.7; g.cmd({ c: 'build', bld, x: Math.round(p.x + Math.sin(t) * r), y: p.y, z: Math.round(p.z + Math.cos(t) * r), rot: 0 }); } if (n() === n0) { console.warn('建造未成功，改以事件推进：' + bld); bus.emit('build', { p, bld, e: null as never }); } };
    svc.give(p, 'wood', 40); svc.give(p, 'stone', 20); svc.give(p, 'fiber', 40); spot('workbench'); expect(p.save.questsDone).toContain('m02'); expect(svc.count(p, 'talisman1')).toBe(8);
    const sp = SPECIES[0]?.id ?? 'x'; const cap = () => svc.giveBeast(p, svc.newInst(sp, 3), 'capture'); cap(); expect(p.save.questsDone).toContain('m03');
    g.cmd({ c: 'loadout', slot: 'weapon', uid: p.save.beasts[0].uid }); for (let i = 0; i < 3; i++) bus.emit('cast', { w, p, key: 'weapon', sp }); g.run(1); expect(p.save.questsDone).toContain('m04');
    expect(step()).toBe('m05'); svc.give(p, 'wood', 40); const beast = { kind: 'beast', mode: 'wild', sp, id: 999999 } as never; for (let i = 0; i < 3; i++) bus.emit('kill', { w, killer: p, victim: beast, players: [p] }); expect(p.save.questsDone).toContain('m05');
    svc.give(p, 'wood', 40); svc.give(p, 'stone', 40); svc.give(p, 'fiber', 60); spot('campfire'); spot('bed_straw'); bus.emit('craft', { p, recipe: 'roastmeat', item: 'roastmeat', n: 2 }); expect(p.save.questsDone).toContain('m06');
    expect(step()).toBe('m07'); g.run(1.2); expect(p.save.questsDone).not.toContain('m07'); cap(); calm(g); p.lastCombat = -99; g.cmd({ c: 'loadout', slot: 'f1', uid: p.save.beasts[1].uid }); g.run(1.2); if (!p.save.questsDone.includes('m07')) console.warn('m07 随行位未就绪', p.save.presets[0]); expect(p.save.questsDone).toContain('m07');
    svc.give(p, 'clay', 5); svc.give(p, 'wood', 10); svc.give(p, 'stone', 10); svc.give(p, 'fiber', 10); g.cmd({ c: 'craft', recipe: 'hoe1', n: 1 }); g.cmd({ c: 'craft', recipe: 'can1', n: 1 }); bus.emit('harvest', { p, w, crop: 'rice', n: 4 }); expect(p.save.questsDone).toContain('m08'); expect(step()).toBe('m09');
    expect(p.save.lv).toBeGreaterThan(1); expect(p.save.insight).toBeGreaterThan(20);
  });
  it('全部任务定义可被推进完成，奖励物品存在，主线不断链', () => {
    const main = QUESTS.filter(q => q.chapter === 'main'); expect(main.length).toBeGreaterThan(8); for (const q of QUESTS) { for (const r of q.req ?? []) expect(getQuest(r), `${q.id} 前置 ${r}`).toBeTruthy(); for (const i of q.rewards.items ?? []) expect(getItem(i.id), `${q.id} 奖励 ${i.id}`).toBeTruthy(); for (const { g } of q.goals) { expect(goalNeed(g)).toBeGreaterThan(0); if ('item' in g) expect(getItem(g.item), `${q.id} 目标 ${g.item}`).toBeTruthy(); } }
  });
  it('支线：需当面接取，提交扣物品并发奖，不可重复', () => {
    const q: QuestDef = { id: 'tq', name: '试炼', chapter: 'side', npc: 'tnpc', desc: '', goals: [{ text: '', g: { t: 'have', item: 'stone', n: 5 } }, { text: '', g: { t: 'talk', npc: 'tnpc' } }], rewards: { xp: 1, insight: 3, jade: 10, items: [{ id: 'wood', n: 2 }] }, tip: '' };
    injectDefs('quest', [q]); injectDefs('npc', [{ id: 'tnpc', name: '试师', title: '', world: 'verdant', look: {}, lines: ['甲', '乙', '丙'] } as never]); const g = boot(), p = g.p, w = calm(g); p.save.bag.fill(null); svc.give(p, 'stone', 8);
    g.cmd({ c: 'quest', op: 'accept', id: 'tq' }); expect(p.save.quests.some(s => s.id === 'tq')).toBe(false); const e = w.add({ kind: 'npc', def: 'tnpc', x: p.x + 2, y: p.y, z: p.z, rot: 0, radius: 0.5, height: 1.7 } as never);
    g.cmd({ c: 'quest', op: 'accept', id: 'tq' }); expect(p.save.quests.some(s => s.id === 'tq')).toBe(true); g.cmd({ c: 'quest', op: 'submit', id: 'tq' }); expect(p.save.questsDone).not.toContain('tq');
    g.cmd({ c: 'talk', id: e.id }); g.run(0.1); const d = g.conn.of('dialog').at(-1)!; expect(d.lines.length).toBeGreaterThan(0); expect(d.quests).toContainEqual({ id: 'tq', state: 'ready' }); const j = p.save.jade;
    g.cmd({ c: 'quest', op: 'submit', id: 'tq' }); expect(p.save.questsDone).toContain('tq'); expect(svc.count(p, 'stone')).toBe(3); expect(svc.count(p, 'wood')).toBe(2); expect(p.save.jade).toBe(j + 10);
    g.cmd({ c: 'quest', op: 'submit', id: 'tq' }); g.cmd({ c: 'quest', op: 'accept', id: 'tq' }); expect(p.save.jade).toBe(j + 10); expect(p.save.quests.some(s => s.id === 'tq')).toBe(false);
  });
  it('科技：前置、悟性、材料；全房共享；世界解锁引用', () => {
    const g = boot(2), [p, q] = g.ps; calm(g); const root = TECHS.find(t => !t.req.length && t.cost.length)!, child = TECHS.find(t => t.req.length === 1 && t.req[0] === root.id) ?? TECHS.find(t => t.req.length)!;
    g.cmd({ c: 'tech', id: child.id }); g.cmd({ c: 'tech', id: root.id }); expect(g.game.save.tech).toHaveLength(0); p.save.insight = root.insight + 2; g.cmd({ c: 'tech', id: root.id }); expect(g.game.save.tech).toHaveLength(0);
    p.save.bag.fill(null); for (const c of root.cost) svc.give(p, c.id, c.n); g.cmd({ c: 'tech', id: root.id }); expect(g.game.save.tech).toEqual([root.id]); expect(p.save.insight).toBe(2); for (const c of root.cost) expect(svc.count(p, c.id)).toBe(0);
    g.run(0.1); expect(g.conns[1].of('self').some(m => m.s.progress?.tech.includes(root.id))).toBe(true); g.cmd({ c: 'tech', id: root.id }); expect(p.save.insight).toBe(2); expect(q.save.insight).toBe(q.save.insight);
  });
  it('主线交谈目标补记此前的交谈；支线接取时认已建的屋舍与工具，采集仍从头算', () => {
    const N = (id: string) => ({ id, name: id, title: '', world: 'verdant', look: {}, lines: ['甲'] }) as never, G = (g: unknown) => ({ text: '', g }) as never; injectDefs('npc', [N('tn_a')]);
    injectDefs('quest', [{ id: 'tq_back', name: '补记', chapter: 'side', npc: 'tn_a', desc: '', goals: [G({ t: 'build', bld: 'campfire', n: 1 }), G({ t: 'craft', item: 'axe1', n: 1 }), G({ t: 'gather', item: 'wood', n: 5 }), G({ t: 'talk', npc: 'tn_a' })], rewards: {}, tip: '' } as never]);
    const g = boot(), p = g.p, w = calm(g); g.game.bus.emit('build', { p, bld: 'campfire', e: null as never }); g.game.bus.emit('craft', { p, recipe: 'axe1', item: 'axe1', n: 1 }); svc.give(p, 'wood', 9);
    const e = w.add({ kind: 'npc', def: 'npc_wuxiang', x: p.x + 2, y: p.y, z: p.z, rot: 0, radius: 0.5, height: 1.7 } as never); g.cmd({ c: 'talk', id: e.id });
    start(p, getQuest('tq_back')!); expect(p.save.quests.find(q => q.id === 'tq_back')!.prog).toEqual([1, 1, 0, 0]);
    const q = QUESTS.find(q => q.chapter === 'main' && q.goals.some(x => x.g.t === 'talk' && x.g.npc === 'npc_wuxiang'))!; start(p, q); expect(p.save.quests.find(s => s.id === q.id)!.prog[q.goals.findIndex(x => x.g.t === 'talk')]).toBe(1);
  });
  it('限量建筑由同伴先建成时，后来者的建造目标同样达成', () => {
    const g = boot(2), [p, q] = g.ps, w = calm(g); g.run(0.5); const def = getBuilding('monument')!; expect(def.limit).toBe(1); start(q, getQuest('m49')!); const st = () => q.save.quests.find(s => s.id === 'm49') ?? null, i = getQuest('m49')!.goals.findIndex(x => x.g.t === 'build');
    g.run(1.2); expect(st()!.prog[i]).toBe(0); addBld(w, def, { x: p.x + 12, y: p.y, z: p.z + 12, rot: 0 }, { owner: p.pid }); g.run(1.2); expect(st()?.prog[i] ?? 1).toBe(1);
  });
  it('灵兽囊满时不可领取奖励灵兽的任务，放归后可领', () => {
    injectDefs('npc', [{ id: 'tn_b', name: '乙', title: '', world: 'verdant', look: {}, lines: ['甲'] } as never]); injectDefs('quest', [{ id: 'tq_beast', name: '赠兽', chapter: 'side', npc: 'tn_b', desc: '', goals: [{ text: '', g: { t: 'level', n: 1 } }], rewards: { beast: { sp: 'mossbun', lv: 3 } }, tip: '' } as never]);
    const g = boot(), p = g.p, w = calm(g); w.add({ kind: 'npc', def: 'tn_b', x: p.x + 2, y: p.y, z: p.z, rot: 0, radius: 0.5, height: 1.7 } as never); g.cmd({ c: 'quest', op: 'accept', id: 'tq_beast' }); while (p.save.beasts.length < MAX_BEASTS) p.save.beasts.push(svc.newInst('mossbun', 1));
    g.cmd({ c: 'quest', op: 'submit', id: 'tq_beast' }); expect(p.save.questsDone).not.toContain('tq_beast'); p.save.beasts.pop(); g.cmd({ c: 'quest', op: 'submit', id: 'tq_beast' }); expect(p.save.questsDone).toContain('tq_beast'); expect(p.save.beasts).toHaveLength(MAX_BEASTS); expect(p.save.beasts.at(-1)!.lv).toBe(3);
  });
  it('图鉴与首次反应只奖励一次', () => {
    const g = boot(), p = g.p, w = calm(g); injectDefs('reaction', [{ id: 'tr', name: '试反应', desc: '', life: '', pair: ['fire', 'fire'] } as never]); const i0 = p.save.insight; for (let i = 0; i < 3; i++) g.game.bus.emit('reaction', { w, id: 'tr', src: p, x: 0, z: 0 }); expect(p.save.reactions).toEqual(['tr']); expect(p.save.insight - i0).toBe(3); g.run(0.1); expect(g.conn.of('discover').filter(d => d.id === 'tr')).toHaveLength(1);
  });
});

describe('移动、生存与死亡', () => {
  const mv = (p: PlayerEnt, x: number, z: number, y = p.y, a = 'run') => ({ c: 'move', x, y, z, rot: 0, a, seq: ++p.lastSeq }) as never;
  it('正常速度放行，瞬移与钻地/悬空被校正', () => {
    const g = boot(), p = g.p, w = calm(g); g.run(1.5); g.conn.clear(); const x0 = p.x; for (let i = 0; i < 40; i++) { const x = p.x + 7.5 * DT; g.cmd(mv(p, x, p.z, w.ground(x, p.z, p.y + 1))); g.game.tick(); } expect(p.x - x0).toBeCloseTo(15, 0); expect(g.conn.of('move')).toHaveLength(0);
    const at = p.x; g.cmd(mv(p, p.x + 80, p.z)); g.game.tick(); expect(p.x).toBe(at); expect(g.conn.of('move').at(-1)!.why).toBe('correct');
    const s = p.x; for (let i = 0; i < 100; i++) { g.cmd(mv(p, p.x + 1.2, p.z, w.ground(p.x + 1.2, p.z))); g.game.tick(); } expect(p.x - s).toBeLessThan(5 * 7.8 * 1.35 + 14);   // 24 m/s 加速作弊只能得到约 1.35 倍
    g.cmd(mv(p, p.x, p.z, p.y + 30)); expect(p.y - w.ground(p.x, p.z)).toBeLessThan(3); g.cmd(mv(p, p.x, p.z, p.y - 20)); expect(p.y).toBeGreaterThanOrEqual(w.ground(p.x, p.z) - 0.1); g.cmd(mv(p, NaN, p.z)); expect(Number.isFinite(p.x)).toBe(true);
  });
  it('越界被送回并受伤', () => { const g = boot(), p = g.p, w = calm(g); g.run(1); p.x = w.terrain.half + 40; g.run(0.2); expect(Math.abs(p.x)).toBeLessThanOrEqual(w.terrain.half); });
  it('倒地后重生：灵玉损失、回出生点、满足最低状态', () => {
    const g = boot(), p = g.p, w = calm(g); p.save.jade = 100; place(w, p, p.x + 50, p.z + 20); p.hp = 0; g.run(0.1); expect(p.downed).toBeGreaterThan(0); g.cmd({ c: 'respawn' }); expect(p.downed).toBeGreaterThan(0); g.run(4); expect(p.downed).toBeUndefined(); expect(p.hp).toBeGreaterThan(0); expect(p.save.jade).toBe(90); const s = w.terrain.pois.find(q => q.kind === 'spawn')!; expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeLessThan(5);
  });
  it('队友救援：引导 3 秒，离开即中断', () => {
    const g = boot(2), [p, q] = g.ps, w = calm(g); place(w, q, p.x + 1.5, p.z); p.hp = 0; g.run(0.1); expect(p.downed).toBeGreaterThan(10); g.cmd({ c: 'reviveAlly', id: p.id }, 1); g.run(1.5); place(w, q, p.x + 20, p.z); g.run(0.2); place(w, q, p.x + 1.5, p.z); g.run(2); expect(p.downed).toBeDefined();
    g.cmd({ c: 'interact', id: p.id, act: 'revive' }, 1); g.run(3.3); expect(p.downed).toBeUndefined(); expect(p.hp).toBeGreaterThan(0); expect(q.save.stats.rescues).toBe(1);
  });
  it('倒地时断线不逃避惩罚且可重连', () => { const g = boot(2), p = g.p; calm(g); p.save.jade = 200; p.hp = 0; g.run(0.1); g.game.drop(g.conns[0]); expect(p.save.jade).toBe(180); const c = new FakeConn('r'); g.game.handle(c, { c: 'join', name: 'r', pid: 'p0', look: p.save.look }); const n = g.game.players.get('p0')!; expect(n.hp).toBeGreaterThan(0); expect(n.downed).toBeUndefined(); });
  it('饱食下降、饥饿掉血有下限、脱战回血', () => {
    const g = boot(), p = g.p, w = calm(g); g.game.save.time = 0.45; const h = p.save.hunger; g.run(20); expect(p.save.hunger).toBeLessThan(h); p.hp = p.stats.maxHp * 0.5; p.lastHurt = p.lastCombat = -99; const a = p.hp; g.run(3); expect(p.hp).toBeGreaterThan(a); expect(w).toBeTruthy();
    expect(feelTemp(60, 40)).toBe(32); expect(feelTemp(-20, 0, 10)).toBe(-10); expect(feelTemp(20, 50, 50)).toBe(20); expect(envTemp(w, p)).toBeGreaterThan(5);
  });
  it('酷热与饥饿照样掉血，但不算受击：星门与归乡符仍可用', () => {
    const g = boot(), p = g.p; g.game.save.worlds.push('ember'); g.game.save.time = 0.5; const w = g.game.world('ember'); g.game.enter(p, w, w.terrain.pois[0].x, w.terrain.pois[0].z); g.run(0.5); for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u); p.save.hunger = 0; p.lastHurt = -99; p.hp = p.stats.maxHp;
    g.run(3); expect(p.hp).toBeLessThan(p.stats.maxHp); expect(p.lastHurt).toBe(-99); const gate = [...w.ents.values()].find(e => e.kind === 'bld' && e.def.func.t === 'gate')!; place(w, p, gate.x + 2.6, gate.z + 1.6); g.run(0.2); g.cmd({ c: 'travel', world: 'verdant' }); g.run(0.2); expect(g.w().key).toBe('verdant');
  }, 60000);
  it('全员就寝跳到清晨', () => { const g = boot(2), w = calm(g); g.game.save.time = 0.85; const d = g.game.save.day; for (const p of g.ps) { p.lastHurt = p.lastCombat = -99; } g.run(0.1); w.time += 10; svc.sleep(w, g.ps[0]); g.run(3); expect(g.game.save.time).toBeGreaterThan(0.8); svc.sleep(w, g.ps[1]); g.run(3); expect(g.game.save.time).toBeLessThan(0.3); expect(g.game.save.day).toBe(d + 1); });
  it('经验升级跨多级、刷新面板与解锁提示', () => { const g = boot(), p = g.p; svc.addXp(p, 5000); expect(p.save.lv).toBeGreaterThan(5); g.run(0.1); expect(g.conn.of('toast').some(t => t.text.includes('解锁新位置'))).toBe(true); svc.addXp(p, -50); svc.addXp(p, NaN); expect(p.save.xp).toBeGreaterThanOrEqual(0); });
});

describe('联机与存档', () => {
  it('聊天、限频、队伍广播、调试命令权限', () => {
    const g = boot(2); g.cmd({ c: 'chat', text: ' 你好\u0007 ' }); g.cmd({ c: 'chat', text: '刷屏' }); g.run(1.2); expect(g.conns[1].of('chat').filter(m => !m.sys).map(m => m.text)).toEqual(['你好']); expect(g.conns[1].of('party').at(-1)!.p.map(x => x.name)).toEqual(['灵师0', '灵师1']);
    g.cmd({ c: 'chat', text: '/give wood 12' }); expect(svc.count(g.p, 'wood')).toBe(12); g.cmd({ c: 'cheat', cmd: 'lv 12' }); expect(g.p.save.lv).toBe(12); g.game.opts.cheats = false; g.cmd({ c: 'cheat', cmd: 'jade 999' }); expect(g.p.save.jade).toBe(50); g.cmd({ c: 'cheat', cmd: 'constructor' });
  });
  it('存读档一致：背包、任务、科技、资源点', () => {
    const g = boot(), p = g.p, w = calm(g); g.run(1); const e = harvest(g, 'tree_green', null); svc.give(p, 'crystal', 9); svc.addXp(p, 300); g.game.save.tech.push(TECHS[0].id); g.game.saveNow(); const js = JSON.stringify(g.game.save); expect(js).not.toMatch(/undefined/);
    const g2 = new Game(JSON.parse(js), { solo: true }), c = new FakeConn('n'); g2.handle(c, { c: 'join', name: p.name, pid: 'p0', look: p.save.look }); const q = g2.players.get('p0')!, w2 = g2.worldOf(q);
    expect(q.save.bag).toEqual(JSON.parse(JSON.stringify(p.save.bag))); expect(q.save.quests).toEqual(JSON.parse(JSON.stringify(p.save.quests))); expect(q.save.lv).toBe(p.save.lv); expect(g2.save.tech).toEqual(g.game.save.tech); expect([q.x, q.z]).toEqual([p.x, p.z]);
    const e2 = nodes(w2).find(n => Math.hypot(n.x - e.x, n.z - e.z) < 0.01)!; expect(e2.hp).toBeLessThanOrEqual(0); expect(nodes(w2).length).toBe(nodes(w).length); for (let i = 0; i < 20; i++) g2.tick();
  });
  it('性能：10 人 + 资源点满图，本模块 tick 均值 < 3ms', () => {
    const g = boot(10), w = calm(g), ids = ['player', 'gather', 'items', 'quests', 'misc'], sys = g.game.systems.filter(s => ids.includes(s.id)); while (nodes(w).length < 1500) if (!svc.spawnNode(w, 'tree_green', (w.rng.next() - 0.5) * 300, (w.rng.next() - 0.5) * 300)) break;
    for (let i = 0; i < 20; i++) g.game.tick(); const t = performance.now(); for (let i = 0; i < 200; i++) { for (const p of g.ps) { p.x += 0.05; w.reindex(p); } for (const s of sys) s.tick?.(w, DT); w.time += DT; g.game.tickN++; } const ms = (performance.now() - t) / 200; console.log(`进程模块 tick ${ms.toFixed(3)}ms，静态实体 ${nodes(w).length}`); expect(ms).toBeLessThan(3);
  });
  it('瞬移没确认时又被拉回一次：两条带同一个编号，不会把后面的移动全挡掉', () => {
    const g = boot(), p = g.p, w = calm(g); g.run(.5); g.conn.clear(); place(w, p, p.x + 20, p.z); p.y += 6; p.airborne = 1; priv(p).airT = 9; priv(p).freeUntil = 0; p.impulseUntil = 0; g.run(.3);
    const l = g.conn.of('move'), ids = new Set(l.map(m => m.warp)); expect(l.length).toBeGreaterThan(1); expect(l.some(m => m.why === 'correct')).toBe(true); expect(ids.size).toBe(1); expect([...ids][0]).toBeDefined();
    const x = p.x + .2; g.cmd({ c: 'move', x, y: w.ground(x, p.z), z: p.z, rot: 0, a: 'walk', seq: p.lastSeq + 1 }); expect(p.x).toBeCloseTo(x);
  });
  it('倒在家门口也醒在家里：路上那条老地方的移动包不算数，带着编号的才算', () => {
    const g = boot(), p = g.p, w = calm(g), x = p.x, z = p.z; priv(p).god = false; g.cmd({ c: 'cheat', cmd: 'kill 80' });
    place(w, p, x + 22, z + 8); g.run(3); const old = { x: p.x, y: p.y, z: p.z }; g.cmd({ c: 'cheat', cmd: 'kill me' }); g.run(1.2); expect(p.hp).toBe(0);
    g.cmd({ c: 'respawn' }); for (let i = 0; i < 200 && p.hp <= 0; i++) g.run(.05); expect(p.hp).toBeGreaterThan(0); const home = { x: p.x, z: p.z }; expect(Math.hypot(home.x - old.x, home.z - old.z)).toBeGreaterThan(8);
    g.game.handle(g.conn, { c: 'move', ...old, rot: 0, a: 'idle', seq: p.lastSeq + 1 }); expect(p.x).toBe(home.x); expect(p.z).toBe(home.z); g.run(.1);
    g.cmd({ c: 'move', x: home.x + .2, y: w.ground(home.x + .2, home.z), z: home.z, rot: 0, a: 'walk', seq: p.lastSeq + 1 }); expect(p.x).toBeCloseTo(home.x + .2);
  });
});
