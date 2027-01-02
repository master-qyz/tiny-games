// 几点钟、天什么颜色。照 show.hour 改，天气一直是晴。天色全靠现成的天空算，这里只补两处它在海上不好看的地方：
// 太阳、月亮贴着海面那阵子，船和石头的影子会拖成几百米的黑条；夜里的海太黑，水底下的鱼影看不见。
import type { Stage } from '../../src/game/stage';
import { clamp, lerp, smooth } from '../../src/core/math';
import { TUNE } from '../../src/render/ocean/tune';
import { U } from '../../src/render/shared';
import { sunMoon } from '../../src/world/env';

/** 主光最低多高（仰角的正弦，约 17 度）：影子最长也就三倍身高 */
const LOW = 0.29, FLAT = Math.sqrt(1 - LOW * LOW);
/** 夜里海水自己亮几倍 */
const NIGHT = 1.9, LIT = TUNE.sunny.lit;
/** 多深就算深水。原来要二十米才蓝透，湾里大半是十来米，一片浅绿；收到十二米，浅滩还是绿的，湾里是蓝的 */
const RAMP = TUNE.sunny.ramp, BLUE = [2.2, 12] as const;

/** 故事里的钟点 → 天上的钟点。日出前、日落时有一阵整片天通红，连海带石头都是红的，难看：那一段快快带过。清早多留一会儿粉的，傍晚多留一会儿紫的 */
const SKY: [number, number][] = [[0, 0], [5.05, 5.05], [5.5, 6.02], [6.4, 6.4], [17.3, 17.3], [18.6, 18.36], [19.4, 18.56], [20.3, 20.3], [24, 24]];
const skyHour = (h: number) => { h = ((h % 24) + 24) % 24; let i = 1; while (h > SKY[i]![0]) i++; const [a, b] = SKY[i - 1]!, [c, d] = SKY[i]!; return b + ((h - a) / (c - a)) * (d - b); };

export class Clock {
  private h = -9; private off: () => void;
  constructor(private st: Stage) { st.env.setWeather('clear', 0); TUNE.sunny.ramp = BLUE; this.off = st.engine.addPre(-0.6, () => this.lift()); }
  /** 一帧差不到 0.25 小时，天自己慢慢走；超过就是当场换，天空那头会硬切，这里不用管 */
  place(hour: number) {
    if (Math.abs(hour - this.h) < 1e-4) return; this.h = hour; const h = skyHour(hour); this.st.env.setTime(h);
    const e = Math.asin(clamp(sunMoon('sunny', h, 1).sun[1], -1, 1)) * 57.3; TUNE.sunny.lit = LIT / lerp(1, NIGHT, 1 - smooth(-9, 1, e));
  }
  /** 天空算完主光以后、阴影和水面用它之前，把太低的托起来 */
  private lift() { const d = U.uSunDir.value; if (d.y >= LOW) return; const k = FLAT / (Math.hypot(d.x, d.z) || 1); d.set(d.x * k, LOW, d.z * k); }
  dispose() { this.off(); TUNE.sunny.lit = LIT; TUNE.sunny.ramp = RAMP; }
}
