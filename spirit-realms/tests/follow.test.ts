import { expect, it, vi } from 'vitest';
import { trialGame, TRIAL_FOLLOW } from '../src/client/net/trial';
import { Body } from '../src/client/input/body';
import { ACTIVE_SLOTS, type ActiveSlot } from '../src/shared/types';
import { DODGE_COST, PLAYER } from '../src/shared/constants';
import { armId } from '../src/shared/wear';
import { DODGE_IFRAME } from '../src/sim/combat/player';
import { ready } from '../src/sim/combat/follow';
import { uc } from '../src/sim/combat/state';
import { svc } from '../src/sim/services';
import { boot, FakeConn } from './helpers';

function start(classic = false) {
  const g = trialGame(), c = new FakeConn('local'), p = g.join(c, { c: 'join', pid: 'solo', name: '灵师', look: { hue: 80, skin: 1, robe: 0, hair: 2 } })!, w = g.worldOf(p);
  // 两秒三选一仍是没有配置遁甲分型的世界规则，单独保留回归用例。
  if (classic) w.follow = { ...TRIAL_FOLLOW, forms: undefined };
  const aim = { x: p.x, y: p.y + 0.8, z: p.z + 2, rot: 0, pitch: 0 };
  const run = (n: number) => { for (let i = 0; i < n; i++) g.tick(); };
  const cast = (key: ActiveSlot | 'ult') => g.handle(c, { c: 'cast', key, aim });
  const attack = () => g.handle(c, { c: 'attack', aim });
  const dodge = () => g.handle(c, { c: 'dodge', rot: 0 });
  const move = (up: boolean) => g.handle(c, { c: 'move', x: p.x, y: w.ground(p.x, p.z) + (up ? 0.45 : 0), z: p.z, rot: 0, seq: p.lastSeq + 1, a: up ? 'jump' : 'idle', jump: up ? aim : undefined });
  return { g, p, w, c, run, cast, attack, dodge, move, hint: () => g.vitals(p).follow };
}
for (const key of ACTIVE_SLOTS) for (const action of ['attack', 'jump', 'dodge'] as const) {
  it(key + ' → ' + action + ' 放空也能接，三选一', () => {
    const { p, w, c, cast, attack, dodge, move, run, hint } = start(key === 'wing' || key === 'armor');
    const z0 = p.z; cast(key); expect(hint()).toMatchObject({ slot: key, left: 2 }); run(4);
    if (action === 'attack') { attack(); expect(p.comboStep).toBe(1); dodge(); }
    if (action === 'jump') {
      move(true); run(1); expect(p.moveAnim).toBe('jump'); expect(p.airborne).toBeGreaterThan(0);
      if (key === 'wing' || key === 'relic') expect(c.of('impulse').some(i => i.kind === 'boost' && i.y > PLAYER.jump)).toBe(true);
      else { expect(uc(p).landing).toBeDefined(); move(false); expect(uc(p).landing).toBeUndefined(); }
      attack();
    }
    if (action === 'dodge') {
      const before = p.stamina; dodge(); expect(before - p.stamina).toBe(DODGE_COST); expect(uc(p).dash?.dist).toBeGreaterThanOrEqual(PLAYER.dodgeDist);
      expect(p.statuses.find(s => s.id === 'invuln')?.left).toBeCloseTo(DODGE_IFRAME);
      if (key === 'wing' || key === 'relic') expect([...w.units.values()].some(u => u.kind === 'summon' && u.taunt && u.owner === p.id)).toBe(true);
      attack();
    }
    expect(hint()?.used).toBe(action); run(10); expect(hint()).toBeUndefined();
    if (key === 'wing' && action === 'dodge') expect(p.z - z0).toBeGreaterThan(PLAYER.dodgeDist + 3);
    const events = c.of('fx').flatMap(m => m.e).filter(e => e.f === 'follow' && e.stage !== 'impact');
    expect(events.length).toBeGreaterThan(0); expect(events.every(e => e.f === 'follow' && e.action === action && e.slot === key)).toBe(true);
  });
}
it('两秒到期，失败不刷新，新招覆盖，变身清空', () => {
  const { cast, run, hint, attack } = start(true);
  cast('armor'); run(20); cast('armor'); expect(hint()?.left).toBeCloseTo(1);
  cast('weapon'); expect(hint()?.slot).toBe('weapon'); run(39); expect(hint()?.left).toBeCloseTo(0.05);
  run(1); attack(); expect(hint()).toBeUndefined(); cast('relic'); expect(hint()).toBeDefined(); cast('ult'); expect(hint()).toBeUndefined();
});
it('普通单机与联机都不开，联机连误配的表也不认', () => {
  for (const n of [1, 2]) {
    const { w, p, game } = boot(n); if (n === 2) w().follow = TRIAL_FOLLOW;
    ready(w(), p, 'armor', 'wood'); expect(game.vitals(p).follow).toBeUndefined(); expect(uc(p).follow).toBeUndefined();
  }
});
it('高跃不截断水平速度，松手也能滑翔', () => {
  const { p, w } = start(), b = new Body(w.terrain, w.cols), input = { mx: 0, mz: 1, mul: 1, jumpHeld: false, breath: true, feather: false, run: true };
  b.set(p.x, p.y, p.z); b.pressJump(); b.update(0.05, input); expect(b.jumped).toBe(true);
  const vz = b.vz; b.impulse('boost', 0, 14, 0, 0, 1.9); expect(b.vz).toBe(vz);
  for (let i = 0; i < 16; i++) b.update(0.05, input);
  expect(b.gliding).toBe(true); expect(b.y - p.y).toBeGreaterThan(3);
});
it('普攻漏掉的敌人最多补三个，每个一次，仅首个反应，反应也不误采或播种', () => {
  const { w, p, g, attack, run } = start(), ids: number[] = [], reactions: string[] = [];
  for (let i = 0; i < 5; i++) { const t = svc.spawnBeast(w, 'pebblehog', 16, p.x + i - 2, p.z - 2); t.gauges.fire = 1; }
  const work = vi.spyOn(svc, 'worldHit'), sow = vi.spyOn(svc, 'sowArea');
  try {
    g.bus.on('damage', ({ ctx, tgt }) => { if (ctx?.follow && ctx.key === 'basic') ids.push(tgt.id); });
    g.bus.on('reaction', ({ ctx, id }) => { if (ctx?.follow) reactions.push(id); });
    ready(w, p, 'armor', 'wood'); attack(); run(14);
    expect(ids.length).toBe(3); expect(new Set(ids).size).toBe(3); expect(reactions).toEqual(['burn']);
    expect(work.mock.calls.filter(a => a.some(v => typeof v === 'object' && v && 'follow' in v && v.follow === true))).toHaveLength(0);
    expect(sow).not.toHaveBeenCalled();
  } finally { work.mockRestore(); sow.mockRestore(); }
});
it('第三箭蓄力前即消费，原箭与追加共享一次续时，第四箭照常', () => {
  const { w, p, attack, run, cast, hint } = start(); p.save.wear!.hand = armId('bow', 2); svc.recompile(p); cast('ult'); run(52);
  svc.spawnBeast(w, 'pebblehog', 16, p.x, p.z + 2);
  p.comboStep = 2; p.comboAt = w.time; const before = p.ultOn!.added;
  ready(w, p, 'weapon', 'fire'); attack(); expect(hint()?.used).toBe('attack'); expect(p.comboStep).toBe(3);
  run(4); expect(p.ultOn!.added).toBe(before); run(14); expect(p.ultOn!.added - before).toBeCloseTo(0.35);
  attack(); expect(p.comboStep).toBe(0);
});

for (const hand of ['sword', 'hammer', 'bow'] as const) it(hand + ' 四种接攻沿用连段，按兵器分招', () => {
  const { w, p, c, run, attack } = start(); p.save.wear!.hand = armId(hand, 2); svc.recompile(p);
  for (const key of ACTIVE_SLOTS) {
    c.clear(); ready(w, p, key, 'wood'); attack(); run(30);
    const events = c.of('fx').flatMap(m => m.e);
    expect(events.some(e => e.f === 'follow' && e.stage === 'strike' && e.slot === key && e.hand === hand)).toBe(true);
    expect(events.filter(e => e.f === 'cast' && e.src === p.id && e.key === 'attack')).toHaveLength(1);
  }
});
it('冲刺停稳才计时，盾挡伤扩大反震，换界清空', () => {
  const { g, w, p, c, run, cast, hint, attack } = start(true);
  p.save.presets[0].wing = p.save.beasts.find(i => i.sp === 'sandviper')!.uid; svc.recompile(p);
  cast('wing'); expect(hint()).toBeUndefined(); run(6); expect(hint()?.left).toBeCloseTo(2);
  run(6); cast('armor'); expect(p.shield).toBeGreaterThan(0); svc.hurt(w, p, 20); run(4); attack(); run(2);
  expect(c.of('fx').some(m => m.e.some(e => e.f === 'follow' && e.slot === 'armor' && e.reach === 7))).toBe(true);
  cast('relic'); expect(hint()).toBeDefined(); g.bus.emit('leaveWorld', { p, w }); expect(hint()).toBeUndefined();
});
it('试玩六只分成两群，打空闪避仍留在原地引怪，器到时爆开', () => {
  const { w, p, c, run, cast, dodge } = start();
  const near = [...w.units.values()].filter(t => t.kind === 'beast' && t.mode === 'wild' && [16, 17].includes(t.lv) && Math.hypot(t.x - p.x, t.z - p.z) <= 30);
  expect(near).toHaveLength(6); expect(near.filter(t => t.z - p.z < 18)).toHaveLength(3);
  const z = p.z; cast('relic'); dodge(); run(31);
  expect(c.of('fx').some(m => m.e.some(e => e.f === 'follow' && e.action === 'dodge' && e.slot === 'relic' && e.stage === 'strike' && e.z === z))).toBe(true);
});
