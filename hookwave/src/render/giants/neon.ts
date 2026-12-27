// 巨物身上会动的发光纹：跟 U.uBeat 四个频段走，断断续续地亮，没有声音时也自己缓缓呼吸（开发页与静音时不至于死着）。
// 全在片元里按身体自己的坐标现算，远了按像素足迹变粗变匀，不闪不糊。遮罩用捏形时写的 aM.z。
import type { V3 } from './kit';
export type NeonKind = 'eq' | 'wave' | 'dots' | 'city' | 'veins';
export interface Neon { kind: NeonKind; /** 主色、副色（线性，2~8） */ a: V3; b?: V3; /** 一格多大（米） */ size: number; /** eq / wave 的基线高与幅度（米，身体坐标） */ base?: number; amp?: number; /** wave 的线半宽（米） */ w?: number; /** 换掉遮罩（默认 vM.z） */ mask?: string }
export const NEON_PARS = `
uniform vec4 uBeat; uniform vec3 uNeA, uNeB; uniform float uNe, uNeS, uNeP; uniform vec4 uNeK;
float neH(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// 第 x（0~1）段频率此刻有多响：底子是缓慢的呼吸，上头才是拍子，起落不超过三成半
float neB(float x) { x = clamp(x, 0.0, 1.0) * 3.0; float b = x < 1.0 ? mix(uBeat.x, uBeat.y, x) : x < 2.0 ? mix(uBeat.y, uBeat.z, x - 1.0) : mix(uBeat.z, uBeat.w, x - 2.0); return clamp(0.52 + 0.14 * sin(uTime * (1.1 + x * 0.7) + x * 5.0) + 0.24 * b, 0.0, 1.0); }
vec2 neUV(vec3 p, vec3 n) { n = abs(n); return n.y > 0.62 ? p.xz : n.x > n.z ? p.zy : p.xy; }`;
const BODY: Record<NeonKind, string> = {
  // 均衡器条：沿身长一格一格，自基线往上叠亮块
  eq: `float x_ = p_.z / uNeS, c_ = floor(x_), f_ = abs(x_ - c_ - 0.5), h_ = (p_.y - uNeK.x) / uNeK.y, fw_ = max(fwidth(x_), 0.02), lv_ = clamp(neB(neH(vec2(c_, 3.0))) * 1.9 - 0.62, 0.05, 1.0) * (0.55 + 0.45 * sin(c_ * 0.7 + 1.0)); float sg_ = h_ * 10.0, fs_ = max(fwidth(sg_), 0.05);
    float bar_ = (1.0 - smoothstep(0.34 - fw_, 0.34 + fw_, f_)) * step(0.0, h_) * (1.0 - smoothstep(lv_, lv_ + 0.05, h_)) * mix(1.0, smoothstep(0.1, 0.1 + fs_, 0.5 - abs(fract(sg_) - 0.5)), 1.0 - smoothstep(0.3, 1.0, fs_)); ne_ = mix(uNeA, uNeB, clamp(h_, 0.0, 1.0)) * bar_;`,
  // 波形：一黄一青两条示波器线，一阵密一阵疏地往尾巴跑；陡的地方按坡度修正线宽，叠着的地方取大不相加（相加就白了）
  wave: `float s_ = p_.z / uNeS, fy_ = max(fwidth(p_.y), 0.02); for (int i = 0; i < 2; i++) { float k_ = float(i), e_ = uNeK.y * (0.18 + 0.82 * pow(abs(sin(s_ * 2.3 - uTime * 0.5 + k_ * 1.1)), 1.6)) * (0.55 + 0.6 * neB(k_ * 0.6 + 0.1)), p1_ = s_ * 26.0 - uTime * (2.6 + k_) + k_ * 1.3, p2_ = s_ * 61.0 + uTime * 3.1 + k_, y_ = uNeK.x + e_ * (0.68 * sin(p1_) + 0.32 * sin(p2_)), g_ = e_ * (17.7 * cos(p1_) + 19.5 * cos(p2_)) / uNeS, d_ = abs(p_.y - y_) / sqrt(1.0 + g_ * g_) / max(uNeK.z, fy_ * 1.2);
      ne_ = max(ne_, mix(uNeA, uNeB, k_) * (exp(-d_ * d_) + 0.06 * exp(-d_ * 0.7)) * min(1.0, uNeK.z * 1.6 / fy_)); }`,
  // 圆点：一格一颗，大小与亮起的先后各不相同，像鲸鲨的斑
  dots: `vec2 q_ = neUV(p_, n_) / uNeS, i_ = floor(q_), r_ = vec2(neH(i_), neH(i_ + 17.3)); float d_ = length(q_ - i_ - 0.5 - (r_ - 0.5) * 0.42), sz_ = 0.1 + 0.2 * r_.x * r_.x, fw_ = max(fwidth(q_.x) + fwidth(q_.y), 0.02), on_ = neB(r_.y);
    ne_ = mix(uNeA, uNeB, step(0.62, r_.y)) * ((1.0 - smoothstep(sz_ - fw_, sz_ + fw_, d_)) * min(1.0, sz_ * 3.0 / fw_) + 0.16 * exp(-d_ * d_ * 14.0)) * (0.35 + 0.9 * on_ * on_);`,
  // 城市灯：街区里一粒粒灯明灭（圆点、错开格心），大街只亮其中几段、细细的、有车流淌过去。整张网格都描出来就成了格子桌布；离得远化成一片暖雾
  city: `vec2 u_ = neUV(p_, n_) / uNeS, q_ = u_ * 7.0, i_ = floor(q_); float fw_ = max(fwidth(q_.x) + fwidth(q_.y), 0.03), dn_ = smoothstep(0.47, 0.72, texture2D(uTile, u_ * 0.043).r + 0.25 * texture2D(uTile, u_ * 0.19).r - 0.1), r_ = neH(i_), t_ = neH(i_ + 5.7); float w_ = length(q_ - i_ - 0.5 - (vec2(neH(i_ + 9.1), neH(i_ + 3.3)) - 0.5) * 0.62);
    float sz_ = 0.07 + 0.09 * neH(i_ + 2.1), win_ = step(1.0 - 0.46 * dn_, r_) * (0.6 + 1.9 * neH(i_ + 7.7)) * ((1.0 - smoothstep(sz_, sz_ + fw_, w_)) * min(1.0, sz_ * 5.0 / fw_) + 0.1 * exp(-w_ * w_ * 9.0)), far_ = smoothstep(0.3, 1.1, fw_);
    vec2 n0_ = floor(u_ + 0.5), k0_ = floor(u_); float h0_ = neH(vec2(n0_.x, k0_.y) + 3.1), h1_ = neH(vec2(k0_.x, n0_.y) + 8.7), aa_ = fw_ * 0.15 + 0.004, lw_ = min(1.0, 0.03 / aa_);
    vec2 st_ = step(vec2(0.64), vec2(h0_, h1_)) * (1.0 - smoothstep(vec2(0.007), vec2(0.007 + aa_), abs(u_ - n0_))) * lw_ * (0.22 + 0.9 * pow(0.5 + 0.5 * sin(u_.yx * vec2(8.0, -8.0) - uTime * 1.7 + vec2(h0_, h1_) * 40.0), vec2(8.0)));
    ne_ = mix(uNeA, uNeB, step(0.76, t_)) * mix(win_, 0.16 * dn_ * dn_, far_) * (0.4 + 0.9 * neB(t_)) + uNeA * max(st_.x, st_.y) * dn_ * (1.0 - 0.6 * far_);`,
  // 脉络：沿贴图的裂隙亮，一波一波从头推到尾
  veins: `float w_ = 0.5 + 0.5 * sin(p_.z / uNeS * 6.283 - uTime * 1.6), v_ = pow(1.0 - gCk, 2.0); ne_ = mix(uNeA, uNeB, w_) * v_ * (0.25 + 0.9 * neB(0.2 + 0.5 * w_) * w_);`,
};
/** 放进 emissive 那一段。昼夜各一个倍率：白天要三倍亮才看得见 */
export const neonGlsl = (o: Neon) => `if (uNe > 0.001 && (${o.mask ?? 'vM.z'}) > 0.001) { vec3 p_ = vOp / vec3(1.0, uNeP, 1.0), n_ = normalize(vOn), ne_ = vec3(0.0); ${BODY[o.kind]} totalEmissiveRadiance += ne_ * uNe * (${o.mask ?? 'vM.z'}) * mix(2.6, 1.0, uNight); }`;
