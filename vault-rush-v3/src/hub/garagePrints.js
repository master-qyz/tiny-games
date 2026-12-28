// 安全屋里所有"印刷品"：霓虹招牌、窗外景色、海报图集、作战地图、地毯。都画在画布上。
import * as THREE from 'three';
import { textTex, canvasTex, fitText, DISPLAY } from '../art/materials.js';
import { makeRng } from '../core/util.js';
import { L } from '../i18n.js';

const INK = '#2a1d1a', CREAM = '#f7e8c4', RED = '#ef4a2a', GOLD = '#ffc23d', TEAL = '#1f6f6b', ORANGE = '#f58a2c', WINE = '#6b2230';
const rays = (g, x, y, r, n, c) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a, a + 3.1416 / n); g.fill(); } };
const blob = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
/** 狐狸脸：帮派标志 */
export function foxFace(g, x, y, s, a = RED, b = CREAM) {
  g.save(); g.translate(x, y); g.scale(s, s); blob(g, [[-46, -52], [-20, -30], [20, -30], [46, -52], [48, 2], [24, 34], [0, 50], [-24, 34], [-48, 2]], a); blob(g, [[-40, 0], [-12, -6], [0, 18], [12, -6], [40, 0], [22, 32], [0, 48], [-22, 32]], b);
  g.fillStyle = INK; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 19, -6, 10, 4.5, k * -0.35, 0, 7); g.fill(); } g.beginPath(); g.ellipse(0, 36, 6.5, 5, 0, 0, 7); g.fill(); g.restore();
}

/** 霓虹招牌：「快搬」大字灯管 + 小字 + 箭头。黑底，加色混合到墙上 */
export function neonTex() {
  return textTex(1024, 640, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const tube = (draw, c, lw) => { g.save(); g.strokeStyle = c; g.shadowColor = c; for (const [b, l, a] of [[46, lw, 0.55], [18, lw, 0.9], [0, lw, 1]]) { g.shadowBlur = b; g.lineWidth = l; g.globalAlpha = a; draw(); } g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = '#fff0d0'; g.lineWidth = lw * 0.34; draw(); g.restore(); };
    const word = (t, x, y, px, c, hi, max) => { g.font = `400 ${px}px ${DISPLAY}`; g.save(); g.fillStyle = c; g.shadowColor = c; for (const b of [60, 26, 0]) { g.shadowBlur = b; g.fillText(t, x, y, max); } g.shadowBlur = 0; g.strokeStyle = '#000'; g.lineWidth = px * 0.014; g.strokeText(t, x, y, max); g.globalAlpha = 0.5; g.fillStyle = hi; g.fillText(t, x, y, max); g.restore(); };
    word(L('快搬', 'QUICK MOVERS'), 464, 244, 388, '#ff3a12', '#ff9a50', 800); word(L('搬家公司 · 昼夜接单', 'OPEN DAY AND NIGHT'), 470, 534, 88, '#ff9a1c', '#ffd890', 800);
    tube(() => { g.beginPath(); g.moveTo(74, 452); g.lineTo(866, 452); g.quadraticCurveTo(960, 452, 960, 356); g.lineTo(960, 130); g.moveTo(918, 184); g.lineTo(960, 122); g.lineTo(1002, 184); g.stroke(); }, '#ffa126', 9);
  });
}
/** 窗外：左半是直射的落日，右半是背阴一侧的青灰暮色 */
export function viewTex() {
  return canvasTex(512, 256, (g) => {
    const r = makeRng(9); for (const [x0, a, b, c, d] of [[0, '#f0692c', '#ffb84a', '#a83a24', '#6d2420'], [256, '#3f7a7e', '#c9a67a', '#2f5558', '#1d3a3e']]) {
      const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, a); l.addColorStop(0.75, b); g.fillStyle = l; g.fillRect(x0, 0, 256, 256); if (!x0) { g.fillStyle = '#fff0b8'; g.beginPath(); g.arc(150, 118, 52, 0, 7); g.fill(); }
      for (const [col, y, h] of [[c, 150, 40], [d, 186, 34]]) { g.fillStyle = col; let x = x0; while (x < x0 + 256) { const w = Math.min(r.range(14, 38), x0 + 256 - x), t = y - r() * h; g.fillRect(x, t, w, 256); x += w; } }
    }
  });
}

/** 海报图集：4 列 × 2 行。cell(i) 给出 uv 矩形；宽高比 0.72 */
export const POSTERS = 8;
export function posterTex() {
  const W = 1024, H = 712, cw = 256, ch = 356;
  return textTex(W, H, (g) => {
    const cell = (i, bg, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * cw, Math.floor(i / 4) * ch, cw, ch); g.clip(); g.translate((i % 4) * cw, Math.floor(i / 4) * ch); g.fillStyle = bg; g.fillRect(0, 0, cw, ch); fn(); g.strokeStyle = 'rgba(60,30,20,.35)'; g.lineWidth = 5; g.strokeRect(0, 0, cw, ch); g.restore(); };
    cell(0, RED, () => { rays(g, 128, 190, 300, 14, ORANGE); g.fillStyle = GOLD; g.beginPath(); g.arc(128, 186, 78, 0, 7); g.fill(); foxFace(g, 128, 190, 1.35); g.fillStyle = INK; g.fillRect(0, 288, cw, 68); fitText(g, L('金库大劫案', 'THE BIG HAUL'), 128, 316, 220, 44, { color: GOLD }); fitText(g, L('今夜上映', 'TONIGHT ONLY'), 128, 343, 120, 17, { color: CREAM }); fitText(g, L('黄 猫 领 衔', 'STARRING THE CAT'), 128, 30, 200, 26, { color: CREAM }); });
    cell(1, '#e9d3a0', () => { fitText(g, L('通 缉', 'WANTED'), 128, 48, 210, 66, { color: '#7a2a1c' }); g.fillStyle = '#c9a86c'; g.fillRect(38, 92, 180, 160); foxFace(g, 128, 172, 1.35, '#8a4a30', '#e9d3a0'); fitText(g, L('死活不论（最好活的）', 'DEAD OR ALIVE (ALIVE PLEASE)'), 128, 278, 210, 20, { color: '#7a2a1c' }); fitText(g, '$ 5,000', 128, 316, 200, 50, { color: '#7a2a1c', font: '"Barlow Condensed",Arial', weight: 700 }); });
    cell(2, '#cfe0cf', () => { g.strokeStyle = '#fff'; g.lineWidth = 9; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-10, 40 + i * 58); g.lineTo(270, 20 + i * 62); g.moveTo(20 + i * 48, -10); g.lineTo(8 + i * 54, 370); g.stroke(); } g.strokeStyle = '#7fb4b8'; g.lineWidth = 26; g.beginPath(); g.moveTo(-10, 250); g.bezierCurveTo(90, 210, 150, 320, 270, 230); g.stroke(); g.strokeStyle = RED; g.lineWidth = 6; g.setLineDash([14, 9]); g.beginPath(); g.moveTo(40, 320); g.lineTo(90, 200); g.lineTo(170, 170); g.lineTo(214, 60); g.stroke(); g.setLineDash([]); for (const [x, y] of [[90, 200], [170, 170], [214, 60]]) { g.fillStyle = RED; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); } });
    cell(3, TEAL, () => { g.fillStyle = CREAM; g.fillRect(14, 14, cw - 28, ch - 28); g.fillStyle = TEAL; g.fillRect(24, 24, cw - 48, 96); fitText(g, L('安全第一', 'SAFETY FIRST'), 128, 74, 190, 52, { color: GOLD }); g.fillStyle = GOLD; g.beginPath(); g.arc(128, 205, 60, Math.PI, 0); g.fill(); g.fillRect(56, 203, 144, 16); fitText(g, L('搬东西 用腿发力', 'Lift with your legs'), 128, 262, 190, 27); fitText(g, L('跑路 也一样', 'Run with them too'), 128, 300, 190, 27, { color: RED }); });
    cell(4, CREAM, () => { g.fillStyle = RED; g.fillRect(0, 0, cw, 84); fitText(g, L('十二月', 'DECEMBER'), 128, 46, 200, 50, { color: CREAM }); for (let i = 0; i < 31; i++) { const x = 30 + (i % 7) * 33, y = 118 + Math.floor(i / 7) * 44; if (i === 24) { g.strokeStyle = RED; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 18, 0, 7); g.stroke(); } if (i < 20) { g.strokeStyle = 'rgba(239,74,42,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 10, y - 10); g.lineTo(x + 10, y + 10); g.stroke(); } fitText(g, String(i + 1), x, y, 28, 22, { font: '"Barlow Condensed",Arial', weight: 700 }); } });
    cell(5, WINE, () => { for (let i = 0; i < 5; i++) { g.fillStyle = [ORANGE, GOLD, RED, CREAM, TEAL][i]; g.beginPath(); g.arc(128, 330, 210 - i * 34, 0, 7); g.fill(); } fitText(g, L('放克之夜', 'FUNK NIGHT'), 128, 56, 220, 58, { color: GOLD }); fitText(g, L('周五  地下室  不见不散', 'Friday  Basement  Be there'), 128, 100, 220, 21, { color: CREAM }); g.fillStyle = INK; g.beginPath(); g.arc(128, 250, 46, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(128, 250, 17, 0, 7); g.fill(); });
    cell(6, GOLD, () => { g.fillStyle = CREAM; g.beginPath(); g.arc(128, 150, 100, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.roundRect(44, 116, 168, 62, 14); g.fill(); g.fillStyle = CREAM; g.fillRect(44, 116, 168, 24); g.fillStyle = '#8fcac4'; g.beginPath(); g.roundRect(154, 122, 48, 26, 5); g.fill(); g.fillStyle = INK; for (const x of [82, 176]) { g.beginPath(); g.arc(x, 180, 18, 0, 7); g.fill(); } fitText(g, L('快搬', 'QUICK MOVERS'), 128, 268, 200, 70, { color: RED }); fitText(g, L('一个电话 连夜搬空', 'One call. Gone by dawn'), 128, 322, 220, 25); });
    cell(7, '#24485a', () => { g.fillStyle = CREAM; for (let i = 0; i < 3; i++) g.fillRect(20, 40 + i * 100, 216, 82); g.fillStyle = '#24485a'; for (let i = 0; i < 3; i++) { fitText(g, [L('上路', 'UP'), L('左路', 'LEFT'), L('右路', 'RIGHT')][i], 62, 82 + i * 100, 70, 30); g.strokeStyle = [RED, TEAL, ORANGE][i]; g.lineWidth = 7; g.beginPath(); g.moveTo(110, 100 + i * 100); g.lineTo(150, 62 + i * 100); g.lineTo(190, 98 + i * 100); g.lineTo(222, 66 + i * 100); g.stroke(); } });
  });
}
/** 第 i 张海报在图集里的 uv：[u0, v0, u1, v1] */
export const posterUV = (i) => { const c = i % 4, r = Math.floor(i / 4); return [c / 4, 1 - (r + 1) / 2, (c + 1) / 4, 1 - r / 2]; };

/** 作战桌上的蓝图：金库平面、路线、铅笔标注 */
export function planTex() {
  return textTex(768, 512, (g, w, h) => {
    g.fillStyle = '#2b6a72'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(214,240,232,.22)'; g.lineWidth = 1.5; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#e4f6ec'; g.lineWidth = 5; g.strokeRect(96, 64, 544, 360); g.beginPath(); g.moveTo(96, 256); g.lineTo(290, 256); g.moveTo(290, 64); g.lineTo(290, 192); g.moveTo(448, 64); g.lineTo(448, 330); g.lineTo(640, 330); g.stroke(); g.lineWidth = 3.5; g.beginPath(); g.arc(545, 190, 58, 0, 7); g.stroke(); g.beginPath(); g.arc(545, 190, 22, 0, 7); g.moveTo(545, 132); g.lineTo(545, 248); g.moveTo(487, 190); g.lineTo(603, 190); g.stroke();
    fitText(g, L('金库', 'VAULT'), 545, 280, 120, 34, { color: '#e4f6ec' }); fitText(g, L('后门', 'BACK DOOR'), 160, 460, 120, 34, { color: '#ffd98a' }); g.strokeStyle = '#ff7a4a'; g.lineWidth = 7; g.setLineDash([18, 12]); g.beginPath(); g.moveTo(170, 432); g.lineTo(200, 330); g.lineTo(380, 310); g.lineTo(400, 180); g.lineTo(480, 186); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(545, 190, 82, 0, 7); g.stroke(); fitText(g, L('80 秒！', '80 SEC!'), 200, 130, 150, 44, { color: '#ffb08a' });
  });
}
/** 圆地毯：同心花纹 + 流苏感的边 */
export function rugTex() {
  return canvasTex(512, 512, (g) => {
    const C = [[252, '#7a2a24'], [240, '#e8c98c'], [230, '#a8331f'], [196, '#e8792c'], [184, '#2a5a58'], [146, '#e9b14a'], [134, '#a8331f'], [92, '#e8792c'], [78, '#f0d29a'], [66, '#2a5a58'], [34, '#e9b14a']];
    for (const [r, c] of C) { g.fillStyle = c; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); } g.save(); g.translate(256, 256);
    for (let i = 0; i < 24; i++) { g.rotate(6.2832 / 24); blob(g, [[-9, 150], [0, 180], [9, 150], [0, 136]], i % 2 ? '#e8c98c' : '#a8331f'); blob(g, [[-7, 200], [0, 226], [7, 200]], '#e8c98c'); } for (let i = 0; i < 12; i++) { g.rotate(6.2832 / 12); blob(g, [[-8, 72], [0, 130], [8, 72]], '#7a2a24'); } g.restore();
    g.globalAlpha = 0.16; for (let i = 0; i < 512; i += 4) { g.fillStyle = i % 8 ? '#000' : '#fff'; g.fillRect(0, i, 512, 2); } g.globalAlpha = 1;
  });
}
