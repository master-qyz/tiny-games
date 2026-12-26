import type { EnvState, Motif, RegionDef } from '../core/types';
import type { FightEvent, FightState, Note } from '../sim/fight/api';
export type MusicScene = 'title' | 'sail' | 'harbor' | 'home' | 'fight' | 'big' | 'lord' | 'giant' | 'atlas' | 'crescendo' | 'expedition' | 'ending' | 'silence' | 'afterparty';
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
  /** 四个频段此刻的能量 0..1：底鼓 军鼓 高频 旋律。写进 U.uBeat。已对齐到耳朵听见的时刻；静音或没有曲子时按 bpm 温和脉动。返回同一个数组，别存引用 */
  bands?(): readonly [number, number, number, number];
  /** 耳朵此刻听见的拍位；无曲时 null。phase 为本拍 0..1，bar 为第几小节，pos 为累计拍数。判定与跟拍都用它 */
  beat?(): { bpm: number; phase: number; bar: number; pos?: number } | null;
  /** 抛竿与等口：抽掉鼓，只留和弦垫与滤波。不调也行，听到 cast.windup 会自己进，开船自己出 */
  calm?(on: boolean): void;
}
