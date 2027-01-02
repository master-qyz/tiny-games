// 右上角的贝币罐，底下挂一只正在攒的小牌子。数字一格一格追上去，每追一格叮一下；钱从秤那边一枚一枚飞过来。
import { el } from '../dom';
import type { Show } from '../story/types';
import { GOAL, SHELL } from './icons';

export class Purse {
  readonly e: HTMLElement; private n: HTMLElement; private jar: HTMLElement; private u: HTMLElement; private fly: HTMLElement[] = []; private next = 0; private have = 0; private shown = -1; private what = ''; private acc = 0; private hold = 0; private on = false; private can = false;
  /** 数字每跳一格：声音那头叮一下，k 是追到了几成 */ onTick: ((k: number) => void) | null = null;
  constructor(root: HTMLElement) { this.e = el(root, 'div', 'purse', `<div>${SHELL}<b>0</b></div><u><i></i><b></b></u>`); this.jar = this.e.firstElementChild as HTMLElement; this.n = this.jar.querySelector('b')!; this.u = this.e.querySelector('u')!; for (let i = 0; i < 10; i++) { const s = el(root, 's', '', SHELL); s.className = 'bei'; this.fly.push(s); } }
  /** 露不露、挂哪块牌子；变了就回真。hide：收获牌挂着，先让开 */
  show(p: Show['purse'], coins: number, hide: boolean): boolean {
    if (this.shown < 0) this.put(coins); this.have = coins; const on = p.on && !hide, g = p.goal, w = g ? g.what + g.price : ''; let moved = false;
    if (on !== this.on) { this.on = on; this.e.classList.toggle('on', on); moved = true; if (!on) this.put(coins); }
    if (w !== this.what) { this.what = w; moved = true; this.u.classList.toggle('on', !!g); if (g) { this.u.firstElementChild!.innerHTML = GOAL[g.what]; this.u.lastElementChild!.textContent = String(g.price); } }
    const can = !!g && this.shown >= g.price; if (can !== this.can) { this.can = can; this.u.classList.toggle('can', can); } return moved;
  }
  /** 换了一局：数字直接到位，不慢慢数 */ reset() { this.shown = -1; }
  /** 换了个要攒的：小牌子蹦一下 */ nod() { this.u.animate([{ scale: '.3', opacity: 0 }, { scale: '1.2', opacity: 1, offset: 0.6 }, { scale: '1' }], { duration: 380, easing: 'ease-out' }); }
  private put(n: number) { this.shown = n; this.n.textContent = String(n); this.acc = 0; }
  /** 从屏上这一点飞 n 枚过来，最多画六枚；头一枚到了数字才开始涨 */
  pour(x: number, y: number, n: number) {
    if (!this.on) return; const r = this.jar.getBoundingClientRect(), tx = r.left + r.height * 0.5, ty = r.top + r.height * 0.5, k = Math.min(6, Math.max(2, Math.round(n / 9))); this.hold = Math.max(this.hold, 0.34);
    for (let i = 0; i < k; i++) { const e = this.fly[this.next++ % this.fly.length]!, j = ((i * 37) % 7) - 3, mx = (x + tx) / 2 + j * 9, my = Math.min(y, ty) - 30 - ((i * 23) % 40); e.animate([{ transform: `translate(${x + j * 7}px,${y}px) scale(.6)`, opacity: 0 }, { transform: `translate(${x + j * 11}px,${y - 34 - ((i * 13) % 20)}px) scale(1.1)`, opacity: 1, offset: 0.25 }, { transform: `translate(${mx}px,${my}px) rotate(${j * 30}deg)`, opacity: 1, offset: 0.62 }, { transform: `translate(${tx}px,${ty}px) scale(.7)`, opacity: 1 }], { duration: 520, delay: i * 70, easing: 'ease-in-out' }); }
  }
  tick(dt: number) {
    if (this.shown === this.have || !this.on) return; if (this.hold > 0) { this.hold -= dt; return; } const gap = this.have - this.shown, rate = Math.max(30, Math.abs(gap) * 3); this.acc += rate * dt; const k = Math.floor(this.acc); if (!k) return; this.acc -= k;
    this.shown += Math.sign(gap) * Math.min(k, Math.abs(gap)); this.n.textContent = String(this.shown); if (gap > 0) { this.jar.animate([{ scale: '1.09' }, { scale: '1' }], { duration: 150 }); this.onTick?.(this.shown / Math.max(1, this.have)); }
  }
}
