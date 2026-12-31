// 名画：8 幅程序绘制的小画（构图坐标 256×192，实际画布 512×384）。每幅都要在俯视小尺寸下一眼能分辨，近看有笔触。
import { makeRng } from '../core/util.js';
import { texMat, canvasTex } from './materials.js';

const TAU = Math.PI * 2;
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const ell = (g, x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
const poly = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); };
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

const ART = [
  function wave(g, w, h) { // 巨浪与红日
    rect(g, 0, 0, w, h, '#f3dfb4'); disc(g, 190, 56, 27, '#ef4a2a');
    poly(g, [[96, 150], [140, 92], [184, 150]], '#8fb3b0'); poly(g, [[126, 110], [140, 92], [154, 110], [146, 107], [140, 114], [134, 106]], '#fff8e6');
    g.fillStyle = '#1f5f73'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 78); g.bezierCurveTo(28, 14, 110, 6, 132, 62); g.bezierCurveTo(112, 40, 82, 52, 78, 84); g.bezierCurveTo(76, 122, 130, 146, w, 128); g.lineTo(w, h); g.fill();
    g.strokeStyle = '#fff8e6'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(6 + i * 15, 98 + i * 12); g.bezierCurveTo(26 + i * 12, 46 + i * 7, 74 + i * 8, 36 + i * 7, 104 + i * 3, 50 + i * 4); g.stroke(); }
    for (let i = 0; i < 9; i++) disc(g, 76 + i * 7.5, 44 + Math.abs(i - 3) * 3.4 + (i % 2) * 6, 7 - (i % 3), '#fff8e6');
    g.lineWidth = 5; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(80 + i * 26, 146 + i * 14); g.quadraticCurveTo(150 + i * 10, 162 + i * 10, w, 144 + i * 15); g.stroke(); }
  },
  function bauhaus(g, w, h) { // 几何构成
    rect(g, 0, 0, w, h, '#f4e6c4'); rect(g, 0, 0, 96, h, '#ef4a2a'); disc(g, 96, 96, 62, '#2a1d1a'); g.save(); g.beginPath(); g.rect(96, 0, w, h); g.clip(); disc(g, 96, 96, 62, '#ffc23d'); g.restore();
    disc(g, 96, 96, 25, '#f4e6c4'); rect(g, 178, 22, 56, 56, '#1f6f6b'); poly(g, [[178, 170], [206, 100], [234, 170]], '#2a1d1a'); g.strokeStyle = '#2a1d1a'; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(16, 150 + i * 10); g.lineTo(66, 150 + i * 10); g.stroke(); }
    disc(g, 206, 50, 14, '#ef4a2a');
  },
  function starry(g, w, h) { // 星夜漩涡
    rect(g, 0, 0, w, h, '#22566f'); g.lineCap = 'round';
    const swirl = (cx, cy, R, c1, c2) => { for (let i = 9; i > 0; i--) { g.strokeStyle = i % 2 ? c1 : c2; g.lineWidth = R / 10 + 2; g.beginPath(); g.arc(cx, cy, (R * i) / 9, i * 0.8, i * 0.8 + 4.4); g.stroke(); } };
    for (let y = 8; y < 130; y += 11) { g.strokeStyle = y % 22 < 11 ? '#3f8a9c' : '#6fb5b0'; g.lineWidth = 4; g.beginPath(); for (let x = -10; x <= w; x += 12) g.lineTo(x, y + Math.sin(x * 0.045 + y * 0.12) * 7); g.stroke(); }
    swirl(118, 66, 38, '#e8f1cf', '#4f9ab0'); swirl(60, 38, 18, '#ffe08a', '#8fc9b8'); swirl(178, 34, 15, '#ffe08a', '#8fc9b8'); disc(g, 224, 42, 24, '#ffe9a0'); disc(g, 224, 42, 16, '#ffc23d'); disc(g, 232, 38, 12, '#ffe9a0');
    poly(g, [[0, 150], [60, 128], [120, 146], [190, 122], [w, 142], [w, h], [0, h]], '#1a3f55'); poly(g, [[30, h], [36, 90], [46, 34], [56, 92], [64, h]], '#12302e');
    for (let i = 0; i < 7; i++) { rect(g, 86 + i * 22, 152 + (i % 3) * 5, 15, 18, '#c97a4a'); rect(g, 91 + i * 22, 158 + (i % 3) * 5, 5, 6, '#ffe08a'); } poly(g, [[146, 160], [152, 112], [158, 160]], '#c97a4a');
  },
  function sunflowers(g, w, h) {
    rect(g, 0, 0, w, h, '#8fc4b4'); rect(g, 0, 140, w, 52, '#e2a23c'); rect(g, 0, 138, w, 4, '#b97a08');
    g.strokeStyle = '#4f7a3a'; g.lineWidth = 6; const F = [[128, 48, 26], [78, 66, 23], [180, 62, 24], [104, 96, 20], [158, 98, 21], [52, 104, 16], [208, 106, 16]];
    for (const [x, y] of F) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(128 + (x - 128) * 0.4, 110, 128, 146); g.stroke(); }
    g.fillStyle = '#c2553a'; g.beginPath(); g.moveTo(96, 122); g.lineTo(160, 122); g.bezierCurveTo(174, 150, 164, 178, 150, 178); g.lineTo(106, 178); g.bezierCurveTo(92, 178, 82, 150, 96, 122); g.fill(); rect(g, 92, 140, 72, 8, '#fff3d8');
    for (const [x, y, r] of F) { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ell(g, x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.46, r * 0.2, i % 2 ? '#ffc23d' : '#f29a1f', a); } disc(g, x, y, r * 0.46, '#7a3f1e'); disc(g, x - 2, y - 2, r * 0.24, '#a8602c'); }
  },
  function pearl(g, w, h) { // 戴珍珠耳环的狐狸小姐
    rect(g, 0, 0, w, h, '#24383a'); ell(g, 128, 206, 86, 62, '#b9762c'); ell(g, 128, 160, 34, 24, '#fff3d8');
    poly(g, [[78, 66], [70, 8], [116, 40]], '#e0723c'); poly(g, [[178, 66], [186, 8], [140, 40]], '#e0723c'); ell(g, 128, 88, 56, 52, '#e88a4c'); ell(g, 128, 108, 38, 32, '#fff3d8');
    g.fillStyle = '#3f8fb0'; g.beginPath(); g.moveTo(74, 72); g.bezierCurveTo(90, 18, 170, 18, 182, 72); g.bezierCurveTo(150, 50, 108, 50, 74, 72); g.fill(); poly(g, [[176, 60], [214, 96], [204, 158], [182, 88]], '#ffc23d');
    ell(g, 106, 88, 8, 10, '#2a1d1a'); ell(g, 150, 88, 8, 10, '#2a1d1a'); disc(g, 109, 84, 3, '#fff'); disc(g, 153, 84, 3, '#fff'); ell(g, 128, 108, 9, 6, '#2a1d1a'); g.strokeStyle = '#c2553a'; g.lineWidth = 4; g.beginPath(); g.arc(128, 114, 12, 0.3, 2.8); g.stroke();
    disc(g, 182, 116, 11, '#f4efe2'); disc(g, 178, 112, 4, '#fff');
  },
  function mondrian(g, w, h) {
    rect(g, 0, 0, w, h, '#fbf1da'); rect(g, 0, 0, 104, 98, '#e23d28'); rect(g, 200, 118, 56, 74, '#f7b92e'); rect(g, 0, 146, 48, 46, '#1f5f8a'); rect(g, 152, 0, 48, 34, '#1f5f8a'); g.fillStyle = '#231a1c';
    for (const [x, y, a, b] of [[104, 0, 11, h], [0, 98, w, 11], [200, 0, 10, h], [48, 98, 9, 94], [0, 146, 48, 9], [104, 34, 152, 9], [115, 146, 85, 9]]) g.fillRect(x, y, a, b);
  },
  function shanshui(g, w, h, r) { // 远山
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6e6c0'); gr.addColorStop(1, '#e9cf9a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); disc(g, 196, 44, 20, '#ef6a3a');
    [['#a9c4b0', 66, 40], ['#6fa08f', 96, 34], ['#3f7468', 126, 28], ['#1f4a46', 156, 18]].forEach(([c, y, a], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y - Math.abs(Math.sin(x * 0.021 + k * 2.1)) * a - Math.abs(Math.sin(x * 0.053 + k)) * a * 0.4); g.lineTo(w, h); g.fill(); });
    for (let i = 0; i < 6; i++) { const x = 26 + i * 9; poly(g, [[x, 160], [x + 7, 136 - (i % 3) * 7], [x + 14, 160]], '#12302e'); } g.fillStyle = '#7a4a2a'; g.beginPath(); g.moveTo(134, 172); g.quadraticCurveTo(156, 184, 180, 170); g.lineTo(172, 180); g.lineTo(142, 180); g.fill(); g.fillStyle = '#c23c24'; g.fillRect(226, 150, 18, 30); g.fillStyle = '#fff3d8'; g.fillRect(230, 155, 10, 3); g.fillRect(230, 163, 10, 3); g.fillRect(234, 155, 3, 20);
  },
  function duke(g, w, h) { // 猫公爵肖像
    rect(g, 0, 0, w, h, '#7a2f38'); for (let i = 0; i < 7; i++) rect(g, i * 40, 0, 18, h, '#86384040'); ell(g, 128, 210, 92, 74, '#2f4f6b'); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) disc(g, 128 + s * (34 + i * 17), 156 + i * 9, 11, '#ffc23d');
    for (let i = 0; i < 9; i++) ell(g, 84 + i * 11, 142 + Math.sin((i / 8) * Math.PI) * 12, 10, 15, i % 2 ? '#fff8e6' : '#efe0c0');
    poly(g, [[80, 66], [76, 14], [116, 42]], '#6f6a68'); poly(g, [[176, 66], [180, 14], [140, 42]], '#6f6a68'); poly(g, [[86, 54], [84, 28], [104, 42]], '#f0a89a'); poly(g, [[170, 54], [172, 28], [152, 42]], '#f0a89a'); ell(g, 128, 86, 58, 50, '#8a8582'); for (const x of [112, 128, 144]) rect(g, x - 4, 38, 8, 20, '#5f5a5a');
    ell(g, 128, 108, 30, 22, '#fff3d8'); for (const x of [102, 154]) { ell(g, x, 82, 14, 12, '#ffd34d'); ell(g, x, 82, 4, 11, '#2a1d1a'); } poly(g, [[119, 98], [137, 98], [128, 108]], '#e0725a'); g.strokeStyle = '#2a1d1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 108); g.lineTo(128, 114); g.stroke(); g.beginPath(); g.arc(118, 113, 10, 0, 2.6); g.stroke(); g.beginPath(); g.arc(138, 113, 10, 0.5, 3.1); g.stroke();
    g.strokeStyle = '#fff8e6'; g.lineWidth = 2; for (const s of [-1, 1]) for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(128 + s * 32, 106 + i * 5); g.lineTo(128 + s * 72, 100 + i * 12); g.stroke(); }
  },
];
export const ART_COUNT = ART.length;
/**
 * 油画笔触：从底稿取色，顺着图像的走向一笔笔重涂。n 笔数，len 笔长，wid 笔宽，dev 颜色偏差
 */
function paintOver(g, W, H, r, { n = 5200, len = 15, wid = 4.2, dev = 13, keep = 0 } = {}) {
  const S = g.getImageData(0, 0, W, H).data, lum = (x, y) => { const i = ((Math.min(H - 1, Math.max(0, y | 0)) * W) + Math.min(W - 1, Math.max(0, x | 0))) * 4; return S[i] * 0.4 + S[i + 1] * 0.5 + S[i + 2] * 0.1; }; g.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const x = r() * W, y = r() * H, i = ((y | 0) * W + (x | 0)) * 4, gx = lum(x + 4, y) - lum(x - 4, y), gy = lum(x, y + 4) - lum(x, y - 4), e = Math.hypot(gx, gy);
    const a = e > 14 ? Math.atan2(gx, -gy) : 0.5 + Math.sin(x * 0.012 + y * 0.017) * 0.9, l = len * (e > 40 ? 0.35 : e > 14 ? 0.7 : 1) * (0.6 + r() * 0.8), w = wid * (e > 40 ? 0.5 : 1) * (0.6 + r() * 0.8); if (e > 70 && r() < keep) continue;
    const d = (r() - 0.5) * 2 * dev, c = Math.cos(a) * l * 0.5, s = Math.sin(a) * l * 0.5, L0 = lum(x, y), m = l * 0.5 + w; if (keep && (Math.abs(lum(x - Math.cos(a) * m, y - Math.sin(a) * m) - L0) > 16 || Math.abs(lum(x + Math.cos(a) * m, y + Math.sin(a) * m) - L0) > 16 || Math.abs(lum(x - Math.sin(a) * w, y + Math.cos(a) * w) - L0) > 16 || Math.abs(lum(x + Math.sin(a) * w, y - Math.cos(a) * w) - L0) > 16)) continue; // 不越过硬边
    g.strokeStyle = `rgba(${(S[i] + d) | 0},${(S[i + 1] + d) | 0},${(S[i + 2] + d * 0.8) | 0},.82)`; g.lineWidth = w; g.beginPath(); g.moveTo(x - c, y - s); g.quadraticCurveTo(x + s * 0.12, y - c * 0.12, x + c, y + s); g.stroke();
    if (k % 5 === 0) { g.strokeStyle = d > 0 ? 'rgba(255,248,225,.20)' : 'rgba(40,22,16,.16)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x - c + s * 0.12, y - s - c * 0.12); g.lineTo(x + c + s * 0.12, y + s - c * 0.12); g.stroke(); } // 笔毛留下的脊
  }
}
const FLAT = { n: 2600, len: 26, wid: 5, dev: 5, keep: 1 }, STYLE = { 0: { n: 5200, dev: 9, keep: 1 }, 1: FLAT, 5: FLAT, 2: { n: 6500, len: 20, wid: 4.6, dev: 18 }, 6: { n: 2600, len: 24, wid: 5, dev: 6, keep: 0.8 }, 4: { n: 5600, len: 12, wid: 3.6, dev: 9, keep: 0.7 }, 7: { n: 5600, len: 12, wid: 3.6, dev: 9, keep: 0.7 } };
// 这趟可能先在展柜里画，再挂到车上。回街才放掉显存，留着画布，下次不必再画几千笔。
const shown = new Set();
export function releaseArt() { for (const t of shown) t.dispose(); shown.clear(); }
/** seed → 画布材质（共享、缓存） */
export function artMat(seed = 0) {
  const i = ((Math.floor(seed) % ART.length) + ART.length) % ART.length;
  const m = texMat('art' + i, () => canvasTex(512, 384, (g, w, h) => {
    const r = makeRng(77 + i); g.save(); g.scale(w / 256, h / 192); ART[i](g, 256, 192, makeRng(i + 5)); g.restore(); paintOver(g, w, h, r, STYLE[i]);
    // 布纹 + 上了年头的清漆：四周发暖发暗，左上受光
    g.fillStyle = 'rgba(42,29,26,.045)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(255,248,230,.05)'; for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
    const v = g.createRadialGradient(w * 0.46, h * 0.44, h * 0.4, w / 2, h / 2, w * 0.68); v.addColorStop(0, 'rgba(255,226,160,.05)'); v.addColorStop(1, 'rgba(58,26,8,.42)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40,18,8,.5)'; g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 5, h); // 画框投在画布上的影子
  }), { rough: 0.5 });
  shown.add(m.map); return m;
}
