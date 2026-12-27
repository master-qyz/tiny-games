// 天穹：大气表 + 银河 + 日月 + 极光 + 云，一遍画完；同一套函数再画一张带 mip 的全景图，供倒影与环境贴图使用。
import * as THREE from 'three';
import { GLSL_ATMOS, U } from '../shared';
import { VS_QUAD } from '../post/final';
import { GLSL_PANO, GLSL_SKYLUT } from './model';
import { GLSL_CLOUDMAP } from './clouds';
import { CLEAR_HAZE } from './palette';
import { GLSL_STORM } from './storm.glsl';

/** 极光：在 100~320 千米高的几层上取样折叠的帘幕，沿视线累加，纵向射线与绿→紫的高度渐变自然出现 */
export const GLSL_AURORA = /* glsl */ `
uniform vec4 uAur; uniform float uAurS; // 强度 时间 相位 活跃度；静海配色的程度
vec3 aurora(vec3 d, float jit) {
  if (uAur.x <= 0.0 || d.y < 0.01) return vec3(0.0);
  const float R = 63.7; vec3 L = vec3(0.0); float tm = uAur.y, Tr = 1.0;
  for (int i = 0; i < ASTEPS; i++) {
    float k = (float(i) + jit) / float(ASTEPS), h = 1.0 + 2.3 * k * k * 0.62 + 0.87 * k, t = -R * d.y + sqrt(R * R * d.y * d.y + 2.0 * R * h + h * h); vec2 p = d.xz * t + vec2(3.7, -1.9) + uAur.z;
    vec2 n = textureLod(tW, p * 0.0135 + vec2(tm * 0.0011, tm * 0.0004), 0.0).ag; float bend = 1.5 * sin(p.x * 0.27 + tm * 0.05 + n.y * 4.0) + 0.55 * sin(p.x * 0.83 - tm * 0.09) + (n.x - 0.5) * 3.4;
    float q = (p.y + bend) / 3.6, id = floor(q), f = (fract(q) - 0.5) * 3.6, s = p.x + bend * 0.45 + id * 5.3;
    // 低仰角处每步横跨得比帘幕还厚，须把帘幕按步长加宽、同比减淡，否则会碎成一层层竖线
    float m = textureLod(tW, vec2(s * 0.017 + tm * 0.0016, id * 0.37 + tm * 0.0007), 0.0).a; m = smoothstep(0.42 - 0.20 * uAur.w - 0.10 * uAurS, 0.78 + 0.14 * uAurS, m); // 沿帘幕的明灭
    float ray = textureLod(tW, vec2(s * 0.115 + tm * 0.0045, id * 0.21 + 0.13 + tm * 0.0022), 0.0).a, fine = textureLod(tW, vec2(s * 0.40 - tm * 0.006, id * 0.11 + 0.71), 0.0).a; ray = 0.12 + 2.1 * smoothstep(0.36, 0.72, ray * 0.6 + fine * 0.4);
    float w0 = 0.085 + 0.10 * k, w = max(w0, 1.7 / float(ASTEPS) * length(d.xz) / max(d.y, 0.05) * 0.75), e = f / w, u = h - 1.0, top = 0.30 + 0.95 * ray * (0.6 + 0.6 * uAur.w); float prof = smoothstep(0.0, 0.07, u) * exp(-u / top * 1.9);
    float a = m * prof * (exp(-e * e) * ray * (w0 / w) + 0.10 * exp(-f * f * 2.6));
    vec3 c = mix(vec3(0.10, 1.0, 0.36), vec3(0.08, 0.62, 0.72), smoothstep(0.10, 0.55, u)); c = mix(c, vec3(0.50, 0.16, 0.95), smoothstep(0.35, 1.05, u)); c = mix(c, vec3(0.95, 0.10, 0.42), smoothstep(1.1, 2.4, u) * 0.75);
    c += vec3(0.95, 0.12, 0.55) * (1.0 - smoothstep(0.02, 0.10, u)) * 0.55 * uAur.w * ray;
    if (uAurS > 0.0) { vec3 q = mix(vec3(0.01, 0.92, 0.66), vec3(0.05, 0.42, 1.0), smoothstep(0.08, 0.42, u)); q = mix(q, vec3(0.62, 0.10, 1.0), smoothstep(0.32, 0.8, u)); c = mix(c, mix(q, vec3(1.0, 0.08, 0.56), smoothstep(0.7, 1.5, u)), uAurS); } // 静海：青绿的脚、蓝紫的身、品红的梢
    L += c * a * Tr; Tr *= 1.0 - uAurS * (1.0 - exp(-a * 3.5)); // 静海只有一两道帘：前帘挡后帘。直接相加的话青绿叠品红成一块米色的方块
  }
  return L * uAur.x * (17.0 / float(ASTEPS)) * smoothstep(0.01, 0.10, d.y);
}`;

const GLSL_DOME = /* glsl */ `
uniform sampler2D tGal, tMoon, tAur; uniform float uFlash; uniform mat3 uGalRot; uniform vec4 uMoon, uSunD; uniform vec3 uMoonX, uMoonY, uMoonL, uMoonC, uDisk, uGlow, uFlashDir, uFlashCol; uniform float uMilky, uRainFar, uTime, uClear; uniform vec4 uBow, uSheet, uAshB, uGalT; uniform vec4 uMet, uMet2;
${GLSL_ATMOS} ${GLSL_PANO} ${GLSL_SKYLUT} ${GLSL_CLOUDMAP} ${GLSL_STORM}
vec3 galaxy(vec3 d, float bias) { vec3 g = uGalRot * d; float b = asin(clamp(g.y, -1.0, 1.0)); if (abs(b) > 0.785) return vec3(0.0); vec2 uv = vec2(atan(g.z, g.x) * 0.15915494 + 0.5, b * 0.63661977 + 0.5);
  vec3 c = textureLod(tGal, uv, bias).rgb; c *= c; return mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), uGalT.w) * uGalT.rgb * 2.38; }
/** 返回无云天空；disk 为日月直视亮度，需再乘云的透射率 */
vec3 clearSky(vec3 d, float galLod, out vec3 disk) {
  vec3 dd = vec3(d.x, max(d.y, 0.0), d.z); vec3 c = skyLut(dd); disk = vec3(0.0); float cs = dot(d, uSunD.xyz), hz = smoothstep(-0.012, 0.004, d.y);
  if (uGlow.x + uGlow.y > 0.0) { // 光晕：窄、中、宽三层，越贴太阳越陡
    float a = max(cs, 0.0); disk += uGlow * (pow(a, 6000.0) * 5.0 + pow(a, 700.0) * 0.42 + pow(a, 60.0) * 0.045) * hz;
    float r = acos(clamp(cs, -1.0, 1.0)) / uSunD.w; if (r < 1.0) disk += uDisk * (0.45 + 0.55 * sqrt(1.0 - r * r)) * (1.0 - smoothstep(0.92, 1.0, r)) * hz; }
  if (uMoon.w > 0.0) { float m = dot(d, uMoon.xyz); const float MR = 0.024; vec3 v = d - uMoon.xyz; vec2 q = vec2(dot(v, uMoonX), dot(v, uMoonY)) / MR; float r2 = dot(q, q);
    disk += uMoonC * uMoon.w * (pow(max(m, 0.0), 2600.0) * 0.16 + pow(max(m, 0.0), 260.0) * 0.045 + pow(max(m, 0.0), 26.0) * 0.012) * hz;
    if (m > 0.0 && r2 < 1.06) { vec4 t = textureLod(tMoon, q / 2.04 + 0.5, 0.0); vec2 dh = vec2(textureLod(tMoon, (q + vec2(0.02, 0.0)) / 2.04 + 0.5, 0.0).a, textureLod(tMoon, (q + vec2(0.0, 0.02)) / 2.04 + 0.5, 0.0).a) - t.a;
      vec3 n = normalize(vec3(q - dh * 4.0, sqrt(max(1.0 - r2, 0.0)) + 0.02)); float l = smoothstep(-0.02, 0.35, dot(n, uMoonL)); disk += (uMoonC * t.rgb * (l * 1.35 + 0.012) * uMoon.w - 0.0) * (1.0 - smoothstep(0.96, 1.04, r2)) * hz; } }
  if (uMilky > 0.0) c += galaxy(d, galLod) * uMilky * smoothstep(0.0, 0.16, d.y) * (1.0 - 0.75 * uMoon.w * pow(max(dot(d, uMoon.xyz), 0.0), 40.0));
  return c;
}
/** 天边的霾：与 atmos() 对无穷远处的结果完全相同，远岛、海面、天三者同色收口 */
float hazeT(vec3 d) { return 1.0 - exp(-mix(1.0, ${CLEAR_HAZE.toFixed(2)}, uClear) * uFogDen * uFogHeight * exp(-max(uCam.y, 0.0) / uFogHeight) / max(d.y, 0.0015)); }
/** 彩虹：以背日点为圆心，主虹 41°，副虹 52° 次序相反；虹内比虹外亮一点（亚历山大暗带） */
vec3 bow(vec3 d) { float t = acos(clamp(-dot(d, uBow.xyz), -1.0, 1.0)) * 57.29578, a = (t - 39.6) / 3.0, b = (54.0 - t) / 4.2; vec3 c = vec3(0.0);
  if (a > 0.0 && a < 1.0) c += clamp(vec3(1.7 - abs(a - 0.92) * 4.6 + 0.5 * (1.0 - smoothstep(0.0, 0.16, a)), 1.5 - abs(a - 0.55) * 4.4, 1.5 - abs(a - 0.24) * 4.8), 0.0, 1.2) * smoothstep(0.0, 0.12, a) * (1.0 - smoothstep(0.90, 1.0, a));
  if (b > 0.0 && b < 1.0) c += clamp(vec3(1.5 - abs(b - 0.92) * 4.6, 1.4 - abs(b - 0.55) * 4.4, 1.4 - abs(b - 0.24) * 4.8), 0.0, 1.0) * smoothstep(0.0, 0.15, b) * (1.0 - smoothstep(0.88, 1.0, b)) * 0.22;
  return c + 0.07 * (1.0 - smoothstep(36.0, 40.5, t)); }
vec3 skyAll(vec3 d, vec3 aur, float galLod) {
  vec3 disk, c = clearSky(d, galLod, disk) + aur + disk; vec4 cl = cloudMap(d); stormGlow(d, cl); float az = atan(d.z, d.x) * 0.15915494;
  if (uAshB.x > 0.0 && d.y > 0.0 && d.y < 0.62) { // 火山灰云带：横着拉开的几条，底缘被熔岩与斜阳映成橙
    float n = textureLod(tW, vec2(az * 3.0 + uTime * 0.0008, d.y * 2.1 + 0.2), 0.0).a * 0.62 + textureLod(tW, vec2(az * 9.0 + uTime * 0.0015, d.y * 5.0), 0.0).a * 0.38, y = d.y + (n - 0.5) * 0.10, k = smoothstep(0.66 - 0.32 * uAshB.x, 0.86 - 0.30 * uAshB.x, n) * smoothstep(0.045, 0.13, y) * (1.0 - smoothstep(0.24, 0.50, y));
    float lo = 1.0 - smoothstep(0.06, 0.26, y); vec3 g = mix(uAshB.yzw, atmosCol(d) * vec3(1.15, 0.80, 0.72), 0.25 + 0.55 * lo * lo); c = mix(c, g, k * min(1.0, 0.35 + uAshB.x * 0.6)); }
  if (uFlash + uSheet.w > 0.0) { // 闪电从云里透出来：薄处亮、离落点近处亮。片闪只点亮一小团云
    vec3 q = normalize(vec3(d.x, max(d.y, 0.02) * 0.6, d.z)); float k = (1.0 - cl.a) * (0.25 + dot(cl.rgb, vec3(3.0)));
    if (uFlash > 0.0) { float f = max(dot(q, uFlashDir), 0.0); cl.rgb += uFlashCol * uFlash * (0.07 + 1.25 * pow(f, 22.0) + 0.34 * pow(f, 4.0)) * k; }
    if (uSheet.w > 0.0) cl.rgb += mix(uFlashCol, vec3(0.55, 0.36, 1.0), 0.35) * uSheet.w * pow(max(dot(q, uSheet.xyz), 0.0), 70.0) * k * 1.2; }
  if (uMet.w > 0.0) { vec3 a = uMet.xyz, b = uMet2.xyz, ab = b - a; float t = clamp(dot(d - a, ab) / dot(ab, ab), 0.0, 1.0); vec3 e = d - a - ab * t; float w = 0.0009 * (0.35 + t); c += vec3(0.85, 0.95, 1.0) * exp(-dot(e, e) / (w * w)) * t * t * t * uMet.w * 5.0; }
  c = c * cl.a + cl.rgb;
  float h = hazeT(d) * mix(1.0, cl.a, 0.4 * uClear); c = mix(c, atmosCol(d), h) + stormGap(d); // 晴天的远云少吃四成霾，白得出来
  if (uRainFar > 0.0 && d.y > -0.02) { // 天边的雨幕：云底垂下的几道宽帘，近地融进霾里。方位系数取整数，背后才没有接缝
    vec2 q = vec2(az * 6.0 + d.y * 0.22 + uTime * 0.0012, d.y * 0.05); float s = textureLod(tW, q, 1.0).a * 0.6 + textureLod(tW, q * vec2(3.0, 1.0) + 0.3, 1.0).a * 0.4; s = smoothstep(0.40, 0.72, s) * (1.0 - smoothstep(0.06, 0.34, d.y)) * smoothstep(-0.01, 0.04, d.y); c = mix(c, min(c, uFogCol) * 0.55, s * uRainFar * 0.65); }
  if (uBow.w > 0.0) c += bow(d) * uBow.w * (0.35 + 0.65 * dot(uFogCol, vec3(0.2126, 0.7152, 0.0722))) * smoothstep(-0.01, 0.05, d.y);
  return c;
}`;

export type Shared = Record<string, { value: unknown }>;
export function createDome(u: Shared) {
  const all = { ...u, uMask: U.uMask, uTime: U.uTime, uCam: U.uCam, uSunDir: U.uSunDir, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogBack: U.uFogBack, uFogDir: U.uFogDir, uFogDen: U.uFogDen, uFogHeight: U.uFogHeight, uFlash: U.uFlash };
  const mat = new THREE.ShaderMaterial({
    uniforms: all, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth, side: THREE.DoubleSide,
    // 视线由当前相机矩阵反求，谁拿别的相机来画（平面反射、立绘）都对
    vertexShader: 'varying vec3 vD; void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); }',
    fragmentShader: `varying vec3 vD; uniform vec2 uAurPx; uniform float uMask; ${GLSL_DOME}
    void main(){ vec3 d = normalize(vD), a = vec3(0.0); if (uAurPx.x > 0.0) { vec2 q = gl_FragCoord.xy * uAurPx, o = uAurPx * 1.5; a = (texture2D(tAur, q + o).rgb + texture2D(tAur, q - o).rgb + texture2D(tAur, q + vec2(o.x, -o.y)).rgb + texture2D(tAur, q + vec2(-o.x, o.y)).rgb) * 0.25; } gl_FragColor = vec4(min(skyAll(d, a, 0.0), vec3(400.0)), 1.0 - uMask); }`,
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.matrixAutoUpdate = false;
  const pano = new THREE.ShaderMaterial({ uniforms: all, vertexShader: VS_QUAD, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { ASTEPS: 20 },
    fragmentShader: `varying vec2 vUv; ${GLSL_DOME} ${GLSL_AURORA}
    void main(){ vec3 d = panoDir(vUv); gl_FragColor = vec4(min(skyAll(d, aurora(d, 0.5), 1.0), vec3(6.0)), 1.0); }` }); // 日面压到 6：直射光已由主光负责，环境贴图里不能再算一遍
  const aur = new THREE.ShaderMaterial({ uniforms: { ...all, uInvVP: { value: new THREE.Matrix4() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { ASTEPS: 28 },
    vertexShader: 'varying vec3 vD; uniform mat4 uInvVP; void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); vec4 v = uInvVP * vec4(position.xy, 1.0, 1.0); vD = v.xyz / v.w; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D tW; ${GLSL_AURORA} void main(){ float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); gl_FragColor = vec4(aurora(normalize(vD), j), 1.0); }` });
  return { mesh, mat, pano, aur, dispose() { g.dispose(); mat.dispose(); pano.dispose(); aur.dispose(); } };
}
