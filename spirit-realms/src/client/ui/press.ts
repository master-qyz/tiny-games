/**
 * 按住类按钮（触屏）。松手一律在窗口层面收：按钮常常会在按住期间消失（采集物采尽，提示就撤了），
 * 只在按钮自己身上听的话就永远等不到松手，游戏会以为一直按着。
 * set 的第二个参数是引发它的事件（失焦引起的松手没有）；move 收同一根手指的挪动。
 */
export function holdProps(set: (down: boolean, e?: Event) => void, move?: (e: PointerEvent) => void): Record<string, any> {
  return {
    onContextMenu: (e: Event) => e.preventDefault(),
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault(); e.stopPropagation(); const el = e.currentTarget as HTMLElement, id = e.pointerId; try { el.setPointerCapture(id); } catch { /* 指针已抬起 */ } el.classList.add('down'); set(true, e);
      const end = (q?: Event) => { window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); window.removeEventListener('pointermove', mv, true); window.removeEventListener('blur', off); el.removeEventListener('touchend', lift); el.removeEventListener('touchcancel', lift); el.classList.remove('down'); set(false, q); };
      const up = (q: PointerEvent) => { if (q.pointerId === id) end(q); }, mv = (q: PointerEvent) => { if (q.pointerId === id) move?.(q); }, lift = (q: TouchEvent) => { if (!q.targetTouches.length) end(q); }, off = () => end();
      window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true); if (move) window.addEventListener('pointermove', mv, true); window.addEventListener('blur', off); el.addEventListener('touchend', lift); el.addEventListener('touchcancel', lift);   // 元素被移出文档后，触摸事件仍只派给它自己
    },
  };
}
/** 键群里点一下的键：键群不让浏览器合成点击（data-raw），所以自己认；手指挪开了再松就不算 */
export const tapProps = (f: () => void) => {
  let x = 0, y = 0; return holdProps((d, e) => { const p = e as PointerEvent | undefined; if (d) { x = p!.clientX; y = p!.clientY; } else if (p?.type === 'pointerup' ? Math.hypot(p.clientX - x, p.clientY - y) < 30 : p?.type === 'touchend') f(); });
};
