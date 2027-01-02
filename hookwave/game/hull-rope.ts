// 鱼线与鱼竿。竿是主角，画在最上头；线是一根细细的、半透明的尼龙线，从竿的一侧过导环，出了竿尖才归它自己。
// 线有多弯，只看规则里真实多出来的那段长度（len - span）：多了就真垂下来搭在水上，不多就是直的。怎么垂、怎么漂在 hull-chain.ts。
// 先后永远是：线先弹直，竿才弯下去；竿还没弹回来之前，多出来的线先被它收走。鱼钻到船底也一样，规则没给拉力就松松垂着。
// 松紧是一整段连着变的：没吃劲就软软垂着搭在水上；刚拉直还是平时那根细而半透明的线；再紧就变实、泛暖白、细细地颤；再紧，橙红从竿尖一点点往鱼那头爬，爬满就是太紧了，越抖越亮，快断时发白闪。
// 整根发金带柔光只有一个意思：能提了（规则里的 tug.gold）。平时真在磨掉它的体力（tug.eat），只有线芯跑一道淡金，磨得越快跑得越快；线没真拉直、手没按着，淡金也不出。红压得过金。
// 线没真拉直，绝不许有一点红；手一松，十分之一秒内退干净。
// 线有两种，照装备换：细线是根半透明的白线，提过一条船以后起了毛，两边支棱着细绒；粗线粗一圈，白底绞着蓝纹。变红、发金两种线一个样。线断了没接上之前，竿尖上挂着一小截断头，风一吹就飘。
// 绕着哪几根柱子听规则的；切点按真正的竿尖与鱼嘴重算，所以两头总是接着的。影子、线、竿一次画完。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import { GLSL_CRISP, LAYER, U } from '../src/render/shared';
import type { Rock, SeaState } from './api';
import { Chain, NC, afoul, type Hull, type Post } from './hull-chain';
import { FIRST, GRIP, GUIDES, ROD_R } from './rod';

/** 竿上、线上、线的影子、嘴角的钩各多少个点；线离石面多远；绕在柱子上离水多高；海面隔几个点查一次 */
const NR = 40, NM = 144, NS = 36, NH = 9, NV = NS + NM + NR + NR + NH, SKIN = 0.24, HUG = 1.2, SEA = 14, PI = Math.PI, L0 = NS, T0 = L0 + NM, R0 = T0 + NR, H0 = R0 + NR;
/** 竿从最弯弹回笔直，竿尖往回让出多少米：这么多松线先被它收走；规则里的拉力是抹平过的，线松了它还要三帧才落下来，这三帧抵多少米 */
const TAKE = 1.5, LATE = 0.35;
/** 松出多少米起算不吃劲 */
const LAX = [0.02, 0.3] as const, /** 拉力几成以下是软的、几成就拉直了 */ LIMP = [0.2, 0.37] as const, /** 几成起变实泛白、几成变足 */ WARM = [0.44, 0.62] as const, /** 几成起红从竿尖冒头、几成爬到鱼嘴（就是规则里算太紧的那条线） */ CRAWL = [0.66, 0.86] as const, /** 钻进水里那一截最多画几米 */ SINK = 9;

const VS = /* glsl */ `
attribute vec4 aT; attribute vec4 aU; attribute vec2 aK; uniform vec3 uCam; uniform vec2 uRes; uniform float uTime, uCss, uWarm, uReach, uRed, uStrain, uPluck, uGold, uShine, uFlow, uBolt, uFray, uFine; uniform vec2 uRun, uCut, uBead; varying vec4 vX; varying vec4 vK; varying vec3 vS; varying vec3 vF; varying vec3 vT; varying vec3 vP;
void main() {
  vec3 f = uCam - position, T = normalize(aT.xyz); float D = length(f); f /= D; vec3 S = normalize(cross(T, f) + vec3(0.0, 1e-5, 0.0)); vec4 c = projectionMatrix * viewMatrix * vec4(position, 1.0);
  float px = 2.0 * max(c.w, 0.05) / (projectionMatrix[1][1] * uRes.y), far = clamp(pow(29.0 / D, 0.7), 0.58, 1.12), k = aK.x, core = uCss * aK.y * far, w, d = 0.0;
  if (k > 3.5) { core = uCss * aK.y; w = core + 1.0; } // 嘴角那只小钩：屏上永远这么粗
  else if (k > 2.5) { core = max(aK.y * uFine / px, uCss * mix(1.35, 0.85, aU.x)); w = core + 1.0; } // 竿：照尺寸画，太远了也不许细得看不见
  else if (k > 1.5) w = uCss * 1.6 + 1.0; else if (k < 0.5) w = core * 2.0 + 1.0; else {
    float s1 = sin(3.14159 * aU.x), L = aU.y, e = min(s1 * 6.0, 1.0), hot = smoothstep(0.0, 0.08, uReach) * (1.0 - smoothstep(uReach - 0.1, uReach, aU.x)); // 绷直了才有的颤：一个波一米上下、幅度不到一个像素，看着是绷得直直的线在颤，不许扭成波浪；越紧抖得越开，红到哪儿哪儿就抖得更凶；猛地绷上那一下像拨了弦
    float gd = uGold * (1.0 - 0.7 * hot), pulse = uShine * pow(0.5 + 0.5 * sin(L * 2.1 + uFlow), 7.0); core *= 1.0 + 0.3 * uWarm + 0.2 * hot + 0.2 * uRed + 0.2 * uStrain + gd * (0.15 + 0.3 * uShine + 0.85 * pulse); // 发着金：粗一点，亮光跑到哪儿哪儿鼓一节
    d = uCss * (e * (0.2 * uWarm + 0.12 * hot + 0.2 * uRed + 0.4 * uStrain) * (0.6 * sin(L * 5.3 + uTime * 83.0) + 0.55 * sin(L * 8.1 - uTime * 127.0)) + uPluck * 1.9 * s1 * sin(uTime * 61.0)); if (uBolt > 0.003) { core *= 1.0 + 1.5 * uBolt; d += uCss * 15.0 * uBolt * e * (fract(sin(floor(L * 2.3) * 12.9898 + floor(uTime * 21.0) * 7.233) * 43758.5453) - 0.5); } /* 招式劈过去那一下：线炸成一道闪电 */ w = uCss * 15.0 * uBolt + uCss * 4.5 * uFray + max(core + 1.0, uBead.y > 0.01 ? uCss * 2.6 + 1.0 : 0.0) + uCss * (2.0 + 9.0 * uShine) * min(gd * 2.0, 1.0) * (0.75 + 0.25 * pulse) + uCss * 5.0 * max(max(smoothstep(0.0, 0.1, uReach), uRun.y), 2.4 * uCut.y * smoothstep(uCut.x - 0.06, uCut.x + 0.02, aU.x)); // 烧红了、发着金、亮光冲过去时，四周多一圈光
  }
  vX = vec4(aT.w * w, core, k, px); vK = aU; vS = S; vF = f; vT = T; vP = position + S * (aT.w * w + d) * px; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
  vec4 n = projectionMatrix * viewMatrix * vec4(vP + f * aU.w, 1.0); gl_Position.z = n.z / n.w * gl_Position.w; // 往镜头这边让一点再比深浅：贴着柱子、贴着水的地方才不会一截有一截无
}`;
const FS = /* glsl */ `
${GLSL_CRISP}
uniform vec3 uSunDir, uSunCol, uSkyAmb; uniform float uTime, uCss, uBurn, uAl, uDive, uFade, uLen, uSpan, uLit, uWarm, uReach, uRed, uStrain, uGold, uShine, uFlow, uBolt, uFray, uFat; uniform vec3 uBoltC; uniform vec2 uRun, uCut, uBead; varying vec4 vX; varying vec4 vK; varying vec3 vS; varying vec3 vF; varying vec3 vT; varying vec3 vP;
const float FIRST = ${FIRST.toFixed(4)}, GRIP = ${GRIP.toFixed(4)}, G[7] = float[7](${GUIDES.map((g) => g.toFixed(4)).join(', ')});
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); } float ns(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  float x = vX.x, ax = abs(x), core = vX.y, k = vX.z, c0 = max(core, 0.5), cov = clamp(c0 + 0.5 - ax, 0.0, 1.0) * min(1.0, core * 2.0), a; vec3 glow = vec3(0.0), col, E = uSkyAmb + uSunCol * 0.2;
  if (k < 0.5) { a = 0.15 * vK.z * exp(-1.8 * ax * ax / (core * core)) * uAl; col = vec3(0.0, 0.012, 0.05); } // 影子：只有贴着水的那一小段才有，看得出线在哪儿碰上水
  else if (k < 1.5) {
    float L = vK.y, u = vK.x, r = x / c0 * clamp(vS.y * 5.0, -1.0, 1.0); // 一根透亮的细圆棍：上沿接着天光，下沿发暗。比海亮、比白浪暗，两边都认得出；线快竖直时两边慢慢匀掉，不会一下翻面
    float up = smoothstep(-0.6, 0.6, r); col = mix(vec3(0.05, 0.11, 0.17), vec3(0.45, 0.59, 0.67), up) * E; a = cov * (mix(0.72, 0.54, up) + 0.16 * (ns(L * 0.55 + uTime * 0.15) - 0.4));
    float st_ = 0.0;
    if (uFat > 0.5) { // 粗线：白的，蓝纹斜着绞上去。远得一道纹不到两个像素就匀成淡蓝，免得闪
      float q = L / 0.46 + 0.22 * x / c0, e = vX.w / 0.46, t_ = abs(fract(q) - 0.5); st_ = mix(1.0 - smoothstep(0.17 - e, 0.17 + e, t_), 0.34, smoothstep(0.3, 0.7, e)); col = mix(vec3(0.98, 1.0, 1.0), vec3(0.03, 0.20, 0.72), st_) * E * mix(0.74, 1.06, up); a = clamp(c0 + 0.5 - ax, 0.0, 1.0) * 0.97; }
    else if (uFray > 0.01) { // 起毛了：线身一截粗一截细，两边支棱着一根根细绒
      a *= mix(1.0, 0.55 + 0.9 * ns(L * 3.7), 0.7 * uFray); for (int i = 0; i < 2; i++) { float q = L / 0.19 + 0.5 * float(i), i_ = floor(q) + 91.0 * float(i), sd = h1(i_) > 0.5 ? 1.0 : -1.0, o = x * sd, ln = uCss * (2.2 + 4.6 * h1(i_ + 7.0)), al_ = (fract(q) - 0.25 - 0.4 * h1(i_ + 3.0)) * 0.19 / vX.w - o * (1.3 * h1(i_ + 5.0) - 0.3), hr = clamp(1.05 - abs(al_), 0.0, 1.0) * step(0.0, o) * (1.0 - smoothstep(ln - 1.2, ln, o)) * step(0.3, h1(i_ + 11.0)) * uFray; col = mix(col, vec3(0.66, 0.78, 0.84) * E, hr); a = max(a, 0.62 * hr); } }
    // 闪光：线正好转到朝着太阳才有；整根线同时最多两处，各一米来长，两头慢慢淡没，不比线粗
    float th = dot(normalize(vT), normalize(uSunDir + vF)), sp = smoothstep(0.80, 0.985, 1.0 - th * th), g = 0.0; for (int i = 0; i < 2; i++) { float q = fract(uTime * 0.045 + 0.5 * float(i) + dot(vP, vec3(0.012, 0.03, 0.010))), d = (u - q) * uSpan / 0.62; g = max(g, exp(-d * d) * smoothstep(0.0, 0.12, q) * smoothstep(1.0, 0.88, q)); }
    g *= sp; col = mix(col, uSunCol * vec3(0.31, 0.31, 0.30) + E * 0.22, 0.85 * g); a = mix(a, 0.8 * clamp(c0 * 0.8 + 0.45 - ax, 0.0, 1.0), g);
    // 吃上劲了：线变实、泛暖白。再紧，暖红从竿尖顺着线往鱼嘴爬，爬了多远就是离太紧还差多少，最前头那一截最亮；爬满了整根通红，越撑越亮，快断时一闪一闪发白
    float solid = clamp(c0 + 0.5 - ax, 0.0, 1.0); col = mix(col, mix(vec3(1.12, 1.0, 0.86), vec3(0.10, 0.27, 0.80), 0.85 * st_) * E * (0.86 + 0.14 * up), 0.92 * uWarm); /* 泛白只泛白底，蓝纹还在：不然一吃劲就跟细线一个样 */ a = mix(a, 0.96 * solid, 0.9 * uWarm);
    // 正在磨它的体力：整根发金，芯子亮、外头一圈柔光；一节节亮光往竿尖跑，跑到竿上再进轮子
    float red_ = smoothstep(0.0, 0.05, uReach) * (1.0 - smoothstep(uReach - 0.09, uReach, u)), gd = uGold * (1.0 - 0.8 * red_), pulse = uShine * pow(0.5 + 0.5 * sin(L * 2.1 + uFlow), 7.0), dry = exp(-1.2 * max(-vK.z, 0.0));
    if (gd > 0.003) { float g1 = min(gd, 1.0), ends = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.93, 1.0, u)); col = mix(col, mix(vec3(1.05, 0.55, 0.0), vec3(1.9, 1.4, 0.35), clamp(0.12 * g1 + pulse, 0.0, 1.0)), g1 * 0.96); a = mix(a, solid, g1); glow = (vec3(1.0, 0.50, 0.0) * (0.34 + 0.42 * pulse) * exp(-ax * ax / (26.0 * uCss * uCss)) + vec3(1.0, 0.60, 0.03) * (0.45 + 0.6 * pulse) * exp(-ax * ax / (5.0 * uCss * uCss))) * gd * (0.12 + 0.88 * uShine) * dry * uAl * ends; }
    if (uBolt > 0.003) { float en = smoothstep(0.0, 0.03, u) * (1.0 - smoothstep(0.97, 1.0, u)); col = mix(col, vec3(1.9) + uBoltC * 0.9, 0.95 * uBolt); a = mix(a, solid, uBolt); glow = glow * (1.0 - uBolt) + (uBoltC * 0.95 * exp(-ax * ax / (46.0 * uCss * uCss)) + (uBoltC * 0.5 + 0.5) * 0.8 * exp(-ax * ax / (8.0 * uCss * uCss))) * uBolt * en * uAl; }
    float hot = smoothstep(0.0, 0.05, uReach) * (1.0 - smoothstep(uReach - 0.09, uReach, u)), lead = exp(-pow((u - uReach + 0.07) * uSpan / 0.9, 2.0)) * (1.0 - uRed) * hot, fl = smoothstep(0.55, 0.95, uStrain) * step(0.35, fract(uTime * 9.0)); vec3 fire = mix(vec3(0.86, 0.17, 0.015), vec3(0.74, 0.05, 0.0), uRed) * (1.0 + 1.1 * uStrain); // 颜色给得不能太亮：过了头，调色时会被洗成粉的
    float halo = exp(-ax * ax / (3.4 * uCss * uCss)) * (0.22 + 0.26 * uRed + 0.32 * uStrain); col = mix(col, mix(fire * vec3(0.85, 1.6, 1.0), fire, solid), hot); col = mix(col, vec3(1.3, 0.5, 0.2), lead * 0.5); col = mix(col, vec3(2.2, 2.0, 1.85), hot * fl * (0.45 + 0.55 * solid)); a = mix(a, max(solid, halo), hot);
    // 甩出去的那道弧、刚绷直的那一下：整根提亮一点，看得见它划过天；刺中时一道白光从竿尖冲到鱼嘴
    float full_ = clamp(c0 + 0.5 - ax, 0.0, 1.0); col = mix(col, vec3(0.92, 0.97, 1.0) * E, 0.8 * uLit); a = mix(a, max(a, 0.86 * full_), uLit); float rn = u - uRun.x, pl = uRun.y * (rn > 0.0 ? exp(-rn * rn * 900.0) : exp(rn * 7.0)); col = mix(col, vec3(1.7, 2.1, 2.4), pl); a = mix(a, max(full_, 0.65 * exp(-ax * ax / (4.0 * uCss * uCss))), pl);
    if (uBead.y > 0.01) { // 收得快：线上挂着的水珠一串串往竿尖跑
      float q = (L + uBead.x) / 0.75, i_ = floor(q), h_ = h1(mod(i_, 80.0)), d = (fract(q) - 0.3 - 0.4 * h_) * 0.75 / vX.w, R_ = uCss * (0.9 + 1.5 * h_ * h_), bd = (1.0 - smoothstep(R_ - 0.6, R_ + 0.6, length(vec2(d * 0.62, x)))) * uBead.y * smoothstep(0.0, 0.3, L) * (1.0 - smoothstep(0.86, 0.98, u)); col = mix(col, vec3(0.9, 1.0, 1.05) * E * 1.15, bd); a = max(a, 0.92 * bd); }
    if (uCut.y > 0.01) { // 线割着水走：贴水的那一截两边翻起白沫，朝上那边高，一绺一绺飞快地往后窜
      float g_ = smoothstep(uCut.x - 0.05, uCut.x + 0.06, u) * uCut.y, sx = x * sign(vS.y + 1e-4) / uCss, hi = (sx > 0.0 ? 9.5 : 3.6) * (0.3 + 0.5 * ns(L * 1.3 + uTime * 23.0) + 0.45 * ns(L * 5.3 + uTime * 37.0)), nn = 0.6 * ns(L * 3.1 + uTime * 41.0) + 0.4 * ns(L * 9.0 + sx * 0.7 + uTime * 60.0), fo = g_ * (1.0 - smoothstep(0.35, 1.0, abs(sx) / hi)) * smoothstep(0.18, 0.6, nn + 0.35 * (1.0 - abs(sx) / hi)); col = mix(col, vec3(0.95, 1.0, 1.0) * E, fo); a = max(a, 0.92 * fo); }
    float wet = max(-vK.z, 0.0); col = mix(col, vec3(0.05, 0.3, 0.42) * E, 0.8 * smoothstep(0.0, 1.4, wet)); a *= uAl * exp(-0.35 * wet) * (1.0 - uDive * smoothstep(uFade, 1.0, u));
  } else if (k < 2.5) { // 竿上那一丝：几乎看不见，只在导环那儿亮一小点
    float t = clamp(0.35 * uCss + 0.5 - ax, 0.0, 1.0) * 0.28, o = 0.0; for (int i = 0; i < 7; i++) { float d = (vK.x - G[i]) * uLen / vX.w; o = max(o, 1.0 - smoothstep(0.75 * uCss, 0.75 * uCss + 1.0, length(vec2(d, x)))); } col = mix(vec3(0.4, 0.52, 0.6), vec3(0.75, 0.8, 0.85), o) * E; a = max(t * uAl, 0.8 * o); if (uGold > 0.003) { float p_ = pow(0.5 + 0.5 * sin(vK.y * 2.1 + uFlow), 7.0), g_ = min(uGold, 1.0) * (0.15 + 0.85 * uShine) * (1.0 - 0.8 * uRed); col = mix(col, vec3(1.7, 1.2, 0.35), g_ * max(o, 0.6)); a = max(a, g_ * (0.25 + 0.75 * p_) * clamp(0.7 * uCss + 0.5 - ax, 0.0, 1.0)); } if (uBolt > 0.003) { col = mix(col, vec3(1.9) + uBoltC * 0.9, uBolt); a = max(a, uBolt * clamp(1.5 * uCss + 0.5 - ax, 0.0, 1.0)); } /* 亮光接着顺竿往轮子里跑，路过的导环跟着一亮；出招的闪电从手里就起 */
  } else if (k > 3.5) { a = cov * uAl * (1.0 - uDive) * vK.z; col = mix(vec3(0.16, 0.20, 0.26), vec3(0.95, 0.97, 1.0), smoothstep(-0.7, 0.5, x / c0)) * E; // 小钩：钢色，一边亮
  } else {
    float s = vK.x, r = clamp(x / c0, -1.0, 1.0); vec3 n = normalize(vS * r + vF * sqrt(max(1.0 - r * r, 0.0))); // 圆的竿身：真太阳照着，一边亮一边暗
    vec3 al = mix(vec3(1.0, 0.55, 0.01), vec3(1.0, 0.70, 0.04), smoothstep(0.18, 0.72, s)); al = mix(al, vec3(1.0, 0.93, 0.55), smoothstep(0.86, 0.97, s)); al = mix(vec3(0.035, 0.06, 0.13), al, smoothstep(GRIP - 0.004, GRIP + 0.004, s)); float b = 0.0, wpx = uLen / vX.w; for (int i = 0; i < 7; i++) b = max(b, 1.0 - smoothstep(1.0 * uCss, 1.0 * uCss + 1.0, abs(s - G[i]) * wpx)); b = max(b, 1.0 - smoothstep(0.8 * uCss, 0.8 * uCss + 1.0, abs(s - GRIP) * wpx)); al = mix(al, vec3(0.93, 0.95, 0.92), b * 0.9); al = mix(al, vec3(1.6, 0.10, 0.03), 0.9 * smoothstep(0.05, 0.4, uBurn) * smoothstep(0.98 - 0.45 * uBurn, 1.0, s)); // 竿梢跟着烧红
    float dif = clamp(dot(n, uSunDir) * 0.75 + 0.25, 0.0, 1.0), sp = pow(max(dot(n, normalize(uSunDir + vF)), 0.0), 26.0); col = al * (uSkyAmb * 0.75 + uSunCol * 0.36 * dif) + uSunCol * 0.22 * sp; a = cov * clamp((s - FIRST) * wpx - abs(r) * 1.2, 0.0, 1.0);
  }
  float vis_ = crispVis(gl_FragCoord.z, k > 2.5 && k < 3.5 ? 0.2 : 0.12); a *= vis_; glow *= vis_; if (a < 0.004 && glow.r < 0.004) discard; gl_FragColor = vec4(col * a + glow, a + (1.0 - a) * min(0.75 * max(glow.r, glow.b), 0.8)); // 光一半是加上去的、一半盖住后头的海：只加不盖，落在蓝海上就发粉
}`;

/** 画面上绕着的一根柱子：a 船那头切点的角度，arc 顺着 side 贴了多少弧度 */
interface Via { rock: Rock; side: number; arc: number; a: number; /** 规则里的切点角度（画面上自己补的没有） */ a0: number; ax: number; az: number; bx: number; bz: number }
/** 一截线：arc 为 0 是直的，否则贴着柱子走 */
interface Piece { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; cx: number; cz: number; r: number; a: number; side: number; arc: number; len: number }
const tangent = (px: number, pz: number, c: Rock, side: number, dir: number) => { const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), R = c.r + SKIN; return Math.atan2(dz, dx) + dir * side * Math.acos(Math.min(1, R / Math.max(R, d))); };
const V = new THREE.Vector3(), W = new THREE.Vector3();

export class RopeView {
  /** 竿尖出去线先奔哪儿：竿往那边弯 */ readonly lead = new THREE.Vector3(); /** 这一帧线在不在（断了、收了以后还要飞快地缩回竿尖） */ on = false;
  /** 每根柱子上贴得最实的那一点（世界坐标），touched 为有几根：溅水珠用 */ readonly touch = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, ox: 0, oz: 0 })); touched = 0;
  /** 鱼在船底下时线直直扎进水里：dive 0..1，entry 是入水那一点。reel 为轮子在哪，zip 0..1 线正哗哗往外跑 */ readonly entry = new THREE.Vector3(); readonly reel = new THREE.Vector3(); dive = 0; zip = 0;
  /** 该绷着几成（规则里还多不多出线）；画面上真拉直了几成；两样都够，真实拉力才算数：竿弯多少、线颤不颤都看 load */ tight = 0; straight = 1; load = 0; /** 竿此刻还弯着几成（hull.ts 每帧填）：它弹回来的时候先把松线收走 */ flex = 0; /** 船在天上翻着：船壳先不挡线 */ aloft = false; /** 绷得多狠：红爬了多远算到一半，真太紧了再往上，到 1 就断 */ burn = 0; /** 软几成（没吃劲，垂着搭在水上）；变实泛白几成；红爬到整根的几成处；整根通红几成 */ limp = 0; warm = 0; reach = 0; red = 0; /** 发金几成：真在磨它的体力才有；出招那一下还剩几成 */ gold = 0; shine = 0; blast = 0; /** 鱼被挑在半空时线多出来几米（hull.ts 填；负的为不管，听规则的） */ sag = -1; /** 刚挣脱：线卷成一团，还剩几成 */ private curl = 0; /** 鱼潜下去了几成：线从入水那一点直直扎进去 */ sunk = 0; /** 刚松开、线正哗地吐出去：还剩几秒 */ free = 0; /** 猛地绷直几成（刺中、提鱼、它朝船猛窜时 hull.ts 填）：多出来的线这一刻全抽掉 */ pull = 0; /** 它朝船猛窜时：线的后半截压着水面走，割出一道白刃，凶到几成 */ low = 0; cut = 0; /** 侧着拽：竿压得低，线斜着贴水扫过去几成 */ press = 0; /** 整根提亮几成 */ lit = 0; /** 收得快时线上跑着的水珠：浓几成、往回跑了几米（hull.ts 填） */ bead = 0; flow = 0; /** 没下水时漂吊在竿尖上：线只有这么一小截，另一头在哪 */ hang: THREE.Vector3 | null = null; /** 线在哪儿贴上水、是整根的几成处（-1 没贴上）：线切水的白沫从这儿起 */ readonly skim = new THREE.Vector3(); skimG = -1;
  /** 竿身中段、梢段、竿尖（世界坐标）：气泡别盖住它们 */ readonly marks = Array.from({ length: 5 }, () => new THREE.Vector3());
  readonly mesh: THREE.Mesh; private g = new THREE.BufferGeometry(); private u = { ...(U as unknown as Record<string, THREE.IUniform>), uCss: { value: 1.5 }, uWarm: { value: 0 }, uReach: { value: 0 }, uRed: { value: 0 }, uStrain: { value: 0 }, uFade: { value: 0.62 }, uBurn: { value: 0 }, uPluck: { value: 0 }, uGold: { value: 0 }, uShine: { value: 0 }, uFlow: { value: 0 }, uBolt: { value: 0 }, uFray: { value: 0 }, uFat: { value: 0 }, uFine: { value: 1 }, uBoltC: { value: new THREE.Vector3(0.6, 0.26, 1) }, uDive: { value: 0 }, uAl: { value: 1 }, uLen: { value: 6 }, uSpan: { value: 8 }, uLit: { value: 0 }, uRun: { value: new THREE.Vector2(9, 0) }, uCut: { value: new THREE.Vector2(2, 0) }, uBead: { value: new THREE.Vector2(0, 0) } };
  private pos: Float32Array; private tan: Float32Array; private inf: Float32Array; private kin: Float32Array; private p = new Float32Array(NV * 3); /** 影子各点多浓 */ private c = new Float32Array(NS); /** 线：在水下多深（负）、比深浅时让多少 */ private hug = new Float32Array(NM); private bias = new Float32Array(NM);
  private chain = new Chain(); private base = new Float32Array(NC * 3); private pin = new Uint8Array(NC); private lo = new Float32Array(NC); private posts: Post[] = []; private sea = new Float32Array(SEA); /** 上一帧的样子（只管竿尖以外） */ private last = new Float32Array(NM * 3);
  private via: Via[] = []; private pool: Via[] = []; private pieces: Piece[] = []; private np = 0; private k = 0; private had = false; private extra = 0; private len0 = 0; private span0 = 0; private sunkTo = new THREE.Vector3(); private mark = new THREE.Vector3(); /** 鱼在船底时线从哪儿入水 */ private brim = new THREE.Vector3(); private off = { on: false, x: 0, z: 0 }; private hull: Hull = { on: true, x: 0, y: 0, z: 0, c: 1, s: 0 }; /** 真绷着、真有劲的程度：把线压直用 */ private snug = 0; private wild = 0; private wx = 0; private wz = 0; private slow = 1; private snapT = 9; private tip0 = new THREE.Vector3(); /** 每根柱子上此刻勒在多高：刚搭上时照原来的高度，再滑到 HUG */ private high = new Map<Rock, { y: number; seen: number }>(); private n = 0; private dt = 0; /** 甩竿：在天上飞着；弧有多高；落水后还多着几米没收直、落了几秒；亮光冲到哪 */ private flying = false; private arc = 0; private coil = 0; private coilT = 0; private hung = false; private string: THREE.Object3D[] = [];
  constructor(private st: Stage) {
    const at = (n: string, s: number) => { const a = new THREE.BufferAttribute(new Float32Array(NV * 2 * s), s).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(n, a); return a.array as Float32Array; }, ix: number[] = []; this.pos = at('position', 3); this.tan = at('aT', 4); this.inf = at('aU', 4); this.kin = at('aK', 2);
    for (const [a, n] of [[0, NS], [L0, NM], [T0, NR], [R0, NR], [H0, NH]] as const) for (let i = a; i < a + n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.g.setIndex(ix); // 先影子，再线，再竿上那一丝，再是竿，末了是嘴角的小钩：后画的盖住先画的
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.CRISP); this.mesh.renderOrder = 6; st.engine.scene.add(this.mesh);
  }
  reset() { this.sag = -1; this.limp = this.warm = this.reach = this.red = this.gold = this.shine = this.blast = this.curl = this.sunk = this.k = this.dive = this.zip = this.free = this.tight = this.load = this.burn = this.extra = this.flex = this.wild = 0; this.pull = this.low = this.cut = this.lit = this.coil = this.arc = 0; this.flying = this.hung = false; this.hang = null; this.skimG = -1; this.u.uRun.value.set(9, 0); this.straight = 1; this.had = this.on = false; this.snapT = 9; }
  /** 出招了：线炸成一道闪电，c 是这一招的颜色 */ bolt(c: readonly number[]) { this.blast = 1; this.u.uBoltC.value.set(c[0]!, c[1]!, c[2]!); this.flash(1); }
  /** 刺中了：一道白光从竿尖冲到鱼嘴。k 多亮 */ flash(k: number) { this.u.uRun.value.set(-0.05, k); }
  /** 猛地绷直 */ pluck(v: number) { this.u.uPluck.value = Math.max(this.u.uPluck.value, v); }
  /** 手一松：线抖出一道波，哗地往外吐 */ ease(v: number, hold = 0) { this.free = hold; const l = this.lead, a = l.x - this.tip0.x, b = l.z - this.tip0.z, d = Math.hypot(a, b) || 1; this.chain.kick(v, -b / d, a / d); }
  /** 整条线往一侧甩过去（左为正） */ sweep(v: number) { const l = this.lead, a = l.x - this.tip0.x, b = l.z - this.tip0.z, d = Math.hypot(a, b) || 1; this.chain.bow(v, b / d, -a / d); }
  /** 挣脱了：绷着的线一下没了劲，卷成一团再慢慢摊开 */ spill(m: number) { this.coil = m; this.coilT = 0; this.curl = 1; this.ease(1.6, 0.4); }
  /** 断了：手里这半截从断口往回抽 */ snap() { this.snapT = 0; this.wild = 1; this.slow = 1; this.k = Math.min(this.k, 0.55); }
  /** 那头松了手：没断，软软地甩着弹回来 */ loose() { this.wild = 1.3; this.slow = 0.55; }
  /** 离竿尖 k 成处（0..1）那一点，水珠从这儿崩出来 */ point(k: number, o: THREE.Vector3) { const i = clamp(Math.round(k * (NM - 1)), 0, NM - 1) * 3; return o.set(this.last[i]!, this.last[i + 1]!, this.last[i + 2]!); }

  /** 船上原来那根发光的弦不要了 */
  private hush() { if (!this.string[0]?.parent) this.string = this.st.boat.object.children.filter((o) => ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms?.uSweet); for (const o of this.string) o.visible = false; }
  private hook(rock: Rock, side: number, arc: number, a0 = NaN) { const v = this.pool.pop() ?? ({} as Via); v.rock = rock; v.side = side; v.arc = arc; v.a = 0; v.a0 = a0; v.ax = v.bx = rock.x; v.az = v.bz = rock.z; return v; }
  /** 该绕哪几根：规则说绕着的，加上竿尖伸出去、鱼嘴伸出去才会蹭到的 */
  private around(s: SeaState, A: THREE.Vector3, B: THREE.Vector3) {
    const V = this.via, W = s.rope.wraps; while (V.length) this.pool.push(V.pop()!); if (this.flying) return; /* 还在天上飞，够不着石头 */ for (const w of W) V.push(this.hook(w.rock, w.side, w.arc, w.a0));
    this.settle(A, B); let skip: Rock | null = null; if (V.length && W[0]!.arc < 1.6 && V[0]!.arc > W[0]!.arc + 1) { skip = V[0]!.rock; this.pool.push(V.shift()!); this.settle(A, B); } /* 船贴着柱子时，长竿的竿尖已经伸到柱子另一边去了，照规则那边绕要多兜大半圈：这根就不绕 */ const b = s.boat, q = s.rope.tail === 'fish' && s.hooked ? s.hooked : s.rope.tail === 'skiff' ? s.skiff : s.bait;
    for (let end = 0; end < 2; end++) {
      if (end && !V.length) break; const i = end ? V.length : 0, p = V[i - 1], n = V[i], x0 = p ? p.bx : A.x, z0 = p ? p.bz : A.z, x1 = n ? n.ax : B.x, z1 = n ? n.az : B.z, dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz; if (l2 < 0.01) continue; const sx = p ? p.bx : b.x, sz = p ? p.bz : b.z, ex = n ? n.ax : q.x, ez = n ? n.az : q.z; // 从哪边过，照规则那根线（船心到鱼身）算
      for (const c of s.rocks) { if (!c.tall || c === skip || c === p?.rock || c === n?.rock) continue; const t = ((c.x - x0) * dx + (c.z - z0) * dz) / l2; if (t <= 0.01 || t >= 0.99) continue; const ox = x0 + dx * t - c.x, oz = z0 + dz * t - c.z; if (ox * ox + oz * oz >= (c.r + SKIN) ** 2) continue; V.splice(i, 0, this.hook(c, (ex - sx) * (c.z - sz) - (ez - sz) * (c.x - sx) > 0 ? 1 : -1, 0)); this.settle(A, B); break; }
    }
    for (let i = V.length - 1; i >= 0; i--) if (V[i]!.arc <= 0) { this.pool.push(V[i]!); V.splice(i, 1); this.settle(A, B); }
  }
  private settle(A: THREE.Vector3, B: THREE.Vector3) {
    const V = this.via; for (let n = V.length > 1 ? 5 : 1; n > 0; n--) for (let i = 0; i < V.length; i++) { const v = V[i]!, p = V[i - 1], q = V[i + 1], c = v.rock, R = c.r + SKIN, a = !p && Math.hypot(A.x - c.x, A.z - c.z) < R + 0.1 && !Number.isNaN(v.a0) ? v.a0 /* 船贴着柱子，长竿的竿尖伸到柱子上头去了：切点照规则的来 */ : tangent(p ? p.bx : A.x, p ? p.bz : A.z, c, v.side, 1), e = tangent(q ? q.ax : B.x, q ? q.az : B.z, c, v.side, -1); v.arc += wrapPi(v.side * (e - a) - v.arc); v.a = a; v.ax = c.x + Math.cos(a) * R; v.az = c.z + Math.sin(a) * R; v.bx = c.x + Math.cos(e) * R; v.bz = c.z + Math.sin(e) * R; }
  }
  private piece(): Piece { return (this.pieces[this.np++] ??= { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, cx: 0, cz: 0, r: 0, a: 0, side: 1, arc: 0, len: 0 }); }
  /** 把绷直时的走法切成一截截，返回总长 */
  private lay(A: THREE.Vector3, B: THREE.Vector3): number {
    const V = this.via; this.np = 0; let x = A.x, y = A.y, z = A.z, L = 0; for (let i = 0; i <= V.length; i++) {
      const v = V[i], d = v ? 0.024 * v.arc : 0, q = this.piece(); let hug = HUG; if (v) { let g = this.high.get(v.rock); if (!g) this.high.set(v.rock, (g = { y: HUG, seen: -9 })); if (g.seen < this.n - 1) { const n = V[i + 1], a = Math.hypot(v.ax - x, v.az - z), e = Math.hypot((n ? n.ax : B.x) - v.bx, (n ? n.az : B.z) - v.bz); g.y = clamp(lerp(y, n ? HUG : B.y, a / Math.max(0.1, a + e)), 0.5, 3.2); } else g.y = damp(g.y, HUG, 5, this.dt); g.seen = this.n; hug = g.y; }
      q.arc = 0; q.x0 = x; q.y0 = y; q.z0 = z; q.x1 = v ? v.ax : B.x; q.y1 = v ? hug + d : B.y; q.z1 = v ? v.az : B.z; q.len = Math.hypot(q.x1 - x, q.y1 - y, q.z1 - z); L += q.len; if (!v) break;
      const c = this.piece(); c.cx = v.rock.x; c.cz = v.rock.z; c.r = v.rock.r + SKIN; c.a = v.a; c.side = v.side; c.arc = v.arc; c.y0 = hug + d; c.y1 = hug - d; c.len = c.r * v.arc; L += c.len; x = v.bx; z = v.bz; y = c.y1; // 绕上好几圈时一圈压着一圈往下走，不叠在一起
    } return L;
  }

  /** 鱼在船底：从竿尖往鱼那边走，碰上船舷就停在舷边；碰不上就是鱼头顶上。慢慢挪，不跳 */
  private brink(tip: THREE.Vector3, x: number, z: number, dt: number) {
    const H = this.hull, at = (t: number) => { const dx = lerp(tip.x, x, t) - H.x, dz = lerp(tip.z, z, t) - H.z; return afoul(H.c * dx - H.s * dz, H.s * dx + H.c * dz, 0.45); }; let t = 1; for (let i = 1; i <= 24; i++) if (at(i / 24)) { t = (i - 1) / 24; break; } let bx = lerp(tip.x, x, t) - H.x, bz = lerp(tip.z, z, t) - H.z; if (at(0)) { const l = Math.hypot(bx, bz) || 1; bx *= 2.6 / l; bz *= 2.6 / l; }
    const o = this.off, k = o.on ? 1 - Math.exp(-9 * dt) : 1; o.on = true; o.x += (bx - o.x) * k; o.z += (bz - o.z) * k; this.brim.set(H.x + o.x, 0, H.z + o.z);
  }

  /** 平时拽对了那道淡金许不许出：跟动次搭上伙以前不许，免得跟「能提了」弄混 */ faint = true;
  /** 五岁：竿也细一号；换了粗线；起毛几成；竿不在手里（不画）；线断了还没接：竿尖上只挂着一小截 */ small = false; fat = false; fray = 0; bare = false; stub = false; private stubK = 0; /** 断头飘到哪儿了，慢慢跟 */ private rag = new THREE.Vector3(); private ragV = new THREE.Vector3(); private ragOn = false; /** 脚下没有船，也就没有船壳挡线 */ dry = false;
  /** 鱼嘴画在水下几米（鱼那边给，没潜下去是 0）：线在水下那一截就扎这么深，正好到嘴边 */ mouth = 0;
  /** 摆好船、人、竿之后叫：这时竿尖才是这一帧的 */
  frame(s: SeaState, f: FrameInfo, tail: THREE.Vector3) {
    const dt = (this.dt = f.dt), r = s.rope, on = r.tail !== 'none', tip = this.st.tip, u = this.u, q = r.tail === 'fish' ? s.hooked : null, tug = s.tug, boat = this.st.boat; this.n++; this.hush(); boat.reelAt(this.reel); u.uLen.value = boat.rodLen;
    if (this.n % 30 === 1) { const c = this.st.engine.renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; u.uCss.value = (c.width / w) * clamp(Math.sqrt(Math.min(w, h) / 820), 0.8, 1.25); } // 一个网页像素合几个真像素；屏幕小就跟着细一点
    // 鱼在船底下：不等它的嘴真沉下去，规则说它在底下就让线往水里扎。zip：线真在哗哗往外跑
    const sky = !!s.soar?.out; if (sky) this.sunk = this.dive = 0; /* 被拽上天了：线头马上离开水面，跟着它的嘴 */ const live = !!q && q.mood === 'hooked' && !sky, deep = live && (q!.deed === 'sink' || q!.deed === 'lurk' || q!.deed === 'rise'), held = r.reeling && s.boat.stun <= 0, zip = live && dt > 0 && ((this.free = Math.max(0, this.free - dt)) > 0 || (q!.deed === 'burst' && (r.span - this.span0) / dt > 3) || (r.len - this.len0) / dt > (held ? 1.2 : 1.5)); this.span0 = r.span; this.len0 = r.len; this.zip = damp(this.zip, zip ? 1 : 0, zip ? 14 : 6, dt);
    this.dive = damp(this.dive, q ? deep ? smooth(0.8, 2.2, -q.y) : 0 : 0, 12, dt); const low = live ? this.mouth : 0; this.sunk = live ? damp(this.sunk, deep ? 0 : smooth(0.02, 0.4, low), 9, dt) : 0; const under = this.sunk < 0.004 ? 0 : this.sunk, dive = Math.max(this.dive < 0.004 ? 0 : this.dive, under); u.uDive.value = dive; u.uFade.value = 0.62;
    this.hull.on = !this.aloft && !this.dry; u.uFat.value = this.fat ? 1 : 0; u.uFray.value = this.fat ? 0 : this.fray * (this.ragOn ? 0.25 : 1); this.mesh.visible = !this.bare; u.uFine.value = lerp(0.42, 1, smooth(7, 24, this.st.engine.camera.position.distanceTo(tip) - 2)) * (this.small ? 0.8 : 1); /* 竿身是照三十米外看得清来画的，近镜头里就成了根木桩：镜头一近，细回真竿的样子 */ { const b = this.st.pose, H = this.hull; H.x = b.x; H.y = b.y; H.z = b.z; H.c = Math.cos(b.yaw); H.s = Math.sin(b.yaw); }
    if (under) { // 潜下去了：入水的那一点由鱼那边给，线顺着原来的方向直直扎进水里，一直连到它嘴边，越往下越淡，不在水面上拐弯
      const w = this.st.seaAt(tail.x, tail.z), e = this.mark.set(tail.x, Math.min(tail.y, w), tail.z), dx = e.x - tip.x, dy = Math.min(-0.5, e.y - tip.y), dz = e.z - tip.z, l = Math.hypot(dx, dy, dz), m = Math.min(SINK, (low * l) / -dy) * under * (1 - this.dive), n = m / l; tail = this.sunkTo.set(e.x + dx * n, e.y + dy * n, e.z + dz * n); u.uFade.value = lerp(l / (l + m) - 0.01, 0.62, clamp(this.dive * 4)); }
    if (this.dive > 0.004 && q) { this.brink(tip, q.x, q.z, dt); const b = this.brim, w = this.st.seaAt(b.x, b.z) - 3, dive = this.dive; tail = this.sunkTo.set(lerp(tail.x, b.x, dive), lerp(tail.y, Math.min(tail.y, w), dive), lerp(tail.z, b.z, dive)); } else this.off.on = false; // 鱼在船底：线从竿尖斜着回到近这一侧的船舷边入水，不横穿船身。这里只管往哪儿扎，松紧照旧听规则的
    // 真的松了多少、真的绷了几成。松着就是松着，按没按、该收该放、在不在船底都不算数
    const fly = on && s.cast.phase === 'fly', hit = this.pull > 0.3, spare = on && !fly && !hit ? (this.sag >= 0 ? this.sag : Math.max(0, r.len - r.span)) : 0, pull = q ? tug.heat : r.tension, /** 刚吃上劲、刚松下来都不是一眨眼的事 */ soft = q && !fly && !hit && this.sag < 0 ? (1 - smooth(LIMP[0], LIMP[1], pull)) * (held && spare < 0.05 ? 1 - smooth(0.15, 0.4, tug.eat) : 1) /* 手按着、没有余线、真在磨着它：侧着带时劲再轻，线也是直的 */ : 0, slack = Math.max(0, spare - TAKE * this.flex - LATE * smooth(0.12, 0.35, r.tension)); if (fly) { this.flying = true; const u = s.cast.t; this.arc = (1.9 + s.cast.far * 0.105) * Math.pow(u, 1.25); this.coil = this.coilT = 0; } else if (this.flying) { this.flying = false; this.coil = (2.7 * this.arc * this.arc) / Math.max(4, r.span); } if (!on || hit) this.coil = 0; else if (this.coil > 0) { this.coilT += dt; this.coil = this.coilT > 0.5 ? Math.max(0, damp(this.coil, 0, 2.6, dt) - 0.25 * dt) : this.coil; } this.chain.heavy = this.coil > 0 ? 1.6 * smooth(1.5, 0.7, this.coilT) : 0; // 甩出去的线是一道高弧，落水时多出来好几米：先软软躺在水上，再慢慢收直
    this.limp = damp(this.limp, soft, soft > this.limp ? 6 : 16, dt); if (this.limp < 0.004) this.limp = 0; this.curl *= Math.exp(-2.4 * dt); if (this.curl < 0.01) this.curl = 0; this.extra = slack <= 0 ? 0 : damp(this.extra, slack, slack < this.extra ? 30 : 9, dt); this.tight = damp(this.tight, on && !fly ? 1 - smooth(LAX[0], LAX[1], slack + this.coil) : 0, 40, dt); this.snug = on && !fly && slack <= 0 && this.coil <= 0 ? Math.max(this.pull, smooth(0.06, 0.28, r.tension) * (1 - this.limp)) : 0; this.load = this.tight * this.straight * r.tension;
    { // 真拉直了、手也真按着，才许红；线松着哪怕一点都不算
      const true_ = on && q && this.sag < 0 && spare < 0.3 && pull > 0.3 ? this.tight * this.straight * (1 - this.limp) : 0, hot = held && !fly ? true_ : 0, red = hot > 0.5 && tug.red ? 1 : 0, to = hot * (red ? 1.12 : pull > CRAWL[0] ? 0.05 + 0.92 * clamp((pull - CRAWL[0]) / (CRAWL[1] - CRAWL[0])) : 0); this.warm = damp(this.warm, true_ * smooth(WARM[0], WARM[1], pull), true_ ? 11 : 28, dt); this.reach = damp(this.reach, to, to < this.reach ? (hot ? 12 : 34) : 11, dt); if (this.reach < 0.01) this.reach = 0; this.red = damp(this.red, red, red ? 16 : 34, dt); this.burn = damp(this.burn, hot * Math.max(0.5 * to, red ? 0.6 + 0.4 * tug.strain : 0), held ? 14 : 34, dt);
      { const e = tug.eat, ok = held && !fly && on && q && this.sag < 0 && spare < 0.3 ? this.tight * this.straight * smooth(0.04, 0.14, pull + 0.2 * tug.edge) * (1 - 0.8 * red) : 0 /* 没有余线、画面上绷直了就许发金，不看绷得多紧：侧着带得最对的时候，线上反而最松快 */, fine = on && q && !fly && tug.gold ? 1 : 0 /* 整根发金、带柔光，只有一个意思：能提了。手按没按、线直不直都亮着等他 */, to = Math.max(fine, this.faint ? ok * (tug.good ? 0.34 : e > 0.02 ? 0.2 : 0) : 0) /* 平时拽对了，只有线芯跑一道淡金 */; this.shine = damp(this.shine, fine > 0 ? 1 : 0, fine > 0 ? 11 : 7, dt); if (this.shine < 0.004) this.shine = 0; u.uShine.value = this.shine; u.uBolt.value = this.snapT < 0.45 ? 0 : this.blast < 0.01 ? 0 : Math.min(1, 1.25 * this.blast); this.gold = damp(this.gold, to, to > this.gold ? 12 : ok ? 6 : 16, dt); if (this.gold < 0.004) this.gold = 0; this.blast *= Math.exp((-4.5 * dt) / Math.max(0.3, s.slow)); u.uGold.value = this.snapT < 0.45 ? 0 : this.gold * (1 - this.blast); u.uFlow.value = (u.uFlow.value + dt * (2.5 + 17 * Math.min(1, e))) % (2 * PI); }
      const cut = this.snapT < 0.45; u.uWarm.value = cut ? 1 : this.warm; u.uReach.value = cut ? 1.12 : this.reach; u.uRed.value = cut ? 1 : this.red; u.uStrain.value = cut ? 0.5 : this.red * tug.strain; u.uBurn.value = cut ? 0.8 : this.burn; }
    this.snapT += dt; u.uPluck.value *= Math.exp(-9 * dt); u.uLit.value = this.lit; u.uBead.value.set(this.flow, this.bead); u.uCut.value.set(this.skimG < 0 ? 2 : this.skimG, this.cut); { const w = u.uRun.value, rd = dt / Math.max(0.05, s.slow); if (w.y > 0) { w.x += rd * 5.6; if (w.x > 1) w.y = Math.max(0, w.y - rd * 7); } } // 慢动作里它照样一闪就到
    this.wild *= Math.exp(-5 * dt);
    // 有了就从竿尖甩出去，没了就飞快地缩回竿尖
    const fresh = on && !this.had; if (fresh) this.k = this.hung ? 1 : 0; if (on) this.hung = false; this.had = on; this.k = on ? Math.min(1, this.k + dt * 5) : Math.max(0, this.k - dt * 3.4 * this.slow); if (on) this.slow = 1; this.on = this.k > 0.002; this.touched = 0; u.uAl.value = !this.on ? 0 : on ? 1 : smooth(0, 0.35, this.k); this.skimG = -1; const H = on ? null : this.hang; if (H) { this.hung = this.on = true; this.k = 0; u.uAl.value = 1; } else if (!on) this.hung = false; this.stubK = on || H || !this.stub ? 0 : damp(this.stubK, 1, 5, dt); if (this.stubK > 0.01 && this.k < 0.03) u.uAl.value = this.stubK; else this.ragOn = false;
    const p = this.p, last = this.last, ex = tip.x - this.tip0.x, ey = tip.y - this.tip0.y, ez = tip.z - this.tip0.z; this.tip0.copy(tip); this.rod();
    if (on) this.line(s, f, tip, tail, dive, fresh);
    else if (H) { for (let i = 0; i < NM; i++) { const g = i / (NM - 1), o = (L0 + i) * 3; last[i * 3] = p[o] = lerp(tip.x, H.x, g); last[i * 3 + 1] = p[o + 1] = lerp(tip.y, H.y, g); last[i * 3 + 2] = p[o + 2] = lerp(tip.z, H.z, g); this.hug[i] = 0; this.bias[i] = 0.4; } this.lead.copy(H); for (let i = 0; i < SEA; i++) this.sea[i] = H.y - 9; } // 漂吊在竿尖上
    else if (this.stubK > 0.01 && this.k < 0.03) this.dangle(f, tip);
    else if (this.on) { // 缩回去：样子留着，朝竿尖收，甩着一道波
      const e = Math.pow(this.k, 0.8), w = (0.25 + 1.5 * this.wild) * (1 - this.k); for (let i = 0; i < NM; i++) { const g = i / (NM - 1), h = i * 3, o = (L0 + i) * 3, c = Math.sin(g * (this.slow < 1 ? 4.2 : 9) - f.t * (this.slow < 1 ? 17 : 26)) * w * g; last[h]! += ex; last[h + 1]! += ey; last[h + 2]! += ez; p[o] = lerp(tip.x, last[h]!, e) + c * 0.6; p[o + 1] = Math.max(lerp(tip.y, last[h + 1]!, e) + c + w * g * 0.8, 0.1); p[o + 2] = lerp(tip.z, last[h + 2]!, e) - c * 0.4; this.hug[i] = 0; this.bias[i] = 0.4; } const o = (L0 + NM - 1) * 3; this.lead.set(p[o]!, p[o + 1]!, p[o + 2]!); for (let i = 0; i < SEA; i++) this.sea[i] = this.st.seaAt(tip.x, tip.z);
    } else for (let i = 0; i < NM; i++) { const o = (L0 + i) * 3; p[o] = tip.x; p[o + 1] = tip.y; p[o + 2] = tip.z; this.hug[i] = this.bias[i] = 0; }
    this.shade(); this.barb(); this.write(on && !!q && this.k > 0.98 ? 1 : 0);
  }
  /** 断头：两米来长，轻得很，竿一动它慢半拍，风吹着往一边飘，末梢打着卷 */
  private dangle(f: FrameInfo, tip: THREE.Vector3) {
    const p = this.p, t = f.t, w = U.uWind.value, l = Math.hypot(w.x, w.y) || 1, LEN_ = 2.5, g0 = 0.75 + 0.25 * Math.sin(t * 0.9), sx = (w.x / l) * 0.8 * g0, sz = (w.y / l) * 0.8 * g0, E_ = this.rag, v = this.ragV; V.set(tip.x + sx * LEN_, tip.y - LEN_ * (0.52 + 0.1 * Math.sin(t * 1.7)), tip.z + sz * LEN_); if (!this.ragOn) { this.ragOn = true; E_.copy(V); v.set(0, 0, 0); }
    const n = Math.max(1, Math.ceil(f.dt * 60)), h = f.dt / n; for (let i = 0; i < n; i++) { v.x += ((V.x - E_.x) * 26 - v.x * 5) * h; v.y += ((V.y - E_.y) * 26 - v.y * 5) * h; v.z += ((V.z - E_.z) * 26 - v.z * 5) * h; E_.addScaledVector(v, h); } W.copy(E_).sub(tip); if (W.length() > LEN_ * 1.15) E_.copy(tip).addScaledVector(W.normalize(), LEN_ * 1.15);
    const e = this.st.engine.camera.matrixWorld.elements; for (let i = 0; i < NM; i++) { // 先垂后飘，一路荡着两道弯，末了打一个卷：在画面里摆这些弯，从哪边看都看得出
      const g = i / (NM - 1), o = (L0 + i) * 3, a = g * g, c = smooth(0.62, 1, g), w = 4.6 * c, r = 0.17 * c, q = 0.13 * Math.sin(g * 8.5 - t * 3.2) * g + r * Math.sin(w), u = r * (1 - Math.cos(w)) + 0.05 * Math.sin(g * 11 - t * 4.1) * g; p[o] = tip.x + (E_.x - tip.x) * lerp(g, a, 0.35) + e[0]! * q + e[4]! * u; p[o + 1] = tip.y + (E_.y - tip.y) * lerp(g, a, -0.3) + e[1]! * q + e[5]! * u; p[o + 2] = tip.z + (E_.z - tip.z) * lerp(g, a, 0.35) + e[2]! * q + e[6]! * u; this.hug[i] = 0; this.bias[i] = 0.4; }
    this.lead.copy(E_); for (let i = 0; i < SEA; i++) this.sea[i] = tip.y - 20;
  }
  /** 竿身从前手往前到竿尖；那一丝线从吃劲的那一侧贴着过去 */
  private rod() {
    const p = this.p, b = this.st.boat, L = b.rodLen, tip = this.st.tip; W.copy(this.lead).sub(tip); if (W.lengthSq() < 1e-4) W.set(0, -1, 0); W.normalize();
    for (let i = 0; i < NR; i++) { const s = lerp(FIRST, 1, i / (NR - 1)), o = (R0 + i) * 3; b.rodAt(s * L, V); p[o] = V.x; p[o + 1] = V.y; p[o + 2] = V.z; }
    this.marks.forEach((m, i) => { const o = (R0 + Math.round((NR - 1) * (0.2 + 0.2 * i))) * 3; m.set(p[o]!, p[o + 1]!, p[o + 2]!); });
    for (let i = 0; i < NR; i++) { const o = (R0 + i) * 3, a = Math.max(0, i - 1), e = Math.min(NR - 1, i + 1), h = (R0 + a) * 3, k = (R0 + e) * 3; V.set(p[k]! - p[h]!, p[k + 1]! - p[h + 1]!, p[k + 2]! - p[h + 2]!).normalize(); const d = V.dot(W); V.multiplyScalar(-d).add(W); const l = V.length(), s = i / (NR - 1), w = l > 1e-3 ? ((ROD_R(lerp(FIRST, 1, s)) + 0.055 * (1 - 0.5 * s)) * (1 - smooth(0.93, 1, s))) / l : 0, t = (T0 + i) * 3; p[t] = p[o]! + V.x * w; p[t + 1] = p[o + 1]! + V.y * w; p[t + 2] = p[o + 2]! + V.z * w; }
  }
  /** 竿尖以外的线 */
  private line(s: SeaState, f: FrameInfo, tip: THREE.Vector3, tail: THREE.Vector3, dive: number, fresh: boolean) {
    const u = this.u, p = this.p, B = this.base, last = this.last; this.around(s, tip, tail); const L = this.lay(tip, tail); let j = 0, at = 0, flat = 0; for (let i = 0; i < this.np; i++) if (!this.pieces[i]!.arc) flat += this.pieces[i]!.len;
    for (let i = 0; i < NC; i++) {
      const d = (L * i) / (NC - 1); while (j < this.np - 1 && d > at + this.pieces[j]!.len) at += this.pieces[j++]!.len; const q = this.pieces[j]!, t = q.len > 1e-4 ? clamp((d - at) / q.len) : 0, o = i * 3;
      if (q.arc) { const a = q.a + q.side * q.arc * t; B[o] = q.cx + Math.cos(a) * q.r; B[o + 2] = q.cz + Math.sin(a) * q.r; B[o + 1] = lerp(q.y0, q.y1, t); this.pin[i] = 1; } else { B[o] = lerp(q.x0, q.x1, t); B[o + 1] = lerp(q.y0, q.y1, t); B[o + 2] = lerp(q.z0, q.z1, t); this.pin[i] = 0; }
    }
    const low = Math.max(this.low, this.press); if (low > 0.01) for (let i = 0; i < NC; i++) { const o = i * 3 + 1, y = tail.y + (tip.y - tail.y) * Math.pow(1 - i / (NC - 1), 2.6) + 0.04; B[o] = lerp(B[o]!, y, low * (this.pin[i] ? 0 : 1)); }
    // 海面隔几个点查一次；快到尾巴才许往水里去（鱼嘴在水下一点）。鱼在船底下时，绷直了该在水面以上的那些点照样不许沉：松出来的线摊在水面上，到入水处才折下去
    const C = this.chain.p, from = fresh ? B : C; for (let i = 0; i < SEA; i++) { const o = Math.round((i / (SEA - 1)) * (NC - 1)) * 3; this.sea[i] = this.st.seaAt(from[o]!, from[o + 2]!); } const seaTail = this.sea[SEA - 1]!; for (let i = 0; i < NC; i++) { const w = this.at(i / (NC - 1)) + 0.05, y = B[i * 3 + 1]!; this.lo[i] = lerp(lerp(Math.min(tail.y, seaTail) - 0.05, w, smooth(0, 1.3, L * (1 - i / (NC - 1)))), y > w ? w : y - 0.5, dive); }
    this.posts.length = 0; const mx = (tip.x + tail.x) / 2, mz = (tip.z + tail.z) / 2; for (const c of s.rocks) if (c.tall && Math.hypot(c.x - mx, c.z - mz) < c.r + L * 0.5 + this.extra) this.posts.push({ x: c.x, z: c.z, r: c.r + SKIN * 0.9 });
    { const w = U.uWind.value, a = tail.x - tip.x, b = tail.z - tip.z, d = Math.hypot(a, b) || 1, side = (w.x * -b + w.y * a) / d >= 0 ? 3.4 : -3.4; this.wx = damp(this.wx, (-b / d) * side, 2, this.dt); this.wz = damp(this.wz, (a / d) * side, 2, this.dt); u.uSpan.value = L; } // 风总把它往侧面吹：镜头顺着线看过去时，松着的那道弯也看得见
    const own = Math.max(L * 0.022 * (1 - smooth(0.05, 0.5, s.rope.tension)) /* 线自己的分量：绷着也有一点点垂，只合一两厘米 */, this.limp * Math.min(0.13 * L, 0.42 * Math.max(0.6, tip.y - this.sea[0]!)) /* 没吃劲：垂到肚子搭着水 */), more = Math.min(this.extra + this.coil, 1.5 + 0.55 * flat) + (8 * own * own) / (3 * Math.max(1, L)); if (this.flying) { const a = tail.x - tip.x, b = tail.z - tip.z, d = Math.hypot(a, b) || 1; this.chain.loft(this.dt, B, this.arc, 0.7 * (1 - smooth(0, 0.7, s.cast.t)), -b / d, a / d); } else this.chain.step(this.dt, f.t, B, this.pin, this.lo, 1 + more / Math.max(0.1, flat), this.posts, this.wx, this.wz, fresh, this.snug, this.hull);
    { let d = 0; for (let i = 1; i < NC - 1; i++) { if (this.pin[i]) continue; const o = i * 3; V.set(B[o + 3]! - B[o - 3]!, B[o + 4]! - B[o - 2]!, B[o + 5]! - B[o - 1]!).normalize(); W.set(C[o]! - B[o]!, C[o + 1]! - B[o + 1]!, C[o + 2]! - B[o + 2]!); d = Math.max(d, W.addScaledVector(V, -W.dot(V)).lengthSq()); } this.straight = 1 - smooth(0.07, 0.32, Math.sqrt(d)); } // 画面上真的直了几成：线没直，竿就不许弯
    // 物理点之间用三次样条连：不过每个点，但处处顺滑，折角和疙瘩都抹掉了
    const at0 = (i: number, c: number) => (i < 0 ? 2 * C[c]! - C[3 + c]! : i >= NC ? 2 * C[(NC - 1) * 3 + c]! - C[(NC - 2) * 3 + c]! : C[i * 3 + c]!); let under = false;
    for (let i = 0; i < NM; i++) {
      const g = i / (NM - 1), x = g * (NC - 1), a = Math.min(NC - 2, x | 0), e = x - a, e2 = e * e, e3 = e2 * e, w0 = (1 - 3 * e + 3 * e2 - e3) / 6, w1 = (4 - 6 * e2 + 3 * e3) / 6, w2 = (1 + 3 * e + 3 * e2 - 3 * e3) / 6, w3 = e3 / 6, o = (L0 + i) * 3; for (let c = 0; c < 3; c++) p[o + c] = at0(a - 1, c) * w0 + at0(a, c) * w1 + at0(a + 1, c) * w2 + at0(a + 2, c) * w3;
      const sea = this.at(g), left = L * (1 - g), n = Math.round(x); this.bias[i] = this.pin[n] ? 0.55 : 0.26 - 0.06 * smooth(1.8, 0.9, left) + 0.4 * smooth(0.4, 0.2, left); this.hug[i] = 0; const w = dive ? sea - p[o + 1]! : 0; if (w > 0) { if (!under) { under = true; this.entry.set(p[o]!, sea, p[o + 2]!); } this.hug[i] = -w; this.bias[i] = 0.3 + 2.3 * w; }
    }
    if (this.curl) { // 刚挣脱的那团卷：线绕着自己打圈，中间圈大、两头小，越摊越平
      const a = this.st.engine.camera.matrixWorld.elements, dx = tail.x - tip.x, dz = tail.z - tip.z, l = Math.hypot(dx, dz) || 1, n = Math.max(3, L * 0.42), k = 0.75 * this.curl; for (let i = 0; i < NM; i++) { const g = i / (NM - 1), o = (L0 + i) * 3, h = k * Math.sin(PI * Math.pow(g, 0.7)) * (0.7 + 0.3 * Math.sin(g * 17)), t = g * n * 2 * PI - f.t * 5, c = Math.cos(t) * h, v = Math.sin(t) * h; p[o] += (dx / l) * c + a[4]! * v; p[o + 1] = Math.max(p[o + 1]! + a[5]! * v, this.at(g) + 0.06); p[o + 2] += (dz / l) * c + a[6]! * v; } }
    for (let i = NM >> 2; i < NM; i++) { const o = (L0 + i) * 3; if (p[o + 1]! - this.at(i / (NM - 1)) < 0.5) { this.skimG = i / (NM - 1); this.skim.set(p[o]!, this.at(this.skimG), p[o + 2]!); break; } }
    if (this.k < 1) { const e = smooth(0, 1, this.k); for (let i = 0; i < NM; i++) { const o = (L0 + i) * 3; p[o] = lerp(tip.x, p[o]!, e); p[o + 1] = lerp(tip.y, p[o + 1]!, e); p[o + 2] = lerp(tip.z, p[o + 2]!, e); } } // 整条往外伸
    for (let i = 0; i < this.np; i++) { const q = this.pieces[i]!; if (!q.arc || this.touched >= this.touch.length) continue; const m = this.touch[this.touched++]!, a = q.a + q.side * Math.min(q.arc, PI) * 0.5; m.ox = Math.cos(a); m.oz = Math.sin(a); m.x = q.cx + m.ox * q.r; m.z = q.cz + m.oz * q.r; m.y = (q.y0 + q.y1) / 2; }
    // 竿往哪边弯：绷着就奔着那一头去，松着就奔着线垂下去的方向
    const f0 = this.pieces[0]!, o = 6 * 3; this.lead.set(lerp(C[o]!, f0.x1, this.tight), lerp(C[o + 1]!, f0.y1, this.tight), lerp(C[o + 2]!, f0.z1, this.tight)); for (let i = 0; i < NM * 3; i++) last[i] = p[L0 * 3 + i]!;
  }
  /** 线上 g 成处脚下的海面多高 */
  private at(g: number) { const S = this.sea, x = g * (SEA - 1), a = Math.min(SEA - 2, x | 0), e = x - a, p = S[Math.max(0, a - 1)]!, q = S[a]!, r = S[a + 1]!, w = S[Math.min(SEA - 1, a + 2)]!, m = (r - p) / 2, n = (w - q) / 2, d = q - r; return q + e * (m + e * (-3 * d - 2 * m - n + e * (2 * d + m + n))); }
  /** 影子：只留离水一米五以内的那一段，越高越淡。整根都画影子，看着就像还挂着第二根线 */
  private shade() {
    const p = this.p, c = this.c, d = U.uSunDir.value, y = Math.max(0.3, d.y); for (let i = 0; i < NS; i++) { const m = Math.round((i / (NS - 1)) * (NM - 1)), o = (L0 + m) * 3, sea = this.at(m / (NM - 1)), h = Math.max(0, p[o + 1]! - sea), k = h / y; p[i * 3] = p[o]! - d.x * k; p[i * 3 + 1] = sea + 0.04; p[i * 3 + 2] = p[o + 2]! - d.z * k; c[i] = this.hug[m]! < 0 ? 0 : smooth(0.06, 0.3, h) * Math.pow(1 - smooth(0.35, 1.5, h), 1.5); }
  }
  /** 嘴角上那只小钩：顺着线再伸一小截，弯回来。摆在正对镜头的平面上，几个像素也认得出 */
  private barb() {
    const p = this.p, e = this.st.engine.camera.matrixWorld.elements, n = (L0 + NM - 1) * 3, a = (L0 + NM - 9) * 3; V.set(p[n]! - p[a]!, p[n + 1]! - p[a + 1]!, p[n + 2]! - p[a + 2]!); let x = V.x * e[0]! + V.y * e[1]! + V.z * e[2]!, y = V.x * e[4]! + V.y * e[5]! + V.z * e[6]!; const l = Math.hypot(x, y) || 1; x /= l; y /= l; const side = x >= 0 ? 1 : -1, sx = y * side, sy = -x * side;
    for (let i = 0; i < NH; i++) { const t = i / (NH - 1), w = t < 0.35 ? 0 : ((t - 0.35) / 0.65) * 3.5, u = t < 0.35 ? (t / 0.35) * 0.13 : 0.13 + Math.sin(w) * 0.09, v = t < 0.35 ? 0 : (1 - Math.cos(w)) * 0.09, X = x * u + sx * v, Y = y * u + sy * v, o = (H0 + i) * 3; p[o] = p[n]! + e[0]! * X + e[4]! * Y; p[o + 1] = p[n + 1]! + e[1]! * X + e[5]! * Y; p[o + 2] = p[n + 2]! + e[2]! * X + e[6]! * Y; }
  }
  private write(hook: number) {
    const p = this.p, P = this.pos, T = this.tan, I = this.inf, Q = this.kin, c = this.c, run = (from: number, n: number, k: number, u: (i: number) => number, w: (i: number) => number, z: (i: number) => number, bias: (i: number) => number) => {
      let l = 0; for (let i = 0; i < n; i++) {
        const o = (from + i) * 3, a = (from + Math.max(0, i - 1)) * 3, b = (from + Math.min(n - 1, i + 1)) * 3; let x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, v = p[b + 2]! - p[a + 2]!; if (i) l += Math.hypot(p[o]! - p[a]!, p[o + 1]! - p[a + 1]!, p[o + 2]! - p[a + 2]!); if (x * x + y * y + v * v < 1e-9) { x = 0; y = -1; v = 0; }
        for (let s = 0; s < 2; s++) { const h = (from + i) * 2 + s, j = h * 3, q = h * 4; P[j] = p[o]!; P[j + 1] = p[o + 1]!; P[j + 2] = p[o + 2]!; T[q] = x; T[q + 1] = y; T[q + 2] = v; T[q + 3] = s ? 1 : -1; I[q] = u(i); I[q + 1] = l; I[q + 2] = z(i); I[q + 3] = bias(i); Q[h * 2] = k; Q[h * 2 + 1] = w(i); }
      }
    }, on = (i: number) => lerp(FIRST, 1, i / (NR - 1));
    run(0, NS, 0, (i) => i / (NS - 1), () => 0.8, (i) => c[i]!, () => 0.3); run(L0, NM, 1, (i) => i / (NM - 1), () => (this.fat ? 1.25 : this.ragOn ? 1 : 0.65), (i) => this.hug[i]!, (i) => this.bias[i]!); run(T0, NR, 2, on, () => 0.3, () => 0, () => 0.1); run(R0, NR, 3, on, (i) => ROD_R(on(i)), () => 0, () => 0.14); run(H0, NH, 4, (i) => i / (NH - 1), () => 0.62, () => hook, () => 0.5);
    for (const k of ['position', 'aT', 'aU', 'aK']) this.g.getAttribute(k).needsUpdate = true;
  }
}
