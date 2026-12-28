// 船与人是一体的：往哪边压，船就往哪边侧立，人也往哪边探出去；鱼一发力，船头翘、竿弯、人往后坐。只读模拟。
import type * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { RideState } from './api';

export class Crew {
  private bend = 0; private heel = 0;
  constructor(private st: Stage) {}
  /** 船：随浪、侧立、小跳、打转 */
  boat(s: RideState, f: FrameInfo) {
    const st = this.st, b = s.boat; this.heel = damp(this.heel, -b.lean * (s.phase === 'cruise' ? 0.3 : 0.46), 8, f.dt); st.float({ x: b.x, z: b.z, yaw: b.yaw + b.spin, speed: b.speed, roll: 0, steer: b.lean }, f.dt, { throttle: 0.6 + 0.4 * b.surge, sail: 0, heel: this.heel }); const p = st.pose; p.y += b.hop; p.pitch += b.surge * 0.16 + clamp(b.vy * 0.035, -0.22, 0.3); if (b.hop > 0.05) p.roll *= 0.6; if (b.hop < 0.35) st.wakes(f.dt);
  }
  /** 人、竿、绷直的线。mouth 是鱼嘴，cheer 是举着鱼的秒数 */
  man(s: RideState, f: FrameInfo, mouth: THREE.Vector3, cheer: number) {
    const st = this.st, q = s.fish, a = st.angler, l = st.line, b = s.boat, held = s.phase === 'caught' && !s.air?.over;
    const fight = s.phase === 'fight' || s.phase === 'hook' || s.phase === 'dizzy', ten = s.line.tension, hold = s.want && ten > 0.3; this.bend = damp(this.bend, fight ? clamp(0.25 + ten * 0.85) : 0.05, 10, f.dt); a.face = q ? Math.atan2(-(q.x - b.x), -(q.z - b.z)) : b.yaw; a.k = 0; a.reel = 0; a.give = false; a.strain = 0; a.lean = [0, 0]; a.bend = this.bend;
    if (s.phase === 'cast') { a.mode = 'cast'; a.k = lerp(0.35, 1, s.cast.fly); a.face = Math.atan2(-(s.cast.x - b.x), -(s.cast.z - b.z)); }
    else if (s.phase === 'cruise' && s.cast.k > 0) { a.mode = 'cast'; a.k = 0.35 * smooth(0, 0.4, s.cast.k); a.face = Math.atan2(-(s.cast.x - b.x), -(s.cast.z - b.z)); }
    else if (fight) { a.mode = 'fight'; a.lean = [clamp(b.lean), 0.35 + 0.65 * clamp(ten)]; a.reel = hold ? 1 : 0; a.give = !hold; a.strain = clamp(s.line.heat * 0.7 + ten * 0.3); }
    else if (s.phase === 'air') { a.mode = 'fight'; a.lean = [clamp(b.lean) * 0.6, 1]; a.bend = 0.03; }
    else if (held) { a.mode = 'cheer'; a.k = clamp(cheer / 1.5); a.face = s.ref - 0.75; }
    else if (s.phase === 'caught') { a.mode = 'cheer'; a.k = clamp(s.pt / 1.5); a.face = s.ref; }
    else a.mode = 'steer';
    l.on = s.line.mode === 'tight' && !!q; if (l.on) { l.end.copy(mouth); l.tension = clamp(0.2 + ten * 0.42, 0, 0.76) + smooth(0.45, 1, s.line.heat) * 0.42; l.vib = clamp(ten - 0.3) * 0.7 + s.line.heat * 0.4; l.charge = s.charge * 0.8; l.heat = smooth(0.7, 1, s.line.heat); }
  }
}
