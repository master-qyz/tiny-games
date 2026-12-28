/**
 * 浮岛的身子：沿岸线放样出草皮唇口、断面岩层与倒锥岛底（按段合批，近中远三级索引），垂藤冰棱、悬浮碎岩与它同一批画；
 * 水与熔岩从岸边坠成的瀑布合一张网格，岛沿下飘的云絮与瀑布脚的水雾合一次实例绘制。岛底、瀑布脚都化进 sea.ts 的云海，没有交界线。
 */
import * as THREE from 'three';
import { Rng, clamp, lerp } from '../../../shared/math';
import type { Shore } from '../../../shared/terrain';
import type { Art } from './art';
import { BI, type Field } from './field';
import { Geo, type P3 } from './geo';
import type { GroundColor } from './ground';
import { groundTexture } from './paint';
import { SEA_GLSL } from './sea';
import { AIR_GLSL } from './shading';
import { NOISE_GLSL, type Uni, col, enc, hook, retire, sampleNoise } from './shared';

type Q = 'low' | 'mid' | 'high';
/** 岛身断面，自上而下：[向内收多少米, 比岸边低多少米, 平滑几遍(越往下越不跟岬湾走), 起伏幅度, 遮蔽]。头一圈藏在地面底下，补住远片与断口之间的缝 */
const BIG: [number, number, number, number, number][] = [[3.4, 0.5, 0, 0, 1], [-0.1, 0.03, 0, 0, 1], [-0.42, 0.3, 0, 0.1, 1], [-0.3, 0.85, 0, 0.25, 0.9], [0.75, 1.5, 0, 0.3, 0.62], [0.35, 3.4, 1, 1.4, 0.9], [1.5, 6.2, 1, 1.6, 0.86], [1.1, 9.6, 2, 2.6, 0.92], [3.6, 14.5, 3, 3, 0.8], [6.4, 21, 5, 4, 0.8], [12, 29, 8, 5, 0.72], [20, 38, 14, 6, 0.66], [31, 48, 24, 7, 0.6], [44, 59, 40, 8, 0.55], [58, 70, 60, 8, 0.5]];
/** 小岛收成倒锥：[向岛心收几成, 占全深几成, 起伏幅度, 遮蔽]，接在前五圈唇口之后 */
const CONE: [number, number, number, number][] = [[0.03, 0.09, 0.7, 0.9], [0.09, 0.16, 0.9, 0.86], [0.12, 0.23, 1.3, 0.92], [0.24, 0.33, 1.5, 0.82], [0.34, 0.42, 2, 0.8], [0.47, 0.54, 2, 0.74], [0.6, 0.66, 2.2, 0.68], [0.73, 0.78, 2, 0.62], [0.86, 0.9, 1.4, 0.56], [0.97, 1, 0.5, 0.5]];
const R = BIG.length, RUN = 120, NEAR = { low: [26, 90], mid: [60, 170], high: [90, 240] };
/** 岸边一圈采样点 */
interface Loop { n: number; big: boolean; r: number; cx: number; cz: number; x: Float32Array; z: Float32Array; y: Float32Array; nx: Float32Array; nz: Float32Array; arc: Float32Array; /** 0 旱 1 水 2 熔岩 */ wet: Uint8Array }
interface Part { m: THREE.Mesh; idx: THREE.BufferAttribute[]; lod: number; c: THREE.Vector3; r: number; /** 若干岸点与朝外的法线，用来判断整段是否背对镜头 */ see: number[] }

/** 砌好还没上场的一段：顶点与三级索引 */
interface Piece { p: Float32Array; nn: Int8Array; cc: Uint8Array; ax: Float32Array; ar: Float32Array; idx: number[][]; see: number[] }
const join = <T extends Float32Array | Int8Array | Uint8Array>(l: T[]): T => { if (l.length === 1) return l[0]; const o = new (l[0].constructor as new (n: number) => T)(l.reduce((a, b) => a + b.length, 0)); let k = 0; for (const x of l) { o.set(x as never, k); k += x.length; } return o; };

const PARS = `varying vec3 vW, vWN; varying vec4 vAux; varying float vArc;
uniform sampler2D uPaint; uniform vec3 uCliffA, uCliffB, uSoil, uVein, uFogC, uLit, uAmb, uSunCol, uSunDir, uSkyTop; uniform vec3 uHull; uniform float uNight, uSnow, uWet; vec3 srEmit; float srMist;
${NOISE_GLSL}${AIR_GLSL}${SEA_GLSL}`;
const COLOR = `
  float drop = vAux.x, dist = length( vViewPosition ), md = smoothstep( 190., 40., dist ); vec2 q = vAux.z > .5 ? vec2( vW.x + vW.z * .6, vW.y + vW.z * .35 ) : vec2( vArc, vW.y ); vec4 k1 = nz( q * vec2( .0105, .021 ) ), k2 = nz( q * vec2( .047, .06 ) + k1.rg * .06 ), pt = mix( vec4( .47, .5, .5, .5 ), texture2D( uPaint, q * vec2( .085, .12 ) ), .25 + .75 * md );
  vec3 own = vColor.rgb * vColor.rgb; srEmit = vec3( 0. ); srMist = smoothstep( uSea.x + 40., uSea.x + 9., vW.y + ( k1.r - .5 ) * 26. );
  // 岩层：错落的横纹 + 竖向裂隙与水痕；越往下越冷越暗，再被云海从底下映亮
  float ly = vW.y * mix( .13, .3, uHull.x ) + k1.r * 2.2 + ( k2.g - .5 ) * .7, fl = fract( ly ), tone = hash1( floor( ly ) * 7.3 + 1.7 ), sk = mix( .35, 1., uHull.x );
  vec3 c = mix( uCliffA, uCliffB, clamp( .1 + tone * .5 * sk + k1.g * .4 + ( pt.g - .5 ) * .75 + ( k2.r - .5 ) * .34, 0., 1. ) );
  c *= 1. - .38 * sk * smoothstep( .2, .0, fl ) + .14 * sk * smoothstep( .74, .96, fl ); c *= 1. - .36 * smoothstep( .1, .0, k2.a ) * smoothstep( .3, .6, k1.b ); c *= .84 + .32 * nz( vec2( vArc * .06, vW.y * .006 ) ).g;
  c = mix( c, c * mix( vec3( .62, .72, .9 ), uSkyTop, .12 ), smoothstep( 8., 46., drop ) * .8 );
  // 泥土夹层与草皮：断口往下一两米是带根须的土，草皮从唇口参差垂下
  float rag = pt.r * .9 + k2.g * .8; c = mix( c, uSoil * ( .55 + .8 * pt.g ) * ( 1. - .3 * smoothstep( .1, .0, k2.a ) ), smoothstep( 2.6, 1.3, drop - rag * 1.1 ) * uHull.y );
  float tf = smoothstep( .12, -.1, drop - .18 - rag * .75 ) * vColor.a; c = mix( c, own * ( .74 + .5 * pt.r ) * ( 1. - .3 * smoothstep( .3, 1.2, drop ) ), tf ); c = mix( c, own * ( .5 + .6 * pt.r ), smoothstep( .52, .74, k2.r * .6 + k1.b * .5 ) * smoothstep( 17., 3., drop ) * vColor.a * .8 * uHull.z );
  float ve = smoothstep( .075, .0, k2.a ) * smoothstep( 3., 16., drop ) * smoothstep( .35, .6, k1.r ); srEmit += uVein * ve * ( .55 + .45 * sin( uTime * .9 + k1.g * 20. ) ) * ( .5 + .7 * uNight );
  if( vAux.z > .5 ){ c = own * ( .62 + .5 * pt.g + .3 * k2.r ) * ( 1. - .35 * smoothstep( .1, .0, k2.a ) ); c *= .8 + .28 * smoothstep( -.7, .6, vWN.y ); } srEmit += own * vAux.w * ( .35 + .9 * uNight ); c = mix( c, vec3( .84, .9, .97 ), smoothstep( .35, .6, uSnow ) * smoothstep( .3, .75, vWN.y + ( k2.r - .5 ) * .5 ) ); c *= 1. - uWet * .18;
  diffuseColor = vec4( c * vAux.y, 1. );`;
export class Isle {
  group = new THREE.Group(); private parts: Part[] = []; private mat: THREE.MeshLambertMaterial; private mats: THREE.Material[] = []; private loops: Loop[] = []; /** 小岛按两百来米一格凑成一张网格，群岛世界才不会一岛一次绘制 */ private pool = new Map<string, Piece[]>(); tris = 0;
  constructor(private f: Field, private world: string, private art: Art, private uni: Uni, private color: GroundColor, private q: Q, /** 水色 */ private water: { shallow: string; deep: string; glow?: number } | null) {
    const v = (value: unknown) => ({ value }), sp = art.sp; this.group.matrixAutoUpdate = false;
    const vein = world === 'ember' ? '#ff5a1e' : world === 'shade' ? '#38f0c0' : world === 'primal' ? '#ffb0f0' : world === 'gear' ? '#ff9a3a' : '#000';
    this.mat = hook(new THREE.MeshLambertMaterial({ vertexColors: true }), 'hull', { ...uni, uPaint: v(groundTexture()), uCliffA: v(col(art.cliff[0])), uCliffB: v(col(art.cliff[1])), uSoil: v(col(art.path[1]).lerp(col(art.cliff[0]), 0.45).multiplyScalar(0.62)), uVein: v(col(vein)), uHull: v(new THREE.Vector3(Math.max(0.55, art.strata), sp === 1 || sp === 2 ? 0.25 : 1, sp === 1 || sp === 2 ? 0 : 1)) }, {
      vPars: 'attribute vec4 aux; attribute vec2 arc; varying vec3 vW, vWN; varying vec4 vAux; varying float vArc; uniform float uTime;', vBegin: 'transformed.y += sin( uTime * .5 + arc.x ) * arc.y; vW = transformed; vWN = normal; vAux = aux; vArc = arc.x;', fPars: PARS, fColor: COLOR,
      fNormal: 'normal = normalize( normal + ( viewMatrix * vec4( k2.r - .5, ( k2.g - .5 ) * .8, k2.b - .5, 0. ) ).xyz * .85 * ( 1. - tf ) * ( 1. - vAux.z ) );', fEmit: 'totalEmissiveRadiance += srEmit + diffuseColor.rgb * ( uAmb * .34 + uSeaL * uLit * ( .1 + .3 * clamp( .25 - vWN.y, 0., 1. ) ) * smoothstep( 2., 30., drop ) );',
      fEnd: 'if( srMist > .003 && uSea.x > -900. ){ vec3 sv = normalize( vW - cameraPosition ); sv.y = min( sv.y, -.02 ); gl_FragColor.rgb = mix( gl_FragColor.rgb, srSea( cameraPosition, normalize( sv ), uFogC ), srMist ); }',
    }); this.mats.push(this.mat);
  }
  /** 分步砌好：每个 yield 之间几毫秒 */
  *build(): Generator<void, void> {
    const t = this.f.t; if (t.void === null || !t.shores) return; const r = new Rng(97); for (const s of t.shores) { const l = this.loop(s); this.loops.push(l); yield; yield* this.hull(l, r); }
    for (const l of this.pool.values()) { this.seal(l); yield; } this.pool.clear(); this.falls(); yield; this.wisps(r);
  }
  /** 岸线重采样：两米多一点，贴到画出来的断口上 */
  private loop(s: Shore): Loop {
    const f = this.f, E = f.edge!, p = s.pts, m = p.length / 3, big = s.r >= 80 || !!s.hole, W = f.t.water, L = new Float32Array(m + 1); for (let i = 0; i < m; i++) { const j = (i + 1) % m; L[i + 1] = L[i] + Math.hypot(p[j * 3] - p[i * 3], p[j * 3 + 1] - p[i * 3 + 1]); }
    const n = Math.max(12, Math.round(L[m] / 1.5 / 6) * 6), F = () => new Float32Array(n), o: Loop = { n, big, r: s.r, cx: s.x, cz: s.z, x: F(), z: F(), y: F(), nx: F(), nz: F(), arc: new Float32Array(n + 1), wet: new Uint8Array(n) };
    for (let i = 0, k = 0; i < n; i++) { const d = i / n * L[m]; while (k < m - 1 && L[k + 1] < d) k++; const j = (k + 1) % m, u = (d - L[k]) / Math.max(1e-4, L[k + 1] - L[k]); let x = lerp(p[k * 3], p[j * 3], u), z = lerp(p[k * 3 + 1], p[j * 3 + 1], u); for (let e = 0; e < 3; e++) { const a = f.at(E, x + 0.8, z) - f.at(E, x - 0.8, z), b = f.at(E, x, z + 0.8) - f.at(E, x, z - 0.8), l = Math.hypot(a, b); if (l < 0.2) break; const q = clamp(f.at(E, x, z), -1.2, 1.2); x -= a / l * q; z -= b / l * q; } o.x[i] = x; o.z[i] = z; }
    for (let i = 0; i < n; i++) { const a = (i + 2) % n, b = (i + n - 2) % n, dx = o.x[a] - o.x[b], dz = o.z[a] - o.z[b], l = Math.hypot(dx, dz) || 1; o.nx[i] = dz / l; o.nz[i] = -dx / l; const j = (i + 1) % n; o.arc[i + 1] = o.arc[i] + Math.hypot(o.x[j] - o.x[i], o.z[j] - o.z[i]); }
    for (let i = 0; i < n; i++) { const x = o.x[i], z = o.z[i]; o.y[i] = f.at(f.H, x - o.nx[i] * 0.15, z - o.nz[i] * 0.15); const u = x - o.nx[i] * 1.6, v = z - o.nz[i] * 1.6; o.wet[i] = W !== null && f.at(f.H, u, v) < W - 0.22 ? 1 : f.t.lavaY !== undefined && f.biome(x - o.nx[i] * 2.4, z - o.nz[i] * 2.4) === BI.lava ? 2 : 0; }
    // 一两点宽的缝不成瀑布
    for (let i = 0; i < n; i++) if (o.wet[i] && !o.wet[(i + 1) % n] && !o.wet[(i + n - 1) % n]) o.wet[i] = 0; return o;
  }
  private *hull(o: Loop, r: Rng): Generator<void, void> {
    const { n, big } = o, f = this.f, rows = big ? R : 5 + CONE.length, deep = Math.min(78, o.r * 1.15 + 7), P = new Float32Array(rows * n * 3), dn = new Float32Array(rows * n), ao = new Float32Array(rows); let sx = Float32Array.from(o.x), sz = Float32Array.from(o.z), passes = 0;
    const relax = (k: number) => { for (; passes < k; passes++) { const a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (i + n - 1) % n, q = (i + 1) % n; a[i] = sx[i] * 0.5 + (sx[p] + sx[q]) * 0.25; b[i] = sz[i] * 0.5 + (sz[p] + sz[q]) * 0.25; } sx = a; sz = b; } };
    for (let k = 0; k < rows; k++) {
      const cone = !big && k >= 5 ? CONE[k - 5] : null, B = BIG[Math.min(k, R - 1)]; relax(cone ? 1 + (k - 5) * 2 : B[2]); ao[k] = cone ? cone[3] : B[4];
      for (let i = 0; i < n; i++) {
        const a = (i + 2) % n, b = (i + n - 2) % n, dx = sx[a] - sx[b], dz = sz[a] - sz[b], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, x0 = o.x[i], z0 = o.z[i], w0 = sampleNoise(x0 / 170, z0 / 170, 0) - 0.5, w1 = sampleNoise(x0 / 96 + k * 0.071, z0 / 96 + k * 0.113, 1) - 0.5, w2 = sampleNoise(x0 / 60, z0 / 60, 2) - 0.4; let x: number, z: number, d: number;
        if (cone) { const c = clamp(cone[0] + w0 * 0.1, 0, 1), am = Math.min(cone[2], o.r * 0.05); d = 1.5 + deep * cone[1] * (1 + w0 * 0.5 * (1 - cone[0])); x = lerp(sx[i], o.cx, c) + nx * (w1 * 2 * am + w2 * am); z = lerp(sz[i], o.cz, c) + nz * (w1 * 2 * am + w2 * am); }
        else { const am = B[3], off = B[0] + (k > 4 ? w0 * Math.min(12, B[0] * 0.7) : 0) + w1 * am * 1.6 + w2 * am * 0.7; d = B[1] * (k > 5 ? 1 + w0 * 0.5 : 1); let lap = 0; if (k > 0 && k < 4) { const lob = sampleNoise(x0 / 34, z0 / 34, 1) - 0.42; lap = -lob * (k === 1 ? 0.8 : 1.5); if (k > 1) d += lob * 0.9; } const wide = k < 5 ? [x0, z0] : [sx[i], sz[i]]; x = wide[0] - nx * (off + lap); z = wide[1] - nz * (off + lap); }
        if (!k) for (const u of [0.35, 0.7, 1, 1.25]) d = Math.max(d, o.y[i] - f.at(f.H, lerp(x0, x, u), lerp(z0, z, u)) + 0.4); const q = (k * n + i) * 3; P[q] = x; P[q + 1] = o.y[i] - d; P[q + 2] = z; dn[k * n + i] = d;
      }
    }
    // 法线：相邻点叉乘；唇口朝上朝外，与地面接得上
    const N = new Int8Array(rows * n * 4), C = new Uint8Array(n * 4); for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) { const g = (a: number, b: number) => (a * n + b) * 3, i0 = (i + n - 1) % n, i1 = (i + 1) % n, k0 = Math.max(0, k - 1), k1 = Math.min(rows - 1, k + 1), a = g(k, i0), b = g(k, i1), c = g(k0, i), d = g(k1, i), tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2], ux = P[d] - P[c], uy = P[d + 1] - P[c + 1], uz = P[d + 2] - P[c + 2]; let x = ty * uz - tz * uy, y = tz * ux - tx * uz, z = tx * uy - ty * ux; if (k < 2) { x = o.nx[i] * 0.35; y = 1; z = o.nz[i] * 0.35; } const l = 126 / (Math.hypot(x, y, z) || 1), q = (k * n + i) * 4; N[q] = x * l; N[q + 1] = y * l; N[q + 2] = z * l; }
    const gc = this.color; for (let i = 0; i < n; i++) { const x = o.x[i] - o.nx[i] * 0.8, z = o.z[i] - o.nz[i] * 0.8; gc.sample(x, z, o.y[i], 0); for (let e = 0; e < 3; e++) C[i * 4 + e] = enc(gc.out[e]); C[i * 4 + 3] = o.wet[i] ? 0 : 255 * clamp(gc.turf + gc.sand * 0.9 + (this.art.sp === 2 ? 0 : 0.35), 0, 1); }
    // 分段：每段共用两端的列，三级索引
    for (let c0 = 0; c0 < n; c0 += RUN) {
      const K = Math.min(RUN, n - c0), g = new Geo(); this.trims(g, o, P, c0, K, rows, r); const hv = (K + 1) * rows, tot = hv + g.n, p = new Float32Array(tot * 3), nn = new Int8Array(tot * 4), cc = new Uint8Array(tot * 4), ax = new Float32Array(tot * 4), ar = new Float32Array(tot * 2);
      for (let i = 0; i <= K; i++) for (let k = 0; k < rows; k++) { const c = (c0 + i) % n, s = k * n + c, d = i * rows + k; p.set(P.subarray(s * 3, s * 3 + 3), d * 3); nn.set(N.subarray(s * 4, s * 4 + 3), d * 4); cc.set(C.subarray(c * 4, c * 4 + 4), d * 4); ax[d * 4] = k < 2 ? 0 : dn[s]; ax[d * 4 + 1] = ao[k]; ar[d * 2] = o.arc[c0 + i]; }
      p.set(g.p.subarray(0, g.n * 3), hv * 3); nn.set(g.nr.subarray(0, g.n * 4), hv * 4); cc.set(g.c.subarray(0, g.n * 4), hv * 4); for (let i = 0; i < g.n; i++) { const d = hv + i; ax[d * 4 + 1] = g.a[i * 4 + 1] / 255; ax[d * 4 + 2] = 1; ax[d * 4 + 3] = g.c[i * 4 + 3] / 255; ar[d * 2] = g.a[i * 4 + 2] / 255 * 6.28; ar[d * 2 + 1] = g.a[i * 4 + 3] / 255; cc[d * 4 + 3] = 0; }
      const rk = Array.from({ length: rows }, (_, k) => k), idx = [1, 2, 6].map((s, lv) => { const a: number[] = [], ks = lv < 2 ? rk : rk.filter(k => k === 0 || k === 2 || k === rows - 1 || (k > 3 && k % 2 === 1)); for (let i = 0; i < K; i += s) { const j = Math.min(K, i + s); for (let e = 0; e < ks.length - 1; e++) { const u = i * rows + ks[e], v = i * rows + ks[e + 1], w = j * rows + ks[e], x = j * rows + ks[e + 1]; a.push(u, w, v, w, x, v); } } if (lv < 2) for (let i = 0; i < g.n; i++) a.push(hv + i); return a; }), see: number[] = []; for (let i = 0; i <= K; i += 7) { const c = (c0 + i) % n; see.push(o.x[c], o.z[c], o.nx[c], o.nz[c]); }
      const e: Piece = { p, nn, cc, ax, ar, idx, see }; if (big) this.seal([e]); else { const k = Math.floor(o.cx / 210 + 0.5) + ',' + Math.floor(o.cz / 210 + 0.5), l = this.pool.get(k); if (l) l.push(e); else this.pool.set(k, [e]); } yield;
    }
  }
  private seal(l: Piece[]) {
    const G = new THREE.BufferGeometry(), tot = l.reduce((a, e) => a + e.p.length / 3, 0), idx = [0, 1, 2].map(k => { const a: number[] = []; let b = 0; for (const e of l) { for (const i of e.idx[k]) a.push(b + i); b += e.p.length / 3; } return new THREE.BufferAttribute(tot > 65535 ? new Uint32Array(a) : new Uint16Array(a), 1); });
    G.setAttribute('position', new THREE.BufferAttribute(join(l.map(e => e.p)), 3)); G.setAttribute('normal', new THREE.BufferAttribute(join(l.map(e => e.nn)), 4, true)); G.setAttribute('color', new THREE.BufferAttribute(join(l.map(e => e.cc)), 4, true)); G.setAttribute('aux', new THREE.BufferAttribute(join(l.map(e => e.ax)), 4)); G.setAttribute('arc', new THREE.BufferAttribute(join(l.map(e => e.ar)), 2)); G.setIndex(idx[2]); G.computeBoundingSphere(); this.tris += idx[0].count / 3;
    const m = new THREE.Mesh(G, this.mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = 0.6; this.group.add(m); const b = G.boundingSphere!; this.parts.push({ m, idx, lod: 2, c: b.center, r: b.radius, see: l.flatMap(e => e.see) });
  }
  /** 岛缘上的零碎：垂藤、冰棱、根须、管道、晶簇，以及岸外的悬浮碎岩 */
  private trims(g: Geo, o: Loop, P: Float32Array, c0: number, K: number, rows: number, r: Rng) {
    const { n } = o, w = this.world, art = this.art, E = this.f.edge!, at = (k: number, i: number, out = 0): P3 => { const c = i % n, q = (Math.min(k, rows - 1) * n + c) * 3; return [P[q] + o.nx[c] * out, P[q + 1], P[q + 2] + o.nz[c] * out]; }, turf = art.ground.grass, full = this.q !== 'low'; g.ao = 1;
    const leaf: Record<string, [string, string]> = { verdant: ['#3f8a45', '#9ccc58'], sky: ['#4fae86', '#c4e88a'], tide: ['#3f9a50', '#b4dc68'], primal: ['#8a5aa0', '#ffb088'], shade: ['#2c5a62', '#58b8a0'] };
    for (let i = c0; i < c0 + K; i++) {
      const c = i % n, wet = o.wet[c], ry = Math.atan2(o.nx[c], o.nz[c]); if (wet) continue;
      if (leaf[w] && r.chance(full ? 0.26 : 0.12)) { // 一根藤是一串左右错开的叶片
        const [a, b] = leaf[w], L = r.range(1.2, w === 'sky' || w === 'verdant' ? 8 : 5.5) * r.range(0.5, 1), m = Math.ceil(L / 0.62), s = at(2, i, 0.12), low = at(6, i, 0.35), tx = o.nz[c], tz = -o.nx[c]; let ph = r.next() * 6; for (let k = 0; k < m; k++) { const u = k / m, y = s[1] - u * L, e = clamp((s[1] - y) / Math.max(1, s[1] - low[1]), 0, 1), px = lerp(s[0], low[0], e) + tx * Math.sin(ph + k * 0.6) * 0.14, pz = lerp(s[2], low[2], e) + tz * Math.sin(ph + k * 0.6) * 0.14, h = 0.5 * (1 - u * 0.45), q = (k & 1 ? 1 : -1) * 0.2; g.mix(a, b, r.next() * 0.7 + 0.3 * (1 - u)); g.glow = w === 'shade' && k === m - 1 ? 0.8 : 0; g.tri([px + tx * (q - h * 0.55), y + 0.12, pz + tz * (q - h * 0.55)], [px + tx * q + o.nx[c] * 0.1, y - h * 1.25, pz + tz * q + o.nz[c] * 0.1], [px + tx * (q + h * 0.55), y + 0.12, pz + tz * (q + h * 0.55)]); } g.glow = 0;
      }
      if (w === 'frost' && r.chance(full ? 0.6 : 0.3)) { const s = at(3, i, 0.02), L = r.range(0.5, 1.5) * (r.chance(0.18) ? 2.6 : 1), q = L * 0.13 + 0.05; g.mix('#a8dcf4', '#f4fcff', r.next()); g.push(s[0] + r.range(-0.9, 0.9) * o.nz[c], s[1] + 0.25, s[2] - r.range(-0.9, 0.9) * o.nx[c]); g.lathe([[0, -L], [q, 0]], 4, true); g.pop(); }
      if (w === 'ember' && r.chance(0.07)) { const s = at(4, i, 0.4), L = r.range(1.5, 5); g.mix(art.cliff[0], art.cliff[1], r.next() * 0.6); g.push(s[0], s[1], s[2]); g.lathe([[0, -L], [L * 0.16, -L * 0.4], [L * 0.24, 0.6]], 6, true); g.pop(); }
      if (w === 'shade' && r.chance(0.055)) { const s = at(4, i, 0.1), L = r.range(2.5, 7); g.mix('#3a3056', '#6a5a8c', r.next()); g.tube([[s[0], s[1] + 1, s[2]], [s[0] + o.nx[c] * L * 0.3, s[1] - L * 0.35, s[2] + o.nz[c] * L * 0.3], [s[0] + o.nx[c] * L * 0.16, s[1] - L, s[2] + o.nz[c] * L * 0.16]], [0.34, 0.2, 0.03], 5); }
      if (w === 'primal' && r.chance(0.065)) { const s = at(r.int(5, 9), i, -0.3), L = r.range(1.6, 5.5); for (let k = 0; k < 3; k++) { g.mix('#a060f0', '#ffd0b0', r.next()); g.glow = 0.35; g.push(s[0], s[1], s[2], ry + r.range(-0.7, 0.7), 1, Math.PI * r.range(0.55, 0.8)); g.lathe([[L * 0.13, 0], [L * 0.1, L * 0.6], [0, L * r.range(0.7, 1)]], 5, true); g.pop(); } g.glow = 0; }
      if (w === 'gear') { if (i % 12 === 0) { const s = at(3, i), L = r.range(3, 9); g.push(s[0], s[1] - 0.6, s[2], ry); g.mix(art.stone[0], art.trim, r.next() * 0.4); g.box(0, -L, 0.1, 0.8, L, 0.6, 0, true); g.col(art.trim); g.box(0, -0.5, 0.2, 1.3, 0.5, 0.9, 0, true).box(0, -L - 0.3, 0.15, 1.1, 0.4, 0.8, 0, true); g.pop(); } if (i % 21 === 5) { const s = at(5, i, 0.35), e = at(5, i + 9, 0.35); g.col(art.roof[0], 0.9); g.tube([[s[0], s[1] + 1.6, s[2]], [s[0] + o.nx[c], s[1], s[2] + o.nz[c]], [e[0] + o.nx[c], e[1] - 0.4, e[2] + o.nz[c]], [e[0], e[1] - 4, e[2]]], 0.42, 6); g.col(art.lamp, 1, 0.9); g.blob(s[0] + o.nx[c] * 1.2, s[1] + 0.2, s[2] + o.nz[c] * 1.2, 0.3, 0.3, 0.3, 0, 0); g.glow = 0; } }
    }
    // 悬浮碎岩：岸外几米到三十米，越远越大。离哪一段岸都算上，十六米内（跳得到）只有压得很低的小石块，顶上不铺草皮：没有碰撞的东西不能长得像落脚的台子；再远的才带一层草皮(雪、沙)
    for (let k = 0, m = Math.round(K / (full ? 9 : 16)); k < m; k++) {
      const i = c0 + r.int(0, K - 1), c = i % n, d = 5 + r.next() ** 1.6 * 26, x = o.x[c] + o.nx[c] * d + r.range(-3, 3), z = o.z[c] + o.nz[c] * d + r.range(-3, 3), gap = -this.f.at(E, x, z), near = gap < 16, s = near ? r.range(0.35, 0.8) : r.range(0.45, 1.1) + d * 0.075 * r.next(), y = o.y[c] - (near ? 3.5 : 1.5) - r.range(0, 4.5) - d * r.range(0.1, 0.55); if (gap < s + 2.5 || o.wet[c]) continue;
      g.sway = r.range(0.25, 0.7); g.phase = r.next(); g.push(x, y, z, r.next() * 6.28, 1, r.range(-0.2, 0.2), r.range(-0.2, 0.2)); g.mix(art.cliff[0], art.cliff[1], r.range(0.15, 0.75)); g.rock(0, 0, 0, s, s * r.range(0.9, 1.5), s * r.range(0.75, 1.05), r.int(0, 28), 13); if (!near && s > 0.95) { g.mix(turf[0], turf[1], r.next()); g.blob(0, s * 0.72, 0, s * 0.82, s * 0.3, s * 0.72, 1, 0.12, k); } g.pop(); g.sway = 0;
    }
  }
  /** 瀑布：水从岸边漫过唇口，抛一道弧，落进云里散成雾 */
  private falls() {
    const t = this.f.t, W = t.water ?? 0, Y = [0, 0, 0.3, 1.5, 4.5, 10, 19, 31, 45, 62], P: number[] = [], U: number[] = [], I: number[] = [];
    for (const o of this.loops) for (let i = 0; i < o.n; i++) {
      const w = o.wet[i]; if (!w || (o.wet[(i + o.n - 1) % o.n] === w && i)) continue; let m = 1; while (m < o.n && o.wet[(i + m) % o.n] === w) m++; const y0 = w === 1 ? W : (t.lavaY ?? 0) + 0.24, base = P.length / 3, top = m === o.n ? m : m - 1;
      for (let a = -1; a <= m; a++) { const c = (i + a + o.n) % o.n, s = Math.min(1, (Math.min(a, top - a) + 1) / 2), ed = m === o.n ? 1 : clamp(s, 0, 1), am = 1 + (sampleNoise(o.x[c] / 60, o.z[c] / 60, 1) - 0.5) * 0.7; Y.forEach((d, k) => { const q = k ? 0.12 + 1.12 * Math.sqrt(d) * am : -1.3; P.push(o.x[c] + o.nx[c] * q, y0 + 0.01 - d, o.z[c] + o.nz[c] * q); U.push(o.arc[(i + a + o.n) % o.n] + (i + a >= o.n ? o.arc[o.n] : 0), k ? Math.sqrt(d / 4.9) : -0.45, ed, w); }); }
      for (let a = 0; a <= m; a++) for (let k = 0; k < Y.length - 1; k++) { const p = base + a * Y.length + k, q = p + Y.length; I.push(p, q, p + 1, q, q + 1, p + 1); }
      if (m === o.n) break;
    }
    if (!I.length) return; const g = new THREE.BufferGeometry(), v = (value: unknown) => ({ value }), th = this.uni; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('fl', new THREE.Float32BufferAttribute(U, 4)); g.setIndex(I); g.computeBoundingSphere(); this.tris += I.length / 3;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...th, uTint: v(col(this.water?.shallow ?? '#8fd4e4').lerp(col(this.water?.deep ?? '#3f8fb0'), 0.25)), uFoam: v(col('#eefaff').lerp(col(this.water?.shallow ?? '#fff'), Math.min(0.85, this.water?.glow ?? 0))), uGl: v(this.water?.glow ?? 0) }, vertexShader: 'attribute vec4 fl; varying vec4 vF; varying vec3 vW; uniform float uTime; void main(){ vF = fl; vec3 p = position; p.xz += sin( p.xz * .31 + uTime * 1.7 - fl.y * 4. ) * fl.y * .16; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }',
      fragmentShader: `varying vec4 vF; varying vec3 vW; uniform vec3 uFogC, uLit, uTint, uFoam, uSunCol, uSunDir; uniform vec2 uFogR; uniform float uNight, uGl; ${NOISE_GLSL}${AIR_GLSL}${SEA_GLSL}
      void main(){ float t = vF.y, a = nz( vec2( vF.x * .043, t * .13 - uTime * .17 ) ).g, b = nz( vec2( vF.x * .121 + .37, t * .31 - uTime * .37 ) ).r, h = smoothstep( .28, .72, a * .55 + b * .5 + .2 * smoothstep( 0., .5, t ) ), low = smoothstep( uSea.x + 46., uSea.x + 6., vW.y ); vec3 c; float al;
        if( vF.w > 1.5 ){ c = mix( vec3( .32, .03, .01 ), vec3( 2., .62, .07 ), h * h ); c = mix( c, vec3( .5, .06, .02 ), smoothstep( .3, 2.6, t ) * .7 ); al = .98; }
        else { c = mix( uTint, uFoam, smoothstep( .1, .95, h ) * smoothstep( -.4, 1.2, t ) + low * .2 ) * ( uLit + uGl * .55 ); al = mix( .82, .28 + .7 * h, smoothstep( .15, 1.5, t ) ); }
        float den = vF.w > 1.5 ? 1. : smoothstep( .42, .72, nz( vec2( vF.x * .0062, .37 ) ).r + h * .26 ); al *= mix( .34 + .7 * step( t, .2 ), 1., den ) * smoothstep( 0., .8, vF.z + ( a - .5 ) * .8 * step( vF.z, .99 ) ) * ( 1. - low ) * ( vF.w > 1.5 ? smoothstep( -.4, -.1, t ) : smoothstep( -.4, .1, t ) * mix( smoothstep( .35, .85, h ) * .8, 1., smoothstep( .05, .7, t ) ) ); if( al < .01 ) discard;
        vec4 fg = srAir( vW - cameraPosition, vW.y, uFogC, uFogR ); gl_FragColor = vec4( mix( c, fg.rgb, fg.a ), al );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.mats.push(mat); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.renderOrder = -0.6; this.group.add(m);
  }
  /** 云絮与水雾：竖着朝镜头的软片，一次实例画完 */
  private wisps(r: Rng) {
    const S: number[] = [], A: number[] = [], sea = this.uni.uSea.value.x, low = this.q === 'low', put = (x: number, y: number, z: number, w: number, h: number, mist: number, a: number) => { S.push(x, y, z, w); A.push(h, r.next(), mist, a); };
    for (const o of this.loops) {
      const st = Math.round((low ? 62 : 38) / (o.arc[o.n] / o.n)); if (o.r > 24) for (let i = r.int(0, 6); i < o.n; i += st) { const d = 20 + r.next() * 58, x = o.x[i] + o.nx[i] * d, z = o.z[i] + o.nz[i] * d; if (this.f.at(this.f.edge!, x, z) > -16) continue; const w = r.range(15, 34); put(x, sea + r.range(4, 24), z, w, w * r.range(0.3, 0.46), 0, r.range(0.55, 0.9)); }
      const q = Math.max(2, Math.round((low ? 24 : 13) / (o.arc[o.n] / o.n))); for (let i = 0; i < o.n; i += q) if (o.wet[i] === 1) for (let k = 0; k < (low ? 1 : 2); k++) { const d = r.range(8, 14); put(o.x[i] + o.nx[i] * d, sea + r.range(10, 26), o.z[i] + o.nz[i] * d, r.range(8, 13), r.range(8, 13), 1, r.range(0.4, 0.7)); }
    }
    if (!S.length) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iS', new THREE.InstancedBufferAttribute(Float32Array.from(S), 4)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from(A), 4)); g.instanceCount = S.length / 4;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.uni }, vertexShader: `attribute vec4 iS, iA; varying vec2 vU; varying vec4 vA; varying vec3 vW; uniform float uTime; void main(){ vU = position.xy; vA = iA; vec3 p = iS.xyz; float t = uTime * .05 + iA.y * 40.; p += vec3( sin( t ) * 7., sin( t * 1.7 ) * 1.5, cos( t * .8 ) * 7. ) * ( 1. - iA.z ); if( iA.z > .5 ){ float q = fract( uTime * .07 + iA.y ); p.y += q * 9. - 3.; vA.w *= smoothstep( 0., .25, q ) * smoothstep( 1., .6, q ); }
      vec3 rt = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = mix( vec3( 0., 1., 0. ), vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ), .7 ); vW = p + rt * position.x * iS.w + up * position.y * iA.x; vA.w *= smoothstep( iS.w * .5, iS.w * 1.5, distance( p, cameraPosition ) ); gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1. ); }`,
      fragmentShader: `varying vec2 vU; varying vec4 vA; varying vec3 vW; uniform vec3 uFogC, uLit, uSunCol, uSunDir; uniform vec2 uFogR; ${NOISE_GLSL}${AIR_GLSL}${SEA_GLSL}
      void main(){ float r = length( vU ); if( r > 1. ) discard; vec2 q = vU * vec2( .34, .2 ) + vA.y * 7.3; float n = nz( q + uTime * .003 ).r, b = nz( q * 2.3 - uTime * .005 ).b, a = smoothstep( 1., .15, r + ( .5 - n ) * .8 + ( b - .35 ) * .35 ) * vA.w; if( a < .01 ) discard;
        vec3 c = mix( mix( uSeaD, uSeaL, clamp( .5 + vU.y * .5 + ( n - .5 ) * .9 - ( b - .35 ) * .5, 0., 1. ) ), vec3( .95, .99, 1. ), vA.z * .8 ) * uLit; vec4 fg = srAir( vW - cameraPosition, vW.y, uFogC, uFogR ); gl_FragColor = vec4( mix( c, fg.rgb, fg.a ), a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }); this.mats.push(mat); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = -0.5; this.group.add(m);
  }
  /** 每帧：背对镜头的岸段整段不画，其余按远近换索引 */
  update(cam: THREE.Vector3, q: Q) {
    const D = NEAR[q]; for (const p of this.parts) {
      const d = Math.hypot(cam.x - p.c.x, cam.y - p.c.y, cam.z - p.c.z) - p.r; let on = d < 45; for (let i = 0; i < p.see.length && !on; i += 4) if ((cam.x - p.see[i]) * p.see[i + 2] + (cam.z - p.see[i + 1]) * p.see[i + 3] > 0) on = true; p.m.visible = on; if (!on) continue;
      const l = d > D[1] * (p.lod > 1 ? 0.94 : 1) ? 2 : d > D[0] * (p.lod > 0 ? 0.94 : 1) ? 1 : 0; if (l !== p.lod) { p.lod = l; p.m.geometry.setIndex(p.idx[l]); }
    }
  }
  dispose() { this.group.removeFromParent(); this.group.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.mats.forEach(retire); this.parts = []; this.loops = []; }
}
