// 帧距管家：让画面走得匀，别忽快忽慢，也别越玩越糊。
// 掉帧先分清是谁慢：处理器慢就不动画面；显卡慢就先收特效（泛光、碎水珠、水里的倒影），再收一格清晰度，最低也有每个网页像素 0.86 个真像素。
// 收完还是老样子，说明不怪显卡（处理器、系统锁帧），原样还回去。实在上不了 60 就两次刷新画一帧，稳稳跑 30（一百二十赫兹的屏先试 40）；宽裕了自己再加回来。
import { gpuName, guess } from '../src/game/perf';
import type { Engine } from '../src/render/engine';
import { QUALITY, U } from '../src/render/shared';
import { LOOK_NAME, least, type Look, type Tier } from './look';

/** 给设置里那行读数用 */
export interface Stat { look: Look; tier: Tier; /** 自动收了几格：0 没收，1 特效，2 倒影，3 清晰度 */ cut: number; /** 里面真画的长边像素、画布的长边像素 */ inner: number; outer: number; /** 真画的 ÷ 网页像素，百分数；100 就是一比一 */ res: number; /** 最近两秒：平均帧数、最长的一帧（毫秒）、处理器每帧用掉多少（毫秒） */ fps: number; worst: number; cpu: number; /** 正按多少帧在跑 */ goal: number; gpu: string }
const N = 180, WIN = 2000, TOP = 3, REFRESH = [16.667, 11.111, 8.333, 6.944];
export class Pace {
  look: Look = 'auto'; /** 收着几格 */ cut = 0; /** 第几挡帧数：0 最快 */ gear = 0; /** 换了档要重编着色器，叫外面先编好 */ onTier: (() => void) | null = null; /** 此刻卡一下要不要紧 */ quiet: () => boolean = () => true; /** 碎水珠的多少 */ spray: (k: number) => void = () => {};
  /** 屏幕多久刷一次；隔几次刷新画一帧，从快到慢 */ private base = REFRESH[0]!; private gears = [1, 2]; private seen: number[] = [];
  private due = 0; private real = 0; private ms = new Float32Array(N); private cp = new Float32Array(N); private i = 0; private len = 0;
  /** 这一段里：帧数、时长、晚到几帧、处理器时间、显卡提前画完的次数与问过的次数 */ private n = 0; private sum = 0; private late = 0; private cpu = 0; private early = 0; private asked = 0; private hold = 3000;
  /** 收之前晚到多少；没有就是没在试 */ private from = -1; private bad = 0; private good = 0; private lift = 0; private wait = 20; private left = 0; private sync: WebGLSync | null = null;
  constructor(private e: Engine) {}
  get tier(): Tier { return this.e.q.level as Tier; }
  /** 换海、回前台、开局：先缓几秒再评 */
  rest(sec = 2) { this.hold = Math.max(this.hold, sec * 1000); this.clear(); this.due = this.real = 0; }
  private clear() { this.n = this.sum = this.late = this.cpu = this.early = this.asked = 0; }
  /** 玩家在设置里选的；立刻生效 */
  choose(look: Look, touch: boolean) { this.look = look; this.gear = 0; this.wait = 20; this.from = -1; this.lift = this.bad = this.good = 0; this.set(look === 'auto' ? auto(touch) : look); this.apply(0); this.rest(3); }
  private set(t: Tier) { if (t === this.tier) return; this.e.setQuality(t); this.onTier?.(); }
  /** 每次屏幕刷新叫一次，d 为隔了多少毫秒。返回这一帧推进几秒，0 为这次不画 */
  beat(d: number): number {
    if (d <= 0) return 0; if (d > 250) { this.due = this.real = 0; return this.base / 1000; } this.learn(d); if (this.sync) this.peek();
    const every = this.gears[this.gear]!; this.due += Math.max(1, Math.round(d / this.base)); this.real += d; if (this.due < every) return 0;
    const k = this.due, ms = this.real, even = k * this.base; this.due = this.real = 0; this.ms[this.i] = ms; this.n++; this.sum += ms; if (k > every) this.late++;
    return (Math.abs(ms - even) < this.base * 0.35 ? even : ms) / 1000; // 浏览器给的时刻有一两毫秒的抖，按刷新的整数倍走，动作才匀
  }
  /** 这一帧的活干完了，ms 为处理器用掉的 */
  done(ms: number) {
    this.cp[this.i] = ms; this.cpu += ms; this.i = (this.i + 1) % N; this.len = Math.min(N, this.len + 1); if (this.gear > 0 && !this.sync) this.mark();
    if (this.hold > 0) { this.hold -= this.ms[(this.i + N - 1) % N]!; this.clear(); return; } if (this.sum >= WIN) this.judge();
  }
  /** 屏幕刷新的间隔：取偏快的那几次，对到常见的几种上 */
  private learn(d: number) {
    const s = this.seen; s.push(d); if (s.length < 90) return; s.sort((a, b) => a - b); const q = s[18]!; s.length = 0; const b = REFRESH.find((r) => q > r * 0.88) ?? REFRESH[REFRESH.length - 1]!; if (Math.abs(b - this.base) < 0.1) return;
    this.base = b; this.gears = [...new Set([16.7, 25, 33.4].map((g) => Math.max(1, Math.round(g / b))))]; this.gear = Math.min(this.gear, this.gears.length - 1); this.rest(1);
  }
  /** 放慢着跑时看显卡一帧画多久：下一次刷新前就画完了，说明 60 帧跟得上 */
  private mark() { try { const g = this.e.renderer.getContext() as WebGL2RenderingContext; this.sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); } catch { this.sync = null; } }
  private peek() { const g = this.e.renderer.getContext() as WebGL2RenderingContext, s = this.sync!; this.sync = null; try { this.asked++; if (g.getSyncParameter(s, g.SYNC_STATUS) === g.SIGNALED) this.early++; g.deleteSync(s); } catch { /* 问不到就靠试 */ } }
  private judge() {
    const n = this.n, late = Math.max(0, this.late - 2) / n, cpu = this.cpu / n, sec = this.sum / 1000, room = this.asked > 8 ? this.early / this.asked : -1, slot = this.gears[this.gear]! * this.base; this.clear(); this.left -= sec; // 偶尔一两下不算
    if (late > 0.12 || (late > 0.055 && (this.lift || this.from >= 0 || this.bad > 1.9))) {
      this.good = 0; this.bad++; if (this.lift) { this.wait = Math.min(600, this.wait * 2); this.left = this.wait; const l = this.lift; this.lift = 0; if (l === 1) this.shift(1); else this.apply(this.cut + 1); return; } // 刚加回去就跟不上：退回来，隔更久再试
      if (this.bad < 2 && this.from < 0) return; const last = this.gear >= this.gears.length - 1; if (last && this.from < 0 && this.left > 0) return; const may = this.look === 'auto' || last;
      if (this.from < 0 && (cpu > slot * 0.8 || !may)) { if (!last) this.shift(1); return; } if (this.from < 0) this.from = late;
      if (this.cut < TOP) { this.apply(this.cut + 1); return; }
      const help = late < this.from * 0.75; this.from = -1; if (!last) { this.apply(0); this.shift(1); } else if (!help) { this.apply(0); this.wait = Math.min(600, this.wait * 2); this.left = this.wait; } else if (this.look === 'auto' && this.tier !== 'low' && this.quiet()) { this.set('low'); this.apply(0); this.hold = 3000; }
    } else if (late < 0.04) {
      this.bad = 0; this.from = -1; this.good += sec; if (this.lift && this.good > 6) { this.lift = 0; this.wait = Math.max(20, this.wait / 2); } if (this.lift || this.left > 0 || this.good < 8) return;
      if (this.cut > 0) { this.lift = 2; this.apply(this.cut - 1); this.left = this.wait; } else if (this.gear > 0 && cpu < this.gears[0]! * this.base * 0.75 && (room < 0 || room > 0.9)) { this.lift = 1; this.shift(-1); this.left = this.wait; }
    } else { this.good = 0; this.bad = late > 0.055 ? this.bad + 0.4 : Math.max(0, this.bad - 1); } // 零零碎碎一直掉的，攒上十来秒也算
  }
  private shift(k: number) { this.gear = Math.max(0, Math.min(this.gears.length - 1, this.gear + k)); this.bad = this.good = 0; this.hold = 500; this.left = Math.max(this.left, k > 0 ? this.wait : 0); }
  /** 收到第几格。都不用重编着色器，只有第三格要重开几张画布 */
  private apply(c: number) {
    this.cut = Math.max(0, Math.min(TOP, c)); const q = this.e.q; q.bloom = this.cut < 1 && BLOOM[this.tier]!; if (!q.bloom) this.e.final.bloom = null; this.spray(q.fx * (this.cut < 1 ? 1 : 0.6)); U.uSsrOn.value = this.cut < 2 ? 1 : 0; this.e.renderScale = this.cut < 3 ? 1 : least(q); this.good = 0; this.hold = 700;
  }
  stat(): Stat {
    let n = 0, s = 0, w = 0, c = 0; for (let k = 1; k <= this.len && s < WIN; k++) { const j = (this.i - k + N) % N, m = this.ms[j]!; n++; s += m; w = Math.max(w, m); c += this.cp[j]!; } const cv = this.e.renderer.domElement, inn = U.uRes.value.x, css = cv.clientWidth || innerWidth;
    return { look: this.look, tier: this.tier, cut: this.cut, inner: Math.round(inn), outer: cv.width, res: Math.round((inn / css) * 100), fps: s ? Math.round((n * 10000) / s) / 10 : 0, worst: Math.round(w), cpu: n ? Math.round((c / n) * 10) / 10 : 0, goal: Math.round(1000 / (this.gears[this.gear]! * this.base)), gpu: gpuName().replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 48) };
  }
}
/** 设置里那行小字：清晰度和帧数 */
export const brief = (s: Stat) => `清晰度 ${s.res}%${s.fps ? `，${s.fps.toFixed(0)} 帧` : ''}`;
/** 点一下版本号才露出来的整行：玩家截图发来，就知道真机跑成什么样 */
export const line = (s: Stat) => `${LOOK_NAME[s.look]}${s.look === 'auto' ? `（${LOOK_NAME[s.tier]}）` : ''} ${s.res}% ${s.inner}→${s.outer}，${s.fps.toFixed(0)}/${s.goal} 帧，最长 ${s.worst} 毫秒，处理器 ${s.cpu.toFixed(0)}${s.cut ? `，收 ${s.cut}` : ''}，${s.gpu}`;
const BLOOM: Partial<Record<string, boolean>> = Object.fromEntries(Object.entries(QUALITY).map(([k, q]) => [k, q.bloom]));
/** 自动档从哪一档起步：平板一律均衡 */
export const auto = (touch: boolean): Tier => { const g = guess(touch); return g === 'ultra' ? 'high' : g; };
