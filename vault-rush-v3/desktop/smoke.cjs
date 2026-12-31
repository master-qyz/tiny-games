// 冒烟：真的把桌面版打开、存、读、关一遍。要有 playwright；Linux 上没有屏幕就自己开一块虚拟的（xvfb-run）。
//   node smoke.cjs            跑 out/ 里打好的 Linux 包，从 Steam 启动项那个脚本进去
//   node smoke.cjs --dev      跑 app/（没打包，直接套 Electron），改壳的时候用
//   node smoke.cjs --ending   只跑这一段：拿一份第七章的存档，从第三幕上路开到家、看完回家、关掉；再只拷存档文件到另一台“机器”（另一个目录、英文系统）打开
//   node smoke.cjs --shots=目录   顺手留几张截图
// 每一步打一行，有一步没过就退出码 1。用的是临时目录，不碰真存档。
const { _electron } = require('playwright'), { spawnSync, spawn } = require('node:child_process');
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), { pathToFileURL } = require('node:url');
const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
if (process.platform === 'linux' && !process.env.DISPLAY) { const r = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1600x1000x24', process.execPath, __filename, ...process.argv.slice(2)], { stdio: 'inherit' }); if (r.error) console.error('没有屏幕，也没有 xvfb-run：', r.error.message); process.exit(r.status ?? 1); }

const DEV = !!arg.dev, EXE = DEV ? require('electron') : path.join(__dirname, 'out/FlatBrokeBandits-linux-x64/linux-launch.sh'), KEY = 'vault-rush-save-v3', nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const SOFT = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio']; // 这里没有显卡，用软件画
if (!fs.existsSync(EXE) || DEV && !fs.existsSync(path.join(__dirname, 'app/main.cjs'))) { console.error(DEV ? '先跑 node pack.mjs --only=none' : '先跑 node pack.mjs --only=linux'); process.exit(1); }

let n = 0, red = 0; const net = [];
const check = (name, ok, more = '') => { n++; if (!ok) red++; console.log(`${ok ? '  过' : '没过'} ${String(n).padStart(2)} ${name}${more !== '' ? '：' + (typeof more === 'string' ? more : JSON.stringify(more)) : ''}`); };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await nap(100)) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; } return null; };

(async () => {
  // 假代理：外网的事全走它，走一次记一次。连 Chromium 自己偷偷发的也跑不掉
  const proxy = http.createServer((q, s) => { net.push(q.url); s.writeHead(502).end(); }).on('connect', (q, s) => { net.push(q.url); s.end('HTTP/1.1 502 no\r\n\r\n'); }); await new Promise((r) => { proxy.listen(0, '127.0.0.1', r); });
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-smoke-')), DIR = path.join(data, 'FlatBrokeBandits'), S = (x = '') => path.join(DIR, 'saves', KEY + '.json' + x), W = path.join(DIR, 'window.json'), read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
  const env = (more) => { const e = { ...process.env, VR_DATA: data, LANGUAGE: '', LC_ALL: '', LANG: 'zh_CN.UTF-8', ...more }; for (const k of ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'SteamDeck', 'ELECTRON_RUN_AS_NODE']) if (!more || !(k in more)) delete e[k]; return e; };
  const argv = [...(DEV ? [path.join(__dirname, 'app')] : []), ...SOFT, `--proxy-server=127.0.0.1:${proxy.address().port}`, '--proxy-bypass-list=<-loopback>'];
  const errs = [], shot = async (g, name) => { if (arg.shots) { fs.mkdirSync(arg.shots, { recursive: true }); await g.page.screenshot({ path: path.join(arg.shots, name + '.jpg'), type: 'jpeg', quality: 80 }); } };
  const ready = (p) => p.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot'), null, { timeout: 90000 });
  /** 打开，等到标题 */
  const start = async (more) => {
    const t = Date.now(), app = await _electron.launch({ executablePath: EXE, args: argv, env: env(more) }), page = await app.firstWindow(); page.on('pageerror', (e) => errs.push(e.message)); await ready(page);
    const code = new Promise((r) => { app.process().once('exit', (c, sig) => r(sig || c)); });
    return { app, page, secs: ((Date.now() - t) / 1000).toFixed(1), win: (f, a) => app.evaluate(({ BrowserWindow }, [src, x]) => (0, eval)(`(${src})`)(BrowserWindow.getAllWindows()[0], x), [String(f), a]), end: () => Promise.race([code, nap(9000).then(() => '没退')]) };
  };
  const quit = async (g) => { await g.page.evaluate(() => desktop.quit()).catch(() => {}); return g.end(); };
  const inner = (g) => g.page.evaluate(() => [innerWidth, innerHeight]), pref = (g) => g.page.evaluate(() => JSON.parse(desktop.prefs.getItem('vault-rush-prefs-v3') || '{}').win ?? null);

  // ---------- 玩到结局，存档换一台机器（--ending） ----------
  const ending = async () => {
    const at = (f) => path.join(__dirname, '..', f), load = (f) => import(pathToFileURL(at(f)).href), { late } = await load('tools/pages/zero.js'), { fresh } = await load('src/game/fresh.js'), d = late(fresh()); Object.assign(d.story.finale, { act: 3, minis: ['mini1', 'mini2', 'mini3'] }); d.seen.escape = 1; d.rev = 5;
    fs.mkdirSync(path.dirname(S()), { recursive: true }); fs.writeFileSync(S(), JSON.stringify(d)); const Q = { VR_Q: '?debug&q=low&noloop&norender' }, look = async (g, name) => { if (!arg.shots) return; await g.page.evaluate(() => { const V = __vr; V.step(1 / 60); V.engine.render(V.cur.scene, V.cur.camera, 0.016); }); await shot(g, name); };
    // 司机是给开发服务器写的模块。包里没有，去掉 import、export 一段一段塞进去
    const bots = ['core', 'road', 'road3', 'home'].map((n) => `(() => { ${n === 'core' ? '' : 'const register = globalThis.__bots.register;'}\n${fs.readFileSync(at(`tools/bots/${n}.js`), 'utf8').replace(/^(import|export default) .*$/gm, '').replace(/^export /gm, '')}\n})();`).join('\n');
    let g = await start(Q); check('拷进来的存档读到了：第七章，前两幕过了', await g.page.evaluate(() => { const { d } = __vr.state; return d.story.ch === 7 && d.story.finale.act === 3 && d.cash === 13000000; }), `${g.secs} 秒`); await g.page.evaluate(bots);
    const r = await g.page.evaluate(async () => {
      const V = __vr, nap = (ms) => new Promise((f) => { setTimeout(f, ms); }), out = { tries: 0, err: [] }, till = async (f, secs = 90) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < secs * 1000) { for (let i = 0; i < 6 && !f() && !V.switching; i++) V.step(1 / 30); await nap(4); } return !!f(); }, road = () => V.name === 'escape' && !V.switching && !!V.cur.van; V.debug.start({ place: 'zero', plan: { act: 3 } });
      for (; out.tries < 3; out.tries++) { if (!await till(road)) return { ...out, bad: '没上路，停在 ' + V.name }; const E = V.cur, b = __bots.run({ skill: 'normal', road: 'good', seed: 3 + out.tries, max: 240 }); out.err.push(...b.errors); V.finishEscape(E.run); out.paw = E.run.tally?.paw || 0; if (E.run.escaped) break; await till(() => document.querySelector('.zk-page')); document.querySelector('.zk-page [data-focus=go]')?.click(); await till(() => V.cur !== E || V.switching); }
      if (!await till(() => V.name === 'street' && !V.switching)) return { ...out, bad: '没回到老街' }; const h = await __home.play({ way: 'push', max: 300 }); V.state.flushNow(); return { ...out, secs: h.secs, segs: h.segs, bad: h.bad.join('；'), ended: V.state.d.story.ended, ch: V.state.d.story.ch, cash: V.state.d.cash, mode: V.cur.mode };
    });
    check('第三幕开到家，回家那段演完，能随便逛', r.ended && r.ch === 8 && r.mode === 'free' && !r.bad && !r.err.length, r); await look(g, 'ending'); const c = await quit(g); check('关掉以后，文件里记着结局', c === 0 && /"ended":true/.test(read(S())), `退出码 ${c}，${read(S()).length} 字`);
    const data2 = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-smoke2-')), to = path.join(data2, 'FlatBrokeBandits', 'saves'); fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(path.dirname(S())).filter((x) => x.endsWith('.json'))) fs.copyFileSync(path.join(path.dirname(S()), f), path.join(to, f)); // 云存档只带 *.json
    g = await start({ ...Q, VR_DATA: data2, LANG: 'en_US.UTF-8' }); const m = await g.page.evaluate(async () => { const V = __vr; document.querySelector('[data-start]')?.click(); for (let i = 0; i < 600 && V.cur.mode !== 'free'; i++) { V.step(1 / 30); await new Promise((f) => { setTimeout(f, 2); }); } const { d } = V.state; return { ended: d.story.ended, cash: d.cash, mode: V.cur.mode, cat: V.cur.town.plinth.kind, lang: document.documentElement.lang }; }); check('换一台机器打开：结局还在，金猫坐在广场上，钱一分不差，界面跟着那台的语言', m.ended && m.cash === r.cash && m.mode === 'free' && m.cat === 'gold' && m.lang === 'en', m); await look(g, 'ending-en'); await quit(g); fs.rmSync(data2, { recursive: true, force: true });
  };
  const finish = async () => {
    const log = read(path.join(DIR, 'crash.log')).split('\n').filter((l) => / main | child /.test(l)); check('壳自己没出错', !log.length, log.slice(0, 3)); check('外网请求 0 个', !net.length, net.slice(0, 5)); check('页面没报错', !errs.length, errs.slice(0, 3));
    proxy.close(); fs.rmSync(data, { recursive: true, force: true }); console.log(red ? `${n} 步，${red} 步没过` : `${n} 步全过`); process.exit(red ? 1 : 0);
  };
  if (arg.ending) { await ending(); return finish(); }

  // ---------- 第一次开 ----------
  let g = await start(); check('开到标题', true, `${g.secs} 秒（软件画的，不代表真机）`); await shot(g, 'title-zh');
  check('页面里有 desktop，存得进去', await g.page.evaluate(() => typeof desktop.storage.setItem === 'function' && __vr.state.canPersist), await g.page.evaluate(() => [desktop.platform, desktop.lang, document.documentElement.lang]));
  const faces = (p) => p.evaluate(async () => { const T = '撒币大盗 Broke 123'; await Promise.all(['40px "ZCOOL QingKe HuangYou"', '900 20px "Noto Sans SC"', '700 20px "Barlow Condensed"', '40px "Lilita One"', '700 20px "Barlow Semi Condensed"'].map((f) => document.fonts.load(f, T))); return [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))]; });
  const fam = await faces(g.page); check('五套字体都是包里的', fam.length >= 5, fam);
  check('头一次开就是全屏', await g.win((w) => w.isFullScreen()));
  check('存档码能复制', await g.page.evaluate(() => navigator.clipboard.writeText('VR3').then(() => true, (e) => e.message)) === true);

  // ---------- 窗口 ----------
  await g.page.evaluate(() => document.querySelector('canvas').focus()); await g.page.keyboard.press('f'); check('按 F 回到窗口', await until(async () => !(await g.win((w) => w.isFullScreen())) && await pref(g) === '1280x800' && (await inner(g)).join() === '1280,800'), await inner(g));
  const press = (keyCode, ...modifiers) => g.win((w, k) => { for (const type of ['keyDown', 'keyUp']) w.webContents.sendInputEvent({ type, ...k }); }, { keyCode, modifiers }); // 从系统那头按：playwright 自己的按键直接进页面，壳看不见
  await press('F11'); check('F11 切全屏，页面跟着知道', await until(async () => await g.win((w) => w.isFullScreen()) && await pref(g) === 'full'), await pref(g));
  await nap(500); const wm = await g.win((w) => { const o = w.getBounds(), d = w.getContentBounds(); return o.x === 0 && o.y === 0 && d.width > 1300; }); if (wm) check('全屏真的铺满屏幕', await until(async () => (await inner(g)).join() === (await g.page.evaluate(() => [screen.width, screen.height])).join()), await inner(g)); else console.log('  略过    虚拟屏里没有窗口管理器，全屏铺没铺满这里量不出来');
  await press('Enter', 'alt'); check('Alt+回车切回来', await until(async () => !(await g.win((w) => w.isFullScreen())) && await pref(g) === '1280x800'), await pref(g));
  await g.page.evaluate(() => { const p = JSON.parse(desktop.prefs.getItem('vault-rush-prefs-v3')); desktop.prefs.setItem('vault-rush-prefs-v3', JSON.stringify({ ...p, win: '1280x720' })); desktop.setWindow('1280x720'); }); check('设置里换成 1280×720', await until(async () => (await inner(g)).join() === '1280,720', 20000), await inner(g));
  await g.page.evaluate(() => { desktop.setWindow('full'); desktop.setWindow('1280x800'); desktop.setWindow('full'); desktop.setWindow('1280x720'); }); await nap(2500); check('来回快切，停在最后要的那一档', !(await g.win((w) => w.isFullScreen())) && (await inner(g)).join() === '1280,720' && await pref(g) === '1280x720', [await inner(g), await pref(g)]);
  await g.win((w) => { w.setContentSize(1100, 700); w.setPosition(140, 90); }); await until(() => /"x":140/.test(read(W))); check('拖过的位置和大小记下来了', /"x":140,"y":90,"width":1100,"height":700/.test(read(W)), JSON.parse(read(W) || '{}'));

  // ---------- 存、关、再开 ----------
  await g.page.evaluate(() => { __vr.state.d.cash = 1234; __vr.state.touch(); }); check('改动半秒后写成文件', await until(() => /"cash":1234/.test(read(S()))), fs.readdirSync(path.join(DIR, 'saves')));
  await g.page.evaluate(() => { __vr.state.d.cash = 5678; __vr.state.touch(); }); const c1 = await quit(g); check('改完马上关，最后一次也存上了', /"cash":5678/.test(read(S())), `退出码 ${c1}`); check('退出码 0', c1 === 0);
  g = await start(); check('重开读到进度', await g.page.evaluate(() => __vr.state.d.cash) === 5678, `${g.secs} 秒`); const at = await g.win((w) => [...w.getPosition(), ...w.getContentSize()]); check('窗口回到上次的地方', at.join() === '140,90,1100,700', at);

  // ---------- 开两份、导出、写不进去 ----------
  const twin = spawn(EXE, argv, { env: env(), stdio: 'ignore' }), tc = await Promise.race([new Promise((r) => { twin.once('exit', r); }), nap(15000).then(() => { twin.kill('SIGKILL'); return '没退'; })]); check('再开一份：第二份自己退掉，第一份没事', tc === 0 && await g.page.evaluate(() => !!__vr.cur), `第二份退出码 ${tc}`);
  const to = path.join(data, 'out.json'); await g.app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, to); check('导出存档文件', await g.page.evaluate(() => { const f = __vr.state.exportFile(); return desktop.saveFile(f.name, f.text); }) && /"code":\s*"VR3\./.test(read(to)));
  fs.renameSync(path.join(DIR, 'saves'), path.join(DIR, 'saves-away')); fs.writeFileSync(path.join(DIR, 'saves'), ''); const said = await g.page.evaluate(() => { __vr.state.d.cash = 9; const r = __vr.state.save(); return [r, __vr.state.canPersist]; }); check('写不进去时页面知道', said.join() === 'false,false', said); fs.rmSync(path.join(DIR, 'saves')); fs.renameSync(path.join(DIR, 'saves-away'), path.join(DIR, 'saves'));
  check('恢复以后又能存了', await g.page.evaluate(() => { __vr.state.d.cash = 6000; return __vr.state.save(); }) && /"cash":6000/.test(read(S())));
  await g.page.evaluate(() => { const p = JSON.parse(desktop.prefs.getItem('vault-rush-prefs-v3')); desktop.prefs.setItem('vault-rush-prefs-v3', JSON.stringify({ ...p, lang: 'en' })); setTimeout(() => location.replace(location.href), 50); }); await nap(800); await ready(g.page); check('在设置里换语言：页面重开成英文，进度还在', (await g.page.evaluate(() => [document.documentElement.lang, __vr.state.d.cash])).join() === 'en,6000'); await g.page.evaluate(() => { const p = JSON.parse(desktop.prefs.getItem('vault-rush-prefs-v3')); desktop.prefs.setItem('vault-rush-prefs-v3', JSON.stringify({ ...p, lang: '' })); });

  // ---------- 页面崩了、被系统叫停 ----------
  await g.win((w) => { w.webContents.forcefullyCrashRenderer(); }); check('页面崩了会自己重开，进度还在', await until(() => g.win((w) => w.webContents.executeJavaScript('globalThis.__vr?.cur && !__vr.switching ? __vr.state.d.cash : 0')).then((c) => c === 6000), 60000));
  await g.win((w) => w.webContents.executeJavaScript('__vr.state.d.cash = 7000; __vr.state.touch(); 1')); g.app.process().kill('SIGTERM'); const c2 = await g.end(); check('系统叫停（SIGTERM）也先存档', /"cash":7000/.test(read(S())), `退出码 ${c2}`);

  // ---------- 存档坏了 ----------
  const baks = ['.bak', '.bak2'].map((x) => /"cash":(\d+)/.exec(read(S(x)))?.[1]); fs.writeFileSync(S(), read(S()).slice(0, 40)); g = await start({ LANG: 'en_US.UTF-8' }); const cash = await g.page.evaluate(() => __vr.state.d.cash); const healed = await g.page.evaluate((k) => desktop.storage.healed(k), KEY); check('主档写了一半：回到上一份，页面问得到', cash > 0 && String(cash) === baks[0] && healed, { 备份里: baks, 读到: cash, healed }); await shot(g, 'title-en');
  check('坏的那份留着，日志里记了', fs.readdirSync(path.join(DIR, 'saves')).some((f) => f.includes('.broken-')) && /save vault-rush-save-v3 bak/.test(read(path.join(DIR, 'crash.log'))));
  check('英文系统开出来是英文', await g.page.evaluate(() => document.documentElement.lang) === 'en', (await faces(g.page)).length + ' 套字体'); await quit(g);

  // ---------- 掌机、繁体系统、进银行 ----------
  await nap(300); g = await start({ SteamDeck: '1', LANG: 'zh_TW.UTF-8', VR_Q: '?debug&q=low' }); check('Steam Deck：全屏、大字号、繁体系统给中文', await g.page.evaluate(() => desktop.deck && document.documentElement.dataset.deck === '' && document.documentElement.lang === 'zh-CN') && await g.win((w) => w.isFullScreen()));
  const went = await Promise.race([g.page.evaluate(async () => { __vr.debug.start({ place: 'corner', first: true }); for (let i = 0; i < 300 && !(__vr.name === 'heist' && !__vr.switching); i++) await new Promise((r) => { setTimeout(r, 200); }); if (__vr.name !== 'heist') return __vr.name; for (let i = 0; i < 5; i++) __vr.fast(1); return __vr.name; }), nap(80000).then(() => '超时')]); check('进银行走五秒', went === 'heist', went); await shot(g, 'heist'); const c3 = await quit(g); check('行动中关掉也能好好退', c3 === 0, `退出码 ${c3}`);

  await finish();
})().catch((e) => { console.error('跑不下去了：' + (e.stack || e).slice(0, 1500)); process.exit(1); });
