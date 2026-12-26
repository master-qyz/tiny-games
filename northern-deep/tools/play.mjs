// 脚本化试玩：node tools/play.mjs <剧本名|脚本文件> [--w=960 --h=540 --mobile="iPad Pro 11 landscape" --q=low --out=.shots/play]
// 剧本拿到 { g, page, step(秒, dt), shot(名), ev(fn, arg), key(code), state() }。游戏以 ?manual 启动，由脚本推帧，软件渲染再慢也不影响逻辑。
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './shot.mjs';
// 常驻：node tools/play.mjs serve &  之后同一命令会自动交给常驻浏览器跑（重载页面拿最新代码，加 --keep 则接着上一场的状态跑）。
import http from 'node:http';
const PORT = 5177, parse = (av) => { const opt = {}, pos = []; for (const a of av) { const m = /^--([\w-]+)=?([\s\S]*)$/.exec(a); if (m) opt[m[1]] = m[2] || '1'; else pos.push(a); } return { opt, pos }; };
const url = (o) => `index.html?manual&q=${o.q ?? 'low'}`, { opt: opt0, pos: pos0 } = parse(process.argv.slice(2)), serve = pos0[0] === 'serve';
if (!serve && !opt0.solo) { const up = await new Promise((r) => { const q = http.request({ port: PORT, host: '127.0.0.1', method: 'POST' }, (res) => { res.pipe(process.stdout); res.on('end', () => r(res.trailers['x-bad'] === '1' ? 2 : 0)); }); q.on('error', () => r(-1)); q.end(JSON.stringify(process.argv.slice(2))); }); if (up >= 0) process.exit(up); }
const g = await launch({ url: url(opt0), w: +(opt0.w ?? 960), h: +(opt0.h ?? 540), mobile: opt0.mobile ?? null, wait: +(opt0.wait ?? 240000), nolock: true }), { page } = g;
// 看门狗：页面一次推帧 60 秒还不回来就当卡死，抓出调用栈再掐断，免得整条测试链陪着等
const cdp = await page.context().newCDPSession(page); await cdp.send('Debugger.enable', { maxScriptsCacheSize: 1 }); let stackCb = null; cdp.on('Debugger.paused', (e) => { stackCb?.(e.callFrames); }); const rawEval = page.evaluate.bind(page); let hangPrint = () => {};
page.evaluate = async (f, a) => { let tm; const w = new Promise((_, no) => { tm = setTimeout(async () => { const st = await new Promise((r) => { stackCb = r; cdp.send('Debugger.pause').catch(() => r([])); setTimeout(() => r([]), 8000); }); stackCb = null; const names = st.slice(0, 14).map((c) => `    ${c.functionName || '(匿名)'} ${c.url.replace(/^https?:..[^/]+/, '').replace(/\?.*/, '')}:${c.location.lineNumber + 1}:${c.location.columnNumber + 1}`).join('\n'); const vars = []; if (st[0]) { for (const sc of st[0].scopeChain.slice(0, 2)) { const pr = await cdp.send('Runtime.getProperties', { objectId: sc.object.objectId, ownProperties: true }).catch(() => null); for (const q of pr?.result ?? []) if (q.value && q.value.type !== 'function') vars.push(q.name + '=' + (q.value.value ?? q.value.description)); } } hangPrint('!! 页面卡死，停在\n' + names + '\n    ' + vars.slice(0, 40).join(' ').slice(0, 900)); await cdp.send('Runtime.terminateExecution').catch(() => {}); await cdp.send('Debugger.resume').catch(() => {}); no(new Error('页面卡死')); }, 60000); }); try { return await Promise.race([rawEval(f, a), w]); } finally { clearTimeout(tm); } };
async function run({ opt, pos }, print) { hangPrint = print;
const t0 = Date.now(), out = opt.out ?? '.shots/' + (pos[0] ?? 'play').replace(/.*\//, ''); let n = 0;
const flush = () => { for (const e of g.errors.splice(0)) { print('!!', e); bad = true; } }; let bad = false;
const api = {
  g, page, opt, log: (...a) => print(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a),
  /** 推进 sec 秒；small 时不真画，只跑逻辑 */
  async step(sec, { dt = 1 / 20, small = true } = {}) { const ms = await page.evaluate(async ([sec, dt, small]) => { const G = __game, e = G.st.engine, a = performance.now(); const R = e.renderer, real = R.render; const nop = () => {}; for (let t = 0, i = 0; t < sec; t += dt, i++) { if (small) R.render = nop; try { G.step(dt); } finally { R.render = real; } if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } /* 只在推帧那一瞬不真画；让出时间片时岛屿可能正在烘贴图，不能连它一起屏蔽 */ return performance.now() - a; }, [sec, dt, small]); flush(); return ms; },
  async shot(name, frames = 3) { await page.evaluate(async (k) => { __game.st.sky.settle(); for (let i = 0; i < k; i++) { __game.step(1 / 30); await new Promise((r) => setTimeout(r, 0)); } }, frames); flush(); const p = await g.shot(`${out}/${String(++n).padStart(2, '0')}-${name}.png`); api.log(p); return p; },
  ev: (f, a) => page.evaluate(f, a), key: (c) => page.keyboard.press(c),
  state: () => page.evaluate(() => { const G = __game, s = G.progress.s; return { mode: G.mode, cast: G.angling.phase, fight: G.angling.sim?.state.phase, modal: G.ui.modal, pos: [Math.round(G.sail.s.x), Math.round(G.sail.s.z)], region: s.region, docked: s.docked, lv: s.lv, coin: s.coin, quests: G.progress.quests().map((q) => `${q.def.id}#${q.step}:${q.text}${JSON.stringify(q.prog)}`), hold: s.hold.length, time: +s.time.toFixed(1), day: s.day }; }),
  /** 机器人代打：level 0 生手 1 熟手 2 高手；opt.chain 想接几环 */
  pilot: (level = 1, o = {}) => page.evaluate(async ([level, o]) => { const { bot } = await import('/src/sim/fight/index.ts'); let cur = null, f = null, n = 0; __game.autoplay = level < 0 ? null : (sim) => { if (sim !== cur) { cur = sim; f = bot(level, 7 + n++, o); } return f(sim.state, sim.ctx); }; }, [level, o]),
  /** 步进到条件成立（条件是页面里跑的函数），最多 max 秒 */
  async until(fn, max = 60, o) { for (let t = 0; t < max; t += 1) { if (await page.evaluate(fn)) return t; await api.step(1, o); await page.waitForTimeout(120); } return -1; },
  /** 从一份捏好的存档进游戏。o: { r 海域, t 时辰, lv, coin, flags:[...], patch(存档补丁) } */
  async enter(o = {}) { await api.step(0.2); await page.evaluate(async (o) => { const { newSave } = await import('/src/sim/progress/index.ts'); const s = newSave(o.seed ?? 7); s.flags.opening_done = 1; for (const f of o.flags ?? []) s.flags[f] = 1; s.region = o.r ?? 'qingluo'; s.lv = o.lv ?? 1; s.time = o.t ?? 9; s.coin = o.coin ?? 0; s.unlocked = [...new Set([...s.unlocked, s.region])]; Object.assign(s, o.patch ?? {}); __game.inject = s; [...document.querySelectorAll('.t-it')][0]?.click(); }, o); return api.until(() => __game.mode === 'sail' || __game.mode === 'harbor', 300); },
  async cast(sec = 0.55) { await page.keyboard.down('Space'); await api.step(sec); await page.keyboard.up('Space'); await api.step(0.1); },
  /** 有对话就一直点第 pick 个选项 */
  async talk(pick = 0, max = 60) { for (let i = 0; i < max; i++) { const m = await page.evaluate((pick) => { const G = __game; if (!G.ui.modal) return 0; const c = [...document.querySelectorAll('.dlg .d-opt')].filter((x) => x.offsetParent); if (c.length) { (c[pick] ?? c[0]).click(); return 2; } return 1; }, pick); if (!m) { await api.step(0.4); if (!(await page.evaluate(() => __game.ui.modal))) return i; } if (m === 1) await page.keyboard.press('Enter'); await api.step(0.3); } return max; },
};
const s = pos[0] ?? 'boot', mod = await import(pathToFileURL(resolve(s.endsWith('.mjs') ? s : `tools/scripts/${s}.mjs`)).href + '?' + Date.now());
try { await mod.default(api); } catch (e) { print('剧本出错', e.stack ?? e); bad = true; } flush(); print(`用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`); return bad;
}
if (!serve) { const bad = await run({ opt: opt0, pos: pos0 }, console.log); await g.close(); process.exit(bad ? 2 : 0); }
let q = Promise.resolve(), size = ''; http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { q = q.then(async () => { const a = parse(JSON.parse(b)); res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', trailer: 'x-bad' }); const print = (...x) => res.write(x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ') + '\n'); let bad = true; await page.evaluate(() => 0).catch(() => {});
  if (a.pos[0] === 'quit') { res.end('bye\n'); await g.close(); process.exit(0); }
  try { g.errors.length = 0; if (a.opt.w) await page.setViewportSize({ width: +a.opt.w, height: +(a.opt.h ?? 540) }); else if (!a.opt.keep) await page.setViewportSize({ width: 960, height: 540 }); if (!a.opt.keep) { g.server.moduleGraph.invalidateAll(); const t = Date.now(); if (a.opt.fresh !== '0') await page.evaluate(() => localStorage.clear()); await g.open(url(a.opt)); print(`载入 ${((Date.now() - t) / 1000).toFixed(0)}s`); } bad = await run(a, print); } catch (e) { print('出错', e.stack ?? String(e)); }
  res.addTrailers({ 'x-bad': bad ? '1' : '0' }); res.end(); }); }); }).listen(PORT, '127.0.0.1', () => console.log('常驻就绪'));

