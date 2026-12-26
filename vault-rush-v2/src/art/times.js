// 一天里的五种光：dusk 黄昏 | sunset 落日 | night 夜 | dawn 清晨 | rain 雨。天空、雾、日月、灯光同出一表，保证画面里的每样东西活在同一种空气里。
//
// top/mid/bottom  天顶 / 中天 / 地平线    cloud [受光, 背光, 覆盖率 0~1, 高空丝云 0~1]
// disc  [颜色, 角半径, 方位角, 仰角, 亮度]  天上看得见的太阳 / 月亮。方位角 0 = 起点车头正前方，正值在画面左侧
// key   [颜色, 强度, 方位角, 仰角]         主光。和 disc 同侧，仰角抬高一些，影子不至于无限长
// fog   [背光侧, 向光侧, 指数, 浓度, 贴地雾量, 贴地雾厚度倒数]
// hemi  [天光, 地面反光, 强度]   env 环境反射强度
const TIMES = {
  // 老城黄昏：低低的金色逆光，天顶还留着一片青
  dusk: { top: '#1f7382', mid: '#c9c0a0', bottom: '#ffc777', cloud: ['#ffe4b4', '#a8918c', 0.34, 0.34], disc: ['#ffdf9a', 0.05, 0.3, 0.19, 9], key: ['#ffb768', 4.2, 0.62, 0.46], fog: ['#aeb0a2', '#ffbf74', 6, 0.0039, 0.16, 0.16], hemi: ['#9ecbd2', '#8d5f4c', 1.25], env: 0.4, road: '#5c5558', ground: '#83894a' },
  // 市中心落日：街道尽头一轮红日，楼宇成剪影
  sunset: { top: '#2f6a80', mid: '#dca07c', bottom: '#ffc868', cloud: ['#ffc684', '#a0706a', 0.36, 0.36], disc: ['#ffd27a', 0.085, -0.13, 0.13, 7], key: ['#ff9a4c', 4.4, -0.42, 0.52], fog: ['#93888a', '#ffb668', 6, 0.0036, 0.14, 0.12], hemi: ['#88b4bc', '#8a5a48', 1.7], env: 0.42, road: '#5e5c5e', ground: '#a9783f' },
  // 夜市：青黑色夜空，地平线被城市灯火染暖；亮的都是灯
  night: { top: '#0b2433', mid: '#1c4654', bottom: '#8a5140', cloud: ['#6f9a9c', '#1b3844', 0.3, 0.35], disc: ['#ffeecb', 0.034, 0.34, 0.36, 1.5], key: ['#9cc4dc', 1.0, 0.7, 0.85], fog: ['#24414b', '#6b4a42', 3, 0.0046, 0.24, 0.14], hemi: ['#4f8492', '#5a3c3a', 0.95], env: 0.34, road: '#4a474f', ground: '#33494a' },
  // 高速清晨：清冽的淡青，田野上浮着一层奶白的雾
  dawn: { top: '#2b8fae', mid: '#a9d9cf', bottom: '#ffe3ac', cloud: ['#fff6e4', '#b9c4c6', 0.36, 0.45], disc: ['#fff3cf', 0.036, 0.36, 0.22, 14], key: ['#ffdf9e', 4.3, 0.72, 0.5], fog: ['#bfd8d3', '#ffe6b4', 4, 0.0034, 0.3, 0.2], hemi: ['#b9dfe6', '#8b8a5a', 1.25], env: 0.42, road: '#6c6a6a', ground: '#7f9c4b' },
  // 港口雨夜：铅青色的云压得很低，钠灯在湿地上拖出长长的倒影
  rain: { top: '#1c3f44', mid: '#42706f', bottom: '#93ac93', cloud: ['#7d9f98', '#1f3f43', 0.86, 0], disc: ['#dfeed8', 0, 0.3, 0.3, 0], key: ['#cfe2da', 1.35, 0.5, 1.0], fog: ['#4f7672', '#87a28c', 3, 0.0052, 0.22, 0.1], hemi: ['#88b3b0', '#3f524d', 1.15], env: 0.42, road: '#3d4a4f', ground: '#46605a' },
};
// 同一种光在不同路线上的变化
const PLACE = {
  // 跨海大桥：海面开阔，云更高更碎，日头更低更大
  'sunset:canyon': { top: '#25708c', mid: '#dcae90', bottom: '#ffcf70', cloud: ['#ffd29a', '#a47a78', 0.34, 0.36], disc: ['#ffdc8a', 0.1, -0.2, 0.12, 7], key: ['#ffa256', 4.5, -0.55, 0.48], fog: ['#9aa3a4', '#ffbc68', 6, 0.0031, 0.2, 0.09], hemi: ['#8fb8c0', '#8a5a48', 1.7], road: '#605e60', ground: '#b0703f' },
};
const cache = new Map();
/** 某个时间 + 某条路线的整套光。向量 dir 指向光源（世界坐标，+Z 为起点车头方向） */
export function timeOf(time = 'dusk', key = '') {
  const id = time + ':' + key; let t = cache.get(id); if (t) return t;
  const T = { ...(TIMES[time] || TIMES.dusk), ...PLACE[id] }, dir = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  t = { ...T, id: PLACE[id] ? id : time, time, night: time === 'night', wet: time === 'rain', discDir: dir(T.disc[2], T.disc[3]), keyDir: dir(T.key[2], T.key[3]) };
  cache.set(id, t); return t;
}
