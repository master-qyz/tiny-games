/** 结算：撤离成功、阵亡/放弃/超时、断线判负。所有出口都在这里收束，保证物品不丢不重 */
import type { RealmResult } from '../../../shared/protocol';
import type { ItemStack } from '../../../shared/types';
import type { PlayerEnt, RealmPlayer, Unit } from '../../ents';
import type { Game } from '../../game';
import type { World } from '../../world';
import { gameOf, svc } from '../../services';
import { bump, priv } from '../progress/priv';
import { precious, put } from '../progress/bag';
import { PASS, recordPass } from '../worlds/unlock';
import { landing } from '../worlds/travel';
import { dropBag } from './containers';
import { valueOf } from './loot';
import { REALM, rs, runs, woundLineup, type Absent, type RealmState } from './state';

const filled = (l: (ItemStack | null)[]) => l.filter((s): s is ItemStack => !!s && s.n > 0);
const total = (l: ItemStack[]) => l.reduce((n, s) => n + valueOf(s), 0);
/** 退出秘境状态（不移动） */
function leave(p: PlayerEnt): RealmPlayer { const r = p.realm!; p.realm = undefined; p.team = 'P'; gameOf(p).dirty(p, 'realm', 'bag', 'beasts', 'profile'); return r; }
/** 保险格保住的物品；未用满的名额自动护住最值钱的几格（关键之物不可保险） */
export function split(r: RealmPlayer, quota: number): { kept: ItemStack[]; lost: ItemStack[] } {
  const idx = r.bag.flatMap((s, i) => s && s.n > 0 ? [i] : []), ok = (i: number) => !precious(r.bag[i]!.id), on = new Set(idx.filter(i => r.safe[i] && ok(i)).slice(0, quota)), used = r.safe.reduce((n, v, i) => n + (v && !(r.bag[i] && !ok(i)) ? 1 : 0), 0);
  for (const i of idx.filter(i => !on.has(i) && ok(i)).sort((a, b) => valueOf(r.bag[b]) - valueOf(r.bag[a])).slice(0, Math.max(0, quota - used))) on.add(i);
  return { kept: idx.filter(i => on.has(i)).map(i => r.bag[i]!), lost: idx.filter(i => !on.has(i)).map(i => r.bag[i]!) };
}
const result = (p: PlayerEnt, s: RealmState, w: World, r: RealmPlayer, x: Pick<RealmResult, 'ok' | 'items' | 'lost' | 'value'> & { beasts: RealmPlayer['beasts']; reason?: string }) =>
  gameOf(p).send(p, { m: 'realmEnd', r: { ok: x.ok, realm: s.id, tier: s.tier, time: Math.round(w.time - r.startedAt), items: x.items, lost: x.lost, value: x.value, kills: r.kills, beasts: x.beasts.map(b => ({ sp: b.sp, mut: b.mut })), reason: x.reason } });

export function succeed(w: World, s: RealmState, p: PlayerEnt, exit: string) {
  const g = w.game, run = runs(g)[p.pid], r = leave(p), items = filled(r.bag), value = total(items); delete runs(g)[p.pid];
  w.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'light' }); for (const o of w.players.values()) if (o !== p && o.realm) svc.toast(o, `${p.name} 已从「${exit}」撤离`, 'info');
  const home = g.world(run && g.save.worlds.some(k => k === run.world) ? run.world : 'verdant'), at = run && home.key === run.world ? landing(home, run.x, run.z, 0, 0.5, home.players.size) : landing(home, home.terrain.pois[0].x, home.terrain.pois[0].z, 0, 1); g.enter(p, home, at.x, at.z, at.y);
  svc.applyStatus(home, p, { id: 'invuln', dur: 2 }, p); for (const b of r.beasts) svc.giveBeast(p, b, 'capture'); for (const i of items) svc.giveOrDrop(p, i.id, i.n, i.q, true);
  const jade = Math.round(20 * s.tier + value * (0.1 + (s.pvp ? REALM.pvpBonus : 0))); svc.addJade(p, jade); svc.addXp(p, Math.round((40 + s.lv * 22) * (1 + Math.min(2, value / (400 * s.tier))))); bump(p, 'realmValue', value);
  g.bus.emit('extract', { p, realm: s.id, tier: s.tier, value }); recordPass(g, p, s.id, s.tier, items); result(p, s, w, r, { ok: true, items, lost: [], value, beasts: r.beasts }); svc.toast(p, `成功撤离！带出价值 ${value} 的宝物　灵玉 +${jade}${s.pvp ? '（含争锋加成）' : ''}`, 'epic');
  if (s.pass && !g.save.worlds.includes('shade') && !items.some(i => i.id === PASS[s.id]) && ![...w.players.values()].some(o => o.realm?.bag.some(i => i?.id === PASS[s.id]))) svc.toast(p, '此行没有带出冥府路引，幽冥之门仍闭着：再入古墟，跟着标记去搜那只夹着路引的容器', 'info');
}
export function fail(w: World, s: RealmState, p: PlayerEnt, reason: string) {
  if (!p.realm) return; const g = w.game; delete runs(g)[p.pid]; const r = leave(p), { kept, lost } = split(r, p.save.safe), x = p.x, z = p.z; if ([...w.players.values()].some(o => o !== p && o.realm) || s.absent.size) dropBag(w, x, z, lost);
  const l = woundLineup(p.save); p.hp = 0; p.downed = undefined; priv(p).revive = undefined; svc.respawn(p); for (const i of kept) svc.giveOrDrop(p, i.id, i.n, i.q, true); g.bus.emit('realmFail', { p, realm: s.id, tier: s.tier });
  result(p, s, w, r, { ok: false, items: kept, lost, value: total(kept), beasts: r.beasts, reason }); if (l.length) svc.toast(p, `${l.length} 只上阵灵兽受了灵伤，需休养 ${REALM.wound / 60} 分钟（灵愈膏或医馆可治）`, 'bad');
}
/** 断线超时：直接在存档上结算，下次上线时告知 */
export function failAbsent(g: Game, w: World | null, a: Absent | null, pid: string) {
  const s = g.save.players[pid], run = runs(g)[pid]; if (!s || !run) return; let lost = 0;
  if (a) { const q = split(a.rp, s.safe); for (const i of q.kept) put(s.bag, i.id, i.n, i.q); lost = q.lost.length; if (w && [...w.players.values()].some(o => o.realm)) dropBag(w, a.x, a.z, q.lost); }
  else for (const i of run.kept ?? []) put(s.bag, i.id, i.n, i.q);
  run.kept = undefined; woundLineup(s); run.dead = { lost }; bumpSave(s, 'deaths');
}
const bumpSave = (s: PlayerEnt['save'], k: string) => { s.stats[k] = (s.stats[k] ?? 0) + 1; };
/** 上线时补发断线判负的结果 */
export function tellDead(g: Game, p: PlayerEnt) {
  const run = runs(g)[p.pid]; if (!run?.dead) return; delete runs(g)[p.pid]; g.dirty(p, 'bag', 'beasts', 'profile'); g.bus.emit('realmFail', { p, realm: run.realm, tier: run.tier });
  g.send(p, { m: 'realmEnd', r: { ok: false, realm: run.realm, tier: run.tier, time: 0, items: [], beasts: [], value: 0, kills: 0, lost: [], reason: '断线过久，迷失在了秘境之中' } }); svc.toast(p, '你在秘境中失去了联系……上阵灵兽受了灵伤', 'bad');
}
Object.assign(svc, { realmPlayerDied(w: World, p: PlayerEnt, killer: Unit | null) { const s = rs(w); if (!s || !p.realm) return; fail(w, s, p, killer ? `败于「${killer.name}」` : '力竭倒下'); } });
