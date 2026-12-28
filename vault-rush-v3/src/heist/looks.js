// 六家银行的光影设计：时间与撤离路线衔接（傍晚 / 落日 / 夜 / 黎明 / 雨 / 落日）。
// 坐标一律用格子（cx, cz，可带小数）；长度用米。light.js 把这些画成一张"灯光图"，由主光投到整个场景上。
import * as THREE from 'three';
import { FLOOR4, LOOK4, NIGHT_COLOR } from '../data/specialLook.js';

const _a = new THREE.Color(), _b = new THREE.Color();
export const mix = (a, b, t) => '#' + _a.set(a).lerp(_b.set(b), t).getHexString();

/**
 * sun:  { dir 指向光源, color, k 最亮处的强度 }
 * hemi: [天, 地, 强度]
 * base: 各种地面的底光 { yard, '.', ':', ';', out }，显示空间颜色
 * win:  [cx, cz, 宽, 长, 列, 行, 强度, 种类]  种类：pane 直窗 | arch 拱窗 | blind 百叶 | sky 天窗(正放) | tube 灯管(正放)。直窗、拱窗、百叶沿光的方向斜铺
 * yard: 院子里的光：[[cx, cz, 半径米, 颜色, 强度], …]；band 斜阳带宽度（米，0 = 没有）
 * loot: { 种类: [半径, 强度] }  可拿的东西头顶的灯；lootC 颜色
 * lamp: 额外灯池 [cx, cz, 半径, 颜色, 强度]
 * tube: 金库墙顶灯带的颜色；globe: 门柱球灯的颜色
 */
export const LOOKS = [
  { // 0 街角信用社：傍晚斜阳，三扇窗的光斜铺过大厅
    sun: { dir: [-9, 10.5, 6.2], color: '#ffbe7c', k: 6.0 }, hemi: ['#bcd6f6', '#96685a', 1.1], env: 0.4,
    base: { yard: '#767c98', '.': '#76748e', ':': '#66768a', ';': '#6c6880', out: '#4a4e6c' }, band: 15, yard: [],
    win: [[2, 6.3, 1.9, 4.6, 2, 3, 0.9, 'pane'], [5.2, 6.5, 1.9, 4.6, 2, 3, 1, 'pane'], [8.4, 6.2, 1.9, 4.6, 2, 3, 0.9, 'pane']],
    loot: { cash: [1.7, 0.42], gold: [1.7, 0.6], coin: [1.6, 0.4], box: [1.5, 0.4], case: [1.3, 0.6], art: [1.4, 0.6], pallet: [1.6, 0.5], statue: [2.2, 0.7], trophy: [2.3, 1] }, lootC: '#ffdca4',
    lamp: [[1.6, 11, 3, '#ffc888', 0.3], [4.7, 11.2, 2.8, '#ffc888', 0.24], [8, 10.8, 3, '#ffc888', 0.3]], tube: '#ffd9a0', globe: '#ffc878',
    reflect: { key: 'h0', top: '#7f9aa3', mid: '#ffce94', bottom: '#b3623c', ground: '#4a2f26', k: 0.8, sun: { dir: [-9, 10, 6], color: '#ffb670', size: 0.16, k: 16 }, light: '#ffe2b4' },
    look: { exposure: 1.02, contrast: 1.07, saturation: 1.16, warmth: 0.04, shadow: '#2a3f66', shadowAmt: 0.1, light: '#ffdfa8', lightAmt: 0.07, vignette: 0.15, vignetteColor: '#1a1210', ao: { color: '#33201e' } },
    beam: 0.075, dust: '#ffd9a0',
  },
  { // 1 城市储蓄银行：落日穿过高拱窗，走廊一格明一格暗
    sun: { dir: [-7.5, 11, 6], color: '#ffc47c', k: 5.9 }, hemi: ['#b6daf0', '#7c7268', 1.18], env: 0.4,
    base: { yard: '#728898', '.': '#667e8a', ':': '#627a88', ';': '#667680', out: '#445864' }, band: 15, yard: [],
    win: [[8.2, 6.6, 1.9, 5, 2, 4, 1, 'arch'], [12.4, 6.4, 1.9, 5, 2, 4, 1, 'arch'], [1.7, 6.5, 1.7, 4.4, 2, 4, 0.8, 'arch'], [4.7, 6.3, 1.7, 4.4, 2, 4, 0.8, 'arch'], [2.8, 9.9, 1.5, 3, 2, 3, 0.8, 'arch'], [7.2, 9.9, 1.5, 3, 2, 3, 0.9, 'arch'], [11.8, 9.8, 1.5, 3, 2, 3, 0.8, 'arch']],
    loot: { cash: [1.7, 0.42], gold: [1.7, 0.6], coin: [1.6, 0.4], box: [1.6, 0.5], case: [1.3, 0.6], art: [1.4, 0.6], pallet: [1.6, 0.5], statue: [2.2, 0.7], trophy: [2.4, 1] }, lootC: '#ffe6bb',
    lamp: [[2.6, 12.9, 3, '#cfe6ea', 0.3], [7.6, 12.7, 3.2, '#cfe6ea', 0.34], [12.3, 12.8, 3, '#cfe6ea', 0.3]], tube: '#e2f4f2', globe: '#ffd48c',
    reflect: { key: 'h1', top: '#8fb2b8', mid: '#ffdca6', bottom: '#8f7448', ground: '#2f3a38', k: 0.8, sun: { dir: [-7, 11, 6], color: '#ffcf8a', size: 0.15, k: 16 }, light: '#fff0d0' },
    look: { exposure: 1.02, contrast: 1.07, saturation: 1.16, warmth: 0.05, shadow: '#1f4a60', shadowAmt: 0.1, light: '#ffe6b4', lightAmt: 0.06, vignette: 0.15, vignetteColor: '#0d1a1c', ao: { color: '#1e2a2c' } },
    beam: 0.07, dust: '#ffe4b8',
  },
  { // 2 珠宝交易行：夜里只留射灯，柜子和画各有一束
    sun: { dir: [-4.6, 13, 6.4], color: '#ffe6c8', k: 6.4 }, hemi: ['#b9b6c4', '#7c4840', 1.02], env: 0.42, dim: 0.62,
    base: { yard: '#5f7a8a', '.': '#6a5058', ':': '#6e7484', ';': '#6e464a', out: '#36505e' }, band: 0, lampsOn: true, yard: [[0.8, 1, 6.5, '#ffb45e', 0.5], [7.6, 1.2, 6.5, '#ffb45e', 0.42], [4, 3.2, 3.4, '#ffd9a0', 0.5]],
    win: [], loot: { cash: [1.6, 0.4], gold: [1.7, 0.6], coin: [1.6, 0.4], box: [1.7, 0.5], case: [1.75, 0.85], art: [1.7, 0.85], pallet: [1.6, 0.5], statue: [2.2, 0.8], trophy: [2.4, 1] }, lootC: '#fff0d8', cone: true,
    lamp: [[4, 6, 3, '#ffd6b0', 0.42], [3, 11.4, 2.4, '#ffcfa0', 0.45], [8.6, 11.5, 2.4, '#ffcfa0', 0.45], [13.4, 11.4, 2.6, '#ffcfa0', 0.55], [12, 6.4, 3.8, '#ffc9a0', 0.28], [3.4, 14.8, 3, '#e6d8ff', 0.24], [8.5, 14.4, 2.6, '#e6d8ff', 0.22], [13, 14.8, 3, '#e6d8ff', 0.24]], tube: '#ffe2ea', globe: '#ffcf9a',
    reflect: { key: 'h2', top: '#4a2c44', mid: '#a8607a', bottom: '#5c2436', ground: '#2a1016', k: 0.8, light: '#fff0da' },
    look: { exposure: 1.06, contrast: 1.08, saturation: 1.17, warmth: 0.04, shadow: '#1f4450', shadowAmt: 0.12, light: '#ffe2b8', lightAmt: 0.06, vignette: 0.2, vignetteColor: '#16080f', ao: { color: '#2a1018' } },
    beam: 0.085, dust: '#ffe9cf',
  },
  { // 3 中央商业银行：黎明，百叶窗一条条的光
    sun: { dir: [-9.5, 11, 5.4], color: '#ffcb90', k: 6.5 }, hemi: ['#c0d2f4', '#8a7064', 1.16], env: 0.4,
    base: { yard: '#7680a4', '.': '#6c748e', ':': '#687688', ';': '#6a6a7c', out: '#4c5270' }, band: 14, yard: [],
    win: [[6.9, 6.9, 3, 5, 1, 11, 0.95, 'blind'], [11.2, 6.7, 3, 5, 1, 11, 0.95, 'blind'], [2.4, 7, 2, 3.6, 1, 9, 0.75, 'blind'], [15.8, 7, 2, 3.6, 1, 9, 0.75, 'blind'], [3.6, 11.5, 2.2, 3.4, 1, 8, 0.75, 'blind'], [9, 11.4, 2.6, 3.4, 1, 8, 0.95, 'blind'], [14.6, 11.5, 2.2, 3.4, 1, 8, 0.75, 'blind']],
    loot: { cash: [1.7, 0.42], gold: [1.7, 0.6], coin: [1.6, 0.4], box: [1.6, 0.5], case: [1.3, 0.6], art: [1.4, 0.6], pallet: [1.9, 0.62], statue: [2.2, 0.7], trophy: [2.4, 1] }, lootC: '#ffe6bb',
    lamp: [[4.6, 15.2, 3.4, '#ffe2b8', 0.28], [11, 15.4, 2.8, '#ffe2b8', 0.24], [15.4, 15.2, 3.2, '#ffe2b8', 0.28]], tube: '#fff0d4', globe: '#ffd48c',
    reflect: { key: 'h3', top: '#a9b4cc', mid: '#ffd4b0', bottom: '#a87846', ground: '#41352c', k: 0.8, sun: { dir: [-9, 10, 5], color: '#ffd2a0', size: 0.15, k: 15 }, light: '#fff0d6' },
    look: { exposure: 1.02, contrast: 1.07, saturation: 1.17, warmth: 0.03, shadow: '#2c3c66', shadowAmt: 0.1, light: '#ffe4b8', lightAmt: 0.06, vignette: 0.15, vignetteColor: '#17141c', ao: { color: '#2a2024' } },
    beam: 0.07, dust: '#ffe4bd',
  },
  { // 4 皇家博物馆：雨天，天窗的冷光 + 画灯的暖光
    sun: { dir: [-4.4, 13.5, 5.6], color: '#eaf4f0', k: 6.2 }, hemi: ['#c2e0e6', '#846a4a', 1.14], env: 0.38,
    base: { yard: '#708890', '.': '#6e6e62', ':': '#62746c', ';': '#6a5648', out: '#3e5452' }, band: 0, lampsOn: true, yard: [[15, 3.2, 4, '#ffd9a4', 0.45], [10, 1, 5.5, '#ffbe74', 0.3], [19.6, 1, 5.5, '#ffbe74', 0.3]],
    win: [[14.3, 7.4, 13, 5.6, 7, 3, 0.86, 'sky'], [4, 7.2, 9, 4, 5, 2, 0.6, 'sky'], [10, 11.5, 22, 2.4, 11, 1, 0.66, 'sky']],
    loot: { cash: [1.7, 0.42], gold: [1.7, 0.6], coin: [1.6, 0.4], box: [1.6, 0.5], case: [1.6, 0.6], art: [1.7, 0.85], pallet: [1.6, 0.5], statue: [2.4, 0.9], trophy: [2, 1] }, lootC: '#ffe2b0', cone: true,
    lamp: [[4, 15.6, 3.8, '#ffdca8', 0.3], [11.4, 15, 3, '#ffdca8', 0.26], [17.4, 15.4, 3, '#ffdca8', 0.26]], tube: '#e6f6e6', globe: '#ffd08a',
    reflect: { key: 'h4', top: '#c6d8d2', mid: '#a4b4a4', bottom: '#6e6040', ground: '#2c2a20', k: 0.8, light: '#f6fbf0' },
    look: { exposure: 1.02, contrast: 1.07, saturation: 1.16, warmth: 0, shadow: '#1c4850', shadowAmt: 0.1, light: '#fff2d0', lightAmt: 0.06, vignette: 0.17, vignetteColor: '#0c1814', ao: { color: '#1e221c' } },
    beam: 0.05, dust: '#f2f6e8',
  },
  { // 5 联邦黄金储备库：冷灯带切开大理石，金库里全是金光
    sun: { dir: [-6, 12.5, 6], color: '#f4f4ff', k: 5.1 }, hemi: ['#ccd6f0', '#8c5248', 1.06], env: 0.42,
    base: { yard: '#7c8096', '.': '#6a6a7e', ':': '#666c7e', ';': '#665664', out: '#50465e' }, band: 15, bandC: '#ffb066', yard: [],
    win: [[6.9, 6.6, 0.7, 7, 1, 1, 0.95, 'tube'], [8.7, 6.6, 0.7, 7, 1, 1, 0.95, 'tube'], [13.3, 6.6, 0.7, 7, 1, 1, 0.95, 'tube'], [15.1, 6.6, 0.7, 7, 1, 1, 0.95, 'tube'], [4, 10.6, 7, 0.7, 1, 1, 0.85, 'tube'], [11, 10.6, 9, 0.7, 1, 1, 0.95, 'tube'], [18, 10.6, 7, 0.7, 1, 1, 0.85, 'tube'], [2.4, 6.4, 5, 0.6, 1, 1, 0.6, 'tube'], [19.6, 6.4, 5, 0.6, 1, 1, 0.6, 'tube'], [1.5, 14.6, 0.7, 8, 1, 1, 0.85, 'tube'], [20.5, 14.6, 0.7, 8, 1, 1, 0.85, 'tube'], [5.6, 18.5, 9, 0.7, 1, 1, 0.8, 'tube'], [16.4, 18.5, 9, 0.7, 1, 1, 0.8, 'tube']],
    loot: { cash: [1.7, 0.42], gold: [1.8, 0.75], coin: [1.6, 0.4], box: [1.6, 0.5], case: [1.6, 0.6], art: [1.4, 0.6], pallet: [1.8, 0.55], statue: [2.4, 0.95], trophy: [2.1, 1] }, lootC: '#ffd894', cone: true,
    lamp: [[11, 14.8, 4.4, '#ffcf82', 0.34], [17, 14.6, 3.4, '#ffcf82', 0.3], [5, 14.6, 3.2, '#ffe2b8', 0.24], [11, 8, 3, '#fff0dc', 0.3]], tube: '#eaf2ff', globe: '#ffd894',
    reflect: { key: 'h5', top: '#9fb0cc', mid: '#e8dccb', bottom: '#8a3c30', ground: '#33191a', k: 0.8, sun: { dir: [-6, 12, 6], color: '#ffe2b4', size: 0.12, k: 14 }, light: '#f4f6ff' },
    look: { exposure: 1.02, contrast: 1.08, saturation: 1.17, warmth: 0.03, shadow: '#2e3060', shadowAmt: 0.1, light: '#ffecc4', lightAmt: 0.05, vignette: 0.16, vignetteColor: '#180c0e', ao: { color: '#2a1618' } },
    beam: 0.05, dust: '#fff0d8',
  },
];

/** 停电：只剩手电、月光和面包车尾灯。覆盖在各家的设计之上 */
export function darkLook(L) {
  return { ...L, dark: true, sun: { ...L.sun, color: '#8fb4ff', k: 2 }, hemi: ['#7090e0', '#202848', 0.72], env: 0.11, band: 0,
    reflect: { key: 'hd', top: '#2c4274', mid: '#40568a', bottom: '#141b30', ground: '#080a12', k: 0.7, light: '#bcd2ff' },
    base: { yard: '#3a4660', '.': '#0c0f16', ':': '#090c12', ';': '#0c0c12', out: '#26304a' },
    win: L.win.filter((w) => w[7] !== 'tube').map((w) => [...w.slice(0, 6), w[6] * 0.75, w[7]]), yard: [], lamp: [], loot: {}, cone: false, beam: L.beam * 0.5, dust: '#a8c4ff',
    look: { ...L.look, exposure: 1.06, contrast: 1.1, saturation: 0.98, warmth: 0, shadow: '#142a52', shadowAmt: 0.3, vignette: 0.42, vignetteColor: '#05070e', ao: { color: '#070b14' } } };
}

/** 这一单用哪套光：特殊地点有自己的一套（data/specialLook.js），写着 'NIGHT' 的地方换成今晚的颜色；银行照 skin */
export function lookOf(run) {
  const L = LOOK4[run.place.id]; if (!L) return LOOKS[run.skin];
  const c = NIGHT_COLOR[run.sp?.night] || NIGHT_COLOR.nor, v = (x) => (x === 'NIGHT' ? c : x); return { ...L, tube: v(L.tube), lamp: L.lamp.map((l) => l.map(v)) };
}
/** 地面配方：各家的砖、金库钢板、地毯、院子。返回 { 类型: { tile:[铺法, 颜色×5], …材质参数 } } */
export function floorLook(id, pal, place = '') {
  const own = FLOOR4[place]; // 特殊地点自己的大厅和院子
  const steel = (t) => ['plate', [mix('#93a8a4', pal.wall, t), mix('#74888a', pal.wall, t * 1.2), '#dfe8e4', '#c8b27c', '#23282a']];
  const lob = [
    { tile: ['terrazzo', ['#f6e0ae', '#eac98a', '#46a897', '#e4754e', '#c48e3c']], strength: 0.32, band: pal.wall },
    { tile: ['slab', ['#efead6', '#bcd8cc', '#fbfaf0', '#176b72', '#c09a4a']], strength: 0.24, band: pal.wall },
    { tile: ['cabochon', ['#f5c8b4', '#e39f92', '#fff0e6', '#8a1f3a', '#cf9a48']], strength: 0.26, band: '#5a1a2c' },
    { tile: ['octagon', ['#f0e8d2', '#d8d2bf', '#b9b2a4', '#1f8a80', '#a48a5c']], strength: 0.2, band: pal.trim },
    { tile: ['parquet', ['#d28d48', '#b26a30', '#f0c07c', '#8f5526', '#5a3016']], strength: 0.15, band: '#4a2412' },
    { tile: ['cabochon', ['#f3e2c2', '#e4b096', '#fff8ec', '#b8261a', '#d0962f']], strength: 0.28, band: '#5a1614' },
  ][id];
  if (own) Object.assign(lob, own.lob);
  const yard = own?.yard || [['#7c7a74', '#706f6e', '#a69c8a'], ['#6e7c80', '#637076', '#98a3a2'], ['#646e74', '#586267', '#919a9c'], ['#7a7880', '#6e6d78', '#a39d98'], ['#66777e', '#5a6b74', '#8f9c9e'], ['#7c7672', '#706a67', '#a6998e']][id];
  return { '.': { rough: 1, metal: 0, warp: 0.5, blur: 1.5, ...lob }, ':': { tile: steel(0.16), rough: 1, metal: 0.55, strength: 0.2, warp: 0.35, blur: 2.4 }, ';': { tile: ['carpet', [mix(pal.wall, '#5a1f22', 0.35), mix(pal.trim, '#5a1f22', 0.25)]], rough: 1, metal: 0, strength: 0 }, ',': { tile: ['asphalt', yard], rough: 1, metal: 0, strength: (own ? own.wet : id === 4) ? 0.34 : id === 2 && !own ? 0.42 : 0, wet: own ? own.wet : id === 4 ? 1 : id === 2 ? 0.7 : 0, warp: 0.6, blur: 1.2 } };
}
