export interface UltPin { id: number; x: number; y: number; z: number }
export interface UltGauge { style: UltStyle; seg: number; pins: UltPin[] }
export const ULT_RULE = {
  tempAtk: .36, stacked: 1.76, chainWindow: 8, chainLimit: 8, chainPower: .36, awakened: .065,
  wave: .38, length: 8, width: 3, bow: 24, cap: 3,
  hitGap: .3, cut: .5, killGap: 2, minCd: 2.5, stepGap: .8, taken: .75, hard: .5,
};
export const ULT_STYLES = {
  nine: {
    sp: 'leafox', name: '九刃合一', star: 1, color: 'var(--mint)', icon: 'sword',
    line: '普攻和幻技打满九格，再按变身键向前斩。', hint: '命中攒满九格再斩',
    ready: (g: UltGauge) => g.seg >= 9,
    base: 1.08, power: 6, wind: .35, reach: 9, span: 4,
  },
  mark: {
    sp: 'skyqilin', name: '雷印齐爆', star: 2, color: 'var(--r4)', icon: 'bolt',
    line: '挂满三印就能引爆，多给几只挂印，一起炸更痛。', hint: '再挂到三印就能引爆',
    ready: (g: UltGauge) => g.seg >= 3,
    base: .79, power: .55, extra: .15, layers: 5, life: 12, extraCap: 2,
  },
  recall: {
    sp: 'swordspirit', name: '万剑归宗', star: 3, color: 'var(--sun)', icon: 'morph',
    line: '每三格钉一剑，走位让金线穿过敌人，再按变身键收剑。', hint: '攒三格，先钉一剑',
    ready: (g: UltGauge) => !!g.pins.length,
    base: .8, power: 2.8, overlap: .35, behind: 2, width: 2.5, perPin: 3,
  },
} as const;
export type UltStyle = keyof typeof ULT_STYLES;
export const STYLES = Object.keys(ULT_STYLES) as UltStyle[];
const bySpecies = new Map<string, UltStyle>(STYLES.map(k => [ULT_STYLES[k].sp, k]));
export const styleOf = (sp?: string): UltStyle => sp && bySpecies.get(sp) || 'nine';
export const canBurst = (g: UltGauge) => ULT_STYLES[g.style].ready(g);
export const markBonus = (n: number) => 1 + ULT_STYLES.mark.extra * Math.min(ULT_STYLES.mark.extraCap, Math.max(0, n - 1));
