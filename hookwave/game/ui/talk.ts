// 气泡和字幕。海上、街上都是这一套：跟着说话那人的头，上头、左边、右边、底下挑一处站，不挡手、不挡脸、不挡鱼。没人说的是字幕，在底下正中。
import { damp } from '../../src/core/math';
import { el } from '../dom';
import type { Box } from '../hud';
import type { Line } from '../story/types';

const clamp = (x: number, a: number, b: number) => (b < a ? (a + b) / 2 : x < a ? a : x > b ? b : x);
/** 站哪儿：上头、左上、右上、左边、右边、底下、上头再高一截（人挤在一块儿的时候，越过旁边的脑袋）。越靠前越先挑 */
const AT = [[0, -1], [-1, -0.9], [1, -0.9], [-1, 0], [1, 0], [0, 1], [0, -2]] as const;
export class Talk {
  private e: HTMLElement; private b: HTMLElement; private tail: HTMLElement; private cap: HTMLElement; private id = -1; private w = 0; private h = 0; private x = 0; private y = 0; private hx = 0; private hy = 0; private pick = -1; private flat = false; private snap = false; private c0 = ''; private cap0 = '';
  /** 一圈一圈要让开的：满了就不再收 */ private obs = Array.from({ length: 56 }, () => ({ x: 0, y: 0, r: 0 })); private n = 0;
  constructor(root: HTMLElement) { this.e = el(root, 'div', 'talk', '<b></b><i></i>'); this.b = this.e.firstElementChild as HTMLElement; this.tail = this.e.lastElementChild as HTMLElement; this.cap = el(root, 'p', 'cap'); }
  /** 每帧先清，再一处一处报 */ clear() { this.n = 0; }
  /** 换了一局：话的编号又从头数，别认错 */ reset() { this.id = -1; this.set('', ''); this.cut(); }
  /** 镜头硬切了：直接站到新地方，别从老地方滑过去 */ cut() { this.snap = true; this.pick = -1; }
  readonly shy = (x: number, y: number, r: number) => { const o = this.obs[this.n]; if (o) { this.n++; o.x = x; o.y = y; o.r = r; } };
  /** head 是说话那人的头在屏上哪儿，找不着他就当字幕；keep 是小脸、罐子、大键这些方块；S 安全区 */
  frame(l: Line | null, rdt: number, head: { x: number; y: number; /** 头有多大（半径，像素） */ r: number } | null, W: number, H: number, U: number, S: { t: number; r: number; b: number; l: number }, keep: readonly Readonly<Box>[], hot: boolean) {
    if (!l) { if (this.id >= 0) { this.id = -1; this.set('', ''); } return; } const fresh = l.id !== this.id, cap = fresh ? !l.by || !head : this.flat; if (fresh) { this.id = l.id; this.pick = -1; this.flat = cap; (cap ? this.cap : this.b).textContent = l.text; }
    const out = l.t > l.life - 0.16; if (cap) { this.set('', out ? '' : 'on'); return; }
    if (!head) return; if (fresh) { this.set('', ''); this.e.style.maxWidth = ''; this.w = this.e.offsetWidth / 2; this.h = this.e.offsetHeight / 2; }
    const { w, h } = this, m = 10 * U + 4, hx = clamp(head.x, S.l + 16, W - S.r - 16), hy = clamp(head.y, S.t + 16, H - S.b - 16), gap = 24 * U + 6 + head.r; if (!fresh && !this.snap && Math.hypot(hx - this.hx, hy - this.hy) > 24) { this.x += this.hx - hx; this.y += this.hy - hy; } /* 镜头一跳：气泡留在原处慢慢挪过去 */ this.hx = hx; this.hy = hy;
    let best = 1e9, bx = hx, by = hy, bi = 0; for (let i = 0; i < AT.length; i++) {
      const [ax, ay] = AT[i]!, ox = ax * (w + gap), oy = ay > 0 ? h + head.r + 60 * U : ay < -1.5 ? -h * 2.3 - gap : ay < -0.5 ? -h - gap * (ax ? 0.9 : 1) : -h * 0.3, x = clamp(hx + ox, S.l + w + m, W - S.r - w - m), y = clamp(hy + oy, S.t + h + m, H - S.b - h - m); let c = i * 8 + (i === this.pick ? -34 : 0) + Math.hypot(x - hx - ox, y - hy - oy) * 1.1; if (Math.abs(x - hx) < w + 8 && y + h > hy - head.r - 4 && y - h < hy + head.r + 4) c += 260; // 压着自己的脸
      for (let j = 0; j < this.n; j++) { const o = this.obs[j]!, g = Math.hypot(Math.max(0, Math.abs(x - o.x) - w), Math.max(0, Math.abs(y - o.y) - h)) - o.r; if (g < 0) c -= g * 4; }
      for (const k of keep) { const dx = Math.min(x + w + 6, k.x1) - Math.max(x - w - 6, k.x0), dy = Math.min(y + h + 6, k.y1) - Math.max(y - h - 6, k.y0); if (dx > 0 && dy > 0) c += 500 + Math.min(dx, dy) * 4; } if (c < best) { best = c; bx = x; by = y; bi = i; }
    }
    this.pick = bi; const tx = bx - hx, ty = by - hy; if (fresh || this.snap) { this.x = tx; this.y = ty; this.snap = false; } else { this.x = damp(this.x, tx, 7, rdt); this.y = damp(this.y, ty, 7, rdt); } this.e.style.transform = `translate(${(hx + this.x - w).toFixed(1)}px,${(hy + this.y - h).toFixed(1)}px)`;
    // 小尾巴指着他的头；人不在画面里就指着他那边
    const dx = -this.x, dy = -this.y, side = Math.abs(dx) / w > Math.abs(dy) / h; this.tail.style.transform = `translate(${(side ? Math.sign(dx) * w : clamp(dx, -w + 18, w - 18)).toFixed(0)}px,${(side ? clamp(dy, -h + 13, h - 13) : Math.sign(dy) * h).toFixed(0)}px) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(0)}deg)`; this.set(`on${hot ? ' hot' : ''}${out ? ' out' : ''}`, '');
  }
  private set(c: string, cap: string) { if (c !== this.c0) { this.c0 = c; this.e.className = c; } if (cap !== this.cap0) { this.cap0 = cap; this.cap.className = cap; } }
}
