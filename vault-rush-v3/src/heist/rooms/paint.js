// 盖板的那一张贴图（1024×1024）：上面是每间房的蓝图底纹，底下是图签和一排排小符号。门口的提示、盖板上的脚印也从这张图里取格子，不另开贴图。
import { DISPLAY } from '../../art/materials.js';
import { ICON } from '../../data/rooms.js';
import { clamp } from '../../core/util.js';
import { icon } from '../../ui/icons.js';
import { L } from '../../i18n.js';

export const BG = '#1d3a48', INK = '#f3e3bd', GOLD = '#ffc24a', LABEL = { w: 336, h: 76, m: 3.4 }; // LABEL：图签多少像素、铺在盖板上多少米宽
const PAD = 6, G = 60, DARK = '#12262f'; // PAD 图块之间空几个像素；G 一个符号多大
/** 符号：格子名 → [图标 id, 主色, 次色] */
const GLYPH = {
  ...Object.fromEntries([...new Set(Object.values(ICON))].map((k) => [k, [k, k === 'crown' || k === 'relic' ? '#ffd25a' : INK, DARK]])),
  guard: ['rm_guard', '#ff8a6a', DARK], laser: ['rm_laser', '#ff8a6a', DARK], empty: ['rm_empty', '#9fc0c4', DARK], loupe: ['rm_loupe', '#8fe0d0', DARK], ear: ['rm_ear', INK, DARK],
  lock: ['lock', '#ffc24a', DARK], arrow: ['arrow', '#ffffff', DARK], clock: ['clock', '#fff3d8', '#b8402a'], zzz: ['rm_zzz', '#dff2ff', DARK], foot: ['rm_foot', '#ff5a3a', DARK],
};

/** 把一个界面图标画到画布上：先描一圈深边，再上主色、次色 */
function stamp(g, name, x, y, size, main, second, edge = 4) {
  const svg = icon(name).querySelector('svg'), list = [...svg.children].filter((e) => !e.classList.contains('sh')).map((e) => {
    const n = (k) => +e.getAttribute(k) || 0, p = e.tagName === 'path' ? new Path2D(e.getAttribute('d')) : new Path2D(); if (e.tagName === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, 7); else if (e.tagName === 'rect') p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'));
    const c = e.getAttribute('class') || ''; return { p, line: c[0] === 's', b: c === 'b' || c === 'sb', w: n('stroke-width') || 3, dash: e.getAttribute('stroke-dasharray')?.split(' ').map(Number) || [] };
  });
  g.save(); g.translate(x, y); g.scale(size / 32, size / 32); g.lineCap = g.lineJoin = 'round'; if (edge) { g.strokeStyle = DARK; for (const q of list) { g.lineWidth = (q.line ? q.w : 0) + edge; g.stroke(q.p); } }
  for (const q of list) { const c = q.b ? second : main; if (q.line) { g.setLineDash(q.dash); g.strokeStyle = c; g.lineWidth = q.w; g.stroke(q.p); g.setLineDash([]); } else { g.fillStyle = c; g.fill(q.p); } } g.restore();
}

/** 天际线排法：从大到小，一块块放进最低的凹口。放不下返回 null */
function skyline(list, W, HH) {
  let sky = [[PAD, PAD, W - PAD]]; const at = new Map(); // [x, y, 到哪儿为止]
  for (const [r, w, h] of list) {
    let best = null; for (let i = 0; i < sky.length; i++) { const x = sky[i][0]; if (x + w + PAD > W) continue; let y = 0; for (let j = i; j < sky.length && sky[j][0] < x + w + PAD; j++) y = Math.max(y, sky[j][1]); if (y + h + PAD > HH) continue; if (!best || y + h < best.y + h || (y === best.y && x < best.x)) best = { x, y }; }
    if (!best) return null; at.set(r, [best.x, best.y, w, h]); const a = best.x, b = best.x + w + PAD, top = best.y + h + PAD, next = [];
    for (const [x0, y, x1] of sky) { if (x0 < a) next.push([x0, y, Math.min(x1, a)]); if (x1 > b) next.push([Math.max(x0, b), y, x1]); } next.push([a, top, b]); sky = next.sort((p, q) => p[0] - q[0]);
  }
  return at;
}

const text = (g, t, x, y, z, c = INK) => { g.save(); g.translate(x, y); g.scale(1, 1.14); g.font = `400 ${z}px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, 0, z * 0.04); g.restore(); };
/** 一间房的底纹：深青蓝、半米一格、双线框、满版淡问号、四边压暗；没上锁的门口有一片淡光（不用黄的，黄光留给金条的提示）。M 每米几个像素 */
function base(g, r, w, h, M) {
  g.fillStyle = BG; g.fillRect(0, 0, w, h); let q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.65); q.addColorStop(0, 'rgba(120,190,200,.20)'); q.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(190,230,230,.13)'; g.lineWidth = Math.max(1, 0.024 * M); g.beginPath(); for (let x = M / 2; x < w; x += M / 2) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = M / 2; y < h; y += M / 2) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke();
  g.strokeStyle = INK; g.globalAlpha = 0.75; g.lineWidth = 0.07 * M; g.strokeRect(0.24 * M, 0.24 * M, w - 0.48 * M, h - 0.48 * M); g.lineWidth = 0.026 * M; g.strokeRect(0.37 * M, 0.37 * M, w - 0.74 * M, h - 0.74 * M); g.globalAlpha = 1;
  for (const [x0, y0, x1, y1] of [[0, 0, 0, 0.4 * M], [0, 0, 0.4 * M, 0], [w, 0, w - 0.4 * M, 0], [0, h, 0, h - 0.25 * M]]) { q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(20,8,4,.55)'); q.addColorStop(1, 'rgba(20,8,4,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } // 四边压暗：看着比墙顶矮一截
  if (!r.locked) for (const d of r.doors) {
    const X = (x) => clamp((x - r.x0) * M, 0, w), Z = (z) => clamp((z - r.z0) * M, 0, h), ns = d.nx === 0, a = ns ? X(d.x0) : Z(d.z0), b = ns ? X(d.x1) : Z(d.z1), edge = ns ? (d.nz > 0 ? 0 : h) : d.nx > 0 ? 0 : w, len = 1.5 * M, hw = (b - a) / 2; if (d.state === 'locked') continue;
    g.save(); g.translate(ns ? (a + b) / 2 : edge, ns ? edge : (a + b) / 2); g.rotate(ns ? (d.nz > 0 ? 0 : Math.PI) : d.nx > 0 ? -Math.PI / 2 : Math.PI / 2);
    q = g.createLinearGradient(0, 0, 0, len); q.addColorStop(0, 'rgba(238,232,206,.55)'); q.addColorStop(0.18, 'rgba(226,222,200,.26)'); q.addColorStop(1, 'rgba(220,220,200,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-hw * 0.94, 0); g.lineTo(hw * 0.94, 0); g.lineTo(hw * 0.6, len); g.lineTo(-hw * 0.6, len); g.fill(); g.restore();
  }
  g.globalAlpha = 0.13; for (let j = 0, y = 0.9 * M; y < h; y += 1.75 * M, j++) for (let x = (j & 1 ? 1.9 : 0.8) * M; x < w; x += 2.2 * M) text(g, '?', x, y, 1.25 * M); g.globalAlpha = 1; // 露出哪一角都知道没探过
}
/** 图签：黄方块里一个问号，右边房名。名字太长就缩小，再长折成两行 */
function label(g, r) {
  const { w, h } = LABEL, name = L(...r.name), wide = w - h - 22; let z = 44, rows = [name]; const fit = () => { g.font = `400 ${z}px ${DISPLAY}`; return Math.max(...rows.map((s) => g.measureText(s).width)); };
  if (fit() > wide * 1.35 && name.includes(' ')) { const k = name.lastIndexOf(' '); rows = [name.slice(0, k), name.slice(k + 1)]; z = 30; } while (fit() > wide && z > 14) z -= 1;
  g.fillStyle = BG; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, 11); g.fill(); g.stroke(); g.fillStyle = GOLD; g.beginPath(); g.roundRect(11, 11, h - 22, h - 22, 7); g.fill(); text(g, '?', h / 2, h / 2, 50, '#17323d');
  rows.forEach((s, i) => text(g, s, h + (w - h) / 2 - 6, h / 2 + (i - (rows.length - 1) / 2) * z * 1.2, z));
}
/** 没有门板的内门洞里挡一道暗帘子，免得从隔壁屋斜着看进盖板底下 */
function veil(g, w, h) { g.fillStyle = '#14272f'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3541'; for (let i = 0; i < 8; i++) g.fillRect((i * w) / 8 + 2, 0, w / 8 - 5, h); const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(0,0,0,.4)'); q.addColorStop(0.5, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }

/** 画整张图。返回 { cv, n, ppm, at(名) → [x, y, w, h] }；名字：房间对象本身、'label:房号'、符号名、'veil'。(0, 0) 那一角永远是透明的 */
export function sheet(rooms, n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'), at = new Map(), names = Object.keys(GLYPH), per = Math.floor((n - PAD) / (G + PAD)), rows = Math.ceil((names.length + 1) / per), lp = Math.floor((n - PAD) / (LABEL.w + PAD)), lrows = Math.ceil(rooms.length / lp);
  const y0 = n - rows * (G + PAD), y1 = y0 - lrows * (LABEL.h + PAD); names.forEach((k, i) => at.set(k, [PAD + (i % per) * (G + PAD), y0 + Math.floor(i / per) * (G + PAD), G, G])); at.set('veil', [PAD + (names.length % per) * (G + PAD), y0 + Math.floor(names.length / per) * (G + PAD), G, G]);
  rooms.forEach((r, i) => at.set('label:' + r.id, [PAD + (i % lp) * (LABEL.w + PAD), y1 + Math.floor(i / lp) * (LABEL.h + PAD), LABEL.w, LABEL.h]));
  let ppm = 72, pack = null; for (; !(pack = skyline(rooms.map((r) => [r, Math.round((r.x1 - r.x0) * ppm), Math.round((r.z1 - r.z0) * ppm)]).sort((a, b) => b[2] - a[2]), n, y1)); ppm *= 0.97); for (const [r, c] of pack) at.set(r, c);
  const cell = (k, f) => { const [x, y, w, h] = at.get(k); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  for (const r of rooms) { cell(r, (w, h) => base(g, r, w, h, ppm)); cell('label:' + r.id, () => label(g, r)); } for (const k of names) cell(k, (w) => stamp(g, GLYPH[k][0], 4, 4, w - 8, GLYPH[k][1], GLYPH[k][2])); cell('veil', (w, h) => veil(g, w, h));
  return { cv, n, ppm, at: (k) => at.get(k) };
}
/** 盖板上写的字：进场前先把字体取回来 */
export const wordsOf = (rooms) => rooms.map((r) => L(...r.name));
