/** 秘境实例的状态与常量 */
import type { BeastInst, ItemStack, RealmDef, RealmId } from '../../../shared/types';
import type { MiscEnt, PlayerEnt, RealmPlayer } from '../../ents';
import type { Game } from '../../game';
import type { World } from '../../world';
import { getRealm } from '../../../shared/data';
import { lerp } from '../../../shared/math';

export const REALM = {
  key: 'realmkey', gather: 10, gateR: 6, mateR: 40, carry: 8,          // 集结窗口（秒）、可视为「同处一门」的距离、携带格数
  extract: 8, harried: 0.35, extractR: 4, hold: 1.6, alarm: 45, alarmCd: 30,   // 引导秒数、受击时的引导速度、撤离圈半径、允许挪动的距离、惊动半径
  searchR: 3.4, absent: 60, wound: 600,
  shrink: 0.45, collapse: 0.85, r1: 26, r2: 9, timed: [0.3, 0.72],     // 阶段按总时长比例；最终圈心=常开撤离点
  fog: [0.012, 0.03, 0.06], maxUnits: 120, pvpBonus: 0.5,
} as const;
export interface Exit { ent: MiscEnt; id: 'open' | 'timed' | 'tribute'; name: string; need: number; given: number; alarmAt: number }
/** 待登场的守卫/独占灵兽：玩家靠近才真正出现，走远消失后会重新待命 */
export interface Guard { kind: 'vault' | 'tribute' | 'exclusive'; sp: string; mut?: string; x: number; z: number; ent?: number; done: boolean }
export interface Absent { pid: string; rp: RealmPlayer; at: number; x: number; y: number; z: number; hp: number; sp: number; team: string }
export interface RealmState {
  def: RealmDef; id: RealmId; tier: number; lv: number; pvp: boolean; dur: number; shrinkAt: number; muts: Set<string>; phase: 'calm' | 'shrink' | 'collapse'; cx: number; cz: number; r: number; end: { x: number; z: number };
  exits: Exit[]; guards: Guard[]; raiders: string[]; squads: Map<string, { name: string; color: string }>; absent: Map<string, Absent>;
  waveAt: number; dreamAt: number; surgeAt: number; rockAt: number; mimics: Set<number>; hoard: Map<number, (ItemStack | null)[]>; pass?: { chest?: number; found: boolean; /** 已指过路的容器与下次补标时刻 */ told?: number; markAt?: number }; exclusiveAt: number; warned: Set<string>;
}
export const rs = (w: World): RealmState | undefined => w.state.realm;
export const realmLevel = (d: RealmDef, tier: number) => Math.round(lerp(d.lv[0], d.lv[1], (tier - 1) / 4));

/** 存档中的「身在秘境」凭据：存在即代表尚未结算，重连/重开时据此续局或判负 */
/** kept=当前保险格内容的快照：房间意外关闭（刷新页面/服务器重启）时据此归还 */
export interface Run { realm: RealmId; tier: number; key: string; world: string; x: number; z: number; dead?: { lost: number }; kept?: ItemStack[]; /** 服务器正常停机时写下：本趟捕到的灵兽。有它即表示不算断线，回来时连同 kept 里的全部物品归还 */ halt?: BeastInst[] }
export const runs = (g: Game): Record<string, Run> => (g.save.worldState['realm:runs'] ??= {}) as Record<string, Run>;
/** 上阵灵兽受灵伤（写在个体上，由灵兽系统移出灵阵并计时） */
export function woundLineup(s: PlayerEnt['save']): BeastInst[] { const on = new Set(Object.values(s.presets[s.preset] ?? {})), l = s.beasts.filter(b => on.has(b.uid)); for (const b of l) b.wound = Math.max(b.wound ?? 0, REALM.wound); return l; }
export const best = (p: PlayerEnt, realm: string) => { let t = 0; for (const k in p.save.marks ?? {}) { const m = /^extract:(\w+)@(\d+)$/.exec(k); if (m && m[1] === realm) t = Math.max(t, +m[2]); } return t; };
export const realmOf = (id: unknown): RealmDef | undefined => typeof id === 'string' ? getRealm(id) : undefined;
