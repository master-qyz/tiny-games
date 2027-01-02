// 糖沙嘴街上：镇子是现成的生成器建的，这里补上故事要的：米娜的烤鱼摊、老板岸上那摊背后的家什、近处一片石板地、二十来个会站起来会围过来的人、换成自家的招牌。
// 空摊、灯串、牌子、秤、架子归 things/。这里全是不动的，合成一份；船在海上时整组不画。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import type { FrameInfo } from '../../src/render/engine';
import { clamp, damp, smooth } from '../../src/core/math';
import { Rng } from '../../src/core/rng';
import type { RegionDef } from '../../src/core/types';
import { harborPad, type IslandCtx } from '../../src/render/land/api';
import { getArch, type ArchLib } from '../../src/render/land/parts/arch';
import { atlasCanvas, cell } from '../../src/render/land/parts/atlas';
import { build, orient, type Built } from '../../src/render/land/parts/kit-build';
import { always, at, barrel, bench, coil, crate, fishy, hx, INK, kit, lounger, M, signBox, STEEL, strings, tote, WHITE } from '../../src/render/land/parts/kit-props';
import { glow, type Kit } from '../../src/render/land/parts/kit-house';
import { STYLE } from '../../src/render/land/parts/kit-style';
import { crowd, type Crowd, type Folk as Man } from '../../src/render/land/parts/npc-crowd';
import { SPOT } from '../chart';
import type { Game } from '../story/game';
import type { Show, V3 } from '../story/types';

/** 街上的人听谁的。look 一起转头看哪儿（一个一个转过来，不是齐刷刷的）、lk 转过来几成；rise 坐着的站起来几成；hub 围着哪儿、side 人站在它哪一边（0 是朝海那边）、gather 围过来几成 */
export interface Folks { look: V3 | null; lk: number; rise: number; hub: V3 | null; side: number; gather: number }
/** 镇上的地面、码头台面、栈桥的高 */
const G0 = 2.24, QUAY = 2.3, PIER = 1.85, TOWN = { x: 0, z: 140 }, SEEN = 84;
const RED = hx('#F0503C', 0.78), CREAM = hx('#FFF3DD', 0.76), PLANKS = hx('#C98A4A', 0.62), POST = hx('#9A6234', 0.62), ICE = hx('#E8F6FA', 0.8);

/** 摊、家什、石板地。镇子自己的坐标：x 是世界的 -x，z 朝海，是 156 减世界的 z */
function set(K: Kit) {
  const { g, S, R } = K, L = (p: { x: number; z: number }): [number, number] => [-p.x, 156 - p.z];
  // 近处的地离镜头才几米，地形那张贴图放到这么大是糊的：铺一片石板，边上压一道
  g.pen(S.pave, M.PAVE, { z: S.paveZ, jit: 0 }); g.sheet([-12.6, 0.035, 27.1], [14.4, 0.035, 27.1], [14.4, 0.035, 17.4], [-12.6, 0.035, 17.4], 1.6); g.pen(S.pave2, M.PAINT, { jit: 0 }); for (const x of [-12.6, 14.4]) g.box(x, -0.05, 22.2, 0.22, 0.12, 9.9, 55); g.box(0.9, -0.05, 17.4, 27, 0.11, 0.2, 55);
  // 米娜的烤鱼摊，就在空摊右手边：红白棚，案子上嵌一口炭槽，背后一溜坛子和挂着的鱼干
  { const [x, z] = L(SPOT.mina), W = 1.55; at(K, x, 0.03, z, 0, () => {
    g.pen(POST, M.WOOD); for (const s of [1, -1]) { g.beam([s * W, 0, 0.9], [s * W, 2.33, 0.9], 0.1); g.beam([s * W, 0, -0.95], [s * W, 2.72, -0.95], 0.1); } g.beam([-W - 0.1, 2.29, 0.9], [W + 0.1, 2.29, 0.9], 0.1); g.beam([-W - 0.1, 2.72, -0.95], [W + 0.1, 2.72, -0.95], 0.1); g.beam([-W, 1.28, -0.95], [W, 1.28, -0.95], 0.08, 0.26);
    const n = 12; for (let i = 0; i < n; i++) { const x0 = -W - 0.2 + (i * (W * 2 + 0.4)) / n, x1 = x0 + (W * 2 + 0.4) / n, m = (x0 + x1) / 2; g.pen(i % 2 ? CREAM : RED, M.CLOTH, { jit: 0 }); g.poly([[x0, 2.3, 1.3], [x1, 2.3, 1.3], [x1, 2.86, -1.1], [x0, 2.86, -1.1]], { two: true }); g.poly([[x0, 2.08, 1.32], [m, 1.98, 1.32], [x1, 2.08, 1.32], [x1, 2.3, 1.3], [x0, 2.3, 1.3]], { two: true }); }
    g.pen(PLANKS, M.PLANK); g.box(0, 0, 0.42, W * 2 - 0.1, 0.9, 0.08, 55); for (const s of [1, -1]) g.box(s * (W - 0.1), 0, -0.05, 0.08, 0.9, 0.95, 55); g.pen(hx('#E3AE6C', 0.66), M.PLANK); g.box(0, 0.9, 0.02, W * 2 + 0.16, 0.07, 1.06, 63); signBox(K, 'spa', 0, 0.47, 0.47, 1.9, { frame: CREAM, t: 0.05 });
    // 炭槽、铁网、三串正烤着的
    g.pen(INK, M.METAL); g.box(0.45, 0.93, 0.05, 1.5, 0.14, 0.6, 51); g.pen([0.62, 0.15, 0.03], M.PAINT, { glow: always(2.6) }); g.box(0.45, 1.0, 0.05, 1.36, 0.03, 0.48, 16); g.pen(STEEL, M.METAL); for (let i = 0; i < 9; i++) g.beam([-0.2 + i * 0.1625, 1.085, -0.25], [-0.2 + i * 0.1625, 1.085, 0.35], 0.018); for (let i = 0; i < 3; i++) { const q = 0.08 + i * 0.36; g.pen(hx('#E9C48A', 0.7), M.WOOD); g.beam([q, 1.12, -0.36], [q, 1.12, 0.52], 0.018); for (let j = 0; j < 3; j++) { g.pen(j % 2 ? hx('#C8742C', 0.6) : hx('#E29A48', 0.66), M.PAINT); g.rock(q, 1.13, -0.16 + j * 0.19, 0.085, 0.05, 0.1, { d: 1, cuts: 0, rough: 0.05, flat: 0 }); } }
    g.pen(ICE, M.CLOTH); g.box(-0.95, 0.94, 0.05, 0.9, 0.09, 0.66, 51); for (let i = 0; i < 3; i++) fishy(K, -1.2 + i * 0.26, 1.08, 0.05, 0.5, hx(['#3FA7D6', '#FFB84A', '#5CC39A'][i]!, 0.6), 0.1 * (i - 1), true);
    g.pen(PLANKS, M.PLANK); g.box(0, 1.62, -0.86, W * 2 - 0.2, 0.05, 0.3, 63); for (let i = 0; i < 6; i++) { g.pen(hx(['#2FA9B8', '#F2B84B', '#E8573F', '#7FB069', '#F4E3C1', '#3D6FB6'][i]!, 0.66), M.PAINT); g.at(-1.15 + i * 0.44, 1.67, -0.86, 0, () => g.lathe([[0.09, 0], [0.12, 0.08], [0.11, 0.2], [0.07, 0.25], [0.08, 0.29], [0, 0.3]], 9)); } for (let i = 0; i < 4; i++) { const q = -1.1 + i * 0.5; g.pen(hx('#D8B27A', 0.5), M.WOOD); g.beam([q, 2.3, -0.5], [q, 2.1, -0.5], 0.012); fishy(K, q, 1.96, -0.5, 0.34, hx('#B98652', 0.55), Math.PI / 2); }
    strings(K, [-W - 0.1, 2.28, 1.22], [W + 0.1, 2.28, 1.22], { n: 7, sag: 0.1, cs: [S.lamp], s: 0.06 }); glow(K, 0, 1.9, 0.9, 7, [9, 6.2, 3.2], 1, 0, 2); g.smoke(0.5, 1.5, 0, 0.35, [0.8, 0.78, 0.74]);
    for (const q of [-0.7, 0.5]) { g.pen(hx(q < 0 ? '#2FA9B8' : '#F2B84B', 0.66), M.PAINT); g.at(q, 0, 1.75, 0, () => { g.lathe([[0.19, 0.46], [0.19, 0.52], [0, 0.53]], 12); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; g.beam([Math.sin(a) * 0.13, 0.46, Math.cos(a) * 0.13], [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], 0.04); } }); }
  }); }
  // 老板的鱼摊背后：躺椅、摞起来的筐、桶、一盘绳、一挂浮球
  { const [x, z] = L({ x: 9.2, z: 139.3 }); lounger(K, x + 1.5, z + 0.5, 0.5, hx('#F2B84B', 0.7), 0.04); for (const [a, b, y, s, c] of [[-1.3, 0.5, 0, 0.8, '#2C7BB8'], [-1.35, 0.45, 0.58, 0.7, '#E8573F'], [-0.4, -0.1, 0, 0.76, '#F2B84B'], [-2.2, -0.2, 0, 0.72, '#4FA88A']] as const) crate(K, x + a, 0.04 + y, z + b, s, R.range(-0.25, 0.25), hx(c, 0.6)); barrel(K, x + 0.5, 0.04, z - 0.7, 1.1, hx('#2C7BB8', 0.6)); barrel(K, x - 3, 0.04, z + 0.4, 1, hx('#C8503A', 0.6)); tote(K, x + 0.5, 0.04, z + 1.5, 0.3, hx('#3FA7D6', 0.66), true); coil(K, x - 2.3, 0.04, z + 1.1, 1);
    g.pen(POST, M.WOOD); g.beam([x - 3.2, 0, z - 1], [x - 3.2, 2.6, z - 1], 0.12); g.beam([x + 0.2, 0, z - 1.2], [x + 0.2, 2.6, z - 1.2], 0.12); g.beam([x - 3.3, 2.5, z - 1], [x + 0.3, 2.5, z - 1.2], 0.09); for (let i = 0; i < 6; i++) { const q = x - 2.9 + i * 0.55, h = 1.55 + (i % 3) * 0.2, v = z - 1 - 0.2 * ((q - x + 3.3) / 3.6); g.pen(hx('#E9C98A', 0.6), M.WOOD); g.beam([q, 2.5, v], [q, h + 0.15, v], 0.02); g.pen(hx(i % 2 ? '#F4F0E4' : '#F0623C', 0.72), M.PAINT); g.rock(q, h, v, 0.15, 0.18, 0.15, { d: 2, cuts: 0, rough: 0, flat: 0 }); } glow(K, x - 1.4, 2.3, z, 6, [8, 5.8, 3.2], 1, 0, 1.4); g.pen(S.lamp, M.NEON, { glow: always(2.2), z: 0.2, jit: 0 }); g.rock(x - 1.4, 2.32, z - 1.1, 0.09, 0.11, 0.09, { d: 1, cuts: 0, rough: 0, flat: 0 }); }
  // 长椅：街口里头两张，码头台面上两张朝海，坐着的人就坐这儿
  for (const [x, z, y, a] of SEATS) bench(K, x, z, a, hx(x > 9 ? '#2FA9B8' : '#F0623C', 0.66), y);
}
/** 长椅：x、z、台面比街面高多少、朝向（镇子坐标） */
const SEATS = [[10.2, 21.4, 0.035, -0.4], [6.8, 22.4, 0.035, -0.12], [-1.6, 39.4, 0.1, 0], [9.2, 39.3, 0.1, 0]] as const;

/** 站着坐着的人：镇子坐标 x、z，脚下多高，朝哪（0 朝海），坐不坐，来回走几米，围过来的时候去不去 */
type Put = [x: number, z: number, y: number, yaw: number, sit: 0 | 1, walk: number, go: 0 | 1];
const PEOPLE: Put[] = [
  ...SEATS.flatMap(([x, z, y, a]): Put[] => [-0.42, 0.42].map((d) => [x + Math.cos(a) * d, z - Math.sin(a) * d - 0.02, 2.2 + y, a, 1, 0, y < 0.05 ? 1 : 0] as Put)),
  // 米娜摊前、广场上、街口
  [4.2, 10.4, G0, 1.9, 0, 0, 1], [15.2, 12.2, G0, -2.4, 0, 0, 1], /* 两个摊子跟前让开：主角要站那儿，镜头也从那儿看进去 */ [5.2, 21.4, G0, 0.7, 0, 0, 1], [5.9, 20.7, G0, -2.2, 0, 0, 1], [0.6, 24.2, G0, 1.5, 0, 5, 1], [13, 20.6, G0, 0.4, 0, 0, 1], [-1.8, 9.2, G0, 0.2, 0, 0, 1], [3.4, 7.8, G0, -0.5, 0, 4, 1], [12.6, 26.2, G0, 1.3, 0, 6, 1], [-10.5, 25.4, G0, -1.2, 0, 0, 1], [-11.3, 25, G0, 1.6, 0, 0, 1], [3.2, 25.6, G0, -0.9, 0, 0, 1],
  // 栈桥上看船的
  [2.2, 44.5, PIER, 0.9, 0, 0, 0], [3.9, 47, PIER, -1, 0, 0, 0], [3, 42, PIER, 0, 0, 8, 0], [2.1, 51, PIER, 1.2, 0, 0, 0], [-4.6, 40.2, QUAY, 0.2, 0, 0, 0], [5.6, 39.8, QUAY, -0.2, 0, 0, 0],
];
/** 看热闹围哪儿：主角站在谁跟前就围谁；主角不在画面里（镜头钻进摊子往外看），就围那个开张的摊子。
 *  人堆照镜头摆：老板的秤从海这边看，人全在秤后头，让开贩卖机和老板的家什；米娜的摊从海这边看，当中留一道口子；空摊从里往外看，人在摊前两边，当中露出海和月亮 */
const CROWDS: { at: { x: number; y: number; z: number }; hub: V3; side: number }[] = [
  { at: SPOT.scale, hub: [SPOT.scale.x - 3.1, G0, SPOT.scale.z + 3.9], side: 3.71 }, { at: SPOT.mina, hub: [SPOT.mina.x, G0, SPOT.mina.z], side: SPOT.mina.yaw + 0.25 }, { at: SPOT.empty, hub: [SPOT.empty.x - 1.2, G0, SPOT.empty.z - 3.2], side: SPOT.empty.yaw },
];
const PRE = 'attribute vec4 iP, iQ, iF;', TURN = 'vFr = vec4(0.0, iF.x', BODY = '{ float c_ = cos(yaw_)';
/** 现成的路人只会自己东张西望。往它的着色器里加三样：转头、站起来、围过来。每人早晚不一，靠 iA.y 错开。
 * iA：坐着、先后、围过来站在哪个方向、离多远（0 不来）。坐是把大腿往前折平、小腿照样垂着，整个人降到凳面上 */
const MORE = /* glsl */ ` attribute vec4 iA; uniform vec4 uEye, uHub, uRise;`, TURN_ = /* glsl */ `float rise_ = smoothstep(iA.y * 0.6, iA.y * 0.6 + 0.4, uRise.x), sit_ = iA.x * (1.0 - rise_);
{ float g_ = iA.w > 0.0 ? smoothstep(iA.y * 0.5, iA.y * 0.5 + 0.5, uRise.y) : 0.0; if (g_ > 0.0) { float b_ = uHub.w + iA.z; vec2 in_ = vec2(-sin(b_), -cos(b_)), to_ = uHub.xz + in_ * iA.w, d_ = to_ - iP.xz; float l_ = length(d_), w_ = smoothstep(0.0, 0.12, g_) * (1.0 - smoothstep(0.86, 1.0, g_)), a_ = atan(-d_.x, -d_.y) + uRise.z * 3.14159; vec2 f_ = mix(vec2(sin(a_), cos(a_)), in_, smoothstep(0.84, 1.0, g_)); off_ = mix(off_, vec3(to_.x, uHub.y, to_.y), g_); yaw_ = atan(f_.x, f_.y); stride_ = vec2(l_ * g_ * 3.6, 0.5 * w_); sit_ *= 1.0 - smoothstep(0.0, 0.12, g_); } }
{ float w_ = smoothstep(iA.y * 0.6, iA.y * 0.6 + 0.4, uEye.w); if (w_ > 0.0) { vec3 e_ = uEye.xyz - off_; float r_ = mod(atan(-e_.x, -e_.z) - yaw_ + 3.14159, 6.28318) - 3.14159, h_ = clamp(r_, -0.7, 0.7); yaw_ += (r_ - h_) * w_ * (1.0 - sit_); uHead.x = mix(uHead.x, h_, w_); uHead.y = mix(uHead.y, clamp(atan(e_.y - iQ.y, length(e_.xz)), -0.4, 0.5), w_); } }
`, BODY_ = /* glsl */ `if (sit_ > 0.001) { float hip_ = 0.58 * iQ.y, L_ = 0.25 * iQ.y, d_ = hip_ - transformed.y, t_ = clamp(d_, 0.0, L_) * sit_, k_ = smoothstep(-0.03, 0.06, d_) * (1.0 - smoothstep(L_ - 0.06, L_ + 0.04, d_)) * sit_, z_ = transformed.z; transformed.y += t_ - z_ * k_; transformed.z = z_ * (1.0 - k_) - t_; wn0_ = vec3(wn0_.x, mix(wn0_.y, -wn0_.z, k_), mix(wn0_.z, wn0_.y, k_)); off_.y += (0.5 - hip_) * sit_; }
`;
class People {
  readonly c: Crowd; readonly eye = { value: new THREE.Vector4() }; readonly hub = { value: new THREE.Vector4(0, G0, 0, 0) }; readonly rise = { value: new THREE.Vector4() };
  constructor(shadow: boolean) {
    const men: Man[] = PEOPLE.map(([x, z, y, ry, , walk]) => ({ p: [-x, y, 156 - z], ry, walk })), c = (this.c = crowd(men, 77, false, shadow)!), o = c.object, g = o.geometry, P = g.attributes.iP as THREE.BufferAttribute, R = new Rng(41), A = new Float32Array(P.count * 4), mine = new Map<string, number[]>(); let k = 0;
    PEOPLE.forEach((p, i) => { const n = p[6] ? k++ : 0, l = n < 5, q = l ? n : n - 5, a = (l ? -1.52 + (q % 3) * 0.18 : 0.44 + (q % 3) * 0.25) + R.range(-0.04, 0.04); /* 人堆里留一道口子：主角站那儿，镜头也从那儿看进来 */ mine.set(`${Math.fround(men[i]!.p[0])},${Math.fround(men[i]!.p[2])}`, [p[4], R.next(), a, p[6] ? 2.35 + Math.floor(q / 3) * 0.8 + R.range(-0.1, 0.1) : 0]); });
    for (let i = 0; i < P.count; i++) A.set(mine.get(`${P.getX(i)},${P.getZ(i)}`)!, i * 4); g.setAttribute('iA', new THREE.BufferAttribute(A, 4)); o.frustumCulled = false; // 围过来以后人不在原地，包围盒不准
    for (const m of [o.material as THREE.Material, o.customDepthMaterial!]) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uEye = this.eye; s.uniforms.uHub = this.hub; s.uniforms.uRise = this.rise; s.vertexShader = s.vertexShader.replace(PRE, PRE + MORE).replace(TURN, TURN_ + TURN).replace(BODY, BODY_ + BODY); }; m.customProgramCacheKey = () => key + '|folks'; }
  }
}

/** 招牌重画：原来那些英文店名换成糖沙嘴自己的。只动图集上那几格，不多一张贴图。地 色、字 色、字、边上画个什么 */
const FACE = '"HW Shout","PingFang SC","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif', SIGN: Record<string, [bg: string, c: string, t: string, pic?: 'fish' | 'wave' | 'cup' | 'sun']> = {
  backbeat: ['#FF6B5E', '#FFF7EA', '糖沙嘴', 'wave'], hookwave: ['#1E3A70', '#FFF7EA', '糖沙嘴大舞台', 'wave'], studio: ['#22406F', '#FFD24A', '唱片', 'sun'], museum: ['#1C8E93', '#FFF7EA', '大鱼骨头馆', 'fish'], aquarium: ['#1F3F7A', '#BFF2FF', '活鱼', 'fish'], merch: ['#FFD24A', '#2B2350', '杂货', 'sun'], juice: ['#FF8A3C', '#FFF7EA', '果汁', 'cup'], tour: ['#E8486A', '#FFF1C9', '出海'], pier: ['#BFE36A', '#22406F', '码头', 'wave'], biscuit: ['#F0623C', '#FFF7EA', '点心铺', 'sun'], juno: ['#6A55B8', '#FFF1C9', '修船', 'wave'], tunde: ['#2C6FC0', '#FFF7EA', '渔具', 'fish'], spa: ['#E8503C', '#FFF7EA', '米娜烤鱼', 'fish'], bait: ['#FFD24A', '#C8362A', '鱼饵'], open: ['#1E3A70', '#9CF0C0', '营业'], donuts: ['#F58AB0', '#FFF7EA', '甜圈', 'sun'], surf: ['#45C8DC', '#1E3A70', '冲浪', 'wave'],
};
type G2 = CanvasRenderingContext2D;
const PIC = {
  fish: (g: G2, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(6, 52); g.bezierCurveTo(20, 18, 62, 18, 78, 48); g.lineTo(98, 28); g.lineTo(98, 76); g.lineTo(78, 56); g.bezierCurveTo(62, 86, 20, 86, 6, 52); g.fill(); g.fillStyle = '#22304f'; g.beginPath(); g.arc(28, 46, 5.5, 0, 7); g.fill(); },
  wave: (g: G2, c: string) => { g.strokeStyle = c; g.lineWidth = 11; g.lineCap = 'round'; for (let j = 0; j < 3; j++) { g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(8 + i * 3.6, 26 + j * 25 + Math.sin((i / 24) * 12.566) * 7); g.stroke(); } },
  cup: (g: G2, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(22, 30); g.lineTo(80, 30); g.lineTo(70, 96); g.lineTo(32, 96); g.fill(); g.strokeStyle = c; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(54, 30); g.lineTo(64, 4); g.lineTo(82, 4); g.stroke(); },
  sun: (g: G2, c: string) => { g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.arc(52, 52, 24, 0, 7); g.fill(); for (let i = 0; i < 10; i++) { const a = i * 0.6283; g.beginPath(); g.moveTo(52 + Math.cos(a) * 34, 52 + Math.sin(a) * 34); g.lineTo(52 + Math.cos(a) * 44, 52 + Math.sin(a) * 44); g.stroke(); } },
};
/** 写着英文的那几张画：只留花样 */
const ART: Record<string, (g: G2, w: number, h: number) => void> = {
  'mural:4': (g, w, h) => { g.fillStyle = '#FF7A45'; g.fillRect(0, 0, w, h); const C = ['#FFD24A', '#FFF3DD', '#F0489A', '#43C6DC']; for (let i = 0; i < 16; i++) { const v = 0.35 + 0.6 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6 + 1)); g.fillStyle = C[i % 4]!; g.beginPath(); g.roundRect((w / 16) * i + w * 0.008, h * (1 - v), w / 16 - w * 0.016, h * v + 20, 8); g.fill(); } },
  'mural:1': (g, w, h) => { g.fillStyle = '#1F3F7A'; g.fillRect(0, 0, w, h); const C = ['#2C6FC0', '#2FA9B8', '#7FD6D0', '#FFF3DD']; C.forEach((c, j) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 50; i++) g.lineTo((w * i) / 50, h * (0.34 + j * 0.17) + Math.sin(i * 0.38 + j * 1.3) * h * 0.06); g.lineTo(w, h); g.fill(); }); g.fillStyle = '#FFD24A'; g.beginPath(); g.arc(w * 0.76, h * 0.22, h * 0.13, 0, 7); g.fill(); },
  'poster:0': (g, w, h) => poster(g, w, h, '#E8486A', 'fish', '#FFF1C9'), 'poster:1': (g, w, h) => poster(g, w, h, '#1E3A70', 'wave', '#7FE0E8'), 'poster:2': (g, w, h) => poster(g, w, h, '#FFD24A', 'sun', '#E8503C'), 'poster:3': (g, w, h) => poster(g, w, h, '#2C6FC0', 'wave', '#FFF7EA'),
  menu: (g, w, h) => { g.fillStyle = '#20342f'; g.fillRect(0, 0, w, h); g.fillStyle = '#FFD24A'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 34px ${FACE}`; g.fillText('今日鲜', w / 2, 28, w - 24); for (let i = 0; i < 6; i++) { g.fillStyle = '#FFF7EA'; g.beginPath(); g.roundRect(14, 58 + i * 21, 44 + ((i * 37) % 24), 7, 3); g.fill(); g.fillStyle = '#FF8A6A'; g.beginPath(); g.roundRect(w - 36, 58 + i * 21, 22, 7, 3); g.fill(); } },
  ...Object.fromEntries(['#F7F1E2', '#F7F1E2', '#FFD24A', '#22304f'].map((c, i) => ['box:' + i, (g: G2, _w: number, h: number) => { g.save(); g.translate(0, (h - 100) / 2); PIC[i % 2 ? 'wave' : 'sun'](g, c); g.restore(); }])),
};
function poster(g: G2, w: number, h: number, bg: string, pic: keyof typeof PIC, c: string) { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.save(); g.translate(w * 0.1, h * 0.2); g.scale((w * 0.8) / 104, (w * 0.8) / 104); PIC[pic](g, c); g.restore(); g.fillStyle = c; for (let i = 0; i < 2; i++) { g.beginPath(); g.roundRect(w * (0.16 + i * 0.1), h * (0.78 + i * 0.08), w * (0.68 - i * 0.2), h * 0.035, 4); g.fill(); } }
function repaint(lib: ArchLib) {
  const A = atlasCanvas; if (!A) return; const g = A.cv.getContext('2d')!, px = A.px;
  /** 在图集的一格里画。坐标还是原来那套：招牌高 128 */
  const on = (k: string, f: (w: number, h: number) => void, clear = false) => { const r = cell(k), x = r[0] * px, y = (1 - r[3]) * px, w = (r[2] - r[0]) * px, h = (r[3] - r[1]) * px, q = (h / px) * 2144, s = h / q; g.setTransform(s, 0, 0, s, x, y); g.save(); g.beginPath(); g.rect(-2, -2, w / s + 4, q + 4); g.clip(); if (clear) g.clearRect(-2, -2, w / s + 4, q + 4); f(w / s, q); g.restore(); };
  const all = () => { for (const k in SIGN) on('sign:' + k, (w, h) => { const [bg, c, t, pic] = SIGN[k]!; g.fillStyle = bg; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, h * 0.86, w, h * 0.14); let x = 22; if (pic) { g.save(); g.translate(16, 10); PIC[pic](g, c); g.restore(); x = 130; } g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * 0.66; g.font = `900 ${s}px ${FACE}`; const m = g.measureText(t).width, room = w - x - 24; if (m > room) { s *= room / m; g.font = `900 ${s}px ${FACE}`; } const cx = x + room / 2, cy = h * 0.49; g.fillStyle = 'rgba(20,16,50,0.42)'; g.fillText(t, cx + 4, cy + 5); g.fillStyle = c; g.fillText(t, cx, cy); });
    for (const k in ART) on(k, (w, h) => ART[k]!(g, w, h), k.startsWith('box')); g.setTransform(1, 0, 0, 1, 0, 0); lib.atlas.needsUpdate = true; };
  all(); void document.fonts?.load('900 60px "HW Shout"', Object.values(SIGN).map((s) => s[2]).join('')).then((f) => { if (f.length) all(); }, () => {}); // 粗体字还没下来就先用系统字，下来了再画一遍
}

export class Street {
  readonly group = new THREE.Group(); readonly folks: Folks = { look: null, lk: 0, rise: 0, hub: null, side: 0, gather: 0 }; private b: Built; private men: People; private lib: ArchLib;
  constructor(private st: Stage, private g: Game, region: RegionDef) {
    const def = region.islands[0]!, pad = harborPad(def)!, e = st.engine, K = kit(STYLE.home, 4242, e.q.level === 'low'), ang = orient(K, pad.dir); this.lib = getArch(e, region.id); set(K);
    const c = { engine: e, q: e.q, region, def, heightAt: st.land.heightAt } as unknown as IslandCtx; this.b = build(c, this.lib, K, [pad.x, pad.y, pad.z], { ang, cell: 0.4 }); this.men = new People(e.q.shadow > 0); this.group.name = 'street'; this.group.add(this.b.group, this.men.c.object); e.scene.add(this.group); this.group.updateMatrixWorld(true); repaint(this.lib);
  }
  /** 故事那头没细说的时候，照街上人声看着办：船压着大鱼进码头，坐着的全站起来看；人上了岸，有几个扭头看看；人声过了 1.2，就是看热闹、抢着买，围到主角跟前那个摊子去 */
  private own(S: Show) {
    const o = this.folks, h = S.actors.hero, a = h ?? S.props.stall, land = a?.on === 'world' && a.y > 1, k = smooth(0.4, 0.7, S.crowd), buy = land && S.crowd > 1.2, v = this.v; o.rise = land ? 0 : k; o.lk = land && !buy ? k * 0.45 : k; o.gather = buy ? 1 : 0; if (k <= 0) { o.look = null; return; }
    if (buy) { let c = CROWDS[0]!; for (const q of CROWDS) if (Math.hypot(q.at.x - a.x, q.at.z - a.z) < Math.hypot(c.at.x - a.x, c.at.z - a.z)) c = q; o.hub = c.hub; o.side = c.side; v[0] = c.at.x; v[1] = c.at.y + 1.3; v[2] = c.at.z + 0.2; } else if (land) { v[0] = a.x; v[1] = a.y + 1.3; v[2] = a.z; } else { v[0] = this.g.boat.x; v[1] = 1.2; v[2] = this.g.boat.z; } o.look = v;
  }
  private v: V3 = [0, 0, 0]; private back = 0; private seen = false;
  place(f: FrameInfo, cam: THREE.Vector3) {
    const on = Math.hypot(cam.x - TOWN.x, cam.z - TOWN.z) < SEEN; const came = on && !this.seen; this.group.visible = this.seen = on; if (!on) return; this.b.update(f.t); const S = this.g.show as Show & { folks?: Folks }, M = this.men; if (S.folks) Object.assign(this.folks, S.folks); else this.own(S); if (came) this.snap(); const o = this.folks, E = M.eye.value, r = M.rise.value, L = o.look;
    if (L) { if (E.w < 0.02) E.set(L[0], L[1], L[2], E.w); else { E.x = damp(E.x, L[0], 3, f.dt); E.y = damp(E.y, L[1], 3, f.dt); E.z = damp(E.z, L[2], 3, f.dt); } } E.w = damp(E.w, L ? clamp(o.lk) : 0, 2.2, f.dt); r.x = damp(r.x, clamp(o.rise), 2.2, f.dt); { const U = M.hub.value, moved = !!o.hub && (U.x !== o.hub[0] || U.z !== o.hub[2] || U.w !== o.side); /* 换地方围：先散了再过去，不然一堆人当场平移 */ if (o.hub && moved && r.y < 0.01) U.set(o.hub[0], G0, o.hub[2], o.side); const y = moved && r.y >= 0.01 ? 0 : clamp(o.gather), d = y - r.y; /* 走过来得有个走的工夫，散的时候转身走 */ if (d) this.back = d < 0 ? 1 : 0; r.y += clamp(d, -0.24 * f.dt, 0.24 * f.dt); r.z = this.back; }
  }
  /** 直接从这一格进来、跳段的时候：不慢慢来，当场就是那样 */
  snap() { const o = this.folks, E = this.men.eye.value; if (o.look) E.set(o.look[0], o.look[1], o.look[2], o.lk); else E.w = 0; this.men.rise.value.set(o.rise, o.gather, 0, 0); if (o.hub) this.men.hub.value.set(o.hub[0], G0, o.hub[2], o.side); }
  dispose() { this.b.dispose(); this.men.c.dispose(); this.group.removeFromParent(); this.lib.release(); }
}
