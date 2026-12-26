// 脚本化试玩：node tools/play.mjs <剧本名|脚本文件> [--w=960 --h=540 --mobile="iPad Pro 11 landscape" --q=low --out=.shots/play]
// 剧本拿到 { g, page, step(秒, dt), shot(名), ev(fn, arg), key(code), state() }。游戏以 ?manual 启动，由脚本推帧，软件渲染再慢也不影响逻辑。
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './shot.mjs';
const opt = {}, pos = []; for (const a of process.argv.slice(2)) { const m = /^--([\w-]+)=?([\s\S]*)$/.exec(a); if (m) opt[m[1]] = m[2] || '1'; else pos.push(a); }
const t0 = Date.now(), out = opt.out ?? '.shots/play', g = await launch({ url: `index.html?manual&q=${opt.q ?? 'low'}`, w: +(opt.w ?? 960), h: +(opt.h ?? 540), mobile: opt.mobile ?? null, wait: +(opt.wait ?? 240000) }), { page } = g; let n = 0;
const flush = () => { for (const e of g.errors.splice(0)) { console.log('!!', e); bad = true; } }; let bad = false;
const api = {
  g, page, opt, log: (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a),
  /** 推进 sec 秒；small 时用小画面快推 */
  async step(sec, { dt = 1 / 20, small = true } = {}) { const ms = await page.evaluate(async ([sec, dt, small]) => { const G = __game, e = G.st.engine, w = G.canvas.clientWidth, h = G.canvas.clientHeight, a = performance.now(); if (small) e.resize(96, 54); const cam = e.camera; for (let t = 0, i = 0; t < sec; t += dt, i++) { if (small) { cam.aspect = w / h; cam.updateProjectionMatrix(); } G.step(dt); if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } if (small) e.resize(w, h); return performance.now() - a; }, [sec, dt, small]); flush(); return ms; },
  async shot(name, frames = 2) { await page.evaluate(async (k) => { for (let i = 0; i < k; i++) { __game.step(1 / 30); await new Promise((r) => setTimeout(r, 0)); } }, frames); flush(); const p = await g.shot(`${out}/${String(++n).padStart(2, '0')}-${name}.png`); api.log(p); return p; },
  ev: (f, a) => page.evaluate(f, a), key: (c) => page.keyboard.press(c),
  state: () => page.evaluate(() => { const G = __game, s = G.progress.s; return { mode: G.mode, cast: G.angling.phase, fight: G.angling.sim?.state.phase, modal: G.ui.modal, pos: [Math.round(G.sail.s.x), Math.round(G.sail.s.z)], region: s.region, docked: s.docked, lv: s.lv, coin: s.coin, quests: G.progress.quests().map((q) => `${q.def.id}#${q.step}:${q.text}${JSON.stringify(q.prog)}`), hold: s.hold.length, time: +s.time.toFixed(1), day: s.day }; }),
  /** 有对话就一直点第 pick 个选项 */
  async talk(pick = 0, max = 60) { for (let i = 0; i < max; i++) { const m = await page.evaluate((pick) => { const G = __game; if (!G.ui.modal) return 0; const c = [...document.querySelectorAll('.dlg button.dl-c, .dlg .choice, .dialog button')].filter((x) => x.offsetParent); if (c.length) { (c[pick] ?? c[0]).click(); return 2; } return 1; }, pick); if (!m) { await api.step(0.4); if (!(await page.evaluate(() => __game.ui.modal))) return i; } if (m === 1) await page.keyboard.press('Enter'); await api.step(0.3); } return max; },
};
const s = pos[0] ?? 'boot', mod = await import(pathToFileURL(resolve(s.endsWith('.mjs') ? s : `tools/scripts/${s}.mjs`)).href);
try { await mod.default(api); } catch (e) { console.log('剧本出错', e.stack ?? e); bad = true; } flush(); await g.close(); console.log(`用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(bad ? 2 : 0);
