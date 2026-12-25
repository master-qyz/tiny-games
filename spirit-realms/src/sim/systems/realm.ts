/** 秘境系统（搜打撤）：实例创建、集结、搜索、撤离、阶段推进、断线与关闭。实现见 realm/ 目录 */
import type { ItemStack, RealmDef, RealmId } from '../../shared/types';
import type { RealmHud } from '../../shared/protocol';
import type { PlayerEnt } from '../ents';
import type { Game } from '../game';
import type { System, World } from '../world';
import { svc } from '../services';
import { alive } from './progress/priv';
import { precious } from './progress/bag';
import { lockWeather } from './worlds/weather';
import { spill } from './worlds/places';
import { REALM, realmLevel, rs, runs, type RealmState, type Run } from './realm/state';
import { circle, direct, guardDown, placeFoes } from './realm/director';
import { keepPass, placeContainers, stopSearch, tickSearch } from './realm/containers';
import { bagValue, placeExits, syncExits, tickExtract } from './realm/exits';
import { enter, quitLobby, tickLobbies } from './realm/lobby';
import { fail, failAbsent, split, succeed, tellDead } from './realm/settle';
import { landing } from './worlds/travel';
import './realm/loot';

function create(w: World, pvp: boolean): RealmState {
  const def = w.def as RealmDef, pool = [...def.mutators], n = w.tier <= 1 ? 1 : w.tier <= 3 ? w.rng.int(1, 2) : w.rng.int(2, 3), muts = new Set<string>(w.state.realmInit?.muts ?? []); if (!muts.size) while (muts.size < n && pool.length) muts.add(pool.splice(w.rng.int(0, pool.length - 1), 1)[0]);
  const dur = def.dur * (muts.has('collapse') ? 0.75 : 1), s: RealmState = {
    def, id: def.id as RealmId, tier: w.tier, lv: realmLevel(def, w.tier), pvp, dur, shrinkAt: dur * (muts.has('collapse') ? 0.35 : REALM.shrink), muts, phase: 'calm', cx: 0, cz: 0, r: w.terrain.half * 1.5, end: { x: 0, z: 0 },
    exits: [], guards: [], raiders: [], squads: new Map(), absent: new Map(), waveAt: 45, dreamAt: 40, surgeAt: 20, rockAt: 0, mimics: new Set(), hoard: new Map(), exclusiveAt: dur * 0.25, warned: new Set(),
  };
  w.state.realm = s; if (muts.has('fog')) lockWeather(w, 'fog'); placeExits(w, s); placeContainers(w, s); placeFoes(w, s); circle(w, s); return s;
}
function hud(w: World, s: RealmState, p: PlayerEnt): RealmHud {
  const r = p.realm!, rank = (id: string) => id === r.squad ? 0 : s.raiders.includes(id) ? 2 : 1, order = [...s.squads].sort((a, b) => rank(a[0]) - rank(b[0])), alivePlayers = (id: string) => [...w.players.values()].filter(o => o.realm?.squad === id && o.hp > 0).length, raiders = new Map<string, number>(); for (const u of w.units.values()) if (u.kind === 'raider' && u.hp > 0) raiders.set(u.squad, (raiders.get(u.squad) ?? 0) + 1);
  return { realm: s.id, tier: s.tier, left: Math.max(0, Math.round(s.dur - w.time)), phase: s.phase, cx: Math.round(s.cx * 10) / 10, cz: Math.round(s.cz * 10) / 10, r: Math.round(s.r * 10) / 10, mutators: [...s.muts], bag: r.bag, safe: r.safe, value: bagValue(p), pvp: s.pvp || undefined,
    beasts: r.beasts.map(b => b.uid), caught: r.beasts.map(b => ({ uid: b.uid, sp: b.sp, lv: b.lv, mut: b.mut, shiny: b.shiny || undefined })), extracts: s.exits.map(e => ({ id: e.ent.id, x: e.ent.x, z: e.ent.z, name: e.name, state: e.ent.data.state, note: e.ent.data.note })),
    squads: order.map(([id, q]) => ({ name: q.name, color: q.color, alive: s.raiders.includes(id) ? raiders.get(id) ?? 0 : alivePlayers(id) })), extracting: r.extracting ? { id: r.extracting.id, left: Math.round(r.extracting.left * 10) / 10, total: REALM.extract } : undefined };
}
/** 每局每 tick 一次：集结倒计时、断线超时、空实例关闭（与具体世界无关） */
const swept = new WeakMap<Game, number>();
function sweep(g: Game) {
  if (swept.get(g) === g.tickN) return; swept.set(g, g.tickN); tickLobbies(g); if (g.tickN % 20 !== 13) return;
  for (const w of [...g.worlds.values()]) { const s = rs(w); if (!s) continue; for (const [pid, a] of s.absent) if (g.save.played - a.at >= REALM.absent) { s.absent.delete(pid); failAbsent(g, w, a, pid); } if (!w.players.size && !s.absent.size) g.closeWorld(w); }
}
/** 服务器要停了：秘境实例不存盘，把每个人（含刚掉线的）身上的东西记进凭据，重开后原样归还 */
function halt(g: Game) {
  for (const w of g.worlds.values()) {
    const s = rs(w); if (!s) continue; const all = [...w.players.values()].flatMap(p => p.realm ? [[p.pid, p.realm] as const] : []).concat([...s.absent].map(([k, a]) => [k, a.rp] as const));
    for (const [pid, r] of all) { const run = runs(g)[pid], me = g.save.players[pid]; if (!run || run.dead || !me) continue; run.kept = r.bag.filter((i): i is ItemStack => !!i && i.n > 0); run.halt = r.beasts; me.world = run.world; me.x = run.x; me.z = run.z; me.y = 0; }
  }
}
function bringBack(g: Game, p: PlayerEnt, run: Run) {
  for (const w of g.worlds.values()) rs(w)?.absent.delete(p.pid);
  delete runs(g)[p.pid]; for (const i of run.kept ?? []) svc.giveOrDrop(p, i.id, i.n, i.q, true); for (const b of run.halt ?? []) svc.giveBeast(p, b, 'capture'); g.dirty(p, 'realm', 'bag', 'beasts', 'profile');
  svc.toast(p, '与服务器的联系断了一阵，裂门把你和这一趟的收获一并送了回来', 'good');
}
/** 重连：60 秒内回到原处；否则判负 */
function rejoin(g: Game, p: PlayerEnt) {
  const run = runs(g)[p.pid]; if (!run) return; if (run.halt && !run.dead) return bringBack(g, p, run); const w = g.worlds.get(run.key), s = w && rs(w), a = s?.absent.get(p.pid);
  if (!run.dead && w && s && a && g.save.played - a.at < REALM.absent) {
    s.absent.delete(p.pid); p.realm = a.rp; p.team = a.team; a.rp.search = undefined; a.rp.extracting = undefined; g.enter(p, w, a.x, a.z, a.y); p.hp = Math.min(p.stats.maxHp, Math.max(1, a.hp)); p.sp = a.sp; svc.applyStatus(w, p, { id: 'invuln', dur: 3 }, p); g.dirty(p, 'realm', 'bag'); svc.toast(p, '你重新回到了秘境之中', 'good'); return;
  }
  if (!run.dead) {
    s?.absent.delete(p.pid); failAbsent(g, w ?? null, a ?? null, p.pid);
    if (!w && g.save.worlds.some(k => k === run.world)) { const home = g.world(run.world), at = landing(home, run.x, run.z, 0, 0.5, home.players.size); g.enter(p, home, at.x, at.z, at.y); }   // 房间曾关闭：回到入境之处
  }
  tellDead(g, p);
}

export const realmSystem: System = {
  id: 'realm',
  register(g) {
    g.on('realm', (p, c, w) => {
      if (c.op === 'enter') return enter(w, p, c); if (c.op !== 'abandon') return; if (quitLobby(g, p)) return; const s = rs(w); if (s && p.realm) fail(w, s, p, '主动放弃');
    });
    g.on('safe', (p, c) => {
      const r = p.realm, i = c.slot; if (!r || !Number.isInteger(i) || i < 0 || i >= r.safe.length) return; if (r.safe[i]) r.safe[i] = false;
      else { if (r.bag[i] && precious(r.bag[i]!.id)) return svc.toast(p, '关键之物无法保险，只能亲手带出去', 'bad'); if (r.safe.filter(Boolean).length >= p.save.safe) return svc.toast(p, `保险格已用满（${p.save.safe}）`, 'bad'); r.safe[i] = true; } g.dirty(p, 'realm');
    });
    g.bus.on('join', ({ p }) => rejoin(g, p)); g.bus.on('halt', () => halt(g));
    g.bus.on('leave', ({ p }) => {
      quitLobby(g, p, true); if (!p.realm) return; const w = g.worldOf(p), s = rs(w), run = runs(g)[p.pid]; if (!s || !run) { p.realm = undefined; return; }
      const a = { pid: p.pid, rp: p.realm, at: g.save.played, x: p.x, y: p.y, z: p.z, hp: p.hp, sp: p.sp, team: p.team }; p.save.world = run.world; p.save.x = run.x; p.save.z = run.z; p.save.y = 0;
      if (p.downed !== undefined || p.hp <= 0) { failAbsent(g, w, a, p.pid); p.hp = p.stats.maxHp * 0.5; p.downed = undefined; } else { s.absent.set(p.pid, a); for (const o of w.players.values()) if (o !== p && o.realm) svc.toast(o, `${p.name} 失去联系，${REALM.absent} 秒内未归即视为阵亡`, 'bad'); }
    });
    g.bus.on('kill', ({ w, victim, players }) => {
      const s = rs(w); if (!s) return; if (victim.kind === 'beast' || victim.kind === 'raider') for (const p of players) if (p.realm) p.realm.kills++; const gd = s.guards.find(q => q.ent === victim.id); if (gd) { guardDown(w, s, gd, victim); syncExits(w, s); }
      const h = s.hoard.get(victim.id); if (h) { s.hoard.delete(victim.id); spill(w, victim, h); }
    });
    g.bus.on('cast', ({ w, p }) => { if (p.realm?.search) stopSearch(w, p, '搜索中断'); });
  },
  init(w) { if (w.tier) create(w, !!w.state.realmInit?.pvp); },
  tick(w, dt) {
    const g = w.game; sweep(g); const s = rs(w); if (!s) return; direct(w, s);
    for (const p of [...w.players.values()]) { if (!p.realm) continue; tickSearch(w, p, dt); if (tickExtract(w, s, p, dt)) succeed(w, s, p, s.exits.find(e => e.ent.id === p.realm?.extracting?.id)?.name ?? '撤离点'); }
    if (g.tickN % 20 === 9) { syncExits(w, s); keepPass(w, s); if (w.time >= s.dur) for (const p of [...w.players.values()]) if (p.realm) fail(w, s, p, '未能在崩塌前撤离'); }
    for (const p of w.players.values()) if (p.realm && (g.tickN % 20 === p.id % 20 || p.dirty.has('realm') || !p.realm.hud)) { p.realm.hud = hud(w, s, p); g.dirty(p, 'realm'); const run = runs(g)[p.pid]; if (run) run.kept = split(p.realm, p.save.safe).kept.map(i => ({ ...i })); }
    for (const p of [...w.players.values()]) if (!p.realm && alive(p) && !g.save.worlds.some(k => k === w.key)) { const h = g.world('verdant'), at = h.terrain.pois.find(q => q.kind === 'spawn') ?? { x: 0, z: 0 }; g.enter(p, h, at.x, at.z); }   // 兜底：结算后不应仍滞留秘境
  },
};
