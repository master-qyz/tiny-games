// 一键体检。时长和慢帧门槛用毫秒。机位、走位和巡逻线用中央商业银行的地图格。
export const BENCH = {
  round: 5000, warm: 1000, arrival: 10000, stall: 50, tail: .05, half: .5,
  gain: 1.2, near: .94, busy: .55, minFrames: 12, trim: .1,
  minStep: .001, maxStep: .05, maxDraw: .25, // 秒，和 main 的正常帧一样
  job: { place: 'central', seed: 5, ch: 4, tier: 1, gear: 'fair', first: false, relic: null, kit: { items: ['tramp'], seat: 'driver' } }, // 带一个有触屏标签的道具。车神在车里等，兔子会自己下车搬货
  shot: [9, 8], walk: [9.8, 5.7, 9.6], turn: .45,
  patrol: [[[6,8],[6,6]], [[12,8],[12,6]], [[7,11.5],[11,11.5]], [[8.2,6],[8.2,9.5]]],
};
