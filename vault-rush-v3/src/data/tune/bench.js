// 一键体检。时长和慢帧门槛用毫秒。机位、走位和巡逻线用中央商业银行的地图格。
export const BENCH = { copy: [40, 15], // 复制出去的慢帧：真玩留几条、其余项留几条
  round: 5000, warm: 1000, arrival: 10000, stall: 50, tail: .05, half: .5,
  slow: 25, double: 1.41, play: 20000, worst: 3,
  // 换档和还原另等程序就绪。总时长给第二次进门、完整破门和装货留够时间。
  check: { order:'ABCDEFAGHIJKLOPA', warm:500, round:2600, contrast:4000, budget:97000, reserve:33000, settle:3 },
  stable: .98, drift: .1, slack: .02,
  gain: 1.2, near: .94, busy: .55, minFrames: 12, trim: .1,
  minStep: .001, maxStep: .05, maxDraw: .25, // 秒，和 main 的正常帧一样
  job: { bench: true, place: 'central', seed: 5, ch: 4, tier: 1, gear: 'fair', first: false, relic: null, kit: { items: ['tramp'], seat: 'driver' } }, // 带一个有触屏标签的道具。车神在车里等，兔子会自己下车搬货
  // 真玩时先扫左边两排，再到右边。每次只扫一架就跑回车尾，路上按游戏自己的寻路走。
  haul: { racks: [[-6.23,-5.2],[-9.77,-7],[-4.5,-4],[6.6,-5.58]], dock: 1.35, radius: .42, sprint: 2.5, stop: .36, reach: .9 },
  shot: [9, 8], walk: [9.8, 5.7, 9.6], turn: .45,
  patrol: [[[6,8],[6,6]], [[12,8],[12,6]], [[7,11.5],[11,11.5]], [[8.2,6],[8.2,9.5]]],
};
