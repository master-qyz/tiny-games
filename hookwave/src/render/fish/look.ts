// 把外观里的光泽、发光、鳞缘色等写进运行时 uniform。
import type { Model } from './model';
import type { FishUniforms } from './skin';
import { clamp, smooth } from '../../core/math';
const tone = (c: readonly number[]) => { const m = Math.max(0.05, ...c); return c.map((x) => 0.15 + (0.85 * x) / m); };
export function fillLook(u: FishUniforms, m: Model, gold: boolean): void {
  const L = m.S.look, g = L.glow, ex = m.S.ex, hot = ex.has('lavaCracks'); u.uT0.value = m.bake.t0; u.uT1.value = m.bake.t1;
  const gc = g?.col ?? (hot ? [2.4, 0.42, 0.05] : [0, 0, 0]), lum = Math.max(0.05, ...gc); u.uGlowA.value.set(gc[0] / lum, gc[1] / lum, gc[2] / lum, (g ? g.amt * (g.kind === 'all' ? 0.65 : 2.6) /* 整身都亮的，夜里按夜曝光一乘就成了白剪纸，压到看得见花纹 */ : hot ? 2.2 : 0) * Math.min(1.6, Math.max(0.6, lum)));
  const b = g ? [gc[0] / lum, gc[1] / lum, gc[2] / lum] : ex.has('crystals') && L.col.accent ? tone(L.col.accent) : [0.45, 0.95, 1]; u.uGlowB.value.set(b[0], b[1], b[2], 2.3);
  u.uLk.value.set(L.irid ?? 0, L.translucent ?? 0, m.S.detail === 0 ? 0.5 : 1, m.S.tile[0] === 'skin' ? 0.8 : 0.4);
  const pc = L.pat?.kind === 'scales' ? (L.pat.col ?? [L.col.back[0] * 0.35, L.col.back[1] * 0.35, L.col.back[2] * 0.35]) : null; u.uEdge.value.set(pc?.[0] ?? 0, pc?.[1] ?? 0, pc?.[2] ?? 0, pc ? (L.pat?.amt ?? 0.8) : 0);
  const wide = (Math.PI * (m.S.h + m.S.w) * 0.5 * m.S.len) / Math.max(1, m.S.rows / 8); u.uBig.value.set(smooth(3, 12, m.S.len) * (m.S.tile[0] === 'skin' ? 0.5 : 0.9), clamp(Math.sqrt(wide / 1.3), 1, 8), 0, 0); const girth = m.S.plan === 'ray' ? m.S.w * 0.5 : (Math.PI * (m.S.h + m.S.w)) / 4; u.uBig.value.z = girth * girth; // z：半围长与身长之比的平方，波形按它把线画得一样粗
  // wide 为一格鳞纹贴图的实际宽度（米）
  // 均衡器条与波形只画在放样身体与乌贼、章鱼的外套上（那里有沿身长、绕体周的坐标），其余体型走烘焙版
  const k = m.S.neon, p = L.pat, S = m.S, ray = S.plan === 'ray'; u.uNe.value.set(k, p?.scale ?? (k === 1 ? 12 : 4), p?.amt ?? 0.9, S.rows / 8);
  const nc = p?.col ?? (g ? [gc[0] / lum, gc[1] / lum, gc[2] / lum] : L.col.fin); u.uNeC.value.set(nc[0], nc[1], nc[2], (S.seed % 61) * 0.1); const sq = S.plan === 'squid' || S.plan === 'octo'; if (k) u.uNeR.value.set(sq ? 0.05 : ray ? 0.09 : S.gill + 0.012, sq ? 0.46 : ray ? 0.44 : S.end - (S.end > 0.95 ? 0.1 : 0.045), ray ? 0.02 : 0.76, ray ? 0.42 : 0.2); if (ray) [u.uNeR.value.z, u.uNeR.value.w] = [0.03, 0.44];
  if (k === 2) { const r = u.uNeR.value; u.uNe.value.y = Math.min(u.uNe.value.y, (r.y - r.x) / (Math.abs(r.z - r.w) * girth * 0.72)); } // 波太密就成了锯齿：波长至少是振幅的三倍
  // 珠光的两头：背色与鳍色。银鱼本身没有色相，光转色相转不出东西
  const nrm = (c: readonly number[], v: { set(x: number, y: number, z: number): unknown }) => { const q = Math.max(0.05, ...c); v.set(0.3 + (0.95 * c[0]!) / q, 0.3 + (0.95 * c[1]!) / q, 0.3 + (0.95 * c[2]!) / q); }; nrm(L.col.back, u.uIrA.value); nrm(L.col.fin, u.uIrB.value);
  u.uFb.value.y = gold ? 1 : 0; u.uHi.value.set(m.hinge[0], m.hinge[1], 1, 1);
}
