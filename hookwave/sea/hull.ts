// 船、人、绳子。（占位：正在做）
import * as THREE from 'three';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { SeaEvent, SeaState } from './api';
import type { FishesView } from './fishes';
import type { Fx } from './fx';
export class HullView {
  /** 举着鱼的两手正中（世界坐标），holdK 为举起来的程度 0..1 */ readonly hold = new THREE.Vector3(); holdK = 0;
  constructor(private st: Stage, private fx: Fx) {}
  reset() {}
  /** 船的姿态：随浪、侧倾、飞起来、被撞得打转 */
  boat(s: SeaState, f: FrameInfo) { const st = this.st, b = s.boat; st.float({ x: b.x, z: b.z, yaw: b.yaw + b.spin, speed: b.speed, roll: 0, steer: b.lean }, f.dt, { throttle: b.gas, sail: 0, heel: -b.lean * 0.35 }); if (b.air) st.pose.y = this.fx.y(b.x, b.z, b.y); }
  /** 人的动作与绳子。鱼嘴、饵的位置从 fish 拿 */
  man(s: SeaState, f: FrameInfo, fish: FishesView) { const st = this.st, l = st.line; void f; st.angler.mode = 'fight'; l.on = s.rope.tail !== 'none'; l.end.copy(fish.tail); l.tension = s.rope.tension * 0.7; this.hold.set(s.boat.x, st.pose.y + 2, s.boat.z); this.holdK = s.held ? 1 : 0; }
  event(e: SeaEvent, s: SeaState) { void e; void s; }
}
