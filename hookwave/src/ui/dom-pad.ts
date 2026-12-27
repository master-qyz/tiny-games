// 菜单里的手柄。方向、A、B / Start、LB RB 由 game/input.ts 翻成键盘事件，和真键盘走同一条路；这里只补它不管的三样：
// X → KeyX，Y → KeyY，右摇杆滚动；并报告「有人在用手柄」，让键帽换成手柄的样子。
// 方向与 A 千万别在这里再翻一遍，否则按一下走两格。
const MAP: Record<number, string> = { 2: 'KeyX', 3: 'KeyY' };
export class Pad {
  private was = new Set<string>();
  constructor(private key: (code: string, repeat: boolean) => void, private used: () => void, private scroll: (dy: number) => void) {}
  /** 每帧调用。active 为假时也要读：不然按着键打开面板的那一下会在面板里再算一次 */
  poll(active: boolean, dt: number) {
    let g: Gamepad | null = null; try { g = navigator.getGamepads?.().find((x) => x?.connected) ?? null; } catch { /* 有些内嵌页面禁了手柄 */ } if (!g) return;
    const now = new Set<string>(); let any = false; g.buttons.forEach((b, i) => { if (!b.pressed) return; any = true; if (MAP[i]) now.add(MAP[i]!); });
    const [x = 0, y = 0, , ry = 0] = g.axes; if (Math.max(Math.abs(x), Math.abs(y), Math.abs(ry)) > 0.55) any = true;
    if (any) this.used(); if (active) { for (const c of now) if (!this.was.has(c)) this.key(c, false); if (Math.abs(ry) > 0.2) this.scroll(ry * 1100 * dt); }
    this.was = now;
  }
}
