// 大家共用的水花零件（来自上一个样片 ride/splash.ts）：弹道水帘 veil、水珠 spray、干净的爆点 pops、海面起伏 swells、长浪 waves。
// 海面起伏显卡一共只认 8 项：内湾静水占一项，长浪排在最前头谁也挤不掉（最多六道，平时三四道），剩下的才轮到鼓包和水圈，满了就不再添，不会冒一下又没了。
import type { Stage } from '../src/game/stage';
import type { SurfaceFeature } from '../src/render/api';
import type { FrameInfo } from '../src/render/engine';
import { MAX_FEAT } from '../src/render/ocean/surface';
import { Pops, Spray, Swells, Veil, clock, type C3 } from '../ride/splash';
import type { SeaState } from './api';
import { swellAt } from './swell';

/** 各招各的颜色，一眼分得开：受击是白转金（splash 的 GOLD），猛拽是紫，飞天一拽是海水的青白（AQUA） */
export const VIOLET: C3 = [0.72, 0.16, 1];

/** 长浪：固定六格，每帧报一次，不报就撤 */
export class Waves {
  private f: SurfaceFeature[] = Array.from({ length: 6 }, () => ({ kind: 'trench' as const, x: 0, z: 0, r: 1, h: 0, a: 0, b: 1 })); private on = new Uint8Array(6); private seen = new Uint8Array(6);
  constructor(private out: SurfaceFeature[]) {}
  begin() { this.seen.fill(0); }
  /** yaw 推进方向，浪脊横在前头，half 半长，r 前后多厚 */
  set(k: number, x: number, z: number, yaw: number, r: number, h: number, half: number) { const f = this.f[k]!; f.x = x; f.z = z; f.r = r; f.a = yaw + Math.PI / 2; f.b = half; f.h = -h; this.seen[k] = 1; if (this.on[k]) return; this.on[k] = 1; this.out.splice(Math.min(1, this.out.length), 0, f); }
  end() { for (let k = 0; k < 6; k++) if (this.on[k] && !this.seen[k]) { this.on[k] = 0; const j = this.out.indexOf(this.f[k]!); if (j >= 0) this.out.splice(j, 1); } }
}
/** 鼓包和水圈：显卡那 8 项满了就不添新的 */
class Bumps extends Swells {
  private mine = new Map<string, SurfaceFeature>();
  constructor(private all: SurfaceFeature[]) { super(all); }
  override ring(x: number, z: number, h: number, v: number, life: number, half?: number) { if (this.all.length < MAX_FEAT) super.ring(x, z, h, v, life, half); }
  override hold(id: string, kind: 'bulge' | 'whirlpool', x: number, z: number, r: number, h: number, dt: number, k?: number) { const f = this.mine.get(id), n = this.all.length; if (n >= MAX_FEAT && (!f || !this.all.includes(f))) return; super.hold(id, kind, x, z, r, h, dt, k); if (this.all.length > n) this.mine.set(id, this.all[n]!); }
}
export class Fx {
  readonly veil: Veil; readonly pops: Pops; readonly swells: Swells; readonly waves: Waves; readonly spray: Spray; private s: SeaState | null = null;
  constructor(readonly st: Stage) { const sc = st.engine.scene; this.veil = new Veil(sc); this.pops = new Pops(sc); this.swells = new Bumps(st.ocean.features); this.waves = new Waves(st.ocean.features); this.spray = new Spray(st); }
  begin(s: SeaState, f: FrameInfo) { this.s = s; clock.add(f.dt); this.spray.tie(); }
  end(f: FrameInfo) { this.swells.update(f.dt); this.veil.update(); this.pops.update(); this.spray.update(); }
  /** 规则里的高度 y（已含长浪）→ 世界高度：把细碎的海浪补上，长浪不算两遍 */
  y(x: number, z: number, y: number) { return this.st.seaAt(x, z) - (this.s ? swellAt(this.s.swells, x, z) : 0) + y; }
}
