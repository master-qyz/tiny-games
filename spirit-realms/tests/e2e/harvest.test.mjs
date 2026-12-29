import { expect, it } from 'vitest';
import { CH } from './solo.mjs';

it('收成：最近一格缺水未熟，先用攻击和交互交替收完四格成熟的灵稻', async () => {
  const plots = [0.99, 1, 1, 1, 1].map((g, id) => ({ id, x: id, y: 0, z: 0, def: 'rice', data: { g, w: 0.1 } }));
  const took = []; let at;
  const g = {
    ev: () => plots.filter(p => p.data.g >= 1).length, me: () => ({ done: took.length === 4 ? ['m08'] : [] }),
    how() {}, shot() {}, near: () => [...plots], one: id => plots[id], go() {}, aimPt(x) { at = x; },
    act: () => ({ label: plots[at].data.g >= 1 ? '收割' : '浇水' }),
    hold() { took.push(['攻击', at]); }, use(id) { took.push(['交互', id]); },
    done(id) { expect(g.me().done).toContain(id); },
  };
  await CH.收成(g);
  expect(took).toEqual([['攻击', 1], ['交互', 2], ['攻击', 3], ['交互', 4]]);
});
