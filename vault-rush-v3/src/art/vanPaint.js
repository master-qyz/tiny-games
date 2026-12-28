// 整车涂装：五档称号各一套配色与贴花图集。配色写进共享的 C（建模时按它上色），图集里是车身上所有的字、火焰、警示纹和徽记。
import * as THREE from 'three';
import { Sheet, panel, rect2, lodKey } from './carkit.js';
import { textTex, texMat, fitText } from './materials.js';
import { FONT } from '../core/fonts.js';
import { EN, L, Z } from '../i18n.js';
import { makeRng } from '../core/util.js';

/**
 * 每档的颜色。red/dk 下半身与它的暗面，cream 上半身，roof 车顶，chr 镀件（金档换成金），tail 尾门框上下，in/pad 尾门内侧，
 * stripe 车顶条纹，visor 遮阳檐，box/lid 货箱与盖，top 高顶与厢体，plate/rivet 钢板，hz 警示黄，blade 铲，rim/ring 轮毂，fin 尾翼，pipe 排气
 */
const PAINTS = [
  { red: '#e8401f', dk: '#9c2713', cream: '#fbecc9', roof: '#fbecc9', chr: '#eef2f2', stripe: '#e8401f', visor: '#e8401f', tailU: '#fbecc9', tailL: '#e8401f', in: '#ecd9ae', pad: '#c9aa72', padL: '#a86f3e', box: '#1f7a72', lid: '#f3d9a0', top: '#fbecc9', band: '#e8401f', plate: '#a9b7ba', rivet: '#eef2f2', hz: '#ffc21f', blade: '#ffc21f', rim: '#fbeed0', ring: '#ef4a2a', fin: '#e8401f', scar: '#7a2412', sat: '#7b8f92' },
  { red: '#12847a', dk: '#0b4a45', cream: '#fff3d6', roof: '#12847a', chr: '#eef2f2', stripe: '#f0521f', visor: '#f0521f', tailU: '#fff3d6', tailL: '#12847a', in: '#fff0d0', pad: '#f0521f', padL: '#12847a', box: '#12847a', lid: '#f0521f', top: '#12847a', band: '#f0521f', plate: '#c3ced0', rivet: '#ffffff', hz: '#ffc21f', blade: '#ffc21f', rim: '#ffffff', ring: '#f0521f', fin: '#f0521f', scar: '#0c3f3b', sat: '#7b8f92' },
  { red: '#241a1b', dk: '#120c0c', cream: '#e2291a', roof: '#e2291a', chr: '#eef2f2', stripe: '#ffb01f', visor: '#241a1b', tailU: '#e2291a', tailL: '#241a1b', in: '#3a2524', pad: '#e2291a', padL: '#241a1b', box: '#2b2021', lid: '#ff9a1f', top: '#2b2021', band: '#ff9a1f', plate: '#5b6163', rivet: '#ffb01f', hz: '#ffb01f', blade: '#ff9a1f', rim: '#2b2021', ring: '#ff9a1f', fin: '#ff9a1f', scar: '#8d8f8c', sat: '#4c5153' },
  { red: '#434d50', dk: '#262d2f', cream: '#74837f', roof: '#74837f', chr: '#c2cccb', stripe: '#ffc21f', visor: '#ffc21f', tailU: '#74837f', tailL: '#434d50', in: '#59656a', pad: '#ffc21f', padL: '#343c3f', box: '#5d6a4c', lid: '#434d50', top: '#5f6d69', band: '#ffc21f', plate: '#98a5a6', rivet: '#e6ecec', hz: '#ffc21f', blade: '#ffc21f', rim: '#59656a', ring: '#ffc21f', fin: '#ffc21f', scar: '#8a4a2a', sat: '#4a5557' },
  { red: '#1b1412', dk: '#0c0807', cream: '#2a201c', roof: '#231a17', chr: '#ffc647', stripe: '#ffc23a', visor: '#ffc23a', tailU: '#231a17', tailL: '#1b1412', in: '#8d1f1a', pad: '#a92a20', padL: '#6e1512', box: '#231a17', lid: '#ffc23a', top: '#1f1714', band: '#ffc23a', plate: '#3a2d27', rivet: '#ffc647', hz: '#ffc23a', blade: '#ffc23a', rim: '#1b1412', ring: '#ffc23a', fin: '#ffc23a', scar: '#8d8f8c', sat: '#3a2d27' },
];
/** 当前这台车正在用的配色。usePaint 之后同步建模，建完就没人再看它 */
export const C = { ink: '#2a1d1a', gold: '#ffc23a', steel: '#b9c5c7', teal: '#1f6f6b', wood: '#b57a45', rub: '#262022', ...PAINTS[0] };
export const usePaint = (rank) => Object.assign(C, PAINTS[rank] || PAINTS[0]);
export const NEON = '#ffb347';

// ---------------------------------------------------------------- 图集 1024×1280：每档一张
const BODYF = '"Noto Sans SC","PingFang SC","WenQuanYi Zen Hei",sans-serif', NUMF = '"Barlow Condensed",' + BODYF, W = 1024, H = 1280;
const ATLAS = { sign: [0, 0, 1024, 352], kuai: [0, 352, 232, 584], ban: [232, 352, 464, 584], plate: [0, 584, 464, 758], roof: [472, 360, 1016, 760], strip: [0, 776, 1024, 1016], badge: [0, 1024, 256, 1280], care: [264, 1032, 760, 1218], dial: [768, 1024, 1024, 1280] };
const box4 = (n) => { const [a, b, c, d] = ATLAS[n]; return [a, b, c - a, d - b]; };
/** 招牌字：[底边描边, 字, 绶带底, 绶带字] */
const SIGN = [['#ffc23d', '#d93a1c', '#14504f', '#fff3d8'], ['#fff3d6', '#f0521f', '#0b4a45', '#fff3d6'], ['#241a1b', '#ffc23d', '#241a1b', '#ffb01f'], ['#262d2f', '#ffc21f', '#262d2f', '#ffc21f'], ['#5a3c10', '#ffc647', '#ffc23a', '#1b1412']];
/** 一排往后舔的火舌：根在左、尖在右 */
function flames(g, x, y, w, h, lay) {
  const T = [[0.1, 0.5, 0.16], [0.28, 0.92, 0.17], [0.47, 0.66, 0.13], [0.62, 1, 0.18], [0.8, 0.74, 0.14], [0.95, 0.46, 0.12]]; // [高度位置, 伸多长, 粗细]
  for (const [col, len, fat] of lay) {
    g.fillStyle = col; g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + w * 0.1 * len, y); let py = y;
    for (const [cy, l, r] of T) { const Y = y + cy * h, R = r * h * fat, tip = x + w * l * len; g.bezierCurveTo(x + w * 0.16 * len, py, x + w * 0.12 * len, Y - R * 1.1, x + w * 0.3 * l * len, Y - R); g.bezierCurveTo(x + w * 0.55 * l * len, Y - R * 1.1, x + w * 0.72 * l * len, Y + R * 1.3, tip, Y - R * 0.2); g.bezierCurveTo(x + w * 0.7 * l * len, Y + R * 2.1, x + w * 0.4 * l * len, Y + R * 1.5, x + w * 0.17 * len, Y + R * 1.05); py = Y + R * 1.05; }
    g.lineTo(x + w * 0.08 * len, y + h); g.lineTo(x, y + h); g.closePath(); g.fill();
  }
}
const hazard = (g, x, y, w, h, a, b, n = 12) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a; g.fillRect(x, y, w, h); g.fillStyle = b; const s = w / n; for (let i = -2; i < n + 2; i++) { g.beginPath(); g.moveTo(x + i * s, y + h); g.lineTo(x + (i + 0.5) * s, y + h); g.lineTo(x + (i + 0.5) * s + h, y); g.lineTo(x + i * s + h, y); g.closePath(); g.fill(); } g.restore(); };
const crown = (g, x, y, s) => { g.beginPath(); g.moveTo(x - s, y + s * 0.55); g.lineTo(x - s * 1.12, y - s * 0.42); g.lineTo(x - s * 0.5, y + s * 0.02); g.lineTo(x, y - s * 0.78); g.lineTo(x + s * 0.5, y + s * 0.02); g.lineTo(x + s * 1.12, y - s * 0.42); g.lineTo(x + s, y + s * 0.55); g.closePath(); g.fill(); for (const [a, b] of [[-1.12, -0.5], [0, -0.9], [1.12, -0.5]]) { g.beginPath(); g.arc(x + a * s, y + b * s, s * 0.13, 0, 7); g.fill(); } };
const circle = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const scuff = (g, x, y, w, h, n, seed) => { const r = makeRng(seed); g.save(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.globalAlpha = r.range(0.25, 0.8); g.beginPath(); g.arc(x + r() * w, y + r() * h, r.range(1, 6), 0, 7); g.fill(); } g.restore(); };

function drawAtlas(g, rank) {
  const P = PAINTS[rank], [edge, ink, rib, ribT] = SIGN[rank]; g.lineJoin = 'round';
  // 招牌：他们嘴硬说自己是搬家的，所以车上喷的是公司名，不是游戏名
  const firm = L('快搬公司', 'QUICK MOVERS'), gap = L(14, 6), font = FONT.display; g.save(); g.translate(512, 128); g.transform(1, 0, -0.12, 1, 0, 0); fitText(g, firm, 9, 10, 960, 224, { color: edge, stroke: edge, sw: 20, spacing: gap, font }); fitText(g, firm, 0, 0, 960, 224, { color: ink, stroke: ink, sw: 5, spacing: gap, font }); g.restore();
  g.fillStyle = rib; g.beginPath(); g.moveTo(66, 266); g.lineTo(958, 266); g.lineTo(934, 300); g.lineTo(958, 334); g.lineTo(66, 334); g.lineTo(90, 300); g.closePath(); g.fill(); g.strokeStyle = rank === 4 ? '#1b1412' : '#ffc23d'; g.lineWidth = 3; g.beginPath(); g.moveTo(104, 275); g.lineTo(920, 275); g.moveTo(104, 325); g.lineTo(920, 325); g.stroke();
  fitText(g, [L('专业搬运 · 随叫随到 · 不问来路', 'ANY TIME · NO QUESTIONS ASKED'), L('超速搬运 · 弯道不减速', 'FAST MOVES · NO BRAKES'), L('改装猛兽 · 请勿跟车', 'HEAVILY MODIFIED · KEEP BACK'), L('重甲押运 · 请勿靠近', 'ARMORED · STAY CLEAR'), L('传说中的那一辆', 'THE LEGEND ITSELF')][rank], 512, L(302, 303), 780, L(38, 50), { color: ribT, font: L(BODYF, NUMF), weight: 700, spacing: L(0, 3) });
  if (rank === 3) scuff(g, 0, 0, 1024, 352, 160, 3);
  // 尾门大字、车牌
  const dc = ['#fff3d8', '#fff3d8', '#ffb01f', '#ffc21f', '#ffc647'][rank]; if (!EN) { fitText(g, Z('快'), 116, 472, 214, 204, { color: dc, stroke: dc, sw: 7, font }); fitText(g, Z('搬'), 348, 472, 214, 204, { color: dc, stroke: dc, sw: 4, font }); }
  else for (const [t, x] of [['QUICK', 116], ['MOVERS', 348]]) { g.save(); g.translate(x, 472); g.scale(1, 2.2); fitText(g, t, 0, 3, 226, 74, { color: dc, stroke: dc, sw: 1.5, font: NUMF, weight: 700 }); g.restore(); } // 英文两扇门同一个字号，竖着拉长撑满门板，追车时从后面也读得出
  { const [x, y, w, h] = box4('plate'), bk = rank === 4; g.fillStyle = bk ? '#1b1412' : '#ffc23d'; g.fillRect(x, y, w, h); g.strokeStyle = bk ? '#ffc647' : '#2a1d1a'; g.lineWidth = 8; g.beginPath(); g.roundRect(x + 13, y + 13, w - 26, h - 26, 20); g.stroke(); fitText(g, L('快搬·888', 'QM·888'), x + w / 2, y + h / 2 + 4, w - 70, 108, { weight: 700, font: NUMF, color: bk ? '#ffc647' : '#2a1d1a' }); g.fillStyle = '#7b6a52'; for (const q of [38, w - 38]) { g.beginPath(); g.arc(x + q, y + 36, 8, 0, 7); g.fill(); } }
  // 车顶大图：从车后往前看是正的
  { const [x, y, w, h] = box4('roof'), cx = x + w / 2, cy = y + h / 2;
    if (rank === 0) { circle(g, cx, cy, 150, P.red); circle(g, cx, cy, 128, P.cream); g.fillStyle = P.red; g.beginPath(); g.moveTo(cx - 18, cy - 96); g.lineTo(cx + 18, cy - 96); g.lineTo(cx + 18, cy - 62); g.quadraticCurveTo(cx + 40, cy - 42, cx + 40, cy - 14); g.lineTo(cx + 40, cy + 88); g.lineTo(cx - 40, cy + 88); g.lineTo(cx - 40, cy - 14); g.quadraticCurveTo(cx - 40, cy - 42, cx - 18, cy - 62); g.closePath(); g.fill(); fitText(g, L('鲜', 'MILK'), cx, cy + 38, 70, 62, { color: P.cream, font: L(FONT.display, NUMF), weight: L(400, 700) }); }
    else if (rank === 1 || rank === 3) { if (rank === 1) { circle(g, cx, cy, 192, P.red); circle(g, cx, cy, 172, '#ffffff'); } else { g.strokeStyle = P.hz; g.lineWidth = 22; g.beginPath(); g.roundRect(x + 24, y + 18, w - 48, h - 36, 40); g.stroke(); } fitText(g, '88', cx, cy + 14, 330, rank === 1 ? 300 : 330, { weight: 700, font: NUMF, color: rank === 1 ? P.stripe : P.hz }); if (rank === 3) { g.globalCompositeOperation = 'destination-out'; g.fillRect(x, cy - 7, w, 14); g.globalCompositeOperation = 'source-over'; scuff(g, x, y, w, h, 120, 5); } }
    else if (rank === 2) { g.save(); g.translate(cx, y + h); g.rotate(-Math.PI / 2); g.translate(0, -w / 2); g.restore(); circle(g, cx, cy, 178, '#241a1b'); circle(g, cx, cy, 158, '#ffb01f'); circle(g, cx, cy, 146, '#241a1b'); g.fillStyle = '#fff3d8'; g.beginPath(); g.arc(cx, cy - 14, 84, 0, 7); g.fill(); g.beginPath(); g.roundRect(cx - 50, cy + 40, 100, 62, 18); g.fill(); circle(g, cx - 34, cy - 10, 25, '#e2291a'); circle(g, cx + 34, cy - 10, 25, '#e2291a'); g.fillStyle = '#241a1b'; g.beginPath(); g.moveTo(cx, cy + 14); g.lineTo(cx - 13, cy + 38); g.lineTo(cx + 13, cy + 38); g.closePath(); g.fill(); for (const q of [-24, 0, 24]) g.fillRect(cx + q - 4, cy + 58, 8, 44); }
    else { g.strokeStyle = '#ffc647'; g.lineWidth = 12; g.beginPath(); g.arc(cx, cy, 184, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 162, 0, 7); g.stroke(); g.fillStyle = '#ffc647'; crown(g, cx, cy - 34, 82); fitText(g, L('传说', 'LEGEND'), cx, cy + 82, L(190, 236), 88, { color: '#ffc647', stroke: '#ffc647', sw: 3, font: FONT.display }); g.lineWidth = 9; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(cx + s * (222 - i * 4), cy + 118 - i * 52, 30, 11, s * (-0.9 + i * 0.12), 0, 7); g.fill(); } } }
  // 侧面长条：火焰 / 警示纹 / 金色卷草；0、1 档放彩色腰条
  { const [x, y, w, h] = box4('strip');
    if (rank === 2) flames(g, x, y + 4, w, h - 8, [['#7a120a', 1, 1.2], ['#ff7a14', 0.94, 1], ['#ffc42e', 0.6, 0.74], ['#fff0a8', 0.26, 0.5]]);
    else if (rank === 3) hazard(g, x, y, w, h, P.hz, '#1d2223', 11);
    else if (rank === 4) { g.strokeStyle = '#ffc647'; g.lineCap = 'round'; for (const [o, l] of [[20, 9], [h - 20, 9], [42, 4], [h - 42, 4]]) { g.lineWidth = l; g.beginPath(); g.moveTo(x + 8, y + o); g.lineTo(x + w - 8, y + o); g.stroke(); } g.lineWidth = 9; for (let i = 0; i < 6; i++) { const cx = x + 90 + i * 169, s = i & 1 ? -1 : 1; g.beginPath(); g.moveTo(cx - 84, y + h / 2 + s * 34); g.bezierCurveTo(cx - 30, y + h / 2 + s * 34, cx - 30, y + h / 2 - s * 46, cx + 14, y + h / 2 - s * 34); g.bezierCurveTo(cx + 54, y + h / 2 - s * 22, cx + 30, y + h / 2 + s * 22, cx + 4, y + h / 2 + s * 4); g.stroke(); circle(g, cx + 58, y + h / 2 + s * 6, 12, '#ffc647'); } }
    else { g.fillStyle = P.stripe; g.beginPath(); g.moveTo(x, y + 46); g.lineTo(x + w * 0.86, y + 46); g.lineTo(x + w, y + 118); g.lineTo(x, y + 118); g.closePath(); g.fill(); g.fillStyle = P.hz; g.beginPath(); g.moveTo(x, y + 138); g.lineTo(x + w * 0.94, y + 138); g.lineTo(x + w * 0.8, y + 172); g.lineTo(x, y + 172); g.closePath(); g.fill(); } }
  // 车门圆章：老奶瓶 / 赛车号 / 骷髅火 / 编号 / 皇冠
  { const cx = 128, cy = 1152;
    if (rank === 0) { g.save(); g.translate(cx, cy); g.globalAlpha = 0.92; g.strokeStyle = '#ffe9bd'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.fillStyle = '#ffe9bd'; g.beginPath(); g.moveTo(-14, -74); g.lineTo(14, -74); g.lineTo(14, -48); g.quadraticCurveTo(28, -34, 28, -14); g.lineTo(28, 26); g.lineTo(-28, 26); g.lineTo(-28, -14); g.quadraticCurveTo(-28, -34, -14, -48); g.closePath(); g.fill(); fitText(g, L('每日鲜奶', 'FRESH DAILY'), 0, 58, 150, L(38, 42), { color: '#ffe9bd', font: L(BODYF, NUMF), weight: 700 }); g.restore(); scuff(g, 8, 1032, 240, 240, 70, 7); }
    else if (rank < 4) { circle(g, cx, cy, 116, rank === 1 ? '#ffffff' : rank === 2 ? '#ffb01f' : P.hz); circle(g, cx, cy, 102, rank === 1 ? P.stripe : '#241a1b'); circle(g, cx, cy, 92, rank === 1 ? '#ffffff' : '#241a1b'); fitText(g, '88', cx, cy + 8, 160, 160, { weight: 700, font: NUMF, color: rank === 1 ? '#0b4a45' : rank === 2 ? '#ffb01f' : P.hz }); }
    else { circle(g, cx, cy, 116, '#ffc647'); circle(g, cx, cy, 104, '#1b1412'); g.fillStyle = '#ffc647'; crown(g, cx, cy + 4, 62); } }
  // 车厢里的提示牌、保险柜转盘刻度
  g.fillStyle = '#c23a1f'; g.beginPath(); g.roundRect(268, 1036, 488, 178, 16); g.fill(); g.strokeStyle = '#fff3d8'; g.lineWidth = 6; g.beginPath(); g.roundRect(282, 1050, 460, 150, 10); g.stroke(); fitText(g, L('轻拿轻放', 'FRAGILE'), 512, 1104, 410, 84, { color: '#fff3d8', stroke: '#fff3d8', sw: 3, font: FONT.display }); fitText(g, L('本车概不退换', 'ABSOLUTELY NO REFUNDS'), 512, 1168, 390, L(34, 42), { color: '#ffd98a', font: L(BODYF, NUMF), weight: 700 });
  { const cx = 896, cy = 1152; circle(g, cx, cy, 124, '#1d1716'); g.strokeStyle = '#ffe9bd'; for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, l = i % 5 ? 12 : 24; g.lineWidth = i % 5 ? 3 : 6; g.beginPath(); g.moveTo(cx + Math.cos(a) * 114, cy + Math.sin(a) * 114); g.lineTo(cx + Math.cos(a) * (114 - l), cy + Math.sin(a) * (114 - l)); g.stroke(); } }
}
export function vanDecals(rank = 0) { return texMat('van_atlas' + rank + (lodKey() ? '' : 's'), () => { const k = lodKey() ? 1 : 0.5; return textTex(W * k, H * k, (g) => { g.save(); g.scale(k, k); drawAtlas(g, rank); g.restore(); }); }, { rough: 0.42, transparent: true, polygonOffset: true }); }
/** 图集里某一块的贴图框（v 朝上） */
export const cell = (n) => { const [a, b, c, d] = ATLAS[n]; return [a / W, 1 - d / H, c / W, 1 - b / H]; };
/** 平贴的一张 */
export const flatDecal = (x, y, z, ry, w, h, n, rx = 0) => { const c = Math.cos(ry), s = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), S = new Sheet((u, v, o) => o.set(x + c * u + s * sx * v, y + cx * v, z - s * u + c * sx * v)); return panel(S, rect2(-w / 2, -h / 2, w / 2, h / 2), { step: 9, edge: 0, uv: [-w / 2, -h / 2, w / 2, h / 2, Array.isArray(n) ? n : cell(n)] }); };
/** 朝天的一张，从车后往前看是正的 */
export const topDecal = (x, y, z, w, l, n) => { const S = new Sheet((u, v, o) => o.set(x - u, y, z + v)); return panel(S, rect2(-w / 2, -l / 2, w / 2, l / 2), { step: 9, edge: 0, uv: [-w / 2, -l / 2, w / 2, l / 2, cell(n)] }); };
/** 贴着曲面的一张：[u0, v0] → [u1, v1]；back = 左侧车身，火舌仍然朝后；out 为裁出来的轮廓 */
export const skinDecal = (S, u0, v0, u1, v1, n, { back = false, lift = lodKey() ? 0.0045 : 0.016, step = 0.2, out = null } = {}) => panel(S, out || rect2(Math.min(u0, u1), v0, Math.max(u0, u1), v1), { lift, edge: 0, step, uv: back ? [Math.max(u0, u1), v0, Math.min(u0, u1), v1, cell(n)] : [Math.min(u0, u1), v0, Math.max(u0, u1), v1, cell(n)] });
/** 把一堆贴字合成一个网格 */
export function mergeDecals(list) {
  const P = [], N = [], T = [], I = []; for (const g of list) { const b = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); T.push(...g.attributes.uv.array); for (const i of g.index.array) I.push(b + i); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}
