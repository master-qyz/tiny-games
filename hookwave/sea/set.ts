// 摆在海里的东西：礁石、礁柱、浅礁、搁浅的小船和船上的人、求救的红烟、推过来的长浪。只读规则的状态。
// 分开写：set-rock 礁石与浅湾，set-sea 长浪与水色，set-skiff 小船、人、红烟与水道口的旗标。
import type * as THREE from 'three';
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
  constructor(st: Stage, fx: Fx) { this.rocks = new Rocks(st.engine.scene, ROCKS, REEFS, st.depthAt); this.surf = new Surf(st, fx); this.skiff = new Skiff(st, fx); }
  reset() { this.skiff.reset(); }
  /** 先报浪（别人要按新的海面摆东西），再摆小船 */
  place(s: SeaState, f: FrameInfo) { this.surf.place(s, f.dt); this.skiff.place(s, f.dt); this.see(s, f.dt); }
  event(e: SeaEvent, s: SeaState) { this.skiff.event(e, s); }
  private k = 0;
  /** 礁柱挡住船或钩上的鱼时，那一块透出来 */
  private see(s: SeaState, dt: number) { const [a, b] = this.rocks.see as [THREE.Vector4, THREE.Vector4], f = s.hooked; a.set(s.boat.x, s.boat.y + 1, s.boat.z, 3); this.k += ((f ? 1 : 0) - this.k) * (1 - Math.exp(-6 * dt)); if (f) b.set(f.x, Math.max(0, f.y) + 0.3, f.z, 0); b.w = this.k * 2.6; }
}
