/** 随行灵兽：跟随/进攻/采集/停留四模式，护卫·辅助·采集·突击四职责，光环，倒下 30 秒重生 */
import type { BeastInst, WorkKind, WorldFx } from '../../../shared/types';
import type { BeastEnt, DropEnt, Ent, NodeEnt, PlayerEnt, PlotEnt, Unit } from '../../ents';
import { getSpecies } from '../../../shared/data';
import { addMods, beastStats } from '../../../shared/formulas';
import { ELEMENT_WORLD } from '../../../shared/data/elements';
import { gameOf, svc } from '../../services';
import type { World } from '../../world';
import { alivePlayer, brain, cloneStats, d2, def, hasSt, inTele, rooted, seasoned, setMood, teles, threat, traitStats, unitStats } from './common';
import { awayFrom, goTo, stand } from './move';
import { fight, held, tickCast } from './attack';
import { alive, targetable } from './threat';

export const COMP = { hp: 2, atk: 1, def: 1.4, spi: 1.1, revive: 30, aura: 15, tele: 36, height: 2.4 };
type FSlot = 'f1' | 'f2';
interface Party { ents: Partial<Record<FSlot, BeastEnt>>; down: Map<string, number>; focus?: { id: number; t: number }; attacker?: { id: number; t: number } }
const parties = new WeakMap<PlayerEnt, Party>();
export const party = (p: PlayerEnt): Party => { let s = parties.get(p); if (!s) parties.set(p, s = { ents: {}, down: new Map() }); return s; };
const worldWith = (p: PlayerEnt): World | undefined => { for (const w of gameOf(p)?.worlds.values() ?? []) if (w.players.has(p.id)) return w; return undefined; };

/** 随行面板 = 灵兽个体 × 系数 × (1+随行强度)，饥饿时萎靡、心情好时振奋 */
function panel(p: PlayerEnt, i: BeastInst) {
  const d = getSpecies(i.sp)!, s = beastStats(i, d), k = (1 + (p.stats.mods.companion ?? 0)) * (i.hunger < 15 ? 0.75 : 1) * (i.mood > 80 ? 1.06 : i.mood < 25 ? 0.9 : 1), T = threat(i.lv), out = 1 + (T.hp - 1) * 0.55;
  return unitStats({ hp: s.hp * COMP.hp * T.atk * (1 + (seasoned(i.lv).atk - 1) * 0.6) * (1 + (k - 1) * 0.6), atk: s.atk * COMP.atk * k * out, def: s.def * COMP.def, spi: s.spi * COMP.spi * k * out }, traitStats({}, i.traits, i.mut));
}
export function syncCompanion(p: PlayerEnt, u: BeastEnt) {
  const i = u.inst; if (!i) return; const n = panel(p, i), o = u.base; if (u.lv === i.lv && Math.abs(n.maxHp - o.maxHp) < 1 && Math.abs(n.atk - o.atk) < 0.05 && Math.abs(n.spi - o.spi) < 0.05) return;
  const k = u.hp / u.stats.maxHp; u.lv = i.lv; u.base = n; u.stats = cloneStats(n); svc.refreshStats(u); u.hp = Math.max(1, u.stats.maxHp * k);
}
const beside = (w: World, p: PlayerEnt, k: number): [number, number] => { for (let t = 0; t < 6; t++) { const a = p.rot + Math.PI + (k ? 0.7 : -0.7) + t * 0.9, r = 2.2 + t * 0.2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!w.isVoid(x, z) && Math.abs(w.ground(x, z, p.y + 0.5) - p.y) < 2.5) return [x, z]; } return w.isVoid(p.x, p.z) ? [p.safePos[0], p.safePos[2]] : [p.x, p.z]; };
function recall(w: World | undefined, u: BeastEnt) { if (u.inst) u.inst.hp = Math.min(1, Math.max(0.05, u.hp / u.stats.maxHp)); if (w?.ents.has(u.id)) w.remove(u); else u.dead = true; }

/** 收回全部随行（离开世界/断线） */
export function recallAll(p: PlayerEnt, w: World) { const s = party(p); for (const k of ['f1', 'f2'] as const) { const u = s.ents[k]; if (u) { recall(w, u); s.ents[k] = undefined; } } }
/** 按 f1/f2 召出或收回随行；重复调用安全 */
export function refreshCompanions(p: PlayerEnt) {
  const w = worldWith(p), s = party(p), lo = p.save.presets[p.save.preset] ?? {}; if (!w) return;
  (['f1', 'f2'] as const).forEach((k, i) => {
    const uid = svc.slotUnlocked(p, k) ? lo[k] : undefined, inst = uid ? p.save.beasts.find(b => b.uid === uid) : undefined, ok = !!inst && !!getSpecies(inst.sp) && !(inst.wound! > 0) && !inst.at.startsWith('bld:') && !s.down.has(inst.uid) && p.conn !== null;
    let u = s.ents[k]; if (u && (!ok || u.inst !== inst || u.dead || w.get(u.id) !== u)) { recall(w.get(u.id) === u ? w : undefined, u); u = s.ents[k] = undefined; }
    if (ok && !u) {
      const [x, z] = beside(w, p, i), d = getSpecies(inst!.sp)!;
      const n = svc.spawnBeast(w, inst!.sp, inst!.lv, x, z, { mode: 'follow', inst: inst!, owner: p.id, mut: inst!.mut, shiny: inst!.shiny, scale: Math.min(1, COMP.height / d.body.size), faction: 'player', team: p.team, home: { x: p.x, z: p.z, r: 4 } });
      n.base = panel(p, inst!); n.stats = cloneStats(n.base); svc.refreshStats(n); n.hp = n.stats.maxHp * Math.max(0.3, inst!.hp); n.y = Math.max(n.y, w.ground(x, z, p.y + 0.5)); n.ai.slot = i; s.ents[k] = n; w.touch(n);
      w.fx({ f: 'magic', s: 'portal', x: n.x, y: n.y, z: n.z, el: d.element });
    } else if (u) { u.team = p.team; syncCompanion(p, u); }
  });
}
export function companionDown(w: World, u: BeastEnt) {
  const p = u.owner !== undefined ? w.players.get(u.owner) : undefined, i = u.inst; u.dead = true; w.fx({ f: 'die', id: u.id, x: u.x, y: u.y, z: u.z }); if (!p || !i) return;
  const s = party(p); s.down.set(i.uid, COMP.revive); i.hp = 0.05; i.mood = Math.max(0, i.mood - 8); for (const k of ['f1', 'f2'] as const) if (s.ents[k] === u) s.ents[k] = undefined;
  svc.toast(p, `${u.name} 倒下了，${COMP.revive} 秒后归队`, 'bad'); gameOf(p).dirty(p, 'beasts');
}
/** 每秒推进重生倒计时 */
export function tickParty(p: PlayerEnt, sec: number) { const s = party(p); let back = false; for (const [uid, t] of s.down) { if (t - sec <= 0) { s.down.delete(uid); const i = p.save.beasts.find(b => b.uid === uid); if (i) i.hp = 0.6; back = true; } else s.down.set(uid, t - sec); } if (back) refreshCompanions(p); }
/** 主人的集火目标与袭击者（由伤害事件写入） */
export function noteDamage(w: World, p: PlayerEnt, other: Unit, dealt: boolean) { party(p)[dealt ? 'focus' : 'attacker'] = { id: other.id, t: w.time }; }

const TAL = ['talisman1', 'talisman2', 'talisman3', 'talisman4'];
/** 跟随模式下对可结契的残血野兽留手，避免误杀；主人刚朝它投过契符的，更早收手 */
const spare = (w: World, p: PlayerEnt, t: Unit) => p.cmdMode !== 'attack' && t.kind === 'beast' && t.mode === 'wild' && t.hp < t.stats.maxHp * (t.ai.wooed > w.time ? 0.35 : 0.18) && TAL.some(i => svc.count(p, i) > 0);
function chooseTarget(w: World, u: BeastEnt, p: PlayerEnt): Unit | undefined {
  const s = party(p), b = brain(u), mode = p.cmdMode, at = mode === 'stay' ? u.home : p, lim = mode === 'attack' ? 26 : mode === 'stay' ? 10 : 20, ok = (t: Unit | undefined): t is Unit => targetable(u, t) && d2(t, at) < lim && !spare(w, p, t);
  if (b.taunt && w.time < b.taunt.until) { const t = w.unit(b.taunt.id); if (targetable(u, t)) return t; }
  if (mode === 'attack' && p.cmdTarget !== undefined) { const t = w.unit(p.cmdTarget); if (ok(t)) return t; if (!alive(t)) p.cmdTarget = undefined; }
  for (const f of def(u).companion.role === 'guard' ? [s.attacker, s.focus] : [s.focus, s.attacker]) if (f && w.time - f.t < 6) { const t = w.unit(f.id); if (ok(t)) return t; }
  for (const id of b.hate.keys()) { const t = w.unit(id); if (ok(t) && w.time - u.lastHurt < 5) return t; if (!alive(t)) b.hate.delete(id); }
  if (mode === 'attack') return w.nearest(p.x, p.z, 18, t => ok(t) && (t.kind !== 'beast' || t.mode !== 'wild' || t.mood === 'angry' || def(t).temper !== 'timid'));
  return w.nearest(at.x, at.z, mode === 'stay' ? 9 : 10, t => ok(t) && (t.kind === 'raider' || t.kind === 'beast') && t.mood === 'angry');
}

const GATHER: Partial<Record<WorkKind, keyof WorldFx>> = { chop: 'chop', mine: 'mine', reap: 'reap', water: 'water', grow: 'grow', power: 'charge', cool: 'chill', heat: 'heat', light: 'light' };
/** 采集作用量：由工种等级换算；没有采集工种的灵兽按元素笨拙地帮忙 */
export function gatherFx(u: BeastEnt): WorldFx {
  const d = def(u), o: WorldFx = {}, k = 1 + u.lv * 0.03; let any = false; for (const w in d.work) { const f = GATHER[w as WorkKind]; if (f) { o[f] = (0.5 + 0.5 * d.work[w as WorkKind]!) * k * (f === 'water' ? 0.3 : f === 'grow' ? 12 : 1); any ||= f === 'chop' || f === 'mine' || f === 'reap'; } }
  if (!any) { o.reap = 0.6 * k; o.chop = (o.chop ?? 0) + (ELEMENT_WORLD[d.element].chop ? 0.6 : 0.3) * k; o.mine = (o.mine ?? 0) + (ELEMENT_WORLD[d.element].mine ? 0.6 : 0.3) * k; }
  return o;
}
const useful = (e: Ent, fx: WorldFx): e is NodeEnt | PlotEnt => e.kind === 'node' ? e.hp > 0 && e.def.kind !== 'lock' && e.def.need.some(n => (fx[n] ?? 0) > 0) : e.kind === 'plot' ? !!e.crop && ((e.growth >= 1 && (fx.reap ?? 0) > 0) || (e.water < 0.25 && (fx.water ?? 0) > 0)) : false;
function findWork(w: World, u: BeastEnt, p: PlayerEnt, fx: WorldFx): Ent | undefined { let o: Ent | undefined, bd = 1e9; w.each(p.x, p.z, 18, e => { if (!useful(e, fx)) return; const d = d2(e, u) + (Math.abs(e.y - u.y) > 4 ? 20 : 0); if (d < bd) { bd = d; o = e; } }); return o; }
/** 可代为拾取的掉落：有人亲手丢下的（转交、舍弃）与正飞向别人的都不去碰 */
const findDrop = (w: World, u: BeastEnt, p: PlayerEnt, r: number): DropEnt | undefined => { let o: DropEnt | undefined, bd = 1e9; w.each(p.x, p.z, r, e => { if (e.kind !== 'drop' || e.from || e.magnet !== undefined || (e.owner !== undefined && e.owner !== p.pid) || Math.abs(e.y - p.y) > 5) return; const d = d2(e, u); if (d < bd) { bd = d; o = e; } }); return o; };

/** 采集/拾取；返回是否正在忙 */
function work(w: World, u: BeastEnt, p: PlayerEnt, dt: number, nodes: boolean): boolean {
  const b = brain(u), spd = def(u).base.spd * 1.15;
  if (w.time >= (b.workAt ?? 0)) { b.workAt = w.time + 0.7; const dr = w.time > (b.fullAt ?? 0) ? findDrop(w, u, p, 14) : undefined; b.job = dr?.id ?? (nodes ? findWork(w, u, p, gatherFx(u))?.id : undefined); }
  const e = w.get(b.job); if (!e || e.dead) { b.job = undefined; return false; }
  if (e.kind === 'drop') {
    if (goTo(w, u, dt, e.x, e.z, spd * 1.3, 1.1)) { const left = svc.give(p, e.stack.id, e.stack.n, e.stack.q) ?? 0; if (left < e.stack.n) w.fx({ f: 'magic', s: 'gather', x: e.x, y: e.y, z: e.z }); if (left > 0) { e.stack.n = left; w.touch(e); b.fullAt = w.time + 15; } else e.dead = true; b.job = undefined; }
    else if (b.stuck > 3) { b.fullAt = w.time + 5; b.job = undefined; b.stuck = 0; } return true;
  }
  const fx = gatherFx(u); if (!useful(e, fx)) { b.job = undefined; return false; }
  if (!goTo(w, u, dt, e.x, e.z, spd, Math.max(1.3, e.radius + u.radius + 0.9))) { if (b.stuck > 4) { b.job = undefined; b.stuck = 0; b.workAt = w.time + 2; } return true; }
  stand(w, u, dt, Math.atan2(e.x - u.x, e.z - u.z), 'work');
  if (w.time >= (b.hitAt ?? 0)) { b.hitAt = w.time + 1 / (1 + (p.stats.mods.companion ?? 0) * 0.5 + (p.stats.mods.harvest ?? 0) * 0.3 + Math.max(0, u.stats.mods.harvest ?? 0)); u.anim = 'work'; u.animLock = 0.4; svc.worldHit(w, u, e, fx, svc.makeCtx(u, def(u).element, { key: 'ai', ox: u.x, oy: u.y, oz: u.z, ax: e.x, ay: e.y, az: e.z })); }
  return true;
}
/** 光环与职责技能 */
function duties(w: World, u: BeastEnt, p: PlayerEnt, t: Unit | undefined) {
  const b = brain(u), d = def(u), c = d.companion, allies = () => [...w.players.values()].filter(q => alivePlayer(q) && q.team === p.team && d2(q, u) < COMP.aura);
  if (w.time >= (b.auraAt ?? 0)) { b.auraAt = w.time + 2; const k = 1 + (p.stats.mods.companion ?? 0) * 0.5, stats = addMods({}, c.aura, k); for (const q of allies()) svc.addBuff(w, q, { id: 'aura:' + u.sp, name: `${d.name}·同行`, dur: 3, stats }); syncCompanion(p, u); if (w.time - u.lastCombat > 6 && u.hp < u.stats.maxHp) u.hp = Math.min(u.stats.maxHp, u.hp + u.stats.maxHp * 0.03); }
  if (w.time < (b.dutyAt ?? 0)) return;
  if (c.role === 'guard' && t) {
    b.dutyAt = w.time + 8; for (const f of w.unitsIn(p.x, p.z, 10, f => (f.kind === 'beast' || f.kind === 'raider') && targetable(u, f) && f.mood === 'angry' || f === t)) svc.taunt(w, f, u, 3.5);
    svc.addShield(w, u, u.stats.spi * 2, 6); svc.addShield(w, p, u.stats.spi * 1.2, 5); w.fx({ f: 'magic', s: 'taunt', x: u.x, y: u.y, z: u.z, el: d.element });
  } else if (c.role === 'support') {
    const low = allies().concat().sort((x, y) => x.hp / x.stats.maxHp - y.hp / y.stats.maxHp)[0], self = u.hp / u.stats.maxHp < 0.4; if (!low || (low.hp / low.stats.maxHp > 0.92 && !self)) { b.dutyAt = w.time + 1; return; }
    b.dutyAt = w.time + 6; const tgt: Unit = self && low.hp / low.stats.maxHp > 0.5 ? u : low; svc.heal(w, u, tgt, u.stats.spi * 1.6 + tgt.stats.maxHp * 0.03); w.fx({ f: 'magic', s: 'heal', x: tgt.x, y: tgt.y, z: tgt.z, el: d.element }); if (u.animLock <= 0) { u.anim = 'attack'; u.animLock = 0.4; }
  } else if (c.role === 'assault' && t) { b.dutyAt = w.time + 10; svc.applyStatus(w, u, { id: 'might', dur: 4, power: 0.2 }, u); }
}
/** 随行正踩在敌方预警里则侧步离开 */
export function sidestep(w: World, u: BeastEnt, dt: number, spd: number): boolean {
  for (const t of teles(w)) if (t.team !== u.team && t.until > w.time && inTele(t, u.x, u.z)) { if (t.kind === 'line') { const c = Math.cos(t.rot), s = Math.sin(t.rot), side = (u.x - t.x) * c - (u.z - t.z) * s >= 0 ? 1 : -1; awayFrom(w, u, dt, u.x - c * side, u.z + s * side, spd); } else awayFrom(w, u, dt, t.x, t.z, spd); return true; }
  return false;
}

export function tickCompanion(w: World, u: BeastEnt, dt: number) {
  const p = u.owner !== undefined ? w.players.get(u.owner) : undefined; if (!p || !u.inst) { u.dead = true; return; }
  const b = brain(u), spd = Math.max(4.6, def(u).base.spd), dist = d2(u, p), dy = Math.abs(u.y - p.y);
  if (held(w, u, dt) || tickCast(w, u, dt)) return;
  const stay = p.cmdMode === 'stay'; if (stay && !b.staying) { b.staying = true; u.home = { x: u.x, z: u.z, r: 3 }; } else if (!stay) b.staying = false;
  if (!stay && (dist > COMP.tele || (dist > 9 && b.stuck > 3) || (dy > 7 && p.airborne <= 0 && b.stuck > 1) || (dist > 6 && dy > 14 && p.airborne <= 0))) { const [x, z] = beside(w, p, b.slot ?? 0); u.x = x; u.z = z; u.y = w.isVoid(p.x, p.z) ? w.ground(x, z, p.safePos[1] + 0.5) : Math.max(p.y, w.ground(x, z, p.y + 0.5)); u.vx = u.vy = u.vz = 0; b.stuck = 0; b.path = undefined; b.tgt = undefined; w.fx({ f: 'magic', s: 'portal', x, y: u.y, z, el: def(u).element }); return; }
  if (w.time >= b.retarget) { b.retarget = w.time + 0.4; b.tgt = p.cmdMode === 'gather' && w.time - u.lastHurt > 4 ? undefined : chooseTarget(w, u, p)?.id; if (b.tgt === undefined && u.mood === 'angry') setMood(w, u, undefined); }
  const t = w.unit(b.tgt), foe = targetable(u, t) ? t : undefined; duties(w, u, p, foe);
  const root = rooted(u), v = root ? 0 : spd; if (!root && sidestep(w, u, dt, spd * 1.15)) return;
  if (foe) { setMood(w, u, 'angry'); if (!hasSt(u, 'charm') && (stay ? d2(foe, u.home) < 12 : dist < 24)) { if (!fight(w, u, foe, dt, v * 1.15, 0.9)) { b.tgt = undefined; b.retarget = w.time + 2; } return; } }
  if (!stay && (p.cmdMode === 'gather' || def(u).companion.role === 'gather') && dist < 20 && work(w, u, p, dt, p.cmdMode === 'gather')) { if (b.stuck === 0 || p.cmdMode === 'gather') setMood(w, u, 'work'); return; }
  if (u.mood === 'work') setMood(w, u, undefined);
  if (stay) { if (Math.hypot(u.x - u.home.x, u.z - u.home.z) > 1.5) goTo(w, u, dt, u.home.x, u.home.z, v, 0.8); else stand(w, u, dt); return; }
  // 编队跟随：主人身后左右两侧，距离滞回避免碎步
  const a = p.rot + Math.PI + (b.slot ? 0.75 : -0.75), r = 2.4 + u.radius, fx = p.x + Math.sin(a) * r, fz = p.z + Math.cos(a) * r, fd = Math.hypot(fx - u.x, fz - u.z);
  if (b.following ? fd > 0.9 : dist > r + 2.2) { b.following = true; goTo(w, u, dt, fx, fz, root ? 0 : fd > 9 ? Math.max(spd * 1.6, 10.5) : fd > 3 ? Math.max(spd * 1.2, 8.6) : Math.max(3, spd * 0.6), 0.8); } else { b.following = false; b.stuck = 0; stand(w, u, dt); }
}
export const companionsOf = (p: PlayerEnt) => Object.values(party(p).ents).filter((e): e is BeastEnt => !!e);
