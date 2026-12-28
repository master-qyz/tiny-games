// 来回十次，看内存涨不涨。
//   node tools/leak.mjs [--n=10] [--only=bank,road,panel,special] [--q=mid]
// 四条线：bank 老街↔银行；special 老街↔特殊地点（登记了才跑）；road 银行→撤离→老街；panel 把登记的每一页开一遍关一遍。
// 从第 3 轮起：几何、贴图、着色器、显存、帧缓冲一个都不许涨；页面节点、监听涨幅 ≤2%；JS 堆 ≤15%（头两轮有缓存要建，不算）。
import { readFileSync } from 'node:fs';
import { host, registry, openPage, openScene, cli, isMain } from './drive.mjs';
const LIM = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url), 'utf8')).leak, HOOK = readFileSync(new URL('./gl-hook.js', import.meta.url), 'utf8');
const NAMES = { geo: '几何', tex: '贴图', prog: '着色器', fb: '帧缓冲', texMB: '贴图显存', rbMB: '缓冲显存', nodes: '页面节点', listeners: '监听', heap: 'JS 堆' };
const home = async () => { __vr.ui.closeAll(); await __vr.go('street', { mode: 'free' }); __vr.fast(1); };

export async function leak(H, { n = 10, only = '', q = 'mid', log = () => {} } = {}) {
  const scenes = await registry('scenes'), pages = (await registry('pages')).filter((p) => p.kind !== 'hud'), want = only ? only.split(',') : null, rows = [];
  const banks = scenes.filter((s) => s.kind === 'bank' && s.id.endsWith('.calm')), roads = scenes.filter((s) => s.kind === 'escape'), special = scenes.filter((s) => s.kind === 'special');
  const lines = [['bank', '老街↔银行', async (g, i) => { await openScene(g.page, banks[i % 2]); await g.page.evaluate(home); }], ['road', '银行→撤离→老街', async (g, i) => { await openScene(g.page, banks[i % 2]); await openScene(g.page, roads[i % 2]); await g.page.evaluate(home); }],
    special.length && ['special', '老街↔特殊地点', async (g, i) => { await openScene(g.page, special[i % special.length]); await g.page.evaluate(home); }], pages.length && ['panel', '开关每个面板', async (g) => { for (const p of pages) await openPage(g.page, p); await g.page.evaluate(async () => { await globalThis.__close?.(); globalThis.__close = null; globalThis.__kitPage?.close(); __vr.ui.closeAll(); __vr.step(1 / 60); }); }]].filter(Boolean);
  for (const [id, name, run] of lines) {
    if (want && !want.includes(id)) continue; const g = await H.open({ params: `debug&fresh&q=${q}&noloop&mode=free`, w: 640, h: 360, init: HOOK }), cdp = await g.ctx.newCDPSession(g.page), T = []; await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable'); log(name);
    try {
      for (let i = 0; i < n; i++) {
        await run(g, i); const m = await g.page.evaluate(async () => { await new Promise((r) => setTimeout(r, 250)); __frame(1); return __memo(); }); await cdp.send('HeapProfiler.collectGarbage');
        const P = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])), r = { ...Object.fromEntries(['geo', 'tex', 'prog', 'fb', 'texMB', 'rbMB'].map((k) => [k, m[k]])), nodes: P.Nodes, listeners: P.JSEventListeners, heap: +(P.JSHeapUsedSize / 1048576).toFixed(1) };
        T.push(r); log(`  ${String(i + 1).padStart(2)}  ` + Object.entries(r).map(([k, v]) => `${NAMES[k]} ${v}`).join('  '));
      }
      const bad = []; if (T.length > 4) for (const k in NAMES) { const a = Math.max(T[2][k], T[3][k]), b = Math.max(T.at(-1)[k], T.at(-2)[k]), lim = LIM[k] || 1; if (b > a * lim + 1e-6) bad.push(`${NAMES[k]} ${a} → ${b}`); } // 单双轮去的地方不同，各取两轮里大的那个比
      if (g.errors.length) bad.push('报错 ' + g.errors[0].slice(0, 200)); rows.push({ id, name, bad }); log(bad.length ? '红  ' + bad.join('；') : '绿');
    } catch (e) { rows.push({ id, name, bad: ['走不下去：' + e.message.split('\n')[0].slice(0, 200)] }); log('红  ' + rows.at(-1).bad[0]); } await g.close();
  }
  return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(); let rows = []; try { rows = await leak(H, { n: +a.n || 10, only: a.only || '', q: a.q || 'mid', log: console.log }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.bad.length); console.log(`${rows.length} 条线，涨了的 ${bad.length} 条`); process.exit(bad.length ? 1 : 0);
}
