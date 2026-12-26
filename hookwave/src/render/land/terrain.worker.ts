// 逐岛生成放进 Worker；file:// 或老浏览器起不来时由主线程分片代劳（见 index.ts）
import { buildOwn } from '../../world/terrain';
import type { IslandDef, RegionDef } from '../../core/types';
self.onmessage = (e: MessageEvent<{ i: number; def: IslandDef; region: RegionDef }>) => {
  const { i, def, region } = e.data, own = buildOwn(def, region), tr = new Set<ArrayBuffer>();
  for (const t of own.tiles) for (const a of [t.g, t.t, t.m]) tr.add(a.buffer as ArrayBuffer);
  for (const m of own.meshes) { for (const a of [m.pos, m.nor, m.aux, ...m.idx, ...m.foot]) tr.add(a.buffer as ArrayBuffer); }
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage({ i, own }, [...tr]);
};
