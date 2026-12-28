// 防页面被放大 + 全屏。不依赖游戏里的任何东西，可以整个文件拷到别的游戏用。
//
//   const screen = createScreen({ stage, onchange, onleave })
//   stage     游戏的最外层元素，要求 position: fixed; inset: 0
//   onchange  全屏状态变了（刷新按钮图标）
//   onleave   不是点我们的按钮、而是被 Esc / 系统退出了全屏（可用来自动暂停）
//
// 为什么会“突然放大而且回不去”：iPad / iPhone 上的浏览器（Chrome 也是 WebKit 内核）不理会 viewport 里的
// user-scalable=no。两个拇指同时按在屏幕上就是一次捏合，快速连点就是一次双击放大，点进小字号输入框也会放大；
// 而游戏又设了 touch-action: none，玩家想捏回去也捏不动。所以这里三层都做：
//   1. 拦：多指、双击、手势事件、Ctrl+滚轮（触控板捏合）一律不让浏览器处理
//   2. 补：万一还是被放大了，给 stage 套一个反向变换，画面看起来和没放大一样，按钮照常能点
//   3. 还原：手指都离开后改写一次 viewport，让浏览器自己回到 1 倍
// 坐标换算：stage 被反向缩放时，clientX 与 stage 内的 css 像素不再 1:1，用 boxOf(el) / pointOf(e) 取 stage 内坐标。
// 约定：给只听 pointer 事件的元素（摇杆、动作键）加 data-raw，浏览器就完全不插手；canvas 默认如此。

const TEXT = 'textarea,select,input:not([type=range]):not([type=checkbox]):not([type=radio])';
const now = () => performance.now();
let STAGE = null;
const frame = () => { const g = STAGE.getBoundingClientRect(); return { x: g.left, y: g.top, q: STAGE.offsetWidth / g.width || 1 }; };
/** 指针事件 → stage 内坐标 */
export function pointOf(e) { const f = frame(); return { x: (e.clientX - f.x) * f.q, y: (e.clientY - f.y) * f.q }; }
/** 元素在 stage 内的位置，代替 getBoundingClientRect */
export function boxOf(el) { const f = frame(), r = el.getBoundingClientRect(), left = (r.left - f.x) * f.q, top = (r.top - f.y) * f.q, width = r.width * f.q, height = r.height * f.q; return { left, top, width, height, right: left + width, bottom: top + height }; }

export function createScreen({ stage, onchange = () => {}, onleave = () => {} }) {
  STAGE = stage;
  const doc = document, root = doc.documentElement, vv = globalThis.visualViewport, stop = { passive: false, capture: true };
  const kill = (e) => { if (e.cancelable) e.preventDefault(); };

  // ---------- 1. 拦 ----------
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, kill, stop); // WebKit 专有
  addEventListener('wheel', (e) => { if (e.ctrlKey) kill(e); }, stop); // 触控板捏合、Ctrl+滚轮
  addEventListener('dblclick', kill, stop);
  addEventListener('touchstart', (e) => { if (e.touches.length > 1 || e.target.closest?.('canvas,[data-raw]')) kill(e); }, stop);
  addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) kill(e); }, stop);

  // 双击：第二下拦掉浏览器的默认处理，再自己补一个 click，按钮连点不受影响
  const made = new WeakMap(), click = (el) => { made.set(el, now()); el.click(); };
  const last = { t: -1e9, x: 0, y: 0 }, start = { x: 0, y: 0, el: null };
  addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; Object.assign(start, { x: t.clientX, y: t.clientY, el: e.target }); }, { passive: true, capture: true });
  addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], tap = Math.hypot(t.clientX - start.x, t.clientY - start.y) < 12, twice = now() - last.t < 420 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 60;
    Object.assign(last, { t: now(), x: t.clientX, y: t.clientY });
    if (!twice || !tap || !e.cancelable || e.target.closest?.(TEXT + ',input')) return;
    e.preventDefault();
    const el = start.el === e.target && e.target.isConnected ? e.target : null, b = el?.closest('button,a,label') || el;
    if (b && now() - (made.get(b) || -1e9) > 80) click(b);
  }, stop);

  // 多指：已有一根手指按着时，浏览器不给第二根手指合成 click，这里补上
  const down = new Map(); // pointerId → 按下时的按钮（没有则为 null）
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; if (e.isPrimary) down.clear(); down.set(e.pointerId, e.target.closest?.('button:not([data-raw])')); }, true);
  addEventListener('pointercancel', (e) => down.delete(e.pointerId), true);
  addEventListener('pointerup', (e) => {
    const b = down.get(e.pointerId); down.delete(e.pointerId);
    if (b && (!e.isPrimary || down.size) && b.contains(doc.elementFromPoint(e.clientX, e.clientY))) click(b);
  }, true);
  addEventListener('click', (e) => { const b = e.isTrusted && e.target.closest?.('button'); if (b && now() - (made.get(b) || -1e9) < 600) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // 个别浏览器随后又补发的点击

  // ---------- 2. 补 ----------
  let k = 1, tried = false;
  const typing = () => !!doc.activeElement?.matches?.(TEXT);
  const fit = () => {
    const z = vv ? vv.scale : 1, on = z > 1.01 && !typing();
    if (on) { stage.style.transformOrigin = '0 0'; stage.style.transform = `translate(${vv.offsetLeft}px,${vv.offsetTop}px) scale(${1 / z})`; } else if (k !== 1) stage.style.transform = '';
    k = on ? z : 1; if (!on) tried = false;
    if (z <= 1.01 && !typing() && (root.scrollTop || root.scrollLeft || doc.body.scrollTop)) scrollTo(0, 0); // 软键盘收起后页面可能停在被推上去的位置
  };
  // ---------- 3. 还原 ----------
  const meta = doc.querySelector('meta[name=viewport]'), base = meta?.content || '';
  const restore = () => {
    if (k === 1 || tried || !meta) return; tried = true;
    meta.content = base.replace(/,?\s*(maximum|minimum)-scale=[\d.]+/g, '') + ', minimum-scale=1, maximum-scale=1.001';
    setTimeout(() => { meta.content = base; fit(); }, 120);
  };
  if (vv) for (const n of ['resize', 'scroll']) vv.addEventListener(n, fit);
  for (const n of ['orientationchange', 'pageshow', 'focusout', 'resize']) addEventListener(n, () => setTimeout(fit, 60));
  addEventListener('touchend', (e) => { if (!e.touches.length) setTimeout(restore, 80); }, { passive: true });
  fit();

  // ---------- 全屏 ----------
  const req = root.requestFullscreen || root.webkitRequestFullscreen, quit = doc.exitFullscreen || doc.webkitExitFullscreen;
  const cur = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  const app = () => !!navigator.standalone || ['fullscreen', 'standalone'].some((m) => matchMedia(`(display-mode: ${m})`).matches); // 从主屏幕图标打开的，本来就没有浏览器边框
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let ours = false;
  const s = {
    /**
     * 能不能用浏览器的全屏。iPad 明明支持也不用：系统在全屏上挂了“单指下滑就退出”的手势，跑在网页之外，
     * preventDefault 和 touch-action 都拦不住，拉摇杆、往下拖一定会误退。那边改走“添加到主屏幕”。
     */
    can: !ios && !!(req && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled)),
    get on() { return cur(); },
    /** 已经是主屏幕应用，不需要全屏按钮 */
    get app() { return app() && !cur(); },
    /** 被嵌在别的网页里（全屏权限由外层决定） */
    embedded: globalThis.top !== globalThis,
    ios, ipad: ios && !/iPhone|iPod/.test(navigator.userAgent),
    /** 必须在点击 / 按键回调里调用。返回是否成功 */
    async toggle() {
      if (!s.can) return false;
      try {
        if (cur()) { ours = true; await quit.call(doc); return true; }
        await req.call(root, { navigationUI: 'hide' });
        navigator.keyboard?.lock?.(['Escape'])?.catch?.(() => {}); // 桌面 Chrome：短按 Esc 留给游戏，长按才退出全屏
        return true;
      } catch { ours = false; return false; }
    },
    /** 页面当前被放大的倍数（1 = 正常） */
    get zoom() { return k; },
  };
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(n, () => {
    if (!cur()) { navigator.keyboard?.unlock?.(); if (!ours) onleave(); ours = false; }
    onchange(s); setTimeout(fit, 60);
  });
  return s;
}
