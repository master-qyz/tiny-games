/** 位移：击退/击飞/牵引、冲刺、瞬移、腾空、外力积分、轨迹采样 */
import { clamp } from '../../shared/math';
import { ashore, pushOut } from '../../shared/physics';
import type { PlayerEnt, Unit } from '../ents';
import type { World } from '../world';
import { cs, GRAV, here, hyp, uc } from './state';
import { applyStatus, hasStatus, isBoss } from './status';
import { clip, floorAt, type Pt } from './geom';

const impulse = (w: World, p: PlayerEnt, kind: 'dash' | 'launch' | 'knock' | 'blink', x: number, y: number, z: number, time: number, glide?: number, hop?: boolean) => {
  if (kind === 'dash') {
    // 服务器同时在走冲刺路径，按客户端连续两包的位移扣账，不能把网络延迟当成反向冲刺。
    const s = uc(p), prev = s.travel && s.travel.until > w.time ? s.travel : undefined, d = hyp(x, z);
    const dx = x / (d || 1), dz = z / (d || 1);
    const carry = prev ? prev.left * Math.max(0, prev.dx * dx + prev.dz * dz) : 0;
    s.travel = { x: prev?.x ?? p.x, z: prev?.z ?? p.z, dx, dz, left: d + carry, until: w.time + time + .8, hop: !!hop };
  } else p.impulseUntil = Math.max(p.impulseUntil, w.time + time + .8);
  w.game.send(p, { m: 'impulse', kind, x, y, z, time, glide, hop: hop || undefined });
};
/** 推动：(dx,dz)=水平位移向量(m)，lift=击飞高度(m)。谁也不会被推下岛：在岛缘截停（野兽一侧由 ai/move.drive 与 integrate 截） */
export function push(w: World, u: Unit, dx: number, dz: number, lift = 0) {
  if (u.dead || u.hp <= 0 || hasStatus(u, 'invuln') || (u.kind === 'summon' && u.form === 'totem')) return;
  const k = isBoss(u) ? 0.12 : u.radius > 1.2 ? 0.6 : 1; dx *= k; dz *= k; lift = isBoss(u) ? 0 : Math.min(8, lift * k); if (Math.abs(dx) + Math.abs(dz) < 0.02 && lift < 0.05) return;
  if (u.kind === 'player') { if (u.ultOn?.style || uc(u).dash) return; const { k } = ashore(w.terrain, w.cols, u.x, u.z, u.y, dx, dz); dx *= k; dz *= k; if (lift > 0.3) { const v = Math.sqrt(2 * GRAV * lift), t = 2 * v / GRAV; impulse(w, u, 'launch', dx / t, v, dz / t, t); } else impulse(w, u, 'knock', dx, 0, dz, 0.25); return; }
  // 水平速度按 drive/integrate 的阻尼(地面 e^-7t，空中 e^-1.2t)反解，使总位移 = 期望距离
  const vy = lift > 0.05 ? Math.sqrt(2 * GRAV * lift) : 0, air = vy > 0 ? 2 * vy / GRAV : 0, s = air ? (1 - Math.exp(-1.2 * air)) / 1.2 + Math.exp(-1.2 * air) / 5.9 : 1 / 5.9;
  u.vx = clamp(u.vx + dx / s, -45, 45); u.vz = clamp(u.vz + dz / s, -45, 45); if (vy > u.vy) u.vy = vy;
}
/** 外力积分：灵兽/掠夺者的 AI 每 tick 会自行推进 vx/vy；若未推进（召唤物、休眠单位）由这里代劳 */
export function integrate(w: World, u: Unit, dt: number) {
  const s = uc(u); if (u.kind === 'player') return;
  const idle = u.vx === s.rvx && u.vz === s.rvz && u.vy === s.rvy;
  if (idle && (u.vx || u.vz || u.vy)) {
    const nx = u.x + u.vx * dt, nz = u.z + u.vz * dt, k = Math.exp(-(u.vy !== 0 ? 1.2 : 7) * dt), g0 = floorAt(w, nx, nz, u.y + 0.6);
    if (Number.isFinite(g0)) { const o = pushOut(w.cols, nx, nz, u.y, Math.min(u.radius, 0.9), Math.min(2, u.height)); u.x = o.x; u.z = o.z; } else u.vx = u.vz = 0;
    const g = floorAt(w, u.x, u.z, u.y + 0.6); u.vx *= k; u.vz *= k; if (Math.abs(u.vx) + Math.abs(u.vz) < 0.05) u.vx = u.vz = 0;
    if (u.vy !== 0) { u.vy -= GRAV * dt; u.y += u.vy * dt; if (u.y <= g) { u.y = g; u.vy = 0; } } else if (Number.isFinite(g)) u.y = g;
  }
  s.rvx = u.vx; s.rvy = u.vy; s.rvz = u.vz;
}

/** 冲刺：服务器沿路径推进并逐步回调（用于路径命中），玩家同时收到 impulse */
export function dash(w: World, u: Unit, rot: number, dist: number, time: number, o: { invuln?: boolean; /** 自己的位移技：对岸接得住就越过缺口，否则收在岛缘 */ hop?: boolean; step?: (x: number, z: number) => void; end?: () => void } = {}) {
  const s = uc(u), old = s.dash; if (old) { s.dash = undefined; old.end(); }
  const dx = Math.sin(rot), dz = Math.cos(rot); time = clamp(time, 0.05, 6); dist = clamp(dist, 0, 60); let gap = false; if (u.kind === 'player') { const q = ashore(w.terrain, w.cols, u.x, u.z, u.y, dx * dist, dz * dist, o.hop); dist *= q.k; gap = q.gap; }
  if (o.invuln) applyStatus(w, u, { id: 'invuln', dur: time + 0.05 });
  if (u.kind === 'player') { impulse(w, u, 'dash', dx * dist, 0, dz * dist, time, undefined, gap); u.anim = 'dodge'; } else { u.rot = rot; u.vx = u.vz = 0; u.anim = 'run'; } u.animLock = Math.max(u.animLock, time);
  s.dash = { x0: u.x, z0: u.z, dx, dz, dist, time, t: 0, hits: new Set(), step: o.step ?? (() => {}), end: o.end ?? (() => {}) };
}
export function tickDash(w: World, u: Unit, dt: number) {
  const s = uc(u), d = s.dash; if (!d) return; if (u.hp <= 0) { s.dash = undefined; return; }
  d.t = Math.min(d.time, d.t + dt); const want = d.dist * d.t / d.time, tx = d.x0 + d.dx * want, tz = d.z0 + d.dz * want, l = hyp(tx - u.x, tz - u.z), n = Math.max(1, Math.ceil(l / 0.6)), r = Math.min(u.radius, 0.8); let x = u.x, z = u.z, stop = false;
  for (let i = 0; i < n && !stop; i++) {
    const nx = x + (tx - x) / (n - i), nz = z + (tz - z) / (n - i), o = pushOut(w.cols, nx, nz, u.y + 0.2, r, Math.min(1.6, u.height)), lim = w.terrain.half - 1.5;
    if (Math.abs(o.x) > lim || Math.abs(o.z) > lim) { stop = true; break; }
    const f = floorAt(w, o.x, o.z, u.y + 1.2); if (u.kind !== 'player' && !Number.isFinite(f)) { stop = true; break; }       // 野兽不会冲下悬崖
    if (Number.isFinite(f) && f - u.y > 1.6) { stop = true; break; }
    if (o.hit && hyp(o.x - x, o.z - z) < 0.05) stop = true;
    x = o.x; z = o.z; if (Number.isFinite(f) && (u.kind !== 'player' || f > u.y || u.y - f < 1.2)) u.y = f;
  }
  u.x = x; u.z = z; if (stop) { d.x0 = x - d.dx * want; d.z0 = z - d.dz * want; }
  d.step(x, z); if (here(w, u) && s.dash === d && (d.t >= d.time - 1e-6 || (stop && u.kind !== 'player'))) { s.dash = undefined; d.end(); }
}

/** 强制把单位放到某处（瞬移/传送/换位），玩家用 blink 冲量同步 */
export function place(w: World, u: Unit, x: number, y: number, z: number) {
  const lim = w.terrain.half - 1.5; x = clamp(x, -lim, lim); z = clamp(z, -lim, lim); const dx = x - u.x, dy = y - u.y, dz = z - u.z; uc(u).dash = undefined;
  if (u.kind === 'player') impulse(w, u, 'blink', dx, dy, dz, 0); u.x = x; u.y = y; u.z = z; u.vx = u.vy = u.vz = 0; w.reindex(u);
}
/** 挪到 to 是否踏空；踏空则收在来路上最后一处实地 */
export function firm(w: World, from: Pt, to: Pt): Pt { if (Number.isFinite(floorAt(w, to.x, to.z, to.y + 1))) return to; const { k } = ashore(w.terrain, w.cols, from.x, from.z, from.y, to.x - from.x, to.z - from.z, true), x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k, f = floorAt(w, x, z, from.y + 6); return Number.isFinite(f) ? { x, y: f, z } : from; }
/** 沿方向瞬移：不穿墙，落点不在虚空/过高处；返回实际落点 */
export function blink(w: World, u: Unit, rot: number, dist: number): { x: number; y: number; z: number } {
  const dx = Math.sin(rot), dz = Math.cos(rot), max = Math.max(0, clip(w, { x: u.x, y: u.y + 1.1, z: u.z }, dx, 0.15, dz, clamp(dist, 0, 60), u.team) - 0.4); let best: [number, number, number] | undefined;
  for (let l = max; l >= 0.5; l -= 0.75) { const o = pushOut(w.cols, u.x + dx * l, u.z + dz * l, u.y + 0.3, Math.min(u.radius, 0.6), 1.6), f = floorAt(w, o.x, o.z, u.y + 6); if (Number.isFinite(f) && f - u.y < 7) { best = [o.x, f, o.z]; break; } }
  if (best) place(w, u, best[0], best[1], best[2]); return { x: u.x, y: u.y, z: u.z };
}
/** 腾空：up=高度 forward=前冲距离 glide=滑翔秒数（会滑翔的随它飞出去，落点由玩家自己拿捏） */
export function launch(w: World, u: Unit, up: number, rot: number, forward = 0, glide = 0) {
  if (u.hp <= 0) return; up = clamp(up, 0, 40); const g = GRAV * (w.def.gravity ?? 1), v = Math.sqrt(2 * g * up), t = Math.max(0.2, 2 * v / g), f = clamp(forward, -40, 40) / t;
  if (glide > 0) applyStatus(w, u, { id: 'feather', dur: glide });
  if (u.kind === 'player') { const { k, gap } = glide > 0 ? { k: 1, gap: true } : ashore(w.terrain, w.cols, u.x, u.z, u.y, Math.sin(rot) * f * t, Math.cos(rot) * f * t, true); impulse(w, u, 'launch', Math.sin(rot) * f * k, v, Math.cos(rot) * f * k, t, glide || undefined, gap); u.impulseUntil = Math.max(u.impulseUntil, w.time + t + glide); return; }
  if (u.kind === 'summon' && u.form === 'totem') return; u.vy = Math.max(u.vy, v); if (forward) { const s = (1 - Math.exp(-1.2 * t)) / 1.2; u.vx = Math.sin(rot) * forward / s; u.vz = Math.cos(rot) * forward / s; }
}
/** 每 0.25s 采样位置与生命，保留 12 秒（时光回溯用）；悬在虚空上方的不记，回溯总落在实地 */
export function sampleTrail(w: World, u: Unit) {
  const s = uc(u); if (w.time < s.sampleAt) return; s.sampleAt = w.time + 0.25; if (w.isVoid(u.x, u.z) && !Number.isFinite(floorAt(w, u.x, u.z, u.y))) return; const l = (u.trail ??= []), z = l[l.length - 1]; if (z && Math.hypot(z.x - u.x, z.z - u.z) > 40) l.length = 0;   // 传送、归乡之后不可回溯到远方
  l.push({ t: w.time, x: u.x, y: u.y, z: u.z, hp: u.hp }); while (l.length && l[0].t < w.time - 12) l.shift(); if (l.length > 60) l.splice(0, l.length - 60);
}
export const clearMotion = (w: World, u: Unit) => { uc(u).dash = undefined; const c = cs(w); c.delays = c.delays.filter(d => d.owner !== u); };
