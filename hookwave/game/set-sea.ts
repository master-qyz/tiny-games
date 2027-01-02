// 长浪与内湾的水。海面着色器不动源码，只在它外面接几段（换画质会重造一套，得再接一次）：
//   一，长浪的形状换成规则里那个式子（swell.ts），画面抬多高、船就托多高，一分不差；
//   二，浪脊卷白、背面透亮、脚下压暗，老远就看见一道道往前推；浪到哪儿，水面上的沫和碎光就顺着它被带出去一段，再慢慢退回来；三，内湾偏翠绿、起伏小，礁上浪一到就碎成一片白，礁柱的影子落到水上；
//   四，守在原地的浪墙：它不走，走的是水。水面上的沫和竖纹往坡上吸、翻过浪脊、往身后流，浪唇一段一段轮着往下翻，看着就是一道一直往湾里推的浪。海面的网格越远越疏，几十米外画不出这么窄的脊，远处换成 world/waves.ts 里那条带子，两边用同一份颜色（WALL）；
//   五，小银鱼的光（world/silver.ts）和掀船那一大片白花花的，也在这儿落到水面上。
import * as THREE from 'three';
import type { Stage } from '../src/game/stage';
import type { SurfaceFeature } from '../src/render/api';
import { clamp, smooth } from '../src/core/math';
import { P, WHITE, rnd } from '../ride/splash';
import { TEX } from '../src/render/fx/atlas';
import { GLSL_LIGHT, fxMaterial } from '../src/render/fx/core';
import { SURF_UNIFORMS } from '../src/render/ocean/surface';
import { LAYER } from '../src/render/shared';
import { Rng } from '../src/core/rng';
import type { Reef, SeaState, Swell } from './api';
import type { Fx } from './fx';
import { BAY, O, REEFS, SURF, at, uv } from './map';
import { CARRY, swellAt } from './swell';
import { G } from './spec';
import { SIL, SIL_MIX, SIL_PARS } from './world/silver';

/** 半长超过它的长沟才当作长浪：别的地方用的小浪墙照旧 */
const LONG = 20, /** 半长超过它的就是扫过整片海的那道大浪：白沫连成一线、透光更亮、浪前浪后压得更暗 */ HUGE = 50, /** 半长不到它的是远海滚过去的那种：浪脊上一线碎白，前坡透亮发青，后坡暗一点 */ OPEN = (G.swell.roll.half + SURF.half) / 2, /** 一共几格：0~2 近岸的，3 扫过整片海的，4~5 远海滚过去的。正式游戏里没有近岸的和扫过整片海的，头两格给离得最近的两段浪墙，剩下四格给走着的浪 */ SLOTS = 6, /** 浪墙最多画进海面几段 */ WALLS = 2, V4 = () => new THREE.Vector4(), WET = { /** 每道浪：脊的中点、往哪走；多高、多厚、半长。uSetKeep 船和钩着的鱼：它们跟前的水不挪，不然尾迹会从身上脱开 */ uSetW: { value: Array.from({ length: SLOTS }, V4) }, uSetH: { value: Array.from({ length: SLOTS }, V4) }, uSetN: { value: 0 }, uSetKeep: { value: V4() }, uSetReef: { value: REEFS.map((r) => new THREE.Vector4(r.x0, r.z0, r.x1, r.z1)) }, uSetBay: { value: new THREE.Vector3(at(BAY.u, BAY.v).x, at(BAY.u, BAY.v).z, BAY.r + 5) }, /** 白花花的一片：中心、多大、多浓 */ uBoil: { value: V4() }, ...SIL };
/** 浪墙的朝向上加这么多整圈：正弦余弦不变，着色器一看大于 20 就知道它是墙 */
const FLAG = Math.PI * 8;
/** 海面里的浪墙离镜头几个浪厚开始矮下去、到几个浪厚就没了；带子在它矮下去之前先盖上。近处不归它：那儿海面自己的细浪更像水 */
export const FAR = { a: 13, b: 24, on: 10, full: 14 } as const;
const H_OLD = 'else if (B.x == 3.0) { vec2 ax', H_NEW = `else if (B.x == 3.0 && h < 0.0 && B.z > ${LONG}.0) { vec2 ax = vec2(-sin(B.y), -cos(B.y)); float v = (d.x * ax.y - d.y * ax.x) / r, o = abs(dot(d, ax)) - B.z; if (B.y > 20.0) { o = max(o, 0.0) / r; v = -h * exp(-v * v - o * o) * (1.0 - smoothstep(${FAR.a}.0 * r, ${FAR.b}.0 * r, distance(p, uCam.xz))); y += max(v - wm_, 0.0); wm_ = max(wm_, v); } else y -= h * exp(-v * v) * (1.0 - smoothstep(-0.28, 0.0, o / B.z)); }\n    ${H_OLD}`, /** 几段墙挨着的地方取最高的，先记着 */ Y_OLD = 'float featH(vec2 p) {\n  float y = 0.0;', Y_NEW = `${Y_OLD} float wm_ = 0.0;`;
/** 浪墙长什么样，海面近处和远处那条带子共用。u 沿浪脊几米，s 前后几个浪厚（正的朝湾里那面），w 浪厚，b 更高那道几成。返回白沫几成；k：这一段正破着几成、竖纹、前坡、浪多高的地方 */
export const WALL = /* glsl */ `
float wallAt(float u, float s, float w, float b, out vec4 k) {
  float X = s * w, fl = X + mix(3.4, 5.2, b) * uTime, v = exp(-s * s), fr = smoothstep(-0.15, 0.2, s) * (1.0 - smoothstep(1.35, 2.3, s)), T = uTime;
  float br = smoothstep(0.43, 0.6, texture2D(uFoamT, vec2(u * 0.0105 + T * 0.007, T * 0.0045)).b), n = texture2D(uFoamT, vec2(u * 0.037 + 0.2, X * 0.016 - T * 0.06)).b, n2 = texture2D(uFoamT, vec2(u * 0.113 + X * 0.03, X * 0.045 - T * 0.17)).b, tg = clamp((n * 0.45 + n2 * 0.55 - 0.5) * 1.5 + 0.5, 0.0, 1.0); // 一段一段轮着破；往下翻的一绺绺。大小两层叠着取，才看不出一格一格的重样
  vec4 g1 = texture2D(uFoamT, vec2(u * 0.043 + 0.5, fl * 0.011)), g2 = texture2D(uFoamT, vec2(u * 0.157, fl * 0.02)), g3 = texture2D(uFoamT, vec2(u * 0.36 + 0.3, fl * 0.021)); float bk = texture2D(uFoamT, vec2(u * 0.071, fl * 0.018 + 0.3)).b * 0.5 + g1.b * 0.5, rb = g1.b * 0.5 + g2.b * 0.5; // 水顺着坡往上吸，拉出竖纹；翻过去以后在身后拖成一绺绺
  float L = 0.1 + 0.5 * br * smoothstep(0.36, 0.62, n) + 0.12 * tg, q = s + (tg - 0.5) * 0.42, lip = smoothstep(-0.55, -0.12, s) * (1.0 - smoothstep(L * 0.5, L + 0.16, q)) * (0.74 + 0.45 * tg);
  float run = (0.25 + 0.75 * br) * smoothstep(0.5, 0.72, tg) * smoothstep(-0.1, 0.15, s) * (1.0 - smoothstep(L + 0.1, L + 1.0, s)), lace = fr * smoothstep(0.54, 0.74, g3.r * 0.34 + rb * 0.72) * mix(0.34, 0.42, b); // 坡上一丝一丝往上淌的细沫
  float ft_ = s - 1.86 - 0.55 * (n - 0.5), foot = exp(-46.0 * ft_ * ft_) * (0.3 + 0.5 * smoothstep(0.36, 0.64, tg)) * mix(0.72, 0.95, b), ph = fract(X / 15.0 - T * 0.14 + (n - 0.5) * 0.9 + u * 0.004) - 0.5, push = exp(-34.0 * ph * ph) * smoothstep(1.5, 2.0, s) * (1.0 - smoothstep(2.2, 4.3, s)) * smoothstep(0.46, 0.6, rb) * 0.5; // 坡脚一道沫；翻下来的白水一道一道往湾里冲，越冲越散
  float back = s < 0.0 ? exp(0.42 * s) * (0.14 + 0.85 * smoothstep(0.42, 0.62, bk) * (0.55 + 0.45 * br)) * smoothstep(0.0, -0.35, s) + 0.5 * exp(2.2 * s) : 0.0; k = vec4(br, clamp((rb - 0.5) * 1.6 + 0.5, 0.0, 1.0), fr, v); return lip + run * 0.7 + lace + foot + push + back;
}
/** 浪墙的颜色：脚下沉着深蓝，越往上越薄、天光越透，顶上亮成青绿；竖纹一亮一暗 */
vec3 wallTone(vec3 c, vec3 glass, vec4 k, float s, float b) {
  float t = smoothstep(mix(0.06, 0.3, b), mix(0.9, 1.0, b), k.w + (k.y - 0.5) * 0.3); c *= 1.0 - 0.3 * exp(-1.6 * (s - 2.0) * (s - 2.0)) - 0.22 * exp(-0.9 * (s + 1.9) * (s + 1.9)); // 坡前坡后各压暗一道，墙才立得起来
  return mix(mix(c, c * 0.72, k.z * b), glass * (0.62 + 0.75 * k.y), t * max(k.z, 0.5 * smoothstep(-1.3, -0.2, s) * step(s, 0.2)) * 0.92);
}`;
/** 浪薄的地方透过来的青绿。放在一处，两边一个色 */
export const GLASS = 'vec3(0.02, 0.56, 0.56)';
const PARS = /* glsl */ `
uniform vec4 uSetReef[${REEFS.length}], uSetW[${SLOTS}], uSetH[${SLOTS}], uSetKeep; uniform int uSetN; uniform vec3 uSetBay; uniform vec4 uBoil;
${SIL_PARS}
${WALL}
vec2 setCarry(vec2 p) { vec2 o = vec2(0.0); for (int i = 0; i < ${SLOTS}; i++) { if (i >= uSetN) break; vec4 a = uSetW[i], b = uSetH[i]; vec2 d = p - a.xy; float s = dot(d, a.zw) / b.y, u = abs(d.y * a.z - d.x * a.w); if (s > 2.6 || s < -12.0 || u > b.z) continue; o += a.zw * (${CARRY.far.toFixed(2)} * b.x * (s > 0.0 ? exp(-1.1 * s * s) : exp(${CARRY.back.toFixed(2)} * s) * smoothstep(-12.0, -8.0, s)) * (1.0 - smoothstep(0.72, 1.0, u / b.z))); }
  return o * smoothstep(1.5, 9.0, distance(p, uSetKeep.xy)) * smoothstep(1.5, 9.0, distance(p, uSetKeep.zw)); } // 跟 swell.ts 的 swellCarry 同一个式子
float setReef(vec2 p) { float m = 1e3; for (int i = 0; i < ${REEFS.length}; i++) { vec4 q = uSetReef[i]; vec2 a = p - q.xy, b = q.zw - q.xy; m = min(m, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0))); } return m; }
void main() { vec2 wo_ = vec2(0.0); /* 浪墙跟前，白沫的网纹跟着水往坡上、往身后流。别用两道斜杠：原来那一行后头还跟着别的 */`;
const F_OLD = 'else if (b.x == 3.0) { float v', F_NEW = /* glsl */ `else if (b.x == 3.0 && a.w < 0.0 && b.z > ${LONG}.0) {
      vec2 f_ = vec2(cos(b.y), -sin(b.y)); vec2 d_ = vQ.xy - a.xy; float s = dot(d_, f_) / a.z, u = dot(d_, vec2(-sin(b.y), -cos(b.y))); float o_ = max(abs(u) - b.z, 0.0) / a.z; if (o_ < 2.0 && b.y > 20.0 && s > -6.0 && s < 4.3) { // 守在原地的浪墙
        float e = exp(-1.6 * o_ * o_), bg = smoothstep(3.5, 6.0, -a.w); vec4 k_; ft += wallAt(u, s, a.z, bg, k_) * e; body = mix(body, wallTone(body, ${GLASS} * Lw, k_, s, bg), e); wo_ = f_ * (mix(3.4, 5.2, bg) * uTime);
      } else if (abs(u) < b.z && b.y < 20.0 && s > -5.0 && s < 2.5) { // s 向前，u 沿浪脊
        float e = 1.0 - smoothstep(0.72, 1.0, abs(u) / b.z), H = sat(-a.w * 0.6), g = exp(-s * s) * e, rd = setReef(vQ.xy), bg = step(${HUGE}.0, b.z), br = 1.0 - smoothstep(4.0, 21.0, rd), fw = dot(p0, f_);
        float n1 = texture2D(uFoamT, vec2(u * 0.017 + 0.3, fw * 0.004)).b, n2 = texture2D(uFoamT, vec2(u * 0.06, s * 0.16 - uTime * 0.1)).r, n3 = texture2D(uFoamT, vec2(u * 0.085, fw * 0.017)).b, sg = mix(smoothstep(0.4, 0.58, n1 + 0.35 * br), 0.8 + 0.2 * n2, bg);
        if (b.z < ${OPEN.toFixed(1)}) { // 远海滚过来的：浪脊上断断续续一线碎白，前坡薄、天光透过来发青，后坡和坡脚暗一点，身后只剩几绺稀稀的沫
          float bk = smoothstep(0.42, 0.62, n1 * 0.62 + n3 * 0.38), ln = smoothstep(-0.12 - 0.1 * bk, 0.02, s) * (1.0 - smoothstep(0.04 + 0.1 * n2, 0.14 + 0.36 * n2 * bk, s)); ft += H * e * (ln * (0.06 + 0.9 * bk) * (0.4 + 0.9 * n2) + (s < 0.0 ? exp(0.5 * s) * smoothstep(0.5, 0.76, n3) * (0.16 + 0.34 * bk) : 0.0));
          float fr = smoothstep(-0.1, 0.4, s) * (1.0 - smoothstep(0.75, 1.8, s)), dk = (1.0 - smoothstep(-0.7, -0.05, s)) * smoothstep(-3.2, -1.3, s); body *= 1.0 - H * e * (0.3 * dk + 0.2 * exp(-3.0 * (s - 2.0) * (s - 2.0))); body += uSss * Lw * H * e * (fr * (0.26 + 0.26 * n2) + 0.2 * smoothstep(0.55, 1.0, g));
        } else {
        float lip = smoothstep(-0.42, -0.06, s) * (1.0 - smoothstep(0.06 + 0.25 * n2, 0.24 + 0.55 * n2 + 0.7 * br, s)), back_ = s < 0.0 ? exp(s * (1.25 - 0.6 * br)) * smoothstep(0.4, 0.68, n3) : 0.0;
        ft += H * e * (lip * (0.3 + 0.55 * sg + 0.25 * br + 0.45 * bg) * (0.5 + 0.85 * n2) + back_ * (0.2 + 0.36 * sg + 0.45 * br)); // 浪唇一道白，断断续续；身后拖着一绺绺的沫
        ft += H * (1.0 - smoothstep(2.2, 6.0, rd)) * exp(-0.45 * (s + 0.3) * (s + 0.3)) * (0.55 + 0.7 * n3); // 撞上浅礁：整片碎白
        if (bg > 0.5) { float st = texture2D(uFoamT, vec2(u * 0.13, fw * 0.011 + 0.2)).b, bk = step(s, -0.1) * exp(0.62 * s); ft += H * e * bk * smoothstep(0.42, 0.74, st) * 0.62; // 身后一绺绺往下淌的白沫，拖得老长
          body += uSss * Lw * H * e * (0.5 * smoothstep(0.35, 0.95, g) + 0.34 * exp(-2.0 * (s + 0.75) * (s + 0.75))) * (0.7 + 0.6 * n2); body *= 1.0 - 0.3 * H * e * exp(-1.2 * (s + 2.2) * (s + 2.2)); } // 整面后坡透着青绿，坡脚一道暗
        body *= 1.0 - 0.34 * H * e * (exp(-2.2 * (s + 1.45) * (s + 1.45)) + 0.7 * exp(-3.0 * (s - 1.3) * (s - 1.3))); body += uSss * Lw * H * smoothstep(0.28, 0.98, g) * (0.34 + 0.3 * n2); // 浪薄的地方透着光，浪脚压暗
        } } }
    ${F_OLD}`;
const B_OLD = 'float bs = dist < 120.0 ? nearShadow', B_NEW = `{ float by_ = 1.0 - smoothstep(uSetBay.z * 0.8, uSetBay.z * 1.1, distance(p0, uSetBay.xy)); body *= mix(vec3(1.0), vec3(0.74, 1.24, 0.9), by_); if (dist < 100.0 && uShK.x > 0.5) body *= 0.62 + 0.38 * farShadow(vP, vec3(0.0, 1.0, 0.0)); } // 礁柱的影子也落到水上\n  ${B_OLD}`;
/** 海面上不画云影：一团一团的暗斑会被认成水下的鱼影。风吹出来的深浅只留一半 */
const C_OLD = 'float cs = cloudShade(vP);', C_NEW = 'float cs = 0.5;', T_OLD = '(1.0 + 0.16 * patchK + 0.12 * (gm.b - 0.5))', T_NEW = '(1.0 + 0.07 * patchK + 0.05 * (gm.b - 0.5))';
/** 海面上的花纹、沫、尾迹都按这一点取：浪过来时整个往前挪一段 */
const P_OLD = 'vec2 p0 = vQ.xy;', P_NEW = 'vec2 p0 = vQ.xy - setCarry(vQ.xy);';
/** 二百八十米往外的东西不往水里照：远岛上的树会在水面拉成一排竖条；没做的岛藏在雾里，倒影也不能露。夜里街上的灯照进水里好看，留着 */
const R_OLD = 'return vec4(c, f.x * f.y * cf *', R_NEW = 'return vec4(c, f.x * f.y * cf * max(uNight, 1.0 - smoothstep(280.0, 380.0, hz)) *';
/** 掀船那一下：水底下翻上来的一大片白，中间厚、边上撕成一绺绺往外跑，底下是打进水里的气泡，发青发亮 */
const S_OLD = 'float cov = sat((fc * A', S_NEW = /* glsl */ `if (uBoil.w > 0.01) { vec2 d_ = p0 - uBoil.xy; float q_ = length(d_) / uBoil.z; if (q_ < 1.5) { float a_ = atan(d_.y, d_.x), lo_ = max(0.0, log2(652.0 * foot / (uBoil.z * (q_ + 0.1)))); // 绕一圈取十六遍、三十二遍花纹；正中间挤得太密，按密度取糊一点的那层
    float wb_ = texture2D(uFoamT, p0 * 0.045 + 0.3).r - 0.5, la_ = texture2D(uFoamT, p0 * 0.11 + uTime * vec2(0.02, -0.013)).b, st_ = textureLod(uFoamT, vec2(a_ * 2.54648 + wb_ * 0.3, q_ * 0.3 - uTime * 0.11), lo_).r * 0.5 + textureLod(uFoamT, vec2(a_ * 5.09296 + 0.4 + wb_ * 0.5, q_ * 0.42 - uTime * 0.17), lo_ + 1.0).b * 0.22 + la_ * 0.42; q_ += wb_ * 0.3; // wb_：把一绺一绺揉弯、边揉得不圆，不然像放烟花
    ft += uBoil.w * (1.0 * (1.0 - smoothstep(0.05, 0.42, q_)) + 1.05 * smoothstep(q_ * 0.44 + 0.13, q_ * 0.44 + 0.44, st_) * (1.0 - smoothstep(0.85, 1.35, q_))); body = mix(body, ${GLASS} * Lw * 1.15, uBoil.w * 0.8 * (1.0 - smoothstep(0.35, 1.3, q_))); } }
  ${S_OLD}`, /** 白沫的网纹在浪墙跟前跟着水流 */ M_OLD = 'foamMask(p0 + (vP.xz - p0) * 0.3,', M_NEW = 'foamMask(p0 + (vP.xz - p0) * 0.3 + wo_,', /** 小银鱼的光在水底下，又得压得住白沫和反光：最后才盖上去 */ G_OLD = 'gl_FragColor = vec4(atmos(col, vP), mix(1.0, mix(0.27', G_NEW = `${SIL_MIX}\n  ${G_OLD}`;
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) { console.warn('海面着色器改过了，这一段接不上：' + a); return s; } return s.replace(a, b); };

const V = /* glsl */ `
precision highp float; in vec4 iS; in float iK; uniform float uT; uniform vec4 uSw[${SLOTS}], uSwK[${SLOTS}]; uniform float uGrp[${SLOTS}]; uniform vec2 uBoat; uniform vec4 uSetReef[${REEFS.length}]; out vec2 vU; out vec4 vC; out vec3 vL; out vec4 vFog;
${GLSL_LIGHT}
void main() {
  int i_ = int(uGrp[int(iK + 0.5)] + 0.5); vec4 q = uSw[i_], B = uSwK[i_]; float wl = step(2.5, B.w), bg = B.w > 0.5 && B.w < 1.5 || wl > 0.5 && q.w > 4.0 ? 1.0 : 0.0, op = B.w > 1.5 && B.w < 2.5 ? 1.0 : 0.0, L = (0.85 + 0.7 * iS.x) * (1.0 - 0.45 * op), c = uT / L + iS.y * 7.0, k = floor(c), t = c - k, age = t * L, u = (fract(iS.z + k * 0.618) * 2.0 - 1.0), r = fract(iS.w * 5.0 + k * 0.377); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vec2(0.0); vC = vFog = vec4(0.0); vL = vec3(0.0); if (q.w < 0.25) return;
  vec2 f = vec2(-sin(q.z), -cos(q.z)), sd = vec2(f.y, -f.x), p = q.xy + (wl > 0.5 ? sd * clamp(B.y + u * abs(u) * 110.0, -B.x * 0.96, B.x * 0.96) + f * (0.9 - 3.4 * age) /* 浪墙：只在镜头跟前那一截冒，冒起来就让风往身后吹 */ : sd * u * B.x * 0.86 - f * B.y * age); float m = 1e3; for (int i = 0; i < ${REEFS.length}; i++) { vec4 w = uSetReef[i]; vec2 a = p - w.xy, b = w.zw - w.xy; m = min(m, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0))); }
  float br = 1.0 - smoothstep(5.0, 18.0, m), on = step(r, 0.34 + 0.66 * max(br, bg) + 0.2 * op + 0.4 * wl), h = q.w; if (on < 0.5) return; p += f * (2.2 + 2.0 * iS.x + 3.0 * bg * (1.0 - wl) + 7.0 * op) * age + sd * (iS.x - 0.5) * age;
  vec3 o = vec3(p.x, h * (0.96 - 0.2 * t) + (1.5 + 1.9 * iS.w + 2.2 * br + 2.6 * bg * iS.w) * age - 2.4 * age * age, p.y); float s = mix(0.5, 1.5 + 0.7 * iS.w + 0.6 * br, sqrt(t)) * smoothstep(0.25, 1.3, h) * (1.0 + 0.7 * bg - 0.4 * op);
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float a = iS.y * 40.0 + k, cs = cos(a), sn = sin(a); vec2 z = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs); vec3 w = o + (X * z.x * 1.35 + Y * z.y * 0.8) * s;
  vU = position.xy * 0.5 + 0.5; vC = vec4(t, smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.25, 1.0, h) * smoothstep(1.2, 4.5, distance(o.xz, uBoat)) * (1.0 - 0.3 * op), op, 0.0); vL = fxLight(w, 1.6); vFog = fxFog(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, F = /* glsl */ `
precision highp float; precision mediump sampler2DArray; in vec2 vU; in vec4 vC; in vec3 vL; in vec4 vFog; uniform sampler2DArray uAtlas;
void main() { vec4 s = texture(uAtlas, vec3(vU, ${TEX.spray}.0)), p = texture(uAtlas, vec3(vU, ${TEX.puff}.0)); float a = max(s.r * smoothstep(vC.x - 0.25, vC.x + 0.15, s.b + 0.2), p.r * 0.3 * (1.0 - vC.z)) * vC.y; if (a < 0.01) discard; a *= 0.72; vec3 c = mix(vec3(0.72, 0.93, 0.96), vec3(1.0), s.r) * vL; gl_FragColor = vec4((c * vFog.w + vFog.rgb) * a, a); }`;

/** 大浪头上卷起来的那道水帘：沿浪脊一条带子，根扎在浪里，往前上方甩，顶边被风撕碎。x 沿浪脊 -1..1，y 从根到顶 0..1 */
export const NOISE = /* glsl */ `float h1_(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float n2_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1_(i), h1_(i + vec2(1.0, 0.0)), f.x), mix(h1_(i + vec2(0.0, 1.0)), h1_(i + 1.0), f.x), f.y); }`;
const CV = /* glsl */ `
precision highp float; uniform float uT; uniform vec4 uBig, uBigB; uniform vec2 uBoat; out vec3 vU; out vec3 vL; out vec4 vFog;
${GLSL_LIGHT}
${NOISE}
void main() {
  vec4 q = uBig; vec2 f = vec2(-sin(q.z), -cos(q.z)), sd = vec2(f.y, -f.x); float u = position.x * uBigB.x, r = position.y, e = 1.0 - smoothstep(0.72, 0.98, abs(position.x)), k = smoothstep(0.7, 2.3, q.w) * e;
  vec2 bt = uBoat - q.xy; k *= max(smoothstep(1.6, 5.5, abs(u - dot(bt, sd))), smoothstep(6.0, 12.0, abs(dot(bt, f)))); // 骑在浪头上的船跟前让开一个口子，别把人盖住
  float a = n2_(vec2(u * 0.075 + 3.0, uT * 0.5)), b = n2_(vec2(u * 0.33, uT * 1.3 + 7.0)), H = (0.5 + 1.25 * a + 0.55 * b) * k, s = -0.3 + 0.12 * (a - 0.5) + (0.1 + 0.5 * k) * r * r;
  vec2 p = q.xy + sd * u + f * s * uBigB.z; vec3 w = vec3(p.x, uBigB.y + q.w * exp(-s * s) * e - 0.35 + (H + 0.35) * (1.0 - (1.0 - r) * (1.0 - r)), p.y); vU = vec3(u, r, k); vL = fxLight(w, 1.6); vFog = fxFog(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, CF = /* glsl */ `
precision highp float; in vec3 vU; in vec3 vL; in vec4 vFog; uniform float uT;
${NOISE}
void main() { float r = vU.y, a = n2_(vec2(vU.x * 0.85, r * 2.2 - uT * 2.6)), b = n2_(vec2(vU.x * 2.7 + 5.0, r * 5.0 - uT * 4.4)), n = a * 0.62 + b * 0.38, al = smoothstep(r * 0.92 - 0.12, r * 0.92 + 0.16, n) * smoothstep(0.0, 0.18, r) * (1.0 - 0.35 * r) * smoothstep(0.05, 0.4, vU.z); if (al < 0.01) discard;
  vec3 c = mix(vec3(0.1, 0.86, 0.74), vec3(1.0), smoothstep(0.24, 0.74, r * 0.8 + n * 0.55)) * vL; al *= 0.9; gl_FragColor = vec4((c * vFog.w + vFog.rgb) * al, al); }`;

export class Surf {
  private sw = Array.from({ length: SLOTS }, V4); /** 半宽、推多快、多厚、是不是大浪 */ private sb = Array.from({ length: SLOTS }, () => new THREE.Vector4(1)); /** 每道浪占哪一格：0~2 近岸的，3 大浪，4~5 远海滚过去的 */ private slot = new Map<number, number>(); private crest: THREE.Mesh; private big = { uBig: { value: new THREE.Vector4() }, uBigB: { value: new THREE.Vector4() }, uBoat: { value: new THREE.Vector2() } }; private froth = 0; private uT = { value: 0 }; private mist: THREE.Mesh; private hit: { x: number; z: number; v: number }[] = []; private last = new Map<number, number>();
  /** 海面自己那张白沫网纹，浪墙的带子借来用 */ readonly foam = { value: null as THREE.Texture | null }; readonly deep = { value: new THREE.Vector3(0.003, 0.15, 0.37) }; /** 这一帧画进海面的是哪几段浪墙（别的只有带子） */ readonly near: (Swell | null)[] = [null, null]; /** 白花花的一片，每帧写 */ readonly boil = WET.uBoil.value; /** 水雾一共六拨，各跟着哪一格的浪 */ private grp = { value: [0, 1, 2, 3, 4, 5] };
  /** reefs 传空的就是没有浅礁：浪上那些「碎在礁上」的白沫全不要 */
  constructor(private st: Stage, private fx: Fx, reefs: readonly Reef[] = REEFS) {
    WET.uSetReef.value.forEach((v, i) => { const r = reefs[i]; if (r) v.set(r.x0, r.z0, r.x1, r.z1); else v.set(9e5, 9e5, 9e5 + 1, 9e5); });
    const o = st.ocean, bay = at(BAY.u, BAY.v), calm: SurfaceFeature = { kind: 'calm', x: bay.x, z: bay.z, r: BAY.r + 8, h: 0.8 }; o.features.unshift(calm); this.wet(); st.engine.onQuality(() => this.wet());
    // 海面高度：把海面模块自己那种长沟的形状换成规则的式子（显卡那边在 wet 里换）
    const raw = o.heightAt.bind(o), U = SURF_UNIFORMS; o.heightAt = (x, z) => {
      let h = raw(x, z); for (let i = 0; i < U.uFeatN.value; i++) { const A = U.uFeatA.value[i]!, B = U.uFeatB.value[i]!; if (B.x !== 3 || A.w >= 0 || B.z <= LONG) continue; const dx = x - A.x, dz = z - A.y, ax = -Math.sin(B.y), az = -Math.cos(B.y), v = Math.abs(dx * az - dz * ax) / A.z; if (v >= 2) continue; const e = 1 - smooth(0.6, 1, Math.abs(dx * ax + dz * az) / B.z), g = Math.max(0, 1 - v * v), m = Math.max(0, 1 - Math.abs(v - 1.25) / 0.75); h -= e * A.w * (0.16 * m * m * (3 - 2 * m) - g * g); }
      let wall = 0; for (const f of o.features) { if (f.kind !== 'trench' || f.h >= 0 || (f.b ?? 0) <= LONG) continue; const dx = x - f.x, dz = z - f.z, a = f.a ?? 0, ax = -Math.sin(a), az = -Math.cos(a), v = (dx * az - dz * ax) / f.r; if (v > 2.6 || v < -2.6) continue; const u = Math.abs(dx * ax + dz * az); if (a > 20) { const q = Math.max(0, u - f.b!) / f.r; wall = Math.max(wall, -f.h * Math.exp(-v * v - q * q)); } else h -= f.h * Math.exp(-v * v) * (1 - smooth(0.72, 1, u / f.b!)); }
      return h + wall; };
    const g = new THREE.InstancedBufferGeometry(), N = 332, R = new Rng(5), S = new Float32Array(N * 4), K = new Float32Array(N); for (let i = 0; i < N; i++) { K[i] = i < 132 ? i % 3 : i < 252 ? 3 : 4 + (i % 2); for (let k = 0; k < 4; k++) S[i * 4 + k] = R.next(); } g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(K, 1)); g.instanceCount = N;
    this.mist = new THREE.Mesh(g, fxMaterial(false, false, V, F, { uT: this.uT, uSw: { value: this.sw }, uSwK: { value: this.sb }, uBoat: this.big.uBoat, uSetReef: WET.uSetReef, uGrp: this.grp })); this.mist.frustumCulled = false; this.mist.renderOrder = 40; this.mist.layers.set(LAYER.FX); st.engine.scene.add(this.mist);
    { const g = new THREE.PlaneGeometry(2, 1, 150, 5).translate(0, 0.5, 0); this.crest = new THREE.Mesh(g, fxMaterial(false, false, CV, CF, { uT: this.uT, ...this.big })); this.crest.frustumCulled = false; this.crest.renderOrder = 39; this.crest.layers.set(LAYER.FX); this.crest.visible = false; st.engine.scene.add(this.crest); }
    for (const r of reefs) for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, x = r.x0 + (r.x1 - r.x0) * t, z = r.z0 + (r.z1 - r.z0) * t; this.hit.push({ x, z, v: uv(x, z).v }); }
  }
  /** 给海面的着色器接上几段。认得出来的才接 */
  private wet() {
    for (const c of this.st.engine.scene.children) { const m = (c as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (!m?.isShaderMaterial || !m.uniforms?.uShal || !m.fragmentShader.includes(F_OLD) || m.uniforms.uSetReef) continue; m.vertexShader = swap(swap(m.vertexShader, H_OLD, H_NEW), Y_OLD, Y_NEW); for (const [a, b] of [[P_OLD, P_NEW], [C_OLD, C_NEW], [T_OLD, T_NEW], ['void main() {', PARS], [F_OLD, F_NEW], [B_OLD, B_NEW], [S_OLD, S_NEW], [M_OLD, M_NEW], [G_OLD, G_NEW], [R_OLD, R_NEW]] as const) m.fragmentShader = swap(m.fragmentShader, a, b); Object.assign(m.uniforms, WET); this.foam.value = m.uniforms.uFoamT!.value; this.deep.value = m.uniforms.uDeep!.value; m.needsUpdate = true; }
  }
  place(s: SeaState, dt: number) {
    const o = this.st.ocean, b = s.boat; this.uT.value += dt; for (let i = 0; i < SLOTS; i++) this.sw[i]!.w = 0; this.fx.waves.begin(); const W = WET.uSetW.value, H = WET.uSetH.value, hk = s.hooked ?? b; let nw = 0; WET.uSetKeep.value.set(b.x, b.z, hk.x, hk.z); this.crest.visible = false; this.big.uBoat.value.set(b.x, b.z); const fence = this.pick(s);
    for (const q of s.swells) {
      if (q.wall) { const k = this.near.indexOf(q); if (k < 0) continue; this.fx.waves.set(k, q.x, q.z, q.yaw + FLAG, q.w, q.h, q.half); this.sw[k]!.set(q.x, q.z, q.yaw, q.h); this.sb[k]!.set(q.half, this.along(q), q.w, 3); continue; }
      const v = -(q.x - O.x) * Math.sin(q.yaw) - (q.z - O.z) * Math.cos(q.yaw) /* 照它自己走的方向量，哪边来的都行 */, v0 = this.last.get(q.id) ?? v; this.last.set(q.id, v); if (q.h < 0.02) continue; /* 还没起来的先不报：格子里留着上一道的旧样子 */
      let k = this.slot.get(q.id); if (k === undefined) { const last = q.big ? 3 : q.open ? 5 : 2; k = q.big ? 3 : q.open ? (fence ? WALLS : 4) : 0; while (k < last && this.taken(k)) k++; this.slot.set(q.id, k); } this.fx.waves.set(k, q.x, q.z, q.yaw, q.w, q.h, q.half); if (nw < SLOTS) { W[nw]!.set(q.x, q.z, -Math.sin(q.yaw), -Math.cos(q.yaw)); H[nw++]!.set(q.h, q.w, q.half, 0); } this.sw[k]!.set(q.x, q.z, q.yaw, q.h); this.sb[k]!.set(q.half, q.speed, q.w, q.big ? 1 : q.open ? 2 : 0);
      if (q.big || q.open) { this.roll(q, v0, v, s, dt); continue; } if (v < SURF.v1 - 6) continue; // 一段段碎在礁上：留下白沫，近了还溅水
      for (const p of this.hit) { const k = p.v - 2.4; if (!(v0 < k && v >= k)) continue; const e = q.h / G.swell.h; o.foam(p.x, p.z, 3.4, 0.85 * e); o.disturb(p.x, p.z, 1.6, 0.5 * e); if (Math.hypot(p.x - b.x, p.z - b.z) < 46) this.fx.spray.toss(p.x, p.z, 7, { R: 1.4, out: 1.8, up: 4.6 * e + 0.8, r: 0.11, vx: -Math.sin(q.yaw) * 2.4, vz: -Math.cos(q.yaw) * 2.4 }); }
    }
    for (const id of this.last.keys()) if (!s.swells.some((q) => q.id === id)) { this.slot.delete(id); this.last.delete(id); } WET.uSetN.value = nw; if (fence) this.share(); this.fx.waves.end(); this.mist.visible = s.swells.length > 0;
  }
  /** 镜头在这段浪墙前头时，正对着浪脊的哪一截（离中点几米） */
  along(q: Swell) { const c = this.st.engine.camera.position; return clamp(-(c.x - q.x) * Math.cos(q.yaw) + (c.z - q.z) * Math.sin(q.yaw), -q.half, q.half); }
  /** 离镜头几个浪厚 */
  private off(q: Swell) { const c = this.st.engine.camera.position, u = this.along(q); return Math.hypot(c.x - q.x + Math.cos(q.yaw) * u, c.z - q.z - Math.sin(q.yaw) * u) / q.w; }
  /** 浪墙有五段往上，海面的形变只有八格，还得给走着的浪、鼓包留几格：只把离镜头最近的两段画进海面，别的全靠带子。占着格子的先不挪。返回这片海里有没有墙 */
  private pick(s: SeaState) {
    let a: Swell | null = null, b: Swell | null = null, da = FAR.b + 4, db = da, any = false; for (const q of s.swells) { if (!q.wall) continue; any = true; const d = this.off(q); if (d < da) { b = a; db = da; a = q; da = d; } else if (d < db) { b = q; db = d; } }
    const N = this.near; for (let k = 0; k < WALLS; k++) if (N[k] !== a && N[k] !== b) N[k] = null; for (let i = 0; i < 2; i++) { const q = i ? b : a; if (q && N[0] !== q && N[1] !== q) N[N[0] ? 1 : 0] = q; } this.first = a; return any;
  }
  private first: Swell | null = null;
  /** 水雾分给谁：最近那段墙拿大头，走着的浪一拨，剩下的给第二段墙 */
  private share() { const g = this.grp.value, k = Math.max(0, this.near.indexOf(this.first)); g[1] = g[2] = g[3] = k; g[0] = g[4] = g[5] = 1 - k; let n = 4; for (let i = WALLS; i < SLOTS; i++) if (this.sw[i]!.w > 0.2 && n < 7) { g[n === 6 ? 0 : n] = i; n++; } }
  private taken(k: number) { for (const v of this.slot.values()) if (v === k) return true; return false; }
  /** 大浪：浪头卷着一道水帘，推过礁柱撞出一片白，走过的水面留下一绺绺的沫。远海滚过去的也走这儿：没有水帘，撞得轻、留的沫少 */
  private roll(q: Swell, v0: number, v: number, s: SeaState, dt: number) {
    const st = this.st, o = st.ocean, b = s.boat, m0 = q.big ? 1 : 0.55, e = (q.h / q.top) * m0, fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), across = (x: number, z: number) => (z - O.z) * fx - (x - O.x) * fz, c = across(q.x, q.z), bu = across(b.x, b.z), y = st.seaAt(b.x, b.z) - swellAt(s.swells, b.x, b.z); if (q.big) { this.crest.visible = q.h > 0.6; this.big.uBig.value.set(q.x, q.z, q.yaw, q.h); this.big.uBigB.value.set(q.half, clamp(y, -0.4, 0.4), q.w, 0); }
    if ((this.froth += dt * 26 * e) > 1) { const n = Math.min(4, Math.floor(this.froth)); this.froth -= n; for (let i = 0; i < n; i++) { const pu = clamp(bu + (rnd() - 0.5) * 84, c - q.half * 0.85, c + q.half * 0.85), pv = v - q.w * (0.25 + 0.5 * rnd()); o.foam(O.x - fz * pu + fx * pv, O.z + fx * pu + fz * pv, 1.5 + 2.4 * rnd(), 0.42 * e); } }
    for (const r of s.rocks) { const ru = across(r.x, r.z), rv = (r.x - O.x) * fx + (r.z - O.z) * fz; for (const [k, big] of [[rv - r.r - 1.2, 1], [rv + r.r * 0.2, 0]] as const) { // 先拍在正面，再从两边卷过去
      if (!(v0 < k && v >= k) || Math.abs(ru - c) > q.half * 0.84 || q.h < 0.5) continue; const far = Math.hypot(r.x - b.x, r.z - b.z), d = r.r + 0.4; for (let i = -2; i < 3; i++) { const a = i * 0.55 + (big ? 0 : Math.PI), x = r.x - (fx * Math.cos(a) - fz * Math.sin(a)) * d, z = r.z - (fz * Math.cos(a) + fx * Math.sin(a)) * d; o.foam(x, z, 2.6, 0.95 * e); }
      if (far > 80) continue; const x = r.x - fx * d, z = r.z - fz * d; if (big) { for (const a of [0, -0.85, 0.85]) { const c1 = Math.cos(a), s1 = Math.sin(a), D = d + 0.7, X = r.x - (fx * c1 - fz * s1) * D, Z = r.z - (fz * c1 + fx * s1) * D, m = a ? 0.75 : 1; this.fx.spray.hit(X, Z, (4 + 1.8 * e) * (a ? 0.7 : 1), { tall: 1.9 * e + 0.2, n: 14, vx: fx * 2, vz: fz * 2, quiet: !!a }); // 迎面拍开三蓬，白雾顺着石面往上窜
          for (let i = 0; i < 3; i++) this.fx.pops.add({ x: X, y: q.h * 0.7 + i * 1.1 * m, z: Z, kind: P.soft, r0: 0.9, r1: (2.3 - 0.4 * i) * m + 0.4, life: 0.42 + 0.1 * i, t0: 0.05 * i, a: WHITE, b: [0.75, 0.96, 1], al: 0.55 * e, vy: 3.4 - 0.6 * i, up: 1.5 }); } this.fx.spray.toss(x, z, 36, { R: r.r * 0.9, out: 5, up: 10 * e + 1, r: 0.23, y: q.h, vx: fx * 1.5, vz: fz * 1.5 }); }
      else for (const m of [-1, 1]) this.fx.spray.toss(r.x - fz * m * d, r.z + fx * m * d, 14, { R: 0.7, out: 3.2, up: 6.5 * e, r: 0.14, y: q.h * 0.8, vx: fx * 5, vz: fz * 5 }); } }
  }
}
