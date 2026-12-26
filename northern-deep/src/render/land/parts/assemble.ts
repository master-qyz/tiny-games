// 把画好的 Kit 变成场景对象：烘焙遮蔽与灯光，然后至多 实心 / 布 / 流体 / 绳 / 灯晕 / 烟 六次绘制。
import * as THREE from 'three';
import type { IslandCtx } from '../api';
import { bake, Geo, type Lamp, type V3 } from './geo';
import type { Kit } from './kit';
import type { Lib } from './mat';
import { halos, lines, smoke, type Fx } from './fx';
import { signMesh, type Sign } from './signs';

export interface Built { group: THREE.Group; solid: THREE.Mesh | null; tris: number; dispose(): void }
export interface AssembleOpt { cell?: number; dist?: number; min?: number; ground?: boolean; lamps?: Lamp[]; smokes?: Parameters<typeof smoke>[1]; noBake?: boolean }
export function assemble(c: IslandCtx, lib: Lib, K: Pick<Kit, 'g' | 'k' | 'f'> & { signs?: Sign[] }, org: V3, o: AssembleOpt = {}): Built {
  const group = new THREE.Group(), fx: Fx[] = [], geos: THREE.BufferGeometry[] = [], sh = c.q.shadow > 0; group.position.set(...org); let tris = 0, solid: THREE.Mesh | null = null;
  const lamps = [...K.g.lamps, ...K.k.lamps, ...(o.lamps ?? [])], rays = c.q.level === 'low' ? 7 : 14, ground = o.ground === false ? null : (x: number, z: number) => c.heightAt(org[0] + x, org[2] + z) - org[1];
  if (!o.noBake) { bake(K.g, { cell: o.cell, dist: o.dist, min: o.min, rays, ground, lamps, more: [K.k] }); bake(K.k, { cell: (o.cell ?? 0.55) * 1.5, dist: o.dist, min: 0.5, rays: 7, ground, lamps }); }
  const add = (g: Geo, m: THREE.Material, cast: boolean, dep?: THREE.Material) => { if (!g.n) return null; const b = g.build(), x = new THREE.Mesh(b, m); geos.push(b); x.castShadow = cast && sh; x.receiveShadow = sh; if (dep) x.customDepthMaterial = dep; group.add(x); tris += g.idx.length / 3; return x; };
  solid = add(K.g, lib.solid, true); add(K.k, lib.cut, true, lib.cutDepth); add(K.f, lib.liquid, false);
  const rp = [...K.g.ropes, ...K.k.ropes], push = (f: Fx | null) => { if (f) { fx.push(f); group.add(f.object); } };
  push(lines(rp, [0, 0, 0])); if (K.signs?.length) push(signMesh(K.signs)); push(halos(lamps)); push(smoke(lib, [...K.g.smokes.map((s) => ({ p: s.p, s: s.s, c: s.c })), ...(o.smokes ?? [])]));
  return { group, solid, tris, dispose() { group.removeFromParent(); for (const g of geos) g.dispose(); for (const f of fx) f.dispose(); } };
}
/** 建立局部坐标：+z 指向 dir */
export function orient(K: Kit, dir: readonly [number, number]) { const a = Math.atan2(dir[0], dir[1]); for (const g of [K.g, K.k, K.f]) g.rotY(a); return a; }
