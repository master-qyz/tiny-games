/** 建筑实体的创建、拆除、受损、坍塌 */
import type { BuildingDef } from '../../../shared/types';
import type { BldEnt, NodeEnt, PlayerEnt, Unit } from '../../ents';
import type { World } from '../../world';
import { blockerOf, canPlace, footprint, quarterOf, softNode, supported, type Blocker, type BldLike, type BuildEnv, type Placement } from '../../../shared/building';
import { svc } from '../../services';
import { viewOf } from '../../views';
import { bldHooks, fieldAt, home, indexBld, isBld, unindexBld } from './common';

const like = (e: BldEnt): BldLike => ({ id: e.id, def: e.def.id, x: e.x, y: e.y, z: e.z, rot: e.rot });
export const envOf = (w: World): BuildEnv => ({
  terrain: w.terrain, realm: w.tier > 0,
  blds(x, z, r) { const o: BldLike[] = []; w.each(x, z, r, e => { if (e.kind === 'bld') o.push(like(e)); }); return o; },
  blockers(x, z, r) { const o: Blocker[] = []; w.each(x, z, r, e => { if (e.kind === 'bld' || e.kind === 'drop' || e.kind === 'beast' || e.kind === 'summon' || e.kind === 'raider') return; if (e.kind === 'player') { if (e.conn) o.push(blockerOf({ k: 'player', x: e.x, y: e.y, z: e.z })!); return; } const b = blockerOf(viewOf(e)); if (b) o.push(b); }); return o; },
});
export const placeOf = (e: BldEnt): Placement => ({ x: e.x, y: e.y, z: e.z, rot: quarterOf(e.rot) });
/** 实体 id 每次启动会变，uid 用累计时长 + 序号保证跨存档唯一 */
const newUid = (w: World) => `b${Math.round(w.game.save.played * 20).toString(36)}_${w.game.nextId().toString(36)}`;

export function addBld(w: World, d: BuildingDef, p: Placement, o: { owner: string; data?: Record<string, any>; hp?: number }): BldEnt {
  const fresh = !o.data?.uid, e = w.add<BldEnt>({ kind: 'bld', def: d, x: p.x, y: p.y, z: p.z, rot: p.rot * Math.PI / 2, radius: Math.max(d.size[0], d.size[2]) / 2, height: d.size[1], hp: Math.min(d.hp, o.hp ?? d.hp), owner: o.owner, data: { uid: newUid(w), ...o.data } });
  indexBld(w, e); if ((d.power ?? 0) > 0) e.data.on ??= false; bldHooks.get(d.func.t)?.init?.(w, e, fresh); w.touch(e); return e;
}
/** 移除并触发清理钩子（内容物、驻守灵兽等由各自钩子处理） */
export function removeBld(w: World, e: BldEnt, by: PlayerEnt | null) { if (e.dead) return; bldHooks.get(e.def.func.t)?.gone?.(w, e, by); unindexBld(w, e); w.remove(e); }

/** 失去 e 之后会悬空的建筑 */
export function dependents(w: World, e: BldEnt): BldEnt[] {
  const env = envOf(w), o: BldEnt[] = [], r = Math.max(...footprint(e.def, 0)) + 7;
  w.each(e.x, e.z, r, b => { if (b === e || b.kind !== 'bld' || b.data.world || b.y < e.y - 0.1 || Math.abs(b.y - e.y) > 12) return; const p = placeOf(b); if (supported(b.def, p, env) && !supported(b.def, p, env, e.id)) o.push(b); });
  return o;
}
/** 清理占地内的灌木药草（采空后的重生由采集系统避让建筑） */
export function clearGround(w: World, e: BldEnt, p: PlayerEnt | null) {
  const [hx, hz] = footprint(e.def, quarterOf(e.rot)), l: NodeEnt[] = [];
  w.each(e.x, e.z, Math.hypot(hx, hz) + 1, n => { if (n.kind === 'node' && n.hp > 0 && softNode(n.def.id) && n.def.kind !== 'fish' && Math.abs(n.x - e.x) < hx + 0.3 && Math.abs(n.z - e.z) < hz + 0.3 && Math.abs(n.y - e.y) < 3) l.push(n); });
  for (const n of l) svc.worldHit(w, p, n, { reap: 99, chop: 99 });
}

/** 建筑受损；归零则摧毁：散落内容与三成材料，失去支撑的上层随后坍塌 */
export function hurtBld(w: World, e: BldEnt, n: number, _src?: Unit | null) {
  if (!isBld(e) || e.data.world || !(n > 0)) return; const ward = fieldAt(w, 'ward', e.x, e.z);
  e.hp -= n * (1 - Math.min(0.8, ward)); w.fx({ f: 'hitNode', id: e.id }, e.x, e.z); if (e.hp > 0) { w.touch(e); return; }
  const deps = dependents(w, e); w.fx({ f: 'die', id: e.id, x: e.x, y: e.y, z: e.z });
  removeBld(w, e, null); for (const c of e.def.cost) { const k = Math.floor(c.n * 0.3); if (k > 0) svc.spawnDrop(w, e.x, e.y + 0.5, e.z, { id: c.id, n: k }); }
  for (const p of w.players.values()) if (Math.hypot(p.x - e.x, p.z - e.z) < 60) svc.toast(p, `「${e.def.name}」被摧毁了`, 'bad');
  for (const b of deps) home(w).falling.push({ at: w.time + 0.35, id: b.id });
}
export function tickFalling(w: World) { const f = home(w).falling; if (!f.length) return; for (let i = f.length - 1; i >= 0; i--) if (w.time >= f[i].at) { const e = w.get(f[i].id); f.splice(i, 1); if (isBld(e)) hurtBld(w, e, 1e9); } }

/** 吸附后仍需通过的全部占位校验 */
export const checkPlace = (w: World, d: BuildingDef, p: Placement, from?: PlayerEnt) => canPlace(d, p, envOf(w), from);
