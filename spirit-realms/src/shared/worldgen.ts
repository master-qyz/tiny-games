/** 世界生成入口。结果是纯数据且只读，按 (def, seed, tier) 缓存最近若干份。细节见 docs/WORLDGEN.md */
import type { CreateTerrain, Terrain } from './terrain';
import type { RealmDef, WorldDef } from './types';
import { buildWorld } from './worldgen/layout';
import { buildRealm } from './worldgen/realms';
import { STYLES } from './worldgen/styles';

interface Shelf { done: Map<string, Terrain>; jobs: Map<string, Generator<void, Terrain>> }
const shelves = new WeakMap<WorldDef | RealmDef, Shelf>();
/** 推进一份地形的生成，约占用 ms 毫秒：完成返回地形，否则返回 null，下次接着做。整份地形要数百毫秒，联机服务器据此摊到多帧，免得全服一顿 */
export function stepTerrain(def: WorldDef | RealmDef, seed: number, tier: number | undefined, ms: number): Terrain | null {
  let s = shelves.get(def); if (!s) shelves.set(def, s = { done: new Map(), jobs: new Map() }); const k = seed + ':' + (tier ?? 0), hit = s.done.get(k); if (hit) return hit;
  // 同时在做的份数有上限；满了便先帮最早的一份做完（绝不丢弃：十来个房间一起重连时，互相挤掉就谁也做不完）
  const at = s.jobs.has(k) || s.jobs.size < 8 || ms === Infinity ? k : s.jobs.keys().next().value!;
  let j = s.jobs.get(at); if (!j) s.jobs.set(at, j = STYLES[def.terrain.style] ? buildWorld(def as WorldDef, seed) : buildRealm(def as RealmDef, seed, tier ?? 1));
  const end = performance.now() + ms;
  try {
    for (;;) { const r = j.next(); if (r.done) { s.jobs.delete(at); if (s.done.size >= 4) s.done.delete(s.done.keys().next().value!); s.done.set(at, r.value); return at === k ? r.value : null; } if (performance.now() >= end) return null; }
  } catch (e) { s.jobs.delete(at); throw e; }
}
/** 立即得到地形；若已分步做了一半，则把余下的做完 */
export const createTerrain: CreateTerrain = (def, seed, tier) => stepTerrain(def, seed, tier, Infinity)!;
