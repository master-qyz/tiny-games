// 自绘标题字「金库快搬」/ VAULT RUSH：不依赖字体文件。粗壮几何笔画，按四色套印的层次叠出来：
// 错开的青版 → 米色描边 → 墨线轮廓 → 贴着字面最暗、越往外越亮的朱红厚度 → 金色字面（上浅下深、网点、左上亮边）。
import { h } from '../core/util.js';
import { L, Z } from '../i18n.js';

// 每个字在 100x100 格内，[笔画路径, 笔画粗]
const GLYPH = {
  金: ['M7 45 50 9 93 45 M31 45H69 M17 64H83 M50 45V91 M27 72 33 84 M73 72 67 84 M5 92H95', 12],
  库: ['M54 2V16 M13 18H97 M17 18V58Q17 84 6 97 M33 37H92 M57 26 41 57H90 M28 77H98 M68 47V99', 11.5],
  快: ['M21 3V98 M6 25V47 M36 21V41 M48 24H85V53 M42 54H99 M67 4V54Q65 82 43 95 M69 60Q77 84 98 94', 12],
  搬: ['M1 27H31 M17 4V88Q17 95 7 93 M1 64 31 52 M52 2 47 14 M38 97Q42 82 42 60V17H63V88Q63 95 55 94 M34 54H70 M52.5 27V42 M52.5 65V80 M78 9V26Q78 38 70 42 M78 9H95V34H104 M72 54H98Q94 82 70 97 M76 66Q84 88 104 96', 9],
  V: ['M3 6 40 92 77 6', 20], A: ['M3 94 40 8 77 94 M17 66H63', 20], U: ['M10 4V60Q10 91 40 91 70 91 70 60V4', 20], L: ['M10 4V90H58', 20], T: ['M1 13H75 M38 13V96', 20],
  R: ['M10 96V13H42Q68 13 68 35 68 57 42 57H10 M40 57 70 96', 20], S: ['M66 25Q58 11 38 11 11 11 11 30 11 46 38 50 67 54 67 71 67 91 38 91 15 91 7 75', 20], H: ['M10 4V96 M70 4V96 M10 50H70', 20],
};
const WIDTH = { 金: 100, 库: 102, 快: 104, 搬: 108, V: 80, A: 80, U: 80, L: 54, T: 76, R: 76, S: 74, H: 80 }; // L 收窄是为了吃掉 L 和 T 之间的大缝
const mix = (a, b, t) => '#' + [0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
let uid = 0;

/** 两行标题：英文第二行短，往右挪 26、字距放到 15，和第一行居中对齐 */
export const titleLogo = (cls = '') => logo(...L([[Z('金库'), Z('快搬')], cls], [['VAULT', 'RUSH'], cls, { x: [0, 26], gap: [10, 15] }]));
/** rows: ['金库','快搬'] 或 ['金库快搬']。x、gap：每一行的起点和字距。返回带 <svg class="logo"> 的 div */
export function logo(rows, cls = '', { x: xs = [], gap: gaps = [] } = {}) {
  const rowH = 116, id = 'lg' + uid++, uses = [];
  let W = 0;
  rows.forEach((row, r) => {
    let x = xs[r] || 0; const gap = gaps[r] ?? 10;
    for (const c of row) { uses.push({ d: GLYPH[c][0], w: GLYPH[c][1], x, y: r * rowH }); x += WIDTH[c] + gap; }
    W = Math.max(W, x - gap);
  });
  const H = rows.length * rowH - 16, pad = 18, ex = 14, kx = 0.55; // ex: 挤出深度，kx: 向右偏的比例
  /** 把所有字用同一种笔描一遍；渐变用各字自己的坐标，所以每行都是上浅下深 */
  const layer = (stroke, extra = 0, dx = 0, dy = 0) => uses.map((u) => `<path d="${u.d}" transform="translate(${(u.x + dx).toFixed(2)} ${(u.y + dy).toFixed(2)})" stroke="${stroke}" stroke-width="${u.w + extra}"/>`).join('');
  const sweep = (color, extra) => [1, 0.75, 0.5, 0.25, 0].map((t) => layer(color, extra, ex * kx * t, ex * t)).join('');
  let side = '';
  for (let i = ex; i > 0; i -= 0.7) side += layer(mix('e8482a', '8e1a0b', (1 - i / ex) ** 1.6), 0.5, i * kx, i);
  const box = `x="${-pad}" y="${-pad}" width="${W + pad * 2}" height="${H + pad * 2}"`;
  const defs = `<defs>
    <linearGradient id="${id}f" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset="0" stop-color="#ffe27a"/><stop offset=".46" stop-color="#ffc53f"/><stop offset="1" stop-color="#f59a22"/></linearGradient>
    <linearGradient id="${id}m" gradientUnits="userSpaceOnUse" x1="0" y1="34" x2="0" y2="100"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
    <pattern id="${id}d" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><circle cx="1.7" cy="1.7" r="1.05" fill="#e2701a"/></pattern>
    <mask id="${id}a" maskUnits="userSpaceOnUse" ${box}>${layer('#fff', 1.6)}</mask><mask id="${id}b" maskUnits="userSpaceOnUse" ${box}>${layer(`url(#${id}m)`)}</mask></defs>`;
  return h('div.logo-wrap' + (cls ? '.' + cls : ''), {
    role: 'img', 'aria-label': L('金库快搬', 'Vault Rush'),
    html: `<svg class="logo" viewBox="${-pad} ${-pad} ${W + pad * 2 + ex * kx} ${H + pad * 2 + ex}" fill="none" stroke-linejoin="round" stroke-linecap="butt">${defs}
      <g stroke-linecap="round"><g opacity=".9">${layer('#2f9d92', 13, -6.5, -5)}</g>${sweep('#fff3d2', 17)}${sweep('#2a1512', 11)}</g>${side}
      ${layer('#c9600f', 1.6)}<g mask="url(#${id}a)">${layer('#fff7cf', 1.6, -1.3, -1.7)}${layer(`url(#${id}f)`, -1.2, 0.2, 0.3)}</g><rect ${box} fill="url(#${id}d)" mask="url(#${id}b)" opacity=".5"/></svg>`,
  });
}
