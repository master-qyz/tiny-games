// 远景剪影：三层由近到远越来越融进空气，每条路线有自己的地标。整圈合成一个网格、一次绘制，跟着镜头平移。
import * as THREE from 'three';
import { AIR } from '../art/sky.js';
import { makeRng } from '../core/util.js';
import { airUniforms } from './atmos.js';

const PI = Math.PI;
/** 剪影画笔：在半径 R 的圆筒上按"米"作画。o = { c 颜色, h 雾量, win [列宽,行高,亮灯率,强度], bob 浮动, blink 闪烁 } */
class Sil {
  constructor() { this.P = []; this.C = []; this.W = []; this.H = []; this.A = []; this.I = []; this.R = 300; this.a = 0; this.o = {}; this.c = new THREE.Color(); }
  at(R, a, o) { this.R = R; this.a = a; this.o = o; return this; }
  /** 四边形（逆时针 [x,y]*4）；k 明度，w=[u0,v0,u1,v1] 窗格坐标 */
  quad(p, k = 1, o = {}) {
    const b = this.P.length / 3, O = { ...this.o, ...o }, c = this.c.set(O.c), w = O.win; const [x0, y0] = p[0];
    for (const [x, y] of p) { const t = this.a + x / this.R; this.P.push(Math.sin(t) * this.R, y, Math.cos(t) * this.R); this.C.push(c.r * k, c.g * k, c.b * k); w ? this.W.push((x - x0) / w[0], (y - y0) / w[1], w[2], w[3] ?? 1) : this.W.push(0, 0, 0, O.glow || 0); this.H.push(O.h); this.A.push(O.bob || 0, O.blink || 0, this.a * 7 + this.R); }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3); return this;
  }
  /** 楼块：受光面 + 背光侧面 */
  box(x, y, w, h, o = {}, side = 0.24) { const s = w * side; this.quad([[x - w / 2, y], [x + w / 2 - s, y], [x + w / 2 - s, y + h], [x - w / 2, y + h]], 1, o); return this.quad([[x + w / 2 - s, y], [x + w / 2, y], [x + w / 2, y + h], [x + w / 2 - s, y + h]], 0.68, o); }
  trap(x, y, w0, w1, h, k = 1, o = {}) { return this.quad([[x - w0 / 2, y], [x + w0 / 2, y], [x + w1 / 2, y + h], [x - w1 / 2, y + h]], k, o); }
  /** 折线封到 y0 的山形 */
  ridge(pts, y0, k = 1, o = {}) { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1]; this.quad([[a, y0], [c, y0], [c, d], [a, b]], k, o); } return this; }
  disc(x, y, rx, ry, k = 1, o = {}, n = 8) { for (let i = 0; i < n / 2; i++) { const a = -PI / 2 + (i / n) * 2 * PI, b = -PI / 2 + ((i + 1) / n) * 2 * PI, q = (t, s) => [x + s * Math.cos(t) * rx, y + Math.sin(t) * ry]; this.quad([q(a, -1), q(a, 1), q(b, 1), q(b, -1)], k, o); } return this; }
  geometry() { const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', this.P, 3); F('color', this.C, 3); F('aW', this.W, 4); F('aH', this.H, 1); F('aA', this.A, 3); g.setIndex(this.I); return g; }
}

// ---------------------------------------------------------------- 楼的几种轮廓（x 居中，y0 起）
const tower = (S, r, w, h, v) => {
  S.box(0, -30, w, h + 30);
  if (v === 1) { S.box(0, h, w * 0.7, h * 0.16); S.box(0, h * 1.16, w * 0.42, h * 0.1); S.trap(0, h * 1.26, w * 0.12, 0.3, h * 0.2, 0.8); } // 退台塔楼
  else if (v === 2) { S.box(w * 0.18, h, w * 0.32, 4); for (const s of [-1, 1]) S.trap(-w * 0.2 + s * 1.6, h, 0.4, 0.4, 2, 0.7); S.box(-w * 0.2, h + 2, 4.4, 4.5, { win: null }); S.trap(-w * 0.2, h + 6.5, 5.2, 0.5, 2, 0.7, { win: null }); } // 水塔
  else if (v === 3) S.trap(0, h, w * 0.96, w * 0.3, w * 0.45, 0.85, { win: null }); // 坡顶
  else if (v === 4) { S.box(-w * 0.2, h, w * 0.5, 3.5); S.trap(w * 0.2, h, 0.5, 0.3, r.range(7, 13), 0.7, { win: null }); }
};
function city(S, r, R, h, H, c, win, skip) { // 一圈楼群
  for (let a = 0; a < PI * 2;) { const w = r.range(9, 24), k = r.range(0.35, 1) * r.range(0.6, 1.1), hh = Math.max(7, H * k); if (!skip?.(a)) { S.at(R, a, { c: c[r.int(0, c.length - 1)], h, win }); tower(S, r, w, hh, r.int(0, 4)); } a += (w * r.range(0.86, 1.25)) / R; }
}
function hills(S, r, R, h, H, c, n = 9, o = {}) { // 一圈连绵的山
  const N = n * 10, f = Array.from({ length: 5 }, () => [r.int(1, n), r.range(0, 6), r.range(0.3, 1)]); const y = (i) => { const a = (i / N) * PI * 2; let v = 0, s = 0; for (const [k, p, m] of f) { v += m * (0.5 + 0.5 * Math.sin(a * k + p)); s += m; } return H * (0.25 + 0.75 * (v / s) ** 1.6) * (1 + 0.1 * Math.sin(i * 2.7) * (o.rough ?? 1)); };
  S.at(R, 0, { c, h }); const L = (PI * 2 * R) / N; for (let i = 0; i < N; i++) S.ridge([[i * L, y(i)], [(i + 1) * L, y(i + 1)]], -40, 0.94 + (o.facet ?? 0.09) * Math.sin(i * 1.9), o);
}

// ---------------------------------------------------------------- 各路线
const PLACE = {
  /** 老城：丘陵、低矮屋顶、钟楼和一座写着城名的老水塔 */
  suburb(S, r, P) {
    hills(S, r, 330, 0.8, 34, P.far, 7); city(S, r, 300, 0.66, 17, P.mid, P.win); city(S, r, 265, 0.5, 11, P.near, P.win);
    S.at(285, 0.2, { c: P.mark, h: 0.42, win: null }); S.box(0, -20, 13, 58); S.box(0, 38, 15, 2); S.disc(-1.6, 31, 3.6, 3.6, 1.9, { glow: 0.5 }, 12); S.box(0, 40, 10, 6); S.trap(0, 46, 12, 0.4, 19, 0.8); S.box(-14, -20, 26, 34); S.trap(-14, 14, 28, 8, 8, 0.8);
    S.at(270, -0.42, { c: P.mark2, h: 0.4 }); for (const x of [-7, -2.5, 2.5, 7]) S.trap(x * 0.9, -20, 0.9, 0.8, 46, 0.7); S.box(0, 24, 19, 11); S.trap(0, 35, 20, 3, 6, 0.8); S.trap(0, 19, 6, 17, 5, 0.75);
  },
  /** 市中心：装饰艺术风格的高塔夹着落日 */
  downtown(S, r, P) {
    city(S, r, 335, 0.8, 74, P.far, P.win, (a) => Math.abs(a - 6.16) < 0.05); city(S, r, 300, 0.62, 58, P.mid, P.win, (a) => Math.abs(a - 6.16) < 0.09); city(S, r, 262, 0.46, 34, P.near, P.win, (a) => Math.abs(a - 6.16) < 0.12);
    for (const [a, k] of [[0.13, 1], [-0.42, 0.86], [0.62, 0.8], [-1.0, 0.95]]) { S.at(292, a, { c: P.mark, h: 0.5, win: P.win }); S.box(0, -30, 34 * k, 78 * k); S.box(0, 48 * k, 25 * k, 30 * k); S.box(0, 78 * k, 16 * k, 20 * k); for (const [y, w] of [[98, 11], [103, 7.5], [108, 4.4]]) S.box(0, y * k, w * k, 5 * k, { win: null }, 0.4); S.trap(0, 113 * k, 1.6, 0.3, 20 * k, 0.8, { win: null }); S.disc(0, 133 * k, 0.9, 0.9, 1, { c: '#ff5a3a', glow: 3, blink: 1, win: null }, 6); }
  },
  /** 夜市：山坡万家灯火、宝塔、一架亮灯的摩天轮 */
  market(S, r, P) {
    hills(S, r, 335, 0.62, 66, P.far, 6, { win: [5.2, 4.4, 0.13, 1.1] }); city(S, r, 296, 0.42, 34, P.mid, P.win); city(S, r, 262, 0.28, 20, P.near, P.win);
    S.at(280, 0.16, { c: '#7a2f26', h: 0.2 }); for (let i = 0; i < 6; i++) { const y = 12 + i * 11, w = 21 - i * 2.5; S.box(0, y, w * 0.62, 8, { win: [2, 8, 0.95, 1.5] }); S.trap(0, y + 7.4, w * 1.16, w * 0.6, 3.4, 0.8, { c: '#1f5a56' }); S.box(0, y + 7, w * 1.18, 0.55, { c: '#ffb04a', glow: 1.7 }); } S.trap(0, 78, 2.2, 0.2, 13, 1, { c: '#ffc23d', glow: 0.8 }); S.box(0, -30, 26, 42);
    S.at(272, -0.52, { c: '#9a3a2c', h: 0.24 }); const Y = 47, Q = 30; for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2, b = ((i + 1) / 24) * PI * 2, q = (t, l) => [Math.cos(t) * l, Y + Math.sin(t) * l]; S.quad([q(a, Q - 0.5), q(a, Q + 0.5), q(b, Q + 0.5), q(b, Q - 0.5)], 1, { c: i & 1 ? '#ffb04a' : '#ff5a3a', glow: 1.5 }); if (i & 1) { S.quad([q(a - 0.008, 1), q(a + 0.008, 1), q(a + 0.008, Q), q(a - 0.008, Q)], 0.8, { glow: 0.12 }); S.disc(Math.cos(a) * Q, Y + Math.sin(a) * Q - 2, 1.7, 1.7, 1, { c: i % 4 === 1 ? '#ffd98a' : '#3fd0b6', glow: 1.3 }, 8); } } for (const s of [-1, 1]) S.quad([[s * 17 - 1, -20], [s * 17 + 1, -20], [0.7, Y], [-0.7, Y]], 0.8); S.disc(0, Y, 3, 3, 1, { c: '#ffd98a', glow: 1.2 }, 10);
  },
  /** 高速：层层青山、雪峰、三只热气球、山脊上的风车 */
  highway(S, r, P) {
    hills(S, r, 340, 0.62, 96, P.far, 7, { rough: 1.6 }); hills(S, r, 315, 0.5, 54, P.mid[0], 9, { facet: 0.05 }); hills(S, r, 285, 0.36, 27, P.near[0], 12, { facet: 0.02 }); hills(S, r, 262, 0.2, 11, P.near[1], 14, { facet: 0.015 });
    for (const [a, y, s, c, d] of [[0.13, 74, 1, '#d8452a', '#ffd9a0'], [-0.3, 96, 0.72, '#1f8a80', '#fff0cc'], [0.62, 62, 0.6, '#f0a52c', '#c8412a']]) { S.at(255, a, { c, h: 0.26, bob: 2.4 }); for (let i = 0; i < 5; i++) { const x0 = -1 + i * 0.4, x1 = x0 + 0.4, Z = 11 * s; for (let j = 0; j < 6; j++) { const t0 = -0.5 * PI + (j / 6) * PI, t1 = t0 + PI / 6, w = (t) => Math.cos(t) * (t < 0 ? 1 - 0.32 * Math.sin(-t) : 1); S.quad([[x0 * w(t0) * Z, y + Math.sin(t0) * Z * 1.12], [x1 * w(t0) * Z, y + Math.sin(t0) * Z * 1.12], [x1 * w(t1) * Z, y + Math.sin(t1) * Z * 1.12], [x0 * w(t1) * Z, y + Math.sin(t1) * Z * 1.12]], 1.1 - i * 0.11, { c: i & 1 ? d : c }); } } S.box(0, y - 18 * s, 4 * s, 3.2 * s, { c: '#8a5a34' }); for (const e of [-1, 1]) S.quad([[e * 1.8 * s, y - 14.8 * s], [e * 1.8 * s + 0.2, y - 14.8 * s], [e * 3.4 * s + 0.2, y - 11 * s], [e * 3.4 * s, y - 11 * s]], 0.6, { c: '#5a4434' }); }
    for (let i = 0; i < 7; i++) { S.at(300, -0.8 + i * 0.09, { c: '#f4f0e2', h: 0.5 }); const y = 48 + (i % 3) * 5; S.trap(0, 0, 1.3, 0.6, y, 1); for (let j = 0; j < 3; j++) { const t = i * 0.7 + (j * PI * 2) / 3, n = [-Math.sin(t) * 0.55, Math.cos(t) * 0.55]; S.quad([[n[0], y + n[1]], [-n[0], y - n[1]], [Math.cos(t) * 13, y + Math.sin(t) * 13], [Math.cos(t) * 13, y + Math.sin(t) * 13]], 1); } }
  },
  /** 港口：吊机丛林、停泊的货轮、灯塔 */
  harbor(S, r, P) {
    city(S, r, 335, 0.8, 52, P.far, P.win); city(S, r, 300, 0.66, 30, P.mid, P.win, (a) => a > 0.05 && a < 1.7 ? r.chance(0.5) : false);
    for (let i = 0; i < 11; i++) { S.at(272 + (i % 3) * 14, -1.9 + i * 0.36 + r.range(-0.08, 0.08), { c: i & 1 ? '#c98a3a' : '#a8543a', h: 0.5 }); const k = r.range(0.8, 1.15), f = i & 1 ? 1 : -1; for (const x of [-7, 7]) S.trap(x * k, -20, 1.6, 1.6, 20 + 34 * k, 0.8); S.box(0, 31 * k, 17 * k, 2.6); S.quad([[-f * 14 * k, 34 * k], [f * 40 * k, 34 * k], [f * 40 * k, 36 * k], [-f * 14 * k, 37 * k]], 0.9); S.quad([[-1, 36 * k], [1, 36 * k], [0.6, 54 * k], [-0.6, 54 * k]], 0.8); S.quad([[0, 53 * k], [0, 54 * k], [f * 36 * k, 37 * k], [f * 36 * k, 36.4 * k]], 0.7); S.disc(0, 55 * k, 1.1, 1.1, 1, { c: '#ff4a2a', glow: 2.6, blink: 1 }, 6); }
    for (const [a, f] of [[-0.62, 1], [-2.1, -1]]) { S.at(250, a, { c: '#8a3a2c', h: 0.4 }); S.quad([[-46, -9], [44, -9], [52 * f + (f < 0 ? 0 : 0), 4], [-50, 3]], 0.9); S.quad([[-46, -9], [44, -9], [44, -6], [-46, -6]], 0.6); for (let i = 0; i < 11; i++) for (let j = 0; j < 1 + ((i * 7) % 4); j++) S.box(-26 + i * 6.4, 3.5 + j * 3.2, 6, 3, { c: ['#b5472f', '#2a7f7a', '#d9a04a', '#5a7f94'][(i * 3 + j) % 4] }); S.box(-41, 3, 11, 17, { c: '#e6e0cc', win: [2, 3, 0.7, 1.3] }); S.box(-41, 20, 14, 3, { c: '#d9d2ba' }); S.trap(-42, 23, 4, 3.4, 7, 0.9, { c: '#c8412a' }); S.disc(46, 8, 0.8, 0.8, 1, { c: '#ffe0a0', glow: 2.4 }, 6); }
    S.at(244, -0.3, { c: '#e9dfc8', h: 0.4 }); S.trap(0, -10, 9, 5.4, 34, 1); S.trap(0, 2, 7.8, 6.8, 7, 1, { c: '#c8412a' }); S.trap(0, 15, 6.4, 5.8, 5, 1, { c: '#c8412a' }); S.box(0, 24, 7, 1); S.box(0, 25, 4, 4, { c: '#ffeec0', glow: 3 }); S.trap(0, 29, 5.4, 0.4, 4, 0.8, { c: '#8a3a2c' });
  },
  /** 峡谷海岸：层理分明的方山、天生桥、灯塔与帆影 */
  canyon(S, r, P) {
    hills(S, r, 340, 0.78, 38, P.far, 6); const strata = (a, R, w, hh, h) => { // 方山：顶平、壁陡、脚下一圈碎石坡；竖向的明暗棱面
      S.at(R, a, { h }); const E = [[-1.5, -0.1], [-1.05, 0.22], [-0.72, 0.42], [-0.6, 0.86], [-0.5, 1]], T = [-0.5, -0.34, -0.2, -0.02, 0.13, 0.3, 0.44], F = [[0.46, 0.97], [0.58, 0.8], [0.7, 0.36], [1.1, 0.16], [1.6, -0.1]];
      const top = [...E, ...T.slice(1).map((x) => [x + r.range(-0.03, 0.03), r.range(0.95, 1.03)]), ...F].map(([x, y]) => [x * w * 0.62, y * hh]); for (let i = 0; i < top.length - 1; i++) { const m = (top[i][0] + top[i + 1][0]) / w, up = Math.min(top[i][1], top[i + 1][1]) > hh * 0.5; S.quad([[top[i][0], -40], [top[i + 1][0], -40], top[i + 1], top[i]], (m > 0.1 ? 0.72 : 1) * r.range(0.9, 1.06) * (up ? 1 : 0.9), { c: P.near[up ? 0 : 2] }); if (up) for (const [y0, y1] of [[0.56, 0.64], [0.78, 0.83]]) S.quad([[top[i][0], hh * y0], [top[i + 1][0], hh * y0], [top[i + 1][0], hh * y1], [top[i][0], hh * y1]], m > 0.1 ? 0.76 : 1.02, { c: P.near[3] }); } };
    for (const [a, w, h, z] of [[0.52, 60, 58, 0.55], [0.78, 34, 74, 0.5], [1.15, 90, 50, 0.55], [1.7, 60, 66, 0.55], [2.4, 80, 48, 0.6], [-0.95, 46, 40, 0.72], [-1.25, 26, 56, 0.7], [-1.7, 70, 36, 0.72], [3.3, 90, 50, 0.6], [4.0, 60, 40, 0.62]]) strata(a, 300, w, h, z);
    S.at(262, -0.62, { c: '#f3e4c4', h: 0.4 }); S.trap(0, 4, 7, 4.2, 25, 1); S.trap(0, 13, 5.7, 5, 5, 1, { c: '#c8412a' }); S.box(0, 29, 5.6, 0.9); S.box(0, 30, 3.2, 3.4, { c: '#fff0c0', glow: 1.6 }); S.trap(0, 33.4, 4.4, 0.3, 3, 0.8, { c: '#c8412a' }); S.ridge([[-32, -9], [-20, 1], [-8, 6], [10, 5], [22, -2], [34, -10]], -30, 0.8, { c: P.near[1] });
    for (const [a, s, c] of [[-0.36, 1, '#fff0d0'], [-0.5, 0.7, '#ffd9a0'], [-0.82, 1.2, '#f3e4c4'], [-1.05, 0.8, '#e2603a'], [-0.28, 0.55, '#fff0d0']]) { S.at(248 - s * 14, a, { c, h: 0.3, bob: 0.35 }); const y = -9 + 2 * s; S.quad([[-0.4, y], [-0.4, y + 17 * s], [-0.4, y + 17 * s], [-8 * s, y + 1]], 1); S.quad([[0.3, y], [6 * s, y + 1], [0.3, y + 15 * s], [0.3, y + 15 * s]], 0.82); S.quad([[-7 * s, y - 2.2 * s], [5 * s, y - 2.2 * s], [7.5 * s, y], [-8 * s, y]], 0.8, { c: '#8a4a34' }); }
  },
};
/** 剪影的本色（再由着色器揉进空气）：每种时间一套，楼群混用三种色，避免一片死板 */
const TONE = {
  dusk: { far: '#8fa0b4', mid: ['#d07a56', '#a88468', '#5f94a0'], near: ['#c0643f', '#8a7a58', '#4c8a84'], mark: '#e09a58', mark2: '#2f8a86', win: [2.6, 3.4, 0.26, 0.8] },
  sunset: { far: ['#b8705c', '#9a6468', '#6a7c90'], mid: ['#a8503a', '#84504c', '#44687c'], near: ['#8c3f30', '#64484a', '#2f5a70'], mark: '#b8684a', mark2: '#3f7080', win: [2.6, 3.4, 0.3, 0.9] },
  night: { far: '#1c3a40', mid: ['#2c3a40', '#3a3434', '#1f4044'], near: ['#2a2c30', '#3a2a28', '#1a363a'], mark: '#7a2f26', mark2: '#1f5a56', win: [2.6, 3.4, 0.5, 1.15] },
  dawn: { far: '#4f9ad4', mid: ['#4a9c92', '#62ae8c'], near: ['#66ac4a', '#86bf4c'], mark: '#d98a4c', mark2: '#2f8a86', win: [2.6, 3.4, 0.06, 0.5] },
  rain: { far: ['#2f5054', '#3a5a5a', '#28464c'], mid: ['#3a4a48', '#4a5048', '#24484c'], near: ['#2f3c3c', '#3f4440', '#1f4044'], mark: '#8a5a44', mark2: '#2f6a66', win: [2.6, 3.4, 0.42, 1] },
  'sunset:canyon': { far: '#7fa8b8', mid: ['#c9704a'], near: ['#c0623f', '#d08050', '#a8503c', '#dc9a64'], mark: '#c98a5c', mark2: '#4f706c', win: null },
};
/** 天际线网格 */
export function skyline(T, key, seed) {
  const S = new Sil(), tone = { ...(TONE[T.id] || TONE[T.time]) }; if (!Array.isArray(tone.far) && (key === 'downtown' || key === 'harbor')) tone.far = [tone.far]; if (Array.isArray(tone.far) && key !== 'downtown' && key !== 'harbor') tone.far = tone.far[0];
  (PLACE[key] || PLACE.downtown)(S, makeRng(seed), tone);
  const m = new THREE.Mesh(S.geometry(), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: true, fog: false,
    uniforms: { t: { value: 0 }, away: { value: new THREE.Color(T.fog[0]) }, sunC: { value: new THREE.Color(T.disc[0]).multiplyScalar(T.night ? 0 : 0.5) }, winC: { value: new THREE.Color(T.night || T.wet ? '#ffbe66' : '#ffd08a') }, dim: { value: { night: 0.75, rain: 0.8 }[T.time] ?? 1 }, ...airUniforms() },
    vertexShader: `attribute vec4 aW; attribute float aH; attribute vec3 aA, color; varying vec3 vC, vD; varying vec4 vW; varying float vH, vY, vB; uniform float t;
      void main(){ vC = color; vW = aW; vH = aH; vY = position.y; vB = aA.y > 0. ? .25 + .75 * smoothstep(.2, .9, sin(t * 2.4 + aA.z) * .5 + .5) : 1.; vec3 p = position; p.y += aA.x * sin(t * .5 + aA.z); vD = p - vec3(0., cameraPosition.y - 4., 0.); vec4 q = projectionMatrix * modelViewMatrix * vec4(p, 1.); gl_Position = q; }`,
    fragmentShader: `varying vec3 vC, vD; varying vec4 vW; varying float vH, vY, vB; uniform vec3 away, sunC, winC; uniform vec4 uAirSun, uAirLit, uAirLow; uniform float dim;${AIR}
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec3 v = normalize(vD), air = airColor(v, away, uAirSun, uAirLit); float toSun = pow(clamp(dot(v, uAirSun.xyz), 0., 1.), 12.);
        vec3 c = vC * dim, e = vec3(0.); float hz = clamp(vH * .92 + .34 * exp(-max(0., vY + 6.) * .05), 0., 1.) * (1. - .3 * toSun);
        if (vW.z > 0.) { vec2 g = fract(vW.xy), i = floor(vW.xy), w = fwidth(vW.xy); float r = h2(i + floor(vH * 91.)), m = smoothstep(.2, .2 + w.x, g.x) * smoothstep(.8, .8 - w.x, g.x) * smoothstep(.26, .26 + w.y, g.y) * smoothstep(.8, .8 - w.y, g.y); m = mix(m, .33, smoothstep(.5, 1.2, max(w.x, w.y))); c *= 1. - .32 * m; e = winC * m * step(1. - vW.z, r) * (.45 + r) * vW.w; }
        else if (vW.w > 0.) e = vC * vW.w * vB;
        c = mix(c, air, hz) + sunC * toSun * .35 * (1. - hz); gl_FragColor = vec4(c + e * (1. - hz * .72), 1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 91; m.name = 'skyline'; return m;
}
