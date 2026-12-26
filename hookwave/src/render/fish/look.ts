// 把外观里的光泽、发光、鳞缘色等写进运行时 uniform。
import type { Model } from './model';
import type { FishUniforms } from './skin';
import { clamp, smooth } from '../../core/math';
const tone = (c: readonly number[]) => { const m = Math.max(0.05, ...c); return c.map((x) => 0.15 + (0.85 * x) / m); };
export function fillLook(u: FishUniforms, m: Model, gold: boolean): void {
  const L = m.S.look, g = L.glow, ex = m.S.ex, hot = ex.has('lavaCracks'); u.uT0.value = m.bake.t0; u.uT1.value = m.bake.t1;
  const gc = g?.col ?? (hot ? [2.4, 0.42, 0.05] : [0, 0, 0]), lum = Math.max(0.05, ...gc); u.uGlowA.value.set(gc[0] / lum, gc[1] / lum, gc[2] / lum, (g ? g.amt * 2.6 : hot ? 2.2 : 0) * Math.min(1.6, Math.max(0.6, lum)));
  const b = g ? [gc[0] / lum, gc[1] / lum, gc[2] / lum] : ex.has('lantern') ? [1, 0.5, 0.14] : ex.has('halo') ? [1, 0.66, 0.22] : ex.has('crystals') && L.col.accent ? tone(L.col.accent) : [0.45, 0.95, 1]; u.uGlowB.value.set(b[0], b[1], b[2], 2.3);
  u.uLk.value.set(L.irid ?? 0, L.translucent ?? 0, m.S.detail === 0 ? 0.5 : 1, m.S.tile[0] === 'skin' ? 0.8 : 0.4);
  const pc = L.pat?.kind === 'scales' ? (L.pat.col ?? [L.col.back[0] * 0.35, L.col.back[1] * 0.35, L.col.back[2] * 0.35]) : null; u.uEdge.value.set(pc?.[0] ?? 0, pc?.[1] ?? 0, pc?.[2] ?? 0, pc ? (L.pat?.amt ?? 0.8) : 0);
  const wide = (Math.PI * (m.S.h + m.S.w) * 0.5 * m.S.len) / Math.max(1, m.S.rows / 8); u.uBig.value.set(smooth(3, 12, m.S.len) * (m.S.tile[0] === 'skin' ? 0.5 : 0.9), clamp(Math.sqrt(wide / 1.3), 1, 8), 0, 0); // wide 为一格鳞纹贴图的实际宽度（米）
  u.uFb.value.y = gold ? 1 : 0; u.uHi.value.set(m.hinge[0], m.hinge[1], 1, 1);
}
