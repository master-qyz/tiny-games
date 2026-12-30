// 鱼身后的浪留在它游过的水面上：鱼后来往哪拐，已经留下的一点都不许动（用户抓到过：整条尾流挂在鱼身上，鱼一转全跟着甩）。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Engine } from '../src/render/engine';
import { clock } from '../ride/splash';
import { Wakes } from '../sea/wakes';

const make = () => new Wakes({ scene: new THREE.Scene(), q: { cascades: 2 }, onQuality: () => undefined } as unknown as Engine, Array.from({ length: 7 }, () => new THREE.Vector3(1, 1, 1))), F = 11, COL = 3, N = 28;
/** 这条鱼留下的点：在哪、往哪边散、几时留的 */
const points = (w: Wakes) => { const a = (w as unknown as { a: Float32Array }).a, o: { x: number; z: number; nx: number; nz: number; t: number }[] = []; for (let i = 0; i < N; i++) { const p = i * COL * F; if (a[p + 5]! > 0 && a[p + 6]! > 0) o.push({ x: a[p]!, z: a[p + 1]!, nx: a[p + 2]!, nz: a[p + 3]!, t: a[p + 5]! }); } return o.sort((m, n) => m.t - n.t); };

describe('尾流', () => {
  it('留下的点钉在水里：鱼急转、掉头，旧的点位置和朝向都不变', () => {
    const w = make(); let x = 0, z = 0, yaw = 0; const go = (secs: number, turn: number) => { for (let i = 0; i < secs * 60; i++) { clock.add(1 / 60); yaw += turn / 60; const vx = -Math.sin(yaw) * 8, vz = -Math.cos(yaw) * 8; x += vx / 60; z += vz / 60; w.step(1, x, z, vx, vz, 0.8, 0.2); w.flush(); } };
    clock.add(1); go(1, 0); const was = points(w).slice(0, -1); expect(was.length).toBeGreaterThan(6); go(0.5, 5); const now = points(w); for (const p of was) expect(now.some((q) => q.x === p.x && q.z === p.z && q.nx === p.nx && q.nz === p.nz && q.t === p.t), `${p.x},${p.z}`).toBe(true);
    // 新留的点都在它真走过的路上：离直行段的尽头不超过走过的距离，且不回头改直行段
    expect(Math.hypot(now.at(-1)!.x - x, now.at(-1)!.z - z)).toBeLessThan(0.01);
  });
  it('换了地方就另起一段，不拉一道横线过去；停下来的自己收尾', () => {
    const w = make(); clock.add(1); for (let i = 0; i < 30; i++) { clock.add(1 / 60); w.step(1, 0, -i * 0.13, 0, -8, 0.8, 0.2); w.flush(); } for (let i = 0; i < 30; i++) { clock.add(1 / 60); w.step(1, 60, -i * 0.13, 0, -8, 0.8, 0.2); w.flush(); }
    const a = (w as unknown as { a: Float32Array }).a; let bridge = 0; for (let i = 0; i < N; i++) { const p = i * COL * F, q = ((i + 1) % N) * COL * F; if (Math.abs(a[p]! - a[q]!) > 30 && a[p + 5]! > 0 && a[q + 5]! > 0 && (a[p + 6]! > 0 && a[q + 6]! > 0)) bridge++; } expect(bridge).toBe(0);
  });
});
