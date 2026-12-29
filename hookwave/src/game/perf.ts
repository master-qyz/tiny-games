// 自动画质：先调分辨率倍率，压不住再降一档；宽裕很久才慢慢加回来。手动选了画质就只调分辨率。
// 倍率只改数字，画布在下一帧画之前才真动（见 engine 的 stale）；换档要重编着色器、卡一下，所以先记在 want 里，等 quiet() 说合适才换。
import type { QualityLevel } from '../core/types';
import type { Engine } from '../render/engine';
const ORDER: QualityLevel[] = ['low', 'mid', 'high', 'ultra'], AUTO = 16.7;
/** 显卡名只问一次：每问一次都要新开一个 WebGL 上下文 */ let gpu: string | null = null;
const ask = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return 'software'; const d = g.getExtension('WEBGL_debug_renderer_info'), n = String(d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } };
/** 显卡报的名字，给设置里的读数用。苹果平板一律只报 Apple GPU */ export const gpuName = () => (gpu ??= ask());
export function guess(touch: boolean): QualityLevel {
  const n = (gpu ??= ask()); if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 'low'; if (/mali-[gt]?[0-6]\d\b|adreno.*[3-5]\d\d|powervr|intel.*(hd|uhd) graphics [2-6]/i.test(n)) return 'low'; if (/apple m\d|rtx|radeon (rx|pro)|geforce (gtx|rtx)|arc/i.test(n)) return touch ? 'mid' : 'high'; return 'mid';
}
/** 自动档最高爬到哪：旗舰显卡先从 high 起步，宽裕几分钟后趁开面板时升到 ultra，压不住照样自己退回来 */
export function crest(touch: boolean): QualityLevel { const n = (gpu ??= ask()), g = guess(touch); return !touch && g === 'high' && /rtx\s*(30[789]0|40[6-9]0|50[6-9]0|[a-z]?\d{4} ada)|apple m\d+ (pro|max|ultra)|radeon.*(6[89]\d0|7[789]\d0|90[67]0)/i.test(n) ? 'ultra' : g; }
export class Perf {
  private n = 0; private sum = 0; private sq = 0; private good = 0; private hold = 4; auto = true; onLevel: ((l: QualityLevel) => void) | null = null;
  /** 压不住的倍率，往回加时不碰它；隔 wait 秒才再试一次，每失败一次等得加倍 */ private cap = 9; private wait = 60; private left = 0; private rose = false;
  /** 系统锁住的帧距（低电量 30 帧之类），0 为没锁 */ private lock = 0; /** 探底：帧距又长又齐时猛降一次，帧距不动就不怪显卡 */ private probe: { ms: number; scale: number } | null = null; private again = 0;
  /** 本来该在的档，降下去之后宽裕了还要升回来 */ private top: QualityLevel; private climb = 180; private lifted = false; private want: QualityLevel | null = null;
  /** 此刻换档合不合适：0 不行（搏鱼、过场），1 只许降，2 升降都行（黑幕、面板、港里） */ quiet: () => 0 | 1 | 2 = () => 2;
  constructor(private e: Engine) { this.top = e.q.level; }
  /** 开局就是自动档：把上限放到这块显卡配得上的地方 */ aim(touch: boolean) { if (this.auto) this.top = crest(touch); }
  /** 换海、回前台之后先不评；fresh 为换了海，轻重都变了，压不住的倍率重新认 */
  rest(sec = 3, fresh = false) { this.hold = Math.max(this.hold, sec); this.n = this.sum = this.sq = 0; if (this.probe) { this.e.renderScale = this.probe.scale; this.probe = null; } if (fresh) { this.cap = 9; this.wait = 60; } }
  frame(ms: number) {
    this.swap(); const sec = ms / 1000; if (this.hold > 0) { this.hold -= sec; return; } if (ms > 250) return; this.left -= sec; this.again -= sec; this.n++; this.sum += ms; this.sq += ms * ms; if (this.sum < 1500) return;
    const avg = this.sum / this.n, even = this.sq / this.n - avg * avg < (avg * 0.08) ** 2; this.n = this.sum = this.sq = 0; this.judge(avg, even);
  }
  private judge(avg: number, even: boolean) {
    const p = this.probe; if (p) { this.probe = null; this.move(p.scale); if (avg > p.ms * 0.93) { this.lock = p.ms; this.good = 0; return; } avg = p.ms; } // 像素少了四分之三还是一样慢，是系统锁了帧：原样还回去
    if (avg < this.lock * 0.85) { this.lock = 0; return; } const s = this.e.renderScale, i = ORDER.indexOf(this.e.q.level), base = this.lock || AUTO;
    if (avg > base * 1.26) {
      this.good = 0; if (even && !this.rose && !this.lock && this.again <= 0) { this.again = 60; this.probe = { ms: avg, scale: s }; this.move(Math.max(0.3, s * 0.5)); return; }
      if (this.rose) this.wait = Math.min(600, this.wait * 2); this.cap = Math.min(this.cap, s); this.left = this.wait;
      if (s > 0.62) this.move(Math.max(0.6, s - (this.rose ? 0.05 : avg > 34 ? 0.2 : 0.1))); else { if (this.auto && i > 0) this.want = ORDER[i - 1]!; if (avg > 30 && s > 0.5) this.move(0.5); } this.rose = false;
    } else if (avg < base * 1.055) {
      this.good++; if (this.want && ORDER.indexOf(this.want) < i) this.want = null; if (s > 0.98) { if (this.auto && i < ORDER.indexOf(this.top) && this.good * 1.5 > this.climb) this.want = ORDER[i + 1]!; return; }
      if (this.good <= 6) return; const up = Math.min(1, s + 0.05); if (up > this.cap - 0.01) { if (this.left > 0) return; this.cap = 9; } this.rose = true; this.move(up); this.good = 3;
    } else this.good = Math.max(0, this.good - 1);
  }
  private move(v: number) { this.e.renderScale = v; this.hold = 0.6; }
  private swap() {
    const w = this.want; if (!w) return; const up = ORDER.indexOf(w) > ORDER.indexOf(this.e.q.level); if (this.quiet() < (up ? 2 : 1)) return;
    this.want = null; if (!up && this.lifted) this.climb = Math.min(3600, this.climb * 3); this.lifted = up; this.cap = 9; this.rose = false; this.good = 0; this.e.renderScale = 0.85; this.set(w);
  }
  set(l: QualityLevel) { if (this.e.q.level === l) return; this.e.setQuality(l); this.onLevel?.(l); this.rest(4); }
  /** 玩家在设置里改了画质 */
  choose(q: 'auto' | QualityLevel, touch: boolean) { this.auto = q === 'auto'; this.want = null; this.rest(1, true); const l = q === 'auto' ? guess(touch) : q; this.top = q === 'auto' ? crest(touch) : q; if (l !== this.e.q.level) { this.e.renderScale = 1; this.set(l); } }
}
