import { clearOwnEffects } from '../../combat/ult-effects';
import { endUlt } from '../../combat/player';
/** 灵阵装配：槽位解锁、上阵/换位/卸下、阵谱切换、灵伤与驻守的离阵与归位 */
import { clearForms } from '../../combat/stance';
import type { ActiveSlot, BeastInst, Loadout, LoadoutSlot } from '../../../shared/types';
import { ACTIVE_SLOTS, LOADOUT_SLOTS } from '../../../shared/types';
import { getSpecies, getTech } from '../../../shared/data';
import { SLOT_INFO, SLOT_LV } from '../../../shared/data/elements';
import { availableCombos } from '../../../shared/morph/compile';
import type { PlayerEnt } from '../../ents';
import { gameOf, svc } from '../../services';
import { rearm } from '../progress/wear';
import type { Game } from '../../game';
import type { World } from '../../world';

export const SWAP_CD = 8, COMBAT = 5;
const swapAt = new WeakMap<PlayerEnt, number>();   // save.played 时刻
export const inCombat = (p: PlayerEnt, w: World) => w.time - p.lastCombat < COMBAT;
export function slotUnlocked(p: PlayerEnt, s: LoadoutSlot): boolean {
  const lv = SLOT_LV[s]; if ((lv !== undefined && p.save.lv >= lv) || p.save.presets.some(l => l?.[s])) return true;   // 老存档里已经放着灵兽的位置不收回
  return !!gameOf(p)?.save.tech.some(id => getTech(id)?.unlock?.slot?.includes(s));
}
const current = (p: PlayerEnt): Loadout => (p.save.presets[p.save.preset] ??= {});
export const instOfUid = (p: PlayerEnt, uid: string | undefined) => uid === undefined ? undefined : p.save.beasts.find(b => b.uid === uid);
export const label = (i: BeastInst) => i.nick || getSpecies(i.sp)?.name || i.sp;
export const stationed = (i: BeastInst) => i.at.startsWith('bld:');
/** 不能上阵的原因；undefined=可以 */
export const unfit = (i: BeastInst): string | undefined => i.wound! > 0 ? '正处于灵伤，需要先治疗' : stationed(i) ? '正在驻守，先将它召回' : undefined;

/** 战斗中换阵的 8 秒冷却；通过则重新计时 */
function swapReady(p: PlayerEnt, w: World): boolean {
  const g = gameOf(p), left = (swapAt.get(p) ?? -99) + SWAP_CD - g.save.played; if (inCombat(p, w) && left > 0) { svc.toast(p, `战斗中换阵冷却：${Math.ceil(left)} 秒`, 'bad'); return false; }
  if (inCombat(p, w)) swapAt.set(p, g.save.played); return true;
}
/** 阵容变化后的统一收尾：重编译、随行、外观、特效、事件 */
export function commit(p: PlayerEnt, w: World | undefined, before: Loadout, announce: boolean) {
  if (w) clearOwnEffects(w, p);
  if (w && p.ultOn?.style) endUlt(w, p); else if (w) clearForms(w, p);
  const g = gameOf(p), now = current(p); svc.recompile(p); svc.refreshCompanions(p); g.dirty(p, 'presets', 'loadout', 'beasts', 'profile'); if (!w) return; w.touch(p);
  for (const s of LOADOUT_SLOTS) {
    if (before[s] === now[s]) continue; const i = instOfUid(p, now[s]); w.fx({ f: 'morph', src: p.id, slot: s, sp: i?.sp ?? null }, p.x, p.z);
    if (i && (ACTIVE_SLOTS as string[]).includes(s)) { const c = p.save.codex[i.sp] ??= { seen: true, caught: 1, forms: [] }; if (!c.forms.includes(s as ActiveSlot)) { c.forms.push(s as ActiveSlot); g.dirty(p, 'codex'); } }
    if (announce) { g.bus.emit('equip', { p, slot: s, inst: i ?? null }); if (i && (ACTIVE_SLOTS as string[]).includes(s)) g.bus.emit('morphed', { p, slot: s as ActiveSlot, sp: i.sp }); }
  }
}
/** 从阵谱中移除，remember=恢复后自动归位 */
export function pull(p: PlayerEnt, i: BeastInst, remember: boolean): boolean {
  let hit = false; p.save.presets.forEach((lo, n) => { for (const s of LOADOUT_SLOTS) if (lo?.[s] === i.uid) { delete lo[s]; hit = true; if (remember) (i.back ??= []).push([n, s]); } }); return hit;
}
/** 归位：阵位仍空且可上阵时放回 */
export function restore(p: PlayerEnt, i: BeastInst): boolean {
  if (!i.back?.length || unfit(i)) return false; let hit = false; for (const [n, s] of i.back) { const lo = p.save.presets[n]; if (lo && !lo[s] && !Object.values(lo).includes(i.uid)) { lo[s] = i.uid; hit = true; } } delete i.back; return hit;
}
/** 剔除失效项（灵兽不存在/灵伤/驻守/重复）。返回是否有变化 */
export function sanitize(p: PlayerEnt): boolean {
  const lo = current(p), used = new Set<string>(); let ch = false; const byUid = new Map(p.save.beasts.map(b => [b.uid, b]));
  for (const s of LOADOUT_SLOTS) { const u = lo[s]; if (!u) { if (u !== undefined) delete lo[s]; continue; } const i = byUid.get(u); if (!i || used.has(u)) { delete lo[s]; ch = true; } else if (unfit(i)) { pull(p, i, true); ch = true; } else used.add(u); }
  return ch;
}

export function registerLoadout(g: Game) {
  g.on('loadout', (p, c, w) => {
    const { slot, uid } = c; if (!LOADOUT_SLOTS.includes(slot)) return; if (!slotUnlocked(p, slot)) { svc.toast(p, `「${SLOT_INFO[slot].full}」尚未解锁`, 'bad'); return; }
    if (p.hp <= 0 || p.downed !== undefined) return; const lo = current(p), old = lo[slot], before = { ...lo };
    if (uid === null || uid === '') { if (!old || !swapReady(p, w)) return; delete lo[slot]; commit(p, w, before, true); return; }
    if (old === uid) return; const i = instOfUid(p, uid); if (!i || !getSpecies(i.sp)) return; const why = unfit(i); if (why) { svc.toast(p, `${label(i)} ${why}`, 'bad'); return; }
    const from = LOADOUT_SLOTS.find(s => lo[s] === uid); if (p.realm && !from) { svc.toast(p, '秘境中不能换入新的灵兽，只能调整现有阵位或切换阵谱', 'bad'); return; }
    if (!swapReady(p, w)) return; lo[slot] = uid; if (from) { if (old && slotUnlocked(p, from)) lo[from] = old; else delete lo[from]; }
    commit(p, w, before, true);
  });
  g.on('preset', (p, c, w) => {
    const n = c.i; if (!Number.isInteger(n) || n < 0 || n >= p.save.presets.length || n === p.save.preset || p.hp <= 0 || p.downed !== undefined || !swapReady(p, w)) return;
    const before = { ...current(p) }; p.save.preset = n; if (sanitize(p)) svc.toast(p, '部分灵兽正在养伤或驻守，已暂时离阵', 'info'); const arm = rearm(p); commit(p, w, before, false); svc.toast(p, `切换至阵谱 ${['一', '二', '三', '四', '五', '六'][n] ?? n + 1}${arm}`, 'info');
  });
  // 偏好写入 stats['combo:<羁绊>']，recompile 在当前可用者中取数值最大的一个
  g.on('combo', (p, c) => {
    const l = availableCombos(p.save.beasts, current(p)), q = l.find(x => x.id === c.id); if (!q || p.compiled.combo?.name === q.skill.name) return;
    for (const x of l) delete p.save.stats['combo:' + x.id]; p.save.stats['combo:' + q.id] = 1; svc.recompile(p); svc.toast(p, `合体技切换为「${q.skill.name}」`, 'info');
  });
}
