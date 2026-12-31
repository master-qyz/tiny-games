// 玩具材质的着色器：在 three 的标准 PBR 上加表面类别、清漆、边缘光、布纹木纹和宝石。由 materials.js 的 ToyMaterial 使用。
// 所有类别走同一套 program，靠顶点属性分支；高档（hi）与中低档各一套，切换画质时整体替换。
import * as THREE from 'three';
import { RIM_UNIT, FINISH, DOLL_LIGHT as D, THREAD as T } from '../data/tune/surfaces.js';
import { PAD_RENDER } from '../data/tune/quality.js';
import { NUDGE_VERT_PARS, NUDGE_VERT, NUDGE_FRAG_PARS, NUDGE_FRAG } from './nudge.js';

/** 当前编译的是哪一套：hi = 高 / 极致画质；lod = 角色曲面的细分倍率 */
export const toyTier = { hi: true, lod: 1 };
/** 追光：跟着主角走的一小团奶白光 [世界坐标 x y z, 强度]。写在着色器里，不是真的灯：不占灯的名额，也不引起重编译。地砖（heist/floor.js）共用 */
export const follow = { value: new THREE.Vector4() };
/** 片元里算追光：n 为视空间法线，c 为本色 */
export const FOLLOW = `uniform vec4 uFollow;\nvec3 followLit(vec3 n, vec3 c){ vec3 d = (viewMatrix * vec4(uFollow.xyz, 1.)).xyz + vViewPosition; float r = dot(d, d), f = max(0., 1. - r / 26.); return c * vec3(1., .95, .87) * uFollow.w * f * f * (.15 + .85 * saturate(dot(n, d) * inversesqrt(r + .001))); }\n`;
/** 表面类别编号：写在顶点属性 pbr.z 里（取负）。木头分三个走向，Kit 会按零件最长边自动挑 */
export const KIND = { cloth: 1, velvet: 2, woodX: 3, woodY: 4, woodZ: 5, rubber: 6, vinyl: 7, leather: 8, gem: 9, fur: 10, smooth: 11 };

// 只对人物表中的编号生效。提前写成常量，低档直接用原有的那道边缘光。
const gl = (n) => Number.isInteger(n) ? n + '.' : String(n), id = (name) => gl(FINISH[name][0]);
const hair = `(tKind >= ${id('hair')} && tKind <= ${id('hairZ')})`, shine = `(${hair} || tKind == ${id('silk')})`;
const isCast = `tKind >= ${id('skin')}`;

const NOISE_SIDE = 32, grain = PAD_RENDER.grain;
let noise = null;
/** 可平铺的 32³ 三维噪声：A = 数值，RGB = 梯度（当微法线用）。带 mipmap，远处自动抹平，不会闪 */
export function noiseTex() {
  if (noise) return noise;
  const N = NOISE_SIDE, M = N - 1, at = (x, y, z) => ((z & M) * N + (y & M)) * N + (x & M);
  let s = 90210; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  let a = new Float32Array(N ** 3); for (let i = 0; i < a.length; i++) a[i] = rnd();
  for (const d of [1, N, N * N]) { // 三个方向各抹一次
    const b = new Float32Array(a.length);
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = d === 1 ? 1 : 0, dy = d === N ? 1 : 0, dz = d > N ? 1 : 0; b[at(x, y, z)] = a[at(x, y, z)] * 0.5 + (a[at(x - dx, y - dy, z - dz)] + a[at(x + dx, y + dy, z + dz)]) * 0.25; }
    a = b;
  }
  const o = new Uint8Array(a.length * 4), q = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)));
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = at(x, y, z) * 4;
    o[i] = q((a[at(x + 1, y, z)] - a[at(x - 1, y, z)]) * 3); o[i + 1] = q((a[at(x, y + 1, z)] - a[at(x, y - 1, z)]) * 3); o[i + 2] = q((a[at(x, y, z + 1)] - a[at(x, y, z - 1)]) * 3);
    o[i + 3] = q((a[at(x, y, z)] - 0.5) * 5.5);
  }
  const t = new THREE.Data3DTexture(o, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.userData = { shared: true }; t.needsUpdate = true;
  return (noise = { value: t });
}

const sub = (src, a, b) => { if (!src.includes(a)) console.warn('玩具材质：着色器里找不到', a); return src.replace(a, b); };

const VERT_PARS = `
attribute vec3 pbr; varying vec3 vPbr; uniform vec3 uDef; uniform float uTilt;
#ifdef TOY_HI
varying vec3 vObj;
#ifdef TOY_CAST
varying vec3 vComb;
#endif
#endif`;
const VERT_NORMAL = `
#ifdef USE_INSTANCING
  vec3 toyRnd = fract(sin(vec3(float(gl_InstanceID)) * vec3(12.9898, 78.233, 37.719) + 1.7) * 43758.5453);
  objectNormal = normalize(objectNormal + (toyRnd - .5) * uTilt);
  vPbr.x *= 1. + (toyRnd.y - .5) * uTilt * 5.;
#endif`;
const VERT_POS = `
#ifdef TOY_CAST
  if (pbr.x > 1. && pbr.z <= -${id('hair')} && pbr.z > -${id('cotton')}) vPbr.xy = vec2(${FINISH.hair[1]}, -${FINISH.hair[2]});
#endif
#ifdef TOY_HI
  vObj = position;
  #ifdef TOY_CAST
  vComb = vec3(0.);
  float strand = floor(.5 - pbr.z);
  if ((strand >= ${id('hair')} && strand <= ${id('hairZ')}) || strand == ${id('silk')}) {
    vec3 comb = vec3(0.,1.,0.);
    if (strand != ${id('silk')}) {
      comb = mod(floor(pbr.xxx / vec3(1.,256.,65536.)), 256.) - 128.;
      vObj = vec3(pbr.y, position.y * ${T.comb}, (position.x + position.z) * ${T.comb});
    }
    #ifdef USE_SKINNING
    comb = mat3(skinMatrix) * comb;
    #endif
    #ifdef USE_INSTANCING
    comb = mat3(instanceMatrix) * comb;
    #endif
    vComb = normalize(normalMatrix * comb);
  }
  #endif
  #if defined(USE_INSTANCING) && !defined(TOY_CAST)
  vObj += toyRnd * 3.;
  #endif
#endif`;

const FRAG_PARS = `
varying vec3 vPbr; uniform float uMetalEnv, uGlow;
float tKind = 0., tMetal = 0., tEnv = 0., tCoat = 0., tCoatR = .1, tBump = 0., tBig = 0.; vec4 tNz = vec4(0.); vec3 tCoatSpec = vec3(0.);
#ifdef TOY_HI
varying vec3 vObj; uniform mediump sampler3D tNoise;
#ifdef TOY_CAST
varying vec3 vComb;
#endif
#endif`;
// 噪声贴在静止姿势上，转头、抬手时纹路随骨骼走。经纬在一个周期不到两像素之前退掉。
const thread = (a) => `vec3(${a.map(gl)})`;
const weave = (i) => thread([T.warp[i], T.weft[i], T.depth[i]]);
const DETAIL = `
    #ifdef TOY_HI
    vec3 footprint = fwidth(vObj);
    float pixel = max(footprint.x, max(footprint.y, footprint.z));
    float fade = 1. - smoothstep(${T.fade.join(',')}, pixel);
    #ifdef TOY_NEAR
    fade *= 1. - smoothstep(TOY_NEAR.x, TOY_NEAR.y, vViewPosition.z);
    #endif
    if (fade > 0.) {
      bool cloth = tKind == ${id('cotton')} || tKind == ${id('canvas')};
      vec3 grain = ${thread(T.skin)}, pos = vObj;
      if (tKind == ${id('flock')}) { grain = ${thread(T.flock)}; pos.y *= ${T.nap}; }
      else if (${hair}) grain = ${thread(T.hair)};
      else if (tKind == ${id('wool')}) grain = ${thread(T.wool)};
      else if (tKind == ${id('linen')}) grain = ${thread(T.linen)};
      else if (cloth) grain = tKind == ${id('canvas')} ? ${thread(T.canvas)} : ${thread(T.cotton)};
      else if (tKind == ${id('hide')} || tKind == ${id('boot')} || tKind == ${id('snout')}) grain = ${thread(T.hide)};
      tNz = texture(tNoise, pos * grain.x, -${T.soft}) * 2. - 1.;
      // 梯度里的短纤维没有大片底色起伏。浅色靠法线吃光，暗色多留一点丝头反光。
      float pale = smoothstep(${T.pale.join(',')}, diffuseColor.g);
      float fibre = (tNz.x - tNz.z) * fade;
      if (cloth || tKind == ${id('linen')}) {
        bool heavy = tKind == ${id('canvas')};
        vec3 grid = heavy ? ${weave(1)} : ${weave(0)};
        vec2 uv = vec2(vObj.x + vObj.z, vObj.y);
        if (heavy) uv.x += uv.y * ${T.twill};
        vec2 lines = sin(uv * grid.xy * PI2 + tNz.yz * ${T.jitter});
        float yarn = heavy ? lines.x : tKind == ${id('linen')} ? lines.x * lines.y : sin(dot(lines, lines) * ${T.loop});
        diffuseColor.rgb *= 1. + yarn * grid.z * (1. - smoothstep(${T.filter.join(',')}, pixel * grid.x));
      }
      diffuseColor.rgb *= 1. + fibre * grain.y * (1. - pale);
      tBig = fibre;
      tBump = grain.z * fade;
    }
    #endif`;
// 颜色之后、粗糙度之前：认出类别，取一次细噪声、一次大块噪声
const FRAG_COLOR = `
  diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.)); // 抗锯齿边缘会把顶点色外推成负数，后面开方会得到 NaN
  tKind = vPbr.z < 0. ? floor(.5 - vPbr.z) : 0.; tMetal = metalness * vPbr.y;
  float tRough = roughness * vPbr.x, tRv = .3;
  #ifdef TOY_CAST
  if (${isCast}) {
    tMetal = 0.; tRv = 0.;
    if (tKind == ${id('skin')} || tKind == ${id('thin')}) {
      diffuseColor.rgb = mix(diffuseColor.rgb * ${thread(D.peach)}, diffuseColor.rrr, ${D.milk});
      if (tKind == ${id('thin')}) diffuseColor.rgb *= ${thread(D.thin)};
    }
    if (tKind == ${id('flock')}) diffuseColor.rgb *= ${thread(T.lift)};
    if (tKind == ${id('cotton')} || tKind == ${id('wool')}) {
      diffuseColor.rgb *= mix(${thread(T.red)}, vec3(1.), smoothstep(${T.clothTint.join(',')}, diffuseColor.g));
      if (tKind == ${id('wool')}) diffuseColor.rgb += ${thread(T.felt)};
    }
    if (${hair}) diffuseColor.rgb = diffuseColor.rgb * mix(${thread(D.brown)}, vec3(1.), smoothstep(${D.grey.join(',')},diffuseColor.g)) + ${thread(D.roots)};
    ${DETAIL}
    diffuseColor.rgb *= tKind == ${id('flock')} ? ${D.velvet} : tKind == ${id('sole')} ? ${D.rubber} : ${D.fill};
  }
  else
  #endif
  if (tKind == ${KIND.smooth}.) tKind = 0.; // 头盔的哑光漆不叠粗糙度噪声
  #ifdef TOY_HI
  else { vec3 ns = vec3(4.); float lum = .05;
    if (tMetal > .5) { ns = vec3(2.2, 5., 2.2); lum = .02; tRv = .2; tBump = .009; }
    else if (tKind < .5) tBump = .02;
    else if (tKind < 1.5) { ns = vec3(23.); lum = .12; tBump = .22; }
    else if (tKind < 2.5) { ns = vec3(11.); lum = .16; tBump = .3; }
    else if (tKind < 5.5) { ns = tKind < 3.5 ? vec3(.8, 12., 12.) : tKind < 4.5 ? vec3(12., .8, 12.) : vec3(12., 12., .8); lum = 0.; tBump = .1; tRv = .5; }
    else if (tKind < 6.5) { ns = vec3(9.); lum = .1; tBump = .16; }
    else if (tKind < 7.5) { ns = vec3(5.); lum = .025; tBump = .025; tRv = .2; }
    else if (tKind < 8.5) { ns = vec3(12.); lum = .16; tBump = .3; tRv = .5; }
    else if (tKind > 9.5) { ns = vec3(20.); lum = .09; tBump = .18; }
    #ifdef TOY_NEAR
    // 先取导数，再按一个像素在三维纹理里盖住的格数选层。只传层号，避免在材质分支里重复求导。
    vec3 dx = dFdx(vObj) * ${gl(NOISE_SIDE)}, dy = dFdy(vObj) * ${gl(NOISE_SIDE)};
    vec3 sx = dx * ns, sy = dy * ns;
    float area = max(dot(sx,sx),dot(sy,sy)), z = vViewPosition.z;
    float detail = 1. - smoothstep(TOY_NEAR.x, TOY_NEAR.y, z);
    bool wood = tKind > 2.5 && tKind < 5.5;
    if (wood && detail > 0.) {
      float big = max(dot(dx,dx),dot(dy,dy)) * (.37 * .37);
      tBig = (textureLod(tNoise, vObj * .37 + .13, .5 * log2(max(1.,big))).a * 2. - 1.) * detail;
    }
    // 木头的长条花纹跟大花纹一起退。金属近处保留打磨痕，远处的高光仍用原来的环境反射。
    if (!wood) detail *= 1. - smoothstep(${grain.depth.map(gl)}, z);
    detail *= 1. - smoothstep(${grain.cells.map(x=>gl(x*x))}, area);
    if (detail > 0.) tNz = (textureLod(tNoise, vObj * ns, .5 * log2(max(1.,area))) * 2. - 1.) * detail;
    #else
    tNz = texture(tNoise, vObj * ns) * 2. - 1.; tBig = texture(tNoise, vObj * .37 + .13).a * 2. - 1.;
    #endif
    if (tKind > 2.5 && tKind < 5.5) { float g = smoothstep(-.5, .55, tNz.a + tBig * .7); diffuseColor.rgb *= mix(vec3(.66, .54, .46), vec3(1.1, 1.08, 1.04), g); }
    diffuseColor.rgb *= 1. + tNz.a * lum + tBig * .05;
  }
  #endif`;
const FRAG_ROUGH = `
  float roughnessFactor = clamp(tRough * (1. + (tNz.a + tBig) * tRv), .03, 1.);
  tCoat = (1. - tMetal) * smoothstep(.4, .24, tRough); tCoatR = clamp(tRough * .42, .045, .2);
  if (tKind > 6.5 && tKind < 7.5) { tCoat = max(tCoat, .42); tCoatR = .24; }
  if (tKind > 8.5 && tKind < 9.5) tCoat = 0.;
  #ifdef TOY_NEAR
  tCoat *= 1. - smoothstep(TOY_NEAR.x, TOY_NEAR.y, vViewPosition.z);
  #endif
  #ifdef TOY_CAST
  if (${isCast}) tCoat = 0.;
  #endif
  #ifdef TOY_HI
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, .46), step(.1, tRough) * tCoat);  // 清漆底下的漆是半哑的，锐利高光交给上面那层
  tEnv = tMetal;
  #else
  tEnv = max(tMetal, tCoat * .55);
  #endif`;
const FRAG_NORMAL = `
  #ifdef TOY_HI
  normal = normalize(normal + tNz.xyz * tBump);
  #endif`;
// 直射光：清漆第二层高光 + 搪胶 / 皮肤在明暗交界处透出更饱和的本色
const DIRECT = `
  #ifdef TOY_HI
  { vec3 dc = max(material.diffuseContribution, vec3(0.)); dc /= max(max(dc.r, max(dc.g, dc.b)), .001);
    #ifdef TOY_CAST
    if (!(${isCast}))
    #endif
    irradiance *= mix(mix(vec3(1.), dc * vec3(1.32, 1.14, 1.04), 1. - tMetal), vec3(1.), smoothstep(0., .5, dotNL));
    #ifdef TOY_CAST
    // 人物不叠清漆，借同一份临时量累加经过阴影衰减的透光、发丝和丝绸。
    if (tKind == ${id('skin')} || tKind == ${id('thin')}) {
      float wrap = saturate(1. - abs(dot(geometryNormal, directLight.direction)) / ${D.width});
      tCoatSpec += directLight.color * dc * vec3(${D.scatter.map(gl)}) * wrap * wrap * (tKind == ${id('thin')} ? ${D.wrap[1]} : ${D.wrap[0]});
    } else if (tKind == ${id('hide')} || tKind == ${id('boot')}) {
      float nh = saturate(dot(geometryNormal, normalize(directLight.direction + geometryViewDir)));
      tCoatSpec += irradiance * ${thread(D.warmth)} * exp2(-${gl(D.polish)} * (1. - nh)) * (tKind == ${id('boot')} ? ${D.leather[1]} : ${D.leather[0]});
    } else if (${shine}) {
      vec3 halfDir = normalize(directLight.direction + geometryViewDir);
      float nh = saturate(dot(geometryNormal, halfDir)), side = dot(vComb, halfDir) + tBig * ${D.split};
      vec2 lobes = vec2(side + ${D.offset[0]}, side - ${D.offset[1]});
      lobes = exp2(-${D.along} * (1. - nh * nh) - ${gl(D.across)} * lobes * lobes);
      float band = dot(lobes, vec2(1., ${D.second})) * max(0., 1. + tBig * ${D.glints});
      tCoatSpec += irradiance * mix(dc, vec3(1.), ${D.bleach}) * band * (tKind == ${id('silk')} ? ${D.band[1]} : ${D.band[0]});
    }
    #endif
    if (dotNL > 0. && tCoat > .01) { vec3 hh = normalize(directLight.direction + geometryViewDir); float ca = tCoatR * tCoatR, nh = saturate(dot(geometryNormal, hh)), nvc = saturate(dot(geometryNormal, geometryViewDir));
      tCoatSpec += dotNL * directLight.color * tCoat * F_Schlick(.05, 1., saturate(dot(geometryViewDir, hh))) * min(V_GGX_SmithCorrelated(ca, dotNL, nvc) * D_GGX(ca, nh), 40.); } }
  #endif`;
const FRAG_FINAL = `
  { float nv = saturate(dot(nonPerturbedNormal, geometryViewDir)), f1 = 1. - nv, f3 = f1 * f1 * f1; vec3 dc = diffuseColor.rgb;
    float up = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix).y;
    if (uFollow.w > .001) totalDiffuse += followLit(normal, dc) * (1. - .5 * tMetal);
    vec3 sky = irradiance * RECIPROCAL_PI; // 场景天光：半球光 + 环境反射的漫反射部分
    #ifdef TOY_CAST
    if (${isCast}) {
      if (tKind == ${id('skin')} || tKind == ${id('thin')}) {
        totalDiffuse += reflectedLight.directDiffuse.rgb * vec3(0., ${D.skinLight.join(',')}) * saturate(up);
      }
      totalDiffuse *= ${D.turn[0]} + up * ${D.turn[1]};
      float shine = -vPbr.y, rim = (-vPbr.z - tKind) * ${gl(RIM_UNIT)};
      #ifdef TOY_HI
      rim *= max(0., 1. + ${T.edge} * tBig);
      if (${hair}) totalDiffuse *= 1. - ${D.root} * saturate(-up) - (1. - ${D.silver}) * dc.r;
      totalSpecular = totalSpecular * shine + tCoatSpec;
      vec3 light = sky * ${D.sky} + reflectedLight.directDiffuse / (dc + ${D.floor}) * ${D.sun};
      #else
      totalSpecular *= ${hair} ? ${D.lowHair} : shine;
      vec3 light = sky;
      #endif
      totalDiffuse += light * mix(dc, vec3(1.), ${D.rimTint}) * f1 * mix(f1, 1., ${T.fuzz}) * rim * (.55 + .45 * up);
    } else
    #endif
    {
      // 金属：暗处的反射再染一遍本色，金子的阴影是蜜糖色而不是灰
      // 灯带的高光收一收，留住形状、不糊成一团光晕
      if (tMetal > 0.) {
      float rl = dot(radiance, vec3(.33)); totalSpecular *= mix(vec3(1.), mix(sqrt(dc) * dc * 1.25, vec3(1.18), smoothstep(.04, .6, rl)) * (rl > .9 ? 1.6 / (rl + .7) : 1.), tMetal);
      float ms = max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)); totalSpecular *= mix(1., ms > 1. ? (1. + (ms - 1.) * .22 / (1. + (ms - 1.) * .07)) / ms : 1., tMetal); }
      // 边缘光：跟天光走，朝上的一侧更亮
      if (tMetal < 1.) {
      float k = tKind < .5 ? .75 : tKind < 1.5 ? 1.25 : tKind < 2.5 ? 2.6 : tKind < 5.5 ? .5 : tKind < 6.5 ? .8 : tKind < 7.5 ? .9 : tKind < 8.5 ? .7 : tKind > 9.5 ? 1.9 : 0.;
      if (tKind > 1.5 && tKind < 2.5) totalDiffuse *= .62 + .5 * f1; // 丝绒正对着看发暗
      totalDiffuse += sky * mix(dc, vec3(1.), .2) * f1 * f1 * mix(f1, 1., .35) * k * (.55 + .45 * up) * (1. - tMetal); }
    #ifdef TOY_HI
      if (tCoat > .01) { float fc = (.045 + .6 * f3 * f1 * f1) * tCoat; tEnv = .85; vec3 cr = getIBLRadiance(geometryViewDir, normalize(mix(nonPerturbedNormal, normal, .35)), tCoatR); cr *= 2.6 / (max(max(cr.r, cr.g), cr.b) + 2.6);
        totalDiffuse *= 1. - fc; totalSpecular = totalSpecular * (1. - fc) + cr * fc + tCoatSpec; }
    #endif
      if (tKind > 8.5 && tKind < 9.5) { // 宝石：视线按红绿蓝三种折射率进切面，再从亭部弹上来。每个切面明暗跳变、随视角翻动，边上带一点火彩
        tEnv = 1.; vec3 wn = transformDirectionByInverseViewMatrix(normal, viewMatrix), q = vec3(.445, .415, .385), acc; float amb = clamp(.45 + dot(sky, vec3(.5)), .5, 1.05);
        for (int i = 0; i < 3; i++) { vec3 r = transformDirectionByInverseViewMatrix(refract(-geometryViewDir, normal, q[i]), viewMatrix); r = reflect(r, normalize(vec3(-wn.x, 1.1, -wn.z))); acc[i] = .5 + .5 * sin(dot(r, vec3(8.3, 5.1, 9.7)) + dot(wn, vec3(6.1, 2.3, 4.7))); }
        acc = acc * acc * (3. - 2. * acc); float fl = dot(acc, vec3(.333));
        vec3 er = getIBLRadiance(geometryViewDir, normal, .05); er *= 1.2 / (max(max(er.r, er.g), er.b) + 1.2);
        totalDiffuse = (mix(dc * dc * .2 + dc * .06, dc * 1.05 + .02, acc) + max(acc - fl, 0.) * .4 + smoothstep(.93, 1., fl) * mix(dc, vec3(1.), .55) * .45) * amb;
        totalSpecular = min(totalSpecular, vec3(.35)) + er * (.045 + .6 * f3 * f1); }
    }
    // 高光封顶：远处的小车、镜面小零件不会冒出一整团泛光
    float ms = max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)); if (ms > 2.5) totalSpecular *= (2.5 + (ms - 2.5) / (1. + (ms - 2.5) * .35)) / ms; if (!(ms < 1e8)) totalSpecular = vec3(0.);
  }
  #include <transmission_fragment>`;

/** 改写标准材质的着色器 */
export function patchToy(sh, hi) {
  // 人物用蒙皮，静态预览用普通顶点色。沿用 three 已经分好的程序，让楼房、招牌和实例不传发丝方向。
  const cast = sh.toyCast || sh.skinning || sh.vertexColors && !sh.map && !sh.instancing;
  const def = (hi ? '#define TOY_HI\n' : '') + (cast ? '#define TOY_CAST\n' : '');
  let v = sh.vertexShader, f = sh.fragmentShader;
  v = sub(v, '#include <common>', def + '#include <common>' + VERT_PARS);
  v = sub(v, '#include <color_vertex>', '#include <color_vertex>\n  vPbr = pbr.x > 0. ? pbr : uDef;');
  v = sub(v, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + VERT_NORMAL);
  v = sub(v, '#include <common>', '#include <common>' + NUDGE_VERT_PARS); v = sub(v, '#include <project_vertex>', '#include <project_vertex>' + NUDGE_VERT); // 撞到的东西晃一晃
  sh.vertexShader = sub(v, '#include <begin_vertex>', '#include <begin_vertex>' + VERT_POS);
  f = sub(f, '#include <common>', def + '#include <common>' + FRAG_PARS);
  f = sub(f, '#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + FOLLOW);
  f = sub(f, '#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('* envMapIntensity', '* mix(envMapIntensity, uMetalEnv, tEnv)'));
  f = sub(f, '#include <lights_physical_pars_fragment>', sub(THREE.ShaderChunk.lights_physical_pars_fragment, 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', DIRECT + '\n  reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );'));
  f = sub(f, '#include <color_fragment>', '#include <color_fragment>' + FRAG_COLOR);
  f = sub(f, '#include <roughnessmap_fragment>', FRAG_ROUGH + '\n#ifdef USE_ROUGHNESSMAP\n  roughnessFactor *= texture2D(roughnessMap, vRoughnessMapUv).g;\n#endif');
  f = sub(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = tMetal;');
  f = sub(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAG_NORMAL);
  f = sub(f, '#include <common>', '#include <common>' + NUDGE_FRAG_PARS); f = sub(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + NUDGE_FRAG + '\n  totalEmissiveRadiance += diffuseColor.rgb * (max(vPbr.z, 0.) * uGlow + tMetal * .1);');
  sh.fragmentShader = sub(f, '#include <transmission_fragment>', FRAG_FINAL);
}
