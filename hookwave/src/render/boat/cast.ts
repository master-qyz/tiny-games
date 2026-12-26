// 抛竿：蓄力 → 甩 → 饵在空中划一道弧、弦跟着放出去 → 落水 → 沉到位。只写 AnglerPose 与 LineState，不碰相机。
// 用法：cast.start({x, z, depth}) 之后每帧（boat.update 之前）cast.update(dt, angler, line)，返回 'done' 那刻饵正好停在 FightSetup.hook 上，可直接开战不跳。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../core/math';
import type { AnglerPose, LineState, OceanApi } from '../api';
import type { FxSystem } from '../fx/index';
import type { BoatExt } from './index';

export type CastPhase = 'idle' | 'charge' | 'swing' | 'fly' | 'sink' | 'done';
export interface CastView {
  /** 按住蓄力时每帧调：0..1，人把竿往后引 */ charge(k: number): void;
  /** power 只影响弧高；depth 为沉到海面下多深 */ start(o: { x: number; z: number; depth: number; power?: number }): void;
  update(dt: number, a: AnglerPose, l: LineState): CastPhase;
  /** 饵的世界位置 */ readonly at: THREE.Vector3; readonly phase: CastPhase; cancel(): void;
}
/** 姿势里出手的那一刻（AnglerPose.k） */
const REL = 0.57;
export function createCastView(boat: BoatExt, ocean: Pick<OceanApi, 'heightAt' | 'disturb' | 'foam'>, fx: FxSystem): CastView {
  const at = new THREE.Vector3(), tip = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), v = new THREE.Vector3(); let ph: CastPhase = 'idle', t = 0, T = 1, hi = 1, depth = 3, k = 0, sw = 0, vs = 0, face = 0;
  const hang = (dt: number) => { boat.rodTip(tip); const w = tip.x * 0.7 + tip.z * 0.7; vs += (-(sw) * 38 - vs * 2.4 - (w - v.x) * 26) * Math.min(dt, 0.03); v.x = w; sw += vs * Math.min(dt, 0.03); sw = clamp(sw, -0.5, 0.5); at.set(tip.x + sw * 0.7, tip.y - Math.sqrt(Math.max(0.05, 0.42 - sw * sw)), tip.z + sw * 0.7); };
  return {
    at, get phase() { return ph; }, cancel() { ph = 'idle'; },
    charge(c) { if (ph !== 'charge') { ph = 'charge'; boat.rodTip(tip); v.x = tip.x * 0.7 + tip.z * 0.7; sw = vs = 0; } k = clamp(c) * REL * 0.62; },
    start(o) { to.set(o.x, 0, o.z); depth = o.depth; hi = 0.7 + 0.5 * (o.power ?? 0.6); if (ph !== 'charge') { k = 0; boat.rodTip(tip); v.x = tip.x * 0.7 + tip.z * 0.7; } ph = 'swing'; t = 0; from.x = k; },
    update(dt, a, l) {
      if (ph === 'idle') return ph; t += dt; a.mode = 'cast'; l.on = true; l.tension = 0.35; l.vib = 0; if (ph !== 'charge') { const o = boat.marks.stern, q = boat.head(tip); void o; if (ph === 'swing') { face = Math.atan2(-(to.x - q.x), -(to.z - q.z)); } a.face = face; }
      if (ph === 'charge') { a.k = k; hang(dt); }
      else if (ph === 'swing') { const D = 0.16 + 0.34 * (1 - from.x / REL), q = clamp(t / D); a.k = lerp(from.x, REL, q * q * (1.6 - 0.6 * q)); hang(dt); if (q >= 1) { ph = 'fly'; t = 0; boat.rodTip(from); at.copy(from); const d = Math.hypot(to.x - from.x, to.z - from.z); T = 0.42 + d * 0.03; hi = hi * (1 + d * 0.09); } }
      else if (ph === 'fly') { const q = clamp(t / T), y1 = ocean.heightAt(to.x, to.z), e = 1 - Math.pow(1 - q, 1.35); a.k = lerp(REL, 1, smooth(0, 0.8, q)); at.set(lerp(from.x, to.x, e), lerp(from.y, y1, q * q * 0.6 + q * 0.4) + hi * 4 * q * (1 - q), lerp(from.z, to.z, e)); l.tension = 0.06 + 0.1 * (1 - q); l.vib = 0.12 * (1 - q); if (q >= 1) { ph = 'sink'; t = 0; fx.play('splash', at, { v: 0.32 }); ocean.disturb(at.x, at.z, 0.4, 0.45); } }
      else { const q = clamp(t / 0.9), y1 = ocean.heightAt(to.x, to.z); a.mode = q > 0.5 ? 'wait' : 'cast'; a.k = 1; at.set(to.x, y1 - depth * (1 - Math.pow(1 - q, 2)), to.z); l.tension = 0.1 + 0.08 * q; if (q >= 1) ph = 'done'; }
      l.end.copy(at); return ph;
    },
  };
}
