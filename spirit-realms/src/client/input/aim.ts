/** 准星：射线落点、辅助瞄准与目标选择 */
import * as THREE from 'three';
import type { Ctx } from '../contract';
import type { CEnt } from '../state';
import type { Aim } from '../../shared/protocol';
import type { Col } from '../../shared/physics';
import { getSpecies } from '../../shared/data';
import { clamp } from '../../shared/math';
import { castCols, castTerrain } from './ray';

export const AIM_MAX = 60;
export const unitH = (c: Ctx, e: CEnt) => c.ents.model(e.id)?.height || (e.v.k === 'beast' ? (getSpecies(e.v.sp ?? '')?.body.size ?? 1) * (e.v.scale ?? 1) : 1.75);
export const unitR = (c: Ctx, e: CEnt) => c.ents.model(e.id)?.radius || (e.v.k === 'beast' ? (getSpecies(e.v.sp ?? '')?.body.size ?? 1) * (e.v.scale ?? 1) * 0.42 : 0.45);
const UNIT = new Set(['beast', 'raider', 'summon', 'player']);
export function hostile(c: Ctx, e: CEnt): boolean {
  const v = e.v; if (!UNIT.has(v.k) || e.id === c.store.you || (v.hp ?? 1) <= 0 || v.downed) return false; const mine = c.store.ents.get(c.store.you)?.v.team;
  if (v.k === 'beast' && (v.owner === c.store.you || v.data?.mode === 'ranch' || v.data?.mode === 'follow' && v.team === mine)) return false; if (v.boss && v.mood === 'sleep') return false;
  return v.faction === 'wild' || v.faction === 'raider' || (!!mine && !!v.team && v.team !== mine && v.faction !== 'neutral');
}
/** 可结契：野生灵兽，或已臣服的界主 */
export const capturable = (e: CEnt) => e.v.k === 'beast' && (e.v.hp ?? 1) > 0 && e.v.mood !== 'capture' && (e.v.data?.mode === 'wild' || (!!e.v.boss && e.v.mood === 'sleep'));

export class Aimer {
  /** 视线（世界坐标） */ o = new THREE.Vector3(); d = new THREE.Vector3(0, 0, 1);
  /** 射线落点 */ p = new THREE.Vector3(); /** 命中的碰撞体 id（负=遗迹，0=地形或空） */ hitId = 0; hitDist = 0; sky = false;
  /** 目标是准星指出来的（或手动锁定），而非近身兜底 */ sure = false;
  target: CEnt | null = null; lock: CEnt | null = null; ndc = new THREE.Vector2(); private seen = 0; private flat: Aim = { x: 0, y: 0, z: 0, rot: 0, pitch: 0 }; private you = 0;
  constructor(private c: Ctx) {}
  /** 由光标/准星更新视线；px,py,pz=角色脚底 */
  cast(ndcX: number, ndcY: number, px: number, py: number, pz: number) {
    const w = this.c.store.info; if (!w) return; const cam = this.c.engine.camera, o = this.o.setFromMatrixPosition(cam.matrixWorld), d = this.d.set(ndcX, ndcY, 0.5).unproject(cam).sub(o).normalize(); this.ndc.set(ndcX, ndcY); this.you = this.c.store.you;
    // 从角色所在的深度起算，忽略镜头与角色之间的遮挡
    const s = Math.max(0, (px - o.x) * d.x + (py + 1.2 - o.y) * d.y + (pz - o.z) * d.z - 0.9), max = AIM_MAX + 6, ox = o.x + d.x * s, oy = o.y + d.y * s, oz = o.z + d.z * s;
    const t = castTerrain(w.terrain, ox, oy, oz, d.x, d.y, d.z, max, true), lim = t < 0 ? max : t, h = castCols(w.cols, ox, oy, oz, d.x, d.y, d.z, lim, this.skip); const k = h ? h.t : lim; this.hitId = h ? h.id : 0; this.sky = !h && t < 0; this.hitDist = s + k; this.p.set(ox + d.x * k, oy + d.y * k, oz + d.z * k);
  }
  private skip = (c: Col) => c.id === this.you || (c.id > 0 && this.c.store.ents.get(c.id)?.v.k === 'platform' && c.y1 < this.o.y - 40);
  /** 选择目标：准星直接命中优先，其次吸附锥内；near=近身兜底（攻击时） */
  pick(px: number, py: number, pz: number, o: { assist: number; near: number; range: number; filter: (e: CEnt) => boolean }): CEnt | null {
    const c = this.c, { d } = this, ox = this.o.x, oy = this.o.y, oz = this.o.z; let best: CEnt | null = null, bs = 1e9, nb: CEnt | null = null, ns = 1e9; const fl = Math.hypot(d.x, d.z) || 1, fx = d.x / fl, fz = d.z / fl;
    if (this.lock) { const l = this.lock; if (c.store.ents.get(l.id) === l && Math.hypot(l.x - px, l.z - pz) < AIM_MAX * 0.8 && (l.v.hp ?? 1) > 0) { if (o.filter(l)) { this.sure = true; this.target = l; return l; } } else this.lock = null; }
    for (const e of c.store.ents.values()) {
      if (!UNIT.has(e.v.k) || !o.filter(e)) continue; const dx = e.x - px, dz = e.z - pz, dd = Math.hypot(dx, dz); if (dd > o.range) continue; const h = unitH(c, e), r = unitR(c, e);
      const cx = e.x - ox, cy = e.y - oy, cz = e.z - oz, along = cx * d.x + (cy + h * 0.5) * d.y + cz * d.z;
      if (along > 0.5) { // 视线与单位竖轴的最近距离
        const ty = clamp(oy + d.y * along - e.y, h * 0.1, h * 0.95), qx = cx - d.x * along, qy = cy + ty - d.y * along, qz = cz - d.z * along, lat = Math.max(0, Math.hypot(qx, qz) - r), ver = Math.abs(qy), off = Math.hypot(lat, ver), ang = off / along, cone = 0.105 * o.assist, wide = 1.3 * o.assist;
        if (off < 0.05 || (o.assist > 0 && ang < cone && off < wide)) { const s = ang * 12 + dd * 0.012 - (e === this.target ? 0.35 : 0) - (off < 0.05 ? 0.6 : 0); if (s < bs && this.visible(px, py, pz, e, h)) { bs = s; best = e; } }
      }
      if (o.near > 0 && dd - r < o.near) { const f = dd > 0.5 ? (dx * fx + dz * fz) / dd : 1, s = dd - r - f * 2 - (e === this.target ? 0.8 : 0); if (f > 0.1 && s < ns) { ns = s; nb = e; } }
    }
    const now = c.store.now(); if (best ?? nb) { this.sure = !!best; this.seen = now; return this.target = best ?? nb; }
    if (this.target && now - this.seen < 0.12 && c.store.ents.get(this.target.id) === this.target) return this.target; return this.target = null;
  }
  visible(px: number, py: number, pz: number, e: CEnt, h: number): boolean {
    const w = this.c.store.info!, ex = e.x - px, ey = e.y + h * 0.6 - py - 1.4, ez = e.z - pz, l = Math.hypot(ex, ey, ez); if (l < 2) return true; const x = ex / l, y = ey / l, z = ez / l;
    if (castTerrain(w.terrain, px, py + 1.4, pz, x, y, z, l - 0.8) >= 0 && h < 6) return false; const k = castCols(w.cols, px, py + 1.4, pz, x, y, z, l - 0.8, q => q.t === 'circ' || q.id === e.id); return !k;
  }
  /** 命令用瞄准数据 */
  make(px: number, py: number, pz: number): Aim {
    const t = this.target, a = this.flat; let { x, y, z } = this.p; if (t) { x = t.x; z = t.z; y = t.y + unitH(this.c, t) * 0.5; }
    const d = Math.hypot(x - px, z - pz); if (d > AIM_MAX) { x = px + (x - px) * AIM_MAX / d; z = pz + (z - pz) * AIM_MAX / d; } const r = d > 0.35 ? Math.atan2(x - px, z - pz) : Math.atan2(this.d.x, this.d.z);
    a.x = x; a.y = y; a.z = z; a.rot = r; a.pitch = clamp(Math.atan2(y - py - 1.2, Math.max(d, 0.6)), -1.5, 1.5); return { x: r2(x), y: r2(y), z: r2(z), rot: r3(r), pitch: r3(a.pitch), target: t?.id };
  }
}
const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;
