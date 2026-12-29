/**
 * 跨模块服务表。每个系统在自己的模块顶层 `Object.assign(svc, {...})` 注册实现，其他模块只通过 svc 调用，避免循环依赖。
 * 谁实现见 docs/ARCHITECTURE.md。
 */
import type { BeastInst, Element, ItemStack, LoadoutSlot, Payload, Rarity, SkillKey, SkillOp, StatusApply, StatMods, WorldFx, StatusId, Proc, WorldId } from '../shared/types';
import type { Aim, Faction } from '../shared/protocol';
import type { BeastEnt, BldEnt, CastCtx, ChestEnt, Conn, DropEnt, Ent, NodeEnt, PlayerEnt, RaiderEnt, Unit } from './ents';
import type { World } from './world';
import type { Game } from './game';

export interface Services {
  // ── 战斗引擎 combat/ ──
  makeCtx(caster: Unit | null, el: Element, o?: Partial<CastCtx>): CastCtx;
  castOps(w: World, caster: Unit | null, ops: SkillOp[], ctx: CastCtx): void;
  /** 玩家按键施放（检查冷却/灵力/状态），返回是否成功 */
  castSkill(w: World, p: PlayerEnt, key: SkillKey, aim: Aim): boolean;
  basicAttack(w: World, p: PlayerEnt, aim: Aim): boolean;
  /** 造成伤害并处理附着/反应/状态/吸血/斩杀，返回实际伤害 */
  hit(w: World, src: Unit | null, tgt: Unit, pl: Payload, ctx: CastCtx): number;
  /** 纯伤害（环境、饥饿、摔落、dot） */
  hurt(w: World, tgt: Unit, n: number, o?: { src?: Unit | null; el?: Element; crit?: boolean; silent?: boolean; trueDmg?: boolean }): number;
  heal(w: World, src: Unit | null, tgt: Unit, n: number): void;
  addShield(w: World, tgt: Unit, n: number, dur?: number): void;
  applyStatus(w: World, tgt: Unit, s: StatusApply, src?: Unit | null): void;
  clearStatus(w: World, tgt: Unit, id: StatusId): void;
  hasStatus(tgt: Unit, id: StatusId): boolean;
  applyElement(w: World, tgt: Unit, el: Element, gauge: number, src: Unit | null, ctx?: CastCtx): void;
  addBuff(w: World, tgt: Unit, b: { id: string; name: string; dur: number; stats?: StatMods; procs?: Proc[] }): void;
  refreshStats(u: Unit): void;
  /** 能否伤害/能否增益 */
  hostile(a: Unit, b: Unit): boolean;
  /** 灵阵变化后重新编译并刷新面板 */
  recompile(p: PlayerEnt): void;
  addUlt(p: PlayerEnt, n: number): void;
  /** 挥工具打中了资源：引出身上幻技增益里会干活的追加 */
  toolStruck(w: World, p: PlayerEnt, at: { x: number; y: number; z: number }, ctx: CastCtx): void;
  // ── 灵兽 creatures ──
  newInst(sp: string, lv: number, o?: Partial<BeastInst>): BeastInst;
  /** 给玩家一只灵兽（入灵兽囊，更新图鉴，触发 capture 事件） */
  giveBeast(p: PlayerEnt, inst: BeastInst, how: 'capture' | 'befriend' | 'breed' | 'reward'): void;
  spawnBeast(w: World, sp: string, lv: number, x: number, z: number, o?: { mode?: BeastEnt['mode']; inst?: BeastInst; owner?: number; mut?: string; shiny?: boolean; scale?: number; home?: BeastEnt['home']; faction?: Faction; team?: string; elite?: boolean; mul?: number }): BeastEnt;
  spawnRaider(w: World, squad: string, lv: number, x: number, z: number): RaiderEnt;
  tryCapture(w: World, p: PlayerEnt, b: BeastEnt, talismanBonus: number, extra: number): void;
  refreshCompanions(p: PlayerEnt): void;     // 根据 f1/f2 召出/收回随行
  addBeastXp(p: PlayerEnt, inst: BeastInst, xp: number): void;
  addMastery(p: PlayerEnt, inst: BeastInst, n: number): void;
  unitDied(w: World, u: Unit, killer: Unit | null): void;     // 战斗引擎在 hp<=0 时调用；分派掉落/重生/倒地
  // ── 背包与物品 items ──
  /** 返回放不下的数量（不会自动落地，由调用方处理；想自动落地用 giveOrDrop）；秘境中自动进灵囊且不发 gather 事件（撤离清空 p.realm 后用 giveOrDrop 转入主背包即计数） */
  give(p: PlayerEnt, id: string, n: number, q?: Rarity, silent?: boolean): number;
  take(p: PlayerEnt, id: string, n: number): boolean;
  count(p: PlayerEnt, id: string): number;
  /** from=由该玩家亲手丢下：不与旁边的掉落合堆，自己走开前也不会被吸回来 */
  spawnDrop(w: World, x: number, y: number, z: number, s: ItemStack, owner?: string, from?: string): DropEnt | null;
  addXp(p: PlayerEnt, n: number): void;
  addJade(p: PlayerEnt, n: number): void;
  /** 给物品，放不下的掉在脚边 */
  giveOrDrop(p: PlayerEnt, id: string, n: number, q?: Rarity, silent?: boolean): void;
  /** 背包 + 12m 内储物箱的材料数量；takeNear 一次性扣除整张清单（不足则不扣，返回 false） */
  countNear(p: PlayerEnt, id: string): number;
  takeNear(p: PlayerEnt, cost: { id: string; n: number }[], mul?: number): boolean;
  /** 悟性 */
  addInsight(p: PlayerEnt, n: number): void;
  /** 救起倒地玩家（hp=回复生命比例） */
  raise(p: PlayerEnt, hp: number): void;
  /** 就寝/起身：全员就寝则跳到清晨（床交互 act='sleep' 时调用） */
  sleep(w: World, p: PlayerEnt): void;
  /** 打开储物箱界面（建筑 func.t='chest'），之后内容变化自动重发 */
  openStore(w: World, p: PlayerEnt, e: BldEnt): void;
  // ── 采集 gather / 种田 farm / 建造 build ──
  /** 对非战斗实体施加生活作用（资源点/地块/建筑/掉落/宝箱机关）。返回是否产生效果 */
  worldHit(w: World, src: Unit | null, e: Ent, fx: WorldFx, ctx?: CastCtx): boolean;
  /** 对一片地面施加作用（开垦、浇水、冻结水面、升温、收割、吹送掉落） */
  groundFx(w: World, src: Unit | null, x: number, z: number, r: number, fx: WorldFx, ctx?: CastCtx): void;
  /** temp=存在秒数的临时资源点；永久资源点请传稳定的 slot(≥10000)，采尽状态按 slot 存档 */
  spawnNode(w: World, def: string, x: number, z: number, o?: { temp?: number; scale?: number; slot?: number }): NodeEnt | null;
  regrowNodes(w: World, x: number, z: number, r: number, n: number, kinds?: string[]): number;
  sowArea(w: World, p: PlayerEnt, x: number, z: number, r: number): number;
  // ── 灵枢柱/生活系统 life ──
  /** 把配方加入设施队列（材料已在此函数内扣除） */
  enqueueCraft(w: World, p: PlayerEnt, bldId: number, recipe: string, n: number): boolean;
  /** 建筑受损（野兽/界主可调用）：归零即摧毁并散落内容，上层随之坍塌；天然遗迹无效 */
  hurtBuilding(w: World, e: BldEnt, n: number, src?: Unit | null): void;
  facilityBoost(w: World, x: number, z: number, r: number, mul: number, dur: number): void;
  // ── 世界与秘境 ──
  unlockWorld(p: PlayerEnt | null, id: WorldId): void;
  /** 玩家死亡后回到床/星门（主世界） */
  respawn(p: PlayerEnt): void;
  downPlayer(w: World, p: PlayerEnt, killer: Unit | null): void;
  travel(p: PlayerEnt, worldKey: string, x?: number, z?: number): void;
  openChest(w: World, p: PlayerEnt, c: ChestEnt): void;
  setWeather(w: World, id: string, dur: number): void;
  reveal(w: World, p: PlayerEnt, r: number, dur: number): void;
  realmPlayerDied(w: World, p: PlayerEnt, killer: Unit | null): void;
  rollLoot(w: World, tier: number, bias: number, p?: PlayerEnt): ItemStack;
  // ── 坐骑 ──
  /** 从坐骑上下来；why=摔下来的缘由（有则三秒内不能再骑）。没骑着时什么也不做 */
  unride(w: World, p: PlayerEnt, why?: string): void;
  // ── 通用 ──
  slotUnlocked(p: PlayerEnt, s: LoadoutSlot): boolean;
  /** 嘲讽：dur 秒内强制 AI 单位 u 以 src 为目标（灵兽/掠夺者；对玩家无效） */
  taunt(w: World, u: Unit, src: Unit, dur: number): void;
  toast(p: PlayerEnt, text: string, kind?: 'info' | 'good' | 'bad' | 'epic', icon?: string): void;
  connOf(p: PlayerEnt): Conn | null;
}
/** 未注册的服务被调用时给出清晰报错（可空操作的打印一次警告） */
const warned = new Set<string>();
export const svc: Services = new Proxy({} as Record<string, unknown>, {
  get(t, k: string) { if (k in t) return t[k]; return (..._a: unknown[]) => { if (!warned.has(k)) { warned.add(k); console.warn(`[svc] 服务未实现: ${k}`); } return undefined; }; },
  set(t, k: string, v) { t[k] = v; return true; },
}) as unknown as Services;
/** 玩家实体 -> 所属 Game（只拿到 p 的服务用；一个 Node 进程内可能有多个房间，禁止用模块级单例） */
export const games = new WeakMap<PlayerEnt, Game>();
export const gameOf = (p: PlayerEnt): Game => games.get(p)!;
