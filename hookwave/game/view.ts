// 会动的东西的总装：船与人与绳在 hull.ts，鱼与鱼群与饵在 fishes.ts，共用的水花零件在 fx.ts。只读规则的状态。
import type { Stage } from '../src/game/stage';
import { clock } from '../ride/splash';
import type { FrameInfo } from '../src/render/engine';
import type { SeaEvent, SeaState } from './api';
import { FishesView } from './fishes';
import { Fx } from './fx';
import { HullView } from './hull';

export class SeaView {
  readonly hull: HullView; readonly fishes: FishesView;
  constructor(st: Stage, readonly fx: Fx) { this.hull = new HullView(st, fx); this.fishes = new FishesView(st, fx); }
  warm() { this.fishes.warm(); }
  /** 从头来过。水帘、水珠、浪迹都认同一只钟：把钟拨过去一大截，上一局留在海上的就全过了寿命，这一帧就没有了 */
  reset() { clock.add(60); this.hull.reset(); this.fishes.reset(); }
  /** 顺序：先定船，再定鱼（举在手里的那条要知道手在哪），最后摆人和绳（要知道鱼嘴在哪） */
  place(s: SeaState, f: FrameInfo) { this.hull.boat(s, f); this.fishes.place(s, f, this.hull); this.hull.man(s, f, this.fishes); }
  event(e: SeaEvent, s: SeaState) { this.hull.event(e, s); this.fishes.event(e, s); }
}
