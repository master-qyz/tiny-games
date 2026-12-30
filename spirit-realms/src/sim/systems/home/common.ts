/** 家园系统公共层：建筑索引、生命周期钩子、环境场、就近箱子出入库 */
import type { BeastInst, BuildFunc, BuildingDef, ItemStack } from '../../../shared/types';
import type { BldEnt, PlayerEnt, PlotEnt } from '../../ents';
import type { World } from '../../world';
import type { Game } from '../../game';
import { STORE_REACH } from '../../../shared/building';
import { REACH } from '../../../shared/constants';
import { getItem } from '../../../shared/data';
import { hashStr } from '../../../shared/math';
import { svc } from '../../services';
import { put, pull, sum, type Bag } from '../progress/bag';

/** 地块实体的附加字段（随农田存档） */
export interface Plot extends PlotEnt {
  slot?: number; fert?: boolean; care?: boolean; rainbow?: boolean;
  liked?: number;              // 喜好元素已加成的品质
  lit?: number;                // 光照剩余秒数
  cold?: number;               // 寒气保鲜剩余秒数（短时效果，不入存档）
  elAt?: number;               // 最近一次元素积累时刻（防多段技能刷量）
  lamp?: boolean; vis?: string;
}
/** 环境场：由灵枢柱每秒刷新，供温度/光照/工坊/牧场/减伤查询 */
export interface Field { kind: 'heat' | 'cool' | 'light' | 'craft' | 'ranch' | 'ward'; x: number; z: number; r: number; eff: number }
export interface HomeState {
  all: Set<BldEnt>; byT: Map<BuildFunc['t'], Set<BldEnt>>; hearths: Set<BldEnt>; powered: Set<BldEnt>; scanAt: number;
  plots: Set<Plot>; grid: Map<string, Plot>; fields: Field[]; acc: Record<string, [sum: number, due: number]>; turn: number; falling: { at: number; id: number }[];
  /** 拆旧屋退料时，倾倒出来的东西由它接住，不落地 */ sink?: (s: ItemStack) => void;
}
export const home = (w: World): HomeState => w.state.home ??= { all: new Set(), byT: new Map(), hearths: new Set(), powered: new Set(), scanAt: 0, plots: new Set(), grid: new Map(), fields: [], acc: {}, turn: 0, falling: [] } as HomeState;
const EMPTY: ReadonlySet<BldEnt> = new Set();
export const ofType = (w: World, t: BuildFunc['t']): ReadonlySet<BldEnt> => home(w).byT.get(t) ?? EMPTY;
export const isBld = (e: unknown): e is BldEnt => !!e && !(e as BldEnt).dead && (e as BldEnt).kind === 'bld';
/** 周期节流：每 sec 秒返回一次累计 dt，否则 0。各周期首次触发时刻按名称错开，避免挤在同一 tick */
export function pulse(w: World, k: string, dt: number, sec: number): number { const a = home(w).acc[k] ??= [0, sec * (0.3 + 0.7 * (hashStr(k) % 97) / 97)]; a[0] += dt; if (a[0] < a[1] - 1e-6) return 0; const v = a[0]; a[0] = 0; a[1] = sec; return v; }
/** 逐体作业分摊到 SLICES 个 tick：本 tick 轮到的编号余数；每个实体两次推进间隔恰为 SLICES 个 tick */
export const SLICES = 10;
export const slice = (w: World): number => { const h = home(w); return h.turn = (h.turn + 1) % SLICES; };

/** 按建筑功能注册的生命周期：init 在建成与读档后调用（fresh 区分），gone 在拆除/摧毁时调用 */
export interface BldHook { init?(w: World, e: BldEnt, fresh: boolean): void; gone?(w: World, e: BldEnt, by: PlayerEnt | null): void; block?(w: World, e: BldEnt): string | null }
export const bldHooks = new Map<BuildFunc['t'], BldHook>();

export function indexBld(w: World, e: BldEnt) {
  const h = home(w), t = e.def.func.t; if (h.all.has(e)) return; h.all.add(e); let s = h.byT.get(t); if (!s) h.byT.set(t, s = new Set()); s.add(e); if (e.def.power) h.powered.add(e); if (e.def.glow || e.def.warm) h.hearths.add(e);
}
export function unindexBld(w: World, e: BldEnt) { const h = home(w); h.all.delete(e); h.byT.get(e.def.func.t)?.delete(e); h.powered.delete(e); h.hearths.delete(e); }
/** 收录其他系统直接 w.add 的建筑（天然遗迹等），并剔除已消失的 */
export function rescan(w: World) { const h = home(w); for (const e of h.all) if (e.dead || w.ents.get(e.id) !== e) unindexBld(w, e); for (const e of w.ents.values()) if (e.kind === 'bld' && !e.dead) indexBld(w, e); }
export const byUid = (w: World, uid: string | undefined) => { if (uid) for (const e of home(w).all) if (e.data.uid === uid) return e; return undefined; };

/** 存档中的灵兽（主人离线也可取得） */
export const instOf = (g: Game, pid: string, uid: string): BeastInst | undefined => g.save.players[pid]?.beasts.find(b => b.uid === uid);
export const ownerOf = (g: Game, pid: string): PlayerEnt | undefined => { const p = g.players.get(pid); return p?.conn ? p : undefined; };
export const reach = (p: PlayerEnt, e: BldEnt, r = REACH + 2.5) => p.hp > 0 && p.downed === undefined && Math.hypot(e.x - p.x, e.z - p.z) <= r + e.radius && Math.abs(e.y - p.y) < 8;
export const openUi = (w: World, p: PlayerEnt, e: BldEnt, ui: string, data?: unknown) => w.game.send(p, { m: 'open', ui, id: e.id, data });
export const magic = (w: World, s: string, e: { x: number; y: number; z: number }, up = 0.6) => w.fx({ f: 'magic', s, x: e.x, y: e.y + up, z: e.z });

// ───── 物品堆与箱子 ─────
export const stackOf = (id: string, n: number, q?: number): ItemStack => q && q > 1 ? { id, n, q: q as ItemStack['q'] } : { id, n };
/** 产物列表中入堆，超过 cap 格则返回放不下的数量 */
export function pile(l: ItemStack[], id: string, n: number, q: number | undefined, cap: number): number {
  const max = Math.max(1, getItem(id)?.stack ?? 99), qq = q && q > 1 ? q : undefined;
  for (const s of l) if (n > 0 && s.id === id && (s.q ?? 1) === (qq ?? 1) && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
  while (n > 0 && l.length < cap) { const k = Math.min(n, max); l.push(stackOf(id, k, qq)); n -= k; }
  return n;
}
const changed = (w: World, e: BldEnt) => { let n = 0; for (const s of e.data._items as Bag) if (s) n++; e.data.n = n; w.touch(e); };
export function chestsNear(w: World, x: number, z: number, r = STORE_REACH): BldEnt[] {
  const o: [BldEnt, number][] = []; for (const e of ofType(w, 'chest')) { if (e.dead || e.carried !== undefined || !e.data._items) continue; const d = Math.hypot(e.x - x, e.z - z); if (d <= r) o.push([e, d]); }
  return o.sort((a, b) => a[1] - b[1]).map(v => v[0]);
}
/** 送入最近箱子：优先已有同类的箱子；返回放不下的数量 */
export function stash(w: World, x: number, z: number, s: ItemStack, r?: number): number {
  let n = s.n; const l = chestsNear(w, x, z, r);
  for (const same of [true, false]) for (const e of l) { if (n <= 0) return 0; const b = e.data._items as Bag; if (same !== b.some(k => k?.id === s.id)) continue; const left = put(b, s.id, n, s.q); if (left < n) { n = left; changed(w, e); } }
  return n;
}
/** 入箱，放不下的落地；返回入箱的数量 */
export const stashOrDrop = (w: World, x: number, y: number, z: number, s: ItemStack): number => { const n = stash(w, x, z, s); if (n > 0) svc.spawnDrop(w, x, y, z, { ...s, n }); return s.n - n; };
export const chestCount = (w: World, x: number, z: number, id: string) => chestsNear(w, x, z).reduce((n, e) => n + sum(e.data._items, id), 0);
export function chestPull(w: World, x: number, z: number, id: string, n: number): number { let got = 0; for (const e of chestsNear(w, x, z)) { if (got >= n) break; const k = pull(e.data._items, id, n - got); if (k) { got += k; changed(w, e); } } return got; }
/** 倾倒内容物 */
export const spill = (w: World, e: { x: number; y: number; z: number }, l: (ItemStack | null)[], owner?: string) => { const sink = home(w).sink; for (const s of l) if (s && s.n > 0) if (sink) sink(s); else svc.spawnDrop(w, e.x, e.y + 0.5, e.z, { ...s }, owner); };

// ───── 环境场查询 ─────
export function fieldAt(w: World, kind: Field['kind'], x: number, z: number): number { let m = 0; for (const f of home(w).fields) if (f.kind === kind && f.eff > m && (f.x - x) ** 2 + (f.z - z) ** 2 <= f.r * f.r) m = f.eff; return m; }
/** 用电设施是否在运转（不耗电者恒为真） */
export const running = (e: BldEnt) => !((e.def.power ?? 0) > 0) || !!e.data.on;
/** 是否被灯火/灵光照亮（夜间作物继续生长） */
export function litAt(w: World, x: number, z: number): boolean {
  for (const e of ofType(w, 'light')) {
    if (e.carried !== undefined || w.game.opts.attach && !e.data.lit) continue;
    const f = e.def.func as Extract<BuildFunc, { t: 'light' }>; if (running(e) && (e.x - x) ** 2 + (e.z - z) ** 2 <= f.radius * f.radius) return true; }
  for (const e of home(w).hearths) if (e.def.glow && running(e) && (e.x - x) ** 2 + (e.z - z) ** 2 <= e.def.glow ** 2) return true;
  return fieldAt(w, 'light', x, z) > 0;
}
/**
 * 该处设施造成的温度变化(℃)，玩家系统查询：体感 = 基础 + envTempAt(w,x,z,基础)。
 * 传入 base 时会收敛：供热最多升到 26℃，制冷最多降到 16℃，不会矫枉过正。
 */
export function envTempAt(w: World, x: number, z: number, base?: number): number {
  let hot = 0, cold = 0;
  for (const e of ofType(w, 'heater')) { const f = e.def.func as Extract<BuildFunc, { t: 'heater' }>; if (!running(e)) continue; const d = Math.hypot(e.x - x, e.z - z); if (d > f.radius) continue; const v = f.temp * Math.min(1, 1.6 - d / f.radius); if (v > 0) hot = Math.max(hot, v); else cold = Math.min(cold, v); }
  for (const e of home(w).hearths) { if (!e.def.warm || !running(e)) continue; const [r, v] = e.def.warm, d = Math.hypot(e.x - x, e.z - z); if (d <= r) hot = Math.max(hot, v * Math.min(1, 1.6 - d / r)); }
  for (const f of home(w).fields) { if (f.kind !== 'heat' && f.kind !== 'cool') continue; if ((f.x - x) ** 2 + (f.z - z) ** 2 > f.r * f.r) continue; if (f.kind === 'heat') hot = Math.max(hot, 8 + 6 * f.eff); else cold = Math.min(cold, -8 - 6 * f.eff); }
  if (base !== undefined) { hot = Math.max(0, Math.min(hot, 26 - base)); cold = Math.min(0, Math.max(cold, 16 - base)); if (base < 10) cold = 0; if (base > 32) hot = 0; }
  return hot + cold;
}
export const slotsOf = (d: BuildingDef) => (d.func as { slots?: number }).slots ?? 0;
