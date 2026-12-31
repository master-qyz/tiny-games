import { describe, expect, it, vi } from 'vitest';
import { SimHost, type HostOut } from '../src/client/net/host';
import { attachTrial } from '../src/client/net/attach-trial';
import { ATTACH as A, ATTACH_BEASTS, SPREADS, VERBS, type Rider } from '../src/shared/data/attach';
import { ACTIVE_SLOTS, type ActiveSlot, type ItemStack } from '../src/shared/types';
import type { Cmd, FxEvent, SMsg } from '../src/shared/protocol';
import { compileLoadout } from '../src/shared/morph/compile';
import { Game, newSave } from '../src/sim/game';
import { deal, fireProcs, makeCtx } from '../src/sim/combat/damage';
import { markLife, reactionOf, trigger } from '../src/sim/combat/react';
import { lifeHit } from '../src/sim/combat/life';
import { applyStatus } from '../src/sim/combat/status';
import { cs, uc } from '../src/sim/combat/state';
import { platform } from '../src/sim/combat/summon';
import { svc } from '../src/sim/services';
import { viewOf } from '../src/sim/views';
import { beforeSkill, lightPart, trialInst } from '../src/sim/systems/attach';
import { getHost, hosts, knock, setHosts, type Host } from '../src/sim/systems/attach-home';
import { chestCount, home } from '../src/sim/systems/home/common';
import { getItem } from '../src/shared/data';
import { nearChests } from '../src/sim/systems/progress/bag';
import { REACTIONS } from '../src/shared/data/reactions';
import { collidersFor } from '../src/shared/physics';
import type { BldEnt, Ent, NodeEnt } from '../src/sim/ents';
import { addPlot, sow, harvest } from '../src/sim/systems/home/plots';

const join = { c: 'join', pid: 'solo', name: '试招', look: { hue: 0, hair: 0, robe: 0, skin: 0 } } as const;
const rider = (sp: string): Rider => ({ uid: sp, sp, loose: true });
function enter(seed = 42) {
  const g = attachTrial(seed), msgs: SMsg[] = [], fx: FxEvent[] = [];
  const conn = { id: 'solo', remote: false, close() {}, send(ms: unknown[]) {
    for (const m of ms as SMsg[]) { msgs.push(m); if (m.m === 'fx') fx.push(...m.e); }
  } };
  const p = g.join(conn, join)!, w = g.worldOf(p), a = p.attach!;
  const send = (c: Cmd) => g.handle(conn, c), tick = (n = 1) => { for (let i = 0; i < n; i++) g.tick(); };
  const go = (e: { x: number; y: number; z: number }, dx = 0) => { p.x = e.x + dx; p.y = e.y; p.z = e.z; w.reindex(p); };
  const bld = (id: string) => [...home(w).all].find(e => e.def.id === id)!;
  return { g, w, p, a, send, tick, go, bld, fx, msgs };
}
// 作业单测用旧场的间距与二十格麦田，避免近处多一件家什改变点选次序。
function trial() {
  const { g, w, p, a, send, tick, go, bld, fx, msgs } = enter();
  send({ c: 'tourSkip' }); tick(30); a.point = undefined;
  send({ c: 'palm', uid: a.hand.find(r => r.sp === 'dewmoth')!.uid });
  const { x, z } = w.state.yard;
  const move = (e: Ent, i: number, j: number) => { e.x = x + i; e.z = z + j; e.y = w.ground(e.x, e.z); w.reindex(e); };
  const sites: Record<string, number[][]> = {
    well: [[-6.6, 0]], scarecrow: [[-1.05, 7.6], [3.05, 7.6]], lamp_stone: [[12.1, 7.6], [12.1, -1.6]],
    lamp_paper: [[-9.2, 7.7], [-9.2, -7.7]], chest_wood: [[-.5, 1]], brazier: [[-6, 11]],
    ore_copper: [[-1, -6.9]], ore_darkiron: [[-1, -5.3]], rock_blue: [[.2, -6.2]], tree_green: [[-1.4, 3.5], [4, 2.9]],
  };
  for (const e of w.ents.values()) if (e.kind === 'node' || e.kind === 'bld') {
    const [i, j] = sites[e.def.id].shift()!; move(e, i, j);
  }
  for (let i = 6; i < 20; i++) {
    const q = addPlot(w, x + i, p.y, z - 20, p.pid); q.data = { _seed: 'wheat' }; sow(w, q, 'wheat');
  }
  for (const [c, dx, dz, width] of [['wheat', 0, -4, 4], ['rice', 1.7, -7.2, 3], ['pumpkin', .3, 1.3, 3]] as const) {
    [...home(w).plots].filter(q => q.crop === c).forEach((q, i) => { move(q, dx + i % width, dz + Math.floor(i / width)); q.growth = i % 2 ? .52 : 1; q.water = .45; });
  }
  const gong = bld('brazier'); go(gong); send({ c: 'interact', id: gong.id });
  const u = [...w.units.values()].find(q => q.kind === 'raider')!, guard = u.guard!;
  move(u, -4, 13.5); move(p, -4, -3.5); svc.recompile(p); p.hp = p.stats.maxHp; fx.length = msgs.length = 0;
  const plots = [...home(w).plots].sort((r, s) => +(s.crop === 'wheat') - +(r.crop === 'wheat')), melons = plots.filter(q => q.crop === 'pumpkin');
  const aim = { x: u.x, y: u.y + .8, z: u.z, rot: 0, pitch: 0, target: u.id };
  const loose = (sp: string) => { const r = rider(sp); a.hand.unshift(r); send({ c: 'palm', uid: r.uid }); return r; };
  const use = (e: Host, ...sps: string[]) => { go(e); for (const sp of sps) { loose(sp); send({ c: 'attach', to: e.id }); } };
  const beat = (n: number, ctx = makeCtx(p, 'ice')) => deal(w, u, u.stats.maxHp * A.crack * n, { src: p, ctx });
  return { g, w, p, a, u, guard, send, tick, go, bld, plots, melons, aim, fx, msgs, loose, use, beat };
}

describe('小院五幕', () => {
  it.each([0, 420])('等 %i 拍再放灯，六格都变色，单箭变三箭，夺宝保护到结算', wait => {
    const { a, w, p, go, tick, bld, send, fx, msgs } = enter();
    const well = bld('well'), field = [...home(w).plots];
    expect(home(w).all.size).toBe(1); expect(field).toHaveLength(6);
    expect(Math.hypot(p.x - well.x, p.z - well.z)).toBeLessThan(2);
    expect(field.every(q => q.data?.wheat === 'dry' && !q.water)).toBe(true);
    send({ c: 'attach' }); tick(9); expect(a.palm).toBeUndefined();
    expect(fx.some(e => e.f === 'knock' && e.sp === 'dewmoth')).toBe(true);
    tick(10); expect(field.every(q => q.water && q.data?.wheat === 'green')).toBe(true);
    expect(bld('lamp_paper')).toBeUndefined(); tick(62);
    const lamp = bld('lamp_paper'); expect(a.tour).toBe('lampPut');
    tick(wait); go(lamp, -1); send({ c: 'attach' }); tick(22);
    expect(a.tour).toBe('lampLook');
    expect(fx.flatMap(e => e.f === 'knock' ? [e.sp] : [])).toEqual(['dewmoth', 'voltel', 'dewmoth']);
    expect(field.every(q => q.data?.wheat === 'purple' && q.growth === 1)).toBe(true);
    expect(bld('dummy')).toBeUndefined(); tick(69);
    expect(a.tour).toBe('shotPlain'); expect(a.palm).toBeUndefined();
    const dummy = bld('dummy');
    expect(Math.hypot(p.x - dummy.x, p.z - dummy.z)).toBeCloseTo(6.5);
    expect(field.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 4)).toBe(true);
    send({ c: 'cast', key: 'weapon', aim: p.aim }); tick();
    expect(a.tour).toBe('shotPut'); expect(a.hand.find(b => b.uid === a.palm)?.sp).toBe('leafox');
    send({ c: 'attach' }); tick(8); expect(a.tour).toBe('shotLook');
    expect(fx.flatMap(e => e.f === 'cast' && e.arrows ? [e.arrows] : [])).toEqual([1, 3]);
    expect(field.every(q => !harvest(w, q) && q.data?.wheat === 'purple')).toBe(true);
    tick(60); expect(a.tour).toBe('robHit');
    const u = w.get(a.point!);
    if (u?.kind !== 'raider') throw Error('缺夺宝者');
    expect(u.name).toBe('夺宝者'); expect(u.guard!.parts).toHaveLength(3);
    p.hp = 1; deal(w, p, 500, { src: u }); expect(p.hp).toBe(1); expect(p.downed).toBeUndefined();
    const hit = () => deal(w, u, 600, { src: p, ctx: makeCtx(p, 'ice') });
    hit(); hit(); tick(); expect(a.tour).toBe('robUse');
    expect(a.hand.find(b => b.uid === a.palm)?.sp).toBe('cindercub');
    send({ c: 'attach' }); tick(8); expect(a.tour).toBe('robRest');
    const yard = w.state.yard!;
    platform(w, p, { op: 'platform', kind: 'ice', radius: 2, dur: 10 }, 'ice', yard.x + 1, p.y + 1, yard.z + 5, 10, makeCtx(p, 'ice'));
    const ice = cs(w).platforms[0]; expect(w.get(ice)?.kind).toBe('platform');
    for (let i = 0; i < 7 && u.hp > 0; i++) hit();
    tick(2); expect(a.tour).toBe('ownPut'); expect(a.hand).toHaveLength(6);
    expect(a.aim).toBeUndefined(); expect(fx.filter(e => e.f === 'snatch')).toHaveLength(3);
    expect(a.hand.find(b => b.uid === a.palm)?.sp).toBe('pebblehog');
    expect(bld('brazier')).toBeUndefined();
    const straw = bld('scarecrow'), stone = bld('lamp_stone');
    const node = [...w.ents.values()].filter(e => e.kind === 'node');
    expect(node).toHaveLength(1);
    send({ c: 'attach' }); send({ c: 'attach' }); tick(16); expect(a.tour).toBe('ownPick');
    expect(hosts(straw)).toHaveLength(1);
    expect(node[0]).toMatchObject({ hp: 4, wet: 'rock' }); expect(hosts(straw)[0].sp).toBe('pebblehog');
    tick(wait); send({ c: 'palm', uid: a.hand.find(r => r.sp === 'cindercub')!.uid }); tick();
    expect(a.tour).toBe('ownFire'); expect(a.on.weapon?.map(r => r.sp)).toEqual(['leafox']);
    send({ c: 'attach' }); tick(15); expect(a.tour).toBe('ownLook'); expect(node[0].hp).toBe(0);
    tick(80); expect(a.tour).toBe('moveUp'); expect(a.point).toBe(stone.id);
    send({ c: 'carry', id: stone.id }); tick(2); expect(a.tour).toBe('moveDown');
    send({ c: 'place', x: 0, z: 0 }); tick(); expect(a.carrying).toBe(stone.id);
    go(a.site!); tick(2); expect(a.inRing).toBe(true);
    send({ c: 'place' }); tick(8); expect(a.tour).toBe('moveLook'); expect(a.carrying).toBeUndefined();
    expect(stone.x).toBeCloseTo(yard.x - 7.95); expect(hosts(stone)[0].sp).toBe('cindercub');
    tick(80); expect(a.tour).toBe('free');
    // 头一样照着卡做：烬尾狸从灯里回到手上，箭头指着稻边的草人，两只都放进去才收走
    expect(a.hand.find(r => r.uid === a.palm)?.sp).toBe('cindercub'); expect(hosts(stone)).toHaveLength(0); expect(w.get<BldEnt>(a.point!)!.def.id).toBe('scarecrow'); expect(a.point).not.toBe(straw.id);
    const got = msgs.flatMap(m => m.m === 'array' && m.a.item ? [m.a] : []);
    expect(got.map(a => a.item)).toEqual(expect.arrayContaining(['thunderwheat', 'copperbar', 'coal']));
    expect(got.find(a => a.item === 'copperbar')?.steps.map(s => s.sp)).toEqual(['pebblehog', 'cindercub']);
    expect(bld('brazier').data.gong).toBe(true); expect(w.get(ice)).toBeUndefined(); expect(cs(w).platforms).toHaveLength(0);
    tick(650);
    expect(a.earned).toEqual(['thunderwheat', 'copperbar', 'coal']);
    const crow = [...home(w).all].find(e => e.def.id === 'scarecrow' && e !== straw)!;
    const melon = [...home(w).plots].find(q => q.crop === 'pumpkin')!;
    for (const target of [crow, melon]) {
      go(target, -.8);
      for (const sp of ['cindercub', 'dewmoth']) {
        send({ c: 'palm', uid: a.hand.find(r => r.sp === sp)!.uid }); tick();
        expect(a.hand.find(r => r.uid === a.palm)?.sp).toBe(sp);
        send({ c: 'attach', to: target.id }); tick(19);
      }
      expect(a.earned?.at(-1)).toBe(target === crow ? 'firerice' : 'lanternpumpkin');
      expect(a.point).toBeUndefined();
    }
    expect(a.earned).toHaveLength(5);
    send({ c: 'attach' }); tick(10); expect(a.primed).toBe(false);
    expect(a.on.weapon?.map(r => r.sp)).toEqual(['leafox']);
  });
  it.each([7, 42, 153])('只照台词按住普攻，首场一分钟内结束，六只不被后来的挤掉 · %i', seed => {
    const { a, w, p, go, tick, bld, send } = enter(seed);
    send({ c: 'attach' }); tick(81);
    go(bld('lamp_paper'), -1.8); send({ c: 'attach' }); tick(91);
    send({ c: 'cast', key: 'weapon', aim: p.aim }); tick(); send({ c: 'attach' }); tick(67);
    expect(a.tour).toBe('robHit');
    for (let i = 0; i < 1200 && a.tour !== 'ownPut'; i++) {
      if (a.tour === 'robUse') { if (!a.primed) send({ c: 'attach' }); }
      else if (!(i % 2)) send({ c: 'attack', aim: p.aim });
      tick();
    }
    expect(a.tour).toBe('ownPut'); expect(p.downed).toBeUndefined();
    const ids = a.hand.map(b => b.uid);
    expect(new Set(ids).size).toBe(6); expect(a.hand.some(b => b.loose)).toBe(false);
    send({ c: 'tourSkip' }); tick(30); expect(a.tour).toBe('free');
    go(bld('brazier')); send({ c: 'interact', id: bld('brazier').id });
    for (const id of ids) expect(p.save.beasts.filter(b => b.uid === id)).toHaveLength(1);
  });
  it('六只各住一处，换回后旧住处空出来', () => {
    const { a, w, go, send, tick } = enter();
    send({ c: 'tourSkip' }); tick(30);
    const homes = [...home(w).all].filter(e => getHost(w, e.id)).slice(0, 6);
    for (const e of homes) {
      const uid = a.palm; go(e, 1); send({ c: 'attach', to: e.id });
      expect(hosts(e)[0].uid).toBe(uid); expect(a.palm).not.toBe(uid);
    }
    expect(a.palm).toBeUndefined(); expect(Object.keys(a.home)).toHaveLength(6);
    const uid = hosts(homes[0])[0].uid;
    send({ c: 'palm', uid }); expect(hosts(homes[0])).toHaveLength(0);
    expect(a.palm).toBe(uid); expect(a.home[uid]).toBeUndefined();
  });
});

describe('附身与出招', () => {
  it('单机宿主按 mode 开场，收到附身快照，退出不发存档', () => {
    vi.useFakeTimers();
    const out: HostOut[] = [], host = new SimHost(m => out.push(structuredClone(m)));
    try {
      host.recv({ t: 'start', mode: 'attach', save: null });
      host.recv({ t: 'cmd', c: join }); host.recv({ t: 'style' }); vi.advanceTimersByTime(300);
    } finally { host.recv({ t: 'stop' }); vi.useRealTimers(); }
    expect(out.filter(m => m.t === 'err' || m.t === 'save')).toEqual([]);
    const snap = out.flatMap(m => m.t === 'msgs' ? m.ms : []).find(m => m.m === 'snap');
    expect(snap?.v.attach?.hand.map(r => r.sp)).toEqual(['dewmoth']);
    expect(snap?.v.attach?.tour).toBe('wellPut');
  });
  it('六只都能上招，远处不能安家，兵器冷却时自动出下一招', () => {
    const { p, a, w, send, bld, go, tick, fx } = trial(), well = bld('well');
    expect(a.hand.map(x => x.sp)).toEqual(['dewmoth', 'voltel', 'cindercub', 'pebblehog', 'leafox', 'magnetoad']);
    expect(p.lv).toBe(20); expect(p.compiled.ult).toBeUndefined();
    send({ c: 'attach', to: well.id }); expect(hosts(well)).toHaveLength(0);
    send({ c: 'attach' }); tick(10); expect(a.on.weapon?.[0].sp).toBe('dewmoth');
    expect(a.palm).toBe(a.hand[1].uid); expect(a.primed).toBe(false);
    go(well); p.lastHurt = w.time; send({ c: 'attach' }); tick(10);
    expect(hosts(well)).toHaveLength(0); expect(a.on.wing?.[0].sp).toBe('voltel');
    expect(fx.filter(e => e.f === 'cast' && e.src === p.id)).toHaveLength(2);
  });
  it('普攻、冷却和失败不消耗预备，第一发就是三矢，叫回不换阵', () => {
    const { p, a, loose, aim, send, tick, fx } = trial();
    for (const k of ACTIVE_SLOTS) p.cds[k] = 2;
    loose('leafox'); send({ c: 'attach' }); send({ c: 'attack', aim });
    expect(a.primed).toBe(true); expect(a.autoCast).toBeUndefined();
    send({ c: 'cast', key: 'weapon', aim }); expect(a.primed).toBe(true);
    tick(38); expect(a.primed).toBe(true); expect(a.on.weapon).toBeUndefined(); fx.length = 0;
    tick(4);
    expect(fx.filter(e => e.f === 'op' && e.op === 'proj' && e.src === p.id)).toHaveLength(3);
    expect(a.on.weapon?.[0].uid).toBe('leafox'); expect(a.primed).toBe(false);
    const cd = p.cds.weapon; send({ c: 'detach', from: 'weapon' });
    expect(a.on.weapon).toBeUndefined(); expect(p.cds.weapon).toBe(cd); expect(a.palm).toBe('leafox');
    expect(p.compiled.skills.weapon!.ops[0]).toMatchObject({ count: 1 });
  });
  it('两只封顶，迁居清旧位，第三只顶第二只，限频后排队发出新招', () => {
    const { a, w, p, bld, use, loose, send, tick, aim, go } = trial(), well = bld('well'), crow = bld('scarecrow');
    use(well, 'voltel', 'magnetoad', 'leafox'); expect(a.palm).toBe('magnetoad');
    expect(viewOf(well).hosts?.map(r => r.sp)).toEqual(['voltel', 'leafox']);
    go(crow); send({ c: 'palm', uid: 'voltel' }); send({ c: 'attach', to: crow.id });
    expect(hosts(well).map(r => r.sp)).toEqual(['leafox']); expect(a.home.voltel).toBe(crow.id);
    send({ c: 'detach', from: crow.id }); expect(a.home.voltel).toBeUndefined();
    const put = (key: ActiveSlot) => { send({ c: 'attach' }); expect(beforeSkill(w, p, key)).toBe(true); };
    put('armor'); loose('cindercub'); put('armor');
    loose('pebblehog'); send({ c: 'attach' }); send({ c: 'cast', key: 'armor', aim });
    tick(19); expect(a.builds).toHaveLength(2); expect(a.primed).toBe(true);
    tick(2); expect(a.on.armor?.map(r => r.sp)).toEqual(['voltel', 'pebblehog']); expect(a.palm).toBe('cindercub');
    expect(p.cds.armor).toBeGreaterThan(0);
  });
  it('取下又附上不刷新同一来源的触发器冷却', () => {
    const { w, p, u, send, loose } = trial(); loose('magnetoad');
    const fire = () => {
      send({ c: 'attach' }); beforeSkill(w, p, 'weapon');
      const sk = p.compiled.skills.weapon!;
      fireProcs(w, p, 'hit', u, makeCtx(p, sk.element, { skillId: 'galehawk.weapon', procs: sk.procs }), u);
    };
    const start = w.time; fire(); const key = [...uc(p).icd.keys()].find(k => String(k).startsWith('proc:galehawk.weapon:'))!;
    expect(uc(p).icd.get(key)).toBe(start); send({ c: 'detach', from: 'weapon' });
    w.time += 1; fire(); expect(uc(p).icd.get(key)).toBe(start);
  });
  it('关闭开关与缺省的逐条消息、随机数和编阵一致', () => {
    function play(attach?: boolean) {
      const g = new Game(newSave('x', 'x', 42), { solo: true, attach }), log: string[] = [];
      const conn = { id: 'p', remote: false, close() {}, send(ms: unknown[]) { log.push(JSON.stringify(ms)); } };
      const p = g.join(conn, join)!, w = g.worldOf(p);
      expect(p.attach).toBeUndefined(); expect(g.systems.some(s => s.id === 'attach')).toBe(false);
      g.handle(conn, { c: 'attach' }); g.handle(conn, { c: 'attack', aim: p.aim }); for (let i = 0; i < 5; i++) g.tick();
      return [log, w.rng.next()];
    }
    expect(play(false)).toEqual(play());
    const b = trialInst('galehawk', 20), lo = { weapon: b.uid };
    expect(compileLoadout([b], lo, { playerLv: 20 })).toStrictEqual(compileLoadout([b], lo, { playerLv: 20, guests: {} }));
  });
});

describe('守卫', () => {
  it('预备时和眩晕撞在同一拍，解除后只出一次，反悔不补放', () => {
    for (const cancel of [true, false]) {
      const { p, w, u, a, loose, send, tick, aim, fx } = trial();
      loose('leafox'); send({ c: 'attach' });
      applyStatus(w, p, { id: 'stun', dur: .8 }, u);
      send({ c: 'cast', key: 'armor', aim }); tick(2);
      expect(a.primed).toBe(true); expect(a.on.armor).toBeUndefined();
      if (cancel) send({ c: 'attach' });
      tick(24);
      expect(fx.filter(e => e.f === 'cast' && e.src === p.id && e.key === 'armor')).toHaveLength(cancel ? 0 : 1);
      expect(a.on.armor?.[0].uid).toBe(cancel ? undefined : 'leafox');
    }
  });
  it('预备后再打落一只，仍把选中的那只附上去', () => {
    const { w, p, a, beat, send } = trial();
    beat(.6); beat(.6); const chosen = a.palm;
    send({ c: 'attach' }); expect(a.primed).toBe(true);
    beat(.6); beat(.6); expect(a.hand[0].uid).not.toBe(chosen);
    beforeSkill(w, p, 'armor'); expect(a.on.armor?.[0].uid).toBe(chosen);
  });
  it('低血减伤不会让试场玩家永远倒不下，醒来回到院内', () => {
    const { p, w, u, go, tick } = trial(), start = [p.x, p.z], jade = p.save.jade;
    go(u, 2); p.hp = 1; deal(w, p, 100, { src: u });
    expect(p.downed).toBeDefined(); tick(65);
    expect(p.downed).toBeUndefined(); expect(p.hp).toBeGreaterThan(0);
    expect([p.x, p.z]).toEqual(start); expect(p.save.jade).toBe(jade);
  });
  it('教学只减第一场的气血，连敲也每回换一组，普通世界不套用试玩守卫', () => {
    const { w, u, a, bld, go, send } = trial(), gong = bld('brazier');
    expect(u.stats.maxHp).toBe(A.introHp); expect(A.introHp).toBeLessThan(A.guardHp);
    go(gong); let prior = u;
    for (let i = 0; i < 6; i++) {
      send({ c: 'interact', id: gong.id });
      const next = w.get(a.aim!.id);
      if (next?.kind !== 'raider') throw Error('未换人');
      expect(next.stats.maxHp).toBe(A.guardHp); expect(w.get(prior.id)).toBeUndefined();
      expect(next.guard!.parts.map(q => q.sp).sort()).not.toEqual(prior.guard!.parts.map(q => q.sp).sort());
      prior = next;
    }
    const game = new Game(newSave('x', 'x', 42), { solo: true });
    const normal = svc.spawnRaider(game.world('verdant'), 'guard', 20, u.x, u.z);
    expect(normal.guard).toBeUndefined(); expect(normal.stats.maxHp).not.toBe(A.introHp);
  });
  it('交手和停战都能直接放进井里，场内扫描不标红、落星不留矿', () => {
    const { g, w, p, bld, go, send, fx, tick } = trial(), well = bld('well');
    go(well); p.lastHurt = w.time;
    tick(99); expect(g.vitals(p).attach?.fighting).toBe(true);
    send({ c: 'attach', to: well.id }); expect(hosts(well).map(b => b.sp)).toEqual(['dewmoth']);
    send({ c: 'detach', from: well.id }); expect(hosts(well)).toHaveLength(0);
    tick(2); expect(g.vitals(p).attach?.fighting).toBeFalsy();
    send({ c: 'attach', to: well.id }); expect(hosts(well)).toHaveLength(1);
    svc.castOps(w, p, [{ op: 'special', id: 'scan' }, { op: 'special', id: 'sprout', arg: 'meteor_star', count: 2 }], makeCtx(p, 'rock'));
    tick(2); expect(fx.some(e => e.f === 'mark')).toBe(false);
    expect([...w.ents.values()].some(e => e.kind === 'node' && e.def.id === 'meteor_star')).toBe(false);
  });
  it('亮着加成，锁定不跳，单发共享上限，补位重编，最后一只四分身随敌倒下', () => {
    const { w, p, a, u, beat, guard, send, tick, fx, msgs } = trial(), [q, r] = guard.parts;
    expect(guard.parts.map(x => x.sp).sort()).toEqual(['cindercub', 'magnetoad', 'pebblehog']);
    expect(new Set(guard.parts.map(x => x.sp)).size).toBe(3); expect(Object.keys(u.compiled.skills)).toHaveLength(3);
    lightPart(w, u, r.uid); expect(a.aim?.uid).toBe(r.uid);
    beat(.05); expect(r.crack).toBeCloseTo(.05 * A.litMul);
    send({ c: 'part', id: u.id, uid: q.uid }); lightPart(w, u, r.uid);
    beat(.05); expect(q.crack).toBeCloseTo(.05);
    const ctx = makeCtx(p, 'ice'); for (let i = 0; i < 10; i++) beat(.1, { ...ctx });
    expect(q.crack).toBeCloseTo(.05 + A.castCap); beat(.6);
    expect(guard.parts).toHaveLength(2); expect(a.palm).toBe(q.uid);
    expect(a.aim?.auto).toBe(true); expect(u.compiled.skills[q.slot]?.species).not.toBe(q.sp);
    expect(Object.keys(u.ai.kit.lo)).toHaveLength(2); expect(u.ai.kit.lo[q.slot]).toBeTruthy();
    send({ c: 'attach' }); beforeSkill(w, p, 'wing'); tick();
    expect(fx.some(e => e.f === 'snatch' && e.uid === q.uid)).toBe(true);
    beat(.6); beat(.6);
    expect(guard.parts).toHaveLength(1); expect(guard.parts[0].last).toBe(true);
    expect(new Set(Object.values(u.ai.kit.lo)).size).toBe(4);
    for (const k of ACTIVE_SLOTS) expect(u.compiled.skills[k]?.species).toBe(guard.parts[0].sp);
    beat(.1); expect(guard.parts).toHaveLength(1); beat(10); tick();
    expect(fx.filter(e => e.f === 'snatch')).toHaveLength(3);
    expect(a.aim).toBeUndefined(); expect(a.on.wing?.[0].uid).toBe(q.uid);
    expect(fx.filter(e => e.f === 'attach' && !e.back && e.sp === q.sp && e.slot === 'wing')).toHaveLength(1);
    expect(a.hand.filter(r => r.loose)).toHaveLength(3);
  });
  it('一招致死也不越过裂纹上限，临时第五只顶掉最早的并解除附着', () => {
    const { p, w, a, u, guard, loose, use, beat, bld, tick, send, go } = trial(), well = bld('well');
    use(well, 'voltel'); loose('cindercub'); loose('magnetoad'); loose('pebblehog');
    beat(10); tick();
    expect(u.hp).toBe(1); expect(guard.parts[0].crack).toBe(A.castCap); expect(guard.parts).toHaveLength(3);
    beat(10); expect(guard.parts).toHaveLength(2); expect(Object.keys(u.gear)).toHaveLength(2);
    expect(hosts(well)).toHaveLength(0); expect(a.home.voltel).toBeUndefined();
    const gong = bld('brazier'); go(gong); send({ c: 'knock', id: gong.id });
    expect(w.get(u.id)).toBeUndefined(); expect(a.hand.filter(r => r.loose)).toHaveLength(A.loose);
    expect(p.save.beasts).toHaveLength(10);
  });
  it('预警中部位被摘，马上重新起手，不放消失的招也不空等一拍', () => {
    const { u, guard, send, beat, go, tick, fx } = trial(); go(u, 6); tick(18);
    const cast = fx.find(e => e.f === 'cast' && e.src === u.id);
    const q = guard.parts.find(x => cast?.f === 'cast' && x.slot === cast.key)!;
    send({ c: 'part', id: u.id, uid: q.uid }); beat(1); beat(1); tick(45);
    expect(fx.filter(e => e.f === 'tele').length).toBeGreaterThanOrEqual(2);
    expect(fx.some(e => e.f === 'lit' && e.uid === q.uid)).toBe(false);
    expect(fx.some(e => e.f === 'lit' && e.uid !== q.uid)).toBe(true);
  });
  it('预警后亮，敲锣换三只，招上回家，不存档', () => {
    const { g, w, p, a, u, go, bld, loose, send, tick, fx } = trial();
    const old = u.guard!.parts.map(x => x.sp).sort(); go(u, 6); tick(100);
    expect(fx.filter(e => e.f === 'lit')).toHaveLength(2); expect(fx.filter(e => e.f === 'tele')).toHaveLength(2);
    loose('leafox'); send({ c: 'attach' }); beforeSkill(w, p, 'weapon');
    const gong = bld('brazier'); go(gong); send({ c: 'interact', id: gong.id });
    expect(w.get(u.id)).toBeUndefined(); expect(a.on.weapon).toBeUndefined(); expect(a.hand[0].loose).toBeFalsy();
    expect(p.save.beasts.some(b => b.uid === 'leafox')).toBe(true);
    const next = [...w.units.values()].find(e => e.kind === 'raider')!;
    expect(next.guard!.parts.map(q => q.sp).sort()).not.toEqual(old);
    let saved = false; g.opts.onSave = () => { saved = true; }; g.saveNow(); expect(saved).toBe(false);
  });
});

const types = ['well', 'scarecrow', 'lamp_paper', 'lamp_stone'] as const;
const beasts = Object.keys(ATTACH_BEASTS);
function yard() {
  const t = trial(), { w, p, bld, go, plots, fx } = t;
  const x = w.state.yard.x, z = w.state.yard.z;
  const move = <T extends Ent>(e: T, dx: number, dz = 0) => {
    e.x = x + dx; e.z = z + dz; e.y = w.terrain.height(e.x, e.z); w.reindex(e); w.touch(e); return e;
  };
  const node = (id: string) => [...w.ents.values()].find(e => e.kind === 'node' && e.def.id === id) as NodeEnt;
  const bunny = [...w.units.values()].find(e => e.kind === 'beast')!;
  const drops = (id: string) => [...w.ents.values()].filter(e => e.kind === 'drop' && e.stack.id === id);
  const drop = (dx: number, dz = 0) => move(svc.spawnDrop(w, x, p.y, z, { id: 'stone', n: 2 }, undefined, p.pid)!, dx, dz);
  const events = () => fx.filter(e => e.f === 'knock');
  for (const e of [...w.ents.values()]) if (e.kind !== 'raider') move(e, -30, -20);
  const arm = (id: string, dx: number, ...sps: string[]) => {
    const e = move(bld(id), dx); setHosts(w, e, sps.map(rider)); return e;
  };
  const box = bld('chest_wood'), wheat = plots[0];
  return { ...t, x, z, move, node, bunny, drops, drop, events, arm, box, wheat };
}
describe('整轮作业与收成', () => {
  for (const type of types) it.each(beasts)(type + ' · %s', sp => {
    const { w, p, arm, tick, fx, go, wheat, move, node, bunny, drop, drops, box, send, events } = yard();
    const e = arm(type, 0, sp), v = ATTACH_BEASTS[sp].verb, s = SPREADS[type], k = s.focus?.k ?? 1;
    go(e, -2); p.hp /= 2;
    const ore = node('ore_copper'), tree = node('tree_green');
    wheat.water = 0; wheat.growth = 1;
    const d = drop(.8), lamp = [...home(w).all].find(q => q.def.id === 'lamp_paper' && q !== e)!;
    move(box, 0, -2);
    const touched = v === 'slam' ? ore : v === 'zap' ? bunny : v === 'heat' ? lamp : wheat;
    move(touched, .5);
    if (v === 'reap') move(tree, 1);
    if (v === 'slam') move(bunny, 1);
    if (v === 'heat') move(p, -.8);
    send({ c: 'knock', id: e.id }); tick(6);
    expect(wheat.water).toBe(0); expect(drops('pumpkinpie')).toHaveLength(0);
    expect(viewOf(e).wet).toBeUndefined(); expect(ore.hp).toBe(10); expect(tree.hp).toBe(9);
    tick(1);
    const ev = events()[0];
    expect(ev).toMatchObject({ id: e.id, sp, n: 0 }); expect(fx.some(x => x.f === 'op')).toBe(false);
    expect(ev.hit).toContain(v === 'pull' ? d.id : touched.id);
    expect(viewOf(e).wet).toBe(VERBS[v].el);
    if (s.pick) expect(ev.hit!.length).toBe(Math.min(s.pick, v === 'pull' ? 1 : 3));
    switch (v) {
      case 'rain': expect(wheat.water).toBe(1); expect(viewOf(wheat).wet).toBe('water'); break;
      case 'zap': expect(svc.hasStatus(bunny, 'stun')).toBe(true); expect(viewOf(bunny).wet).toBe('thunder'); break;
      case 'slam': expect(ore.hp).toBe(Math.max(0, 10 - 6 * k)); expect(bunny.vy).toBeGreaterThan(0); break;
      case 'heat':
        expect(p.hp).toBeGreaterThan(.7 * p.stats.maxHp); expect(lamp.data.lit).toBe(true);
        expect(home(w).fields.some(f => f.kind === 'heat')).toBe(true); expect(e.data.lit).toBe(true); break;
      case 'reap':
        expect(drops('wheat').length).toBeGreaterThan(0); expect(wheat.growth).toBe(0); expect(wheat.crop).toBe('wheat');
        expect(tree.hp).toBe(0); expect(drops('wood').length).toBeGreaterThan(0); break;
      case 'pull':
        expect(chestCount(w, e.x, e.z, 'stone')).toBe(2); expect(w.get(d.id)).toBeUndefined(); expect(ev.hit).toEqual([d.id]); break;
    }
  });
  it.each(beasts)('金瓜地 · %s', sp => {
    const { w, use, melons, send, go, tick } = trial(), e = melons[0], got: ItemStack[] = [];
    use(e, sp); expect(melons.every(q => viewOf(q).hosts?.[0].sp === sp)).toBe(true);
    expect(getHost(w, melons[8].id)).toBe(e);
    harvest(w, e, { sink: s => got.push(s) }); expect(e.crop).toBe('pumpkin'); expect(e.growth).toBe(0);
    switch (sp) {
      case 'leafox': expect(got[0]).toMatchObject({ id: 'pumpkin', n: 3 }); break;
      case 'pebblehog': expect(got[0]).toMatchObject({ id: 'pumpkin', n: 8 }); break;
      case 'dewmoth': expect(got.some(s => s.id === 'dewdrop')).toBe(true); break;
      case 'voltel': expect([...w.ents.values()].filter(t => t.kind === 'drop' && t.stack.id === 'pumpkin').length).toBeGreaterThan(1); break;
      case 'cindercub': expect(e.data?.lit).toBe(true); expect(got[0].id).toBe('lanternpumpkin'); break;
      case 'magnetoad': expect(e.data?.floating).toBe(true); expect(got.some(s => s.id === 'windstone')).toBe(true); break;
      default: throw Error(sp);
    }
    go(melons[8], 2); send({ c: 'detach', from: melons[8].id });
    expect(melons.every(q => !hosts(q).length)).toBe(true); tick(350); expect(e.growth).toBe(1);
  });
  it('交互敲稻草人，整圈入箱，圈外不动', () => {
    const { w, go, arm, box, move, drop, send, tick } = yard(), e = arm('scarecrow', 0, 'magnetoad');
    go(e); move(box, 0, 2);
    const drops = [2.4, 3.8, -3.8, 4.7].map(dx => drop(dx));
    send({ c: 'interact', id: e.id }); tick(7);
    expect(chestCount(w, e.x, e.z, 'stone')).toBe(6);
    expect(drops.map(d => !!w.get(d.id))).toEqual([false, false, false, true]);
    expect(drops[3].x).toBeCloseTo(e.x + 4.7);
  });
  it('一轮不回绕，反应、被动共用名单，闲时作业不传播', () => {
    const { w, p, arm, tick, events } = yard(), well = arm('well', 0, 'dewmoth'), crow = arm('scarecrow', 3, 'leafox'), lamp = arm('lamp_stone', 6.5, 'pebblehog');
    const ctx = makeCtx(p, 'water', { key: 'weapon' });
    lifeHit(w, p, well, { water: 1 }, ctx, 'water');
    tick(5); expect(events()).toHaveLength(1); tick(1); expect(events()).toHaveLength(2);
    tick(34); expect(events().map(e => e.n)).toEqual([0, 1, 2]);
    expect(events().map(e => e.id)).toEqual([well.id, crow.id, lamp.id]);
    let shared = false;
    w.game.bus.on('reaction', e => { if (e.ctx?.round === ctx.round) shared = true; });
    trigger(w, reactionOf('water', 'wood')!, well, p, ctx);
    p.compiled.procs.push({ on: 'cast', ops: [{ op: 'nova', at: 'origin', radius: 8, payload: { power: 0, world: { water: 1 } } }] });
    fireProcs(w, p, 'cast', well, ctx); tick(25);
    expect(shared).toBe(true); expect(events()).toHaveLength(3);
    tick(210); expect(events().slice(3).map(e => e.n)).toEqual([-1, -1, -1]);
  });
  it.each(beasts)('副灵 · %s', sp => {
    const { w, tick, arm, plots, events, move, drop, box, fx } = yard();
    const e = arm('lamp_paper', 0, sp === 'voltel' ? 'dewmoth' : 'voltel', sp);
    const qs = plots.slice(0, 6).map((q, i) => move(q, 2 + i * .6));
    for (const q of qs) q.water = 0;
    const far = move(plots[6], 10); far.water = 1;
    if (sp === 'magnetoad') { move(box, -1); drop(3); }
    knock(w, e); tick(2); expect(events()).toHaveLength(1);
    tick(1); const ev = events()[0];
    if (sp === 'leafox') { expect(ev.hit).toHaveLength(5); expect(events()).toHaveLength(1); return; }
    if (sp === 'pebblehog') { expect(ev.hit).toContain(far.id); expect(events()).toHaveLength(1); return; }
    expect(events()[1]).toMatchObject({ id: e.id, sp, n: 0 });
    tick(6); expect(fx.some(f => f.f === 'reaction')).toBe(false); expect(qs[0].water).toBe(sp === 'voltel' ? 1 : 0);
    tick(1);
    if (sp === 'dewmoth') expect(qs[0].water).toBe(.5);
    if (sp === 'voltel' || sp === 'dewmoth') expect(fx.some(f => f.f === 'reaction' && f.r === 'electro')).toBe(true);
    if (sp === 'cindercub') { expect(home(w).fields.find(f => f.kind === 'heat')?.eff).toBe(.5); expect(e.data.lit).toBe(true); }
    if (sp === 'magnetoad') expect(chestCount(w, e.x, e.z, 'stone')).toBe(2);
  });
});

describe('四招六客', () => {
  it.each(ACTIVE_SLOTS)('%s · 雷鳗单靶回跳有独立雷光和落差', key => {
    const { p, u, g, go, loose, send, aim, tick, fx } = trial();
    g.systems = g.systems.filter(s => s.id !== 'raiders');
    go(u); p.z -= 5; g.worldOf(p).reindex(p);
    loose('voltel'); send({ c: 'attach' }); send({ c: 'cast', key, aim }); tick(100);
    const e = fx.find(e => e.f === 'op' && e.op === 'chain' && e.src === p.id);
    expect(e).toMatchObject({ el: 'thunder', shape: 'spark' });
    if (e?.f !== 'op') throw Error('缺少连锁事件');
    const ys = String(e.p.pts).split(';').map(s => Number(s.split(',')[1]));
    expect(ys[0] - ys[1]).toBeGreaterThan(3);
  });
  for (const k of ACTIVE_SLOTS) it.each(Object.keys(ATTACH_BEASTS))(k + ' · %s', sp => {
    const { p, loose, send, aim, w, tick, fx } = trial(), original = p.compiled;
    loose(sp); send({ c: 'attach' }); send({ c: 'cast', key: k, aim }); tick(5);
    expect(p.compiled.skills[k]?.ops).toBeDefined();
    expect([p.compiled.skills[k]?.ops, p.compiled.skills[k]?.procs]).not.toEqual([original.skills[k]?.ops, original.skills[k]?.procs]);
    for (const other of ACTIVE_SLOTS) if (other !== k) expect(p.compiled.skills[other]).toStrictEqual(original.skills[other]);
    expect(p.compiled.basic).toStrictEqual(original.basic); expect(w.time).toBeGreaterThan(0);
    expect(fx.some(e => e.f === 'attach' && e.slot === k && e.sp === sp)).toBe(true);
  });
});

describe('摆阵 · 落点、反应与归属', () => {
  it('二十格试验田，散摆且独立生长', () => {
    const { w, plots, bld, tick, p, a, guard } = trial();
    const all = [...home(w).all], sites = all.filter(e => types.some(t => t === e.def.id));
    expect(types.map(t => all.filter(e => e.def.id === t).length)).toEqual([1, 2, 2, 2]);
    expect(all.filter(e => e.def.func.t === 'chest')).toHaveLength(1);
    const nodes = [...w.ents.values()].filter(e => e.kind === 'node');
    expect(nodes.map(e => e.def.name)).toEqual(['赤铜矿脉', '玄铁矿脉', '青石堆', '青灵树', '青灵树']);
    expect(['wheat', 'rice', 'pumpkin'].map(c => plots.filter(q => q.crop === c).length)).toEqual([20, 9, 9]);
    expect(new Set([...guard.parts, ...a.hand].map(r => r.sp))).toEqual(new Set(beasts));
    for (const e of sites) for (const q of [...sites, bld('chest_wood'), ...plots, ...nodes]) {
      if (e !== q) expect(Math.hypot(q.x - e.x, q.z - e.z)).toBeGreaterThan(SPREADS[e.def.id as typeof types[number]].r);
    }
    for (const q of nodes) svc.worldHit(w, null, q, { mine: 99, chop: 99 });
    expect(nodes.every(e => !e.hp)).toBe(true); tick(330);
    expect(nodes.every(e => e.hp === e.def.hp)).toBe(true);
    expect(plots.every(e => e.growth === 1)).toBe(true); expect(p.hp).toBeGreaterThan(0);
  });
  it.each(beasts)('%s 碰地、矿、树、掉落、兽、人、箱、家什，吸除外都先沾上，八秒后退', sp => {
    const { w, move, arm, wheat, node, drop, bunny, p, box, bld, tick, events } = yard();
    const e = arm('well', 0, sp), ore = node('ore_darkiron');
    const oak = svc.spawnNode(w, 'tree_ancient', e.x + 2, e.z)!;
    const targets = [wheat, ore, oak, drop(4), bunny, p, box, bld('scarecrow')];
    targets.forEach((t, i) => move(t, 2 + i % 3, Math.floor(i / 3)));
    wheat.growth = .1; wheat.water = 0;
    const before = p.hp;
    knock(w, e); tick(7);
    const v = ATTACH_BEASTS[sp].verb, el = VERBS[v].el;
    expect(new Set(events()[0].hit)).toEqual(new Set((v === 'pull' ? [targets[3], ore] : targets).map(t => t.id)));
    for (const t of targets) expect(viewOf(t).wet, t.kind).toBe(el);
    if (v === 'zap') { expect(svc.hasStatus(p, 'slow')).toBe(true); expect(svc.hasStatus(bunny, 'stun')).toBe(true); }
    if (v === 'heat') expect(svc.hasStatus(p, 'warm')).toBe(true);
    expect(p.hp).toBe(before); expect(box.hp).toBe(box.def.hp);
    setHosts(w, e, []); tick(159); expect(viewOf(e).wet).toBe(el);
    tick(1); expect(viewOf(e).wet).toBeUndefined(); expect(viewOf(wheat).wet).toBeUndefined();
  });
  it('点选先看用途，再看距离，聚焦溅到圈内但不越界', () => {
    for (const sp of beasts) {
      const { arm, move, box, w, events, tick, plots, node, bunny, drop } = yard();
      const e = arm('lamp_paper', 0, sp);
      const dry = move(plots[1], 6), wet = move(plots[2], 5), ripe = move(plots[3], 4);
      dry.water = 0; wet.water = 1; wet.growth = .2; ripe.growth = 1; ripe.water = .2;
      const iron = move(node('ore_darkiron'), 7); move(box, .8); move(bunny, 2);
      const d = drop(3);
      knock(w, e); tick();
      const ids = events()[0].hit!;
      if (sp === 'voltel') expect(ids).toEqual([wet.id, iron.id, bunny.id]);
      if (sp === 'dewmoth') expect(ids).toEqual([dry.id, ripe.id, box.id]);
      if (sp === 'leafox') expect(ids[0]).toBe(ripe.id);
      if (sp === 'pebblehog') expect(ids[0]).toBe(iron.id);
      if (sp === 'cindercub') expect(ids).toEqual([box.id, bunny.id, d.id]);
      if (sp === 'magnetoad') expect(ids).toEqual([d.id, iron.id]);
    }
    const { w, arm, move, plots, tick, events } = yard(), e = arm('lamp_stone', 0, 'dewmoth');
    const r = SPREADS.lamp_stone.focus!.r;
    move(plots[0], 9).water = 0; move(plots[1], 9 + r - .01); move(plots[2], 9 + r + .01);
    knock(w, e); tick(7);
    expect(events()[0].hit!.sort()).toEqual([plots[0].id, plots[1].id].sort()); expect(plots[1].water).toBe(1);
    expect(plots[2].water).toBeLessThan(.5);
  });
  it('三十六种反应都取现成表，家里既不借战斗额度也不触发战斗伤害', () => {
    const { w, p, fx, arm, tick, msgs } = yard(), e = arm('well', 0);
    const budget = cs(w), u = uc(p); budget.lifeReact = 4; budget.reacts = 8; u.reactN = 0;
    const got: string[] = [];
    w.game.bus.on('reaction', ev => { got.push(ev.id); expect(ev.ctx?.array?.owner).toBe(p.pid); });
    for (const r of REACTIONS) {
      const box = svc.spawnDrop(w, e.x, e.y, e.z, { id: 'stone', n: 1 }, undefined, p.pid)!;
      for (const el of r.pair) markLife(w, null, box, el, makeCtx(null, el, { key: 'facility', array: { owner: p.pid, x: e.x, z: e.z, steps: [] } }));
      expect(viewOf(box).wet).toBeUndefined();
    }
    expect(got).toEqual(REACTIONS.map(r => r.id)); expect(got).toHaveLength(36);
    expect([budget.lifeReact, budget.reacts, u.reactN, u.heat.size]).toEqual([4, 8, 0, 0]);
    tick(); expect(fx.some(f => f.f === 'op' || f.f === 'dmg')).toBe(false);
    expect(msgs.filter(m => m.m === 'array' && m.a.react)).toHaveLength(36);
  });
  it('主人离场时照常催熟、熔炼，矿锭仍归主人', () => {
    const { w, p, arm, move, wheat, node, drops, g } = yard();
    const e = arm('well', 0, 'dewmoth'), ore = move(node('ore_copper'), 2);
    move(wheat, 1); wheat.growth = .4; wheat.water = 0;
    w.detach(p); g.players.delete(p.pid);
    const step = (n: number) => { for (let i = 0; i < n; i++) { g.tickN++; w.tick(); } };
    knock(w, e); step(33); setHosts(w, e, [rider('leafox')]); knock(w, e); step(7);
    expect(wheat.growth).toBeGreaterThan(.8); expect(wheat.water).toBe(1);
    step(26); setHosts(w, e, [rider('cindercub')]); knock(w, e); step(33);
    setHosts(w, e, [rider('pebblehog')]); knock(w, e); step(7);
    expect(ore.hp).toBe(0);
    expect(drops('copperbar')[0]).toMatchObject({ owner: p.pid }); expect(drops('copperore')).toHaveLength(0);
  });
  it('闲时一半力道，能靠自身两只起反应，不带动邻居', () => {
    const { w, arm, move, node, events, tick, fx, box } = yard();
    const e = arm('well', 0, 'pebblehog'), q = arm('scarecrow', 4, 'voltel', 'dewmoth');
    move(box, 7);
    const ore = move(node('ore_darkiron'), -4);
    q.data._idle += 1; tick(167);
    expect(ore.hp).toBe(11); expect(viewOf(ore).wet).toBe('rock');
    expect(events().map(f => f.id)).toEqual([e.id]); tick(23);
    expect(events().map(f => f.n)).toEqual([-1, -1, -1]);
    expect(fx.some(f => f.f === 'reaction' && f.r === 'magstorm')).toBe(true);
    expect(fx.some(f => f.f === 'reaction' && f.r === 'electro')).toBe(true);
  });
  it.each([['wheat', 'voltel', 'thunderwheat'], ['rice', 'cindercub', 'firerice'], ['pumpkin', 'cindercub', 'lanternpumpkin']])('%s 一茬内反应保底，下茬不继承，单一元素仍掷骰', (crop, sp, item) => {
    const { w, arm, plots, move, tick } = yard();
    const q = move(plots.find(q => q.crop === crop)!, 1), e = arm('well', 0, 'dewmoth', sp);
    q.growth = .2; knock(w, e); tick(10);
    const random = vi.spyOn(w.rng, 'chance').mockReturnValue(false);
    const collect = () => { q.growth = 1; const items: ItemStack[] = []; harvest(w, q, { sink: s => items.push(s) }); return items[0].id; };
    expect(collect()).toBe(item); expect(collect()).toBe(crop);
    setHosts(w, e, [rider(sp)]); tick(25); knock(w, e); tick(7);
    expect(collect()).toBe(crop);
    tick(26); knock(w, e); tick(7); random.mockReturnValue(true);
    expect(collect()).toBe(item); random.mockRestore();
  });
  it('整片感电先判变种再收割，反应与每种产物只报一次', () => {
    const { w, arm, plots, move, tick, msgs, drops } = yard(), e = arm('well', 0, 'dewmoth', 'voltel');
    const field = plots.slice(0, 10);
    field.forEach((q, i) => move(q, 1 + i % 3, Math.floor(i / 3)));
    for (let n = 0; n < 2; n++) {
      for (const q of field) q.growth = 1;
      knock(w, e); tick(75);
    }
    expect(drops('thunderwheat').length).toBeGreaterThan(0); expect(drops('wheat')).toHaveLength(0);
    const cards = msgs.filter(m => m.m === 'array').map(m => m.a);
    const steps = [{ sp: 'dewmoth', perch: 'well' }, { sp: 'voltel', perch: 'well' }];
    expect(cards.filter(a => a.react)).toEqual([{ react: 'electro', steps }]);
    expect(cards.filter(a => a.item === 'thunderwheat')).toEqual([{ item: 'thunderwheat', steps }]);
  });
});

describe('摆阵 · 搬动、传递与入箱', () => {
  it.each([...types, 'chest_wood'])('%s 拿起立即停工，取消、放回、换位置都保留内容物和灵兽', type => {
    const { w, x, z, p, a, arm, go, send, tick, move, wheat, events } = yard();
    const e = arm(type, 0), id = e.id, start = { x: e.x, y: e.y, z: e.z };
    const chest = type === 'chest_wood';
    if (chest) e.data._items[0] = { id: 'stone', n: 17 };
    send({ c: 'carry', id }); expect(viewOf(e).carried).toBeUndefined();
    go(e, -2);
    if (!chest) { send({ c: 'attach', to: id }); send({ c: 'knock', id }); }
    move(wheat, 1).water = 0;
    send({ c: 'carry', id }); expect(viewOf(e).carried).toBe(p.id); expect(collidersFor(viewOf(e))).toEqual([]);
    if (chest) { expect(chestCount(w, x, z, 'stone')).toBe(0); expect(nearChests(p)).not.toContain(e); }
    send({ c: 'knock', id }); tick(170);
    expect(events()).toHaveLength(chest ? 0 : 1); expect(wheat.water).toBe(0);
    send({ c: 'place' }); expect(e).toMatchObject(start); expect(viewOf(e).carried).toBeUndefined();
    for (const pos of [{ x: wheat.x, z }, { x: x + 50, z }, { x: p.x, z: p.z }, { x: x - 5 }]) {
      send({ c: 'carry', id }); expect(viewOf(e).carried).toBe(p.id); send({ c: 'place', ...pos });
      expect(e).toMatchObject(start); expect(viewOf(e).carried).toBeUndefined();
    }
    send({ c: 'carry', id }); send({ c: 'place', x: x + 11, z: z + 6 });
    expect(e).toMatchObject({ id, x: x + 11, z: z + 6 }); expect(viewOf(e).carried).toBeUndefined();
    const found: number[] = []; w.eachStatic(e.x, e.z, .1, q => found.push(q.id)); expect(found).toEqual([id]);
    expect(collidersFor(viewOf(e))).toHaveLength(e.def.solid ? 1 : 0);
    if (chest) expect(chestCount(w, e.x, e.z, 'stone')).toBe(17);
    else {
      expect(viewOf(e).hosts).toEqual([a.hand[0]]); expect(a.home[a.hand[0].uid]).toBe(id);
      tick(167); expect(events().at(-1)).toMatchObject({ id, n: -1 });
    }
  });
  it('地块矿树和铜锣不能搬，试放不压矿、树或另一件，不能一人拿两件', () => {
    const { w, p, go, bld, melons, send } = trial();
    const e = bld('well'), at = { x: e.x, z: e.z }, other = bld('scarecrow');
    for (const q of [melons[0], bld('brazier'), ...[...w.ents.values()].filter(t => t.kind === 'node')]) {
      go(q); send({ c: 'carry', id: q.id }); expect(q.carried).toBeUndefined();
      go(e, 2); send({ c: 'carry', id: e.id }); send({ c: 'place', x: q.x, z: q.z }); expect(e).toMatchObject(at);
    }
    go(e, 2); send({ c: 'carry', id: e.id }); go(other, 2); send({ c: 'carry', id: other.id });
    expect(e.carried).toBe(p.id); expect(other.carried).toBeUndefined();
    send({ c: 'place', x: other.x, z: other.z }); expect(e).toMatchObject(at);
    const slope = vi.spyOn(w.terrain, 'height').mockImplementation(x => x > w.state.yard.x ? 25 : 10);
    go(e, 2); send({ c: 'carry', id: e.id }); send({ c: 'place', x: w.state.yard.x, z: w.state.yard.z });
    expect(e).toMatchObject(at); slope.mockRestore();
  });
  it('只传给实际落点，扇出与汇合不回绕，搬起再放下消掉旧一轮', () => {
    const { arm, w, move, tick, events, plots, go, send } = yard();
    const lamp = arm('lamp_paper', 0, 'dewmoth'), well = arm('well', 1, 'voltel');
    const crow = arm('scarecrow', -1, 'cindercub'), stone = arm('lamp_stone', 3, 'pebblehog');
    for (let i = 0; i < 3; i++) move(plots[i], i + 2, 1).water = 0;
    knock(w, lamp); tick(33); expect(events().map(e => e.id)).toEqual([lamp.id]);
    knock(w, well); go(crow, -1); send({ c: 'carry', id: crow.id }); send({ c: 'place' }); tick(34);
    expect(events().slice(1).map(e => e.id).sort()).toEqual([lamp.id, well.id, stone.id].sort());
    knock(w, well); tick(40);
    expect(events().slice(4).map(e => e.id).sort()).toEqual([lamp.id, well.id, crow.id, stone.id].sort());
    expect(events().slice(4).map(e => e.n)).toEqual([0, 1, 2, 3]); expect(cs(w).delays).toHaveLength(0);
  });
  it('从先沾、后沾、割下到吸入都有名字，同一产物只报一次', () => {
    const { arm, w, move, tick, plots, box, msgs } = yard();
    const q = move(plots.find(q => q.crop === 'rice')!, 1); q.growth = 1;
    const e = arm('well', 0, 'dewmoth', 'cindercub'); move(box, -2);
    knock(w, e); tick(33);
    setHosts(w, e, [rider('leafox'), rider('magnetoad')]); knock(w, e); tick(11);
    const steps = ['dewmoth', 'cindercub', 'leafox', 'magnetoad'].map(sp => ({ sp, perch: 'well' }));
    expect(chestCount(w, e.x, e.z, 'firerice')).toBeGreaterThan(0);
    expect(msgs.filter(m => m.m === 'array').map(m => m.a)).toContainEqual({ react: 'steam', steps: steps.slice(0, 2) });
    expect(msgs.filter(m => m.m === 'array').map(m => m.a)).toContainEqual({ item: 'firerice', steps });
    tick(70); expect(msgs.filter(m => m.m === 'array' && m.a.item === 'firerice')).toHaveLength(1);
  });
  it('一拍掠过箱子也收，余一格只装一件，吸矿刚剥下的也跟着走', () => {
    const { w, box, move, drop, arm, tick, node } = yard();
    const e = arm('lamp_paper', 4, 'magnetoad'), d = drop(-4);
    move(box, 0, 3);
    box.data._items.fill({ id: 'wood', n: 1 });
    const max = getItem('stone')!.stack;
    box.data._items[0] = { id: 'stone', n: max - 1 };
    knock(w, e); tick(33);
    expect(chestCount(w, box.x, box.z, 'stone')).toBe(max);
    expect(d.stack.n).toBe(1); expect(d.x).toBeCloseTo(e.x);
    move(box, 3, 1); box.data._items.fill(null);
    const ore = move(node('ore_copper'), -2); ore.hp = 1;
    knock(w, e); tick(7);
    expect(ore.hp).toBe(0); expect(chestCount(w, box.x, box.z, 'copperore')).toBeGreaterThan(0);
  });
  it('从原场搬两样到田边，只敲其一就有蒸腾，闲时能重现', () => {
    const { w, p, go, bld, send, tick, msgs, fx, a } = trial(), { x, z } = w.state.yard;
    for (const [i, id] of ['well', 'scarecrow'].entries()) {
      const e = bld(id);
      go(e, 2); send({ c: 'palm', uid: a.hand.find(r => r.sp === (i ? 'cindercub' : 'dewmoth'))!.uid }); send({ c: 'attach', to: e.id });
      send({ c: 'carry', id: e.id }); send({ c: 'place', x: x - 6 + i * 3, z: z - 2 });
      expect(e.x).toBe(x - 6 + i * 3); expect(e.z).toBe(z - 2);
    }
    const e = bld('well'); go(e, -2); send({ c: 'knock', id: e.id }); tick(190);
    expect(fx.filter(f => f.f === 'reaction' && f.r === 'steam').length).toBeGreaterThanOrEqual(2);
    expect(p.hp).toBe(p.stats.maxHp);
    expect(msgs.filter(m => m.m === 'array' && m.a.react === 'steam')).toEqual([{ m: 'array', a: {
      react: 'steam', steps: [{ sp: 'dewmoth', perch: 'well' }, { sp: 'cindercub', perch: 'scarecrow' }],
    } }]);
  });
  it('玩家吸来的也入箱，三米以外不收，满箱不吞余量', () => {
    const { move, go, p, box, drop, tick, w, arm } = yard();
    move(box, 0); go(box, 1);
    const d = drop(4.6); d.magnet = p.id;
    tick(2); expect(w.get(d.id)).toBe(d); tick(1); expect(w.get(d.id)).toBeUndefined();
    expect(chestCount(w, box.x, box.z, 'stone')).toBe(2);
    go(box, -10); const e = arm('well', 3.1, 'magnetoad');
    const outside = drop(6); knock(w, e); tick(33);
    expect(outside.x).toBeCloseTo(box.x + 3.1); expect(w.get(outside.id)).toBe(outside);
    box.data._items.fill({ id: 'wood', n: 99 }); move(e, 2);
    knock(w, e); tick(7); expect(w.get(outside.id)).toBe(outside); expect(outside.stack.n).toBe(2);
  });
});
