/** 裂门：界面、10 秒集结窗口、开启实例、分队、携带品 */
import type { RiftData } from '../../../shared/protocol';
import { REALM_BAG } from '../../../shared/constants';
import type { ItemStack, RealmDef, RealmId } from '../../../shared/types';
import type { BldEnt, MiscEnt, PlayerEnt } from '../../ents';
import type { Game } from '../../game';
import { World } from '../../world';
import { REALMS, getItem, getMutator } from '../../../shared/data';
import { hashStr } from '../../../shared/math';
import { onInteract } from '../../registry';
import { gameOf, svc } from '../../services';
import { alive, bump } from '../progress/priv';
import { landing, nearFunc } from '../worlds/travel';
import { strayHere } from '../worlds/scan';
import { REALM, best, realmLevel, realmOf, runs, type RealmState } from './state';
import { hue, imbue, omen } from './director';

interface Member { p: PlayerEnt; squad: 'team' | 'solo'; /** 点名要带的，见 protocol */ pack?: string[] }
interface Lobby { w: World; gate: number; x: number; z: number; realm: RealmDef; tier: number; pvp: boolean; free: boolean; until: number; tick: number; members: Member[]; seed: number }
const lobbies = new WeakMap<Game, Lobby[]>();
const all = (g: Game) => { let l = lobbies.get(g); if (!l) lobbies.set(g, l = []); return l; };
const CARRY = new Set(['eat', 'throw', 'heal', 'revive']);
const roman = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'];
type Gate = BldEnt | MiscEnt;
const gateNear = (w: World, p: PlayerEnt): Gate | undefined => strayHere(w, p, REALM.gateR) ?? nearFunc(w, p, 'riftgate', REALM.gateR);

export function riftData(p: PlayerEnt, e: Gate): RiftData {
  const g = gameOf(p), l = all(g).find(l => l.gate === e.id), st = e.kind === 'portal' ? e.data : undefined;
  return { world: e.kind === 'portal' || !!e.data.world, keys: svc.count(p, REALM.key), lv: [1, 2, 3, 4, 5].map(t => realmLevel(REALMS[0], t)), realms: REALMS.map(d => ({ id: d.id as RealmId, name: d.name, title: d.title, desc: d.desc, dur: d.dur, exclusive: d.exclusive, best: best(p, d.id) })),
    stray: st ? { realm: st.realm, tier: st.tier, left: st.left } : undefined, lobby: l && { realm: l.realm.id as RealmId, tier: l.tier, pvp: l.pvp, left: Math.max(0, Math.ceil(l.until - g.save.played)), members: l.members.map(m => ({ name: m.p.name, squad: m.squad })), joined: l.members.some(m => m.p === p) } };
}
const open = (w: World, p: PlayerEnt, e: Gate) => w.game.send(p, { m: 'open', ui: 'rift', id: e.id, data: riftData(p, e) });
const refresh = (l: Lobby) => { const e = l.w.get<Gate>(l.gate); if (e) for (const m of l.members) open(l.w, m.p, e); };
onInteract('bld:riftgate', (w, p, e: BldEnt) => { if (alive(p) && !p.realm) open(w, p, e); });
onInteract('portal', (w, p, e: MiscEnt) => { if (e.data.stray && alive(p) && !p.realm) open(w, p, e); });

const valid = (l: Lobby, p: PlayerEnt) => !!p.conn && alive(p) && !p.realm && l.w.players.has(p.id) && Math.hypot(p.x - l.x, p.z - l.z) <= REALM.mateR;
/** 同界、门前、可同行的在线玩家数 */
const ready = (l: Lobby) => l.members.length >= [...l.w.players.values()].filter(p => valid(l, p)).length;
/** 地形已备好（联机时在集结期间分帧生成）；久候不至则当场生成 */
const formed = (g: Game, l: Lobby) => g.prepared(l.realm, l.seed, l.tier) || g.save.played > l.until + 6;
export function enter(w: World, p: PlayerEnt, c: { realm?: string; tier?: number; pvp?: boolean; squad?: string; pack?: unknown }) {
  const g = w.game, bad = (t: string) => svc.toast(p, t, 'bad'); if (p.realm) return bad('你已身在秘境之中'); if (!alive(p)) return;
  const e = gateNear(w, p); if (!e) return bad('需要靠近秘境裂门'); if (w.time - p.lastHurt < 3) return bad('受击时灵息不稳，无法踏入裂门');
  const squad = c.squad === 'solo' ? 'solo' as const : 'team' as const, pack = Array.isArray(c.pack) ? c.pack.filter((x): x is string => typeof x === 'string').slice(0, REALM.carry) : undefined; let l = all(g).find(l => l.gate === e.id);
  if (all(g).some(o => o !== l && o.members.some(m => m.p === p))) return bad('你已在另一处裂门前集结');
  if (!l) {
    const st = e.kind === 'portal' ? e.data : undefined, d = realmOf(st ? st.realm : c.realm), tier = st ? st.tier : c.tier ?? 1; if (!d) return bad('裂门后并无此境'); if (!Number.isInteger(tier) || tier < 1 || tier > 5) return bad('没有这样的阶位');
    if (!st && svc.count(p, REALM.key) < tier) return bad(`需要「${getItem(REALM.key)?.name ?? '秘境符钥'}」×${tier}`);
    l = { w, gate: e.id, x: e.x, z: e.z, realm: d, tier, pvp: !!c.pvp, free: !!st, until: g.save.played + REALM.gather, tick: 0, members: [{ p, squad, pack }], seed: hashStr(`${g.save.seed}:${g.nextId()}:${Math.round(g.save.played * 20)}`) }; all(g).push(l); g.reserve(d, l.seed, tier);
    if (!ready(l)) { for (const o of w.players.values()) if (o !== p && valid(l, o)) svc.toast(o, `${p.name} 正在开启「${d.name}」${roman[tier]}阶${l.pvp ? '【争锋】' : ''}，${REALM.gather} 秒内到裂门前可同行`, 'epic'); w.fx({ f: 'magic', s: 'portal', x: e.x, y: e.y + 1.5, z: e.z, el: 'shadow', n: 2 }); }
  } else { const m = l.members.find(m => m.p === p); if (m) { m.squad = squad; m.pack = pack ?? m.pack; } else { l.members.push({ p, squad, pack }); for (const o of l.members) if (o.p !== p) svc.toast(o.p, `${p.name} 加入同行`, 'good'); } }
  if (ready(l)) { if (formed(g, l)) return launch(g, l); l.until = g.save.played; } refresh(l);
}
/** 退出集结；返回是否确实在集结中 */
export function quitLobby(g: Game, p: PlayerEnt, silent = false): boolean {
  const l = all(g).find(l => l.members.some(m => m.p === p)); if (!l) return false; l.members = l.members.filter(m => m.p !== p); if (!l.members.length) { all(g).splice(all(g).indexOf(l), 1); g.release(l.realm, l.seed, l.tier); } else refresh(l); if (!silent) { svc.toast(p, '已离开集结', 'info'); const e = l.w.get<Gate>(l.gate); if (e) open(l.w, p, e); } return true;
}
export function tickLobbies(g: Game) { for (const l of [...all(g)]) { if (g.save.played >= l.until && formed(g, l)) { launch(g, l); continue; } if (Math.floor(l.until - g.save.played) !== l.tick) { l.tick = Math.floor(l.until - g.save.played); refresh(l); } } }

function launch(g: Game, l: Lobby) { depart(g, l); g.release(l.realm, l.seed, l.tier); }
function depart(g: Game, l: Lobby) {
  all(g).splice(all(g).indexOf(l), 1); for (const m of l.members) if (!valid(l, m.p) && m.p.conn) svc.toast(m.p, '你离裂门太远，未能同行', 'bad'); const ms = l.members.filter(m => valid(l, m.p)); if (!ms.length) return;
  if (!l.free) { const payer = ms.find(m => svc.count(m.p, REALM.key) >= l.tier); if (!payer || !svc.take(payer.p, REALM.key, l.tier)) { for (const m of ms) svc.toast(m.p, '符钥不足，裂门未能开启', 'bad'); return; } } else { const e = l.w.get(l.gate); if (e) e.expire = Math.min(e.expire ?? Infinity, l.w.time + 1); }
  startRealm(g, l.realm, l.tier, l.pvp, ms, undefined, l.seed);
}
/** 新建实例并送入成员（已完成付费与校验）；muts 可指定词缀（调试/测试），seed 为集结时已定下的地形种子 */
export function startRealm(g: Game, d: RealmDef, tier: number, pvp: boolean, ms: Member[], muts?: readonly string[], seed?: number): World {
  const n = g.nextId(), key = `realm:${d.id}:${tier}:${n}`, w = new World(g, key, d, seed ?? hashStr(`${g.save.seed}:${n}:${Math.round(g.save.played * 20)}`), tier); g.worlds.set(key, w); w.state.realmInit = { pvp, muts }; g.boot(w);
  const s = w.state.realm as RealmState, spawns = w.rng.shuffle(w.terrain.pois.filter(p => p.kind === 'spawn')), slot = new Map<string, number>(); for (const m of ms) { const id = !pvp ? 'P' : m.squad === 'team' ? 'S0' : `S${m.p.id}`; if (!slot.has(id)) { slot.set(id, slot.size); s.squads.set(id, { name: !pvp ? '我方' : m.squad === 'team' ? `${m.p.name} 的小队` : m.p.name, color: hue(slot.size - 1) }); } const at = spawns[slot.get(id)! % Math.max(1, spawns.length)] ?? { x: 0, z: 0 }; admit(w, s, m.p, id, at.x, at.z, m.pack); }
  const mods = [...s.muts].map(m => getMutator(m)).filter(m => !!m); for (const m of ms) { svc.toast(m.p, `「${d.name}」${roman[tier]}阶${pvp ? '·争锋' : ''}：${mods.map(x => `【${x!.name}】`).join('')}`, 'epic'); omen(w, s, m.p); } imbue(w, s); return w;
}
function admit(w: World, s: RealmState, p: PlayerEnt, squad: string, x: number, z: number, pack?: string[]) {
  const g = w.game, from = g.worldOf(p), bag: (ItemStack | null)[] = Array(REALM_BAG).fill(null); let k = 0;
  // 点了名的（没点名就是快捷栏中的）消耗品各带走一组
  for (const id of new Set(pack ?? p.save.hot)) { if (!id || k >= REALM.carry || !CARRY.has(getItem(id)?.use ?? '')) continue; let i = -1; p.save.bag.forEach((b, j) => { if (b?.id === id && (i < 0 || b.n > p.save.bag[i]!.n)) i = j; }); if (i < 0) continue; bag[k++] = p.save.bag[i]; p.save.bag[i] = null; }
  runs(g)[p.pid] = { realm: s.id, tier: s.tier, key: w.key, world: from.key, x: p.x, z: p.z }; p.realm = { squad, bag, safe: Array(REALM_BAG).fill(false), beasts: [], startedAt: 0, kills: 0 }; p.team = s.pvp ? squad : 'P';
  from.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'shadow' }); const at = landing(w, x, z, 0, 1.2, w.players.size); g.enter(p, w, at.x, at.z, at.y); p.realm.startedAt = w.time; bump(p, 'realms'); g.dirty(p, 'realm', 'bag'); svc.applyStatus(w, p, { id: 'invuln', dur: 4 }, p);
}
