/** 掠夺者 AI：巡行→搜容器→撤离；遇敌走位放技、闪避、撤退疗伤。游方幻灵师使用同一套战斗，但点到为止 */
import type { ActiveSlot, CompiledSkill, SkillOp } from '../../../shared/types';
import { ATTACH } from '../../../shared/data/attach';
import { aimGuard, lightPart } from '../attach';
import { ACTIVE_SLOTS } from '../../../shared/types';
import { DT, MORPH, RISE, ULT_MAX } from '../../../shared/constants';
import { mustSpecies } from '../../../shared/data';
import { compileLoadout } from '../../../shared/morph/compile';
import { clamp } from '../../../shared/math';
import type { ChestEnt, Ent, PlayerEnt, RaiderEnt, Unit } from '../../ents';
import { svc } from '../../services';
import type { World } from '../../world';
import { alivePlayer, brain, d2, hasSt, inTele, rooted, setMood, setState, teles } from './common';
import { animOf, held, holdOf, teleOf, tickCast, windup } from './attack';
import { awayFrom, drive, goTo, randomSpot, stand } from './move';
import { sight } from './nav';
import { addHate, alive, clearHate, scanDecoys, targetable, topTarget } from './threat';

/** qi=缠斗时每秒攒多少真气（攒满 100 便变身，约莫一分钟） */
export const RAIDER = { see: 22, hear: 9, extract: 8, flee: 0.28, mul: [0, 0.42, 0.55, 0.7], qi: 1.5 };
const squadOf = (w: World, u: RaiderEnt) => { const o: RaiderEnt[] = []; for (const e of w.units.values()) if (e.kind === 'raider' && e.squad === u.squad && e !== u && e.hp > 0 && !e.dead) o.push(e); return o; };
export const say = (w: World, u: Unit, text: string, color = '#ffd9a0') => w.fx({ f: 'text', x: u.x, y: u.y + u.height + 0.5, z: u.z, text, color });

/** 技能的大致有效距离与用途 */
interface Use { reach: number; kind: 'hit' | 'help' | 'move' }
function useOf(sk: CompiledSkill): Use {
  const scan = (ops: SkillOp[]): number => { let r = 0; for (const o of ops) { const aim = o.at === 'aim' || o.at === 'target' ? o.range ?? 12 : 0; switch (o.op) { case 'melee': r = Math.max(r, o.reach); break; case 'proj': r = Math.max(r, o.pattern === 'rain' ? (o.range ?? 12) : Math.min(o.dist, 22)); break; case 'beam': r = Math.max(r, o.length * 0.85); break; case 'nova': r = Math.max(r, aim + o.radius * 0.8); break; case 'zone': case 'trap': case 'summon': r = Math.max(r, o.at === 'self' ? 5 : o.range ?? 12); break; case 'orbit': r = Math.max(r, o.radius + 1.5, o.release ? 12 : 0); break; case 'chain': r = Math.max(r, o.range ?? 10); break; case 'dash': r = Math.max(r, o.payload || o.onEnd ? o.dist : 0); break; } } return r; };
  const r = scan(sk.ops), move = sk.ops.some(o => o.op === 'dash' || o.op === 'blink' || o.op === 'launch');
  return move ? { reach: Math.max(r, 7), kind: 'move' } : r > 0 && sk.key !== 'armor' ? { reach: clamp(r, 2, 20), kind: 'hit' } : { reach: r || 8, kind: 'help' };
}
const uses = new WeakMap<CompiledSkill, Use>(); const use = (s: CompiledSkill) => { let u = uses.get(s); if (!u) uses.set(s, u = useOf(s)); return u; };

function castSkill(w: World, u: RaiderEnt, key: ActiveSlot, t: { x: number; y: number; z: number; id?: number }, quick = false) {
  const sk = u.compiled.skills[key]!, b = brain(u), g = w.game.save.rules.difficulty, rot = Math.atan2(t.x - u.x, t.z - u.z), dist = Math.hypot(t.x - u.x, t.z - u.z), us = use(sk);
  b.cd[key] = w.time + Math.max(3, sk.cd * 1.25) / (u.ultOn ? MORPH.flow : 1); const wind = quick ? 0.12 : Math.max(0.45, sk.cast); b.next = w.time + wind + w.rng.range(0.7, 1.3);
  const guard = u.guard, uid = guard?.parts.find(q => q.sp === sk.species)?.uid;
  w.fx({ f: 'cast', src: u.id, key, anim: sk.anim, dur: wind, name: sk.name }, u.x, u.z); const tele = guard ? teleOf(sk.ops, us.reach) ?? { at: 'self' as const, kind: 'circle' as const, size: 3 } : us.kind === 'hit' ? teleOf(sk.ops, us.reach) : null;
  windup(w, u, wind, tele && { ...tele, size: Math.min(tele.size, 14) }, t.x, t.y, t.z, rot, () => {
    if (guard && uid) {
      if (!guard.parts.some(q => q.uid === uid)) { guard.beat = w.time; return; }
      lightPart(w, u, uid);
    }
    svc.castOps(w, u, sk.ops, svc.makeCtx(u, sk.element, { key, atk: sk.atk, spi: sk.spi, procs: sk.procs, mul: guard ? ATTACH.skillMul : RAIDER.mul[g] ?? 0.55, skillId: `${sk.species ?? 'raider'}.${key}`, species: sk.species, ax: t.x, ay: t.y, az: t.z, rot, target: t.id, ox: u.x, oy: u.y, oz: u.z }));
    if (sk.hpCost) u.hp = Math.max(1, u.hp * (1 - sk.hpCost * 0.5));
  }, holdOf(sk.ops));
}
function basic(w: World, u: RaiderEnt, t: Unit) {
  const c = u.compiled.basic, b = brain(u), i = (b.combo = ((b.combo ?? -1) + 1) % c.combo.length), step = c.combo[i], rot = Math.atan2(t.x - u.x, t.z - u.z), g = w.game.save.rules.difficulty;
  b.basicAt = w.time + step.dur * 1.35 + (i === c.combo.length - 1 ? 0.7 : 0.15); w.fx({ f: 'cast', src: u.id, key: 'attack', anim: step.anim ?? animOf(step.ops), dur: step.dur, i }, u.x, u.z);
  windup(w, u, Math.max(0.16, step.dur * 0.4), null, t.x, t.y, t.z, rot, () => { svc.castOps(w, u, step.ops, svc.makeCtx(u, c.element, { key: 'basic', atk: c.atk, spi: u.stats.spi, procs: c.procs, mul: u.guard ? ATTACH.basicMul : RAIDER.mul[g] ?? 0.55, ax: t.x, ay: t.y, az: t.z, rot, target: t.id, ox: u.x, oy: u.y, oz: u.z })); });
}
/** 变身：与玩家同一套规矩、同一套动作。真气只在缠斗里攒，四主位不足两只的攒了也用不上；切磋点到为止，不变 */
function ascend(w: World, u: RaiderEnt, t: Unit): boolean {
  const b = brain(u), c = u.compiled.ult; if (!c || !b.kit || b.duel || u.ultOn || hasSt(u, 'silence')) return false; const at = u.vy !== 0 ? RISE.leap : 0, rise = RISE.land - at + DT;
  u.ultOn = { left: MORPH.sec, sp: c.lead, rise }; b.qi = 0; b.cd = {}; b.cast = b.dodge = undefined; b.next = w.time + RISE.free - at + DT; b.basicAt = Math.max(b.basicAt ?? 0, b.next); u.compiled = compileLoadout(b.kit.insts, b.kit.lo, { playerLv: u.lv, ult: true }); b.reach = undefined;
  svc.addBuff(w, u, { id: 'ult', name: '变身', dur: MORPH.sec + rise, stats: c.stats }); svc.applyStatus(w, u, { id: 'invuln', dur: RISE.end - at + DT }, u); w.touch(u); u.anim = 'idle'; u.animLock = 0; u.rot = Math.atan2(t.x - u.x, t.z - u.z);
  w.fx({ f: 'ult', src: u.id, sp: c.lead, at: at || undefined }, u.x, u.z); w.fx({ f: 'cast', src: u.id, key: 'ult', anim: 'raise', dur: 0.2, name: c.name }, u.x, u.z); return true;
}
/** 动作里站定盯着对手，触地那一刻放开场一击 */
function rising(w: World, u: RaiderEnt, dt: number) {
  const b = brain(u), o = u.ultOn!, c = u.compiled.ult!, t = w.unit(b.tgt), rot = t ? Math.atan2(t.x - u.x, t.z - u.z) : u.rot, d = t ? 0 : 4; b.cast = b.dodge = undefined; stand(w, u, dt, rot); if ((o.rise! -= dt) > 1e-6) return; o.rise = undefined;
  svc.castOps(w, u, c.start, svc.makeCtx(u, mustSpecies(c.lead).element, { key: 'ult', atk: c.atk, spi: c.spi, mul: RAIDER.mul[w.game.save.rules.difficulty] ?? 0.55, skillId: `${c.lead}.ult`, species: c.lead, ax: (t ?? u).x + Math.sin(rot) * d, ay: (t ?? u).y, az: (t ?? u).z + Math.cos(rot) * d, rot, target: t?.id, ox: u.x, oy: u.y, oz: u.z }));
}
function calm(w: World, u: RaiderEnt) { const b = brain(u); u.ultOn = undefined; u.compiled = compileLoadout(b.kit.insts, b.kit.lo, { playerLv: u.lv }); b.reach = undefined; w.touch(u); w.fx({ f: 'ult', src: u.id, sp: null }, u.x, u.z); }
const basicReach = (u: RaiderEnt) => { const b = brain(u); if (b.reach === undefined) { const o = u.compiled.basic.combo[0]?.ops ?? []; b.reach = o.reduce((m: number, q) => Math.max(m, q.op === 'melee' ? q.reach : q.op === 'proj' ? Math.min(q.dist, 16) : q.op === 'beam' ? q.length : q.op === 'chain' ? q.range ?? 9 : 0), 0) || 2.4; } return b.reach as number; };

/** 侧闪：短冲刺 + 0.25 秒无敌 */
function dodge(w: World, u: RaiderEnt, rot: number) {
  const b = brain(u); b.dodgeAt = w.time + w.rng.range(3, 5.5) - Math.min(1.5, u.lv * 0.03); b.cast = undefined; u.vx = Math.sin(rot) * 25; u.vz = Math.cos(rot) * 25; u.anim = 'dodge'; u.animLock = 0.3; svc.applyStatus(w, u, { id: 'invuln', dur: 0.25 }, u); b.next = Math.max(b.next, w.time + 0.35);
}
/** 玩家施法时预判闪避（由 cast 事件触发） */
export function onPlayerCast(w: World, p: PlayerEnt) {
  w.each(p.x, p.z, 18, e => {
    if (e.kind !== 'raider' || e.hp <= 0 || e.guard) return; const b = brain(e); if (w.time < (b.dodgeAt ?? 0) || b.dodge || !svc.hostile(e, p)) return; const a = Math.atan2(e.x - p.x, e.z - p.z), off = Math.abs(((p.aim.rot - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI), near = Math.hypot(p.aim.x - e.x, p.aim.z - e.z) < 5;
    if ((off < 0.5 || near) && w.rng.chance(clamp(0.28 + e.lv * 0.009, 0.28, 0.72))) b.dodge = { at: w.time + w.rng.range(0.08, 0.22), rot: a + (w.rng.chance(0.5) ? 1.5 : -1.5) };
  });
}
function evade(w: World, u: RaiderEnt): boolean {
  const b = brain(u); if (b.dodge && w.time >= b.dodge.at) { const r = b.dodge.rot; b.dodge = undefined; if (!rooted(u)) { dodge(w, u, r); return true; } }
  if (w.time < (b.dodgeAt ?? 0) || rooted(u)) return false;
  for (const t of teles(w)) if (t.team !== u.team && t.until - w.time < 0.45 && inTele(t, u.x, u.z, 0.3)) { dodge(w, u, t.kind === 'line' ? t.rot + ((u.x - t.x) * Math.cos(t.rot) - (u.z - t.z) * Math.sin(t.rot) >= 0 ? 1.57 : -1.57) : Math.atan2(u.x - t.x, u.z - t.z) || t.rot); return true; }
  return false;
}

/** 索敌：看见或听见敌对玩家/其他小队；发现后全队共享 */
function perceive(w: World, u: RaiderEnt) {
  const b = brain(u); if (b.duel) return; let found: Unit | undefined, bd = 1e9;
  for (const p of w.players.values()) { if (!targetable(u, p)) continue; const d = d2(u, p), quiet = p.moveAnim === 'idle' ? 0.6 : 1; if (d < bd && (d < RAIDER.hear * quiet || (d < RAIDER.see && Math.cos(Math.atan2(p.x - u.x, p.z - u.z) - u.rot) > -0.1 && sight(w, u.x, u.y, u.z, p.x, p.y, p.z)))) { bd = d; found = p; } }
  if (!found && w.time > (b.rivalAt ?? 0)) { b.rivalAt = w.time + 3; found = w.nearest(u.x, u.z, 14, e => e.kind === 'raider' && targetable(u, e) && sight(w, u.x, u.y, u.z, e.x, e.y, e.z)); }
  if (!found) return; if (!b.hate.size) { say(w, u, w.rng.pick(['有肥羊！', '把灵囊留下！', '别动，打劫。', '嘘……来客人了。', '见者有份！']), '#ff9a7a'); w.fx({ f: 'sfx', s: 'raider_alert', x: u.x, y: u.y, z: u.z }); }
  if (!b.hate.has(found.id)) { addHate(u, found, 3); for (const m of squadOf(w, u)) if (d2(m, u) < 30 && !brain(m).hate.has(found.id)) addHate(m, found, 2); } b.seenAt = w.time;
}

function battle(w: World, u: RaiderEnt, t: Unit, dt: number, spd: number) {
  const b = brain(u), dist = d2(u, t) - t.radius, face = Math.atan2(t.x - u.x, t.z - u.z), hp = u.hp / u.stats.maxHp, br = basicReach(u), sil = hasSt(u, 'silence'); b.tgt = t.id; setMood(w, u, 'angry'); b.qi = Math.min(ULT_MAX, (b.qi ??= w.rng.range(0, 40)) + dt * RAIDER.qi); if (b.qi >= ULT_MAX && w.time >= b.next && dist < 12 && ascend(w, u, t)) return;
  if (w.time >= b.next && !sil) for (const k of [...ACTIVE_SLOTS].sort(() => w.rng.next() - 0.5)) {
    const sk = u.compiled.skills[k]; if (!sk || w.time < (b.cd[k] ?? 0)) continue; const s = use(sk), ok = s.kind === 'hit' ? dist < s.reach * 0.95 : s.kind === 'help' ? w.time - u.lastHurt < 2.5 && hp < 0.85 : dist > br + 2 && dist < s.reach + 6;
    if (!ok || (dist > 4 && s.kind !== 'help' && !sight(w, u.x, u.y, u.z, t.x, t.y, t.z))) continue; const lead = clamp(dist / 26, 0, 0.5), v = t.kind === 'player' ? { x: 0, z: 0 } : { x: t.vx, z: t.vz };
    castSkill(w, u, k, { x: t.x + v.x * lead, y: t.y, z: t.z + v.z * lead, id: t.id }); return;
  }
  if (dist < br * 0.95 && w.time >= (b.basicAt ?? 0) && w.time >= b.next - 0.6 && u.compiled.basic.combo.length && (dist < 4 || sight(w, u.x, u.y, u.z, t.x, t.y, t.z))) { basic(w, u, t); return; }
  const ranged = br > 6, want = ranged ? br * 0.72 : Math.max(1.1, br * 0.7);
  if (dist > want + (ranged ? 2 : 0.4) || (ranged && !sight(w, u.x, u.y, u.z, t.x, t.y, t.z))) { goTo(w, u, dt, t.x, t.z, spd, ranged ? 1 : want * 0.9 + t.radius); return; }
  if (ranged && dist < br * 0.35) { awayFrom(w, u, dt, t.x, t.z, spd * 0.85, face); return; }
  const s = face + (b.side > 0 ? 1.57 : -1.57); drive(w, u, dt, Math.sin(s), Math.cos(s), spd * 0.55, face); if (w.rng.chance(dt * 0.7)) b.side = -b.side as 1 | -1;
}

const exits = (w: World): { x: number; z: number; id?: number }[] => { const o: { x: number; z: number; id?: number }[] = []; for (const e of w.ents.values()) if (e.kind === 'extract' && e.data.state !== 'locked') o.push({ x: e.x, z: e.z, id: e.id }); return o.length ? o : w.terrain.pois.filter(p => p.kind === 'extract').map(p => ({ x: p.x, z: p.z })); };
/** 搜刮：取走容器中一部分（留下残羹）；空容器按秘境战利品表补一件 */
function plunder(w: World, u: RaiderEnt, c: ChestEnt) {
  const l = c.items.map((s, i) => ({ s, i })).filter(q => q.s), n = Math.min(l.length, w.rng.int(1, 3)); for (let k = 0; k < n; k++) { const q = l.splice(w.rng.int(0, l.length - 1), 1)[0]; u.loot.push({ ...q.s! }); c.items[q.i] = null; }
  if (!n && w.tier) { const s = svc.rollLoot(w, w.tier, 0); if (s) u.loot.push(s); } if (!c.items.some(Boolean)) c.opened = true; c.searched = Math.max(c.searched, 1); w.touch(c); w.fx({ f: 'sfx', s: 'chest', x: c.x, y: c.y, z: c.z });
}
const taken = (w: World, id: number, u: RaiderEnt) => { for (const e of w.units.values()) if (e.kind === 'raider' && e !== u && e.ai.chest === id) return true; return false; };
function errand(w: World, u: RaiderEnt, dt: number, spd: number) {
  const b = brain(u), walk = spd * 0.62; setMood(w, u, undefined);
  if (w.time - u.lastHurt > 6 && u.hp < u.stats.maxHp) u.hp = Math.min(u.stats.maxHp, u.hp + u.stats.maxHp * 0.03 * dt);
  const mates = squadOf(w, u), lead = mates.find(m => brain(m).lead), greedy = b.greed ??= w.rng.int(4, 8), left = b.leaveAt ??= w.time + w.rng.range(240, 420), out = w.tier > 0 && (u.loot.length >= greedy || w.time > left || (lead && brain(lead).st === 'extract'));
  if (out || b.st === 'extract') {
    if (b.st !== 'extract') { setState(w, u, 'extract'); say(w, u, '风紧，扯呼！'); b.exit = undefined; }
    const ex = (b.exit ??= exits(w).sort((p, q) => d2(p, u) - d2(q, u))[0]); if (!ex) { u.dead = true; return; }
    if (!goTo(w, u, dt, ex.x, ex.z, spd * 0.85, 2)) { b.chan = 0; if (b.stuck > 12) { b.exit = exits(w).filter(e => e.x !== ex.x || e.z !== ex.z)[0] ?? ex; b.stuck = 0; } return; }
    b.chan = (b.chan ?? 0) + dt; u.anim = 'work'; if (b.chan >= RAIDER.extract) { w.fx({ f: 'magic', s: 'portal', x: u.x, y: u.y, z: u.z }); for (const p of w.players.values()) if (d2(p, u) < 45) svc.toast(p, `${u.name} 带着 ${u.loot.length} 件战利品撤离了！`, 'bad'); u.dead = true; } return;
  }
  if (lead && !b.lead && d2(lead, u) > 9) { goTo(w, u, dt, lead.x, lead.z, spd * 0.95, 3); return; }
  const c = w.get<ChestEnt>(b.chest);
  if (c && c.kind === 'chest' && !c.opened && !c.dead) {
    if (!goTo(w, u, dt, c.x, c.z, walk, 1.7)) { b.chan = 0; if (b.stuck > 8) { (b.skip ??= new Set()).add(c.id); b.chest = undefined; b.stuck = 0; } return; }
    stand(w, u, dt, Math.atan2(c.x - u.x, c.z - u.z), 'work'); b.chan = (b.chan ?? 0) + dt; if (b.chan > 4.5) { plunder(w, u, c); (b.skip ??= new Set()).add(c.id); b.chest = undefined; b.chan = 0; } return;
  }
  b.chest = undefined;
  if (w.time > (b.lookAt ?? 0)) { b.lookAt = w.time + 2.5; let bd = 1e9, f: Ent | undefined; w.each(u.x, u.z, lead && !b.lead ? 14 : 40, e => { if (e.kind !== 'chest' || e.opened || b.skip?.has(e.id) || taken(w, e.id, u)) return; const d = d2(e, u); if (d < bd) { bd = d; f = e; } }); if (f) { b.chest = f.id; b.chan = 0; b.stuck = 0; return; } }
  if (lead && !b.lead) { const a = b.seed; goTo(w, u, dt, lead.x + Math.sin(a) * 2.5, lead.z + Math.cos(a) * 2.5, walk * 1.2, 1.5); return; }
  if (b.gx === undefined || w.time > (b.roamAt ?? 0) || b.stuck > 6) {
    b.stuck = 0; b.roamAt = w.time + 45; const l = w.tier ? w.terrain.pois.filter(p => p.kind === 'container' || p.kind === 'ruin' || p.kind === 'camp' || p.kind === 'chest') : [], far = l.filter(p => { const d = d2(p, u); return d > 18 && d < 90; }), q = far.length ? w.rng.pick(far) : undefined, s = q ? [q.x, q.z] : randomSpot(w, u, w.tier ? u.x : b.hx ?? u.x, w.tier ? u.z : b.hz ?? u.z, w.tier ? 35 : 10); if (s) { b.gx = s[0]; b.gz = s[1]; }
  }
  if (b.gx !== undefined && goTo(w, u, dt, b.gx, b.gz!, walk, 1.5)) { b.gx = undefined; b.roamAt = w.time + w.rng.range(1, 4); }
}

// 节拍优先于普通攻击的收招。只剩辅助或位移也要轮到，不能等受伤、拉远才放。
function guardBattle(w: World, u: RaiderEnt, dt: number) {
  const g = u.guard!, b = brain(u);
  if (g.lit && w.time >= g.until - 1e-6) { g.lit = undefined; w.touch(u); }
  const p = [...w.players.values()].find(q => alivePlayer(q) && (d2(q, u) < (g.beat === undefined ? 8 : 21) || w.time - u.lastHurt < 5));
  if (!p) { g.beat = undefined; b.cast = undefined; setMood(w, u, undefined); stand(w, u, dt); return; }
  if (p.attach?.tour === 'robHit' || p.attach?.tour === 'robUse') { stand(w, u, dt, Math.atan2(p.x - u.x, p.z - u.z)); return; }
  aimGuard(p, u); setMood(w, u, 'angry'); b.tgt = p.id;
  g.beat ??= w.time + .8;
  if (w.time >= g.beat - 1e-6) {
    const n = g.parts.length, keys = ACTIVE_SLOTS.filter(k => u.compiled.skills[k]);
    const fresh = keys.filter(k => u.compiled.skills[k]!.species !== g.previous);
    const ready = (fresh.length ? fresh : keys).filter(k => w.time >= (b.cd[k] ?? 0));
    const k = w.rng.pick(ready.length ? ready : fresh.length ? fresh : keys);
    g.previous = u.compiled.skills[k]!.species;
    castSkill(w, u, k, { id: p.id, x: p.x, y: p.y, z: p.z });
    b.cd[k] = w.time + u.compiled.skills[k]!.cd * n / 4;
    g.beat = w.time + ATTACH.beat[3 - n]; return;
  }
  if (tickCast(w, u, dt)) return;
  const d = d2(p, u), face = Math.atan2(p.x - u.x, p.z - u.z);
  if (d > 2.2 && !rooted(u)) goTo(w, u, dt, p.x, p.z, 4.8, 1.7);
  else if (d < basicReach(u) + p.radius && w.time >= (b.basicAt ?? 0) && g.beat - w.time > .55) basic(w, u, p);
  else stand(w, u, dt, face);
}

export function tickRaider(w: World, u: RaiderEnt, dt: number) {
  if (u.guard) return guardBattle(w, u, dt);
  const b = brain(u), spd = (b.spd ??= 5.2 + Math.min(1.4, u.lv * 0.025));
  if (u.ultOn?.rise !== undefined) return rising(w, u, dt); if (u.ultOn && (u.ultOn.left -= dt) <= 0) calm(w, u);
  if (held(w, u, dt)) { b.dodge = undefined; return; }
  if (hasSt(u, 'fear') || hasSt(u, 'charm')) { b.cast = undefined; const t = topTarget(w, u, 30); if (t && hasSt(u, 'fear')) awayFrom(w, u, dt, t.x, t.z, rooted(u) ? 0 : spd); else stand(w, u, dt); return; }
  if (evade(w, u)) { stand(w, u, dt); return; }
  if (tickCast(w, u, dt)) return;
  if (w.time >= b.retarget) { b.retarget = w.time + 0.4 + (b.seed % 5) * 0.03; perceive(w, u); scanDecoys(w, u); }
  const v = rooted(u) ? 0 : spd, t = b.hate.size ? topTarget(w, u, b.st === 'extract' ? 16 : 34) : undefined, hp = u.hp / u.stats.maxHp;
  if (b.duel && duel(w, u, t, dt)) return;
  if (t) {
    b.seenAt = w.time; b.chan = 0;
    if (!b.duel && hp < RAIDER.flee && (b.fled ?? 0) < 2 && b.st !== 'flee') { b.fled = (b.fled ?? 0) + 1; setState(w, u, 'flee', 7); say(w, u, w.rng.pick(['好汉饶命！', '点子扎手！', '我还会回来的！'])); }
    if (b.st === 'flee' && w.time < b.until) {
      const wing = u.compiled.skills.wing, d = d2(u, t); if (wing && v && d < 12 && w.time >= (b.cd.wing ?? 0) && use(wing).kind === 'move') { const a = Math.atan2(u.x - t.x, u.z - t.z); castSkill(w, u, 'wing', { x: u.x + Math.sin(a) * 9, y: u.y, z: u.z + Math.cos(a) * 9 }, true); return; }
      if (d > 14 && !b.potion) { b.potion = true; svc.heal(w, u, u, u.stats.maxHp * 0.35); say(w, u, '嗑药中…', '#9affb0'); } awayFrom(w, u, dt, t.x, t.z, v * 1.08); return;
    }
    if (b.st === 'flee') setState(w, u, 'idle'); battle(w, u, t, dt, v); return;
  }
  if (b.hate.size && w.time - b.seenAt > 7) { clearHate(u); if (b.st === 'flee') setState(w, u, 'idle'); }
  if (b.duel) { stand(w, u, dt); return; } errand(w, u, dt, v);
}

/** 切磋流程：等待应战 → 交手 → 对手残血即收手离去。返回 true 表示已处理本 tick */
function duel(w: World, u: RaiderEnt, t: Unit | undefined, dt: number): boolean {
  const b = brain(u);
  if (b.st === 'bye') { stand(w, u, dt); if (w.time > b.until) { w.fx({ f: 'magic', s: 'portal', x: u.x, y: u.y, z: u.z }); u.dead = true; } return true; }
  const bye = (text: string) => { clearHate(u); b.cast = undefined; say(w, u, text); setMood(w, u, 'happy'); setState(w, u, 'bye', 3); svc.applyStatus(w, u, { id: 'invuln', dur: 5 }, u); return true; };
  const rival = b.rival !== undefined ? w.unit(b.rival) : undefined;
  if (b.rival !== undefined && (!alive(rival) || rival.hp < rival.stats.maxHp * 0.25)) return bye(rival ? '点到为止，承让承让。' : '道友慢走，后会有期。');   // 对手残血、倒地或离开即收手
  if (!b.hate.size) {
    let p: PlayerEnt | undefined; for (const q of w.players.values()) if (alivePlayer(q) && d2(q, u) < 14 && (!p || d2(q, u) < d2(p, u))) p = q;
    if (p && !b.hello) { b.hello = true; say(w, u, b.line ?? '道友，可愿切磋一二？'); svc.toast(p, `${u.name} 想与你切磋（靠近按 F 应战，点到为止）`, 'info'); }
    if (w.time > b.leaveAt) return bye('夜深了，改日再会。'); if (p) stand(w, u, dt, Math.atan2(p.x - u.x, p.z - u.z)); else if (w.time > (b.roamAt ?? 0) || b.gx === undefined || goTo(w, u, dt, b.gx, b.gz!, 2, 1)) { const s = randomSpot(w, u, b.hx, b.hz, 9); if (s) [b.gx, b.gz] = s; b.roamAt = w.time + 12; stand(w, u, dt); } return true;
  }
  if (!t && w.time - b.seenAt > 6) return bye('道友慢走，后会有期。'); return false;
}
