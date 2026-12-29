// 焦点扫描：每一页从起点出发只按方向键，每个能点的都走得到、走得回来，最远不超过 14 下；弹窗手柄按 B 能退。
//   node tools/focus-scan.mjs [--only=core,kit.panel] [--screen=deck,ipadl] [--lang=zh] [--max=14]
// 用的是游戏自己的 core/focus.js（开发服务器里 import 到的是同一份），不另写一套算法。kind:'hud' 的页不查。
import { host, registry, SCREENS, openPage, cli, isMain } from './drive.mjs';

const walk = async ({ modal, max }) => {
  const F = (await import('/src/core/focus.js')).focus, nm = (n) => (n.rect ? '◇' + (n.label || n.id) : (n.getAttribute('aria-label') || n.textContent || n.className || n.tagName).trim().replace(/\s+/g, ' ').slice(0, 18)), V = __vr;
  if (!F.top()) return { n: 0, far: 0, bad: ['这一页没有登记 focus.scope'] }; if (!F.cur()) F.move('down');
  const L = F.list(), first = F.cur() || L[0], bad = [], key = (n) => (n.rect ? L.find((m) => m.rect && m.id === n.id) || n : n); if (!L.length || !first) return { n: 0, far: 0, bad: ['没有能停的地方'] };
  const seen = new Map([[key(first), 0]]), from = new Map(), q = [key(first)], dead = new Set();
  while (q.length) { const n = q.shift(); for (const d of ['up', 'down', 'left', 'right']) { if (n.type === 'range' && (d === 'left' || d === 'right')) continue; F.set(n); if (!n.rect && n.isConnected && F.cur() !== n) { dead.add(n); break; } const m = F.pick(n, d); if (!m) continue; const k = key(m); (from.get(k) || from.set(k, new Set()).get(k)).add(n); if (!seen.has(k)) { seen.set(k, seen.get(n) + 1); q.push(k); } } }
  if (dead.size) bad.push('停不住，按到它前面就走不动了：' + [...dead].slice(0, 6).map(nm).join('、')); // 灰着的按钮浏览器不让它拿焦点
  const miss = L.filter((n) => !seen.has(n) && (n.rect || n.isConnected)); /* 焦点一到就重画的页面，旧按钮已经不在了，换上来的那个自己会走到 */ if (miss.length) bad.push('走不到：' + miss.slice(0, 6).map(nm).join('、'));
  const back = new Set([key(first)]), b = [key(first)]; while (b.length) for (const p of from.get(b.shift()) || []) if (!back.has(p)) { back.add(p); b.push(p); } const lost = [...seen.keys()].filter((n) => !back.has(n)); if (lost.length) bad.push('回不来：' + lost.slice(0, 6).map(nm).join('、'));
  const far = Math.max(...seen.values()); if (far > max) bad.push(`最远要按 ${far} 下：` + nm([...seen].find(([, v]) => v === far)[0]));
  if (modal) { const n0 = V.ui.stack.length, s0 = F.top(); for (let i = 0; i < 12 && F.top() === s0; i++) if (!F.back()) break; if (V.ui.stack.length >= n0 && F.top() === s0) bad.push('按 B 退不出去'); }
  return { n: L.length, far, bad };
};
export async function focusScan(H, { only = '', screens = ['deck', 'ipadl'], langs = ['zh', 'en'], max = 14, log = () => {} } = {}) {
  const pages = (await registry('pages', only)).filter((p) => p.kind !== 'hud'), rows = [];
  for (const lang of langs) {
    const S0 = SCREENS[screens[0]], g = await H.open({ params: 'debug&fresh&q=low&noloop&norender&mode=free', w: S0.w, h: S0.h, pad: 'deck', lang });
    for (const k of screens) {
      const S = SCREENS[k]; await g.page.setViewportSize({ width: S.w, height: S.h });
      for (const p of pages) { let r; try { await openPage(g.page, p); r = await g.page.evaluate(walk, { modal: p.kind === 'modal', max }); } catch (e) { r = { n: 0, far: 0, bad: ['打不开  ' + e.message.split('\n')[0].slice(0, 160)] }; } rows.push({ id: p.id, screen: S.name, lang, ...r }); log(`${r.bad.length ? '红' : '绿'}  ${p.id.padEnd(16)} ${S.name.padEnd(12)} ${lang}  ${r.n} 个，最远 ${r.far} 下${r.bad.length ? '\n    ' + r.bad.join('\n    ') : ''}`); }
    }
    if (g.errors.length) { rows.push({ id: '页面报错', screen: '', lang, n: 0, far: 0, bad: [...new Set(g.errors)].slice(0, 5) }); log('报错 ' + g.errors.slice(0, 3).join('\n')); } await g.close();
  }
  return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(); let rows = [];
  try { rows = await focusScan(H, { only: a.only || '', screens: a.screen ? a.screen.split(',') : undefined, langs: a.lang ? [a.lang] : undefined, max: +a.max || 14, log: console.log }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.bad.length); console.log(`${rows.length} 页次，不过的 ${bad.length} 页次`); process.exit(bad.length ? 1 : 0);
}
