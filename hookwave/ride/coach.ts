// 第一条鱼手把手教：到了该动手的那一刻，世界几乎停住，屏幕指着该按的地方，照做了才接着走。
// 每样只教一回；人已经在做对的事就不打断。规则不知道有它，它只决定世界走多快、界面指着哪儿。
import { clamp, damp } from '../src/core/math';
import type { RideInput, RideState } from './api';

export type Step = 'cast' | 'pull' | 'steer' | 'whip' | 'charge' | 'toss' | 'ring';
/** 等人动手时世界走多快 */
const WAIT = 0.07;
/** 每一样前后加起来最多停这么久，用完就只留字、不再停：人已经在按、只是没看懂的，停久了会以为卡死 */
const PATIENCE: Record<Step, number> = { cast: 12, pull: 4, steer: 4, whip: 2.5, charge: 2.5, toss: 2.5, ring: 3 };

export class Coach {
  on = true; /** 正在教哪一样 */ step: Step | null = null; /** 往哪边压，-1 左 1 右 */ dir = 0; /** 照做了，正接着走 */ doing = false; /** 世界正停着等他 */ waiting = false;
  private done = new Set<Step>(); private k = 1; private t: Partial<Record<Step, number>> = {}; private held = 0;
  reset() { this.done.clear(); this.step = null; this.k = 1; this.t = {}; this.held = 0; this.doing = this.waiting = false; }
  /** 返回世界走多快 */
  tick(s: RideState, inp: RideInput, rdt: number): number {
    if (!this.on) return 1;
    const f = s.fish, w = s.want, fight = s.phase === 'fight' && !!f, hold = inp.hold, d = this.done; let step: Step | null = null, ok = false, dir = 0;
    this.held = fight && hold ? this.held + rdt : 0; if (this.held > 0.8) d.add('pull');
    if (s.phase === 'cruise' && !d.has('cast') && s.cast.lock >= 0 && s.pt > 0.25) step = 'cast';
    else if (fight && f.act === 'cut' && !d.has('steer') && (f.phase === 'go' || (f.phase === 'tell' && f.t > 0.12))) { step = 'steer'; dir = -f.side; ok = inp.steer * dir > 0.3; }
    else if (fight && !d.has('whip') && w.whip && f.flash > 0.5 && (hold || this.step === 'whip')) { step = 'whip'; ok = !hold; }
    else if (fight && !d.has('pull') && f.act === 'swim' && f.t > 0.15) { step = 'pull'; ok = hold; }
    else if (s.phase === 'dizzy' && !d.has('toss')) { step = w.whip || (this.step === 'toss' && !hold) ? 'toss' : 'charge'; ok = step === 'toss' ? !hold : hold; }
    else if (s.phase === 'air' && s.air && !s.air.over && !d.has('ring') && s.tally.fish > 0 && w.steer && s.air.t > 0.3 * s.air.dur) { step = 'ring'; dir = w.steer; ok = inp.steer * dir > 0.3; }
    // 上一样做完了（或者时机过去了）就不再教
    if (this.step && step !== this.step && !(this.step === 'pull' && !d.has('pull')) && (this.step !== 'charge' || s.phase !== 'dizzy')) { if (this.step === 'steer' || this.step === 'ring' ? this.doing : true) d.add(this.step); }
    if (step !== this.step) this.doing = false; this.step = step; this.dir = dir || (step ? this.dir : 0); if (ok) this.doing = true;
    let wait = false; if (step && !ok) { const t = (this.t[step] ?? 0) + rdt; this.t[step] = t; wait = t < PATIENCE[step]; } this.waiting = wait; this.k = wait ? damp(this.k, WAIT, 16, rdt) : damp(this.k, 1, 10, rdt); return clamp(this.k, WAIT, 1);
  }
}
