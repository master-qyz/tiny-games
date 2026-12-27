/** 指路：主线一步步该往哪儿采。用真的模拟层喂真的客户端状态，看指引给出的方位、缺料与远处打听 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { const m = new Map<string, string>(), any = globalThis as Record<string, unknown>, none = () => { }; any.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; any.document ??= { hidden: true, addEventListener: none, documentElement: { style: {}, classList: { toggle: none, add: none, remove: none } }, createElement: () => ({ style: {}, getContext: () => null }) }; any.addEventListener ??= none; any.matchMedia ??= () => ({ matches: false, addEventListener: none }); any.innerWidth ??= 1280; any.innerHeight ??= 720; });
import type { App } from '../src/client/app';
import { Store } from '../src/client/state';
import { rim } from '../src/client/ui/hud/minimap';
import { aimText, guideAim, guideOf, resetGuide } from '../src/client/ui/hud/guide';
import { ui } from '../src/client/ui/local';
import { getNode, QUESTS } from '../src/shared/data';
import type { NodeEnt } from '../src/sim/ents';
import { svc } from '../src/sim/services';
import { place } from '../src/sim/systems/progress/move';
import { boot } from './helpers';

/** 一局游戏接上一份客户端状态；clock 让指引的节流按模拟时间走 */
function play(seed = 5) {
  const g = boot(1, seed), store = new Store(), sent: string[] = []; let now = 1000, quest: { id: string; prog: number[] } | null = null; vi.spyOn(performance, 'now').mockImplementation(() => now);
  const flow = () => { const l = JSON.parse(JSON.stringify(g.conn.msgs)); g.conn.clear(); store.recv(l); if (quest) store.quests.value = { active: [quest], done: [] }; store.me.x = g.p.x; store.me.y = g.p.y; store.me.z = g.p.z; }, run = (sec: number) => { for (let i = 0; i < sec * 20; i++) { g.game.tick(); now += 50; } flow(); };
  const app = { store, playing: true, settings: { touch: { value: false } }, ctl: { yaw: 0, hud: { build: { value: null } } }, send: (c: { c: string }) => { sent.push(c.c); g.cmd(c as never); } } as unknown as App;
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
  it('「广场外有晶坳」只在青岚说', () => { const t = play(); t.cheat('give stone 99'); t.cheat('give wood 99'); t.on('m09'); expect(guideOf(t.app)!.text.split('灵枢柱需')[0]).toContain('晶坳'); t.cheat('world frost'); t.run(2); t.on('m09'); expect(guideOf(t.app)!.text.split('灵枢柱需')[0]).not.toContain('晶坳'); });
  it('全部主线：凡是要采要做的目标，不在本界也说得出去哪儿', () => {
    const t = play(); t.cheat('worlds all'); let n = 0;
    for (const q of QUESTS.filter(q => q.chapter === 'main')) for (let i = 0; i < q.goals.length; i++) {
      const g = q.goals[i].g; if (g.t !== 'gather' && g.t !== 'craft' && g.t !== 'build' && g.t !== 'tech') continue; t.on(q.id, i); const x = guideOf(t.app)!; expect(x.i, q.id).toBe(i); expect(x.text, q.id).toBeTruthy(); expect(!!(x.item || x.away || x.seek), `${q.id} ${q.goals[i].text}：${x.text}`).toBe(true); n++;
    } expect(n).toBeGreaterThan(20);
  });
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
