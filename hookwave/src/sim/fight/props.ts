// 场上物件：浮桶、网、水雷、冰面……最多十二个，回调沿用放置者的视图。
import type { Prop, PropHooks } from './api';
import type { View } from './ctx';
import type { Sim } from './sim';
interface Priv { v: View; on?: PropHooks; nest: number; next: number; near: number }
const PRIV = new WeakMap<Prop, Priv>(); const IDS = new WeakMap<Sim, number>();
export function addProp(S: Sim, v: View, kind: string, dur: number, at?: { x: number; y: number; z: number }, val?: number, on?: PropHooks): Prop {
  const f = S.state.fish, id = (IDS.get(S) ?? 0) + 1; IDS.set(S, id); const q = at ?? (on?.follow === 'boat' ? { x: S.state.boat.x, y: 0, z: S.state.boat.z } : f), p: Prop = { id, kind, x: q.x, y: q.y, z: q.z, t: 0, dur: Math.max(0.05, dur) }; if (val !== undefined) p.v = val;
  const a = S.state.props; if (a.length >= 12) close(S, a.shift()!); a.push(p); PRIV.set(p, { v, on, nest: S.ctxs.nest, next: on?.every ?? 0, near: 0 }); return p;
}
function close(S: Sim, p: Prop) { const q = PRIV.get(p); if (q?.on?.end) S.ctxs.within(q.nest, q.v, (c) => q.on!.end!(c, p)); PRIV.delete(p); }
/** near：鱼进入 r 内触发，赖着不走时每 0.5 秒再触发一次。想提前收掉物件就把 p.t 设成 p.dur */
export function propsStep(S: Sim, dt: number) {
  const a = S.state.props; if (!a.length) return; const s = S.state, f = s.fish, live = s.phase === 'fight' || s.phase === 'broken';
  for (let i = 0; i < a.length; i++) {
    const p = a[i]!, q = PRIV.get(p); p.t += dt; if (!q) { a.splice(i--, 1); continue; } const o = q.on;
    if (o?.follow === 'fish') { p.x = f.x; p.z = f.z; } else if (o?.follow === 'boat') { p.x = s.boat.x; p.z = s.boat.z; }
    if (live && o?.near) { q.near -= dt; const r = (o.r ?? 3) + f.inst.len * 0.3, dx = f.x - p.x, dz = f.z - p.z; if (dx * dx + dz * dz < r * r) { if (q.near <= 0) { q.near = 0.5; S.ctxs.within(q.nest, q.v, (c) => o.near!(c, p)); } } else q.near = 0; }
    if (live && o?.pulse && o.every && o.every > 0 && p.t >= q.next) { q.next += Math.max(0.05, o.every); S.ctxs.within(q.nest, q.v, (c) => o.pulse!(c, p)); }
    if (s.phase === 'done') return; if (p.t >= p.dur) { const k = a.indexOf(p); if (k >= 0) a.splice(k, 1); i = Math.min(i, k < 0 ? i : k) - 1; close(S, p); }
  }
}
