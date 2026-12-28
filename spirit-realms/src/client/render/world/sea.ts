/** 云海：浮岛脚下缓缓流动的云。不占网格，直接画在天穹的下半边；岛底、远岛、瀑布脚沉进去时算同一个函数，边界因此看不出来 */
import { type Uni, col } from './shared';

export interface SeaArt {
  /** 受光面、背光面、云隙深处 */ c: [string, string, string]; /** 云隙里透出的光 0..1 */ glow?: number; /** 云隙里的星 0..1 */ star?: number; /** 流速倍率 */ flow?: number;
}
/** 云顶在虚空线以下多少米 */
export const SEA_DROP = 26;
export const SEA: Record<string, SeaArt> = {
  verdant: { c: ['#ffffff', '#b2cdec', '#7fb0de'] }, ember: { c: ['#b98672', '#65343a', '#d84a22'], glow: 0.3, flow: 1.3 }, frost: { c: ['#f6f2ff', '#b6b2e2', '#7f8fd2'], flow: 0.7 }, tide: { c: ['#f6fdff', '#a4d2ea', '#62b0d8'] },
  sky: { c: ['#fff4d6', '#e9c0ca', '#b79ae2'] }, shade: { c: ['#66ad7c', '#19372e', '#35e8a2'], glow: 0.36, flow: 0.8 }, gear: { c: ['#d8ccbe', '#9c8e88', '#6c5e5c'], flow: 1.4 }, primal: { c: ['#e6a4cc', '#5c3a92', '#1c1048'], glow: 0.12, star: 1, flow: 0.7 },
};
/** 装入某界的云海；没有虚空的图(秘境)关掉 */
export function setSea(uni: Uni, id: string, voidY: number | null) {
  const s = SEA[id] ?? SEA.verdant; uni.uSea.value.set(voidY === null ? -9999 : voidY - SEA_DROP, s.flow ?? 1, s.glow ?? 0, s.star ?? 0); uni.uSeaL.value.copy(col(s.c[0])); uni.uSeaD.value.copy(col(s.c[1])); uni.uSeaG.value.copy(col(s.c[2]));
}
/** 用到的 uniform：uSea=[云顶高, 流速, 云隙光, 星]。ro=镜头 d=视线(向下) F=天际雾色；要先有 NOISE_GLSL 与 AIR_GLSL */
export const SEA_GLSL = `
uniform vec3 uSeaL, uSeaD, uSeaG; uniform vec4 uSea; uniform vec2 uSeaF;
vec3 srStars( vec3 d, float tm ){ vec2 p = d.xz / ( 1. + abs( d.y ) ) * 96.; vec2 c = floor( p ), f = fract( p ) - .5; float h = hash2( c ), h2 = hash2( c + 9.7 ); vec2 o = ( vec2( h2, fract( h2 * 57. ) ) - .5 ) * .6; float s = smoothstep( .86, 1., h ), tw = .7 + .3 * sin( tm * ( 1. + h2 * 3. ) + h * 40. ); float r = length( f - o ), k = smoothstep( .13, .0, r ) * s * tw + smoothstep( .36, .0, r ) * smoothstep( .985, 1., h ) * .22; return mix( vec3( .75, .86, 1. ), vec3( 1., .88, .7 ), h2 ) * k * 2.4; }
/* 云顶起伏 0..1：大起伏与团块取自同一次采样；a 是更大尺度的疏密，顺带把坐标推歪，看不出重复 */
float srSeaH( vec2 P, vec2 w, vec4 a ){ vec4 k = textureLod( uNoise, mat2( .82, .57, -.57, .82 ) * P * .0021 + a.rg * .1 + w, 0. ); return a.r * .26 + k.r * .24 + ( 1. - k.b * k.b ) * .5; }
vec3 srSea( vec3 ro, vec3 d, vec3 F ){
  float dn = max( -d.y, .012 ), iv = 1. / dn, hc = max( ro.y - uSea.x, 6. ), t = max( hc - 12., 1. ) * iv, sp = min( 34. * iv, 380. ) / 7., hp = 0., yp = 12.; vec2 w = vec2( .8, .6 ) * uTime * .0011 * uSea.y; vec4 a = nz( ( ro.xz + d.xz * t ) * .00047 + w * .3 );
  /* 沿视线走七步，撞上云顶为止：平着看过去，前排云团也挡得住后排 */
  for( int i = 0; i < 7; i++ ){ float tt = t + sp, y = hc - dn * tt, h = srSeaH( ro.xz + d.xz * tt, w, a ) * 46. - 25.; if( y < h ){ t += sp * clamp( ( yp - hp ) / max( yp - hp + h - y, .01 ), 0., 1. ); break; } t = tt; hp = h; yp = y; }
  vec2 P = ro.xz + d.xz * t, L = normalize( uSunDir.xz + 1e-4 ) * 16.; float near = exp( -t * .0035 ), h = srSeaH( P, w, a ); vec2 q = P + a.gr * 24.; vec4 e = nz( q * .0083 + w * 2.2 ), f = nz( q.yx * .0271 + w * 4. ), e2 = nz( ( q + L * .5 ) * .0083 + w * 2.2 );
  float pf = ( 1. - e.b * e.b ) * .75 + ( 1. - f.b ) * .25, H = h + ( pf - .7 ) * ( .06 + .2 * near ), lit = clamp( .3 + ( h - srSeaH( P + L, w, a ) ) * 1.9 + ( e2.b - e.b ) * .75 * ( .2 + .8 * near ) + ( H - .5 ) * 1.7, 0., 1. ), gap = smoothstep( .5 + uSea.w * .12, .3 + uSea.w * .12, H ), far = 1. - exp( -t * t / 1.3e6 );
  vec3 c = mix( uSeaD, uSeaL, lit * lit * ( 3. - 2. * lit ) ); c = mix( c, uSeaG, gap * .8 ) * uLit; c += uSunCol * uSeaL * .13 * lit * lit;
  c = mix( c, vec3( dot( c, vec3( .3, .5, .2 ) ) ), uSeaF.y * .6 ) * ( 1. - uSeaF.y ); c += uSeaG * uSea.z * gap * ( .8 + .4 * sin( uTime * .5 + a.r * 30. ) ); if( uSea.w > 0. ) c += srStars( d, uTime ) * gap * uSea.w * .8;
  return mix( c, srGlow( F, d, 1. ), max( max( far, uSeaF.x ), smoothstep( .05, .0, -d.y ) ) ); }
`;
