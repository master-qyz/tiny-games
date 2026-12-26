/** 步态：迈左脚时右手在前（不许同手同脚）；走、跑、倒退、侧移都一样 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Animator, type AnimIn } from '../src/client/render/models/human/anim';
import { Skel } from '../src/client/render/models/human/rig';

/** 以 v 的速度朝 dir(0=前 PI=后) 走几秒，返回手与脚前后差的相关系数（-1=完全交替，+1=同手同脚） */
function sync(v: number, dir: number, anim: 'walk' | 'run') {
  const sk = new Skel(), an = new Animator(sk), root = new THREE.Group(); root.add(sk.root); const I: AnimIn = { kind: null, tip: 1, two: null, hold: null, tool: null, swing: 0, twoT: null, wing: null, wingKind: null, npc: false }, z = (n: string) => sk.b(n).getWorldPosition(new THREE.Vector3()).sub(root.position).z, H: number[] = [], F: number[] = [], dt = 1 / 60;
  for (let i = 0; i < 300; i++) { root.position.x += Math.sin(dir) * v * dt; root.position.z += Math.cos(dir) * v * dt; root.updateMatrixWorld(true); an.update(dt, { anim, speed: v, t: i * dt } as never, I, root); root.updateMatrixWorld(true); if (i > 90) { H.push(z('handL') - z('handR')); F.push(z('footL') - z('footR')); } }
  const m = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, h = m(H), f = m(F); let hf = 0, hh = 0, ff = 0; for (let i = 0; i < H.length; i++) { hf += (H[i] - h) * (F[i] - f); hh += (H[i] - h) ** 2; ff += (F[i] - f) ** 2; } return { r: hf / Math.sqrt(hh * ff), arm: Math.sqrt(hh / H.length), leg: Math.sqrt(ff / F.length) };
}
describe('步态', () => {
  for (const [name, v, dir, a] of [['慢走', 1.6, 0, 'walk'], ['快走', 5, 0, 'walk'], ['疾跑', 8.2, 0, 'run'], ['倒退', 3, Math.PI, 'walk']] as const) it(`${name}：手脚交替`, () => { const s = sync(v, dir, a); expect(s.leg).toBeGreaterThan(0.05); expect(s.arm).toBeGreaterThan(0.05); expect(s.r).toBeLessThan(-0.7); });
});
