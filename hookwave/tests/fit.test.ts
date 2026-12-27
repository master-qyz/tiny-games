// 跃水取景：鱼再大、离船再近，整条都在画里，钓手不挡在它身前。
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { backOff, boxOf, hullOf, keepIn, newBox, newHull, sidestep } from '../src/render/fit';

const o = new THREE.Object3D(), hull = newHull(), fish = (L: number, x: number, y: number, z: number, yaw: number, pit: number) => { o.position.set(x, y, z); o.rotation.set(pit, yaw, 0, 'YXZ'); o.updateMatrixWorld(true); return hullOf(o.matrixWorld, L, L * 0.17, hull); };
const cases = [1.2, 1.75, 4, 9].flatMap((L) => [0, 0.8, 1.57, 2.4, 3.1].flatMap((yaw) => [1.44, 1.78, 2.16].map((a) => [L, yaw, a] as [number, number, number])));
/** 真相机投影，不信自己的算法 */
const ndc = (pos: THREE.Vector3, look: THREE.Vector3, fov: number, aspect: number) => { const c = new THREE.PerspectiveCamera(fov, aspect, 0.05, 1000); c.position.copy(pos); c.lookAt(look); c.updateMatrixWorld(); return Math.max(...hull.map((p) => { const q = p.clone().project(c); return Math.max(Math.abs(q.x), Math.abs(q.y)); })); };

describe('跃水取景', () => {
  it.each(cases)('体长 %f 朝向 %f 画幅 %f：退到整条在画内', (L, yaw, aspect) => { const at = new THREE.Vector3(1.5, 1.8, -(2.5 + L * 0.5)), pts = fish(L, at.x, at.y, at.z, yaw, 0.7), pos = new THREE.Vector3(1.2, 3.6, 3.9); backOff(pos, at, pts, 56, aspect, 60); expect(ndc(pos, at, 56, aspect)).toBeLessThan(0.87); });
  it('本来就装得下时一动不动', () => { const at = new THREE.Vector3(0, 1, -12), pts = fish(0.6, 0, 1, -12, 1, 0), pos = new THREE.Vector3(1, 2, 0), p0 = pos.clone(); backOff(pos, at, pts, 46, 1.78, 60); expect(pos.equals(p0)).toBe(true); const look = at.clone(); expect(keepIn(pos, look, pts, 46, 1.78, 1, 66)).toBe(46); expect(look.equals(at)).toBe(true); });
  it.each([1, -1])('人挡在前面就横着让开（鱼在 %i 边）', (side) => { const at = new THREE.Vector3(side * 0.5, 2, -6), pts = fish(1.7, at.x, at.y, at.z, 1.3, 0.3), head = new THREE.Vector3(0, 2.4, 0), pos = new THREE.Vector3(side * 0.6, 3, 4), right = new THREE.Vector3(1, 0, 0); let m = 0; for (let i = 0; i < 4; i++) { const k = sidestep(pos, at, pts, head, side, 9); m += k; pos.addScaledVector(right, k); } expect(m * side).toBeGreaterThan(0.2); expect(Math.abs(sidestep(pos, at, pts, head, side, 9))).toBeLessThan(0.25); });
  it('镜头没跟上时当帧补回画内，边界处连续', () => { const pts = fish(1.75, 6.5, 2.2, -4, 0.4, 0.9), pos = new THREE.Vector3(0, 3, 4), look = new THREE.Vector3(0, 1.5, -8), f = keepIn(pos, look, pts, 50, 1.78, 1, 66); expect(ndc(pos, look, f, 1.78)).toBeLessThan(0.93); const l0 = new THREE.Vector3(0, 1.5, -8), b = boxOf(pos, l0, fish(1, 4.2, 2, -4, 1.57, 0), newBox()); expect(b.x1).toBeGreaterThan(b.x0); });
});
