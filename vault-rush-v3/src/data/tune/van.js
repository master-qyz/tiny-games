// 行程、转角的上限按最宽的轮胎留余量。角度用弧度，长度用米。
export const VAN_FIT = {
  van: { down: .048, up: .052, pitch: .013, roll: .028, steer: .32 },
  roadster: { down: .026, up: .035, pitch: .012, roll: .024, steer: .29 },
  traffic: { down: .014, up: .008, pitch: .01, roll: .019, steer: 0 },
  radius: [.4, .43, .5, .5], width: [.25, .31, .36, .36], track: [.92, .95, 1.01, 1.01],
  lip: [.52, .545, .61, .61], lift: [.048, .081, .17, .17],
  inner: .55, margin: .067, crown: .069,
  apron: .008, asphalt: .004, bankRoad: -.1, bankWalk: 2.4, disc: .055,
};
