// 世界层契约（纯逻辑，禁 three / DOM）
import type { BaitTag, EnvState, FishZone, RegionDef, RegionId, TimeSlot, WeatherId, ZoneKind } from '../core/types';
import type { Rng } from '../core/rng';
import type { ChainLink, FishInstance, Stats } from '../sim/fight/api';
import type { ShipDef } from '../data/ids';
/** 高度场：地形、植被、港口、海洋、模拟、小地图共用的唯一来源。world/terrain.ts: buildField(region, flags) */
export interface HeightField {
  region: RegionId; n: number; x0: number; z0: number; size: number;
  h: Float32Array; /** 到岸线有符号距离，海为正 */ sdf: Float32Array;
  heightAt(x: number, z: number): number;
  /** 正的水深，陆上为 0 */ depthAt(x: number, z: number): number;
}
/** 一天 = 24 分钟真实时间 */
export interface EnvSim { readonly s: EnvState; /** 累计游戏日 */ day: number; tick(dt: number): void; force(p: Partial<EnvState> | null): void; setTime(h: number): void; setWeather(w: WeatherId, sec?: number): void }
/** 天气预报的一段。at 为多少游戏小时后开始（0 = 正在），hours 为持续；sure 把握 0..1，低于 1 的可能不准 */
export interface ForecastItem { id: WeatherId; at: number; hours: number; hour: number; sure: number }
/** 落雷以玩家为原点的相对落点（米）；delay 是雷声迟到的秒数 */
export type EnvEvent = { k: 'slot'; slot: TimeSlot; text: string } | { k: 'day'; day: number } | { k: 'weather'; id: WeatherId; text: string } | { k: 'bolt'; dx: number; dz: number; dist: number; delay: number };
/** createEnv 的实际返回类型 */
export interface EnvSimPlus extends EnvSim {
  forecast(hours?: number): ForecastItem[];
  /** 一句话天气，给港口闲聊与海图用 */ say(): string;
  /** 往前拨到某个钟点（过夜、修整），跨零点则 day+1，天气一并推进；返回经过的游戏小时 */ skipTo(h: number): number;
  /** 取走累积的事件 */ drain(): EnvEvent[];
}
/** throttle -1..1 为目标油门（分档用 sail.ts 的 shiftGear），steer>0 右舵 */
export interface SailInput { throttle: number; steer: number; anchor?: boolean }
export interface SailState {
  x: number; z: number; yaw: number; speed: number; /** 已生效的油门，随手感延迟 */ throttle: number; steer: number; /** 帆的张开与吃风 0..1 */ sail: number; /** 横漂 m/s，右为正 */ drift: number; /** 搁浅程度 0..1 */ aground: number;
  /** 船身侧倾（转弯离心 + 帆受风），加到 RideState.roll 上 */ heel?: number;
  /** 偏航角速度 rad/s */ rate?: number;
  /** 0..1 贴近海域边界的程度，>0 时 hint 给出一句话 */ edge?: number;
  /** 驾船提示：边界、搁浅。null 为无 */ hint?: string | null;
  /** 本帧撞上硬物的法向速度 m/s，只在撞上那一帧 >0 */ bump?: number;
  /** 当前风对航速的倍率，界面可画顺逆 */ windMul?: number;
}
export interface SailSim { readonly s: SailState; tick(dt: number, i: SailInput, w: { depthAt(x: number, z: number): number; collide(x: number, z: number, r: number): { x: number; z: number } | null; env: EnvState; radius: number; /** 海面高度，给了才有顺浪冲、迎浪慢 */ waveAt?(x: number, z: number): number; /** 外力 m/s（龙卷等），见 LifeSimPlus.forceAt */ push?: { x: number; z: number } }): void; place(x: number, z: number, yaw: number): void; setShip(d: ShipDef, mods?: Record<string, number>): void }
/** 船随浪起伏：取首尾左右四点，阻尼到 st。搏鱼与航行共用 */
export interface RideState {
  y: number; pitch: number; roll: number; vy: number; vp: number; vr: number;
  /** 船首砸水：只在砸下那一帧 >0，值 0..1，落点为船首。供水花、音效、震屏 */ slam?: number;
  /** 船首离水高度（米），>0 为悬空 */ air?: number;
  /** 甲板上浪：只在上浪那一帧 >0，0..1 */ wet?: number;
  /** 内部记忆，外部勿动 */ m?: number[];
}
export type RideWaves = (h: (x: number, z: number) => number, x: number, z: number, yaw: number, len: number, beam: number, dt: number, st: RideState) => void;
/** boost 的键可为鱼种 id、族类 id 或 '*'，值为倍率；bait.size 为饵的适口体型级；rivals 为本海域的老相识，条件合适时可能再咬钩；fresh=false 关闭新鱼保底（界面查询用） */
export interface BiteQuery { region: RegionDef; x: number; z: number; zone: FishZone | null; kind: ZoneKind; floor: number; /** 下钩深度 */ depth: number; bait: { id: string; tags: BaitTag[]; size?: [number, number] } | null; env: EnvState; stats: Stats; flags: Record<string, number>; rng: Rng; /** 渔汛、委托等临时加权 */ boost?: Record<string, number>; seen?: (sp: string) => number; /** 任务点名要的鱼，条件对了保底露面 */ want?: string[]; rivals?: FishInstance[]; fresh?: boolean }
/** ecology.ts */
export interface Ecology {
  /** 该处该时会咬钩的鱼与相对权重（界面「水情」与机器人都用） */
  table(q: BiteQuery): { sp: string; w: number }[];
  roll(q: BiteQuery): { fish: FishInstance; wait: number } | null;
  predators(chain: ChainLink[], q: BiteQuery, gear: number): FishInstance[];
}
/** 水情：给抛竿界面。top 已归一化；novel 是还没见过的鱼所占概率；lines 是一两句看水色的话 */
export interface WaterRead { title: string; lines: string[]; top: { sp: string; p: number }[]; novel: number; wait: [number, number] }
/** 某种鱼此刻为什么不来：每项 0..1，越小越是它的缘故；text 是最要紧的一条 */
export interface WhyNot { zone: number; depth: number; time: number; weather: number; bait: number; text: string }
export interface EcologyPlus extends Ecology {
  water(q: BiteQuery): WaterRead;
  why(sp: string, q: BiteQuery): WhyNot;
  /** 这一环能不能留饵（本海域有没有鱼会来吃它） */
  baitable(link: ChainLink, q: BiteQuery): boolean;
}
/** 海上活物与奇遇（life.ts） */
export type LifeKind = 'birds' | 'school' | 'shadow' | 'jumper' | 'dolphins' | 'whale' | 'bottle' | 'crate' | 'mirage' | 'ghostship' | 'meteor' | 'waterspout' | 'redtide' | 'turtle' | 'glowbloom';
/**
 * t 从 0 走到 dur；渲染按 fadeOf(e)（life.ts）淡入淡出。y 一律由渲染按海面取。data 里的键：
 * birds  spin 盘旋半径 h 盘旋高度 dive 0..1 此刻俯冲    school depth 群深 scatter 0..1 受惊散开    shadow depth len 体长    jumper next 距下次起跳秒 arc 0..1 正在空中（0 为水下） len
 * dolphins beside 0/1 正在伴航 arc 0..1    whale blow 0..1 喷气进度（0 无） dive 0..1 下潜 len    bottle crate bob 相位 id 奇遇种子    mirage near 0..1 越近越实    ghostship lamp 0..1
 * meteor fall 0..1 划落进度，到 1 后海面留光 fx fz 起点    waterspout pull 力度 spin    redtide glowbloom amt 0..1 浓度    turtle depth
 */
export interface LifeEnt { id: number; kind: LifeKind; x: number; z: number; r: number; t: number; dur: number; sp?: string; n?: number; heading?: number; speed?: number; data?: Record<string, number> }
export interface LifeSim { readonly ents: LifeEnt[]; tick(dt: number, boat: { x: number; z: number; speed: number }, env: EnvState): void; take(id: number): LifeEnt | null; /** 该处的鱼汛加成 */ boostAt(x: number, z: number): Record<string, number> }
export type LifeEvent =
  /** 进入视野，text 是带方位的一句话（「右前方有海鸟打转」） */
  | { k: 'notice'; ent: LifeEnt; text: string }
  /** 靠近后可互动，label 用作按钮文字 */
  | { k: 'near'; ent: LifeEnt; label: string } | { k: 'leave'; ent: LifeEnt }
  /** 声画时机：鲸喷 blow、跃鱼入水 splash、流星落海 impact、龙卷擦身 brush、海豚入水 dolphin、海鸟俯冲 dive */
  | { k: 'cue'; id: 'blow' | 'splash' | 'impact' | 'brush' | 'dolphin' | 'dive'; ent: LifeEnt; x: number; z: number; v: number };
export interface LifeSimPlus extends LifeSim {
  drain(): LifeEvent[];
  /** 离船最近、可互动的活物与按钮文字 */ prompt(): { id: number; label: string } | null;
  /** 龙卷对船的外力 m/s，直接传给 SailSim.tick 的 push */ forceAt(x: number, z: number): { x: number; z: number };
  /** 手动放一个（奇遇结果、剧情） */ spawn(kind: LifeKind, x: number, z: number, o?: Partial<LifeEnt>): LifeEnt;
  /** 临时鱼汛（奇遇结果） */ addBoost(b: { x: number; z: number; r: number; sec: number; mul: Record<string, number> }): void;
  /** 剧情、搏鱼时关掉新生成 */ paused: boolean;
}
