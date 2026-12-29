// 共享材质。所有材质都标 userData.shared，disposeTree 不会释放它们。着色器在 toyShader.js
import * as THREE from 'three';
import { fontCss, fontState } from '../core/fonts.js';
import { L } from '../i18n.js';
import { patchToy, toyTier, noiseTex, follow } from './toyShader.js';
import { nudge } from './nudge.js';

const share = (x) => { x.userData.shared = true; return x; };
const studioUsers = new Set(); // 需要场景环境反射的材质
/** 登记进名单；材质一释放就除名。以前只进不出：每打一单，那一单的材质连着整张画布贴图都被它拽在内存里，越打越多 */
const enlist = (m) => { studioUsers.add(m); m.addEventListener('dispose', () => { studioUsers.delete(m); }); };
let studio = null;
const metalEnv = { value: 1.0 };

/**
 * 玩具材质：顶点色 + 顶点属性 pbr(粗糙度, 金属度, 自发光 | 负数 = 表面类别)。
 * 一个合并网格里可以同时有搪胶、烤漆、布、木头、黄金和发光灯泡，只占一次 draw call。
 * 类别见 kit.js 的 SURF；没写类别的按粗糙度推导：0.36 以下自动带清漆层，金属自动带打磨痕。
 * 金属和清漆的反射强度与 scene.environmentIntensity 脱钩，昏暗场景里金子照样闪。
 * 高 / 极致画质才有：清漆第二层高光、微表面起伏、木纹布纹、搪胶透光；中 / 低画质只多一道便宜的边缘光。
 * def：几何体没有 pbr 属性时的缺省值（乘在 roughness / metalness 上）；tilt：实例之间反光的错落程度
 */
export class ToyMaterial extends THREE.MeshStandardMaterial {
  constructor(p, { def = [0.6, 0, 0], tilt = 0 } = {}) {
    super({ vertexColors: true, roughness: 1, metalness: 1 });
    this.glow = { value: 1 }; this.def = { value: new THREE.Vector3(...def) }; this.tilt = { value: tilt };
    if (p) this.setValues(p);
    enlist(this);
    if (studio) this.envMap = studio;
  }
  copy(src) { super.copy(src); this.glow.value = src.glow?.value ?? 1; if (src.def) this.def.value.copy(src.def.value); this.tilt.value = src.tilt?.value ?? 0; return this; }
  // 普通塑料部分跟随场景的环境光强度
  onBeforeRender(r, scene) { this.envMapIntensity = scene.environmentIntensity ?? 0.32; }
  onBeforeCompile(sh) {
    Object.assign(sh.uniforms, { uMetalEnv: metalEnv, uGlow: this.glow, uDef: this.def, uTilt: this.tilt, uFollow: follow, ...nudge });
    sh.uniforms.tNoise = noiseTex(); // 不分档都要给：three 换回旧程序时沿用当时的参数表，缺了它整批物体画不出来
    patchToy(sh, toyTier.hi);
  }
  customProgramCacheKey() { return toyTier.hi ? 'toy3h' : 'toy3'; }
}

/** 所有程序模型默认用它 */
export const toyMat = share(new ToyMaterial());
/** 给 InstancedMesh / SkinnedMesh 用的同款（分开实例，避免逐物体切换着色器变体） */
export const toyInst = share(new ToyMaterial());
export const toySkin = share(new ToyMaterial());
/** 双面版本（布料、叶片、钞票边） */
export const toyMat2 = share(new ToyMaterial({ side: THREE.DoubleSide }));

const PLAIN = { def: [1, 1, 0] }; // 纯色材质：粗糙度、金属度直接用材质自己的
const cache = new Map();
/** 缓存的共享纯色材质。glow 为自发光强度（>1 才会泛光） */
export function mat(color = '#ffffff', { rough = 0.6, metal = 0, emissive = null, glow = 0, flat = false, side = THREE.FrontSide } = {}) {
  const k = [new THREE.Color(color).getHexString(), rough, metal, emissive, glow, flat, side].join();
  let m = cache.get(k);
  if (!m) {
    m = share(new ToyMaterial({ vertexColors: false, color, roughness: rough, metalness: metal, flatShading: flat, side }, PLAIN));
    if (emissive || glow) { m.emissive.set(emissive || color); m.emissiveIntensity = glow || 1; }
    cache.set(k, m);
  }
  return m;
}
const metalMat = (color, rough) => share(new ToyMaterial({ vertexColors: false, color, roughness: rough, metalness: 1 }, PLAIN));

export const silverMat = metalMat('#dfe6e8', 0.22);
export const darkMetal = metalMat('#6b7478', 0.38);
export const chromeMat = metalMat('#f4f7f7', 0.08);
/** 透明玻璃：低不透明度 + 强高光，不用 transmission（手机扛不住）。边缘按菲涅耳变实，高光不被透明度冲淡 */
const glass = (o) => {
  const m = share(new THREE.MeshStandardMaterial({ roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, ...o })); enlist(m); m.envMapIntensity = 1;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      { float gf = pow(max(1. - abs(dot(normal, geometryViewDir)), 0.), 3.); // 正对镜头时点积会略大于 1，负数取幂在真显卡上是 NaN（黑点）
        vec3 gs = totalSpecular * (1. + gf);
        float ga = clamp(diffuseColor.a * (1. + gf * 1.6) + max(gs.r, max(gs.g, gs.b)) * .7, 0., .95);
        outgoingLight = (totalDiffuse * diffuseColor.a + gs) / max(ga, .001); diffuseColor.a = ga; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toyGlass'; return m;
};
export const glassMat = glass({ color: '#c6ece7', opacity: 0.2, side: THREE.DoubleSide });
/** 缠绕膜：几乎全透，只留高光和边缘 */
export const wrapMat = glass({ color: '#e8f4ee', opacity: 0.035, roughness: 0.22 });

// ---------- 贴图 ----------
/** 画一张 canvas 贴图。draw(ctx, w, h)。redraw() 可在字体就绪后重画 */
export function canvasTex(w, h, draw, { repeat = false, nearest = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (nearest) t.magFilter = THREE.NearestFilter;
  t.redraw = () => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
  return t;
}
export const DISPLAY = '"ZCOOL QingKe HuangYou","Noto Sans SC","PingFang SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
/** 带文字的贴图：网络字体到位后自动重画一次 */
export function textTex(w, h, draw, opt) {
  const t = canvasTex(w, h, draw, opt);
  if (document.fonts?.load) {
    const f = '40px "ZCOOL QingKe HuangYou"', s = L('快搬公司金库', 'QUICK MOVERS'); // 中文字体是切成很多小块按字来取的，车身和招牌最常用的这几个字先要
    // 样式表还没到时 check() 会误报 true，所以两个条件都要看
    if (!(fontState.css && document.fonts.check(f, s))) t.ready = fontCss.then((ok) => ok && document.fonts.load(f, s).then((r) => { if (r.length) t.redraw?.(); })).catch(() => {});
  }
  return t;
}
/** 自适应字号地写一行居中文字 */
export function fitText(g, text, x, y, maxW, size, { font = DISPLAY, weight = 400, color = '#2a1d1a', stroke = null, sw = 0, spacing = 0 } = {}) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = spacing + 'px';
  g.font = `${weight} ${size}px ${font}`;
  const m = g.measureText(text).width;
  if (m > maxW) g.font = `${weight} ${(size * maxW) / m}px ${font}`;
  if (stroke) { g.lineJoin = 'round'; g.strokeStyle = stroke; g.lineWidth = sw; g.strokeText(text, x, y); }
  g.fillStyle = color; g.fillText(text, x, y);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}

const texMats = new Map();
/** 按 key 缓存的贴图材质 */
export function texMat(key, make, { rough = 0.65, transparent = false, emissive = 0, side = THREE.FrontSide, polygonOffset = false } = {}) {
  let m = texMats.get(key);
  if (!m) {
    const map = share(make()); Promise.resolve(map.ready).then(() => { map.redraw = map.ready = null; }); // 画法用完就放手：它是在某个场景里写的小函数，这份材质一直留着的话，会顺着它把那一单的整个银行都拽在内存里
    m = share(new THREE.MeshStandardMaterial({ map, roughness: rough, transparent, side }));
    if (transparent) { m.alphaTest = 0.02; m.depthWrite = false; }
    if (emissive) { m.emissive.set('#fff'); m.emissiveMap = map; m.emissiveIntensity = emissive; }
    if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    texMats.set(key, m);
  }
  return m;
}

/** 一张钞票的票面：底纹、花边框、中央猫头徽章、面额。rich=false 时省去细线 */
export function drawBill(g, x, y, w, h, rich = true) {
  const G = ['#e2f3cd', '#74c07c', '#43975a', '#1c6239'], u = h / 128; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  g.fillStyle = G[1]; g.fillRect(0, 0, w, h);
  if (rich) { // 防伪底纹：两组正弦线交织
    g.lineWidth = 1.1 * u; for (let k = 0; k < 13; k++) { g.strokeStyle = k & 1 ? 'rgba(78,159,98,.55)' : 'rgba(223,240,207,.6)'; g.beginPath(); for (let i = 0; i <= 40; i++) g.lineTo((i / 40) * w, h * 0.5 + Math.sin(i * 0.62 + k * 0.5) * h * 0.13 * Math.cos(k) + (k - 6) * h * 0.075); g.stroke(); }
  }
  g.strokeStyle = G[0]; g.lineWidth = 9 * u; g.strokeRect(6 * u, 6 * u, w - 12 * u, h - 12 * u); g.strokeStyle = G[3]; g.lineWidth = 2.5 * u; g.strokeRect(14 * u, 14 * u, w - 28 * u, h - 28 * u); if (rich) { g.lineWidth = 1.2 * u; g.strokeRect(19 * u, 19 * u, w - 38 * u, h - 38 * u); }
  const cx = w / 2, cy = h / 2, R = 39 * u; g.fillStyle = G[0]; g.beginPath(); g.ellipse(cx, cy, R * 1.14, R * 1.24, 0, 0, 7); g.fill(); g.fillStyle = G[3]; g.beginPath(); g.ellipse(cx, cy, R, R * 1.1, 0, 0, 7); g.fill();
  if (rich) { g.strokeStyle = G[2]; g.lineWidth = 1.4 * u; for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.94); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 1.1); g.stroke(); } }
  // 猫头
  g.fillStyle = G[0]; g.beginPath(); g.moveTo(cx - 23 * u, cy - 26 * u); g.lineTo(cx - 9 * u, cy - 15 * u); g.lineTo(cx + 9 * u, cy - 15 * u); g.lineTo(cx + 23 * u, cy - 26 * u); g.bezierCurveTo(cx + 32 * u, cy + 6 * u, cx + 18 * u, cy + 25 * u, cx, cy + 25 * u); g.bezierCurveTo(cx - 18 * u, cy + 25 * u, cx - 32 * u, cy + 6 * u, cx - 23 * u, cy - 26 * u); g.fill();
  g.fillStyle = G[3]; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 10.5 * u, cy - 1 * u, 4.4 * u, 5.6 * u, s * 0.35, 0, 7); g.fill(); } g.beginPath(); g.moveTo(cx - 4 * u, cy + 8 * u); g.lineTo(cx + 4 * u, cy + 8 * u); g.lineTo(cx, cy + 12.5 * u); g.fill();
  g.font = `700 ${34 * u}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [px, py] of [[w * 0.155, h * 0.3], [w * 0.845, h * 0.72]]) { g.fillStyle = G[0]; g.fillText('100', px + 1.5 * u, py + 1.5 * u); g.fillStyle = G[3]; g.fillText('100', px, py); }
  if (rich) for (const [px, py] of [[w * 0.845, h * 0.3], [w * 0.155, h * 0.72]]) { g.strokeStyle = G[3]; g.lineWidth = 2 * u; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, r = (12 + Math.cos(a * 7) * 4) * u; g.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); } g.stroke(); }
  g.restore();
}
/** 钞票捆贴图图集：上半 = 票面；左下 = 一层层的纸边；右下 = 封条 */
function drawCash(g, w, h) {
  const top = h * 0.5, bx = w * 0.7, bw = w * 0.3; drawBill(g, 0, 0, w, top);
  g.fillStyle = '#8ecb8e'; g.fillRect(0, top, bx, h - top); let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = top + 1; y < h; y += 6.4) { g.fillStyle = ['#4a9a5c', '#64ae70', '#3a844e'][Math.floor(rnd() * 3)]; g.fillRect(0, y, bx, 2.1); for (let i = 0; i < 4; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(240,250,226,.7)' : 'rgba(37,107,65,.35)'; g.fillRect(rnd() * bx, y + rnd() * 5, 20 + rnd() * 90, 1.6); } }
  g.fillStyle = '#fff1cf'; g.fillRect(bx, top, bw, h - top); g.fillStyle = '#ef4a2a'; g.fillRect(bx + 3, top, 13, h - top); g.fillRect(w - 16, top, 13, h - top); g.fillStyle = '#c93a1e'; g.fillRect(bx + 20, top, 2.5, h - top); g.fillRect(w - 22.5, top, 2.5, h - top);
  const cx = bx + bw / 2, cy = top + (h - top) / 2; g.fillStyle = '#1f5f3a'; g.font = '700 132px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', cx, cy + 6);
  g.strokeStyle = 'rgba(201,58,30,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 58, 0, 7); g.stroke();
}
export const cashMat = share(new ToyMaterial({ vertexColors: false, roughness: 0.74, metalness: 0, map: share(canvasTex(512, 512, drawCash)) }, { ...PLAIN, tilt: 0.05 }));

/** 高度图画布 → 法线贴图（亮 = 凸起）。k 起伏强度，wave(u,v) 额外叠加的高度（浇铸水波之类） */
export function normalTex(w, h, draw, k = 2, wave = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); draw(g, w, h);
  const s = g.getImageData(0, 0, w, h).data, o = g.createImageData(w, h), d = o.data, H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, n = y < h - 1 ? i + w : i; H[i] = (s[i * 4] * 2 + s[l * 4] + s[r * 4] + s[u * 4] + s[n * 4]) / 1530 + (wave ? wave(x / w, y / h) : 0); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, nx = (H[x ? i - 1 : i] - H[x < w - 1 ? i + 1 : i]) * k, ny = (H[y < h - 1 ? i + w : i] - H[y ? i - w : i]) * k, l = 127.5 / Math.hypot(nx, ny, 1), q = i * 4; d[q] = nx * l + 127.5; d[q + 1] = ny * l + 127.5; d[q + 2] = l + 127.5; d[q + 3] = 255; }
  g.putImageData(o, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return share(t);
}
/** 金条图集：上半顶面冲压字，下半长侧面。mode 'h' 画高度，'c' 画颜色（凹字里积一点深色，远看也认得出） */
const drawIngot = (mode) => (g, w, h) => {
  const hm = mode === 'h', H = h / 2; g.fillStyle = hm ? '#a0a0a0' : '#ffffff'; g.fillRect(0, 0, w, h);
  const ink = hm ? '#303030' : '#c9761a', F = '"Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g.strokeStyle = ink; g.lineWidth = 5;
  // 顶面：框、编号、纯度、猫头戳
  g.strokeRect(34, 30, w - 68, H - 60); g.font = `800 92px ${F}`; g.fillText('999.9', w * 0.6, H * 0.43); g.font = `700 34px ${F}`; g.fillText('FINE GOLD  1 KG', w * 0.6, H * 0.71);
  g.beginPath(); g.arc(w * 0.215, H * 0.5, 50, 0, 7); g.stroke(); const X = w * 0.215, Y = H * 0.5; g.beginPath(); g.moveTo(X - 27, Y - 30); g.lineTo(X - 10, Y - 17); g.lineTo(X + 10, Y - 17); g.lineTo(X + 27, Y - 30); g.bezierCurveTo(X + 36, Y + 8, X + 20, Y + 29, X, Y + 29); g.bezierCurveTo(X - 20, Y + 29, X - 36, Y + 8, X - 27, Y - 30); g.fill();
  // 侧面：一条压线 + 序列号
  g.font = `800 96px ${F}`; g.fillText('999.9', w / 2, H * 1.51); for (const q of [-1, 1]) { g.beginPath(); g.arc(w / 2 + q * 142, H * 1.5, 17, 0, 7); g.fill(); } g.lineWidth = 6; g.beginPath(); g.moveTo(20, H * 1.8); g.lineTo(w - 20, H * 1.8); g.moveTo(20, H * 1.2); g.lineTo(w - 20, H * 1.2); g.stroke();
};
/** 金条，配 loot.js 的 goldGeo */
// 自带一点暖色底光：金库里的环境反射很暗，全靠反射会发褐。金子必须比背景亮
export const goldMat = share(new ToyMaterial({ vertexColors: false, color: '#ffd24a', emissive: '#ffb52a', emissiveIntensity: 0.3, roughness: 0.24, metalness: 0.9, map: share(canvasTex(512, 512, drawIngot('c'))), normalMap: normalTex(512, 512, drawIngot('h'), 2.2, (u, v) => (Math.sin(u * 13 + Math.sin(v * 21) * 1.7) + Math.sin(u * 7 - v * 31)) * 0.12) }, { ...PLAIN, tilt: 0.1 }));

/** 单张钞票（双面，用于飘钞） */
export const billMat = share(new ToyMaterial({ vertexColors: false, roughness: 0.78, metalness: 0, side: THREE.DoubleSide, map: share(canvasTex(256, 128, (g, w, h) => drawBill(g, 0, 0, w, h))) }, PLAIN));

// ---------- 环境反射 ----------
/** 各场景构造时调用，幂等 */
export function initMaterials(engine) {
  if (!engine?.renderer || engine.onEnv) return;
  // 每个场景有自己的环境反射（core/envs.js）：setupLight 换场景时把金属、车漆一起换过去
  engine.onEnv = (tex) => { const first = !studio; studio = tex; for (const m of studioUsers) { m.envMap = tex; if (first) m.needsUpdate = true; } };
  engine.onEnv(engine.env);
  // 换画质档：高档与中低档是两套着色器，全部材质（含暂时不在场景里的）一起换
  const tier = () => { const hi = engine.tier >= 2; toyTier.lod = hi ? 1 : engine.tier ? 0.74 : 0.55; if (hi === toyTier.hi) return; toyTier.hi = hi; for (const m of studioUsers) m.needsUpdate = true; };
  tier(); engine.onQuality.add(tier);
}
/** 金属反射强度（全局），停电之类的场景可以压暗一点 */
export const setMetalShine = (k = 1) => { metalEnv.value = k; };
