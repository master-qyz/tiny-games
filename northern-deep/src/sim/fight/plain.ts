// 白板构筑：没有谱、没有魄，只按装备阶给出「成型构筑」应有的增伤。测试、机器人与新内容试手用。
import type { EnvState, RegionId } from '../../core/types';
import { BASE_STATS, BUILD_EXPECT, foldStats, type FightSetup, type FishInstance, type Loadout, type StatMods } from './api';
export function plainLoadout(gear: number, extra: Partial<Loadout> = {}): Loadout {
  const i = Math.max(1, Math.min(10, gear)), f = Math.floor(i), a = BUILD_EXPECT[f]!, b = BUILD_EXPECT[f + 1] ?? a, mods: StatMods[] = [{ power: { mul: a + (b - a) * (i - f) } }, ...(extra.mods ?? [])];
  return { gear, songs: [], actives: [], passives: [], schools: {}, companions: [], look: { rod: '', reel: '', line: '' }, ...extra, mods, stats: foldStats(BASE_STATS, mods.map((m) => ({ m })), extra.uncapped) };
}
export const plainEnv = (region: RegionId = 'qingluo'): EnvState => ({ region, time: 12, sunDir: [0.3, 0.9, 0.2], moonDir: [0, -1, 0], weather: 'clear', next: 'clear', mix: 0, cloud: 0.2, rain: 0, snow: 0, fog: 0, lightning: 0, aurora: 0, ash: 0, wind: 4, windDir: 0.6, slot: 'day' });
export const plainSetup = (fish: FishInstance, gear: number, seed: number, o: Partial<FightSetup> = {}): FightSetup => ({ fish, loadout: plainLoadout(gear), env: plainEnv(o.region), region: 'qingluo', seed, boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 2, z: -12 - Math.min(14, fish.len * 1.5), depth: 5 }, floor: 28, ...o });
