/** 自己的装备：穿上、脱下、换阵谱时换兵器、老存档补发。穿着的存在 save.wear，不在行囊里，所以卖、丢、存、带入秘境都碰不到它 */
import type { ItemStack, PlayerSave, WearSlot, WeaponType } from '../../../shared/types';
import { WEAR_SLOTS } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import { getItem, getSpecies } from '../../../shared/data';
import { WEAPON_TYPES } from '../../../shared/data/wear';
import { WEAPONS } from '../../../shared/data/weapons';
import { armId, bestArm, garbOf, tierAt, wearBlock, wearOf } from '../../../shared/wear';
import { gameOf, svc } from '../../services';
import { alive } from './priv';
import { put } from './bag';

/** 穿戴有变：重算面板、让别人看见 */
function changed(p: PlayerEnt) { p.comboStep = 0; svc.recompile(p); const g = gameOf(p); g.dirty(p, 'bag', 'profile', 'loadout', 'sheet'); g.worldOf(p).touch(p); }
/** 当前阵谱记住手里这种兵器 */
const remember = (s: PlayerSave) => { const l = s.arms ??= []; while (l.length < s.presets.length) l.push(null); l[s.preset] = wearOf(s.wear?.hand)?.weapon ?? null; };

/** 从行囊第 from 格穿上（换下来的放回那一格），from=null 为脱下 */
export function wearItem(p: PlayerEnt, slot: WearSlot, from: number | null): boolean {
  const no = (t: string) => { svc.toast(p, t, 'bad'); return false; }, s = p.save, bag = s.bag, w = s.wear ??= {};
  if (!WEAR_SLOTS.includes(slot) || !alive(p)) return false; if (p.realm) return no('秘境里不能更换装备，出去再说');
  const old = w[slot];
  if (from === null) { if (!old) return false; if (put(bag, old, 1) > 0) return no('行囊满了，先腾出一格再脱'); delete w[slot]; }
  else { const x = bag[from]; if (!x) return false; const why = wearBlock(x.id, s.lv, slot); if (why) return no(why); w[slot] = x.id; bag[from] = old ? { id: old, n: 1 } : null; }
  if (slot === 'hand') remember(s); changed(p); return true;
}
/** 换到另一套阵谱后：它记住的兵器在行囊里、或还替他收着没送到，就换上；已经拿着同种且不差的则不动。只改存档，由调用方重算。返回接在提示后面的话 */
export function rearm(p: PlayerEnt): string {
  const s = p.save, want = s.arms?.[s.preset]; if (!want || p.realm) return ''; const w = s.wear ??= {}, now = wearOf(w.hand), old = w.hand ? { id: w.hand, n: 1 } : null, owed = s.owed ?? [], i = bestArm(s.bag, want, s.lv), j = bestArm(owed, want, s.lv), a = wearOf(s.bag[i]?.id), b = wearOf(owed[j]?.id), top = Math.max(a?.tier ?? -1, b?.tier ?? -1);
  if (now?.weapon === want && now.tier >= top) return ''; if (top < 0) return `，这套记着用${WEAPONS[want].name}，行囊里没有能用的，兵器没换`;
  if (a && a.tier === top) { w.hand = s.bag[i]!.id; s.bag[i] = old; } else { w.hand = owed[j].id; owed.splice(j, 1); if (old) owed.push(old); if (!owed.length) delete s.owed; }   // 行囊满着：换下的那把接着替他收着
  gameOf(p).dirty(p, 'bag'); return `，换上「${getItem(w.hand)!.name}」`;
}

// ───── 存档 ─────
/** 老存档第一次载入：各阵谱兵位灵兽原来是什么兵形，就按等级补发一把同种的，当前阵谱那把拿在手里；衣装补一身穿上 */
export function endow(s: PlayerSave) {
  const t = tierAt(s.lv), kinds = s.presets.map((lo): WeaponType | null => { const b = lo.weapon && s.beasts.find(x => x.uid === lo.weapon); return (b && getSpecies(b.sp)?.forms.weapon.kind as WeaponType) || null; });
  const hand = kinds[s.preset] ?? kinds.find(Boolean) ?? 'sword'; s.arms = kinds; s.wear = { hand: armId(hand, t), ...garbOf(t) };
  for (const k of new Set(kinds)) if (k && k !== hand && put(s.bag, armId(k, t), 1) > 0) (s.owed ??= []).push({ id: armId(k, t), n: 1 } as ItemStack);
  (s.marks ??= {}).wear = 1;
}
/** 已有装备字段的存档：剔除坏项 */
export function mendWear(s: PlayerSave) {
  const w = (s.wear && typeof s.wear === 'object' && !Array.isArray(s.wear) ? s.wear : s.wear = {}) as Record<string, unknown>;
  for (const k in w) if (k === 'plain' ? w[k] !== true : !(WEAR_SLOTS as string[]).includes(k) || typeof w[k] !== 'string' || wearOf(w[k] as string)?.slot !== k) delete w[k];
  if (s.arms !== undefined) s.arms = Array.isArray(s.arms) ? s.arms.slice(0, 12).map(k => k && WEAPON_TYPES.includes(k) ? k : null) : [];
}
