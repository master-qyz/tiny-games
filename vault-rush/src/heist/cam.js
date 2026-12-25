// 俯视跟随镜头：速度前探、装车拉近、警报后更高更抖、开场扫视
import * as THREE from 'three';
import { clamp, damp, lerp, easeInOut } from '../core/util.js';

const PITCH = (52 * Math.PI) / 180;
/** 每种画面：横向前瞻(秒)、纵向前瞻(秒)、纵向偏移(米，正数 = 角色靠上) */
const LOOK = { p: [0.52, 0.3, 2.9], s: [0.36, 0.22, -0.75], d: [0.36, 0.34, 0.7] };
export class CamRig {
  constructor(S) {
    this.S = S; this.cam = new THREE.PerspectiveCamera(36, 1.6, 1, 220); this.t = new THREE.Vector3(S.grid.start.x, 0, S.grid.start.z); this.d = 19; this.lx = this.lz = 0; this.pitch = PITCH; this.path = null; this.zoom = 1;
  }
  _put(x, y, z, d, pitch = PITCH) { this.cam.position.set(x, y + Math.sin(pitch) * d, z + Math.cos(pitch) * d); this.cam.lookAt(x, y, z); }
  /** 画面类型：p 竖屏 | s 矮横屏(手机横放) | d 桌面 */
  get lay() { const e = this.S.engine; return e.h > e.w ? 'p' : e.h < 480 ? 's' : 'd'; }
  /** 竖屏拉远，保证左右至少看得到一段路 */
  base() { const e = this.S.engine, asp = e.w / e.h; return asp < 1 ? 18.5 * (1 + (e.portrait - 1) * 0.92) : asp > 1.9 ? 18.5 : 21; }
  /** 开场：从金库深处扫回玩家 */
  intro(from, dur) { this.path = { from, t: 0, dur }; }
  update(dt) {
    const S = this.S, P = S.player, B = this.base();
    if (this.path) {
      const p = this.path; p.t += dt; const hold = 0.7, k = easeInOut(clamp((p.t - hold) / (p.dur - hold), 0, 1));
      const x = lerp(p.from.x, P.pos.x, k), z = lerp(p.from.z, P.pos.z + this._bias(), k), d = B * (0.72 + 0.28 * k + Math.sin(k * Math.PI) * 0.35);
      this.t.set(x, 0, z); this.d = d; this._put(x, 0.4 * (1 - k), z, d, PITCH - (1 - k) * 0.16); if (p.t >= p.dur) this.path = null; return;
    }
    if (S.phase === 'leaving') { const v = S.van.root.position; this.t.x = damp(this.t.x, S.van.at.x, 3, dt); this.t.z = damp(this.t.z, Math.max(v.z - 1, S.van.at.z - 9), 3.4, dt); this.d = damp(this.d, B * 0.95, 2, dt); this._put(this.t.x, 0.5, this.t.z, this.d); return; }
    const dock = S.van.inZone(P.pos.x, P.pos.z, 1.2), heavy = P.held?.kind === 'pallet';
    const L = LOOK[this.lay]; this.lx = damp(this.lx, P.vx * L[0], 2.2, dt); this.lz = damp(this.lz, P.vz * L[1], 2.2, dt);
    const aim = P.held?.charge > 0 ? P.held.charge * 1.8 : 0, tx = P.pos.x + this.lx + Math.sin(P.yaw) * aim, tz = P.pos.z + this.lz + Math.cos(P.yaw) * aim + this._bias();
    this.t.x = damp(this.t.x, tx, 6, dt); this.t.z = damp(this.t.z, tz, 6, dt);
    let d = B * (dock ? 0.86 : heavy ? 1.1 : S.alarm ? 1.06 : 1) * (P.busy?.lock ? 0.78 : 1) * (S.phase === 'busted' ? 0.6 : 1); this.d = damp(this.d, d, S.phase === 'busted' ? 6 : 2.6, dt);
    const jit = S.alarm && S.phase === 'play' ? 0.035 : 0; this._put(this.t.x + Math.sin(S.t * 9.1) * jit, 0.6 + Math.sin(S.t * 7.3) * jit, this.t.z, this.d);
  }
  /** 竖屏时角色放在画面中上，给下方摇杆让位；矮横屏反过来往下放，避开顶部的倒计时和横幅 */
  _bias() { return LOOK[this.lay][2]; }
}
