// 六家银行的海报式立面插画（canvas 2D）。行动面板的照片串、案卷大图与 3D 照片板共用。
// 画法：天空与放射光 → 两层远景天际线 → 错开一版的橘色底影（套印错位）→ 建筑 → 街道 → 整张压一遍光与颗粒。
// 光从右上的太阳来，建筑左侧背光。锁着的银行是夜里拍的：月光勾边、窗里只漏一点灯。
// 赌场、豪宅、印钞厂、吞金港的楼和天色在 specialart.js；它用的零件也是这里导出去的。
import { banks, placeOf } from '../data/places.js';
import { makeRng } from '../core/util.js';
import { L } from '../i18n.js';
import { SPECIAL_ART } from './specialart.js';

export const INK = '#2a1d1a', GOLD = '#ffc23d', LIT = '#ffe6a6', LIT2 = '#f6b357', PAPER = '#fff8e6';
//       天顶       天边       光芒       太阳       远景远     远景近     地面
const SKY = [
  ['#ee8f3a', '#ffc978', '#ffd790', '#fff3cf', '#eda55c', '#cf7740', '#6d4338'],
  ['#e4643c', '#ffb876', '#ffc98a', '#fff0c4', '#e08a5e', '#b85a48', '#4d3a44'],
  ['#4c1a34', '#a8425a', '#8d3650', '#ffdf9a', '#7b2c48', '#5a2039', '#35111f'],
  ['#5fae9f', '#e4efd2', '#cfe7cc', '#fffbe2', '#a5cdb6', '#77ab98', '#565b52'],
  ['#2f6f60', '#b7cfa0', '#7fb294', '#fbf0c0', '#6ea78c', '#4b8771', '#2b443b'],
  ['#d9401f', '#ffb45c', '#fb9a50', '#fff0b8', '#dd6b3e', '#a93c28', '#561d19'],
];

export const box = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
export const poly = (g, c, ...pt) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < pt.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pt[i], pt[i + 1]); g.fill(); };
export const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export const line = (g, c, w, ...pt) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < pt.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pt[i], pt[i + 1]); g.stroke(); };
/** 竖向渐变 */
export const vg = (g, y0, y1, ...c) => { const k = g.createLinearGradient(0, y0, 0, y1); c.forEach((x, i) => k.addColorStop(i / (c.length - 1), x)); return k; };
export const shadeOf = (a) => `rgba(42,14,18,${a})`, lightOf = (a) => `rgba(255,246,214,${a})`;

/** 墙：左侧背光、右缘受光、底部压暗、细砖缝 */
export function wall(g, c, x, y, w, h, { brick = 6, dark = 0.3 } = {}) {
  box(g, c, x, y, w, h);
  g.fillStyle = shadeOf(0.085); if (brick) for (let i = brick; i < h - 1; i += brick) g.fillRect(x, y + i, w, 0.7);
  const k = g.createLinearGradient(x, 0, x + w, 0); k.addColorStop(0, shadeOf(0.36)); k.addColorStop(0.34, shadeOf(0.1)); k.addColorStop(0.7, lightOf(0)); k.addColorStop(1, lightOf(0.3)); box(g, k, x, y, w, h);
  box(g, vg(g, y, y + h, shadeOf(0), shadeOf(0), shadeOf(dark)), x, y, w, h);
}
/** 檐口：上缘亮线，下面一道投影 */
export function ledge(g, c, x, y, w, h, drop = 4) { box(g, c, x, y, w, h); box(g, lightOf(0.55), x, y, w, h * 0.22); box(g, shadeOf(0.16), x, y + h * 0.7, w, h * 0.3); box(g, shadeOf(0.3), x + 2, y + h, w - 4, drop); }
/** 亮着灯的窗 */
export function win(g, x, y, w, h, { bars = 1, rows = 1, arch = false, frame = INK, sill = null } = {}) {
  const f = Math.max(1.3, Math.min(2.4, w * 0.12)), shape = (e) => { g.beginPath(); if (arch) { g.moveTo(x - e, y + h + e); g.lineTo(x - e, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2 + e, Math.PI, 0); g.lineTo(x + w + e, y + h + e); } else g.rect(x - e, y - e, w + e * 2, h + e * 2); };
  g.fillStyle = frame; shape(f); g.fill(); g.fillStyle = vg(g, y, y + h, LIT, LIT2); shape(0); g.fill();
  g.save(); shape(0); g.clip(); poly(g, 'rgba(255,255,255,.4)', x, y, x + w * 0.5, y, x + w * 0.1, y + h, x, y + h); box(g, shadeOf(0.2), x, y, w, h * 0.13); g.restore();
  g.fillStyle = frame; for (let i = 1; i <= bars; i++) g.fillRect(x + (w * i) / (bars + 1) - f * 0.3, y, f * 0.6, h); for (let i = 1; i <= rows; i++) g.fillRect(x, y + (h * i) / (rows + 1) - f * 0.3, w, f * 0.6);
  if (sill) { box(g, sill, x - f - 1.5, y + h + f, w + f * 2 + 3, 2.6); box(g, shadeOf(0.3), x - f, y + h + f + 2.6, w + f * 2, 1.4); }
}
/** 圆柱：柱头柱础 + 竖槽 + 受光面在右 */
function column(g, c, x, y, w, h) {
  box(g, c, x, y, w, h); const k = g.createLinearGradient(x, 0, x + w, 0); k.addColorStop(0, shadeOf(0.42)); k.addColorStop(0.45, shadeOf(0.05)); k.addColorStop(0.72, lightOf(0.6)); k.addColorStop(1, shadeOf(0.14)); box(g, k, x, y, w, h);
  g.fillStyle = shadeOf(0.13); for (let i = 1; i < 4; i++) g.fillRect(x + (w * i) / 4 - 0.4, y + 6, 0.8, h - 12);
  for (const [yy, hh] of [[y, 5], [y + h - 5, 5]]) { box(g, c, x - 2.5, yy, w + 5, hh); box(g, lightOf(0.4), x - 2.5, yy, w + 5, 1.2); box(g, shadeOf(0.24), x - 2.5, yy + hh - 1, w + 5, 1); }
}
/** 金库门徽 */
export function vault(g, x, y, r) {
  disc(g, INK, x, y, r); const k = g.createRadialGradient(x + r * 0.3, y - r * 0.35, r * 0.05, x, y, r * 0.9); k.addColorStop(0, '#fff0b4'); k.addColorStop(0.5, GOLD); k.addColorStop(1, '#c47f10'); disc(g, k, x, y, r * 0.86);
  disc(g, INK, x, y, r * 0.58); g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + 0.3, c = Math.cos(a) * r * 0.46, s = Math.sin(a) * r * 0.46; line(g, GOLD, r * 0.13, x - c, y - s, x + c, y + s); } disc(g, '#fff0b4', x, y, r * 0.15);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; disc(g, '#8a5606', x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.05); }
}
export function text(g, s, x, y, size, color) { g.fillStyle = color; g.font = `900 ${size}px "Noto Sans SC","PingFang SC","WenQuanYi Zen Hei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }
/** 雨棚：条纹 + 荷叶边 + 下面的投影 */
function awning(g, x, y, w, h, n, a, b) {
  box(g, shadeOf(0.32), x - 1, y + h, w + 2, 6);
  for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, x0 = x + (w * i) / n, x1 = x + (w * (i + 1)) / n, o = (t) => (t - x - w / 2) * 0.06; poly(g, c, x0, y, x1, y, x1 + o(x1), y + h, x0 + o(x0), y + h); g.beginPath(); g.arc((x0 + x1) / 2 + o((x0 + x1) / 2), y + h, (x1 - x0) * 0.53, 0, Math.PI); g.fill(); }
  poly(g, vg(g, y, y + h + 4, lightOf(0.34), shadeOf(0.2)), x, y, x + w, y, x + w * 1.03, y + h, x - w * 0.03, y + h);
}
export function lamp(g, x, h = 54) { box(g, INK, x - 1.3, -h, 2.6, h); box(g, INK, x - 3.5, -3, 7, 3); const k = g.createRadialGradient(x, -h - 4, 1, x, -h - 4, 18); k.addColorStop(0, 'rgba(255,236,170,.85)'); k.addColorStop(1, 'rgba(255,220,140,0)'); disc(g, k, x, -h - 4, 18); disc(g, '#fff3c8', x, -h - 4, 5.5); box(g, INK, x - 4, -h - 11, 8, 2.4); }
function tree(g, x, r, c = '#3f7d4f') { box(g, '#4a2c1e', x - 1.6, -r * 1.1, 3.2, r * 1.1); disc(g, c, x, -r * 1.7, r); disc(g, c, x - r * 0.75, -r * 1.25, r * 0.7); disc(g, c, x + r * 0.75, -r * 1.3, r * 0.72); disc(g, 'rgba(255,240,170,.24)', x + r * 0.3, -r * 1.95, r * 0.6); disc(g, shadeOf(0.2), x - r * 0.7, -r * 1.1, r * 0.55); }
function flag(g, x, y, c, dir = 1) { box(g, INK, x - 1, y, 2, 48); disc(g, GOLD, x, y - 1, 2.4); g.fillStyle = c; g.beginPath(); g.moveTo(x + dir, y + 2); g.quadraticCurveTo(x + dir * 9, y - 3, x + dir * 16, y + 3); g.quadraticCurveTo(x + dir * 22, y + 8, x + dir * 29, y + 4); g.lineTo(x + dir * 29, y + 17); g.quadraticCurveTo(x + dir * 22, y + 21, x + dir * 16, y + 16); g.quadraticCurveTo(x + dir * 9, y + 10, x + dir, y + 16); g.fill(); }
/** 停在街角的那辆送奶面包车 */
function van(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s); box(g, 'rgba(30,8,8,.35)', -32, -2, 66, 4);
  g.fillStyle = PAPER; g.beginPath(); g.moveTo(-30, -4); g.lineTo(-30, -27); g.quadraticCurveTo(-30, -31, -25, -31); g.lineTo(16, -31); g.quadraticCurveTo(22, -31, 25, -24); g.lineTo(29, -15); g.lineTo(32, -12); g.lineTo(32, -4); g.fill();
  box(g, '#ef4a2a', -30, -15, 62, 11); box(g, GOLD, -30, -16.5, 60, 1.8); poly(g, '#234e52', 13, -28, 18, -28, 25, -17, 13, -17); box(g, '#234e52', -2, -28, 12, 9); box(g, 'rgba(255,255,255,.35)', -1, -28, 4, 9); box(g, shadeOf(0.18), -30, -31, 16, 27);
  for (const w of [-18, 19]) { disc(g, INK, w, -4, 6); disc(g, '#d8cba6', w, -4, 2.6); } disc(g, '#fff0b4', 31, -9, 2.2); g.restore();
}

const DRAW = [
  // 街角信用社：矮胖两层小楼、条纹雨棚
  (g, p) => {
    wall(g, p.wall, -76, -88, 152, 88); for (const x of [-76, 70]) for (let i = 0; i < 9; i++) box(g, i % 2 ? lightOf(0.32) : lightOf(0.16), x, -84 + i * 9, i % 2 ? 9 : 6, 8);
    ledge(g, p.wall2, -82, -97, 164, 11, 5); box(g, INK, -61, -126, 122, 30); box(g, '#c5301a', -58, -123, 116, 24); box(g, vg(g, -123, -99, lightOf(0.2), shadeOf(0.12)), -58, -123, 116, 24); for (let i = 0; i < 13; i++) disc(g, i % 2 ? '#fff3c8' : GOLD, -56 + i * 9.35, -124.5, 1.5); text(g, L('街角信用社', 'CREDIT UNION'), 0, -110.5, L(15.5, 14), PAPER);
    for (const x of [-59, -18, 23]) { win(g, x, -80, 20, 17, { sill: p.wall2 }); for (let i = 0; i < 5; i++) disc(g, i % 2 ? '#ef6a4a' : '#5fa866', x + 1 + i * 4.4, -61, 2.4); }
    for (const x of [-65, 27]) { win(g, x, -37, 38, 25, { bars: 2, rows: 0, sill: p.wall2 }); disc(g, 'rgba(31,111,107,.55)', x + 19, -21, 6); text(g, '$', x + 19, -20.5, 9, PAPER); }
    win(g, -17, -38, 34, 38, { bars: 1, rows: 0 }); box(g, GOLD, -3.5, -20, 1.8, 7); box(g, GOLD, 1.8, -20, 1.8, 7);
    awning(g, -74, -58, 148, 14, 11, p.trim, PAPER); box(g, '#cdb98a', -22, -3, 44, 3); box(g, '#e6d6ac', -26, 0, 52, 2.5);
    lamp(g, 94); tree(g, -98, 14); box(g, '#b92f17', 80, -13, 7, 13); box(g, '#ef4a2a', 79, -15, 9, 4);
  },
  // 城市储蓄银行：装饰艺术阶梯高楼
  (g, p) => {
    wall(g, p.wall, -34, -140, 68, 60, { brick: 0 }); wall(g, p.wall, -58, -108, 116, 66, { brick: 0 }); wall(g, p.wall, -88, -58, 176, 58);
    poly(g, '#ffd267', -22, -140, 0, -163, 22, -140); poly(g, shadeOf(0.3), -22, -140, 0, -163, 0, -140); box(g, INK, -1.2, -180, 2.4, 18); disc(g, '#ef4a2a', 0, -181, 2.6);
    for (let i = 0; i < 3; i++) win(g, -24 + i * 18.5, -132, 11, 19, { rows: 2 }); for (const x0 of [-51, 15]) for (let i = 0; i < 3; i++) win(g, x0 + i * 13.5, -99, 8.5, 34, { bars: 0, rows: 3 });
    for (const x of [-58, -12, 34]) for (let i = 0; i < 3; i++) box(g, p.trim, x + i * 8.5 + 1, -111 - (i === 1 ? 5 : 0), 5, 6 + (i === 1 ? 5 : 0));
    ledge(g, p.trim, -62, -106, 124, 4.5, 3); ledge(g, p.wall2, -94, -65, 188, 9, 5); for (const x of [-90, 80]) { box(g, p.trim, x, -76, 10, 12); box(g, lightOf(0.4), x + 6, -76, 4, 12); }
    disc(g, p.wall2, 0, -86, 13); disc(g, INK, 0, -86, 10.5); disc(g, PAPER, 0, -86, 8.5); line(g, INK, 1.8, 0, -92, 0, -86, 4, -83);
    for (const x of [-78, -55, 40, 63]) win(g, x, -47, 14, 33, { rows: 3, sill: p.wall2 });
    disc(g, p.wall2, 0, -37, 26); disc(g, shadeOf(0.18), 0, -37, 24); vault(g, 0, -37, 21); box(g, INK, -19, -15, 38, 15); win(g, -15, -12, 30, 12, { bars: 1, rows: 0 }); ledge(g, p.trim, -24, -18, 48, 4, 2);
    box(g, '#e2d2a8', -30, -2, 60, 3); lamp(g, -106); lamp(g, 106);
  },
  // 珠宝交易行：巨钻招牌、帷幕雨棚
  (g, p) => {
    wall(g, p.wall, -84, -92, 168, 92, { brick: 0 }); for (let i = 0; i < 9; i++) box(g, lightOf(0.09), -76 + i * 19, -80, 9, 80);
    ledge(g, p.wall2, -92, -104, 184, 13, 5); for (let i = 0; i < 16; i++) { const x = -86 + i * 11.5; const k = g.createRadialGradient(x, -97.5, 0, x, -97.5, 6); k.addColorStop(0, 'rgba(255,240,180,.9)'); k.addColorStop(1, 'rgba(255,220,140,0)'); disc(g, k, x, -97.5, 6); disc(g, i % 2 ? '#fff6d2' : GOLD, x, -97.5, 2.3); }
    const glow = g.createRadialGradient(0, -122, 6, 0, -122, 78); glow.addColorStop(0, 'rgba(190,244,250,.55)'); glow.addColorStop(1, 'rgba(150,230,240,0)'); disc(g, glow, 0, -122, 78);
    poly(g, INK, -39, -155, 39, -155, 58, -132, 0, -84, -58, -132); poly(g, '#8fdcea', -34, -150, -17, -132, -50, -132); poly(g, '#d2f6f8', -34, -150, 0, -150, -17, -132); poly(g, '#f4fffd', 0, -150, 17, -132, -17, -132); poly(g, '#d2f6f8', 0, -150, 34, -150, 17, -132); poly(g, '#8fdcea', 34, -150, 50, -132, 17, -132);
    poly(g, '#6fcadb', -48, -129, -17, -129, -3, -92); poly(g, '#bff0f5', -14, -129, 14, -129, 0, -90); poly(g, '#4fb0c6', 48, -129, 17, -129, 3, -92); poly(g, '#fff', 40, -158, 43, -150, 51, -147, 43, -144, 40, -136, 37, -144, 29, -147, 37, -150);
    for (const x of [-71, 31]) { win(g, x, -52, 40, 38, { bars: 0, rows: 0, sill: p.trim }); poly(g, '#7f2138', x, -52, x + 17, -52, x, -24); poly(g, '#7f2138', x + 40, -52, x + 23, -52, x + 40, -24); box(g, '#a8354f', x, -52, 40, 5); poly(g, '#ff5d73', x + 14, -28, x + 26, -28, x + 30, -23, x + 20, -15, x + 10, -23); poly(g, '#ffc2cb', x + 14, -28, x + 20, -28, x + 17, -23, x + 10, -23); }
    win(g, -17, -46, 34, 46, { bars: 1, rows: 0, frame: '#3a1320' }); disc(g, GOLD, -3.5, -20, 1.9); disc(g, GOLD, 3.5, -20, 1.9); awning(g, -30, -66, 60, 15, 7, p.trim, '#8e2f45');
    box(g, '#c0392b', -14, -2, 28, 3); for (const x of [-26, 26]) { box(g, GOLD, x - 1.5, -14, 3, 14); disc(g, GOLD, x, -15, 2.6); } lamp(g, -104); lamp(g, 104);
  },
  // 中央商业银行：横向巨柱
  (g, p) => {
    wall(g, p.wall, -114, -98, 228, 90, { brick: 0 }); for (let i = 0; i < 6; i++) { const x = -84 + i * 32; if (i === 2 || i === 3) continue; win(g, x - 4, -80, 14, 50, { bars: 1, rows: 4 }); }
    ledge(g, p.wall2, -122, -114, 244, 18, 6); text(g, L('中央商业银行', 'CENTRAL BANK'), 0, -104.5, 11, '#8a5a1c'); poly(g, p.wall2, -78, -114, 0, -152, 78, -114); poly(g, lightOf(0.45), -78, -114, 0, -152, 0, -148.5, -71, -114); poly(g, p.trim, -56, -117, 0, -145, 56, -117); poly(g, shadeOf(0.24), -56, -117, 0, -145, 0, -117); vault(g, 0, -126, 9);
    for (let i = 0; i < 7; i++) column(g, p.wall2, -104 + i * 32, -94, 16, 80);
    win(g, -11, -62, 22, 48, { bars: 1, rows: 0, arch: true }); ledge(g, p.wall2, -120, -15, 240, 6, 0); ledge(g, '#e3dac0', -127, -9, 254, 5, 0); ledge(g, '#d4c9ab', -134, -4, 268, 5, 0);
    flag(g, -98, -164, p.trim, -1); flag(g, 98, -164, p.trim, 1); for (const x of [-112, 112]) { disc(g, '#d4c9ab', x, -15, 7); disc(g, '#e9dfc4', x, -20, 5); }
  },
  // 皇家博物馆：穹顶与猫神
  (g, p) => {
    wall(g, p.wall, -54, -92, 108, 30, { brick: 0 }); g.fillStyle = '#4f8a72'; g.beginPath(); g.arc(0, -92, 46, Math.PI, 0); g.fill(); const k = g.createRadialGradient(20, -122, 4, 0, -92, 58); k.addColorStop(0, lightOf(0.6)); k.addColorStop(0.5, lightOf(0)); k.addColorStop(1, shadeOf(0.42)); g.fillStyle = k; g.beginPath(); g.arc(0, -92, 46, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(255,248,230,.32)'; g.lineWidth = 1.5; for (const t of [-0.72, -0.38, 0, 0.38, 0.72]) { g.beginPath(); g.ellipse(0, -92, Math.abs(t) * 46, 46, 0, t < 0 ? Math.PI : -Math.PI / 2, t < 0 ? Math.PI * 1.5 : 0); g.stroke(); }
    box(g, INK, -1.5, -156, 3, 20); disc(g, GOLD, 0, -157, 5); ledge(g, p.trim, -60, -97, 120, 6, 3); for (let i = 0; i < 6; i++) win(g, -46 + i * 16.5, -86, 9, 12, { bars: 0, rows: 0, arch: true });
    wall(g, p.wall2, -108, -68, 216, 68, { brick: 7 }); ledge(g, p.trim, -114, -76, 228, 9, 5); for (const x of [-92, -62, 42, 72]) win(g, x, -52, 20, 40, { bars: 1, rows: 2, arch: true, sill: '#cbb98c' });
    for (const x of [-34, 24]) column(g, p.wall2, x, -66, 10, 66); win(g, -21, -58, 42, 58, { bars: 0, rows: 0, arch: true });
    poly(g, '#1c2a24', -13, -42, -12, -55, -5, -48, 5, -48, 12, -55, 13, -42, 8, -33, 15, 0, -15, 0, -8, -33); poly(g, 'rgba(255,194,61,.55)', 5, -48, 12, -55, 13, -42, 8, -33, 15, 0, 9, 0, 4, -33); disc(g, GOLD, -5, -42, 2.1); disc(g, GOLD, 5, -42, 2.1); box(g, GOLD, -7, -33, 14, 2.4);
    for (const x of [-126, 119]) { box(g, p.trim, x, -84, 7, 84); box(g, shadeOf(0.26), x, -84, 2.5, 84); for (let i = 0; i < 4; i++) box(g, GOLD, x + 2, -74 + i * 17, 3, 7); poly(g, GOLD, x - 1, -84, x + 3.5, -95, x + 8, -84); } box(g, '#c9b98d', -28, -3, 56, 4);
  },
  // 联邦黄金储备库：要塞与金砖
  (g, p) => {
    poly(g, p.wall, -122, 0, -106, -82, 106, -82, 122, 0); const k = g.createLinearGradient(-122, 0, 122, 0); k.addColorStop(0, shadeOf(0.4)); k.addColorStop(0.4, shadeOf(0.08)); k.addColorStop(1, lightOf(0.34)); poly(g, k, -122, 0, -106, -82, 106, -82, 122, 0); g.fillStyle = shadeOf(0.1); for (let i = 1; i < 8; i++) g.fillRect(-120, -i * 10.5, 240, 0.9);
    ledge(g, p.wall2, -62, -98, 124, 17, 5);
    const br = (x, y) => { poly(g, INK, x - 22, y + 1, x - 14.5, y - 18, x + 14.5, y - 18, x + 22, y + 1); poly(g, vg(g, y - 16, y, '#ffd866', '#f0a21c'), x - 18.5, y - 1, x - 12.5, y - 15.5, x + 12.5, y - 15.5, x + 18.5, y - 1); poly(g, '#fff4c4', x - 11.5, y - 13.5, x + 10, y - 13.5, x + 11.5, y - 10.5, x - 12.5, y - 10.5); poly(g, 'rgba(160,80,0,.35)', x - 18.5, y - 1, x - 12.5, y - 15.5, x - 8, y - 15.5, x - 11, y - 1); };
    const glow = g.createRadialGradient(0, -122, 6, 0, -122, 80); glow.addColorStop(0, 'rgba(255,236,150,.75)'); glow.addColorStop(1, 'rgba(255,220,120,0)'); disc(g, glow, 0, -122, 80); br(-39, -98); br(0, -98); br(39, -98); br(-19.5, -116); br(19.5, -116); br(0, -134); poly(g, '#fff', 20, -160, 23, -151, 32, -148, 23, -145, 20, -136, 17, -145, 8, -148, 17, -151);
    for (const x of [-104, 62]) { wall(g, p.wall, x, -118, 42, 118, { brick: 9 }); ledge(g, p.wall2, x - 5, -127, 52, 12, 4); for (let i = 0; i < 4; i++) { box(g, p.wall2, x - 5 + i * 14, -136, 10, 10); box(g, lightOf(0.35), x + 1 + i * 14, -136, 4, 10); } win(g, x + 16, -104, 10, 20, { bars: 0, rows: 2, sill: p.wall2 }); win(g, x + 16, -66, 10, 20, { bars: 0, rows: 2, sill: p.wall2 }); }
    disc(g, INK, 0, -32, 37); disc(g, p.wall2, 0, -32, 34); disc(g, shadeOf(0.25), 0, -32, 28); vault(g, 0, -32, 25); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; disc(g, '#ffd98a', Math.cos(a) * 31, -32 + Math.sin(a) * 31, 1.7); }
    flag(g, -83, -180, p.wall2, -1); flag(g, 83, -180, p.wall2, 1); for (const x of [-58, 58]) { box(g, INK, x - 7, -9, 14, 9); for (let i = 0; i < 3; i++) poly(g, i % 2 ? INK : GOLD, x - 7 + i * 5, -9, x - 3 + i * 5, -9, x - 5 + i * 5, 0, x - 9 + i * 5, 0); }
  },
];

/** 远处的楼群剪影，铺满整幅宽度 */
function skyline(g, w, base, s, color, seed, hMin, hMax, lit) {
  const r = makeRng(seed); let x = -6 * s;
  while (x < w + 10) {
    const ww = r.range(15, 34) * s, hh = r.range(hMin, hMax) * s; g.fillStyle = color; g.fillRect(x, base - hh, ww + 0.6, hh);
    if (r.chance(0.32)) g.fillRect(x + ww * 0.25, base - hh - 7 * s, ww * 0.5, 7.5 * s); if (r.chance(0.22)) g.fillRect(x + ww * 0.48, base - hh - 16 * s, 1.5 * s, 17 * s);
    if (lit) { g.fillStyle = lit; for (let i = 0; i < 5; i++) if (r.chance(0.6)) g.fillRect(x + r.range(0.12, 0.8) * ww, base - r.range(0.12, 0.92) * hh, 2.4 * s, 3.2 * s); }
    x += ww;
  }
}
let noise = null;
/** 印刷颗粒，叠在成品上 */
function speckle(g, w, h) {
  if (!noise) { noise = document.createElement('canvas'); noise.width = noise.height = 128; const q = noise.getContext('2d'), r = makeRng(3); for (let i = 0; i < 1500; i++) { q.fillStyle = r.chance(0.55) ? 'rgba(40,14,10,.16)' : 'rgba(255,248,220,.17)'; q.fillRect(r() * 128, r() * 128, 1.2, 1.2); } }
  g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, 0, w, h);
}
const layer = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'); fn(q); return c; };

const TALL = [138, 188, 166, 172, 166, 188]; // 各家建筑连旗杆的高度，决定画面里能放多大

/** 在 g 上画一张 w×h 的银行海报。bank.art 是特殊地点自己的那份楼和天色，没有就按 bank.id 画六家银行。locked: 夜里的剪影。横幅很宽时建筑偏右，把左边让给标题 */
export function drawBank(g, w, h, bank, { locked = false, rays = true } = {}) {
  const p = bank.pal, own = bank.art, sky = own ? own.sky : SKY[bank.id], wide = w / h > 2.6, ground = h * (wide ? 0.9 : 0.86), s = Math.min(w / 278, (ground * 0.965) / (own ? own.tall : TALL[bank.id])), cx = w * (wide ? 0.61 : 0.5), R = Math.hypot(w, h);
  const put = (q) => { q.translate(cx, ground); q.scale(s, s); };
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const sx = cx + (wide ? 178 : 98) * s, sy = h * (wide ? 0.36 : 0.27); // 太阳 / 月亮

  // —— 天空
  g.fillStyle = locked ? vg(g, 0, ground, '#07211f', '#124544', '#2f7a72') : vg(g, 0, ground, sky[0], sky[1]); g.fillRect(0, 0, w, h);
  if (rays) {
    const k = g.createRadialGradient(sx, sy, 0, sx, sy, R); k.addColorStop(0, locked ? 'rgba(190,230,210,.2)' : sky[2]); k.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = k; g.globalAlpha = locked ? 0.6 : 0.62;
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + 0.1, b = a + Math.PI / 22; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a) * R, sy + Math.sin(a) * R); g.lineTo(sx + Math.cos(b) * R, sy + Math.sin(b) * R); g.fill(); } g.globalAlpha = 1;
  }
  if (locked) { const r = makeRng(20 + bank.id); for (let i = 0; i < w / 9; i++) { g.fillStyle = `rgba(230,246,226,${r.range(0.15, 0.7)})`; g.fillRect(r() * w, r() * ground * 0.6, 1.4 * Math.max(1, s * 0.6), 1.4 * Math.max(1, s * 0.6)); } }
  for (const [k, a] of [[1.75, 0.2], [1.38, 0.3], [1, 1]]) { g.globalAlpha = a; disc(g, locked ? '#d9ecd0' : sky[3], sx, sy, 24 * s * k); } g.globalAlpha = 1;
  if (locked) { g.globalAlpha = 0.16; disc(g, '#4d8f82', sx - 7 * s, sy - 4 * s, 5 * s); disc(g, '#4d8f82', sx + 6 * s, sy + 8 * s, 3.4 * s); g.globalAlpha = 1; }
  // 扁平云带
  { const r = makeRng(60 + bank.id * 7); g.fillStyle = locked ? 'rgba(10,44,44,.55)' : lightOf(0.42); for (let i = 0; i < Math.ceil(w / (90 * s)); i++) { const x = r() * w, y = h * r.range(0.1, 0.46), l = r.range(26, 58) * s; for (const [dx, dy, k] of [[0, 0, 1], [l * 0.18, -5 * s, 0.55], [-l * 0.1, 5 * s, 0.7]]) { g.beginPath(); g.roundRect(x + dx, y + dy, l * k, 4.4 * s, 2.2 * s); g.fill(); } } }
  // —— 远景
  skyline(g, w, ground, s, locked ? '#1d5a55' : sky[4], 5 + bank.id * 3, 34, 86, locked ? 'rgba(255,214,130,.16)' : null);
  skyline(g, w, ground, s, locked ? '#103f3d' : sky[5], 9 + bank.id * 5, 14, 50, locked ? 'rgba(255,214,130,.5)' : 'rgba(255,232,170,.5)');
  g.fillStyle = vg(g, ground - 60 * s, ground, 'rgba(255,240,200,0)', locked ? 'rgba(120,190,170,.3)' : lightOf(0.42)); g.fillRect(0, ground - 60 * s, w, 60 * s); // 地平线上的薄雾
  // —— 街道
  g.fillStyle = locked ? '#071c1c' : vg(g, ground, h, sky[6], '#1f1012'); g.fillRect(0, ground, w, h - ground + 1); g.fillStyle = locked ? 'rgba(160,220,200,.2)' : lightOf(0.55); g.fillRect(0, ground, w, 1.8 * s);
  // —— 建筑
  const art = layer(w, h, (q) => { put(q); (own ? own.draw : DRAW[bank.id])(q, p); });
  const flat = (c) => layer(w, h, (q) => { q.drawImage(art, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = c; q.fillRect(0, 0, w, h); });
  if (locked) {
    g.drawImage(flat('#a9d8c4'), 1.5 * s, -1.2 * s); g.drawImage(flat('#0a2625'), 0, 0); // 月光勾出右上缘
    g.globalAlpha = 0.17; g.drawImage(art, 0, 0); g.globalAlpha = 1;
    g.fillStyle = vg(g, ground - 46 * s, h, 'rgba(90,160,146,0)', 'rgba(90,160,146,.34)'); g.fillRect(0, ground - 46 * s, w, h); // 夜雾
  } else {
    g.globalAlpha = 0.6; g.drawImage(flat('#f0642f'), -2.2 * s, 1.1 * s); g.globalAlpha = 1; // 套印错开的一版
    g.drawImage(art, 0, 0);
    g.save(); put(g); g.fillStyle = shadeOf(0.3); g.beginPath(); g.moveTo(-118, 1); g.lineTo(100, 1); g.lineTo(60, 9); g.lineTo(-170, 9); g.fill(); // 影子往左拖
    g.fillStyle = 'rgba(255,240,200,.5)'; for (let x = -900; x < 900; x += 40) g.fillRect(x, 15, 22, 2.6); if (wide || h > 200) van(g, wide ? -152 : 104, 11, 0.86); g.restore();
    const k = g.createLinearGradient(w, 0, w * 0.2, h); k.addColorStop(0, 'rgba(255,232,170,.3)'); k.addColorStop(0.5, 'rgba(255,210,140,0)'); k.addColorStop(1, 'rgba(70,14,30,.26)'); g.fillStyle = k; g.fillRect(0, 0, w, h);
  }
  const v = g.createRadialGradient(w * 0.55, h * 0.48, h * 0.35, w * 0.5, h * 0.5, R * 0.62); v.addColorStop(0, 'rgba(30,8,10,0)'); v.addColorStop(1, 'rgba(30,8,10,.42)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  speckle(g, w, h); g.restore();
}

const cache = new Map();
/** 带缓存的海报 dataURL。id 写地点 id，也认按解锁先后的序号 */
export function bankImage(id, locked = false, w = 480, h = 240) {
  const k = id + '|' + locked + '|' + w + '|' + h;
  if (!cache.has(k)) { const p = typeof id === 'number' ? banks()[id] : placeOf(id), c = layer(w, h, (g) => drawBank(g, w, h, { id: p.rank, pal: p.pal, art: SPECIAL_ART[p.id] }, { locked })); cache.set(k, `${c.toDataURL('image/jpeg', 0.9)}`); }
  return cache.get(k);
}
