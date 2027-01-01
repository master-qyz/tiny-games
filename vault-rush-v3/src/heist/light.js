// 金库的光：一盏覆盖全场的主光，带阴影，前面挂一张"灯光图"（窗格、灯池、斜阳都画在图上）——
// 所以光斑会照到墙、货架和走过的人，而不只是画在地上。另有警报旋转灯、停电手电、可见的光柱与浮尘。
// 灯的数量在进场时定死，游玩途中只改强度和颜色，不会触发着色器重编译。
import * as THREE from 'three';
import { PAD_RENDER } from '../data/tune/quality.js';
import { setupLight } from '../core/engine.js';
import { damp, clamp } from '../core/util.js';
import { setMetalShine } from '../art/materials.js';
import { follow } from '../art/toyShader.js';
import { dropShadow, leanShadow } from '../core/shadow.js';
import { onRebake } from '../core/rebake.js';
import { CELL } from './grid.js';
import { mix } from './looks.js';

// 灯光图之外的地方沿用边缘的亮度（three 默认是图外全亮）。只有挂了 map 的聚光灯会走到这一句
{
  const C = THREE.ShaderChunk, a = 'directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;';
  if (C.lights_fragment_begin.includes(a)) C.lights_fragment_begin = C.lights_fragment_begin.replace(a, 'directLight.color *= spotColor.rgb;');
}
const DIST = 64, MARGIN = 13, MAP = { low: 1024, mid: 1024, high: 2048, ultra: 4096 }, COOKIE = { low: 640, mid: 896, high: 1280, ultra: 1536 };
const _c = new THREE.Color(), _v = new THREE.Vector3(), _u = new THREE.Vector3();

export class Rig {
  /** L：looks.js 里的一条（停电时先过 darkLook） */
  constructor(S, L) {
    this.S = S; this.L = L; this.t = 0; this.al = 0; this.torchK = 1; /* 手电强弱：柜员特写时压低，免得把柜台照成一片白 */ this.panic = 0; /* 报警钮刚按下时的红光，0~1，由破门演出推 */ this.dimT = this.dimK = 1; this.dimS = Infinity; this.dawn = 0; this.wash = new Map(); const { scene, engine } = S; // 压暗到几成、还剩几秒；天亮了几成；哪间房的光柱在哪一段
    const base = setupLight(scene, engine, { hemi: L.hemi[2], sky: L.hemi[0], ground: L.hemi[1], env: L.env, reflect: L.reflect }); scene.remove(base.group); base.light.dispose(); // 主光换成带灯光图的
    this.hemi = base.hemi; this.sky0 = new THREE.Color(L.hemi[0]); this.sun0 = new THREE.Color('#ffffff'); /* 主光本身是白的，颜色都在灯光图里：窗光可以很暖，暗处仍然偏冷 */ this.look = engine.setLook({ ...L.look, dof: { focus: 21, span: 5, near: 9, far: 13, max: 0.55 } }); // 移轴：看着像桌上的模型
     this.look0 = { vignette: this.look.vignette, exposure: this.look.exposure, saturation: this.look.saturation };
    this.env0 = scene.environmentIntensity;
    this.L3 = new THREE.Vector3(...L.sun.dir).normalize(); // 指向光源
    this.probe = { castShadow: true, matrixWorld: new THREE.Matrix4(), target: { matrixWorld: new THREE.Matrix4() }, shadow: { camera: { right: 15 } } }; // 给实例剔除用：只有落在镜头附近的影子才画
    setMetalShine(L.dark ? 0.42 : 1);
    this._q = () => this.quality(); engine.onQuality.add(this._q);
  }
  /** 关卡建好以后再布光：要知道货架、柜子、门在哪 */
  build(level) {
    this.level = level; this.grid = level.grid; this._sun(); this._paint(); this._beacon(); this._shafts(); this._glow(); this._cops(); if (this.L.dark) this._torch(); this.quality();
    onRebake('cookie', () => { this.rt.dispose(); this._paint(); });
  }
  get tier() { return this.S.engine.tier; }

  // ---------------------------------------------------------------- 主光与灯光图
  _sun() {
    const G = this.grid, L = this.L, s = (this.sun = new THREE.SpotLight('#ffffff', L.sun.k, 0, 1.0, 0.1, 0)), cam = s.shadow.camera;
    const x0 = G.ox - 9, x1 = -G.ox + 9, z0 = G.oz - 12, z1 = -G.oz + 7; s.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); s.position.copy(this.L3).multiplyScalar(DIST).add(s.target.position);
    s.castShadow = !L.dark; Object.assign(s.shadow, { bias: -0.0005, normalBias: 0.035, radius: 2.2 }); cam.near = DIST - 30; cam.far = DIST + 32; cam.up.set(0, 0, -1);
    // 光锥截面刚好罩住整张地图：量出四角在灯眼里的张角
    this.S.scene.add(s, s.target); s.updateMatrixWorld(); s.target.updateMatrixWorld(); cam.position.copy(s.position); cam.lookAt(s.target.position); cam.updateMatrixWorld(); let ax = 0, ay = 0; const inv = cam.matrixWorld.clone().invert();
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, 3]) { _v.set(x, y, z).applyMatrix4(inv); ax = Math.max(ax, Math.abs(_v.x / _v.z)); ay = Math.max(ay, Math.abs(_v.y / _v.z)); }
    s.shadow.aspect = ax / ay; s.shadow.focus = Math.atan(ay) / s.angle; s.shadow.updateMatrices(s); this.aspect = ax / ay;
  }
  /** 在世界坐标的画布上画光，再从灯的视角"拍"成灯光图 */
  _paint() {
    const { grid: G, L, S, level: V } = this, W = G.W * CELL + MARGIN * 2, H = G.H * CELL + MARGIN * 2, ppm = Math.min(20, 1500 / Math.max(W, H)), cv = document.createElement('canvas'); cv.width = Math.round(W * ppm); cv.height = Math.round(H * ppm); const g = cv.getContext('2d');
    const X = (x) => (x - G.ox + MARGIN) * ppm, Z = (z) => (z - G.oz + MARGIN) * ppm, cxz = (cx, cz) => [G.X(cx), G.Z(cz)];
    // 1 底光：先按格子涂在小图上，放大时自然柔化；墙格随北 / 西侧房间……光从左前来，墙面映出的是南侧房间的光
    const K = 4, sm = document.createElement('canvas'); sm.width = Math.round(W * K / 2); sm.height = Math.round(H * K / 2); const q = sm.getContext('2d'), k2 = K / 2, col = (c) => L.base[c === ',' ? 'yard' : c] || L.base.out;
    q.fillStyle = L.base.out; q.fillRect(0, 0, sm.width, sm.height); const P = (x) => (x - G.ox + MARGIN) * k2, R = (z) => (z - G.oz + MARGIN) * k2, kind = (cx, cz) => (cx < 0 || cz < 0 || cx >= G.W || cz >= G.H ? ' ' : G.floor[cz * G.W + cx]);
    for (let cz = 0; cz < G.H; cz++) for (let cx = 0; cx < G.W; cx++) { let c = kind(cx, cz); if (c === '#') c = [[0, 1], [-1, 0], [-1, 1], [1, 0], [0, -1]].map(([a, b]) => kind(cx + a, cz + b)).find((v) => v !== '#' && v !== ' ' && v !== ',') || ' '; if (c === ' ') continue; q.fillStyle = col(c); q.fillRect(P(G.X(cx) - 1), R(G.Z(cz) - 1), CELL * k2, CELL * k2); }
    const tz = this.L3.z / this.L3.y, tx = this.L3.x / this.L3.y; // 高 1 米的点在地上的投影偏移 = (−tx, −tz)
    for (const w of G.walls) if (w.dir === 'h') { const c = kind(w.a, w.j + 1); if (c === '#' || c === ' ' || c === ',') continue; q.fillStyle = col(c); q.fillRect(P(w.x0), R(w.z0 - w.h * tz * 0.8), (w.x1 - w.x0) * k2, (w.z1 - w.z0 + w.h * tz * 0.8) * k2); }
    g.imageSmoothingQuality = 'high'; g.drawImage(sm, 0, 0, cv.width, cv.height); g.globalCompositeOperation = 'lighter';
    // 2 院子：斜阳从楼缝里照进来一条，正好落在面包车和装卸口上
    const v = G.van, tl = Math.hypot(this.L3.x, this.L3.z), ux = -this.L3.x / tl, uz = -this.L3.z / tl, soft = (color, blur, fn) => { g.save(); g.shadowColor = color; g.shadowBlur = blur * ppm; g.shadowOffsetX = cv.width * 2; g.fillStyle = '#000'; fn(cv.width * 2); g.restore(); };
    const slab = (x, z, w, len, color, blur, dx = ux, dz = uz) => soft(color, blur, (D) => { const a = -dz * w / 2, b = dx * w / 2, c = dx * len / 2, d = dz * len / 2; g.beginPath(); for (const [s, t] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) g.lineTo(X(x + a * s + c * t) - D, Z(z + b * s + d * t)); g.fill(); });
    if (L.band) { g.save(); g.beginPath(); g.rect(X(G.ox - MARGIN), 0, cv.width, Z(v.rear + 3.2)); g.clip(); slab(v.x + 1.4, v.rear - 3, L.band, 60, mix('#000000', L.bandC || L.sun.color, 0.72), 0.35); g.restore(); }
    const pool = (x, z, r, color, k, h = 0) => { // h：东西有多高，灯池沿光的方向拉长一点，把上半截也罩住
      for (const a of h ? [0, 0.5, 1] : [0]) { const px = X(x - tx * h * a), pz = Z(z - tz * h * a), pr = r * ppm, gr = g.createRadialGradient(px, pz, 0, px, pz, pr), c = _c.set(color).clone().convertLinearToSRGB(), n = h ? 0.55 : 1, s = (o) => `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${o * k * n})`; gr.addColorStop(0, s(1)); gr.addColorStop(0.45, s(0.82)); gr.addColorStop(0.75, s(0.26)); gr.addColorStop(1, s(0)); g.fillStyle = gr; g.fillRect(px - pr, pz - pr, pr * 2, pr * 2); }
    };
    this.pool = pool; const yc = (a) => { const [x, z] = cxz(a[0], a[1]); pool(x, z, a[2], a[3], a[4]); }; L.yard.forEach(yc); if (L.lampsOn || L.dark) for (const p of V.street.lamps) pool(p.x, p.z, 4.2, L.dark ? '#ffb36a' : '#ffbe74', L.dark ? 0.34 : 0.5);
    pool(v.x, v.rear + 1.2, 3.4, L.dark ? '#ffb070' : '#ffe0b0', L.dark ? 0.62 : 0.4); // 装卸口永远亮着
    if (L.dark) { pool(v.x - 1.1, v.z - 5.5, 3.6, '#ffe6b8', 0.7); pool(v.x + 1.1, v.z - 5.5, 3.6, '#ffe6b8', 0.7); }
    // 金库墙顶的灯带往下洗出一圈光
    for (const w of G.walls) if (w.type === '%' && L.tube && !L.dark) { const o = 1.0, c = _c.set(L.tube).clone().convertLinearToSRGB(), t = (a) => `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${a})`, h = w.dir === 'h', side = (x0, z0, x1, z1, gx, gz) => { const l = g.createLinearGradient(X(gx ? (gx > 0 ? x0 : x1) : 0), Z(gz ? (gz > 0 ? z0 : z1) : 0), X(gx ? (gx > 0 ? x1 : x0) : 0), Z(gz ? (gz > 0 ? z1 : z0) : 0)); l.addColorStop(0, t(0.4)); l.addColorStop(0.4, t(0.2)); l.addColorStop(1, t(0)); g.fillStyle = l; g.fillRect(X(x0), Z(z0), (x1 - x0) * ppm, (z1 - z0) * ppm); }; if (h) { if (kind(w.a, w.j + 1) === ':') side(w.x0, w.z1 - tz * w.h - 0.2, w.x1, w.z1 + 1.8 * o, 0, 1); } else { if (kind(w.j + 1, w.a + 1) === ':') side(w.x1, w.z0, w.x1 + 1.7, w.z1, 1, 0); if (kind(w.j - 1, w.a + 1) === ':') side(w.x0 - 1.7, w.z0, w.x0, w.z1, -1, 0); } }
    // 3 窗光
    this.panes = [];
    for (const [cx, cz, w, len, nx, ny, k, kd] of L.win) {
      const [x, z] = cxz(cx, cz), flat = kd === 'sky' || kd === 'tube', dx = flat ? 0 : ux, dz = flat ? -1 : uz, c = mix('#000000', L.sun.color, k), bar = kd === 'blind' ? 0.16 : kd === 'sky' ? 0.12 : 0.13, pw = (w - bar * (nx - 1)) / nx, pl = (len - bar * (ny - 1)) / ny;
      pool(x, z, Math.max(w, len) * 0.75, L.sun.color, 0.16 * k); // 地面反光的余晕
      soft(c, kd === 'tube' ? 0.6 : kd === 'sky' ? 0.22 : 0.1, (D) => {
        g.setTransform(-dz * ppm, dx * ppm, dx * ppm, dz * ppm, X(x) - D, Z(z)); // 局部坐标：u 横向，v 沿光线方向（米）
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = -w / 2 + i * (pw + bar), y = -len / 2 + j * (pl + bar); g.beginPath(); if (kd === 'arch' && j === ny - 1) { const R0 = w / 2, a = u - 0, b = u + pw, f = (s) => y + pl * Math.sqrt(Math.max(0, 1 - (s / R0) ** 2)); g.moveTo(a, y); for (let n = 0; n <= 8; n++) { const s = a + ((b - a) * n) / 8; g.lineTo(s, f(s)); } g.lineTo(b, y); } else g.rect(u, y, pw, pl); g.fill(); }
      });
      this.panes.push({ x, z, w, len, nx, ny, k, kd, dx, dz });
    }
    // 4 能拿的东西头顶都有灯，镇店货最亮
    this.cones = []; const at = (o, type, h) => { const a = L.loot[type] || (h && L.loot.pallet); if (!a) return; pool(o.x, o.z, a[0], L.lootC, a[1], h); if (L.cone && a[1] > 0.75) this.cones.push({ x: o.x, z: o.z, r: a[0] * 0.62, k: a[1] }); };
    for (const s of V.shelves) at(s, s.type, s.type === 'cash' ? 1.3 : 0.6); for (const c of V.cases) at(c, 'case', 0.9); for (const a of V.arts) at(a, 'art', 1); for (const p of V.bulk) at(p, p.type, p.type === 'statue' ? 1.6 : 0.8); if (V.trophy) at(V.trophy, 'trophy', 0.9);
    const seen = new Set(); for (const b of V.boxes) { const key = Math.round(b.x) + ',' + Math.round(b.z); if (!seen.has(key)) { seen.add(key); at(b, 'box', 1.1); } } for (const m of G.marks.B || []) at(m, 'coin', 0.4);
    if (V.trophy && L.loot.trophy) this.cones.push({ x: V.trophy.x, z: V.trophy.z, r: 1.1, k: 1 });
    L.lamp.forEach(yc); for (const p of V.globes || []) pool(p.x, p.z, 2.3, L.globe, L.dark ? 0 : 0.3); if (V.vaultDoor) pool(V.vaultDoor.cx, V.vaultDoor.z, 3, L.dark ? '#ff7a3a' : L.globe, L.dark ? 0.12 : 0.34);
    for (const e of V.entries) pool(e.x + e.s * 1.4, e.z, 2.6, L.dark ? '#3cff9a' : L.globe, L.dark ? 0.09 : 0.2);
    // 5 四周渐暗：摄影棚的边缘
    g.globalCompositeOperation = 'multiply'; const m = MARGIN * ppm; for (const [a, b, c, d] of [[0, 0, m, 0], [cv.width, 0, cv.width - m, 0], [0, cv.height, 0, cv.height - m]]) { const l = g.createLinearGradient(a, b, c, d); l.addColorStop(0, '#5a5a62'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(0, 0, cv.width, cv.height); }
    g.globalCompositeOperation = 'source-over';
    const r = S.engine.renderer, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); quad.rotation.x = -Math.PI / 2; const sc = new THREE.Scene(); sc.add(quad); sc.background = new THREE.Color(L.base.out).multiplyScalar(0.12);
    const w = COOKIE[S.engine.quality], rt = (this.rt = new THREE.WebGLRenderTarget(w, Math.round(w / this.aspect), { colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: false })), sh = r.shadowMap.enabled; r.shadowMap.enabled = false;
    r.setRenderTarget(rt); r.clear(); r.render(sc, this.sun.shadow.camera); r.setRenderTarget(null); r.shadowMap.enabled = sh; tex.dispose(); quad.geometry.dispose(); quad.material.dispose(); this.sun.map = rt.texture;
  }

  // ---------------------------------------------------------------- 警报：头顶一盏双头旋转红灯，花样来自灯光图，一盏顶两盏
  _beacon() {
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), h = N / 2; g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    const im = g.getImageData(0, 0, N, N), d = im.data; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x - h + 0.5) / h, b = (y - h + 0.5) / h, r = Math.hypot(a, b), c = Math.abs(a / (r || 1)), v = clamp((c - 0.72) / 0.24, 0, 1) ** 1.6 * clamp((1 - r) / 0.55, 0, 1) * clamp(r / 0.12, 0, 1) + 0.1 * clamp(1 - r, 0, 1); d[(y * N + x) * 4] = d[(y * N + x) * 4 + 1] = d[(y * N + x) * 4 + 2] = Math.min(255, v * 255); } g.putImageData(im, 0, 0);
    const l = (this.red = new THREE.SpotLight('#ff1206', 0, 0, 1.08, 0.2, 0)); l.map = new THREE.CanvasTexture(cv); l.shadow.camera.near = 1; l.shadow.camera.far = 40; l.position.set(0, 7.5, 0); if (this.tier) this.S.scene.add(l, l.target); // 低档省掉这盏，只靠环境泛红
    // 低空一片红雾，跟着一起转：光有了"体积"
    const G = this.S.engine.fastPath ? new THREE.CircleGeometry(13,PAD_RENDER.haloSides) : new THREE.PlaneGeometry(26, 26); G.rotateX(-Math.PI / 2); this.haze = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: l.map, color: '#ff1a08', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.haze.visible = false; this.haze.renderOrder = 5; this.S.scene.add(this.haze);
  }

  // ---------------------------------------------------------------- 停电：带光斑纹样、会投影的手电
  _torch() {
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), h = N / 2, gr = g.createRadialGradient(h, h, 0, h, h, h); for (const [a, c] of [[0, '#ffffff'], [0.22, '#fff4dc'], [0.4, '#d8c8a8'], [0.46, '#efe0c0'], [0.62, '#8a7a60'], [0.8, '#3a3022'], [1, '#000000']]) gr.addColorStop(a, c); g.fillStyle = gr; g.fillRect(0, 0, N, N);
    const l = (this.torch = new THREE.SpotLight('#fff0cc', 60, 24, 0.6, 0.25, 0.85)); l.map = new THREE.CanvasTexture(cv); l.map.colorSpace = THREE.SRGBColorSpace; l.castShadow = true; Object.assign(l.shadow, { bias: -0.002, normalBias: 0.03, radius: 3 }); l.shadow.camera.near = 0.7; this.S.scene.add(l, l.target);
    // 手电光束本身
    const c = new THREE.CylinderGeometry(0.06, 2.1, 6.4, 24, 1, true); c.translate(0, -3.2, 0); c.rotateX(-Math.PI / 2); const m = (this.coneM = shaftMat()); const n = c.attributes.position.count, K = new Float32Array(n * 2), C = new Float32Array(n * 4); for (let i = 0; i < n; i++) { K[i * 2 + 1] = c.attributes.uv.getY(i) > 0.5 ? 0.02 : 1; K[i * 2] = 0.5; C.set([1, 0.9, 0.66, 0.1], i * 4); } c.setAttribute('su', new THREE.BufferAttribute(K, 2)); c.setAttribute('sc', new THREE.BufferAttribute(C, 4));
    // 跟着主角走的一小团月光：从镜头这侧斜上方打下来，正面和帽顶都看得清，照不到两步以外
    this.moon = new THREE.PointLight('#b4ccff', 9, 5.5, 1.1); this.S.scene.add(this.moon);
    this.cone = new THREE.Mesh(c, m); this.cone.renderOrder = 6; this.cone.frustumCulled = false; this.S.scene.add(this.cone);
  }

  // ---------------------------------------------------------------- 看得见的光：窗光的光幕、射灯的光锥、里面飘的灰尘
  _shafts() {
    const { L, L3 } = this, pos = [], nor = [], su = [], sc = [], idx = [], H = 4.6, k0 = L.beam, C = _c.set(L.sun.color).clone(), push = (p, n, u, a, k) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); su.push(u, a); sc.push(C.r, C.g, C.b, k); return pos.length / 3 - 1; }, z0 = new THREE.Vector3(), spots = [];
    const up = (x, z, h) => _v.set(x + (L3.x / L3.y) * h, h, z + (L3.z / L3.y) * h), note = (o, from, dust = false) => { const id = this.S.areas?.at(o.x, o.z)?.id; if (id) { let w = this.wash.get(id); if (!w) this.wash.set(id, (w = { beam: [], dust: [] })); (dust ? w.dust : w.beam).push(from, pos.length / 3); } }; // 按房间记下光柱是哪几个顶点，lift 要用
    for (const p of this.panes) {
      if (p.kd === 'tube' || p.kd === 'sky') continue; const v0 = pos.length / 3; const n = p.kd === 'blind' ? 4 : Math.min(4, p.ny + 1), sx = -p.dz, sz = p.dx, cols = p.kd === 'blind' ? 1 : p.nx;
      for (let c = 0; c < cols; c++) for (let j = 0; j < n; j++) { // 每一列窗格几层薄光幕，叠起来像一束
        const w = p.w / cols, uc = -p.w / 2 + (c + 0.5) * w, vv = -p.len / 2 + ((j + 0.5) / n) * p.len, bx = p.x + sx * uc + p.dx * vv, bz = p.z + sz * uc + p.dz * vv, a = [];
        for (const [s, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) a.push(push(up(bx + (sx * s * w) / 2, bz + (sz * s * w) / 2, h * H), z0, (s + 1) / 2, h, k0 * p.k)); idx.push(a[0], a[1], a[2], a[0], a[2], a[3]);
      }
      spots.push([p.x, p.z, p.w * 0.5, p.len * 0.42, p.dx, p.dz]); note(p, v0);
    }
    for (const c of this.cones) {
      const n = 20, base = pos.length / 3; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, s = Math.sin(a), t = Math.cos(a), N = _u.set(s, 0.18, t).normalize().clone(); push(up(c.x + s * c.r, c.z + t * c.r, 0.02), N, 0.5, 0, k0 * 1.25 * c.k); push(up(c.x + s * 0.16, c.z + t * 0.16, H), N, 0.5, 1, k0 * 1.25 * c.k); if (i < n) { const b = base + i * 2; idx.push(b, b + 2, b + 3, b, b + 3, b + 1); } }
      spots.push([c.x, c.z, c.r * 0.7, c.r * 0.7, 0, 1]); note(c, base);
    }
    if (!idx.length && !spots.length) { this.beams = this.motes = null; return; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('su', new THREE.Float32BufferAttribute(su, 2)); g.setAttribute('sc', new THREE.Float32BufferAttribute(sc, 4)); g.setIndex(idx);
    this.beams = new THREE.Mesh(g, shaftMat()); this.beams.renderOrder = 5; this.beams.frustumCulled = false; this.S.scene.add(this.beams);
    // 浮尘：位置写死，漂动在顶点着色器里算
    const n = 260, P = new Float32Array(n * 3), F = new Float32Array(n); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const o = spots[i % spots.length], a = (R() * 2 - 1) * o[2], b = (R() * 2 - 1) * o[3], h = 0.25 + R() * 3; up(o[0] - o[5] * a + o[4] * b, o[1] + o[4] * a + o[5] * b, h); P.set([_v.x, h, _v.z], i * 3); F[i] = R(); const id = this.S.areas?.at(o[0], o[1])?.id; if (id) this.wash.get(id)?.dust.push(i); }
    const d = new THREE.BufferGeometry(); d.setAttribute('position', new THREE.BufferAttribute(P, 3)); d.setAttribute('ph', new THREE.BufferAttribute(F, 1));
    this.motes = new THREE.Points(d, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 1 }, k: { value: 1 }, c: { value: new THREE.Color(L.dust) } },
      vertexShader: 'attribute float ph; uniform float t, px; varying float vA; void main(){ float a = ph * 6.2832; vec3 p = position + vec3(sin(t * .23 + a * 3.), sin(t * .31 + a * 7.) * .7, cos(t * .19 + a * 5.)) * .35; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = px * (.02 + .03 * fract(ph * 13.)) / -m.z; vA = .25 + .75 * pow(.5 + .5 * sin(t * (.5 + ph) + a * 9.), 3.); }',
      fragmentShader: 'uniform vec3 c; uniform float k; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * vA * k * smoothstep(1., .1, d) * .85, 1.); }' }));
    this.motes.renderOrder = 6; this.motes.frustumCulled = false; this.S.scene.add(this.motes);
  }

  // ---------------------------------------------------------------- 一片能随时借用的光：开金库门、熔开闸门、砸开保管箱
  _glow() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'), im = g.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const v = 1 - y / 127, u = Math.abs(x - 31.5) / 32, w = 0.42 + 0.58 * (1 - v), a = clamp((w - u) / 0.3, 0, 1) * v ** 1.7, i = (y * 64 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * a * a * (3 - 2 * a); im.data[i + 3] = 255; } g.putImageData(im, 0, 0);
    const G = new THREE.PlaneGeometry(1, 1); G.rotateX(-Math.PI / 2); G.translate(0, 0, 0.5); const t = new THREE.CanvasTexture(cv); this.spill = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, color: '#ffe0a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.spill.visible = false; this.spill.renderOrder = 4; this.S.scene.add(this.spill);
    // 箱口的一团亮：竖着的软光斑
    const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const q = c2.getContext('2d'), r = q.createRadialGradient(32, 32, 0, 32, 32, 32); q.fillStyle = '#000'; q.fillRect(0, 0, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#8a8a8a'); r.addColorStop(1, '#000'); q.fillStyle = r; q.fillRect(0, 0, 64, 64);
    this.flare = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.flare.visible = false; this.flare.renderOrder = 4; this.S.scene.add(this.flare);
  }
  /** 巡逻车快到了：正门和每扇安保门外照进来的红蓝灯，两片网格轮流亮；平时不画 */
  _cops() {
    const f = this.grid.front, P = [[f.x, f.z + 0.1, 0, 1, f.w * 1.5, 7.5], ...this.level.entries.map((e) => [e.x + e.s * 0.2, e.z, e.s, 0, 4.2, 6])], pos = [], uv = [], idx = []; for (const [x, z, dx, dz, w, l] of P) for (const o of [0, 1]) { const n = pos.length / 3; for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { pos.push(x + dz * a * w + dx * b * l, 0.06 + o * 0.9 * (1 - b), z + dx * a * w + dz * b * l); uv.push(a + 0.5, 1 - b); } idx.push(n, n + 2, n + 1, n, n + 3, n + 2, n, n + 1, n + 2, n, n + 2, n + 3); if (!this.tier) break; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    this.cops = ['#ff2412', '#2a5cff'].map((c) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.spill.material.map, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; this.S.scene.add(m); return m; });
    this.copRed=this.cops[0].material.color.clone();this.copMix=new THREE.Color();
  }
  /** 某间房的光柱和浮尘亮到几成：0 = 盖着，看不见；翻开盖板时推到 1，过冲一点也行 */
  lift(id, k) {
    const w = this.wash.get(id); if (!w || !this.beams || w.k === k) return; const a = this.beams.geometry.attributes.sc, p = this.motes.geometry.attributes.position; w.a0 ||= w.beam.reduce((l, v, i) => { if (!(i & 1)) for (let n = v; n < w.beam[i + 1]; n++) l.push(a.getW(n)); return l; }, []); w.y0 ||= w.dust.map((i) => p.getY(i)); w.k = k;
    let j = 0; for (let i = 0; i < w.beam.length; i += 2) for (let n = w.beam[i]; n < w.beam[i + 1]; n++) a.setW(n, w.a0[j++] * k); a.needsUpdate = true; w.dust.forEach((i, n) => p.setY(i, k > 0.05 ? w.y0[n] : -99)); p.needsUpdate = true;
  }
  /** 全场压暗到 k，sec 秒后自己亮回来（不写 = 一直暗着，dim(1) 亮回来）。停电、关灯展厅 */
  dim(k, sec = Infinity) { this.dimT = clamp(k, 0, 1); this.dimS = sec; }
  /** 天色：0 夜里 → 1 天亮。豪宅看天，不看钟 */
  sky(k) { this.dawn = clamp(k, 0, 1); }
  /** 从门口往 dir（±1 = ±Z）方向泼出一片光。w 门宽，len 多远，k 亮度，dur 秒 */
  burst(x, z, dir, w, len, k = 1, color = '#ffdc9a', dur = 1.6) { const m = this.spill; m.visible = true; m.position.set(x, 0.05, z); m.rotation.y = dir > 0 ? 0 : Math.PI; m.scale.set(w * 1.7, 1, len); m.material.color.set(color).multiplyScalar(Math.max(1, k)); this.fl = { t: 0, dur, k: Math.min(1, k) }; this.flare.visible = false; }
  /** 墙上的小门（保管箱）弹开：箱口亮一团，再泼到面前的地上。yaw 为箱门朝向，0 = +Z */
  pop(x, y, z, yaw, k, color, dur) { this.burst(x, z, 1, 1.5, 1.6 + k * 1.5, k, color, dur); this.spill.rotation.y = yaw; const f = this.flare; f.visible = true; f.position.set(x + Math.sin(yaw) * 0.06, y, z + Math.cos(yaw) * 0.06); f.rotation.y = yaw; f.material.color.copy(this.spill.material.color); }

  // ---------------------------------------------------------------- 每帧
  quality() {
    const t = this.tier, n = this.S.engine.shadowMapSize || MAP[this.S.engine.quality]; for (const l of [this.sun, this.torch]) if (l) { if (l.castShadow && this.S.engine.cfg.shadow) leanShadow(l, this.S.engine.renderer, l === this.torch ? (t > 1 ? 1024 : 512) : n); l.shadow.radius = t < 2 ? 1.6 : 2.4; }
    if (this.beams) this.beams.visible = t > 0; if (this.motes) { this.motes.visible = t > 0; this.motes.geometry.setDrawRange(0, t > 1 ? 260 : 90); } if (this.level) { this.level.floor.quality(t); this.level.street.quality(t); this.level.ceiling.visible = !!this.S.engine.cfg.reflect; }
  }
  /** 镜面倒影里不画这些 */
  hideIn(rf) { rf.hide.push(...this.cops, this.haze, this.spill, this.flare); if (this.beams) rf.hide.push(this.beams, this.motes); if (this.cone) rf.hide.push(this.cone); }
  update(dt) {
    const S = this.S, L = this.L, P = S.player, c = S.cam.t, E = S.engine; this.t += dt;
    if (this.dimS < Infinity && (this.dimS -= dt) <= 0) { this.dimT = 1; this.dimS = Infinity; } this.dimK = Math.abs(this.dimK - this.dimT) < 0.002 ? this.dimT : damp(this.dimK, this.dimT, this.dimT < this.dimK ? 14 : 3, dt); const low = this.dimK, day = this.dawn;
    const on = S.alarm && S.phase !== 'intro'; this.al = damp(this.al, on ? 1 : this.panic, on ? 2.6 : 9, dt); const a = this.al, puls = 0.5 + 0.5 * Math.sin(this.t * 6.8);
    // 警报：主光、天光都只退一小步，颜色偏一点红——墙、货、保安要照样分得清；紧张靠头顶那盏旋转红灯和画面四边的红光（heist.css 的 .hh-vig）。红灯强度卡在显影曲线开始褪色之前（漫反射 ≈ 0.8），再亮就会发粉
    this.hemi.intensity = L.hemi[2] * (1 - a * (0.26 + 0.08 * puls)); S.scene.environmentIntensity = this.env0 * (1 - a * 0.35); this.hemi.color.copy(this.sky0).lerp(_c.setRGB(0.8, 0.2, 0.3), a * 0.25); this.sun.color.copy(this.sun0).lerp(_c.setRGB(1, 0.36, 0.38), a * 0.25); this.sun.intensity = L.sun.k * (1 - a * (L.dim ?? 0.42));
    if (day > 0) { this.hemi.color.lerp(_c.setRGB(1, 0.78, 0.6), day * 0.5); this.hemi.intensity *= 1 + day * 0.5; this.sun.color.lerp(_c.setRGB(1, 0.8, 0.58), day * 0.6); this.sun.intensity *= 1 + day * 0.35; }
    if (low < 1) { this.hemi.intensity *= 0.35 + 0.65 * low; S.scene.environmentIntensity *= 0.25 + 0.75 * low; this.sun.intensity *= low; }
    follow.value.set(P.pos.x, 3.1, P.pos.z + 0.9, P.hidden ? 0 : Math.max(a * (L.sun.k < 5 ? 3.6 : 1.8), (1 - low) * 2.2)); // 主角周围留一圈奶白的追光：红帽兜不会融进红地板。白天的地方淡一点，免得冲掉货的颜色；夜里的（豪宅、码头、停电）就靠它看清人，留足
    if (a !== this.al0) { this.al0 = a < 0.001 ? 0 : a; this.level.floor.alarm(this.al0); this.level.street.alarm(this.al0); for (const m of this.level.ceiling.children) m.material.color.setRGB(1 - 0.62 * a, 1 - 0.84 * a, 1 - 0.82 * a); /* 地面倒影里的天花灯也暗下去 */ }
    const near = S.phase !== 'play' ? 0 : S.alarm ? Math.max(0, 1 - (S.t - (S.run.alarmAt ?? S.t)) / 6) : S.clockTalk ? clamp((12 - S.time) / 9, 0, 1) : 0; for (let i = 0; i < 2; i++) { const m = this.cops[i]; if (!(m.visible = near > 0.01)) continue; const u = (this.t * 1.5 + i * 0.5) % 1; m.material.opacity = near * (u < 0.5 ? 0.4 + 0.6 * Math.abs(Math.sin(u * 4 * Math.PI)) : 0.04); }
    // 两片警灯的图、位置、深度都相同。线性加色可以先混色再画一次，直出有单独的色调曲线，仍分开画。
    const [red,blue]=this.cops;
    if(red.visible){
      red.material.color.copy(this.copRed);
      if(S.engine.fastPath && !S.engine.cfg.direct){
        red.material.color.multiplyScalar(red.material.opacity).add(this.copMix.copy(blue.material.color).multiplyScalar(blue.material.opacity));
        red.material.opacity=1;blue.visible=false;
      }
    }
    // 破门闪红后指数衰减永远不到零。和地面同步熄灭，才会跳过第二盏灯的采样和高光。
    const r = this.red; r.intensity = (E.flexible && E.family==='heist' ? this.al0 : a) * 2.6; if (a > 0.01) { const w = this.t * 3.3; r.position.set(P.pos.x, 7.5, P.pos.z); r.target.position.set(P.pos.x, 0, P.pos.z); r.shadow.camera.up.set(Math.cos(w), 0, Math.sin(w)); this.haze.visible = true; this.haze.position.set(P.pos.x, 1.5, P.pos.z); this.haze.rotation.y = -w + Math.PI / 2; this.haze.material.opacity = a * (this.tier ? 0.04 : 0.2); /* 低档没有那盏红灯，全靠这片 */ } else this.haze.visible = false;
    this.look.vignette = this.look0.vignette + a * (0.05 + 0.04 * puls); this.look.saturation = this.look0.saturation + a * 0.1; if (this.look.dof) this.look.dof.focus = S.cam.d;
    if (this.beams) this.beams.material.uniforms.k.value = (1 - a * 0.6) * low; if (this.motes) { const u = this.motes.material.uniforms; u.t.value = this.t; u.px.value = E.ph / (2 * Math.tan(((S.cam.cam.fov / 2) * Math.PI) / 180)); u.k.value = (1 - a * 0.5) * low; }
    // 剔除用的假太阳跟着镜头走
    const m = this.probe; m.target.matrixWorld.setPosition(c.x, 0, c.z); m.matrixWorld.setPosition(c.x + this.L3.x * 20, this.L3.y * 20, c.z + this.L3.z * 20); m.shadow.camera.right = S.cam.d * 0.78; if (S.phase === 'leaving') m.target.matrixWorld.setPosition(c.x, 0, S.van.root.position.z);
    if (this.torch) { const f = this.torch, sx = Math.sin(P.yaw), sz = Math.cos(P.yaw); f.position.set(P.pos.x + sx * 0.3, 1.95, P.pos.z + sz * 0.3); f.target.position.set(P.pos.x + sx * 5.2, 0.1, P.pos.z + sz * 5.2); f.intensity = P.hidden ? 0 : 60 * this.torchK * (1 - (Math.sin(this.t * 13) > 0.985 ? 0.3 : 0)); this.moon.position.set(P.pos.x - 0.7, 2.5, P.pos.z + 1.5); this.cone.visible = !P.hidden && this.tier > 0; this.cone.position.copy(f.position); this.cone.lookAt(f.target.position); }
    if (this.fl) { const f = this.fl; f.t += dt; const u = f.t / f.dur; if (u >= 1) { this.fl = null; this.spill.visible = this.flare.visible = false; } else { this.spill.material.opacity = f.k * Math.min(1, u * 7) * (1 - u) ** 1.4; this.flare.material.opacity = this.spill.material.opacity * (1 - u); } }
  }
  dispose() { this.S.engine.onQuality.delete(this._q); for (const l of [this.sun, this.torch]) dropShadow(l); onRebake('cookie', null); setMetalShine(1); follow.value.w = 0; this.rt?.dispose(); this.red?.map.dispose(); this.torch?.map.dispose(); }
}

/** 光柱材质：su = (横向 0~1, 高度 0 地面 ~ 1 顶)，sc = 颜色 + 强度；有法线的（光锥）按视角把轮廓虚化 */
/** 高度先夹到 0~1：抗锯齿时，只盖住半个像素的边是按像素中心算的，会外推到 1 以外；负数取幂在真显卡上是 NaN，加上去就把那个像素变黑——每片光柱的上沿拖一条黑线（软件渲染的 pow 容忍负数，看不出来） */
const shaftMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } },
  vertexShader: 'attribute vec2 su; attribute vec4 sc; varying vec2 vS; varying vec4 vC; varying vec3 vN, vV; void main(){ vS = su; vC = sc; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform float k; varying vec2 vS; varying vec4 vC; varying vec3 vN, vV; void main(){ float h = clamp(vS.y, 0., 1.), e = dot(vN, vN) > .2 ? pow(abs(dot(normalize(vN), normalize(vV))), 2.2) : smoothstep(0., .22, vS.x) * smoothstep(1., .78, vS.x); gl_FragColor = vec4(vC.rgb * vC.a * k * e * smoothstep(0., .1, h) * pow(1. - h, 1.3), 1.); }',
});
