// 页面登记：《今日头版》。飞出来停在眼前的那张、翻旧报纸、还没有报纸。存档和收场跟 street.js 用同一套。
// 手动看：npm run dev 后在控制台里 (await import('/tools/pages/paper.js')).old()
import { demo, dress } from './street.js';

export default [
  { id: 'paper.fly', kind: 'page', open: async () => (await import('/tools/pages/paper.js')).fly('n8') },
  { id: 'paper.long', kind: 'page', open: async () => (await import('/tools/pages/paper.js')).fly('r.parrot', 'big1') }, // 标题长、边栏还有一条
  { id: 'paper.old', kind: 'page', open: async () => (await import('/tools/pages/paper.js')).old() },
  { id: 'paper.none', kind: 'page', open: async () => (await import('/tools/pages/paper.js')).old(0) },
];
const V = () => globalThis.__vr, step = (n) => { for (let i = 0; i < n; i++) V().step(1 / 30); };
const E = (S) => ({ engine: S.engine, scene: S.street, town: S.town, light: S.light, folk: S.folk });
/** 一期报纸，料都填上 */
export const edition = (id, no = 14, also = null) => ({ id, no, ad: no % 12, v: { b: '面条二队', p: 'savings', n: 12, m: 10895118, c: 'bear', s: 'tea', out: 23, left: 7 }, ...(also && { also }) });
/** 飞出来停住那一刻 */
export async function fly(id, also) {
  const off = await dress(), S = V().cur, { HEAD } = await import('/src/data/headlines.js'), { default: news } = await import('/src/street/show/news.js'), ed = { ...edition(id, 14, also), shot: HEAD[id].shot }; S.runner.push(news({ news: ed })); for (let i = 0; i < 90 && !document.querySelector('.np canvas'); i++) { step(1); await new Promise((ok) => setTimeout(ok, 0)); } for (let i = 0; i < 26; i++) { step(1); await new Promise((ok) => setTimeout(ok, 0)); } return async () => { S.runner.skipAll(); await off(); };
}
/** 翻旧报纸。n 存着几期 */
export async function old(n = 5) {
  const ids = ['b2', 'r.pot', 'n5', 's.tea', 'x1', 'n8', 'chain', 'q2'], off = await dress((d) => { demo(d); d.street.news = ids.slice(0, n).map((id, i) => { const { shot, ...e } = edition(id, 9 + i); void shot; return e; }); return d; }), S = V().cur, { openPapers } = await import('/src/street/ui/paper.js'), { shootNow } = await import('/src/street/press.js');
  const shut = openPapers(S, { shoot: (ed) => new Promise((ok) => { const f = () => { S.holds.delete(f); ok(shootNow(E(S), ed)); }; S.holds.add(f); }) }); step(3); await new Promise((ok) => setTimeout(ok, 30)); step(2); return async () => { shut?.(); await off(); };
}
