// 属性的名字、单位与来源说明，界面与悬浮提示共用。
import { BASE_STATS } from '../fight/api';
import type { Loadout, StatKey, StatMods } from '../fight/api';
import { t } from '../../i18n';

/** mul：基准 1 的倍率；pct：0..1 的比例；num：实数。low 为真表示越小越好 */
export interface StatInfo { name: string; tip: string; kind: 'mul' | 'pct' | 'num'; low?: boolean; group: 'Power' | 'Safety' | 'Control' | 'Luck' }
const I = (name: string, group: StatInfo['group'], tip: string, kind: StatInfo['kind'] = 'mul', low = false): StatInfo => ({ name, group, tip, kind, ...(low ? { low } : {}) });
export const STAT_INFO: Record<StatKey, StatInfo> = {
  power: I('Damage', 'Power', 'How fast you wear the fish out.'), reel: I('Reel speed', 'Power', 'How fast you pull line in.'), strike: I('Strike power', 'Power', 'Guard damage from each strike.'), posture: I('Guard damage', 'Power', 'How fast you get to a BREAK.'),
  redMul: I('Red bonus', 'Power', 'Damage multiplier while the line is in the Red.', 'num'), crit: I('Crit chance', 'Power', 'How often a skill or a strike crits.', 'pct'), critDmg: I('Crit damage', 'Power', 'How much a crit multiplies damage.', 'num'), breakDmg: I('BREAK damage', 'Power', 'Damage multiplier during a BREAK.', 'num'), breakDur: I('BREAK length', 'Power', 'How long a BREAK lasts.'),
  status: I('Status power', 'Power', 'How hard Chill, Charge, Heated, Rattled and the rest hit.'), companion: I('Bandmate power', 'Power', 'How hard your Bandmates hit.'), gadget: I('Gadget power', 'Power', 'How hard RIG gadgets hit.'), boat: I('Boat power', 'Power', 'How well you can use the boat to pull.'),
  strength: I('Line strength', 'Safety', 'Same fish, less tension.'), lineHp: I('Max Line', 'Safety', 'How much the line can take. At 0 it snaps.', 'num'), lineLen: I('Line length', 'Safety', 'How far a fish can run, in meters.', 'num'), elastic: I('Give', 'Safety', 'How much of a sudden pull the rod soaks up.'), hook: I('Hook grip', 'Safety', "How hard it is for the fish to slip off."), redCost: I('Red cost', 'Safety', 'How fast the Red hurts your line.', 'mul', true),
  resShock: I('Shock proof', 'Safety', 'Less Pins and Needles, less harm from electric fish.', 'pct'), resHeat: I('Heat proof', 'Safety', 'Less Hot Line, less harm from hot fish.', 'pct'), resCold: I('Cold proof', 'Safety', 'Less ice on the line, less harm from cold fish.', 'pct'), tow: I('Steady boat', 'Safety', 'How well the boat listens while a fish drags it.'), chainGuard: I('Chain care', 'Safety', 'Less max Line lost for each chain link.', 'pct'),
  control: I('Lean power', 'Control', 'How far a lean turns the fish.'), window: I('Timing window', 'Control', 'How much time you get to answer a move.'), sweetLo: I('Sweet Spot start', 'Control', 'The tension where the Sweet Spot begins.', 'num', true), sweetHi: I('Sweet Spot end', 'Control', 'The tension where the Sweet Spot stops.', 'num'), jinGain: I('Hype gain', 'Control', 'How fast you build Hype.'), jinMax: I('Max Hype', 'Control', 'How much Hype you can hold.', 'num'), cdr: I('Reload speed', 'Control', 'How fast skills come back.'), cost: I('Skill cost', 'Control', 'How much Hype skills cost.', 'mul', true),
  luck: I('Luck', 'Luck', 'How good your loot is.'), big: I('Big one chance', 'Luck', 'How often an XXL fish shows up.'), gold: I('Golden chance', 'Luck', 'How often a Golden fish shows up.'), quality: I('Quality gain', 'Luck', 'How fast Quality goes up in a fight.'), xp: I('XP', 'Luck', 'How much XP each fish gives.'), coin: I('Price', 'Luck', 'How much fish sell for.'), bite: I('Bite speed', 'Luck', 'How soon something bites.'), chain: I('Chain bonus', 'Luck', 'Extra multiplier for each chain link.', 'num'),
};
const sg = (x: number, d = 0) => (x >= 0 ? '+' : '-') + String(+Math.abs(x).toFixed(d));
/** 一个面板值怎么显示：倍率显示成 ±%，其余原样 */
export function statText(k: StatKey, x: number): string { const i = STAT_INFO[k]; return i.kind === 'mul' ? `${Math.round(x * 100)}%` : i.kind === 'pct' ? `${Math.round(x * 100)}%` : String(+x.toFixed(k === 'lineHp' || k === 'lineLen' || k === 'jinMax' ? 0 : 3)); }
/** 一条加成怎么显示 */
export function modText(k: StatKey, m: NonNullable<StatMods[StatKey]>): string {
  const i = STAT_INFO[k], o: string[] = [];
  if (m.add) o.push(i.kind === 'num' ? sg(m.add, 3) : `${sg(m.add * 100)}%`);
  if (m.mul !== undefined && m.mul !== 1) o.push(`${sg((m.mul - 1) * 100, 1)}%`);
  if (m.more !== undefined && m.more !== 1) o.push(`×${+m.more.toFixed(2)}`);
  return o.join(', ');
}
export interface StatLine { key: StatKey; name: string; tip: string; value: number; base: number; text: string; /** 1 变好 -1 变差 0 未变 */ dir: -1 | 0 | 1; parts: { name: string; kind: string; text: string }[] }
/** 逐项列出面板属性与来源。all 为假时只给有变化的 */
export function explain(l: Loadout, all = false): StatLine[] {
  const out: StatLine[] = [];
  for (const key of Object.keys(STAT_INFO) as StatKey[]) {
    const base = BASE_STATS[key], value = l.stats[key], i = STAT_INFO[key], parts: StatLine['parts'] = [];
    l.mods.forEach((m, n) => { const e = m[key]; if (!e) return; const text = modText(key, e); if (text) parts.push({ name: l.srcs?.[n]?.name ?? t('Other'), kind: l.srcs?.[n]?.kind ?? 'gear', text }); });
    if (!all && !parts.length) continue; const d = value - base;
    out.push({ key, name: i.name, tip: i.tip, value, base, text: statText(key, value), dir: Math.abs(d) < 1e-6 ? 0 : d > 0 !== !!i.low ? 1 : -1, parts });
  }
  return out;
}
/** 一组加成压成一行，装备卡片用：「Give +5% · Strike power -12%」 */
export const modsLine = (m: StatMods) => (Object.keys(m) as StatKey[]).map((k) => `${STAT_INFO[k].name} ${modText(k, m[k]!)}`).join(' · ');
