// 右手那一个大键：一个卷线轮。没饵在水里它是「甩竿」，有饵有鱼是「收线」，够得着是「提」。拇指多半盖着字，所以换样子全换在外沿：蓄力时轮沿走满一圈白；它没劲了，外头套一圈金；够得着可它还有劲，套一圈冰白；磨得对路，轮沿上走一圈紫的，满了就是「猛拽」。
// 盘上的线平时是冰蓝的，提了一定到手才变金；盘得多厚就是还剩多少线，轮沿里那道细弧是线上吃着多大劲。
// 跟真渔轮一样分两件，各转各的。摇把（连同身后的影子、轮沿外那圈光）照手摇得多快转：拇指拉多远就多快，线收不收得进来都不管；线盘照真的线速转：收进来一米转一圈半多，被拖出去、甩出去就倒着飞。它劲太大、手在摇线却往外滑，两件就反着走，盘沿一抖一抖。
// 手停了靠惯性再溜一小段。摇把跟着拇指往外伸，伸得越长抡得越疯；转快了轮沿外亮起一圈拖尾巴的光，快到头时甩出几点水光。光都是画好的图（art/whirl、fleck），每帧只转、只变亮，不重画。
import { clamp, damp, smooth } from '../src/core/math';
import { el } from './dom';

/** 线盘一秒最多转几圈：再快，屏幕一帧就跨过小半圈，看着反倒像停住、倒转 */
const TOP = 9.5, /** 收进来一米转几圈 */ GEAR = 1.7;
/** 摇把一秒转几圈，c 是手摇多快 0..1：只按着一秒一圈多，拉一半四圈多，拉满九圈（一帧五十来度，一秒三十帧也不会看着倒转）。慢的那头拉得开，每一档一眼分得出 */
export const hand = (c: number) => (c < 0.01 ? 0 : 0.9 * smooth(0, 0.06, c) + 8.1 * clamp(c) ** 1.3);
/** 线盘一秒转几圈，v 是每秒收进来几米，负的倒着转 */
export const drum = (v: number) => { const r = Math.abs(v); return r < 0.06 ? 0 : Math.sign(v) * TOP * (1 - Math.exp((-r * GEAR) / TOP)); };
/** 摇把一秒转 w 圈时，外头那圈光亮几成：慢收一点没有，三成起隐约看得见，六成明显，拉满全亮（线绷着时手会沉一点，拉满也只有六圈多，那会儿也得够亮） */
export const shine = (w: number) => 0.2 * smooth(2.1, 3.2, w) + 0.5 * smooth(3.2, 5.2, w) + 0.3 * smooth(4.9, 7.2, w);
/** 甩不甩水光：一秒几圈起、慢到几圈停 */ const FLING = [6, 5.4] as const;
/** 盘上拉成丝的线：一道道断开的弧，慢的时候看得出在转，快了糊成一片亮丝 */
const SILK = [[43, 30, 21, 9, 40], [48, 46, 14, 22, 18], [53, 18, 9, 52, 21], [58, 38, 26, 12, 24], [63, 24, 30, 34, 12]].map(([r, ...d], i) => `<circle cx="80" cy="80" r="${r}" pathLength="100" stroke-dasharray="${d.join(' ')}" stroke="${i & 1 ? '#2f93bf' : '#fff'}"/>`).join('');
/** 攒劲那一圈：六对短格，从拇指根那儿（四点半）往两边同时长，在左上角（十点半）合拢——拇指盖不住那儿 */
const SEG = Array.from({ length: 12 }, (_, i) => { const n = i >> 1, s = i & 1 ? 1 : -1, a = ((135 + s * (30 * n + 3.5)) * Math.PI) / 180, b = ((135 + s * (30 * n + 26.5)) * Math.PI) / 180, q = (t: number) => `${(80 + 79.5 * Math.cos(t)).toFixed(1)} ${(80 + 79.5 * Math.sin(t)).toFixed(1)}`; return `<path d="M${q(a)}A79.5 79.5 0 0 ${s > 0 ? 1 : 0} ${q(b)}"/>`; }).join('');
export class Reel {
  readonly e: HTMLElement; private wheel: HTMLElement; private ball: HTMLElement; private coil: HTMLElement; private pull: SVGElement; private arc: SVGElement; private cups: SVGElement; private segs: SVGElement[]; private b0 = -1; private cap: HTMLElement; private word: HTMLElement; private silk: HTMLElement; private trail: HTMLElement; private bar: HTMLElement; private whirl: HTMLElement; private ping: HTMLElement; /** 摇把一秒转几圈、转到哪（弧度） */ private w1 = 0; private at = -0.78; /** 每秒收进来几米（磨平过）；线盘一秒转几圈、转到哪；盘沿抖几成 */ private rate = 0; private w2 = 0; private at2 = 0; private jig = 0; private t = 0; /** 摇把伸出去几成；光亮几成；正甩着水光 */ private out = 0; private lit = 0; private fling = false; private s0 = -1; private t0 = ''; private e0 = -1; private f0 = -1; private g0 = -1; private j0 = ''; private a = NaN; private a2 = NaN; private l = -1; private k = -1; private w = -1; private o = -1;
  constructor(root: HTMLElement) {
    this.e = el(root, 'div', 'key', `<s class="halo"></s><u class="dish"></u><s class="coil"></s><svg class="silk" viewBox="0 0 160 160" aria-hidden="true">${SILK}</svg><s class="whirl"></s><svg class="rim" viewBox="0 0 160 160" aria-hidden="true"><circle class="pull" cx="80" cy="80" r="67" pathLength="100"/><circle class="track" cx="80" cy="80" r="75"/><circle class="arc" cx="80" cy="80" r="75" pathLength="100"/></svg><svg class="brew" viewBox="0 0 160 160" aria-hidden="true">${SEG}</svg><s class="fleck"></s><s class="fleck"></s><i class="wheel"><s class="trail"></s><s class="bar"></s><s class="float"><u></u></s></i><b>甩竿</b><em></em>`); const q = <T extends Element>(s: string) => this.e.querySelector<T & HTMLElement>(s)!;
    this.wheel = q('.wheel'); this.silk = q('.silk'); this.trail = q('.trail'); this.bar = q('.bar'); this.ball = q('.float'); this.coil = q('.coil'); this.pull = q('.pull'); this.arc = q('.arc'); this.cups = q('.brew'); this.segs = [...(this.cups.querySelectorAll?.<SVGElement>('path') ?? [])]; this.whirl = q('.whirl'); this.ping = q('.float u'); this.cap = q('em'); this.word = q('b'); this.turn(this.at); this.roll(0); this.reach(0); this.left(1); this.load(0); this.wind(0, 0);
  }
  /** 键盘、手柄按哪个 */
  hint(t: string) { this.cap.textContent = t; }
  /** 换字：弹一下，余光里也看得出键变了 */
  face(t: '甩竿' | '收线' | '提' | '猛拽' | '飞拽') { if (this.word.textContent === t) return; this.word.textContent = t; this.word.classList.toggle('one', t.length < 2); this.word.animate([{ scale: '.72' }, { scale: '1.08', offset: 0.6 }, { scale: '1' }], { duration: 190, easing: 'ease-out' }); }
  /** 每帧：v 每秒收进来几米（负的是在往外跑），c 手摇多快 0..1，slip 手在摇线却往外滑几成 0..1，dim 光让位几成（金光亮着时压到很淡）。起得快、停得慢；没人动它就慢慢溜停 */
  run(v: number, c: number, slip: number, dim: number, rdt: number) {
    this.rate = damp(this.rate, v, 18, rdt); const line = drum(this.rate); this.w2 = damp(this.w2, line, Math.abs(line) > Math.abs(this.w2) || line * this.w2 < 0 ? 15 : 3.4, rdt); if (!line && Math.abs(this.w2) < 0.04) this.w2 = 0; this.at2 += this.w2 * 6.2832 * rdt; this.roll(this.at2);
    const want = c < 0.01 ? Math.max(0, line) : hand(c); /* 手没在摇、线自己收回来（一竿子提上来、边开边收）：摇把跟着线盘走 */ this.w1 = damp(this.w1, want, want > this.w1 ? 18 : 6, rdt); if (!want && this.w1 < 0.04) this.w1 = 0; this.at += this.w1 * 6.2832 * rdt; this.turn(this.at); this.lit = damp(this.lit, shine(this.w1) * dim, 12, rdt); this.haze(dim);
    this.t += rdt; this.jig = damp(this.jig, slip, 14, rdt); const n = this.jig < 0.04 ? 0 : 0.35 + 1.5 * this.jig, j = n ? `${(n * Math.sin(this.t * 73)).toFixed(2)}% ${(n * 0.8 * Math.sin(this.t * 59 + 1)).toFixed(2)}%` : ''; if (j !== this.j0) { this.j0 = j; this.coil.style.translate = this.silk.style.translate = j; }
  }
  /** 蓄力时摇把领着轮沿那圈白走：k 走到几成，从正上头起 */
  aim(k: number, first: boolean, rdt: number) { if (first) this.from = -1.5708 + Math.ceil((this.at + 1.5708) / 6.2832 - 0.5) * 6.2832; this.w1 = this.w2 = this.rate = this.lit = 0; this.at = damp(this.at, this.from + k * 6.2832, 22, rdt); this.turn(this.at); this.haze(0); }
  private from = 0;
  /** 转得多快就糊成什么样：盘上的丝照线速、摇把身后的影子照手速，越快越浓；光圈跟着摇把往外伸的样子一起张开 */
  private haze(dim: number) {
    const v = Math.abs(this.w2), s = Math.round(Math.min(0.95, 0.3 * smooth(0.02, 0.5, v) + 0.65 * smooth(0.8, 5, v) + 0.35 * this.jig) * 20) / 20, f = Math.round(0.85 * smooth(1, 4.5, this.w1) * Math.max(dim, 0.2) * 20) / 20, g = Math.round(this.lit * 40) / 40; if (s !== this.s0) { this.s0 = s; this.silk.style.opacity = String(s); } if (f !== this.f0) { this.f0 = f; this.trail.style.opacity = String(f); } if (g !== this.g0) { this.g0 = g; this.whirl.style.opacity = String(g); }
    const t = this.out.toFixed(2); if (t !== this.t0) { this.t0 = t; this.trail.style.scale = (1 + 0.42 * this.out).toFixed(2); this.whirl.style.scale = (0.97 + 0.12 * this.out).toFixed(3); }
    const h = dim > 0.9 && this.w1 > FLING[this.fling ? 1 : 0]; if (h !== this.fling) { this.fling = h; this.e.toggleAttribute('data-fling', h); }
  }
  /** 摇把往外伸几成 0..1：拇指拉多远它就伸多远，松手缩回来 */
  reach(k: number, rdt = 1) {
    this.out = damp(this.out, k, k > this.out ? 20 : 11, rdt); const n = Math.round(this.out * 50); if (n === this.e0) return; const end = n >= 49, was = this.e0 >= 49; this.e0 = n; this.bar.style.scale = `${(1 + 0.0072 * n).toFixed(3)} 1`; this.ball.style.translate = `${(1.18 * n).toFixed(1)}% 0`; this.ball.style.scale = (1 + 0.0036 * n).toFixed(3); if (end === was) return;
    this.ball.classList.toggle('end', end); if (end) { this.ping.animate([{ opacity: 1, scale: '.7' }, { opacity: 0, scale: '2.1' }], { duration: 300, easing: 'ease-out' }); this.word.animate([{ scale: '.93' }, { scale: '1.1', offset: 0.4 }, { scale: '.93' }], { duration: 200, easing: 'ease-out' }); } // 拉到头：浮漂一顶、荡开一圈，箍上一道白
  }
  /** 摇把转到多少弧度。浮漂自己反着转回来，红的那半总朝上；光圈跟着它，看不见时不写 */
  private turn(rad: number) { const d = Math.round((rad * 1800) / Math.PI) / 10; if (d === this.a) return; this.a = d; this.wheel.style.rotate = `${d}deg`; this.ball.style.rotate = `${-d}deg`; if (this.lit > 0.01) this.whirl.style.rotate = `${d}deg`; }
  /** 线盘转到多少弧度 */
  private roll(rad: number) { const d = Math.round((rad * 1800) / Math.PI) / 10; if (d === this.a2) return; this.a2 = d; this.coil.style.rotate = this.silk.style.rotate = `${d}deg`; }
  /** 盘上还剩几成线 0..1 */
  left(k: number) { const n = Math.round(clamp(k) * 40); if (n === this.l) return; this.l = n; this.coil.style.clipPath = `circle(${(33.5 + (16.5 * n) / 40).toFixed(1)}%)`; this.silk.style.scale = (0.67 + (0.33 * n) / 40).toFixed(3); }
  /** 线上吃着几成劲 0..1 */
  load(k: number) { const n = Math.round(clamp(k) * 50) * 2; if (n === this.k) return; this.k = n; this.pull.style.strokeDasharray = `${n} 100`; this.pull.style.opacity = n ? '1' : '0'; }
  /** 猛拽的劲攒了几成：一对一对短格亮起来，刚亮的那对闪一下。0 就整圈收掉 */
  brew(k: number) { const n = k >= 1 ? 6 : k <= 0.001 ? -1 : Math.floor(k * 6); if (n === this.b0) return; const up = n > this.b0; this.b0 = n; this.cups.toggleAttribute('data-on', n >= 0); this.segs.forEach((e, i) => e.toggleAttribute('data-lit', i >> 1 < n)); if (up && n > 0) for (const i of [2 * n - 2, 2 * n - 1]) this.segs[i]!.animate([{ stroke: '#fff', strokeWidth: '11' }, { stroke: '#fff', strokeWidth: '9', offset: 0.35 }, {}], { duration: 320, easing: 'ease-out' }); }
  /** 甩竿蓄了几成 0..1，轮沿从顶上走满一圈；away 是拇指滑出去几成：越滑越淡，淡没了这一竿就不甩了 */
  wind(k: number, away: number) { const n = Math.round(clamp(k) * 100), o = Math.round((1 - 0.85 * clamp(away * 1.5 - 0.5)) * 20) / 20; if (n !== this.w) { this.w = n; this.arc.style.strokeDasharray = `${n} 100`; } if (o !== this.o) { this.o = o; this.arc.style.opacity = String(o); } }
}
