// 右手那一个大键：一个卷线轮。没饵在水里它是「甩竿」，有饵有鱼是「收线」，够得着是「提」。拇指多半盖着字，所以换样子全换在外沿：蓄力时轮沿走满一圈白；它没劲了，外头套一圈金；够得着可它还有劲，套一圈冰白。
// 盘上的线平时是冰蓝的，提了一定到手才变金；盘得多厚就是还剩多少线，轮沿里那道细弧是线上吃着多大劲。
// 轮子照真的线速转：收进来一米转一圈半多，被拖出去、甩出去就倒着飞；停手了靠惯性再溜一小段。转快了盘上的线拉成丝、浮漂摇把拖出一道影子。拇指往外拉，摇把就跟着往外伸：伸得越长，抡得越疯。
import { clamp, damp, smooth } from '../src/core/math';
import { el } from './dom';

/** 一秒最多转几圈：再快，屏幕一帧就跨过小半圈，看着反倒像停住、倒转 */
const TOP = 9.5, /** 收进来一米转几圈 */ GEAR = 1.7;
/** 盘上拉成丝的线：一道道断开的弧，慢的时候看得出在转，快了糊成一片亮丝 */
const SILK = [[43, 30, 21, 9, 40], [48, 46, 14, 22, 18], [53, 18, 9, 52, 21], [58, 38, 26, 12, 24], [63, 24, 30, 34, 12]].map(([r, ...d], i) => `<circle cx="80" cy="80" r="${r}" pathLength="100" stroke-dasharray="${d.join(' ')}" stroke="${i & 1 ? '#2f93bf' : '#fff'}"/>`).join('');
export class Reel {
  readonly e: HTMLElement; private wheel: HTMLElement; private ball: HTMLElement; private coil: HTMLElement; private pull: SVGElement; private arc: SVGElement; private cap: HTMLElement; private word: HTMLElement; private silk: HTMLElement; private trail: HTMLElement; private bar: HTMLElement; /** 每秒收进来几米（磨平过）；这会儿一秒转几圈、已经转到哪（弧度）；摇把伸出去几成 */ private rate = 0; private w1 = 0; private at = -0.78; private out = 0; private s0 = -1; private t0 = ''; private e0 = -1; private f0 = -1; private a = NaN; private l = -1; private k = -1; private w = -1; private o = -1;
  constructor(root: HTMLElement) {
    this.e = el(root, 'div', 'key', `<s class="halo"></s><u class="dish"></u><s class="coil"></s><svg class="silk" viewBox="0 0 160 160" aria-hidden="true">${SILK}</svg><svg class="rim" viewBox="0 0 160 160" aria-hidden="true"><circle class="pull" cx="80" cy="80" r="67" pathLength="100"/><circle class="track" cx="80" cy="80" r="75"/><circle class="arc" cx="80" cy="80" r="75" pathLength="100"/></svg><i class="wheel"><s class="trail"></s><s class="bar"></s><s class="float"></s></i><b>甩竿</b><em></em>`); const q = <T extends Element>(s: string) => this.e.querySelector<T & HTMLElement>(s)!;
    this.wheel = q('.wheel'); this.silk = q('.silk'); this.trail = q('.trail'); this.bar = q('.bar'); this.ball = q('.float'); this.coil = q('.coil'); this.pull = q('.pull'); this.arc = q('.arc'); this.cap = q('em'); this.word = q('b'); this.turn(this.at); this.reach(0); this.left(1); this.load(0); this.wind(0, 0);
  }
  /** 键盘、手柄按哪个 */
  hint(t: string) { this.cap.textContent = t; }
  /** 换字：弹一下，余光里也看得出键变了 */
  face(t: '甩竿' | '收线' | '提') { if (this.word.textContent === t) return; this.word.textContent = t; this.word.classList.toggle('one', t.length < 2); this.word.animate([{ scale: '.72' }, { scale: '1.08', offset: 0.6 }, { scale: '1' }], { duration: 190, easing: 'ease-out' }); }
  /** 照线速转：v 每秒收进来几米，负的是在往外跑。起得快、停得慢；没人动它就慢慢溜停 */
  run(v: number, rdt: number) {
    this.rate = damp(this.rate, v, 18, rdt); const r = Math.abs(this.rate), want = r < 0.06 ? 0 : Math.sign(this.rate) * TOP * (1 - Math.exp((-r * GEAR) / TOP)); this.w1 = damp(this.w1, want, Math.abs(want) > Math.abs(this.w1) || want * this.w1 < 0 ? 15 : 3.4, rdt); if (!want && Math.abs(this.w1) < 0.04) this.w1 = 0; this.at += this.w1 * 6.2832 * rdt; this.turn(this.at); this.haze();
  }
  /** 蓄力时摇把领着轮沿那圈白走：k 走到几成，从正上头起 */
  aim(k: number, first: boolean, rdt: number) { if (first) this.from = -1.5708 + Math.ceil((this.at + 1.5708) / 6.2832 - 0.5) * 6.2832; this.w1 = this.rate = 0; this.at = damp(this.at, this.from + k * 6.2832, 22, rdt); this.turn(this.at); this.haze(); }
  private from = 0;
  /** 转得多快就糊成什么样：盘上的丝越来越亮，摇把身后拖的影子越来越浓；倒着转，影子也换到另一边 */
  private haze() {
    const w = Math.abs(this.w1), s = Math.round((0.3 * smooth(0.02, 0.5, w) + 0.65 * smooth(0.8, 5, w)) * 20) / 20, f = Math.round(0.9 * smooth(1, 5.5, w) * 20) / 20; if (s !== this.s0) { this.s0 = s; this.silk.style.opacity = String(s); } if (f !== this.f0) { this.f0 = f; this.trail.style.opacity = String(f); }
    const k = (1 + 0.42 * this.out).toFixed(2), t = this.w1 < 0 ? `${k} -${k}` : k; if (t !== this.t0) { this.t0 = t; this.trail.style.scale = t; }
  }
  /** 摇把往外伸几成 0..1：拇指拉多远它就伸多远，松手缩回来 */
  reach(k: number, rdt = 1) { this.out = damp(this.out, k, k > this.out ? 20 : 11, rdt); const n = Math.round(this.out * 50); if (n === this.e0) return; this.e0 = n; this.bar.style.scale = `${(1 + 0.0072 * n).toFixed(3)} 1`; this.ball.style.translate = `${(1.18 * n).toFixed(1)}% 0`; }
  /** 转到多少弧度。浮漂自己反着转回来，红的那半总朝上 */
  private turn(rad: number) { const d = Math.round((rad * 1800) / Math.PI) / 10; if (d === this.a) return; this.a = d; this.wheel.style.rotate = this.silk.style.rotate = `${d}deg`; this.ball.style.rotate = `${-d}deg`; this.coil.style.rotate = `${d}deg`; }
  /** 盘上还剩几成线 0..1 */
  left(k: number) { const n = Math.round(clamp(k) * 40); if (n === this.l) return; this.l = n; this.coil.style.clipPath = `circle(${(33.5 + (16.5 * n) / 40).toFixed(1)}%)`; this.silk.style.scale = (0.67 + (0.33 * n) / 40).toFixed(3); }
  /** 线上吃着几成劲 0..1 */
  load(k: number) { const n = Math.round(clamp(k) * 50) * 2; if (n === this.k) return; this.k = n; this.pull.style.strokeDasharray = `${n} 100`; this.pull.style.opacity = n ? '1' : '0'; }
  /** 甩竿蓄了几成 0..1，轮沿从顶上走满一圈；away 是拇指滑出去几成：越滑越淡，淡没了这一竿就不甩了 */
  wind(k: number, away: number) { const n = Math.round(clamp(k) * 100), o = Math.round((1 - 0.85 * clamp(away * 1.5 - 0.5)) * 20) / 20; if (n !== this.w) { this.w = n; this.arc.style.strokeDasharray = `${n} 100`; } if (o !== this.o) { this.o = o; this.arc.style.opacity = String(o); } }
}
