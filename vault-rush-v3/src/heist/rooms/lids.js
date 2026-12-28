// 盖板：没进过的房间上面铺一层蓝图翻板，从门口往里一排排翻开。全场的盖板是一个网格、一次绘制，翻的动作全在顶点着色器里算，每间只改两个数字。
// 图案都画在一张贴图上：蓝图格子、门口的暖光和箭头、房间名。什么时候翻开由 index.js 说了算，这里只管样子。
import * as THREE from 'three';
import { DISPLAY } from '../../art/materials.js';
import { clamp } from '../../core/util.js';
import { L } from '../../i18n.js';
import { ROOM } from '../../data/tune/rooms.js';

const T = ROOM.lid, BG = '#1d3a48', INK = '#f3e3bd', GOLD = '#ffc24a', PAD = 6, DOOR = [256, 128], MAX = 6; // PAD 图块之间空几个像素；DOOR 关着的门那一格多大；MAX 一家最多几间房

/** 几间房各占贴图上的哪一块。放不下就把比例缩小一档再排 */
function layout(rooms, n) {
  for (let ppm = 84; ; ppm *= 0.94) {
    let x = PAD, y = PAD, row = 0; const at = new Map(); let ok = true;
    for (const [r, w, h] of [...rooms.map((r) => [r, Math.round((r.x1 - r.x0) * ppm), Math.round((r.z1 - r.z0) * ppm)]).sort((a, b) => b[2] - a[2]), ['door', ...DOOR]]) {
      if (x + w > n - PAD) { x = PAD; y += row + PAD; row = 0; } if (x + w > n - PAD || y + h > n - PAD) { ok = false; break; } at.set(r, [x, y, w, h]); x += w + PAD; row = Math.max(row, h);
    }
    if (ok) return { ppm, at };
  }
}
/** 一间房的图纸：格子、双线框、问号、门口的光、门边的图签 */
function paint(g, G, r, w, h, M) {
  g.fillStyle = BG; g.fillRect(0, 0, w, h); let q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.65); q.addColorStop(0, 'rgba(120,190,200,.20)'); q.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(190,230,230,.10)'; g.lineWidth = 0.024 * M; g.beginPath(); for (let x = M / 2; x < w; x += M / 2) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = M / 2; y < h; y += M / 2) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke();
  g.strokeStyle = INK; g.globalAlpha = 0.75; g.lineWidth = 0.07 * M; g.strokeRect(0.24 * M, 0.24 * M, w - 0.48 * M, h - 0.48 * M); g.lineWidth = 0.024 * M; g.strokeRect(0.36 * M, 0.36 * M, w - 0.72 * M, h - 0.72 * M); g.globalAlpha = 1;
  for (const [x0, y0, x1, y1] of [[0, 0, 0, 0.4 * M], [0, 0, 0.4 * M, 0], [w, 0, w - 0.4 * M, 0], [0, h, 0, h - 0.25 * M]]) { q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(20,8,4,.55)'); q.addColorStop(1, 'rgba(20,8,4,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } // 四边压暗：看着比墙顶矮一截
  for (const d of r.doors) { // 从哪进：一片暖光加一个朝里的箭头
    const X = (x) => clamp((x - r.x0) * M, 0, w), Z = (z) => clamp((z - r.z0) * M, 0, h), ns = d.nx === 0, a = ns ? X(d.x0) : Z(d.z0), b = ns ? X(d.x1) : Z(d.z1), base = ns ? (d.nz > 0 ? 0 : h) : d.nx > 0 ? 0 : w, len = 1.5 * M, hw = (b - a) / 2;
    g.save(); g.translate(ns ? (a + b) / 2 : base, ns ? base : (a + b) / 2); g.rotate(ns ? (d.nz > 0 ? 0 : Math.PI) : d.nx > 0 ? -Math.PI / 2 : Math.PI / 2);
    q = g.createLinearGradient(0, 0, 0, len); q.addColorStop(0, 'rgba(255,206,110,.95)'); q.addColorStop(0.18, 'rgba(255,190,90,.5)'); q.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-hw * 0.94, 0); g.lineTo(hw * 0.94, 0); g.lineTo(hw * 0.6, len); g.lineTo(-hw * 0.6, len); g.fill();
    g.strokeStyle = INK; g.lineWidth = 0.13 * M; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-0.3 * M, 0.42 * M); g.lineTo(0, 0.68 * M); g.lineTo(0.3 * M, 0.42 * M); g.stroke(); g.restore();
  }
  const font = (z) => `400 ${z}px ${DISPLAY}`, txt = (t, x, y, z, c = INK) => { g.save(); g.translate(x, y); g.scale(1, 1.18); g.font = font(z); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, 0, z * 0.04); g.restore(); };
  g.globalAlpha = 0.13; for (let j = 0, y = 0.9 * M; y < h; y += 1.75 * M, j++) for (let x = (j & 1 ? 1.9 : 0.8) * M; x < w; x += 2.2 * M) txt('?', x, y, 1.25 * M); g.globalAlpha = 1; // 满版淡淡的问号：露出哪一角都知道没探过
  // 图签：写在门边，不写在正中——人在走廊里只看得见房间靠门的三四米。名字太长就缩小，再长就折成两行
  const name = L(...r.name), wide = w - 1.75 * M; let z = 0.84 * M, rows = [name]; g.font = font(z); const fit = () => Math.max(...rows.map((s) => g.measureText(s).width)); if (fit() > wide && name.includes(' ')) { const k = name.lastIndexOf(' '); rows = [name.slice(0, k), name.slice(k + 1)]; z = 0.62 * M; g.font = font(z); } while (fit() > wide && z > 0.24 * M) { z *= 0.94; g.font = font(z); }
  const tw = fit(), bw = Math.min(w - 0.3 * M, tw + 1.5 * M), bh = Math.max(1.24 * M, rows.length * z * 1.3 + 0.3 * M), at = r.map.at || [(r.map.r[0] + r.map.r[2]) / 2, (r.map.r[1] + r.map.r[3]) / 2], X = clamp((G.X(at[0]) - r.x0) * M, bw / 2 + 0.16 * M, w - bw / 2 - 0.16 * M), Y = clamp((G.Z(at[1]) - r.z0) * M, bh / 2 + 0.16 * M, h - bh / 2 - 0.16 * M), x0 = X - bw / 2, y0 = Y - bh / 2;
  g.fillStyle = BG; g.strokeStyle = INK; g.lineWidth = 0.055 * M; g.beginPath(); g.roundRect(x0, y0, bw, bh, 0.12 * M); g.fill(); g.stroke(); g.fillStyle = GOLD; g.beginPath(); g.roundRect(x0 + 0.13 * M, y0 + 0.13 * M, 0.94 * M, bh - 0.26 * M, 0.07 * M); g.fill(); txt('?', x0 + 0.6 * M, Y, 0.96 * M, '#17323d');
  const tx = x0 + 1.07 * M + (bw - 1.07 * M) / 2 - 0.03 * M; rows.forEach((s, i) => txt(s, tx, Y + (i - (rows.length - 1) / 2) * z * 1.28, z));
}
/** 门洞里挂的一道关着的门，底下漏一条光 */
function paintDoor(g, w, h) {
  g.fillStyle = '#14272f'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3541'; g.fillRect(8, 8, w / 2 - 12, h); g.fillRect(w / 2 + 4, 8, w / 2 - 12, h);
  const q = g.createLinearGradient(0, h, 0, h - 44); q.addColorStop(0, '#ffd27a'); q.addColorStop(0.3, 'rgba(255,190,90,.55)'); q.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = q; g.fillRect(0, h - 44, w, 44);
}

export class Lids {
  /** rooms：还盖着的那几间（S.areas.rooms 里 lid 的） */
  constructor(S, rooms) {
    this.S = S; this.rooms = rooms; const n = T.n * (S.engine.tier > 0 ? 2 : 1), { ppm, at } = layout(rooms, n), cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'); g.fillStyle = BG; g.fillRect(0, 0, n, n);
    const cell = ([x, y, w, h], f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
    for (const r of rooms) cell(at.get(r), (w, h) => paint(g, S.grid, r, w, h, ppm)); cell(at.get('door'), (w, h) => paintDoor(g, w, h));
    const t = (this.tex = new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.engine.tier > 1 ? 8 : 4;
    this.at = Array.from({ length: MAX }, () => new THREE.Vector3(0, 0, -1)); // x z 从哪儿翻起，z 分量 = 翻了几秒，-1 = 盖着
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, uA: { value: this.at }, uK: { value: new THREE.Color(1, 1, 1) }, uB: { value: new THREE.Color(T.back) } },
      vertexShader: `attribute vec3 aC; attribute vec2 aK; uniform vec3 uA[${MAX}]; varying vec2 vUv; varying float vS, vG;
        void main(){ vUv = uv; vec3 p = position, n = normal, A = uA[int(aK.y + .5)]; vec2 d = aC.xz - A.xy; float l = length(d), k = A.z < 0. ? 0. : clamp((A.z - l / ${T.speed.toFixed(1)}) / ${T.flip.toFixed(2)}, 0., 1.);
          if (aK.x > .5) { p.y *= 1. - k; vS = 1.; vG = 0.; }
          else { d = l > .01 ? d / l : vec2(0., 1.); float a = k * k * (3. - 2. * k) * 2.7, c = cos(a), s = sin(a); vec3 ax = vec3(d.y, 0., -d.x); // 绕着和波前平行的轴翻
            p = p * c + cross(ax, p) * s + ax * dot(ax, p) * (1. - c); n = n * c + cross(ax, n) * s + ax * dot(ax, n) * (1. - c); p *= 1. - smoothstep(.62, 1., k); p.y += sin(k * 3.1416) * .55; p.xz += d * k * .35;
            vS = mix(1., .74 + .26 * n.y + .1 * n.z, smoothstep(0., .04, k)); vG = normal.y > .5 ? 0. : smoothstep(0., .04, k); }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aC + p, 1.); }`,
      fragmentShader: 'uniform sampler2D map; uniform vec3 uK, uB; varying vec2 vUv; varying float vS, vG; void main(){ gl_FragColor = vec4(mix(texture2D(map, vUv).rgb, uB, vG) * vS * uK, 1.); }',
    });
    this.mesh = new THREE.Mesh(this._geo(rooms, at, n), m); this.mesh.name = 'lids'; this.mesh.frustumCulled = false; S.scene.add(this.mesh); S.rf.hide.push(this.mesh);
  }
  _geo(rooms, at, n) {
    const P = [], N = [], U = [], C = [], K = [], I = [], th = T.thick, top = T.top;
    const quad = (i, c, vs, nn, uvs, k) => { const b = P.length / 3; vs.forEach((v, j) => { P.push(...v); N.push(...nn); U.push(uvs[j][0] / n, 1 - uvs[j][1] / n); C.push(...c); K.push(k, i); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    rooms.forEach((r, ri) => {
      const W = r.x1 - r.x0, D = r.z1 - r.z0, nx = Math.max(1, Math.round(W / T.tile)), nz = Math.max(1, Math.round(D / T.tile)), a = W / nx / 2, b = D / nz / 2, [ux, uy, uw, uh] = at.get(r), z = [[2, 2], [2, 2], [2, 2], [2, 2]];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const c = [r.x0 + (2 * i + 1) * a, top - th, r.z0 + (2 * j + 1) * b], u0 = ux + (i / nx) * uw, u1 = ux + ((i + 1) / nx) * uw, v0 = uy + (j / nz) * uh, v1 = uy + ((j + 1) / nz) * uh;
        quad(ri, c, [[-a, th, -b], [-a, th, b], [a, th, b], [a, th, -b]], [0, 1, 0], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]], 0); quad(ri, c, [[-a, -th, b], [-a, -th, -b], [a, -th, -b], [a, -th, b]], [0, -1, 0], z, 0);
        quad(ri, c, [[-a, -th, b], [a, -th, b], [a, th, b], [-a, th, b]], [0, 0, 1], z, 0); quad(ri, c, [[a, -th, -b], [-a, -th, -b], [-a, th, -b], [a, th, -b]], [0, 0, -1], z, 0);
        quad(ri, c, [[a, -th, b], [a, -th, -b], [a, th, -b], [a, th, b]], [1, 0, 0], z, 0); quad(ri, c, [[-a, -th, -b], [-a, -th, b], [-a, th, b], [-a, th, -b]], [-1, 0, 0], z, 0);
      }
      const [X, Y, dw, dh] = at.get('door'), dv = [[X + 1, Y + dh - 1], [X + dw - 1, Y + dh - 1], [X + dw - 1, Y + 1], [X + 1, Y + 1]];
      for (const d of r.doors) { // 门洞里的关着的门；朝北的门镜头看不见正面，不做
        if (d.side === 'N') continue; const S = d.side === 'S', l = (S ? d.x1 - d.x0 : d.z1 - d.z0) / 2, s = d.side === 'E' ? 1 : -1, c = [S ? d.x : d.side === 'W' ? r.x0 : r.x1, 0, S ? r.z1 : d.z];
        quad(ri, c, S ? [[-l, 0, 0], [l, 0, 0], [l, top, 0], [-l, top, 0]] : [[0, 0, l * s], [0, 0, -l * s], [0, top, -l * s], [0, top, l * s]], S ? [0, 0, 1] : [s, 0, 0], dv, 1);
      }
    });
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aC', C, 3], ['aK', K, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); return g;
  }
  /** 第 i 间从 (x, z) 开始翻，t 是翻了几秒 */
  flip(r, x, z, t) { const i = this.rooms.indexOf(r); if (i >= 0) this.at[i].set(x, z, t); }
  /** 一间全翻完要几秒 */
  span(r) { return Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / T.speed + T.flip; }
  /** 警报、天色压下来的时候跟着变暗 */
  shade(al, k = 1) { this.mesh.material.uniforms.uK.value.setRGB((1 - al * 0.42) * k, (1 - al * 0.66) * k, (1 - al * 0.62) * k); }
  dispose() { this.tex.dispose(); }
}
/** 盖板上写的字：进场前先把字体取回来 */
export const wordsOf = (rooms) => rooms.map((r) => L(...r.name));
