/** 客户端模块契约：各模块只通过 Ctx 互相访问。实现文件见 docs/CLIENT.md */
import type * as THREE from 'three';
import type { ReadonlySignal, Signal } from '@preact/signals';
import type { ActiveSlot, CastAnim, Element, ItemStack, PlayerSave, WeatherId, WorldDef, FxShape } from '../shared/types';
import type { AnimName, Aim, Cmd, EntView, FxEvent, GearView } from '../shared/protocol';
import type { Act } from './input/act';
import type { CEnt, Store, WorldInfo } from './state';
import type { Settings } from './settings';

export interface Ctx {
  readonly trial: boolean;
  store: Store; engine: Engine; world: WorldView; ents: EntityView; fx: FxView; audio: AudioSys; ctl: Controller; ui: UiApi; settings: Settings;
  send(c: Cmd): void;
  /** 每秒帧时间(平滑) */
  fps: number;
}
export interface Engine {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  /** 秒，供着色器动画 */
  time: { value: number };
  render(dt: number): void; resize(): void; setQuality(q: Settings['quality']['value']): void;
  /** 镜头震动 / 屏幕闪色(受击、治疗) / 色调(秘境、变身) */
  shake(power: number): void; tint(color: string | null, amount: number, dur?: number): void;
  /** 换世界的墨幕（只盖 3D 画面，不盖界面），由世界渲染模块控制 */
  veil?(on: boolean, now?: boolean): void; readonly veiled?: boolean; warm?(): Promise<void>;
  /** 由特效系统填写：掉帧时特效还有余量可减则返回 true，动态分辨率先不动 */
  spare?: () => boolean;
  /** 由特效系统填写：场上正打得热闹 */ busy?: () => boolean; /** 降分辨率也救不了的慢，正停手观望 */ readonly futile?: boolean;
}
export interface WorldView {
  /** 标题画面背景：载入青岚界一隅并让镜头缓慢环绕；load() 会自动结束 */
  showTitle?(): void;
  /** 分帧装配，装好前 loading=true 且画面由墨幕遮住 */
  load(w: WorldInfo): void; readonly loading?: boolean; update(dt: number, focus: THREE.Vector3): void; setWeather(w: WeatherId): void; dispose(): void;
  /** 闪电等瞬时光照 */
  flash(color: string, power: number): void;
  /** 当前太阳/月光方向与亮度 0..1（给其他模块参考） */
  sunDir: THREE.Vector3; daylight: number;
}
/** 模型动画输入 */
export interface OrbitView { local?: boolean; mode: Settings['orbit']['value']; camera?: THREE.PerspectiveCamera; cursor?: [number, number]; quiet?: boolean; cd?: import('../shared/protocol').Vitals['cd'] }
export interface AnimState { palm?: boolean; parts?: boolean; lit?: ActiveSlot; orbit?: OrbitView; anim: AnimName; sitting?: boolean; speed: number; t: number; cast?: { anim: CastAnim; follow?: 'lift' | 'chop' | 'sweep' | 'dash' | 'retreat' | 'strike'; t: number; dur: number; combo?: number; /** 挥的是哪件工具 */ tool?: string }; hurt?: number; look?: number; pitch?: number; airborne?: boolean; /** 濒死待援：人物跪地支撑 */ downed?: boolean; /** 骑乘：骑姿与坐骑的步态。人物根节点由 entities.ts 摆在鞍上，这里只管姿势 */ ride?: RidePose; /** 正做着变身那套动作：t 是时间轴上的秒数，at 是从哪一秒接起的(见 constants 的 RISE)；撤掉就地让给别的动作 */ rise?: { t: number; at: number } }
/** seat：跨坐/侧坐/垂腿坐在肩上/盘坐/站着踩；w=鞍处身子的半宽(米)，两腿按它分开；bob=鞍往上顶时身子的滞后(米，正为压低)；lean=转向时往里侧倾(弧度)；go=跑多快 0..1，越快越伏低 */
export interface RidePose { seat: 'astride' | 'side' | 'perch' | 'lotus' | 'stand'; w: number; bob: number; lean: number; go: number }
export interface Model { root: THREE.Object3D; height: number; radius: number; update(dt: number, s: AnimState): void; dispose(): void; /** 受击/状态变色 */ flash?(color: string, dur: number): void; tint?(color: string | null, k: number): void; /** 抖动淡出 1=实 0=不可见：挡住镜头时用 */ fade?(k: number): void }
export interface BeastModel extends Model { sp: string }
export interface HumanModel extends Model {
  /** 踩实了几步：每落一脚加一，脚步声跟着它响 */ readonly falls: number;
  recolor?(look: PlayerSave['look']): boolean;
  resetOrbit?(): void;
  alignOrbit?(s: AnimState, dt: number): void;                        // 角色冻住时镜头仍能转
  slotPoint?(slot: ActiveSlot, out: THREE.Vector3): THREE.Vector3;
  setGear(g: GearView): void;                             // 与旧值比较，只更新变化的部位；wear=自己的装备(兵器底子、帽衣鞋腕)
  setHold(item: string | null): void;                     // 手持工具
  morphIn(slot: ActiveSlot, el: Element, grand?: boolean): void;
  /** 只驱动画面，甲、遁、器在 0.19 秒内展开，招式结束后飞回；兵器增强后多留 1.2 秒，退回常驻光刃 */ reveal(slot: ActiveSlot, sec: number): void;
  /** 护身、增益这类持续效果撑着：on 期间一直显现 */ hold(slot: ActiveSlot, on: boolean): void;
  setUltGauge(style: import('../shared/data/ult-styles').UltStyle, seg: number, pins?: number): void;
  /** 变身：四位常显、更亮、更外扩；sp=领头灵兽，null 结束 */ setMorph(sp: string | null): void;
  /** 灵装上的眼睛注视此点(世界坐标，引用保留)；null 看前方 */ focus?(p: THREE.Vector3 | null): void; /** 远处省去装备粒子与小件投影 */ far?(on: boolean): void;
  readonly palmSide?: number;
  readonly palmAnchor?: 'handL' | 'handR';
  anchors: Record<'handR' | 'handL' | 'back' | 'head' | 'chest' | 'relic', THREE.Object3D>;
}
export type CreateBeast = (sp: string, o?: { shiny?: boolean; mut?: string; scale?: number; boss?: boolean; lod?: 0 | 1 }) => BeastModel;
export type CreateHuman = (look: PlayerSave['look'], o?: { npc?: string; stage?: boolean; beforeSwap?: () => void; /** 建模头：'b-girl' | 'a-girl'，可带发色肤色 'b-girl,#5a7fd8,#d9a078'；空串=旧头；缺省随全局设定(bustUse) */ bust?: string }) => HumanModel;
export type CreateGear = (slot: ActiveSlot, sp: string, shiny?: boolean) => { root: THREE.Object3D; update(dt: number, s: AnimState): void; dispose(): void };
/** 静态/半静态物件：资源点、建筑、作物、箱子、掉落、门户、平台、NPC 以外的一切 */
export type CreateProp = (v: EntView) => { root: THREE.Object3D; height: number; update?(dt: number, v: EntView): void; refresh?(v: EntView): void; hit?(el?: Element): void; /** 眼下任务正要采的：脚下添一圈光 */ mark?(on: boolean): void; dispose(): void };
export interface EntityView {
  update(dt: number): void; model(id: number): Model | undefined; clear(): void;
  /** 按下变身那一刻先把动作做起来，不等服务器答复；at=从时间轴哪一秒接起，null=服务器说变不了，收回。一秒没有答复就作罢 */ rise?(id: number, at: number | null): void;
  /** 屏幕中心/触点拾取：返回准星下的单位或可交互物 */
  aimRay(ndcX: number, ndcY: number, maxDist: number): { ent?: CEnt; point: THREE.Vector3 };
}
export interface FxView { event(e: FxEvent): void; update(dt: number): void; clear(): void; /** 供 UI/预览直接播放 */ burst(x: number, y: number, z: number, el: Element, shape?: FxShape, scale?: number): void }
export interface AudioSys { unlock(): void; sfx(id: string, x?: number, y?: number, z?: number, vol?: number): void; music(id: string | null): void; ambience(world: WorldDef | null, weather: WeatherId, daylight: number): void; update(dt: number, listener: THREE.Vector3, yaw: number): void; fx(e: FxEvent): void; ui(id: 'click' | 'open' | 'close' | 'error' | 'ok' | 'hover' | 'equip' | 'levelup' | 'coin' | 'discover'): void }
export interface Controller {
  kick?(v: number): void;
  update(dt: number): void; aim(): Aim; yaw: number; pitch: number; dist: number;
  /** 有界面打开时释放鼠标并停止操作 */
  setUiOpen(open: boolean): void;
  /** 建造模式；def='demolish' 为拆除模式，null 退出 */
  build(def: string | null): void; building: string | null; buildRot: number;
  /** 当前可交互对象与提示（HUD 显示） */
  focus: { ent: CEnt | null; label: string; acts: { key: string; act?: string; label: string }[] };
  teleported(): void; dispose(): void;
  /** 特写主角 dur 秒；back=从侧后方看（看背翼）。玩家一有操作就提前收，返回是否已开始 */
  spot?(dur: number, back?: boolean): boolean; readonly spotting?: boolean; readonly working?: boolean;
  /** 触屏：战斗/幻技/跳闪/交互按钮由 HUD 绘制并调用 press(按下/松开)；输入模块只负责左侧摇杆与拖动镜头。未实现时 HUD 退回直接发命令 */
  carry?(id: number): void; place?(cancel?: boolean): void;
  cancelInteract?(): void;
  press?(k: PressKey, down: boolean, at?: number): void;
  /** 给 HUD 的实时状态信号（内容变化时才更新，直接订阅） */
  hud: CtlHud;
  palm?: import('./input/attach').PalmPress;
  /** 执行 focus.acts[i]（点击交互提示时用） */
  doAct(i: number): void;
}
/** 控制器状态信号；快捷栏选中格见 store.hotSel。按键容器请带 data-touch-keys 属性，否则触屏模式下输入模块会自行绘制兜底技能键 */
export interface CtlHud {
  mode: Signal<'normal' | 'item' | 'throw' | 'build' | 'demolish'>;   // item=快捷栏选中可用物品；throw=正在瞄准投掷
  act: Signal<Act>;                                        // 攻击键此刻做什么（图标、动作名、提醒），与真正的出手同源，见 input/act.ts
  lockId?: Signal<number>;                              // 手动锁定，区别于准星扫过
  target: Signal<number>;                                  // 准星锁定的单位 id，0=无
  focus: Signal<{ id: number; label: string; note?: string; acts: { key: string; act?: string; label: string }[] } | null>;   // 与 ctl.focus 同步，note=补充说明
  hold: Signal<number>;                                    // 长按进度 0..1（次动作/持续采集）
  locked: Signal<boolean>;                                 // 鼠标已锁定；false 时准星跟随光标
  cursor: Signal<[number, number]>;                        // 准星屏幕坐标(px)：锁定/触屏时为屏幕中心
  build: Signal<{ def: string; ok: boolean; why?: string; lift: number } | null>;   // 建造模式；def='demolish' 为拆除
  odds: Signal<number | null>;                             // 投掷瞄准时的结契成功率估算 0..1
  cmd: Signal<'follow' | 'attack' | 'gather' | 'stay'>;    // 随行指令
  /** 坐骑键的现况。on=正骑着（含上马那半秒）；sp=坐骑是谁，没有则空；why=眼下为什么骑不了，空串=可以（按下去也会照此说明） */
  ride: Signal<{ on: boolean; sp?: string; why: string }>;
  snare?: ReadonlySignal<SnareView | null>;                // 一键收服：眼下可以投契符的灵兽；null=没有，按钮收起
}
/** 一键收服的现况。state：ready=可投；busy=契符已出手或正在摇动；none=没有契符；full=灵兽囊满了 */
export interface SnareView { id: number; name: string; state: 'ready' | 'busy' | 'none' | 'full'; odds: number; /** 将要用的契符与它的余量 */ item: string | null; n: number; /** 摇动到第几下 */ step: number }
/** rest：收手，停下普攻，瞄着要投的也放下不投 */
export type PressKey = 'attach' | 'attack' | 'rest' | 'jump' | 'dodge' | 'interact' | 'lock' | ActiveSlot | 'combo' | 'ult' | 'snare' | 'ride';
export interface UiApi {
  open(panel: PanelId, data?: unknown): void; close(): void; readonly current: PanelId | null;
  toast(text: string, kind?: 'info' | 'good' | 'bad' | 'epic'): void; hotkey(code: string): boolean; loot(items: ItemStack[]): void;
}
export type PanelId = 'finds' | 'array' | 'role' | 'beasts' | 'codex' | 'bag' | 'craft' | 'build' | 'tech' | 'quests' | 'map' | 'menu' | 'settings' | 'help' | 'party'
  | 'chest' | 'station' | 'pillar' | 'runepillar' | 'ranch' | 'nest' | 'gate' | 'altar' | 'rift' | 'market' | 'healer' | 'search' | 'dialog' | 'realmEnd' | 'sign' | 'trough' | 'research' | 'death';
