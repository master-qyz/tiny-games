// 页面登记：不回家连环劫的那一页，一步一条（格式见 core.js 头上）。先换上一份第五章的存档，当什么都做好了，关掉时原样还回去。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/chain.js')).show('cards')，返回收场的函数
import { TREATS } from '../../src/data/chapters.js';

export default [
  { id: 'chain.first', kind: 'page', open: async () => (await import('/tools/pages/chain.js')).show('first') },
  { id: 'chain.ask', kind: 'page', open: async () => (await import('/tools/pages/chain.js')).show('ask') },
  { id: 'chain.pick', kind: 'page', open: async () => (await import('/tools/pages/chain.js')).show('pick') },
  { id: 'chain.cards', kind: 'page', open: async () => (await import('/tools/pages/chain.js')).show('cards') },
  { id: 'chain.full', kind: 'page', open: async () => (await import('/tools/pages/chain.js')).show('full') },
  { id: 'chain.over', kind: 'page', open: async () => (await import('/tools/pages/chain.js')).show('over') },
];

/** 第五章的样子：前四件金猫到手，五家银行都打赢过，今晚已经打完 k 家，刚从中央商业银行出来，车挨了不少 */
export function demo(d, k = 1) {
  for (const { id, ch } of TREATS) if (ch <= 5) d.story.seen[id] = 1; // 打到第五章的人，该见过的都见过：卡上才会有货单、突发、外快
  Object.assign(d.stat, { runs: 40, wins: 36, pay: [[5, 1, 1, 1910000, 160], [5, 2, 1, 2590000, 171], [5, 3, 1, 4420000, 182], [5, 3, 1, 4815000, 190]].slice(0, Math.max(1, k)) }); d.seed = 21; d.cash = 20600000; d.story.ch = 5; for (const b of ['coin', 'bell', 'eye', 'plaque']) d.story.got[b] = 9; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum']) d.places[p] = { runs: 4, wins: 3, best: 4500000, jack: 1 };
  Object.assign(d.street, { tier: 3, snap: { place: 'central', ch: 5, tier: 1, ok: true, total: 4815000, rich: 1.2, dent: 0.46 } }); Object.assign(d.street.shops, { noodle: 2, tea: 2, grocer: 1, barber: 1, laundry: 1 }); Object.assign(d.gear, { cargo: 8, engine: 6, armor: 6 }); Object.assign(d.kit.sets[0], { items: ['wok', 'tramp'], crew: [], seat: 'rabbit' }); return d;
}
/** 开到哪一步：first 头一回问 | ask 打完两家再问 | pick 三选一 | cards 两张卡 | full 走满四家 | over 第三家没成 */
export async function show(step = 'first', edit = null) {
  const V = globalThis.__vr, { dress } = await import('./street.js'), { SOON } = await import('../../src/data/ready.js'), { banks } = await import('../../src/data/places.js'), { openChain } = await import('../../src/ui/kit/chain.js'), k = { first: 1, ask: 2, pick: 1, cards: 2, full: 4, over: 3 }[step];
  const off = await dress((d) => { SOON.clear(); demo(d, k); if (step === 'ask' || step === 'cards') d.chain = { n: 3, temp: ['horn', 'loupe'].slice(0, step === 'ask' ? 1 : 2), used: ['savings', 'central'], step: step === 'cards' ? 'cards' : 'pick' }; if (step === 'cards') d.seed = 4; /* 两张卡都是最满的：货单、突发、外快一样不少 */ edit?.(d); return d; }), run = { plan: {}, place: banks()[3], ok: step !== 'over', chainN: { first: 0, ask: 2, full: 4, over: 3 }[step] ?? 0 };
  if (step === 'over') V.state.d.stat.pay = [[5, 1, 1, 1910000, 160], [5, 2, 1, 2590000, 171], [5, 3, 1, 880000, 120]]; let got; const was = V.ui.stack.length, done = openChain(V.ctx, step === 'cards' ? {} : { run }).then((v) => { got = v; }); if (step === 'pick') document.querySelector('.cj [data-focus=more]').click(); for (let i = 0; i < 6; i++) V.step(1 / 30);
  return () => { while (V.ui.stack.length > was) V.ui.stack.at(-1).close(); void done; void got; return off(); };
}
