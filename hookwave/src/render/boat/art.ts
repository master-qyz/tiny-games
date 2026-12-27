// 画布上的平面设计：贴纸图集（全船队与钓手共用一张）、每艘船的涂装画布。字全用笔画画，不靠系统字体。
import * as THREE from 'three';

type C = CanvasRenderingContext2D;
/** 主色板（sRGB），与 docs/UI.md 品牌色一致 */
export const INK = '#071427', FOAM = '#F5FBFF', CORAL = '#FF4D5E', SUN = '#FFC933', AQUA = '#1FE0D2', VOLT = '#D4FF3A', GRAPE = '#7C5CFF', PINK = '#FF3DA5', CREAM = '#FFF1D6', NAVY = '#0E2240';

// ───────────── 笔画字：4×6 网格，切角，像赛道涂装 ─────────────
const G: Record<string, string> = {
  A: '00 04 16 36 44 40|02 42', B: '00 06 36 45 44 33 42 41 30 00|03 33', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00', E: '46 06 00 40|03 33', F: '46 06 00|03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06|40 46|03 43', I: '00 06', J: '46 41 30 10 01', K: '00 06|46 03 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', O: '01 05 16 36 45 41 30 10 01', P: '00 06 36 45 44 33 03', Q: '01 05 16 36 45 41 30 10 01|22 40', R: '00 06 36 45 44 33 03|23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '06 46|26 20', U: '06 01 10 30 41 46', V: '06 20 46', W: '06 10 24 30 46', X: '00 46|06 40', Y: '06 23 46|23 20', Z: '06 46 00 40',
  0: '01 05 16 36 45 41 30 10 01', 1: '15 26 20', 2: '05 16 36 45 44 00 40', 3: '06 46 23 33 42 41 30 10 01', 4: '30 36 02 42', 5: '46 06 04 34 43 41 30 10 01', 6: '45 36 16 05 01 10 30 41 42 33 03', 7: '06 46 10', 8: '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', 9: '43 13 04 05 16 36 45 41 30 10 01', '.': '00 00', '!': '06 02|00 00', "'": '06 05', '-': '03 33', ',': '00 00',
};
const NARROW = new Set(['I', '.', '!', "'", ',']);
export const textW = (s: string) => [...s].reduce((w, ch) => w + (ch === ' ' ? 2.6 : NARROW.has(ch) ? 1.7 : 5.7), 0) - 1.7;
/** 以 (x,y) 为中心写一行字，h 为字高；w 笔画粗（网格单位）；out 外描边 */
export function letters(c: C, s: string, x: number, y: number, h: number, o: { fill?: string; out?: string; ow?: number; w?: number; skew?: number; fit?: number } = {}) {
  let k = h / 6; const W = textW(s); if (o.fit && W * Math.abs(k) > o.fit) k = (Math.sign(k) * o.fit) / W; c.save(); c.translate(x, y); c.transform(1, 0, -(o.skew ?? 0), 1, 0, 0); c.scale(k, -k); c.translate(-W / 2, -3); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const pass of o.out ? [0, 1] : [1]) { c.strokeStyle = pass ? (o.fill ?? FOAM) : o.out!; c.lineWidth = (o.w ?? 1.25) + (pass ? 0 : (o.ow ?? 1.1) * 2); let px = 0; for (const ch of s) { if (ch !== ' ') for (const st of (G[ch] ?? G.X).split('|')) { c.beginPath(); st.split(' ').forEach((p, i) => { const X = px + +p[0], Y = +p[1]; if (i) c.lineTo(X + (st === '00 00' ? 0.01 : 0), Y); else c.moveTo(X, Y); }); c.stroke(); } px += ch === ' ' ? 2.6 : NARROW.has(ch) ? 1.7 : 5.7; } }
  c.restore();
}

// ───────────── 贴纸：每张画在 [-1,1]，y 向上 ─────────────
const circle = (c: C, x: number, y: number, r: number, f?: string, s?: string, w = 0.1) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = w; c.stroke(); } };
const poly = (c: C, p: number[][]) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); };
/** 模切贴纸：先描一圈白边再填色 */
const die = (c: C, path: () => void, fill: string, edge = FOAM, w = 0.2) => { c.lineJoin = 'round'; path(); c.strokeStyle = edge; c.lineWidth = w; c.stroke(); path(); c.fillStyle = fill; c.fill(); };
const line = (c: C, p: number[][], col: string, w: number) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); };
const star = (n: number, a: number, b: number, r0 = 0) => Array.from({ length: n * 2 }, (_, i) => { const t = r0 + Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? b : a; return [Math.cos(t) * r, Math.sin(t) * r]; });
const bars = (c: C, x0: number, x1: number, n: number, h: (i: number) => number, col: (i: number) => string, w = 0.62, y = 0, mid = true) => { const d = (x1 - x0) / n; c.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * d, k = h(i); line(c, mid ? [[x, y - k], [x, y + k]] : [[x, y], [x, y + k]], col(i), d * w); } };
/** 标志的图形部分：一道浪收成鱼钩 */
export const hookMark = (c: C, col: string, w = 0.2) => { c.beginPath(); c.moveTo(-0.82, -0.1); c.bezierCurveTo(-0.6, 0.5, -0.42, 0.5, -0.24, 0.02); c.bezierCurveTo(-0.08, -0.4, 0.06, -0.36, 0.14, 0.1); c.lineTo(0.14, 0.1); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); c.beginPath(); c.moveTo(0.4, 0.72); c.lineTo(0.4, -0.2); c.bezierCurveTo(0.4, -0.78, -0.22, -0.8, -0.3, -0.42); c.stroke(); poly(c, [[-0.3, -0.18], [-0.52, -0.5], [-0.16, -0.46]]); c.fillStyle = col; c.fill(); circle(c, 0.4, 0.78, 0.11, undefined, col, w * 0.62); };
const fishPath = (c: C) => { c.beginPath(); c.moveTo(-0.78, 0); c.bezierCurveTo(-0.5, 0.62, 0.15, 0.6, 0.42, 0.12); c.lineTo(0.8, 0.46); c.lineTo(0.7, 0); c.lineTo(0.8, -0.46); c.lineTo(0.42, -0.12); c.bezierCurveTo(0.15, -0.6, -0.5, -0.62, -0.78, 0); c.closePath(); };
const STICK: Record<string, (c: C) => void> = {
  hook: (c) => { circle(c, 0, 0, 0.94, FOAM); circle(c, 0, 0, 0.82, NAVY); c.save(); c.scale(0.78, 0.78); hookMark(c, AQUA, 0.22); c.restore(); },
  smile: (c) => { die(c, () => fishPath(c), SUN); circle(c, -0.42, 0.14, 0.17, FOAM); circle(c, -0.46, 0.14, 0.09, INK); line(c, [[-0.62, -0.14], [-0.5, -0.24], [-0.34, -0.24]], INK, 0.07); line(c, [[-0.08, 0.28], [0.02, 0], [-0.08, -0.28]], CORAL, 0.08); line(c, [[0.14, 0.2], [0.22, 0], [0.14, -0.2]], CORAL, 0.08); },
  bolt: (c) => die(c, () => poly(c, [[0.16, 0.86], [-0.52, -0.12], [-0.08, -0.12], [-0.2, -0.86], [0.52, 0.16], [0.08, 0.16]]), VOLT, INK, 0.26),
  star: (c) => { die(c, () => poly(c, star(5, 0.82, 0.38)), SUN); circle(c, -0.14, 0.06, 0.07, INK); circle(c, 0.16, 0.06, 0.07, INK); line(c, [[-0.1, -0.14], [0, -0.2], [0.12, -0.14]], INK, 0.06); },
  wave: (c) => { circle(c, 0, 0, 0.94, FOAM); circle(c, 0, 0, 0.83, AQUA); c.save(); c.beginPath(); c.arc(0, 0, 0.83, 0, 7); c.clip(); for (const [y, col] of [[0.24, '#19A9E8'], [-0.16, GRAPE], [-0.54, NAVY]] as const) { c.beginPath(); c.moveTo(-1, -1); for (let i = 0; i <= 24; i++) { const x = -1 + i / 12; c.lineTo(x, y + 0.13 * Math.sin(x * 6.6 + y * 9)); } c.lineTo(1, -1); c.fillStyle = col; c.fill(); } circle(c, 0.3, 0.46, 0.18, SUN); c.restore(); },
  fm: (c) => { die(c, () => { c.beginPath(); c.roundRect(-0.88, -0.46, 1.76, 0.92, 0.2); }, CORAL); letters(c, '99.9', 0, 0, -0.5, { fill: FOAM, w: 1.3 }); },
  eq: (c) => { die(c, () => { c.beginPath(); c.roundRect(-0.82, -0.7, 1.64, 1.4, 0.24); }, INK); const cs = [CORAL, SUN, VOLT, AQUA, GRAPE]; bars(c, -0.66, 0.66, 5, (i) => [0.5, 0.86, 0.62, 1, 0.42][i], (i) => cs[i], 0.6, -0.5, false); },
  sun: (c) => { die(c, () => poly(c, star(12, 0.9, 0.62)), SUN); circle(c, 0, 0, 0.5, '#FF8A3D'); line(c, [[-0.3, 0.1], [-0.06, 0.1]], INK, 0.16); line(c, [[0.06, 0.1], [0.3, 0.1]], INK, 0.16); line(c, [[-0.2, -0.16], [0, -0.26], [0.2, -0.16]], INK, 0.07); },
  arrow: (c) => die(c, () => poly(c, [[-0.8, 0.2], [0.1, 0.2], [0.1, 0.56], [0.84, 0], [0.1, -0.56], [0.1, -0.2], [-0.8, -0.2]]), PINK),
  pine: (c) => { die(c, () => { c.beginPath(); c.ellipse(0, -0.26, 0.42, 0.56, 0, 0, 7); }, SUN); c.save(); c.beginPath(); c.ellipse(0, -0.26, 0.42, 0.56, 0, 0, 7); c.clip(); for (let i = -4; i < 5; i++) { line(c, [[i * 0.22 - 0.6, -0.9], [i * 0.22 + 0.6, 0.4]], '#E8902A', 0.05); line(c, [[i * 0.22 + 0.6, -0.9], [i * 0.22 - 0.6, 0.4]], '#E8902A', 0.05); } c.restore(); die(c, () => poly(c, [[-0.1, 0.24], [-0.46, 0.56], [-0.16, 0.5], [-0.24, 0.88], [0, 0.6], [0.24, 0.88], [0.16, 0.5], [0.46, 0.56], [0.1, 0.24]]), '#1DBF73', FOAM, 0.12); },
  lemon: (c) => { circle(c, 0, 0, 0.9, FOAM); circle(c, 0, 0, 0.8, SUN); circle(c, 0, 0, 0.66, '#FFF3A8'); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; poly(c, [[Math.cos(a + 0.09) * 0.1, Math.sin(a + 0.09) * 0.1], [Math.cos(a + 0.09) * 0.6, Math.sin(a + 0.09) * 0.6], [Math.cos(a + 0.7) * 0.6, Math.sin(a + 0.7) * 0.6]]); c.fillStyle = '#FFDD33'; c.fill(); } },
  vinyl: (c) => { circle(c, 0, 0, 0.92, FOAM); circle(c, 0, 0, 0.84, INK); for (const r of [0.72, 0.62, 0.52]) circle(c, 0, 0, r, undefined, '#2A3E60', 0.03); circle(c, 0, 0, 0.36, PINK); circle(c, 0, 0, 0.07, FOAM); },
  cat: (c) => { die(c, () => { c.beginPath(); c.moveTo(-0.7, 0.78); c.lineTo(-0.3, 0.5); c.lineTo(0.3, 0.5); c.lineTo(0.7, 0.78); c.lineTo(0.76, 0); c.bezierCurveTo(0.7, -0.8, -0.7, -0.8, -0.76, 0); c.closePath(); }, '#FF9A3D'); c.fillStyle = INK; c.beginPath(); c.roundRect(-0.66, -0.06, 0.58, 0.32, 0.1); c.roundRect(0.08, -0.06, 0.58, 0.32, 0.1); c.fill(); line(c, [[-0.1, 0.16], [0.1, 0.16]], INK, 0.08); line(c, [[-0.5, 0.18], [-0.34, 0.02]], AQUA, 0.06); line(c, [[0.24, 0.18], [0.4, 0.02]], AQUA, 0.06); line(c, [[-0.18, -0.36], [0, -0.24], [0.18, -0.36]], INK, 0.06); circle(c, 0, -0.2, 0.06, CORAL); },
  tape: (c) => { c.fillStyle = '#C9D3DC'; poly(c, [[-0.96, 0.3], [-0.9, 0.18], [-0.97, 0.06], [-0.9, -0.08], [-0.96, -0.3], [0.95, -0.3], [0.9, -0.14], [0.97, 0], [0.9, 0.14], [0.96, 0.3]]); c.fill(); for (let i = 0; i < 7; i++) line(c, [[-0.9, -0.24 + i * 0.08], [0.9, -0.24 + i * 0.08]], 'rgba(120,136,152,0.35)', 0.015); },
  aid: (c) => { c.save(); c.rotate(0.5); die(c, () => { c.beginPath(); c.roundRect(-0.86, -0.28, 1.72, 0.56, 0.27); }, '#FFB38A'); c.fillStyle = '#FFD7BE'; c.fillRect(-0.28, -0.24, 0.56, 0.48); for (const x of [-0.6, -0.46, 0.46, 0.6]) for (const y of [-0.1, 0.1]) circle(c, x, y, 0.035, '#D9805A'); c.restore(); },
  heart: (c) => die(c, () => { c.beginPath(); c.moveTo(0, -0.74); c.bezierCurveTo(-1.2, 0.1, -0.7, 0.96, 0, 0.42); c.bezierCurveTo(0.7, 0.96, 1.2, 0.1, 0, -0.74); }, CORAL),
  tape90: (c) => { die(c, () => { c.beginPath(); c.roundRect(-0.9, -0.58, 1.8, 1.16, 0.12); }, GRAPE); c.fillStyle = FOAM; c.beginPath(); c.roundRect(-0.7, -0.04, 1.4, 0.44, 0.06); c.fill(); c.fillStyle = SUN; c.fillRect(-0.7, 0.24, 1.4, 0.08); circle(c, -0.36, 0.08, 0.12, INK); circle(c, 0.36, 0.08, 0.12, INK); c.fillStyle = INK; poly(c, [[-0.5, -0.56], [-0.36, -0.24], [0.36, -0.24], [0.5, -0.56]]); c.fill(); },
  play: (c) => { circle(c, 0, 0, 0.92, FOAM); circle(c, 0, 0, 0.8, '#1DBF73'); poly(c, [[-0.26, 0.42], [-0.26, -0.42], [0.46, 0]]); c.fillStyle = FOAM; c.fill(); },
  nine: (c) => { die(c, () => poly(c, star(9, 0.92, 0.72)), PINK); letters(c, '9', 0, 0, -0.9, { fill: FOAM, w: 1.6 }); },
  palm: (c) => { circle(c, 0, 0, 0.94, FOAM); const g = c.createLinearGradient(0, 0.8, 0, -0.8); g.addColorStop(0, PINK); g.addColorStop(1, SUN); circle(c, 0, 0, 0.83); c.fillStyle = g; c.fill(); line(c, [[-0.1, -0.74], [0, -0.2], [0.08, 0.24]], INK, 0.1); for (const a of [0.2, 0.9, 1.7, 2.5, 3.1]) { c.beginPath(); c.moveTo(0.08, 0.24); c.quadraticCurveTo(0.08 + Math.cos(a) * 0.4, 0.4 + Math.sin(a) * 0.34, 0.08 + Math.cos(a) * 0.62, 0.12 + Math.sin(a) * 0.4); c.strokeStyle = INK; c.lineWidth = 0.1; c.stroke(); } },
  donut: (c) => { circle(c, 0, 0, 0.92, FOAM); circle(c, 0, 0, 0.8, '#E8A05A'); circle(c, 0, 0, 0.72, PINK); circle(c, 0, 0, 0.26, FOAM); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.38 + (i % 3) * 0.11; line(c, [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a) * r + 0.07 * Math.cos(i * 1.7), Math.sin(a) * r + 0.07 * Math.sin(i * 1.7)]], [FOAM, SUN, AQUA][i % 3], 0.06); } },
  sardine: (c) => { die(c, () => { c.beginPath(); c.roundRect(-0.9, -0.5, 1.8, 1, 0.3); }, '#19A9E8'); c.save(); c.scale(0.76, 0.5); fishPath(c); c.fillStyle = FOAM; c.fill(); circle(c, -0.42, 0.1, 0.1, INK); c.restore(); },
  cross: (c) => { c.lineCap = 'butt'; for (const a of [0.7, -0.75]) { c.save(); c.rotate(a); c.fillStyle = a > 0 ? '#C9D3DC' : '#DDE5EC'; c.fillRect(-0.92, -0.22, 1.84, 0.44); c.restore(); } },
};
/** 三角旗、条幅一类的长条贴纸：画在 W×H 像素里 */
const WIDE: Record<string, (c: C, W: number, H: number) => void> = {
  hookwave: (c, W, H) => letters(c, 'HOOKWAVE', W / 2, H / 2, H * 0.62, { fill: FOAM, w: 1.5, fit: W * 0.94, skew: 0.14 }),
  skiff: (c, W, H) => letters(c, 'GOOD ENOUGH', W / 2, H / 2, H * 0.6, { fill: FOAM, out: NAVY, ow: 0.8, w: 1.2, fit: W * 0.92 }),
  sunrunner: (c, W, H) => letters(c, 'MOSTLY DRY II', W / 2, H / 2, H * 0.6, { fill: '#0B6B86', w: 1.35, fit: W * 0.94, skew: 0.14 }),
  roadie: (c, W, H) => letters(c, 'TURN IT UP', W / 2, H / 2, H * 0.66, { fill: SUN, out: INK, ow: 0.8, w: 1.6, fit: W * 0.92, skew: 0.14 }),
  skimmer: (c, W, H) => letters(c, 'HOLD ON', W / 2, H / 2, H * 0.62, { fill: INK, w: 1.5, fit: W * 0.92, skew: 0.3 }),
  mainstage: (c, W, H) => letters(c, 'MAINSTAGE', W / 2, H / 2, H * 0.62, { fill: FOAM, w: 1.5, fit: W * 0.94, skew: 0.14 }),
  amp: (c, W, H) => { c.fillStyle = '#10151F'; c.fillRect(0, 0, W, H); letters(c, '111.1', W * 0.14, H / 2, H * 0.42, { fill: CORAL, w: 1.3 }); for (let i = 0; i < 7; i++) { const x = W * (0.34 + i * 0.085); circle(c, x, H / 2, H * 0.24, '#D9DEE6'); circle(c, x, H / 2, H * 0.18, '#3A4352'); c.save(); c.translate(x, H / 2); c.rotate(-2 + i * 0.7); c.fillStyle = FOAM; c.fillRect(-H * 0.025, -H * 0.2, H * 0.05, H * 0.2); c.restore(); } circle(c, W * 0.955, H / 2, H * 0.12, CORAL); },
  hazard: (c, W, H) => { c.fillStyle = SUN; c.fillRect(0, 0, W, H); c.fillStyle = INK; for (let x = -H; x < W + H; x += H * 1.3) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H * 0.65, H); c.lineTo(x + H * 1.5, 0); c.lineTo(x + H * 0.85, 0); c.fill(); } },
  checker: (c, W, H) => { c.fillStyle = FOAM; c.fillRect(0, 0, W, H); c.fillStyle = INK; const s = H / 3; for (let y = 0; y < 3; y++) for (let x = 0; x * s < W; x++) if ((x + y) & 1) c.fillRect(x * s, y * s, s, s); },
  tour: (c, W, H) => { c.fillStyle = CORAL; c.fillRect(0, 0, W, H); letters(c, 'THE TOUR 9', W / 2, H / 2, H * 0.52, { fill: FOAM, w: 1.4, fit: W * 0.86, skew: 0.14 }); },
};
export type Rect = [u0: number, v0: number, u1: number, v1: number];
const N = 1024, RECT: Record<string, Rect> = {};
let atlas: THREE.CanvasTexture | null = null;
{ // 排版先定下来，几何建模时就能取坐标，画布等第一次用到再画
  const put = (n: string, x: number, y: number, w: number, h: number) => { RECT[n] = [(x + 1) / N, 1 - (y + h - 1) / N, (x + w - 1) / N, 1 - (y + 1) / N]; }; put('jacket', 0, 0, 256, 256);
  Object.keys(STICK).forEach((n, i) => { if (i < 12) put(n, 256 + (i % 6) * 128, Math.floor(i / 6) * 128, 128, 128); else put(n, ((i - 12) % 8) * 128, 256 + Math.floor((i - 12) / 8) * 128, 128, 128); }); Object.keys(WIDE).forEach((n, i) => put(n, (i % 2) * 512, 704 + (i >> 1) * 64, 512, 64));
}
/** 贴纸在图集里的 uv 框（v 向上） */
export const cell = (n: string): Rect => RECT[n] ?? RECT.hook;
export const STICKERS = Object.keys(STICK);
/** 全局共用，不随船释放 */
export function atlasTexture(): THREE.Texture {
  if (atlas) return atlas; const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d')!, px = (n: string) => { const r = RECT[n]; return [r[0] * N - 1, (1 - r[3]) * N - 1, (r[2] - r[0]) * N + 2, (r[3] - r[1]) * N + 2]; };
  const box = (n: string, f: (c: C, W: number, H: number) => void) => { const [x, y, w, h] = px(n); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); f(c, w, h); c.restore(); };
  for (const n of STICKERS) box(n, (g, w, h) => { g.translate(w / 2, h / 2); g.scale(w / 2.1, -h / 2.1); STICK[n](g); }); for (const n of Object.keys(WIDE)) box(n, WIDE[n]);
  box('jacket', (g, w, h) => { // 风衣背后：同心声波托着鱼钩
    g.translate(w / 2, h * 0.5); g.scale(w / 2.04, -h / 2.04); circle(g, 0, 0.02, 0.98, CREAM); circle(g, 0, 0.02, 0.86, NAVY); const cs = [AQUA, SUN, PINK]; g.save(); g.beginPath(); g.arc(0, 0.02, 0.86, 0, 7); g.clip(); cs.forEach((col, i) => { g.beginPath(); for (let k = 0; k <= 60; k++) { const x = -1 + k / 30, y = -0.34 - i * 0.2 + Math.sin(x * 8 + i * 0.7) * 0.075 * (1 - x * x * 0.6); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.strokeStyle = col; g.lineWidth = 0.1; g.stroke(); }); g.restore(); g.save(); g.translate(0.02, 0.24); g.scale(0.72, 0.72); hookMark(g, CREAM, 0.2); g.restore(); });
  atlas = new THREE.CanvasTexture(cv); atlas.premultiplyAlpha = true; atlas.colorSpace = THREE.NoColorSpace; atlas.anisotropy = 8; return atlas; // 预乘后在着色器里还原再转线性，贴纸边缘才没有黑圈
}

// ───────────── 涂装：上半张右舷、下半张左舷，横轴船头→船尾，纵轴吃水线上下，单位米 ─────────────
export interface Livery { hull: string; trim: string; /** 两个点缀色 */ a: string; b: string; bottom: string }
export interface LiveryBox { z0: number; z1: number; y0: number; y1: number; /** 尾板画幅的宽 */ bw: number }
type Side = { c: C; L: number; B: LiveryBox; p: Livery; /** 正着写字：右舷的横轴是反的 */ text(s: string, z: number, y: number, h: number, o?: Parameters<typeof letters>[5]): void; mark(z: number, y: number, r: number, f: (c: C) => void): void; port: boolean };
const band = (c: C, z0: number, z1: number, y0: number, y1: number, col: string) => { c.fillStyle = col; c.fillRect(z0, y0, z1 - z0, y1 - y0); };
const slash = (c: C, z: number, w: number, y0: number, y1: number, col: string, k = 0.8) => { const d = (y1 - y0) * k; poly(c, [[z, y0], [z + w, y0], [z + w + d, y1], [z + d, y1]]); c.fillStyle = col; c.fill(); };
const wavy = (c: C, z0: number, z1: number, y: number, th: number, amp: number, len: number, col: string, ph = 0) => { c.beginPath(); const n = Math.ceil((z1 - z0) / (len / 14)); for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n, q = y + amp * Math.sin((z / len) * 6.2832 + ph); if (i) c.lineTo(z, q); else c.moveTo(z, q); } c.strokeStyle = col; c.lineWidth = th; c.lineCap = 'round'; c.stroke(); };
const mix = (a: string, b: string, t: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
const PAINTERS: Record<string, (s: Side) => void> = {
  // 旧小艇：珊瑚底，补过的地方各刷各的色，胶带打叉
  skiff: ({ c, L, p, text, mark }) => {
    band(c, -1, L + 1, -1, 2, p.hull); for (let i = 0; i < 9; i++) { c.globalAlpha = 0.1; band(c, i * 0.62 - 0.2, i * 0.62 + 0.24, -1, 2, i % 2 ? '#ffffff' : '#7a1020'); } c.globalAlpha = 1;
    const patch = (pts: number[][], col: string, hi: string) => { poly(c, pts); c.fillStyle = 'rgba(40,10,20,0.35)'; c.save(); c.translate(0.012, -0.014); c.fill(); c.restore(); c.fillStyle = col; c.fill(); c.strokeStyle = hi; c.lineWidth = 0.012; c.stroke(); pts.forEach((q, i) => { const n = pts[(i + 1) % pts.length], cx = pts.reduce((a, b) => a + b[0], 0) / pts.length, cy = pts.reduce((a, b) => a + b[1], 0) / pts.length, m = Math.max(2, Math.round(Math.hypot(n[0] - q[0], n[1] - q[1]) / 0.12)); for (let k = 0; k < m; k++) { const x = q[0] + ((n[0] - q[0]) * k) / m, y = q[1] + ((n[1] - q[1]) * k) / m; circle(c, x + (cx - x) * 0.07, y + (cy - y) * 0.09, 0.0095, FOAM); } }); };
    patch([[1.5, 0.1], [2.36, 0.07], [2.42, 0.44], [1.56, 0.48]], p.a, mix(p.a, '#ffffff', 0.4)); patch([[3.66, 0.02], [4.5, 0.05], [4.46, 0.34], [3.7, 0.36]], p.b, mix(p.b, '#ffffff', 0.5)); patch([[2.24, -0.02], [2.72, -0.02], [2.7, 0.22], [2.28, 0.25]], '#2E6BFF', '#9DB8FF');
    band(c, -1, L + 1, -1, 0.045, p.bottom); band(c, -1, L + 1, 0.045, 0.082, p.trim); text('HW 001', 0.98, 0.36, 0.13, { fill: p.trim, w: 1.3 });
    for (const [n, z, y, r] of [['smile', 3.1, 0.24, 0.17], ['fm', 1.98, 0.27, 0.19], ['cross', 3.36, 0.06, 0.13], ['pine', 4.16, 0.21, 0.13], ['cat', 2.86, 0.4, 0.085], ['bolt', 3.44, 0.36, 0.1], ['wave', 4.74, 0.22, 0.11], ['heart', 1.33, 0.2, 0.07]] as const) mark(z, y, r, STICK[n]);
  },
  // 日光艇：一层层的日出色带从船尾扫到船头
  sunrunner: ({ c, L, p, text, mark }) => {
    band(c, -1, L + 1, -1, 3, p.hull); const cs = [p.b, '#FF9A3D', p.a, PINK, GRAPE]; cs.forEach((col, i) => { c.beginPath(); const y = 0.86 - i * 0.135; c.moveTo(L + 1, y); c.bezierCurveTo(L * 0.6, y, L * 0.52, y - 0.34 + i * 0.02, L * 0.1 - i * 0.12, 0.1 + 0.02 * i); c.lineTo(L * 0.1 - i * 0.12, -0.2); c.lineTo(L + 1, -0.2); c.closePath(); c.fillStyle = col; c.fill(); });
    band(c, -1, L + 1, -1, 0.05, p.bottom); band(c, -1, L + 1, 0.05, 0.1, FOAM); text('SUNRUNNER', L * 0.27, 0.76, 0.24, { fill: p.trim, w: 1.5, skew: 0.2 }); mark(L * 0.86, 0.4, 0.24, STICK.sun);
  },
  // 巡演船：葡萄紫，一整舷的均衡器
  roadie: ({ c, L, p, text, mark }) => {
    band(c, -1, L + 1, -2, 4, p.hull); slash(c, L * 0.03, L * 0.1, -0.2, 4, p.a, 0.55); slash(c, L * 0.16, L * 0.022, -0.2, 4, p.b, 0.55); const cs = [p.a, '#FF7A5C', p.b, VOLT, AQUA, '#19A9E8']; bars(c, L * 0.24, L * 0.99, 46, (i) => 0.12 + 0.5 * Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.37 + 1)) + 0.14 * Math.abs(Math.sin(i * 2.3)), (i) => cs[Math.floor((i / 46) * cs.length)], 0.62, 0.38, false);
    band(c, -1, L + 1, -2, 0.12, p.bottom); band(c, -1, L + 1, 0.12, 0.2, FOAM); text('ROADIE', L * 0.33, 1.42, 0.5, { fill: FOAM, w: 1.6, skew: 0.2 }); mark(L * 0.62, 1.42, 0.3, STICK.nine); mark(L * 0.68, 1.36, 0.22, STICK.vinyl);
  },
  // 水翼船：荧光黄撞墨蓝，全是速度线
  skimmer: ({ c, L, p, text }) => {
    band(c, -1, L + 1, -2, 3, p.hull); for (let i = 0; i < 6; i++) slash(c, L * 0.42 + i * 0.86, 0.5 - i * 0.05, -2, 3, p.trim, 1.5); band(c, L * 0.8, L + 1, -2, 3, p.trim); slash(c, L * 0.76, 0.6, -2, 3, p.trim, 1.5); slash(c, L * 0.05, 0.22, -2, 3, p.a, 1.5); slash(c, L * 0.09, 0.1, -2, 3, p.b, 1.5); text('HOLD ON', L * 0.27, 0.62, 0.34, { fill: p.trim, w: 1.6, skew: 0.45 }); text('09', L * 0.88, 0.58, 0.42, { fill: p.hull, w: 1.7, skew: 0.45 }); band(c, -1, L + 1, -2, 0.08, p.bottom);
  },
  // 主舞台：墨蓝大船，一条彩虹从船头扫到船尾翘起来
  mainstage: ({ c, L, p, text, mark }) => {
    band(c, -1, L + 1, -3, 6, p.hull); const cs = [p.a, SUN, VOLT, AQUA, GRAPE, PINK]; cs.forEach((col, i) => { const o = i * 0.2; c.beginPath(); c.moveTo(-1, 1.02 + o); c.lineTo(L * 0.52, 1.02 + o); c.bezierCurveTo(L * 0.72, 1.02 + o, L * 0.76, 2.4 + o, L * 0.98, 2.9 + o); c.lineTo(L * 1.1, 3 + o); c.strokeStyle = col; c.lineWidth = 0.205; c.lineCap = 'butt'; c.stroke(); });
    band(c, -1, L + 1, -3, 0.2, p.bottom); band(c, -1, L + 1, 0.2, 0.34, FOAM); text('HOOKWAVE', L * 0.3, 2.5, 0.62, { fill: FOAM, w: 1.5, skew: 0.2 }); mark(L * 0.8, 1.2, 0.5, (g) => { g.save(); hookMark(g, FOAM, 0.2); g.restore(); });
    for (let i = 0; i < 9; i++) { circle(c, L * 0.14 + i * 1.5, 0.72, 0.17, FOAM); circle(c, L * 0.14 + i * 1.5, 0.72, 0.12, '#0A1830'); }
  },
};
/** 尾板：追尾镜头里一直看着的那一面，单独画。x 自船中向右，y 与船身坐标相同，b 为半宽 */
type Stern = { c: C; b: number; p: Livery; y1: number; text(s: string, x: number, y: number, h: number, o?: Parameters<typeof letters>[5]): void; mark(x: number, y: number, r: number, f: (c: C) => void): void };
const STERNS: Record<string, (s: Stern) => void> = {
  skiff: ({ c, b, p, text, mark }) => {
    band(c, -b, b, -1, 2, p.hull); poly(c, [[-b, -0.4], [-b * 0.42, -0.4], [-b * 0.3, 0.7], [-b, 0.7]]); c.fillStyle = p.a; c.fill(); poly(c, [[b, 0.3], [b * 0.5, 0.34], [b * 0.44, 0.7], [b, 0.7]]); c.fillStyle = p.b; c.fill(); band(c, -b, b, -1, 0.045, p.bottom); band(c, -b, b, 0.045, 0.082, p.trim);
    mark(-b * 0.68, 0.3, 0.15, STICK.wave); mark(b * 0.7, 0.2, 0.12, STICK.smile); text('LUCKY', b * 0.68, 0.42, 0.07, { fill: NAVY, w: 1.6 });
  },
  sunrunner: ({ c, b, p, text }) => {
    const cs = [p.b, '#FF9A3D', p.a, PINK, GRAPE]; band(c, -b, b, -1, 3, p.hull); cs.forEach((col, i) => band(c, -b, b, -0.2, 0.62 - i * 0.12, col)); band(c, -b, b, -1, 0.05, p.bottom); band(c, -b, b, 0.05, 0.1, FOAM);
    c.save(); c.beginPath(); c.rect(-b, 0.1, b * 2, 2); c.clip(); circle(c, 0, 0.3, 0.42, FOAM); circle(c, 0, 0.3, 0.38, SUN); for (let i = 0; i < 4; i++) band(c, -0.5, 0.5, 0.12 + i * 0.085, 0.14 + i * 0.085, CORAL); c.restore(); text('SUNRUNNER', 0, 0.795, 0.15, { fill: CORAL, w: 1.6, skew: 0.2 });
  },
  roadie: ({ c, b, p, text }) => {
    band(c, -b, b, -2, 4, p.hull); const cs = [p.a, '#FF7A5C', p.b, VOLT, AQUA, '#19A9E8']; bars(c, -b * 0.96, b * 0.96, 25, (i) => 0.16 + 0.62 * Math.pow(Math.cos(((i - 12) / 12) * 1.35), 2) * (0.6 + 0.4 * Math.abs(Math.sin(i * 1.9))), (i) => cs[Math.min(5, Math.floor(Math.abs(i - 12) / 2.1))], 0.62, 0.32, false);
    band(c, -b, b, -2, 0.12, p.bottom); band(c, -b, b, 0.12, 0.2, FOAM); text('ROADIE', 0, 1.7, 0.4, { fill: SUN, out: NAVY, ow: 0.9, w: 1.7, skew: 0.2, fit: b * 1.5 });
  },
  skimmer: ({ c, b, p, text }) => { band(c, -b, b, -2, 3, p.trim); band(c, -b, b, -2, 0.08, p.bottom); text('09', 0, 0.55, 0.36, { fill: p.hull, w: 1.8, skew: 0.3, fit: b * 1.3 }); },
  mainstage: ({ c, b, p, text, mark, y1 }) => {
    band(c, -b, b, -3, 6, p.hull); const cs = [p.a, SUN, VOLT, AQUA, GRAPE, PINK]; for (const s of [-1, 1]) cs.forEach((col, i) => { c.beginPath(); const o = i * 0.17; c.moveTo(s * b * 1.02, 2.75 - o * 0.2 + (i - 3) * 0.17); c.bezierCurveTo(s * b * 0.7, 2.4 + (i - 3) * 0.17, s * (b * 0.42 + (3 - i) * 0.17), 1.6, s * (b * 0.24 + (3 - i) * 0.17), -0.4); c.strokeStyle = col; c.lineWidth = 0.18; c.stroke(); });
    band(c, -b, b, -3, 0.2, p.bottom); band(c, -b, b, 0.2, 0.34, FOAM); mark(0, 1.02, 0.62, (g) => hookMark(g, SUN, 0.2)); text('HOOKWAVE', 0, Math.min(2.05, y1 - 0.6), 0.5, { fill: AQUA, w: 1.6, skew: 0.2, fit: b * 1.05 });
  },
};
/** 画布自上而下三条：右舷、左舷、尾板；贴图坐标 v 相应是 2/3~1、1/3~2/3、0~1/3 */
export function liveryTexture(id: string, B: LiveryBox, p: Livery, W = 2048): THREE.CanvasTexture {
  const cv = document.createElement('canvas'), h = W / 4, H = h * 3; cv.width = W; cv.height = H; const c = cv.getContext('2d')!, L = B.z1 - B.z0, D = B.y1 - B.y0, f = PAINTERS[id], g = STERNS[id];
  const at = (row: number, w: number, x0: number, draw: (put: (x: number, y: number, sx: number, k: () => void) => void) => void) => { c.save(); c.beginPath(); c.rect(0, row * h, W, h); c.clip(); c.translate(0, (row + 1) * h); c.scale(W / w, -h / D); c.translate(-x0, -B.y0); draw((x, y, sx, k) => { c.save(); c.translate(x, y); c.scale(sx, 1); k(); c.restore(); }); c.restore(); };
  for (const port of [false, true]) at(port ? 1 : 0, L, 0, (put) => { const s = port ? 1 : -1; f?.({ c, L, B, p, port, text: (t, z, y, hh, o) => put(z, y, s, () => { c.scale(-1, 1); letters(c, t, 0, 0, -hh, { ...o }); }), mark: (z, y, r, k) => put(z, y, s, () => { c.scale(r, r); k(c); }) }); });
  at(2, B.bw, -B.bw / 2, (put) => g?.({ c, b: B.bw / 2, p, y1: B.y1, text: (t, x, y, hh, o) => put(x, y, -1, () => letters(c, t, 0, 0, -hh, { ...o })), mark: (x, y, r, k) => put(x, y, 1, () => { c.scale(r, r); k(c); }) }));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
