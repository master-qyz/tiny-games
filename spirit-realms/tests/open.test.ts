import { expect, it } from 'vitest';
import { VIEW_UNIT } from '../src/shared/constants';
import { Body } from '../src/client/input/body';
import { deal, makeCtx } from '../src/sim/combat/damage';
import { dodge } from '../src/sim/combat/player';
import { uc } from '../src/sim/combat/state';
import { getStatus } from '../src/sim/combat/status';
import { svc } from '../src/sim/services';
import { onMove, resetMove, tickMove } from '../src/sim/systems/progress/move';
import { FakeConn } from './helpers';
import { lab } from './lab';
import { rims, still } from './walker';
import type { PlayerEnt, Unit } from '../src/sim/ents';
import type { SMsg } from '../src/shared/protocol';

function pair(sp: string) {
  const l = lab(2, 11), { w, ps, run } = l;
  const cast = (p: PlayerEnt) => svc.castSkill(w, p, 'ult', { ...p.aim, x: p.x, y: p.y, z: p.z + 4, rot: 0 });
  for (const p of ps) {
    p.save.lv = 20;
    for (const [uid, id] of Object.entries({ weapon: 'leafox', wing: 'galehawk', armor: sp })) {
      p.save.beasts.push(svc.newInst(id, 20, { uid, traits: [] })); p.save.presets[0][uid as 'weapon'] = uid;
    }
    svc.recompile(p); p.ult = 100; expect(cast(p)).toBe(true);
  }
  run(1.5);
  const hit = (p: PlayerEnt, t: Unit) => deal(w, t, 1, { src: p, ctx: makeCtx(p, 'wood', { key: 'basic', batch: {} }) });
  return { ...l, cast, hit };
}
it('两人给同一夺宝者挂印，快照、引爆、跨界与断线逐人清理', () => {
  const { w, ps: [a, b], run, cast, hit, b: room } = pair('skyqilin');
  const t = svc.spawnRaider(w, 'T', 50, a.x, a.z + 3);
  for (let i = 0; i < 4; i++) { hit(a, t); if (i < 3) hit(b, t); }
  run(.2);
  for (const [i, p] of [a, b].entries()) {
    const e = room.conns[i].of('ents').flatMap(m => [...m.add ?? [], ...m.upd ?? []]).filter(e => e.id === t.id).at(-1)!;
    expect(e.st?.filter(s => s[0] === 'ultmark')).toEqual([['ultmark', 4 - i]]);
    expect(w.game.vitals(p).ultOn?.seg).toBe(4 - i);
  }
  const hp = t.hp; expect(cast(a)).toBe(true); expect(t.hp).toBeLessThan(hp); expect(getStatus(t, 'ultmark', b.id)?.stack).toBe(3);
  hit(a, t); const to = w.game.world('ember'); w.game.enter(a, to, 0, 0);
  expect(getStatus(t, 'ultmark', a.id)).toBeUndefined(); expect(w.game.vitals(a).ultOn?.seg).toBe(0);
  expect(w.game.vitals(b).ultOn?.seg).toBe(3);
  w.game.drop(room.conns[1]); expect(getStatus(t, 'ultmark')).toBeUndefined();
  const back = w.game.join(new FakeConn('back'), { c: 'join', pid: b.pid, name: b.name, look: b.save.look })!;
  expect(w.game.vitals(back).ultOn).toBeUndefined();
});
it('旁人九刃的格数随完整外观和移动快照增加、归零，本人的格数不变', () => {
  const { w, b, ps: [a, watcher], hit, run, cast } = pair('leafox');
  const t = svc.spawnRaider(w, 'T', 50, a.x, a.z + 3);
  const conn = b.conns[1];
  let small = 0;
  // 首次交战和举刃无敌会改变完整外观，同帧不重复发移动包。
  for (let i = 1; i <= 10; i++) {
    conn.clear();
    if (i === 10) expect(cast(a)).toBe(true); else hit(a, t);
    run(.31);
    const snap = conn.of('snap').flatMap(m => m.u).filter(u => u[0] === a.id);
    const full = conn.of('ents').flatMap(m => m.upd ?? []).filter(e => e.id === a.id);
    const values = [...snap.map(u => u[7]), ...full.map(e => e.ultOn?.seg)];
    expect(values.length).toBeGreaterThan(0);
    expect(new Set(values)).toEqual(new Set([i % 10]));
    expect(w.game.vitals(watcher).ultOn?.seg).toBe(0);
    small += snap.length;
  }
  expect(small).toBeGreaterThan(0);
});
it('钉在同一夺宝者身后的剑分别收回，格数、剑位与伤害各算各的', () => {
  const { w, ps: [a, b], run, cast, hit } = pair('swordspirit');
  const t = svc.spawnRaider(w, 'T', 50, a.x, a.z + 3);
  for (let i = 0; i < 6; i++) { hit(a, t); if (i < 3) hit(b, t); run(.31); }
  const g = w.game.vitals(b).ultOn!;
  expect(g.pins).toHaveLength(1); expect(a.ultOn?.pins).toHaveLength(2); expect(a.ultOn?.pins?.map(x => x.id)).not.toContain(g.pins[0].id);
  const hp = t.hp; expect(cast(a)).toBe(true); expect(t.hp).toBeLessThan(hp); expect(w.game.vitals(b).ultOn).toEqual(g);
  const left = t.hp; expect(cast(b)).toBe(true); expect(t.hp).toBeLessThan(left);
});
for (const ms of [0, 50, 120, 200, 320]) it('移动预测回包延迟 ' + ms + ' 毫秒，踏空、滑翔、横冲与连闪不校正', () => {
  const { w, p, b, x, z } = lab(2, 11);
  const aim = { x, y: p.y, z: z + 5, rot: 0, pitch: 0 };
  for (const form of ['boots', 'wings'] as const) for (const jump of [true, false]) {
    const body = new Body(w.terrain, w.cols), it = { ...still(), stepOn: true, airStep: true, jumpHeld: true };
    p.x = x; p.z = z; p.y = w.ground(x, z); p.impulseUntil = 0; p.cds = {}; p.stamina = 100;
    resetMove(p); body.set(x, p.y, z); b.conn.clear();
    uc(p).wing = { form, slot: 'wing', el: 'wind', total: 10, until: w.time + 10, order: 0 };
    const due: { t: number; m: Extract<SMsg, { m: 'impulse' }> }[] = [];
    if (jump) body.pressJump(); else expect(dodge(w, p, 0)).toBe(true);
    let glide = false, top = 0;
    for (let i = 0; i < 100; i++) {
      while (due.length && due[0].t <= i) { const { m } = due.shift()!; body.impulse(m.kind, m.x, m.y, m.z, m.time, m.glide, m.hop); }
      if (jump && i === 16) body.pressJump();
      body.update(.05, it); glide ||= body.gliding; top = Math.max(top, body.y - w.ground(x, z));
      onMove(w, p, { x: body.x, y: body.y, z: body.z, rot: 0, a: body.anim, seq: p.lastSeq + 1, jump: body.jumped ? aim : undefined });
      b.run(.05); tickMove(w, p, .05);
      for (const m of b.conn.of('impulse')) due.push({ t: i + 1 + Math.ceil(ms / 50), m });
      expect(b.conn.of('move').filter(m => m.why === 'correct'), form + i).toHaveLength(0); b.conn.clear();
    }
    if (jump) { expect(top).toBeGreaterThan(3); if (form === 'wings') expect(glide).toBe(true); }
    else expect(p.z - z).toBeGreaterThan(8);
  }
});
it('高跃不给水平预算，连闪不放开高度与横向速度，不许跨越岛缘', () => {
  const { p, w } = lab(2, 7); p.impulseUntil = 0;
  const r = rims(w.terrain, 1, 2)[0]; p.x = r.x; p.z = r.z; p.y = w.ground(r.x, r.z); resetMove(p);
  const y = p.y, move = (x: number, h: number, z: number) => onMove(w, p, { x, y: h, z, rot: 0, a: 'jump', seq: p.lastSeq + 1, jump: p.aim });
  uc(p).wing = { form: 'boots', slot: 'wing', el: 'wind', total: 10, until: w.time + 10, order: 0 };
  move(p.x, p.y + .5, p.z); expect(uc(p).boost).toBeDefined();
  move(p.x + 19, y + 1, p.z); expect(p.x).toBe(r.x);
  move(p.x + 5 * r.ux, y + 1, p.z + 5 * r.uz); expect(p.z).toBe(r.z);
  expect(dodge(w, p, 0)).toBe(true); move(p.x, y + 20, p.z); expect(p.y).toBe(y + .5);
  move(p.x - 20, p.y, p.z); expect(p.x).toBe(r.x);
});

it('走出同步半径但还没移出视野，旁人仍能看到玩家停在哪', () => {
  const { b, run, ps: [a, viewer] } = lab(2, 11), c = b.conns[1];
  run(.2); c.clear();
  a.x = viewer.x + VIEW_UNIT + 10; a.z = viewer.z; run(.2);
  const pos = c.of('snap').flatMap(m => m.u).find(u => u[0] === a.id);
  expect(pos?.[1]).toBeCloseTo(a.x, 1);
  a.x = viewer.x + VIEW_UNIT + 16; run(.6);
  expect(c.of('ents').flatMap(m => m.del ?? [])).toContain(a.id);
  c.clear(); a.x = viewer.x + VIEW_UNIT + 10; run(.6);
  expect(c.of('ents').flatMap(m => m.add ?? []).some(e => e.id === a.id)).toBe(false);
});
