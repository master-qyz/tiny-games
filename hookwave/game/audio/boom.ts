// 动次那只橙音箱。它放的就是配乐自己：远了只剩鼓，闷闷的、小小的、偏在一边，「动次、打次」；近了旋律一点点透出来；上了船，整首歌张开。
// 不另放一首：两首对不上拍子，靠近时也没法慢慢变成配乐。
import { clamp } from '../../src/core/math';
import type { Core } from '../../src/audio/core';
import { Par } from '../../ride/engine-sound';

export class Boom {
  private hp: BiquadFilterNode; private lp: BiquadFilterNode; private vo: GainNode; private pn: StereoPannerNode; private P: Par[]; private deck: unknown = null; private t = -9; private all = true;
  /** from 是配乐最后一道（歌给线和竿让路的那道滤波），后头本来直通总音量，这里插在当中 */
  constructor(private core: Core, from: AudioNode) { const c = core.g.ctx, bq = (t: BiquadFilterType, f: number) => { const b = c.createBiquadFilter(); b.type = t; b.Q.value = 0.5; b.frequency.value = f; return b; }; this.hp = bq('highpass', 20); this.lp = bq('lowpass', 20000); this.vo = c.createGain(); this.pn = c.createStereoPanner(); from.connect(this.hp); this.hp.connect(this.lp); this.lp.connect(this.vo); this.vo.connect(this.pn); this.pn.connect(core.g.bus.music.dry); this.P = [new Par(this.hp.frequency, 4), new Par(this.lp.frequency, 30), new Par(this.vo.gain, 0.008), new Par(this.pn.pan, 0.02)]; }
  /** near 0 远 .. 1 就在船上，null 不从音箱里放；on 是开着没有。关掉只是听不见，歌在里头接着走，再打开拍子没断 */
  set(near: number | null, pan: number, on: boolean, now: number) {
    const k = near === null ? 1 : clamp(near), far = 1 - k, tc = on ? 0.12 : 0.03, [hp, lp, vo, pn] = this.P as [Par, Par, Par, Par];
    hp.to(20 + 240 * far, tc, now); lp.to(1400 * Math.pow(20000 / 1400, k), tc, now); vo.to(on ? 0.38 + 0.62 * Math.pow(k, 1.5) : 0, tc, now); pn.to(clamp(pan, -0.65, 0.65) * far, tc, now);
    // 旋律、回声收在每首歌自己身上。歌会换、刚起头时它自己也要淡入，所以收着的时候隔一会儿就再按一遍
    const d = this.core.music.cur, all = k > 0.995 && on; if (!d || (all && this.all && d === this.deck) || (now - this.t < 0.08 && d === this.deck)) return; this.t = now; this.deck = d; if (all && this.all) return; this.all = all;
    const wet = on ? k * k : 0; d.tn.gain.setTargetAtTime(clamp((k - 0.35) / 0.5), now, tc); d.wv.gain.setTargetAtTime(wet, now, tc); d.wd.gain.setTargetAtTime(wet, now, tc);
  }
  dispose() { for (const n of [this.hp, this.lp, this.vo, this.pn]) n.disconnect(); }
}
