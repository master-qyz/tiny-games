import { describe, expect, it } from 'vitest';
import { DT, MORPH, RISE } from '../src/shared/constants';
import { deal, makeCtx } from '../src/sim/combat/damage';
import { svc } from '../src/sim/services';
import { lab } from './lab';

describe('变身续时', () => {
  const L = lab(2, 11), { w, p } = L, rule = MORPH.extend;
  function start(tech = false) {
    L.clear(); p.ultOn = undefined; L.run(2); w.game.save.tech = tech ? ['tech_core'] : []; p.save.lv = 30; p.save.beasts = [];
    for (const [k, sp] of [['weapon', 'leafox'], ['wing', 'galehawk']] as const) {
      p.save.beasts.push(Object.assign(svc.newInst(sp, 30), { uid: k })); p.save.presets[0][k] = k;
    }
    svc.recompile(p); p.ult = 100;
    expect(svc.castSkill(w, p, 'ult', { x: p.x, y: p.y, z: p.z + 4, rot: 0, pitch: 0 })).toBe(true);
    L.run(RISE.land + DT); return p.ultOn!;
  }
  const foe = (hp = 1e8) => L.dummy(0, 2, { sp: 'mossbun', hp });
  const basic = () => makeCtx(p, 'wood', { key: 'basic' });
  it('基础与科技封顶，快照只给本人，连击用滚动一秒，换世界也不刷新额度', () => {
    const o = start(true); expect(o.base).toBe(24); L.run(.1); const d = foe();
    const strike = () => deal(w, d, 1, { src: p, ctx: basic() });
    strike(); expect(o.left).toBe(o.base); expect(o.added).toBeCloseTo(.1);
    L.run(.6); strike(); expect(o.added).toBeCloseTo(.45);
    w.game.bus.emit('leaveWorld', { p, w }); L.run(.35); strike(); expect(o.added).toBeCloseTo(.7);
    L.run(DT); strike(); expect(o.added).toBeCloseTo(.8);
    expect(w.game.vitals(p)).toMatchObject({ ultBase: 24, ultAdded: .8, ultLeft: 23.7 }); expect(w.game.vitals(L.ps[1]).ultAdded).toBeUndefined();
  });
  it('幻技与合体技跨目标、延时、持续多段，首次有效命中才占一次', () => {
    const o = start(); L.run(4); const a = foe(), b = foe();
    for (const [i, key] of (['weapon', 'combo'] as const).entries()) {
      const ctx = makeCtx(p, 'fire', { key });
      deal(w, L.dummy(0, 2), 1, { src: p, ctx }); expect(o.added).toBeCloseTo(i * rule.limit);
      deal(w, a, 1, { src: p, ctx: { ...ctx } }); deal(w, b, 1, { src: p, ctx });
      L.run(1.1); deal(w, b, 1, { src: p, ctx: { ...ctx, nested: true } }); expect(o.added).toBeCloseTo((i + 1) * rule.limit);
    }
    L.cast([{ op: 'zone', radius: 4, dur: 2, tick: .2, payload: { power: 1 } }]); L.run(2.1);
    expect(a.hp).toBeLessThan(1e8 - 10); expect(o.added).toBeCloseTo(3 * rule.limit);
  });
  it('木桩、友军、无敌、零伤害、持续跳伤、召唤物、反伤和触发器不续', () => {
    const o = start(); L.run(4); const a = foe(), ctx = basic();
    deal(w, L.dummy(0, 2), 1e6, { src: p, ctx }); deal(w, L.ps[1], 1, { src: p, ctx });
    deal(w, a, 0, { src: p, ctx }); deal(w, a, 1, { src: p, ctx, dot: true }); deal(w, a, 1, { src: p, ctx, echo: true });
    deal(w, a, 1, { src: p, ctx: makeCtx(p, 'fire', { key: 'proc' }) });
    L.cast([{ op: 'zone', radius: 4, dur: 2, tick: .2, payload: { power: 1 } }, { op: 'summon', kind: 'totem', count: 1, dur: 2, interval: .4, reach: 8, ops: [{ op: 'nova', radius: 5, payload: { power: 1 } }] }], { key: 'basic' });
    L.run(2.1); expect(a.hp).toBeLessThan(1e8 - 10); svc.applyStatus(w, a, { id: 'invuln', dur: 2 }, a);
    expect(deal(w, a, 1, { src: p, ctx })).toBe(0); expect(o.added).toBe(0);
  });
  it('击倒不占命中额度，复生不算击倒，首领只奖五秒，属性与倒计时同步', () => {
    const o = start(); L.run(10); const a = foe(1), b = foe(1), c = foe(1); b.mode = 'boss';
    svc.applyStatus(w, c, { id: 'rebirth', dur: 3, power: .5 }, c);
    for (const d of [c, a, b]) deal(w, d, 2, { src: p, ctx: basic() });
    expect(c.hp).toBeGreaterThan(0); expect(o.added).toBeCloseTo(7.7); L.run(11);
    expect(p.buffs.find(b => b.id === 'ult')?.left).toBeCloseTo(o.left); expect(o.left).toBeCloseTo(6.7);
  });
  it('持续击倒到总长六十秒后不再增加，下次变身重新算', () => {
    const o = start(); expect(o.base).toBe(20);
    for (let i = 0; i < 45; i++) { L.run(1); deal(w, foe(1), 2, { src: p, ctx: basic() }); }
    expect(o.added).toBeCloseTo(40); expect(o.left).toBeCloseTo(15); L.run(15 - DT); expect(p.ultOn).toBe(o); L.run(DT); expect(p.ultOn).toBeUndefined();
    expect(start().added).toBe(0);
  });
});
