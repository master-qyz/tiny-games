/**
 * 批渲染：createProp 返回的 root 只是代理空对象（位置/朝向/可见性由实体层设置即可），真正的网格按「套件(Kit)」合并成 InstancedMesh，
 * 挂在 root 的父节点下。每帧随场景矩阵更新自动同步，无需调用 update；含视锥/距离剔除与远景低模切换。
 */
import * as THREE from 'three';
import type { Ctx } from '../../../contract';
import { Geo, MAT, env, hash2, rgb, type Built, type V3 } from './core';
import { SpriteField, type Emitter, emitter, type EmitOpt, type Kind } from './sprites';

/** 先画背面再画正面的半透明 */
export const CLEAR: THREE.Material[] = [MAT.tb, MAT.tf];
export interface Layer { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; cast: boolean; order: number }
/** 一种可实例化的外形；near/far 两级细节，按需生成 */
export class Kit {
  private l: (Layer[] | undefined)[] = [];
  constructor(public id: string, private make: (lo: boolean) => Layer[], public hasLo: boolean) {}
  layers(lo: boolean) { const i = lo && this.hasLo ? 1 : 0; return this.l[i] ??= this.make(!!i); }
  /** 释放显存（CPU 数据保留，再次使用时自动上传） */
  release() { for (const l of this.l) l?.forEach(x => { x.geo.dispose(); if (!Array.isArray(x.mat)) (x.mat.userData.tex as THREE.Texture | undefined)?.dispose(); }); }
}
const kits = new Map<string, Kit>();
const toLayers = (b: Built, cast: boolean): Layer[] => { const o: Layer[] = []; if (b.o) o.push({ geo: b.o, mat: b.ds ? MAT.d : MAT.o, cast, order: 0 }); if (b.t) { const n = b.t.index?.count ?? b.t.attributes.position.count; b.t.clearGroups(); b.t.addGroup(0, n, 0); b.t.addGroup(0, n, 1); o.push({ geo: b.t, mat: CLEAR, cast: false, order: 3 }); } return o; };
/** 定义（或取回）一个套件 */
export function kit(id: string, f: (g: Geo) => void, o: { ao?: number; lo?: boolean; cast?: boolean } = {}): Kit { let k = kits.get(id); if (!k) kits.set(id, k = new Kit(id, lo => { const g = new Geo(lo); f(g); return toLayers(g.done(o.ao), o.cast ?? true); }, o.lo ?? false)); return k; }
/** 自定义材质的套件（漩涡、水面、图标等） */
export function matKit(id: string, geo: () => THREE.BufferGeometry, mat: () => THREE.Material, order = 4): Kit { let k = kits.get(id); if (!k) kits.set(id, k = new Kit(id, () => [{ geo: geo(), mat: mat(), cast: false, order }], false)); return k; }

const ctx: { c: Ctx | null } = { c: null };
export const propCtx = () => ctx.c;
/** 地形高度（未绑定世界时返回 null） */
export const groundY = (x: number, z: number): number | null => { const t = ctx.c?.store.info?.terrain; return t ? t.height(x, z) : null; };

const I = new THREE.Matrix4(), M = new THREE.Matrix4(), S = new THREE.Matrix4(), tv = new THREE.Vector3(), tq = new THREE.Quaternion(), ax = new THREE.Vector3(), WHITE = new THREE.Color(1, 1, 1), tmpC = new THREE.Color();
export class Part {
  m = new THREE.Matrix4(); on = true; col = new THREE.Color(1, 1, 1); prop!: Prop; dirty = true;
  constructor(public kit: Kit) {}
  /** 设置局部变换 */
  set(p: V3, r: V3 = [0, 0, 0], s: number | V3 = 1): this { this.m.compose(tv.set(...p), tq.setFromEuler(eu.set(r[0], r[1], r[2], 'YXZ')), typeof s === 'number' ? ax.setScalar(s) : ax.set(...s)); return this.touch(); }
  show(on: boolean): this { if (on !== this.on) { this.on = on; this.touch(); } return this; }
  tint(c: string | null, k = 1): this { if (c) { const t = rgb(c); this.col.setRGB(1 + (t[0] - 1) * k, 1 + (t[1] - 1) * k, 1 + (t[2] - 1) * k); } else this.col.copy(WHITE); return this.touch(); }
  touch(): this { this.dirty = true; if (this.prop) this.prop.dirty = true; return this; }
}
const eu = new THREE.Euler();

export interface LightSrc { p: V3; c: string; power: number; radius: number; night: boolean; on: boolean }
/** 物件实例：若干部件 + 发射器 + 灯光 */
export class Prop {
  root = new THREE.Object3D(); parts: Part[] = []; ems: Emitter[] = []; lights: LightSrc[] = []; height = 1; r = 2; set: BatchSet | null = null;
  mw = new THREE.Matrix4(); dirty = true; vis = true; lod = 0; shake = 0; flash = 0; dist = 0; cull = 170; lodAt = 60;
  /** 每帧回调（仅可见时），返回 false 则停用 */
  tick?: (dt: number, t: number) => void; onDispose?: () => void; gone = false;
  private sheen = 0; private rim = false;
  private lx = NaN; private ly = 0; private lz = 0; private lr = 0; private ls = 0;
  constructor(public id: number) {
    this.root.matrixAutoUpdate = true; this.root.addEventListener('added', () => { const p = this.root.parent; if (p && !this.gone) BatchSet.of(p).add(this); }); this.root.addEventListener('removed', () => this.detach());
  }
  part(k: Kit, p?: V3, r?: V3, s?: number | V3): Part { const x = new Part(k); if (p || r || s) x.set(p ?? [0, 0, 0], r, s); x.prop = this; this.parts.push(x); this.set?.link(x); this.dirty = true; return x; }
  drop(x: Part | undefined) { if (!x) return; const i = this.parts.indexOf(x); if (i >= 0) { this.parts.splice(i, 1); this.set?.unlink(x); } }
  clear() { for (const x of [...this.parts]) this.drop(x); this.set?.sprites.remove(this.ems); this.ems = []; this.lights = []; }
  /** 撤去一部分发射器 */
  mute(l: Emitter[]) { if (!l.length) return; this.set?.sprites.remove(l); this.ems = this.ems.filter(e => !l.includes(e)); }
  emit(kind: Kind, o: EmitOpt): Emitter { const e = emitter(kind, o); this.ems.push(e); if (this.set) { owner.set(e, this); this.set.sprites.add(e); } return e; }
  light(p: V3, c: string, power = 1, radius = 10, night = true): LightSrc { const l = { p, c, power, radius, night, on: true }; this.lights.push(l); return l; }
  detach() { this.set?.remove(this); }
  /** 变换是否改变；写入 mw */
  sync(dt: number): boolean {
    const o = this.root, p = o.position; let ch = false;
    const sheen = o.userData.sheen ?? 0, rim = !!o.userData.rim;
    if (sheen !== this.sheen || rim !== this.rim) { this.sheen = sheen; this.rim = rim; ch = true; }
    if (p.x !== this.lx || p.y !== this.ly || p.z !== this.lz || o.rotation.y !== this.lr || o.scale.x !== this.ls || this.shake > 0) { this.lx = p.x; this.ly = p.y; this.lz = p.z; this.lr = o.rotation.y; this.ls = o.scale.x; this.mw.compose(p, o.quaternion, o.scale); ch = true; }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt); const k = this.shake * this.shake * 0.55, a = env.t.value * 46 + this.id; S.makeRotationFromEuler(eu.set(Math.sin(a) * k, 0, Math.cos(a * 0.83) * k)); this.mw.multiply(S); }
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 6); this.dirty = true; }
    return ch;
  }
  dispose() { this.gone = true; this.detach(); this.onDispose?.(); this.parts = []; this.ems = []; this.lights = []; }
}
const owner = new WeakMap<Emitter, Prop>();

/** 同一 (Kit, lod) 的实例集合 */
class Batch {
  parts = new Set<Part>(); meshes: THREE.InstancedMesh[] = []; cap = 0; dirty = true;
  constructor(public kit: Kit, public lod: number, public grp: THREE.Object3D) {}
  flush(shadow: boolean) {
    this.dirty = false; let n = 0; for (const p of this.parts) if (p.on && p.prop.vis && (p.prop.lod === this.lod || !p.kit.hasLo)) n++;
    if (n > this.cap || (!this.meshes.length && n)) { this.free(); this.cap = Math.max(4, Math.ceil(n * 1.5)); for (const l of this.kit.layers(!!this.lod)) { const m = new THREE.InstancedMesh(l.geo, l.mat, this.cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); m.frustumCulled = false; m.castShadow = l.cast && shadow; m.receiveShadow = l.order === 0; m.renderOrder = l.order; m.matrixAutoUpdate = false; m.name = 'prop:' + this.kit.id; m.matrixWorldNeedsUpdate = true; m.raycast = () => {}; this.meshes.push(m); this.grp.add(m); } }
    const m0 = this.meshes[0]; if (!m0) return; let i = 0;
    for (const p of this.parts) if (p.on && p.prop.vis && (p.prop.lod === this.lod || !p.kit.hasLo)) { M.multiplyMatrices(p.prop.mw, p.m); const f = p.prop.flash; tmpC.copy(p.col); if (f > 0) tmpC.multiplyScalar(1 + f * 0.9); for (const m of this.meshes) {
        m.setMatrixAt(i, M);
        const { sheen, rim } = p.prop.root.userData;
        // 实例色本来非负。摆阵时负红通道标记水光、热度与瞄准边，避免为每种状态拆批次。
        if ((sheen || rim) && (m.material === MAT.o || m.material === MAT.d)) m.instanceColor!.setXYZ(i, -1, sheen ?? 0, rim ? 1 : 0);
        else m.setColorAt(i, tmpC);
      }
      i++;
    }
    for (const m of this.meshes) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
  free() { for (const m of this.meshes) { m.removeFromParent(); m.dispose(); } this.meshes = []; this.cap = 0; }
}

/** 碎屑：小型实例化粒子池 */
class Chips {
  mesh: THREE.InstancedMesh; private live: { p: THREE.Vector3; v: THREE.Vector3; r: number; s: number; l: number; g: number }[] = []; private used = false;
  constructor() { const g = new Geo(); g.rock(0.5, '#ffffff', { s: [1, 0.7, 0.8] }, 0); this.mesh = new THREE.InstancedMesh(g.done(0).o!, MAT.o, 160); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(480).fill(1), 3); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false; this.mesh.raycast = () => {}; for (let i = 0; i < 160; i++) this.live.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, s: 0, l: 0, g: 0 }); }
  private at = 0;
  burst(p: THREE.Vector3, ground: number, cols: string[], n: number, pow: number, size: number) { for (let i = 0; i < n; i++) { const k = this.at = (this.at + 1) % 160, c = this.live[k], a = Math.random() * 6.283, s = pow * (0.4 + Math.random() * 0.8); c.p.set(p.x + Math.sin(a) * 0.25, p.y + (Math.random() - 0.3) * 0.5, p.z + Math.cos(a) * 0.25); c.v.set(Math.sin(a) * s, 1.4 * pow * (0.4 + Math.random()), Math.cos(a) * s); c.r = Math.random() * 6; c.s = size * (0.5 + Math.random()); c.l = 0.7 + Math.random() * 0.5; c.g = ground; tmpC.setRGB(...rgb(cols[i % cols.length])); this.mesh.setColorAt(k, tmpC); } this.mesh.instanceColor!.needsUpdate = true; this.used = true; }
  tick(dt: number) { if (!this.used) return; let any = false; this.live.forEach((c, i) => { if (c.l > 0) { any = true; c.l -= dt; c.v.y -= 13 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.g + 0.04 && c.v.y < 0) { c.p.y = c.g + 0.04; c.v.y *= -0.35; c.v.x *= 0.6; c.v.z *= 0.6; } c.r += dt * 9 * Math.min(1, Math.abs(c.v.x) + Math.abs(c.v.z)); const s = c.s * Math.min(1, Math.max(0, c.l) * 4); M.compose(c.p, tq.setFromEuler(eu.set(c.r, c.r * 0.7, 0)), ax.setScalar(s)); this.mesh.setMatrixAt(i, M); } else this.mesh.setMatrixAt(i, ZERO); }); this.mesh.count = any ? 160 : 0; this.mesh.visible = any; this.mesh.instanceMatrix.needsUpdate = true; this.used = any; }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const sets = new Map<THREE.Object3D, BatchSet>(); let last = 0;
const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), camP = new THREE.Vector3();
/** 一个父节点下的全部物件 */
export class BatchSet {
  static of(p: THREE.Object3D) { let s = sets.get(p); if (!s) sets.set(p, s = new BatchSet(p)); return s; }
  /** 父节点整个撤掉时调用：它不再随场景更新，显存只能在这里收 */
  static drop(p: THREE.Object3D) { const s = sets.get(p); if (!s) return; sets.delete(p); for (const x of [...s.props]) x.dispose(); for (const b of s.batches.values()) { b.free(); if (![...sets.values()].some(o => o.batches.has(b.kit.id + '|0') || o.batches.has(b.kit.id + '|1'))) b.kit.release(); } s.batches.clear(); s.sprites.dispose(); s.chips.mesh.geometry.dispose(); s.chips.mesh.dispose(); s.grp.removeFromParent(); }
  grp = new THREE.Group(); props = new Set<Prop>(); sprites = new SpriteField(); chips = new Chips(); private batches = new Map<string, Batch>(); private lightT = 0; private shadow = true;
  constructor(public parent: THREE.Object3D) {
    this.grp.name = 'props'; this.grp.matrixAutoUpdate = false; this.grp.add(this.sprites.mesh, this.chips.mesh); parent.add(this.grp);
    const base = this.grp.updateMatrixWorld; this.grp.updateMatrixWorld = f => { this.frame(); base.call(this.grp, f); };
  }
  link(p: Part) { for (const lod of p.kit.hasLo ? [0, 1] : [0]) { const k = p.kit.id + '|' + lod; let b = this.batches.get(k); if (!b) this.batches.set(k, b = new Batch(p.kit, lod, this.grp)); b.parts.add(p); b.dirty = true; } }
  unlink(p: Part) { for (const lod of [0, 1]) { const k = p.kit.id + '|' + lod, b = this.batches.get(k); if (b?.parts.delete(p)) b.dirty = true; } }
  add(p: Prop) { if (p.set === this) return; p.set?.remove(p); p.set = this; this.props.add(p); p.dirty = true; for (const x of p.parts) this.link(x); for (const e of p.ems) { owner.set(e, p); this.sprites.add(e); } }
  remove(p: Prop) { if (!this.props.delete(p)) return; p.set = null; for (const x of p.parts) this.unlink(x); this.sprites.remove(p.ems); }
  private frame() {
    const now = performance.now() / 1000, c = ctx.c; if (now - last > 0.0005) { dtG = Math.min(0.1, now - last); last = now; env.t.value = c ? c.engine.time.value : env.t.value + dtG; if (c) { const d = c.world?.daylight; if (d !== undefined) env.night.value = 1 - Math.min(1, Math.max(0, d)); } for (const s of sets.values()) s.fresh = true; }
    if (!this.fresh) return; this.fresh = false; const dt = dtG, t = env.t.value, cam = view.cam ?? c?.engine.camera ?? null, sh = c ? c.settings.quality.value !== 'low' : true;
    if (sh !== this.shadow) { this.shadow = sh; for (const b of this.batches.values()) { b.free(); b.dirty = true; } }
    if (cam) { cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); camP.setFromMatrixPosition(cam.matrixWorld); }
    const low = c?.settings.quality.value === 'low', far = low ? 0.6 : 1, near = low ? 0.42 : 1;   // 低档多给手机小屏用：简模换得更近
    for (const p of this.props) {
      const fl = p.flash > 0, moved = p.sync(dt); let vis = p.root.visible, lod = 0;
      if (cam && vis) { tv.setFromMatrixPosition(p.mw); p.dist = tv.distanceTo(camP); if (p.dist > p.cull * far + (p.vis ? 6 : 0)) vis = false; else if (p.dist > 22 + p.r) { sph.center.copy(tv); sph.center.y += p.height * 0.5; sph.radius = p.r + 5; vis = fr.intersectsSphere(sph); } const at = p.lodAt * near, soft = Math.min(5, at * 0.15); lod = p.dist > at + (p.lod ? -soft : soft) ? 1 : 0; }
      const vch = vis !== p.vis, all = moved || vch || fl || lod !== p.lod; p.vis = vis; p.lod = lod;
      if (all || p.dirty) { p.dirty = false; for (const x of p.parts) if (all || x.dirty) { x.dirty = false; this.touch(x); } if (moved || vch) for (const e of p.ems) { e.vis = vis; e.dirty = true; } }
      if (vis && p.tick) p.tick(dt, t);
    }
    for (const [k, b] of this.batches) { if (b.dirty) b.flush(sh); if (!b.parts.size) { b.free(); this.batches.delete(k); if (![...sets.values()].some(s => s.batches.has(b.kit.id + '|0') || s.batches.has(b.kit.id + '|1'))) b.kit.release(); } }
    this.sprites.flush((e, o) => { const p = owner.get(e); o.set(...e.o.p); if (p) o.applyMatrix4(p.mw); }); this.chips.tick(dt);
    if (pool.length && c && this.grp.parent && (this.lightT -= dt) <= 0) { this.lightT = 0.25; pickLights(this.props); }
    if (pool.length) for (const l of pool) { l.intensity += (l.userData.to - l.intensity) * Math.min(1, dt * 5) || 0; }
  }
  private fresh = true;
  private touch(x: Part) { const a = this.batches.get(x.kit.id + '|0'), b = x.kit.hasLo ? this.batches.get(x.kit.id + '|1') : undefined; if (a) a.dirty = true; if (b) b.dirty = true; }
  /** 从物件局部点迸出碎屑 */
  chip(p: Prop, at: V3, cols: string[], n: number, pow = 2.2, size = 0.12) { tv.set(...at).applyMatrix4(p.mw); this.chips.burst(tv, p.mw.elements[13], cols, n, pow, size); }
}
let dtG = 0;
/** 陈列页/预览可指定剔除用相机；null=不剔除 */
export const view: { cam: THREE.Camera | null } = { cam: null };

// ───── 灯光池：固定数量点光源分配给最近的灯具，避免灯数变化触发重编译 ─────
const pool: THREE.PointLight[] = [];
function pickLights(props: Set<Prop>) {
  const night = env.night.value, c: { l: LightSrc; p: Prop; d: number }[] = []; for (const p of props) if (p.lights.length && p.root.visible && p.dist < 60) for (const l of p.lights) if (l.on && (!l.night || night > 0.25)) c.push({ l, p, d: p.dist - l.radius * 0.5 - (pool.some(x => x.userData.src === l) ? 3 : 0) }); c.sort((a, b) => a.d - b.d);
  const want = c.slice(0, pool.length), free = pool.filter(x => !want.some(w => w.l === x.userData.src));
  for (const x of free) { x.userData.src = null; x.userData.to = 0; }
  for (const w of want) { let x = pool.find(o => o.userData.src === w.l); if (!x) { x = free.pop()!; x.userData.src = w.l; x.intensity = 0; } x.color.setRGB(...rgb(w.l.c)); x.distance = w.l.radius * 1.5; x.position.set(...w.l.p).applyMatrix4(w.p.mw); x.userData.to = w.l.power * (w.l.night ? 4 + night * 22 : 10 + night * 14); }
}
/** 由 App 装配时调用一次：接入时间、昼夜、画质、相机剔除与灯光池 */
export function bindProps(c: Ctx) {
  ctx.c = c; const N = { low: 0, mid: 3, high: 5 };
  c.settings.quality.subscribe(v => { while (pool.length > N[v]) { const l = pool.pop()!; l.removeFromParent(); l.dispose(); } while (pool.length < N[v]) { const l = new THREE.PointLight('#ffffff', 0, 12, 1.8); l.userData = { src: null, to: 0 }; pool.push(l); c.engine.scene.add(l); } });
}
export const rnd = (id: number, k = 0) => hash2(id, k, 517); export { I as IDENT };
