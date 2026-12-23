/** 世界生成入口。结果是纯数据且只读，按 (def, seed, tier) 缓存最近若干份。细节见 docs/WORLDGEN.md */
import type { CreateTerrain, Terrain } from './terrain';
import type { RealmDef, WorldDef } from './types';
import { buildWorld } from './worldgen/layout';
import { buildRealm } from './worldgen/realms';
import { STYLES } from './worldgen/styles';

const cache = new WeakMap<WorldDef | RealmDef, Map<string, Terrain>>();
export const createTerrain: CreateTerrain = (def, seed, tier) => {
  let m = cache.get(def); if (!m) cache.set(def, m = new Map()); const k = seed + ':' + (tier ?? 0), hit = m.get(k); if (hit) return hit;
  const t = STYLES[def.terrain.style] ? buildWorld(def as WorldDef, seed) : buildRealm(def as RealmDef, seed, tier ?? 1);
  if (m.size >= 4) m.delete(m.keys().next().value!); m.set(k, t); return t;
};
