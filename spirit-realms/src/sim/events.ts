import type { ActiveSlot, BeastInst, Element, LoadoutSlot, RealmId, SkillKey, WorldId } from '../shared/types';
import type { BeastEnt, BldEnt, CastCtx, Ent, PlayerEnt, Unit } from './ents';
import type { World } from './world';
/** 全局事件总线。任务、图鉴、成就、熟练度等系统通过监听事件推进。 */
export interface SimEvents {
  join: { p: PlayerEnt }; leave: { p: PlayerEnt };
  halt: Record<string, never>;                                                      // 服务器正常停机，随后立刻存盘
  enterWorld: { p: PlayerEnt; w: World }; leaveWorld: { p: PlayerEnt; w: World };
  damage: { w: World; src: Unit | null; tgt: Unit; n: number; /** 护盾吸收之后真正扣掉的血 */ lost: number; el?: Element; crit: boolean; ctx?: CastCtx };
  kill: { w: World; killer: Unit | null; victim: Unit; players: PlayerEnt[] };    // players=参与者（含附近队友）
  capture: { p: PlayerEnt; inst: BeastInst; how: string; w: World };
  see: { p: PlayerEnt; sp: string };
  gather: { p: PlayerEnt; item: string; n: number };                                // 任何方式获得物品
  nodeBroken: { w: World; p: PlayerEnt | null; e: Ent; def: string };
  craft: { p: PlayerEnt; recipe: string; item: string; n: number };
  build: { p: PlayerEnt; bld: string; e: BldEnt };
  equip: { p: PlayerEnt; slot: LoadoutSlot; inst: BeastInst | null };
  cast: { w: World; p: PlayerEnt; key: SkillKey; sp?: string };
  ride: { p: PlayerEnt; sp: string };                                               // 骑上坐骑（下来不发）
  reaction: { w: World; id: string; src: Unit | null; x: number; z: number; ctx?: CastCtx };
  resonance: { p: PlayerEnt; id: string };
  harvest: { p: PlayerEnt | null; w: World; crop: string; n: number };
  breed: { p: PlayerEnt; inst: BeastInst }; station: { p: PlayerEnt; bld: BldEnt; inst: BeastInst | null };
  tech: { p: PlayerEnt; id: string }; unlockWorld: { p: PlayerEnt | null; world: WorldId };
  extract: { p: PlayerEnt; realm: RealmId; tier: number; value: number }; realmFail: { p: PlayerEnt; realm: RealmId; tier: number };
  talk: { p: PlayerEnt; npc: string }; level: { p: PlayerEnt; lv: number }; day: { day: number };
  quest: { p: PlayerEnt; id: string };                                              // 任务完成并领取奖励
  morphed: { p: PlayerEnt; slot: ActiveSlot; sp: string };
}
export class Bus {
  private h: { [K in keyof SimEvents]?: ((e: SimEvents[K]) => void)[] } = {};
  on<K extends keyof SimEvents>(k: K, fn: (e: SimEvents[K]) => void) { ((this.h[k] ??= []) as ((e: SimEvents[K]) => void)[]).push(fn); }
  emit<K extends keyof SimEvents>(k: K, e: SimEvents[K]) { const l = this.h[k] as ((e: SimEvents[K]) => void)[] | undefined; if (l) for (const f of l) f(e); }
}
