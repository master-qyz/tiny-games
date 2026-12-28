/** 世界生成 + 世界系统（星门/祭坛/解锁/宝箱/天气/扫描/流浪裂隙） */
import { describe, expect, it, vi } from 'vitest';
import type { RealmDef, WorldDef, WorldId } from '../src/shared/types';
import { CONTAINERS, MUTATORS, NODES, REALMS, WORLDS, getItem, getNode, getSpecies } from '../src/shared/data';
import { createTerrain, stepTerrain } from '../src/shared/terrain';
import type { GateData } from '../src/shared/protocol';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import type { BldEnt, ChestEnt, MiscEnt, NodeEnt, PlayerEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { FakeConn, boot } from './helpers';
import { reachable, trapped } from './walk';
import { Body } from '../src/client/input/body';
import { ColliderSet, collidersFor, collidersForSolids } from '../src/shared/physics';

vi.setConfig({ testTimeout: 120000 });
const LOOK = { hue: 0, hair: 0, skin: 0, robe: 0 };
const at = (w: World, p: PlayerEnt, x: number, z: number) => { p.x = x; p.z = z; p.y = w.ground(x, z, w.terrain.height(x, z) + 1); w.reindex(p); };
const bld = (w: World, t: string) => [...w.ents.values()].find(e => e.kind === 'bld' && e.def.func.t === t && e.data.world) as BldEnt;
const chests = (w: World) => [...w.ents.values()].filter((e): e is ChestEnt => e.kind === 'chest');
const beside = (w: World, p: PlayerEnt, e: { x: number; z: number }) => at(w, p, e.x + 2.6, e.z + 1.6);
const addBeast = (p: PlayerEnt, sp: string) => { const i = svc.newInst(sp, 20, { traits: [] }); p.save.beasts.push(i); return i; };

describe('世界生成', () => {
  it('浮岛边沿的平地站得住：虚空不算坡', () => {
    const t = createTerrain(WORLDS.find(w => w.id === 'sky')!, 77), cs = new ColliderSet(); cs.add(...collidersForSolids(t)); const still = { mx: 0, mz: 0, run: false, jumpHeld: false, mul: 1, feather: false, breath: true };
    for (const z of [-137.5, -147.5]) { let x = -50; while (t.height(x - 0.02, z) > t.void!) x -= 0.02; const b = new Body(t, cs); b.set(x + 0.3, t.height(x + 0.3, z), z); for (let k = 0; k < 90; k++) b.update(1 / 30, still); expect(Math.abs(b.x - x - 0.3)).toBeLessThan(0.1); expect(b.grounded).toBe(true); }
  });
  it('泅水时脚下结冰会被托上冰面，游到浮冰边也翻得上去；高台仍上不去', () => {
    const t = createTerrain(WORLDS.find(w => w.id === 'verdant')!, 77), wt = t.water!; let c: [number, number] | null = null; for (let x = -200; x < 200 && !c; x += 4) for (let z = -200; z < 200 && !c; z += 4) { let deep = true; for (let a = 0; a < 6.28 && deep; a += 0.5) for (const r of [0, 4, 8]) if (t.height(x + Math.sin(a) * r, z + Math.cos(a) * r) > wt - 1.3) deep = false; if (deep) c = [x, z]; } const [x, z] = c!;
    const I = { mx: 0, mz: 0, run: false, jumpHeld: false, mul: 1, feather: false, breath: true }, swim = (cs: ColliderSet, dx = 0) => { const b = new Body(t, cs); b.set(x + dx, wt - 1.12, z); for (let k = 0; k < 20; k++) b.update(1 / 30, I); expect(b.swimming).toBe(true); return b; }, ice = (top: number) => ({ id: 9, k: 'platform', def: 'ice', x, y: top, z, rot: 0, r: 2.4 });
    const cs = new ColliderSet(), b = swim(cs); cs.set(9, collidersFor(ice(wt + 0.05))); for (let k = 0; k < 6; k++) b.update(1 / 30, I); expect(b.y).toBeCloseTo(wt + 0.05, 3); expect(b.grounded).toBe(true); expect(b.swimming).toBe(false);
    for (const [top, up] of [[wt + 0.05, true], [wt + 0.7, false]] as const) { const cs = new ColliderSet(); const s = swim(cs, 5); cs.set(9, collidersFor(ice(top))); for (let k = 0; k < 45; k++) s.update(1 / 30, { ...I, mx: -1 }); expect(s.y > wt).toBe(up); if (!up) expect(s.x - x).toBeGreaterThan(2.7); }
  });
  it('掉下去的地方都有路回来：冥河谷底能走上崖，蜃楼浅海能上到水榭', () => {
    for (const [id, seed] of [['shade', 77], ['shade', 11], ['mirage', 460], ['mirage', 1234567]] as const) {
      const w = [...WORLDS, ...REALMS].find(w => w.id === id)!, t = createTerrain(w, seed, id === 'mirage' ? 1 : undefined), g = t.pois.find(p => p.kind === (id === 'mirage' ? 'extract' : 'gate'))!, r = trapped(t, { x: g.x + 3, y: g.y, z: g.z + 3 }, t.half - (id === 'mirage' ? 2 : 40)); expect(r.all).toBeGreaterThan(40000); expect(r.bad, `${id} ${seed} ${r.at}`).toBeLessThan(60);
    }
  });
  for (const d of WORLDS) it(`${d.name}：兴趣点齐全、平整、全部步行可达`, () => {
    for (const seed of d.id === 'sky' ? [11, 90210, 1234567] : [11, 90210]) {   // 1234567：两座岛几乎相贴而高差近 9 米，桥曾陡得走不上去
      const t = createTerrain(d, seed), of = (k: string) => t.pois.filter(p => p.kind === k), sp = of('spawn')[0], r = reachable(t, sp); expect(of('spawn').length).toBe(1);
      for (const k of ['gate', 'altar', 'rift', 'boss', 'camp']) expect(of(k).length, k).toBe(1); expect(of('chest').length).toBeGreaterThanOrEqual(10); expect(of('ruin').length).toBeGreaterThanOrEqual(3); expect(new Set(of('npc').map(p => p.id))).toEqual(new Set(d.npcs));
      expect(of('lock').length).toBe([...d.nodes, ...d.outer ?? []].filter(n => getNode(n.id)?.kind === 'lock').reduce((a, n) => a + n.n, 0));
      const b = of('boss')[0]; let lo = 1e9, hi = -1e9; for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283, h = t.height(b.x + Math.sin(a) * 18, b.z + Math.cos(a) * 18); lo = Math.min(lo, h); hi = Math.max(hi, h); } expect(b.r).toBeGreaterThanOrEqual(20); expect(hi - lo).toBeLessThan(1.5);
      expect(t.pois.filter(p => !r.near(p, Math.max(3, p.r))).map(p => `${seed}:${p.kind}:${p.id ?? ''}@${p.x},${p.z}`)).toEqual([]);
      for (const p of t.pois) expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(t.half - 8); for (const [x, z] of [[1e4, 0], [-t.half, t.half], [0, -1e4]]) expect(Number.isFinite(t.height(x, z))).toBe(true);
    }
  });
  for (const d of REALMS) it(`${d.name}：各阶位布局齐全、可达、每次不同`, () => {
    const sig = new Set<string>();
    for (let tier = 1; tier <= 5; tier++) {
      const t = createTerrain(d, 77 * tier + 5, tier), n = (k: string, id?: string) => t.pois.filter(p => p.kind === k && (!id || p.id === id)).length, r = reachable(t, t.pois.find(p => p.kind === 'spawn')!);
      for (const id of ['open', 'timed', 'tribute']) expect(n('extract', id)).toBe(1); expect(n('spawn')).toBeGreaterThanOrEqual(5); expect(n('raider')).toBeGreaterThanOrEqual(3); expect(n('guardian')).toBeGreaterThanOrEqual(2); expect(n('container')).toBeGreaterThan(30); expect(t.rooms!.length).toBeGreaterThan(14);
      expect(t.pois.filter(p => !r.near(p, Math.max(3, p.r))).map(p => `${tier}:${p.kind}:${p.id ?? ''}@${p.x},${p.z}`)).toEqual([]); sig.add(t.pois.filter(p => p.kind === 'extract').map(p => `${p.x},${p.z}`).join(';'));
    }
    expect(sig.size).toBeGreaterThan(3);
  });
  it('确定性：同定义同种子逐点一致，异种子不同', () => {
    for (const d of [WORLDS[0], WORLDS[4], ...REALMS] as (WorldDef | RealmDef)[]) {
      const tier = (d as RealmDef).realm ? 3 : undefined, a = createTerrain({ ...d }, 5, tier), b = createTerrain({ ...d }, 5, tier), c = createTerrain({ ...d }, 6, tier); let diff = 0;
      for (let i = 0; i < 4000; i++) { const x = ((i * 37.7) % d.size) - d.size / 2, z = ((i * 91.3) % d.size) - d.size / 2; expect(a.height(x, z)).toBe(b.height(x, z)); expect(a.biome(x, z)).toBe(b.biome(x, z)); if (a.height(x, z) !== c.height(x, z)) diff++; }
      expect(a.pois).toEqual(b.pois); expect(a.solids).toEqual(b.solids); expect(diff).toBeGreaterThan(400);   // 天浮界大半是等高的虚空
    }
  });
  it('分步生成：每次只占一小段时间，结果与一次做完相同；做到一半可直接收尾', () => {
    for (const [d, tier] of [[WORLDS[2], undefined], [REALMS[2], 2]] as [WorldDef | RealmDef, number | undefined][]) {
      const a = { ...d }, b = { ...d }, c = { ...d }; let n = 1, t = stepTerrain(a, 31, tier, 1); while (!t) { t = stepTerrain(a, 31, tier, 1); n++; } expect(n).toBeGreaterThan(10); const o = createTerrain(b, 31, tier); expect(stepTerrain(c, 31, tier, 0)).toBeNull(); const half = createTerrain(c, 31, tier);
      for (const q of [o, half]) { expect(q.pois).toEqual(t.pois); expect(q.solids).toEqual(t.solids); for (let i = 0; i < 2000; i++) { const x = ((i * 37.7) % d.size) - d.size / 2, z = ((i * 91.3) % d.size) - d.size / 2; expect(q.height(x, z)).toBe(t.height(x, z)); } }
    }
  });
  it('十个房间同时分步生成各自的地形：谁也不挤掉谁，都能做完', () => {
    const d = { ...REALMS[0] }, done = new Set<number>(); let k = 0; while (done.size < 10 && k++ < 4000) for (let i = 0; i < 10; i++) if (!done.has(i) && stepTerrain(d, 700 + i, 1, 6)) done.add(i); expect(done.size).toBe(10);
  }, 60_000);
  it('联机宿主预生成：已解锁的世界逐个备好，前往时直接取用', () => {
    const G = boot(1, 3), g = G.game; g.opts.warm = true; expect(g.warm(1)).toBe(false); g.save.worlds.push('sky'); let n = 0; while (g.warm(5) && n++ < 5000); expect(n).toBeGreaterThan(1); const t = (g as unknown as { made: Map<string, unknown> }).made; const [, ready] = [...t][0]; expect(g.world('sky').terrain).toBe(ready); expect(t.size).toBe(0);
    g.save.players.p9 = { ...g.save.players.p0, pid: 'p9', world: 'nowhere' }; expect(g.warmFor('p9', 1)).toBe(true); expect(g.warmFor('p0', 1)).toBe(true);
  });
  it('height() 足够快', () => { const t = createTerrain(WORLDS[0], 11); let s = 0; const run = () => { const a = performance.now(); for (let i = 0; i < 1e6; i++) s += t.height((i * 0.37) % 500 - 250, (i * 0.73) % 500 - 250); return performance.now() - a; }; run(); expect(Math.min(run(), run(), run())).toBeLessThan(1500); expect(Number.isFinite(s)).toBe(true); });
  it('内容表规模', () => { expect(CONTAINERS.length).toBeGreaterThanOrEqual(8); expect(MUTATORS.length).toBeGreaterThanOrEqual(12); for (const w of WORLDS) { const l = w.nodes.map(n => getNode(n.id)!); expect(l.filter(n => n.kind !== 'lock').length).toBeGreaterThanOrEqual(6); expect(l.filter(n => n.kind === 'lock').length).toBeGreaterThanOrEqual(2); } expect(NODES.every(n => n.need.length && n.hp > 0 && n.respawn > 0)).toBe(true); });
});

describe('世界系统', () => {
  it('每界资源点基本放满，机关/NPC/遗迹/宝箱落成', () => {
    const G = boot(1, 3);
    for (const d of WORLDS) {
      const w = G.game.world(d.id), got = new Map<string, number>(); for (const e of w.ents.values()) if (e.kind === 'node') got.set(e.def.id, (got.get(e.def.id) ?? 0) + 1);
      for (const n of d.nodes) expect(got.get(n.id) ?? 0, `${d.id}/${n.id}`).toBeGreaterThanOrEqual(Math.floor(n.n * 0.85)); for (const t of ['gate', 'altar', 'riftgate']) expect(bld(w, t), `${d.id}/${t}`).toBeTruthy(); expect([...w.ents.values()].filter(e => e.kind === 'npc').map(e => (e as { def: string }).def).sort()).toEqual([...d.npcs].sort());
      expect([...w.ents.values()].filter((e): e is NodeEnt => e.kind === 'node' && e.def.kind === 'lock').every(e => e.slot >= 10000)).toBe(true); expect(chests(w).length).toBeGreaterThanOrEqual(10);
    }
  });
  it('天然遗迹不可拆；宝箱全房间共享一次且随存档保留', () => {
    const G = boot(2, 3), w = G.w(), [p, q] = G.ps, gate = bld(w, 'gate'); beside(w, p, gate); G.cmd({ c: 'demolish', id: gate.id }); expect(w.get(gate.id)).toBeTruthy();
    const c = chests(w)[0], n = () => [...w.ents.values()].filter(e => e.kind === 'drop').length, n0 = n(), jade = p.save.jade; beside(w, p, c); beside(w, q, c); G.cmd({ c: 'interact', id: c.id }); expect(c.opened).toBe(true); expect(n()).toBeGreaterThan(n0); expect(p.save.jade).toBeGreaterThan(jade); const n1 = n(); G.cmd({ c: 'interact', id: c.id }, 1); expect(n()).toBe(n1);
    G.game.saveNow(); const save = structuredClone(G.game.save), g2 = new Game(save, { solo: true }), cn = new FakeConn('x'); g2.handle(cn, { c: 'join', name: 'a', pid: 'p0', look: LOOK }); const c2 = chests(g2.world('verdant')).find(e => e.poi === c.poi)!; expect(c2.opened).toBe(true); expect(chests(g2.world('verdant')).filter(e => e.opened).length).toBe(1);
  });
  it('主世界掉落：全部为有效物品，随等级变好', () => {
    const G = boot(1, 3), val = (id: string, t: number) => { const w = G.game.world(id); let v = 0; for (let i = 0; i < 400; i++) { const s = svc.rollLoot(w, t, 0.5, G.p); expect(getItem(s.id), s.id).toBeTruthy(); expect(s.n).toBeGreaterThan(0); v += getItem(s.id)!.value * s.n; } return v; }; expect(val('primal', 5)).toBeGreaterThan(val('verdant', 1) * 1.5);
  });
  it('天气：非法 id 忽略、广播、到期轮换、落雷有预警与伤害', () => {
    const G = boot(1, 3), w = G.w(); G.conn.clear(); svc.setWeather(w, '__proto__', 10); svc.setWeather(w, 'nope', 10); expect(G.conn.of('env').length).toBe(0); svc.setWeather(w, 'storm', 40); G.game.tick(); expect(w.weather).toBe('storm'); expect(G.conn.of('env').at(-1)!.weather).toBe('storm');
    let tele = 0; for (let i = 0; i < 30; i++) { G.run(1); tele += G.conn.of('fx').flatMap(m => m.e).filter(e => e.f === 'tele' && e.src === 0).length; G.conn.clear(); } expect(tele).toBeGreaterThan(1); const seen = new Set<string>(); for (let i = 0; i < 40; i++) { w.state.weather.until = 0; G.run(1); seen.add(w.weather); } expect(seen.size).toBeGreaterThan(2);
    svc.setWeather(w, 'spiritrain', 50); G.run(2); expect(G.p.buffs.some(b => b.id === 'weather')).toBe(true); G.game.save.time = 0.9999; G.conn.clear(); G.run(1); expect(G.conn.of('env').some(m => m.day === 2)).toBe(true);
  });
  it('星门：界面、距离、未解锁、同界、受击限制与往返落点', () => {
    const G = boot(2, 3), p = G.p; let w = G.w(); const gate = bld(w, 'gate'), last = () => { G.game.tick(); return G.conn.of('toast').at(-1)?.text ?? ''; };
    at(w, p, gate.x + 30, gate.z); G.cmd({ c: 'travel', world: 'ember' }); expect(last()).toContain('星门'); beside(w, p, gate); G.cmd({ c: 'travel', world: 'ember' }); expect(last()).toContain('尚未解锁'); G.cmd({ c: 'travel', world: 'tomb' as WorldId }); expect(last()).toContain('没有这个世界'); G.cmd({ c: 'travel', world: 'verdant' }); expect(last()).toContain('已身在');
    G.cmd({ c: 'interact', id: gate.id }); G.game.tick(); const o = G.conn.of('open').at(-1)!, d = o.data as GateData; expect(o.ui).toBe('gate'); expect(d.world).toBe(true); expect(d.worlds.length).toBe(8); expect(d.worlds[0].here && d.worlds[0].unlocked && d.worlds[0].players === 2).toBe(true); expect(d.worlds[1].groups[0][0]).toMatchObject({ t: 'boss', ok: false, cur: 0, max: 1 });
    svc.unlockWorld(p, 'ember'); p.lastHurt = w.time; G.cmd({ c: 'travel', world: 'ember' }); expect(G.w()).toBe(w); p.lastHurt = -99; G.cmd({ c: 'travel', world: 'ember' }); w = G.w(); expect(w.key).toBe('ember'); const g2 = bld(w, 'gate'); expect(Math.hypot(p.x - g2.x, p.z - g2.z)).toBeLessThan(9); expect(Math.abs(p.y - w.ground(p.x, p.z, p.y + 1))).toBeLessThan(0.2); expect(G.game.worldOf(G.ps[1]).key).toBe('verdant');
    svc.travel(p, 'verdant', 12, 8); expect(p.save.world).toBe('verdant'); expect([p.x, p.z]).toEqual([12, 8]);
  });
  it('解锁：击败界主 / 科技 / 任务，全房间广播一次', () => {
    const G = boot(2, 3), g = G.game, [p, q] = G.ps, has = (w: WorldId) => g.save.worlds.includes(w), ev: string[] = []; g.bus.on('unlockWorld', e => ev.push(e.world)); G.conns.forEach(c => c.clear());
    const w = G.w(), b = svc.spawnBeast(w, 'verdantstag', 14, p.x + 5, p.z, { mode: 'boss' }); g.save.bossKills.verdantstag = 1; g.bus.emit('kill', { w, killer: p, victim: b, players: [p] }); expect(has('ember')).toBe(true); b.dead = true; g.tick(); for (const c of G.conns) expect(c.of('discover').some(m => m.kind === 'world' && m.id === 'ember')).toBe(true); svc.unlockWorld(p, 'ember'); expect(ev).toEqual(['ember']);
    expect(has('frost')).toBe(false); g.save.tech.push('tech_starfrost'); G.run(2.2); expect(has('frost')).toBe(true); q.save.questsDone.push('q_tide3'); G.run(2.2); expect(has('tide')).toBe(true); svc.unlockWorld(p, 'maw' as WorldId); expect(g.save.worlds.length).toBe(4); expect(new Set(ev).size).toBe(ev.length);
  });
  it('解锁：多人分次献祭；献祭+科技组合', () => {
    const G = boot(2, 3), g = G.game, [p, q] = G.ps, w = G.w(), gate = bld(w, 'gate'); beside(w, p, gate); beside(w, q, gate); G.cmd({ c: 'offer', world: 'tide' }); expect(g.save.offered['tide:pearl']).toBeUndefined();
    svc.give(p, 'pearl', 2); svc.give(q, 'pearl', 9); G.cmd({ c: 'offer', world: 'tide' }); expect(g.save.offered['tide:pearl']).toBe(2); expect(svc.count(p, 'pearl')).toBe(0); expect(g.save.worlds).not.toContain('tide'); G.cmd({ c: 'offer', world: 'tide' }, 1); expect(svc.count(q, 'pearl')).toBe(6); expect(g.save.worlds).toContain('tide'); G.cmd({ c: 'offer', world: 'tide' }, 1); expect(svc.count(q, 'pearl')).toBe(6);
    svc.give(p, 'mechcore', 1); G.cmd({ c: 'offer', world: 'gear' }); expect(g.save.worlds).not.toContain('gear'); g.save.tech.push('tech_gearboot'); G.run(2.2); expect(g.save.worlds).toContain('gear'); G.cmd({ c: 'offer', world: 'sky' }); expect(g.save.worlds).not.toContain('sky'); G.cmd({ c: 'offer', world: 'constructor' as WorldId });
    at(w, p, gate.x + 40, gate.z); G.cmd({ c: 'offer', world: 'tide' }); g.tick(); expect(G.conn.of('toast').at(-1)!.text).toContain('靠近');
  });
  it('解锁：祭坛共鸣核对灵阵元素', () => {
    const G = boot(1, 3), g = G.game, p = G.p, w = G.w(), altar = bld(w, 'altar'); const l = ['galehawk', 'cloudsheep', 'windkoi'].map(s => addBeast(p, s)); expect(l.every(b => [getSpecies(b.sp)!.element, getSpecies(b.sp)!.element2].includes('wind'))).toBe(true);
    beside(w, p, altar); p.save.presets[0] = { weapon: l[0].uid, wing: l[1].uid }; G.cmd({ c: 'attune', world: 'sky' }); expect(g.save.worlds).not.toContain('sky'); G.cmd({ c: 'attune', world: 'ember' }); expect(g.save.worlds).not.toContain('ember'); p.save.presets[0].f1 = l[2].uid; at(w, p, altar.x + 25, altar.z); G.cmd({ c: 'attune', world: 'sky' }); expect(g.save.worlds).not.toContain('sky');
    beside(w, p, altar); G.cmd({ c: 'interact', id: altar.id }); G.cmd({ c: 'attune', world: 'sky' }); expect(g.save.worlds).toContain('sky'); G.game.tick(); expect((G.conn.of('open').at(-1)!.data as { elements: Record<string, number> }).elements.wind).toBe(3);
  });
  it('解锁：图鉴合计 30 种 / 七枚界核', () => {
    const G = boot(2, 3), g = G.game, all = ['mossbun', 'leafox', 'galehawk', 'pebblehog', 'dewmoth', 'cindercub', 'magmole', 'sandviper', 'ashvulture', 'glassscarab', 'snowpaw', 'frostowl', 'icicrab', 'yetimp', 'auroray', 'bubblefin', 'coralturtle', 'voltel', 'inkoct', 'pearlclam', 'cloudsheep', 'thunderlark', 'windkoi', 'pinwheel', 'starbeetle', 'soulcat', 'gravebat', 'bonewolf', 'lanternfungus', 'mirrorwraith'];
    all.forEach((s, i) => { const c = G.ps[i % 2].save.codex; c[s] = { seen: true, caught: i === 29 ? 0 : 1, forms: [] }; }); G.run(2.2); expect(g.save.worlds).not.toContain('gear'); G.ps[1].save.codex.mirrorwraith.caught = 1; G.run(2.2); expect(g.save.worlds).toContain('gear');
    const cores = WORLDS.slice(0, 7).map(w => w.core!); for (const c of cores.slice(0, 6)) svc.give(G.ps[0], c, 1); svc.give(G.ps[0], cores[0], 1); expect(g.save.worlds).not.toContain('primal'); svc.give(G.ps[1], cores[6], 1); expect(g.save.worlds).toContain('primal');
  });
  it('显现：标出宝箱机关矿晶，参数越界安全', () => {
    const G = boot(2, 3), w = G.w(), c = chests(w)[0]; beside(w, G.p, c); at(w, G.ps[1], G.p.x + 5, G.p.z); G.conns.forEach(k => k.clear()); svc.reveal(w, G.p, 60, 12); svc.reveal(w, G.p, NaN, 5); svc.reveal(w, G.p, -4, 5); G.game.tick(); for (const k of G.conns) { const m = k.of('fx').flatMap(m => m.e).filter(e => e.f === 'mark'); expect(m.some(e => e.kind === 'chest' && e.dur === 12)).toBe(true); expect(m.length).toBeLessThanOrEqual(30); }
  });
  it('流浪裂隙：绽开、界面、免符钥进入、用后合拢', async () => {
    const { spawnStray } = await import('../src/sim/systems/worlds/scan'); const G = boot(1, 3), w = G.w(), p = G.p, e = spawnStray(w, p, 'maw', 1) as MiscEnt; expect(e).toBeTruthy(); at(w, p, e.x + 1.5, e.z); G.cmd({ c: 'interact', id: e.id }); G.game.tick(); expect(G.conn.of('open').at(-1)).toMatchObject({ ui: 'rift', data: { stray: { realm: 'maw', tier: 1 }, keys: 0 } });
    G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 5 }); expect(G.w().key).toMatch(/^realm:maw:1:/); expect(p.realm).toBeTruthy(); expect(e.expire).toBeLessThanOrEqual(w.time + 1);
  });
});
