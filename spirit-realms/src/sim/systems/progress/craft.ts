/** 手工制作与转交工坊 */
import type { BldEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import type { RecipeDef } from '../../../shared/types';
import { getItem, getRecipe, getTech, mustItem } from '../../../shared/data';
import { hasTool, toolOf } from '../../../shared/kit';
import { gameOf, svc } from '../../services';
import { alive, bump, near } from './priv';
import { uint } from './bag';

const STATION = { workbench: '工作台', furnace: '熔炉', cookpot: '灶台', alchemy: '丹炉', loom: '织机', forge: '锻造台', assembler: '装配台', research: '研究台' } as Record<string, string>;
export const techOk = (p: PlayerEnt, tech?: string) => !tech || gameOf(p).save.tech.includes(tech);
export const craftXp = (r: RecipeDef, n: number) => n * (2 + (getItem(r.out.id)?.rarity ?? 1) * 2);
const isStation = (e: unknown, kind: string): e is BldEnt => { const b = e as BldEnt | undefined; return !!b && !b.dead && b.kind === 'bld' && b.def.func.t === 'station' && b.def.func.kind === kind; };

export function craft(w: World, p: PlayerEnt, c: { recipe: string; n: number; station?: number }): boolean {
  const r = getRecipe(c.recipe), no = (t: string) => { svc.toast(p, t, 'bad'); return false; };
  if (!r || !uint(c.n, 99) || !alive(p)) return false;
  if (!techOk(p, r.tech)) return no(`需要先研究科技「${getTech(r.tech!)?.name ?? r.tech}」`);
  const tool = !!toolOf(r.out.id); if (tool && hasTool(p.save.kit, r.out.id)) return no(`已拥有${mustItem(r.out.id).name}，不必再做`); if (tool) c = { ...c, n: 1 };   // 工具做一次就够
  if (r.station !== 'hand') {
    let e = c.station === undefined || c.station === null ? undefined : w.get(c.station);
    if (!e) { let d = 7; w.each(p.x, p.z, 7, (b, k) => { if (k < d && isStation(b, r.station)) { e = b; d = k; } }); }   // 未指定设施：取最近的同类工坊
    if (!isStation(e, r.station)) return no(`需要在${STATION[r.station] ?? r.station}制作`);
    if (!near(p, e)) return no('距离太远');
    return svc.enqueueCraft(w, p, e.id, r.id, c.n);
  }
  if (!svc.takeNear(p, r.in, c.n)) return no('材料不足');
  const n = r.out.n * c.n; svc.giveOrDrop(p, r.out.id, n);
  bump(p, 'crafted', n); svc.addXp(p, craftXp(r, c.n)); w.fx({ f: 'magic', s: 'build', x: p.x, y: p.y + 1, z: p.z });
  gameOf(p).bus.emit('craft', { p, recipe: r.id, item: mustItem(r.out.id).id, n }); return true;
}
