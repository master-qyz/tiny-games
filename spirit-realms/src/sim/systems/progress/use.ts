/** 物品使用（吃/复活/归乡/研读）与手持工具 */
import type { CastAnim, ItemDef } from '../../../shared/types';
import type { Aim } from '../../../shared/protocol';
import type { Ent, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { getItem } from '../../../shared/data';
import { angDiff, rotOf } from '../../../shared/math';
import { UNDERFOOT } from '../../../shared/constants';
import { playerBase } from '../../../shared/formulas';
import { svc } from '../../services';
import { itemUses, onItemUse } from '../../registry';
import { alive, bump, clock, every, priv } from './priv';
import { bagDirty, bagOf, sum } from './bag';
import { goHome } from './death';

export const TOOL_REACH = 2.6, TOOL_ARC = 1.15, POTION_CD = 8, MAX_BUFFS = 6;
/** 品质 1~5：每级 +15% 效果 */
const quality = (q?: number) => 1 + 0.15 * (Math.min(5, Math.max(1, q ?? 1)) - 1);

export function useItem(w: World, p: PlayerEnt, slot: number, aim: Aim) {
  const bag = bagOf(p), s = bag[slot]; if (!s) return; const d = getItem(s.id); if (!d?.use) return;
  if (!alive(p) && !(d.use === 'revive' && p.downed !== undefined)) return;
  if (d.use !== 'tool' && d.use !== 'throw' && !every(p, 'use', 0.25)) return;   // 契符自有冷却，且冷却里按下的那次会补掷
  if (!itemUses.get(d.use)?.(w, p, d, slot, aim)) return;
  // 使用过程可能改动背包：优先扣原格，否则扣同名物品
  const cur = bag[slot]; if (cur && cur.id === d.id) { if (--cur.n <= 0) bag[slot] = null; } else { const i = bag.findIndex(x => x?.id === d.id); if (i >= 0 && --bag[i]!.n <= 0) bag[i] = null; }
  bagDirty(p, bag);
}
onItemUse('eat', (w, p, d, slot) => {
  const f = d.food; if (!f) return false; const s = p.save, k = quality(bagOf(p)[slot]?.q), m = p.stats, maxSp = playerBase(s.lv).sp * (1 + (m.mods.sp ?? 0)), potion = d.cat === 'potion';
  const full = (!f.hunger || s.hunger >= 98) && (!f.hp || p.hp >= m.maxHp) && (!f.sp || p.sp >= maxSp) && !f.buff; if (full) { svc.toast(p, potion ? '现在无需服药' : '已经吃不下了', 'info'); return false; }
  if (potion && (f.hp || f.sp)) { const left = POTION_CD - (clock(p) - (priv(p).at.potion ?? -99)); if (left > 0.05) { svc.toast(p, `药效未化开（${Math.ceil(left)}秒）`, 'bad'); return false; } priv(p).at.potion = clock(p); }
  if (f.hunger) s.hunger = Math.min(100, s.hunger + f.hunger * k); if (f.hp) svc.heal(w, p, p, f.hp * k); if (f.sp) p.sp = Math.min(maxSp, p.sp + f.sp * k);
  if (f.buff) {
    const b = { name: f.buff.name, left: f.buff.dur * k, stats: f.buff.stats, ...(potion ? {} : { food: true }) };
    s.buffs = s.buffs.filter(o => o.name !== b.name && (potion || !o.food)); s.buffs.push(b); if (s.buffs.length > MAX_BUFFS) s.buffs.shift();   // 料理增益互相替换，丹药可并存
    svc.refreshStats(p); for (const st of f.buff.status ?? []) svc.applyStatus(w, p, st, p);
  }
  bump(p, 'eaten'); w.fx({ f: 'sfx', s: potion ? 'drink' : 'eat', x: p.x, y: p.y, z: p.z }); return true;
});
onItemUse('recall', (w, p) => {
  const bad = (t: string) => { svc.toast(p, t, 'bad'); return false; };
  if (p.realm || w.tier) return bad('秘境隔绝了归途，符纸毫无反应'); if (w.time - Math.max(p.lastCombat, p.lastHurt) < 5) return bad('战斗中无法归乡');
  w.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'wind' }); goHome(p); svc.refreshCompanions(p); return true;
});
onItemUse('revive', (w, p) => {
  if (p.downed !== undefined) { svc.raise(p, 0.5); svc.toast(p, '还魂丹化开，你重新站了起来', 'epic'); return true; }
  let t: PlayerEnt | undefined, d = 6; for (const o of w.players.values()) { const k = Math.hypot(o.x - p.x, o.z - p.z); if (o !== p && o.downed !== undefined && k < d) { t = o; d = k; } }
  if (!t) { svc.toast(p, '附近没有倒地的同伴', 'info'); return false; } svc.raise(t, 0.6); bump(p, 'rescues'); return true;
});
onItemUse('learn', (w, p, d) => {
  if (!d.learn) return false; const { insight = 0, xp = 0 } = d.learn; if (insight) svc.addInsight(p, insight); if (xp) svc.addXp(p, xp);
  svc.toast(p, `研读《${d.name}》：${[insight && `悟性 +${insight}`, xp && `经验 +${xp}`].filter(Boolean).join('，')}`, 'good'); w.fx({ f: 'magic', s: 'upgrade', x: p.x, y: p.y + 1, z: p.z, el: 'light' }); return true;
});
onItemUse('tool', (w, p, d, _slot, aim) => { swing(w, p, d, aim); return false; });

const SWING: Record<string, CastAnim> = { chop: 'slash', mine: 'smash', till: 'smash', reap: 'slash', water: 'cast' };
/** 工具左键：身前扇形内最近的资源点与建筑各一、全部地块，并作用于脚前地面；浇水与收割连脚下那块一起 */
export function swing(w: World, p: PlayerEnt, d: ItemDef, aim: Aim) {
  const t = d.tool; if (!t || !alive(p) || sum(bagOf(p), d.id) < 1 || !every(p, 'tool', t.swing)) return;
  if (p.statuses.some(s => ['stun', 'frozen', 'sleep', 'float', 'timestop', 'fear', 'charm'].includes(s.id))) return;
  if (p.hold !== d.id) { p.hold = d.id; w.touch(p); }
  const rot = Number.isFinite(aim.rot) ? aim.rot : p.rot, main = Object.keys(t.fx)[0] ?? 'chop'; p.rot = rot; p.anim = 'attack'; p.animLock = Math.max(p.animLock, t.swing * 0.8);
  w.fx({ f: 'cast', src: p.id, key: 'attack', anim: SWING[main] ?? 'slash', dur: t.swing, name: d.id }, p.x, p.z);
  const ctx = svc.makeCtx(p, main === 'water' ? 'water' : 'rock', { key: 'basic', skillId: `tool:${d.id}`, rot, ox: p.x, oy: p.y + 1, oz: p.z }); if (ctx) ctx.procs = [];
  let node: Ent | undefined, bld: Ent | undefined, nd = 1e9, bd = 1e9; const plots: Ent[] = [];
  w.each(p.x, p.z, TOOL_REACH + 2.5, (e, dist) => {
    if (e.kind !== 'node' && e.kind !== 'plot' && e.kind !== 'bld') return; const r = e.kind === 'node' ? e.def.radius * e.scale : e.radius, k = dist - r;
    if (k > TOOL_REACH || Math.abs(e.y - p.y) > 3.5 || (dist > 0.9 && Math.abs(angDiff(rot, rotOf(e.x - p.x, e.z - p.z))) > TOOL_ARC)) return;
    if (e.kind === 'plot') { /* 脚下那块也算：站在旱地上浇不到它，人会以为水壶坏了 */ if (Math.hypot(e.x - (p.x + Math.sin(rot) * 1.6), e.z - (p.z + Math.cos(rot) * 1.6)) < 0.9 + t.tier * 0.4 || ((t.fx.water || t.fx.reap) && dist < UNDERFOOT)) plots.push(e); }
    else if (e.kind === 'node') { if (e.hp > 0 && k < nd && e.def.need.some(n => t.fx[n])) { nd = k; node = e; } } else if (k < bd) { bd = k; bld = e; }
  });
  if (node) svc.worldHit(w, p, node, t.fx, ctx); if (bld) svc.worldHit(w, p, bld, t.fx, ctx); for (const e of plots) svc.worldHit(w, p, e, t.fx, ctx);
  svc.groundFx(w, p, p.x + Math.sin(rot) * 1.6, p.z + Math.cos(rot) * 1.6, 0.6 + t.tier * 0.4, t.fx, ctx);
}
