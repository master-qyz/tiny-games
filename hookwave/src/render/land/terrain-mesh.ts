// 地形的显存数据与绘制：细分距离渐变的地面（一次实例化绘制）、岩体（一次批绘）、远影图。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Engine } from '../engine';
import { U } from '../shared';
import type { IslandKind, RegionDef } from '../../core/types';
import { CELL, GN, ORG, TC, TN, type LandField, type Tile } from '../../world/terrain';
import { buildMono, type MonoMesh } from '../../world/terrain-mono';
import { groundMaterial, landUniforms, monoMaterial, type LandUniforms } from './terrain-glsl';
import { acquireMats, releaseMats } from './terrain-tex';

// ───── 半精度转换（表驱动，比逐个调用快一个量级） ─────
const F32 = new Float32Array(1), I32 = new Int32Array(F32.buffer);
export const half = (v: number): number => { F32[0] = v; const x = I32[0]!, s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112; if (e <= 0) return s; if (e > 30) return s | 0x7bff; return s | (e << 10) | ((x >> 13) & 0x3ff); };

/** 片的法线 + 遮蔽 + 遮罩。遮蔽取三种尺度的「周围比我高多少」 */
function bakeTile(t: Tile, st: number, out: Uint8Array, off: number) {
  const n = (TN - 1) / st + 1, m = 3, w = Math.floor((TN - 1) / m) + 1, lo = new Float32Array(w * w), occ = new Float32Array(w * w), a = new Float32Array(w * w), b = new Float32Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) lo[j * w + i] = t.t[j * m * TN + i * m]!;
  for (const [r, k] of [[1, 0.3], [4, 0.34], [11, 0.36]] as const) { // 盒式模糊两遍
    for (let j = 0; j < w; j++) { let s = 0; for (let i = -r; i <= r; i++) s += lo[j * w + Math.max(0, Math.min(w - 1, i))]!; for (let i = 0; i < w; i++) { a[j * w + i] = s / (2 * r + 1); s += lo[j * w + Math.min(w - 1, i + r + 1)]! - lo[j * w + Math.max(0, i - r)]!; } }
    for (let i = 0; i < w; i++) { let s = 0; for (let j = -r; j <= r; j++) s += a[Math.max(0, Math.min(w - 1, j)) * w + i]!; for (let j = 0; j < w; j++) { b[j * w + i] = s / (2 * r + 1); s += a[Math.min(w - 1, j + r + 1) * w + i]! - a[Math.max(0, j - r) * w + i]!; } }
    const g = 1 / (r * m * CELL * 0.62); for (let q = 0; q < w * w; q++) { const o = Math.max(-0.25, Math.min(1, (b[q]! - lo[q]!) * g)); occ[q]! += o * k; }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * st, y = j * st, k = y * TN + x, l = x ? k - 1 : k, r = x < TC ? k + 1 : k, u = y ? k - TN : k, d = y < TC ? k + TN : k, nx = (t.g[l]! - t.g[r]!) / ((r - l) * CELL), nz = (t.g[u]! - t.g[d]!) / (((d - u) / TN) * CELL), q = 1 / Math.sqrt(1 + nx * nx + nz * nz);
    const fx = Math.min(w - 1.001, x / m), fy = Math.min(w - 1.001, y / m), ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, c = iy * w + ix, o = (occ[c]! * (1 - ax) + occ[c + 1]! * ax) * (1 - ay) + (occ[c + w]! * (1 - ax) + occ[c + w + 1]! * ax) * ay, p = off + (j * n + i) * 4;
    out[p] = nx * q * 127.5 + 127.5; out[p + 1] = nz * q * 127.5 + 127.5; out[p + 2] = Math.max(0, Math.min(1, 0.94 - o * 0.95)) * 255; out[p + 3] = t.m[k]!;
  }
}
const floatTex = (d: Float32Array, n: number) => { const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.internalFormat = 'R32F'; t.needsUpdate = true; return t; };

export interface TerrainView {
  group: THREE.Group; u: LandUniforms; heightTex: THREE.DataTexture; bounds: { x: number; z: number; size: number };
  /** 换一份场（剧情显隐后） */ setField(f: LandField, step?: () => Promise<void>): Promise<void>;
  update(cam: THREE.PerspectiveCamera, t: number): void; dispose(): void;
}
const GRID = 16;
export function createTerrain(engine: Engine, region: RegionDef, kinds: IslandKind[], maxTiles: number): TerrainView {
  const q = engine.q, low = q.level === 'low', st = low ? 2 : 1, tn = TC / st + 1, u = landUniforms(region, kinds, region.sky.lockTime !== undefined && region.id !== 'skysea'), group = new THREE.Group(), D = Math.max(1, maxTiles);
  u.uMat.value = acquireMats(engine.renderer, low ? 256 : 512);
  // 片：高度数组 + 法线遮蔽数组
  const hData = new Float32Array(tn * tn * D), nData = new Uint8Array(tn * tn * D * 4), hArr = new THREE.DataArrayTexture(hData, tn, tn, D), nArr = new THREE.DataArrayTexture(nData, tn, tn, D);
  hArr.format = THREE.RedFormat; hArr.type = THREE.FloatType; hArr.internalFormat = 'R32F'; hArr.minFilter = hArr.magFilter = THREE.NearestFilter;
  nArr.format = THREE.RGBAFormat; nArr.type = THREE.UnsignedByteType; nArr.minFilter = THREE.LinearMipmapLinearFilter; nArr.magFilter = THREE.LinearFilter; nArr.generateMipmaps = true; nArr.anisotropy = 4;
  const gTex = floatTex(new Float32Array(GN * GN), GN), gnData = new Uint8Array(GN * GN * 4), gnTex = new THREE.DataTexture(gnData, GN, GN, THREE.RGBAFormat, THREE.UnsignedByteType); gnTex.minFilter = THREE.LinearMipmapLinearFilter; gnTex.magFilter = THREE.LinearFilter; gnTex.generateMipmaps = true;
  u.uTG.value = hArr; u.uTile.value = nArr; u.uGG.value = gTex; u.uGlob.value = gnTex;
  // 给海与外界的高度图
  const HN = low || q.lean ? 1024 : 2048, hs = 4096 / HN, hdata = new Uint16Array(HN * HN * 2), heightTex = new THREE.DataTexture(hdata, HN, HN, THREE.RGFormat, THREE.HalfFloatType); heightTex.minFilter = heightTex.magFilter = THREE.LinearFilter; heightTex.flipY = false;
  const bounds = { x: ORG - (hs * CELL) / 2, z: ORG - (hs * CELL) / 2, size: 4096 * CELL };

  // ── 地面 ──
  const g0 = low ? GRID / 2 : GRID, pg = new THREE.PlaneGeometry(1, 1, g0, g0), geo = new THREE.InstancedBufferGeometry(), pos = new Float32Array((g0 + 1) ** 2 * 3), nor = new Float32Array(pos.length), idx: number[] = [], CAP = 700;
  pg.dispose(); for (let j = 0; j <= g0; j++) for (let i = 0; i <= g0; i++) { const k = (j * (g0 + 1) + i) * 3; pos[k] = i; pos[k + 2] = j; nor[k + 1] = 1; }
  for (let j = 0; j < g0; j++) for (let i = 0; i < g0; i++) { const a = j * (g0 + 1) + i, b = a + 1, c = a + g0 + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); iA.setUsage(THREE.DynamicDrawUsage); iB.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iA', iA); geo.setAttribute('iB', iB);
  const gm = groundMaterial(u, low ? 0 : 1, low, CELL, ORG, tn, GN, !!q.lean), ground = new THREE.Mesh(geo, gm.mat); ground.customDepthMaterial = gm.depth; ground.frustumCulled = false; ground.castShadow = false; ground.receiveShadow = true; // 山影由 farSun 远影图管，地面再画一遍阴影要多花近十万三角
  ground.name = 'ground'; if (q.lean) ground.renderOrder = 900; /* 只比天早一步：上头盖着的礁石、湾底先画，底下看不见的就不算了 */ group.add(ground);

  // ── 岩体 ──
  let batch: THREE.BatchedMesh | null = null, monos: { id: number; lod: number[]; x: number; y: number; z: number; r: number; own: string; cur: number; far: number }[] = [], floeM: typeof monos = [];
  const mm = monoMaterial(u, low ? 0 : 1);
  const toGeo = (m: MonoMesh, l: number, pal: number): THREE.BufferGeometry => { // 抽稀后重排顶点
    const src = m.idx[l]!, map = new Int32Array(m.pos.length / 3).fill(-1), ix = new Uint32Array(src.length); let n = 0; for (let i = 0; i < src.length; i++) { const a = src[i]!; if (map[a]! < 0) map[a] = n++; ix[i] = map[a]!; }
    const P = new Float32Array(n * 3), N = new Int8Array(n * 4), A = new Uint8Array(n * 4); for (let a = 0; a < map.length; a++) { const b = map[a]!; if (b < 0) continue; for (let c = 0; c < 3; c++) P[b * 3 + c] = m.pos[a * 3 + c]!; for (let c = 0; c < 4; c++) { N[b * 4 + c] = m.nor[a * 4 + c]!; A[b * 4 + c] = m.aux[a * 4 + c]!; } A[b * 4 + 3]! += pal * 16; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(A, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.bound[0], m.bound[1], m.bound[2]), m.bound[3]); return g; };
  const makeBatch = (f: LandField) => {
    const items = f.own.flatMap((o) => o.meshes.map((m) => ({ o, m, pal: Math.max(0, kinds.indexOf(o.def.kind)) }))); if (!items.length) return;
    const start = low ? 1 : 0, geos = items.map((it) => { const same = it.m.idx[0] === it.m.idx[1]; return { it, g: same ? [toGeo(it.m, 0, it.pal)] : [start, start + 1, 2].filter((v, i, a) => v < 3 && a.indexOf(v) === i).map((l) => toGeo(it.m, l, it.pal)) }; });
    const fl = f.own.some((o) => o.floes.length) ? [0, 1, 2, 3].map((k) => toGeo(buildMono({ kind: 'floe', x: 0, z: 0, y0: 0, y1: 0.09, r: 1, seed: 40 + k }), low ? 1 : 0, 0)) : [];
    const all = [...geos.flatMap((g) => g.g), ...fl], nv = all.reduce((s, g) => s + g.attributes.position!.count, 0), ni = all.reduce((s, g) => s + g.index!.count, 0), nf = f.own.reduce((s, o) => s + o.floes.length, 0);
    batch = new THREE.BatchedMesh(items.length + nf, nv, ni, mm); batch.castShadow = batch.receiveShadow = true; batch.name = 'mono'; batch.frustumCulled = false; const I = new THREE.Matrix4();
    for (const { it, g } of geos) { const lod = g.map((x) => batch!.addGeometry(x)), id = batch.addInstance(lod[0]!), [x, y, z, r] = it.m.bound; batch.setMatrixAt(id, I); monos.push({ id, lod, x, y, z, r, own: it.o.id, cur: 0, far: it.m.idx[0] === it.m.idx[1] ? 1500 : 1e9 }); }
    const fg = fl.map((g) => batch!.addGeometry(g)), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const o of f.own) for (const w of o.floes) { const id = batch.addInstance(fg[w.k]!); batch.setMatrixAt(id, I.compose(P.set(w.x, 0, w.z), Q.setFromAxisAngle(Y, w.yaw), S.set(w.r, 6 + w.r * 0.8, w.r))); floeM.push({ id, lod: [], x: w.x, y: 0, z: w.z, r: w.r, own: o.id, cur: 0, far: 1400 }); }
    for (const g of all) g.dispose(); group.add(batch);
  };

  // ── 远影：沿太阳方向倍增步长取「遮挡高度」的最大值，八遍覆盖一千五百米 ──
  const SN = low ? 512 : 1024, rt = () => new THREE.WebGLRenderTarget(SN, SN, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }), RT = [rt(), rt(), rt()], sq = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, d: { value: new THREE.Vector3() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D a; uniform vec3 d; void main(){ float h = texture2D(a, vUv).r, k = texture2D(a, vUv + d.xy).r - d.z; gl_FragColor = vec4(max(h, k), 0.0, 0.0, 1.0); }' }));
  const PASS = low ? 7 : 8, sun = new THREE.Vector3(), want = new THREE.Vector3(); let phase = -1, shown = 0, first = true;
  u.uSunH.value = RT[0]!.texture; u.uSunB.value.set(bounds.x, bounds.z, 1 / bounds.size, 0);
  const sunPass = (r: THREE.WebGLRenderer, all: boolean) => {
    want.copy(U.uSunDir.value); if (phase < 0) { if (!first && want.dot(sun) > 0.99994) return; sun.copy(want); phase = 0; first = false; }
    const old = r.getRenderTarget(), m = sq.material as THREE.ShaderMaterial, hl = Math.max(1e-3, Math.hypot(sun.x, sun.z)), tan = Math.max(sun.y, 0.035) / hl, step = bounds.size / SN, work = [1, 2].map((i) => RT[(shown + i) % 3]!);
    do { const s = 2 ** phase * step; m.uniforms.a!.value = phase ? work[(phase + 1) & 1]!.texture : heightTex; m.uniforms.d!.value.set((sun.x / hl) * s / bounds.size, (sun.z / hl) * s / bounds.size, s * tan); r.setRenderTarget(work[phase & 1]!); sq.render(r); phase++; } while (all && phase < PASS);
    r.setRenderTarget(old); if (phase >= PASS) { const w = work[(PASS + 1) & 1]!; shown = RT.indexOf(w); u.uSunH.value = w.texture; u.uSunB.value.w = 1; phase = -1; }
  };
  const offPre = engine.addPre(20, () => { if (field) sunPass(engine.renderer, first); });

  // ── 选块 ──
  let field: LandField | null = null, n = 0; const mm64 = new Float32Array(64 * 64 * 2), tileAt = new Int8Array(64 * 64), frus = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(), palOf: number[] = [], ext = { x: 0, z: 0, y: 0 }; let R0 = 130, deep = 80;
  const bound = (x: number, z: number, s: number) => { const a = Math.max(0, x >> 6), b = Math.max(0, z >> 6), c = Math.min(63, (x + s - 1) >> 6), d = Math.min(63, (z + s - 1) >> 6); let lo = 1e9, hi = -1e9; for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const k = (j * 64 + i) * 2; lo = Math.min(lo, mm64[k]!); hi = Math.max(hi, mm64[k + 1]!); } ext.x = lo; ext.y = hi; };
  const cull = (x: number, z: number, s: number): boolean => { bound(x, z, s); if (ext.y < -deep) return true; const h = s * CELL * 0.5, cy = (Math.max(ext.x, -deep * 1.5) + ext.y) / 2; sph.center.set(ORG + x * CELL + h, cy, ORG + z * CELL + h); sph.radius = Math.hypot(h, h, ext.y - cy); return !frus.intersectsSphere(sph); };
  const near = (x: number, z: number, s: number) => { const x0 = ORG + x * CELL, z0 = ORG + z * CELL, w = s * CELL, dx = Math.max(x0 - cx, 0, cx - x0 - w), dz = Math.max(z0 - cz, 0, cz - z0 - w); return Math.hypot(dx, dz, cy); };
  let cx = 0, cz = 0, cy = 0; const FM = new Uint8Array(16);
  const emit = (x: number, z: number, s: number, L: number) => { // s 为整块边长（格），此处画四分之一
    if (n >= CAP) return; if (cull(x, z, s)) return;
    let t = -1; const a = x >> 6, b = z >> 6, c = Math.min(63, (x + s - 1) >> 6), d = Math.min(63, (z + s - 1) >> 6); FM.fill(0); let best = 0; for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const k = tileAt[j * 64 + i]!; if (k >= 0 && ++FM[k & 15]! > best) { best = FM[k & 15]!; t = k; } }
    const f = field!, step = (1 << L) * (low ? 2 : 1), fine = step < 4 ? t : -1, T = t >= 0 ? f.tiles[t]! : null; iA.setXYZW(n, x, z, step, fine); iB.setXYZW(n, T ? T.ix : 0, T ? T.iz : 0, t, t >= 0 ? palOf[t]! : 0); n++; };
  const walk = (x: number, z: number, L: number) => { // 整块 32·2^L 格
    const s = 32 << L; if (cull(x, z, s)) return; const h = s >> 1, rn = R0 * (1 << L) * 0.5; if (L === 0 || near(x, z, s) > rn) { for (let k = 0; k < 4; k++) emit(x + (k & 1) * h, z + (k >> 1) * h, h, L); return; }
    for (let k = 0; k < 4; k++) { const X = x + (k & 1) * h, Z = z + (k >> 1) * h; if (near(X, Z, h) <= rn && (L > 2 || tileAt[(Z >> 6) * 64 + (X >> 6)]! >= 0)) walk(X, Z, L - 1); else emit(X, Z, h, L); } };

  const setField = async (f: LandField, step?: () => Promise<void>) => {
    nArr.needsUpdate = false; hData.fill(-9000); palOf.length = 0; mm64.fill(0); tileAt.fill(-1);
    for (let k = 0; k < f.tiles.length; k++) { const t = f.tiles[k]!, o = f.own.find((e) => e.id === f.owners[k])!; palOf.push(Math.max(0, kinds.indexOf(o.def.kind))); const off = k * tn * tn; if (st === 1) hData.set(t.g, off); else for (let j = 0; j < tn; j++) for (let i = 0; i < tn; i++) hData[off + j * tn + i] = t.g[j * st * TN + i * st]!; bakeTile(t, st, nData, off * 4); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const a = (t.iz >> 6) + j, b = (t.ix >> 6) + i; if (a >= 0 && b >= 0 && a < 64 && b < 64 && tileAt[a * 64 + b]! < 0) tileAt[a * 64 + b] = k; } await step?.(); }
    gTex.image.data = f.g; gTex.needsUpdate = true;
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const k = j * GN + i, h = f.g[k]!, nx = (f.g[i ? k - 1 : k]! - f.g[i < GN - 1 ? k + 1 : k]!) / 12, nz = (f.g[j ? k - GN : k]! - f.g[j < GN - 1 ? k + GN : k]!) / 12, l = 1 / Math.sqrt(1 + nx * nx + nz * nz), p = k * 4; gnData[p] = nx * l * 127.5 + 127.5; gnData[p + 1] = nz * l * 127.5 + 127.5; gnData[p + 2] = 235; gnData[p + 3] = 0; const m = ((j >> 4) * 64 + (i >> 4)) * 2; if (!(i & 15) && !(j & 15)) { mm64[m] = 1e9; mm64[m + 1] = -1e9; } mm64[m] = Math.min(mm64[m]!, h - 2); mm64[m + 1] = Math.max(mm64[m + 1]!, h + 3); }
    f.tiles.forEach((t) => { for (let j = 0; j < TC; j += 2) for (let i = 0; i < TC; i += 2) { const k = j * TN + i, p = (((t.iz + j) >> 2) * GN + ((t.ix + i) >> 2)) * 4; if (t.m[k]! > gnData[p + 3]!) gnData[p + 3] = t.m[k]!; } });
    gnTex.needsUpdate = true; await step?.();
    const S = f.sdf; for (let j = 0; j < HN; j++) { const lz = j * hs, z = ORG + lz * CELL, a = Math.min(GN - 2, lz >> 2), v = lz / 4 - a; for (let i = 0; i < HN; i++) { const lx = i * hs, b = Math.min(GN - 2, lx >> 2), w = lx / 4 - b, c = a * GN + b, p = (j * HN + i) * 2, tk = tileAt[(lz >> 6) * 64 + (lx >> 6)]!, h = tk >= 0 ? f.tiles[tk]!.t[(lz - f.tiles[tk]!.iz) * TN + lx - f.tiles[tk]!.ix]! : (f.h[c]! * (1 - w) + f.h[c + 1]! * w) * (1 - v) + (f.h[c + GN]! * (1 - w) + f.h[c + GN + 1]! * w) * v; void z; hdata[p] = half(h); hdata[p + 1] = half((S[c]! * (1 - w) + S[c + 1]! * w) * (1 - v) + (S[c + GN]! * (1 - w) + S[c + GN + 1]! * w) * v); } }
    heightTex.needsUpdate = true; hArr.needsUpdate = true; nArr.needsUpdate = true; if (!batch) makeBatch(f); field = f; first = true; phase = -1;
    const vis = new Set(f.owners); for (const m of [...monos, ...floeM]) batch!.setVisibleAt(m.id, vis.has(m.own));
  };
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Qt = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(); let lodAt = 0;
  return {
    group, u, heightTex, bounds, setField,
    update(cam, t) {
      if (!field) return; const lv = engine.q.level; R0 = 130 * Math.max(0.77, engine.q.terrain) * (lv === 'mid' ? 1.1 : 1); const ab = region.sea.absorb; deep = region.sea.cloudSea ? 12 : Math.min(130, Math.max(40, 4.4 / Math.min(...ab)));
      cx = cam.position.x; cz = cam.position.z; cy = Math.max(0, Math.abs(cam.position.y) - 15); u.uLod.value.set(cx, cz, cy, low ? R0 / 2 : R0); cam.updateMatrixWorld(); frus.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); // 近处阴影投射者也要进来：视锥外扩
      for (const p of frus.planes) p.constant += 55; n = 0; walk(0, 0, 7); geo.instanceCount = n; for (const a of [iA, iB]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
      if (batch && (++lodAt & 7) === 1) { const k = engine.q.terrain / 0.75; for (const m of monos) { const d = Math.max(0, Math.hypot(m.x - cx, m.y - cam.position.y, m.z - cz) - m.r * 0.5) / k, l = Math.min(m.lod.length - 1, d < 190 ? 0 : d < 620 ? 1 : 2); if (l !== m.cur) { m.cur = l; batch.setGeometryIdAt(m.id, m.lod[l]!); } } }
      if (batch && floeM.length) { let c = 0; for (const w of floeM) { if (Math.abs(w.x - cx) + Math.abs(w.z - cz) > 420 || c > 60) continue; c++; const a = w.x * 0.31 + w.z * 0.17; batch.getMatrixAt(w.id, M); M.decompose(P, Qt, S); E.setFromQuaternion(Qt, 'YXZ'); E.x = Math.sin(t * 0.6 + a) * 0.02; E.z = Math.sin(t * 0.47 + a * 1.7) * 0.02; P.y = Math.sin(t * 0.72 + a) * 0.14; batch.setMatrixAt(w.id, M.compose(P, Qt.setFromEuler(E), S)); } }
    },
    dispose() { offPre(); geo.dispose(); gm.mat.dispose(); gm.depth.dispose(); mm.dispose(); batch?.dispose(); for (const t of [hArr, nArr, gTex, gnTex, heightTex, u.uStr.value, ...RT]) t.dispose(); (sq.material as THREE.Material).dispose(); sq.dispose(); releaseMats(); },
  };
}
