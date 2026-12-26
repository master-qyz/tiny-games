// 自动画质：先调分辨率倍率，压不住再降一档；宽裕很久才慢慢加回来。手动选了画质就只调分辨率。
import type { QualityLevel } from '../core/types';
import type { Engine } from '../render/engine';
const ORDER: QualityLevel[] = ['low', 'mid', 'high', 'ultra'];
export function guess(touch: boolean): QualityLevel {
  try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return 'low'; const d = g.getExtension('WEBGL_debug_renderer_info'), n = String(d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 'low'; if (/mali-[gt]?[0-6]\d\b|adreno.*[3-5]\d\d|powervr|intel.*(hd|uhd) graphics [2-6]/i.test(n)) return 'low'; if (/apple m\d|rtx|radeon (rx|pro)|geforce (gtx|rtx)|arc/i.test(n)) return touch ? 'mid' : 'high'; return 'mid'; } catch { return 'mid'; }
}
export class Perf {
  private n = 0; private sum = 0; private worst = 0; private good = 0; private hold = 4; auto = true; ms = 16; onLevel: ((l: QualityLevel) => void) | null = null;
  constructor(private e: Engine) {}
  /** 换海、开面板之后先不评 */
  rest(sec = 3) { this.hold = Math.max(this.hold, sec); this.n = this.sum = this.worst = 0; }
  frame(ms: number) {
    if (this.hold > 0) { this.hold -= ms / 1000; return; } if (ms > 250) return; this.n++; this.sum += ms; this.worst = Math.max(this.worst, ms); if (this.sum < 1500) return;
    const avg = (this.ms = this.sum / this.n), e = this.e; this.n = this.sum = this.worst = 0; const i = ORDER.indexOf(e.q.level);
    if (avg > 21) { this.good = 0; const step = avg > 34 ? 0.2 : 0.1; if (e.renderScale > 0.62) { e.renderScale = Math.max(0.6, e.renderScale - step); this.hold = 0.6; } else if (this.auto && i > 0) { this.set(ORDER[i - 1]!); e.renderScale = 0.85; } else if (avg > 30 && e.renderScale > 0.5) e.renderScale = 0.5; }
    else if (avg < 17.6) { this.good++; if (this.good > 6 && e.renderScale < 1) { e.renderScale = Math.min(1, e.renderScale + 0.05); this.good = 3; } } else this.good = Math.max(0, this.good - 1);
  }
  set(l: QualityLevel) { if (this.e.q.level === l) return; this.e.setQuality(l); this.onLevel?.(l); this.rest(4); }
}
