// 鱼的皮：每种脾气一套颜色与花纹骨架，每种又有四档花色（常见、少见、稀有、星辰）。同一个模型，在着色器里按「沿身长、自背到腹」现画。
// 没揭晓时整条是深海蓝的剪影，花色从头往尾一截一截亮出来，也在这儿。发怒时在自己的颜色上烧起来，不是都变成同一个红。
import * as THREE from 'three';
import { TAU, clamp, lerp } from '../src/core/math';
import type { FishLook } from '../src/core/types';
import type { C3 } from '../ride/splash';
import type { Coat, Temper } from './api';

/** 烘进贴图里的底色：现画的时候拿它把明暗、嘴线、鳃缝那些细节除出来 */
type Four = [C3, C3, C3, C3];
const BASE: Record<'mahi' | 'mako', Four> = {
  mahi: [[0, 0.52, 0.3], [0.95, 0.86, 0.02], [1, 0.55, 0.02], [0.1, 0.03, 0.85]],
  mako: [[0.72, 0.03, 0.08], [1, 0.24, 0.05], [1, 0.95, 0.9], [1, 0.24, 0.05]], // 鲨鱼的鳍是硬的，跟身子一个底色
};
const cols = (b: Four) => ({ back: b[0], side: b[1], belly: b[2], fin: b[3] });
export const LOOK: Record<'mahi' | 'mako', Partial<FishLook>> = {
  mahi: { col: cols(BASE.mahi), pat: { kind: 'spots', scale: 18, amt: 0, col: [0, 0.1, 0.62] }, irid: 0.25, shine: 0.4 },
  mako: { col: { ...cols(BASE.mako), accent: [0.05, 0.9, 1] }, pat: { kind: 'eq', scale: 12, amt: 0.7, col: [1, 0.72, 0.05] }, irid: 0.15, shine: 0.4 },
};
/** 远海巨鲨的身板：不是把鲭鲨放大，是另一副骨架——肩背隆起、肚子厚、鳍又长又宽、眼睛小（眼小才显得身子大） */
export const BULK: Partial<FishLook> = { ...LOOK.mako, h: 0.214, w: 0.206, hump: 0.5, belly: 0.12, snout: 0.24, jaw: 0.16, eye: 0.78, tailSize: 1.24, pectoral: 1.32, dorsal: { shape: 'triangle', size: 1.42, at: 0.37 }, irid: 0.05, shine: 0.3, swim: { freq: 0.95, amp: 0.82 } };

interface Hues { back: C3; side: C3; belly: C3; fin: C3; /** 花纹色、发亮的花纹与鳍梢 */ ink: C3; lamp: C3; /** 烧起来的颜色、描边 */ hot: C3; edge: C3; /** 频谱条、星云的另一头 */ bar: C3; neb: C3; /** 花纹发光流动几成、身子里装着星空几成、轮廓上的星光几成 */ glow: C3 }
interface Skel extends Hues { /** 双条、虎斑、光点、宽带 */ pat: [number, number, number, number]; /** 细碎点子、频谱条、鳍多大、身子多粗、翻白时泛多少金 */ misc: [number, number, number, number, number]; /** 背到侧、侧到腹在哪儿过渡 */ cut: [number, number, number, number] }
/** 表里写的是平时看的颜色，着色器里要的是线性的 */
const hx = (n: number): C3 => [16, 8, 0].map((b) => { const v = ((n >> b) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as C3;
const NONE: Pick<Hues, 'bar' | 'neb' | 'glow'> = { bar: [1, 0.72, 0.05], neb: [0, 0, 0], glow: [0, 0, 0] }, FLOW: C3 = [1, 0, 0.35], STAR: C3 = [0.25, 1, 0.6], WHITE: C3 = [1, 1, 1];
/** 描边：比那个颜色亮一点、淡一点 */ const rim = (n: number, k = 0.75): C3 => hx(n).map((v) => 0.12 + k * v) as C3;
/** 星辰那一档：身子是一片深空，各自两种星云颜色；mark 是花纹与鳍梢的星光 */
const space = (a: number, b: number, mark: number): Partial<Hues> => ({ back: hx(0x070518), side: hx(0x0d0a2e), belly: hx(0x1b154a), fin: hx(0x0b0826), ink: hx(mark), lamp: hx(mark), bar: hx(b), neb: hx(a), hot: hx(b), edge: rim(a, 0.6), glow: STAR });
/** 头一套就是常见的样子，骨架（花纹种类、鳍、粗细）四档共用；后三套只换颜色，稀有的花纹自己发光、往尾巴上淌，星辰的身子里装着星空。图鉴里的图也照这张表（docs/wip/coats.md） */
const COAT: Record<Temper, [Skel, Partial<Skel>, Partial<Skel>, Partial<Skel>]> = {
  plain: [ // 愣头青：一身跳动的条，鳍撞色。红橙金 → 天青珊瑚 → 墨蓝身子上裂开几道火 → 珊瑚粉星云
    { ...NONE, back: BASE.mako[0], side: BASE.mako[1], belly: BASE.mako[2], fin: BASE.mako[3], ink: [1, 0.72, 0.05], lamp: [1, 0.62, 0.05], hot: [1, 0.12, 0.03], edge: [1, 1, 1], pat: [0, 0, 0, 0], misc: [0, 0.7, 1, 1, 1], cut: [0.2, 0.44, 0.58, 0.82] },
    { back: hx(0x0e8fd0), side: hx(0x19b5e8), belly: WHITE, fin: hx(0xff6a4d), ink: hx(0xff6a4d), lamp: hx(0xff6a4d), bar: hx(0xff8d6e), hot: hx(0x35d0ff) },
    { back: hx(0x0d2136), side: hx(0x14304a), belly: hx(0x4a708c), fin: hx(0xff6a1f), ink: hx(0xff8a1f), lamp: hx(0xff8a1f), bar: hx(0xff8a1f), hot: hx(0xff5a1f), edge: rim(0xff8a1f), glow: FLOW, misc: [0, 0, 1, 1, 1] },
    { ...space(0xff5d8f, 0xffb46b, 0xffe3c8), misc: [0, 0, 1, 1, 1] },
  ],
  double: [ // 回马枪：两道光从头通到尾，身子细、鳍高。品红配青 → 薄荷绿配深蓝条 → 墨蓝配电光青 → 紫星云里两道彗星尾巴
    { ...NONE, back: [0.72, 0, 0.42], side: [1, 0.0, 0.4], belly: [1, 0.62, 0.9], fin: [0.4, 0, 0.72], ink: [0.15, 0, 0.27], lamp: [0.02, 0.95, 1], hot: [1, 0.02, 0.6], edge: [0.6, 1.1, 1.25], pat: [1, 0, 0, 0], misc: [0, 0, 1.3, 0.92, 0.25], cut: [0.1, 0.24, 0.62, 0.84] },
    { back: hx(0x14a873), side: hx(0x1fc98b), belly: WHITE, fin: hx(0x1fc98b), ink: hx(0x5fe8b8), lamp: hx(0x123c8c), hot: hx(0x30ffb0), edge: [0.9, 1.1, 1.05] },
    { back: hx(0x0a1233), side: hx(0x101b4d), belly: hx(0x7f9fe0), fin: hx(0x101b4d), ink: hx(0x070c26), lamp: hx(0x19f0ff), hot: hx(0x19a0ff), edge: rim(0x19f0ff, 0.6), glow: FLOW },
    { ...space(0x8f5bff, 0x4fd8ff, 0xb4e6ff), ink: hx(0x0b0828) },
  ],
  feint: [ // 滑头：虎斑，深鳍亮梢。明黄黑 → 冰白配宝蓝 → 墨紫配发光的玫红 → 琥珀星云
    { ...NONE, back: [1, 0.6, 0], side: [1, 0.86, 0.01], belly: [1, 1, 0.82], fin: [0.05, 0.02, 0.05], ink: [0.018, 0.006, 0.03], lamp: [1, 0.78, 0], hot: [1, 0.5, 0.0], edge: [1.2, 1.05, 0.35], pat: [0, 1, 0, 0], misc: [0, 0, 1.1, 1, 0.3], cut: [0.16, 0.36, 0.66, 0.88] },
    { back: hx(0xd4e4f8), side: hx(0xf1f5fa), belly: WHITE, fin: hx(0x1c46cc), ink: hx(0x1c46cc), lamp: hx(0x2b5be0), hot: hx(0x4a8cff), edge: [0.75, 0.95, 1.3] },
    { back: hx(0x0e0a20), side: hx(0x1a1436), belly: hx(0x5a2a8c), fin: hx(0x08040f), ink: hx(0xff3fa4), lamp: hx(0xff3fa4), hot: hx(0xff3fa4), edge: rim(0xff3fa4), glow: FLOW },
    space(0xc8401a, 0xe08a2c, 0xffc44d), // 星云压成暗火：身子得是黑的，远远看着才不像常见那条黄老虎
  ],
  dive: [ // 潜水艇：满身圆点，又粗又短鳍。深靛青绿 → 莓红配奶黄 → 墨青配荧光绿 → 极光星云里一颗颗小行星
    { ...NONE, back: [0.02, 0.012, 0.13], side: [0.075, 0.03, 0.42], belly: [0.16, 0.6, 0.62], fin: [0.05, 0.015, 0.32], ink: [0.02, 0.01, 0.12], lamp: [0.06, 1, 0.52], hot: [0.04, 1, 0.5], edge: [0.2, 1.7, 1.05], pat: [0, 0, 1, 0], misc: [0, 0, 0.86, 1.12, 0.12], cut: [0.2, 0.5, 0.7, 0.9] },
    { back: hx(0x9c0f45), side: hx(0xc2185b), belly: hx(0xfff0d6), fin: hx(0xa8124c), ink: hx(0x5a0628), lamp: hx(0xffe39a), hot: hx(0xff3a70), edge: [1.2, 0.95, 0.9] },
    { back: hx(0x041c23), side: hx(0x062a33), belly: hx(0x1f7a78), fin: hx(0x062a33), ink: hx(0x02141a), lamp: hx(0x8cff3d), hot: hx(0x6cff3d), edge: rim(0x8cff3d, 0.65), glow: FLOW },
    space(0x3cf2b4, 0x3c8cff, 0xa8f0ff),
  ],
  high: [ // 跳高：背上一大片翠、金肚、细碎点子、蓝鳍。金黄蓝鳍 → 天蓝配橘红帆鳍 → 深蓝身子、烧起来的帆鳍 → 蓝粉银河
    { ...NONE, back: [0, 0.4, 0.2], side: [0.95, 0.8, 0.01], belly: [1, 0.6, 0.01], fin: [0, 0.17, 0.6], ink: [0.0, 0.3, 0.6], lamp: [0.2, 0.8, 1], hot: [0.25, 0.95, 0.6], edge: [0.8, 1.05, 0.8] /* 金光只许「能提了」用：描边是水光，不是金边 */, pat: [0, 0, 0, 0], misc: [1, 0, 1.12, 1, 0], cut: [0.2, 0.46, 0.62, 0.88] },
    { back: hx(0x1f9ee0), side: hx(0x4fd0f5), belly: WHITE, fin: hx(0xff5a36), ink: WHITE, lamp: hx(0xff7a4a), hot: hx(0x4fd0f5), edge: [0.95, 1.05, 1.15] },
    { back: hx(0x0b1840), side: hx(0x12265e), belly: hx(0xa8c8ff), fin: hx(0xff6a14), ink: hx(0x39e6ff), lamp: hx(0xffd23c), hot: hx(0xff8a1f), edge: rim(0x39e6ff, 0.55), glow: FLOW },
    space(0xff8cc8, 0x3c7cff, 0xe6f4ff), // 蓝的那一半垫在底下：满身都是海的颜色就看不见了
  ],
  skip: [ // 打水漂：宽带，低鳍。青柠紫带 → 橙配湖青带 → 墨紫配荧光黄绿带 → 紫星云里一道道极光
    { ...NONE, back: [0.34, 0, 0.72], side: [0.36, 1, 0.01], belly: [0.95, 1, 0.3], fin: [0.75, 0.0, 0.85], ink: [0.26, 0, 0.66], lamp: [1, 0.3, 0.95], hot: [0.55, 1, 0.05], edge: [0.85, 1.35, 0.25], pat: [0, 0, 0, 1], misc: [0, 0, 0.82, 0.94, 0.4], cut: [0.05, 0.16, 0.66, 0.9] },
    { back: hx(0x0e7f9c), side: hx(0xff9a2e), belly: hx(0xfff0d0), fin: hx(0x0e7f9c), ink: hx(0x0e9bb5), lamp: hx(0x2cc4dc), hot: hx(0xffa030), edge: [1.2, 1, 0.75] },
    { back: hx(0x160a2c), side: hx(0x251344), belly: hx(0x8a68c8), fin: hx(0x251344), ink: hx(0xc6ff2e), lamp: hx(0xc6ff2e), hot: hx(0xc6ff2e), edge: [0.42, 0.3, 0.85], glow: FLOW },
    space(0xb45cff, 0x6a3cff, 0xc8ff5c),
  ],
};
/** 远海巨鲨自己一套，不分脾气、不分档：墨黑的身子，骨白的肚皮咬着一排尖牙似的边，从眼后到腰上一道冰蓝的旧伤——全身就这一抹亮色 */
const HUGE: Skel = { ...NONE, back: hx(0x05060d), side: hx(0x161a34), belly: hx(0xb4bfd6), fin: hx(0x090a16), ink: hx(0x8f93b0), lamp: hx(0x86efff), hot: hx(0x3fb8ff), edge: [0.42, 0.8, 1.05], glow: [1, 0, 0.2], pat: [0, 0, 0, 0], misc: [0, 0, 1, 1.03, 0], cut: [0.12, 0.42, 0.6, 0.8] };
/** 哪套皮：脾气，或者远海巨鲨自己那套 */
export type Hue = Temper | 'huge';
/** 各种脾气、各档花色的代表色（线性）：揭晓的光、尾迹、界面都用它 */
export const COAT_HUE: Record<Temper, [C3, C3, C3, C3]> = {
  plain: [[1, 0.2, 0.05], hx(0x19b5e8), hx(0xff8a1f), hx(0xff5d8f)], double: [[1, 0.05, 0.6], hx(0x1fc98b), hx(0x19f0ff), hx(0x8f5bff)], feint: [[1, 0.78, 0.02], hx(0x2b5be0), hx(0xff3fa4), hx(0xffb04a)],
  dive: [[0.08, 1, 0.55], hx(0xe0246c), hx(0x8cff3d), hx(0x3cf2b4)], high: [[1, 0.8, 0.08], hx(0x4fd0f5), hx(0x39e6ff), hx(0xd08cff)], skip: [[0.5, 1, 0.08], hx(0xff9a2e), hx(0xc6ff2e), hx(0xb45cff)],
};
export const TINT: Temper[] = ['plain', 'double', 'feint', 'dive', 'high', 'skip'];
/** 远海巨鲨身上那抹冰蓝：爆点、尾迹、眼睛都用它。排在颜色表最后一格 */
export const ICE: C3 = [0.42, 0.92, 1];
/** 这一套花色在尾迹颜色表里排第几：0 是白的，没揭晓时用它 */
export const tintOf = (t: Temper, c: number) => 1 + TINT.indexOf(t) * 4 + c;
const flat = (c: Skel) => new Float32Array([...c.back, ...c.side, ...c.belly, ...c.fin, ...c.ink, ...c.lamp, ...c.hot, ...c.edge, ...c.neb, ...c.bar, ...c.glow, ...c.pat, ...c.misc, ...c.cut]), FLAT = Object.fromEntries(TINT.map((t) => { const [a, ...m] = COAT[t]; return [t, [flat(a), ...m.map((o) => flat({ ...a, ...o }))]]; })) as Record<Hue, Float32Array[]>, N = 46; FLAT.huge = [flat(HUGE)];
/** 各样东西在那一长串里从第几格起 */
const AT = { hot: 18, edge: 21, neb: 24, bar: 27, glow: 30, pat: 33, misc: 37, cut: 42 } as const;

const PARS = /* glsl */ `
uniform vec3 uPa[7], uP0[4], uHotB; uniform float uDp; uniform vec4 uBo; // 大家伙的：巨鲨自己的花纹几成、伤到第几段（0..2，慢慢长出来）、眼睛亮几成、伤口里的光跳得多急
uniform vec4 uPw, uPx, uPy, uPz, uVe, uVf, uVg; // uPw 四种花纹；uPx 细点、翻亮肚皮、烧、泛金；uPy 背侧腹分界；uPz 鳍大小、使劲时花纹亮、没劲时暗
// uVe 花色亮到身长的几成（1.5 以上是全亮了）、亮光走到的那一线、刚亮的那一截闪多亮、星点先亮几成；uVf 花纹流光、星空、轮廓星光、冷白鳞光；uVg 刚亮的那一截从哪儿起、鳞光走到哪儿、剪影的深浅、天暗下来时自己的光补亮几成
float gY = 0.0, gQ = 0.0, gR = 0.0; vec3 gE = vec3(0.0); vec4 gW = vec4(0.0); // 新伤的颜色与深浅、四周那圈暗（金身会把底色整个重算，伤口得留到最后再盖上去）
// 自背到腹、左还是右；花纹自己发的光（鱼皮那边后头会把 fEmit 整个重写，得另记一份）
float ph1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 dots_(vec2 u, float lo) { u.x += 0.5 * mod(floor(u.y), 2.0); vec2 i = floor(u), f = fract(u) - 0.5; float h = ph1(i), r = (0.2 + 0.24 * h) * step(lo, h), a = fwidth(u.x) * 0.8; return vec2(r > 0.0 ? 1.0 - smoothstep(r - a, r + a, length(f)) : 0.0, h); }
// 星点：每格最多一颗，有大有小，各闪各的；再远也不小于一个半像素。lo 越低星越多
float stars_(vec2 u, float lo) { vec2 i = floor(u), f = fract(u) - 0.5; float h = ph1(i), g = ph1(i + 17.3), r = max(0.08 + 0.13 * g * g, fwidth(u.x) * 1.15); f -= (vec2(g, ph1(i + 5.1)) - 0.5) * 0.45; return step(lo, h) * (1.0 - smoothstep(r * 0.25, r, length(f))) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.6 + 3.4 * g) + h * 40.0), 2.0)) * smoothstep(1.3, 0.5, fwidth(u.x)); }
// 一道口子：从 a 到 b，w 是中间最宽处，两头尖；小于 1 就在口子里
float cut_(vec2 p, vec2 a, vec2 b, float w) { vec2 d = b - a, e = p - a; float t = clamp(dot(e, d) / dot(d, d), 0.0, 1.0); return length(e - d * t) / (w * pow(4.0 * t * (1.0 - t) + 0.03, 0.55)); }
float slit_(float r) { float a = clamp(fwidth(r), 0.05, 0.7); return 1.0 - smoothstep(1.0 - a, 1.0 + a, r); }
float sky_(float s, float y, float q, float lo) { return stars_(vec2(s * 15.0 - uTime * 0.16, y * 4.2 + q * 7.0), lo) * 0.7 + stars_(vec2(s * 9.0 - uTime * 0.09 + 3.0, y * 2.6 + q * 5.0), lo) * 1.5; }`;
const PAINT = /* glsl */ `
{ const vec3 W_ = vec3(0.3, 0.55, 0.15);
  if (vFd.w < -0.5) { // 大家伙身上挂的零碎：藤壶、扎着的老鱼钩、拖着的断线；眼睛只管亮
    if (vFd.w > -1.5) { alb = mix(vec3(0.1, 0.1, 0.15), vec3(0.33, 0.35, 0.44), smoothstep(0.1, 0.75, vFd.z)) * (1.0 - 0.9 * step(0.97, vFd.z)); roughnessFactor = 0.8; fMetal = 0.0; } else if (vFd.w > -2.5) { alb = mix(vec3(0.1, 0.09, 0.11), vec3(0.62, 0.68, 0.76), vFd.z); roughnessFactor = 0.3; fMetal = 0.45; } else if (vFd.w > -3.5) { alb = mix(vec3(0.55, 0.62, 0.7), vec3(0.2, 0.22, 0.3), vFd.z); roughnessFactor = 0.7; fMetal = 0.0; } else { alb = mix(alb, dot(alb, W_) * vec3(0.25, 0.75, 0.9), uBo.x); gE = mix(uPa[5], vec3(1.0), 0.45) * uBo.z * 2.6; } }
  else if (vFade.z < -0.01) { float d_ = dot(alb, W_) / max(dot(uP0[3], W_), 0.02), v_ = -vFade.z - 0.05, t_ = smoothstep(0.5, 0.78, v_) * (1.0 - 0.96 * uVf.y) * (1.0 - uBo.x) /* 巨鲨的鳍一片墨黑，不镶亮边 */; alb = mix(uPa[3], uPa[5], t_) * clamp(0.4 + 0.6 * d_, 0.0, 1.3); if (uBo.x > 0.01) alb = mix(alb, uPa[4] * 0.55, uBo.x * smoothstep(0.62, 1.0, v_ + 0.35 * (texture2D(uFxT, vFd.xy * 0.9).r - 0.5))); alb *= 1.0 - 0.3 * uVf.y; gE = uPa[5] * (t_ * 0.55 * uVf.x + smoothstep(0.86, 1.0, v_) * 0.42 * uVf.y); if (uVf.y > 0.01) { vec4 m_ = texture2D(uFxT, vec2(v_ * 0.5, vFade.y * 1.3 - uTime * 0.02)); float h_ = smoothstep(0.42, 0.88, m_.g), k_ = smoothstep(0.5, 0.92, m_.r); gE += (uPa[6] * h_ * h_ * 0.6 + uHotB * k_ * k_ * 0.45 + stars_(vec2(vFade.y * 26.0, v_ * 5.0), 0.5) * 1.6) * uVf.y; } } // 鳍：根上一个色，梢上一个色
  else if (vFade.z > 0.5) {
    float s_ = vFade.y, q_ = fract(vFd.y / uNe.w), y_ = 2.0 * min(q_, 1.0 - q_), a_ = clamp(fwidth(y_), 0.004, 0.2), pl_ = 0.0, pi_ = 0.0, in_ = smoothstep(0.07, 0.16, s_) * (1.0 - smoothstep(0.93, 0.99, s_)), sp_ = 1.0 - 0.8 * uVf.y; gY = y_; gQ = step(0.5, q_);
    vec3 g_ = mix(mix(uP0[0], uP0[1], smoothstep(0.2, 0.44, y_)), uP0[2], smoothstep(0.58, 0.82, y_)), c_ = mix(mix(uPa[0], uPa[1], smoothstep(uPy.x, uPy.y, y_)), uPa[2], smoothstep(uPy.z, uPy.w, y_)); float d_ = clamp(dot(alb, W_) / max(dot(g_, W_), 0.03), 0.0, 1.25);
    if (uPw.x > 0.01) { float w_ = 0.055, l_ = min(abs(y_ - 0.24), abs(y_ - 0.5)), m_ = 1.0 - smoothstep(w_ - a_, w_ + a_, l_), k_ = 1.0 - smoothstep(0.17 - a_, 0.19 + a_, abs(y_ - 0.37)); c_ = mix(c_, uPa[4], k_ * uPw.x * in_ * 0.92); c_ = mix(c_, uPa[5], m_ * uPw.x * in_ * sp_); pl_ += m_ * uPw.x * in_; }
    if (uPw.y > 0.01) { float x_ = s_ * 8.6 + 0.3 * sin(y_ * 7.0 + 1.0) - y_ * 0.5, i_ = floor(x_), t_ = abs(fract(x_) - 0.5) * 2.0, l_ = mod(i_, 2.0) < 0.5 ? 0.92 : 0.6, w_ = 0.66 * (1.0 - pow(clamp(y_ / l_, 0.0, 1.0), 1.6)), b_ = fwidth(s_) * 14.0, m_ = (1.0 - smoothstep(w_ - b_, w_ + b_, t_)) * step(y_, l_) * uPw.y * smoothstep(0.1, 0.17, s_); c_ = mix(c_, uPa[4], m_ * sp_); pi_ += m_; }
    if (uPw.z > 0.01) { vec2 o_ = dots_(vec2(s_ * 15.0, y_ * 4.6), 0.3); float l_ = 1.0 - smoothstep(0.02, 0.03 + a_, abs(y_ - 0.62)), m_ = max(o_.x * step(y_, 0.62), l_ * 0.8) * in_ * uPw.z; c_ = mix(c_, uPa[5], m_ * sp_); pl_ += m_ * (1.0 - uVf.y); if (uVf.y > 0.01) gE += o_.x * step(y_, 0.62) * in_ * uVf.y * mix(mix(uPa[6], vec3(1.0, 0.3, 0.42), step(0.55, o_.y)), vec3(1.0, 0.62, 0.22), step(0.8, o_.y)) * (0.85 - 0.5 * smoothstep(0.2, 0.7, fract(y_ * 4.6))); } // 星辰的圆点是一颗颗颜色不同的小行星
    if (uPw.w > 0.01) { float x_ = s_ * 4.4 + y_ * 0.75, b_ = fwidth(s_) * 6.0, t_ = abs(fract(x_) - 0.5), m_ = (1.0 - smoothstep(0.2 - b_, 0.2 + b_, t_)) * (1.0 - smoothstep(0.62, 0.72, y_)) * uPw.w * smoothstep(0.14, 0.2, s_); c_ = mix(c_, uPa[4], m_ * sp_); pi_ += m_; }
    if (uPx.x > 0.01) { float m_ = dots_(vec2(s_ * 24.0, y_ * 7.0), 0.55).x * (1.0 - smoothstep(0.4, 0.5, y_)) * uPx.x * in_; m_ *= 1.0 - 0.55 * uVf.y; c_ = mix(c_, uPa[4], m_ * 0.8); pi_ += m_; }
    if (uBo.x > 0.01) { // 远海巨鲨：背黑肚白，中间咬着一排尖牙；一道冰蓝的旧伤从眼后劈到腰上；两边的老疤各不一样
      float x_ = s_ * 11.0 + 0.6 * sin(s_ * 17.0 + gQ * 2.0), t_ = abs(fract(x_) - 0.5) * 2.0, z_ = 0.61 + 0.16 * t_ * (0.7 + 0.3 * sin(floor(x_) * 2.1)) + 0.1 * smoothstep(0.55, 0.8, s_) - 0.12 * smoothstep(0.2, 0.06, s_), w_ = smoothstep(z_ - a_, z_ + a_, y_), n_ = texture2D(uFxT, vec2(s_ * 1.7, y_ * 0.5 + gQ * 0.4)).g;
      c_ = mix(mix(uPa[0], uPa[1], smoothstep(0.08, 0.5, y_ + 0.3 * (n_ - 0.5))), uPa[2], w_); vec2 p_ = vec2(s_, y_ * 0.31); float o_ = gQ < 0.5 ? min(min(cut_(p_, vec2(0.33, 0.052), vec2(0.425, 0.142), 0.0085), cut_(p_, vec2(0.36, 0.045), vec2(0.458, 0.137), 0.0095)), cut_(p_, vec2(0.392, 0.042), vec2(0.484, 0.125), 0.008)) : min(min(cut_(p_, vec2(0.36, 0.118), vec2(0.52, 0.06), 0.0085), cut_(p_, vec2(0.56, 0.06), vec2(0.645, 0.135), 0.0075)), cut_(p_, vec2(0.565, 0.13), vec2(0.65, 0.066), 0.007));
      if (gQ < 0.5) { vec2 e_ = p_ - vec2(0.6, 0.1); float r_ = length(e_ * vec2(1.0, 0.85)), h_ = atan(e_.y, e_.x); o_ = min(o_, max(abs(r_ - 0.044) / 0.008, abs(fract(h_ * 2.07) - 0.5) / 0.3)); } c_ = mix(c_, uPa[4], slit_(o_) * (0.75 + 0.5 * n_)); // 三道爪印、一圈牙印；另一边一道长疤、一个叉
      float q0_ = smoothstep(0.1, 0.62, s_), k_ = 0.335 + 0.11 * q0_ + 0.045 * (abs(fract(s_ * 6.5 + 0.2) - 0.5) * 2.0 - 0.5) * smoothstep(0.1, 0.2, s_), h_ = 0.05 * (1.0 - smoothstep(0.3, 0.66, s_)) * smoothstep(0.1, 0.16, s_) + 0.004, m_ = (1.0 - smoothstep(h_ - a_, h_ + a_, abs(y_ - k_))) * step(0.1, s_) * step(s_, 0.66); c_ = mix(c_, uPa[5], m_); pl_ += m_; }
    if (uBo.y > 0.01) { // 这一架打出来的伤：一段比一段多，翻着肉色，最后一段里头一跳一跳地亮；断了线再钓上来还在
      vec2 p_ = vec2(s_, y_ * 0.31); float n_ = texture2D(uFxT, vec2(s_ * 4.3, y_ * 1.4 + gQ * 0.3)).r - 0.5, k1_ = clamp(uBo.y, 0.0, 1.0), k2_ = clamp(uBo.y - 1.0, 0.0, 1.0); p_ += vec2(0.006, 0.009) * n_;
      float r_ = (gQ < 0.5 ? min(cut_(p_, vec2(0.5, 0.05), vec2(0.6, 0.155), 0.0125), cut_(p_, vec2(0.455, 0.045), vec2(0.548, 0.15), 0.011)) : min(cut_(p_, vec2(0.27, 0.15), vec2(0.4, 0.048), 0.0125), cut_(p_, vec2(0.325, 0.155), vec2(0.44, 0.06), 0.011))) / max(k1_, 0.05); if (k2_ > 0.01) r_ = min(r_, min(min(cut_(p_, vec2(0.2, 0.06), vec2(0.3, 0.165), 0.0135), cut_(p_, vec2(0.62, 0.155), vec2(0.745, 0.06), 0.012)), cut_(p_, vec2(0.34, 0.165), vec2(0.49, 0.1), 0.012)) / max(k2_, 0.05)); r_ *= mix(0.66, 1.0, uBo.x); /* 大金身上花，伤口得宽些才看得见 */
      float m_ = slit_(r_), e_ = 1.0 - smoothstep(1.0, 2.1, r_), b_ = 0.62 + 0.38 * sin(uTime * (2.2 + 5.0 * uBo.w) + s_ * 9.0); gR = e_; gW = vec4(mix(vec3(0.62, 0.06, 0.17), vec3(1.0, 0.62, 0.58), 1.0 - smoothstep(0.1, 0.85, r_)) * (1.15 + 0.55 * k2_ * b_), m_); }
    if (uVf.x > 0.01 && uBo.x < 0.01 && uPw.x + uPw.y + uPw.z + uPw.w + uPx.x < 0.01) { float m_ = smoothstep(0.68, 0.84, texture2D(uFxT, vec2(s_ * 0.62 + 0.1, y_ * 0.3 + gQ * 0.37)).r) * in_ * (1.0 - smoothstep(0.62, 0.74, y_)); c_ = mix(c_, uPa[5], m_); pl_ += m_; } // 身上没别的花纹的：裂开几道火
    if (uVf.x > 0.01) { float r_ = pow(0.5 + 0.5 * sin(s_ * 10.0 - uTime * 5.2 + y_ * 2.4), 2.5); gE += (uPa[5] * pl_ + uPa[4] * pi_) * uVf.x * (0.06 + 0.9 * r_); } // 稀有：花纹自己发光，一股一股从头淌到尾
    if (uVf.y > 0.01) { // 星辰：两层星云慢慢淌，上头撒星，花纹是连起来的光
      vec2 u_ = vec2(s_ * 0.62, y_ * 0.3 + gQ * 0.41); vec4 m_ = texture2D(uFxT, u_ + vec2(uTime * -0.013, 0.0)), n_ = texture2D(uFxT, u_ * 2.1 + vec2(uTime * -0.027, 0.3)); float h_ = smoothstep(0.4, 0.88, m_.g * 0.62 + n_.g * 0.4), k_ = smoothstep(0.5, 0.93, n_.g * 0.6 + (1.0 - m_.g) * 0.5), r_ = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(s_ * 8.0 - uTime * 2.6), 2.0);
      gE += uVf.y * ((uPa[6] * h_ * h_ * 0.74 + uHotB * k_ * k_ * 0.6) * (0.5 + 0.5 * in_) + (uPa[5] * pl_ + uPa[4] * pi_) * (r_ * 0.5 - 0.06) + vec3(0.9, 0.96, 1.0) * sky_(s_, y_, gQ, 0.42) * 2.6 * smoothstep(0.03, 0.1, s_)); }
    float be_ = smoothstep(uPy.z - 0.08, uPy.w - 0.1, y_) * uPx.y * (1.0 - 0.8 * uVf.y); c_ = mix(c_, vec3(1.0, 0.97, 0.9), be_ * 0.75); alb = c_ * mix(d_, 1.0, be_ * 0.5); } }
`;
const BURN = /* glsl */ `{ float r_ = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0); vec3 d_ = uSunCol * 0.2 + uSkyAmb * 0.6; outgoingLight = outgoingLight * (1.0 - (isFin ? 0.88 : 0.62) * uVf.y) + gE * (0.45 + 0.75 * (1.0 - r_)) * (1.0 - 0.5 * uPz.z) * (1.0 + uVg.w); if (uBo.x > 0.0) outgoingLight *= 1.0 - 0.6 * uBo.x * smoothstep(0.3, 0.8, r_) * (1.0 - smoothstep(0.1, 0.4, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)))); if (gR > 0.0) outgoingLight = mix(outgoingLight * (1.0 - 0.82 * gR), gW.rgb * d_ * 1.5, gW.a); /* 巨鲨的黑要压得住：侧着看不许被天光刷成灰白 */ /* 星辰的底子要黑，星云和星点才显 */
  if (uPx.z + uPx.w + uPz.z > 0.0) { float l_ = dot(outgoingLight, vec3(0.3, 0.5, 0.2)), f_ = pow(0.5 + 0.5 * sin(vFade.y * 13.0 - uTime * 19.0 + 2.0 * sin(vFade.y * 5.0 + uTime * 6.0)), 2.0);
    outgoingLight = mix(outgoingLight, (outgoingLight * 0.24 + l_ * vec3(0.42, 0.52, 0.66)), uPz.z * 0.85); outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.02, 0.8, 0.2), uPx.w); outgoingLight = mix(outgoingLight, uHotB * (0.02 + 1.35 * l_), uPx.z * 0.38) * (1.0 + 0.3 * uPx.z) + uHotB * uPx.z * (f_ * (0.06 + 0.75 * l_) + 0.75 * r_ * r_ * (0.4 + 0.6 * f_)); } // 花纹还在，亮的地方更亮，一道道火从头窜到尾，轮廓上烧得最凶
  if (uVf.z > 0.01) outgoingLight += uVf.z * mix(vec3(0.6, 0.85, 1.0), uPa[5], 0.45) * d_ * pow(r_, 2.2) * (isFin ? 0.3 : 1.0) * (0.55 + 1.5 * pow(0.5 + 0.5 * sin(vFade.y * 19.0 - uTime * 3.4), 6.0)); // 轮廓上的星光
  if (uVe.x < 1.5) { // 还没揭晓：深海蓝的剪影，只看得出身形、哪边是背哪边是肚；累了歪过来，肚皮就一点点泛白；亮光从头往尾走，走过的地方露出真花色
    float s_ = vFade.y + 0.02 * sin(gY * 11.0 + uTime * 3.0), k_ = smoothstep(uVe.x - 0.035, uVe.x + 0.015, s_), u_ = (vec4(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), 0.0) * viewMatrix).y; vec3 c_ = d_ * uVg.z * (mix(vec3(0.004, 0.022, 0.075), vec3(0.014, 0.075, 0.18), smoothstep(-0.3, 1.0, u_)) + vec3(0.02, 0.1, 0.17) * smoothstep(0.58, 0.86, gY) + vec3(0.06, 0.3, 0.44) * pow(r_, 2.6) * (isFin ? 0.25 : 1.0) + vec3(0.34, 0.6, 0.68) * uPx.y * (isFin ? 0.0 : smoothstep(uPy.z - 0.12, uPy.w - 0.08, gY)));
    if (uVe.w > 0.01) c_ += vec3(0.86, 0.95, 1.0) * sky_(s_, gY, gQ, 1.0 - 0.6 * uVe.w) * 3.2 * (1.0 + uVg.w) * (isFin ? 0.0 : 1.0); // 星点先在黑里一颗颗亮
    if (uVf.w > 0.01) { float g_ = exp(-pow((s_ - uVg.y) / 0.085, 2.0)); c_ += uVf.w * g_ * d_ * vec3(0.75, 0.95, 1.1) * (0.5 + 2.4 * smoothstep(0.35, 0.9, fTl.a)); } // 冷白的鳞光，一闪而过
    outgoingLight = mix(outgoingLight * (1.0 + 0.7 * uVe.z * step(uVg.x, s_)) + uPa[5] * d_ * uVe.z * (0.05 + 0.5 * r_ * r_) * step(uVg.x, s_), c_, k_) + mix(vec3(0.85, 0.97, 1.0), uPa[5], 0.5) * uVe.y * 1.7 * exp(-pow((s_ - uVe.x + 0.012) / 0.024, 2.0)) * (isFin ? 0.4 : 1.0); }
  else if (uVe.z > 0.0) outgoingLight = outgoingLight * (1.0 + 0.25 * uVe.z) + uPa[5] * d_ * uVe.z * 0.7 * r_ * r_; // 刚亮全的余光
  if (uDp > 0.0) outgoingLight = mix(outgoingLight, d_ * (vec3(0.003, 0.026, 0.06) + vec3(0.01, 0.05, 0.08) * r_), min(1.0, uDp * (isFin ? 2.4 : 1.15))); if (vFd.w < -3.5) outgoingLight += mix(uPa[5], vec3(1.0), 0.45) * uBo.z * 1.4 * d_; } // 潜在深处：什么颜色都给海水吃掉，只剩一条深蓝的身子；鳍颜色艳，先暗下去
 outgoingLight = rideWet(`;

/** 一条鱼身上的皮。cur 是此刻的颜色，慢慢变到该有的那套 */
export class Hide {
  readonly cur = new Float32Array(N); readonly edge = new THREE.Vector3(1, 1, 1); readonly hot = new THREE.Vector3(1, 0.12, 0.03); private pa = Array.from({ length: 7 }, () => new THREE.Vector3()); private pw = new THREE.Vector4(); private px = new THREE.Vector4(); private py = new THREE.Vector4(); private pz = new THREE.Vector4(1, 0, 0, 0); private ve = new THREE.Vector4(0, 0, 0, 0); private vf = new THREE.Vector4(); private vg = new THREE.Vector4(); private set = false; private lum = 0; private lamp = 0; private dull = 0; private g0 = new THREE.Vector3(); protected spot = 0; private bo = new THREE.Vector4();
  /** ne、neC 为频谱条那组参数（第三格是浓淡）与颜色，glow 为它发的光（第四格是亮度） */
  constructor(m: THREE.Material, line: THREE.Mesh | null, kind: 'mahi' | 'mako', private ne: THREE.Vector4 | null, private neC: THREE.Vector4 | null, private glow: THREE.Vector4 | null) {
    this.lum = kind === 'mako' ? (glow?.w ?? 0) : 0; if (glow) { this.g0.set(glow.x, glow.y, glow.z); this.spot = glow.w; }
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), u = { uPa: { value: this.pa }, uP0: { value: BASE[kind].map((c) => new THREE.Vector3(...c)) }, uHotB: { value: this.hot }, uPw: { value: this.pw }, uPx: { value: this.px }, uPy: { value: this.py }, uPz: { value: this.pz }, uVe: { value: this.ve }, uVf: { value: this.vf }, uVg: { value: this.vg }, uDp: this.dp, uBo: { value: this.bo } }, FIN = 'p = aB.xyz + d * vec3(1.0, 1.0, 1.0);', big = (v: string) => swap(v, FIN, 'p = aB.xyz + d * uPz.x;'), tell = 'aD.x + aD.y > 1e-5 ? 1.0 : 0.0'; /* 告诉片元这一点是不是鳍、在鳍上多靠外 */ m.customProgramCacheKey = () => key + '|hide';
    m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, u); s.vertexShader = 'uniform vec4 uPz;\n' + big(swap(s.vertexShader, tell, 'aD.x + aD.y > 1e-5 ? 1.0 : aA.y > 0.5 && aA.y < 2.5 ? -0.05 - aA.z : 0.0')); s.fragmentShader = swap(swap(swap(s.fragmentShader, 'void main() {', PARS + '\nvoid main() {'), 'if (uBig.x > 0.0 && !isFin', PAINT + 'if (uBig.x > 0.0 && !isFin'), 'outgoingLight = rideWet(', BURN); };
    if (line) { const q = line.material as THREE.ShaderMaterial; q.uniforms.uPz = u.uPz; q.vertexShader = 'uniform vec4 uPz;\n' + big(q.vertexShader); }
  }
  /** 这会儿是哪种脾气、哪档花色；看不见的时候直接换，看得见就两秒里渐变过去 */
  step(t: Hue, c: number, dt: number, now: boolean) { this.wear((FLAT[t][c as Coat] ?? FLAT[t][0])!, c, dt, now); }
  /** 换上这一长串颜色（次序见 AT）。表外的鱼自己带颜色表来，见 fish-stock.ts */
  protected wear(b: Float32Array, c: number, dt: number, now: boolean) {
    const a = this.cur, e = this.set && !now ? 1 - Math.exp(-1.4 * dt) : 1; for (let i = 0; i < N; i++) a[i]! += (b[i]! - a[i]!) * e; this.set = true; for (let i = 0; i < 6; i++) this.pa[i]!.fromArray(a, i * 3); this.pa[6]!.fromArray(a, AT.neb); this.hot.fromArray(a, AT.hot); this.edge.fromArray(a, AT.edge); this.pw.fromArray(a, AT.pat); this.px.x = a[AT.misc]!; this.vf.x = a[AT.glow]!; this.vf.y = a[AT.glow + 1]!; this.vf.z = a[AT.glow + 2]!;
    const bar = a[AT.misc + 1]!, lit = 1 + 0.6 * this.lamp - 0.85 * this.dull * (1 - 0.6 * Math.max(this.vf.x, this.vf.y)); if (this.ne) this.ne.z = bar * lit; if (this.neC) { this.neC.x = a[AT.bar]!; this.neC.y = a[AT.bar + 1]!; this.neC.z = a[AT.bar + 2]!; } if (this.glow) { if (this.lum) this.glow.w = ((this.lum * bar) / 0.7) * lit * (1 + 0.25 * this.vf.x); else this.glow.w = this.spot * (1 - 0.8 * this.vf.y - 0.45 * this.vf.x) * (c ? 1 - 0.75 * this.pw.w : 1); const g = c ? this.pa[this.lum ? 5 : 4]! : this.g0; this.glow.x = g.x; this.glow.y = g.y; this.glow.z = g.z; } this.pz.x = a[AT.misc + 2]!; this.py.fromArray(a, AT.cut);
  }
  /** 大家伙：own 是不是巨鲨自己那身花纹，hurt 伤到第几段，eye 眼睛亮几成，wild 伤口里的光跳得多急 */
  brute(own: number, hurt: number, eye: number, wild: number) { this.bo.set(own, hurt, eye, wild); }
  /** 天暗下来几成：身上自己发的光补回去，暗里只有它亮着 */ set dusk(k: number) { this.vg.w = k; }
  /** 潜得多深几成：颜色一点点被海水吃掉 */ private dp = { value: 0 }; set deep(k: number) { this.dp.value = k; }
  /** 身子多粗 */ get fat() { return this.cur[AT.misc + 3] || 1; }
  /** 肚皮亮几成、烧几成、泛金几成；使着劲时花纹亮几成、没劲时暗几成 */
  mood(belly: number, burn: number, gild: number, lamp = 0, dull = 0) { this.pz.y = this.lamp = lamp; this.pz.z = this.dull = dull * (1 - 0.7 * Math.max(this.vf.x, this.vf.y)); this.px.y = belly; this.px.z = burn * (1 - 0.7 * this.vf.y); /* 星辰冲起来身子也还是黑的，只烧轮廓 */ this.px.w = gild * (this.cur[AT.misc + 4] ?? 1); }
  /** 花色亮到身长的几成（1.5 以上是全亮了）、亮光那一线多亮、刚亮的那一截（从 lo 起）闪多亮、星点先亮几成、鳞光多亮走到哪儿；dark 剪影多深：水里隔着一层蓝，得更黑才看得清身形 */
  veil(front: number, line: number, flash: number, lo: number, stars: number, glint: number, at: number, dark = 1) { this.ve.set(front, line, flash, stars); this.vf.w = glint; this.vg.x = lo; this.vg.y = at; this.vg.z = dark; }
}
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) console.warn('鱼皮接不上了，那边改过这一句：' + a); return s.replace(a, () => b); };


// ───── 大家伙身上的东西 ─────
type P3 = [number, number, number];
/** 给大家伙的模型加料：背鳍和尾鳍咬掉几块；身上长几簇藤壶、扎着几把老鱼钩、拖着半截断线；眼睛认出来好单独点亮。全并进同一份网格，还是一次画完。长在哪儿按「沿身长、自背到腹、左右」找身上最近的一点，跟着身子一起弯
 * 顶点里 aD.w 记它是什么：-1 藤壶、-2 铁钩、-3 断线、-4 眼睛；aD.z 藤壶是自下而上几成、钩子是亮面、断线是离根多远 */
export function brute(g: THREE.BufferGeometry, own: boolean): THREE.BufferGeometry {
  const arr = (n: string) => Array.from(g.getAttribute(n).array as Float32Array), p = arr('position'), n = arr('normal'), uv = arr('uv'), a = arr('aA'), b = arr('aB'), d = arr('aD'), m = g.getAttribute('aM').array, ix = Array.from(g.index!.array), N = p.length / 3; let K = 1; for (let i = 0; i < N; i++) { if (a[i * 4 + 1] === 0) K = Math.max(K, d[i * 4 + 1]!); if (m[i * 4] === 2) d[i * 4 + 3] = -4; }
  const bite = (i: number, k: number) => { for (let j = 0; j < 3; j++) p[i * 3 + j] = b[i * 4 + j]! + (p[i * 3 + j]! - b[i * 4 + j]!) * k; }, DORS: Record<number, number> = { 3: 0.9, 4: 0.62, 5: 0.74, 6: 1.04, 8: 0.94, 9: 0.6, 10: 0.86 }, TAIL: Record<number, number> = { 5: 0.92, 6: 0.72, 7: 0.68, 8: 0.86, 37: 0.8, 38: 0.74 };
  if (own) for (let i = 0; i < N; i++) { if (a[i * 4 + 1] !== 1) continue; const s = b[i * 4 + 2]! + 0.5, u = d[i * 4]! / 2; if (s > 0.74) { const k = TAIL[Math.round(u * 44)]; if (k) bite(i, k); } else if (p[i * 3 + 1]! > 0 && s < 0.6) { const k = DORS[Math.round(u * 14)]; if (k) bite(i, k); } }
  /** 身上离 (s, y, 左右) 最近的那一点：位置、朝外的方向、贴图上的一格 */
  const spot = (s: number, y: number, sd: number) => { let o = 0, best = 9; for (let i = 0; i < N; i++) { if (a[i * 4 + 1] !== 0 || d[i * 4]! + d[i * 4 + 1]! < 1e-5 || p[i * 3]! * sd < 0) continue; const v = d[i * 4 + 1]! / K, e = Math.hypot(a[i * 4]! - s, (2 * Math.min(v, 1 - v) - y) * 0.31); if (e < best) { best = e; o = i; } } return o; };
  const vert = (q: P3, k: P3, s: number, kind: number, z: number, i0: number, ty = 0, fx = 0, sway: P3 = [0, 0, 0]) => { p.push(...q); n.push(...k); uv.push(uv[i0 * 2]!, uv[i0 * 2 + 1]!); a.push(s, ty, fx, i0 % 6); b.push(...sway, 0); d.push(0, 0, z, kind); return p.length / 3 - 1; };
  const cross = (x: P3, y: P3): P3 => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], unit = (x: P3): P3 => { const l = Math.hypot(...x) || 1; return [x[0] / l, x[1] / l, x[2] / l]; }, mad = (x: P3, y: P3, k: number): P3 => [x[0] + y[0] * k, x[1] + y[1] * k, x[2] + y[2] * k];
  /** 沿一串点拉一根管 */
  const tube = (path: P3[], r: (t: number) => number, sides: number, put: (q: P3, k: P3, t: number, h: number) => number) => { let up: P3 = [0.13, 0.9, 0.2], was = 0; const L = path.length - 1; path.forEach((c, i) => { const f = unit(mad(path[Math.min(L, i + 1)]!, path[Math.max(0, i - 1)]!, -1)), x = unit(cross(up, f)), y = cross(f, x), at = p.length / 3; up = y; for (let j = 0; j <= sides; j++) { const w = (j / sides) * TAU, k: P3 = [x[0] * Math.cos(w) + y[0] * Math.sin(w), x[1] * Math.cos(w) + y[1] * Math.sin(w), x[2] * Math.cos(w) + y[2] * Math.sin(w)]; put(mad(c, k, r(i / L)), k, i / L, 0.5 + 0.5 * k[1]); } if (i) for (let j = 0; j < sides; j++) ix.push(was + j, at + j, at + j + 1, was + j, at + j + 1, was + j + 1); was = at; }); };
  const P = (i: number): P3 => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!], Q = (i: number): P3 => [n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!]; let h = 7; const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) rnd();
  if (own) for (const [s, y, sd, c, w] of [[0.1, 0.12, 1, 7, 0.03], [0.17, 0.2, -1, 6, 0.035], [0.29, 0.52, 1, 8, 0.045], [0.31, 0.1, -1, 5, 0.03], [0.52, 0.12, 1, 6, 0.04], [0.47, 0.6, -1, 7, 0.045], [0.7, 0.3, -1, 4, 0.03], [0.68, 0.4, 1, 4, 0.03]] as const) for (let i = 0; i < c; i++) { // 藤壶：一簇大的挨着小的，顶上一个黑窟窿
    const o = spot(clamp(s + (rnd() - 0.5) * 2 * w, 0.03, 0.76), clamp(y + (rnd() - 0.5) * 6 * w), sd), k = Q(o), c0 = P(o), r = lerp(0.006, 0.0125, rnd() ** 1.6), s0 = a[o * 4]!; tube([mad(c0, k, -r * 0.3), mad(c0, k, r * 0.55), mad(c0, k, r * 1.05), mad(c0, k, r * 0.95)], (t) => r * [1.15, 0.86, 0.52, 0.02][Math.round(t * 3)]!, 6, (q, e, t) => vert(q, unit(mad(e, k, 0.5)), s0, -1, [0.05, 0.55, 0.9, 1][Math.round(t * 3)]!, o)); }
  for (const [s, y, sd, z, L, tilt] of own ? ([[0.15, 0.62, 1, 0.068, 0.34, 0.5], [0.33, 0.1, -1, 0.08, 0.3, -0.5], [0.57, 0.26, 1, 0.074, 0.22, 0.9], [0.24, 0.5, -1, 0.066, 0, 0.2]] as const) : ([[0.09, 0.66, 1, 0.045, 0.26, 0.4], [0.4, 0.14, -1, 0.05, 0.2, -0.4]] as const)) { // 老鱼钩：尖扎在肉里，弯背拱在外头，柄朝后，柄眼里还拴着半截断线
    const o = spot(s, y, sd), k = Q(o), c0 = P(o), s0 = a[o * 4]!, back = unit([k[0] * 0.25, 0.35 * tilt, 1]), out = unit(mad(k, back, -(k[0] * back[0] + k[1] * back[1] + k[2] * back[2]))), path: P3[] = []; for (let i = 0; i <= 9; i++) { const w = -0.55 + (i / 9) * Math.PI * 1.22; path.push(mad(mad(c0, out, z * 0.4 * Math.sin(w) + z * 0.14), back, -z * 0.36 * Math.cos(w))); } const end = path[9]!, tip = mad(mad(end, back, z * 0.95), out, z * 0.12); path.push(mad(mad(end, back, z * 0.5), out, z * 0.05), tip);
    tube(path, (t) => z * (t < 0.12 ? 0.02 + 0.5 * t : 0.082), 6, (q, e, _t, hi) => vert(q, e, s0, -2, hi, o)); const eye: P3[] = []; for (let i = 0; i <= 8; i++) { const w = (i / 8) * TAU; eye.push(mad(mad(tip, back, z * 0.13 * (1 - Math.cos(w))), out, z * 0.13 * Math.sin(w))); } tube(eye, () => z * 0.05, 4, (q, e, _t, hi) => vert(q, e, s0, -2, hi, o));
    if (L) { const line: P3[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; line.push([tip[0] + out[0] * z * 0.4 * Math.sin(t * 2.6), tip[1] + out[1] * z * 0.3 * Math.sin(t * 2.6) - 0.02 * t, tip[2] + z * 0.2 + L * t]); } tube(line, (t) => 0.0042 * (1 - 0.5 * t), 3, (q, e, t) => vert(q, e, s0, -3, t, o, 3, t, [0.03, 0.022, 0])); } }
  const o = new THREE.BufferGeometry(), put = (k: string, v: number[], z: number) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v), z)); put('position', p, 3); put('normal', n, 3); put('uv', uv, 2); put('aA', a, 4); put('aB', b, 4); put('aD', d, 4); o.setIndex(new THREE.BufferAttribute(p.length / 3 > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)); o.boundingSphere = g.boundingSphere!.clone(); o.userData.core = g.index!.count; /* 鱼身本来的三角到哪儿为止：描边只描这些 */ return o;
}
