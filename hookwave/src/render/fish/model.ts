// 一条鱼的几何 + 图集，按（鱼种、外观、体长档、精度、金鳞）共享，引用计数归零才释放。
import * as THREE from 'three';
import type { Species } from '../../core/types';
import { hash } from '../../core/rng';
import { type Baked, bakeOf } from './bake';
import { Body, hinge, loft } from './body';
import { extras } from './extras';
import { fins } from './fins';
import { Geo } from './geo';
import { odd } from './odd';
import { type Spec, resolve } from './spec';
export interface Model { key: string; S: Spec; geo: THREE.BufferGeometry; bake: Baked; hinge: [number, number]; mouth: { s: number; p: [number, number, number] }; tris: number; refs: number }
const pool = new Map<string, Model>();
/** 整页的鱼图集缩多少：镜头离鱼从来不近的页面设成 0.5 */ export const ATLAS = { k: 1 };
export type SpLike = Pick<Species, 'id' | 'look' | 'tier' | 'clan'>;
export function acquire(sp: SpLike, len: number, detail: 0 | 1 | 2, atlas?: [number, number]): Model {
  const band = len < 0.6 ? 0 : Math.round(Math.log2(len / 0.6) * 1.5), key = [sp.id, hash(JSON.stringify(sp.look)), band, detail, atlas ?? ''].join('|'), old = pool.get(key); if (old) { old.refs++; return old; }
  const S = resolve(sp.look, len, detail, sp.id), g = new Geo(), b = new Body(S); let hg: [number, number], mouth: Model['mouth'];
  const o = odd(g, S); if (o) { hg = [0, 0]; mouth = o; } else { loft(g, b); fins(g, b); hg = hinge(b); mouth = { s: 0.01, p: [0, hg[0], S.mouth.sj + S.mouth.jc * 0.12 - 0.5] }; }
  extras(g, S, o ? null : b);
  const K = ATLAS.k, size: [number, number] = atlas ?? (detail === 2 ? (len > 10 ? [2048 * K, 1024 * K] : [1024 * K, 1024 * K]) : detail === 1 ? [512 * K, 512 * K] : [256, 128]), geo = g.build(size), m: Model = { key, S, geo, bake: bakeOf(geo, S, size), hinge: hg, mouth, tris: g.tris, refs: 1 };
  pool.set(key, m); return m;
}
export function release(m: Model): void { if (--m.refs > 0) return; pool.delete(m.key); m.geo.dispose(); m.bake.dispose(); }
