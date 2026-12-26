// 替代解：流派与鱼魄给的另一条路。姿势类按发动段里保持的比例算。
import type { Tech } from '../../../core/types';
import type { Grade } from '../api';
import { quiet, type Run } from '../kit';
import type { Sim } from '../sim';
const holds = (S: Sim, r: Run, a: string): boolean => {
  const i = S.inp, n = r.m.need, l = i.lean;
  switch (a) {
    case 'hold': return S.state.line.tension >= S.st.sweetHi - 0.03;
    case 'give': return i.give; case 'still': return quiet(S); case 'chase': return i.reel;
    case 'oppose': return n ? l[0] * n[0] + l[1] * n[1] >= 0.6 : l[0] * -r.side >= 0.6;
    case 'bow': return l[1] <= -0.5 && !i.reel; case 'hoist': return l[1] >= 0.5 && i.reel;
    case 'steer': return l[0] * r.side >= 0.6; // 以船代竿：顺着它跑的方向打
    default: return false;
  }
};
export function altTick(S: Sim, r: Run, dt: number): boolean { const a = r.m.alts!; let any = false; for (let i = 0; i < a.length; i++) if (holds(S, r, a[i]!)) { r.alt[i] = (r.alt[i] ?? 0) + dt; any = true; } return any; }
export function altGrade(r: Run): [Grade, Tech | 'parry' | 'hold'] {
  const a = r.m.alts!, k = r.m.ease ?? 1, T = Math.max(0.2, r.m.t); let best: Grade = 'miss', via: Tech | 'parry' | 'hold' = a[0]!;
  for (let i = 0; i < a.length; i++) { const q = ((r.alt[i] ?? 0) / T) * k, h = a[i] === 'hold', g: Grade = q >= (h ? 0.8 : 0.85) ? 'perfect' : q >= (h ? 0.5 : 0.6) ? 'good' : 'miss'; if (g === 'perfect' && best !== 'perfect') { best = g; via = a[i]!; } else if (g === 'good' && best === 'miss') { best = g; via = a[i]!; } } return [best, via];
}
