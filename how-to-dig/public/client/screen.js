// 全屏，以及不让浏览器把整个页面放大（触控板双指捏合、Ctrl+滚轮）：一放大，四周的画面和按钮就跑到屏幕外面去了
export function createScreen({ change }) {
  const el = document.documentElement, vv = window.visualViewport, zoomed = () => !!vv && vv.scale > 1.02;
  const s = { can: !!(document.fullscreenEnabled && el.requestFullscreen), get on() { return !!document.fullscreenElement; }, leaving: false };

  s.toggle = async () => {
    if (!s.can) return;
    try {
      if (s.on) { s.leaving = true; await document.exitFullscreen(); return; }
      await el.requestFullscreen({ navigationUI: 'hide' });
      await navigator.keyboard?.lock?.(['Escape']);   // Chrome：短按 Esc 只开菜单，长按才退出全屏。别的浏览器没有这个，按 Esc 会直接退出
    } catch { s.leaving = false; /* 浏览器不让就算了 */ }
  };
  document.addEventListener('fullscreenchange', () => { if (!s.on) { navigator.keyboard?.unlock?.(); setTimeout(() => { s.leaving = false; }, 500); } change(s); });
  addEventListener('keydown', (e) => {
    if (!s.can || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code !== 'F11' && (e.code !== 'KeyO' || e.target.matches?.('input:not([type=range]),textarea'))) return;
    e.preventDefault(); s.toggle();
  }, true);

  // 触控板捏合在浏览器里就是带 ctrlKey 的滚轮。已经放大了的（刷新也不会复原）要留着缩回去的路
  addEventListener('wheel', (e) => { if (e.ctrlKey && !(zoomed() && e.deltaY > 0)) e.preventDefault(); }, { passive: false, capture: true });
  for (const n of ['gesturestart', 'gesturechange']) addEventListener(n, (e) => { if (!(zoomed() && e.scale < 1)) e.preventDefault(); }, { passive: false, capture: true });   // Safari

  const tip = document.createElement('div'); tip.className = 'zoomtip'; tip.hidden = true;
  tip.textContent = matchMedia('(pointer: coarse)').matches ? '画面被放大了，双指捏一下缩回去' : `画面被浏览器放大了，按 ${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} + 0 复原`;
  document.body.append(tip);
  const paint = () => { tip.hidden = !zoomed(); if (!tip.hidden) tip.style.transform = `translate(${vv.offsetLeft + vv.width / 2}px,${vv.offsetTop}px) scale(${1 / vv.scale}) translate(-50%,1rem)`; };
  if (vv) { vv.addEventListener('resize', paint); vv.addEventListener('scroll', paint); paint(); }
  change(s);
  return s;
}
