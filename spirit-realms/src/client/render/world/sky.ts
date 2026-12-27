/** 天空与光照：昼夜曲线、天气混合、穹顶着色器（太阳/月/星/云/远山/极光/各界异象）、主光与半球光、雾 */
import * as THREE from 'three';
import type { WeatherId, WorldDef } from '../../../shared/types';
import { clamp, lerp, smooth } from '../../../shared/math';
import type { Art } from './art';
import { NOISE_GLSL, type Uni, col, retire } from './shared';
import { RIMMED } from './backdrop';
import { LOOK, type Look } from './look';
import { AIR_GLSL, LUX, makeFog, unTone } from './shading';

export interface Air { fog: number; light: number; gray: number; cloud: number; wind: number; wet: number; snow: number; aurora: number; tint: THREE.Color; tintK: number }
const air = (o: Partial<Record<Exclude<keyof Air, 'tint'>, number>> & { tint?: string } = {}): Air => ({ fog: 1, light: 1, gray: 0, cloud: 0, wind: 1, wet: 0, snow: 0, aurora: 0, tintK: 0, ...o, tint: col(o.tint ?? '#fff') });
export const AIR: Record<WeatherId, Air> = {
  clear: air(), rain: air({ fog: 0.62, light: 0.64, gray: 0.52, cloud: 0.5, wind: 1.4, wet: 1 }), storm: air({ fog: 0.56, light: 0.4, gray: 0.58, cloud: 0.66, wind: 2.6, wet: 1 }), snow: air({ fog: 0.6, light: 0.85, gray: 0.25, cloud: 0.32, wind: 0.9, snow: 0.75 }),
  blizzard: air({ fog: 0.24, light: 0.74, gray: 0.35, cloud: 0.5, wind: 3.4, snow: 1 }), sand: air({ fog: 0.27, light: 0.82, gray: 0.1, cloud: 0.2, wind: 3, tint: '#e6ad66', tintK: 0.7 }), ash: air({ fog: 0.5, light: 0.62, gray: 0.35, cloud: 0.45, wind: 1.1, tint: '#7a5a52', tintK: 0.5 }),
  fog: air({ fog: 0.27, light: 0.86, gray: 0.25, cloud: 0.25, wind: 0.5 }), wind: air({ fog: 1.1, wind: 2.8, cloud: 0.08 }), aurora: air({ fog: 1.12, aurora: 1, wind: 0.8 }), spiritrain: air({ fog: 0.8, light: 0.95, gray: -0.1, cloud: 0.18, wind: 0.8, wet: 0.7, tint: '#a4f0e0', tintK: 0.28 }),
};

const FRAG = `
varying vec3 vD; uniform vec3 uFogC, uSkyLow, uSkyTop, uSunDir, uMoonDir, uSunC, uMoonC, uCloudL, uCloudD, uNebA, uNebB, uDuskC, uDeco, uRidge[3], uSunCol; uniform vec4 uRP[3]; uniform vec4 uWind;
uniform float uDay, uNight, uDusk, uCover, uBank, uStar, uAur, uNebK, uSunS, uMoonS, uFlash, uGray, uMist, uRim;
${NOISE_GLSL}${AIR_GLSL}
vec4 LN( vec2 p ){ return textureLod( uNoise, p, 0. ); }
vec3 stars( vec3 d ){ vec2 p = d.xz / ( 1. + abs( d.y ) ) * 96.; vec2 c = floor( p ), f = fract( p ) - .5; float h = hash2( c ), h2 = hash2( c + 9.7 ); vec2 o = ( vec2( h2, fract( h2 * 57. ) ) - .5 ) * .6; float s = smoothstep( .86, 1., h ), tw = .7 + .3 * sin( uTime * ( 1. + h2 * 3. ) + h * 40. ); float r = length( f - o ), k = smoothstep( .13, .0, r ) * s * tw + smoothstep( .36, .0, r ) * smoothstep( .985, 1., h ) * .22; return mix( vec3( .75, .86, 1. ), vec3( 1., .88, .7 ), h2 ) * k * 2.4; }
void main(){
  vec3 d = normalize( vD ); float el = d.y, e0 = max( el, 0. ); vec2 az = d.xz / max( length( d.xz ), 1e-3 );
  vec3 c = mix( uFogC, uSkyLow, smoothstep( 0., .1, el ) ); c = mix( c, uSkyTop, 1. - exp( -e0 * 2.9 ) );
#if DECO == 3
  { // 腹腔：肌束穹隆 + 搏动血脉
    vec2 v = d.xz / ( 1.05 + d.y ); float r = length( v ), a = atan( d.z, d.x ); vec4 n = nz( v * .55 + .1 ), n2 = nz( v * 1.3 + n.rg * .08 );
    float fold = abs( sin( a * 9. + n.r * 2.6 ) ), rg = sin( r * 17. - n.g * 4. ); float sh = pow( fold, .6 ) * .75 + .25 * smoothstep( -.8, .8, rg );
    vec3 f = mix( uCloudD * .55, uSkyLow * 1.15, sh * smoothstep( .05, .95, r ) ); f = mix( f, uFogC, smoothstep( .28, .0, el ) ); float vn = smoothstep( .1, .0, n2.a ) + smoothstep( .06, .0, n.a ) * .8, pu = .5 + .5 * sin( uTime * 1.6 - r * 7. );
    f += uSunC * vn * ( .05 + .14 * pu ) * smoothstep( .02, .3, el ); f *= .9 + .2 * n.b; f += uSunC * .5 * exp( -r * r * 26. ) * ( .5 + .3 * pu ); c = f; }
#else
  float sd = dot( d, uSunDir ), md = dot( d, uMoonDir ), clear = 1. - uGray * .8;
  // 晨昏霞光
  float sa = dot( az, normalize( uSunDir.xz + 1e-4 ) ) * .5 + .5; c = mix( c, uDuskC, uDusk * exp( -e0 * 5.2 ) * ( .18 + .72 * sa * sa ) * ( 1. - exp( -e0 * 60. ) * .55 ) );
  // 星空与星河
  float nk = uStar * uNight * smoothstep( -.02, .22, el ) * clear;
  if( uNebK * uNight > .01 ){ float b = dot( d, normalize( vec3( .52, .42, -.74 ) ) ); vec4 n = nz( d.xz / ( 1.3 + d.y ) * .5 + .2 ); float bd = exp( -b * b * 13. ) * ( .25 + n.r * 1.2 ); c += ( mix( uNebA, uNebB, n.g ) * bd * .55 + vec3( .5, .6, .8 ) * bd * smoothstep( .6, .9, n.g ) * .16 ) * uNebK * uNight * smoothstep( 0., .3, el ) * clear; }
  if( nk > .01 ) c += stars( d ) * nk * ( 1. - uDusk * .85 );
  #if DECO == 1
  { // 混沌漩涡：双臂旋云 + 金色天心
    vec3 zc = normalize( vec3( .18, .82, -.5 ) ), u = normalize( cross( zc, vec3( 0., 0., 1. ) ) ), w = cross( zc, u ); vec2 v = vec2( dot( d, u ), dot( d, w ) ) / ( .35 + max( dot( d, zc ), 0. ) ); float r = length( v ), a = atan( v.y, v.x ), sp = a + 2.6 * log( r + .06 ) - uTime * .035; vec4 n = nz( vec2( cos( sp ), sin( sp ) ) * r * .38 + .3 );
    float arm = pow( .5 + .5 * cos( sp * 2. + n.r * 2.4 ), 2.2 ), fall = exp( -r * 1.15 ) * smoothstep( -.05, .3, el ) * step( 0., dot( d, zc ) ); vec3 sc = mix( uNebA, uNebB, smoothstep( .9, .1, r + n.g * .3 ) ); c = mix( c, sc * ( .55 + n.g ), arm * fall * .85 * ( .6 + .4 * uNight ) ); c += sc * smoothstep( .75, .95, n.g ) * fall * arm; c += vec3( 1.6, 1.2, .7 ) * ( exp( -r * r * 60. ) * 1.6 + exp( -r * 5. ) * .5 ) * step( 0., dot( d, zc ) ); }
  #endif
  // 极光
  if( uAur > .01 && el > .02 ){ vec2 p = d.xz / ( el + .32 ); float t = uTime * .02, vis = 0.; vec3 au = vec3( 0. ); for( int i = 0; i < 3; i++ ){ float k = float( i ); vec4 n = nz( vec2( p.x * .11 + k * .31 + t * .3, k * .37 + t * .12 ) ); float y = p.y * .5 + .75 + k * .42 + ( n.r - .5 ) * 1.5 + sin( p.x * 1.1 + k * 2. + t * 6. ) * .14; float ray = nz( vec2( p.x * .9 + n.g * .3, k * .5 + t ) ).g; float b = smoothstep( 0., .06, y ) * exp( -max( y, 0. ) * ( 3.4 - ray * 1.8 ) ); au += mix( vec3( .18, 1., .55 ), mix( vec3( .2, .75, 1. ), vec3( .72, .32, 1. ), k * .5 ), clamp( y * 1.5 + k * .16, 0., 1. ) ) * b * ( .3 + ray * .9 ) * ( .35 + n.g * .8 ); } c += au * uAur * smoothstep( .02, .2, el ) * ( .06 + .62 * uNight ) * clear; }
  // 太阳
  float s2 = max( sd, 0. ); s2 *= s2; c = srGlow( c, d, 1. ); float gl = pow( s2, 9. ) * .16 + pow( s2, 60. ) * .3 + pow( s2, 420. ) * .8; c += uSunC * gl * uSunS * ( uDay * .8 + .2 ) * clear * step( .001, uDay + uDusk );
  #if DECO != 2
    c = mix( c, uSunC * 5., smoothstep( .99875, .99905, sd - ( uSunS - 1. ) * -.0006 ) * step( .01, uSunS ) * clear * smoothstep( -.06, .0, uSunDir.y ) );
  #endif
  #if DECO == 4
  { float ha = acos( clamp( sd, -1., 1. ) ); c += vec3( .85, .95, 1. ) * ( exp( -pow( ( ha - .384 ) * 30., 2. ) ) * .22 + exp( -pow( ( ha - .384 ) * 24., 2. ) - pow( ( el - uSunDir.y ) * 14., 2. ) ) * .9 ) * uDay * clear; }
  #endif
  // 月亮
  { float R = .034 * uMoonS, r = acos( clamp( md, -1., 1. ) ) / R; if( r < 9. ){ vec3 mu = normalize( cross( uMoonDir, vec3( 0., 1., 0. ) ) ), mw = cross( mu, uMoonDir ); vec2 mp = vec2( dot( d, mu ), dot( d, mw ) ) / R; vec4 mn = nz( mp * .11 + .3 ); float disc = smoothstep( 1., .965, r );
    #if DECO == 2
      vec3 mc = mix( uMoonC * .1, uNebA * .35, mn.r * .6 ); float cor = exp( -max( r - 1., 0. ) * 1.7 ) * ( .75 + .5 * nz( vec2( atan( mp.y, mp.x ) * .32, uTime * .006 ) ).g ), rim = smoothstep( .8, 1., r + dot( normalize( mp + 1e-4 ), vec2( -.55, .8 ) ) * .13 ) * disc; c = mix( c, mc, disc ); c += uMoonC * ( cor * .9 * ( 1. - disc ) + rim * 2.6 ) * mix( vec3( 1. ), vec3( .8, .6, 1. ), smoothstep( 1., 3., r ) );
    #else
      vec3 mc = uMoonC * ( 1.5 - .5 * smoothstep( .45, .75, mn.r ) - .2 * smoothstep( .4, .1, mn.b ) ) * ( .82 + .18 * sqrt( max( 0., 1. - r * r ) ) ); float mk = uNight * clear; c = mix( c, mc, disc * mk ); c += uMoonC * exp( -max( r - 1., 0. ) * .95 ) * .2 * mk * ( 1. - disc );
    #endif
  } }
  // 高空云团：两层蓬松细胞叠出团块，轮廓利落；朝阳一侧亮、腹部带冷影
  vec3 cSh = mix( mix( uCloudD, uSkyTop, .2 ), uDuskC * .62 + uSkyTop * .3, uDusk * .55 ), cLi = mix( uCloudL, uDuskC * 1.25 + .1, uDusk * ( .35 + .4 * sa ) ) + uSunC * s2 * s2 * s2 * .3 * clear * uDay; cLi = mix( cLi, cSh * 1.12, uGray * .62 );
  if( uCover > .01 && el > .03 ){ vec2 uv = d.xz / ( el + .22 ) * .092, w = uWind.xy * uTime * .0016, ld = normalize( ( uSunDir.y > .02 ? uSunDir.xz : uMoonDir.xz ) + 1e-4 ) * .022; vec4 a = nz( uv + w ); float th = .86 - uCover * .5;
    if( a.r > th - .15 ){ vec4 b = nz( uv * 2.6 + w * 1.7 + a.rg * .06 ); float e = ( .5 - nz( uv * 7.3 + w * 2.4 ).b ) * .1, pk = smoothstep( th - .15, th + .03, a.r ), n = a.r + ( ( .5 - b.b ) * .36 + e ) * pk, m = n - th;
    if( m > 0. ){ float n2 = nz( uv + w + ld ).r + ( ( .5 - nz( ( uv + ld ) * 2.6 + w * 1.7 + a.rg * .06 ).b ) * .36 + e ) * pk, lit = smoothstep( .05, .95, .56 + ( n - n2 ) * 3.2 - m * 2.1 ); vec3 cc = mix( cSh, cLi, lit ); float al = smoothstep( 0., .055, m ) * smoothstep( .03, .2, el ) * ( 1. - .55 * smoothstep( .985, .999, sd ) * uDay ); c = mix( c, mix( cc, c, .16 * ( 1. - lit ) ), al ); c += vec3( .8, .85, 1. ) * uFlash * al * a.r * .8; } } }
  // 天际积云堤：前后两排，云顶受光、云脚融进天色
  if( uBank > .01 && el < .62 && el > -.12 ){ float an = atan( d.z, d.x ) / 6.2831853; for( int i = 0; i < 2; i++ ){ float k = float( i ); vec2 hv = vec2( an * ( 5. - k * 2. ) + k * .37 + uTime * .00012 * ( 1. + k ), .21 + k * .43 ); float h = uRim + uBank * ( .02 + ( .3 + uRim * 2.8 - k * .1 ) * pow( LN( hv ).r, 1.7 ) ); if( el > h + .03 ) continue; vec2 pv = vec2( an * ( 9. + k * 4. ) + uTime * .00012 * ( 1. + k ) * 2.2, el * ( 1.6 + k * .7 ) + k * .4 ); float p1 = LN( pv ).b, s = el - h + p1 * .1;
    if( s < .03 ){ float p2 = LN( pv * 2.3 + .13 ).b; s += p2 * .034 - .02; float al = smoothstep( .006, -.006, s ) * ( 1. - .8 * smoothstep( .985, .999, sd ) * uDay ), lt = .62 - p1 * .34 - p2 * .1 + ( LN( pv + vec2( .012, .05 ) ).b - p1 ) * .8 + smoothstep( -.1, .0, s ) * .34; vec3 bc = mix( cSh, cLi, smoothstep( .12, .9, lt ) ); bc = mix( mix( uFogC, uSkyLow, .5 ), bc, smoothstep( uRim * .6 - .04, uRim + .1, el ) * ( .94 - .3 * ( 1. - k ) ) ); c = mix( c, bc, al ); } } }
#endif
  // 层叠远山：山脚隐入岚气
#if RIDGES > 0
  for( int i = 0; i < RIDGES; i++ ){ vec4 rp = uRP[i]; vec2 q = az * rp.y * .16 + float( i ) * .37; float a = nz( q ).r, b = nz( q * 3.1 ).r, e = nz( q * 9. ).g; float rd = mix( a * .7 + b * .3, ( 1. - abs( a * 2. - 1. ) ) * .62 + ( 1. - abs( b * 2. - 1. ) ) * .38, rp.z ); float h = rp.x * ( .22 + .78 * rd ) + ( e - .5 ) * .012 * rp.z; float al = smoothstep( .0016, -.0016, el - h ); if( al > 0. ){ float up = clamp( el / max( h, .01 ), 0., 1. ), sb = LN( q * 3.1 + vec2( el, -el ) * .9 ).r, side = LN( q * 3.1 + vec2( el, -el ) * .9 + vec2( .02, -.015 ) + az.yx * .006 ).r; vec3 m = uRidge[i] * uDeco * ( .86 + .5 * clamp( ( sb - side ) * 4. + .3, 0., 1. ) ) ; m = mix( m, uDuskC, uDusk * .3 * sa ); m = mix( uFogC, m, smoothstep( .0, .85, up ) * ( .62 + .14 * float( i ) ) * ( 1. - uGray * .4 ) ); c = mix( c, m, al ); } }
#endif
  c = mix( c, uFogC, uMist * smoothstep( .85, .02, el ) ); c = mix( c, mix( uFogC, uSkyLow * .82, .5 ), smoothstep( 0., -.5, el ) ); c += uFlash * vec3( .5, .55, .7 ) * ( .25 + .5 * e0 );
  c += ( hash2( gl_FragCoord.xy + fract( uTime ) ) - .5 ) / 255.;
  gl_FragColor = vec4( max( c, 0. ), 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DECO: Record<string, number> = { swirl: 1, eclipse: 2, flesh: 3, halo: 4 };

export class Sky {
  sun = new THREE.DirectionalLight('#fff', 2); hemi = new THREE.HemisphereLight('#fff', '#555', 1); fog = makeFog(); dome: THREE.Mesh; private mat: THREE.ShaderMaterial; private u; private cl = { value: new THREE.Color() }; private cd = { value: new THREE.Color() }; private deco = { value: new THREE.Color() }; private box = 44;
  sunDir = new THREE.Vector3(0.4, 0.8, 0.3); moonDir = new THREE.Vector3(); daylight = 1; cur: Air = air(); private to: Air = AIR.clear; private flashK = 0; private flashC = new THREE.Color('#dfe8ff'); private storm = 3; private ready = false;
  /** 昏暗/雾锁词缀 */ dim = 1; thick = 1; /** 秘境房间不过几十米，雾天不能淹到脚边 */ private indoor: boolean; private lk: Look; /** 影子浓淡 */ shadeK = 1; private lift = NaN;
  private C = { top: new THREE.Color(), low: new THREE.Color(), fog: new THREE.Color(), a: new THREE.Color(), b: new THREE.Color() }; private th: { [k: string]: THREE.Color };
  constructor(private scene: THREE.Scene, private def: WorldDef, private art: Art, private uni: Uni) {
    this.indoor = /^(ruins|mirage|maw)$/.test(def.terrain.style); const lk = this.lk = LOOK[def.id] ?? LOOK.verdant, t = def.theme, s = art.sky, v = (x: unknown) => ({ value: x }), ridge = [...s.ridge]; while (ridge.length < 3) ridge.push(['#000', 0, 1, 0]);
    this.th = { dTop: col(lk.sky[0]), dLow: col(lk.sky[1]), uTop: col(lk.dusk[0]), uFog: col(lk.dusk[1]), glow: col(lk.glow[0]), nTop: col(t.night.top), nLow: col(t.night.horizon), fog: col(lk.sky[2]), sun: col(lk.sun[0]), amb: col(lk.amb[0]), nAmb: col(s.night[0]), moon: col(s.night[2]), dusk: col(s.dusk), bounce: col(art.ground.grass[0]).lerp(col(art.ground.grass[2]), 0.4), cl: col(s.cloud[1]), cd: col(s.cloud[2]) };
    this.u = { ...uni, uMoonDir: v(this.moonDir), uSunC: v(col(s.sun[0])), uMoonC: v(col(s.moon[0])), uCloudL: this.cl, uCloudD: this.cd, uNebA: v(col(s.nebula[0])), uNebB: v(col(s.nebula[1])), uDuskC: v(unTone(col(s.dusk))), uDeco: this.deco, uRidge: v(ridge.map(r => col(r[0]))), uRP: v(ridge.map(r => new THREE.Vector4(r[1] * (RIMMED[def.id] ? 1.9 : 1), r[2], r[3], 0))), uCover: v(s.cloud[0]), uBank: v(s.bank), uStar: v(s.stars), uAur: v(0), uNebK: v(s.nebula[2]), uSunS: v(s.sun[1]), uMoonS: v(s.moon[1]), uGray: v(0), uMist: v(0), uRim: v(RIMMED[def.id] ? 0.13 : 0) };
    this.mat = new THREE.ShaderMaterial({ defines: { DECO: DECO[s.deco] ?? 0, RIDGES: s.ridge.length }, uniforms: this.u as never, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1. ); gl_Position = p.xyww; }', fragmentShader: FRAG });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = 5; this.dome.matrixAutoUpdate = false; // 不透明队列末尾绘制，借深度剔除省填充
    const sh = this.sun.shadow; sh.bias = -0.0008; sh.normalBias = 0.1; /* 冰柱这类与日光几乎平行的面，偏移小了会起一层麻点 */ sh.radius = 1.6; scene.add(this.sun, this.sun.target, this.hemi, this.dome); scene.fog = this.fog;
  }
  quality(q: 'low' | 'mid' | 'high') { this.sun.castShadow = q !== 'low'; this.box = q === 'high' ? 62 : 44; const s = this.sun.shadow, c = s.camera, n = q === 'high' ? 3072 : 2048; if (s.mapSize.x !== n) { s.mapSize.set(n, n); s.map?.dispose(); s.map = null; } c.left = c.bottom = -this.box; c.right = c.top = this.box; c.near = 1; c.far = 260; c.updateProjectionMatrix(); }
  weather(w: WeatherId, instant = false) { this.to = AIR[w] ?? AIR.clear; if (instant) this.cur = { ...this.to, tint: this.to.tint.clone() }; }
  flash(color: string, power: number) { this.flashC.set(color); this.flashK = Math.min(2, Math.max(this.flashK, power)); }
  /** t=0..1（0.25 日出 0.5 正午 0.75 日落） */
  update(dt: number, t: number, w: WeatherId, focus: THREE.Vector3) {
    const U = this.uni, S = this.art.sky, K = this.lk, c = this.cur, q = this.to, k = this.ready ? 1 - Math.exp(-dt * 0.7) : 1, T = this.th, C = this.C; for (const p of ['fog', 'light', 'gray', 'cloud', 'wind', 'wet', 'aurora', 'tintK'] as const) c[p] = lerp(c[p], q[p], k); c.snow = lerp(c.snow, q.snow, this.ready ? 1 - Math.exp(-dt * 0.12) : 1); c.tint.lerp(q.tint, k); this.ready = true;
    const a = (t - 0.25) * Math.PI * 2, el = Math.sin(a); this.sunDir.set(Math.cos(a) * 0.93, el, 0.58).normalize(); this.moonDir.set(-Math.cos(a) * 0.8, Math.max(0.05, -el * 0.95 + 0.2), -0.52).normalize(); if (S.deco === 'eclipse') this.moonDir.set(Math.sin(t * 6.28) * 0.35 - 0.2, 0.44, -0.86).normalize();
    const raw = smooth(-0.14, 0.24, el), d = lerp(S.day[0], S.day[1], raw), night = 1 - smooth(-0.02, 0.34, el + (S.day[0] > 0.4 ? 0.3 : 0)) * (S.day[1] > 0.5 ? 1 : 0.15), dusk = Math.exp(-((el - 0.03) ** 2) / 0.019) * (S.sun[1] > 0 ? 1 : 0.3) * (1 - c.gray * 0.7); this.daylight = raw;
    const wash = (x: THREE.Color, l = 1) => { const m = x.r * 0.3 + x.g * 0.5 + x.b * 0.2, g = c.gray; x.setRGB(lerp(x.r, m, g), lerp(x.g, m * 1.02, g), lerp(x.b, m * 1.08, g)); if (c.tintK > 0) { const b = Math.max(m, 0.06) * 1.25; x.lerp(tmp.copy(c.tint).multiplyScalar(b / Math.max(0.2, c.tint.g)), c.tintK * 0.8); } return x.multiplyScalar(l); };
    const dl = lerp(1, c.light, 0.75) * lerp(0.35, 1, this.dim); C.top.copy(T.nTop).multiplyScalar(1.5).lerp(T.dTop, d).lerp(T.uTop, dusk * 0.6); C.low.copy(T.nLow).lerp(T.dLow, d).lerp(T.dusk, dusk * 0.55); C.fog.copy(T.nLow).multiplyScalar(0.92).lerp(T.fog, d).lerp(T.uFog, dusk * 0.6);
    unTone(wash(C.top, dl), U.uSkyTop.value); unTone(wash(C.low, dl), U.uSkyLow.value); unTone(wash(C.fog, dl), U.uFogC.value); this.fog.color.copy(U.uFogC.value);
    const F = this.def.theme.fog, fk = (this.indoor ? 0.42 + 0.58 * c.fog : c.fog) * this.thick * this.art.fogK, clr = smooth(0.3, 0.95, fk / this.art.fogK); this.fog.near = Math.max(4, F.near * fk * Math.min(1, 0.3 + c.fog * 0.7) * lerp(1, K.far[0], clr)); this.fog.far = Math.max(38, F.far * fk * lerp(1, K.far[1], clr)); U.uFogR.value.set(this.fog.near, this.fog.far);
    // 空气：岚气清晨与雨后更浓；雾天、沙暴里高处也一样看不清
    this.lift = Number.isNaN(this.lift) || Math.abs(focus.y - this.lift) > 25 ? focus.y : lerp(this.lift, focus.y, 1 - Math.exp(-dt * 0.8)); const P = LUX.srFogP.value, morn = Math.exp(-((t - 0.27) ** 2) / 0.004); P.set(this.lift - 2, K.up[1], lerp(1, K.up[0], clr), K.mist * lerp(0.55, 1, clr) * (0.7 + 0.5 * morn + 0.35 * c.wet));
    LUX.srFogT.value.copy(U.uSkyLow.value).lerp(U.uSkyTop.value, 0.4); C.a.copy(T.glow).lerp(T.dusk, dusk * 0.72); unTone(wash(C.a, dl * lerp(0.3, 1, Math.max(d, dusk))), LUX.srFogS.value);
    // 主光：日月交替时在地平线附近压暗换向
    const sI = smooth(-0.05, 0.13, el) * (S.sun[1] > 0 ? 1 : 0), mI = smooth(-0.05, -0.2, el) * (S.sun[1] > 0 ? 1 : 0) + (S.sun[1] > 0 ? 0 : 1), useSun = sI > mI, dir = useSun ? this.sunDir : this.moonDir, I = (useSun ? K.sun[1] * sI * (1.3 - 0.3 * smooth(0.2, 0.62, el)) * (S.day[1] < 0.5 ? 0.6 : 1) : S.night[3] * (K.night?.[0] ?? 1.3) * mI) * c.light * lerp(0.3, 1, this.dim) * (1 - 0.3 * c.snow);
    if (S.sun[1] <= 0 && S.deco === 'flesh') dir.set(0.25, 0.9, 0.2).normalize(); C.a.copy(useSun ? T.sun : T.moon); if (useSun) C.a.lerp(T.dusk, dusk * 0.55); if (S.pale) C.a.lerp(tmp.set('#fff'), S.pale); C.a.lerp(tmp.set('#f2f6ff'), c.snow * 0.6); this.sun.color.copy(C.a); this.sun.intensity = I * (S.gain ?? 1); this.shadeK = clamp(1 - c.gray * 0.95 - c.cloud * 0.35, 0.12, 0.94); this.sun.shadow.intensity = Math.min(1, this.shadeK + 0.05); const y = Math.max(0.3, dir.y), n = Math.hypot(dir.x, y, dir.z);
    // 阴影相机按纹素对齐，避免移动时边缘抖动
    const dx = dir.x / n, dy = y / n, dz = dir.z / n, tx = this.box * 2 / this.sun.shadow.mapSize.x; ld.set(dx, dy, dz); rx.set(0, 1, 0).cross(ld).normalize(); uy.copy(ld).cross(rx); const px = Math.round(focus.dot(rx) / tx) * tx, py = Math.round(focus.dot(uy) / tx) * tx, pz = focus.dot(ld); this.sun.target.position.copy(rx).multiplyScalar(px).addScaledVector(uy, py).addScaledVector(ld, pz); this.sun.position.copy(this.sun.target.position).addScaledVector(ld, 130);
    const fl = this.flashK; this.flashK = Math.max(0, fl - dt * 4.5) * (Math.sin(performance.now() * 0.05) > -0.6 ? 1 : 0.55); C.b.copy(T.nAmb).lerp(T.amb, d).lerp(T.uFog, dusk * 0.34); const hI = lerp(S.night[1] * (K.night?.[1] ?? 0.84), K.amb[1], d) * lerp(1, c.light, 0.45) * lerp(0.42, 1, this.dim) * (S.gain ?? 1); this.hemi.color.copy(C.b).lerp(tmp.set('#fff'), 0.18 * d + (S.pale ?? 0) * 0.6); this.hemi.groundColor.copy(T.bounce).multiplyScalar(1.05).lerp(C.b, 0.5); this.hemi.intensity = hI;
    if (fl > 0.01) { this.hemi.color.lerp(this.flashC, Math.min(0.8, fl)); this.hemi.intensity += fl * 2.4; } U.uFlash.value = fl;
    const A = LUX.srSun.value, sg = S.sun[1] > 0 && el > -0.12; ld2.copy(sg ? this.sunDir : this.moonDir); A.set(ld2.x, Math.max(ld2.y, 0.02), ld2.z, clamp((sg ? K.glow[1] * d + 0.6 * dusk : 0.25 * night) * (1 - c.gray * 0.85), 0, 0.9));
    U.uSunDir.value.copy(useSun || S.sun[1] > 0 ? this.sunDir : this.moonDir); U.uSunCol.value.copy(C.a).multiplyScalar(I / Math.PI); U.uAmb.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity / Math.PI); U.uLit.value.copy(U.uSunCol.value).multiplyScalar(0.55 + 0.4 * dy).add(U.uAmb.value);
    U.uNight.value = night; U.uDay.value = d; U.uDusk.value = dusk; U.uWet.value = c.wet; U.uSnow.value = c.snow; U.uCloud.value = clamp(S.cloud[0] * 0.75, 0, 0.42) * (0.35 + 0.65 * d) * (1 - c.gray * 0.7); const W = U.uWind.value; W.z = c.wind; W.w += dt * (0.6 + c.wind * 0.55);
    const u = this.u; u.uCover.value = clamp(S.cloud[0] + c.cloud, 0, 1); u.uMist.value = this.art.sp === 3 || this.art.sp === 4 ? 0.15 : 0.96 * (1 - smooth(60, 210, this.fog.far)); u.uGray.value = clamp(c.gray + c.cloud * 0.35, 0, 1); u.uAur.value = Math.min(1.4, S.aurora * 0.55 + c.aurora); const cl = lerp(0.2, 1, d) * lerp(1, c.light, 0.8); this.cl.value.copy(T.cl).multiplyScalar(cl * 1.04).lerp(tmp.copy(C.low).lerp(T.moon, 0.16), 0.85 * (1 - d)); wash(this.cl.value); this.cd.value.copy(T.cd).multiplyScalar(cl).lerp(C.top, 0.8 * (1 - d)); wash(this.cd.value); unTone(this.cl.value, this.cl.value); unTone(this.cd.value, this.cd.value);
    this.deco.value.copy(C.b).lerp(tmp.set('#fff'), d).multiplyScalar(lerp(0.42, 1, d) * lerp(1, c.light, 0.6));
    if (w === 'storm' && (this.storm -= dt) < 0) { this.storm = 4 + Math.random() * 9; this.flash('#dfe6ff', 0.7 + Math.random() * 0.6); }
  }
  dispose() { this.scene.remove(this.sun, this.sun.target, this.hemi, this.dome); this.sun.shadow.map?.dispose(); this.sun.dispose(); this.hemi.dispose(); this.dome.geometry.dispose(); retire(this.mat); if (this.scene.fog === this.fog) this.scene.fog = null; }
}
const tmp = new THREE.Color(), ld2 = new THREE.Vector3(), ld = new THREE.Vector3(), rx = new THREE.Vector3(), uy = new THREE.Vector3();
