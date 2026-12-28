// 无头试玩驱动：启动独立的 vite 开发服务器 + Chromium(软件 WebGL)，给脚本一个 page。
// 用法：
//   import { launch } from './drive.mjs';
//   const g = await launch({ params: 'debug&scene=heist&bank=0&q=low&noloop', w: 960, h: 600 });
//   await g.page.evaluate(() => __vr.fast(5));      // 逻辑快进（不渲染，很快）
//   await g.shot('.shots/x.png');                   // 渲染一帧并截图（软件渲染约 1~4 秒）
//   console.log(g.errors); await g.close();
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function launch({ params = 'debug&q=low&noloop', w = 960, h = 600, mobile = null, dist = false, hmr = false, scale = 1, init = null } = {}) {
  let url, server;
  if (dist) url = 'file://' + resolve(ROOT, 'dist/index.html');
  else {
    const { createServer } = await import('vite');
    const port = 5200 + Math.floor(Math.random() * 750);
    server = await createServer({ root: ROOT, logLevel: 'error', cacheDir: resolve(ROOT, 'node_modules/.vite-' + port), server: { port, host: '127.0.0.1', hmr: hmr ? undefined : false, watch: hmr ? undefined : null } });
    await server.listen();
    url = `http://127.0.0.1:${server.config.server.port}/`;
  }
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
  const browser = await chromium.launch({ proxy, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext(mobile ? { ...devices[mobile] } : { viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000); if (init) await page.addInitScript(init);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message).slice(0, 700)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 500)); });
  page.on('console', (m) => { if (m.type() === 'warning' && /GL_INVALID|INVALID_OPERATION/.test(m.text())) errors.push('显卡警告: ' + m.text().slice(0, 300)); }); // 画面可能照常，但说明有绘制被驱动拒绝
  await page.goto(url + '?' + params, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot') || document.querySelector('#boot span')?.textContent.startsWith('启动失败'), null, { timeout: 90000 }).catch((e) => { console.log('启动超时', errors); throw e; });
  return {
    page, errors, browser, url,
    async shot(path) {
      const p = resolve(ROOT, path); mkdirSync(dirname(p), { recursive: true });
      await page.evaluate(() => { const g = __vr; if (g.cur) { g.engine.render(g.cur.scene, g.cur.camera, 0.016); } });
      await page.screenshot({ path: p, timeout: 120000 });
      return p;
    },
    async close() { await browser.close(); await server?.close(); if (server) (await import('node:fs')).rmSync(server.config.cacheDir, { recursive: true, force: true }); },
  };
}
