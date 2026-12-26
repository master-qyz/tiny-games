// 属性的中文名、单位与来源说明，界面与悬浮提示共用。
import { BASE_STATS } from '../fight/api';
import type { Loadout, StatKey, StatMods } from '../fight/api';

/** mul：基准 1 的倍率；pct：0..1 的比例；num：实数。low 为真表示越小越好 */
export interface StatInfo { name: string; tip: string; kind: 'mul' | 'pct' | 'num'; low?: boolean; group: '攻' | '守' | '巧' | '运' }
const I = (name: string, group: StatInfo['group'], tip: string, kind: StatInfo['kind'] = 'mul', low = false): StatInfo => ({ name, group, tip, kind, ...(low ? { low } : {}) });
export const STAT_INFO: Record<StatKey, StatInfo> = {
  power: I('伤害', '攻', '消耗它精力的快慢'), reel: I('收线', '攻', '收线的速度'), strike: I('顿劲', '攻', '顿竿伤架势的分量'), posture: I('架势伤', '攻', '把它打到翻白的快慢'),
  redMul: I('满弦增伤', '攻', '弦在满区时的消耗倍率', 'num'), crit: I('暴击', '攻', '技能与顿竿暴击的机会', 'pct'), critDmg: I('暴伤', '攻', '暴击时的倍率', 'num'), breakDmg: I('翻白增伤', '攻', '破势期间的伤害倍率', 'num'), breakDur: I('翻白时长', '攻', '破势维持多久'),
  status: I('状态', '攻', '寒、电、灼、血等状态的效果'), companion: I('役鱼', '攻', '同行的鱼出手的分量'), gadget: I('机关', '攻', '天工机关的威力'), boat: I('船势', '攻', '借船使力的效果'),
  strength: I('弦强', '守', '同样的鱼，弦绷得没那么紧'), lineHp: I('弦韧', '守', '弦的命，耗尽就断', 'num'), lineLen: I('弦长', '守', '最多能放出多少米', 'num'), elastic: I('缓冲', '守', '竿替弦吃掉的猛劲'), hook: I('钩力', '守', '钩子咬得多牢'), redCost: I('满弦耗弦', '守', '满区伤弦的快慢', 'mul', true),
  resShock: I('抗电', '守', '麻手的时间与电的影响', 'pct'), resHeat: I('抗热', '守', '烫弦的时间与热的影响', 'pct'), resCold: I('抗寒', '守', '结冰的时间与冷的影响', 'pct'), tow: I('船稳', '守', '被拖着跑时听不听使唤'), chainGuard: I('续环', '守', '连钓每环损失的弦韧上限，减免多少', 'pct'),
  control: I('控竿', '巧', '倾竿带得动它多少'), window: I('判定窗口', '巧', '拆招时机的宽窄'), sweetLo: I('正区下界', '巧', '张力从哪里开始算正区', 'num', true), sweetHi: I('正区上界', '巧', '张力到哪里为止算正区', 'num'), jinGain: I('得劲', '巧', '劲攒得多快'), jinMax: I('劲上限', '巧', '最多攒多少劲', 'num'), cdr: I('回气', '巧', '技能冷却恢复的速度'), cost: I('耗劲', '巧', '技能花多少劲', 'mul', true),
  luck: I('手气', '运', '掉落的好坏'), big: I('巨物', '运', '遇见巨物的机会'), gold: I('金鳞', '运', '遇见金鳞的机会'), quality: I('品相', '运', '品相涨得多快'), xp: I('经验', '运', '每条鱼长多少经验'), coin: I('行情', '运', '卖价'), bite: I('诱力', '运', '咬钩来得多快'), chain: I('连环', '运', '连钓每环多加的倍率', 'num'),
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
  return o.join('、');
}
export interface StatLine { key: StatKey; name: string; tip: string; value: number; base: number; text: string; /** 1 变好 -1 变差 0 未变 */ dir: -1 | 0 | 1; parts: { name: string; kind: string; text: string }[] }
/** 逐项列出面板属性与来源。all 为假时只给有变化的 */
export function explain(l: Loadout, all = false): StatLine[] {
  const out: StatLine[] = [];
  for (const key of Object.keys(STAT_INFO) as StatKey[]) {
    const base = BASE_STATS[key], value = l.stats[key], i = STAT_INFO[key], parts: StatLine['parts'] = [];
    l.mods.forEach((m, n) => { const e = m[key]; if (!e) return; const text = modText(key, e); if (text) parts.push({ name: l.srcs?.[n]?.name ?? '其他', kind: l.srcs?.[n]?.kind ?? 'gear', text }); });
    if (!all && !parts.length) continue; const d = value - base;
    out.push({ key, name: i.name, tip: i.tip, value, base, text: statText(key, value), dir: Math.abs(d) < 1e-6 ? 0 : d > 0 !== !!i.low ? 1 : -1, parts });
  }
  return out;
}
/** 一组加成压成一行，装备卡片用：「缓冲 +5% · 顿劲 -12%」 */
export const modsLine = (m: StatMods) => (Object.keys(m) as StatKey[]).map((k) => `${STAT_INFO[k].name} ${modText(k, m[k]!)}`).join(' · ');
