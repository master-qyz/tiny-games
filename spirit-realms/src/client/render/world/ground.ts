/**
 * 地形网格：64m 细块 + 共享顶点的 4 级 LOD + 裙边，远处换成 128m 一片的粗片（8m 一格）。浮岛的岛缘切在有向距离场的零线上，远近各级同一条断口；
 * 岛缘以下的岩壁、岛底在 isle.ts。细块只在走近时才建、走远即拆，扩岛之后显存与每帧三角数都不随图面增长。
 */
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../../shared/math';
import type { WorldTheme } from '../../../shared/types';
import type { Art } from './art';
import { BI, BIOMES, type Field } from './field';
import { groundTexture } from './paint';
import { CLOUD_GLSL, NOISE_GLSL, type Uni, col, enc, hook, sampleNoise, retire } from './shared';

const CS = 64, V = CS + 1, LODS = [1, 2, 4, 8], DIST = { low: [14, 60, 110], mid: [44, 110, 170], high: [110, 200, 280] };
type RGB = [number, number, number];
const rgb = (s: string): RGB => { const c = col(s); return [c.r, c.g, c.b]; };

/** 地表基色（线性），地形与植被共用；g=[r,g,b] 写入 out，返回 path 权重 */
export class GroundColor {
  private tri: (RGB[] | null)[]; private top: [RGB, RGB]; out: RGB = [0, 0, 0]; path = 0; rock = 0; spec = 0; /** 草、沙雪、林下 三种覆盖 0..1 */ turf = 0; sand = 0; wood = 0;
  constructor(private f: Field, private art: Art) { this.tri = BIOMES.map(b => { const t = art.ground[b] ?? (b === 'path' || b === 'water' || b === 'lava' || b === 'swamp' || b === 'crystal' || b === 'metal' ? null : art.ground.grass); return t ? t.map(rgb) : null; }); this.top = [rgb(art.top[0]), rgb(art.top[1])]; }
  private static readonly TAP = [[0, 0, 2], [2, 0.6, 1], [-0.6, 2, 1], [-2, -0.6, 1], [0.6, -2, 1]];
  sample(x: number, z: number, h: number, slope: number) {
    const f = this.f, o = this.out, w0 = sampleNoise(x / 37, z / 37, 0) - 0.5, w1 = sampleNoise(x / 37 + 0.4, z / 37, 0) - 0.5, a = sampleNoise(x / 210, z / 210, 0), b = sampleNoise(x / 74 + 0.2, z / 74, 1); let r = 0, g = 0, bl = 0, n = 0, path = 0, spec = 0, all = 0, tf = 0, sd = 0, wd = 0;
    const lt = smooth(0.52, 0.85, a * 0.6 + b * 0.4), dk = smooth(0.48, 0.15, a * 0.6 + b * 0.4), S = this.art.sp, dune = this.art.gk[1] >= 1;
    for (const [dx, dz, w] of GroundColor.TAP) {
      const bi = f.biome(x + dx + w0 * 3, z + dz + w1 * 3); all += w; if (bi === BI.path) { path += w; continue; } if (S === 2 ? bi === BI.metal : S === 1 || S === 5 ? bi === BI.crystal : S === 6 || S === 4 ? bi === BI.swamp : S === 3 && bi === BI.rock) spec += w; if (bi === BI.grass) tf += w; else if (bi === BI.forest) { tf += w; wd += w; } else if (bi === BI.sand || bi === BI.snow) sd += w; else if (bi === BI.rock && dune) sd += w * 0.9; /* 沙海、雪原的平地岩面也铺着沙雪 */
      const t = this.tri[bi]; if (!t) continue; const m = t[0], L = t[1], D = t[2]; r += w * (m[0] + (L[0] - m[0]) * lt + (D[0] - m[0]) * dk); g += w * (m[1] + (L[1] - m[1]) * lt + (D[1] - m[1]) * dk); bl += w * (m[2] + (L[2] - m[2]) * lt + (D[2] - m[2]) * dk); n += w;
    }
    if (n) { o[0] = r / n; o[1] = g / n; o[2] = bl / n; } else { const m = this.tri[BI.grass]![0]; o[0] = m[0]; o[1] = m[1]; o[2] = m[2]; }
    this.path = path / all; this.spec = spec / all; const ln = n || 1; this.turf = tf / ln; this.sand = sd / ln; this.wood = wd / all; this.rock = smooth(0.5, 1.0, slope); const T = this.art.top, k = smooth(T[2], T[3], h + w0 * 12) * T[4]; if (k > 0) for (let i = 0; i < 3; i++) o[i] = lerp(o[i], lerp(this.top[0][i], this.top[1][i], k), k * 0.85);
  }
}

/** 草甸的大块明暗：地面与草叶共用，草根才能与地面同色。g 地表色，n 为 P*.041 处的噪声 */
export const MEADOW_GLSL = `
uniform vec3 uDabL, uDabD; uniform vec4 uGP;
vec3 srMeadow( vec3 g, vec4 n ){ float m = n.r * .62 + n.g * .38; g = mix( g, g * uDabL, smoothstep( .5, .74, m ) * uGP.x ); return mix( g, g * uDabD * .86, smoothstep( .47, .24, m ) * uGP.x ); }
`;
/** 笔触乘色：最亮通道归到 1.14，只改色相不改明度 */
export const dabUniforms = (art: Art) => { const f = (s: string) => { const c = col(s), m = Math.max(c.r, c.g, c.b); return { value: c.multiplyScalar(1.14 / m) }; }; return { uDabL: f(art.dab[0]), uDabD: f(art.dab[1]), uGP: { value: new THREE.Vector4(art.dabK, art.strata, art.top[4], 0) } }; };
const FRAG_PARS = `
#define SR_FOGK mix( 1., mix( 1., .6, smoothstep( 6., 72., vW.y ) ), smoothstep( 90., 220., fogFar ) ) // 岚气沉于山脚，峰顶清朗
varying vec3 vW; varying vec3 vWN; varying vec4 vAux; varying vec3 vCov;
uniform sampler2D uPaint; uniform vec3 uCliffA, uCliffB, uTopA, uTopB, uPathA, uPathB, uSpecA, uSpecB, uGlowC, uFogC, uSkyTop, uLit, uAmb, uGK, uLeafA, uLeafB; uniform vec2 uTopY; uniform float uWaterY, uWet, uSnow, uNight, uDay; vec3 srEmit; float srWet;
${NOISE_GLSL}${CLOUD_GLSL}${MEADOW_GLSL}`;
/**
 * 取样都放在分支外的只有 5 次（两级噪声、两级笔触、一次大尺度笔触），崖壁、特殊地表、水岸的取样都关在各自的分支里：
 * 分支按插值权重开合，权重趋零处才关，所以分支边缘的导数误差看不出来。
 */
const FRAG_COLOR = `
#define RIPPLE .5
  vec2 P = vW.xz; float dist = length( vViewPosition ), rk = 0., nr = smoothstep( 52., 9., dist ), md = smoothstep( 130., 30., dist ); vec3 WN = normalize( vWN ); float sl = 1. - WN.y;
  vec4 n1 = nz( P * .041 ), n2 = nz( P * .19 ), n0 = vec4( .5 ); srEmit = vec3( 0. ); srWet = 0.;
  vec4 t1 = texture2D( uPaint, P * .24 + n1.rg * .06 ), t2 = texture2D( uPaint, mat2( .8, .6, -.6, .8 ) * P * .067 );
  float cv = vCov.x * uGK.x, sd = vCov.y * uGK.y, bare = clamp( 1. - cv - sd * .6, 0., 1. ), wy = vW.y - uWaterY;
  vec3 g = vColor.rgb * vColor.rgb; g = mix( srMeadow( g, n1 ), g * ( .93 + .14 * n1.r ), .72 * sd ); /* 沙雪上不铺草甸的大块染色 */
  // 草：近处一根根草笔，稍远并成草团；根沉尖亮，亮处偏暖
  float st = ( t1.r - .47 ) * nr * 1.2 + ( t2.r - .47 ) * .85 * md; g *= 1. + st * cv * vec3( .78, .66, .5 ); g *= 1. - .1 * cv * nr;
  // 沙、雪：顺风的细纹与软软的起伏；裸土石：横扫的泥色笔触
  float db = ( t2.g - .5 ) * md + ( t1.g - .5 ) * .7 * nr; g *= 1. + db * ( .42 * bare + .1 * sd );
  if( sd > .02 && md > .01 ){ // 风纹：脊顶受光、背风面沉影；近处细浪，远处只剩沙垄雪垄
    vec3 lee = mix( vec3( .8, .66, .56 ), vec3( .74, .86, 1.02 ), step( g.r, g.b ) ); float a1 = dot( P, vec2( .62, .4 ) ) + n1.r * 3.4 + n1.g * 1.4, a2 = a1 * 4.3 + n2.r * 2.2, w1 = sin( a1 ) + .28 * sin( a1 * 2. + .7 ), w2 = sin( a2 ) + .3 * sin( a2 * 2. + .6 );
    float k1 = sd * md * smoothstep( .24, .52, n1.b ), k2 = sd * nr * smoothstep( .3, .6, n2.b * .5 + n1.g * .5 ); g *= mix( vec3( 1. ), lee, smoothstep( .15, -.95, w1 ) * k1 * .55 + smoothstep( .1, -.9, w2 ) * k2 * .3 ); g *= 1. + smoothstep( .55, 1.15, w1 ) * k1 * .13 + smoothstep( .6, 1.2, w2 ) * k2 * .12;
    // 脚边的细沙纹：半米一道，脊亮沟暗；按屏幕上的疏密自行淡出，远处不闪
    float a3 = dot( P, vec2( .62, .4 ) ) * 15. + n1.r * 15. + n2.r * 5., k3 = sd * smoothstep( 2.3, .8, fwidth( a3 ) );
    if( k3 > .02 ){ float w3 = sin( a3 + .55 * sin( a3 + .8 ) ); k3 *= smoothstep( .22, .42, n1.g * .6 + n2.b * .4 ); g *= mix( vec3( 1. ), lee, smoothstep( .1, -.75, w3 ) * k3 * RIPPLE ) * ( 1. + smoothstep( .5, .95, w3 ) * k3 * .11 ); }
    float pb = smoothstep( .24, .38, t1.b ) * nr * sd * smoothstep( .5, .62, n2.g );
#if SP == 1
    { vec2 sq = P * 9.; float sh = hash2( floor( sq ) ); srEmit += vec3( .8, .92, 1. ) * step( .982, sh ) * smoothstep( .34, .1, length( fract( sq ) - .5 ) ) * nr * ( .5 + .5 * sin( uTime * 2.2 + sh * 900. + dot( vViewPosition.xy, vec2( 1.3, .9 ) ) ) ) * .5 * sd; } g = mix( g, vec3( .72, .82, .98 ) * ( .34 + .75 * t1.b ), pb * .7 );
#else
    g = mix( g, uPathB * ( .24 + .95 * t1.b ), pb * .85 );
#endif
  }
  // 落叶：林下多，草地零星
  float lf = smoothstep( .2, .34, t1.a ) * nr * uGK.z * smoothstep( .62 - .5 * vCov.z, .8 - .5 * vCov.z, n2.g ); g = mix( g, mix( uLeafA, uLeafB, step( .66, t1.a ) ) * ( .5 + .65 * t1.a ), lf * .85 );
  vec3 c = g;
  // 崖壁：错落的岩层 + 斧劈皴，高处转石绿石青，缓处积草
  if( vAux.x > .1 ){
    n0 = nz( P * .0075 ); rk = smoothstep( .34, .6, vAux.x + ( n1.g - .5 ) * .5 + ( n2.r - .5 ) * .24 ); vec2 an = abs( WN.xz ); float wz = smoothstep( .42, .58, an.y / ( an.x + an.y + 1e-4 ) );
    vec2 ux = vec2( vW.z, vW.y ), uz = vec2( vW.x, vW.y ); vec4 k1 = mix( nz( ux * vec2( .021, .034 ) + n0.r * .1 ), nz( uz * vec2( .021, .034 ) + n0.r * .1 ), wz ), k2 = mix( nz( ux * vec2( .075, .06 ) ), nz( uz * vec2( .075, .06 ) ), wz ); vec4 k3 = mix( texture2D( uPaint, ux * vec2( .1, .13 ) ), texture2D( uPaint, uz * vec2( .1, .13 ) ), wz ); k3 = mix( k3, t1 * .55 + t2 * .45, smoothstep( .62, .86, WN.y ) ); k3 = mix( vec4( .47, .5, .5, .5 ), k3, .3 + .7 * md ); /* 远山只留大块皴染，不留一片细划痕 */
    float ly = vW.y * mix( .1, .27, uGP.y ) + n0.r * 2.4 + ( k1.r - .5 ) * 1.5 + ( n1.g - .5 ) * .5, fl = fract( ly ), tone = hash1( floor( ly ) * 7.3 + 1.7 ), sk = mix( .3, 1., uGP.y );
    vec3 rc = mix( uCliffA, uCliffB, clamp( .12 + tone * .5 * sk + k1.g * .42 + ( k3.g - .5 ) * .7 + ( k2.r - .5 ) * .3, 0., 1. ) );
    rc *= 1. - .36 * sk * smoothstep( .2, .0, fl ) + .14 * sk * smoothstep( .74, .96, fl ); rc *= 1. - .34 * smoothstep( .1, .0, k2.a ) * smoothstep( .3, .6, k1.b ) - .3 * smoothstep( .06, .0, k1.a ); rc *= .9 + .24 * k2.g;
#if SP == 4
    { float fo = k1.b, ve = smoothstep( .1, .0, k2.a ); rc = mix( uCliffB * 1.05, uCliffA, smoothstep( .1, .85, fo ) ) * ( .84 + .32 * k3.g ); rc = mix( rc, uSpecA * .8, ve * .5 ); srEmit += uSpecA * ve * .07 * rk * ( .6 + .4 * sin( uTime * 1.6 + n0.r * 18. ) ); }
#endif
    float ty = smoothstep( uTopY.x, uTopY.y, vW.y + ( n0.r - .5 ) * 22. ) * uGP.z; rc = mix( rc, mix( uTopA, uTopB, ty ) * ( .5 + .55 * k1.g + .3 * k3.g ) * ( 1. - .25 * sk * smoothstep( .2, .0, fl ) ), ty );
    float moss = smoothstep( .5, .82, WN.y + ( SP == 1 ? ( k3.g - .5 ) * .16 + ( k1.g - .5 ) * .5 : ( k3.g - .5 ) * .5 + ( n2.g - .5 ) * .4 ) ) * ( 1. - ty * .5 ); rc = mix( rc, g * .92, moss * .75 );
    c = mix( g * ( 1. - .24 * smoothstep( .14, .4, vAux.x ) * ( 1. - rk ) ), rc, rk );
  }
  // 小径：草叶压着路边，路心踩得发白，边缘散落碎石
  float pr = vColor.a + ( n2.r - .5 ) * .36 + ( n1.g - .5 ) * .2 + ( .45 - t1.r ) * .42 * nr * cv, th = 0., gap = 0.;
#if SP == 3 || SP == 2
  vec2 tp = P / ( SP == 2 ? 2.6 : 1.7 ); tp.x += step( 1., mod( tp.y, 2. ) ) * .5; th = hash2( floor( tp ) ); pr = mix( pr, vColor.a + ( n1.g - .5 ) * .2, .7 ) + ( th - .5 ) * .34 * smoothstep( .05, .3, pr ); // 石板路沿着板缝缺角，不是一抹糊边
  float pw = smoothstep( .455, .475, pr ) * ( 1. - rk );
#else
  float pw = smoothstep( .42, .51, pr ) * ( 1. - rk );
#endif
  if( pr > .15 ){
    vec3 pc = mix( uPathB, uPathA, smoothstep( .1, .9, n1.r * .4 + t2.g * .75 - .06 ) ); c = mix( c, c * vec3( 1.12, 1.03, .8 ), smoothstep( .15, .42, pr ) * ( 1. - pw ) * .75 * cv );
#if SP == 3 || SP == 2
    vec2 tf = abs( fract( tp ) - .5 ); float e = max( tf.x, tf.y ) + ( n2.g - .5 ) * .05 + ( t1.g - .5 ) * .03; gap = smoothstep( .452, .482, e );
    pc *= .84 + .3 * th + ( t1.g - .5 ) * .4 * nr; pc *= 1. + .16 * smoothstep( .4, .44, e ) * ( 1. - gap ); pc = mix( pc, mix( pc * .5, g * .7, .5 * cv * step( .5, n1.r ) ), gap );
#else
#if SP == 1
    // 踩实的雪路：底色匀净，路边堆着翻起的雪沿，路面留着深深浅浅的脚窝
    pc *= .97 + ( t1.g - .5 ) * .12 * nr; float rl = smoothstep( .42, .5, pr ) * smoothstep( .64, .54, pr ); pc = mix( pc, vec3( .93, .97, 1. ), rl * .8 ); pc *= mix( vec3( 1. ), vec3( .72, .82, .98 ), smoothstep( .56, .64, pr ) * smoothstep( .78, .66, pr ) * .5 );
    float fk = nr * smoothstep( .6, .75, pr ); if( fk > .02 ){ vec2 fq = P * 2.7 + n1.rg * 2.; float fh = hash2( floor( fq ) ); vec2 fj = fract( fh * vec2( 13.7, 31.3 ) ) - .5, fd = normalize( fj + 1e-3 ), fo = fract( fq ) - .5 - fj.yx * .26; fo = vec2( fo.x * fd.x - fo.y * fd.y, fo.x * fd.y + fo.y * fd.x ); float fl = length( fo * vec2( 1.9, 1. ) ); fk *= step( .3, fract( fh * 7.7 ) ); pc *= mix( vec3( 1. ), vec3( .74, .84, 1. ), smoothstep( .34, .2, fl ) * fk * .5 ); pc *= 1. + smoothstep( .29, .34, fl ) * smoothstep( .44, .36, fl ) * fk * .07; }
#else
    pc *= .93 + .16 * smoothstep( .55, 1., pr ) + ( t1.g - .5 ) * .36 * nr; pc *= 1. - .34 * smoothstep( .66, .44, pr ) * ( .4 + .6 * cv );
    pc *= mix( 1.07, .86, smoothstep( .3, .66, n1.g * .7 + n1.b * .3 ) ); pc *= 1. - .3 * smoothstep( .055, .0, n2.a + ( t1.g - .5 ) * .05 ) * nr * smoothstep( .46, .6, n1.r ) * ( 1. - vCov.y ); // 走得多的地方发白，低洼处潮润；硬地上几道干裂
#endif
    float pe = smoothstep( .22, .36, t1.b ) * nr * smoothstep( .34, .5, n2.g + smoothstep( .9, .6, pr ) * .2 ); pc = mix( pc, mix( uPathA, vec3( dot( uPathA, vec3( .33 ) ) ), .45 ) * ( .26 + .98 * t1.b ), pe * .92 );
#endif
    pc = mix( pc, g * .9, vCov.y * ( SP == 1 ? .1 : .14 ) + vCov.y * smoothstep( .52, .6, n2.g * .55 + t2.g * .5 ) * ( SP == 1 ? .12 : .5 ) ); c *= 1. + .1 * vCov.y * smoothstep( .3, .4, pr ) * ( 1. - pw ); c = mix( c, pc, pw );
  }
  // 各界特殊地表
  float sw = smoothstep( .35, .62, vAux.y + ( n2.r - .5 ) * .3 ) * ( 1. - rk ) * ( 1. - pw );
#if SP == 1
  if( sw > .003 ){ vec4 q = nz( P * .03 ), q2 = nz( P * .085 + q.rg * .05 ); vec3 ic = mix( uSpecB, uSpecA, smoothstep( .2, .8, q.r ) ); float ck = smoothstep( .07, .0, q.a ) + smoothstep( .05, .0, q2.a ) * .5; ic = mix( ic, vec3( .95, .99, 1. ), clamp( ck, 0., 1. ) * .6 + smoothstep( .62, .8, n1.r ) * .5 );
    vec3 vd = normalize( cameraPosition - vW ); float fr = pow( 1. - clamp( vd.y, 0., 1. ), 3. ); ic = mix( ic, mix( uFogC, uSkyTop, .35 ), fr * .55 ); c = mix( c, ic, sw ); }
#elif SP == 2
  if( sw > .003 ){ vec2 q = P / 4.; vec2 qf = abs( fract( q ) - .5 ); float h = hash2( floor( q ) ), mq = max( qf.x, qf.y ), sm = smoothstep( .47, .488, mq ), rv = smoothstep( .05, .035, length( qf - .42 ) ); vec3 mc = mix( c, uSpecB, .2 + .3 * step( .66, h ) ); mc *= .86 + .28 * h + ( t2.g - .5 ) * .3; mc *= 1. + .2 * smoothstep( .44, .47, mq ); mc = mix( mc, mc * .45, sm ); mc = mix( mc, uSpecA, rv * .7 );
    float ring = abs( length( ( fract( P / 48. + .5 ) - .5 ) * 48. ) - 9.5 ); float inl = smoothstep( .34, .22, ring ) + smoothstep( .14, .07, abs( ring - .7 ) ); mc = mix( mc, uSpecA, inl * .85 ); srEmit += uGlowC * inl * uNight * .28 * sw * ( .6 + .4 * sin( uTime * 1.3 + atan( P.x, P.y ) * 3. ) ); c = mix( c, mc, sw ); }
#elif SP == 3
  if( sw > .003 ){ vec2 tp = P / 1.7; tp.x += step( 1., mod( tp.y, 2. ) ) * .5; vec2 tf = abs( fract( tp ) - .5 ); float e = max( tf.x, tf.y ) + ( n2.g - .5 ) * .06, gp = smoothstep( .45, .482, e ); vec3 tc = c * ( .8 + .34 * hash2( floor( tp ) ) ) * ( 1. + .14 * smoothstep( .4, .44, e ) ) * mix( 1., .56, gp ); tc = mix( tc, g * .8, gp * smoothstep( .45, .7, n1.g ) * .5 ); c = mix( c, tc, sw ); }
#elif SP == 4
  { float v = smoothstep( .09, .0, nz( P * .028 + n1.rg * .06 ).a ) , v2 = smoothstep( .1, .0, nz( P * .09 + n2.rg * .03 ).a ); float pulse = .55 + .45 * sin( uTime * 1.6 + n1.b * 18. ); c = mix( c, uSpecB, ( v * .5 + v2 * .22 ) * ( 1. - pw * .6 ) ); srEmit += uSpecA * v * .1 * pulse; c *= .9 + .2 * smoothstep( .1, .5, nz( P * .16 ).b ); }
#elif SP == 5
  if( sw > .003 ){ vec4 q = nz( P * .05 ); float fa = q.b, ed = smoothstep( .1, .0, q.a ); vec3 k = mix( uSpecB, uSpecA, smoothstep( .2, .8, fa * .6 + n1.r * .4 ) ); c = mix( c, mix( c, k, .55 ) * ( .8 + .5 * fa ), sw ); srEmit += mix( uSpecA, uSpecB, n1.b ) * ed * sw * ( .3 + .3 * uNight ) * ( .6 + .4 * sin( uTime * 1.1 + n1.g * 20. ) ); }
#elif SP == 6
  if( sw > .003 ){ float v = smoothstep( .12, .0, nz( P * .05 + vec2( uTime * .004, 0. ) ).a ); c = mix( c, mix( uSpecB, c, .4 ), sw * .7 ); srEmit += uSpecA * v * sw * .2; }
#endif
  // 发光流体映照
  srEmit += uGlowC * vAux.z * vAux.z * ( .34 + .06 * sin( uTime * 1.7 + n1.b * 12. ) ) * ( .5 + n2.g );
  // 湿岸、水下焦散
  float wetS = smoothstep( .62, .04, wy + ( n1.r - .5 ) * .45 ); c = mix( c, c * vec3( .7, .74, .8 ), wetS * .75 );
  if( wy < .1 ){ float a1 = texture2D( uNoise, P * .061 + uTime * .011 ).a, a2 = texture2D( uNoise, P * .053 - uTime * .009 + .37 ).a; c += c * pow( 1. - min( a1, a2 ), 7. ) * 1.5 * smoothstep( .1, -.4, wy ) * smoothstep( -7., -.6, wy ) * ( .25 + .75 * uDay ); }
  // 天气：积雪与雨湿
  float sn = smoothstep( .34, .62, uSnow * 1.25 + ( n1.r - .5 ) * .5 + ( n2.r - .5 ) * .2 - sl * 1.5 ) * step( .01, uSnow ) * smoothstep( -.02, .2, wy ); c = mix( c, vec3( .84, .9, .97 ) * ( .92 + .16 * n1.g ) * ( 1. + ( t1.g - .5 ) * .1 * nr ) * mix( vec3( 1. ), vec3( .8, .88, 1. ), smoothstep( .5, .3, n2.r ) * .45 ), sn * .94 );
  srWet = uWet * ( 1. - sn ); c *= 1. - srWet * .26; 
  if( srWet > .01 ){ // 水洼：先是一圈湿泥，里头映着天色，雨点打出涟漪
    float pm = n1.r + ( n2.g - .5 ) * .16, fk = srWet * smoothstep( .07, .015, sl ) * ( .3 + .7 * pw ); c *= 1. - .34 * smoothstep( .5, .6, pm ) * fk; float pud = smoothstep( .595, .625, pm ) * fk;
    if( pud > .01 ){ float vy = clamp( normalize( cameraPosition - vW ).y, 0., 1. ), fr = pow( 1. - vy, 3. ); vec2 rq = P * 1.4, ri = floor( rq ); float rh = hash2( ri ), rt = fract( uTime * .8 + rh * 9. ), rr = length( fract( rq ) - .5 - ( rh - .5 ) * .3 ); vec3 sk = mix( uSkyTop, uFogC * 1.12, .4 + .6 * fr ) + uFogC * smoothstep( .05, .0, abs( rr - rt * .34 ) ) * ( 1. - rt ) * .5 * nr; float pk = pud * ( .42 + .5 * fr ); c *= 1. - pud * .3 - pk * .6; srEmit += sk * pk; } }
  diffuseColor = vec4( c * vAux.w * cloudShade( P ), 1. );
`;

/** 远片边长；PRE=进入细块范围前多少米就开始备料，DROP=离开多远拆掉 */
const BS = CS * 2, PRE = 36, DROP = 150;
interface Tile { i: number; j: number; x: number; z: number; m: THREE.Mesh | null; lod: number; idx: THREE.BufferAttribute[]; none: boolean }
interface Block { i: number; j: number; x: number; z: number; m: THREE.Mesh | null; tiles: Tile[]; far: boolean; /** 有架空桥面：粗格会漏掉，不许换远片 */ span: boolean }
export class Ground {
  group = new THREE.Group(); color: GroundColor; private mat: THREE.MeshLambertMaterial; private tiles: Tile[] = []; private blocks: Block[] = []; private idx: THREE.BufferAttribute[] = []; private job: { t: Tile; g: Generator<void, void> } | null = null; private raw: Block[] = []; private q: keyof typeof DIST = 'mid'; private at: [number, number] = [0, 0];
  private own: Record<string, THREE.IUniform>;
  constructor(private f: Field, theme: WorldTheme, private art: Art, uni: Uni) {
    this.color = new GroundColor(f, art); const u = (v: unknown) => ({ value: v });
    this.own = { ...uni, ...dabUniforms(art), uPaint: u(groundTexture()), uGK: u(new THREE.Vector3(...art.gk)), uLeafA: u(col(art.leaf[0])), uLeafB: u(col(art.leaf[1])), uCliffA: u(col(art.cliff[0])), uCliffB: u(col(art.cliff[1])), uTopA: u(col(art.top[0])), uTopB: u(col(art.top[1])), uTopY: u(new THREE.Vector2(art.top[2], art.top[3])), uPathA: u(col(art.path[0])), uPathB: u(col(art.path[1])), uSpecA: u(col(art.spec[0])), uSpecB: u(col(art.spec[1])), uGlowC: u(col(theme.water?.glow && f.t.water !== null ? theme.water.shallow : art.glow)) };
    this.mat = hook(new THREE.MeshLambertMaterial({ vertexColors: true }), 'ground' + art.sp, this.own, {
      vPars: 'attribute vec4 aux, cov; varying vec3 vW; varying vec3 vWN; varying vec4 vAux; varying vec3 vCov;', vBegin: 'vW = position; vWN = normal; vAux = aux; vCov = cov.xyz;', fPars: FRAG_PARS, fColor: FRAG_COLOR,
      fNormal: 'normal = normalize( normal + ( viewMatrix * vec4( n2.r - .5, 0., n2.g - .5, 0. ) ).xyz * ( .26 + rk * .75 ) * ( 1. - pw * .5 ) );', fEmit: 'totalEmissiveRadiance += srEmit + diffuseColor.rgb * uAmb * ( .08 + .42 * rk );',
    }); this.mat.defines = { SP: art.sp, SR_GROUND: 1 }; this.group.matrixAutoUpdate = false;
    for (const s of LODS) this.idx.push(this.lodIndex(s)); const H = f.half, m = Math.ceil((f.n - 1) / CS), by = new Map<number, Block>();
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const t: Tile = { i, j, x: i * CS + CS / 2 - H, z: j * CS + CS / 2 - H, m: null, lod: -1, idx: this.idx, none: !this.any(i * CS, j * CS, CS) }; this.tiles.push(t); const p = i >> 1, q = j >> 1, k = q * 64 + p; let b = by.get(k); if (!b) { by.set(k, b = { i: p, j: q, x: p * BS + CS - H, z: q * BS + CS - H, m: null, tiles: [], far: false, span: false }); this.blocks.push(b); } b.tiles.push(t);
    }
    this.blocks = this.blocks.filter(b => b.tiles.some(t => !t.none)); if (f.deck) for (const b of this.blocks) b.span = this.any(b.i * BS, b.j * BS, BS, f.deck); if (f.edge) this.raw = [...this.blocks];
  }
  /** 这一片里有没有陆地 */
  private any(i0: number, j0: number, s: number, E: Float32Array | Uint8Array | null = this.f.edge) { const n = this.f.n; if (!E) return true; for (let j = j0; j <= Math.min(n - 1, j0 + s); j++) for (let i = i0, k = j * n + i0; i <= Math.min(n - 1, i0 + s); i++, k++) if (E[k] > 0) return true; return false; }
  private away(b: { x: number; z: number }, half: number, x: number, z: number) { return Math.hypot(Math.max(0, Math.abs(b.x - x) - half), Math.max(0, Math.abs(b.z - z) - half)); }
  /** 此刻该有、还没建的细块，由远及近 */
  private want(x: number, z: number): Tile[] {
    const E = this.f.edge, R = DIST[this.q][2] + PRE, l: Tile[] = []; for (const b of this.blocks) if (!E || b.span || this.away(b, CS, x, z) < R) for (const t of b.tiles) if (!t.m && !t.none) l.push(t);
    const d = (t: Tile) => this.away(t, CS / 2, x, z); return l.sort((a, b) => d(b) - d(a));
  }
  get pending() { return this.raw.length + (this.job ? 1 : 0) + this.want(...this.at).length; }
  /** 最近的未建分块离 (x,z) 多远；同一远片里的四块要齐了才换得下远片，所以按片算 */
  gap(x: number, z: number) { let m = this.raw.length ? 0 : Infinity; for (const b of this.blocks) if (b.tiles.some(t => !t.m && !t.none)) m = Math.min(m, this.away(b, CS, x, z)); return m; }
  /** 先铺远片，再由近及远建细块；budget 毫秒，做到一半留到下一帧接着做 */
  build(fx: number, fz: number, budget: number) {
    this.at = [fx, fz]; const t0 = performance.now(), on = () => performance.now() - t0 < budget; while (this.raw.length && on()) this.patch(this.raw.pop()!);
    while (!this.raw.length && on()) { if (!this.job) { const t = this.want(fx, fz).pop(); if (!t) return; this.job = { t, g: this.tile(t) }; } if (this.job.g.next().done) this.job = null; }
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
    const f = this.f, n = f.n, H = f.half, gc = this.color, P = new Float32Array(cap * 3), N = new Int8Array(cap * 4), C = new Uint8Array(cap * 4), A = new Uint8Array(cap * 4), K = new Uint8Array(cap * 4), gl = this.art.sp === 6 ? 9 : this.art.sp === 4 ? 5 : 11; let c = 0;
    /** 写入格点 (i,j)；dy 下移，返回顶点号 */
    const grid = (i: number, j: number, x = i - H, z = j - H, y?: number) => {
      const ii = clamp(i, 0, n - 1), jj = clamp(j, 0, n - 1), k = jj * n + ii, h = f.H, V0 = f.t.void ?? -1e9, h0 = y ?? h[k], g = (q: number) => h[q] > V0 ? h[q] : h0, l = g(ii ? k - 1 : k), r = g(ii < n - 1 ? k + 1 : k), u = g(jj ? k - n : k), d = g(jj < n - 1 ? k + n : k), nx = l - r, nz = u - d, il = 127 / Math.hypot(nx, 2, nz), sl = Math.hypot(nx, nz) / 2;
      const R = 4, a = g(clamp(ii - R, 0, n - 1) + jj * n), b = g(clamp(ii + R, 0, n - 1) + jj * n), c = g(ii + clamp(jj - R, 0, n - 1) * n), e = g(ii + clamp(jj + R, 0, n - 1) * n), avg = (a + b + c + e) / 4;
      /* 岛缘齐膝高的小坎还是草皮沙土，不当岩壁画，免得唇口边一块块黑斑 */ gc.sample(x, z, h0, f.edge && f.edge[k] < 9 ? sl * lerp(0.4, 1, smooth(1.4, 3.2, Math.max(a, b, c, e, h0) - Math.min(a, b, c, e, h0))) : sl); const ao = f.ao[k] * clamp(1 + (h0 - avg) * 0.075, 0.74, 1.1);
      const v = put(x, h0, z, nx * il, 2 * il, nz * il, gc.out[0], gc.out[1], gc.out[2], gc.path, gc.rock, gc.spec, f.heat ? Math.max(0, 1 - f.heat[k] / gl) : 0, ao); K[v * 4] = gc.turf * 255; K[v * 4 + 1] = gc.sand * 255; K[v * 4 + 2] = gc.wood * 255; return v;
    };
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, path: number, rock: number, spec: number, heat: number, ao: number) => {
      const a = c * 3, q = c * 4; K[q] = K[q + 1] = K[q + 2] = 0; P[a] = x; P[a + 1] = y; P[a + 2] = z; N[q] = nx; N[q + 1] = ny; N[q + 2] = nz; C[q] = enc(r); C[q + 1] = enc(g); C[q + 2] = enc(b); C[q + 3] = path * 255; A[q] = rock * 255; A[q + 1] = spec * 255; A[q + 2] = heat * 255; A[q + 3] = clamp(ao, 0, 1) * 255; return c++;
    };
    const copy = (s: number, dy: number, dx = 0, dz = 0) => { const a = c * 3, q = c * 4, p = s * 3, t = s * 4; P[a] = P[p] + dx; P[a + 1] = P[p + 1] + dy; P[a + 2] = P[p + 2] + dz; for (let i = 0; i < 4; i++) { N[q + i] = N[t + i]; C[q + i] = C[t + i]; A[q + i] = A[t + i]; K[q + i] = K[t + i]; } return c++; };
    const done = (index: THREE.BufferAttribute) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c === cap ? P : P.slice(0, c * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(c === cap ? N : N.slice(0, c * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c === cap ? C : C.slice(0, c * 4), 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(c === cap ? A : A.slice(0, c * 4), 4, true)); g.setAttribute('cov', new THREE.BufferAttribute(c === cap ? K : K.slice(0, c * 4), 4, true)); g.setIndex(index); g.computeBoundingSphere(); return g;
    };
    return { grid, put, copy, done, P, N, A, C, get n() { return c; } };
  }
  private mesh(g: THREE.BufferGeometry) { const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 0.5; /* 地面着色最贵、又垫在最底下，等物件、单位、草木都画完再画 */ this.group.add(m); return m; }
  private *tile(t: Tile): Generator<void, void> {
    const f = this.f, n = f.n, E = f.edge, x0 = t.i * CS, z0 = t.j * CS; let whole = true; if (E) for (let j = z0; j <= z0 + CS && whole; j++) for (let i = x0; i <= x0 + CS; i++) if (E[j * n + i] <= 0) { whole = false; break; }
    if (whole) { const w = this.writer(V * V + 4 * V); for (let j = 0; j < V; j++) { for (let i = 0; i < V; i++) w.grid(Math.min(x0 + i, n - 1), Math.min(z0 + j, n - 1)); if (j % 8 === 7) yield; } for (let i = 0; i < V; i++) w.copy(i, -2.4); for (let i = 0; i < V; i++) w.copy(CS * V + i, -2.4); for (let i = 0; i < V; i++) w.copy(i * V, -2.4); for (let i = 0; i < V; i++) w.copy(i * V + CS, -2.4); t.m = this.mesh(w.done(this.idx[0])); return; }
    // 岛缘块：格点各级共用，断口上的点各级另补，索引各存一份
    const w = this.writer(V * V + 6000), id = new Int32Array(V * V).fill(-1); for (let j = 0; j < V; j++) { for (let i = 0; i < V; i++) if (E![(z0 + j) * n + x0 + i] > 0) id[j * V + i] = w.grid(x0 + i, z0 + j); if (j % 8 === 7) yield; }
    const L = LODS.map(s => this.cut(w, x0, z0, CS, s, (i, j) => id[(j - z0) * V + i - x0])), wide = w.n > 65535; yield; t.idx = L.map(a => new THREE.BufferAttribute(wide ? new Uint32Array(a) : new Uint16Array(a), 1)); t.m = this.mesh(w.done(t.idx[0]));
  }
  /** 远片：8 米一格 */
  private patch(b: Block) {
    const s = 8, x0 = b.i * BS, z0 = b.j * BS, M = BS / s + 1, w = this.writer(M * M * 2 + 900), id = new Int32Array(M * M).fill(-1), n = this.f.n, a = this.cut(w, x0, z0, BS, s, (i, j) => { const k = (j - z0) / s * M + (i - x0) / s; return id[k] < 0 ? id[k] = w.grid(Math.min(i, n - 1), Math.min(j, n - 1)) : id[k]; }); if (a.length) b.m = this.mesh(w.done(new THREE.BufferAttribute(new Uint16Array(a), 1)));
  }
  /** 沿岛缘裁出一级索引：地面、块边的裙、架空桥面的石肋 */
  private cut(w: ReturnType<Ground['writer']>, x0: number, z0: number, size: number, s: number, grid: (i: number, j: number) => number): number[] {
    const f = this.f, n = f.n, H = f.half, E = f.edge!, ix: number[] = [], rims: [number, number][] = [], lim = Math.min(n - 1, x0 + size), limz = Math.min(n - 1, z0 + size), rk = col(this.art.cliff[0]).lerp(col(this.art.cliff[1]), 0.5);
    f.sheet(x0, z0, lim, limz, s, grid, (x, z) => w.grid(Math.round(x + H), Math.round(z + H), x, z, f.at(f.H, x, z)), (a, b, c) => { ix.push(a, b, c); }, { rim: (a, b) => { rims.push([a, b]); } });
    // 裙：只在块边两端都是陆地的格上垂；挨着断口的收短，免得从岛身的岩面里戳出来
    const drop = (i: number, j: number) => -Math.min(2.4 + s * 0.3, Math.max(0.12, (E[j * n + i] - 1.2) * 0.7));
    const skirt = (i0: number, j0: number, i1: number, j1: number, flip: boolean) => { if (E[j0 * n + i0] <= 0 || E[j1 * n + i1] <= 0) return; const a0 = grid(i0, j0), a1 = grid(i1, j1), b0 = w.copy(a0, drop(i0, j0)), b1 = w.copy(a1, drop(i1, j1)); if (flip) ix.push(a0, b0, a1, a1, b0, b1); else ix.push(a0, a1, b0, a1, b1, b0); };
    for (let q = 0; q < size; q += s) { if (x0 + q < lim) { skirt(x0 + q, z0, x0 + q + s, z0, false); skirt(x0 + q, limz, x0 + q + s, limz, true); } if (z0 + q < limz) { skirt(x0, z0 + q, x0, z0 + q + s, true); skirt(lim, z0 + q, lim, z0 + q + s, false); } }
    // 石肋：桥面下两侧往中线收成 V 形，底上参差
    const rib = new Map<number, number[]>(), inward = (x: number, z: number): [number, number] => { const a = f.at(E, x + 1, z) - f.at(E, x - 1, z), b = f.at(E, x, z + 1) - f.at(E, x, z - 1), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    const ring = (v: number) => { let r = rib.get(v); if (r) return r; const x = w.P[v * 3], y = w.P[v * 3 + 1], z = w.P[v * 3 + 2], [ax, az] = inward(x, z); let half = 0.8; while (half < 4 && f.at(E, x + ax * (half + 0.4), z + az * (half + 0.4)) > f.at(E, x + ax * half, z + az * half) + 0.12) half += 0.4; const s0 = sampleNoise(x / 17, z / 17, 1), s1 = sampleNoise(x / 41, z / 41, 0), o = [0, 1, 2].map(i => (w.C[v * 4 + i] / 255) ** 2 * 0.9);
      r = ([[-0.1, 0, 1, 40, 1], [-0.16, -0.42, 1, -10, 1], [0.3, -0.9 - s0 * 0.5, 0.8, -40, 0], [half + 0.35, -1.7 - s0 * 1.6 - s1 * 2.4, 0.55, -90, 0]] as const).map(([d, dy, ao, ny, turf]) => w.put(x + ax * d, y + dy, z + az * d, -ax * 100, ny, -az * 100, ...(turf ? o as RGB : [rk.r, rk.g, rk.b] as RGB), 0, turf ? 0 : 1, 0, 0, ao)); rib.set(v, r); return r; };
    for (const [a, b] of rims) if (f.deck && (f.onDeck(w.P[a * 3], w.P[a * 3 + 2]) || f.onDeck(w.P[b * 3], w.P[b * 3 + 2]))) { const p = ring(a), q = ring(b); for (let k = 0; k < 3; k++) ix.push(p[k], p[k + 1], q[k], q[k], p[k + 1], q[k + 1]); }
    return ix;
  }
  update(x: number, z: number, q: 'low' | 'mid' | 'high') {
    this.q = q; this.at = [x, z]; const D = DIST[q], isle = !!this.f.edge; for (const b of this.blocks) {
      const d = this.away(b, CS, x, z); b.far = isle && !b.span && d > D[2] * (b.far ? 0.94 : 1); const show = !b.far && b.tiles.every(t => t.m || t.none), big = isle && !show; if (b.m) b.m.visible = big;
      for (const t of b.tiles) { if (!t.m) continue; t.m.visible = show || !isle || !b.m; if (b.far && d > D[2] + DROP) { t.m.geometry.dispose(); t.m.removeFromParent(); t.m = null; t.lod = -1; continue; } if (!t.m.visible) continue; const e = this.away(t, CS / 2, x, z), top = b.span ? 1 : 3; let l = 0; while (l < top && e > D[l] * (t.lod > l ? 0.94 : 1)) l++; if (l !== t.lod) { t.lod = l; t.m.geometry.setIndex(t.idx[l]); } }
    }
  }
  dispose() { for (const t of this.tiles) t.m?.geometry.dispose(); for (const b of this.blocks) b.m?.geometry.dispose(); retire(this.mat); this.group.removeFromParent(); this.tiles = []; this.blocks = []; this.raw = []; this.job = null; }
}
