// 收线键：一个卷线轮。盘上黄线盘得多厚就是还剩多少线，浮漂摇把跟着线的长短转，轮沿里那道细弧是线上吃着多大劲。两套界面共用。
import { clamp } from '../src/core/math';
import { el } from './dom';

export class Reel {
  readonly e: HTMLElement; private wheel: HTMLElement; private ball: HTMLElement; private coil: HTMLElement; private pull: SVGElement; private cap: HTMLElement; private word: HTMLElement; private a = NaN; private l = -1; private k = -1;
  constructor(root: HTMLElement) {
    this.e = el(root, 'div', 'key', '<u class="dish"></u><s class="coil"></s><svg viewBox="0 0 160 160" aria-hidden="true"><circle class="pull" cx="80" cy="80" r="69" pathLength="100"/></svg><i class="wheel"><s class="bar"></s><s class="float"></s></i><b>收线</b><em></em>'); const q = <T extends Element>(s: string) => this.e.querySelector<T & HTMLElement>(s)!;
    this.wheel = q('.wheel'); this.ball = q('.float'); this.coil = q('.coil'); this.pull = q('.pull'); this.cap = q('em'); this.word = q('b'); this.turn(-0.78); this.left(1); this.load(0);
  }
  /** 键盘、手柄按哪个 */
  hint(t: string) { this.cap.textContent = t; }
  face(t: string) { if (this.word.textContent !== t) this.word.textContent = t; }
  /** 转到多少弧度。浮漂自己反着转回来，红的那半总朝上 */
  turn(rad: number) { const d = Math.round((rad * 180) / Math.PI); if (d === this.a) return; this.a = d; this.wheel.style.rotate = `${d}deg`; this.ball.style.rotate = `${-d}deg`; this.coil.style.rotate = `${d}deg`; }
  /** 盘上还剩几成线 0..1 */
  left(k: number) { const n = Math.round(clamp(k) * 40); if (n === this.l) return; this.l = n; this.coil.style.clipPath = `circle(${(33.5 + (16.5 * n) / 40).toFixed(1)}%)`; }
  /** 线上吃着几成劲 0..1 */
  load(k: number) { const n = Math.round(clamp(k) * 50) * 2; if (n === this.k) return; this.k = n; this.pull.style.strokeDasharray = `${n} 100`; this.pull.style.opacity = n ? '1' : '0'; }
}
