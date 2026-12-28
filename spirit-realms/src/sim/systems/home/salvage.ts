/**
 * 搬上浮岛的善后（reseat 之后、每界一次）：盖在旧边界山体上的零星屋舍，差一点的落回地面；悬在崖外、被土石埋住的整件拆下。
 * 材料全额，连同箱里的东西、在制的料、田里的种一并记进屋主的 owed，由行囊系统送到手里（人在不在线都一样）。
 */
import type { ItemStack } from '../../../shared/types';
import type { BldEnt } from '../../ents';
import type { World } from '../../world';
import { footprint, isSlab, quarterOf, snapBuilding, supported } from '../../../shared/building';
import { getCrop } from '../../../shared/data';
import { home, pile, type Plot } from './common';
import { harvest, removePlot, ripe } from './plots';
import { envOf, placeOf, removeBld } from './structure';

/** 离中心这么近的地面一寸没动，不用查 / 离脚下只差这么点就直接落稳 */
const EDGE = 185, NUDGE = 0.8;
export function salvage(w: World) {
  const save = w.game.save, st = save.worldState, mark = `${w.key}:isle`, t = w.terrain; if (!t.core || st[mark] === 2) return; st[mark] = 2;
  const h = home(w), env = envOf(w), far = (e: { x: number; z: number }) => Math.hypot(e.x, e.z) > EDGE, left = [...h.all].filter(e => !e.data.world && far(e)).sort((a, b) => a.y - b.y); const lost = new Map<string, number>();
  const owe = (pid: string, s: ItemStack) => { const p = save.players[pid] ?? Object.values(save.players)[0]; if (p && s.n > 0) pile(p.owed ??= [], s.id, s.n, s.q, Infinity); }, note = (pid: string) => lost.set(pid, (lost.get(pid) ?? 0) + 1);
  /** 庄稼：熟了的收下，没熟的退种子 */
  const clear = (q: Plot) => { if (ripe(q)) harvest(w, q, { quiet: true, sink: s => owe(q.owner, s) }); const c = q.crop && getCrop(q.crop); if (c) owe(q.owner, { id: c.seed, n: 1 }); removePlot(w, q); };
  const buried = (e: BldEnt) => { const [hx, hz] = footprint(e.def, quarterOf(e.rot)), y1 = e.y + e.def.size[1]; return t.height(e.x, e.z) > (isSlab(e.def) ? y1 + 0.1 : e.y + Math.min(1.2, e.def.size[1] * 0.6)) || t.solids.some(s => !s.decor && Math.abs(s.x - e.x) < s.hx + hx - 0.2 && Math.abs(s.z - e.z) < s.hz + hz - 0.2 && s.y0 < y1 - 0.1 && s.y1 > e.y + 0.1); };
  const drop = (e: BldEnt) => {
    for (const q of [...h.plots]) if (q.bld === e.id) clear(q);
    h.sink = s => owe(e.owner, s); try { removeBld(w, e, null); } finally { h.sink = undefined; } for (const c of e.def.cost) owe(e.owner, { id: c.id, n: c.n }); note(e.owner);
  };
  for (let again = true, k = 0; again && k < 60; k++) {   // 拆掉一件，靠它撑着的也跟着悬空：查到没有变化为止
    again = false;
    for (const e of left) {
      if (e.dead) continue; if (buried(e)) { drop(e); again = true; continue; } if (supported(e.def, placeOf(e), env, e.id)) continue;
      const q = snapBuilding(e.def, e.x, e.y, e.z, quarterOf(e.rot), { ...env, blds: (x, z, r) => env.blds(x, z, r).filter(b => b.id !== e.id) }), d = q.y - e.y;
      if (!w.isVoid(e.x, e.z) && Math.abs(d) <= NUDGE && Math.hypot(q.x - e.x, q.z - e.z) < 0.01 && supported(e.def, q, env, e.id)) { e.y = q.y; for (const k of h.plots) if (k.bld === e.id) { k.y += d; w.touch(k); } w.touch(e); } else drop(e); again = true;
    }
  }
  for (const q of [...h.plots]) if (q.bld === undefined && far(q) && w.isVoid(q.x, q.z)) { clear(q); note(q.owner); }
  for (const [pid, n] of lost) { const p = save.players[pid]; if (p) (p.marks ??= {}).salvage = (p.marks.salvage ?? 0) + n; }
}
