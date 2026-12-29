import * as THREE from 'three';
import { SPECIES } from '../src/shared/data';
import { mountScale, seatOf } from '../src/client/render/models/saddle';
import { understudies } from '../src/client/render/warm';
import { acquire, release } from '../src/client/render/models/beast/build';
/** 量鞍点：人坐的那一小块(x±.1, z±.12 米)的面高、两腿处的半宽，和登记表对照 */
export function probe(ids?: string[]) {
  const out: string[] = [];
  for (const d of Object.values(SPECIES)) {
    if (ids?.length && !ids.includes(d.id)) continue;
    const T = acquire(d.id, 0), g = T.geo, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = g.index, n = idx ? idx.count : pos.count, bx = T.box, k = mountScale(d.id, { h: T.height, l: bx.max.z - bx.min.z, w: bx.max.x - bx.min.x }), s = seatOf(d.id, T.height);
    const P = (i: number) => idx ? idx.getX(i) : i, bone = (v: number) => { let b = 0, w = -1; for (let j = 0; j < 4; j++) if (sw.getComponent(v, j) > w) { w = sw.getComponent(v, j); b = si.getComponent(v, j); } return T.bones[b].name; };
    let near: [number, string][] = [], tall = 0, tb = ''; const wid: Record<string, number> = {}; const p = new THREE.Vector3(), a = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let t = 0; t < n; t += 3) { const v = [P(t), P(t + 1), P(t + 2)], b = bone(v[0]); a.forEach((q, i) => q.fromBufferAttribute(pos as THREE.BufferAttribute, v[i])); for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) { p.set(0, 0, 0).addScaledVector(a[0], i / 6).addScaledVector(a[1], j / 6).addScaledVector(a[2], 1 - (i + j) / 6); const dx = Math.abs(p.x - s.x) * k, dz = Math.abs(p.z - s.z) * k; if (dx < .1 && dz < .1) { near.push([p.y, b]); if (p.y > tall) { tall = p.y; tb = b; } } if (dz < .1) { const dd = (s.y - p.y) * k; if (dd > -.02 && dd < .5 && !/^(wing|arm|claw|leg|tail|ear|nt|thigh|shin|h[lr]|fin)/.test(b)) { const key = dd < .12 ? 'a' : dd < .3 ? 'b' : 'c'; wid[key] = Math.max(wid[key] ?? 0, Math.abs(p.x)); } } } }
    near.sort((x, y) => y[0] - x[0]); const med = near.length ? near[Math.floor(near.length * .25)] : [0, '-'];
    out.push(`${d.id} k${k.toFixed(2)} 鞍y${s.y} 面高 max${tall.toFixed(2)}(${tb}) q25 ${(med[0] as number).toFixed(2)}(${med[1]}) 差${((s.y - tall) * k * 100).toFixed(0)}cm w登记${(s.w * k).toFixed(2)}m 量 ${Object.keys(wid).sort().map(q => q + (wid[q] * k).toFixed(2)).join(' ')} 鞍高${(s.y * k).toFixed(2)}m 长${((bx.max.z - bx.min.z) * k).toFixed(1)} 宽${((bx.max.x - bx.min.x) * k).toFixed(1)}`); release(T);
  }
  return out;
}
/** 留底里都有哪些着色器：键=程序缓存键 + 是否带骨骼 */
export const warmKeys = () => { const s = new Set<string>(); let n = 0; understudies(false).traverse(o => { const m = o as THREE.Mesh; if (!m.material) return; n++; for (const x of Array.isArray(m.material) ? m.material : [m.material]) s.add((x.customProgramCacheKey?.() ?? '').slice(0, 40).replace(/\s+/g, ' ') + '|' + ((o as THREE.SkinnedMesh).isSkinnedMesh ? 'bone' : (o as THREE.InstancedMesh).isInstancedMesh ? 'inst' : '-')); }); return { n, keys: [...s].sort() }; };
