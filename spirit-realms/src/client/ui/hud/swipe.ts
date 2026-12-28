/**
 * 攻击键上的滑动（触屏）：按下不动就出手；往上滑是跳，滑住不放等于按住跳（滑翔靠它）；往左滑是闪。
 * 手指收回中心附近便可再来一次，不必抬手；收回后停住则接着普攻。
 * Swiper 只管判断，不碰界面，测试在 tests/swipe.test.ts；swipeProps 把它接到按键上。距离都是布局像素，乘 --tk 才是屏幕像素。
 */
import { signal } from '@preact/signals';
import { getLocal, setLocal } from '../../net/saves';
import { touchScale } from '../../input/touch';
import { holdProps } from '../press';

export type Flick = 'jump' | 'dodge';
export const SWIPE = {
  /** 主轴上走出这么远才算滑 */ go: 26, /** 收到离中心这么近，才算回来 */ back: 12,
  /** 滑得再长，中心也只落后这么多：往回收一小段就能再来 */ reach: 44,
  /** 按下后先看这么久（毫秒）：手指没动就出手；已经朝上、朝左走了 move 这么远，再等到 wait */ look: 45, wait: 140, move: 5,
  /** 按着不动时，中心用这么久慢慢跟上手指：拇指挪位不会误触发 */ drift: 600,
  /** 收回中心又停住这么久，接着普攻 */ again: 170,
};
/** 位移朝哪边：以主轴论，斜左上归到更近的一边；朝下、朝右不算 */
export const flickOf = (up: number, left: number, go: number): Flick | null => Math.max(up, left) < go ? null : up >= left ? 'jump' : 'dodge';
export interface SwipeOut {
  /** 普攻的按下与松开 */ attack(down: boolean): void;
  /** 停手：手里正瞄着要投的东西也放下，不投出去 */ rest(): void;
  /** 滑出与收回 */ flick(k: Flick, down: boolean): void;
  /** 收回中心后要不要接着普攻 */ again?(): boolean;
}
export class Swiper {
  /** 正滑着哪一边 */ on: Flick | null = null;
  private held = false; private hit = false; /** 这次按下还没出过手，也没滑过 */ private fresh = false;
  private ox = 0; private oy = 0; private x = 0; private y = 0; private at = 0; private k = 1; private t: ReturnType<typeof setTimeout> | undefined;
  constructor(private out: SwipeOut) {}
  private later(ms: number, f: () => void) { clearTimeout(this.t); this.t = setTimeout(f, ms); }
  private strike() { clearTimeout(this.t); if (!this.held || this.on || this.hit) return; this.fresh = false; this.hit = true; this.out.attack(true); }
  down(x: number, y: number, now: number, k: number) {
    this.up(false); this.held = this.fresh = true; this.ox = this.x = x; this.oy = this.y = y; this.at = now; this.k = k;
    const t0 = performance.now(), see = () => { if (flickOf(this.oy - this.y, this.ox - this.x, SWIPE.move * k)) this.later(SWIPE.wait - SWIPE.look, () => this.strike()); else this.strike(); };
    this.later(SWIPE.look, () => { if (performance.now() - t0 > SWIPE.look + 12) this.later(0, see); else see(); });   // 定时器晚到，说明画面刚卡过一下，手指的挪动可能还排在后头：先让它进来，免得要跳却先出了手
  }
  move(x: number, y: number, now: number) {
    if (!this.held) return; const k = this.k;
    if (!this.on) { const a = Math.min(1, Math.max(0, now - this.at) / SWIPE.drift); this.ox += (this.x - this.ox) * a; this.oy += (this.y - this.oy) * a; }   // 停在上一处多久，中心就跟过去多少
    this.x = x; this.y = y; this.at = now; const up = () => this.oy - y, left = () => this.ox - x;
    if (this.on) {
      if ((this.on === 'jump' ? up() : left()) >= SWIPE.back * k) { const l = Math.hypot(up(), left()), r = SWIPE.reach * k; if (l > r) { this.ox += (x - this.ox) * (1 - r / l); this.oy += (y - this.oy) * (1 - r / l); } return; }
      this.out.flick(this.on, false); this.on = null; if (this.out.again?.() ?? true) this.later(SWIPE.again, () => this.strike());
    }
    const f = flickOf(up(), left(), SWIPE.go * k); if (!f) return;
    clearTimeout(this.t); this.fresh = false; if (this.hit) { this.hit = false; this.out.rest(); } this.on = f; this.out.flick(f, true);
  }
  /** ok=false：手指不是自己抬起来的（系统打断、界面收走），没出的手就算了 */
  up(ok = true) {
    clearTimeout(this.t); if (!this.held) return; this.held = false;
    if (this.on) { const f = this.on; this.on = null; this.out.flick(f, false); } else if (this.hit) { this.hit = false; if (ok) this.out.attack(false); else this.out.rest(); } else if (this.fresh && ok) { this.out.attack(true); this.out.attack(false); }
  }
}
/** 手指动的那一刻，不是页面收到的那一刻：画面卡一下，排在后头的挪动会迟到几百毫秒，照收到的时刻算就成了「停在半路」，上滑被吞掉 */
const when = (e: Event) => e.timeStamp || performance.now();
/** 接到一个按键上；data-flick 供样式高亮。后按下的手指接管，先前那根抬起时不作数 */
export function swipeProps(s: Swiper): Record<string, any> {
  let cur = -1; return holdProps((d, e) => {
    const p = e as PointerEvent | undefined, id = p?.pointerId; if (d) { cur = id!; s.down(p!.clientX, p!.clientY, when(p!), touchScale()); } else if (id === undefined || id === cur) { s.up(p?.type === 'pointerup' || p?.type === 'touchend'); cur = -1; }
  }, e => { if (e.pointerId === cur) s.move(e.clientX, e.clientY, when(e)); });
}
/** 会了哪一样：手势示意、任务卡里的教学各自到此为止。记在本机 */
export const learnt = signal(getLocal('flick', { jump: false, dodge: false }));
/** 任务卡正教着哪一样：攻击键上的示意跟着演 */
export const urged = signal<Flick | null>(null);
export const learn = (k: Flick) => { if (!learnt.peek()[k]) { learnt.value = { ...learnt.peek(), [k]: true }; setLocal('flick', learnt.value); } };
