import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { lab } from './lab';
import { svc } from '../src/sim/services';
import type { AnimState } from '../src/client/contract';
import type { HumanExt } from '../src/client/render/models/human';

const pen: unknown = new Proxy(() => {}, { get: () => pen, apply: () => pen, set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => pen }) };
(globalThis as { Path2D?: unknown }).Path2D ??= function () { return pen; };
(globalThis as { innerWidth?: number }).innerWidth ??= 844; (globalThis as { innerHeight?: number }).innerHeight ??= 390;
const { createHuman } = await import('../src/client/render/models/human');
const { nearestThree, orbitLimit } = await import('../src/client/render/models/human/orbit');
type Orbit = import('../src/client/render/models/human/orbit').Orbit;
const { Drift } = await import('../src/client/render/models/human/drift');
const V = THREE.Vector3, full = { armor: 'leafox', wing: 'leafox', relic: 'leafox', core: 'mossbun' };
const camera = new THREE.PerspectiveCamera(62, 844 / 390, .1, 200);
const idle: AnimState = { anim: 'idle', speed: 0, t: 0, orbit: { mode: 'all', camera, local: true } };
/** 一个人站在场景里，镜头在身后；go(步数, 每步位移) 让人走起来 */
function stand(gear: Record<string, string> = full) {
  const scene = new THREE.Scene(), h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }) as HumanExt; scene.add(h.root); h.setGear(gear); h.settle();
  const look = () => { const p = h.root.position; camera.position.set(p.x, p.y + 3, p.z - 6); camera.lookAt(p.x, p.y + 1.5, p.z); camera.updateMatrixWorld(); };
  const go = (n: number, dt = 1 / 60, move?: (i: number) => void, s: Partial<AnimState> = {}) => { for (let i = 0; i < n; i++) { move?.(i); look(); h.update(dt, { ...idle, ...s }); if (s.ride) h.alignOrbit!({ ...idle, ...s }, dt); } };
  const orbit = () => h.root.getObjectByName('orbit')?.userData.orbit as Orbit; look();
  return { h, go, orbit, it: (k: number) => orbit().items[k], draw: () => { let calls = 0, tris = 0; h.root.getObjectByName('orbit')?.traverseVisible(o => { if (o instanceof THREE.Mesh) { calls++; tris += o.geometry.drawRange.count / 3; } }); return { calls, tris }; } };
}

describe('弹簧跟随', () => {
  const run = (fps: number, speed: number, sec = 4) => {
    const d = new Drift(), dt = 1 / fps, a0 = new V(), a1 = new V(), g0 = new V(), g1 = new V(), off = new V(1.1, 1.3, 0), log: number[] = []; d.place(off); g1.copy(off);
    for (let i = 1; i <= sec * fps; i++) { a0.copy(a1); g0.copy(g1); a1.z = speed * Math.min(2, i * dt); g1.copy(a1).add(off); d.chase(dt, g0, g1, a0, a1); log.push(g1.z - d.p.z); } return log;
  };
  it('人越快甩得越开，跑步甩开一米以上；停下后一秒内追上，不来回冲过头', () => {
    const walk = run(60, 5), sprint = run(60, 8.2), ride = run(60, 13), at = (a: number[]) => a[2 * 60 - 1];
    expect(at(walk)).toBeGreaterThan(.8); expect(at(sprint)).toBeGreaterThan(at(walk) + .3); expect(at(ride)).toBeGreaterThan(at(sprint) + .3); expect(at(ride)).toBeLessThan(3);
    for (const a of [walk, sprint, ride]) { expect(Math.abs(a[3 * 60])).toBeLessThan(.12); expect(Math.min(...a)).toBeGreaterThan(-.12); }
  });
  it('离得远追得快，近了慢下来', () => {
    const a = run(60, 8.2).slice(2 * 60 - 1), v = a.slice(1).map((x, i) => a[i] - x), top = v.indexOf(Math.max(...v));
    expect(top).toBeLessThan(12); for (let i = top + 4; i < 36; i++) expect(v[i]).toBeLessThanOrEqual(v[i - 1] + 1e-6);
  });
  it.each([20, 30, 144])('%i 帧与 60 帧走的是同一条路', fps => { const a = run(60, 8.2), b = run(fps, 8.2); for (const t of [1, 2, 2.25, 3]) expect(b[Math.round(t * fps) - 1]).toBeCloseTo(a[Math.round(t * 60) - 1], 1); });
  it('人迎面冲过来时从身边绕开，不穿过身体', () => {
    const d = new Drift(), a0 = new V(), a1 = new V(), g0 = new V(), g1 = new V(0, 1.3, 1.1); d.place(g1); let near = 9;
    for (let i = 0; i < 90; i++) { a0.copy(a1); g0.copy(g1); a1.z += 8.2 / 60; g1.set(0, 1.3, a1.z + 1.1); d.chase(1 / 60, g0, g1, a0, a1); near = Math.min(near, Math.hypot(d.p.x - a1.x, d.p.z - a1.z)); }
    expect(near).toBeGreaterThan(.38); expect(Math.abs(d.p.z - a1.z - 1.1)).toBeLessThan(2.2);
  });
});

describe('环绕', () => {
  it('四件绕着人慢慢转，彼此隔开，离人始终一米上下，没有一步跳动', () => {
    const w = stand(); w.go(30); const ang = (k: number) => Math.atan2(w.it(k).p.x, w.it(k).p.z), a0 = [0, 1, 2, 3].map(ang), last = [0, 1, 2, 3].map(k => w.it(k).p.clone()); let hop = 0;
    for (let n = 0; n < 300; n++) { w.go(1); for (let k = 0; k < 4; k++) { const p = w.it(k).p; hop = Math.max(hop, p.distanceTo(last[k])); last[k].copy(p); const r = Math.hypot(p.x, p.z); expect(r).toBeGreaterThan(.75); expect(r).toBeLessThan(1.5); for (let j = 0; j < k; j++) expect(p.distanceTo(w.it(j).p)).toBeGreaterThan(.7); } }
    expect(hop).toBeLessThan(.02); for (let k = 0; k < 4; k++) { const d = Math.atan2(Math.sin(ang(k) - a0[k]), Math.cos(ang(k) - a0[k])); expect(Math.abs(d)).toBeGreaterThan(1.6); expect(Math.abs(d)).toBeLessThan(2.9); } w.h.dispose();
  });
  it('只认世界坐标：人原地转身，法器不跟着扫；人走了，法器先留在原处', () => {
    const w = stand(); w.go(60); const a = w.it(0).p.clone(); w.go(12, 1 / 60, i => { w.h.root.rotation.y = i * .5; }); expect(w.it(0).p.distanceTo(a)).toBeLessThan(.16);
    const b = w.it(0).p.clone(); w.go(6, 1 / 60, () => { w.h.root.position.z += 8.2 / 60; }); expect(w.it(0).p.z - b.z).toBeLessThan(.82 * .4); w.go(60, 1 / 60, () => { w.h.root.position.z += 8.2 / 60; }); const behind = [0, 1, 2, 3].map(k => w.h.root.position.z - w.it(k).p.z); expect(behind.reduce((x, y) => x + y) / 4).toBeGreaterThan(1); w.h.dispose();
  });
  it('换世界、传送直接就位，闪现则自己追过来', () => {
    const w = stand(); w.go(30); w.h.root.position.x = 90; w.go(1); expect(Math.hypot(w.it(1).p.x - 90, w.it(1).p.z)).toBeLessThan(1.6);
    w.h.root.position.x = 98; w.go(1); expect(98 - w.it(1).p.x).toBeGreaterThan(4); w.go(60); expect(Math.hypot(w.it(1).p.x - 98, w.it(1).p.z)).toBeLessThan(1.8); w.h.dispose();
  });
  it('没放灵兽的位置没有法器，坐骑令跟着坐骑位；设置与倒地、下水各自生效', () => {
    const w = stand({ weapon: 'leafox' }); w.go(2); expect(w.draw().calls).toBe(0); w.h.setGear({ core: 'mossbun' }); w.go(2); const one = w.draw().tris; expect(one).toBeGreaterThan(0);
    w.h.setGear(full); w.h.settle(); w.go(2); expect(w.draw().tris).toBeGreaterThan(one * 3); expect(w.draw().calls).toBe(2);
    w.go(1, 1 / 60, undefined, { orbit: { mode: 'relic', camera } }); expect(w.draw().tris).toBeLessThan(one * 1.6);
    for (const s of [{ anim: 'swim' }, { anim: 'dead' }, { downed: true }, { orbit: { mode: 'off' } }] as const) { w.go(1, 1 / 60, undefined, s as Partial<AnimState>); expect(w.draw().calls).toBe(0); } w.h.dispose();
  });
  it('冷却的那件变小变暗，好了闪一下', () => {
    const w = stand(), cd = (n: number) => ({ orbit: { ...idle.orbit!, cd: { armor: [n, 10] } as never } }); w.go(20, 1 / 60, undefined, cd(5)); expect(w.it(0).light).toBeLessThan(w.it(1).light); expect(w.it(0).size).toBeLessThan(w.it(1).size); w.go(1, 1 / 60, undefined, cd(0)); expect(w.it(0).light).toBeGreaterThan(1.5); w.h.dispose();
  });
});

describe('飞入与飞出', () => {
  it.each(['armor', 'wing'] as const)('%s 幻技当场结算；法器先飞进身体、闪一下，甲才化开，用完从身体里飞出来', slot => {
    const { p, w, fx } = lab(), b = svc.newInst('leafox', 20, {}); p.save.lv = 20; p.save.beasts = [b]; p.save.presets[0] = { [slot]: b.uid }; p.save.preset = 0; svc.recompile(p); p.sp = 100;
    const sk = p.compiled.skills[slot]!; p.compiled.skills[slot] = { ...sk, cast: 0, ops: [{ op: 'buff', who: 'self', dur: 1, name: '试甲', stats: { atk: .1 } }] };
    expect(svc.castSkill(w, p, slot, { x: p.x, y: p.y, z: p.z + 2, rot: 0, pitch: 0 })).toBe(true); expect(fx.some(f => f.f === 'cast' && f.key === slot)).toBe(true); expect(p.buffs.some(b => b.name === '试甲')).toBe(true);
    const s = stand(), k = slot === 'armor' ? 0 : 1, shell = () => s.h.gear(slot)!.shell!.level(slot === 'armor' ? 'armor' : 'step'), mid = () => s.it(k).p.distanceTo(s.h.root.position.clone().setY(slot === 'armor' ? 1.2 : .1)); s.go(30);
    s.h.reveal(slot, .5); s.go(8); expect(s.it(k).state).toBe('in'); expect(shell()).toBe(0); const flare = () => s.orbit().flare; expect(flare()).toBe(0);
    let hit = 0; for (let i = 0; i < 20 && !hit; i++) { s.go(1); if (s.it(k).state === 'body') hit = i; } expect(hit).toBeGreaterThan(0); expect(mid()).toBeLessThan(.5); expect(flare()).toBeGreaterThan(.9); s.go(12); expect(shell()).toBe(1);
    let out = 0; for (let i = 0; i < 80 && !out; i++) { s.go(1); if (s.it(k).state === 'free') out = 1; } expect(out).toBe(1); expect(mid()).toBeLessThan(.7); expect(flare()).toBeGreaterThan(.9); expect(s.it(k).v.length()).toBeGreaterThan(3); s.go(60); expect(Math.hypot(s.it(k).p.x, s.it(k).p.z)).toBeGreaterThan(.75); expect(shell()).toBe(0); s.h.dispose();
  });
  it('跑着放也追得上：飞入的落点一直贴着人', () => {
    const s = stand(), step = () => { s.h.root.position.z += 8.2 / 60; }; s.go(90, 1 / 60, step); s.h.reveal('armor', .6); s.go(30, 1 / 60, step); expect(s.it(0).state).toBe('body'); expect(s.it(0).p.distanceTo(s.h.root.position.clone().setY(1.2))).toBeLessThan(.5); s.h.dispose();
  });
  it('骑上、骑着放：不飞，闪一下就到位；下来时坐骑令飞出来', () => {
    const s = stand(), ride = { ride: { seat: 'astride' as const, w: 1, bob: 0, lean: 0, go: 0 } }; s.go(30); s.go(1, 1 / 60, undefined, ride); expect(s.it(3).state).toBe('body'); expect(s.orbit().flare).toBeGreaterThan(.9);
    s.h.reveal('armor', .6); s.go(1, 1 / 60, undefined, ride); expect(s.it(0).state).toBe('body'); s.go(3, 1 / 60, undefined, ride); expect(s.h.gear('armor')!.shell!.level('armor')).toBeGreaterThan(.5);
    s.go(1); expect(s.it(3).state).toBe('free'); expect(s.it(3).v.length()).toBeGreaterThan(3); s.h.dispose();
  });
  it('变身时四件一起上身，结束一起飞出', () => { const s = stand(); s.go(10); s.h.setMorph('leafox'); s.go(4); for (let k = 0; k < 4; k++) expect(s.it(k).state).toBe('body'); s.h.setMorph(null); s.go(2); for (let k = 0; k < 4; k++) expect(s.it(k).state).toBe('free'); s.h.dispose(); });
});

it('别人只画最近三个的全套，其余只留器，三十米外不画', () => {
  const near = nearestThree([{ id: 1, d: 9 }, { id: 2, d: 3 }, { id: 3, d: 31 }, { id: 4, d: 5 }, { id: 5, d: 12 }]); expect(near).toEqual([2, 4, 1]);
  expect(orbitLimit('all', near, 2, 3)).toBe('all'); expect(orbitLimit('all', near, 5, 12)).toBe('relic'); expect(orbitLimit('all', near, 2, 31)).toBe('off'); expect(orbitLimit('off', near, 2, 3)).toBe('off');
});
