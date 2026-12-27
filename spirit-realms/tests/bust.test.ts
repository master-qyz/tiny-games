/** 建模头资产：体积、解码与索引完好；参数解析 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUSTS, PART, parseBust, unpack } from '../src/client/render/models/human/bust-load';

describe('建模头', () => {
  for (const id of BUSTS) it(`${id} 解得开、不超重`, () => {
    const b = new Uint8Array(readFileSync(`src/client/assets/bust/${id}.bin`)), { a, img } = unpack(b); expect(b.length).toBeLessThan(250 * 1024); expect(a.h.id).toBe(id); expect(a.idx.length).toBe(a.h.tris * 3); expect(a.idx.every(i => i < a.h.n)).toBe(true); expect(a.pos.length).toBe(a.h.n * 3); expect(a.pos.every(Number.isFinite)).toBe(true);
    let lo = 9, hi = -9; for (let i = 0; i < a.h.n; i++) if (a.part[i] === PART.skin) { lo = Math.min(lo, a.pos[i * 3 + 1]); hi = Math.max(hi, a.pos[i * 3 + 1]); } expect(lo).toBeCloseTo(-0.28, 1); expect(hi).toBeLessThan(1.05);
    expect(new Set(a.part).has(PART.eye)).toBe(true); expect(a.blink.some(v => Math.abs(v) > 0.01)).toBe(true); expect(String.fromCharCode(...img.slice(0, 4), ...img.slice(8, 12))).toBe('RIFFWEBP');
  });
  it('参数', () => { expect(parseBust(null)).toBeNull(); expect(parseBust('x')).toBeNull(); expect(parseBust('b-girl')).toEqual({ id: 'b-girl', hair: undefined, skin: undefined }); expect(parseBust('a-girl,5A86D8,look')).toEqual({ id: 'a-girl', hair: '#5a86d8', skin: 'look' }); });
});
