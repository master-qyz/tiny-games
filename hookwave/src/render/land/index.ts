// 陆地总装：高度场 → 地形网格 → 海床物 → 部件（植被、港口、地标、礁石）。部件缺席时照样能跑。
import * as THREE from 'three';
import type { EnvState, IslandKind, RegionDef } from '../../core/types';
import { Rng } from '../../core/rng';
import { clamp } from '../../core/math';
import type { Engine, FrameInfo } from '../engine';
import type { HarborView, LandApi } from '../api';
import { buildOwn, compose, ORG, SPAN, type LandField, type Own } from '../../world/terrain';
import { harborPad, landmarkSpot, type BuildFlora, type BuildHarbor, type BuildLandmark, type BuildRocks, type HarborPad, type IslandCtx, type Part } from './api';
import { createTerrain } from './terrain-mesh';
import { createSeabed } from './seabed';
import { createSunken } from './sunken';
import LandWorker from './terrain.worker?worker&inline';

interface PartsModule { buildFlora?: BuildFlora; buildHarbor?: BuildHarbor; buildLandmark?: BuildLandmark; buildRocks?: BuildRocks; getLib?(e: Engine, r: RegionDef): { release(): void } }
const PARTS = import.meta.glob('./parts/index.ts') as Record<string, () => Promise<PartsModule>>;
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));
/** 选项只给开发页用：parts=false 不装部件，worker=false 强制主线程分片 */
export interface LandOptions { parts?: boolean; worker?: boolean }
export interface LandView extends LandApi { field: LandField; /** 太阳远影：高于该高度才照得到太阳（R16F，世界 xz 同 bounds）。植被、海面可共用 */ sunTex(): THREE.Texture; stats(): Record<string, number> }

async function generate(region: RegionDef, useWorker: boolean, tick: (k: number) => void): Promise<Own[]> {
  const defs = region.islands, out: Own[] = new Array(defs.length); let done = 0, next = 0; const order = defs.map((_, i) => i).sort((a, b) => defs[b]!.r - defs[a]!.r);
  if (useWorker && typeof Worker !== 'undefined' && defs.length > 1) try {
    const n = Math.min(3, defs.length, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    await Promise.all(Array.from({ length: n }, () => new Promise<void>((res, rej) => {
      const w = new LandWorker(), t = setTimeout(() => { w.terminate(); rej(new Error('timeout')); }, 25000), end = (f: () => void) => { clearTimeout(t); w.terminate(); f(); };
      let pend = 0; const go = () => { if (next < order.length) { const i = order[next++]!; pend++; w.postMessage({ i, def: defs[i], region }); } else if (!pend) end(res); }; // 手上总压着两座岛：主线程在忙别的时 Worker 不至于干等
      w.onerror = (e) => { e.preventDefault(); end(() => rej(new Error('worker'))); };
      w.onmessage = (e: MessageEvent<{ i: number; own: Own }>) => { out[e.data.i] = e.data.own; pend--; tick(++done / defs.length); go(); }; go(); go();
    }))); return out;
  } catch { /* 落到主线程 */ }
  for (let i = 0; i < defs.length; i++) { if (!out[i]) { out[i] = buildOwn(defs[i]!, region); await breathe(); } tick((i + 1) / defs.length); }
  return out;
}
const fallbackHarbor = (id: string, name: string, p: HarborPad): HarborView => { const at = (k: number, s = 0) => [p.x + p.dir[0] * k - p.dir[1] * s, p.z + p.dir[1] * k + p.dir[0] * s] as const, [bx, bz] = at(p.berthOut), [cx, cz] = at(p.pad * 3.4, p.pad * 1.6); return { id, name, berth: { x: bx, z: bz, yaw: Math.atan2(-p.dir[1], p.dir[0]) }, cam: { pos: [cx, 16, cz], look: [p.x, 6, p.z] }, spots: [-8, -3, 3, 8].map((s) => { const [x, z] = at(p.pad * 0.55, s); return { x, y: p.y, z, yaw: Math.atan2(-p.dir[0], -p.dir[1]) }; }) }; };

export async function buildLand(engine: Engine, region: RegionDef, flags: Record<string, number>, onProgress: (k: number) => void = () => {}, opt: LandOptions = {}): Promise<LandView> {
  let field: LandField; const gen = generate(region, opt.worker !== false, (k) => onProgress(k * 0.55)), load = opt.parts === false ? undefined : PARTS['./parts/index.ts'], mod = load ? await load() : null, hold = mod?.getLib?.(engine, region), own = await gen; // Worker 算地形时主线程正好把部件贴图烤好
  field = compose(region, own, flags); onProgress(0.62); await breathe();
  const kinds = [...new Set(region.islands.map((d) => d.kind))].sort((a, b) => (a === 'home' ? 1 : 0) - (b === 'home' ? 1 : 0)).slice(0, 2) as IslandKind[];
  const terrain = createTerrain(engine, region, kinds, own.reduce((s, o) => s + o.tiles.length, 0)), group = new THREE.Group(); group.name = 'land'; group.add(terrain.group);
  let fed = 0; await terrain.setField(field, async () => { onProgress(0.62 + 0.18 * Math.min(1, ++fed / (field.tiles.length + 1))); await breathe(); });
  const bed = createSeabed(engine, region, () => field, terrain.u); group.add(bed.group); const sunk = createSunken(engine, region, () => field), cloudy = region.seabed.kind === 'cloud'; if (sunk) group.add(sunk.group);

  // 部件
  interface Isle { own: Own; parts: Part[]; harbor: HarborView | null }
  const isles: Isle[] = own.map((o) => ({ own: o, parts: [], harbor: null })), nrm = (x: number, z: number, out: THREE.Vector3) => { const e = 1.5; return out.set(field.heightAt(x - e, z) - field.heightAt(x + e, z), 2 * e, field.heightAt(x, z - e) - field.heightAt(x, z + e)).normalize(); }, tmp = new THREE.Vector3();
  // 隐藏中的岛也要按「它在场」的高度建部件，否则剧情让它现身时树都栽在海底
  const full = mod && field.owners.length < own.reduce((s, o) => s + o.tiles.length, 0) ? compose(region, own, Object.fromEntries(region.islands.flatMap((d) => (d.shownIf ? [[d.shownIf, 1]] : [])))) : null, live = field; if (full) field = full;
  for (let i = 0; i < isles.length; i++) {
    const s = isles[i]!, d = s.own.def, pad = harborPad(d), c: IslandCtx = { engine, q: engine.q, region, def: d, rng: new Rng(d.seed * 733 + 11), heightAt: (x, z) => field.heightAt(x, z), slopeAt: (x, z) => 1 - nrm(x, z, tmp).y, normalAt: nrm, own: s.own, mats: terrain.u.uMat.value ?? undefined };
    if (mod) { const add = (p: Part | null | undefined, nm: string) => { if (p) { p.object.name = nm; s.parts.push(p); group.add(p.object); } return p; };
      add(mod.buildRocks?.(c), 'rocks'); await breathe(); add(mod.buildFlora?.(c), 'flora'); await breathe(); add(mod.buildLandmark?.(c, flags), 'landmark'); if (pad && mod.buildHarbor) s.harbor = (add(mod.buildHarbor(c, pad, flags), 'harbor') as ReturnType<BuildHarbor>).view; await breathe(); }
    if (pad && !s.harbor) s.harbor = fallbackHarbor(d.id, d.harbor!.name ?? d.name, pad); onProgress(0.8 + (0.2 * (i + 1)) / isles.length);
  }
  field = live; hold?.release();
  const harbors: HarborView[] = [], col: { x: number; z: number; r: number }[] = [], GRID = 64, cells = new Map<number, { x: number; z: number; r: number }[]>();
  const visible = () => new Set(field.owners), refresh = () => { const v = visible(); harbors.length = 0; col.length = 0; cells.clear();
    for (const s of isles) { const on = v.has(s.own.id); for (const p of s.parts) p.object.visible = on; if (!on) continue; if (s.harbor) harbors.push(s.harbor); for (const f of s.own.floes) if (f.r > 5) col.push({ x: f.x, z: f.z, r: f.r * 0.92 }); for (const p of s.parts) if (p.colliders) col.push(...p.colliders); }
    for (const c of col) for (let j = Math.floor((c.z - c.r) / GRID); j <= Math.floor((c.z + c.r) / GRID); j++) for (let i = Math.floor((c.x - c.r) / GRID); i <= Math.floor((c.x + c.r) / GRID); i++) { const k = i * 4096 + j, a = cells.get(k); if (a) a.push(c); else cells.set(k, [c]); } };
  refresh(); onProgress(1);
  const colliders = (x: number, z: number, r: number) => { const out = new Set<{ x: number; z: number; r: number }>(); for (let j = Math.floor((z - r) / GRID); j <= Math.floor((z + r) / GRID); j++) for (let i = Math.floor((x - r) / GRID); i <= Math.floor((x + r) / GRID); i++) for (const c of cells.get(i * 4096 + j) ?? []) if (Math.hypot(c.x - x, c.z - z) < c.r + r) out.add(c); return [...out]; };
  let busy = false;
  /** 归岛建设等级：露着的岛才改，藏着的等它现身 */
  const levels = (fl: Record<string, number>) => { const v = visible(); for (const s of isles) if (v.has(s.own.id)) for (const p of s.parts) p.setFlags?.(fl); };
  const api: LandView = {
    group, harbors, field, heightAt: (x, z) => field.heightAt(x, z), heightTex: terrain.heightTex, bounds: terrain.bounds, colliders,
    collide(x, z, r) {
      let ox = 0, oz = 0, hit = false; const s = field.sdfAt(x, z);
      if (s < r) { const e = 3; let gx = field.sdfAt(x + e, z) - field.sdfAt(x - e, z), gz = field.sdfAt(x, z + e) - field.sdfAt(x, z - e); const l = Math.hypot(gx, gz); if (l < 1e-4) { gx = 1; gz = 0; } else { gx /= l; gz /= l; } ox += gx * (r - s); oz += gz * (r - s); hit = true; }
      for (const c of colliders(x, z, r)) { const dx = x + ox - c.x, dz = z + oz - c.z, d = Math.hypot(dx, dz) || 1e-3, p = c.r + r - d; if (p > 0) { ox += (dx / d) * p; oz += (dz / d) * p; hit = true; } }
      return hit ? { x: ox, z: oz } : null;
    },
    update(env: EnvState, f: FrameInfo) { terrain.update(f.camera, f.t); bed.update(env, f); sunk?.update(f); if (cloudy) terrain.group.visible = f.camera.position.y > -3; /* 天海的岛从云下看是倒悬的岩根（undersky），高度图那层斜坡到格子边就断了，不能露出来 */ const v = visible(), cp = f.camera.position; for (const s of isles) { if (!v.has(s.own.id)) continue; const d = Math.hypot(cp.x - s.own.def.x, cp.y, cp.z - s.own.def.z); const deep = cp.y < -3, far = d - s.own.def.r > 160; // 潜下去以后：陆上的树一棵也看不见，港口隔一段水雾也看不见，别白画（连影子那一遍一起省）
      for (const p of s.parts) { const nm = p.object.name, on = !(deep && (nm === 'flora' || ((far || cloudy) && nm === 'harbor'))); if (p.object.visible !== on) p.object.visible = on; if (!on) continue; p.lod?.(deep && nm === 'rocks' ? Math.max(d, s.own.def.r + 80) : d); p.update?.(env, f); } } },
    setFlags(fl) { levels(fl); const next = compose(region, own, fl); if (next.owners.join() === field.owners.join() || busy) { if (busy) pending = fl; return; } busy = true; void terrain.setField(next).then(() => { field = next; api.field = next; bed.reset(); refresh(); levels(fl); busy = false; if (pending) { const p = pending; pending = null; api.setFlags(p); } }); },
    sunTex: () => terrain.u.uSunH.value!, stats: () => ({ tiles: field.tiles.length, isles: isles.length }),
    dispose() { for (const s of isles) for (const p of s.parts) p.dispose(); bed.dispose(); sunk?.dispose(); terrain.dispose(); group.removeFromParent(); },
  };
  let pending: Record<string, number> | null = null; void clamp; void ORG; void SPAN; void landmarkSpot;
  return api;
}
export { harborPad, landmarkSpot };
