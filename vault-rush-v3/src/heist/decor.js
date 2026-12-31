// 墙上和墙根的陈设：画框、海报、挂钟、告示、灭火器、排队护栏、窗。只挂在前面没有货物的墙面上，离墙不超过 0.3m。
// 图案都在一张图集里，画框、图案、支架合成一个网格。
import * as THREE from 'three';
import { Kit, quad, tube, starPts, soft } from '../art/kit.js';
import { box, cyl, sphere, lathe } from './lite.js';
import { ToyMaterial, textTex } from '../art/materials.js';
import { FONT } from '../core/fonts.js';
import { tr } from '../i18n.js';
import { ECO, FACE_VALUE } from '../data/tune/eco.js';
import { makeRng, money } from '../core/util.js';
import { mix } from './looks.js';
import { Chunks } from './walls.js';
import { nearWindow } from './chase/stageArt.js';
import { spanOf } from './rooms/areas.js';

const N = 1024, Q = 256, PI = Math.PI, BRASS = '#d9a441', INK = '#2a1d1a';
// 图集 4×4：0~3 风景 4 证书 5~7 海报 8 地图 9 钟面 10 金价牌 11 日历 12 营业时间 13 出口 14 人像 15 徽章；左上角 8px 留白
function atlas(g) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); const cell = (i, fn) => { g.save(); g.translate((i % 4) * Q, (i >> 2) * Q); g.beginPath(); g.rect(i ? 2 : 10, i ? 2 : 10, Q - (i ? 4 : 12), Q - (i ? 4 : 12)); g.clip(); fn(); g.restore(); }, R = makeRng(5), sky = (a, b) => { const l = g.createLinearGradient(0, 0, 0, Q); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, Q, Q); }, txt = (t, x, y, s, c, f = FONT.display, w = 226) => { g.font = `${s}px ${f}`; g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, w); }, hill = (y, a, c, p) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, Q); for (let x = 0; x <= Q; x += 8) g.lineTo(x, y + Math.sin(x * 0.02 + p) * a + Math.sin(x * 0.053 + p * 2) * a * 0.4); g.lineTo(Q, Q); g.fill(); };
  cell(0, () => { sky('#f0a860', '#f7e0b0'); g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(170, 90, 26, 0, 7); g.fill(); hill(130, 20, '#8fae9a', 0); hill(165, 14, '#4f8a78', 2); hill(205, 8, '#2f5f58', 4); });
  cell(1, () => { sky('#3f7f96', '#d8ecdc'); hill(110, 34, '#dfe8e2', 1); hill(140, 26, '#7fa8a8', 3); g.fillStyle = '#2f6f86'; g.fillRect(0, 180, Q, 80); g.fillStyle = '#f4f0dc'; g.beginPath(); g.moveTo(120, 188); g.lineTo(120, 128); g.lineTo(160, 184); g.fill(); g.fillStyle = '#b4452c'; g.fillRect(96, 188, 66, 9); });
  cell(2, () => { sky('#6a2f42', '#d9785a'); hill(150, 18, '#4a2236', 1.2); for (let i = 0; i < 9; i++) { g.fillStyle = '#2c1626'; const h = 40 + R() * 80; g.fillRect(i * 30, Q - h - 20, 26, h + 30); g.fillStyle = '#ffcf6b'; for (let j = 0; j < 6; j++) if (R() < 0.5) g.fillRect(i * 30 + 5 + (j % 2) * 10, Q - h + ((j / 2) | 0) * 18, 6, 8); } });
  cell(3, () => { sky('#efe4c8', '#dcc79a'); g.fillStyle = '#2f6a5a'; g.fillRect(104, 140, 50, 80); for (let i = 0; i < 8; i++) { g.fillStyle = ['#d9583a', '#f0b04a', '#e58a7a', '#fff3d8'][i % 4]; g.beginPath(); g.arc(128 + Math.cos(i * 0.8) * 52, 96 + Math.sin(i * 0.8) * 38, 24, 0, 7); g.fill(); } });
  cell(4, () => { sky('#fbf2da', '#efdfb8'); g.strokeStyle = '#b48a3c'; g.lineWidth = 6; g.strokeRect(16, 16, Q - 32, Q - 32); txt(tr('荣誉证书', 'Certificate'), 128, 74, 44, '#a8322a', FONT.display, 196); g.fillStyle = '#c9b48a'; for (let i = 0; i < 4; i++) g.fillRect(52, 112 + i * 20, 152 - (i === 3 ? 60 : 0), 7); g.fillStyle = '#d9412c'; g.beginPath(); g.arc(186, 198, 24, 0, 7); g.fill(); });
  cell(5, () => { sky('#e84a2c', '#c9331c'); g.fillStyle = '#ffc93d'; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(128, 176); g.arc(128, 176, 300, (i * PI) / 7, (i * PI) / 7 + 0.2); g.fill(); } g.fillStyle = '#fff3d2'; g.beginPath(); g.arc(128, 170, 58, 0, 7); g.fill(); txt(tr('存款', 'SAVE UP'), 128, 48, 62, '#fff3d2'); txt(tr('有礼', 'GIFT'), 128, 172, 50, '#d2381c', FONT.display, 100); });
  cell(6, () => { sky('#1f6f6b', '#164f50'); txt(tr('贵重物品', 'VALUABLES'), 128, 52, 48, '#fff0cc'); txt(tr('请看管好', 'Watch yours'), 128, 104, 48, '#ffc93d'); g.fillStyle = '#ffc93d'; g.beginPath(); g.roundRect(72, 156, 112, 74, 12); g.fill(); g.strokeStyle = '#ffc93d'; g.lineWidth = 13; g.beginPath(); g.arc(128, 158, 31, PI, 0); g.stroke(); g.fillStyle = '#164f50'; g.beginPath(); g.arc(128, 188, 12, 0, 7); g.fill(); g.fillRect(122, 190, 12, 24); });
  cell(7, () => { sky('#ffc23d', '#f0a030'); txt(tr('黄金', 'GOLD'), 128, 58, 74, '#8a2413'); txt(tr('只涨不跌', 'Only goes up'), 128, 122, 46, '#8a2413'); g.strokeStyle = '#c9331c'; g.lineWidth = 12; g.beginPath(); g.moveTo(36, 226); g.lineTo(92, 184); g.lineTo(136, 206); g.lineTo(216, 160); g.stroke(); });
  cell(8, () => { sky('#d9e2cc', '#cfd8bc'); g.strokeStyle = '#fbf5e4'; g.lineWidth = 11; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, 28 + i * 52); g.lineTo(Q, 14 + i * 56); g.moveTo(30 + i * 50, 0); g.lineTo(16 + i * 56, Q); g.stroke(); } g.fillStyle = '#7fb0b4'; g.beginPath(); g.moveTo(0, 190); g.quadraticCurveTo(120, 150, Q, 214); g.lineTo(Q, 240); g.quadraticCurveTo(120, 180, 0, 220); g.fill(); g.fillStyle = '#d9412c'; g.beginPath(); g.arc(150, 96, 12, 0, 7); g.fill(); });
  cell(9, () => { g.fillStyle = '#fbf2dc'; g.fillRect(0, 0, Q, Q); g.strokeStyle = INK; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; g.lineWidth = i % 3 ? 6 : 13; g.beginPath(); g.moveTo(128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); g.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106); g.stroke(); } g.lineWidth = 13; g.beginPath(); g.moveTo(128, 128); g.lineTo(166, 86); g.stroke(); g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(66, 82); g.stroke(); g.fillStyle = '#d9412c'; g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill(); });
  cell(10, () => { sky('#20302e', '#182422'); txt(tr('今日金价', 'Gold today'), 128, 40, 42, '#ffe2a0'); g.textAlign = 'left'; [tr('买入 ', 'Buy ') + money(FACE_VALUE.gold - ECO.goldSpread), tr('卖出 ', 'Sell ') + money(FACE_VALUE.gold + ECO.goldSpread), tr('手续 随缘', 'Fee: who knows')].forEach((t, i) => txt(t, 128, 98 + i * 52, 38, i === 2 ? '#8fd8b4' : '#ff8a4a')); });
  cell(11, () => { sky('#fbf6e8', '#f1e8d2'); g.fillStyle = '#d9412c'; g.fillRect(0, 0, Q, 78); txt(tr('发薪日', 'PAYDAY'), 128, 42, 52, '#fff3d2'); txt('15', 128, 166, 128, INK, FONT.num); });
  cell(12, () => { sky('#fbf6e8', '#f1e8d2'); g.strokeStyle = '#1f6f6b'; g.lineWidth = 10; g.strokeRect(12, 12, 232, 232); txt(tr('营业时间', 'HOURS'), 128, 62, 48, '#1f6f6b'); txt('9:00-17:00', 128, 128, 50, INK, FONT.num); txt(tr('劫匪恕不接待', 'No robbers, please'), 128, 196, 32, '#d9412c'); });
  cell(13, () => { sky('#1f9a62', '#17804f'); txt(tr('出口', 'EXIT'), 88, 128, 74, '#f4fff4', FONT.display, 140); g.strokeStyle = '#f4fff4'; g.lineWidth = 15; g.lineJoin = 'round'; g.beginPath(); g.moveTo(170, 128); g.lineTo(230, 128); g.moveTo(204, 98); g.lineTo(232, 128); g.lineTo(204, 158); g.stroke(); });
  cell(14, () => { sky('#6a4a34', '#3a261c'); g.fillStyle = '#2c3a4a'; g.beginPath(); g.ellipse(128, 250, 88, 80, 0, 0, 7); g.fill(); g.fillStyle = '#e8b890'; g.beginPath(); g.ellipse(128, 118, 46, 56, 0, 0, 7); g.fill(); g.fillStyle = '#e9e2d0'; g.beginPath(); g.ellipse(128, 74, 52, 26, 0, 0, 7); g.fill(); g.fillStyle = '#c8bca4'; g.fillRect(104, 138, 48, 11); g.fillStyle = '#fff3d8'; g.beginPath(); g.moveTo(110, 180); g.lineTo(146, 180); g.lineTo(128, 216); g.fill(); g.fillStyle = '#c9331c'; g.fillRect(121, 184, 14, 40); });
  cell(15, () => { g.fillStyle = '#5a1a14'; g.fillRect(0, 0, Q, Q); g.fillStyle = '#f0b848'; g.beginPath(); starPts(96, 42).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](128 + x, 134 - y)); g.fill(); g.strokeStyle = '#f0b848'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); });
}
const _mats = {}; /** 图集材质：低档 512 够了 */ export const decorMat = (tier = 2) => (_mats[tier ? 1024 : 512] ||= (() => { const n = tier ? 1024 : 512, t = textTex(n, n, (g) => { g.save(); g.scale(n / N, n / N); atlas(g); g.restore(); }); t.userData.shared = true; const m = new ToyMaterial({ map: t }); m.userData.shared = true; return m; })());
/** 带图集 uv 的合并器：普通零件指向白块，pic(i) 指向第 i 格 */
class PicKit extends Kit {
  constructor(o) { super(o); this.uv = []; }
  add(g, c, s, o = {}) { const n = g.attributes.position.count, u = o.uvs; super.add(g, c, s, o); for (let i = 0; i < n; i++) u ? this.uv.push(u[i * 2], u[i * 2 + 1]) : this.uv.push(4 / N, 1 - 4 / N); return this; }
  geometry() { const g = super.geometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
  /** 图案面片；round 为圆形（钟面） */
  pic(i, w, h, o = {}, surf = [0.5, 0, 0]) { const a = w / h, m = 6, W = Q - m * 2, uw = a >= 1 ? W : W * a, uh = a >= 1 ? W / a : W, x = (i % 4) * Q + Q / 2, y = (i >> 2) * Q + Q / 2, U = (s) => (x + s * uw * 0.5) / N, V = (t) => 1 - (y - t * uh * 0.5) / N; if (o.round) { const g = new THREE.CircleGeometry(w / 2, 28), u = []; const P = g.attributes.position; for (let k = 0; k < P.count; k++) u.push(U((P.getX(k) / w) * 2), V((P.getY(k) / h) * 2)); return this.add(g, '#fff', surf, { ao: 0, ...o, uvs: u }); } return this.add(quad(w, h), '#fff', surf, { ao: 0, ...o, uvs: [U(-1), V(1), U(1), V(1), U(-1), V(-1), U(1), V(-1)] }); }
}

// 各家挂什么：矮墙、临街高墙、内侧高墙
const HANG = [
  { low: ['f0', 'p12', 'f3'], front: ['win', 'p5', 'win', 'clock', 'win', 'p11'], back: ['f1'] },
  { low: ['f1', 'p6', 'f0', 'p12'], front: ['win', 'clock', 'win', 'p5'], back: ['f0', 'p8', 'f14', 'p10'] },
  { low: ['f2', 'f3', 'f14'], front: ['win', 'f2', 'win', 'clock'], back: ['F2', 'F3'] },
  { low: ['p10', 'f0', 'p12', 'f1'], front: ['win', 'p10', 'win', 'clock', 'win', 'p7'], back: ['f8', 'f14', 'f4', 'F1'] },
  { low: ['f3', 'f14', 'f1', 'f0'], front: ['F0', 'win', 'F2', 'win', 'clock'], back: ['F3', 'F1'] },
  { low: ['f15', 'f14', 'p7', 'f4'], front: ['F15', 'win', 'clock', 'win', 'F15', 'win'], back: ['F14', 'f4', 'F15'] },
];
/** plan：摆放方案；家具、货架挡住的墙面和挂了真名画的地方不再挂东西 */
export function buildDecor(G, pal, L, skin, tier, plan) {
  const C = new Chunks(PicKit, tier > 1 ? 16 : 34, { ao: 0.12 }), H = HANG[skin], dark = L.dark, frameC = ['#8a4e2c', BRASS, BRASS, '#3a2a22', BRASS, BRASS][skin], count = { low: 0, front: 0, back: 0 };
  const WH = skin === 5 ? '#ece2cc' : mix(pal.wall2, '#ffffff', 0.3), glass = dark ? '#33486e' : { 0: '#ffb070', 1: '#ffc890', 2: '#3c4a74', 3: '#ffd9b4', 4: '#a4bcb8', 5: '#ffc494' }[skin];
  const frame = (k, i, w, h, y, z, c = frameC) => { for (const [a, b, s, t] of [[0, h / 2, w + 0.1, 0.075], [0, -h / 2, w + 0.1, 0.075], [w / 2, 0, 0.075, h], [-w / 2, 0, 0.075, h]]) k.add(box(s, t, 0.07, 0.02), c, c === BRASS ? 'brass' : 'polished', { x: a, y: y + b, z: z + 0.035 }); k.pic(i, w - 0.05, h - 0.05, { y, z: z + 0.03 }, [0.42, 0, 0]); };
  const put = { // 每样东西在自己的坐标里画：原点在墙面地脚，+Z 朝外
    f: (k, i, y) => { frame(k, i, 0.72, 0.52, y, 0); }, F: (k, i, y) => { frame(k, i, 1.35, 0.86, y, 0); k.add(cyl(0.035, 0.035, 0.6, 10, 0.01), BRASS, 'brass', { y: y + 0.6, z: 0.13, rz: PI / 2 }); k.add(box(0.5, 0.015, 0.03, 0), dark ? '#5a4a3a' : '#fff0c8', dark ? 'satin' : 'glow', { y: y + 0.565, z: 0.13, ao: 0 }); k.both((q, s) => q.add(tube([[0.2 * s, y + 0.5, 0.01], [0.2 * s, y + 0.62, 0.06], [0.2 * s, y + 0.6, 0.13]], 0.01, 5, 5), BRASS, 'brass')); },
    p: (k, i, y) => { k.add(box(0.62, 0.62, 0.03, 0.008), '#fbf2dc', 'satin', { y, z: 0.015 }); k.pic(i, 0.56, 0.56, { y, z: 0.034 }); },
    clock: (k, _i, y) => { k.add(lathe([[0, 0], [0.36, 0], [0.38, 0.05], [0.34, 0.09], [0.3, 0.05], [0, 0.05]], 28, 0.012), BRASS, 'brass', { y, rx: PI / 2 }); k.pic(9, 0.6, 0.6, { y, z: 0.056, round: true }, [0.3, 0, 0]); },
    win: (k, _i, y) => { k.add(box(1.5, 0.94, 0.05, 0.015), WH, 'satin', { y, z: 0.02 }); for (const a of [-0.35, 0.35]) { k.add(quad(0.62, 0.78), (x, yy) => mix(glass, '#fff6e0', Math.max(0, 0.5 - (yy - y))), dark ? [0.1, 0, 0.12] : [0.12, 0, 0.55], { x: a, y, z: 0.05, ao: 0 }); k.add(box(0.62, 0.03, 0.03, 0), WH, 'satin', { x: a, y: y + 0.12, z: 0.06 }); } k.add(box(1.66, 0.07, 0.17, 0.02), WH, 'satin', { y: y - 0.5, z: 0.08 }); k.both((q, s) => q.add(soft(0.2, 0.98, 0.09, 0.04, 1), pal.trim, 'velvet', { x: 0.72 * s, y: y + 0.02, z: 0.08 })); k.add(box(1.72, 0.05, 0.05, 0.015), BRASS, 'brass', { y: y + 0.5, z: 0.1 }); },
    ext: (k) => { k.add(cyl(0.085, 0.085, 0.36, 12, 0.03), '#dd3a22', 'paint', { y: 0.62, z: 0.12 }); k.add(cyl(0.03, 0.03, 0.08, 8, 0.01), INK, 'satin', { y: 0.84, z: 0.12 }); k.add(box(0.14, 0.03, 0.04, 0.01), INK, 'satin', { y: 0.89, z: 0.13 }); k.add(tube([[0.03, 0.85, 0.13], [0.13, 0.78, 0.15], [0.12, 0.55, 0.16]], 0.014, 6, 5), INK, 'rubber'); k.add(box(0.16, 0.08, 0.02, 0.005), '#fbf2dc', 'satin', { y: 0.62, z: 0.2 }); },
    rope: (k) => { k.both((q, s) => { q.add(cyl(0.13, 0.12, 0.035, 14, 0.01), BRASS, 'brass', { x: 0.72 * s, y: 0.018, z: 0.17 }); q.add(cyl(0.022, 0.022, 0.78, 8, 0.004), BRASS, 'brass', { x: 0.72 * s, y: 0.41, z: 0.17 }); q.add(sphere(0.045, 10, 7), BRASS, 'brass', { x: 0.72 * s, y: 0.84, z: 0.17 }); }); k.add(tube([[-0.72, 0.76, 0.17], [-0.36, 0.6, 0.18], [0, 0.55, 0.18], [0.36, 0.6, 0.18], [0.72, 0.76, 0.17]], 0.028, 14, 6), '#b4281c', 'velvet'); },
  };
  const hang = (s, x, z, ry, y) => { const m = /^([a-zA-Z]+?)(\d*)$/.exec(s); C.at(x, z).at({ x, z, ry }, (k) => put[m[1]](k, +m[2] || 0, y)); };
  const free = (cx, cz) => { const c = G.at(cx, cz); return '.;:'.includes(c) && c !== ' ' && !(G.map.cams || []).some((m) => m[0] === cx && m[1] === cz); };
  /** 墙面这一段前面有没有家具、货架挡着：[x0,z0,x1,z1] 是贴墙的一条，h 是要挂的东西下沿 */
  const arts = (plan?.loot || []).filter((l) => l.kind === 'art'), bare = (x0, z0, x1, z1, h) => !arts.some((a) => a.x + 0.72 > x0 && a.x - 0.72 < x1 && a.z + 0.72 > z0 && a.z - 0.72 < z1) && !G.solids.some((o) => o.tag === 'prop' && (o.h ?? 2) > h && o.x0 < x1 && o.x1 > x0 && o.z0 < z1 && o.z1 > z0);
  // 裂缝和猫头门那一格墙面空着，不挂东西
  const holes = [...(G.map.cracks || []), ...(G.map.cat ? [{ at: G.map.cat.at, dir: 'v' }] : [])].map((c) => spanOf(G, c)), bored = (x, z, r) => holes.some((q) => x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r);
  for (const w of G.map.crane ? [] : G.walls) { // 吞金港的墙是露天的围墙，外头下着雨：画框、挂钟、窗都不挂
    if (w.type !== '#') continue;
    if (w.dir === 'h') {
      const kind = w.tall === 1 ? 'front' : w.tall === 2 ? 'back' : 'low', y = w.tall === 1 ? 1.42 : w.tall === 2 ? 1.72 : 0.7;
      for (let i = w.a; i <= w.b; i++) {
        if (!free(i, w.j + 1) || G.at(i, w.j) !== '#') continue; const x = G.X(i); if (nearWindow(G, w.j, x) || bored(x, w.z1, kind === 'low' ? 0.5 : 0.9)) continue; if (x < w.x0 + 0.9 || x > w.x1 - 0.9) continue; if (!bare(x - (kind === 'low' ? 0.42 : 0.8), w.z1, x + (kind === 'low' ? 0.42 : 0.8), w.z1 + 0.75, y - 0.45)) continue; const L2 = H[kind], n = count[kind]++; if (kind === 'low' && n % 2) continue;
        hang(L2[(kind === 'low' ? n / 2 : n) % L2.length], x, w.z1 + (kind === 'low' ? 0.045 : -0.012), 0, y);
        if (kind === 'front' && n % 2 === 0 && tier > 0 && bare(x - 1.7, w.z1, x + 1.7, w.z1 + 1.1, 0)) hang('rope', x, w.z1, 0, 0); else if (kind !== 'low' && n % 5 === 3 && bare(x + 0.7, w.z1, x + 1.15, w.z1 + 0.5, 0)) hang('ext', x + 0.92, w.z1, 0, 0);
      }
    } else for (let i = w.a; i <= w.b; i++) { // 竖墙两面：隔一格挂一幅小画，斜着也看得到
      if ((i + w.j) % 2 || tier === 0) continue; const z = G.Z(i); if (bored(w.x1, z, 0.5) || z < w.z0 + 0.8 || z > w.z1 - 0.8) continue;
      for (const s of [1, -1]) if (free(w.j + s, i) && G.at(w.j, i) === '#' && bare(...(s > 0 ? [w.x1, z - 0.42, w.x1 + 0.75, z + 0.42] : [w.x0 - 0.75, z - 0.42, w.x0, z + 0.42]), 0.3)) { const n = count.low++; hang(H.low[n % H.low.length], (s > 0 ? w.x1 : w.x0) + s * 0.045, z, (s * PI) / 2, 0.7); }
    }
  }
  for (const m of G.marks.E || []) { const s = m.cx === 0 ? 1 : -1, w = G.walls.find((q) => q.dir === 'v' && q.j === m.cx && q.type === '#' && Math.abs(q.z1 - (m.z - 1)) < 0.4); if (w) C.at(m.x, w.z1).at({ x: s > 0 ? w.x1 + 0.05 : w.x0 - 0.05, y: 0.98, z: w.z1 - 0.62, ry: (s * PI) / 2 }, (k) => { k.add(box(0.72, 0.3, 0.05, 0.015), '#12603c', 'satin'); k.pic(13, 0.66, 0.26, { z: 0.028 }, [0.5, 0, dark ? 1.6 : 0.8]); }); }
  const group = new THREE.Group(); group.add(...C.meshes(decorMat(tier), { cast: tier > 1 })); for (const m of group.children) m.name = 'decor'; return group;
}
