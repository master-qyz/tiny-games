/** 灵兽造型分摊到多帧制作：结果与一口气做完一致，每一步都够短，做到一半被急用也能当场收尾 */
import { beforeAll, describe, expect, it } from 'vitest';
import { SPECIES } from '../src/shared/data';

type Build = typeof import('../src/client/render/models/beast/build');
let B: Build;
beforeAll(async () => {
  // 画皮肤用的二维画布在 node 里没有，给个空壳：这里只验几何
  const ctx = new Proxy({} as Record<string | symbol, unknown>, { get: (t, k) => k in t ? t[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? (...a: number[]) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; } : () => {}, set: (t, k, v) => { t[k] = v; return true; } });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) }, Path2D: class { constructor() { return new Proxy(this, { get: () => () => {} }); } } });
  B = await import('../src/client/render/models/beast/build');
});
const dump = (g: import('three').BufferGeometry) => JSON.stringify([g.groups, g.index!.count, ...Object.keys(g.attributes).map(k => [k, Array.from(g.attributes[k].array).reduce((a, v, i) => (a * 31 + Math.round(v * 1e4) + i) % 1000003, 7)])]);

describe('灵兽造型分帧制作', () => {
  it('切成小步与一次做完，几何分毫不差；其间穿插别的物种也不串', () => {
    const [a, b] = [SPECIES[0].id, SPECIES[5].id]; let n = 0, other = false;
    while (!B.ready(a, 0, false, performance.now() + 0.05)) { if (++n === 10) { B.release(B.acquire(b, 1)); other = true; } expect(n).toBeLessThan(5000); }
    expect(n).toBeGreaterThan(10); expect(other).toBe(true); const sliced = dump(B.acquire(a, 0).geo), whole = dump(B.buildTemplate(a, 0).geo); expect(sliced).toBe(whole);
  });
  it('做到一半就要用：当场收尾，且只留一份', () => {
    const id = SPECIES[9].id; expect(B.ready(id, 0, false, performance.now() + 0.05)).toBe(false); const t = B.acquire(id, 0); expect(t.geo.index!.count).toBeGreaterThan(300); expect(B.acquire(id, 0)).toBe(t); expect(B.ready(id, 0, false, 0)).toBe(true);
  });
  it('琉璃部分按先背面后正面各画一遍，不靠双面材质', () => {
    const l = SPECIES.map(s => B.acquire(s.id, 1)).filter(t => t.geo.groups.length > 1); expect(l.length).toBeGreaterThan(3); for (const t of l) { const g = t.geo.groups; expect(g.map(x => x.materialIndex)).toEqual([0, 1, 2]); expect(g[1].start).toBe(g[2].start); expect(g[1].count).toBe(g[2].count); expect(g[0].count + g[1].count).toBe(t.geo.index!.count); }
  });
});
