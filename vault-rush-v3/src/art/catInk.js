// 金猫这一家子的图集：招牌字、纸箱上的印刷和马克笔画、金币的花纹。颜色一张、起伏一张（半尺寸，刻字和瓦楞在光底下真的有深浅）。
// 只在第一次有猫出场时画；网络字体晚到了会自动重画一遍。格子的位置在加载时就排好，不碰页面，node 里也能查
import * as THREE from 'three';
import { FONT, fontsFor } from '../core/fonts.js';
import { fitText, normalTex } from './materials.js';
import { makeRng } from '../core/util.js';
import { L } from '../i18n.js';

const PI = Math.PI, BRN = '#2a1a16', KR = '#dcb077', HM = '#808080'; // HM：起伏图里“平的”
/** 手画的一笔：照着点走，粗细和路线都有点抖 */
function pen(g, pts, w, c, r, wob = 0.5) {
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c; const n = pts.length - 1, C = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), m = Math.max(6, n * 7); let p = null;
  for (let i = 0; i <= m; i++) { const q = n ? C.getPoint(i / m) : { x: pts[0][0], y: pts[0][1] }, x = q.x + (r() - 0.5) * w * wob * 0.35, y = q.y + (r() - 0.5) * w * wob * 0.35; if (p) { g.lineWidth = w * (0.88 + r() * 0.24); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(x, y); g.stroke(); } p = [x, y]; }
}
const arc = (x, y, a, b, t0 = 0, t1 = PI * 2, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / n; return [x + Math.cos(t) * a, y + Math.sin(t) * b]; });
/** 蜡笔来回涂：在椭圆里画斜线 */
function crayon(g, x, y, a, b, c, w, r) { g.save(); g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.clip(); g.globalAlpha = 0.8; for (let i = -a - b; i < a + b; i += w * 0.82) pen(g, [[x + i - b, y + b], [x + i + b, y - b]], w * 0.8, c, r, 1.4); g.restore(); }
/** 纸箱的底：牛皮纸、纤维、压痕、边上磨白、底下一圈潮印子 */
function kraft(g, w, h, r, { wet = 0.12, seam = true } = {}) {
  g.fillStyle = KR; g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 260; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(255,228,178,.2)' : 'rgba(110,62,26,.17)'; g.lineWidth = 0.7 + r(); const x = r() * w, y = r() * h, a = r() * PI; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 3); g.stroke(); }
  for (let y = 5; y < h; y += 9) { g.fillStyle = 'rgba(120,68,28,.055)'; g.fillRect(0, y, w, 3); } // 底下的瓦楞隐约透出来
  const q = g.createLinearGradient(0, h * (1 - wet * 1.6), 0, h); q.addColorStop(0, 'rgba(96,52,24,0)'); q.addColorStop(0.75, 'rgba(96,52,24,.30)'); q.addColorStop(0.8, 'rgba(96,52,24,.12)'); q.addColorStop(1, 'rgba(84,44,22,.34)'); g.fillStyle = q; g.fillRect(0, h * (1 - wet * 1.6), w, h);
  for (const [x, y, a, b, c] of [[0, 0, w, 0, 1], [0, h, w, h, 1], [0, 0, 0, h, 0], [w, 0, w, h, 0]]) for (let i = 0; i < 26; i++) { const t = r(), l = 0.03 + r() * 0.09; g.strokeStyle = r() < 0.62 ? 'rgba(255,226,176,.55)' : 'rgba(92,50,22,.4)'; g.lineWidth = 2 + r() * 5; g.beginPath(); g.moveTo(x + (a - x) * t, y + (b - y) * t); g.lineTo(x + (a - x) * (t + l), y + (b - y) * (t + l)); g.stroke(); void c; }
  for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(98,54,24,.28)'; g.lineWidth = 1.4; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * w * 0.6, y + (r() - 0.5) * h * 0.5); g.stroke(); } void seam;
}
/** 纸箱的起伏：瓦楞一道道，几条折痕 */
function flutes(g, w, h, r, k = 0.72) { g.fillStyle = HM; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 9) { const q = g.createLinearGradient(0, y, 0, y + 9); q.addColorStop(0, `rgba(0,0,0,${0.055 * k})`); q.addColorStop(0.5, `rgba(255,255,255,${0.055 * k})`); q.addColorStop(1, `rgba(0,0,0,${0.055 * k})`); g.fillStyle = q; g.fillRect(0, y, w, 9); } for (let i = 0; i < 4; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.22)'; g.lineWidth = 3 + r() * 5; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * w * 0.7, y + (r() - 0.5) * h * 0.6); g.stroke(); } }
/** 透明胶带：偏黄、有点反光、两头撕得毛毛糙糙 */
function tape(g, x, y, w, h, a, r, c = 'rgba(246,220,160,.62)') { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); const n = 6; for (let i = 0; i <= n; i++) g.lineTo(-w / 2 + (i & 1 ? 0 : h * 0.09), -h / 2 + (h * i) / n); for (let i = n; i >= 0; i--) g.lineTo(w / 2 - (i & 1 ? 0 : h * 0.09), -h / 2 + (h * i) / n); g.fill(); g.fillStyle = 'rgba(255,250,226,.4)'; g.fillRect(-w / 2, -h * 0.36, w, h * 0.12); g.fillStyle = 'rgba(150,96,40,.22)'; g.fillRect(-w / 2, h * 0.4, w, h * 0.09); g.restore(); void r; }
/** 印在箱子上的字：单色油墨，有点缺墨 */
function stampText(g, s, x, y, W, size, c, r, font = FONT.display) { g.save(); g.globalAlpha = 0.84; fitText(g, s, x, y, W, size, { font, color: c }); g.globalAlpha = 0.5; g.fillStyle = KR; for (let i = 0; i < 40; i++) g.fillRect(x + (r() - 0.5) * W, y + (r() - 0.5) * size, 1 + r() * 5, 1 + r() * 2); g.restore(); }
const paw = (g, x, y, s, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y + s * 0.18, s * 0.42, s * 0.34, 0, 0, 7); g.fill(); for (const [a, b, q] of [[-0.46, -0.16, 0.15], [-0.17, -0.42, 0.17], [0.17, -0.42, 0.17], [0.46, -0.16, 0.15]]) { g.beginPath(); g.ellipse(x + a * s, y + b * s, q * s, q * s * 1.2, a * 0.5, 0, 7); g.fill(); } };
/** 沿着圆写一圈字 */
function around(g, s, x, y, R, size, c) { g.font = `400 ${size}px ${FONT.display}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; const T = [...s]; T.forEach((ch, i) => { const a = -PI / 2 + ((i + 0.5) / T.length) * PI * 2; g.save(); g.translate(x + Math.cos(a) * R, y + Math.sin(a) * R); g.rotate(a + PI / 2); g.fillText(ch, 0, 0); g.restore(); }); }

// “猫”和 CAT 的笔画，小孩写的：歪、大小不一
const MAO = [[[0.3, 0.06], [0.23, 0.2], [0.06, 0.31]], [[0.12, 0.09], [0.27, 0.27], [0.31, 0.56], [0.28, 0.9], [0.14, 0.82]], [[0.29, 0.42], [0.2, 0.58], [0.03, 0.72]], [[0.4, 0.25], [0.98, 0.2]], [[0.55, 0.09], [0.58, 0.38]], [[0.82, 0.06], [0.79, 0.35]], [[0.45, 0.47], [0.48, 0.94]], [[0.45, 0.47], [0.93, 0.43], [0.95, 0.91]], [[0.69, 0.46], [0.7, 0.89]], [[0.48, 0.68], [0.93, 0.65]], [[0.48, 0.92], [0.95, 0.9]]];
const CAT = [[[0.27, 0.27], [0.15, 0.2], [0.03, 0.4], [0.05, 0.66], [0.18, 0.78], [0.3, 0.68]], [[0.36, 0.8], [0.49, 0.16], [0.63, 0.82]], [[0.41, 0.58], [0.6, 0.55]], [[0.66, 0.24], [1, 0.19]], [[0.83, 0.22], [0.85, 0.83]]];
/** 刻字的牌子：底上一圈双线框、四角花，字是凹进去的。put(写字函数) */
function plate(g, w, h, hm, lines) {
  g.fillStyle = hm ? '#9c9c9c' : '#ffffff'; g.fillRect(0, 0, w, h); const ink = hm ? '#2c2c2c' : '#5f2c0a', b = h * 0.075; if (!hm) { const q = g.createRadialGradient(w / 2, h * 0.45, h * 0.2, w / 2, h / 2, w * 0.6); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(120,58,16,.42)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  g.strokeStyle = ink; g.lineWidth = h * 0.02; const R = (k, c) => { g.beginPath(); g.moveTo(k + c, k); g.lineTo(w - k - c, k); g.quadraticCurveTo(w - k - c, k + c, w - k, k + c); g.lineTo(w - k, h - k - c); g.quadraticCurveTo(w - k - c, h - k - c, w - k - c, h - k); g.lineTo(k + c, h - k); g.quadraticCurveTo(k + c, h - k - c, k, h - k - c); g.lineTo(k, k + c); g.quadraticCurveTo(k + c, k + c, k + c, k); g.stroke(); }; R(b, h * 0.13); g.lineWidth = h * 0.009; R(b * 1.5, h * 0.14);
  for (const [s, y, size, W = 0.8, f = FONT.display] of lines) { if (!hm) fitText(g, s, w / 2, h * y + h * 0.008, w * W, h * size, { font: f, color: 'rgba(255,238,190,.75)' }); fitText(g, s, w / 2, h * y, w * W, h * size, { font: f, color: ink }); }
}
/** 金币的一面：宽边、一圈珠子、一圈小字，中间交给 mid 画 */
function coin(g, w, hm, ring, mid) {
  const c = w / 2, ink = hm ? '#cfcfcf' : '#9c4a08'; g.fillStyle = hm ? '#5c5c5c' : '#ffe0a0'; g.fillRect(0, 0, w, w); g.strokeStyle = hm ? '#e0e0e0' : '#ffffff'; g.lineWidth = w * 0.055; g.beginPath(); g.arc(c, c, w * 0.468, 0, 7); g.stroke();
  for (let i = 0; i < 44; i++) { const a = (i / 44) * PI * 2; g.fillStyle = hm ? '#d8d8d8' : '#fff3cc'; g.beginPath(); g.arc(c + Math.cos(a) * w * 0.415, c + Math.sin(a) * w * 0.415, w * 0.0115, 0, 7); g.fill(); }
  around(g, ring, c, c, w * 0.353, w * 0.084, ink); g.strokeStyle = hm ? '#d8d8d8' : '#fff6da'; g.lineWidth = w * 0.014; g.beginPath(); g.arc(c, c, w * 0.297, 0, 7); g.stroke(); mid(c);
}

/** 每一格：[宽, 高, 画法(g, w, h, 是不是起伏图, 随机数)] */
const DRAW = {
  plain: [16, 16, (g, w, h, hm) => { g.fillStyle = hm ? HM : '#fff'; g.fillRect(-4, -4, w + 8, h + 8); }],
  // 铜铭牌本来的一面
  deed: [576, 260, (g, w, h, hm) => plate(g, w, h, hm, L([['此猫为老街公有', 0.36, 0.27], ['不得买卖', 0.655, 0.225, 0.6], ['老街全体街坊　立', 0.835, 0.085, 0.6]], [['THIS CAT BELONGS', 0.29, 0.2], ['TO OLD STREET.', 0.5, 0.2], ['NOT FOR SALE.', 0.72, 0.17, 0.7], ['SIGNED, EVERYBODY', 0.855, 0.07, 0.6]]))],
  // 银行反着钉上去以后露在外头的一面
  bank: [448, 202, (g, w, h, hm) => plate(g, w, h, hm, L([['吞金银行集团', 0.35, 0.26], ['馆藏 001 号', 0.62, 0.17, 0.6], ['请勿向它招手', 0.81, 0.1, 0.6]], [['GULP BANKING GROUP', 0.35, 0.22, 0.78], ['COLLECTION No. 001', 0.6, 0.15, 0.62], ['PLEASE DO NOT WAVE BACK', 0.8, 0.095, 0.62]]))],
  // 纸箱猫的脸：马克笔、蜡笔、一张创可贴
  face: [400, 290, (g, w, h, hm, r) => {
    if (hm) { flutes(g, w, h, r); tape(g, w * 0.5, h * 0.03, w * 0.34, h * 0.1, 0, r, '#969696'); return; } kraft(g, w, h, r, { wet: 0 }); const X = (x) => x * w, Y = (y) => y * h, u = h / 290;
    stampText(g, L('易 碎', 'FRAGILE'), X(0.5), Y(0.115), X(0.34), 30 * u, '#b4442c', r);
    for (const [x, a] of [[0.44, -3], [0.5, 0], [0.56, 3]]) pen(g, [[X(x), Y(0.2)], [X(x) - a * u, Y(0.31)]], 7 * u, BRN, r);
    for (const s of [-1, 1]) { const x = X(0.5 + s * 0.255), y = Y(0.5 + (s > 0 ? -0.012 : 0.012)), a = (s > 0 ? 35 : 38) * u, b = (s > 0 ? 45 : 41) * u; // 两只眼睛大小不一样，眉毛往中间挑，看着有点舍不得
      g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); g.fillStyle = BRN; g.beginPath(); g.ellipse(x - s * 5 * u, y + 5 * u, a * 0.66, b * 0.72, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - s * 5 * u - 8 * u, y - 9 * u, 9 * u, 11 * u, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - s * 5 * u + 9 * u, y + 17 * u, 4.5 * u, 5 * u, 0, 0, 7); g.fill();
      pen(g, arc(x, y, a, b), 6.5 * u, BRN, r); pen(g, [[x - s * 34 * u, y - 66 * u], [x, y - 62 * u], [x + s * 32 * u, y - 50 * u]], 7 * u, BRN, r); crayon(g, X(0.5 + s * 0.375), Y(0.735), 34 * u, 22 * u, '#ee7f6c', 8 * u, r); }
    crayon(g, X(0.5), Y(0.63), 15 * u, 11 * u, '#d8402c', 6 * u, r); pen(g, [[X(0.46), Y(0.605)], [X(0.54), Y(0.605)], [X(0.502), Y(0.665)], [X(0.46), Y(0.605)]], 5 * u, BRN, r); pen(g, [[X(0.502), Y(0.665)], [X(0.502), Y(0.73)]], 6 * u, BRN, r);
    pen(g, [[X(0.5), Y(0.73)], [X(0.47), Y(0.79)], [X(0.42), Y(0.79)], [X(0.385), Y(0.735)]], 6.5 * u, BRN, r); pen(g, [[X(0.504), Y(0.73)], [X(0.535), Y(0.79)], [X(0.585), Y(0.785)], [X(0.62), Y(0.725)]], 6.5 * u, BRN, r);
    tape(g, X(0.5), Y(0.03), X(0.34), Y(0.1), 0, r); g.save(); g.translate(X(0.145), Y(0.255)); g.rotate(-0.55); g.fillStyle = '#f0a884'; g.beginPath(); g.roundRect(-34 * u, -11 * u, 68 * u, 22 * u, 10 * u); g.fill(); g.fillStyle = '#ffe2cb'; g.fillRect(-11 * u, -11 * u, 22 * u, 22 * u); g.fillStyle = 'rgba(150,74,44,.6)'; for (const x of [-25, -19, 19, 25]) for (const y of [-4, 4]) g.fillRect(x * u, y * u, 2 * u, 2 * u); g.restore();
  }],
  // 胸口：黄蜡笔画的铃铛和大金币，里头歪歪扭扭一个“猫”
  chest: [372, 296, (g, w, h, hm, r) => {
    if (hm) { flutes(g, w, h, r); return; } kraft(g, w, h, r); const cx = w * 0.49, cy = h * 0.6, R = h * 0.335; crayon(g, cx, cy, R, R, '#ffcf3c', 12, r); pen(g, arc(cx, cy, R * 1.02, R, 0.2, 6.6, 24), 7, '#d9861a', r, 0.8); pen(g, arc(cx, cy, R * 0.86, R * 0.85, 1, 7.2, 24), 4, '#d9861a', r, 0.8);
    const S = L(MAO, CAT), W = L(R * 1.12, R * 1.42), Hh = L(R * 1.12, R * 1.1); for (const s of S) pen(g, s.map(([x, y]) => [cx - W / 2 + x * W, cy - Hh / 2 + y * Hh]), h * L(0.042, 0.05), BRN, r, 0.7);
    pen(g, [[w * 0.2, h * 0.055], [w * 0.36, h * 0.12], [w * 0.5, h * 0.135], [w * 0.64, h * 0.12], [w * 0.8, h * 0.05]], 9, '#d8402c', r, 0.8); crayon(g, cx, h * 0.19, 19, 19, '#ffc62e', 7, r); pen(g, arc(cx, h * 0.19, 20, 20), 5, '#a85c12', r); pen(g, [[cx - 18, h * 0.185], [cx + 18, h * 0.195]], 4, '#a85c12', r);
    g.save(); g.translate(w * 0.885, h * 0.86); g.rotate(-0.08); fitText(g, L('小豆做', 'by Bean'), 0, 0, w * 0.2, 21, { font: FONT.body, weight: 700, color: BRN }); g.restore(); // 小豆：贴猫的那个孩子
  }],
  // 搬家用的箱子：本来是要走的
  stay: [288, 300, (g, w, h, hm, r) => {
    if (hm) { flutes(g, w, h, r); return; } kraft(g, w, h, r); const c = '#2f6a74'; g.strokeStyle = c; g.globalAlpha = 0.8; g.lineWidth = 6; g.strokeRect(w * 0.1, h * 0.1, w * 0.8, h * 0.4); g.globalAlpha = 1; stampText(g, L('搬家专用', 'MOVING BOX'), w / 2, h * 0.24, w * 0.7, 58, c, r); stampText(g, L('厨房　小心轻放', 'KITCHEN · HANDLE WITH CARE'), w / 2, h * 0.41, w * 0.68, 24, c, r);
    pen(g, [[w * 0.07, h * 0.14], [w * 0.5, h * 0.3], [w * 0.95, h * 0.47]], 13, '#c8301e', r); pen(g, [[w * 0.93, h * 0.12], [w * 0.5, h * 0.31], [w * 0.06, h * 0.49]], 13, '#c8301e', r); g.save(); g.translate(w * 0.5, h * 0.68); g.rotate(-0.07); fitText(g, L('不搬了！', "WE'RE STAYING!"), 0, 0, w * 0.82, 66, { font: FONT.display, color: '#c8301e' }); g.restore();
  }],
  orange: [288, 300, (g, w, h, hm, r) => {
    if (hm) { flutes(g, w, h, r); return; } kraft(g, w, h, r); const c = '#c8641e'; g.globalAlpha = 0.85; g.fillStyle = c; g.beginPath(); g.arc(w / 2, h * 0.36, 58, 0, 7); g.fill(); g.fillStyle = '#4c7c3c'; g.beginPath(); g.ellipse(w / 2 + 30, h * 0.155, 30, 13, -0.5, 0, 7); g.fill(); g.strokeStyle = KR; g.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; g.beginPath(); g.moveTo(w / 2, h * 0.36); g.lineTo(w / 2 + Math.cos(a) * 50, h * 0.36 + Math.sin(a) * 50); g.stroke(); } g.globalAlpha = 1;
    stampText(g, L('甜　橙', 'SWEET ORANGES'), w / 2, h * 0.68, w * 0.8, 62, c, r); stampText(g, L('百宝杂货', 'ODDS & ENDS'), w / 2, h * 0.845, w * 0.6, 27, c, r); tape(g, w * 0.86, h * 0.2, 96, 34, 1.1, r);
  }],
  flour: [240, 212, (g, w, h, hm, r) => { if (hm) { flutes(g, w, h, r); return; } kraft(g, w, h, r, { wet: 0 }); const c = '#a83a2a'; stampText(g, L('面　粉', 'FLOUR'), w / 2, h * 0.4, w * 0.78, 74, c, r); stampText(g, '25 KG', w / 2, h * 0.68, w * 0.5, 38, c, r, FONT.num); g.strokeStyle = c; g.globalAlpha = 0.8; g.lineWidth = 5; for (const y of [0.17, 0.82]) { g.beginPath(); g.moveTo(w * 0.12, h * y); g.lineTo(w * 0.88, h * y); g.stroke(); } g.globalAlpha = 1; }],
  soap: [240, 212, (g, w, h, hm, r) => { if (hm) { flutes(g, w, h, r); return; } kraft(g, w, h, r, { wet: 0 }); const c = '#356a9a'; g.strokeStyle = c; g.globalAlpha = 0.75; g.lineWidth = 5; for (const [x, y, q] of [[0.2, 0.26, 20], [0.33, 0.17, 12], [0.8, 0.24, 24], [0.68, 0.14, 10], [0.86, 0.45, 9]]) { g.beginPath(); g.arc(w * x, h * y, q, 0, 7); g.stroke(); } g.globalAlpha = 1; stampText(g, L('洗衣粉', 'SOAP FLAKES'), w / 2, h * 0.53, w * 0.8, 62, c, r); stampText(g, L('越洗越白', 'GETS IT ALL OUT'), w / 2, h * 0.79, w * 0.62, 28, c, r); }],
  // 背面：箭头朝下，没人发现
  back: [264, 212, (g, w, h, hm, r) => { if (hm) { flutes(g, w, h, r); tape(g, w / 2, h / 2, w, 34, 0, r, '#969696'); return; } kraft(g, w, h, r); g.save(); g.translate(w / 2, h * 0.36); g.rotate(PI); stampText(g, L('此面朝上', 'THIS SIDE UP'), 0, 0, w * 0.6, 40, BRN, r); g.fillStyle = BRN; g.globalAlpha = 0.8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 104, -34); g.lineTo(s * 104 - 20, -4); g.lineTo(s * 104 - 8, -4); g.lineTo(s * 104 - 8, 32); g.lineTo(s * 104 + 8, 32); g.lineTo(s * 104 + 8, -4); g.lineTo(s * 104 + 20, -4); g.fill(); } g.restore(); tape(g, w / 2, h * 0.72, w, 34, 0, r); }],
  lid: [264, 212, (g, w, h, hm, r) => { if (hm) { flutes(g, w, h, r, 0.6); g.fillStyle = '#202020'; g.fillRect(0, h / 2 - 2, w, 4); tape(g, w / 2, h / 2, w, 40, 0, r, '#969696'); return; } kraft(g, w, h, r, { wet: 0 }); g.fillStyle = 'rgba(70,36,16,.75)'; g.fillRect(0, h / 2 - 1.5, w, 3); tape(g, w / 2, h / 2, w * 1.02, 42, 0.015, r); tape(g, w * 0.2, h * 0.52, 34, h * 0.7, 0.05, r); tape(g, w * 0.82, h * 0.48, 34, h * 0.66, -0.06, r); }],
  kraft: [128, 128, (g, w, h, hm, r) => (hm ? flutes(g, w, h, r) : kraft(g, w, h, r, { wet: 0 }))],
  flute: [128, 20, (g, w, h, hm) => { g.fillStyle = hm ? HM : '#e0b478'; g.fillRect(0, 0, w, h); g.strokeStyle = hm ? '#303030' : '#8a5426'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= w; x += 2) g.lineTo(x, h / 2 + Math.sin(x * 0.39) * h * 0.26); g.stroke(); }],
  coinA: [300, 300, (g, w, h, hm) => coin(g, w, hm, L('开市大吉·开市大吉·', 'GRAND OPENING · GOOD LUCK · '), (c) => { fitText(g, L('福', 'LUCK'), c, c + w * L(0.008, 0.004), w * 0.47, w * L(0.4, 0.21), { font: FONT.display, color: hm ? '#f0f0f0' : '#cf2f1a', stroke: hm ? '#a0a0a0' : '#fff0bf', sw: w * 0.022 }); })],
  coinB: [256, 256, (g, w, h, hm) => coin(g, w, hm, L('老街通用·老街通用·', 'ACCEPTED ON OLD STREET ONLY · '), (c) => paw(g, c, c, w * 0.44, hm ? '#ececec' : '#c96f16'))],
  // 琥珀眼珠：一圈圈虹膜、一条竖瞳
  iris: [192, 192, (g, w, h, hm, r) => {
    if (hm) { g.fillStyle = HM; g.fillRect(0, 0, w, h); return; } const c = w / 2, q = g.createRadialGradient(c, c * 1.12, w * 0.04, c, c, w * 0.5); q.addColorStop(0, '#fff29a'); q.addColorStop(0.36, '#ffd02a'); q.addColorStop(0.7, '#f7a200'); q.addColorStop(0.9, '#b85c00'); q.addColorStop(1, '#5a2600'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const a = (i / 90) * PI * 2 + r() * 0.05, a0 = 0.16 + r() * 0.08, a1 = 0.3 + r() * 0.15; g.strokeStyle = r() < 0.5 ? 'rgba(255,244,170,.38)' : 'rgba(150,58,6,.34)'; g.lineWidth = 1 + r() * 1.8; g.beginPath(); g.moveTo(c + Math.cos(a) * w * a0, c + Math.sin(a) * w * a0); g.lineTo(c + Math.cos(a) * w * a1, c + Math.sin(a) * w * a1); g.stroke(); }
    const slit = (a, b, c0) => { g.fillStyle = c0; g.beginPath(); g.moveTo(c, c - w * b); g.bezierCurveTo(c + w * a, c - w * b * 0.45, c + w * a, c + w * b * 0.45, c, c + w * b); g.bezierCurveTo(c - w * a, c + w * b * 0.45, c - w * a, c - w * b * 0.45, c, c - w * b); g.fill(); }; slit(0.22, 0.34, 'rgba(120,44,0,.6)'); slit(0.175, 0.31, '#170804'); // 瞳孔胖一点，看着亲
    g.fillStyle = '#fffbe6'; g.beginPath(); g.ellipse(c - w * 0.15, c - w * 0.18, w * 0.092, w * 0.07, -0.6, 0, 7); g.fill(); g.beginPath(); g.arc(c + w * 0.16, c + w * 0.2, w * 0.034, 0, 7); g.fill();
  }],
  // 金猫肚子底下，主角小时候拿粉笔画的一只小猫：缩成一团，睡着了
  doodle: [224, 150, (g, w, h, hm, r) => {
    g.fillStyle = hm ? HM : '#fff'; g.fillRect(0, 0, w, h); if (hm) return; const c = '#fff7e4', u = h / 150; g.fillStyle = '#e07a2c'; g.globalAlpha = 0.9; g.beginPath(); g.ellipse(w * 0.55, h * 0.62, 66 * u, 36 * u, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * 0.27, h * 0.56, 34 * u, 29 * u, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    pen(g, arc(w * 0.55, h * 0.62, 68 * u, 38 * u, -2.6, 2.9), 6 * u, c, r, 1); pen(g, [[w * 0.15, h * 0.42], [w * 0.13, h * 0.16], [w * 0.24, h * 0.32], [w * 0.33, h * 0.31], [w * 0.41, h * 0.15], [w * 0.41, h * 0.44], [w * 0.4, h * 0.68], [w * 0.27, h * 0.78], [w * 0.14, h * 0.68], [w * 0.15, h * 0.42]], 6 * u, c, r, 1); for (const x of [0.21, 0.34]) pen(g, arc(w * x, h * 0.52, 9 * u, 6 * u, 0.2, 2.9, 6), 5 * u, c, r); pen(g, arc(w * 0.275, h * 0.62, 5 * u, 4 * u, 0, PI, 5), 4 * u, c, r);
    pen(g, [[w * 0.85, h * 0.66], [w * 0.93, h * 0.84], [w * 0.7, h * 0.92], [w * 0.45, h * 0.9]], 8 * u, c, r, 1); for (const [x, y, s] of [[0.52, 0.2, 13], [0.62, 0.1, 10]]) pen(g, [[w * x, h * y], [w * x + s * u, h * y], [w * x, h * y + s * u], [w * x + s * u, h * y + s * u]], 4 * u, c, r);
  }],
  // 假金猫的底：一敲是空的
  gift: [304, 164, (g, w, h, hm) => { g.fillStyle = hm ? '#8c8c8c' : '#ffffff'; g.fillRect(0, 0, w, h); const c = hm ? '#303030' : '#7a3c10'; fitText(g, L('旅游纪念品', 'SOUVENIR'), w / 2, h * 0.38, w * 0.86, h * 0.36, { font: FONT.display, color: c }); fitText(g, L('仅供摆设　概不退换', 'FOR DISPLAY · NO REFUNDS'), w / 2, h * 0.74, w * 0.8, h * 0.17, { font: FONT.display, color: c }); }],
};

// 排格子：从高到低一行行摆，格子之间空 6 个点，缩小时不串色
export const ATLAS = { w: 1024, h: 0 }, CAT_CELL = {};
{
  let x = 6, y = 6, row = 0; const put = Object.entries(DRAW).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0]), rows = [];
  while (put.length) { let i = put.findIndex(([, c]) => x + c[0] + 6 <= ATLAS.w); if (i < 0) { x = 6; y += row + 6; row = 0; i = 0; } const [n, [w, h]] = put.splice(i, 1)[0]; CAT_CELL[n] = { x, y, w, h }; x += w + 6; row = Math.max(row, h); rows.push(n); }
  ATLAS.h = Math.ceil((y + row + 6) / 32) * 32; for (const n of rows) { const c = CAT_CELL[n], e = 1.5; c.a = (c.x + e) / ATLAS.w; c.b = (c.x + c.w - e) / ATLAS.w; c.t = 1 - (c.y + e) / ATLAS.h; c.d = 1 - (c.y + c.h - e) / ATLAS.h; c.u = (c.a + c.b) / 2; c.v = (c.t + c.d) / 2; }
}
/** 图集上用到的字，取字体用 */
const WORDS = L('此猫为老街公有不得买卖老街全体街坊立吞金银行集团馆藏号请勿向它招手易碎小豆做搬家专用厨房心轻放不搬了！甜橙百宝杂货面粉洗衣粉越白此面朝上开市大吉·通福旅游纪念品仅供摆设概退换', 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!·&’\'');
function paintAll(g, hm) {
  g.fillStyle = hm ? HM : '#ffffff'; g.fillRect(0, 0, ATLAS.w, ATLAS.h); let seed = 1;
  for (const [n, [w, h, draw]] of Object.entries(DRAW)) { const c = CAT_CELL[n]; g.save(); g.translate(c.x, c.y); g.beginPath(); g.rect(-2, -2, w + 4, h + 4); g.clip(); draw(g, w, h, hm, makeRng(seed++ * 97)); g.restore(); }
}
let made = null;
/** { map, normalMap }：第一次要的时候画 */
export function catAtlas() {
  if (made) return made; const c = document.createElement('canvas'); c.width = ATLAS.w; c.height = ATLAS.h; const g = c.getContext('2d'), map = new THREE.CanvasTexture(c), bumps = () => normalTex(ATLAS.w / 2, ATLAS.h / 2, (q) => { q.save(); q.scale(0.5, 0.5); paintAll(q, true); q.restore(); }, 3.2); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.userData.shared = true;
  paintAll(g, false); const normalMap = bumps(); normalMap.userData.shared = true; made = { map, normalMap };
  fontsFor([WORDS], 20000).then((ok) => { if (!ok) return; paintAll(g, false); map.needsUpdate = true; const t = bumps(); normalMap.image = t.image; normalMap.needsUpdate = true; t.dispose(); }).catch(() => {});
  return made;
}
