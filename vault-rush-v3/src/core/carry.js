// 把进度带进主屏幕应用。
// iPhone / iPad 上，从主屏幕图标打开的网页和浏览器是两份互不相通的存储，直接打开会从头开始。
// 办法：玩家看“添加到主屏幕”的说明时，把存档挂在网址的 # 后面（不会发给服务器），图标记住的就是这个网址；
// 图标第一次打开、那边还没有存档时取出来用。之后再打开，网址里的旧存档不会盖掉新进度。
const TAG = '#save=', CODE = /^VR3\.[\w-]+\.[0-9a-f]{8}$/i; // 存档码本来就只有网址里能放的字符，原样挂上去，取的时候整串认
let on = false;
const put = (state) => { try { history.replaceState(null, '', TAG + state.exportCode()); return true; } catch { return false; } };

/** 开始携带：立即写进网址，之后每次存档都跟着更新，直到这个页面关掉 */
export function carry(state) {
  if (!on) { const l = document.querySelector('link[rel=manifest]'); if (l) l.href = l.href.replace('manifest.webmanifest', 'home.webmanifest'); } // 这份清单没写 start_url，图标才会记住当前网址
  if (!put(state)) return; if (on) return; on = true;
  const save = state.save; let t = 0; state.save = function () { const ok = save.call(this); if (Date.now() - t > 1500) { t = Date.now(); put(this); } return ok; }; // 限频：Safari 不许半分钟内改一百次网址
}
/** 启动时取出网址里带来的存档码（没有、或者是前两版的，都是 null），并把网址清干净 */
export function takeCarried() {
  if (!location.hash.startsWith(TAG)) return null; const c = location.hash.slice(TAG.length);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 沙箱里不许改 */ }
  return CODE.test(c) ? c : null;
}
