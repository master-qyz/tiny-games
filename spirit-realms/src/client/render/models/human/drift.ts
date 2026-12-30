import { Vector3 as V } from 'three';

/** 弹簧有多紧(1/秒)：贴着家时 NEAR，每离远一米再紧 FAR。离得远追得快，快到了自然慢下来 */
const NEAR = 3.5, FAR = 3.1, TIGHT = 15, DAMP = .95;
/** 积分步长；人在这一帧里走过的路也按步分摊，帧率高低轨迹都一样 */
const H = 1 / 120;
/** 拖尾：每隔 1/60 秒记一个点 */
export const TRAIL = 22, BEAT = 1 / 60;
/** 离得太远(换世界、传送)就不追了，直接就位 */
const LOST = 24;

/**
 * 一件法器在世界里的身子。位置、速度都是世界坐标，跟人的朝向、骨架、镜头没有一点关系：
 * 人走了，它还留在原地，被一根弹簧慢慢拽过来。
 */
export class Drift {
  readonly p = new V(); readonly v = new V();
  /** 走过的地方，新的在前 */ readonly path = new Float32Array(TRAIL * 3);
  private beat = 0;
  constructor(/** 各件软硬不同，跟起来才有先有后 */ readonly soft = 1) {}
  /** 直接就位，不留拖尾 */
  place(p: V, v?: V) { this.p.copy(p); v ? this.v.copy(v) : this.v.set(0, 0, 0); this.wipe(); }
  wipe() { for (let i = 0; i < TRAIL; i++) this.p.toArray(this.path, i * 3); this.beat = 0; }
  /** 记下这一刻走到哪；由外面带着飞(飞入、贴身)时也用它留拖尾 */
  mark(dt: number, from: V) {
    for (let left = this.beat + dt, t = dt; left >= BEAT; left -= BEAT) {
      t = left - BEAT; const k = dt ? 1 - t / dt : 1; this.path.copyWithin(3, 0, (TRAIL - 1) * 3);
      this.path[0] = from.x + (this.p.x - from.x) * k; this.path[1] = from.y + (this.p.y - from.y) * k; this.path[2] = from.z + (this.p.z - from.z) * k;
    }
    this.beat = (this.beat + dt) % BEAT;
  }
  /** 追一帧。g0→g1 是“家”这一帧走过的路，a0→a1 是人的中轴(脚底)走过的路 */
  chase(dt: number, g0: V, g1: V, a0: V, a1: V, size = 1, /** 弹簧用几成力：刚甩出去那会儿先松着 */ grip = 1) {
    const { p, v } = this; if (!(dt > 0)) return;
    if (p.distanceTo(g1) > LOST) return this.place(g1);
    const n = Math.max(1, Math.ceil(dt / H)), h = dt / n, ux = (a1.x - a0.x) / dt, uz = (a1.z - a0.z) / dt;
    for (let i = 1; i <= n; i++) {
      const k = i / n; was.copy(p);
      const dx = g0.x + (g1.x - g0.x) * k - p.x, dy = g0.y + (g1.y - g0.y) * k - p.y, dz = g0.z + (g1.z - g0.z) * k - p.z;
      const w = Math.min(TIGHT, NEAR + FAR * Math.hypot(dx, dy, dz)) * this.soft * grip, s = w * w * h, c = 1 / (1 + 2 * DAMP * w * h);
      v.set((v.x + dx * s) * c, (v.y + dy * s) * c, (v.z + dz * s) * c); p.addScaledVector(v, h);
      this.dodge(h, a0.x + (a1.x - a0.x) * k, a0.y + (a1.y - a0.y) * k, a0.z + (a1.z - a0.z) * k, ux, uz, size);
      this.mark(h, was);
    }
  }
  /** 人迎面走过来时从身边绕开，不从身体里穿过去 */
  private dodge(h: number, x: number, y: number, z: number, ux: number, uz: number, size: number) {
    const { p, v } = this, R = .68 * size, C = .4 * size; let nx = p.x - x, nz = p.z - z, r = Math.hypot(nx, nz);
    if (r >= R || p.y < y - .2 || p.y > y + 2.05 * size) return;
    if (r < 1e-3) { nx = 1; nz = 0; r = 1e-3; } else { nx /= r; nz /= r; }
    const side = -nz * (v.x - ux) + nx * (v.z - uz) >= 0 ? 1 : -1, g = 1 - r / R, a = 46 * g * h, b = 60 * g * h;
    v.x += nx * a - nz * side * b; v.z += nz * a + nx * side * b;
    if (r < C) { p.x = x + nx * C; p.z = z + nz * C; const q = nx * (v.x - ux) + nz * (v.z - uz); if (q < 0) { v.x -= nx * q; v.z -= nz * q; } }
  }
}
const was = new V();
