// 页面登记：零号金库每一幕开始前的那一页（格式见 core.js 头上）。先换上一份第七章的存档，关掉时原样还回去。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/zero.js')).show('fail')，返回收场的函数
export default [
  { id: 'zero.first', kind: 'page', open: async () => (await import('/tools/pages/zero.js')).show('first') },
  { id: 'zero.fail', kind: 'page', open: async () => (await import('/tools/pages/zero.js')).show('fail') },
  { id: 'zero.two', kind: 'page', open: async () => (await import('/tools/pages/zero.js')).show('two') },
  { id: 'zero.road', kind: 'page', open: async () => (await import('/tools/pages/zero.js')).show('road') },
];

/** 刚进第七章的样子：六件金猫到手，几家店两级，面馆三级（王婶会来） */
export function late(d) {
  d.stat.runs = 58; d.stat.wins = 50; d.seed = 9; d.cash = 13000000; d.story.ch = 7; for (const b of ['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw']) d.story.got[b] = 9; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve']) d.places[p] = { runs: 6, wins: 5, best: 4500000, jack: 1 };
  for (const k in d.street.shops) d.street.shops[k] = 2; d.street.shops.laundry = 3; d.special.done = { casino: 2, mansion: 1 }; d.street.tier = 4; Object.assign(d.kit.sets[0], { name: '', items: ['tray', 'jack'], crew: [], seat: 'rabbit' }); return d;
}
/** first 第一次来 | fail 第一幕没成，陈伯下回来 | two 第一幕过了 | road 前两幕都过了，第三幕失手过一次 */
export async function show(step = 'first', edit = null) {
  const { dress } = await import('./street.js'), { openZeroKit } = await import('../../src/ui/kit/zero.js'), f = { first: { act: 1 }, fail: { act: 1, fails: [1, 0, 0], friends: { queue: true } }, two: { act: 2, shots: ['plate', 'keys', 'queue', 'nap'] }, road: { act: 3, fails: [0, 0, 1], minis: ['mini1', 'mini2', 'mini3'] } }[step];
  const off = await dress((d) => { late(d); Object.assign(d.story.finale, f); edit?.(d); return d; }), V = globalThis.__vr, was = V.ui.stack.length, S = V.cur; S.close?.(true); let got; const done = openZeroKit(V.ctx, { act: f.act, ...(step === 'fail' && { ok: false, help: 'queue' }), ...(step === 'two' && { ok: true }), ...(step === 'road' && { ok: false }) }).then((v) => { got = v; });
  for (let i = 0; i < 6; i++) V.step(1 / 30); return () => { while (V.ui.stack.length > was) V.ui.stack.at(-1).close(); void done; void got; return off(); };
}
