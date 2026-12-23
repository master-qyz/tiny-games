/** 特效运行时：批次集合、效果列表、贴花计时、实体查询、敌我与画质衰减。各 op/special/magic 模块在其上编写表现。 */
import * as THREE from 'three';
import type { Element, FxShape } from '../../../shared/types';
import type { FxEvent } from '../../../shared/protocol';
import { angDiff } from '../../../shared/math';
import { groundAt } from '../../../shared/physics';
import { getSpecies } from '../../../shared/data';
import type { Ctx } from '../../contract';
import type { CEnt } from '../../state';
import { Shapes, Shells, Slashes } from './batch';
import { Decals, DT, type Decal } from './decals';
import { EL, FLASH, HEALP, SPARK, type ElFx } from './elems';
import { EC, HEAL, RED, U, syncEnv, type Col } from './gl';
import { Particles, Sprites, type Rec } from './particles';
import { Ribbons, Trail } from './ribbon';
import { Texts, type TextOpt } from './text';

export interface Eff { id: number; t: number; dur: number; up: (dt: number, k: number, e: Eff) => void; end?: (hit: boolean, e: Eff) => void; dead: boolean; x: number; y: number; z: number }
export type OpEv = Extract<FxEvent, { f: 'op' }>;
/** op 执行上下文：配色、敌我、透明度、数量 */
export interface Op { e: OpEv; op: OpEv['op']; id: number; src: number; x: number; y: number; z: number; rot: number; el: Element; sh?: FxShape; c: Col; E: ElFx; foe: number; al: number; q: number; me: boolean; n: (k: string, d?: number) => number; b: (k: string) => boolean; s: (k: string) => string | undefined }
interface TD { d: Decal; t: number; dur: number; a: number; i: number; o: number; grow: boolean; fill?: number }
export interface DecalOpt { rot?: number; a?: number; foe?: number; p1?: number; p2?: number; hz?: number; in?: number; out?: number; grow?: boolean; lift?: number; delay?: number }
const CFG = { low: { cap: 1200, cell: 64, dec: 26, grid: 8, den: 0.42 }, mid: { cap: 4000, cell: 128, dec: 56, grid: 12, den: 1 }, high: { cap: 7000, cell: 128, dec: 80, grid: 14, den: 1.35 } };
export class Kit {
  root = new THREE.Group(); p!: Particles; d!: Decals; m: Shapes; s: Shells; a: Slashes; r: Ribbons; t: Texts; g!: Sprites; effs: Eff[] = []; ids = new Map<number, Eff>(); tds: TD[] = []; private later: { t: number; f: () => void }[] = []; private trails: Trail[] = []; time = 0; low = false; cam = new THREE.Vector3(); private q = '';
  constructor(public ctx: Ctx) {
    this.root.name = 'fx'; this.m = new Shapes(this.root); this.s = new Shells(this.root); this.a = new Slashes(this.root); this.r = new Ribbons(); this.t = new Texts(); this.root.add(this.r.mesh, this.t.mesh); this.quality(ctx.settings.quality.value); ctx.engine.scene.add(this.root);
  }
  quality(q: 'low' | 'mid' | 'high') {
    if (q === this.q) return; this.q = q; const c = CFG[q]; this.low = q === 'low'; for (const e of this.effs) e.dead = true; this.effs.length = 0; this.ids.clear(); this.tds.length = 0; if (this.p) { this.p.mesh.removeFromParent(); this.p.dispose(); this.d.mesh.removeFromParent(); this.d.dispose(); this.g.mesh.removeFromParent(); this.g.dispose(); }
    this.p = new Particles(c.cap, c.cell); this.g = new Sprites(this.p.atlas); this.p.density = c.den; this.d = new Decals(c.dec, c.grid, this.ground); this.root.add(this.p.mesh, this.d.mesh, this.g.mesh);
  }
  /** 地表高度：事件点高出地形时改用可站立面（桥、屋顶、平台） */
  ground = (x: number, z: number, y: number): number => { const w = this.ctx.store.info; if (!w) return y; const h = w.terrain.height(x, z); if (y - h > 0.45) { const g = groundAt(w.terrain, w.cols, x, z, y, 0.6); if (g > h + 0.05) return g; if (y - h > 6) return y - 0.05; } if (w.terrain.water !== null && h < w.terrain.water) return w.terrain.water + 0.03; return h; };
  floor(x: number, y: number, z: number) { return Math.min(this.ground(x, z, y + 0.4), y + 0.6); }
  ent(id: number): CEnt | undefined { return id ? this.ctx.store.ents.get(id) : undefined; }
  height(id: number): number { const m = this.ctx.ents?.model?.(id); if (m) return m.height; const v = this.ent(id)?.v; if (!v) return 1.6; if (v.k === 'beast') return (getSpecies(v.sp ?? '')?.body.size ?? 1.2) * (v.scale ?? 1); return v.k === 'summon' ? 1.4 * (v.scale ?? 1) : v.k === 'node' || v.k === 'bld' ? 1.6 : 1.7; }
  /** 敌对=1；友方=0；自己(含召唤物/随行)返回 me */
  side(src: number): { foe: number; me: boolean } {
    const s = this.ctx.store, v = this.ent(src)?.v; if (!v) return { foe: 0, me: src === 0 }; const you = s.you; if (src === you || v.owner === you) return { foe: 0, me: true }; const mine = this.ent(you)?.v.team ?? 'P', o = v.owner !== undefined ? this.ent(v.owner)?.v ?? v : v; if (o.team !== undefined) return { foe: o.team === mine || o.faction === 'neutral' ? 0 : 1, me: false }; return { foe: o.faction === 'wild' || o.faction === 'raider' ? 1 : 0, me: false };
  }
  dist(x: number, y: number, z: number) { return Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z); }
  wrap(e: OpEv): Op {
    const { foe, me } = this.side(e.src), D = this.dist(e.x, e.y, e.z), others = this.ctx.store.party.value.length, ally = !foe && !me; let al = ally ? (others > 4 ? 0.42 : others > 2 ? 0.52 : 0.65) : 1, q = (D > 60 ? 0.35 : D > 35 ? 0.65 : 1) * (ally ? 0.55 : 1); if (this.effs.length > 90) q *= 0.6; const p = e.p; const E = EL[e.el] ?? EL.light;
    return { e, op: e.op, id: e.id ?? 0, src: e.src, x: e.x, y: e.y, z: e.z, rot: e.rot, el: e.el, sh: e.shape, c: EC[e.el] ?? EC.light, E, foe, al, q, me, n: (k, d = 0) => (typeof p[k] === 'number' ? (p[k] as number) : d), b: k => !!p[k], s: k => (typeof p[k] === 'string' ? (p[k] as string) : undefined) };
  }
  add(dur: number, up: Eff['up'], end?: Eff['end'], id = 0): Eff { const e: Eff = { id, t: 0, dur, up, end, dead: false, x: 0, y: 0, z: 0 }; if (id) { this.kill(id, false, true); this.ids.set(id, e); } this.effs.push(e); if (this.effs.length > 320) this.finish(this.effs[0], false); return e; }
  private finish(e: Eff, hit: boolean) { if (e.dead) return; e.dead = true; if (e.id && this.ids.get(e.id) === e) this.ids.delete(e.id); e.end?.(hit, e); }
  kill(id: number, hit: boolean, quiet = false) { const e = this.ids.get(id); if (!e) return; if (quiet) e.end = undefined; this.finish(e, hit); }
  after(t: number, f: () => void) { if (t <= 0) f(); else this.later.push({ t: this.time + t, f }); }
  /** 计时贴花：默认淡入淡出；grow 时 k=进度(冲击环等) */
  mark(type: number, x: number, y: number, z: number, R: number, c: Col, dur: number, o: DecalOpt = {}): Decal { const d = this.d.add(type, x, y, z, R, o.hz ?? R, o.rot ?? 0, c); d.foe = o.foe ?? 0; d.p1 = o.p1 ?? 0; d.p2 = o.p2 ?? 0; d.lift = o.lift ?? 0; d.k = o.grow ? 0 : 1; d.a = 0; this.tds.push({ d, t: -(o.delay ?? 0), dur, a: o.a ?? 1, i: o.in ?? 0.08, o: o.out ?? Math.min(0.5, dur * 0.5), grow: !!o.grow }); return d; }
  /** 提前结束一枚计时贴花 */
  unmark(d: Decal) { for (const t of this.tds) if (t.d === d) { t.t = Math.max(t.t, t.dur - 0.12); t.o = 0.12; return; } }
  ring(x: number, y: number, z: number, R: number, c: Col, dur = 0.5, a = 1, foe = 0, delay = 0) { return this.mark(DT.shock, x, y, z, R, c, dur, { grow: true, a, foe, in: 0.02, out: 0.01, delay }); }
  fire(l: Rec[], x: number, y: number, z: number, c: Col, k = 1, q = 1, al = 1, dx = 0, dy = 0, dz = 1) { for (const r of l) this.p.fire(r, x, y, z, c, k, q, al, dx, dy, dz); }
  /** 命中：闪光 + 火星 + 元素碎屑 */
  hit(x: number, y: number, z: number, c: Col, E: ElFx, k = 1, q = 1, al = 1) { this.p.fire(FLASH, x, y, z, c, k, 1, al * 0.8); this.p.fire(SPARK, x, y, z, c, k, q * 0.7, al); this.fire(E.hit, x, y, z, c, k, q, al); }
  heal(x: number, y: number, z: number, R: number, q = 1, al = 1) { this.p.fire(HEALP, x, y + 0.2, z, HEAL, Math.max(0.8, R), q * Math.min(2.4, 0.6 + R * 0.28), al); }
  trail(): Trail { const t = this.trails.pop() ?? new Trail(); t.reset(); return t; }
  free(t: Trail) { if (this.trails.length < 96) this.trails.push(t); }
  text(s: string, x: number, y: number, z: number, o?: TextOpt) { this.t.show(s, x, y, z, o); }
  shake(p: number, x: number, z: number, R = 26) { const m = this.ctx.store.me, d = Math.hypot(m.x - x, m.z - z); if (d < R && this.ctx.settings.shake.value) this.ctx.engine.shake(p * (1 - d / R)); }
  update(dt: number) {
    const c = this.ctx, eng = c.engine, q = c.settings.quality.value; if (q !== this.q) this.quality(q); this.time += dt; U.uTime.value = this.time; this.cam.copy(eng.camera.position); this.r.cam.copy(this.cam); U.uAspect.value = eng.camera.aspect; syncEnv(eng.scene, c.world?.sunDir, c.world?.daylight ?? 1);
    if (this.later.length) { const l = this.later; this.later = []; for (const x of l) if (x.t <= this.time) this.safe(x.f); else this.later.push(x); }
    const l = this.effs; let w = 0; for (let i = 0; i < l.length; i++) { const e = l[i]; if (!e.dead) { e.t += dt; if (e.t >= e.dur) { if (e.t - dt < e.dur) { try { e.up(dt, 1, e); } catch { /* 结束帧 */ } } this.finish(e, false); } else try { e.up(dt, e.t / e.dur, e); } catch (x) { e.dead = true; if (e.id) this.ids.delete(e.id); console.error('[fx]', x); } } if (!e.dead) l[w++] = e; } l.length = w;
    for (let i = this.tds.length - 1; i >= 0; i--) { const t = this.tds[i], d = t.d; t.t += dt; if (t.t >= t.dur || d.idx < 0) { this.d.free(d); this.tds[i] = this.tds[this.tds.length - 1]; this.tds.pop(); continue; } if (t.t < 0) { d.a = 0; continue; } d.a = t.a * Math.min(1, t.t / t.i) * Math.min(1, (t.dur - t.t) / t.o); if (t.grow) d.k = Math.min(1, t.t / (t.fill ?? t.dur)); }
    this.p.flush(); this.d.flush(); this.m.flush(); this.s.flush(); this.a.flush(); this.r.flush(); this.t.flush(); this.g.flush();
  }
  safe(f: () => void) { try { f(); } catch (x) { console.error('[fx]', x); } }
  clear() { for (const e of this.effs) { e.dead = true; } this.effs.length = 0; this.ids.clear(); this.tds.length = 0; this.later.length = 0; this.p.clear(); this.d.clear(); this.m.clear(); this.s.clear(); this.a.clear(); this.t.clear(); this.g.clear(); }
  dispose() { this.clear(); for (const x of [this.p, this.g, this.d, this.m, this.s, this.a, this.r, this.t]) x.dispose(); this.root.removeFromParent(); }
}
export { angDiff, RED };
