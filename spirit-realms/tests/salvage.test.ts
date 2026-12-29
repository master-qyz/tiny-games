/** 老存档在新地形上：旧边界山体上悬空的屋舍全额退料、停在虚空或陡坡的人回出生点、压着老房子的传送石让路、真实老存档载入 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { getBuilding, getItem, getQuest, WORLDS } from '../src/shared/data';
import { snapBuilding, supported } from '../src/shared/building';
import { toolOf } from '../src/shared/kit';
import type { GameSave, ItemStack } from '../src/shared/types';
import { Game } from '../src/sim/game';
import { envOf, placeOf } from '../src/sim/systems/home/structure';
import { home } from '../src/sim/systems/home/common';
import type { World } from '../src/sim/world';
import { boot, FakeConn } from './helpers';
import { rims } from './walker';

vi.setConfig({ testTimeout: 90000 });

const LOOK = { hue: 0, hair: 0, skin: 0, robe: 0 };
/** 一份全新的老存档：没有搬过家的记号 */
const blank = (seed = 7): GameSave => { const s = structuredClone(boot(1, seed).game.save); s.worldState = {}; s.worlds = WORLDS.map(d => d.id) as GameSave['worlds']; return s; };
const load = (s: GameSave, pids = ['p0']) => { const game = new Game(structuredClone(s), { solo: false, cheats: true }), conns = pids.map(pid => { const c = new FakeConn(pid); game.handle(c, { c: 'join', name: pid, pid, look: LOOK }); return c; }); game.tick(); return { game, conns, run: (sec: number) => { for (let i = 0; i < sec * 20; i++) game.tick(); } }; };
const total = (g: Game, pid: string) => { const m: Record<string, number> = {}, p = g.save.players[pid]; for (const s of [...p.bag, ...(p.owed ?? [])]) if (s) m[s.id] = (m[s.id] ?? 0) + s.n; return m; };
const cost = (ids: string[]) => { const m: Record<string, number> = {}; for (const id of ids) for (const c of getBuilding(id)!.cost) m[c.id] = (m[c.id] ?? 0) + c.n; return m; };
/** 旧图里是实地、新图里成了虚空的一小片（只在旧图四角才有，这个种子的熔砂界最大） */
const SEED = 5, LOST = 'ember';
function lostLand(w: World): [number, number] {
  const t = w.terrain, c = t.core!, lost = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < c.half - 2 && w.isVoid(x, z) && (c.void === null || c.height(x, z) > c.void);
  for (let x = 180; x < c.half; x += 2) for (let z = 180; z < c.half; z += 2) for (const [a, b] of [[x, z], [-x, z], [x, -z], [-x, -z]]) { let ok = lost(a, b); for (let i = -7; i <= 7 && ok; i += 3.5) for (let j = -7; j <= 7 && ok; j += 3.5) ok = lost(a + i, b + j); if (ok) return [a, b]; }
  throw new Error('没有这样的地方');
}
describe('旧边界山体上的屋舍', () => {
  it('悬在崖外的整座拆下：材料全额，连同箱中物、在制的料、驻守灵兽、灵蛋、庄稼；床没了归处重置；人回出生点；不在线也一样', () => {
    const s = blank(SEED), probe = boot(1, SEED).game.world(LOST), [x, z] = lostLand(probe), y = probe.terrain.core!.height(x, z), P = s.players.p0; s.players.p1 = { ...structuredClone(P), pid: 'p1' }; const o = 'p1';
    const at = (d: string, dx: number, dy: number, dz: number, data: Record<string, unknown> = {}) => ({ d, p: [x + dx, y + dy, z + dz, 0], o, h: 50, data: { uid: `u${d}${dx}_${dz}`, ...data } });
    const beast = (uid: string, at: string) => ({ ...structuredClone({ uid, sp: 'mossbun', lv: 3, xp: 0, sex: 0 as const, shiny: false, tal: { hp: 50, atk: 50, def: 50, spi: 50 }, traits: [], bond: 0, mastery: 0, hunger: 80, mood: 70, hp: 1, gen: 0 }), at });
    const blds = [at('floor_wood', 0, 0, 0), at('floor_wood', 2, 0, 0), at('wall_wood', 0, 0.3, -1), at('bed_straw', 0, 0.3, 0), at('chest_wood', 2, 0.3, 0, { _items: [{ id: 'crystal', n: 33 }, null, { id: 'bread', n: 4, q: 3 }] }),
      at('workbench', 5, 0, 0, { queue: [{ r: 'plank', n: 2, left: 5, total: 5, p: o }], out: [{ id: 'rope', n: 3 }] }), at('planter', 5, 0, 5), at('pillar', -5, 0, 0, { _core: { uid: 'b1', pid: o } }), at('nest', -5, 0, 5, { _egg: { inst: beast('egg', 'box'), pid: o }, _left: 50, egg: { sp: 'mossbun', left: 50, total: 90 } })].filter(b => getBuilding(b.d));
    s.players.p1.beasts = [beast('b1', 'bld:upillar-5_0')] as never; s.players.p1.bed = [x, y + 0.3, z]; s.players.p1.bedWorld = LOST;
    s.worldState = { [`${LOST}:build`]: blds, [`${LOST}:farm`]: [[x + 5.5, y + 0.5, z + 5.5, o, 'wheat', 1, 1, 1, {}, 0, 0, 0, 0, 'uplanter5_5', 0], [x + 0.5, y, z + 6.5, o, 'wheat', 0.4, 1, 1, {}, 0, 0, 0, 0]] };
    Object.assign(P, { world: LOST, x: x + 1, y: y + 1, z }); const g = load(s), w = g.game.world(LOST); expect(blds.length).toBe(9);
    expect([...home(w).all].filter(e => !e.data.world)).toEqual([]); expect([...home(w).plots]).toEqual([]); expect([...w.ents.values()].filter(e => e.kind === 'drop')).toEqual([]);   // 一样也没掉进虚空
    const p0 = g.game.players.get('p0')!, sp = w.terrain.pois.find(p => p.kind === 'spawn')!; expect(g.game.worldOf(p0)).toBe(w); expect(Math.hypot(p0.x - sp.x, p0.z - sp.z)).toBeLessThan(6); expect(g.conns[0].of('toast').some(m => m.text.includes('送你回出生点'))).toBe(true);
    const q = g.game.save.players.p1, want = cost(blds.map(b => b.d)); expect(q.bed).toBeUndefined(); expect(q.beasts.map(b => [b.uid, b.at])).toEqual([['b1', 'box'], ['egg', 'box']]); const got = total(g.game, 'p1'), start = total({ save: s } as Game, 'p1');
    const gain = (id: string) => (got[id] ?? 0) - (start[id] ?? 0); for (const id in want) expect(gain(id), id).toBeGreaterThanOrEqual(want[id]); expect(gain('crystal')).toBe((want.crystal ?? 0) + 33); expect(gain('bread')).toBe(4); expect(gain('rope')).toBe((want.rope ?? 0) + 3); expect(gain('wheat')).toBeGreaterThan(0); expect(gain('seed_wheat')).toBeGreaterThan(0);
    // 屋主后来上线：东西进行囊、告诉一声，只说一次；存盘再载入不会再拆一遍、也不会多给
    const again = structuredClone(g.game.save), h = load(again, ['p0', 'p1']); expect(h.conns[1].of('toast').filter(m => m.text.includes('9 件屋舍')).length + h.conns[1].of('toast').filter(m => m.text.includes('10 件屋舍')).length).toBe(1); h.run(3); expect(h.game.save.players.p1.owed).toBeUndefined(); expect(total(h.game, 'p1')).toEqual(got);
    h.game.saveNow(); const k = load(structuredClone(h.game.save), ['p1']); expect(k.conns[0].of('toast').some(m => m.text.includes('屋舍'))).toBe(false); expect(total(k.game, 'p1')).toEqual(got);
  });
  it('行囊塞满时先替人收着，腾出格子就送到', () => {
    const s = blank(SEED), w0 = boot(1, SEED).game.world(LOST), [x, z] = lostLand(w0), y = w0.terrain.core!.height(x, z), P = s.players.p0; P.bag = P.bag.map(() => ({ id: 'stone', n: getItem('stone')!.stack ?? 99 })); P.world = LOST;
    s.worldState = { [`${LOST}:build`]: [{ d: 'chest_wood', p: [x, y, z, 0], o: 'p0', h: 9, data: { uid: 'c', _items: [{ id: 'crystal', n: 5 }] } }] }; const g = load(s), p = g.game.players.get('p0')!, c = g.conns[0]; expect(c.of('toast').some(m => m.text.includes('先替你收着'))).toBe(true); expect(p.save.owed!.find(o => o.id === 'crystal')!.n).toBeGreaterThanOrEqual(5);
    c.clear(); g.run(5); expect(c.of('toast')).toEqual([]); expect(c.of('self').some(m => !!m.s.bag)).toBe(false); for (let i = 0; i < 6; i++) p.save.bag[i] = null; g.run(3); expect(p.save.owed).toBeUndefined(); expect(total(g.game, 'p0').crystal).toBeGreaterThanOrEqual(5); expect(c.of('toast').some(m => m.text.includes('送进行囊'))).toBe(true);
  });
  it('床在那片地上、那一界还没载入过：在别处倒下照常醒在出生点，不出错', () => {
    const s = blank(SEED), w0 = boot(1, SEED).game.world(LOST), [x, z] = lostLand(w0), y = w0.terrain.core!.height(x, z), P = s.players.p0; s.worldState = { [`${LOST}:build`]: [{ d: 'bed_straw', p: [x, y, z, 0], o: 'p0', h: 9, data: { uid: 'c' } }] }; Object.assign(P, { bed: [x, y + 0.5, z], bedWorld: LOST, world: 'verdant', x: NaN });
    const g = load(s), p = g.game.players.get('p0')!, w = g.game.worldOf(p), sp = w.terrain.pois.find(q => q.kind === 'spawn')!; expect(g.game.worlds.has(LOST)).toBe(false); g.game.handle(g.conns[0], { c: 'cheat', cmd: 'kill me' }); g.run(4.5); expect(p.downed).toBeUndefined(); expect(p.hp).toBeGreaterThan(0); expect(g.game.worldOf(p)).toBe(w); expect(Math.hypot(p.x - sp.x, p.z - sp.z)).toBeLessThan(6); expect(P.bed).toBeTruthy(); expect(p.save.bed).toBeUndefined(); expect(total(g.game, 'p0').fiber).toBeGreaterThanOrEqual(14);
  });
  it('站得住的留着：山坡降下来的屋子没有一件悬空或入土；核心里的纹丝不动', () => {
    let kept = 0; for (const id of ['verdant', 'ember', 'frost'] as const) {
      const s = blank(), w0 = boot(1, 7).game.world(id), t = w0.terrain, c = t.core!, blds: unknown[] = [], spots: [number, number][] = [];
      for (let a = 0; a < 6.28 && spots.length < 14; a += 0.21) for (const r of [195, 215, 235]) { const x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r); if (Math.max(Math.abs(x), Math.abs(z)) < c.half - 10 && (c.water === null || c.height(x, z) > c.water + 1) && spots.every(q => Math.hypot(q[0] - x, q[1] - z) > 25)) spots.push([x, z]); }
      const env = { terrain: c, blds: () => [], blockers: () => [] } as never; spots.forEach(([x, z], i) => { const f = getBuilding('floor_wood')!, p = snapBuilding(f, x, c.height(x, z), z, 0, env); blds.push({ d: 'floor_wood', p: [p.x, p.y, p.z, 0], o: 'p0', h: 50, data: { uid: 'f' + i } }, { d: 'chest_wood', p: [p.x, p.y + f.size[1], p.z, 0], o: 'p0', h: 50, data: { uid: 'c' + i, _items: [{ id: 'crystal', n: 1 }] } }); });
      const sp = t.pois.find(p => p.kind === 'spawn')!; blds.push({ d: 'floor_wood', p: [20, c.height(20, 20) + 1.23, 20, 0], o: 'p0', h: 50, data: { uid: 'home' } }); s.worldState = { [`${id}:build`]: blds }; s.players.p0.world = id; void sp;
      const g = load(s), w = g.game.world(id), env2 = envOf(w), l = [...home(w).all].filter(e => !e.data.world); expect(l.find(e => e.data.uid === 'home')!.y).toBeCloseTo(c.height(20, 20) + 1.23, 6);
      for (const e of l) if (e.data.uid !== 'home') { kept++; expect(supported(e.def, placeOf(e), env2, e.id), `${id} ${e.def.id} ${e.x},${e.z}`).toBe(true); expect(w.terrain.height(e.x, e.z)).toBeLessThan(e.y + e.def.size[1] + 0.11); }
      const back = total(g.game, 'p0'), gone = spots.length - l.filter(e => e.def.id === 'chest_wood').length; expect((back.crystal ?? 0) + l.filter(e => e.def.id === 'chest_wood').length).toBe(spots.length); if (gone) expect(back.wood).toBeGreaterThan(0);
    } expect(kept).toBeGreaterThan(20);
  }, 60000);
});
describe('存档里停下的地方', () => {
  it('虚空、陡坡送回出生点；岛缘、楼板、寻常地方原样回来', () => {
    const s = blank(), w = boot(1, 7).game.world('verdant'), t = w.terrain, sp = t.pois.find(p => p.kind === 'spawn')!, home = (x: number, z: number, y: number) => { const k = structuredClone(s); k.worldState['verdant:isle'] = 2; Object.assign(k.players.p0, { world: 'verdant', x, z, y }); const p = load(k).game.players.get('p0')!; return Math.hypot(p.x - sp.x, p.z - sp.z) < 6; };
    const r = rims(t, 3, 1); expect(r.length).toBe(3); for (const q of r) { expect(home(q.x, q.z, t.height(q.x, q.z))).toBe(false); expect(home(q.x + q.ux * 9, q.z + q.uz * 9, 5)).toBe(true); }
    let steep: [number, number] | null = null; for (let x = -390; x < 390 && !steep; x += 3) for (let z = -390; z < 390; z += 3) { if (w.isVoid(x, z)) continue; const e = 0.55, g = Math.hypot(t.height(x + e, z) - t.height(x - e, z), t.height(x, z + e) - t.height(x, z - e)) / 1.1; if (g > 2 && g < 6 && ![[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => w.isVoid(x + a, z + b)) && w.ground(x, z, t.height(x, z) + 0.6) < t.height(x, z) + 0.01) { steep = [x, z]; break; } }
    expect(steep).toBeTruthy(); expect(home(steep![0], steep![1], t.height(...steep!))).toBe(true); expect(home(60, 40, t.height(60, 40))).toBe(false); expect(home(t.half + 50, 0, 3)).toBe(true);
  });
});
describe('传送石给老房子让路', () => {
  it('房子、田地压在旧图那两块石头上：石头挪开几步，照样能点亮、能传送', () => {
    const s = blank(), w0 = boot(1, 7).game.world('verdant'), t = w0.terrain, q = t.pois.find(p => p.id === 'way0')!, y = t.height(q.x, q.z); s.worldState = { 'verdant:build': [[0, 0], [2, 0], [0, 2], [2, 2]].map(([a, b], i) => ({ d: 'floor_wood', p: [Math.round(q.x / 2) * 2 + a - 1, y, Math.round(q.z / 2) * 2 + b - 1, 0], o: 'p0', h: 50, data: { uid: 'f' + i } })) };
    const g = load(s), w = g.game.world('verdant'), n = [...home(w).all].filter(e => !e.data.world).length; g.run(0.2); expect(n).toBe(4); const e = [...w.ents.values()].find(e => e.kind === 'extract' && (e as { data: { id?: string } }).data.id === 'way0')!; const d = Math.hypot(e.x - q.x, e.z - q.z); expect(d).toBeGreaterThan(1); expect(d).toBeLessThan(16); for (const b of home(w).all) expect(Math.hypot(b.x - e.x, b.z - e.z)).toBeGreaterThan(2); expect(e.y).toBeCloseTo(w.terrain.height(e.x, e.z), 1);
  });
});
const DIR = process.env.OLD_SAVES;   // 老存档样例所在目录（solo-<章名>.json）；没给就跳过
describe.runIf(DIR && existsSync(DIR))('真实老存档', () => {
  const files = DIR && existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith('.json')) : [];
  it.each(files)('%s：载入后一件不少，人站得住', f => {
    const s = (JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as { recs: { save: GameSave }[] }).recs[0].save, pid = Object.keys(s.players)[0], old = structuredClone(s), g = load(s, [pid]); expect(g.conns[0].closed).toBe('');
    const p = g.game.players.get(pid)!, b = old.players[pid], w = g.game.worldOf(p), n = (k: string) => (old.worldState[k] as unknown[] | undefined)?.length ?? 0; expect(w.key).toBe(b.world); expect(Math.hypot(p.x - b.x, p.z - b.z)).toBeLessThan(0.01); expect(w.isVoid(p.x, p.z)).toBe(false); expect(Math.abs(p.y - b.y)).toBeLessThan(0.6);
    for (const id of old.worlds) { const v = g.game.world(id); expect([...home(v).all].filter(e => !e.data.world).length).toBe(n(`${id}:build`)); expect([...home(v).plots].length).toBe(n(`${id}:farm`)); }
    /* 行囊原样还在；多出来的只能是补发的兵器，或载入时补记完成的主线给的东西 */ const strip = (l: (ItemStack | null)[]) => l.filter(x => x && !toolOf(x.id)) as ItemStack[], sum = (l: ItemStack[]) => l.reduce((m, x) => m.set(x.id, (m.get(x.id) ?? 0) + x.n), new Map<string, number>()), was = sum(strip(b.bag)), now = sum(strip(p.save.bag)), did = new Set(b.questsDone), gift = new Set(p.save.questsDone.filter(q => !did.has(q)).flatMap(q => getQuest(q)?.rewards.items?.map(i => i.id) ?? []));
    for (const [id, c] of was) expect(now.get(id) ?? 0, id).toBeGreaterThanOrEqual(c); for (const [id, c] of now) if (c > (was.get(id) ?? 0)) expect(gift.has(id) || !!getItem(id)?.wear?.weapon, id).toBe(true); expect(p.save.wear?.hand && p.save.wear.head && p.save.wear.body && p.save.wear.feet && p.save.wear.wrist).toBeTruthy();
    expect(p.save.beasts.length).toBe(b.beasts.length); expect(p.save.bed).toEqual(b.bed); for (const q of b.quests) if (!p.save.questsDone.includes(q.id)) expect(p.save.quests.find(x => x.id === q.id)).toEqual(q); expect(p.save.owed).toBeUndefined();
    g.run(3); g.game.saveNow(); expect(p.hp).toBeGreaterThan(0);
  });
});
