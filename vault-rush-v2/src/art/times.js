// 一天里的五种光：dusk 黄昏 | sunset 落日 | night 夜 | dawn 清晨 | rain 雨。天空、雾、日月、灯光同出一表，保证画面里的每样东西活在同一种空气里。
//
// top/mid/bottom  天顶 / 中天 / 地平线    cloud [受光, 背光, 覆盖率 0~1, 高空丝云 0~1]
// disc  [颜色, 角半径, 方位角, 仰角, 亮度]  天上看得见的太阳 / 月亮。方位角 0 = 起点车头正前方，正值在画面左侧
// key   [颜色, 强度, 方位角, 仰角]         主光。和 disc 同侧，仰角抬高一些，影子不至于无限长
// fog   [背光侧, 向光侧, 指数, 浓度, 贴地雾量, 贴地雾厚度倒数]
// hemi  [天光, 地面反光, 强度]   env 环境反射强度   band 天色从中天转到天顶的仰角范围（缺省 [0.12, 0.72]，数越小头顶的蓝来得越早）
const TIMES = {
  // 老城黄昏：开心的金色夕阳。天顶湖蓝，往下化成蜜桃和金，云脚一抹珊瑚红
  dusk: { top: '#1b7fc2', mid: '#ffcf9e', bottom: '#ffbc4a', band: [0.02, 0.56], cloud: ['#fff0cc', '#f0907a', 0.36, 0.42], disc: ['#ffe09a', 0.05, 0.3, 0.19, 9], key: ['#ffb85e', 6, 1.02, 0.5], fog: ['#f0c0a0', '#ffc262', 5, 0.0026, 0.08, 0.16], hemi: ['#bccff0', '#cc845a', 1.4], env: 0.44, road: '#5f5960', ground: '#8fb048' },
  // 市中心落日：街道尽头一轮红日，云烧成一片，背光处是凉凉的青
  sunset: { top: '#1f6ea8', mid: '#ffa078', bottom: '#ffb23e', cloud: ['#ffb870', '#c85a62', 0.38, 0.45], disc: ['#ffc062', 0.085, -0.13, 0.13, 7], key: ['#ff9448', 5.4, -0.95, 0.56], fog: ['#d8988c', '#ffa65a', 5, 0.0026, 0.08, 0.12], hemi: ['#a4d4e8', '#cc7854', 2.2], env: 0.5, road: '#67636b', ground: '#b9783f' },
  // 夜市：青蓝的夜，地平线被城市灯火染暖；亮的都是灯，但路面和人看得清
  night: { top: '#0f3048', mid: '#225a70', bottom: '#a85f48', cloud: ['#86b0b4', '#24485a', 0.3, 0.35], disc: ['#ffeecb', 0.034, 0.34, 0.36, 1.5], key: ['#a8d0ec', 1.9, 0.7, 0.85], fog: ['#2c5062', '#80564a', 3, 0.0038, 0.18, 0.14], hemi: ['#7fb4cc', '#94604e', 1.75], env: 0.46, road: '#625e6a', ground: '#3e5a5c' },
  // 高速清晨：雨洗过一样的蓝天白云，鲜绿的草坡，远处一层薄薄的晨雾
  dawn: { top: '#1279d0', mid: '#8fd6f6', bottom: '#e8f4e0', cloud: ['#ffffff', '#a4c8ea', 0.4, 0.35], disc: ['#fff6da', 0.034, 0.36, 0.3, 14], key: ['#ffedc4', 4.8, 1.05, 0.62], fog: ['#aedcf2', '#e8f2dc', 5, 0.0019, 0.12, 0.2], hemi: ['#bfe2ff', '#a4b46c', 1.5], env: 0.46, road: '#74767e', ground: '#6cb834' },
  // 港口雨夜：青绿的雨云透着光，钠灯在湿地上拖出长长的倒影
  rain: { top: '#0f3242', mid: '#1f6470', bottom: '#74b8a4', cloud: ['#6fa8a6', '#153f4c', 0.84, 0], disc: ['#dfeed8', 0, 0.3, 0.3, 0], key: ['#d2ecf2', 1.9, 0.5, 1.0], fog: ['#1f5762', '#5a9c8c', 3, 0.0025, 0.08, 0.1], hemi: ['#8ccad8', '#6a7068', 1.35], env: 0.42, road: '#43546a', ground: '#4a6a70' },
};
// 同一种光在不同路线上的变化
const PLACE = {
  // 跨海大桥：太阳还高一点，天是绿松石色、海是绿松石色，红岩被照得发亮
  'sunset:canyon': { top: '#1787b4', mid: '#8fd8d8', bottom: '#ffd888', cloud: ['#ffe6bc', '#e69a8a', 0.4, 0.42], disc: ['#ffe6a0', 0.09, -0.2, 0.13, 7], key: ['#ffc484', 5, -0.75, 0.56], fog: ['#8fd2dc', '#ffdca0', 9, 0.002, 0.06, 0.09], hemi: ['#b4e0e8', '#c87a52', 1.45], road: '#5f5d64', ground: '#c47a40' },
};
const cache = new Map();
/** 某个时间 + 某条路线的整套光。向量 dir 指向光源（世界坐标，+Z 为起点车头方向） */
export function timeOf(time = 'dusk', key = '') {
  const id = time + ':' + key; let t = cache.get(id); if (t) return t;
  const T = { ...(TIMES[time] || TIMES.dusk), ...PLACE[id] }, dir = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  t = { ...T, id: PLACE[id] ? id : time, time, night: time === 'night', wet: time === 'rain', discDir: dir(T.disc[2], T.disc[3]), keyDir: dir(T.key[2], T.key[3]) };
  cache.set(id, t); return t;
}
