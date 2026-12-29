// 舱单上的内容：每条线索旁边的小图（指的是哪几只箱子，一眼看懂）、大牌子上那张画。右上角的面板（portHud.js）和牌子（portView.js）共用。没有默认导出，不会被当成插件。
import { L } from '../../../i18n.js';
import { CARGO, clueText } from '../../../data/special.js';
import { DISPLAY } from '../../../art/materials.js';
import { holds, weight } from '../../../game/portPuzzle.js';

export const TITLE = L('舱单', 'MANIFEST'), CLUE = L('线索', 'CLUES');
/** 要往牌子上写的字，进场前先取字体 */
export const WORDS = [TITLE, CLUE, L('「」在最左中间右一列靠街海那排不是单双号箱挨着和同边', '$'), ...Object.values(CARGO).map((c) => L(...c.name))];
/** 值钱的六样：舱单上带 $ 的 */
export const rich = (id) => CARGO[id].v > 1;

/**
 * 一条线索的小图，画在 30 × 20 的框里：[[x, y, w, h, 亮不亮], …]，亮不亮 = 2 是连着它们的横线。
 * 说一样货的：六格小地图，亮着的几格就是它可能在的箱子；说两样的：两个方块摆给你看（同排、同列、谁在左）。
 * 挨着、不挨着：当中那块（带色的）是一样，绿的是另一样能在的地方。挨着是个十字，上下左右都算，斜着不算；不挨着正好反过来
 */
export function glyph(c) {
  const at = (x, y, on = 1) => [x, y, 8, 8, on]; if (!c.y) return [0, 1, 2, 3, 4, 5].map((i) => { const a = Array(6).fill(''); a[i] = c.x; return at(1 + (i % 3) * 10, 1 + ((i / 3) | 0) * 10, holds({ k: c.k, x: c.x }, a) ? 1 : 0); });
  switch (c.k) {
    case 'near': case 'apart': return [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [5 + (i % 3) * 7, ((i / 3) | 0) * 7, 6, 6, i === 4 ? 2 : (i % 2 === 1) === (c.k === 'near') ? 1 : 0]);
    case 'sameRow': return [at(1, 6), at(21, 6), [9, 9, 12, 2, 2]];
    case 'sameCol': return [at(11, 0), at(11, 12), [14, 8, 2, 4, 2]];
    default: return [at(1, 6), at(21, 6, 0), [10, 9, 8, 2, 2], [15, 7, 2, 6, 2]]; // leftOf：左边那个是前一样
  }
}

/** 牌子上那张：左边六样货（几道杠 + 名字 + $），右边线索。found 里的划掉 */
export function drawBoard(g, w, h, { goods, clues, found }) {
  const F = (px, k = 400) => `${k} ${px}px ${DISPLAY}`, X = w * 0.54; g.fillStyle = '#1b4a3b'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 9; i++) g.fillRect(0, (i * h) / 9, w, 2);
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffd35a'; g.font = F(74); g.fillText(TITLE, 34, 58); g.font = F(54); g.fillText(CLUE, X + 26, 58); g.fillStyle = 'rgba(255,240,210,.35)'; g.fillRect(X - 6, 28, 4, h - 56); g.fillRect(34, 104, X - 74, 4); g.fillRect(X + 26, 104, w - X - 60, 4);
  const fit = (t, x, y, mw, px) => { g.font = F(px); const m = g.measureText(t).width; if (m > mw) g.font = F((px * mw) / m); g.fillText(t, x, y); };
  goods.forEach((id, i) => {
    const y = 146 + i * 62, gone = found.has(id), n = weight(id); g.globalAlpha = gone ? 0.4 : 1; for (let k = 0; k < 3; k++) { g.fillStyle = k < n ? '#ffb43a' : 'rgba(255,240,210,.16)'; g.fillRect(36, y + 15 - k * 16, 44, 11); }
    g.fillStyle = '#fff4dc'; fit(L(...CARGO[id].name), 98, y + 2, X - 190, 46); if (rich(id)) { g.fillStyle = '#ffd35a'; g.font = F(50); g.fillText('$', X - 60, y + 2); } if (gone) { g.fillStyle = '#fff4dc'; g.fillRect(94, y - 2, X - 180, 5); } g.globalAlpha = 1;
  });
  const n = clues.length, dy = Math.min(110, (h - 130) / n); clues.forEach((c, i) => { // 太长的折成两行
    const y = 112 + dy * (i + 0.5), t = clueText(c), k = 2.2; for (const [x, yy, ww, hh, on] of glyph(c)) { g.fillStyle = on === 2 ? '#ffd35a' : on ? '#7dffa0' : 'rgba(255,240,210,.2)'; g.fillRect(X + 26 + x * k, y - 22 + yy * k, ww * k, hh * k); }
    g.fillStyle = '#fff4dc'; g.font = F(34); const mw = w - X - 126, x = X + 104, words = L(t, t).split(/(?<=[\u4e00-\u9fff」 ])/), rows = ['']; for (const q of words) { if (g.measureText(rows[rows.length - 1] + q).width > mw) rows.push(''); rows[rows.length - 1] += q; } rows.slice(0, 3).forEach((r, j) => g.fillText(r, x, y + (j - (Math.min(3, rows.length) - 1) / 2) * 38));
  });
}
