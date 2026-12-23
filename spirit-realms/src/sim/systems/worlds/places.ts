/** 兴趣点落成：天然星门/祭坛/裂门、NPC、元素机关、宝箱（全房间共享一次） */
import type { ItemStack } from '../../../shared/types';
import type { ChestEnt, NpcEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import type { Poi } from '../../../shared/terrain';
import { getBuilding, getContainer, getNode, getNpc } from '../../../shared/data';
import { svc } from '../../services';
import { alive, bump } from '../progress/priv';
import { addBld } from '../home/structure';

export const LOCK_SLOT = 10000;
const NATURAL: Partial<Record<Poi['kind'], string>> = { gate: 'stargate', altar: 'altar', rift: 'riftgate' };
interface PlaceState { opened: Set<string> }
const st = (w: World): PlaceState => (w.state.places ??= { opened: new Set() });
/** 主世界的等效阶位 1~5（掉落用） */
export const worldTier = (w: World) => w.tier || Math.max(1, Math.min(5, 1 + Math.floor((w.def.lv[0] - 1) / 10)));

export function populate(w: World) {
  const spawn = w.terrain.pois.find(p => p.kind === 'spawn') ?? { x: 0, z: 0 }; let chests = 0, locks = 0;
  for (const p of w.terrain.pois) {
    const nat = NATURAL[p.kind], d = nat ? getBuilding(nat) : undefined;
    if (d) { addBld(w, d, { x: p.x, y: w.terrain.height(p.x, p.z), z: p.z, rot: (Math.round(Math.atan2(spawn.x - p.x, spawn.z - p.z) / (Math.PI / 2)) & 3) as 0 | 1 | 2 | 3 }, { owner: '', data: { world: true } }); continue; }
    if (p.kind === 'npc' && p.id && getNpc(p.id)) w.add<NpcEnt>({ kind: 'npc', def: p.id, x: p.x, y: w.ground(p.x, p.z, w.terrain.height(p.x, p.z) + 1), z: p.z, rot: Number(p.data?.rot ?? 0), radius: 0.45, height: 1.7 });
    else if (p.kind === 'lock' && p.id) { if (getNode(p.id)) svc.spawnNode(w, p.id, p.x, p.z, { slot: LOCK_SLOT + locks }); locks++; }
    else if (p.kind === 'chest') { const poi = `c${chests++}`; w.add<ChestEnt>({ kind: 'chest', def: getContainer(p.id ?? '') ? p.id! : 'chest_wild', x: p.x, y: w.ground(p.x, p.z, w.terrain.height(p.x, p.z) + 1), z: p.z, rot: w.rng.range(-3.14, 3.14), radius: 0.6, height: 0.9, opened: false, items: [], searched: 0, poi }); }
  }
}
/** 战利品撒在箱前，无主，人人可拾 */
export function spill(w: World, e: { x: number; y: number; z: number; rot: number }, items: (ItemStack | null)[]) {
  const l = items.filter((s): s is ItemStack => !!s && s.n > 0); l.forEach((s, i) => { const a = e.rot + (i - (l.length - 1) / 2) * 0.55, r = 1.3 + (i % 2) * 0.5; svc.spawnDrop(w, e.x + Math.sin(a) * r, e.y + 0.6, e.z + Math.cos(a) * r, s); });
}
export function openChest(w: World, p: PlayerEnt, c: ChestEnt) {
  if (!alive(p) || c.dead) return; if (c.opened) return svc.toast(p, '宝箱已空', 'info'); const d = getContainer(c.def), preset = c.items.some(Boolean);
  if (!preset && d) { const n = w.rng.int(d.rolls[0], d.rolls[1]) + Math.floor((w.players.size - 1) / 2), t = worldTier(w); for (let i = 0; i < n; i++) c.items.push(svc.rollLoot(w, t, d.bias, p)); }
  spill(w, c, c.items); c.items = []; c.opened = true; if (c.poi) st(w).opened.add(c.poi); else c.expire = Math.min(c.expire ?? Infinity, w.time + 30);
  const jade = Math.round((8 + w.def.lv[0] * 3) * (1 + (d?.bias ?? 0))); for (const o of w.players.values()) if (alive(o) && Math.hypot(o.x - c.x, o.z - c.z) < 40) { svc.addJade(o, jade); svc.addXp(o, 12 + w.def.lv[0] * 5); }
  bump(p, 'chests'); w.touch(c); w.fx({ f: 'sfx', s: 'chest', x: c.x, y: c.y, z: c.z }); w.fx({ f: 'magic', s: 'unlock', x: c.x, y: c.y + 0.8, z: c.z, el: 'light' }); svc.toast(p, `开启「${d?.name ?? '宝箱'}」　灵玉 +${jade}`, 'good');
}
export const savePlaces = (w: World) => ({ open: [...st(w).opened] });
export function loadPlaces(w: World, open: unknown) { if (!Array.isArray(open)) return; for (const k of open) if (typeof k === 'string') st(w).opened.add(k); for (const e of w.ents.values()) if (e.kind === 'chest' && e.poi && st(w).opened.has(e.poi)) { e.opened = true; w.touch(e); } }
Object.assign(svc, { openChest });
