/** 牧场桩、食槽、育灵巢 */
import type { BeastInst, BuildFunc, ItemStack } from '../../shared/types';
import type { BeastEnt, BldEnt, PlayerEnt } from '../ents';
import type { System, World } from '../world';
import { getItem, getSpecies, getTrait } from '../../shared/data';
import { MAX_BEASTS } from '../../shared/constants';
import { breedBlock, hatchTime, rollChild } from '../../shared/breeding';
import { svc } from '../services';
import { onInteract, onWorldHit } from '../registry';
import { alive } from './progress/priv';
import { bagDirty, bagOf, pull, sum } from './progress/bag';
import { bldHooks, envTempAt, fieldAt, instOf, isBld, magic, ofType, openUi, ownerOf, pile, pulse, reach, slotsOf, spill, stash } from './home/common';
import { boostOf, collectOut } from './home/stations';

const SHOW = 6, SHOW_DIST = 85, OUT_CAP = 16, HUNGRY = 65;
interface Slot { uid: string; pid: string; t: number }
const roster = (e: BldEnt): Slot[] => e.data._beasts ??= [];
const radiusOf = (e: BldEnt) => (e.def.func as Extract<BuildFunc, { t: 'ranch' }>).radius;
const at = (e: BldEnt) => 'bld:' + e.data.uid;

// ───── 放养与召回 ─────
/** 界面数据：数值取整，仅在有可见变化时同步 */
function publish(w: World, e: BldEnt, force = false) {
  const l = roster(e).flatMap(s => { const b = instOf(w.game, s.pid, s.uid); return b ? [{ uid: b.uid, sp: b.sp, lv: b.lv, mood: Math.round(b.mood / 5) * 5, hunger: Math.round(b.hunger / 5) * 5, prog: Math.round(s.t * 10) / 10, by: w.game.save.players[s.pid]?.name }] : []; });
  const v = JSON.stringify(l.map(({ prog: _p, ...o }) => o)); if (!force && v === e.data._vis) return; e.data._vis = v; e.data.beasts = l; w.touch(e);
}
export function ranchAdd(w: World, p: PlayerEnt, e: BldEnt, b: BeastInst): boolean {
  if (roster(e).length >= slotsOf(e.def)) { svc.toast(p, '牧场已经住满了', 'bad'); return false; }
  roster(e).push({ uid: b.uid, pid: p.pid, t: 0 }); b.at = at(e); publish(w, e, true); showBeasts(w, e); w.game.dirty(p, 'beasts'); return true;
}
/** 召回：uid 省略则召回该玩家全部；pid 省略不限主人 */
export function ranchTake(w: World, e: BldEnt, pid?: string, uid?: string): number {
  const keep: Slot[] = []; let n = 0; for (const s of roster(e)) { if ((pid && s.pid !== pid) || (uid && s.uid !== uid)) { keep.push(s); continue; } n++; hide(w, s.uid); const b = instOf(w.game, s.pid, s.uid); if (b?.at === at(e)) b.at = 'box'; const o = ownerOf(w.game, s.pid); if (o) w.game.dirty(o, 'beasts'); }
  e.data._beasts = keep; if (n) publish(w, e, true); return n;
}
const shown = (w: World): Map<string, number> => w.state.ranchShown ??= new Map();
function hide(w: World, uid: string) { const m = shown(w), u = w.get(m.get(uid)); m.delete(uid); if (u) w.remove(u); }
/** 附近有玩家时才放出实体，每个牧场最多 6 只 */
function showBeasts(w: World, e: BldEnt) {
  const near = [...w.players.values()].some(p => Math.hypot(p.x - e.x, p.z - e.z) < SHOW_DIST), m = shown(w); let n = 0;
  for (const s of roster(e)) {
    const u = w.get<BeastEnt>(m.get(s.uid)), live = !!u && !u.dead, want = near && n < SHOW; if (want) n++; if (!want) { if (live) hide(w, s.uid); continue; } if (live) continue;
    const b = instOf(w.game, s.pid, s.uid); if (!b || !getSpecies(b.sp)) continue; const a = w.rng.next() * 6.28, r = radiusOf(e) * (0.3 + 0.5 * w.rng.next());
    const v = svc.spawnBeast(w, b.sp, b.lv, e.x + Math.sin(a) * r, e.z + Math.cos(a) * r, { mode: 'ranch', inst: b, owner: ownerOf(w.game, s.pid)?.id, shiny: b.shiny, mut: b.mut, home: { x: e.x, z: e.z, r: radiusOf(e) }, faction: 'player', team: 'P' }); if (v) m.set(s.uid, v.id);
  }
}

// ───── 食槽 ─────
/** 让灵兽就近进食一次；返回是否吃到 */
export function feedFrom(w: World, x: number, z: number, r: number, b: BeastInst): boolean {
  const d = getSpecies(b.sp); if (!d || b.hunger >= HUNGRY) return false;
  for (const e of ofType(w, 'trough')) {
    if (Math.hypot(e.x - x, e.z - z) > r + 10) continue; const l = e.data.feed as ItemStack[]; const like = (s: ItemStack) => d.ranch.likes.includes(s.id);
    const s = l.find(like) ?? l.find(k => { const f = getItem(k.id)?.feed; return f && d.ranch.feed.includes(f.tag); }); if (!s) continue;
    b.hunger = Math.min(100, b.hunger + (getItem(s.id)?.feed?.value ?? getItem(s.id)?.food?.hunger ?? 15)); b.mood = Math.min(100, b.mood + (like(s) ? 8 : 3)); if (like(s)) b.bond = Math.min(100, b.bond + 0.5);
    if (--s.n <= 0) l.splice(l.indexOf(s), 1); w.touch(e); return true;
  }
  return false;
}
const edible = (id: string) => !!getItem(id)?.feed;
onInteract('bld:trough', (w, p, e: BldEnt, act, arg) => {
  if (!reach(p, e)) return; const l = e.data.feed as ItemStack[], bag = bagOf(p);
  if (act === 'put' || act === 'putAll') {
    const ids = act === 'put' ? (typeof arg === 'string' && edible(arg) ? [arg] : []) : [...new Set(bag.flatMap(s => s && getItem(s.id)?.cat === 'feed' ? [s.id] : []))]; let moved = 0;
    for (const id of ids) { const n = sum(bag, id), left = pile(l, id, n, 1, slotsOf(e.def)); if (n > left) { pull(bag, id, n - left); moved += n - left; } }
    if (moved) { bagDirty(p, bag); w.touch(e); } else svc.toast(p, ids.length ? '食槽已满' : '背包里没有饲料', 'bad');
  } else if (act === 'take') { const i = Number(arg), s = Number.isInteger(i) ? l[i] : undefined; if (s) { const left = svc.give(p, s.id, s.n, s.q); if (left <= 0) l.splice(i, 1); else s.n = left; w.touch(e); } }
  else openUi(w, p, e, 'trough', { slots: slotsOf(e.def) });
});
bldHooks.set('trough', { init(_w, e) { e.data.feed ??= []; }, gone(w, e) { spill(w, e, e.data.feed); e.data.feed = []; } });

// ───── 产出 ─────
/** 心情/亲密/特性/饱食/牧养柱/超频 综合产出倍率 */
export function ranchRate(w: World, e: BldEnt, b: BeastInst, pid: string): number {
  const work = b.traits.reduce((n, t) => n + (getTrait(t)?.work ?? 0), 0), own = ownerOf(w.game, pid);
  return (0.5 + 0.8 * b.mood / 100) * (1 + b.bond / 200) * (b.hunger <= 0 ? 0.25 : b.hunger < 30 ? 0.6 : 1) * (1 + 0.25 * fieldAt(w, 'ranch', e.x, e.z)) * (1 + Math.max(-0.5, own?.stats.mods.ranch ?? 0)) * (1 + work) * boostOf(e) * ((b.wound ?? 0) > 0 ? 0.3 : 1);
}
export function tickRanch(w: World, e: BldEnt, dt: number) {
  const care = fieldAt(w, 'ranch', e.x, e.z); let made = false;
  for (const s of roster(e)) {
    const b = instOf(w.game, s.pid, s.uid), d = b && getSpecies(b.sp); if (!b || !d || b.at !== at(e)) { s.uid = ''; continue; }
    b.hunger = Math.max(0, b.hunger - dt / 24); for (let i = 0; i < 4 && b.hunger < HUNGRY; i++) if (!feedFrom(w, e.x, e.z, radiusOf(e), b)) break;
    const goal = (b.hunger < 20 ? 25 : 72) + 8 * care; if (Math.abs(goal - b.mood) > 0.01 && !(b.mood > goal && b.hunger >= 20)) b.mood += Math.sign(goal - b.mood) * Math.min(Math.abs(goal - b.mood), dt * (b.hunger < 20 ? 0.03 : 0.015 + 0.02 * care)); b.mood = Math.max(0, Math.min(100, b.mood));
    if (b.mood > 65) b.bond = Math.min(100, b.bond + dt * 0.0015);
    s.t += dt * ranchRate(w, e, b, s.pid) / Math.max(5, d.ranch.every);
    while (s.t >= 1) {
      const n = (1 + (b.lv >= 30 ? 1 : 0) + (w.rng.chance(b.bond / 200) ? 1 : 0)) * (b.shiny ? 2 : 1); let left = pile(e.data.out, d.ranch.product, n, 1, OUT_CAP);
      if (left > 0 && left < n) left = 0; if (left > 0) { s.t = 1; break; } s.t -= 1; made = true; const u = w.get<BeastEnt>(shown(w).get(s.uid)); if (u) magic(w, 'produce', u, u.height);
    }
  }
  if (roster(e).some(s => !s.uid)) { e.data._beasts = roster(e).filter(s => s.uid); publish(w, e, true); }
  // 牧养柱代为收集入箱
  if (care > 0 && e.data.out.length) { const o = e.data.out as ItemStack[]; for (let i = o.length - 1; i >= 0; i--) { const left = stash(w, e.x, e.z, o[i]); if (left !== o[i].n) made = true; if (left <= 0) o.splice(i, 1); else o[i].n = left; } }
  if (made) publish(w, e, true); else publish(w, e);
}
onInteract('bld:ranch', (w, p, e: BldEnt, act, arg) => {
  if (!reach(p, e, 7)) return;
  if (act === 'collect') { if (!collectOut(w, p, e) && !e.data.out.length) svc.toast(p, '还没有新的产物'); return; }
  if (act === 'take') { if (!ranchTake(w, e, p.pid, typeof arg === 'string' ? arg : undefined)) svc.toast(p, '这里没有你的灵兽', 'bad'); return; }
  publish(w, e, true); openUi(w, p, e, 'ranch', { slots: slotsOf(e.def) });
});
bldHooks.set('ranch', {
  init(w, e) { e.data.slots = slotsOf(e.def); e.data.out ??= []; e.data.beasts ??= []; delete e.data._vis; for (const s of roster(e)) { const b = instOf(w.game, s.pid, s.uid); if (b) b.at = at(e); } },
  gone(w, e) { ranchTake(w, e); spill(w, e, e.data.out); e.data.out = []; },
});

// ───── 育灵巢 ─────
interface Egg { inst: BeastInst; pid: string; warned?: boolean }
function breed(w: World, p: PlayerEnt, id: number, ua: string, ub: string) {
  const e = w.get(id), no = (t: string) => svc.toast(p, t, 'bad'); if (!isBld(e) || e.def.func.t !== 'nest' || !reach(p, e)) return; if (e.data._egg) return no('巢中已有一枚灵蛋');
  const a = p.save.beasts.find(b => b.uid === ua), b = p.save.beasts.find(k => k.uid === ub), why = breedBlock(a, b); if (why) return no(why);
  const c = rollChild(w.rng, a!, b!), total = hatchTime(c.sp), inst = svc.newInst(c.sp, 1, { ...c, bond: 25, mood: 80, hunger: 80, hp: 1, at: 'box' });
  for (const k of [a!, b!]) { k.mood = Math.max(0, k.mood - 25); k.hunger = Math.max(0, k.hunger - 30); k.bond = Math.min(100, k.bond + 1); }
  e.data._egg = { inst, pid: p.pid } satisfies Egg; e.data.a = a!.sp; e.data.b = b!.sp; e.data.by = p.name; e.data._left = total; e.data.egg = { sp: c.sp, left: total, total, ...(c.shiny ? { shiny: true } : {}) };
  w.touch(e); magic(w, 'love', e, 1); w.game.dirty(p, 'beasts'); svc.toast(p, `${getSpecies(a!.sp)!.name}与${getSpecies(b!.sp)!.name}诞下了一枚灵蛋`, 'good');
}
function clearNest(w: World, e: BldEnt) { for (const k of ['a', 'b', 'by', 'egg', '_egg', '_left']) delete e.data[k]; w.touch(e); }
export function tickNest(w: World, e: BldEnt, dt: number) {
  const egg = e.data._egg as Egg | undefined; if (!egg) return;
  if (e.data._left > 0) { const k = (1 + (envTempAt(w, e.x, e.z) > 3 ? 0.5 : 0) + 0.2 * fieldAt(w, 'heat', e.x, e.z)) * boostOf(e); e.data._left = Math.max(0, e.data._left - dt * k); }
  const v = Math.ceil(e.data._left / 5) * 5; if (v !== e.data.egg.left && (v < e.data.egg.left || v === 0)) { e.data.egg = { ...e.data.egg, left: v }; w.touch(e); }
  if (e.data._left <= 0 && !egg.warned) { const o = ownerOf(w.game, egg.pid); if (o) { egg.warned = true; svc.toast(o, '灵蛋正在轻轻晃动——可以孵化了！', 'epic'); } }
}
function hatch(w: World, p: PlayerEnt, id: number) {
  const e = w.get(id); if (!isBld(e) || e.def.func.t !== 'nest' || !reach(p, e)) return; const egg = e.data._egg as Egg | undefined; if (!egg) return;
  if (egg.pid !== p.pid) return svc.toast(p, '这枚灵蛋属于' + (w.game.save.players[egg.pid]?.name ?? '别人'), 'bad');
  if (e.data._left > 0) return svc.toast(p, `还需孵化 ${Math.ceil(e.data._left)} 秒，焰系幻技或暖炉能让它更快`);
  if (p.save.beasts.length >= MAX_BEASTS) return svc.toast(p, '灵兽囊已满', 'bad');
  clearNest(w, e); magic(w, 'hatch', e, 0.8); svc.giveBeast(p, egg.inst, 'breed'); w.game.bus.emit('breed', { p, inst: egg.inst });
}
onInteract('bld:nest', (w, p, e: BldEnt, act) => { if (!reach(p, e)) return; if (act === 'hatch' || (act === undefined && e.data._egg?.pid === p.pid && e.data._left <= 0)) hatch(w, p, e.id); else openUi(w, p, e, 'nest'); });
onWorldHit('bld', (w, _src, e: BldEnt, fx) => { if (e.def.func.t !== 'nest' || !(fx.heat! > 0) || !(e.data._left > 0)) return false; e.data._left = Math.max(0, e.data._left - 6 * Math.min(4, fx.heat!)); tickNest(w, e, 0); magic(w, 'warm', e, 0.8); return true; });
bldHooks.set('nest', {
  block: (_w, e) => e.data._egg ? '巢中有灵蛋，孵化之后再拆' : null,
  // 被野兽摧毁时灵蛋提前破壳，直接归主人（离线、囊满或身在秘境也不丢失）
  gone(w, e) { const egg = e.data._egg as Egg | undefined; if (!egg) return; const o = ownerOf(w.game, egg.pid), s = w.game.save.players[egg.pid]; if (o && !o.realm && o.save.beasts.length < MAX_BEASTS) return svc.giveBeast(o, egg.inst, 'breed'); s?.beasts.push(egg.inst); if (o) w.game.dirty(o, 'beasts'); },
});

export const ranchSystem: System = {
  id: 'ranch',
  register(g) {
    g.on('breed', (p, c, w) => { if (alive(p)) breed(w, p, c.bld, c.a, c.b); }); g.on('hatch', (p, c, w) => { if (alive(p)) hatch(w, p, c.bld); });
    for (const k of ['leaveWorld', 'enterWorld'] as const) g.bus.on(k, ({ p, w }) => { for (const e of ofType(w, 'ranch')) for (const s of roster(e)) if (s.pid === p.pid) hide(w, s.uid); });   // 主人实体进出后重新放出，更新归属 id
  },
  tick(w, dt) {
    if (w.tier > 0) return; const d = pulse(w, 'ranch', dt, 1); if (d) { for (const e of ofType(w, 'ranch')) tickRanch(w, e, d); for (const e of ofType(w, 'nest')) tickNest(w, e, d); }
    if (pulse(w, 'ranchShow', dt, 2)) for (const e of ofType(w, 'ranch')) showBeasts(w, e);
  },
};
