/** 旧图夹具：把扩成浮岛之前的地形稀疏采样，存进 tests/fixtures/core.json，用来核对岛的核心一寸未动。
 * 平时不用跑；要重做就取一份扩岛之前的源码：npx tsx tests/core-fixture.ts <旧版源码目录> */
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { WorldDef } from '../src/shared/types';
import type { Terrain } from '../src/shared/terrain';

export interface CoreShot { w: string; s: number; h: string; b: string; p: string; n: number; q: number }
export const SEEDS = [11, 90210, 2024], COUNT = 420;
const LETTER: Record<string, string> = { grass: 'g', forest: 'f', sand: 's', rock: 'r', snow: 'n', path: 'p', water: 'w', void: 'v', lava: 'l', swamp: 'm', metal: 'e', crystal: 'c' };
/** 采样点：葵花点阵铺满旧图（四角除外），落在格点之间，插值也一并核对 */
export const spots = (half: number): [number, number][] => Array.from({ length: COUNT }, (_, i) => { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / COUNT) * (half - 2); return [Math.sin(a) * r, Math.cos(a) * r]; });
export const poiLine = (p: Terrain['pois'][number]) => `${p.kind}:${p.id ?? ''}:${p.x.toFixed(2)}:${p.z.toFixed(2)}`.replace('-0.00', '0.00');
/** 构件：个数与位置、底高之和（次序由条目逐一相加，差一件就对不上） */
export const solidSum = (l: Terrain['solids']) => Math.round(l.reduce((a, s, i) => a + (i % 97 + 1) * (s.x + 2 * s.z + 3 * s.y0 + s.hx), 0));
export function shoot(d: WorldDef, s: number, t: Terrain): CoreShot {
  const P = spots(t.half), h = new Int16Array(P.map(([x, z]) => Math.round(t.height(x, z) * 200))); return { w: d.id, s, h: Buffer.from(h.buffer).toString('base64'), b: P.map(([x, z]) => LETTER[t.biome(x, z)]).join(''), p: t.pois.map(poiLine).join(' '), n: t.solids.length, q: solidSum(t.solids) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const from = (f: string) => import(pathToFileURL(`${process.argv[2]}/src/shared/${f}`).href), { WORLDS } = await from('data/index.ts'), { createTerrain } = await from('terrain.ts');
  const l = (WORLDS as WorldDef[]).flatMap(d => SEEDS.map(s => shoot(d, s, createTerrain(d, s)))); writeFileSync(new URL('./fixtures/core.json', import.meta.url), '[\n' + l.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
}
