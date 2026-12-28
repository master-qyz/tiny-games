/** 秘境搜打撤：进入 → 搜索 → 撤离 / 阵亡，集结、分队、断线、词缀 */
import { describe, expect, it, vi } from 'vitest';
import type { RealmHud, RiftData, SearchData } from '../src/shared/protocol';
import { MUTATORS, REALMS, getItem, getQuest, getRealm, getSpecies } from '../src/shared/data';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import type { BldEnt, ChestEnt, PlayerEnt } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import { priv } from '../src/sim/systems/progress/priv';
import { goalNeed, start } from '../src/sim/systems/progress/goals';
import { startRealm } from '../src/sim/systems/realm/lobby';
import { pack } from '../src/sim/systems/realm/director';
import { split } from '../src/sim/systems/realm/settle';
import { REALM, rs, runs } from '../src/sim/systems/realm/state';
import { FakeConn, boot as boot0 } from './helpers';

vi.setConfig({ testTimeout: 120000 });
type B = ReturnType<typeof boot0>;
/** 清空开局自带的补给，便于核对物品去向 */
const boot = (n = 1, seed = 5) => { const G = boot0(n, seed); for (const p of G.ps) { p.save.bag.fill(null); p.save.hot.fill(''); } return G; };
const hud = (G: B, i = 0) => G.conns[i].of('self').map(m => (m as unknown as { s?: { realm?: RealmHud }; p?: { realm?: RealmHud } }).s?.realm).filter(Boolean).at(-1) as RealmHud;
const at = (w: World, p: PlayerEnt, x: number, z: number) => { p.x = x; p.z = z; p.y = w.ground(x, z, w.terrain.height(x, z) + 1); p.vx = p.vz = 0; w.reindex(p); };
const rift = (w: World) => [...w.ents.values()].find(e => e.kind === 'bld' && e.def.func.t === 'riftgate') as BldEnt;
const chests = (w: World) => [...w.ents.values()].filter((e): e is ChestEnt => e.kind === 'chest' && !e.dead);
/** 清场，让流程测试不受野兽与夺宝者干扰 */
const calm = (w: World) => { for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u); const s = rs(w)!; s.guards.length = 0; s.waveAt = s.surgeAt = s.dreamAt = s.exclusiveAt = Infinity; };
const god = (G: B, on = true) => G.ps.forEach(p => { priv(p).god = on; });
/** 直接开一局（跳过裂门），默认无干扰词缀 */
function dive(G: B, id = 'tomb', tier = 1, o: { pvp?: boolean; muts?: string[]; squads?: ('team' | 'solo')[]; keep?: boolean } = {}) {
  const w = startRealm(G.game, getRealm(id)!, tier, !!o.pvp, G.ps.map((p, i) => ({ p, squad: o.squads?.[i] ?? 'team' as const })), o.muts ?? ['omen']), s = rs(w)!; if (!o.keep) { calm(w); G.game.save.time = 0.4; } return { w, s };
}
const last = (G: B, i = 0) => { G.game.tick(); return G.conns[i].of('realmEnd').at(-1)?.r; };
const exit = (w: World, id = 'open') => rs(w)!.exits.find(e => e.id === id)!;

describe('进入', () => {
  it('携带品：点了名就只带点名的，乱写的不理；材料点名也带不进去', () => {
    const G = boot(), p = G.p, w0 = G.w(), e = rift(w0); at(w0, p, e.x + 2, e.z); svc.give(p, REALM.key, 5); svc.give(p, 'potion_hp1', 7); svc.give(p, 'bread', 6); svc.give(p, 'wood', 30); p.save.hot[0] = 'potion_hp1';
    G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 1, pack: ['bread', 'wood', 'nope', 3 as never] }); expect(G.w().key).toMatch(/^realm:/); expect(p.realm!.bag.flatMap(i => i ? [i.id] : [])).toEqual(['bread']); expect(svc.count(p, 'potion_hp1') + (p.save.bag.find(i => i?.id === 'potion_hp1')?.n ?? 0)).toBeGreaterThan(0);
  });
  it('裂门：界面、非法参数、距离、符钥、携带品、实例开启', () => {
    const G = boot(1, 5), p = G.p, w = G.w(), g = rift(w), toast = () => { G.game.tick(); return G.conn.of('toast').at(-1)?.text ?? ''; }; at(w, p, g.x + 40, g.z); G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 1 }); expect(toast()).toContain('裂门');
    at(w, p, g.x + 2.6, g.z + 1.6); G.cmd({ c: 'interact', id: g.id }); G.game.tick(); const d = G.conn.of('open').at(-1)!; expect(d.ui).toBe('rift'); expect((d.data as RiftData).realms.length).toBe(3); expect((d.data as RiftData).lv).toEqual([...(d.data as RiftData).lv].sort((a, b) => a - b));
    G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 2 }); expect(toast()).toContain('符钥'); svc.give(p, REALM.key, 5);
    for (const c of [{ realm: 'nope', tier: 1 }, { realm: 'tomb', tier: 0 }, { realm: 'tomb', tier: 6 }, { realm: 'tomb', tier: 1.5 }, { realm: 'tomb', tier: -3 }, { realm: '__proto__', tier: 1 }, { realm: 'tomb', tier: NaN }]) { G.cmd({ c: 'realm', op: 'enter', ...c } as never); expect(p.realm).toBeUndefined(); } expect(svc.count(p, REALM.key)).toBe(5);
    svc.give(p, 'potion_hp1', 7); svc.give(p, 'wood', 30); p.save.hot[0] = 'potion_hp1'; p.save.hot[1] = 'wood'; G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 2 }); const r = G.w(); expect(r.key).toMatch(/^realm:tomb:2:/); expect(p.save.bag.some(i => i?.id === REALM.key && i.n === 3)).toBe(true);
    expect(p.realm!.bag.filter(Boolean)).toEqual([expect.objectContaining({ id: 'potion_hp1', n: 7 })]); expect(p.save.bag.some(i => i?.id === 'potion_hp1')).toBe(false); expect(p.save.bag.find(i => i?.id === 'wood')!.n).toBe(30);
    G.conn.clear(); G.run(1.2); const h = hud(G); expect(h).toBeTruthy(); expect(h.extracts.length).toBe(3); expect(h.left).toBeGreaterThan(600); expect(h.squads[0]).toMatchObject({ name: '我方', alive: 1 }); expect(h.squads.length).toBe(1 + 3 * (rs(r)!.muts.has('doubleraid') ? 2 : 1)); G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 1 }); expect(G.w()).toBe(r);
  });
  it('集结：十秒窗口、同行、退出、远离者不带、付费者为任一成员', () => {
    const G = boot(4, 5), w = G.w(), g = rift(w), g0 = G.game; G.ps.forEach((p, i) => at(w, p, g.x + 2.6 + i * 0.3, g.z + 1.6)); svc.give(G.p, REALM.key, 1);
    G.cmd({ c: 'realm', op: 'enter', realm: 'mirage', tier: 1 }); expect(G.p.realm).toBeUndefined(); G.cmd({ c: 'realm', op: 'enter' } as never, 1); G.cmd({ c: 'realm', op: 'enter' } as never, 2); g0.tick(); expect((G.conn.of('open').at(-1)!.data as RiftData).lobby).toMatchObject({ realm: 'mirage', tier: 1, joined: true, members: [{ name: '灵师0' }, { name: '灵师1' }, { name: '灵师2' }] });
    G.cmd({ c: 'realm', op: 'abandon' }, 2); at(w, G.ps[1], g.x + 90, g.z); G.run(10.2); expect(G.p.realm).toBeTruthy(); expect(G.ps.slice(1).every(p => !p.realm)).toBe(true); expect(g0.worldOf(G.ps[1]).key).toBe('verdant'); expect(svc.count(G.p, REALM.key)).toBe(0);
    const n = G.ps[3]; svc.give(n, REALM.key, 2); G.ps.slice(1).forEach(p => at(w, p, g.x + 2.6, g.z + 1.6)); G.cmd({ c: 'realm', op: 'enter', realm: 'maw', tier: 1 }, 3); G.cmd({ c: 'realm', op: 'enter' } as never, 1); expect(n.realm).toBeUndefined(); G.cmd({ c: 'realm', op: 'enter' } as never, 2); expect(new Set(G.ps.slice(1).map(p => g0.worldOf(p).key)).size).toBe(1); expect(G.ps.slice(1).every(p => p.realm?.squad === 'P')).toBe(true); expect(svc.count(n, REALM.key)).toBe(1);
  });
  it('联机宿主：地形在集结期间分帧备好才开门，落空的预约不留存', () => {
    const G = boot(2, 5), w = G.w(), g = rift(w), g0 = G.game, held = () => (g0 as unknown as { made: Map<string, unknown> }).made.size; g0.opts.warm = true; G.ps.forEach(p => at(w, p, g.x + 2.6, g.z + 1.6)); svc.give(G.p, REALM.key, 5); const go = () => G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 1 });
    go(); G.cmd({ c: 'realm', op: 'enter' } as never, 1); G.run(0.5); expect(G.p.realm).toBeUndefined(); let n = 0; while (g0.urgent && n++ < 5000) g0.warm(2); expect(n).toBeGreaterThan(3); expect(held()).toBe(1); G.run(0.1); expect(G.ps.every(p => p.realm)).toBe(true); expect(held()).toBe(0); expect(svc.count(G.p, REALM.key)).toBe(4);
    const H = boot(2, 6), v = H.w(), r = rift(v); H.game.opts.warm = true; H.ps.forEach(p => at(v, p, r.x + 2.6, r.z + 1.6)); svc.give(H.p, REALM.key, 1); H.cmd({ c: 'realm', op: 'enter', realm: 'maw', tier: 1 }); expect(H.game.urgent).toBe(true); H.cmd({ c: 'realm', op: 'abandon' }); expect(H.game.urgent).toBe(false);
  });
  it('集结中断线：成员移除，无人则取消且不扣符钥', () => { const G = boot(2, 5), w = G.w(), g = rift(w); G.ps.forEach(p => at(w, p, g.x + 2.6, g.z + 1.6)); svc.give(G.p, REALM.key, 1); G.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 1 }); G.game.drop(G.conn); G.run(11); expect([...G.game.worlds.keys()].some(k => k.startsWith('realm:'))).toBe(false); expect(G.game.save.players.p0.bag.some(i => i?.id === REALM.key && i.n === 1)).toBe(true); });
});

describe('搜索', () => {
  it('逐格揭示、取物、受击与走动中断、封印减速与破解', () => {
    const G = boot(1, 5), { w } = dive(G), p = G.p, c = chests(w).find(c => !c.lock && c.items.length >= 3 && !rs(w)!.mimics.has(c.id))!, want = c.items.map(i => ({ ...i! })); at(w, p, c.x + 1.4, c.z); G.run(4.2); const search = () => G.conn.of('open').at(-1)!.data as SearchData;
    G.cmd({ c: 'interact', id: c.id }); G.game.tick(); expect(search().state).toBe('searching'); expect(search().items.every(i => i === '?')).toBe(true); G.cmd({ c: 'interact', id: c.id, act: 'take', arg: 0 }); expect(p.realm!.bag.every(i => !i)).toBe(true); for (let i = 0; i < 200 && c.searched < 1; i++) G.game.tick(); expect(search().items[0]).toMatchObject({ id: want[0].id }); expect(search().items[1]).toBe('?');
    for (const a of [-1, 1.5, 99, 'x', NaN]) G.cmd({ c: 'interact', id: c.id, act: 'take', arg: a } as never); G.cmd({ c: 'interact', id: c.id, act: 'take', arg: 0 }); expect(p.realm!.bag.find(i => i?.id === want[0].id)!.n).toBe(want[0].n); expect(c.items[0]).toBeNull();
    p.lastHurt = w.time; G.run(0.1); expect(p.realm!.search).toBeUndefined(); const k = c.searched; G.run(3); expect(c.searched).toBe(k); G.cmd({ c: 'interact', id: c.id }); at(w, p, p.x + 2, p.z); G.run(0.1); expect(p.realm!.search).toBeUndefined(); at(w, p, c.x + 1.4, c.z); G.cmd({ c: 'interact', id: c.id }); G.run(20); expect(c.searched).toBe(c.items.length); expect(c.opened).toBe(false); G.cmd({ c: 'interact', id: c.id, act: 'takeAll' }); expect(c.opened).toBe(true);
    for (const s of want) expect(p.realm!.bag.some(i => i?.id === s.id)).toBe(true); const l = chests(w)[3]; l.lock = 'thunder'; l.items = [{ id: 'wood', n: 1 }]; l.searched = 0; rs(w)!.mimics.clear(); at(w, p, l.x + 1.2, l.z); G.cmd({ c: 'interact', id: l.id }); const t = p.realm!.search!.total; svc.worldHit(w, p, l, { charge: 1 }, { element: 'fire' } as never); expect(l.lock).toBe('thunder'); svc.worldHit(w, p, l, { charge: 1 }, { element: 'thunder' } as never); expect(l.lock).toBeUndefined(); expect(p.realm!.search!.left).toBeLessThanOrEqual(t / 3 + 0.01);
  });
  it('宝匣怪：现形、看守宝物、击败后吐出', () => { const G = boot(1, 5), { w, s } = dive(G), c = chests(w).find(c => !c.lock)!; god(G); s.mimics.clear(); s.mimics.add(c.id); c.items = [{ id: 'relic_jade', n: 1 }]; at(w, G.p, c.x + 1.4, c.z); G.cmd({ c: 'interact', id: c.id }); expect(w.get(c.id)).toBeUndefined(); const u = [...w.units.values()].find(u => u.kind === 'beast' && u.sp === 'mimicchest')!; expect(u).toBeTruthy(); svc.hurt(w, u, 1e9, { src: G.p, trueDmg: true } as never); G.run(0.3); expect([...w.ents.values()].some(e => e.kind === 'drop' && e.stack.id === 'relic_jade') || svc.count(G.p, 'relic_jade') > 0).toBe(true); });
  it('冥府路引：幽冥未开时标出藏处；只会换到还没搜完的容器；空手撤离有交代', () => {
    const G = boot(1, 5), { w, s } = dive(G, 'tomb', 2), p = G.p, t = () => G.conns[0].of('toast').map(m => m.text).join('\n'), marks = () => G.conns[0].of('fx').flatMap(m => m.e).filter(f => f.f === 'mark'); G.run(6.5); calm(w); const c0 = w.get<ChestEnt>(s.pass!.chest!)!; expect(t()).toContain('冥府路引'); expect(marks().some(m => Math.hypot(m.x - c0.x, m.z - c0.z) < 1)).toBe(true);
    const rest = chests(w).filter(c => c !== c0), keep = rest.find(c => c.items.length > 0 && !s.mimics.has(c.id) && c.def !== 'fallen_bag')!; for (const c of rest) if (c !== keep) c.searched = c.items.length; keep.searched = 0; c0.items = c0.items.map(() => null); c0.opened = true; G.run(2.2); expect(s.pass!.chest).toBe(keep.id); expect(t()).toContain('换了藏处');
    const e = exit(w).ent; at(w, p, e.x, e.z); G.cmd({ c: 'interact', id: e.id }); calm(w); G.run(8.6); expect(p.realm).toBeUndefined(); expect(t()).toContain('没有带出冥府路引');
    const H = boot(1, 5); H.game.save.worlds.push('shade'); dive(H, 'tomb', 2); H.run(7); expect(H.conns[0].of('toast').some(m => m.text.includes('路引'))).toBe(false);
  });
  it('秘境里自动结算的主线奖励直接入行囊，阵亡不丢', () => {
    const G = boot(1, 5), p = G.p; dive(G); const q = getQuest('m31')!, items = q.rewards.items!; expect(items.length).toBeGreaterThan(0); p.save.quests = []; start(p, q); const st = p.save.quests.find(x => x.id === 'm31')!; st.prog = q.goals.map(x => goalNeed(x.g)); const n0 = items.map(i => p.save.bag.reduce((n, b) => n + (b?.id === i.id ? b.n : 0), 0));
    G.run(1.5); expect(p.save.questsDone).toContain('m31'); expect(p.realm).toBeTruthy(); items.forEach((i, k) => { expect(p.save.bag.reduce((n, b) => n + (b?.id === i.id ? b.n : 0), 0) - n0[k]).toBe(i.n); expect(p.realm!.bag.some(b => b?.id === i.id)).toBe(false); });
  });
  it('冥府路引：三阶古墓必得，容器被搬空时换处', () => {
    const G = boot(1, 5), { w, s } = dive(G, 'tomb', 3); expect(s.pass?.chest).toBeTruthy(); const c0 = w.get<ChestEnt>(s.pass!.chest!)!; c0.items = [null]; c0.opened = true; G.run(1.1); expect(s.pass!.chest).not.toBe(c0.id); const c = w.get<ChestEnt>(s.pass!.chest!)!; c.items = [{ id: 'wood', n: 1 }]; c.lock = undefined; at(w, G.p, c.x + 1.3, c.z); G.run(0.2); G.cmd({ c: 'interact', id: c.id }); G.run(5); G.cmd({ c: 'interact', id: c.id, act: 'takeAll' }); expect(svc.count(G.p, 'netherpass')).toBe(1);
    const i = G.p.realm!.bag.findIndex(b => b?.id === 'netherpass'); G.cmd({ c: 'safe', slot: i }); expect(G.p.realm!.safe[i]).toBe(false); expect(dive(boot(1, 5), 'tomb', 1).s.pass).toBeUndefined(); expect(dive(boot(1, 5), 'maw', 4).s.pass).toBeUndefined();
  });
});

describe('撤离', () => {
  it('常开点：站定引导、受击变慢但不停滞、走动中断、带回物品与灵兽、返回原处', () => {
    const G = boot(1, 5), p = G.p, home = G.w(), g = rift(home); at(home, p, g.x + 3, g.z); const pos = [p.x, p.z], { w, s } = dive(G), e = exit(w).ent, ev: unknown[] = []; G.game.bus.on('extract', q => ev.push(q)); G.run(4.2); calm(w); svc.give(p, 'relic_jade', 1); svc.give(p, 'wood', 12); const inst = svc.newInst('mossbun', 9, {}); p.realm!.beasts.push(inst);
    at(w, p, e.x + 9, e.z); G.cmd({ c: 'interact', id: e.id }); expect(p.realm!.extracting).toBeUndefined(); at(w, p, e.x + 1, e.z); G.cmd({ c: 'interact', id: e.id }); expect(p.realm!.extracting?.left).toBe(REALM.extract); calm(w); G.run(3); at(w, p, e.x - 1.5, e.z); G.run(0.1); expect(p.realm!.extracting).toBeUndefined();
    G.cmd({ c: 'interact', id: e.id }); calm(w); G.run(2); const left = p.realm!.extracting!.left; for (let i = 0; i < 20; i++) { p.lastHurt = w.time; G.game.tick(); } expect(left - p.realm!.extracting!.left).toBeCloseTo(REALM.harried, 1); const jade = p.save.jade; G.run(8); expect(p.realm).toBeUndefined(); expect(G.w().key).toBe('verdant'); expect(Math.hypot(p.x - pos[0], p.z - pos[1])).toBeLessThan(3);
    const r = last(G)!; expect(r).toMatchObject({ ok: true, realm: 'tomb', tier: 1 }); expect(r.items.map(i => i.id).sort()).toEqual(['relic_jade', 'wood']); expect(r.value).toBe(getItem('relic_jade')!.value + 12 * getItem('wood')!.value); expect(svc.count(p, 'relic_jade')).toBe(1); expect(p.save.beasts.some(b => b.uid === inst.uid)).toBe(true); expect(p.save.jade).toBeGreaterThan(jade); expect(ev.length).toBe(1); expect(p.team).toBe('P'); expect(runs(G.game).p0).toBeUndefined(); expect(G.game.save.offered['pass:tomb']).toBeUndefined(); G.run(1.5); expect(G.game.worlds.has(w.key)).toBe(false); expect(s.absent.size).toBe(0);
  });
  it('带出冥府路引才算通关古墟，并开启幽冥界', () => { const G = boot(1, 5), { w } = dive(G, 'tomb', 2), p = G.p, e = exit(w).ent; svc.give(p, 'netherpass', 1); at(w, p, e.x, e.z); G.run(4.2); G.cmd({ c: 'interact', id: e.id }); calm(w); expect(G.game.save.worlds).not.toContain('shade'); G.run(8.4); expect(G.game.save.offered['pass:tomb']).toBe(2); expect(G.game.save.worlds).toContain('shade'); });
  it('限时点与供奉点：状态随时间与供奉变化', () => {
    const G = boot(1, 5), { w, s } = dive(G), p = G.p, t = exit(w, 'timed'), o = exit(w, 'tribute'), st = (e: typeof t) => e.ent.data.state; expect([st(t), st(o)]).toEqual(['timed', 'locked']); at(w, p, t.ent.x, t.ent.z); G.cmd({ c: 'interact', id: t.ent.id }); expect(p.realm!.extracting).toBeUndefined(); w.time = s.dur * 0.31; G.run(1.1); calm(w); expect(st(t)).toBe('open'); w.time = s.dur * 0.73; G.run(1.1); expect(st(t)).toBe('locked');
    at(w, p, o.ent.x, o.ent.z); G.cmd({ c: 'interact', id: o.ent.id, act: 'tribute' }); expect(o.given).toBe(0); svc.give(p, 'potion_hp1', 3); svc.give(p, 'relic_jade', 1); const i = p.realm!.bag.findIndex(b => b?.id === 'relic_jade'); G.cmd({ c: 'safe', slot: i }); G.cmd({ c: 'interact', id: o.ent.id, act: 'tribute' }); expect(o.given).toBe(0); expect(svc.count(p, 'potion_hp1')).toBe(3);
    G.cmd({ c: 'safe', slot: i }); svc.give(p, 'crystal', 2); G.cmd({ c: 'interact', id: o.ent.id, act: 'tribute' }); expect(o.given).toBeGreaterThanOrEqual(o.need); expect(st(o)).toBe('open'); expect(svc.count(p, 'crystal')).toBe(0);
  });
  it('击败供奉守卫亦可开启；引导惊动敌人', () => {
    const G = boot(1, 5); god(G); const { w, s } = dive(G, 'tomb', 2, { keep: true }), g = s.guards.find(g => g.kind === 'tribute')!; at(w, G.p, g.x + 6, g.z); G.run(1.1); const u = w.get(g.ent)!; expect(u).toBeTruthy(); svc.hurt(w, u as never, 1e9, { src: G.p, trueDmg: true } as never); G.run(1.1); expect(exit(w, 'tribute').ent.data.state).toBe('open');
    calm(w); const e = exit(w).ent; at(w, G.p, e.x, e.z); const b = svc.spawnBeast(w, 'mossbun', 10, e.x + 14, e.z, { mode: 'wild' }), n = w.units.size; G.cmd({ c: 'interact', id: e.id }); expect(b.ai.target ?? b.ai.taunt).toBeTruthy(); expect(w.units.size).toBeGreaterThan(n);
  });
  it('背包放不下时掉落在脚边，不丢失', () => { const G = boot(1, 5), { w } = dive(G), p = G.p, e = exit(w).ent; for (let i = 0; i < p.save.bag.length; i++) p.save.bag[i] = { id: 'wood', n: getItem('wood')!.stack }; svc.give(p, 'relic_jade', 1); at(w, p, e.x, e.z); G.run(4.2); G.cmd({ c: 'interact', id: e.id }); calm(w); G.run(8.4); const h = G.w(); expect(h.key).toBe('verdant'); expect([...h.ents.values()].some(x => x.kind === 'drop' && x.stack.id === 'relic_jade')).toBe(true); });
});

describe('失败', () => {
  it('阵亡：保险格保留、其余丢失、上阵灵兽灵伤、不再滞留', () => {
    const G = boot(1, 5), p = G.p, b = svc.newInst('mossbun', 9, {}), idle = svc.newInst('leafox', 9, {}); p.save.beasts.push(b, idle); p.save.presets[p.save.preset] = { weapon: b.uid }; const { w } = dive(G); p.realm!.beasts.push(svc.newInst('galehawk', 9, {})); svc.give(p, 'relic_jade', 1); svc.give(p, 'wood', 9); svc.give(p, 'stone', 9); const slot = (id: string) => p.realm!.bag.findIndex(i => i?.id === id); p.save.safe = 1;
    G.cmd({ c: 'safe', slot: slot('wood') }); G.cmd({ c: 'safe', slot: slot('stone') }); expect(p.realm!.safe.filter(Boolean).length).toBe(1); for (const s of [-1, 99, 1.5, NaN]) G.cmd({ c: 'safe', slot: s }); svc.hurt(w, p, 1e9, { trueDmg: true } as never); G.run(4.5); expect(p.realm).toBeUndefined(); expect(G.w().key).toBe('verdant'); expect(p.hp).toBeGreaterThan(0);
    const r = last(G)!; expect(r.ok).toBe(false); expect(r.items.map(i => i.id)).toEqual(['wood']); expect(r.lost.map(i => i.id).sort()).toEqual(['relic_jade', 'stone']); expect(r.reason).toBeTruthy(); expect(svc.count(p, 'relic_jade')).toBe(0); expect(b.wound).toBeGreaterThan(590); expect(idle.wound ?? 0).toBe(0); expect(p.save.beasts.some(x => x.sp === 'galehawk')).toBe(false); expect(runs(G.game).p0).toBeUndefined();
  });
  it('保险名额：未用满时自动护住最值钱的，关键之物除外', () => { const bag = [{ id: 'wood', n: 5 }, { id: 'relic_crown', n: 1 }, { id: 'relic_jade', n: 1 }, { id: 'netherpass', n: 1 }, null], q = split({ squad: 'P', bag, safe: [true, false, false, true, true], beasts: [], startedAt: 0, kills: 0 } as never, 3); expect(q.kept.map(i => i.id).sort()).toEqual(['relic_crown', 'wood']); expect(q.lost.map(i => i.id).sort()).toEqual(['netherpass', 'relic_jade']); });
  it('主动放弃与崩塌超时都判负', () => { let G = boot(1, 5); dive(G); G.cmd({ c: 'realm', op: 'abandon' }); expect(last(G)).toMatchObject({ ok: false, reason: '主动放弃' }); G = boot(1, 5); god(G); const { w, s } = dive(G); w.time = s.dur - 0.5; G.run(1.6); expect(last(G)).toMatchObject({ ok: false }); expect(G.p.realm).toBeUndefined(); });
  it('队友仍在时遗落灵囊可拾；收缩圈与崩塌阶段', () => {
    const G = boot(2, 5), { w, s } = dive(G), [p, q] = G.ps; p.save.safe = 0; svc.give(p, 'relic_jade', 1); const { x, z } = p; G.cmd({ c: 'realm', op: 'abandon' }); const c = chests(w).find(c => c.def === 'fallen_bag')!; expect(c.items.map(i => i!.id)).toEqual(['relic_jade']); expect(Math.hypot(c.x - x, c.z - z)).toBeLessThan(3); at(w, q, c.x + 1, c.z); G.cmd({ c: 'interact', id: c.id, act: 'takeAll' }, 1); expect(svc.count(q, 'relic_jade')).toBe(1);
    expect(s.phase).toBe('calm'); const r0 = s.r; w.time = s.dur * 0.7; G.game.tick(); expect(s.phase).toBe('shrink'); expect(s.r).toBeLessThan(r0); w.time = s.dur * 0.9; G.game.tick(); expect(s.phase).toBe('collapse'); expect(s.r).toBeLessThanOrEqual(REALM.r1); expect(Math.hypot(s.cx - s.end.x, s.cz - s.end.z)).toBeLessThan(0.1); const far = w.terrain.pois.filter(o => o.kind === 'spawn').sort((a, b) => Math.hypot(b.x - s.cx, b.z - s.cz) - Math.hypot(a.x - s.cx, a.z - s.cz))[0]; at(w, q, far.x, far.z); q.statuses.length = 0; const hp = q.hp; G.run(3); expect(q.hp).toBeLessThan(hp);
  });
});

describe('多人与断线', () => {
  it('争锋：分队、敌对、互不相助，离开后恢复同队', () => { const G = boot(3, 5), { w, s } = dive(G, 'tomb', 1, { pvp: true, squads: ['team', 'team', 'solo'] }), [a, b, c] = G.ps; expect(a.team).toBe(b.team); expect(c.team).not.toBe(a.team); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(8); expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeGreaterThan(20); G.run(1.1); expect(hud(G, 2).pvp).toBe(true); expect(hud(G, 2).squads.slice(0, 2).map(x => x.alive)).toEqual([1, 2]); G.cmd({ c: 'realm', op: 'abandon' }, 2); expect(c.team).toBe('P'); expect(s.squads.size).toBeGreaterThan(2); expect(w.players.size).toBe(2); });
  it('断线 60 秒内回到原处，物品仍在', () => {
    const G = boot(2, 5), { w, s } = dive(G), p = G.p; svc.give(p, 'relic_jade', 1); const c = w.terrain.pois.find(q => q.kind === 'container')!; at(w, p, c.x + 1.5, c.z); const pos = [p.x, p.z]; G.game.drop(G.conn); expect(s.absent.size).toBe(1); expect(G.game.save.players.p0.world).toBe('verdant'); G.run(30); calm(w); const n = new FakeConn('n'); G.game.handle(n, { c: 'join', name: '灵师0', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } });
    const q = G.game.players.get('p0')!; expect(q.realm).toBeTruthy(); expect(G.game.worldOf(q)).toBe(w); expect(Math.hypot(q.x - pos[0], q.z - pos[1])).toBeLessThan(1.5); expect(svc.count(q, 'relic_jade')).toBe(1); expect(s.absent.size).toBe(0);
  });
  it('服务器正常停机：在场的与刚掉线的都带着全部收获回到入境处，不算阵亡；突然中断仍只还保险格', () => {
    const G = boot(2, 5), b = svc.newInst('mossbun', 9, {}), c = svc.newInst('mossbun', 7, {}); G.p.save.beasts.push(b); G.p.save.presets[0] = { weapon: b.uid }; const { w } = dive(G), q = G.ps[1], both = !!q.realm; god(G); svc.give(G.p, 'relic_jade', 2); svc.give(G.p, 'wood', 7); G.p.realm!.beasts.push(c); if (both) svc.give(q, 'relic_crown', 1); const from = { ...runs(G.game).p0 };
    if (both) G.game.drop(G.conns[1]); G.game.bus.emit('halt', {}); G.game.saveNow(); const text = JSON.stringify(G.game.save), g = new Game(JSON.parse(text), { solo: false }); expect(w.players.has(G.p.id)).toBe(true);
    const back = (pid: string) => { const n = new FakeConn('n' + pid); g.handle(n, { c: 'join', name: pid, pid, look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); return [g.players.get(pid)!, n] as const; }, [p, n] = back('p0');
    expect(p.realm).toBeUndefined(); expect(g.worldOf(p).key).toBe(from.world); expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeLessThan(4); expect([svc.count(p, 'relic_jade'), svc.count(p, 'wood')]).toEqual([2, 7]); expect(p.save.beasts.map(x => x.uid).sort()).toEqual([b.uid, c.uid].sort()); expect(p.save.beasts.some(x => (x.wound ?? 0) > 0)).toBe(false); expect(p.save.stats.deaths ?? 0).toBe(0); g.tick(); expect(n.of('realmEnd').length).toBe(0); expect(n.of('toast').some(t => t.text.includes('送了回来'))).toBe(true); expect(runs(g).p0).toBeUndefined();
    if (both) expect(svc.count(back('p1')[0], 'relic_crown')).toBe(1);
    const h = new Game(JSON.parse(text), { solo: false }), r = (h.save.worldState['realm:runs'] as Record<string, { halt?: unknown; kept?: unknown[] }>).p0; delete r.halt; r.kept = [{ id: 'relic_jade', n: 1 }]; const m = new FakeConn('m'); h.handle(m, { c: 'join', name: 'x', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); h.tick(); expect(m.of('realmEnd').length).toBe(1); expect(svc.count(h.players.get('p0')!, 'wood')).toBe(0);
  });
  it('停机收拾到一半人又回来：收获归还一次，旧的失联记录不再追究', () => {
    const G = boot(1, 5); const { s } = dive(G); god(G); svc.give(G.p, 'relic_jade', 2); G.game.drop(G.conn); expect(s.absent.size).toBe(1); G.game.bus.emit('halt', {}); const n = new FakeConn('n'); G.game.handle(n, { c: 'join', name: 'x', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); const p = G.game.players.get('p0')!; expect(p.realm).toBeUndefined(); expect(svc.count(p, 'relic_jade')).toBe(2); expect(s.absent.size).toBe(0); G.run(62); expect(p.save.stats.deaths ?? 0).toBe(0); expect(svc.count(p, 'relic_jade')).toBe(2);
  });
  it('断线超时判负：物品遗落、灵伤、上线告知一次', () => {
    const G = boot(2, 5), b = svc.newInst('mossbun', 9, {}); G.p.save.beasts.push(b); G.p.save.presets[0] = { weapon: b.uid }; G.p.save.safe = 1; const { w, s } = dive(G); god(G); svc.give(G.p, 'relic_crown', 1); svc.give(G.p, 'relic_jade', 1); G.game.drop(G.conn); G.run(62); expect(s.absent.size).toBe(0); expect(chests(w).find(c => c.def === 'fallen_bag')!.items.map(i => i!.id)).toEqual(['relic_jade']); const sv = G.game.save.players.p0; expect(sv.bag.some(i => i?.id === 'relic_crown')).toBe(true); expect(sv.beasts.find(x => x.uid === b.uid)!.wound).toBeGreaterThan(0);
    const join = () => { const n = new FakeConn('n' + Math.random()); G.game.handle(n, { c: 'join', name: '灵师0', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); G.game.tick(); return n; }; const n = join(); expect(n.of('realmEnd').length).toBe(1); expect(n.of('realmEnd')[0].r.ok).toBe(false); expect(G.game.players.get('p0')!.realm).toBeUndefined(); G.game.drop(n); expect(join().of('realmEnd').length).toBe(0);
  });
  it('服务器重启：保险栏原样归还，其余遗落', () => {
    const G = boot(1, 5); G.p.save.safe = 1; dive(G); god(G); svc.give(G.p, 'relic_crown', 1); svc.give(G.p, 'relic_jade', 1); G.run(2.2); G.game.saveNow(); const g = new Game(structuredClone(G.game.save), { solo: true }), n = new FakeConn('n'); g.handle(n, { c: 'join', name: 'a', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); g.tick();
    const q = g.players.get('p0')!; expect(svc.count(q, 'relic_crown')).toBe(1); expect(svc.count(q, 'relic_jade')).toBe(0); expect(q.realm).toBeFalsy(); const w = g.worldOf(q); expect(w.key).toBe('verdant'); expect(w.isWater(q.x, q.z)).toBe(false);
  });
  it('服务器重启：残留凭据按失败结算，不卡在秘境', () => { const G = boot(1, 5); dive(G); G.game.saveNow(); const save = structuredClone(G.game.save), g = new Game(save, { solo: true }), n = new FakeConn('n'); g.handle(n, { c: 'join', name: 'a', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); g.tick(); expect(g.worldOf(g.players.get('p0')!).key).toBe('verdant'); expect(n.of('realmEnd').length).toBe(1); expect(runs(g).p0).toBeUndefined(); });
  it('全员离开后实例关闭', () => { const G = boot(2, 5), { w } = dive(G); G.cmd({ c: 'realm', op: 'abandon' }); G.run(1.5); expect(G.game.worlds.has(w.key)).toBe(true); G.cmd({ c: 'realm', op: 'abandon' }, 1); G.run(1.5); expect(G.game.worlds.has(w.key)).toBe(false); });
});

describe('词缀', () => {
  it('每条都真正生效', () => {
    const base = (() => { const G = boot(1, 5), { w, s } = dive(G, 'tomb', 3, { keep: true }); return { st: structuredClone(G.p.stats), loot: chests(w).filter(c => c.def !== 'fallen_bag').reduce((n, c) => n + c.items.length, 0), raiders: s.raiders.length, dur: s.dur, locks: chests(w).filter(c => c.lock).length }; })(), seen = new Set<string>();
    const run = (id: string, f: (G: B, w: World, s: NonNullable<ReturnType<typeof rs>>) => void) => { const G = boot(1, 5); god(G); const { w, s } = dive(G, 'tomb', 3, { muts: [id], keep: true }); expect([...s.muts]).toEqual([id]); G.game.tick(); svc.refreshStats(G.p); f(G, w, s); seen.add(id); }, mod = (G: B, k: string) => ((G.p.stats.mods as Record<string, number>)[k] ?? 0) - ((base.st.mods as Record<string, number>)[k] ?? 0), beast = (G: B, w: World) => { const u = svc.spawnBeast(w, 'mossbun', 10, G.p.x + 8, G.p.z, { mode: 'wild' }); G.run(2.2); return u; };
    run('fog', (_, w) => expect(w.weather).toBe('fog')); run('gravity', G => { expect(mod(G, 'move')).toBeCloseTo(-0.12); expect(mod(G, 'stamina')).toBeCloseTo(-0.25); }); run('manaflow', G => expect(mod(G, 'cdr')).toBeCloseTo(0.15)); run('bloodlust', (G, w) => { expect(mod(G, 'leech')).toBeCloseTo(0.08); expect(beast(G, w).buffs.some(b => b.id === 'mut:bloodlust')).toBe(true); });
    run('dream', (G, w, s) => { const u = beast(G, w); s.dreamAt = w.time + 1.5; u.ai.nextThink = 1e9; let hit = false; for (let i = 0; i < 80 && !hit; i++) { G.game.tick(); hit = [...w.units.values()].some(v => v.statuses.some(x => x.id === 'sleep')); } expect(hit).toBe(true); });
    run('bounty', (_, w) => expect(chests(w).reduce((n, c) => n + c.items.length, 0)).toBeGreaterThan(base.loot * 1.1)); run('doubleraid', (_, __, s) => expect(s.raiders.length).toBe(base.raiders * 2)); run('surge', (G, w, s) => { expect(mod(G, 'reaction')).toBeCloseTo(0.6); s.surgeAt = w.time; G.conn.clear(); G.run(0.2); expect(G.conn.of('fx').flatMap(m => m.e).some(e => e.f === 'tele')).toBe(true); });
    run('dark', (G, w) => expect(beast(G, w).buffs.some(b => b.id === 'mut:dark')).toBe(true)); run('collapse', (_, __, s) => { expect(s.dur).toBeCloseTo(base.dur * 0.75); expect(s.shrinkAt / s.dur).toBeCloseTo(0.35); }); run('runes', G => expect(mod(G, 'dmgDealt')).toBeCloseTo(0.12)); run('glass', (G, w) => { expect(mod(G, 'dmgTaken')).toBeCloseTo(0.3); expect(beast(G, w).buffs.some(b => b.id === 'mut:glass')).toBe(true); });
    run('wardens', (G, w, s) => { const g = s.guards.find(g => g.kind === 'vault') ?? s.guards[0], hp = (m: Set<string>) => { s.muts = m; g.ent = undefined; g.done = false; g.mut = undefined; at(w, G.p, g.x + 5, g.z); G.run(1.1); const u = w.unit(g.ent)!, h = u.stats.maxHp; w.remove(u); G.game.tick(); g.done = false; return h; }; expect(hp(new Set(['wardens']))).toBeGreaterThan(hp(new Set()) * 1.3); });
    run('swarm', G => expect(mod(G, 'capture')).toBeCloseTo(0.1)); run('drought', G => expect(mod(G, 'healing')).toBeCloseTo(-0.4)); run('swift', (_, w) => { expect(base.locks).toBeGreaterThan(0); expect(chests(w).some(c => c.lock)).toBe(false); }); run('omen', G => expect(G.conn.of('fx').flatMap(m => m.e).some(e => e.f === 'mark' && e.kind === 'chest')).toBe(true)); run('pact', G => expect(mod(G, 'capture')).toBeCloseTo(0.15));
    expect([...seen].sort()).toEqual(MUTATORS.map(m => m.id).sort());
  });
  it('秘境掉落有效且随阶位、偏向变好；含动态灵纹', () => { const G = boot(1, 5); for (const d of REALMS) { const { w } = dive(G, d.id, 1), val = (t: number, b: number) => { let v = 0; for (let i = 0; i < 1500; i++) { const s = svc.rollLoot(w, t, b, G.p); expect(getItem(s.id), s.id).toBeTruthy(); v += getItem(s.id)!.value * s.n; } return v; }; expect(val(5, 0.5)).toBeGreaterThan(val(1, 0.5) * 1.8); expect(val(3, 2)).toBeGreaterThan(val(3, 0)); let seal = 0; for (let i = 0; i < 3000; i++) { const s = svc.rollLoot(w, 5, 1, G.p); expect(s.id).not.toBe('netherpass'); if (s.id.startsWith('seal:')) { seal++; expect(getSpecies(s.id.slice(5))).toBeTruthy(); } } expect(seal).toBeGreaterThan(20); G.cmd({ c: 'realm', op: 'abandon' }); } });
  it('兽群受单位上限约束：绝不越限，满员后不再增援', () => {
    const G = boot(1, 5), { w, s } = dive(G, 'maw', 5, { muts: ['swarm', 'pact'], keep: true }); let made = 0; for (let i = 0; i < 80; i++) { const n0 = w.units.size, n = pack(w, s, G.p, 9, 12, 30); made += n; expect(w.units.size - n0).toBe(n); if (n) expect(w.units.size).toBeLessThanOrEqual(REALM.maxUnits); }
    expect(made).toBeGreaterThan(60); expect(w.units.size).toBe(REALM.maxUnits); expect(pack(w, s, G.p, 9, 12, 30)).toBe(0);
  });
});
