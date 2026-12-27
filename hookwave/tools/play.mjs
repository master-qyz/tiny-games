// 脚本化试玩：node tools/play.mjs <剧本…> [--w=960 --h=540 --mobile="iPad Pro 11 landscape" --q=low --lang=xx --out=.shots/play]
//   多个剧本共用一个浏览器，每个都重新载入、清空存档；某个剧本自己的参数写在冒号后面：
//   node tools/play.mjs open named:id=nm_sunny_1,at=8 tour:r=stacks,fight=1     （值里要用逗号就写分号）
// 剧本拿到 { g, page, opt, step(秒, {dt, small}), shot(名), ev(fn, arg), key(code), state(), … }。游戏以 ?manual 启动，由脚本推帧，软件渲染再慢也不影响逻辑。
// 找按钮只认 data-f / 类名 / id，不认显示的字：换语言、改文案都不该让剧本失灵。
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import http from 'node:http';
import { launch, lock } from './shot.mjs';

const PORT = 5177, TURN = 8 * 60e3; // 占着截图位子超过这么久，就在两个剧本之间让一次位（shot.mjs 会把占了 15 分钟的位子收走）
const parse = (av) => { const opt = {}, pos = []; for (const a of av) { const m = /^--([\w-]+)=?([\s\S]*)$/.exec(a); if (m) opt[m[1]] = m[2] || '1'; else pos.push(a); } return { opt, pos }; };
/** 'named:id=x,at=8;20' → ['named', { id: 'x', at: '8,20' }] */
const split = (s) => { const i = s.indexOf(':'); if (i < 0) return [s, {}]; const o = {}; for (const kv of s.slice(i + 1).split(',')) { const k = kv.indexOf('='); o[k < 0 ? kv : kv.slice(0, k)] = k < 0 ? '1' : kv.slice(k + 1).replaceAll(';', ','); } return [s.slice(0, i), o]; };
const url = (o) => `index.html?manual&q=${o.q ?? 'low'}${o.lang ? '&lang=' + o.lang : ''}${o.caps ? '&caps=' + o.caps : ''}`;
const { opt: opt0, pos: pos0 } = parse(process.argv.slice(2)), serve = pos0[0] === 'serve';
// 常驻：node tools/play.mjs serve &  之后同一命令会自动交给它跑（重载页面拿最新代码；--keep 接着上一场的状态跑；quit 收工）。每一场照样排队。
if (!serve && !opt0.solo) {
  const up = await new Promise((r) => { const q = http.request({ port: PORT, host: '127.0.0.1', method: 'POST' }, (res) => { res.pipe(process.stdout); res.on('end', () => r(res.trailers['x-bad'] === '1' ? 2 : 0)); }); q.on('error', () => r(-1)); q.end(JSON.stringify(process.argv.slice(2))); });
  if (up >= 0) process.exit(up);
}
let unlock = await lock(), since = Date.now();
if (!serve && pos0.length > 1) Object.assign(opt0, { many: '1' });
const first = { ...opt0, ...split(pos0[0] ?? 'boot')[1] };
const g = await launch({ url: url(serve ? opt0 : first), w: +(first.w ?? 960), h: +(first.h ?? 540), dpr: +(first.dpr ?? 1), mobile: opt0.mobile ?? null, wait: +(opt0.wait ?? 240000), nolock: true }), { page } = g;

// 看门狗：页面一次推帧 60 秒还不回来就当卡死，抓出调用栈再掐断，免得整条测试链陪着等
const cdp = await page.context().newCDPSession(page), rawEval = page.evaluate.bind(page); let stackCb = null, hangPrint = () => {};
await cdp.send('Debugger.enable', { maxScriptsCacheSize: 1 }); cdp.on('Debugger.paused', (e) => { stackCb?.(e.callFrames); });
async function hang() {
  const st = await new Promise((r) => { stackCb = r; cdp.send('Debugger.pause').catch(() => r([])); setTimeout(() => r([]), 8000); }); stackCb = null;
  const at = st.slice(0, 14).map((c) => `    ${c.functionName || '(匿名)'} ${c.url.replace(/^https?:..[^/]+/, '').replace(/\?.*/, '')}:${c.location.lineNumber + 1}:${c.location.columnNumber + 1}`).join('\n'), vars = [];
  for (const sc of st[0]?.scopeChain.slice(0, 2) ?? []) { const pr = await cdp.send('Runtime.getProperties', { objectId: sc.object.objectId, ownProperties: true }).catch(() => null); for (const q of pr?.result ?? []) if (q.value && q.value.type !== 'function') vars.push(q.name + '=' + (q.value.value ?? q.value.description)); }
  hangPrint('!! 页面卡死，停在\n' + at + '\n    ' + vars.slice(0, 40).join(' ').slice(0, 900)); const quick = (p) => Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); /* 页面其实闲着（只是在等一个永远不来的 Promise）时 terminate 不回话，别陪着占位子 */ await quick(cdp.send('Runtime.terminateExecution')); await quick(cdp.send('Debugger.resume'));
}
page.evaluate = async (f, a) => { let tm; const w = new Promise((_, no) => { tm = setTimeout(async () => { await hang(); no(new Error('页面卡死')); }, +(opt0.hang ?? 60) * 1000); }); try { return await Promise.race([rawEval(f, a), w]); } finally { clearTimeout(tm); } };

/** 页面里的小帮手，剧本写 __H.xxx() */
const helpers = () => {
  const G = __game, vis = (e) => !!e && e.getClientRects().length > 0, H = {
    vis, all: (sel) => [...document.querySelectorAll('#ui ' + sel)].filter(vis),
    /** 点第一个看得见、没变灰的；返回点没点着 */
    click(sel) { const b = H.all(sel).find((x) => !x.classList.contains('no')); b?.click(); return !!b; },
    /** 按 data-f 点 */
    tap: (id, box = '') => H.click(`${box} [data-f="${CSS.escape(id)}"]`),
    key(code) { for (const k of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(k, { code, key: code, bubbles: true })); },
    /** 收走一切：剧情队列、对话、卡片、面板 */
    quiet() { G.story.clear(); for (let i = 0; i < 24 && G.ui.modal && G.mode !== 'title'; i++) { if (H.all('.dlg.on').length) H.leave(); else if (H.all('.unlock').length) H.key('Enter'); else if (H.all('.panels [data-f]').length || H.all('.panels .panel').length) G.ui.close(); else H.key('Enter'); } return !G.ui.modal; },
    /** 对话：有选项就选「退路」，没有就跳过 */
    leave() { const l = H.said?.at(-1), o = H.all('.dlg .d-opt'); if (o.length) (o[l?.esc ?? o.length - 1] ?? o.at(-1)).click(); else H.key('Escape'); },
    /** 从当前水情抽一条 tier 起码这么高的鱼，直接开打 */
    fight(min = 3, zone) { if (G.mode === 'harbor') G.harbor.leave(); if (G.mode !== 'cast') { if (zone !== undefined) { const z = G.st.region.zones[zone] ?? G.st.region.zones[0]; G.sail.place(z.x, z.z, 0); } G.toSail(true); G.toCast(); } const A = G.angling; let r = null, best = null; for (let i = 0; i < 80; i++) { r = G.eco.roll(A.query()); if (r && (!best || r.fish.tier > best.fish.tier)) best = r; if (r && r.fish.tier >= min) break; } r = r && r.fish.tier >= min ? r : best; if (r) A.start(r.fish, { skipBite: true }); return r?.fish.sp ?? null; },
    /** 跑到屏幕外面的按钮 */
    over() { const W = innerWidth, V = innerHeight, out = []; for (const e of H.all('button')) { if (e.closest('.scroll, .hooks, .p-body, [data-scroll]')) continue; const r = e.getBoundingClientRect(); if (r.width && (r.right > W + 2 || r.bottom > V + 2 || r.left < -2 || r.top < -2)) out.push((e.dataset.f || e.textContent || e.className).trim().slice(0, 16) + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); } return { W, H: V, out: out.slice(0, 8) }; },
  };
  // 记下最近一次对话的原样：选项里哪条是接任务、哪条是退路，只有这里说得清
  const play = G.ui.dialog; G.ui.dialog = (l) => { H.said = l; return play.call(G.ui, l); }; globalThis.__H = H;
};

async function run(name, opt, print) {
  hangPrint = print; const t0 = Date.now(), out = opt.out ? (opt.many ? `${opt.out}/${name.replace(/.*\//, '')}` : opt.out) : '.shots/' + name.replace(/.*\//, '').replace(/\.mjs$/, ''); let n = 0, bad = false;
  const flush = () => { for (const e of g.errors.splice(0)) { print('!!', e); bad = true; } };
  const api = {
    g, page, opt, log: (...a) => print(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a),
    /** 剧本太长时在段落之间叫一声：占位子久了就让别人先截 */
    async turn() { if (Date.now() - since > TURN) { unlock(); unlock = await lock(); since = Date.now(); } },
    /** 该成立的没成立：记一笔，剧本接着跑，最后退出码非零 */
    expect(ok, what) { if (!ok) { bad = true; print('!! 没到：' + what); } return !!ok; },
    /** 推进 sec 秒；small 时不真画，只跑逻辑（只在推帧那一瞬不画；让出时间片时岛屿可能正在烘贴图，不能连它一起屏蔽） */
    async step(sec, { dt = 1 / 20, small = true } = {}) {
      const ms = await page.evaluate(async ([sec, dt, small]) => { const G = __game, R = G.st.engine.renderer, real = R.render, a = performance.now(), nop = () => {}; for (let t = 0, i = 0; t < sec; t += dt, i++) { if (small) R.render = nop; try { G.step(dt); } finally { R.render = real; } if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } return performance.now() - a; }, [sec, dt, small]); flush(); return ms;
    },
    /** 真画几帧再截。mid 以上有时间抗锯齿，帧少了是糊的，交付图给 14 帧以上 */
    async shot(name, frames = +(opt.frames ?? 3)) { await page.evaluate(async (k) => { __game.st.sky.settle(); for (let i = 0; i < k; i++) { __game.step(1 / 30); await new Promise((r) => setTimeout(r, 0)); } }, frames); flush(); const p = await g.shot(`${out}/${opt.plain ? '' : String(++n).padStart(2, '0') + '-'}${name}.png`); api.log(p); return p; },
    ev: (f, a) => page.evaluate(f, a), key: (c) => page.keyboard.press(c),
    state: () => page.evaluate(() => { const G = __game, s = G.progress.s; return { mode: G.mode, cast: G.angling.phase, fight: G.angling.sim?.state.phase, modal: G.ui.modal, pos: [Math.round(G.sail.s.x), Math.round(G.sail.s.z)], region: s.region, docked: s.docked, lv: s.lv, coin: s.coin, quests: G.progress.quests().map((q) => `${q.def.id}#${q.step}:${q.text}${JSON.stringify(q.prog)}`), hold: s.hold.length, time: +s.time.toFixed(1), day: s.day }; }),
    /** 机器人代打：level 0 生手 1 熟手 2 高手；opt.chain 想接几环 */
    pilot: (level = 1, o = {}) => page.evaluate(async ([level, o]) => { const { bot } = await import('/src/sim/fight/index.ts'); let cur = null, f = null, n = 0; __game.autoplay = level < 0 ? null : (sim) => { if (sim !== cur) { cur = sim; f = bot(level, 7 + n++, o); } return f(sim.state, sim.ctx); }; }, [level, o]),
    /** 步进到条件成立（条件是页面里跑的函数），最多 max 秒；没等到返回 -1 */
    async until(fn, max = 60, o) { for (let t = 0; t < max; t += 1) { if (await page.evaluate(fn)) return t; await api.step(1, o); await page.waitForTimeout(120); } return -1; },
    /** 标题页点主按钮：没有存档时就是新开一局 */
    async play() { await api.step(0.3); return api.expect(await page.evaluate(() => __H.click('.t-it')), '标题页的主按钮 .t-it'); },
    /** 从一份捏好的存档进游戏。o: { r 海域, t 时辰, lv, coin, flags:[...], patch(存档补丁) } */
    async enter(o = {}) {
      await api.step(0.2); await page.evaluate(async (o) => { const { newSave } = await import('/src/sim/progress/index.ts'); const s = newSave(o.seed ?? 7); s.flags.opening_done = 1; for (const f of o.flags ?? []) s.flags[f] = 1; s.region = o.r ?? 'sunny'; s.lv = o.lv ?? 1; s.time = o.t ?? 9; s.coin = o.coin ?? 0; s.unlocked = [...new Set([...s.unlocked, s.region])]; Object.assign(s, o.patch ?? {}); __game.inject = s; }, o);
      await api.play(); const t = await api.until(() => !__game.busy && (__game.mode === 'sail' || __game.mode === 'harbor'), 300); api.expect(t >= 0, '进到海上或港里'); return t;
    },
    /** 换海并等它停稳 */
    async travel(r, min = 400) { await page.evaluate((r) => { __H.quiet(); void __game.travel(r); }, r); const t = await api.until(() => !__game.busy && __game.mode === 'sail', min); api.expect(t >= 0 && (await page.evaluate(() => __game.st.region.id)) === r, '换到 ' + r); await api.calm(); return t; },
    /** 等黑幕退尽、把冒出来的话都收掉 */
    async calm(max = 20) { for (let i = 0; i < max; i++) { const ok = await page.evaluate(() => { const q = __H.quiet(); return q && __game.story.idle; }); if (ok && i) return true; await api.step(0.4); } return false; },
    async cast(sec = 0.55) { await page.keyboard.down('Space'); await api.step(sec); await page.keyboard.up('Space'); await api.step(0.1); },
    /** 有对话就一直点第 pick 个选项（'esc' 是退路），一路按回车，直到什么都不剩；说完弹出面板就停在面板前 */
    async talk(pick = 0, max = 60) {
      for (let i = 0; i < max; i++) {
        const m = await page.evaluate((pick) => { if (!__game.ui.modal) return 0; if (__H.all('.panels .panel').length && !__H.all('.dlg.on').length) return -1; const c = __H.all('.dlg .d-opt:not(.no)'); if (c.length) { if (pick === 'esc') __H.leave(); else (c[pick] ?? c[0]).click(); return 2; } return 1; }, pick);
        if (m < 0) return i; if (!m) { await api.step(0.4); if (!(await page.evaluate(() => __game.ui.modal))) return i; } if (m === 1) await page.keyboard.press('Enter'); await api.step(0.3);
      } return max;
    },
  };
  const file = /[./]/.test(name) ? (name.endsWith('.mjs') ? name : name + '.mjs') : `tools/scripts/${name}.mjs`, mod = await import(pathToFileURL(resolve(file)).href + '?' + Date.now());
  try { if (!opt.keep) await page.evaluate(helpers); await mod.default(api); } catch (e) { print('剧本出错', e.stack ?? e); bad = true; }
  flush(); print(`${bad ? '✗' : '✓'} ${name} 用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`); return bad;
}
const line = (x) => x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ');
/** 一串剧本。头一个可以用刚打开的页面，之后每个都重新载入 */
async function all({ opt, pos }, print, fresh) {
  let bad = false; const l = pos.length ? pos : ['boot'];
  for (const [i, p] of l.entries()) {
    const [name, o] = split(p), v = { ...opt, ...o, ...(l.length > 1 ? { many: '1' } : {}) };
    try {
      if (i && Date.now() - since > TURN) { unlock(); unlock = await lock(); since = Date.now(); }
      if (!opt.mobile && (v.w || !v.keep)) await page.setViewportSize({ width: +(v.w ?? 960), height: +(v.h ?? 540) });
      if (!v.keep && (i || !fresh)) { g.errors.length = 0; g.server.moduleGraph.invalidateAll(); const t = Date.now(); if (v.fresh !== '0') await page.evaluate(() => { localStorage.clear(); Storage.prototype.setItem = () => {}; /* 离开页面时游戏会再存一次，得堵住 */ }); await g.open(url(v)); print(`载入 ${((Date.now() - t) / 1000).toFixed(0)}s`); }
      if (await run(name, v, print)) bad = true;
    } catch (e) { print('出错', e.stack ?? String(e)); bad = true; }
  }
  return bad;
}
if (!serve) { const bad = await all({ opt: opt0, pos: pos0 }, (...x) => console.log(line(x)), true); await g.close(); unlock(); process.exit(bad ? 2 : 0); }
unlock(); let q = Promise.resolve();
http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { q = q.then(async () => {
    const a = parse(JSON.parse(b)); res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', trailer: 'x-bad' }); const print = (...x) => res.write(line(x) + '\n');
    if (a.pos[0] === 'quit') { res.end('bye\n'); await g.close(); process.exit(0); }
    let bad = true; unlock = await lock(); since = Date.now(); try { bad = await all(a, print, false); } finally { unlock(); }
    res.addTrailers({ 'x-bad': bad ? '1' : '0' }); res.end();
  }); });
}).listen(PORT, '127.0.0.1', () => console.log('常驻就绪'));
