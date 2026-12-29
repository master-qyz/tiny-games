// pr 像素比上限，mp 百万像素上限（触屏 / 电脑），map 阴影边长，msaa 抗锯齿，ao 遮蔽采样，bloom 辉光级数，rays 光束，dof 景深，reflect 倒影比例
export const QUALITY = {
  low:   { slim: 1, lean: 1, pr: 1,   mp: [1.2, 2.2], shadow: false, map: 0,    msaa: 4, ao: 0,  bloom: 0, rays: 0, dof: 0, reflect: 0 },
  mid:   { slim: 1, pr: 1.5, mp: [1.8, 3.2], shadow: true,  map: 1024, msaa: 4, ao: 0,  bloom: 4, rays: 0, dof: 0, reflect: 0 },
  high:  { pr: 2,   mp: [2.8, 4.6], shadow: true,  map: 2048, msaa: 4, ao: 9,  bloom: 5, rays: 1, dof: 1, reflect: 0.4 },
  ultra: { pr: 2.5, mp: [4.5, 8.3], shadow: true,  map: 4096, msaa: 4, ao: 18, bloom: 6, rays: 1, dof: 1, reflect: 0.75 },
};
// 触屏自动：保留调色、辉光和主光阴影。最低一级再省一层，关掉多采样，给合成和页面留时间
export const TOUCH = {
  mid: { ...QUALITY.mid, pr: 1.15, mp: [1.25], msaa: 0, map: 768, bloom: 3, lean: 1 },
  low: { ...QUALITY.low, msaa: 0 },
};
export const PACE = {
  scale: [.7, .85, 1], touch: [.5, .7, .85, .8, .9, 1], cost: [.22, .42, 1], top: 8, start: 5,
  slow: 19, fit: 13, fast: 10, idle: 7, busy: 15, jitter: 1.2, lockGap: 1, cap: 60, low: 30, margin: 1.5,
  settle: 2500, warm: 4000, seconds: 2.5, panic: 24, bad: 2, patient: 8, mild: 54, drop: 57, floor: 45, learn: 30,
  period: 20, heat: 1.085, rise: 1.02, hotFrame: 17, hotCpu: 10, spike: 42, probe: 3, timeout: 1500,
  hud: 1 / 30, cloth: 1 / 12, shadowHz: 30, history: 960, sample: 5, badge: .5,
};
