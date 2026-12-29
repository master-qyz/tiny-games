/** 角色界面的属性目录：分组、图标与大白话说明。每个 StatKey 都要在这里有一条，漏了编译不过；说明里的数由 tests/ledger.test.ts 拿模拟层核对 */
import type { Element, StatKey, StatMods } from '../../../../shared/types';
import { ELEMENTS } from '../../../../shared/types';
import { PLAYER } from '../../../../shared/constants';
import { playerBase } from '../../../../shared/formulas';
import { ELEMENT_INFO, STAT_NAME } from '../../../../shared/data/elements';

export type Group = 'main' | 'fight' | 'live' | 'life';
/** pt=点数 pct=百分比 deg=摄氏度 */
export type Unit = 'pt' | 'pct' | 'deg';
export interface Info { g: Group; name: string; icon: string; c: string; unit: Unit; /** 越低越好 */ low?: boolean; /** 为零也占一格：玩家总会找它 */ keep?: boolean; how: string }
export interface Now { lv: number; stats: { maxHp: number; atk: number; def: number; spi: number; mods: StatMods } }

/** 引擎里的定数，单测逐条核对 */
export const FACT = { shieldCap: 1.2, cdrCap: 0.6, spBase: 3, spPct: 0.02, calm: 2.2, calmAfter: 5, stamina: 24, staminaWait: 0.8, run: 8, dodge: 20, glide: 3, swim: 3, comfort: [10, 32] as const, heal: 0.02, healHungry: 0.012, healAfter: 6, critDmgMin: 1.1 };
const m = (k: Exclude<StatKey, `dmg_${Element}` | `res_${Element}`>, g: Group, icon: string, c: string, how: string, o: Partial<Info> = {}): Info => ({ g, name: STAT_NAME[k]!, icon, c, unit: 'pct', how, ...o });
const el = Object.fromEntries(ELEMENTS.flatMap(e => { const n = ELEMENT_INFO[e].name, c = ELEMENT_INFO[e].color; return [
  [`dmg_${e}`, { g: 'fight', name: n + '伤害', icon: e, c, unit: 'pct', how: `${n}系的普攻、幻技和反应更疼。先与「造成伤害」相加，再一起乘。` }],
  [`res_${e}`, { g: 'live', name: n + '抗性', icon: e, c, unit: 'pct', how: `挨${n}系攻击时少受这么多。最多减九成；负数则更疼。` }]]; })) as Record<`dmg_${Element}` | `res_${Element}`, Info>;
export const INFO: Record<StatKey, Info> = {
  hp: m('hp', 'main', 'heart', 'coral', '血条有多长，归零就倒下。自然回血按它的比例回，护盾最多叠到它的 120%。', { unit: 'pt' }),
  atk: m('atk', 'main', 'atk', 'sun', '普攻和幻技有多疼。每一招用的是「你 + 那个位置的灵兽」的攻击，百分比加成则每招都吃得到。', { unit: 'pt' }),
  def: m('def', 'main', 'def', 'mint', '挨打时替你挡掉一部分。越高挡得越多，但永远挡不满。', { unit: 'pt' }),
  spi: m('spi', 'main', 'star', 'grape', '影响治疗、护盾和元素反应的伤害。幻技本身的伤害看攻击，不看它。', { unit: 'pt' }),
  sp: m('sp', 'main', 'drop', 'sky', '放幻技要花灵力。上限越高，能连放的招越多，回得也越快。', { unit: 'pt' }),
  stamina: m('stamina', 'main', 'bolt', 'pink', '疾跑、闪避、滑翔、游泳都花体力，停下来就回。', { unit: 'pt' }),
  crit: m('crit', 'fight', 'crit', 'coral', '每次命中打出暴击的机会。', { keep: true }),
  critDmg: m('critDmg', 'fight', 'crit', 'sun', '打出暴击时，这一下是平时的多少。', { keep: true }),
  dmgDealt: m('dmgDealt', 'fight', 'atk', 'coral', '不分元素，所有伤害一起提高。先与元素伤害相加，再一起乘。', { keep: true }),
  cdr: m('cdr', 'fight', 'clock', 'sky', '幻技的冷却变短。最多减六成，再多也不管用。', { keep: true }),
  leech: m('leech', 'fight', 'heart', 'coral', '打出的伤害，有这一部分变成自己的生命。'),
  healing: m('healing', 'fight', 'heart', 'mint', '你受到的治疗、你给队友的治疗都按它增减。变成负数时回得更少。'),
  reaction: m('reaction', 'fight', 'swap', 'grape', '两种元素撞在一起引爆的反应更疼。底子是灵力强度。'),
  spRegen: m('spRegen', 'fight', 'drop', 'sky', '灵力回得更快。', { keep: true }),
  ultGain: m('ultGain', 'fight', 'eye', 'grape', '真气攒得更快，早一点变身。'),
  ultDur: { ...m('ultDur', 'fight', 'eye', 'grape', '变身多撑几秒。'), unit: 'pt' },
  dmgTaken: m('dmgTaken', 'live', 'def', 'coral', '挨打时最后再多受或少受多少。负数是好事。', { low: true, keep: true }),
  move: m('move', 'live', 'speed', 'mint', '走路、疾跑、滑翔一起变快。', { keep: true }),
  regen: m('regen', 'live', 'heart', 'mint', '每秒回这么多比例的生命，打架时也照回。治疗效果会放大它。'),
  heatRes: m('heatRes', 'live', 'temp', 'coral', '体感高过 32℃ 时，替你抵掉这么多度。踩到熔岩也少受伤。', { unit: 'deg', keep: true }),
  coldRes: m('coldRes', 'live', 'temp', 'sky', '体感低于 10℃ 时，替你暖回这么多度。', { unit: 'deg', keep: true }),
  harvest: m('harvest', 'life', 'pin', 'mint', '砍树、敲石、割草都更快。秘境里翻箱子也快些，吃一半。', { keep: true }),
  luck: m('luck', 'life', 'star', 'sun', '采集和打怪掉得更多，收成品质更好、更容易留下种子，秘境里更容易翻到珍品。', { keep: true }),
  farm: m('farm', 'life', 'sprout', 'mint', '每株作物多收这么多。', { keep: true }),
  capture: m('capture', 'life', 'paw', 'pink', '投契符的成功率乘上它。喂食示好时吃一半。', { keep: true }),
  companion: m('companion', 'life', 'paw', 'grape', '随行灵兽的生命、攻击、防御都按它变强；它们的光环和干活速度吃一半。', { keep: true }),
  craft: m('craft', 'life', 'build', 'sky', '炉灶、工坊做东西更快。'),
  ranch: m('ranch', 'life', 'food', 'sun', '牧场里你的灵兽攒产出更快。'),
  xp: m('xp', 'life', 'book', 'grape', '打怪、采集、制作得到的经验更多。'),
  ...el,
};
export const KEYS = Object.keys(INFO) as StatKey[];
export const MAINS: StatKey[] = ['hp', 'atk', 'def', 'spi', 'sp', 'stamina'];

const n1 = (v: number) => String(Math.round(v * 10) / 10);
export const p1 = (v: number) => `${Math.round(v * 1000) / 10}%`;
const M = (v?: number) => 1 + (v ?? 0);
/** 每秒回灵力：3 点 + 上限的 2%，脱战五秒后 2.2 倍 */
export const spRate = (n: Now, calm = false) => (FACT.spBase + playerBase(n.lv).sp * M(n.stats.mods.sp) * FACT.spPct) * Math.max(0, M(n.stats.mods.spRegen)) * (calm ? FACT.calm : 1);
/** 受到攻击时还剩几成 */
export const armor = (def: number) => 100 / (100 + Math.max(0, def));
export const speedOf = (n: Now) => Math.max(0, M(n.stats.mods.move));
/** 落到眼前的数：这一项此刻到底意味着什么 */
export function effect(k: StatKey, n: Now): string {
  const s = n.stats, x = s.mods, v = x[k] ?? 0;
  if (k.startsWith('dmg_')) return `眼下${INFO[k].name.slice(0, -2)}系伤害 ×${(Math.max(0.1, M(x.dmgDealt) + v)).toFixed(2)}。`;
  if (k.startsWith('res_')) return v ? `眼下只受 ${p1(Math.max(0.1, Math.min(2, 1 - v)) * Math.max(0.1, M(x.dmgTaken)))}。` : '';
  switch (k) {
    case 'hp': return `脱战 ${FACT.healAfter} 秒后每秒回 ${n1(s.maxHp * FACT.heal * Math.max(0, M(x.healing)))}；饱食不到 60 只回六成。`;
    case 'def': return `眼下每次挨打只受 ${p1(armor(s.def))}。`;
    case 'sp': return `眼下每秒回 ${n1(spRate(n))}，脱战 ${FACT.calmAfter} 秒后每秒回 ${n1(spRate(n, true))}。`;
    case 'stamina': return `疾跑每秒花 ${FACT.run}，闪避一次 ${FACT.dodge}，滑翔、游泳每秒 ${FACT.glide}；停手 ${FACT.staminaWait} 秒后每秒回 ${FACT.stamina}。`;
    case 'crit': return `大约每 ${Math.max(1, Math.round(1 / Math.max(0.01, 0.05 + v)))} 下出一次暴击。`;
    case 'critDmg': return `平时打 100，暴击打 ${Math.round(Math.max(FACT.critDmgMin, 1.5 + v) * 100)}。`;
    case 'dmgDealt': return `眼下全部伤害 ×${Math.max(0.1, M(v)).toFixed(2)}。`;
    case 'cdr': return v > FACT.cdrCap ? `已经超过上限，按 60% 算。` : `原本 10 秒的招，眼下 ${n1(10 * (1 - Math.max(-1, v)))} 秒。`;
    case 'spRegen': return `眼下每秒回 ${n1(spRate(n))} 灵力，脱战后 ${n1(spRate(n, true))}。`;
    case 'dmgTaken': return `眼下最后乘 ${Math.max(0.1, M(v)).toFixed(2)}。`;
    case 'move': return v <= -1 ? '眼下被定住，动弹不得。' : `眼下走路每秒 ${n1(PLAYER.walk * speedOf(n))} 米，疾跑 ${n1(PLAYER.sprint * speedOf(n))} 米。`;
    case 'regen': return v ? `眼下每秒回 ${n1(s.maxHp * v * Math.max(0, M(x.healing)))} 点。` : '';
    case 'heatRes': return `气温 ${FACT.comfort[1] + Math.max(0, Math.round(v))}℃ 以内不觉得热。`;
    case 'coldRes': return `气温 ${FACT.comfort[0] - Math.max(0, Math.round(v))}℃ 以上不觉得冷。`;
    default: return '';
  }
}

/** 面板上的数：主属性取整与主界面血条同一口径，其余保留一位百分数 */
export const shown = (k: StatKey, v: number) => k === 'hp' ? Math.ceil(v - 1e-6) : Math.round(INFO[k].unit === 'pct' ? v * 1000 : INFO[k].unit === 'deg' ? v * 10 : v);
export const unitOf = (k: StatKey) => INFO[k].unit === 'pct' ? 0.001 : INFO[k].unit === 'deg' ? 0.1 : 1;
export const text = (k: StatKey, n: number, sign = true) => { const u = INFO[k].unit, v = u === 'pt' ? n : n / 10; return `${v < 0 ? '−' : sign && v > 0 ? '+' : ''}${Math.abs(v)}${u === 'pct' ? '%' : u === 'deg' ? '℃' : ''}`; };
