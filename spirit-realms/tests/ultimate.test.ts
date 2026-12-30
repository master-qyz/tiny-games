import { expect, it } from 'vitest';
import { switchStyle, trialGame } from '../src/client/net/trial';
import { ULT_STYLES as R, styleOf } from '../src/shared/data/ult-styles';
import { ACTIVE_SLOTS } from '../src/shared/types';
import { damage } from '../src/shared/formulas';
import { svc } from '../src/sim/services';
import { cs, uc } from '../src/sim/combat/state';
import { applyStatus, getStatus } from '../src/sim/combat/status';
import { deal, makeCtx } from '../src/sim/combat/damage';
import { endUlt } from '../src/sim/combat/player';
import { wave } from '../src/sim/combat/ultimate';
import { followJump } from '../src/sim/combat/follow';
import { push } from '../src/sim/combat/motion';
import { FakeConn } from './helpers';
import { lab } from './lab';

function arena(armor = 'leafox', solo = true) {
  const L = lab(solo ? 1 : 2), { p, w, run } = L;
  p.save.lv = 20;
  for (const [key, sp] of Object.entries({ weapon: 'cindercub', armor, wing: 'starbeetle', relic: 'frostowl' })) {
    if (!sp) continue;
    const b = svc.newInst(sp, 20, { shiny: false, traits: [] });
    p.save.beasts.push(b); p.save.presets[0][key as 'armor'] = b.uid;
  }
  svc.recompile(p); p.hp = p.stats.maxHp; p.sp = 500; p.ult = 100;
  const aim = { x: p.x, y: p.y + .7, z: p.z + 6, rot: 0, pitch: 0 };
  const ult = () => svc.castSkill(w, p, 'ult', aim);
  expect(ult()).toBe(true); run(2);
  const enemy = (x = 0, z = 4) => L.dummy(x, z, { sp: 'pebblehog', hp: 1e7 });
  const t = enemy();
  const hit = (u = t, ctx = makeCtx(p, 'wood', { key: 'basic', batch: {} })) => deal(w, u, 1, { src: p, ctx });
  const fill = (n: number) => { for (let i = 0; i < n; i++) { hit(); run(.3); } };
  return { ...L, aim, t, hit, fill, enemy, ult, v: () => w.game.vitals(p) };
}
it('狐每次施放只计两格，分拍充能，举刃无敌、正前方一击，能再攒再放', () => {
  const { p, w, t, hit, fill, run, v, ult, enemy, fx } = arena(), out = enemy(4), o = p.ultOn;
  const sk = makeCtx(p, 'fire', { key: 'weapon' });
  expect(ult()).toBe(false); hit(t, sk); hit(t, sk); hit(); run(.25);
  expect(v().ultOn?.seg).toBe(1); run(.35); expect(v().ultOn?.seg).toBe(2);
  for (const n of [7, 9]) {
    fill(n); expect(v().ultOn?.seg).toBe(9);
    const hp = t.hp, outside = out.hp;
    expect(ult()).toBe(true); expect(ult()).toBe(false); expect(v().ultOn?.seg).toBe(0);
    run(.3); expect(t.hp).toBe(hp); expect(deal(w, p, 12)).toBe(0); run(.05);
    expect(hp - t.hp).toBeCloseTo(damage(p.stats.atk, R.nine.power, 10, 1)); expect(out.hp).toBe(outside);
    expect(p.ultOn).toBe(o);
  }
  expect(fx.filter(e => e.f === 'ultburst')).toHaveLength(2);
});
it('雷印逐敌封顶、三印起爆，按实际总数结算并清印，超时消失', () => {
  const { p, w, hit, run, t, enemy, v, ult } = arena('skyqilin'), b = enemy(2);
  hit(); hit(); expect(ult()).toBe(false); hit(); expect(ult()).toBe(true);
  for (let i = 0; i < 7; i++) { hit(); hit(b); }
  expect(v().ultOn?.seg).toBe(9); expect(getStatus(b, 'ultmark')?.stack).toBe(5);
  const hp = t.hp; expect(ult()).toBe(true); expect(hp - t.hp).toBeCloseTo(damage(p.stats.atk, 5 * .55 * 1.15, 10, 1));
  expect(getStatus(b, 'ultmark')).toBeUndefined(); expect(v().ultOn?.seg).toBe(0);
  hit(); run(3); hit(); run(10); expect(v().ultOn?.seg).toBe(2); run(2.15); expect(v().ultOn?.seg).toBe(0);
  hit(); endUlt(w, p); expect(getStatus(t, 'ultmark')).toBeUndefined();
});
it('三格钉一剑，走位改变命中名单，三剑叠切，收剑后仍在变身', () => {
  const { p, t, fill, ult, v, enemy, fx } = arena('swordspirit'), b = enemy(0, 2);
  fill(2); expect(ult()).toBe(false); fill(1); expect(v().ultOn?.pins[0].z).toBeCloseTo(t.z + 2);
  fill(7); expect(fx.filter(e => e.f === 'ultpin')).toHaveLength(3); expect(v().ultOn?.cuts).toHaveLength(2);
  p.z += 8; expect(v().ultOn?.cuts).toHaveLength(0); p.z -= 8;
  const hp = b.hp; expect(ult()).toBe(true); expect(hp - b.hp).toBeCloseTo(damage(p.stats.atk, R.recall.power * 4.05, 10, 1));
  expect(v().ultOn).toMatchObject({ seg: 0, pins: [] }); fill(3); expect(ult()).toBe(true);
});
it('光浪最多伤三敌，不附着、不充能、不续时', () => {
  const { p, w, enemy, t, fx, v } = arena(), group = [t, enemy(0, 5), enemy(0, 6), enemy(0, 7)];
  const added = p.ultOn!.added;
  wave(w, p, 0, 0);
  expect(group.filter(u => u.hp < 1e7)).toHaveLength(3); expect(group.every(u => !Object.keys(u.gauges).length)).toBe(true);
  expect(fx.some(e => e.f === 'ultwave')).toBe(true); expect(p.ultOn?.added).toBe(added); expect(v().ultOn?.seg).toBe(0);
});
it('普攻按实际时间减半秒，击杀两秒限一次，返还、刷新也守住同招间隔', () => {
  const { w, p, aim, v, hit, run, enemy } = arena();
  for (const k of ACTIVE_SLOTS) p.cds[k] = 11;
  hit(); hit(); for (const k of ACTIVE_SLOTS) expect(v().cd[k]?.[0]).toBe(4.5);
  run(.3); hit(); expect(v().cd.relic?.[0]).toBe(3.7);
  const kill = () => deal(w, enemy(3), 2e7, { src: p });
  kill(); for (const k of ACTIVE_SLOTS) expect(v().cd[k]).toBeUndefined();
  expect(svc.castSkill(w, p, 'relic', aim)).toBe(true); kill(); expect(v().cd.relic![0]).toBeGreaterThan(3);
  run(2); kill(); expect(v().cd.relic![0]).toBe(.5);
  expect(svc.castSkill(w, p, 'relic', aim)).toBe(false);
  run(.5); expect(svc.castSkill(w, p, 'relic', aim)).toBe(true);
});
it('重放只替换同招整批召唤与领域', () => {
  const { w, p, aim, run } = arena(), st = cs(w);
  const skill = p.compiled.skills.relic!;
  skill.ops = [
    { op: 'summon', kind: 'spirit', count: 3, ops: [], reach: 4, dur: 14, interval: 1 },
    { op: 'zone', radius: 3, dur: 12, tick: 1, payload: { power: 0 } },
  ];
  const cast = () => { delete p.cds.relic; expect(svc.castSkill(w, p, 'relic', aim)).toBe(true); };
  cast(); const ids = [...st.summons]; expect(ids).toHaveLength(3);
  run(2.6); cast(); expect(st.summons).toHaveLength(3); expect(st.summons.some(id => ids.includes(id))).toBe(false);
  expect(st.zones.filter(z => z.ctx.skillId === 'frostowl.relic')).toHaveLength(1);
});
it('遁甲全程在身，跳跃限频，攻击不收，减伤抗推仍会受控', () => {
  const { p, t, w, aim, v, b, run } = arena();
  expect(v().forms?.wing?.form).toBe('wings'); expect(v().forms?.armor).toBeDefined();
  b.conn.clear(); followJump(w, p, aim); followJump(w, p, aim); run(.8); followJump(w, p, aim); run(.05);
  expect(b.conn.of('impulse').filter(x => x.kind === 'boost')).toHaveLength(2);
  expect(svc.basicAttack(w, p, aim)).toBe(true); run(.4); expect(v().forms?.wing).toBeDefined();
  expect(deal(w, p, 100, { src: t })).toBe(75); push(w, p, 4, 0);
  expect(b.conn.of('impulse').some(x => x.kind === 'knock')).toBe(false);
  applyStatus(w, p, { id: 'stun', dur: 2 }, t); expect(getStatus(p, 'stun')?.left).toBeCloseTo(.6);
  run(.1); expect(svc.basicAttack(w, p, aim)).toBe(false);
  run(.6); expect(v().forms?.wing).toBeDefined(); expect(v().forms?.armor).toBeDefined();
});
it('甲位空取领头，普通世界和联机均有绝技、减伤与光浪', () => {
  const { p } = arena(''); expect(p.ultOn?.style).toBe(styleOf(p.ultOn?.sp));
  for (const solo of [false, true]) {
    const { p, w, v, aim, fx, run } = arena('leafox', solo);
    expect(v().ultOn?.style).toBe('nine'); expect(uc(p).art).toBeDefined();
    expect(deal(w, p, 100)).toBe(75); svc.basicAttack(w, p, aim); run(.5);
    expect(fx.some(e => e.f === 'ultwave')).toBe(true);
  }
});
it('试玩轮换甲位不重复上阵，变身中先退出并清空剑、印、冷却', () => {
  const g = trialGame(), c = new FakeConn('local');
  const p = g.join(c, { c: 'join', pid: 'solo', name: '灵师', look: { hue: 0, hair: 0, skin: 0, robe: 0 } })!, w = g.worldOf(p);
  for (const sp of ['skyqilin', 'swordspirit', 'pebblehog', 'mossbun', 'dewmoth', 'verdantstag', 'pearlclam', 'inkoct', 'leafox']) {
    expect(svc.castSkill(w, p, 'ult', p.aim)).toBe(true); p.cds.wing = 10; switchStyle(g);
    expect(p.compiled.skills.armor?.species).toBe(sp); expect(p.ult).toBe(100); expect(p.ultOn).toBeUndefined(); expect(p.cds).toEqual({});
    const ids = Object.values(p.save.presets[0]); expect(new Set(ids).size).toBe(ids.length);
  }
});

it('倒地清雷印，换阵取消在途的光浪和已钉的剑', async () => {
  const { commit } = await import('../src/sim/systems/ai/loadout');
  const a = arena('skyqilin');
  a.hit(); expect(getStatus(a.t, 'ultmark')).toBeDefined();
  svc.downPlayer(a.w, a.p, null); a.run(.1);
  expect(a.v().ultOn).toBeUndefined(); expect(uc(a.p).art).toBeUndefined();
  expect(getStatus(a.t, 'ultmark')).toBeUndefined();
  const b = arena('swordspirit');
  b.fill(3); expect(b.v().ultOn?.pins).toHaveLength(1);
  wave(b.w, b.p, 0, .12);
  const lo = b.p.save.presets[0], old = { ...lo };
  [lo.armor, lo.weapon] = [lo.weapon, lo.armor]; commit(b.p, b.w, old, false); b.run(.3);
  expect(b.v().ultOn).toBeUndefined(); expect(uc(b.p).art).toBeUndefined();
  expect(b.fx.some(e => e.f === 'ultwave')).toBe(false);
});

it('试玩能从九式直接选择，首次说明，重复选择不重置战斗', () => {
  const g = trialGame(), c = new FakeConn('local');
  const p = g.join(c, { c: 'join', pid: 'solo', name: '灵师', look: { hue: 0, hair: 0, skin: 0, robe: 0 } })!;
  for (const k of ['shadow','beat','field','pack','bloom','brace','recall','mark','nine'] as const) {
    switchStyle(g, k); expect(styleOf(p.compiled.skills.armor?.species)).toBe(k);
    p.ult = 1; switchStyle(g, k); expect(p.ult).toBe(1);
  }
  switchStyle(g, 'beat'); g.tick();
  expect(c.of('toast').filter(q => q.text.includes('踏鼓三连'))).toHaveLength(1);
});
