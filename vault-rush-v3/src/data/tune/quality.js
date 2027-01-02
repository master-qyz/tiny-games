// pr 像素比上限，mp 百万像素上限（触屏 / 电脑），map 阴影边长，msaa 抗锯齿，ao 遮蔽采样，bloom 辉光级数，rays 光束，dof 景深，reflect 倒影比例
export const QUALITY = {
  low:   { slim: 1, lean: 1, pr: 1,   mp: [1.2, 2.2], shadow: false, map: 0,    msaa: 4, ao: 0,  bloom: 0, rays: 0, dof: 0, reflect: 0 },
  mid:   { slim: 1, pr: 1.5, mp: [1.8, 3.2], shadow: true,  map: 1024, msaa: 4, ao: 0,  bloom: 4, rays: 0, dof: 0, reflect: 0 },
  high:  { pr: 2,   mp: [2.8, 4.6], shadow: true,  map: 2048, msaa: 4, ao: 9,  bloom: 5, rays: 1, dof: 1, reflect: 0.4 },
  ultra: { pr: 2.5, mp: [4.5, 8.3], shadow: true,  map: 4096, msaa: 4, ao: 18, bloom: 6, rays: 1, dof: 1, reflect: 0.75 },
};
// 触屏自动：低档直接在材质里调色。中档缩到四分之一宽高提亮部，合成时一起柔化
export const TOUCH = {
  mid: { ...QUALITY.mid, pr: 1.04, mp: [1], msaa: 0, map: 512, bloom: 1, down: 2, lean: 1 },
  low: { ...QUALITY.low, msaa: 0, direct: true },
};
// 手选的画布按原生像素和本档总数封顶。极致把辉光和遮蔽缩到六分之一宽高再柔化。
export const PAD_MANUAL = {
  mid: { ...TOUCH.mid, flex: true, pr: Infinity, mp: [1.6] },
  high: { ...QUALITY.mid, flex: true, pr: Infinity, mp: [2.8], map: 1024, tile: 768, bloom: 3, bloomDiv: 4, sharpen: .35 },
  ultra: { ...QUALITY.mid, flex: true, pr: Infinity, mp: [4.5], map: 2048, tile: 1024, bloom: 4, bloomDiv: 6, sharpen: .32, ao: 12 },
};
// 触屏手选，新画法走不了时用的旧画法配置：一样的分辨率和抗锯齿，不要倒影、景深、整屏遮蔽和 4096 影图，那几样平板扛不住
export const PAD_LITE = {
  high: { ...QUALITY.mid, pr: Infinity, mp: [2.8], map: 1024, bloom: 4 },
  ultra: { ...QUALITY.mid, pr: Infinity, mp: [4.5], map: 2048, bloom: 5 },
};
// touch 6–8 级只加清晰度（约 1.6、2.2、3.6 百万像素），从第 7 级起步。黑幕里试画不超过 lift 毫秒就升一级，超过 tough[0] 才降到 tough[1] 以内：试画要来回等显卡，比平时连着画慢得多，不能太当真。
// 局内看慢帧占几成，不只看平均：隔一会儿顿一下（界面、声音、系统），降清晰度没用。慢帧超过 share 先试降 dive 级看一窗，慢帧和耗时都没好转就升回去，这一场不再降；真好转才降一两级。稳住 climb 秒再往上升。
export const PACE = {
  scale: [.7, .85, 1], touch: [.5, .7, .79, .8, .9, 1, 1.25, 1.5, 1.9], work: [.38,.54,.66,.74,.86,1,1.42,1.94,2.96], lift: 9, tough: [26, 20], late: 1.35, share: .12, same: .8, gain: .88, dive: 3, climb: 10, still: .03, even: .975, cost: [.22, .42, 1], top: 8, start: 7,
  detail: [{ map: 768, tile: 560, down: 1 }, { map: 1024, tile: 640, down: 1 }, { map: 1024, tile: 768, down: 1 }], // 6–8 级的投影和辉光也细一点，仍是同一套程序
  slow: 19, fit: 13, fast: 10, idle: 7, busy: 15, jitter: 1.2, lockGap: 1, cap: 60, low: 30, margin: 1.5, gate: 3.5, lag: .008, retry: 20, retryBusy: 12, busyRatio: .1,
  settle: 2500, warm: 4000, seconds: 2.5, panic: 24, bad: 2, patient: 8, mild: 54, drop: 57, floor: 45, learn: 30,
  period: 20, heat: 1.085, rise: 1.02, hotFrame: 17, hotCpu: 10, spike: 42, probe: 3, timeout: 1500,
  clockSpace: { p: 152, s: 92, d: 128 },
  warn: { border: 1.38, x: 7, y: 1.6, tint: [.87,.14,.055], alarm: [.44,.48,.84,0], cam: [.5,0,.62,.4], hot: [.1,0,.62,0], hit: .78, beat: .55, small: .4, pulse: 6.8 },
  heartbeat: 60, roadGroup: 5, hud: 1 / 30, cloth: 1 / 12, history: 960, sample: 5, badge: .5,
};
// 触屏投影和后期。影图只截入镜的部分，单位为像素；距离按场景米数。
export const PAD_RENDER = {
  // 极致俯视镜头：静物分块（米），倒角按最近一点投到画布上的宽度换档，进退留一点余量。
  blocks: { wall: 4, furniture: 4, inlay: 6, outside: 8, inset: .009, bevel: .015, pixels: 1.5, back: .85, margin: .18 },
  carDetail: { trim: .036, pixels: 1.5, back: .9 }, // 车轮拱压条最高 36 毫米
  // 道具细纹在远处、或一像素已经盖住多格噪声时淡出。木纹单算，脸和衣服用人物自己的参数。
  grain: { depth: [9, 16], cells: [1.45, 2.4], matte: [.7, .85] },
  aoWeights:[.6,.8], comparisons:[1,2,2,4], spread: .265, focus: 2.4, single: 1.65, haloSides: 16, far: [48,76], back: -.22, dark: .004,
  matrixRows: 2, // 局部上传最多分两行，改动分散就一次传整张矩阵表
  reuse: { gap: .024, margin: .016 }, // 最多借上一拍的银行影图，镜头移动超出裁切余量就重画
  tileMap: 480, roadMap: .87, // 银行、老街每帧画的影图边长（各档可用 tile 加大），公路按比例小一点
  wall: 3.4, reach: 48, margin: .025, steps: 48,
  // 黑幕里取五处小样。亮度按 0–255 算，留出抗锯齿、辉光和很小的移动造成的差异。
  version: '4', notes: 12, trips: 4, tripIn: 10000, badFrames: 4, slowSeconds: 5, grainRange: [42, 58], frames: 6, copies: 3, patch: 12, delta: 35, black: 2,
  // 直出时按一层光下常见的底色估算增量。夜街比亮地砖暗，车灯和烟花会叠好几层。
  ground: { street: .04, heist: .56, escape: .3 }, glow: { street: .035, heist: .2, escape: .23 },
  soft: { street: .052, heist: .024, escape: .13 }, roll: [.45,1.48], siren: 1.13, opaque: .66,
  seam: { floor: [.76,.69,.59], lid: [.07,.12,.15], strength: .92, bounce: [.14,.025,0] }, ring: [.19,1.1],
  alarm: { beat: 1.1, floor: .12, side: .42, height: 1.2, knee: .46, mid: .3, peak: .8, inner: .62, outer: 1.22, strength: .5, rim: [206,34,14], lamp: [236,44,18] },
  points: [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]],
};
// 触屏自动档：幕布后的每段预算、一次试画的网格上限、警车数量和特写切换。
// programs：保留无人使用的程序时，程序总数的上限。
export const ENTRY = { programs: 300, slice: 8, pack: 64, street: 16, compile: 32, idle: 5, cars: 8, near: .2, away: .18 };

// 触屏手选只缩主画面的视口。计时用秒，主线程用毫秒，清晰度按边长算。
export const FLEX = {
  steps: [1,.95,.90,.85,.80,.75], sharp: 1.5,
  floor: .80, budget: .98, learn: 3, occasional: .03, clear: 16, lift: .82, samples: 2,
  // 两个等长窗口按每帧漏拍数核账。零星波动留余地；曾经无效，只有持续明显恶化才重测。
  revision: 2, share: .06, gain: .7, heat: .18, worse: 1.8, severe: .85, burst: .3,
  cold: 1.35, saving: .55, // 围栏含调度延迟，超一拍三成半才试；至少兑现预计像素节省的一半
  persistent: 3, // 低于八成前要连续几秒都在漏，零星一两拍不算
  busy: 9, late: 1.35, stall: .08, window: .5, misses: 3,
  climb: 3, probe: 1, backoff: 2, maxWait: 30,
  drops: 3, compare: .5, rest: 30,
};
