// 无头截图：node tools/shot.mjs <页面?参数> <输出.png> [--w=960 --h=540 --frames=16 --dt=0.033 --eval="js" --wait=60000 --dpr=1 --mobile="iPad Pro 11 landscape" --max=绘制,万三角]
// 例：node tools/shot.mjs "dev/ocean.html?q=mid&r=sunny" .shots/ocean.png --frames=6
// 多组：node tools/shot.mjs "a.html" 1.png :: "b.html" 2.png --w=800     （共用一个浏览器，更快）
// 软件渲染很慢，全机用文件锁限制同时最多 2 个截图进程；请用小尺寸、少量帧，不要并行开很多。
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, openSync, closeSync, unlinkSync, statSync, writeSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOCKS = 2, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
export async function lock() {
  const dir = resolve(ROOT, 'node_modules/.shotlock'); mkdirSync(dir, { recursive: true });
  // 先来先得：各自放一张带时间的号牌，只有排在最前面的几位才去抢空位，免得有人一直抢不到
  const me = `t${String(Date.now()).padStart(15, '0')}-${process.pid}`, my = resolve(dir, me), drop = () => { try { unlinkSync(my); } catch {} }; writeFileSync(my, ''); process.on('exit', drop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { drop(); process.exit(1); });
  for (;;) {
    const line = readdirSync(dir).filter((f) => /^t\d+-\d+$/.test(f)).sort().filter((f) => { if (alive(Number(f.split('-')[1]))) return true; try { unlinkSync(resolve(dir, f)); } catch {} return false; });
    if (line.indexOf(me) < LOCKS) for (let i = 0; i < LOCKS; i++) {
      const f = resolve(dir, `slot${i}`);
      try { const h = openSync(f, 'wx'); writeSync(h, String(process.pid)); closeSync(h); drop(); const un = () => { try { if (readFileSync(f, 'utf8') === String(process.pid)) unlinkSync(f); } catch {} }; /* 只删自己的：放手之后别人可能已经坐进来了，退出时再删一次就等于替人让位 */ process.on('exit', un); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { un(); process.exit(1); }); return un; }
      catch { try { const pid = Number(readFileSync(f, 'utf8')); if ((pid && !alive(pid)) || Date.now() - statSync(f).mtimeMs > 15 * 60e3) unlinkSync(f); } catch {} }
    }
    await sleep(400);
  }
}
/** 供脚本化试玩：const g = await launch({ url:'index.html?x', w, h }); g.page / g.errors / g.shot(path) / g.close() */
export async function launch({ url = 'index.html', w = 960, h = 540, dpr = 1, mobile = null, wait = 120000, ready = true, nolock = false } = {}) {
  const unlock = nolock ? () => {} : await lock();
  const { createServer } = await import('vite');
  const port = 5200 + Math.floor(Math.random() * 3000);
  const server = await createServer({ root: ROOT, configFile: resolve(ROOT, 'vite.config.ts'), logLevel: 'error', cacheDir: resolve(ROOT, 'node_modules/.vite-shot-' + port), server: { port, host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  const base = `http://127.0.0.1:${server.config.server.port}/`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext(mobile ? { ...devices[mobile] } : { viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  const page = await ctx.newPage(); page.setDefaultTimeout(wait);
  const errors = [], logs = [];
  // 同一句错误一帧能刷几百遍，只留第一次；着色器编译错先抠出「ERROR:」那几行与出错处的源码
  const note = (t) => { const k = /ERROR: [^\n]*/.exec(t), at = /ERROR: \d+:(\d+)/.exec(t), src = at ? t.split('\n').find((l) => l.trimStart().startsWith('> ' + at[1] + ':')) ?? '' : '', m = k ? 'shader: ' + (/Material Name: *(\S*)/.exec(t)?.[1] ?? '') + ' ' + (t.match(/ERROR: [^\n]*/g) ?? []).slice(0, 4).join(' | ').slice(0, 700) + ' @ ' + src.trim().slice(0, 300) : t.slice(0, 700); if (!errors.includes(m)) errors.push(m); };
  page.on('pageerror', (e) => note('pageerror: ' + (e.stack || e.message)));
  page.on('console', (m) => { const t = m.text(); if (/GL_CLOSE_PATH_NV|GPU stall/.test(t)) return; if (m.type() === 'error' || /THREE\.|WebGL|shader/i.test(t)) note(m.type() + ': ' + t); else logs.push(t.slice(0, 400)); });
  let broken = ''; page.on('response', (r) => { if (r.status() >= 500) broken ||= r.url().replace(base, ''); }); page.on('pageerror', (e) => { if (/does not provide an export|Failed to fetch dynamically|SyntaxError/.test(e.stack || e.message)) broken ||= e.message; });
  const g = {
    page, errors, logs, browser, base, server,
    async open(u, r = ready) {
      // 同事可能正改到一半：模块加载失败（500 或缺导出）就等一会儿再试，别白排一次队
      for (let k = 0; ; k++) {
        broken = ''; await page.goto(base + u + (u.includes('?') ? '&' : '?') + 'shot=1', { waitUntil: 'domcontentloaded' }); if (!r) return;
        const t0 = Date.now(); for (;;) { if (await page.evaluate(() => !!(globalThis.__ready || globalThis.__fail))) return; if (broken) break; if (Date.now() - t0 > wait) throw new Error('等不到 __ready：' + u + '\n' + errors.join('\n').slice(0, 1500)); await sleep(250); }
        if (k >= 8) throw new Error('页面加载不起来：' + broken); console.log('工作树正被改动，15 秒后重试：' + broken.slice(0, 160)); errors.length = 0; await sleep(15e3);
      }
    },
    async shot(path) { const p = resolve(ROOT, path); mkdirSync(dirname(p), { recursive: true }); await page.screenshot({ path: p, timeout: wait }); return p; },
    async close() { await browser.close(); await server.close(); (await import('node:fs')).rmSync(server.config.cacheDir, { recursive: true, force: true }); unlock(); },
  };
  await g.open(url);
  return g;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = {}, pos = []; for (const a of process.argv.slice(2)) { const m = /^--([\w-]+)=?([\s\S]*)$/.exec(a); if (m) opt[m[1]] = m[2] || '1'; else if (a !== '::') pos.push(a); }
  if (pos.length < 2) { console.error('用法见文件头'); process.exit(1); }
  let g, bad = false; const t0 = Date.now();
  for (let i = 0; i + 1 < pos.length; i += 2) {
    if (!g) g = await launch({ url: pos[i], w: +(opt.w ?? 960), h: +(opt.h ?? 540), dpr: +(opt.dpr ?? 1), mobile: opt.mobile ?? null, wait: +(opt.wait ?? 120000) }); else await g.open(pos[i]);
    const ms = await g.page.evaluate(([n, dt]) => { const a = performance.now(); globalThis.__frames?.(n, dt); return performance.now() - a; }, [+(opt.frames ?? 16), +(opt.dt ?? 0.033)]);
    const st = await g.page.evaluate(() => globalThis.__stats?.()); if (st) { console.log(`绘制 ${st.calls} 三角 ${(st.tris / 1e4).toFixed(1)}万 程序 ${st.programs} 纹理 ${st.textures}`); if (opt.max) { const [a, b] = opt.max.split(',').map(Number); if (st.calls > a || st.tris > b * 1e4) { console.log('!! 超出预算'); bad = true; } } }
    const cards = await g.page.evaluate(() => globalThis.__cards?.()); if (cards) console.log(cards);
    if (opt.eval) console.log('eval:', JSON.stringify(await g.page.evaluate(opt.eval)));
    console.log(await g.shot(pos[i + 1]), `${(ms / +(opt.frames ?? 16)).toFixed(0)}ms/帧`);
    for (const e of g.errors.splice(0)) { console.log('!!', e); bad = true; }
  }
  await g.close(); console.log(`用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`); process.exit(bad ? 2 : 0);
}
