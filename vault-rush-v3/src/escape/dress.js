// 街景：按街区摆放建筑、路灯、树、护栏、集装箱、桥塔等。六条路线各有自己的配方。
import * as THREE from 'three';
import { makeCity, streetLamp, tree, billboard, container, crane } from '../art/city.js';
import { crate } from '../art/props.js';
import { cityTier } from '../art/facade.js';
import * as SP from './setpieces.js';
import { townMat } from './lod.js';
import { BYWAY } from '../data/tune.js';
import { CHUNK } from './routes.js';
import { D } from '../art/detail.js';
import { L } from '../i18n.js';

const C = BYWAY.sight, SIDE = Math.PI / 2; // 右侧建筑朝左
/** 各路线的断面配色（在天空色板之上再定调） */
const TINT = {
  suburb: { walk: '#cbb08e', walk2: '#c1a582', curb: '#e6d3b0', gravel: '#a88f6c', ground2: '#a0a848' },
  downtown: { walk: '#cfab8d', walk2: '#c39d80', curb: '#ecd2ac', gravel: '#a07a5c', ground2: '#a87a4c' },
  market: { walk: '#7f7a74', walk2: '#746e69', curb: '#a89c8c', gravel: '#5c5652', ground2: '#4a5a58' },
  highway: { walk: '#b9ad95', walk2: '#ada188', curb: '#e6dcc4', gravel: '#b8a67e', ground2: '#8ec24a' },
  harbor: { walk: '#647e8a', walk2: '#5b7480', curb: '#a8bcb8', gravel: '#566a70', ground2: '#4c6670' },
  canyon: { walk: '#c99066', walk2: '#bd845c', curb: '#e8c290', gravel: '#c08a5c', ground2: '#b5845a' },
};
export function roadColors(key, pal) {
  return {
    road: pal.road, ground: pal.ground, gutter: shade(pal.road, 0.8), dark: '#2f2c30', hazard: '#ffc23d', line: '#f0e2c2', center: '#ffc23d',
    rock: '#ad7350', rock2: '#8f5a43', rock3: '#c99a6c', rail: '#e9d3a8', rail2: '#c8412a',
    tile: '#e6cda0', tile2: '#dcc092', tileD: '#a8442e', stripe: '#ffc23d', vault: '#5c4640', vault2: '#4a3836', ...TINT[key],
  };
}
/** 路灯间距与灯头内缩量（米）：摆灯和路面着色器共用一套数，光斑才对得上灯 */
export const LAMP_GAP = { suburb: 30, downtown: 26, market: 30, highway: 44, harbor: 34, canyon: 40 };
export const LAMP_IN = { suburb: 0.2, downtown: 0.2, market: 0.2, highway: -1.1, harbor: -1.2, canyon: 0 };
/** 个别路线的地面材料与默认不同 */
export const roadLayers = (key) => ({ harbor: { walk: D.concrete, walk2: D.concrete, ground: D.concrete }, canyon: { ground: D.gravel, ground2: D.gravel }, market: { ground: D.concrete, ground2: D.concrete }, downtown: { ground: D.concrete, ground2: D.concrete } })[key];
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

export class Dresser {
  constructor(props, track, R, route, rng, crossAt) {
    Object.assign(this, { props, track, R, key: route.key, time: route.time, bridge: route.finale === 'bridge', rng, crossAt });
    this.cur = { '-1': -90, 1: -90 };
    this.lampS = -80; this.lastLine = -99;
    this._defs();
  }
  _defs() {
    const P = this.props, key = this.key, W = this.R.half * 2;
    P.def('lamp', () => (['night', 'rain'].includes(this.time) ? SP.lampCone(streetLamp(), this.time === 'rain' ? 0.34 : 0.2) : streetLamp()), 40, { cast: false });
    P.def('chevL', () => SP.chevron(-1), 40).def('chevR', () => SP.chevron(1), 40);
    P.def('mouth', () => SP.tunnelMouth(this.R.narrow), 3).def('tlamp', () => SP.tunnelLamp(key === 'canyon' ? '#ffb45a' : '#ffe0a0'), 90, { cast: false, receive: false });
    for (let i = 0; i < 3; i++) P.def('tree' + i, () => tree(i), 60);
    P.def('zebra', () => SP.crosswalk(W), 8, { cast: false });
    if (key === 'suburb' || key === 'downtown' || key === 'market' || key === 'highway' || key === 'harbor') {
      const n = key === 'downtown' || key === 'suburb' ? 8 : 6;
      const list = makeCity({ key, time: this.time }, this.rng).buildings(n);
      this.b = list.map((b, i) => { P.def('b' + i, () => new THREE.Mesh(b.geometry, townMat()), 40, { cast: true, thin: cityTier() > 1 ? 0.12 : 0 }); return b.size; });
    }
    if (key === 'suburb') P.def('line', () => SP.buntingLine(W + 9), 8, { cast: false }).def('wash', () => SP.laundryLine(W + 1), 8, { cast: false });
    if (key === 'market') for (let i = 0; i < 3; i++) P.def('stall' + i, () => SP.stall(i), 40, { thin: 0.03 });
    if (key === 'market') P.def('line', () => SP.lanternLine(W + 8), 14, { cast: false }).def('wash', () => SP.lanternLine(W + 2, '#ff4f6a'), 10, { cast: false }).def('gate', () => SP.archGate(W + 3, L('不夜街', 'ALL NIGHT')), 4);
    if (this.R.edge === 'street') P.def('curb0', SP.bin, 30, { cast: false }).def('curb1', SP.hydrant, 30, { cast: false }).def('curb2', SP.mailbox, 30, { cast: false });
    if (key === 'downtown') P.def('bill0', () => billboard(), 8).def('bill1', () => billboard(L('再来一单', 'ONE MORE JOB')), 8).def('bill2', () => billboard(L('保险箱大卖场', 'SAFE OUTLET')), 8); // 头一块是自家公司的广告
    if (key === 'highway') P.def('rail', SP.guardRail, 170, { cast: false }).def('gantry0', () => SP.gantry(W + 6, [L('出城方向', 'OUT OF TOWN'), L('安全屋 2km', 'SAFEHOUSE 2 km')], 0, C.highway), 3).def('gantry1', () => SP.gantry(W + 6, [this.bridge ? L('前方跨江大桥', 'BRIDGE AHEAD') : L('别回头', 'DO NOT LOOK BACK')], 0, C.highway), 3).def('bill0', () => billboard(L('存钱不如搬钱', 'MOVE YOUR MONEY')), 6).def('bill1', () => billboard(L('金牌保安招聘', 'GUARDS WANTED')), 6);
    if (key === 'harbor') { for (let i = 0; i < 4; i++) P.def('cont' + i, () => container(i), 90); P.def('crane', crane, 5).def('bollard', SP.bollard, 50).def('crate', cityTier() < 2 ? SP.woodCrate : crate, 40); }
    if (key === 'canyon') P.def('rail', SP.guardRail, 170, { cast: false }).def('rock0', () => SP.boulder(0), 40).def('rock1', () => SP.boulder(1), 40).def('pylon', () => SP.pylon(this.R.half + 1), 3).def('cables', () => SP.cables(76), 6, { cast: false });
  }
  /** 预热全部实例池，避免跑起来后现建模型卡顿 */
  warm() { for (const n of this.props.defs.keys()) this.props.pool(n); }

  /** 该街区断面类型由外部 zone(ci) 给出 */
  dress(ci, list, zone) {
    const s0 = ci * CHUNK, T = this.track, P = this.props, cross = this.crossAt(ci);
    // 火车道口：压着铁轨的楼、树、灯都让开（随机数照抽，只是不摆）
    const put = (n, s, ...a) => { if (this.rail === undefined || Math.abs(s - this.rail) > 5.4 + (n[0] === 'b' && n[1] < '9' ? this.b[n[1]].x / 2 : 0)) P.put(list, n, s, ...a); };
    // 弯道导向牌：立在弯道外侧
    if (zone !== 'tunnel') for (let s = s0 + 8; s < s0 + CHUNK; s += 16) {
      const o = T.at(s); if (Math.abs(o.k) < 0.0045) continue;
      const side = o.k > 0 ? 1 : -1; // k>0 航向增大 = 向左转，外侧在右
      put(side > 0 ? 'chevL' : 'chevR', s, side * (o.w + (this.R.edge === 'street' ? 1.1 : 2.3)), 0, 0);
    }
    this.deco?.dress(ci, list, zone); this.list = list;
    if (zone === 'tunnel') return this._tunnel(s0, put);
    if (this.R.edge === 'street') this._street(s0, put, cross, zone);
    else if (this.R.edge === 'rail') this._highway(s0, put, ci);
    else if (this.R.edge === 'quay') this._harbor(s0, put, cross, zone, ci);
    else this._canyon(s0, put, zone, ci);
  }
  _tunnel(s0, put) {
    const T = this.track;
    for (let s = s0 + 4; s < s0 + CHUNK; s += 8) for (const sd of [-1, 1]) put('tlamp', s, sd * T.half(s) * 0.5, 5.75, 0, 1, 0, sd * -0.25);
    if (this.tunnelEdge?.(s0) === 'in') put('mouth', s0, 0, 0, 0);
    if (this.tunnelEdge?.(s0) === 'out') put('mouth', s0 + CHUNK, 0, 0, Math.PI);
  }
  _lamps(s0, put, gap, off, h = 0.18) {
    while (this.lampS < s0 + CHUNK) {
      const s = (this.lampS += gap), sd = Math.round(s / gap) & 1 ? 1 : -1, w = this.track.half(s);
      if (s < s0) continue;
      if (this.crossAt(Math.floor(s / CHUNK)) && s % CHUNK > 10 && s % CHUNK < 27) continue;
      put('lamp', s, sd * (w + off), h, -sd * SIDE);
    }
  }
  /** 沿街密排建筑；setback 为路边到楼面的距离 */
  _row(s0, put, setback, cross, ci, scale = 1) {
    const rng = this.rng, T = this.track;
    for (const sd of [-1, 1]) {
      let c = this.cur[sd]; if (c < s0 - 12) c = s0 - 6;
      while (c < s0 + CHUNK) {
        const i = rng.int(0, this.b.length - 1), z = this.b[i], bw = z.x * scale;
        let s = c + bw / 2 + 0.15;
        // 让开横街
        if (cross && s + bw / 2 > s0 + 10.5 && s - bw / 2 < s0 + 25.5) { c = s0 + 25.6; s = c + bw / 2; if (c >= s0 + CHUNK) break; }
        put('b' + i, s, sd * (T.half(s) + setback + (z.z * scale) / 2), 0.1, -sd * SIDE, scale);
        if (this.rail !== undefined && Math.abs(s - this.rail) <= 5.4 + z.x / 2) for (const [a, b] of [[s - bw / 2 - 0.2, Math.min(s + bw / 2, this.rail - 5.1)], [Math.max(s - bw / 2, this.rail + 5.1), s + bw / 2 + 0.2]]) if (b - a > 0.8) put('rwall', (a + b) / 2, sd * (T.half(s) + 5.2), 0, 0, 1, 0, 0, 1, b - a); // 让出铁路后剩下的空档补一段砖墙
        c = s + bw / 2 + 0.15;
      }
      this.cur[sd] = c;
    }
  }
  /** 终点车库门前：两排行道树领到门口 */
  yard(ci, list, sd) { for (const [d, x, i] of [[27, 2.6, 0], [17, 2.6, 2], [8, 2.6, 0], [22, 11, 1], [12, 14, 1]]) for (const k of [-1, 1]) { const s = sd - d; if (Math.floor(s / CHUNK) === ci) this.props.put(list, 'tree' + ((i + (k > 0 ? 2 : 0)) % 3), s, k * (this.track.half(s) + x), 0.18, d, 1); } }
  /** 横街两边和尽头的楼与树：只看不碰。挑哪栋由街区号算出来，不动用公共随机流 */
  _side(s0, put, ci) {
    const n = this.b.length, pick = (k) => (((ci * 7 + k * 5) % n) + n) % n;
    for (const sd of [-1, 1]) {
      const w = this.track.half(s0 + 18), q = sd > 0 ? 0 : 4; let s = s0 - 1;
      for (let k = 0; k < 4 && s < s0 + 38; k++) { const i = pick(q + k), b = this.b[i]; put('b' + i, s + b.x / 2, sd * (w + 41.5 + b.z / 2), 0.05, -sd * SIDE); s += b.x + 0.4; } // 尽头一排
      if (cityTier()) for (const f of [1, -1]) { const i = pick(q + 9 + f), b = this.b[i]; put('b' + i, s0 + 18 - f * (7.7 + b.z / 2), sd * (w + 17.5 + b.x / 2), 0.1, f > 0 ? 0 : Math.PI); } // 横街两侧
      if (this.key !== 'market') for (const [f, x, k] of [[1, 9.5, 0], [-1, 13, 2], [1, 33, 1]]) put('tree' + ((ci + k) % 3), s0 + 18 - f * 6.7, sd * (w + x), 0.2, ci + k, 0.9);
    }
  }
  _street(s0, put, cross, zone) {
    const rng = this.rng, T = this.track, ci = s0 / CHUNK, alley = zone === 'alley', key = this.key;
    this._row(s0, put, alley ? 1.9 : 4.7, cross, ci);
    if (!alley) this._lamps(s0, put, LAMP_GAP[key], 0.95);
    if (cross) { put('zebra', s0 + 9.5, 0, 0.02); put('zebra', s0 + 26.5, 0, 0.02); this._side(s0, put, ci); }
    if (alley) { for (let s = s0 + 7; s < s0 + CHUNK; s += 13) put('wash', s, 0, C.lantern); return; }
    for (let s = s0 + 5; s < s0 + CHUNK; s += key === 'market' ? 6 : 11) for (const sd of [-1, 1]) {
      if (cross && s % CHUNK > 6 && s % CHUNK < 30) continue;
      if (key === 'market') { if (rng.chance(0.5)) put('stall' + rng.int(0, 2), s + rng.range(-0.6, 0.6), sd * (T.half(s) + 3), 0.18, -sd * SIDE); }
      else if (rng.chance(key === 'suburb' ? 0.62 : 0.4)) { put('tree' + rng.int(0, 2), s, sd * (T.half(s) + 2.7), 0.18, rng.range(0, 6), rng.range(0.85, 1.15)); this.deco?.tree(this.list, s, sd * (T.half(s) + 2.7)); }
    }
    if (!cross) for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) if (rng.chance(0.55)) { const s = s0 + 4 + i * 20 + rng.range(0, 12); put('curb' + rng.int(0, 2), s, sd * (T.half(s) + 1.75), 0.18, -sd * SIDE); } // 路缘小物：垃圾桶、消防栓、邮筒
    if (s0 - this.lastLine > (key === 'market' ? 24 : 110) && s0 > 20 && key !== 'downtown') { this.lastLine = s0; put('line', s0 + 20, 0, C.lantern); if (key === 'market') put('line', s0 + 34, 0, C.lantern + .4); }
    if (key === 'market' && ci % 7 === 2) put('gate', s0 + 4, 0, 0, 0, 1, 0, 0, C.gate, 1);
    if (key === 'downtown' && ci % 4 === 1) { const sd = ci & 4 ? 1 : -1; put('bill' + (ci >> 2) % 3, s0 + 32, sd * (T.half(s0) + 2.5), 0.2, Math.PI - sd * 0.6, 0.72); } // 人行道只有 4.7 米宽，原尺寸有一半埋在楼里，只看得见后半截字
  }
  _rails(s0, put, sides, off = 1.75) { for (const sd of sides) for (let s = s0 + 2; s < s0 + CHUNK; s += 4) put('rail', s, sd * (this.track.half(s) + off), 0, sd > 0 ? 0 : Math.PI); }
  _highway(s0, put, ci) {
    const rng = this.rng, T = this.track;
    this._rails(s0, put, [-1, 1]); this._lamps(s0, put, 44, 2.3, 0);
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 3; i++) put('tree' + rng.int(0, 2), s0 + rng.range(0, CHUNK), sd * (T.half(s0) + rng.range(6, 24)), rng.range(-1.9, -1.2), rng.range(0, 6), rng.range(1, 1.5));
      if (rng.chance(0.55)) { const i = rng.int(0, this.b.length - 1); put('b' + i, s0 + rng.range(6, 34), sd * (T.half(s0) + rng.range(28, 40)), -2.6, -sd * SIDE, rng.range(1.2, 1.9)); }
    }
    if (ci > 1 && ci % 9 === 3) put('gantry' + (ci % 18 === 3 ? 0 : 1), s0 + 6, 0, 0, 0);
    if (ci % 6 === 0) { const sd = ci % 12 ? 1 : -1; put('bill' + (ci % 12 ? 0 : 1), s0 + 20, sd * (T.half(s0) + 9), -1.4, Math.PI - sd * 0.4, 1.25); }
  }
  _harbor(s0, put, cross, zone, ci) {
    const rng = this.rng, T = this.track, tight = zone === 'containers';
    if (cross && !tight) { const p0 = put; put = (n, s, x, ...a) => { if (n[0] === 'l' || Math.abs(s - s0 - 18) > (n[0] === 'c' ? 11.2 : 13)) p0(n, s, x, ...a); }; this._dock(s0, p0, ci); } // 路口让开：随机数照抽，只是不摆
    if (tight) {
      for (const sd of [-1, 1]) for (let s = s0 + 3.1; s < s0 + CHUNK; s += 6.3) { const n = rng.int(2, 4); for (let y = 0; y < n; y++) put('cont' + rng.int(0, 3), s, sd * (T.half(s) + 1.9 + 1.25 + rng.range(-0.06, 0.12)), y * 2.62, rng.chance(0.5) ? 0 : Math.PI); }
      return;
    }
    this._lamps(s0, put, 34, 2.4, 0);
    // 左侧堆场
    for (let s = s0 + 4; s < s0 + CHUNK; s += 6.6) if (rng.chance(0.72)) { const col = rng.int(1, 3); for (let c = 0; c < col; c++) { const n = rng.int(1, 4); for (let y = 0; y < n; y++) put('cont' + rng.int(0, 3), s, -(T.half(s) + 5.4 + c * 2.7), y * 2.62 + 0.02, 0); } }
    // 右侧水边：系缆桩、散货箱、门吊
    for (let s = s0 + 6; s < s0 + CHUNK; s += 9) put('bollard', s, T.half(s) + 7.6, 0, 0);
    if (rng.chance(0.6)) for (let i = 0, a = s0 + rng.range(5, 30); i < 3; i++) put('crate', a + i * 1.05, T.half(a) + 3.6, 0, rng.range(-0.3, 0.3), 1.1);
    if (ci % 4 === 1) put('crane', s0 + 20, T.half(s0) + 7, 0, -SIDE);
    if (ci % 5 === 2) { const i = rng.int(0, this.b.length - 1); put('b' + i, s0 + 20, -(T.half(s0) + 26), 0, SIDE, 1.4); }
  }
  /** 码头路口：近侧一排集装箱横着码出去当“街角”，车从箱子后面开出来；远侧矮一截 */
  _dock(s0, put, ci) {
    const T = this.track; put('zebra', s0 + 9.5, 0, 0.02); put('zebra', s0 + 26.5, 0, 0.02);
    for (const sd of [-1, 1]) for (const f of [1, -1]) for (let i = 0; i < (sd > 0 ? 7 : 6); i++) { const h = (ci * 5 + i * 3 + (sd > 0 ? 2 : 0) + (f > 0 ? 1 : 0)) % 7, n = f > 0 ? 2 + (h % 2) : h % 3 ? 1 : 0; for (let y = 0; y < n; y++) put('cont' + ((h + y) % 4), s0 + 18 - f * 9.4, sd * (T.half(s0 + 18) + (sd > 0 ? 9.6 : 8.6) + 3.1 + i * 6.25), y * 2.62 + 0.03, SIDE); }
  }
  _canyon(s0, put, zone, ci) {
    const rng = this.rng, T = this.track;
    if (zone === 'sea') {
      this._lamps(s0, put, 40, 1.15, 0.42);
      if (ci % 4 === 0 && !this.nearGap(ci)) { put('pylon', s0, 0, 0, 0); for (const sd of [-1, 1]) put('cables', s0, sd * (T.half(s0) + 1.15), 0, 0); }
      return;
    }
    this._rails(s0, put, [1], 1.6);
    for (let i = 0; i < 2; i++) put('rock' + rng.int(0, 1), s0 + rng.range(0, CHUNK), -(T.half(s0) + rng.range(2.2, 3)), -0.1, rng.range(0, 6), rng.range(0.5, 1.1));
    for (let i = 0; i < 3; i++) put('tree' + rng.int(0, 2), s0 + rng.range(0, CHUNK), -(T.half(s0) + rng.range(14, 22)), 17.6, rng.range(0, 6), rng.range(1, 1.6));
  }
}
