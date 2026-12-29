// 镜头：朝向全程不变，不转、不拉近拉远、不跟着浪起落，只平着跟船走。画面上沿永远留一条海平线。
// 船和绳子另一头的东西离得远了，立足点往两者中间挪一点，让两头都在画里。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../src/core/math';
import type { SeaState } from './api';
import { K, uv } from './map';

const DEG = Math.PI / 180;
export class SeaCam {
  /** 稳镜头：碰撞时也不晃 */ steady = false; private u = 0; private v = 0; private wu = 0; private wv = 0; private first = true; private shake = 0; private t = 0;
  /** 竖着拿的时候横向窄，站远一些。只跟屏幕形状有关，玩的过程里不变 */
  static shape(aspect: number) { const tall = clamp((1.3 - aspect) / 0.7), wide = clamp((aspect - 1.5) / 0.7); return { dist: lerp(lerp(31, 45, tall), 28, wide), fov: lerp(lerp(56, 60, tall), 50, wide), pitch: lerp(lerp(-27, -33, tall), -24.5, wide) }; }
  snap() { this.first = true; }
  kick(v: number) { if (!this.steady) this.shake = Math.min(1, this.shake + v); }
  apply(c: THREE.PerspectiveCamera, s: SeaState, rdt: number) {
    const b = uv(s.boat.x, s.boat.z), o = SeaCam.shape(c.aspect), r = s.rope, f = s.hooked, q = f ? uv(f.x, f.z) : r.tail === 'skiff' ? uv(s.skiff.x, s.skiff.z) : r.tail === 'bait' ? uv(s.bait.x, s.bait.z) : b;
    // 往前多看一点：船往哪开，那边就多露一些；钩着鱼时几乎不看前头，先把鱼留在画里。画面下边看得最近，鱼在下边时多让一些。
    // 鱼在天上时看它的落点。动得很慢，不会来回晃；最后再收一下，船不许挪到屏幕边上、拇指底下去
    const air = !!f && (f.mood === 'leap' || f.mood === 'flip'), z = air ? uv(f.landX, f.landZ) : q, k = f ? 0.42 : 0.2, a = f ? 0.25 : 1, d = uvd(s), side = Math.min(10.5, 0.44 * o.dist * Math.tan((o.fov * DEG) / 2) * c.aspect);
    const wu = clamp(clamp((z.u - b.u) * k, -9, 9) + clamp(d.u * 0.42, -6, 6) * a, -side, side), wv = clamp((z.v - b.v) * (f && z.v < b.v ? 0.5 : k), f ? -13 : -8, 8) + clamp(d.v * 0.34, -5, 5) * a, e = 1 - Math.exp(-(air ? 3 : 1.7) * rdt); if (this.first) { this.wu = wu; this.wv = wv; } this.wu += (wu - this.wu) * e; this.wv += (wv - this.wv) * e;
    const g = 1 - Math.exp(-9 * rdt); if (this.first) { this.u = b.u + this.wu; this.v = b.v + this.wv; this.first = false; } this.u += (b.u + this.wu - this.u) * g; this.v += (b.v + this.wv - this.v) * g;
    this.t += rdt; this.shake = Math.max(0, this.shake - rdt * 2.6); const h = this.shake * this.shake * 0.55, jx = h * Math.sin(this.t * 41), jy = h * Math.sin(this.t * 53 + 1);
    const p = o.pitch * DEG, cp = Math.cos(p), sp = Math.sin(p), S = Math.sin(K), C = Math.cos(K), back = o.dist * cp - 2.2; // 立足点略低于画面正中，上面多留给远处与跳起来的鱼
    const x = ORG(this.u + jx, this.v - back); if (c.fov !== o.fov) { c.fov = o.fov; c.updateProjectionMatrix(); } c.rotation.set(p, K, 0, 'YXZ'); c.position.set(x.x, 0.6 - o.dist * sp + jy, x.z); c.updateMatrixWorld(); void S; void C; void smooth;
  }
}
const uvd = (s: SeaState) => { const a = uv(s.boat.x + s.boat.vx, s.boat.z + s.boat.vz), b = uv(s.boat.x, s.boat.z); return { u: a.u - b.u, v: a.v - b.v }; };
import { at as ORG } from './map';
