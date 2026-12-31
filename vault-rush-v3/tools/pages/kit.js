// 页面登记：道具页的面板、三选一；今晚的卡在行动页（street.job）（格式见 core.js 头上）。open 自己搭台：游戏开着能开，一张空白页里也能开；再开一个会先收掉上一个。
// 手动看：npm run dev 后在页面控制台里 (await import('/tools/pages/kit.js')).show('kit', { ch: 6 })，返回收场的函数
export default [
  { id: 'kit.panel', kind: 'page', open: async () => (await import('/tools/pages/kit.js')).show('kit') },
  { id: 'kit.new', kind: 'page', open: async () => (await import('/tools/pages/kit.js')).show('kit', { ch: 1, shops: 0 }) },
  { id: 'kit.name', kind: 'page', open: async () => { const off = await (await import('/tools/pages/kit.js')).show('kit'); document.querySelector('.kp [data-focus=pen]').click(); return off; } },
  { id: 'kit.pick3', kind: 'page', open: async () => (await import('/tools/pages/kit.js')).show('pick3') },
];

/** 各块在各种屏幕上占多大（总图：口袋贴右边 460 宽，手机竖着是底部抽屉；今晚页占满，上面留给标题） */
const S = { t: 'var(--st)', r: 'var(--sr)', b: 'var(--sb)', l: 'var(--sl)' }, pad = (px, side) => `calc(${px}px + ${S[side]})`;
const wideBox = (top) => ({ left: pad(34, 'l'), right: pad(34, 'r'), top: pad(top, 't'), bottom: pad(26, 'b') }), lowBox = { left: pad(6, 'l'), right: pad(6, 'r'), top: pad(34, 't'), bottom: 'max(4px, var(--sb))' }, tallBox = { left: '6px', right: '6px', top: pad(48, 't'), bottom: pad(6, 'b') };
const BOX = {
  kit: (w, h) => (w < 560 ? { left: 0, right: 0, bottom: 0, height: `calc(max(${h * .62}px, min(480px, ${h - 60}px)) + var(--sb))`, '--kp-b': pad(10, 'b') } : h < 480 ? { right: 0, top: 0, bottom: 0, width: `calc(${w * .56}px + var(--sr))`, '--kp-r': pad(12, 'r'), '--kp-b': pad(4, 'b') } : { right: pad(24, 'r'), top: pad(Math.max(20, (h - Math.min(700, h - 88)) / 2 - 10), 't'), width: '460px', height: Math.min(700, h - 88) + 'px' }),
  pick3: (w, h) => (w < 560 ? tallBox : h < 480 ? lowBox : wideBox(84)),
};
/** 开一块。ch 第几章；shops 店都开到几级；hacker 带黑客；big 今晚是大活；items / crew / seat 口袋里先放什么；seed 存档种子；w h 多大 */
export async function show(id, { ch = 6, shops = 2, hacker = false, big = false, items = null, crew = null, seat = 'rabbit', seed = 11, w = innerWidth, h: hh = innerHeight } = {}) {
  globalThis.__kitPage?.close();
  if (!document.querySelector('link[href*="style.css"]')) await import('../../src/style.css'); /* 整个游戏里已经有了，再放一份会压到后面那些样式表上头 */ const { h } = await import('../../src/core/util.js'), { Input } = await import('../../src/core/input.js'), { UI } = await import('../../src/core/ui.js'), { L } = await import('../../src/i18n.js');
  const { SOON } = await import('../../src/data/ready.js'), { fresh } = await import('../../src/game/fresh.js'), { banks } = await import('../../src/data/places.js'), soon = new Set(SOON); SOON.clear(); // 台子上当什么都做好了；收场还回去
  let ui = document.getElementById('ui'), own = null; if (!globalThis.__vr) { // 空白页：自己摆一个外壳、一套输入，焦点才走得动
    if (!ui) { ui = h('div#ui'); document.body.append(h('div#game', ui)); const { fontCssIn } = await import('../../src/core/fonts.js'); fontCssIn(4000); }
    own = globalThis.__kitIn ||= (() => { const I = new Input(ui); new UI(ui, null); let last = performance.now(); (function loop(t = last) { requestAnimationFrame(loop); I.update(Math.min(.05, (t - last) / 1000)); last = t; })(); return I; })(); own.setLayout?.(null);
  }
  const d = fresh(0); d.seed = seed; d.story.ch = ch; d.stat.runs = 30; for (const k in d.street.shops) d.street.shops[k] = Math.max(k === 'garage' ? 1 : 0, shops); if (shops > 1) d.special.done = { casino: 1, mansion: 1 }; for (const p of banks().slice(0, ch)) d.places[p.id] = { runs: 3, wins: 3, best: 900000, jack: p.chapter < 4 ? 1 : 0 };
  d.kit.sets[0] = { name: '', items: items || (shops ? ['wok', 'tramp'] : []), crew: crew || (hacker ? ['hacker'] : []), seat }; const undo = [], log = [], note = (...a) => { log.push(a); };
  const box = h('div', { style: { position: 'absolute', zIndex: 3, ...BOX[id](w, hh) } }), back = h('div', { style: { position: 'absolute', inset: 0, zIndex: 2, background: 'radial-gradient(circle at 40% 40%, #23726d, #0a2e2d)' } }, id !== 'kit' && h('b', { style: { position: 'absolute', left: pad(hh < 480 || w < 560 ? 12 : 44, 'l'), top: pad(hh < 480 ? 2 : w < 560 ? 8 : 20, 't'), font: `400 ${hh < 480 || w < 560 ? 24 : 34}px/1.2 var(--display)`, color: '#ffd98a' } }, id === 'night' ? L('今晚去哪？', 'Where to tonight?') : L('不回家，再来一家', 'Not Going Home Yet'))); ui.append(back, box);
  let it; if (id === 'kit') { const { mountKit } = await import('../../src/ui/kit/panel.js'); it = mountKit(box, { save: d, card: { place: 'savings', kind: 'bank', manifest: 'box', bounty: null }, onChange: (k) => note('change', k), onClose: () => note('close'), onNo: (y) => note('no', y) }); }
  if (id === 'pick3') { const { mountPick3 } = await import('../../src/ui/kit/pick3.js'), { offers, start } = await import('../../src/game/chain.js'); d.street.shops.gallery = d.street.shops.club = 0; d.special.done = {}; start(d); it = mountPick3(box, { ids: offers(d), save: d, onPick: (x) => note('take', x) }); }
  const close = () => { if (globalThis.__kitPage?.close !== close) return; it.dispose(); box.remove(); back.remove(); for (const f of undo) f(); for (const x of soon) SOON.add(x); globalThis.__kitPage = null; }; globalThis.__kitPage = { id, save: d, log, it, close }; return close;
}
