/** 按住期间按钮可能重绘甚至消失（采集物采尽）。按指针和实体键接管旧手势，松手在窗口收。 */
const fingers = new Map<number, () => void>(), keys = new WeakMap<HTMLElement, () => void>();
export const cancelHold = (el: HTMLElement) => keys.get(el)?.();
export const released = (e?: Event) => e?.type === 'pointerup' || e?.type === 'touchend';
export function holdProps(set: (down: boolean, e?: Event) => void, move?: (e: PointerEvent) => void): Record<string, any> {
  return {
    onContextMenu: (e: Event) => e.preventDefault(),
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); const el = e.currentTarget as HTMLElement, id = e.pointerId;
      fingers.get(id)?.(); cancelHold(el);
      const end = (q?: Event) => {
        if (fingers.get(id) !== off) return;
        fingers.delete(id); keys.delete(el);
        window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); window.removeEventListener('pointermove', mv, true); window.removeEventListener('blur', off); window.removeEventListener('pagehide', off);
        el.removeEventListener('lostpointercapture', up); el.removeEventListener('touchend', lift); el.removeEventListener('touchcancel', lift);
        el.classList.remove('down'); set(false, q);
      };
      const up = (q: PointerEvent) => { if (q.pointerId === id) end(q); }, mv = (q: PointerEvent) => { if (q.pointerId === id) move?.(q); }, lift = (q: TouchEvent) => { if (!q.targetTouches.length) end(q); }, off = () => end();
      fingers.set(id, off); keys.set(el, off);
      window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true); if (move) window.addEventListener('pointermove', mv, true); window.addEventListener('blur', off); window.addEventListener('pagehide', off);
      el.addEventListener('lostpointercapture', up); el.addEventListener('touchend', lift); el.addEventListener('touchcancel', lift);
      try { el.setPointerCapture(id); } catch { /* 指针已抬起 */ } el.classList.add('down'); set(true, e);
    },
  };
}
/** 键群里点一下的键：键群不让浏览器合成点击（data-raw），所以自己认；手指挪开了再松就不算 */
export const tapProps = (f: () => void) => {
  let x = 0, y = 0; return holdProps((d, e) => { const p = e as PointerEvent | undefined; if (d) { x = p!.clientX; y = p!.clientY; } else if (p?.type === 'pointerup' ? Math.hypot(p.clientX - x, p.clientY - y) < 30 : p?.type === 'touchend') f(); });
};
