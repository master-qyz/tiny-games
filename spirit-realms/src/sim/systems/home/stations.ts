/** 工坊：队列、速度（热量/匠作/超频/供电/制作属性）、领取与取消；供电网 */
import type { ItemStack, Rarity, RecipeDef, StationKind } from '../../../shared/types';
import type { BldEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { CROPS, getItem, getRecipe, getTech } from '../../../shared/data';
import { toolOf } from '../../../shared/kit';
import { svc } from '../../services';
import { onInteract } from '../../registry';
import { bump } from '../progress/priv';
import { craftXp } from '../progress/craft';
import { bagOf } from '../progress/bag';
import { bldHooks, chestsNear, fieldAt, home, isBld, magic, openUi, ownerOf, pile, reach, running, spill, stackOf } from './common';

export interface Job { r: string; n: number; left: number; total: number; p: string; q?: number }
const MAX_JOBS = 8, OUT_CAP = 24, HOT = new Set<StationKind>(['furnace', 'cookpot', 'forge', 'alchemy']);
export const kindOf = (e: BldEnt): StationKind | undefined => e.def.func.t === 'station' ? e.def.func.kind : undefined;
const jobs = (e: BldEnt): Job[] => e.data.queue ??= [];
const outs = (e: BldEnt): ItemStack[] => e.data.out ??= [];
/** 超频倍率 */
export const boostOf = (e: BldEnt): number => e.data._boost?.left > 0 ? e.data._boost.mul : 1;

export function speedOf(w: World, e: BldEnt): number {
  const f = e.def.func; if (f.t !== 'station') return 0; if (!running(e)) return 0; const hot = HOT.has(f.kind), first = jobs(e)[0];
  let m = 1 + 0.25 * fieldAt(w, 'craft', e.x, e.z); if (hot) m += (e.data._hot > 0 ? 1 : 0) + 0.2 * fieldAt(w, 'heat', e.x, e.z); else m += 0.1 * fieldAt(w, 'cool', e.x, e.z);
  const p = first ? ownerOf(w.game, first.p) : undefined;
  return Math.round(f.speed * m * boostOf(e) * (1 + Math.max(-0.5, p?.stats.mods.craft ?? 0)) * 100) / 100;
}
/** 料理品质：按实际会消耗的食材（低品质优先）取平均，仅统计可带品质的农产 */
let cropOut: Set<string> | undefined;
function mealQuality(w: World, p: PlayerEnt, r: RecipeDef, n: number): number {
  cropOut ??= new Set(CROPS.map(c => c.out.id)); let sum = 0, cnt = 0;
  for (const i of r.in) {
    if (!cropOut.has(i.id)) continue; let need = i.n * n;
    for (const bag of [bagOf(p), ...chestsNear(w, p.x, p.z).map(e => e.data._items as (ItemStack | null)[])]) for (const s of bag.filter(k => k?.id === i.id).sort((a, b) => (a!.q ?? 1) - (b!.q ?? 1))) { const k = Math.min(need, s!.n); sum += (s!.q ?? 1) * k; cnt += k; need -= k; if (need <= 0) break; }
  }
  return cnt ? Math.min(5, Math.floor(sum / cnt + 0.3)) : 1;
}
function enqueueCraft(w: World, p: PlayerEnt, id: number, rid: string, n: number): boolean {
  const e = w.get(id), r = getRecipe(rid), no = (t: string) => { svc.toast(p, t, 'bad'); return false; };
  if (!isBld(e) || !r || r.station === 'hand' || !Number.isInteger(n) || n < 1 || n > 99 || kindOf(e) !== r.station || !reach(p, e)) return false;
  if (r.tech && !w.game.save.tech.includes(r.tech)) return no(`需要先研究科技「${getTech(r.tech)?.name ?? r.tech}」`);
  const q = jobs(e); if (q.length >= MAX_JOBS) return no('制作队列已满'); if (toolOf(r.out.id) && q.some(j => j.p === p.pid && j.r === rid)) return no('这件工具已经在打造了');
  const quality = r.station === 'cookpot' ? mealQuality(w, p, r, n) : 1; if (!svc.takeNear(p, r.in, n)) return no('材料不足');
  const last = q[q.length - 1]; if (last && last.r === rid && last.p === p.pid && (last.q ?? 1) === quality) last.n += n; else q.push({ r: rid, n, left: r.time, total: r.time, p: p.pid, ...(quality > 1 ? { q: quality } : {}) });
  e.data.speed = speedOf(w, e); w.touch(e); if ((e.def.power ?? 0) > 0 && !e.data.on) svc.toast(p, '设施尚未通电：用雷系灵兽发电，或以雷系幻技充能', 'info'); return true;
}
/** 推进工坊 dt 秒（可跨越多件成品） */
export function tickStation(w: World, e: BldEnt, dt: number) {
  const d = e.data, q = jobs(e); if (d._hot > 0) { d._hot = Math.max(0, d._hot - dt); const h = Math.ceil(d._hot / 5) * 5; if (h !== (d.hot ?? 0)) { if (h) d.hot = h; else delete d.hot; w.touch(e); } }
  const sp = speedOf(w, e); if (sp !== d.speed) { d.speed = sp; w.touch(e); } let t = dt * sp, done = false;
  while (q.length && t > 0) {
    const j = q[0], r = getRecipe(j.r); if (!r) { q.shift(); done = true; continue; }
    const use = Math.min(t, j.left); j.left -= use; t -= use; if (j.left > 1e-6) break;
    const quality = j.q ?? 1, fresh = r.station === 'cookpot' && getItem(r.out.id)?.cat === 'food' && w.rng.chance(Math.min(0.6, 0.2 * fieldAt(w, 'cool', e.x, e.z))) ? 1 : 0;   // 冷藏保鲜：料理有机会再升一品
    const free = pile(outs(e).map(s => ({ ...s })), r.out.id, r.out.n, Math.min(5, quality + fresh), OUT_CAP); if (free > 0) { j.left = 0; break; }   // 产物槽已满，等待领取
    if (!toolOf(r.out.id)) pile(outs(e), r.out.id, r.out.n, Math.min(5, quality + fresh), OUT_CAP); owe(e, j.p, j.r); done = true;
    if (--j.n <= 0) q.shift(); else j.left = j.total;
  }
  if (done) { w.touch(e); d._sync = 0; } else if (q.length && (d._sync = (d._sync ?? 0) + dt) >= 5) { d._sync = 0; w.touch(e); }
}
/** 成品记在下单者名下；离线完成的在其上线后补发制作事件与经验。工具不进成品槽，打好就直接到下单者身上 */
function owe(e: BldEnt, pid: string, rid: string) { const l: [string, string, number][] = e.data._owed ??= [], o = l.find(k => k[0] === pid && k[1] === rid); if (o) o[2]++; else l.push([pid, rid, 1]); }
export function settleOwed(w: World, e: BldEnt) {
  const l: [string, string, number][] | undefined = e.data._owed; if (!l?.length) return;
  e.data._owed = l.filter(([pid, rid, n]) => { const p = ownerOf(w.game, pid), r = getRecipe(rid); if (!r) return false; if (!p) return true; if (toolOf(r.out.id)) svc.give(p, r.out.id, n); bump(p, 'crafted', r.out.n * n); svc.addXp(p, craftXp(r, n)); w.game.bus.emit('craft', { p, recipe: r.id, item: r.out.id, n: r.out.n * n }); return false; });
}
const refundOf = (j: Job): ItemStack[] => getRecipe(j.r)?.in.map(i => stackOf(i.id, i.n * j.n)) ?? [];
/** 把 out 列表交给玩家，放不下的留在原处 */
export function collectOut(w: World, p: PlayerEnt, e: BldEnt, at?: number): number {
  const l = outs(e); let got = 0; for (let i = l.length - 1; i >= 0; i--) { if (at !== undefined && at !== i) continue; const s = l[i], left = svc.give(p, s.id, s.n, s.q as Rarity | undefined); got += s.n - left; if (left <= 0) l.splice(i, 1); else s.n = left; }
  if (got) w.touch(e); return got;
}
onInteract('bld:station', (w, p, e: BldEnt, act, arg) => {
  if (!reach(p, e)) return;
  if (act === 'collect') { if (!collectOut(w, p, e, typeof arg === 'number' ? arg : undefined) && !outs(e).length) svc.toast(p, '还没有可领取的成品'); return; }
  if (act === 'cancel') { const q = jobs(e), i = Number(arg); const j = Number.isInteger(i) ? q[i] : undefined; if (!j) return; if (j.p !== p.pid && ownerOf(w.game, j.p)) return svc.toast(p, '只能取消自己的订单', 'bad'); q.splice(i, 1); for (const s of refundOf(j)) svc.giveOrDrop(p, s.id, s.n); e.data.speed = speedOf(w, e); w.touch(e); return; }
  openUi(w, p, e, kindOf(e) === 'research' ? 'research' : 'station', { kind: kindOf(e) });
});
bldHooks.set('station', {
  init(w, e) { jobs(e); outs(e); e.data.speed = speedOf(w, e); },
  gone(w, e) { settleOwed(w, e); spill(w, e, [...outs(e), ...jobs(e).flatMap(refundOf), ...((e.data._owed ?? []) as [string, string, number][]).flatMap(([, id, n]) => { const o = getRecipe(id)?.out.id; return o && toolOf(o) ? stackOf(o, n) : []; })]); e.data._owed = []; e.data.queue = []; e.data.out = []; },
});
Object.assign(svc, {
  enqueueCraft,
  /** 超频：mul 为速度倍率（小于 1 视作增量） */
  facilityBoost(w: World, x: number, z: number, r: number, mul: number, dur: number) {
    if (!(dur > 0) || !(mul > 0)) return; const m = Math.min(4, mul < 1 ? 1 + mul : mul);
    for (const e of home(w).all) { const t = e.def.func.t; if ((t !== 'station' && t !== 'pillar' && t !== 'ranch' && t !== 'nest' && !e.def.power) || Math.hypot(e.x - x, e.z - z) > r + e.radius) continue; const b = e.data._boost; e.data._boost = b?.left > 0 ? { mul: Math.max(b.mul, m), left: Math.max(b.left, dur) } : { mul: m, left: dur }; magic(w, 'upgrade', e, e.height); }
  },
});
export const canHeat = (e: BldEnt) => { const k = kindOf(e); return !!k && HOT.has(k); };

// ───── 供电网 ─────
export interface Gen { x: number; z: number; r: number; cap: number }
const GEN_R = 16;
/** 每秒结算：灵枢柱与发电建筑把容量分给半径内的用电设施；雷系充能可临时独立供电 */
export function solvePower(w: World, dt: number, gens: Gen[]) {
  const h = home(w); if (!h.powered.size) return; const g = gens.map(k => ({ ...k }));
  for (const e of h.powered) if (e.def.power! < 0 && !e.dead) { if (e.data._gust > 0) e.data._gust -= dt; g.push({ x: e.x, z: e.z, r: GEN_R, cap: -e.def.power! * boostOf(e) * (e.data._gust > 0 ? 2 : 1) }); }
  for (const e of h.powered) {
    if (!(e.def.power! > 0) || e.dead) continue; let need = e.def.power!, on = false;
    if (e.data._charge > 0) { e.data._charge = Math.max(0, e.data._charge - dt); on = true; }
    else { const use = g.filter(k => k.cap > 0 && Math.hypot(k.x - e.x, k.z - e.z) <= k.r + e.radius), sum = use.reduce((n, k) => n + k.cap, 0); if (sum >= need - 1e-6) { on = true; for (const k of use) { const v = Math.min(need, k.cap); k.cap -= v; need -= v; } } }
    if (!!e.data.on !== on) { e.data.on = on; w.touch(e); w.fx({ f: 'sfx', s: on ? 'power_on' : 'power_off', x: e.x, y: e.y, z: e.z }); }
  }
}
export const tickBoost = (e: BldEnt, dt: number) => { const b = e.data._boost; if (b && (b.left -= dt) <= 0) delete e.data._boost; };
