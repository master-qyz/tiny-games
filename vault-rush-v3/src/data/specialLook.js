// 四处特殊地点的灯光、调色、地砖：LOOK4 / NIGHT_COLOR / FLOOR4，按地点 id 取。只管长相，纯数据
const LOOT_GLOW = { cash: [1.7, 0.42], gold: [1.7, 0.6], coin: [1.6, 0.4], box: [1.6, 0.5], case: [1.6, 0.6], art: [1.5, 0.6], pallet: [1.7, 0.5], statue: [2.2, 0.7], trophy: [2.4, 1] };
// 字段照 heist/looks.js 那六套；坐标是地图格子。数值是照图估的，进场截图以后可以自由调 k、lamp、look
export const LOOK4 = {
  casino: { // 夜里的赌场：没有日光，全靠老虎肚子上的灯和门厅一大片夜晚色
    sun: { dir: [-3.6, 13, 6], color: '#ffd9b0', k: 5.6 }, hemi: ['#a88ab8', '#7c3a34', 1.0], env: 0.4, dim: 0.32,
    base: { yard: '#4c4e72', '.': '#74484a', ':': '#6a5c62', ';': '#4a6456', out: '#30324e' }, band: 0, lampsOn: true, yard: [[8, 2.6, 6, '#ffb45e', 0.55], [3.2, 1.6, 3.4, '#ff9ad0', 0.5]],
    win: [], loot: LOOT_GLOW, lootC: '#ffe0a8', cone: true,
    lamp: [[8, 6, 3.6, 'NIGHT', 0.6], [4.8, 9.6, 4.2, '#ffc070', 0.42], [11.2, 9.6, 4.2, '#ffc070', 0.42], [8, 12.4, 3, '#ff9a8a', 0.3], [2.5, 5.8, 2.6, '#a8e0c0', 0.28], [13.5, 5.8, 2.6, '#ffd0e8', 0.3], [5.5, 16, 3.6, '#ffd894', 0.3], [13.5, 16, 2.8, '#ffe2b8', 0.28]], tube: 'NIGHT', globe: '#ffcf6a',
    reflect: { key: 'hc', top: '#4a1a34', mid: '#c0583a', bottom: '#5c1a24', ground: '#240c14', k: 0.85, light: '#ffe0b0' },
    look: { exposure: 1.05, contrast: 1.09, saturation: 1.2, warmth: 0.05, shadow: '#3a1a4a', shadowAmt: 0.12, light: '#ffdca0', lightAmt: 0.07, vignette: 0.2, vignetteColor: '#14060c', ao: { color: '#2a0f14' } }, beam: 0.08, dust: '#ffd9a0' },
  mansion: { // 半夜：月光从落地窗斜进来，主卧门缝一条暖光
    sun: { dir: [-8.5, 10.5, 6], color: '#b4ccff', k: 4.4 }, hemi: ['#8aa4e8', '#4a3a3e', 0.9], env: 0.32, dim: 0.34,
    base: { yard: '#3e5080', '.': '#50465a', ':': '#4a5062', ';': '#3e5450', out: '#26345a' }, band: 0, lampsOn: true, yard: [[8, 3, 4, '#ffc880', 0.4]],
    win: [[4, 6.4, 2.2, 5, 2, 4, 0.9, 'arch'], [12, 6.2, 1.9, 4.6, 2, 4, 0.85, 'arch'], [15.4, 6.2, 1.9, 4.6, 2, 4, 0.85, 'arch'], [5, 10.8, 1.5, 3, 2, 3, 0.7, 'arch'], [14, 10.8, 1.5, 3, 2, 3, 0.7, 'arch']],
    loot: LOOT_GLOW, lootC: '#ffe2b8',
    lamp: [[10.6, 14.6, 3.2, '#ffb870', 0.5], [8, 6.4, 2.8, '#ffd09a', 0.26], [17, 15, 2.8, '#ffc888', 0.26]], tube: null, globe: '#ffd48c',   // 第一盏就是跟着呼吸亮灭的那片
    reflect: { key: 'hm', top: '#2a3c74', mid: '#5a6ca8', bottom: '#2a2430', ground: '#10121e', k: 0.8, light: '#cfe0ff' },
    look: { exposure: 1.06, contrast: 1.09, saturation: 1.06, warmth: 0, shadow: '#1a2c62', shadowAmt: 0.16, light: '#ffe2b4', lightAmt: 0.05, vignette: 0.22, vignetteColor: '#060a16', ao: { color: '#10142a' } }, beam: 0.09, dust: '#b8ccff' },
  mint: { // 印钞厂：绿油墨味的长灯管，沿传送带一条亮
    sun: { dir: [-5, 13, 6], color: '#eafff0', k: 5.6 }, hemi: ['#b8e6d0', '#5a6a58', 1.08], env: 0.4,
    base: { yard: '#5a6e78', '.': '#64766c', ':': '#5e6e6c', ';': '#5e7264', out: '#36464a' }, band: 0, lampsOn: true, yard: [[10.5, 2.4, 5.5, '#ffbe74', 0.45]],
    win: [[7.6, 7, 0.7, 6, 1, 1, 0.85, 'tube'], [13.2, 7, 0.7, 6, 1, 1, 0.85, 'tube'], [5, 10.6, 7, 0.7, 1, 1, 0.8, 'tube'], [15.6, 10.6, 7, 0.7, 1, 1, 0.8, 'tube'], [10, 14.6, 8, 0.7, 1, 1, 0.9, 'tube']],
    loot: LOOT_GLOW, lootC: '#f0ffd8',
    lamp: [[10.5, 14.4, 3.2, '#c8ffb0', 0.4], [10.5, 9.6, 2.6, '#d8ffd0', 0.26], [2, 15, 2.8, '#ffe2b0', 0.24], [18, 15, 2.8, '#ffe2b0', 0.28]], tube: '#d8ffe0', globe: '#ffd48c',
    reflect: { key: 'hp', top: '#a8c8b8', mid: '#dff0d0', bottom: '#4a6048', ground: '#202c26', k: 0.8, light: '#eafff0' },
    look: { exposure: 1.02, contrast: 1.07, saturation: 1.14, warmth: 0.01, shadow: '#14483c', shadowAmt: 0.1, light: '#f4ffd0', lightAmt: 0.06, vignette: 0.16, vignetteColor: '#081410', ao: { color: '#16221c' } }, beam: 0.05, dust: '#e6ffe8' },
  port: { // 雨夜码头：冷，两片探照灯来回扫，舱里是暖的
    open: true, // 露天：倒影里只有天，没有天花板
    sun: { dir: [-4.4, 13.5, 5.6], color: '#c0d8f4', k: 4.6 }, hemi: ['#88a8c8', '#4a4640', 1.0], env: 0.4,
    base: { yard: '#50626e', '.': '#4e5e6a', ':': '#565456', ';': '#5c4a3c', out: '#2c3e48' }, band: 0, lampsOn: true, yard: [[10, 2.6, 5, '#ffbe74', 0.42]],
    win: [], loot: LOOT_GLOW, lootC: '#ffe2b0', cone: true,
    lamp: [[6.6, 5.8, 3.2, '#ffd070', 0.42], [13.2, 6, 2.4, '#ffd9a0', 0.36], [3.6, 9, 4, '#cfe4ff', 0.3], [16.4, 9, 4, '#cfe4ff', 0.3], [10, 15.2, 3.4, '#ffc880', 0.36], [2, 15, 2.4, '#ffc880', 0.28], [18, 15, 2.4, '#ffc880', 0.28]], tube: null, globe: '#ffd08a',   // 第三、四盏是会扫的探照灯
    reflect: { key: 'hq', top: '#5a7488', mid: '#a0b0b0', bottom: '#3a3c38', ground: '#141c20', k: 1, light: '#dcecff' },
    look: { exposure: 1.04, contrast: 1.1, saturation: 1.1, warmth: 0, shadow: '#143c54', shadowAmt: 0.14, light: '#ffecc0', lightAmt: 0.06, vignette: 0.2, vignetteColor: '#060e12', ao: { color: '#101a20' } }, beam: 0.07, dust: '#d0e0f0' },
};
export const NIGHT_COLOR = { gen: '#ffc84a', nor: '#ff5a4a', tight: '#6a7dff' };   // 上面写 'NIGHT' 的地方换成它
/** 地砖：接在 heist/looks.js 的 floorLook 后面（lob 大厅、yard 院子） */
export const FLOOR4 = {
  casino:  { lob: { tile: ['cabochon', ['#f0d6a8', '#a06a50', '#fbeccb', '#0f5a4a', '#d09a3c']], strength: 0.24, band: '#8e2430' }, yard: ['#4a4a5c', '#404052', '#7a7488'], wet: 0 },
  mansion: { lob: { tile: ['parquet', ['#7a4a2c', '#643a22', '#a8703c', '#4e2c18', '#38200f']], strength: 0.16, band: '#2e1c14' }, yard: ['#4e5a70', '#445066', '#8290a8'], wet: 0 },
  mint:    { lob: { tile: ['slab', ['#aab8a8', '#94a494', '#c8d4c0', '#2f6a58', '#d8c070']], strength: 0.22, band: '#2f6a58' }, yard: ['#66706e', '#5a6462', '#94a09a'], wet: 0 },
  port:    { lob: { tile: ['slab', ['#6e787c', '#626c70', '#8a9498', '#4a5458', '#c8a040']], strength: 0.4, band: '#4a5458' }, yard: ['#5a666c', '#505c62', '#86949a'], wet: 1 },
};
