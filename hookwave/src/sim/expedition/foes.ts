// 对手：哪一层、哪片海、遇见谁，多学了哪几招，天是什么脸色。
import type { MoveRef, RegionDef, RegionId, Species, SpeciesId, WeatherId } from '../../core/types';
import type { Rng } from '../../core/rng';
import { REGIONS } from '../../data/regions';
import { SPECIES, SPECIES_MAP } from '../../data/species';
import { makeFish } from '../fight';
import { TTK, type FishInstance } from '../fight/api';
import type { Foe, Scene } from './api';
import { GEAR } from './deck';
import type { Heat } from './tiers';

/** 各层体型级与强度偏移。偏移是机器人跑出来的：正为比你壮 */
export const TUNE = {
  tier: { fish: [[3, 4], [4, 5], [5, 6]], elite: [5, 6, 7] } as { fish: [number, number][]; elite: number[] },
  pow: { fish: [-0.35, 0, 0.1], elite: [0.2, 0.35, 0.3], lord: [0.3, 0.5, 0.6], giant: 0.6 },
  /** 海主与影子的标准时长（秒），按它折算「影」有多虚 */
  sec: { lord: [135, 158, 165], giant: 208 }, /** 你挨的弦伤倍率：越往后越实在 */ soft: { fish: [0.9, 0.86, 0.86], elite: [0.75, 0.72, 0.77], lord: [0.61, 0.66, 0.69], giant: [1.35, 1.35, 1.35] } as Record<Foe['kind'], number[]>,
};
/** 可以多学的招，前半简单后半刁钻 */
const EXTRA = ['cut', 'dash', 'leap', 'dive', 'charge', 'headshake', 'roll', 'reefrun', 'gulp', 'pulse', 'shock', 'zigzag', 'burrow', 'ink', 'wrap', 'song', 'sweep', 'hookthrow', 'bolt', 'twist', 'feign', 'falsecue', 'mirage', 'rebound', 'offbeat', 'glide', 'triple', 'stormshock', 'counterlure', 'serpentine'];
const learn = (s: Species, rng: Rng, n: number, layer: number): MoveRef[] => { const pool = rng.shuffle(EXTRA.slice(0, 13 + layer * 8).filter((m) => !s.moves.some((x) => x.id === m))); return pool.slice(0, n).map((id) => ({ id: id as MoveRef['id'], w: 1 })); };
const catchable = (r: RegionId, lo: number, hi: number) => SPECIES.filter((s) => s.regions.includes(r) && s.tier >= lo && s.tier <= hi && s.tier < 9);

export interface FoeOpt { layer: number; region: RegionId; heat: Heat; /** 奇物加的 */ moves?: number; big?: boolean; avoid?: SpeciesId[]; fog?: boolean }
/** 造一条。kind 决定体型、强度与招数；同一个 rng 状态永远造出同一条 */
export function makeFoe(kind: Foe['kind'], rng: Rng, o: FoeOpt): Foe {
  const R = REGIONS[o.region], { layer, heat } = o, seed = Math.floor(rng.next() * 2 ** 31); let s: Species;
  if (kind === 'lord') s = SPECIES_MAP.get(R.lord ?? REGIONS.sunny.lord!)!;
  else if (kind === 'giant') s = SPECIES_MAP.get(R.giant!)!;
  else { const [lo, hi] = kind === 'elite' ? [TUNE.tier.elite[layer]!, TUNE.tier.elite[layer]!] : TUNE.tier.fish[layer]!; let list = catchable(o.region, lo, hi); if (!list.length) list = catchable(o.region, lo - 1, hi + 1); const fresh = list.filter((x) => !o.avoid?.includes(x.id)); s = rng.pick(fresh.length ? fresh : list); }
  const big = kind === 'elite' || (kind === 'lord' && !!heat.lordBig) || (kind === 'fish' && !!o.big), pow = GEAR[layer]! + heat.pow + (kind === 'elite' ? heat.elitePow : kind === 'fish' ? 0 : heat.lordPow) + (kind === 'giant' ? TUNE.pow.giant : TUNE.pow[kind][layer]!);
  const fish: FishInstance = { ...makeFish(s, rng, { region: o.region, big, gold: kind === 'fish' ? undefined : false, ...(heat.mood && kind === 'fish' ? { mood: rng.pick(['lie', 'jing', 'chen', 'ao', 'juan'] as const) } : {}) }), pow };
  // 精力按本级时长与底子折算；影子只有真身的一小截
  const thin = kind === 'lord' || kind === 'giant' ? (TTK[s.tier]! * (s.stat.stam ?? 1) * (big ? 1.15 : 1)) / (kind === 'lord' ? TUNE.sec.lord[layer]! : TUNE.sec.giant) : 1;
  const extra = (o.moves ?? 0) + (kind === 'fish' ? heat.fish : kind === 'elite' ? heat.elite : heat.lord), sky = weatherFor(R, s, rng, o.fog), zone = zoneFor(R, s, kind, rng);
  return { sp: s.id, kind, fish, moves: learn(s, rng, extra, layer), thin, weather: sky, time: timeFor(R, s, rng), zone, ...(o.fog ? { fog: true } : {}), seed };
}
function weatherFor(R: RegionDef, s: Species, rng: Rng, fog?: boolean): WeatherId { if (fog) return 'mist'; const ok = R.weather.filter((w) => !s.weathers?.length || s.weathers.includes(w.id)); return rng.weighted(ok.length ? ok : R.weather, (w) => w.w)!.id; }
const SLOT: Record<string, [number, number]> = { dawn: [5.4, 7.6], day: [9, 16], dusk: [17.3, 19.4], night: [21, 26] };
function timeFor(R: RegionDef, s: Species, rng: Rng): number { if (R.sky.lockTime !== undefined) return R.sky.lockTime; const [a, b] = SLOT[rng.pick(s.times?.length ? s.times : ['dawn', 'day', 'day', 'dusk', 'night'])]!; return Math.round((rng.range(a, b) % 24) * 10) / 10; }
/** 有自己地盘的天物住哪个钓点；没写的在最深处 */
export const GIANT_ZONE: Partial<Record<SpeciesId, string>> = { mossback: 'y6', whiteout: 's6' };
function zoneFor(R: RegionDef, s: Species, kind: Foe['kind'], rng: Rng): string {
  const open = R.zones.filter((z) => !z.secret), deep = [...open].sort((a, b) => b.depth - a.depth); if (kind === 'giant') return (R.zones.find((z) => z.id === GIANT_ZONE[s.id]) ?? deep[0]!).id; if (kind === 'lord') return deep[0]!.id;
  const fit = open.filter((z) => s.zones.includes(z.kind)); return rng.pick(fit.length ? fit : open).id;
}
export function sceneOf(f: Foe, region: RegionId): Scene { const z = REGIONS[region].zones.find((q) => q.id === f.zone) ?? REGIONS[region].zones[0]!; return { region, weather: f.weather, time: f.time, zone: z.id, at: { x: z.x, z: z.z }, depth: z.depth }; }
/** 留饵：来吃眼前这条的。每多一环比上一环壮一点 */
export function comers(prey: SpeciesId, region: RegionId, rng: Rng, pow: number): FishInstance[] {
  const p = SPECIES_MAP.get(prey); if (!p || p.tier >= 8) return [];
  const all = SPECIES.filter((s) => s.regions.includes(region) && s.tier < 9 && s.tier >= p.tier && s.tier <= p.tier + 2 && s.id !== prey), eats = all.filter((s) => s.eats?.some((e) => e === p.clan || e === p.id)), list = rng.shuffle([...(eats.length ? eats : all.filter((s) => s.tier > p.tier))]);
  return list.slice(0, 2).map((s) => ({ ...makeFish(s, rng, { region, gold: false }), pow }));
}

// ───── 三片海 ─────
const NEAR: RegionId[] = ['sunny', 'stacks', 'ember', 'rustwater'], MID: RegionId[] = ['stacks', 'ember', 'rustwater', 'voltage', 'neon', 'aurora'], SHADOW: RegionId[] = ['stacks', 'ember', 'rustwater', 'voltage', 'neon', 'aurora'];
/** 第三片海先定（影子住哪儿就是哪儿），再往回挑两片不重样的 */
export function pickRegions(rng: Rng, unlocked?: RegionId[]): RegionId[] {
  const c = rng.pick(SHADOW), mid = [...MID, ...(unlocked?.includes('hush') ? (['hush'] as RegionId[]) : [])].filter((x) => x !== c), b = rng.pick(mid), a = rng.pick(NEAR.filter((x) => x !== c && x !== b)); return [a, b, c];
}
