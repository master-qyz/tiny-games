/** 灵枢柱换算：灵兽个体 + 工种 + 纹柱灵纹 -> 设施参数（DESIGN 1.7）。纯函数，sim 与 UI 共用 */
import type { BeastInst, Element, SkillMod, WorkKind } from '../types';
import { getSpecies, getTrait } from '../data';
import { ELEMENT_INFO, WORK_INFO } from '../data/elements';
import { clamp } from '../math';
import { ease, either } from './mods';

export interface FacilitySpec {
  /** 作用半径(m) */ radius: number;
  /** 效率倍率：1 = 一只 1 级工种、心情良好的凡品灵兽；作用量随之缩放 */ eff: number;
  /** 两次作业间隔(秒)，已含提速 */ interval: number;
  /** 每次作业处理的目标数 */ parallel: number;
  /** 双倍产出概率 0..0.9 */ dbl: number;
  /** 持续类效果（湿润/照明/供热余温/镇守技能）的时长倍率 */ dur: number;
  /** 灌注灵纹带来的第二工种（以 60% 效率运行） */ extraWork?: WorkKind;
  /** 半径内建筑护盾（耐久比例，每次作业刷新） */ shield: number;
  /** 每次作业回复驻守灵兽的心情 */ mood: number;
  /** 每条换算说明 */ lines: { from: string; text: string }[];
}
export const ELEMENT_WORK: Record<Element, WorkKind> = { fire: 'heat', water: 'water', ice: 'cool', thunder: 'power', wind: 'reap', wood: 'grow', rock: 'mine', shadow: 'haul', light: 'light' };
/** 各工种基础间隔(秒) */
const BASE_INTERVAL: Record<WorkKind, number> = { heat: 3, water: 5, grow: 5, chop: 4, mine: 4.5, reap: 4, power: 2, cool: 5, craft: 3, ranch: 10, light: 4, guard: 4, haul: 3 };
/** 各工种不看的参数：收割不讲力道，搬运不讲成色，焙火、供电之类常开不歇，没有「次数」可言 */
const BLIND: Partial<Record<WorkKind, readonly ('eff' | 'times' | 'dbl' | 'dur')[]>> = {
  reap: ['eff', 'dur'], haul: ['eff', 'dbl', 'dur'], water: ['dbl'], grow: ['dur'], chop: ['dur'], mine: ['dur'],
  heat: ['times', 'dbl', 'dur'], cool: ['times', 'dbl', 'dur'], craft: ['times', 'dbl', 'dur'], ranch: ['times', 'dbl', 'dur'], power: ['times', 'dbl', 'dur'], light: ['times', 'dbl'],
};
const pct = (v: number) => `${Math.round(v * 100)}%`;

const traitWork = (inst: BeastInst) => [...inst.traits, ...(inst.mut ? [inst.mut] : [])].reduce((n, t) => n + (getTrait(t)?.work ?? 0), 0);
/** 工种等级：灵兽天赋 + 特性；没有天赋的工种只有镇守可勉强胜任(1 级) */
export function workLevel(inst: BeastInst, work: WorkKind): number {
  const base = getSpecies(inst.sp)?.work[work] ?? (work === 'guard' ? 1 : 0);
  return base > 0 ? Math.min(8, base + traitWork(inst)) : 0;
}
/** 可选工种，按等级降序；任何灵兽都能镇守（释放兵位幻技），天赋未写明时排在最后 */
export function pillarWorks(inst: BeastInst): WorkKind[] {
  const w = getSpecies(inst.sp)?.work ?? {}, l = (Object.keys(w) as WorkKind[]).filter(k => (w[k] ?? 0) > 0).sort((a, b) => w[b]! - w[a]!);
  return l.includes('guard') ? l : [...l, 'guard'];
}
/** runes：影响该柱的每只纹柱灵兽的 runeModsOf 结果 */
export function compileFacility(inst: BeastInst, work: WorkKind, runes: SkillMod[][]): FacilitySpec {
  const lv = workLevel(inst, work), sp = getSpecies(inst.sp), lines: FacilitySpec['lines'] = [];
  const mood = clamp(inst.mood / 100, 0, 1), moodK = 0.5 + 0.7 * mood;
  let radius = 7 + lv, eff = (0.6 + 0.4 * lv) * (1 + (inst.lv - 1) * 0.02) * moodK * (1 + inst.bond / 100 * 0.1), speed = 1 + 0.06 * lv, parallel = 1 + Math.floor(lv / 2), dbl = 0, dur = 1, shield = 0, heal = 0, extraWork: WorkKind | undefined;
  lines.push({ from: sp?.name ?? '灵兽', text: `${WORK_INFO[work].name} ${lv} 级，心情 ${Math.round(inst.mood)}，基础效率 ×${eff.toFixed(2)}` });
  for (const id of inst.mut ? [...inst.traits, inst.mut] : inst.traits) {
    const t = getTrait(id); if (!t) continue; const s = t.stats ?? {}, b = work === 'craft' ? s.craft ?? 0 : work === 'ranch' ? s.ranch ?? 0 : work === 'grow' || work === 'water' ? s.farm ?? 0 : work === 'guard' ? s.atk ?? 0 : s.harvest ?? 0;
    if (b) eff *= 1 + b; if (t.work || b) lines.push({ from: `特性·${t.name}`, text: [t.work && `工种等级 +${t.work}`, b && `效率 ${b > 0 ? '+' : ''}${pct(b)}`].filter(Boolean).join('，') });
  }
  let rad = 1, spd = 1, bonus = 0, wmul = 1, n = 0;
  runes.forEach((mods, i) => {
    const got: string[] = [], other = (k: number, what: string) => { bonus += k; got.push(`${what}：效率 +${pct(k)}`); };
    for (const m of mods) switch (m.k) {
      case 'multi': n += m.add; got.push(`并行目标 +${m.add}`); break;
      case 'chain': case 'split': { const c = Math.max(1, Math.round((m.k === 'chain' ? m.jumps : m.count) / 2)); n += c; got.push(`连带目标 +${c}`); break; }
      case 'bounce': case 'pierce': { const c = Math.max(1, Math.round(m.add / 2)); n += c; got.push(`延及目标 +${c}`); break; }
      case 'area': case 'range': rad *= m.mul; got.push(`半径 ×${m.mul.toFixed(2)}`); break;
      case 'cdr': spd /= Math.max(0.3, m.mul); got.push(`作业速度 ×${(1 / Math.max(0.3, m.mul)).toFixed(2)}`); break;
      case 'haste': spd *= 1 + m.v * 0.5; got.push(`作业速度 +${pct(m.v * 0.5)}`); break;
      case 'echo': case 'mirror': case 'clone': { const k = m.k === 'echo' ? m.power * m.times : m.power; dbl = either(dbl, Math.min(0.6, k * 0.6)); got.push(`双倍产出 +${pct(Math.min(0.6, k * 0.6))}`); break; }
      case 'refund': dbl = either(dbl, m.chance * 0.6); got.push(`双倍产出 +${pct(m.chance * 0.6)}`); break;
      case 'infuse': { const w = ELEMENT_WORK[m.element]; if (w !== work && !extraWork) { extraWork = w; got.push(`灌注${ELEMENT_INFO[m.element].name}：兼任${WORK_INFO[w].name}`); } else other(0.15, `灌注${ELEMENT_INFO[m.element].name}`); break; }
      case 'guard': shield += 0.15 * m.shield; got.push(`建筑护盾 +${pct(0.15 * m.shield)}`); break;
      case 'leech': heal += Math.max(0.2, m.v * 8); got.push(`每次作业心情 +${Math.max(0.2, m.v * 8).toFixed(1)}`); break;
      case 'world': wmul *= m.mul; if (m.mul !== 1) got.push(`作用量 ×${m.mul.toFixed(2)}`); if (m.add) other(0.15, '额外作用'); break;
      case 'dur': dur *= m.mul; got.push(`持续 ×${m.mul.toFixed(2)}`); break;
      case 'totem': case 'trail': case 'orbit': { const k = 1 + Math.min(0.6, m.dur * 0.05); dur *= k; got.push(`持续 ×${k.toFixed(2)}`); break; }
      case 'cost': wmul *= ease(1 / Math.max(0.4, m.mul), 0.5); got.push(`省力：作用量 ×${ease(1 / Math.max(0.4, m.mul), 0.5).toFixed(2)}`); break;
      case 'power': if (m.mul >= 1) other(Math.max(0.05, (m.mul - 1) * 0.8), '威力'); else { bonus -= (1 - m.mul) * 0.5; got.push(`效率 -${pct((1 - m.mul) * 0.5)}`); } break;
      case 'overcharge': other(0.15 + (m.mul - 1) * 0.3, '过载'); heal -= 0.3; got.push('每次作业心情 -0.3'); break;
      case 'homing': case 'boomerang': case 'grow': case 'prism': case 'status': case 'knock': case 'crit': case 'execute': case 'blast': case 'gravity': case 'mine': case 'skyfall': case 'ramp': case 'proc': other(0.15, FALLBACK[m.k]); break;
    }
    if (got.length) lines.push({ from: runes.length > 1 ? `纹柱·${'甲乙丙丁戊己庚辛'[i] ?? i + 1}` : '纹柱', text: got.join('，') });
  });
  const lift = (1 + clamp(bonus, -0.5, 1.5)) * clamp(wmul, 0.3, 4);
  // 灵纹落在本工种用不上的参数上时，折成用得上的那一项，不叫任何一枚白刻
  const blind = BLIND[work] ?? [], skip = (k: 'eff' | 'times' | 'dbl' | 'dur') => blind.includes(k);
  const k = (skip('eff') ? Math.max(1, lift) : 1) * (skip('times') ? (1 + 0.1 * Math.max(0, n)) * ease(clamp(spd, 0.5, 3), 0.5) : 1) * (skip('dbl') ? 1 + dbl * 0.5 : 1) * (skip('dur') ? Math.max(1, ease(dur, 0.5)) : 1);
  if (k > 1.004) {
    if (work === 'reap') { const v = Math.min(0.45, (k - 1) * 0.35); dbl = either(dbl, v); lines.push({ from: '折算', text: `下刀利落：双倍产出 +${pct(v)}` }); }
    else if (work === 'haul') { spd *= k; lines.push({ from: '折算', text: `脚力见长：作业速度 ×${k.toFixed(2)}` }); }
    else { eff *= k; lines.push({ from: '折算', text: `${WORK_INFO[work].name}用不上的灵纹之力化作效率 ×${k.toFixed(2)}` }); }
  }
  radius = clamp(radius * clamp(rad, 0.5, 2.2), 4, 26); parallel = Math.min(16, parallel + n); eff *= lift;
  const interval = Math.max(0.5, BASE_INTERVAL[work] / (speed * clamp(spd, 0.5, 3)));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return { radius: r2(radius), eff: r2(lv > 0 ? eff : 0), interval: r2(interval), parallel, dbl: r2(Math.min(0.9, dbl)), dur: r2(clamp(dur, 0.4, 3)), ...(extraWork && { extraWork }), shield: r2(Math.min(1, shield)), mood: r2(heal), lines };
}
const FALLBACK = { homing: '自寻活计', boomerang: '往返不空手', grow: '渐入佳境', prism: '五行轮替', status: '余效', knock: '劲力', crit: '巧劲', execute: '干脆利落', blast: '爆裂', gravity: '牵引', mine: '预埋灵符', skyfall: '天降助力', ramp: '熟能生巧', proc: '灵机一动' } as const;
