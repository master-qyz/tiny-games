// 只有倒影里看得见的天花板和天空：两张单面朝下的大片，主镜头从上往下看会被背面剔除，镜子从地下往上看正好看到。
// 抛光地面的"亮"全靠它：镜头一动，灯槽和天窗的影子就在石面上滑过去；院子里的水洼映出当时的天色。
import * as THREE from 'three';
import { CELL } from './grid.js';
import { mix } from './looks.js';

const PPM = 12, HC = 6.2, HS = 24;
/** 各家的天花：[底色压暗, 灯的样式, 行距, 列距, 灯色] */
const LAMPS = [
  [0.5, 'globe', 4.4, 4.4, '#ffd9a0'], [0.52, 'globe', 4, 4.6, '#fff0d0'], [0.7, 'spot', 3, 3, '#ffe9d0'],
  [0.5, 'coffer', 4, 4, '#fff0dc'], [0.55, 'sky', 3, 2.2, '#eaf6f2'], [0.5, 'tube', 4, 2.4, '#f0f4ff'],
];
const SKY = [['#f0b070', '#7f9ab4'], ['#f2bc7e', '#7fa0ae'], ['#5b4a78', '#23294c'], ['#ffd0a4', '#93a4c4'], ['#b4c2c2', '#7f9298'], ['#ffc48c', '#9d92aa']];

const card = (cv, w, h, y) => {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(w, h); g.rotateX(Math.PI / 2); // 朝下
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false })); m.position.y = y; m.name = 'mirror-only'; return m;
};

/** @returns 组：挂在场景里即可，不投影、不受光 */
export function buildCeiling(G, L, id) {
  const out = new THREE.Group(), W = G.W * CELL, H = G.H * CELL, dark = L.dark;
  if (!L.open) { // 天花板：只盖住室内的格子，院子上方留空。露天的地方（码头）没有顶：盖上的话，湿地面会映出博物馆那种天窗的窗框，看着是一地粗黑格子
    const cv = document.createElement('canvas'); cv.width = Math.round(W * PPM); cv.height = Math.round(H * PPM); const g = cv.getContext('2d'), [dim, kind, sx, sz, lc] = LAMPS[id];
    const base = dark ? '#0b1020' : mix(L.reflect.mid, '#0c0a0a', dim), hot = (x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c + '00'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
    g.fillStyle = base; g.fillRect(0, 0, cv.width, cv.height); const S = PPM;
    g.strokeStyle = mix(base, '#000000', 0.35); g.lineWidth = 2; for (let x = 0; x < W; x += sx) g.strokeRect(x * S, 0, sx * S, cv.height); for (let z = 0; z < H; z += sz) g.strokeRect(0, z * S, cv.width, sz * S);
    if (!dark) for (let z = sz / 2; z < H; z += sz) for (let x = sx / 2; x < W; x += sx) {
      const c = [',', ' '].includes(G.floor[Math.min(G.H - 1, z / CELL | 0) * G.W + Math.min(G.W - 1, x / CELL | 0)]); if (c) continue; const X = x * S, Y = z * S; g.fillStyle = lc;
      if (kind === 'globe') { hot(X, Y, 1.5 * S, lc, 0.5); g.beginPath(); g.arc(X, Y, 0.42 * S, 0, 7); g.fill(); }
      else if (kind === 'spot') { hot(X, Y, 0.8 * S, lc, 0.5); g.beginPath(); g.arc(X, Y, 0.17 * S, 0, 7); g.fill(); }
      else if (kind === 'coffer') { hot(X, Y, 2 * S, lc, 0.4); g.globalAlpha = 0.85; g.fillRect(X - 0.8 * S, Y - 0.8 * S, 1.6 * S, 1.6 * S); g.globalAlpha = 1; }
      else if (kind === 'sky') { g.globalAlpha = 0.8; g.fillRect(X - 1.3 * S, Y - 0.95 * S, 2.6 * S, 1.9 * S); g.globalAlpha = 1; }
      else { hot(X, Y, 1.6 * S, lc, 0.35); g.fillRect(X - 0.16 * S, Y - 1.05 * S, 0.32 * S, 2.1 * S); }
    }
    // 院子和墙外：挖空，露出上面的天
    for (let cz = 0; cz < G.H; cz++) for (let cx = 0; cx < G.W; cx++) if ([',', ' '].includes(G.floor[cz * G.W + cx])) g.clearRect(cx * CELL * S - 1, cz * CELL * S - 1, CELL * S + 2, CELL * S + 2);
    const m = card(cv, W, H, HC); m.material.alphaTest = 0.5; flipV(m.geometry); out.add(m);
  }
  { // 天空：远处亮、头顶暗，几团云
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g = cv.getContext('2d'), [a, b] = dark ? ['#31456f', '#131c38'] : SKY[id], q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    let s = id * 31 + 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const x = R() * 256, y = R() * 256, r = 14 + R() * 34, c = mix(a, '#ffffff', 0.35), l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, c); l.addColorStop(1, c + '00'); g.globalAlpha = 0.32; g.fillStyle = l; g.save(); g.translate(0, y * 0.5); g.scale(1, 0.5); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
    const m = card(cv, 200, 160, HS); m.position.z = G.oz - 10; flipV(m.geometry); out.add(m);
  }
  return out;
}
/** 画布的上边对着北（-Z） */
function flipV(g) { const p = g.attributes.position, u = g.attributes.uv; g.computeBoundingBox(); const b = g.boundingBox; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), 1 - (p.getZ(i) - b.min.z) / (b.max.z - b.min.z)); }
