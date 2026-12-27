// 鱼群：同一份低模 × N 的实例化。每条鱼追自己的队位（公转成球 ↔ 首尾相接成带，两种队形缓慢互变），
// 群心移动时整群拖成流线；受惊向外炸开再慢慢聚回；隔几秒一道侧翻从群的一头传到另一头，银光一闪。
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Species } from '../../core/types';
import type { SchoolView } from '../api';
import { LAYER, setLayer } from '../shared';
import { type SpLike, acquire, release } from './model';
import { Motion } from './motion';
import { fillLook } from './look';
import { beforeDraw, makeUniforms, retire, skinMaterial } from './skin';
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export function createSchool(sp: SpLike & Partial<Pick<Species, 'len'>>, n: number, radius: number, seed = 1, len = sp.len ? lerp(sp.len[0], sp.len[1], 0.4) : 0.25): SchoolView {
  n = Math.max(1, Math.min(400, Math.round(n))); const rng = new Rng(seed + 31), m = acquire(sp, len, 0), S = m.S, u = makeUniforms(S.tile[0]); fillLook(u, m, false);
  const still = { ...S, swim: { ...S.swim, amp: 0 } }, mo = new Motion(still, u, new THREE.Object3D(), m.mouth), mat = skinMaterial(u), geo = new THREE.InstancedBufferGeometry(); geo.index = m.geo.index; for (const k in m.geo.attributes) geo.setAttribute(k, m.geo.attributes[k]);
  const aI = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); aI.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aI', aI);
  const mesh = new THREE.InstancedMesh(geo, mat, n), object = new THREE.Group(); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.onBeforeRender = (r) => { m.bake.ensure(r as THREE.WebGLRenderer); beforeDraw(mat); }; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 2); object.add(mesh); setLayer(object, LAYER.WORLD);
  const stiff = S.swim.mode === 'thunni' || S.swim.mode === 'ostra' ? 0.5 : 1; u.uSch.value.set(S.swim.a0 * 1.2, S.swim.a1 * (stiff < 1 ? 1.1 : 1), S.swim.k * TAU, 0);
  const cruise = 1.25 * Math.sqrt(len) + 0.25, tall = clamp(0.62 + 0.2 * rng.next(), 0.5, 0.9), bandBias = rng.range(-0.6, 0.6), R = radius;
  // 状态：位置（相对群心）3，速度 3，队位 u v w，偏航，俯仰，横滚，相位，缩放，偏航速
  const N = 15, d = new Float32Array(n * N), away = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const o = i * N, a = rng.range(0, TAU), z = rng.range(-1, 1), r = Math.cbrt(rng.range(0.06, 1)), q = Math.sqrt(1 - z * z); d[o + 6] = Math.sin(a) * q * r; d[o + 7] = z * r; d[o + 8] = Math.cos(a) * q * r; d[o] = d[o + 6] * R; d[o + 1] = d[o + 7] * R * tall; d[o + 2] = d[o + 8] * R; d[o + 9] = a; d[o + 12] = rng.range(0, TAU); d[o + 13] = lerp(0.82, 1.16, rng.next()); away[i * 3] = rng.gauss(); away[i * 3 + 1] = rng.gauss() * 0.6; away[i * 3 + 2] = rng.gauss(); }
  const center = new THREE.Vector3(), prev = new THREE.Vector3(), vel = new THREE.Vector3(), T = new THREE.Vector3(), T2 = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), K = new THREE.Vector3(); let t = rng.range(0, 60), sc = 0, scPrev = 0, head = rng.range(0, TAU), first = true, flashT = rng.range(1.5, 4), flashD = rng.range(0, TAU), dead = false;
  /** 带状队形走的闭合曲线：扁 8 字，带着起伏 */
  const path = (x: number, out: THREE.Vector3) => out.set(Math.sin(x) * R * 1.15, Math.sin(x * 2 + 0.7) * R * 0.22, Math.sin(x * 2) * R * 0.62 + Math.cos(x) * R * 0.45);
  const view: SchoolView = {
    object, center, scatter: 0,
    update(f) {
      const dt = Math.min(0.05, f.dt); t += dt; if (first) { prev.copy(center); first = false; } T.copy(center).sub(prev); prev.copy(center); if (T.length() > R * 6) T.set(0, 0, 0); // 整群被挪走时直接跟过去
      const mx = T.x, my = T.y, mz = T.z; if (dt > 0) vel.lerp(T.divideScalar(dt), 1 - Math.exp(-3 * dt)); object.position.copy(center);
      const vc = Math.hypot(vel.x, vel.z), go = smooth(0.15, 0.8, vc / cruise), want = clamp(view.scatter); sc += (want - sc) * (1 - Math.exp(-(want > sc ? 9 : 0.55) * dt)); const burst = Math.max(0, sc - scPrev); scPrev = sc;
      if (vc > 0.05) head += wrap(Math.atan2(-vel.x, -vel.z) - head) * (1 - Math.exp(-2 * dt)); const ch = Math.cos(head), sh = Math.sin(head), band = smooth(-0.35, 0.45, Math.sin(t * 0.085 + seed) + bandBias) * (1 - go), sp0 = cruise * (1 + sc * 2.6);
      flashT -= dt; if (flashT < -1.6) { flashT = rng.range(2.6, 6.5); flashD = rng.range(0, TAU); } const ft = -flashT, fx = Math.sin(flashD), fz = Math.cos(flashD);
      mo.update(dt, { speed: cruise, turn: 0 });
      for (let i = 0; i < n; i++) {
        const o = i * N, qx = d[o + 6], qy = d[o + 7], qz = d[o + 8], rr = Math.hypot(qx, qz) + 0.12, w = (cruise * 0.92) / (R * Math.max(0.35, rr)), wob = Math.sin(t * 0.7 + i * 1.7) * 0.07;
        // 球：绕竖轴公转，内圈转得快，层与层略错；带：沿曲线首尾相接
        const a = t * w * (1 + 0.12 * qy) + (qy * 0.5), ca = Math.cos(a), sa = Math.sin(a), k = (1 + wob) * R; T.set((qx * ca + qz * sa) * k, qy * tall * k + Math.sin(t * 0.45 + qx * 3) * R * 0.06, (qz * ca - qx * sa) * k); let tx = (qz * ca - qx * sa) * k * w, ty = 0, tz = -(qx * ca + qz * sa) * k * w;
        if (band > 0.01) { const x = t * (cruise / (R * 1.35)) + (i / n) * TAU * 0.78 + qx * 0.12; path(x, T2); const px = T2.x, py = T2.y, pz = T2.z; path(x + 0.02, T2); const e = 0.02 / (cruise / (R * 1.35)), bx = (T2.x - px) / e, by = (T2.y - py) / e, bz = (T2.z - pz) / e; T2.set(px + qx * R * 0.17, py + qy * R * 0.26, pz + qz * R * 0.17); T.lerp(T2, band); tx = lerp(tx, bx, band); ty = lerp(ty, by, band); tz = lerp(tz, bz, band); }
        if (go > 0.01) { const lx = qx * 0.72, lz = qz * 1.35, sway = Math.sin(t * 1.1 + lz * 2.4) * 0.16; T2.set((lx + sway) * ch * R + lz * sh * R, (qy * tall * 0.8 + 0.08 * Math.sin(t * 1.4 + lz * 3)) * R, -(lx + sway) * sh * R + lz * ch * R); T.lerp(T2, go); tx = lerp(tx, vel.x, go); ty = lerp(ty, vel.y, go); tz = lerp(tz, vel.z, go); }
        if (sc > 0.005) { const e = 1 + 1.7 * sc; T.multiplyScalar(e); T.x += away[i * 3] * R * 0.55 * sc; T.y += away[i * 3 + 1] * R * 0.4 * sc; T.z += away[i * 3 + 2] * R * 0.55 * sc; }
        d[o] -= mx; d[o + 1] -= my; d[o + 2] -= mz; let x = d[o], y = d[o + 1], z = d[o + 2], vx = d[o + 3], vy = d[o + 4], vz = d[o + 5];
        if (burst > 0) { const l = Math.hypot(x, y, z) + 0.05, b = burst * cruise * 7; vx += (x / l + away[i * 3] * 0.35) * b; vy += ((y / l) * 0.6 + away[i * 3 + 1] * 0.3) * b; vz += (z / l + away[i * 3 + 2] * 0.35) * b; }
        const g = 1.5, wx = (T.x - x) * g + tx, wy = (T.y - y) * g + ty, wz = (T.z - z) * g + tz, wl = Math.hypot(wx, wy, wz) + 1e-6, lim = Math.min(1, (sp0 * 1.9 + vc) / wl), ke = 1 - Math.exp(-(3 + 3 * sc) * dt); vx += (wx * lim - vx) * ke; vy += (wy * lim * 0.8 - vy) * ke; vz += (wz * lim - vz) * ke;
        x += vx * dt; y += vy * dt; z += vz * dt; if (x * x + y * y + z * z > R * R * 40) { x = T.x; y = T.y; z = T.z; }
        const spd = Math.hypot(vx, vy, vz), yaw = spd > 0.02 ? Math.atan2(-vx, -vz) : d[o + 9], dy = wrap(yaw - d[o + 9]) * (1 - Math.exp(-(6 + 6 * sc) * dt)), rate = dt > 0 ? dy / dt : 0; d[o + 14] += (rate - d[o + 14]) * (1 - Math.exp(-7 * dt)); d[o + 9] += dy; d[o + 10] += (Math.asin(clamp(vy / (spd + 1e-4), -0.8, 0.8)) - d[o + 10]) * (1 - Math.exp(-6 * dt));
        // 侧翻波：按离波源的距离延迟，斜着亮出整个体侧
        const fd = ft - 0.35 - ((x * fx + z * fz) / R) * 0.32, fl = fd > 0 && fd < 0.62 ? Math.sin((fd / 0.62) * Math.PI) ** 2 : 0, roll = clamp(-d[o + 14] * 0.16, -0.55, 0.55) + fl * (i & 1 ? 1.05 : 0.9); d[o + 11] += (roll - d[o + 11]) * (1 - Math.exp(-14 * dt));
        d[o + 12] += dt * TAU * clamp(1.9 * Math.pow(len, -0.42), 0.3, 6) * (0.45 + 0.6 * Math.min(2.6, spd / cruise)); if (d[o + 12] > 900 * TAU) d[o + 12] -= 900 * TAU;
        d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; const s = d[o + 13]; aI.setXYZW(i, d[o + 12], clamp(0.65 + 0.35 * (spd / cruise), 0.5, 1.6), clamp(d[o + 14] * 0.22, -0.8, 0.8), 0.3 + 0.4 * ((i * 0.618034) % 1) + fl * 1.5);
        M.compose(P.set(x, y, z), Q.setFromEuler(E.set(d[o + 10], d[o + 9], d[o + 11])), K.setScalar(len * s)); mesh.setMatrixAt(i, M);
      }
      mesh.instanceMatrix.needsUpdate = true; aI.needsUpdate = true; mesh.boundingSphere!.radius = R * (1.9 + 3.2 * sc) + len;
    },
    dispose() { if (dead) return; dead = true; object.removeFromParent(); mesh.dispose(); retire(mat, 'school'); geo.deleteAttribute('aI'); release(m); },
  };
  return view;
}
