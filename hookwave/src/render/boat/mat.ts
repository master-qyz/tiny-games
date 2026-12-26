// 船、人、竿共用的一份受光着色器：按顶点上的材质编号取纹理层，再叠拼缝、吃水线、漆面剥落、雨雪、灯笼照明。
import * as THREE from 'three';
import { GLSL_ATMOS, U, patchMaterial, type Quality } from '../shared';
import { detailTexture } from './detail';
import { TILE_M } from './mesh';

export interface BoatUniforms { uDet: { value: THREE.Texture }; uLamps: { value: THREE.Vector4[] }; uLampCol: { value: THREE.Vector3 }; uGlow: { value: number } }
export const lampCount = (q: Quality) => (q.level === 'low' ? 1 : q.level === 'mid' ? 3 : 4);
export const boatUniforms = (q: Quality): BoatUniforms => ({ uDet: { value: detailTexture(q.level === 'low' ? 256 : 512) }, uLamps: { value: Array.from({ length: lampCount(q) }, () => new THREE.Vector4(0, -999, 0, 0)) }, uLampCol: { value: new THREE.Vector3(1, 0.5, 0.18) }, uGlow: { value: 0 } });

const VP = 'attribute vec4 aC, aM; attribute vec2 aT; varying vec4 vC, vM; varying vec2 vT; varying vec3 vLp;', VS = 'vC = aC; vM = aM; vT = aT; vLp = position;';
const fl = (x: number) => x.toFixed(3);
const FP = (n: number) => `
uniform mediump sampler2DArray uDet; uniform vec4 uLamps[${n}]; uniform vec3 uLampCol, uSunCol, uSkyAmb; uniform float uGlow;
varying vec4 vC, vM; varying vec2 vT; varying vec3 vLp;
float bAo, bMe, bX; int bK; vec2 bG, bDx, bDy;
float bh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
const float BS[8] = float[8](${TILE_M.map(fl).join(', ')});`;
const FRAG = /* glsl */ `
bK = int(vM.x * 255.0 + 0.5); bMe = vM.z; bX = vM.w; bAo = vC.a;
{
  vec3 al = vC.rgb * vC.rgb; float ro = vM.y; vec2 t = vT; float seam = 0.0, paint = 0.0; int lay = bK; bG = vec2(0.0);
  vec4 mac = texture(uDet, vec3(vec2(vLp.z + vLp.y * 0.31, vLp.y - vLp.x * 0.83) * 0.23, 0.0));
  if (bK == 8 || bK == 9) { // 拼板：每块板错开纹理与色调，板缝、对接缝、钉眼
    lay = 1; float W = max(bX, 0.02), id = floor(t.y), f = t.y - id, fw = fwidth(vT.y) * W + 1e-4, ds = min(f, 1.0 - f) * W, h0 = bh(id * 1.37 + 3.1), pu = t.x / 2.9 + h0 * 5.0, pid = floor(pu), dj = (0.5 - abs(fract(pu) - 0.5)) * 2.9;
    float fx = fwidth(vT.x) + 1e-4; seam = clamp((0.0035 + fw * 0.6 - ds) / fw, 0.0, 1.0) * min(1.0, 0.011 / fw); seam = max(seam, clamp((0.003 + fx * 0.6 - dj) / fx, 0.0, 1.0) * min(1.0, 0.008 / fx) * 0.8);
    vec2 nd = vec2(dj - 0.05, (abs(f - 0.5) - 0.27) * W); float nr = length(nd); float nail = (1.0 - smoothstep(0.006, 0.0085 + fw, nr)) * min(1.0, 0.012 / fw); seam = max(seam, nail * 0.7);
    float tn = bh(id * 7.1 + pid * 3.3 + 1.0); paint = bMe; al *= mix(0.74 + 0.52 * tn, 0.92 + 0.14 * tn, paint); al = mix(al, al * vec3(1.1, 0.98, 0.84), (bh(tn * 91.0) - 0.4) * (1.0 - paint));
    bG.y = (f < 0.5 ? 1.0 : -1.0) * (1.0 - smoothstep(0.0, 0.012 + fw, ds)) * 0.55 * min(1.0, 0.02 / fw);
    t = vec2(t.x + h0 * 3.7 + pid * 0.37, t.y * W + h0 * 5.0); bMe = 0.0;
  } else if (bK == 1) { paint = bMe; bMe = 0.0; } else if (bK >= 10) lay = 0;
  bDx = dFdx(vT); bDy = dFdy(vT); if (bK == 8 || bK == 9) { bDx.y *= bX; bDy.y *= bX; }
  vec4 d = textureGrad(uDet, vec3(t, float(lay)), bDx, bDy); vec2 sl = (d.ba * 2.0 - 1.0) * BS[lay];
  float amt = bK == 11 ? 0.12 : bK == 10 ? 0.0 : mix(1.0, 0.28, paint); al *= mix(1.0, d.r * 2.0, amt); ro += (d.g - 0.5) * 0.35 * amt; bG = (bG + sl * mix(1.0, 0.35, paint) * (bK >= 10 ? 0.25 : 1.0));
  al *= 0.8 + mac.r * 0.4; ro += (mac.g - 0.5) * 0.25;
  if (paint > 0.02) { // 漆皮在板缝与磨损处剥落，露出底木
    float ch = smoothstep(0.62, 0.74, mac.r + (d.r - 0.5) * 0.55 + seam * 0.16); al = mix(al, vec3(0.15, 0.105, 0.07) * (0.6 + d.r * 0.8), ch * 0.8 * paint); ro = mix(ro, 0.85, ch); }
  al *= 1.0 - seam * 0.72; ro = mix(ro, 0.95, seam);
  if (bK == 9) { float g = 1.0 - smoothstep(-0.04, 0.24, vLp.y + (mac.r - 0.5) * 0.34); al = mix(al, al * vec3(0.42, 0.47, 0.34) + vec3(0.004, 0.008, 0.003), g * 0.85); }
  float wl = 1.0 - smoothstep(0.03, 0.34, vWp.y + (mac.r - 0.5) * 0.3); if (bK != 10 && bK != 11) { al *= mix(1.0, 0.55, wl); ro = mix(ro, 0.2, wl * 0.85); al *= 1.0 - uWet * 0.32 * (1.0 - bMe); ro = mix(ro, 0.24, uWet * 0.65); }
  diffuseColor.rgb = al; roughnessFactor = clamp(ro, 0.06, 1.0);
}`;
const NRM = /* glsl */ `
metalnessFactor = bK == 10 || bK == 3 ? 0.0 : bMe;
{ vec3 P = -vViewPosition, sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  vec3 bn = abs(det) * normal - sign(det) * (dot(bG, bDx) * r1 + dot(bG, bDy) * r2); float bl = dot(bn, bn); if (bl > 1e-26) normal = bn * inversesqrt(bl); } // 侧立的细面导数会归零，硬归一化就是坏像素
vec3 bN = inverseTransformDirection(normal, viewMatrix);
if (uSnow > 0.0 && bK != 10) { float s = uSnow * smoothstep(0.45, 0.8, bN.y) * bAo; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), s); roughnessFactor = mix(roughnessFactor, 0.8, s); }`;
const EMI = (n: number) => /* glsl */ `
{ vec3 e = vec3(0.0);
  for (int i = 0; i < ${n}; i++) { vec3 L = uLamps[i].xyz - vWp; float d2 = dot(L, L) + 1e-3; e += max(dot(bN, L) / sqrt(d2) * 0.7 + 0.3, 0.0) * uLamps[i].w / (d2 + 0.12); }
  totalEmissiveRadiance += diffuseColor.rgb * uLampCol * e * (0.35 + 0.65 * bAo);
  if (bK == 10) totalEmissiveRadiance += diffuseColor.rgb * bX * 12.0 * (bMe > 0.5 ? 1.0 : uGlow);
  else if (bK == 3 && bX > 0.0) totalEmissiveRadiance += diffuseColor.rgb * bX * (uSunCol * max(dot(-bN, uSunDir), 0.0) * 0.3 + uSkyAmb * 0.12);
}`;
export function boatMaterial(u: BoatUniforms, o: { side?: THREE.Side; opacity?: number; physical?: boolean } = {}) {
  const n = u.uLamps.value.length, m = new (o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: 0xffffff, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide });
  if (o.opacity !== undefined) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
  patchMaterial(m, { vertPars: VP, vert: VS, fragPars: FP(n), frag: FRAG, fragNormal: NRM, fragEmissive: EMI(n), uniforms: u as unknown as Record<string, { value: unknown }> });
  const pre = m.onBeforeCompile, key = m.customProgramCacheKey() + '|boat'; // 遮蔽只该压环境光，得插在光照之后
  m.onBeforeCompile = (s, r) => { pre.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= bAo; reflectedLight.indirectSpecular *= bAo * bAo; reflectedLight.directDiffuse *= mix(1.0, bAo, 0.35); reflectedLight.directSpecular *= bAo;'); };
  m.customProgramCacheKey = () => key; return m;
}

/** 缆绳：朝向相机的带状网格，画在水面之后。aP=切向 xyz + 左右号，aR=半径、沿长米数、颜色三分量 */
export function ropeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aP; attribute vec2 aR; attribute vec3 aCol; uniform vec3 uCam; uniform vec2 uRes; varying vec3 vWp, vS, vF, vCol; varying vec3 vX;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec3 t = normalize(mat3(modelMatrix) * aP.xyz), f = normalize(uCam - w.xyz); vS = normalize(cross(t, f)); vF = normalize(cross(vS, t));
      vec4 c = projectionMatrix * viewMatrix * w; float px = 1.6 * c.w / (projectionMatrix[1][1] * uRes.y), h = max(aR.x, px); vX = vec3(aP.w, aR.y / aR.x, min(1.0, aR.x / px)); w.xyz += vS * aP.w * h; vWp = w.xyz; vCol = aCol; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uSunCol, uSkyAmb, uGndAmb; varying vec3 vWp, vS, vF, vCol; varying vec3 vX; ${GLSL_ATMOS}
    void main(){ float x = clamp(vX.x, -1.0, 1.0); float a = vX.z * (1.0 - smoothstep(0.7, 1.0, abs(x)) * 0.8); vec3 n = normalize(vF * sqrt(max(0.0, 1.0 - x * x)) + vS * x); float tw = abs(fract(vX.y * 0.16 + x * 0.5) * 2.0 - 1.0);
      vec3 al = vCol * mix(1.0, 0.55 + 0.8 * tw, clamp(vX.z * vX.z - 0.2, 0.0, 1.0)); vec3 c = al * (uSunCol * max(dot(n, uSunDir), 0.0) * 0.3183 + mix(uGndAmb, uSkyAmb, n.y * 0.5 + 0.5) * 0.9); gl_FragColor = vec4(atmos(c, vWp), a); }`,
  });
}
/** 灯晕：朝向相机的加色圆斑 */
export function haloMaterial(u: BoatUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...(U as unknown as Record<string, THREE.IUniform>), uGlow: u.uGlow, uLampCol: u.uLampCol }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aS; varying vec2 vUv; varying float vK; void main(){ vUv = position.xy; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0); vK = clamp(-c.z * 0.4, 0.0, 1.0); c.xyz += vec3(position.xy * aS, aS * 0.4); gl_Position = projectionMatrix * c; }',
    fragmentShader: 'uniform vec3 uLampCol; uniform float uGlow; varying vec2 vUv; varying float vK; void main(){ float r = length(vUv), g = pow(max(0.0, 1.0 - r), 3.0); gl_FragColor = vec4(uLampCol * g * uGlow * 0.42 * vK, 1.0); }',
  });
}
