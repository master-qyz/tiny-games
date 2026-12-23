/**
 * 跨模块服务表。每个系统在自己的模块顶层 `Object.assign(svc, {...})` 注册实现，其他模块只通过 svc 调用，避免循环依赖。
 * 谁实现见 docs/ARCHITECTURE.md。
 */
import type { BeastInst, Element, ItemStack, LoadoutSlot, Payload, Rarity, SkillKey, SkillOp, StatusApply, StatMods, WorldFx, StatusId, Proc, WorldId } from '../shared/types';
import type { Aim, Faction } from '../shared/protocol';
import type { BeastEnt, CastCtx, ChestEnt, Conn, DropEnt, Ent, NodeEnt, PlayerEnt, RaiderEnt, Unit } from './ents';
import type { World } from './world';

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
  // ── 灵兽 creatures ──
  newInst(sp: string, lv: number, o?: Partial<BeastInst>): BeastInst;
  /** 给玩家一只灵兽（入灵兽囊，更新图鉴，触发 capture 事件） */
  giveBeast(p: PlayerEnt, inst: BeastInst, how: 'capture' | 'befriend' | 'breed' | 'reward'): void;
  spawnBeast(w: World, sp: string, lv: number, x: number, z: number, o?: { mode?: BeastEnt['mode']; inst?: BeastInst; owner?: number; mut?: string; shiny?: boolean; scale?: number; home?: BeastEnt['home']; faction?: Faction; team?: string }): BeastEnt;
  spawnRaider(w: World, squad: string, lv: number, x: number, z: number): RaiderEnt;
  tryCapture(w: World, p: PlayerEnt, b: BeastEnt, talismanBonus: number, extra: number): void;
  refreshCompanions(p: PlayerEnt): void;     // 根据 f1/f2 召出/收回随行
  addBeastXp(p: PlayerEnt, inst: BeastInst, xp: number): void;
  addMastery(p: PlayerEnt, inst: BeastInst, n: number): void;
  unitDied(w: World, u: Unit, killer: Unit | null): void;     // 战斗引擎在 hp<=0 时调用；分派掉落/重生/倒地
  // ── 背包与物品 items ──
  /** 返回放不下的数量；秘境中自动进灵囊 */
  give(p: PlayerEnt, id: string, n: number, q?: Rarity, silent?: boolean): number;
  take(p: PlayerEnt, id: string, n: number): boolean;
  count(p: PlayerEnt, id: string): number;
  spawnDrop(w: World, x: number, y: number, z: number, s: ItemStack, owner?: string): DropEnt | null;
  addXp(p: PlayerEnt, n: number): void;
  addJade(p: PlayerEnt, n: number): void;
  // ── 采集 gather / 种田 farm / 建造 build ──
  /** 对非战斗实体施加生活作用（资源点/地块/建筑/掉落/宝箱机关）。返回是否产生效果 */
  worldHit(w: World, src: Unit | null, e: Ent, fx: WorldFx, ctx?: CastCtx): boolean;
  /** 对一片地面施加作用（开垦、浇水、冻结水面、升温、收割、吹送掉落） */
  groundFx(w: World, src: Unit | null, x: number, z: number, r: number, fx: WorldFx, ctx?: CastCtx): void;
  spawnNode(w: World, def: string, x: number, z: number, o?: { temp?: number; scale?: number; slot?: number }): NodeEnt | null;
  regrowNodes(w: World, x: number, z: number, r: number, n: number): number;
  sowArea(w: World, p: PlayerEnt, x: number, z: number, r: number): number;
  // ── 灵枢柱/生活系统 life ──
  /** 把配方加入设施队列（材料已在此函数内扣除） */
  enqueueCraft(w: World, p: PlayerEnt, bldId: number, recipe: string, n: number): boolean;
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
  // ── 通用 ──
  slotUnlocked(p: PlayerEnt, s: LoadoutSlot): boolean;
  toast(p: PlayerEnt, text: string, kind?: 'info' | 'good' | 'bad' | 'epic', icon?: string): void;
  connOf(p: PlayerEnt): Conn | null;
}
/** 未注册的服务被调用时给出清晰报错（可空操作的打印一次警告） */
const warned = new Set<string>();
export const svc: Services = new Proxy({} as Record<string, unknown>, {
  get(t, k: string) { if (k in t) return t[k]; return (..._a: unknown[]) => { if (!warned.has(k)) { warned.add(k); console.warn(`[svc] 服务未实现: ${k}`); } return undefined; }; },
  set(t, k: string, v) { t[k] = v; return true; },
}) as unknown as Services;
