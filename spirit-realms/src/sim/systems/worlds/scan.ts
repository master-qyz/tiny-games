/** 显现（扫描）与流浪裂隙 */
import type { RealmId } from '../../../shared/types';
import type { ChestEnt, MiscEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { REALMS, getContainer } from '../../../shared/data';
import { svc } from '../../services';
import { alive } from '../progress/priv';
import { footing } from './travel';

const MAX_MARKS = 30, STRAY = { first: 420, every: [600, 1080] as const, life: 240, minLv: 6 };
type Mark = { x: number; y: number; z: number; kind: string; by: string; d: number; w: number };
/** 向 p 及其附近队友标出 r 米内的宝箱、机关、矿晶、强敌、撤离点。kind: chest/lock/ore/enemy/exit */
function reveal(w: World, p: PlayerEnt, r: number, dur: number) {
  if (!(r > 0) || !Number.isFinite(r)) return; r = Math.min(r, 160); const l: Mark[] = [], put = (e: { x: number; y: number; z: number }, kind: string, by: string, d: number, pr: number) => l.push({ x: e.x, y: e.y, z: e.z, kind, by, d, w: d - pr });
  w.each(p.x, p.z, r, (e, d) => {
    if (e.kind === 'chest') { if (!e.opened) put(e, 'chest', getContainer(e.def)?.name ?? '宝箱', d, 60 + 30 * (getContainer(e.def)?.bias ?? 0)); }
    else if (e.kind === 'extract') put(e, 'exit', String(e.data.name ?? '撤离点'), d, 200);
    else if (e.kind === 'node') { if (e.hp <= 0) return; if (e.def.kind === 'lock') put(e, 'lock', e.def.name, d, 80); else if (e.def.kind === 'crystal' || (e.def.kind === 'ore' && d < 45)) put(e, 'ore', e.def.name, d, 0); }
    else if (e.kind === 'raider' || (e.kind === 'beast' && e.hp > 0 && (e.mode === 'boss' || (e.mode === 'wild' && (e.mut || e.shiny || e.ai.elite))))) put(e, 'enemy', e.name, d, 30);
  });
  l.sort((a, b) => a.w - b.w); const t = Math.max(3, Math.min(60, Number.isFinite(dur) ? dur : 10));
  for (const o of w.players.values()) if (o.conn && o.team === p.team && (o === p || Math.hypot(o.x - p.x, o.z - p.z) < 40)) for (const m of l.slice(0, MAX_MARKS)) w.fx({ f: 'mark', x: m.x, y: m.y, z: m.z, kind: m.kind, by: m.by, dur: t }, NaN, NaN, o.id);
}
/** 单独标记一个箱子（天眼词缀） */
export const markChest = (w: World, p: PlayerEnt, c: ChestEnt, dur: number) => w.fx({ f: 'mark', x: c.x, y: c.y, z: c.z, kind: 'chest', by: getContainer(c.def)?.name ?? '容器', dur }, NaN, NaN, p.id);

export interface StrayData { stray: true; realm: RealmId; tier: number; left: number }
/** 流浪裂隙：不时在旅人附近绽开，免符钥进入指定秘境，四分钟后合拢 */
export function spawnStray(w: World, p: PlayerEnt, realm = w.rng.pick(REALMS).id as RealmId, tier = Math.max(1, Math.min(5, 1 + Math.floor((p.save.lv - 6) / 11)))): MiscEnt | null {
  for (let i = 0; i < 24; i++) {
    const a = w.rng.next() * 6.283, d = w.rng.range(18, 42), f = footing(w, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d); if (!f || w.isWater(f.x, f.z) || w.terrain.slope(f.x, f.z) > 0.6) continue; let hut = false; w.each(f.x, f.z, 6, e => { if (e.kind === 'bld') hut = true; }); if (hut) continue;
    const e = w.add<MiscEnt>({ kind: 'portal', def: 'stray', x: f.x, y: f.y, z: f.z, rot: Math.atan2(p.x - f.x, p.z - f.z), radius: 1.2, height: 3, r: 1.4, h: 3, el: 'shadow', data: { stray: true, realm, tier, left: STRAY.life } satisfies StrayData, expire: w.time + STRAY.life });
    w.fx({ f: 'magic', s: 'portal', x: e.x, y: e.y + 1.5, z: e.z, el: 'shadow' }); for (const o of w.players.values()) if (Math.hypot(o.x - e.x, o.z - e.z) < 80) { svc.toast(o, '虚空裂开一道缝隙，有风从里面吹来……', 'epic'); w.fx({ f: 'mark', x: e.x, y: e.y, z: e.z, kind: 'exit', by: '流浪裂隙', dur: 20 }, NaN, NaN, o.id); }
    return e;
  }
  return null;
}
export function tickStray(w: World) {
  if (w.tier || w.game.tickN % 20 !== 11) return; const s = w.state.stray ??= { at: STRAY.first } as { at: number };
  for (const e of w.ents.values()) if (e.kind === 'portal' && e.data.stray) e.data.left = Math.max(0, Math.round((e.expire ?? w.time) - w.time));
  if (w.time < s.at) return; s.at = w.time + w.rng.range(STRAY.every[0], STRAY.every[1]); const l = [...w.players.values()].filter(p => alive(p) && p.save.lv >= STRAY.minLv && w.time - p.lastCombat > 8); if (l.length) spawnStray(w, w.rng.pick(l)); else s.at = w.time + 60;
}
export const strayHere = (w: World, p: PlayerEnt, r = 6): MiscEnt | undefined => { let b: MiscEnt | undefined; w.each(p.x, p.z, r + 1.2, e => { if (e.kind === 'portal' && e.data.stray) b = e; }); return b; };
Object.assign(svc, { reveal });
