// 手柄在菜单里怎么走：十字键与左摇杆 → 方向键，A → 回车，B / Start → Esc，LB RB → Q E，X → KeyX，Y → KeyY，右摇杆滚动。
// 只翻译成键码交给 index.ts 的同一套键盘逻辑，面板作者不用管手柄。搏鱼与开船时的手柄由 game/input.ts 读，这里只负责报告「有人在用手柄」。
const MAP: Record<number, string> = { 0: 'Enter', 1: 'Escape', 2: 'KeyX', 3: 'KeyY', 4: 'KeyQ', 5: 'KeyE', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const FIRST = 0.34, NEXT = 0.1;
export class Pad {
  private was = new Set<string>(); private rep = 0;
  constructor(private key: (code: string, repeat: boolean) => void, private used: () => void, private scroll: (dy: number) => void) {}
  /** 每帧调用。active 为假时也要读：不然按 A 打开面板的那一下会在面板里再点一次 */
  poll(active: boolean, dt: number) {
    let g: Gamepad | null = null; try { g = navigator.getGamepads?.().find((x) => x?.connected) ?? null; } catch { /* 有些内嵌页面禁了手柄 */ } if (!g) return;
    const now = new Set<string>(); let any = false; g.buttons.forEach((b, i) => { if (!b.pressed) return; any = true; if (MAP[i]) now.add(MAP[i]!); });
    const [x = 0, y = 0, , ry = 0] = g.axes; if (Math.abs(x) > 0.55 || Math.abs(y) > 0.55) { any = true; now.add(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'ArrowRight' : 'ArrowLeft') : y > 0 ? 'ArrowDown' : 'ArrowUp'); }
    if (any) this.used(); if (active) {
      for (const c of now) if (!this.was.has(c)) { this.rep = FIRST; this.key(c, false); }
      const dir = [...now].find((c) => c.startsWith('Arrow') && this.was.has(c)); if (dir && (this.rep -= dt) <= 0) { this.rep = NEXT; this.key(dir, true); }
      if (Math.abs(ry) > 0.2) this.scroll(ry * 1100 * dt);
    }
    this.was = now;
  }
}
