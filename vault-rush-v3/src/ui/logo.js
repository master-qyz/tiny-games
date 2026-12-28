// 自绘标题字「撒币大盗」/ FLAT BROKE BANDITS：不依赖字体文件。粗壮几何笔画，按四色套印的层次叠出来：
// 错开的青版 → 米色描边 → 墨线轮廓 → 贴着字面最暗、越往外越亮的朱红厚度 → 金色字面（上浅下深、网点、左上亮边）。
// 玩笑都在排版里：钞票从“撒”里飞出去；英文的 FLAT 真的被压扁，BROKE 裂了、歪了。
import { h } from '../core/util.js';
import { L, Z } from '../i18n.js';

// 每个字在 100 高的格子里：[笔画路径（只用 M L H V Q，坐标都是绝对的）, 笔画粗, 字宽, 补墨（墨线没合上、会漏出米白小洞的地方垫一笔）]
const GLYPH = {
  撒: ['M1 27H33 M18 3V87Q18 95 7 93 M1 66 34 53 M40 15.500H82 M53 2V35 M69 2V35 M38 35H84 M45 100V50H77V88Q77 95 68 94 M45 66H77 M45 82H77 M99 1Q95 18 87 32 M94 20H127 M116 20Q114 68 84 98 M94 43Q104 80 128 96', 9.8, 128, 'M58 104H68'],
  币: ['M88 7Q54 20 11 20 M15 86V39H85V74Q85 85 70 84 M50 18V101', 12.4, 100, 'M66 68H76'],
  大: ['M5 36H95 M50 3V36Q49 74 8 97 M51 42Q60 80 95 97', 12.8, 100],
  盗: ['M11 5 24 17 M4 55 25 37 M53 2Q48 16 37 27 M47 15H93L85 30 M65 16Q64 46 38 60 M67 37Q75 53 96 59 M17 93V69H83V93 M39 69V93 M61 69V93 M2 93.500H98', 9.8, 100],
  F: ['M10 96V13H60 M10 53H53', 20, 60], L: ['M10 4V90H58', 20, 54], A: ['M3 94 40 8 77 94 M17 66H63', 20, 80], T: ['M1 13H75 M38 13V96', 20, 76],
  B: ['M10 50H40Q62 50 62 31.500 62 13 40 13H10V87H42Q68 87 68 68.500 68 50 40 50', 20, 78], R: ['M10 96V13H42Q68 13 68 35 68 57 42 57H10 M40 57 70 96', 20, 78],
  O: ['M42 12Q10 12 10 50 10 88 42 88 74 88 74 50 74 12 42 12L41 12', 20, 84], K: ['M10 4V96 M70 5 18 57 M36 42 72 96', 20, 78], E: ['M61 13H10V87H62 M10 50H54', 20, 64],
  N: ['M10 96V12L66 88V4', 20, 76], D: ['M10 50V87H34Q70 87 70 50 70 13 34 13H10V52', 20, 80], I: ['M10 4V96', 20, 20], S: ['M66 25Q58 11 38 11 11 11 11 30 11 46 38 50 67 54 67 71 67 91 38 91 15 91 7 75', 20, 76],
};
const mix = (a, b, t) => '#' + [0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** 把一条路径横竖分开放大：笔画粗细不跟着变形，压扁的字才不会糊 */
const scale = (d, sx, sy) => d.replace(/([MLHVQ])([^MLHVQ]*)/g, (_, c, s) => { let i = 0; return c + s.trim().split(/\s+/).map((n) => +(n * (c === 'H' ? sx : c === 'V' ? sy : i++ & 1 ? sy : sx)).toFixed(2)).join(' '); });
let uid = 0;

/** 一张飞出去的钞票：中心、朝向、大小。画法和字一样是套印：青版、米边、墨线、票面 */
const NOTE = 'M-31 -13Q-15 -21 0 -15T31 -17V13Q15 21 0 15T-31 17Z';
const note = ([x, y, r, k = 1]) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})" stroke-linecap="round"><path d="${NOTE}" transform="translate(-5 -4)" fill="#2f9d92" stroke="#2f9d92" stroke-width="9" opacity=".9"/><path d="${NOTE}" fill="#fff3d2" stroke="#fff3d2" stroke-width="15"/><path d="${NOTE}" fill="#8fd08a" stroke="#2a1512" stroke-width="8"/>
      <path d="${NOTE}" transform="scale(.78 .66)" stroke="#e9f7cf" stroke-width="3"/><circle r="8.500" fill="#ffc53f" stroke="#2a5a3a" stroke-width="3"/></g>`;

/**
 * rows：一行一个 { t: 字, gap: 字距, x: 起点, sx/sy: 横竖拉伸, w: 笔画粗细倍数, tilt: [每个字歪几度], drop: [每个字往下掉多少], kern: [每个字前面多空（正）少空（负）多少] }；notes：钞票；crack：裂缝（画在最上面的折线块）；room：给钞票多留的边 [左, 上, 右]；line：行距
 * 返回 svg 字符串，纯函数，node 里也能画
 */
export function logoSvg(rows, { notes = [], crack = '', line = 16, room: [rl, rt, rr] = [0, 0, 0] } = {}) {
  const id = 'lg' + uid++, uses = [], defs = []; let W = 0, y = 0;
  rows.forEach(({ t, gap = 10, x = 0, sx = 1, sy = 1, w = 1, tilt = [], drop = [], kern = [] }, r) => {
    [...t].forEach((c, i) => { x += kern[i] || 0; if (c === ' ') { x += 26 * sx; return; } const [d, pen, wide, seal] = GLYPH[c]; uses.push({ seal, d: sx === 1 && sy === 1 ? d : scale(d, sx, sy), w: pen * w, x, y: y + (drop[i] || 0), spin: tilt[i] ? ` rotate(${tilt[i]} ${wide * sx / 2} ${50 * sy})` : '', r }); x += wide * sx + gap; });
    // 渐变用各字自己的坐标，所以每行都是上浅下深
    defs.push(`<linearGradient id="${id}f${r}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${100 * sy}"><stop offset="0" stop-color="#ffe27a"/><stop offset=".46" stop-color="#ffc53f"/><stop offset="1" stop-color="#f59a22"/></linearGradient>
    <linearGradient id="${id}m${r}" gradientUnits="userSpaceOnUse" x1="0" y1="${34 * sy}" x2="0" y2="${100 * sy}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>`);
    W = Math.max(W, x - gap); y += 100 * sy + line;
  });
  const H = y - line, pad = 18, ex = 14, kx = 0.55; // ex: 挤出深度，kx: 向右偏的比例
  /** 把所有字用同一种笔描一遍 */
  const layer = (stroke, extra = 0, dx = 0, dy = 0) => uses.map((u) => `<path d="${u.d}" transform="translate(${(u.x + dx).toFixed(2)} ${(u.y + dy).toFixed(2)})${u.spin}" stroke="${typeof stroke === 'string' ? stroke : stroke(u.r)}" stroke-width="${(u.w + extra).toFixed(2)}"/>`).join('');
  const sweep = (color, extra) => [1, 0.75, 0.5, 0.25, 0].map((t) => layer(color, extra, ex * kx * t, ex * t)).join('');
  let side = ''; for (let i = ex; i > 0; i -= 0.7) side += layer(mix('e8482a', '8e1a0b', (1 - i / ex) ** 1.6), 0.5, i * kx, i);
  const box = `x="${-pad}" y="${-pad}" width="${W + pad * 2}" height="${H + pad * 2}"`;
  return `<svg class="logo" xmlns="http://www.w3.org/2000/svg" viewBox="${-pad - rl} ${-pad - rt} ${(W + pad * 2 + ex * kx + rl + rr).toFixed(1)} ${(H + pad * 2 + ex + rt).toFixed(1)}" fill="none" stroke-linejoin="round" stroke-linecap="butt"><defs>${defs.join('')}
    <pattern id="${id}d" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><circle cx="1.7" cy="1.7" r="1.05" fill="#e2701a"/></pattern>
    <mask id="${id}a" maskUnits="userSpaceOnUse" ${box}>${layer('#fff', 1.6)}</mask><mask id="${id}b" maskUnits="userSpaceOnUse" ${box}>${layer((r) => `url(#${id}m${r})`)}</mask></defs>
      <g stroke-linecap="round"><g opacity=".9">${layer('#2f9d92', 13, -6.5, -5)}</g>${sweep('#fff3d2', 17)}${sweep('#2a1512', 11)}</g>${uses.map((u) => (u.seal ? `<path d="${u.seal}" transform="translate(${u.x} ${u.y})" stroke="#2a1512" stroke-width="15"/>` : '')).join('')}${side}
      ${layer('#c9600f', 1.6)}<g mask="url(#${id}a)">${layer('#fff7cf', 1.6, -1.3, -1.7)}${layer((r) => `url(#${id}f${r})`, -1.2, 0.2, 0.3)}</g><rect ${box} fill="url(#${id}d)" mask="url(#${id}b)" opacity=".5"/>${crack && `<path d="${crack}" fill="#2a1512"/>`}${notes.map(note).join('')}</svg>`;
}

/** 两种排法：block 方的（竖屏、平板、电脑），wide 扁的（手机横屏，上下没地方） */
export const LAYOUT = L({
  block: () => logoSvg([{ t: Z('撒币') }, { t: Z('大盗'), x: 11, gap: 13 }], { notes: [[128, -15, 24, 0.5], [240, -11, -24, 0.78]], room: [8, 20, 14] }),
  wide: () => logoSvg([{ t: Z('撒币大盗') }], { notes: [[131, -14, 24, 0.46], [247, -8, -22, 0.6]], room: [0, 12, 0] }),
}, {
  block: () => logoSvg([{ t: 'FLAT', sx: 1.88, sy: 0.62, w: 0.82, gap: 12, kern: [0, 0, 5, -30] }, { t: 'BROKE', sx: 1.24, sy: 1.22, w: 1.22, gap: 13, tilt: [-2, 3, -4, 5, 11], drop: [0, 2, -2, 3, 7] }, { t: 'BANDITS', gap: 9 }], { line: 20, crack: 'M284 78 273 90 283 97 270 114 292 98 282 90 295 78Z M258 172 269 186 260 194 268 212 280 212 272 196 282 188 270 172Z' }),
  wide: () => logoSvg([{ t: 'FLAT BROKE', tilt: [0, 0, 0, 0, 0, -2, 3, -4, 5, 10], drop: [0, 0, 0, 0, 0, 0, 1, -2, 2, 4] }, { t: 'BANDITS', sx: 1.4, sy: 1.05, w: 1.16, gap: 11 }], { crack: 'M549 -4 540 5 548 11 538 25 557 11 548 5 559 -4Z M528 74 537 84 530 91 536 104 546 104 540 92 548 86 538 74Z' }),
});
/** 标题：两种排法都放进去，由样式按屏幕形状挑一个显示 */
export const titleLogo = (cls = '') => h('div.logo-wrap' + (cls ? '.' + cls : ''), { role: 'img', 'aria-label': L('撒币大盗', 'Flat Broke Bandits'), html: `<div class="lg-block">${LAYOUT.block()}</div><div class="lg-wide">${LAYOUT.wide()}</div>` });
