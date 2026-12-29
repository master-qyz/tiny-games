import type { Element, Family, WorldFx, Rarity, LoadoutSlot, WorkKind, StatKey } from '../types';
export const ELEMENT_INFO: Record<Element, { name: string; color: string; soft: string; dark: string }> = {
  fire: { name: '焰', color: '#ff6b35', soft: '#ffc09a', dark: '#8f2410' },
  water: { name: '水', color: '#2f9bff', soft: '#a9dcff', dark: '#0f3f8a' },
  ice: { name: '冰', color: '#7fe3ff', soft: '#dff8ff', dark: '#2a7fa8' },
  thunder: { name: '雷', color: '#b98bff', soft: '#e6d6ff', dark: '#4e2a9c' },
  wind: { name: '风', color: '#5fe3b0', soft: '#d0fbe9', dark: '#1d7a5a' },
  wood: { name: '木', color: '#7ccf4b', soft: '#d6f3b8', dark: '#33691a' },
  rock: { name: '岩', color: '#e0a63c', soft: '#f6dfa8', dark: '#7a5214' },
  shadow: { name: '影', color: '#8a4bd1', soft: '#cfb0f0', dark: '#2b1250' },
  light: { name: '光', color: '#ffe27a', soft: '#fff7d1', dark: '#a87b12' },
};
/** 元素默认生活作用（× gauge × 技能威力档） */
export const ELEMENT_WORLD: Record<Element, WorldFx> = {
  fire: { heat: 1, chop: 0.6 },
  water: { water: 0.5, chill: 0.2 },
  ice: { chill: 1, mine: 0.6 },
  thunder: { charge: 1, mine: 0.6 },
  wind: { gust: 1, reap: 1, chop: 0.5 },
  wood: { grow: 20, chop: 1, lure: 0.3 },
  rock: { mine: 1.5, till: 1, mend: 0.5 },
  shadow: { reveal: 0.5, reap: 0.8, lure: 0.2 },
  light: { light: 1, grow: 8, reveal: 1 },
};
export const FAMILY_INFO: Record<Family, { name: string; color: string }> = {
  beast: { name: '走兽', color: '#d99a5b' }, bird: { name: '飞羽', color: '#8fd3ff' }, scale: { name: '鳞甲', color: '#5fbf8f' }, bug: { name: '虫豸', color: '#c6d64f' },
  plant: { name: '草木', color: '#6cbf4a' }, aqua: { name: '水族', color: '#4aa8e0' }, spirit: { name: '灵体', color: '#b58be8' }, mech: { name: '机巧', color: '#c7b299' },
};
export const RARITY_INFO: Record<Rarity, { name: string; color: string }> = {
  1: { name: '凡', color: '#c9d1d3' }, 2: { name: '良', color: '#7fd37a' }, 3: { name: '珍', color: '#5aa9ff' }, 4: { name: '极', color: '#c67bff' }, 5: { name: '神', color: '#ffb43c' },
};
export const SLOT_INFO: Record<LoadoutSlot, { name: string; full: string; key?: string }> = {
  weapon: { name: '兵', full: '兵 · 武器', key: '右键' }, armor: { name: '甲', full: '甲 · 护甲', key: 'Q' }, wing: { name: '遁', full: '遁 · 身法', key: 'E' }, relic: { name: '器', full: '器 · 法器', key: 'R' },
  r1: { name: '纹', full: '灵纹 · 兵遁' }, r2: { name: '纹', full: '灵纹 · 遁器' }, r3: { name: '纹', full: '灵纹 · 器甲' }, r4: { name: '纹', full: '灵纹 · 甲兵' },
  core: { name: '骑', full: '坐骑 · 骑乘', key: 'H' }, f1: { name: '随', full: '随行 · 一' }, f2: { name: '随', full: '随行 · 二' },
};
/** 到这个等级便开启的阵位；不在表里的（其余纹位）由科技开启。模拟层判定与界面说明都以此为准 */
export const SLOT_LV: Partial<Record<LoadoutSlot, number>> = { weapon: 1, f1: 1, wing: 3, core: 4, r1: 5, relic: 7, armor: 10, f2: 10 };
export const WORK_INFO: Record<WorkKind, { name: string; desc: string }> = {
  heat: { name: '焙火', desc: '为范围内熔炉、灶台供热加速，并提升气温' }, water: { name: '灌溉', desc: '自动浇灌范围内作物' }, grow: { name: '培育', desc: '催熟范围内作物并提升品质' },
  chop: { name: '采伐', desc: '自动采伐并把木材送入箱子' }, mine: { name: '采掘', desc: '自动采矿并把矿石送入箱子' }, reap: { name: '收割', desc: '自动收割成熟作物并补种' },
  power: { name: '发电', desc: '为机巧设施供电' }, cool: { name: '冷藏', desc: '保鲜并降低气温' }, craft: { name: '匠作', desc: '加速范围内工坊' },
  ranch: { name: '牧养', desc: '照料牧场灵兽，提升心情与产出' }, light: { name: '照明', desc: '照亮范围，夜间作物继续生长' }, guard: { name: '镇守', desc: '施放兵位幻技攻击来犯之敌' }, haul: { name: '搬运', desc: '把掉落物收入箱子' },
};
export const STAT_NAME: Partial<Record<StatKey, string>> = {
  hp: '生命', atk: '攻击', def: '防御', spi: '灵力强度', crit: '暴击率', critDmg: '暴击伤害', cdr: '冷却缩减', move: '移动速度', leech: '吸血', regen: '每秒回复', sp: '灵力上限', spRegen: '灵力回复', stamina: '体力上限',
  harvest: '采集效率', luck: '机缘', capture: '捕捉率', xp: '经验', farm: '种植产量', craft: '制作速度', ranch: '牧养产出', heatRes: '耐热', coldRes: '耐寒', dmgTaken: '受到伤害', dmgDealt: '造成伤害', healing: '治疗效果', reaction: '反应强度', companion: '随行强度', ultGain: '真气积攒', ultDur: '变身延长',
  ...Object.fromEntries((Object.keys(ELEMENT_INFO) as Element[]).flatMap(e => [[`dmg_${e}`, ELEMENT_INFO[e].name + '伤害'], [`res_${e}`, ELEMENT_INFO[e].name + '抗性']])),
};
