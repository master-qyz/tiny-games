import { ULT_BEASTS } from './ult-beasts';

export type SixStyle = 'brace' | 'bloom' | 'pack' | 'field' | 'beat' | 'shadow';
export interface UltPin { id: number; x: number; y: number; z: number }
export interface UltGauge {
  style: UltStyle; seg: number; pins: UltPin[]; order?: 'focus' | 'split';
  anchor?: [number, number, number]; radius?: number; embers?: [number, number][]; beatTime?: number; beatStart?: number; beatMask?: number; tolerance?: number; distance?: number; blocked?: string;
}
export const ULT_RULE = {
  tempAtk: .36, stacked: 1.76, chainWindow: 8, chainLimit: 8, chainPower: .36, awakened: .065,
  wave: .38, length: 8, width: 3, bow: 24, cap: 3,
  hitGap: .3, cut: .5, killGap: 2, minCd: 2.5, stepGap: .8, taken: .75, hard: .5,
};
const nine = {
  sp: 'leafox', name: '九刃合一', star: 1, color: 'var(--mint)', icon: 'sword',
  line: '普攻和幻技打满九格，再按变身键向前斩。', hint: '命中攒满九格再斩',
  ready: (g: UltGauge) => g.seg >= 9,
  base: 1.08, power: 6, wind: .35, reach: 9, span: 4,
} as const;

export const ULT_STYLES = {
  nine,
  mark: {
    sp: 'skyqilin', name: '雷印齐爆', star: 2, color: 'var(--r4)', icon: 'bolt',
    line: '挂满三印就能引爆，多给几只挂印，一起炸更痛。', hint: '再挂到三印就能引爆',
    ready: (g: UltGauge) => g.seg >= 3,
    base: .83, power: .55, extra: .15, layers: 5, life: 12, extraCap: 2,
  },
  recall: {
    sp: 'swordspirit', name: '万剑归宗', star: 3, color: 'var(--sun)', icon: 'morph',
    line: '每三格钉一剑，走位让金线穿过敌人，再按变身键收剑。', hint: '攒三格，先钉一剑',
    ready: (g: UltGauge) => !!g.pins.length,
    base: .8, power: 2.8, overlap: .35, behind: 2, width: 2.5, perPin: 3,
  },
  brace: {
    sp: 'pebblehog', name: '金钟反震', star: 1, color: 'var(--sun)', icon: 'shield',
    line: '受击也攒格，满九贴身震敌，给近处队友加盾。', hint: '攒满九格，受击也能攒',
    ready: (g: UltGauge) => g.seg >= 9,
    base: 1.07, hurtGain: 1, hurtGap: 1, hurtCap: 2, power: 5.5, radius: 5, shieldRadius: 4, shield: .03, shieldSeconds: 2,
  },
  bloom: {
    sp: 'mossbun', name: '花开回春', star: 1, color: 'var(--mint)', icon: 'heart',
    line: '六格能救人，九格伤害和治疗更强，靠近队友再开。', hint: '六格回春，九格盛放',
    ready: (g: UltGauge) => g.seg >= 6,
    base: 1.2, radius: 6, power: 4, heal: .04, fullPower: 6, fullHeal: .07, healCap: .09, healWindow: 3,
  },
  pack: {
    sp: 'dewmoth', name: '群灵听令', star: 2, color: 'var(--sun)', icon: 'paw',
    line: '每三格出一灵，普攻点名集火，幻技改令分扑。', hint: '攒三格，靠近敌人再放',
    ready: (g: UltGauge) => g.seg >= 3 && !!g.order,
    base: .96, step: 3, spirits: 3, resistEach: .02, range: 12, focusPower: 1.4, splashRadius: 3, splashPower: 3.5,
  },
  field: {
    sp: 'verdantstag', name: '地火围城', star: 2, color: 'var(--sun)', icon: 'fire',
    line: '三格定阵，把敌人留在阵里蓄火，满九格收阵。', hint: '三格定阵，九格收火',
    ready: (g: UltGauge) => g.seg >= 9 && !!g.anchor,
    base: 1.14, plantAt: 3, radius: 5, initialEmbers: 0, emberInterval: .6, perFoe: 3, totalCap: 9, power: 1, perEmber: 1,
  },
  beat: {
    sp: 'pearlclam', name: '踏鼓三连', star: 3, color: 'var(--r4)', icon: 'drum',
    line: '九格开鼓，圈碰鼓沿时再按同一键，连踩三拍。', hint: '攒满九格开鼓',
    ready: (g: UltGauge) => g.beatTime !== undefined || g.seg >= 9,
    base: .86, radius: 5, power: .6, beats: 3, period: .65, tolerance: .15, beatPower: 4.4, lastSlow: .15, slowSeconds: 1,
  },
  shadow: {
    sp: 'inkoct', name: '移形换影', star: 3, color: 'var(--mint)', icon: 'mirror',
    line: '三格留影，离影五米以上，满格炸开身边敌人并回影。', hint: '三格留影，九格回影',
    ready: (g: UltGauge) => g.seg >= 9 && !!g.anchor && !g.blocked,
    base: 1.15, anchorAt: 3, radius: 4, minRange: 5, maxRange: 12, power: 1, farPower: 14,
  },
} as const;
export type UltStyle = keyof typeof ULT_STYLES;
export const STYLES = Object.keys(ULT_STYLES) as UltStyle[];
export const styleOf = (sp?: string): UltStyle => sp && ULT_BEASTS[sp]?.style || 'nine';
export function ruleOf(style: UltStyle) {
  return style;
}
export const spiritCount = (seg: number) => Math.min(ULT_STYLES.pack.spirits, Math.floor(seg / ULT_STYLES.pack.step));
export const canBurst = (g: UltGauge) => !g.blocked && ULT_STYLES[g.style].ready(g);
export const markBonus = (n: number) => 1 + ULT_STYLES.mark.extra * Math.min(ULT_STYLES.mark.extraCap, Math.max(0, n - 1));
