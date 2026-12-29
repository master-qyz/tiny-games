import { expect, it } from 'vitest';
import { svc } from '../src/sim/services';
import { Body } from '../src/client/input/body';
import { trialGame, TRIAL_FOLLOW } from '../src/client/net/trial';
import { DODGE_COST, PLAYER } from '../src/shared/constants';
import { SPECIES } from '../src/shared/data';
import { FORMS } from '../src/shared/data/forms';
import type { ActiveSlot } from '../src/shared/types';
import { beginForm } from '../src/sim/combat/stance';
import { makeCtx } from '../src/sim/combat/damage';
import { addShield, applyStatus, soak } from '../src/sim/combat/status';
import { uc } from '../src/sim/combat/state';
import { DODGE_IFRAME, endUlt } from '../src/sim/combat/player';
import { boot, FakeConn } from './helpers';
import { rims, Walker } from './walker';

function stage(slot: ActiveSlot = 'wing', sp?: string) {
  const g = trialGame(), c = new FakeConn('local'), p = g.join(c, { c: 'join', pid: 'solo', name: '灵师', look: { hue: 80, skin: 1, robe: 0, hair: 2 } })!, w = g.worldOf(p);
  const aim = { x: p.x, y: p.y + .9, z: p.z - 5, rot: Math.PI, pitch: 0 };
  const set = (slot: ActiveSlot | 'f1' | 'f2', sp: string) => g.handle(c, { c: 'loadout', slot, uid: p.save.beasts.find(i => i.sp === sp)!.uid });
  if (sp) set(slot, sp);
  const run = (n: number) => { for (let i = 0; i < n; i++) g.tick(); };
  const cast = (key: ActiveSlot | 'ult' = slot) => g.handle(c, { c: 'cast', key, aim });
  const attack = () => g.handle(c, { c: 'attack', aim });
  const dodge = () => g.handle(c, { c: 'dodge', rot: Math.PI });
  const jump = (y = p.y + .52) => g.handle(c, { c: 'move', x: p.x, y, z: p.z, rot: Math.PI, seq: p.lastSeq + 1, a: 'jump', jump: aim });
  const land = () => g.handle(c, { c: 'move', x: p.x, y: w.ground(p.x, p.z), z: p.z, rot: Math.PI, seq: p.lastSeq + 1, a: 'idle' });
  return { g, w, p, c, run, set, cast, attack, jump, land, dodge, vit: () => g.vitals(p) };
}
it('全图鉴都有分型，遁短于原冷却，甲逐种标过特性', () => {
  expect(Object.keys(FORMS).sort()).toEqual(SPECIES.map(s => s.id).sort());
  for (const sp of SPECIES) {
    const a = FORMS[sp.id]; expect(a.wing).toBeGreaterThanOrEqual(6); expect(a.wing).toBeLessThanOrEqual(10);
    expect(a.wing).toBeLessThan(sp.forms.wing.skill.cd); expect(a.trait).toBeTruthy();
    if (a.kind === 'sustain') { expect(a.armor).toBeGreaterThanOrEqual(6); expect(a.armor).toBeLessThanOrEqual(12); }
    else expect(a.armor).toBeLessThan(5);
  }
});
for (const sp of ['starbeetle', 'leafox', 'gearmouse', 'pebblehog']) it(sp + ' 遁技立即生效，跳闪各扣一秒，下一击化招一次', () => {
  const { p, c, cast, jump, land, dodge, attack, run, vit } = stage('wing', sp), form = FORMS[sp].form;
  cast(); const total = vit().forms!.wing!.left;
  expect(total).toBeLessThan(p.cds.wing); expect(vit().follow).toMatchObject({ slot: 'wing', long: true });
  run(12); expect(c.of('fx').some(m => m.e.some(e => e.f === 'cast' && e.key === 'wing'))).toBe(true);
  jump(); expect(vit().forms?.wing?.left).toBeCloseTo(total - 1.6); run(1);
  expect(c.of('impulse').some(i => i.kind === 'boost' && i.y > PLAYER.jump)).toBe(true);
  run(6); land(); const left = vit().forms!.wing!.left, before = p.stamina;
  dodge(); expect(vit().forms?.wing?.left).toBeCloseTo(left - 1);
  expect(before - p.stamina).toBe(DODGE_COST); expect(uc(p).dash?.dist).toBeGreaterThanOrEqual(PLAYER.dodgeDist);
  expect(p.statuses.find(x => x.id === 'invuln')?.left).toBeCloseTo(DODGE_IFRAME);
  dodge(); expect(vit().forms?.wing?.left).toBeCloseTo(left - 1);
  run(16); attack(); expect(vit().forms?.wing).toBeUndefined(); run(14); attack(); run(5);
  const fx = c.of('fx').flatMap(m => m.e).filter(e => e.f === 'follow' && e.form === form);
  for (const action of ['attack', 'jump', 'dodge']) expect(fx.filter(e => e.f === 'follow' && e.action === action && e.stage === (action === 'attack' ? 'strike' : 'start'))).toHaveLength(1);
  if (form === 'wheel') expect(fx.some(e => e.f === 'follow' && e.action === 'jump' && e.stage === 'strike')).toBe(true);
});
it('翼在空中只再跳一次，落地后重置；到时无惩罚', () => {
  const { p, w, c, cast, jump, run, land, vit } = stage();
  cast(); run(5); jump(); run(5); jump(); run(5); jump();
  expect(c.of('impulse').filter(m => m.kind === 'boost')).toHaveLength(2);
  land(); run(1); expect(vit().forms?.wing?.air).toBe(true);
  const b = new Body(w.terrain, w.cols), input = { mx: 0, mz: 0, mul: 1, jumpHeld: false, breath: true, feather: false, run: false, airStep: true };
  b.set(p.x, p.y, p.z); b.pressJump(); b.update(.05, input); b.impulse('boost', 0, 11, 0, 0, 1.65);
  for (let i = 0; i < 11; i++) b.update(.05, input);
  expect(b.gliding).toBe(true); b.pressJump(); b.update(.05, input); expect(b.jumped).toBe(true);
  for (let i = 0; i < 9; i++) b.update(.05, input);
  b.pressJump(); b.update(.05, input); expect(b.jumped).toBe(false);
  run(160); expect(vit().forms?.wing).toBeUndefined(); expect(vit().follow).toBeUndefined();
});
for (const action of ['jump', 'dodge', 'attack'] as const) it('攻击甲滚撞后才计两秒，可接' + action, () => {
  const { cast, run, vit, jump, land, dodge, attack } = stage('armor', 'pebblehog');
  cast(); run(19); expect(vit().forms?.sustain).toBe(false); expect(vit().follow).toBeUndefined();
  run(1); expect(vit().forms?.armor).toBeUndefined(); expect(vit().follow?.left).toBeCloseTo(2);
  run(39); ({ jump, dodge, attack })[action](); expect(vit().follow?.used).toBe(action); if (action === 'jump') land();
  run(7); expect(vit().follow).toBeUndefined();
});
it('持续甲跳闪不扣时不震落，反震只消耗自己的盾与增益', () => {
  const { p, w, c, cast, run, vit, jump, land, dodge, attack } = stage('armor');
  addShield(w, p, 31, 18); cast(); run(4); expect(p.buffs.filter(b => b.id === 'leafox_thorn')).toHaveLength(1);
  expect(p.shield).toBeGreaterThan(31); jump(); land(); dodge(); run(16);
  expect(vit().forms?.armor?.left).toBeCloseTo(8); expect(uc(p).landing).toBeUndefined();
  attack(); expect(vit().forms?.armor).toBeUndefined(); expect(p.shield).toBe(31); expect(p.buffs.some(b => b.id === 'leafox_thorn')).toBe(false);
  run(6); expect(c.of('fx').flatMap(m => m.e).filter(e => e.f === 'follow').map(e => e.f === 'follow' && e.action)).toEqual(['attack']);
});
it('两态共存，短招优先，用完恢复提示，攻击逐件消耗', () => {
  const { cast, run, attack, vit } = stage(); cast(); run(5); cast('armor'); run(5); cast('weapon'); run(5);
  expect(vit().follow?.slot).toBe('weapon'); attack(); run(14); expect(vit().follow?.slot).toBe('armor');
  attack(); run(14); expect(vit().follow?.slot).toBe('wing'); attack(); expect(vit().follow).toBeUndefined();
});
for (const event of ['控', '倒', '换界', '换阵', '骑乘', '变身']) it(event + '收回遁甲', () => {
  const { g, p, c, w, cast, run, vit, set } = stage(); cast(); run(5); cast('armor'); run(5);
  expect(vit().forms?.sustain).toBe(true);
  if (event === '控') applyStatus(w, p, { id: 'root', dur: 1 });
  if (event === '倒') { svc.hurt(w, p, 100000, { trueDmg: true }); expect(p.downed).toBeDefined(); }
  if (event === '换界') g.bus.emit('leaveWorld', { w, p });
  if (event === '换阵') set('f1', 'mossbun');
  if (event === '骑乘') g.handle(c, { c: 'ride', on: true });
  if (event === '变身') cast('ult');
  run(1); expect(vit().forms?.wing).toBeUndefined(); expect(vit().forms?.armor).toBeUndefined();
  expect(p.buffs.some(b => b.id === 'leafox_thorn')).toBe(false);
});
it('普通存档和联机不接受遁甲状态', () => {
  for (const n of [1, 2]) {
    const { game, p, w } = boot(n); if (n === 2) w().follow = TRIAL_FOLLOW;
    for (const key of ['armor', 'wing']) expect(beginForm(w(), p, key, makeCtx(p, 'wood', { species: 'leafox' }), 9)).toBeUndefined();
    expect(game.vitals(p).forms).toBeUndefined();
  }
});
it('有状态提示时仍可分别选中两个随行位', () => {
  const { cast, set, p } = stage();
  cast(); set('f1', 'mossbun'); set('f2', 'dewmoth');
  for (const [slot, sp] of [['f1', 'mossbun'], ['f2', 'dewmoth']] as const) expect(p.save.presets[0][slot]).toBe(p.save.beasts.find(b => b.sp === sp)!.uid);
});
it('反震随剩余时间和本次余盾递减，时间到自然收甲', () => {
  const { p, w, cast, run, vit } = stage('armor');
  cast(); run(1);
  const a = uc(p).armor!.bond!, full = a.power(p, 1);
  expect(full).toBeCloseTo(1.55); expect(a.power(p, .5)).toBeLessThan(full);
  soak(w, p, p.shield / 2); expect(a.power(p, 1)).toBeCloseTo(1.4);
  run(179); expect(a.closed).toBe(true); expect(a.cancelled).toBe(false);
  expect(vit().forms?.armor).toBeUndefined(); expect(vit().follow).toBeUndefined();
});
it('连带补的盾也只震走一份，跳闪不破炭衣', () => {
  const { p, cast, run, attack, dodge } = stage('armor', 'cindercub');
  cast(); run(5); const shield = p.shield; dodge(); run(7);
  expect(p.shield).toBeGreaterThan(shield); attack(); expect(p.shield).toBe(0);
  expect(p.buffs.some(b => b.id === 'cindercub_patch')).toBe(false);
});
it('变身中再起遁甲，退出时同样收掉', () => {
  const { p, w, cast, run, vit } = stage();
  cast('ult'); run(52); expect(p.ultOn).toBeDefined();
  cast('wing'); run(6); cast('armor'); run(5);
  expect(vit().forms?.wing).toBeDefined(); expect(vit().forms?.armor).toBeDefined();
  endUlt(w, p); expect(vit().forms?.wing).toBeUndefined(); expect(vit().forms?.armor).toBeUndefined();
});
for (const sp of ['gearmouse', 'pebblehog']) it(sp + ' 起跳的位移也能立即闪避', () => {
  const { p, cast, run, jump, dodge, vit } = stage('wing', sp);
  cast(); run(12); jump(); expect(uc(p).dash?.evadable).toBe(true);
  const left = vit().forms!.wing!.left;
  dodge(); expect(vit().forms!.wing!.left).toBeCloseTo(left - 1);
  expect(p.statuses.find(x => x.id === 'invuln')?.left).toBeCloseTo(DODGE_IFRAME);
});
it('甲技续同名状态时，提前收甲保留原来的剩余时间', () => {
  const { w, p, cast, run, attack } = stage('armor', 'mossbun');
  applyStatus(w, p, { id: 'regen', dur: 3 });
  cast(); run(5); expect(p.statuses.find(x => x.id === 'regen')!.left).toBeCloseTo(5.75);
  attack(); expect(p.statuses.find(x => x.id === 'regen')!.left).toBeCloseTo(2.75);
});
it('四种遁向岛外连闪，追加段也停在岸上', () => {
  const g = boot(1, 7), a = new Walker(g), w = a.w, p = a.p;
  w.follow = TRIAL_FOLLOW;
  for (const r of rims(w.terrain, 2, 2)) for (const species of ['dewmoth', 'leafox', 'gearmouse', 'pebblehog']) {
    a.put(r.x, r.z); p.stamina = 100; p.cds.wing = 10;
    beginForm(w, p, 'wing', makeCtx(p, 'wood', { species }), 10);
    g.cmd({ c: 'dodge', rot: Math.atan2(r.ux, r.uz) });
    expect(uc(p).wing?.until).toBeCloseTo(w.time + FORMS[species].wing - 1);
    a.run(1); expect(p.downed).toBeUndefined(); expect(w.isVoid(p.x, p.z)).toBe(false); expect(a.b.grounded).toBe(true);
  }
});
it('全图鉴甲技逐只装配，按原招收甲或按剩余甲力反震', () => {
  for (const sp of SPECIES) {
    const { g, c, cast, p, run, vit, attack } = stage('armor');
    const beast = svc.newInst(sp.id, p.lv, { shiny: false, traits: [] }), rule = FORMS[sp.id];
    p.save.beasts.push(beast); g.handle(c, { c: 'loadout', slot: 'armor', uid: beast.uid });
    expect(p.compiled.skills.armor?.species, sp.name).toBe(sp.id);
    cast(); expect(vit().forms?.armor?.total, sp.name).toBe(rule.armor);
    if (rule.kind === 'attack') {
      run(Math.round(rule.armor * 20) - 1); expect(vit().follow, sp.name).toBeUndefined();
      run(1); expect(vit().follow?.left, sp.name).toBeCloseTo(2);
    } else {
      run(6); expect(vit().follow, sp.name).toMatchObject({ slot: 'armor', long: true });
      attack(); run(2); expect(vit().follow, sp.name).toBeUndefined();
      expect(c.of('fx').flatMap(m => m.e).some(e => e.f === 'follow' && e.slot === 'armor' && e.stage === 'strike'), sp.name).toBe(true);
    }
    expect(vit().forms?.armor, sp.name).toBeUndefined();
  }
});
it('全图鉴遁技逐只装配，原招起手就进入对应遁态', () => {
  for (const sp of SPECIES) {
    const { g, c, cast, p, run, vit } = stage('wing');
    const beast = svc.newInst(sp.id, p.lv, { shiny: false, traits: [] }), rule = FORMS[sp.id];
    p.save.beasts.push(beast); g.handle(c, { c: 'loadout', slot: 'wing', uid: beast.uid });
    expect(p.compiled.skills.wing?.species, sp.name).toBe(sp.id);
    cast(); expect(vit().forms?.wing?.form, sp.name).toBe(rule.form);
    expect(vit().forms?.wing?.left, sp.name).toBeLessThan(p.cds.wing);
    run(1); expect(vit().follow, sp.name).toMatchObject({ slot: 'wing', long: true });
    expect(c.of('fx').some(m => m.e.some(e => e.f === 'cast' && e.key === 'wing')), sp.name).toBe(true);
  }
});
