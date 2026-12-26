// 镜头构图：给定要看的东西多大、屏幕哪块区域空着，自动算距离与视口偏移。标题、基地、结算共用。
import * as THREE from 'three';
import { damp, dampAngle, clamp } from '../core/util.js';

export class Rig {
  constructor(camera) {
    this.cam = camera; this.fov = 34;
    this.cur = { x: 0, y: 1, z: 0, yaw: 0, pitch: 0.2, d: 12, ox: 0, oy: 0 };
    this.to = { ...this.cur }; this.shot = null; this.rect = null; this.W = this.H = 1; this.punch = 0; this.t = 0; this.rate = 3.2; this.sway = 1; this.nx = this.ny = 0; // nx/ny：外部给的微小偏转（鼠标视差）
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.still = true;
  }
  /** shot: {look:[x,y,z], yaw, pitch, w, h, fov, min, near} —— w/h 为要完整放进空白区的世界尺寸(米)；near 镜头最远退到多少米 */
  aim(shot, now = false) { this.shot = shot; this.solve(); if (now) Object.assign(this.cur, this.to); }
  /** rect: 屏幕上露出 3D 的矩形(像素) */
  frame(W, H, rect, now = false) { this.W = Math.max(1, W); this.H = Math.max(1, H); this.rect = rect; this.solve(); if (now) Object.assign(this.cur, this.to); }
  solve() {
    const s = this.shot, r = this.rect; if (!s || !r) return;
    let fov = s.fov || 34;
    const tan = Math.tan((fov * Math.PI) / 360), asp = this.W / this.H;
    let d = Math.max((s.w * this.W) / (2 * tan * asp * Math.max(40, r.w)), (s.h * this.H) / (2 * tan * Math.max(40, r.h)));
    if (s.near && d > s.near) { fov = (Math.atan((tan * d) / s.near) * 360) / Math.PI; d = s.near; } // 窄条画面里不能一味后退（会退到柱子、吊灯后面），改用更广的镜头
    this.fov = fov;
    Object.assign(this.to, { x: s.look[0], y: s.look[1], z: s.look[2], yaw: s.yaw || 0, pitch: s.pitch ?? 0.2, d: clamp(d, s.min || 3, s.max || 40), ox: this.W / 2 - (r.x + r.w / 2), oy: this.H / 2 - (r.y + r.h / 2) });
  }
  kick(a = 0.06) { this.punch = Math.min(0.14, this.punch + a); }
  update(dt) {
    const c = this.cur, t = this.to, k = this.rate; this.t += dt;
    for (const n of ['x', 'y', 'z', 'pitch', 'd', 'ox', 'oy']) c[n] = damp(c[n], t[n], k, dt);
    c.yaw = dampAngle(c.yaw, t.yaw, k, dt);
    this.punch = damp(this.punch, 0, 6, dt);
    const S = this.still ? 0 : this.sway, T = this.t; // 手持感：两组不同频率叠加，外加极慢的推拉
    const yaw = c.yaw + this.nx + (Math.sin(T * 0.21) * 0.035 + Math.sin(T * 0.83 + 2) * 0.004) * S, pitch = c.pitch + this.ny + (Math.sin(T * 0.17 + 1) * 0.012 + Math.sin(T * 0.71) * 0.002) * S, d = c.d * (1 - this.punch) * (1 + Math.sin(T * 0.13) * 0.012 * S);
    const cp = Math.cos(pitch), cam = this.cam;
    cam.fov = this.fov;
    cam.position.set(c.x + Math.sin(yaw) * cp * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * cp * d);
    cam.up.set(0, 1, 0); cam.lookAt(c.x, c.y, c.z);
    cam.setViewOffset(this.W, this.H, c.ox, c.oy, this.W, this.H);
  }
}

/** 海报用平涂材质（不受光照与色调映射影响，颜色所见即所得） */
export const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, ...o });
/** 放射光芒：一圈三角扇，朝 +Z */
export function sunburst(radius, color, n = 14, inner = 0) {
  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2;
    pos.push(Math.cos(a) * inner, Math.sin(a) * inner, 0, Math.cos(a) * radius, Math.sin(a) * radius, 0, Math.cos(b) * radius, Math.sin(b) * radius, 0);
    if (inner) pos.push(Math.cos(a) * inner, Math.sin(a) * inner, 0, Math.cos(b) * radius, Math.sin(b) * radius, 0, Math.cos(b) * inner, Math.sin(b) * inner, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Mesh(g, flat(color, { depthWrite: false }));
}
/** 70 年代条纹太阳：圆盘被几道越来越宽的横缝切开 */
export function stripedSun(r, color, cuts = 7) {
  const pos = [], N = 40;
  const seg = (y1, y0) => { // 从 y1 到 y0 的圆弧带
    for (let i = 0; i < N; i++) {
      const a = y1 + ((y0 - y1) * i) / N, b = y1 + ((y0 - y1) * (i + 1)) / N, xa = Math.sqrt(Math.max(0, r * r - a * a)), xb = Math.sqrt(Math.max(0, r * r - b * b));
      pos.push(-xa, a, 0, -xb, b, 0, xb, b, 0, -xa, a, 0, xb, b, 0, xa, a, 0);
    }
  };
  let top = r, band = r * 0.6, gap = r * 0.035;
  for (let i = 0; i <= cuts && top > -r; i++) { const bot = Math.max(-r, top - band); seg(top, bot); top = bot - gap; band = r * Math.max(0.07, 0.25 - i * 0.03); gap *= 1.45; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Mesh(g, flat(color, { depthWrite: false }));
}
