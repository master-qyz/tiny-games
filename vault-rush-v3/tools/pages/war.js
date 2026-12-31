// 页面登记：战书那几页（格式见 core.js 头上）。存档换成玩到第四章的样子，短码现打几单抄出来；关掉时原样还回去。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/war.js')).show('take')
export default [
  { id: 'war.take', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).show('take') },
  { id: 'war.ready', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).show('ready') },
  { id: 'war.write', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).show('write') },
  { id: 'war.none', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).show('none') },
  { id: 'war.board', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).show('board') },
  { id: 'warcard.win', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).card(1) },
  { id: 'warcard.lose', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).card(-1) },
  { id: 'warcard.bust', kind: 'modal', open: async () => (await import('/tools/pages/war.js')).card(0) },
];

/** 装满 k 成、用 secs 秒开走的一单 */
async function done(save, card, opt, k, secs, grabs = 0) {
  const { createRun } = await import('../../src/game/run.js'), r = createRun(save, card, opt); let left = Math.round(r.par * k / r.mult); for (const it of r.hand.items) { if (left <= 0) break; r.cargo.push({ type: it.type, name: it.type, value: Math.min(left, it.value), n: it.n, slots: .5 }); left -= it.value; }
  return Object.assign(r, { used: secs, grabs, ok: true, escaped: true, how: 'door', jobOk: !!r.night.take });
}
/** 玩到第四章：六单能写的，接过三封（赢一封、输一封、一封没打完） */
export async function demo(d) {
  const { demo: base } = await import('./street.js'), { writeWar, readWar, judge } = await import('../../src/game/war.js'); base(d); Object.assign(d.story.got, { coin: 5, bell: 11 }); d.story.ch = 4; d.street.news = d.street.news || []; Object.assign(d.kit.sets[0], { items: ['wok', 'tramp'], crew: ['bear'], seat: 'rabbit' }); d.street.shops.gallery = 1; d.recent = []; d.wars = [];
  const deal = [['corner', 1, 'coin', 'forty', null, 1.12, 151, 1, 1, ['jack']], ['savings', 2, 'box', null, null, 1.34, 233, 0, 2, ['wok', 'skates']], ['jewel', 2, 'art', 'silent', 'blackout', 1.71, 262, 0, 3, ['paws', 'cape', 'loupe']], ['savings', 3, 'payday', 'twelve', 'armored', 1.48, 201, 2, 4, ['trailer', 'tramp', 'wok']], ['jewel', 3, 'gold', null, 'sprinkler', 1.93, 288, 1, 4, ['jack', 'twin', 'wok', 'tray']]], code = [];
  for (const [place, tier, manifest, bounty, hint, k, secs, grabs, ch, items] of deal) { const r = await done(d, { id: 'demo', place, kind: 'bank', tier, manifest, seed: 48000 + secs, hint, hits: !!hint, bounty }, { take: !!bounty, kit: { items, crew: ch > 2 ? ['raccoon'] : [], seat: ch > 3 ? 'bear' : 'rabbit' }, force: { ch, tier, relic: null, kit: true } }, k, secs, grabs); code.push(writeWar(r)); }
  d.recent = code.slice(); d.wars = [2, 1, 3].map((i, n) => { const w = readWar(code[i]).war, mine = n === 2 ? null : { pts: Math.round(w.score.pts * (n ? .8 : 1.1)), secs: w.score.secs + 12, grabs: 1, job: false, own: false, code: '' }; if (mine) judge(mine, w.score); return { code: w.code, mine, at: 1 }; }); return d;
}
const settle = () => { for (let i = 0; i < 12; i++) globalThis.__vr.step(1 / 30); };
/** 开一页：take 空着等填码；ready 填好一封；write 写；none 还没有能写的；board 布告栏上挑一张 */
export async function show(which) {
  const { dress } = await import('./street.js'), { openBoard, openWar } = await import('../../src/street/ui/war.js'), off = await dress(async (d) => { await demo(d); if (which === 'none') d.recent = []; return d; }), S = globalThis.__vr.cur, { d } = globalThis.__vr.state; settle();
  const shut = which === 'board' ? openBoard(S, { news: () => {}, fest: () => {} }) : openWar(S, which === 'ready' ? { code: d.recent[2] } : { side: which === 'take' ? 'take' : 'write' }); settle(); return () => { shut(); off(); };
}
/** 打完两张红纸。how：1 赢、-1 输、0 被抓 */
export async function card(how) {
  const { dress } = await import('./street.js'), { openWarCard } = await import('../../src/street/ui/war.js'), { endWar, readWar, takeWar, warRun } = await import('../../src/game/war.js'), off = await dress(demo), V = globalThis.__vr, { d } = V.state, { war } = readWar(d.recent[how < 0 ? 3 : 2]); settle();
  takeWar(d, war); const x = warRun(war, d, how < 0), r = await done(d, x.card, x.opt, how > 0 ? 1.94 : 1.2, how > 0 ? 247 : 220, how > 0 ? 1 : 0); if (!how) { r.busted = true; r.ok = false; r.grabs = 3; } openWarCard(V.ctx, endWar(d, r)); settle(); return () => { document.querySelector('.modal.war [data-focus=war-home]')?.click(); off(); };
}
