import { describe, expect, it } from 'vitest';
import { SCHOOLS } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { CURSES, EXP_RODS, RELICS, RELIC_MAP, countBoons } from '../src/data/boons';
import { createFight } from '../src/sim/fight';
import type { FightResult } from '../src/sim/fight/api';
import { createProgress } from '../src/sim/progress';
import { registry } from '../src/sim/build';
import { EVENTS, TIERS, autoRun, botStart, buyToken, closeExpedition, createExpedition, expeditionOf, heatOf, levelOf, makeMap, pool, restoreExpedition, settle, startExpedition, tokenGoods, viewCard, type Run, type RunState } from '../src/sim/expedition';
import { rollCards, take } from '../src/sim/expedition/deck';
import { GIANT_ZONE, makeFoe } from '../src/sim/expedition/foes';
import { GOODS, RELIC_THEMES, THEMES } from '../src/data/boons';
import { REGIONS } from '../src/data/regions';
import { CJK, lint } from '../tools/textrules';

const result = (r: Run, o: Partial<FightResult> = {}): FightResult => ({ outcome: 'landed', time: 40, links: [{ inst: r.foe()!.fish, q: 1 }] as never, quality: 1, perfects: 3, goods: 1, misses: 1, maxCombo: 3, techs: {}, minLineHp: 50, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: {}, phase: 1, end: { hp: r.s.hp - 6, hpMax: r.hpMax, jin: 40, res: {}, store: {} }, ...o } as FightResult);
/** 不真打，按假战果把一趟推到底 */
const rush = (r: Run, lose = 99) => { let n = 0; return autoRun(r, 1, { fight: () => { const w = n++ < lose; return result(r, w ? {} : { outcome: 'snapped', end: { hp: 0, hpMax: 100, jin: 0, res: {}, store: {} } }); } }); };

/** 占位小图标按两个字符算 */
const wide = (x: string) => x.replace(/\{[a-z]+\}/g, '  ').length;
const copy = (x: string, id: string, max: number) => { expect(x.length, id).toBeGreaterThan(1); expect(wide(x), `${id} 太长：${x}`).toBeLessThanOrEqual(max); expect(x, id).not.toMatch(CJK); expect(lint({ k: x, at: id }).map((q) => q.why), `${id}: ${x}`).toEqual([]); };

describe('远航：内容', () => {
  it('文字：英文、不超长、没有禁词，代价与好处说在前头', () => {
    for (const r of RELICS) { copy(r.name, r.id, 24); copy(r.gain, r.id, 110); copy(r.cost, r.id, 110); } for (const c of CURSES) { copy(c.name, c.id, 24); copy(c.text, c.id, 110); } for (const [id, g] of Object.entries(GOODS)) { copy(g.name, id, 24); copy(g.text, id, 110); }
    for (const d of EXP_RODS) { copy(d.name, d.id, 24); copy(d.text, d.id, 110); } for (const x of TIERS) { copy(x.name, x.name, 24); copy(x.text, x.name, 110); } for (const x of THEMES) copy(x.name, x.id, 40);
    for (const e of EVENTS) { copy(e.name, e.id, 40); copy(e.text, e.id, 160); for (const c of e.choices) { copy(c.label, e.id, 60); copy(c.note, e.id, 60); for (const o of c.out) copy(o.text, e.id, 160); } }
    for (const list of [RELICS, CURSES, EVENTS, TIERS]) expect(new Set(list.map((x) => x.name)).size).toBe(list.length);
    // 好处代价写在 note 里的数字要对得上：数目固定的那些
    for (const e of EVENTS) for (const c of e.choices) if (c.out.length === 1) { const f = c.out[0]!.fx, n = (c.note.match(/[+-]?\d+ (?=max Line|Line|tickets)/g) ?? []).map((x) => Math.abs(Number(x))), has = [f.hp, f.hpAdd, f.coin, f.fight?.coin].map((x) => Math.abs(x ?? 0)); for (const x of n) expect(has, `${e.id}: ${c.note}`).toContain(x); if (f.curse) expect(c.note, e.id).toMatch(/Jinx/); if (f.fight?.kind === 'elite') expect(c.note, e.id).toMatch(/Diva/); }
  });
  it('卡片的路数认得出来：奇物按源文，天物的地盘按 id', () => {
    expect(RELIC_THEMES.get('r:hongxian')).toContain('red'); expect(RELIC_THEMES.get('r:zuizhou')).toEqual(['mind', 'tangle']); expect(RELIC_THEMES.get('r:wulun')).toContain('strike');
    const r = createExpedition({ school: 'frost', seed: 9 }); expect(pool(r.s).filter((x) => viewCard(r.s, x.c).syn.some((q) => q.startsWith('Goes with'))).length, '相应太少，正则跟说明脱节了').toBeGreaterThan(10);
    for (const [sp, z] of Object.entries(GIANT_ZONE)) expect(Object.values(REGIONS).some((q) => q.giant === sp && q.zones.some((k) => k.id === z && !k.secret)), sp).toBe(true);
  });
  it('灵机、奇物、奇遇、天阶、晦气的数量与文字', () => {
    const c = countBoons(); expect(c.node + c.form).toBeGreaterThanOrEqual(45); expect(c.relic).toBeGreaterThanOrEqual(15); expect(c.total).toBeGreaterThanOrEqual(90); expect(EVENTS.length).toBeGreaterThanOrEqual(20); expect(TIERS.length).toBe(20); expect(CURSES.length).toBeGreaterThanOrEqual(5); expect(EXP_RODS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(RELICS.map((r) => r.id)).size).toBe(RELICS.length); expect(new Set(EVENTS.map((r) => r.id)).size).toBe(EVENTS.length); for (const r of RELICS) { expect(r.cost.length, r.id).toBeGreaterThan(4); expect(r.gain.length, r.id).toBeGreaterThan(4); } for (const e of EVENTS) { expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2); expect(e.choices.some((x) => !x.need), e.id).toBe(true); }
  });
  it('每一局的灵机池都不少于九十张，且人人看得懂', () => {
    for (const school of SCHOOLS) { const r = createExpedition({ school, seed: 5 }), ids = new Set(pool(r.s).map((x) => x.c.id)); const nodes = new Set([...ids].filter((x) => x[0] === 'n' || x[0] === 'f')).size, souls = [...ids].filter((x) => x[0] === 's').length; expect(r.s.souls.length).toBe(30); expect(souls).toBe(30); expect(ids.size, school).toBeGreaterThanOrEqual(90); expect(nodes).toBeGreaterThanOrEqual(45);
      for (const x of pool(r.s)) { const v = viewCard(r.s, x.c); expect(v.name && v.desc && v.type && v.ch, x.c.id).toBeTruthy(); expect(v.desc).not.toMatch(/undefined|NaN/); expect(v.name + v.type + v.syn.join(), x.c.id).not.toMatch(CJK); expect(v.ch.length, x.c.id).toBeLessThanOrEqual(2); } }
  });
});

describe('远航：星图', () => {
  it('每层都走得通，海市、修整、精英、奇遇都有，路不交叉', () => {
    for (let seed = 1; seed < 60; seed++) for (const layer of [0, 1, 2]) { const m = makeMap(layer, 'ember', new Rng(seed * 31 + layer), heatOf(1)), by = new Map(m.map((n) => [n.id, n])), end = m[m.length - 1]!;
      expect(end.kind).toBe(layer < 2 ? 'lord' : 'giant'); for (const k of ['shop', 'rest', 'elite', 'event'] as const) expect(m.some((n) => n.kind === k), `${seed}/${layer}/${k}`).toBe(true);
      for (const n of m) { if (n !== end) { expect(n.next.length).toBeGreaterThan(0); for (const id of n.next) expect(by.get(id)!.row).toBe(n.row + 1); } if (n.row > 0) expect(m.some((x) => x.next.includes(n.id))).toBe(true); if (['fish', 'elite', 'lord', 'giant'].includes(n.kind)) expect(n.foe).toBeTruthy(); }
      for (const a of m) for (const b of m) if (a.row === b.row && a.col < b.col && a.row < 5) for (const x of a.next) for (const y of b.next) expect(by.get(x)!.col <= by.get(y)!.col).toBe(true);
      expect(m.filter((n) => new Set(n.next.map((id) => `${by.get(id)!.kind}${by.get(id)!.gift ?? ''}`)).size > 1).length, '总得有岔路').toBeGreaterThanOrEqual(1); }
  });
  it('高天阶加的难题都落到实处', () => {
    const h = heatOf(20); expect(h.stam).toBeGreaterThan(1); expect(h.hp).toBeLessThan(0); const m = makeMap(2, 'ember', new Rng(3), h); expect(m.filter((n) => n.kind === 'lord').length).toBe(1); expect(m.filter((n) => n.row === 0).every((n) => n.foe!.fog && n.foe!.weather === 'mist')).toBe(true); expect(m.filter((n) => n.kind === 'elite').every((n) => n.foe!.moves.length === 1)).toBe(true); expect(m.filter((n) => n.kind === 'fish').every((n) => n.foe!.fish.mood && n.foe!.moves.length === 1)).toBe(true);
    const r = createExpedition({ school: 'flow', seed: 9, tier: 19 }); expect(r.s.deck.some((d) => d.id[0] === 'c')).toBe(true); expect(r.s.hp / r.hpMax).toBeCloseTo(0.7, 1);
    for (let t = 1; t <= 20; t++) expect(TIERS[t - 1]!.text.length).toBeGreaterThan(4);
  });
});

describe('远航：走一趟', () => {
  it('同种子同选择，结果一字不差', () => { const a = rush(botStart('volt', 77)), b = rush(botStart('volt', 77)); expect(JSON.stringify(a.run.s)).toBe(JSON.stringify(b.run.s)); expect(JSON.stringify(rush(botStart('volt', 78)).run.s)).not.toBe(JSON.stringify(a.run.s)); });
  it('随处存档随处续，后面走得一样', () => {
    const a = botStart('crew', 12); let b = botStart('crew', 12); const step = (r: Run) => { const s = r.s; if (s.phase === 'map') r.choose(r.choices()[0]!.id); else if (s.phase === 'fight') { r.fightSetup(); r.afterFight(result(r)); } else if (s.phase === 'pick') r.pick(0); else if (s.phase === 'event') { if (s.event!.out) r.leave(); else if (r.answer(0)) r.answer(1) && r.answer(2); } else if (s.phase === 'shop') { r.buy(0); r.leave(); } else if (s.phase === 'rest') { r.rest('mend'); r.leave(); } };
    for (let i = 0; i < 120 && a.s.phase !== 'over'; i++) { step(a); step(b); b = restoreExpedition(JSON.parse(JSON.stringify(b.serialize())) as RunState); expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s)); } expect(a.s.phase).toBe('over');
  });
  it('三选一保底一张相应；没有两张一样的', () => { for (const school of SCHOOLS) { const r = createExpedition({ school, seed: 3 }), g = new Rng(8); for (let i = 0; i < 60; i++) { const c = rollCards(r.s, g, 3, 0); expect(c.length).toBe(3); expect(new Set(c.map((x) => x.id)).size).toBe(3); expect(c.some((x) => viewCard(r.s, x).syn.length > 0)).toBe(true); if (i % 6 === 0) take(r.s, c[0]!, g); } } });
  it('重复获得即精进，满级不再出现', () => { const r = createExpedition({ school: 'flow', seed: 4 }), g = new Rng(1); take(r.s, { id: 's:ironsnail', lv: 1 }, g); take(r.s, { id: 's:ironsnail', lv: 2 }, g); expect(levelOf(r.s.deck, 's:ironsnail')).toBe(2); take(r.s, { id: 's:ironsnail', lv: 3 }, g); expect(r.s.deck.filter((d) => d.id === 's:ironsnail').length).toBe(1); expect(pool(r.s).some((x) => x.c.id === 's:ironsnail')).toBe(false); });
  it('弦韧跨场不回满；弦断即归航；跑鱼空手过站', () => {
    const r = botStart('heavy', 21); r.choose(r.choices()[0]!.id); const max = r.hpMax; r.afterFight(result(r, { end: { hp: 41, hpMax: max, jin: 10, res: {}, store: {} } as never })); expect(r.s.hp).toBeLessThan(max * 0.7); expect(r.s.phase).toBe('pick'); r.pick(0); expect(r.fightReady()).toBe(false);
    const q = botStart('heavy', 22); q.choose(q.choices()[0]!.id); q.afterFight(result(q, { outcome: 'fled' })); expect(q.s.phase).toBe('map'); expect(q.s.offers.length).toBe(0); expect(q.s.hp).toBeLessThan(q.hpMax - 15);
    const p = botStart('heavy', 23); p.choose(p.choices()[0]!.id); p.afterFight(result(p, { outcome: 'snapped' })); expect(p.s.phase).toBe('over'); expect(p.s.over!.win).toBe(false);
  });
  it('海主跑了原地再战，换个种子；连跑三回放行，影子散了就归航', () => {
    const at = (kind: 'lord' | 'giant', layer: number) => { const r = botStart('heavy', 21); r.s.layer = layer; r.s.phase = 'fight'; r.s.hp = 90; r.s.at = r.s.map.find((n) => n.kind === 'lord')!.id; r.s.foe = makeFoe(kind, new Rng(3), { layer, region: r.s.regions[layer]!, heat: heatOf(1) }); return r; }, flee = (r: Run) => r.afterFight(result(r, { outcome: 'fled', end: { hp: 90, hpMax: 110, jin: 0, res: {}, store: {} } as never }));
    const r = at('lord', 0), s0 = r.fightSetup().setup.seed; flee(r); expect(r.s.phase).toBe('fight'); expect(r.fightSetup().setup.seed).not.toBe(s0); flee(r); flee(r); expect(r.s.layer).toBe(1); expect(r.s.phase).toBe('map'); expect(r.s.retry).toBeUndefined();
    const g = at('giant', 2); for (let i = 0; i < 3; i++) flee(g); expect(g.s.phase).toBe('over'); expect(g.s.over!.win).toBe(false);
  });
  it('每一站都能直接交给 createFight', () => {
    for (const [i, school] of SCHOOLS.entries()) { const r = botStart(school, 40 + i, i % 2 ? 1 : 20); let n = 0; const a = autoRun(r, 1, { fight: (setup) => { const sim = createFight(setup); for (let k = 0; k < 90; k++) sim.step({ x: 0, y: 0, reel: true, give: false, strike: false } as never); expect(sim.state.line.hp).toBeGreaterThan(0); expect(Number.isFinite(sim.state.fish.x)).toBe(true); expect(setup.loadout.gear).toBe([3, 5, 7][r.s.layer]); n++; return result(r); } }); expect(a.run.s.over!.win, school).toBe(true); expect(n).toBeGreaterThan(8); }
  }, 60000);
});

describe('远航：奇物', () => {
  const lay = (id: string) => { const r = createExpedition({ school: 'flow', seed: 6 }); take(r.s, { id, lv: 1 }, new Rng(2)); r.rev++; return r; };
  it('每一件都能上船打一场不出岔子', () => { for (const x of RELICS) { const r = lay(x.id); r.choose(r.choices()[0]!.id); const f = r.fightSetup(), sim = createFight({ ...f.setup, skipBite: true }); for (let i = 0; i < 60 * 12 && sim.state.phase !== 'done'; i++) sim.step({ x: 0, y: 0, reel: i % 90 < 50, give: false, strike: i % 70 === 0 } as never); expect(Number.isFinite(sim.state.line.hp), x.id).toBe(true); expect(Number.isFinite(sim.state.fish.stamina), x.id).toBe(true); } }, 60000);
  it('改规则的真改了规则', () => {
    const win = (r: Run) => { r.choose(r.choices()[0]!.id); r.afterFight(result(r)); return r; };
    expect(win(lay('r:duoshi')).current().length).toBe(4); expect(win(lay('r:jingzhong')).current().length).toBe(2); expect(win(lay('r:tubi')).current().every((v) => v.blind)).toBe(true); const t = win(lay('r:tanxin')); expect(t.s.offers[0]!.left).toBe(2); t.pick(0); expect(t.s.phase).toBe('pick'); t.pick(0); expect(t.s.phase).toBe('map');
    const big = lay('r:tanxin'); big.choose(big.choices()[0]!.id); expect(big.fightSetup().setup.fish.big).toBe(true); const hush = lay('r:bimu'); hush.choose(hush.choices()[0]!.id); expect(hush.fightSetup().setup.hints).toBe('none'); const more = lay('r:duoshi'); more.choose(more.choices()[0]!.id); expect(more.fightSetup().setup.moves!.length).toBe(1);
    const base = createExpedition({ school: 'flow', seed: 6 }); expect(lay('r:danxian').hpMax).toBeLessThan(base.hpMax * 0.75); expect(lay('r:jieshou').s.deck.length).toBe(base.s.deck.length + 3); expect(lay('r:shuangtou').s.deck.filter((d) => /heart$/.test(d.id)).length).toBeGreaterThanOrEqual(1); expect(lay('r:jieshou').hpMax).toBeCloseTo(base.hpMax - 22, 0); expect(RELIC_MAP.get('r:shuchong')!.rule!.bookworm).toBe(1);
    const book = lay('r:shuchong'), p0 = base.loadout().passives.reduce((a, x) => a + x.lv, 0); expect(book.loadout().passives.reduce((a, x) => a + x.lv, 0)).toBeGreaterThan(p0);
  });
  it('外婆的线头一趟只灵一次', () => { const r = lay('r:xiantou'); r.s.store['r:xiantou'] = { used: 1 }; r.choose(r.choices()[0]!.id); expect(r.fightSetup().setup.carry!.store!['r:xiantou']!.used).toBe(1); r.afterFight(result(r)); expect(r.s.store['r:xiantou']!.used).toBe(1); });
});

describe('远航：海市与归岛', () => {
  it('买、补、换、洗，钱不够就不行', () => {
    const r = createExpedition({ school: 'remix', seed: 31 }); for (const n of r.s.map) if (n.row === 0) { n.kind = 'shop'; delete n.foe; } r.s.deck.push({ id: 'c:shishou', lv: 1 }); r.choose(r.choices()[0]!.id); r.s.coin = 0; expect(r.buy(0)).toMatch(/tickets/); r.s.coin = 900; r.s.hp = 20; const n = r.s.deck.length;
    expect(r.buy(0)).toBeNull(); expect(r.buy(0)).toBeTruthy(); expect(r.mend()).toBeNull(); expect(r.s.hp).toBeGreaterThan(30); expect(r.mend()).toBeTruthy(); expect(r.wash('c:shishou')).toBeNull(); expect(levelOf(r.s.deck, 'c:shishou')).toBe(0); const id = r.s.deck.find((d) => d.id[0] === 'n' && registry.passives.has(d.id.slice(2)))!.id; expect(r.swap(id)).toBeNull(); expect(levelOf(r.s.deck, id)).toBe(0); expect(r.s.deck.length).toBeGreaterThanOrEqual(n - 1); r.leave(); expect(r.s.phase).toBe('map');
  });
  it('存进存档、续上、结算、推天阶、换天涯令', () => {
    const p = createProgress(); expect(expeditionOf(p)).toBeNull(); const r = startExpedition(p, { school: 'flow', tier: 9, seed: 5 }); expect(r.s.tier).toBe(1); expect(p.s.expedition.runs).toBe(1); r.choose(r.choices()[0]!.id); const again = createProgress(JSON.parse(p.serialize())); expect(JSON.stringify(expeditionOf(again)!.s)).toBe(JSON.stringify(r.s));
    rush(r); expect(r.s.over!.win).toBe(true); settle(p); settle(p); expect(p.s.expedition).toMatchObject({ best: 1, wins: 1 }); expect(p.s.token).toBe(r.s.over!.token); expect(r.s.over!.token).toBeGreaterThanOrEqual(12); closeExpedition(p); expect(expeditionOf(p)).toBeNull();
    const g = tokenGoods(p).filter((x) => x.token <= p.s.token)[0]!, had = p.s.token; expect(buyToken(p, g.id)).toBeNull(); expect(p.s.token).toBe(had - g.token); expect(buyToken(p, g.id)).toMatch(/already/); expect(tokenGoods(p).find((x) => x.id === g.id)!.owned).toBe(true);
    const lost = startExpedition(p, { school: 'heavy', tier: 2, seed: 6 }); expect(lost.s.tier).toBe(2); rush(lost, 2); expect(lost.s.over!.why).toBe('snapped'); closeExpedition(p); expect(p.s.expedition.best).toBe(1);
    const q = createProgress(), x0 = q.s.xp, l0 = q.s.lv; for (let i = 0; i < 5; i++) { const e = startExpedition(q, { school: 'heavy', seed: 7 + i }); if (i > 1) e.choose(e.choices()[0]!.id); e.end(); closeExpedition(q); } expect(q.s.expedition.runs).toBe(5); expect([q.s.xp, q.s.lv, q.s.token], '解缆就归航，不能当经验刷').toEqual([x0, l0, 0]);
  });
});
