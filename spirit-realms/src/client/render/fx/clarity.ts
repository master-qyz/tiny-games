/**
 * 读得清：让满屏特效里始终看得见角色、敌人和预警。
 * 1. 归属上下文 G.cx：每个 op/事件执行时登记「谁放的、压低多少」，各批次写入时自动套用，具体表现代码不必关心。
 * 2. 拥挤度：友方区域类效果重叠时，旧的让新的，同形同元素的并成一个显示。
 * 3. 遮挡淡出：把主角与附近敌人的屏幕范围传给着色器，挡在他们前面的友方特效自动变淡；敌方特效走独立图层，不受影响且最后绘制。
 */
import * as THREE from 'three';
import type { CEnt } from '../../state';
import { U } from './gl';
import type { Eff, Kit } from './kit';

/** 绘制上下文。a 不透明度系数 q 粒子数量系数 foe 敌方(走上层) rim 环境粒子偏向边缘；r>0 时参与重叠计算 */
export interface Cx { fade?: number; local?: boolean; foe: number; a: number; q: number; rim: boolean; x: number; y: number; z: number; r: number; key: string; own: number; t: number; end: number; ta: number; tq: number; live: number }
export const mkCx = (foe = 0, own = 0): Cx => ({ foe, a: 1, q: 1, rim: false, x: 0, y: 0, z: 0, r: 0, key: '', own, t: 0, end: 0, ta: 1, tq: 1, live: 0 });
// 只在写绘制数据时乘，不能改变领域的合并、寿命或占屏排名。
export const opacity = (c: Cx) => c.a * (c.local && !c.foe ? U.uFollow.value : c.fade ?? 1);
export const followFade = (left: number) => 1 - .7 * Math.min(1, Math.max(0, left / .12));
export const BASE: Cx = mkCx();
/** 当前上下文(用 within() 切换)与正在更新的效果 */
export const G: { cx: Cx; ef: Eff | null } = { cx: BASE, ef: null };
export function within<T>(c: Cx, f: () => T): T { const o = G.cx; G.cx = c; try { return f(); } finally { G.cx = o; } }

const SPOTS = 8, v = new THREE.Vector3();
interface Nova { key: string; x: number; z: number; r: number; t: number }
interface Cand { e: CEnt; s: number; k: number }
export class Clarity {
  /** 参与重叠计算的友方区域 */
  areas: Cx[] = []; private foes: Cx[] = []; private at = 0; private cand: Cand[] = [];
  /** 最近的震波(友方/敌方各记各的)：同处同形的短时间内只完整演出一次 */
  private novas: [Nova[], Nova[]] = [[], []];
  constructor(private k: Kit) {}
  clear() { this.areas.length = 0; this.foes.length = 0; this.novas[0].length = this.novas[1].length = 0; for (let i = 0; i < SPOTS; i++) U.uSpotE.value[i].y = 0; }
  /** 两圆重叠占较小者的比例 0..1 */
  private over(ax: number, az: number, ar: number, bx: number, bz: number, br: number) { const d = Math.hypot(ax - bx, az - bz); return Math.max(0, Math.min(1, (ar + br - d) / (2 * Math.max(0.3, Math.min(ar, br))))); }
  /** 登记一个持续区域 */
  area(c: Cx, key: string, x: number, y: number, z: number, r: number, dur: number) { c.key = key; c.x = x; c.y = y; c.z = z; c.r = r; c.t = this.k.time; c.end = c.t + dur; this.areas.push(c); this.rate(this.areas.length - 1); c.a = c.ta; c.q = c.tq; }
  /** 敌方领域：危险范围一寸都不能少画，所以只有整个落在另一个更晚结束的同类领域里才并掉(留晚的，交接时不会出现空档)；其余重叠时略微减淡，避免叠成实心 */
  foeArea(c: Cx, key: string, x: number, y: number, z: number, r: number, dur: number) { c.key = key; c.x = x; c.y = y; c.z = z; c.r = r; c.t = this.k.time; c.end = c.t + dur; this.foes.push(c); this.rateFoe(this.foes.length - 1); c.a = c.ta; c.q = c.tq; }
  private rateFoe(i: number) {
    const l = this.foes, c = l[i]; let o = 0, hid = false;
    for (let j = Math.max(0, l.length - 60); j < l.length && !hid; j++) { if (i === j) continue; const d = l[j], D = Math.hypot(d.x - c.x, d.z - c.z); if (D > c.r + d.r || Math.abs(d.y - c.y) > 2.5) continue; if (d.key === c.key && D + c.r <= d.r + 0.3 && (d.end > c.end + 0.01 || (d.end > c.end - 0.01 && j < i))) hid = true; else o += this.over(c.x, c.z, c.r, d.x, d.z, d.r); }
    c.ta = hid ? 0 : Math.max(0.7, 1 / (1 + o * 0.16)); c.tq = hid ? 0 : Math.max(0.4, 1 / (1 + o * 0.4));
  }
  /** 新震波应有的完整度 1..0：周围刚放过多少，同形同元素的重复按次数递减 */
  nova(key: string, x: number, z: number, r: number, foe = 0): number {
    const t = this.k.time, l = this.novas[foe]; let w = 0, n = 0; for (let i = l.length; i--;) { const o = l[i]; if (t - o.t > 0.8) { l.splice(i, 1); continue; } const k = this.over(x, z, r, o.x, o.z, o.r); if (k < 0.3) continue; w += k; if (o.key === key && t - o.t < 0.5) n++; }
    l.push({ key, x, z, r, t }); if (l.length > 40) l.shift(); return (n ? 0.4 / n : 1) / (1 + w * 0.28);
  }
  private crowd() { const l = this.areas, t = this.k.time; let w = 0; for (const c of l) if (t < c.end) l[w++] = c; l.length = w; for (let i = 0; i < w; i++) this.rate(i); const f = this.foes; w = 0; for (const c of f) if (t < c.end) f[w++] = c; f.length = w; for (let i = 0; i < w; i++) this.rateFoe(i); }
  /** 第 i 个区域与其余重叠的程度 → 目标不透明度与粒子量；只看最近登记的 90 个，更早的一律压到最低 */
  private rate(i: number) {
    const l = this.areas, n = l.length, c = l[i], from = Math.max(0, n - 90), R = Math.abs; if (i < from) { c.ta = 0; c.tq = 0; return; } let o = 0, hid = false;
    for (let j = from; j < n && !hid; j++) { if (i === j) continue; const d = l[j]; if (R(d.x - c.x) > c.r + d.r || R(d.z - c.z) > c.r + d.r) continue; const k = this.over(c.x, c.z, c.r, d.x, d.z, d.r); if (k < 0.15) continue; if (d.key === c.key && k > 0.5 && (d.r > c.r + 0.01 || (R(d.r - c.r) <= 0.01 && j < i))) hid = true; else if (j > i || d.own > c.own) o += k * Math.min(1, d.r / c.r); }
    // 起手一秒最醒目，之后退居背景，把画面让给单位；同类重叠的只留一个
    const age = this.k.time - c.t, settle = age < 1 ? 1 : Math.max(0.62, 1 - (age - 1) * 0.4); c.ta = hid ? 0 : Math.max(0.24, settle / (1 + o * 0.5)); c.tq = hid ? 0 : Math.max(0.12, (age < 1 ? 1 : 0.55) / (1 + o * 0.8));
  }
  update(dt: number) {
    if ((this.at -= dt) <= 0) { this.at = 0.12; if (this.areas.length || this.foes.length) this.crowd(); } const s = Math.min(1, dt * 5); for (const l of [this.areas, this.foes]) for (const c of l) { c.a += (c.ta - c.a) * s; c.q += (c.tq - c.q) * s; }
    this.spots();
  }
  /** 主角、锁定目标、近处敌人的屏幕椭圆 + 视深 */
  private spots() {
    const k = this.k, c = k.ctx, s = c.store, cam = c.engine.camera, l = this.cand; l.length = 0; const me = s.ents.get(s.you), tgt = c.ctl?.hud?.target?.value ?? 0, px = me?.x ?? s.me.x, pz = me?.z ?? s.me.z;
    for (const e of s.ents.values()) { const q = e.v.k; if (q !== 'beast' && q !== 'raider' && q !== 'player' && q !== 'npc') continue; if ((e.v.hp ?? 1) <= 0) continue; const d = Math.hypot(e.x - px, e.z - pz); if (e === me) { l.push({ e, s: 1e3, k: 0.82 }); continue; } if (d > 30) continue; const foe = k.side(e.id).foe || !!e.v.st?.length || e.v.mood === 'angry'; l.push(e.id === tgt ? { e, s: 500, k: 0.72 } : foe ? { e, s: 100 - d + (e.v.boss ? 60 : 0), k: 0.66 } : { e, s: 20 - d, k: 0.4 }); }
    if (l.length > SPOTS) l.sort((a, b) => b.s - a.s); const tan = Math.tan(cam.fov * Math.PI / 360), P = U.uSpot.value, E = U.uSpotE.value; let n = 0; k.t.me.x = 9;
    for (const { e, k: w } of l) { if (n >= SPOTS) break; const h = k.height(e.id), r = c.ents?.model?.(e.id)?.radius ?? h * 0.3; v.set(e.x, e.y + h * 0.52, e.z).applyMatrix4(cam.matrixWorldInverse); const D = -v.z; if (D < 0.5) continue; const x = v.x / (D * tan * cam.aspect), y = v.y / (D * tan), hy = (h * 0.62 + 0.25) / (D * tan), hx = (Math.max(r * 1.25, h * 0.3) + 0.3) / (D * tan * cam.aspect); if (Math.abs(x) > 1 + hx || Math.abs(y) > 1 + hy) continue; P[n].set(x, y, 1 / hx, 1 / hy); if (e === me) { const m = k.t.me; m.x = x; m.y = y; m.w = hx * 0.45; m.h = hy * 0.8; } E[n].set(D + r, w); n++; }
    for (; n < SPOTS; n++) E[n].y = 0; if (me) { const D = Math.hypot(me.x - k.cam.x, me.y + 1 - k.cam.y, me.z - k.cam.z); U.uNear.value = D < 16 ? D : 0; } else U.uNear.value = 0; c.engine.renderer?.getDrawingBufferSize(U.uRes.value);
  }
}
