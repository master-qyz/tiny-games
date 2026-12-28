/** 工具并进攻击键：情境判断的次序、按住与松手、工具随身与老存档迁移、普攻不采集而幻技照采、阶位门槛、种田一键走完 */
import { describe, expect, it } from 'vitest';
import { boot, FakeConn } from './helpers';
import OLD from './fixtures/old-save.json';
import { getBuilding, getItem, getNode, ITEMS, NODES, RECIPES, SPECIES } from '../src/shared/data';
import type { BeastInst, BuffOp, GameSave, ItemDef } from '../src/shared/types';
import type { Aim } from '../src/shared/protocol';
import { castGain, hasTool, LOW, owned, pickTool, soft, tierMul, tierNote, toolBonus, toolItem, toolOf, toolRate, TOOL_INFO, TOOLS, topTier, type Kit } from '../src/shared/kit';
import { type Act, decide, follow, grip, nodeAct, reachOf, type Scene, tierTag } from '../src/client/input/act';
import { WEAPONS } from '../src/shared/data/weapons';
import type { NodeEnt, PlayerEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { Game } from '../src/sim/game';
import { repairSave } from '../src/sim/repair';
import { svc } from '../src/sim/services';
import { addBld } from '../src/sim/systems/home/structure';
import { home } from '../src/sim/systems/home/common';
import { addPlot, sow } from '../src/sim/systems/home/plots';
import { HOLSTER } from '../src/sim/systems/items';

const ALL: Kit = { axe: 1, pick: 1, sickle: 1, hoe: 1, can: 1 }, item = (id: string) => getItem(id) as ItemDef;
/** 站在原点朝 +z；镜头与身子同向 */
const scene = (o: Partial<Scene> = {}): Scene => ({ x: 0, z: 0, yaw: 0, rot: 0, pointed: 0, foes: [], sites: [], item: null, kit: ALL, reach: 3.4, ...o });
const tree = { id: 1, k: 'node' as const, def: 'tree_green', x: 0, z: 2, d: 1.4 }, ore = { id: 2, k: 'node' as const, def: 'ore_copper', x: 0, z: 2, d: 1.1 }, grass = { id: 3, k: 'node' as const, def: 'grass_tuft', x: 0, z: 1.2, d: 1.2 };
const plot = (o: object = {}) => ({ id: 4, k: 'plot' as const, x: 0, z: 1.4, d: 1.4, g: 0, w: 0, ...o }), foe = (o: object = {}) => ({ id: 9, x: 0, z: 2, d: 1.5, hot: true, aimed: true, ...o });
const pick = (a: Act) => [a.do, a.label, a.id] as const;

describe('情境判断', () => {
  it('树用斧、矿与石用镐、草用镰、熟庄稼收、旱苗浇、什么都没有就普攻', () => {
    expect(pick(decide(scene({ sites: [tree] })))).toEqual(['axe', '砍伐', 1]); expect(pick(decide(scene({ sites: [ore] })))).toEqual(['pick', '开采', 2]); expect(pick(decide(scene({ sites: [grass] })))).toEqual(['sickle', '采集', 3]);
    expect(pick(decide(scene({ sites: [plot({ def: 'radish', g: 1, w: 0.9 })] })))).toEqual(['sickle', '收割', 4]); expect(pick(decide(scene({ sites: [plot({ def: 'radish', g: 0.3, w: 0.1 })] })))).toEqual(['can', '浇水', 4]);
    expect(decide(scene({ sites: [plot({ def: 'radish', g: 0.3, w: 0.9 })] })).do).toBe('atk'); expect(decide(scene({ sites: [plot()] })).do).toBe('atk'); expect(decide(scene()).do).toBe('atk');
  });
  it('正在交战的敌人永远优先，旁边有树有田也不走神；逃跑的、背后老远的不算', () => {
    const sites = [tree, plot({ def: 'radish', g: 1 })]; expect(pick(decide(scene({ sites, foes: [foe()] })))).toEqual(['atk', '普攻', 9]); expect(decide(scene({ sites, foes: [foe({ aimed: false, x: 1.5, z: -1.5 })] })).do).toBe('atk');   // 绕到背后贴身的也算
    expect(decide(scene({ sites: [tree], foes: [foe({ hot: false, aimed: false, x: 3, z: 0 })] })).do).toBe('axe'); expect(decide(scene({ sites: [tree], foes: [foe({ d: 12, z: 12 })] })).do).toBe('axe');
    expect(decide(scene({ sites: [tree], foes: [foe({ hot: false })] })).do).toBe('atk'); expect(decide(scene({ sites: [tree], pointed: 1, foes: [foe({ hot: false })] })).do).toBe('axe');   // 温顺的野兽：准星指着谁就是谁
    expect(decide(scene({ sites: [tree], pointed: 1, foes: [foe({ hot: false, d: tree.d - 0.5 })] })).do).toBe('atk');   // 野兽就站在它跟前，准星擦到后头：算野兽
    expect(decide(scene({ sites: [tree], item: item('seed_radish'), foes: [foe()] })).do).toBe('atk');   // 选着种子被围攻也照打
  });
  it('选着种子：空地先翻、空畦播种、旱苗照浇；没选种子绝不翻草地', () => {
    const seed = item('seed_radish'), till = { x: 0, z: 1.6, ok: true };
    expect(pick(decide(scene({ item: seed, till })))).toEqual(['hoe', '翻地', 0]); expect(pick(decide(scene({ item: seed, till, sites: [plot()] })))).toEqual(['sow', '播种', 4]); expect(decide(scene({ item: seed, till, sites: [plot({ def: 'radish', g: 0.2, w: 0 })] })).do).toBe('can');
    expect(decide(scene({ item: null, till })).do).toBe('atk'); expect(decide(scene({ item: seed, till, sites: [tree], pointed: 1 })).do).toBe('axe');
    const bad = decide(scene({ item: seed, till: { x: 0, z: 1, ok: false, why: '石板地' } })); expect(bad).toMatchObject({ do: 'hoe', stuck: true, note: '石板地' }); expect(decide(scene({ item: seed, till, kit: {} }))).toMatchObject({ stuck: true, note: '要先翻地：做一把石锄' });
  });
  it('手里的吃食、符纸照旧先用；真身时一律普攻', () => {
    expect(decide(scene({ item: item('bread'), sites: [tree], foes: [foe()] }))).toMatchObject({ do: 'use', label: '食用' }); expect(decide(scene({ item: item('talisman1'), sites: [tree] }))).toMatchObject({ do: 'use', label: '投掷' }); expect(decide(scene({ ult: true, sites: [tree] })).do).toBe('atk');
    expect(decide(scene({ item: item('wood'), sites: [tree] })).do).toBe('axe');   // 材料没有用处，不挡着干活
  });
  it('没有工具：徒手并说做一把会快得多；元素机关不归工具管，攻击键照旧是普攻', () => {
    expect(decide(scene({ kit: {}, sites: [tree] }))).toMatchObject({ do: 'hand', label: '徒手砍伐', note: '做一把石斧会快得多' }); expect(decide(scene({ kit: {}, sites: [grass] }))).toMatchObject({ do: 'hand', label: '采集' });
    const lock = (t: string) => ({ ...tree, def: NODES.find(n => n.kind === 'lock' && n.id.startsWith('lock_' + t))!.id }); for (const t of ['bell', 'tree', 'altar']) expect(decide(scene({ sites: [lock(t)] })).do, t).toBe('atk'); expect(decide(scene({ sites: [lock('vine')] }))).toMatchObject({ do: 'sickle', label: '破开' });
  });
  it('背后的不理，两棵之间不来回跳，准星指着的优先', () => {
    expect(decide(scene({ sites: [{ ...tree, z: -2 }] })).do).toBe('atk'); const l = { ...tree, id: 11, x: -0.6 }, r = { ...tree, id: 12, x: 0.6, d: 1.45 }; expect(decide(scene({ sites: [l, r] })).id).toBe(11); expect(decide(scene({ sites: [l, r], cur: 12 })).id).toBe(12); expect(decide(scene({ sites: [l, r], pointed: 12 })).id).toBe(12);
  });
  it('阶位不够：低一阶标着慢，低两阶标着采不动并说要哪一阶', () => {
    const at = (def: string, kit: Kit) => nodeAct({ id: 1, def, x: 0, z: 2 }, kit)!; expect(at('ore_ember', { pick: 1 })).toMatchObject({ do: 'pick', warn: true, note: '换精铁镐（二阶）会快得多' }); expect(at('ore_ember', { pick: 2 }).warn).toBeUndefined();
    expect(at('ore_mithril', { pick: 1 })).toMatchObject({ warn: true, note: '采不动，至少要精铁镐（二阶）' }); expect(tierTag('ore_mithril', { pick: 2 })).toBe('需三阶镐'); expect(tierTag('ore_mithril', { pick: 3 })).toBeUndefined(); expect(tierTag('tree_green', {})).toBeUndefined();
  });
});

describe('按住与松手', () => {
  const T = decide(scene({ sites: [tree] })), O = decide(scene({ sites: [ore] })), F = decide(scene({ foes: [foe()] })), N = decide(scene());
  it('一棵砍完不会自己接着砍下一棵，要松手再按；中途被盯上就应战', () => {
    const g = grip(T); expect(follow(g, T, T)).toBe(T); expect(follow(g, O, null)).toBeNull(); expect(g.over).toBe(true); expect(follow(g, O, null)).toBeNull(); expect(follow(grip(O), O, O)).toBe(O); expect(follow(g, F, null)).toBe(F);   // 刚采完就被打：还手
    const h = grip(T); expect(follow(h, F, T)).toBe(F); expect(follow(h, T, T)!.do).toBe('atk');   // 打起来以后按到底都是打，不会一剑一斧地来回换
  });
  it('按着普攻走过树林不会误砍；田里可以按着一路浇过去，但翻完不会自己播种', () => {
    const g = grip(N); expect(follow(g, T, null)!.do).toBe('atk'); const wet = (id: number) => decide(scene({ sites: [plot({ id, def: 'radish', g: 0.2, w: 0 })] })), c = grip(wet(4)); expect(follow(c, wet(4), null)!.id).toBe(4); expect(follow(c, wet(5), null)!.id).toBe(5); expect(follow(c, N, null)).toBeNull(); expect(follow(c, wet(6), null)!.id).toBe(6);
    const s = item('seed_radish'), till = { x: 0, z: 1.6, ok: true }, dig = decide(scene({ item: s, till })), put = decide(scene({ item: s, till, sites: [plot()] })), k = grip(dig); expect(follow(k, dig, null)!.do).toBe('hoe'); expect(follow(k, put, null)).toBeNull(); expect(follow(grip(put), put, null)!.do).toBe('sow');
  });
});

// ───── 模拟层 ─────
const tp = (w: World, p: PlayerEnt, x: number, z: number) => { p.x = x; p.z = z; p.y = w.ground(x, z); p.safePos = [x, p.y, z]; p.impulseUntil = w.time + 1; p.lastCombat = p.lastHurt = -99; w.reindex(p); };
/** 清场，把人送到出生点外一片能翻的平地 */
function start(n = 1) {
  const e = boot(n), w = e.w(), p = e.p, t = w.terrain; if (w.state.spawn) w.state.spawn.next = 1e9; for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u); w.weather = 'clear'; let at: [number, number] | undefined, bs = 1e9;
  for (let x = 20.5; x < 110; x += 3) for (let z = 20.5; z < 110; z += 3) { let s = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) s += t.slope(x + i, z + j) + (['path', 'rock', 'water', 'crystal'].includes(t.biome(x + i, z + j)) || w.isWater(x + i, z + j) ? 5 : 0); for (const o of t.solids) if (Math.hypot(o.x - x, o.z - z) < 9) s += 9; if (s < bs) { bs = s; at = [x, z]; } }
  for (const k of [...w.ents.values()]) if (k.kind !== 'player' && k.kind !== 'npc' && Math.hypot(k.x - at![0], k.z - at![1]) < 24) w.remove(k); e.ps.forEach(q => { tp(w, q, at![0], at![1] - 2); q.save.bag.fill(null); q.save.hot.fill(null); }); return { ...e, w, p, x: at![0], z: at![1] };
}
type E = ReturnType<typeof start>;
const node = (e: E, def: string, dx = 0, dz = 0) => svc.spawnNode(e.w, def, e.x + dx, e.z + dz, { temp: 9999, scale: 1 })!, aim = (p: PlayerEnt, t: { x: number; z: number; id?: number }): Aim => ({ x: t.x, y: p.y, z: t.z, rot: Math.atan2(t.x - p.x, t.z - p.z), pitch: 0, target: t.id });
const face = (e: E, n: NodeEnt) => tp(e.w, e.p, n.x, n.z - n.def.radius - 1.2), told = (e: E, i = 0) => e.conns[i].of('toast').map(m => m.text).join('｜');
const arm = (e: E, sp: string, lv = 10) => { const b: BeastInst = svc.newInst(sp, lv, { shiny: false, traits: [], mood: 80, hunger: 90 }); e.p.save.lv = Math.max(e.p.save.lv, lv); e.p.save.beasts.push(b); e.p.save.presets[e.p.save.preset] = { weapon: b.uid }; svc.recompile(e.p); return b; };
const rounds = (s: PlayerEnt['save']) => [...s.bag, ...s.hot.map(id => id && { id })].filter(x => x && toolOf(x.id)).length;

describe('工具随身', () => {
  it('不论从哪儿来都记进 kit，只升不降；多余的折成灵玉，不白丢', () => {
    const e = start(), { p } = e; expect(p.save.kit).toEqual({}); expect(svc.give(p, 'axe1', 1)).toBe(0); expect(p.save.kit).toEqual({ axe: 1 }); expect(rounds(p.save)).toBe(0); e.run(0.1); expect(told(e)).toContain('得到石斧：以后对着树按攻击就会自动用它'); expect(e.conn.of('self').some(m => m.s.profile?.kit?.axe === 1)).toBe(true);
    svc.give(p, 'axe3', 1); expect(p.save.kit!.axe).toBe(3); const j = p.save.jade; svc.give(p, 'axe2', 2); expect(p.save.kit!.axe).toBe(3); expect(p.save.jade - j).toBe(item('axe2').value * 2); expect(svc.count(p, 'axe2')).toBe(1); expect(svc.count(p, 'pick1')).toBe(0);
    /* 行囊塞满也收得下，地上捡的也一样 */ for (let i = 0; i < p.save.bag.length; i++) p.save.bag[i] = { id: 'wood', n: 99 }; svc.spawnDrop(e.w, p.x + 0.5, p.y, p.z, { id: 'pick2', n: 1 }); e.run(3); expect(p.save.kit!.pick).toBe(2);
  });
  it('制作：做好直接到身上，同阶或更低的不让再做；快捷栏放不进工具', () => {
    const e = start(), { p } = e; for (const [i, n] of [['wood', 20], ['stone', 20], ['fiber', 20]] as const) svc.give(p, i, n); e.cmd({ c: 'craft', recipe: RECIPES.find(r => r.out.id === 'axe1')!.id, n: 3 }); expect(p.save.kit).toEqual({ axe: 1 }); expect(svc.count(p, 'wood')).toBe(17); expect(rounds(p.save)).toBe(0);
    e.cmd({ c: 'craft', recipe: RECIPES.find(r => r.out.id === 'axe1')!.id, n: 1 }); e.run(0.1); expect(svc.count(p, 'wood')).toBe(17); expect(told(e)).toContain('已拥有石斧，不必再做'); e.cmd({ c: 'hot', i: 0, item: 'axe1' }); expect(p.save.hot[0]).toBeNull();
    for (const r of RECIPES) for (const c of r.in) expect(toolOf(c.id), `${r.id} 不该再要工具当材料`).toBeUndefined();
  });
  it('老存档：真实流程存下的一份，工具全数收到身上，格子与快捷栏空出来，别的一件不少', () => {
    const src = OLD as unknown as GameSave, had = src.players.solo.bag.filter(x => x && toolOf(x.id)).map(x => x!.id).sort(); expect(had).toEqual(['axe1', 'can1', 'hoe1', 'pick1']); const s = repairSave(JSON.parse(JSON.stringify(src))), p = s.players.solo, q = src.players.solo;
    expect(p.kit).toEqual({ axe: 1, pick: 1, hoe: 1, can: 1 }); expect(rounds(p)).toBe(0); expect(p.bag.length).toBe(q.bag.length); p.bag.forEach((x, i) => { const o = q.bag[i]; if (o && toolOf(o.id)) expect(x).toBeNull(); else expect(x).toEqual(o); }); p.hot.forEach((x, i) => { const o = q.hot[i]; expect(x).toBe(o && toolOf(o) ? null : o); });
    expect(p.beasts).toEqual(q.beasts); expect(p.questsDone).toEqual(q.questsDone); expect(p.jade).toBe(q.jade); expect(s.worldState['verdant:build']).toEqual(src.worldState['verdant:build']); expect(s.worldState['verdant:farm']).toEqual(src.worldState['verdant:farm']); const once = JSON.stringify(s); expect(JSON.stringify(repairSave(s))).toBe(once);   // 再载一次不再变
    const g = new Game(s, { solo: true }), c = new FakeConn('c'); g.handle(c, { c: 'join', name: '灵师', pid: 'solo', look: q.look }); for (let i = 0; i < 40; i++) g.tick(); const live = g.players.get('solo')!; expect(live.save.kit).toEqual({ axe: 1, pick: 1, hoe: 1, can: 1 }); expect(c.of('toast').filter(m => m.text.includes('你的工具都收到身上了')).length).toBe(1); expect(home(g.worldOf(live)).all.size).toBeGreaterThan(15);
  });
  it('老箱子里的工具：独居的归屋主；合住时屋主用得上的归屋主，余下的留给打开的人，一件不丢', () => {
    const chest = (l: string[]) => ({ d: 'chest_wood', p: [40, 3, 40, 0], o: 'solo', h: 180, data: { uid: 'x', _items: [...l.map(id => ({ id, n: 1 })), { id: 'wood', n: 7 }], n: l.length + 1 } }), load = (l: string[], more = false) => { const s = JSON.parse(JSON.stringify(OLD)); (s.worldState['verdant:build'] as unknown[]).push(chest(l)); if (more) s.players.mate = { ...JSON.parse(JSON.stringify(s.players.solo)), pid: 'mate', bag: [], hot: [], beasts: [], presets: [{}, {}, {}] }; const r = repairSave(s), b = (r.worldState['verdant:build'] as { data: { _items: ({ id: string; n: number } | null)[]; n: number } }[]).at(-1)!.data; return { r, b }; };
    const a = load(['axe2', 'axe1']); expect(a.r.players.solo.kit!.axe).toBe(2); expect(a.b._items.filter(Boolean)).toEqual([{ id: 'wood', n: 7 }]); expect(a.b.n).toBe(1); expect(a.r.players.solo.jade - (OLD as unknown as GameSave).players.solo.jade).toBe(item('axe1').value);   // 身上那把石斧记进 kit，箱里多出的一把折了价
    const b = load(['pick2', 'axe1'], true); expect(b.r.players.solo.kit).toMatchObject({ axe: 1, pick: 2 }); expect(b.b._items.filter(Boolean)).toEqual([{ id: 'axe1', n: 1 }, { id: 'wood', n: 7 }]);
    const e = start(2), c = addBld(e.w, getBuilding('chest_wood')!, { x: e.x, y: e.p.y, z: e.z, rot: 0 }, { owner: 'p0' }); c.data._items[0] = { id: 'sickle1', n: 1 }; tp(e.w, e.ps[1], e.x, e.z - 1.5); svc.openStore(e.w, e.ps[1], c); expect(e.ps[1].save.kit).toEqual({ sickle: 1 }); expect(c.data._items[0]).toBeNull();
  });
  it('脏数据进不来：乱写的 kit 被夹回正常阶位', () => {
    const s = JSON.parse(JSON.stringify(OLD)); s.players.solo.kit = { axe: 99, pick: -3, hoe: 'x', sword: 3, can: 1.9 }; const k = repairSave(s).players.solo.kit!; expect(k).toEqual({ axe: 3, pick: 1, hoe: 1, can: 1 }); s.players.solo.kit = 'x'; expect(repairSave(s).players.solo.kit).toEqual({});
  });
});

describe('采集', () => {
  it('普攻不砍树采矿割草，十六样兵器都一样；幻技照采', () => {
    const e = start(), { w, p } = e; for (const def of ['tree_green', 'ore_copper', 'grass_tuft']) {
      const n = node(e, def); face(e, n); const h = n.hp; for (let i = 0; i < 30; i++) { p.lastCombat = -99; svc.basicAttack(w, p, aim(p, n)); e.run(0.2); } expect(n.hp, def).toBe(h); w.remove(n);
    }
    const kinds = new Set<string>(); for (const s of SPECIES) { const k = s.forms.weapon.kind; if (kinds.has(k)) continue; kinds.add(k); arm(e, s.id, 30); const l = ['tree_green', 'ore_copper', 'grass_tuft'].map((d, i) => node(e, d, (i - 1) * 1.6)); tp(w, p, e.x, e.z - 2.2); const was = l.map(n => n.hp); for (let i = 0; i < 24; i++) { svc.basicAttack(w, p, aim(p, l[i % 3])); e.run(0.15); } e.run(1.5); expect(l.map(n => n.dead ? 0 : n.hp), `${s.id} ${k}`).toEqual(was); l.forEach(n => w.remove(n)); } expect(kinds.size).toBeGreaterThanOrEqual(16);
    arm(e, 'leafox', 20); const t = node(e, 'tree_ancient'); face(e, t); const h = t.hp; p.sp = 999; expect(svc.castSkill(w, p, 'weapon', aim(p, t))).toBe(true); e.run(2); expect(t.dead ? 0 : t.hp).toBeLessThan(h - 3);
  }, 60000);
  it('一发对口幻技胜过挥三下同阶工具；幻技按灵兽等级判阶位', () => {
    const one = (tier: number) => { const e = start(), { w, p } = e; arm(e, 'leafox', [10, 20, 30][tier - 1]); const t = node(e, 'tree_ancient'); t.hp = 1e4; face(e, t); p.sp = 999; svc.castSkill(w, p, 'weapon', aim(p, t)); e.run(3); const cast = 1e4 - t.hp; t.hp = 1e4; svc.give(p, ['axe1', 'axe2', 'axe3'][tier - 1], 1); e.cmd({ c: 'tool', item: 'axe', aim: aim(p, t) }); return [cast, 1e4 - t.hp]; };
    for (const n of [1, 2, 3]) { const [cast, swing] = one(n); expect(swing).toBeGreaterThan(2); expect(cast, `${n} 阶`).toBeGreaterThan(swing * 3); } expect(castGain(1)).toBeLessThan(castGain(3));
  }, 30000);
  it('阶位门槛：够格全速，低一阶三成半并提醒，低两阶纹丝不动并说要哪一阶；伪造高阶工具名没用', () => {
    const e = start(), { p } = e, n = node(e, 'ore_mithril'); face(e, n); const hit = (id: string) => { const h = n.hp; e.run(0.7); e.cmd({ c: 'tool', item: id, aim: aim(p, n) }); return h - n.hp; };
    expect(hit('pick3')).toBe(0); p.save.kit = { pick: 1 }; expect(hit('pick3')).toBe(0); e.run(0.1); expect(told(e)).toContain('采不动，至少要精铁镐（二阶）'); p.save.kit = { pick: 2 }; expect(hit('pick3')).toBeCloseTo(4.4 * LOW, 1); e.run(0.1); expect(told(e)).toContain('换霜银镐（三阶）会快得多'); p.save.kit = { pick: 3 }; expect(hit('pick1')).toBeCloseTo(7.5, 1);
    expect([0, 1, 2, 3].map(h => tierMul(h, 3))).toEqual([0, 0, LOW, 1]); p.save.kit = {}; const h = n.hp; e.cmd({ c: 'interact', id: n.id }); expect(n.hp).toBe(h);
  });
  it('挥工具时手里换成那一件，旁人也看得见；停手约一秒换回兵器，出招立刻换回', () => {
    const e = start(2), { p } = e; p.save.kit = { axe: 2 }; const n = node(e, 'tree_ancient'); face(e, n); tp(e.w, e.ps[1], e.x + 3, e.z - 4); e.run(0.3); e.conns[1].clear(); e.cmd({ c: 'tool', item: 'axe1', aim: aim(p, n) }); expect(p.hold).toBe('axe2'); e.run(0.15); expect(JSON.stringify(e.conns[1].msgs)).toContain('"hold":"axe2"');
    e.run(0.6); expect(p.hold).toBe('axe2'); e.run(HOLSTER); expect(p.hold).toBeUndefined(); e.cmd({ c: 'tool', item: 'axe1', aim: aim(p, n) }); expect(p.hold).toBe('axe2'); e.cmd({ c: 'attack', aim: aim(p, n) }); expect(p.hold).toBeUndefined();
  });
  it('旧客户端逐格点名工具的命令照样认；挥得再快也快不过这件工具', () => {
    const e = start(), { p } = e; p.save.kit = { axe: 1 }; const n = node(e, 'tree_ancient'); face(e, n); const h = n.hp; for (let i = 0; i < 40; i++) { e.cmd({ c: 'tool', item: 'axe1', aim: aim(p, n) }); e.run(0.05); } expect((h - n.hp) / 2.2).toBeGreaterThan(2.9); expect((h - n.hp) / 2.2).toBeLessThan(4.1);
  });
  it('幻技挂在身上的追加不因换了工具而落空：剑阵在身时挥斧，双剑也去砍', () => {
    const cut = (on: boolean) => { const e = start(), { w, p } = e; arm(e, 'swordspirit', 30); p.save.kit = { axe: 1 }; const n = node(e, 'tree_ancient'); n.hp = 1e4; face(e, n); if (on) { const o = SPECIES.find(s => s.id === 'swordspirit')!.forms.weapon.skill.ops.find(x => x.op === 'buff') as BuffOp; svc.addBuff(w, p, { id: o.id!, name: o.name!, dur: 9, procs: o.procs }); } for (let i = 0; i < 80; i++) { e.cmd({ c: 'tool', item: 'axe', aim: aim(p, n) }); e.run(0.05); } return 1e4 - n.hp; }; expect(cut(true)).toBeGreaterThan(cut(false) * 1.15);
  });
});

describe('加成与平衡', () => {
  it('加成在 1.0~1.8 之间，越对口、越稀有、等级越高越多；没有灵兽就是 1', () => {
    for (const t of TOOLS) { expect(toolBonus(t, null)).toBe(1); for (const s of SPECIES) { let last = 0; for (const lv of [1, 12, 24, 40, 60]) { const k = toolBonus(t, { sp: s.id, lv }); expect(k).toBeGreaterThanOrEqual(1); expect(k).toBeLessThanOrEqual(1.8); expect(k).toBeGreaterThanOrEqual(last); last = k; } } }
    const max = (t: 'axe' | 'pick' | 'sickle' | 'can') => Math.max(...SPECIES.map(s => toolBonus(t, { sp: s.id, lv: 60 }))); for (const t of ['axe', 'pick', 'sickle', 'can'] as const) { expect(max(t), t).toBeGreaterThan(1.6); const w = TOOL_INFO[t].work!; const by = (n: number) => { const l = SPECIES.filter(s => s.rarity === 2 && (s.work[w] ?? 0) === n); return l.length ? toolBonus(t, { sp: l[0].id, lv: 20 }) : undefined; }; const l = [0, 1, 2, 3].map(by).filter(x => x !== undefined); expect([...l].sort((a, b) => a! - b!)).toEqual(l); }
  });
  it('同阶工具比旧时同级幻化普攻快三成以上', () => {
    /* 普攻还能采集时每秒的作用量（十六样兵器，砍/凿/割），留档比对 */ const PAST: Record<string, [number, number, number]> = { sword: [2.34, 1.41, 3.75], greatsword: [4.76, 2.14, 2.14], dagger: [1.17, 1.17, 3.52], spear: [1.5, 2.26, 1.5], hammer: [1.57, 4.93, 1.35], scythe: [2.87, 1.32, 5.29], bow: [1.94, 1.47, 2.19], gun: [1.59, 2.28, 1.37], staff: [1.58, 1.58, 1.82], fist: [2.25, 2.71, 1.58], whip: [1.77, 1.33, 3.32], fan: [1.55, 1.33, 3.09], ring: [1.26, 0.8, 1.59], umbrella: [1.21, 1.05, 1.51], lute: [1.31, 1.31, 2.19], cannon: [1.85, 3.15, 1.11] }; expect(Object.keys(PAST).sort()).toEqual(Object.keys(WEAPONS).sort());
    const slow: string[] = []; for (const s of SPECIES) (['axe', 'pick', 'sickle'] as const).forEach((t, i) => { for (const [lv, tier] of [[10, 1], [20, 2], [36, 3]]) if (toolRate(toolItem(t, tier), toolBonus(t, { sp: s.id, lv })) < PAST[s.forms.weapon.kind][i] * 1.3) slow.push(`${s.id} ${t}${tier}`); });
    /* 仅有的例外是四样后期灵兽压到十级、配石器、又毫不对口的情形，正常玩不到 */ expect(slow.sort()).toEqual(['bonewolf axe1', 'frostwyrm axe1', 'mimicchest pick1', 'primordragon axe1']);
  });
  it('不会卡关：每种资源都有工具够得着的最低阶，而那一阶的工具本身不必先采它', () => {
    for (const n of NODES) { if (n.kind === 'lock') continue; const t = pickTool(n, { axe: 3, pick: 3, sickle: 2, hoe: 2, can: 2 }); if (!t) continue; expect(tierMul(topTier(t), n.tier), n.id).toBeGreaterThan(0); }
    /* 从只有石器起步，逐阶推：能采动的资源给出的材料，够不够做下一阶 */ const deep = (id: string, kit: Kit, seen: Set<string>): boolean => { if (seen.has(id)) return false; seen = new Set(seen).add(id); const l = NODES.filter(n => n.drops.some(d => d.item === id)); if (l.some(n => { const t = pickTool(n, kit); return n.kind !== 'lock' && (t ? tierMul(kit[t] ?? 0, n.tier) : tierMul(0, n.tier)) > 0; })) return true; if (SPECIES.some(s => s.drops.some(d => d.item === id))) return true; return RECIPES.some(r => r.out.id === id && r.in.every(x => deep(x.id, kit, seen))); };
    for (const tier of [2, 3]) { const kit: Kit = { axe: tier - 1, pick: tier - 1, sickle: tier - 1, hoe: 1, can: 1 }; for (const d of ITEMS) if (d.tool?.tier === tier) { const r = RECIPES.find(x => x.out.id === d.id)!; for (const x of r.in) expect(deep(x.id, kit, new Set()), `${d.name} 要 ${x.id}`).toBe(true); } }
  });
  it('工具表自洽：每件工具认得出种类与阶位，名字与物品一致', () => { for (const d of ITEMS) if (d.tool) { const o = toolOf(d.id)!; expect(o.tier).toBe(d.tool.tier); expect(owned({ [o.t]: o.tier }, o.t)!.id).toBe(d.id); expect(hasTool({ [o.t]: o.tier }, d.id)).toBe(true); } expect(tierNote(getNode('tree_green')!, 0)).toBeUndefined(); expect(soft(getNode('grass_tuft')!)).toBe(true); for (const k in WEAPONS) expect(reachOf(WEAPONS[k as keyof typeof WEAPONS].combo as never), k).toBeGreaterThan(2.5); });
});

describe('种田', () => {
  it('翻地、播种、浇水、收割一键走完：每一步都由攻击键自己认出来', () => {
    const e = start(), { w, p } = e; p.save.kit = { ...ALL }; svc.give(p, 'seed_radish', 3); const seed = item('seed_radish'), did: string[] = [], bed = () => [...home(w).plots][0];
    for (let i = 0; i < 40 && !did.includes('收割'); i++) {
      const b = bed(); if (b && b.crop && b.water > 0.6) b.growth = 1; const site = b ? [{ id: b.id, k: 'plot' as const, def: b.crop, x: b.x, z: b.z, d: Math.hypot(b.x - p.x, b.z - p.z), g: b.growth, w: b.water }] : []; if (b) tp(w, p, b.x, b.z - 1.5);
      const a = decide(scene({ x: p.x, z: p.z, sites: site, item: seed, till: { x: p.x, z: p.z + 1.6, ok: true }, kit: p.save.kit })); if (did.at(-1) !== a.label) did.push(a.label);
      if (a.do === 'sow') e.cmd({ c: 'useItem', slot: p.save.bag.findIndex(x => x?.id === 'seed_radish'), aim: aim(p, { x: a.x!, z: a.z! }) }); else e.cmd({ c: 'tool', item: a.tool!.id, aim: aim(p, { x: a.x!, z: a.z!, id: a.id || undefined }) }); e.run(0.6);
    }
    expect(did).toEqual(['翻地', '播种', '浇水', '收割']); expect(svc.count(p, 'radish')).toBeGreaterThan(0);
  });
  it('普攻挥过庄稼不误收', () => { const e = start(), { w, p } = e, b = addPlot(w, e.x, w.terrain.height(e.x, e.z), e.z, 'p0'); sow(w, b, 'radish'); b.growth = 1; tp(w, p, e.x, e.z - 1.5); arm(e, 'leafox', 20); for (let i = 0; i < 20; i++) { svc.basicAttack(w, p, aim(p, b)); e.run(0.2); } expect(b.crop).toBe('radish'); });
});
