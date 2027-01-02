// 沙丁群：三群加上正往船里飞的那些，一次实例化画完。水下的看得出一团，蹦出来的翻身一闪，慌了就开锅。只读规则的状态。
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { FishLook } from '../src/core/types';
import type { FrameInfo } from '../src/render/engine';
import type { Stage } from '../src/game/stage';
import { SPECIES_MAP } from '../src/data/species';
import { fillLook } from '../src/render/fish/look';
import { acquire } from '../src/render/fish/model';
import { Motion } from '../src/render/fish/motion';
import { beforeDraw, makeUniforms, skinMaterial } from '../src/render/fish/skin';
import { LAYER, setLayer } from '../src/render/shared';
import { AQUA, CREAM, P, WHITE, dress, rnd, rr, type Skin } from '../ride/splash';
import type { School, SeaState } from './api';
import { M, type Marks } from './fishes-marks';
import type { Fx } from './fx';
import { swellCarry } from './swell';

const CAP = 208, FLY = 48, LEN = 1.25;
/** 银身子，青背，一抹粉与金：成团时一片银亮，翻身时闪 */
const LOOK: Partial<FishLook> = { col: { back: [0.0, 0.3, 0.66], side: [0.72, 0.95, 1], belly: [1, 1, 1], fin: [1, 0.5, 0.12] }, pat: { kind: 'spots', scale: 12, amt: 0.35, col: [1, 0.25, 0.6] }, shine: 0.3, irid: 0.6 };
/** 每条鱼画面自己记着的：朝向、侧翻、摆尾相位、所在处海面多高、离水那一下多快、现身几成 */
const N = 8, YAW = 0, ROLL = 1, PH = 2, SEA = 3, UP = 4, SHOW = 5, PIT = 6, SIZE = 7;
interface Flock { of: School | null; d: Float32Array; on: Uint8Array; lit: number; /** 上下浮动的相位：快慢会变，得自己累加，不能拿总时间去乘 */ ph: number }
interface Fly { t: number; T: number; x: number; y: number; z: number; lx: number; lz: number; yaw: number; hit: boolean }
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), PO = new THREE.Vector3(), SC = new THREE.Vector3(), MT = new THREE.Matrix4();

/** 浪把这一点的水往前带了几米 */ const CY = { x: 0, z: 0 };
export class Shoal {
  private mesh: THREE.InstancedMesh; private aI: THREE.InstancedBufferAttribute; private skin: Skin; private mo: Motion; private fl: Flock[] = []; private fly: Fly[] = []; private n = 0; private tick = 0; private boil = 0; private glint = 0;
  constructor(private st: Stage, private fx: Fx, private marks: Marks) {
    const sp = SPECIES_MAP.get('sardine')!, m = acquire({ id: sp.id, tier: sp.tier, clan: sp.clan, look: { ...sp.look, ...LOOK } }, LEN, 0), S = m.S, u = makeUniforms(S.tile[0]); fillLook(u, m, false);
    this.mo = new Motion({ ...S, swim: { ...S.swim, amp: 0 } }, u, new THREE.Object3D(), m.mouth); const mat = skinMaterial(u), geo = new THREE.InstancedBufferGeometry(); geo.index = m.geo.index; for (const k in m.geo.attributes) geo.setAttribute(k, m.geo.attributes[k]!);
    this.aI = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.aI.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aI', this.aI); const o = (this.mesh = new THREE.InstancedMesh(geo, mat, CAP)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.onBeforeRender = (r) => { m.bake.ensure(r as THREE.WebGLRenderer); beforeDraw(mat); }; o.frustumCulled = false; o.count = 0;
    u.uSch.value.set(S.swim.a0 * 1.5, S.swim.a1 * 1.7, S.swim.k * TAU, 0); this.skin = dress(o, false); this.skin.k.set(1.25, 0, 0.95, 0); setLayer(o, LAYER.WORLD); st.engine.scene.add(o); for (let i = 0; i < FLY; i++) this.fly.push({ t: -1, T: 0.4, x: 0, y: 0, z: 0, lx: 0, lz: 0, yaw: 0, hit: false });
  }
  reset() { for (const g of this.fl) g.of = null; for (const f of this.fly) f.t = -1; }
  /** 飞着的还有几条（给爆点用） */
  get flying() { let n = 0; for (const f of this.fly) if (f.t >= 0) n++; return n; }
  /** 附近有没有浪：没有就不用一条条去算 */
  private rough(s: SeaState, x: number, z: number) { for (const q of s.swells) if (q.h > 0.05 && Math.hypot(x - q.x, z - q.z) < q.half + 62) return true; return false; }
  private put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number, ph: number, amp: number, bend: number, lit: number) {
    if (this.n >= CAP) return; MT.compose(PO.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll)), SC.setScalar(size)); this.mesh.setMatrixAt(this.n, MT); this.aI.setXYZW(this.n++, ph, amp, bend, lit);
  }
  place(s: SeaState, f: FrameInfo) {
    const st = this.st, dt = f.dt, b = s.boat, t = s.t; this.n = 0; this.tick++; let sea = 0, seaN = 0, spill = 3; this.mo.update(dt, { speed: 3, turn: 0 }); this.boil += dt; this.glint += dt; const boil = this.boil > 0.05, glint = this.glint > 0.16; if (boil) this.boil = 0; if (glint) this.glint = 0;
    for (let k = 0; k < s.schools.length; k++) {
      const c = s.schools[k]!; let g = this.fl[k]; if (!g) this.fl.push((g = { of: null, d: new Float32Array(0), on: new Uint8Array(0), lit: 0, ph: 0 }));
      if (g.of !== c) { // 换了一群（从远处回来的）：从深处慢慢浮上来
        g.of = c; if (g.on.length !== c.n) { g.d = new Float32Array(c.n * N); g.on = new Uint8Array(c.n); } g.d.fill(0); g.on.set(c.on); for (let i = 0; i < c.n; i++) { const o = i * N; g.d[o + YAW] = Math.atan2(-c.vx[i]!, -c.vz[i]!); g.d[o + PH] = rnd() * 40; g.d[o + SEA] = st.seaAt(c.x[i]!, c.z[i]!); g.d[o + SIZE] = LEN * rr(0.86, 1.14); g.d[o + SHOW] = -0.4 * rnd(); }
      }
      const d = g.d, dist = Math.hypot(c.cx - b.x, c.cz - b.z), idle = smooth(70, 94, dist), surf = dist < 90 && this.rough(s, c.cx, c.cz), stir = clamp(Math.max(c.fear, c.ball * 0.7 * smooth(26, 14, dist))); g.lit = damp(g.lit, 0.25 + 0.55 * stir, 3, dt); g.ph = (g.ph + dt * (2.2 + 4 * stir)) % TAU; let alive = 0;
      for (let i = 0; i < c.n; i++) {
        const o = i * N; let x = c.x[i]!, z = c.z[i]!; if (surf) { swellCarry(s.swells, x, z, CY); const k = 0.7 * smooth(2, 9, Math.hypot(x - b.x, z - b.z)); x += CY.x * k; z += CY.z * k; } /* 浪过来时跟着水往前荡一段再退回来；快到船边就照规则的位置，别捞了个空 */ const y = c.y[i]!, vx = c.vx[i]!, vy = c.vy[i]!, vz = c.vz[i]!; if (!c.on[i]) { if (g.on[i]) { g.on[i] = 0; this.toss(x, d[o + SEA]! + y, z, d[o + YAW]!); } continue; } g.on[i] = 1; alive++;
        if ((i + this.tick) % 3 === 0) { const h = st.seaAt(x, z); d[o + SEA] = Math.abs(h - d[o + SEA]!) > 1.5 ? h : lerp(d[o + SEA]!, h, 0.75); if (dist < 60) { sea += h; seaN++; } }
        const sp = Math.hypot(vx, vz), up = y > 0, was = d[o + UP]! > 0; let size = d[o + SIZE]!, h = d[o + SEA]!, roll = 0, pitch = 0, lit = g.lit; d[o + SHOW] = c.sink > 0 ? Math.max(0, d[o + SHOW]! - dt * 0.62) : Math.min(1, d[o + SHOW]! + dt * 0.9); const show = smooth(0, 1, d[o + SHOW]!);
        if (idle > 0.01) { const a = t * 0.55 + i; x += Math.cos(a) * 0.8 * idle; z += Math.sin(a) * 0.8 * idle; } // 远处的规则不动它们，画面自己让它们打打转
        const want = idle > 0.5 ? -t * 0.55 - i + Math.PI : Math.atan2(-vx, -vz); if (sp > 0.3 || idle > 0.5) { const w = clamp(wrapPi(want - d[o + YAW]!) * 9, -7, 7); d[o + YAW] = wrapPi(d[o + YAW]! + w * dt); roll = clamp(-w * 0.13, -0.8, 0.8); }
        if (up) { // 蹦出水面：整整翻一圈，半空里肚皮一闪
          if (!was) { d[o + UP] = Math.max(1, vy); d[o + ROLL] = 0; if (spill > 0) { spill--; this.fx.spray.drip(x, h + 0.15, z, 0.9, vx, 3.4, vz, 3); st.ocean.foam(x, z, 0.8, 0.5); } }
          const v0 = d[o + UP]!, u = clamp((v0 - vy) / (2 * v0)), e = Math.sin(Math.PI * u); roll = TAU * smooth(0.05, 0.95, u) * (i & 1 ? 1 : -1); pitch = Math.atan2(vy, 2.6) * 0.9; lit += 2.6 * e * e; h += y + 0.12; if (y > 0.3) this.marks.add(M.shadow, x, z, size * 0.55, size * 0.55, d[o + YAW]!, 0.75, clamp(y / 3)); d[o + ROLL] = roll;
          if (e > 0.96 && rnd() < 0.1) this.fx.pops.add({ x, y: h, z, kind: P.spark, r0: 0.7, r1: 0.12, life: 0.24, a: WHITE, b: i & 1 ? CREAM : AQUA, up: 0.4 });
        } else { if (was) { d[o + UP] = 0; d[o + ROLL] = 0; if (spill > 0) { spill--; this.fx.spray.drip(x, h + 0.1, z, 0.8, 0, 2.6, 0, 3); st.ocean.foam(x, z, 0.9, 0.55); } } d[o + ROLL] = damp(d[o + ROLL]!, roll, 8, dt); roll = d[o + ROLL]!;
          const w = Math.pow(Math.max(0, Math.sin(t * 1.5 - (x * 0.23 + z * 0.31) + k * 2)), 10); roll += w * 1.15 * (i & 1 ? 1 : -1); lit += w * (1.1 + 1.2 * stir); h += y + 0.16 + 0.16 * stir + 0.07 * Math.sin(g.ph + i * 2.4); } // 一道侧翻从群的一头传到另一头
        d[o + PIT] = damp(d[o + PIT]!, pitch, up ? 16 : 9, dt); d[o + PH] = (d[o + PH]! + dt * TAU * (1.1 + 0.42 * Math.min(9, sp) + (up ? 2.5 : 0))) % 5654.8668; size *= c.sink > 0 ? show : 0.35 + 0.65 * show; this.put(x, h - (1 - show) * 2.4, z, d[o + YAW]!, d[o + PIT]!, roll, size, d[o + PH]!, 0.75 + 0.09 * Math.min(8, sp), clamp(-roll * 0.3, -0.5, 0.5), lit);
        if (boil && stir > 0.3 && !up && dist < 45 && rnd() < 0.045 * stir * (24 / c.n)) { const v = 1.6 + 2 * stir; this.fx.spray.drip(x, h + 0.2, z, 0.7, vx * 0.5, v, vz * 0.5, 2); st.ocean.foam(x + rr(-0.5, 0.5), z + rr(-0.5, 0.5), 0.8 + 0.5 * stir, 0.4); if (rnd() < 0.4) st.ocean.disturb(x, z, 0.5, 0.16); }
      }
      if (alive && dist < 130) { const R = clamp(c.spread * 1.75 + 1.6, 2.5, 17); if (surf) swellCarry(s.swells, c.cx, c.cz, CY); else CY.x = CY.z = 0; this.marks.add(M.shoal, c.cx + CY.x * 0.7, c.cz + CY.z * 0.7, R, R, 0, clamp((alive * 1.5) / (R * R)) * smooth(-0.3, 1, d[SHOW]!), stir, c.ball, 0, 0.12); if (glint && alive > 6 && dist > 18 && dist < 100 && rnd() < 0.5) { const i = Math.floor(rnd() * c.n); if (c.on[i]) this.fx.pops.add({ x: c.x[i]!, y: d[i * N + SEA]! + 0.35, z: c.z[i]!, kind: P.spark, r0: 0.5 + dist * 0.016, r1: 0.1, life: 0.4, a: WHITE, b: rnd() < 0.5 ? AQUA : CREAM, up: 0.6 }); } }
    }
    this.skin.sea.value = seaN ? sea / seaN : 0; this.board(f); const o = this.mesh; o.count = this.n; o.visible = this.n > 0; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, this.n * 16); o.instanceMatrix.needsUpdate = true; this.aI.clearUpdateRanges(); this.aI.addUpdateRange(0, this.n * 4); this.aI.needsUpdate = true;
  }
  /** 蹦进船里的：从水面上那一点划一小段弧，翻着跟头落进舱里，弹两下 */
  private toss(x: number, y: number, z: number, yaw: number) { let g = this.fly[0]!; for (const f of this.fly) { if (f.t < 0) { g = f; break; } if (f.t > g.t) g = f; } g.t = 0; g.T = rr(0.3, 0.42); g.x = x; g.y = y; g.z = z; g.yaw = yaw; g.lx = rr(-0.42, 0.42); g.lz = rr(-0.9, 1.5); g.hit = false; }
  private board(f: FrameInfo) {
    const b = this.st.pose, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw); for (let i = 0; i < FLY; i++) {
      const g = this.fly[i]!; if (g.t < 0) continue; g.t += f.dt; const u = clamp(g.t / g.T), T = g.t - g.T, tx = b.x + g.lx * cy + g.lz * sy, tz = b.z - g.lx * sy + g.lz * cy, ty = b.y + 0.55; if (T > 0.6) { g.t = -1; continue; }
      if (T < 0) { const e = u * u * (3 - 2 * u); this.put(lerp(g.x, tx, e), lerp(g.y, ty, u) + 4 * 1.15 * u * (1 - u), lerp(g.z, tz, e), g.yaw + u * 4, 0.8 * (0.5 - u), g.t * 19, LEN * lerp(1, 0.8, u), g.t * 60, 1.4, 0, 1.6 + 1.6 * Math.sin(Math.PI * u)); if (rnd() < 0.12) this.fx.pops.add({ x: lerp(g.x, tx, e), y: lerp(g.y, ty, u) + 4 * 1.15 * u * (1 - u), z: lerp(g.z, tz, e), kind: P.spark, r0: 0.55, r1: 0.1, life: 0.26, a: WHITE, b: AQUA, up: 0.4 }); }
      else { if (!g.hit) { g.hit = true; this.fx.pops.add({ x: tx, y: ty + 0.1, z: tz, vx: 0, kind: P.rays, r0: 0.25, r1: 0.95, life: 0.24, a: WHITE, b: AQUA, w: 8, up: 0.5, free: true }); } const q = 1 - smooth(0.3, 0.6, T); this.put(tx, ty + Math.abs(Math.sin(T * 13)) * 0.4 * Math.exp(-T * 3), tz, g.yaw + 4 + Math.sin(T * 20) * 0.4, 0.1, 1.4 + Math.sin(T * 24 + i) * 0.5, LEN * 0.8 * q + 0.01, g.t * 60, 1.5, 0, 1); }
    }
  }
  /** 捞到了：n 条，叮叮当当一串亮 */
  cheer(x: number, y: number, z: number, n: number) { const h = this.fx.pops; for (let i = 0; i < Math.min(10, n); i++) { const a = rnd() * TAU, v = rr(2, 5); h.add({ x, y, z, vx: Math.cos(a) * v, vy: rr(3, 6.5), vz: Math.sin(a) * v, g: 11, kind: P.spark, r0: rr(0.4, 0.75), r1: 0.08, life: rr(0.5, 0.8), t0: i * 0.02, a: WHITE, b: i % 3 ? AQUA : CREAM, rot: rnd(), up: 1 }); } }
}
