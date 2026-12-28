/** 开局资源：主线前段所需是否就在门口、重生够不够快、老存档接不接得上、「往哪儿采」答得对不对。远近数字可用 npx tsx tests/starter.ts 打印 */
import { describe, expect, it } from 'vitest';
import type { NodeEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { getBuilding, mustWorld, nodesOf } from '../src/shared/data';
import { hashStr } from '../src/shared/math';
import { addPlot } from '../src/sim/systems/home/plots';
import { addBld } from '../src/sim/systems/home/structure';
import { GROVE_SLOT, ancient, layout } from '../src/sim/systems/progress/nodes';
import { place } from '../src/sim/systems/progress/move';
import { Game, newSave } from '../src/sim/game';
import { World as Sim } from '../src/sim/world';
import { FakeConn, boot } from './helpers';
import { bills, floorYield, probe, reach, sources, type Probe } from './starter';

const nodes = (w: World) => [...w.ents.values()].filter((e): e is NodeEnt => e.kind === 'node'), grove = (e: { slot: number }) => e.slot >= GROVE_SLOT && e.slot < 10000;
const within = (p: Probe, item: string, r: number) => p.spots.filter(s => s.d <= r).reduce((n, s) => n + floorYield(s.id, item), 0);
const bare = (id: string, seed: number) => { const d = mustWorld(id); return new Sim(new Game(newSave('t', 't', seed), { solo: true }), id, d, hashStr(id + seed)); };
const LOOK = { hue: 0, hair: 0, skin: 0, robe: 0 };

describe('开局资源', () => {
  const ps: Probe[] = [];
  it('青岚：四十个种子，第一步的树、石、草三十米内够三人份，草丛四面都有，广场上不长东西', () => {
    for (let s = 1; s <= 40; s++) {
      const p = probe('verdant', s); ps.push(p); const at = `种子 ${s}`;
      for (const [item, n] of [['wood', 10], ['stone', 6], ['fiber', 8]] as const) expect(within(p, item, 30), `${at} ${item}`).toBeGreaterThanOrEqual(n * 3);
      const a = p.spots.filter(x => x.id === 'grass_tuft' && x.d <= 30).map(x => Math.atan2(x.x, x.z)).sort((x, y) => x - y), gap = Math.max(...a.map((v, i) => (a[(i + 1) % a.length] - v + Math.PI * 2) % (Math.PI * 2))); expect(gap, `${at} 草丛空档`).toBeLessThan(Math.PI * 2 / 3);
      expect(p.spots.filter(x => x.quick !== 1)[0].d, `${at} 广场`).toBeGreaterThan(8.5);
    }
  }, 180000);
  it('青岚：离界前每一步所需，第一处不过四十五米，凑够不过七十米', () => {
    const w = mustWorld('verdant'), l = bills('verdant', 1, 16).flatMap(({ q, b }) => [...b].map(([id, n]) => ({ q: q.id, id, n }))).concat([['herb', 6], ['berry', 10], ['mushroom', 4], ['ironore', 10], ['crystal', 6]].map(([id, n]) => ({ q: '常备', id: id as string, n: n as number }))).filter(x => sources(w, x.id).length);
    expect(new Set(l.map(x => x.id)).size).toBeGreaterThanOrEqual(10); expect(ps.length).toBe(40);
    for (const p of ps) for (const { q, id, n } of l) { const r = reach(p, id, n); expect(r.first, `种子 ${p.seed} ${q} ${id} 最近`).toBeLessThanOrEqual(45); expect(r.enough, `种子 ${p.seed} ${q} ${id}×${n}`).toBeLessThanOrEqual(70); }
  });
  it('矿坡、林子、晶坳成片：同类挨着长', () => {
    for (const id of ['tree_green', 'grass_tuft', 'ore_copper', 'crystal_spirit', 'bush_berry', 'mound_clay']) { const d = ps.flatMap(p => { const l = p.spots.filter(x => x.id === id && x.quick !== 1); return l.map(x => Math.min(...l.filter(y => y !== x).map(y => Math.hypot(x.x - y.x, x.z - y.z)))); }).sort((a, b) => a - b); expect(d[Math.floor(d.length / 2)], id).toBeLessThan(5); }
  });
  it('给开田盖房留了空：四十个种子，四十米内都有七米见方的平整空地，且不止一处', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const w = bare('verdant', seed), t = w.terrain, h0 = t.pois.find(p => p.kind === 'spawn')!, l = layout(w), hit: [number, number][] = [];
      for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) {
        const d = Math.hypot(x, z), X = h0.x + x, Z = h0.z + z; if (d < 14 || d > 40 || hit.some(([a, b]) => Math.hypot(a - x, b - z) < 8) || l.some(e => Math.hypot(e.x - X, e.z - Z) < 4.5) || t.solids.some(q => Math.abs(q.x - X) < q.hx + 4 && Math.abs(q.z - Z) < q.hz + 4)) continue;
        let lo = Infinity, hi = -Infinity; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const h = t.biome(X + i, Z + j) === 'path' ? 1e8 : t.height(X + i, Z + j); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo <= 0.5 && (t.water === null || lo > t.water + 0.4)) hit.push([x, z]);
      }
      expect(hit.length, `种子 ${seed}`).toBeGreaterThanOrEqual(2);
    }
  }, 180000);
  // 其余七界：到了就要采的头一样。沧珠蚌长在浅水里，出生岛外才有，放宽到九十与一百米
  it.each([['ember', 'obsidian', 8], ['ember', 'emberore', 12], ['ember', 'cactusfruit', 4], ['ember', 'sulfur', 4], ['frost', 'frostore', 12], ['tide', 'pearl', 4], ['sky', 'thunderjade', 5], ['sky', 'stardust', 6], ['shade', 'soulshard', 10], ['gear', 'mithrilore', 14], ['primal', 'chaosstone', 10], ['primal', 'dragonvein', 4]] as const)('%s：%s×%i 就在出生点近旁', (world, item, n) => {
    for (let s = 1; s <= 8; s++) { const r = reach(cache(world, s), item, n); expect(r.first, `种子 ${s}`).toBeLessThanOrEqual(world === 'tide' ? 90 : 45); expect(r.enough, `种子 ${s}`).toBeLessThanOrEqual(world === 'tide' ? 100 : 70); }
  }, 180000);
  const memo = new Map<string, Probe>(), cache = (w: string, s: number) => { const k = w + s; let p = memo.get(k); if (!p) memo.set(k, p = probe(w, s)); return p; };
});

describe('布置的确定性', () => {
  const key = (l: { slot: number; def: { id: string }; x: number; z: number }[]) => hashStr(JSON.stringify(l.map(n => [n.slot, n.def.id, +n.x.toFixed(3), +n.z.toFixed(3)])));
  it('同一种子两次相同，槽位不重号', () => { for (const id of ['verdant', 'ember', 'tide']) { const a = layout(bare(id, 5)), b = layout(bare(id, 5)); expect(key(a)).toBe(key(b)); expect(new Set(a.map(s => s.slot)).size).toBe(a.length); expect(key(layout(bare(id, 6)))).not.toBe(key(a)); } });
  // 指纹取自资源地上线之前的版本：全图撒点的次序与随机数流一旦变动，老存档的采尽记录就会错位
  it.each([['verdant', 7, 410, 981759643], ['ember', 7, 268, 2592730534], ['tide', 7, 282, 1129459945]] as const)('%s 旧槽位与旧版一处不差', (id, seed, n, h) => { const w = bare(id, seed), l = ancient(w).filter(s => s.slot < GROVE_SLOT); expect(l.length).toBe(n); expect(key(l)).toBe(h);
    // 落到浮岛上：旧槽位一个不少、种类不变，核心区里的（除非压着新立的传送石）原地不动
    const now = new Map(layout(w).map(s => [s.slot, s])), t = w.terrain, stone = t.pois.filter(p => p.kind === 'way'); let kept = 0; for (const s of ancient(w)) { const q = now.get(s.slot)!; expect(q?.def.id, `槽位 ${s.slot}`).toBe(s.def.id); if (Math.hypot(s.x, s.z) > 185 || stone.some(p => Math.hypot(p.x - s.x, p.z - s.z) < 6)) continue; kept++; expect([q.x, q.z]).toEqual([s.x, s.z]); expect(Math.abs(q.y - s.y), `槽位 ${s.slot} 的高度`).toBeLessThan(t.water !== null && s.y < t.water ? 2.5 : 0.01); }   // 沧溟往外岛修的涉水堤会垫高一点旧海床
    expect(kept).toBeGreaterThan(120); });
});

describe('重生', () => {
  const wait = (n: number, id: string) => {
    const g = boot(n, 11), w = g.w(), e = nodes(w).find(x => grove(x) && x.def.id === id && x.quick! < 1)!; g.run(0.2); for (const p of g.ps) place(w, p, e.x + 2, e.z + 2); let t = 0, k = 0;
    for (; k < 12; k++) { g.cmd({ c: 'interact', id: e.id }); g.run(0.6); if (e.hp <= 0) break; } expect(e.hp, '采尽').toBeLessThanOrEqual(0); t = e.respawnAt - w.time; return t / e.def.respawn;
  };
  it('出生区长得快，十人一起时更快', () => { const one = wait(1, 'grass_tuft'), ten = wait(10, 'grass_tuft'); expect(one).toBeGreaterThan(0.2); expect(one).toBeLessThan(0.3); expect(ten).toBeGreaterThan(0.06); expect(ten).toBeLessThan(0.1); });
});

describe('老存档', () => {
  const raise = (w: World, id: string, x: number, z: number, rot: 0 | 1, owner: string) => addBld(w, getBuilding(id)!, { x, y: w.terrain.height(x, z), z, rot }, { owner });
  /** 造一份没有资源地时代的存档：去掉新字段与新槽位的记录 */
  const old = (js: string) => { const s = JSON.parse(js); const g = s.worldState['verdant:gather']; expect(g).toBeTruthy(); delete g.g; delete g.off; g.gone = g.gone.filter(([i]: [number]) => i < GROVE_SLOT || i >= 10000); return s; };
  const load = (s: unknown) => { const g = new Game(s as never, { solo: true }), c = new FakeConn('n'); g.handle(c, { c: 'join', name: '旧友', pid: 'p0', look: LOOK }); return { g, c, p: g.players.get('p0')!, w: g.worldOf(g.players.get('p0')!) }; };
  it('采尽记录不错位，屋舍田地里不长树，站着的地方不顶人；补上的随后照常存取', () => {
    const a = boot(1, 23), w = a.w(), p = a.p; for (const e of [...w.ents.values()]) if (e.kind === 'beast') w.remove(e); a.run(0.4);
    const L = nodes(w).filter(grove), tree = L.find(e => e.def.id === 'tree_green')!, ore = L.find(e => e.def.id === 'ore_copper')!, rock = L.filter(e => e.def.id === 'rock_wind').at(-1)!, tuft = L.find(e => e.def.id === 'grass_tuft')!, base = nodes(w).filter(e => e.slot < GROVE_SLOT);
    // 旧版里采掉三处；在如今会长树的地方盖了工作台，长矿的地方开了田，草甸被围进院墙，人站在岩石的位置上
    const dug = [base[3], base[60], base[200]]; for (const e of dug) { e.hp = 0; e.respawnAt = w.time + 300; (w.state.gather as { gone: Set<NodeEnt> }).gone.add(e); }
    const at = { tree: [tree.x, tree.z], ore: [ore.x, ore.z], tuft: [tuft.x, tuft.z] }, spot = [rock.x, rock.z]; for (const e of L) w.remove(e);
    raise(w, 'workbench', at.tree[0], at.tree[1], 0, p.pid); addPlot(w, Math.floor(at.ore[0]) + 0.5, w.terrain.height(at.ore[0], at.ore[1]), Math.floor(at.ore[1]) + 0.5, p.pid);
    for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) raise(w, 'fence_wood', at.tuft[0] + dx, at.tuft[1] + dz, dx ? 1 : 0, p.pid);
    p.x = spot[0]; p.z = spot[1]; p.y = w.terrain.height(p.x, p.z); p.safePos = [p.x, p.y, p.z]; a.game.saveNow(); const s = old(JSON.stringify(a.game.save));
    const b = load(s); for (let i = 0; i < 3; i++) b.g.tick(); const N = nodes(b.w), has = (x: number, z: number, r: number) => N.filter(e => grove(e) && Math.hypot(e.x - x, e.z - z) < r);
    for (const e of N.filter(e => e.slot < GROVE_SLOT)) expect(e.hp <= 0, `槽位 ${e.slot}`).toBe(dug.some(d => d.slot === e.slot)); for (const d of dug) { const e = N.find(x => x.slot === d.slot)!; expect([e.def.id, +e.x.toFixed(2), +e.z.toFixed(2)]).toEqual([d.def.id, +d.x.toFixed(2), +d.z.toFixed(2)]); }
    expect(N.filter(grove).length).toBeGreaterThan(100); expect(has(at.tree[0], at.tree[1], 1.6)).toEqual([]); expect(has(at.ore[0], at.ore[1], 1.6)).toEqual([]); expect(has(at.tuft[0], at.tuft[1], 1)).toEqual([]);
    const here = N.filter(e => Math.hypot(e.x - b.p.x, e.z - b.p.z) < e.radius + 0.4 && e.hp > 0); expect(here.map(e => e.def.id), '人不能嵌在石头里').toEqual([]);
    // 存一次再读：作罢的不会又冒出来
    const n1 = N.length; b.g.saveNow(); const c = load(JSON.parse(JSON.stringify(b.g.save))); for (let i = 0; i < 3; i++) c.g.tick(); expect(nodes(c.w).length).toBe(n1); expect(nodes(c.w).filter(e => grove(e) && Math.hypot(e.x - at.tree[0], e.z - at.tree[1]) < 1.6)).toEqual([]);
  });
  it('后来才盖的房子：采尽的资源点不再往院里长', () => {
    const g = boot(1, 23), w = g.w(), e = nodes(w).find(x => grove(x) && x.def.id === 'grass_tuft')!; g.run(0.2); place(w, g.p, e.x + 2, e.z + 2); for (let k = 0; k < 6 && e.hp > 0; k++) { g.cmd({ c: 'interact', id: e.id }); g.run(0.6); } expect(e.hp).toBeLessThanOrEqual(0);
    raise(w, 'workbench', e.x + 1.8, e.z, 0, g.p.pid); place(w, g.p, e.x + 30, e.z); e.respawnAt = w.time; g.run(3); expect(e.hp).toBeLessThanOrEqual(0);
  });
});

describe('打听最近的资源点 seek', () => {
  const ask = (g: ReturnType<typeof boot>, item: string) => { g.run(0.6); g.conn.clear(); g.cmd({ c: 'seek', item }); g.game.tick(); return g.conn.of('seek')[0]; };
  it('答的是最近一处没采尽的；采尽了就说还要多久；没有则空着', () => {
    const g = boot(1, 3), w = g.w(), r = ask(g, 'copperore')!, l = nodes(w).filter(e => e.def.id === 'ore_copper').sort((a, b) => Math.hypot(a.x - g.p.x, a.z - g.p.z) - Math.hypot(b.x - g.p.x, b.z - g.p.z)); expect(r.def).toBe('ore_copper'); expect(Math.hypot(r.x! - l[0].x, r.z! - l[0].z)).toBeLessThan(0.2); expect(r.wait).toBeUndefined();
    l[0].hp = 0; l[0].respawnAt = w.time + 500; const r2 = ask(g, 'copperore')!; expect(Math.hypot(r2.x! - l[1].x, r2.z! - l[1].z)).toBeLessThan(0.2); for (const e of l) { e.hp = 0; e.respawnAt = w.time + 90; } const r3 = ask(g, 'copperore')!; expect(r3.wait).toBeGreaterThan(80); expect(r3.wait).toBeLessThanOrEqual(90);
    expect(ask(g, 'mithrilore')).toEqual({ m: 'seek', item: 'mithrilore' }); expect(ask(g, 'constructor')).toEqual({ m: 'seek', item: 'constructor' }); expect(JSON.stringify(r).length).toBeLessThan(110);
  });
  it('连问会被压住；秘境里不答', () => { const g = boot(1, 3); g.run(1); g.conn.clear(); for (let i = 0; i < 20; i++) g.cmd({ c: 'seek', item: 'wood' }); g.game.tick(); expect(g.conn.of('seek').length).toBe(1);
    g.cmd({ c: 'cheat', cmd: 'realm tomb 1' }); for (let i = 0; i < 100 && !g.p.realm; i++) g.game.tick(); expect(g.p.realm).toBeTruthy(); expect(ask(g, 'wood')).toEqual({ m: 'seek', item: 'wood' }); });
  it('nodesOf：必掉的优先，机关不算', () => { const v = mustWorld('verdant'); expect(nodesOf(v, 'fiber')).toEqual(['grass_tuft']); expect(nodesOf(v, 'coal')).toEqual(['ore_coal']); expect(nodesOf(v, 'talisman1')).toEqual([]); expect(nodesOf(v, 'dewdrop')).toEqual(['herb_spirit']); });
});
