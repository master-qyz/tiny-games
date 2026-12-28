// 界面里印错的字：每一页、银行里、撤离路上，找印成文字的 null / undefined / NaN / [object …] / 没换掉的 {键名}
//   node tools/ui-scan.mjs [--only=street,kit] [--lang=zh|en] [--place=corner,casino]
// 页面从 tools/pages/*.js 来；银行、路上按地点各进一趟，走几秒，HUD、票签、报告单一起看
import { host, registry, openPage, cli, isMain } from './drive.mjs';

/** 在页面里扫一遍 #ui 的字，连同提示用的 aria-label、title、placeholder */
const scan = () => {
  const BAD = /\[object|\bnull\b|undefined|\bNaN\b|=>|Infinity|\$\{|\{(action|throw|tool|move|run|nitro|brake|cash)\}/, ui = document.getElementById('ui'), out = [], w = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode; if (BAD.test(t.data)) out.push(`${t.data.trim().slice(0, 60)}  在 ${t.parentElement.className || t.parentElement.tagName}`); }
  for (const e of ui.querySelectorAll('[aria-label],[title],[placeholder]')) for (const k of ['aria-label', 'title', 'placeholder']) if (BAD.test(e.getAttribute(k) || '')) out.push(`${k}=${e.getAttribute(k).slice(0, 60)}`);
  return [...new Set(out)];
};
/** 进银行走几秒 */
const visit = async ({ place, ch }) => {
  const V = globalThis.__vr, I = V.input; await V.debug.start({ place, ch, gear: 'fair', kit: ['mitts', 'tramp', 'steth'], take: true, seed: 7 }); I.bot = { move: { x: 0, y: 1 }, run: false, action: false, throw: false, tool: false };
  V.fast(14, (i) => { I.bot.move.x = Math.sin(i / 40); I.bot.action = i % 60 < 30; }); I.bot = null;
};
const road = async (place) => { const V = globalThis.__vr; await V.go('escape', { run: V.fakeRun(place, { hold: true }) }); V.input.bot = { move: { x: 0, y: 1 }, run: false, action: false, throw: false, tool: false }; V.fast(9); V.input.bot = null; };

export async function uiScan(H, { only = '', langs = ['zh', 'en'], places = ['corner', 'reserve', 'casino'], log = () => {} } = {}) {
  const pages = await registry('pages', only), rows = [], add = (id, lang, bad) => { rows.push({ id, lang, bad }); if (bad.length) log(`${id}  ${lang}\n    ${bad.slice(0, 10).join('\n    ')}`); };
  for (const lang of langs) {
    const g = await H.open({ params: 'debug&fresh&q=low&noloop&norender&mode=free', w: 1280, h: 800, lang });
    for (const p of pages) try { await openPage(g.page, p); add(p.id, lang, await g.page.evaluate(scan)); } catch (e) { add(p.id, lang, ['打不开  ' + e.message.split('\n')[0].slice(0, 160)]); }
    if (!only) for (const place of places) for (const [name, go] of [['银行', () => g.page.evaluate(visit, { place, ch: { corner: 1, reserve: 6, casino: 3 }[place] || 4 })], ['路上', () => g.page.evaluate(road, place)]]) try { await go(); add(`${name}.${place}`, lang, await g.page.evaluate(scan)); } catch (e) { add(`${name}.${place}`, lang, ['进不去  ' + e.message.split('\n')[0].slice(0, 160)]); }
    if (g.errors.length) add('页面报错', lang, [...new Set(g.errors)].slice(0, 5)); await g.close();
  }
  return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(); let rows = [];
  try { rows = await uiScan(H, { only: a.only || '', langs: a.lang ? [a.lang] : undefined, places: a.place ? a.place.split(',') : undefined, log: console.log }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.bad.length); console.log(`看了 ${rows.length} 页次；有问题 ${bad.length} 页次、${bad.reduce((n, r) => n + r.bad.length, 0)} 条`); process.exit(bad.length ? 1 : 0);
}
