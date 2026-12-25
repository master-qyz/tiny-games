// 地面：整张 canvas 贴图烘焙（地砖、金库钢板、地毯、沥青、装卸区标线、墙角阴影、灯光光斑）
import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { DISPLAY } from '../art/materials.js';
import { CELL } from './grid.js';

const _a = new THREE.Color(), _b = new THREE.Color();
export const mix = (a, b, t) => '#' + _a.set(a).lerp(_b.set(b), t).getHexString();

export function floorPalette(pal) {
  return {
    a: pal.floor, b: pal.floor2, plinth: mix(pal.wall2, '#8a6f55', 0.34),
    vault: mix('#93a8a4', pal.wall, 0.16), vault2: mix('#6f8481', pal.wall, 0.2),
    carpet: mix(pal.wall, '#5a1f22', 0.35), carpet2: pal.trim,
    yard: mix(pal.bg, '#a39a8c', 0.62), yard2: mix(pal.bg, '#a39a8c', 0.5),
  };
}

/** 画地面贴图并返回地面网格 */
export function buildFloor(grid, pal, { ppm = 40 } = {}) {
  const { W, H } = grid, C = floorPalette(pal), S = CELL * ppm, rng = makeRng(77);
  const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
  const g = cv.getContext('2d');
  const kind = (cx, cz) => (cx < 0 || cz < 0 || cx >= W || cz >= H ? ' ' : grid.floor[cz * W + cx]);
  g.fillStyle = C.plinth; g.fillRect(0, 0, cv.width, cv.height);
  // 逐象限（1m）铺底
  const h = S / 2;
  const tile = (k, x, y, ix, iz) => {
    if (k === '.') {
      g.fillStyle = (ix + iz) & 1 ? C.a : C.b; g.fillRect(x, y, h, h);
      g.fillStyle = `rgba(255,250,235,${0.05 + rng() * 0.07})`; g.fillRect(x, y, h, h);
      g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x, y, h, 1.5); g.fillRect(x, y, 1.5, h);
      g.fillStyle = 'rgba(70,40,20,.16)'; g.fillRect(x, y + h - 1.5, h, 1.5); g.fillRect(x + h - 1.5, y, 1.5, h);
    } else if (k === ':') {
      g.fillStyle = C.vault; g.fillRect(x, y, h, h);
      g.fillStyle = `rgba(255,255,255,${rng() * 0.07})`; g.fillRect(x, y, h, h);
      if (!(ix & 1)) { g.fillStyle = 'rgba(30,20,16,.2)'; g.fillRect(x, y, 2.5, h); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 2.5, y, 1.5, h); }
      if (!(iz & 1)) { g.fillStyle = 'rgba(30,20,16,.2)'; g.fillRect(x, y, h, 2.5); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x, y + 2.5, h, 1.5); }
      g.fillStyle = C.vault2; g.beginPath(); g.arc(x + (ix & 1 ? h * 0.78 : h * 0.22), y + (iz & 1 ? h * 0.78 : h * 0.22), ppm * 0.055, 0, 7); g.fill();
    } else if (k === ';') {
      g.fillStyle = C.carpet; g.fillRect(x, y, h, h);
      g.fillStyle = 'rgba(255,225,180,.13)'; g.save(); g.translate(x + h / 2, y + h / 2); g.rotate(Math.PI / 4); const q = h * 0.26; g.fillRect(-q, -q, q * 2, q * 2); g.fillStyle = C.carpet; g.fillRect(-q * 0.5, -q * 0.5, q, q); g.restore();
    } else if (k === ',') {
      g.fillStyle = C.yard; g.fillRect(x, y, h, h);
      for (let i = 0; i < 14; i++) { g.fillStyle = rng() < 0.5 ? 'rgba(255,245,225,.09)' : 'rgba(20,12,10,.1)'; const r = 1 + rng() * 2.4; g.fillRect(x + rng() * h, y + rng() * h, r, r); }
    }
  };
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
    const k = kind(cx, cz);
    for (let q = 0; q < 4; q++) {
      const qx = q & 1, qz = q >> 1, sx = qx ? 1 : -1, sz = qz ? 1 : -1;
      let t = k;
      if (k === '#') { // 墙格按象限归属邻近房间
        t = [kind(cx, cz + sz), kind(cx + sx, cz), kind(cx + sx, cz + sz)].find((v) => v !== '#' && v !== ' ') || 'x';
      }
      if (t !== ' ' && t !== 'x') tile(t, cx * S + qx * h, cz * S + qz * h, cx * 2 + qx, cz * 2 + qz);
      else if (t === 'x') { g.strokeStyle = 'rgba(60,40,25,.14)'; g.lineWidth = 1.5; g.strokeRect(cx * S + qx * h, cz * S + qz * h, h, h); }
    }
  }
  const PX = (x) => (x - grid.ox) * ppm, PZ = (z) => (z - grid.oz) * ppm;
  // 地毯滚边
  g.fillStyle = C.carpet2;
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) if (kind(cx, cz) === ';') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (kind(cx + dx, cz + dz) === ';') continue;
    const wall = kind(cx + dx, cz + dz) === '#', ext = wall ? h * 0.5 : -h * 0.16, w = h * 0.12, x = cx * S, y = cz * S;
    if (dx) g.fillRect(dx > 0 ? x + S + ext : x - ext - w, y - (kind(cx, cz - 1) !== ';' ? ext : 0), w, S + (kind(cx, cz - 1) !== ';' ? ext : 0) + (kind(cx, cz + 1) !== ';' ? ext : 0));
    else g.fillRect(x - (kind(cx - 1, cz) !== ';' ? ext : 0), dz > 0 ? y + S + ext : y - ext - w, S + (kind(cx - 1, cz) !== ';' ? ext : 0) + (kind(cx + 1, cz) !== ';' ? ext : 0), w);
  }
  // 灯光光斑
  for (let cz = 1; cz < H; cz += 3) for (let cx = 2; cx < W; cx += 4) {
    const k = kind(cx, cz); if (k === '#' || k === ' ' || k === ',') continue;
    const x = (cx + 0.5) * S, y = (cz + 0.5) * S, R = S * 1.9, gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, 'rgba(255,240,205,.3)'); gr.addColorStop(0.5, 'rgba(255,240,205,.13)'); gr.addColorStop(1, 'rgba(255,240,205,0)');
    g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  // 大厅徽章：同心环 + 五角星
  if (grid.map.emblem) {
    const [ex, ez, er] = grid.map.emblem, x = (ex + 0.5) * S, y = (ez + 0.5) * S, R = er * ppm, ring = (r, c, w) => { g.strokeStyle = c; g.lineWidth = w * ppm; g.beginPath(); g.arc(x, y, r * R, 0, 7); g.stroke(); };
    g.save(); g.globalAlpha = 0.9; g.fillStyle = mix(pal.floor, pal.wall, 0.82); g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); ring(0.98, pal.trim, 0.1); ring(0.86, pal.wall2, 0.06); g.fillStyle = pal.wall2; g.beginPath(); g.arc(x, y, R * 0.7, 0, 7); g.fill(); ring(0.7, pal.trim, 0.08);
    g.fillStyle = pal.trim; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i & 1 ? 0.25 : 0.6) * R; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; g.fillStyle = pal.wall2; g.beginPath(); g.arc(x + Math.cos(a) * R * 0.92, y + Math.sin(a) * R * 0.92, ppm * 0.045, 0, 7); g.fill(); } g.restore();
  }
  // 金库门槛：警示斜纹
  for (const c of ['O', 'X']) for (const m of grid.marks[c] || []) {
    g.save(); g.beginPath(); g.rect(m.cx * S, (m.cz + 0.5) * S - 0.55 * ppm, S, 1.1 * ppm); g.clip();
    g.fillStyle = '#3a2a22'; g.fillRect(m.cx * S, m.cz * S, S, S); g.fillStyle = '#ffc23d';
    for (let i = -2; i < 6; i++) { const u = m.cx * S + i * 0.5 * ppm; g.beginPath(); g.moveTo(u, (m.cz + 1) * S); g.lineTo(u + 0.25 * ppm, (m.cz + 1) * S); g.lineTo(u + 0.25 * ppm + S, m.cz * S); g.lineTo(u + S, m.cz * S); g.fill(); }
    g.restore();
  }
  // 装卸区
  const v = grid.van;
  {
    const x0 = PX(v.x - 1.9), x1 = PX(v.x + 1.9), y0 = PZ(v.rear + 0.1), y1 = PZ(v.rear + 2.5);
    g.save(); g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, ppm * 0.3); g.clip();
    g.fillStyle = 'rgba(255,194,61,.2)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = 'rgba(255,194,61,.3)'; g.lineWidth = ppm * 0.2;
    for (let i = -4; i < 12; i++) { g.beginPath(); g.moveTo(x0 + i * ppm * 0.7, y1); g.lineTo(x0 + i * ppm * 0.7 + (y1 - y0), y0); g.stroke(); }
    g.restore();
    g.strokeStyle = '#ffc23d'; g.lineWidth = ppm * 0.12; g.setLineDash([ppm * 0.5, ppm * 0.26]); g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, ppm * 0.3); g.stroke(); g.setLineDash([]);
    g.font = `${ppm * 0.78}px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = ppm * 0.14; g.lineJoin = 'round'; g.strokeStyle = '#3a2a22'; g.fillStyle = '#ffe9b0';
    g.strokeText('装车', PX(v.x), y1 - ppm * 0.62); g.fillText('装车', PX(v.x), y1 - ppm * 0.62);
    // 车位线
    g.strokeStyle = 'rgba(255,248,230,.55)'; g.lineWidth = ppm * 0.09;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(PX(v.x + s * 2.7), PZ(v.rear + 0.1)); g.lineTo(PX(v.x + s * 2.7), PZ(v.rear - 5.2)); g.stroke(); }
    // 上车点
    const dx = PX(v.door.x), dy = PZ(v.door.z);
    g.fillStyle = 'rgba(239,74,42,.85)'; g.beginPath(); g.arc(dx, dy, ppm * 0.62, 0, 7); g.fill();
    g.strokeStyle = '#fff3d2'; g.lineWidth = ppm * 0.07; g.beginPath(); g.arc(dx, dy, ppm * 0.5, 0, 7); g.stroke();
    g.fillStyle = '#fff3d2'; g.font = `${ppm * 0.44}px ${DISPLAY}`; g.fillText('上车', dx, dy + ppm * 0.02);
  }
  // 墙角/家具接触阴影：用 shadowBlur 只取阴影（本体画在画布外）
  const shade = (x0, z0, x1, z1, blur, a, off = 0) => {
    const D = cv.width + 400; g.save(); g.shadowColor = `rgba(38,20,14,${a})`; g.shadowBlur = blur * ppm; g.shadowOffsetX = D; g.shadowOffsetY = off * ppm; g.fillStyle = '#000';
    g.fillRect(PX(x0) - D, PZ(z0), (x1 - x0) * ppm, (z1 - z0) * ppm); g.restore();
  };
  for (const w of grid.walls) { shade(w.x0, w.z0, w.x1, w.z1, 1.1, 0.42); shade(w.x0, w.z0, w.x1, w.z1, 0.35, 0.4); }
  for (const s of grid.solids) if (s.tag === 'prop' || s.tag === 'van') shade(s.x0, s.z0, s.x1, s.z1, 0.7, 0.45);

  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // 网格：每个非空格一块面
  const pos = [], uv = [], idx = [], sp = [], si = [];
  const quad = (P, I, a, b, c, d) => { const n = P.length / 3; P.push(...a, ...b, ...c, ...d); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
    if (kind(cx, cz) === ' ') continue;
    const x0 = grid.ox + cx * CELL, z0 = grid.oz + cz * CELL, x1 = x0 + CELL, z1 = z0 + CELL, D = -0.55;
    quad(pos, idx, [x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0]);
    for (const [a, b] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]) uv.push((a - grid.ox) / (W * CELL), 1 - (b - grid.oz) / (H * CELL));
    if (kind(cx, cz + 1) === ' ') quad(sp, si, [x0, 0, z1], [x0, D, z1], [x1, D, z1], [x1, 0, z1]);
    if (kind(cx + 1, cz) === ' ') quad(sp, si, [x1, 0, z1], [x1, D, z1], [x1, D, z0], [x1, 0, z0]);
    if (kind(cx - 1, cz) === ' ') quad(sp, si, [x0, 0, z0], [x0, D, z0], [x0, D, z1], [x0, 0, z1]);
  }
  const mk = (P, I) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); return G; };
  const G = mk(pos, idx); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.computeVertexNormals();
  const mesh = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 })); mesh.receiveShadow = true;
  const SG = mk(sp, si); SG.computeVertexNormals();
  const skirt = new THREE.Mesh(SG, new THREE.MeshStandardMaterial({ color: mix(pal.wall2, '#7a4a30', 0.45), roughness: 0.9 }));
  const grp = new THREE.Group(); grp.add(mesh, skirt);
  return { group: grp, mesh, tex, colors: C };
}

/** 桌面色卡：以面包车为圆心的 70 年代放射条纹 */
export function buildTable(pal, x, z) {
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), a = mix(pal.bg, '#1a0f0c', 0.08), b = mix(pal.bg, pal.trim, 0.13), c = mix(pal.bg, '#fff3d2', 0.1);
  g.fillStyle = a; g.fillRect(0, 0, N, N); const K = 28;
  for (let i = 0; i < K; i++) { if (i & 1) continue; const p = (i / K) * 6.283, q = ((i + 1) / K) * 6.283; g.fillStyle = i % 4 ? b : c; g.beginPath(); g.moveTo(N / 2, N / 2); g.lineTo(N / 2 + Math.cos(p) * N, N / 2 + Math.sin(p) * N); g.lineTo(N / 2 + Math.cos(q) * N, N / 2 + Math.sin(q) * N); g.fill(); }
  const gr = g.createRadialGradient(N / 2, N / 2, N * 0.05, N / 2, N / 2, N * 0.5); gr.addColorStop(0, mix(pal.bg, '#fff3d2', 0.12) + '66'); gr.addColorStop(1, a + 'ff'); g.fillStyle = gr; g.fillRect(0, 0, N, N);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, envMapIntensity: 0 })); m.rotation.x = -Math.PI / 2; m.position.set(x, -0.56, z); m.receiveShadow = true; return m;
}
