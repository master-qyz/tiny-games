// 手柄：只认浏览器的“标准映射”。每帧由 input.js 读一次；没插过手柄时一行都不跑
import { PAD } from '../data/tune/input.js';

export const STD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const N = 16, { in: IN, out: OUT, trig: TRIG } = PAD;

/** Chromium 的 id 形如 "Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)" */
export const kindOf = (id) => (/28de|steam deck/i.test(id) ? 'deck' : /054c|dualsense|dualshock|playstation/i.test(id) ? 'ps' : /045e|xbox/i.test(id) ? 'xbox' : /wireless controller/i.test(id) ? 'ps' : globalThis.desktop?.deck ? 'deck' : 'xbox');

export class Pad {
  on = false; kind = 'xbox'; x = 0; y = 0; lx = 0; ly = 0; lt = 0; rt = 0; active = false; // y、ly 已翻成“上为正”
  now = new Uint8Array(N); was = new Uint8Array(N); gp = -1;
  /** ongone：正用着的那只拔掉了；onodd：插上一只认不出来的（一次打开只说一回） */
  constructor({ ongone, onodd } = {}) {
    this.ongone = ongone;
    addEventListener('gamepadconnected', (e) => { this.any = true; if (e.gamepad && e.gamepad.mapping !== 'standard' && !this._odd) { this._odd = true; onodd?.(); } });
    addEventListener('gamepaddisconnected', (e) => { if (this.on && (!e.gamepad || e.gamepad.index === this.gp)) { this._clear(); ongone?.(); } });
  }
  _clear() { this.on = this.active = false; this.gp = -1; this.now.fill(0); this.x = this.y = this.lx = this.ly = this.lt = this.rt = 0; }
  /** 没插过手柄时直接返回，不调 getGamepads（它每次都新建数组） */
  poll() {
    if (!this.any) return this;
    let g = null; for (const p of navigator.getGamepads()) if (p?.connected && p.mapping === 'standard' && (!g || p.timestamp > g.timestamp)) g = p; // 插着两只时听最近动过的那只
    this.was.set(this.now); if (!g) { if (this.on) { this._clear(); this.ongone?.(); } return this; }
    if (!this.on || g.id !== this.id) { this.on = true; this.id = g.id; this.kind = kindOf(g.id); }
    this.gp = g.index;
    let any = false; for (let i = 0; i < N; i++) { const b = g.buttons[i]; this.now[i] = (i === 6 || i === 7 ? b?.value > TRIG : b?.pressed) ? 1 : 0; if (this.now[i] && !this.was[i]) any = true; }
    this.lt = g.buttons[6]?.value || 0; this.rt = g.buttons[7]?.value || 0;
    this._stick(g.axes[0] || 0, g.axes[1] || 0, 'x', 'y'); this._stick(g.axes[2] || 0, g.axes[3] || 0, 'lx', 'ly');
    this.active = any || Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.lx) + Math.abs(this.ly) > .5; // 摇杆自己漂一点不算“在用手柄”
    return this;
  }
  /** 圆形死区：斜着推不会先卡在一根轴上 */
  _stick(ax, ay, kx, ky) { const l = Math.hypot(ax, ay), k = l < IN ? 0 : Math.min(1, (l - IN) / (OUT - IN)) / l; this[kx] = ax * k; this[ky] = -ay * k; }
  hit(i) { return !!(this.now[i] && !this.was[i]); }
  up(i) { return !!(!this.now[i] && this.was[i]); }
  /** 马达在哪只手柄上（震动用）；没有就是 null */
  motor() { return (this.on && navigator.getGamepads()[this.gp]?.vibrationActuator) || null; }
}
