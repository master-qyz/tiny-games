/**
 * 按住类按钮（触屏）。松手一律在窗口层面收：按钮常常会在按住期间消失（采集物采尽，提示就撤了），
 * 只在按钮自己身上听的话就永远等不到松手，游戏会以为一直按着。
 */
export function holdProps(set: (down: boolean) => void): Record<string, any> {
  return {
    onContextMenu: (e: Event) => e.preventDefault(),
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault(); e.stopPropagation(); const el = e.currentTarget as HTMLElement, id = e.pointerId; try { el.setPointerCapture(id); } catch { /* 指针已抬起 */ } el.classList.add('down'); set(true);
      const end = () => { window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); window.removeEventListener('blur', end); el.removeEventListener('touchend', lift); el.removeEventListener('touchcancel', lift); el.classList.remove('down'); set(false); };
      const up = (q: PointerEvent) => { if (q.pointerId === id) end(); }, lift = (q: TouchEvent) => { if (!q.targetTouches.length) end(); };
      window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true); window.addEventListener('blur', end); el.addEventListener('touchend', lift); el.addEventListener('touchcancel', lift);   // 元素被移出文档后，触摸事件仍只派给它自己
    },
  };
}
