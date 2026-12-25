/** 仇恨、嘲讽、受击反应与选敌 */
import type { BeastEnt, Unit } from '../../ents';
import { svc } from '../../services';
import type { World } from '../../world';
import { alivePlayer, brain, d2, def, hasSt, playerOf, setMood, setState, type Npc } from './common';

export const alive = (u: Unit | undefined): u is Unit => !!u && !u.dead && u.hp > 0 && (u.kind !== 'player' || alivePlayer(u));
/** 可被选为目标：存活、敌对、未隐身（贴身 2.5m 内仍会暴露） */
export const targetable = (u: Npc, t: Unit | undefined): t is Unit => alive(t) && t !== u && svc.hostile(u, t) && !hasSt(t, 'timestop') && (!hasSt(t, 'stealth') || d2(u, t) < 2.5) && !(t.kind === 'beast' && (t.mood === 'capture' || t.ai.submit));
export function addHate(u: Npc, t: Unit, n: number) { const h = brain(u).hate; h.set(t.id, (h.get(t.id) ?? 0) + n); }
export const clearHate = (u: Npc) => { const b = brain(u); b.hate.clear(); b.tgt = undefined; b.taunt = undefined; b.cast = undefined; };

/** 当前最该打的目标：嘲讽 > 近处诱饵 > 仇恨/距离 */
export function topTarget(w: World, u: Npc, maxD: number): Unit | undefined {
  const b = brain(u);
  if (b.taunt) { const t = w.unit(b.taunt.id); if (w.time < b.taunt.until && targetable(u, t) && d2(u, t) < maxD) return t; b.taunt = undefined; }
  let best: Unit | undefined, bs = 0;
  for (const [id, h] of b.hate) {
    const t = w.unit(id); if (!alive(t)) { b.hate.delete(id); continue; } const d = d2(u, t); if (d > maxD || !targetable(u, t)) continue;
    const s = (h + 1) / (4 + d) * (t.kind === 'summon' && t.taunt ? 6 : 1) * (id === b.tgt ? 1.25 : 1); if (s > bs) { bs = s; best = t; }
  }
  return best;
}
/** 目标缓存：每 0.3 秒（或目标失效、嘲讽变化时）重选一次 */
export function currentTarget(w: World, u: Npc, maxD: number): Unit | undefined {
  const b = brain(u); if (w.time < (b.pickAt ?? 0) && b.tgt !== undefined && !b.taunt) { const t = w.unit(b.tgt); if (targetable(u, t) && d2(u, t) < maxD) return t; }
  b.pickAt = w.time + 0.3; return topTarget(w, u, maxD);
}
/** 诱饵/嘲讽图腾：低频扫描并写入仇恨 */
export function scanDecoys(w: World, u: Npc, r = 12) { if (brain(u).hate.size) w.eachUnit(u.x, u.z, r, e => { if (e.kind === 'summon' && e.taunt && targetable(u, e)) { let m = 0; for (const h of brain(u).hate.values()) if (h > m) m = h; if ((brain(u).hate.get(e.id) ?? 0) < m) addHate(u, e, m); } }); }

/** 受击：记录贡献、累积仇恨、唤醒、逃跑或反击、群体呼救 */
export function onHurt(w: World, u: Npc, src: Unit | null, n: number) {
  const b = brain(u), p = playerOf(w, src); if (p && n > 0) b.by.set(p.id, (b.by.get(p.id) ?? 0) + n);
  if (!src || src === u || b.st === 'return' || b.submit || b.cap) return;
  if (!svc.hostile(u, src)) return;
  addHate(u, src, Math.max(1, n)); if (p && p !== src) addHate(u, p, n * 0.45); b.seenAt = w.time;
  if (u.kind === 'raider' || u.mode === 'boss' || u.mode === 'follow') return;
  if (u.mode === 'ranch') { setState(w, u, 'flee', 4); b.from = src.id; return; }
  const d = def(u); u.tame = Math.max(0, u.tame - 10);
  if (u.mode === 'wild' && d.temper === 'timid' && !b.elite && !u.mut && !b.cornered) { b.from = src.id; if (n > 0) b.tired = Math.min(11, (b.tired ?? 0) + 1.2); if (b.st !== 'flee') { setState(w, u, 'flee', 6); setMood(w, u, 'flee'); } else b.until = w.time + 5; return; }
  provoke(w, u);
  // 群体呼救：同族近者先至；初入世间的新人先不受围攻（Lv4 起一只、Lv8 起三只）
  if (u.mode === 'wild' && w.time > (b.helpAt ?? 0)) {
    b.helpAt = w.time + 8; const l: [BeastEnt, number][] = [], lim = !p || w.tier || p.lv >= 8 ? 3 : p.lv >= 4 ? 1 : 0;
    if (lim) w.eachUnit(u.x, u.z, 15, (e, q) => { if (e.kind === 'beast' && e !== u && e.sp === u.sp && e.mode === 'wild' && e.hp > 0 && !e.ai.cap && !['chase', 'return'].includes(brain(e).st)) l.push([e, q]); });
    for (const [e] of l.sort((x, y) => x[1] - y[1]).slice(0, lim)) { addHate(e, src, 5); if (p && p !== src) addHate(e, p, 3); provoke(w, e); }
  }
}
/** 进入战斗 */
export function provoke(w: World, u: Npc) { const b = brain(u); if (b.st === 'chase' || b.st === 'return') return; setState(w, u, 'chase'); b.seenAt = w.time; b.next = Math.max(b.next, w.time + 0.35); setMood(w, u, 'angry'); }

Object.assign(svc, {
  taunt(w: World, u: Unit, src: Unit, dur: number) {
    if ((u.kind !== 'beast' && u.kind !== 'raider') || !alive(u) || !alive(src) || !(dur > 0) || !svc.hostile(u, src)) return;
    const b = brain(u); b.taunt = { id: src.id, until: w.time + (u.kind === 'beast' && u.mode === 'boss' ? dur * 0.5 : dur) }; b.retarget = 0; addHate(u, src, 10); if (u.kind === 'beast' && (u.mode === 'wild' || u.mode === 'summon') && b.st !== 'return') provoke(w, u);
  },
});
