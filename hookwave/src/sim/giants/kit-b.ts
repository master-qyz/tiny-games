// 第二组的小件：钩点走真弦的游法、整场平移、招式改名、应对得手的赏。
import type { FightModule } from '../fight/api';
import type { MoveId, Tech } from '../../core/types';
import { clamp, wrapPi } from '../../core/math';
import { giantFight, type Deal, type Giant, type GiantDef } from './kit';

export interface Sway { /** 离船多远 */ dist: number; /** 钩点深度（负） */ depth: number; /** 左右摆的速度 */ amp?: number; om?: number; pull?: number; /** 想待在船的哪个世界方位（朝向角），不给就随它漂 */ home?: number }
/** 不直接搬鱼，只给驱动量：弦是真弦，收线能把它拉近，放线它就走远。招式进行时由招式接管 */
export function sway(g: Giant, o: Sway) {
  const S = g.S, b = S.b, f = g.s.fish, t = g.t, e = S.dh - o.dist; b.pull = clamp((o.pull ?? 0.42) - e * 0.014, 0.2, 0.72);
  b.lat = (o.amp ?? 1.4) * Math.sin(t * (o.om ?? 0.5)) * Math.sin(t * 0.17 + 1); b.vert = clamp((o.depth - f.y) * 0.8, -3, 3); b.agil = 2.4;
  if (o.home !== undefined) { const beta = Math.atan2(-S.hx, -S.hz); b.lat += clamp(wrapPi(beta - o.home) * S.dh * 0.35, -4, 4); }
}
/** 整场平移：船与钩点一起挪，弦上什么都察觉不到。用在「鱼是山、是岛」的时候——拉近的其实是船 */
export function shift(g: Giant, dx: number, dz: number) { const f = g.s.fish, b = g.s.boat; f.x += dx; f.z += dz; b.x += dx; b.z += dz; }

export type Names = Partial<Record<MoveId, [string, string]>>;
/** 发招并换上这条 Titan 自己的叫法：[招名, 应对，三个词以内] */
export function deal(g: Giant, dt: number, list: Deal[], names: Names = {}): boolean { if (!g.deal(dt, list)) return false; rename(g, names); return true; }
export function rename(g: Giant, names: Names) { const m = g.s.move, n = m && names[m.id]; if (m && n) m.def = { ...m.def, name: n[0], answer: n[1] }; }

/** 用对了手法就削掉本处一截：得手全额，化解一半。返回削了多少 */
export function reward(g: Giant, e: { tech: Tech; grade: string }, main: Partial<Record<Tech, number>>, other = 0.04): number {
  const k = (main[e.tech] ?? other) * (e.grade === 'perfect' ? 1 : e.grade === 'good' ? 0.55 : 0); if (k > 0) g.chip(k); return k;
}
/** 带收尾钩子的 Titan：post 在物理之后跑，适合整场平移 */
export function fightOf(def: GiantDef, post?: (g: Giant, dt: number) => void): FightModule {
  let g: Giant | null = null; const m = giantFight({ ...def, init(x) { g = x; def.init?.(x); } }), tick = m.tick!;
  return { ...m, tick(sim, dt, inp) { tick(sim, dt, inp); if (g && sim.state.phase !== 'done') post?.(g, dt); } };
}
/** 贴着目标走的一阶趋近 */
export const to = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** 每秒最多走 v */
export const step = (a: number, b: number, v: number, dt: number) => a + clamp(b - a, -v * dt, v * dt);
