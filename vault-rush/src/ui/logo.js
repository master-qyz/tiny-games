// 自绘标题字「金库快搬」：不依赖字体文件，粗壮几何笔画 + 厚重挤出 + 70 年代内线。
import { h } from '../core/util.js';

// 每个字在 100x100 格内，[笔画路径, 笔画粗]
const GLYPH = {
  金: ['M7 45 50 9 93 45 M31 45H69 M17 64H83 M50 45V91 M27 72 33 84 M73 72 67 84 M5 92H95', 12],
  库: ['M54 2V16 M13 18H97 M17 18V58Q17 84 6 97 M33 37H92 M57 26 41 57H90 M28 77H98 M68 47V99', 11.500],
  快: ['M21 3V98 M6 25V47 M36 21V41 M48 24H85V53 M42 54H99 M67 4V54Q65 82 43 95 M69 60Q77 84 98 94', 12],
  搬: ['M1 27H31 M17 4V88Q17 95 7 93 M1 64 31 52 M52 2 47 14 M38 97Q42 82 42 60V17H63V88Q63 95 55 94 M34 54H70 M52.500 27V42 M52.500 65V80 M78 9V26Q78 38 70 42 M78 9H95V34H104 M72 54H98Q94 82 70 97 M76 66Q84 88 104 96', 9],
};
const WIDTH = { 金: 100, 库: 102, 快: 104, 搬: 108 };

/**
 * rows: ['金库','快搬'] 或 ['金库快搬']。返回 <svg class="logo">。
 * 配色走 CSS 变量：--lg-face --lg-side --lg-line --lg-in
 */
export function logo(rows, cls = '') {
  const gap = 10, rowH = 116;
  let W = 0, defs = '', uses = [];
  rows.forEach((row, r) => {
    let x = 0;
    for (const c of row) {
      uses.push({ d: GLYPH[c][0], w: GLYPH[c][1], x, y: r * rowH });
      x += WIDTH[c] + gap;
    }
    W = Math.max(W, x - gap);
  });
  const H = rows.length * rowH - 16, pad = 16, ex = 13; // ex: 挤出深度
  const layer = (color, extra, dx = 0, dy = 0) => uses.map((u) => `<path d="${u.d}" transform="translate(${u.x + dx} ${u.y + dy})" stroke="${color}" stroke-width="${u.w + extra}"/>`).join('');
  let side = '';
  for (let i = ex; i > 0; i -= 0.7) side += layer('var(--lg-side)', 0.5, i * 0.55, i);
  let line = '';
  for (const t of [1, 0.5, 0]) line += layer('var(--lg-line)', 11, ex * 0.55 * t, ex * t);
  const inner = uses.map((u) => `<path d="${u.d}" transform="translate(${u.x} ${u.y})" stroke="var(--lg-in)" stroke-width="${u.w > 10 ? 2.2 : 1.6}"/>`).join('');
  const el = h('div.logo-wrap' + (cls ? '.' + cls : ''), {
    role: 'img', 'aria-label': '金库快搬',
    html: `<svg class="logo" viewBox="${-pad} ${-pad} ${W + pad * 2 + ex * 0.55} ${H + pad * 2 + ex}" fill="none" stroke-linejoin="round" stroke-linecap="butt">${defs}<g stroke-linecap="round">${line}</g>${side}${layer('var(--lg-face)', 0)}${inner}</svg>`,
  });
  return el;
}
