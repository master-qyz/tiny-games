// 只改触屏用的程序，保留 three r188 的灯顺序、深度偏移和硬件比较采样器。
import { ShaderChunk as C } from 'three';
import { PAD_RENDER as P } from '../data/tune/quality.js';

const num = n => n.toFixed(5), [near,far]=P.far;
const pcf = /* glsl */`
  vec3 uv = shadowCoord.xyz / shadowCoord.w;
  uv.z += shadowBias;
  uv.xy = uv.xy * pfEye.w + vec2(pfFog.w,pfBase.w);
  if(any(greaterThan(abs(uv.xy-.5),vec2(.5))) || uv.z>1.)return 1.;
  // 小图的一格已接近原来整圈的半径。远处只取中心。近处沿对角线比较，明暗交界才补另一条，避免细格纹。
  float z = 1. / max(gl_FragCoord.w,1e-6), k=shadowIntensity*(1.-smoothstep(${num(near)},${num(far)},z));
  if(pfSun.w<=1. || z>${num(near)} || pfEye.w<=${num(P.single)}) return mix(1.,texture(shadowMap,uv),k);
  vec3 d=vec3(vec2(${num(P.spread)}*min(pfEye.w,${num(P.focus)}))/shadowMapSize,0.);
  float sum=texture(shadowMap,uv+d)+texture(shadowMap,uv-d);
  if(pfSun.w>2. && sum>0. && sum<2.){
    d.x=-d.x;
    sum=.5*(sum+texture(shadowMap,uv+d)+texture(shadowMap,uv-d));
  }
  return mix(1.,.5*sum,k);
`;
const shadow = C.shadowmap_pars_fragment.replace(/(float getShadow\( sampler2DShadow[^{}]+\{)[\s\S]*?\n\t\t\}/,'$1'+pcf+'}');
export function cheapLights(src){
  // 警报灯平时熄灭，不为它查灯光图和算第二遍高光。背光面仍算皮肤的透光。
  return src.replace('getSpotLightInfo( spotLight, geometryPosition, directLight );','if(any(greaterThan(spotLight.color,vec3(0.)))){ getSpotLightInfo( spotLight, geometryPosition, directLight );')
    .replace(/(getSpotLightInfo\( spotLight,[\s\S]*?RE_Direct\([^;]+;)/,'$1 }')
    .replaceAll('directLight.visible && receiveShadow ) ? getShadow(',`directLight.visible && receiveShadow && gl_FragCoord.w > ${num(1/far)} && dot(directLight.color,vec3(1.)) > ${num(P.dark)} && dot(geometryNormal,directLight.direction) > ${num(P.back)} ) ? getShadow(`);
}
export function padLight(sh,v,f) {
  f=f.replace('#include <shadowmap_pars_fragment>',shadow);
  if(f.includes('#define STANDARD')){
    // 街景合批里只有贴图那组需要查图，其他组把横坐标借给材质编号。先算梯度，避免跨组边缘读错层。
    f=f.replace('vec4 q = texture2D(map, vMapUv); if (vMapUv.x < 1.5) diffuseColor *= q;', 'vec2 dx=dFdx(vMapUv), dy=dFdy(vMapUv); if(vMapUv.x<1.5)diffuseColor*=textureGrad(map,vMapUv,dx,dy);');
    const env=C.envmap_physical_pars_fragment;
    // 漫反射只查最模糊的一层，随顶点法线平滑插值。清漆和金属用的方向反射仍在片元查。
    if(sh.envMapPMREM && !sh.flatShading && !sh.doubleSided && v.includes('#include <normal_vertex>')){
      const varying='varying mediump vec3 vPadSky;\n';
      v=varying+'uniform mat3 envMapRotation; uniform samplerCube envMap;\n'+v.replace('#include <normal_vertex>',`#include <normal_vertex>
        vPadSky=textureLod(envMap,envMapRotation*transformNormalByInverseViewMatrix(normalize(transformedNormal),viewMatrix),${num(sh.envMapMaxLod)}).rgb;`);
      f=varying+f.replace('#include <envmap_physical_pars_fragment>',env)
        .replace(/textureLod\( envMap, envMapRotation \* worldNormal, ENVMAP_MAX_LOD \)/g,'vec4(vPadSky,1.)');
      // 最粗的反射落在环境图的末层，方向也转向法线。用已有的天光平滑接过去，保留金属和清漆的定向高光。
      if (!sh.skinning) {
        const [a,b] = P.grain.matte.map(num);
        f = f.replace('#include <lights_fragment_maps>', C.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
          float skyWeight = smoothstep(${a}, ${b}, material.roughness) * (1. - metalnessFactor);
          vec3 iblRadiance = vPadSky * envMapIntensity;
          if (skyWeight < 1.) iblRadiance = mix(getIBLRadiance(geometryViewDir, geometryNormal, material.roughness), iblRadiance, skyWeight);`));
      }
    }
    // 深度、位置、反射方向和高光分母保持高精度。颜色聚合留在半精度，最终合成仍抖动。
    const common=C.common.replace(/vec3 (color|(?:in)?direct(?:Diffuse|Specular));/g,'mediump vec3 $1;');
    f=f.replace('#include <common>',common).replace(/\b(vec[34] (?:diffuseColor|totalDiffuse|totalSpecular|totalEmissiveRadiance|outgoingLight|tCoatSpec|tNz|sky|fc|dc|irradiance|radiance)\s*=)/g,'mediump $1');
  }
  return [v,f];
}
