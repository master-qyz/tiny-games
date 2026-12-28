// 头几回手把手教：到了该动手的那一刻，世界几乎停住，等他照着做。做对过一回，下回只放慢一点；做对两回，再不插手。
// 人已经在做对的事就不打断。规则不知道有它，它只决定世界走多快；教什么、该怎么做，全听 cue 的。
import { clamp, damp } from '../src/core/math';
import type { RideState } from './api';
import type { Cue, CueId } from './cue';

/** 等人动手时世界走多快：没做对过的、做对过一回的 */
const SLOW = [0.07, 0.38] as const, MAX = [3.6, 1.1] as const;
/** 会停下来教的几样。每一样前后加起来最多停这么久：人已经在按、只是没看懂的，停久了会以为卡死 */
const TOTAL: Partial<Record<CueId, number>> = { cast: 14, bite: 3, pull: 5, cut: 8, run: 8, ram: 8, dive: 5, whip: 7, charge: 4, toss: 5, catch: 7 };

export class Coach {
  on = true; /** 世界正等着他动手 */ waiting = false; /** 正教着的，没有为空 */ id: CueId | null = null;
  private n: Partial<Record<CueId, number>> = {}; private t: Partial<Record<CueId, number>> = {}; private now = 0; private was: CueId | '' = ''; private ok = 0; private k = 1;
  reset() { this.n = {}; this.t = {}; this.now = this.ok = 0; this.was = ''; this.k = 1; this.id = null; this.waiting = false; }
  /** 这一样做对过几回 */
  times(id: CueId) { return this.n[id] ?? 0; }
  /** 返回世界走多快 */
  tick(s: RideState, c: Cue, rdt: number): number {
    if (!this.on) return 1;
    if (c.id !== this.was) { // 上一样收场了：正照做着、或者那一下按对松对了，算会了一回
      const w = this.was; if (w && ((this.ok > 0.25 && w !== 'whip' && w !== 'toss') || (w === 'cast' && s.phase === 'cast') || (w === 'whip' && s.swing) || (w === 'toss' && s.phase === 'air'))) this.n[w] = (this.n[w] ?? 0) + 1; this.was = c.id; this.now = this.ok = 0; }
    if (c.ok) this.ok += rdt; if (c.id === 'pull' && this.ok > 1.2 && !this.n.pull) this.n.pull = 1; // 一直按着拉，不用等它收场
    const cap = TOTAL[c.id], n = this.times(c.id), ripe = c.id === 'cast' ? s.pt > 0.25 : c.id === 'whip' ? c.k > 0.5 : c.id === 'catch' ? c.k > 0.28 && s.tally.fish > 0 : c.id === 'cut' || c.id === 'run' || c.id === 'ram' || c.id === 'dive' ? s.fish!.phase === 'go' || s.fish!.t > 0.14 : true;
    this.waiting = !!cap && n < 2 && ripe && !c.ok && this.now < (c.id === 'cast' ? 14 : MAX[n]!) && (this.t[c.id] ?? 0) < cap; this.id = this.waiting ? c.id : null; if (this.waiting) { this.now += rdt; this.t[c.id] = (this.t[c.id] ?? 0) + rdt; }
    const to = this.waiting ? SLOW[n]! : 1; this.k = damp(this.k, to, this.waiting ? 16 : 10, rdt); return clamp(this.k, SLOW[0], 1);
  }
}
