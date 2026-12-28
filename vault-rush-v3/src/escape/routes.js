// 六条路线的编排数据：路宽、车道、速度、弯道、段落顺序与街景风格。
//
// tunnel 窄道段的断面：alley 楼缝窄巷 | tunnel 隧道 | containers 集装箱峡谷
// k      世界缩放：路线公里数 × k = 真实铺设米数（让速度感与时长都合适）
// speed  空载零改装极速 (m/s)
// half   半路宽；lanes 车道数；oncoming 左侧多少条是对向车道
// edge   路肩外侧的默认断面：street 人行道 | rail 护栏草坡 | quay 码头 | cliff 左山右海 | sea 跨海桥
// plan   段落 [类型, 占比]。终局段长度固定，其余按比例分配
export const ROUTES = {
  suburb: {
    k: 1.5, speed: 34.5, half: 7, lanes: 4, oncoming: 2, edge: 'street', curve: 0.8, hill: 1.1,
    traffic: 0.85, trucks: 0.12, cross: 170, tunnel: 'alley', narrow: 5.4,
    plan: [['start', 0.09], ['traffic', 0.22], ['chase', 0.2], ['works', 0.19], ['narrow', 0.14], ['rush', 0.16]],
  },
  downtown: {
    k: 1.41, speed: 37.5, half: 8, lanes: 4, oncoming: 2, edge: 'street', curve: 0.75, hill: 0.7,
    traffic: 1.1, trucks: 0.24, cross: 150, tunnel: 'tunnel', narrow: 6.4,
    plan: [['start', 0.06], ['traffic', 0.2], ['chase', 0.16], ['works', 0.15], ['heli', 0.17], ['narrow', 0.13], ['rush', 0.13]],
  },
  market: {
    k: 1.31, speed: 36, half: 6, lanes: 3, oncoming: 1, edge: 'street', curve: 1.15, hill: 0.6,
    traffic: 0.7, trucks: 0.06, cross: 190, tunnel: 'alley', narrow: 4.8,
    plan: [['start', 0.06], ['traffic', 0.17], ['stalls', 0.17], ['chase', 0.15], ['heli', 0.16], ['narrow', 0.15], ['rush', 0.14]],
  },
  highway: {
    k: 1.4, speed: 48, half: 9, lanes: 5, oncoming: 0, edge: 'rail', curve: 0.55, hill: 1.3,
    traffic: 1.15, trucks: 0.34, cross: 0, tunnel: 'tunnel', narrow: 7,
    plan: [['start', 0.05], ['traffic', 0.18], ['chase', 0.16], ['works', 0.17], ['block', 0.1], ['heli', 0.16], ['narrow', 0.1], ['rush', 0.08]],
  },
  harbor: {
    k: 1.21, speed: 43, half: 7.2, lanes: 4, oncoming: 2, edge: 'quay', curve: 0.8, hill: 0.25,
    traffic: 0.8, trucks: 0.5, cross: 210, tunnel: 'containers', narrow: 5.4,
    plan: [['start', 0.05], ['traffic', 0.16], ['chase', 0.16], ['stalls', 0.15], ['heli', 0.16], ['narrow', 0.15], ['rush', 0.17]],
  },
  canyon: {
    k: 1.24, speed: 51, half: 7.6, lanes: 4, oncoming: 2, edge: 'cliff', curve: 1.0, hill: 1.4,
    traffic: 0.9, trucks: 0.22, cross: 0, tunnel: 'tunnel', narrow: 6.2,
    plan: [['start', 0.04], ['traffic', 0.14], ['rocks', 0.15], ['chase', 0.14], ['narrow', 0.1], ['heli', 0.16], ['works', 0.13], ['block', 0.06], ['rush', 0.08]],
  },
};

/** 终局段长度（真实米数），含冲线前的全部演出 */
export const FINALE_LEN = { none: 320, train: 560, bridge: 640 };

/** 段落的中文名，用于进度条上的刻度提示 */
export const SECTION = {
  start: { name: '冲出银行', police: 0 },
  traffic: { name: '车流', police: 0.35 },
  chase: { name: '警车追击', police: 1 },
  works: { name: '施工路段', police: 0.5 },
  stalls: { name: '货摊窄道', police: 0.5 },
  rocks: { name: '落石山道', police: 0.4 },
  block: { name: '警方路障', police: 0.6 },
  heli: { name: '直升机搜捕', police: 0.55 },
  narrow: { name: '窄道', police: 0.7 },
  rush: { name: '全城围捕', police: 1.25 },
  finale: { name: '终点', police: 0.8 },
};

/** 路面街区长度：段落边界都对齐到它，断面切换不会出现在街区中间 */
export const CHUNK = 40;
const snap = (v) => Math.round(v / CHUNK) * CHUNK;

/** 把路线拆成段落列表 [{type, s0, s1}]，单位真实米 */
export function planSections(route) {
  const R = ROUTES[route.key];
  const total = snap(route.length * R.k);
  const fin = FINALE_LEN[route.finale];
  const body = total - fin;
  const sum = R.plan.reduce((a, p) => a + p[1], 0);
  const out = [];
  let s = 0;
  for (const [type, w] of R.plan) {
    const len = (body * w) / sum;
    out.push({ type, s0: snap(s), s1: snap(s + len) });
    s += len;
  }
  out.push({ type: 'finale', s0: body, s1: total });
  return { sections: out, total, body };
}
