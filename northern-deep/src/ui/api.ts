// 界面契约（DOM 覆盖层）。界面只读 Progress 状态，经 can/run 改存档；投影坐标由游戏层算好传入。
import type { FightEvent, FightInput, FightState } from '../sim/fight/api';
import type { EnvState, RegionDef } from '../core/types';
export type Pt = [x: number, y: number, visible: number];
export interface TouchState { lean: [number, number]; reel: boolean; give: boolean; amt: number; strike: boolean; strikeAt: number; skill: 0 | 1 | 2 | 3 | 4 | 5; bait: boolean; throttle: number; steer: number; act: string | null }
export type PanelId = 'fishshop' | 'gear' | 'forge' | 'school' | 'soul' | 'loadout' | 'ship' | 'dex' | 'quest' | 'board' | 'chart' | 'home' | 'pond' | 'expedition' | 'records' | 'settings' | 'pause' | 'save' | 'help';
export interface DialogLine { who?: string; text: string; mood?: string; choices?: string[] }
export interface SailHudInfo { region: RegionDef; env: EnvState; speed: number; throttle: number; x: number; z: number; yaw: number; zone: string | null; hint: string | null; prompt: { act: string; label: string }[]; depth: number; hold: [number, number]; objective: string | null; markers: { x: number; z: number; kind: string; label?: string; main?: boolean }[] }
export interface CastHudInfo { state: 'aim' | 'power' | 'fly' | 'wait'; power: number; depth: number; maxDepth: number; bait: string | null; table: { sp: string; known: boolean; p: number }[]; dist: number }
export interface UiApi {
  readonly root: HTMLElement; readonly modal: boolean; readonly touch: TouchState; readonly isTouch: boolean;
  mode(m: 'none' | 'title' | 'sail' | 'cast' | 'fight' | 'harbor' | 'photo' | 'cine'): void;
  sail(i: SailHudInfo, dt: number): void; cast(i: CastHudInfo, dt: number): void;
  fight(s: FightState, ev: FightEvent[], pts: { fish: Pt; boat: Pt; tip: Pt; decoys: Pt[]; predators: Pt[] }, dt: number): void;
  open(p: PanelId, arg?: unknown): void; close(): void;
  dialog(lines: DialogLine[]): Promise<number>;
  toast(text: string, kind?: 'info' | 'good' | 'bad' | 'gold' | 'quest'): void;
  banner(title: string, sub?: string, kind?: 'region' | 'giant' | 'chapter' | 'chain' | 'soul'): void;
  fade(v: number, sec: number, color?: string): Promise<void>;
  /** 输入合成：键鼠与触屏合并成搏鱼输入由 game/input 负责，这里只提供 touch */
  readonly fightInput?: Partial<FightInput>;
}
