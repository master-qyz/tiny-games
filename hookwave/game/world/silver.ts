// 小银鱼：水底下一道银光，前头叼着一点红。没有鱼身子，永远不出水。
// 它不是一个模型，是海面着色器里的一段：顺着视线从水面钻下去，离那道光多近就亮几成。所以它总在水里头：浪盖过来，它就在浪肚子里透出来；船开过去，盖得住它。
// 镜头有三十米高，手机屏又小：银光和那点红按屏幕上的点数兜底，离得再远也不会小到看不见。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import { clamp, damp } from '../../src/core/math';
import type { Swell } from '../api';
import type { Silver as Show } from '../story/types';
import { swellAt } from '../swell';

/** 身后那道光拖几个点、隔多远记一个 */
const N = 8, GAP = 0.5;
/** 银光半身长、半身宽、红点半径：实打实几米，屏上最少几个点（网页像素）。红点最少十一个点宽，边上糊掉一圈，实打实的红还有八个 */
const SIZE = { len: [1.15, 23], wide: [0.34, 7.2], red: [0.25, 5.6] } as const;
const V4 = () => new THREE.Vector4();
/** 海面着色器要的几样：uSil[0] 身子正中和亮几成，后头是尾迹；uSilD 朝哪儿、半身长；uSilB 半身宽、红点半径、叼没叼着、离身子多远以外就不用算了 */
export const SIL = { uSil: { value: Array.from({ length: N + 1 }, V4) }, uSilD: { value: V4() }, uSilB: { value: V4() } };
export const SIL_PARS = /* glsl */ `uniform vec4 uSil[${N + 1}], uSilD, uSilB;
/** p 水面上这一点，r 视线往下的方向，w 水波把它晃歪多少。返回 x 银光 y 红 */
vec2 silAt(vec3 p, vec3 r, vec2 w) {
  vec3 q = uSil[0].xyz - p; q.xz += w; float al = dot(q, r); vec3 e = q - r * al; float d2 = dot(e, e); if (d2 > uSilB.w * uSilB.w) return vec2(0.0);
  vec3 d = uSilD.xyz, n = d - r * dot(d, r); float sn = length(n), W = uSilB.x, L = sqrt(uSilD.w * uSilD.w * sn * sn + W * W), a = -dot(e, n) / max(sn, 1e-3), x = a / L, b2 = max(d2 - a * a, 0.0) / (W * W) * (x < 0.0 ? 1.0 + 0.9 * x * x : 1.0); // a：在身子正中前头几米。往后收得尖一点，像条鱼
  float s = 0.6 * exp(-1.5 * x * x - b2) + 0.5 * exp(-2.4 * x * x - 5.5 * b2), o = 0.0; for (int i = 1; i <= ${N}; i++) { vec3 t = uSil[i].xyz - p; t.xz += w * 1.6; float k = dot(t, r); t -= r * k; o += uSil[i].w * exp(-dot(t, t) / (W * W * 0.5)) * smoothstep(-0.5, 0.3, k); }
  vec3 h = q + d * uSilD.w * 1.02; float hl = dot(h, r); h -= r * hl; return vec2(s * smoothstep(-0.5, 0.3, al + clamp(x, -1.0, 1.0) * uSilD.w * dot(d, r)) + o, uSilB.z * (1.0 - smoothstep(0.7, 1.08, length(h) / uSilB.y)) * smoothstep(-0.5, 0.3, hl)); // 身子、红点、尾迹各看各的在不在水面后头：浪坡是斜的，一处在后头不等于处处在
}`;
/** 放在海面着色器最末尾：银光往白里提；红是拖鞋自己的红，照着天光亮，不往外发光。夜里天光太暗，各留一点底 */
export const SIL_MIX = /* glsl */ `if (uSil[0].w > 0.01) { vec2 g_ = silAt(vP, -V, sl * 0.35) * uSil[0].w; if (g_.x + g_.y > 0.004) { float l_ = dot(Lw, vec3(0.3, 0.5, 0.2)); col = mix(col, vec3(0.84, 0.96, 1.0) * (l_ * 0.92 + 0.05), sat(g_.x) * (0.94 - 0.3 * fm2)); col = mix(col, vec3(0.74, 0.035, 0.03) * (l_ * 0.9 + 0.035), sat(g_.y)); } }`;

export class SilverFish {
  private k = 0; private x = 1e9; private z = 0; private run = 0; private ph = 0; private age = new Float32Array(N + 1).fill(9); private px = 800; private n = 0;
  constructor(private st: Stage) {}
  place(q: Show, swells: readonly Swell[], dt: number) {
    const U = SIL.uSil.value, me = U[0]!; this.k = damp(this.k, q.on ? q.glow : 0, 9, dt); if (!q.on && this.k < 0.01) { me.w = 0; this.x = 1e9; return; }
    if (this.n++ % 30 === 0) this.px = this.st.engine.renderer.domElement.clientHeight || this.px; // 屏幕多高：问一次浏览器要重新排版，半秒问一回就够
    const far = Math.hypot(q.x - this.x, q.z - this.z); if (far > 5) { this.age.fill(9); this.run = 0; } // 换场：别从老地方拖一道光过来
    const ax = -Math.sin(q.yaw), az = -Math.cos(q.yaw), h = swellAt(swells, q.x, q.z), up = (x: number, z: number, h: number) => Math.min(q.y + h * 0.55, h - 0.55), y = up(q.x, q.z, h), dy = clamp((up(0, 0, swellAt(swells, q.x + ax, q.z + az)) - y) * 0.9, -0.8, 0.8), l = Math.hypot(1, dy); // 从浪根钻过去：跟着浪抬起来一多半，正好在浪肚子当中，可总在水面底下
    me.set(q.x, y, q.z, this.k); const c = this.st.engine.camera, D = Math.max(3, Math.hypot(c.position.x - q.x, c.position.y - y, c.position.z - q.z)), m = (2 * Math.tan((c.fov * Math.PI) / 360) * D) / this.px /* 屏上一个点在它那儿是几米 */, S = SIZE, L = Math.max(S.len[0], S.len[1] * m), W = Math.max(S.wide[0], S.wide[1] * m);
    SIL.uSilD.value.set(ax / l, dy / l, az / l, L); SIL.uSilB.value.set(W, Math.max(S.red[0], S.red[1] * m), q.red ? 1 : 0, L + N * GAP + W * 2);
    // 尾迹：走一截记一个点，左右一摆一摆；停下来就慢慢收掉
    this.ph += dt * (4 + 1.4 * q.v); if (far < 5) this.run += far; this.x = q.x; this.z = q.z; const A = this.age;
    if (this.run > GAP) { this.run = Math.min(this.run - GAP, GAP); for (let i = N; i > 1; i--) { U[i]!.copy(U[i - 1]!); A[i] = A[i - 1]!; } const s = Math.sin(this.ph) * 0.26, b = L * 0.8; U[1]!.set(q.x - ax * b - az * s, y, q.z - az * b + ax * s, 0); A[1] = 0; }
    for (let i = 1; i <= N; i++) { A[i]! += dt; U[i]!.w = this.k * 0.5 * (1 - (i - 1 + this.run / GAP) / N) * Math.exp(-1.1 * A[i]!) * Math.min(1, A[i]! * 9); }
  }
}
