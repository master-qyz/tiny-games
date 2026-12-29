// 来回十次，看内存涨不涨。
//   node tools/leak.mjs [--n=10] [--only=bank,road,grow,panel,special] [--q=mid]
// 五条线：bank 老街↔银行；grow 装备、店、老物件换来换去再进银行；special 老街↔特殊地点（登记了才跑）；road 银行→撤离→老街；panel 把登记的每一页开一遍关一遍。
// 第一圈（每个地方都去过一次）不算，从第二圈起：几何、贴图、着色器、显存、帧缓冲一个都不许涨；页面节点、监听涨幅 ≤2%；JS 堆 ≤15%（第一圈有缓存要建）。
import { readFileSync } from 'node:fs';
import { host, registry, openPage, openScene, cli, isMain } from './drive.mjs';
const LIM = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url), 'utf8')).leak, HOOK = readFileSync(new URL('./gl-hook.js', import.meta.url), 'utf8');
const NAMES = { geo: '几何', tex: '贴图', prog: '着色器', fb: '帧缓冲', texMB: '贴图显存', rbMB: '缓冲显存', nodes: '页面节点', listeners: '监听', heap: 'JS 堆', cvMB: '画布' };
const home = async () => { __vr.ui.closeAll(); await __vr.go('street', { mode: 'free' }); __vr.fast(1); };

export async function leak(H, { n = 10, only = '', q = 'mid', log = () => {} } = {}) {
  const scenes = await registry('scenes'), pages = (await registry('pages')).filter((p) => p.kind !== 'hud'), want = only ? only.split(',') : null, rows = [];
  const banks = scenes.filter((s) => s.kind === 'bank' && s.id.endsWith('.calm')), roads = scenes.filter((s) => s.kind === 'escape'), special = [...new Map(scenes.filter((s) => s.kind === 'special').reverse().map((s) => [s.id.split('.')[1], s])).values()].reverse(); // 特殊地点每处只取登记的头一个画面
  const lines = [['bank', '老街↔银行', async (g, i) => { await openScene(g.page, banks[i % 2]); await g.page.evaluate(home); }], ['road', '银行→撤离→老街', async (g, i) => { await openScene(g.page, banks[i % 2]); await openScene(g.page, roads[i % 2]); await g.page.evaluate(home); }],
    ['grow', '每单都买东西', async (g, i) => { await g.page.evaluate(async (k) => { // 四副身家轮着换：装备、店、摆设、老物件、口袋都不一样，换完回街、进银行、回街，头版照片也拍一张。换回来过的身家不许再多占一块
      const V = __vr, d = V.state.d, { GEAR } = await import('/src/data/gear.js'), relics = ['pot', 'parrot', 'cannon', 'chair', 'fish', 'wax', 'jukebox', 'engine'], plaza = ['lamp', 'chess', 'grill', 'line', 'lantern', 'candy', 'toycar', 'tree'];
      d.stat.runs = 40; d.stat.wins = 36; d.story.ch = 6; d.cash = 9e4; d.street.tier = 1 + k; for (const id in d.gear) d.gear[id] = Math.min(GEAR[id].max, k * 3); for (const id in d.street.shops) d.street.shops[id] = k; d.relics.home = Object.fromEntries(relics.slice(0, k * 2).map((r) => [r, 3])); d.street.plaza = Object.fromEntries(plaza.slice(0, k * 2).map((r) => [r, { at: 0, on: 1 }])); d.kit.sets[d.kit.cur].items = [['mitts'], ['hammer'], ['pads', 'score'], []][k]; V.state._stats = null; V.state.touch();
      __vr.ui.closeAll(); await V.go('street', { mode: 'free' }); __vr.fast(1); }, i % 4); await openScene(g.page, banks[i % 2]); await g.page.evaluate(home); }, 4],
    special.length && ['special', '老街↔特殊地点', async (g, i) => { await openScene(g.page, special[i % special.length]); await g.page.evaluate(home); }, special.length], pages.length && ['panel', '开关每个面板', async (g) => { for (const p of pages) await openPage(g.page, p); await g.page.evaluate(async () => { await globalThis.__close?.(); globalThis.__close = null; globalThis.__kitPage?.close(); __vr.ui.closeAll(); __vr.step(1 / 60); }); }]].filter(Boolean);
  for (const [id, name, run, places = 2] of lines) { // places：几个地方轮流去
    const lap = Math.max(2, places), N = Math.max(n, lap * 3);
    if (want && !want.includes(id)) continue; const g = await H.open({ params: `debug&fresh&q=${q}&noloop&mode=free`, w: 640, h: 360, init: HOOK }), cdp = await g.ctx.newCDPSession(g.page), T = []; await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable'); log(name);
    try {
      for (let i = 0; i < N; i++) {
        await run(g, i); const m = await g.page.evaluate(async () => { await new Promise((r) => setTimeout(r, 250)); __frame(1); return __memo(); }); for (let k = 0; k < 3; k++) { await cdp.send('HeapProfiler.collectGarbage'); await g.page.waitForTimeout(60); } m.cvMB = await g.page.evaluate(() => __cvMB());
        const P = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])), r = { ...Object.fromEntries(['geo', 'tex', 'prog', 'fb', 'texMB', 'rbMB', 'cvMB'].map((k) => [k, m[k]])), nodes: P.Nodes, listeners: P.JSEventListeners, heap: +(P.JSHeapUsedSize / 1048576).toFixed(1) };
        T.push(r); log(`  ${String(i + 1).padStart(2)}  ` + Object.entries(r).map(([k, v]) => `${NAMES[k]} ${v}`).join('  '));
      }
      const bad = []; if (T.length > lap * 2) for (const k in NAMES) { const top = (q) => Math.max(...q.map((x) => x[k])), a = top(T.slice(lap, lap * 2)), b = top(T.slice(-lap)), lim = LIM[k] || 1; if (b > a * lim + 1e-6) bad.push(`${NAMES[k]} ${a} → ${b}`); } // 每轮去的地方不同，拿整圈里最大的那个比
      if (g.errors.length) bad.push('报错 ' + g.errors[0].slice(0, 200)); rows.push({ id, name, bad }); log(bad.length ? '红  ' + bad.join('；') : '绿');
    } catch (e) { rows.push({ id, name, bad: ['走不下去：' + e.message.split('\n')[0].slice(0, 200)] }); log('红  ' + rows.at(-1).bad[0]); } await g.close();
  }
  return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(); let rows = []; try { rows = await leak(H, { n: +a.n || 10, only: a.only || '', q: a.q || 'mid', log: console.log }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.bad.length); console.log(`${rows.length} 条线，涨了的 ${bad.length} 条`); process.exit(bad.length ? 1 : 0);
}
