// 把画好的 Kit 变成场景对象：烘焙遮蔽与灯光，然后 实心 / 布 / 绳 / 灯晕 / 烟 至多五次绘制，外加几件会动的；真灯登记到引擎灯池。
import * as THREE from 'three';
import { U } from '../../shared';
import type { LocalLight } from '../../engine';
import type { IslandCtx } from '../api';
import { LAMP, M, type ArchLib } from './arch';
import { bake, type Geo, type Lamp, type V3 } from './geo';
import type { Kit } from './kit-house';
import { halos, lines, puffs, type Fx, type Puff } from './fx';

export interface Built { group: THREE.Group; solid: THREE.Mesh | null; /** 细件：远了不画 */ fine: THREE.Object3D[]; tris: number; update(t: number): void; dispose(): void }
export interface BuildOpt { cell?: number; dist?: number; min?: number; ground?: boolean; smokes?: Puff[]; ang: number; /** 整座放大：活动件与灯要跟着 */ scale?: number }
export function build(c: IslandCtx, lib: ArchLib, K: Kit, org: V3, o: BuildOpt): Built {
  const group = new THREE.Group(), fx: Fx[] = [], geos: THREE.BufferGeometry[] = [], sh = c.q.shadow > 0, fine: THREE.Object3D[] = [], lights: LocalLight[] = [], E = c.engine.lights; group.position.set(...org); let tris = 0;
  const lamps: Lamp[] = [...K.g.lamps, ...K.k.lamps], low = c.q.level === 'low', ground = o.ground === false ? null : (x: number, z: number) => c.heightAt(org[0] + x, org[2] + z) - org[1];
  bake(K.g, { cell: o.cell, dist: o.dist, min: o.min ?? 0.4, rays: low ? 7 : 12, ground, lamps, more: [K.k] }); bake(K.k, { cell: (o.cell ?? 0.55) * 1.6, dist: o.dist, min: 0.6, rays: 6, ground, lamps });
  const add = (p: THREE.Object3D, g: Geo, m: THREE.Material, cast: boolean, dep?: THREE.Material) => { if (!g.n) return null; const b = g.build(), x = new THREE.Mesh(b, m); geos.push(b); x.castShadow = cast && sh; x.receiveShadow = sh; if (dep) x.customDepthMaterial = dep; p.add(x); tris += g.idx.length / 3; return x; };
  const push = (p: THREE.Object3D, f: Fx | null) => { if (f) { fx.push(f); p.add(f.object); fine.push(f.object); } };
  const solid = add(group, K.g, lib.solid, true), cut = add(group, K.k, lib.cut, true, lib.cutDepth); void cut;
  // 灯管自己发光、又细，投影只是浪费三角：索引拆一份出来，顶点共用
  if (solid && sh) { const g = solid.geometry, ix = g.index!, a: number[] = [], z: number[] = []; for (let i = 0; i < ix.count; i += 3) { const q = ix.getX(i); ((K.g.mm[q * 4]! & 63) === M.NEON ? z : a).push(q, ix.getX(i + 1), ix.getX(i + 2)); }
    if (z.length > 3000) { const e = new THREE.BufferGeometry(); for (const n in g.attributes) e.setAttribute(n, g.attributes[n]!); e.setIndex(g.attributes.position!.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(z), 1) : new THREE.BufferAttribute(new Uint16Array(z), 1)); e.boundingSphere = g.boundingSphere!.clone(); g.setIndex(g.attributes.position!.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(a), 1) : new THREE.BufferAttribute(new Uint16Array(a), 1)); const n = new THREE.Mesh(e, lib.solid); n.receiveShadow = true; geos.push(e); group.add(n); } }
  push(group, lines([...K.g.ropes, ...K.k.ropes], [0, 0, 0])); push(group, halos(lamps)); push(group, puffs(lib.noise, c.q.fx, [...K.g.smokes.map((s) => ({ p: s.p, s: s.s, c: s.c })), ...(o.smokes ?? [])]));
  const reg = (l: Kit['lights'][number], base: V3) => { const a = l.p; lights.push(E.add({ x: base[0] + a[0], y: base[1] + a[1], z: base[2] + a[2], r: l.r, col: [l.col[0], l.col[1], l.col[2]], k: l.k, beat: l.beat, prio: l.prio })); }; for (const l of K.lights) reg(l, org);
  // 活动件：自己的网格挂在转好朝向的小组下，灯晕跟着走
  const movs = K.mov.map((m) => { const h = new THREE.Group(), j = new THREE.Group(); h.position.set(...m.p); h.rotation.y = o.ang; h.scale.setScalar(o.scale ?? 1); h.add(j); group.add(h); const lm = [...m.K.g.lamps, ...m.K.k.lamps], P = m.K.g.pos; let e = 0; for (let i = 0; i < m.K.g.n * 3; i++) e = Math.max(e, Math.abs(P[i]!)); /* 小件要细格，不然薄板会被自己遮黑 */ const cell = Math.min(0.4, Math.max(0.09, e / 14)); bake(m.K.g, { cell, dist: cell * 7.5, min: 0.5, rays: 7, ground: null, lamps: lm }); bake(m.K.k, { cell: 0.6, dist: 3, min: 0.6, rays: 5, ground: null, lamps: lm }); add(j, m.K.g, lib.solid, true); add(j, m.K.k, lib.cut, false); push(j, lines([...m.K.g.ropes], [0, 0, 0])); push(j, halos(lm)); return { j, f: m.f }; });
  const night = () => LAMP.value, base = lights.map((l) => l.k); let last = -1;
  return { group, solid, fine, tris,
    update(t) { for (const m of movs) m.f(m.j, t, U.uBeat.value); const n = 0.06 + 0.94 * Math.min(1, night()); if (Math.abs(n - last) > 0.01) { last = n; lights.forEach((l, i) => { l.k = base[i]! * n; }); } },
    dispose() { group.removeFromParent(); for (const g of geos) g.dispose(); for (const f of fx) f.dispose(); for (const l of lights) E.remove(l); lights.length = 0; } };
}
/** 建立局部坐标：+z 指向 dir。返回转角 */
export function orient(K: Kit, dir: readonly [number, number]) { const a = Math.atan2(dir[0], dir[1]); for (const g of [K.g, K.k]) g.rotY(a); return a; }
