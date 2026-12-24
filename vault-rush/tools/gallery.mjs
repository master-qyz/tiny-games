// 陈列室截图：node tools/gallery.mjs <set>[:json选项] ...  → .shots/art/<set>[_name].png
// 例：node tools/gallery.mjs loot 'van:{"yaw":3.6,"name":"back","only":[1]}'
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = resolve(ROOT, '.shots/art');
mkdirSync(OUT, { recursive: true });
const { createServer } = await import('vite');
const port = 8300 + Math.floor(Math.random() * 1500), cacheDir = resolve(ROOT, 'node_modules/.vite-g' + port);
const server = await createServer({ root: ROOT, logLevel: 'error', cacheDir, server: { port, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const kill = setTimeout(() => process.exit(2), 110000);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const W = +(process.env.W || 1200), H = +(process.env.H || 750);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => console.log('pageerror', (e.stack || e.message).slice(0, 900)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) console.log('console', m.text().slice(0, 900)); });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/tools/gallery.html?noloop&nobar&q=${process.env.Q || 'mid'}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.__ready, null, { timeout: 40000 });
  for (const a of process.argv.slice(2)) {
    const i = a.indexOf(':'), set = i < 0 ? a : a.slice(0, i), o = i < 0 ? {} : JSON.parse(a.slice(i + 1));
    const t0 = Date.now();
    const info = await page.evaluate(([s, opt]) => { const r = __gal.show(s, opt); __gal.render(); return r; }, [set, o]);
    const f = `${OUT}/${set}${o.name ? '_' + o.name : ''}.png`;
    await page.screenshot({ path: f });
    console.log(f, Date.now() - t0 + 'ms'); if (!o.quiet) console.log('  ' + info.join(' | '));
  }
} catch (e) { console.log('ERR', e.message.slice(0, 600)); }
clearTimeout(kill); await browser.close(); await server.close(); rmSync(cacheDir, { recursive: true, force: true }); process.exit(0);
