// 贴在水面上的记号：水下的鱼影、天上那条鱼的影子、落点圈、沙丁群、白水纹、沉下去的漩、尾迹、开锅的水、揭晓时映在海面上的光。一次绘制画完。
// 顶点直接用海面自己的公式贴着浪走，不在 CPU 上查海面高度。
import * as THREE from 'three';
import type { Engine } from '../src/render/engine';
import { GLSL_LIGHT, fxMaterial } from '../src/render/fx/core';
import { SURF_UNIFORMS, surfGlsl } from '../src/render/ocean/surface';
import { LAYER } from '../src/render/shared';
import { clock, type C3 } from '../ride/splash';
import { COAT_HUE, ICE, TINT } from './fishes-coat';

/** shadow 天上那条鱼的影子（a 离水几成高，b 再浓几成：挑起来的那条要看得见）；ring 落点圈（a 从边上往中间填满几成，b 半径，c 锁定几成）；shoal 鱼群（a 慌，b 抱团）；
 * shade 水下一条鱼的影子（a 有多深、边有多虚，b 摆尾的相位，再加 10 × SHAPE，c 身子往哪边弯，tint 摆多大；al 用 lit() 包一下，还能捎上「亮几成」：正被往上提的一圈圈变亮，远海巨鲨的是眼睛）；gleam 揭晓时映在海面上的光（a 星光几成，b 种子）；ripple 一圈圈朴素的白水纹（c 相位）；
 * whirl 沉下去时水面拧成的漩（a 已过几成）；dim 鱼在深处时正上方那一小片微微发暗的水（a 多深，b 种子）；trail 尾迹；boil 开了锅的水（a 多凶，b 底下那团黑影多大）；fin 立着的背鳍（sx 半长，sy 多高，b 后缘咬掉几块）；spout 冲天的水柱（a 过了几成，sx 半宽，sy 多高） */
export const M = { shadow: 0, ring: 1, shoal: 2, shade: 3, gleam: 4, ripple: 5, whirl: 6, dim: 7, trail: 9, boil: 10, fin: 11, spout: 12 } as const;
/** 搏斗里身后的浪、爆点用的颜色：0 白，其余见 fishes-coat 的 tintOf。金、黄、橙的换成它身上别的冷色或近白：金色只留给「能提了」，红只留给快断的线 */
const COOL: Partial<Record<string, C3>> = { plain0: [1, 0.86, 0.8], plain2: [1, 0.72, 0.66], feint0: [0.9, 0.95, 1], feint3: [0.78, 0.66, 1], high0: [0.36, 0.62, 1], skip1: [0.2, 0.8, 0.92] };
export const HUE: C3[] = [[1, 1, 1], ...TINT.flatMap((t) => COAT_HUE[t].map((c, i) => COOL[t + i] ?? c)), ICE], TRAIL = HUE.map((c) => new THREE.Vector3(...c));
/** 影子的剪影：愣头青粗短，回马枪细长大叉尾，滑头胸鳍宽，潜水艇又大又黑，鲯鳅头大身窄（打水漂的更细）；远海巨鲨宽肩膀、大胸鳍；
 * 小鱼圆墩墩一小团，海鲈宽背大头、沉甸甸的，金枪鱼两头尖、月牙尾，星空鱼长鳍大尾、身上有星星在闪，动次的船是一大团黑（大鳍大尾，没有眼睛） */
export const SHAPE = { plain: 0, high: 1, double: 2, feint: 3, dive: 4, skip: 5, huge: 6, fry: 7, bass: 8, tuna: 9, star: 10, rig: 11 } as const;
/** 影子有多浓、亮几成，并成一个数 */
export const lit = (al: number, k: number) => al + 2 * Math.round(15 * Math.min(1, Math.max(0, k)));
const CAP = 120, F = 12, SEG = 10;
const VERT = (casc: number) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec4 a0, a1, a2; out vec2 vQ; out vec3 vW; out vec3 vL; out vec4 vFog; flat out vec4 vA; flat out vec4 vB; flat out vec3 vT; flat out float vE; uniform vec3 uTint[${TRAIL.length}];
${GLSL_LIGHT}
${surfGlsl(casc)}
void main() {
  vec2 q = position.xy, f = vec2(-sin(a1.x), -cos(a1.x)), r = vec2(cos(a1.x), -sin(a1.x)), l = q * a0.zw; if (a1.y > 10.5) l = vec2(0.0);
  vec2 p = a0.xy + r * l.x + f * l.y, m, sh; float A; vec3 d = surfDisp(p, 0.4, m, A, sh); d = surfDisp(p - d.xz, 0.4, m, A, sh); vec3 w = vec3(p.x, d.y, p.y); if (a1.y > 10.5) w += (a1.y > 11.5 ? normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])) : vec3(f.x, 0.0, f.y)) * (q.x * a0.z) + vec3(0.0, (q.y * 0.5 + 0.5) * a0.w - (a1.y > 11.5 ? 0.5 : 0.12), 0.0); vW = w; vec3 to = uCam - w; float D = length(to); w += to / D * min(a1.w, D * 0.2);
  vQ = q; vL = fxLight(vW, 0.6); vFog = fxFog(vW); vA = a1; vB = vec4(a2.xyz, a0.z); vT = uTint[int(a2.w + 0.5)]; vE = a2.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, FRAG = /* glsl */ `
precision highp float; precision mediump sampler2DArray;
in vec2 vQ; in vec3 vW; in vec3 vL; in vec4 vFog; flat in vec4 vA; flat in vec4 vB; flat in vec3 vT; flat in float vE; uniform sampler2DArray uAtlas; uniform float uT;
float h1(float n) { return fract(sin(mod(n, 97.0) * 91.7 + 1.3) * 4375.85); }
void main() {
  float k = vA.y, al = vA.z, a = 0.0; vec3 c = vec3(1.0); vec2 q = vQ; float occ = 1.0; vec3 em = vec3(0.0); // em 不靠天光、自己亮的那点
  if (k < 0.5) { // 鱼影：身子、尾叉、两片胸鳍；离水越高边越虚、越淡
    float s = 0.05 + 0.2 * vB.x, y = q.y, t = clamp((y + 0.72) / 1.62, 0.0, 1.0), w = 0.27 * pow(max(sin(3.1416 * pow(t, 0.78)), 0.0), 0.75) + 0.03, body = 1.0 - smoothstep(w - s * 0.5, w + s, abs(q.x)); body *= smoothstep(-0.8, -0.7, y) * (1.0 - smoothstep(0.88, 0.96, y));
    float e = abs(q.x), tail = 1.0 - smoothstep(-s * 0.4, s, max(max(-0.95 - y + e * 0.1, y + 0.62 + e * 0.5), e - 0.42)), fin = 1.0 - smoothstep(-s * 0.3, s * 0.8, max(max(y - 0.36 + e * 0.75, 0.12 - y - e * 0.5), e - 0.6)); a = max(body, max(tail * 0.95, fin * 0.8)) * mix(0.32, 0.2, vB.x) * (1.0 + vB.y); c = vec3(0.0, 0.035, 0.12); } // 影子要淡：醒目的只有落点圈
  else if (k < 1.5) { // 落点：一个实边的白圈，画多大接多大；白从边上往中间填，填满就是落水。锁定了变金
    float R = length(q) * vB.w, r = vB.y, px = fwidth(R) * 1.1, w = 0.13 + 0.03 * vB.z, in_ = 1.0 - smoothstep(r - px, r + px, R), f = in_ * smoothstep(r * (1.0 - vB.x) - 0.12 - px, r * (1.0 - vB.x) + 0.12 + px, R), ln = 1.0 - smoothstep(w - px, w + px, abs(R - r + w));
    c = mix(vec3(1.0), vec3(1.0, 0.72, 0.08), vB.z) * (1.15 + 0.2 * vB.z); a = max(max(ln, f * (0.46 + 0.12 * vB.z)), in_ * 0.07); }
  else if (k < 2.5) { // 鱼群：水色微微一深，里头碎银子似的亮点淌来淌去；越慌越亮越碎。不许糊成一团黑影，不然跟大鱼的影子分不开
    vec4 n = texture(uAtlas, vec3(vW.xz * 0.05 + uT * 0.012, 5.0)); float R = length(q) + (n.b - 0.5) * 0.45, m = 1.0 - smoothstep(0.15, 0.95, R); vec2 g = vW.xz * 1.15 + vec2(sin(uT * 0.7 + vW.z * 0.4), cos(uT * 0.6 + vW.x * 0.4)) * 0.8, i = floor(g), f = fract(g) - 0.5; float h = h1(i.x * 7.0 + i.y * 31.0), t = pow(max(sin(uT * (2.2 + 3.5 * vB.x) + h * 40.0), 0.0), 6.0) * step(0.62 - 0.3 * vB.x, h), a_ = h * 6.28; f = vec2(f.x * cos(a_) - f.y * sin(a_), f.x * sin(a_) + f.y * cos(a_));
    float tw = (1.0 - smoothstep(0.6, 1.0, length(f / vec2(0.36, 0.1)))) * t * m; c = mix(vec3(0.0, 0.2, 0.34), vec3(0.85, 1.0, 1.0), tw); a = max(m * mix(0.16, 0.24, vB.y), tw * 0.95); }
  else if (k < 3.5) { // 水下一条鱼的影子：压在水色里，浪光照样从上头过；越深越淡、边越虚。身子一节一节往后摆，看得出怎么游
    q *= 1.22; float lt = floor(al * 0.5); al -= 2.0 * lt; lt /= 15.0; vec4 n = texture(uAtlas, vec3(vW.xz * 0.09 + uT * 0.021, 5.0)), g = texture(uAtlas, vec3(vW.xz * 0.21 - uT * 0.034, 5.0)); q += (vec2(n.b, g.b) - 0.5) * (0.04 + 0.06 * vB.x); // 隔着水看，边一直在晃
    float id = floor(vB.y * 0.1 + 0.01), ph = vB.y - 10.0 * id, mahi = abs(id - 1.0) < 0.5 || abs(id - 5.0) < 0.5 ? 1.0 : 0.0, rg_ = id > 10.5 ? 1.0 : 0.0, hg = abs(id - 6.0) < 0.5 ? 1.0 : rg_, fy_ = abs(id - 7.0) < 0.5 ? 1.0 : 0.0, bs = abs(id - 8.0) < 0.5 ? 1.0 : 0.0, tu = abs(id - 9.0) < 0.5 ? 1.0 : 0.0, sr = abs(id - 10.0) < 0.5 ? 1.0 : 0.0, db = abs(id - 2.0) < 0.5 ? 1.0 : 0.0, fe = abs(id - 3.0) < 0.5 ? 1.0 : 0.0, dv = abs(id - 4.0) < 0.5 ? 1.0 : 0.0, fat = id < 0.5 ? 1.2 : id < 1.5 ? 1.05 : id < 2.5 ? 0.74 : id < 3.5 ? 0.9 : id < 4.5 ? 1.24 : id < 5.5 ? 0.78 : id < 6.5 ? 1.3 : id < 7.5 ? 1.7 : id < 8.5 ? 1.4 : id < 9.5 ? 1.08 : id < 10.5 ? 1.02 : 1.62, y = q.y, back = clamp((0.62 - y) / 1.5, 0.0, 1.0), x = q.x + sin(y * 3.1 + ph) * vE * back * (0.35 + back) + vB.z * (0.28 * y * y - 0.12), e = abs(x), s = mix(0.06, 0.17, vB.x), t = clamp((y + 0.74) / 1.62, 0.0, 1.0);
    float w = mix(0.26 * pow(max(sin(3.1416 * pow(t, 1.25 + 0.3 * bs - 0.15 * fy_)), 0.0), 0.85 + 0.35 * tu), 0.235 * pow(t, 0.55) * smoothstep(1.02, 0.86, t), mahi) * fat + 0.022, bd = (e - w) + 4.0 * (max(y - 0.89, 0.0) + max(-0.76 - y, 0.0));
    float u = -0.6 - y, tl = max(max(abs(e - (0.05 + u * (mix(0.75, 0.95, mahi) + 0.3 * db + 0.5 * hg - 0.4 * fy_ + 0.7 * tu + 0.1 * sr))) - (mix(0.075, 0.06, mahi) + 0.02 * hg + 0.1 * fy_ + 0.035 * bs - 0.012 * tu + 0.015 * sr) * (1.0 - 0.6 * clamp(u / 0.4, 0.0, 1.0)), -u), u - mix(0.36, 0.4, mahi) - 0.12 * db + 0.05 * hg + 0.08 * fy_ + 0.06 * tu - 0.1 * sr), fy = mix(0.3, 0.42, mahi) - 0.06 * db, fl = mix(0.58, 0.36, mahi) + 0.28 * fe + 0.08 * dv - 0.1 * db + 0.27 * hg - 0.06 * fy_ + 0.08 * bs + 0.02 * tu + 0.18 * sr + 0.05 * rg_, fn = max(max(y - fy + e * (0.85 - 0.3 * fe + 0.35 * tu), fy - 0.2 - 0.1 * max(max(fe, sr), hg) + 0.07 * tu - y - e * (0.5 - 0.15 * fe)), e - fl), d = min(bd, min(tl, fn)), m = 1.0 - smoothstep(-s * 0.55, s * 0.8, d);
    a = m * mix(1.0, 0.68 + 0.2 * hg, smoothstep(0.52, 0.8, g.r * 0.6 + n.r * 0.5)); c = mix(mix(vec3(0.0, 0.085, 0.15), vec3(0.0, 0.03, 0.07), max(max(dv, hg), max(bs, 0.5 * tu))), vec3(0.02, 0.025, 0.13), sr);
    float nt_ = 1.0 - smoothstep(0.1, 0.75, dot(vL, vec3(0.3, 0.55, 0.15))); em = vec3(0.03, 0.085, 0.13) * nt_ * smoothstep(-0.26, 0.05, d) * (0.3 + 1.2 * g.r) * (1.0 - 0.6 * vB.x) * (1.0 - 0.6 * sr); // 天黑、天没亮的时候黑影跟黑水分不开：身子靠边的地方泛一点冷亮，像它搅亮了身边的水。再亮就成了霓虹描边
    if (sr > 0.5) { vec2 g_ = q * 8.0 + 3.0, i_ = floor(g_), o_ = fract(g_) - 0.5; float h_ = h1(i_.x * 7.0 + i_.y * 31.0), z_ = 0.16 + 0.16 * fract(h_ * 7.7); o_ -= (vec2(fract(h_ * 13.0), fract(h_ * 29.0)) - 0.5) * 0.5; em += m * lt * vec3(0.55, 0.75, 1.0) * step(0.45, h_) * (1.0 - smoothstep(z_ * 0.3, z_, length(o_))) * (0.35 + 0.65 * sin(uT * (1.5 + 2.5 * h_) + h_ * 40.0)) * 1.1 * (0.12 + 0.88 * nt_) + lt * nt_ * vec3(0.03, 0.07, 0.2) * smoothstep(-0.3, 0.05, d); lt = 0.0; } // 星空鱼：黑影里几点星一明一暗
    if (lt > 0.0) { if (rg_ > 0.5) {} else if (hg > 0.5) { vec2 v_ = vec2(e - 0.118 + (y - 0.62) * 0.55, y - 0.62); float ey = 1.0 - smoothstep(0.5, 1.0, length(v_ / vec2(0.022, 0.062))); c = mix(c, vec3(0.3, 0.95, 1.15), ey * lt); a = max(a, ey * lt * 0.9); } /* 黑影里两只亮着的眼睛 */ else { float r_ = lt * smoothstep(-0.11, -0.02, d) * m; c = mix(c, vec3(0.42, 1.05, 1.12), r_ * (0.7 + 0.5 * g.r)); a = max(a, r_ * 0.8); } } } // 被提着往上来：从边上一圈圈亮起来
  else if (k < 4.5) { // 映在海面上的光：倒影被浪切成一道道横着的亮片，往镜头这边拖得长些；星光那种还倒映着一颗颗星。只往上加亮，不压暗水
    vec2 rt_ = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])), in_ = vec2(rt_.y, -rt_.x), w = vec2(-dot(vW.xz, rt_), dot(vW.xz, in_)), q_ = vec2(-dot(vec2(q.x, -q.y), rt_), -dot(vec2(q.x, -q.y), in_)); /* 镜头能转：一道道横的、朝镜头拖长的，都照画面的左右远近来 */ float R = length(q_ * vec2(1.0, q_.y < 0.0 ? 1.0 : 0.8)), m = pow(max(1.0 - R, 0.0), 1.7), v = w.y * 1.5 + 0.3 * sin(w.x * 1.3 + uT * 1.2), i_ = floor(v), l_ = fract(v) - 0.5, n = texture(uAtlas, vec3(w.x * 0.1 + h1(i_) * 3.0 + uT * 0.03 * (h1(i_ + 9.0) - 0.5), i_ * 0.137 + 0.3, 5.0)).b, t_ = smoothstep(0.42, 0.6, n) * (0.55 + 0.45 * sin(uT * (2.0 + 3.0 * h1(i_ + 4.0)) + i_ * 1.7)), wv = t_ * (1.0 - smoothstep(0.1, 0.34 * t_ + 0.12, abs(l_))); c = mix(vT, vec3(1.0), 0.28 * wv * m); a = m * (0.14 + mix(1.0, 0.3, vB.x) * wv);
    if (vB.x > 0.01) { float st = 0.0, rm = smoothstep(1.0, 0.55, R); for (int j = 0; j < 2; j++) { vec2 g = w * (j < 1 ? 0.55 : 0.9) + vec2(vB.y * 7.0 + float(j) * 3.7), i = floor(g), o = fract(g) - 0.5; float h1_ = h1(i.x * 7.0 + i.y * 31.0 + float(j) * 13.0), h2 = h1(h1_ * 61.0 + 3.0); o -= (vec2(h2, fract(h2 * 7.3)) - 0.5) * 0.5; o.x += 0.04 * sin(uT * 2.1 + w.y * 6.0); float tw = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uT * (1.8 + 2.6 * h2) + h1_ * 40.0), 2.0), z = (0.07 + 0.09 * h2) * (0.6 + 0.4 * tw), px = fwidth(g.x) * 1.1; vec2 e = abs(o); st += step(0.42, h1_) * tw * max(1.0 - smoothstep(z * 0.5, z * 0.5 + px, length(o)), max((1.0 - smoothstep(0.0, z * 2.6, e.x)) * (1.0 - smoothstep(0.0, 0.02 + px, e.y)), (1.0 - smoothstep(0.0, z * 2.0, e.y)) * (1.0 - smoothstep(0.0, 0.02 + px, e.x)))); }
      a += st * rm * 1.3 * vB.x; c = mix(c, vec3(0.94, 0.98, 1.0), clamp(st * rm, 0.0, 1.0) * vB.x); }
    c *= 1.1; occ = 0.0; }
  else if (k < 5.5) { // 白水纹：从身子外头往外漾，细细的两圈，边上被浪咬碎；不压在鱼身上
    float R = length(q), n = texture(uAtlas, vec3(vW.xz * 0.16 + uT * 0.02, 5.0)).b, px = fwidth(R) * 1.2; R += (n - 0.5) * 0.09; for (int j = 0; j < 2; j++) { float x = fract(uT * 0.45 + float(j) * 0.5 + vB.z), w = 0.012 * (1.0 - 0.6 * x), d = abs(R - mix(0.6, 0.94, x)); a = max(a, (1.0 - smoothstep(w, w + px + 0.01, d)) * smoothstep(0.0, 0.2, x) * (1.0 - x) * smoothstep(0.36, 0.56, n)); } c = vec3(0.92, 1.0, 1.0); }
  else if (k < 6.5) { // 漩：三股白沫往里拧，中间一个黑窝
    float R = length(q), th = atan(q.y, q.x), n = texture(uAtlas, vec3(vW.xz * 0.3, 5.0)).r, sw = 0.5 + 0.5 * sin(3.0 * th + 7.0 * log(R + 0.08) + uT * 11.0), arm = smoothstep(0.45, 0.85, sw * (0.6 + 0.8 * n)) * smoothstep(0.1, 0.3, R) * (1.0 - smoothstep(0.72, 1.0, R)), hole = 1.0 - smoothstep(0.1, 0.62, R);
    c = mix(vec3(0.0, 0.05, 0.13), mix(vec3(1.0), vT, 0.3), arm); a = max(arm * 0.95, hole * 0.75) * smoothstep(0.0, 0.12, vB.x) * (1.0 - smoothstep(0.6, 1.0, vB.x)); }
  else if (k < 7.5) { float n = texture(uAtlas, vec3(vW.xz * 0.11 + uT * 0.02 + vB.y, 5.0)).b, m = max(1.0 - length(q) * (0.9 + 0.35 * n) - 0.12 * n, 0.0); a = m * m * (3.0 - 2.0 * m); c = vec3(0.0, 0.05, 0.11); } // 只是水色一深，没有边
  else if (k < 9.5) { float n = texture(uAtlas, vec3(vW.xz * 0.24, 5.0)).r, e = 1.0 - q.x * q.x, m = e * e * (1.0 - abs(q.y)) * 0.75; c = mix(vT * 1.3, vec3(1.0), smoothstep(0.5, 0.95, n * e) * 0.5); a = m * (0.55 + 0.6 * n); } // 尾迹：一截一截带颜色的光，连成它游过的那条弧
  else if (k < 10.5) { // 开锅：一个个泡鼓起来又破掉，碎白翻来翻去；b > 0 时底下有个大家伙要顶上来，中间的水先黑下去，越黑越大
    float R = length(q), m = 1.0 - smoothstep(0.35, 1.0, R + 0.25 * (texture(uAtlas, vec3(vW.xz * 0.05, 5.0)).b - 0.5)), b = 0.0; vec4 f = texture(uAtlas, vec3(vW.xz * 0.13 + vec2(uT * 0.05, uT * 0.03), 5.0)), g = texture(uAtlas, vec3(vW.xz * 0.21 - vec2(uT * 0.07, -uT * 0.04), 5.0));
    for (int j = 0; j < 2; j++) { vec2 u = vW.xz * (0.75 + 0.5 * float(j)) + float(j) * 3.7, i = floor(u), o = fract(u) - 0.5; float h = h1(i.x * 7.0 + i.y * 31.0 + float(j) * 13.0), t = uT * (0.9 + 0.8 * h) + h * 9.0, c_ = floor(t), h2 = h1(h * 50.0 + c_); t = fract(t); vec2 w = o - (vec2(h2, fract(h2 * 7.3)) - 0.5) * 0.5; float r = 0.08 + 0.2 * t, d = length(w), px = fwidth(u.x); b = max(b, max((1.0 - smoothstep(0.03, 0.03 + px, abs(d - r))), (1.0 - smoothstep(r - px, r, d)) * 0.35) * (1.0 - t * t) * step(1.0 - 0.75 * vB.x, h2)); }
    float w = smoothstep(1.12 - 0.42 * vB.x * m, 1.4 - 0.4 * vB.x * m, f.r + g.r * 0.8); c = mix(vec3(0.25, 0.85, 0.95), vec3(1.0), clamp(w + b, 0.0, 1.0)); a = m * max(max(w * 0.95, b * 0.9), 0.16 * vB.x); if (vB.y > 0.0) { float r = mix(0.3, 0.86, vB.y), k_ = (1.0 - smoothstep(r - 0.3, r, R + 0.2 * (f.b - 0.5))) * (0.5 + 0.35 * vB.y), wh = clamp(max(w, b) * smoothstep(r - 0.42, r - 0.05, R) + 0.4 * b, 0.0, 1.0) * m; c = mix(vec3(0.0, 0.05, 0.12), vec3(1.0), wh); a = max(k_, wh * 0.95); } }
  else if (k > 11.5) { // 水柱：一下顶到头，腰细头大，再从里往外碎掉、塌下来
    float h = q.y * 0.5 + 0.5, u = vB.x, tp = 0.8 * (1.0 - pow(1.0 - min(u / 0.28, 1.0), 3.0)) * (1.0 - 0.7 * smoothstep(0.42, 1.0, u)), y = h / max(tp, 0.02), hw = mix(0.6, 0.36, smoothstep(0.0, 0.3, y)) + 0.4 * pow(min(y, 1.1), 4.0) * (0.5 + 0.5 * u);
    vec4 s = texture(uAtlas, vec3(q.x * 0.55 + vB.y, h * 0.5 - uT * 0.9, 6.0)), g = texture(uAtlas, vec3(q.x * 0.8 + vB.y, h * 1.5 - uT * 1.7, 5.0)); float e = abs(q.x) / hw + (s.r - 0.5) * 0.45 + (g.r - 0.5) * 0.55, er = 0.02 + 0.85 * smoothstep(0.3, 1.0, u);
    a = (1.0 - smoothstep(0.78, 0.92, e)) * (1.0 - smoothstep(0.9, 1.0, h)) * (1.0 - smoothstep(0.88, 1.0, abs(q.x))) * (1.0 - smoothstep(0.86, 0.98, y + (g.r - 0.5) * 0.45)) * smoothstep(er - 0.12, er + 0.06, 0.15 + 0.5 * s.r + 0.55 * g.r); c = mix(vec3(0.3, 0.8, 0.95), vec3(1.05), clamp(0.15 + s.r * 0.7 + 0.45 * g.r + 0.25 * e, 0.0, 1.0)); }
  else { // 背鳍：前缘往后掠，后缘内凹，顶着一道亮边
    float h = q.y * 0.5 + 0.5, lead = mix(0.92, -0.5, pow(h, 1.35)), tr = -0.62 + 0.5 * h * (1.0 - h) + vB.y * (0.24 * exp(-pow((h - 0.62) / 0.06, 2.0)) + 0.2 * exp(-pow((h - 0.36) / 0.05, 2.0))), px = fwidth(q.x) * 1.5, m = smoothstep(tr - px, tr + px, q.x) * (1.0 - smoothstep(lead - px, lead + px, q.x)) * (1.0 - smoothstep(0.94, 0.99, h)); if (m < 0.02) discard; float ed = 1.0 - smoothstep(0.05 - 0.035 * vB.y, 0.16 - 0.1 * vB.y, lead - q.x); c = mix(vec3(0.015, 0.03, 0.13), vec3(0.55, 0.95, 1.1), max(ed, (0.25 - 0.2 * vB.y) * h)); a = m; }
  a *= al; if (a < 0.006) discard; vec3 l = k < 0.5 || (k > 1.5 && k < 2.5) ? vL * 0.8 : vL; if (k > 0.5 && k < 1.5) l = clamp(l, 0.8, 1.1); /* 落点圈在暗处也得亮，大太阳底下也不许泛白 */ if (k > 3.5 && k < 4.5) l = max(l, vec3(0.5)); // 星空鱼映的光是它自己的，夜里不许跟着天光暗下去
  gl_FragColor = vec4(((c * l + em) * vFog.w + vFog.rgb) * a, a * occ);
}`;
export class Marks {
  private a = new Float32Array(CAP * F); private n = 0; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private mesh: THREE.Mesh;
  constructor(e: Engine) {
    const p = new THREE.PlaneGeometry(2, 2, SEG, SEG), g = this.geo; g.index = p.index; g.setAttribute('position', p.getAttribute('position')); this.buf = new THREE.InstancedInterleavedBuffer(this.a, F); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 3; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = 0;
    const mat = (c: number) => fxMaterial(false, false, VERT(c), FRAG, { ...SURF_UNIFORMS, uT: T, uTint: { value: TRAIL } } as Record<string, THREE.IUniform>), casc = () => Math.max(2, e.q.cascades);
    this.mesh = new THREE.Mesh(g, mat(casc())); this.mesh.frustumCulled = false; this.mesh.renderOrder = 43; this.mesh.layers.set(LAYER.FX); e.scene.add(this.mesh); let was = casc(); e.onQuality(() => { if (casc() === was) return; was = casc(); (this.mesh.material as THREE.Material).dispose(); this.mesh.material = mat(was); });
  }
  /** 这一帧要它在，每帧都得叫。sx sy 半宽半长（米），rot 朝向，up 往镜头方向提几米免得被浪尖切掉；tint 见 TRAIL */
  add(kind: number, x: number, z: number, sx: number, sy: number, rot: number, al: number, a = 0, b = 0, c = 0, up = 0.35, tint = 0) {
    if (this.n >= CAP || al < 0.01) return; const o = this.n++ * F, A = this.a; A[o] = x; A[o + 1] = z; A[o + 2] = sx; A[o + 3] = sy; A[o + 4] = rot; A[o + 5] = kind; A[o + 6] = al; A[o + 7] = up; A[o + 8] = a; A[o + 9] = b; A[o + 10] = c; A[o + 11] = tint;
  }
  flush() { T.value = clock.now % 1000; this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * F); this.buf.needsUpdate = true; } this.n = 0; }
}
const T = { value: 0 };
