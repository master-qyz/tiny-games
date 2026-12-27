// 配方用的工具箱：把粒子、带子、贴花、水冠、碎片收在一处，外加延时、灯光与海面接口。
import * as THREE from 'three';
import { U, type Quality } from '../shared';
import type { OceanApi } from '../api';
import { rnd, rr, rs, type C3 } from './core';
import { TEX } from './atlas';
import { Particles, Q, resetQ } from './parts';
import { Ribbons, R, resetR } from './ribbons';
import { D, Decals } from './decals';
import { Sheets, type Sheet } from './sheets';
import { H, SH, Shards, resetH } from './shards';
import { Columns, type Col } from './columns';

export type Sea = Pick<OceanApi, 'heightAt'> & Partial<Pick<OceanApi, 'disturb' | 'foam' | 'ice'>>;
/** 一次播放的上下文。S 为尺度（米，约等于特效主体半径），v 为强度 */
export interface C { x: number; y: number; z: number; sea: number; under: boolean; v: number; S: number; to: THREE.Vector3; hasTo: boolean; dir: THREE.Vector3; col: C3 | null; id: string }
const CAP = { low: [900, 40, 24, 5, 64, 40], mid: [2000, 72, 32, 8, 130, 72], high: [3200, 96, 40, 10, 200, 96], ultra: [4400, 110, 44, 12, 240, 120] } as const;

export class Kit {
  p: Particles; r: Ribbons; d: Decals; s: Sheets; h: Shards; e: Columns; now = 0; mulN = 1; reduced = false; under = false;
  sea: Sea = { heightAt: () => 0 }; private q = new Q(); private rq = new R(); private hq = new H(); private jobs: { t: number; f: () => void }[] = [];
  /** 逐帧动作（断线、收束等需要模拟的小物），返回 false 即结束 */ acts: ((dt: number) => boolean)[] = [];
  private lit = { t: -9, dur: 1, i: 0, last: 0 };
  constructor(readonly scene: THREE.Object3D, q: Quality, readonly points: [THREE.PointLight, THREE.PointLight], capK = 1) {
    const c = CAP[q.level].map((n) => n * capK) as [number, number, number, number, number, number], sea = (x: number, z: number) => this.sea.heightAt(x, z), top = (x: number, z: number) => this.sea.heightAt(x, z) + this.puff(x, z); this.mulN = q.fx;
    this.p = new Particles(scene, c[0], q, sea); this.r = new Ribbons(scene, c[1], q); this.d = new Decals(scene, c[2], q, top); this.s = new Sheets(scene, c[3], q); this.h = new Shards(scene, c[4], q, sea); this.e = new Columns(scene, c[5], top);
    this.p.onDrip = (x, y, z, s, t) => this.dripRing(x, y, z, Math.max(0.05, Math.min(1.2, s * 1.4)), t - this.now);
  }
  /** 水下那几层网格：相机入水时要挪到介质之后补画 */
  get wet(): THREE.Object3D[] { return [this.e.meshes[1]!.mesh, this.p.meshes[1]!.mesh, this.r.meshes[1]!.mesh, this.d.meshes[1]!.mesh]; }
  /** 天海的云团比海面基准高出一两米，环与柱照海面摆会整圈埋在云里；离镜头近处云是压平的，抬高也跟着收 */
  private fog = false; get cloud() { return this.fog; } set cloud(v: boolean) { this.fog = v; this.d.over(v); }
  private puff(x: number, z: number) { if (!this.fog) return 0; const c = U.uCam.value, k = Math.max(0, Math.min(1, (Math.hypot(x - c.x, z - c.z) - 3) / 8)); return 1.4 * k * k * (3 - 2 * k); }
  h0(x: number, z: number) { return this.sea.heightAt(x, z); }
  /** n 按画质缩放；f 里写每颗的位置与速度，k 为 0..1 的序 */
  emit(n: number, base: Partial<Q>, f?: (q: Q, k: number, i: number) => void, exact = false) {
    const m = exact ? n : Math.max(1, Math.round(n * this.mulN)), q = this.q;
    for (let i = 0; i < m; i++) { resetQ(q); Object.assign(q, base); f?.(q, m > 1 ? i / m : 0, i); if (!exact && this.mulN < 0.99) { const k = Math.min(1.35, Math.pow(this.mulN, -0.3)); q.s0 *= k; q.s1 *= k; } this.p.add(q, this.now, this.under); }
  }
  ribbon(base: Partial<R>, pts: number[]) { const r = resetR(this.rq); Object.assign(r, base); r.pts = pts; return this.r.add(r, this.now, this.under); }
  decal(o: Partial<D>) { return this.d.add({ fin: 0.04, ...o }, this.now, this.under); }
  sheet(o: Sheet) { this.s.add(o, this.now); }
  shard(n: number, base: Partial<H>, f?: (h: H, k: number, i: number) => void, exact = false) { const m = exact ? n : Math.max(1, Math.round(n * Math.min(1, this.mulN + 0.2))), h = this.hq; for (let i = 0; i < m; i++) { resetH(h); Object.assign(h, base); f?.(h, i / m, i); this.h.add(h, this.now, this.under); } }
  /** 一根均衡器柱；y 只在水下或 sea:false 时用 */
  col(o: Col) { this.e.add(o, this.now, this.under); }
  /** 彩纸：一把撒出去，翻着面慢慢飘 */
  confetti(n: number, cols: readonly C3[], base: Partial<H>, f: (h: H, k: number, i: number) => void) { this.shard(n, { kind: SH.paper, g: 3.2, drag: 1.9, life: 2.4, fade: 0.25, flutter: 1.1, len: 0.12, wid: 0.07, ...base }, (h, k, i) => { h.c = cols[i % cols.length]!; h.spin = rr(5, 13) * (rnd() < 0.5 ? -1 : 1); h.ax = rs(); h.ay = rs(); h.az = rs(); const l = Math.hypot(h.ax, h.ay, h.az) || 1; h.ax /= l; h.ay /= l; h.az /= l; h.life *= rr(0.75, 1.15); f(h, k, i); }); }
  /** 小水珠落回海面：贴水的小涟漪 */
  dripRing(x: number, y: number, z: number, s: number, dt: number) { const u = this.under; this.under = false; this.emit(1, { x, y: y + 0.015, z, t0: Math.max(0, dt), tex: TEX.ripple, ori: 2, s0: s * 0.3, s1: s * 1.9, life: 0.6, a: 0.38, fin: 0.02, fout: 0.15, c0: [0.85, 0.92, 0.95], occl: 0.6, rot: rnd() * 6 }, undefined, true); this.under = u; }
  later(sec: number, f: () => void) { const u = this.under; this.jobs.push({ t: this.now + sec, f: () => { const o = this.under; this.under = u; f(); this.under = o; } }); }
  /** 借全场第二盏点光一瞬；别人正在用就让 */
  flash(x: number, y: number, z: number, c: C3, i: number, dur: number) { const l = this.points[1]; if (l.intensity > 0 && l.intensity !== this.lit.last) return; if (this.reduced) i *= 0.4; l.position.set(x, y, z); l.color.setRGB(c[0], c[1], c[2]); l.distance = 60; this.lit = { t: this.now, dur, i, last: this.lit.last }; l.intensity = this.lit.last = i; }
  /** 一截失了力的线头：Verlet 绳，飘着落下，碰到海面就漂在上面慢慢化掉 */
  strand(p: number[], v: C3, life: number, w: number, o: Partial<R>, whip = 0) {
    const n = 11, len = Math.hypot(p[3]! - p[0]!, p[4]! - p[1]!, p[5]! - p[2]!) / (n - 1), P: number[] = [], O: number[] = [], h = 1 / 60;
    for (let i = 0; i < n; i++) { const u = i / (n - 1), f = whip * u * u; for (let j = 0; j < 3; j++) { const x = p[j]! + (p[j + 3]! - p[j]!) * u; P.push(x); O.push(x - (v[j]! * (0.35 + 0.65 * u) + (rs() * 0.5) * f) * h); } }
    const r = resetR(this.rq); Object.assign(r, { life: life + 1, prof: 1, fout: 0.99, ...o, w }); const pts = () => { const q: number[] = []; for (let i = 0; i < n; i++) q.push(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, 1); return q; }; r.pts = pts(); const under = this.under, id = this.r.add(r, this.now, under, true), a0 = r.a; if (id < 0) return; let t = 0, ph = rnd() * 9;
    this.acts.push((dt) => {
      if (dt < 0) { this.r.drop(id); return false; } t += dt; if (t > life) { this.r.drop(id); return false; } const w2 = wind();
      for (let s = Math.max(1, Math.round(dt / h)); s > 0; s--) { ph += h; for (let i = 0; i < n; i++) { const a = i * 3, g = under ? 0.6 : 5, dr = under ? 0.93 : 0.978, sea = under ? -1e9 : this.sea.heightAt(P[a]!, P[a + 2]!) + 0.02; for (let j = 0; j < 3; j++) { const x = P[a + j]!, vx = (x - O[a + j]!) * dr + (j === 1 ? -g : (j ? w2[1] : w2[0]) * 0.15 + Math.sin(ph * 3 + i * 0.8 + j) * 0.9) * h * h; O[a + j] = x; P[a + j] = x + vx; } if (P[a + 1]! < sea) { P[a + 1] = sea; O[a] = P[a]! - (P[a]! - O[a]!) * 0.6; O[a + 2] = P[a + 2]! - (P[a + 2]! - O[a + 2]!) * 0.6; O[a + 1] = sea; } }
        for (let it = 0; it < 4; it++) for (let i = 0; i < n - 1; i++) { const a = i * 3, b = a + 3, dx = P[b]! - P[a]!, dy = P[b + 1]! - P[a + 1]!, dz = P[b + 2]! - P[a + 2]!, l = Math.hypot(dx, dy, dz) || 1, k = ((l - len) / l) * 0.5; P[a]! += dx * k; P[a + 1]! += dy * k; P[a + 2]! += dz * k; P[b]! -= dx * k; P[b + 1]! -= dy * k; P[b + 2]! -= dz * k; } }
      this.r.points(id, pts()); this.r.set(id, a0 * Math.min(1, (life - t) / (life * 0.45))); return true;
    });
  }
  update(now: number, cam: THREE.PerspectiveCamera) {
    const dt = Math.min(0.05, Math.max(0, now - this.now)); this.now = now; if (this.jobs.length) { const due = this.jobs.filter((j) => j.t <= now); if (due.length) { this.jobs = this.jobs.filter((j) => j.t > now); for (const j of due) j.f(); } }
    if (this.acts.length && dt > 0) this.acts = this.acts.filter((f) => f(dt));
    this.h.update(now); this.e.update(now); this.r.update(now); this.d.update(now); this.s.update(now); this.p.update(now, cam);
    const l = this.points[1], k = (now - this.lit.t) / this.lit.dur; if (this.lit.last > 0 && l.intensity === this.lit.last) l.intensity = this.lit.last = k >= 1 ? 0 : this.lit.i * (1 - k) * (1 - k);
  }
  get idle() { return !this.p.count && !this.r.count && !this.d.list.length && !this.h.count && !this.e.count && !this.jobs.length && !this.acts.length; }
  setSoft(on: boolean) { this.p.setSoft(on); this.r.setSoft(on); }
  clear() { this.jobs.length = 0; for (const f of this.acts) f(-1); this.acts.length = 0; this.p.clear(); this.r.clear(); this.s.clear(); this.h.clear(); this.e.clear(); this.d.list.length = 0; }
  dispose() { this.clear(); this.p.dispose(); this.r.dispose(); this.d.dispose(); this.s.dispose(); this.h.dispose(); this.e.dispose(); if (this.lit.last > 0) this.points[1].intensity = 0; }
}
// ───── 曲线 ─────
export const line = (a: ArrayLike<number>, b: ArrayLike<number>, n = 9, f?: (k: number) => [number, number, number]) => { const o: number[] = []; for (let i = 0; i < n; i++) { const k = i / (n - 1), d = f ? f(k) : [0, 0, 0]; o.push(a[0]! + (b[0]! - a[0]!) * k + d[0]!, a[1]! + (b[1]! - a[1]!) * k + d[1]!, a[2]! + (b[2]! - a[2]!) * k + d[2]!, 1); } return o; };
/** 中点位移折线，17 点；rough 为偏移占长度的比例 */
export function boltPts(a: ArrayLike<number>, b: ArrayLike<number>, rough = 0.18): number[] {
  const P: number[][] = Array.from({ length: 17 }, () => [0, 0, 0]); P[0] = [a[0]!, a[1]!, a[2]!]; P[16] = [b[0]!, b[1]!, b[2]!]; let amp = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!) * rough;
  for (let st = 16; st > 1; st >>= 1) { for (let i = 0; i < 16; i += st) { const p = P[i]!, q = P[i + st]!; P[i + st / 2] = [0, 1, 2].map((j) => (p[j]! + q[j]!) / 2 + rs() * amp); } amp *= 0.55; }
  return P.flatMap((p, i) => [p[0]!, p[1]!, p[2]!, 1 - 0.35 * (i / 16)]);
}
/** 绕任意法线的圆弧 */
export function arcPts(x: number, y: number, z: number, r: number, a0: number, a1: number, n = 17, f?: (k: number, a: number) => [number, number, number]): number[] { const o: number[] = []; for (let i = 0; i < n; i++) { const k = i / (n - 1), a = a0 + (a1 - a0) * k, d = f ? f(k, a) : [0, 0, 0]; o.push(x + Math.cos(a) * r + d[0]!, y + d[1]!, z + Math.sin(a) * r + d[2]!, 1); } return o; }
/** 单位球面随机方向；up 为向上偏置 */
export const sph = (up = 0): [number, number, number] => { const u = rs(), a = rnd() * 6.2832, s = Math.sqrt(1 - u * u); let x = Math.cos(a) * s, y = u + up, z = Math.sin(a) * s; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; return [x, y, z]; };
export const wind = (): [number, number] => [U.uWind.value.x, U.uWind.value.y];
export { rnd, rr, rs };
