/** 流体：水面(含冥河/星池发光变体)、熔岩与胃酸、天浮界云海 */
import * as THREE from 'three';
import type { WorldDef } from '../../../shared/types';
import type { Art } from './art';
import { BI, type Field } from './field';
import { RIMMED } from './backdrop';
import { AIR_GLSL } from './shading';
import { NOISE_GLSL, type Uni, col, retire } from './shared';

const COMMON = `
uniform vec3 uFogC, uSkyTop, uSkyLow, uLit, uAmb, uSunCol, uSunDir, uFocus; uniform vec2 uFogR; uniform vec4 uWind; uniform float uNight, uDay, uFlash, uWet; varying vec3 vW; varying float vZ;
${NOISE_GLSL}${AIR_GLSL}`;
const OUT = `
  vec4 fg = srAir( vW - cameraPosition, vW.y, uFogC, uFogR ); c = mix( c, fg.rgb, fg.a ); gl_FragColor = vec4( c, al );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const WATER_VS = `
uniform float uTime, uAmp, uSize, uWaterY; uniform sampler2D uHeight; varying vec3 vW; varying float vZ;
void main(){ vec3 p = position; float o = step( uSize * .5 - .5, max( abs( p.x ), abs( p.z ) ) ); float dep = uWaterY - textureLod( uHeight, ( p.xz + uSize * .5 + .5 ) / ( uSize + 1. ), 0. ).r; float a = uAmp * smoothstep( .2, 1.8, dep ) * ( 1. - o );
  p.y += a * ( sin( dot( p.xz, vec2( .21, .13 ) ) + uTime * 1.1 ) + .6 * sin( dot( p.xz, vec2( -.11, .29 ) ) - uTime * 1.4 ) + .4 * sin( p.x * .43 + p.z * .2 + uTime * 1.9 ) );
  vW = p; vec4 mv = viewMatrix * vec4( p, 1. ); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const WATER_FS = `${COMMON}
uniform sampler2D uHeight; uniform float uSize, uWaterY, uGlow, uMirror, uDeepAt, uRim; uniform vec3 uShal, uDeep, uGlowC;
void main(){ vec2 P = vW.xz; vec2 hs = texture2D( uHeight, ( P + uSize * .5 + .5 ) / ( uSize + 1. ) ).rg; float ob = smoothstep( uSize * .5 - 14., uSize * .5 - 1., max( abs( P.x ), abs( P.y ) ) );
  float dep = mix( uWaterY - hs.r, uDeepAt * 1.4, ob ), sh = mix( hs.g, 24., ob ); vec2 w = uWind.xy * uTime;
  vec4 a = nz( P * .037 + w * .011 ), b = nz( P * .093 - w.yx * .015 + a.rg * .04 ), m = nz( P * .009 + .3 ); vec3 V = normalize( cameraPosition - vW );
  // 波纹法线：近处细碎，远处压平并沿视线拉长成横纹
  float far = smoothstep( 8., 110., vZ ); vec3 N = normalize( vec3( ( a.r - .5 ) + ( b.g - .5 ) * .8, 2.3 + uMirror * 4. + far * 5., ( a.g - .5 ) + ( b.r - .5 ) * .8 ) );
  // 水色：浅滩透亮 → 中段青碧 → 深处蓝绿
  float k = 1. - exp( -max( dep, 0. ) * 1.7 / uDeepAt ); k = clamp( k + ( m.r - .5 ) * .3 * smoothstep( .5, 1.6, dep ), 0., 1. ); vec3 c = mix( uShal, uDeep, smoothstep( 0., 1., k ) ); c = mix( c, c * vec3( .7, 1.12, 1.08 ), 4. * k * ( 1. - k ) * .55 ); c *= .88 + .24 * b.r;
  float net = pow( 1. - min( nz( P * .05 + w * .013 + a.rg * .05 ).a, nz( P * .043 - w * .01 + .5 ).a ), 9. ); c += uShal * net * .5 * ( 1. - far ) * ( 1. - .7 * k );
  c *= uLit; vec3 R = reflect( -V, N ); R.y = abs( R.y ); float fr = .03 + .97 * pow( 1. - max( dot( N, V ), 0. ), 4. ); fr = clamp( fr * ( .82 + uMirror * .9 ), 0., .9 );
  // 倒影：天色 + 云团 + 环山的暗青剪影
  vec3 sky = mix( mix( uFogC, uSkyLow, smoothstep( 0., .1, R.y ) ), uSkyTop, 1. - exp( -R.y * 2.9 ) ); sky = srGlow( sky, R, 1. ); vec2 cu = R.xz / ( R.y + .22 ) * .092 + w * .0016; sky = mix( sky, max( sky, uLit * .95 ), smoothstep( .54, .7, nz( cu ).r ) * .5 * ( 1. - far * .6 ) );
  if( uRim > .01 ){ float rg = .13 + .16 * nz( vec2( atan( R.x, R.z ) * .4775, .37 ) ).r + ( a.b - .5 ) * .05; sky = mix( mix( uDeep * uLit * .75, uFogC, .34 ), sky, smoothstep( rg - .025, rg + .03, R.y ) * uRim + 1. - uRim ); }
  c = mix( c, sky, fr );
  // 日光：碎金闪点 + 宽柔的光路。闪点横着拉长、顺着光路收窄，像一道道鳞波；离光路远的地方只余零星几点
  float sd = max( dot( R, uSunDir ), 0. ); vec2 sx = normalize( uSunDir.xz + 1e-4 ); vec4 gq = nz( vec2( dot( P, vec2( -sx.y, sx.x ) ) * .13, dot( P, sx ) * .5 ) + w * .03 + b.rg * .09 ); float gl = smoothstep( .66, .84, gq.g ), g2 = smoothstep( .7, .9, gq.r * ( .72 + .56 * b.g ) ); c += uSunCol * ( pow( sd, 70. ) * ( .5 + 6. * gl ) + pow( sd, 14. ) * ( .1 + .85 * g2 ) );
  // 岸线泡沫：贴岸浮沫 + 向岸推进的浪线
  float fn = b.r * .6 + a.g * .4, edge = smoothstep( .3 + fn * .3, .06, dep ), wv = fract( sh * .3 + uTime * .13 + fn * .75 ), band = smoothstep( .0, .06, wv ) * smoothstep( .3, .1, wv ) * smoothstep( 5.5, .8, sh ) * smoothstep( .34, .46, fn + .12 ); float foam = clamp( edge * .9 + band * .75, 0., 1. ) * ( 1. - uMirror * .6 );
  c = mix( c, ( uLit * .98 + uGlowC * uGlow * .5 ), foam ); float al = clamp( .34 + k * .64 + fr * .4 + foam * .5, 0., 1. );
  if( uGlow > .01 ){ vec4 f = nz( P * .024 + vec2( uTime * .012, uTime * .02 ) + a.rg * .12 ); float vein = pow( 1. - f.a, 8. ), pulse = .7 + .3 * sin( uTime * .9 + f.r * 14. ); c += uGlowC * uGlow * ( .16 + .5 * smoothstep( .45, .9, f.r ) * pulse + vein * .75 * pulse ) * ( .55 + .45 * uNight ); }
  if( uWet > .05 ){ vec2 q = P * 1.3; vec2 cell = floor( q ); float h = hash2( cell ), t = fract( uTime * 1.3 + h ); float r = length( fract( q ) - .5 - ( vec2( h, fract( h * 37. ) ) - .5 ) * .4 ); c += uLit * .5 * smoothstep( .05, .0, abs( r - t * .42 ) ) * ( 1. - t ) * uWet * ( 1. - far ); }
${OUT}`;
const LAVA_FS = `${COMMON} varying float vE;
void main(){ vec2 P = vW.xz; float al = 1., t = uTime; vec2 fl = vec2( t * .011, t * .007 ); vec4 n = nz( P * .017 + fl ), m = nz( P * .046 + n.rg * .22 - fl * 1.3 ), s = nz( P * .15 + fl * 3. ); vec3 c;
#if KIND == 0
  float hot = smoothstep( .3, .04, m.a * .75 + n.b * .22 - n.r * .1 + ( s.g - .5 ) * .16 ); hot = clamp( hot + smoothstep( .72, .95, n.r ) * .5, 0., 1. ); hot *= 1. - .6 * smoothstep( 1.4, .1, vE + ( s.r - .5 ) );
  float pu = .9 + .1 * sin( t * .9 + n.r * 17. ); vec3 cr = vec3( .16, .034, .024 ) * ( .55 + s.g * .9 ) + uLit * .015; c = mix( cr, vec3( .95, .1, .012 ), smoothstep( .02, .4, hot ) ); c = mix( c, vec3( 1.7, .42, .035 ), smoothstep( .35, .8, hot ) ); c = mix( c, vec3( 2.1, 1.05, .2 ), smoothstep( .86, 1., hot ) * .75 ); c *= pu;
#else
  vec2 q = P * .62; vec2 cell = floor( q ); float h = hash2( cell ), bt = fract( t * ( .25 + h * .3 ) + h * 7. ), br = length( fract( q ) - .5 - ( vec2( fract( h * 91. ), fract( h * 37. ) ) - .5 ) * .5 ); float bub = smoothstep( .3 * bt + .02, .3 * bt - .02, br ) * step( .45, h ), rim = smoothstep( .05, .0, abs( br - .3 * bt ) ) * step( .45, h );
  c = mix( vec3( .16, .24, .012 ), vec3( .62, .86, .05 ), smoothstep( .25, .8, n.r * .5 + m.g * .5 ) ); c += vec3( .7, 1., .16 ) * ( pow( 1. - m.a, 8. ) * .6 + rim * ( 1. - bt ) * .9 + bub * .2 ); c *= .75 + .35 * uLit; c = mix( c * .5, c, smoothstep( .1, .9, vE ) ); al = .94;
#endif
${OUT}`;
const SEA_FS = `${COMMON} uniform vec3 uCL, uCD; uniform float uLay;
void main(){ vec2 P = vW.xz, w = uWind.xy * uTime; float ly = uLay * .4; vec4 a = nz( P * .0021 + w * .0007 * ( 1. + uLay ) + ly ), b = nz( P * .0062 + w * .0011 + a.rg * .05 ), e = nz( P * .0175 + w * .002 + b.rg * .03 ); float n = a.r * .48 + ( 1. - b.b ) * .36 + ( 1. - e.b ) * .16;
  vec2 L = normalize( uSunDir.xz + 1e-4 ) * 15.; float n2 = nz( ( P + L ) * .0021 + w * .0007 * ( 1. + uLay ) + ly ).r * .48 + ( 1. - nz( ( P + L ) * .0062 + w * .0011 + a.rg * .05 ).b ) * .36 + ( 1. - nz( ( P + L * .5 ) * .0175 + w * .002 + b.rg * .03 ).b ) * .16; float lit = clamp( .42 + ( n - n2 ) * 1.9 + ( n - .5 ) * 1.5, 0., 1. );
  vec3 c = mix( uCD, uCL, lit ) * uLit; c += uSunCol * .1 * lit; c += vec3( .7, .75, 1. ) * uFlash * n * .5; float al = uLay > .5 ? smoothstep( .5, .74, n ) * .82 : 1.; al *= 1. - uLay * smoothstep( uFogR.y * .5, uFogR.y, vZ );
${OUT}`;
const FLAT_VS = `attribute float ed; varying float vE; varying vec3 vW; varying float vZ; void main(){ vE = ed; vec4 w = modelMatrix * vec4( position, 1. ); vW = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;

export class Fluids {
  group = new THREE.Group(); private mats: THREE.ShaderMaterial[] = []; private sea: THREE.Mesh[] = [];
  constructor(private f: Field, def: WorldDef, art: Art, uni: Uni) {
    const t = f.t, th = def.theme, H = f.half, u = (v: unknown) => ({ value: v });
    if (t.water !== null && th.water) {
      const open = def.terrain.style === 'archipelago' || def.terrain.style === 'primal' || def.terrain.style === 'mirage', S = 4, n = Math.ceil(t.size / S), wet = new Uint8Array(n * n), W = t.water; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 0; for (let a = 0; a <= S && !m; a++) for (let b = 0; b <= S; b++) if (f.H[Math.min(f.n - 1, j * S + a) * f.n + Math.min(f.n - 1, i * S + b)] < W + 0.12) { m = 1; break; } wet[j * n + i] = m; }
      const id = new Int32Array((n + 1) * (n + 1)).fill(-1), P: number[] = [], I: number[] = [], v = (i: number, j: number) => { const k = j * (n + 1) + i; if (id[k] < 0) { id[k] = P.length / 3; P.push(Math.min(i * S - H, H), W, Math.min(j * S - H, H)); } return id[k]; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (wet[j * n + i]) { const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); I.push(a, c, b, b, c, d); }
      if (open) { const F = 1050, q = [-F, -H, H, F]; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (i !== 1 || j !== 1) { const k = P.length / 3; P.push(q[i], W, q[j], q[i + 1], W, q[j], q[i], W, q[j + 1], q[i + 1], W, q[j + 1]); I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
      if (I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeBoundingSphere(); this.add(g, WATER_VS, WATER_FS, { ...uni, uAmp: u(def.id === 'tide' ? 0.085 : def.id === 'mirage' ? 0.012 : 0.03), uGlow: u(def.id === 'shade' || def.id === 'primal' ? th.water.glow ?? 0 : 0), uMirror: u(def.id === 'mirage' ? 1 : def.id === 'primal' ? 0.5 : 0), uRim: u(RIMMED[def.id] ? 1 : 0), uDeepAt: u(def.id === 'tide' ? 2.1 : def.id === 'mirage' ? 2.6 : 3.4), uShal: u(col(th.water.shallow)), uDeep: u(col(th.water.deep)), uGlowC: u(col(th.water.shallow)) }, { transparent: true }, -1); }
    }
    if (t.lavaY !== undefined) { const L = t.lavaY; this.patch(k => f.B[k] === BI.lava || f.H[k] < L + 0.3, () => L + 0.24, uni, 0); }
    if (def.id === 'maw') { const lv = new Map<number, number>(); this.pools(BI.swamp, lv); this.patch(k => lv.has(k), k => lv.get(k)!, uni, 1); }
    if (t.void !== null) for (const l of [0, 1]) { const g = new THREE.CircleGeometry(1000, 40).rotateX(-Math.PI / 2); g.setAttribute('ed', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); const m = this.add(g, FLAT_VS, SEA_FS, { ...uni, uLay: u(l), uCL: u(col(art.sky.cloud[1])), uCD: u(col(art.sky.cloud[2]).lerp(col(th.sky.top), 0.35)) }, { transparent: l > 0 }, l ? -3 : 2); m.position.y = t.void + (l ? 13 : 2); m.frustumCulled = false; this.sea.push(m); }
  }
  /** 连通的酸池各自取平均液面 */
  private pools(b: number, out: Map<number, number>) { const f = this.f, n = f.n, seen = new Set<number>(); for (let k = 0; k < f.B.length; k++) { if (f.B[k] !== b || seen.has(k)) continue; const q = [k], c: number[] = []; seen.add(k); let s = 0; while (q.length) { const v = q.pop()!; c.push(v); s += f.H[v]; for (const d of [1, -1, n, -n]) { const w = v + d; if (f.B[w] === b && !seen.has(w)) { seen.add(w); q.push(w); } } } const y = s / c.length + 0.14; for (const v of c) for (const d of [0, 1, -1, n, -n]) if (!out.has(v + d) || d === 0) out.set(v + d, y); } }
  /** 贴地流体片：按掩码生成 1m 格，ed=到边缘的格数 */
  private patch(mask: (k: number) => boolean, y: (k: number) => number, uni: Uni, kind: number) {
    const f = this.f, n = f.n, H = f.half, id = new Map<number, number>(), P: number[] = [], E: number[] = [], I: number[] = [], M = new Uint8Array(n * n); for (let k = 0; k < M.length; k++) M[k] = mask(k) ? 1 : 0;
    const v = (k: number, yy: number) => { let q = id.get(k); if (q === undefined) { id.set(k, q = P.length / 3); P.push(k % n - H, yy, ((k / n) | 0) - H); let e = 0; for (let r = 1; r < 5 && !e; r++) for (const d of [r, -r, r * n, -r * n]) if (!M[k + d]) { e = r; break; } E.push(M[k] ? e || 5 : 0); } return q; };
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; if (!(M[k] || M[k + 1] || M[k + n] || M[k + n + 1])) continue; const yy = y(M[k] ? k : M[k + 1] ? k + 1 : M[k + n] ? k + n : k + n + 1), a = v(k, yy), b = v(k + 1, yy), c = v(k + n, yy), d = v(k + n + 1, yy); I.push(a, c, b, b, c, d); }
    if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('ed', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(I); g.computeBoundingSphere(); this.add(g, FLAT_VS, LAVA_FS, { ...uni }, { defines: { KIND: kind } }, -1);
  }
  private add(g: THREE.BufferGeometry, vs: string, fs: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters, order: number) { const mat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, ...o }), m = new THREE.Mesh(g, mat); m.renderOrder = order; this.mats.push(mat); this.group.add(m); return m; }
  update(f: THREE.Vector3) { for (const m of this.sea) { m.position.x = f.x; m.position.z = f.z; } }
  dispose() { this.group.removeFromParent(); this.group.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.mats.forEach(retire); }
}
