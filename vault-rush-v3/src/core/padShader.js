// 触屏自动档。每个镜头一份 std140，只有 vec4、mat4，偏移量按 float 数，和 padFrame.js 对照。
// 三种灯最多各一套主光、两盏点灯、三盏聚光灯。超出这组容量的材质仍走 three 原来的灯光。
import { ShaderChunk as C, SRGBColorSpace } from 'three';
import { PACE } from '../data/tune/quality.js';
const warn = PACE.warn, num = n => n.toFixed(4);
const BLOCK = /* glsl */`
layout(std140) uniform PlayFrame {
  mat4 pfView, pfProj; vec4 pfEye, pfFollow, pfAir;                    // 0 16 32 36 40
  vec4 pfNudB[3], pfNudK[3];                                         // 44 56
  vec4 pfGrade, pfShadow, pfLight, pfVig, pfFx, pfEdge;               // 68 72 76 80 84 88
  vec4 pfSun, pfSunC, pfHemi, pfSky, pfGround;                        // 92 96 100 104 108
  vec4 pfPoint[2], pfPointC[2], pfSpot[3], pfDir[3], pfColor[3], pfCone; // 112 120 128 140 152 164
  mat4 pfMatrix[3], pfSunMatrix; vec4 pfFlash;                         // 168 216 232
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
  float border = smoothstep(e.z, ${num(warn.border)}, length(p));
  float side = max(0., 1. - length(vec2((1. - p.x) * ${num(warn.x)}, p.y * ${num(warn.y)})));
  vec3 tint = vec3(${warn.tint.map(num).join(',')}); tint.g += e.w;
  return mix(c, tint, min(1., border * e.x + side * side * e.y));
}`;
const GRADE = /* glsl */`
${EDGE}
vec3 playGrade(vec3 c){
  c = clamp(c, 0., 1e4) * pfGrade.x * vec3(1. + .07 * pfGrade.w, 1., 1. - .1 * pfGrade.w);
  #ifdef PLAY_ADD
    // 已预乘的车灯、门缝光只贡献亮度。小值开伽马后再相加，会让光斑变成一整块白。
    return c / (1. + max(c.r,max(c.g,c.b)));
  #else
  float x = min(c.r, min(c.g, c.b)); c -= x < .08 ? x - 6.25 * x * x : .04;
  float p = max(c.r, max(c.g, c.b));
  if(p >= .76){ float n = 1. - .24 * .24 / (p - .52); c = mix(c * (n / p), vec3(n), 1. - 1. / (.15 * (p - n) + 1.)); }
  c = pow(max(c, 0.), vec3(1. / 2.2));
  float l = dot(c, vec3(.2126,.7152,.0722));
  c = mix(c, c * mix(vec3(1.), pfShadow.rgb * 1.6 + .2, .9), pfShadow.w * (1. - smoothstep(0.,.55,l)));
  c = mix(c, 1. - (1. - c) * (1. - pfLight.rgb * .35), pfLight.w * smoothstep(.45,1.,l));
  c = mix(vec3(l), c, pfGrade.z); vec3 s = clamp(c,0.,1.); c = mix(c, s*s*(3.-2.*s), (pfGrade.y-1.)*2.);
    vec2 q = gl_FragCoord.xy * pfFx.xy - .5;
    float r2 = dot(q * vec2(pfFx.z,1.),q * vec2(pfFx.z,1.)) / (.25 + .25 * pfFx.z * pfFx.z);
    c = mix(c, pfVig.rgb, clamp(pfVig.w * smoothstep(.32,1.25,r2),0.,1.));
    c = mix(c, pfFlash.rgb, pfFx.w);
    c = playEdge(c, q, pfEdge);
  return clamp(c,0.,1.);
  #endif
}
void main(){ playSurface(); gl_FragColor.rgb = playGrade(gl_FragColor.rgb); }
`;
const common = s => s.replaceAll('uniform vec4 uNudB[3], uNudK[3];','').replaceAll('uNudB','pfNudB').replaceAll('uNudK','pfNudK')
  .replaceAll('uniform vec4 uFollow;', '').replaceAll('uFollow','pfFollow');
export function padShader(sh, add) {
  let v = common(sh.vertexShader), f = common(sh.fragmentShader);
  if (sh.numDirLights <= 1 && sh.numHemiLights <= 1 && sh.numPointLights <= 2 && sh.numSpotLights <= 3) {
    f = f.replace('#include <lights_pars_begin>', lights(C.lights_pars_begin)).replace('#include <lights_fragment_begin>', lights(C.lights_fragment_begin));
    v = v.replace('#include <shadowmap_vertex>', C.shadowmap_vertex.replaceAll('spotLightMatrix[ i ]', 'pfMatrix[ i ]').replaceAll('directionalShadowMatrix[ i ]', 'pfSunMatrix'));
  }
  if (sh.fogExp2 && sh.uniforms.uAirLow) f = f.replace('#include <fog_pars_fragment>', C.fog_pars_fragment.replace('uAirLit, uAirLow;', 'uAirLit;').replaceAll('uAirLow','pfAir'));
  if (sh.outputColorSpace === SRGBColorSpace) {
    f = f.replaceAll('#include <colorspace_fragment>', '').replace(/void\s+main\s*\(/, 'void playSurface(') + (add ? '\n#define PLAY_ADD\n' : '\n') + GRADE;
  }
  sh.vertexShader = BLOCK + (sh.shaderID === 'physical' || sh.shaderID === 'standard' ? OBJECT : '') + v;
  sh.fragmentShader = BLOCK + f;
}
