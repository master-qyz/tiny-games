import { expect, it } from 'vitest';
import { SPECIES, getRealm } from '../src/shared/data';
import { ULT_BEASTS } from '../src/shared/data/ult-beasts';
import { ULT_STYLES, canBurst, styleOf, ruleOf } from '../src/shared/data/ult-styles';
import { damage } from '../src/shared/formulas';
import { svc } from '../src/sim/services';
import { cs, uc } from '../src/sim/combat/state';
import { applyStatus, addShield, clearStatus, getStatus } from '../src/sim/combat/status';
import { deal, makeCtx } from '../src/sim/combat/damage';
import { endUlt } from '../src/sim/combat/player';
import { commit } from '../src/sim/systems/ai/loadout';
import { realmSystem } from '../src/sim/systems/realm';
import { startRealm } from '../src/sim/systems/realm/lobby';
import { succeed } from '../src/sim/systems/realm/settle';
import { rs } from '../src/sim/systems/realm/state';
import { lab } from './lab';

function arena(...armor: string[]) {
  const L = lab(armor.length), { w, p, ps, run, fx } = L;
  const ult = (u = p) => svc.castSkill(w, u, 'ult', { x: u.x, y: u.y + 1, z: u.z + 6, rot: 0, pitch: 0 });
  ps.forEach((u, i) => {
    if (!armor[i]) return;
    u.save.lv = 20;
    for (const slot of ['weapon', 'armor'] as const) {
      const b = svc.newInst(slot === 'weapon' ? 'cindercub' : armor[i], 20, { traits: [], shiny: false });
      u.save.beasts.push(b); u.save.presets[0][slot] = b.uid;
    }
    svc.recompile(u); u.ult = 100; u.hp = u.stats.maxHp; expect(ult(u)).toBe(true);
  });
  run(2);
  const enemy = (x = 0, z = 3) => L.dummy(x, z, { sp: 'pebblehog' }), t = enemy();
  const hit = (u = p, e = t, ctx = makeCtx(u, 'wood', { key: 'basic', batch: {} })) => deal(w, e, 1, { src: u, ctx });
  const fill = (n: number, ...who: typeof ps) => {
    for (let i = 0; i < n; i++) { for (const u of who.length ? who : [p]) hit(u); run(.3); }
  };
  const gauge = (u = p) => w.game.vitals(u).ultOn!;
  const last = () => fx.filter(e => e.f === 'ultburst').at(-1)!;
  return { ...L, enemy, t, hit, fill, ult, gauge, last, power: (k: number) => damage(p.stats.atk, k, 10, 1) };
}

it('52只完整分配，星级、主色与兽纹齐备，九式逐只走本式规则', () => {
  const rows = Object.entries(ULT_BEASTS);
  expect(rows.map(([k]) => k).sort()).toEqual(SPECIES.filter(d => d.id !== 'dummy').map(d => d.id).sort());
  expect(rows).toHaveLength(52);
  expect([1, 2, 3].map(n => rows.filter(([, v]) => v.star === n).length)).toEqual([21, 21, 10]);
  expect(new Set(rows.map(([, v]) => v.pattern)).size).toBe(52);
  for (const [id, b] of rows) {
    expect(styleOf(id)).toBe(b.style); expect(ULT_STYLES[b.style].star).toBe(b.star);
    expect(b.color).toMatch(/^#[a-f\d]{6}$/); expect(b.change && b.motif && b.variant).toBeTruthy();
    expect(ULT_STYLES[b.style].line.includes('即将开放')).toBe(false);
    expect(ruleOf(b.style)).toBe(b.style);
  }
});
it('金钟受击只算敌方直接扣血或扣盾，与普攻共用到账间隔，一秒一次、每轮至多两次', () => {
  const { p, t, w, hit, run, fill, gauge, ult } = arena('pebblehog', ''), hurt = () => deal(w, p, 1, { src: t });
  for (const o of [{ src: p }, { src: t, dot: true }, { src: t, echo: true }, { src: t, ctx: makeCtx(t, 'fire', { periodic: true }) }, {}]) deal(w, p, 1, o);
  applyStatus(w, p, { id: 'invuln', dur: .1 }); hurt(); clearStatus(w, p, 'invuln');
  expect(gauge().seg).toBe(0);
  hit(); addShield(w, p, 1); hurt(); hurt(); run(.25); expect(gauge().seg).toBe(1);
  run(.05); expect(gauge().seg).toBe(2);
  run(.65); hurt(); run(.05); hurt(); run(1); hurt();
  expect(gauge().seg).toBe(3); fill(5); expect(ult()).toBe(false); fill(1); expect(ult()).toBe(true);
  hurt(); expect(gauge().seg).toBe(1); expect(uc(p).art?.hurt).toBe(1);
});
it('金钟六米震圈与四米盾圈分开判，友盾不叠，按各自上限算，空震也清格', () => {
  const { p, ps: [, b, c], t, w, enemy, run, fill, gauge, ult, last, power } = arena('pebblehog', 'bubblefin', '');
  c.x = p.x + 5; const far = enemy(0, 5.9), outside = enemy(0, 6.1);
  fill(9, p, b); const hp = t.hp; expect(ult()).toBe(true);
  expect(hp - t.hp).toBeCloseTo(power(5.5)); expect(5000 - far.hp).toBeCloseTo(power(5.5)); expect(outside.hp).toBe(5000);
  expect(last()).toMatchObject({ style: 'brace', radius: 6, n: 9, allies: [b.id], pts: [[b.x, b.y, b.z]] });
  expect(c.shield).toBe(0); expect(b.shield).toBeCloseTo(b.stats.maxHp * .03);
  run(.5); expect(ult(b)).toBe(true);
  expect(p.shield).toBeCloseTo(p.stats.maxHp * .03); expect(uc(p).shields).toHaveLength(1);
  run(2.6); expect(p.shield).toBeGreaterThan(0); run(.45); expect(p.shield).toBe(0);
  fill(9); const before = t.hp; p.z -= 9; w.reindex(p);
  expect(ult()).toBe(true); expect(gauge().seg).toBe(0); expect(t.hp).toBe(before);
});
it('回春急救按治疗前四成，六到八格同档，满花提升，倒地者和圈外人都不回血', () => {
  const { p, ps: [, b, c, d], w, t, fill, gauge, ult, last, power, run } = arena('mossbun', '', '', '');
  c.x = p.x + 6.1; svc.downPlayer(w, d, null);
  fill(5); expect(ult()).toBe(false);
  for (const n of [6, 8, 9]) {
    fill(n === 6 ? 1 : n); const before = t.hp;
    p.hp = .39 * p.stats.maxHp; b.hp = .4 * b.stats.maxHp; c.hp = .2 * c.stats.maxHp;
    expect(ult()).toBe(true); expect(gauge().seg).toBe(0);
    expect(last()).toMatchObject({ n, radius: 6, allies: [b.id] });
    expect(p.hp / p.stats.maxHp).toBeCloseTo(n === 9 ? .48 : .45, 6);
    expect(b.hp / b.stats.maxHp).toBeCloseTo(n === 9 ? .47 : .44, 6);
    expect(c.hp / c.stats.maxHp).toBeCloseTo(.2); expect(d.hp).toBe(0);
    expect(before - t.hp).toBeCloseTo(power(n === 9 ? 6 : 4)); run(1);
  }
});
it('多人回春滚动三秒合计9%，含缓回，满血溢出不占额度，不经灵链再分', () => {
  const { p, ps: [, b, c, d], w, fill, ult, gauge, run } = arena('lanternfungus', 'auroray', 'mossbun', '');
  fill(9, p, b, c); d.hp *= .5; uc(d).link = { group: [p, d], until: w.time + 5 };
  expect(ult()).toBe(true); expect(d.hp / d.stats.maxHp).toBeCloseTo(.57, 6);
  p.hp *= .5; run(1); expect(d.hp / d.stats.maxHp).toBeCloseTo(.578, 6);
  expect(ult(b)).toBe(true); run(1); expect(d.hp / d.stats.maxHp).toBeCloseTo(.59, 6);
  expect(uc(p).flowers!.reduce((n, h) => n + h.ratio, 0)).toBeCloseTo(.086, 6);
  expect(p.hp / p.stats.maxHp).toBeCloseTo(.586 + 2 * p.stats.mods.regen!, 6); expect(gauge().seg).toBe(0);
  run(1); expect(ult(c)).toBe(true); expect(d.hp / d.stats.maxHp).toBeCloseTo(.66, 6);
});
it('群灵每三格减伤2%，满格能换令，一次施法只读第一只，集火出击立刻失去减伤', () => {
  const { p, w, t, hit, enemy, fill, ult, gauge, last, power } = arena('dewmoth'), b = enemy(2);
  fill(2); expect(ult()).toBe(false);
  for (let i = 1; i <= 3; i++) { fill(i === 1 ? 1 : 3); expect(deal(w, p, 10)).toBeCloseTo(7.5 * (1 - .02 * i)); }
  const sk = makeCtx(p, 'wood', { key: 'combo' }), basic = makeCtx(p, 'wood', { key: 'basic', batch: {} });
  hit(p, t, sk); expect(gauge().order).toBe('split'); hit(p, b, basic); hit(p, t, basic); hit(p, t, sk);
  expect(gauge().order).toBe('focus'); const hp = b.hp, before = t.hp;
  expect(ult()).toBe(true); expect(last()).toMatchObject({ n: 3, pts: [[b.x, b.y, b.z]] });
  expect(hp - b.hp).toBeCloseTo(power(4.2)); expect(t.hp).toBe(before);
  expect(getStatus(b, 'slow')?.power).toBe(.18); expect(deal(w, p, 10)).toBe(7.5);
  expect(gauge().seg).toBe(0); expect(cs(w).summons).toHaveLength(0);
});
it('群灵三扑独立爆心、范围重叠、按距离编号补位，多余扑空，零头与待到账都丢弃', () => {
  const { p, w, t, hit, enemy, run, fill, ult, gauge, last, power } = arena('glassscarab'), b = enemy(-1.7), c = enemy(1.7);
  const split = () => hit(p, c, makeCtx(p, 'wood', { key: 'weapon' }));
  fill(9); split(); const hp = b.hp; expect(ult()).toBe(true);
  expect(last().pts).toEqual([c, t, b].map(e => [e.x, e.y, e.z])); expect(last().radius).toBe(3.5);
  expect(hp - b.hp).toBeCloseTo(power(10.5));
  w.remove(b); fill(9); split(); const before = c.hp; expect(ult()).toBe(true);
  expect(last().n).toBe(3); expect(last().pts).toHaveLength(2); expect(before - c.hp).toBeCloseTo(power(7));
  fill(3); split(); expect(gauge().seg).toBe(4); expect(ult()).toBe(true); run(.5);
  expect(last()).toMatchObject({ n: 1, split: true }); expect(gauge().seg).toBe(0);
});
it('群灵越距、隔墙、隐身禁放保格，仅一敌自动改集火', () => {
  const { p, t, w, fill, hit, gauge, ult, power } = arena('yetimp');
  fill(4); hit(p, t, makeCtx(p, 'wood', { key: 'armor' }));
  w.cols.set(-555, [{ t: 'box', walk: false, id: -555, x: p.x, z: p.z + 1, hx: 2, hz: .2, y0: p.y - 2, y1: p.y + 5 }]);
  expect(canBurst(gauge())).toBe(false); expect(ult()).toBe(false); w.cols.remove(-555);
  applyStatus(w, t, { id: 'stealth', dur: 2 }); expect(ult()).toBe(false); clearStatus(w, t, 'stealth');
  t.z = p.z + 12.1; w.reindex(t); expect(ult()).toBe(false); expect(gauge().seg).toBe(5);
  t.z = p.z + 12; w.reindex(t); expect(gauge().order).toBe('focus');
  const hp = t.hp; expect(ult()).toBe(true); expect(hp - t.hp).toBeCloseTo(power(1.4)); expect(getStatus(t, 'slow')).toBeUndefined();
});
for (const sp of ['pebblehog', 'mossbun', 'dewmoth', 'verdantstag', 'cindercub', 'inkoct']) {
  it(sp + ' 各算各的，换界、秘境撤离清轮次，换阵、倒地、断线与退变清场', () => {
    const { p, w, ps: [, b, c, d], b: game, fill, gauge, hit, t } = arena(sp, sp, sp, sp);
    fill(4, p, b, c, d); hit(p, t, makeCtx(p, 'wood', { key: 'relic' }));
    expect(gauge().seg).toBe(5); expect(gauge(b).seg).toBe(4);
    w.game.systems = [...w.game.systems, realmSystem];
    const r = startRealm(w.game, getRealm('tomb')!, 1, false, [{ p, squad: 'team' }], ['omen']);
    expect(uc(p).art?.pending).toEqual([]); expect(gauge().seg).toBe(0);
    const foe = svc.spawnBeast(r, 'pebblehog', 1, p.x, p.z, {}); deal(r, foe, 1, { src: p, ctx: makeCtx(p, 'wood', { key: 'basic' }) });
    expect(gauge().seg).toBe(1); succeed(r, rs(r)!, p, '出口');
    expect(gauge().seg).toBe(0); expect(uc(p).art?.command).toBeUndefined();
    endUlt(w, p); expect(uc(p).art).toBeUndefined();
    svc.downPlayer(w, b, null); expect(uc(b).art).toBeUndefined();
    const lo = c.save.presets[0], before = { ...lo }; [lo.weapon, lo.armor] = [lo.armor, lo.weapon]; commit(c, w, before, false);
    expect(uc(c).art).toBeUndefined(); expect(gauge(d).seg).toBe(4);
    w.game.drop(game.conns[3]); expect(uc(d).art).toBeUndefined();
  });
}

it('两端快照和广播都能看到对方的格数、金钟与回春，双方各吃一次盾和治疗', () => {
  const { p, ps: [, b], b: { conns }, fill, run, ult } = arena('pebblehog', 'auroray');
  fill(9, p, b);
  for (const [i, c] of conns.entries()) {
    const other = i ? p : b;
    expect(c.of('ents').flatMap(e => [...e.add ?? [], ...e.upd ?? []]).some(e => e.id === other.id && e.ultOn?.style === other.ultOn?.style)).toBe(true);
    expect(c.of('snap').some(e => e.u.some(m => m[0] === other.id && m[7] === 9))).toBe(true);
    c.clear();
  }
  for (const u of [p, b]) u.hp = u.stats.maxHp * .6;
  expect(ult()).toBe(true); expect(ult(b)).toBe(true); run(.1);
  for (const [i, c] of conns.entries()) {
    const events = c.of('fx').flatMap(m => m.e).filter(e => e.f === 'ultburst');
    expect(events).toMatchObject([{ src: p.id, style: 'brace', allies: [b.id] }, { src: b.id, style: 'bloom', radius: 7, allies: [p.id] }]);
    const u = i ? b : p;
    expect(c.of('snap').at(-1)!.v).toMatchObject({ hp: Math.ceil(u.stats.maxHp * .67), shield: Math.ceil(u.stats.maxHp * .03) });
  }
});
it('普攻与幻技的首次命中分拍，光浪、持续伤、反伤和追加均不能指挥旗灵', () => {
  const { w, p, t, enemy, hit, run, gauge } = arena('dewmoth');
  const b = enemy(2), sk = makeCtx(p, 'wood', { key: 'relic', batch: {} });
  hit(p, b, sk); hit(p, t, sk); expect(gauge().seg).toBe(1);
  run(.3); hit(p, t, sk);
  for (const opt of [{ echo: true }, { dot: true }]) deal(w, t, 1, { src: p, ctx: makeCtx(p, 'wood', { key: 'basic' }), ...opt });
  for (const opt of [{ follow: true }, { periodic: true }, { skillId: 'tool:axe' }]) hit(p, t, makeCtx(p, 'wood', { key: 'basic', ...opt }));
  run(.4); expect(gauge()).toMatchObject({ seg: 2, order: 'split' });
  expect(uc(p).art!.command?.id).toBe(b.id);
});
it('金钟受创条件每轮重计，风鲤多敌自疗只结算一次', () => {
  const { p, ps: [, b], w, t, enemy, fill, ult, run } = arena('chaosmochi', 'windkoi');
  enemy(1); fill(9, p, b); b.hp = b.stats.maxHp * .5;
  expect(ult()).toBe(true); expect(getStatus(p, 'haste')).toBeUndefined();
  expect(ult(b)).toBe(true); expect(b.hp / b.stats.maxHp).toBeCloseTo(.52);
  deal(w, p, 1, { src: t }); run(.3); fill(8); expect(ult()).toBe(true);
  expect(getStatus(p, 'haste')).toMatchObject({ power: .2, left: 1.5 });
});
it('专属盾按早开、满花、急救分别触发，同类取高刷新，金钟盾独立', () => {
  const { p, ps: [, b, c, d], fill, ult } = arena('cloudsheep', 'coralturtle', 'dreamtapir', 'gearmouse');
  fill(6, p, b, c, d); fill(3, b, d);
  p.hp *= .3; expect(ult()).toBe(true); expect(p.shield).toBeCloseTo(p.stats.maxHp * .015);
  expect(ult(c)).toBe(true); expect(p.shield).toBeCloseTo(p.stats.maxHp * .03);
  expect(ult(b)).toBe(true); expect(b.shield).toBeCloseTo(b.stats.maxHp * .02);
  expect(ult(d)).toBe(true); expect(p.shield).toBeCloseTo(p.stats.maxHp * .06);
});
it('三灵出击护队，单灵只触发自己的出击变化，集火残敌增伤不影响旁人', () => {
  const { p, ps: [, b, c, d], w, t, fill, ult, power } = arena('bonewolf', 'phoenixling', 'pinwheel', 'mechtitan');
  fill(3, p, b, c, d); fill(6, p, b); p.hp *= .5;
  expect(ult(c)).toBe(true); expect(getStatus(c, 'haste')?.power).toBe(.15);
  expect(ult(d)).toBe(true); expect(d.shield / d.stats.maxHp).toBeCloseTo(.025);
  expect(ult(b)).toBe(true); expect(p.hp / p.stats.maxHp).toBeCloseTo(.515);
  t.hp = .29 * t.stats.maxHp; const hp = t.hp;
  expect(ult()).toBe(true); expect(hp - t.hp).toBeCloseTo(power(4.2 * 1.08));
  expect(cs(w).summons).toEqual([]);
});
it('旧三式按参数改举刃、挂印与落剑，满九回影立即生效，不借用九刃', () => {
  const { p, ps: [, b, c, d], t, w, hit, fill, run, gauge, ult, last } = arena('thunderlark', 'baize', 'primordragon', 'inkoct');
  applyStatus(w, t, { id: 'stealth', dur: 5 });
  hit(b); expect(getStatus(t, 'stealth')).toBeDefined(); hit(b); expect(getStatus(t, 'stealth')).toBeUndefined();
  applyStatus(w, t, { id: 'stealth', dur: 5 }); expect(getStatus(t, 'stealth')).toBeUndefined();
  fill(9, p, c, d); const q = gauge(c).pins[0]; expect(Math.hypot(q.x - t.x, q.z - t.z)).toBeCloseTo(3);
  expect(gauge(d).style).toBe('shadow'); expect(ult()).toBe(true); expect(ult(d)).toBe(true);
  expect(last()).toMatchObject({ style: 'shadow', src: d.id, n: 9 });
  run(.25); expect(last()).toMatchObject({ style: 'nine', src: p.id });
  run(.1); expect(last()).toMatchObject({ style: 'nine', src: p.id });
});
it('换甲清掉自己的专属加速、缓回和钟盾，保留队友受益与回春限额', () => {
  const { p, ps: [, b, c], w, ult, fill } = arena('lanternfungus', 'pebblehog', 'pinwheel');
  fill(9, p, b, c);
  p.hp *= .5; expect(ult()).toBe(true); expect(ult(b)).toBe(true); expect(ult(c)).toBe(true);
  expect(uc(p).petals).toBeDefined(); expect(b.shield).toBeGreaterThan(0); expect(getStatus(c, 'haste')).toBeDefined();
  for (const u of [p, b, c]) {
    const lo = u.save.presets[0], before = { ...lo }; [lo.weapon, lo.armor] = [lo.armor, lo.weapon]; commit(u, w, before, false);
  }
  expect(uc(p).petals).toBeUndefined(); expect(uc(p).flowers).toHaveLength(1);
  expect(b.shield).toBe(0); expect(p.shield).toBeGreaterThan(0); expect(getStatus(c, 'haste')).toBeUndefined();
});

it('三格脚下定阵，离阵重进重计、死亡熄火，收阵在原处结算并立即撤慢', () => {
  const { p, t, enemy, w, fill, ult, gauge, run, power, last } = arena('verdantstag');
  const b = enemy(1), c = enemy(-1);
  fill(2); expect(gauge().anchor).toBeUndefined();
  fill(1); const anchor = [p.x, p.y, p.z]; expect(gauge().anchor).toEqual(anchor);
  run(.25); expect(gauge().embers).toContainEqual([t.id, 0]); run(.05);
  expect(gauge().embers).toContainEqual([t.id, 1]); expect(getStatus(t, 'slow')?.power).toBe(.1);
  b.x += 7; w.reindex(b); run(.05); expect(getStatus(b, 'slow')).toBeUndefined();
  expect(ult()).toBe(false); fill(6); p.z -= 8; w.reindex(p);
  b.x -= 7; w.reindex(b); run(.05); expect(gauge().embers).toContainEqual([b.id, 0]);
  c.hp = 0; const hp = t.hp;
  expect(ult()).toBe(true); expect(last()).toMatchObject({ style: 'field', n: 3, x: anchor[0], z: anchor[2], radius: 5 });
  expect(hp - t.hp).toBeCloseTo(power(4)); expect(getStatus(t, 'slow')).toBeUndefined();
  expect(gauge().anchor).toBeUndefined(); expect(gauge().embers).toBeUndefined();
  fill(9); const before = t.hp; expect(ult()).toBe(true); expect(last().n).toBe(0); expect(t.hp).toBe(before);
});
it('阵火上限、满火护队、初火、提前添火和离阵迟缓按人分开', () => {
  const { p, ps: [, b, c, d], t, w, enemy, fill, run, ult, gauge, last, power } = arena('jadeserpent', 'ninefox', 'furnagolem', 'icicrab');
  enemy(1); enemy(2); enemy(3);
  fill(3, p, b, c, d); run(.2);
  expect(gauge(p).embers).toContainEqual([t.id, 0]);
  expect(gauge(b).embers).toContainEqual([t.id, 1]); expect(gauge(c).embers).toContainEqual([t.id, 1]);
  d.z -= 7; t.z += 7; w.reindex(t); run(.05); expect(getStatus(t, 'slow')?.power).toBe(.2);
  t.z -= 7; w.reindex(t); fill(6);
  const hp = t.hp; expect(ult()).toBe(true); expect(last().n).toBe(9); expect(hp - t.hp).toBeCloseTo(power(10));
  expect(b.shield).toBeCloseTo(b.stats.maxHp * .02); expect(d.shield).toBe(0);
});
it('两座阵减速不叠、分来源撤，普通减速独立', () => {
  const { p, ps: [, b], t, w, fill, run } = arena('verdantstag', 'verdantstag');
  fill(3, p, b); expect(t.stats.mods.move).toBeCloseTo(-.1);
  applyStatus(w, t, { id: 'slow', power: .3, dur: .3 }, b); expect(t.stats.mods.move).toBeCloseTo(-.3);
  endUlt(w, p); run(.4); expect(t.stats.mods.move).toBeCloseTo(-.1);
  endUlt(w, b); expect(getStatus(t, 'slow')).toBeUndefined();
});
for (const lag of [50, 160, 320]) it('踏鼓客户端按下判拍，开鼓与各拍交替延迟 ' + lag + ' 毫秒，序号去重', () => {
  const { p, t, b, fill, hit, run, gauge, fx, power } = arena('cindercub');
  const press = (press: number, at: number) => b.cmd({ c: 'cast', key: 'ult', aim: p.aim, press, at: 71 + at });
  fill(9); const hp = t.hp; run(.05); press(1, 0); expect(gauge().beatTime).toBe(0);
  hit(); expect(gauge().seg).toBe(1);
  let prev = .05;
  for (let i = 1; i <= 3; i++) {
    const at = i * .65 + (i === 3 ? .15 : 0), arrival = at + (i === 2 ? .05 : lag / 1000);
    run(arrival - prev); prev = arrival; press(i + 1, at); press(i + 1, at + .2);
  }
  run(.5); expect(fx.filter(e => e.f === 'ultburst')).toMatchObject([{ n: 0 }, { n: 1, ok: true }, { n: 2, ok: true }, { n: 3, ok: true }]);
  expect(hp - t.hp).toBeCloseTo(power(13.8) + 1); expect(getStatus(t, 'slow')?.power).toBe(.15);
  expect(getStatus(p, 'haste')?.power).toBe(.18); expect(gauge().beatTime).toBeUndefined(); expect(gauge().seg).toBe(1);
});
it('首拍乱按、二拍中点抢按、漏末拍均耗拍，伪造时钟不能提前出伤', () => {
  const { p, t, b, fill, run, fx, last, power } = arena('pearlclam');
  let seq = 0; const tap = (at: number) => b.cmd({ c: 'cast', key: 'ult', aim: p.aim, press: ++seq, at });
  fill(9); const hp = t.hp; tap(0); tap(1.95); expect(last().n).toBe(0);
  run(.1); tap(.1); run(.55); tap(.65); run(.35); tap(.975); run(.3); tap(1.3); run(1.3);
  expect(fx.filter(e => e.f === 'ultburst')).toMatchObject([{ n: 0 }, { n: 1, ok: false }, { n: 2, ok: false }, { n: 3, ok: false }]);
  expect(hp - t.hp).toBeCloseTo(power(.6)); expect(p.shield).toBe(0);
});
it('按准时跟随本人重新验圈、空拍不追伤，逐拍补盾，时计枭放宽到 0.18 秒', () => {
  const { p, ps: [, b], w, t, fill, ult, last, run, gauge } = arena('pearlclam', 'clockowl');
  fill(9, p, b); ult(); ult(b); run(.65); ult(); expect(p.shield).toBeCloseTo(p.stats.maxHp * .01);
  b.z -= 7; run(.15); ult(b); expect(last().ok).toBe(true);
  p.z -= 7; const hp = t.hp; run(.5); ult(); expect(last().ok).toBe(true); expect(t.hp).toBe(hp);
  run(.4); expect(p.shield).toBe(0); p.z += 7; run(.25); ult(); expect(p.shield).toBeCloseTo(p.stats.maxHp * .01);
  endUlt(w, b); expect(gauge(b)).toBeUndefined();
});
it('五米分档、原地爆、回影绝对位置同步，旧包不拉回，落地后才重留', async () => {
  const { onMove } = await import('../src/sim/systems/progress/move');
  const { p, w, t, x, z, b, enemy, fill, ult, last, gauge, power, run } = arena('inkoct');
  const move = (d: number) => { p.x = x + d; p.y = w.ground(p.x, z); w.reindex(p); };
  p.airborne = .4; fill(3); expect(gauge().anchor).toBeUndefined(); p.airborne = 0; run(.05);
  const q = gauge().anchor!; expect(q).toEqual([x, p.y, z]);
  fill(6); move(5); const target = enemy(5, 1), hp = t.hp;
  expect(gauge().distance).toBeCloseTo(5); expect(ult()).toBe(true);
  expect(last()).toMatchObject({ style: 'shadow', x: x + 5, pts: [q] });
  expect(5000 - target.hp).toBeCloseTo(power(14)); expect(t.hp).toBe(hp); expect(getStatus(target, 'slow')?.power).toBe(.25);
  expect(p.x).toBe(x); expect(gauge().anchor).toBeUndefined(); run(.05);
  const warp = b.conn.of('move').at(-1)!.warp; expect(warp).toBeDefined();
  const m = { x: x + 5, y: p.y, z, rot: 0, a: 'walk' as const, seq: 1 };
  onMove(w, p, m); expect(p.x).toBe(x); onMove(w, p, { ...m, seq: 2, x: x + .1, warp }); expect(p.x).toBeCloseTo(x + .1);
  fill(9); const before = t.hp; expect(ult()).toBe(true); expect(before - t.hp).toBeCloseTo(power(1));
});
it('墙体、岛缘、定身、超距和高差禁放保格，旧影失效后重留，虚空螳能回十四米', () => {
  const { p, ps: [, b], w, x, z, fill, run, ult, gauge } = arena('mirrorwraith', 'voidmantis');
  fill(9, p, b); const q = gauge().anchor!;
  const move = (d: number) => { p.x = x + d; p.y = w.ground(p.x, z); w.reindex(p); };
  move(12.1); expect(ult()).toBe(false); move(7);
  w.cols.set(-666, [{ t: 'box', walk: false, id: -666, x: x + 3, z, hx: .05, hz: 2, y0: p.y - 2, y1: p.y + 4 }]);
  expect(canBurst(gauge())).toBe(false); expect(ult()).toBe(false); w.cols.remove(-666);
  const old = w.isVoid; w.isVoid = a => Math.abs(a - x - 3) < .3; expect(ult()).toBe(false); w.isVoid = old;
  applyStatus(w, p, { id: 'root', dur: 1 }); expect(ult()).toBe(false); clearStatus(w, p, 'root');
  p.y += 6; expect(ult()).toBe(false); move(7); expect(gauge().seg).toBe(9);
  w.isVoid = a => Math.abs(a - x) < .3; run(.05); w.isVoid = old;
  expect(gauge().anchor).not.toEqual(q); expect(gauge().distance).toBe(0); expect(ult()).toBe(true);
  expect(p.shield).toBeCloseTo(p.stats.maxHp * .03);
  b.x -= 14; b.y = w.ground(b.x, b.z); w.reindex(b); expect(ult(b)).toBe(true);
});
it('单机主线程积压仍按事件时刻，联机不能伪报排队时长提前踩拍', () => {
  for (const size of [1, 2]) {
    const { p, b, fill, last, run } = arena(...Array(size).fill('pearlclam'));
    const send = (press: number, at: number, queued: number) => b.cmd({ c: 'cast', key: 'ult', aim: p.aim, press, at, queued });
    fill(9); send(1, 20, .8); run(.05); send(2, 20.65, .2);
    if (size === 1) expect(last()).toMatchObject({ n: 1, ok: true });
    else {
      expect(last().n).toBe(0);
      run(.6); send(3, 20.65, 0); expect(last()).toMatchObject({ n: 1, ok: true });
    }
  }
});
