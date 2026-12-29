// 大家共用的水花零件（来自上一个样片 ride/splash.ts）：弹道水帘 veil、水珠 spray、干净的爆点 pops、海面起伏 swells。
// 海面起伏一共只有 7 个名额，长浪占 2～3 个，别的省着用。
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import { Pops, Spray, Swells, Veil, clock } from '../ride/splash';
import type { SeaState } from './api';
import { swellAt } from './swell';

export class Fx {
  readonly veil: Veil; readonly pops: Pops; readonly swells: Swells; readonly spray: Spray; private s: SeaState | null = null;
  constructor(readonly st: Stage) { const sc = st.engine.scene; this.veil = new Veil(sc); this.pops = new Pops(sc); this.swells = new Swells(st.ocean.features); this.spray = new Spray(st); }
  begin(s: SeaState, f: FrameInfo) { this.s = s; clock.add(f.dt); this.spray.tie(); }
  end(f: FrameInfo) { this.swells.update(f.dt); this.veil.update(); this.pops.update(); this.spray.update(); }
  /** 规则里的高度 y（已含长浪）→ 世界高度：把细碎的海浪补上，长浪不算两遍 */
  y(x: number, z: number, y: number) { return this.st.seaAt(x, z) - (this.s ? swellAt(this.s.swells, x, z) : 0) + y; }
}
