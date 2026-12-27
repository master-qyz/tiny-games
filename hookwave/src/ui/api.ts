// 界面契约（DOM 覆盖层）。界面只读 Progress 状态，经 can/run 改存档；投影坐标由游戏层算好传入。
import type { ChainLink, FightEvent, FightInput, FightState, FishInstance, Loadout, Outcome } from '../sim/fight/api';
import type { EnvState, FishLook, QualityLevel, RegionDef, RegionId, Species, SpeciesId, Tech } from '../core/types';
import type { Cmd, PEvent, Progress } from '../sim/progress/api';
import type { AudioApi } from '../audio/api';
import type { LiveString } from './string';
export type Pt = [x: number, y: number, visible: number];
export interface TouchState { lean: [number, number]; reel: boolean; give: boolean; amt: number; strike: boolean; strikeAt: number; skill: 0 | 1 | 2 | 3 | 4 | 5; bait: boolean; throttle: number; steer: number; act: string | null; /** 「顿」正按着（长按代替连点用） */ held?: boolean; /** 航行：手指正拉着帆位杆 */ haul?: boolean; /** 航行：空白处拖过的像素与两指开合（等同滚轮格数），读后清零 */ look?: [number, number]; pinch?: number }
export type PanelId = 'fishshop' | 'gear' | 'forge' | 'school' | 'soul' | 'loadout' | 'ship' | 'dex' | 'quest' | 'board' | 'chart' | 'home' | 'pond' | 'expedition' | 'records' | 'settings' | 'pause' | 'save' | 'help' | 'calib' | 'look' | 'soundcheck' | 'lang' | 'pads';
export interface DialogLine {
  who?: string; text: string; mood?: string; choices?: string[];
  /** 与 choices 一一对应：给出字符串即「不可选」，灰着并写明原因，点了只会摇头 */ offs?: (string | null | undefined)[];
  /** 与 choices 一一对应：右侧小注，如「花 320 铜钱」 */ notes?: (string | null | undefined)[];
  /** 给了标题就排成一张「奇遇卡」：标题在上，前文留在纸上不清，选项列在卡里。一批里任一句带即可 */ title?: string;
  /** 按 Esc 等于选了 choices 的第几项。只给「走开」这类没有后果的选项；剧情里的抉择别给 */ esc?: number;
}
export interface SailHudInfo { region: RegionDef; env: EnvState; speed: number; throttle: number; x: number; z: number; yaw: number; zone: string | null; hint: string | null; prompt: { act: string; label: string; /** 键位小标 */ key?: string }[]; depth: number; hold: [number, number]; objective: string | null; markers: { x: number; z: number; kind: string; label?: string; main?: boolean }[]; day?: number; /** 主线目标的来路，如「主线 · 弦外之音」 */ quest?: string }
export interface CastHudInfo { state: 'aim' | 'power' | 'fly' | 'wait'; power: number; depth: number; maxDepth: number; bait: string | null; table: { sp: string; known: boolean; p: number }[]; dist: number; /** 等口时弦的颤动 0..1；nibble 为正在试探 */ vib?: number; nibble?: boolean; zone?: string | null; kind?: string; /** 开场：只留抛竿，水情、深浅、饵与收竿都收起 */ bare?: boolean; /** 此处住着有名字的鱼：还缺哪几样；miss 为空就是万事俱备 */ named?: { name: string; miss: string[] } | null }
export interface UiApi {
  readonly root: HTMLElement; readonly modal: boolean; readonly touch: TouchState; readonly isTouch: boolean;
  mode(m: 'none' | 'title' | 'sail' | 'cast' | 'fight' | 'harbor' | 'photo' | 'cine'): void;
  /** 系统态整屏卡：画面丢失 lost、存储写不进 full、别的标签页更新了存档 stale。一句话加一颗按钮；go 缺省重新载入，full 缺省打开存档面板 */
  system?(kind: import('./system').SystemKind, go?: () => void): void;
  sail(i: SailHudInfo, dt: number): void; cast(i: CastHudInfo, dt: number): void;
  /** pts 可多给：head 鱼头顶、parts 部位（键同 giant.parts）、spot 换钓位的光点，都是屏幕坐标 */
  fight(s: FightState, ev: FightEvent[], pts: { fish: Pt; boat: Pt; tip: Pt; decoys: Pt[]; predators: Pt[]; head?: Pt; parts?: Record<string, Pt>; spot?: Pt }, dt: number): void;
  /** 幽灵拇指：在真控件上演一遍（键鼠与手柄时改演键帽），不产生输入。control 传 null 收走；返回收走它的函数 */
  ghost?(control: import('./touch').GhostCtl | null, path?: import('./touch').GhostPath, o?: { loop?: boolean; done?: () => void }): () => void;
  /** 教学中途改露出的控件；null 全部 */ hudParts?(parts: readonly import('./touch').HudPart[] | null): void;
  open(p: PanelId, arg?: unknown): void; close(): void;
  dialog(lines: DialogLine[]): Promise<number>;
  named(i: NamedCardInfo): Promise<string>;
  /** 字幕：不停战、不拦输入，浮在弦的上方，一句接一句排队。sec 为每句秒数，缺省按字数 2.2 秒起；放完才 resolve。传空数组 = 立刻清场 */
  subtitle(lines: DialogLine[], sec?: number): Promise<void>;
  toast(text: string, kind?: 'info' | 'good' | 'bad' | 'gold' | 'quest'): void;
  banner(title: string, sub?: string, kind?: 'region' | 'giant' | 'chapter' | 'chain' | 'soul' | /** 9 阶 Headliner 登场 */ 'lord'): void;
  /** 新东西：小的进右上角队列；big 独占一屏、按一下才走（不在搏鱼中弹，会攒着） */
  unlock?(i: UnlockInfo): Promise<void>;
  /** 换海时把主色、弦色换成那片海的 */
  sea?(r: RegionId): void;
  /** 整屏载入：弦随真实进度绷紧。p 为 0~1，null 收走 */
  loading?(p: number | null, label?: string): void;
  /** 最后一次输入设备，根元素上同步有 in-keys / in-mouse / in-pad / in-touch */
  readonly device?: Device;
  fade(v: number, sec: number, color?: string): Promise<void>;
  /** 输入合成：键鼠与触屏合并成搏鱼输入由 game/input 负责，这里只提供 touch */
  readonly fightInput?: Partial<FightInput>;

  // ───── 以下为界面模块追加 ─────
  /** 全局设置，界面负责存取（localStorage）；改动后回调 onSettings，注册时立即回调一次 */
  readonly settings: Readonly<UiSettings>; onSettings(f: (s: Readonly<UiSettings>) => void): () => void;
  /** 界面上任何按钮、交互提示被点：同时写入 touch.act（轮询用）与此回调（事件用），二选一即可 */
  onAct(f: (act: UiAct) => void): () => void;
  /** 面板往主循环发动作：等同于按下一个同名按钮 */
  act?(a: UiAct): void;
  /** 每场搏鱼开始时调用一次；不调用则用 progress.loadout() */
  fightStart(i: FightHudInit): void;
  /** 港口模式的清单 */
  harbor(i: HarborHudInfo): void;
  /** 起鱼卡片。resolve 为 'ok' 或 actions 里的 id。3 级以下 0.35 秒后可一键跳过 */
  catchCard(i: CatchCardInfo): Promise<string>;
  /** 断线、脱钩等之后的界面。retry 仅在给了 checkpoint 时出现 */
  loss(i: LossInfo): Promise<'retry' | 'again' | 'leave'>;
  /** 标题画面（序章之后、每次重进时） */
  title(i: TitleInfo): Promise<{ act: 'continue' | 'new' | 'load' | 'del'; slot: number }>;
  /** 序章断弦后黑场出片名，演完自动收 */
  logo(sec?: number): Promise<void>;
  /** 页面隐藏后回来倒数三拍。再调一次会顶掉上一次；传 0 只清场 */
  countdown(n?: number): Promise<void>;
  confirm(o: { title: string; text?: string; ok?: string; no?: string; danger?: boolean }): Promise<boolean>;
  /** 一句话教学（首次见到手法时由 teach 事件自动触发，也可手动） */
  teach(o: { tech?: Tech; title: string; text: string; sec?: number } | null): void;
  /** 鱼立绘来源（render/fish 的 portrait）；不设则用界面自带的剪影 */
  /** 不占主线程的版本：有缓存立刻显示，没有就排队画好再淡入。设了就优先用它 */
  portraitInto?: (img: HTMLImageElement, sp: Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, w: number, h: number, opts?: { shadow?: boolean; gold?: boolean }) => void;
  portrait?: (sp: Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, w: number, h: number, opts?: { shadow?: boolean; gold?: boolean }) => string;
  /** 存档面板的后端，由主循环提供；不设则存档页显示为不可用 */
  saves?: SaveHooks;
  /** 每帧调用一次（任何模式），驱动横幅、面板动画。真实 dt */
  tick(dt: number): void;
  /** 依次把进度事件演成提示与横幅 */
  progress(ev: PEvent[]): void;
}
/**
 * 界面动作 id：pause eye photo map bag quest dex settings（顶部按钮）· resume cut quit restart（暂停菜单）· cast reelin depth+ depth- baitbox（抛竿）· anchor dock（航行）
 * 加上 SailHudInfo.prompt / HarborHudInfo.items 里自带的 act。
 */
export type UiAct = string;
export interface UiSettings {
  vol: { master: number; music: number; sfx: number; ambient: number };
  quality: 'auto' | QualityLevel;
  /** 慢弦：判定窗口 +40%（FightSetup.assist = 1.4，触屏缺省 1.2） */
  slow: boolean;
  /** 长按代替连点：按住「顿」时由 autoStrike()（ui/touch.ts）在拍点上代打 */
  hold: boolean;
  calm: boolean;    // 减弱动态
  shake: boolean;   // 震屏
  shapes: boolean;  // 色弱形状：分区加纹理、判定加符号
  font: 0 | 1 | 2; scale: number; lefty: boolean;
  hints: 'full' | 'half' | 'none';
  latency: number;  // 对拍校准，秒 → FightSetup.latency
  mouseLean: boolean; // 倾竿改用鼠标位置
  haptic: boolean;
  /** 大面积闪光：soft 压到四分之一并去掉色散，off 全关。系统开了减弱动态时缺省 soft */ flashes: 'full' | 'soft' | 'off';
  units: 'metric' | 'imperial';
  /** 键位重设：动作 id → KeyboardEvent.code，见 ui/keymap.ts；没有的用缺省 */ keys?: Partial<Record<string, string>>;
  /** 触屏布局：控件 id → [右移, 下移（单位 = 布局的 k 像素）, 缩放]，见 ui/touch-edit.ts */ pads?: Partial<Record<string, [dx: number, dy: number, scale: number]>>;
}
export type Device = 'keys' | 'mouse' | 'pad' | 'touch';
export interface UnlockInfo { title: string; text?: string; icon?: string; /** 标题上方的小标，如 'LEVEL 8' */ tag?: string; big?: boolean; /** 往盒子里放一段 3 秒演示，返回每帧更新 */ demo?: (box: HTMLElement) => ((dt: number) => void) | void }
export interface FightHudInit { loadout: Loadout; /** 该鱼种精通尾数 */ known?: number; fam?: Partial<Record<Tech, number>>; /** 远航等场景标题 */ note?: string; /** 教学：只露出这几样，其余控件与信息不出现；缺省全部 */ parts?: readonly import('./touch').HudPart[] }
export interface HarborHudInfo { name: string; sub?: string; env: EnvState; items: { act: string; label: string; note?: string; npc?: string; badge?: 'new' | 'quest' | 'ready' | null; off?: string | null }[] }
export interface CatchCardInfo { fish: FishInstance; quality: number; events: PEvent[]; value?: number; chain?: ChainLink[]; chainName?: string; perfect?: boolean; ship?: string; actions?: { id: string; label: string; main?: boolean }[] }
export interface LossInfo { outcome: Outcome; fish: FishInstance; chain: ChainLink[]; events: PEvent[]; checkpoint?: { phase: number; phases: number; /** 再战时弦韧还剩几成，0~1 */ hp?: number }; /** 败因一句话，缺省按 outcome 取 */ tip?: string; /** 留的饵被偷走了，不是玩家放走的 */ stolen?: boolean; /** 它还剩几成精力 0~1，缺省由界面从 fight() 里自己记 */ stam?: number; /** 最伤你的那一招，缺省同上 */ worst?: Tech; /** 那一招要倾的方向（屏幕系，y>0 抬竿） */ need?: [number, number] }
/** 会过一条有名字的鱼：拓一张，收进名册。返回 'again' 再抛 / 'leave' 收竿 / 'book' 翻名册 */
export interface NamedCardInfo { id: string; sec: number; quality: number; /** 头一回见成 */ first: boolean; events: PEvent[] }
export interface SlotInfo { slot: number; empty: boolean; name: string; lv?: number; region?: RegionId; day?: number; playtime?: number; dex?: number; when?: string }
export interface TitleInfo { slots: SlotInfo[]; current: number | null }
export interface SaveHooks { list(): SlotInfo[]; save(slot: number): boolean; load(slot: number): void; del(slot: number): void; /** 云端副本的近况，一句话；没有云端时为 null */ note?(): string | null; exportText?(): string; importText?(t: string): string | null }
// ───── 面板框架（实现与用法见 ui/dom-panel.ts 文件头） ─────
export type PanelSize = 'full' | 'free' | 'wide' | 'side' | 'small';
export interface PanelCtx {
  readonly ui: UiApi; readonly progress: Progress; readonly audio: AudioApi; readonly arg: unknown;
  readonly body: HTMLElement; readonly foot: HTMLElement; readonly root: HTMLElement;
  /** 页头横贯全宽的那根弦：成交、换件、出错时拨它一下，c.string.pluck(0.7, 1) */ string: LiveString;
  /** sub 是给第一次来的人的一句白话，写在标题牌里，如 'Passive powers from fish' */
  title(t: string, sub?: string): void;
  /** 页签。pick 在切换时调用（首次也会调用一次）；Q/E 或 [ ] 切换 */
  tabs(list: { id: string; name: string; badge?: boolean }[], pick: (id: string) => void, at?: string): void;
  /** 执行命令：不可行时弹出原因并返回 null；成功则演出事件、刷新钱袋，返回事件 */
  run(c: Cmd): PEvent[] | null;
  confirm: UiApi['confirm']; toast: UiApi['toast'];
  /** 鱼立绘（自动退回剪影），known=false 时为剪影 */
  fish(sp: Pick<Species, 'id' | 'look' | 'tier' | 'clan'>, w: number, h: number, known?: boolean): HTMLElement;
  /** 重新计算键盘焦点（大块重绘之后调用） */
  focus(el?: HTMLElement | null): void;
  close(): void;
}
/** 工厂返回值：全部可选。key 返回 true 表示已处理该键（在框架导航之前调用） */
export interface PanelView { size?: PanelSize; /** 遮住场景的墨有多浓，0~1，缺省 .84 */ veil?: number; tick?(dt: number): void; key?(code: string): boolean | void; /** 按返回（左上角、Esc、B）先问它：true 表示面板自己退了一层，不关 */ back?(): boolean; refresh?(): void; close?(): void }
export type PanelFactory = (c: PanelCtx) => PanelView | void;
export type { FishLook, SpeciesId };
