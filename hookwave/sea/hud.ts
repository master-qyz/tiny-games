// 界面：摇杆、收线键、鱼箱、画面边上的小标记、船长的几句话、设置。没有口令横幅。（占位：正在做）
import type * as THREE from 'three';
import type { SeaEvent, SeaInput, SeaState } from './api';
import type { Input } from './input';
export class Hud {
  onStart: (() => void) | null = null; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onReset: (() => void) | null = null; private on = false;
  constructor(root: HTMLElement, input: Input) { void root; void input; }
  settings(o: { steady: boolean; mute: boolean; version: string }) { void o; }
  begin() { if (this.on) return; this.on = true; this.onStart?.(); }
  reset() {}
  event(e: SeaEvent, s: SeaState) { void e; void s; }
  frame(s: SeaState, rdt: number, i: SeaInput, cam: THREE.PerspectiveCamera, sea: (x: number, z: number) => number) { void s; void rdt; void i; void cam; void sea; }
}
