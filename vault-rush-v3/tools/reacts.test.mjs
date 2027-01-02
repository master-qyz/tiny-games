// 街坊记得你上一单：被抓那晚真有毯子、老秦真会敬礼（截图看出来过：动作叫这个名字，东西却没画、那行永远走不到）：node --test tools/reacts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cast } from '../src/data/cast.js';
import { STREET } from '../src/data/tune/street.js';
import { fresh } from '../src/game/fresh.js';

const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
await import('../src/art/cast3/street.js'); await import('../src/art/cast3/folk.js');
const { Folk } = await import('../src/street/people/folk.js'), { dataOf } = await import('../src/street/people/looks.js'), { ACTS } = await import('../src/street/people/acts.js'), { B } = await import('../src/art/characterKit.js');
const save = (staff = [], got = {}) => { const d = fresh(0); d.seed = 5; d.stat.runs = 9; d.street.tier = 3; Object.assign(d.street.shops, { noodle: 2, tea: 1, grocer: 1 }); d.story.staff = staff; Object.assign(d.story.got, got); return d; };
const street = (d) => { const f = new Folk({ low: true }); for (const _ of f.cast(d)) void _; return f; }, run = (f, secs) => { let n = 0, on = false; for (let t = 0; t < secs; t += 1 / 30) { f.update(1 / 30); const now = f.find('guard').temp?.name === 'salute'; if (now && !on) n++; on = now; } return n; };
/** 绑在胸口那块骨头上的点有多少、最靠后到哪 */
const chest = (key) => { const d = dataOf(key, 1); let n = 0, z = 0; for (let i = 0; i < d.pos.length / 3; i++) if (d.si[i * 4] === B.chest && d.sw[i * 4] > .99) { n++; z = Math.min(z, d.pos[i * 3 + 2]); } return { n, z }; };

test('被抓那晚：你坐在台阶上吃面，身上真披着毯子，盖得住背包；小豆坐在旁边', () => {
  const list = cast(save(), { ok: false, busted: true }), me = list.find((e) => e.id === 'player'), bean = list.find((e) => e.id === 'bean'); assert.equal(me.act, 'blanket'); assert.ok(me.seat && bean.seat); assert.equal(bean.act, 'eat'); assert.ok(Math.hypot(me.x - bean.x, me.z - bean.z) < 1.4);
  const bare = chest('player'), on = chest('player#' + ACTS.blanket.hold); assert.ok(on.n > bare.n + 200, `毯子 ${on.n - bare.n} 个点`); assert.ok(on.z < bare.z - .02, `背包露在毯子外面：${on.z} / ${bare.z}`); assert.equal(cast(save(), { ok: true }).find((e) => e.id === 'player').act, 'idle');
});
test('老秦：先在面馆瞪你，不敬礼；当了门卫，走近一次敬一次，站着不走不会一直举着手', () => {
  const near = (f) => { const g = f.find('guard'), me = f.find('player'); f.place(me, g.x + .8, g.z - 1.6, 0); }, far = (f) => { const g = f.find('guard'); f.place(f.find('player'), g.x - STREET.salute - 4, g.z, 0); };
  const sit = street(save(['teller', 'guard'], { bell: 1 })); assert.equal(sit.find('guard').e.act, 'glare'); near(sit); assert.equal(run(sit, 3), 0); assert.equal(sit.salute(), false);
  const gate = street(save(['teller', 'guard'], { bell: 1, eye: 1, plaque: 1 })); assert.equal(gate.find('guard').e.act, 'guard'); far(gate); assert.equal(run(gate, 1), 0); near(gate); assert.equal(run(gate, 8), 1); far(gate); assert.equal(run(gate, 1), 0); near(gate); assert.equal(run(gate, 3), 1);
  far(gate); run(gate, 1); assert.equal(gate.salute(), true); assert.equal(run(gate, 3), 1);
});
