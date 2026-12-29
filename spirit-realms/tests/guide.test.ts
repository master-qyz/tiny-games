/** 指路：主线一步步该往哪儿采。用真的模拟层喂真的客户端状态，看指引给出的方位、缺料与远处打听 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { const m = new Map<string, string>(), any = globalThis as Record<string, unknown>, none = () => { }; any.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; any.document ??= { hidden: true, addEventListener: none, documentElement: { style: {}, classList: { toggle: none, add: none, remove: none } }, createElement: () => ({ style: {}, getContext: () => null }) }; any.addEventListener ??= none; any.matchMedia ??= () => ({ matches: false, addEventListener: none }); any.innerWidth ??= 1280; any.innerHeight ??= 720; });
import type { App } from '../src/client/app';
import { Store } from '../src/client/state';
import { rim } from '../src/client/ui/hud/minimap';
import { aimText, guideAim, guideOf, resetGuide, span, SPAN } from '../src/client/ui/hud/guide';
import { pickTip, TIPS } from '../src/client/ui/hud/tips';
import { statText } from '../src/client/ui/kit';
import { ui } from '../src/client/ui/local';
import { describeStats } from '../src/shared/morph/compile';
import { CROPS, getItem, getNode, getNpc, injectDefs, QUESTS, RECIPES } from '../src/shared/data';
import type { NodeEnt } from '../src/sim/ents';
import { svc } from '../src/sim/services';
import { place } from '../src/sim/systems/progress/move';
import { boot } from './helpers';

/** 一局游戏接上一份客户端状态；clock 让指引的节流按模拟时间走 */
function play(seed = 5) {
  const g = boot(1, seed), store = new Store(), sent: string[] = []; let now = 1000, quest: { id: string; prog: number[] } | null = null; vi.spyOn(performance, 'now').mockImplementation(() => now);
  const flow = () => { const l = JSON.parse(JSON.stringify(g.conn.msgs)); g.conn.clear(); store.recv(l); if (quest) store.quests.value = { active: [quest], done: [] }; store.me.x = g.p.x; store.me.y = g.p.y; store.me.z = g.p.z; }, run = (sec: number) => { for (let i = 0; i < sec * 20; i++) { g.game.tick(); now += 50; } flow(); };
  const app = { store, playing: true, settings: { touch: { value: false }, quick: { value: true }, fan: { value: true } }, ctl: { yaw: 0, hud: { build: { value: null } } }, send: (c: { c: string }) => { sent.push(c.c); g.cmd(c as never); } } as unknown as App;
  /** 让某条主线的第 i 个目标成为眼下的事 */
  const on = (id: string, i = 0) => { quest = { id, prog: QUESTS.find(q => q.id === id)!.goals.map((_, k) => k < i ? 9999 : 0) }; resetGuide(); run(0.5); };
  run(1.5); return { g, store, app, sent, run, on, cheat: (c: string) => { g.cmd({ c: 'cheat', cmd: c }); run(0.5); } };
}
const node = (e?: { v: { def?: string } }) => e?.v.def;
beforeEach(() => { vi.restoreAllMocks(); resetGuide(); ui.tracked.value = ''; });

describe('采什么指什么', () => {
  it('m01：依次指树、石、草，给出方位与距离，都在三十米内', () => {
    const t = play(), a = () => { t.run(0.5); return guideAim(t.app)!; }; let x = a(); expect(getNode(node(x.e)!)!.kind).toBe('tree'); expect(x.label).toBe('木材'); expect(Math.hypot(x.x - t.store.me.x, x.z - t.store.me.z)).toBeLessThan(30); expect(aimText(t.app, x, '东')).toMatch(/^木材　东 \d+ 米$/); expect(t.store.want?.ids).toContain('tree_green');
    t.cheat('give wood 10'); x = a(); expect(node(x.e)).toBe('rock_wind'); t.cheat('give stone 6'); x = a(); expect(node(x.e)).toBe('grass_tuft'); expect(t.store.want).toMatchObject({ item: 'fiber', ids: ['grass_tuft'] }); expect(t.sent).not.toContain('seek');
  });
  it('还缺的别的原料也标：先遇见草丛就先割草；采够的、已在指的不重复', () => {
    const t = play(), also = () => { t.run(0.5); return guideOf(t.app) && t.store.want!.also; }; expect(also()).toEqual(expect.arrayContaining(['rock_wind', 'grass_tuft'])); expect(also()).not.toContain('tree_green');
    t.cheat('give fiber 8'); expect(also()).not.toContain('grass_tuft'); expect(also()).toContain('rock_wind'); t.cheat('give wood 10'); expect(also()).toEqual([]); expect(t.store.want!.ids).toContain('rock_wind');
    const u = play(); u.on('m02'); guideOf(u.app); expect(u.store.want!.ids).toContain('tree_green'); expect(u.store.want!.also).toContain('rock_wind');   // 材料单上缺的也算
  });
  it('制作与建造：缺什么指什么，缺半成品就往下找原料', () => {
    const t = play(); t.on('m02'); expect(guideOf(t.app)!.need!.map(n => n.id)).toEqual(expect.arrayContaining(['wood', 'stone'])); expect(getNode(node(guideAim(t.app)!.e)!)!.kind).toBe('tree');
    t.on('m08', 1); expect(node(guideAim(t.app)!.e)).toBe('mound_clay');
    t.on('m10', 1); expect(guideOf(t.app)!.text).toContain('薪火冶炼'); t.cheat('tech tech_smelt'); t.on('m10', 1); expect(node(guideAim(t.app)!.e)).toBe('rock_wind'); t.cheat('give stone 99'); expect(node(guideAim(t.app)!.e)).toBe('mound_clay');
  });
  it('「广场外有晶坳」只在青岚说', () => { const t = play(); t.cheat('give stone 99'); t.cheat('give wood 99'); t.on('m09'); expect(guideOf(t.app)!.text).toContain('晶坳'); t.cheat('world frost'); t.run(2); t.on('m09'); expect(guideOf(t.app)!.text).not.toContain('晶坳'); });
  it('全部主线：凡是要采要做的目标，不在本界也说得出去哪儿', () => {
    const t = play(); t.cheat('worlds all'); let n = 0;
    for (const q of QUESTS.filter(q => q.chapter === 'main')) for (let i = 0; i < q.goals.length; i++) {
      const g = q.goals[i].g; if (g.t !== 'gather' && g.t !== 'craft' && g.t !== 'build' && g.t !== 'tech') continue; t.on(q.id, i); const x = guideOf(t.app)!; expect(x.i, q.id).toBe(i); expect(x.text, q.id).toBeTruthy(); expect(!!(x.item || x.away || x.seek), `${q.id} ${q.goals[i].text}：${x.text}`).toBe(true); n++;
    } expect(n).toBeGreaterThan(20);
  });
});
/** 键名只该出现在电脑上，键的位置只该出现在触屏上 */
const PCKEY = /(按|按住|轻点) ?(Tab|Shift|Esc|WASD|[A-Z]\b|左键|右键|空格|数字键)/, TOUCHKEY = /右下的|攻击键|圆键|「更多」/;
describe('任务卡里的「怎么做」', () => {
  for (const [state, cheats] of [['初来乍到', []], ['样样齐备', ['worlds all', 'lv 50', 'tech all', 'beast all 50', 'kit']]] as const) for (const touch of [true, false])
    it(`${state}，${touch ? '触屏' : '电脑'}：每桩任务的每个目标都说得出怎么做，两行放得下，键的叫法不串台`, () => {
      const t = play(); t.app.settings.touch.value = touch; for (const c of cheats) t.cheat(c); let n = 0;
      for (const q of QUESTS) for (let i = 0; i < q.goals.length; i++) {
        t.on(q.id, i); const x = guideOf(t.app)!, at = `${q.id} ${q.goals[i].text}：${x.text}`; expect(x.quest.id, at).toBe(q.id); expect(x.i, at).toBe(i); const g = q.goals[i].g; if (g.t === 'have' && t.store.bag.value.reduce((n, s) => n + (s?.id === g.item ? s.n : 0), 0) >= g.n) { expect(x.text, at).toBe(''); continue; }
        expect(x.text, at).toBeTruthy(); expect(span(x.text), at).toBeLessThanOrEqual(SPAN); expect(x.text, at).not.toMatch(touch ? PCKEY : TOUCHKEY); if (x.war) expect(span(x.war), at).toBeLessThanOrEqual(16); n++;
      } expect(n).toBeGreaterThan(130);
    }, 60000);
  it('炉子在别界的家里：说回去用或再造，不当作没有', () => { const t = play(); t.cheat('worlds all'); t.cheat('tech tech_smelt'); t.cheat('give copperore 40'); t.cheat('give coal 20'); t.on('m10', 2); expect(guideOf(t.app)!.text).toContain('先造熔炉');
    const oven = 987654; t.store.ents.set(oven, { ...[...t.store.ents.values()][0], id: oven, v: { k: 'bld', def: 'furnace', data: { on: true } } } as never); t.run(0.5); expect(guideOf(t.app)!.text).toMatch(/走近熔炉|领取/); t.cheat('world ember'); t.store.ents.delete(oven); t.run(1); expect(guideOf(t.app)!.text).toBe('熔炉在青岚界：从星门回去做，或在这里再造一座。'); expect(guideOf(t.app)!.away).toBe('青岚界'); });
  it('缺的东西要打灵兽才掉：说去打谁，不支去别界、不说留意宝箱', () => {
    const t = play(); t.on('m06', 1); const bld = 987654; t.store.ents.set(bld, { ...[...t.store.ents.values()][0], id: bld, v: { k: 'bld', def: 'campfire', data: { on: true } } } as never); resetGuide(); const x = guideOf(t.app)!; expect(x.text).toMatch(/缺兽肉 \d.*打倒.+会掉/); expect(x.away).toBeUndefined(); expect(x.seek).toBeTruthy();
  });
  it('门还没开的界：说清去找谁、接哪桩才开得了门', () => {
    const t = play(); t.store.progress.value = { ...t.store.progress.value, worlds: ['verdant', 'ember', 'frost'] as never }; const at = () => { t.store.progress.value = { ...t.store.progress.value, worlds: ['verdant', 'ember', 'frost'] as never }; resetGuide(); return guideOf(t.app)!; }; t.on('m29'); let x = at(); expect(x.text).toMatch(/沧溟界的门还没开.*江叟.*渔火故人·其一/); expect(x.go?.id).toBe('npc_jiangsou'); expect(span(x.text)).toBeLessThanOrEqual(SPAN);
    t.cheat('worlds all'); t.cheat('world frost'); t.run(2); t.on('m29'); x = at(); expect(x.text).toMatch(/沧溟界的门还没开.*青岚界.*江叟/); expect(x.away).toBe('青岚界'); expect(span(x.text)).toBeLessThanOrEqual(SPAN);
  });
  it('目标达成就不再说；主线全部达成时一句不留，要复命的只说去找谁', () => {
    const t = play(), all = (id: string) => { t.on(id, 99); t.store.quests.value = { active: [{ ...t.store.quests.value.active[0], done: true }], done: [] }; resetGuide(); return guideOf(t.app)!; }; t.cheat('worlds all');
    for (const q of QUESTS) { const x = all(q.id); expect(x.i, q.id).toBe(q.goals.length); if (q.npc) expect(x.text, q.id).toContain(getNpc(q.npc)!.name); else expect(x.text, q.id).toBe(''); expect(x.item ?? '', q.id).toBe(''); if (!q.npc) expect(guideAim(t.app), q.id).toBeNull(); }
  });
  it('骑乘、变身、自己的兵器：一步一句，缺哪样说哪样', () => {
    const t = play(), say = () => { t.run(0.5); resetGuide(); return guideOf(t.app)!.text; }, put = (slot: string, sp: string) => { t.g.cmd({ c: 'loadout', slot, uid: t.g.p.save.beasts.find(b => b.sp === sp)!.uid } as never); t.run(0.5); }; t.cheat('god'); t.on('m_ride', 1); expect(say()).toMatch(/4 级才有这个位/);
    t.cheat('lv 4'); t.cheat('beast leafox 4'); t.cheat('beast mossbun 4'); expect(say()).toMatch(/「坐骑」位/); t.on('m_ride', 2); expect(say(), '坐骑位还空着').toMatch(/「坐骑」位/); put('core', 'leafox'); expect(say()).toMatch(/按 H 骑上去/);
    t.on('m_morph'); expect(say(), '一只也没有：先放兵位').toMatch(/「兵」位/); put('weapon', 'leafox'); expect(say(), '一只不够：再放遁位').toMatch(/「遁」位/); put('wing', 'mossbun'); expect(say()).toMatch(/攒满真气（现在 \d+%），满了按 V 变身/);
    injectDefs('item', ['sword', 'bow'].flatMap(k => [0, 1].map(tier => ({ id: `tg_${k}_${tier}`, name: (tier ? '赤铜' : '青木') + k, desc: '', cat: 'mat', rarity: 1, stack: 1, value: 1, wear: { slot: 'hand', tier, lv: tier ? 5 : 1, weapon: k } }))) as never);
    t.on('m_arm'); const mine = ['sword', 'bow'].map(k => ({ id: `tg_${k}_1`, out: { id: `tg_${k}_1`, n: 1 }, in: [{ id: 'copperbar', n: 3 }], station: 'workbench', sec: 1 })), had = RECIPES.length, was = RECIPES.filter(r => getItem(r.out.id)?.wear); for (const r of was) RECIPES.splice(RECIPES.indexOf(r), 1); RECIPES.push(...mine as never[]);
    const lv = (n: number) => { t.store.profile.value = { ...t.store.profile.value!, lv: n, wear: { hand: 'tg_bow_0' } } as never; resetGuide(); return guideOf(t.app)!; };
    try { t.run(0.5); expect(lv(4).text).toMatch(/5 级才用得了/); expect(lv(5).text, '手里是弓就先教打弓').toMatch(/工作台|赤铜bow/); t.store.bag.value = [{ id: 'tg_bow_0', n: 1 }]; expect(lv(5).text, '木头的不顶用').not.toMatch(/选中/); t.store.bag.value = [{ id: 'tg_sword_1', n: 1 }]; expect(lv(5)).toMatchObject({ text: '按 Tab 打开行囊，选中「赤铜sword」拿上。', open: { bag: { item: 'tg_sword_1' } } }); }
    finally { for (const r of mine) RECIPES.splice(RECIPES.indexOf(r as never), 1); RECIPES.push(...was); } expect(RECIPES.length).toBe(had);
  });
  it('做完一项，说的就是下一项', () => {
    const t = play(), at = () => { t.run(0.5); return guideOf(t.app)!; }; expect(at().text).toContain('树'); t.on('m01', 1); expect(at().text).toContain('石'); expect(at().text).not.toContain('树'); t.on('m01', 2); expect(at().text).toContain('草'); expect(at().text).not.toMatch(/树|石/);
  });
  it('种田：目标只数收成，提示随翻地、播种、浇水、等熟、收割一步步换，不催着种别的', () => {
    const t = play(); t.app.settings.touch.value = true; const w = t.g.w(), q = QUESTS.find(q => q.id === 'm08')!; expect(q.goals[2]).toEqual({ text: '收获作物', g: { t: 'harvest', n: 4 } });
    t.cheat('god'); for (const c of ['give hoe1 1', 'give can1 1', 'give seed_radish 5', 'give seed_rice 4']) t.cheat(c); t.on('m08', 2); const say = () => { t.run(0.6); return guideOf(t.app)!.text; };
    const act = (c: object) => { t.g.cmd(c as never); t.run(1.2); }, slot = (id: string) => t.store.bag.value.findIndex(x => x?.id === id), T = w.terrain, y = (x: number, z: number) => T.height(x, z);
    let at: [number, number] | undefined; for (let r = 20; r < 90 && !at; r += 4) for (let a = 0; a < 6.3 && !at; a += .3) { const x = Math.round(t.g.p.x + Math.cos(a) * r) + .5, z = Math.round(t.g.p.z + Math.sin(a) * r) + .5, h = y(x, z); if (h > (T.water ?? -99) + .5 && [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([i, j]) => Math.abs(y(x + i, z + j) - h) < .25) && ![...w.ents.values()].some(e => Math.hypot(e.x - x, e.z - z) < 5)) at = [x, z]; }
    const [x, z] = at!, cells = [[-1, 0], [0, 0], [1, 0], [0, 1]], aim = ([i, j]: number[]) => ({ x: x + i, y: y(x + i, z + j), z: z + j, rot: 0, pitch: .4 }), others = CROPS.map(c => c.name).filter(n => n !== '萝卜'); place(w, t.g.p, x, z - 1.6); t.run(0.5);
    const seen: string[] = [], step = (re: RegExp) => { const s = say(); expect(s).toMatch(re); for (const n of others) expect(s, '点了别的作物的名').not.toContain(n); expect(seen).not.toContain(s); seen.push(s); };
    let road: [number, number] | undefined; for (let r = 4; r < 80 && !road; r += 2) for (let a = 0; a < 6.3 && !road; a += .2) { const X = t.g.p.x + Math.cos(a) * r, Z = t.g.p.z + Math.sin(a) * r; if (T.biome(X, Z) === 'path') road = [X, Z]; }
    place(w, t.g.p, ...road!); expect(say(), '站在土路上要叫人先挪到草地').toMatch(/走到旁边的草地/); place(w, t.g.p, x, z - 1.6); t.run(0.5);
    step(/对着草地.*翻地/); for (const c of cells) act({ c: 'tool', item: 'hoe1', aim: aim(c) }); step(/播/); for (const c of cells) act({ c: 'useItem', slot: slot('seed_radish'), aim: aim(c) }); step(/浇水/);
    for (const c of cells) for (let i = 0; i < 4; i++) act({ c: 'tool', item: 'can1', aim: aim(c) }); step(/等它长熟/);
    /* 等的工夫走远了：说已经种下、指回田里，不从头教翻地 */ { let far: [number, number] | undefined; for (let a = 0; a < 6.3 && !far; a += .3) { const X = x + Math.cos(a) * 150, Z = z + Math.sin(a) * 150; if (Math.abs(X) < 240 && Math.abs(Z) < 240) far = [X, Z]; } place(w, t.g.p, ...far!); expect(say()).toMatch(/已经种下了，约 \d+ 分钟后熟/); const to = guideAim(t.app)!; expect(Math.hypot(to.x - x, to.z - z)).toBeLessThan(4); place(w, t.g.p, x, z - 1.6); expect(say()).toMatch(/等它长熟/); }
    t.cheat('skip 200'); for (const c of cells) for (let i = 0; i < 4; i++) act({ c: 'tool', item: 'can1', aim: aim(c) }); t.cheat('skip 400'); step(/收割/); t.on('m08', 3); expect(say()).toBe('');
  }, 30000);
});
describe('特殊提示', () => {
  it('没事不说；饿了、满了才说；一次性的说过便不再说，要命的隔几分钟再提醒', () => {
    const t = play(), once = new Set<string>(), last = new Map<string, number>(), pick = (now: number) => pickTip(t.app, now, once, last)?.id; expect(pick(0)).toBeUndefined();
    t.cheat('hunger 20'); expect(pick(0)).toBe('hungry'); once.add('hungry'); expect(pick(0)).toBeUndefined(); t.cheat('hunger 3'); expect(pick(0)).toBe('starve'); last.set('starve', 0); expect(pick(60000)).toBeUndefined(); expect(pick(300000)).toBe('starve');
    t.cheat('hunger 90'); expect(pick(9e6)).toBeUndefined(); t.store.bag.value = t.store.bag.value.map(x => x ?? { id: 'wood', n: 1 }); expect(pick(9e6)).toBe('full');
  });
  it('变身、骑乘、装备各在头一次能用时说一句：没条件不说，说过不再说', () => {
    injectDefs('item', [0, 1].map(tier => ({ id: 'tg_arm_' + tier, name: '试剑' + tier, desc: '', cat: 'mat', rarity: 1, stack: 1, value: 1, wear: { slot: 'hand', tier, lv: tier ? 5 : 1, weapon: 'sword' } })) as never);
    const t = play(), once = new Set<string>(), last = new Map<string, number>(), pick = () => { t.run(0.5); return pickTip(t.app, 0, once, last)?.id; }, put = (slot: string, sp: string) => { t.g.cmd({ c: 'loadout', slot, uid: t.g.p.save.beasts.find(b => b.sp === sp)!.uid } as never); t.run(0.5); };
    t.cheat('god'); t.cheat('lv 4'); t.cheat('beast leafox 4'); t.cheat('beast mossbun 4'); expect(pick()).toBeUndefined(); put('core', 'leafox'); expect(pick()).toBe('ride'); once.add('ride'); expect(pick()).toBeUndefined();
    const bag = (id: string) => { t.store.bag.value = [{ id, n: 1 }, ...t.store.bag.value.slice(1)]; return pickTip(t.app, 0, once, last)?.id; }; const mine = (x: object) => { t.store.profile.value = { ...t.store.profile.value!, ...x } as never; }; mine({ wear: { hand: 'tg_arm_0' } }); expect(bag('tg_arm_0'), '一样的不提').toBeUndefined(); expect(bag('tg_arm_1'), '等级不够不提').toBeUndefined(); mine({ lv: 5 }); expect(bag('tg_arm_1')).toBe('wear'); once.add('wear'); expect(bag('tg_arm_1')).toBeUndefined();
    t.store.vit.value = { ...t.store.vit.value!, ult: 100 }; const lo = t.store.loadout.value!; t.store.loadout.value = { ...lo, compiled: { ...lo.compiled, ult: {} } } as never; expect(pickTip(t.app, 0, once, last)?.id).toBe('ult'); once.add('ult'); expect(pickTip(t.app, 0, once, last)?.id).toBeUndefined();
  });
  it('变身延长按秒说，不写成百分之四百', () => { expect(statText('ultDur', 4)).toBe('变身延长 +4 秒'); expect(describeStats({ ultDur: 4, ultGain: 0.25 })).toBe('变身延长 +4 秒、真气积攒 +25%'); });
  it('措辞分平台，且不长', () => { const t = play(); for (const touch of [true, false]) { t.app.settings.touch.value = touch; for (const x of TIPS) { const s = x.text(t.app); expect(s, x.id).not.toMatch(touch ? PCKEY : TOUCHKEY); expect(span(s), x.id).toBeLessThanOrEqual(48); } } });
});
describe('视野外的资源', () => {
  it('近处一个不剩：向服务端打听，报出最近一处与重生的时间，且不刷屏', () => {
    const t = play(); t.cheat('give stone 99'); t.cheat('tech tech_smelt'); t.on('m10', 1); const w = t.g.w(); expect(node(guideAim(t.app)!.e)).toBe('mound_clay');
    const l = [...w.ents.values()].filter((e): e is NodeEnt => e.kind === 'node' && e.def.id === 'mound_clay'), D = (e: NodeEnt) => Math.hypot(e.x - t.g.p.x, e.z - t.g.p.z), far = l.sort((a, b) => D(b) - D(a))[0]; for (const e of l) if (e !== far) { e.hp = 0; e.respawnAt = w.time + 900; w.touch(e); } expect(D(far)).toBeGreaterThan(190);
    let x = null as ReturnType<typeof guideAim>; for (let i = 0; i < 60; i++) { t.run(0.5); x = guideAim(t.app); } expect(x?.e).toBeUndefined(); expect(Math.hypot(x!.x - far.x, x!.z - far.z)).toBeLessThan(1); expect(x!.label).toBe('黏土'); const asked = t.sent.filter(c => c === 'seek').length; expect(asked).toBeGreaterThan(2); expect(asked).toBeLessThanOrEqual(7);
    far.hp = 0; far.respawnAt = w.time + 60; w.touch(far); for (let i = 0; i < 20; i++) { t.run(0.5); x = guideAim(t.app); } expect(x!.wait).toBeGreaterThan(20); expect(x!.wait).toBeLessThanOrEqual(60); expect(aimText(t.app, x!, '北')).toContain('秒后长好');
    // 远处有现成的，可脚边那处再等几秒就长好：指脚边
    const near = l.sort((a, b) => D(a) - D(b))[0], mid = svc.spawnNode(w, 'mound_clay', t.g.p.x + 118, t.g.p.z) as NodeEnt; far.respawnAt = w.time + 900; near.respawnAt = w.time + 14; for (let i = 0; i < 14; i++) { t.run(0.5); x = guideAim(t.app); } expect(Math.hypot(x!.x - near.x, x!.z - near.z)).toBeLessThan(1); near.hp = 0; near.respawnAt = w.time + 900; for (let i = 0; i < 16; i++) { t.run(0.5); x = guideAim(t.app); } expect(x!.e?.v.def).toBe('mound_clay'); expect(Math.hypot(x!.x - mid.x, x!.z - mid.z)).toBeLessThan(1);
    // 传送到别处：不等六秒，一秒内改指新处最近的
    const px = t.g.p.x, pz = t.g.p.z, other = svc.spawnNode(w, 'mound_clay', px > 0 ? -200 : 200, pz > 0 ? -200 : 200) as NodeEnt; mid.hp = 0; mid.respawnAt = w.time + 900; other.hp = 0; other.respawnAt = w.time + 20; far.respawnAt = w.time + 24; for (let i = 0; i < 16; i++) { t.run(0.5); guideAim(t.app); } place(w, t.g.p, other.x + (px > 0 ? 90 : -90), other.z); for (let i = 0; i < 6; i++) { t.run(0.2); x = guideAim(t.app); } expect(Math.hypot(x!.x - other.x, x!.z - other.z)).toBeLessThan(1);
    place(w, t.g.p, far.x + 3, far.z); far.hp = far.def.hp; w.touch(far); t.run(1); expect(node(guideAim(t.app)!.e)).toBe('mound_clay');
  });
  it('小地图边缘：四边等于半宽，左下角比其余三角更靠外，都不越出方框', () => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(rim(x, y, 50)).toBeCloseTo(50);
    expect(rim(-1, 1, 50)).toBeGreaterThan(rim(1, 1, 50)); expect(rim(1, -1, 50)).toBeCloseTo(rim(1, 1, 50));
    for (let a = 0; a < 6.28; a += .05) { const c = Math.cos(a), s = Math.sin(a), r = rim(c, s, 50); expect(Math.max(Math.abs(c * r), Math.abs(s * r))).toBeLessThanOrEqual(50.001); expect(r).toBeGreaterThanOrEqual(49.99); }
  });
});
