/** 储物箱与买卖 */
import type { BldEnt, NpcEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { getItem, getNpc } from '../../../shared/data';
import { hasTool, toolOf } from '../../../shared/kit';
import { gameOf, svc } from '../../services';
import { bagDirty, bagOf, precious, pull, put, room, storeChanged, sum, uint, type Bag } from './bag';
import { alive, bump, near, priv } from './priv';
import { absorb, sweep } from './kit';

// ───── 储物箱 ─────
const slotsOf = (e: BldEnt) => e.def.func.t === 'chest' ? e.def.func.slots : 0;
/** 箱子内容（按 func.slots 补齐；换小箱子不丢东西） */
const itemsOf = (e: BldEnt): Bag => { const l: Bag = e.data._items ??= []; while (l.length < slotsOf(e)) l.push(null); return l; };
const isStore = (e: unknown): e is BldEnt => { const b = e as BldEnt | undefined; return !!b && !b.dead && b.kind === 'bld' && b.def.func.t === 'chest'; };
/** sync=true 表示内容刷新：客户端仅在该箱子界面仍打开时更新，不应重新弹出 */
const send = (p: PlayerEnt, e: BldEnt, sync = false) => gameOf(p).send(p, { m: 'open', ui: 'chest', id: e.id, data: { items: itemsOf(e).map(s => s && { ...s }), slots: slotsOf(e), sync } });
Object.assign(svc, { openStore(_w: World, p: PlayerEnt, e: BldEnt) { if (!isStore(e) || !near(p, e)) return; if (sweep(p, itemsOf(e), true)) storeChanged(p, e); /* 老箱子里存着的工具：谁打开、谁用得上就归谁 */ const v = priv(p); v.store = e.id; v.storeRev = e.rev; send(p, e); } });
/** 内容版本变化时给所有正在查看的玩家重发（制作扣料、搬运入箱等外部改动也会触发） */
export function tickStores(w: World) {
  for (const p of w.players.values()) {
    const v = priv(p); if (v.store === undefined) continue; const e = w.get(v.store);
    if (!isStore(e) || !near(p, e)) { v.store = undefined; continue; }
    if (v.storeRev !== e.rev) { v.storeRev = e.rev; send(p, e, true); }
  }
}
export function chestCmd(w: World, p: PlayerEnt, c: { id: number; op: string; slot?: number; n?: number; keep?: string[] }) {
  const e = w.get(c.id); if (!isStore(e) || !near(p, e) || !alive(p)) return;
  if (c.n !== undefined && c.n !== null && !uint(c.n)) return;
  const box = itemsOf(e), bag = bagOf(p); priv(p).store = e.id;
  const move = (from: Bag, i: number, to: Bag, n?: number) => { const s = from[i]; if (!s) return 0; const want = Math.min(n ?? s.n, s.n), k = to === bag && absorb(p, s.id, want) ? want : want - put(to, s.id, want, s.q); s.n -= k; if (!s.n) from[i] = null; return k; };
  const at = (l: Bag) => typeof c.slot === 'number' && Number.isInteger(c.slot) && c.slot >= 0 && c.slot < l.length ? c.slot : -1;
  let k = 0;
  switch (c.op) {
    case 'put': { const i = at(bag); if (i < 0 || !bag[i]) return; k = move(bag, i, box, c.n ?? undefined); if (!k) svc.toast(p, '箱子已满', 'bad'); break; }
    case 'take': { const i = at(box); if (i < 0 || !box[i]) return; k = move(box, i, bag, c.n ?? undefined); if (!k) svc.toast(p, '背包已满', 'bad'); break; }
    case 'putAll': { const keep: readonly unknown[] = Array.isArray(c.keep) ? c.keep.slice(0, 48) : p.save.hot; bag.forEach((s, i) => { if (s && !keep.includes(s.id)) k += move(bag, i, box); }); break; }   // 快捷栏里的（触屏随手键则是点名的那些）留在身上
    case 'takeAll': box.forEach((_, i) => { k += move(box, i, bag); }); break;
    case 'stack': bag.forEach((s, i) => { if (s && box.some(b => b?.id === s.id)) k += move(bag, i, box); }); break;
    default: return;
  }
  if (k) { bagDirty(p, bag); storeChanged(p, e); }
}
// ───── 商店 ─────
/** 收购价：标价即 value，与机缘/品质无关 */
export const sellPrice = (id: string) => getItem(id)?.value ?? 0;
export function shop(w: World, p: PlayerEnt, c: { id: number; op: string; item: string; n: number }) {
  const e = w.get(c.id); if (!e || !near(p, e) || !alive(p) || p.realm || !uint(c.n)) return;
  const d = getItem(c.item), bad = (t: string) => svc.toast(p, t, 'bad'); if (!d) return;
  const npc = e.kind === 'npc' ? getNpc((e as NpcEnt).def) : undefined, market = e.kind === 'bld' && e.def.func.t === 'market';
  if (!npc?.shop && !market) return;
  if (c.op === 'sell') {
    const price = sellPrice(d.id); if (precious(d.id) || price <= 0) return bad('此物不可出售'); if (sum(p.save.bag, d.id) < c.n) return bad('数量不足');
    const got = pull(p.save.bag, d.id, c.n); bagDirty(p, p.save.bag); svc.addJade(p, got * price); bump(p, 'sold', got * price); w.fx({ f: 'sfx', s: 'coin', x: p.x, y: p.y, z: p.z }, p.x, p.z, p.id);
  } else if (c.op === 'buy') {
    const offer = (npc?.shop?.sell ?? (market ? (e as BldEnt).data._sell as { id: string; price: number }[] | undefined : undefined) ?? []).find(s => s.id === d.id); if (!offer) return; if (toolOf(d.id) && (c.n > 1 || hasTool(p.save.kit, d.id))) return bad('这件工具已经有了');
    const cost = offer.price * c.n; if (p.save.jade < cost) return bad('灵玉不足'); if (!toolOf(d.id) && room(p.save.bag, d.id) < c.n) return bad('背包已满');
    svc.addJade(p, -cost); svc.give(p, d.id, c.n); w.fx({ f: 'sfx', s: 'coin', x: p.x, y: p.y, z: p.z }, p.x, p.z, p.id);
  }
}
