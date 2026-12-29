import { expect, it } from 'vitest';
import { SimHost, type HostOut } from '../src/client/net/host';
import { trialGame } from '../src/client/net/trial';
import { getSpecies } from '../src/shared/data';
import { playerBase } from '../src/shared/formulas';
import { armId, garbOf, tierAt } from '../src/shared/wear';
import { Game, newSave } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { validCmd } from '../src/sim/validate';
import { FakeConn } from './helpers';

const join = { c: 'join', pid: 'solo', name: '灵师', look: { hue: 80, skin: 1, robe: 0, hair: 2 } } as const;
function start() {
  const g = trialGame(), conn = new FakeConn('local'), p = g.join(conn, join)!, w = g.worldOf(p);
  return { g, p, w, conn, run(n: number) { for (let i = 0; i < n; i++) g.tick(); } };
}
it('试玩落在青岚界出生点，装备、灵阵、坐骑和备用灵兽齐备', () => {
  const { p, w, g, conn, run } = start(), s = p.save, t = tierAt(20), spawn = w.terrain.pois.find(x => x.kind === 'spawn')!;
  expect(s.world).toBe('verdant'); expect(w.weather).toBe('clear'); expect(g.save.time).toBeCloseTo(0.42);
  expect(Math.hypot(p.x - spawn.x, p.z - spawn.z)).toBeLessThan(5);
  expect(s.look.hue).toBe(80); expect(p.lv).toBe(20); expect(p.hp).toBe(p.stats.maxHp); expect(p.sp).toBe(playerBase(20).sp * (1 + (p.stats.mods.sp ?? 0)));
  expect(s.wear).toEqual({ ...garbOf(t), hand: armId('sword', t) });
  for (const k of ['spear', 'bow', 'hammer'] as const) expect(s.bag.some(i => i?.id === armId(k, t))).toBe(true);
  expect(s.beasts.every(b => b.lv === 20)).toBe(true); expect(new Set(s.beasts.map(b => b.sp)).size).toBe(20);
  expect(new Set(s.beasts.slice(5).map(b => getSpecies(b.sp)!.element)).size).toBeGreaterThanOrEqual(6);
  for (const k of ['weapon', 'wing', 'armor', 'relic', 'core'] as const) {
    expect(svc.slotUnlocked(p, k)).toBe(true); const b = s.beasts.find(i => i.uid === s.presets[0][k]); expect(b).toBeDefined();
    if (k === 'armor') expect(b!.sp).toBe('leafox');
  }
  g.handle(conn, { c: 'ride', on: true }); run(15); expect(p.ride?.sp).toBe('skyqilin');
});
it('开局就能变身，结束约三秒再满，附近的野兽会补回', () => {
  const { p, w, g, conn, run } = start();
  const near = () => [...w.units.values()].filter(b => b.kind === 'beast' && b.mode === 'wild' && b.lv === 16 && Math.hypot(b.x - p.x, b.z - p.z) <= 30);
  expect(near()).toHaveLength(3); const old = near()[0]; w.remove(old);
  const cast = () => g.handle(conn, { c: 'cast', key: 'ult', aim: { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 } });
  expect(p.ult).toBe(100); cast(); expect(p.ultOn).toBeTruthy(); expect(p.ult).toBe(0);
  run(120); expect(near()).toHaveLength(3); expect(near()).not.toContain(old);
  for (let i = 0; p.ultOn && i < 500; i++) g.tick();
  expect(p.ultOn).toBeUndefined(); run(56); expect(p.ult).toBeLessThan(100); run(6); expect(p.ult).toBe(100);
  cast(); expect(p.ultOn).toBeTruthy();
});
it('试玩宿主手动保存与关闭均不向浏览器写档，普通单机仍能保存', () => {
  for (const save of [null, newSave('local', '本地', 42)]) {
    const out: HostOut[] = [], host = new SimHost(o => out.push(o));
    host.recv({ t: 'start', save }); host.recv({ t: 'cmd', c: join }); host.recv({ t: 'cmd', c: { c: 'save' } }); host.recv({ t: 'stop' });
    expect(out.filter(o => o.t === 'err')).toEqual([]); expect(out.some(o => o.t === 'save')).toBe(!!save);
  }
});
it('联机同名世界和客户端附加字段都不能开启试玩', () => {
  expect(validCmd({ c: 'trial' })).toBe(false);
  const g = new Game(newSave('trial', '试玩变身', 42), { solo: false }), conn = new FakeConn('remote'); conn.remote = true;
  const cmd = { ...join, trial: true }; g.handle(conn, cmd);
  const p = g.players.get(join.pid)!; for (let i = 0; i < 80; i++) g.tick();
  expect(p.lv).toBe(1); expect(p.save.beasts).toHaveLength(0); expect(p.ult).toBe(0); expect(g.systems.some(s => s.id === 'trial')).toBe(false);
});
