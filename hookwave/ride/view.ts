// 三维里的东西：鱼、鱼影、抢鱼的大鱼、挂成一串的沙丁、水花，船与人在 crew.ts。只读模拟，不改模拟。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import { SPECIES_MAP } from '../src/data/species';
import type { FishView } from '../src/render/api';
import type { FrameInfo } from '../src/render/engine';
import type { FxLoop } from '../src/render/fx/index';
import { createFish } from '../src/render/fish/index';
import { Crew } from './crew';
import type { FishId, RideEvent, RideState } from './api';
import { FISH } from './spec';

interface Doll { v: FishView; id: FishId; len: number; busy: boolean }
const V = new THREE.Vector3(), W = new THREE.Vector3(), DIR = new THREE.Vector3();
const GOLD = '#ffd23f', AQUA = '#35f0ff';
export class RideView {
  /** 鱼嘴、鱼心、头尾两点（世界坐标），给镜头与界面用 */ readonly mouth = new THREE.Vector3(); readonly body = new THREE.Vector3(); readonly nose = new THREE.Vector3(); readonly tail = new THREE.Vector3(); readonly head = new THREE.Vector3();
  private pool: Doll[] = []; private fishDoll: Doll | null = null; private stealDoll: Doll | null = null; private shadeDolls = new Map<object, Doll[]>(); private mates: Doll[] = []; private wake: [FxLoop, FxLoop] | null = null; private run = 0; private last = new THREE.Vector3(); private liftK = 0; private cheer = 0; private shadeT = 0;
  readonly crew: Crew;
  constructor(private st: Stage) { this.crew = new Crew(st); }
  /** 先把鱼都做好，打的时候不卡 */
  warm() { for (const [id, n] of [['mahi', 3], ['whaleshark', 2], ['sardine', 1]] as const) for (let i = 0; i < n; i++) this.make(id); for (let i = 0; i < 8; i++) this.mates.push(this.make('sardine', 0)); }
  private make(id: FishId, detail: 0 | 1 | 2 = 2): Doll { const p = FISH[id], len = ((p.len[0] + p.len[1]) / 2) * p.big, v = createFish(SPECIES_MAP.get(id)!, len, { detail, seed: 3 + this.pool.length }); v.object.visible = false; this.st.engine.scene.add(v.object); const d = { v, id, len, busy: false }; if (detail) this.pool.push(d); return d; }
  private take(id: FishId): Doll { let d = this.pool.find((x) => x.id === id && !x.busy); d ??= this.make(id); d.busy = true; d.v.object.visible = true; for (const k of ['shadow', 'glow', 'gold'] as const) d.v.setFx(k, 0); return d; }
  private free(d: Doll | null) { if (d) { d.busy = false; d.v.object.visible = false; } }
  private put(d: Doll, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number) { const o = d.v.object; o.position.set(x, y, z); o.rotation.set(pitch, yaw, roll, 'YXZ'); o.scale.setScalar(size / d.len); o.updateMatrixWorld(true); }

  /** 世界时间的一帧，在 st.crew 之前 */
  place(s: RideState, f: FrameInfo) { this.crew.boat(s, f); this.fish(s, f); this.crew.man(s, f, this.mouth, this.cheer); this.steal(s, f); this.shades(s, f); }
  private fish(s: RideState, f: FrameInfo) {
    const st = this.st, q = s.fish; if (q && this.fishDoll?.id !== q.id) { this.free(this.fishDoll); if (this.stealDoll?.id === q.id) { this.fishDoll = this.stealDoll; this.stealDoll = null; } else this.fishDoll = this.take(q.id); } if (!q) { this.free(this.fishDoll); this.fishDoll = null; }
    const d = this.fishDoll, held = s.phase === 'caught' && !s.air?.over; this.cheer = held ? this.cheer + f.dt : 0; const act = q && (q.act === 'cut' || q.act === 'run' || q.act === 'charge') && q.phase === 'go';
    if (d && q) {
      const sea = st.seaAt(q.x, q.z), inWater = q.y < 0.3 && s.phase !== 'air' && !held; this.liftK = damp(this.liftK, inWater && q.y > -0.6 ? (act ? 0.16 : 0.09) + 0.05 * Math.sin(s.t * 9) : 0, 8, f.dt); let y = sea + q.y + this.liftK * q.draw; let { x, z } = q, yaw = q.yaw, pitch = q.pitch, roll = q.roll;
      if (held) { st.boat.head(this.head); const k = smooth(0, 0.35, this.cheer); x = this.head.x; z = this.head.z; y = this.head.y + lerp(0.1, 0.62 + q.draw * 0.1, k); yaw = s.ref + 0.95 + Math.sin(this.cheer * 14) * 0.12; pitch = -0.15 + Math.sin(this.cheer * 19) * 0.1; roll = 0.3; }
      const size = held && q.id === 'mahi' ? q.draw * 0.86 : q.draw; this.put(d, x, y, z, yaw, pitch, roll, size); const sp = Math.hypot(q.vx, q.vz), anim = held ? 'shake' : s.phase === 'air' || q.y > 0.5 ? 'leap' : q.daze > 0 ? 'limp' : 'dash';
      d.v.update(f, { speed: held ? 6 : sp, turn: 0, jaw: held ? 0.9 : s.phase === 'air' ? 0.8 : 0.35, anim, limp: s.phase === 'dizzy' ? 0.35 : 0, hurt: q.phase === 'win' ? 0.6 : 0 }); d.v.setFx('glow', clamp(q.flash * 0.9)); this.put(d, x, y, z, yaw, pitch, roll, size);
      this.body.set(x, y, z); d.v.mouth(this.mouth); DIR.set(0, 0, -1).applyQuaternion(d.v.object.quaternion); this.nose.copy(this.body).addScaledVector(DIR, size * 0.5); this.tail.copy(this.body).addScaledVector(DIR, -size * 0.5);
      this.trail(s, f, sp, inWater); this.string(s, f, held);
    } else { this.stopWake(); for (const m of this.mates) m.v.object.visible = false; }
  }
  /** 鱼身边的水：一路犁开 */
  private trail(s: RideState, f: FrameInfo, sp: number, wet: boolean) {
    const st = this.st, q = s.fish!, k = wet && q.y > -0.8 ? clamp(sp / 14) * clamp(0.35 + q.draw * 0.22, 0.4, 1.7) : 0; if (k > 0.05) { this.wake ??= [st.fx.loop('spray'), st.fx.loop('spray')]; DIR.set(Math.cos(q.yaw), 0, -Math.sin(q.yaw)); for (const i of [0, 1]) { const l = this.wake[i]!; l.at.copy(this.body).addScaledVector(DIR, (i ? 1 : -1) * q.draw * 0.1); l.at.y = st.seaAt(l.at.x, l.at.z); l.v = k * (q.phase === 'go' && q.act !== 'swim' ? 1 : 0.7); } } else this.stopWake();
    this.run += Math.hypot(this.body.x - this.last.x, this.body.z - this.last.z); this.last.copy(this.body); if (this.run > 0.7) { this.run = 0; if (q.y < 0.4) { const r = clamp(q.draw * 0.35, 0.5, 3.2); st.ocean.disturb(this.body.x, this.body.z, r, 0.32); st.ocean.foam(this.tail.x, this.tail.z, r * 0.9, 0.75); } }
    void f;
  }
  private stopWake() { if (this.wake) { for (const l of this.wake) l.stop(); this.wake = null; } }
  /** 沙丁一串：顺着线往船这边挂着；上天散成一场鱼雨 */
  private string(s: RideState, f: FrameInfo, held: boolean) {
    const q = s.fish!, st = this.st; this.mates.forEach((m, i) => {
      const on = q.id === 'sardine' && i < q.mates; m.v.object.visible = on; if (!on) return; const p = this.mates[i]!, k = (i + 1) / 10, w = Math.sin(s.t * 7 + i * 1.9), size = q.draw * (0.85 + 0.12 * Math.sin(i * 5));
      if (held) { const t = this.cheer, a = i * 2.4 + 0.5, r = 0.45 + (i % 4) * 0.42, fall = Math.max(0, 3.2 + (i % 3) * 0.9 - t * (3.6 + (i % 2))), hit = fall <= 0; W.set(st.pose.x + Math.cos(a) * r, 0, st.pose.z + Math.sin(a) * r); this.put(p, W.x, st.pose.y + 0.5 + fall + (hit ? Math.abs(Math.sin(t * 9 + i)) * 0.35 : 0), W.z, i * 1.7 + t * 3, hit ? 0.2 : -0.7, i + t * 5, size); }
      else if (s.phase === 'air') { const u = clamp(s.air!.t / s.air!.dur), sp = Math.sin(Math.PI * u) * 1.5, a = i * 2.4; this.put(p, this.body.x + Math.cos(a) * sp * (1 + (i % 3) * 0.3), Math.max(st.seaAt(this.body.x, this.body.z), this.body.y + Math.sin(a * 1.7) * sp * 0.6), this.body.z + Math.sin(a) * sp, i + s.t * 4, Math.sin(s.t * 3 + i) * 0.8, s.t * 6 + i, size); }
      else { V.lerpVectors(this.body, st.tip, k * 0.72); const h = st.seaAt(V.x, V.z); this.put(p, V.x + Math.cos(q.yaw) * w * 0.35, Math.max(h + 0.05, Math.min(V.y - 0.3, h + 0.25 + 0.3 * Math.abs(w)) + (q.y > 0.3 ? q.y * (1 - k) : 0)), V.z - Math.sin(q.yaw) * w * 0.35, q.yaw + w * 0.4, 0.25 * w, w, size); }
      p.v.update(f, { speed: 9, turn: 0, jaw: 0.5, anim: 'dash' });
    });
  }
  private steal(s: RideState, f: FrameInfo) {
    const q = s.air?.steal; if (!q || q.k <= 0.02) { this.free(this.stealDoll); this.stealDoll = null; return; } if (!this.stealDoll) this.stealDoll = this.take(q.id); const d = this.stealDoll, y = this.st.seaAt(q.x, q.z) + q.y; d.v.setFx('shadow', q.go ? 0 : 0.85); this.put(d, q.x, y, q.z, q.yaw, q.pitch, 0, q.draw); d.v.update(f, { speed: 8, turn: 0.4, jaw: q.go ? 1 : 0.1, anim: q.go ? 'leap' : 'dash' }); this.put(d, q.x, y, q.z, q.yaw, q.pitch, 0, q.draw);
    if (!q.go && (this.shadeT += f.dt) > 0.16) { this.shadeT = 0; this.st.ocean.disturb(q.x, q.z, q.draw * 0.3, 0.25 * q.k); }
  }
  /** 找得到的鱼：都在水面上闹腾，老远就看得见 */
  private shades(s: RideState, f: FrameInfo) {
    for (const [q, ds] of this.shadeDolls) if (!s.shades.includes(q as never)) { for (const d of ds) this.free(d); this.shadeDolls.delete(q); }
    for (const q of s.shades) {
      let ds = this.shadeDolls.get(q); if (!ds) this.shadeDolls.set(q, (ds = Array.from({ length: q.id === 'sardine' ? 3 : 1 }, () => this.take(q.id)))); const p = FISH[q.id], size = ((p.len[0] + p.len[1]) / 2) * p.big, st = this.st;
      ds.forEach((d, i) => { const T = q.id === 'whaleshark' ? 7 : q.id === 'mahi' ? 2.6 : 0.9 + i * 0.15, u = ((s.t + i * 1.31) / T) % 1, air = q.id === 'whaleshark' ? 0 : q.id === 'mahi' ? 0.42 : 0.6, k = u < air ? u / air : -1, hi = q.id === 'mahi' ? 1.3 : 0.75, a = i * 2.1 + q.yaw, r = q.id === 'sardine' ? 1.1 : 0, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, h = st.seaAt(x, z), y = k >= 0 ? 4 * hi * k * (1 - k) - 0.1 : q.id === 'whaleshark' ? 0.1 + 0.25 * Math.sin(s.t) : -0.5;
        this.put(d, x, h + y - (1 - q.k) * 2, z, q.yaw + (q.id === 'sardine' ? i * 1.2 : 0), k >= 0 ? (0.5 - k) * 1.8 : 0, 0, size * (0.4 + 0.6 * q.k)); d.v.update(f, { speed: 4, turn: 0, jaw: 0.1, anim: k >= 0 ? 'leap' : 'swim' });
        const was = d as Doll & { up?: boolean }, up = k >= 0; if (up !== !!was.up) { was.up = up; if (q.k > 0.7) { st.fx.play('splash', V.set(x, h, z), { v: q.id === 'mahi' ? 0.9 : 0.35 }); st.ocean.foam(x, z, size * 0.4, 0.6); } } if (q.id === 'whaleshark' && f.frame % 9 === 0) { st.ocean.foam(x, z, 2.2, 0.6); st.ocean.disturb(x, z, 2.6, 0.35); } });
    }
  }
  /** 一次性的水花与光 */
  event(e: RideEvent, s: RideState) {
    const fx = this.st.fx, st = this.st, at = (x: number, z: number, y = 0) => V.set(x, st.seaAt(x, z) + y, z);
    switch (e.k) {
      case 'plop': fx.play('splash', at(e.x, e.z), { v: 0.7 }); break;
      case 'leave': fx.play('breach', at(e.x, e.z), { v: e.size, dir: W.set(0, 1, 0) }); break;
      case 'splash': fx.play('splash', at(e.x, e.z), { v: e.size }); break;
      case 'slam': fx.play('splash', at(e.x, e.z), { v: e.size * 1.3 }); st.ocean.foam(e.x, e.z, e.size * 1.6, 1); st.ocean.disturb(e.x, e.z, e.size, 1); break;
      case 'win': fx.play('perfect', this.body, { color: GOLD }); break; case 'boost': fx.play('splash', at(s.boat.x, s.boat.z), { v: 1.6 }); break;
      case 'ram': case 'over': fx.play('splash', at(s.boat.x, s.boat.z), { v: 2.4 }); break; case 'bump': fx.play('splash', at(e.x, e.z), { v: 1.2 }); break; case 'land': if (e.v > 0.25) fx.play('splash', at(s.boat.x, s.boat.z), { v: 0.8 + e.v * 1.6 }); break;
      case 'bounce': fx.play('splash', at(e.x, e.z), { v: 1.4 }); break; case 'toss': fx.play('splash', at(s.boat.x, s.boat.z), { v: 1.6 }); if (e.full) fx.play('perfect', this.body, { color: AQUA }); break;
      case 'steal': fx.play('perfect', this.body, { color: '#ff4d5e' }); break; case 'catch': if (!s.air?.over) { fx.play('splash', at(s.boat.x, s.boat.z), { v: 2.2 }); st.ocean.disturb(s.boat.x, s.boat.z, 2.6, 1); st.ocean.foam(s.boat.x, s.boat.z, 3.2, 0.9); } break; case 'wave': for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; fx.play('splash', at(s.boat.x + Math.cos(a) * 6, s.boat.z + Math.sin(a) * 6), { v: 2.4 }); } break;
    }
  }
}
