// 键盘空间导航：在 [data-f] 元素之间按方向走到最近的一个。面板、对话选项、标题菜单、确认框共用。
import { cls } from './dom';
export const DIRS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
export const OK_KEYS = new Set(['Enter', 'Space', 'NumpadEnter', 'KeyF', 'KeyJ']), BACK_KEYS = new Set(['Escape', 'Backspace', 'KeyK']);
export class Nav {
  cur: HTMLElement | null = null;
  constructor(public root: HTMLElement, private onMove?: () => void) {}
  /** 面板里滑出浮层时只在浮层里走，不然方向键会钻到它背后去 */ list(): HTMLElement[] { return Array.from((this.root.querySelector('.sh-pop') ?? this.root).querySelectorAll<HTMLElement>('[data-f]')).filter((e) => !e.hasAttribute('disabled') && e.offsetParent !== null); }
  set(e: HTMLElement | null, scroll = true) {
    if (this.cur && this.cur !== e) cls(this.cur, 'foc', false);
    this.cur = e; if (!e) return; cls(e, 'foc', true); if (scroll) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  /** 内容重绘后找回焦点：优先 data-f 同名的元素，其次原位置最近的，再次第一个 */
  fix(prefer?: HTMLElement | null) {
    if (prefer) return this.set(prefer); if (this.cur?.isConnected && this.cur.offsetParent) return;
    const l = this.list(), id = this.cur?.dataset.f; this.set((id && id !== '' && l.find((e) => e.dataset.f === id)) || l.find((e) => e.hasAttribute('data-first')) || l[0] || null, false);
  }
  key(code: string): boolean {
    const d = DIRS[code];
    if (d) { this.fix(); const n = this.near(d); if (n) { this.set(n); this.onMove?.(); } return true; }
    if (OK_KEYS.has(code)) { this.fix(); this.cur?.click(); return true; }
    return false;
  }
  private near([dx, dy]: [number, number]): HTMLElement | null {
    const c = this.cur; if (!c) return null; const a = c.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, bs = Infinity;
    for (const e of this.list()) {
      if (e === c) continue; const b = e.getBoundingClientRect();
      // 主方向取边到边的距离，副方向取区间不重叠的部分：同一行、同一列优先
      const main = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom, cen = dx ? (b.left + b.width / 2 - ax) * dx : (b.top + b.height / 2 - ay) * dy;
      const off = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), mid = dx ? Math.abs(b.top + b.height / 2 - ay) : Math.abs(b.left + b.width / 2 - ax);
      // 同一排里高矮不齐的不算上下；真叠在一起的（整屏高的大卡压着页脚的钮）要算，不然永远走不过去
      if (cen <= 2 || (off > 0 && main < -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.6)) continue;
      const s = Math.max(0, main) + off * 4 + mid * 0.3; if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
}
