/** 第三人称镜头：环绕、远端转俯视并前移视点、越肩、防穿地形与建筑、视场微动 */
import type * as THREE from 'three';
import { angDiff, clamp, lerp, smooth } from '../../shared/math';
import type { Col } from '../../shared/physics';
import { RISE } from '../../shared/constants';
import type { WorldInfo } from '../state';
import { castCols, castTerrain } from './ray';

export const MIN_DIST = 2.5, MAX_DIST = 22;
/** 镜头只被墙体/遗迹/建筑阻挡，树木、NPC、召唤物不阻挡 */
const thin = (c: Col) => c.t === 'circ' || c.y1 - c.y0 < 0.12;
export class CameraRig {
  yaw = 0; pitch = 0.32; dist = 6.2; /** 实际显示距离 */ real = 6.2;
  teaching?: { side: number; yaw: number };
  private want = 6.2; private px = 0; private py = 0; private pz = 0; private side = 0.55; private fov = 62; private kickV = 0; private fresh = true; private far = 0; private lift = 0; private tYaw?: number;
  /** 镜头近来实际能退开的距离 */ private room = 6.2;
  /** 俯视程度 0..1 */
  top = 0;
  constructor(public cam: THREE.PerspectiveCamera) {}
  /** 特写：镜头绕到主角面前慢慢环绕，到时或 endSpot 后平滑还原；不改动 yaw，松手后视角与操作方向如旧 */
  private sp: { t: number; k: number; dur: number; d: number } | null = null;
  get spotting() { return !!this.sp; }
  spot(dur: number, yaw: number) { this.sp = { t: 0, k: 0, dur, d: angDiff(this.yaw, yaw) }; }
  /** 特写机位在该方位能退开多远（环绕途中的两头取近者） */
  clear(w: WorldInfo, x: number, y: number, z: number, yaw: number) { let r = 2.8; for (const a of [yaw, yaw - 0.55]) { const h = castCols(w.cols, x, y + 1.02, z, -Math.sin(a), 0.1, -Math.cos(a), 3.1, thin, 0.12), g = castTerrain(w.terrain, x, y + 1.02, z, -Math.sin(a), 0.1, -Math.cos(a), 3, false, 0.28); r = Math.min(r, h ? h.t - 0.22 : r, g >= 0 ? g - 0.1 : r); } return r; }
  /** 变身那套动作的镜头：t 是时间轴上的秒数。蓄力时缓缓推近两成、压低一点，展开那一瞬视场外扩，触地后 0.3 秒内还原；只动远近、俯角与视场，朝向不变 */
  private rz: { t: number } | null = null;
  rise(at: number) { this.rz = { t: at }; }
  endRise() { this.rz = null; }
  private near = 0; private wide = 0;
  endSpot() { if (this.sp) this.sp.dur = Math.min(this.sp.dur, this.sp.t); }
  reset() { this.fresh = true; }
  zoom(d: number) { this.want = clamp(this.want * Math.exp(d * 0.13), MIN_DIST, MAX_DIST); }
  get distance() { return this.want; }
  setDist(d: number) { this.want = clamp(d, MIN_DIST, MAX_DIST); }
  rotate(dx: number, dy: number) { this.yaw = angDiff(0, this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.95, 1.4); }
  /** 缓慢把镜头转向某方向（锁定目标） */
  steer(yaw: number, k: number) { this.yaw = angDiff(0, this.yaw + angDiff(this.yaw, yaw) * k); }
  /** 视场脉冲：正=外扩（冲刺） 负=收紧（出招） */
  kick(v: number) { this.kickV = clamp(this.kickV + v, -10, 16); }
  /** 有效俯仰：距离越远越趋于俯视 */
  get tilt() { return lerp(this.pitch, clamp(this.pitch, 0.62, 1.32), this.top); }
  update(dt: number, w: WorldInfo, x: number, y: number, z: number, o: { fov: number; aim: boolean; build: boolean; speed: number; lift: number; /** 骑着时再退开这么远 */ far?: number }) {
    const k = (r: number) => 1 - Math.exp(-r * dt), t = w.terrain; this.far = lerp(this.far, o.far ?? 0, k(4)); this.lift = lerp(this.lift, o.lift, k(6)); let e = 0, yaw = this.yaw; const S = this.sp;
    if (S) { S.t += dt; S.k = clamp(S.k + (S.t < S.dur ? dt / 0.55 : -dt / 0.35), 0, 1); e = smooth(0, 1, S.k); yaw += (S.d - S.t * 0.15) * e; if (S.t >= S.dur && S.k <= 0) this.sp = null; }
    let nz = 0, wz = 0; const Z = this.rz; if (Z) { Z.t += dt; const t = Z.t; nz = t < RISE.leap ? smooth(0, RISE.leap, t) : t < RISE.open ? 1 - smooth(RISE.leap, RISE.open + 0.06, t) * 0.7 : 0.3 * (1 - smooth(RISE.drop, RISE.land + 0.25, t)); wz = t < RISE.leap ? -2.5 * smooth(0, RISE.leap, t) : t < RISE.open + 0.04 ? -2.5 + 9 * smooth(RISE.leap, RISE.open + 0.04, t) : 6.5 * (1 - smooth(RISE.open + 0.1, RISE.land + 0.2, t)); if (t > RISE.end) this.rz = null; } this.near = lerp(this.near, nz, k(24)); this.wide = lerp(this.wide, wz, k(30));
    this.dist = lerp(this.dist, lerp(o.aim ? Math.min(this.want, 4) : this.want + this.far, 2.8, e), k(11)); 
    this.room = this.fresh ? this.want : lerp(this.room, this.real, k(this.real < this.room ? 12 : 3)); this.top = smooth(8.5, 18, Math.min(this.dist, this.room * 1.8));   // 在屋里、洞里被挡近时不按俯视前移视点，否则主角会跑出画面
    if (this.fresh || Math.hypot(x - this.px, z - this.pz) > 25) { this.px = x; this.py = y; this.pz = z; this.dist = this.want; this.real = this.dist; } else { const f = Math.hypot(x - this.px, z - this.pz) > 2.5 ? 26 : 20; this.px = lerp(this.px, x, k(f)); this.pz = lerp(this.pz, z, k(f)); this.py = lerp(this.py, y, k(13)); }
    const p = lerp(this.tilt, 0.1, e) - this.near * 0.07 * (1 - this.top), cp = Math.cos(p), sp = Math.sin(p), sy = Math.sin(yaw), cy = Math.cos(yaw);   // 视线方向 = (sy*cp, -sp, cy*cp)
    this.side = lerp(this.side, o.build ? 0 : this.teaching ? this.teaching.side : o.aim ? 0.85 : 0.5 * (1 - this.top) * (1 - e) * clamp(this.dist / 5, 0.6, 1), k(8));
    const ahead = this.dist * 0.24 * this.top, head = lerp(1.5 + this.lift + (1 - this.top) * 0.12, 1.02, e); let hx = this.px, hy = this.py + head, hz = this.pz; const rx = -cy, rz = sy;   // 右方向（面朝 yaw 时）
    // 先把视点从头顶推向肩侧/前方，再向后拉远，两段都做防穿
    let ox = rx * this.side + sy * ahead, oz = rz * this.side + cy * ahead; const ol = Math.hypot(ox, oz);
    if (ol > 0.01) { const h = castCols(w.cols, hx, hy, hz, ox / ol, 0, oz / ol, ol + 0.25, thin); const g = castTerrain(t, hx, hy + this.top * 4, hz, ox / ol, 0, oz / ol, ol + 0.35, false, 0.3), m = Math.min(h ? h.t - 0.25 : ol, g >= 0 ? g - 0.35 : ol); if (m < ol) { const f = Math.max(0, m) / ol; ox *= f; oz *= f; } hx += ox; hz += oz; if (this.top > 0.01) hy = lerp(hy, Math.max(hy, t.height(hx, hz) + 1), this.top); }
    const dx = -sy * cp, dy = sp, dz = -cy * cp; let d = this.dist * (1 - this.near * 0.2); const h = castCols(w.cols, hx, hy, hz, dx, dy, dz, d + 0.3, thin, 0.12); if (h) d = Math.min(d, h.t - 0.22);
    const g = castTerrain(t, hx, hy, hz, dx, dy, dz, d + 0.2, false, 0.28); if (g >= 0) d = Math.min(d, g - 0.1); d = Math.max(0.12, d);
    this.real = this.fresh || d < this.real ? d : lerp(this.real, d, k(7));   // 被挡立即拉近（慢一拍就会穿墙闪一下），放开后再缓缓退远
    this.fresh = false;
    const c = this.cam; c.position.set(hx + dx * this.real, hy + dy * this.real, hz + dz * this.real); const wt = t.water; if (wt !== null && Math.abs(c.position.y - wt) < 0.25) c.position.y = wt + (c.position.y >= wt ? 0.25 : -0.25);
    c.rotation.order = 'YXZ'; c.rotation.set(-p, yaw + Math.PI, 0);
    this.kickV *= Math.exp(-5.5 * dt); const f = clamp(o.fov + this.kickV + clamp((o.speed - 5.5) * 1.5, 0, 8) - (o.aim ? 9 : 0), 30, 110); this.fov = lerp(this.fov, f, k(9)); const fv = clamp(this.fov + this.wide, 30, 112); if (Math.abs(c.fov - fv) > 0.02) { c.fov = fv; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
}
