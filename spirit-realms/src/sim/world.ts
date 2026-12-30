/** 一个世界实例：实体容器、空间索引、同步复制。玩法逻辑全部在 systems/ 与 combat/ 中。 */
import type { WeatherId, WorldDef } from '../shared/types';
import type { EntView, FxEvent, MoveSnap, SMsg } from '../shared/protocol';
import { ANIM_CODES } from '../shared/protocol';
import { DT, VIEW_STATIC, VIEW_UNIT } from '../shared/constants';
import { Rng, hashStr } from '../shared/math';
import { ColliderSet, collidersFor, collidersForSolids, groundAt } from '../shared/physics';
import type { Terrain } from '../shared/terrain';
import type { Ent, PlayerEnt, Unit } from './ents';
import { isUnit } from './ents';
import { FOLLOW } from './combat/rules';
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
  practice?: boolean;
  follow = FOLLOW;
  key: string; def: WorldDef; seed: number; game: Game; terrain: Terrain; rng: Rng;
  time = 0;                                   // 本实例运行秒数
  weather: WeatherId = 'clear';
  ents = new Map<number, Ent>(); units = new Map<number, Unit>(); players = new Map<number, PlayerEnt>();
  /** 空间网格：单位与静态物分开存放，单位查询不必扫过成片的树石 */
  private statics = new Map<number, Set<Ent>>(); private movers = new Map<number, Set<Ent>>(); private cellOf = new Map<number, number>();
  cols = new ColliderSet();
  state: Record<string, any> = {};            // 各系统私有状态
  tier = 0;                                   // 秘境阶位（0=普通世界）
  private fxq: { x: number; z: number; e: FxEvent; to?: number }[] = [];
  private known = new Map<number, Map<number, Known>>(); /** 因链路积压停过快照的玩家：恢复后先做一次全量核对 */ private behind = new Set<number>();
  private tickN = 0;
  private dirtyStatic = new Set<number>(); private gone: number[] = [];
  leftAt = 0;

  constructor(game: Game, key_: string, def: WorldDef, seed: number, tier = 0) {
    this.game = game; this.key = key_; this.def = def; this.seed = seed; this.tier = tier;
    this.rng = new Rng(hashStr(key_ + ':' + seed)); this.terrain = game.terrain(def, seed, tier);
    this.cols.add(...collidersForSolids(this.terrain));
  }
  // ───── 实体管理 ─────
  /** 传入除 id/rev/mrev 外的完整实体；返回同一对象 */
  add<T extends Ent>(e: Omit<T, 'id' | 'rev' | 'mrev'> & { id?: number }): T {
    const o = e as unknown as T; o.id = e.id ?? this.game.nextId(); o.rev = 1; o.mrev = 1;
    this.ents.set(o.id, o); if (isUnit(o)) this.units.set(o.id, o); if (o.kind === 'player') this.players.set(o.id, o);
    if (!isUnit(o)) this.dirtyStatic.add(o.id);   // 新的墙、平台、建筑、掉落当 tick 就下发，不等全量巡视
    this.reindex(o); this.recollide(o); return o;
  }
  get<T extends Ent = Ent>(id: number | undefined): T | undefined { return id === undefined ? undefined : this.ents.get(id) as T | undefined; }
  unit(id: number | undefined): Unit | undefined { return id === undefined ? undefined : this.units.get(id); }
  remove(e: Ent) { if (this.detach(e)) e.dead = true; }
  /** 从本世界的全部索引中摘除（不标记死亡，供玩家换界用）；其他玩家在下次同步时收到 del */
  detach(e: Ent): boolean {
    if (!this.ents.delete(e.id)) return false; this.units.delete(e.id); this.players.delete(e.id); this.known.delete(e.id); this.behind.delete(e.id); this.seenAt.delete(e.id); this.gone.push(e.id);
    const c = this.cellOf.get(e.id); if (c !== undefined) { (isUnit(e) ? this.movers : this.statics).get(c)?.delete(e); this.cellOf.delete(e.id); } this.cols.remove(e.id); return true;
  }
  /** 视图字段变化后调用：触发同步并刷新碰撞体 */
  touch(e: Ent) { e.rev++; if (!isUnit(e)) { this.dirtyStatic.add(e.id); this.recollide(e); } }
  recollide(e: Ent) { if (isUnit(e) || e.kind === 'drop' || e.kind === 'plot' || e.kind === 'portal' || e.kind === 'extract' || e.kind === 'grave') return; this.cols.set(e.id, collidersFor(viewOf(e))); }
  /** 位置变化后调用（单位每 tick 自动调用） */
  reindex(e: Ent) { const k = key(e.x, e.z), o = this.cellOf.get(e.id); if (o === k) return; const g = isUnit(e) ? this.movers : this.statics; if (o !== undefined) g.get(o)?.delete(e); let s = g.get(k); if (!s) g.set(k, s = new Set()); s.add(e); this.cellOf.set(e.id, k); }
  // ───── 查询 ─────
  each(x: number, z: number, r: number, fn: (e: Ent, d: number) => void) { this.scan(this.movers, x, z, r, fn); this.scan(this.statics, x, z, r, fn); }
  /** 只遍历静态物 / 只遍历单位 */
  eachStatic(x: number, z: number, r: number, fn: (e: Ent, d: number) => void) { this.scan(this.statics, x, z, r, fn); }
  eachUnit(x: number, z: number, r: number, fn: (u: Unit, d: number) => void) { this.scan(this.movers, x, z, r, fn as (e: Ent, d: number) => void); }
  private scan(g: Map<number, Set<Ent>>, x: number, z: number, r: number, fn: (e: Ent, d: number) => void) {
    if (!(Math.abs(x) < 1e5 && Math.abs(z) < 1e5)) return; r = Math.min(r, 4000);   // 离谱的坐标附近不会有东西，也别让循环走不到头
    const i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = Math.floor((x - r) / CELL); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const s = g.get((i + 2048) * 4096 + (j + 2048)); if (!s?.size) continue;
      for (const e of s) { if (e.dead) continue; const dx = e.x - x, dz = e.z - z, q = dx * dx + dz * dz, lim = isUnit(e) ? r + e.radius : r; if (q <= lim * lim) fn(e, Math.sqrt(q)); }
    }
  }
  unitsIn(x: number, z: number, r: number, f?: (u: Unit) => boolean): Unit[] { const o: Unit[] = []; this.eachUnit(x, z, r, u => { if (u.hp > 0 && (!f || f(u))) o.push(u); }); return o; }
  nearest(x: number, z: number, r: number, f: (u: Unit) => boolean): Unit | undefined { let b: Unit | undefined, bd = 1e9; this.eachUnit(x, z, r, (u, d) => { if (u.hp > 0 && d < bd && f(u)) { b = u; bd = d; } }); return b; }
  ground(x: number, z: number, y = 1e4) { return groundAt(this.terrain, this.cols, x, z, y); }
  isWater(x: number, z: number) { const t = this.terrain; if (t.water === null) return false; const h = t.height(x, z); return h < t.water - 0.05 && (t.void === null || h > t.void); }   // 岛外的虚空不算水
  isVoid(x: number, z: number) { const t = this.terrain; return t.void !== null && t.height(x, z) <= t.void; }
  // ───── 特效与消息 ─────
  /** 广播视觉事件；x,z 用于兴趣范围裁剪；to=仅发给该玩家实体 */
  fx(e: FxEvent, x?: number, z?: number, to?: number) { const a = e as { x?: number; z?: number }; this.fxq.push({ x: x ?? a.x ?? NaN, z: z ?? a.z ?? NaN, e, to }); }
  broadcast(m: SMsg) { for (const p of this.players.values()) p.conn && this.game.send(p, m); }
  // ───── 主循环 ─────
  tick(dt = DT) {
    this.time += dt; this.tickN++;
    for (const s of this.game.systems) if (s.tick) this.game.guard(() => s.tick!(this, dt));
    for (const e of this.ents.values()) { if (e.expire !== undefined && this.time >= e.expire && !e.dead) { e.dead = true; e.onExpire?.(); } if (e.dead) this.remove(e); }
    for (const u of this.units.values()) this.reindex(u);
  }
  /** 新玩家加入时重置其已知集合 */
  resetKnown(p: PlayerEnt) { this.known.set(p.id, new Map()); }
  private lastMove = new Map<number, { x: number; y: number; z: number; r: number; h: number; a: string }>();
  /** 每人上回全扫静物时站在哪。静物有增减、变化会即时下发，全扫只管「走近了才看见」：每半秒一次，挪出 12 米（传送）当场补 */
  private seenAt = new Map<number, { x: number; z: number }>();
  flush() {
    // 单位位移版本（按同步精度量化后比较，静止单位不产生流量）
    for (const u of this.units.values()) {
      const x = Math.round(u.x * 100), y = Math.round(u.y * 100), z = Math.round(u.z * 100), r = Math.round(u.rot * 100), h = Math.ceil(u.hp / u.stats.maxHp * 200), l = this.lastMove.get(u.id);
      if (!l) { this.lastMove.set(u.id, { x, y, z, r, h, a: u.anim }); u.mrev++; } else if (l.x !== x || l.y !== y || l.z !== z || l.r !== r || l.h !== h || l.a !== u.anim) { l.x = x; l.y = y; l.z = z; l.r = r; l.h = h; l.a = u.anim; u.mrev++; }
    }
    if (this.tickN % 200 === 0) for (const id of this.lastMove.keys()) if (!this.units.has(id)) this.lastMove.delete(id);
    // 同一次同步内多名玩家看到的是同一份视图，只生成一次
    const fxq = this.fxq, views = new Map<number, EntView>(), moves = new Map<number, MoveSnap>(); this.fxq = [];
    const view = (e: Ent, viewer: number) => {
      let v = views.get(e.id); if (!v) views.set(e.id, v = viewOf(e));
      // 雷印的层数只给施印者看，齐爆特效仍广播给所有人。
      if (!isUnit(e) || !e.statuses.some(s => s.id === 'ultmark')) return v;
      return { ...v, st: v.st?.filter(([id], i) => id !== 'ultmark' || e.statuses[i].src === viewer) };
    };
    const move = (e: Unit) => {
      const old = moves.get(e.id); if (old) return old;
      const v: MoveSnap = [e.id, r2(e.x), r2(e.y), r2(e.z), r2(e.rot), Math.max(0, ANIM_CODES.indexOf(e.anim)), e.hp > 0 ? Math.max(0.001, Math.round(e.hp / e.stats.maxHp * 1000) / 1000) : 0];
      // 攒格只捎一个数字，钉剑增减才重发带剑位的完整外观。
      if (e.kind === 'player' && e.ultOn?.style) v.push(e.ultOn.seg!);
      moves.set(e.id, v); return v;
    };
    for (const p of this.players.values()) {
      if (!p.conn) continue; if (p.conn.busy?.()) { this.behind.add(p.id); continue; } let kn = this.known.get(p.id); if (!kn) this.known.set(p.id, kn = new Map());
      const first = kn.size === 0, at = this.seenAt.get(p.id), full = this.behind.delete(p.id) || (this.tickN + p.id) % 10 === 0 || !at || (at.x - p.x) ** 2 + (at.z - p.z) ** 2 > 144, add: EntView[] = [], upd: EntView[] = [], del: number[] = [], u: MoveSnap[] = [];
      if (full) this.seenAt.set(p.id, { x: p.x, z: p.z });
      const visit = (e: Ent) => {
        const k = kn!.get(e.id);
        if (!k) { kn!.set(e.id, { rev: e.rev, mrev: e.mrev }); add.push(view(e, p.id)); return; }
        if (k.rev !== e.rev) { k.rev = e.rev; k.mrev = e.mrev; upd.push(view(e, p.id)); }
        else if (isUnit(e) && k.mrev !== e.mrev && e.id !== p.id) { k.mrev = e.mrev; u.push(move(e)); }
      };
      for (const e of this.units.values()) {
        const d = (e.x - p.x) ** 2 + (e.z - p.z) ** 2;
        // 已知玩家到移除边界才离场，否则快骑经过缓冲带时会在旁人眼里停在原地。
        if (e.id === p.id || d < VIEW_UNIT ** 2 || e.kind === 'player' && d <= (VIEW_UNIT + 15) ** 2 && kn.has(e.id)) visit(e);
      }
      if (full || first) this.eachStatic(p.x, p.z, VIEW_STATIC, visit);
      else for (const id of this.dirtyStatic) { const e = this.ents.get(id); if (e && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < VIEW_STATIC * VIEW_STATIC) visit(e); }
      if (full) for (const id of kn.keys()) { const e = this.ents.get(id); if (e) { if (e.id === p.id) continue; const lim = (isUnit(e) ? VIEW_UNIT : VIEW_STATIC) + 15; if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 <= lim * lim) continue; } kn.delete(id); del.push(id); }
      else for (const id of this.gone) if (!this.ents.has(id) && kn.delete(id)) del.push(id);
      if (add.length || upd.length || del.length) this.game.send(p, { m: 'ents', add: add.length ? add : undefined, upd: upd.length ? upd : undefined, del: del.length ? del : undefined });
      this.game.send(p, { m: 'snap', t: r2(this.time), u, v: this.game.vitals(p), time: Math.round(this.game.save.time * 1e4) / 1e4 });
      const fx: FxEvent[] = []; for (const f of fxq) { if (f.to !== undefined ? f.to === p.id : Number.isNaN(f.x) || (f.x - p.x) ** 2 + (f.z - p.z) ** 2 < (f.e.f === 'ultwave' ? 48 * 48 : 110 * 110)) fx.push(f.e); }
      if (fx.length) this.game.send(p, { m: 'fx', e: fx });
    }
    this.dirtyStatic.clear(); this.gone.length = 0;
  }
}
const r2 = (v: number) => Math.round(v * 100) / 100;
