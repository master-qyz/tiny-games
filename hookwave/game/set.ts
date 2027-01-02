// 摆在海里的东西：礁石、礁柱、浅礁、搁浅的小船和船上的人、求救的红烟、推过来的长浪。只读规则的状态。
// 分开写：set-rock 礁石与浅湾，set-sea 长浪与水色，set-skiff 小船、人、红烟与水道口的旗标。
// 这是手感样片的摆法。正式游戏没有搁浅小船、红烟、浅礁，用 world/waves.ts 的 Sea，不用这个类。
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { SeaEvent, SeaState } from './api';
import type { Fx } from './fx';
import { REEFS, ROCKS } from './map';
import { Rocks } from './set-rock';
import { Surf } from './set-sea';
import { Skiff } from './set-skiff';

export class SeaSet {
  readonly rocks: Rocks; readonly surf: Surf; readonly skiff: Skiff;
  constructor(st: Stage, fx: Fx) { this.rocks = new Rocks(st, ROCKS, REEFS); this.surf = new Surf(st, fx); this.skiff = new Skiff(st, fx); }
  reset() { this.skiff.reset(); }
  /** 先报浪（别人要按新的海面摆东西），再摆小船 */
  place(s: SeaState, f: FrameInfo) { this.surf.place(s, f.dt); this.skiff.place(s, f.dt); this.rocks.look(s, f.dt); }
  event(e: SeaEvent, s: SeaState) { this.skiff.event(e, s); }
}
