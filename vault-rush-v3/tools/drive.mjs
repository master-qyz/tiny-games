// 无头试玩驱动：启动独立的 vite 开发服务器 + Chromium(软件 WebGL)，给脚本一个 page。
// 用法：
//   import { launch } from './drive.mjs';
//   const g = await launch({ params: 'debug&q=low&noloop', w: 960, h: 600 });          // 默认中文；lang: 'en' 开英文
//   await g.page.evaluate(() => __vr.debug.start({ place: 'corner', first: true }));   // 直接进一单
//   await g.page.evaluate(() => __vr.fast(5));      // 逻辑快进（不渲染，很快）
//   await g.shot('.shots/x.png');                   // 渲染一帧并截图（软件渲染约 1~4 秒）
//   await g.tapPad('A');                            // launch({ pad: 'xbox'|'ps'|'deck' }) 插着一只假手柄，按一下
//   console.log(g.errors); await g.close();
import { createRequire } from 'node:module';
import { mkdirSync, existsSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** 登记表：读 tools/<dir>/*.js，把每个文件 export default 的数组接成一张。dir：'pages' | 'scenes' | 'bots' */
export async function registry(dir, only = '') {
  const out = [], d = resolve(ROOT, 'tools', dir); if (!existsSync(d)) return out;
  for (const f of readdirSync(d).filter((n) => n.endsWith('.js')).sort()) { const list = (await import(pathToFileURL(resolve(d, f)).href)).default; if (!Array.isArray(list)) throw new Error(`tools/${dir}/${f} 要 export default 一个数组`); for (const x of list) out.push({ from: f.slice(0, -3), ...x }); }
  const seen = new Set(); for (const x of out) { if (seen.has(x.id)) throw new Error(`tools/${dir}：id 重了 ${x.id}`); seen.add(x.id); }
  const want = only ? String(only).split(',') : null; return want ? out.filter((x) => want.some((w) => x.id === w || x.from === w || x.id.startsWith(w + '.'))) : out;
}
/** 要看的屏幕。safe：刘海、小白条让出来的边（左右、下） */
export const SCREENS = {
  se: { name: 'iPhone SE 竖', w: 320, h: 568, touch: true, scale: 2 }, ip13: { name: 'iPhone 13 竖', w: 390, h: 664, touch: true, scale: 2 }, ip13l: { name: 'iPhone 13 横', w: 750, h: 342, touch: true, scale: 2 },
  ipad: { name: 'iPad 竖', w: 810, h: 1080, touch: true, scale: 1 }, ipadl: { name: 'iPad 横', w: 1080, h: 810, touch: true, scale: 1 }, deck: { name: 'Deck 1280×800', w: 1280, h: 800, pad: 'deck', scale: 1 },
};
/** 打开登记的一页：先回到干净的老街，关掉所有弹窗，再执行它的 open。open 可以还一个收拾用的函数 */
export async function openPage(page, p) {
  await page.evaluate(async () => { const V = __vr; V.ui.instant = true; await globalThis.__close?.(); globalThis.__close = null; globalThis.__kitPage?.close(); V.ui.closeAll(); if (V.paused) await V.pause(false); if (V.name !== 'street') await V.go('street', { mode: 'free' }); V.input.use?.(globalThis.__pad ? 'pad' : navigator.maxTouchPoints ? 'touch' : 'kbm'); });
  await page.evaluate(async ({ f, arg }) => { const r = await (0, eval)(`(${f})`)(arg); globalThis.__close = typeof r === 'function' ? r : null; }, { f: String(p.open), arg: p.arg });
  await page.evaluate(async () => { await document.fonts.ready; for (let i = 0; i < 4; i++) __vr.step(1 / 60); for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) try { a.finish(); } catch { /* 停不住的就算了 */ } });
}

/** 走进登记的一个画面：随机数先固定住，走完停在那一刻 */
export async function openScene(page, s) {
  await page.evaluate(async ({ f, arg }) => { const V = __vr, R = Math.random; V.ui.instant = true; V.ui.closeAll(); if (V.paused) await V.pause(false); let n = 5; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; try { await (0, eval)(`(${f})`)(arg); } finally { Math.random = R; } if (V.cur !== V.scenes?.street) V.rest?.(); /* 自己另搭了一条街的画面：真街那份别算进显存 */ }, { f: String(s.run), arg: s.arg });
}

/** 假手柄：换掉 navigator.getGamepads。页面里 __pad.set('A',1)、__pad.stick('L',x,y)（y 上为负，和真手柄一样）、__pad.off() */
const PADS = { xbox: 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', ps: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', deck: 'Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)', odd: 'Old USB Joystick (Vendor: 0079 Product: 0006)' };
const fakePad = ({ id, odd }) => {
  const N = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 }, log = [];
  const g = { id, index: 0, connected: true, mapping: odd ? '' : 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { playEffect: (k, o) => { log.push(o); return Promise.resolve('complete'); }, reset: () => Promise.resolve('complete') } };
  let on = true; const touch = () => { g.timestamp++; }; navigator.getGamepads = () => (on ? [g, null, null, null] : [null, null, null, null]);
  const tell = (t) => { const e = new Event(t); Object.defineProperty(e, 'gamepad', { value: g }); dispatchEvent(e); };
  globalThis.__pad = { log, set: (b, v = 1) => { const o = g.buttons[N[b] ?? b]; o.value = +v; o.pressed = v > .5; touch(); }, stick: (s, x, y) => { const i = s === 'R' ? 2 : 0; g.axes[i] = x; g.axes[i + 1] = y; touch(); }, off: () => { on = false; tell('gamepaddisconnected'); }, on: () => { on = true; tell('gamepadconnected'); } };
  addEventListener('DOMContentLoaded', () => { const t = setInterval(() => { if (!globalThis.__vr?.input) return; clearInterval(t); tell('gamepadconnected'); }, 30); });
};

const FIELD = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'];
/** 一台服务器 + 一个浏览器，可以开很多页（扫描工具换语言、换设备时省得重来）。dist：true 看 dist/，写路径就看那个目录；url：直接给地址 */
export async function host({ dist = false, url = null, hmr = false, keep = false } = {}) {
  let server, browser = null, cache; if (dist) url = 'file://' + resolve(ROOT, typeof dist === 'string' ? dist : 'dist', 'index.html');
  // 同一端口可能被两次试玩抽中。各用自己的目录，超时退出也只收自己的。
  const clean = () => { if (cache) rmSync(cache, { recursive: true, force: true }); cache = null; };
  // timeout 发的终止信号不保证触发 exit，先收缓存，再照原来的方式退出。
  const stop = (signal) => { clean(); if (!process.listenerCount(signal)) process.kill(process.pid, signal); };
  const close = async () => { try { await browser?.close(); } finally { try { await server?.close(); } finally { clean(); process.off('exit', clean).off('SIGTERM', stop).off('SIGINT', stop); } } };
  try {
    if (!url) {
      const { createServer } = await import('vite'), port = 5200 + Math.floor(Math.random() * 750);
      cache = mkdtempSync(resolve(ROOT, 'node_modules/.vite-')); process.once('exit', clean).once('SIGTERM', stop).once('SIGINT', stop);
      server = await createServer({ root: ROOT, logLevel: 'error', cacheDir: cache, server: { port, host: '127.0.0.1', hmr: hmr ? undefined : false, watch: hmr ? undefined : null } });
      await server.listen(); url = `http://127.0.0.1:${server.config.server.port}/`;
    }
    const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
    browser = await chromium.launch({ proxy, args: keep ? [...FIELD, '--js-flags=--expose-gc'] : FIELD });
  } catch (e) { await close(); throw e; }
  return { browser, url, close, open: (o) => openTab(browser, o?.url || url, o) };
}
/** 开一页。ready:false 不等游戏起来（量首开用） */
async function openTab(browser, url, { params = 'debug&q=low&noloop', w = 960, h = 600, mobile = null, scale = 1, init = null, lang = 'zh', pad = null, ready = true, touch = false } = {}) {
  // 语言照浏览器走，和真玩家一样；不写死的话无头浏览器默认是英文
  const locale = lang === 'en' ? 'en-US' : 'zh-CN', ctx = await browser.newContext(mobile ? { ...devices[mobile], locale } : { viewport: { width: w, height: h }, deviceScaleFactor: scale, locale, hasTouch: touch, isMobile: touch });
  if (process.env.VR_OFFLINE) await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:/]|localhost[:/])/, (r) => r.abort()); // 离线量数时不取外网字体
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000); if (pad) await page.addInitScript(fakePad, { id: PADS[pad], odd: pad === 'odd' }); if (init) await page.addInitScript(init);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message).slice(0, 700)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 500)); });
  page.on('console', (m) => { if (m.type() === 'warning' && /GL_INVALID|INVALID_OPERATION/.test(m.text())) errors.push('显卡警告: ' + m.text().slice(0, 300)); }); // 画面可能照常，但说明有绘制被驱动拒绝
  await page.goto(url + '?' + params, { waitUntil: 'domcontentloaded' });
  if (ready) await page.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot') || /^(启动失败|Failed to start)/.test(document.querySelector('#boot span')?.textContent), null, { timeout: 90000 }).catch((e) => { console.log('启动超时', errors); throw e; });
  /** 走 n 帧逻辑（noloop 时要自己走） */
  const step = (n = 1) => page.evaluate((k) => { for (let i = 0; i < k; i++) __vr.step(1 / 60); }, n);
  return {
    page, errors, browser, url, ctx, step,
    /** 手柄按一下：按住 frames 帧再松开 */
    async tapPad(b, frames = 2) { await page.evaluate((k) => __pad.set(k, 1), b); await step(frames); await page.evaluate((k) => __pad.set(k, 0), b); await step(2); },
    async stick(s, x, y, frames = 2) { await page.evaluate(([a, b, c]) => __pad.stick(a, b, c), [s, x, y]); await step(frames); },
    async shot(path) {
      const p = resolve(ROOT, path); mkdirSync(dirname(p), { recursive: true });
      await page.evaluate(() => { const g = __vr; if (g.cur) { g.engine.render(g.cur.scene, g.cur.camera, 0.016); } });
      await page.screenshot({ path: p, timeout: 120000, ...(/\.jpe?g$/.test(p) && { type: 'jpeg', quality: 80 }) });
      return p;
    },
    async close() { await ctx.close(); },
  };
}
/** 最常用的：开服务器、浏览器和一页，关的时候一起关 */
export async function launch({ dist, url, hmr, keep, ...o } = {}) {
  const H = await host({ dist, url, hmr, keep }); let g; try { g = await H.open(o); } catch (e) { await H.close(); throw e; }
  return { ...g, host: H, close: () => H.close() };
}
/** 把共用身体和要用的司机装进页面（要开发服务器）。装完用 page.evaluate((o) => __bots.run(o), { … }) */
export const loadBots = (page, names = []) => page.evaluate(async (l) => { for (const n of ['core', ...l]) await import(`/tools/bots/${n}.js`); return [...__bots.drivers.keys()]; }, names);
/** 命令行：--名字=值 收成对象，其余按次序放 _ */
export const cli = (argv = process.argv.slice(2)) => { const o = { _: [] }; for (const a of argv) if (a.startsWith('--')) { const [k, ...v] = a.slice(2).split('='); o[k] = v.length ? v.join('=') : true; } else o._.push(a); return o; };
/** 这个文件是不是直接用 node 跑的（不是被 import） */
export const isMain = (u) => !!process.argv[1] && u === pathToFileURL(process.argv[1]).href;
