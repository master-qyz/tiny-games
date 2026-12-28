// 会玩的手：照 want 玩，带反应时间与犯错率。量测与自动演示用。
import { Rng } from '../src/core/rng';
import type { RideInput, RideState } from './api';

export interface BotOpts { /** 反应时间，秒 */ react: number; /** 每个决定做错或走神的概率 */ slip: number; seed?: number; /** 固定的蠢办法，用来验证规则有没有意义 */ dumb?: 'hold' | 'none' | 'mash' | 'wrong' }
export class Bot {
  private rng: Rng; private q: { t: number; steer: number; hold: boolean }[] = []; private out: RideInput = { steer: 0, hold: false }; private key = ''; private bad = 0; private mash = 0; private letGo = 0;
  constructor(private readonly o: BotOpts) { this.rng = new Rng(o.seed ?? 7); }
  /** 真实时间步 */
  play(s: RideState, dt: number, now: number): RideInput {
    const w = s.want, d = this.o.dumb;
    if (d && s.phase !== 'cruise' && s.phase !== 'cast') {
      if (d === 'hold') return { steer: 0, hold: s.phase === 'dizzy' ? s.charge < 1 : true };
      if (d === 'none') return { steer: 0, hold: false };
      if (d === 'mash') { this.mash += dt; return { steer: Math.sin(now * 2.3), hold: this.mash % 0.3 < 0.15 }; }
      if (d === 'wrong') return { steer: w.steer ? -w.steer : 0, hold: s.phase === 'dizzy' ? s.charge < 1 : true };
    }
    const key = `${s.phase}/${s.fish?.act}/${s.fish?.phase}/${s.fish?.side}`; if (key !== this.key) { this.key = key; this.bad = this.rng.chance(this.o.slip) ? 0.5 + this.rng.next() * 0.7 : 0; }
    this.bad -= dt; let steer: number = w.steer ?? 0, hold = w.hold ?? this.out.hold; if (w.whip) { hold = false; this.letGo = now + 0.12; } else if (now < this.letGo) hold = false; if (this.bad > 0) { steer = 0; if (w.whip) hold = true; }
    this.q.push({ t: now + this.o.react, steer, hold }); while (this.q.length && this.q[0]!.t <= now) { const e = this.q.shift()!; this.out = { steer: e.steer, hold: e.hold }; }
    return this.out;
  }
}
