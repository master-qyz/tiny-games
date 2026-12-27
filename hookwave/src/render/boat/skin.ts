// 船、人、竿共用的一份受光着色器：按顶点上的材质编号（geo.ts 的 K）取纹理层与算法。一艘船一次绘制全靠它。
import * as THREE from 'three';
import { U, patchMaterial, type Quality } from '../shared';
import { atlasTexture } from './art';
import { detailTexture } from './tex';
import { LAY, TILE_M } from './geo';

export interface SkinUniforms { uDet: { value: THREE.Texture }; uAtlas: { value: THREE.Texture }; uLiv: { value: THREE.Texture | null }; /** 船灯亮度 0..1 */ uGlow: { value: number }; /** 灯串与软物的摆动：xz 横摆（船身坐标，每米权重），y 旗子的抖幅，w 旗子的风向角 */ uSway: { value: THREE.Vector4 }; /** 船身坐标里吃水线的高度修正（悬浮、抬翼时船离开水面） */ uWl: { value: number } }
let blank: THREE.DataTexture | null = null;
const white = () => { if (!blank) { blank = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); blank.needsUpdate = true; } return blank; };
export const skinUniforms = (q: Quality): SkinUniforms => ({ uDet: { value: detailTexture(q.level === 'low' ? 256 : 512) }, uAtlas: { value: atlasTexture() }, uLiv: { value: white() }, uGlow: { value: 0 }, uSway: { value: new THREE.Vector4() }, uWl: { value: 0 } });

const fl = (x: number) => x.toFixed(3);
const VP = `attribute vec4 aC, aM, aW; attribute vec2 aT; varying vec4 vC, vM; varying vec2 vT; varying vec3 vLp; uniform vec4 uBeat, uSway;`;
const VS = /* glsl */ `vC = aC; vM = aM; vT = aT;
{ int k_ = int(aM.x * 255.0 + 0.5);
  if (k_ == 13) transformed += vec3(sin(aT.x), 0.0, cos(aT.x)) * aT.y * uBeat.x; // 纸盆跟着底鼓前后走
  if (aW.x != 0.0) transformed.xz += uSway.xz * aW.x;
  if (aW.y != 0.0) { float a_ = uTime * 9.0 - aW.y * 7.0 + aW.z * 6.2832, s_ = sin(a_) + 0.4 * sin(a_ * 1.7 + 1.3), d_ = aW.y * uSway.y; vec3 sd_ = vec3(cos(uSway.w), 0.0, -sin(uSway.w)), al_ = vec3(sin(uSway.w), 0.0, cos(uSway.w));
    transformed += sd_ * s_ * d_ * 0.16 + vec3(0.0, s_ * d_ * 0.05, 0.0);
    #ifndef FLAT_SHADED
    vNormal = normalize(normalMatrix * normalize(sd_ - al_ * cos(a_) * 0.5 * uSway.y)); // 旗面的明暗跟着波走，不然只是一片会动的平板
    #endif
  }
}
vLp = transformed;`;
const FP = `
uniform mediump sampler2DArray uDet; uniform sampler2D uAtlas, uLiv; uniform vec3 uSunCol; uniform vec4 uBeat; uniform float uGlow, uWl, uNight;
varying vec4 vC, vM; varying vec2 vT; varying vec3 vLp;
float bAo, bMe, bX, bClr, mac_; int bK; vec2 bG, bDx, bDy; vec3 bEm;
const float BS[8] = float[8](${TILE_M.map(fl).join(', ')}); const int BL[19] = int[19](${LAY.join(', ')});
float bh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 bIri(float t) { return 0.5 + 0.5 * cos(6.2832 * (t + vec3(0.0, 0.33, 0.67))); }`;
const FRAG = /* glsl */ `
bK = int(vM.x * 255.0 + 0.5); bMe = vM.z; bX = vM.w; bAo = vC.a; bEm = vec3(0.0); bClr = 0.0;
{
  vec3 al = vC.rgb * vC.rgb; float ro = vM.y, W = fwidth(vT.x) + fwidth(vT.y) + 1e-5; bDx = dFdx(vT); bDy = dFdy(vT); int lay = BL[bK]; vec2 t = vT; float amt = 1.0;
  bool raw = bK == 4 || bK == 8 || bK == 9 || bK == 13 || bK == 15 || bK == 17 || bK == 18;
  if (raw) { t = vec2(vLp.z + vLp.y * 0.31, vLp.y - vLp.x * 0.83) / (lay == 1 ? BS[1] : 0.9); bDx = dFdx(t); bDy = dFdy(t); }
  if (bK == 8 || bK == 18) { vec4 a = textureGrad(uAtlas, vT, dFdx(vT), dFdy(vT)); vec3 q = a.rgb / max(a.a, 1e-3); al = mix(al, q * q * (0.82 + 0.0 * q), a.a); if (bK == 8) bEm = al * a.a * bX * uGlow * 3.0; }
  else if (bK == 9) { al = texture(uLiv, vT).rgb * 0.86; float hi = max(al.r, max(al.g, al.b)), lo = min(al.r, min(al.g, al.b)); // 夜里涂装的亮色条自己发光（夜光漆），随拍一明一暗；白与深底不亮
    float g = smoothstep(0.18, 0.4, dot(al, vec3(0.2126, 0.7152, 0.0722))) * smoothstep(0.55, 0.85, (hi - lo) / max(hi, 1e-3)); bEm = al * al * g * uGlow * uNight * (0.75 + 0.35 * uBeat.x * (0.5 + 0.5 * sin(vLp.z * 1.7))); }
  vec4 d = textureGrad(uDet, vec3(t, float(lay)), bDx, bDy); vec2 sl = (d.ba * 2.0 - 1.0) * BS[lay]; vec4 mac = texture(uDet, vec3(vec2(vLp.z + vLp.y * 0.31, vLp.y - vLp.x * 0.83) * 0.31, 0.0)); mac_ = mac.r;
  if (bK == 0 || bK == 1 || bK == 8 || bK == 9 || bK == 15) { amt = 0.3; if (bK == 0) { bClr = bX; } else { bClr = 1.0; if (bK == 1 && bMe > 0.0) { float s = bh(floor(vLp.x * 260.0) + floor(vLp.y * 260.0) * 7.0 + floor(vLp.z * 260.0) * 57.0); al *= 1.0 + bMe * (s - 0.4) * 0.5; } } }
  if (bK == 11) al *= vec3(1.08, 0.97, 0.86); // 皮肤偏暖，蓝天的环境光才不会把脸照成灰的
  if (bK == 1 || bK == 9) { // 漆：旧船蹭花的地方发乌，新船几乎看不出
    float sc = smoothstep(0.62, 0.7, mac.r + (d.r - 0.5) * 0.4) * vM.y; ro += sc * 0.5; }
  if (bK == 4) { float f = abs(fract(vT.y) - 0.5) * 2.0, w = fwidth(vT.y) * 2.0 + 1e-4, g = smoothstep(0.90 - w, 0.96 + w * 0.3, f) * min(1.0, 0.1 / w); al = mix(al, bMe > 0.5 ? vec3(0.62) : al * 0.32, g); ro = mix(ro, 0.9, g); bG.y = 0.0; }
  if (bK == 12) { float o = 1.0 - smoothstep(0.1, 0.22, d.r); al = mix(al, vec3(0.004), o); ro = mix(ro, 1.0, o); bAo *= 1.0 - o * 0.7; }
  if (bK == 17) { vec2 f = abs(fract(vT) - 0.5) * 2.0; float w = W * 1.6, e = max(f.x, f.y), g = smoothstep(0.90 - w, 0.95 + w, e), h = smoothstep(0.80, 0.96, abs(fract(vT.x * 5.0) - 0.5) * 2.0) * (1.0 - clamp(W * 6.0, 0.0, 1.0)); al = mix(al, vec3(0.42, 0.5, 0.6), g * 0.75 + h * 0.18); bClr = 1.0; ro = 0.18; }
  if (bK == 15) { // LED 屏：均衡器、声波、滚动箭头，像素格
    vec2 g = vec2(48.0, 27.0), c = (floor(vT * g) + 0.5) / g, px = abs(fract(vT * g) - 0.5); float dot_ = mix(1.0 - smoothstep(0.30, 0.46, max(px.x, px.y)), 0.72, clamp(W * 24.0, 0.0, 1.0)); vec3 e = vec3(0.0); float T = uTime;
    if (bX < 0.4) { float i = floor(c.x * 12.0), s = 0.5 + 0.5 * sin(i * 1.7 + T * 1.3), h = 0.14 + 0.36 * s + 0.4 * (i < 4.0 ? uBeat.x : i < 8.0 ? uBeat.y : uBeat.z); e = step(c.y, h) * step(0.14, fract(c.x * 12.0)) * mix(vec3(1.0, 0.1, 0.35), mix(vec3(1.0, 0.6, 0.05), vec3(0.05, 0.95, 0.8), clamp(c.x * 2.0 - 1.0, 0.0, 1.0)), clamp(c.x * 2.0, 0.0, 1.0)); }
    else if (bX < 0.7) { for (int i = 0; i < 3; i++) { float k = float(i), y = 0.5 + 0.22 * sin(c.x * (9.0 + k * 4.0) + T * (1.2 + k * 0.5)) * (0.4 + uBeat.w + 0.4 * uBeat.x); e += bIri(k * 0.27 + 0.55) * smoothstep(0.09, 0.02, abs(c.y - y)); } }
    else { float r = length((c - 0.5) * vec2(1.78, 1.0)), w = fract(r * 3.2 - T * 0.22); e = bIri(r * 0.8 - T * 0.05) * smoothstep(0.55, 0.9, w) * smoothstep(1.05, 0.4, r); }
    al = vec3(0.012); ro = 0.25; bEm = e * dot_ * (1.1 + 1.2 * uGlow); }
  al *= mix(1.0, d.r * 2.0, amt * (bK == 11 ? 0.15 : bK == 10 ? 0.0 : 1.0)); if (bK != 10 && bK != 11 && bK != 15) al *= 0.93 + mac.r * 0.14; ro += (d.g - 0.5) * 0.35 * amt * (bClr > 0.5 ? 0.35 : 1.0); bG = sl * (bK == 10 || bK == 11 ? 0.0 : bClr > 0.5 ? 0.06 : bK == 0 ? 0.3 : 1.0);
  if (bK == 2 && bX > 0.0) { al = mix(al, vec3(0.62, 0.66, 0.7), bX); ro = mix(ro, 0.28, bX); bEm = vec3(0.75, 0.85, 1.0) * bX * uGlow * 0.16; } // 反光条
  if (bK == 18 && bX > 0.0) bEm = al * bX * uGlow * 0.5;
  float hgt = vWp.y - uWl, wl = 1.0 - smoothstep(0.03, 0.30, hgt + (mac.r - 0.5) * 0.24);
  if (bK != 10 && bK != 11 && bK != 15) { al *= mix(1.0, 0.6, wl * (bK == 9 || bClr > 0.5 ? 0.45 : 1.0)); ro = mix(ro, 0.12, wl * 0.85); al *= 1.0 - uWet * 0.3 * (bClr > 0.5 || bK == 6 ? 0.2 : 1.0); ro = mix(ro, 0.16, uWet * 0.6); }
  if (bK == 9) al = mix(al, al * vec3(0.55, 0.72, 0.6), (1.0 - smoothstep(-0.12, 0.05, hgt + (mac.r - 0.5) * 0.1)) * 0.7);
  diffuseColor.rgb = al; roughnessFactor = clamp(ro, 0.045, 1.0);
}`;
const NRM = /* glsl */ `
metalnessFactor = bK == 6 ? max(bMe, 0.85) : bK == 0 ? bMe : 0.0;
{ vec3 P = -vViewPosition, sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  vec3 bn = abs(det) * normal - sign(det) * (dot(bG, bDx) * r1 + dot(bG, bDy) * r2); float bl = dot(bn, bn); if (bl > 1e-26) normal = bn * inversesqrt(bl); } // 侧立的细面导数会归零，硬归一化就是坏像素
vec3 bN = inverseTransformDirection(normal, viewMatrix);
if (bK == 1 && bX > 0.0) { float f = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 ir = bIri(f * 1.25 + vLp.z * 0.035 + bN.y * 0.3 + mac_ * 0.2); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.35 + 1.25 * ir), bX * (0.35 + 0.5 * pow(1.0 - f, 1.5))); totalEmissiveRadiance += ir * diffuseColor.rgb * bX * pow(1.0 - f, 2.5) * (uSkyAmb * 0.8 + 0.12 * uGlow); } // 珠光：颜色随视角转
if (uSnow > 0.0 && bK != 10 && bK != 15) { float s = uSnow * smoothstep(0.45, 0.8, bN.y) * bAo; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), s); roughnessFactor = mix(roughnessFactor, 0.8, s); }`;
const EMI = /* glsl */ `
{ totalEmissiveRadiance += bEm;
  if (bK == 10) { int m = int(bMe * 255.0 + 0.5); float k = m == 0 ? uGlow : m == 1 ? 1.0 : 0.62 + 0.38 * (m == 2 ? uBeat.x : m == 3 ? uBeat.y : m == 4 ? uBeat.z : uBeat.w); diffuseColor.rgb *= 0.55; totalEmissiveRadiance += diffuseColor.rgb * bX * 14.0 * k * mix(0.55, 1.0, max(uGlow, 0.0)); }
  else if (bK == 11) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.52, 0.36) * (dot(uSkyAmb, vec3(0.333)) * 0.55 + dot(uSunCol, vec3(0.333)) * hwSun_ * 0.09); // 皮下透出来的暖光
  else if (bK == 3 && bX > 0.0) totalEmissiveRadiance += diffuseColor.rgb * bX * (uSunCol * hwSun_ * max(dot(-bN, uSunDir), 0.0) * 0.3 + uSkyAmb * 0.12);
  else if (bK == 16 && bX > 0.0) totalEmissiveRadiance += vec3(1.0, 0.62, 0.26) * bX * uGlow * uGlow * 1.6; }`;
/** kind：hull 船与道具（高光吃局部灯）；man 人（包裹漫反射与轮廓光） */
export function skinMaterial(u: SkinUniforms, o: { side?: THREE.Side; man?: boolean } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide });
  patchMaterial(m, { gloss: true, react: 0.5, wrap: o.man ? 0.25 : 0, rim: o.man ? 0.6 : 0.12, vertPars: VP, vert: VS, fragPars: FP, frag: FRAG, fragNormal: NRM, fragEmissive: EMI, uniforms: u as unknown as Record<string, { value: unknown }> });
  const pre = m.onBeforeCompile, key = m.customProgramCacheKey() + '|boat2';
  m.onBeforeCompile = (s, r) => {
    pre.call(m, s, r); // 遮蔽只该压环境光，得插在光照之后；清漆层按「底色照旧、上面多一层光滑反射」近似：介电质的底层高光本来就看不见
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(0.085), clamp(bClr, 0.0, 1.0)); material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= bAo; reflectedLight.indirectSpecular *= bAo * bAo; reflectedLight.directDiffuse *= mix(1.0, bAo, 0.3); reflectedLight.directSpecular *= bAo;');
  };
  m.customProgramCacheKey = () => key; return m;
}
/** 灯晕：朝向相机的加色圆斑，每盏自带颜色；aS = 半径与跟拍编号（同 GM） */
export function haloMaterial(u: SkinUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...(U as unknown as Record<string, THREE.IUniform>), uGlow: u.uGlow, uSway: u.uSway }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aS; attribute vec4 aL; uniform float uGlow; uniform vec4 uBeat, uSway; varying vec2 vUv; varying vec3 vK; varying float vF; void main(){ vUv = position.xy; vec4 c = modelViewMatrix * vec4(aL.xyz + vec3(uSway.x, 0.0, uSway.z) * aL.w, 1.0); float b = aS.w < -0.5 ? 1.0 : aS.w < 0.5 ? 1.0 : 0.62 + 0.38 * (aS.w < 2.5 ? uBeat.x : aS.w < 3.5 ? uBeat.y : aS.w < 4.5 ? uBeat.z : uBeat.w), s = length(aS.xyz); vK = aS.xyz / s * uGlow * b * clamp(-c.z * 0.4, 0.0, 1.0); float wy = (modelMatrix * vec4(aL.xyz, 1.0)).y + dot(viewMatrix[1].xy, position.xy) * s; vF = (wy + 0.15) / max(0.4 * s, 0.2); c.xyz += vec3(position.xy * s, s * 0.4); gl_Position = projectionMatrix * c; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vK; varying float vF; void main(){ float r = length(vUv), g = pow(max(0.0, 1.0 - r), 3.0) * smoothstep(0.0, 1.0, vF); gl_FragColor = vec4(vK * g * 0.4, 1.0); }',
  });
}
