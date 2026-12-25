// 六家银行的海报式立面插画（canvas 2D）。行动面板缩略图、卷宗大图与 3D 照片板共用。
import { BANKS } from '../data/config.js';

const INK = '#2a1d1a';

/** 在 g 上画一张 w×h 的银行海报。locked: 只留剪影 */
export function drawBank(g, w, h, bank, { locked = false, rays = true } = {}) {
  const p = bank.pal, sky = SKY[bank.id];
  g.save();
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  // 天空与放射光
  g.fillStyle = locked ? '#1b4a49' : sky[0]; g.fillRect(0, 0, w, h);
  const cx = w * 0.5, cy = h * 0.78, R = Math.hypot(w, h);
  if (rays) {
    g.fillStyle = locked ? '#1f5452' : sky[1];
    for (let i = 0; i < 18; i += 2) {
      const a = Math.PI + (i / 18) * Math.PI, b = Math.PI + ((i + 1) / 18) * Math.PI;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(b) * R, cy + Math.sin(b) * R); g.fill();
    }
  }
  const s = Math.min(w / 270, (h * 0.86) / 174); // 设计坐标：以地面中点为原点，宽约 270 高约 174，y 向上为负
  if (!locked) { g.fillStyle = sky[2]; g.beginPath(); g.arc(cx + 100 * s, h * 0.33, 26 * s, 0, 7); g.fill(); }
  g.fillStyle = locked ? '#123b3a' : sky[3];
  g.fillRect(0, h * 0.86, w, h * 0.14);
  g.translate(cx, h * 0.86); g.scale(s, s);
  if (locked) {
    // 用离屏合成得到纯色剪影
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const q = c.getContext('2d');
    q.translate(cx, h * 0.86); q.scale(s, s); DRAW[bank.id](q, p);
    q.globalCompositeOperation = 'source-in'; q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#0a2b2a'; q.fillRect(0, 0, w, h);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0);
  } else {
    DRAW[bank.id](g, p);
    // 路面标线
    g.fillStyle = 'rgba(255,248,230,.5)';
    for (let x = -400; x < 400; x += 44) g.fillRect(x, 12, 24, 3.5);
  }
  g.restore();
}

//            底色       光芒       太阳       地面
const SKY = [
  ['#f2a24b', '#f6b765', '#fff0c8', '#7b4a3a'],
  ['#ef7d4f', '#f4935f', '#ffd98a', '#54404a'],
  ['#6d2743', '#7f3350', '#ffcf6b', '#381324'],
  ['#8fc7b8', '#a6d6c4', '#fff4d0', '#5d6156'],
  ['#4e8a78', '#5f9b86', '#f4e6b8', '#2f4a40'],
  ['#ee5b35', '#f4774a', '#ffe08a', '#5a1f1a'],
];

const box = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const poly = (g, c, ...pt) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < pt.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pt[i], pt[i + 1]); g.fill(); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const shade = (g, x, y, w, h) => box(g, 'rgba(42,29,26,.22)', x, y, w, h);
function vault(g, x, y, r) { disc(g, INK, x, y, r); disc(g, '#ffc23d', x, y, r * 0.82); disc(g, INK, x, y, r * 0.55); g.strokeStyle = '#ffc23d'; g.lineWidth = r * 0.14; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + 0.3; g.beginPath(); g.moveTo(x - Math.cos(a) * r * 0.5, y - Math.sin(a) * r * 0.5); g.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); g.stroke(); } }
function text(g, s, x, y, size, color) { g.fillStyle = color; g.font = `700 ${size}px "Noto Sans SC","PingFang SC","WenQuanYi Zen Hei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }

const DRAW = [
  // 街角信用社：矮胖两层小楼、条纹雨棚
  (g, p) => {
    box(g, p.wall, -74, -84, 148, 84); shade(g, 46, -84, 28, 84);
    box(g, p.wall2, -80, -94, 160, 12); box(g, INK, -80, -82, 160, 3);
    box(g, INK, -58, -118, 116, 26); box(g, p.trim, -55, -115, 110, 20); text(g, '街角信用社', 0, -104, 14, '#fff8e6');
    for (let i = 0; i < 9; i++) poly(g, i % 2 ? '#fff8e6' : p.trim, -72 + i * 16, -56, -56 + i * 16, -56, -57.500 + i * 17, -40, -74.500 + i * 17, -40);
    box(g, INK, -15, -36, 30, 36); box(g, '#ffe9b0', -11, -32, 10, 32); box(g, '#ffe9b0', 1, -32, 10, 32);
    for (const x of [-62, 26]) { box(g, INK, x, -34, 36, 24); box(g, '#ffe9b0', x + 3, -31, 30, 18); box(g, INK, x + 16.500, -31, 3, 18); }
    for (const x of [-60, -20, 20]) { box(g, INK, x, -78, 22, 16); box(g, '#ffd98a', x + 2.500, -75.500, 17, 11); }
    box(g, INK, 92, -52, 4, 52); disc(g, '#ffe9b0', 94, -56, 7);
    disc(g, '#3f8f55', -100, -26, 17); disc(g, '#3f8f55', -90, -14, 12); box(g, INK, -100, -12, 4, 12);
  },
  // 城市储蓄银行：装饰艺术阶梯高楼
  (g, p) => {
    box(g, p.wall, -84, -56, 168, 56); box(g, p.wall, -56, -104, 112, 60); box(g, p.wall, -32, -136, 64, 40);
    shade(g, 56, -56, 28, 56); shade(g, 34, -104, 22, 48); shade(g, 18, -136, 14, 32);
    poly(g, p.trim, -20, -136, 0, -158, 20, -136); box(g, INK, -1.500, -172, 3, 16);
    for (const [x, y, n] of [[-50, -98, 3], [14, -98, 3]]) for (let i = 0; i < n; i++) box(g, '#ffe6ac', x + i * 13, y, 7, 36);
    for (let i = 0; i < 3; i++) box(g, '#ffe6ac', -24 + i * 19, -128, 10, 20);
    box(g, p.wall2, -90, -62, 180, 8); box(g, p.trim, -60, -108, 120, 5);
    for (const x of [-76, -54, 38, 60]) { box(g, INK, x, -46, 16, 46); box(g, '#ffe6ac', x + 3, -43, 10, 26); }
    disc(g, p.wall2, 0, -36, 24); vault(g, 0, -36, 20); box(g, INK, -16, -14, 32, 14); box(g, p.trim, -13, -11, 26, 11);
    disc(g, p.wall2, 0, -88, 11); disc(g, INK, 0, -88, 9); g.strokeStyle = '#ffc23d'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -94); g.lineTo(0, -88); g.lineTo(4, -85); g.stroke();
  },
  // 珠宝交易行：巨钻招牌、帷幕雨棚
  (g, p) => {
    box(g, p.wall, -80, -92, 160, 92); shade(g, 54, -92, 26, 92);
    poly(g, p.wall2, -88, -92, 88, -92, 78, -104, -78, -104);
    // 钻石
    poly(g, INK, -36, -140, 36, -140, 54, -120, 0, -76, -54, -120);
    poly(g, '#9be4ee', -32, -136, -16, -120, -47, -120); poly(g, '#c9f3f6', -32, -136, 0, -136, -16, -120); poly(g, '#e8fdfb', 0, -136, 16, -120, -16, -120); poly(g, '#c9f3f6', 0, -136, 32, -136, 16, -120); poly(g, '#7fd3e2', 32, -136, 47, -120, 16, -120);
    poly(g, '#7fd3e2', -45, -117, -16, -117, -3, -83); poly(g, '#b5ecf2', -13, -117, 13, -117, 0, -82); poly(g, '#5fb9cd', 45, -117, 16, -117, 3, -83);
    for (const x of [-68, 30]) { box(g, INK, x, -52, 38, 38); box(g, '#ffdf9a', x + 3, -49, 32, 32); poly(g, p.trim, x + 3, -49, x + 35, -49, x + 19, -38); disc(g, '#ff5d73', x + 19, -26, 5); }
    box(g, INK, -20, -50, 40, 50); box(g, '#ffdf9a', -16, -46, 32, 46); box(g, INK, -1.500, -46, 3, 46);
    poly(g, p.trim, -28, -58, 28, -58, 34, -46, -34, -46); for (let i = 0; i < 6; i++) disc(g, p.trim, -28 + i * 11.200, -46, 5.600);
    for (let i = 0; i < 14; i++) disc(g, i % 2 ? '#fff3c8' : p.trim, -76 + i * 11.700, -86, 2.600);
  },
  // 中央商业银行：横向巨柱
  (g, p) => {
    box(g, p.wall, -112, -96, 224, 84); shade(g, 84, -96, 28, 84);
    box(g, p.wall2, -120, -112, 240, 18); box(g, INK, -120, -95, 240, 3);
    poly(g, p.wall2, -70, -112, 0, -146, 70, -112); poly(g, p.trim, -50, -115, 0, -139, 50, -115); disc(g, '#ffc23d', 0, -122, 7);
    for (let i = 0; i < 7; i++) { const x = -102 + i * 31.500; box(g, p.wall2, x, -92, 15, 78); box(g, 'rgba(42,29,26,.16)', x + 10, -92, 5, 78); box(g, p.wall2, x - 3, -92, 21, 6); box(g, p.wall2, x - 3, -20, 21, 6); }
    box(g, INK, -14, -58, 28, 46); box(g, '#ffe6ac', -11, -55, 22, 43); vault(g, 0, -34, 9);
    box(g, p.wall2, -118, -14, 236, 6); box(g, '#d9cfb6', -126, -8, 252, 8);
    box(g, INK, -92, -160, 3, 48); poly(g, p.trim, -89, -160, -62, -152, -89, -144);
    box(g, INK, 90, -160, 3, 48); poly(g, p.trim, 93, -160, 120, -152, 93, -144);
  },
  // 皇家博物馆：穹顶与猫神
  (g, p) => {
    box(g, p.wall2, -104, -66, 208, 66); shade(g, 70, -66, 34, 66);
    box(g, p.wall, -50, -88, 100, 24); g.fillStyle = p.wall; g.beginPath(); g.arc(0, -88, 44, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(255,248,230,.35)'; g.lineWidth = 3; for (const k of [-0.55, 0, 0.55]) { g.beginPath(); g.ellipse(0, -88, Math.abs(k) * 44, 44, 0, k < 0 ? Math.PI : -Math.PI / 2, k < 0 ? Math.PI * 1.500 : 0); g.stroke(); }
    box(g, p.trim, -56, -92, 112, 6); box(g, INK, -2, -148, 4, 18); disc(g, '#ffc23d', 0, -150, 6);
    box(g, p.trim, -110, -72, 220, 7);
    for (let i = 0; i < 6; i++) { if (i === 2 || i === 3) continue; const x = -92 + i * 31.500; box(g, p.wall, x, -56, 20, 56); g.beginPath(); g.fillStyle = INK; g.arc(x + 10, -40, 7, Math.PI, 0); g.fill(); box(g, INK, x + 3, -40, 14, 30); }
    box(g, INK, -26, -60, 52, 60); box(g, '#ffe6ac', -22, -56, 44, 56);
    // 猫神
    poly(g, INK, -13, -44, -12, -56, -5, -49, 5, -49, 12, -56, 13, -44, 8, -34, 15, 0, -15, 0, -8, -34); disc(g, '#ffc23d', -5, -43, 2.200); disc(g, '#ffc23d', 5, -43, 2.200);
    for (const x of [-122, 116]) { box(g, p.trim, x, -78, 6, 78); disc(g, '#ffc23d', x + 3, -82, 6); }
  },
  // 联邦黄金储备库：要塞与金砖
  (g, p) => {
    poly(g, p.wall, -120, 0, -104, -78, 104, -78, 120, 0); poly(g, 'rgba(42,29,26,.18)', 74, 0, 66, -78, 104, -78, 120, 0);
    for (const x of [-100, 60]) { box(g, p.wall, x, -112, 40, 112); shade(g, x + 28, -112, 12, 112); box(g, p.wall2, x - 5, -120, 50, 12); for (let i = 0; i < 3; i++) box(g, p.wall2, x - 3 + i * 17, -128, 11, 9); box(g, INK, x + 14, -98, 12, 20); box(g, '#ffd87a', x + 16.500, -95, 7, 14); }
    box(g, p.wall2, -60, -92, 120, 16);
    // 金砖塔
    const br = (x, y) => { poly(g, INK, x - 21, y + 1, x - 14, y - 17, x + 14, y - 17, x + 21, y + 1); poly(g, '#ffc23d', x - 17.500, y - 1, x - 12, y - 14.500, x + 12, y - 14.500, x + 17.500, y - 1); poly(g, '#fff0b0', x - 11, y - 12, x + 9, y - 12, x + 10.500, y - 9, x - 12, y - 9); };
    br(-38, -92); br(0, -92); br(38, -92); br(-19, -109); br(19, -109); br(0, -126);
    disc(g, INK, 0, -30, 33); disc(g, p.trim, 0, -30, 29); vault(g, 0, -30, 22);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; disc(g, INK, Math.cos(a) * 25.500, -30 + Math.sin(a) * 25.500, 2.200); }
    for (const x of [-84, 84]) { box(g, INK, x - 1.500, -164, 3, 40); poly(g, p.wall2, x + 1.500, -164, x + 28, -157, x + 1.500, -150); }
  },
];

const cache = new Map();
/** 带缓存的海报 dataURL */
export function bankImage(id, locked = false, w = 480, h = 240) {
  const k = id + '|' + locked + '|' + w + '|' + h;
  if (!cache.has(k)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    drawBank(c.getContext('2d'), w, h, BANKS[id], { locked });
    cache.set(k, c.toDataURL('image/png'));
  }
  return cache.get(k);
}
