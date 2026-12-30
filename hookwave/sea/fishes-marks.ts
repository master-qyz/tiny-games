// 贴在水面上的记号：天上那条鱼的影子、落点圈、V 形浪、沙丁群的暗影、鱼嘴引到饵前的一串泡、船底下的大黑影、要顶上来的警告圈、尾迹、开锅的水。一次绘制画完。
// 顶点直接用海面自己的公式贴着浪走，不在 CPU 上查海面高度。
import * as THREE from 'three';
import type { Engine } from '../src/render/engine';
import { GLSL_LIGHT, fxMaterial } from '../src/render/fx/core';
import { SURF_UNIFORMS, surfGlsl } from '../src/render/ocean/surface';
import { LAYER } from '../src/render/shared';
import { clock } from '../ride/splash';
import { HUE, TINT } from './fishes-coat';

/** shadow 鱼影（a 离水几成高）；land 落点（a 还剩几成时间 1..0，b 接得住的半径，c 鱼身半长）；shoal 鱼群（a 慌，b 抱团）；vee V 形浪（a 弯，b 劲头）；bubbles 一串泡（a 兴头，b 多远）；call 一圈圈漾开，招呼人来收；b > 0 时改成从鱼身上起、朝 +y 那头越收越小地漾过去（b 为半长，a 多强）；a < 0 时往里收；
 * whirl 沉下去时水面拧成的漩（a 已过几成）；lurk 船底下那团大黑影（a 有多浓，b 尾巴摆到哪）；warn 它要从这儿顶上来（a 还剩几成时间 1..0，b 顶出来的半径）；trail 带颜色的尾迹；boil 开了锅的水（a 多凶）；fin 立着的背鳍（sx 半长，sy 多高）；spout 冲天的水柱（a 过了几成，sx 半宽，sy 多高） */
export const M = { shadow: 0, land: 1, shoal: 2, vee: 3, bubbles: 4, call: 5, whirl: 6, lurk: 7, warn: 8, trail: 9, boil: 10, fin: 11, spout: 12 } as const;
const CAP = 120, F = 12, SEG = 10;
const VERT = (casc: number) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec4 a0, a1, a2; out vec2 vQ; out vec3 vW; out vec3 vL; out vec4 vFog; flat out vec4 vA; flat out vec4 vB; flat out vec3 vT; uniform vec3 uTint[7];
${GLSL_LIGHT}
${surfGlsl(casc)}
void main() {
  vec2 q = position.xy, f = vec2(-sin(a1.x), -cos(a1.x)), r = vec2(cos(a1.x), -sin(a1.x)), l = q * a0.zw; if (a1.y > 10.5) l = vec2(0.0); if (a1.y > 2.5 && a1.y < 3.5) { float b = (1.0 - q.y) * a0.w; l.x += a2.x * b * b; } // V 形浪顺着它来的路弯
  vec2 p = a0.xy + r * l.x + f * l.y, m, sh; float A; vec3 d = surfDisp(p, 0.4, m, A, sh); d = surfDisp(p - d.xz, 0.4, m, A, sh); vec3 w = vec3(p.x, d.y, p.y); if (a1.y > 10.5) w += (a1.y > 11.5 ? normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])) : vec3(f.x, 0.0, f.y)) * (q.x * a0.z) + vec3(0.0, (q.y * 0.5 + 0.5) * a0.w - (a1.y > 11.5 ? 0.5 : 0.12), 0.0); vW = w; vec3 to = uCam - w; float D = length(to); w += to / D * min(a1.w, D * 0.2);
  vQ = q; vL = fxLight(vW, 0.6); vFog = fxFog(vW); vA = a1; vB = vec4(a2.xyz, a0.z); vT = uTint[int(a2.w + 0.5)]; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vQ; in vec3 vW; in vec3 vL; in vec4 vFog; flat in vec4 vA; flat in vec4 vB; flat in vec3 vT; uniform sampler2DArray uAtlas; uniform float uT;
float h1(float n) { return fract(sin(mod(n, 97.0) * 91.7 + 1.3) * 4375.85); }
void main() {
  float k = vA.y, al = vA.z, a = 0.0; vec3 c = vec3(1.0); vec2 q = vQ; float occ = 1.0;
  if (k < 0.5) { // 鱼影：身子、尾叉、两片胸鳍；离水越高边越虚、越淡
    float s = 0.05 + 0.2 * vB.x, y = q.y, t = clamp((y + 0.72) / 1.62, 0.0, 1.0), w = 0.27 * pow(max(sin(3.1416 * pow(t, 0.78)), 0.0), 0.75) + 0.03, body = 1.0 - smoothstep(w - s * 0.5, w + s, abs(q.x)); body *= smoothstep(-0.8, -0.7, y) * (1.0 - smoothstep(0.88, 0.96, y));
    float e = abs(q.x), tail = 1.0 - smoothstep(-s * 0.4, s, max(max(-0.95 - y + e * 0.1, y + 0.62 + e * 0.5), e - 0.42)), fin = 1.0 - smoothstep(-s * 0.3, s * 0.8, max(max(y - 0.36 + e * 0.75, 0.12 - y - e * 0.5), e - 0.6)); a = max(body, max(tail * 0.95, fin * 0.8)) * mix(0.32, 0.2, vB.x); c = vec3(0.0, 0.035, 0.12); } // 影子要淡：醒目的只有落点圈
  else if (k < 1.5) { // 落点：里圈是接得住的范围，外圈越收越紧，合上的那一刻就是它落下来
    float R = length(q) * vB.w, th = atan(q.y, q.x) / 6.2831853, px = fwidth(R) * 1.1, n = 1.0 - vB.x, Rn = vB.y, Ro = mix(Rn, vB.w - 0.3, vB.x), wi = 0.09 + 0.05 * n, wo = 0.07 + 0.11 * n * n, dash = abs(fract((th + uT * 0.05) * 14.0) - 0.5) * 2.0;
    float in_ = (1.0 - smoothstep(wi - px, wi + px, abs(R - Rn))) * mix(1.0 - smoothstep(0.6, 0.72, dash), 1.0, smoothstep(0.55, 0.75, n)), out_ = 1.0 - smoothstep(wo - px, wo + px, abs(R - Ro)), fill = (1.0 - smoothstep(Rn - 0.2, Rn, R)) * (0.08 + 0.26 * n * n);
    c = mix(vec3(1.0), vec3(1.0, 0.86, 0.32), smoothstep(0.45, 0.8, n)) * (1.0 + 0.35 * n); a = max(max(in_ * (0.6 + 0.4 * n), out_ * (0.35 + 0.65 * n)), fill); }
  else if (k < 2.5) { // 鱼群：一团软软的暗影，里头碎银子似的亮点淌来淌去；越慌越亮越碎
    vec4 n = texture(uAtlas, vec3(vW.xz * 0.05 + uT * 0.012, 5.0)); float R = length(q) + (n.b - 0.5) * 0.45, m = 1.0 - smoothstep(0.15, 0.95, R); vec2 g = vW.xz * 1.15 + vec2(sin(uT * 0.7 + vW.z * 0.4), cos(uT * 0.6 + vW.x * 0.4)) * 0.8, i = floor(g), f = fract(g) - 0.5; float h = h1(i.x * 7.0 + i.y * 31.0), t = pow(max(sin(uT * (2.2 + 3.5 * vB.x) + h * 40.0), 0.0), 6.0) * step(0.62 - 0.3 * vB.x, h), a_ = h * 6.28; f = vec2(f.x * cos(a_) - f.y * sin(a_), f.x * sin(a_) + f.y * cos(a_));
    float tw = (1.0 - smoothstep(0.6, 1.0, length(f / vec2(0.36, 0.1)))) * t * m; c = mix(vec3(0.0, 0.06, 0.19), vec3(0.8, 1.0, 1.0), tw); a = max(m * mix(0.4, 0.58, vB.y), tw * 0.9); }
  else if (k < 3.5) { // V 形浪：两道白边，中间一道道横纹
    float s = (1.0 - q.y) * 0.5, e = abs(q.x), arm = 0.07 + 0.8 * pow(s, 0.85), w = 0.035 + 0.07 * s, d = (e - arm) / w; vec4 f = texture(uAtlas, vec3(vW.xz * 0.34, 5.0)); float cr = d > 0.0 ? exp(-d * d * 1.6) : exp(d * 0.75), in_ = smoothstep(arm, arm * 0.4, e), rip = 0.5 + 0.5 * sin((s * 9.0 - e * e * 5.0 - uT * 0.9) * 6.2831853);
    a = smoothstep(0.42, 0.85, cr * (0.55 + 0.75 * f.r) + 0.2 * f.b) + in_ * rip * 0.13 * (1.0 - s) + exp(-e * 14.0) * f.r * (1.0 - s) * 0.5; a *= smoothstep(0.0, 0.06, s) * pow(1.0 - s, 0.8) * vB.y; float tn = step(0.02, 3.0 - vT.r - vT.g - vT.b); c = mix(mix(vec3(0.6, 0.92, 0.97), vT * 1.25, 0.85 * tn), vec3(1.0), clamp(cr - 0.25 * tn, 0.0, 1.0)); a = max(a, tn * in_ * vB.y * 0.62 * smoothstep(0.0, 0.1, s) * pow(1.0 - s, 1.3)); }
  else if (k < 4.5) { // 一串泡：从鱼嘴往饵那边冒，离得越近剩得越短，兴头越高泡越大越急
    float D = vB.y, m = (q.y * 0.5 + 0.5) * D, x = q.x * vB.w, L = 0.74, u = m / L - uT * (1.6 + 2.6 * vB.x), px = fwidth(m) * 0.9;
    for (int j = -1; j <= 1; j++) { float i = floor(u) + float(j), h = h1(i), o = (i + 0.5 + (h1(i + 31.0) - 0.5) * 0.5 - u) * L, R = mix(0.11, 0.2, vB.x) * (0.55 + 0.75 * h), cx = (h1(i + 57.0) - 0.5) * 0.5; float d = length(vec2(x - cx, o)); float rim = 1.0 - smoothstep(px, px * 2.0 + 0.02, abs(d - R * 0.86)), in_ = 1.0 - smoothstep(R * 0.8, R, d), hi = 1.0 - smoothstep(R * 0.14, R * 0.3, length(vec2(x - cx + R * 0.35, o - R * 0.35))); a = max(a, max(rim, max(in_ * 0.3, hi))); }
    a *= smoothstep(0.0, 0.3, m) * smoothstep(0.0, 0.3, D - m); c = mix(vec3(0.85, 1.0, 1.0), vec3(1.0, 0.9, 0.5), smoothstep(0.55, 1.0, vB.x)) * 1.1; }
  else if (k > 5.5 && k < 6.5) { // 漩：三股白沫往里拧，中间一个黑窝
    float R = length(q), th = atan(q.y, q.x), n = texture(uAtlas, vec3(vW.xz * 0.3, 5.0)).r, sw = 0.5 + 0.5 * sin(3.0 * th + 7.0 * log(R + 0.08) + uT * 11.0), arm = smoothstep(0.45, 0.85, sw * (0.6 + 0.8 * n)) * smoothstep(0.1, 0.3, R) * (1.0 - smoothstep(0.72, 1.0, R)), hole = 1.0 - smoothstep(0.1, 0.62, R);
    c = mix(vec3(0.0, 0.03, 0.1), mix(vec3(1.0), vT, 0.3), arm); a = max(arm * 0.95, hole * 0.75) * smoothstep(0.0, 0.12, vB.x) * (1.0 - smoothstep(0.6, 1.0, vB.x)); }
  else if (k > 6.5 && k < 7.5) { // 大黑影：一条鲨鱼的样子，越来越浓，边上透着它自己的光，尾巴慢慢摆
    q *= 1.22; // 四周留出发虚的边
    float y = q.y, wag = sin(y * 2.6 + vB.y) * 0.1 * (0.6 - y), e = abs(q.x + wag), s = mix(0.2, 0.05, vB.x), t = clamp((y + 0.72) / 1.62, 0.0, 1.0), w = 0.25 * pow(max(sin(3.1416 * pow(t, 0.7)), 0.0), 0.8) + 0.03;
    float bd = (e - w) + 4.0 * (max(y - 0.9, 0.0) + max(-0.74 - y, 0.0)), tl = max(max(-0.97 - y + e * 0.1, y + 0.62 + e * 0.5), e - 0.4), fn = max(max(y - 0.4 + e * 0.8, 0.1 - y - e * 0.45), e - 0.66), d = min(bd, min(tl, fn)), m = 1.0 - smoothstep(-s * 0.4, s, d), rim = exp(-pow((d - 0.03) / (0.05 + 0.4 * s), 2.0));
    float p = 0.6 + 0.4 * sin(uT * (5.0 + 9.0 * vB.x)), g = smoothstep(0.25, 0.9, vB.x); c = mix(vec3(0.0, 0.0, 0.018), vT * 1.3, clamp(rim * g * p, 0.0, 1.0) * 0.9); a = max(m * mix(0.62, 0.95, smoothstep(0.1, 0.8, vB.x)), rim * g * 0.85 * p); }
  else if (k > 7.5 && k < 8.5) { // 警告：红圈越收越紧、越闪越急，一圈尖牙朝里咬，中间的水先发黑再开锅翻白。跟白金色的落点圈要一眼分得开
    float S = vB.w, r = vB.y, R = length(q) * S, th = atan(q.y, q.x) / 6.2831853, n = 1.0 - vB.x, px = fwidth(R) * 1.1, Ro = mix(r + 0.35, S - 0.4, pow(vB.x, 1.3)), bl = 0.5 + 0.5 * sin(uT * (16.0 + 26.0 * n)); vec4 f = texture(uAtlas, vec3(vW.xz * 0.2 + vec2(uT * 0.13, -uT * 0.11), 5.0)), g = texture(uAtlas, vec3(vW.xz * 0.37 - uT * 0.17, 5.0));
    float in_ = 1.0 - smoothstep(0.2 - px, 0.2 + px, abs(R - r)), out_ = 1.0 - smoothstep(0.14 + 0.16 * n - px, 0.14 + 0.16 * n + px, abs(R - Ro)), tt = abs(fract((th - uT * 0.06) * 14.0) - 0.5) * 2.0, tz = (R - r - 0.35) / 1.15, tooth = step(0.0, tz) * smoothstep(-0.12, 0.05, tz * 0.95 - tt) * (1.0 - smoothstep(0.96, 1.02, tz)), disc = 1.0 - smoothstep(r - 0.3, r, R), wh = disc * smoothstep(0.95 - 0.8 * n, 1.2 - 0.75 * n, f.r * 0.8 + g.r * 0.5 + 0.35 * (1.0 - R / r));
    vec3 hot = mix(vec3(0.95, 0.0, 0.015), vec3(1.0, 0.42, 0.0), bl * bl * n); c = mix(vec3(0.02, 0.01, 0.07), vec3(1.05), wh); a = disc * mix(0.55, 0.8, n); a = max(a, wh); float ln = max(max(in_, out_), tooth * (0.7 + 0.3 * bl)); c = mix(c, hot * 1.05, ln); a = max(a, ln); }
  else if (k > 8.5 && k < 9.5) { float n = texture(uAtlas, vec3(vW.xz * 0.24, 5.0)).r, e = 1.0 - q.x * q.x, m = e * e * (1.0 - abs(q.y)) * 0.75; c = mix(vT * 1.3, vec3(1.0), smoothstep(0.5, 0.95, n * e) * 0.5); a = m * (0.55 + 0.6 * n); } // 尾迹：一截一截带颜色的光，连成它游过的那条弧
  else if (k > 9.5 && k < 10.5) { // 开锅：一个个泡鼓起来又破掉，碎白翻来翻去
    float R = length(q), m = 1.0 - smoothstep(0.35, 1.0, R + 0.25 * (texture(uAtlas, vec3(vW.xz * 0.05, 5.0)).b - 0.5)), b = 0.0; vec4 f = texture(uAtlas, vec3(vW.xz * 0.13 + vec2(uT * 0.05, uT * 0.03), 5.0)), g = texture(uAtlas, vec3(vW.xz * 0.21 - vec2(uT * 0.07, -uT * 0.04), 5.0));
    for (int j = 0; j < 2; j++) { vec2 u = vW.xz * (0.75 + 0.5 * float(j)) + float(j) * 3.7, i = floor(u), o = fract(u) - 0.5; float h = h1(i.x * 7.0 + i.y * 31.0 + float(j) * 13.0), t = uT * (0.9 + 0.8 * h) + h * 9.0, c_ = floor(t), h2 = h1(h * 50.0 + c_); t = fract(t); vec2 w = o - (vec2(h2, fract(h2 * 7.3)) - 0.5) * 0.5; float r = 0.08 + 0.2 * t, d = length(w), px = fwidth(u.x); b = max(b, max((1.0 - smoothstep(0.03, 0.03 + px, abs(d - r))), (1.0 - smoothstep(r - px, r, d)) * 0.35) * (1.0 - t * t) * step(1.0 - 0.75 * vB.x, h2)); }
    float w = smoothstep(1.12 - 0.42 * vB.x * m, 1.4 - 0.4 * vB.x * m, f.r + g.r * 0.8); c = mix(vec3(0.25, 0.85, 0.95), vec3(1.0), clamp(w + b, 0.0, 1.0)); a = m * max(max(w * 0.95, b * 0.9), 0.16 * vB.x); }
  else if (k > 11.5) { // 水柱：一下顶到头，腰细头大，再从里往外碎掉、塌下来
    float h = q.y * 0.5 + 0.5, u = vB.x, tp = 0.8 * (1.0 - pow(1.0 - min(u / 0.28, 1.0), 3.0)) * (1.0 - 0.7 * smoothstep(0.42, 1.0, u)), y = h / max(tp, 0.02), hw = mix(0.6, 0.36, smoothstep(0.0, 0.3, y)) + 0.4 * pow(min(y, 1.1), 4.0) * (0.5 + 0.5 * u);
    vec4 s = texture(uAtlas, vec3(q.x * 0.55 + vB.y, h * 0.5 - uT * 0.9, 6.0)), g = texture(uAtlas, vec3(q.x * 0.8 + vB.y, h * 1.5 - uT * 1.7, 5.0)); float e = abs(q.x) / hw + (s.r - 0.5) * 0.45 + (g.r - 0.5) * 0.55, er = 0.02 + 0.85 * smoothstep(0.3, 1.0, u);
    a = (1.0 - smoothstep(0.78, 0.92, e)) * (1.0 - smoothstep(0.9, 1.0, h)) * (1.0 - smoothstep(0.88, 1.0, abs(q.x))) * (1.0 - smoothstep(0.86, 0.98, y + (g.r - 0.5) * 0.45)) * smoothstep(er - 0.12, er + 0.06, 0.15 + 0.5 * s.r + 0.55 * g.r); c = mix(vec3(0.3, 0.8, 0.95), vec3(1.05), clamp(0.15 + s.r * 0.7 + 0.45 * g.r + 0.25 * e, 0.0, 1.0)); }
  else if (k > 10.5) { // 背鳍：前缘往后掠，后缘内凹，顶着一道亮边
    float h = q.y * 0.5 + 0.5, lead = mix(0.92, -0.5, pow(h, 1.35)), tr = -0.62 + 0.5 * h * (1.0 - h), px = fwidth(q.x) * 1.5, m = smoothstep(tr - px, tr + px, q.x) * (1.0 - smoothstep(lead - px, lead + px, q.x)) * (1.0 - smoothstep(0.94, 0.99, h)); if (m < 0.02) discard; float ed = 1.0 - smoothstep(0.05, 0.16, lead - q.x); c = mix(vec3(0.015, 0.03, 0.13), vec3(0.55, 0.95, 1.1), max(ed, 0.25 * h)); a = m; }
  else if (vB.y > 0.0 || vB.x < 0.0) { // 往船这边收，或者往中间收：一弯弯水纹从鱼身边起，朝船漾过去，越走越窄。边上被浪花咬碎，看着是水，不是图标
    bool in_ = vB.x < 0.0; float W = vB.w, H = in_ ? W : vB.y, n = texture(uAtlas, vec3(vW.xz * 0.11 + uT * 0.02, 5.0)).b - 0.5, f = texture(uAtlas, vec3(vW.xz * 0.3, 5.0)).r, g = 0.0; vec2 p = vec2(q.x * W, q.y * H) + n * (in_ ? 0.3 : 0.7);
    for (int j = 0; j < 3; j++) { float x = fract(uT * 0.62 + float(j) / 3.0), R = W * (in_ ? mix(0.85, 0.3, x) : mix(0.8, 0.2, x)), y = p.y - (in_ ? 0.0 : mix(-H + W, H - W * 0.3, x * (1.35 - 0.35 * x))), l = length(vec2(p.x, y)), d = l - R, w = in_ ? 0.3 : mix(0.26, 0.15, x), cr = d > 0.0 ? exp(-d * d / (w * w * 0.3)) : 0.75 * exp(-d * d / (w * w)) + 0.25 * exp(d / (w * 2.6)); g += cr * (in_ ? 0.6 : smoothstep(-0.25, 0.75, y / max(l, 0.01))) * smoothstep(0.0, 0.2, x) * (1.0 - smoothstep(0.78, 1.0, x)); }
    a = g * (0.72 + 0.4 * smoothstep(0.15, 0.6, f)) * (0.7 + 0.45 * abs(vB.x)); c = mix(vec3(1.0, 0.62, 0.06), vec3(1.0, 0.92, 0.5), clamp(g * g, 0.0, 1.0)) * 1.75; occ = 0.3; } // 亮光叠上去，不许把水压暗
  else { float R = length(q), px = fwidth(R) * 1.2; for (int j = 0; j < 2; j++) { float x = fract(uT * 0.6 + float(j) * 0.5 + vB.z), d = abs(R - mix(0.35, 0.97, x)); a = max(a, (1.0 - smoothstep(0.03 * (1.0 - x) + 0.004, 0.03 * (1.0 - x) + 0.004 + px, d)) * smoothstep(0.0, 0.15, x) * (1.0 - x)); } c = vec3(1.0, 0.88, 0.45) * 1.15; }
  a *= al; if (a < 0.006) discard; vec3 l = k < 0.5 || (k > 1.5 && k < 2.5) ? vL * 0.8 : vL; if (k > 7.5 && k < 8.5) l = clamp(l, 0.8, 1.1); // 警告圈在暗处也得亮，大太阳底下也不许泛白
  gl_FragColor = vec4((c * l * vFog.w + vFog.rgb) * a, a * occ);
}`;
export class Marks {
  private a = new Float32Array(CAP * F); private n = 0; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private mesh: THREE.Mesh;
  constructor(e: Engine) {
    const p = new THREE.PlaneGeometry(2, 2, SEG, SEG), g = this.geo; g.index = p.index; g.setAttribute('position', p.getAttribute('position')); this.buf = new THREE.InstancedInterleavedBuffer(this.a, F); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 3; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    const mat = (c: number) => fxMaterial(false, false, VERT(c), FRAG, { ...SURF_UNIFORMS, uT: T, uTint: { value: [new THREE.Vector3(1, 1, 1), ...TINT.map((t) => new THREE.Vector3(...(t === 'plain' ? ([1, 0.74, 0.5] as const) /* 愣头青的尾迹不用红：红只留给快断的线 */ : HUE[t])))] } } as Record<string, THREE.IUniform>), casc = () => Math.max(2, e.q.cascades);
    this.mesh = new THREE.Mesh(g, mat(casc())); this.mesh.frustumCulled = false; this.mesh.renderOrder = 43; this.mesh.layers.set(LAYER.FX); e.scene.add(this.mesh); let was = casc(); e.onQuality(() => { if (casc() === was) return; was = casc(); (this.mesh.material as THREE.Material).dispose(); this.mesh.material = mat(was); });
  }
  /** 这一帧要它在，每帧都得叫。sx sy 半宽半长（米），rot 朝向，up 往镜头方向提几米免得被浪尖切掉；tint 0 白，其余是 TINT 里第几种脾气加一 */
  add(kind: number, x: number, z: number, sx: number, sy: number, rot: number, al: number, a = 0, b = 0, c = 0, up = 0.35, tint = 0) {
    if (this.n >= CAP || al < 0.01) return; const o = this.n++ * F, A = this.a; A[o] = x; A[o + 1] = z; A[o + 2] = sx; A[o + 3] = sy; A[o + 4] = rot; A[o + 5] = kind; A[o + 6] = al; A[o + 7] = up; A[o + 8] = a; A[o + 9] = b; A[o + 10] = c; A[o + 11] = tint;
  }
  flush() { T.value = clock.now % 1000; this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * F); this.buf.needsUpdate = true; } this.n = 0; }
}
const T = { value: 0 };
