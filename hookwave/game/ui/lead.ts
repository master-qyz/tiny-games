// 摇杆上那只示范的拇指：从圈心推到圈边；要冲刺就再推出圈外一截，圈外头亮一道弧。真的手一按上去它就让开。
import { clamp, smooth } from '../../src/core/math';
import { img } from '../art';
import { el } from '../dom';
import type { Box } from '../hud';
import type { Teach } from '../story/types';

/** 一遍几秒 */ const LAP = 1.5;
export class Lead {
  private e: HTMLElement; private arc: HTMLElement; private knob: HTMLElement | null = null; private t = 0; private c = ''; private was = '';
  constructor(private root: HTMLElement) { this.arc = el(root, 'div', 'rush'); this.e = el(root, 'div', 'lead', img('i-thumb')); }
  frame(s: Teach['stick'], on: boolean, base: Readonly<Box>, rdt: number) {
    const l = s ? Math.hypot(s.x, s.y) : 0, key = on && l > 0.05 ? `${s!.x.toFixed(2)},${s!.y.toFixed(2)},${s!.dash}` : ''; if (key !== this.was) { this.was = key; this.t = 0; } this.knob ??= this.root.parentElement!.querySelector('#base i');
    if (!key) { if (this.c) { this.c = ''; this.e.className = this.arc.className = ''; if (this.knob) this.knob.style.translate = ''; } return; }
    this.t += rdt; const q = (this.t % LAP) / LAP, R = (base.x1 - base.x0) / 2, x = s!.x / l, y = -s!.y / l, far = s!.dash ? R * 1.42 : R * 0.72, k = smooth(0.14, 0.44, q) * (1 - smooth(0.8, 0.97, q)), d = far * k, cx = (base.x0 + base.x1) / 2, cy = (base.y0 + base.y1) / 2, o = Math.min(smooth(0, 0.1, q), 1 - smooth(0.9, 1, q));
    this.e.style.transform = `translate(${(cx + x * d).toFixed(1)}px,${(cy + y * d).toFixed(1)}px) scale(${q > 0.1 && q < 0.86 ? 0.94 : 1.04})`; this.e.style.opacity = o.toFixed(2); if (this.knob) this.knob.style.translate = `${(x * Math.min(d, R * 1.2)).toFixed(1)}px ${(y * Math.min(d, R * 1.2)).toFixed(1)}px`; /* 浮漂跟着一起走 */
    if (s!.dash) { this.arc.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) rotate(${((Math.atan2(y, x) * 180) / Math.PI + 90).toFixed(0)}deg) scale(${(R / 92).toFixed(3)})`; this.arc.style.opacity = clamp((d / R - 0.95) * 4).toFixed(2); } const c = s!.dash ? 'on dash' : 'on'; if (c !== this.c) { this.c = c; this.e.className = c; this.arc.className = s!.dash ? 'on' : ''; }
  }
}
