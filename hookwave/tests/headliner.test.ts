// Headliner 与 Legends 的行头：穿得上、脱得干净；登场时整条鱼连同钓手都在画面里。
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createFish } from '../src/render/fish/index';
import { HEADLINERS, createHeadliner } from '../src/render/giants/headliner';
import { LEGENDS } from '../src/render/giants/legends';
import { SPECIES_MAP } from '../src/data/species';
import '../src/data/named/index'; // 有名有姓的鱼在这里登记进物种表
import type { FightState } from '../src/sim/fight/api';

const rig = (aspect: number) => {
  const scene = new THREE.Scene(), lamps = new Set<object>(), camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 9000);
  return { scene, lamps, camera, deps: { engine: { scene, camera, q: { level: 'low' }, lights: { add: (l: object) => (lamps.add(l), l), remove: (l: object) => lamps.delete(l) } }, ocean: { heightAt: () => 0, disturb() {}, foam() {} }, fx: { play() {} } } as never };
};
const frame = (t: number, camera: THREE.Camera) => ({ t, dt: 1 / 30, frame: 0, camera }) as never;
const all = [...HEADLINERS, ...Object.keys(LEGENDS).map((k) => 'nm_' + k)];
const fishOf = (id: string, detail: 0 | 1 | 2 = 0) => { const sp = SPECIES_MAP.get(id)!; return createFish(sp, (sp.len[0] + sp.len[1]) / 2, { seed: 1, detail }); };

describe('行头', () => {
  it('八位 Headliner、八位 Deluxe、二十七条 Legends 都有，别的鱼没有', () => { expect(all.length).toBe(43); const r = rig(1.7); for (const id of all) expect(SPECIES_MAP.has(id), id).toBe(true); expect(createHeadliner('sardine', r.deps)).toBeNull(); expect(r.lamps.size).toBe(0); });
  it.each(all)('%s 穿上没有坏顶点，脱下不留东西', (id) => {
    const r = rig(1.7), v = fishOf(id), n0 = v.object.children.length, d = createHeadliner(id, r.deps)!; d.update(frame(1, r.camera), null, v); d.update(frame(1.1, r.camera), null, v); expect(v.object.children.length).toBe(n0 + 1); let tris = 0;
    v.object.children[n0]!.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const p = o.geometry.getAttribute('position'); if (o.name === 'giant-props') { tris += (o.geometry.index?.count ?? p.count) / 3; for (let i = 0; i < p.count * 3; i++) if (!Number.isFinite(p.array[i]!)) throw new Error(id + ' 坏顶点'); } });
    expect(tris).toBeLessThan(60000); expect(r.lamps.size).toBe(1); d.dispose(); expect(v.object.children.length).toBe(n0); expect(r.scene.children.length).toBe(0); expect(r.lamps.size).toBe(0); v.dispose();
  });
});

describe('登场', () => {
  const state = (yaw: number) => ({ phase: 'fight', viewYaw: yaw, boat: { x: 40, z: -25 }, fish: { hooked: true } }) as unknown as FightState;
  it('对话没说完不登场；说完才跃', () => { const r = rig(1.7), v = fishOf('gulliver'), d = createHeadliner('gulliver', r.deps)!; d.hold = true; d.update(frame(1, r.camera), state(0), v); expect(d.entering).toBe(false); d.hold = false; d.update(frame(1.1, r.camera), state(0), v); expect(d.entering).toBe(true); for (let t = 1.1; t < 6; t += 0.1) d.update(frame(t, r.camera), state(0), v); expect(d.entering).toBe(false); expect(d.cam.w).toBe(0); d.dispose(); });
  it.each(HEADLINERS.filter((k) => !k.startsWith('yx_')).flatMap((k) => [[k, 1.78], [k, 1.44], [k, 2.16]] as [string, number][]))('%s 画幅 %f：嘴尖、尾梢、行头顶、钓手都离边一成', (id, aspect) => {
    const r = rig(aspect), v = fishOf(id), d = createHeadliner(id, r.deps)!, L = v.length, h = v.look.h ?? 0.25, yaw = 0.7, who = new THREE.Vector3(40 - Math.sin(yaw) * 5, 3.4, -25 - Math.cos(yaw) * 5), c = new THREE.PerspectiveCamera(50, aspect, 0.1, 9000), p = new THREE.Vector3(); d.who = who; let seen = 0, big = 0;
    for (let t = 0; t < 4.4; t += 0.05) {
      d.update(frame(10 + t, r.camera), state(yaw), v); if (d.cam.w < 0.99) continue; seen++; c.position.copy(d.cam.pos); c.fov = d.cam.fov!; c.lookAt(d.cam.look); c.updateProjectionMatrix(); c.updateMatrixWorld(); const o = v.object; let lo = 9, hi = -9;
      for (const q of [[0, 0, -0.5], [0, 0, 0.5], [0, h * 0.5, 0], [0, -h * 0.5, 0]] as const) { p.set(q[0] * L, q[1] * L, q[2] * L).applyMatrix4(o.matrixWorld); if (p.y < 0) continue; p.project(c); expect(Math.abs(p.x), `${t.toFixed(2)} 横`).toBeLessThan(0.9); expect(Math.abs(p.y), `${t.toFixed(2)} 竖`).toBeLessThan(0.9); lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); }
      p.copy(who).project(c); expect(Math.abs(p.x), `${t.toFixed(2)} 钓手`).toBeLessThan(0.95); big = Math.max(big, hi - lo); expect(c.position.y).toBeGreaterThan(1);
    }
    expect(seen).toBeGreaterThan(40); expect(big, '它得占住画面').toBeGreaterThan(0.45); d.dispose(); v.dispose();
  });
});
