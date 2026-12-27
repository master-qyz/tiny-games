// 水下大件守门：几何没有坏数、绕序朝外（双面材质按正反面翻法线，绕反了就是从底下打光）、面数不超；九片海的水下调色上下两头要错得开。
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { Rng } from '../src/core/rng';
import { coilGeo, jellyGeo, pianoGeo } from '../src/render/land/sunken-geo';
import { TUNE } from '../src/render/ocean/tune';

/** 面法线与顶点法线同向的占比 */
function outward(g: BufferGeometry): number {
  const p = g.attributes.position!.array, N = g.attributes.normal!.array, ix = g.index!.array; let ok = 0, all = 0;
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i]! * 3, b = ix[i + 1]! * 3, c = ix[i + 2]! * 3, u = [0, 1, 2].map((k) => p[b + k]! - p[a + k]!), v = [0, 1, 2].map((k) => p[c + k]! - p[a + k]!), s = (u[1]! * v[2]! - u[2]! * v[1]!) * N[a]! + (u[2]! * v[0]! - u[0]! * v[2]!) * N[a + 1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * N[a + 2]!; if (Math.abs(s) > 1e-9) { all++; if (s > 0) ok++; } }
  return ok / all;
}
describe('水下大件', () => {
  it.each([['钢琴', pianoGeo, 4000], ['线圈', coilGeo, 7000], ['水母', jellyGeo, 1500]] as const)('%s：无坏数、绕序朝外、面数在预算内', (_n, make, cap) => {
    for (const fine of [true, false]) { const g = make(new Rng(7), fine); for (const k of ['position', 'normal', 'kw']) expect([...g.attributes[k]!.array].every(Number.isFinite)).toBe(true); expect(g.index!.count / 3).toBeLessThan(cap); expect(outward(g)).toBeGreaterThan(0.95); g.dispose(); }
  });
  it('同一颗种子两次一模一样', () => { const a = coilGeo(new Rng(3), true), b = coilGeo(new Rng(3), true); expect([...a.attributes.position!.array]).toEqual([...b.attributes.position!.array]); });
  it.each(Object.keys(TUNE).filter((k) => k !== 'skysea'))('%s 水下往上看比往下看亮，色相也不同', (id) => {
    const { zen, nad } = TUNE[id as keyof typeof TUNE].under, sum = (v: readonly number[]) => v[0]! + v[1]! + v[2]!; expect(zen[1]).toBeGreaterThan(nad[1] * 2); expect(Math.abs(zen[1] / sum(zen) - nad[1] / sum(nad))).toBeGreaterThan(0.03);
  });
});
