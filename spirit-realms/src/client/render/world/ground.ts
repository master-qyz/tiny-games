/** 地形网格：64m 分块 + 共享顶点的 4 级 LOD + 裙边；虚空世界改用行进方格求岛缘，并生成悬空岩底。 */
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../../shared/math';
import type { WorldTheme } from '../../../shared/types';
import type { Art } from './art';
import { BI, BIOMES, type Field } from './field';
import { CLOUD_GLSL, NOISE_GLSL, type Uni, col, enc, hook, sampleNoise, retire } from './shared';

const CS = 64, V = CS + 1, LODS = [1, 2, 4, 8], DIST = { low: [14, 60, 130], mid: [44, 110, 210], high: [110, 200, 320] };
type RGB = [number, number, number];
const rgb = (s: string): RGB => { const c = col(s); return [c.r, c.g, c.b]; };

/** 地表基色（线性），地形与植被共用；g=[r,g,b] 写入 out，返回 path 权重 */
export class GroundColor {
  private tri: (RGB[] | null)[]; private top: [RGB, RGB]; out: RGB = [0, 0, 0]; path = 0; rock = 0; spec = 0;
  constructor(private f: Field, private art: Art) { this.tri = BIOMES.map(b => { const t = art.ground[b] ?? (b === 'path' || b === 'water' || b === 'lava' || b === 'swamp' || b === 'crystal' || b === 'metal' ? null : art.ground.grass); return t ? t.map(rgb) : null; }); this.top = [rgb(art.top[0]), rgb(art.top[1])]; }
  private static readonly TAP = [[0, 0, 2], [2, 0.6, 1], [-0.6, 2, 1], [-2, -0.6, 1], [0.6, -2, 1]];
  sample(x: number, z: number, h: number, slope: number) {
    const f = this.f, o = this.out, w0 = sampleNoise(x / 37, z / 37, 0) - 0.5, w1 = sampleNoise(x / 37 + 0.4, z / 37, 0) - 0.5, a = sampleNoise(x / 210, z / 210, 0), b = sampleNoise(x / 74 + 0.2, z / 74, 1); let r = 0, g = 0, bl = 0, n = 0, path = 0, spec = 0, all = 0;
    const lt = smooth(0.52, 0.85, a * 0.6 + b * 0.4), dk = smooth(0.48, 0.15, a * 0.6 + b * 0.4), S = this.art.sp;
    for (const [dx, dz, w] of GroundColor.TAP) {
      const bi = f.biome(x + dx + w0 * 3, z + dz + w1 * 3); all += w; if (bi === BI.path) { path += w; continue; } if (S === 2 ? bi === BI.metal : S === 1 || S === 5 ? bi === BI.crystal : S === 6 || S === 4 ? bi === BI.swamp : S === 3 && bi === BI.rock) spec += w;
      const t = this.tri[bi]; if (!t) continue; const m = t[0], L = t[1], D = t[2]; r += w * (m[0] + (L[0] - m[0]) * lt + (D[0] - m[0]) * dk); g += w * (m[1] + (L[1] - m[1]) * lt + (D[1] - m[1]) * dk); bl += w * (m[2] + (L[2] - m[2]) * lt + (D[2] - m[2]) * dk); n += w;
    }
    if (n) { o[0] = r / n; o[1] = g / n; o[2] = bl / n; } else { const m = this.tri[BI.grass]![0]; o[0] = m[0]; o[1] = m[1]; o[2] = m[2]; }
    this.path = path / all; this.spec = spec / all; this.rock = smooth(0.5, 1.0, slope); const T = this.art.top, k = smooth(T[2], T[3], h + w0 * 12) * T[4]; if (k > 0) for (let i = 0; i < 3; i++) o[i] = lerp(o[i], lerp(this.top[0][i], this.top[1][i], k), k * 0.85);
  }
}

const FRAG_PARS = `
#define SR_FOGK mix( 1., mix( 1., .6, smoothstep( 6., 72., vW.y ) ), smoothstep( 90., 220., fogFar ) ) // 岚气沉于山脚，峰顶清朗
varying vec3 vW; varying vec3 vWN; varying vec4 vAux;
uniform vec3 uCliffA, uCliffB, uTopA, uTopB, uPathA, uPathB, uDabL, uDabD, uSpecA, uSpecB, uGlowC, uFogC, uSkyTop, uLit, uAmb; uniform vec4 uGP; uniform vec2 uTopY; uniform float uWaterY, uWet, uSnow, uNight, uDay; vec3 srEmit; float srWet;
${NOISE_GLSL}${CLOUD_GLSL}`;
const FRAG_COLOR = `
  vec2 P = vW.xz; float dist = length( vViewPosition ); vec3 WN = normalize( vWN );
  vec4 n0 = nz( P * .0075 ), n1 = nz( P * .041 ), n2 = nz( P * .19 ); srEmit = vec3( 0. ); srWet = 0.;
  vec3 g = vColor.rgb * vColor.rgb; vec2 Q = mat2( .8, .6, -.6, .8 ) * P + ( n1.rg - .5 ) * 5.; float st = nz( vec2( Q.x * .13, Q.y * .052 ) ).g, K = uGP.x;
  // 笔触色斑：成片的亮暗提染 + 细长笔锋
  float dab = n1.r * .5 + st * .5;
  g = mix( g, g * uDabL, smoothstep( .53, .63, dab ) * K ); g = mix( g, g * uDabD * .86, smoothstep( .45, .33, dab ) * K );
  g *= .92 + .16 * n2.g;
  // 近处草叶细笔：竖长细胞随噪声转向，远处淡出
  float nr = smoothstep( 34., 5., dist ); if( nr > .01 ){ vec2 fq = mat2( .94, .34, -.34, .94 ) * P + ( n1.rg - .5 ) * 1.4 + ( n2.rg - .5 ) * .3; float lf = nz( vec2( fq.x * .74, fq.y * .3 ) ).g - .5, lg = nz( vec2( fq.y * .7, fq.x * .27 ) + .3 ).g - .5; lf = smoothstep( .06, .2, lf ) - smoothstep( .08, .24, lg ) * .9; g *= 1. + lf * .13 * nr; }
  // 崖壁：横向层理 + 竖向皴纹，高处转石绿石青
  vec2 an = abs( WN.xz ); float wz = smoothstep( .3, .7, an.y / ( an.x + an.y + 1e-4 ) ), sl = 1. - WN.y;
  float s1 = mix( nz( vec2( vW.z * .019 + n0.r * .15, vW.y * .1 ) ).g, nz( vec2( vW.x * .019 + n0.r * .15, vW.y * .1 ) ).g, wz );
  float s2 = mix( nz( vec2( vW.z * .13, vW.y * .03 ) ).r, nz( vec2( vW.x * .13, vW.y * .03 ) ).r, wz );
  vec4 kk = mix( nz( vec2( vW.z * .043 + n0.r * .12, vW.y * .075 + n1.g * .02 ) ), nz( vec2( vW.x * .043 + n0.r * .12, vW.y * .075 + n1.g * .02 ) ), wz );
  vec3 rc = mix( uCliffA, uCliffB, smoothstep( .3, .68, mix( s2, s1, uGP.y ) * ( .55 + .3 * uGP.y ) + ( 1. - kk.b ) * ( .36 - .3 * uGP.y ) + ( n2.g - .5 ) * .2 ) ); rc *= mix( .84, 1.08, smoothstep( .2, .5, s2 ) ); rc *= 1. - ( .36 - .2 * uGP.y ) * smoothstep( .075, .0, kk.a + ( n2.r - .5 ) * .05 );
#if SP == 4
  { float fo = nz( vec2( mix( vW.z, vW.x, wz ) * .03 + n0.r * .1, vW.y * .035 + n1.r * .04 ) ).b, ve = smoothstep( .075, .0, mix( nz( vec2( vW.z, vW.y ) * .035 + n1.rg * .05 ).a, nz( vW.xy * .035 + n1.rg * .05 ).a, wz ) ); rc = mix( uCliffB * 1.05, uCliffA, smoothstep( .1, .85, fo ) ); rc = mix( rc, uSpecA * .8, ve * .5 ); srEmit += uSpecA * ve * .07 * ( .6 + .4 * sin( uTime * 1.6 + n0.r * 18. ) ); }
#endif
  { float cn = smoothstep( 60., 8., dist ); if( cn > .01 && sl > .06 ){ vec4 cf = nz( vec2( mix( vW.z, vW.x, wz ) * .23, vW.y * .19 ) + n1.rg * .06 ); rc *= 1. + cn * ( ( cf.g - .5 ) * .34 - .3 * smoothstep( .09, .0, cf.a ) + .12 ); } }
  float ty = smoothstep( uTopY.x, uTopY.y, vW.y + ( n0.r - .5 ) * 22. ) * uGP.z; rc = mix( rc, mix( uTopA, uTopB, ty ) * ( .62 + .55 * s1 ) * mix( .72, 1.06, smoothstep( .25, .5, s2 ) ), ty );
  float rk = smoothstep( .34, .6, vAux.x + ( n1.g - .5 ) * .5 + ( n2.r - .5 ) * .24 );
  vec3 c = mix( g * ( 1. - .22 * smoothstep( .16, .4, vAux.x ) * ( 1. - rk ) ), rc, rk );
  // 小径
  float pr = vColor.a + ( n2.r - .5 ) * .42 + ( n1.g - .5 ) * .22, pw = smoothstep( .4, .56, pr ) * ( 1. - rk );
  vec3 pc = mix( uPathB, uPathA, smoothstep( .2, .75, n1.r * .55 + n2.r * .25 + st * .2 ) * .75 + .25 );
#if SP == 3 || SP == 2
  vec2 tp = P / ( SP == 2 ? 2.6 : 1.7 ); tp.x += step( 1., mod( tp.y, 2. ) ) * .5; vec2 tf = abs( fract( tp ) - .5 ); float gap = smoothstep( .452, .482, max( tf.x, tf.y ) + ( n2.g - .5 ) * .04 ), th = hash2( floor( tp ) );
  pc *= .86 + .26 * th; pc = mix( pc, pc * .58, gap );
#else
  { pc *= .94 + .13 * nz( P * .61 ).r; float pn = smoothstep( 46., 12., dist ); if( pn > .01 ){ vec2 pp = P * .29 + n2.rg * .03; float pb = nz( pp ).b, pl = nz( pp + vec2( .006, .009 ) ).b - pb, sz = ( .07 + .17 * n2.r ) * smoothstep( .44, .62, n1.g ); float ps = smoothstep( sz, sz - .05, pb ) * step( .03, sz ); pc *= 1. - .3 * smoothstep( sz + .12, sz, pb ) * step( .03, sz ) * pn; pc = mix( pc, uPathA * ( .82 + 3.4 * pl ), ps * .85 * pn ); } }
#endif
  c *= 1. - .2 * smoothstep( .2, .42, pr ) * ( 1. - pw ); c = mix( c, pc, pw );
  // 各界特殊地表
  float sw = smoothstep( .35, .62, vAux.y + ( n2.r - .5 ) * .3 ) * ( 1. - rk ) * ( 1. - pw );
#if SP == 1
  { vec4 q = nz( P * .03 ), q2 = nz( P * .085 + q.rg * .05 ); vec3 ic = mix( uSpecB, uSpecA, smoothstep( .2, .8, q.r ) ); float ck = smoothstep( .07, .0, q.a ) + smoothstep( .05, .0, q2.a ) * .5; ic = mix( ic, vec3( .95, .99, 1. ), clamp( ck, 0., 1. ) * .6 + smoothstep( .62, .8, n1.r ) * .5 );
    vec3 vd = normalize( cameraPosition - vW ); float fr = pow( 1. - clamp( vd.y, 0., 1. ), 3. ); ic = mix( ic, mix( uFogC, uSkyTop, .35 ), fr * .55 ); c = mix( c, ic, sw ); }
#elif SP == 2
  { vec2 q = P / 4.; vec2 qf = abs( fract( q ) - .5 ); float h = hash2( floor( q ) ), sm = smoothstep( .47, .488, max( qf.x, qf.y ) ), rv = smoothstep( .05, .035, length( qf - .42 ) ); vec3 mc = mix( c, uSpecB, .2 + .3 * step( .66, h ) ); mc *= .86 + .28 * h; mc = mix( mc, mc * .5, sm ); mc = mix( mc, uSpecA, rv * .7 );
    float ring = abs( length( ( fract( P / 48. + .5 ) - .5 ) * 48. ) - 9.5 ); float inl = smoothstep( .34, .22, ring ) + smoothstep( .14, .07, abs( ring - .7 ) ); mc = mix( mc, uSpecA, inl * .85 ); srEmit += uGlowC * inl * uNight * .28 * sw * ( .6 + .4 * sin( uTime * 1.3 + atan( P.x, P.y ) * 3. ) ); c = mix( c, mc, sw ); }
#elif SP == 3
  { vec3 tc = c * ( .82 + .32 * th ) * mix( 1., .56, gap ); tc = mix( tc, g * .8, smoothstep( .58, .72, n1.r ) * .0 + gap * smoothstep( .45, .7, n1.g ) * .4 ); c = mix( c, tc, sw ); }
#elif SP == 4
  { float v = smoothstep( .09, .0, nz( P * .028 + n1.rg * .06 ).a ) , v2 = smoothstep( .1, .0, nz( P * .09 + n2.rg * .03 ).a ); float pulse = .55 + .45 * sin( uTime * 1.6 + n0.r * 18. ); c = mix( c, uSpecB, ( v * .5 + v2 * .22 ) * ( 1. - pw * .6 ) ); srEmit += uSpecA * v * .1 * pulse; c *= .9 + .2 * smoothstep( .1, .5, nz( P * .16 ).b ); }
#elif SP == 5
  { vec4 q = nz( P * .05 ); float fa = q.b, ed = smoothstep( .1, .0, q.a ); vec3 k = mix( uSpecB, uSpecA, smoothstep( .2, .8, fa * .6 + n1.r * .4 ) ); c = mix( c, mix( c, k, .55 ) * ( .8 + .5 * fa ), sw ); srEmit += mix( uSpecA, uSpecB, n0.r ) * ed * sw * ( .3 + .3 * uNight ) * ( .6 + .4 * sin( uTime * 1.1 + n0.g * 20. ) ); }
#elif SP == 6
  { float v = smoothstep( .12, .0, nz( P * .05 + vec2( uTime * .004, 0. ) ).a ); c = mix( c, mix( uSpecB, c, .4 ), sw * .7 ); srEmit += uSpecA * v * sw * .2; }
#endif
  // 发光流体映照
  srEmit += uGlowC * vAux.z * vAux.z * ( .34 + .06 * sin( uTime * 1.7 + n0.r * 12. ) ) * ( .5 + n2.g );
  // 湿岸、水下焦散
  float wy = vW.y - uWaterY, wetS = smoothstep( .62, .04, wy + ( n1.r - .5 ) * .45 ); c = mix( c, c * vec3( .7, .74, .8 ), wetS * .75 );
  if( wy < .1 ){ float a1 = texture2D( uNoise, P * .061 + uTime * .011 ).a, a2 = texture2D( uNoise, P * .053 - uTime * .009 + .37 ).a; c += c * pow( 1. - min( a1, a2 ), 7. ) * 1.5 * smoothstep( .1, -.4, wy ) * smoothstep( -7., -.6, wy ) * ( .25 + .75 * uDay ); }
  // 天气：积雪与雨湿
  float sn = smoothstep( .34, .62, uSnow * 1.25 + ( n1.r - .5 ) * .5 + ( n2.r - .5 ) * .2 - sl * 1.5 ) * step( .01, uSnow ) * smoothstep( -.02, .2, wy ); c = mix( c, vec3( .84, .9, .97 ), sn * .92 );
  srWet = uWet * ( 1. - sn ); c *= 1. - srWet * .26; float pud = srWet * smoothstep( .56, .68, n1.r + ( n2.g - .5 ) * .12 ) * smoothstep( .06, .01, sl ) * ( .35 + .65 * pw ); if( pud > .01 ){ vec3 vd = normalize( cameraPosition - vW ); c = mix( c, mix( uSkyTop, uFogC, .6 ) * .7, pud * ( .25 + .6 * pow( 1. - clamp( vd.y, 0., 1. ), 3. ) ) ); }
  diffuseColor = vec4( c * vAux.w * cloudShade( P ), 1. );
`;

export class Ground {
  group = new THREE.Group(); color: GroundColor; private mat: THREE.MeshLambertMaterial; private chunks: { m: THREE.Mesh; x: number; z: number; lod: number }[] = []; private idx: THREE.BufferAttribute[] = [];
  private todo: [number, number][] = []; private own: Record<string, THREE.IUniform>; tris = 0;
  constructor(private f: Field, theme: WorldTheme, private art: Art, uni: Uni) {
    this.color = new GroundColor(f, art); const mul = (s: string) => { const c = col(s), m = Math.max(c.r, c.g, c.b); return c.multiplyScalar(1.14 / m); }, u = (v: unknown) => ({ value: v });
    this.own = { ...uni, uCliffA: u(col(art.cliff[0])), uCliffB: u(col(art.cliff[1])), uTopA: u(col(art.top[0])), uTopB: u(col(art.top[1])), uTopY: u(new THREE.Vector2(art.top[2], art.top[3])), uPathA: u(col(art.path[0])), uPathB: u(col(art.path[1])), uDabL: u(mul(art.dab[0])), uDabD: u(mul(art.dab[1])), uSpecA: u(col(art.spec[0])), uSpecB: u(col(art.spec[1])), uGlowC: u(col(theme.water?.glow && f.t.water !== null ? theme.water.shallow : art.glow)), uGP: u(new THREE.Vector4(art.dabK, art.strata, art.top[4], 0)) };
    this.mat = hook(new THREE.MeshLambertMaterial({ vertexColors: true }), 'ground' + art.sp, this.own, {
      vPars: 'attribute vec4 aux; varying vec3 vW; varying vec3 vWN; varying vec4 vAux;', vBegin: 'vW = position; vWN = normal; vAux = aux;', fPars: FRAG_PARS, fColor: FRAG_COLOR,
      fNormal: 'normal = normalize( normal + ( viewMatrix * vec4( n2.r - .5, 0., n2.g - .5, 0. ) ).xyz * ( .26 + rk * .75 ) * ( 1. - pw * .5 ) );', fEmit: 'totalEmissiveRadiance += srEmit + diffuseColor.rgb * uAmb * ( .08 + .42 * rk );',
    }); this.mat.defines = { SP: art.sp }; this.group.matrixAutoUpdate = false;
    for (const s of LODS) this.idx.push(this.lodIndex(s)); const m = Math.ceil((f.n - 1) / CS); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) this.todo.push([i, j]);
  }
  get pending() { return this.todo.length; }
  /** 最近的未建分块离 (x,z) 多远 */
  gap(x: number, z: number) { let m = Infinity; for (const [i, j] of this.todo) m = Math.min(m, Math.hypot(i * CS + CS / 2 - this.f.half - x, j * CS + CS / 2 - this.f.half - z)); return m; }
  /** 由近及远构建；budget 毫秒，near 内的分块必定完成 */
  build(fx: number, fz: number, budget: number, near = 0) {
    if (!this.todo.length) return; const H = this.f.half, d = (c: [number, number]) => Math.hypot(c[0] * CS + CS / 2 - H - fx, c[1] * CS + CS / 2 - H - fz), t0 = performance.now(); this.todo.sort((a, b) => d(b) - d(a));
    while (this.todo.length && (performance.now() - t0 < budget || d(this.todo[this.todo.length - 1]) < near)) { const [i, j] = this.todo.pop()!; if (this.f.t.void === null) this.chunk(i, j); else this.isle(i, j); }
  }
  /** 共享索引：step 抽稀 + 四边裙 */
  private lodIndex(s: number): THREE.BufferAttribute {
    const a: number[] = []; for (let j = 0; j < CS; j += s) for (let i = 0; i < CS; i += s) { const k = j * V + i, b = k + s, c = k + s * V, d = c + s; if (((i + j) / s) & 1) a.push(k, c, b, b, c, d); else a.push(k, c, d, k, d, b); }
    const S = V * V; for (let i = 0; i < CS; i += s) { // 裙边顶点顺序：上(z-)、下(z+)、左(x-)、右(x+)
      const q = (e: number, t: number) => S + e * V + t, e0 = [i, i + s], up = [i, i + s], dn = [CS * V + i, CS * V + i + s], lf = [i * V, (i + s) * V], rt = [i * V + CS, (i + s) * V + CS];
      const add = (p: number[], e: number, flip: boolean) => { const [a0, a1] = p, b0 = q(e, e0[0]), b1 = q(e, e0[1]); if (flip) a.push(a0, b0, a1, a1, b0, b1); else a.push(a0, a1, b0, a1, b1, b0); }; add(up, 0, false); add(dn, 1, true); add(lf, 2, true); add(rt, 3, false);
    }
    return new THREE.BufferAttribute(new Uint16Array(a), 1);
  }
  private writer(cap: number) {
    const f = this.f, n = f.n, H = f.half, gc = this.color, P = new Float32Array(cap * 3), N = new Int8Array(cap * 4), C = new Uint8Array(cap * 4), A = new Uint8Array(cap * 4), gl = this.art.sp === 6 ? 9 : this.art.sp === 4 ? 5 : 11; let c = 0;
    /** 写入格点 (i,j)；dy 下移，返回顶点号 */
    const grid = (i: number, j: number, x = i - H, z = j - H, y?: number) => {
      const ii = clamp(i, 0, n - 1), jj = clamp(j, 0, n - 1), k = jj * n + ii, h = f.H, V0 = f.t.void ?? -1e9, h0 = y ?? h[k], g = (q: number) => h[q] > V0 ? h[q] : h0, l = g(ii ? k - 1 : k), r = g(ii < n - 1 ? k + 1 : k), u = g(jj ? k - n : k), d = g(jj < n - 1 ? k + n : k), nx = l - r, nz = u - d, il = 127 / Math.hypot(nx, 2, nz), sl = Math.hypot(nx, nz) / 2;
      gc.sample(x, z, h0, sl); const R = 4, avg = (g(clamp(ii - R, 0, n - 1) + jj * n) + g(clamp(ii + R, 0, n - 1) + jj * n) + g(ii + clamp(jj - R, 0, n - 1) * n) + g(ii + clamp(jj + R, 0, n - 1) * n)) / 4, ao = f.ao[k] * clamp(1 + (h0 - avg) * 0.075, 0.74, 1.1);
      return put(x, h0, z, nx * il, 2 * il, nz * il, gc.out[0], gc.out[1], gc.out[2], gc.path, gc.rock, gc.spec, f.heat ? Math.max(0, 1 - f.heat[k] / gl) : 0, ao);
    };
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, path: number, rock: number, spec: number, heat: number, ao: number) => {
      const a = c * 3, q = c * 4; P[a] = x; P[a + 1] = y; P[a + 2] = z; N[q] = nx; N[q + 1] = ny; N[q + 2] = nz; C[q] = enc(r); C[q + 1] = enc(g); C[q + 2] = enc(b); C[q + 3] = path * 255; A[q] = rock * 255; A[q + 1] = spec * 255; A[q + 2] = heat * 255; A[q + 3] = clamp(ao, 0, 1) * 255; return c++;
    };
    const copy = (s: number, dy: number, dx = 0, dz = 0) => { const a = c * 3, q = c * 4, p = s * 3, t = s * 4; P[a] = P[p] + dx; P[a + 1] = P[p + 1] + dy; P[a + 2] = P[p + 2] + dz; for (let i = 0; i < 4; i++) { N[q + i] = N[t + i]; C[q + i] = C[t + i]; A[q + i] = A[t + i]; } return c++; };
    const done = (index: THREE.BufferAttribute) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c === cap ? P : P.slice(0, c * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(c === cap ? N : N.slice(0, c * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c === cap ? C : C.slice(0, c * 4), 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(c === cap ? A : A.slice(0, c * 4), 4, true)); g.setIndex(index); g.computeBoundingSphere(); return g;
    };
    return { grid, put, copy, done, P, N, A, C, get n() { return c; } };
  }
  private mesh(g: THREE.BufferGeometry, x: number, z: number, lod: number) { const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -2; this.group.add(m); this.chunks.push({ m, x, z, lod }); }
  private chunk(ci: number, cj: number) {
    const w = this.writer(V * V + 4 * V), H = this.f.half; for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const gi = Math.min(ci * CS + i, this.f.n - 1), gj = Math.min(cj * CS + j, this.f.n - 1); w.grid(gi, gj); }
    for (let i = 0; i < V; i++) w.copy(i, -2.4); for (let i = 0; i < V; i++) w.copy(CS * V + i, -2.4); for (let i = 0; i < V; i++) w.copy(i * V, -2.4); for (let i = 0; i < V; i++) w.copy(i * V + CS, -2.4);
    this.mesh(w.done(this.idx[0]), ci * CS + CS / 2 - H, cj * CS + CS / 2 - H, 0);
  }
  /** 浮岛分块：1m 行进方格描出岛缘，岛缘向内收的岩裙，以及按离边距离下垂的岩底 */
  private isle(ci: number, cj: number) {
    const f = this.f, H = f.half, n = f.n, vy = f.t.void!, E = f.edge!, w = this.writer(V * V + 7500), id = new Map<number, number>(), ix: number[] = [], x0 = ci * CS, z0 = cj * CS;
    const land = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < n && f.H[j * n + i] > vy, key = (i: number, j: number, e: number) => ((j - z0) * 70 + (i - x0)) * 3 + e;
    const node = (i: number, j: number) => { const k = key(i, j, 0); let v = id.get(k); if (v === undefined) id.set(k, v = w.grid(i, j)); return v; };
    const mid = (i: number, j: number, i2: number, j2: number) => { const k = key(Math.min(i, i2), Math.min(j, j2), i === i2 ? 2 : 1); let v = id.get(k); if (v === undefined) { const [a, b] = land(i, j) ? [i, j] : [i2, j2]; id.set(k, v = w.grid(a, b, (i + i2) / 2 - H, (j + j2) / 2 - H)); } return v; };
    const rims: [number, number][] = [];
    for (let j = z0; j < Math.min(z0 + CS, n - 1); j++) for (let i = x0; i < Math.min(x0 + CS, n - 1); i++) {
      const c = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]] as const, L = c.map(q => land(q[0], q[1])), m = L.filter(Boolean).length; if (!m) continue; if (m === 4) { const [a, b, d, e] = c.map(q => node(q[0], q[1])); ix.push(a, b, d, a, d, e); continue; }
      const poly: number[] = [], cut: number[] = []; for (let q = 0; q < 4; q++) { const a = c[q], b = c[(q + 1) % 4]; if (L[q]) poly.push(node(a[0], a[1])); if (L[q] !== L[(q + 1) % 4]) { const v = mid(a[0], a[1], b[0], b[1]); poly.push(v); cut.push(L[q] ? v : -v - 1); } }
      for (let q = 1; q < poly.length - 1; q++) ix.push(poly[0], poly[q], poly[q + 1]); // 离陆→返陆 即为外缘
      for (let q = 0; q < cut.length; q++) if (cut[q] >= 0) { const nx = cut[(q + 1) % cut.length]; if (nx < 0) rims.push([cut[q], -nx - 1]); }
    }
    if (!ix.length && !rims.length) return; const rk = col(this.art.cliff[0]).lerp(col(this.art.cliff[1]), 0.5), inward = (x: number, z: number): [number, number] => { const a = f.at(E, x + 1.2, z) - f.at(E, x - 1.2, z), b = f.at(E, x, z + 1.2) - f.at(E, x, z - 1.2), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    const rim = new Map<number, number[]>(), ring = (v: number) => { let r = rim.get(v); if (r) return r; const x = w.P[v * 3], y = w.P[v * 3 + 1], z = w.P[v * 3 + 2], [ax, az] = inward(x, z), s = sampleNoise(x / 19, z / 19, 1), nar = clamp(f.at(E, x + ax * 4, z + az * 4) / 3.4, 0.25, 1); r = [];
      const st: [number, number, number][] = [[0, 0, 1], [-0.12, -0.55, 1], [0.35, -1.5 - s, 0.86], [1.9, -3 - s * 1.6, 0.62], [4.2, -7.4 - s * 2.4, 0.5]]; st.forEach(([inn, dy, ao], q) => { const o = q < 2 ? this.edgeCol(v, w) : [rk.r, rk.g, rk.b]; r!.push(w.put(x + ax * inn * nar, y + dy, z + az * inn * nar, -ax * 118, q ? -30 : 40, -az * 118, o[0], o[1], o[2], 0, q < 2 ? 0 : 1, 0, 0, ao)); }); rim.set(v, r); return r; };
    for (const [a, b] of rims) { const p = ring(a), q = ring(b); for (let s = 0; s < 4; s++) ix.push(p[s], p[s + 1], q[s], q[s], p[s + 1], q[s + 1]); }
    // 岩底 2m 网格
    const base = new Map<number, number>(), D = (i: number, j: number) => { const e = E[Math.min(n - 1, j) * n + Math.min(n - 1, i)], x = i - H, z = j - H, a = sampleNoise(x / 60, z / 60, 0), b = sampleNoise(x / 23, z / 23, 1), c = sampleNoise(x / 34, z / 34, 2); return f.H[Math.min(n - 1, j) * n + Math.min(n - 1, i)] - (1.7 + 30 * (1 - Math.exp(-e / 15)) * (0.45 + 0.75 * a) + e * 0.55 * (1 - c) + b * 1.6 * Math.min(1, e / 3)); };
    const under = (i: number, j: number) => { const k = j * 1024 + i; let v = base.get(k); if (v !== undefined) return v; const y = D(i, j), s = (p: number, q: number) => land(p, q) ? D(p, q) : y + 3, a = s(i - 2, j) - s(i + 2, j), b = s(i, j - 2) - s(i, j + 2), l = 127 / Math.hypot(a, 4, b), t = clamp((f.H[Math.min(n - 1, j) * n + Math.min(n - 1, i)] - y) / 26, 0, 1); base.set(k, v = w.put(i - H, y, j - H, -a * l, -4 * l, -b * l, rk.r, rk.g, rk.b, 0, 1, 0, 0, 0.8 - 0.42 * t)); return v; };
    for (let j = z0; j < z0 + CS; j += 2) for (let i = x0; i < x0 + CS; i += 2) if (land(i, j) && land(i + 2, j) && land(i, j + 2) && land(i + 2, j + 2)) { const a = under(i, j), b = under(i + 2, j), c = under(i, j + 2), d = under(i + 2, j + 2); ix.push(a, b, d, a, d, c); }
    this.tris += ix.length / 3; this.mesh(w.done(new THREE.BufferAttribute(w.n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)), x0 + CS / 2 - H, z0 + CS / 2 - H, -1);
  }
  private edgeCol(v: number, w: { C: Uint8Array }) { return [0, 1, 2].map(i => (w.C[v * 4 + i] / 255) ** 2 * 0.9); }
  update(x: number, z: number, q: 'low' | 'mid' | 'high') {
    const D = DIST[q]; for (const c of this.chunks) { if (c.lod < 0) continue; const dx = Math.max(0, Math.abs(c.x - x) - CS / 2), dz = Math.max(0, Math.abs(c.z - z) - CS / 2), d = Math.hypot(dx, dz); let l = 0; while (l < 3 && d > D[l] * (c.lod > l ? 0.94 : 1)) l++; if (l !== c.lod) { c.lod = l; c.m.geometry.setIndex(this.idx[l]); } }
  }
  dispose() { for (const c of this.chunks) c.m.geometry.dispose(); retire(this.mat); this.group.removeFromParent(); this.chunks = []; }
}
