// 《今日头版》的版面：一张 canvas，回街时飞出来的那张、钉在布告栏上的那张、翻旧报纸看的那张都是它。字从 game/news.js 的 words 来，照片由 street/press.js 拍。
//   drawPaper(ed, photo, k) → canvas（600×750 的 k 倍）；openPapers(S) 翻最近几期。玩家起的名字只画在图上，不进网页。样式 paper.css 由 show/news.js 带进来（这个文件测试里也要读，不能直接引 css）
import { h, fill, clamp, makeRng } from '../../core/util.js';
import { FONT } from '../../core/fonts.js';
import { EN, L } from '../../i18n.js';
import { MAST } from '../../data/headlines.js';
import { STREET } from '../../data/tune/street.js';
import { words } from '../../game/news.js';
import { icon } from '../../ui/icons.js';
import { text } from '../atlas.js';

export const PW = 600, PH = 750, SHOT = [540, 334]; // 版面多大；照片多大。和布告栏上那格一样的宽高比
const INK = '#2b2026', RED = '#b3261a', PAPER = '#f4ead2', FADE = 'rgba(43,32,38,.62)', M = 30;

/** 中文一块一块地折：这些词、英文和数字不从中间劈开，别的一字一块 */
const BITS = /银行|纪录|公司|面馆|茶馆|画廊|保安|警察|警方|老虎|尾巴|乐宫|金库|老街|第\d+次|[A-Za-z0-9$.,:]+|./gu;
/** 折行。中文按字折，标点不放行首；英文按词折 */
export function wrap(g, s, max) {
  const out = []; let line = ''; const bits = EN ? s.split(/(?<= )/) : s.match(BITS) || [];
  for (const b of bits) { if (line && g.measureText((line + b).trimEnd()).width > max && !/^[，。、：；？！”》）]/.test(b)) { out.push(line.trim()); line = ''; } line += b; } if (line.trim()) out.push(line.trim()); return out;
}
/** 折好以后两行差不多长：行数不变的前提下，把宽度收到最窄。中文折两行的先在标点后面断，不把一个词劈开 */
function even(g, s, max) {
  const n = wrap(g, s, max).length, wd = (t) => g.measureText(t).width; if (n < 2) return wrap(g, s, max);
  if (!EN && n === 2) { const cut = [...s.matchAll(/[，。：；！？、]/g)].map((m) => m.index + 1).filter((i) => i < s.length).map((i) => [s.slice(0, i), s.slice(i)]).filter((p) => p.every((t) => wd(t) <= max && [...t].length > 2)).sort((p, q) => Math.max(...p.map(wd)) - Math.max(...q.map(wd)))[0]; if (cut) return cut; }
  let a = max / n, b = max; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (wrap(g, s, m).length > n) a = m; else b = m; } return wrap(g, s, b);
}
/** 塞进 w × hh 的一块里：先大后小，直到折出来放得下。→ { lines, size } */
function fit(g, s, w, hh, sizes, font, lh, rows = 2) { for (const size of sizes) { g.font = font(size); const lines = even(g, s, w); if ((lines.length <= rows || size <= sizes.at(-1)) && lines.length * size * lh <= hh + size * .2 && lines.every((l) => g.measureText(l).width <= w + 1)) return { lines, size }; } g.font = font(sizes.at(-1)); return { lines: even(g, s, w), size: sizes.at(-1) }; }
const range = (a, b, d = 2) => Array.from({ length: Math.floor((a - b) / d) + 1 }, (_, i) => a - i * d);
const HEAD = (n) => `400 ${n}px ${FONT.display}`, BODY = (n, w = 500) => `${w} ${n}px ${FONT.body}`;

/** 印刷的网点：照片调浓一点，罩一层斜着排的小点 */
let dots = null; const net = (g) => { if (!dots) { const c = h('canvas', { width: 6, height: 6 }), q = c.getContext('2d'); q.fillStyle = 'rgba(46,26,30,.2)'; for (const [x, y] of [[1.5, 1.5], [4.5, 4.5]]) { q.beginPath(); q.arc(x, y, 1.15, 0, 7); q.fill(); } dots = c; } return g.createPattern(dots, 'repeat'); };
/** 照片还没冲出来：灰底上一只爪印 */
function blank(g, x, y, w, hh) { g.fillStyle = '#cdbf9f'; g.fillRect(x, y, w, hh); g.fillStyle = 'rgba(90,70,60,.4)'; paw(g, x + w / 2, y + hh / 2, 60); }
/** 爪印 */
export function paw(g, x, y, r) { for (const [a, b, s] of [[0, .2, .52], [-.62, -.22, .24], [-.24, -.62, .26], [.24, -.62, .26], [.62, -.22, .24]]) { g.beginPath(); g.ellipse(x + a * r, y + b * r, s * r, s * r * (a ? 1.15 : .84), 0, 0, 7); g.fill(); } }

/** 印一张。photo 照片的 canvas（没有就留爪印）；k 几倍大；big 手机上那版：小字放大、照片裁矮一点、底下只留一条 */
export function drawPaper(ed, photo = null, k = 1.5, big = false) {
  const t = words(ed), c = h('canvas', { width: Math.round(PW * k), height: Math.round(PH * k) }), g = c.getContext('2d'); g.scale(k, k); g.fillStyle = PAPER; g.fillRect(0, 0, PW, PH); if (!t) return c;
  const r = makeRng((ed.no | 0) + 3); for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(${r.chance(.5) ? '120,86,48' : '255,255,255'},${r.range(.03, .1).toFixed(3)})`; g.fillRect(r.range(0, PW), r.range(0, PH), r.range(1, 14), 1); } // 纸纹
  const v = g.createRadialGradient(PW / 2, PH / 2, PH * .3, PW / 2, PH / 2, PH * .75); v.addColorStop(0, 'rgba(150,104,52,0)'); v.addColorStop(1, 'rgba(150,104,52,.26)'); g.fillStyle = v; g.fillRect(0, 0, PW, PH);
  const put = (s, x, y, font, col = INK, al = 'center') => { g.font = font; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); }, rule = (y, w = 2, a = M, b = PW - M) => { g.fillStyle = INK; g.fillRect(a, y, b - a, w); };
  // 报头
  const name = EN ? L(...MAST.name).toUpperCase() : L(...MAST.name); g.font = HEAD(60); const size = Math.min(64, 60 * (PW - M * 2) / g.measureText(name).width); put(name, PW / 2, 68, HEAD(EN ? size : 64), RED); rule(80, 3); put(t.no, M, 102, BODY(20, 700), INK, 'left'); put(L(...MAST.tag), PW - M - 26, 102, BODY(20, 700), INK, 'right'); g.fillStyle = INK; paw(g, PW - M - 10, 96, 9); rule(110, 1);
  // 标题、标题下那一句。big：B 小字放大几倍
  const B = big ? 1.36 : 1, room = big ? 236 : 188, two = (top) => { const T = fit(g, t.title, PW - 44, top, range(EN ? 58 : 60, 30), HEAD, 1.06), hh = T.lines.length * T.size * 1.06, U = fit(g, t.sub, PW - (big ? 44 : 60), Math.min(62 * B, room - hh - 18), range(26 * B, 19 * B, 1), (n) => BODY(n, 700), 1.18); return [T, hh, U, U.lines.length * U.size * 1.18]; }; let top = big ? 126 : 108, [T, hh, U, uh] = two(top);
  while (hh + uh + 14 > room && top > 60) [T, hh, U, uh] = two((top -= 8)); /* 两样加起来还是超了：再把标题收小，绝不压到照片上 */ const y0 = 112 + Math.max(4, (room - hh - uh - 8) / 2);
  T.lines.forEach((l, i) => put(l, PW / 2, y0 + T.size * (.86 + i * 1.06), HEAD(T.size))); U.lines.forEach((l, i) => put(l, PW / 2, y0 + hh + 8 + U.size * (.84 + i * 1.18), BODY(U.size, 700), '#6a4a3c'));
  // 照片
  const [w, sh] = SHOT, y = 114 + room, hp = big ? 278 : sh, x = (PW - w) / 2; if (photo) g.drawImage(photo, 0, (sh - hp) * .55 * photo.height / sh, photo.width, photo.height * hp / sh, x, y, w, hp); else blank(g, x, y, w, hp); if (photo) { g.save(); g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(200,160,110,.16)'; g.fillRect(x, y, w, hp); g.globalCompositeOperation = 'multiply'; g.fillStyle = net(g); g.fillRect(x, y, w, hp); g.restore(); } g.strokeStyle = INK; g.lineWidth = 2.5; g.strokeRect(x, y, w, hp);
  const C = fit(g, t.cap, w, 24 * B, range(20 * B, 16 * B, 1), (n) => BODY(n), 1.1, 1); put(C.lines[0], PW / 2, y + hp + 4 + 19 * B, BODY(C.size), FADE); rule(666, 1);
  // 底下：左边是另一件大事，没有就是一段谁也不看的小字；右边一条小广告。big 只留一条：有大事登大事，没有登广告
  const box = (s, x0, sizes, n) => { const q = fit(g, s, PW - M - x0 - 24, 50, sizes, (z) => BODY(z, 700), 1.16, n); g.strokeStyle = INK; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.strokeRect(x0, 676, PW - M - x0, 62); g.setLineDash([]); q.lines.forEach((l, i) => put(l, (x0 + PW - M) / 2, 707 + q.size * (.36 + (i - (q.lines.length - 1) / 2) * 1.16), BODY(q.size, 700))); };
  if (big) { box(t.also ? L('又讯：', 'Also: ') + t.also : t.ad, M, range(28, 22, 1), 2); return edge(g, c); } box(t.ad, 316, range(21, 17, 1), EN ? 3 : 2);
  if (t.also) { const A = fit(g, t.also, 316 - M - 20, 40, range(20, 16, 1), (n) => BODY(n, 700), 1.14); put(L('又讯', 'ALSO TODAY'), M, 690, BODY(17, 700), RED, 'left'); A.lines.forEach((l, i) => put(l, M, 696 + A.size * (.9 + i * 1.14), BODY(A.size, 700), INK, 'left')); }
  else { g.fillStyle = 'rgba(43,32,38,.3)'; for (let i = 0; i < 5; i++) for (const a of [0, 1]) g.fillRect(M + a * 138, 680 + i * 12, i === 4 && a ? 70 : 126, 4); }
  return edge(g, c);
}
/** 纸边 */
function edge(g, c) { g.strokeStyle = 'rgba(120,80,40,.35)'; g.lineWidth = 1; g.strokeRect(.5, .5, PW - 1, PH - 1); return c; }
/** 摆出来只有这么宽（像素）时，用不用手机上那版 */
export const small = (px) => px < 470;
/** 钉在布告栏上那格怎么画：最近那期，照片还在就印照片。没登过还 null，由布告栏印老报纸 */
export function frontOf(ed) { const t = ed && words(ed); return t ? (g, w, h) => { text(g, L(...MAST.name) + t.title + t.sub + t.cap + t.ad, 0, -9, w, .1, INK); g.drawImage(drawPaper(ed, kept(ed), 1), 0, 0, w, h); } : null; } // 先在画面外头写一遍这些字：字体来晚了，图集才知道这一格要重画
/** 念给读屏听的一句 */
export const readOut = (ed) => { const t = words(ed); return t ? `${L(...MAST.name)} ${t.no}: ${t.title}` : ''; };

/** 冲好的照片只留在内存里，关了网页就没了；旧报纸重看时照着重拍 */
const album = new Map(); const keyOf = (ed) => `${ed.no}:${ed.id}`;
export const keep = (ed, photo) => { album.set(keyOf(ed), photo); while (album.size > STREET.newsKeep) album.delete(album.keys().next().value); return photo; };
export const kept = (ed) => album.get(keyOf(ed)) || null;

/** 翻报纸：最近几期，左右翻。S 老街场景，shoot(ed) → Promise<canvas> 补拍照片（不给就只印爪印） */
export function openPapers(S, { shoot = null, at = null } = {}) {
  const { ui, audio } = S, list = S.state.d.street.news.filter(words); let i = clamp(at ?? list.length - 1, 0, Math.max(0, list.length - 1)), n = 0; const page = h('div.np-page'), count = h('span.np-n'), old = h('button.btn.ghost', { type: 'button', 'data-focus': 'np-old', 'aria-label': L('上一期', 'Older'), onclick: () => turn(-1) }, icon('arrow'), L('上一期', 'Older')), next = h('button.btn.ghost', { type: 'button', 'data-focus': 'np-new', 'aria-label': L('下一期', 'Newer'), onclick: () => turn(1) }, L('下一期', 'Newer'), icon('arrow'));
  const show = (dir) => {
    const ed = list[i], id = ++n; if (!ed) { fill(page, h('p.np-none', L('还没有报纸。去搬一趟，明天就有了', 'No papers yet. Do a job and you will be in tomorrow’s.'))); count.textContent = ''; old.disabled = next.disabled = true; return; }
    const draw = (photo) => { const c = drawPaper(ed, photo, Math.min(2, (globalThis.devicePixelRatio || 1) * 1.1), small(Math.min(innerWidth - 60, (innerHeight - 272) * .8))); c.setAttribute('role', 'img'); c.setAttribute('aria-label', readOut(ed)); fill(page, c); return c; }, c = draw(kept(ed)); c.classList.add(dir < 0 ? 'from-l' : dir > 0 ? 'from-r' : 'pop');
    count.textContent = `${i + 1} / ${list.length}`; old.disabled = i <= 0; next.disabled = i >= list.length - 1; if (!kept(ed) && shoot) Promise.resolve(shoot(ed)).then((p) => { if (p) keep(ed, p); if (p && id === n && page.isConnected) draw(p); });
  }, turn = (d) => { if (!list[i + d]) return; i += d; audio?.play('paperflip'); show(d); };
  show(0); audio?.play('paperflip'); return ui.modal({ title: L('往期头版', 'Back Issues'), cls: 'news', body: h('div', page, h('div.np-bar', old, count, next)), buttons: [{ text: L('看完了', 'Done'), focus: true }], start: () => (old.disabled ? null : old), keys: { X: () => turn(-1), Y: () => turn(1) } });
}
