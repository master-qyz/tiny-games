// 搁浅的小船与船上的人：斜卡在水道口挥手求救，被拽出来，自己突突突开进内湾停下；连同求救的红烟、卡着它的漂木、水道口的一对旗标。
// 规则换状态时位置会跳（停船那一下），这里记住差多少、慢慢补上，画面上永远是连着走的。
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import { TEX } from '../src/render/fx/atlas';
import { GLSL_LIGHT, fxMaterial, rnd, rr, type C3 as F3 } from '../src/render/fx/core';
import { SH } from '../src/render/fx/shards';
import { LAYER } from '../src/render/shared';
import { Rng } from '../src/core/rng';
import { P as POP } from '../ride/splash';
import type { SeaEvent, SeaState } from './api';
import type { Fx } from './fx';
import { GATE, at } from './map';
import { PART, Pen, SWAY, hex, paint, type C3, type V3 } from './set-pen';

const PLANK = ['#FFD23F', '#19C2C9', '#F4F1E6', '#C98B4E'].map(hex) as unknown as F3[], PARTY = ['#FF4F93', '#FFD23F', '#1FC8D8', '#8BE04A', '#FFFFFF'].map(hex) as unknown as F3[], GOLD: F3 = [1, 0.7, 0.12], RED: F3 = [1, 0.16, 0.2];
/** 旗与彩旗串：uFlag 从 0 长到 1；叶子那套摆动顺带给它们用 */
const HULL_V = /* glsl */ `int k_ = int(aP.x + 0.5); if (k_ == ${PART.flag}) { transformed = mix(vec3(0.78, 2.95, 2.0), transformed, uFlag); float w_ = clamp((transformed.x - 0.78) / 1.7, 0.0, 1.0); transformed.z += sin(uTime * 7.0 - w_ * 5.0) * 0.2 * w_; transformed.y -= 0.12 * w_ * (1.0 + sin(uTime * 5.0 - w_ * 4.0)); } else if (k_ == ${PART.bunting}) transformed = mix(vec3(0.78, 2.9, 2.0), transformed, smoothstep(0.0, 1.0, uFlag)); ${SWAY}`;

/** 船身：头朝 -z，水线在 y=0。板条一道一道分开上色，边才干脆 */
function hull(): THREE.BufferGeometry {
  const p = new Pen(31), L = 2.75, half = (t: number) => 0.98 * (1 - Math.max(0, (t - 0.35) / 0.65) ** 2.3) * lerp(0.84, 1, smooth(0, 0.35, t)), top = (t: number) => 0.62 + 0.42 * t ** 2.4, keel = (t: number) => -0.34 + 0.55 * Math.max(0, t - 0.6) ** 1.5 / 0.25;
  const pt = (t: number, s: number, q = 0): V3 => { const a = Math.abs(s), b = Math.max(0.02, half(t) - q), y0 = keel(t) + q, y1 = top(t); return [Math.sign(s) * b * Math.sin(a * Math.PI * 0.5) ** 0.75, lerp(y0, y1, a ** 1.9), lerp(L, -L, t) - 0.35 * a ** 2 * t ** 3]; };
  const strake = (s0: number, s1: number, c: C3 | string, q = 0, k = 1) => { for (const e of [1, -1]) { p.ink(c, PART.still); p.m[3] = 255 * k; p.grid(2, 14, (u, v) => pt(v, e * lerp(s0, s1, u), q), { flip: (e > 0) !== (q > 0) }); } };
  strake(0.001, 0.6, '#E8432E'); strake(0.6, 0.66, '#FFFFFF'); strake(0.66, 0.84, '#FFC61A'); strake(0.84, 0.93, '#12B5C4'); strake(0.93, 1, '#FFC61A'); strake(0.5, 1, '#FFEFD0', 0.07, 0.86);
  // 尾板、甲板、横座、船舷
  const rim = (q: number, y: number) => [-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1].map((s) => { const o = pt(0, s || 0.001, q); return [o[0], Math.max(o[1], y), o[2]] as V3; }); p.ink('#12B5C4'); p.m[3] = 255; p.poly(rim(0, -9), { two: true }); p.ink('#FFFFFF'); p.box(0, 0.6, L, 1.7, 0.09, 0.1, 63);
  p.ink('#D9995A', PART.still, 0.16); for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 9.6; p.box(0, 0.06, lerp(L, -L, t), (half(t) - 0.12) * 1.62, 0.05, 0.5, 63); } p.ink('#FFF6E0', PART.still, 0.05); for (const [t, w] of [[0.16, 1.42], [0.6, 1.34]] as const) p.box(0, 0.36, lerp(L, -L, t), w, 0.07, 0.34, 63);
  for (const e of [1, -1]) { p.ink('#FFFFFF'); const q = Array.from({ length: 13 }, (_, i) => pt(i / 12, e)); p.tube(q.map((o) => [o[0], o[1] + 0.02, o[2]] as V3), q.map(() => 0.062), 6, { cap: true });
    // 船头一对眼睛，讨个好彩头
    const o = pt(0.8, e * 0.74), n = 0.02; p.push(); p.move(o[0] + e * n, o[1] + 0.03, o[2]); p.rotY(e * 2.05); p.ink('#FFFFFF'); p.ball(0, 0, 0, 0.2, 0.15, 0.05); p.ink('#16213A'); p.ball(0.03 * e, 0, 0.03, 0.095, 0.105, 0.045); p.pop(); }
  // 挂在舷边的救生圈、桶、箱子
  p.push(); p.move(1.0, 0.42, 0.35); p.rotY(Math.PI / 2); for (let i = 0; i < 8; i++) { p.ink(i % 2 ? '#FFFFFF' : '#FF5A36'); p.torus(0, 0, 0, 0.27, 0.085, 4, 6, (i / 8) * TAU, ((i + 1) / 8) * TAU); } p.pop();
  p.ink('#B96BFF'); p.cyl(-0.45, 0.08, -0.5, 0.2, 0.25, 0.4, 10); p.ink('#FFF6E0'); p.cyl(-0.45, 0.46, -0.5, 0.26, 0.26, 0.05, 10); p.ink('#FF7A3D', PART.still, 0.1); p.box(0.38, 0.08, -0.65, 0.52, 0.34, 0.42, 63); p.ink('#FFD23F'); p.box(0.38, 0.42, -0.65, 0.56, 0.06, 0.46, 63);
  // 船外机
  p.ink('#FF4F93'); p.rbox(-0.12, 0.62, 2.86, 0.4, 0.46, 0.5, 0.12, { seg: 2, bottom: true }); p.ink('#FFFFFF'); p.box(-0.12, 0.78, 2.86, 0.42, 0.09, 0.52, 51); p.ink('#3A4660'); p.beam([-0.12, 0.66, 2.9], [-0.12, -0.55, 2.95], 0.13, 0.17); p.beam([-0.12, 0.82, 2.62], [-0.02, 0.88, 2.05], 0.06);
  // 旗杆：求救时顶上冒红烟，得救后挂旗
  p.ink('#8A5A34'); p.tube([[0.78, 0.2, 2.0], [0.78, 3.05, 2.0]], [0.045, 0.038], 6, { cap: true }); p.ink('#FF3B30'); p.cyl(0.78, 2.98, 2.0, 0.085, 0.075, 0.34, 8);
  for (let i = 0; i < 5; i++) { p.ink(['#FF4F93', '#FF9A3D', '#FFE14A', '#4ED86A', '#27B7F0'][i]!, PART.flag); const y1 = 2.95 - i * 0.24; p.grid(8, 1, (u, v) => [0.8 + 1.65 * u, y1 - v * 0.24, 2.0], { two: true }); }
  for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12, x = lerp(0.78, 0, t), z = lerp(2, -2.85, t), y = lerp(2.85, 1.15, t) - 1.3 * t * (1 - t); p.ink(PARTY[i % 5]!, PART.bunting); p.m[1] = 40; p.m[2] = i * 40; p.poly([[x, y, z - 0.15], [x, y, z + 0.15], [x + 0.03, y - 0.34, z]], { two: true }); }
  return p.pack();
}

/** 小人的肩（未放大前），两臂绕着它转 */
const SH_X = 0.29, SH_Y = 1.16;
const MAN_V = /* glsl */ `
int k_ = int(aP.x + 0.5); vec3 n_ = objectNormal; float rod_ = step(200.5, aP.z), cl_ = step(99.5, aP.z) * (1.0 - rod_);
if (k_ == ${PART.armL} || k_ == ${PART.armR}) { bool l_ = k_ == ${PART.armL}; vec2 r_ = l_ ? uArm.xy : uArm.zw; vec3 v_ = vec3(l_ ? -${SH_X} : ${SH_X}, ${SH_Y}, 0.0), h_ = v_ - vec3(0.0, 0.62, 0.0); transformed = mix(transformed, h_ + (transformed - h_) * uHeld.x, cl_); transformed = mix(transformed, h_ + (transformed - h_) * uHeld.y, rod_);
  if (cl_ > 0.5) { float w_ = clamp((h_.y - transformed.y) * 1.6, 0.0, 1.0); transformed.x += sin(uTime * 9.0 - w_ * 3.0) * 0.12 * w_; }
  float a_ = cos(r_.x), b_ = sin(r_.x), c_ = cos(r_.y), d_ = sin(r_.y); float in_ = smoothstep(0.9, 1.3, r_.x) * (1.0 - smoothstep(1.8, 2.3, r_.x)) * (l_ ? -0.46 : 0.46), e_ = cos(in_), f_ = sin(in_); mat3 M_ = mat3(e_, 0.0, -f_, 0.0, 1.0, 0.0, f_, 0.0, e_) * mat3(c_, d_, 0.0, -d_, c_, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, a_, b_, 0.0, -b_, a_); transformed = v_ + M_ * (transformed - v_); n_ = M_ * n_; vNormal = normalize(normalMatrix * n_); }
else if (k_ == ${PART.leg}) { transformed.y = 0.72 + (transformed.y - 0.72) * uHeld.z; transformed.z -= (1.0 - uHeld.z) * 0.62 * clamp((0.72 - position.y) * 2.0, 0.0, 1.0); }
else if (k_ == ${PART.head}) { float a_ = cos(uHeld.w), b_ = sin(uHeld.w); transformed.xz = vec2(a_ * transformed.x + b_ * transformed.z, -b_ * transformed.x + a_ * transformed.z); vNormal = normalize(normalMatrix * vec3(a_ * n_.x + b_ * n_.z, n_.y, -b_ * n_.x + a_ * n_.z)); }`;
/** 大头、大手、草帽、橙色救生衣。脸朝 -z，脚底 y=0，高约 1.75 */
function man(): THREE.BufferGeometry {
  const p = new Pen(9), skin = '#B9744A', vest = '#FF6A1F', shirt = '#FFFFFF', pants = '#2F6BFF';
  for (const e of [1, -1]) { p.ink(pants, PART.leg); p.tube([[e * 0.13, 0.76, 0], [e * 0.15, 0.4, -0.02], [e * 0.16, 0.12, 0]], [0.13, 0.115, 0.1], 8, { cap: true }); p.ink('#FFD23F', PART.leg); p.ball(e * 0.17, 0.07, -0.07, 0.11, 0.08, 0.18); }
  p.ink(pants); p.shell(0, 0, 4, 12, (j, a) => [[0.12, 0.23, 0.245, 0.2][j]! * (1 - 0.2 * Math.abs(Math.sin(a))), [0.6, 0.66, 0.78, 0.84][j]!]); p.ink(shirt); p.shell(0, 0, 5, 12, (j, a) => { const y = [0.8, 0.86, 1.0, 1.2, 1.3][j]!, r = [0.2, 0.235, 0.24, 0.235, 0.1][j]!; return [r * (1 - 0.22 * Math.abs(Math.sin(a))), y]; }); p.ink(vest); p.shell(0, 0, 6, 12, (j, a) => { const y = [0.74, 0.78, 0.95, 1.14, 1.24, 1.26][j]!, r = [0.24, 0.29, 0.3, 0.29, 0.23, 0.16][j]!; return [r * (1 - 0.18 * Math.abs(Math.sin(a))), y]; }); p.ink('#FFE14A'); for (const y of [0.85, 1.06]) p.shell(0, 0, 2, 12, (j, a) => [0.305 * (1 - 0.18 * Math.abs(Math.sin(a))), y + j * 0.05]);
  // 头
  p.ink(skin, PART.head); p.ball(0, 1.5, -0.01, 0.23, 0.245, 0.225, 2); p.ball(0, 1.47, -0.235, 0.045, 0.04, 0.05); for (const e of [1, -1]) { p.ink('#1A1420', PART.head); p.ball(e * 0.085, 1.54, -0.205, 0.028, 0.042, 0.02); p.ink(skin, PART.head); p.ball(e * 0.23, 1.49, 0, 0.04, 0.06, 0.04); } p.ink('#FFFFFF', PART.head); p.ball(0, 1.4, -0.195, 0.075, 0.035, 0.03); p.ink('#3A2418', PART.head); p.ball(0, 1.52, 0.05, 0.24, 0.24, 0.215); p.ball(0, 1.435, -0.215, 0.085, 0.022, 0.03);
  p.ink('#FFE08A', PART.head); p.push(); p.move(0, 1.62, 0.05); p.rotX(0.3); p.lathe([[0.26, -0.02], [0.43, -0.045], [0.45, -0.015], [0.26, 0.04], [0.24, 0.17], [0.17, 0.24], [0, 0.26]], 14); p.ink('#FF3D7F', PART.head); p.lathe([[0.262, 0.03], [0.258, 0.1]], 14); p.pop();
  // 两臂垂着建，着色器里转
  for (const e of [1, -1]) { const k = e > 0 ? PART.armR : PART.armL, x = e * SH_X; p.ink(shirt, k); p.m[2] = 0; p.tube([[x - e * 0.04, SH_Y + 0.05, 0], [x, SH_Y - 0.06, 0], [x, SH_Y - 0.26, 0]], [0.09, 0.105, 0.1], 8); p.ink(skin, k); p.m[2] = 0; p.tube([[x, SH_Y - 0.22, 0], [x, SH_Y - 0.56, 0]], [0.072, 0.06], 7); p.ball(x, SH_Y - 0.62, 0, 0.095, 0.11, 0.085); }
  { const x = SH_X, y = SH_Y - 0.62; p.ink('#FF4458', PART.armR); p.m[2] = 100; p.grid(3, 4, (u, v) => [x + (u - 0.5) * 0.62 * (0.35 + v), y - 0.85 * v, 0.02], { two: true }); p.m[2] = 0; } // 挥着的红布
  { const x = SH_X, y = SH_Y - 0.62; p.ink('#1FC8D8', PART.armR); p.m[2] = 201; p.tube(Array.from({ length: 8 }, (_, i) => { const q = i / 7; return [x, y + 0.1 - 0.35 * q - 1.3 * q * q, 0.28 - 2.3 * q] as V3; }), Array.from({ length: 8 }, (_, i) => lerp(0.036, 0.01, i / 7)), 5); p.ink('#FF7A3D', PART.armR); p.m[2] = 201; p.ball(x, y - 0.1, -0.12, 0.08); p.ink('#FFFFFF', PART.armR); p.m[2] = 201; p.tube([[x, y - 1.55, -2.02], [x, y - 2.67, 0.7]], [0.011, 0.011], 3); p.m[2] = 0; } // 钓竿（臂往前平举时竿子朝前上方）
  return p.pack();
}

/** 卡着船的漂木、木桶。脱困后往两边一荡，漂开、沉下去 */
function jam(): THREE.BufferGeometry {
  const p = new Pen(4), log = (i: number, a: V3, b: V3, r: number, c: string) => { p.ink(c, PART.still, 0.1); p.m[2] = i; const N = 6; p.tube(Array.from({ length: N + 1 }, (_, i) => [lerp(a[0], b[0], i / N), lerp(a[1], b[1], i / N) + Math.sin(i * 1.7) * 0.05, lerp(a[2], b[2], i / N) + Math.cos(i * 2.1) * 0.05] as V3), Array.from({ length: N + 1 }, (_, i) => r * (1 - 0.05 * i)), 8, { cap: true }); p.ink('#FFE0AE'); for (const [o, d] of [[a, b], [b, a]] as const) p.ball(o[0] + (o[0] - d[0]) * 0.004, o[1], o[2], r * 0.8, r * 0.8, r * 0.3); };
  // 局部坐标：x = 画面往左，z = 画面往里，原点在水道正中
  log(60, [2.6, 0.12, 3.35], [-1.3, 0.3, 4.05], 0.27, '#A8693A'); log(120, [3.1, 0.1, -3.2], [-1.0, 0.24, -4.15], 0.25, '#C07A44'); log(180, [2.4, 0.05, 2.5], [2.0, 0.5, 4.6], 0.18, '#8F5530');
  for (const [i, x, z, c] of [[30, 2.3, -1.9, '#19C2C9'], [210, -1.0, 3.25, '#FF7A3D']] as const) { p.ink(c); p.m[2] = i; p.push(); p.move(x, 0.12, z); p.rotZ(1.2); p.rotX(0.5); p.lathe([[0.001, -0.42], [0.3, -0.42], [0.36, -0.12], [0.36, 0.12], [0.3, 0.42], [0.001, 0.42]], 12); p.ink('#F4F1E6'); p.m[2] = i; p.lathe([[0.372, -0.13], [0.372, -0.05]], 12); p.lathe([[0.372, 0.05], [0.372, 0.13]], 12); p.pop(); }
  return p.pack();
}
/** 水道口的旗标：胖浮筒、细杆、一面大三角旗，顶上一颗亮珠 */
function buoy(): THREE.BufferGeometry {
  const p = new Pen(6); p.ink('#FF3D7F'); p.lathe([[0.001, -0.7], [0.5, -0.65], [0.72, -0.2], [0.74, 0.12]], 16); p.ink('#FFFFFF'); p.lathe([[0.74, 0.12], [0.72, 0.34]], 16); p.ink('#FF3D7F'); p.lathe([[0.72, 0.34], [0.62, 0.56], [0.24, 0.7]], 16); p.ink('#FFD23F'); p.lathe([[0.24, 0.7], [0.2, 1.05]], 12); p.ink('#FFFFFF'); p.lathe([[0.2, 1.05], [0.17, 1.35]], 12); p.ink('#FFD23F'); p.lathe([[0.17, 1.35], [0.13, 1.7]], 12); p.ink('#8A5A34'); p.tube([[0, 1.6, 0], [0, 4.3, 0]], [0.05, 0.04], 6);
  p.ink('#FFE14A', PART.glow); p.ball(0, 4.42, 0, 0.17); for (let i = 0; i < 3; i++) { p.ink(['#1FC8D8', '#FFE14A', '#FF4F93'][i]!, PART.leaf); p.grid(6, 1, (u, v) => { const h = 1.25 * (1 - u * 0.92); return [0.04 + 1.5 * u, 4.2 - 0.62 + (0.5 - (i + v) / 3) * h, 0]; }, { two: true, m: (u) => { p.m[1] = 190 * u * u; p.m[2] = 20 + u * 50; } }); }
  return p.pack();
}

// ───── 红烟：一团团从杆顶冒出来，越往上越散，顺风歪过去。生灭全在着色器里算，停了也是已经冒出来的慢慢飘散 ─────
const SMOKE_V = /* glsl */ `
precision highp float; in vec4 iS; uniform float uT, uOff, uOn; uniform vec3 uTip; out vec2 vU; out vec3 vC; out vec3 vL; out vec4 vFog; flat out vec2 vR;
${GLSL_LIGHT}
void main() {
  const float L = 7.2; float c = uT / L + iS.x, k = floor(c), t = c - k, b = uT - t * L; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vec2(0.0); vC = vL = vec3(0.0); vFog = vec4(0.0); vR = vec2(0.0); if (b > uOff || b < uOn) return;
  float r1 = fract(iS.y + k * 0.618), r2 = fract(iS.z + k * 0.377), a = r1 * 6.283 + t * 2.4, w = 0.12 + 1.15 * t; vec3 p = uTip + vec3(cos(a) * w * 0.55, 13.2 * (1.0 - pow(1.0 - t, 1.55)), sin(a) * w * 0.55) + vec3(3.4, 0.0, 1.6) * t * t; // 往画面左、里歪：别挡着水道口外头
  float s = mix(0.3, 1.75 + 0.5 * r2, pow(t, 0.62)); vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vec3 q = p + (X * position.x + Y * position.y) * s;
  vU = position.xy; vC = vec3(t, smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.62, 1.0, t)) * smoothstep(10.0, 22.0, distance(p, cameraPosition)) /* 飘到镜头跟前的就散掉，别糊住画面 */, r2); vR = vec2(cos(r1 * 6.283 + t), sin(r1 * 6.283 + t)); vL = fxLight(p, 0.5); vFog = fxFog(p); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}`, SMOKE_F = /* glsl */ `
precision highp float; precision mediump sampler2DArray; in vec2 vU; in vec3 vC; in vec3 vL; in vec4 vFog; flat in vec2 vR; uniform sampler2DArray uAtlas; uniform vec3 uSunDir;
void main() {
  vec2 q = mat2(vR.x, vR.y, -vR.y, vR.x) * vU; vec4 n = texture(uAtlas, vec3(q * 0.5 + 0.5, ${TEX.puff}.0)); float r = length(vU), e = r + (0.5 - n.g) * 0.34; float a = (1.0 - smoothstep(0.7, 0.9, e)) * vC.y; if (a < 0.01) discard;
  vec3 N = vec3(vU, sqrt(max(0.0, 1.0 - r * r))), S = vec3(dot(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), uSunDir), dot(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), uSunDir), dot(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), uSunDir)); float l = dot(N, S) * 0.5 + 0.5 + (n.g - 0.5) * 0.5;
  vec3 c = mix(mix(vec3(0.62, 0.02, 0.09), vec3(1.0, 0.09, 0.1), smoothstep(0.3, 0.62, l)), vec3(1.0, 0.42, 0.36), smoothstep(0.66, 0.92, l)); c = mix(c, vec3(1.0, 0.5, 0.48), vC.x * 0.45); a *= mix(0.95, 0.62, vC.x); vec3 o = c * (vL * 0.75 + 0.22); gl_FragColor = vec4((o * vFog.w + vFog.rgb) * a, a);
}`;

const V = new THREE.Vector3(), Q = new THREE.Vector3();
export class Skiff {
  /** 船上的人两手正中（世界坐标）：绳子该拴在这儿 */ readonly grip = new THREE.Vector3(); readonly pos = new THREE.Vector3();
  private uFlag = { value: 0 }; private uArm = { value: new THREE.Vector4(2.8, 0.3, 2.8, 0.3) }; /** 红布、钓竿、腿有多直、头往哪转 */ private uHeld = { value: new THREE.Vector4(1, 0, 1, 0) }; private uGo = { value: -1 }; private uT = { value: 0 }; private uOff = { value: 1e9 }; private uOn = { value: -99 }; private uTip = { value: new THREE.Vector3() };
  private body: THREE.Mesh; private man: THREE.Mesh; private jam: THREE.Mesh; private smoke: THREE.Mesh; private gate: THREE.Mesh[] = []; private first = true; private lx = 0; private lz = 0; private lyaw = 0; private ox = 0; private oz = 0; private oyaw = 0; private y = 0; private pitch = 0; private roll = 0; private shake = 0; private shakeT = 9; private hop = 0; private hopV = 0; private turn = 0; private lean = 0; private mx = 0; private mz = 0.9; private my = 0.08; private wave = 1; private run = 0; private spit = 0; private open = 0; private openV = 0; private joy = 0; private near = 0; private gateY = [0, 0];
  constructor(private st: Stage, private fx: Fx) {
    const sc = st.engine.scene, mk = (g: THREE.BufferGeometry, m: THREE.Material, cast = 'near') => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.cast = cast; sc.add(o); return o; };
    this.body = mk(hull(), paint({ rough: 0.42, vertPars: 'uniform float uFlag;', vert: HULL_V, uniforms: { uFlag: this.uFlag } })); this.man = mk(man(), paint({ react: 0.5, vertPars: 'uniform vec4 uArm, uHeld;', vert: MAN_V, uniforms: { uArm: this.uArm, uHeld: this.uHeld } })); this.man.scale.setScalar(1.22);
    this.jam = mk(jam(), paint({ vertPars: 'uniform float uGo;', vert: `float q_ = aP.z * 0.0246; transformed.y += 0.06 * sin(uTime * 1.6 + q_ * 3.0); if (uGo >= 0.0) { vec2 d_ = normalize(position.xz + 0.01) * (3.2 * (1.0 - exp(-1.5 * uGo))); transformed += vec3(d_.x, 0.5 * sin(uGo * 6.0 + q_) * exp(-1.4 * uGo) - 0.55 * max(uGo - 2.2, 0.0), d_.y); }`, uniforms: { uGo: this.uGo } }), 'none');
    const bm = paint({ react: 0.5, vert: SWAY, emissive: `if (int(vPt.x + 0.5) == ${PART.glow}) totalEmissiveRadiance += vec3(1.0, 0.72, 0.2) * (1.6 + 1.4 * sin(uTime * 3.4));` }), bg = buoy(); for (let i = 0; i < 2; i++) { const b = mk(bg, bm, 'none'); b.visible = false; this.gate.push(b); }
    const g = new THREE.InstancedBufferGeometry(), N = 40, R = new Rng(3), S = new Float32Array(N * 4); for (let i = 0; i < N; i++) { S[i * 4] = i / N; for (let k = 1; k < 4; k++) S[i * 4 + k] = R.next(); } g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = N;
    this.smoke = new THREE.Mesh(g, fxMaterial(false, false, SMOKE_V, SMOKE_F, { uT: this.uT, uOff: this.uOff, uOn: this.uOn, uTip: this.uTip })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 42; this.smoke.layers.set(LAYER.FX); sc.add(this.smoke);
  }
  reset() { this.first = true; }
  /** 离船舷 (x 右, z 后) 处的世界坐标 */
  private out(x: number, y: number, z: number, o = V) { return o.set(x, y, z).applyMatrix4(this.body.matrixWorld); }

  place(s: SeaState, dt: number) {
    const st = this.st, k = s.skiff, sea = st.seaAt, D = (a: number, b: number, r: number) => damp(a, b, r, dt); this.uT.value += dt; const stuck = k.mood === 'stuck', held = s.rope.tail === 'skiff', free = !stuck, bd = Math.hypot(s.boat.x - k.x, s.boat.z - k.z);
    if (this.first) { this.first = false; this.lx = k.x; this.lz = k.z; this.lyaw = k.yaw; this.ox = this.oz = this.oyaw = 0; this.uFlag.value = k.mood === 'moor' ? 1 : 0; this.open = free ? 1 : 0; this.uGo.value = -1; this.uOff.value = stuck ? 1e9 : -1e9; this.uOn.value = -1e9; this.y = sea(k.x, k.z); this.jam.visible = stuck; this.shake = this.hop = this.hopV = this.joy = 0; this.pitch = stuck ? 0.26 : 0; const m = this.spot(s, held); this.mx = m[0]; this.my = m[1]; this.mz = m[2]; this.turn = 0; }
    // 规则里一跳，画面上慢慢补：预计该在哪儿、实际给了哪儿，差的那截记下来，一秒内化掉
    const ex = k.x - this.lx, ez = k.z - this.lz, lim = Math.hypot(k.vx, k.vz) * dt * 1.6 + 0.12 + k.jolt * 0.1; if (Math.hypot(ex, ez) > lim) { this.ox -= ex; this.oz -= ez; } const ew = wrapPi(k.yaw - this.lyaw); if (Math.abs(ew) > 4 * dt + 0.03) this.oyaw -= ew; this.lx = k.x; this.lz = k.z; this.lyaw = k.yaw; const fade = Math.exp(-2.6 * dt); this.ox *= fade; this.oz *= fade; this.oyaw = wrapPi(this.oyaw) * fade;
    const x = k.x + this.ox, z = k.z + this.oz, yaw = k.yaw + this.oyaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), sp = Math.hypot(k.vx, k.vz), run = free && k.mood !== 'moor' ? sp : 0;
    // 随浪：前后左右各量一点
    this.shakeT += dt; const h = sea(x, z), hf = sea(x + fx * 2, z + fz * 2), hb = sea(x - fx * 2, z - fz * 2), hr = sea(x - fz * 0.8, z + fx * 0.8), t = s.t, q = this.shake * Math.exp(-3.4 * this.shakeT), wob = Math.sin(this.shakeT * 27) * q;
    const tp = stuck ? lerp(0.27, 0.07, k.loose) + 0.05 * k.lift : clamp(run / 7) * 0.13, tr = stuck ? lerp(0.2, 0.05, k.loose) * Math.cos(t * 0.9) * 0.5 + lerp(0.16, 0.03, k.loose) : 0; this.pitch = D(this.pitch, tp + (hf - hb) / 4 * 0.8, 5); this.roll = D(this.roll, tr + Math.atan((hr - h) / 0.8) * 0.5 + (stuck ? 0.05 * Math.sin(t * 1.7) * (0.5 + k.lift) : 0.03 * Math.sin(t * 1.3)), 5);
    this.y = D(this.y, h + (stuck ? 0.1 + 0.34 * k.lift + 0.1 * k.loose : 0.02 + 0.06 * clamp(run / 6)), 9); this.hopV -= 14 * dt; this.hop += this.hopV * dt; if (this.hop < 0) { this.hop = 0; this.hopV = Math.max(0, -this.hopV * 0.3 - 0.4); }
    this.pos.set(x + Math.cos(t * 31) * q * 0.12, this.y + this.hop + wob * 0.12, z + Math.sin(t * 37) * q * 0.12); const b = this.body; b.position.copy(this.pos); b.rotation.set(this.pitch + wob * 0.35, yaw + Math.sin(this.shakeT * 19) * q * 0.16, this.roll + Math.cos(this.shakeT * 23) * q * 0.4, 'YXZ'); b.updateMatrixWorld(true);
    this.pose(s, dt, held, bd, yaw); this.trail(s, dt, run, x, z, fx, fz); this.doors(s, dt);
    this.uFlag.value = D(this.uFlag.value, k.mood === 'moor' ? 1 : 0, 2.2); if (stuck) { this.out(0.78, 3.4, 2, this.uTip.value); this.uOff.value = 1e9; } else if (this.uOff.value > 1e8) this.uOff.value = this.uT.value; this.smoke.visible = this.uT.value - this.uOff.value < 8;
    if (this.uGo.value >= 0) this.uGo.value += dt; this.jam.visible = stuck || (this.uGo.value >= 0 && this.uGo.value < 5); if (this.jam.visible) { const g = at(GATE.u, GATE.v); this.jam.position.set(g.x, D(this.jam.position.y, sea(g.x, g.z), 6), g.z); }
  }
  /** 人在船里站哪儿、坐哪儿 */
  private spot(s: SeaState, held: boolean): [number, number, number] { const m = s.skiff.mood; return m === 'home' ? [0.28, -0.22, 1.75] : m === 'moor' ? [0.1, -0.16, 1.55] : held ? [0, 0.08, 1.2] : [0, 0.08, 0.9]; }
  private pose(s: SeaState, dt: number, held: boolean, bd: number, yaw: number) {
    const k = s.skiff, t = s.t, A = this.uArm.value, H = this.uHeld.value, D = (a: number, b: number, r: number) => damp(a, b, r, dt), stuck = k.mood === 'stuck', moor = k.mood === 'moor', home = k.mood === 'home'; this.joy = Math.max(0, this.joy - dt); this.near = D(this.near, bd < 26 ? 1 : 0, 1.5);
    const hail = moor ? this.near * smooth(-0.1, 0.4, Math.sin(t * 0.7)) : 0, cheer = k.mood === 'tow' || this.joy > 0; let R: [number, number, number, number], w = 0, cloth = 0, rod = 0, legs = 1, lean = 0;
    if (cheer) { R = [2.72, 0.5, 2.72, -0.5]; w = 0.4; cloth = 1; } else if (stuck && held) { R = [1.42, 0, 1.42, 0]; lean = -0.2 - 0.5 * k.jolt - 0.12 * clamp(s.rope.tension); } else if (stuck) { R = [2.55, 0.5, 2.8, -0.5]; w = 0.5; cloth = 1; } else if (home) { const by = 1 - smooth(2.5, 3.5, k.t); R = [-0.35, -0.35, lerp(0.5, 2.8, by), lerp(0.15, -0.5, by)]; w = 0.45 * by; legs = 0.42; } else { R = [1.2, 0, lerp(1.25, 2.8, hail), -0.5 * hail]; w = 0.45 * hail; rod = 1 - hail; legs = 0.42; }
    this.wave = D(this.wave, w, 7); const b0 = this.arm; b0[0] = D(b0[0], R[0], 8); b0[1] = D(b0[1], R[1], 8); b0[2] = D(b0[2], R[2], 8); b0[3] = D(b0[3], R[3], 8); const a = t * (cheer ? 9 : 6.2), W = this.wave; A.set(b0[0] + Math.sin(a + 1.9) * W * 0.55, b0[1] - Math.sin(a) * W * 0.8, b0[2] + Math.cos(a) * W * 0.3, b0[3] + Math.sin(a) * W); H.x = D(H.x, cloth, 9); H.y = D(H.y, rod, 5); H.z = D(H.z, legs, 6);
    // 脸朝着来救他的船；坐着时只转头
    const to = wrapPi(Math.atan2(-(s.boat.x - this.pos.x), -(s.boat.z - this.pos.z)) - yaw), face = stuck || cheer ? to : moor ? clamp(to, -0.8, 0.8) * 0.4 + 0.5 : 0; this.turn += clamp(wrapPi(face - this.turn) * 5, -5.5, 5.5) * dt; H.w = D(H.w, clamp(wrapPi(to - this.turn), -1.1, 1.1) * (home ? 0.4 : 0.9), 5); this.lean = D(this.lean, lean, 9);
    const p = this.spot(s, held); this.mx = D(this.mx, p[0], 4); this.my = D(this.my, p[1], 6); this.mz = D(this.mz, p[2], 4); const m = this.man, jump = cheer ? Math.max(0, Math.sin(t * 9)) * 0.24 : stuck && !held ? Math.max(0, Math.sin(t * 6.2)) * 0.07 : 0; m.position.copy(this.out(this.mx, this.my + jump, this.mz)); m.rotation.set(this.body.rotation.x * 0.5, yaw + this.turn, this.body.rotation.z * 0.4, 'YXZ'); m.rotateX(-this.lean); m.updateMatrixWorld(true); this.grip.set(0, SH_Y - 0.1, -0.62).applyMatrix4(m.matrixWorld);
  }
  private arm: [number, number, number, number] = [2.55, 0.5, 2.8, -0.5];
  /** 尾流：船尾一条碎沫、两边撇开的水、船头几颗水珠；自己开的时候船外机突突冒小白烟 */
  private trail(s: SeaState, dt: number, sp: number, x: number, z: number, fx: number, fz: number) {
    if (sp < 0.7 || Math.hypot(s.boat.x - x, s.boat.z - z) > 90) return; const o = this.st.ocean, k = clamp(sp / 6); this.run += sp * dt; this.spit += dt; if (this.run > 0.62) { this.run %= 0.62; o.foam(x - fx * 2.7, z - fz * 2.7, 0.95, 0.42 + 0.3 * k); for (const e of [1, -1]) o.foam(x - fx * 1.4 - fz * e * 1.15, z - fz * 1.4 + fx * e * 1.15, 0.8, 0.3 * k + 0.1); o.disturb(x + fx * 1.2, z + fz * 1.2, 1.2, 0.2 + 0.25 * k); }
    if (this.spit > 0.12) { this.spit = 0; if (k > 0.35) this.fx.spray.toss(x + fx * 2.2, z + fz * 2.2, 3, { R: 0.7, out: 1.4 * k, up: 2.6 * k, r: 0.08, vx: fx * sp * 0.6, vz: fz * sp * 0.6 }); if (s.skiff.mood === 'home' && rnd() < 0.6) { const p = this.out(-0.12, 1.05, 3.0); this.st.fx.kit.emit(1, { x: p.x, y: p.y, z: p.z, vx: -fx * 0.8 + rr(-0.2, 0.2), vy: 1.3, vz: -fz * 0.8 + rr(-0.2, 0.2), drag: 1.2, tex: TEX.puff, s0: 0.14, s1: 0.5, life: 0.9, a: 0.75, c0: [0.96, 0.97, 1], rot: rnd() * 6 }, undefined, true); } }
  }
  /** 水道一通，两边的旗标从水里冒出来：这儿能进了 */
  private doors(s: SeaState, dt: number) {
    const on = s.skiff.mood !== 'stuck'; if (!on) { this.open = 0; this.openV = 0; } else { const w = s.skiff.mood === 'tow' && s.skiff.t < 0.35 ? 0 : 1; this.openV += ((w - this.open) * 46 - this.openV * 7.5) * Math.min(dt, 0.033); this.open += this.openV * Math.min(dt, 0.033); }
    for (let i = 0; i < 2; i++) { const b = this.gate[i]!; b.visible = this.open > 0.01; if (!b.visible) continue; const p = i ? at(-38.02, 45.03) : at(-39.02, 34.47), h = this.st.seaAt(p.x, p.z); this.gateY[i] = h; b.position.set(p.x, h - 5.2 * (1 - this.open), p.z); b.rotation.set(0.07 * Math.sin(s.t * 1.3 + i * 2), i ? -0.25 : 0.2, 0.08 * Math.sin(s.t * 1.7 + i)); }
  }
  /** 往外崩的木屑 */
  private chips(n: number, v: number) { const p = this.pos; this.st.fx.kit.shard(n, { kind: SH.plank, g: 9.8, drag: 0.4, life: 1.5, splash: 0.4 }, (h) => { const a = rnd() * TAU, u = rr(-2, 2); this.out(rr(-0.8, 0.8), 0.4, u, Q); h.x = Q.x; h.y = Q.y; h.z = Q.z; h.vx = Math.cos(a) * rr(1, 3.6) * v; h.vz = Math.sin(a) * rr(1, 3.6) * v; h.vy = rr(3, 6.5) * v; h.len = rr(0.22, 0.6); h.wid = rr(0.06, 0.12); h.c = PLANK[Math.floor(rnd() * 4)]!; h.ax = rnd() - 0.5; h.ay = rnd(); h.az = rnd() - 0.5; h.spin = rr(-14, 14); }, true); }
  private burst(n: number, r: number, c: F3 = GOLD) { const p = this.pos; for (let i = 0; i < n; i++) { const a = rnd() * TAU, d = rr(0.6, 1) * r; this.fx.pops.add({ x: p.x + Math.cos(a) * d, y: p.y + rr(1.2, 3.4), z: p.z + Math.sin(a) * d, kind: POP.spark, r0: rr(0.5, 0.95), r1: 0.1, life: rr(0.45, 0.9), t0: rnd() * 0.35, a: [1, 1, 1], b: c, vy: 1.2 }); } }

  event(e: SeaEvent, s: SeaState) {
    const p = this.pos, F = this.fx, k = s.skiff; if (e.k === 'grab') { this.kick(0.35); F.pops.add({ x: this.grip.x, y: this.grip.y, z: this.grip.z, kind: POP.ring, r0: 0.3, r1: 2.6, life: 0.45, a: [1, 1, 1], b: GOLD, w: 0.1 }); F.pops.add({ x: this.grip.x, y: this.grip.y, z: this.grip.z, kind: POP.spark, r0: 1.5, r1: 0.4, life: 0.4, a: [1, 1, 1], b: GOLD }); F.spray.toss(p.x, p.z, 8, { R: 1.4, out: 1.6, up: 3, r: 0.08 }); }
    else if (e.k === 'jolt') { const v = 0.45 + 0.55 * e.v; this.kick(v); this.hopV = 1.4 + 2.2 * e.v; this.chips(4 + Math.round(7 * e.v), 0.6 + 0.5 * e.v); for (const z of [-2.2, 2.2]) { this.out(0, 0, z); F.spray.toss(V.x, V.z, 9 + 8 * e.v, { R: 1.1, out: 2.4 * v, up: 5 * v, r: 0.11 }); this.st.ocean.foam(V.x, V.z, 2, 0.7); this.st.ocean.disturb(V.x, V.z, 1.7, 0.6 * v); } }
    else if (e.k === 'freed') { this.kick(1); this.hopV = 5.2; this.joy = 2.5; this.uGo.value = 0; this.chips(18, 1.25); for (const z of [-2.4, 0, 2.4]) { this.out(0, 0, z); F.spray.hit(V.x, V.z, z ? 2.6 : 3.6, { vx: k.vx * 0.5, vz: k.vz * 0.5, tall: 1.15, n: 24 }); } F.pops.add({ x: p.x, y: this.st.seaAt(p.x, p.z) + 0.1, z: p.z, kind: POP.shock, r0: 1.5, r1: 9.5, life: 0.95, flat: true, w: 0.22, a: [1, 1, 1], b: [0.5, 0.95, 1] }); F.pops.add({ x: p.x, y: p.y + 1.4, z: p.z, kind: POP.rays, r0: 1.5, r1: 7, life: 0.5, a: [1, 1, 1], b: GOLD, w: 22 }); this.burst(9, 3.4); this.st.ocean.foam(p.x, p.z, 5, 1); }
    else if (e.k === 'thanks') { this.joy = 1.6; this.party(14, 3.6); for (let i = 0; i < 5; i++) this.st.fx.kit.emit(1, { x: this.grip.x + rr(-0.5, 0.5), y: this.grip.y + 0.9, z: this.grip.z + rr(-0.3, 0.3), t0: i * 0.16, vy: rr(1.6, 2.3), vx: rr(-0.5, 0.5), drag: 0.7, tex: TEX.heart, s0: 0.2, s1: 0.42, life: 1.5, a: 1, glow: 1, c0: RED, ease: -0.2, fout: 0.75 }, undefined, true); }
    else if (e.k === 'moor') { this.joy = 1.8; this.party(26, 5); this.burst(6, 3); F.spray.toss(p.x, p.z, 8, { R: 1.8, out: 1.2, up: 1.8, r: 0.08 }); }
  }
  private kick(v: number) { this.shake = Math.max(v, this.shake * Math.exp(-3.4 * this.shakeT)); this.shakeT = 0; }
  private party(n: number, up: number) { const p = this.pos; this.st.fx.kit.confetti(n, PARTY, {}, (h) => { const a = rnd() * TAU, v = rr(0.6, 2.4); h.x = p.x; h.y = p.y + 2.2; h.z = p.z; h.vx = Math.cos(a) * v; h.vz = Math.sin(a) * v; h.vy = up * rr(0.6, 1.15); h.len = 0.2; h.wid = 0.12; }); }
}
