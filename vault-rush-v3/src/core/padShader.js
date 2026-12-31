// 触屏加速。每个镜头一份 std140，只有 vec4、mat4，偏移量按 float 数，和 padFrame.js 对照。
// 三种灯最多各一套主光、两盏点灯、三盏聚光灯。超出这组容量的材质仍走 three 原来的灯光。
import { ShaderChunk as C, SRGBColorSpace } from 'three';
import { PACE, PAD_RENDER } from '../data/tune/quality.js';
import { cheapLights, padLight } from './padLight.js';
const warn = PACE.warn, alarm = PAD_RENDER.alarm, num = n => n.toFixed(4);
const BLOCK = /* glsl */`
layout(std140) uniform PlayFrame {
  mat4 pfView, pfProj; vec4 pfEye, pfFollow, pfAir;                    // 0 16 32 36 40
  vec4 pfNudB[3], pfNudK[3];                                         // 44 56
  vec4 pfGrade, pfShadow, pfLight, pfVig, pfFx, pfEdge;               // 68 72 76 80 84 88
  vec4 pfSun, pfSunC, pfHemi, pfSky, pfGround;                        // 92 96 100 104 108
  vec4 pfPoint[2], pfPointC[2], pfSpot[3], pfDir[3], pfColor[3], pfCone; // 112 120 128 140 152 164
  mat4 pfMatrix[3], pfSunMatrix; vec4 pfFlash, pfFog, pfBase;          // 168 216 232 236 240
};
#define viewMatrix pfView
#define projectionMatrix pfProj
#define cameraPosition pfEye.xyz
`;
// 用一次 uniform4fv 送三张已算好的矩阵。法线矩阵每列补一格，不让每个顶点算逆矩阵。
const OBJECT = /* glsl */`
uniform vec4 pfObject[11];
#define modelViewMatrix mat4(pfObject[0],pfObject[1],pfObject[2],pfObject[3])
#define modelMatrix mat4(pfObject[4],pfObject[5],pfObject[6],pfObject[7])
#define normalMatrix mat3(pfObject[8].xyz,pfObject[9].xyz,pfObject[10].xyz)
`;
const lights = (src) => src.replaceAll('pointLights[ i ]', 'PointLight(pfPoint[ i ].xyz,pfPointC[ i ].xyz,pfPoint[ i ].w,pfPointC[ i ].w)')
  .replaceAll('spotLights[ i ]', 'SpotLight(pfSpot[ i ].xyz,pfDir[ i ].xyz,pfColor[ i ].xyz,pfSpot[ i ].w,pfDir[ i ].w,pfColor[ i ].w,pfCone[ i ])')
  .replaceAll('hemisphereLights[ i ]', 'HemisphereLight(pfHemi.xyz,pfSky.xyz,pfGround.xyz)')
  .replaceAll('directionalLights[ i ]', 'DirectionalLight(pfSun.xyz,pfSunC.xyz)');
// 与后期共用同一组曲线。低档在材质混合之前调色，加色光斑不能再加一遍暗角和受伤红光。
export const EDGE = /* glsl */`
vec3 playEdge(vec3 c, vec2 q, vec4 e) {
  vec2 p = abs(q) * 2.;
  // 报警时复原原先两束交替扫过的红光。CSS 的椭圆半径是从中心到角的距离。
  if (e.y > 0.) {
    float r = length(vec2((1.-p.x)/${num(alarm.side)},p.y/${num(alarm.height)}));
    float k = r < ${num(alarm.knee)} ? mix(${num(alarm.peak)},${num(alarm.mid)},r/${num(alarm.knee)}) : ${num(alarm.mid)} * max(0.,1.-r)/(1.-${num(alarm.knee)});
    float v = clamp((length(p)/1.41421-${num(alarm.inner)})/(${num(alarm.outer)}-${num(alarm.inner)}),0.,1.) * e.x;
    c = mix(c,vec3(${alarm.rim.map(num)})/255.,v);
    return mix(c,vec3(${alarm.lamp.map(num)})/255., k * (q.x < 0. ? e.y : 1.+${num(alarm.floor)}-e.y));
  }
  float border = smoothstep(e.z, ${num(warn.border)}, length(p));
  float side = max(0., 1. - length(vec2((1. - p.x) * ${num(warn.x)}, p.y * ${num(warn.y)})));
  vec3 tint = vec3(${warn.tint.map(num).join(',')}); tint.g += e.w;
  return mix(c, tint, min(1., border * e.x + side * side * e.y));
}`;
const GRADE = /* glsl */`
${EDGE}
vec3 playTone(vec3 c){
  float x = min(c.r, min(c.g, c.b)); c -= x < .08 ? x - 6.25 * x * x : .04;
  float p = max(c.r, max(c.g, c.b));
  if(p >= .76){ float n = 1. - .24 * .24 / (p - .52); c = mix(c * (n / p), vec3(n), 1. - 1. / (.15 * (p - n) + 1.)); }
  c = pow(max(c, 0.), vec3(1. / 2.2));
  float l = dot(c, vec3(.2126,.7152,.0722));
  c = mix(c, c * mix(vec3(1.), pfShadow.rgb * 1.6 + .2, .9), pfShadow.w * (1. - smoothstep(0.,.55,l)));
  c = mix(c, 1. - (1. - c) * (1. - pfLight.rgb * .35), pfLight.w * smoothstep(.45,1.,l));
  c = mix(vec3(l), c, pfGrade.z); vec3 s = clamp(c,0.,1.); c = mix(c, s*s*(3.-2.*s), (pfGrade.y-1.)*2.);
  return clamp(c,0.,1.);
}
vec3 playGrade(vec3 c, inout float a){
  c = clamp(c, 0., 1e4) * pfGrade.x * vec3(1. + .07 * pfGrade.w, 1., 1. - .1 * pfGrade.w);
  float cover = 1.;
  #ifdef PLAY_MULTIPLY
    return pow(max(c, 0.), vec3(1./2.2));
  #elif defined(PLAY_ADD) || defined(PLAY_LIGHT)
    // 加色灯用显卡的 1-DstColor：同样的红光在暗地上亮，在白墙上少添一点，灯罩外的黑边完全不添色。
    #ifdef PLAY_ADD
      c *= a;
    #endif
    // 单色警灯在浅地砖上容易发灰，按最亮通道调强度，保留细弱的蓝、绿色。
    float p = max(c.r,max(c.g,c.b));
    float mono = smoothstep(0.,max(p,1e-5),p-max(min(c.r,c.g),min(max(c.r,c.g),c.b)));
    c *= mix(inversesqrt(max(c + pfBase.z, 1e-5)),vec3(inversesqrt(max(p + pfBase.z, 1e-5)) * ${num(PAD_RENDER.siren)}),mono);
    cover = 0.;
  #elif defined(PLAY_PRE) || defined(PLAY_ALPHA) || defined(PLAY_SEAM) || defined(PLAY_SPRITES)
    // 烟、门缝和星星一层里既有遮挡也有发光。估算底色混合后的增量，不给透明的部分再染一次色。
    #ifdef PLAY_ALPHA
      c *= a;
    #endif
    #ifdef PLAY_SEAM
      // 竖着的光晕跨过门框，上沿叠在亮地砖上，下沿叠在深蓝盖板上。
      vec3 bg = vec3(${PAD_RENDER.seam.floor.map(num)});
      if (vK > .5) {
        bg = mix(vec3(${PAD_RENDER.seam.lid.map(num)}),bg,smoothstep(-vB.y,vB.y,v.y));
        c *= ${num(PAD_RENDER.seam.strength)}; a *= ${num(PAD_RENDER.seam.strength)};
      } else c += a*(1.-a)*vec3(${PAD_RENDER.seam.bounce.map(num)});
    #else
      vec3 bg = vec3(mix(pfBase.y,pfBase.x,smoothstep(0.,${num(PAD_RENDER.opaque)},a)));
    #endif
    vec3 sum = c + bg * (1.-a);
    // 高亮处压缩了动态范围，底下的纹路所占的份额也要相应变小。
    float peak = max(c.r,max(c.g,c.b));
    a = mix(a,1.,smoothstep(${num(PAD_RENDER.roll[0])},${num(PAD_RENDER.roll[1])},peak));
    #ifdef PLAY_SPRITES
      // 冲击环的亮边盖住下面的花纹，其余粒子保持原来的透光度。
      if (abs(vD.z-6.) < .5) a = mix(a,1.,smoothstep(${PAD_RENDER.ring.map(num)},peak));
    #endif
    vec3 under = playTone(bg), lit = playTone(sum);
    #ifdef PLAY_ALPHA
      // 玻璃的白色反光常超过 1。把溢出的那部分折进覆盖率，免得写到画布时被截掉。
      vec3 shine = (lit - under) / max(1.-under,vec3(1e-5));
      a = max(a,max(shine.r,max(shine.g,shine.b)));
    #endif
    c = lit - under * (1.-a);
    #ifdef PLAY_ALPHA
      c /= max(a,1e-5);
    #else
      cover = a;
    #endif
  #else
    c = playTone(c);
  #endif
    vec2 q = gl_FragCoord.xy * pfFx.xy - .5;
    float r2 = dot(q * vec2(pfFx.z,1.),q * vec2(pfFx.z,1.)) / (.25 + .25 * pfFx.z * pfFx.z);
    c = mix(c, pfVig.rgb * cover, clamp(pfVig.w * smoothstep(.32,1.25,r2),0.,1.));
    c = mix(c, pfFlash.rgb * cover, pfFx.w);
    if (pfEdge.x > 0.) c = playEdge(c, q, pfEdge) - (1.-cover)*playEdge(vec3(0.),q,pfEdge);
  return clamp(c,0.,1.);
}
void main(){ playSurface(); float a = gl_FragColor.a; gl_FragColor.rgb = playGrade(gl_FragColor.rgb,a); gl_FragColor.a = a; }
`;
const common = s => s.replaceAll('uniform vec4 uNudB[3], uNudK[3];','').replaceAll('uNudB','pfNudB').replaceAll('uNudK','pfNudK')
  .replaceAll('uniform vec4 uFollow;', '').replaceAll('uFollow','pfFollow');
export function padShader(sh, finish) {
  let v = common(sh.vertexShader), f = common(sh.fragmentShader);
  if (sh.numDirLights <= 1 && sh.numHemiLights <= 1 && sh.numPointLights <= 2 && sh.numSpotLights <= 3) {
    f = f.replace('#include <lights_pars_begin>', lights(C.lights_pars_begin)).replace('#include <lights_fragment_begin>', lights(cheapLights(C.lights_fragment_begin)));
    v = v.replace('#include <shadowmap_vertex>', C.shadowmap_vertex.replaceAll('spotLightMatrix[ i ]', 'pfMatrix[ i ]').replaceAll('directionalShadowMatrix[ i ]', 'pfSunMatrix'));
  }
  if (sh.fogExp2 && sh.uniforms.uAirLow) f = f.replace('#include <fog_pars_fragment>', C.fog_pars_fragment.replace('uAirLit, uAirLow;', 'uAirLit;').replaceAll('uAirLow','pfAir'));
  if (sh.outputColorSpace === SRGBColorSpace) {
    // three 给画布上的 fogColor 做过 sRGB 编码；换回线性雾色，否则远处的楼会被二次提亮。
    if (sh.fog || sh.uniforms.fogColor) f = f.replace('#include <fog_pars_fragment>', C.fog_pars_fragment).replace('#include <fog_fragment>', C.fog_fragment)
      .replaceAll('uniform vec3 fogColor;', '').replace(/\bfogColor\b/g, 'pfFog.rgb');
    f = f.replaceAll('#include <colorspace_fragment>', '').replace(/void\s+main\s*\(/, 'void playSurface(') + '\n#define PLAY_' + finish + '\n' + GRADE;
  }
  // 浮尘的直径按画布像素给，和主画面的有效高度一起缩。pfFlash.w 留给这个比例。
  if(v.includes('gl_PointSize'))v=v.replace(/gl_PointSize\s*=([^;]+);/g,'gl_PointSize = ($1)*pfFlash.w;');
  [v,f] = padLight(sh,v,f);
  sh.vertexShader = BLOCK + (sh.shaderID === 'physical' || sh.shaderID === 'standard' ? OBJECT : '') + v;
  if (f.includes('#define TOY_HI')) f = '#define TOY_NEAR vec2(' + PAD_RENDER.grainRange.map(num) + ')\n' + f;
  sh.fragmentShader = BLOCK + f;
}
