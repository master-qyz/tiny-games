import { uc } from './combat/state';
import { gaugeView } from './combat/ultimate';
/** 实体 -> 网络视图 */
import type { EntView } from '../shared/protocol';
import type { Element, Wear } from '../shared/types';
import { getSpecies } from '../shared/data';
import type { Ent, Unit } from './ents';
const r2 = (v: number) => Math.round(v * 100) / 100;
const unitBase = (u: Unit): EntView => ({
  id: u.id, k: u.kind, x: r2(u.x), y: r2(u.y), z: r2(u.z), rot: r2(u.rot), name: u.name, lv: u.lv, hp: Math.ceil(u.hp), maxHp: Math.ceil(u.stats.maxHp), faction: u.faction, team: u.team,
  st: u.statuses.length ? u.statuses.map(s => [s.id, s.stack]) : undefined, au: auras(u), shield: u.shield > 0 ? Math.ceil(u.shield) : undefined, mood: u.mood as EntView['mood'],
});
const auras = (u: Unit): Element[] | undefined => { const o = (Object.keys(u.gauges) as Element[]).filter(e => (u.gauges[e] ?? 0) > 0.05); return o.length ? o : undefined; };
/** 生命比例两位小数；只要没倒就不为 0（客户端以 0 判定已毁/采尽） */
const ratio = (hp: number, max: number) => hp > 0 ? Math.max(0.01, Math.round(hp / max * 100) / 100) : 0;
/** 别人看得见的装备：照捏脸来的人只露兵器 */
export const wornView = (w: Wear | undefined): Wear => !w ? {} : w.plain ? { hand: w.hand, plain: true } : { ...w };
export function viewOf(e: Ent): EntView {
  const v = baseView(e);
  if (e.wet) v.wet = e.wet;
  if (e.carried !== undefined) v.carried = e.carried;
  return v;
}
function baseView(e: Ent): EntView {
  switch (e.kind) {
    case 'player': {
      const bs = e.save.beasts, lo = e.save.presets[e.save.preset] ?? {}, sp = (s: keyof typeof lo) => bs.find(b => b.uid === lo[s])?.sp, shiny = (['weapon', 'armor', 'wing', 'relic'] as const).filter(s => bs.find(b => b.uid === lo[s])?.shiny).map(s => s === 'wing' ? 'y' : s[0]).join('');   // 异色标记：w 兵 a 甲 y 翼 r 器
      const { wing, armor } = uc(e);
      return { ...unitBase(e), stance: (+!!wing | +!!armor << 1) || undefined, look: e.save.look, gear: { weapon: sp('weapon'), armor: sp('armor'), wing: sp('wing'), relic: sp('relic'), core: sp('core'), shiny: shiny || undefined, wear: wornView(e.save.wear) }, ult: e.ultOn?.sp, ...(e.ultOn?.style && { ultOn: gaugeView(e) }), ride: e.ride?.sp, rideShiny: e.ride?.shiny || undefined, downed: (e.downed !== undefined && !e.fell) || undefined, hold: e.hold };
    }
    case 'beast': return { ...unitBase(e), sp: e.sp, scale: r2(e.scale), owner: e.owner, boss: e.mode === 'boss' || undefined, phase: e.mode === 'boss' ? e.phase : undefined, shiny: e.shiny || undefined, mut: e.mut, data: { mode: e.mode, tame: e.tame || undefined, uid: e.inst?.uid, rare: e.mode === 'wild' && e.ai.elite || undefined, pity: e.ai.pity || undefined, bond: e.mode !== 'follow' && r2(e.stats.mods.capture ?? 0) || undefined } };
    case 'raider': return { ...unitBase(e), ...(e.guard && { parts: e.guard.parts.map(q => ({ ...q })), lit: e.guard.lit }), look: e.look, gear: e.gear, ult: e.ultOn?.sp };
    case 'summon': return { ...unitBase(e), def: e.shape, sp: e.sp, scale: r2(e.scale), owner: e.owner, look: e.look, gear: e.gear, el: e.element, data: { form: e.form } };
    case 'node': return { id: e.id, k: 'node', x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: r2(e.rot), def: e.def.id, hpp: ratio(e.hp, e.def.hp), scale: r2(e.scale) };
    case 'drop': return { id: e.id, k: 'drop', x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: 0, item: e.stack.id, n: e.stack.n, q: e.stack.q };
    case 'bld': return { id: e.id, k: 'bld', x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: e.rot, def: e.def.id, hpp: ratio(e.hp, e.def.hp), core: e.core?.inst.sp, ...(e.data.hosts && { hosts: [...e.data.hosts] }), data: publicData(e.data) };
    case 'plot': return { id: e.id, k: 'plot', x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: 0, def: e.crop, ...(e.data?.hosts && { hosts: [...e.data.hosts] }), data: { ...e.data && publicData(e.data), g: Math.round(e.growth * 100) / 100, w: Math.round(e.water * 10) / 10, q: Math.round(e.quality * 10) / 10, bed: e.bld !== undefined || undefined } };
    case 'chest': return { id: e.id, k: 'chest', x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: r2(e.rot), def: e.def, el: e.lock, data: { open: e.opened, sr: e.searched } };
    case 'npc': return { id: e.id, k: 'npc', x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: r2(e.rot), def: e.def };
    default: return { id: e.id, k: e.kind, x: r2(e.x), y: r2(e.y), z: r2(e.z), rot: r2(e.rot), def: e.def, r: e.r, h: e.h, el: e.el, owner: e.owner, data: publicData(e.data) };
  }
}
/** 以 _ 开头的键不同步 */
const publicData = (d: Record<string, any>) => { const o: Record<string, unknown> = {}; let any = false; for (const k in d) if (k[0] !== '_' && k !== 'hosts') { o[k] = d[k]; any = true; } return any ? o : undefined; };
export const speciesName = (sp: string) => getSpecies(sp)?.name ?? sp;
