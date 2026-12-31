// 页面登记：灯会那一页、最后那屏字（格式见 core.js 头上）。每页先换上一份打完结局的存档，关掉时原样还回去。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/lamps.js')).show(4)
export default [
  { id: 'lamps.start', kind: 'modal', open: async () => (await import('/tools/pages/lamps.js')).show(0) },
  { id: 'lamps.half', kind: 'modal', open: async () => (await import('/tools/pages/lamps.js')).show(5, 'crew') },
  { id: 'lamps.shut', kind: 'modal', open: async () => (await import('/tools/pages/lamps.js')).show(2, 'mansion') },
  { id: 'lamps.all', kind: 'modal', open: async () => (await import('/tools/pages/lamps.js')).show(10, 'fly') },
  { id: 'lamps.outro', kind: 'page', open: async () => (await import('/tools/pages/lamps.js')).outro() },
];

/** 打完结局的存档，亮着前 n 盏；豪宅还没去过，灌篮灯没成过一次 */
export const ended = (n) => (d) => {
  d.stat.runs = 92; d.stat.wins = 84; d.cash = 9150000; d.story.ch = 8; d.story.home = 60; d.story.ended = true; d.street.tier = 5; d.street.visit = 80; d.look.gift = 2; for (const id in d.street.shops) d.street.shops[id] = 3; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve']) d.places[p] = { runs: 9, wins: 8, best: 2600000, jack: 1 };
  for (const p of ['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw']) d.story.got[p] = 40; for (const r of ['pot', 'parrot', 'cannon', 'chair', 'fish', 'wax', 'jukebox', 'engine', 'piano', 'tumbler', 'dragon', 'goose']) d.relics.home[r] = 30; d.special.done = { casino: 2, ...(n > 9 && { mansion: 1 }) }; Object.assign(d.kit.sets[0], { items: ['wok', 'tramp'], crew: [], seat: 'rabbit' });
  if (n < 1) d.story.lampDim.fly = 1; ['fly', 'high', 'loud', 'risk', 'hush', 'fine', 'heavy', 'crew', 'casino', 'mansion'].slice(0, n).forEach((id, i) => { d.lamps[id] = 70 + i * 2; }); if (n > 9) { d.seen['lamp:all'] = 1; d.look.hood = 'gold'; } return d;
};
/** 翻开灯会：亮着 n 盏，停在 at 那盏 */
export async function show(n, at = null) {
  const { dress } = await import('./street.js'), { openLamps } = await import('../../src/street/ui/lamps.js'), off = await dress(ended(n)), V = globalThis.__vr, S = V.cur; for (let i = 0; i < 10; i++) V.step(1 / 30); const shut = openLamps(S, { at, papers: () => {} }); for (let i = 0; i < 10; i++) V.step(1 / 30); return () => { shut(); off(); };
}
/** 灯会放完停在最后那屏字上；secs 给了就只放到第几秒 */
export async function outro(secs = 0) {
  const { dress } = await import('./street.js'), { default: lanterns } = await import('../../src/street/show/lanterns.js'), off = await dress((d) => { ended(10)(d); delete d.seen['lamp:all']; d.look.hood = 'red'; return d; }), V = globalThis.__vr, S = V.cur;
  if (!S.runner.busy) { S.feted = 2; S.close(true); S.home = null; S.paid = true; S.to = {}; S._mode('home'); S._lock(); S.runner.push(lanterns(S)); } /* 街自己多半已经排上一场了，别放两遍 */ const run = async (t) => { for (let i = 0; i < t * 30; i++) { V.step(1 / 30); if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0)); } }; if (secs) await run(secs); else { await run(.4); for (let i = 0; i < 40 && !document.querySelector('.lp-end'); i++) { if (S.runner.id === 'lanterns') S.runner.skip(); await run(.2); await new Promise((r) => setTimeout(r, 25)); } /* 头一回开，灯会要现装东西，还没开演就按跳过不算数 */ await run(1); } return () => { S.runner.skipAll(); off(); };
}
