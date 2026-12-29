/** 岔出主线的三课（骑乘、自己的兵器、变身）与改写过的 m31：做得完、不挡主线、老存档不卡不丢 */
import { beforeAll, describe, expect, it } from 'vitest';
import { boot } from './helpers';
import { getQuest, getTech, injectDefs, QUESTS } from '../src/shared/data';
import { SLOT_LV } from '../src/shared/data/elements';
import type { PlayerEnt } from '../src/sim/ents';
import { recompile } from '../src/sim/combat/status';
import { svc } from '../src/sim/services';
import { goalNeed } from '../src/sim/systems/progress/goals';

const LESSONS = { m_ride: 'm11', m_arm: 'm12', m_morph: 'm13' } as Record<string, string>, IDS = Object.keys(LESSONS), LINE = QUESTS.filter(q => q.chapter === 'main' && !LESSONS[q.id]).map(q => q.id);
const on = (p: PlayerEnt) => p.save.quests.map(q => q.id), upTo = (id: string) => LINE.slice(0, LINE.indexOf(id) + 1);
/** 把进度摆到做完某一环的样子，再让任务系统自己接下去 */
const at = (id: string, more: string[] = []) => { const g = boot(), p = g.p; g.run(0.5); p.save.quests = []; p.save.questsDone = [...upTo(id), ...more]; g.run(1.2); return { ...g, g, p }; };
beforeAll(() => { const arm = (id: string, tier: number) => ({ id, name: id, desc: '', cat: 'mat', rarity: 1, stack: 1, value: 1, icon: { shape: 'sword', c1: '#fff', c2: '#fff' }, wear: { slot: 'hand', tier, lv: 1, weapon: 'sword' } }); injectDefs('item', [arm('tl_arm_0', 0), arm('tl_arm_1', 1)] as never); });

describe('三课怎么接', () => {
  it('主线编号与先后一环不动，三课只从主线岔出去，谁也不拿它们当前置', () => {
    expect(LINE).toEqual(Array.from({ length: 49 }, (_, i) => `m${String(i + 1).padStart(2, '0')}`)); LINE.forEach((id, i) => expect(getQuest(id)!.req ?? [], id).toEqual(i ? [LINE[i - 1]] : []));
    for (const id of IDS) expect(getQuest(id)!.req, id).toEqual([LESSONS[id]]); for (const q of QUESTS) for (const r of q.req ?? []) expect(IDS, q.id).not.toContain(r);
  });
  it('一接上就排在主线下一环前头，任务卡先教这一课；两边同时能做', () => { for (const id of IDS) { const { p } = at(LESSONS[id], IDS.slice(0, IDS.indexOf(id))), l = on(p); expect(l[0], id).toBe(id); expect(l, id).toContain(LINE[LINE.indexOf(LESSONS[id]) + 1]); } });
  it('骑乘课：四级、坐骑位上放一只、骑上一次就算完', () => {
    const { g, p } = at('m11'), prog = () => p.save.quests.find(q => q.id === 'm_ride')?.prog; expect(getQuest('m_ride')!.goals.map(x => x.g.t)).toEqual(['level', 'equip', 'ride']); expect(SLOT_LV.core).toBe(4);
    const b = svc.newInst('leafox', 4); svc.giveBeast(p, b, 'capture'); g.cmd({ c: 'loadout', slot: 'core', uid: b.uid }); g.run(1.2); expect(p.save.presets[0].core, '四级以前坐骑位不开').toBeUndefined();
    svc.addXp(p, 5000); p.save.lv = Math.max(4, p.save.lv); g.run(1.2); g.cmd({ c: 'loadout', slot: 'core', uid: b.uid }); g.run(1.2); expect(prog()).toEqual([4, 1, 0]); g.game.bus.emit('ride', { p, sp: 'leafox' }); g.run(1.2); expect(p.save.questsDone).toContain('m_ride');
  });
  it('兵器课：木头的不算，赤铜的拿上就算，之后换下来也不作废', () => {
    const { g, p } = at('m12'); p.save.wear = { hand: 'tl_arm_0' }; g.run(1.2); expect(on(p)).toContain('m_arm'); p.save.wear = {}; g.run(1.2); expect(on(p)).toContain('m_arm'); p.save.wear = { hand: 'tl_arm_1' }; g.run(1.2); expect(p.save.questsDone).toContain('m_arm'); p.save.wear = {}; g.run(1.2); expect(on(p)).not.toContain('m_arm');
  });
  it('变身课：按一次 V 就算；早先变过身的，接到时直接补记', () => {
    const { g, p } = at('m13'); expect(on(p)).toContain('m_morph'); g.game.bus.emit('cast', { w: g.w(), p, key: 'ult' }); g.run(1.2); expect(p.save.questsDone).toContain('m_morph');
    const h = boot(), q = h.p; h.run(0.5); q.save.marks = { ...q.save.marks, cast: 2, 'cast:ult': 2 }; q.save.quests = []; q.save.questsDone = upTo('m13'); h.run(1.2); expect(q.save.questsDone).toContain('m_morph');
  });
});

describe('老存档', () => {
  it('不论停在主线哪一环，原来的任务、进度、顺序都不动，任务卡仍先说主线那一环', () => {
    for (const id of ['m05', 'm12', 'm14', 'm20', 'm31', 'm40', 'm49']) {
      const g = boot(), p = g.p; g.run(0.5); const q = getQuest(id)!, prog = q.goals.map(({ g }) => Math.max(0, goalNeed(g) - 1)); p.save.lv = 3; p.save.questsDone = LINE.slice(0, LINE.indexOf(id)); p.save.quests = [{ id, prog: [...prog] }]; const n = p.save.questsDone.length; g.run(2.4);
      expect(on(p)[0], id).toBe(id); expect(p.save.questsDone.slice(0, n), id).toEqual(LINE.slice(0, n)); p.save.quests[0].prog.forEach((v, i) => expect(v, `${id} 第 ${i + 1} 项`).toBeGreaterThanOrEqual(prog[i]));
      expect(on(p).filter(x => LESSONS[x]).sort(), id).toEqual(IDS.filter(x => LINE.indexOf(LESSONS[x]) < LINE.indexOf(id)).sort());
    }
  });
  it('主线早已做完的也能把三课补上，补完不再有主线', () => {
    const { g, p } = at('m49'); expect(on(p).sort()).toEqual([...IDS].sort()); p.save.lv = 50; p.save.wear = { hand: 'tl_arm_1' }; const b = svc.newInst('leafox', 50); svc.giveBeast(p, b, 'capture'); g.run(1.2); g.cmd({ c: 'loadout', slot: 'core', uid: b.uid }); g.game.bus.emit('ride', { p, sp: 'leafox' }); g.game.bus.emit('cast', { w: g.w(), p, key: 'ult' }); g.run(1.2);
    for (const id of IDS) expect(p.save.questsDone).toContain(id); expect(p.save.quests.filter(q => getQuest(q.id)?.chapter === 'main')).toEqual([]);
  });
  it('m31 目标的种类、次序、个数没变：研究过、放过、差一次变身的，接着变一次就完', () => {
    expect(getQuest('m31')!.goals.map(x => x.g)).toEqual([{ t: 'tech', id: 'tech_core' }, { t: 'equip', slot: 'core', n: 1 }, { t: 'cast', key: 'ult', n: 1 }]);
    const g = boot(), p = g.p; g.run(0.5); p.save.questsDone = [...LINE.slice(0, 30), ...IDS]; p.save.quests = [{ id: 'm31', prog: [1, 1, 0] }]; g.run(1.2); expect(on(p)).toEqual(['m31']); g.game.bus.emit('cast', { w: g.w(), p, key: 'ult' }); g.run(1.2); expect(p.save.questsDone).toContain('m31');
  });
  it('「阵眼」那门科技改成变身多撑四秒：研究过的直接得到，坐骑位靠等级不靠它', () => {
    const t = getTech('tech_core')!; expect(t.unlock).toEqual({ stats: { ultDur: 4 } }); expect([t.tier, t.col, t.insight, t.req]).toEqual([4, 0, 52, ['tech_rune3']]);
    const g = boot(), p = g.p; g.run(0.5); expect(p.stats.mods.ultDur ?? 0).toBe(0); g.game.save.tech.push('tech_core'); recompile(p); g.run(0.2); expect(p.stats.mods.ultDur).toBe(4);
  });
});
