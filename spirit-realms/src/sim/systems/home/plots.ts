/** 地块：创建/成长/播种/收割。farm.ts 负责把玩家动作与幻技接到这里 */
import type { CropDef, Element, ItemStack } from '../../../shared/types';
import type { BldEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { footprint, quarterOf, tillBlock, tillCell } from '../../../shared/building';
import { getCrop } from '../../../shared/data';
import { clamp } from '../../../shared/math';
import { svc } from '../../services';
import { clearMark } from '../../combat/react';
import { produced, traceOf, type ArraySource } from '../array';
import { home, magic, stackOf, type Plot } from './common';

export const MAX_PLOTS = 700, IDLE_LIFE = 1800;
const cellKey = (x: number, z: number) => Math.floor(x) + ',' + Math.floor(z);
export const plotAt = (w: World, x: number, z: number) => home(w).grid.get(cellKey(x, z));
export const ripe = (e: Plot) => !!e.crop && e.growth >= 1;

export function addPlot(w: World, x: number, y: number, z: number, owner: string, bed?: BldEnt, slot?: number): Plot {
  const e = w.add<Plot>({ kind: 'plot', x, y, z, rot: 0, radius: 0.5, height: 0.2, growth: 0, water: bed ? 0 : 0.15, quality: 1, boost: {}, owner, bld: bed?.id, slot, dry: 0 });
  const h = home(w); h.plots.add(e); if (!bed) h.grid.set(cellKey(x, z), e); return e;
}
export function removePlot(w: World, e: Plot) { const h = home(w); h.plots.delete(e); if (e.bld === undefined) h.grid.delete(cellKey(e.x, e.z)); w.remove(e); }
/** 种植床的格位坐标 */
export function bedSpots(e: BldEnt): { x: number; y: number; z: number }[] {
  const f = e.def.func; if (f.t !== 'plot') return []; const [hx, hz] = footprint(e.def, quarterOf(e.rot)), cols = Math.max(1, Math.min(f.slots, Math.round(Math.sqrt(f.slots * hx / hz)))), rows = Math.ceil(f.slots / cols), o = [];
  for (let i = 0; i < f.slots; i++) o.push({ x: e.x - hx + (i % cols + 0.5) * 2 * hx / cols, y: e.y + e.def.size[1], z: e.z - hz + (Math.floor(i / cols) + 0.5) * 2 * hz / rows });
  return o;
}
/** 外观相关字段有可见变化时才同步 */
export function show(w: World, e: Plot, force = false) {
  const v = `${e.crop ?? ''}|${e.growth >= 1 ? 'R' : Math.floor(e.growth * 25)}|${Math.ceil(e.water * 5)}|${Math.floor(e.quality * 2)}|${hint(e) ?? ''}`; if (!force && v === e.vis) return; e.vis = v; w.touch(e);
}
/** 已积累足够、可能引发变异的元素 */
export const hint = (e: Plot): Element | undefined => { const c = e.crop ? getCrop(e.crop) : undefined; let b: Element | undefined, m = 1; for (const k of c?.mutate ?? []) { const v = e.boost[k.element] ?? 0; if (v >= m) { m = v; b = k.element; } } return b; };

// ───── 开垦 ─────
/** 在圆内由近及远开垦至多 n 格，返回实际格数；why 收集失败原因 */
export function till(w: World, x: number, z: number, r: number, n: number, owner: string, why?: { s?: string }): number {
  const h = home(w), cells: [number, number, number][] = [], R = Math.max(0.75, r);
  for (let cx = tillCell(x - R); cx <= x + R; cx++) for (let cz = tillCell(z - R); cz <= z + R; cz++) { const d = Math.hypot(cx - x, cz - z); if (d <= R) cells.push([cx, cz, d]); }
  cells.sort((a, b) => a[2] - b[2]); if (!cells.length) return 0;
  const block: { x: number; z: number; hx: number; hz: number }[] = []; let made = 0;
  w.each(x, z, R + 8, e => { if (e.kind === 'bld') { const [hx, hz] = footprint(e.def, quarterOf(e.rot)); if (e.def.solid || e.def.func.t !== 'decor') block.push({ x: e.x, z: e.z, hx, hz }); } else if ((e.kind === 'node' && e.def.kind !== 'fish') || e.kind === 'chest' || e.kind === 'npc' || e.kind === 'portal') { const q = e.kind === 'node' ? Math.max(0.2, e.def.radius * e.scale * 0.8) : 0.8; if (e.kind !== 'node' || e.hp > 0) block.push({ x: e.x, z: e.z, hx: q, hz: q }); } });
  for (const [cx, cz] of cells) {
    if (made >= n) break; if (h.grid.has(cellKey(cx, cz))) continue;
    const b = tillBlock(w.terrain, cx, cz); if (b) { if (why) why.s ??= b; continue; }
    if (block.some(k => Math.abs(k.x - cx) < k.hx + 0.42 && Math.abs(k.z - cz) < k.hz + 0.42)) { if (why) why.s ??= '这里被占用了'; continue; }
    if (h.plots.size >= MAX_PLOTS) { if (why) why.s = '此界的农田已达上限'; break; }
    addPlot(w, cx, w.terrain.height(cx, cz), cz, owner); made++;
  }
  if (made) w.fx({ f: 'magic', s: 'till', x, y: w.terrain.height(x, z), z, n: made }); return made;
}

// ───── 成长 ─────
export interface GrowEnv { night: number; rain: boolean; spirit: boolean; world: string }
/** 推进 dt 秒。湿润正常、干燥停滞；夜晚 ×0.5（有光照除外）；适宜气候 +50%。寒气未散的那段时间不耗水（按占比折算，离线大步推进也不多免）。返回 false 表示地块应当荒废 */
export function growPlot(e: Plot, dt: number, env: GrowEnv): boolean {
  if (e.lit) e.lit = Math.max(0, e.lit - dt); let sip = 1; if (e.cold && dt > 0) { sip = 1 - Math.min(dt, e.cold) / dt; e.cold = Math.max(0, e.cold - dt); }
  if (env.rain) e.water = Math.min(1, e.water + dt * 0.05);
  const c = e.crop ? getCrop(e.crop) : undefined;
  if (!c) { if (!env.rain) e.water = Math.max(0, e.water - dt * 0.0015); return e.bld !== undefined || (e.dry += dt) < IDLE_LIFE; }
  if (e.growth >= 1) return true;
  const rate = (c.climate?.includes(env.world as never) ? 1.5 : 1) * (e.lamp || e.lit ? 1 : 1 - 0.5 * env.night) * (env.spirit ? 1.5 : 1) / c.grow;
  const thirst = c.thirst * sip, need = (1 - e.growth) / rate, act = Math.min(dt, need), wet = env.rain ? act : Math.min(act, e.water / Math.max(1e-5, thirst));
  if (!env.rain) e.water = Math.max(0, e.water - thirst * act);
  e.growth += wet * rate; e.dry += act - wet; if (e.growth >= 1 - 1e-6) mature(e, c); return true;
}
/** 成熟时结算照料：几乎没断过水 +0.5，长期干渴 -0.3 */
function mature(e: Plot, c: CropDef) { e.growth = 1; if (e.care) return; e.care = true; e.quality += e.dry < c.grow * 0.1 ? 0.5 : e.dry > c.grow * 0.6 ? -0.3 : 0; }
/** 直接推进成长秒数（催熟）。干燥时减半 */
export function boostGrow(e: Plot, sec: number) { const c = e.crop ? getCrop(e.crop) : undefined; if (!c || e.growth >= 1 || !(sec > 0)) return false; e.growth += sec * (e.water > 0 ? 1 : 0.5) / c.grow; if (e.growth >= 1) mature(e, c); return true; }
export function wither(e: Plot, frac: number) { if (e.crop && e.growth < 1) e.growth = Math.max(0.02, e.growth - frac); }
/** 元素积累：用于变异与喜好品质。elAt 限制同一地块被多段技能瞬间刷满 */
export function addBoost(w: World, e: Plot, el: Element, n: number) {
  const c = e.crop ? getCrop(e.crop) : undefined; if (!c || !(n > 0)) return; const k = w.time - (e.elAt ?? -9) < 0.35 ? 0.25 : 1; e.elAt = w.time;
  e.boost[el] = Math.min(8, (e.boost[el] ?? 0) + n * k);
  if (c.likes === el) { const add = Math.min(0.15 * n * k, 1.2 - (e.liked ?? 0)); if (add > 0) { e.liked = (e.liked ?? 0) + add; e.quality += add; } boostGrow(e, 6 * n * k); }
}

// ───── 播种与收割 ─────
export function sow(w: World, e: Plot, crop: string, owner?: string): boolean {
  const c = getCrop(crop); if (!c || e.crop || e.dead) return false;
  if (w.game.opts.attach) { clearMark(w, e); if (e.data) delete e.data.wheat; }
  e.crop = crop; e.growth = 0; e.dry = 0; e.boost = {}; e.liked = 0; e.care = e.rainbow = false; if (owner) e.owner = owner; if (c.climate?.includes(w.def.id as never)) e.quality += 0.2;
  show(w, e, true); magic(w, 'plant', e, 0.2); return true;
}
export interface HarvestOpt { array?: ArraySource; p?: PlayerEnt | null; sink?: (s: ItemStack) => void; /** 设施收割：留种自动补种 */ replant?: boolean; dbl?: number; quiet?: boolean }
export function harvest(w: World, e: Plot, o: HarvestOpt = {}): { crop: string; n: number; q: number } | null {
  if (w.game.opts.attach && e.data?._lesson) return null;
  const c = e.crop ? getCrop(e.crop) : undefined; if (!c || e.growth < 1 || e.dead) return null; const r = w.rng, p = o.p ?? null, mods = p?.stats.mods ?? {};
  const rider = w.game.opts.attach && c.id === 'pumpkin' ? e.data?.hosts?.[0]?.sp : undefined;
  const into = traceOf(e)?.into;
  let out = into ? getCrop(into) ?? c : c;
  if (!into) for (const m of c.mutate ?? []) { const b = e.boost[m.element] ?? 0, into = b >= 1 ? getCrop(m.into) : undefined; if (into && r.chance(m.chance * clamp(b / 3, 0.34, 2))) { out = into; break; } }
  const mutated = out !== c, Q = clamp(e.quality + (mods.luck ?? 0) * 0.5 + (e.cold ? 0.4 : 0), 1, 5), q = Math.min(5, Math.floor(Q) + (r.chance(Q % 1) ? 1 : 0));
  const want = r.int(out.out.n[0], out.out.n[1]) * (1 + Math.max(-0.5, mods.farm ?? 0) + (q - 1) * 0.08), count = Math.max(1, Math.floor(want) + (r.chance(want % 1) ? 1 : 0)) * (o.dbl && r.chance(o.dbl) ? 2 : 1);
  const emit = (s: ItemStack, dx?: number, dz = 0) => {
    let d;
    if (dx !== undefined) d = svc.spawnDrop(w, e.x + dx, e.y, e.z + dz, s, o.array?.owner);
    else if (o.sink) o.sink(s);
    else if (p) svc.giveOrDrop(p, s.id, s.n, s.q);
    else d = svc.spawnDrop(w, e.x, e.y + .4, e.z, s, o.array?.owner);
    if (w.game.opts.attach) produced(w, e, s.id, o.array, d);
  };
  const n = rider === 'leafox' ? 3 : rider === 'pebblehog' ? 8 : rider === 'voltel' ? 6 : count;
  const item = !mutated && rider === 'cindercub' ? 'lanternpumpkin' : out.out.id;
  if (rider === 'voltel') {
    for (let i = 0; i < n; i++) emit({ id: item, n: 1 }, 2 * Math.sin(i), 2 * Math.cos(i));
  } else emit(stackOf(item, n, q));
  if (rider === 'dewmoth') emit({ id: 'dewdrop', n: 2 });
  if (rider === 'magnetoad') emit({ id: 'windstone', n: 1 });
  if (mutated) emit({ id: out.seed, n: r.chance(0.4) ? 2 : 1 }); else if (!o.replant && !c.regrow && r.chance(0.35 + Math.min(0.3, mods.luck ?? 0))) emit({ id: c.seed, n: 1 });
  if (w.game.opts.attach) { clearMark(w, e); if (e.data) delete e.data.wheat; }
  e.boost = {}; e.liked = 0; e.fert = e.care = e.rainbow = false; e.quality = 1; e.dry = 0; e.cold = 0;
  if (c.regrow) e.growth = clamp(c.regrow, 0, 0.95); else { e.crop = undefined; e.growth = 0; if (o.replant || e.data?._seed) sow(w, e, c.id); }
  show(w, e, true); if (!o.quiet) { magic(w, 'harvest', e, 0.4); if (mutated) w.fx({ f: 'text', x: e.x, y: e.y + 1.2, z: e.z, text: `异变·${out.name}`, color: '#ffcf3c' }); }
  w.game.bus.emit('harvest', { p, w, crop: out.id, n }); if (p) svc.addXp(p, 2 + Math.round(out.grow / 90) + (mutated ? 10 : 0)); return { crop: out.id, n, q };
}
