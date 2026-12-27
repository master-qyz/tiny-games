/** 灵兽材质：Lambert + 柔和半兰伯特 + 边缘光 + 贴图集花纹 + 异色/异变/受击/消散；以及环绕粒子。 */
import * as THREE from 'three';
export const TIME = { value: 0 };
export interface BeastUniforms { [k: string]: { value: any }; uTex: { value: THREE.Texture | null }; uFlash: { value: THREE.Vector4 }; uTint: { value: THREE.Vector4 }; uHue: { value: THREE.Matrix3 }; uMut: { value: THREE.Vector4 }; uMutB: { value: THREE.Color }; uDis: { value: number }; uFade: { value: number }; uGlow: { value: number }; uEdge: { value: THREE.Color }; uSize: { value: number }; uShin: { value: THREE.Vector4 } }
export const makeUniforms = (tex: THREE.Texture | null, size: number): BeastUniforms => ({ uTex: { value: tex }, uTime: TIME, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uHue: { value: new THREE.Matrix3() }, uMut: { value: new THREE.Vector4(1, .8, .3, 0) }, uMutB: { value: new THREE.Color(.09, .04, .14) }, uDis: { value: 0 }, uFade: { value: 1 }, uGlow: { value: 1 }, uEdge: { value: new THREE.Color(1, 1, 1) }, uSize: { value: size }, uShin: { value: new THREE.Vector4(1, 1, 1, 0) } });
/** 亮度保持的色相旋转矩阵 + 饱和度 */
export const hueMatrix = (deg: number, sat = 1) => {
  const a = deg * Math.PI / 180, c = Math.cos(a) * sat, s = Math.sin(a) * sat, lr = .213, lg = .715, lb = .072;
  return new THREE.Matrix3().set(lr + c * (1 - lr) + s * -lr, lg + c * -lg + s * -lg, lb + c * -lb + s * (1 - lb), lr + c * -lr + s * .143, lg + c * (1 - lg) + s * .14, lb + c * -lb + s * -.283, lr + c * -lr + s * -(1 - lr), lg + c * -lg + s * lg, lb + c * (1 - lb) + s * lb);
};
const VH = /* glsl */`attribute vec4 fx; varying vec4 vFx; varying vec2 vAt; varying vec3 vBd; uniform float uTime; uniform float uSize;\n`;
const VB = /* glsl */`
vFx = fx; vAt = uv; vBd = position / uSize;
if (fx.z > 0.) { vec3 q = vBd * 9.; float t = uTime * 5.; transformed += (normal * (sin(q.y * 1.7 + q.x + t) * .6 + sin(q.z * 1.9 - q.y - t * 1.37) * .4) + vec3(sin(q.y * 1.3 - t * .9), sin(q.x * 2.1 + t * 1.1) * .5, cos(q.y * 1.1 + t * .8)) * .5) * fx.z; }\n`;
const FH = /* glsl */`varying vec4 vFx; varying vec2 vAt; varying vec3 vBd; uniform sampler2D uTex; uniform vec4 uFlash, uTint, uMut, uShin; uniform vec3 uMutB, uEdge; uniform mat3 uHue; uniform float uDis, uFade, uGlow, uTime;
float bHash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(bHash(i), bHash(i + vec3(1, 0, 0)), f.x), mix(bHash(i + vec3(0, 1, 0)), bHash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(bHash(i + vec3(0, 0, 1)), bHash(i + vec3(1, 0, 1)), f.x), mix(bHash(i + vec3(0, 1, 1)), bHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float bIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n`;
const FC = /* glsl */`
#include <color_fragment>
if (uFade < .995 && bIgn(gl_FragCoord.xy) > uFade) discard;
float dEdge = 0.; if (uDis > 0.) { float dn = bNoise(vBd * 9.) * .7 + bNoise(vBd * 21.) * .3; if (dn < uDis * 1.05) discard; dEdge = 1. - smoothstep(0., .13, dn - uDis * 1.05); }
vec4 tx = texture2D(uTex, vAt); float tk = tx.a; if (tk > .003) diffuseColor.rgb = mix(diffuseColor.rgb, pow(tx.rgb / tk, vec3(2.2)), tk);
diffuseColor.rgb *= .91 + .18 * bNoise(vBd * vec3(15., 7., 15.)) + .06 * (bNoise(vBd * 38.) - .5);
bool isEye = vAt.x > .5 && vAt.x < .749 && vAt.y > .5 && vAt.y < .749; if (!isEye) { diffuseColor.rgb = clamp(uHue * diffuseColor.rgb, 0., 1.); if (uShin.w > 0.) { float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb = mix(diffuseColor.rgb, uShin.rgb * (mx * .96 + .02), uShin.w * (1. - smoothstep(.12, .62, (mx - mn) / (mx + .02)))); } } diffuseColor.a *= vFx.w;
float bEm = vFx.x + vFx.y * tk;
float vein = 0.; if (uMut.w > 0.) { float l = dot(diffuseColor.rgb, vec3(.3, .6, .1)); vec3 q = vBd * 5.5; q += vec3(bNoise(q + 3.), bNoise(q + 9.), bNoise(q + 17.)) * 1.6; float r = abs(bNoise(q) - .5); vein = smoothstep(.055, .012, r) * smoothstep(.27, .55, bNoise(vBd * 2.6 + 5.)); diffuseColor.rgb = mix(diffuseColor.rgb, uMutB * (.7 + l * 3.) + l * mix(vec3(.3, .16, .52), uMut.rgb, .42) * .62 + diffuseColor.rgb * .08, min(1., uMut.w * .45 + .48) * (1. - min(bEm, 1.) * .6) * (isEye ? .0 : 1.)); if (isEye) { vein = 0.; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uMut.rgb * 1.5, .55); bEm += .35; } diffuseColor.rgb = mix(diffuseColor.rgb, uMut.rgb, vein); }\n`;
const FE = /* glsl */`
#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * bEm * uGlow + uMut.rgb * vein * uMut.w * (.75 + .35 * sin(uTime * 2.4 + vBd.y * 6.)) + uEdge * dEdge * 2.;\n`;
// 半兰伯特柔化：暗部不死黑，明暗交界偏卡通
const LP = /* glsl */`
varying vec3 vViewPosition;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dl = dot( geometryNormal, directLight.direction ); float dotNL = mix( saturate( dl ), smoothstep( -.28, .62, dl ), .65 );
	reflectedLight.directDiffuse += dotNL * directLight.color * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) { reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ); }
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;
const FO = /* glsl */`
float rimK = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.2); vec3 litS = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float litL = dot(litS, vec3(.33));
outgoingLight += diffuseColor.rgb * litL * .2 + rimK * (litS * .55 + vec3(.75, .88, 1.) * litL * .55) * saturate(normal.y * .5 + .75);
float oL = dot(outgoingLight, vec3(.3, .55, .15)); outgoingLight = mix(outgoingLight, uTint.rgb * (oL * 1.5 + .06), uTint.a); outgoingLight = mix(outgoingLight, uFlash.rgb * 1.25, uFlash.a);
#include <opaque_fragment>\n`;
const patch = (m: THREE.Material, U: BeastUniforms) => {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = VH + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + VB);
    s.fragmentShader = FH + s.fragmentShader.replace('#include <color_fragment>', FC).replace('#include <emissivemap_fragment>', FE).replace('#include <lights_lambert_pars_fragment>', LP).replace('#include <opaque_fragment>', FO);
  };
  m.customProgramCacheKey = () => 'beast'; return m;
};
const glass = (side: THREE.Side) => new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side, depthWrite: false });
/** [实体, 琉璃背面, 琉璃正面]。琉璃先背后正画两遍；不用双面材质，three 会为它每帧来回改两次材质、重算两次着色器键，八九只聚在一起就是一两毫秒的脚本 */
export const bodyMaterials = (U: BeastUniforms) => [patch(new THREE.MeshLambertMaterial({ vertexColors: true }), U), patch(glass(THREE.BackSide), U), patch(glass(THREE.FrontSide), U)];

// ───────── 粒子 ─────────
let spr: THREE.CanvasTexture | null = null;
export const SPR = ['dot', 'star', 'leaf', 'flake', 'bubble', 'petal', 'gear', 'flame', 'wisp', 'drop', 'bolt', 'puff', 'soul', 'spark', 'note', 'ring'] as const;
export type Spr = (typeof SPR)[number];
export const sprites = () => { // 4x4 图集，白色形状
  if (spr) return spr; const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d')!; const T = Math.PI * 2;
  const D: Record<Spr, () => void> = {
    dot() { const q = g.createRadialGradient(0, 0, 0, 0, 0, 28); q.addColorStop(0, '#fff'); q.addColorStop(.25, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); },
    star() { const q = g.createRadialGradient(0, 0, 0, 0, 0, 14); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 4.2 : i % 4 ? 17 : 28, a = i / 8 * T; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.fill(); },
    leaf() { g.beginPath(); g.moveTo(0, -25); g.quadraticCurveTo(20, -4, 0, 25); g.quadraticCurveTo(-20, -4, 0, -25); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 22); g.stroke(); },
    flake() { g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.rotate(T / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -23); g.moveTo(-7, -21); g.lineTo(0, -13); g.lineTo(7, -21); g.stroke(); } },
    bubble() { const q = g.createRadialGradient(0, 0, 12, 0, 0, 25); q.addColorStop(0, 'rgba(255,255,255,.08)'); q.addColorStop(.8, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 25, 0, T); g.fill(); g.beginPath(); g.ellipse(-9, -10, 6, 4, -.7, 0, T); g.fillStyle = '#fff'; g.fill(); },
    petal() { g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-26, 4, -16, -24, 0, -14); g.bezierCurveTo(16, -24, 26, 4, 0, 24); g.fill(); },
    gear() { g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 14, 0, T); g.stroke(); for (let i = 0; i < 8; i++) { g.rotate(T / 8); g.fillRect(-4.5, -26, 9, 10); } },
    flame() { const q = g.createRadialGradient(0, 8, 2, 0, 2, 26); q.addColorStop(0, '#fff'); q.addColorStop(.6, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,.1)'); g.fillStyle = q; g.beginPath(); g.moveTo(3, -28); g.bezierCurveTo(6, -10, 20, -2, 17, 12); g.bezierCurveTo(13, 27, -13, 27, -17, 12); g.bezierCurveTo(-18, 0, -6, -6, 3, -28); g.fill(); },
    wisp() { const q = g.createRadialGradient(0, 0, 0, 0, 0, 30); q.addColorStop(0, 'rgba(255,255,255,.6)'); q.addColorStop(.5, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); },
    drop() { const q = g.createLinearGradient(0, -24, 0, 22); q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -25); g.bezierCurveTo(8, -8, 16, 0, 15, 9); g.bezierCurveTo(13, 25, -13, 25, -15, 9); g.bezierCurveTo(-16, 0, -8, -8, 0, -25); g.fill(); },
    bolt() { g.beginPath(); g.moveTo(6, -27); g.lineTo(-13, 4); g.lineTo(-2, 3); g.lineTo(-7, 27); g.lineTo(14, -7); g.lineTo(2, -5); g.closePath(); g.fill(); },
    puff() { for (const [x, y, r] of [[-9, 4, 13], [8, 6, 12], [0, -7, 13]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); } },
    soul() { const q = g.createRadialGradient(0, 8, 0, 0, 6, 22); q.addColorStop(0, '#fff'); q.addColorStop(.4, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(6, -29); g.bezierCurveTo(-4, -16, 22, -8, 18, 10); g.arc(0, 9, 18, 0, Math.PI); g.bezierCurveTo(-20, -8, 2, -8, 6, -29); g.fill(); },
    spark() { g.lineWidth = 3.5; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-24, 6); g.lineTo(-8, -8); g.lineTo(-2, 6); g.lineTo(10, -9); g.lineTo(13, 3); g.lineTo(25, -7); g.stroke(); },
    note() { g.beginPath(); g.ellipse(-6, 16, 9, 7, -.4, 0, T); g.fill(); g.fillRect(0, -22, 3.5, 38); g.fillRect(0, -22, 14, 6); },
    ring() { g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 22, 0, T); g.stroke(); },
  };
  SPR.forEach((k, i) => { g.save(); g.beginPath(); g.rect(i % 4 * 64, (i >> 2) * 64, 64, 64); g.clip(); g.translate(i % 4 * 64 + 32, (i >> 2) * 64 + 32); g.fillStyle = g.strokeStyle = '#fff'; D[k](); g.restore(); });
  spr = new THREE.CanvasTexture(cv); spr.flipY = false; spr.premultiplyAlpha = true; return spr;
};
/** 粒子运动参数：rise 上升速度 orbit 公转 r0..r1 半径 h0..h1 高度(均相对体型) */
export interface AuraDef { s: Spr; n: number; size: number; rise?: number; orbit?: number; r0: number; r1: number; h0: number; h1: number; add?: number; wob?: number; spin?: number; tw?: number; a?: number; c: ('glow' | 'accent' | 'belly' | 'main' | 'eye' | string)[] }
const PV = /* glsl */`
attribute vec4 seed; attribute vec3 pc; uniform float uTime, uH, uS; uniform vec4 uM, uR; uniform vec4 uP; varying vec3 vC; varying float vA; varying float vRot;
#include <fog_pars_vertex>
void main() {
  float t = uTime + seed.x * 40.; float span = uR.w - uR.z; float h = uR.z + seed.y * span; float a = 1.;
  if (uM.x != 0.) { float k = fract(seed.y + t * uM.x / span); h = uR.z + k * span; a = smoothstep(0., .18, k) * smoothstep(1., .72, k); }
  float ang = seed.z * 6.2832 + t * uM.y * (.7 + .6 * seed.w); float rr = mix(uR.x, uR.y, seed.w) * (1. + uM.z * .25 * sin(t * 1.3 + seed.x * 9.));
  vec3 p = vec3(sin(ang) * rr, h + uM.z * .06 * sin(t * 1.7 + seed.z * 20.), cos(ang) * rr) * uS; p.x += sin(t * 2.1 + seed.y * 11.) * uM.z * .05 * uS;
  a *= mix(1., .5 + .5 * sin(t * 3. + seed.w * 30.), uM.w); vA = a * uP.y; vC = pc; vRot = seed.x * 6.28 + t * uP.z * (seed.y > .5 ? 1. : -1.);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; gl_PointSize = clamp(uP.x * uS * length(modelMatrix[0].xyz) * (.65 + .7 * seed.w) * uH * projectionMatrix[1][1] * .5 / -mvPosition.z, 1., 128.);
  #include <fog_vertex>
}`;
const PF = /* glsl */`
uniform sampler2D uTex; uniform float uK; uniform vec4 uP; uniform float uFade; varying vec3 vC; varying float vA; varying float vRot;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord - .5; float c = cos(vRot), s = sin(vRot); q = mat2(c, s, -s, c) * q; if (abs(q.x) > .49 || abs(q.y) > .49) discard;
  vec4 t = texture2D(uTex, (vec2(mod(uK, 4.), floor(uK / 4.)) + q + .5) * .25); float a = t.a * vA * uFade; if (a < .01) discard;
  gl_FragColor = vec4(vC, 1.);
  #include <fog_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - uP.w));
}`;
const sizeV = new THREE.Vector2();
export class AuraPoints extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  constructor(d: AuraDef, cols: THREE.Color[], scale: number, seed = 1) {
    const n = d.n, sd = new Float32Array(n * 4), pc = new Float32Array(n * 3); let s = seed * 7919 + 13; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { sd[i * 4] = R(); sd[i * 4 + 1] = (i + R()) / n; sd[i * 4 + 2] = R(); sd[i * 4 + 3] = R(); cols[i % cols.length].toArray(pc, i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(sd, 4)); g.setAttribute('pc', new THREE.BufferAttribute(pc, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, scale * (d.h0 + d.h1) / 2, 0), scale * (Math.max(d.r1, (d.h1 - d.h0) / 2) + .4));
    super(g, new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: TIME, uH: { value: 720 }, uS: { value: scale }, uTex: { value: sprites() }, uK: { value: SPR.indexOf(d.s) }, uFade: { value: 1 }, uM: { value: new THREE.Vector4(d.rise ?? 0, d.orbit ?? 0, d.wob ?? 0, d.tw ?? 0) }, uR: { value: new THREE.Vector4(d.r0, d.r1, d.h0, d.h1) }, uP: { value: new THREE.Vector4(d.size, d.a ?? 1, d.spin ?? 0, d.add ?? 1) } } }));
    this.renderOrder = 3; this.onBeforeRender = (r) => { const rt = r.getRenderTarget(); this.material.uniforms.uH.value = rt ? rt.height : r.getDrawingBufferSize(sizeV).y; };
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
const halo = new Map<string, THREE.SpriteMaterial>(); let haloT: THREE.CanvasTexture | null = null;
/** 发光光晕（灯笼、灯芯），按颜色共享材质 */
export const haloMaterial = (c: THREE.Color, k = 1) => {
  const key = c.getHexString() + k.toFixed(2); let m = halo.get(key); if (m) return m;
  if (!haloT) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.18, 'rgba(255,255,255,.55)'); q.addColorStop(.5, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); haloT = new THREE.CanvasTexture(cv); }
  m = new THREE.SpriteMaterial({ map: haloT, color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .75 * k }); halo.set(key, m); return m;
};
