// 花瀑：三角梅、藤花从柱顶、拱顶、浮岛边缘沿真实岩面垂下来。直接顺着岩体网格的列往下铺叶簇，所以贴着每一道檐口走。
// 一座岛一张静态网格，近处与远处两档共用同一次绘制（远档索引排在后面）。
import * as THREE from 'three';
import { Rng } from '../../../core/rng';
import type { IslandCtx } from '../api';
import type { Lib } from './mat';
import { Plant } from './plants';
import { A } from './tex';
import { add, cross, mix3, norm, type C3, type V3 } from './geo';

interface Hue { hi: C3; lo: C3; w: number }
const MAG: Hue = { hi: [1, 0.05, 0.38], lo: [0.42, 0.02, 0.2], w: 6 }, ORG: Hue = { hi: [1, 0.36, 0.05], lo: [0.42, 0.09, 0.03], w: 1 }, WHT: Hue = { hi: [1, 0.78, 0.86], lo: [0.5, 0.2, 0.36], w: 1 }, LAV: Hue = { hi: [0.62, 0.42, 1], lo: [0.25, 0.13, 0.55], w: 4 }, GRN: Hue = { hi: [0.18, 0.32, 0.05], lo: [0.05, 0.13, 0.03], w: 3 };
const SETS: Record<string, { hues: Hue[]; n: number; len: [number, number]; min: number }> = { mesa: { hues: [MAG, MAG, MAG, ORG, WHT, GRN], n: 0.95, len: [12, 44], min: 24 }, sky: { hues: [LAV, MAG, WHT, GRN, GRN], n: 0.42, len: [8, 26], min: 0 }, tropical: { hues: [MAG, GRN, ORG], n: 0.5, len: [2.5, 7], min: 8 }, home: { hues: [MAG, GRN, LAV], n: 0.5, len: [2.5, 7], min: 8 } };

export function cascades(c: IslandCtx, lib: Lib): { object: THREE.Mesh; lod(d: number): void; dispose(): void } | null {
  const set = SETS[c.def.kind], own = c.own; if (!set || !own) return null;
  const R = new Rng(c.def.seed * 389 + 7), g = new Plant(c.def.seed + 13), far: number[] = [], low = c.q.level === 'low', X = c.def.x, Z = c.def.z;
  own.meshes.forEach((m, mi) => {
    const s = own.monos[mi]!; if (!m.grid || (s.kind !== 'tower' && s.kind !== 'sky') || s.y1 < set.min) return;
    const [nu, , lip] = m.grid, W = nu + 1, P = m.pos, N = m.nor, small = s.y1 < 34 && s.kind === 'tower', k = small ? 0.42 : 1, want = Math.max(1, Math.round((6.283 * s.r * set.n) / (small ? 6 : 15) * (0.7 + 0.6 * R.next())));
    for (let f = 0; f < want; f++) {
      const hue = R.pick(set.hues), i0 = R.int(0, nu - 1), L = R.range(...set.len) * R.range(0.6, 1), wide = R.range(4.2, 10.5) * k, seg = (6.283 * s.r) / nu, half = Math.max(0, Math.round(wide / seg / 2)), strands = Math.max(2, Math.round(wide / (1.75 * k)));
      for (let q = 0; q < strands; q++) { // 中间的长、两边的短，下端参差
        const e = strands > 1 ? (q / (strands - 1)) * 2 - 1 : 0, u = i0 + e * half + R.range(-0.4, 0.4), ui = ((Math.floor(u) % nu) + nu) % nu, uf = u - Math.floor(u), len = L * (1 - 0.62 * e * e) * R.range(0.65, 1.1); let j = lip, run = -0.8 * k, px = 0, py = 0, pz = 0, first = true, last = 0, card = 0; const step = (small ? 0.75 : 2.0) * (low ? 1.5 : 1);
        while (j >= 1 && run < len) {
          const a = (j * W + ui) * 3, b = (j * W + ((ui + 1) % nu)) * 3, a4 = (a / 3) * 4, x = P[a]! + (P[b]! - P[a]!) * uf, y = P[a + 1]! + (P[b + 1]! - P[a + 1]!) * uf, z = P[a + 2]! + (P[b + 2]! - P[a + 2]!) * uf, n = norm([N[a4]! / 127, 0, N[a4 + 2]! / 127] as V3); if (y < 2.4) break;
          if (first) { px = x; py = y; pz = z; first = false; }
          const d = Math.hypot(x - px, y - py, z - pz), y0 = py, x0 = px, z0 = pz; let t = 0;
          while (last + (d - t) >= step || (j === lip && card === 0)) { // 岩面凹进去时花串不跟着缩，垂直挂下
            t += Math.max(0, step - last); last = 0; const h = d > 0 ? Math.min(1, t / d) : 0, v = Math.max(0, Math.min(1, run / len)), sz = (small ? 1.25 : 3.7) * (1 - 0.45 * v) * R.range(0.8, 1.25), off = 0.25 * sz + 0.25, c0: V3 = [x0 + (x - x0) * h + n[0] * off - X + R.range(-0.3, 0.3) * k, y0 + (y - y0) * h, z0 + (z - z0) * h + n[2] * off - Z + R.range(-0.3, 0.3) * k];
            const fc = norm(add(n, [R.range(-0.5, 0.5), R.range(0, 0.7), R.range(-0.5, 0.5)])), sd = norm(cross([0, 1, 0], fc)), up = norm(cross(fc, sd)), r = R.range(-0.7, 0.7), cr = Math.cos(r), sr = Math.sin(r), A1 = add(add([0, 0, 0], sd, cr), up, sr), B1 = add(add([0, 0, 0], up, cr), sd, -sr), nn = norm([n[0], 0.55, n[2]]), green = card === 0 || (hue !== GRN && R.chance(0.13)), col = green ? GRN : hue;
            g.tint(mix3(col.hi, col.lo, Math.min(1, 0.15 + R.next() * 0.6 + 0.25 * v)), 0.12); const hue2 = [nn, nn, nn, nn] as V3[], card4 = (z2: number) => { g.quadR([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, w]) => add(add(c0, A1, (p! * z2) / 2), B1, (w! * z2) / 2)), hue2, A.small, (w) => g.w(0.02 + 0.1 * v, 0.25 + 0.5 * v, (w > 1 ? 1 : 0.72) * R.range(0.8, 1))); };
            card4(sz); if (card % 3 === 0) { const i1 = g.idx.length; card4(sz * 1.75); far.push(...g.idx.splice(i1)); } card++; run += step; if (run >= len || d <= 0) break;
          }
          last += Math.max(0, d - t); px = x; py = y; pz = z; j--;
        }
      }
    }
  });
  // 海蚀拱与尖峰：没有行列可循，从挑出去的檐口往下悬空挂帘子
  own.meshes.forEach((m, mi) => {
    const s = own.monos[mi]!, horn = s.form === 'horn'; if (s.form !== 'karst' && !horn) return; const P = m.pos, N = m.nor, lipY = horn ? s.a! + 14 : s.y1 * 0.42, got: V3[] = [], cand: number[] = [], nv = m.idx[2]!, seen = new Set<number>(); for (const i of nv) { if (seen.has(i)) continue; seen.add(i); if (P[i * 3 + 1]! > lipY && Math.abs(N[i * 4 + 1]! - 12) < 38) cand.push(i); }
    const want = Math.round(s.r * (horn ? 0.42 : 1.35)), gap = horn ? 11 : 3.6; for (let t = 0; t < want * 8 && got.length < want && cand.length; t++) {
      const i = R.pick(cand), x = P[i * 3]!, y = P[i * 3 + 1]!, z = P[i * 3 + 2]!; if (got.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < gap)) continue; got.push([x, y, z]);
      const hue = R.pick(horn ? [GRN, GRN, MAG, ORG] : [MAG, MAG, GRN, GRN, ORG]), n = norm([N[i * 4]!, 0, N[i * 4 + 2]!] as V3), sx = -n[2], sz = n[0], k = horn ? 1.9 : 1, ns = R.int(2, horn ? 4 : 5), L = Math.min(y - 5, R.range(4, 13) * k);
      for (let q = 0; q < ns; q++) { const e = ns > 1 ? (q / (ns - 1)) * 2 - 1 : 0, len = L * (1 - 0.55 * e * e) * R.range(0.6, 1.1), off = e * ns * 0.42 * k, step = (low ? 1.7 : 1.15) * k; let card = 0;
        for (let run = -0.6; run < len; run += step) { const v = Math.max(0, run / len), sz0 = 1.75 * k * (1 - 0.55 * v) * R.range(0.8, 1.2), c0: V3 = [x + n[0] * 0.7 + sx * off - X + R.range(-0.25, 0.25), y - run, z + n[2] * 0.7 + sz * off - Z + R.range(-0.25, 0.25)], fc = norm(add(n, [R.range(-0.5, 0.5), R.range(0, 0.6), R.range(-0.5, 0.5)])), sd = norm(cross([0, 1, 0], fc)), up = norm(cross(fc, sd)), nn = norm([n[0], 0.55, n[2]]), col = card < 1 ? GRN : hue;
          g.tint(mix3(col.hi, col.lo, Math.min(1, 0.1 + R.next() * 0.5 + 0.3 * v)), 0.12); const put = (z2: number) => g.quadR([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, w]) => add(add(c0, sd, (p! * z2) / 2), up, (w! * z2) / 2)), [nn, nn, nn, nn] as V3[], A.small, (w) => g.w(0.04 + 0.12 * v, 0.3 + 0.6 * v, (w > 1 ? 1 : 0.75) * R.range(0.8, 1)));
          put(sz0); if (card % 3 === 0) { const i1 = g.idx.length; put(sz0 * 1.8); far.push(...g.idx.splice(i1)); } card++; } }
    } });
  if (!g.n) return null;
  const near = g.idx.length; for (const i of far) g.idx.push(i);
  const geo = g.build({ norm: true }), o = new THREE.InstancedMesh(geo, lib.leafBig, 1); o.setMatrixAt(0, new THREE.Matrix4()); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3); o.name = 'cascade'; o.castShadow = c.q.shadow > 0; o.receiveShadow = true; o.customDepthMaterial = lib.leafDepth; geo.setDrawRange(0, near);
  return { object: o, lod(d) { const e = d - c.def.r; if (e > 260) geo.setDrawRange(near, g.idx.length - near); else geo.setDrawRange(0, near); o.visible = e < 2200; o.castShadow = c.q.shadow > 0 && e < 160; }, dispose() { geo.dispose(); o.dispose(); } };
}
