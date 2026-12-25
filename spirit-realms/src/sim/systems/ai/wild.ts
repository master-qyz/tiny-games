/** 野生灵兽状态机：idle / wander / eat / sleep / alert / flee / chase / return */
import type { BeastEnt, PlayerEnt } from '../../ents';
import { svc } from '../../services';
import type { World } from '../../world';
import { alivePlayer, brain, d2, def, hasSt, rooted, setMood, setState } from './common';
import { awayFrom, drive, goTo, randomSpot, stand } from './move';
import { fight, held, tickCast } from './attack';
import { sight } from './nav';
import { addHate, clearHate, currentTarget, provoke, scanDecoys, targetable, topTarget } from './threat';

export const isNight = (w: World) => { const t = w.game.save.time; return w.def.id === 'shade' || t < 0.25 || t >= 0.75; };
/** 该物种此刻是否该休息 */
const offHours = (w: World, u: BeastEnt) => { const a = def(u).active; return a !== 'any' && (a === 'night') !== isNight(w); };
/** 夜行性在永夜的幽冥界、秘境内始终活跃；异变与召唤的帮手不睡觉 */
const canSleep = (w: World, u: BeastEnt) => u.mode === 'wild' && !u.mut && !w.tier;

/** 玩家相对该灵兽的暴露程度 0..1.4：走近/静立/背后/潜行 都会降低 */
export function noticeability(u: BeastEnt, p: PlayerEnt): number {
  const mv = p.moveAnim === 'run' || p.moveAnim === 'dodge' ? 1.3 : p.moveAnim === 'idle' ? 0.6 : 0.85, behind = Math.cos(Math.atan2(p.x - u.x, p.z - u.z) - u.rot) < -0.2;
  return mv * (behind ? 0.55 : 1) * (hasSt(p, 'stealth') ? 0.12 : 1);
}
/** 受了安抚（笛声、绒香、仁兽之气……）且近来没有挨打：不惊逃，也不主动寻衅 */
const soothed = (w: World, u: BeastEnt, quiet = 1.5) => w.time - u.lastHurt > quiet && u.buffs.some(b => b.id === 'lure');
function sense(w: World, u: BeastEnt) {
  const b = brain(u), d = def(u), asleep = b.st === 'sleep', hot = u.mode === 'summon' || !!u.mut || !!b.elite; let best: PlayerEnt | undefined, bd = 1e9, bn = 0;
  for (const p of w.players.values()) { if (!alivePlayer(p) || !svc.hostile(u, p)) continue; const q = d2(u, p); if (q > 24) continue; const n = noticeability(u, p) * (asleep ? 0.35 : 1), e = q / n; if (e < bd) { bd = e; best = p; bn = n; } }
  if (!best) return;
  const dist = d2(u, best), temper = hot ? 'aggressive' : d.temper, tamed = u.tame >= 40 || hasSt(u, 'charm') || (b.calm ?? 0) > w.time || soothed(w, u), weak = u.mode === 'wild' && !w.tier && best.lv - u.lv >= 10;
  const go = () => { if (dist > 3 && !sight(w, u.x, u.y, u.z, best!.x, best!.y, best!.z)) return; addHate(u, best!, 1); provoke(w, u); };
  if (tamed) return;
  if (temper === 'aggressive' && !weak) { if (dist < 14 * bn || dist < 2.5) go(); }
  else if (temper === 'territorial' && !weak) { if (dist < 7 * bn || (b.st === 'alert' && b.from === best.id && w.time - b.since > 3 && dist < 11 * bn)) go(); else if (dist < 12 * bn && b.st !== 'alert') alert(w, u, best.id, 4.5); }
  else if (temper === 'timid' || weak) { if (dist < 6.5 * bn) { b.from = best.id; setState(w, u, 'flee', 4.5); setMood(w, u, 'flee'); } else if (dist < 11 * bn && b.st !== 'alert' && w.time > (b.alertAt ?? 0)) alert(w, u, best.id, 2.5); }
  else if (dist < 5 * bn && b.st !== 'alert' && !asleep && w.time > (b.alertAt ?? 0)) alert(w, u, best.id, 2);
}
function alert(w: World, u: BeastEnt, from: number, dur: number) { const b = brain(u); b.from = from; b.alertAt = w.time + 8; setState(w, u, 'alert', dur); setMood(w, u, 'alert'); }
export function calmDown(w: World, u: BeastEnt) { setState(w, u, 'idle', w.rng.range(1, 3)); setMood(w, u, undefined); }

export function tickWild(w: World, u: BeastEnt, dt: number) {
  const b = brain(u), d = def(u), spd = d.base.spd;
  if (held(w, u, dt)) return;
  if (b.st !== 'return' && hasSt(u, 'fear')) { b.cast = undefined; const s = topTarget(w, u, 30) ?? nearestPlayer(w, u); if (s) awayFrom(w, u, dt, s.x, s.z, rooted(u) ? 0 : spd); else stand(w, u, dt); return; }
  if (tickCast(w, u, dt)) return;
  if (w.time >= b.retarget) { b.retarget = w.time + 0.35 + (b.seed % 7) * 0.02; if (b.st !== 'chase' && b.st !== 'return' && b.st !== 'flee') sense(w, u); else if (b.st === 'chase') scanDecoys(w, u); }
  if (b.tired && b.st !== 'flee') b.tired = Math.max(0, b.tired - dt * 0.6);
  const root = rooted(u);
  if (((b.st === 'flee' || b.st === 'alert') && soothed(w, u)) || (b.st === 'chase' && u.mode === 'wild' && !w.tier && !u.mut && !b.elite && soothed(w, u, 4))) { clearHate(u); calmDown(w, u); }
  switch (b.st) {
    case 'chase': {
      const leash = u.home.r + (w.tier ? 40 : 48), t = hasSt(u, 'charm') ? undefined : currentTarget(w, u, 45); if (t) b.seenAt = w.time;
      if (Math.hypot(u.x - u.home.x, u.z - u.home.z) > leash || w.time - b.seenAt > 4) { goHome(w, u); return; }
      if (!t) { stand(w, u, dt); return; }
      if (!fight(w, u, t, dt, root ? 0 : spd) && w.time - u.lastHurt > 6) goHome(w, u);
      return;
    }
    case 'return': {
      u.hp = Math.min(u.stats.maxHp, u.hp + u.stats.maxHp * 0.12 * dt);
      if ((goTo(w, u, dt, u.home.x, u.home.z, spd * 1.4, Math.max(3, u.home.r * 0.5)) && u.hp >= u.stats.maxHp) || w.time > b.until) { if (w.time > b.until) { u.home.x = u.x; u.home.z = u.z; } b.by.clear(); u.dmgBy = {}; calmDown(w, u); }
      return;
    }
    case 'flee': {
      const s = w.unit(b.from), far = !s || d2(u, s) > 24; if (far && w.time > b.until - 3 || w.time > b.until) { clearHate(u); u.home.x = u.x; u.home.z = u.z; calmDown(w, u); b.alertAt = w.time + 4; return; }
      if (!s) { stand(w, u, dt); return; }
      // 体力：连续奔逃数秒后力竭减速；每挨一下也更喘（见 threat.ts），追着打不至于没完没了
      b.tired = Math.min(11, (b.tired ?? 0) + dt); const x0 = u.x, z0 = u.z; awayFrom(w, u, dt, s.x, s.z, root ? 0 : spd * (b.tired > 5 ? 0.42 : 1.2));
      // 被逼到死角则反扑
      b.corner = Math.hypot(u.x - x0, u.z - z0) < spd * dt * 0.15 && !root ? (b.corner ?? 0) + dt : 0; if (b.corner > 1.2 && u.hp < u.stats.maxHp && targetable(u, s)) { b.cornered = true; addHate(u, s, 5); setState(w, u, 'idle'); provoke(w, u); }
      return;
    }
    case 'alert': {
      const s = w.unit(b.from); if (!s || w.time > b.until || d2(u, s) > 18) { calmDown(w, u); return; } stand(w, u, dt, Math.atan2(s.x - u.x, s.z - u.z)); return;
    }
    case 'sleep': if (w.time > b.until && !offHours(w, u)) calmDown(w, u); else stand(w, u, dt, undefined, 'sleep'); return;
    case 'eat': if (w.time > b.until) calmDown(w, u); else stand(w, u, dt, undefined, 'eat'); return;
    case 'wander': if (root || b.gx === undefined || goTo(w, u, dt, b.gx, b.gz!, spd * 0.38, 0.8) || w.time > b.until || b.stuck > 2) { b.stuck = 0; setState(w, u, 'idle', w.rng.range(1.5, 5)); if (root) drive(w, u, dt, 0, 0, 0); } return;
    default: {
      if (w.time < b.until) { stand(w, u, dt); return; }
      if (u.mode === 'summon') { const p = nearestPlayer(w, u); if (p && targetable(u, p)) { addHate(u, p, 1); provoke(w, u); return; } }
      if (canSleep(w, u) && offHours(w, u) && w.rng.chance(0.7)) { setState(w, u, 'sleep', w.rng.range(30, 70)); setMood(w, u, 'sleep'); return; }
      const r = w.rng.next(); if (r < 0.25 && !u.mut) { setState(w, u, 'eat', w.rng.range(3, 7)); return; }
      if (r < 0.85) { const q = randomSpot(w, u, u.home.x, u.home.z, Math.max(6, u.home.r)); if (q) { [b.gx, b.gz] = q; b.stuck = 0; setState(w, u, 'wander', 14); return; } }
      setState(w, u, 'idle', w.rng.range(2, 5));
    }
  }
}
/** 脱战归巢：清空仇恨，跑回领地并快速回血；超时就地安家 */
export function goHome(w: World, u: BeastEnt) { clearHate(u); setState(w, u, 'return', 15); setMood(w, u, undefined); }
export const nearestPlayer = (w: World, u: { x: number; z: number }, r = 40): PlayerEnt | undefined => { let o: PlayerEnt | undefined, b = r; for (const p of w.players.values()) if (alivePlayer(p)) { const d = d2(u, p); if (d < b) { b = d; o = p; } } return o; };

/** 牧场放养：在围栏范围内闲逛，不参战 */
export function tickRanch(w: World, u: BeastEnt, dt: number) {
  const b = brain(u), spd = def(u).base.spd; if (held(w, u, dt)) return;
  if (b.st === 'flee') { const s = w.unit(b.from); if (!s || w.time > b.until) setState(w, u, 'idle'); else { awayFrom(w, u, dt, s.x, s.z, spd); return; } }
  if (Math.hypot(u.x - u.home.x, u.z - u.home.z) > u.home.r + 6) { goTo(w, u, dt, u.home.x, u.home.z, spd, 1.5); if (b.stuck > 3) { u.x = u.home.x; u.z = u.home.z; u.y = w.ground(u.x, u.z); b.stuck = 0; } return; }
  if (b.st === 'wander') { if (goTo(w, u, dt, b.gx!, b.gz!, spd * 0.35, 0.6) || w.time > b.until || b.stuck > 1) { b.stuck = 0; setState(w, u, w.rng.chance(0.4) ? 'eat' : 'idle', w.rng.range(3, 8)); } return; }
  if (w.time < b.until) { stand(w, u, dt, undefined, b.st === 'eat' ? 'eat' : b.st === 'sleep' ? 'sleep' : 'idle'); return; }
  if (offHours(w, u) && w.rng.chance(0.6)) { setState(w, u, 'sleep', w.rng.range(15, 40)); return; }
  const q = randomSpot(w, u, u.home.x, u.home.z, Math.max(1.5, u.home.r)); if (q) { [b.gx, b.gz] = q; setState(w, u, 'wander', 10); } else setState(w, u, 'idle', 4);
}
