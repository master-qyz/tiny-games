import type { CreateTerrain } from './terrain';
import { fbm } from './math';
/** 占位实现，待世界生成模块替换 */
export const createTerrain: CreateTerrain = (def, seed) => {
  const half = def.size / 2, s = def.terrain;
  const height = (x: number, z: number) => (fbm(x / s.scale, z / s.scale, seed) - 0.4) * s.amp;
  return {
    size: def.size, half, water: s.water, void: s.void ?? null, height,
    slope: (x, z) => Math.min(1, Math.hypot(height(x + 0.5, z) - height(x - 0.5, z), height(x, z + 0.5) - height(x, z - 0.5))),
    biome: () => 'grass', solids: [], pois: [{ kind: 'spawn', x: 0, y: height(0, 0), z: 0, r: 5 }],
  };
};
