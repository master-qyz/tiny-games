// 声音。只读规则的状态与事件。（占位：正在做）
import type { SeaEvent, SeaState } from './api';
export class SeaSound { unlock() {} mute(v: boolean) { void v; } reset() {} bands(): readonly number[] | null { return null; } event(e: SeaEvent, s: SeaState) { void e; void s; } frame(s: SeaState, rdt: number) { void s; void rdt; } }
