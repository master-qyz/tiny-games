// 不开浏览器跑逻辑：vite 的 ssr 加载 + happy-dom + 假显卡。画面、样式、排版、性能都不算数，只管规则、流程、存档和界面上的字。比真浏览器快十倍，给 bot-all.mjs 打整局用。
// launch() 的返回值和 tools/drive.mjs 的一样长相：page.evaluate / errors / step / shot（什么都不做）/ close
import { rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const W = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''), CACHE = `${W}/node_modules/.vite-page-${process.pid}`;
const { Window } = await import(process.env.HAPPY_DOM ? pathToFileURL(process.env.HAPPY_DOM).href : 'happy-dom').catch(() => { throw new Error('模拟页面要 happy-dom：npm i（package.json 的 devDependencies 里有），或者用 HAPPY_DOM 指到它的 lib/index.js；不想装就 --web 用真浏览器'); });
const { createServer } = await import('vite');

const names = new Map(); let next = 40000; const GLV = { VERSION: 7938, SHADING_LANGUAGE_VERSION: 35724, SCISSOR_BOX: 3088, VIEWPORT: 2978, FRAMEBUFFER_COMPLETE: 36053, LINK_STATUS: 35714, COMPILE_STATUS: 35713, ACTIVE_UNIFORMS: 35718, ACTIVE_ATTRIBUTES: 35721 };
const num = (k) => GLV[k] ?? (names.has(k) || names.set(k, next++), names.get(k));
function gl(canvas) {
  const F = {
    canvas, drawingBufferWidth: 1280, drawingBufferHeight: 800, getContextAttributes: () => ({ alpha: true, depth: true, stencil: false, antialias: false }), isContextLost: () => false, getExtension: () => null, getSupportedExtensions: () => [], getError: () => 0,
    getParameter: (p) => (p === GLV.VERSION ? 'WebGL 2.0' : p === GLV.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00' : p === GLV.SCISSOR_BOX || p === GLV.VIEWPORT ? new Int32Array([0, 0, 1280, 800]) : 4096), getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getProgramParameter: (_, p) => (p === GLV.ACTIVE_UNIFORMS || p === GLV.ACTIVE_ATTRIBUTES ? 0 : true), getShaderParameter: () => true, getProgramInfoLog: () => '', getShaderInfoLog: () => '', getShaderSource: () => '', checkFramebufferStatus: () => GLV.FRAMEBUFFER_COMPLETE, getUniformLocation: () => null, getAttribLocation: () => -1, getUniformBlockIndex: () => 0, fenceSync: () => ({}), clientWaitSync: () => 37146, getSyncParameter: () => 1,
  };
  return new Proxy(F, { get: (t, k) => (k in t ? t[k] : typeof k !== 'string' ? undefined : /^[A-Z0-9_]+$/.test(k) ? num(k) : /^create/.test(k) ? () => ({}) : () => undefined) });
}
function c2d(canvas) {
  const img = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w | 0) * Math.max(1, h | 0) * 4) }), S = { canvas, globalAlpha: 1, font: '10px sans-serif' }, grad = () => ({ addColorStop() {} });
  Object.assign(S, { getImageData: (x, y, w, h) => img(w, h), createImageData: (w, h) => (typeof w === 'object' ? img(w.width, w.height) : img(w, h)), measureText: (s) => ({ width: String(s).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }), createLinearGradient: grad, createRadialGradient: grad, createConicGradient: grad, createPattern: () => ({ setTransform() {} }), getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), isPointInPath: () => false, getLineDash: () => [] });
  return new Proxy(S, { get: (t, k) => (k in t ? t[k] : () => undefined), set: (t, k, v) => ((t[k] = v), true) });
}

let server = null, booted = null;
async function boot({ params, w, h, lang, init }) {
  const errors = []; const win = new Window({ url: 'http://127.0.0.1/?' + params, innerWidth: w, innerHeight: h, settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true, handleDisabledFileLoadingAsSuccess: true } });
  win.document.body.innerHTML = '<div id="game"><canvas id="gl"></canvas><div id="ui"></div><div id="boot"><b></b><span></span></div></div>';
  Object.defineProperty(win.navigator, 'language', { value: lang === 'en' ? 'en-US' : 'zh-CN', configurable: true }); Object.defineProperty(win.navigator, 'languages', { value: [lang === 'en' ? 'en-US' : 'zh-CN'], configurable: true });
  win.HTMLCanvasElement.prototype.getContext = function (k) { return (this.__c ||= {})[k === '2d' ? '2d' : 'gl'] ||= k === '2d' ? c2d(this) : gl(this); }; win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
  win.HTMLElement.prototype.animate ||= function () { return { finished: Promise.resolve(), cancel() {}, finish() {}, play() {}, pause() {}, onfinish: null, playState: 'finished', addEventListener() {} }; }; win.HTMLElement.prototype.getAnimations ||= () => []; win.HTMLElement.prototype.setPointerCapture ||= () => {}; win.Element.prototype.checkVisibility = function () { for (let p = this; p && p.nodeType === 1; p = p.parentNode) if (p.hidden) return false; return this.isConnected; }; /* 没有样式：只认 hidden */
  const keep = new Set(['globalThis', 'global', 'process', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'structuredClone', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder', 'performance', 'crypto', 'Buffer', 'WebAssembly', 'undefined', 'eval', 'fetch', 'Function', 'AbortController', 'AbortSignal', 'Blob', 'Headers', 'Request', 'Response', 'FormData', 'ReadableStream', 'WritableStream', 'TransformStream']);
  for (const k of Object.getOwnPropertyNames(win)) { if (keep.has(k) || k in Object.prototype || /^(Array|Object|Number|String|Boolean|Symbol|Math|JSON|Date|Map|Set|WeakMap|WeakSet|Promise|Proxy|Reflect|RegExp|Error|.*Error|.*Array|ArrayBuffer|DataView|BigInt|Intl|Atomics|parse(Int|Float)|is(NaN|Finite)|NaN|Infinity|encodeURI.*|decodeURI.*|escape|unescape)$/.test(k)) continue; try { Object.defineProperty(globalThis, k, { value: typeof win[k] === 'function' && !/^[A-Z]/.test(k) ? win[k].bind(win) : win[k], configurable: true, writable: true }); } catch { /* 有的改不了 */ } }
  for (const [k, v] of Object.entries({ window: globalThis, self: globalThis, document: win.document, location: win.location, navigator: win.navigator, localStorage: win.localStorage, sessionStorage: win.sessionStorage, innerWidth: w, innerHeight: h, devicePixelRatio: 1, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, matchMedia: (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {} }), fetch: () => Promise.reject(new Error('没有网')), screen: { width: w, height: h, orientation: { addEventListener() {} } } })) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return []; } }; // happy-dom 的观察者一直抓着看过的节点，拆掉的旧界面连着整条街都放不掉，四十单就把内存吃光；真浏览器不会。没有排版，本来也用不着
  for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent', 'getComputedStyle']) globalThis[k] = win[k].bind(win); globalThis.AudioContext = undefined; globalThis.Path2D = class { constructor() { return new Proxy(this, { get: (t, k) => (k in t ? t[k] : () => undefined) }); } };
  const ce = console.error, cw = console.warn; console.error = (...a) => errors.push('console: ' + a.map((x) => x?.stack || String(x)).join(' ').slice(0, 500)); console.warn = (...a) => { if (process.env.SIMLOG) cw(...a); };
  process.on('unhandledRejection', (e) => errors.push('reject: ' + (e?.stack || e).toString().slice(0, 600)));
  server = await createServer({ root: W, logLevel: 'error', appType: 'custom', cacheDir: CACHE, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } }); globalThis.__imp = (p) => server.ssrLoadModule(p);
  if (init) (0, eval)(init); await server.ssrLoadModule('/src/main.js'); const t = Date.now(); while (!(globalThis.__vr?.cur && !__vr.switching) && Date.now() - t < 60000) await new Promise((r) => setTimeout(r, 20)); if (!globalThis.__vr?.cur) throw new Error('没启动起来\n' + errors.join('\n')); return { errors, back() { console.error = ce; console.warn = cw; } };
}
const fix = (s) => s.replace(/\bimport\(/g, '__imp('), deep = (a) => (typeof a === 'string' ? fix(a) : Array.isArray(a) ? a.map(deep) : a && typeof a === 'object' ? Object.fromEntries(Object.entries(a).map(([k, v]) => [k, deep(v)])) : a);
export async function launch({ params = 'debug&q=low&noloop', w = 960, h = 600, lang = 'zh', init = null } = {}) {
  booted ||= await boot({ params, w, h, lang, init }); const { errors, back } = booted, json = (x) => { const s = JSON.stringify(x); return s === undefined ? undefined : JSON.parse(s); };
  const page = { evaluate: async (f, a) => json(await (typeof f === 'string' ? (0, eval)(fix(f)) : (0, eval)(`(${fix(String(f))})`)(deep(json(a))))), waitForTimeout: (ms) => new Promise((r) => setTimeout(r, ms)) };
  return { page, errors, step: (n = 1) => { for (let i = 0; i < n; i++) __vr.step(1 / 60); }, shot: async () => {}, close: async () => { back(); await server.close(); rmSync(CACHE, { recursive: true, force: true }); } };
}
