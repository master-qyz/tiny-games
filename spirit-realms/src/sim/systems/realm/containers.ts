/** 秘境容器：布置、逐格搜索（引导、可中断）、封印、取物、宝匣怪、冥府路引保底、遗落灵囊 */
import type { SearchData } from '../../../shared/protocol';
import type { ItemStack, RealmDef } from '../../../shared/types';
import type { ChestEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { getContainer, getItem, getSpecies } from '../../../shared/data';
import { onWorldHit } from '../../registry';
import { svc } from '../../services';
import { alive, bump } from '../progress/priv';
import { rollMut } from '../spawn';
import { markChest } from '../worlds/scan';
import { footing } from '../worlds/travel';
import { rollLoot } from './loot';
import { REALM, rs, type RealmState } from './state';

const view = new WeakMap<PlayerEnt, number>(), start = new WeakMap<PlayerEnt, { x: number; z: number; t: number }>();
const isOpenable = (e: unknown): e is ChestEnt => !!e && (e as ChestEnt).kind === 'chest' && !(e as ChestEnt).dead;
const near = (p: PlayerEnt, c: ChestEnt) => Math.hypot(p.x - c.x, p.z - c.z) <= REALM.searchR && Math.abs(p.y - c.y) < 4;

/** 按布局放置全部容器 */
export function placeContainers(w: World, s: RealmState) {
  const bonus = (s.muts.has('fog') ? 0.5 : 0) + (s.muts.has('collapse') ? 0.4 : 0), extra = s.muts.has('bounty') ? 1 : 0, all: ChestEnt[] = [];
  for (const p of w.terrain.pois) {
    if (p.kind !== 'container') continue; const d = getContainer(p.id ?? '') ?? getContainer('crate_wood'); if (!d) continue; const items: (ItemStack | null)[] = [], n = w.rng.int(d.rolls[0], d.rolls[1]) + extra; for (let i = 0; i < n; i++) items.push(rollLoot(w, s.tier, d.bias + bonus));
    const y = w.ground(p.x, p.z, w.terrain.height(p.x, p.z) + 1.3); all.push(w.add<ChestEnt>({ kind: 'chest', def: d.id, x: p.x, y, z: p.z, rot: w.rng.int(0, 3) * Math.PI / 2, radius: 0.6, height: 0.9, opened: false, items, lock: s.muts.has('swift') ? undefined : d.lock, searched: 0 }));
  }
  if ((w.def as RealmDef).exclusive.includes('mimicchest') && getSpecies('mimicchest')) { const l = all.filter(c => (getContainer(c.def)?.bias ?? 0) < 1.4 && !c.lock); for (let i = 0; i < 1 + Math.floor(s.tier / 2) + (s.muts.has('dark') ? 1 : 0) && l.length; i++) s.mimics.add(l.splice(w.rng.int(0, l.length - 1), 1)[0].id); }
  if (s.id === 'tomb' && s.tier >= 2 && getItem('netherpass')) s.pass = { chest: passHost(w, s, all)?.id, found: false };
}
/** 路引藏匿处：最贵重的、还没搜到底的容器（搜完却没取空的不算，再搜也搜不出东西） */
const passHost = (w: World, s: RealmState, l: ChestEnt[] = [...w.ents.values()].filter(isOpenable)) => l.filter(c => !c.opened && c.searched < c.items.length && !s.mimics.has(c.id) && c.def !== 'fallen_bag').sort((a, b) => (getContainer(b.def)?.bias ?? 0) - (getContainer(a.def)?.bias ?? 0))[0];
/** 保底：藏匿处被夺宝者搬空时换一处；全被搬空则落在常开撤离点旁 */
export function keepPass(w: World, s: RealmState) {
  const q = s.pass; if (!q || q.found) return; const c = w.get(q.chest); if (isOpenable(c) && !c.opened && c.searched < c.items.length) return guidePass(w, s, c); const n = passHost(w, s); if (n) { q.chest = n.id; return; }
  q.found = true; const f = footing(w, s.end.x + 3, s.end.z + 3) ?? { x: s.end.x, y: w.ground(s.end.x, s.end.z), z: s.end.z }; const d = svc.spawnDrop(w, f.x, f.y + 0.5, f.z, { id: 'netherpass', n: 1 }); if (d) d.expire = undefined;
  if (!w.game.save.worlds.includes('shade')) for (const p of w.players.values()) if (p.realm) svc.toast(p, `古墟已被搬空，冥府路引散落在「${s.exits.find(e => e.id === 'open')?.name ?? '撤离点'}」旁`, 'epic');
}
/** 幽冥界未开时给众人指路：五十多只容器里只有一只夹着路引，不该靠运气一趟趟地刷。换了藏处会再次提醒 */
function guidePass(w: World, s: RealmState, c: ChestEnt) {
  const q = s.pass!; if (w.time < 5 || w.time < (q.markAt ?? 0) && q.told === c.id || w.game.save.worlds.includes('shade')) return; const moved = q.told !== undefined && q.told !== c.id, fresh = q.told !== c.id; q.markAt = w.time + 40; q.told = c.id;
  for (const p of w.players.values()) if (p.realm) { markChest(w, p, c, 42); if (fresh) svc.toast(p, moved ? '藏着冥府路引的容器被人动过，路引换了藏处，新的方位已标出' : `符钥微微发凉：冥府路引就夹在一只「${getContainer(c.def)?.name ?? '容器'}」里，方位已标出，搜到最后一格自会滑出`, 'epic'); }
}

const slotTime = (w: World, p: PlayerEnt, c: ChestEnt) => { const s = rs(w), d = getContainer(c.def); return Math.max(0.15, (d?.search ?? 1) * (c.lock ? 3 : 1) / (s?.muts.has('swift') ? 1.6 : 1) / (1 + Math.max(0, p.stats.mods.harvest ?? 0) * 0.5)); };
export function sendSearch(w: World, p: PlayerEnt, c: ChestEnt) {
  const q = p.realm?.search?.id === c.id ? p.realm.search : undefined, done = c.searched >= c.items.length;
  const data: SearchData = { def: c.def, items: c.items.map((s, i) => i < c.searched ? s : '?'), left: q ? Math.round(q.left * 100) / 100 : 0, total: q ? Math.round(q.total * 100) / 100 : 0, lock: c.lock, state: q ? 'searching' : done ? 'done' : 'paused' };
  w.game.send(p, { m: 'open', ui: 'search', id: c.id, data });
}
const refresh = (w: World, c: ChestEnt) => { for (const o of w.players.values()) if (view.get(o) === c.id && near(o, c)) sendSearch(w, o, c); };
export function stopSearch(w: World, p: PlayerEnt, why?: string) { const q = p.realm?.search; if (!q) return; p.realm!.search = undefined; if (p.anim === 'work') p.anim = 'idle'; const c = w.get(q.id); if (isOpenable(c)) sendSearch(w, p, c); if (why) svc.toast(p, why, 'bad'); }

export function containerAct(w: World, p: PlayerEnt, c: ChestEnt, act?: string, arg?: string | number) {
  const s = rs(w), r = p.realm; if (!s || !r || !alive(p) || !near(p, c)) return;
  switch (act ?? 'search') {
    case 'open': case 'search': {
      if (s.mimics.has(c.id)) return mimic(w, s, c, p); view.set(p, c.id); r.extracting = undefined;
      if (c.searched < c.items.length && r.search?.id !== c.id) { const t = slotTime(w, p, c); r.search = { id: c.id, left: t, total: t }; start.set(p, { x: p.x, z: p.z, t: w.time }); p.rot = Math.atan2(c.x - p.x, c.z - p.z); w.fx({ f: 'sfx', s: 'search', x: c.x, y: c.y, z: c.z }); if (c.lock && !s.warned.has('lock' + p.pid)) { s.warned.add('lock' + p.pid); svc.toast(p, '容器上有封印：用同元素的幻技击破可省下大半时间', 'info'); } }
      settle(w, c); return sendSearch(w, p, c);
    }
    case 'close': view.delete(p); if (r.search?.id === c.id) { r.search = undefined; if (p.anim === 'work') p.anim = 'idle'; } return;
    case 'take': { const i = Number(arg); if (!Number.isInteger(i) || i < 0 || i >= c.searched) return; take(w, p, c, i); break; }
    case 'takeAll': for (let i = 0; i < c.searched; i++) if (c.items[i]) take(w, p, c, i); break;
    default: return;
  }
  settle(w, c); w.touch(c); refresh(w, c);
}
function take(w: World, p: PlayerEnt, c: ChestEnt, i: number) {
  const s = c.items[i]; if (!s) return; const left = svc.give(p, s.id, s.n, s.q); if (left >= s.n) return; c.items[i] = left > 0 ? { ...s, n: left } : null; w.fx({ f: 'sfx', s: 'pickup', x: c.x, y: c.y, z: c.z }, NaN, NaN, p.id);
}
/** 全部搜出且取空即为已开 */
function settle(w: World, c: ChestEnt) { if (!c.opened && c.searched >= c.items.length && !c.items.some(Boolean)) { c.opened = true; if (c.def === 'fallen_bag') c.expire = w.time + 10; w.touch(c); } }
/** 宝匣怪现形：原有宝物归它看管，击败后吐出 */
function mimic(w: World, s: RealmState, c: ChestEnt, p: PlayerEnt) {
  s.mimics.delete(c.id); w.remove(c); w.fx({ f: 'magic', s: 'portal', x: c.x, y: c.y + 0.6, z: c.z, el: 'shadow' }); w.fx({ f: 'sfx', s: 'mimic', x: c.x, y: c.y, z: c.z });
  const u = svc.spawnBeast(w, 'mimicchest', s.lv + 1, c.x, c.z, { mode: 'wild', elite: true, mut: w.rng.chance(0.3 + (s.muts.has('pact') ? 0.25 : 0)) ? rollMut(w) : undefined, home: { x: c.x, z: c.z, r: 12 } }); s.hoard.set(u.id, c.items); svc.taunt(w, u, p, 8); svc.toast(p, '「嘿嘿，上当啦！」——宝匣长出了牙齿！', 'epic');
}
/** 每 tick 推进一名玩家的搜索 */
export function tickSearch(w: World, p: PlayerEnt, dt: number) {
  const q = p.realm?.search; if (!q) return; const c = w.get(q.id), at = start.get(p)!, s = rs(w)!;
  if (!isOpenable(c) || c.opened) return stopSearch(w, p); if (!alive(p) || !near(p, c) || Math.hypot(p.x - at.x, p.z - at.z) > 1.4) return stopSearch(w, p, alive(p) ? '搜索中断' : undefined);
  if (p.lastHurt > at.t) return stopSearch(w, p, '受到攻击，搜索中断');
  if (c.searched >= c.items.length) { settle(w, c); return stopSearch(w, p); }
  if (p.animLock <= 0) p.anim = 'work'; q.left -= dt; if (q.left > 0) return;
  c.searched++; if (c.searched === 1) bump(p, 'searches'); const last = c.searched >= c.items.length, it = c.items[c.searched - 1];
  if (last && s.pass?.chest === c.id && !s.pass.found) { s.pass.found = true; c.items.push({ id: 'netherpass', n: 1 }); c.searched++; svc.toast(p, '夹层中滑出一纸公文：「准予过境」——是冥府路引！把它带出去！', 'epic'); }
  const rar = it ? getItem(it.id)?.rarity ?? 1 : 0; w.fx({ f: 'sfx', s: rar >= 4 ? 'reveal_epic' : rar >= 3 ? 'reveal_rare' : 'reveal', x: c.x, y: c.y, z: c.z }); if (rar >= 4) w.fx({ f: 'magic', s: 'unlock', x: c.x, y: c.y + 0.9, z: c.z, el: 'light' });
  if (c.searched < c.items.length) { q.total = q.left = slotTime(w, p, c); } else { p.realm!.search = undefined; if (p.anim === 'work') p.anim = 'idle'; settle(w, c); } w.touch(c); refresh(w, c);
}
/** 用同元素幻技破除封印 */
onWorldHit('chest', (w, _src, e: ChestEnt, _fx, ctx) => {
  if (!e.lock || e.opened || ctx?.element !== e.lock) return false; const el = e.lock; e.lock = undefined; w.touch(e); w.fx({ f: 'magic', s: 'unlock', x: e.x, y: e.y + 0.8, z: e.z, el }); w.fx({ f: 'sfx', s: 'unlock', x: e.x, y: e.y, z: e.z });
  for (const p of w.players.values()) if (p.realm?.search?.id === e.id) { const q = p.realm.search, t = slotTime(w, p, e); q.left = Math.min(q.left, t); q.total = t; } refresh(w, e); return true;
});
/** 阵亡者的灵囊：人人可拾 */
export function dropBag(w: World, x: number, z: number, items: ItemStack[]) {
  if (!items.length) return; const f = footing(w, x, z) ?? { x, z, y: w.ground(x, z, w.terrain.height(x, z) + 1) };
  if (!getContainer('fallen_bag')) { for (const s of items) svc.spawnDrop(w, f.x, f.y + 0.5, f.z, s); return; } w.add<ChestEnt>({ kind: 'chest', def: 'fallen_bag', x: f.x, y: f.y, z: f.z, rot: 0, radius: 0.6, height: 0.7, opened: false, items: items.map(s => ({ ...s })), searched: items.length });
}
