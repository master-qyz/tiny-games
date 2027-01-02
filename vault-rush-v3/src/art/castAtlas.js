// 老街远处共用一张图。白格留给没换模型的街坊、单色的装备和道具。近处各用自己的原图。
import * as THREE from 'three';
import { afterSheet } from './castSkin.js';
import { ToyMaterial } from './materials.js';
import { STREET_DYES, UNIFORM, NEW_DYES } from '../data/tune/neighbours.js';

const CELL = 256, SIDE = 2048 / CELL, EDGE = 8, INNER = CELL - 2 * EDGE;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (s) => { const n = parseInt(s.replace('#', ''), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
// 新公用街坊先在 castSkin 的 SETS 登记模型。原色写在 STREET_DYES（top、skin、hair），
// 可换的衣色、发色写在 looks.PUBLIC 的 top.c、hair.c，肤色沿用那里的肤色表。例子 n:tourist:3。
// 同色共用一格，不拿种子、手里拿什么或身高当作颜色。
export function printOf(kind, row, mat, suit) {
  const dyes = [], cat = kind === 'wang' && row.lv3;
  if (row.kind) {
    const f = STREET_DYES[kind] || {};
    for (const [from, to] of [[f.top || UNIFORM[kind], row.top?.c], [f.skin || 'ffa464', row.skin], [f.hair || '482417', row.hair?.c], [f.legs, row.legs?.c], [f.shoe, row.legs?.shoe], [f.trim, row.wear?.[0]?.[1]?.c], [f.skirt, row.skirt?.c]]) if (from && to) dyes.push([rgb(from), rgb(to)]);
  }
  if (row.lv3 && NEW_DYES[kind]) for (const [from, to] of Object.entries(NEW_DYES[kind])) dyes.push([rgb(from), rgb(to)]);
  if (cat) dyes.push([rgb('bd181e'), rgb(row.wear[0][1].c)]);
  return { key: JSON.stringify([kind, suit, dyes, cat]), kind, mat, dyes, cat };
}
// 在原图上换色。亮暗随原来的褶子走，越接近白边或别的颜色，留下的原色就越多。
function painted(p) {
  const im = p.mat.map.image; if (!im || !p.dyes.length) return im;
  const c = canvas(im.width, im.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const pixels = g.getImageData(0, 0, c.width, c.height), a = pixels.data;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], y = a[i + 1], b = a[i + 2]; let best = 0, tint, scale;
    for (const [src, dst] of p.dyes) {
      const [R, G, B] = src, l = (R * r + G * y + B * b) / (R * R + G * G + B * B);
      const d = (r - R * l) ** 2 + (y - G * l) ** 2 + (b - B * l) ** 2, w = 1 - d / (1 + (r * r + y * y + b * b) / 32) - (l - 1) ** 2 * 2;
      if (w > best) { best = w; tint = dst; scale = l; }
    }
    if (best) for (let j = 0; j < 3; j++) a[i + j] += (tint[j] * scale - a[i + j]) * Math.min(1, best * 2);
  }
  g.putImageData(pixels, 0, 0);
  if (p.cat) { // 王婶围裙正面口袋的那片 UV，图里向右是朝上
    g.translate(31, 415); g.rotate(Math.PI / 2); g.fillStyle = '#fff6dc'; g.beginPath(); g.ellipse(0, 1, 10, 8, 0, 0, 2 * Math.PI); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s, -3); g.lineTo(s * 9, -10); g.lineTo(s * 9, 0); g.fill(); }
    g.fillStyle = '#be181e'; for (const s of [-1, 1]) g.fillRect(s * 4 - 1, 0, 2, 3);
  }
  return c;
}
function material(im) {
  const map = new THREE.Texture(im); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.userData.shared = true; if (im) map.needsUpdate = true;
  const m = new ToyMaterial({ map }); m.userData.shared = true; return m;
}
const release = (m) => { m.map.dispose(); m.dispose(); };
// 只借银行那份已解码的图片，不碰它的材质和纹理。几何换下以后，照片、单人和别的道具可能还在用同一身。
const close = new Map();
export function dressGeo(g, p) {
  let slot = close.get(p.key);
  if (!slot) {
    const mat = material(null); mat.userData.skin = p.kind; close.set(p.key, slot = { mat, n: 0 });
    slot.cancel = afterSheet(p.kind, () => { mat.map.image = painted(p); mat.map.needsUpdate = true; });
    if (!mat.map.image && p.mat.map.image) { mat.map.image = p.mat.map.image; mat.map.needsUpdate = true; } // 图还在路上，先穿那块白底
  }
  g.userData.mat = slot.mat; slot.n++;
  const done = () => { g.removeEventListener('dispose', done); if (!--slot.n) { close.delete(p.key); slot.cancel?.(); release(slot.mat); } };
  g.addEventListener('dispose', done);
}

// 极端情况下格子不够：照当前这身颜色把图采到顶点上，单色装备仍用原来的顶点色。
function fallback(d, col, v) {
  const im = painted(d.print); if (!im) return;
  const w = im.width, h = im.height, ctx = canvas(w, h).getContext('2d'); ctx.drawImage(im, 0, 0);
  const a = ctx.getImageData(0, 0, w, h).data, c = new THREE.Color();
  for (let i = 0; i < d.uv.length; i += 2) {
    const k = (Math.min(h - 1, Math.floor(d.uv[i + 1] * h)) * w + Math.min(w - 1, Math.floor(d.uv[i] * w))) * 4;
    c.setRGB(a[k] / 255, a[k + 1] / 255, a[k + 2] / 255, THREE.SRGBColorSpace);
    const j = (v + i / 2) * 3; col[j] *= c.r; col[j + 1] *= c.g; col[j + 2] *= c.b;
  }
}

// 只在换班、换衣服时调用。名单换个顺序或同一人换了手里的东西，用原来那张图就行。
export function atlasOf(data, old) {
  const prints = new Map();
  for (const { print: p } of data) if (p && !prints.has(p.key) && prints.size < SIDE * SIDE - 1) prints.set(p.key, p);
  const keys = [...prints.keys()].sort(), key = keys.join('|'); if (old?.key === key) return old;
  old?.dispose(); if (!keys.length) return null;
  const cols = Math.ceil(Math.sqrt(keys.length + 1)), w = cols * CELL, h = Math.ceil((keys.length + 1) / cols) * CELL, image = canvas(w, h), ctx = image.getContext('2d'), cells = new Map();
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.imageSmoothingQuality = 'high';
  let made = false; const mat = material(image), map = mat.map, cancel = []; map.generateMipmaps = false; map.mipmaps = [image];
  for (let div = 2; div <= EDGE; div *= 2) map.mipmaps.push(canvas(w / div, h / div));
  const shrink = () => { for (let i = 1; i < map.mipmaps.length; i++) { const c = map.mipmaps[i]; c.getContext('2d').drawImage(map.mipmaps[i - 1], 0, 0, c.width, c.height); } };
  function tile(k, x, y) {
    const im = close.get(k)?.mat.map.image || painted(prints.get(k)); if (!im) return;
    ctx.drawImage(im, x, y, INNER, INNER);
    // 边缘往外抻满，包括四个角。每缩一级，边也跟着减半，剩一个像素就停。
    for (const s of [0, 1]) {
      ctx.drawImage(image, x + s * (INNER - 1), y, 1, INNER, x - EDGE + s * (INNER + EDGE), y, EDGE, INNER);
    }
    for (const s of [0, 1]) ctx.drawImage(image, x - EDGE, y + s * (INNER - 1), CELL, 1, x - EDGE, y - EDGE + s * (INNER + EDGE), CELL, EDGE);
  }
  keys.forEach((k, i) => {
    const p = prints.get(k), x = (i + 1) % cols * CELL + EDGE, y = Math.floor((i + 1) / cols) * CELL + EDGE;
    cells.set(k, [x, y]);
    cancel.push(afterSheet(p.kind, () => { tile(k, x, y); if (!made) return; shrink(); map.needsUpdate = true; })); // 迟到的单独补一格
  });
  shrink(); made = true;
  return { key, mat, cells, dispose() { for (const stop of cancel) stop?.(); release(mat); }, write(uv, col, v, d) {
    const p = d.print, cell = cells.get(p?.key), n = d.pos.length / 3;
    if (p && !cell) fallback(d, col, v);
    for (let i = 0; i < n; i++) {
      const j = (v + i) * 2;
      uv[j] = (cell ? cell[0] + d.uv[2 * i] * INNER : CELL / 2) / w;
      uv[j + 1] = (cell ? cell[1] + d.uv[2 * i + 1] * INNER : CELL / 2) / h;
    }
  } };
}
