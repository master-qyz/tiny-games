/** 一个世界实例：实体容器、空间索引、同步复制。玩法逻辑全部在 systems/ 与 combat/ 中。 */
import type { WeatherId, WorldDef } from '../shared/types';
import type { EntView, FxEvent, MoveSnap, SMsg } from '../shared/protocol';
import { ANIM_CODES } from '../shared/protocol';
import { DT, VIEW_STATIC, VIEW_UNIT } from '../shared/constants';
import { Rng, hashStr } from '../shared/math';
import { ColliderSet, collidersFor, collidersForSolids, groundAt } from '../shared/physics';
import { createTerrain, type Terrain } from '../shared/terrain';
import type { Ent, PlayerEnt, Unit } from './ents';
import { isUnit } from './ents';
import { viewOf } from './views';
import type { Game } from './game';

const CELL = 16;
const key = (x: number, z: number) => (Math.floor(x / CELL) + 2048) * 4096 + (Math.floor(z / CELL) + 2048);
/** 系统：每个世界实例共用同一系统对象，状态请放在 w.state[id] */
export interface System {
  id: string;
  /** 注册命令/事件（整局游戏只调用一次） */
  register?(g: Game): void;
  /** 世界实例创建时（在 load 之前） */
  init?(w: World): void;
  tick?(w: World, dt: number): void;
  /** 世界无人期间的离线推进（秒） */
  catchUp?(w: World, sec: number): void;
  save?(w: World): unknown;
  load?(w: World, data: any): void;
}
interface Known { rev: number; mrev: number }
export class World {
  key: string; def: WorldDef; seed: number; game: Game; terrain: Terrain; rng: Rng;
  time = 0;                                   // 本实例运行秒数
  weather: WeatherId = 'clear';
  ents = new Map<number, Ent>(); units = new Map<number, Unit>(); players = new Map<number, PlayerEnt>();
  cells = new Map<number, Set<Ent>>(); private cellOf = new Map<number, number>();
  cols = new ColliderSet();
  state: Record<string, any> = {};            // 各系统私有状态
  tier = 0;                                   // 秘境阶位（0=普通世界）
  private fxq: { x: number; z: number; e: FxEvent; to?: number }[] = [];
  private known = new Map<number, Map<number, Known>>();
  private tickN = 0;
  private dirtyStatic = new Set<number>();
  leftAt = 0;

  constructor(game: Game, key_: string, def: WorldDef, seed: number, tier = 0) {
    this.game = game; this.key = key_; this.def = def; this.seed = seed; this.tier = tier;
    this.rng = new Rng(hashStr(key_ + ':' + seed)); this.terrain = createTerrain(def, seed, tier || undefined);
    this.cols.add(...collidersForSolids(this.terrain));
  }
  // ───── 实体管理 ─────
  /** 传入除 id/rev/mrev 外的完整实体；返回同一对象 */
  add<T extends Ent>(e: Omit<T, 'id' | 'rev' | 'mrev'> & { id?: number }): T {
    const o = e as unknown as T; o.id = e.id ?? this.game.nextId(); o.rev = 1; o.mrev = 1;
    this.ents.set(o.id, o); if (isUnit(o)) this.units.set(o.id, o); if (o.kind === 'player') this.players.set(o.id, o);
    this.reindex(o); this.recollide(o); return o;
  }
  get<T extends Ent = Ent>(id: number | undefined): T | undefined { return id === undefined ? undefined : this.ents.get(id) as T | undefined; }
  unit(id: number | undefined): Unit | undefined { return id === undefined ? undefined : this.units.get(id); }
  remove(e: Ent) {
    if (!this.ents.delete(e.id)) return; this.units.delete(e.id); this.players.delete(e.id); this.known.delete(e.id);
    const c = this.cellOf.get(e.id); if (c !== undefined) { this.cells.get(c)?.delete(e); this.cellOf.delete(e.id); } this.cols.remove(e.id); e.dead = true;
  }
  /** 视图字段变化后调用：触发同步并刷新碰撞体 */
  touch(e: Ent) { e.rev++; if (!isUnit(e)) { this.dirtyStatic.add(e.id); this.recollide(e); } }
  recollide(e: Ent) { if (isUnit(e) || e.kind === 'drop' || e.kind === 'plot' || e.kind === 'portal' || e.kind === 'extract' || e.kind === 'grave') return; this.cols.set(e.id, collidersFor(viewOf(e))); }
  /** 位置变化后调用（单位每 tick 自动调用） */
  reindex(e: Ent) { const k = key(e.x, e.z), o = this.cellOf.get(e.id); if (o === k) return; if (o !== undefined) this.cells.get(o)?.delete(e); let s = this.cells.get(k); if (!s) this.cells.set(k, s = new Set()); s.add(e); this.cellOf.set(e.id, k); }
  // ───── 查询 ─────
  each(x: number, z: number, r: number, fn: (e: Ent, d: number) => void) {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const s = this.cells.get((i + 2048) * 4096 + (j + 2048)); if (s) for (const e of s) { if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.sqrt(dx * dx + dz * dz); if (d <= r || (d <= r + e.radius && isUnit(e))) fn(e, d); }
    }
  }
  unitsIn(x: number, z: number, r: number, f?: (u: Unit) => boolean): Unit[] { const o: Unit[] = []; this.each(x, z, r, e => { if (isUnit(e) && e.hp > 0 && (!f || f(e))) o.push(e); }); return o; }
  nearest(x: number, z: number, r: number, f: (u: Unit) => boolean): Unit | undefined { let b: Unit | undefined, bd = 1e9; this.each(x, z, r, (e, d) => { if (isUnit(e) && e.hp > 0 && d < bd && f(e)) { b = e; bd = d; } }); return b; }
  ground(x: number, z: number, y = 1e4) { return groundAt(this.terrain, this.cols, x, z, y); }
  isWater(x: number, z: number) { const t = this.terrain; return t.water !== null && t.height(x, z) < t.water - 0.05; }
  isVoid(x: number, z: number) { const t = this.terrain; return t.void !== null && t.height(x, z) <= t.void; }
  // ───── 特效与消息 ─────
  /** 广播视觉事件；x,z 用于兴趣范围裁剪；to=仅发给该玩家实体 */
  fx(e: FxEvent, x?: number, z?: number, to?: number) { const a = e as { x?: number; z?: number }; this.fxq.push({ x: x ?? a.x ?? NaN, z: z ?? a.z ?? NaN, e, to }); }
  broadcast(m: SMsg) { for (const p of this.players.values()) p.conn && this.game.send(p, m); }
  // ───── 主循环 ─────
  tick(dt = DT) {
    this.time += dt; this.tickN++;
    for (const s of this.game.systems) s.tick?.(this, dt);
    for (const e of [...this.ents.values()]) { if (e.expire !== undefined && this.time >= e.expire && !e.dead) { e.dead = true; e.onExpire?.(); } if (e.dead) this.remove(e); }
    for (const u of this.units.values()) this.reindex(u);
  }
  /** 新玩家加入时重置其已知集合 */
  resetKnown(p: PlayerEnt) { this.known.set(p.id, new Map()); }
  private lastMove = new Map<number, string>();
  flush() {
    // 单位位移版本
    for (const u of this.units.values()) { const s = `${u.x.toFixed(2)},${u.y.toFixed(2)},${u.z.toFixed(2)},${u.rot.toFixed(2)},${u.anim},${Math.ceil(u.hp / u.stats.maxHp * 200)}`; if (this.lastMove.get(u.id) !== s) { this.lastMove.set(u.id, s); u.mrev++; } }
    if (this.tickN % 200 === 0) for (const id of this.lastMove.keys()) if (!this.units.has(id)) this.lastMove.delete(id);
    const full = this.tickN % 5 === 0, fxq = this.fxq; this.fxq = [];
    for (const p of this.players.values()) {
      if (!p.conn) continue; let kn = this.known.get(p.id); if (!kn) this.known.set(p.id, kn = new Map());
      const first = kn.size === 0, add: EntView[] = [], upd: EntView[] = [], del: number[] = [], u: MoveSnap[] = [];
      const visit = (e: Ent) => {
        const k = kn!.get(e.id);
        if (!k) { kn!.set(e.id, { rev: e.rev, mrev: e.mrev }); add.push(viewOf(e)); return; }
        if (k.rev !== e.rev) { k.rev = e.rev; k.mrev = e.mrev; upd.push(viewOf(e)); }
        else if (isUnit(e) && k.mrev !== e.mrev && e.id !== p.id) { k.mrev = e.mrev; u.push([e.id, r2(e.x), r2(e.y), r2(e.z), r2(e.rot), Math.max(0, ANIM_CODES.indexOf(e.anim)), Math.round(e.hp / e.stats.maxHp * 1000) / 1000]); }
      };
      for (const e of this.units.values()) if (e.id === p.id || (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < VIEW_UNIT * VIEW_UNIT) visit(e);
      if (full || first) this.each(p.x, p.z, VIEW_STATIC, e => { if (!isUnit(e)) visit(e); });
      else for (const id of this.dirtyStatic) { const e = this.ents.get(id); if (e && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < VIEW_STATIC * VIEW_STATIC) visit(e); }
      for (const id of kn.keys()) { const e = this.ents.get(id); if (!e) { kn.delete(id); del.push(id); } else if (full) { const lim = (isUnit(e) ? VIEW_UNIT : VIEW_STATIC) + 15; if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 > lim * lim && e.id !== p.id) { kn.delete(id); del.push(id); } } }
      if (add.length || upd.length || del.length) this.game.send(p, { m: 'ents', add: add.length ? add : undefined, upd: upd.length ? upd : undefined, del: del.length ? del : undefined });
      this.game.send(p, { m: 'snap', t: r2(this.time), u, v: this.game.vitals(p), time: Math.round(this.game.save.time * 1e4) / 1e4 });
      const fx: FxEvent[] = []; for (const f of fxq) { if (f.to !== undefined ? f.to === p.id : Number.isNaN(f.x) || (f.x - p.x) ** 2 + (f.z - p.z) ** 2 < 110 * 110) fx.push(f.e); }
      if (fx.length) this.game.send(p, { m: 'fx', e: fx });
    }
    this.dirtyStatic.clear();
  }
}
const r2 = (v: number) => Math.round(v * 100) / 100;
