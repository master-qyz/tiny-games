// 俯视跟随镜头：速度前探、装车拉近、安保到了以后更高更抖；进场演出的机位由 breakin.js 给
import * as THREE from 'three';
import { OVER } from '../data/tune.js';
import { clamp, damp } from '../core/util.js';

const PITCH = (52 * Math.PI) / 180;
/** 每种画面：横向前瞻(秒)、纵向前瞻(秒)、纵向偏移(米，正数 = 角色靠上)、站在车尾和门口时再往银行里偏多少米 */
const LOOK = { p: [0.52, 0.3, 2.9, 1.3], s: [0.36, 0.22, -0.75, 1.5], d: [0.36, 0.34, 0.7, 2.4] };
const ZERO = { x: 0, z: 0 };
const ramp = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
export class CamRig {
  constructor(S) {
    this.S = S; this.cam = new THREE.PerspectiveCamera(36, 1.6, 1, 220); this.t = new THREE.Vector3(S.grid.start.x, 0, S.grid.start.z); this.d = 19; this.lx = this.lz = 0; this.b = null; this.origin = new THREE.Vector3(); this.framed = false; this.o = { x: 0, z: 0 };
  }
  _put(x, y, z, d, pitch = PITCH) { this.cam.position.set(x, y + Math.sin(pitch) * d, z + Math.cos(pitch) * d); this.cam.lookAt(x, y, z); }
  /** 画面类型：p 竖屏 | s 矮横屏(手机横放) | d 桌面 */
  get lay() { const e = this.S.engine; return e.h > e.w ? 'p' : e.h < 480 ? 's' : 'd'; }
  /** 竖屏拉远，保证左右至少看得到一段路 */
  base() { const e = this.S.engine, asp = e.w / e.h; return asp < 1 ? 18.5 * (1 + (e.portrait - 1) * 0.92) : asp > 1.9 ? 18.5 : 21; }
  /** 演出机位：直接给镜头位置和注视点。t / d 一并更新，影子剔除和景深都看它们 */
  shot(p, t, fov) { this.framed = false; this.cam.position.copy(p); this.lens(fov); this.cam.lookAt(t); this.t.set(t.x, 0, t.z); this.d = p.distanceTo(t); }
  lens(fov) { if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } }
  /** 立刻回到主角头顶 */
  home() { this.framed = false; const P = this.S.player.pos; this.lx = this.lz = 0; this.t.set(P.x, 0, P.z + this._bias()); this.d = this.base(); this._put(this.t.x, 0.6, this.t.z, this.d); }
  update(dt) {
    const S = this.S, P = S.player, B = this.base(); if (S.phase === 'intro') return;
    // 构图只借当前帧，不能把推镜头的距离攒进下一帧的跟随惯性。
    if (this.framed) { this.t.copy(this.origin); this.d = this.dist; this.framed = false; }
    if (S.phase === 'leaving') { const v = S.van.root.position; this.t.x = damp(this.t.x, S.van.at.x, 3, dt); this.t.z = damp(this.t.z, Math.max(v.z - 1, S.van.at.z - 9), 3.4, dt); this.d = damp(this.d, B * 0.95, 2, dt); this._put(this.t.x, 0.5, this.t.z, this.d); return; }
    const air = P.airPose || (P.busy?.air && P.busy);
    if (air) { this.t.copy(P.ch.root.position); this.d = damp(this.d, B * (air.zoom || 1), 6, dt); this._put(this.t.x, this.t.y + .6, this.t.z, this.d); return; }
    const dock = (P.held || P.bag.length > 0) && S.van.inZone(P.pos.x, P.pos.z, 1.2) /* 手里有货才拉近；卸完就拉开，好挑下一趟走哪条路 */, heavy = !!P.held?.p;
    const L = LOOK[this.lay]; this.lx = damp(this.lx, P.vx * L[0], 2.2, dt); this.lz = damp(this.lz, P.vz * L[1], 2.2, dt);
    const rat = P.charge > 0 && S.input.aimBy === 'mouse' /* 鼠标瞄着的时候镜头别自己往前挪，光标底下的地面会跟着跑 */, N = S.carry?.toss.look(dt) || ZERO /* 扛着钱袋：往锁着的目标那头让一点 */, aim = P.charge > 0 && !rat && !N.on ? P.charge * 1.8 : 0, tx = P.pos.x + this.lx + N.x + Math.sin(P.yaw) * aim, tz = P.pos.z + this.lz + N.z + Math.cos(P.yaw) * aim + this._bias(dt);
    const o = S.phase === 'play' && (rat || !(P.charge > 0)) ? S.input.push(this.o, this.lay === 'p', !P.held && !P.bag.length) : ZERO; this.t.x = damp(this.t.x, tx + o.x, 6, dt); this.t.z = damp(this.t.z, tz + o.z, 6, dt); // 右摇杆、鼠标推镜头；蓄力瞄准时不推
    let d = B * (dock ? 0.86 : heavy ? 1.1 : S.alarm ? 1.06 : 1) * (P.busy?.lock ? 0.78 : 1) * (S.phase === 'busted' ? 0.6 : 1); d *= S.mult.get('cam'); this.d = damp(this.d, d, S.phase === 'busted' ? 6 : 2.6, dt);
    if (this.compose && S.phase === 'play') { this.framed = true; this.origin.copy(this.t); this.dist = this.d; this.compose(this, PITCH); }
    const jit = S.alarm && S.phase === 'play' ? 0.035 : 0; this._put(this.t.x + Math.sin(S.t * 9.1) * jit, 0.6 + Math.sin(S.t * 7.3) * jit, this.t.z, this.d);
  }
  /**
   * 竖屏时角色放在画面中上，给下方摇杆让位；矮横屏反过来往下放，避开顶部的倒计时和横幅。
   * 站在车尾和门口时再往银行里偏：该看的是下一趟走哪条路，不是停车场；手里有货时少偏一点，车尾要看得清。第一次用或不给 dt 就立刻到位
   */
  _bias(dt) {
    const S = this.S, P = S.player, L = LOOK[this.lay], u = P.pos.z - S.grid.front.z, k = L[3] * ramp(-7, -4, u) * (1 - ramp(1.5, 7, u)) * (P.held || P.bag.length ? 0.45 : 1);
    // 车顶别顶到倒计时下面。只在卸货区让一点镜头，离开时平滑回到原位。
    const v = S.van, near = v?.roof?.used ? ramp(OVER.far, OVER.near, Math.hypot(P.pos.x-v.at.x,P.pos.z-v.at.rear)) : 0;
    const bias = k + near*(OVER.dock-L[2]-k);
    return L[2] + (this.b = dt && this.b !== null ? damp(this.b,bias,2.4,dt) : bias);
  }
}
