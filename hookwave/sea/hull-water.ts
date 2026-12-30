// 船掀起来的水。平时船首两撇飞沫、身后一道 V 形浪；急转时船往外侧横着滑，那一侧掀起一道水墙；被绳子拽着跑时两舷一起炸开。
// 水帘与 V 形浪的零件借船员那一套（ride/crew.ts 的 Water 已经建好、已经过了守卫），这里只换掉怎么喷。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { RideState } from '../ride/api';
import { AQUA, P, WHITE, row, type Pops, type Row, type Vee, type Veil } from '../ride/splash';
import type { SeaEvent } from './api';
import type { Fx } from './fx';

/** 借来的零件不动源码，只在着色器外面改几个字（还没编过，改了就算） */
const patch = (o: object, L: [string, string][]) => { const m = (o as { mesh: THREE.Mesh }).mesh.material as THREE.ShaderMaterial; for (const [a, b] of L) { if (m.fragmentShader.includes(b)) continue; if (!m.fragmentShader.includes(a)) console.warn('水花接不上了，那边改过这一句：' + a); m.fragmentShader = m.fragmentShader.replace(a, () => b); } };
/** 水帘老了以后原来是顺着竖纹裂开，剩下一排等宽的白条，像栅栏：改成一团一团地烂开，收尾时整片一起淡掉 */
const tatter = (v: Veil) => patch(v, [
  ['float th = 0.5 * a.r + 0.34 * b.b + 0.22 * a.b, ', 'vec4 n_ = texture(uAtlas, vec3(vU.x * 0.19 + 0.17, v * 0.8 - vK.y * 0.1 + 0.4, 5.0)), n2_ = texture(uAtlas, vec3(vU.x * 0.083 + v * 0.31, v * 0.45 - vU.x * 0.06 + 0.7, 5.0)); float th = mix(0.5 * a.r + 0.34 * b.b + 0.22 * a.b, 0.14 + 0.5 * n_.r + 0.4 * n2_.b, vK.z > 0.5 ? 0.0 : 0.5 + 0.4 * smoothstep(0.03, 0.3, x)), '],
  ['vec3(s * 2.9 + 0.2, 0.6 + vK.y * 0.08, 5.0)', 'vec3(vU.x * 0.16 + v * 0.35 + 0.2, v * 0.7 + 0.6 + vK.y * 0.08, 5.0)'], // 根部断开的地方也得是一团一团的，不许顺着竖纹断成梳齿
  ['(1.0 - smoothstep(0.75, 1.0, x))', '(1.0 - smoothstep(vK.z > 0.5 ? 0.75 : 0.4, vK.z > 0.5 ? 1.0 : 0.88, x))'],
]);
/** 水花往外推的那一圈：咬成几段弧，不许是整圈（整圈只留给落点圈） */
export const ragged = (p: Pops) => patch(p, [['* (1.0 - smoothstep(0.93, 1.0, r)); m = 1.0; occ = 1.0; }', '* (1.0 - smoothstep(0.93, 1.0, r)) * smoothstep(0.4, 0.56, texture(uAtlas, vec3(vec2(cos(th), sin(th)) * 0.17 + fract(vM.z) * 7.3, 5.0)).b + 0.12 * f); m = 1.0; occ = 1.0; }']]);
const E = new THREE.Euler(0, 0, 0, 'YXZ');
export class HullWater {
  /** 被拽着跑的劲头 0..1 */ tow = 0; private r: Row = row(); private q = new THREE.Quaternion(); private at = new THREE.Vector3(); private slap = 0; private wall = [0, 0]; private run = 0; private bead = [0, 0]; private leak = 0; private wet = 0;
  constructor(private st: Stage, private fx: Fx, private veil: Veil, private vee: Vee) { tatter(veil); tatter(fx.veil); }
  /** 从头来过，船一下子回到起点：水帘与 V 形浪在老地方收尾，不许拉出一条长带子 */
  reset() { const p = this.st.pose; this.vee.step(false, p.x, p.z, 0, -1, 0, 0.58); for (const k of ['p', 's', 'p2', 's2']) this.veil.cut(k); this.tow = this.slap = this.wall[0] = this.wall[1] = 0; }
  frame(s: RideState, f: FrameInfo, hang: number, spin: number) {
    const st = this.st, b = s.boat, p = st.pose, dt = f.dt, r = this.r, wet = b.hop < 0.3, eye = f.camera.position, el = Math.hypot(eye.x - p.x, eye.z - p.z) || 1; if ((st.ride.slam ?? 0) > 0.3) st.ride.slam = 0.3; /* 再大就往镜头上溅水珠，镜头离得老远，溅不到 */ if (wet) st.wakes(dt); this.slap *= Math.exp(-6 * dt);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), go = smooth(4, 12.5, b.speed), tow = this.tow; this.q.setFromEuler(E.set(p.pitch, p.yaw, p.roll)); let most = 0;
    for (const e of [-1, 1]) {
      const i = e < 0 ? 0 : 1, ox = -fz * e, oz = fx * e, slide = b.vx * ox + b.vz * oz, low = Math.sign(hang) === e ? smooth(0.35, 1, Math.abs(hang)) : 0, w = (this.wall[i] = damp(this.wall[i]!, wet ? smooth(1.3, 6, slide) * smooth(3.5, 8, b.speed) : 0, 16, dt)); most = Math.max(most, w); // 往这一侧横着滑多快，就把多少水推起来
      const k = wet ? Math.min(1.5, go * (0.26 + 0.2 * low) + 1.05 * w + 0.5 * tow * go + this.slap + 0.45 * spin) : 0, near = Math.max(0, (ox * (eye.x - p.x) + oz * (eye.z - p.z)) / el), h = 1 - 0.34 * near; // 朝着镜头那侧压低一点，别把人和船盖住
      const a = this.at.set(e * 0.64, 0.3, lerp(-1.75, -0.5, Math.max(w, low * 0.7))).applyQuaternion(this.q); r.ox = p.x + a.x; r.oz = p.z + a.z; r.oy = st.seaAt(r.ox, r.oz) - 0.05; r.sx = ox * 0.14; r.sz = oz * 0.14; r.sy = 0.08; r.k = k < 0.06 ? 0 : clamp(0.4 + 0.6 * k);
      r.vx = b.vx * 0.6 + ox * (0.9 + 1.9 * k); r.vz = b.vz * 0.6 + oz * (0.9 + 1.9 * k); r.vy = 0.7 + 1.5 * k; r.wx = ox * (0.8 + 2.7 * k); r.wz = oz * (0.8 + 2.7 * k); r.wy = (1.2 + 5.4 * k) * h; this.veil.add(e < 0 ? 'p' : 's', r, 0.52 + 0.36 * k, { white: 0.62, g: 11, step: 0.03 });
      if (w > 0.05) { r.k = clamp(0.5 + w); r.vx = b.vx * 0.66 + ox * 1.4 * k; r.vz = b.vz * 0.66 + oz * 1.4 * k; r.wx *= 0.55; r.wz *= 0.55; r.wy *= 0.62; this.veil.add(e < 0 ? 'p2' : 's2', r, 0.4 + 0.24 * k, { white: 0.95, g: 11, step: 0.03 }); } // 里头再垫一层矮而厚的白水，水墙才是实的
      if (k > 0.45 && dt > 0 && (this.bead[i]! += dt * (6 + 16 * k)) > 1) { const n = Math.floor(this.bead[i]!); this.bead[i]! -= n; this.fx.spray.toss(r.ox + ox * 0.5, r.oz + oz * 0.5, n * 2 + 1, { R: 0.3, out: 3.4 * k, up: (3 + 4.4 * k) * h, r: 0.075 + 0.05 * k, vx: b.vx * 0.55 + ox * 1.6 * k, vz: b.vz * 0.55 + oz * 1.6 * k, y: r.oy + 0.2, dir: Math.atan2(oz, ox), arc: 1.9 }); } // 水墙顶上崩出来的大水珠
    }
    this.veil.update(); this.vee.step(wet && b.speed > 2.5, p.x + fx * 1.2, p.z + fz * 1.2, b.vx / (b.speed || 1), b.vz / (b.speed || 1), 0.45 + 0.6 * go + 0.35 * most + 0.3 * tow, 0.58);
    // 横着滑、被拽着跑的地方犁出一条宽白沫，航迹因此是弯的、看得出刚才怎么拐的
    const cut = Math.max(most, tow * 0.8); if (wet && (this.run += b.speed * dt) > 0.6) { this.run = 0; const vx = b.vx / (b.speed || 1), vz = b.vz / (b.speed || 1), x = p.x + vx * 0.5 * most - fx * 1.7, z = p.z + vz * 0.5 * most - fz * 1.7; st.ocean.foam(x, z, 0.85 + 0.95 * cut, Math.min(1, 0.72 * go + 0.4 * cut)); if (cut > 0.3) st.ocean.disturb(x, z, 0.9, 0.45 * cut * go); }
    // 飞在天上：船底往下滴水
    if (!wet) { this.wet = Math.max(0, this.wet - dt); if (this.wet > 0 && (this.leak += dt * 34) > 1) { const n = Math.floor(this.leak); this.leak -= n; this.fx.spray.drip(p.x, p.y + 0.1, p.z, 2.6, b.vx, 0, b.vz, n); } } else this.wet = 0.55;
  }
  event(e: SeaEvent, b: { x: number; z: number; vx: number; vz: number }) {
    const { spray, pops, swells } = this.fx, st = this.st, sea = (x: number, z: number) => st.seaAt(x, z), shock = (x: number, z: number, r: number, life: number) => { r = Math.min(r, 3.1); pops.add({ x, y: sea(x, z) + 0.12, z, kind: P.shock, flat: true, r0: r * 0.35, r1: r, life: Math.min(life, 0.4), a: WHITE, b: AQUA, al: 0.7, w: 0.16, up: 0.1 }); };
    if (e.k === 'jump') { this.slap = Math.max(this.slap, 0.5 + 0.4 * e.v); spray.toss(b.x, b.z, 12 + 14 * e.v, { R: 1.1, out: 2.6, up: 4 + 4 * e.v, r: 0.12, vx: b.vx * 0.55, vz: b.vz * 0.55 }); shock(b.x, b.z, 3.4, 0.55); }
    else if (e.k === 'land') { const v = e.v; this.slap = Math.max(this.slap, 0.5 + 0.9 * v); spray.hit(b.x + b.vx * 0.06, b.z + b.vz * 0.06, 1.6 + 3 * v, { vx: b.vx * 0.5, vz: b.vz * 0.5, tall: 0.9, n: 14 + 16 * v }); shock(b.x, b.z, 4 + 4 * v, 0.6 + 0.2 * v); if (v > 0.35) swells.ring(b.x, b.z, 0.2 + 0.24 * v, 5, 0.7); }
    else if (e.k === 'ram') { this.slap = 1.1; spray.hit(e.x, e.z, 3 + 3 * e.v, { tall: 1.1, n: 34, vx: b.vx * 0.35, vz: b.vz * 0.35 }); shock(e.x, e.z, 7, 0.75); swells.ring(e.x, e.z, 0.4, 6, 0.75); pops.add({ x: e.x, y: sea(e.x, e.z) + 1, z: e.z, kind: P.bang, r0: 0.7, r1: 2.6, life: 0.24, a: WHITE, b: [0.2, 0.75, 1], w: 11, up: 2.5, free: true }); pops.add({ x: e.x, y: sea(e.x, e.z) + 1, z: e.z, kind: P.rays, r0: 1.5, r1: 5.5, life: 0.42, a: WHITE, b: [0.6, 0.92, 1], w: 17, up: 2.4, free: true }); }
    else if (e.k === 'bump') { if (Math.hypot(e.x - b.x, e.z - b.z) > 3.5) return; /* 是鱼撞的 */ spray.hit(e.x, e.z, 1 + 2.4 * e.v, { tall: 1.25, n: 10 + 18 * e.v }); pops.add({ x: e.x, y: sea(e.x, e.z) + 0.8, z: e.z, kind: P.rays, r0: 0.6, r1: 1.8 + 2.4 * e.v, life: 0.3, a: WHITE, b: [0.7, 0.95, 1], w: 11, up: 2, free: true }); }
    else if (e.k === 'ground') { spray.toss(e.x, e.z, 22, { R: 0.7, out: 3.4, up: 4.6, r: 0.11 }); for (let i = -1; i < 2; i++) st.ocean.foam(e.x + i * 0.9, e.z, 1.4, 0.9); shock(e.x, e.z, 3, 0.6); }
    else if (e.k === 'overreef') { this.wet = 0.9; spray.toss(b.x, b.z, 18, { R: 1, out: 1.6, up: 2.4, r: 0.1, vx: b.vx * 0.7, vz: b.vz * 0.7, y: st.pose.y, free: true }); }
  }
}
