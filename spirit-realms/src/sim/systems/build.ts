/** 建造：放置/拆除命令、受损与坍塌、门床告示等日常设施、存档 */
import type { BldEnt, PlayerEnt } from '../ents';
import type { System, World } from '../world';
import { BUILD_REACH, snapBuilding } from '../../shared/building';
import { getBuilding, getItem, getTech } from '../../shared/data';
import { svc } from '../services';
import { onWorldHit } from '../registry';
import { bldHooks, home, isBld, magic, pulse, rescan, slice } from './home/common';
import { addBld, checkPlace, clearGround, dependents, envOf, hurtBld, removeBld, tickFalling } from './home/structure';
import { tickAmenities } from './home/amenities';
export { envTempAt, litAt } from './home/common';
export { hurtBld } from './home/structure';

const MAX_BLD = 1200, REFUND = 0.7;
const say = (p: PlayerEnt, t: string, k: 'bad' | 'good' | 'info' = 'bad') => { svc.toast(p, t, k); return null; };

function build(w: World, p: PlayerEnt, c: { bld: string; x: number; y: number; z: number; rot: number }): BldEnt | null {
  const d = getBuilding(c.bld); if (!d || p.hp <= 0 || p.downed !== undefined || ![c.x, c.y, c.z, c.rot].every(Number.isFinite)) return null;
  if (w.tier > 0 || p.realm) return say(p, '秘境之中无法建造');
  if (d.tech && !w.game.save.tech.includes(d.tech)) return say(p, `需要先研究科技「${getTech(d.tech)?.name ?? d.tech}」`);
  if (Math.hypot(c.x - p.x, c.z - p.z) > BUILD_REACH + 4) return say(p, '距离太远');
  const pl = snapBuilding(d, c.x, c.y, c.z, c.rot, envOf(w)), ok = checkPlace(w, d, pl, p); if (!ok.ok) return say(p, ok.why!);
  const h = home(w); let same = 0; if (d.limit !== undefined) for (const e of h.all) if (e.def.id === d.id && !e.data.world) same++;
  if (d.limit !== undefined && same >= d.limit) return say(p, `「${d.name}」在每个世界最多建造 ${d.limit} 座`);
  if (h.all.size >= MAX_BLD) return say(p, '此界的建筑已达上限');
  if (!svc.takeNear(p, d.cost)) return say(p, '材料不足：' + d.cost.filter(k => svc.countNear(p, k.id) < k.n).map(k => `${getItem(k.id)?.name ?? k.id}×${k.n - svc.countNear(p, k.id)}`).join('、'));
  const e = addBld(w, d, pl, { owner: p.pid }); clearGround(w, e, p);
  magic(w, 'build', e, d.size[1] / 2); w.game.bus.emit('build', { p, bld: d.id, e }); svc.addXp(p, 2 + d.cost.length); return e;
}
function demolish(w: World, p: PlayerEnt, id: number) {
  const e = w.get(id); if (!isBld(e) || p.hp <= 0 || p.downed !== undefined) return;
  if (e.data.world) return void say(p, '上古遗迹无法拆除'); if (w.tier > 0) return;
  if (Math.hypot(e.x - p.x, e.z - p.z) > BUILD_REACH + e.radius || Math.abs(e.y - p.y) > 15) return void say(p, '距离太远');
  const why = bldHooks.get(e.def.func.t)?.block?.(w, e); if (why) return void say(p, why);
  const deps = dependents(w, e); if (deps.length) return void say(p, `「${deps[0].def.name}」还依托着它，请先从上层拆起`);
  removeBld(w, e, p); for (const c of e.def.cost) { const n = Math.round(c.n * REFUND); if (n > 0) svc.giveOrDrop(p, c.id, n); }
  magic(w, 'demolish', e, e.def.size[1] / 2);
}
/** 发怒的野兽会拆挡路的建筑：每 1.5 秒检查一次交战中的野兽 */
function rampage(w: World) {
  if (!home(w).all.size) return;
  for (const u of w.units.values()) {
    if (u.kind !== 'beast' || (u.mode !== 'wild' && u.mode !== 'boss') || u.hp <= 0 || u.mood === 'sleep' || w.time - u.lastCombat > 6 || u.mood === 'flee') continue;
    let best: BldEnt | undefined, bd = u.radius + 1.6; const boss = u.mode === 'boss';
    w.each(u.x, u.z, u.radius + 5, (e, _d) => { if (e.kind !== 'bld' || !e.def.solid || e.data.world || e.y > u.y + 3 || e.y + e.def.size[1] < u.y + 0.7) return; const q = Math.round(e.rot / (Math.PI / 2)) & 1, hx = e.def.size[q ? 2 : 0] / 2, hz = e.def.size[q ? 0 : 2] / 2, d = Math.hypot(Math.max(0, Math.abs(e.x - u.x) - hx), Math.max(0, Math.abs(e.z - u.z) - hz)); if (d < bd) { bd = d; best = e; } });
    if (best) hurtBld(w, best, u.stats.atk * (boss ? 1.6 : 0.6), u);
  }
}
onWorldHit('bld', (w, _s, e: BldEnt, fx) => { if (!(fx.mend! > 0) || e.hp >= e.def.hp) return false; e.hp = Math.min(e.def.hp, e.hp + Math.max(4, e.def.hp * 0.1) * fx.mend!); w.touch(e); if (e.hp >= e.def.hp) magic(w, 'upgrade', e); return true; });

type Saved = { d: string; p: [number, number, number, number]; o: string; h: number; data: Record<string, any> };
export const buildSystem: System = {
  id: 'build',
  register(g) { g.on('build', (p, c, w) => { build(w, p, c); }); g.on('demolish', (p, c, w) => demolish(w, p, c.id)); },
  tick(w, dt) {
    if (w.tier > 0) return; const h = home(w); slice(w); if (w.time >= h.scanAt) { h.scanAt = w.time + 5; rescan(w); }
    tickFalling(w); if (pulse(w, 'rampage', dt, 1.5)) rampage(w); tickAmenities(w, dt);
  },
  save(w) {
    const l: Saved[] = []; for (const e of home(w).all) if (!e.dead && !e.data.world) { const { on: _on, _vis, _sync, ...data } = e.data; l.push({ d: e.def.id, p: [e.x, e.y, e.z, Math.round(e.rot / (Math.PI / 2)) & 3], o: e.owner, h: Math.round(e.hp), data: structuredClone(data) }); }
    return l;
  },
  load(w, l: Saved[]) { for (const s of l.slice(0, MAX_BLD * 2)) { const d = getBuilding(s.d); if (d) addBld(w, d, { x: s.p[0], y: s.p[1], z: s.p[2], rot: s.p[3] as 0 }, { owner: s.o, hp: s.h, data: structuredClone(s.data) }); } },
};
Object.assign(svc, { hurtBuilding: hurtBld });
