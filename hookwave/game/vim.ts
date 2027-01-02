// 鱼头上那道体力：平时不动，只在挨了一下（受击、猛拽、飞天一拽、磨空了）的那一刻掉一截，跟特效同一帧。
// 掉的那截先亮着停一停，再慢慢缩过来（延迟扣血）。这儿只管数，画在 hud.ts。
import { clamp, lerp } from '../src/core/math';
/** 掉的那截亮着停几秒、几秒缩完、缩完血条再留几秒；磨空时还剩几成（留个头，不是死了）；刚出过招的这几秒里，受击没有特效，血条也不跟着掉，攒到下一下 */
export const VIM = { hold: 0.26, shrink: 0.5, rest: 0.4, floor: 0.1, hush: 0.6 };
export class Vim {
  /** 血条这会儿到几成；后头那截亮的到几成；还得露着几秒；没鱼为 -1 */ k = -1; ghost = 1; stay = 0;
  private from = 1; private t = 9; private id = -1; private quiet = 0; private out = false;
  /** 累到几成（0..1，1 是没劲了）→ 血条剩几成 */ static of(tired: number) { return 1 - (1 - VIM.floor) * clamp(tired); }
  /** 换了条鱼、没鱼了 */ clear() { this.k = -1; this.ghost = 1; this.stay = 0; this.t = 9; this.id = -1; this.quiet = 0; this.out = false; }
  /** 盯着这条鱼；头一回盯上是满的 */ watch(id: number) { if (id === this.id) return; this.clear(); this.id = id; this.k = this.from = 1; }
  /** 挨了一下。move：自己的招式，随后那半秒的受击都归它。回：真掉了没有 */
  cut(tired: number, move = false): boolean {
    if (this.k < 0 || this.out || (this.quiet > 0 && !move)) return false; if (move) this.quiet = VIM.hush; const k = Vim.of(tired); if (k > this.k - 0.002) return false;
    this.from = Math.max(this.ghost, this.k); this.ghost = this.from; this.k = k; this.t = -VIM.hold; this.stay = VIM.hold + VIM.shrink + VIM.rest; return true;
  }
  /** 这一段磨空了：掉到底，缩完就收起来，下一段从满的重新来 */ empty() { if (this.k >= 0 && !this.out) { this.quiet = 0; this.cut(1, true); this.out = true; } }
  step(dt: number) { this.quiet -= dt; if (this.stay > 0 && (this.stay -= dt) <= 0 && this.out) { this.k = this.ghost = this.from = 1; this.out = false; } this.t += dt; const u = clamp(this.t / VIM.shrink); this.ghost = this.t >= VIM.shrink ? this.k : lerp(this.from, this.k, u * u * (3 - 2 * u)); }
}
