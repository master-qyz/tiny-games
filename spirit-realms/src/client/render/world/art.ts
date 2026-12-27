/** 各界美术设定：在 WorldTheme 基色之上补充笔触色、岩色、石材、天空装饰等客户端专属配色 */
import type { Biome } from '../../../shared/terrain';
type Tri = [string, string, string];
export interface Art {
  /** 群系地表色：底 / 亮斑 / 暗斑 */ ground: Partial<Record<Biome, Tri>> & { grass: Tri };
  cliff: [string, string]; /** 层理(1)~皴纹(0) */ strata: number; /** 高处岩色与高度区间、强度 */ top: [string, string, number, number, number];
  path: [string, string]; /** 亮/暗笔触乘色 */ dab: [string, string]; dabK: number;
  /** 特殊地表：0 无 1 冰面 2 金属板 3 石砖 4 血肉 5 晶地 6 冥滩 */ sp: number; spec: [string, string]; glow: string;
  stone: [string, string]; cap: string; capK: number; trim: string; lamp: string; wood: string; cloth: [string, string]; roof: [string, string];
  /** 雾距倍率 */ fogK: number;
  /** 地面笔触强度：草笔、沙纹、落叶 */ gk: [number, number, number]; /** 落叶/落瓣两色 */ leaf: [string, string]; /** 草尖色：亮、暖 */ tip: [string, string];
  sky: SkyArt;
}
export interface SkyArt {
  /** 云：覆盖 0..1、蓬松度、亮部色、暗部色 */ cloud: [number, string, string]; /** 天际积云堤高度(0 无) */ bank: number;
  /** 远山层：[色, 高度, 频率, 尖锐] 由远及近 */ ridge: [string, number, number, number][];
  stars: number; aurora: number; nebula: [string, string, number]; sun: [string, number]; moon: [string, number];
  /** 特殊穹顶：'' | swirl 混沌漩涡 | flesh 腹腔 | eclipse 幽月 | gears | mirage */ deco: string;
  /** 白昼系数区间（永夜/秘境用） */ day: [number, number]; /** 夜晚环境光：色、强度；月光：色、强度 */ night: [string, number, string, number];
  /** 晨昏染色 */ dusk: string; /** 整体增亮、光色去饱和 */ gain?: number; pale?: number;
}
const NIGHT: [string, number, string, number] = ['#5f7fc0', 1.05, '#9cc0ff', 1.15];
export const ART: Record<string, Art> = {
  verdant: {
    ground: { grass: ['#86bf57', '#bcd86c', '#58a35a'], forest: ['#6aa950', '#93bf56', '#437f52'], sand: ['#ead9a6', '#f4e8c2', '#cdb98a'], rock: ['#93a873', '#b7bf86', '#6f8f6c'], water: ['#b9a878', '#cfc08e', '#7f8c68'] },
    cliff: ['#8f7d5c', '#cdb98e'], strata: 0.45, top: ['#5aa88c', '#3d86ac', 20, 74, 0.92], path: ['#dcc497', '#bd9f70'], dab: ['#ffefae', '#a9dcc8'], dabK: 0.55, sp: 0, spec: ['#000', '#000'], glow: '#000',
    stone: ['#9c9a88', '#cbc6ae'], cap: '#7fae58', capK: 0.85, trim: '#4f9c8a', lamp: '#ffc46a', wood: '#a87c50', cloth: ['#d9604a', '#f3e6c4'], roof: ['#3f8f86', '#2f6c74'], fogK: 1.1, gk: [1, 0.5, 0.8], leaf: ['#c9a44c', '#9c7a3a'], tip: ['#cfe67a', '#e8e08a'],
    sky: { cloud: [0.5, '#ffffff', '#b8cfe6'], bank: 0.55, ridge: [['#7fb4c8', 0.17, 1.1, 0.5], ['#5f9fae', 0.115, 1.9, 0.45], ['#5b9f88', 0.06, 3.1, 0.3]], stars: 1, aurora: 0, nebula: ['#4a6ab0', '#7a5aa8', 0.5], sun: ['#fff4d0', 1], moon: ['#eaf4ff', 1], deco: '', day: [0, 1], night: NIGHT, dusk: '#ff9a62' },
  },
  ember: {
    ground: { grass: ['#e2ab62', '#f3cb86', '#c98448'], sand: ['#efbf78', '#fbdba0', '#d8904e'], rock: ['#c67d4c', '#dfa060', '#9c5238'], lava: ['#5a2a22', '#7a3626', '#3a1a1a'] },
    cliff: ['#bb6242', '#eeb078'], strata: 0.88, top: ['#c4623c', '#8f3f4a', 16, 60, 0.55], path: ['#f7e2b0', '#dcb679'], dab: ['#fff0c0', '#e8a080'], dabK: 0.55, sp: 0, spec: ['#000', '#000'], glow: '#ff6a1e',
    stone: ['#b06a48', '#e2aa74'], cap: '#f0c684', capK: 0.8, trim: '#3f8a8a', lamp: '#ff9a3c', wood: '#7a4a34', cloth: ['#c23f34', '#f2c25a'], roof: ['#b5482f', '#7e2f2a'], fogK: 1.1, gk: [0.6, 1, 0], leaf: ['#8a5a34', '#c88a4a'], tip: ['#f0cf7a', '#e8a85a'],
    sky: { cloud: [0.22, '#fff0d8', '#dba27e'], bank: 0, ridge: [['#d99a72', 0.1, 1.3, 0.9], ['#bf7150', 0.07, 2.2, 0.95]], stars: 1, aurora: 0, nebula: ['#a04a4a', '#5a2a6a', 0.4], sun: ['#fff2c4', 1.7], moon: ['#ffe2c4', 1.1], deco: 'volcano', day: [0, 1], night: ['#8a6aa8', 1.05, '#ffc0a0', 1.0], dusk: '#ff6a3a' },
  },
  frost: {
    ground: { grass: ['#e6f1f8', '#fbfdff', '#c2d9ec'], snow: ['#eaf3fa', '#ffffff', '#c6dcef'], forest: ['#d3e4ef', '#f0f7fb', '#abc8dc'], rock: ['#cfdfeb', '#eef5fa', '#9db6cd'], crystal: ['#9fdcf0', '#d8f6fc', '#5aa8d4'], water: ['#7fa2bc', '#a5c2d4', '#54809f'], sand: ['#cfdde8', '#e8f0f6', '#a9c0d2'] },
    cliff: ['#56708f', '#b4cadd'], strata: 0.35, top: ['#e6f0f8', '#ffffff', 26, 58, 0.9], path: ['#eaf2f8', '#d2e0ec'], dab: ['#ffffff', '#c4dcf4'], dabK: 0.6, sp: 1, spec: ['#b9ecf8', '#3f92c8'], glow: '#000',
    stone: ['#8399b2', '#c2d2e2'], cap: '#ffffff', capK: 1.1, trim: '#4a86c8', lamp: '#ffd08a', wood: '#6a5a58', cloth: ['#3f6fb0', '#e8eef6'], roof: ['#4a6f9a', '#365678'], fogK: 1.05, gk: [0.26, 1, 0.12], leaf: ['#8fb4cc', '#ffffff'], tip: ['#ffffff', '#cfe8f6'],
    sky: { cloud: [0.4, '#ffffff', '#c0d2e6'], bank: 0.25, ridge: [['#a9c6de', 0.24, 1.2, 1], ['#8fb2d0', 0.16, 2.1, 1], ['#b9d0e2', 0.075, 3.2, 0.8]], stars: 1.3, aurora: 1, nebula: ['#2a7a9a', '#4a5ab8', 0.5], sun: ['#fff8ee', 1], moon: ['#e6f6ff', 1.1], deco: 'halo', day: [0, 1], night: ['#5a8ac8', 1.05, '#a8dcff', 1.2], dusk: '#ffa8a0' },
  },
  tide: {
    ground: { grass: ['#92d068', '#cde37c', '#58b26e'], forest: ['#66b862', '#93cd68', '#3f9362'], sand: ['#f8e8bc', '#fff6dc', '#e4cc92'], rock: ['#b9b08e', '#d8cda8', '#8f9478'], water: ['#ecdcae', '#fbf0cc', '#b8b48c'] },
    cliff: ['#8a7862', '#e0cfae'], strata: 0.7, top: ['#8fcf80', '#62b088', 14, 40, 0.4], path: ['#f2e0b0', '#d4b983'], dab: ['#fff6b8', '#a4e4c8'], dabK: 0.55, sp: 0, spec: ['#000', '#000'], glow: '#000',
    stone: ['#a8a496', '#e2dac4'], cap: '#9fd07a', capK: 0.6, trim: '#e2725a', lamp: '#ffd27a', wood: '#9a7450', cloth: ['#2f8fb0', '#fff0d0'], roof: ['#3a9ab4', '#256f90'], fogK: 1.25, gk: [1, 1, 0.45], leaf: ['#e8b45a', '#f08a6a'], tip: ['#e2f08a', '#f2e89a'],
    sky: { cloud: [0.42, '#ffffff', '#a8cbe6'], bank: 1, ridge: [['#8ccfe0', 0.03, 1.6, 0.4]], stars: 1.2, aurora: 0, nebula: ['#1c6a9a', '#3a4aa0', 0.5], sun: ['#fff8dc', 1.1], moon: ['#f2fbff', 1.5], deco: 'sea', day: [0, 1], night: ['#4a8ac0', 1.05, '#a8e0ff', 1.2], dusk: '#ff8f7a' },
  },
  sky: {
    ground: { grass: ['#78cb88', '#b9de88', '#45ab93'], forest: ['#5fb98c', '#92d08e', '#37948c'], rock: ['#b7a6ca', '#d8cade', '#8d7cac'], sand: ['#e0cfb2', '#f2e4cb', '#c0ab99'] },
    cliff: ['#a08cc2', '#ecd8e4'], strata: 0.6, top: ['#d8e8c8', '#ffffff', 60, 90, 0], path: ['#eedcbd', '#c9b19c'], dab: ['#fff6b4', '#a4dcec'], dabK: 0.55, sp: 0, spec: ['#000', '#000'], glow: '#000',
    stone: ['#c6bcd6', '#f4ecea'], cap: '#8cd08c', capK: 0.6, trim: '#e0b458', lamp: '#ffe08a', wood: '#a07a6a', cloth: ['#7a6ad0', '#fff2dc'], roof: ['#6a86d8', '#4c5fae'], fogK: 1.25, gk: [1, 0.6, 0.7], leaf: ['#ffd0e4', '#fff4c8'], tip: ['#d6f0a0', '#fff0b8'],
    sky: { cloud: [0.45, '#ffffff', '#cfc4ec'], bank: 0.8, ridge: [], stars: 1.4, aurora: 0.25, nebula: ['#6a4ac0', '#c05a9a', 0.9], sun: ['#fff6dc', 1.1], moon: ['#f8f0ff', 1.4], deco: 'sea', day: [0, 1], night: ['#7a6ad0', 1.1, '#c8c0ff', 1.15], dusk: '#ff94a8' },
  },
  shade: {
    ground: { grass: ['#4c6470', '#5f8c88', '#3a4662'], forest: ['#43536c', '#567682', '#343a58'], rock: ['#544c72', '#6f6590', '#3c3658'], swamp: ['#355864', '#4a8a86', '#27384e'], water: ['#1f4450', '#2f6a6a', '#182c40'] },
    cliff: ['#3c3c64', '#8a7eae'], strata: 0.5, top: ['#3e5474', '#6f92b4', 22, 66, 0.8], path: ['#a8a2b6', '#6a6880'], dab: ['#c8fff0', '#b8a8f0'], dabK: 0.55, sp: 6, spec: ['#58e8c8', '#1c5a68'], glow: '#3affd0',
    stone: ['#4a4468', '#8078a4'], cap: '#4f7a78', capK: 0.6, trim: '#5affd8', lamp: '#8affdc', wood: '#4a3c4e', cloth: ['#7a3a8a', '#c8b8e8'], roof: ['#3a3464', '#28234a'], fogK: 1.15, gk: [0.9, 0.7, 0.5], leaf: ['#7a5aa8', '#4fb0a4'], tip: ['#7fd6cc', '#a89ae0'],
    sky: { cloud: [0.34, '#8a74c0', '#2c2450'], bank: 0, ridge: [['#4c3f78', 0.2, 1.3, 1], ['#3a3062', 0.13, 2.3, 1], ['#2a2450', 0.06, 3.6, 0.9]], stars: 0.9, aurora: 0, nebula: ['#6a3ab0', '#2a8a9a', 1.1], sun: ['#d8c0ff', 0], moon: ['#efe0ff', 3], deco: 'eclipse', day: [0.15, 0.4], night: ['#8a82d4', 1.75, '#b8acff', 1.5], dusk: '#8a5ac0', gain: 1.18 },
  },
  gear: {
    ground: { grass: ['#8a8574', '#aa9e80', '#6a6a64'], rock: ['#7a6a58', '#9c8566', '#594d46'], metal: ['#a3977f', '#c4ad82', '#7d7a72'], sand: ['#a08a68', '#bfa67c', '#7e6c56'] },
    cliff: ['#665348', '#a98a62'], strata: 0.9, top: ['#7a6450', '#544a50', 16, 50, 0.5], path: ['#d8bd84', '#a98a58'], dab: ['#ffe8b8', '#a8bcc0'], dabK: 0.4, sp: 2, spec: ['#e0b468', '#5e5a58'], glow: '#ffb050',
    stone: ['#8a7862', '#c8ac7c'], cap: '#8a7a5a', capK: 0.25, trim: '#d89a48', lamp: '#ffcf7a', wood: '#6a4a38', cloth: ['#b04a34', '#e8d0a0'], roof: ['#4a8a80', '#a8703c'], fogK: 1.15, gk: [0.5, 0.8, 0], leaf: ['#8a6a44', '#c8a060'], tip: ['#c8c07a', '#d8a860'],
    sky: { cloud: [0.5, '#fbe2b8', '#a08872'], bank: 0.35, ridge: [], stars: 0.7, aurora: 0, nebula: ['#3a5a6a', '#8a5a3a', 0.4], sun: ['#ffecc0', 1.2], moon: ['#fff0d0', 1.1], deco: 'gears', day: [0, 1], night: ['#6a90a4', 1.1, '#c4d8e0', 1.05], dusk: '#ff9a4a' },
  },
  primal: {
    ground: { grass: ['#b27a9a', '#eab09a', '#79609c'], forest: ['#9166a6', '#c78cb4', '#5f4c90'], rock: ['#9a789e', '#d0a2a4', '#6a5688'], sand: ['#ffe2bc', '#fff4dc', '#e2b494'], crystal: ['#c9a0d8', '#ffdcc0', '#8a6cc0'], water: ['#8a6ab8', '#c89ad0', '#5a4696'] },
    cliff: ['#6c5494', '#d2a2b4'], strata: 0.5, top: ['#f0c098', '#ffe8c0', 14, 26, 0.35], path: ['#ffe6bc', '#dcb290'], dab: ['#ffeeb8', '#bcb0ff'], dabK: 0.6, sp: 5, spec: ['#ffe0a8', '#a070ff'], glow: '#ffb8f0',
    stone: ['#6a5690', '#c49ab0'], cap: '#e8a88c', capK: 0.5, trim: '#ffd070', lamp: '#ffe09a', wood: '#7a5470', cloth: ['#8a4ad0', '#ffe0a8'], roof: ['#a8508a', '#6a3a8a'], fogK: 1.2, gk: [1, 0.6, 0.6], leaf: ['#ffd890', '#ff9ac0'], tip: ['#ffd0b0', '#fff0c0'],
    sky: { cloud: [0.3, '#ffe6cc', '#9a6ab0'], bank: 0.3, ridge: [], stars: 1.5, aurora: 0.5, nebula: ['#c05ab8', '#ff9a5a', 1.4], sun: ['#fff4d0', 1.3], moon: ['#ffe8f8', 1.3], deco: 'swirl', day: [0, 1], night: ['#a070c8', 1.15, '#ffc8f0', 1.15], dusk: '#ff8a5a' },
  },
  tomb: {
    ground: { grass: ['#76855f', '#97a470', '#5a6c54'], rock: ['#8c8674', '#a8a088', '#6c6a60'], sand: ['#948c74', '#b0a688', '#746e5e'] },
    cliff: ['#6c6e62', '#a9a58f'], strata: 0.6, top: ['#5c6a5a', '#4a5a5e', 8, 20, 0.8], path: ['#b4aa8e', '#8c846e'], dab: ['#fff4c8', '#a8c0b8'], dabK: 0.45, sp: 3, spec: ['#a8a08a', '#5a584e'], glow: '#000',
    stone: ['#77756a', '#aeaa96'], cap: '#6f8458', capK: 0.55, trim: '#5f9a86', lamp: '#8fe0c0', wood: '#5a4a3e', cloth: ['#8a3a34', '#cfc6a8'], roof: ['#4a5c58', '#363f40'], fogK: 1.15, gk: [0.8, 0.5, 0.6], leaf: ['#8a7a4a', '#6a5a3a'], tip: ['#a8b878', '#c0b47c'],
    sky: { cloud: [0.7, '#b6bab0', '#5c666a'], bank: 0, ridge: [['#6c7876', 0.2, 1.5, 1], ['#56625f', 0.12, 2.6, 1]], stars: 0.4, aurora: 0, nebula: ['#3a5a5a', '#4a4a5a', 0.4], sun: ['#f6f0d8', 0.8], moon: ['#e8f4ec', 1.4], deco: 'swords', day: [0.62, 0.85], night: ['#86a0a8', 1.5, '#d4e8dc', 1.35], dusk: '#b0a070', gain: 1.48 },
  },
  mirage: {
    ground: { grass: ['#74a4b8', '#a4cccc', '#5f86b4'], sand: ['#aa9cc6', '#d2b6cc', '#8884b6'], rock: ['#a294bc', '#c6b2cc', '#7c74a8'], water: ['#b8a8dc', '#dcc8e6', '#8486cc'] },
    cliff: ['#6a5c9c', '#b49cc8'], strata: 0.5, top: ['#e8d8ea', '#ffffff', 50, 80, 0], path: ['#f2d6b4', '#cfa08e'], dab: ['#ffe4e8', '#b8c4ff'], dabK: 0.55, sp: 3, spec: ['#fbf2ec', '#b6a2cc'], glow: '#ffb8e8',
    stone: ['#6c6494', '#b4a4c6'], cap: '#a99ad8', capK: 0.3, trim: '#d8607a', lamp: '#ffb27a', wood: '#b0483f', cloth: ['#e080a8', '#fff0e8'], roof: ['#4a4a94', '#302c64'], fogK: 1.35, gk: [0.8, 0.5, 0.8], leaf: ['#ffc0dc', '#fff0f6'], tip: ['#c8dcf0', '#f0c8e0'],
    sky: { cloud: [0.55, '#fff4f6', '#c8a8d8'], bank: 0.7, ridge: [], stars: 1, aurora: 0.35, nebula: ['#8a6ad0', '#ff9ac0', 1.2], sun: ['#fff4e8', 1.5], moon: ['#fff4fc', 2], deco: 'mirage', day: [0.55, 0.9], night: ['#a088d8', 1.25, '#ffd0ec', 1.1], dusk: '#ff9ab0' },
  },
  maw: {
    ground: { grass: ['#b86a70', '#e09a86', '#8a4a68'], sand: ['#c07a78', '#eaac94', '#96546e'], rock: ['#a05a68', '#cc8478', '#7c4060'], swamp: ['#7a8a2c', '#b6cc4a', '#50601c'] },
    cliff: ['#93405a', '#dc9080'], strata: 0.15, top: ['#7a2a3c', '#4a1828', 6, 16, 0.8], path: ['#d8a08a', '#b0665e'], dab: ['#ffd0b0', '#d890b8'], dabK: 0.5, sp: 4, spec: ['#ff8a78', '#5e1a30'], glow: '#d8ff4a',
    stone: ['#c8b496', '#efe2c4'], cap: '#a04858', capK: 0.45, trim: '#c8e85a', lamp: '#d8f06a', wood: '#6a3a38', cloth: ['#6a3a4a', '#c89a8a'], roof: ['#7a3a44', '#5a2430'], fogK: 1.2, gk: [0.3, 0.4, 0], leaf: ['#7a2a3a', '#e0a08a'], tip: ['#f0b49a', '#e08a8a'],
    sky: { cloud: [0, '#7a2a34', '#3a1420'], bank: 0, ridge: [], stars: 0, aurora: 0, nebula: ['#000000', '#000000', 0], sun: ['#ffb090', 0], moon: ['#ffb090', 0], deco: 'flesh', day: [0.8, 0.8], night: ['#c06a78', 1.4, '#ffa890', 1.2], dusk: '#a03a44', gain: 1.3, pale: 0.5 },
  },
};
export const artOf = (id: string): Art => ART[id] ?? ART.verdant;
