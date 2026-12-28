// 页面登记：老街自己的几页（格式见 core.js 头上）。每页先换上一份玩了十几单的存档、当什么店都做好了，关掉时原样还回去。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/street.js')).show('site', { id: 'tea' })
export default [
  { id: 'street.free', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show(null) },
  { id: 'street.title', kind: 'page', open: async () => (await import('/tools/pages/street.js')).title() },
  { id: 'street.site', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('site', { id: 'gallery' }) },
  { id: 'street.site2', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('site', { id: 'laundry' }) },
  { id: 'street.plaza', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('plaza') },
  { id: 'street.plot', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('plaza', { id: 'grill' }) },
  { id: 'street.base', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('base') },
  { id: 'street.relics', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('relics') },
  { id: 'street.ticket', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('ticket') },
  { id: 'street.kit', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('kit') },
  { id: 'street.tonight', kind: 'page', open: async () => (await import('/tools/pages/street.js')).show('tonight') },
  { id: 'street.swap', kind: 'page', open: async () => { const off = await (await import('/tools/pages/street.js')).show('tonight'); document.querySelector('.nt [data-focus=kit]')?.click(); return off; } },
];

/** 玩了十几单的样子：第三章，四家店开着，一处正在修，差不多各种牌子都有 */
export function demo(d) {
  d.stat.runs = 14; d.stat.wins = 12; d.cash = 96000; d.story.ch = 3; Object.assign(d.street, { tier: 2, plaza: { lamp: { at: 0 }, chess: { at: 0 } }, build: [{ k: 'shop', id: 'laundry', to: 1, on: 15, at: 0 }] }); Object.assign(d.street.shops, { noodle: 2, tea: 1, grocer: 1, barber: 1 });
  Object.assign(d.gear, { backpack: 2, gloves: 1, cargo: 1, engine: 1 }); d.relics.home = { pot: 9 }; d.relics.heard = { parrot: 1 }; for (const p of ['corner', 'savings', 'jewel']) d.places[p] = { runs: 3, wins: 3, best: 1, jack: p === 'corner' ? 1 : 0 };
  Object.assign(d.kit.sets[0], { items: ['mitts', 'score'], crew: [], seat: 'rabbit' });
  d.street.snap = { place: 'savings', ch: 2, tier: 1, ok: true, secs: 143, lines: [{ type: 'cash', n: 24, value: 8200 }, { type: 'gold', n: 6, value: 9400 }, { type: 'painting', n: 2, value: 5100 }], bonus: [], job: null, lost: 900, net: 21800, gross: 22700, total: 22440, nearCash: 640, near: 4, stars: 2, best: true, rich: true }; return d;
}
/** 换上演示存档进街。→ 收场的函数：存档、“没做好”的名单都还回去 */
export async function dress(edit = demo) {
  const V = globalThis.__vr, { fresh } = await import('../../src/game/fresh.js'), { SOON } = await import('../../src/data/ready.js'), soon = [...SOON], old = JSON.parse(JSON.stringify(V.state.d)), put = (o) => { const { d } = V.state, { rev } = d; for (const k in d) delete d[k]; Object.assign(d, o, { rev }); /* 存盘的次数接着数，不然落盘时会被盘上那份换回去，页面跟着重开 */ }; for (let i = 0; i < 400 && V.switching; i++) await new Promise((r) => setTimeout(r, 25));
  for (const k of soon) if (/^(shop|plaza|kit|relic):/.test(k)) SOON.delete(k); put(await edit(fresh(3))); await V.go('street', { mode: 'free' }); return () => { V.cur.close?.(true); put(old); SOON.clear(); for (const k of soon) SOON.add(k); };
}
/** 开一页。page 空的就是街上什么都没开 */
export async function show(page, o = {}) { const off = await dress(), S = globalThis.__vr.cur; if (page) S.open(page, o); for (let i = 0; i < 40; i++) globalThis.__vr.step(1 / 30); return off; }
export async function title() { const V = globalThis.__vr, off = await dress(); await V.go('street', { mode: 'title' }); for (let i = 0; i < 10; i++) V.step(1 / 30); return off; }
