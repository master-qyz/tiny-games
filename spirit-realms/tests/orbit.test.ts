import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { lab } from './lab';
import { svc } from '../src/sim/services';
import type { AnimState } from '../src/client/contract';
import type { HumanExt } from '../src/client/render/models/human';

const pen: unknown = new Proxy(() => {}, { get: () => pen, apply: () => pen, set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => pen }) };
(globalThis as { Path2D?: unknown }).Path2D ??= function () { return pen; };
const { createHuman } = await import('../src/client/render/models/human');
const { Orbit, nearestThree, orbitLimit } = await import('../src/client/render/models/human/orbit');
const { soulFx } = await import('../src/client/render/models/gear/ghost');
const human = () => createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }) as HumanExt;
const idle: AnimState = { anim: 'idle', speed: 0, t: 0, orbit: { mode: 'all' } };
const full = { armor: 'leafox', wing: 'leafox', relic: 'leafox' };
const draw = (h: HumanExt) => {
  const root = h.root.getObjectByName('orbit'); let calls = 0, tris = 0;
  root?.traverseVisible(o => { if (o instanceof THREE.Mesh) { calls++; tris += o.geometry.drawRange.count / 3; } });
  return { calls, tris };
};

describe('环绕', () => {
  it.each(['armor', 'wing'] as const)('%s 零前摇的幻技当场结算，合甲在随后 0.2 秒内完成', slot => {
    const { p, w, fx } = lab(), b = svc.newInst('leafox', 20, {}); p.save.lv = 20; p.save.beasts = [b]; p.save.presets[0] = { [slot]: b.uid }; p.save.preset = 0; svc.recompile(p); p.sp = 100;
    const sk = p.compiled.skills[slot]!;
    p.compiled.skills[slot] = { ...sk, cast: 0, ops: [{ op: 'buff', who: 'self', dur: 1, name: '试甲', stats: { atk: .1 } }] };
    const h = human(); h.setGear({ [slot]: 'leafox' }); h.update(.01, idle);
    expect(svc.castSkill(w, p, slot, { x: p.x, y: p.y, z: p.z + 2, rot: 0, pitch: 0 })).toBe(true);
    expect(fx.some(f => f.f === 'cast' && f.key === slot)).toBe(true);
    expect(p.buffs.some(b => b.name === '试甲')).toBe(true);
    h.reveal(slot, 0); h.update(.08, idle); expect(draw(h).tris).toBeGreaterThan(0); h.update(.12, idle);
    expect(draw(h).tris).toBe(0); expect(h.gear(slot)!.shell!.level(slot === 'armor' ? 'armor' : 'step')).toBe(1);
    for (let i = 0; i < 8; i++) h.update(.1, idle);
    expect(draw(h).tris).toBeGreaterThan(0); h.dispose();
  });
  it('空位与兵不环绕，设置只留器和收起各自生效', () => {
    const h = human(); h.setGear({ weapon: 'leafox' }); h.update(.01, idle); expect(draw(h).calls).toBe(0);
    h.setGear(full); h.settle(); h.update(.01, idle); const all = draw(h).tris;
    h.update(.01, { ...idle, orbit: { mode: 'relic' } }); expect(draw(h).tris * 3).toBe(all);
    for (const s of [{ anim: 'swim' }, { anim: 'dead' }, { downed: true }, { orbit: { mode: 'off' } }] as const) { h.update(.01, { ...idle, ...s }); expect(draw(h).calls).toBe(0); }
    h.setGear({}); h.update(.01, idle); expect(draw(h).calls).toBe(0); h.dispose();
  });
  it('仅冷却的那件变小变暗减速，恢复时闪一次，工作时收敛', () => {
    const h = human(); h.setGear(full); const o = new Orbit(s => h.gear(s) ?? undefined), [a, b] = o.flights;
    a.advance(.1, true, 0, 0); b.advance(.1, false, 0, 0);
    expect(a.light).toBeLessThan(b.light); expect(a.size).toBeLessThan(b.size); expect(a.t).toBeLessThan(b.t);
    a.advance(.01, false, 0, 0); expect(a.light).toBeGreaterThan(1);
    for (let i = 0; i < 5; i++) a.advance(.1, false, 0, 0);
    expect(a.light).toBe(1); a.advance(.1, false, 1, 0);
    expect(a.size).toBeCloseTo(.6); expect(a.light).toBeCloseTo(.4); expect(a.p.z).toBeLessThan(0);
    o.dispose(); h.dispose();
  });
  it('跟随镜头补偿远近，近景原尺寸，收敛停在肩外上方', () => {
    const h = human(); h.setGear(full);
    const gear = (sl: keyof typeof full) => h.gear(sl) ?? undefined, o = new Orbit(gear), camera = new THREE.PerspectiveCamera(62);
    h.root.add(o.root);
    const face = new THREE.Vector3(0, 1.6, 0), level = { k: 0, up: false };
    const step = (d: number, quiet = false) => {
      camera.position.set(0, 1.6, -d); camera.lookAt(face); camera.updateMatrixWorld();
      o.update(.1, { ...idle, orbit: { mode: 'all', camera, quiet } }, face, gear, { armor: level, wing: level, relic: level }, (_, p) => p.set(0, 1.2, 0), null, 1);
    };
    step(2); for (const q of o.flights) expect(q.size).toBe(1);
    step(6.2);
    for (const q of o.flights) {
      const ratio = .19 * q.size * 6.2 / (6.2 + q.p.z) / 1.7;
      expect(ratio).toBeGreaterThan(.2); expect(ratio).toBeLessThan(.25);
    }
    // 锚点刻意放在背心，检查回程的四瓣和尾迹都从侧边出来。
    level.k = .6; step(6.2);
    const geo = (o.root.children[0] as THREE.Mesh).geometry;
    const xs = Array.from({ length: geo.drawRange.count / 1.5 }, (_, i) => Math.abs(geo.attributes.position.getX(i)));
    expect(xs.length).toBeGreaterThan(0); expect(Math.min(...xs)).toBeGreaterThan(.34);
    level.k = 0;
    for (let j = 0; j < 6; j++) step(6.2, true);
    for (const q of o.flights) {
      expect(Math.abs(q.p.x)).toBeGreaterThan(.7); expect(q.p.z).toBeLessThan(-.25);
      expect(q.p.y).toBeGreaterThan(1.55); expect(q.light).toBeCloseTo(.4);
    }
    o.dispose(); h.dispose();
  });
  it('同帧跟人，转镜头、横跑、急停、跳和闪避时三件不换边，低帧率也不甩出', () => {
    const h = human(); h.setGear(full);
    const camera = new THREE.PerspectiveCamera(62, 844 / 390), v = new THREE.Vector3(), start: THREE.Vector2[] = [], prev: THREE.Vector2[] = [];
    for (let i = 0; i <= 240; i++) {
      const yaw = Math.min(i, 90) * Math.PI / 45, x = i < 90 ? 0 : i < 150 ? 4 * Math.sin((i - 90) * Math.PI / 30) : i < 210 ? 0 : Math.min(5, (i - 210) * .6);
      const y = i < 150 || i >= 210 ? 0 : 1.3 * Math.abs(Math.sin(i * Math.PI / 30));
      h.root.position.set(x, y, 0); h.root.rotation.y = i < 90 ? 0 : x > 0 ? -1.57 : 1.57;
      camera.position.set(x - 6 * Math.sin(yaw), y + 3, -6 * Math.cos(yaw)); camera.lookAt(x, y + 1.5, 0); camera.updateMatrixWorld();
      h.update(i % 17 ? 1 / 30 : .25, { ...idle, anim: i < 90 ? 'idle' : i < 150 ? 'run' : i === 150 ? 'idle' : i < 210 ? 'jump' : 'dodge', speed: i < 90 || i === 150 ? 0 : 8, orbit: { mode: 'all', camera, local: true } });
      const root = h.root.getObjectByName('orbit')!, geo = (root.children[0] as THREE.Mesh).geometry;
      expect(geo.drawRange.count).toBe(3 * 40 * 6);
      root.updateWorldMatrix(true, false);
      const screen = () => { v.applyMatrix4(root.matrixWorld).project(camera); return new THREE.Vector2(v.x * 422, v.y * 195); };
      v.set(0, 0, 0); const foot = screen(); v.set(0, 1.7, 0); const height = screen().distanceTo(foot);
      for (let j = 0; j < 3; j++) {
        // 未起飞时每件 40 个四边形，着色器加偏移之前的 position 就是中心。
        v.fromBufferAttribute(geo.attributes.position, j * 160);
        expect(Math.hypot(v.x, v.z)).toBeGreaterThan(.479);
        const p = screen().sub(foot).divideScalar(height); start[j] ??= p;
        expect(p.x * (j ? 1 : -1)).toBeGreaterThan(.36);
        expect(p.distanceTo(start[j])).toBeLessThanOrEqual(.08);
        expect(p.distanceTo(prev[j] ?? p)).toBeLessThanOrEqual(.015); prev[j] = p;
      }
    }
    h.dispose();
  });
  it('旁人的法器用人物朝向，观察者绕过去不会带动它', () => {
    const h = human(); h.setGear(full); const camera = new THREE.PerspectiveCamera(62);
    const gear = (sl: keyof typeof full) => h.gear(sl) ?? undefined, o = new Orbit(gear), level = { k: 0, up: false };
    h.root.add(o.root);
    const pos = (yaw: number) => {
      camera.position.set(Math.sin(yaw) * 6, 2, Math.cos(yaw) * 6); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
      o.update(.1, { ...idle, orbit: { mode: 'all', camera, local: false } }, new THREE.Vector3(0, 1.6, 0), gear, { armor: level, wing: level, relic: level }, (_, p) => p, null, 1);
      // 侧面与脸重叠的那件会被裁去，不能用裁剪后的顶点序号辨认它。
      return o.flights.map(q => q.p.clone());
    };
    const a = pos(0);
    for (const yaw of [1, 2, 3, 4, 5, 6]) pos(yaw).forEach((p, i) => {
      expect(p.x).toBe(a[i].x); expect(p.z).toBe(a[i].z); expect(Math.abs(p.y - a[i].y)).toBeLessThan(.043);
    });
    o.dispose(); h.dispose();
  });
  it('一位换下后不遗留环绕；重新装回能继续施法，变身收起的器能展开', () => {
    const h = human(); h.setGear(full); h.update(.05, idle);
    const count = draw(h).tris;
    h.setGear({ ...full, wing: undefined }); h.update(.05, idle); expect(draw(h).tris).toBe(count * 2 / 3);
    h.setGear(full); h.settle(); h.setMorph('leafox'); h.update(.2, idle);
    expect(h.gear('relic')!.lit).toBe(false); h.reveal('relic', .4); h.update(.2, idle);
    expect(h.gear('relic')!.lit).toBe(true); expect(h.anchors.relic.position.z).toBeGreaterThan(.2);
    expect(draw(h).calls).toBe(0); h.dispose();
  });
  it('三十米内只取最近三名，等距按编号，关和只留器优先', () => {
    const players = [30, 3, 31, 2, 3, 1].map((d, id) => ({ d, id })), near = nearestThree(players);
    expect(near).toEqual([5, 3, 1]);
    expect(players.map(p => orbitLimit('all', near, p.id, p.d))).toEqual(['relic', 'all', 'off', 'all', 'relic', 'all']);
    expect(orbitLimit('off', near, 5, 1)).toBe('off'); expect(orbitLimit('relic', near, 3, 2)).toBe('relic');
  });
  it.each([false, true])('高档细节 %s，含发光和三件同时飞行仍然两绘制、至多 1200 三角，变身不重复悬浮', rich => {
    const h = human(), prev = soulFx.rich; soulFx.rich = rich;
    try {
      h.setGear(full); h.update(.05, idle); expect(draw(h).calls).toBe(2);
      h.setMorph('leafox'); let peak = 0;
      for (let i = 0; i < 75; i++) {
        h.update(1 / 60, { ...idle, rise: { at: 0, t: i / 60 } });
        const d = draw(h); expect(d.calls).toBeLessThanOrEqual(2); peak = Math.max(peak, d.tris);
      }
      expect(peak).toBeGreaterThan(0); expect(peak).toBeLessThanOrEqual(1200);
      h.update(.1, idle); expect(draw(h).calls).toBe(0);
      h.setMorph(null); for (let i = 0; i < 3; i++) h.update(.25, idle); expect(draw(h).calls).toBe(2);
      expect(h.gear('armor')!.shells.every(x => !x.root.visible)).toBe(true);
    } finally { h.dispose(); soulFx.rich = prev; }
  });
});
