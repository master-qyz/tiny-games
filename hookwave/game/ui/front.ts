// 盖在最上头的几样：打开时的头一屏、游戏名落下来、收尾那张牌、黑下去和白闪、转手机时整个停住。
import { clamp } from '../../src/core/math';
import { logo } from '../art';
import { btn, el } from '../dom';

/** 从头再来要清存档，先问一句 */
const FRESH = (first: string) => `<div class="fresh">${first}<p>存的都清掉，从小时候重新来？</p>${btn('从头来', 'c')}${btn('算了')}</div>`;
const wire = (e: HTMLElement, yes: () => void) => { const q = e.querySelector('.fresh')!, [a, b, c] = q.querySelectorAll('button'), sure = (v: boolean) => { q.classList.toggle('sure', v); e.classList.toggle('ask', v); }; a!.onclick = (o) => { o.stopPropagation(); sure(true); }; b!.onclick = (o) => { o.stopPropagation(); sure(false); yes(); }; c!.onclick = (o) => { o.stopPropagation(); sure(false); }; return sure; };

/** 头一屏：海已经在动，就盖一句话。点了才出声、才开始——没人碰过，浏览器不许响 */
export class Start {
  readonly e: HTMLElement; private sure: (v: boolean) => void;
  constructor(root: HTMLElement, go: () => void, fresh: () => void) { this.e = el(root, 'div', 'start', `<b>点一下，出海</b>${FRESH(btn('从头再来'))}`); this.e.dataset.ui = ''; this.sure = wire(this.e, fresh); this.e.onclick = (o) => { if (!(o.target as Element).closest('.fresh')) go(); }; }
  /** saved：存着东西的才问要不要从头来 */ show(on: boolean, saved = false) { this.e.classList.toggle('on', on); this.e.classList.toggle('saved', saved); this.sure(false); }
}
/** 收尾牌。两个出口：接着在湾里随便钓、从头再来 */
export class End {
  private e: HTMLElement; private on = false; private done = false; private sure: (v: boolean) => void;
  constructor(root: HTMLElement, stay: () => void, fresh: () => void) { this.e = el(root, 'div', 'end', `<section><h2>这一版先到这儿</h2>${btn('接着在湾里随便钓', 'y')}${FRESH(btn('从头再来'))}</section>`); this.e.dataset.ui = ''; this.sure = wire(this.e, () => { this.shut(); fresh(); }); this.e.querySelector<HTMLElement>('.btn.y')!.onclick = () => { this.shut(); stay(); }; }
  private shut() { this.done = true; this.e.className = ''; }
  show(on: boolean) { if (on === this.on) return; this.on = on; this.done = false; this.sure(false); this.e.className = on ? 'on' : ''; } get open() { return this.on && !this.done; }
}
/** 游戏名：从天上掉下来，砸到海面上压扁一点再弹回来。矢量图里带着编号，整页只许有一份，用的时候才放上去 */
export class Title {
  private e: HTMLElement; private k = -1; constructor(root: HTMLElement) { this.e = el(root, 'div', 'title'); }
  show(k: number) {
    if (k === this.k) return; if (k <= 0) { this.k = k; this.e.innerHTML = ''; this.e.className = ''; return; } if (this.k <= 0) { this.e.innerHTML = logo(); this.e.className = 'on'; } this.k = k;
    const f = clamp(k / 0.62), fall = (1 - f * f) * -115, t = clamp((k - 0.62) / 0.38), q = Math.sin(t * Math.PI * 2) * (1 - t); this.e.style.transform = `translateY(${fall.toFixed(2)}vh) scale(${(1 + 0.1 * q).toFixed(3)},${(1 - 0.14 * q).toFixed(3)})`;
  }
}
/** 黑下去、白闪 */
export class Veil {
  private e: HTMLElement; private a = 0; private w = 0; constructor(root: HTMLElement) { this.e = el(root, 'div', 'veil2'); }
  show(fade: number, flash: number) { const w = Math.round(clamp(flash) * 100) / 100, a = Math.round(clamp(Math.max(fade, flash)) * 100) / 100; if (a === this.a && w === this.w) return; this.a = a; this.w = w; const s = this.e.style; s.visibility = a ? 'visible' : 'hidden'; s.opacity = String(a); s.background = w >= fade && w > 0 ? '#fff' : '#031127'; }
}
/** 半路转手机：横竖一换就整个停住，尺寸稳住 0.6 秒才接着走。停着的时候不许算松手 */
export class Turn {
  on = false; private tall = innerHeight > innerWidth; private at = 0; private e: HTMLElement; private c = false;
  constructor(root: HTMLElement, private ms = 600) { this.e = el(root, 'div', 'turn', '转好就接着走'); const f = () => { const t = innerHeight > innerWidth; if (t !== this.tall) { this.tall = t; this.on = true; } if (this.on) this.at = performance.now(); }; addEventListener('resize', f); addEventListener('orientationchange', f); }
  tick() { if (this.on && performance.now() - this.at > this.ms) this.on = false; if (this.on !== this.c) { this.c = this.on; this.e.className = this.on ? 'on' : ''; } return this.on; }
}
