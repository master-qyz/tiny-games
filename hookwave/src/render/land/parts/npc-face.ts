// 表情贴图与人物着色器：脸是画在头正面的一张贴图，换格子就换表情；毛衣、反光条、头发丝也在这里。
import * as THREE from 'three';
import { patchMaterial, U } from '../../shared';

/** 表情格：0 平静 1 微笑 2 闭眼 3 咧嘴笑 4 惊讶 5 半睁眼 6 发愁 7 得意 8 说话（小口） 9 说话（大口） 10 闭眼笑 11 眨一只眼 */
const N = 4, CELL = 256; let tex: THREE.CanvasTexture | null = null, users = 0;
function draw(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = CELL * N; cv.height = CELL * 3; const g = cv.getContext('2d')!, K = '#1B1220', W = '#FFFFFF'; g.lineCap = g.lineJoin = 'round';
  const el = (x: number, y: number, rx: number, ry: number, c: string, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); }, arc = (p: number[], w: number, c = K) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0]!, p[1]!); g.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!); g.stroke(); };
  const EX = 47, EY = 112, eye = (s: number, k: { o?: number; half?: number; big?: number; dx?: number; dy?: number }) => { const x = 128 + s * EX, b = k.big ?? 1; g.save(); if (k.half) { g.beginPath(); g.rect(x - 40, EY - 40 + k.half, 80, 100); g.clip(); } el(x, EY, 25 * b, 32 * b, W); el(x + (k.dx ?? 0) - s * 3, EY + 3 + (k.dy ?? 0), 16.5 * b, 23 * b, K); el(x + (k.dx ?? 0) - s * 3 - 5, EY - 6 + (k.dy ?? 0), 6.5, 8, W); el(x + (k.dx ?? 0) - s * 3 + 6, EY + 13 + (k.dy ?? 0), 3.2, 3.8, '#BFD8FF'); g.restore(); if (k.half) arc([x - 25, EY - 39 + k.half, x, EY - 43 + k.half, x + 25, EY - 39 + k.half], 7); else arc([x - 24 * b, EY - 18 * b, x, EY - 42 * b, x + 24 * b, EY - 18 * b], 6.5); }, shut = (s: number, up: number) => { const x = 128 + s * EX; arc([x - 24, EY + 6, x, EY + 6 + up, x + 24, EY + 6], 8); }, cheek = () => { for (const s of [1, -1]) el(128 + s * 74, 152, 17, 10, 'rgba(255,96,96,0.32)'); };
  const grin = (w: number, h: number, y = 176) => { g.fillStyle = '#5A1426'; g.beginPath(); g.moveTo(128 - w, y); g.quadraticCurveTo(128, y + 8, 128 + w, y); g.quadraticCurveTo(128 + w * 0.8, y + h, 128, y + h); g.quadraticCurveTo(128 - w * 0.8, y + h, 128 - w, y); g.fill(); g.save(); g.clip(); g.fillStyle = W; g.fillRect(128 - w, y - 4, w * 2, 6 + h * 0.3); el(128, y + h * 1.02, w * 0.6, h * 0.4, '#FF6F86'); g.restore(); g.strokeStyle = K; g.lineWidth = 4.5; g.stroke(); }, brow = (s: number, a: number, dy = 0) => { g.save(); g.translate(128 + s * EX, 62 + dy); g.rotate(s * a); g.strokeStyle = 'rgba(40,22,20,0.85)'; g.lineWidth = 9; g.beginPath(); g.moveTo(-20, 3); g.quadraticCurveTo(0, -6, 20, 2); g.stroke(); g.restore(); };
  const F: (() => void)[] = [
    () => { for (const s of [1, -1]) { eye(s, {}); brow(s, 0.05); } arc([108, 182, 128, 190, 148, 182], 6); }, () => { for (const s of [1, -1]) { eye(s, {}); brow(s, 0.12, -3); } arc([98, 174, 128, 202, 158, 174], 7); cheek(); }, () => { for (const s of [1, -1]) { shut(s, 7); brow(s, 0.06, 5); } arc([104, 178, 128, 194, 152, 178], 6); }, () => { for (const s of [1, -1]) { eye(s, {}); brow(s, 0.16, -6); } grin(36, 36, 168); cheek(); },
    () => { for (const s of [1, -1]) { eye(s, { big: 1.16 }); brow(s, 0.12, -14); } el(128, 190, 13, 17, '#5A1426'); }, () => { for (const s of [1, -1]) { eye(s, { half: 24 }); brow(s, -0.1, 14); } arc([110, 184, 128, 184, 148, 181], 6); }, () => { for (const s of [1, -1]) { eye(s, { dy: 3 }); brow(s, 0.34, -2); } arc([108, 190, 128, 176, 148, 190], 6); }, () => { for (const s of [1, -1]) { eye(s, { half: 14, dx: 3 }); brow(s, -0.16 * s, s > 0 ? -10 : 8); } arc([106, 184, 136, 194, 158, 168], 7); },
    () => { for (const s of [1, -1]) { eye(s, {}); brow(s, 0.08, -2); } grin(18, 18, 174); }, () => { for (const s of [1, -1]) { eye(s, {}); brow(s, 0.12, -6); } grin(26, 34, 166); }, () => { for (const s of [1, -1]) { shut(s, -26); brow(s, 0.16, -4); } grin(34, 32, 168); cheek(); }, () => { eye(-1, {}); shut(1, -22); brow(-1, 0.16, -8); brow(1, 0.1, 4); grin(28, 22, 172); cheek(); },
  ];
  F.forEach((f, i) => { g.save(); g.translate((i % N) * CELL, Math.floor(i / N) * CELL); g.beginPath(); g.rect(2, 2, CELL - 4, CELL - 4); g.clip(); f(); g.restore(); }); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export const faceTex = () => { users++; return (tex ??= draw()); };
export const dropFace = () => { if (--users <= 0) { tex?.dispose(); tex = null; users = 0; } };

/** 材质号：0 皮肤（头会贴脸） 1 布 2 亮面雨衣与塑料 3 金属 4 头发 5 发光 6 针织 7 猫毛 8 圆点布 9 横条布 */
export const T = { SKIN: 0, CLOTH: 1, GLOSS: 2, METAL: 3, HAIR: 4, EMIT: 5, KNIT: 6, FUR: 7, DOTS: 8, STRIPE: 9 } as const;
export const PARTS = 16; // 部位：0 躯干 1 头 2 右臂 3 尾 4 眼 5 左臂，写在 aM.x 高位
const VC = /* glsl */ `attribute vec4 aC, aM; varying vec4 kC; varying float kL, kPart, kG; varying vec3 kP, kN;`, VU = 'uniform vec4 uHead, uPiv, uAct; const vec2 stride_ = vec2(0.0);';
/** 动画主体。用到 uHead uPiv uAct stride_ 四个名字：单人是 uniform，路人是着色器里现算的局部变量 */
const V = /* glsl */ `float pt_ = floor(aM.x / 16.0 + 0.01); kL = aM.x - pt_ * 16.0; kC = vec4(aC.rgb, aM.w / 255.0); kPart = pt_; kG = aM.y > 127.5 ? -(aM.y - 128.0) / 8.0 : aM.y / 16.0; kP = transformed; kN = objectNormal;
{ vec3 p_ = transformed, n_ = objectNormal; float br_ = sin(uTime * uAct.w + uAct.x), h_ = clamp(p_.y / uPiv.y, 0.0, 1.0), bob_ = uAct.z * abs(sin(uTime * 3.6 + uAct.x)) * 0.02;
if (pt_ > 0.5 && pt_ < 1.5 || pt_ > 3.5 && pt_ < 4.5) { vec3 q_ = p_ - vec3(0.0, uPiv.y, uPiv.z); if (pt_ > 3.5) { float ey_ = uPiv.w - uPiv.y; q_.y = ey_ + (q_.y - ey_) * uHead.w; }
  float c_ = cos(uHead.z), s_ = sin(uHead.z); mat3 R_ = mat3(c_, s_, 0.0, -s_, c_, 0.0, 0.0, 0.0, 1.0); c_ = cos(uHead.y); s_ = sin(uHead.y); R_ = mat3(1.0, 0.0, 0.0, 0.0, c_, s_, 0.0, -s_, c_) * R_; c_ = cos(uHead.x); s_ = sin(uHead.x); R_ = mat3(c_, 0.0, -s_, 0.0, 1.0, 0.0, s_, 0.0, c_) * R_;
  p_ = R_ * q_ + vec3(0.0, uPiv.y, uPiv.z); n_ = R_ * n_; p_.y += br_ * 0.004; }
else if (pt_ < 0.5) { float t_ = smoothstep(0.35, 0.75, h_) * (1.0 - smoothstep(0.92, 1.0, h_)); p_.xz *= 1.0 + br_ * 0.012 * t_; p_.y += br_ * 0.004 * h_; }
else if (pt_ > 2.5 && pt_ < 3.5) { float k_ = aM.z / 255.0; p_.xz += vec2(sin(uTime * 1.3 + uAct.x + k_ * 2.0), cos(uTime * 0.9 + k_ * 2.5) * 0.5) * k_ * k_ * 0.2; p_.y += max(0.0, sin(uTime * 0.7 + uAct.x)) * k_ * k_ * 0.12; }
else if (pt_ > 5.5) { float sg_ = pt_ < 6.5 ? 1.0 : -1.0, sh_ = uPiv.y * 0.56, a_ = sin(stride_.x) * stride_.y * sg_, c_ = cos(a_), s_ = sin(a_); vec2 q_ = p_.yz - vec2(sh_, 0.0); q_ = mat2(c_, s_, -s_, c_) * q_; p_.yz = q_ + vec2(sh_, 0.0); n_.yz = mat2(c_, s_, -s_, c_) * n_.yz; }
else { float sg_ = pt_ < 2.5 ? 1.0 : -1.0, sh_ = uPiv.y * 0.93, a_ = sin(uTime * 0.8 + uAct.x + sg_) * 0.03 + uAct.y * sin(uTime * 4.4 + sg_ * 1.4) * 0.16 - sin(stride_.x) * stride_.y * sg_ * 0.8, c_ = cos(a_), s_ = sin(a_); vec2 q_ = p_.yz - vec2(sh_, 0.0); q_ = mat2(c_, s_, -s_, c_) * q_; p_.yz = q_ + vec2(sh_ + br_ * 0.004, 0.0); }
p_.y += bob_ * h_ + abs(cos(stride_.x)) * stride_.y * 0.05; float sw_ = sin(uTime * 0.55 + uAct.x) * 0.012 * h_ * h_; p_.x += sw_; p_.z += sin(uTime * 0.41 + uAct.x * 2.0) * 0.008 * h_ * h_; transformed = p_;
#ifndef FLAT_SHADED
vNormal = normalize(normalMatrix * n_);
#endif
}`;
const FU = 'uniform vec4 uFaceR; uniform float uExp;', FC = 'varying vec4 vFr; varying float vEx;\n#define uFaceR vFr\n#define uExp vEx\n', FP = /* glsl */ `uniform sampler2D uFT; uniform float uNight; varying vec4 kC; varying float kL, kPart, kG; varying vec3 kP, kN; float kMet;
float nh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float nn(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(nh(i), nh(i + vec3(1,0,0)), f.x), mix(nh(i + vec3(0,1,0)), nh(i + vec3(1,1,0)), f.x), f.y), mix(mix(nh(i + vec3(0,0,1)), nh(i + vec3(1,0,1)), f.x), mix(nh(i + vec3(0,1,1)), nh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const F = /* glsl */ `{ vec3 c_ = kC.rgb; int l_ = int(kL + 0.5); float ro_ = 0.85; kMet = 0.0;
if (l_ == 0) { ro_ = 0.52; c_ *= 0.96 + nn(kP * 30.0) * 0.08; if (kPart > 0.5 && kPart < 1.5) { vec2 q_ = (kP.xy - uFaceR.xy) / uFaceR.zw + 0.5; float fr_ = smoothstep(0.02, -0.25, kN.z); c_ = mix(c_, c_ * vec3(1.1, 0.8, 0.74), smoothstep(0.1, 0.0, length(kP.xy - uFaceR.xy + vec2(0.0, 0.006)) - 0.012) * 0.25 * fr_);
  if (fr_ > 0.0 && q_.x > 0.01 && q_.x < 0.99 && q_.y > 0.01 && q_.y < 0.99) { q_.x = 1.0 - q_.x; float e_ = floor(uExp + 0.5); vec4 t_ = texture2D(uFT, vec2((mod(e_, 4.0) + q_.x) / 4.0, 1.0 - (floor(e_ / 4.0) + 1.0 - q_.y) / 3.0)); t_ *= fr_; c_ = c_ * (1.0 - t_.a) + t_.rgb * 0.82; ro_ = mix(ro_, 0.22, t_.a * step(q_.y, 0.72) * step(0.4, q_.y)); } } }
else if (l_ == 1) { vec3 q_ = kP * 260.0; c_ *= 0.94 + 0.1 * sin(q_.x + q_.y * 0.5) * sin(q_.y) + (nn(kP * 14.0) - 0.5) * 0.14; ro_ = 0.88; }
else if (l_ == 2) ro_ = 0.2; else if (l_ == 3) { ro_ = 0.3; kMet = 0.85; }
else if (l_ == 4) { float s_ = nn(vec3(atan(kP.x, kP.z) * 24.0, kP.y * 7.0, 3.0)); c_ *= 0.72 + s_ * 0.6; ro_ = 0.42; }
else if (l_ == 6) { float a_ = atan(kP.x, kP.z) * 26.0, r_ = abs(fract(a_) - 0.5) * 2.0, y_ = fract(kP.y * 70.0 + abs(fract(a_) - 0.5) * 1.2); c_ *= 0.78 + 0.3 * smoothstep(0.0, 0.5, r_) * (0.7 + 0.3 * y_); ro_ = 0.95; }
else if (l_ == 7) { float s_ = nn(vec3(kP.x * 90.0, kP.y * 34.0, kP.z * 90.0)); c_ *= 0.84 + s_ * 0.34; ro_ = 0.8; }
else if (l_ == 8) { vec2 q_ = vec2(atan(kP.x, kP.z) * 3.2, kP.y * 15.0); q_.x += step(0.5, fract(q_.y * 0.5)) * 0.5; float d_ = length((fract(q_) - 0.5) * vec2(1.0, 1.0)); c_ = mix(vec3(0.72, 0.7, 0.66), c_, smoothstep(0.24, 0.3, d_)); }
else if (l_ == 9) { c_ = mix(vec3(0.72, 0.7, 0.66), c_, smoothstep(0.42, 0.5, abs(fract(kP.y * 13.0) - 0.5) * 2.0)); }
diffuseColor.rgb = c_ * mix(0.52, 1.0, kC.a); roughnessFactor = ro_; }`;
export const npcMat = (u: Record<string, { value: unknown }>) => patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { wrap: 0.25, rim: 0.6, react: 0.5, vertPars: VC + VU, vert: V, fragPars: FU + FP, frag: F, fragEmissive: 'metalnessFactor = kMet; totalEmissiveRadiance += kC.rgb * (kG < 0.0 ? -kG : kG * uNight);', uniforms: u });

/** 路人：整群一张网格。iP 站位与朝向，iQ 相位、脖子高、来回走的路长、速度，iF 脸高、脸宽、表情、跳不跳舞 */
const CV = /* glsl */ `attribute vec4 iP, iQ, iF; ${VC} varying vec4 vFr; varying float vEx; uniform vec4 uBeat;`;
const CH = /* glsl */ `vec4 uPiv = vec4(0.0, iQ.y, 0.0, iF.x), uAct = vec4(iQ.x, 0.0, 0.0, 1.5), uHead = vec4(sin(uTime * 0.31 + iQ.x) * sin(uTime * 0.17 + iQ.x * 1.7) * 0.8, sin(uTime * 0.23 + iQ.x) * 0.12, 0.0, 1.0); vec2 stride_ = vec2(0.0); vec3 off_ = iP.xyz; float yaw_ = iP.w;
if (iQ.z > 0.0) { float m_ = mod(uTime * iQ.w + iQ.x * 7.0, iQ.z * 2.0), d_ = min(m_, iQ.z * 2.0 - m_); off_ += vec3(-sin(yaw_), 0.0, -cos(yaw_)) * d_; yaw_ += 3.14159 * (smoothstep(iQ.z - 0.4, iQ.z + 0.4, m_) + smoothstep(iQ.z * 2.0 - 0.4, iQ.z * 2.0, m_)); stride_ = vec2(m_ * 4.3 / max(iQ.y, 0.8) * 1.3, 0.5); uHead.x *= 0.4; }
if (iF.w > 0.5) { stride_ = vec2(uTime * 3.4 + iQ.x, 0.22); uHead.y += uBeat.x * 0.16; uAct.y = 1.2; off_.y += uBeat.x * 0.05; yaw_ += sin(uTime * 0.9 + iQ.x) * 0.35; }
vFr = vec4(0.0, iF.x - 0.0845 * iF.y, iF.y, iF.y); vEx = iF.z;\n`;
const CT = /* glsl */ `\n{ float c_ = cos(yaw_), s_ = sin(yaw_); mat3 R_ = mat3(c_, 0.0, -s_, 0.0, 1.0, 0.0, s_, 0.0, c_); transformed = R_ * transformed + off_;\n#ifndef FLAT_SHADED\nvNormal = normalize(normalMatrix * R_ * wn0_);\n#endif\n}`;
const CB = V.replace(/#ifndef FLAT_SHADED[\s\S]*#endif/, 'wn0_ = n_;');
export const crowdMat = () => patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { wrap: 0.25, rim: 0.6, react: 0.5, vertPars: CV, vert: CH + 'vec3 wn0_ = objectNormal;\n' + CB + CT, fragPars: FC + FP, frag: F, fragEmissive: 'metalnessFactor = kMet; totalEmissiveRadiance += kC.rgb * (kG < 0.0 ? -kG : kG * uNight);', uniforms: { uFT: { value: faceTex() }, uBeat: U.uBeat } });
/** 阴影图也得让人站到各自的位置上 */
export const crowdDepth = () => { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uBeat = U.uBeat; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; ${CV}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 objectNormal = vec3(0.0, 1.0, 0.0), wn0_ = objectNormal;\n${CH}${CB}${CT.replace(/#ifndef FLAT_SHADED[\s\S]*#endif/, '')}`); }; m.customProgramCacheKey = () => 'npc-crowd-depth'; return m; };
