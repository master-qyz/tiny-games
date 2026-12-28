/** 岛缘：坠落即死、崖边刹车、闪避与击退不落崖、野兽掉落物都留在岛上 */
import { describe, expect, it, vi } from 'vitest';
import { WORLDS, getBuilding, mustWorld } from '../src/shared/data';
import { createTerrain, type Terrain } from '../src/shared/terrain';
import { ColliderSet, collidersForSolids } from '../src/shared/physics';
import { Body } from '../src/client/input/body';
import { PLUNGE } from '../src/sim/systems/progress/move';
import { svc } from '../src/sim/services';
import { priv } from '../src/sim/systems/progress/priv';
import { drive } from '../src/sim/systems/ai/move';
import { push } from '../src/sim/combat/motion';
import { addBld, envOf } from '../src/sim/systems/home/structure';
import { home } from '../src/sim/systems/home/common';
import { canPlace, snapBuilding } from '../src/shared/building';
import type { BeastEnt, DropEnt } from '../src/sim/ents';
import { boot } from './helpers';
import { Walker, rims, still } from './walker';

vi.setConfig({ testTimeout: 90000 });
const memo = new Map<string, Terrain>(), at = (id: string, s = 11) => { const k = id + s; let t = memo.get(k); if (!t) memo.set(k, t = createTerrain(mustWorld(id), s)); return t; };
const land = (t: Terrain, b: { x: number; z: number }) => t.height(b.x, b.z) > t.void!;
/** 推着身体走 sec 秒，返回到 stop 条件为止的秒数 */
const go = (b: Body, it: ReturnType<typeof still>, sec: number, stop: () => boolean = () => false) => { for (let i = 0; i < sec * 60; i++) { b.update(1 / 60, it); if (stop()) return i / 60; } return sec; };
const world = (id: string, n = 1) => { const g = boot(n, 7); if (id !== 'verdant') g.cmd({ c: 'cheat', cmd: 'world ' + id }); return g; };

describe('崖边刹车', () => {
  for (const d of WORLDS) it(`${d.name}：跑到岛缘停住，顶住半秒多才迈出去；松手、斜着跑、闪避、挨打都掉不下去`, () => {
    const t = at(d.id), cs = new ColliderSet(); cs.add(...collidersForSolids(t)); const R = [...rims(t, 14), ...rims(t, 6, 4, true)]; expect(R.length, d.id).toBeGreaterThan(5);
    for (const r of R) {
      const tag = `${d.id} ${r.x.toFixed(1)},${r.z.toFixed(1)}`, mk = () => { const b = new Body(t, cs); b.set(r.x, t.height(r.x, r.z), r.z); return b; }, it = still(); it.mx = r.ux; it.mz = r.uz; it.run = true;
      // 直冲：先停在边上，持续顶住才出去
      const b = mk(), hit = go(b, it, 4, () => b.curbed); expect(hit, tag + ' 该被拦住').toBeLessThan(3); const lean = go(b, it, 4, () => !land(t, b)); expect(lean, tag + ' 顶了多久').toBeGreaterThan(0.45); expect(lean, tag + ' 顶住该放行').toBeLessThan(1.8); const y = b.y; go(b, it, 1); expect(b.y, tag).toBeLessThan(y - 8);
      // 顶一下就松手
      const c = mk(); go(c, it, 4, () => c.curbed); go(c, it, 0.35); go(c, { ...it, mx: 0, mz: 0 }, 1); expect(land(t, c), tag + ' 松手').toBe(true); expect(c.grounded || c.swimming).toBe(true);
      // 沿着岸边斜着跑很久
      for (const s of [1, -1]) { const e = mk(), w = { ...it, mx: r.ux * 0.55 - r.uz * 0.83 * s, mz: r.uz * 0.55 + r.ux * 0.83 * s }; let far = 0; go(e, w, 0.9, () => { far = Math.max(far, Math.hypot(e.x - r.x, e.z - r.z)); return !land(t, e); }); expect(land(t, e), tag + ' 斜跑').toBe(true); expect(far, tag + ' 斜跑还得往前走').toBeGreaterThan(1.5); }
      // 站着不动朝外闪避、挨一记十二米的击退、被挑飞
      for (const [k, x, y, tm] of [['dash', 5, 0, 0.28], ['knock', 12, 0, 0.25], ['launch', 9, 9, 0.82]] as const) { const e = mk(); e.impulse(k, r.ux * x, y, r.uz * x, tm); go(e, still(), 2.5); expect(land(t, e), `${tag} ${k}`).toBe(true); expect(e.grounded || e.swimming, `${tag} ${k}`).toBe(true); }
      // 主动起跳不拦
      const j = mk(); go(j, it, 4, () => j.curbed); j.pressJump(); go(j, { ...it, jumpHeld: true }, 1.4); expect(land(t, j), tag + ' 起跳').toBe(false);
    }
  });
  it('顶够了、刚要放行时改了主意：松手或转身沿岸走，都留在岛上', () => {
    let n = 0; for (const id of ['verdant', 'frost', 'gear']) { const t = at(id), cs = new ColliderSet(); cs.add(...collidersForSolids(t)); for (const r of rims(t, 14)) for (const s of [0, 1, -1]) {
      const b = new Body(t, cs), it = still(); b.set(r.x, t.height(r.x, r.z), r.z); it.mx = r.ux; it.mz = r.uz; it.run = true; go(b, it, 4, () => (b as unknown as { pass: number }).pass > 0); expect(land(t, b)).toBe(true); n++;   // 放行了，脚还在岸上
      go(b, s ? { ...it, mx: r.ux * 0.4 - r.uz * 0.9 * s, mz: r.uz * 0.4 + r.ux * 0.9 * s } : { ...it, mx: 0, mz: 0 }, 0.42); expect(land(t, b), `${id} ${r.x},${r.z} ${s}`).toBe(true);
    } } expect(n).toBeGreaterThan(60);
  });
  it('恐惧里身不由己，再怎么往外冲也不会掉下去', () => { const t = at('verdant'), cs = new ColliderSet(); for (const r of rims(t, 6)) { const b = new Body(t, cs), it = still(); b.set(r.x, t.height(r.x, r.z), r.z); it.mx = r.ux; it.mz = r.uz; it.led = true; go(b, it, 5); expect(land(t, b)).toBe(true); } });
  it('位移技越过缺口落到对岸；对岸接不住就收在岛缘', () => {
    const t = at('sky'), cs = new ColliderSet(); cs.add(...collidersForSolids(t)); let over = 0, held = 0;
    for (const r of rims(t, 60, 2)) for (const d of [6, 9, 12]) { const b = new Body(t, cs); b.set(r.x, t.height(r.x, r.z), r.z); const x = r.x + r.ux * d, z = r.z + r.uz * d, far = t.height(x, z); b.impulse('dash', r.ux * d, 0, r.uz * d, 0.4, 0, true); go(b, still(), 2); if (far > t.void! && Math.abs(far - b.y) < 1 && Math.hypot(b.x - r.x, b.z - r.z) > 5) over++; else held++; expect(land(t, b), `${r.x},${r.z} ${d}`).toBe(true); }
    expect(held).toBeGreaterThan(20);
  });
});

describe('坠入云海', () => {
  it('掉下去一秒多就死：不扣血送回、不等队友；死亡面板写明，点一下在归处醒来，灵玉照旧掉一成', () => {
    const g = boot(2, 7), a = new Walker(g), w = a.w, r = rims(w.terrain, 1)[0]; a.put(r.x, r.z); a.p.save.jade = 1000; const m = new Walker(g, 1); m.put(r.x - r.ux * 3, r.z - r.uz * 3);
    a.it.mx = r.ux; a.it.mz = r.uz; let off = 0, dead = 0, t = 0; a.run(6, () => { t += 0.05; if (!off && w.isVoid(a.b.x, a.b.z)) off = t; if (a.p.downed !== undefined) { dead = t; return true; } });
    expect(off).toBeGreaterThan(0); expect(dead - off, '下坠多久才判死').toBeGreaterThan(1); expect(dead - off).toBeLessThanOrEqual(1.7); expect(PLUNGE).toBeGreaterThanOrEqual(1);
    const v = g.game.vitals(a.p); expect(v.fell).toBe(true); expect(v.downed).toBeLessThanOrEqual(3); expect(a.p.hp).toBe(0); expect(a.p.save.stats.deaths).toBe(1); expect(g.conns[1].of('chat').some(c => c.text.includes('坠入云海'))).toBe(true);
    // 队友救不了：交互、还魂丹、复活技都无效
    svc.raise(a.p, 1); expect(a.p.hp).toBe(0); expect(g.game.vitals(a.p).fell).toBe(true); a.run(1.1); expect(a.p.downed).toBeDefined(); g.cmd({ c: 'respawn' }); expect(a.p.downed).toBeUndefined(); expect(g.game.vitals(a.p).fell).toBeUndefined();
    const sp = w.terrain.pois.find(p => p.kind === 'spawn')!; expect(Math.hypot(a.p.x - sp.x, a.p.z - sp.z)).toBeLessThan(3); expect(a.p.save.jade).toBe(900); expect(a.p.hp / a.p.stats.maxHp).toBeCloseTo(0.7, 1); g.run(2); expect(a.p.hp).toBeGreaterThan(0);
  });
  it('放着不点，三秒后自己醒来；床在就醒在床边', () => {
    const g = boot(1, 7), a = new Walker(g), w = a.w, r = rims(w.terrain, 2)[1]; const sp = w.terrain.pois.find(p => p.kind === 'spawn')!; a.put(sp.x + 6, sp.z + 6); const bed = addBld(w, getBuilding('bed_straw')!, { x: sp.x + 7, y: w.ground(sp.x + 7, sp.z + 6), z: sp.z + 6, rot: 0 }, { owner: 'p0' }); g.cmd({ c: 'interact', id: bed.id }); expect(a.p.save.bed).toBeTruthy();
    a.put(r.x, r.z); a.it.mx = r.ux; a.it.mz = r.uz; a.run(6, () => a.p.downed !== undefined); expect(a.p.fell).toBe(true); a.it.mx = a.it.mz = 0; let t = 0; a.run(5, () => { t += 0.05; return a.p.downed === undefined; }); expect(t).toBeLessThan(3.3); expect(Math.hypot(a.p.x - bed.x, a.p.z - bed.z)).toBeLessThan(3);
  });
  it('涅槃救不回；无敌调试时送回落脚处；掉线按放弃处理，不带着坠落的位置存档', () => {
    const g = boot(1, 7), a = new Walker(g), w = a.w, r = rims(w.terrain, 1)[0], jump = () => { a.put(r.x, r.z); a.run(0.6); a.it.mx = r.ux; a.it.mz = r.uz; a.run(6, () => a.p.downed !== undefined); a.it.mx = a.it.mz = 0; };
    a.put(r.x, r.z); svc.applyStatus(w, a.p, { id: 'rebirth', dur: 60, power: 0.5 }, a.p); jump(); expect(a.p.fell).toBe(true); a.run(3.5); expect(a.p.fell).toBeUndefined();
    priv(a.p).god = true; a.put(r.x, r.z); a.run(1); const x = a.p.x, z = a.p.z; a.it.mx = r.ux; a.it.mz = r.uz; a.run(2.9); a.it.mx = a.it.mz = 0; a.run(1); expect(a.p.downed).toBeUndefined(); expect(a.p.hp).toBe(a.p.stats.maxHp); expect(Math.hypot(a.p.x - x, a.p.z - z)).toBeLessThan(6); priv(a.p).god = false;
    jump(); expect(a.p.fell).toBe(true); const s = a.p.save; g.game.drop(g.conn); expect(w.isVoid(s.x, s.z)).toBe(false);
  });
  it('有水的界也一样：掉过水面不算游泳', () => { const g = world('tide'), a = new Walker(g), w = a.w, r = rims(w.terrain, 1)[0]; a.put(r.x, r.z); a.it.mx = r.ux; a.it.mz = r.uz; let t = 0, off = 0; a.run(8, () => { t += 0.05; if (!off && w.isVoid(a.b.x, a.b.z)) off = t; return a.p.downed !== undefined; }); expect(a.p.fell).toBe(true); expect(t - off).toBeLessThan(1.8); });
  it('滑翔：在岛外飘两秒多也不判死，飘得回来；轻身散了才坠', () => {
    const g = boot(1, 7), a = new Walker(g), w = a.w, r = rims(w.terrain, 1)[0], up = () => { a.put(r.x, r.z); a.p.statuses = []; svc.applyStatus(w, a.p, { id: 'feather', dur: 30 }, a.p); a.b.impulse('launch', r.ux * 6, 20, r.uz * 6, 1.8, 6); a.p.impulseUntil = w.time + 7; a.it.jumpHeld = true; a.it.mx = r.ux; a.it.mz = r.uz; };
    let out = 0; const count = () => { if (w.isVoid(a.p.x, a.p.z)) out += 0.05; }; up(); a.run(1.4, count); expect(w.isVoid(a.p.x, a.p.z)).toBe(true); a.it.mx = -r.ux; a.it.mz = -r.uz; a.run(6, () => { count(); return a.b.grounded; }); expect(out).toBeGreaterThan(2); expect(a.p.downed).toBeUndefined(); expect(w.isVoid(a.p.x, a.p.z)).toBe(false);
    up(); a.run(2.5); expect(a.p.downed).toBeUndefined(); a.it.jumpHeld = false; a.p.statuses = []; let t = 0; a.run(5, () => { t += 0.05; return a.p.downed !== undefined; }); expect(a.p.fell).toBe(true); expect(t).toBeGreaterThan(1);
  });
  for (const id of ['tomb', 'mirage', 'maw']) it(`秘境（${id}）没有虚空：判不了坠海，朝哪边都照样走得动`, () => {
    const g = boot(1, 7); g.cmd({ c: 'cheat', cmd: `realm ${id} 1` }); const w = g.w(); expect(w.tier).toBe(1); expect(w.terrain.void).toBeNull(); for (const u of [...w.units.values()]) if (u.kind !== 'player') w.remove(u);
    const a = new Walker(g), x = a.p.x, z = a.p.z; let n = 0; for (let k = 0; k < 8; k++) {
      a.b.set(x, a.p.y, z); a.run(0.3); const x0 = a.b.x, z0 = a.b.z, ux = Math.sin(k * Math.PI / 4), uz = Math.cos(k * Math.PI / 4); a.it.mx = ux; a.it.mz = uz; a.run(1); a.it.mx = a.it.mz = 0;
      const d = (a.b.x - x0) * ux + (a.b.z - z0) * uz, off = Math.abs((a.b.x - x0) * uz - (a.b.z - z0) * ux); if (d > 3 && off < 1) n++; expect(Math.hypot(a.b.x - a.p.x, a.b.z - a.p.z), '服务器跟得上').toBeLessThan(1);
    }
    expect(n, '八个方向里走得动的').toBeGreaterThanOrEqual(5); expect(a.p.downed).toBeUndefined(); expect(a.p.fell ?? false).toBe(false);
  });
});

describe('击退不落崖', () => {
  it('玩家：服务器下发的击退、击飞、闪避在岛缘截停，连着推也推不下去', () => {
    const g = boot(1, 7), a = new Walker(g), w = a.w; for (const r of rims(w.terrain, 6, 2)) { a.put(r.x, r.z); a.p.stamina = 100; a.p.statuses = []; for (let i = 0; i < 6; i++) { push(w, a.p, r.ux * 6, r.uz * 6, i % 2 ? 1.5 : 0); a.run(1.2); a.p.hp = a.p.stats.maxHp; } g.cmd({ c: 'dodge', rot: Math.atan2(r.ux, r.uz) }); a.run(1); expect(a.p.downed).toBeUndefined(); expect(w.isVoid(a.p.x, a.p.z)).toBe(false); expect(a.b.grounded).toBe(true); }
  });
  it('野兽、夺宝者、随行：再大的击退、牵引、击飞都停在岸上', () => {
    const g = boot(1, 7), w = g.w(); for (const r of rims(w.terrain, 8, 2)) for (const lift of [0, 3]) {
      const u = svc.spawnBeast(w, 'leafox', 5, r.x, r.z, { shiny: false }), y = u.y; for (let i = 0; i < 4; i++) { push(w, u, r.ux * 9, r.uz * 9, lift); for (let k = 0; k < 30; k++) { drive(w, u, 0.05, r.ux, r.uz, 6); expect(w.isVoid(u.x, u.z), `${r.x},${r.z}`).toBe(false); } } expect(u.hp).toBe(u.stats.maxHp); expect(u.y).toBeGreaterThan(y - 6); w.remove(u);
    }
  });
  it('牧场、界主召援绕圈撒点撒到岛外：退回岸上再现身，不悬在云海上方', () => {
    for (const id of ['verdant', 'tide', 'gear']) { const g = world(id), w = g.w(), r = rims(w.terrain, 3)[0]; for (const mode of ['ranch', 'summon'] as const) for (const q of [6, 9, 14]) { const u = svc.spawnBeast(w, 'mossbun', 5, r.x + r.ux * q, r.z + r.uz * q, { mode, home: { x: r.x, z: r.z, r: 12 } }); expect(w.isVoid(r.x + r.ux * q, r.z + r.uz * q)).toBe(true); expect(w.isVoid(u.x, u.z), `${id} ${mode} ${q}`).toBe(false); expect(Math.abs(u.y - w.ground(u.x, u.z))).toBeLessThan(1); expect(Math.hypot(u.x - r.x, u.z - r.z)).toBeLessThan(5); } }
  });
  it('主人坠海，随行灵兽留在岛上不陪葬，醒来后跟过来', () => {
    const g = boot(1, 7), a = new Walker(g), w = a.w, r = rims(w.terrain, 1)[0], i = svc.newInst('leafox', 5, {}); svc.giveBeast(a.p, i, 'reward'); g.cmd({ c: 'cheat', cmd: 'lv 20' }); g.cmd({ c: 'loadout', slot: 'f1', uid: i.uid }); a.put(r.x, r.z); a.run(2);
    const pet = () => [...w.units.values()].find((u): u is BeastEnt => u.kind === 'beast' && u.mode === 'follow'); expect(pet()).toBeTruthy(); a.it.mx = r.ux; a.it.mz = r.uz; a.run(6, () => { const u = pet(); if (u) expect(w.isVoid(u.x, u.z)).toBe(false); return a.p.downed !== undefined; }); expect(a.p.fell).toBe(true); a.it.mx = a.it.mz = 0; a.run(6, () => { const u = pet(); if (u) expect(w.isVoid(u.x, u.z) || u.hp <= 0).toBe(false); }); const u = pet()!; expect(u.hp).toBeGreaterThan(0); expect(Math.hypot(u.x - a.p.x, u.z - a.p.z)).toBeLessThan(12);
  });
  it('掉落物：落在岛外的、半路没人接的，都回到够得着的地方', () => {
    const g = boot(1, 7), a = new Walker(g), w = a.w, r = rims(w.terrain, 1)[0]; a.put(r.x, r.z); a.run(1); const d = svc.spawnDrop(w, r.x + r.ux * 10, 0, r.z + r.uz * 10, { id: 'wood', n: 3 }) as DropEnt; expect(w.isVoid(d.x, d.z)).toBe(false); expect(Math.hypot(d.x - a.p.x, d.z - a.p.z)).toBeLessThan(3); w.remove(d);
    const e = svc.spawnDrop(w, r.x - r.ux * 9, a.p.y, r.z - r.uz * 9, { id: 'stone', n: 3 }) as DropEnt; e.x = r.x + r.ux * 8; e.z = r.z + r.uz * 8; e.magnet = 99999; a.run(0.2); expect(w.isVoid(e.x, e.z)).toBe(false);
  });
});

describe('建造不出岛', () => {
  it('地基、屋顶顺着岸边往外接，接到岛缘为止；再往外说明是虚空', () => {
    const g = world('verdant'), a = new Walker(g), w = a.w, t = w.terrain, env = envOf(w), F = getBuilding('foundation_wood')!, W = getBuilding('wall_wood')!, R = getBuilding('roof_wood')!; for (const u of [...w.ents.values()]) if (u.kind !== 'player') w.remove(u);
    let laid = 0, refused = 0, over = 0;
    for (const r of rims(t, 5, 5)) {
      const side = Math.abs(r.ux) > Math.abs(r.uz), dx = side ? Math.sign(r.ux) * 2 : 0, dz = side ? 0 : Math.sign(r.uz) * 2, base = snapBuilding(F, r.x, t.height(r.x, r.z), r.z, 0, env); if (!canPlace(F, base, env).ok) continue;
      const own = { owner: a.p.name }, wall = (x: number, y: number, z: number) => { const p = snapBuilding(W, x - dx / 2, y + 0.3, z - dz / 2, side ? 1 : 0, env); if (canPlace(W, p, env).ok) addBld(w, W, p, own); return p; };
      addBld(w, F, base, own); const top = snapBuilding(R, base.x, wall(base.x, base.y, base.z).y + W.size[1], base.z, 0, env); expect(canPlace(R, top, env)).toEqual({ ok: true }); addBld(w, R, top, own);
      for (const [d, p0] of [[F, base], [R, top]] as const) for (let k = 1, y = p0.y; k < 8; k++) {
        const p = snapBuilding(d, p0.x + dx * k, y, p0.z + dz * k, 0, env), v = canPlace(d, p, env); if (Math.max(Math.abs(p.x), Math.abs(p.z)) > t.half - 6) break;
        if (land(t, p)) { if (v.ok) { addBld(w, d, p, own); y = p.y; laid++; if (t.height(p.x + dx / 2, p.z + dz / 2) <= t.void!) over++; } }
        else { refused++; expect(v, `${d.name} 盖到了岛外`).toEqual({ ok: false, why: '岛外是虚空，不能悬空往外盖' }); }
      }
    }
    expect(laid).toBeGreaterThan(5); expect(over, '压着岛缘的那块许盖').toBeGreaterThan(0); expect(refused).toBeGreaterThan(20); for (const e of home(w).all) if (!e.data.world && e.def.snap === 'grid') expect(land(t, e)).toBe(true);
  });
});
