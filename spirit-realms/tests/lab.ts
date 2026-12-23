/** 战斗测试场：只推进战斗/采集/物品等必要系统，平地，无野怪干扰 */
import { boot } from './helpers';
import { combatSystem } from '../src/sim/combat';
import { gatherSystem } from '../src/sim/systems/gather';
import { itemsSystem } from '../src/sim/systems/items';
import { farmSystem } from '../src/sim/systems/farm';
import { svc } from '../src/sim/services';
import { injectDefs, SPECIES } from '../src/shared/data';
import type { CastCtx, BeastEnt, PlayerEnt, Unit } from '../src/sim/ents';
import type { World } from '../src/sim/world';
import type { FxEvent } from '../src/shared/protocol';
import type { Element, SkillOp, SpeciesDef } from '../src/shared/types';

const dummyDef: SpeciesDef = { ...SPECIES[0], id: 'dummy', name: '木桩' }; injectDefs('species', [dummyDef]);
/** 找一块半径 r 内起伏很小、无水无虚空的平地 */
export function flat(w: World, r = 14): [number, number] {
  let best: [number, number] = [0, 0], bd = 1e9;
  for (let i = 0; i < 900; i++) {
    const a = i * 2.39996, d = Math.sqrt(i) * 5; const x = Math.sin(a) * d, z = Math.cos(a) * d; if (w.isWater(x, z) || w.isVoid(x, z)) continue; const h = w.terrain.height(x, z); let v = 0, bad = false;
    for (let k = 0; k < 16; k++) for (const q of [0.4, 0.75, 1]) { const px = x + Math.sin(k / 16 * 6.283) * r * q, pz = z + Math.cos(k / 16 * 6.283) * r * q; if (w.isWater(px, pz) || w.isVoid(px, pz)) bad = true; v = Math.max(v, Math.abs(w.terrain.height(px, pz) - h)); }
    let solid = false; w.cols.query(x, z, r, () => { solid = true; }); if (!bad && !solid && v < bd) { bd = v; best = [x, z]; }
  }
  return best;
}
export interface Lab { w: World; p: PlayerEnt; ps: PlayerEnt[]; x: number; z: number; run: (sec: number) => void; dummy: (dx: number, dz: number, o?: Partial<BeastEnt>) => BeastEnt; cast: (ops: SkillOp[], o?: Partial<CastCtx>, src?: Unit | null) => CastCtx; fx: FxEvent[]; clear: () => void; b: ReturnType<typeof boot> }
export function lab(n = 1, seed = 42): Lab {
  const b = boot(n, seed), w = b.w(); b.game.systems = [combatSystem, gatherSystem, itemsSystem, farmSystem];
  for (const e of [...w.ents.values()]) if (e.kind !== 'player') w.remove(e); w.weather = 'clear';
  const [x, z] = flat(w); b.ps.forEach((p, i) => { p.x = x + i * 1.2; p.z = z; p.y = w.terrain.height(p.x, p.z); p.rot = 0; w.reindex(p); });
  const fx: FxEvent[] = [], raw = w.fx.bind(w); w.fx = (e, a, c, d) => { fx.push(e); raw(e, a, c, d); };
  const L: Lab = {
    w, p: b.p, ps: b.ps, x, z, b, fx, run: sec => b.run(sec),
    dummy: (dx, dz, o = {}) => {
      const e = svc.spawnBeast(w, 'dummy', 1, x + dx, z + dz, { shiny: false }), stats = { maxHp: 5000, atk: 20, def: 10, spi: 20, mods: {} };
      Object.assign(e, { y: w.terrain.height(e.x, e.z), radius: 0.6, height: 1.4, hp: 5000, base: { ...stats, mods: {} }, stats, element: undefined, element2: undefined, ...o }); return e;
    },
    cast: (ops, o = {}, src = b.p) => { const c = svc.makeCtx(src, (o.element ?? 'fire') as Element, { key: 'weapon', atk: 100, spi: 100, ax: x, ay: w.terrain.height(x, z + 6), az: z + 6, rot: 0, ...o }); svc.castOps(w, src, ops, c); return c; },
    clear: () => { for (const e of [...w.ents.values()]) if (e.kind !== 'player') w.remove(e); w.state.combat = undefined; fx.length = 0; b.p.x = x; b.p.z = z; b.p.y = w.terrain.height(x, z); b.p.statuses = []; b.p.buffs = []; b.p.gauges = {}; b.p.hp = b.p.stats.maxHp; w.reindex(b.p); },
  };
  return L;
}
