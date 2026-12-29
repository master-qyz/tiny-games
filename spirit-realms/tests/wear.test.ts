/** 自己的装备：数据、配方、战力守恒、编译与来源账、穿脱、阵谱换兵器、老存档补发、各条物品通路 */
import { describe, expect, it } from 'vitest';
import { boot, FakeConn } from './helpers';
import { lab } from './lab';
import OLD from './fixtures/old-save.json';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { viewOf } from '../src/sim/views';
import { getItem, getRecipe, ITEMS, NPCS, RECIPES, SPECIES } from '../src/shared/data';
import { bladeOk } from '../src/shared/data/blades';
import { WEAPONS } from '../src/shared/data/weapons';
import { FORGEABLE, GARBS, TIERS, WEAPON_TYPES } from '../src/shared/data/wear';
import { armId, armOf, BLADE_MUL, bladeInfo, bodyOf, describeWear, garbOf, heroBase, tierAt, wearables, wearBlock, wearDiff, wearOf } from '../src/shared/wear';
import { playerBase } from '../src/shared/formulas';
import { MAX_LV } from '../src/shared/constants';
import { compileLoadout, compileSkillPreview } from '../src/shared/morph/compile';
import { openLedger } from '../src/shared/morph/ledger';
import { WEAR_SLOTS, type GameSave, type ItemStack, type SkillOp, type Wear, type WeaponType } from '../src/shared/types';
import { ARM_DROP } from '../src/sim/systems/raiders';
import { tribute } from '../src/sim/systems/realm/exits';
import { rs } from '../src/sim/systems/realm/state';
import { sheetOf } from '../src/client/ui/panels/spirit/calc';
import type { PlayerEnt, RaiderEnt } from '../src/sim/ents';

const full = (type: WeaponType, t: number): Wear => ({ hand: armId(type, t), ...garbOf(t) });
const put = (p: PlayerEnt, i: number, id: string) => { p.save.bag[i] = { id, n: 1 }; };
const ids = (l: readonly (ItemStack | null)[]) => l.flatMap(s => s ? [s.id] : []);
const told = (g: { conn: FakeConn }) => g.conn.of('toast').map(m => m.text).join('｜');
/** 某只灵兽放进兵位 */
const arm = (p: PlayerEnt, sp: string, lv = 10, slot = 'weapon') => { const b = svc.newInst(sp, lv, { shiny: false }); p.save.beasts.push(b); p.save.presets[p.save.preset] = { ...p.save.presets[p.save.preset], [slot]: b.uid }; svc.recompile(p); return b; };
const power = (ops: SkillOp[]): number => ops.reduce((a, o) => a + (('payload' in o && (o as { payload?: { power: number } }).payload?.power) || 0), 0);

describe('数据', () => {
  it('十六种兵器与四件衣装各九代：编号、栏位、等级、稀有度、图标齐全，名字不重复', () => {
    const l = ITEMS.filter(i => i.wear); expect(l).toHaveLength((16 + 4) * 9); expect(new Set(l.map(i => i.name)).size).toBe(l.length); expect(WEAPON_TYPES).toHaveLength(16);
    for (let t = 0; t < 9; t++) { for (const k of WEAPON_TYPES) expect(getItem(armId(k, t)), `${k} ${t}`).toMatchObject({ cat: 'wear', stack: 1, icon: { shape: 'arm_' + k }, wear: { slot: 'hand', tier: t, weapon: k, lv: TIERS[t].lv } }); for (const [s, id] of Object.entries(garbOf(t))) expect(wearOf(id as string)).toMatchObject({ slot: s, tier: t }); }
    for (const i of l) { expect(i.desc.length, i.id).toBeGreaterThan(8); expect(i.name.length, i.id).toBeLessThan(7); expect(i.use, i.id).toBeUndefined(); expect(Object.keys(i.wear!.stats ?? {}).length, i.id).toBeLessThanOrEqual(2); }
    expect(TIERS.map(t => t.lv)).toEqual([...TIERS.map(t => t.lv)].sort((a, b) => a - b)); expect(new Set(TIERS.map(t => t.set)).size).toBe(9);
  });
  it('特色都小：移速全身不过百分之六，暴击全身不过百分之五；同栏一代比一代好', () => {
    for (let t = 0; t < 9; t++) for (const k of WEAPON_TYPES) { let mv = 0, cr = 0; for (const s of WEAR_SLOTS) { const d = wearOf(full(k, t)[s]!)!; mv += d.stats?.move ?? 0; cr += d.stats?.crit ?? 0; for (const x of ['hp', 'atk', 'def', 'spi', 'sp'] as const) expect(d.stats?.[x], `${k} ${t}`).toBeUndefined(); } expect(mv).toBeLessThanOrEqual(0.06); expect(cr).toBeLessThanOrEqual(0.05); }
    for (let t = 1; t < 9; t++) { for (const k of WEAPON_TYPES) expect(wearOf(armId(k, t))!.flat!.atk!).toBeGreaterThan(wearOf(armId(k, t - 1))!.flat!.atk!); for (const g of GARBS) { const a = wearOf(`${g}_${t - 1}`)!, b = wearOf(`${g}_${t}`)!; for (const k in b.flat) expect(b.flat[k as 'hp']!).toBeGreaterThan(a.flat![k as 'hp']!); } }
  });
  it('配方只开八种兵器与四件衣装，第零代徒手、第一代工作台，之后上锻造台与织机；其余八种没有配方', () => {
    const l = RECIPES.filter(r => r.cat === 'wear'); expect(l).toHaveLength((8 + 4) * 9); expect(FORGEABLE).toHaveLength(8);
    for (const r of l) { const t = getItem(r.out.id)!.wear!.tier; expect(r.out.n).toBe(1); expect(r.station, r.id).toMatch(t === 0 ? /^hand$/ : t === 1 ? /^workbench$/ : /^(forge|loom)$/); expect(r.in.length).toBeGreaterThan(0); expect(new Set(r.in.map(i => i.id)).size, r.id).toBe(r.in.length); for (const i of r.in) { expect(i.n, r.id).toBeGreaterThan(0); expect(getItem(i.id)?.wear, '不拿装备当材料').toBeUndefined(); } }
    for (const k of WEAPON_TYPES) for (let t = 0; t < 9; t++) expect(!!getRecipe(armId(k, t)), k).toBe(FORGEABLE.includes(k)); expect(l.filter(r => r.tech).map(r => r.tech).every(t => t === 'tech_frostforge')).toBe(true);
  });
  it('打造来卖不赚，买来转卖也不赚', () => {
    for (const r of RECIPES.filter(r => r.cat === 'wear')) expect(getItem(r.out.id)!.value, r.id).toBeLessThanOrEqual(r.in.reduce((a, i) => a + getItem(i.id)!.value * i.n, 0));
    const sold = NPCS.flatMap(n => (n.shop?.sell ?? []).filter(s => getItem(s.id)?.wear)); expect(sold.length).toBeGreaterThan(5); expect(sold.length).toBeLessThan(16); for (const s of sold) expect(s.price, s.id).toBeGreaterThan(getItem(s.id)!.value * 3);
  });
});

describe('战力守恒', () => {
  it('同级一身穿戴：每一级、每种兵器，六项属性都不比从前弱，也不多出百分之五；点名的七级打印成表', () => {
    const rows: string[] = [];
    for (let lv = 1; lv <= MAX_LV; lv++) for (const k of WEAPON_TYPES) {
      const w = full(k, tierAt(lv)), o = playerBase(lv), b = bodyOf(lv, w), c = compileLoadout([], {}, { playerLv: lv, wear: w });
      const now = { hp: b.hp, atk: b.atk, def: b.def, spi: b.spi, sp: b.sp * (1 + (c.stats.sp ?? 0)), stamina: 100 * (1 + (c.stats.stamina ?? 0)) }, was = { hp: o.hp, atk: o.atk, def: o.def, spi: o.spi, sp: o.sp, stamina: 100 };
      for (const x in was) { const r = now[x as 'hp'] / was[x as 'hp']; expect(r, `${lv} 级 ${k} ${x}`).toBeGreaterThanOrEqual(1 - 1e-9); expect(r, `${lv} 级 ${k} ${x}`).toBeLessThanOrEqual(1.05); }
      if (k === 'sword' && [1, 5, 10, 20, 30, 45, 60].includes(lv)) rows.push(`  ${String(lv).padStart(2)} 级　` + Object.keys(was).map(x => `${x} ${was[x as 'hp'].toFixed(1)}→${now[x as 'hp'].toFixed(1)}（+${((now[x as 'hp'] / was[x as 'hp'] - 1) * 100).toFixed(1)}%）`).join('　'));
    }
    process.stdout.write(rows.join('\n') + '\n');
  });
  it('升级只涨不跌；脱光了确实弱一截，但弱不过两成五', () => {
    for (let lv = 2; lv <= MAX_LV; lv++) for (const k of ['hp', 'atk', 'def', 'spi'] as const) expect(heroBase(lv)[k], `${lv} ${k}`).toBeGreaterThan(heroBase(lv - 1)[k]);
    for (let lv = 1; lv <= MAX_LV; lv++) { expect(heroBase(lv).sp).toBe(playerBase(lv).sp); for (const k of ['hp', 'atk', 'def', 'spi'] as const) { const r = heroBase(lv)[k] / playerBase(lv)[k]; expect(r).toBeLessThan(1); expect(r, `${lv} ${k}`).toBeGreaterThan(0.75); } }
  });
  it('不给装备的旧调用（夺宝者、灵枢柱）一分不变', () => {
    const p = boot().p, b = svc.newInst('leafox', 20, { shiny: false }), c = compileLoadout([b], { weapon: b.uid }, { playerLv: 20 }), v = compileSkillPreview(b, 'weapon', [], 20); expect(c.basic.type).toBe('sword'); expect(c.skills.weapon!.atk).toBeCloseTo(v.atk, 2); expect(c.basic.atk).toBeCloseTo(c.skills.weapon!.atk, 2);
    const plain = compileLoadout([], {}, { playerLv: 20 }); expect(plain.basic).toMatchObject({ type: 'fist', atk: playerBase(20).atk }); expect(plain.flat).toEqual({ hp: 0, atk: 0, def: 0, spi: 0 }); expect(p.save.wear).toBeTruthy();
  });
});

describe('编译', () => {
  it('普攻的种类由手里兵器定，元素由兵位灵兽定；空手是拳套；没有灵兽就是普通兵器', () => {
    const p = boot().p, b = svc.newInst('cindercub', 20, { shiny: false }), lo = { weapon: b.uid }, go = (wear: Wear, l: object = lo) => compileLoadout([b], l, { playerLv: 20, wear });
    for (const k of WEAPON_TYPES) { const c = go({ hand: armId(k, 3) }); expect(c.basic.type).toBe(k); expect(c.basic.element).toBe('fire'); expect(c.basic.combo).toHaveLength(WEAPONS[k].combo.length); expect(c.skills.weapon!.element).toBe('fire'); }
    expect(go({}).basic).toMatchObject({ type: 'fist', element: 'fire' }); const bare = go({ hand: armId('spear', 3) }, {}); expect(bare.basic.type).toBe('spear'); expect(bare.basic.combo[0].ops[0]).toMatchObject({ payload: { gauge: 0 } }); expect(p.compiled.basic.type).toBe('sword');
  });
  it('化得了的刃普攻多一成，化不了的不加；幻技的威力与兵器种类无关', () => {
    for (const sp of ['leafox', 'cindercub', 'snowpaw', 'mossbun']) for (const k of WEAPON_TYPES) {
      const b = svc.newInst(sp, 20, { shiny: false, traits: [] }), lo = { weapon: b.uid }, c = compileLoadout([b], lo, { playerLv: 20, wear: { hand: armId(k, 3) } }), kind = SPECIES.find(s => s.id === sp)!.forms.weapon.kind, old = compileLoadout([b], lo, { playerLv: 20 }), i = bladeInfo([b], lo, { hand: armId(k, 3) });
      expect(i).toMatchObject({ type: k, armed: true, by: b, ok: bladeOk(sp, k) }); expect(i.text).toContain(i.ok ? '+10%' : '化不了'); if (k === kind) { expect(i.ok).toBe(true); for (let s = 0; s < c.basic.combo.length; s++) expect(power(c.basic.combo[s].ops)).toBeCloseTo(power(old.basic.combo[s].ops) * BLADE_MUL, 2); }
      if (!i.ok) expect(power(c.basic.combo[0].ops)).toBeCloseTo(power(WEAPONS[k].combo[0].ops) * (SPECIES.find(s => s.id === sp)!.signature === 'weapon' ? 1.15 : 1), 1);
      expect(c.skills.weapon!.ops).toEqual(old.skills.weapon!.ops);
    }
    const f = svc.newInst('leafox', 20, { shiny: false }), free = bladeInfo([f], {}, { hand: armId('bow', 2) }); expect(free).toMatchObject({ ok: false, armed: true }); expect(free.by).toBeUndefined(); expect(free.text).toContain('普通兵器'); expect(bladeInfo([f], { weapon: f.uid }, {})).toMatchObject({ type: 'fist', armed: false, ok: false }); expect(bladeInfo([], {}, undefined).text).toContain('拳脚');
  });
  it('兵器与衣装的点数进面板也进出手；与模拟层、灵阵预览同一个数', () => {
    const g = boot(), p = g.p; p.save.lv = 30; arm(p, 'frostwyrm', 30); const at = p.stats.atk, s0 = p.compiled.skills.weapon!.atk; p.save.wear = full('sword', 5); svc.recompile(p); expect(p.stats.atk - at).toBeCloseTo((11.5 - 2) * (1 + (p.stats.mods.atk ?? 0)), 1); expect(p.compiled.skills.weapon!.atk - s0).toBeCloseTo(9.5, 3);
    const s = sheetOf(p.save.beasts, p.save.presets[0], 30, g.game.save.tech, undefined, p.save.wear); expect(s.atk).toBeCloseTo(p.stats.atk, 6); expect(s.hp).toBeCloseTo(p.stats.maxHp, 6); expect(s.def).toBeCloseTo(p.stats.def, 6); expect(s.spi).toBeCloseTo(p.stats.spi, 6); /* 灵兽的特性是随机的，可能自带减速：和一件不穿比 */ const mv = p.stats.mods.move ?? 0; p.save.wear = {}; svc.recompile(p); expect(mv - (p.stats.mods.move ?? 0)).toBeGreaterThanOrEqual(0.03);
  });
  it('来源账逐件列出装备给了多少，相加等于总数', () => {
    const g = boot(), p = g.p; p.save.lv = 45; p.save.wear = full('hammer', 7); arm(p, 'clockowl', 45); const f = openLedger({ lv: 45, beasts: p.save.beasts, loadout: p.save.presets[0], wear: p.save.wear, tech: [], temp: [], c: p.compiled }), of = (k: 'atk' | 'hp' | 'def' | 'spi' | 'move' | 'crit' | 'harvest' | 'dmgTaken') => f(k).rows.filter(r => r.kind === 'wear').map(r => [r.item, r.v]);
    expect(of('atk')).toEqual([['arm_hammer_7', 19.8]]); expect(of('hp')).toEqual([['coat_7', 82]]); expect(of('def')).toEqual([['coat_7', 10]]); expect(of('spi')).toEqual([['hat_7', 12]]); expect(of('move')[0][0]).toBe('boot_7'); expect(of('crit')[0][0]).toBe('cuff_7'); expect(of('harvest')[0][0]).toBe('cuff_7'); expect(of('dmgTaken')[0][0]).toBe('arm_hammer_7');
    expect(f('atk').total).toBeCloseTo(p.stats.atk, 6); expect(f('atk').rows[0].v).toBeCloseTo(heroBase(45).atk, 6);
  });
  it('普攻自带的突进不再引出「闪避时」的效果；闪避与幻技里的突进照旧', () => {
    const L = lab(), p = L.p; const n = () => p.buffs.filter(b => b.id === 'mark').length; p.compiled.procs = [{ on: 'dash', desc: '', ops: [{ op: 'buff', who: 'self', id: 'mark', name: '记', dur: 9 }] }]; const dash: SkillOp[] = [{ op: 'dash', dist: 2, time: 0.1 }], blink: SkillOp[] = [{ op: 'blink', dist: 2 }];
    L.cast(dash, { key: 'basic' }); L.run(0.5); expect(n()).toBe(0); L.cast(blink, { key: 'basic' }); L.run(0.5); expect(n()).toBe(0); L.cast(dash, { key: 'wing' }); L.run(0.5); expect(n()).toBe(1); p.buffs = []; L.run(2); L.cast(blink, { key: 'wing' }); L.run(0.5); expect(n()).toBe(1); p.buffs = []; L.run(2); L.b.cmd({ c: 'dodge', rot: 0 }); L.run(0.3); expect(n()).toBe(1);
    for (const k of ['dagger', 'fist'] as const) { L.clear(); p.save.wear = { hand: armId(k, 0) }; svc.recompile(p); p.compiled.procs = [{ on: 'dash', desc: '', ops: [{ op: 'buff', who: 'self', id: 'mark', name: '记', dur: 9 }] }]; const x0 = p.z; for (let i = 0; i < 60; i++) { L.b.cmd({ c: 'attack', aim: { x: p.x, y: p.y, z: p.z + 6, rot: 0, pitch: 0 } }); L.run(0.05); } expect(p.z - x0, k).toBeGreaterThan(1); expect(n(), k).toBe(0); }
  });
});

describe('行囊满着登录', () => {
  it('补发的兵器先替他收着并说一声；换阵谱时照样拿上手，换下的那把接着收着；腾出格子就送到，一把不少', () => {
    const src = boot(), q = src.p; q.save.lv = 20; const b = ['leafox', 'pebblehog', 'galehawk'].map(s => svc.newInst(s, 20, {})); q.save.beasts = b; q.save.presets = b.map(x => ({ weapon: x.uid })); q.save.bag = q.save.bag.map(() => ({ id: 'wood', n: 200 })); const raw = JSON.parse(JSON.stringify(src.game.save)) as GameSave; const o = raw.players.p0; delete o.wear; delete o.arms; delete o.marks!.wear;
    const c = new FakeConn('old'), g = new Game(raw, { solo: true, cheats: true }); g.handle(c, { c: 'join', name: '旧人', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); const p = g.players.get('p0')!, run = (n: number) => { for (let i = 0; i < n * 20; i++) g.tick(); }, said = () => c.of('toast').map(m => m.text).join('｜'), arms = () => [p.save.wear!.hand!, ...(p.save.owed ?? []).map(x => x.id), ...ids(p.save.bag)].filter(x => x.startsWith('arm_')).sort(), was = arms();
    run(0.3); const kinds = p.save.arms!; expect(new Set(kinds).size).toBe(3); expect(was).toHaveLength(3); expect(p.save.owed).toHaveLength(2); expect(said()).toMatch(/还有 2 把兵器替你收着，腾出格子就送到/);
    for (const i of [1, 2, 0, 1]) { run(4); g.handle(c, { c: 'preset', i }); run(0.2); expect(p.save.preset).toBe(i); expect(wearOf(p.save.wear!.hand)!.weapon).toBe(kinds[i]); expect(p.compiled.basic.type).toBe(kinds[i]); expect(arms()).toEqual(was); expect(said()).toContain('换上「' + getItem(p.save.wear!.hand!)!.name); }
    p.save.bag[0] = p.save.bag[1] = null; run(3); expect(p.save.owed).toBeUndefined(); expect(arms()).toEqual(was);
    const k = p.save.bag.findIndex(x => x?.id.startsWith('arm_') && wearOf(x.id)!.weapon === kinds[0]); p.save.bag[k] = null; run(4); g.handle(c, { c: 'preset', i: 0 }); run(0.2); expect(said(), '找不到就说明').toContain('行囊里没有能用的，兵器没换');
  });
});

describe('穿脱', () => {
  it('穿上时旧的换回那一格，脱下回行囊；面板随之改；自己与别人都看得见', () => {
    const g = boot(2), p = g.p; g.run(0.3); p.save.lv = 10; put(p, 7, 'arm_spear_2'); const rev = p.rev; g.conns[0].clear(); g.conns[1].clear(); g.cmd({ c: 'wear', slot: 'hand', from: 7 }); expect(p.save.wear!.hand).toBe('arm_spear_2'); expect(p.save.bag[7]).toEqual({ id: 'arm_sword_0', n: 1 }); expect(p.compiled.basic.type).toBe('spear'); expect(p.rev).toBeGreaterThan(rev); expect(p.save.arms![0]).toBe('spear');
    g.run(0.1); const s = g.conns[0].of('self').map(m => m.s); expect(s.find(x => x.profile)!.profile!.wear!.hand).toBe('arm_spear_2'); expect(s.find(x => x.bag)!.bag![7]!.id).toBe('arm_sword_0'); expect(s.find(x => x.loadout)!.loadout!.compiled.basic.type).toBe('spear');
    const seen = () => g.conns[1].of('ents').flatMap(m => m.upd ?? []).filter(v => v.id === p.id).at(-1)?.gear?.wear; expect(seen()).toMatchObject({ hand: 'arm_spear_2', body: 'coat_0' });
    p.save.bag[0] = p.save.bag[1] = null; g.cmd({ c: 'wear', slot: 'body', from: null }); expect(p.save.wear!.body).toBeUndefined(); expect(ids(p.save.bag)).toContain('coat_0'); g.cmd({ c: 'wear', slot: 'hand', from: null }); expect(p.compiled.basic.type).toBe('fist'); expect(p.save.arms![0]).toBeNull(); const i = p.save.bag.findIndex(x => x?.id === 'coat_0'); g.cmd({ c: 'wear', slot: 'body', from: i }); expect(p.save.wear!.body).toBe('coat_0'); expect(p.save.bag[i]).toBeNull();
  });
  it('等级不够、栏位不对、不是装备、行囊满、倒地都拒绝并说明，一件不多一件不少', () => {
    const g = boot(), p = g.p, all = () => [...ids(p.save.bag), ...WEAR_SLOTS.map(s => p.save.wear![s])].sort(); put(p, 5, 'arm_sword_4'); put(p, 6, 'hat_0'); put(p, 8, 'wood'); const was = all();
    g.cmd({ c: 'wear', slot: 'hand', from: 5 }); g.run(0.1); expect(told(g)).toContain('要 22 级才能用，你现在 1 级'); g.cmd({ c: 'wear', slot: 'hand', from: 6 }); g.run(0.1); expect(told(g)).toContain('该穿在「帽冠」处'); g.cmd({ c: 'wear', slot: 'hand', from: 8 }); g.run(0.1); expect(told(g)).toContain('不是能穿戴的东西');
    for (const c of [{ slot: 'hand', from: 9999 }, { slot: 'hand', from: -1 }, { slot: 'hand', from: 1.5 }, { slot: 'plain', from: 5 }, { slot: '__proto__', from: 6 }, { slot: 'head', from: 'x' }]) g.cmd({ c: 'wear', ...c } as never); expect(all()).toEqual(was);
    for (let i = 0; i < p.save.bag.length; i++) p.save.bag[i] ??= { id: 'stone', n: 200 }; g.cmd({ c: 'wear', slot: 'feet', from: null }); g.run(0.1); expect(p.save.wear!.feet).toBe('boot_0'); expect(told(g)).toContain('行囊满了'); g.cmd({ c: 'wear', slot: 'head', from: 6 }); expect(p.save.wear!.head).toBe('hat_0');   // 满着也能对换
    p.downed = 5; g.cmd({ c: 'wear', slot: 'feet', from: null }); expect(p.save.wear!.feet).toBe('boot_0'); expect(wearBlock('arm_sword_4', 22, 'hand')).toBeUndefined();
  });
  it('照捏脸的来：别人看不到四件衣装，兵器照样露着；属性不变；存得住', () => {
    const g = boot(2), p = g.p, hp = p.stats.maxHp; g.run(0.3); g.cmd({ c: 'wearLook', plain: true }); expect(viewOf(p).gear!.wear).toEqual({ hand: 'arm_sword_0', plain: true }); g.run(0.1); expect(g.conns[1].of('ents').flatMap(m => m.upd ?? []).filter(v => v.id === p.id).at(-1)!.gear!.wear).toEqual({ hand: 'arm_sword_0', plain: true }); expect(g.conns[0].of('self').map(m => m.s.profile).filter(Boolean).at(-1)!.wear).toMatchObject({ plain: true, body: 'coat_0' }); expect(p.stats.maxHp).toBe(hp);
    const s = JSON.parse(JSON.stringify(g.game.save)) as GameSave, G = new Game(s, { solo: true }); expect(G.save.players.p0.wear).toMatchObject({ plain: true, hand: 'arm_sword_0' }); g.cmd({ c: 'wearLook', plain: false }); expect(viewOf(p).gear!.wear).toEqual(p.save.wear); expect('plain' in p.save.wear!).toBe(false);
  });
  it('从快捷栏或行囊里直接用，等于穿上', () => { const g = boot(), p = g.p; put(p, 4, 'arm_bow_0'); g.cmd({ c: 'useItem', slot: 4, aim: { x: 0, y: 0, z: 0, rot: 0, pitch: 0 } }); expect(p.save.wear!.hand).toBe('arm_bow_0'); expect(p.save.bag[4]!.id).toBe('arm_sword_0'); });
  it('秘境里不能换，换阵谱也不换兵器；倒地与死亡不掉装备', () => {
    const g = boot(), p = g.p; put(p, 4, 'arm_bow_0'); p.save.arms = ['sword', 'bow', null]; const wear = { ...p.save.wear }; const w = g.w(), gate = [...w.ents.values()].find(e => e.kind === 'bld' && e.def.func.t === 'riftgate')!; p.x = gate.x; p.z = gate.z + 2; p.y = gate.y; w.reindex(p); svc.give(p, 'realmkey', 3); g.cmd({ c: 'realm', op: 'enter', realm: 'tomb', tier: 1 }); expect(p.realm).toBeTruthy(); expect(p.realm!.bag.filter(Boolean).map(s => getItem(s!.id)?.wear).filter(Boolean)).toEqual([]);
    p.realm!.bag[0] = { id: 'arm_bow_0', n: 1 }; g.cmd({ c: 'wear', slot: 'hand', from: 4 }); g.cmd({ c: 'wear', slot: 'hand', from: null }); g.cmd({ c: 'preset', i: 1 }); g.run(0.1); expect(p.save.wear).toEqual(wear); expect(told(g)).toContain('秘境里不能更换装备'); expect(p.save.bag[4]!.id).toBe('arm_bow_0');
    const R = rs(g.w())!, e = { ...R.exits[0], given: 0, need: 50 }; p.realm!.bag[1] = { id: 'wood', n: 60 }; tribute(g.w(), R, p, e); expect(e.given, '献供只烧材料').toBeGreaterThan(0); expect(p.realm!.bag[0]!.id).toBe('arm_bow_0');
    g.cmd({ c: 'realm', op: 'abandon' }); g.run(1); expect(p.save.wear).toEqual(wear); expect(p.save.bag[4]!.id).toBe('arm_bow_0'); svc.hurt(g.w(), p, 1e9, { trueDmg: true }); g.run(8); expect(p.save.wear).toEqual(wear);
  });
  it('卖、存、丢、整理、快捷放入都碰不到穿着的；行囊里的装备一格一件', () => {
    const g = boot(), p = g.p, w = g.w(), wear = JSON.stringify(p.save.wear), npc = [...w.ents.values()].find(e => e.kind === 'npc' && e.def === 'npc_ouye')!; p.x = npc.x + 1.5; p.z = npc.z; p.y = npc.y; w.reindex(p); p.save.bag.fill(null); svc.give(p, 'arm_sword_0', 3); expect(p.save.bag.filter(s => s?.id === 'arm_sword_0').map(s => s!.n)).toEqual([1, 1, 1]);
    const j = p.save.jade; g.cmd({ c: 'shop', id: npc.id, op: 'sell', item: 'arm_sword_0', n: 4 }); expect(p.save.jade).toBe(j); g.cmd({ c: 'shop', id: npc.id, op: 'sell', item: 'arm_sword_0', n: 3 }); expect(p.save.jade).toBe(j + 3 * getItem('arm_sword_0')!.value); expect(ids(p.save.bag)).toEqual([]); g.cmd({ c: 'shop', id: npc.id, op: 'sell', item: 'coat_0', n: 1 }); expect(JSON.stringify(p.save.wear)).toBe(wear);
    p.save.jade = 999; g.cmd({ c: 'shop', id: npc.id, op: 'buy', item: 'arm_spear_1', n: 1 }); expect(ids(p.save.bag)).toEqual(['arm_spear_1']); svc.give(p, 'wood', 5); svc.give(p, 'hat_0', 1); g.cmd({ c: 'inv', op: 'sort', a: 0 }); expect(ids(p.save.bag)).toEqual(['arm_spear_1', 'hat_0', 'wood']); g.cmd({ c: 'inv', op: 'trash', a: 0 }); g.cmd({ c: 'inv', op: 'drop', a: 1 }); expect(JSON.stringify(p.save.wear)).toBe(wear);
    svc.take(p, 'coat_0', 1); expect(svc.count(p, 'coat_0')).toBe(0); expect(JSON.stringify(p.save.wear)).toBe(wear);
  });
  it('做得出来：徒手一把木剑进行囊', () => { const g = boot(), p = g.p; svc.give(p, 'wood', 20); svc.give(p, 'fiber', 20); g.cmd({ c: 'craft', recipe: 'arm_spear_0', n: 1 }); expect(ids(p.save.bag)).toContain('arm_spear_0'); });
});

describe('每套阵谱各记各的兵器', () => {
  it('换过去自动拿起它记住的那种（取最好的一把），换回来又换回来；没记过的不动', () => {
    const g = boot(), p = g.p; p.save.lv = 10; g.cmd({ c: 'preset', i: 1 }); expect(p.save.wear!.hand).toBe('arm_sword_0'); put(p, 9, 'arm_bow_1'); g.cmd({ c: 'wear', slot: 'hand', from: 9 }); expect(p.save.arms!.slice(0, 2)).toEqual(['sword', 'bow']);
    g.cmd({ c: 'preset', i: 0 }); expect(p.save.wear!.hand).toBe('arm_sword_0'); expect(p.compiled.basic.type).toBe('sword'); g.run(0.1); expect(told(g)).toContain('换上「青木剑」'); put(p, 12, 'arm_bow_2'); put(p, 13, 'arm_bow_4'); g.cmd({ c: 'preset', i: 1 }); expect(p.save.wear!.hand).toBe('arm_bow_2'); expect(p.save.bag[12]!.id).toBe('arm_sword_0'); expect(p.save.bag[13]!.id, '等级不够的不拿').toBe('arm_bow_4');
    g.cmd({ c: 'preset', i: 2 }); expect(p.save.wear!.hand).toBe('arm_bow_2'); p.save.bag.fill(null); g.cmd({ c: 'preset', i: 0 }); expect(p.save.wear!.hand, '记住的不在身边就沿用手里的').toBe('arm_bow_2');
  });
});

describe('老存档补发', () => {
  const load = (s: unknown) => { const G = new Game(JSON.parse(JSON.stringify(s)) as GameSave, { solo: true }), c = new FakeConn('c'); const pid = Object.keys(G.save.players)[0], q = G.save.players[pid]; G.handle(c, { c: 'join', name: q.name, pid, look: q.look }); return { G, c, s: q, p: G.players.get(pid)! }; };
  it('按等级补一把原兵形的兵器和一身衣装，各阵谱的都补、去重；只补一次，告诉玩家一声', () => {
    const { G, c, s, p } = load(OLD), old = Object.values((OLD as unknown as GameSave).players)[0]; expect('wear' in old).toBe(false); const t = tierAt(s.lv), kind = (i: number) => { const b = s.beasts.find(x => x.uid === old.presets[i]?.weapon); return b ? SPECIES.find(x => x.id === b.sp)!.forms.weapon.kind : null; };
    expect(s.arms).toEqual(old.presets.map((_, i) => kind(i))); expect(s.wear).toEqual({ hand: armId((kind(s.preset) ?? kind(0) ?? 'sword') as WeaponType, t), ...garbOf(t) }); if (kind(s.preset)) expect(p.compiled.basic.type).toBe(kind(s.preset)); G.tick(); expect(c.of('toast').some(m => m.text.includes('自己的装备'))).toBe(true);
    const again = load(G.save); expect(again.s.wear).toEqual(s.wear); expect(ids(again.s.bag).filter(i => getItem(i)?.wear)).toEqual(ids(s.bag).filter(i => getItem(i)?.wear)); again.G.tick(); expect(again.c.of('toast').some(m => m.text.includes('自己的装备'))).toBe(false);
  });
  it('三套阵谱三种兵形：当前那把在手里，另外两把进行囊；行囊满了先替他收着，腾出格子就送到', () => {
    const g = boot(), s = g.p.save, mk = (sp: string) => { const b = svc.newInst(sp, 33, { shiny: false }); s.beasts.push(b); return b.uid; }; s.lv = 33; const a = mk('leafox'), h = mk('magmole'), f = mk('dewmoth'), k = [a, h, f].map(u => SPECIES.find(x => x.id === s.beasts.find(b => b.uid === u)!.sp)!.forms.weapon.kind as WeaponType); s.presets = [{ weapon: a }, { weapon: h }, { weapon: f }]; s.preset = 1; delete s.wear; delete s.arms;
    const roomy = load(g.game.save); expect(roomy.s.wear!.hand).toBe(armId(k[1], 5)); expect(ids(roomy.s.bag)).toEqual(expect.arrayContaining([armId(k[0], 5), armId(k[2], 5)])); expect(roomy.s.owed).toBeUndefined(); expect(roomy.s.arms).toEqual(k);
    s.bag.fill({ id: 'stone', n: 200 }); const tight = load(g.game.save); expect(tight.s.owed!.map(x => x.id).sort()).toEqual([armId(k[0], 5), armId(k[2], 5)].sort()); tight.s.bag[3] = tight.s.bag[4] = null; for (let i = 0; i < 45; i++) tight.G.tick(); expect(tight.s.owed).toBeUndefined(); expect(ids(tight.s.bag)).toEqual(expect.arrayContaining([armId(k[0], 5), armId(k[2], 5)]));
    s.presets = [{ weapon: a }, { weapon: a }, {}]; s.bag.fill(null); s.preset = 0; const same = load(g.game.save); expect(ids(same.s.bag).filter(i => getItem(i)?.wear)).toEqual([]);
  });
  it('没有灵兽的老存档拿一把剑；坏掉的装备字段剔除而不崩，玩家自己脱光的不重发', () => {
    const g = boot(), s = g.p.save; delete s.wear; delete s.arms; expect(load(g.game.save).s.wear).toEqual(full('sword', 0)); s.wear = { hand: 'hat_0', head: 'nope', body: 'coat_2', feet: 7, x: 'arm_sword_0', plain: 'y' } as never; s.arms = ['sword', 'nope', 3, null] as never; const q = load(g.game.save).s; expect(q.wear).toEqual({ body: 'coat_2' }); expect(q.arms).toEqual(['sword', null, null, null]);
    s.wear = {}; const n = load(g.game.save); expect(n.s.wear).toEqual({}); expect(n.p.compiled.basic.type).toBe('fist'); s.wear = null as never; expect(load(g.game.save).s.wear).toEqual({});
  });
  it('新角色：一把木剑、一身第零代布衣', () => { const p = boot().p; expect(p.save.wear).toEqual(full('sword', 0)); expect(armOf(p.save.wear)).toBe('sword'); expect(ids(p.save.bag).filter(i => getItem(i)?.wear)).toEqual([]); });
});

describe('夺宝者', () => {
  it('小概率掉手里那种兵器，代数按等级；面板与从前一样', () => {
    const L = lab(7), w = L.w; let n = 0, got = 0; const seen = new Set<string>();
    for (let i = 0; i < 400; i++) { const lv = 1 + i % 62, u = svc.spawnRaider(w, 'T' + i, lv, L.x, L.z) as RaiderEnt; const l = u.ai.gearDrops() as ItemStack[], arms = l.filter(s => getItem(s.id)?.wear); n++; for (const a of arms) { got++; const d = wearOf(a.id)!; expect(d.weapon).toBe(u.compiled.basic.type); expect(d.tier).toBe(tierAt(u.lv)); seen.add(d.weapon!); } expect(u.base.atk).toBeGreaterThan(playerBase(u.lv).atk); w.remove(u); }
    expect(got / n).toBeGreaterThan(ARM_DROP * 0.4); expect(got / n).toBeLessThan(ARM_DROP * 1.8); expect(seen.size).toBeGreaterThan(4);
    const kinds = new Set(SPECIES.map(s => s.forms.weapon.kind)); for (const k of WEAPON_TYPES) if (!FORGEABLE.includes(k)) expect(kinds.has(k), `${k} 得有人拿着`).toBe(true);
  });
});

describe('界面用的纯函数', () => {
  it('挑格子、比差值、写说明', () => {
    const bag = [null, { id: 'arm_sword_1', n: 1 }, { id: 'wood', n: 3 }, { id: 'arm_bow_3', n: 1 }, { id: 'hat_2', n: 1 }]; expect(wearables(bag, 'hand').map(x => x.i)).toEqual([3, 1]); expect(wearables(bag, 'wrist')).toEqual([]);
    expect(wearDiff(wearOf('coat_2'), wearOf('coat_1'))).toEqual({ flat: { hp: 6, def: 1 }, stats: {} }); expect(wearDiff(undefined, wearOf('arm_sword_0'))).toEqual({ flat: { atk: -2 }, stats: { crit: -0.01 } }); expect(describeWear(wearOf('arm_sword_0'))).toBe('攻击 +2，暴击率 +1%'); expect(describeWear(wearOf('coat_0'))).toBe('生命 +10，防御 +1');
  });
});
