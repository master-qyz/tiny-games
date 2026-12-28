import { beforeAll, describe, expect, it } from 'vitest';
import { boot, FakeConn } from './helpers';
import { BUILDINGS, CROPS, getBuilding, getCrop, getItem, getQuest, getRecipe, getSpecies, getTech, injectDefs, REACTIONS, RECIPES, SPECIES } from '../src/shared/data';
import type { ActiveSlot, BeastInst, BuildFunc, BuildingDef, CropDef, SpeciesDef, WorkKind } from '../src/shared/types';
import { canPlace, envFromViews, overheadSpot, snapBuilding, wallBetween } from '../src/shared/building';
import { breedBlock, hatchTime, rollChild, SPECIAL_BREEDS } from '../src/shared/breeding';
import { Rng } from '../src/shared/math';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { interacts, itemUses } from '../src/sim/registry';
import { viewOf } from '../src/sim/views';
import type { BeastEnt, BldEnt, CastCtx, DropEnt, NodeEnt, PlayerEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { addBld, dependents, envOf } from '../src/sim/systems/home/structure';
import { envTempAt, fieldAt, home, litAt, ofType, type Plot } from '../src/sim/systems/home/common';
import { addBoost, addPlot, boostGrow, growPlot, harvest, MAX_PLOTS, sow, till } from '../src/sim/systems/home/plots';
import { advanceHome } from '../src/sim/systems/facility';
import { hurtBld } from '../src/sim/systems/build';
import { rekeyPlayer } from '../src/sim/repair';
import { swing } from '../src/sim/systems/progress/use';
import type { Aim } from '../src/shared/protocol';

// ───── 测试用最小定义 ─────
const B = (id: string, size: [number, number, number], snap: BuildingDef['snap'], func: BuildFunc, o: Partial<BuildingDef> = {}): BuildingDef => ({ id, name: '试·' + id, desc: '', cat: 'decor', size, snap, solid: true, cost: [{ id: 'wood', n: 10 }], hp: 100, func, model: id, ...o });
const S: BuildFunc = { t: 'struct' };
const C = (id: string, o: Partial<CropDef> = {}): CropDef => ({ id, name: id, desc: '', out: { id: 'wood', n: [2, 2] }, seed: 'seed_' + id, grow: 100, thirst: 0.005, look: { shape: 'leafy', c1: '#fff', c2: '#fff', h: 0.5 }, ...o });
const form = (sp: string, slot: ActiveSlot, kind: string) => ({ kind, name: sp + slot, desc: '', stats: {}, awaken: [{ desc: '', mods: [] }, { desc: '', mods: [] }] as any, skill: { id: `${sp}.${slot}`, name: slot, desc: '', life: '', element: 'wood' as const, tags: ['proj' as const], cd: 3, cost: 10, ops: [{ op: 'proj' as const, count: 1, speed: 30, radius: 0.6, dist: 24, payload: { power: 1.5 } }] } });
const K = (id: string, work: Partial<Record<WorkKind, number>>, o: Partial<SpeciesDef> = {}): SpeciesDef => ({
  id, no: 950, name: '试·' + id, title: '', desc: '', element: 'wood', family: 'beast', rarity: 1, world: 'verdant', base: { hp: 100, atk: 100, def: 100, spi: 100, spd: 5 }, body: { plan: 'quad', size: 1, colors: { main: '#fff', belly: '#fff', accent: '#fff', glow: '#fff', eye: '#000' }, features: [] } as any, signature: 'weapon',
  forms: { weapon: form(id, 'weapon', 'sword'), armor: form(id, 'armor', 'bark'), wing: form(id, 'wing', 'leaf'), relic: form(id, 'relic', 'orb') } as any, rune: { id, name: '试纹' + id, desc: '', life: '', mods: [{ k: 'multi', add: 2 }] } as any, ult: { name: '', desc: '', dur: 8, stats: {}, start: [], basic: [] } as any,
  attacks: [{ id: 'bite', name: '咬', ops: [{ op: 'melee', reach: 2, angle: 1.5, payload: { power: 1 } }], range: 2, cd: 1.2, windup: 0.4 }], companion: { role: 'assault', aura: {}, desc: '' }, work, ranch: { product: 'fiber', every: 20, feed: ['grass'], likes: ['berry'] }, temper: 'neutral', active: 'any', capture: { base: 0.4, hint: '' }, drops: [], ...o,
});
const SEED = (c: string) => ({ id: 'seed_' + c, name: '种·' + c, desc: '', cat: 'seed', rarity: 1, stack: 99, value: 1, icon: { shape: 'seed', c1: '#fff' }, seed: { crop: c } });
beforeAll(() => {
  injectDefs('building', [
    B('tb_base', [2, 0.3, 2], 'grid', S, { cat: 'struct', walkTop: true }), B('tb_floor', [2, 0.3, 2], 'grid', S, { cat: 'struct', walkTop: true }), B('tb_wall', [2, 3, 0.2], 'edge', S, { cat: 'struct' }), B('stairs_tb', [2, 3, 2], 'grid', S, { cat: 'struct', walkTop: true }), B('tb_door', [2, 3, 0.2], 'edge', { t: 'door' }, { cat: 'struct' }),
    B('tb_chest', [1, 1, 1], 'top', { t: 'chest', slots: 6 }), B('tb_furnace', [2, 2, 2], 'top', { t: 'station', kind: 'furnace', speed: 1 }, { cat: 'station' }), B('tb_loom', [2, 2, 2], 'top', { t: 'station', kind: 'assembler', speed: 1 }, { cat: 'station', power: 3 }), B('tb_wind', [2, 4, 2], 'top', { t: 'decor', comfort: 1 }, { power: -4 }),
    B('tb_pillar', [1, 2.6, 1], 'top', { t: 'pillar' }), B('tb_rune', [0.8, 2, 0.8], 'top', { t: 'runepillar' }), B('tb_ranch', [0.8, 1.8, 0.8], 'top', { t: 'ranch', slots: 8, radius: 8 }), B('tb_trough', [2, 0.7, 0.8], 'top', { t: 'trough', slots: 3 }), B('tb_nest', [2, 1.2, 2], 'top', { t: 'nest' }),
    B('tb_bed', [1, 0.5, 2], 'top', { t: 'bed' }, { solid: false }), B('tb_lamp', [0.4, 2, 0.4], 'top', { t: 'light', radius: 8 }, { solid: false }), B('tb_heat', [1, 1, 1], 'top', { t: 'heater', radius: 8, temp: 20 }), B('tb_one', [1, 1, 1], 'top', { t: 'decor', comfort: 1 }, { limit: 1 }), B('tb_tech', [1, 1, 1], 'top', { t: 'decor', comfort: 1 }, { tech: 'tt' }),
    B('tb_scarecrow', [0.8, 2, 0.8], 'top', { t: 'decor', comfort: 1 }), B('tb_plant', [2, 0.5, 2], 'top', { t: 'plot', slots: 4 }), B('tb_sign', [1, 1.5, 0.2], 'top', { t: 'sign' }, { solid: false }), B('tb_heal', [2, 1, 2], 'top', { t: 'healer' }),
  ]);
  injectDefs('tech', [{ id: 'tt', name: '试科技', desc: '', branch: 'build', tier: 1, col: 1, cost: [], insight: 0, req: [] } as any]);
  injectDefs('crop', [C('tc_a'), C('tc_berry', { regrow: 0.5 }), C('tc_fire', { likes: 'fire' }), C('tc_mut', { mutate: [{ element: 'fire', into: 'tc_gold', chance: 1 }] }), C('tc_gold', { out: { id: 'stone', n: [5, 5] } }), C('tc_home', { climate: ['verdant'] })]);
  injectDefs('item', ['tc_a', 'tc_berry', 'tc_fire', 'tc_mut', 'tc_gold', 'tc_home'].map(SEED));
  injectDefs('recipe', [{ id: 'tr_melt', out: { id: 'stone', n: 1 }, in: [{ id: 'wood', n: 2 }], station: 'furnace', time: 10, cat: 'material' } as any, { id: 'tr_gear', out: { id: 'fiber', n: 1 }, in: [{ id: 'wood', n: 1 }], station: 'assembler', time: 5, cat: 'material' } as any]);
  injectDefs('species', [K('tk_water', { water: 3 }, { element: 'water' }), K('tk_grow', { grow: 3 }), K('tk_reap', { reap: 3 }, { element: 'wind' }), K('tk_chop', { chop: 3, mine: 2 }), K('tk_haul', { haul: 3 }, { element: 'shadow' }), K('tk_fire', { heat: 3, light: 1 }, { element: 'fire' }), K('tk_bolt', { power: 4 }, { element: 'thunder' }), K('tk_craft', { craft: 3 }), K('tk_care', { ranch: 3 }), K('tk_cool', { cool: 2 }, { element: 'ice' }),
    K('tk_other', {}, { family: 'aqua', element: 'water' }), K('tk_foe', {}, { temper: 'aggressive' }), K('tk_calm', {}, { temper: 'timid' })]);
  injectDefs('reaction', ([['wind', 'wood'], ['light', 'water'], ['light', 'wood'], ['water', 'wood']] as const).map(p => ({ id: 'rx_' + p.join('_'), name: '', pair: [...p], desc: '', life: '', color: '#fff', ops: [], worldRadius: 5 }) as any));
});

// ───── 工具 ─────
type Env = ReturnType<typeof boot>;
const tp = (w: World, p: PlayerEnt, x: number, z: number) => { p.x = x; p.z = z; p.y = w.ground(x, z); p.safePos = [x, p.y, z]; p.impulseUntil = w.time + 1; p.lastCombat = p.lastHurt = -99; w.reindex(p); };
/** 清空野兽与资源点，把玩家送到一片开阔缓坡；关掉刷新导演 */
function plain(e: Env): [World, number, number] {
  const w = e.w(), t = w.terrain; if (w.state.spawn) w.state.spawn.next = 1e9; for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u); w.weather = 'clear'; let best: [number, number] = [0, 0], bs = 1e9;
  for (let gx = -t.half + 40; gx < t.half - 40; gx += 12) for (let gz = -t.half + 40; gz < t.half - 40; gz += 12) {
    const x = Math.round(gx / 2) * 2, z = Math.round(gz / 2) * 2; let s = w.isVoid(x - 60, z) || w.isVoid(x - 30, z) ? 99 : 0;   // 有几处把玩家挪到西边六十米外
    for (const o of t.pois) if (Math.hypot(o.x - x, o.z - z) < 45) s += 50; for (const o of t.solids) if (Math.hypot(o.x - x, o.z - z) < 30) s += 20;
    for (let k = 0; k < 32; k++) { const r = 2 + (k % 4) * 6, a = k * 0.785, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, b = t.biome(px, pz); s += t.slope(px, pz) * 4 + (w.isVoid(px, pz) ? 50 : w.isWater(px, pz) ? 5 : 0) + (['path', 'rock', 'water', 'crystal'].includes(b) ? 3 : 0); } if (s < bs) { bs = s; best = [x, z]; }
  }
  for (const n of [...w.ents.values()]) if ((n.kind === 'node' || n.kind === 'chest' || n.kind === 'drop' || n.kind === 'npc') && Math.hypot(n.x - best[0], n.z - best[1]) < 45) w.remove(n);
  if (w.state.gather) w.state.gather.gone?.clear?.(); for (const p of e.ps) tp(w, p, best[0], best[1] - 1); return [w, ...best];
}
const give = (p: PlayerEnt, id: string, n: number) => expect(svc.give(p, id, n)).toBe(0);
const has = (p: PlayerEnt, id: string) => svc.count(p, id);
const blds = (w: World, id: string) => [...home(w).all].filter(e => e.def.id === id);
/** 通过真实命令建造，返回实体（失败为 undefined） */
function put(e: Env, id: string, dx: number, dz: number, o: { rot?: number; y?: number; i?: number; free?: boolean } = {}): BldEnt | undefined {
  const w = e.w(), p = e.ps[o.i ?? 0], [x, z] = origin; if (!o.free) for (const c of getBuilding(id)!.cost) give(p, c.id, c.n); const old = new Set(home(w).all);
  e.cmd({ c: 'build', bld: id, x: x + dx, y: o.y ?? w.terrain.height(x + dx, z + dz), z: z + dz, rot: (o.rot ?? 0) as 0 }, o.i ?? 0); return [...home(w).all].find(k => !old.has(k));
}
let origin: [number, number] = [0, 0];
const start = (n = 1): [Env, World, PlayerEnt] => { const e = boot(n), [w, x, z] = plain(e); origin = [x, z]; for (const p of e.ps) p.save.bag.fill(null); return [e, w, e.p]; };
const beast = (p: PlayerEnt, sp: string, o: Partial<BeastInst> = {}, lv = 10) => { const i = svc.newInst(sp, lv, { shiny: false, traits: [], mood: 80, hunger: 90, ...o }); p.save.beasts.push(i); return i; };
const field = (w: World, dx: number, dz: number, n: number): Plot[] => Array.from({ length: n }, (_, i) => { const x = Math.floor(origin[0] + dx + (i % 5)) + 0.5, z = Math.floor(origin[1] + dz + Math.floor(i / 5)) + 0.5; return addPlot(w, x, w.terrain.height(x, z), z, 'p0'); });
const act = (w: World, p: PlayerEnt, e: BldEnt | Plot, a?: string, arg?: unknown) => (interacts.get(e.kind === 'bld' ? 'bld:' + e.def.func.t : 'plot')!)(w, p, e as never, a, arg as never);
const last = (e: Env, i = 0) => e.conns[i].of('toast').at(-1) as any;
const flush = (e: Env) => e.run(0.05);
const spell = (p: PlayerEnt | null, el: any, o: Partial<CastCtx> = {}) => svc.makeCtx(p, el, { key: 'weapon', skillId: 'x.weapon', ...o });
const day = (e: Env, t = 0.4) => { e.game.save.time = t; };
const chestOf = (e: BldEnt, id: string) => (e.data._items as any[]).reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
/** 存盘并在新进程等价环境中重开 */
function reload(e: Env, away = 0): { game: Game; w: World; p: PlayerEnt; conn: FakeConn } {
  e.game.saveNow(); const save = JSON.parse(JSON.stringify(e.game.save)); save.played += away; const game = new Game(save, { solo: true, cheats: true }), conn = new FakeConn('r');
  game.handle(conn, { c: 'join', name: '灵师0', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); const p = game.players.get('p0')!; return { game, w: game.worldOf(p), p, conn };
}

describe('建造', () => {
  it('校验材料并从附近箱子取料；吸附到 2m 网格；发出 build 事件', () => {
    const [e, w, p] = start(), ev: string[] = []; e.game.bus.on('build', x => ev.push(x.bld));
    expect(put(e, 'tb_base', 0.4, 4.3, { free: true })).toBeUndefined(); flush(e); expect(last(e).text ?? last(e).t).toContain('材料不足');
    const b = put(e, 'tb_base', 0.4, 4.3)!; expect(b).toBeTruthy(); expect(has(p, 'wood')).toBe(0); expect(Math.abs(b.x % 2)).toBe(1); expect(Math.abs(b.z % 2)).toBe(1); expect(ev).toEqual(['tb_base']);
    const c = put(e, 'tb_chest', -4, 0)!; expect(svc.countNear(p, 'wood')).toBe(0); c.data._items[0] = { id: 'wood', n: 7 }; give(p, 'wood', 3); expect(svc.countNear(p, 'wood')).toBe(10);
    expect(put(e, 'tb_base', 2.4, 4.3, { free: true })).toBeTruthy(); expect(svc.countNear(p, 'wood')).toBe(0);
  });
  it('科技、数量上限、距离、秘境、死亡与非法参数', () => {
    const [e, w, p] = start(); expect(put(e, 'tb_tech', 0, 3)).toBeUndefined(); e.game.save.tech.push('tt'); expect(put(e, 'tb_tech', 0, 3)).toBeTruthy();
    expect(put(e, 'tb_one', 3, 3)).toBeTruthy(); expect(put(e, 'tb_one', -3, 3)).toBeUndefined(); expect(put(e, 'tb_chest', 0, 30)).toBeUndefined();
    const n = home(w).all.size; for (const v of [NaN, Infinity]) e.cmd({ c: 'build', bld: 'tb_chest', x: v, y: 0, z: 0, rot: 0 }); e.cmd({ c: 'build', bld: 'nope', x: p.x, y: p.y, z: p.z, rot: 0 }); expect(home(w).all.size).toBe(n);
    p.realm = { squad: 'P', bag: [], safe: [], beasts: [], startedAt: 0, kills: 0 } as any; expect(put(e, 'tb_chest', -3, 3, { free: true })).toBeUndefined(); p.realm = undefined; const hp = p.hp; p.hp = 0; expect(put(e, 'tb_chest', -3, 3, { free: true })).toBeUndefined(); p.hp = hp; expect(put(e, 'tb_chest', -3, 3, { free: true })).toBeTruthy();
  });
  it('盖顶：从屋外指着墙、在屋里指着地面，都落在墙围着的那一格的墙顶', () => {
    const [, w] = start(), O = origin.map(v => Math.round(v / 2) * 2), Y = w.terrain.height(O[0], O[1]) + 20, roof = getBuilding('roof_wood')!, floor = getBuilding('floor_wood')!; let id = 1; const v = (def: string, x: number, y: number, z: number, q = 0) => ({ id: id++, k: 'bld', def, x: O[0] + x, y: Y + y, z: O[1] + z, rot: q * Math.PI / 2 }) as any;
    const hut = [v('foundation_wood', 1, 0, 1), v('foundation_wood', 3, 0, 1), v('wall_wood', 1, 0.3, 0), v('wall_wood', 3, 0.3, 0), v('wall_wood', 1, 0.3, 2), v('wall_wood', 3, 0.3, 2), v('wall_wood', 0, 0.3, 1, 1), v('door_wood', 4, 0.3, 1, 1)], env = envFromViews(w.terrain, hut), at = (d: typeof roof, x: number, y: number, z: number, en = env) => { const r = overheadSpot(d, O[0] + x, Y + y, O[1] + z, en); return r && [r.x - O[0], +(r.y - Y).toFixed(2), r.z - O[1]]; };
    expect(at(roof, 1, 2, -0.1)).toEqual([1, 3.3, 1]); expect(at(roof, 3.3, 1, 2.1)).toEqual([3, 3.3, 1]); expect(at(roof, 1.2, 0.3, 1)).toEqual([1, 3.3, 1]); expect(at(roof, 4.1, 3.2, 1)).toEqual([3, 3.3, 1]); expect(at(roof, 9, 0, 9)).toBeNull();
    expect(at(floor, 1, 2.8, -0.1)).toEqual([1, 3.3, 1]); expect(at(floor, 1, 0.3, 1)).toBeNull(); const p = snapBuilding(roof, O[0] + 1, Y + 3.3, O[1] + 1, 0, env); expect(p.y - Y).toBeCloseTo(3.3); expect(canPlace(roof, p, env).ok).toBe(true);
    const face = (x: number, z: number, rot = 0) => overheadSpot(roof, O[0] + x, Y + 0.3, O[1] + z, env, rot)?.rot; expect(face(1, 1)).toBe(0); const wide = envFromViews(w.terrain, [v('wall_wood', 1, 0.3, 0), v('foundation_wood', 1, 0, 1), v('foundation_wood', 1, 0, 3), v('wall_wood', 1, 0.3, 4)]); expect(overheadSpot(roof, O[0] + 1, Y + 0.3, O[1] + 1, wide)?.rot).toBe(0); expect(overheadSpot(roof, O[0] + 1, Y + 0.3, O[1] + 3, wide)?.rot).toBe(2);   // 檐朝外，两排拼成人字
    const bed = getBuilding('bed_straw')!; expect(canPlace(bed, { x: O[0] + 3, y: Y + 0.3, z: O[1] + 1, rot: 0 }, env).why ?? '').toContain('重叠'); expect(canPlace(bed, { x: O[0] + 2, y: Y + 0.3, z: O[1] + 1, rot: 1 }, env).ok).toBe(true);   // 床不嵌进墙里
    expect(wallBetween(env, O[0] + 1, O[1] + 1, O[0] + 1, O[1] + 3, Y + 1)).toBe(true); expect(wallBetween(env, O[0] + 1, O[1] + 1, O[0] + 3, O[1] + 1, Y + 1)).toBe(false); expect(wallBetween(env, O[0] + 1, O[1] + 1, O[0] + 1, O[1] + 3, Y + 5)).toBe(false);
    const more = envFromViews(w.terrain, [...hut, v('roof_wood', 1, 3.3, 1)]); expect(at(roof, 1, 2, -0.1, more)).not.toEqual([1, 3.3, 1]);   // 已盖好的那格不再重复
  });
  it('地基→墙→楼板→二层墙逐层叠放；同位重叠被拒；墙可共边；吸附幂等', () => {
    const [e, w] = start(); const base = put(e, 'tb_base', 1, 5)!; expect(base).toBeTruthy(); expect(put(e, 'tb_base', 1, 5)).toBeUndefined();
    const top = base.y + 0.3, a = put(e, 'tb_wall', 1, 6, { y: top })!, b = put(e, 'tb_wall', 2, 5, { rot: 1, y: top })!; expect(a.y).toBeCloseTo(top, 3); expect(b).toBeTruthy(); expect(b.rot).toBeCloseTo(Math.PI / 2); expect(put(e, 'tb_wall', 1, 6, { y: top })).toBeUndefined();
    const f = put(e, 'tb_floor', 1, 5, { y: top + 3 })!; expect(f.y).toBeCloseTo(top + 3, 3); const g = put(e, 'tb_wall', 1, 6, { y: top + 3.3 })!; expect(g.y).toBeCloseTo(top + 3.3, 3);
    for (const k of [base, a, b, f, g]) { const s = snapBuilding(k.def, k.x, k.y, k.z, Math.round(k.rot / (Math.PI / 2)), { ...envOf(w), blds: (x, z, r) => envOf(w).blds(x, z, r).filter(o => o.id !== k.id) }); expect([s.x, s.z]).toEqual([k.x, k.z]); expect(s.y).toBeCloseTo(k.y, 3); }
    expect(dependents(w, base).length).toBeGreaterThan(0);
  });
  it('客户端视图环境与服务器给出同样结论', () => {
    const [e, w, p] = start(); put(e, 'tb_base', 1, 5); put(e, 'tb_chest', -3, 3); expect(svc.spawnNode(w, 'tree_green', origin[0] - 4, origin[1] + 6)).toBeTruthy(); const views = [...w.ents.values()].map(v => viewOf(v)), cl = envFromViews(w.terrain, views), sv = envOf(w); let agree = 0, okN = 0;
    for (const id of ['tb_base', 'tb_wall', 'tb_chest', 'tb_furnace']) for (let i = -6; i <= 6; i++) for (let j = -2; j <= 8; j++) { const d = getBuilding(id)!, x = origin[0] + i, z = origin[1] + j, y = w.terrain.height(x, z), a = snapBuilding(d, x, y, z, i & 3, cl), b = snapBuilding(d, x, y, z, i & 3, sv); expect([a.x, a.z, a.rot]).toEqual([b.x, b.z, b.rot]); expect(Math.abs(a.y - b.y)).toBeLessThan(0.011); const r = canPlace(d, a, cl, p), q = canPlace(d, b, sv, p); expect(r).toEqual(q); agree++; if (r.ok) okN++; }
    expect(agree).toBe(4 * 13 * 11); expect(okN).toBeGreaterThan(80); expect(okN).toBeLessThan(agree);
  });
  it('不与玩家、资源点重叠；陡坡、虚空边缘缺少支撑', () => {
    const [e, w, p] = start(2); tp(w, e.ps[1], origin[0] + 5, origin[1] + 5); expect(put(e, 'tb_chest', 5, 5)).toBeUndefined(); expect(put(e, 'tb_chest', 5, 3)).toBeTruthy();
    let steep: [number, number] | undefined; const t = w.terrain; for (let x = -t.half + 20; x < t.half - 20 && !steep; x += 3) for (let z = -t.half + 20; z < t.half - 20; z += 3) if (t.slope(x, z) > 1.6 && (t.water === null || t.height(x, z) > t.water + 3)) { steep = [x, z]; break; }
    if (steep) { tp(w, p, ...steep); p.x += 3; const r = canPlace(getBuilding('tb_furnace')!, snapBuilding(getBuilding('tb_furnace')!, steep[0], t.height(...steep), steep[1], 0, envOf(w)), envOf(w), p); expect(r.ok).toBe(false); }
  });
  it('队友可拆除并返还 70%；被依托的下层不可先拆；箱中物品掉落', () => {
    const [e, w] = start(2), q = e.ps[1], base = put(e, 'tb_base', 1, 4)!, wall = put(e, 'tb_wall', 1, 5, { y: base.y + 0.3 })!; e.cmd({ c: 'demolish', id: base.id }, 1); expect(base.dead).toBeFalsy(); e.cmd({ c: 'demolish', id: wall.id }, 1); expect(wall.dead).toBe(true); expect(has(q, 'wood')).toBe(7); e.cmd({ c: 'demolish', id: base.id }, 1); expect(base.dead).toBe(true); expect(has(q, 'wood')).toBe(14);
    const c = put(e, 'tb_chest', -3, 3)!; c.data._items[2] = { id: 'stone', n: 9 }; e.cmd({ c: 'demolish', id: c.id }); expect([...w.ents.values()].filter(d => d.kind === 'drop' && (d as DropEnt).stack.id === 'stone').reduce((n, d) => n + (d as DropEnt).stack.n, 0)).toBe(9);
    const far = put(e, 'tb_chest', -3, 5)!; tp(w, q, origin[0] + 40, origin[1]); e.cmd({ c: 'demolish', id: far.id }, 1); expect(far.dead).toBeFalsy(); e.cmd({ c: 'demolish', id: 999999 }); e.cmd({ c: 'demolish', id: q.id }); expect(q.dead).toBeFalsy();
  });
  it('受损、mend 修复、摧毁后上层坍塌', () => {
    const [e, w, p] = start(), base = put(e, 'tb_base', 1, 4)!, wall = put(e, 'tb_wall', 1, 5, { y: base.y + 0.3 })!; hurtBld(w, wall, 60); expect(wall.hp).toBe(40); hurtBld(w, wall, -5); hurtBld(w, wall, NaN); expect(wall.hp).toBe(40);
    expect(svc.worldHit(w, p, wall, { mend: 2 }, spell(p, 'wood'))).toBe(true); expect(wall.hp).toBeCloseTo(60); const deps = dependents(w, base); hurtBld(w, base, 1e6); expect(base.dead).toBe(true); e.run(1); expect(wall.dead ?? false).toBe(deps.includes(wall));
  });
  it('发怒的野兽会撞坏挡路的建筑', () => {
    const [e, w, p] = start(), c = put(e, 'tb_chest', 3, 3)!, u = svc.spawnBeast(w, 'tk_foe', 20, c.x + 1.2, c.z)!; for (let i = 0; i < 80 && !c.dead; i++) { u.lastCombat = w.time; u.mood = 'angry'; u.x = c.x + 1.2; u.z = c.z; w.reindex(u); p.hp = p.stats.maxHp; e.run(0.05); } expect(c.hp).toBeLessThan(100);
  });
  it('门开关、告示文字、床位重生点、医治、火炉升温', () => {
    const [e, w, p] = start(), d = put(e, 'tb_door', 1, 4)!; act(w, p, d); expect(d.data.open).toBe(true); act(w, p, d); expect(d.data.open).toBe(false);
    const s = put(e, 'tb_sign', -2, 2)!; act(w, p, s, 'text', '你好<b>' + 'x'.repeat(99)); expect(s.data.text.length).toBeLessThanOrEqual(60); expect(s.data.text).not.toContain('<'); act(w, p, s, 'text', undefined); expect(s.data.text).toBe('');
    const b = put(e, 'tb_bed', -3, 0)!; act(w, p, b); expect(p.save.bedWorld).toBe(w.key); expect(p.save.bed![0]).toBe(b.x); e.cmd({ c: 'demolish', id: b.id }); expect(p.save.bed).toBeUndefined();
    const h = put(e, 'tb_heal', 3, 0)!, i = beast(p, 'tk_grow', { wound: 100, hp: 0.2 }); p.hp = 5; p.save.jade = 40; act(w, p, h, 'heal'); expect(p.hp).toBe(p.stats.maxHp); expect(i.wound).toBe(100); act(w, p, h, 'wound', i.uid); expect(i.wound).toBeUndefined(); expect(p.save.jade).toBe(10);
    const f = put(e, 'tb_heat', 0, -4)!; expect(envTempAt(w, f.x, f.z)).toBe(20); expect(envTempAt(w, f.x + 30, f.z)).toBe(0); expect(envTempAt(w, f.x, f.z, 20)).toBe(6); expect(envTempAt(w, f.x, f.z, 40)).toBe(0);
  });
});

describe('种田', () => {
  it('锄头开垦对齐 1m 网格、不重复、不压建筑；空地 30 分钟荒废', () => {
    const [e, w] = start(), c = put(e, 'tb_furnace', 0, 4)!; svc.groundFx(w, e.p, origin[0] + 0.5, origin[1] - 3.5, 1.4, { till: 1 }, spell(e.p, 'rock', { skillId: 'tool:hoe' })); const l = [...home(w).plots]; expect(l.length).toBe(3); for (const q of l) { expect(Math.abs(q.x % 1)).toBe(0.5); expect(Math.abs(q.z % 1)).toBe(0.5); }
    expect(till(w, c.x, c.z, 0.8, 9, 'p0')).toBe(0); expect(till(w, l[0].x, l[0].z, 0.3, 1, 'p0')).toBe(0); advanceHome(w, 1700); expect(home(w).plots.size).toBe(3); advanceHome(w, 200); expect(home(w).plots.size).toBe(0);
  });
  it('幻技战斗中不翻地；工具可翻', () => {
    const [e, w, p] = start(); p.lastCombat = w.time; const g = (skillId: string) => svc.groundFx(w, p, origin[0], origin[1], 2, { till: 1 }, spell(p, 'rock', { skillId, key: skillId.startsWith('tool:') ? 'basic' : 'weapon' })); g('x.weapon'); expect(home(w).plots.size).toBe(0); g('tool:hoe'); expect(home(w).plots.size).toBe(3); p.lastCombat = -99; g('x.weapon'); expect(home(w).plots.size).toBe(6);
  });
  it('播种消耗种子（最近空地）；sowArea；重复播种被拒', () => {
    const [e, w, p] = start(), l = field(w, 1, 1, 6); give(p, 'seed_tc_a', 5); const use = itemUses.get('plant')!, item = getItem('seed_tc_a')!; expect(use(w, p, item, 0, { x: l[2].x, y: 0, z: l[2].z, rot: 0 } as any)).toBe(true); expect(l[2].crop).toBe('tc_a'); expect(l.filter(q => q.crop).length).toBe(1);
    const n = has(p, 'seed_tc_a'); expect(svc.sowArea(w, p, l[2].x, l[2].z, 6)).toBe(n); expect(has(p, 'seed_tc_a')).toBe(0); expect(svc.sowArea(w, p, l[2].x, l[2].z, 6)).toBe(0); expect(sow(w, l[2], 'tc_berry')).toBe(false); expect(sow(w, l[5], '无此作物')).toBe(false);
  });
  it('湿润生长、干燥停滞、夜晚减半、灯光补偿、气候加成', () => {
    const [e, w] = start(); day(e, 0.3); const [a, b, c] = field(w, 1, 1, 3); sow(w, a, 'tc_a'); a.water = 1; sow(w, b, 'tc_a'); b.water = 0; sow(w, c, 'tc_home'); c.water = 1; e.run(20); expect(a.growth).toBeCloseTo(0.2, 1); expect(a.water).toBeCloseTo(0.9, 1); expect(b.growth).toBe(0); expect(c.growth / a.growth).toBeCloseTo(1.5, 1);
    day(e, 0.8); const g = a.growth; e.run(20); expect(a.growth - g).toBeCloseTo(0.1, 1); expect(a.growth - g).toBeLessThan(0.13); put(e, 'tb_lamp', 0, 3); expect(litAt(w, a.x, a.z)).toBe(true); e.run(3); const g2 = a.growth; e.run(20); expect(a.growth - g2).toBeGreaterThan(0.18);
  });
  it('水/催熟/收割作用；徒手收割；regrow；harvest 事件', () => {
    const [e, w, p] = start(), [a, b] = field(w, 1, 1, 2), ev: any[] = []; e.game.bus.on('harvest', x => ev.push(x)); sow(w, a, 'tc_a'); sow(w, b, 'tc_berry'); const k = spell(p, 'water'); expect(svc.worldHit(w, p, a, { water: 0.6 }, k)).toBe(true); expect(a.water).toBeCloseTo(0.75);
    svc.worldHit(w, p, a, { grow: 50 }, spell(p, 'wood')); expect(a.growth).toBeGreaterThanOrEqual(0.5); expect(svc.worldHit(w, p, a, { reap: 1 }, spell(p, 'wind'))).toBeTypeOf('boolean'); expect(a.crop).toBe('tc_a'); boostGrow(a, 1e4); boostGrow(b, 1e4); expect(a.growth).toBe(1);
    svc.worldHit(w, p, a, { reap: 1 }, spell(p, 'wind')); expect(a.crop).toBeUndefined(); expect(has(p, 'wood')).toBeGreaterThanOrEqual(2); act(w, p, b); expect(b.crop).toBe('tc_berry'); expect(b.growth).toBe(0.5); expect(ev.map(v => v.crop)).toEqual(['tc_a', 'tc_berry']); expect(harvest(w, b)).toBeNull();
  });
  it('肥料每茬一次；品质封顶 5；元素喜好加品质', () => {
    const [e, w, p] = start(), [a] = field(w, 1, 1, 1), f = { ...getItem('seed_tc_a')!, id: 'tf', cat: 'fert', fert: { quality: 9, grow: 10 } } as any, use = itemUses.get('fert')!, aim = { x: a.x, y: 0, z: a.z, rot: 0 } as any; sow(w, a, 'tc_fire'); expect(use(w, p, f, 0, aim)).toBe(true); expect(use(w, p, f, 0, aim)).toBe(false); boostGrow(a, 1e4); expect(harvest(w, a)!.q).toBe(5); expect(a.fert).toBe(false);
    sow(w, a, 'tc_fire'); const q = a.quality; w.time += 5; svc.worldHit(w, p, a, { heat: 1 }, spell(p, 'fire')); expect(a.quality).toBeGreaterThan(q); expect(a.growth).toBeGreaterThan(0.1);
  });
  it('暖阳不伤苗也不夺水；寒气保鲜：不伤苗、停蒸发、收割品质更好', () => {
    const [e, w, p] = start(); day(e, 0.3); const [a, b, c, d] = field(w, 1, 1, 4); for (const q of [a, b, c, d]) { sow(w, q, 'tc_a'); q.growth = 0.5; q.water = 0.8; }
    svc.worldHit(w, p, a, { heat: 2, light: 1 }, spell(p, 'fire')); expect(a.growth).toBeGreaterThanOrEqual(0.5); expect(a.water).toBeCloseTo(0.8); svc.worldHit(w, p, b, { heat: 2 }, spell(p, 'fire')); expect(b.growth).toBeLessThan(0.5); expect(b.water).toBeLessThan(0.7);
    svc.worldHit(w, p, c, { chill: 1.5 }, spell(p, 'ice')); expect(c.growth).toBe(0.5); expect(c.cold).toBeGreaterThan(20); const wet = c.water, dry = d.water; e.run(15); expect(c.water).toBeCloseTo(wet, 5); expect(d.water).toBeLessThan(dry - 0.03); expect(c.growth).toBeGreaterThan(0.6);
    c.growth = d.growth = 1; c.quality = d.quality = 1.7; w.rng.chance = () => false; const qc = harvest(w, c)!.q, qd = harvest(w, d)!.q; expect(qc).toBeGreaterThan(qd); expect(c.cold ?? 0).toBe(0);
  });
  it('站在旱地上朝外浇水：身前那块与脚下这块都湿，背后的不湿', () => {
    const [e, w, p] = start(); day(e, 0.3); const at = (dz: number) => { const q = addPlot(w, p.x, p.y, p.z + dz, p.pid); sow(w, q, 'tc_a'); q.water = 0; return q; }, under = at(0), ahead = at(1.6), behind = at(-1.6);
    give(p, 'can1', 1); e.run(1); swing(w, p, 'can', { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 } as Aim); expect(ahead.water).toBeGreaterThan(0.4); expect(under.water).toBeGreaterThan(0.4); expect(behind.water).toBeLessThan(0.1);
  });
  it('反应余热不伤苗也不夺水；寒气在离线大步推进时只免去它该免的那一段耗水', () => {
    const [e, w, p] = start(); day(e, 0.3); const [a, b] = field(w, 1, 1, 2); for (const q of [a, b]) { sow(w, q, 'tc_a'); q.growth = 0.5; q.water = 0.8; }
    svc.worldHit(w, p, a, { heat: 3, gust: 3, reap: 1 }, spell(p, 'fire', { key: 'reaction', skillId: 'firewhirl' })); expect(a.growth).toBeGreaterThanOrEqual(0.5); expect(a.water).toBeCloseTo(0.8);
    const env = { night: 0, rain: false, spirit: false, world: 'verdant' }, leak = (step: number) => { b.growth = 0; b.water = 1; b.cold = 10; for (let t = 0; t < 40; t += step) growPlot(b, step, env); return 1 - b.water; }; const fine = leak(1), once = leak(40); expect(fine).toBeGreaterThan(0.05); expect(once).toBeCloseTo(fine, 2); expect(b.cold ?? 0).toBe(0);
  });
  it('火伤普通作物；工具不积累元素；积累足够则变异', () => {
    const [e, w, p] = start(), [a, b] = field(w, 1, 1, 2); sow(w, a, 'tc_a'); a.growth = 0.5; svc.worldHit(w, p, a, { heat: 1 }, spell(p, 'fire')); expect(a.growth).toBeLessThan(0.5); expect(a.growth).toBeGreaterThan(0.45);
    sow(w, b, 'tc_mut'); svc.worldHit(w, p, b, { water: 0.1 }, spell(p, 'rock', { key: 'basic', skillId: 'tool:can1' })); expect(b.boost).toEqual({}); for (let i = 0; i < 4; i++) { w.time += 1; addBoost(w, b, 'fire', 1); } boostGrow(b, 1e4); const r = harvest(w, b, { p })!; expect(r.crop).toBe('tc_gold'); expect(has(p, 'stone')).toBeGreaterThanOrEqual(5);
  });
  it('反应特例：飞花收割补种、虹霓品质 +1（仅一次）、繁生催熟、光合夜长', () => {
    const [e, w, p] = start(), l = field(w, 1, 1, 4), rx = (id: string) => e.game.bus.emit('reaction', { w, id, src: p, x: l[0].x, z: l[0].z, ctx: spell(p, 'wood', { key: 'reaction' }) }); for (const q of l) { sow(w, q, 'tc_a'); q.water = 1; }
    rx('rx_light_water'); rx('rx_light_water'); expect(l[0].quality).toBe(2); rx('rx_water_wood'); expect(l[0].growth).toBeCloseTo(0.12, 2); rx('rx_light_wood'); expect(l[0].lit).toBeGreaterThan(200);
    for (const q of l) boostGrow(q, 1e4); give(p, 'seed_tc_a', 2); rx('rx_wind_wood'); expect(l.filter(q => q.crop).length).toBeGreaterThanOrEqual(2); expect(l.every(q => q.growth < 1)).toBe(true); expect(has(p, 'wood')).toBeGreaterThan(6); rx('不存在');
  });
  it('种植床生成附属格位，随床拆除；数量上限', () => {
    const [e, w] = start(), b = put(e, 'tb_plant', 2, 3)!; const l = [...home(w).plots]; expect(l.length).toBe(4); for (const q of l) { expect(q.bld).toBe(b.id); expect(q.y).toBeCloseTo(b.y + 0.5); expect(Math.abs(q.x - b.x)).toBe(0.5); } advanceHome(w, 4000); expect(home(w).plots.size).toBe(4); e.cmd({ c: 'demolish', id: b.id }); expect(home(w).plots.size).toBe(0);
    for (let i = home(w).plots.size; i < MAX_PLOTS; i++) addPlot(w, i + 0.5, 0, 9999.5, 'p0'); expect(till(w, origin[0], origin[1], 3, 5, 'p0')).toBe(0);
  });
  it('稻草人护住将熟的庄稼', () => {
    const run = (guard: boolean) => { const [e, w, p] = start(), [a] = field(w, 6, 6, 1); if (guard) put(e, 'tb_scarecrow', 5, 4); tp(w, p, origin[0] - 14, origin[1]); sow(w, a, 'tc_a'); a.growth = 0.8; a.water = 0; const u = svc.spawnBeast(w, 'tk_calm', 5, a.x, a.z)!; for (let i = 0; i < 160; i++) { u.x = a.x + 1; u.z = a.z; u.mood = 'calm'; w.reindex(u); e.run(1); if (a.growth < 0.8) break; } return a.growth; };
    expect(run(false)).toBeLessThan(0.8); expect(run(true)).toBe(0.8);
  });
});

describe('工坊与供电', () => {
  it('扣料入队、逐件完成、领取、取消退料、满员与非法参数', () => {
    const [e, w, p] = start(), f = put(e, 'tb_furnace', 0, 4)!, ev: any[] = []; e.game.bus.on('craft', x => ev.push(x)); give(p, 'wood', 10); const go = (r: string, n: number, id = f.id) => svc.enqueueCraft(w, p, id, r, n);
    expect(go('tr_melt', 3)).toBe(true); expect(has(p, 'wood')).toBe(4); for (const n of [0, -1, 1.5, NaN, 1000]) expect(go('tr_melt', n)).toBe(false); expect(go('tr_gear', 1)).toBe(false); expect(go('无', 1)).toBe(false); expect(go('tr_melt', 9)).toBe(false);
    e.run(11); expect(f.data.out).toEqual([{ id: 'stone', n: 1 }]); expect(f.data.queue[0].n).toBe(2); e.run(10); expect(f.data.out[0].n).toBe(2); expect(ev.length).toBe(2); act(w, p, f, 'collect'); expect(has(p, 'stone')).toBe(2); act(w, p, f, 'cancel', 7); act(w, p, f, 'cancel', 0); expect(has(p, 'wood')).toBe(6); expect(f.data.queue).toEqual([]);
  });
  it('焰系幻技与焙火柱提速熔炉；超频叠加', () => {
    const [e, w, p] = start(), f = put(e, 'tb_furnace', 0, 4)!; expect(f.data.speed).toBe(1); expect(svc.worldHit(w, p, f, { heat: 1 }, spell(p, 'fire'))).toBe(true); expect(f.data.speed).toBe(2); e.run(11); expect(f.data.speed).toBe(1); svc.facilityBoost(w, f.x, f.z, 3, 2, 5); e.run(1); expect(f.data.speed).toBe(2); e.run(6); expect(f.data.speed).toBe(1);
    const k = put(e, 'tb_pillar', 3, 4)!, i = beast(p, 'tk_fire'); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); e.run(1.5); expect(fieldAt(w, 'heat', f.x, f.z)).toBeGreaterThan(1); expect(f.data.speed).toBeGreaterThan(1.2); expect(envTempAt(w, f.x, f.z)).toBeGreaterThan(8);
  });
  it('用电设施：无电停工，雷击临时供电，风车/雷兽柱持续供电', () => {
    const [e, w, p] = start(), f = put(e, 'tb_loom', 0, 4)!; give(p, 'wood', 20); expect(svc.enqueueCraft(w, p, f.id, 'tr_gear', 9)).toBe(true); e.run(8); expect(f.data.out).toEqual([]); expect(f.data.on).toBe(false);
    svc.worldHit(w, p, f, { charge: 1 }, spell(p, 'thunder')); expect(f.data.on).toBe(true); e.run(6); expect(f.data.out[0].n).toBe(1); e.run(20); expect(f.data.on).toBe(false); const m = put(e, 'tb_wind', 4, 4)!; e.run(1.5); expect(f.data.on).toBe(true); e.cmd({ c: 'demolish', id: m.id }); e.run(1.5); expect(f.data.on).toBe(false);
    const k = put(e, 'tb_pillar', 3, 2)!, i = beast(p, 'tk_bolt'); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); e.run(1.5); expect(f.data.on).toBe(true);
  });
  it('下单者离线：成品照常产出，上线后补发事件', () => {
    const [e, w] = start(2), f = put(e, 'tb_furnace', 0, 4)!, q = e.ps[1], ev: any[] = []; e.game.bus.on('craft', x => ev.push([x.p.pid, x.n])); give(q, 'wood', 4); expect(svc.enqueueCraft(w, q, f.id, 'tr_melt', 2)).toBe(true); e.game.drop(e.conns[1]); e.run(22); expect(f.data.out[0].n).toBe(2); expect(ev).toEqual([]);
    e.game.handle(new FakeConn('again'), { c: 'join', name: 'x', pid: 'p1', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); e.run(2); expect(ev).toEqual([['p1', 2]]);
  });
});

describe('灵枢柱', () => {
  const station = (e: Env, sp: string, dx = 3, dz = 3, o: Partial<BeastInst> = {}): [BldEnt, BeastInst] => { const k = put(e, 'tb_pillar', dx, dz)!, i = beast(e.p, sp, o); expect(k).toBeTruthy(); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); expect(k.core?.inst).toBe(i); expect(i.at).toBe('bld:' + k.data.uid); return [k, i]; };
  it('驻入/召回/替换；阵中、受伤、他人灵兽不可；切换工种', () => {
    const [e, w, p] = start(2), q = e.ps[1], ev: any[] = []; e.game.bus.on('station', x => ev.push(x.inst?.uid ?? null)); const [k, a] = station(e, 'tk_chop'); expect(k.data.work).toBe('chop'); expect(k.data.opts).toEqual(['chop', 'mine', 'guard']); expect(ev).toEqual([a.uid]); act(w, p, k, 'work', 'mine'); expect(k.data.work).toBe('mine'); act(w, p, k, 'work', 'heat'); act(w, p, k, 'work', 5); expect(k.data.work).toBe('mine');
    const b = beast(p, 'tk_water', { wound: 50 }); e.cmd({ c: 'station', bld: k.id, uid: b.uid }); expect(k.core!.inst).toBe(a); delete b.wound; p.save.presets[p.save.preset] = { weapon: b.uid }; e.cmd({ c: 'station', bld: k.id, uid: b.uid }); expect(k.core!.inst).toBe(a); p.save.presets[p.save.preset] = {};
    const c = beast(q, 'tk_reap'); e.cmd({ c: 'station', bld: k.id, uid: c.uid }, 1); expect(k.core!.inst).toBe(a); e.cmd({ c: 'station', bld: k.id, uid: a.uid }, 1); e.cmd({ c: 'station', bld: k.id, uid: null }, 1); expect(k.core!.inst).toBe(a); e.cmd({ c: 'station', bld: k.id, uid: b.uid }); expect(k.core!.inst).toBe(b); expect(a.at).toBe('box');
    const k2 = put(e, 'tb_pillar', 6, 3)!; e.cmd({ c: 'station', bld: k2.id, uid: b.uid }); expect(k2.core).toBeUndefined(); e.cmd({ c: 'station', bld: k.id, uid: null }); expect(b.at).toBe('box'); expect(k.core).toBeUndefined(); expect(k.data.r).toBeUndefined(); expect(ev.at(-1)).toBeNull(); e.cmd({ c: 'station', bld: p.id, uid: b.uid }); e.cmd({ c: 'station', bld: 1e9, uid: b.uid });
  });
  it('灌溉、催生、收割补种入箱', () => {
    const [e, w] = start(); day(e); const l = field(w, 2, 5, 5); for (const q of l) { sow(w, q, 'tc_a'); q.water = 0; } station(e, 'tk_water', 0, 3); e.run(14); expect(l.filter(q => q.water > 0.2).length).toBe(5);
    const g = l.map(q => q.growth); station(e, 'tk_grow', 2, 3); e.run(10); expect(l.reduce((n, q, i) => n + q.growth - g[i], 0)).toBeGreaterThan(0.7);
    const c = put(e, 'tb_chest', -3, 4)!; station(e, 'tk_reap', 4, 3); for (const q of l) boostGrow(q, 1e4); e.run(20); expect(chestOf(c, 'wood')).toBeGreaterThanOrEqual(10); expect(l.every(q => q.crop === 'tc_a')).toBe(true);
  });
  it('采伐作用于真实资源点并入箱；箱满则掉落；无资源时零星带回', () => {
    const [e, w] = start(), c = put(e, 'tb_chest', -3, 4)!, n = svc.spawnNode(w, 'tree_green', origin[0] + 5, origin[1] + 6) as NodeEnt; expect(n).toBeTruthy(); const [k] = station(e, 'tk_chop', 3, 3); e.run(30); expect(n.hp).toBeLessThan(n.def.hp); expect((c.data._items as any[]).filter(Boolean).length).toBeGreaterThan(0);
    c.data._items = c.data._items.map(() => ({ id: 'stone', n: 999 })); w.remove(n); for (const d of [...w.ents.values()]) if (d.kind === 'drop') w.remove(d); expect(k.core).toBeTruthy(); e.run(60); expect([...w.ents.values()].some(d => d.kind === 'drop' && (d as DropEnt).stack.id === 'wood') || svc.count(e.p, 'wood') > 0).toBe(true);
  });
  it('驻守灵兽采收入箱记作主人所得；主人自己丢下的不重复计', () => {
    const [e, w, p] = start(); day(e); const box = put(e, 'tb_chest', -3, 4)!, m = (k: string) => p.save.marks?.[k] ?? 0, l = field(w, 2, 5, 5); for (const q of l) { sow(w, q, 'tc_a'); boostGrow(q, 1e4); } const w0 = m('gather:wood'), h0 = m('harvest:tc_a'); station(e, 'tk_reap', 4, 3); e.run(20); expect(m('harvest:tc_a') - h0).toBeGreaterThanOrEqual(5); expect(m('gather:wood') - w0).toBeGreaterThanOrEqual(10);
    station(e, 'tk_haul', 3, 3); tp(w, p, origin[0] - 20, origin[1]); const at = [origin[0] + 4, w.terrain.height(origin[0] + 4, origin[1] + 6), origin[1] + 6] as const, f0 = m('gather:fiber'), s0 = m('gather:stone'); svc.spawnDrop(w, ...at, { id: 'fiber', n: 4 }); const d = svc.spawnDrop(w, at[0] + 1.5, at[1], at[2], { id: 'stone', n: 4 }) as unknown as DropEnt; d.from = p.pid; e.run(8); expect(chestOf(box, 'stone')).toBe(4); expect(m('gather:fiber') - f0).toBe(4); expect(m('gather:stone') - s0).toBe(0);
  });
  it('离线期间灵枢柱采收：身上有限量建筑目标时照样回得了家、进得了档，所得照记', () => {
    injectDefs('quest', [{ id: 'tq_off', name: '试', chapter: 'side', desc: '', goals: [{ text: '', g: { t: 'harvest', crop: 'tc_a', n: 999 } }], rewards: {}, tip: '' } as any]);
    const [e, w, p] = start(); day(e); put(e, 'tb_chest', -3, 4); const l = field(w, 2, 5, 5), ripen = () => { for (const q of l) { q.crop = undefined; sow(w, q, 'tc_a'); boostGrow(q, 1e4); } }; station(e, 'tk_reap', 4, 3); p.save.quests = [{ id: 'm49', prog: getQuest('m49')!.goals.map(() => 0) }, { id: 'tq_off', prog: [0] }];
    const got = (s: { quests: { id: string; prog: number[] }[] }) => s.quests.find(q => q.id === 'tq_off')!.prog[0], away = () => { const o = e.game.world('ember'); e.game.enter(p, o, 0, 0); ripen(); e.game.save.played += 600; };
    e.run(1); away(); expect(() => e.game.enter(p, w, ...origin)).not.toThrow(); expect(e.game.worldOf(p)).toBe(w); e.run(1.5); const a = got(p.save); expect(a).toBeGreaterThanOrEqual(5);
    ripen(); const r = reload(e, 3600); expect(r.conn.of('kick')).toEqual([]); expect(r.game.worldOf(r.p).key).toBe('verdant'); for (let i = 0; i < 30; i++) r.game.tick(); expect(got(r.p.save)).toBeGreaterThan(a);
  });
  it('搬运收走掉落与工坊成品', () => {
    const [e, w, p] = start(), c = put(e, 'tb_chest', -3, 4)!, f = put(e, 'tb_furnace', 0, 7)!; f.data.out.push({ id: 'stone', n: 3 }); station(e, 'tk_haul', 3, 3); tp(w, p, origin[0] - 20, origin[1]); svc.spawnDrop(w, origin[0] + 4, w.terrain.height(origin[0] + 4, origin[1] + 6), origin[1] + 6, { id: 'fiber', n: 4 }); e.run(8); expect(chestOf(c, 'stone')).toBe(3); expect(chestOf(c, 'fiber')).toBe(4); expect(f.data.out).toEqual([]);
  });
  it('纹柱在 8m 内借出灵纹：并行 +2；拆除后恢复', () => {
    const [e, w, p] = start(), [k] = station(e, 'tk_water', 3, 3), n = k.data.parallel, r = put(e, 'tb_rune', 0, 5)!, i = beast(p, 'tk_grow'); e.cmd({ c: 'station', bld: r.id, uid: i.uid }); e.run(1.1); expect(k.data.parallel).toBe(n + 2); expect(k.data.runes.length).toBe(1); expect(r.data.runes).toEqual(['试纹tk_grow']); e.cmd({ c: 'demolish', id: r.id }); expect(i.at).toBe('box'); e.run(1.1); expect(k.data.parallel).toBe(n); void w;
  });
  it('镇守柱射杀敌对野兽，不伤温顺野兽', () => {
    const [e, w, p] = start(), [k, i] = station(e, 'tk_calm', 3, 3, {}); expect(k.data.work).toBe('guard'); i.lv = 40; tp(w, p, origin[0] - 60, origin[1]); const a = svc.spawnBeast(w, 'tk_foe', 3, k.x + 6, k.z)!, b = svc.spawnBeast(w, 'tk_calm', 3, k.x - 6, k.z)!; const hp = b.hp; for (let s = 0; s < 40 && a.hp > 0; s++) e.run(0.5); expect(a.hp).toBeLessThan(a.stats.maxHp); expect(b.hp).toBe(hp);
  });
  it('镇守：贴身、墙后、高差、近战与光束招式都能命中', () => {
    const ops: Record<string, any> = { tk_g1: ['proj', { op: 'proj', count: 1, speed: 30, radius: 1.4, dist: 24, payload: { power: 1.5 } }], tk_g2: ['melee', { op: 'melee', reach: 3, angle: 2, payload: { power: 1.5 } }], tk_g3: ['beam', { op: 'beam', length: 18, width: 0.8, dur: 0.6, tick: 0.2, payload: { power: 0.6 } }] };
    injectDefs('species', Object.entries(ops).map(([id, [tag, op]]) => { const d = K(id, {}, { temper: 'timid' }); d.forms.weapon.skill = { ...d.forms.weapon.skill, tags: [tag], ops: [op] } as any; return d; }));
    for (const sp of Object.keys(ops)) for (const at of ['贴身', '墙后', '高处', '远处']) {
      const [e, w, p] = start(), [k, i] = station(e, sp, 3, 3); i.lv = 40; if (at === '墙后') { const b = put(e, 'tb_wall', 6, 3, { rot: 1 }); expect(b).toBeTruthy(); } tp(w, p, origin[0] - 60, origin[1]); const a = svc.spawnBeast(w, 'tk_foe', 3, k.x, k.z)!, dx = at === '贴身' ? 1.1 : 7;
      for (let s = 0; s < 240 && a.hp >= a.stats.maxHp; s++) { a.x = k.x + dx; a.z = k.z; a.y = w.ground(a.x, a.z) + (at === '高处' ? 6 : 0); w.reindex(a); e.game.tick(); } expect(a.hp, `${sp} ${at}`).toBeLessThan(a.stats.maxHp);
    }
  });
  it('驻守获得经验，饱食衰减并自取食槽；放生/失联后立柱空出', () => {
    const [e, w, p] = start(), [k, i] = station(e, 'tk_grow', 3, 3, { hunger: 50, lv: 1 }), l = field(w, 2, 6, 3); for (const q of l) { sow(w, q, 'tc_a'); q.water = 1; } const t = put(e, 'tb_trough', -2, 3)!; t.data.feed.push({ id: 'berry', n: 2 }); const xp = i.xp + i.lv * 1e6; e.run(20); expect(i.xp + i.lv * 1e6).toBeGreaterThan(xp); expect(i.hunger).toBeGreaterThan(50); expect(t.data.feed[0]?.n ?? 0).toBeLessThan(2);
    p.save.beasts.splice(p.save.beasts.indexOf(i), 1); e.run(1.1); expect(k.core).toBeUndefined();
  });
  it('主人离线仍在工作且归还到存档', () => {
    const [e, w] = start(2), q = e.ps[1], k = put(e, 'tb_pillar', 3, 3)!, i = beast(q, 'tk_water'); e.cmd({ c: 'station', bld: k.id, uid: i.uid }, 1); expect(k.core?.owner).toBe('p1'); const [a] = field(w, 3, 6, 1); sow(w, a, 'tc_a'); a.water = 0; e.game.drop(e.conns[1]); e.run(8); expect(a.water).toBeGreaterThan(0.2); e.cmd({ c: 'demolish', id: k.id }); expect(i.at).toBe('box'); expect(e.game.save.players.p1.beasts).toContain(i);
  });
});

describe('牧场与繁育', () => {
  it('放养产出、喂食、领取、召回；最多显示 6 只', () => {
    const [e, w, p] = start(), r = put(e, 'tb_ranch', 3, 3)!, l = Array.from({ length: 9 }, () => beast(p, 'tk_grow')); for (const b of l) e.cmd({ c: 'station', bld: r.id, uid: b.uid }); expect(r.data.beasts.length).toBe(8); expect(l[8].at).toBe('box'); e.run(3); const shown = [...w.units.values()].filter(u => u.kind === 'beast' && u.mode === 'ranch') as BeastEnt[]; expect(shown.length).toBe(6); for (const u of shown) expect(Math.hypot(u.x - r.x, u.z - r.z)).toBeLessThan(10);
    e.run(25); expect(r.data.out.reduce((n: number, s: any) => n + s.n, 0)).toBeGreaterThanOrEqual(8); act(w, p, r, 'collect'); expect(has(p, 'fiber')).toBeGreaterThanOrEqual(8); expect(r.data.out).toEqual([]);
    const t = put(e, 'tb_trough', -2, 3)!; give(p, 'berry', 10); act(w, p, t, 'put', 'berry'); act(w, p, t, 'put', 'stone'); l[0].hunger = 20; const m = l[0].mood; e.run(2); expect(l[0].hunger).toBeGreaterThan(20); expect(l[0].mood).toBeGreaterThan(m);
    e.cmd({ c: 'station', bld: r.id, uid: l[0].uid }); expect(l[0].at).toBe('box'); act(w, p, r, 'take'); expect(l.every(b => b.at === 'box')).toBe(true); e.run(3); expect([...w.units.values()].filter(u => u.kind === 'beast' && u.mode === 'ranch').length).toBe(0);
  });
  it('配对条件', () => {
    const a = svc.newInst('tk_grow', 10, { sex: 0, mood: 80 }), b = svc.newInst('tk_chop', 10, { sex: 1, mood: 80 }); expect(breedBlock(a, b)).toBeNull(); expect(breedBlock(a, a)).toBeTruthy(); expect(breedBlock(a, undefined)).toBeTruthy(); expect(breedBlock(a, { ...b, sex: 0 })).toBeTruthy(); expect(breedBlock(a, { ...b, mood: 50 })).toBeTruthy(); expect(breedBlock(a, { ...b, lv: 1 })).toBeTruthy(); expect(breedBlock(a, { ...b, wound: 9 })).toBeTruthy(); expect(breedBlock(a, svc.newInst('tk_other', 10, { sex: 1, mood: 80 }))).toBeTruthy();
  });
  it('产蛋、加温孵化、破壳得子；breed 事件；巢中有蛋不可拆；旁人不可取', () => {
    const [e, w, p] = start(2), n = put(e, 'tb_nest', 0, 4)!, a = beast(p, 'tk_grow', { sex: 0 }), b = beast(p, 'tk_chop', { sex: 1 }), ev: any[] = []; e.game.bus.on('breed', x => ev.push(x.inst)); e.cmd({ c: 'breed', bld: n.id, a: a.uid, b: 'x' }); expect(n.data.egg).toBeUndefined(); e.cmd({ c: 'breed', bld: n.id, a: a.uid, b: b.uid }); expect(n.data.egg.total).toBe(hatchTime(n.data.egg.sp)); expect(a.mood).toBe(55); e.cmd({ c: 'breed', bld: n.id, a: a.uid, b: b.uid });
    e.cmd({ c: 'demolish', id: n.id }); expect(n.dead).toBeFalsy(); e.cmd({ c: 'hatch', bld: n.id }); expect(ev.length).toBe(0); const left = n.data._left; svc.worldHit(w, p, n, { heat: 2 }, spell(p, 'fire')); expect(left - n.data._left).toBeCloseTo(12); advanceHome(w, 400); expect(n.data._left).toBe(0); e.cmd({ c: 'hatch', bld: n.id }, 1); expect(ev.length).toBe(0); const c = p.save.beasts.length; e.cmd({ c: 'interact', id: n.id }); expect(p.save.beasts.length).toBe(c); e.cmd({ c: 'hatch', bld: n.id }); expect(p.save.beasts.length).toBe(c + 1); expect(ev[0].gen).toBe(1); expect(ev[0].lv).toBe(1); expect(n.data.egg).toBeUndefined();
  });
  it('遗传统计：资质偏高、灵纹六成继承、异色与代数', () => {
    const r = new Rng(7), a = svc.newInst('tk_grow', 10, { sex: 0, shiny: true, traits: [], gen: 2, tal: { hp: 80, atk: 20, def: 50, spi: 50 } }), b = svc.newInst('tk_chop', 10, { sex: 1, shiny: true, traits: [], gen: 1, tal: { hp: 20, atk: 80, def: 50, spi: 50 } }), N = 3000; let hp = 0, rune = 0, sh = 0, mum = 0; for (let i = 0; i < N; i++) { const c = rollChild(r, a, b); hp += c.tal.hp; if (c.rune2) { rune++; expect(c.rune2).not.toBe(c.sp); } if (c.shiny) sh++; if (c.sp === a.sp) mum++; expect(c.gen).toBe(3); expect(c.traits.length).toBeLessThanOrEqual(3); for (const t of c.traits) expect(t.startsWith('mut')).toBe(false); for (const v of Object.values(c.tal)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); } }
    expect(hp / N).toBeGreaterThan(54); expect(hp / N).toBeLessThan(62); expect(rune / N).toBeCloseTo(0.6, 1); expect(sh / N).toBeCloseTo(0.2, 1); expect(mum / N).toBeCloseTo(0.5, 1);
  });
});

describe('存档与离线', () => {
  it('读档后布局、作物、队列、驻守、牧场、灵蛋完全一致，再存一次内容不变', () => {
    const [e, w, p] = start(); const base = put(e, 'tb_base', 1, 5)!; put(e, 'tb_wall', 1, 6, { y: base.y + 0.3 }); const c = put(e, 'tb_chest', -4, 3)!; c.data._items[1] = { id: 'wood', n: 5, q: 3 }; c.data.n = 1; const f = put(e, 'tb_furnace', -4, 6)!; give(p, 'wood', 6); tp(w, p, f.x + 2, f.z); expect(svc.enqueueCraft(w, p, f.id, 'tr_melt', 3)).toBe(true); tp(w, p, origin[0], origin[1] - 1); put(e, 'tb_plant', 5, 1);
    const k = put(e, 'tb_pillar', 4, 4)!, i = beast(p, 'tk_chop'); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); act(w, p, k, 'work', 'mine'); const r = put(e, 'tb_ranch', 5, 7)!, j = beast(p, 'tk_grow'), n = put(e, 'tb_nest', -1, 8)!, x = beast(p, 'tk_grow', { sex: 0 }), y = beast(p, 'tk_chop', { sex: 1 }); tp(w, p, r.x, r.z - 2); e.cmd({ c: 'station', bld: r.id, uid: j.uid }); expect(j.at).toBe('bld:' + r.data.uid); tp(w, p, n.x, n.z - 2.5); e.cmd({ c: 'breed', bld: n.id, a: x.uid, b: y.uid }); expect(n.data.egg).toBeTruthy(); tp(w, p, origin[0], origin[1] - 1);
    const l = [...home(w).plots]; sow(w, l[1], 'tc_mut'); l[1].growth = 0.4; l[1].water = 0.7; l[1].quality = 2.5; l[1].boost = { fire: 2 }; field(w, -1, -4, 2); e.game.saveNow(); const snap = JSON.parse(JSON.stringify(e.game.save.worldState)), key = w.key;
    const o = reload(e); expect(home(o.w).all.size).toBe(home(w).all.size); const k2 = [...ofType(o.w, 'pillar')][0]; expect(k2.core!.inst).toBe(o.p.save.beasts.find(b => b.uid === i.uid)); expect(k2.data.work).toBe('mine'); expect(k2.core!.inst.at).toBe('bld:' + k2.data.uid); const q = [...home(o.w).plots].find(v => v.crop)!; expect([q.crop, q.growth, q.water, q.quality, q.boost]).toEqual(['tc_mut', 0.4, 0.7, 2.5, { fire: 2 }]); expect(home(o.w).byT.get('nest')!.size).toBe(1);
    o.game.saveNow(); for (const s of ['build', 'farm']) expect(JSON.parse(JSON.stringify(o.game.save.worldState[`${key}:${s}`]))).toEqual(snap[`${key}:${s}`]);
  });
  it('换主（单机存档开房）：驻守、牧场、灵蛋、订单、农田、床榻都随角色走', () => {
    const [e, w, p] = start(), k = put(e, 'tb_pillar', 4, 4)!, i = beast(p, 'tk_chop'), r = put(e, 'tb_ranch', 5, 7)!, j = beast(p, 'tk_grow'), n = put(e, 'tb_nest', -1, 8)!, bed = put(e, 'tb_bed', -3, 5)!; e.cmd({ c: 'station', bld: k.id, uid: i.uid }); tp(w, p, r.x, r.z - 2); e.cmd({ c: 'station', bld: r.id, uid: j.uid });
    n.data._egg = { inst: svc.newInst('tk_grow', 1), pid: 'p0' }; n.data._left = 0; bed.data._pid = 'p0'; field(w, -1, -4, 2); const f = put(e, 'tb_furnace', -4, 6)!; give(p, 'wood', 6); tp(w, p, f.x + 2, f.z); expect(svc.enqueueCraft(w, p, f.id, 'tr_melt', 3)).toBe(true); e.game.saveNow();
    const save = JSON.parse(JSON.stringify(e.game.save)); rekeyPlayer(save, 'p0', 'host'); expect(JSON.stringify(save.worldState)).not.toContain('"p0"'); const g = new Game(save, { solo: false }), c = new FakeConn('h'); g.handle(c, { c: 'join', name: 'h', pid: 'host', look: { hue: 0, hair: 0, skin: 0, robe: 0 } });
    const q = g.players.get('host')!, v = g.worldOf(q), one = (t: 'pillar' | 'ranch' | 'nest') => [...ofType(v, t)][0]; expect(one('pillar').core!.inst).toBe(q.save.beasts.find(b => b.uid === i.uid)); expect(one('ranch').data._beasts[0]).toMatchObject({ uid: j.uid, pid: 'host' }); expect([...home(v).all].filter(b => !b.data.world).map(b => b.owner)).toEqual(Array(5).fill('host'));
    tp(v, q, one('nest').x, one('nest').z - 2); const m = q.save.beasts.length; g.handle(c, { c: 'hatch', bld: one('nest').id }); expect(q.save.beasts.length).toBe(m + 1);
  });
  it('驻守名单丢失的灵兽进入世界时自动回囊，在岗的不受影响', () => {
    const [e, w, p] = start(), k = put(e, 'tb_pillar', 4, 4)!, i = beast(p, 'tk_chop'), k2 = put(e, 'tb_pillar', 2, 4)!, i2 = beast(p, 'tk_chop'); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); e.cmd({ c: 'station', bld: k2.id, uid: i2.uid }); e.game.saveNow(); const at = i.at;
    const s = JSON.parse(JSON.stringify(e.game.save)), l = s.worldState[`${w.key}:build`] as any[]; delete l.find(b => b.data.uid === k.data.uid).data._core; const g = new Game(s, { solo: true }); g.handle(new FakeConn('r'), { c: 'join', name: 'x', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); const q = (u: string) => g.players.get('p0')!.save.beasts.find(b => b.uid === u)!.at; expect(at).toBe('bld:' + k.data.uid); expect(q(i.uid)).toBe('box'); expect(q(i2.uid)).toBe('bld:' + k2.data.uid);
  });
  it('离开一小时：作物成熟、工坊完工、牧场产出、灵蛋可孵', () => {
    const [e, w, p] = start(), f = put(e, 'tb_furnace', -4, 6)!; give(p, 'wood', 40); tp(w, p, f.x + 2, f.z); expect(svc.enqueueCraft(w, p, f.id, 'tr_melt', 20)).toBe(true); tp(w, p, origin[0], origin[1] - 1); const r = put(e, 'tb_ranch', 5, 7)!, j = beast(p, 'tk_grow'), n = put(e, 'tb_nest', -1, 8)!, x = beast(p, 'tk_grow', { sex: 0 }), y = beast(p, 'tk_chop', { sex: 1 }); tp(w, p, r.x, r.z - 2); e.cmd({ c: 'station', bld: r.id, uid: j.uid }); expect(j.at).toBe('bld:' + r.data.uid); tp(w, p, n.x, n.z - 2.5); e.cmd({ c: 'breed', bld: n.id, a: x.uid, b: y.uid }); expect(n.data.egg).toBeTruthy(); tp(w, p, origin[0], origin[1] - 1); const [a, b] = field(w, -1, -4, 2); sow(w, a, 'tc_a'); a.water = 1; sow(w, b, 'tc_a'); b.water = 0.1;
    const o = reload(e, 3600), h = home(o.w), of = [...ofType(o.w, 'station')][0]; expect(of.data.out[0].n).toBe(20); expect(of.data.queue).toEqual([]); expect([...ofType(o.w, 'ranch')][0].data.out.length).toBeGreaterThan(0); expect([...ofType(o.w, 'nest')][0].data._left).toBe(0); const g = [...h.plots].map(q => q.growth).sort(); expect(g[1]).toBe(1); expect(g[0]).toBeGreaterThan(0.1); expect(g[0]).toBeLessThan(0.4);
  });
  it('离线自动化农场：灌溉+收割柱循环多茬入箱；时长异常不出错', () => {
    const [e, w, p] = start(), c = put(e, 'tb_chest', -3, 4)!, l = field(w, 2, 6, 5); for (const q of l) sow(w, q, 'tc_a'); for (const [sp, dx] of [['tk_water', 0], ['tk_reap', 5]] as const) { const k = put(e, 'tb_pillar', dx, 3)!, i = beast(p, sp); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); } advanceHome(w, 1800); expect(chestOf(c, 'wood')).toBeGreaterThan(40); for (const s of [0, -5, NaN]) advanceHome(w, s); const t = performance.now(); advanceHome(w, 86400); expect(performance.now() - t).toBeLessThan(1500); expect(l.every(q => Number.isFinite(q.growth) && q.water >= 0 && q.water <= 1)).toBe(true);
  });
  it('world 切换回来触发同一套推进（空世界期间按时长补算）', () => {
    const [e, w] = start(), [a] = field(w, -1, -4, 1); sow(w, a, 'tc_a'); a.water = 1; e.run(0.1); e.game.drop(e.conns[0]); expect(w.players.size).toBe(0); e.game.save.played += 400; e.game.handle(new FakeConn('b'), { c: 'join', name: 'x', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); expect(a.growth).toBe(1);
  });
});

describe('真实数据', () => {
  it('建筑/作物/配方引用齐全，每种建筑都能合法落地', () => {
    if (!BUILDINGS.length) return; const [e, w, p] = start(), bad: string[] = []; for (const d of BUILDINGS) { for (const c of d.cost) if (!getItem(c.id)) bad.push(`${d.id} 材料 ${c.id}`); if (d.tech && !getTech(d.tech)) bad.push(`${d.id} 科技 ${d.tech}`); }
    for (const c of CROPS) { if (!getItem(c.seed) || !getItem(c.out.id)) bad.push(`作物 ${c.id}`); for (const m of c.mutate ?? []) if (!getCrop(m.into)) bad.push(`变异 ${m.into}`); } for (const r of RECIPES) if (r.station !== 'hand' && !BUILDINGS.some(d => d.func.t === 'station' && d.func.kind === r.station)) bad.push(`配方 ${r.id} 无工坊 ${r.station}`);
    for (const d of BUILDINGS) { const y = w.terrain.height(origin[0], origin[1] + 5), env = envOf(w), pl = snapBuilding(d, origin[0], y, origin[1] + 5, 0, env), r = canPlace(d, pl, env, p); if (!r.ok) bad.push(`${d.id}: ${r.why}`); } expect(bad).toEqual([]);
  });
  it('真实反应表：飞花/虹霓/光合/繁生对农田生效', () => {
    if (!REACTIONS.length) return; const [e, w, p] = start(), [a] = field(w, 1, 1, 1), of = (x: string, y: string) => REACTIONS.find(r => r.pair.includes(x as never) && r.pair.includes(y as never))!, rx = (x: string, y: string) => e.game.bus.emit('reaction', { w, id: of(x, y).id, src: p, x: a.x, z: a.z, ctx: spell(p, 'wood', { key: 'reaction' }) });
    sow(w, a, 'tc_a'); a.water = 1; rx('light', 'water'); expect(a.quality).toBe(2); rx('water', 'wood'); expect(a.growth).toBeGreaterThan(0.1); rx('light', 'wood'); expect(a.lit).toBeGreaterThan(200); boostGrow(a, 1e4); give(p, 'seed_tc_a', 1); const n = has(p, 'wood'); rx('wind', 'wood'); expect(has(p, 'wood')).toBeGreaterThan(n); expect(a.crop).toBe('tc_a'); expect(a.growth).toBe(0);
  });
  it('特殊配方的亲代与子代皆存在', () => { if (SPECIES.length < 50) return; expect(SPECIAL_BREEDS.length).toBeGreaterThanOrEqual(8); for (const r of SPECIAL_BREEDS) for (const s of [r.a, r.b, r.into]) expect(getSpecies(s), s).toBeTruthy(); });
  it('每种灵兽都可驻守并给出工种；真实小院连跑两分钟', () => {
    if (SPECIES.length < 50 || !BUILDINGS.length) return; const [e, w, p] = start(), k = put(e, 'tb_pillar', 3, 3)!; for (const s of SPECIES) { const i = beast(p, s.id); e.cmd({ c: 'station', bld: k.id, uid: i.uid }); expect(k.core?.inst.sp, s.id).toBe(s.id); for (const o of k.data.opts) { act(w, p, k, 'work', o); expect(k.data.work).toBe(o); expect(k.data.eff).toBeGreaterThan(0); } e.run(0.6); } e.cmd({ c: 'station', bld: k.id, uid: null }); expect(p.save.beasts.every(b => b.at === 'box')).toBe(true);
    const c = CROPS.find(v => v.id === 'radish') ?? CROPS[0], l = field(w, 2, 6, 10); for (const q of l) { sow(w, q, c.id, 'p0'); q.water = 1; } day(e, 0.3); e.run(120); expect(l[0].growth).toBeGreaterThan(110 / c.grow * 0.9); expect(getRecipe(RECIPES[0].id)).toBeTruthy();
  });
});

describe('杂项路径', () => {
  it('夜里头一回用的床：一按就设归处并睡下；白天只设归处', () => {
    const [e, w, p] = start(), b = put(e, 'tb_bed', -3, 1)!; tp(w, p, b.x, b.z - 1); p.lastHurt = p.lastCombat = -99; e.game.save.time = 0.5; act(w, p, b); expect(p.save.bedWorld).toBe(w.key); e.run(0.4); expect(p.anim).not.toBe('sleep'); delete p.save.bed; delete p.save.bedWorld;
    e.game.save.time = 0.9; const d = e.game.save.day; act(w, p, b); expect(p.save.bed![0]).toBe(b.x); e.run(0.3); e.cmd({ c: 'move', x: p.x + 0.12, y: p.y, z: p.z, rot: 0, a: 'idle', seq: 1e6 }); e.run(0.2); expect(p.anim).toBe('sleep'); e.run(3); expect(e.game.save.day).toBe(d + 1); expect(e.game.save.time).toBeLessThan(0.4);
  });
  it('就寝跳到清晨时农田与工坊同步推进', () => {
    const [e, w, p] = start(), b = put(e, 'tb_bed', -3, 1)!, f = put(e, 'tb_furnace', 0, 4)!, [a] = field(w, 3, 2, 1); sow(w, a, 'tc_a'); a.water = 1; give(p, 'wood', 40); expect(svc.enqueueCraft(w, p, f.id, 'tr_melt', 20)).toBe(true); day(e, 0.8); act(w, p, b, 'sleep'); const d = e.game.save.day; for (let i = 0; i < 20 && e.game.save.day === d; i++) e.run(0.5);
    expect(e.game.save.day).toBe(d + 1); expect(e.game.save.time).toBeLessThan(0.5); expect(a.growth).toBe(1); expect(f.data.out[0].n).toBe(20);
  });
  it('温馨度增益；集市每日货架可购且同日不变', () => {
    injectDefs('building', [B('tb_cozy', [1, 1, 1], 'top', { t: 'decor', comfort: 12 }), B('tb_market', [2, 2, 2], 'top', { t: 'market' })]); const [e, w, p] = start(); put(e, 'tb_cozy', -3, 2); e.run(2.2); expect(p.buffs.some(b => b.id === 'comfort' && b.name === '安居')).toBe(true);
    const m = put(e, 'tb_market', 3, 2)!; act(w, p, m); const l = JSON.stringify(m.data._sell); expect(m.data._sell.length).toBe(12); for (const g of m.data._sell) { expect(getItem(g.id)).toBeTruthy(); expect(g.price).toBeGreaterThan(getItem(g.id)!.value); } act(w, p, m); expect(JSON.stringify(m.data._sell)).toBe(l); e.game.save.day++; act(w, p, m); expect(JSON.stringify(m.data._sell)).not.toBe(l);
  });
  it('纹柱：灌注带来第二工种，守护灵纹为建筑减伤', () => {
    const inf = K('tk_inf', { chop: 1 }), wd = K('tk_ward', { chop: 1 }); inf.rune = { ...inf.rune, mods: [{ k: 'infuse', element: 'water' }] } as any; wd.rune = { ...wd.rune, mods: [{ k: 'guard', shield: 2 }] } as any; injectDefs('species', [inf, wd]);
    const [e, w, p] = start(), k = put(e, 'tb_pillar', 3, 3)!, r = put(e, 'tb_rune', 0, 5)!, q = put(e, 'tb_rune', 1, 2)!, [a] = field(w, 3, 6, 1); sow(w, a, 'tc_a'); a.water = 0; for (const [b, sp] of [[k, 'tk_calm'], [r, 'tk_inf'], [q, 'tk_ward']] as const) { const i = beast(p, sp); e.cmd({ c: 'station', bld: b.id, uid: i.uid }); expect(b.core?.inst).toBe(i); }
    e.run(1.2); expect(k.data.extra).toBe('water'); expect(k.data.shield).toBeCloseTo(0.3); expect(fieldAt(w, 'ward', r.x, r.z)).toBeCloseTo(0.3); const hp = r.hp; hurtBld(w, r, 10); expect(hp - r.hp).toBeCloseTo(7); e.run(8); expect(a.water).toBeGreaterThan(0.1); expect(r.hp).toBeGreaterThan(hp - 7);
  });
});

describe('真实镇守', () => {
  it('每一种灵兽的兵位幻技都能由立柱命中远近敌人', () => {
    const miss: string[] = []; for (const sp of SPECIES) for (const dx of [2, 9]) {
      const [e, w, p] = start(), k = put(e, 'tb_pillar', 3, 3)!, i = beast(p, sp.id, {}, 40); p.save.lv = 40; e.cmd({ c: 'station', bld: k.id, uid: i.uid }); act(w, p, k, 'work', 'guard'); tp(w, p, origin[0] - 60, origin[1]); const a = svc.spawnBeast(w, 'tk_foe', 30, k.x, k.z)!;
      let hurt = false; for (let s = 0; s < 400 && !hurt; s++) { a.x = k.x + dx; a.z = k.z; a.y = w.ground(a.x, a.z); w.reindex(a); e.game.tick(); hurt = a.hp < a.stats.maxHp; } if (!hurt) miss.push(`${sp.id}@${dx}`);
    } expect(miss).toEqual([]);
  }, 60000);
});

describe('性能', () => {
  it('10 玩家 + 120 单位 + 1500 静态实体：平均 tick < 8ms', () => {
    const [e, w, p] = start(10); let n = 0; const add = (id: string, x: number, z: number) => { n++; return buildAt(w, getBuilding(id)!, x, z); }; const ps: BldEnt[] = [];
    for (let i = 0; i < 1000; i++) { const x = origin[0] - 60 + (i % 40) * 3, z = origin[1] - 40 + Math.floor(i / 40) * 3, id = i % 25 === 0 ? 'tb_pillar' : i % 25 === 5 ? 'tb_furnace' : i % 25 === 9 ? 'tb_chest' : i % 50 === 13 ? 'tb_ranch' : i % 50 === 17 ? 'tb_lamp' : 'tb_wall'; const b = add(id, x, z); if (id === 'tb_pillar') ps.push(b); }
    for (let i = 0; i < 500; i++) { const q = addPlot(w, origin[0] - 60.5 + (i % 50) * 1, w.terrain.height(origin[0], origin[1]), origin[1] - 50.5 + Math.floor(i / 50), 'p0'); sow(w, q, i % 2 ? 'tc_a' : 'tc_berry'); q.water = 1; } expect(n).toBe(1000);
    const kinds = ['tk_water', 'tk_grow', 'tk_reap', 'tk_chop', 'tk_haul', 'tk_fire', 'tk_bolt', 'tk_craft']; ps.forEach((k, i) => { const b = beast(p, kinds[i % 8]); tp(w, p, k.x + 1.5, k.z); e.cmd({ c: 'station', bld: k.id, uid: b.uid }); }); expect(ps.filter(k => k.core).length).toBeGreaterThan(30);
    e.ps.forEach((q, i) => tp(w, q, origin[0] - 40 + i * 8, origin[1])); for (let i = 0; i < 120; i++) svc.spawnBeast(w, 'tk_calm', 5, origin[0] + Math.sin(i) * 45, origin[1] + Math.cos(i) * 45); e.run(3); for (const c of e.conns) { c.msgs = []; c.send = () => {}; }   // 不累积消息，避免测到测试桩自身的内存回收
    let own = 0, peak = 0; const mine = new Set(['build', 'farm', 'facility', 'ranch']); let cur = 0; e.game.systems = e.game.systems.map(q => { const f = q.tick; return !f || !mine.has(q.id) ? q : { ...q, tick(a, b) { const t = performance.now(); f.call(q, a, b); cur += performance.now() - t; } }; });
    // 以 CPU 时间计量（同机并行跑其他测试时，墙钟会把被抢占的时间也算进来）；取三轮中最好的一轮，上限不放宽
    const cpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; }, ms = Math.min(...[0, 1, 2].map(() => { const t = cpu(); for (let i = 0; i < 100; i++) { cur = 0; e.game.tick(); own += cur / 300; peak = Math.max(peak, cur); } return (cpu() - t) / 100; }));
    console.log(`tick 平均 ${ms.toFixed(2)}ms(CPU)，其中家园四系统 ${own.toFixed(3)}ms（峰值 ${peak.toFixed(2)}ms）`); expect(ms).toBeLessThan(8); expect(own).toBeLessThan(1.5);
  }, 30000);
});
const buildAt = (w: World, d: BuildingDef, x: number, z: number) => addBld(w, d, { x, y: w.terrain.height(x, z), z, rot: 0 }, { owner: 'p0' });
