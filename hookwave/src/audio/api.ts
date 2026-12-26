import type { EnvState, Motif, RegionDef } from '../core/types';
import type { FightEvent, FightState, Note } from '../sim/fight/api';
export type MusicScene = 'title' | 'sail' | 'harbor' | 'home' | 'fight' | 'big' | 'lord' | 'giant' | 'atlas' | 'crescendo' | 'expedition' | 'ending' | 'silence';
export interface AudioApi {
  /** 必须在用户手势里调用；可重复 */
  unlock(): void; readonly ready: boolean;
  setVolumes(v: { master: number; music: number; sfx: number; ambient: number }): void;
  setRegion(r: RegionDef): void; scene(s: MusicScene, fade?: number): void;
  /** 每帧：环境声（浪、风、雨、船速、是否水下） */
  ambient(env: EnvState, o: { speed: number; under: number; shore: number; wave: number }): void;
  /** 每帧：鱼线持续音。on=false 淡出。note 为相对主音的半音数（连续） */
  line(on: boolean, o?: { note: number; tension: number; vib: number; pan: number; reel: number }): void;
  /** 五音拨弦 */
  note(n: Note, v?: number): void;
  motif(m: Motif, o?: { gain?: number; muffle?: number; pan?: number; rate?: number }): void;
  /** 具名音效；未知 id 静默忽略并在开发模式 console.debug */
  play(id: string, o?: { v?: number; pan?: number; rate?: number; delay?: number }): void;
  /** 直接喂搏鱼事件，内部映射为声音与音乐层次 */
  fight(ev: FightEvent, s: FightState): void;
  suspend(): void; resume(): void;
  /** 估计的输出延迟秒数（采样排上到耳朵听见）。可作为 FightSetup.latency 的缺省值；蓝牙耳机仍以「对拍校准」为准 */
  readonly latency?: number;
  /** 当前曲子的拍位；无曲时 null。供界面与镜头跟拍 */
  /** 四个频段此刻的能量 0..1：底鼓 军鼓 高频 旋律。写进 U.uBeat */
  bands?(): readonly [number, number, number, number];
  beat?(): { bpm: number; phase: number; bar: number } | null;
}
