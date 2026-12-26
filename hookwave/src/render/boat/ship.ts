// 把 ShipModel 装配成场景物体：船身一次绘制、帆一次、绳一次、灯笼实例化一次、灯晕一次、封口一次。
import * as THREE from 'three';
import type { RGB } from '../../core/types';
import { clamp, damp, smooth } from '../../core/math';
import { LAYER, U, type Quality } from '../shared';
import type { FrameInfo } from '../engine';
import type { BoatPose } from '../api';
import { boatMaterial, haloMaterial, lampCount, ropeMaterial, type BoatUniforms } from './mat';
import { K, Mesher, curve, paint, xf, type V3 } from './mesh';
import { COL, MT, RP, WD, lantern } from './parts';
import { SailSet } from './sails';
import { sternDecal } from './decal';
import { weightless, skiff, sunrunner, type Rope, type RopeEnd, type ShipModel } from './ships';
import { roadie, mainstage, skimmer } from './ships2';

const BUILD: Record<string, (det: number) => ShipModel> = { skiff, sunrunner, roadie, skimmer, mainstage, weightless };
/** 漆色与帆色，setMods({ paint, sail }) 的取值即下标，0 为本色 */
export const PAINTS: (RGB | null)[] = [null, [0.4, 0.05, 0.026], [0.03, 0.14, 0.15], [0.4, 0.37, 0.3], [0.03, 0.033, 0.04], [0.5, 0.3, 0.07], [0.09, 0.06, 0.2], [0.05, 0.16, 0.06]];
export const DYES: (RGB | null)[] = [null, [0.44, 0.075, 0.04], [0.05, 0.17, 0.19], [0.5, 0.47, 0.4], [0.055, 0.055, 0.065], [0.5, 0.3, 0.08], [0.12, 0.08, 0.24], [0.08, 0.2, 0.09]];
const near = (a: number, b: number) => Math.abs(a - b) < 0.004;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();

/** 改装件，与船分开成一份网格，换装时只重建它 */
function buildMods(s: ShipModel, mods: Record<string, number>): Mesher | null {
  const m = new Mesher('mods'), k = Math.sqrt(s.hull.h.len / 8), f = s.fix;
  if (mods.ram) { m.use(MT(mods.ram > 1 ? COL.gold : COL.iron, 0.42)); m.with(xf(...f.ram, 0.06, 0, 0, k), () => { m.spar(curve([[0, 0.12, 0.62], [0, 0.02, 0.1], [0, 0.05, -0.55], [0, 0.18, -0.95]], 9), (t) => 0.15 * Math.pow(1 - t, 0.8) + 0.006, 8); for (const z of [0.35, 0.08, -0.16]) m.with(xf(0, 0.06, z, Math.PI / 2), () => m.lathe([[0.14, -0.03], [0.17, -0.02], [0.17, 0.02], [0.14, 0.03]], 10)); m.both(() => m.tube(curve([[0.1, 0.1, 0.2], [0.22, 0.2, 0.0], [0.26, 0.36, -0.28]], 6), (t) => 0.045 * (1 - 0.85 * t), 6)); }); }
  if (mods.harpoon) m.with(xf(...f.gun, 0, 0, 0, Math.min(1.25, 0.72 + k * 0.25)), () => { m.use(WD(COL.dark, 0.5)); m.lathe([[0.17, 0], [0.17, 0.05], [0.07, 0.1], [0.065, 0.52], [0.09, 0.56]], 10); m.use(MT(COL.iron, 0.45)); m.both(() => m.with(xf(0.09, 0.66, 0), () => m.box(0.03, 0.24, 0.12))); m.with(xf(0, 0.72, 0.05, 0.12), () => { m.spar([[0, 0, 0.42], [0, 0, 0.2], [0, 0, -0.62]], (t) => 0.075 - 0.028 * t, 10); m.use(MT(COL.gold, 0.36)); for (const z of [0.3, -0.05, -0.6]) m.with(xf(0, 0, z, Math.PI / 2), () => m.lathe([[0.06, -0.022], [0.075, -0.016], [0.075, 0.016], [0.06, 0.022]], 10)); m.use(MT([0.3, 0.3, 0.32], 0.3)); m.spar([[0, 0, -0.55], [0, 0, -1.02]], 0.014, 6); m.with(xf(0, 0, -1.02, -Math.PI / 2), () => m.lathe([[0.04, 0], [0.012, 0.12], [0, 0.17]], 4)); }); m.use(RP); m.with(xf(0, 0.2, 0.0), () => m.lathe([[0.07, 0], [0.12, 0.03], [0.1, 0.06], [0.12, 0.09], [0.1, 0.12], [0.12, 0.15], [0.07, 0.18]], 12)); });
  if (mods.lamp) { const p = f.lamp; m.use(WD(COL.dark, 0.5)); const o = p[0] < 0 ? -1 : 1, top: V3 = [p[0] + o * 0.55 * k, p[1] + 1.15 * k, p[2]]; m.spar(curve([p, [p[0] + o * 0.05, p[1] + 0.75 * k, p[2]], [p[0] + o * 0.3 * k, p[1] + 1.15 * k, p[2]], top], 8), 0.028 * k, 7); m.with(xf(...top, 0, 0, 0, k), () => { m.use(MT(COL.gold, 0.36)); m.lathe([[0.02, 0.04], [0.16, -0.06], [0.17, -0.09]], 12, { flip: true }); m.use(paint(K.GLOW, [0.62, 0.95, 0.9], 0.3, 1, 0.55)); m.with(xf(0, -0.17, 0), () => m.ball(0.1, 0.1, 0.1, 12, 8)); m.use(MT(COL.iron, 0.5)); for (let i = 0; i < 4; i++) m.with(xf(0, 0, 0, 0, (i * Math.PI) / 2), () => m.tube(curve([[0.15, -0.08, 0], [0.13, -0.2, 0], [0, -0.29, 0]], 5), 0.007, 4)); }); }
  if (mods.rack) m.with(xf(-s.rack.p[0], s.rack.p[1], s.rack.p[2]), () => { m.use(WD(COL.cedar, 0.5)); const n = Math.min(4, 1 + mods.rack!); for (const y of [0.22, 0.62]) m.with(xf(0, y, 0), () => m.box(0.05, 0.05, 0.16 * n + 0.1)); for (const z of [-1, 1]) m.beam([0, 0, z * 0.08 * n], [0, 0.72, z * 0.08 * n], 0.05, 0.05); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.16; m.use(WD([COL.bamboo, COL.dark, COL.green, COL.cinnabar][i % 4]!, 0.45, 0.2)); m.spar(curve([[0.05, 0.05, z], [0.06, 1.3, z + 0.05], [0.1, 2.2, z + 0.2 + i * 0.05], [0.18, 2.9, z + 0.42 + i * 0.1]], 10), (t) => 0.017 * (1 - 0.85 * t), 5); m.use(RP); m.spar([[0.05, 0.1, z], [0.055, 0.5, z]], 0.021, 6); } });
  if (mods.plate) { const h = s.hull; m.use(MT(COL.iron, 0.5)); m.both(() => { for (const [a, b] of [[0.0, 0.2], [0.8, 1]] as const) m.grid(10, 3, (u, v) => { const t = a + (b - a) * u, y = h.sAt(t, -0.25), p = h.P(t, y + (Math.min(0.97, h.sAt(t, 0.75 * k)) - y) * v); return [p[0] + 0.022, p[1], p[2]]; }, { flip: true, uv: (u, v) => [u * 3, v * 1] }); }); }
  return m.ix.length ? m : null;
}

export class ShipView {
  group = new THREE.Group(); model: ShipModel; sails: SailSet | null = null; movers: { kind: string; o: THREE.Mesh; grip: THREE.Vector3 }[] = [];
  lid: THREE.Mesh; private lamps: THREE.InstancedMesh; private halo: THREE.InstancedMesh; private sailMesh: THREE.Mesh | null = null; private ropes: { r: Rope; b: number; n: number; dyn: boolean }[] = []; private ropeGeo = new THREE.BufferGeometry(); private modMesh: THREE.Mesh | null = null;
  private mat: THREE.Material; private sw = { a: 0, b: 0, va: 0, vb: 0 }; private stroke = 0; private phase = 0; private mats: THREE.Material[] = []; /** 灯的明灭：null 随天色 */ lampLevel: number | null = null;
  constructor(public id: string, q: Quality, private u: BoatUniforms, mods: Record<string, number>) {
    const det = q.level === 'low' ? 0.6 : 1, s = (this.model = (BUILD[id] ?? skiff)(det)), m = s.m, mat = (this.mat = boatMaterial(u)); this.mats.push(mat);
    m.use(MT(COL.iron, 0.5)); for (const l of s.lamps) if (l.post) m.spar(curve([l.post, [l.post[0], l.p[1] - 0.1, l.post[2]], [l.post[0] + (l.p[0] - l.post[0]) * 0.4, l.p[1] + 0.09, l.post[2] + (l.p[2] - l.post[2]) * 0.4], l.p], 10), 0.016, 6);
    const pc = PAINTS[mods.paint ?? 0]; if (pc) for (let i = 0; i < m.c.length; i += 4) { for (const a of s.accent) { const k = m.c[i]! / Math.sqrt(a[0]); if (near(m.c[i + 1]!, Math.sqrt(a[1]) * k) && near(m.c[i + 2]!, Math.sqrt(a[2]) * k) && k > 0.4 && k < 1.3) for (let c = 0; c < 3; c++) m.c[i + c] = Math.sqrt(pc[c]!) * k; } }
    m.bakeAO(s.ao.cell / (det < 1 ? 0.8 : 1), s.ao.dist, s.ao.yMax); const add = (o: THREE.Mesh, cast = true) => { o.castShadow = cast; o.receiveShadow = true; this.group.add(o); return o; };
    add(new THREE.Mesh(m.build(), mat)); const dc = sternDecal(s); if (dc) { this.mats.push(dc.material as THREE.Material); add(dc, false); }
    for (const v of s.movers) { v.m.bakeAO(0.05, 0.3); const o = add(new THREE.Mesh(v.m.build(), mat)); o.position.set(...v.p); this.movers.push({ kind: v.kind, o, grip: new THREE.Vector3(...(v.grip ?? [0, 0, 0])) }); }
    if (s.sails.length) {
      const dye = DYES[mods.sail ?? 0]; const defs = dye ? s.sails.map((d) => { if (d.flag) return d; const c0 = d.p.c, col = d.col; return { ...d, p: { ...d.p, c: dye }, col: col ? (a: number, b: number): RGB => { const c = col(a, b); return [dye[0] * (c[0] / c0[0]), dye[1] * (c[1] / c0[1]), dye[2] * (c[2] / c0[2])]; } : undefined }; }) : s.sails;
      this.sails = new SailSet(defs, det); const sm = boatMaterial(u, { side: THREE.DoubleSide }); this.mats.push(sm); this.sailMesh = add(new THREE.Mesh(this.sails.geo, sm)); this.sailMesh.frustumCulled = false;
    }
    // 灯笼与灯晕
    const lm = new Mesher('lamp'); lantern(lm, s.lampShape, s.lampCol); const im = boatMaterial(u); this.mats.push(im); /* 实例网格与普通网格共用一份材质，每帧要来回重取两次着色器程序 */ this.lamps = new THREE.InstancedMesh(lm.build(), im, s.lamps.length); this.lamps.frustumCulled = false; this.lamps.castShadow = false; this.group.add(this.lamps);
    const hg = new THREE.CircleGeometry(1, 20); const hm = haloMaterial(u); this.mats.push(hm); hg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(s.lamps.map((l) => l.s * 0.95)), 1)); this.halo = new THREE.InstancedMesh(hg, hm, s.lamps.length); this.halo.frustumCulled = false; this.halo.layers.set(LAYER.FX); this.group.add(this.halo);
    if (s.lampCol) u.uLampCol.value.set(0.75, 0.86, 0.72); else u.uLampCol.value.set(1, 0.47, 0.16);
    // 封口：先于水面写深度
    const cm = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.mats.push(cm); this.lid = new THREE.Mesh(s.hull.lid(), cm); this.lid.renderOrder = -100; this.lid.layers.set(LAYER.WATER); this.group.add(this.lid);
    this.buildRopes(); this.setMods(mods);
  }
  setMods(mods: Record<string, number>) { if (this.modMesh) { this.group.remove(this.modMesh); this.modMesh.geometry.dispose(); this.modMesh = null; } const m = buildMods(this.model, mods); if (!m) return; m.bakeAO(0.05, 0.35); this.modMesh = new THREE.Mesh(m.build(), this.mat); this.modMesh.castShadow = this.modMesh.receiveShadow = true; this.group.add(this.modMesh); }
  private end(e: RopeEnd, o: THREE.Vector3) { return Array.isArray(e) ? o.set(...e) : this.sails!.point(e.s, e.u, e.v, o); }
  private buildRopes() {
    let nv = 0; const ix: number[] = []; if (!this.model.ropes.length) return;
    for (const r of this.model.ropes) { const n = r.sag ? 8 : 3; this.ropes.push({ r, b: nv, n, dyn: !Array.isArray(r.a) || !Array.isArray(r.b) }); for (let i = 0; i < n; i++) { const a = nv + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } nv += (n + 1) * 2; }
    const g = this.ropeGeo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(nv * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(nv * 2), 2)); g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g.setIndex(ix);
    for (const r of this.ropes) this.writeRope(r); const m = ropeMaterial(); this.mats.push(m); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.layers.set(LAYER.FX); this.group.add(o);
  }
  private writeRope({ r, b, n }: { r: Rope; b: number; n: number }) {
    const g = this.ropeGeo, P = (g.getAttribute('position') as THREE.BufferAttribute).array as Float32Array, D = (g.getAttribute('aP') as THREE.BufferAttribute).array as Float32Array, R = (g.getAttribute('aR') as THREE.BufferAttribute).array as Float32Array, C = (g.getAttribute('aCol') as THREE.BufferAttribute).array as Float32Array, c = r.c ?? COL.hemp, rad = r.r ?? 0.015;
    this.end(r.a, _v); this.end(r.b, _w); const dx = _w.x - _v.x, dy = _w.y - _v.y, dz = _w.z - _v.z, L = Math.hypot(dx, dy, dz) || 1, sg = r.sag ?? 0;
    for (let i = 0; i <= n; i++) { const t = i / n, sy = -4 * sg * t * (1 - t), ty = dy - 4 * sg * (1 - 2 * t); for (const s of [0, 1]) { const k = b + i * 2 + s; P[k * 3] = _v.x + dx * t; P[k * 3 + 1] = _v.y + dy * t + sy; P[k * 3 + 2] = _v.z + dz * t; D[k * 4] = dx / L; D[k * 4 + 1] = ty / L; D[k * 4 + 2] = dz / L; D[k * 4 + 3] = s * 2 - 1; R[k * 2] = rad; R[k * 2 + 1] = t * L; C[k * 3] = c[0]; C[k * 3 + 1] = c[1]; C[k * 3 + 2] = c[2]; } }
  }
  /** 灯火强弱：天黑、日低、天阴都点灯 */
  private level() { if (this.lampLevel !== null) return this.lampLevel; const s = U.uSunCol.value, a = U.uSkyAmb.value, L = (s.x * 0.3 + s.y * 0.59 + s.z * 0.11) * 0.3 + a.y; return clamp(Math.max(1 - smooth(0.1, 0.75, L), (1 - smooth(0.05, 0.36, U.uSunDir.value.y)) * 0.62, U.uNight.value)); }
  update(f: FrameInfo, b: BoatPose, vx: number, vz: number) {
    const s = this.model, dt = Math.min(f.dt, 0.05), sw = this.sw, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), wx = U.uWind.value.x - vx, wz = U.uWind.value.y - vz, lx = wx * cy - wz * sy, lz = wx * sy + wz * cy;
    this.sails?.update(f.t, dt, b.sail, lx, lz); if (this.sails) { let d = false; for (const r of this.ropes) if (r.dyn) { this.writeRope(r); d = true; } if (d) { (this.ropeGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true; (this.ropeGeo.getAttribute('aP') as THREE.BufferAttribute).needsUpdate = true; } }
    // 灯笼是摆：想保持竖直，带惯性，再被风推一把
    const ta = -b.pitch - lz * 0.012, tb = -b.roll + lx * 0.012; sw.va += ((ta - sw.a) * 22 - sw.va * 1.3) * dt; sw.vb += ((tb - sw.b) * 22 - sw.vb * 1.3) * dt; sw.a += sw.va * dt; sw.b += sw.vb * dt;
    const g = this.level(), n = lampCount({ level: this.u.uLamps.value.length === 1 ? 'low' : this.u.uLamps.value.length === 3 ? 'mid' : 'high' } as Quality); this.u.uGlow.value = 0.03 + g * (0.94 + 0.05 * Math.sin(f.t * 7.3) * Math.sin(f.t * 3.1)); let li = 0;
    s.lamps.forEach((l, i) => { const j = Math.sin(f.t * (1.7 + (i % 3) * 0.23) + i * 1.9) * 0.035; _q.setFromEuler(_e.set(sw.a * (1 + (i % 2) * 0.25) + j, 0, sw.b * (1 + (i % 3) * 0.16) + j * 0.7)); _m.compose(_v.set(...l.p), _q, _s.setScalar(l.s)); this.lamps.setMatrixAt(i, _m); _w.set(0, -0.24 * l.s, 0).applyQuaternion(_q).add(_v); _m.makeTranslation(_w.x, _w.y, _w.z); this.halo.setMatrixAt(i, _m); if (l.w > 0 && li < n) { _w.applyMatrix4(this.group.matrixWorld); this.u.uLamps.value[li++]!.set(_w.x, _w.y, _w.z, l.w * g); } });
    for (; li < n; li++) this.u.uLamps.value[li]!.w = 0; this.lamps.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true; this.halo.visible = g > 0.02;
    // 舵、桨、橹
    const row = clamp(Math.abs(b.throttle) + (Math.abs(b.steer) > 0.05 ? 0.35 : 0)); this.stroke = damp(this.stroke, row, 3, dt); this.phase += dt * (1.6 + 2.6 * Math.abs(b.throttle)) * (b.throttle < -0.05 ? -1 : 1);
    for (const v of this.movers) {
      const r = v.o.rotation; r.order = 'YXZ'; if (v.kind === 'rudder') r.y = damp(r.y, b.steer * 0.55, 6, dt);
      else if (v.kind === 'scull') { const a = Math.sin(this.phase * 1.5) * this.stroke; r.y = a * 0.16 - b.steer * 0.3; r.z = Math.cos(this.phase * 1.5) * 0.55 * this.stroke; r.x = -0.06 + 0.03 * Math.cos(this.phase * 3); }
      else { const sd = v.kind === 'oarR' ? 1 : -1, tn = clamp(1 + b.steer * -sd * 0.8, 0.2, 1.6) * this.stroke, a = this.phase * 1.35; r.y = sd * (0.36 + Math.sin(a) * 0.42 * tn); r.z = -sd * (0.36 - Math.cos(a) * 0.13 * tn - (1 - this.stroke) * 0.06); r.x = 0; } // 推桨入水、抬桨回位
    }
  }
  /** 手握处的世界坐标 */
  grip(kind: string, o: THREE.Vector3): THREE.Vector3 | null { const v = this.movers.find((x) => x.kind === kind); return v ? v.o.localToWorld(o.copy(v.grip)) : null; }
  get tris() { return this.model.m.tris; }
  dispose() { this.group.traverse((o) => { const g = (o as THREE.Mesh).geometry; g?.dispose(); }); for (const m of this.mats) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); } this.lamps.dispose(); this.halo.dispose(); }
}
