/** 老存档搬上浮岛：环山改成原野后，盖在旧山坡上的屋舍、田地、床榻和停在那里的人随地面升降。每界只做一次；核心区一寸未动，绝大多数存档无事可做 */
import type { GameSave } from '../shared/types';
import type { World } from './world';

/** 相距这么近的屋舍算一片，一起升降，不散架 */
const NEAR = 6;
type Bld = { p: number[]; data?: { uid?: string } };
const list = <T>(v: unknown): T[] => Array.isArray(v) ? v as T[] : [];

export function reseat(w: World, save: GameSave) {
  const t = w.terrain, c = t.core, st = save.worldState, mark = `${w.key}:isle`; if (!c || st[mark]) return; st[mark] = 1;
  const rise = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) > c.half || w.isVoid(x, z) || (c.void !== null && c.height(x, z) <= c.void) ? 0 : t.height(x, z) - c.height(x, z);
  const blds = list<Bld>(st[`${w.key}:build`]), dy = new Map<Bld, number>(), at = (b: Bld) => rise(b.p[0], b.p[2]);
  for (const b of blds) {
    if (dy.has(b) || Math.abs(at(b)) < 0.01) continue; const g = [b], seen = new Set(g); for (let i = 0; i < g.length; i++) for (const o of blds) if (!seen.has(o) && Math.hypot(o.p[0] - g[i].p[0], o.p[2] - g[i].p[2]) < NEAR) { seen.add(o); g.push(o); }
    const up = Math.max(...g.map(at)); for (const o of g) dy.set(o, up);   // 以地面降得最少的一处为准：没有一件会埋进土里
  }
  /** 屋里的东西随屋子走，露天的随地面走 */
  const lift = (x: number, z: number) => { let b: Bld | undefined, d = NEAR / 2; for (const o of dy.keys()) { const q = Math.hypot(o.p[0] - x, o.p[2] - z); if (q < d) { d = q; b = o; } } return b ? dy.get(b)! : rise(x, z); };
  const uid = new Map(blds.map(b => [b.data?.uid, b])), up = (v: number[]) => { const q = lift(v[0], v[2]); if (Math.abs(q) > 0.01) v[1] += q; };
  for (const f of list<number[]>(st[`${w.key}:farm`])) { const b = f[13] === undefined ? undefined : uid.get(f[13] as unknown as string); f[1] += b ? dy.get(b) ?? 0 : rise(f[0], f[2]); }
  for (const p of Object.values(save.players)) { if (p.world === w.key && Number.isFinite(p.x)) p.y += lift(p.x, p.z); if (p.bed && (p.bedWorld ?? 'verdant') === w.key) up(p.bed); }
  for (const [b, q] of dy) b.p[1] += q;
}
/** 存档里停下的地方还站得住人吗：脚下是虚空、或是会滑下去的陡坡都不行。踩着楼板、桥面的照算站得住 */
export function tenable(w: World, x: number, z: number, y: number): boolean {
  const t = w.terrain, g = t.height(x, z), top = w.ground(x, z, Math.max(y, g) + 0.6); if (Math.max(Math.abs(x), Math.abs(z)) > t.half - 2) return false;
  if (t.void !== null && top <= t.void) return false; if (top > g + 0.05) return true;
  const e = 0.55, d = (dx: number, dz: number) => { const h = t.height(x + dx, z + dz); return t.void !== null && h <= t.void ? g : h; }; return Math.hypot(d(e, 0) - d(-e, 0), d(0, e) - d(0, -e)) / (2 * e) < 1.4;
}
