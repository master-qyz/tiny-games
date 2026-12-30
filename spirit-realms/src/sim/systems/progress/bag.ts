/** 背包：堆叠、收支、整理。秘境中「当前背包」是灵囊 p.realm.bag */
import type { ItemStack, Rarity } from '../../../shared/types';
import type { BldEnt, PlayerEnt } from '../../ents';
import { getItem } from '../../../shared/data';
import { BAG_SIZE } from '../../../shared/constants';
import { hasTool, toolOf } from '../../../shared/kit';
import { gameOf, svc } from '../../services';
import { every } from './priv';
import { absorb, sweep } from './kit';

export type Bag = (ItemStack | null)[];
export const NEAR_CHEST = 12;
export const bagOf = (p: PlayerEnt): Bag => p.realm ? p.realm.bag : p.save.bag;
export function bagDirty(p: PlayerEnt, which?: Bag) {
  const g = gameOf(p); sweep(p, which ?? bagOf(p));   // 兜底：不管从哪条路进了格子，工具都收到身上
  if (p.realm && which !== p.save.bag) { if (p.realm.hud) p.realm.hud.bag = p.realm.bag; g.dirty(p, 'realm'); }
  if (!p.realm || which !== p.realm.bag) g.dirty(p, 'bag');
}
const qOf = (s: { q?: number }) => s.q || 1;
export const sameStack = (a: { id: string; q?: number }, id: string, q?: number) => a.id === id && qOf(a) === (q || 1);
const cap = (id: string) => Math.max(1, getItem(id)?.stack ?? 99);
export const sum = (bag: Bag, id: string) => { let n = 0; for (const s of bag) if (s?.id === id) n += s.n; return n; };
/** 还能放下多少个 */
export function room(bag: Bag, id: string, q?: number) { const c = cap(id); let n = 0; for (const s of bag) n += !s ? c : sameStack(s, id, q) ? Math.max(0, c - s.n) : 0; return n; }
/** 这位玩家还收不收得下：工具不占格子，满着也能拿 */
export const fits = (p: PlayerEnt, id: string, q?: number) => toolOf(id) ? 1 : room(bagOf(p), id, q);
/** 放入背包，返回放不下的数量 */
export function put(bag: Bag, id: string, n: number, q?: Rarity): number {
  const c = cap(id);
  for (const s of bag) if (n > 0 && s && sameStack(s, id, q) && s.n < c) { const k = Math.min(n, c - s.n); s.n += k; n -= k; }
  for (let i = 0; i < bag.length && n > 0; i++) if (!bag[i]) { const k = Math.min(n, c); bag[i] = q ? { id, n: k, q } : { id, n: k }; n -= k; }
  return n;
}
/** 取出至多 n 个（先用低品质、零散的），返回实际取出数量 */
export function pull(bag: Bag, id: string, n: number): number {
  let got = 0; const idx = bag.flatMap((s, i) => s?.id === id ? [i] : []).sort((a, b) => qOf(bag[a]!) - qOf(bag[b]!) || bag[a]!.n - bag[b]!.n);
  for (const i of idx) { if (got >= n) break; const s = bag[i]!, k = Math.min(n - got, s.n); s.n -= k; got += k; if (s.n <= 0) bag[i] = null; }
  return got;
}
export const uint = (n: unknown, max = 9999) => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= max;

/** 12m 内可取用的储物箱（秘境中不可用） */
export function nearChests(p: PlayerEnt): BldEnt[] {
  if (p.realm) return []; const o: BldEnt[] = [], w = gameOf(p).worldOf(p);
  w.each(p.x, p.z, NEAR_CHEST, e => { if (e.kind === 'bld' && e.carried === undefined && e.def.func.t === 'chest' && e.data._items) o.push(e); }); return o;
}
export const storeChanged = (p: PlayerEnt, e: BldEnt) => { e.data.n = (e.data._items as Bag).reduce((n, s) => n + (s ? 1 : 0), 0); gameOf(p).worldOf(p).touch(e); };

function give(p: PlayerEnt, id: string, n: number, q?: Rarity, silent?: boolean): number {
  n = Math.floor(n); if (!(n > 0) || !Number.isFinite(n)) return 0; const g = gameOf(p), d = getItem(id);
  if (id === 'jade' && !(p.realm && d)) { svc.addJade(p, n); if (!silent) g.send(p, { m: 'loot', items: [{ id, n }] }); return 0; }
  if (!d) { g.log(`give: 未知物品 ${id}`); return n; }
  if (toolOf(id)) { if (!silent) g.send(p, { m: 'loot', items: [{ id, n }] }); absorb(p, id, n); if (!p.realm) g.bus.emit('gather', { p, item: id, n }); return 0; }
  const bag = bagOf(p), left = put(bag, id, n, q), got = n - left;
  if (got > 0) { bagDirty(p, bag); if (!silent) g.send(p, { m: 'loot', items: [q ? { id, n: got, q } : { id, n: got }] }); if (!p.realm) g.bus.emit('gather', { p, item: id, n: got }); }   // 秘境所得须带出才算数：撤离转入主背包时再计
  if (left > 0 && every(p, 'full', 4)) svc.toast(p, p.realm ? '灵囊已满' : '背包已满', 'bad');
  return left;
}
function take(p: PlayerEnt, id: string, n: number): boolean {
  if (!uint(n, 1e9) || svc.count(p, id) < n) return false;
  if (id === 'jade' && !getItem('jade')) { svc.addJade(p, -n); return true; }
  if (p.realm) { const k = pull(p.realm.bag, id, n); if (k) bagDirty(p, p.realm.bag); n -= k; }
  if (n > 0) { pull(p.save.bag, id, n); bagDirty(p, p.save.bag); }
  return true;
}
const count = (p: PlayerEnt, id: string) => toolOf(id) ? +hasTool(p.save.kit, id) : id === 'jade' && !getItem('jade') ? p.save.jade : sum(p.save.bag, id) + (p.realm ? sum(p.realm.bag, id) : 0);
/** 合并重复条目，避免同一材料列两次时少扣 */
const merge = (cost: { id: string; n: number }[], mul: number) => { const m = new Map<string, number>(); for (const c of cost) m.set(c.id, (m.get(c.id) ?? 0) + c.n * mul); return m; };
/** 秘境中制作只动用灵囊；主世界可用背包与附近箱子 */
const usable = (p: PlayerEnt, id: string) => (id === 'jade' && !getItem('jade') ? p.save.jade : sum(bagOf(p), id)) + nearChests(p).reduce((n, e) => n + sum(e.data._items, id), 0);
function takeNear(p: PlayerEnt, cost: { id: string; n: number }[], mul = 1): boolean {
  const need = merge(cost, mul); for (const [id, n] of need) if (!(n >= 0) || usable(p, id) < n) return false;
  const chests = nearChests(p), bag = bagOf(p);
  for (const [id, k] of need) {
    if (id === 'jade' && !getItem('jade')) { svc.addJade(p, -k); continue; }
    let n = k - pull(bag, id, k);
    for (const e of chests) { if (n <= 0) break; const got = pull(e.data._items, id, n); if (got) { n -= got; storeChanged(p, e); } }
  }
  bagDirty(p, bag); return true;
}
Object.assign(svc, {
  give, take, count, takeNear, countNear: usable,
  giveOrDrop(p: PlayerEnt, id: string, n: number, q?: Rarity, silent?: boolean) { const left = svc.give(p, id, n, q, silent); if (left > 0 && getItem(id)) svc.spawnDrop(gameOf(p).worldOf(p), p.x, p.y, p.z, { id, n: left, q }, p.pid); },
});

/** 旧存档或扩容后补齐格数，清理已不存在的物品，并把工具收到身上 */
export function normalizeBag(p: PlayerEnt) {
  const s = p.save; while (s.bag.length < BAG_SIZE) s.bag.push(null);
  for (let i = 0; i < s.bag.length; i++) { const x = s.bag[i]; if (x && (!getItem(x.id) || !(x.n > 0))) s.bag[i] = null; }
  s.kit ??= {}; sweep(p, s.bag); s.hot.forEach((id, i) => { if (id && toolOf(id)) s.hot[i] = null; });
}
const ORDER = ['tool', 'wear', 'talisman', 'potion', 'food', 'seed', 'fert', 'feed', 'seal', 'special', 'key', 'loot', 'mat'];
const rank = (s: ItemStack) => { const d = getItem(s.id); return [ORDER.indexOf(d?.cat ?? 'mat'), -(d?.rarity ?? 1)] as const; };
/** 合并同类并排序；fixed 标记的格子保持不动（灵囊保险格） */
export function sortBag(bag: Bag, fixed?: boolean[]) {
  const all: ItemStack[] = [], slots: number[] = [];
  bag.forEach((s, i) => { if (fixed?.[i]) return; slots.push(i); if (s) all.push(s); bag[i] = null; });
  all.sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1] || (a.id < b.id ? -1 : a.id > b.id ? 1 : qOf(b) - qOf(a)); });
  let k = 0;
  for (const s of all) {
    const prev = k ? bag[slots[k - 1]] : null, c = cap(s.id);
    if (prev && sameStack(prev, s.id, s.q)) { const m = Math.min(s.n, c - prev.n); prev.n += m; s.n -= m; }
    if (s.n > 0) bag[slots[k++]] = s;
  }
}
/** 不可丢弃/出售的关键之物 */
export const precious = (id: string) => id.startsWith('core_') || id === 'netherpass';

export function invOp(p: PlayerEnt, c: { op: string; a: number; b?: number; n?: number }) {
  const bag = bagOf(p), ok = (i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < bag.length;
  if (c.op === 'sort') { sortBag(bag, p.realm?.safe); bagDirty(p, bag); return; }
  if (!ok(c.a)) return; const s = bag[c.a]; if (!s) return;
  if (c.n !== undefined && c.n !== null && !uint(c.n)) return;
  switch (c.op) {
    case 'move': {
      if (!ok(c.b) || c.b === c.a) return; const t = bag[c.b];
      if (t && sameStack(t, s.id, s.q)) { const k = Math.min(s.n, Math.max(0, cap(s.id) - t.n)); if (k) { t.n += k; if (!(s.n -= k)) bag[c.a] = null; } else { bag[c.a] = t; bag[c.b] = s; } }
      else { bag[c.a] = t; bag[c.b] = s; }
      break;
    }
    case 'split': {
      const n = Math.min(c.n ?? Math.floor(s.n / 2), s.n - 1); if (n < 1) return;
      const b = ok(c.b) ? c.b : bag.indexOf(null); if (b < 0 || b === c.a) return; const t = bag[b];
      if (t && !sameStack(t, s.id, s.q)) return; const k = t ? Math.min(n, Math.max(0, cap(s.id) - t.n)) : n; if (k < 1) return;
      if (t) t.n += k; else bag[b] = { ...s, n: k }; s.n -= k; break;
    }
    case 'drop': {
      const n = Math.min(c.n ?? s.n, s.n), w = gameOf(p).worldOf(p);
      const d = svc.spawnDrop(w, p.x + Math.sin(p.rot) * 1.4, p.y + 0.5, p.z + Math.cos(p.rot) * 1.4, { ...s, n }, undefined, p.pid); if (!d) return;
      s.n -= n; if (!s.n) bag[c.a] = null; break;
    }
    case 'trash': {
      if (precious(s.id)) return svc.toast(p, '此物不可丢弃', 'bad');
      const n = Math.min(c.n ?? s.n, s.n); s.n -= n; if (!s.n) bag[c.a] = null; break;
    }
    default: return;
  }
  bagDirty(p, bag);
}
