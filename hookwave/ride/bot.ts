// 会玩的手：照 want 玩，带反应时间与犯错率。量测与自动演示用。
import { Rng } from '../src/core/rng';
import type { RideInput, RideState } from './api';

export interface BotOpts { /** 反应时间，秒 */ react: number; /** 每个决定做错或走神的概率 */ slip: number; seed?: number; /** 固定的蠢办法，用来验证规则有没有意义 */ dumb?: 'hold' | 'none' | 'mash' | 'wrong' }
export class Bot {
  private rng: Rng; private q: { t: number; steer: number; hold: boolean }[] = []; private out: RideInput = { steer: 0, hold: false }; private key = ''; private bad = 0; private astray = 0; private mash = 0; private letGo = 0; private flash = 0; private late = -1;
  constructor(private readonly o: BotOpts) { this.rng = new Rng(o.seed ?? 7); }
  /** 真实时间步 */
  play(s: RideState, dt: number, now: number): RideInput {
    const w = s.want, d = this.o.dumb, r = this.o.react, f = s.fish;
    if (d && s.phase !== 'cruise' && s.phase !== 'cast') {
      if (d === 'hold') return { steer: 0, hold: s.phase === 'dizzy' ? s.charge < 1 : true };
      if (d === 'none') return { steer: 0, hold: false };
      if (d === 'mash') { this.mash += dt; return { steer: Math.sin(now * 2.3), hold: this.mash % 0.3 < 0.15 }; }
      if (d === 'wrong') return { steer: w.steer ? -w.steer : 0, hold: s.phase === 'dizzy' ? s.charge < 1 : true };
    }
    // 换一招就重新拿一次主意：可能走神，也可能压反
    const key = `${s.phase}/${f?.act}/${f?.phase}/${f?.act === 'swim' ? 0 : f?.side}`; if (key !== this.key) { this.key = key; this.bad = this.rng.chance(this.o.slip) ? 0.5 + this.rng.next() * 0.7 : 0; this.astray = this.bad && this.rng.chance(0.3) ? -1 : 0; this.late = -1; }
    this.bad -= dt; let steer: number = w.steer ?? 0, hold = w.hold ?? this.out.hold; const up = (f?.flash ?? 0) > this.flash; this.flash = f?.flash ?? 0;
    // 两次闹之间：手熟的会反着压去磨它，线热了再顺着让一让；新手只顾着拉
    if (s.phase === 'fight' && f?.act === 'swim' && w.steer === null && r < 0.45) steer = s.line.heat < 0.5 ? -f.side : s.line.heat > 0.68 ? f.side : 0;
    // 蓄满看得见是怎么涨上来的，手会提前准备，只差一点点；手慢的就松在它落下去的时候
    if (s.phase === 'dizzy') { if (w.whip && this.late < 0) this.late = now + r * 0.45 + this.rng.next() * r * 1.3; hold = this.late < 0 || now < this.late; this.q.length = 0; this.out = { steer, hold }; return this.out; }
    if (w.whip && !(r < 0.25 && up && this.flash < 0.7)) { hold = false; this.letGo = now + 0.12; } else if (w.whip) hold = true; else if (now < this.letGo) hold = false;
    if (this.bad > 0) { steer *= this.astray; if (w.whip) hold = true; }
    this.q.push({ t: now + r, steer, hold }); while (this.q.length && this.q[0]!.t <= now) { const e = this.q.shift()!; this.out = { steer: e.steer, hold: e.hold }; }
    return this.out;
  }
}
