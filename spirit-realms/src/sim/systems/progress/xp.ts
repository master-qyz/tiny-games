/** 经验、等级、灵玉、悟性 */
import { LOADOUT_SLOTS } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import { SLOT_INFO } from '../../../shared/data/elements';
import { MAX_LV } from '../../../shared/constants';
import { playerBase, xpToNext } from '../../../shared/formulas';
import { gameOf, svc } from '../../services';
import { shareXp } from '../beasts';
import { bump } from './priv';

/** 直接设定等级（升级与调试共用）：刷新面板、回满、特效、事件与新槽位提示 */
export function setLevel(p: PlayerEnt, lv: number) {
  const s = p.save, g = gameOf(p), had = LOADOUT_SLOTS.filter(k => svc.slotUnlocked(p, k)), up = lv > s.lv;
  s.lv = p.lv = lv; svc.recompile(p);
  if (up && p.hp > 0) { p.hp = p.stats.maxHp; p.sp = playerBase(lv).sp * (1 + (p.stats.mods.sp ?? 0)); p.stamina = 100 * (1 + (p.stats.mods.stamina ?? 0)); }
  g.dirty(p, 'profile', 'loadout'); let w; try { w = g.worldOf(p); } catch { return; }
  w.touch(p); if (!up) return;
  w.fx({ f: 'level', id: p.id, lv }, p.x, p.z); g.bus.emit('level', { p, lv });
  const got = LOADOUT_SLOTS.filter(k => !had.includes(k) && svc.slotUnlocked(p, k));
  svc.toast(p, `等级提升！当前 ${lv} 级`, 'good');
  for (const k of got) svc.toast(p, `灵阵解锁新位置：${SLOT_INFO[k].full}（K 打开灵阵）`, 'epic');
}
Object.assign(svc, {
  /** 任何来历的经验都与当前灵阵同修（任务、采集、营造亦然），灵兽不至于被主人甩开太远 */
  addXp(p: PlayerEnt, n: number) {
    const s = p.save; if (!(n > 0) || !Number.isFinite(n)) return; shareXp(p, n); if (s.lv >= MAX_LV) return;
    s.xp += Math.max(1, Math.round(n * (1 + Math.max(-0.9, p.stats.mods.xp ?? 0)))); let lv = s.lv;
    while (lv < MAX_LV && s.xp >= xpToNext(lv)) { s.xp -= xpToNext(lv); lv++; }
    if (lv >= MAX_LV) s.xp = 0;
    if (lv > s.lv) setLevel(p, lv); gameOf(p).dirty(p, 'profile');
  },
  addJade(p: PlayerEnt, n: number) { n = Math.trunc(n); if (!Number.isFinite(n) || !n) return; p.save.jade = Math.max(0, p.save.jade + n); if (n > 0) bump(p, 'jade', n); gameOf(p).dirty(p, 'profile'); },
  addInsight(p: PlayerEnt, n: number) { n = Math.trunc(n); if (!Number.isFinite(n) || !n) return; p.save.insight = Math.max(0, p.save.insight + n); if (n > 0) bump(p, 'insight', n); gameOf(p).dirty(p, 'profile'); },
  toast(p: PlayerEnt, text: string, kind?: 'info' | 'good' | 'bad' | 'epic', icon?: string) { gameOf(p)?.send(p, { m: 'toast', text, kind, icon }); },
  connOf: (p: PlayerEnt) => p.conn,
});
