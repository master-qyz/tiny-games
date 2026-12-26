// 搏鱼测试用的二十四种夹具鱼：每级三种，数值全取标准值，只用来量模拟本身。
import type { MoveRef, Species, Tier } from '../src/core/types';
import { hash, Rng } from '../src/core/rng';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import type { FightEvent, FightResult, FightSetup, FightSimApi } from '../src/sim/fight/api';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight/index';
import type { BotOpt } from '../src/sim/fight/bot';

type S = Partial<Species>;
const LEN = [0, 0.15, 0.3, 0.6, 1, 1.8, 3, 6, 12], base = SPECIES[0]!;
const make = (tier: Tier, k: string, moves: (string | MoveRef)[], strings: string[][] = [], o: S = {}): Species => ({ ...base, id: `fx${tier}${k}`, name: `夹具${tier}${k}`, tier, regions: ['qingluo'], len: [LEN[tier]! * 0.8, LEN[tier]! * 1.2], depth: [2, 20], stat: {}, moves: moves.map((m) => (typeof m === 'string' ? { id: m } : m)), strings: strings.map((seq) => ({ seq })), pow: tier, ...o });
export const FIX: Species[] = [
  make(1, 'a', ['cut', 'dash']), make(1, 'b', ['headshake', 'dash']), make(1, 'c', ['cut', 'dive']),
  make(2, 'a', ['cut', 'dash', 'leap']), make(2, 'b', ['burrow', 'dash']), make(2, 'c', ['roll', 'headshake']),
  make(3, 'a', ['reefrun', 'burrow', 'headshake'], [['headshake', 'reefrun']]), make(3, 'b', ['dash', 'leap', 'cut'], [['cut', 'dash']]), make(3, 'c', ['puffup', 'pulse', 'cut'], [['puffup', 'pulse']]),
  make(4, 'a', ['skyrun', 'leap', 'zigzag'], [['zigzag', 'skyrun']]), make(4, 'b', ['suction', 'dive', 'wrap'], [['dive', 'suction']]), make(4, 'c', ['ink', 'blink', 'dash'], [['dash', 'ink']]),
  make(5, 'a', ['bolt', 'dive', 'headshake', 'tow'], [['dive', 'bolt'], ['headshake', 'dive']]), make(5, 'b', ['wrap', 'roll', 'burrow', 'cut'], [['roll', 'wrap'], ['cut', 'burrow']]), make(5, 'c', ['shock', 'gulp', 'suction', 'dash'], [['shock', 'dash'], ['gulp', 'shock']]),
  make(6, 'a', ['bolt', 'triple', 'tow', 'cut'], [['cut', 'triple'], ['bolt', 'tow']]), make(6, 'b', ['charge', 'sweep', 'headshake', 'twist'], [['headshake', 'charge'], ['sweep', 'twist']]), make(6, 'c', ['song', 'pulse', 'mirage', 'gulp'], [['pulse', 'song'], ['gulp', 'mirage']]),
  make(7, 'a', ['charge', 'ram', 'sweep', 'tow', 'headshake'], [['headshake', 'charge'], ['sweep', 'ram'], ['headshake', 'sweep', 'tow']]), make(7, 'b', ['serpentine', 'twist', 'dive', 'stormshock', 'cut'], [['dive', 'serpentine'], ['cut', 'twist'], ['cut', 'dive', 'stormshock']]), make(7, 'c', ['sounding', 'deadweight', 'gulp', 'song', 'dash'], [['dash', 'sounding'], ['gulp', 'song'], ['dash', 'sounding', 'deadweight']]),
  make(8, 'a', ['bolt', 'tow', 'triple', 'sweep', 'wavewall', 'dive'], [['dive', 'triple'], ['sweep', 'tow'], ['dive', 'sweep', 'wavewall']]), make(8, 'b', ['chord', 'glide', 'drum', 'mirage', 'gulp', 'cut'], [['drum', 'glide'], ['cut', 'mirage'], ['cut', 'gulp', 'chord']]), make(8, 'c', ['charge', 'rebound', 'serpentine', 'counterlure', 'falsecue', 'dive'], [['dive', 'rebound'], ['charge', 'serpentine'], ['falsecue', 'dive', 'charge']]),
];
for (const s of FIX) SPECIES_MAP.set(s.id, s);
export const fishOf = (id: string, seed: number, o: { len?: number; big?: boolean } = {}) => makeFish(SPECIES_MAP.get(id)!, new Rng(seed), { region: 'qingluo', big: false, gold: false, mood: null, ...o });
export interface Played { r: FightResult; steps: number; sim: FightSimApi; ev: FightEvent[] }
/** 让机器人打完一局 */
export function play(id: string, lv: number, seed: number, o: { gear?: number; setup?: Partial<FightSetup>; opt?: BotOpt; keep?: boolean; each?: (sim: FightSimApi) => void } = {}): Played {
  const f = o.setup?.fish ?? fishOf(id, seed), sim = createFight(plainSetup(f, o.gear ?? f.pow, seed, o.setup)), b = bot(lv, seed * 7 + hash(id), o.opt), ev: FightEvent[] = []; let steps = 0;
  while (sim.state.phase !== 'done' && steps++ < 60 * 900) { sim.step(b(sim.state, sim.ctx)); const e = sim.drain(); if (o.keep) ev.push(...e); o.each?.(sim); } return { r: sim.result(), steps, sim, ev };
}
export const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)]! : NaN; };
