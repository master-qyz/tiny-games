// 真页面查漏：英文模式下把登记的每一页和几个最糟画面走一遍，抓界面里、贴图上剩下的中文；中文模式下抓没换掉的英文键 {action}、[object 之类。
//   node tools/zh-live.mjs [--only=core] [--out=.shots/en] [--dist=dist]      --out：每页顺手截一张；--dist：看打好包的成品（页面只能走界面能到的那几个）
// 故意留中文的写 Z('…')：源码里所有 Z() 的字都放行（招牌照中文画、英文挂小牌）。
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { host, registry, openPage, openScene, cli, isMain } from './drive.mjs';
import { HAN, ROOT, walk } from './zh-scan.mjs';

/** 源码里标了 Z('…') 的字；拼在一起的（字体清单）按单字放行不算，免得什么都放过 */
export function kept() { const out = new Set(); for (const f of walk(join(ROOT, 'src')).filter((x) => x.endsWith('.js') && !relative(ROOT, x).endsWith('core/fonts.js'))) for (const m of readFileSync(f, 'utf8').matchAll(/\bZ\((['"`])((?:(?!\1).)*)\1\)/g)) out.add(m[2]); return [...out].filter((s) => HAN.test(s)).sort((a, b) => b.length - a.length); /* 长的先去掉：放行了单字“中”，“中文”还得整个认得 */ }
const HOOK = () => { const H = /[\u3400-\u9fff]/, S = (globalThis.__zhDraw = new Set()); for (const C of [globalThis.CanvasRenderingContext2D, globalThis.OffscreenCanvasRenderingContext2D]) if (C) for (const k of ['fillText', 'strokeText']) { const f = C.prototype[k]; C.prototype[k] = function (t, ...a) { if (H.test(t)) S.add(String(t)); return f.call(this, t, ...a); }; } };
const look = (keep) => {
  const H = /[\u3400-\u9fff]/, bad = new Set(), w = document.createTreeWalker(document.getElementById('ui'), NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), ok = (s) => { for (const k of keep) s = s.replaceAll(k, ''); return !H.test(s); }, odd = /\{\w+\+?\}|\[object|\bnull\b|undefined|NaN|L is not|=>/;
  while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) { if (n.parentElement.checkVisibility() && ((document.documentElement.lang === 'en' && H.test(n.data) && !ok(n.data)) || odd.test(n.data))) bad.add(n.data.trim().slice(0, 40)); } else for (const k of ['aria-label', 'title', 'placeholder']) { const v = n.getAttribute(k); if (v && document.documentElement.lang === 'en' && H.test(v) && !ok(v)) bad.add(`${k}=${v.slice(0, 40)}`); } }
  const draw = document.documentElement.lang === 'en' ? [...(globalThis.__zhDraw || [])].filter((s) => !ok(s)) : []; /* 中文版贴图上本来就该是中文 */ globalThis.__zhDraw?.clear(); return { bad: [...bad].slice(0, 20), draw: draw.slice(0, 20) };
};
export async function zhLive(H, { only = '', out = '', langs = ['en', 'zh'], scenes = true, log = () => {} } = {}) {
  const keep = kept(), rows = [];
  for (const lang of langs) {
    const g = await H.open({ params: 'debug&fresh&q=low&noloop&norender&mode=free', w: 1280, h: 800, lang, init: `(${HOOK})()` }), note = (id, r) => { rows.push({ id, lang, ...r }); if (r.bad.length || r.draw.length) log(`${id}  ${lang}${r.bad.length ? '\n    界面：' + r.bad.join(' | ') : ''}${r.draw.length ? '\n    贴图：' + r.draw.join(' | ') : ''}`); };
    note('开机', await g.page.evaluate(look, keep));
    for (const p of await registry('pages', only)) { try { await openPage(g.page, p); note(p.id, await g.page.evaluate(look, keep)); if (out) await g.page.screenshot({ path: join(ROOT, out, `${p.id}-${lang}.png`) }); } catch (e) { note(p.id, { bad: ['打不开 ' + e.message.split('\n')[0].slice(0, 120)], draw: [] }); } }
    if (scenes && lang === 'en') for (const s of await registry('scenes', only)) { try { await openScene(g.page, s); note(s.id, await g.page.evaluate(look, keep)); if (out) await g.shot(join(out, `${s.id}-${lang}.png`)); } catch (e) { note(s.id, { bad: ['进不去 ' + e.message.split('\n')[0].slice(0, 120)], draw: [] }); } }
    if (g.errors.length) note('页面报错', { bad: [...new Set(g.errors)].slice(0, 5), draw: [] }); await g.close();
  }
  return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host({ dist: a.dist || false }); let rows = []; try { rows = await zhLive(H, { only: a.only || '', out: a.out || '', langs: a.lang ? [a.lang] : undefined, scenes: !a.noscenes, log: console.log }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.bad.length || r.draw.length); console.log(`看了 ${rows.length} 处；有漏的 ${bad.length} 处：界面 ${bad.reduce((n, r) => n + r.bad.length, 0)} 句，贴图 ${bad.reduce((n, r) => n + r.draw.length, 0)} 句`); process.exit(bad.length ? 1 : 0);
}
