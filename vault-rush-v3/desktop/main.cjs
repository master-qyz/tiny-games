// 桌面版的壳：开窗口、存档写成文件、不碰外网。游戏本身就是网页版那一份 index.html，一行没改。
// 页面和这里只通过 preload.cjs 那几个口子说话；存档怎么写在 save.cjs，窗口放哪在 win.cjs，两个都能单独测。
//
// 环境变量（平时都不用设）：
//   VR_DATA=目录   存档、偏好、缓存都放这个目录下，不碰玩家真正的存档（冒烟测试用）
//   VR_Q='?debug'  给游戏网址加参数（冒烟测试用）
const { app, BrowserWindow, Menu, dialog, ipcMain, powerSaveBlocker, screen, session } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const { open } = require('./save.cjs'), { MIN, USUAL, place, sized, lang } = require('./win.cjs');

const MAC = process.platform === 'darwin', DECK = process.env.SteamDeck === '1', WAIT = 1500; // 关窗口时最多等页面存档多少毫秒
const base = process.env.VR_DATA || (process.platform === 'linux' ? process.env.XDG_DATA_HOME || path.join(app.getPath('home'), '.local/share') : app.getPath('appData'));
const DIR = path.join(base, 'FlatBrokeBandits'), LOG = path.join(DIR, 'crash.log');
app.setPath('userData', path.join(DIR, 'browser'));                 // Chromium 自己的缓存单独一个目录，和存档分开
if (!app.requestSingleInstanceLock()) app.exit(0);                  // 开两份会互相盖存档：第二份直接退，让第一份跳到前面
const saves = open(path.join(DIR, 'saves')), own = open(DIR);       // 存档；偏好 prefs.json 和窗口位置 window.json（跟着机器走，不上云）

for (const f of ['disable-component-update', 'disable-background-networking', 'force_high_performance_gpu']) app.commandLine.appendSwitch(f); // 不自己联网；双显卡的笔记本用独立显卡
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

/** 记一行日志。只留最近的，别越写越大 */
function log(...a) {
  try { if (fs.statSync(LOG).size > 200e3) fs.writeFileSync(LOG, fs.readFileSync(LOG, 'utf8').slice(-50e3)); } catch { /* 还没有日志 */ }
  try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${a.join(' ')}\n`); } catch { /* 日志写不了就算了 */ }
}
process.on('uncaughtException', (e) => log('main', e?.stack || e)); // 不弹英文报错框；页面还活着就让人接着玩
/** 存档出了岔子（用了备份、全坏、写不进去）记一行 */
const tell = (s) => { const t = s.trouble; if (t) { log('save', t.key, t.what, t.from || t.why || ''); s.trouble = null; } };

const json = (k) => { try { return JSON.parse(own.read(k)) || {}; } catch { return {}; } };
let prefs = json('prefs'), mem = json('window'), win = null, bye = false, crashes = [], awake = null, timer = 0;
const healed = new Set(); // 这次开机读到的是上一份的那几个键，页面要告诉玩家
let goal = 'full', moving = false; // 玩家最后一次要的显示方式；正在进出全屏
const zh = () => /^zh/i.test(prefs.lang || lang(app.getPreferredSystemLanguages())), say = (a, b) => (zh() ? a : b); // 壳自己只有两三句话给人看，也是中英成对
const send = (...a) => { if (win && !win.isDestroyed()) win.webContents.send(...a); };

// ---------- 窗口 ----------
/** 记下窗口停在哪、多大。全屏、最小化时不记，那不是玩家拖出来的 */
function remember() {
  clearTimeout(timer); if (!win || win.isDestroyed() || win.isFullScreen() || win.isMinimized()) return; const max = win.isMaximized(), o = win.getBounds(), c = win.getContentBounds();
  if (max) mem.max = true; else { const d = screen.getDisplayMatching(o).bounds; if (c.width === d.width && c.height === d.height) return; Object.assign(mem, { max: false, bounds: { x: o.x, y: o.y, width: c.width, height: c.height }, frame: { width: o.width - c.width, height: o.height - c.height } }); } // 正好铺满屏幕的，是正在进出全屏
  own.write('window', JSON.stringify(mem)); tell(own);
}
const soon = () => { clearTimeout(timer); timer = setTimeout(remember, 500); }; // 拖的时候一秒来几十次，停下来再记
const areas = () => { const main = screen.getPrimaryDisplay(); return [main, ...screen.getAllDisplays().filter((d) => d.id !== main.id)].map((d) => d.workArea); };
/** 窗口摆成 w 这一档。from：place 要的那张表 */
function fit(w, from) {
  const p = place(w, from, areas()); mem.mode = w; if (win.isMaximized()) win.unmaximize();
  win.setContentSize(p.width, p.height); win.setPosition(p.x, p.y); if (p.max) win.maximize(); soon();
}
/** 进出全屏要等系统做完（退的时候系统还会自己还原一次大小），做完再接着干。有的窗口管理器不吭声，最多等一秒半 */
function turn(on, then) {
  let over = false; moving = true; const end = () => { if (over) return; over = true; setTimeout(() => { moving = false; if (!win.isDestroyed()) then(); }, 60); };
  win.once(on ? 'enter-full-screen' : 'leave-full-screen', end); setTimeout(end, 1500); win.setFullScreen(on);
}
/** 换显示方式：'full' 或 '1280x800'。从全屏回到上次那一档，窗口就回到上次拖到的样子。切到一半又换了主意，照最后一次的来 */
function apply(w) {
  goal = w; if (moving) return; const full = win.isFullScreen(), told = () => send('vr:full', goal === 'full'); // 停稳了才告诉页面，半路上的状态会让它跟着乱改
  if (w === 'full') { if (!full) { remember(); turn(true, () => { if (goal === 'full') told(); else apply(goal); }); } return; }
  if (full) turn(false, () => { if (goal === 'full') apply(goal); else { fit(goal, mem); told(); } }); else if (w !== mem.mode) fit(w, { ...mem, mode: '', bounds: win.getBounds() });
}
const done = () => { if (bye) return; bye = true; remember(); win?.destroy(); app.quit(); };

function create() {
  const full = DECK || !sized(prefs.win), p = place(prefs.win, mem, areas()); mem.mode = sized(prefs.win) ? prefs.win : mem.mode || USUAL; goal = full ? 'full' : mem.mode;
  win = new BrowserWindow({ x: p.x, y: p.y, width: p.width, height: p.height, minWidth: MIN.width, minHeight: MIN.height, useContentSize: true, fullscreen: full, show: false, backgroundColor: '#14504f', title: say('撒币大盗', 'Flat Broke Bandits'), icon: path.join(__dirname, 'icon/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  const W = win.webContents;
  win.once('ready-to-show', () => { if (p.max && !full) win.maximize(); win.show(); win.focus(); });
  win.on('page-title-updated', (e) => e.preventDefault());                                    // 标题跟玩家的语言走，不跟网页的
  for (const e of ['resize', 'move', 'maximize', 'unmaximize']) win.on(e, soon);
  for (const [e, on] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(e, () => { if (moving) return; goal = on ? 'full' : mem.mode; send('vr:full', on); }); // 不是我们切的：苹果的绿灯、窗口管理器
  // 握着手柄玩，系统不知道有人在：不拦的话玩着玩着就黑屏了
  win.on('focus', () => { if (awake === null) awake = powerSaveBlocker.start('prevent-display-sleep'); });
  win.on('blur', () => { if (awake !== null) powerSaveBlocker.stop(awake); awake = null; });
  // 关窗口：先让页面把最后的改动存了，它说好了就走，最多等一秒半
  win.on('close', (e) => { if (bye) return; e.preventDefault(); if (W.isCrashed()) { done(); return; } send('vr:bye'); setTimeout(done, WAIT); });
  win.on('session-end', () => { remember(); send('vr:bye'); });                               // Windows 注销、关机：来得及就存
  W.setWindowOpenHandler(() => ({ action: 'deny' })); W.on('will-navigate', (e, u) => { if (!u.startsWith('file:')) e.preventDefault(); });
  // F11、Alt+Enter：玩电脑游戏的人都会按。壳先切，再告诉页面
  W.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && !k.isAutoRepeat && (k.key === 'F11' || k.key === 'Enter' && k.alt)) { e.preventDefault(); apply(goal === 'full' ? mem.mode : 'full'); } });
  // 页面崩了：记一行，重开。一分钟里崩三次就别再转圈了，老实告诉玩家
  W.on('render-process-gone', (e, d) => {
    log('page', d.reason, d.exitCode); if (bye || d.reason === 'clean-exit') return; const now = Date.now(); crashes = [...crashes.filter((t) => now - t < 60e3), now];
    if (crashes.length < 3) { win.reload(); return; } dialog.showErrorBox(say('游戏打不开了', "The game can't start"), say('试着更新显卡驱动，或者重启电脑。进度都在，没有丢。\n日志：', 'Try updating your graphics driver or restarting your computer. Your progress is safe.\nLog: ') + LOG); done();
  });
  win.loadFile(path.join(__dirname, 'game/index.html'), { search: (process.env.VR_Q || '').replace(/^\?/, '') });
}

/** 外网一个请求都不许出去；要权限的一律不给，只放行复制存档码、全屏、锁鼠标 */
function lock(S) {
  const may = /^(clipboard-sanitized-write|fullscreen|pointerLock|keyboardLock)$/;
  S.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|devtools|data|blob):/.test(d.url) }));
  S.setPermissionRequestHandler((w, p, cb) => cb(may.test(p))); S.setPermissionCheckHandler((w, p) => may.test(p));
  S.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/'); S.setSpellCheckerLanguages([]); S.setSpellCheckerEnabled(false); // 不加这三句，它会自己去谷歌下拼写词典
}
// 苹果上复制粘贴要靠菜单里的快捷键，所以留一条最短的菜单；别的系统不要菜单
Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);

app.whenReady().then(() => { lock(session.defaultSession); create(); });
app.on('child-process-gone', (e, d) => { if (d.reason !== 'clean-exit') log('child', d.type, d.reason, d.exitCode); });
app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
app.on('window-all-closed', () => app.quit());

// ---------- 页面叫的 ----------
// 存档是同步的：返回 true 才算真写到硬盘上了
ipcMain.on('vr:boot', (e) => { e.returnValue = { platform: process.platform, deck: DECK, lang: lang(app.getPreferredSystemLanguages()) }; });
ipcMain.on('vr:last', (e) => { e.returnValue = mem.mode || USUAL; });
ipcMain.on('vr:read', (e, k) => { e.returnValue = saves.read(k); if (saves.trouble?.what === 'bak') healed.add(k); tell(saves); });
ipcMain.on('vr:write', (e, k, t) => { e.returnValue = saves.write(k, t); if (e.returnValue) healed.delete(k); tell(saves); }); // 存上新的一份，坏过的事就翻篇了
ipcMain.on('vr:healed', (e, k) => { e.returnValue = healed.has(k); });
ipcMain.on('vr:del', (e, k) => { saves.del(k); e.returnValue = true; });
ipcMain.on('vr:prefs', (e, t) => { if (t !== undefined) { if (own.write('prefs', t)) prefs = json('prefs'); tell(own); } e.returnValue = own.read('prefs'); });
ipcMain.on('vr:win', (e, w) => { if (win && (w === 'full' || sized(w))) apply(w); });
ipcMain.on('vr:quit', () => win?.close()); ipcMain.on('vr:done', done);
/** 导出存档文件：弹系统的保存框。返回存了没有 */
ipcMain.handle('vr:file', async (e, name, text) => {
  const file = path.basename(String(name)).replace(/[<>:"|?*]/g, '_') || 'vault-rush.json';
  const r = await dialog.showSaveDialog(win, { title: say('导出存档', 'Export Save'), buttonLabel: say('存在这里', 'Save Here'), defaultPath: path.join(app.getPath('documents'), file), filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return false; try { fs.writeFileSync(r.filePath, String(text)); return true; } catch (x) { log('export', x.code || x.message); return false; }
});
