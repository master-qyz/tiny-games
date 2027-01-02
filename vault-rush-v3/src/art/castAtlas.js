// 老街远处共用一张图。白格留给没换模型的街坊、单色的装备和道具。人少时近处各用自己的原图。
import * as THREE from 'three';
import { afterSheet, skinParts } from './castSkin.js';
import { ToyMaterial } from './materials.js';
import { STREET_PRINT as T, STREET_DYES, UNIFORM, KEEPER_DYES } from '../data/tune/neighbours.js';

const CELL = T.cell, SIDE = T.side / CELL, EDGE = T.edge, INNER = CELL - 2 * EDGE;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (s) => { const n = parseInt(s.replace('#', ''), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
// 新公用街坊先在 castSkin 的 SETS 登记模型。原色写在 STREET_DYES（top、skin、hair），
// 可换的衣色、发色写在 looks.PUBLIC 的 top.c、hair.c，肤色沿用那里的肤色表。例子 n:tourist:3。
// 同色共用一格，不拿种子、手里拿什么或身高当作颜色。
export function printOf(kind, row, mat, suit) {
  const dyes = [], cat = kind === 'wang' && row.lv3;
  const f = STREET_DYES[kind], up = row.lv3 && KEEPER_DYES[kind];
  if (f && row.suit) {
    dyes.push([rgb(f.top), rgb(row.top.c), 1], [rgb(f.skin), rgb(row.skin), 2], [rgb(f.hair), rgb(row.hair.c), 3]);
  } else if (row.kind && !f) {
    for (const [from, to] of [[UNIFORM[kind], row.top?.c], ['ffa464', row.skin], ['482417', row.hair?.c]]) if (from && to) dyes.push([rgb(from), rgb(to)]);
  }
  if (up) dyes.push([rgb(up[0]), rgb(up[1]), up[2] || 1]);
  if (cat) dyes.push([rgb('bd181e'), rgb(row.wear[0][1].c)]);
  return { key: JSON.stringify([kind, suit, dyes, cat]), kind, mat, dyes, cat };
}
// 从网格的 UV 取部位。衣领和脸的底色很近，不能只认颜色。鞋、眼睛和嘴角留原图。
const zones = new Map(), tiles = new Map();
function area(kind, w) {
  const key = kind + w; if (zones.has(key)) return zones.get(key);
  const mask = new Uint8Array(w * w), face = STREET_DYES[kind]?.face;
  // 一次扫描三角形，按行填所属部位，缝边留一个像素。省掉画布的大路径和回读。
  for (const { id, idx, uv, pos } of skinParts(kind, 'game')) {
    const part = id === 'head' ? 1 : id === 'vest' || id === 'pants' ? 2 : id === 'gloves' ? 3 : 0;
    for (let i = 0; i < idx.length; i += 3) {
      let a = 2 * idx[i], b = 2 * idx[i + 1], c = 2 * idx[i + 2];
      // 猫耳和脸接近同色，只有头顶的金色能染。陈伯只换镜框。
      const v = idx[i] * 3;
      if (part === 1 && (kind === 'bean' && pos[v + 1] < T.ears || kind === 'chen' && pos[v + 2] < T.glasses)) continue;
      // 刘海、发卷和胡子可能共用底色。脸正中不染头发，保留眉眼、酒窝和鼻尖的深色。
      const paint = part === 1 && face && pos[v + 2] > face[0] && pos[v + 1] < face[1] && Math.abs(pos[v]) < face[2] ? 3 : part;
      if (uv[a + 1] > uv[b + 1]) { const t = a; a = b; b = t; }
      if (uv[b + 1] > uv[c + 1]) { const t = b; b = c; c = t; }
      if (uv[a + 1] > uv[b + 1]) { const t = a; a = b; b = t; }
      const ax = uv[a] * w, ay = uv[a + 1] * w, bx = uv[b] * w, by = uv[b + 1] * w, cx = uv[c] * w, cy = uv[c + 1] * w;
      for (let y = ay | 0; y <= cy; y++) {
        const h = Math.min(cy, Math.max(ay, y + .5)), x = ax + (cx - ax) * (h - ay) / (cy - ay || 1);
        const u = h < by ? ax + (bx - ax) * (h - ay) / (by - ay) : cx + (bx - cx) * (cy - h) / (cy - by || 1);
        mask.fill(paint, w * y + Math.max(0, (Math.min(x, u) | 0) - 1), w * y + Math.min(w, (Math.max(x, u) | 0) + 2));
      }
    }
  }
  zones.set(key, mask); return mask;
}
// 在原图上换色。亮暗随原来的褶子走，越接近白边或别的颜色，留下的原色就越多。
function painted(p, far = false) {
  const im = p.mat.map.image; if (!im || !p.dyes.length) return im;
  if (far && tiles.has(p.key)) return tiles.get(p.key);
  const w = far ? CELL : im.width, c = canvas(w, w), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, w);
  const mask = p.dyes[0][2] && area(p.kind, w);
  const pixels = g.getImageData(0, 0, c.width, c.height), a = pixels.data;
  for (let i = mask ? Math.ceil(mask.length * T.trim) * 4 : 0; i < a.length; i += 4) {
    const r = a[i], y = a[i + 1], b = a[i + 2]; let best = 0, tint, scale;
    const zone = mask && mask[i >> 2];
    for (let j = 0; j < p.dyes.length; j++) {
      const dye = p.dyes[j], src = dye[0], tag = dye[2];
      if (tag === 1 && zone !== 2 || tag === 2 && !zone || tag === 3 && (zone !== 1 || p.kind === 'chen' && r > T.rim)) continue;
      const R = src[0], G = src[1], B = src[2], l = (R * r + G * y + B * b) / (R * R + G * G + B * B);
      const d = (r - R * l) ** 2 + (y - G * l) ** 2 + (b - B * l) ** 2, w = 1 - d / (1 + (r * r + y * y + b * b) / 32) - (l - 1) ** 2 * 2;
      if (tag === 3 && (p.kind === 'kid' ? r < T.fringe : (p.kind === 'auntie' || p.kind === 'uncle') && r < T.hair && r > y * T.red && b < y)) { best = 1; tint = dye[1]; scale = l; break; }
      if (w > best) { best = w; tint = dye[1]; scale = l; }
    }
    if (best) for (let j = 0; j < 3; j++) a[i + j] += (tint[j] * scale - a[i + j]) * Math.min(1, best * 2);
  }
  g.putImageData(pixels, 0, 0);
  if (p.cat) { g.scale(w / im.width, w / im.height); // 王婶围裙正面口袋的那片 UV，图里向右是朝上
    g.translate(31, 415); g.rotate(Math.PI / 2); g.fillStyle = '#fff6dc'; g.beginPath(); g.ellipse(0, 1, 10, 8, 0, 0, 2 * Math.PI); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s, -3); g.lineTo(s * 9, -10); g.lineTo(s * 9, 0); g.fill(); }
    g.fillStyle = '#be181e'; for (const s of [-1, 1]) g.fillRect(s * 4 - 1, 0, 2, 3);
  }
  if (far) { if (tiles.size >= T.keep) tiles.delete(tiles.keys().next().value); tiles.set(p.key, c); }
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
  g.userData.print = p.key; g.userData.mat = slot.mat; slot.n++;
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
export function* atlasOf(data, old) {
  const prints = new Map();
  for (const { print: p } of data) if (p && !prints.has(p.key) && prints.size < SIDE * SIDE - 1) prints.set(p.key, p);
  const keys = [...prints.keys()].sort(), key = keys.join('|'); if (old?.key === key) return old;
  if (!keys.length) { old?.dispose(); return null; }
  const cols = Math.ceil(Math.sqrt(keys.length + 1)), w = cols * CELL, h = Math.ceil((keys.length + 1) / cols) * CELL, image = canvas(w, h), ctx = image.getContext('2d'), cells = new Map();
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  const patch = canvas(CELL, CELL), g = patch.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  let made = false; const mat = material(image), map = mat.map, cancel = []; map.generateMipmaps = false; map.mipmaps = [image];
  for (let div = 2; div <= EDGE; div *= 2) map.mipmaps.push(canvas(w / div, h / div));
  const shrink = () => { for (let i = 1; i < map.mipmaps.length; i++) { const c = map.mipmaps[i]; c.getContext('2d').drawImage(map.mipmaps[i - 1], 0, 0, c.width, c.height); } };
  function tile(k, x, y) {
    const im = close.get(k)?.mat.map.image || painted(prints.get(k), true); if (!im) return;
    // 在小格子里抻满四边和四角。直接从大画布往自己身上拷一条边，会复制整张图。
    g.drawImage(im, EDGE, EDGE, INNER, INNER);
    for (const s of [0, 1]) g.drawImage(patch, EDGE + s * (INNER - 1), EDGE, 1, INNER, s * (INNER + EDGE), EDGE, EDGE, INNER);
    for (const s of [0, 1]) g.drawImage(patch, 0, EDGE + s * (INNER - 1), CELL, 1, 0, s * (INNER + EDGE), CELL, EDGE);
    ctx.drawImage(patch, x - EDGE, y - EDGE);
  }
  let start = performance.now();
  for (const [i, k] of keys.entries()) {
    const p = prints.get(k), x = (i + 1) % cols * CELL + EDGE, y = Math.floor((i + 1) / cols) * CELL + EDGE;
    cells.set(k, [x, y]);
    cancel.push(afterSheet(p.kind, () => { tile(k, x, y); if (!made) return; shrink(); map.needsUpdate = true; })); // 迟到的单独补一格
    if (performance.now() - start >= T.slice) { yield; start = performance.now(); }
  }
  if (keys.length >= T.share) yield;
  shrink(); made = true; old?.dispose();
  // 人多时近身仍用细网，借同一张图的不同格子。Texture.clone 共用 Source，不会多占一份显存。
  const dress = new Map();
  if (keys.length >= T.share) for (const [k, [x, y]] of cells) {
    const tile = map.clone(); tile.offset.set(x / w, y / h); tile.repeat.set(INNER / w, INNER / h);
    const m = new ToyMaterial({ map: tile }); m.userData.shared = true; dress.set(k, m);
  }
  return { key, mat, cells, dress, dispose() { for (const stop of cancel) stop?.(); for (const m of dress.values()) release(m); release(mat); }, write(uv, col, v, d) {
    const p = d.print, cell = cells.get(p?.key), n = d.pos.length / 3;
    if (p && !cell) fallback(d, col, v);
    for (let i = 0; i < n; i++) {
      const j = (v + i) * 2;
      uv[j] = (cell ? cell[0] + d.uv[2 * i] * INNER : CELL / 2) / w;
      uv[j + 1] = (cell ? cell[1] + d.uv[2 * i + 1] * INNER : CELL / 2) / h;
    }
  } };
}
