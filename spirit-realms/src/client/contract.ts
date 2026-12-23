/** 客户端模块契约：各模块只通过 Ctx 互相访问。实现文件见 docs/CLIENT.md */
import type * as THREE from 'three';
import type { ActiveSlot, CastAnim, Element, ItemStack, PlayerSave, WeatherId, WorldDef, FxShape } from '../shared/types';
import type { AnimName, Aim, Cmd, EntView, FxEvent, GearView } from '../shared/protocol';
import type { CEnt, Store, WorldInfo } from './state';
import type { Settings } from './settings';

export interface Ctx {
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
  /** 镜头震动 / 屏幕闪色(受击、治疗) / 色调(秘境、真身) */
  shake(power: number): void; tint(color: string | null, amount: number, dur?: number): void;
}
export interface WorldView {
  load(w: WorldInfo): void; update(dt: number, focus: THREE.Vector3): void; setWeather(w: WeatherId): void; dispose(): void;
  /** 闪电等瞬时光照 */
  flash(color: string, power: number): void;
  /** 当前太阳/月光方向与亮度 0..1（给其他模块参考） */
  sunDir: THREE.Vector3; daylight: number;
}
/** 模型动画输入 */
export interface AnimState { anim: AnimName; speed: number; t: number; cast?: { anim: CastAnim; t: number; dur: number; combo?: number }; hurt?: number; look?: number; pitch?: number; airborne?: boolean }
export interface Model { root: THREE.Object3D; height: number; radius: number; update(dt: number, s: AnimState): void; dispose(): void; /** 受击/状态变色 */ flash?(color: string, dur: number): void; tint?(color: string | null, k: number): void }
export interface BeastModel extends Model { sp: string }
export interface HumanModel extends Model {
  setGear(g: GearView): void;                             // 与旧值比较，只更新变化的部位，并播放幻化动画
  setHold(item: string | null): void;                     // 手持工具
  morphIn(slot: ActiveSlot, el: Element): void;
  anchors: Record<'handR' | 'handL' | 'back' | 'head' | 'chest' | 'relic', THREE.Object3D>;
}
export type CreateBeast = (sp: string, o?: { shiny?: boolean; mut?: string; scale?: number; boss?: boolean; lod?: 0 | 1 }) => BeastModel;
export type CreateHuman = (look: PlayerSave['look'], o?: { npc?: string }) => HumanModel;
export type CreateGear = (slot: ActiveSlot, sp: string, shiny?: boolean) => { root: THREE.Object3D; update(dt: number, s: AnimState): void; dispose(): void };
/** 静态/半静态物件：资源点、建筑、作物、箱子、掉落、门户、平台、NPC 以外的一切 */
export type CreateProp = (v: EntView) => { root: THREE.Object3D; height: number; update?(dt: number, v: EntView): void; refresh?(v: EntView): void; hit?(el?: Element): void; dispose(): void };
export interface EntityView {
  update(dt: number): void; model(id: number): Model | undefined; clear(): void;
  /** 屏幕中心/触点拾取：返回准星下的单位或可交互物 */
  aimRay(ndcX: number, ndcY: number, maxDist: number): { ent?: CEnt; point: THREE.Vector3 };
}
export interface FxView { event(e: FxEvent): void; update(dt: number): void; clear(): void; /** 供 UI/预览直接播放 */ burst(x: number, y: number, z: number, el: Element, shape?: FxShape, scale?: number): void }
export interface AudioSys { unlock(): void; sfx(id: string, x?: number, y?: number, z?: number, vol?: number): void; music(id: string | null): void; ambience(world: WorldDef | null, weather: WeatherId, daylight: number): void; update(dt: number, listener: THREE.Vector3, yaw: number): void; fx(e: FxEvent): void; ui(id: 'click' | 'open' | 'close' | 'error' | 'ok' | 'hover' | 'equip' | 'levelup' | 'coin' | 'discover'): void }
export interface Controller {
  update(dt: number): void; aim(): Aim; yaw: number; pitch: number; dist: number;
  /** 有界面打开时释放鼠标并停止操作 */
  setUiOpen(open: boolean): void;
  /** 建造模式 */
  build(def: string | null): void; building: string | null; buildRot: number;
  /** 当前可交互对象与提示（HUD 显示） */
  focus: { ent: CEnt | null; label: string; acts: { key: string; act?: string; label: string }[] };
  teleported(): void; dispose(): void;
}
export interface UiApi {
  open(panel: PanelId, data?: unknown): void; close(): void; readonly current: PanelId | null;
  toast(text: string, kind?: 'info' | 'good' | 'bad' | 'epic'): void; hotkey(code: string): boolean; loot(items: ItemStack[]): void;
}
export type PanelId = 'array' | 'beasts' | 'codex' | 'bag' | 'craft' | 'build' | 'tech' | 'quests' | 'map' | 'menu' | 'settings' | 'help' | 'party'
  | 'chest' | 'station' | 'pillar' | 'runepillar' | 'ranch' | 'nest' | 'gate' | 'altar' | 'rift' | 'market' | 'healer' | 'search' | 'dialog' | 'realmEnd' | 'sign' | 'trough' | 'research' | 'death';
