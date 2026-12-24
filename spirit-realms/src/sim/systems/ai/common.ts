/** 灵兽/掠夺者 AI 公用：私有记忆结构、身体能力、可行动判定、预警登记 */
import type { SpeciesDef, StatMods, StatusId, UnitStats } from '../../../shared/types';
import { getSpecies, getTrait } from '../../../shared/data';
import { addMods } from '../../../shared/formulas';
import type { FxEvent } from '../../../shared/protocol';
import type { BeastEnt, PlayerEnt, RaiderEnt, SummonEnt, Unit } from '../../ents';
import type { World } from '../../world';
import type { Path } from './nav';

export type Npc = BeastEnt | RaiderEnt;
export interface Cast { t: number; until: number; run: () => void; done?: number; hold?: number }
/** AI 私有记忆（BeastEnt.ai / RaiderEnt.ai） */
export interface Brain {
  st: string; since: number; until: number;     // 状态机
  seed: number;                                  // 错峰
  hate: Map<number, number>; by: Map<number, number>;   // 仇恨 / 玩家实体伤害贡献
  taunt?: { id: number; until: number };
  tgt?: number; seenAt: number; retarget: number;
  cd: Record<string, number>; next: number;      // 招式冷却(到期时刻) / 公共后摇
  cast?: Cast;
  // 移动
  heading: number; steerAt: number; side: 1 | -1; px: number; pz: number; pt: number; stuck: number; fy: number;
  sx: number; sz: number;                        // 群体分离推力
  path?: Path; wantPath?: number; idleN: number;
  gx?: number; gz?: number;                      // 游走目标
  elite?: boolean; submit?: number; helpAt?: number; fedAt?: number; cap?: Capture; calm?: number; lodDt: number;
  [k: string]: any;
}
export interface Capture { pid: string; ok: boolean; n: number; i: number; next: number; uid?: string }
export const brain = (u: Npc) => u.ai as Brain;
export const newBrain = (w: World): Brain => ({ st: 'idle', since: w.time, until: w.time + w.rng.range(1, 5), seed: w.rng.int(0, 1000), hate: new Map(), by: new Map(), seenAt: -99, retarget: 0, cd: {}, next: 0, heading: w.rng.range(-3, 3), steerAt: 0, side: w.rng.chance(0.5) ? 1 : -1, px: 0, pz: 0, pt: 0, stuck: 0, fy: 0, sx: 0, sz: 0, idleN: 0, lodDt: 0 });

export interface Caps { fly: boolean; aqua: boolean; hover: number }
const FLY = new Set(['bird', 'bat', 'moth', 'manta', 'pinwheel', 'ghost', 'drone', 'swords']);
const AQUA = new Set(['fish', 'whale', 'manta', 'turtle', 'crab', 'octopus', 'clam']);
const capsOf = new Map<string, Caps>(); const GROUND: Caps = { fly: false, aqua: false, hover: 0 };
/** 身体能力：飞行/悬浮单位可越过水面与虚空；水族可入水 */
export function caps(u: Npc): Caps {
  if (u.kind === 'raider') return GROUND;
  let c = capsOf.get(u.sp);
  if (!c) { const d = getSpecies(u.sp), h = d?.body.hover ?? 0, fly = h >= 0.3 || (!!d && FLY.has(d.body.plan)); capsOf.set(u.sp, c = { fly, aqua: !!d && (d.family === 'aqua' || AQUA.has(d.body.plan)), hover: h || (fly ? 1.1 : 0) }); }
  return c;
}
export const def = (u: BeastEnt): SpeciesDef => getSpecies(u.sp)!;

const has = (u: Unit, id: StatusId) => u.statuses.some(s => s.id === id && s.left > 0);
export { has as hasSt };
const HARD: StatusId[] = ['stun', 'frozen', 'sleep', 'float', 'timestop'];
/** 被硬控（不能移动与出招，前摇被打断） */
export const stunned = (u: Unit) => u.statuses.length > 0 && u.statuses.some(s => s.left > 0 && HARD.includes(s.id));
export const rooted = (u: Unit) => u.statuses.length > 0 && has(u, 'root');
export const setState = (w: World, u: Npc, st: string, dur = 0) => { const b = brain(u); if (b.st !== st) { b.st = st; b.since = w.time; } b.until = w.time + dur; };
export const setMood = (w: World, u: Unit, m?: string) => { if (u.mood !== m) { u.mood = m; w.touch(u); } };
export const setAnim = (u: Unit, a: Unit['anim']) => { if (u.animLock <= 0) u.anim = a; };
export const d2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** 玩家方归属：玩家 / 随行 / 召唤物 -> 玩家实体 */
export function playerOf(w: World, u: Unit | null | undefined): PlayerEnt | undefined {
  if (!u) return undefined; if (u.kind === 'player') return u;
  const o = u.kind === 'beast' ? u.owner : u.kind === 'summon' ? (u as SummonEnt).owner : undefined; if (o === undefined) return undefined;
  const x = w.unit(o); return x && x !== u ? playerOf(w, x) : undefined;
}
export const alivePlayer = (p: PlayerEnt) => p.hp > 0 && p.downed === undefined && !p.dead;

/** 面板：基础 + 特性/异变 被动 */
export const traitStats = (into: StatMods, traits: readonly string[] | undefined, mut?: string) => { for (const t of traits ?? []) addMods(into, getTrait(t)?.stats); if (mut) addMods(into, getTrait(mut)?.stats); return into; };
export const unitStats = (s: { hp: number; atk: number; def: number; spi: number }, mods: StatMods = {}): UnitStats => ({ maxHp: Math.max(1, Math.round(s.hp)), atk: s.atk, def: s.def, spi: s.spi, mods });
export const cloneStats = (s: UnitStats): UnitStats => ({ ...s, mods: { ...s.mods } });

/** 生效中的预警区域：掠夺者与随行灵兽据此闪避 */
export interface Tele { src: number; team: string; kind: 'circle' | 'cone' | 'line'; x: number; z: number; rot: number; size: number; angle: number; until: number }
export const teles = (w: World): Tele[] => (w.state.aiTele ??= []);
export function addTele(w: World, u: Unit, t: Omit<Tele, 'src' | 'team' | 'until' | 'angle'> & { angle?: number }, y: number, dur: number) {
  teles(w).push({ ...t, angle: t.angle ?? 1.4, src: u.id, team: u.team, until: w.time + dur });
  w.fx({ f: 'tele', src: u.id, kind: t.kind, x: t.x, y, z: t.z, rot: t.rot, size: t.size, angle: t.angle, dur } as FxEvent);
}
export function inTele(t: Tele, x: number, z: number, pad = 0.6): boolean {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d > t.size + pad) return false; if (t.kind === 'circle' || d < pad) return true;
  const s = Math.sin(t.rot), c = Math.cos(t.rot), f = dx * s + dz * c, l = Math.abs(dx * c - dz * s);
  return t.kind === 'line' ? f > -pad && l < 1 + pad : f > 0 && Math.atan2(l, f) < t.angle / 2 + pad / Math.max(1, d);
}
/**
 * 野外强度曲线：灵阵槽位随等级陆续解锁，玩家成长远快于野兽个体面板，以此补足，保证「削弱 → 结契」始终有操作空间。
 * lv1 为 1；hp 渐近 HP_MAX、atk 渐近 ATK_MAX。随行灵兽按同一曲线的一部分成长，避免后期沦为摆设。
 */
const HP_MAX = 6.5, ATK_MAX = 4;
export const threat = (lv: number) => { const k = 1 - Math.exp(-(Math.max(1, lv) - 1) / 9); return { hp: 1 + (HP_MAX - 1) * k, atk: 1 + (ATK_MAX - 1) * k }; };
/** 野外单位的后期补强：四纹、阵眼、共鸣陆续到位后玩家的输出与体魄又翻数倍，野兽须同步变得耐打、咬得疼（界主另有 bossHp，不用此曲线） */
export const seasoned = (lv: number) => ({ hp: 1 + Math.max(0, lv - 8) * 0.032, atk: 1 + Math.max(0, lv - 16) * 0.08 });
