import { describe, expect, it } from 'vitest';
import type { EntView } from '../src/shared/protocol';
import { NODES } from '../src/shared/data';
import { nodeProp } from '../src/client/render/models/props/node';

describe('资源点外形', () => {
  it('每一种都能采尽再长回来，不报错', () => {
    let n = 0; for (const d of NODES) { const v = { id: 7, k: 'node', def: d.id, x: 0, y: 0, z: 0, hpp: 1 } as unknown as EntView, p = nodeProp(v); for (const hpp of [0.4, 0, 1, 0.3, 1]) expect(() => p.refresh!({ ...v, hpp }), `${d.id} → ${hpp}`).not.toThrow(); p.dispose(); n++; }
    expect(n).toBeGreaterThan(20);
  });
});
