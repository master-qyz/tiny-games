// 骨头：姿势（acts.js 那 33 个数）+ 步态 → 27 个矩阵，直接写进骨骼贴图的数组。不建 Object3D，几十个人也只是一串加减乘除。
// 骨头表和 art/characterKit.js 是同一份，所以银行里的角色几何拿过来就能套
import { BONES, REST, B, HY } from '../../art/characterKit.js';
import { clamp, smooth } from '../../core/util.js';
import { I } from './acts.js';
import { PAD, padTurn, pitch, shrug } from '../../art/castSkin.js';
import { FACE } from '../../data/tune/face.js';
import { SKIN } from '../../data/tune/skin.js';

/** 一个人几块骨头（主角专用的背架、雷达那几块街坊用不着） */
export const NB = 27;
/** 前二十块和银行里同号；后面是新角色的：肩膀过渡左一左二右一右二、左右护肩、雷达杆，别人用不着 */
const BODY = 20, PADS = 24, MASTS = 26;
/** 借两块街坊用不着的：bagTop 当嘴（说话时张合），tail 当脚下的地（鼓、梯子跟着人放，不跟着扭）；有真尾巴的不借 */
export const MOUTH = B.bagTop, FLOOR = B.tail;
/** 嘴在哪（静止姿势下的模型坐标）：looks.js 照这个点贴 */
export const LIPS = [0, HY - .125, .285];
const ROOT = NB, W = new Float64Array((NB + 1) * 12), L = new Float64Array(9), R0 = new Float64Array(REST.slice(0, BODY).flat());

// 每块骨头轮流借用角度、位置和缩放。跨函数只传骨头编号和常量，避免给每个小数装箱。
const rot = new Float64Array(3), pos = new Float64Array((NB + 1) * 3), size = new Float64Array(3);
// 静止偏移只读一次，动起来只改根、胯、肩宽和嘴。
for (let i = 0; i < BODY; i++) pos.set(BONES[i].slice(2, 5), i * 3);
const BASE = pos.slice(0, BODY * 3); let worn = null;
/** 换身材：带贴图的新角色（spec.frame）关节位置不一样，轮到谁就换成谁的 */
const wear = (f) => { if (worn !== f) { worn = f; pos.set(f ? f.off : BASE); } };
/** 局部变换（欧拉角 XYZ，和 three 一样）乘到上一级，写进第 i 块 */
function put(i, p, scaled = false) {
  const j = i * 3, px = pos[j], py = pos[j + 1], pz = pos[j + 2];
  const sx = scaled ? size[0] : 1, sy = scaled ? size[1] : 1, sz = scaled ? size[2] : 1;
  const rx = rot[0], ry = rot[1], rz = rot[2], a = Math.cos(rx), b = Math.sin(rx), o = i * 12, q = p * 12;
  // 手腕、小臂、膝盖和脚踝只绕横轴转，位置也只沿上一级的纵轴挪。
  if (p >= 0 && !ry && !rz && !px && !pz && sx === 1 && sy === 1 && sz === 1) {
    for (let k = 0; k < 3; k++) { const y = W[q + 3 + k], z = W[q + 6 + k]; W[o + k] = W[q + k]; W[o + 3 + k] = y * a + z * b; W[o + 6 + k] = z * a - y * b; W[o + 9 + k] = W[q + 9 + k] + y * py; } return;
  }
  const c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  L[0] = c * e * sx; L[1] = (a * f + b * e * d) * sx; L[2] = (b * f - a * e * d) * sx; L[3] = -c * f * sy; L[4] = (a * e - b * f * d) * sy; L[5] = (b * e + a * f * d) * sy; L[6] = d * sz; L[7] = -b * c * sz; L[8] = a * c * sz;
  if (p < 0) { for (let k = 0; k < 9; k++) W[o + k] = L[k]; W[o + 9] = px; W[o + 10] = py; W[o + 11] = pz; return; }
  for (let k = 0; k < 9; k += 3) { const x = L[k], y = L[k + 1], z = L[k + 2]; W[o + k] = W[q] * x + W[q + 3] * y + W[q + 6] * z; W[o + k + 1] = W[q + 1] * x + W[q + 4] * y + W[q + 7] * z; W[o + k + 2] = W[q + 2] * x + W[q + 5] * y + W[q + 8] * z; }
  W[o + 9] = W[q] * px + W[q + 3] * py + W[q + 6] * pz + W[q + 9]; W[o + 10] = W[q + 1] * px + W[q + 4] * py + W[q + 7] * pz + W[q + 10]; W[o + 11] = W[q + 2] * px + W[q + 5] * py + W[q + 8] * pz + W[q + 11];
}

/** 垫在膝盖、手肘里的骨头，转一半，和银行里的 pads 一样 */
const fold = new Float64Array(NB);
function pads(F) { for (let n = 0; n < 4; n++) { const [, low, up] = PAD[n], o = (BODY + n) * 3; rot[0] = fold[low] / 2; rot[1] = rot[2] = 0; for (let k = 0; k < 3; k++) pos[o + k] = F.off[low * 3 + k]; put(BODY + n, up); } }
// 新角色的肩膀：大臂抬过肩就往上耸、往里收，中间两块各转三分之一、三分之二，和银行里的 rootArms 一样
const turn = new Float64Array(12);
function hoist(F, i, s) { const k = shrug(rot[0]), q = i * 3, t = s > 0 ? 0 : 6; pos[q] -= s * F.root.in * k; pos[q + 1] = F.off[q + 1] + F.root.up * k; turn[t] = pitch(rot[0]); const lift = smooth(clamp((-turn[t] - FACE.salute) / FACE.lift, 0, 1));
  if (lift) rot[2] = s * Math.max(s * rot[2], (F.spread ?? FACE.spread + (F.root.out || 0)) * lift); turn[t + 1] = rot[2]; turn[t + 2] = k; }
function shoulder(F, i, j, s) {
  const t = s > 0 ? 0 : 6, q = i * 3; for (let n = 0; n < 2; n++) { const f = (n + 1) / 3, k = turn[t + 2] * f, o = (j + n) * 3; rot[0] = turn[t] * f; rot[1] = 0; rot[2] = turn[t + 1] * f; pos[o] = F.off[q] - s * F.root.in * k; pos[o + 1] = F.off[q + 1] + F.root.up * k; pos[o + 2] = F.off[q + 2]; put(j + n, B.chest); }
  const k = turn[t + 2], [a, out, up] = padTurn(turn[t], turn[t + 1] * s), m = s > 0 ? PADS : PADS + 1, o = m * 3; rot[0] = rot[1] = 0; rot[2] = s * a; pos[o] = F.off[q] + s * (out - F.root.in * k); pos[o + 1] = F.off[q + 1] + up + F.root.up * k; pos[o + 2] = F.off[q + 2]; put(m, B.chest);
  if (s > 0) { const g = SKIN.guard, c = B.chest * 3, r = MASTS * 3; rot[0] = -g.dodge * k; rot[2] = 0; for (let n = 0; n < 3; n++) pos[r + n] = g.pole[n] - F.abs[c + n]; put(MASTS, B.chest); }
}
/**
 * T 姿势；g 步态 { ph 步相, sp 速度（米/秒）, t 钟, blink <0 就闭眼, talk 嘴张多大 0–1 }；at { x, y, z, yaw, s 大小 }；
 * spec { scale 高矮, bulk 胖瘦, head 头放大几倍（小孩）, tail 有没有真尾巴, frame 自己的身材 }。结果：最多 27 个 4×4 写进 out[off…]
 */
export function solve(T, g, at, spec, out, off) {
  const { ph, t } = g, w = clamp(g.sp / 2.2, 0, 1), run = smooth(clamp((g.sp - 3.4) / 2.6, 0, 1)), s = Math.sin(ph), c = Math.cos(ph), idle = 1 - w, K = spec.scale * at.s, sit = T[I.sit], F = spec.frame || null, legs = F ? F.legs : .48, cr = T[I.crouch] * Math.min(1, legs / .48) /* 腿短的蹲得浅 */, tip = T[I.tip], bulk = F ? 1 : spec.bulk, arm = F ? F.arm : .235 * bulk, A0 = F ? F.abs : R0; wear(F);
  // 根：先扑倒、侧躺，再转到朝向
  rot[0] = T[I.pitch]; rot[1] = 0; rot[2] = T[I.roll]; size[0] = size[1] = size[2] = K; pos[ROOT * 3] = at.x; pos[ROOT * 3 + 1] = at.y + T[I.hop] * K; pos[ROOT * 3 + 2] = at.z; put(ROOT, -1, true); { const cy = Math.cos(at.yaw + T[I.spin]), sy = Math.sin(at.yaw + T[I.spin]), o = ROOT * 12; for (let k = 0; k < 9; k += 3) { const x = W[o + k], z = W[o + k + 2]; W[o + k] = x * cy + z * sy; W[o + k + 2] = -x * sy + z * cy; } }
  const cth = Math.acos(clamp(1 - cr / legs, -1, 1)), thigh = cth + sit * 1.45, knee = cth * 2 + sit * (1.45 + T[I.tuck]), flat = F?.single ? cth + (T[I.lean] + w * .05 + run * .17) * .35 * Math.min(1, cr * 10) : 0 /* 鞋是硬的，蹲下、弯腰时脚掌放平 */, A = w * (.62 + run * .38), Kn = w * (.75 + run * .85), kick = T[I.kick];
  const bob = w * (.018 * Math.cos(ph * 2) + run * .055 * (.5 + .5 * Math.cos(ph * 2 - .6))) - w * .012, breath = Math.sin(t * 2.1) * .006 * idle, lean = T[I.lean] + w * .05 + run * .17, hz = c * .045 * w * (1 - run * .4) + T[I.sway], cy = s * .26 * w + T[I.twist], cz = -hz * 1.3;
  rot[0] = lean * .35; rot[1] = -s * .16 * w + T[I.hipY]; rot[2] = hz; pos[B.hips * 3] = s * .02 * w + Math.sin(t * .9) * .008 * idle; pos[B.hips * 3 + 1] = (F ? F.hip : .56) + bob - cr - sit * .02 + tip * .05; put(B.hips, ROOT);
  rot[0] = lean * .65 + Math.sin(ph * 2) * .02 * w; rot[1] = cy; rot[2] = cz; size[0] = size[2] = 1; size[1] = 1 + breath * 2; put(B.chest, B.hips, true);
  const H = spec.head || 1;
  rot[0] = T[I.headX] - lean * .72 + Math.sin(ph * 2 + .8) * .025 * w; rot[1] = clamp(T[I.headY] - cy * .8 + Math.sin(t * .53) * .12 * idle * T[I.gaze],-1.2,1.2); rot[2] = T[I.headZ] - cz * .7 + Math.sin(t * 1.1) * .02 * idle; size[0] = size[1] = size[2] = H; put(B.head, B.chest, true);
  const sw = .62 * w + run * .42;
  rot[0] = -(T[0] - s * sw * T[3]); rot[1] = 0; rot[2] = T[1] + breath * 3; pos[B.armL * 3] = arm; if (F) hoist(F, B.armL, 1); put(B.armL, B.chest);
  rot[0] = -(T[2] + run * .95 * T[3] + Math.max(0,-s) * .25 * w * T[3]); rot[1] = 0; rot[2] = 0; fold[B.foreL] = rot[0]; put(B.foreL, B.armL);
  rot[0] = T[I.wristL]; rot[1] = 0; rot[2] = 0; put(B.handL, B.foreL);
  rot[0] = -(T[4] + s * sw * T[7]); rot[1] = 0; rot[2] = -T[5] - breath * 3; pos[B.armR * 3] = -arm; if (F) hoist(F, B.armR, -1); put(B.armR, B.chest);
  rot[0] = -(T[6] + run * .95 * T[7] + Math.max(0,s) * .25 * w * T[7]); rot[1] = 0; rot[2] = 0; fold[B.foreR] = rot[0]; put(B.foreR, B.armR);
  rot[0] = T[I.wristR]; rot[1] = 0; rot[2] = 0; put(B.handR, B.foreR);
  const lx = -s * A - thigh, rx = s * A - thigh - kick * idle, kl = .06 * w + Kn * Math.max(0, c) ** 1.3 + knee, kr = .06 * w + Kn * Math.max(0, -c) ** 1.3 + knee + Math.max(0, -kick), z = .05 + cr * .6 + T[I.open];
  rot[0] = lx - T[I.swingL]; rot[1] = 0; rot[2] = z; put(B.thighL, B.hips);
  rot[0] = kl + T[I.kneeL]; rot[1] = 0; rot[2] = 0; fold[B.shinL] = rot[0]; put(B.shinL, B.thighL);
  rot[0] = clamp(-(lx + kl - (flat && cth)) * .75,-.7,.9) - flat + Math.max(0,-s) * .35 * w + tip * .6; rot[1] = 0; rot[2] = 0; put(B.footL, B.shinL);
  rot[0] = rx - T[I.swingR]; rot[1] = 0; rot[2] = -z; put(B.thighR, B.hips);
  rot[0] = kr + T[I.kneeR]; rot[1] = 0; rot[2] = 0; fold[B.shinR] = rot[0]; put(B.shinR, B.thighR);
  rot[0] = clamp(-(rx + kr - (flat && cth)) * .75,-.7,.9) - flat + Math.max(0,s) * .35 * w + tip * .6; rot[1] = 0; rot[2] = 0; put(B.footR, B.shinR);
  const jig = Math.sin(ph * 2 + .5) * .1 * w + T[I.hop] * .3;
  // 背包已并到胸口。空下的骨给两条眉毛，平移量在头的坐标里算，静止时与头完全重合。
  if (F) {
    const o = B.bag * 3, h = B.head * 3; rot.fill(0);
    for (let i = 0; i < 3; i++) pos[o + i] = A0[o + i] - A0[h + i];
    pos[o + 1] += F.brow * (g.talk || 0); put(B.bag, B.head);
  } else {
  rot[0] = jig * .3; rot[1] = 0; rot[2] = -s * .05 * w; put(B.bag, B.chest); }
  rot[0] = -jig * .5 - run * .28 + Math.sin(t * 1.7) * .02; rot[1] = 0; rot[2] = 0; put(B.ear, B.head);
  rot[0] = 0; rot[1] = 0; rot[2] = 0; size[0] = size[2] = 1; size[1] = g.blink < 0 || T[I.shut] > .5 ? .1 : 1;
  if (F) { const shut = size[1] < 1; size[1] = shut ? 1 : .001; pos[B.eyes * 3 + 2] = F.off[B.eyes * 3 + 2] - (shut ? 0 : F.lid.in); } // 新模型的眼皮是另一片，闭眼时才展开
  put(B.eyes, B.head, true);
  if (spec.tail) { rot[0] = -.12 * w - run * .5 + Math.sin(t * 1.3) * .05; rot[1] = Math.sin(t * 1.9) * .16 * idle - s * .3 * w; rot[2] = Math.sin(t * 2.6) * .07 * idle; put(B.tail, B.hips); } else for (let k = 0; k < 12; k++) W[FLOOR * 12 + k] = W[ROOT * 12 + k];
  const m = spec.tail ? 0 : g.talk || 0, lp = spec.lips || LIPS;
  if (F) { rot[0] = (g.talk || 0) * F.open; rot[1] = rot[2] = 0; put(MOUTH, B.head); } else {
  rot[0] = 0; rot[1] = 0; rot[2] = 0; pos[MOUTH * 3] = lp[0]; pos[MOUTH * 3 + 1] = lp[1] - A0[B.head * 3 + 1]; pos[MOUTH * 3 + 2] = lp[2]; size[0] = m > .02 ? .8 + m * .2 : .001; size[1] = m > .02 ? .25 + m * .75 : .001; size[2] = m > .02 ? 1 : .001; put(MOUTH, B.head, true); }
  if (F?.pads) pads(F); else if (F) { shoulder(F, B.armL, BODY, 1); shoulder(F, B.armR, BODY + 2, -1); }
  for (let i = 0; i < (F ? NB : BODY); i++) {
    // 静止位置顺着骨头表读。两条胳膊的横向距离随肩宽变，嘴和脚下借来的骨头单算。
    const o = i * 12, q = off + i * 16, j = (i < BODY ? i : F.pads && i < PADS ? PAD[i - BODY][1] : i < BODY + 2 || i === PADS ? B.armL : B.armR) * 3; let a = A0[j], b = A0[j + 1], d = A0[j + 2]; if (i === MASTS) [a, b, d] = SKIN.guard.pole;
    if (i >= B.armL && i <= B.handR) a *= bulk;
    else if (i === MOUTH && !F) { a = lp[0]; b = lp[1]; d = lp[2]; } else if (i === FLOOR && !spec.tail) a = b = d = 0;
    out[q] = W[o]; out[q + 1] = W[o + 1]; out[q + 2] = W[o + 2]; out[q + 3] = 0; out[q + 4] = W[o + 3]; out[q + 5] = W[o + 4]; out[q + 6] = W[o + 5]; out[q + 7] = 0; out[q + 8] = W[o + 6]; out[q + 9] = W[o + 7]; out[q + 10] = W[o + 8]; out[q + 11] = 0;
    out[q + 12] = W[o + 9] - W[o] * a - W[o + 3] * b - W[o + 6] * d; out[q + 13] = W[o + 10] - W[o + 1] * a - W[o + 4] * b - W[o + 7] * d; out[q + 14] = W[o + 11] - W[o + 2] * a - W[o + 5] * b - W[o + 8] * d; out[q + 15] = 1;
  }
}
/** 把整个人收成一个点（换成近身模型、走出画面以后） */
export const vanish = (out, off) => { out.fill(0, off, off + NB * 16); for (let i = 0; i < NB; i++) { out[off + i * 16 + 13] = -50; out[off + i * 16 + 15] = 1; } };
/** 静止姿势下的一点 (x, y, z) 跟着第 bone 块骨头现在在哪 → 写进 v */
export function follow(out, off, bone, x, y, z, v) { const q = off + bone * 16; return v.set(out[q] * x + out[q + 4] * y + out[q + 8] * z + out[q + 12], out[q + 1] * x + out[q + 5] * y + out[q + 9] * z + out[q + 13], out[q + 2] * x + out[q + 6] * y + out[q + 10] * z + out[q + 14]); }
/** 静止姿势下两只手心、头顶在哪 */
export const PALM = { L: (q) => (q.frame ? q.frame.palm.slice() : [.235 * q.bulk, .53, .01]), R: (q) => { if (q.frame?.right) return q.frame.right.slice(); const p = PALM.L(q); p[0] *= -1; return p; } }, CROWN = [0, HY + .42, 0];
