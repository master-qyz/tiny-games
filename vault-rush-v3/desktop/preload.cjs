// 页面能碰到的口子，只有 globalThis.desktop 这一个对象；游戏里认它的地方是 src/core/platform.js（prefs、i18n、pad、input 各自直接看一眼）。
// 两个存储都和 localStorage 一个脾气：同步，存不进去就抛错（game/save.js 靠抛错知道没存上）。
const { contextBridge, ipcRenderer: R } = require('electron');
const PREF = 'vault-rush-prefs-v3', boot = R.sendSync('vr:boot');
let win = null, again;                                // 页面以为自己现在是哪种显示方式
const learn = (t) => { try { win = JSON.parse(t)?.win ?? null; } catch { /* 坏的不管 */ } return t; };
const write = (what, r) => { if (!r) throw new Error(what + ' not written'); };

const on = { bye: null, full: null };
/** 关窗口前最后一次存档。页面没登记 onbye，就给它一个 pagehide：网页版关页面时靠它存档，同步的 */
function bye() { try { if (on.bye) on.bye(); else window.dispatchEvent(new Event('pagehide')); } finally { R.send('vr:done'); } }
/** 全屏变了（F11、Alt+Enter、苹果的绿灯）。页面没登记 onfull，就替玩家按一下 F：网页版切全屏的键，偏好和按钮会跟着改过来 */
function full(is, tries = 20) {
  clearTimeout(again); if (on.full) { on.full(is); return; } if ((win === null || win === 'full') === is) return;
  for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyF', key: 'f' }));
  if (tries && (win === null || win === 'full') !== is) again = setTimeout(full, 500, is, tries - 1); // 还在开机，页面没接住，过会儿再说
}
R.on('vr:bye', bye); R.on('vr:full', (e, is) => full(is));

contextBridge.exposeInMainWorld('desktop', {
  platform: boot.platform, deck: boot.deck, lang: boot.lang,
  steam: null,                                        // 以后接 Steam 成就只改这里：{ achieve(id) }
  storage: {
    getItem: (k) => R.sendSync('vr:read', String(k)), removeItem: (k) => { R.sendSync('vr:del', String(k)); },
    setItem: (k, v) => write('save', R.sendSync('vr:write', String(k), String(v))),
    /** 主档坏了、刚才读到的其实是上一份？存上新的以后变回 false */
    healed: (k) => R.sendSync('vr:healed', String(k)),
  },
  prefs: { getItem: (k) => (k === PREF ? learn(R.sendSync('vr:prefs')) : null), setItem: (k, v) => { if (k === PREF) { learn(v); R.sendSync('vr:prefs', String(v)); } } },
  /** 'full' 或 '1280x720' */
  setWindow: (w) => R.send('vr:win', String(w)),
  /** 上次选的窗口大小，从全屏切回来时用 */
  lastWindow: () => R.sendSync('vr:last'),
  quit: () => R.send('vr:quit'),
  /** 导出存档文件 → Promise<存了没有> */
  saveFile: (name, text) => R.invoke('vr:file', String(name), String(text)),
  /** 登记以后就不走上面两个替身了。f 必须是同步的 */
  onbye: (f) => { on.bye = f; }, onfull: (f) => { on.full = f; },
});
