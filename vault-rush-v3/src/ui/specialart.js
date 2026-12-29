// 四处特殊地点的海报：吞金乐宫、董事长的豪宅、吞金印钞厂、吞金港。跟六家银行同一套画法和零件（见 bankart.js），天空、光、颗粒由那边统一画，这里只管楼。
// 坐标也一样：原点在楼脚正中的地面上，往上是负，宽不过 ±135。tall 是连尖顶的高度，决定画面里能放多大。
import { L } from '../i18n.js';
import { INK, GOLD, PAPER, box, poly, disc, line, vg, shadeOf, lightOf, wall, ledge, win, vault, text, lamp } from './bankart.js'; // 互相引用：这里只在画的时候才用

const PI = Math.PI;
/** 一团光 */
const glow = (g, c, x, y, r) => { const k = g.createRadialGradient(x, y, r * 0.06, x, y, r); k.addColorStop(0, `rgba(${c},.75)`); k.addColorStop(1, `rgba(${c},0)`); disc(g, k, x, y, r); };
/** 一排灯泡 */
const bulbs = (g, n, at, r = 2) => { for (let i = 0; i < n; i++) { const [x, y] = at(i / (n - 1)); disc(g, 'rgba(255,226,140,.35)', x, y, r * 2.1); disc(g, i % 2 ? '#fff6d2' : GOLD, x, y, r); } };
const star4 = (g, x, y, r) => poly(g, '#fff', x, y - r, x + r * 0.25, y - r * 0.25, x + r, y, x + r * 0.25, y + r * 0.25, x, y + r, x - r * 0.25, y + r * 0.25, x - r, y, x - r * 0.25, y - r * 0.25);
/** 曲线围成的一块：pt 一段六个数是三次曲线 */
const blob = (g, c, x, y, ...seg) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); for (const q of seg) q.length === 6 ? g.bezierCurveTo(...q) : g.lineTo(...q); g.fill(); };
/** 一张钞票，转个角度 */
const bill = (g, x, y, a, s = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); box(g, INK, -10.5, -6, 21, 12); box(g, '#8fce96', -9.3, -4.8, 18.6, 9.6); box(g, '#d9f0c4', -7.4, -3.2, 14.8, 6.4); disc(g, '#3f8f5a', 0, 0, 2.7); g.restore(); };

/** 门脸两边灯箱上的字，一边一半 */
const SIGN = L(['吞金', '乐宫'], ['THE', 'GULP']);
/** 赌场：楼正中一只铁皮老虎头，张着的嘴就是大门，红毯是舌头 */
function casino(g, p) {
  for (const [x, a] of [[-96, -0.34], [96, 0.34]]) { g.save(); g.translate(x, -70); g.rotate(a); const k = g.createLinearGradient(0, 0, 0, -150); k.addColorStop(0, 'rgba(255,236,170,.5)'); k.addColorStop(1, 'rgba(255,236,170,0)'); poly(g, k, -3, 0, 3, 0, 17, -150, -17, -150); g.restore(); } // 两道探照灯
  for (const s of [-1, 1]) { // 两翼：绒布门面 + 灯箱招牌
    const x = s < 0 ? -118 : 46; wall(g, p.wall, x, -66, 72, 66, { brick: 0 }); for (let i = 0; i < 5; i++) box(g, lightOf(0.08), x + 5 + i * 14, -62, 6, 62);
    ledge(g, p.wall2, x - 5, -74, 82, 9, 4); for (let i = 0; i < 3; i++) win(g, x + 7 + i * 21, -30, 15, 24, { bars: 1, rows: 1, arch: true, sill: p.wall2 });
    const m = x + 36; box(g, INK, m - 33, -64, 66, 25); box(g, vg(g, -62, -41, '#fff6da', '#ffd98a'), m - 31, -62, 62, 21); text(g, SIGN[s < 0 ? 0 : 1], m, -51, 17, '#b3261c'); bulbs(g, 9, (t) => [m - 31.5 + t * 63, -65], 1.7); bulbs(g, 9, (t) => [m - 31.5 + t * 63, -38], 1.7);
  }
  glow(g, '255,150,90', 0, -82, 104);
  g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 13; g.beginPath(); g.arc(0, -76, 72, PI * 1.06, PI * 1.94); g.stroke(); g.strokeStyle = '#a3202a'; g.lineWidth = 9; g.stroke(); bulbs(g, 19, (t) => { const a = PI * (1.06 + 0.88 * t); return [Math.cos(a) * 72, -76 + Math.sin(a) * 72]; }, 2.6); // 背后那圈灯
  const O = '#f07a26', D = '#c4511a', C = '#fff1d6';
  for (const s of [-1, 1]) { disc(g, INK, s * 40, -122, 19); disc(g, O, s * 40, -122, 16.5); disc(g, '#7d2230', s * 40, -121, 9.5); } // 耳朵
  const face = (e) => [0, -142 - e, [34 + e, -142 - e, 60 + e, -118 - e, 60 + e, -78], [60 + e, -44, 54 + e, -18, 47 + e, 0], [-47 - e, 0], [-54 - e, -18, -60 - e, -44, -60 - e, -78], [-60 - e, -118 - e, -34 - e, -142 - e, 0, -142 - e]];
  blob(g, INK, ...face(2.6)); blob(g, O, ...face(0)); { const k = g.createLinearGradient(-60, 0, 60, 0); k.addColorStop(0, shadeOf(0.42)); k.addColorStop(0.4, shadeOf(0.05)); k.addColorStop(0.75, lightOf(0.18)); k.addColorStop(1, lightOf(0.4)); blob(g, k, ...face(0)); }
  for (const s of [-1, 1]) { for (const [y, l] of [[-104, 17], [-88, 14], [-72, 18]]) poly(g, INK, s * 60, y - 5, s * (60 - l), y + 1, s * 60, y + 5); blob(g, C, s * 4, -62, [s * 22, -74, s * 48, -66, s * 47, -44], [s * 46, -28, s * 20, -30, s * 4, -46]); } // 脸侧的纹、腮
  for (const [y, w] of [[-132, 15], [-122.5, 12], [-113, 15]]) box(g, INK, -w, y, w * 2, 4.2); box(g, INK, -2.1, -132, 4.2, 23); // 王
  for (const s of [-1, 1]) { disc(g, INK, s * 25, -88, 14.5); disc(g, '#fff8e6', s * 25, -88, 12); disc(g, '#ffc23d', s * 24, -87, 8.4); disc(g, INK, s * 23, -86, 4.8); disc(g, '#fff', s * 23 + 2, -88.6, 1.9); poly(g, INK, s * 8, -98, s * 41, -110, s * 43, -104, s * 10, -92); } // 眼和眉
  blob(g, INK, -11, -70, [-4, -75, 4, -75, 11, -70], [9, -62, 3, -59, 0, -58], [-3, -59, -9, -62, -11, -70]); disc(g, 'rgba(255,255,255,.4)', 3, -69.5, 2);
  blob(g, INK, -35, 0, [-41, -30, -34, -51, 0, -50], [34, -51, 41, -30, 35, 0]); blob(g, vg(g, -48, 0, '#5a0d18', '#a01f24', '#ffb84a'), -31, 0, [-36, -28, -30, -47, 0, -46], [30, -47, 36, -28, 31, 0]); // 嘴，里头透着金光
  for (const s of [-1, 1]) { poly(g, C, s * 13, -45, s * 25, -41, s * 20, -25); poly(g, '#fff', s * 17, -44, s * 25, -41, s * 20, -25); poly(g, C, s * 29, 0, s * 22, 0, s * 26, -13); } for (const x of [-7, 0, 7]) poly(g, C, x - 3, -46, x + 3, -46, x, -40);
  poly(g, '#d8263a', -11, -12, 11, -12, 19, 1, -19, 1); poly(g, 'rgba(255,240,200,.35)', -1, -12, 1, -12, 1.6, 1, -1.6, 1); for (const [x, y, r] of [[-14, -24, 4.4], [3, -31, 4.8], [14, -20, 4]]) { disc(g, INK, x, y, r); disc(g, GOLD, x, y, r - 1.1); disc(g, '#fff0b4', x + 0.8, y - 0.8, r * 0.36); } // 舌头当红毯，金币正往里掉
  for (const x of [-30, 30]) { box(g, GOLD, x - 1.5, -14, 3, 14); disc(g, GOLD, x, -15, 2.6); } box(g, '#e2b866', -122, -2, 72, 3); box(g, '#e2b866', 50, -2, 72, 3);
}

/** 豪宅：半山上带两座尖塔的大宅子，铁门、修成球的树，二楼阳台那扇窗里有人在打呼 */
function mansion(g, p) {
  const up = -20, wood = '#2a2c52', roof = (x0, x1, y, h, c = 0.18) => { const w = x1 - x0; poly(g, INK, x0 - 6, y + 1.5, x0 + w * c, y - h - 1.5, x1 - w * c, y - h - 1.5, x1 + 6, y + 1.5); poly(g, '#26345c', x0 - 4, y, x0 + w * c + 1, y - h, x1 - w * c - 1, y - h, x1 + 4, y); poly(g, shadeOf(0.3), x0 - 4, y, x0 + w * c + 1, y - h, x0 + w * 0.42, y - h, x0 + w * 0.36, y); poly(g, 'rgba(207,220,255,.32)', x1 - w * 0.2, y, x1 - w * c - w * 0.08, y - h, x1 - w * c - 1, y - h, x1 + 4, y); for (let i = 1; i < h / 5; i++) box(g, shadeOf(0.16), x0 + (w * c * i * 5) / h, y - i * 5, w - (w * c * i * 10) / h, 0.8); };
  g.fillStyle = '#24473f'; g.beginPath(); g.ellipse(0, 2, 150, 27, 0, PI, 0); g.fill(); g.fillStyle = vg(g, -25, 2, 'rgba(190,220,220,.3)', shadeOf(0.3)); g.beginPath(); g.ellipse(0, 2, 150, 27, 0, PI, 0); g.fill(); // 小山
  for (const [x, h] of [[-58, 118], [56, 126]]) { box(g, INK, x - 7, -h - 1, 14, 34); box(g, '#8a5648', x - 5.5, -h, 11, 32); box(g, lightOf(0.25), x + 1.5, -h, 4, 32); box(g, p.wall2, x - 7.5, -h - 3, 15, 5); } // 烟囱
  for (const [x, y, r] of [[60, -136, 5], [67, -145, 6.5], [77, -155, 8]]) disc(g, 'rgba(226,226,246,.42)', x, y, r);
  wall(g, p.wall, -92, up - 52, 184, 52, { brick: 0 }); roof(-92, 92, up - 52, 24, 0.07); for (const x of [-79, -58, 44, 65]) { win(g, x, up - 42, 14, 28, { bars: 1, rows: 2, sill: p.wall2 }); } for (const x of [-62, 48]) { poly(g, INK, x - 3, up - 57, x + 7, up - 71, x + 17, up - 57); win(g, x + 2, up - 66, 10, 9, { bars: 1, rows: 0 }); }
  ledge(g, p.wall2, -95, up - 56, 190, 5, 3); ledge(g, p.wall2, -95, up - 5, 190, 5, 0);
  for (const x of [-106, 82]) { wall(g, p.wall, x, up - 78, 24, 78, { brick: 0 }); ledge(g, p.wall2, x - 3, up - 80, 30, 5, 3); for (const y of [-68, -36]) win(g, x + 7, up + y, 10, 20, { bars: 0, rows: 1, arch: true, sill: p.wall2 }); poly(g, INK, x - 7, up - 79, x + 12, up - 121, x + 31, up - 79); poly(g, '#26345c', x - 4, up - 80, x + 12, up - 116, x + 28, up - 80); poly(g, 'rgba(207,220,255,.34)', x + 15, up - 80, x + 12, up - 116, x + 28, up - 80); box(g, INK, x + 11, up - 130, 2, 14); disc(g, GOLD, x + 12, up - 131, 2.6); } // 两座塔
  wall(g, p.wall, -37, up - 84, 74, 84, { brick: 0 }); roof(-37, 37, up - 84, 30, 0.24); ledge(g, p.wall2, -41, up - 87, 82, 6, 4); disc(g, INK, 0, up - 101, 10.5); disc(g, p.trim, 0, up - 101, 8.6); text(g, '$', 0, up - 100.4, 13, '#5a3a12'); // 山墙上他自己的徽
  for (const x of [-37, 32]) box(g, p.wall2, x, up - 80, 5, 80);
  glow(g, '255,222,150', 0, up - 60, 46); win(g, -15, up - 76, 30, 34, { bars: 0, rows: 0, arch: true }); // 阳台后头的主卧
  g.fillStyle = '#5b3a6a'; g.beginPath(); g.ellipse(4, up - 50, 11, 7.5, 0, PI, 0); g.fill(); box(g, PAPER, -14, up - 56, 12, 6); disc(g, '#e8b48c', -7, up - 58, 4.8); poly(g, '#d8263a', -12, up - 60, -2.6, up - 61, -12, up - 70); disc(g, PAPER, -12, up - 69.5, 1.9);
  box(g, wood, -22, up - 43, 44, 3); for (let i = 0; i < 9; i++) box(g, p.trim, -20.8 + i * 5, up - 53, 1.6, 10); ledge(g, p.trim, -23, up - 55, 46, 2.6, 0); ledge(g, p.wall2, -25, up - 42, 50, 5, 4);
  win(g, -9, up - 30, 18, 30, { bars: 1, rows: 0 }); for (const x of [-19, 14]) { box(g, p.wall2, x, up - 36, 5, 36); box(g, lightOf(0.4), x + 3, up - 36, 2, 36); }
  for (const [x, y, s] of [[22, up - 98, 13], [34, up - 113, 17], [50, up - 130, 22]]) { g.save(); g.translate(x, y); g.rotate(0.14); for (const [c, w] of [[INK, s * 0.34], ['#fff3cf', s * 0.17]]) { g.lineJoin = g.lineCap = 'round'; line(g, c, w, -s * 0.36, -s * 0.36, s * 0.36, -s * 0.36, -s * 0.36, s * 0.36, s * 0.36, s * 0.36); } g.restore(); } // 呼噜
  poly(g, '#c9b98d', -9, up, 9, up, 26, 1, -26, 1); poly(g, shadeOf(0.2), -9, up, -4, up, -12, 1, -26, 1);
  for (const [x, r] of [[-68, 8], [-46, 6.5], [46, 6.5], [68, 8]]) { box(g, '#4a2c1e', x - 1.2, -20, 2.4, 14); disc(g, '#2c5f4c', x, -26, r); disc(g, 'rgba(200,226,255,.26)', x + r * 0.3, -26 - r * 0.3, r * 0.6); }
  for (const s of [-1, 1]) { g.fillStyle = INK; for (let i = 0; i < 14; i++) g.fillRect(s * (38 + i * 7) - 0.8, -17 - (i % 2) * 2, 1.6, 18); box(g, INK, s > 0 ? 34 : -134, -14.5, 100, 2); box(g, INK, s > 0 ? 34 : -134, -4, 100, 2); box(g, p.wall2, s * 31 - 5, -27, 10, 28); box(g, s > 0 ? lightOf(0.35) : shadeOf(0.3), s * 31, -27, 5, 28); ledge(g, p.wall2, s * 31 - 7, -30, 14, 4, 2); glow(g, '255,236,170', s * 31, -35, 15); disc(g, '#fff3c8', s * 31, -35, 4.6); } // 铁栏杆和门柱灯
}

/** 印钞厂：锯齿顶的老厂房，墙上开着大口，铁牛印钞机把一长条没裁开的钱吐到街上；烟囱里飞的也是钱 */
function mint(g, p) {
  for (const [x, h] of [[74, 152], [102, 134]]) { poly(g, INK, x - 11, 0, x - 8, -h - 2, x + 8, -h - 2, x + 11, 0); poly(g, '#a8503a', x - 9.4, 0, x - 6.6, -h, x + 6.6, -h, x + 9.4, 0); poly(g, shadeOf(0.34), x - 9.4, 0, x - 6.6, -h, x - 2, -h, x - 2.6, 0); poly(g, lightOf(0.24), x + 3, 0, x + 2.4, -h, x + 6.6, -h, x + 9.4, 0); for (const k of [0.2, 0.36]) box(g, p.wall2, x - 8, -h * (1 - k * 0.62), 16, 7); box(g, INK, x - 10, -h - 5, 20, 6); }
  for (const [x, y, r] of [[79, -163, 7], [90, -169, 10], [104, -171, 11], [108, -144, 6], [117, -149, 8]]) disc(g, 'rgba(232,244,220,.5)', x, y, r); bill(g, 88, -172, -0.45, 0.9); bill(g, 114, -160, 0.5, 0.85); bill(g, 129, -138, -0.25, 0.75); bill(g, 57, -165, 0.7, 0.75);
  for (let i = 0; i < 4; i++) { const x = -118 + i * 43; poly(g, INK, x - 2, -84, x - 2, -121, x + 45, -84); poly(g, '#3b7a66', x, -85, x, -117, x + 40, -85); poly(g, shadeOf(0.24), x, -85, x, -117, x + 13, -106.5, x + 13, -85); poly(g, INK, x + 5, -88, x + 5, -110, x + 32, -88); poly(g, vg(g, -110, -88, '#fff0b8', '#f6b357'), x + 7, -89.5, x + 7, -105.5, x + 27, -89.5); box(g, INK, x + 13.4, -103, 1.6, 14); } // 锯齿天窗
  wall(g, p.wall, -118, -86, 236, 86); ledge(g, p.wall2, -123, -91, 246, 8, 5); box(g, p.trim, -118, -78, 236, 4); box(g, lightOf(0.3), -118, -78, 236, 1);
  for (const x of [-108, -84, 66, 90]) win(g, x, -62, 17, 26, { bars: 2, rows: 2, sill: p.wall2 }); for (const x of [-108, -84, 66, 90]) box(g, shadeOf(0.24), x - 2, -24, 21, 17);
  box(g, INK, -58, -74, 116, 74); box(g, p.wall2, -55, -71, 110, 71); box(g, shadeOf(0.2), -55, -71, 110, 5); box(g, '#0e2a24', -47, -63, 94, 63); glow(g, '190,255,200', 0, -34, 52); // 大门洞
  for (let i = 0; i < 10; i++) poly(g, i % 2 ? INK : GOLD, -55 + i * 11, -71, -44 + i * 11, -71, -47 + i * 11, -64, -58 + i * 11, -64);
  // 铁牛：金角、红鼻环，两边露着滚筒
  for (const s of [-1, 1]) { box(g, INK, s > 0 ? 14 : -45, -50, 31, 22); for (let i = 0; i < 2; i++) { box(g, '#dfe6cf', s > 0 ? 16 : -43, -48 + i * 10, 27, 8); box(g, '#4f8f78', s > 0 ? 16 : -43, -44 + i * 10, 27, 3); box(g, lightOf(0.6), s > 0 ? 16 : -43, -47.4 + i * 10, 27, 1.6); } disc(g, INK, s * 44, -39, 8.5); disc(g, p.trim, s * 44, -39, 6.4); disc(g, INK, s * 44, -39, 2.2); }
  for (const s of [-1, 1]) { blob(g, INK, s * 14, -62, [s * 34, -63, s * 42, -78, s * 34, -92], [s * 30, -80, s * 24, -74, s * 10, -76]); blob(g, GOLD, s * 15, -64.5, [s * 32, -65, s * 38, -77, s * 34, -87], [s * 28, -76, s * 22, -72, s * 11, -73]); poly(g, INK, s * 20, -58, s * 33, -63, s * 30, -52, s * 20, -50); }
  blob(g, INK, -22, -70, [-10, -78, 10, -78, 22, -70], [25, -50, 20, -34, 18, -24], [8, -17, -8, -17, -18, -24], [-20, -34, -25, -50, -22, -70]); blob(g, '#3f8f74', -19.5, -68, [-9, -75, 9, -75, 19.5, -68], [22, -50, 17.5, -35, 15.5, -26], [7, -20, -7, -20, -15.5, -26], [-17.5, -35, -22, -50, -19.5, -68]); poly(g, lightOf(0.24), 6, -72, 19, -68, 20, -50, 15, -27, 8, -24);
  for (const s of [-1, 1]) { disc(g, INK, s * 9.5, -54, 5); disc(g, '#ffe07a', s * 9.5, -54, 3.6); disc(g, INK, s * 8.8, -53, 1.6); poly(g, INK, s * 3, -60, s * 16, -64, s * 16, -60.5, s * 4, -56.5); disc(g, INK, s * 6.5, -33, 2.6); } blob(g, p.wall2, -14, -42, [-6, -45, 6, -45, 14, -42], [15, -30, 12, -26, 10, -24], [4, -21, -4, -21, -10, -24], [-12, -26, -15, -30, -14, -42]); for (const s of [-1, 1]) disc(g, INK, s * 6, -34, 2.5); g.strokeStyle = INK; g.lineWidth = 4.4; g.beginPath(); g.arc(0, -29, 6.4, 0.1, PI - 0.1); g.stroke(); g.strokeStyle = p.trim; g.lineWidth = 2.4; g.stroke();
  // 吐出来的一长条
  poly(g, INK, -15, -20, 15, -20, 26, 11, -26, 11); poly(g, '#8fce96', -13, -19, 13, -19, 23.6, 10, -23.6, 10); for (let i = 0; i < 3; i++) { const y0 = -17.5 + i * 9, y1 = y0 + 6.6, w = (y) => 11.4 + (y + 19) * 0.36; poly(g, '#dcf2c8', -w(y0), y0, w(y0), y0, w(y1), y1, -w(y1), y1); g.fillStyle = '#3f8f5a'; g.beginPath(); g.ellipse(0, (y0 + y1) / 2, 4 + i, 2.5, 0, 0, 7); g.fill(); }
  star4(g, 30, -98, 11); for (const x of [-64, 64]) { box(g, INK, x - 3.4, -16, 6.8, 16); for (let i = 0; i < 3; i++) box(g, i % 2 ? INK : GOLD, x - 2.4, -15 + i * 5, 4.8, 5); }
}

/** 吞金港：橙色大吊车正吊着一只纯金船锚，底下是编了号的集装箱，后头靠着一条船 */
function port(g, p) {
  const can = (x, y, w, h, c, n, r = 9) => { box(g, INK, x - 1.4, y - 1.4, w + 2.8, h + 2.8); box(g, c, x, y, w, h); for (let i = 0; i < w / 6 - 1; i++) { box(g, shadeOf(0.2), x + 3 + i * 6, y + 3, 1.6, h - 6); box(g, lightOf(0.16), x + 4.6 + i * 6, y + 3, 1.2, h - 6); } const k = g.createLinearGradient(x, 0, x + w, 0); k.addColorStop(0, shadeOf(0.3)); k.addColorStop(0.5, shadeOf(0)); k.addColorStop(1, lightOf(0.22)); box(g, k, x, y, w, h); box(g, lightOf(0.4), x, y, w, 1.4); if (n) { g.fillStyle = INK; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, r * 1.3, r, 0, 0, 7); g.fill(); text(g, n, x + w / 2, y + h / 2 + 0.6, r * 1.5, PAPER); } };
  // 船：黑船身红吃水线，白楼子
  blob(g, INK, 8, -40, [150, -40], [140, -14, 132, -4, 130, 0], [22, 0], [16, -10, 10, -26, 8, -40]); blob(g, '#23394a', 11, -37.5, [146, -37.5], [138, -16, 130, -6, 128, -2], [24, -2], [18, -12, 13, -26, 11, -37.5]); box(g, '#c23a22', 21, -9, 109, 8); box(g, lightOf(0.35), 11, -37.5, 135, 2);
  box(g, INK, 84, -84, 50, 45); box(g, '#e9e2cc', 86, -82, 46, 43); box(g, shadeOf(0.22), 86, -82, 14, 43); for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) win(g, 90 + i * 10.6, -76 + j * 18, 6.4, 8, { bars: 0, rows: 0 }); box(g, INK, 100, -108, 20, 26); box(g, p.trim, 102, -106, 16, 24); box(g, PAPER, 102, -99, 16, 6); for (const [x, y, r] of [[112, -116, 6], [120, -124, 8], [131, -130, 9]]) disc(g, 'rgba(240,240,232,.45)', x, y, r);
  // 吊车
  const leg = (x0, y0, x1, y1, w = 5) => { g.lineCap = 'butt'; line(g, INK, w + 2.8, x0, y0, x1, y1); line(g, p.trim, w, x0, y0, x1, y1); line(g, lightOf(0.42), w * 0.26, x0 + w * 0.26, y0, x1 + w * 0.26, y1); };
  line(g, INK, 1.6, -34, -178, -126, -126); line(g, INK, 1.6, -34, -178, -78, -126); line(g, INK, 1.6, -34, -178, 74, -126);
  for (const [a, b] of [[-74, -50], [10, -14]]) { leg(b, -122, a, 0, 6); } leg(-66, -40, 1, -40, 4); leg(-66, -40, -16, -120, 3); leg(1, -40, -47, -120, 3); leg(-46, -126, -34, -178, 4); leg(-18, -126, -34, -178, 4); disc(g, '#ff5d4a', -34, -181, 3); glow(g, '255,110,80', -34, -181, 13);
  box(g, INK, -134, -134, 214, 14); box(g, p.trim, -132, -132, 210, 10); box(g, lightOf(0.45), -132, -132, 210, 2.2); for (let i = 0; i < 17; i++) poly(g, shadeOf(0.34), -129 + i * 12.3, -124, -124 + i * 12.3, -129, -119 + i * 12.3, -124); for (const x of [-79, 5]) for (let i = 0; i < 3; i++) poly(g, i % 2 ? INK : GOLD, x - 2 + i * 4.6, -9, x + 2.6 + i * 4.6, -9, x + 0.6 + i * 4.6, 0, x - 4 + i * 4.6, 0);
  box(g, INK, -10, -122, 26, 20); box(g, PAPER, -8, -120, 22, 16); box(g, '#234e52', -6, -118, 18, 9); poly(g, 'rgba(255,255,255,.35)', -6, -118, 2, -118, -2, -109, -6, -109); // 驾驶室
  // 吊着的金锚
  const X = -100; box(g, INK, X - 10, -122, 20, 7); for (const d of [-6, 6]) line(g, INK, 1.4, X + d, -116, X, -98); glow(g, '255,232,140', X, -72, 48); const A = (c, w) => { g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; g.lineWidth = w; g.beginPath(); g.arc(X, -93, 5.4, 0, 7); g.stroke(); line(g, c, w, X, -87, X, -50); line(g, c, w, X - 11, -80, X + 11, -80); g.beginPath(); g.arc(X, -67, 18, PI * 0.1, PI * 0.9); g.stroke(); }; A(INK, 9); for (const s of [-1, 1]) poly(g, INK, X + s * 11, -61, X + s * 25, -76, X + s * 25, -56); A(GOLD, 5); for (const s of [-1, 1]) poly(g, GOLD, X + s * 14, -62, X + s * 23, -71, X + s * 22.6, -58); line(g, '#fff4c4', 1.5, X + 1, -85, X + 1, -54); star4(g, X + 17, -92, 11);
  // 码头上的箱子
  can(-130, -26, 52, 26, '#c5402c', '1'); can(-56, -26, 54, 26, '#1f7f80', '2'); can(4, -26, 54, 26, '#3f8f4a', '5'); can(-54, -52, 76, 25, '#e0a02c', ''); text(g, L('吞金港', 'GULP HARBOR'), -16, -39, L(17, 10.5), '#5a1f12'); can(64, -26, 50, 26, '#2f5f9a', '6');
  box(g, '#c8b48a', -136, -2, 272, 3); lamp(g, 126, 60);
}

/** sky 的七个颜色跟 bankart.js 的 SKY 一一对应：天顶 天边 光芒 太阳 远景远 远景近 地面 */
export const SPECIAL_ART = {
  casino: { tall: 156, draw: casino, sky: ['#2b1244', '#e0567a', '#9a3a78', '#ffdf9a', '#7a2f6a', '#4a1c50', '#2a1030'] },
  mansion: { tall: 164, draw: mansion, sky: ['#1b2050', '#9a86b8', '#5a5a9c', '#fff6dc', '#56528c', '#34356a', '#1c1e40'] },
  mint: { tall: 182, draw: mint, sky: ['#123f3c', '#d6d27c', '#5f9a6a', '#fff2b8', '#6aa277', '#33705a', '#17332e'] },
  port: { tall: 186, draw: port, sky: ['#2c5268', '#f7b277', '#b59a88', '#fff0c4', '#7d98a0', '#476a7c', '#1b2c36'] },
};
