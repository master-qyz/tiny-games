// 把 ShipModel 装配成场景物体：船身一次绘制、能转的部件各一次、灯晕一次、封口一次；灯位交给引擎的局部灯池。
import * as THREE from 'three';
import { clamp, damp, smooth } from '../../core/math';
import { LAYER, U, type Quality } from '../shared';
import type { Engine, FrameInfo, LocalLight } from '../engine';
import type { BoatPose } from '../api';
import { haloMaterial, skinMaterial, skinUniforms, type SkinUniforms } from './skin';
import { liveryTexture, type Livery } from './art';
import { roadie, skimmer } from './fleet2';
import { mainstage, weightless } from './fleet3';
import { SHIPS, type ShipId } from '../../data/ids';
import { DET } from './kit';
import { skiff, sunrunner, type Build, type Lv, type Mover, type ShipModel } from './fleet1';

const BUILD: Record<string, Build> = { skiff, sunrunner, roadie, skimmer, mainstage, weightless };
const _v = new THREE.Vector3();
const lvOf = (id: string, m: Record<string, number>): Lv => { const g = (k: string) => clamp(Math.round(m[`${id}:${k}`] ?? m[k] ?? 0), 0, 5); return { fan: g('fan'), shen: g('shen'), cang: g('cang'), tai: g('tai') }; };
export const lvKey = (id: string, m: Record<string, number>) => { const l = lvOf(id, m); return `${l.fan}${l.shen}${l.cang}${l.tai}`; };

export class Vessel {
  group = new THREE.Group(); model: ShipModel; private u: SkinUniforms; private mat: THREE.Material; private mats: THREE.Material[] = []; private movers: { d: Mover; o: THREE.Mesh }[] = []; private halo: THREE.Mesh | null = null; private lit: { l: LocalLight; p: THREE.Vector3; k: number; day: number }[] = []; private liv: THREE.Texture;
  /** 灯火 0..1；null 随天色 */ lampLevel: number | null = null; /** 船身离开水面的高度（抬翼、悬浮） */ rise = 0; tris = 0; ms = 0;
  private sw = { a: 0, b: 0, va: 0, vb: 0 }; private wheel = 0; private turn = 0;
  constructor(private engine: Engine, public id: string, q: Quality, mods: Record<string, number>, paint?: Partial<Livery>) {
    const t0 = performance.now(), det = DET[q.level], s = (this.model = (BUILD[id] ?? skiff)(det, lvOf(id, mods))), m = s.kit.m; this.u = skinUniforms(q); this.liv = liveryTexture(id, s.box, { ...s.paint, ...paint }, q.level === 'low' || q.lean ? 1024 : 2048); this.u.uLiv.value = this.liv;
    const L = s.box.z1 - s.box.z0, add = (o: THREE.Mesh, cast = true) => { o.castShadow = cast; o.receiveShadow = true; this.group.add(o); return o; }; m.bakeAO(clamp(L * 0.009, 0.05, 0.16), clamp(L * 0.055, 0.35, 1.1)); this.mat = skinMaterial(this.u); this.mats.push(this.mat);
    const body = add(new THREE.Mesh(m.build(), this.mat)); body.frustumCulled = false; this.tris = m.tris;
    for (const d of s.movers) { d.k.bakeAO(0.045, 0.25); const o = add(new THREE.Mesh(d.k.build(), this.mat)); o.position.set(...d.p); this.movers.push({ d, o }); this.tris += d.k.tris; }
    const H = s.kit.halos; if (H.length) {
      const g = new THREE.InstancedBufferGeometry(), c = new THREE.CircleGeometry(1, 12), A = new Float32Array(H.length * 4), P = new Float32Array(H.length * 4); g.index = c.index; g.setAttribute('position', c.getAttribute('position')); H.forEach((h, i) => { const n = Math.hypot(...h.c) || 1; for (let k = 0; k < 3; k++) { A[i * 4 + k] = (h.c[k] / n) * h.s; P[i * 4 + k] = h.p[k]; } A[i * 4 + 3] = h.b ?? 0; P[i * 4 + 3] = h.w ?? 0; });
      g.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(P, 4)); g.instanceCount = H.length; const hm = haloMaterial(this.u); this.mats.push(hm); this.halo = new THREE.Mesh(g, hm); this.halo.frustumCulled = false; this.halo.layers.set(LAYER.FX); this.group.add(this.halo); c.dispose();
    }
    for (const l of s.kit.lamps) this.lit.push({ l: engine.lights.add({ x: 0, y: -1e3, z: 0, r: l.r, col: [l.c[0], l.c[1], l.c[2]], k: 0, beat: l.beat ?? 0, prio: l.prio ?? 1 }), p: new THREE.Vector3(...l.p), k: l.k, day: l.day ?? 0 });
    if (s.shell) { const cm = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.mats.push(cm); const lid = new THREE.Mesh(s.shell.lid(), cm); lid.renderOrder = -100; lid.layers.set(LAYER.WATER); this.group.add(lid); }
    this.ms = performance.now() - t0;
  }
  /** 灯火强弱：天黑、日低、天阴都点灯 */
  private level() { const s = U.uSunCol.value, a = U.uSkyAmb.value, L = (s.x * 0.3 + s.y * 0.59 + s.z * 0.11) * 0.3 + a.y; this.dark = Math.max(U.uNight.value, 1 - smooth(0.06, 0.4, L)); return this.lampLevel ?? clamp(Math.max(1 - smooth(0.1, 0.75, L), (1 - smooth(0.05, 0.36, U.uSunDir.value.y)) * 0.62, U.uNight.value)); }
  /** 天色有多暗 0..1，不受 lampLevel 影响 */
  dark = 0;
  get glow() { return this.u.uGlow.value; }
  update(f: FrameInfo, b: BoatPose, vx: number, vz: number) {
    const dt = Math.min(f.dt, 0.05), sw = this.sw, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), wx = U.uWind.value.x - vx, wz = U.uWind.value.y - vz, lx = wx * cy - wz * sy, lz = wx * sy + wz * cy, ws = Math.hypot(lx, lz);
    // 灯串、天线是摆：想保持竖直，带惯性，再被风推一把
    const ta = -b.pitch * 1.4 + lz * 0.022, tb = -b.roll * 1.4 + lx * 0.022; sw.va += ((ta - sw.a) * 26 - sw.va * 1.4) * dt; sw.vb += ((tb - sw.b) * 26 - sw.vb * 1.4) * dt; sw.a += sw.va * dt; sw.b += sw.vb * dt; const j = Math.sin(f.t * 2.1) * 0.05 + Math.sin(f.t * 3.4 + 1) * 0.03, sq = clamp(ws / 9, 0.15, 1);
    this.u.uSway.value.set(clamp(sw.b + j * sq, -0.7, 0.7), 0.55 + 0.45 * sq, clamp(sw.a + j * 0.6 * sq, -0.7, 0.7), Math.atan2(lx, lz)); for (const v of this.movers) if (v.d.kind === 'spin') v.o.rotation.y = f.t * 1.4;
    const g = this.level(); this.u.uGlow.value = 0.05 + g * 0.95; this.u.uWl.value = this.rise; if (this.halo) this.halo.visible = g > 0.03; for (const { l, p, k, day } of this.lit) { _v.copy(p).applyMatrix4(this.group.matrixWorld); l.x = _v.x; l.y = _v.y; l.z = _v.z; l.k = this.group.visible ? k * Math.max(g, day) : 0; }
    this.turn = damp(this.turn, b.steer, 6, dt); this.wheel = damp(this.wheel, b.steer, 7, dt);
    for (const v of this.movers) { if (v.d.kind === 'motor') v.o.rotation.y = this.turn * 0.5; else if (v.d.kind === 'wheel') v.o.rotation.z = -this.wheel * 1.5; }
  }
  /** 船首破浪点、船尾与两舷的吃水线位置（船身坐标，y=0），给浪花与航迹用 */
  water() {
    const S = this.model.shell, L = SHIPS[this.id as ShipId]?.len ?? 5, B = (SHIPS[this.id as ShipId]?.beam ?? 1.5) / 2; if (!S) return { bow: -L / 2 + 0.4, stern: L / 2 - 0.4, x: (z: number) => B * 1.2 * (1 - Math.pow(Math.abs(z) / (L / 2), 2) * 0.7) };
    let a = 0; while (a < 0.3 && S.s.keel(a) > 0) a += 0.01; let b = 1; while (b > 0.7 && S.s.keel(b) > 0) b -= 0.01; const z0 = S.z(a), z1 = S.z(b), c = S.s.cx ?? 0; return { bow: z0, stern: z1, x: (z: number) => c + S.xAt(a + ((z - z0) / (z1 - z0)) * (b - a), 0.05) };
  }
  /** 手握处的世界坐标：右手在舵柄 / 盘右侧，左手只在盘上 */
  grip(hand: 'R' | 'L', o: THREE.Vector3): THREE.Vector3 | null { const v = this.movers.find((x) => (hand === 'R' ? x.d.grip : x.d.gripL)); return v ? v.o.localToWorld(o.set(...(hand === 'R' ? v.d.grip! : v.d.gripL!))) : null; }
  dispose() { this.group.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); for (const m of this.mats) m.dispose(); this.liv.dispose(); for (const x of this.lit) this.engine.lights.remove(x.l); this.lit.length = 0; this.group.removeFromParent(); }
}
