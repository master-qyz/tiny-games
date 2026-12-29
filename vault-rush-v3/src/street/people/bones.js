// 骨头：姿势（acts.js 那 33 个数）+ 步态 → 20 个矩阵，直接写进骨骼贴图的数组。不建 Object3D，几十个人也只是一串加减乘除。
// 骨头表和 art/characterKit.js 是同一份，所以银行里的角色几何拿过来就能套
import { BONES, REST, B, HY } from '../../art/characterKit.js';
import { clamp, smooth } from '../../core/util.js';
import { I } from './acts.js';

/** 一个人几块骨头（主角专用的背架、雷达那几块街坊用不着） */
export const NB = 20;
/** 借两块街坊用不着的：bagTop 当嘴（说话时张合），tail 当脚下的地（鼓、梯子跟着人放，不跟着扭）；有真尾巴的不借 */
export const MOUTH = B.bagTop, FLOOR = B.tail;
/** 嘴在哪（静止姿势下的模型坐标）：looks.js 照这个点贴 */
export const LIPS = [0, HY - .125, .285];
const ROOT = NB, W = new Float64Array((NB + 1) * 12), L = new Float64Array(9), R0 = new Float64Array(REST.slice(0, NB).flat());

/** 局部变换（欧拉角 XYZ，和 three 一样）乘到上一级，写进第 i 块 */
function put(i, p, px, py, pz, rx, ry, rz, sx = 1, sy = 1, sz = 1) {
  const a = Math.cos(rx), b = Math.sin(rx), o = i * 12, q = p * 12;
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

/**
 * T 姿势；g 步态 { ph 步相, sp 速度（米/秒）, t 钟, blink <0 就闭眼, talk 嘴张多大 0–1 }；at { x, y, z, yaw, s 大小 }；
 * spec { scale 高矮, bulk 胖瘦, head 头放大几倍（小孩）, tail 有没有真尾巴 }。结果：20 个 4×4 写进 out[off…]
 */
export function solve(T, g, at, spec, out, off) {
  const { ph, t } = g, w = clamp(g.sp / 2.2, 0, 1), run = smooth(clamp((g.sp - 3.4) / 2.6, 0, 1)), s = Math.sin(ph), c = Math.cos(ph), idle = 1 - w, K = spec.scale * at.s, sit = T[I.sit], cr = T[I.crouch], tip = T[I.tip], bulk = spec.bulk;
  // 根：先扑倒、侧躺，再转到朝向
  put(ROOT, -1, at.x, at.y + T[I.hop] * K, at.z, T[I.pitch], 0, T[I.roll], K, K, K); { const cy = Math.cos(at.yaw + T[I.spin]), sy = Math.sin(at.yaw + T[I.spin]), o = ROOT * 12; for (let k = 0; k < 9; k += 3) { const x = W[o + k], z = W[o + k + 2]; W[o + k] = x * cy + z * sy; W[o + k + 2] = -x * sy + z * cy; } }
  const cth = Math.acos(clamp(1 - cr / .48, -1, 1)), thigh = cth + sit * 1.45, knee = cth * 2 + sit * (1.45 + T[I.tuck]), A = w * (.62 + run * .38), Kn = w * (.75 + run * .85), kick = T[I.kick];
  const bob = w * (.018 * Math.cos(ph * 2) + run * .055 * (.5 + .5 * Math.cos(ph * 2 - .6))) - w * .012, breath = Math.sin(t * 2.1) * .006 * idle, lean = T[I.lean] + w * .05 + run * .17, hz = c * .045 * w * (1 - run * .4) + T[I.sway], cy = s * .26 * w + T[I.twist], cz = -hz * 1.3;
  put(B.hips, ROOT, s * .02 * w + Math.sin(t * .9) * .008 * idle, .56 + bob - cr - sit * .02 + tip * .05, 0, lean * .35, -s * .16 * w + T[I.hipY], hz);
  put(B.chest, B.hips, 0, .18, 0, lean * .65 + Math.sin(ph * 2) * .02 * w, cy, cz, 1, 1 + breath * 2, 1);
  const H = spec.head || 1; put(B.head, B.chest, 0, .33, 0, T[I.headX] - lean * .72 + Math.sin(ph * 2 + .8) * .025 * w, clamp(T[I.headY] - cy * .8 + Math.sin(t * .53) * .12 * idle * T[I.gaze], -1.2, 1.2), T[I.headZ] - cz * .7 + Math.sin(t * 1.1) * .02 * idle, H, H, H);
  const sw = .62 * w + run * .42;
  put(B.armL, B.chest, .235 * bulk, .25, 0, -(T[0] - s * sw * T[3]), 0, T[1] + breath * 3); put(B.foreL, B.armL, 0, -.2, 0, -(T[2] + run * .95 * T[3] + Math.max(0, -s) * .25 * w * T[3]), 0, 0); put(B.handL, B.foreL, 0, -.2, 0, T[I.wristL], 0, 0);
  put(B.armR, B.chest, -.235 * bulk, .25, 0, -(T[4] + s * sw * T[7]), 0, -T[5] - breath * 3); put(B.foreR, B.armR, 0, -.2, 0, -(T[6] + run * .95 * T[7] + Math.max(0, s) * .25 * w * T[7]), 0, 0); put(B.handR, B.foreR, 0, -.2, 0, T[I.wristR], 0, 0);
  const lx = -s * A - thigh, rx = s * A - thigh - kick * idle, kl = .06 * w + Kn * Math.max(0, c) ** 1.3 + knee, kr = .06 * w + Kn * Math.max(0, -c) ** 1.3 + knee + Math.max(0, -kick), z = .05 + cr * .6 + T[I.open];
  put(B.thighL, B.hips, .115, -.02, 0, lx - T[I.swingL], 0, z); put(B.shinL, B.thighL, 0, -.24, 0, kl + T[I.kneeL], 0, 0); put(B.footL, B.shinL, 0, -.22, 0, clamp(-(lx + kl) * .75, -.7, .9) + Math.max(0, -s) * .35 * w + tip * .6, 0, 0);
  put(B.thighR, B.hips, -.115, -.02, 0, rx - T[I.swingR], 0, -z); put(B.shinR, B.thighR, 0, -.24, 0, kr + T[I.kneeR], 0, 0); put(B.footR, B.shinR, 0, -.22, 0, clamp(-(rx + kr) * .75, -.7, .9) + Math.max(0, s) * .35 * w + tip * .6, 0, 0);
  const jig = Math.sin(ph * 2 + .5) * .1 * w + T[I.hop] * .3; put(B.bag, B.chest, 0, -.08, -.15, jig * .3, 0, -s * .05 * w); put(B.ear, B.head, 0, .5, 0, -jig * .5 - run * .28 + Math.sin(t * 1.7) * .02, 0, 0);
  put(B.eyes, B.head, 0, .3, .2, 0, 0, 0, 1, g.blink < 0 || T[I.shut] > .5 ? .1 : 1, 1);
  if (spec.tail) put(B.tail, B.hips, 0, .02, -.13, -.12 * w - run * .5 + Math.sin(t * 1.3) * .05, Math.sin(t * 1.9) * .16 * idle - s * .3 * w, Math.sin(t * 2.6) * .07 * idle); else for (let k = 0; k < 12; k++) W[FLOOR * 12 + k] = W[ROOT * 12 + k];
  const m = spec.tail ? 0 : g.talk || 0, lp = spec.lips || LIPS; put(MOUTH, B.head, lp[0], lp[1] - R0[B.head * 3 + 1], lp[2], 0, 0, 0, m > .02 ? .8 + m * .2 : .001, m > .02 ? .25 + m * .75 : .001, m > .02 ? 1 : .001);
  for (let i = 0; i < NB; i++) {
    // 静止位置顺着骨头表读。两条胳膊的横向距离随肩宽变，嘴和脚下借来的骨头单算。
    const o = i * 12, q = off + i * 16, j = i * 3; let a = R0[j], b = R0[j + 1], d = R0[j + 2];
    if (i >= B.armL && i <= B.handR) a *= bulk;
    else if (i === MOUTH) { a = lp[0]; b = lp[1]; d = lp[2]; } else if (i === FLOOR && !spec.tail) a = b = d = 0;
    out[q] = W[o]; out[q + 1] = W[o + 1]; out[q + 2] = W[o + 2]; out[q + 3] = 0; out[q + 4] = W[o + 3]; out[q + 5] = W[o + 4]; out[q + 6] = W[o + 5]; out[q + 7] = 0; out[q + 8] = W[o + 6]; out[q + 9] = W[o + 7]; out[q + 10] = W[o + 8]; out[q + 11] = 0;
    out[q + 12] = W[o + 9] - W[o] * a - W[o + 3] * b - W[o + 6] * d; out[q + 13] = W[o + 10] - W[o + 1] * a - W[o + 4] * b - W[o + 7] * d; out[q + 14] = W[o + 11] - W[o + 2] * a - W[o + 5] * b - W[o + 8] * d; out[q + 15] = 1;
  }
}
/** 把整个人收成一个点（换成近身模型、走出画面以后） */
export const vanish = (out, off) => { out.fill(0, off, off + NB * 16); for (let i = 0; i < NB; i++) { out[off + i * 16 + 13] = -50; out[off + i * 16 + 15] = 1; } };
/** 静止姿势下的一点 (x, y, z) 跟着第 bone 块骨头现在在哪 → 写进 v */
export function follow(out, off, bone, x, y, z, v) { const q = off + bone * 16; return v.set(out[q] * x + out[q + 4] * y + out[q + 8] * z + out[q + 12], out[q + 1] * x + out[q + 5] * y + out[q + 9] * z + out[q + 13], out[q + 2] * x + out[q + 6] * y + out[q + 10] * z + out[q + 14]); }
/** 静止姿势下两只手心、头顶在哪 */
export const PALM = { L: (bulk) => [.235 * bulk, .53, .01], R: (bulk) => [-.235 * bulk, .53, .01] }, CROWN = [0, HY + .42, 0];
