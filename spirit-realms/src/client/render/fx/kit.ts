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
import { BASE, Clarity, G, mkCx, type Cx } from './clarity';
import { Decals, DT, type Decal } from './decals';
import { EL, FLASH, HEALP, SPARK, type ElFx } from './elems';
import { EC, HEAL, LAYER, RED, U, VIEW, syncEnv, type Col } from './gl';
import { Particles, Sprites, type Rec } from './particles';
import { Ribbons, Trail } from './ribbon';
import { Texts, type TextOpt } from './text';

export interface Eff { id: number; t: number; dur: number; up: (dt: number, k: number, e: Eff) => void; end?: (hit: boolean, e: Eff) => void; dead: boolean; x: number; y: number; z: number; cx: Cx }
export type OpEv = Extract<FxEvent, { f: 'op' }>;
/** op 执行上下文：配色、敌我、透明度、数量 */
export interface Op { e: OpEv; op: OpEv['op']; id: number; src: number; x: number; y: number; z: number; rot: number; el: Element; sh?: FxShape; c: Col; E: ElFx; foe: number; al: number; q: number; me: boolean; cx: Cx; n: (k: string, d?: number) => number; b: (k: string) => boolean; s: (k: string) => string | undefined }
interface TD { d: Decal; t: number; dur: number; a: number; i: number; o: number; grow: boolean; fill?: number }
export interface DecalOpt { rot?: number; a?: number; foe?: number; p1?: number; p2?: number; hz?: number; in?: number; out?: number; grow?: boolean; lift?: number; delay?: number }
const CFG = { low: { cap: 1200, foe: 400, cell: 64, dec: 26, fdec: 14, grid: 8, den: 0.42, bud: 0.3 }, mid: { cap: 4000, foe: 1000, cell: 128, dec: 56, fdec: 24, grid: 12, den: 1, bud: 0.42 }, high: { cap: 7000, foe: 1600, cell: 128, dec: 80, fdec: 32, grid: 14, den: 1.35, bud: 0.55 } };
/** 一层批次。友方层会给单位让位，敌方层(预警、敌方技能)后绘制、不减淡 */
interface Layer { p: Particles; g: Sprites; d: Decals; m: Shapes; s: Shells; a: Slashes; r: Ribbons }
export class Kit {
  root = new THREE.Group(); private own = {} as Layer; private foe = {} as Layer; t: Texts; effs: Eff[] = []; ids = new Map<number, Eff>(); tds: TD[] = []; private later: { t: number; f: () => void; cx: Cx }[] = []; private trails: Trail[] = []; time = 0; low = false; cam = new THREE.Vector3(); clarity: Clarity; private q = '';
  /** 每帧耗时(毫秒，平滑)与由此得出的降级系数：先压他人，再压自己 */
  ms = 0; private slack = 1;
  constructor(public ctx: Ctx) {
    this.root.name = 'fx'; this.clarity = new Clarity(this); for (const l of [this.own, this.foe]) { LAYER.foe = l === this.foe; l.m = new Shapes(this.root); l.s = new Shells(this.root); l.a = new Slashes(this.root); l.r = new Ribbons(LAYER.foe ? 3000 : 9000); this.root.add(l.r.mesh); } LAYER.foe = false; this.t = new Texts(); this.t.cam = ctx.engine.camera; this.root.add(this.t.mesh); this.quality(ctx.settings.quality.value); ctx.engine.scene.add(this.root);
  }
  // 批次按当前上下文自动选层
  private get l() { return G.cx.foe ? this.foe : this.own; } get p() { return this.l.p; } get g() { return this.l.g; } get d() { return this.l.d; } get m() { return this.l.m; } get s() { return this.l.s; } get a() { return this.l.a; } get r() { return this.l.r; }
  get layers(): Layer[] { return [this.own, this.foe]; }
  quality(q: 'low' | 'mid' | 'high') {
    if (q === this.q) return; this.q = q; const c = CFG[q]; this.low = q === 'low'; this.stop(); for (const l of [this.own, this.foe]) if (l.p) for (const x of [l.p, l.d, l.g]) { x.mesh.removeFromParent(); x.dispose(); }
    for (const l of [this.own, this.foe]) { const f = (LAYER.foe = l === this.foe); l.p = new Particles(f ? c.foe : c.cap, f ? this.own.p.atlas : c.cell); l.g = new Sprites(l.p.atlas); l.p.density = c.den; l.p.budget = f ? 0 : c.bud; l.d = new Decals(f ? c.fdec : c.dec, c.grid, this.ground); this.root.add(l.p.mesh, l.d.mesh, l.g.mesh); } LAYER.foe = false;
  }
  private stop() { for (const e of this.effs) e.dead = true; this.effs.length = 0; this.ids.clear(); this.tds.length = 0; this.later.length = 0; this.clarity.clear(); }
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
    const { foe, me } = this.side(e.src), D = this.dist(e.x, e.y, e.z), others = this.ctx.store.party.value.length, ally = !foe && !me, pet = me && e.src !== this.ctx.store.you && e.src !== 0; let al = ally ? (others > 4 ? 0.42 : others > 2 ? 0.52 : 0.65) : pet ? 0.8 : 1, q = (D > 60 ? 0.35 : D > 35 ? 0.65 : 1) * (ally ? (others > 4 ? 0.35 : 0.5) : pet ? 0.7 : 1); const n = this.effs.length; if (!foe) { if (n > 90) q *= 0.6; if (n > 160) q *= 0.6; q *= ally ? this.slack ** 2 : this.slack; if (ally && D > 22) al *= 0.8; } const p = e.p; const E = EL[e.el] ?? EL.light;
    return { e, op: e.op, id: e.id ?? 0, src: e.src, x: e.x, y: e.y, z: e.z, rot: e.rot, el: e.el, sh: e.shape, c: EC[e.el] ?? EC.light, E, foe, al, q, me, cx: G.cx, n: (k, d = 0) => (typeof p[k] === 'number' ? (p[k] as number) : d), b: k => !!p[k], s: k => (typeof p[k] === 'string' ? (p[k] as string) : undefined) };
  }
  add(dur: number, up: Eff['up'], end?: Eff['end'], id = 0): Eff { const e: Eff = { id, t: 0, dur, up, end, dead: false, x: 0, y: 0, z: 0, cx: G.cx }; if (id) { this.kill(id, false, true); this.ids.set(id, e); } this.effs.push(e); if (this.effs.length > 320) this.finish(this.effs[0], false); return e; }
  private finish(e: Eff, hit: boolean) { if (e.dead) return; e.dead = true; if (e.id) { if (this.ids.get(e.id) === e) this.ids.delete(e.id); if (e.cx.r) e.cx.end = 0; } if (!e.end) return; const o = G.cx; G.cx = e.cx; try { e.end(hit, e); } catch (x) { console.error('[fx]', x); } G.cx = o; }
  kill(id: number, hit: boolean, quiet = false) { const e = this.ids.get(id); if (!e) return; if (quiet) e.end = undefined; this.finish(e, hit); }
  after(t: number, f: () => void) { if (t <= 0) f(); else this.later.push({ t: this.time + t, f, cx: G.cx }); }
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
    const t0 = performance.now(), c = this.ctx, eng = c.engine, q = c.settings.quality.value; if (q !== this.q) this.quality(q); this.time += dt; U.uTime.value = this.time; this.cam.copy(eng.camera.position); VIEW.x = this.cam.x; VIEW.y = this.cam.y; VIEW.z = this.cam.z; VIEW.f = 0.5 / Math.tan(eng.camera.fov * Math.PI / 360); this.own.r.cam.copy(this.cam); this.foe.r.cam.copy(this.cam); U.uAspect.value = eng.camera.aspect; syncEnv(eng.scene, c.world?.sunDir, c.world?.daylight ?? 1); this.clarity.update(dt);
    if (this.later.length) { const l = this.later; this.later = []; for (const x of l) if (x.t <= this.time) { G.cx = x.cx; this.safe(x.f); } else this.later.push(x); }
    const l = this.effs; let w = 0; for (let i = 0; i < l.length; i++) { const e = l[i]; G.cx = e.cx; if (!e.dead) { e.t += dt; if (e.t >= e.dur) { if (e.t - dt < e.dur) { try { e.up(dt, 1, e); } catch { /* 结束帧 */ } } this.finish(e, false); } else if (e.id && e.cx.r && e.cx.a < 0.02 && ++e.cx.live % 8) { /* 已并入同类区域：每 8 帧才走一次，保持位置跟得上 */ } else try { e.up(dt, e.t / e.dur, e); } catch (x) { e.dead = true; if (e.id) this.ids.delete(e.id); console.error('[fx]', x); } } if (!e.dead) { l[w++] = e; if (e.cx.r && (e.x || e.z)) { e.cx.x = e.x; e.cx.z = e.z; } } } l.length = w; G.cx = BASE;
    for (let i = this.tds.length - 1; i >= 0; i--) { const t = this.tds[i], d = t.d; t.t += dt; if (t.t >= t.dur || d.idx < 0) { d.own.free(d); this.tds[i] = this.tds[this.tds.length - 1]; this.tds.pop(); continue; } if (t.t < 0) { d.a = 0; continue; } d.a = t.a * Math.min(1, t.t / t.i) * Math.min(1, (t.dur - t.t) / t.o); if (t.grow) d.k = Math.min(1, t.t / (t.fill ?? t.dur)); }
    for (const b of this.layers) { b.p.flush(); b.d.flush(); b.m.flush(); b.s.flush(); b.a.flush(); b.r.flush(); b.g.flush(); } this.t.flush();
    this.ms += (Math.min(40, performance.now() - t0) - this.ms) * 0.04; this.slack = Math.max(0.4, Math.min(1, 1 - (this.ms - 3) / 6));
  }
  safe(f: () => void) { try { f(); } catch (x) { console.error('[fx]', x); } }
  clear() { this.stop(); for (const b of this.layers) { b.p.clear(); b.d.clear(); b.m.clear(); b.s.clear(); b.a.clear(); b.g.clear(); } this.t.clear(); }
  dispose() { this.clear(); for (const b of this.layers) for (const x of [b.g, b.d, b.m, b.s, b.a, b.r]) x.dispose(); this.foe.p.dispose(); this.own.p.dispose(); this.t.dispose(); this.root.removeFromParent(); }
}
export { mkCx, G, BASE };
export { angDiff, RED };
