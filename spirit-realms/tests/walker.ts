/** 真客户端的手脚（Body 本地预测）接上真服务器：每 50 毫秒上报一次位置，收到的 impulse/move 照样执行。岛缘一类的测试共用 */
import type { boot } from './helpers';
import { Body, type Intent } from '../src/client/input/body';
import type { Terrain } from '../src/shared/terrain';
import { rideOf } from '../src/shared/ride';
import type { SMsg } from '../src/shared/protocol';

export const still = (): Intent => ({ mx: 0, mz: 0, run: false, jumpHeld: false, mul: 1, feather: false, breath: true });
export class Walker {
  b: Body; it = still(); seq = 0; msgs: SMsg[] = [];
  constructor(public g: ReturnType<typeof boot>, public i = 0) { const w = this.w; this.b = new Body(w.terrain, w.cols); this.put(this.p.x, this.p.z); }
  get p() { return this.g.ps[this.i]; }
  get w() { return this.g.game.worldOf(this.p); }
  /** 直接放到某处（两边同时） */
  put(x: number, z: number) { const p = this.p, w = this.w; this.g.cmd({ c: 'cheat', cmd: `tp ${x} ${z}` }, this.i); this.g.game.tick(); this.b.t = w.terrain; this.b.cols = w.cols; this.b.set(p.x, p.y, p.z); this.msgs.push(...this.g.conns[this.i].msgs); this.g.conns[this.i].clear(); }
  /** 推进若干秒；every 每个服务器 tick 之后调用，返回 true 提前结束 */
  run(sec: number, every?: () => boolean | void) {
    for (let k = 0; k < Math.round(sec * 20); k++) {
      this.it.feather = this.p.statuses.some(s => s.id === 'feather'); this.it.dead = this.p.downed !== undefined; const r = this.p.ride; this.it.ride = r && this.g.game.save.played >= r.at ? rideOf(r.sp) : undefined; this.b.update(0.05, this.it);
      this.g.cmd({ c: 'move', x: this.b.x, y: this.b.y, z: this.b.z, rot: this.b.rot, a: this.b.anim, seq: ++this.seq }, this.i); this.g.game.tick();
      for (const m of this.g.conns[this.i].msgs) { this.msgs.push(m); if (m.m === 'impulse') this.b.impulse(m.kind, m.x, m.y, m.z, m.time, m.glide, m.hop); else if (m.m === 'move') this.b.set(m.x, m.y, m.z, m.why !== 'tp'); } this.g.conns[this.i].clear(); if (every?.()) return;
    }
  }
}
export interface Rim { x: number; z: number; /** 朝外 */ ux: number; uz: number }
/** 岸上取 n 处（彼此相隔 20 米以上）：离岸 back 米、坡缓、不挨构件，朝外 8 米内都是虚空。wet=水里的岸（沧溟四周的海） */
export function rims(t: Terrain, n: number, back = 4, wet = false): Rim[] {
  const out: Rim[] = [], land = (x: number, z: number) => t.height(x, z) > t.void!, clear = (x: number, z: number) => land(x, z) && t.slope(x, z) < 0.5 && (t.water === null || (wet ? t.height(x, z) < t.water - 1.6 : t.height(x, z) > t.water + 0.2)) && !t.solids.some(o => !o.decor && Math.abs(o.x - x) < o.hx + 2 && Math.abs(o.z - z) < o.hz + 2);
  for (const s of t.shores ?? []) { const m = s.pts.length / 3; for (let i = 0; i < m && out.length < n; i++) {
    const a = i * 3, b = ((i + 1) % m) * 3, dx = s.pts[b] - s.pts[a], dz = s.pts[b + 1] - s.pts[a + 1], l = Math.hypot(dx, dz), ux = dz / l, uz = -dx / l, x = s.pts[a] - ux * back, z = s.pts[a + 1] - uz * back; if (l < 1 || out.some(o => Math.hypot(o.x - x, o.z - z) < 20)) continue;
    let ok = true; for (let q = -1; q <= back - 1 && ok; q += 0.5) ok = clear(x + ux * q, z + uz * q); for (let q = 2; q <= 8 && ok; q++) ok = !land(x + ux * (back + q), z + uz * (back + q)); if (ok) out.push({ x, z, ux, uz });
  } }
  return out;
}
