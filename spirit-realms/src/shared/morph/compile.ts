import type { BeastInst, CompiledLoadout, Loadout } from '../types';
export interface CompileOpts { playerLv: number; combo?: string }
/** 灵阵编译：纯函数，sim 与 UI 共用。占位，待实现 */
export function compileLoadout(_beasts: BeastInst[], _loadout: Loadout, _o: CompileOpts): CompiledLoadout {
  return { basic: { type: 'fist', element: 'wood', combo: [], atk: 0, procs: [] }, skills: {}, resonances: [], stats: {}, procs: [], flat: { hp: 0, atk: 0, def: 0, spi: 0 } };
}
