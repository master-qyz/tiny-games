// 页面登记：回家那三分钟里有字、有按钮的几处，和花钱办的庙会（格式见 core.js 头上）。每页先换上一份刚打完零号金库的存档，关掉时原样还回去。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/home.js')).show('drive', 12)；play() 是从头放到尾
export default [
  { id: 'home.drive', kind: 'hud', open: async () => (await import('/tools/pages/home.js')).show('drive', 2) },
  { id: 'home.hoist', kind: 'hud', open: async () => (await import('/tools/pages/home.js')).show('hoist', 3) },
  { id: 'home.fair', kind: 'hud', open: async () => (await import('/tools/pages/home.js')).show('fair', 7) },
  { id: 'home.photo', kind: 'hud', open: async () => (await import('/tools/pages/home.js')).show('photo', 9) },
  { id: 'home.receipt', kind: 'page', open: async () => (await import('/tools/pages/home.js')).show('receipt', 8) },
  { id: 'home.pause', kind: 'modal', open: async () => (await import('/tools/pages/home.js')).pause() },
  { id: 'home.fest', kind: 'hud', open: async () => (await import('/tools/pages/home.js')).fest(6) },
];

/** 刚打完零号金库第三幕：八家店开着、十二件老物件都到家、金猫六件齐了，一路拍飞 17 辆。thin 只有第一套、三家店还荒着 */
export const won = (thin = false) => (d) => {
  d.seed = 5; d.stat.runs = 78; d.stat.wins = 70; d.cash = 9150000; d.story.ch = 7; d.street.tier = 4; d.street.visit = 66; for (const id in d.street.shops) d.street.shops[id] = 3; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve']) d.places[p] = { runs: 9, wins: 8, best: 2600000, jack: 1 }; for (const id of ['lamp', 'chess', 'grill', 'line', 'lantern', 'candy', 'toycar', 'tree']) d.street.plaza[id] = { at: 0, on: 1 };
  for (const p of ['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw']) d.story.got[p] = 40; for (const r of ['pot', 'parrot', 'cannon', 'chair', 'fish', 'wax', 'jukebox', 'engine', 'piano', 'tumbler', 'dragon', 'goose']) d.relics.home[r] = 30; d.story.staff = ['teller', 'guard', 'sales', 'clerk', 'guide', 'smith']; Object.assign(d.kit.sets[0], { items: ['wok', 'tramp'], crew: [], seat: 'rabbit' }); d.gear = { ...d.gear, backpack: 8, gloves: 6, cargo: 10, engine: 6, armor: 6, tires: 4 };
  Object.assign(d.story.finale, { act: 4, flew: 17, friends: { plate: true, block: true, three: true } }); if (thin) { for (const k of ['gallery', 'laundry', 'club']) d.street.shops[k] = 0; d.relics.home = { pot: 30, parrot: 30, cannon: 30 }; for (const k of ['grill', 'candy', 'toycar', 'line']) delete d.street.plaza[k]; } return d;
};
const run = async (t, stop) => { const V = globalThis.__vr; for (let i = 0; i < t * 30; i++) { if (stop?.()) return true; V.step(1 / 30); if (i % 2 === 0) await new Promise((r) => setTimeout(r, 0)); } return !stop; };
/** 从头放：回到街上、演起来。还的是收场的函数 */
export async function start(thin = false) { globalThis.__vr.ui.closeAll(); /* 上一条剧本没点掉的卡片别带进来，开着弹窗按键进不了游戏 */ const { dress } = await import('./street.js'), off = await dress((d) => { won(thin)(d); d.story.finale.act = 3; return d; }), V = globalThis.__vr; V.state.d.story.finale.act = 4; /* 先当第三幕还没打：欠着这段的存档一进街就自己开演，再进一次等于演了两遍 */ await V.go('street', { show: 'homecoming' }); for (let i = 0; i < 200 && V.switching; i++) { V.step(1 / 30); await new Promise((r) => setTimeout(r, 20)); } return () => { delete V.cur.update; V.cur.runner?.skipAll(); off(); }; }
/** 停在哪一段的第几秒。前面的段都跳过去 */
export async function show(id, secs = 1, thin = false) { const off = await start(thin), S = globalThis.__vr.cur; await run(14, () => S.runner.id !== 'home:prep'); for (let i = 0; i < 12 && S.runner.id !== 'home:' + id; i++) { S.runner.skip(); await run(.1); } await run(secs); return off; }
export async function pause() { const off = await show('drive', 3), S = globalThis.__vr.cur; S.el.querySelector('.hm-pause').click(); await run(.4); return () => { globalThis.__vr.ui.closeAll(); off(); }; }
/** 花钱办的那一场，放到第几秒 */
export async function fest(secs = 6) { globalThis.__vr.ui.closeAll(); const { dress } = await import('./street.js'), { ended } = await import('./lamps.js'), off = await dress(ended(10)), V = globalThis.__vr, S = V.cur; S.replay('festival'); await run(secs + 2); return () => { S.runner.skipAll(); off(); }; }
