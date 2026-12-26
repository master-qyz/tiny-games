// 船与海的接触：船首飞沫、两舷白线、船尾航迹、砸浪与上浪。航行与搏鱼共用；数值按船长与航速折算，只写一处。
import * as THREE from 'three';
import { clamp, smooth } from '../../core/math';
import type { OceanApi } from '../api';
import type { FxLoop, FxSystem } from './index';

export interface HullMarks { bow: THREE.Vector3; stern: THREE.Vector3; portBow: THREE.Vector3; starBow: THREE.Vector3; portMid: THREE.Vector3; starMid: THREE.Vector3; portAft: THREE.Vector3; starAft: THREE.Vector3 }
/** slam / wet 取自 RideState，只在发生那一帧 >0；yaw 为船头朝向；speed 米每秒，可为负 */
export interface HullPose { speed: number; yaw: number; len: number; beam: number; slam?: number; wet?: number }
export interface HullFx { update(dt: number, m: HullMarks, p: HullPose): void; stop(): void }

export function createHullFx(fx: FxSystem, ocean: OceanApi): HullFx {
  const at = new THREE.Vector3(), dir = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0); let run = 0, n = 0, port: FxLoop | null = null, star: FxLoop | null = null, idle = 0;
  const sea = (x: number, z: number) => ocean.heightAt(x, z);
  return {
    update(dt, m, p) {
      const v = Math.abs(p.speed), k = smooth(0.7, 8.5, v), size = 0.55 + p.len * 0.03; dir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
      if (k > 0.03) { port ??= fx.loop('spray'); star ??= fx.loop('spray'); for (const [l, a, b] of [[port, m.bow, m.portBow], [star, m.bow, m.starBow]] as const) { l.at.lerpVectors(a, b, 0.35); l.at.y = sea(l.at.x, l.at.z); l.v = k * size * 0.8; } } else if (port) { port.stop(); star!.stop(); port = star = null; }
      // 按走过的距离盖印，快慢都连成线；瞬移（换场）不拉长条
      const d = Math.hypot(m.stern.x - last.x, m.stern.z - last.z); last.copy(m.stern); if (d < 8) run += d; const step = Math.max(0.55, p.beam * 0.32);
      for (let i = 0; run > step && i < 4; i++) { run -= step; n++; const e = n & 1 ? 1 : -1, w = p.beam * 0.34;
        ocean.disturb(m.stern.x - dir.z * e * w * 0.4, m.stern.z + dir.x * e * w * 0.4, p.beam * 0.4, 0.05 + 0.2 * k); if (k > 0.02) ocean.foam(m.stern.x + dir.x * 0.3 - dir.z * e * w, m.stern.z + dir.z * 0.3 + dir.x * e * w, p.beam * 0.46, 0.22 + 0.62 * k);
        const b = e > 0 ? m.starBow : m.portBow, a = e > 0 ? m.starAft : m.portAft; ocean.disturb(b.x, b.z, 0.5 + p.beam * 0.12, 0.12 + 0.34 * k); if (k > 0.05) { ocean.foam(b.x, b.z, 0.55 + p.beam * 0.12, 0.35 * k); ocean.foam(a.x, a.z, 0.5 + p.beam * 0.1, 0.22 * k); } }
      if (v < 0.8) { idle += dt; if (idle > 0.9) { idle = 0; n++; const b = n % 3 ? (n & 1 ? m.starMid : m.portMid) : m.bow; ocean.disturb(b.x, b.z, 0.5, 0.07); } } // 停着也在晃，船舷边总有一圈圈小波
      if (p.slam) { const s = p.slam; at.copy(m.bow).addScaledVector(dir, 0.2); at.y = sea(at.x, at.z); for (const e of [-1, 1]) { const q = e < 0 ? m.portBow : m.starBow; fx.play('bow', new THREE.Vector3().lerpVectors(at, q, 0.4).setY(at.y), { v: (0.6 + 1.5 * s) * size, dir: new THREE.Vector3(dir.x * 0.6 - dir.z * e, 0, dir.z * 0.6 + dir.x * e) }); } ocean.foam(at.x, at.z, p.beam * (0.6 + s), 0.5 + 0.5 * s); ocean.disturb(at.x, at.z, p.beam * 0.6, 0.5 + s); if (s > 0.35) fx.lens.hit(s * 0.7); }
      if (p.wet) { fx.play('splash', at.copy(m.bow).setY(sea(m.bow.x, m.bow.z)), { v: 0.6 + p.wet * 2 * size, dir: dir.clone().negate() }); fx.lens.hit(clamp(p.wet)); }
    },
    stop() { port?.stop(); star?.stop(); port = star = null; run = 0; last.set(1e9, 0, 0); },
  };
}
