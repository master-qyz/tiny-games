/** 掉落物：落点、合堆、磁吸拾取、上限与过期 */
import type { ItemStack, WorldFx } from '../../../shared/types';
import type { DropEnt, PlayerEnt, Unit } from '../../ents';
import type { World } from '../../world';
import { getItem } from '../../../shared/data';
import { pushOut } from '../../../shared/physics';
import { gameOf, svc } from '../../services';
import { onGroundFx, onInteract, onWorldHit } from '../../registry';
import { bagDirty, bagOf, fits, precious, put, sameStack } from './bag';
import { catchDrop, drawDrop } from '../array';
import { absorb } from './kit';
import { alive, every, playerOf } from './priv';

export const PICK_R = 2.2, OWN_TIME = 15, DROP_LIFE = 300, MAX_DROPS = 400, FLY = 15, LEASH = 60;
const setOf = (w: World): Set<DropEnt> => w.state.drops ??= new Set<DropEnt>();
/** 关键之物（界核、路引）落地不会消散，也不因掉落物过多被挤掉 */
const lifeOf = (w: World, id: string) => precious(id) ? undefined : w.time + DROP_LIFE;
const free = (w: World, d: DropEnt, p: PlayerEnt) => !d.owner || d.owner === p.pid || w.time > (d.ownUntil ?? 0);
/** 可落脚处：避开碰撞体，水面漂浮；落入虚空返回 null */
function rest(w: World, x: number, y: number, z: number): [number, number, number] | null {
  const q = pushOut(w.cols, x, z, y, 0.25, 0.4), g = w.ground(q.x, q.z, y + 0.5), t = w.terrain;
  if (t.void !== null && g <= t.void + 0.5) return null;
  return [q.x, t.water !== null && g < t.water ? t.water : g, q.z];
}
/** 掉进虚空的：送回主人（或最近玩家）上一处落脚地 */
const ashoreOf = (w: World, x: number, z: number, keeper?: PlayerEnt): [number, number, number] | null => { const p = keeper ?? [...w.players.values()].sort((m, k) => Math.hypot(m.x - x, m.z - z) - Math.hypot(k.x - x, k.z - z))[0]; return p ? [p.safePos[0], p.safePos[1], p.safePos[2]] : null; };
export function spawnDrop(w: World, x: number, y: number, z: number, s: ItemStack, owner?: string, from?: string): DropEnt | null {
  const n = Math.floor(s?.n ?? 0); if (!(n > 0) || !Number.isFinite(x + z)) return null; if (!Number.isFinite(y)) y = w.terrain.height(x, z);
  const keeper = owner ? [...w.players.values()].find(p => p.pid === owner) : undefined;
  if (!getItem(s.id)) { if (s.id === 'jade') { const p = keeper ?? [...w.players.values()].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (p) svc.addJade(p, n); } return null; }
  let same: DropEnt | undefined; if (!from) w.each(x, z, 1.8, e => { if (!same && e.kind === 'drop' && !e.magnet && !e.from && e.owner === owner && sameStack(e.stack, s.id, s.q) && Math.abs(e.y - y) < 3) same = e; });
  if (same) { same.stack.n += n; same.expire = lifeOf(w, s.id); same.ownUntil = w.time + OWN_TIME; w.touch(same); return same; }
  const a = w.rng.next() * Math.PI * 2, r = 0.3 + w.rng.next() * 0.8; let at = rest(w, x + Math.sin(a) * r, y, z + Math.cos(a) * r) ?? rest(w, x, y, z);
  at ??= ashoreOf(w, x, z, keeper); if (!at) return null;
  const set = setOf(w); if (set.size >= MAX_DROPS) for (const old of set) if (!precious(old.stack.id)) { set.delete(old); w.remove(old); break; }
  const d = w.add<DropEnt>({ kind: 'drop', x: at[0], y: at[1], z: at[2], rot: 0, radius: 0.3, height: 0.3, stack: s.q ? { id: s.id, n, q: s.q } : { id: s.id, n }, owner, ownUntil: w.time + OWN_TIME, vx: 0, vz: 0, expire: lifeOf(w, s.id) });
  if (from) d.from = from; set.add(d); return d;
}
/** 收入背包；放不下则留在原地 */
function collect(w: World, p: PlayerEnt, d: DropEnt) {
  const { id, n, q } = d.stack; let left: number;
  if (d.from && absorb(p, id, n)) { left = 0; gameOf(p).send(p, { m: 'loot', items: [{ id, n }] }); }
  else if (d.from) { const bag = bagOf(p); left = put(bag, id, n, q); if (left < n) { bagDirty(p, bag); gameOf(p).send(p, { m: 'loot', items: [{ id, n: n - left, q }] }); } }   // 玩家丢出的物品不计入「获得」，防刷任务
  else left = svc.give(p, id, n, q);
  if (left < n) w.fx({ f: 'sfx', s: 'pickup', x: d.x, y: d.y, z: d.z });
  if (left <= 0) { d.dead = true; return; }
  d.magnet = undefined; d.stack.n = left; w.touch(d);
}
export function tickDrops(w: World, dt: number) {
  const set = setOf(w), scan = Math.round(w.time * 20) % 3 === 0;
  if (scan) for (const p of w.players.values()) if (alive(p) && p.conn) w.each(p.x, p.z, PICK_R, e => {
    if (e.kind !== 'drop' || e.magnet || e.from === p.pid || Math.abs(e.y - p.y) > 3 || !free(w, e, p)) return;
    if (fits(p, e.stack.id, e.stack.q) > 0) e.magnet = p.id; else if (every(p, 'full', 6)) svc.toast(p, p.realm ? '灵囊已满' : '背包已满', 'bad');
  });
  for (const d of set) {
    if (d.dead || !w.ents.has(d.id)) { set.delete(d); continue; }
    if (d.from && scan) { const o = [...w.players.values()].find(p => p.pid === d.from); if (!o || Math.hypot(o.x - d.x, o.z - d.z) > 3.5) { if (d.magnet === undefined) d.from = '·'; } }
    if (d.magnet === undefined) continue;
    const t = w.unit(d.magnet), dx = t ? t.x - d.x : 0, dz = t ? t.z - d.z : 0, dist = Math.hypot(dx, dz);
    if (!t || t.hp <= 0 || dist > LEASH || (t.kind === 'player' && !fits(t, d.stack.id, d.stack.q))) { d.magnet = undefined; const at = rest(w, d.x, d.y, d.z) ?? ashoreOf(w, d.x, d.z, t?.kind === 'player' ? t : undefined); if (at) [d.x, d.y, d.z] = at; w.reindex(d); w.touch(d); continue; }
    if (dist < 0.9) { if (w.game.opts.attach && catchDrop(w, d)) continue; if (t.kind === 'player') collect(w, t, d); else { d.magnet = undefined; w.touch(d); } continue; }
    const { x, z } = d, k = Math.min(1, FLY * dt / dist); d.x += dx * k; d.z += dz * k; d.y += (t.y + 0.8 - d.y) * k; w.reindex(d); if (w.game.opts.attach && catchDrop(w, d, undefined, x, z)) continue; if (w.game.tickN % 2 === 0) w.touch(d);
  }
}
/** 气流：把掉落物吹向施法者 */
const blow = (w: World, src: Unit | null, d: DropEnt) => { const p = playerOf(w, src); if (!p || !alive(p) || d.magnet !== undefined || !free(w, d, p) || Math.hypot(d.x - p.x, d.z - p.z) > LEASH || !fits(p, d.stack.id, d.stack.q)) return false; d.magnet = p.id; if (d.from === p.pid) d.from = '·'; return true; };
onWorldHit('drop', (w, src, e: DropEnt, fx, ctx) => {
  if (!(fx.gust! > 0)) return false;
  if (!ctx?.array) return blow(w, src, e);
  drawDrop(w, e, ctx.array, ctx.mul); return true;
});
onGroundFx((w: World, src: Unit | null, x: number, z: number, r: number, fx: WorldFx) => { if ((fx.gust ?? 0) > 0 && src) w.each(x, z, r, e => { if (e.kind === 'drop') blow(w, src, e); }); });
onInteract('drop', (w, p, e: DropEnt) => { if (free(w, e, p)) collect(w, p, e); else svc.toast(p, '这件物品暂时属于别人', 'bad'); });
Object.assign(svc, { spawnDrop });
