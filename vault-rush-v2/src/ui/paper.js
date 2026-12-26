// 纸纹与钞票花纹：启动时用 canvas 画成几张小图，写进 :root 的 CSS 变量（见 style.css）。
// 用位图而不用 SVG 滤镜：滤镜每次重绘都要重算，位图只是一张贴图。
import { makeRng } from '../core/util.js';

const draw = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return `url(${c.toDataURL('image/png')})`; };

/** 纸：细颗粒 + 几根纤维，黑白都只有百分之几的透明度 */
function grain(g, w, h) {
  const r = makeRng(41), d = g.createImageData(w, h);
  for (let i = 0; i < d.data.length; i += 4) { const v = r(), dark = v < 0.62; d.data[i] = dark ? 92 : 255; d.data[i + 1] = dark ? 58 : 252; d.data[i + 2] = dark ? 26 : 240; d.data[i + 3] = dark ? r() ** 2 * 13 : r() ** 2 * 44; }
  g.putImageData(d, 0, 0);
  g.lineWidth = 0.7;
  for (let i = 0; i < 15; i++) {
    const x = r.range(6, w - 26), y = r.range(6, h - 14), a = r.range(-0.6, 0.6), l = r.range(5, 16);
    g.strokeStyle = r.chance(0.6) ? 'rgba(110,70,34,.055)' : 'rgba(255,255,255,.2)';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + r.range(-4, 4), x + l * Math.cos(a), y + l * Math.sin(a) * 0.5); g.stroke();
  }
}
/** 扭索纹横带：若干条相位错开的正弦线，首尾相接可平铺 */
const wave = (rgb, a) => (g, w, h) => {
  g.lineWidth = 1.3;
  for (let k = 0; k < 9; k++) {
    g.strokeStyle = `rgba(${rgb},${a})`; g.beginPath();
    for (let x = 0; x <= w; x += 3) {
      const t = (x / w) * Math.PI * 2, y = h / 2 + Math.sin(t * 2 + (k / 9) * Math.PI) * h * 0.4 * Math.cos(t + (k / 9) * Math.PI * 2);
      g[x ? 'lineTo' : 'moveTo'](x, y);
    }
    g.stroke();
  }
};
/** 扭索纹团花：内外两圈振幅不同的玫瑰线 */
const rose = (rgb, a) => (g, w) => {
  g.translate(w / 2, w / 2); g.lineWidth = 1.2; g.strokeStyle = `rgba(${rgb},${a})`;
  const ring = (R, A, n, lines, turn) => {
    for (let k = 0; k < lines; k++) {
      g.beginPath();
      for (let i = 0; i <= 420; i++) { const t = (i / 420) * Math.PI * 2, r = R + Math.sin(t * n + (k / lines) * Math.PI * 2) * A * (0.7 + 0.3 * Math.cos(t * turn)); g[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); }
      g.stroke();
    }
  };
  ring(w * 0.38, w * 0.1, 18, 6, 6); ring(w * 0.22, w * 0.085, 12, 6, 4); ring(w * 0.09, w * 0.05, 8, 5, 2);
};

/** 橡皮章的磨损遮罩：大部分不透明，零星漏墨 */
function worn(g, w, h) {
  const r = makeRng(9); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 620; i++) { g.globalAlpha = r.range(0.15, 0.85); g.beginPath(); g.arc(r() * w, r() * h, r() ** 3 * 2.6 + 0.35, 0, 7); g.fill(); }
  g.globalAlpha = 0.34; for (let i = 0; i < 9; i++) { g.lineWidth = r.range(0.6, 2); g.beginPath(); g.moveTo(r() * w, -4); g.lineTo(r() * w, h + 4); g.stroke(); }
}

const root = document.documentElement.style;
try {
  root.setProperty('--grain', draw(236, 236, grain));
  root.setProperty('--worn', draw(220, 160, worn));
  root.setProperty('--wave', draw(480, 120, wave('214,236,218', 0.17))); root.setProperty('--wave-d', draw(480, 120, wave('92,58,26', 0.16)));
  root.setProperty('--rose', draw(420, 420, rose('214,236,218', 0.2))); root.setProperty('--rose-d', draw(420, 420, rose('112,72,30', 0.2)));
} catch { /* 画布不可用就没有花纹，界面照常 */ }
