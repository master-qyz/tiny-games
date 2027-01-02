// 礁石滩：家岛朝湾那一头一大片深褐色大石板，高低不平，低处积着青绿的水，外沿一圈白沫。排法在 depth.ts，这里照着画。
// 整片是一张网格：石板顶是平的，四边斜下去，跟邻居在沟底合上，所以没有一条黑缝，也数不出格子。水洼另一张，两次画完。
import * as THREE from 'three';
import { Rng } from '../../src/core/rng';
import type { RegionDef } from '../../src/core/types';
import type { Stage } from '../../src/game/stage';
import { Geo, L, mix3, noise3, norm, cross, sub, add, mul3, type C3, type V3 } from '../../src/render/land/parts/geo';
import { getLib, type Lib } from '../../src/render/land/parts/mat';
import { REEF, TIP } from '../chart';
import { FOOT, type ReefPlan, type Stone } from './depth';

const DARK: C3 = [0.07, 0.042, 0.03], MID: C3 = [0.135, 0.07, 0.04], WARM: C3 = [0.23, 0.128, 0.072], SAND: C3 = [0.34, 0.29, 0.19], WEED: C3 = [0.03, 0.05, 0.048], DEEP: C3 = [0.006, 0.085, 0.19];
const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 一条边切成几段、切出来的点往哪边歪：只看位置，两块石头各算各的也对得上 */
const STEP = 1.15;
const bend = (x: number, z: number, k: number): [number, number] => [x + (noise3(x * 0.9, 11, z * 0.9) - 0.5) * k, z + (noise3(x * 0.9, 47, z * 0.9) - 0.5) * k];

export class Reef {
  readonly group = new THREE.Group(); private lib: Lib; private mat: THREE.Material;
  constructor(st: Stage, readonly plan: ReefPlan, region: RegionDef) {
    const t = (this.lib = getLib(st.engine, region)), g = new Geo(REEF.seed), w = new Geo(REEF.seed + 1), R = new Rng(REEF.seed + 7);
    for (const s of plan.stones) this.stone(g, w, s, R);
    this.rubble(g, R); this.floor(g, st.land.heightAt); this.mat = matte(t.solid as THREE.MeshStandardMaterial);
    const mk = (x: Geo, m: THREE.Material) => { const e = new THREE.Mesh(x.build(), m); e.receiveShadow = true; this.group.add(e); return e; };
    mk(g, this.mat).castShadow = st.engine.q.shadow > 0; mk(w, t.liquid); this.group.name = 'reef'; st.engine.scene.add(this.group); this.group.updateMatrixWorld(true);
  }
  private stone(g: Geo, w: Geo, s: Stone, R: Rng) {
    const P = this.plan, n0 = s.poly.length, rim: V3[] = [], sea: boolean[] = [], cor: number[] = [], near = Math.hypot(s.x - TIP.x, s.z - TIP.z) < 16;
    for (let i = 0; i < n0; i++) { const a = s.poly[i]!, b = s.poly[(i + 1) % n0]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) continue; const m = Math.max(1, Math.round(l / STEP)), lobe = s.open[i]! && s.open[(i + n0 - 1) % n0]!; for (let k = 0; k < m; k++) { const t = k / m, c = !k && lobe ? 0.16 : 0, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, [x, z] = bend(px + (s.x - px) * c, pz + (s.z - pz) * c, 0.9); rim.push([x, P.low(x, z), z]); sea.push(s.open[i]!); cor.push(k ? 1 : 1.4); } }
    const n = rim.length; if (n < 3) return; const tone = R.next(), kx = s.x, kz = s.z;
    /** 从边上往里走 d 米：往石心缩，别缩过头。尖角多缩一点，石头才不像海星 */
    const inn = (i: number, d: number, y: number, j = 0): V3 => { const p = rim[i]!, dx = p[0] - kx, dz = p[2] - kz, r = Math.hypot(dx, dz) || 1, q = Math.max(0.3, 1 - (d * cor[i]! * (1 + j)) / r); return [kx + dx * q, y, kz + dz * q]; };
    const flat = (x: number, z: number) => s.y + (x - s.x) * s.a + (z - s.z) * s.b, jag = rim.map(() => R.range(-0.28, 0.28)), tag = s.y > 1.9 ? L.ROCK2 : L.ROCK;
    /** 一圈带子，u 外 d 里。棱角只圆一半：全圆像泡泡，全硬像纸折的 */
    const band = (u: V3[], d: V3[], c0: number, c1: number, a0: number, a1: number) => {
      const face = u.map((_, i) => { const j = (i + 1) % n; return norm(cross(sub(u[j]!, u[i]!), sub(d[i]!, u[i]!))); }), up = face.some((f) => f[1] < 0) && face.reduce((q, f) => q + f[1], 0) < 0 ? -1 : 1, T = g.ts[g.L]!; let run = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, f = mul3(face[i]!, up), p = mul3(face[(i + n - 1) % n]!, up), q = mul3(face[j]!, up), na = norm(add(f, add(f, p), 0.45)), nb = norm(add(f, add(f, q), 0.45)), l = Math.hypot(u[j]![0] - u[i]![0], u[j]![2] - u[i]![2]), h = Math.hypot(u[i]![0] - d[i]![0], u[i]![1] - d[i]![1], u[i]![2] - d[i]![2]), sh = R.range(0.9, 1.08); // 一面一面深浅不同，才看得出是凿出来的
        g.ao = a0; const a = g.v(...u[i]!, ...na, run / T, 0, c0 * sh), b = g.v(...u[j]!, ...nb, (run + l) / T, 0, c0 * sh); g.ao = a1; const c = g.v(...d[j]!, ...nb, (run + l) / T, h / T, c1 * sh), e = g.v(...d[i]!, ...na, run / T, h / T, c1 * sh); run += l;
        if (up > 0) { g.tri(a, b, c); g.tri(a, c, e); } else { g.tri(a, c, b); g.tri(a, e, c); } }
    };
    /** 顶面：分三四块微微错开的斜面，深浅各差一点，才是石头不是饼。hard 是几块（0 就是一整块平的） */
    const cap = (r: V3[], lift: number, k: number, kc: number, hard = 0) => {
      const T = g.ts[g.L]!, y = r.reduce((q, p) => q + p[1], 0) / n + lift, a = R.range(0, 6.28), d = hard ? s.r * 0.22 : 0, C: V3 = [kx + Math.cos(a) * d, y + (hard ? R.range(-0.02, 0.13) : 0), kz + Math.sin(a) * d], m = Math.max(1, Math.min(hard, n >> 1)); g.ao = 1;
      for (let q = 0; q < m; q++) {
        const i0 = Math.round((q * n) / m), i1 = Math.round(((q + 1) * n) / m), t = hard ? R.range(0.84, 1.1) : 1, f = hard ? norm(add(norm(cross(sub(r[i1 % n]!, C), sub(r[i0]!, C))), [0, 1, 0], 0.35)) : null, N = f && f[1] < 0 ? mul3(f, -1) : f, c = g.v(...C, ...(N ?? [0, 1, 0]), C[0] / T, C[2] / T, kc * t), id: number[] = [];
        for (let i = i0; i <= i1; i++) { const p = r[i % n]!; id.push(g.v(...p, ...(N ?? norm([(p[0] - kx) * 0.12, 1, (p[2] - kz) * 0.12])), p[0] / T, p[2] / T, k * t)); } for (let i = 0; i + 1 < id.length; i++) g.tri(c, id[i]!, id[i + 1]!);
      }
    };
    if (s.open.some(Boolean)) { // 靠海那几面接着往水里去：水线下先出一道浅台，浪打上来就是一圈白沫，再陡下去
      const out = (i: number, d: number, y: number): V3 => { const p = rim[i]!, e = 0.8, gx = P.gap(p[0] + e, p[2]) - P.gap(p[0] - e, p[2]), gz = P.gap(p[0], p[2] + e) - P.gap(p[0], p[2] - e), l = Math.hypot(gx, gz) || 1; return [p[0] + (gx / l) * d, y, p[2] + (gz / l) * d]; };
      g.pen(mix3(DARK, MID, 0.25), L.ROCK2, { jit: 0.1 }); const A = rim, B = rim.map((_, i) => out(i, 0.9, -0.85)), C = rim.map((_, i) => out(i, 2, -6)), T = g.ts[g.L]!;
      for (let i = 0; i < n; i++) { if (!sea[i]) continue; const j = (i + 1) % n; for (const [u, d] of [[A, B], [B, C]] as const) { let f = norm(cross(sub(u[j]!, u[i]!), sub(d[i]!, u[i]!))); const q = f[1] < 0 ? mul3(f, -1) : f; const v = [u[i]!, u[j]!, d[j]!, d[i]!].map((p, k) => g.v(...p, ...q, (p[0] + p[2]) / T, p[1] / T, k < 2 ? 1 : 0.8)); if (f[1] < 0) { g.tri(v[0]!, v[2]!, v[1]!); g.tri(v[0]!, v[3]!, v[2]!); } else { g.tri(v[0]!, v[1]!, v[2]!); g.tri(v[0]!, v[2]!, v[3]!); } } }
    }
    if (s.pool) { // 一个浅碗，碗底颜色往青里偏；水面一圈一圈从浅到深，不透明的材料也看着有底
      g.pen(mix3(MID, [0.1, 0.2, 0.17], 0.45), L.ROCK2, { jit: 0.08 }); const A = rim.map((_, i) => inn(i, s.slope * 0.55, s.y - 0.18, jag[i]!)); band(rim, A, 1, 0.8, 0.75, 0.8); cap(A, -0.3, 0.7, 0.6);
      const y = s.y, T = 1, C: C3[] = [[0.16, 0.2, 0.15], [0.045, 0.235, 0.225], [0.012, 0.135, 0.165]], rs = [s.slope * 0.1, s.slope * 0.75, s.slope * 1.5]; w.L = L.PLAIN; w.ao = 1;
      const id = rs.map((d, k) => { w.c = C[k]!; return rim.map((_, i) => { const p = inn(i, d, y, jag[i]! * 0.6); return w.v(...p, 0, 1, 0, p[0] / T, p[2] / T); }); }); w.c = C[2]!; const c = w.v(kx, y, kz, 0, 1, 0, kx / T, kz / T, 0.92);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (let k = 0; k < 2; k++) { w.tri(id[k]![i]!, id[k]![j]!, id[k + 1]![j]!); w.tri(id[k]![i]!, id[k + 1]![j]!, id[k + 1]![i]!); } w.tri(id[2]![i]!, id[2]![j]!, c); }
      return;
    }
    g.pen(mix3(MID, WARM, Math.min(1, 0.15 + tone * 0.6 + Math.max(0, s.y - 0.7) * 0.22)), tag, { jit: 0.05 }); g.part();
    const mid = rim.map((p, i) => { const q = inn(i, s.slope * 0.5, 0, jag[i]!); return [q[0], p[1] + (flat(q[0], q[2]) - p[1]) * (sea[i] ? 0.62 : FOOT), q[2]] as V3; }), edge = rim.map((_, i) => { const q = inn(i, s.slope, 0, jag[i]! * (s.flat ? 0.4 : 1)); return [q[0], flat(q[0], q[2]) - 0.1, q[2]] as V3; }), top = rim.map((_, i) => { const q = inn(i, s.slope + (near ? 0.2 : 0.16), 0, jag[i]! * (s.flat ? 0.4 : 1)); return [q[0], flat(q[0], q[2]), q[2]] as V3; });
    band(rim, mid, 0.3, 0.52, 0.35, 0.7); band(mid, edge, 0.52, 0.8, 0.7, 1); band(edge, top, 1, 1.12, 1, 1); cap(top, s.flat ? 0.02 : 0.05, 1.04, 0.97, s.flat ? 0 : s.r > 2.6 ? 4 : 3);
  }
  /** 礁石滩周围的海底：家岛这一圈是浅沙坪，隔着水亮堂堂一片浅绿，礁石就像摆在泳池边。铺一层长了海草的暗底，水一下就深了；沙滩跟前那一条留着亮的。
   *  浅坪外沿是一道坎，坎外头直接看进深水：底要是还绿着，水里就横着一道硬边。所以离石头几米就染成跟深水一样的蓝 */
  private floor(g: Geo, land: (x: number, z: number) => number) {
    const P = this.plan, B = P.box, S = 3, nx = Math.ceil((B.x1 - B.x0) / S), nz = Math.ceil((B.z1 - B.z0) / S), id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), D = new Float32Array(id.length), E = new Float32Array(id.length), T = g.ts[L.ROCK2]!; g.pen(WEED, L.ROCK2, { jit: 0 }); g.part();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i; D[k] = -land(B.x0 + i * S, B.z0 + j * S); E[k] = P.gap(B.x0 + i * S, B.z0 + j * S); }
    const at = (i: number, j: number) => { const k = j * (nx + 1) + i; if (id[k]! >= 0) return id[k]!; const x = B.x0 + i * S, z = B.z0 + j * S, d = D[k]!, q = sm(0.6, 1.5, d), gx = (D[k - 1] ?? d) - (D[k + 1] ?? d), gz = (D[k - nx - 1] ?? d) - (D[k + nx + 1] ?? d); const rim = Math.min(i - 1, j - 1, nx - 1 - i, nz - 1 - j); g.c = mix3(mix3(SAND, WEED, Math.min(1, q * (0.7 + 0.6 * noise3(x * 0.13, 5, z * 0.13)))), DEEP, q * sm(1, 8, E[k]!)); return (id[k] = g.v(x, -d - 0.6 + 1.1 * q * sm(0, 2, rim), z, ...norm([-gx, 2 * S, -gz]), x / T, z / T)); };
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * (nx + 1) + i, q = [k, k + 1, k + nx + 1, k + nx + 2]; if (q.every((n) => D[n]! < 0.6) || q.every((n) => D[n]! > 17) || q.every((n) => E[n]! < -4)) continue; const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); g.tri(a, b, c); g.tri(a, c, d); }
  }
  /** 平顶上翻倒的碎石，几处尖起来的石头。礁尖跟前不放：那儿要站人 */
  private rubble(g: Geo, R: Rng) {
    const S = this.plan.stones.filter((s) => !s.pool && !s.flat), far = (s: Stone) => Math.hypot(s.x - TIP.x, s.z - TIP.z);
    for (let i = 0; i < 70; i++) { const s = R.pick(S), q = R.range(0.25, 0.62), a = R.range(0, 6.28), d = s.r * R.range(0.2, 0.75), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (far(s) < 8) continue; g.pen(mix3(MID, WARM, R.next() * 0.7), L.ROCK2, { jit: 0.1 }); g.rock(x, this.plan.top(x, z) + q * 0.15, z, q * 1.25, q * 0.7, q, { d: 1, cuts: 6, rough: 0.08, flat: 0.8 }); }
    for (let i = 0, k = 0; i < 200 && k < 16; i++) { const s = R.pick(S); if (far(s) < 12 || s.r < 1.8 || s.e < 2) continue; k++; const h = R.range(0.9, 1.7), lean: V3 = [R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3)]; g.pen(mix3(MID, WARM, R.next() * 0.5), L.ROCK, { jit: 0.1 }); g.rock(s.x, s.y + h * 0.1, s.z, s.r * 0.62, h, s.r * 0.55, { d: 1, cuts: 5, rough: 0.07, flat: 0.75, shape: (p) => { const t = Math.max(0, p[1]), q = 1 - t * 0.72; return [p[0] * q + lean[0] * t, p[1], p[2] * q + lean[2] * t]; } }); }
  }
  dispose() { this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.mat.dispose(); this.group.removeFromParent(); this.lib.release(); }
}

/** 现成的石头料子沾了水会反光，一面一面的平石板反起来就是一块块发白的补丁。借它的花纹和青苔，把反光和潮线上那层灰白压下去 */
function matte(solid: THREE.MeshStandardMaterial) {
  const m = new THREE.MeshStandardMaterial().copy(solid), a = 'diffuseColor.rgb = al_ * mix(0.62, 1.0, kAo);'; m.onBeforeCompile = (s, r) => { solid.onBeforeCompile.call(solid, s, r); if (!s.fragmentShader.includes(a)) throw new Error('石头的着色器改过了，reef.ts 要跟着改'); s.fragmentShader = s.fragmentShader.replace('bn_ * 0.7', 'bn_ * 0.2').replace(a, a + ' roughnessFactor = max(roughnessFactor, 0.72);'); };
  const key = solid.customProgramCacheKey() + '|reef'; m.customProgramCacheKey = () => key; return m;
}

/** 把礁石滩印进「水面认得的海底高度」：岸边白沫、浪到浅处变小都读那张图，不印石头就像插在水里。返回改了几格 */
export function stampReef(st: Stage, P: ReefPlan): number {
  const T = st.land.heightTex, B = st.land.bounds, N = (T.image as { width: number }).width, D = (T.image as unknown as { data: Uint16Array }).data, cell = B.size / N, to = THREE.DataUtils.toHalfFloat, fr = THREE.DataUtils.fromHalfFloat, b = P.box; let n = 0;
  const x0 = B.x, z0 = B.z;
  for (let j = Math.floor((b.z0 - z0) / cell); j < (b.z1 - z0) / cell; j++) for (let i = Math.floor((b.x0 - x0) / cell); i < (b.x1 - x0) / cell; i++) {
    const e = P.gap(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell); if (e >= 30) continue; const k = (j * N + i) * 2, h = fr(D[k]!), d = fr(D[k + 1]!);
    // 石头底下当成陆地；贴边这一圈留够水，海面才肯在石头根上画白沫；再往外水色按深的算（底下铺了暗底，见 floor），越近沙滩越照旧
    const deep = Math.min(h, Math.max(h * (1 + 5 * sm(0.6, 1.8, -h)), -1.6 - Math.max(0, e - 2.3) * 1.5, -18));
    D[k] = to(e < -6 ? Math.max(h, 0.5) : e < 0 ? Math.max(h, -1.5 + (2 * -e) / 6) : Math.min(h + (deep - h) * (1 - sm(18, 30, e)), -Math.min(1.6, 0.9 + e * 0.3))); D[k + 1] = to(Math.min(d, e)); n++;
  }
  T.needsUpdate = true; st.ocean.setShore(T, B, st.land.heightAt); return n;
}
