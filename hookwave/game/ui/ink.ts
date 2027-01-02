// 画在海面上的两样白印：鱼跟前那几道朝一边流的尖角（左手照着往那边推），和「把船开到这儿」的淡圈。
// 用盖在三维上面的那张平面画布画，不占绘制次数；没东西要画就整张收起来。全是白的，绝不发金发红。
import type { PerspectiveCamera } from 'three';
import { clamp, damp } from '../../src/core/math';
import type { Show } from '../story/types';
import { project, type Dot } from './spots';

/** 圈画成几段 */ const N = 44;
export class Ink {
  private c: CanvasRenderingContext2D; private on = true; private t = 0; private w = 0; private h = 0; private d = 1; private p: Dot = { x: 0, y: 0, z: 0 }; private a = 0; private b = 0; private k = 0; /** 上一回画在哪一块：只擦这一块 */ private box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private m = { x: 0, z: 0, yaw: 0 }; private r = { x: 0, z: 0, r: 1 };
  constructor(private e: HTMLCanvasElement, private sea: (x: number, z: number) => number) { this.c = e.getContext('2d')!; }
  size(W: number, H: number) { this.w = W; this.h = H; this.d = Math.min(2, devicePixelRatio || 1); this.e.width = Math.round(W * this.d); this.e.height = Math.round(H * this.d); this.c.setTransform(this.d, 0, 0, this.d, 0, 0); this.c.lineJoin = this.c.lineCap = 'round'; }
  frame(mark: Show['mark'], ring: Show['ring'], cam: PerspectiveCamera, U: number, rdt: number) {
    this.a = damp(this.a, mark ? 1 : 0, mark ? 9 : 14, rdt); this.b = damp(this.b, ring ? 1 : 0, 5, rdt); if (mark) { this.m.x = mark.x; this.m.z = mark.z; this.m.yaw = mark.yaw; this.k = damp(this.k, clamp(mark.k), 10, rdt); } if (ring) { this.r.x = ring.x; this.r.z = ring.z; this.r.r = ring.r; }
    const any = this.a > 0.02 || this.b > 0.02; if (any !== this.on) { this.on = any; this.e.style.display = any ? '' : 'none'; } if (!any) return; this.t += rdt; const B = this.box; if (B.x1 > B.x0) this.c.clearRect(B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0); B.x0 = B.y0 = 1e9; B.x1 = B.y1 = -1e9; if (this.b > 0.02) this.round(cam, U); if (this.a > 0.02) this.push(cam, U);
  }
  /** 镜头硬切了：剩下的那点影子别跟到下一个镜头里 */ cut() { this.a = this.b = 0; }
  private grow(x: number, y: number, r: number) { const B = this.box; B.x0 = Math.min(B.x0, x - r); B.y0 = Math.min(B.y0, y - r); B.x1 = Math.max(B.x1, x + r); B.y1 = Math.max(B.y1, y + r); }
  /** 两遍：底下一道透的深蓝垫着，浅水上也看得清；上头是白的 */
  private twice(w: number, a: number) { const c = this.c; c.globalAlpha = a * 0.42; c.strokeStyle = '#07386f'; c.lineWidth = w * 1.55; c.stroke(); c.globalAlpha = a; c.strokeStyle = '#fff'; c.lineWidth = w; c.stroke(); }
  private round(cam: PerspectiveCamera, U: number) {
    const { c, p, r } = this, R = r.r * (1 + 0.035 * Math.sin(this.t * 3.1)); let pen = false; c.beginPath(); for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, x = r.x + Math.cos(a) * R, z = r.z + Math.sin(a) * R; if (!project(cam, x, this.sea(x, z) + 0.12, z, this.w, this.h, p) || Math.abs(p.x) > 9000 || Math.abs(p.y) > 9000) { pen = false; continue; } if (pen) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); pen = true; this.grow(clamp(p.x, 0, this.w), clamp(p.y, 0, this.h), 16 * U + 6); }
    c.setLineDash([26 * U, 17 * U]); c.lineDashOffset = -this.t * 16 * U; this.twice(5.5 * U, this.b * 0.72); c.setLineDash([]);
  }
  /** 三道尖角平躺在海面上，一道接一道往那边流。镜头低，海面压得扁，朝远处推的时候会挤成一条：竖着至少留一半高 */
  private push(cam: PerspectiveCamera, U: number) {
    const { c, p, m } = this, y = this.sea(m.x, m.z) + 0.15; if (!project(cam, m.x, y, m.z, this.w, this.h, p)) return; const e = cam.matrixWorld.elements, l = Math.hypot(e[0]!, e[2]!) || 1, rx = e[0]! / l, rz = e[2]! / l, fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), side = fx * rx + fz * rz, deep = fx * rz - fz * rx /* 往远处几分 */, flat = Math.max(0.52, Math.abs(e[9]!)), px = (cam.projectionMatrix.elements[5]! * this.h * 0.5) / p.z, L = clamp(px * 2, 74 * U, 122 * U), ux = side * L, uy = -deep * L * flat, vx = deep * L * 0.62, vy = side * L * 0.62 * flat, go = (this.t * (0.9 + this.k * 0.9)) % 1;
    const x = clamp(p.x, 60, this.w - 60), y0 = clamp(p.y, 60, this.h - 60);
    for (let i = 0; i < 3; i++) { const q = i + go - 1.5, o = Math.min(1, 1.5 - Math.abs(q)) * (0.8 + 0.2 * this.k), cx = x + ux * q * 0.62, cy = y0 + uy * q * 0.62; if (o <= 0) continue; c.beginPath(); c.moveTo(cx - ux * 0.28 + vx, cy - uy * 0.28 + vy); c.lineTo(cx + ux * 0.28, cy + uy * 0.28); c.lineTo(cx - ux * 0.28 - vx, cy - uy * 0.28 - vy); this.twice((14 + 4 * this.k) * U, this.a * o); this.grow(cx, cy, L + 20 * U); }
  }
}
