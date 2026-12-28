import { describe, expect, it } from 'vitest';
import type { EntView } from '../src/shared/protocol';
import { NODES } from '../src/shared/data';
import { nodeProp } from '../src/client/render/models/props/node';
import { createProp } from '../src/client/render/models/props';

describe('资源点外形', () => {
  it('每一种都能采尽再长回来，不报错', () => {
    let n = 0; for (const d of NODES) { const v = { id: 7, k: 'node', def: d.id, x: 0, y: 0, z: 0, hpp: 1 } as unknown as EntView, p = nodeProp(v); for (const hpp of [0.4, 0, 1, 0.3, 1]) expect(() => p.refresh!({ ...v, hpp }), `${d.id} → ${hpp}`).not.toThrow(); p.dispose(); n++; }
    expect(n).toBeGreaterThan(20);
  });
  it('传送石有自己的样子，不借撤离点的；明暗来回切不报错', () => {
    const v = (state: string, def = 'way') => ({ id: 9, k: 'extract', def, x: 0, y: 0, z: 0, rot: 0, r: 1.5, data: { id: 'way1', name: '营地', state } }) as unknown as EntView;
    const spy = (s: string) => { const p = createProp(v(s)); for (let i = 0; i < 5; i++) p.update?.(0.1, v(s)); return p; }, a = spy('locked'), b = spy('open'); expect(a.height).toBe(4.2); expect(b.height).toBe(4.2); expect(createProp(v('open', 'open')).height).toBe(3);
    for (const s of ['open', 'locked', 'open', 'open']) expect(() => a.refresh!(v(s))).not.toThrow(); a.dispose(); b.dispose();
  });
});
