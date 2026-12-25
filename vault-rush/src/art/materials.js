// 共享材质。所有材质都标 userData.shared，disposeTree 不会释放它们。
import * as THREE from 'three';
import { fontCss, fontState } from '../core/fonts.js';

const share = (x) => { x.userData.shared = true; return x; };
const studioUsers = new Set(); // 需要"影棚"反射的金属材质
let studio = null;
const metalEnv = { value: 1.0 };

/**
 * 玩具材质：顶点色 + 顶点属性 pbr(粗糙度, 金属度, 自发光)。
 * 一个合并网格里可以同时有哑光塑料、镀铬、黄金和发光灯泡，只占一次 draw call。
 * 金属部分的反射强度与 scene.environmentIntensity 脱钩，昏暗场景里金子照样闪。
 */
export class ToyMaterial extends THREE.MeshStandardMaterial {
  constructor(p) {
    super({ vertexColors: true, roughness: 1, metalness: 1 });
    this.glow = { value: 1 };
    if (p) this.setValues(p);
    studioUsers.add(this);
    if (studio) this.envMap = studio;
  }
  copy(src) { super.copy(src); this.glow.value = src.glow?.value ?? 1; return this; }
  // 普通塑料部分跟随场景的环境光强度
  onBeforeRender(r, scene) { this.envMapIntensity = scene.environmentIntensity ?? 0.32; }
  onBeforeCompile(sh) {
    sh.uniforms.uMetalEnv = metalEnv;
    sh.uniforms.uGlow = this.glow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 pbr;\nvarying vec3 vPbr;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n vPbr = pbr.x > 0.0 ? pbr : vec3(0.6, 0.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPbr;\nuniform float uMetalEnv;\nuniform float uGlow;')
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('* envMapIntensity', '* mix(envMapIntensity, uMetalEnv, vPbr.y)'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vPbr.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vPbr.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (vPbr.z * uGlow + vPbr.y * 0.15);');
  }
  customProgramCacheKey() { return 'toy2'; }
}

/** 所有程序模型默认用它 */
export const toyMat = share(new ToyMaterial());
/** 给 InstancedMesh / SkinnedMesh 用的同款（分开实例，避免逐物体切换着色器变体） */
export const toyInst = share(new ToyMaterial());
export const toySkin = share(new ToyMaterial());
/** 双面版本（布料、叶片、钞票边） */
export const toyMat2 = share(new ToyMaterial({ side: THREE.DoubleSide }));

const cache = new Map();
/** 缓存的共享纯色材质。glow 为自发光强度（>1 才会泛光） */
export function mat(color = '#ffffff', { rough = 0.6, metal = 0, emissive = null, glow = 0, flat = false, side = THREE.FrontSide } = {}) {
  const k = [new THREE.Color(color).getHexString(), rough, metal, emissive, glow, flat, side].join();
  let m = cache.get(k);
  if (!m) {
    m = share(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: flat, side }));
    if (emissive || glow) { m.emissive.set(emissive || color); m.emissiveIntensity = glow || 1; }
    if (metal > 0.5) asMetal(m, 1.0);
    cache.set(k, m);
  }
  return m;
}
function asMetal(m, k) {
  studioUsers.add(m); m.envMapIntensity = k; if (studio) m.envMap = studio;
  if (!m.emissiveIntensity || m.emissive.getHex() === 0) { m.emissive.copy(m.color); m.emissiveIntensity = 0.1; }
  return m;
}
const metalMat = (color, rough, k = 1) => share(asMetal(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 1 }), k));

export const goldMat = metalMat('#ffc638', 0.24, 1.15);
goldMat.emissive.set('#ff9a10'); goldMat.emissiveIntensity = 0.16;
export const silverMat = metalMat('#dfe6e8', 0.22, 1.0);
export const darkMetal = metalMat('#6b7478', 0.38, 0.9);
export const chromeMat = metalMat('#f4f7f7', 0.08, 1.0);
/** 透明玻璃：低不透明度 + 强高光，不用 transmission（手机扛不住） */
export const glassMat = share(new THREE.MeshStandardMaterial({ color: '#bfe9e4', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }));
studioUsers.add(glassMat); glassMat.envMapIntensity = 0.9;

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
    const f = '40px "ZCOOL QingKe HuangYou"';
    // 样式表还没到时 check() 会误报 true，所以两个条件都要看
    if (!(fontState.css && document.fonts.check(f, '金'))) fontCss.then((ok) => ok && document.fonts.load(f, '金库快搬').then((r) => { if (r.length) t.redraw(); })).catch(() => {});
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
    const map = share(make());
    m = share(new THREE.MeshStandardMaterial({ map, roughness: rough, transparent, side }));
    if (transparent) { m.alphaTest = 0.02; m.depthWrite = false; }
    if (emissive) { m.emissive.set('#fff'); m.emissiveMap = map; m.emissiveIntensity = emissive; }
    if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    texMats.set(key, m);
  }
  return m;
}

/** 钞票捆贴图图集：上半 = 票面；左下 = 长侧面纸层；右下 = 封条 */
function drawCash(g, w, h) {
  const top = h * 0.5;
  g.fillStyle = '#84cb8a'; g.fillRect(0, 0, w, top);
  g.strokeStyle = '#dff3d3'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, top - 24);
  g.strokeStyle = '#4a9c5e'; g.lineWidth = 3; g.strokeRect(20, 20, w - 40, top - 40);
  g.fillStyle = '#4a9c5e';
  for (const [x, y] of [[40, 40], [w - 40, 40], [40, top - 40], [w - 40, top - 40]]) { g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); }
  g.beginPath(); g.ellipse(w * 0.29, top / 2, 17, 25, 0, 0, 7); g.ellipse(w * 0.71, top / 2, 17, 25, 0, 0, 7); g.fill();
  g.fillStyle = '#6fbd78'; g.fillRect(0, top, w, h - top);
  for (let y = top, i = 0; y < h; y += 8, i++) { g.fillStyle = i & 1 ? '#a5dba2' : '#5fae6b'; g.fillRect(0, y, w * 0.7, 8); }
  const bx = w * 0.7, bw = w * 0.3; // 封条
  g.fillStyle = '#fff3d2'; g.fillRect(bx, top, bw, h - top);
  g.fillStyle = '#ef4a2a'; g.fillRect(bx + 2, top, 9, h - top); g.fillRect(w - 11, top, 9, h - top);
  g.fillStyle = '#2b6b3d'; g.font = '700 78px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', bx + bw / 2, top + (h - top) / 2 + 3);
}
export const cashMat = share(new THREE.MeshStandardMaterial({ roughness: 0.72, map: share(canvasTex(256, 256, drawCash)) }));

/** 单张钞票（双面，用于飘钞） */
export const billMat = share(new THREE.MeshStandardMaterial({
  roughness: 0.75, side: THREE.DoubleSide,
  map: share(canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#8fd092'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e6f6d9'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#4fa062'; g.beginPath(); g.ellipse(w / 2, h / 2, 20, 23, 0, 0, 7); g.fill();
    g.fillStyle = '#f3fbe6'; g.font = '700 36px "Barlow Condensed",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', w / 2, h / 2 + 2);
    g.fillStyle = '#4fa062'; g.font = '700 17px "Barlow Condensed",Arial'; g.fillText('100', 21, 17); g.fillText('100', w - 21, h - 15);
  })),
}));

// ---------- 影棚环境 ----------
/** 给金属用的反射环境：暖色暗底 + 几条硬边亮灯带，转动时高光会"扫"过去 */
function buildStudio(renderer) {
  const s = new THREE.Scene();
  const add = (geo, color, k, x, y, z) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); return m;
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 p; void main(){
      vec3 c = mix(vec3(.42,.33,.25), vec3(.62,.56,.50), smoothstep(-.1,.3,p.y));
      c *= .62 + .38 * smoothstep(-.35,.35, sin(atan(p.x,p.z)*3.+.6));
      c = mix(c, vec3(1.05,1.02,.98), smoothstep(.45,1.,p.y));
      gl_FragColor = vec4(c,1.); }`,
  }));
  s.add(dome);
  add(new THREE.PlaneGeometry(9, 3.2), '#fff6e2', 9, 2, 10, 3);        // 顶部大柔光
  add(new THREE.PlaneGeometry(2.2, 12), '#fff1d6', 8, -11, 4, 5);      // 左侧灯带
  add(new THREE.PlaneGeometry(1.6, 11), '#ffffff', 9, 11, 5, 2);       // 右侧灯带
  add(new THREE.PlaneGeometry(10, 1.5), '#ffe2b8', 6, 0, 3.5, 12);     // 正面横条
  add(new THREE.PlaneGeometry(8, 1.2), '#ffd9a0', 5, 3, 3, -12);
  add(new THREE.PlaneGeometry(9, 2.4), '#3a2016', 1, 0, 1.0, 11.5);    // 深色旗板，制造对比
  add(new THREE.PlaneGeometry(9, 3), '#2f1b14', 1, -6, 1.5, -10);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.012, 0.1, 100).texture;
  pm.dispose();
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return share(tex);
}
/** 各场景构造时调用，幂等 */
export function initMaterials(engine) {
  if (studio || !engine?.renderer) return;
  studio = buildStudio(engine.renderer);
  for (const m of studioUsers) { m.envMap = studio; m.needsUpdate = true; }
}
/** 金属反射强度（全局），停电之类的场景可以压暗一点 */
export const setMetalShine = (k = 1) => { metalEnv.value = k; };
