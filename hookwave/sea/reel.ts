// 右手那一个大键：一个卷线轮。没饵在水里它是「甩竿」，有饵有鱼是「收线」，够得着是「提」。拇指多半盖着字，所以换样子全换在外沿：蓄力时轮沿走满一圈白；它没劲了，外头套一圈金；够得着可它还有劲，套一圈冰白。
// 盘上的线平时是冰蓝的，提了一定到手才变金；盘得多厚就是还剩多少线，浮漂摇把跟着线的长短转，轮沿里那道细弧是线上吃着多大劲。
import { clamp } from '../src/core/math';
import { el } from './dom';

export class Reel {
  readonly e: HTMLElement; private wheel: HTMLElement; private ball: HTMLElement; private coil: HTMLElement; private pull: SVGElement; private arc: SVGElement; private cap: HTMLElement; private word: HTMLElement; private a = NaN; private l = -1; private k = -1; private w = -1; private o = -1;
  constructor(root: HTMLElement) {
    this.e = el(root, 'div', 'key', '<s class="halo"></s><u class="dish"></u><s class="coil"></s><svg viewBox="0 0 160 160" aria-hidden="true"><circle class="pull" cx="80" cy="80" r="67" pathLength="100"/><circle class="track" cx="80" cy="80" r="75"/><circle class="arc" cx="80" cy="80" r="75" pathLength="100"/></svg><i class="wheel"><s class="bar"></s><s class="float"></s></i><b>甩竿</b><em></em>'); const q = <T extends Element>(s: string) => this.e.querySelector<T & HTMLElement>(s)!;
    this.wheel = q('.wheel'); this.ball = q('.float'); this.coil = q('.coil'); this.pull = q('.pull'); this.arc = q('.arc'); this.cap = q('em'); this.word = q('b'); this.turn(-0.78); this.left(1); this.load(0); this.wind(0, 0);
  }
  /** 键盘、手柄按哪个 */
  hint(t: string) { this.cap.textContent = t; }
  /** 换字：弹一下，余光里也看得出键变了 */
  face(t: '甩竿' | '收线' | '提') { if (this.word.textContent === t) return; this.word.textContent = t; this.word.classList.toggle('one', t.length < 2); this.word.animate([{ scale: '.72' }, { scale: '1.08', offset: 0.6 }, { scale: '1' }], { duration: 190, easing: 'ease-out' }); }
  /** 转到多少弧度。浮漂自己反着转回来，红的那半总朝上 */
  turn(rad: number) { const d = Math.round((rad * 180) / Math.PI); if (d === this.a) return; this.a = d; this.wheel.style.rotate = `${d}deg`; this.ball.style.rotate = `${-d}deg`; this.coil.style.rotate = `${d}deg`; }
  /** 盘上还剩几成线 0..1 */
  left(k: number) { const n = Math.round(clamp(k) * 40); if (n === this.l) return; this.l = n; this.coil.style.clipPath = `circle(${(33.5 + (16.5 * n) / 40).toFixed(1)}%)`; }
  /** 线上吃着几成劲 0..1 */
  load(k: number) { const n = Math.round(clamp(k) * 50) * 2; if (n === this.k) return; this.k = n; this.pull.style.strokeDasharray = `${n} 100`; this.pull.style.opacity = n ? '1' : '0'; }
  /** 甩竿蓄了几成 0..1，轮沿从顶上走满一圈；away 是拇指滑出去几成：越滑越淡，淡没了这一竿就不甩了 */
  wind(k: number, away: number) { const n = Math.round(clamp(k) * 100), o = Math.round((1 - 0.85 * clamp(away * 1.5 - 0.5)) * 20) / 20; if (n !== this.w) { this.w = n; this.arc.style.strokeDasharray = `${n} 100`; } if (o !== this.o) { this.o = o; this.arc.style.opacity = String(o); } }
}
