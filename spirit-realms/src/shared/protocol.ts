import type { UltStyle, UltGauge } from './data/ult-styles';
import type { ArrayView, AttachView, BoutView, PartView, Rider } from './data/attach';
/** 客户端 <-> 模拟层 消息协议。单机时经 Worker/本地直连，联机时经 WebSocket(JSON)。 */
import type { ActiveSlot, CastAnim, CompiledLoadout, Element, FxShape, GameSave, ItemStack, Loadout, LoadoutSlot, PlayerSave, SkillKey, SkillOpKind, StatusId, StatMods, Wear, WearSlot, WeatherId, WorldId, RealmId } from './types';

// ───────── 客户端 -> 模拟 ─────────
export interface Aim { x: number; y: number; z: number; rot: number; pitch: number; target?: number }
export type Cmd =
  | { c: 'setLook'; look: PlayerSave['look'] }
  | { c: 'join'; name: string; pid: string; look: PlayerSave['look']; av?: PlayerSave['look']['av']; room?: string; password?: string }
  | { c: 'ping'; t: number }
  // 移动：客户端预测并上报；服务器校验
  | { c: 'move'; warp?: number; x: number; y: number; z: number; rot: number; a: MoveAnim; seq: number; jump?: Aim }
  | { c: 'attack'; aim: Aim }                               // 按住左键每次出招都发
  | { c: 'cast'; press?: number; at?: number; queued?: number; key: SkillKey; aim: Aim }
  | { c: 'dodge'; rot: number }
  | { c: 'interact'; id: number; act?: string; arg?: string | number }   // act 见各实体交互表
  | { c: 'useItem'; slot: number; aim: Aim }                // 使用背包格 slot 的物品（吃/投掷契符/播种/工具挥动/施肥）
  | { c: 'tool'; item: string; aim: Aim }                   // 挥工具；item 只取种类，几阶以存档 kit 为准；aim.target 可点名资源点或地块
  | { c: 'inv'; op: 'move' | 'split' | 'drop' | 'sort' | 'trash'; a: number; b?: number; n?: number }
  | { c: 'hot'; i: number; item: string | null }
  | { c: 'chest'; id: number; op: 'put' | 'take' | 'putAll' | 'takeAll' | 'stack'; slot?: number; n?: number; /** putAll 时留在身上的；不写就留快捷栏里的 */ keep?: string[] }
  | { c: 'craft'; recipe: string; n: number; station?: number }          // station=设施实体 id（hand 配方不填）
  | { c: 'build'; bld: string; x: number; y: number; z: number; rot: 0 | 1 | 2 | 3 }
  | { c: 'demolish'; id: number }
  // 灵兽
  | { c: 'loadout'; slot: LoadoutSlot; uid: string | null }
  | { c: 'wear'; slot: WearSlot; /** 从行囊第几格穿上；null=脱下 */ from: number | null } | { c: 'wearLook'; plain: boolean }
  | { c: 'ride'; on: boolean }                                            // 骑上 / 下来（坐骑位的灵兽）
  // 附身（规矩见 docs/ATTACH.md）
  | { c: 'attach'; /** 附到这件家什或这块地上；不写就附给下一个放出去的幻技，再发一次是反悔 */ to?: number }
  | { c: 'palm'; uid: string }                                            // 换手上托着的
  | { c: 'detach'; from: number | ActiveSlot; uid?: string }              // 叫回来：从家什(实体 id)或某位幻技上；不写 uid 就叫最后附上的那只
  | { c: 'knock'; id: number }                                            // 敲一下，连着干完一轮
  | { c: 'carry'; id: number }                                            // 把家什或箱子搬起来，灵兽跟着
  | { c: 'place'; /** 放到这儿；不写=放回原处 */ x?: number; z?: number }
  | { c: 'part'; id: number; uid: string | null }                         // 对准敌人身上的哪一只；null=交还自动
  | { c: 'preset'; i: number }                                            // 切换阵谱
  | { c: 'combo'; id: string }                                            // 多个羁绊同时激活时，指定 Z 键使用哪一个合体技（id=羁绊 id，候选见 availableCombos）
  | { c: 'beast'; op: 'rename' | 'release' | 'feed' | 'pet' | 'seal' | 'heal'; uid: string; arg?: string }
  | { c: 'station'; bld: number; uid: string | null }                     // 驻守灵枢柱/纹柱/牧场
  | { c: 'breed'; bld: number; a: string; b: string } | { c: 'hatch'; bld: number }
  | { c: 'command'; mode: 'follow' | 'attack' | 'gather' | 'stay'; target?: number }  // 随行指令
  // 进度
  | { c: 'tech'; id: string } | { c: 'quest'; op: 'accept' | 'submit'; id: string } | { c: 'talk'; id: number }
  | { c: 'shop'; id: number; op: 'buy' | 'sell'; item: string; n: number }
  | { c: 'offer'; world: WorldId }                                        // 在星门献祭
  | { c: 'attune'; world: WorldId }                                       // 祭坛共鸣开启
  | { c: 'travel'; world: WorldId }
  | { c: 'way'; id: string }                                             // 传往本界一块点亮的传送石
  // 秘境
  | { c: 'realm'; op: 'enter' | 'abandon'; realm?: RealmId; tier?: number; pvp?: boolean; squad?: 'team' | 'solo'; /** 点名带进去的消耗品；不写就带快捷栏里的 */ pack?: string[] }
  | { c: 'safe'; slot: number }                                           // 切换灵囊格的保险标记
  | { c: 'respawn' } | { c: 'reviveAlly'; id: number }
  | { c: 'chat'; text: string } | { c: 'emote'; id: string }
  | { c: 'ping3d'; x: number; y: number; z: number; kind: string }        // 队友标记
  | { c: 'tutorial'; step: number }
  | { c: 'seek'; item: string }                                           // 打听本界最近一处采得到 item 的资源点（视野内找不到时才问）
  | { c: 'save' } | { c: 'cheat'; cmd: string };                          // cheat 仅单机调试
export type MoveAnim = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'glide' | 'swim' | 'dodge';

// ───────── 模拟 -> 客户端 ─────────
export type EntKind = 'player' | 'beast' | 'raider' | 'summon' | 'node' | 'drop' | 'bld' | 'plot' | 'chest' | 'npc' | 'portal' | 'platform' | 'wall' | 'extract' | 'grave';
export interface GearView { weapon?: string; armor?: string; wing?: string; relic?: string; core?: string; shiny?: string; /** 自己的装备（物品 id）；plain 时不带四件衣装 */ wear?: Wear }   // 槽位 -> species id
/** 实体视图（扁平、可增量更新；字段按 k 使用） */
export interface EntView {
  id: number; k: EntKind; x: number; y: number; z: number; rot: number;
  // 单位
  name?: string; lv?: number; hp?: number; maxHp?: number; sp?: string; scale?: number; team?: string; faction?: Faction;
  look?: PlayerSave['look']; gear?: GearView; owner?: number; boss?: boolean; phase?: number; shiny?: boolean; mut?: string;
  st?: [StatusId, number][];          // 状态与层数
  au?: Element[];                     // 附着元素
  stance?: number; ultOn?: UltGauge; shield?: number; ult?: string;      // 变身中：领头灵兽的 species（灵甲全显、光环取它的元素）
  ride?: string; rideShiny?: boolean; // 骑着的灵兽 species
  downed?: boolean; hold?: string;    // 手持物品 id
  mood?: 'idle' | 'alert' | 'angry' | 'flee' | 'sleep' | 'happy' | 'work' | 'capture';
  // 资源点/建筑/掉落/其他
  def?: string;                       // NodeDef / BuildingDef / ContainerDef / NpcDef id / 召唤外形
  item?: string; n?: number; q?: number;
  hpp?: number;                       // 0..1 剩余
  core?: string;                      // 驻守灵兽 species
  data?: Record<string, unknown>;     // 设施/地块状态：见 docs/PROTOCOL.md
  r?: number; dur?: number; el?: Element; h?: number;
  /** 夺宝者身上附着的；lit=刚放完招、正亮着的那只的 uid */ parts?: PartView[]; lit?: string;
  /** 住在这件家什、这块地里的，先来的在前 */ hosts?: Rider[];
  /** 正被这个人搬着 */ carried?: number;
  /** 身上还沾着哪种元素(家里的东西、地块、矿、树、箱子)，约八秒退 */ wet?: Element;
}
export type Faction = 'player' | 'wild' | 'raider' | 'neutral';
/** 移动实体的紧凑快照：[id, x, y, z, rot, animCode, hpRatio(0..1)] */
export type MoveSnap = [number, number, number, number, number, number, number, number?];
export const ANIM_CODES = ['idle', 'walk', 'run', 'jump', 'fall', 'glide', 'swim', 'dodge', 'windup', 'attack', 'hurt', 'dead', 'sleep', 'eat', 'work', 'fly'] as const;
export type AnimName = (typeof ANIM_CODES)[number];

/** 视觉事件：技能 op 的每次执行都会广播 */
export type FollowAction = 'attack' | 'jump' | 'dodge';
export type FollowHand = 'sword' | 'hammer' | 'bow';
export type FxEvent =
  /** 从敌人身上打下来，飞到 to 手上 */
  | { f: 'snatch'; id: number; uid: string; sp: string; slot: ActiveSlot; to: number; x: number; y: number; z: number }
  /** 附上去：slot=招；id=家什或地块。back=叫回来 */
  | { f: 'attach'; src: number; sp: string; slot?: ActiveSlot; id?: number; back?: boolean; x: number; y: number; z: number }
  /** 一件家什动了一轮；n=这一串里的第几件，0 是亲手敲的，-1 是平时自己干活 */
  | { f: 'knock'; id: number; sp: string; n: number; x: number; y: number; z: number; /** 碰到了哪些东西，接着动的在内 */ hit?: number[] }
  /** 敌人身上这一只亮了 */
  | { f: 'lit'; id: number; uid: string; dur: number }
  | { f: 'ultwave'; src: number; x: number; y: number; z: number; rot: number; w: number; len: number }
  | { f: 'ultpin'; src: number; id: number; x: number; y: number; z: number }
  | { f: 'ultburst'; src: number; style: UltStyle; x: number; y: number; z: number; rot: number; pts?: [number, number, number][]; n: number; radius?: number; allies?: number[]; split?: boolean; ok?: boolean }
  | { f: 'follow'; form?: import('./data/forms').Step; src: number; slot: ActiveSlot; action: FollowAction; hand: FollowHand; el: Element; stage: 'start' | 'strike' | 'impact'; x: number; y: number; z: number; rot: number; reach: number; dy: number; dur: number }
  | { f: 'op'; op: SkillOpKind; id?: number; src: number; x: number; y: number; z: number; rot: number; el: Element; shape?: FxShape; p: Record<string, number | string | boolean | undefined> }
  | { f: 'projEnd'; id: number; x: number; y: number; z: number; hit: boolean }
  | { f: 'end'; id: number }                                                // 提前结束的区域/环绕/光束
  | { f: 'cast'; src: number; key: SkillKey | 'attack'; anim: CastAnim; dur: number; name?: string; i?: number }
  | { f: 'tele'; src: number; kind: 'circle' | 'cone' | 'line'; x: number; y: number; z: number; rot: number; size: number; angle?: number; dur: number }
  | { f: 'dmg'; id: number; n: number; crit?: boolean; el?: Element; heal?: boolean; src?: number; x: number; y: number; z: number }
  | { f: 'reaction'; r: string; x: number; y: number; z: number; radius?: number }
  | { f: 'hitNode'; id: number; el?: Element }                              // 资源点受击
  | { f: 'capture'; id: number; src: number; stage: 'throw' | 'shake' | 'ok' | 'fail'; x: number; y: number; z: number; n?: number }
  | { f: 'morph'; src: number; slot: LoadoutSlot; sp: string | null; grand?: boolean }   // 幻化动画；grand 只在客户端补播：头一回化形的大场面
  | { f: 'ult'; src: number; sp: string | null; /** 动作从时间轴哪一秒接起（空中按下跳过蹲低），缺省从头 */ at?: number }
  | { f: 'die'; id: number; x: number; y: number; z: number }
  | { f: 'level'; id: number; lv: number }
  | { f: 'sfx'; s: string; x?: number; y?: number; z?: number }
  | { f: 'text'; x: number; y: number; z: number; text: string; color?: string }
  | { f: 'emote'; id: number; e: string }
  | { f: 'mark'; x: number; y: number; z: number; kind: string; by: string; dur?: number }   // kind 除队友标记外还有 chest/lock/ore/exit（显现）；dur=显示秒数
  | { f: 'magic'; s: string; x: number; y: number; z: number; el?: Element; n?: number }; // 通用小特效：gather/plant/water/build/upgrade/harvest/unlock/portal

/** 每 tick 自身状态 */
export interface Vitals {
  attach?: AttachView;
  practice?: boolean; ultOn?: UltGauge & { cuts?: number[] };
  forms?: { wing?: { left: number; total: number; form: import('./data/forms').Step; air: boolean }; armor?: { left: number; total: number }; sustain: boolean };
  follow?: { slot: ActiveSlot; left: number; used?: FollowAction; long?: boolean };
  hp: number; maxHp: number; sp: number; maxSp: number; st: number; maxSt: number; hunger: number; temp: number; ult: number; shield: number;
  cd: Partial<Record<SkillKey, [number, number]>>;        // [剩余, 总]
  buffs: [string, number, number?][];                     // [名称或 StatusId, 剩余秒, 层]
  ultLeft?: number; ultBase?: number; /** 本次变身已实际续上的秒数 */ ultAdded?: number; downed?: number; /** 坠入云海而死：无人能救 */ fell?: boolean; /** 正在引导传往哪块传送石 */ way?: { name: string; left: number; total: number }; /** 正躺着就寝 */ rest?: boolean; /** 从坐骑上摔下来，还要几秒才能再骑 */ thrown?: number; speed: number; feather?: boolean;
}
/** 一笔临时加成。k：食=料理 药=丹药 增益 光环=随行灵兽 状态；n 为名称，状态则为 StatusId；lock=定身 */
export interface TempGain { k: 'food' | 'potion' | 'buff' | 'aura' | 'status'; n: string; s: StatMods; lock?: boolean }
/** 只发给自己的分区数据 */
export interface SelfSections {
  profile: Pick<PlayerSave, 'pid' | 'name' | 'look' | 'lv' | 'xp' | 'jade' | 'insight' | 'preset' | 'safe' | 'stats' | 'tutorial' | 'kit' | 'wear' | 'arms'>;
  bag: (ItemStack | null)[]; hot: (string | null)[];
  beasts: PlayerSave['beasts'];
  presets: Loadout[];
  loadout: { compiled: CompiledLoadout; slots: LoadoutSlot[]; stats: { maxHp: number; atk: number; def: number; spi: number; mods: StatMods } };   // slots=已解锁槽位
  /** 此刻的面板与临时加成来源：料理、增益、状态一变就发（loadout 只在重新编译灵阵时发） */
  sheet: { stats: SelfSections['loadout']['stats']; temp: TempGain[] };
  quests: { active: PlayerSave['quests']; done: string[] };
  codex: { species: PlayerSave['codex']; reactions: string[]; resonances: string[] };
  progress: { tech: string[]; worlds: WorldId[]; offered: Record<string, number>; bossKills: Record<string, number> };
  /** 本界点亮的传送石（poi way 的 id），全房间共享 */
  ways: { world: string; lit: string[] };
  realm: RealmHud | null;
}
export interface RealmHud {
  realm: RealmId; tier: number; left: number; phase: 'calm' | 'shrink' | 'collapse'; cx: number; cz: number; r: number;   // 安全圈
  mutators: string[]; bag: (ItemStack | null)[]; safe: boolean[]; value: number; beasts: string[];                          // 本次捕获(uid)
  extracts: { id: number; x: number; z: number; name: string; state: 'open' | 'locked' | 'timed'; note: string }[];
  squads: { name: string; alive: number; color: string }[];
  pvp?: boolean;
  extracting?: { id: number; left: number; total: number };                                                                 // 撤离引导进度
  caught?: { uid: string; sp: string; lv: number; mut?: string; shiny?: boolean }[];                                        // 与 beasts 同序的展示信息
}
export interface RealmResult { ok: boolean; realm: RealmId; tier: number; time: number; items: ItemStack[]; beasts: { sp: string; mut?: string }[]; value: number; kills: number; lost: ItemStack[]; reason?: string }

export type SMsg =
  | { m: 'welcome'; you: number; pid: string; worldId: string; seed: number; save: { name: string; id: string }; solo: boolean; tickRate: number }
  | { m: 'world'; worldId: string; def: string; seed: number; you: number; x: number; y: number; z: number; time: number; day: number; weather: WeatherId; realm?: { tier: number; seed: number } }
  | { m: 'ents'; add?: EntView[]; upd?: EntView[]; del?: number[] }
  | { m: 'snap'; t: number; u: MoveSnap[]; v: Vitals; time: number }
  | { m: 'fx'; e: FxEvent[] }
  | { m: 'self'; s: Partial<SelfSections> }
  | { m: 'move'; warp?: number; x: number; y: number; z: number; why: 'correct' | 'tp' }                            // 强制位移
  | { m: 'impulse'; kind: 'boost' | 'dash' | 'launch' | 'knock' | 'blink'; x: number; y: number; z: number; time: number; glide?: number; /** 位移技越过缺口落到对岸；没有则遇岛缘即停 */ hop?: boolean } // x,y,z = 位移向量(dash/blink/knock) 或 速度(launch)
  | { m: 'env'; time: number; day: number; weather: WeatherId }
  | { m: 'toast'; text: string; kind?: 'info' | 'good' | 'bad' | 'epic'; icon?: string }
  | { m: 'loot'; items: ItemStack[] }                                                                 // 右侧拾取提示
  | { m: 'open'; ui: string; id?: number; data?: unknown }                                            // 打开界面：chest/station/npc/gate/altar/rift/nest/pillar/ranch/market/search；chest 的 data={items,slots,sync}，sync=true 仅刷新已打开的箱子
  | { m: 'dialog'; npc: string; lines: string[]; quests: { id: string; state: 'new' | 'active' | 'ready' }[]; shop: boolean; id: number }
  | { m: 'seek'; item: string; def?: string; x?: number; z?: number; wait?: number }                  // seek 的答复：def 缺省=本界没有；wait=还要几秒才长好
  | { m: 'chat'; from: string; text: string; sys?: boolean }
  | { m: 'party'; p: { id: number; look?: PlayerSave['look']; pid: string; name: string; lv: number; hp: number; world: string; x: number; z: number; downed?: boolean; ping?: number }[] }
  | { m: 'realmEnd'; r: RealmResult }
  | { m: 'discover'; kind: 'reaction' | 'resonance' | 'species' | 'world' | 'combo'; id: string; name: string; desc: string }
  | { m: 'array'; a: ArrayView }                                                                      // 附身试玩：家里头一回摆出这个
  | { m: 'bout'; b: BoutView }                                                                        // 附身试玩：打完一个的小结
  | { m: 'saved'; save?: GameSave }                                                                   // 单机：把存档交给前端持久化
  | { m: 'pong'; t: number }
  | { m: 'kick'; why: string };

// ───────── 世界与秘境界面数据（open.data） ─────────
export interface CondView { t: string; text: string; ok: boolean; cur: number; max: number; items?: { id: string; n: number; given: number; have: number }[] }
/** ui 'gate'：groups 任一组全部满足即解锁；献祭发 {c:'offer',world}，前往发 {c:'travel',world} */
export interface GateData { world: boolean; worlds: { id: WorldId; name: string; title: string; lv: [number, number]; unlocked: boolean; here: boolean; players: number; groups: CondView[][] }[] }
/** ui 'altar'：elements=当前灵阵各元素上阵数；叩界发 {c:'attune',world} */
export interface AltarData { world: boolean; elements: Partial<Record<Element, number>>; worlds: { id: WorldId; name: string; text: string; element: Element; have: number; count: number; unlocked: boolean }[];
  /** 本界界主：alive=正在场上，left=自行归来的剩余秒数，cost=提前重召的祭品；重召发 interact act:'boss' */
  boss?: { sp: string; lv: number; kills: number; alive: boolean; left: number; cost: { id: string; n: number } } }
/** ui 'rift'：进入/加入集结发 {c:'realm',op:'enter',…}，集结期间 lobby 每秒刷新，退出集结发 op:'abandon' */
export interface RiftData {
  world: boolean; keys: number; realms: { id: RealmId; name: string; title: string; desc: string; dur: number; exclusive: string[]; best: number }[]; lv: number[];   // lv=各阶位的敌人等级
  stray?: { realm: RealmId; tier: number; left: number };                                                                   // 流浪裂隙：免符钥，目的地固定
  lobby?: { realm: RealmId; tier: number; pvp: boolean; left: number; members: { name: string; squad: 'team' | 'solo' }[]; joined: boolean };
}
/** ui 'search'：'?'=尚未搜出；left/total=当前格剩余/总秒数（state!=='searching' 时为 0） */
export interface SearchData { def: string; items: (ItemStack | null | '?')[]; left: number; total: number; lock?: Element; state: 'searching' | 'paused' | 'done' }

export interface RoomInfo { code: string; name: string; players: number; max: number; locked: boolean; day: number }
export type { ActiveSlot };
