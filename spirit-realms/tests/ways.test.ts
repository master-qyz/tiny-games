/** 传送石：点亮、存档、引导与校验、下发范围、地图上的样子；扩岛新添的资源点 */
import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { const m = new Map<string, string>(), any = globalThis as Record<string, unknown>, none = () => { }; any.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; any.document ??= { hidden: true, addEventListener: none, documentElement: { style: {}, classList: { toggle: none, add: none, remove: none } }, createElement: () => ({ style: {}, getContext: () => null }) }; any.addEventListener ??= none; any.matchMedia ??= () => ({ matches: false, addEventListener: none }); any.innerWidth ??= 1280; any.innerHeight ??= 720; });
import { getNode, WORLDS } from '../src/shared/data';
import type { Poi } from '../src/shared/terrain';
import type { GameSave } from '../src/shared/types';
import { fogBits, enc } from '../src/client/ui/hud/fog';
import type { MiscEnt, NodeEnt } from '../src/sim/ents';
import { Game } from '../src/sim/game';
import { dash } from '../src/sim/combat/motion';
import { svc } from '../src/sim/services';
import { GROVE_SLOT, OUTER_SLOT } from '../src/sim/systems/progress/nodes';
import { place } from '../src/sim/systems/progress/move';
import { WAY } from '../src/sim/systems/worlds/ways';
import { validCmd } from '../src/sim/validate';
import type { World } from '../src/sim/world';
import { boot, FakeConn } from './helpers';
import { still, Walker } from './walker';

vi.setConfig({ testTimeout: 90000 });

const pois = (w: World) => w.terrain.pois.filter(p => p.kind === 'way') as (Poi & { id: string })[];
const nodes = (w: World) => [...w.ents.values()].filter((e): e is NodeEnt => e.kind === 'node' && !e.temp);
const stone = (w: World, id: string) => [...w.ents.values()].find(e => e.kind === 'extract' && e.def === 'way' && (e as MiscEnt).data.id === id) as MiscEnt;
const lit = (w: World) => pois(w).filter(p => stone(w, p.id).data.state === 'open').map(p => p.id);
const start = (n = 1) => { const g = boot(n, 7), k = new Walker(g); k.run(6); return { ...g, k, W: g.w(), P: pois(g.w()), said: (t: string, i = 0) => g.conns[i].of('toast').some(m => m.text.includes(t)) }; };
/** 站到某块石头跟前 */
const near = (g: ReturnType<typeof start>, id: string, d = 4) => { const q = stone(g.W, id); for (let a = 0; a < 6.3; a += 0.3) { const x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (!g.W.isVoid(x, z) && Math.abs(g.W.terrain.height(x, z) - q.y) < 1.5) { g.k.put(x, z); g.k.run(1); return; } } };

describe('点亮', () => {
  it('八界各有四到六块，出生广场那块生来就亮；走到五米内就亮，全房间一起知道，远处的不亮', () => {
    for (const d of WORLDS) { const w = boot(1, 7).game.world(d.id), l = pois(w); expect(l.length, d.id).toBeGreaterThanOrEqual(4); expect(new Set(l.map(p => p.data!.name)).size, d.id).toBe(l.length); expect(lit(w)).toEqual(['way0']); for (const p of l) { expect(w.isVoid(p.x, p.z)).toBe(false); expect(stone(w, p.id).y).toBeCloseTo(w.terrain.height(p.x, p.z), 1); } }
    const g = start(2), q = stone(g.W, 'way2'); near(g, 'way2', 9); expect(lit(g.W)).toEqual(['way0']); g.conns.forEach(c => c.clear()); g.k.msgs.length = 0;
    near(g, 'way2'); expect(lit(g.W)).toEqual(['way0', 'way2']); const all = g.k.msgs.concat(g.conns[0].msgs); expect(all.some(m => m.m === 'toast' && m.text.includes(q.data.name))).toBe(true); expect(all.some(m => m.m === 'self' && m.s.ways?.lit.includes('way2'))).toBe(true);
    expect(g.said('灵师0点亮了传送石', 1)).toBe(true); expect(g.conns[1].of('self').some(m => m.s.ways?.lit.includes('way2'))).toBe(true); expect(g.conns[1].of('self').find(m => m.s.ways)!.s.ways!.world).toBe('verdant');
  });
  it('随世界存档；没有这一项的老存档只亮出生广场，手改坏的记录不碍事', () => {
    const g = start(); near(g, 'way3'); g.game.saveNow(); const s = structuredClone(g.game.save), open = (f: (d: any) => void) => { const k = structuredClone(s); f(k.worldState['verdant:worlds']); const h = new Game(k as GameSave, { solo: true, cheats: true }); return lit(h.world('verdant')); };
    expect(open(() => { /* 原样 */ })).toEqual(['way0', 'way3']); expect(open(d => { delete d.way; })).toEqual(['way0']); expect(open(d => { d.way = ['way3', 7, 'nope', null]; })).toEqual(['way0', 'way3']); expect(open(d => { d.way = 'x'; })).toEqual(['way0']);
  });
  it('倒地的人点不亮', () => {
    const g = start(); near(g, 'way2', 12); const q = stone(g.W, 'way2'); g.p.downed = 20; g.p.hp = 0; g.p.x = q.x + 1; g.p.z = q.z; g.run(2); expect(lit(g.W)).toEqual(['way0']);
  });
});
describe('传送', () => {
  const go = (g: ReturnType<typeof start>, id: string) => { g.conn.clear(); g.k.msgs.length = 0; g.cmd({ c: 'way', id }); g.game.tick(); };
  const heard = (g: ReturnType<typeof start>, t: string) => g.k.msgs.concat(g.conn.msgs).some(m => m.m === 'toast' && m.text.includes(t));
  it('站定两秒到达：落在石头跟前的实地上，灵兽跟着来；中途看得到进度与特效', () => {
    const g = start(); near(g, 'way2'); g.k.put(0, 0); near(g, 'way0', 5); g.cmd({ c: 'cheat', cmd: 'beast mossbun 5' }); g.k.run(1); const q = stone(g.W, 'way2'), far = Math.hypot(g.p.x - q.x, g.p.z - q.z); expect(far).toBeGreaterThan(60);
    go(g, 'way2'); expect(g.p.way).toMatchObject({ id: 'way2', name: q.data.name, total: WAY.sec }); let anim = ''; g.k.run(WAY.sec - 0.3, () => { anim = g.p.anim; }); expect(anim).toBe('work'); expect(Math.hypot(g.p.x - q.x, g.p.z - q.z)).toBeCloseTo(far, 0); expect(g.k.msgs.some(m => m.m === 'fx')).toBe(true);
    g.k.run(0.6); expect(g.p.way).toBeUndefined(); const d = Math.hypot(g.p.x - q.x, g.p.z - q.z); expect(d).toBeLessThan(6); expect(d).toBeGreaterThan(1); expect(g.W.isVoid(g.p.x, g.p.z)).toBe(false); expect(Math.hypot(g.k.b.x - g.p.x, g.k.b.z - g.p.z)).toBeLessThan(0.5);
    g.k.run(2); expect(g.p.hp).toBeGreaterThan(0); for (const u of g.W.units.values()) if (u.kind === 'beast' && u.mode === 'follow') expect(Math.hypot(u.x - g.p.x, u.z - g.p.z)).toBeLessThan(25);
  });
  it('冲刺没收住就被传走，也不会给拽回原路', () => {
    const g = start(), q = stone(g.W, 'way2'); dash(g.W, g.p, 0, 12, 1); g.k.run(0.2); place(g.W, g.p, q.x + 3, q.z); g.k.run(1.5); expect(Math.hypot(g.p.x - q.x, g.p.z - q.z)).toBeLessThan(5);
  });
  it('走动、受击、出手都会断；断了不传', () => {
    const g = start(); near(g, 'way2'); near(g, 'way0', 5); const at = () => Math.hypot(g.p.x - stone(g.W, 'way2').x, g.p.z - stone(g.W, 'way2').z);
    go(g, 'way2'); expect(g.p.way).toBeTruthy(); g.k.it = { ...still(), mx: 1, run: true }; g.k.run(0.6); g.k.it = still(); expect(g.p.way).toBeUndefined(); expect(heard(g, '走动')).toBe(true);
    near(g, 'way0', 5); g.k.run(1); go(g, 'way2'); expect(g.p.way).toBeTruthy(); g.k.run(0.5); svc.hurt(g.W, g.p, 5); g.k.run(0.2); expect(g.p.way).toBeUndefined(); expect(heard(g, '打断')).toBe(true);
    go(g, 'way2'); expect(g.p.way).toBeUndefined(); expect(heard(g, '战斗中')).toBe(true); g.k.run(WAY.rest + 0.5); go(g, 'way2'); expect(g.p.way).toBeTruthy(); g.game.bus.emit('cast', { p: g.p, w: g.W } as never); g.k.run(0.2); expect(g.p.way).toBeUndefined(); g.k.run(3); expect(at()).toBeGreaterThan(60);
  });
  it('没亮的、没有的、就在脚下的、倒地时、秘境里都不行', () => {
    const g = start(); near(g, 'way0', 5); for (const id of ['way2', 'way99', '__proto__', '']) { g.k.run(0.5); go(g, id); expect(g.p.way, id).toBeUndefined(); } expect(heard(g, '还没点亮')).toBe(true); g.k.run(0.5); go(g, 'way0'); expect(g.p.way).toBeUndefined(); expect(heard(g, '你就在')).toBe(true);
    near(g, 'way2'); near(g, 'way0', 5); g.p.downed = 20; g.p.hp = 0; go(g, 'way2'); expect(g.p.way).toBeUndefined(); g.p.downed = undefined; g.p.hp = 100; g.k.run(1); go(g, 'way2'); expect(g.p.way).toBeTruthy(); g.p.downed = 20; g.p.hp = 0; g.game.tick(); expect(g.p.way).toBeUndefined(); g.p.downed = undefined; g.p.hp = 100;
    g.k.run(1); const v = { x: g.p.x, z: g.p.z, y: g.p.y }; g.p.y += 6; go(g, 'way2'); expect(g.p.way).toBeUndefined(); g.p.y = v.y; g.k.run(1); g.p.realm = {} as never; go(g, 'way2'); expect(g.p.way).toBeUndefined(); g.p.realm = undefined;
    for (const c of [{ c: 'way' }, { c: 'way', id: 3 }, { c: 'way', id: null }, { c: 'way', id: { a: 1 } }]) expect(validCmd(c)).toBe(false); expect(validCmd({ c: 'way', id: 'way1' })).toBe(true);
  });
  it('对着亮的石头按交互，打开地图；没亮的没反应', () => {
    const g = start(); near(g, 'way0', 3); g.cmd({ c: 'interact', id: stone(g.W, 'way0').id }); g.game.tick(); g.game.tick(); expect(g.conn.of('open').some(m => m.ui === 'map' && (m.data as { way: string }).way === 'way0')).toBe(true);
    g.conn.clear(); g.k.put(stone(g.W, 'way2').x + 2, stone(g.W, 'way2').z); g.cmd({ c: 'interact', id: stone(g.W, 'way2').id }); g.game.tick(); expect(g.conn.of('open').length).toBe(0);
  });
  it('石头只下发给附近的人，不全图广播', () => {
    const g = start(); near(g, 'way0', 5); g.run(3); const seen = new Set<number>(); for (const m of g.k.msgs) if (m.m === 'ents') for (const e of m.add ?? []) if (e.k === 'extract' && e.def === 'way') seen.add(e.id); const far = pois(g.W).filter(p => Math.hypot(p.x - g.p.x, p.z - g.p.z) > 200).map(p => stone(g.W, p.id).id); expect(far.length).toBeGreaterThan(1); expect(seen.has(stone(g.W, 'way0').id)).toBe(true); for (const id of far) expect(seen.has(id)).toBe(false);
  });
  it('别人看到的单位与服务器一致：血量、位置逐帧跟上；传送落地当帧就收到周围静物，走着也不漏', () => {
    const g = start(2), w = g.W, [a, b] = g.ps; g.conns[1].clear(); const u = svc.spawnBeast(w, 'pebblehog', 25, a.x + 6, a.z + 6)!;
    const eyes = [0, 1].map(() => new Map<number, { x: number; z: number; hp: number }>()), take = () => g.conns.forEach((c, i) => { const m = eyes[i]; for (const e of c.of('ents')) { for (const v of [...e.add ?? [], ...e.upd ?? []]) m.set(v.id, { x: v.x, z: v.z, hp: v.hpp ?? 1 }); for (const id of e.del ?? []) m.delete(id); } for (const t of c.of('snap')) for (const [id, x, , z, , , hp] of t.u) { const o = m.get(id); if (o) { o.x = x; o.z = z; o.hp = hp; } } c.clear(); });
    const all = (i: number) => { const p = g.ps[i]; return [...w.ents.values()].filter(e => !w.units.has(e.id) && Math.hypot(e.x - p.x, e.z - p.z) < 168 && !eyes[i].has(e.id)).length; };
    for (const e of w.ents.values()) for (const m of eyes) m.set(e.id, { x: e.x, z: e.z, hp: 1 });   // 开头几秒已经下发过的不细究，只看此后
    for (let k = 0; k < 60; k++) { u.hp = Math.max(1, u.hp - u.stats.maxHp / 80); g.game.tick(); take(); for (const m of eyes) { const o = m.get(u.id)!; expect(Math.abs(o.hp - u.hp / u.stats.maxHp)).toBeLessThan(0.02); expect(Math.hypot(o.x - u.x, o.z - u.z)).toBeLessThan(0.05); } }
    for (const m of eyes) m.clear(); w.resetKnown(b); w.resetKnown(a); g.game.tick(); take(); const far = stone(w, 'way3'); g.cmd({ c: 'cheat', cmd: `tp ${far.x + 3} ${far.z}` }, 1); g.conns[1].msgs.length && take(); g.game.tick(); take(); expect(Math.hypot(b.x - far.x, b.z - far.z)).toBeLessThan(8); expect(all(1), '落地当帧').toBe(0);
    const inland = Math.hypot(b.x, b.z); for (let k = 0; k < 400; k++) { b.x -= b.x / inland * 0.45; b.z -= b.z / inland * 0.45; g.game.tick(); take(); if (k % 20 === 19) { const p = b; expect([...w.ents.values()].filter(e => !w.units.has(e.id) && Math.hypot(e.x - p.x, e.z - p.z) < 160 && !eyes[1].has(e.id)).length, '走着').toBe(0); } }
  });
});
describe('扩岛新添的资源点', () => {
  it('八界外圈的疏密不低于旧图，编号另起一段，不压院落、落点与传送石', () => {
    for (const d of WORLDS) for (const seed of [7, 42]) {
      const w = boot(1, seed).game.world(d.id), t = w.terrain, c = t.core!, all = nodes(w), wild = all.filter(s => s.slot >= OUTER_SLOT), old = all.filter(s => s.slot < GROVE_SLOT), inCore = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < c.half;
      let was = 0, now = 0; for (let x = -t.half + 2; x < t.half; x += 4) for (let z = -t.half + 2; z < t.half; z += 4) { if (!w.isVoid(x, z)) now++; if (inCore(x, z) && (c.void === null || c.height(x, z) > c.void)) was++; }
      const plenty = (l: typeof all) => l.filter(s => getNode(s.def.id)!.kind !== 'lock').length; expect(plenty([...old, ...wild]) / now / (plenty(old) / was), `${d.id} ${seed}`).toBeGreaterThan(0.99);
      expect(new Set(all.map(s => s.slot)).size).toBe(all.length); expect(Math.max(...wild.map(s => s.slot))).toBeLessThan(OUTER_SLOT + 9999); for (const s of wild) { expect(w.isVoid(s.x, s.z)).toBe(false); expect(pois(w).every(p => Math.hypot(p.x - s.x, p.z - s.z) > 2.2), `${d.id} ${s.def.id}`).toBe(true); }
    }
  }, 60000);
  it('采尽的记录对得上号：外圈采掉的重进还是没有，老存档里记的旧槽位不挪窝', () => {
    const g = boot(1, 7), w = g.game.world('verdant'), wild = nodes(w).filter(e => e.slot >= OUTER_SLOT).slice(0, 5), old = nodes(w).filter(e => e.slot < GROVE_SLOT).slice(0, 5); for (const e of [...wild, ...old]) svc.worldHit(w, g.p, e, { chop: 1e6, mine: 1e6, reap: 1e6 }); g.game.saveNow();
    const cut = [...wild, ...old].filter(e => e.hp <= 0).map(e => [e.slot, e.def.id, Math.round(e.x)]); expect(cut.length).toBeGreaterThan(6); const look = (s: GameSave) => { const k = new Game(s, { solo: true }).world('verdant'); return nodes(k).filter(e => e.hp <= 0).map(e => [e.slot, e.def.id, Math.round(e.x)]); }; const by = (a: unknown[], b: unknown[]) => (a[0] as number) - (b[0] as number);
    expect(look(structuredClone(g.game.save)).sort(by)).toEqual(cut.sort(by)); const was = structuredClone(g.game.save), d = was.worldState['verdant:gather'] as { o?: number; gone: [number, number][] }; delete d.o; d.gone = d.gone.filter(e => e[0] < OUTER_SLOT); expect(look(was).sort(by)).toEqual(cut.filter(e => (e[0] as number) < OUTER_SLOT));
  });
});
describe('地图', () => {
  it('没亮的画成暗问号，到过附近才显出来；亮着的常显', async () => {
    const { placeKnown, placesOf, seenShare, withWays } = await import('../src/client/ui/hud/mapdata'), g = boot(1, 7), T = g.w().terrain;
    const w = { key: 'verdant', def: g.w().def, terrain: T, seed: 7 } as never, l = withWays(placesOf(w), w, { world: 'verdant', lit: ['way0', 'way3'] }).filter(p => p.kind === 'way'), n = Math.ceil(T.size / 16), f = { bits: new Uint8Array(n * n), n, half: T.half } as never as Parameters<typeof placeKnown>[0];
    expect(l.length).toBe(6); expect(l.filter(p => !p.dark).map(p => p.id)).toEqual(['way0', 'way3']); expect(l.filter(p => placeKnown(f, p)).map(p => p.id)).toEqual(['way0', 'way3']); const q = l.find(p => p.id === 'way2')!; expect(q.name).not.toBe(pois(g.w()).find(p => p.id === 'way2')!.data!.name);
    f.bits[Math.floor((q.z + T.half) / 16) * n + Math.floor((q.x + T.half) / 16)] = 1; expect(placeKnown(f, q)).toBe(true); expect(withWays(placesOf(w), w, { world: 'ember', lit: ['way0'] }).filter(p => p.kind === 'way' && !p.dark)).toEqual([]);
    expect(seenShare(w, f)).toBeLessThan(0.01); f.bits.fill(1); expect(seenShare(w, f)).toBe(1); expect(fogBits(enc(f.bits), T).length).toBe(n * n);
  });
});
