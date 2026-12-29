export type UltStyle = 'nine' | 'mark' | 'recall';
export interface UltPin { id: number; x: number; y: number; z: number }
export interface UltGauge { style: UltStyle; seg: number; pins: UltPin[] }
export const ULT_STYLES: Record<UltStyle, { name: string; star: 1 | 2 | 3; line: string }> = {
  nine: { name: '九刃合一', star: 1, line: '普攻和幻技打满九格，再按变身键向前斩。' },
  mark: { name: '雷印齐爆', star: 2, line: '挂满三印就能引爆，多给几只挂印，一起炸更痛。' },
  recall: { name: '万剑归宗', star: 3, line: '每三格钉一剑，走位让金线穿过敌人，再按变身键收剑。' },
};
export const styleOf = (sp?: string): UltStyle => sp === 'skyqilin' ? 'mark' : sp === 'swordspirit' ? 'recall' : 'nine';
export const canBurst = (g: UltGauge) => g.style === 'recall' ? !!g.pins.length : g.seg >= (g.style === 'mark' ? 3 : 9);
export const ULT_RULE = {
  wave: .3, length: 8, width: 3, bow: 24, cap: 3,
  hitGap: .3, cut: .5, killGap: 2, minCd: 2.5, stepGap: .8, taken: .75, hard: .5,
  nine: 6, wind: .35, reach: 9, span: 4,
  mark: .55, extra: .15, layers: 5, life: 12,
  base: { nine: .98, mark: .79, recall: .8 },
  recall: 2.8, overlap: .35, behind: 2, line: 2.5,
};
