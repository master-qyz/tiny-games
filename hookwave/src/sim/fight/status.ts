// 鱼身上的状态：叠层、冻结与递减、跨派反应、持续伤害、拆招引爆。
import { clamp } from '../../core/math';
import { GREAT_RESIST, REACT, STATUS } from '../../data/statuses';
import type { StatusId } from './api';
import type { Sim } from './sim';

const find = (S: Sim, id: StatusId) => { for (const x of S.state.fish.statuses) if (x.id === id) return x; return undefined; };
export const stacksOf = (S: Sim, id: StatusId) => find(S, id)?.stacks ?? 0;
const great = (S: Sim) => S.state.fish.inst.tier >= 9;
export const eff = (S: Sim) => S.st.status * (great(S) ? GREAT_RESIST.eff : 1);

export function addStatus(S: Sim, id: StatusId, n: number, dur?: number) {
  const R = STATUS[id], f = S.state.fish; if (!R || !(n > 0) || !Number.isFinite(n) || S.state.broken?.spent) return;
  if (id === 'chill') {
    if (S.frozen()) return; n *= Math.pow(R === STATUS.chill ? STATUS.freeze.k.dimin! : 1, S.ai.froze);
    const b = find(S, 'burn'); if (b) { const k = Math.min(b.stacks, n); drop(S, 'burn', k); n -= k; S.damage(REACT.chillBurn * k, 'react', { tags: ['ice', 'fire'] }); S.fx('water.burst', k / 5); if (n <= 0) return; }
  } else if (id === 'burn') { const c = find(S, 'chill'); if (c) { const k = Math.min(c.stacks, n); drop(S, 'chill', k); n -= k; S.damage(REACT.chillBurn * k, 'react', { tags: ['ice', 'fire'] }); S.fx('water.burst', k / 5); if (n <= 0) return; } }
  const ctl = id === 'freeze' || id === 'snare' || id === 'chill', d = (dur && dur > 0 ? dur : R.dur) * (ctl && great(S) ? GREAT_RESIST.dur : 1); let x = find(S, id); const fresh = !x;
  if (x) { x.stacks = Math.min(R.max, x.stacks + n); x.dur = Math.max(id === 'freeze' ? x.dur - x.t : 0, d); x.t = 0; } else { x = { id, stacks: Math.min(R.max, n), t: 0, dur: d }; f.statuses.push(x); }
  S.emit({ k: 'status', id, stacks: x.stacks, on: true });
  if (id === 'chill' && x.stacks >= R.max - 1e-6) { drop(S, 'chill'); addStatus(S, 'freeze', 1); return; }
  if (id === 'freeze' && fresh) { S.ai.froze = Math.min(4, S.ai.froze + 1); S.ai.frozeT = 0; if (S.run && S.run.m.phase !== 'end') S.ai.freezeCancel = true; S.ctxs.fire0('frozen'); }
  S.ctxs.fire1('status', { id, stacks: x.stacks });
}
export function drop(S: Sim, id: StatusId, n = Infinity) { const a = S.state.fish.statuses; for (let i = 0; i < a.length; i++) if (a[i]!.id === id) { const x = a[i]!; x.stacks -= n; if (x.stacks <= 1e-6 || n === Infinity) { a.splice(i, 1); S.emit({ k: 'status', id, stacks: 0, on: false }); } return; } }
export function consume(S: Sim, id: StatusId, n?: number) { const x = find(S, id); if (!x) return 0; const k = Math.min(x.stacks, n ?? Infinity); drop(S, id, k >= x.stacks ? Infinity : k); return k; }
/** 拆招引爆电荷 */
export function detonate(S: Sim, perfect: boolean) {
  const x = find(S, 'charge'); if (!x) return; const n = perfect ? x.stacks : Math.max(1, Math.floor(x.stacks / 2)), m = S.frozen() ? REACT.frozenCharge : 1; consume(S, 'charge', n);
  const e = eff(S); S.damage(STATUS.charge.k.dmg! * n * m * e, 'charge', { tags: ['thunder'], crit: 'roll' }); S.posture(STATUS.charge.k.posture! * n * m * e, 'charge'); S.fx('thunder.burst', clamp(n / 8, 0.4, 2));
}
/** 标记：下一次技能或顿竿的伤害加成，返回倍率 */
export const markAmp = (S: Sim) => 1 + STATUS.mark.k.amp! * stacksOf(S, 'mark') * eff(S);
export function statusStep(S: Sim, dt: number) {
  const a = S.state.fish.statuses, ai = S.ai; if (ai.froze > 0 && !S.frozen() && (ai.frozeT += dt) >= STATUS.freeze.k.recover!) { ai.froze--; ai.frozeT = 0; }
  if (!a.length) return; const live = S.state.phase === 'fight' || S.state.phase === 'broken'; let dot = 0, tag = 'bleed';
  for (let i = a.length - 1; i >= 0; i--) {
    const x = a[i]!; x.t += dt;
    if (live && x.id === 'bleed') { const z = S.state.line.zone; dot += STATUS.bleed.k.dps! * x.stacks * (z === 'red' || z === 'over' ? STATUS.bleed.k.redMul! : 1) * (stacksOf(S, 'fear') > 0 ? REACT.bleedFear : 1); }
    else if (live && x.id === 'burn') { dot += STATUS.burn.k.dps! * x.stacks; tag = 'burn'; x.stacks -= STATUS.burn.k.decay! * dt; if (S.state.fish.y < -STATUS.burn.k.douse!) x.stacks = 0; }
    if (x.t >= x.dur || x.stacks <= 0.01) { a.splice(i, 1); S.emit({ k: 'status', id: x.id, stacks: 0, on: false }); }
  }
  if (dot > 0) { ai.dot += dot * dt; if ((ai.dotT += dt) >= 0.5) { ai.dotT = 0; const v = ai.dot; ai.dot = 0; S.damage(v * eff(S), tag, { tags: ['dot'] }); } }
}
