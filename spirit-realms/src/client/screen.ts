/**
 * 全屏 + 防页面被放大。机制取自同仓库的《金库快搬》（vault-rush/src/core/screen.js），按本游戏改了几处。
 *
 * 为什么会“突然放大而且回不去”：iPad / iPhone 上的浏览器（Chrome 也是 WebKit 内核）不理会 viewport 里的 user-scalable=no。
 * 两个拇指同时按在屏幕上就是一次捏合，快速连点就是一次双击放大，点进小字号输入框也会放大；而游戏又设了 touch-action:none，玩家想捏回去也捏不动。三层都做：
 *   1. 拦：多指、双击、手势事件、Ctrl+滚轮（触控板捏合）一律不让浏览器处理
 *   2. 补：万一还是被放大了，给 stage 套一个反向变换，画面看着和没放大一样；指针事件的坐标同时换算成 stage 内坐标，游戏里照常用 clientX
 *   3. 还原：手指都离开后改写一次 viewport，让浏览器自己回到 1 倍
 * 约定：只听 pointer 事件的元素（摇杆、技能键、舆图）加 data-raw，浏览器就完全不插手；主画布 #gl 默认如此。界面里的小画布不算在内，它们可能在按钮里。
 */
const TEXT = 'textarea,select,input:not([type=range]):not([type=checkbox]):not([type=radio])', RAW = '#gl,[data-raw]';
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> };
type FsNav = Navigator & { standalone?: boolean; keyboard?: { lock?(k: string[]): Promise<void>; unlock?(): void } };
export interface Screen {
  /** 能不能用浏览器的全屏 */ readonly can: boolean;
  /** 正处于我们请求的全屏 */ readonly on: boolean;
  /** 已经没有浏览器边框（主屏幕图标打开，或玩家自己按了 F11），不需要全屏按钮 */ readonly app: boolean;
  /** 被嵌在别的网页里（全屏权限由外层决定） */ readonly embedded: boolean; readonly ios: boolean; readonly ipad: boolean;
  /** 页面当前被放大的倍数（1 = 正常） */ readonly zoom: number;
  /** 切换全屏。必须在点击 / 按键回调里调用；返回是否成功 */ toggle(): Promise<boolean>;
}
/** 主屏幕图标打开的：iPhone / iPad 用 standalone，安卓用 fullscreen。电脑上装成应用的窗口仍有边框，不算 */
const phone = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mode = (m: string) => matchMedia(`(display-mode: ${m})`);
export const fromHome = () => !!(navigator as FsNav).standalone || (phone() && (mode('standalone').matches || mode('fullscreen').matches));

export function createScreen({ stage, onchange, onleave }: { stage: HTMLElement; /** 全屏状态变了 */ onchange: (s: Screen) => void; /** 不是点我们的按钮、而是被 Esc / 系统退出了全屏 */ onleave: () => void }): Screen {
  const doc = document as FsDoc, nav = navigator as FsNav, root = doc.documentElement as HTMLElement & { webkitRequestFullscreen?: HTMLElement['requestFullscreen'] }, vv = globalThis.visualViewport, stop = { passive: false, capture: true }, now = () => performance.now();
  const kill = (e: Event) => { if (e.cancelable) e.preventDefault(); }, at = (t: EventTarget | null, q: string) => (t as Element | null)?.closest?.<HTMLElement>(q) ?? null;

  const typing = () => !!doc.activeElement?.matches?.(TEXT);
  // ───── 1. 拦 ─────
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) window.addEventListener(n, kill, stop);   // WebKit 专有
  window.addEventListener('wheel', e => { if (e.ctrlKey) kill(e); }, stop);   // 触控板捏合、Ctrl+滚轮
  window.addEventListener('touchstart', e => { const raw = at(e.target, RAW); if (raw && typing()) (doc.activeElement as HTMLElement).blur(); if (e.touches.length > 1 || raw) kill(e); }, stop);   // 拦下之后点画面不再让输入框失焦，得自己收起键盘
  window.addEventListener('touchmove', e => { const k = (e as TouchEvent & { scale?: number }).scale; if (e.touches.length > 1 || (k && k !== 1)) kill(e); }, stop);

  // 双击：第二下拦掉浏览器的默认处理，再自己补 click 与 dblclick，按钮连点、双击物品都不受影响
  const made = new WeakMap<HTMLElement, number>(), click = (el: HTMLElement) => { made.set(el, now()); el.click(); };
  const last = { t: -1e9, x: 0, y: 0, el: null as EventTarget | null }, start = { x: 0, y: 0, el: null as EventTarget | null };
  window.addEventListener('touchstart', e => { const t = e.changedTouches[0]; Object.assign(start, { x: t.clientX, y: t.clientY, el: e.target }); }, { passive: true, capture: true });
  window.addEventListener('touchend', e => {
    const t = e.changedTouches[0], tap = Math.hypot(t.clientX - start.x, t.clientY - start.y) < 12, twice = now() - last.t < 420 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 60, same = last.el === e.target;
    Object.assign(last, { t: now(), x: t.clientX, y: t.clientY, el: e.target });
    if (!twice || !tap || !e.cancelable || at(e.target, TEXT + ',input,' + RAW)) return;
    e.preventDefault(); const el = start.el === e.target && (e.target as Element).isConnected ? e.target as HTMLElement : null, b = el && (at(el, 'button,a,label') ?? el);
    if (b && now() - (made.get(b) ?? -1e9) > 80) { click(b); if (same && b.isConnected) b.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY })); }
  }, stop);

  // 多指：已有一根手指按着时（多半在推摇杆），浏览器不给第二根手指合成 click，这里补上
  const down = new Map<number, HTMLElement | null>();   // pointerId → 按下时的按钮（没有则为 null）
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; if (e.isPrimary) down.clear(); const b = at(e.target, 'button,[data-tap]'); if (b) made.delete(b); /* 重新按下的是新的一次，不能当成上回补发的点击吞掉 */ down.set(e.pointerId, b && !at(b, RAW) ? b : null); }, true);
  window.addEventListener('pointercancel', e => down.delete(e.pointerId), true);
  window.addEventListener('pointerup', e => { const b = down.get(e.pointerId); down.delete(e.pointerId); if (b && (!e.isPrimary || down.size) && b.contains(doc.elementFromPoint(e.clientX, e.clientY))) click(b); }, true);
  window.addEventListener('click', e => { const b = e.isTrusted ? at(e.target, 'button,[data-tap]') : null; if (b && now() - (made.get(b) ?? -1e9) < 600) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // 个别浏览器随后又补发的点击

  // ───── 2. 补 ─────
  let k = 1, tried = false;
  const fit = () => {
    const z = vv ? vv.scale : 1, on = z > 1.01 && !typing();
    if (on) { stage.style.transformOrigin = '0 0'; stage.style.transform = `translate(${vv!.offsetLeft}px,${vv!.offsetTop}px) scale(${1 / z})`; } else if (k !== 1) stage.style.transform = '';
    k = on ? z : 1; if (!on) tried = false;
    if (z <= 1.01 && !typing() && (root.scrollTop || root.scrollLeft || doc.body.scrollTop)) scrollTo(0, 0);   // 软键盘收起后页面可能停在被推上去的位置
  };
  const local = (e: PointerEvent) => { if (k === 1 || !vv) return; const x = (e.clientX - vv.offsetLeft) * k, y = (e.clientY - vv.offsetTop) * k; Object.defineProperties(e, { clientX: { value: x }, clientY: { value: y } }); };
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) window.addEventListener(n, local, true);   // 须排在上面补点击的监听之后：那边要用屏幕坐标找元素
  // ───── 3. 还原 ─────
  const meta = doc.querySelector<HTMLMetaElement>('meta[name=viewport]'), base = meta?.content ?? '';
  const restore = () => { if (k === 1 || tried || !meta) return; tried = true; meta.content = base.replace(/,?\s*(maximum|minimum)-scale=[\d.]+/g, '') + ', minimum-scale=1, maximum-scale=1.001'; setTimeout(() => { meta.content = base; fit(); }, 120); };
  if (vv) for (const n of ['resize', 'scroll']) vv.addEventListener(n, fit);
  for (const n of ['orientationchange', 'pageshow', 'resize']) window.addEventListener(n, () => setTimeout(fit, 60)); window.addEventListener('focusout', () => setTimeout(() => { fit(); restore(); }, 60));   // 输入框引起的放大：键盘收起时一并还原
  window.addEventListener('touchend', e => { if (!e.touches.length) setTimeout(restore, 80); }, { passive: true }); fit();

  // ───── 全屏 ─────
  const req = root.requestFullscreen ?? root.webkitRequestFullscreen, quit = doc.exitFullscreen ?? doc.webkitExitFullscreen, cur = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement), ios = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1); let ours = false;
  const s: Screen = {
    // iPad 明明支持也不用：系统在全屏上挂了“单指下滑就退出”的手势，跑在网页之外，preventDefault 和 touch-action 都拦不住，拉摇杆、往下拖镜头一定会误退。那边改走“添加到主屏幕”
    can: !ios && !!req && !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled), get on() { return cur(); }, get app() { return !cur() && (fromHome() || mode('fullscreen').matches); }, embedded: globalThis.top !== globalThis.self, ios, ipad: ios && !/iPhone|iPod/.test(nav.userAgent), get zoom() { return k; },
    async toggle() {
      if (!s.can) return false;
      try {
        if (cur()) { ours = true; await quit!.call(doc); return true; }
        await req!.call(root, { navigationUI: 'hide' }); void nav.keyboard?.lock?.(['Escape'])?.catch?.(() => {}); return true;   // 桌面 Chrome：短按 Esc 留给游戏，长按才退出全屏
      } catch { ours = false; return false; }
    },
  };
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(n, () => { if (!cur()) { nav.keyboard?.unlock?.(); if (!ours) onleave(); ours = false; } onchange(s); setTimeout(fit, 60); });
  mode('fullscreen').addEventListener?.('change', () => onchange(s)); return s;
}
